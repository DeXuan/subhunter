/**
 * Worker 友好的解析入口：接收 ArrayBuffer 而非 File
 *
 * 与 `detectAndParse` 逻辑一致，但可在 Web Worker 中安全调用（不依赖 DOM）。
 */

import type { BillSource, ParsedBill } from '../../types';
import { parseAlipayBill, looksLikeAlipay } from './alipay';
import { parseWechatBill, looksLikeWechat } from './wechat';
import { parseBankCreditBill, looksLikeBankCredit } from './bank-credit';
import { parseBankDebitBill, looksLikeBankDebit } from './bank-debit';
import { parseCmbCreditBill, looksLikeCmbCredit } from './cmb-credit';
import { parseIcbcDebitBill, looksLikeIcbcDebit } from './icbc-debit';
import { parseCcbCreditBill, looksLikeCcbCredit } from './ccb-credit';
import { decodeBuffer } from './detect';

function sniffSource(text: string): BillSource | null {
  // 银行专属格式优先于通用规则，避免招行/工行/建行被通用适配器先吞掉
  if (looksLikeCmbCredit(text)) return 'cmb-credit';
  if (looksLikeCcbCredit(text)) return 'ccb-credit';
  if (looksLikeIcbcDebit(text)) return 'icbc-debit';
  if (looksLikeBankCredit(text)) return 'bank-credit';
  if (looksLikeBankDebit(text)) return 'bank-debit';

  const alipay = looksLikeAlipay(text);
  const wechat = looksLikeWechat(text);
  if (wechat && !alipay) return 'wechat';
  if (alipay && !wechat) return 'alipay';
  if (wechat && alipay) {
    // 两者都命中时取关键词更靠前的一方，与历史行为一致
    return text.search(/微信支付|微信账单|wechat/i) < text.search(/支付宝|alipay/i)
      ? 'wechat'
      : 'alipay';
  }
  return null;
}

/**
 * 从 ArrayBuffer 解析账单（Worker 内使用）。
 *
 * @param buffer 文件原始字节
 * @returns 统一结构的账单解析结果
 */
export function detectAndParseBuffer(buffer: ArrayBuffer): ParsedBill {
  if (buffer.byteLength === 0) {
    throw new Error('文件为空，请确认导出的账单是否完整');
  }

  const { text, encoding } = decodeBuffer(buffer);
  if (!text.trim()) {
    throw new Error('账单内容为空，无法解析');
  }

  let source = sniffSource(text);
  let parse: (input: string) => { transactions: ParsedBill['transactions']; warnings: string[] };

  if (source === 'bank-credit') {
    parse = parseBankCreditBill;
  } else if (source === 'bank-debit') {
    parse = parseBankDebitBill;
  } else if (source === 'cmb-credit') {
    parse = parseCmbCreditBill;
  } else if (source === 'icbc-debit') {
    parse = parseIcbcDebitBill;
  } else if (source === 'ccb-credit') {
    parse = parseCcbCreditBill;
  } else if (source === 'wechat') {
    parse = parseWechatBill;
  } else if (source === 'alipay') {
    parse = parseAlipayBill;
  } else {
    const isWechatHeader = /金额[（(]元[）)]/.test(text);
    source = isWechatHeader ? 'wechat' : 'alipay';
    parse = isWechatHeader ? parseWechatBill : parseAlipayBill;
  }

  const { transactions, warnings } = parse(text);
  if (transactions.length === 0) {
    warnings.push('未解析到任何支出记录，请确认账单区间与文件格式');
  }

  return { source, transactions, warnings, encoding };
}