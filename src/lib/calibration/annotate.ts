/**
 * 标注集构建与校验
 *
 * 校准工作流的第一步：把一次真实账单的分析结果展开成「待人工核对」的列表。
 * 列表包含两类商户：
 * 1. 分析结果中已判定为订阅的商户（算法预测 = 是）；
 * 2. 通过周期检测硬性条件、但综合分低于确认阈值的商户（算法预测 = 否）。
 *
 * 第 2 类正是「漏报」的候选来源——只有把它们纳入标注池，
 * 回测才能算出真实的 Recall，而不是永远 100%。
 */

import type { AnalysisResult, Transaction } from '../../types';
import { normalizeMerchant, shouldExcludeMerchant } from '../analysis/normalize';
import { analyzePeriodicity } from '../analysis/periodicity';
import { DEFAULT_CALIBRATION } from '../csv/calibration';

/** 标注记录：用户对某条识别结果的判断 */
export interface Annotation {
  /** 归一化商户名 */
  merchant: string;
  /** 算法判定：是否是订阅 */
  predicted: boolean;
  /** 算法置信度 */
  confidence: number;
  /** 用户标注：真实是否是订阅 */
  actual: boolean;
  /** 原始金额序列（可选，用于人工核对） */
  amounts: number[];
  /** 最近扣款日期 */
  lastDate: string;
  /**
   * 用户是否已明确标注过。
   * 缺省视为「已标注」以兼容外部导入的标注集；新建的待标注列表为 false。
   */
  labeled?: boolean;
}

export interface AnnotationSet {
  version: 1;
  createdAt: string;
  /** 账单来源 */
  source: string;
  annotations: Annotation[];
}

/** 保留 4 位小数，与 Subscription.confidence 的精度一致 */
function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** 判断是否同一商户单日多笔（与分析引擎的排除规则保持一致） */
function hasSameDayMultiples(transactions: readonly Transaction[]): boolean {
  const seen = new Set<string>();
  for (const item of transactions) {
    const date = item.date.slice(0, 10);
    if (seen.has(date)) return true;
    seen.add(date);
  }
  return false;
}

/** 按归一化商户分组 */
function groupByMerchant(transactions: readonly Transaction[]): Map<string, Transaction[]> {
  const groups = new Map<string, Transaction[]>();
  for (const item of transactions) {
    if (!item.merchant || !Number.isFinite(item.amount) || item.amount <= 0) continue;
    const key = normalizeMerchant(item.merchant, item.description);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return groups;
}

/** 按日期升序（同日期保持输入顺序） */
function sortByDate(transactions: readonly Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 从分析结果生成待标注列表。
 *
 * @param result 分析结果（`analyzeTransactions` 的返回值）
 * @param transactions 生成该结果所用的原始交易记录
 * @returns 待标注记录；按置信度降序，同分按商户名排序
 */
export function buildAnnotationList(
  result: AnalysisResult,
  transactions: readonly Transaction[],
): Annotation[] {
  const groups = groupByMerchant(transactions);
  const confirmThreshold = DEFAULT_CALIBRATION.confidenceThresholds.confirm;
  const annotations = new Map<string, Annotation>();

  for (const [merchant, list] of groups) {
    const excluded = list.some((item) => shouldExcludeMerchant(item.merchant, item.description));
    if (excluded || hasSameDayMultiples(list)) continue;

    const analysis = analyzePeriodicity(list, DEFAULT_CALIBRATION);
    if (!analysis) continue;

    const sorted = sortByDate(list);
    const confidence = round4(analysis.score);
    const predicted = confidence >= confirmThreshold;
    annotations.set(merchant, {
      merchant,
      predicted,
      confidence,
      actual: predicted,
      amounts: sorted.map((item) => item.amount),
      lastDate: analysis.lastDate,
      labeled: false,
    });
  }

  // 保险：分析结果中的订阅必须出现在待标注列表里
  for (const subscription of result.subscriptions) {
    if (annotations.has(subscription.merchant)) continue;
    const sorted = sortByDate(groups.get(subscription.merchant) ?? []);
    const confidence = round4(subscription.confidence);
    annotations.set(subscription.merchant, {
      merchant: subscription.merchant,
      predicted: confidence >= confirmThreshold,
      confidence,
      actual: confidence >= confirmThreshold,
      amounts: sorted.length > 0 ? sorted.map((item) => item.amount) : [subscription.amount],
      lastDate: subscription.lastChargeDate ?? sorted[sorted.length - 1]?.date ?? '',
      labeled: false,
    });
  }

  return [...annotations.values()].sort(
    (a, b) => b.confidence - a.confidence || a.merchant.localeCompare(b.merchant, 'zh-CN'),
  );
}

/** 判断是否是普通对象 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 校验单条标注记录 */
function isAnnotation(value: unknown): value is Annotation {
  if (!isRecord(value)) return false;
  if (typeof value.merchant !== 'string' || !value.merchant.trim()) return false;
  if (typeof value.predicted !== 'boolean') return false;
  if (typeof value.actual !== 'boolean') return false;
  if (
    typeof value.confidence !== 'number' ||
    !Number.isFinite(value.confidence) ||
    value.confidence < 0 ||
    value.confidence > 1
  ) {
    return false;
  }
  if (
    !Array.isArray(value.amounts) ||
    !value.amounts.every(
      (amount) => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0,
    )
  ) {
    return false;
  }
  if (typeof value.lastDate !== 'string') return false;
  if (value.labeled !== undefined && typeof value.labeled !== 'boolean') return false;
  return true;
}

/**
 * 校验标注集完整性。
 *
 * 只做结构与取值范围检查，不判断标注内容是否正确。
 *
 * @param data 待校验数据（通常来自 JSON.parse）
 */
export function validateAnnotationSet(data: unknown): data is AnnotationSet {
  if (!isRecord(data)) return false;
  if (data.version !== 1) return false;
  if (typeof data.createdAt !== 'string' || !data.createdAt.trim()) return false;
  if (typeof data.source !== 'string') return false;
  if (!Array.isArray(data.annotations)) return false;
  return data.annotations.every(isAnnotation);
}
