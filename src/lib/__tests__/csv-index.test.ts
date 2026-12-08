import { describe, expect, it } from 'vitest';
import { detectAndParse, detectAndParseBuffer, parseCsv } from '../csv';
import { parseBillFile } from '../csv/worker-client';

/** 构造 CSV 文件 */
function makeFile(text: string, name = 'bill.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

describe('CSV 统一入口', () => {
  it('空文件抛出可读错误', async () => {
    const file = new File([], 'empty.csv', { type: 'text/csv' });
    await expect(detectAndParse(file)).rejects.toThrow(/文件为空/);
  });

  it('纯空白内容抛出可读错误', async () => {
    await expect(detectAndParse(makeFile('   \n\t\n'))).rejects.toThrow(/内容为空/);
  });

  it('无来源关键词时按支付宝表头兜底', async () => {
    const text =
      '交易时间,交易对方,商品说明,收/支,金额,交易状态,订单号\n2024-01-01,爱奇艺,会员,支出,25.00,交易成功,1\n';
    const bill = await detectAndParse(makeFile(text));
    expect(bill.source).toBe('alipay');
  });

  it('无来源关键词时按「金额(元)」表头识别微信', async () => {
    const text =
      '交易时间,交易对方,商品,收/支,金额(元),当前状态,交易单号\n2024-01-01,腾讯视频,会员,支出,¥30.00,支付成功,1\n';
    const bill = await detectAndParse(makeFile(text));
    expect(bill.source).toBe('wechat');
  });

  it('无支出记录时给出警告', async () => {
    const text =
      '交易时间,交易对方,商品说明,收/支,金额,交易状态,订单号\n2024-01-01,张三,转账,收入,100.00,交易成功,1\n';
    const bill = await detectAndParse(makeFile(text));
    expect(bill.transactions).toHaveLength(0);
    expect(bill.warnings.some((item) => item.includes('未解析到'))).toBe(true);
  });

  it('detectAndParseBuffer 与 detectAndParse 结果一致', async () => {
    const text =
      '微信支付账单明细\n交易时间,交易对方,商品,收/支,金额(元),当前状态,交易单号\n2024-01-01,腾讯视频,会员,支出,¥30.00,支付成功,1\n';
    const bytes = new TextEncoder().encode(text);
    const bill = await detectAndParse(makeFile(text));
    const direct = detectAndParseBuffer(bytes.buffer as ArrayBuffer);
    expect(direct).toEqual(bill);
  });

  it('worker-client 小文件回退主线程解析', async () => {
    const text =
      '交易时间,交易对方,商品说明,收/支,金额,交易状态,订单号\n2024-01-01,爱奇艺,会员,支出,25.00,交易成功,1\n';
    const bill = await parseBillFile(makeFile(text));
    expect(bill.transactions).toHaveLength(1);
  });

  it('导出 parseCsv 可用', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
