import { describe, expect, it } from 'vitest';
import { detectAndParseBuffer } from '../csv/worker-api';
import { analyzeTransactions } from '../analysis';

function toBuffer(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

describe('端到端数据流', () => {
  it('支付宝 CSV → ParsedBill → AnalysisResult', () => {
    const lines = ['支付宝交易记录明细查询', '交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,订单号'];
    for (let m = 1; m <= 8; m += 1) {
      lines.push(`2024-${String(m).padStart(2,'0')}-12 08:00:00,文化娱乐,爱奇艺,黄金VIP会员连续包月,支出,25.00,余额宝,交易成功,2024${m}1234567890`);
    }
    lines.push('----------', '共 8 笔记录');
    const bill = detectAndParseBuffer(toBuffer(lines.join('\n')));
    const result = analyzeTransactions(bill.transactions);
    expect(result.subscriptions).toHaveLength(1);
    expect(result.subscriptions[0].name).toBe('爱奇艺');
    expect(result.subscriptions[0].annualCost).toBe(300);
    expect(result.subscriptions[0].nextChargeDate).toBe('2024-09-12');
  });
});
