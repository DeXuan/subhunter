import { describe, expect, it } from 'vitest';
import type { Subscription } from '../../types';
import {
  annualEquivalent,
  categoryTotals,
  monthlyEquivalent,
  summarize,
  topExpenses,
  upcomingCharges,
} from '../stats';

/** 构造订阅 */
function makeSub(partial: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub-1',
    name: '爱奇艺',
    merchant: '爱奇艺',
    amount: 25,
    cycle: 'monthly',
    confidence: 0.9,
    ...partial,
  };
}

/** 生成距今天 offset 天的 YYYY-MM-DD */
function isoDaysFromNow(offset: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

describe('月度 / 年度等价成本', () => {
  it('月付按 12 倍年化', () => {
    const sub = makeSub({ amount: 25, cycle: 'monthly' });
    expect(annualEquivalent(sub)).toBe(300);
    expect(monthlyEquivalent(sub)).toBe(25);
  });

  it('年付折算月均', () => {
    const sub = makeSub({ amount: 158, cycle: 'yearly' });
    expect(annualEquivalent(sub)).toBe(158);
    expect(monthlyEquivalent(sub)).toBe(13.17);
  });

  it('周付 / 半年付折算', () => {
    expect(monthlyEquivalent(makeSub({ amount: 10, cycle: 'weekly' }))).toBe(43.33);
    expect(annualEquivalent(makeSub({ amount: 60, cycle: 'semiannual' }))).toBe(120);
  });

  it('优先使用分析层给出的 annualCost', () => {
    const sub = makeSub({ amount: 25, cycle: 'monthly', annualCost: 240 });
    expect(annualEquivalent(sub)).toBe(240);
    expect(monthlyEquivalent(sub)).toBe(20);
  });
});

describe('summarize', () => {
  it('空列表返回全零', () => {
    expect(summarize([])).toEqual({
      activeCount: 0,
      monthlyTotal: 0,
      annualTotal: 0,
      upcoming7: 0,
      upcoming30: 0,
    });
  });

  it('排除 canceled 订阅', () => {
    const list = [
      makeSub({ id: 'a', amount: 25, cycle: 'monthly' }),
      makeSub({ id: 'b', amount: 120, cycle: 'yearly' }),
      makeSub({ id: 'c', amount: 999, cycle: 'monthly', status: 'canceled' }),
    ];
    const summary = summarize(list);
    expect(summary.activeCount).toBe(2);
    expect(summary.monthlyTotal).toBe(35);
    expect(summary.annualTotal).toBe(420);
  });

  it('统计未来 7 / 30 天待扣条数', () => {
    const list = [
      makeSub({ id: 'today', nextChargeDate: isoDaysFromNow(0) }),
      makeSub({ id: 'week', nextChargeDate: isoDaysFromNow(7) }),
      makeSub({ id: 'eight', nextChargeDate: isoDaysFromNow(8) }),
      makeSub({ id: 'month', nextChargeDate: isoDaysFromNow(30) }),
      makeSub({ id: 'far', nextChargeDate: isoDaysFromNow(31) }),
      makeSub({
        id: 'canceled',
        nextChargeDate: isoDaysFromNow(1),
        status: 'canceled',
      }),
    ];
    const summary = summarize(list);
    expect(summary.upcoming7).toBe(2);
    expect(summary.upcoming30).toBe(4);
  });
});

describe('categoryTotals', () => {
  it('按分类汇总月均并降序排列，缺省归为其他', () => {
    const list = [
      makeSub({ id: 'a', amount: 100, cycle: 'monthly', category: '影音娱乐' }),
      makeSub({ id: 'b', amount: 120, cycle: 'yearly', category: '音乐' }),
      makeSub({ id: 'c', amount: 60, cycle: 'monthly' }),
      makeSub({
        id: 'd',
        amount: 500,
        cycle: 'monthly',
        category: '影音娱乐',
        status: 'canceled',
      }),
    ];
    const totals = categoryTotals(list);
    expect(totals.map((item) => item.category)).toEqual(['影音娱乐', '其他', '音乐']);
    expect(totals.map((item) => item.monthly)).toEqual([100, 60, 10]);
    expect(totals[0].percent).toBe(58.8);
    expect(totals[1].percent).toBe(35.3);
    expect(totals[2].percent).toBe(5.9);
  });

  it('空白分类归为其他，空列表返回空数组', () => {
    expect(categoryTotals([makeSub({ category: '   ' })]).map((item) => item.category)).toEqual([
      '其他',
    ]);
    expect(categoryTotals([])).toEqual([]);
  });
});

describe('topExpenses', () => {
  it('按年化降序取前 n 条，排除 canceled', () => {
    const list = [
      makeSub({ id: 'cheap', name: '便宜', amount: 10, cycle: 'monthly' }), // 120
      makeSub({ id: 'music', name: '音乐', amount: 158, cycle: 'yearly' }), // 158
      makeSub({ id: 'video', name: '视频', amount: 100, cycle: 'monthly' }), // 1200
      makeSub({ id: 'canceled', name: '已取消', amount: 999, cycle: 'monthly', status: 'canceled' }),
    ];
    expect(topExpenses(list, 2).map((sub) => sub.id)).toEqual(['video', 'music']);
  });

  it('n 非正数返回空数组，n 超过总数返回全部', () => {
    const list = [makeSub({ id: 'a' }), makeSub({ id: 'b' })];
    expect(topExpenses(list, 0)).toEqual([]);
    expect(topExpenses(list, -1)).toEqual([]);
    expect(topExpenses(list, 10)).toHaveLength(2);
  });
});

describe('upcomingCharges', () => {
  it('按日期升序，仅包含未来 N 天内（含今天）的进行中订阅', () => {
    const list = [
      makeSub({ id: 'week', name: '周', nextChargeDate: isoDaysFromNow(7) }),
      makeSub({ id: 'today', name: '今天', nextChargeDate: isoDaysFromNow(0) }),
      makeSub({ id: 'past', name: '过去', nextChargeDate: isoDaysFromNow(-1) }),
      makeSub({ id: 'far', name: '远处', nextChargeDate: isoDaysFromNow(10) }),
      makeSub({ id: 'none', name: '无日期' }),
      makeSub({
        id: 'canceled',
        name: '已取消',
        nextChargeDate: isoDaysFromNow(2),
        status: 'canceled',
      }),
    ];
    const result = upcomingCharges(list, 7);
    expect(result.map((item) => item.subscription.id)).toEqual(['today', 'week']);
    expect(result[0].daysLeft).toBe(0);
    expect(result[1].daysLeft).toBe(7);
  });

  it('天数非法时返回空数组', () => {
    const list = [makeSub({ nextChargeDate: isoDaysFromNow(1) })];
    expect(upcomingCharges(list, -1)).toEqual([]);
    expect(upcomingCharges(list, Number.NaN)).toEqual([]);
  });
});