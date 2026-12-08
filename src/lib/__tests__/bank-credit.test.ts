import { describe, expect, it } from 'vitest';
import { detectAndParse, parseBankCreditBill } from '../csv';
import { looksLikeBankCredit } from '../csv/bank-credit';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'credit.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

/** 招商/工行/建行常见表头（中文） */
const CREDIT_CSV = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,爱奇艺会员,25.00,1234,爱奇艺,消费
2026-11-20,2026-11-21,腾讯视频会员,¥30.00,1234,腾讯视频,消费
2026-11-22,2026-11-23,退货冲正,-25.00,1234,爱奇艺,退款
2026-11-25,2026-11-26,信用卡还款,1000.00,1234,招商银行,还款
`;

/** 斜杠日期格式 2026/11/15 */
const CREDIT_CSV_SLASH = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026/11/15,2026/11/16,爱奇艺会员,25.00,1234,爱奇艺,消费
2026/12/15,2026/12/16,爱奇艺会员,25.00,1234,爱奇艺,消费
`;

/** 美式日期格式 11/15/2026 */
const CREDIT_CSV_US = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
11/15/2026,11/16/2026,爱奇艺会员,25.00,1234,爱奇艺,消费
12/15/2026,12/16/2026,爱奇艺会员,25.00,1234,爱奇艺,消费
`;

/** 英文表头 */
const CREDIT_CSV_EN = `Transaction Date,Posting Date,Description,Amount
2026-11-15,2026-11-16,IQIYI Membership,25.00
2026-12-15,2026-12-16,IQIYI Membership,25.00
`;

describe('银行信用卡账单解析', () => {
  it('自动定位表头并只保留消费/支出', () => {
    const result = parseBankCreditBill(CREDIT_CSV);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions.every((item) => item.source === 'bank-credit')).toBe(true);
    expect(result.transactions.map((item) => item.amount)).toEqual([25, 30]);
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.transactions[0].description).toContain('爱奇艺会员');
  });

  it('过滤退款与还款等非消费交易类型', () => {
    const result = parseBankCreditBill(CREDIT_CSV);
    expect(result.transactions.some((item) => item.amount < 0)).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '招商银行')).toBe(false);
  });

  it('支持 2026/11/15 日期格式', () => {
    const result = parseBankCreditBill(CREDIT_CSV_SLASH);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions.map((item) => item.date)).toEqual(['2026-11-15', '2026-12-15']);
  });

  it('支持 11/15/2026 日期格式', () => {
    const result = parseBankCreditBill(CREDIT_CSV_US);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions.map((item) => item.date)).toEqual(['2026-11-15', '2026-12-15']);
  });

  it('支持英文表头并回退到摘要作为商户', () => {
    const result = parseBankCreditBill(CREDIT_CSV_EN);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0].merchant).toBe('IQIYI Membership');
    expect(result.transactions[0].date).toBe('2026-11-15');
    expect(result.warnings.some((item) => item.includes('交易类型'))).toBe(true);
  });

  it('金额带 ¥ 与千分位时正确解析', () => {
    const text = `交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,年度会员,"¥1,234.56",1234,爱奇艺,消费
`;
    const result = parseBankCreditBill(text);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].amount).toBe(1234.56);
  });

  it('表头前有说明行时仍能定位', () => {
    const text = `招商银行信用卡交易明细
账号：[test@example.com]
交易日期,记账日期,交易摘要,交易金额,卡号后四位,交易商户,交易类型
2026-11-15,2026-11-16,爱奇艺会员,25.00,1234,爱奇艺,消费
`;
    const result = parseBankCreditBill(text);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].merchant).toBe('爱奇艺');
  });

  it('缺少金额列时抛出可读错误', () => {
    expect(() => parseBankCreditBill('交易日期,交易摘要\n2026-11-15,爱奇艺')).toThrow(/表头/);
  });

  it('格式嗅探：中文/英文信用卡为真，储蓄卡与支付宝为假', () => {
    expect(looksLikeBankCredit(CREDIT_CSV)).toBe(true);
    expect(looksLikeBankCredit(CREDIT_CSV_EN)).toBe(true);
    expect(
      looksLikeBankCredit('交易时间,交易类型,交易金额,余额,对方户名,摘要\n2026-11-15,消费,-25.00,1.00,爱奇艺,会员'),
    ).toBe(false);
    expect(looksLikeBankCredit('交易时间,交易对方,商品说明,收/支,金额\n2026-11-15,爱奇艺,会员,支出,25.00')).toBe(
      false,
    );
  });

  it('统一入口识别 bank-credit 来源', async () => {
    const bill = await detectAndParse(makeFile(CREDIT_CSV));
    expect(bill.source).toBe('bank-credit');
    expect(bill.transactions).toHaveLength(2);
  });
});