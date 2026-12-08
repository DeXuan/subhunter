/**
 * 金额解析工具
 *
 * 支持：元 / 分单位、千分位、货币符号（¥￥$）、负数（-39.00 / −39.00 / (39.00)）。
 * 所有函数均为纯函数，非法输入返回 null 或 0，不抛异常。
 */

/** 金额单位 */
export type MoneyUnit = 'yuan' | 'cent';

/** parseMoney 的可选项 */
export interface ParseMoneyOptions {
  /** 指定单位；auto 时根据文本中的「分 / 角」后缀推断，默认 yuan */
  unit?: MoneyUnit | 'auto';
}

const CURRENCY_SYMBOLS = /[¥￥$€£]/g;
const UNIT_SUFFIXES = /\s*(?:人民币|rmb|cny|元|圆)$/i;

/**
 * 解析金额文本为数字（元）。
 *
 * @param raw 原始值，可为数字或文本
 * @param options 单位选项；`auto` 会识别「分」「角」后缀
 * @returns 解析后的金额（可能为负数），无法解析时返回 null
 *
 * @example
 * parseMoney('¥1,234.56') // 1234.56
 * parseMoney('-39.00') // -39
 * parseMoney('3900分', { unit: 'auto' }) // 39
 */
export function parseMoney(
  raw: string | number | null | undefined,
  options: ParseMoneyOptions = {},
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return options.unit === 'cent' ? raw / 100 : raw;
  }

  let text = String(raw).trim();
  if (!text) return null;

  // 先剥离货币符号，兼容「¥-39.00」「-¥39.00」两种写法
  text = text.replace(CURRENCY_SYMBOLS, '').trim();

  let negative = false;
  if (/^[(（].*[)）]$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  if (/^[-−－]/.test(text)) {
    negative = true;
    text = text.replace(/^[-−－]/, '').trim();
  } else if (/^[+＋]/.test(text)) {
    text = text.replace(/^[+＋]/, '').trim();
  }

  const unit = options.unit ?? 'yuan';
  let scale = 1;
  if (unit === 'cent') {
    scale = 0.01;
  } else if (unit === 'auto') {
    if (/分$/.test(text)) scale = 0.01;
    else if (/角$/.test(text)) scale = 0.1;
  }

  text = text
    .replace(UNIT_SUFFIXES, '')
    .replace(/[分角]\s*$/, '')
    .replace(/[,\s\u00a0]/g, '');

  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;

  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return roundMoney(negative ? -value * scale : value * scale);
}

/**
 * 四舍五入到指定小数位，消除浮点误差。
 *
 * @param value 原始数值
 * @param digits 保留小数位，默认 2
 */
export function roundMoney(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** 元转分（整数） */
export function toCents(yuan: number): number {
  return Math.round(yuan * 100);
}

/** 分转元 */
export function fromCents(cents: number): number {
  return roundMoney(cents / 100);
}

/** 判断是否为有效金额（有限数字） */
export function isValidAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** 求和并保留两位小数 */
export function sumMoney(values: readonly number[]): number {
  return roundMoney(values.reduce((sum, value) => (Number.isFinite(value) ? sum + value : sum), 0));
}
