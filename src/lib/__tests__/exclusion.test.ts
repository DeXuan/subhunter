import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import { analyzeTransactions } from '../analysis';

/** 构造交易 */
function tx(date: string, amount: number, merchant: string, description = '会员订阅'): Transaction {
  return { date, merchant, description, amount, source: 'alipay' };
}

describe('排除规则细节', () => {
  it('商品名含排除关键词（如「餐饮」）即使商户无关键词也排除', () => {
    const list = ['2024-01-01', '2024-02-01', '2024-03-01'].map((date) =>
      tx(date, 30, '某科技有限公司', '餐饮服务费'),
    );
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('同一商户跨月两次同金额但间隔非周期不识别', () => {
    const list = [tx('2024-01-01', 30, '某科技'), tx('2024-02-20', 30, '某科技')];
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('单日多笔不同商户互不影响', () => {
    const list = [
      tx('2024-01-15', 25, '爱奇艺'),
      tx('2024-01-15', 30, '腾讯视频'),
      tx('2024-02-15', 25, '爱奇艺'),
      tx('2024-02-15', 30, '腾讯视频'),
      tx('2024-03-15', 25, '爱奇艺'),
      tx('2024-03-15', 30, '腾讯视频'),
    ];
    const result = analyzeTransactions(list);
    expect(result.subscriptions).toHaveLength(2);
  });

  it('排除关键词优先级高于周期规律', () => {
    // 便利店会员（金额稳定、月付），仍应因「便利店」被排除
    const list = ['2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01'].map((date) =>
      tx(date, 20, '全家便利店', '会员权益'),
    );
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('年付的 nextChargeDate 正确跨年', () => {
    const yearly = ['2023-06-15', '2024-06-15'].map((date) => tx(date, 100, '某年付服务', '年费'));
    const result = analyzeTransactions(yearly);
    expect(result.subscriptions[0]?.nextChargeDate).toBe('2025-06-15');
  });
});
