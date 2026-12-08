import { describe, expect, it } from 'vitest';
import type { Annotation } from '../calibration/annotate';
import { formatConfusionMatrix, runBacktest } from '../calibration/backtest';

/** 构造标注 */
function ann(
  confidence: number,
  actual: boolean,
  merchant = `m-${confidence}-${actual}`,
): Annotation {
  return {
    merchant,
    predicted: confidence >= 0.55,
    confidence,
    actual,
    amounts: [10],
    lastDate: '2024-01-01',
    labeled: true,
  };
}

describe('runBacktest 混淆矩阵', () => {
  it('完美分类：TP 与 TN 正确，Precision / Recall / F1 均为 1', () => {
    const metrics = runBacktest([ann(0.9, true), ann(0.8, true), ann(0.2, false), ann(0.3, false)]);
    expect(metrics).toMatchObject({
      truePositive: 2,
      falsePositive: 0,
      falseNegative: 0,
      trueNegative: 2,
      precision: 1,
      recall: 1,
      f1: 1,
    });
  });

  it('全部误报：FP 计数正确，Precision 与 F1 为 0', () => {
    const metrics = runBacktest([ann(0.9, false), ann(0.8, false)]);
    expect(metrics).toMatchObject({
      truePositive: 0,
      falsePositive: 2,
      falseNegative: 0,
      trueNegative: 0,
      precision: 0,
      recall: 0,
      f1: 0,
    });
  });

  it('全部漏报：FN 计数正确', () => {
    const metrics = runBacktest([ann(0.2, true), ann(0.4, true)]);
    expect(metrics).toMatchObject({
      truePositive: 0,
      falsePositive: 0,
      falseNegative: 2,
      trueNegative: 0,
    });
  });

  it('混合样本同时计入 TP / FP / FN / TN', () => {
    const metrics = runBacktest([
      ann(0.9, true),
      ann(0.6, true),
      ann(0.8, false),
      ann(0.2, false),
      ann(0.4, true),
    ]);
    expect(metrics).toMatchObject({
      truePositive: 2,
      falsePositive: 1,
      falseNegative: 1,
      trueNegative: 1,
    });
    expect(metrics.precision).toBeCloseTo(2 / 3, 4);
    expect(metrics.recall).toBeCloseTo(2 / 3, 4);
    expect(metrics.f1).toBeCloseTo(2 / 3, 4);
  });

  it('Precision = TP/(TP+FP)，Recall = TP/(TP+FN)', () => {
    const metrics = runBacktest([
      ann(0.9, true),
      ann(0.8, false),
      ann(0.2, true),
      ann(0.4, true),
      ann(0.1, true),
    ]);
    // TP=1 FP=1 FN=3
    expect(metrics.precision).toBe(0.5);
    expect(metrics.recall).toBe(0.25);
    expect(metrics.f1).toBeCloseTo(1 / 3, 4);
  });
});

