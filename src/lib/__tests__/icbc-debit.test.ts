import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectAndParse, parseIcbcDebitBill } from '../csv';
import { looksLikeBankCredit } from '../csv/bank-credit';
import { looksLikeBankDebit } from '../csv/bank-debit';
import { looksLikeIcbcDebit } from '../csv/icbc-debit';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'icbc.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

/** 构造带 UTF-8 BOM 的文件 */
function bomFile(text: string, name = 'icbc-bom.csv'): File {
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

/** 工商银行储蓄卡真实格式样例（收入/支出分列） */
const ICBC_CSV = `中国工商银行储蓄卡账户历史明细
账号：6222********1234 户名：张三
交易日期,摘要,交易场所,收入金额,支出金额,余额,对方户名
2026-11-15,消费,爱奇艺,0.00,25.00,12345.67,爱奇艺
2026-11-16,消费,腾讯视频,0.00,"¥1,234.56",11111.11,腾讯视频
20261117,工资,公司,5000.00,0.00,16111.11,公司
20261118,消费,网易云音乐,0.00,15.00,16096.11,网易云音乐
2026-11-19,转账,张三,0.00,100.00,15996.11,张三
合计,,,5000.00,1274.56,,`;

/** 通用储蓄卡格式（单金额列 + 负数支出），不应被误判为工行 */
const GENERIC_DEBIT_CSV = `交易时间,交易类型,交易金额,余额,对方户名,摘要
2026-11-15 10:00:00,消费,-25.00,12345.67,爱奇艺,会员扣费
2026-11-16 09:00:00,消费,-30.00,12315.67,腾讯视频,会员扣费
`;

describe('工商银行储蓄卡流水解析', () => {
  it('只从支出金额列取消费并归一日期与商户', () => {
    const result = parseIcbcDebitBill(ICBC_CSV);
    expect(result.transactions).toHaveLength(3);
    expect(result.transactions.every((item) => item.source === 'icbc-debit')).toBe(true);
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].description).toBe('消费');
  });

  it('收入金额列不进入结果，收入流水被跳过', () => {
    const result = parseIcbcDebitBill(ICBC_CSV);
    expect(result.transactions.some((item) => item.amount === 5000)).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '公司')).toBe(false);
    expect(result.warnings.some((item) => item.includes('收入'))).toBe(true);
  });

  it('千分位与货币符号金额正确解析', () => {
    const result = parseIcbcDebitBill(ICBC_CSV);
    expect(result.transactions.map((item) => item.amount)).toEqual([25, 1234.56, 15]);
  });

  it('支持 2026-11-15 与 20261118 两种日期格式', () => {
    const result = parseIcbcDebitBill(ICBC_CSV);
    expect(result.transactions.map((item) => item.date)).toEqual([
      '2026-11-15',
      '2026-11-16',
      '2026-11-18',
    ]);
  });

  it('过滤转账流水与汇总行', () => {
    const result = parseIcbcDebitBill(ICBC_CSV);
    expect(result.transactions.some((item) => item.merchant === '张三')).toBe(false);
    expect(result.transactions.some((item) => item.amount === 1274.56)).toBe(false);
  });

  it('空文件抛错，只有表头时返回空结果', () => {
    expect(() => parseIcbcDebitBill('')).toThrow(/表头/);
    const headerOnly = parseIcbcDebitBill(
      '交易日期,摘要,交易场所,收入金额,支出金额,余额,对方户名',
    );
    expect(headerOnly.transactions).toHaveLength(0);
  });

  it('全部为收入时无有效记录', () => {
    const text = `交易日期,摘要,交易场所,收入金额,支出金额,余额,对方户名
2026-11-15,工资,公司,5000.00,0.00,5000.00,公司
`;
    const result = parseIcbcDebitBill(text);
    expect(result.transactions).toHaveLength(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('解析真实 GBK 编码 fixture', async () => {
    const bill = await detectAndParse(fixtureFile('icbc-debit.csv'));
    expect(bill.source).toBe('icbc-debit');
    expect(bill.encoding).toBe('gbk');
    expect(bill.transactions).toHaveLength(3);
  });

  it('解析 UTF-8 BOM 编码文件', async () => {
    const bill = await detectAndParse(bomFile(ICBC_CSV));
    expect(bill.source).toBe('icbc-debit');
    expect(bill.encoding).toBe('utf-8-bom');
    expect(bill.transactions).toHaveLength(3);
  });

  it('缺少对方户名时回退到交易场所并给出警告', () => {
    const text = `交易日期,摘要,交易场所,收入金额,支出金额,余额
2026-11-15,消费,爱奇艺,0.00,25.00,12345.67
`;
    const result = parseIcbcDebitBill(text);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.warnings.some((item) => item.includes('对方户名'))).toBe(true);
  });

  it('嗅探：工行特征命中，通用储蓄卡/信用卡不误判', () => {
    expect(looksLikeIcbcDebit(ICBC_CSV)).toBe(true);
    expect(looksLikeIcbcDebit(fixtureText('icbc-debit.csv'))).toBe(true);
    expect(looksLikeIcbcDebit(GENERIC_DEBIT_CSV)).toBe(false);
    expect(looksLikeIcbcDebit(GENERIC_CREDIT_CSV)).toBe(false);
    expect(looksLikeBankCredit(ICBC_CSV)).toBe(false);
    expect(looksLikeBankDebit(ICBC_CSV)).toBe(false);
  });

  it('统一入口优先识别 icbc-debit，通用储蓄卡仍是 bank-debit', async () => {
    const icbc = await detectAndParse(makeFile(ICBC_CSV));
    expect(icbc.source).toBe('icbc-debit');
    expect(icbc.transactions).toHaveLength(3);

    const generic = await detectAndParse(makeFile(GENERIC_DEBIT_CSV));
    expect(generic.source).toBe('bank-debit');
  });
});

/** 通用信用卡样例（供误判断言使用） */
const GENERIC_CREDIT_CSV = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,爱奇艺会员,25.00,1234,爱奇艺,消费
`;