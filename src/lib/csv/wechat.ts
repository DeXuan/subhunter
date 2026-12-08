/**
 * 微信支付账单适配器
 *
 * 真实导出格式：UTF-8 BOM，表头含「金额(元)」，
 * 金额带 `¥` 前缀，表尾有「共 X 笔记录」「支出：...」等统计行。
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

const log = logger.child('csv.wechat');

/** 微信表头关键词 */
const HEADER_REQUIRED = ['交易时间', '金额'] as const;

/** 金额列候选名 */
const AMOUNT_COLUMNS = ['金额(元)', '金额（元）', '金额'] as const;

/** 视为无效的订单状态 */
const INVALID_STATUSES = ['已全额退款', '已退款', '支付失败', '交易关闭', '已关闭'];

/**
 * 判断文本是否为微信账单（用于统一入口的格式嗅探）。
 *
 * @param text 解码后的文本
 */
export function looksLikeWechat(text: string): boolean {
  return /微信支付|微信账单|wechat/i.test(text.slice(0, 2000));
}

/**
 * 解析微信支付账单 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含「支出」的交易记录与解析提示
 * @throws 找不到表头时抛出错误
 */
export function parseWechatBill(text: string): BillParseResult {
  const rows = parseCsv(text);
  const headerIndex = findHeaderRow(rows, HEADER_REQUIRED);
  if (headerIndex < 0) {
    throw new Error('未找到微信账单表头（需要「交易时间」「金额」列）');
  }

  const header = rows[headerIndex];
  const col = {
    date: resolveColumn(header, ['交易时间', '时间']),
    type: resolveColumn(header, ['交易类型', '类型']),
    merchant: resolveColumn(header, ['交易对方', '对方', '商户']),
    description: resolveColumn(header, ['商品', '商品说明', '备注']),
    direction: resolveColumn(header, ['收/支', '收支']),
    amount: resolveColumn(header, AMOUNT_COLUMNS),
    status: resolveColumn(header, ['当前状态', '交易状态', '状态']),
    orderNo: resolveColumn(header, ['交易单号', '商户单号', '订单号']),
  };

  const warnings: string[] = [];
  if (col.direction < 0) warnings.push('微信账单缺少「收/支」列，无法区分收入与支出');
  if (col.merchant < 0) warnings.push('微信账单缺少「交易对方」列，部分记录将使用商品名');
  if (col.amount < 0) throw new Error('微信账单缺少「金额(元)」列');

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
      id: `wechat-${cellAt(row, col.orderNo) || `${date}-${transactions.length}`}`,
      date,
      merchant,
      rawMerchant: merchant,
      amount,
      source: 'wechat',
      description: description || undefined,
      category: cellAt(row, col.type) || undefined,
      status: status || undefined,
    });
  }

  if (skipped > 0) warnings.push(`微信账单有 ${skipped} 行无法解析或已跳过`);
  log.info('微信账单解析完成', { total: transactions.length, skipped, headerIndex });
  return { transactions, warnings };
}
