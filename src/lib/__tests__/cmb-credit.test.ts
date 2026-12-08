import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectAndParse, parseCmbCreditBill } from '../csv';
import { looksLikeBankCredit } from '../csv/bank-credit';
import { looksLikeBankDebit } from '../csv/bank-debit';
import { looksLikeCmbCredit } from '../csv/cmb-credit';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'cmb.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

/** 构造带 UTF-8 BOM 的文件 */
function bomFile(text: string, name = 'cmb-bom.csv'): File {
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

/** 招商银行信用卡真实格式样例（说明行 + 人民币金额 + 斜杠/紧凑日期） */
const CMB_CSV = `招商银行信用卡交易明细
账号：[test@example.com]
交易日期,记账日期,交易摘要,人民币金额,卡号后四位,交易商户,交易类型
2026/11/15,2026/11/16,爱奇艺黄金VIP会员,"¥1,234.56",1234,爱奇艺,消费
20261120,20261121,腾讯视频会员,30.00,1234,腾讯视频,消费
2026/11/22,2026/11/23,退货冲正,-25.00,1234,爱奇艺,退款
2026/11/25,2026/11/26,信用卡还款,1000.00,1234,招商银行,还款
合计,,,1239.56,,`;

/** 通用信用卡格式（商户名恰好是招商银行，不应被误判为招行账单） */
const GENERIC_CREDIT_CSV = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,爱奇艺会员,25.00,1234,爱奇艺,消费
2026-11-20,2026-11-21,信用卡还款,1000.00,1234,招商银行,还款
`;

describe('招商银行信用卡账单解析', () => {
  it('跳过说明行，只保留消费并归一日期与商户', () => {
    const result = parseCmbCreditBill(CMB_CSV);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions.every((item) => item.source === 'cmb-credit')).toBe(true);
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.transactions[0].description).toContain('黄金VIP');
  });

  it('千分位与货币符号金额正确解析', () => {
    const result = parseCmbCreditBill(CMB_CSV);
    expect(result.transactions.map((item) => item.amount)).toEqual([1234.56, 30]);
  });

  it('支持 2026/11/15 与 20261115 两种日期格式', () => {
    const result = parseCmbCreditBill(CMB_CSV);
    expect(result.transactions.map((item) => item.date)).toEqual(['2026-11-15', '2026-11-20']);
  });

  it('过滤退款、还款类型与汇总行', () => {
    const result = parseCmbCreditBill(CMB_CSV);
    expect(result.transactions.some((item) => item.amount < 0)).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '招商银行')).toBe(false);
    expect(result.transactions.some((item) => item.amount === 1239.56)).toBe(false);
  });

  it('空文件抛错，只有表头时返回空结果', () => {
    expect(() => parseCmbCreditBill('')).toThrow(/表头/);
    const headerOnly = parseCmbCreditBill(
      '交易日期,记账日期,交易摘要,人民币金额,卡号后四位,交易商户,交易类型',
    );
    expect(headerOnly.transactions).toHaveLength(0);
  });

  it('全部为退款时无有效记录', () => {
    const text = `交易日期,记账日期,交易摘要,人民币金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,退货冲正,-25.00,1234,爱奇艺,退款
`;
    expect(parseCmbCreditBill(text).transactions).toHaveLength(0);
  });

  it('解析真实 GBK 编码 fixture', async () => {
    const bill = await detectAndParse(fixtureFile('cmb-credit.csv'));
    expect(bill.source).toBe('cmb-credit');
    expect(bill.encoding).toBe('gbk');
    expect(bill.transactions).toHaveLength(2);
    expect(bill.transactions[0].amount).toBe(1234.56);
  });

  it('解析 UTF-8 BOM 编码文件', async () => {
    const bill = await detectAndParse(bomFile(CMB_CSV));
    expect(bill.source).toBe('cmb-credit');
    expect(bill.encoding).toBe('utf-8-bom');
    expect(bill.transactions).toHaveLength(2);
  });

  it('嗅探：招行特征命中，通用信用卡文件不误判', () => {
    expect(looksLikeCmbCredit(CMB_CSV)).toBe(true);
    expect(looksLikeCmbCredit(fixtureText('cmb-credit.csv'))).toBe(true);
    expect(looksLikeCmbCredit(GENERIC_CREDIT_CSV)).toBe(false);
  });

  it('统一入口优先识别 cmb-credit，通用信用卡仍是 bank-credit', async () => {
    expect(looksLikeBankCredit(CMB_CSV)).toBe(true);
    expect(looksLikeBankDebit(CMB_CSV)).toBe(false);

    const cmb = await detectAndParse(makeFile(CMB_CSV));
    expect(cmb.source).toBe('cmb-credit');
    expect(cmb.transactions).toHaveLength(2);

    const generic = await detectAndParse(makeFile(GENERIC_CREDIT_CSV));
    expect(generic.source).toBe('bank-credit');
  });

  it('缺少招行表头时抛出可读错误', () => {
    expect(() => parseCmbCreditBill('foo,bar\n1,2')).toThrow(/招商银行信用卡账单表头/);
  });
});