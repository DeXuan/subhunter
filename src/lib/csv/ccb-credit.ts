/**
 * 中国建设银行信用卡账单适配器
 *
 * 真实导出格式：CSV 开头有「中国建设银行信用卡交易明细」等说明行，
 * 表头为「交易日期,交易地点,交易金额,账户余额,交易摘要」。
 * 日期常见 `2026-11-15` 或 `20261115`，金额可能带 `¥` 与千分位。
 *
 * 解析复用 bank-credit.ts 的 `parseCreditBillWithProfile`，本文件只负责
 * 建行专属列名与嗅探规则，「交易地点」作为商户名来源。
 */

import type { BillParseResult } from '../../types';
import { findHeaderRow, parseCsv } from './parse';
import { parseCreditBillWithProfile, type CreditBillProfile } from './bank-credit';

/** 建行专属表头特征：交易地点 + 账户余额 + 交易金额 */
const CCB_HEADER_REQUIRED = ['交易地点', '账户余额', '交易金额'] as const;
/** 文件头（表头之前说明行）命中「建设银行」时，用通用日期+金额列兜底 */
const FALLBACK_HEADER_REQUIRED = ['交易日期', '金额'] as const;
/** 建行银行名（只允许出现在表头之前的说明行） */
const CCB_BANK_NAME = /中国建设银行|建设银行/;

/** 建行信用卡列配置 */
const CCB_PROFILE: CreditBillProfile = {
  source: 'ccb-credit',
  label: '建设银行信用卡账单',
  dateColumns: ['交易日期', '记账日期'],
  postDateColumns: ['记账日期'],
  amountColumns: ['交易金额', '人民币金额', '金额(元)', '金额'],
  descriptionColumns: ['交易摘要', '摘要', '交易描述', '备注'],
  merchantColumns: ['交易商户', '交易地点', '商户名称', '商户'],
  typeColumns: ['交易类型', '交易类别'],
  cardColumns: ['卡号后四位', '卡号'],
  expenseKeywords: ['消费', '支出', 'purchase', 'debit', 'payment'],
  idPrefix: 'ccb-credit',
};

/**
 * 判断文本是否为建设银行信用卡账单（用于统一入口的格式嗅探）。
 *
 * 优先看表头是否同时含「交易地点」「账户余额」「交易金额」；否则仅当
 * 表头之前的说明行出现「建设银行」时才判定，避免把商户名恰好是
 * 建设银行的通用信用卡账单误判为建行格式。
 *
 * @param text 解码后的文本
 */
export function looksLikeCcbCredit(text: string): boolean {
  const rows = parseCsv(text);
  if (findHeaderRow(rows, CCB_HEADER_REQUIRED) >= 0) return true;

  const headerIndex = findHeaderRow(rows, FALLBACK_HEADER_REQUIRED);
  if (headerIndex < 0) return false;
  return rows
    .slice(0, headerIndex)
    .some((row) => CCB_BANK_NAME.test(row.join(',')));
}

/**
 * 解析建设银行信用卡账单 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含消费/支出的交易记录与解析提示
 * @throws 找不到建行表头时抛出错误
 */
export function parseCcbCreditBill(text: string): BillParseResult {
  return parseCreditBillWithProfile(text, CCB_PROFILE);
}