/**
 * 招商银行信用卡账单适配器
 *
 * 真实导出格式：CSV 开头有「招商银行信用卡交易明细」等说明行，
 * 表头为「交易日期,记账日期,交易摘要,人民币金额,卡号后四位,交易商户,交易类型」。
 * 日期常见 `2026/11/15` 或 `20261115`，金额可能带 `¥` 与千分位。
 *
 * 解析复用 bank-credit.ts 的 `parseCreditBillWithProfile`，本文件只负责
 * 招行专属列名与嗅探规则，避免与通用信用卡格式互相误判。
 */

import type { BillParseResult } from '../../types';
import { findHeaderRow, parseCsv } from './parse';
import { parseCreditBillWithProfile, type CreditBillProfile } from './bank-credit';

/** 招行专属表头特征：人民币金额 + 记账日期 */
const CMB_HEADER_REQUIRED = ['人民币金额', '记账日期'] as const;
/** 文件头（表头之前说明行）命中「招商银行」时，用通用日期+金额列兜底 */
const FALLBACK_HEADER_REQUIRED = ['交易日期', '金额'] as const;
/** 招行银行名（只允许出现在表头之前的说明行） */
const CMB_BANK_NAME = /招商银行/;

/** 招行信用卡列配置 */
const CMB_PROFILE: CreditBillProfile = {
  source: 'cmb-credit',
  label: '招商银行信用卡账单',
  dateColumns: ['交易日期', '记账日期'],
  postDateColumns: ['记账日期'],
  amountColumns: ['人民币金额', '交易金额', '人民币金额(元)', '金额(元)', '金额'],
  descriptionColumns: ['交易摘要', '摘要', '交易描述', '备注'],
  merchantColumns: ['交易商户', '商户名称', '商户'],
  typeColumns: ['交易类型', '交易类别'],
  cardColumns: ['卡号后四位', '卡号'],
  expenseKeywords: ['消费', '支出', 'purchase', 'debit', 'payment'],
  idPrefix: 'cmb-credit',
};

/**
 * 判断文本是否为招商银行信用卡账单（用于统一入口的格式嗅探）。
 *
 * 优先看表头是否含「人民币金额」+「记账日期」；否则仅当表头之前的
 * 说明行出现「招商银行」时才判定，避免把商户名恰好是招商银行的
 * 通用信用卡账单误判为招行格式。
 *
 * @param text 解码后的文本
 */
export function looksLikeCmbCredit(text: string): boolean {
  const rows = parseCsv(text);
  if (findHeaderRow(rows, CMB_HEADER_REQUIRED) >= 0) return true;

  const headerIndex = findHeaderRow(rows, FALLBACK_HEADER_REQUIRED);
  if (headerIndex < 0) return false;
  return rows
    .slice(0, headerIndex)
    .some((row) => CMB_BANK_NAME.test(row.join(',')));
}

/**
 * 解析招商银行信用卡账单 CSV。
 *
 * @param text 解码后的 CSV 全文
 * @returns 仅包含消费/支出的交易记录与解析提示
 * @throws 找不到招行表头时抛出错误
 */
export function parseCmbCreditBill(text: string): BillParseResult {
  return parseCreditBillWithProfile(text, CMB_PROFILE);
}