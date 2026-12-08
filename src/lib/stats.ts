/**
 * 订阅统计（总览页数据源）
 *
 * 所有函数均为纯函数：入参不被修改，`canceled` 订阅不计入支出统计。
 */

import type { Subscription } from '../types';
import { daysUntil, subscriptionAnnualCost } from '../hooks/subscriptionUtils';
import { categoryOf } from './categories';
import { roundMoney } from './utils/money';

/** 单条订阅的月均成本（年化 / 12） */
export function monthlyEquivalent(subscription: Subscription): number {
  return roundMoney(subscriptionAnnualCost(subscription) / 12);
}

/** 单条订阅的年化成本 */
export function annualEquivalent(subscription: Subscription): number {
  return roundMoney(subscriptionAnnualCost(subscription));
}

/** 总览汇总 */
export interface SubscriptionSummary {
  /** 进行中的订阅数量 */
  activeCount: number;
  /** 月度总支出（元） */
  monthlyTotal: number;
  /** 年度总支出（元） */
  annualTotal: number;
  /** 未来 7 天内待扣款条数 */
  upcoming7: number;
  /** 未来 30 天内待扣款条数 */
  upcoming30: number;
}

/** 分类汇总 */
export interface CategoryTotal {
  /** 分类名（缺省为「其他」） */
  category: string;
  /** 该分类月均金额（元） */
  monthly: number;
  /** 占月度总支出的百分比（0~100，保留一位小数） */
  percent: number;
}

/** 未来扣款 */
export interface UpcomingCharge {
  /** 对应订阅 */
  subscription: Subscription;
  /** 下次扣款日期（原样保留 ISO 文本） */
  date: string;
  /** 距离今天的天数（今天为 0） */
  daysLeft: number;
}

/** 是否为进行中的订阅 */
function isActive(subscription: Subscription): boolean {
  return subscription.status !== 'canceled';
}

/**
 * 汇总进行中的订阅。
 *
 * @param subscriptions 订阅列表
 */
export function summarize(subscriptions: readonly Subscription[]): SubscriptionSummary {
  const active = subscriptions.filter(isActive);
  return {
    activeCount: active.length,
    monthlyTotal: roundMoney(active.reduce((sum, sub) => sum + monthlyEquivalent(sub), 0)),
    annualTotal: roundMoney(active.reduce((sum, sub) => sum + annualEquivalent(sub), 0)),
    upcoming7: upcomingCharges(subscriptions, 7).length,
    upcoming30: upcomingCharges(subscriptions, 30).length,
  };
}

/**
 * 按分类汇总月均金额，金额降序排列。
 *
 * @param subscriptions 订阅列表
 */
export function categoryTotals(subscriptions: readonly Subscription[]): CategoryTotal[] {
  const buckets = new Map<string, number>();
  for (const subscription of subscriptions) {
    if (!isActive(subscription)) continue;
    const category = categoryOf(subscription.category);
    buckets.set(category, (buckets.get(category) ?? 0) + monthlyEquivalent(subscription));
  }

  const total = [...buckets.values()].reduce((sum, value) => sum + value, 0);
  return [...buckets.entries()]
    .map(([category, monthly]) => ({
      category,
      monthly: roundMoney(monthly),
      percent: total > 0 ? Math.round((monthly / total) * 1000) / 10 : 0,
    }))
    .sort(
      (a, b) => b.monthly - a.monthly || a.category.localeCompare(b.category, 'zh-CN'),
    );
}

/**
 * 年化成本最高的前 n 条订阅。
 *
 * @param subscriptions 订阅列表
 * @param n 返回条数
 */
export function topExpenses(
  subscriptions: readonly Subscription[],
  n: number,
): Subscription[] {
  if (!Number.isFinite(n) || n <= 0) return [];
  return subscriptions
    .filter(isActive)
    .map((subscription) => ({ subscription, annual: annualEquivalent(subscription) }))
    .sort(
      (a, b) =>
        b.annual - a.annual ||
        a.subscription.name.localeCompare(b.subscription.name, 'zh-CN'),
    )
    .slice(0, Math.floor(n))
    .map((item) => item.subscription);
}

/**
 * 未来 N 天内的扣款，按日期升序排列。
 *
 * 只统计进行中的订阅；今天计入，第 N 天计入。
 *
 * @param subscriptions 订阅列表
 * @param days 天数（>= 0）
 */
export function upcomingCharges(
  subscriptions: readonly Subscription[],
  days: number,
): UpcomingCharge[] {
  if (!Number.isFinite(days) || days < 0) return [];

  const charges: UpcomingCharge[] = [];
  for (const subscription of subscriptions) {
    if (!isActive(subscription)) continue;
    const daysLeft = daysUntil(subscription.nextChargeDate);
    if (daysLeft === null || daysLeft < 0 || daysLeft > days) continue;
    charges.push({
      subscription,
      date: subscription.nextChargeDate ?? '',
      daysLeft,
    });
  }

  return charges.sort(
    (a, b) =>
      a.daysLeft - b.daysLeft ||
      a.subscription.name.localeCompare(b.subscription.name, 'zh-CN'),
  );
}