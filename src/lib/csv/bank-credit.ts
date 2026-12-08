/**
 * 银行信用卡账单适配器
 *
 * 主流银行（招行/工行/建行/中信等）导出的 CSV 通常带说明行，
 * 表头为「交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型」，
 * 部分银行提供英文表头「Transaction Date,Posting Date,Description,Amount」。
 *
 * 招行/建行等专属格式通过 `CreditBillProfile` 复用本文件的核心解析逻辑，
 * 只在各自适配器中提供列名与来源差异（见 cmb-credit.ts / ccb-credit.ts）。
 *
 * 只保留消费/支出：金额必须为正数；存在「交易类型」列时还要求类型为消费/支出。
 */

import type { BillParseResult, BillSource, Transaction } from '../../types';
import { formatISODate, normalizeDateText } from '../utils/date';
import { parseMoney } from '../utils/money';
import { logger } from '../utils/logger';
import { cellAt, isBlankRow, isSeparatorOrSummaryRow, parseCsv, resolveColumn } from './parse';

const log = logger.child('csv.bank-credit');

/** 信用卡类账单的列名与来源配置（通用格式与银行专属格式共用） */
export interface CreditBillProfile {
  /** 账单来源 */
  source: BillSource;
  /** 用于错误信息与日志的账单名称 */
  label: string;
  /** 交易日期列候选 */
  dateColumns: readonly string[];
  /** 记账日期列候选（主日期为空时兜底） */
  postDateColumns: readonly string[];
  /** 金额列候选 */
  amountColumns: readonly string[];
  /** 摘要列候选 */
  descriptionColumns: readonly string[];
  /** 商户列候选 */
  merchantColumns: readonly string[];
  /** 交易类型列候选 */
  typeColumns: readonly string[];
  /** 卡号列候选 */
  cardColumns: readonly string[];
  /** 视为「支出」的交易类型关键词（小写匹配） */
  expenseKeywords: readonly string[];
  /** 交易 id 前缀 */
  idPrefix: string;
}

/** 通用信用卡账单配置 */
const DEFAULT_CREDIT_PROFILE: CreditBillProfile = {
  source: 'bank-credit',
  label: '银行信用卡账单',
  dateColumns: ['交易日期', '记账日期', 'Transaction Date', 'Posting Date', 'Date'],
  postDateColumns: ['记账日期', 'Posting Date'],
  amountColumns: ['交易金额', 'Amount', '金额(元)', '金额（元）', '金额'],
  descriptionColumns: ['交易摘要', '摘要', '交易描述', 'Description', '交易说明', '备注'],
  merchantColumns: ['交易商户', '商户名称', 'Merchant', '商户'],
  typeColumns: ['交易类型', '交易类别', 'Transaction Type', 'Type'],
  cardColumns: ['卡号后四位', '卡号', 'Card'],
  expenseKeywords: ['消费', '支出', 'purchase', 'debit', 'payment'],
  idPrefix: 'bank-credit',
};

/** 匹配 11/15/2026（月/日/年） */
const US_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]|$)/;

/** 解析 11/15/2026，其余格式交给通用日期工具 */
function normalizeBankDate(raw: string): string {
  const text = raw.trim();
  const match = US_DATE.exec(text);
  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    const year = Number(match[3]);
    const date = new Date(year, month - 1, day);
    const valid =
      date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    return valid ? formatISODate(date) : '';
  }
  return normalizeDateText(text);
}

/** 在前 60 行中定位同时含日期列与金额列的表头行 */
function locateHeader(
  rows: readonly string[][],
  profile: CreditBillProfile,
): { index: number; header: string[] } | null {
  const limit = Math.min(rows.length, 60);
  for (let i = 0; i < limit; i += 1) {
    const header = rows[i];
    const date = resolveColumn(header, profile.dateColumns);
    const amount = resolveColumn(header, profile.amountColumns);
    if (date >= 0 && amount >= 0) return { index: i, header };
  }
  return null;
}

