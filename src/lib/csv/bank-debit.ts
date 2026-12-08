/**
 * 银行储蓄卡流水适配器
 *
 * 典型导出表头：交易时间,交易类型,交易金额,余额,对方户名,摘要。
 * 支出在流水中为负数（-25.00），这里统一转为正数金额；
 * 转账/工资/利息等非订阅流水直接跳过，余额列只读取不使用。
 */

import type { BillParseResult, Transaction } from '../../types';
import { normalizeDateText } from '../utils/date';
import { parseMoney } from '../utils/money';
import { logger } from '../utils/logger';
import { cellAt, isBlankRow, isSeparatorOrSummaryRow, parseCsv, resolveColumn } from './parse';

const log = logger.child('csv.bank-debit');

/** 日期列候选 */
const DATE_COLUMNS = ['交易时间', '交易日期', '记账日期', '发生时间', 'Transaction Time'] as const;
/** 金额列候选 */
const AMOUNT_COLUMNS = ['交易金额', '发生额', '金额(元)', '金额（元）', '金额', 'Amount'] as const;
/** 交易类型列候选 */
const TYPE_COLUMNS = ['交易类型', '交易类别', '业务类型', 'Type'] as const;
/** 对方户名列候选 */
const COUNTERPARTY_COLUMNS = ['对方户名', '对方名称', '交易对方', '收款人', 'Counterparty'] as const;
/** 摘要列候选 */
const DESCRIPTION_COLUMNS = ['摘要', '交易摘要', '附言', '备注', 'Description'] as const;

/** 非订阅流水类型（转账/工资/利息等，命中即跳过） */
const SKIP_TYPE_KEYWORDS = ['转账', '工资', '利息', '退款', '收入', '代发', '理财'] as const;

/** 在前 60 行中定位同时含日期列与金额列的表头行 */
function locateHeader(rows: readonly string[][]): { index: number; header: string[] } | null {
  const limit = Math.min(rows.length, 60);
  for (let i = 0; i < limit; i += 1) {
    const header = rows[i];
    const date = resolveColumn(header, DATE_COLUMNS);
    const amount = resolveColumn(header, AMOUNT_COLUMNS);
    if (date >= 0 && amount >= 0) return { index: i, header };
  }
  return null;
}

/**
 * 判断文本是否为银行储蓄卡流水（用于统一入口的格式嗅探）。
 *
 * 需要同时出现「对方户名 / 账户余额」类列与「交易金额 / 发生额」类列，
 * 借此与支付宝（余额宝）和信用卡账单区分。
 *
 * @param text 解码后的文本
 */
export function looksLikeBankDebit(text: string): boolean {
  const head = text.slice(0, 2000);
  const hasAccountColumn = /对方户名|对方账号|账户余额/i.test(head);
  const hasAmount = /交易金额|发生额/i.test(head);
  return hasAccountColumn && hasAmount;
}

/**
 * 解析银行储蓄卡流水 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含支出（负数转正）的交易记录与解析提示
 * @throws 找不到表头时抛出错误
 */
export function parseBankDebitBill(text: string): BillParseResult {
  const rows = parseCsv(text);
  const located = locateHeader(rows);
  if (!located) {
    throw new Error('未找到银行储蓄卡流水表头（需要「交易时间」与「交易金额」列）');
  }

  const { header, index: headerIndex } = located;
  const col = {
    date: resolveColumn(header, DATE_COLUMNS),
    amount: resolveColumn(header, AMOUNT_COLUMNS),
    type: resolveColumn(header, TYPE_COLUMNS),
    counterparty: resolveColumn(header, COUNTERPARTY_COLUMNS),
    description: resolveColumn(header, DESCRIPTION_COLUMNS),
  };

  const warnings: string[] = [];
  if (col.type < 0) warnings.push('储蓄卡流水缺少「交易类型」列，无法排除转账/工资/利息');
  if (col.counterparty < 0) warnings.push('储蓄卡流水缺少「对方户名」列，将使用摘要作为商户');

  const transactions: Transaction[] = [];
  let skipped = 0;
  let incomeSkipped = 0;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (isBlankRow(row) || isSeparatorOrSummaryRow(row)) continue;

    const type = cellAt(row, col.type);
    if (type && SKIP_TYPE_KEYWORDS.some((keyword) => type.includes(keyword))) {
      skipped += 1;
      continue;
    }

    const rawAmount = parseMoney(cellAt(row, col.amount));
    if (rawAmount === null || rawAmount === 0) {
      skipped += 1;
      continue;
    }
    // 正数为收入（转入/工资等），不算订阅支出
    if (rawAmount > 0) {
      incomeSkipped += 1;
      continue;
    }

    const date = normalizeDateText(cellAt(row, col.date));
    const description = cellAt(row, col.description);
    const merchant = cellAt(row, col.counterparty) || description;
    const amount = Math.abs(rawAmount);
    if (!date || !merchant || amount <= 0) {
      skipped += 1;
      continue;
    }

    transactions.push({
      id: `bank-debit-${date}-${transactions.length}`,
      date,
      merchant,
      rawMerchant: merchant,
      amount,
      source: 'bank-debit',
      description: description || undefined,
      category: type || undefined,
    });
  }

  if (incomeSkipped > 0) warnings.push(`储蓄卡流水跳过 ${incomeSkipped} 笔收入记录`);
  if (skipped > 0) warnings.push(`储蓄卡流水有 ${skipped} 行非支出或无法解析，已跳过`);
  log.info('储蓄卡流水解析完成', {
    total: transactions.length,
    skipped,
    incomeSkipped,
    headerIndex,
  });
  return { transactions, warnings };
}