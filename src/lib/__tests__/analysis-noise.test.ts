import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import { analyzeTransactions } from '../analysis';

/** 简单可复现的伪随机数生成器 */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** 以固定金额在给定日期列表上构造交易 */
function makeTransactions(
  merchant: string,
  description: string,
  amount: number,
  dates: string[],
): Transaction[] {
  return dates.map((date) => ({
    date,
    merchant,
    description,
    amount,
    source: 'alipay' as const,
  }));
}

/** 生成 [start, end] 区间内 n 个随机日期 */
function randomDates(rand: () => number, n: number, startDay: number, spanDays: number): string[] {
  const dates = new Set<string>();
  while (dates.size < n) {
    const offset = Math.floor(rand() * spanDays);
    const date = new Date(2024, 0, startDay + offset);
    dates.add(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    );
  }
  return [...dates].sort();
}

describe('误报压力测试：随机高频消费', () => {
  it('20 个随机商户（金额高度稳定）不应产生大量误报', () => {
    const rand = createRandom(42);
    const transactions: Transaction[] = [];
    for (let i = 0; i < 20; i += 1) {
      // 淘宝/拼多多/京东这类日常购物，名称不含排除关键词
      transactions.push(
        ...makeTransactions(`日常购物${i}`, '购物', 50, randomDates(rand, 15, 1, 365)),
      );
    }
    const result = analyzeTransactions(transactions);
    console.warn(
      `[压力] 随机购物商户 20 个、交易 300 笔，误报 ${result.subscriptions.length} 个`,
    );
    expect(result.subscriptions.length).toBeLessThanOrEqual(2);
  });
});
