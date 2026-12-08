/**
 * 中国工商银行储蓄卡流水适配器
 *
 * 真实导出表头：「交易日期,摘要,交易场所,收入金额,支出金额,余额,对方户名」。
 * 日期常见 `2026-11-15` 或 `20261115`；收入与支出分列，只有「支出金额」
 * 列大于零的记录才是消费，收入金额/余额只用于识别与跳过。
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

const log = logger.child('csv.icbc-debit');

/** 工行专属表头特征：收入金额 + 支出金额 + 余额 */
const ICBC_HEADER_REQUIRED = ['收入金额', '支出金额', '余额'] as const;
/** 文件头（表头之前说明行）命中「工商银行」时的兜底表头 */
const FALLBACK_HEADER_REQUIRED = ['交易日期', '支出金额'] as const;
/** 工行银行名（只允许出现在表头之前的说明行） */
const ICBC_BANK_NAME = /中国工商银行|工商银行/;

/** 日期列候选 */
const DATE_COLUMNS = ['交易日期', '交易时间', '记账日期'] as const;
/** 摘要列候选 */
const SUMMARY_COLUMNS = ['摘要', '交易摘要', '附言', '备注'] as const;
/** 交易场所列候选 */
const PLACE_COLUMNS = ['交易场所', '交易地点'] as const;
/** 收入金额列候选（只用于区分收入，不进入结果） */
const INCOME_COLUMNS = ['收入金额', '收入'] as const;
/** 支出金额列候选（唯一的消费来源） */
const EXPENSE_COLUMNS = ['支出金额', '支出'] as const;
/** 对方户名列候选 */
const COUNTERPARTY_COLUMNS = ['对方户名', '对方名称', '交易对方'] as const;

/** 非订阅流水摘要（转账/工资/利息等，命中即跳过） */
const SKIP_SUMMARY_KEYWORDS = ['转账', '工资', '利息', '退款', '收入', '代发', '理财'] as const;

/** 在前 60 行中定位同时含日期列与支出金额列的表头行 */
function locateHeader(rows: readonly string[][]): { index: number; header: string[] } | null {
  const limit = Math.min(rows.length, 60);
  for (let i = 0; i < limit; i += 1) {
    const header = rows[i];
    const date = resolveColumn(header, DATE_COLUMNS);
    const expense = resolveColumn(header, EXPENSE_COLUMNS);
    if (date >= 0 && expense >= 0) return { index: i, header };
  }
  return null;
}

/**
 * 判断文本是否为中国工商银行储蓄卡流水（用于统一入口的格式嗅探）。
 *
 * 优先看表头是否同时含「收入金额」「支出金额」「余额」；否则仅当表头
 * 之前的说明行出现「工商银行」时才判定，避免误伤通用储蓄卡格式。
 *
 * @param text 解码后的文本
 */
export function looksLikeIcbcDebit(text: string): boolean {
  const rows = parseCsv(text);
  if (findHeaderRow(rows, ICBC_HEADER_REQUIRED) >= 0) return true;

  const headerIndex = findHeaderRow(rows, FALLBACK_HEADER_REQUIRED);
  if (headerIndex < 0) return false;
  return rows
    .slice(0, headerIndex)
    .some((row) => ICBC_BANK_NAME.test(row.join(',')));
}

/**
 * 解析中国工商银行储蓄卡流水 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含支出（来自「支出金额」列）的交易记录与解析提示
 * @throws 找不到工行表头时抛出错误
 */
export function parseIcbcDebitBill(text: string): BillParseResult {
  const rows = parseCsv(text);
  const located = locateHeader(rows);
  if (!located) {
    throw new Error('未找到中国工商银行储蓄卡流水表头（需要「交易日期」与「支出金额」列）');
  }

  const { header, index: headerIndex } = located;
  const col = {
    date: resolveColumn(header, DATE_COLUMNS),
    summary: resolveColumn(header, SUMMARY_COLUMNS),
    place: resolveColumn(header, PLACE_COLUMNS),
    income: resolveColumn(header, INCOME_COLUMNS),
    expense: resolveColumn(header, EXPENSE_COLUMNS),
    counterparty: resolveColumn(header, COUNTERPARTY_COLUMNS),
  };

  const warnings: string[] = [];
  if (col.counterparty < 0) {
    warnings.push('工商银行储蓄卡流水缺少「对方户名」列，将使用交易场所或摘要作为商户');
  }

  const transactions: Transaction[] = [];
  let skipped = 0;
  let incomeSkipped = 0;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (isBlankRow(row) || isSeparatorOrSummaryRow(row)) continue;

    const summary = cellAt(row, col.summary);
    const expense = parseMoney(cellAt(row, col.expense));
    if (expense === null || expense === 0) {
      const income = parseMoney(cellAt(row, col.income));
      if (income !== null && income > 0) incomeSkipped += 1;
      else skipped += 1;
      continue;
    }

    if (summary && SKIP_SUMMARY_KEYWORDS.some((keyword) => summary.includes(keyword))) {
      skipped += 1;
      continue;
    }

    const date = normalizeDateText(cellAt(row, col.date));
    const place = cellAt(row, col.place);
    const merchant = cellAt(row, col.counterparty) || place || summary;
    const amount = Math.abs(expense);
    if (!date || !merchant || amount <= 0) {
      skipped += 1;
      continue;
    }

    transactions.push({
      id: `icbc-debit-${date}-${transactions.length}`,
      date,
      merchant,
      rawMerchant: merchant,
      amount,
      source: 'icbc-debit',
      description: summary || place || undefined,
    });
  }

  if (incomeSkipped > 0) warnings.push(`工商银行储蓄卡流水跳过 ${incomeSkipped} 笔收入记录`);
  if (skipped > 0) warnings.push(`工商银行储蓄卡流水有 ${skipped} 行非支出或无法解析，已跳过`);
  log.info('工商银行储蓄卡流水解析完成', {
    total: transactions.length,
    skipped,
    incomeSkipped,
    headerIndex,
  });
  return { transactions, warnings };
}