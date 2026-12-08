import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import {
  CYCLE_SPECS,
  analyzePeriodicity,
  classifyScore,
  computeIntervals,
  detectCycle,
  matchCycle,
  stdDev,
} from '../analysis/periodicity';

/** 构造交易 */
function tx(date: string, amount: number, merchant = '测试会员', description = '会员订阅'): Transaction {
  return { date, merchant, amount, description, source: 'alipay' };
}

describe('周期检测', () => {
  it('标准周期表完整（周/月/季/半年/年）', () => {
    expect(CYCLE_SPECS.map((item) => [item.cycle, item.days])).toEqual([
      ['weekly', 7],
      ['monthly', 30],
      ['quarterly', 90],
      ['semiannual', 182],
      ['yearly', 365],
    ]);
  });

  it('计算相邻间隔并排序', () => {
    const list = [tx('2024-03-01', 10), tx('2024-01-01', 10), tx('2024-02-01', 10)];
    expect(computeIntervals(list)).toEqual([31, 29]);
  });

  it('间隔完全一致时 regularity=1', () => {
    const match = matchCycle([30, 30, 30], CYCLE_SPECS[1]);
    expect(match.matchedCount).toBe(3);
    expect(match.regularity).toBe(1);
  });

  it('regulaity 按标准差/周期计算', () => {
    // [29,31] 标准差 1，月周期 30 → 1 - 1/30
    const match = matchCycle([29, 31], CYCLE_SPECS[1]);
    expect(match.regularity).toBeCloseTo(1 - 1 / 30, 5);
  });

  it('识别月付周期（28-31 天）', () => {
    const cycle = detectCycle([31, 28, 31, 30]);
    expect(cycle?.cycle).toBe('monthly');
    expect(cycle?.matchedCount).toBe(4);
  });

  it('识别周付周期', () => {
    expect(detectCycle([7, 7, 8, 6])?.cycle).toBe('weekly');
  });

  it('识别季付周期', () => {
    expect(detectCycle([91, 92, 89])?.cycle).toBe('quarterly');
  });

  it('识别半年付周期', () => {
    expect(detectCycle([182, 183])?.cycle).toBe('semiannual');
  });

  it('识别年付周期', () => {
    expect(detectCycle([365, 366])?.cycle).toBe('yearly');
  });

  it('间隔无规律时返回 null', () => {
    expect(detectCycle([3, 17, 44])).toBeNull();
    expect(detectCycle([])).toBeNull();
  });

  it('容差外间隔不参与匹配', () => {
    expect(matchCycle([40], CYCLE_SPECS[1]).matchedCount).toBe(0);
  });

  it('标准差计算', () => {
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2, 5);
    expect(stdDev([10])).toBe(0);
    expect(stdDev([])).toBe(0);
  });

  it('完整月付分析：高置信', () => {
    const list = ['2024-01-15', '2024-02-15', '2024-03-15', '2024-04-15', '2024-05-15', '2024-06-15'].map(
      (date) => tx(date, 25, '爱奇艺', '黄金VIP会员连续包月'),
    );
    const result = analyzePeriodicity(list);
    expect(result).not.toBeNull();
    expect(result?.cycle).toBe('monthly');
    expect(result?.count).toBe(6);
    expect(result?.score).toBeGreaterThanOrEqual(0.75);
    expect(result?.level).toBe('high');
    expect(result?.nextDate).toBe('2024-07-15');
  });

  it('金额波动降低稳定度', () => {
    const stable = analyzePeriodicity(
      ['2024-01-01', '2024-02-01', '2024-03-01'].map((date) => tx(date, 100)),
    );
    const volatile = analyzePeriodicity(
      ['2024-01-01', '2024-02-01', '2024-03-01'].map((date, index) =>
        tx(date, [50, 100, 200][index]),
      ),
    );
    expect(stable!.stability).toBe(1);
    expect(volatile!.stability).toBeLessThan(0.6);
    expect(volatile!.score).toBeLessThan(stable!.score);
  });

  it('少于 2 条不分析', () => {
    expect(analyzePeriodicity([tx('2024-01-01', 10)])).toBeNull();
    expect(analyzePeriodicity([])).toBeNull();
  });

  it('间隔完全不规律不分析', () => {
    const list = [
      tx('2024-01-01', 10),
      tx('2024-01-04', 12),
      tx('2024-02-20', 15),
      tx('2024-04-05', 9),
    ];
    expect(analyzePeriodicity(list)).toBeNull();
  });

  it('缺少关键词时分数略低但仍可达高置信', () => {
    const list = ['2024-01-10', '2024-02-10', '2024-03-10', '2024-04-10', '2024-05-10', '2024-06-10'].map(
      (date) => tx(date, 68, '未知服务', '标准套餐'),
    );
    const result = analyzePeriodicity(list);
    expect(result?.keywordScore).toBe(0);
    expect(result?.score).toBeGreaterThanOrEqual(0.75);
  });

  it('置信度分级边界', () => {
    expect(classifyScore(0.75)).toBe('high');
    expect(classifyScore(0.749)).toBe('pending');
    expect(classifyScore(0.55)).toBe('pending');
    expect(classifyScore(0.549)).toBe('excluded');
  });
});
