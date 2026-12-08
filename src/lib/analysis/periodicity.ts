/**
 * 周期检测与置信度评分
 *
 * 核心公式：score = 0.40×间隔规律度 + 0.30×金额稳定度 + 0.20×出现次数分 + 0.10×关键词分
 * 硬性条件：同一商户 ≥2 次扣款，且至少有一个标准周期匹配的规律度 > 0.5。
 */

import type {
  BillingCycle,
  ConfidenceLevel,
  PeriodicityAnalysis,
  Transaction,
} from '../../types';
import type { CalibrationParams } from '../csv/calibration';
import { DEFAULT_CALIBRATION } from '../csv/calibration';
import { toDayNumber } from '../utils/date';
import { roundMoney } from '../utils/money';
import { addCycle } from './annualize';
import { hasSubscriptionKeyword } from './normalize';

/** 标准周期定义：周期天数与容差（天） */
export interface CycleSpec {
  cycle: BillingCycle;
  days: number;
  tolerance: number;
}

/** 标准周期表：周(7±1)、月(30±2)、季(90±5)、半年(182±7)、年(365±10) */
export const CYCLE_SPECS: readonly CycleSpec[] = [
  { cycle: 'weekly', days: 7, tolerance: 1 },
  { cycle: 'monthly', days: 30, tolerance: 2 },
  { cycle: 'quarterly', days: 90, tolerance: 5 },
  { cycle: 'semiannual', days: 182, tolerance: 7 },
  { cycle: 'yearly', days: 365, tolerance: 10 },
];

/** 单个周期的匹配结果 */
export interface CycleMatch {
  cycle: BillingCycle;
  /** 落在容差内的间隔数量 */
  matchedCount: number;
  /** 间隔规律度 0~1 */
  regularity: number;
}

/** 计算平均值；空数组返回 0 */
function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** 计算总体标准差；少于两个值返回 0 */
export function stdDev(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/** 把数值限制在 [0,1] */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * 计算相邻交易间隔（天），按日期升序。
 *
 * @param transactions 同一商户的交易
 * @returns 间隔天数数组；无效日期会被跳过
 */
export function computeIntervals(transactions: readonly Transaction[]): number[] {
  const days = transactions
    .map((item) => toDayNumber(item.date))
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b);
  const intervals: number[] = [];
  for (let i = 1; i < days.length; i += 1) intervals.push(days[i] - days[i - 1]);
  return intervals;
}

/**
 * 对单个标准周期计算匹配度。
 *
 * regularity = 1 - (匹配间隔的标准差 / 周期天数)，clamp 到 [0,1]。
 *
 * @param intervals 相邻间隔
 * @param spec 标准周期
 */
export function matchCycle(intervals: readonly number[], spec: CycleSpec): CycleMatch {
  const matched = intervals.filter(
    (value) => Math.abs(value - spec.days) <= spec.tolerance,
  );
  if (matched.length === 0) {
    return { cycle: spec.cycle, matchedCount: 0, regularity: 0 };
  }
  const regularity = clamp01(1 - stdDev(matched) / spec.days);
  return { cycle: spec.cycle, matchedCount: matched.length, regularity };
}

/**
 * 按校准参数生成标准周期表。
 *
 * @param calibration 校准参数
 * @returns 周期表（容差来自 calibration.periodTolerance）
 */
export function buildCycleSpecs(calibration: CalibrationParams): CycleSpec[] {
  return CYCLE_SPECS.map((spec) => ({
    ...spec,
    tolerance: calibration.periodTolerance[spec.cycle] ?? spec.tolerance,
  }));
}

/**
 * 在全部标准周期中选出最匹配的周期。
 *
 * 除公式本身外增加一道「覆盖率」护栏：落在容差内的间隔必须超过总间隔的一半，
 * 避免一串随机消费中偶然出现的一个 30 天间隔被当成月付订阅。
 *
 * @param intervals 相邻扣款间隔
 * @param specs 标准周期表；缺省使用 CYCLE_SPECS
 * @returns 匹配度最高的周期；全不匹配返回 null
 */
export function detectCycle(
  intervals: readonly number[],
  specs: readonly CycleSpec[] = CYCLE_SPECS,
): CycleMatch | null {
  if (intervals.length === 0) return null;
  let best: CycleMatch | null = null;
  for (const spec of specs) {
    const match = matchCycle(intervals, spec);
    if (match.matchedCount === 0) continue;
    if (match.matchedCount * 2 <= intervals.length) continue;
    if (
      !best ||
      match.regularity > best.regularity ||
      (match.regularity === best.regularity && match.matchedCount > best.matchedCount)
    ) {
      best = match;
    }
  }
  return best;
}

/**
 * 根据综合分判定置信度分级。
 *
 * @param score 综合分 0~1
 * @param calibration 校准参数
 */
export function classifyScore(
  score: number,
  calibration: CalibrationParams = DEFAULT_CALIBRATION,
): ConfidenceLevel {
  if (score >= calibration.confidenceThresholds.high) return 'high';
  if (score >= calibration.confidenceThresholds.confirm) return 'pending';
  return 'excluded';
}

/**
 * 分析一组同商户交易的周期性。
 *
 * @param transactions 同一归一化商户下的交易（顺序无关）
 * @param calibration 校准参数；缺省使用 DEFAULT_CALIBRATION
 * @returns 周期分析结果；交易不足 minOccurrences 条或未匹配标准周期时返回 null
 */
export function analyzePeriodicity(
  transactions: readonly Transaction[],
  calibration: CalibrationParams = DEFAULT_CALIBRATION,
): PeriodicityAnalysis | null {
  const valid = transactions.filter(
    (item) => Number.isFinite(item.amount) && item.amount > 0 && toDayNumber(item.date) !== null,
  );
  if (valid.length < calibration.minOccurrences) return null;

  const sorted = [...valid].sort(
    (a, b) => (toDayNumber(a.date) ?? 0) - (toDayNumber(b.date) ?? 0),
  );
  const intervals = computeIntervals(sorted);
  const match = detectCycle(intervals, buildCycleSpecs(calibration));
  // 硬性条件：至少一个标准周期规律度 > 0.5
  if (!match || match.regularity <= 0.5) return null;

  const amounts = sorted.map((item) => item.amount);
  const averageAmount = mean(amounts);
  const cv = averageAmount > 0 ? stdDev(amounts) / averageAmount : 1;
  const stability = clamp01(1 - Math.min(cv / calibration.amountCvThreshold, 1));
  const occurrenceScore = Math.min(sorted.length / 6, 1);

  const merchant = sorted[0]?.merchant ?? '';
  const descriptions = sorted.map((item) => item.description ?? '').join(' ');
  const keywordScore = hasSubscriptionKeyword(merchant, descriptions) ? 1 : 0;

  const score = clamp01(
    0.4 * match.regularity + 0.3 * stability + 0.2 * occurrenceScore + 0.1 * keywordScore,
  );

  const last = sorted[sorted.length - 1];
  const lastDate = last.date;

  return {
    cycle: match.cycle,
    count: sorted.length,
    averageAmount: roundMoney(averageAmount),
    intervals,
    regularity: match.regularity,
    stability,
    occurrenceScore,
    keywordScore,
    score,
    level: classifyScore(score, calibration),
    lastDate,
    nextDate: addCycle(lastDate, match.cycle),
  };
}

/** analyzePeriodicity 的别名（语义更贴近「检测」） */
export const detectPeriodicity = analyzePeriodicity;
