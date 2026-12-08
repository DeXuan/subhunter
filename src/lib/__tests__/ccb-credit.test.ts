import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectAndParse, parseCcbCreditBill } from '../csv';
import { looksLikeBankCredit } from '../csv/bank-credit';
import { looksLikeBankDebit } from '../csv/bank-debit';
import { looksLikeCcbCredit } from '../csv/ccb-credit';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'ccb.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

/** 构造带 UTF-8 BOM 的文件 */
function bomFile(text: string, name = 'ccb-bom.csv'): File {
  const body = new TextEncoder().encode(text);
  const bytes = new Uint8Array(body.length + 3);
  bytes.set([0xef, 0xbb, 0xbf]);
  bytes.set(body, 3);
  return new File([bytes], name, { type: 'text/csv' });
}

/** 读取 GBK fixture 为 File */
function fixtureFile(name: string): File {
  const path = resolve(process.cwd(), 'src/lib/__tests__/fixtures', name);
  return new File([new Uint8Array(readFileSync(path))], name, { type: 'text/csv' });
}

/** 读取 GBK fixture 为文本 */
function fixtureText(name: string): string {
  const path = resolve(process.cwd(), 'src/lib/__tests__/fixtures', name);
  return new TextDecoder('gbk').decode(readFileSync(path));
}

/** 建设银行信用卡真实格式样例（交易地点 + 账户余额 + 交易金额） */
const CCB_CSV = `中国建设银行信用卡交易明细
卡号：**** **** **** 8888
交易日期,交易地点,交易金额,账户余额,交易摘要
2026-11-15,爱奇艺,"¥1,234.56",12345.67,黄金VIP会员连续包月
2026-11-20,腾讯视频,30.00,12315.67,视频会员
20261121,网易云音乐,15.00,12300.67,黑胶会员
2026-11-22,爱奇艺,-25.00,12275.67,退款
合计,,1249.56,,`;

/** 通用信用卡格式（商户名恰好是建设银行，不应被误判为建行账单） */
const GENERIC_CREDIT_CSV = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,爱奇艺会员,25.00,1234,爱奇艺,消费
2026-11-20,2026-11-21,信用卡还款,1000.00,1234,建设银行,还款
`;

describe('建设银行信用卡账单解析', () => {
  it('跳过说明行，只保留消费并归一日期与商户', () => {
    const result = parseCcbCreditBill(CCB_CSV);
    expect(result.transactions).toHaveLength(3);
    expect(result.transactions.every((item) => item.source === 'ccb-credit')).toBe(true);
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].description).toContain('黄金VIP');
  });

  it('千分位与货币符号金额正确解析', () => {
    const result = parseCcbCreditBill(CCB_CSV);
    expect(result.transactions.map((item) => item.amount)).toEqual([1234.56, 30, 15]);
  });

  it('支持 2026-11-15 与 20261121 两种日期格式', () => {
    const result = parseCcbCreditBill(CCB_CSV);
    expect(result.transactions.map((item) => item.date)).toEqual([
      '2026-11-15',
      '2026-11-20',
      '2026-11-21',
    ]);
  });

  it('过滤负数退款与汇总行', () => {
    const result = parseCcbCreditBill(CCB_CSV);
    expect(result.transactions.some((item) => item.amount < 0)).toBe(false);
    expect(result.transactions.some((item) => item.amount === 1249.56)).toBe(false);
  });

  it('缺少交易类型列时按金额正负过滤并给出警告', () => {
    const result = parseCcbCreditBill(CCB_CSV);
    expect(result.warnings.some((item) => item.includes('交易类型'))).toBe(true);
    expect(result.transactions.map((item) => item.amount)).not.toContain(-25);
  });

  it('空文件抛错，只有表头时返回空结果', () => {
    expect(() => parseCcbCreditBill('')).toThrow(/表头/);
    const headerOnly = parseCcbCreditBill('交易日期,交易地点,交易金额,账户余额,交易摘要');
    expect(headerOnly.transactions).toHaveLength(0);
  });

  it('全部为退款时无有效记录', () => {
    const text = `交易日期,交易地点,交易金额,账户余额,交易摘要
2026-11-22,爱奇艺,-25.00,12275.67,退款
`;
    const result = parseCcbCreditBill(text);
    expect(result.transactions).toHaveLength(0);
  });

  it('解析真实 GBK 编码 fixture', async () => {
    const bill = await detectAndParse(fixtureFile('ccb-credit.csv'));
    expect(bill.source).toBe('ccb-credit');
    expect(bill.encoding).toBe('gbk');
    expect(bill.transactions).toHaveLength(3);
    expect(bill.transactions[0].amount).toBe(1234.56);
  });

  it('解析 UTF-8 BOM 编码文件', async () => {
    const bill = await detectAndParse(bomFile(CCB_CSV));
    expect(bill.source).toBe('ccb-credit');
    expect(bill.encoding).toBe('utf-8-bom');
    expect(bill.transactions).toHaveLength(3);
  });

  it('嗅探：建行特征命中，通用信用卡/储蓄卡不误判', () => {
    expect(looksLikeCcbCredit(CCB_CSV)).toBe(true);
    expect(looksLikeCcbCredit(fixtureText('ccb-credit.csv'))).toBe(true);
    expect(looksLikeCcbCredit(GENERIC_CREDIT_CSV)).toBe(false);

    // 建行表头含「账户余额 + 交易金额」，通用储蓄卡规则也会命中，靠专属规则优先
    expect(looksLikeBankDebit(CCB_CSV)).toBe(true);
    expect(looksLikeBankCredit(CCB_CSV)).toBe(false);
  });

  it('统一入口优先识别 ccb-credit，通用信用卡仍是 bank-credit', async () => {
    const ccb = await detectAndParse(makeFile(CCB_CSV));
    expect(ccb.source).toBe('ccb-credit');
    expect(ccb.transactions).toHaveLength(3);

    const generic = await detectAndParse(makeFile(GENERIC_CREDIT_CSV));
    expect(generic.source).toBe('bank-credit');
  });

  it('缺少交易地点时用交易摘要兜底并给出警告', () => {
    const text = `交易日期,交易金额,账户余额,交易摘要
2026-11-15,25.00,12345.67,爱奇艺黄金VIP会员
`;
    const result = parseCcbCreditBill(text);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].merchant).toBe('爱奇艺黄金VIP会员');
    expect(result.warnings.some((item) => item.includes('交易商户'))).toBe(true);
  });
});