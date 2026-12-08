/**
 * 年化成本计算与下次扣款日推算
 *
 * 周 ×52、月 ×12、季 ×4、半年 ×2、年 ×1；下次扣款 = 最后一次扣款 + 一个周期。
 */

import type { BillingCycle } from '../../types';
import { addDays, addMonths, parseDateText } from '../utils/date';
import { roundMoney } from '../utils/money';

/** 各周期的年化乘数 */
export const ANNUAL_MULTIPLIERS: Readonly<Record<BillingCycle, number>> = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  semiannual: 2,
  yearly: 1,
};

/** 各周期对应的月份数（周单独处理） */
const CYCLE_MONTHS: Readonly<Record<Exclude<BillingCycle, 'weekly'>, number>> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

/**
 * 计算年化成本。
 *
 * @param amount 单次扣款金额（元）
 * @param cycle 扣款周期
 * @returns 年化成本（元，保留两位小数）；非法金额返回 0
 *
 * @example
 * annualizeCost(10, 'monthly') // 120
 * annualizeCost(10, 'weekly') // 520
 */
export function annualizeCost(amount: number, cycle: BillingCycle): number {
  if (!Number.isFinite(amount)) return 0;
  return roundMoney(amount * ANNUAL_MULTIPLIERS[cycle]);
}

/**
 * 计算月均成本。
 *
 * @param amount 单次扣款金额（元）
 * @param cycle 扣款周期
 * @returns 月均成本（元，保留两位小数）
 */
export function monthlyizeCost(amount: number, cycle: BillingCycle): number {
  return roundMoney(annualizeCost(amount, cycle) / 12);
}

/**
 * 推算下次扣款日：最后一次扣款 + 一个周期。
 *
 * 月/季/半年/年按自然月推进并处理月末；周按 +7 天。
 *
 * @param lastDate 最后一次扣款日期（YYYY-MM-DD 等可解析格式）
 * @param cycle 扣款周期
 * @returns 下次扣款日期（YYYY-MM-DD）；无法解析时返回空字符串
 */
export function addCycle(lastDate: string, cycle: BillingCycle): string {
  if (!parseDateText(lastDate)) return '';
  if (cycle === 'weekly') return addDays(lastDate, 7);
  return addMonths(lastDate, CYCLE_MONTHS[cycle]);
}

/** nextChargeDate 的别名（语义化导出） */
export const calculateNextChargeDate = addCycle;
