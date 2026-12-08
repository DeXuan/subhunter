import { describe, expect, it } from 'vitest';
import { detectAndParse, parseWechatBill } from '../csv';

/** 微信支付真实格式样例（含说明行、¥ 金额、表尾统计） */
const WECHAT_CSV = `微信支付账单明细
微信昵称：[测试用户]
起始时间：[2024-01-01 00:00:00] 终止时间：[2024-12-31 23:59:59]
导出类型：[全部]
----------------------微信支付账单明细列表--------------------
交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号
2024-01-05 10:00:00,商户消费,腾讯视频,腾讯视频VIP连续包月,支出,¥30.00,零钱,支付成功,4200001234202401050001
2024-02-05 10:01:00,商户消费,腾讯视频,腾讯视频VIP连续包月,支出,¥30.00,零钱,支付成功,4200001234202402050002
2024-03-05 10:02:00,商户消费,腾讯视频,腾讯视频VIP连续包月,支出,"¥30.00",零钱,支付成功,4200001234202403050003
2024-03-06 12:00:00,商户消费,滴滴出行,快车行程,支出,¥18.50,零钱,支付成功,4200001234202403060004
2024-03-07 09:00:00,转账,李四,转账,收入,¥200.00,零钱,已存入零钱,4200001234202403070005
2024-03-08 09:00:00,商户消费,某商户,退款订单,支出,¥50.00,零钱,已全额退款,4200001234202403080006
----------------------共 6 笔记录--------------------
支出：¥108.50  收入：¥200.00
`;

describe('微信账单解析', () => {
  it('定位表头并剥离 ¥ 符号', () => {
    const result = parseWechatBill(WECHAT_CSV);
    // 3 笔腾讯视频 + 1 笔滴滴（出行在解析层保留，由分析层排除规则过滤）
    expect(result.transactions).toHaveLength(4);
    expect(result.transactions.slice(0, 3).map((item) => item.amount)).toEqual([30, 30, 30]);
    expect(result.transactions[0].source).toBe('wechat');
    expect(result.transactions[0].merchant).toBe('腾讯视频');
    expect(result.transactions[0].date).toBe('2024-01-05');
  });

  it('过滤收入、退款与统计行', () => {
    const result = parseWechatBill(WECHAT_CSV);
    expect(result.transactions.some((item) => item.merchant === '李四')).toBe(false);
    expect(result.transactions.some((item) => item.merchant === '某商户')).toBe(false);
  });

  it('UTF-8 BOM 文件端到端解析', async () => {
    const body = new TextEncoder().encode(WECHAT_CSV);
    const bytes = new Uint8Array(body.length + 3);
    bytes.set([0xef, 0xbb, 0xbf]);
    bytes.set(body, 3);
    const file = new File([bytes], 'wechat.csv', { type: 'text/csv' });
    const bill = await detectAndParse(file);
    expect(bill.source).toBe('wechat');
    expect(bill.encoding).toBe('utf-8-bom');
    expect(bill.transactions).toHaveLength(4);
  });

  it('表头缺失时抛出可读错误', () => {
    expect(() => parseWechatBill('foo,bar\n1,2')).toThrow(/表头/);
  });
});
