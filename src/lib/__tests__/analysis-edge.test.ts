import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import { analyzeTransactions, summarize } from '../analysis';

/** 构造交易 */
function tx(
  date: string,
  amount: number,
  merchant: string,
  description = '会员订阅',
  source: Transaction['source'] = 'alipay',
): Transaction {
  return { date, merchant, description, amount, source };
}

describe('分析引擎：边界与规则', () => {
  it('空列表返回空结果', () => {
    const result = analyzeTransactions([]);
    expect(result.subscriptions).toEqual([]);
    expect(result.stats).toMatchObject({
      totalTransactions: 0,
      subscriptionCount: 0,
      annualTotal: 0,
      monthlyAverage: 0,
    });
  });

  it('单条记录不构成订阅', () => {
    const result = analyzeTransactions([tx('2024-01-01', 25, '爱奇艺')]);
    expect(result.subscriptions).toEqual([]);
    expect(result.stats.totalTransactions).toBe(1);
  });

  it('全是一次性消费不产生订阅', () => {
    const list = Array.from({ length: 30 }, (_, index) =>
      tx(`2024-03-${String((index % 28) + 1).padStart(2, '0')}`, 10 + index, `商户${index}`),
    );
    const result = analyzeTransactions(list);
    expect(result.subscriptions).toEqual([]);
  });

  it('排除外卖/打车/超市等高频率消费', () => {
    const list: Transaction[] = [];
    for (let i = 0; i < 6; i += 1) {
      const month = String(i + 1).padStart(2, '0');
      list.push(tx(`2024-${month}-10`, 30, '美团外卖', '午餐'));
      list.push(tx(`2024-${month}-12`, 20, '滴滴出行', '快车'));
      list.push(tx(`2024-${month}-15`, 100, '永辉超市', '采购'));
    }
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('同一商户单日多笔直接排除', () => {
    const list = [
      tx('2024-01-01', 30, '某会员店', '会员消费'),
      tx('2024-01-01', 30, '某会员店', '会员消费'),
      tx('2024-02-01', 30, '某会员店', '会员消费'),
      tx('2024-02-01', 30, '某会员店', '会员消费'),
    ];
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('金额稳定的低频消费也可识别为季度订阅', () => {
    const list = ['2024-01-05', '2024-04-05', '2024-07-05', '2024-10-05'].map((date) =>
      tx(date, 45, '某服务', '季度会员'),
    );
    const result = analyzeTransactions(list);
    expect(result.subscriptions).toHaveLength(1);
    expect(result.subscriptions[0].cycle).toBe('quarterly');
    expect(result.subscriptions[0].annualCost).toBe(180);
  });

  it('半年付可识别', () => {
    const list = ['2024-01-01', '2024-07-01', '2025-01-01'].map((date) =>
      tx(date, 100, '某服务', '半年会员'),
    );
    const result = analyzeTransactions(list);
    expect(result.subscriptions[0]?.cycle).toBe('semiannual');
    expect(result.subscriptions[0]?.annualCost).toBe(200);
  });

  it('minScore 可调高过滤待确认项', () => {
    const list = ['2024-01-01', '2024-02-01', '2024-03-01'].map((date) =>
      tx(date, 10, '未知商户', '服务费'),
    );
    const loose = analyzeTransactions(list);
    const strict = analyzeTransactions(list, { minScore: 0.9 });
    expect(loose.subscriptions.length).toBeGreaterThanOrEqual(strict.subscriptions.length);
  });

  it('同商户不同写法合并为一组', () => {
    const list = [
      tx('2024-01-15', 25, '支付宝-爱奇艺', '黄金VIP会员连续包月'),
      tx('2024-02-15', 25, '爱奇艺（12345678）', '黄金VIP会员连续包月'),
      tx('2024-03-15', 25, '财付通-爱奇艺', '黄金VIP会员连续包月'),
    ];
    const result = analyzeTransactions(list);
    expect(result.subscriptions).toHaveLength(1);
    expect(result.subscriptions[0].occurrences).toBe(3);
  });

  it('负数或零金额被忽略', () => {
    const list = [
      tx('2024-01-01', -25, '爱奇艺'),
      tx('2024-02-01', 0, '爱奇艺'),
      tx('2024-03-01', 25, '爱奇艺'),
    ];
    expect(analyzeTransactions(list).subscriptions).toEqual([]);
  });

  it('summarize 统计高置信与待确认', () => {
    const stats = summarize([
      { id: '1', name: 'A', merchant: 'A', amount: 10, cycle: 'monthly', confidence: 0.9, annualCost: 120 },
      { id: '2', name: 'B', merchant: 'B', amount: 10, cycle: 'monthly', confidence: 0.6, annualCost: 120 },
      { id: '3', name: 'C', merchant: 'C', amount: 10, cycle: 'monthly', confidence: 0.4, annualCost: 120 },
    ]);
    expect(stats.highConfidenceCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.annualTotal).toBe(360);
  });
});
