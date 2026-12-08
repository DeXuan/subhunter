/**
 * 回测：用人工标注集衡量识别算法的准确率
 *
 * 判定规则：`confidence >= confirm 阈值` 视为算法预测为「订阅」。
 * 与人工标注的 `actual` 对比，得到混淆矩阵及 Precision / Recall / F1。
 *
 * 全部为纯函数，不读写存储，方便在调参时高频调用。
 */

import type { CalibrationParams } from '../csv/calibration';
import { mergeCalibration } from '../csv/calibration';
import type { Annotation } from './annotate';

/** 置信度分档的标识 */
export type ConfidenceBand = 'high' | 'pending' | 'excluded';

export interface BacktestMetrics {
  /** 真阳性：算法说是订阅，实际也是 */
  truePositive: number;
  /** 假阳性：算法说是订阅，实际不是（误报） */
  falsePositive: number;
  /** 假阴性：算法说不是，实际是（漏报） */
  falseNegative: number;
  /** 真阴性 */
  trueNegative: number;
  precision: number; // TP / (TP + FP)
  recall: number; // TP / (TP + FN)
  f1: number;
  /** 按置信度分档的指标 */
  byConfidence: Array<{ band: string; count: number; precision: number; recall: number }>;
}

/** 分档顺序，也是表格的展示顺序 */
const BANDS: readonly ConfidenceBand[] = ['high', 'pending', 'excluded'];

/** 保留 4 位小数 */
function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** 安全除法：分母为 0 时返回 0 */
function safeDivide(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

/** 根据置信度与阈值确定分档 */
function bandOf(confidence: number, high: number, confirm: number): ConfidenceBand {
  if (confidence >= high) return 'high';
  if (confidence >= confirm) return 'pending';
  return 'excluded';
}

/**
 * 用给定标注集 + 校准参数跑回测。
 *
 * 分档指标的口径：
 * - `count`：该档内的标注条数；
 * - `precision`：该档内被算法接受（score >= confirm）的条目中，实际是订阅的比例；
 * - `recall`：该档贡献的真阳性占全部真实订阅的比例（三档之和 = 总 Recall）。
 *
 * @param annotations 标注集
 * @param params 校准参数（可调）
 */
export function runBacktest(
  annotations: readonly Annotation[],
  params: Partial<CalibrationParams> = {},
): BacktestMetrics {
  const { high, confirm } = mergeCalibration(params).confidenceThresholds;

  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let trueNegative = 0;
  let actualPositive = 0;

  const bandStats = new Map<ConfidenceBand, { count: number; tp: number; fp: number }>(
    BANDS.map((band) => [band, { count: 0, tp: 0, fp: 0 }]),
  );

  for (const annotation of annotations) {
    const confidence =
      Number.isFinite(annotation.confidence) && annotation.confidence > 0
        ? annotation.confidence
        : 0;
    const predicted = confidence >= confirm;
    const actual = annotation.actual === true;

    if (actual) actualPositive += 1;
    if (predicted && actual) truePositive += 1;
    else if (predicted) falsePositive += 1;
    else if (actual) falseNegative += 1;
    else trueNegative += 1;

    const stats = bandStats.get(bandOf(confidence, high, confirm));
    if (stats) {
      stats.count += 1;
      if (predicted && actual) stats.tp += 1;
      else if (predicted) stats.fp += 1;
    }
  }

  const precision = safeDivide(truePositive, truePositive + falsePositive);
  const recall = safeDivide(truePositive, truePositive + falseNegative);
  const f1 = safeDivide(2 * precision * recall, precision + recall);

  const byConfidence = BANDS.map((band) => {
    const stats = bandStats.get(band) ?? { count: 0, tp: 0, fp: 0 };
    return {
      band,
      count: stats.count,
      precision: round4(safeDivide(stats.tp, stats.tp + stats.fp)),
      recall: round4(safeDivide(stats.tp, actualPositive)),
    };
  });

  return {
    truePositive,
    falsePositive,
    falseNegative,
    trueNegative,
    precision: round4(precision),
    recall: round4(recall),
    f1: round4(f1),
    byConfidence,
  };
}

/** 把比例格式化为百分比文本 */
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/**
 * 生成混淆矩阵文本（便于复制到文档或聊天窗口）。
 *
 * @param metrics 回测指标
 */
export function formatConfusionMatrix(metrics: BacktestMetrics): string {
  const { truePositive, falsePositive, falseNegative, trueNegative } = metrics;
  return [
    '混淆矩阵（行 = 算法预测，列 = 人工标注）',
    '              实际订阅   实际非订阅',
    `预测为订阅    ${truePositive}          ${falsePositive}`,
    `预测为非订阅  ${falseNegative}          ${trueNegative}`,
    '',
    `TP=${truePositive} FP=${falsePositive} FN=${falseNegative} TN=${trueNegative}`,
    `Precision（查准率）：${percent(metrics.precision)}`,
    `Recall（查全率）：${percent(metrics.recall)}`,
    `F1：${percent(metrics.f1)}`,
  ].join('\n');
}