/**
 * 判断文本是否为银行信用卡账单（用于统一入口的格式嗅探）。
 *
 * @param text 解码后的文本
 */
export function looksLikeBankCredit(text: string): boolean {
  const head = text.slice(0, 2000);
  const hasDate = /交易日期|Transaction\s*Date/i.test(head);
  const hasAmount = /交易金额|金额|\bAmount\b/i.test(head);
  if (!hasDate || !hasAmount) return false;
  // 含对方户名/账户余额类列的是储蓄卡流水，不是信用卡账单
  return !/对方户名|对方账号|对方名称|账户余额|\bBalance\b/i.test(head);
}

/**
 * 按给定列配置解析信用卡类账单（通用/招行/建行共用）。
 *
 * @param text 解码后的 CSV 全文
 * @param profile 列名与来源配置
 * @returns 仅包含消费/支出的交易记录与解析提示
 * @throws 找不到表头或金额列时抛出错误
 */
export function parseCreditBillWithProfile(
  text: string,
  profile: CreditBillProfile,
): BillParseResult {
  const rows = parseCsv(text);
  const located = locateHeader(rows, profile);
  if (!located) {
    throw new Error(
      `未找到${profile.label}表头（需要「${profile.dateColumns[0]}」与「${profile.amountColumns[0]}」列）`,
    );
  }

  const { header, index: headerIndex } = located;
  const col = {
    date: resolveColumn(header, profile.dateColumns),
    postDate: resolveColumn(header, profile.postDateColumns),
    amount: resolveColumn(header, profile.amountColumns),
    description: resolveColumn(header, profile.descriptionColumns),
    merchant: resolveColumn(header, profile.merchantColumns),
    type: resolveColumn(header, profile.typeColumns),
    card: resolveColumn(header, profile.cardColumns),
  };

  const warnings: string[] = [];
  if (col.type < 0) warnings.push(`${profile.label}缺少「交易类型」列，仅按金额正负过滤`);
  if (col.merchant < 0) warnings.push(`${profile.label}缺少「交易商户」列，将使用交易摘要作为商户`);

  const transactions: Transaction[] = [];
  let skipped = 0;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (isBlankRow(row) || isSeparatorOrSummaryRow(row)) continue;

    const type = cellAt(row, col.type);
    if (col.type >= 0) {
      const typeText = type.toLowerCase();
      const isExpense = profile.expenseKeywords.some((keyword) => typeText.includes(keyword));
      if (!isExpense) continue;
    }

    const amount = parseMoney(cellAt(row, col.amount));
    // 负数为退款/冲正，零金额无意义：均不算消费
    if (amount === null || amount <= 0) {
      skipped += 1;
      continue;
    }

    let date = normalizeBankDate(cellAt(row, col.date));
    if (!date && col.postDate >= 0) date = normalizeBankDate(cellAt(row, col.postDate));
    const description = cellAt(row, col.description);
    const merchant = cellAt(row, col.merchant) || description;
    if (!date || !merchant) {
      skipped += 1;
      continue;
    }

    const card = cellAt(row, col.card);
    transactions.push({
      id: `${profile.idPrefix}-${card || 'card'}-${date}-${transactions.length}`,
      date,
      merchant,
      rawMerchant: merchant,
      amount,
      source: profile.source,
      description: description || undefined,
      category: type || undefined,
    });
  }

  if (skipped > 0) warnings.push(`${profile.label}有 ${skipped} 行非支出或无法解析，已跳过`);
  log.info(`${profile.label}解析完成`, {
    source: profile.source,
    total: transactions.length,
    skipped,
    headerIndex,
  });
  return { transactions, warnings };
}

/**
 * 解析银行信用卡账单 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含消费/支出的交易记录与解析提示
 * @throws 找不到表头或金额列时抛出错误
 */
export function parseBankCreditBill(text: string): BillParseResult {
  return parseCreditBillWithProfile(text, DEFAULT_CREDIT_PROFILE);
}