/**
 * 日期解析工具
 *
 * 只关心「日期」本身：解析结果统一为本地时区 00:00 的 Date，
 * 跨时区/夏令时不会影响间隔天数计算。
 */

/** 匹配 2024-01-05 / 2024/1/5 / 2024.01.05，可带时间 */
const SLASH_DATE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/;
/** 匹配 2024年1月5日 */
const CN_DATE = /^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/;
/** 匹配 20240105 */
const COMPACT_DATE = /^(\d{4})(\d{2})(\d{2})$/;

/**
 * 解析多种格式的日期文本。
 *
 * @param value 日期文本（也接受 Date）
 * @returns 本地时区零点的 Date；无法解析返回 null
 *
 * @example
 * parseDateText('2024年1月5日 10:30') // Date(2024, 0, 5)
 * parseDateText('2024/01/05') // Date(2024, 0, 5)
 */
export function parseDateText(value: string | Date | null | undefined): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : startOfDay(value);
  if (value === null || value === undefined) return null;

  const text = String(value).trim();
  if (!text) return null;

  const match = SLASH_DATE.exec(text) ?? CN_DATE.exec(text);
  if (match) {
    return buildDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  const compact = COMPACT_DATE.exec(text);
  if (compact) {
    return buildDate(Number(compact[1]), Number(compact[2]), Number(compact[3]));
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
}

/** 构造并校验日期（避免 2 月 30 日被自动进位） */
function buildDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** 取本地日期零点（复制，不修改入参） */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** 格式化为 YYYY-MM-DD */
export function formatISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 日期文本格式化为 YYYY-MM-DD；失败返回空字符串 */
export function normalizeDateText(value: string | Date | null | undefined): string {
  const date = parseDateText(value);
  return date ? formatISODate(date) : '';
}

/**
 * 日期转「距离 1970-01-01 的天数」，用于稳健计算日期间隔。
 *
 * @returns 天数；无法解析返回 null
 */
export function toDayNumber(value: string | Date | null | undefined): number | null {
  const date = parseDateText(value);
  if (!date) return null;
  return Math.round(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

/** 计算两个日期之间相差的天数（later - earlier） */
export function diffDays(
  later: string | Date | null | undefined,
  earlier: string | Date | null | undefined,
): number | null {
  const a = toDayNumber(later);
  const b = toDayNumber(earlier);
  if (a === null || b === null) return null;
  return a - b;
}

/** 日期加天数，返回 YYYY-MM-DD；失败返回空字符串 */
export function addDays(value: string | Date, days: number): string {
  const date = parseDateText(value);
  if (!date) return '';
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return formatISODate(next);
}

/**
 * 日期加自然月，自动处理月末（如 1 月 31 日 + 1 月 → 2 月最后一天）。
 *
 * @returns YYYY-MM-DD；失败返回空字符串
 */
export function addMonths(value: string | Date, months: number): string {
  const date = parseDateText(value);
  if (!date) return '';
  const day = date.getDate();
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return formatISODate(target);
}

/** 判断两个日期是否为同一天 */
export function isSameDay(a: string | Date, b: string | Date): boolean {
  const left = toDayNumber(a);
  const right = toDayNumber(b);
  return left !== null && right !== null && left === right;
}

/** 是否有效日期文本 */
export function isValidDateText(value: unknown): value is string {
  return typeof value === 'string' && parseDateText(value) !== null;
}

/** 本地今天的 YYYY-MM-DD */
export function todayISO(): string {
  return formatISODate(new Date());
}