describe('runBacktest 阈值与分档', () => {
  it('置信度恰好等于 confirm 阈值时视为预测为订阅', () => {
    const metrics = runBacktest([ann(0.55, true)]);
    expect(metrics.truePositive).toBe(1);
    expect(metrics.precision).toBe(1);
  });

  it('调高 confirm 阈值会改变预测结果', () => {
    const annotations = [ann(0.6, true)];
    const loose = runBacktest(annotations);
    const strict = runBacktest(annotations, {
      confidenceThresholds: { high: 0.75, confirm: 0.65 },
    });
    expect(loose).toMatchObject({ truePositive: 1, falseNegative: 0, recall: 1 });
    expect(strict).toMatchObject({ truePositive: 0, falseNegative: 1, recall: 0 });
  });

  it('high 阈值只影响分档，不影响总体预测', () => {
    const annotations = [ann(0.7, true)];
    const base = runBacktest(annotations);
    const tuned = runBacktest(annotations, { confidenceThresholds: { high: 0.6, confirm: 0.55 } });
    expect(tuned.precision).toBe(base.precision);
    expect(tuned.recall).toBe(base.recall);
    expect(base.byConfidence[0]?.count).toBe(0);
    expect(base.byConfidence[1]?.count).toBe(1);
    expect(tuned.byConfidence[0]?.count).toBe(1);
    expect(tuned.byConfidence[1]?.count).toBe(0);
  });

  it('分档统计条数与各档指标正确', () => {
    const annotations = [
      ann(0.9, true),
      ann(0.8, false),
      ann(0.6, true),
      ann(0.4, false),
      ann(0.2, false),
    ];
    const metrics = runBacktest(annotations);
    const [high, pending, excluded] = metrics.byConfidence;

    expect(metrics.byConfidence).toHaveLength(3);
    expect(high).toMatchObject({ band: 'high', count: 2, precision: 0.5, recall: 0.5 });
    expect(pending).toMatchObject({ band: 'pending', count: 1, precision: 1, recall: 0.5 });
    expect(excluded).toMatchObject({ band: 'excluded', count: 2, precision: 0, recall: 0 });
    expect((high?.recall ?? 0) + (pending?.recall ?? 0) + (excluded?.recall ?? 0)).toBeCloseTo(
      1,
      4,
    );
  });

  it('空标注集返回全零指标与三个空分档', () => {
    const metrics = runBacktest([]);
    expect(metrics).toMatchObject({
      truePositive: 0,
      falsePositive: 0,
      falseNegative: 0,
      trueNegative: 0,
      precision: 0,
      recall: 0,
      f1: 0,
    });
    expect(metrics.byConfidence.map((item) => item.count)).toEqual([0, 0, 0]);
    expect(metrics.byConfidence.map((item) => item.band)).toEqual(['high', 'pending', 'excluded']);
  });

  it('全正样本（算法全判对）得到满分', () => {
    const metrics = runBacktest([ann(0.9, true), ann(0.85, true), ann(0.95, true)]);
    expect(metrics).toMatchObject({
      truePositive: 3,
      falsePositive: 0,
      falseNegative: 0,
      trueNegative: 0,
      precision: 1,
      recall: 1,
      f1: 1,
    });
  });

  it('全负样本（算法全判错）Precision 为 0', () => {
    const metrics = runBacktest([ann(0.9, false), ann(0.7, false), ann(0.6, false)]);
    expect(metrics).toMatchObject({
      truePositive: 0,
      falsePositive: 3,
      falseNegative: 0,
      trueNegative: 0,
      precision: 0,
      recall: 0,
      f1: 0,
    });
  });

  it('非法置信度按 0 处理并落入排除档', () => {
    const metrics = runBacktest([{ ...ann(0.5, false), confidence: Number.NaN }]);
    expect(metrics.trueNegative).toBe(1);
    expect(metrics.byConfidence[2]).toMatchObject({ band: 'excluded', count: 1 });
  });

  it('局部参数覆盖时其余参数保持默认', () => {
    const annotations = [ann(0.6, true)];
    const metrics = runBacktest(annotations, { confidenceThresholds: { high: 0.9, confirm: 0.6 } });
    expect(metrics.truePositive).toBe(1);
    expect(metrics.byConfidence[0]?.count).toBe(0);
    expect(metrics.byConfidence[1]?.count).toBe(1);
  });
});

describe('formatConfusionMatrix', () => {
  it('输出四格计数与三项指标', () => {
    const metrics = runBacktest([
      ann(0.9, true),
      ann(0.8, false),
      ann(0.2, true),
      ann(0.4, true),
      ann(0.1, true),
    ]);
    const text = formatConfusionMatrix(metrics);
    expect(text).toContain('TP=1 FP=1 FN=3 TN=0');
    expect(text).toContain('Precision（查准率）：50.0%');
    expect(text).toContain('Recall（查全率）：25.0%');
    expect(text).toContain('F1：33.3%');
  });

  it('空指标也能生成稳定文本', () => {
    const text = formatConfusionMatrix(runBacktest([]));
    expect(text).toContain('TP=0 FP=0 FN=0 TN=0');
    expect(text).toContain('Precision（查准率）：0.0%');
  });
});
