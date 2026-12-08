/**
 * 支付宝账单适配器
 *
 * 真实导出格式：表头前有「支付宝交易记录明细查询」等说明行，
 * 表尾有 `----------` 分隔线与「已支出」统计行，需要自动定位并过滤。
 */

import type { BillParseResult, Transaction } from '../../types';
import { normalizeDateText } from '../utils/date';
import { parseMoney } from '../utils/money';
import { logger } from '../utils/logger';
import {
  cellAt,
  findHeaderRow,
  isBlankRow,
  isSeparatorOrSummaryRow,
  parseCsv,
  resolveColumn,
} from './parse';

const log = logger.child('csv.alipay');

/** 支付宝表头关键词 */
const HEADER_REQUIRED = ['交易时间', '金额'] as const;

/** 金额列候选名 */
const AMOUNT_COLUMNS = ['金额', '金额(元)', '金额（元）'] as const;

/** 视为无效的订单状态（未实际扣款） */
const INVALID_STATUSES = ['交易关闭', '已关闭', '等待付款', '交易失败', '已退款'];

/**
 * 判断文本是否为支付宝账单（用于统一入口的格式嗅探）。
 *
 * @param text 解码后的文本
 */
export function looksLikeAlipay(text: string): boolean {
  return /支付宝|alipay/i.test(text.slice(0, 2000));
}

/**
 * 解析支付宝账单 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含「支出」的交易记录与解析提示
 * @throws 找不到表头时抛出错误
 */
export function parseAlipayBill(text: string): BillParseResult {
  const rows = parseCsv(text);
  const headerIndex = findHeaderRow(rows, HEADER_REQUIRED);
  if (headerIndex < 0) {
    throw new Error('未找到支付宝账单表头（需要「交易时间」「金额」列）');
  }

  const header = rows[headerIndex];
  const col = {
    date: resolveColumn(header, ['交易时间', '发生时间', '时间']),
    category: resolveColumn(header, ['交易分类', '交易类型', '分类']),
    merchant: resolveColumn(header, ['交易对方', '对方', '商户名称']),
    description: resolveColumn(header, ['商品说明', '商品名称', '备注']),
    direction: resolveColumn(header, ['收/支', '收支', '收/支类型']),
    amount: resolveColumn(header, AMOUNT_COLUMNS),
    status: resolveColumn(header, ['交易状态', '状态']),
    orderNo: resolveColumn(header, ['订单号', '交易号', '流水号']),
  };

  const warnings: string[] = [];
  if (col.direction < 0) warnings.push('支付宝账单缺少「收/支」列，无法区分收入与支出');
  if (col.merchant < 0) warnings.push('支付宝账单缺少「交易对方」列，部分记录将使用商品说明');
  if (col.amount < 0) throw new Error('支付宝账单缺少「金额」列');

  const transactions: Transaction[] = [];
  let skipped = 0;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (isBlankRow(row) || isSeparatorOrSummaryRow(row)) continue;

    const direction = cellAt(row, col.direction);
    // 有「收/支」列时严格要求为「支出」；缺失该列才按全部记录处理（已在 warnings 提示）
    if (col.direction >= 0 && direction !== '支出') continue;

    const status = cellAt(row, col.status);
    if (status && INVALID_STATUSES.some((item) => status.includes(item))) {
      skipped += 1;
      continue;
    }

    const date = normalizeDateText(cellAt(row, col.date));
    const amount = parseMoney(cellAt(row, col.amount));
    const description = cellAt(row, col.description);
    const merchant = cellAt(row, col.merchant) || description;
    if (!date || amount === null || amount <= 0 || !merchant) {
      skipped += 1;
      continue;
    }

    transactions.push({
      id: `alipay-${cellAt(row, col.orderNo) || `${date}-${transactions.length}`}`,
      date,
      merchant,
      rawMerchant: merchant,
      amount,
      source: 'alipay',
      description: description || undefined,
      category: cellAt(row, col.category) || undefined,
      status: status || undefined,
    });
  }

  if (skipped > 0) warnings.push(`支付宝账单有 ${skipped} 行无法解析或已跳过`);
  log.info('支付宝账单解析完成', { total: transactions.length, skipped, headerIndex });
  return { transactions, warnings };
}
