import { describe, expect, it } from 'vitest';
import { detectAndParse, parseBankDebitBill } from '../csv';
import { looksLikeBankDebit } from '../csv/bank-debit';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'debit.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

/** 银行储蓄卡流水（支出为负数） */
const DEBIT_CSV = `交易时间,交易类型,交易金额,余额,对方户名,摘要
2026-11-15 10:00:00,消费,-25.00,12345.67,爱奇艺,会员扣费
2026-11-16 09:00:00,消费,-30.00,12315.67,腾讯视频,会员扣费
2026-11-17 08:00:00,转账,-100.00,12215.67,张三,转账
2026-11-18 07:00:00,工资,5000.00,17215.67,公司,工资
2026-11-19 06:00:00,利息,1.23,17216.90,银行,利息
2026-11-20 05:00:00,消费,-15.00,17201.90,网易云音乐,会员扣费
`;

describe('银行储蓄卡流水解析', () => {
  it('支出负数转为正数金额', () => {
    const result = parseBankDebitBill(DEBIT_CSV);
    expect(result.transactions.every((item) => item.amount > 0)).toBe(true);
    expect(result.transactions.map((item) => item.amount)).toEqual([25, 30, 15]);
  });

  it('跳过转账/工资/利息等非订阅流水', () => {
    const result = parseBankDebitBill(DEBIT_CSV);
    expect(result.transactions.some((item) => item.merchant === '张三')).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '公司')).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '银行')).toBe(false);
    expect(result.warnings.some((item) => item.includes('收入') || item.includes('跳过'))).toBe(true);
  });

  it('保留消费流水并归一日期与商户', () => {
    const result = parseBankDebitBill(DEBIT_CSV);
    expect(result.transactions).toHaveLength(3);
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].description).toContain('会员扣费');
    expect(result.transactions[0].source).toBe('bank-debit');
  });

  it('余额列存在时忽略', () => {
    const result = parseBankDebitBill(DEBIT_CSV);
    const row = result.transactions.find((item) => item.date === '2026-11-15');
    expect(row?.amount).toBe(25);
    expect(JSON.stringify(row)).not.toContain('12345.67');
  });

  it('正数金额不误判为支出', () => {
    const text = `交易时间,交易类型,交易金额,余额,对方户名,摘要
2026-11-15 10:00:00,消费,25.00,1.00,爱奇艺,会员扣费
`;
    const result = parseBankDebitBill(text);
    expect(result.transactions).toHaveLength(0);
  });

  it('格式嗅探：储蓄卡为真，信用卡为假', () => {
    expect(looksLikeBankDebit(DEBIT_CSV)).toBe(true);
    expect(
      looksLikeBankDebit('交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型\n2026-11-15,x,y,25,1,z,w'),
    ).toBe(false);
  });

  it('统一入口识别 bank-debit 来源', async () => {
    const bill = await detectAndParse(makeFile(DEBIT_CSV));
    expect(bill.source).toBe('bank-debit');
    expect(bill.transactions).toHaveLength(3);
  });
});