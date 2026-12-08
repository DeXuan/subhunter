/**
 * JSON 导入导出
 *
 * 导出结构固定为 `{ app, version, exportedAt, subscriptions }`，
 * 导入时兼容裸数组与旧版 `{ data: [...] }` 结构，尽量不丢用户数据。
 */

import type { ExportPayload, Subscription } from '../../types';
import { cycleLabel } from '../../hooks/subscriptionUtils';
import { categoryOf } from '../categories';
import { annualEquivalent, monthlyEquivalent } from '../stats';
import { logger } from '../utils/logger';

const log = logger.child('storage.export');

/** 备份格式版本 */
export const EXPORT_VERSION = 1;
/** 备份标识 */
export const EXPORT_APP = 'subhunter';

/** 判断是否为对象记录 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** 判断是否像一条订阅 */
function isSubscriptionLike(value: unknown): value is Subscription {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.amount === 'number' &&
    typeof value.cycle === 'string'
  );
}

/**
 * 创建导出载荷。
 *
 * @param subscriptions 订阅列表
 * @param now 导出时间（测试可注入）
 */
export function createExportPayload(
  subscriptions: readonly Subscription[],
  now: Date = new Date(),
): ExportPayload {
  return {
    app: EXPORT_APP,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    subscriptions: [...subscriptions],
  };
}

/**
 * 序列化订阅列表为 JSON 字符串。
 *
 * @param subscriptions 订阅列表
 * @param pretty 是否缩进美化，默认 true
 */
export function serializeExport(
  subscriptions: readonly Subscription[],
  pretty = true,
): string {
  return JSON.stringify(createExportPayload(subscriptions), null, pretty ? 2 : undefined);
}

/**
 * 创建导出 Blob。
 *
 * @param subscriptions 订阅列表
 */
export function createExportBlob(subscriptions: readonly Subscription[]): Blob {
  return new Blob([serializeExport(subscriptions)], { type: 'application/json;charset=utf-8' });
}

/**
 * 解析导入的 JSON 文本。
 *
 * 支持三种结构：标准备份对象、裸数组、`{ data: [...] }`。
 *
 * @param input JSON 文本
 * @returns 解析出的订阅列表
 * @throws JSON 非法或结构不符时抛出可读错误
 */
export function parseExport(input: string): Subscription[] {
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch {
    throw new Error('文件不是有效的 JSON 备份');
  }

  let list: unknown;
  if (Array.isArray(data)) {
    list = data;
  } else if (isRecord(data)) {
    list = data.subscriptions ?? data.data;
  }

  if (!Array.isArray(list)) {
    throw new Error('JSON 备份缺少 subscriptions 数组');
  }

  const subscriptions = list.filter(isSubscriptionLike);
  if (subscriptions.length !== list.length) {
    log.warn('导入时忽略了部分无效订阅记录', {
      total: list.length,
      valid: subscriptions.length,
    });
  }
  return subscriptions;
}

/**
 * 校验备份文本并返回统计信息（不写库）。
 *
 * @param input JSON 文本
 */
export function inspectExport(input: string): { total: number; exportedAt?: string } {
  // 先走 parseExport，确保非法 JSON / 结构错误时给出统一可读错误
  const subscriptions = parseExport(input);
  const data: unknown = JSON.parse(input);
  return {
    total: subscriptions.length,
    exportedAt: isRecord(data) && typeof data.exportedAt === 'string' ? data.exportedAt : undefined,
  };
}

/** CSV 表头（列顺序固定） */
const CSV_HEADERS = [
  '名称',
  '商户',
  '金额',
  '周期',
  '月均',
  '年化',
  '下次扣款',
  '状态',
  '分类',
  '支付方式',
  '备注',
] as const;

/** CSV 公式注入前缀（OWASP：= + - @ 以及制表符/回车开头） */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** 转义单个 CSV 字段：防公式注入 + 含逗号 / 引号 / 换行时整体加引号，内部引号翻倍 */
function escapeCsvField(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** 金额格式化为两位小数字符串（非法值按 0 处理） */
function formatCsvAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(2);
}

/** 下次扣款日期只保留 YYYY-MM-DD */
function formatCsvDate(value?: string): string {
  return value ? value.slice(0, 10) : '';
}

/**
 * 序列化订阅列表为 CSV 文本（不含 BOM，下载时由调用方补上）。
 *
 * 列：名称,商户,金额,周期,月均,年化,下次扣款,状态,分类,支付方式,备注
 *
 * @param subscriptions 订阅列表
 */
export function subscriptionsToCsv(subscriptions: readonly Subscription[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')];
  for (const subscription of subscriptions) {
    const fields = [
      subscription.name,
      subscription.merchant,
      formatCsvAmount(subscription.amount),
      cycleLabel(subscription.cycle),
      formatCsvAmount(monthlyEquivalent(subscription)),
      formatCsvAmount(annualEquivalent(subscription)),
      formatCsvDate(subscription.nextChargeDate),
      subscription.status === 'canceled' ? '已取消' : '进行中',
      categoryOf(subscription.category),
      subscription.paymentMethod?.trim() ?? '',
      subscription.notes ?? '',
    ];
    lines.push(fields.map(escapeCsvField).join(','));
  }
  return lines.join('\n');
}
