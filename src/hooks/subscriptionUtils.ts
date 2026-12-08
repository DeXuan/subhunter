import type { BillSource, BillingCycle, Subscription, SubscriptionStatus } from '../types';

const BILL_SOURCES: readonly BillSource[] = [
  'alipay',
  'wechat',
  'bank-credit',
  'bank-debit',
  'cmb-credit',
  'icbc-debit',
  'ccb-credit',
];

const CYCLE_LABELS: Record<BillingCycle, string> = {
  weekly: '每周',
  monthly: '每月',
  quarterly: '每季度',
  semiannual: '每半年',
  yearly: '每年',
};

const CYCLE_MONTHS: Record<BillingCycle, number> = {
  weekly: 0,
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export function isBillingCycle(value: unknown): value is BillingCycle {
  return (
    value === 'weekly' ||
    value === 'monthly' ||
    value === 'quarterly' ||
    value === 'semiannual' ||
    value === 'yearly'
  );
}

export function normalizeCycle(value: unknown): BillingCycle {
  if (isBillingCycle(value)) return value;
  if (typeof value === 'string') {
    const text = value.toLowerCase();
    if (text.includes('week') || text.includes('周')) return 'weekly';
    if (text.includes('quarter') || text.includes('季')) return 'quarterly';
    if (text.includes('semiannual') || text.includes('semi-annual') || text.includes('半年')) {
      return 'semiannual';
    }
    if (text.includes('year') || text.includes('年')) return 'yearly';
  }
  return 'monthly';
}

export function cycleLabel(cycle: BillingCycle | string): string {
  return isBillingCycle(cycle) ? CYCLE_LABELS[cycle] : '每月';
}

/** 按周期折算年化成本 */
export function annualCost(amount: number, cycle: BillingCycle): number {
  if (!Number.isFinite(amount)) return 0;
  switch (cycle) {
    case 'weekly':
      return amount * 52;
    case 'quarterly':
      return amount * 4;
    case 'semiannual':
      return amount * 2;
    case 'yearly':
      return amount;
    case 'monthly':
    default:
      return amount * 12;
  }
}

export function subscriptionAnnualCost(subscription: Subscription): number {
  if (typeof subscription.annualCost === 'number' && Number.isFinite(subscription.annualCost)) {
    return subscription.annualCost;
  }
  return annualCost(subscription.amount, subscription.cycle);
}

export function formatAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `¥${safe.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** 将 ISO 日期安全解析为本地日期（避免纯日期被按 UTC 解析偏移） */
export function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '—';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}/${month}/${day}`;
}

/** 距离目标日期还有多少天（今天为 0，过去为负数） */
export function daysUntil(value?: string | null): number | null {
  const target = parseDate(value);
  if (!target) return null;
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((startOfTarget.getTime() - startOfToday.getTime()) / 86_400_000);
}

export function monthKey(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  return match ? `${match[1]} 年 ${Number(match[2])} 月` : key;
}

export function normalizeStatus(value: unknown): SubscriptionStatus {
  if (value === 'canceled' || value === 'cancelled' || value === 'inactive') return 'canceled';
  return 'active';
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return undefined;
}

function pickNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
}

function addCycle(value: string, cycle: BillingCycle): string {
  const date = parseDate(value);
  if (!date) return '';
  if (cycle === 'weekly') {
    date.setDate(date.getDate() + 7);
  } else {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + CYCLE_MONTHS[cycle]);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * 把分析层返回的订阅规整为 UI 需要的稳定模型。
 * 兼容少量常见字段别名，保证接口微调时 UI 不至于崩溃。
 */
export function normalizeSubscription(input: Subscription): Subscription {
  const raw = input as unknown as Record<string, unknown>;
  const name = pickString(raw.name, raw.title, raw.merchant) ?? '未知订阅';
  const merchant = pickString(raw.merchant, raw.name, raw.title) ?? name;
  const cycle = normalizeCycle(raw.cycle ?? raw.billingCycle ?? raw.period);
  const amount = pickNumber(raw.amount, raw.price, raw.unitPrice) ?? 0;
  const lastChargeDate = pickString(raw.lastChargeDate, raw.lastChargeAt, raw.lastDate);
  let nextChargeDate = pickString(
    raw.nextChargeDate,
    raw.nextBillingDate,
    raw.nextRenewalDate,
    raw.nextChargeAt,
  );
  if (!nextChargeDate && lastChargeDate)
    nextChargeDate = addCycle(lastChargeDate, cycle) || undefined;

  let confidence = pickNumber(raw.confidence, raw.score) ?? 0.5;
  if (confidence > 1) confidence = confidence / 100;
  confidence = Math.min(1, Math.max(0, confidence));

  const status = normalizeStatus(raw.status ?? (raw.canceled === true ? 'canceled' : undefined));
  const occurrences = pickNumber(raw.occurrences, raw.count, raw.times);

  return {
    id: pickString(raw.id) ?? `sub-${name}-${amount}-${cycle}`,
    name,
    merchant,
    amount,
    cycle,
    nextChargeDate,
    confidence,
    status,
    occurrences,
    lastChargeDate,
    source: BILL_SOURCES.find((item) => item === raw.source),
    annualCost: pickNumber(raw.annualCost, raw.yearlyCost),
    category: pickString(raw.category),
    paymentMethod: pickString(raw.paymentMethod, raw.payment),
    notes: pickString(raw.notes, raw.note),
    createdAt: pickString(raw.createdAt),
    updatedAt: pickString(raw.updatedAt),
  };
}

export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}
