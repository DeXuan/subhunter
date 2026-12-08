/**
 * 分析引擎统一入口
 *
 * 流程：商户归一化 → 排除规则 → 按商户分组 → 周期检测 → 年化计算 → 汇总统计。
 * 全部为纯函数，不产生副作用。
 */

import type {
  AnalysisOptions,
  AnalysisResult,
  AnalysisStats,
  BillingCycle,
  Subscription,
  Transaction,
} from '../../types';
import { roundMoney } from '../utils/money';
import { logger } from '../utils/logger';
import { annualizeCost } from './annualize';
import { displayMerchantName, normalizeMerchant, shouldExcludeMerchant } from './normalize';
import { analyzePeriodicity } from './periodicity';

const log = logger.child('analysis');

/** 结果纳入的最低置信度（0.55 以下视为排除） */
export const DEFAULT_MIN_SCORE = 0.55;

/** 分组后的商户聚合 */
interface MerchantGroup {
  key: string;
  transactions: Transaction[];
}

/** 判断一组交易是否属于「同一商户单日多笔」 */
function hasSameDayMultiples(transactions: readonly Transaction[]): boolean {
  const seen = new Set<string>();
  for (const item of transactions) {
    const date = item.date.slice(0, 10);
    if (seen.has(date)) return true;
    seen.add(date);
  }
  return false;
}

/** 按归一化商户分组；空 key 跳过 */
function groupByMerchant(transactions: readonly Transaction[]): MerchantGroup[] {
  const groups = new Map<string, Transaction[]>();
  for (const item of transactions) {
    if (!item.merchant || !Number.isFinite(item.amount) || item.amount <= 0) continue;
    const key = normalizeMerchant(item.merchant, item.description);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([key, list]) => ({ key, transactions: list }));
}

/** 生成稳定订阅 id：FNV-1a 32 位散列 */
function stableId(merchant: string, cycle: BillingCycle): string {
  let hash = 0x811c9dc5;
  const input = `${merchant}|${cycle}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `sub-${(hash >>> 0).toString(36)}`;
}

/** 取组内出现次数最多的账单来源 */
function dominantSource(transactions: readonly Transaction[]): Transaction['source'] {
  const counts = new Map<Transaction['source'], number>();
  for (const item of transactions) counts.set(item.source, (counts.get(item.source) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'alipay';
}

/** 把周期分析结果组装为 Subscription */
function toSubscription(
  group: MerchantGroup,
  analysis: NonNullable<ReturnType<typeof analyzePeriodicity>>,
): Subscription {
  const sorted = [...group.transactions].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const name = displayMerchantName(latest.merchant, latest.description);
  const cycle = analysis.cycle;
  return {
    id: stableId(group.key, cycle),
    name: name || group.key,
    merchant: group.key,
    amount: analysis.averageAmount,
    cycle,
    nextChargeDate: analysis.nextDate,
    confidence: Math.round(analysis.score * 10000) / 10000,
    status: 'active',
    occurrences: analysis.count,
    lastChargeDate: analysis.lastDate,
    source: dominantSource(group.transactions),
    annualCost: annualizeCost(analysis.averageAmount, cycle),
  };
}

/** 计算汇总统计 */
export function summarize(
  subscriptions: readonly Subscription[],
  totalTransactions = 0,
): AnalysisStats {
  const annualTotal = roundMoney(
    subscriptions.reduce((sum, item) => sum + (item.annualCost ?? 0), 0),
  );
  return {
    totalTransactions,
    subscriptionCount: subscriptions.length,
    annualTotal,
    monthlyAverage: roundMoney(annualTotal / 12),
    highConfidenceCount: subscriptions.filter((item) => item.confidence >= 0.75).length,
    pendingCount: subscriptions.filter(
      (item) => item.confidence >= 0.55 && item.confidence < 0.75,
    ).length,
  };
}

/**
 * 分析交易列表，识别周期性订阅。
 *
 * @param transactions 账单交易记录（可含收入或其他来源，内部会过滤）
 * @param options 分析选项
 * @returns 订阅列表与汇总统计；按年化成本降序排列
 *
 * @example
 * const { subscriptions, stats } = analyzeTransactions(transactions)
 */
export function analyzeTransactions(
  transactions: readonly Transaction[],
  options: AnalysisOptions = {},
): AnalysisResult {
  const minScore = options.minScore ?? DEFAULT_MIN_SCORE;
  const groups = groupByMerchant(transactions);
  const subscriptions: Subscription[] = [];
  let excludedGroups = 0;
  let insufficientGroups = 0;

  for (const group of groups) {
    const excluded = group.transactions.some((item) =>
      shouldExcludeMerchant(item.merchant, item.description),
    );
    if (excluded || hasSameDayMultiples(group.transactions)) {
      excludedGroups += 1;
      continue;
    }

    const analysis = analyzePeriodicity(group.transactions);
    if (!analysis) {
      insufficientGroups += 1;
      continue;
    }
    if (analysis.score < minScore) {
      excludedGroups += 1;
      continue;
    }

    subscriptions.push(toSubscription(group, analysis));
  }

  subscriptions.sort((a, b) => (b.annualCost ?? 0) - (a.annualCost ?? 0));
  const stats = summarize(subscriptions, transactions.length);
  const result: AnalysisResult = { subscriptions, stats };

  log.info('订阅分析完成', {
    input: transactions.length,
    groups: groups.length,
    detected: subscriptions.length,
    excludedGroups,
    insufficientGroups,
  });
  return result;
}
