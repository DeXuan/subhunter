import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectAndParse, parseAlipayBill } from '../csv';

/** 支付宝真实格式样例（含说明行、引号金额、表尾统计） */
const ALIPAY_CSV = `支付宝交易记录明细查询
账号：[test@example.com]
起始日期：[2024-01-01 00:00:00]    终止日期：[2024-12-31 23:59:59]
---------------------------------交易明细列表------------------------------------
交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,订单号
2024-01-15 08:12:33,文化娱乐,爱奇艺,黄金VIP会员连续包月,支出,25.00,余额宝,交易成功,2024011512345678901
2024-02-15 08:10:21,文化娱乐,爱奇艺,黄金VIP会员连续包月,支出,"25.00",余额宝,交易成功,2024021512345678902
2024-03-15 08:09:02,文化娱乐,爱奇艺,黄金VIP会员连续包月,支出,25.00,余额宝,交易成功,2024031512345678903
2024-03-20 12:00:00,餐饮美食,肯德基,午餐,支出,39.00,余额宝,交易成功,2024032012345678904
2024-03-21 09:00:00,转账,张三,转账,收入,100.00,余额,交易成功,2024032112345678905
2024-03-22 09:00:00,购物,某店,已关闭订单,支出,10.00,余额宝,交易关闭,2024032212345678906
----------
共 6 笔记录
已支出：114.00元
`;

describe('支付宝账单解析', () => {
  it('自动跳过说明行与表尾，只保留支出', () => {
    const result = parseAlipayBill(ALIPAY_CSV);
    // 3 笔爱奇艺 + 1 笔肯德基（餐饮在解析层保留，由分析层排除规则过滤）
    expect(result.transactions).toHaveLength(4);
    expect(result.transactions.every((item) => item.source === 'alipay')).toBe(true);
    expect(result.transactions.slice(0, 3).map((item) => item.amount)).toEqual([25, 25, 25]);
    expect(result.transactions[0].merchant).toBe('爱奇艺');
    expect(result.transactions[0].date).toBe('2024-01-15');
    expect(result.transactions[0].description).toContain('连续包月');
  });

  it('过滤收入、交易关闭与统计行', () => {
    const result = parseAlipayBill(ALIPAY_CSV);
    expect(result.transactions.some((item) => item.merchant === '张三')).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '某店')).toBe(false);
  });

  it('表头缺失时抛出可读错误', () => {
    expect(() => parseAlipayBill('foo,bar\n1,2')).toThrow(/表头/);
  });

  it('解析真实 GBK 编码文件（fixture）', async () => {
    const fixturePath = resolve(process.cwd(), 'src/lib/__tests__/fixtures/alipay-gbk.csv');
    const bytes = readFileSync(fixturePath);
    const file = new File([new Uint8Array(bytes)], 'alipay-gbk.csv', { type: 'text/csv' });
    const bill = await detectAndParse(file);
    expect(bill.source).toBe('alipay');
    expect(bill.encoding).toBe('gbk');
    expect(bill.transactions).toHaveLength(4);
    expect(bill.transactions[0].merchant).toBe('爱奇艺');
  });
});
