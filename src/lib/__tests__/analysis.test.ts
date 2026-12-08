import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import { analyzeTransactions } from '../analysis';

/** 追加一笔交易 */
function push(
  list: Transaction[],
  merchant: string,
  description: string,
  amount: number,
  date: string,
): void {
  list.push({
    date,
    merchant,
    description,
    amount,
    source: 'alipay',
    category: '文化娱乐',
  });
}

/** 生成按自然月递增的日期（日固定，自动截断到月末） */
function monthlyDates(startYear: number, startMonth: number, count: number, day = 15): string[] {
  const dates: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const monthIndex = startMonth - 1 + i;
    const year = startYear + Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    const lastDay = new Date(year, month, 0).getDate();
    const safeDay = Math.min(day, lastDay);
    dates.push(`${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`);
  }
  return dates;
}

/** 在给定间隔序列上累计日期 */
function datesByIntervals(start: string, intervals: readonly number[]): string[] {
  const result = [start];
  let current = new Date(`${start}T00:00:00`);
  for (const gap of intervals) {
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + gap);
    const y = current.getFullYear();
    const m = String(current.getMonth() + 1).padStart(2, '0');
    const d = String(current.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
  }
  return result;
}

/** 已知订阅基准数据：20 条（月付 10、年付 5、周付 2、季付 3） */
function buildKnownSubscriptions(): { names: string[]; transactions: Transaction[] } {
  const transactions: Transaction[] = [];
  const names: string[] = [];

  // 10 条月付
  const monthly = [
    ['爱奇艺', '黄金VIP会员连续包月', 25],
    ['腾讯视频', '腾讯视频VIP连续包月', 30],
    ['优酷', '酷享VIP连续包月', 19],
    ['芒果TV', '芒果TV会员连续包月', 15],
    ['网易云音乐', '黑胶VIP连续包月', 15],
    ['QQ音乐', '豪华绿钻连续包月', 18],
    ['百度网盘', '超级会员连续包月', 30],
    ['WPS', 'WPS会员连续包月', 15],
    ['Notion', 'Notion Plus 订阅', 68],
    ['滴答清单', '滴答清单高级会员', 28],
  ] as const;
  for (const [merchant, description, amount] of monthly) {
    names.push(merchant);
    for (const date of monthlyDates(2024, 1, 7)) {
      push(transactions, `支付宝-${merchant}`, description, amount, date);
    }
  }

  // 5 条年付
  const yearly = [
    ['京东PLUS', '京东PLUS会员年卡', 99],
    ['淘宝88VIP', '88VIP会员年卡', 88],
    ['iCloud', 'iCloud+ 200GB 年付', 252],
    ['Office 365', 'Microsoft 365 家庭版年付', 498],
    ['GitHub Copilot', 'Copilot Individual 年付', 690],
  ] as const;
  for (const [merchant, description, amount] of yearly) {
    names.push(merchant);
    for (const date of ['2024-01-20', '2025-01-20', '2026-01-20']) {
      push(transactions, merchant, description, amount, date);
    }
  }

  // 2 条周付
  const weekly = [
    ['Keep', 'Keep会员周卡', 9],
    ['薄荷健康', '薄荷健康会员周卡', 6],
  ] as const;
  for (const [merchant, description, amount] of weekly) {
    names.push(merchant);
    for (const date of datesByIntervals('2024-03-01', [7, 7, 7, 7, 7, 7, 7])) {
      push(transactions, merchant, description, amount, date);
    }
  }

  // 3 条季付
  const quarterly = [
    ['携程', '携程超级会员季卡', 88],
    ['飞猪', '飞猪会员季卡', 68],
    ['知乎盐选', '盐选会员季卡', 45],
  ] as const;
  for (const [merchant, description, amount] of quarterly) {
    names.push(merchant);
    for (const date of ['2024-01-08', '2024-04-08', '2024-07-08', '2024-10-08']) {
      push(transactions, merchant, description, amount, date);
    }
  }

  return { names, transactions };
}

/** 干扰项：一次性消费、外卖、打车等（全部不应识别为订阅） */
function buildNoise(): { names: string[]; transactions: Transaction[] } {
  const transactions: Transaction[] = [];
  const names: string[] = [];

  // 一次性消费（不同商户各 1-2 笔，间隔不规律）
  for (let i = 0; i < 10; i += 1) {
    const name = `一次性商户${i}`;
    names.push(name);
    push(transactions, name, '购物', 50 + i * 10, `2024-03-${String(i + 1).padStart(2, '0')}`);
  }

  // 外卖：高频且金额波动
  names.push('美团外卖');
  for (let i = 0; i < 8; i += 1) {
    const day = String(5 + i * 3).padStart(2, '0');
    push(transactions, '美团外卖', '午餐', 20 + i * 3, `2024-04-${day}`);
  }

  // 打车：高频不规律
  names.push('滴滴出行');
  for (const date of ['2024-04-01', '2024-04-06', '2024-04-19', '2024-05-02', '2024-05-21']) {
    push(transactions, '滴滴出行', '快车', 18, date);
  }

  // 超市：有规律但金额不同
  names.push('永辉超市');
  for (const date of ['2024-01-06', '2024-02-03', '2024-03-02', '2024-04-06']) {
    push(transactions, '永辉超市', '日用品', 120 + (date.charCodeAt(9) % 7) * 20, date);
  }

  // 同一商户单日多笔（非订阅模式）
  names.push('某会员店');
  for (const date of ['2024-02-01', '2024-02-01', '2024-03-01', '2024-03-01']) {
    push(transactions, '某会员店', '会员消费', 30, date);
  }

  return { names, transactions };
}

describe('分析引擎：20 条已知订阅基准', () => {
  const known = buildKnownSubscriptions();
  const noise = buildNoise();
  const result = analyzeTransactions([...known.transactions, ...noise.transactions]);
  const detectedNames = new Set(result.subscriptions.map((item) => item.name));

  it('订阅总数与召回率', () => {
    const recalled = known.names.filter((name) => detectedNames.has(name));
    const recall = recalled.length / known.names.length;
    // 输出准确率数据便于人工核对
    console.warn(
      `[基准] 已知订阅 ${known.names.length}，召回 ${recalled.length}，准确率 ${(recall * 100).toFixed(1)}%`,
    );
    expect(recall).toBeGreaterThanOrEqual(0.9);
  });

  it('误报率不高于 10%', () => {
    const falsePositives = result.subscriptions.filter(
      (item) => !known.names.includes(item.name),
    );
    const detectedCount = result.subscriptions.length;
    const falseRate = detectedCount === 0 ? 0 : falsePositives.length / detectedCount;
    console.warn(
      `[基准] 识别总数 ${detectedCount}，误报 ${falsePositives.length}，误报率 ${(falseRate * 100).toFixed(1)}%`,
    );
    expect(falseRate).toBeLessThanOrEqual(0.1);
  });

  it('四种周期都能识别', () => {
    const cycles = new Set(result.subscriptions.map((item) => item.cycle));
    expect(cycles).toContain('weekly');
    expect(cycles).toContain('monthly');
    expect(cycles).toContain('quarterly');
    expect(cycles).toContain('yearly');
  });

  it('月付/年付/周付/季付数量覆盖基准', () => {
    const counts = { monthly: 0, yearly: 0, weekly: 0, quarterly: 0, semiannual: 0 };
    for (const item of result.subscriptions) counts[item.cycle] += 1;
    expect(counts.monthly).toBeGreaterThanOrEqual(10);
    expect(counts.yearly).toBeGreaterThanOrEqual(5);
    expect(counts.weekly).toBeGreaterThanOrEqual(2);
    expect(counts.quarterly).toBeGreaterThanOrEqual(3);
  });

  it('不误报外卖/打车/超市', () => {
    for (const name of ['美团外卖', '滴滴出行', '永辉超市', '某会员店']) {
      expect(detectedNames.has(name)).toBe(false);
    }
  });

  it('统计字段自洽', () => {
    expect(result.stats.totalTransactions).toBe(
      known.transactions.length + noise.transactions.length,
    );
    expect(result.stats.subscriptionCount).toBe(result.subscriptions.length);
    const annual = result.subscriptions.reduce((sum, item) => sum + (item.annualCost ?? 0), 0);
    expect(result.stats.annualTotal).toBeCloseTo(annual, 2);
  });

  it('每条订阅都带下次扣款日与年化成本', () => {
    for (const item of result.subscriptions) {
      expect(item.nextChargeDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(item.annualCost).toBeGreaterThan(0);
      expect(item.confidence).toBeGreaterThanOrEqual(0.55);
      expect(item.occurrences).toBeGreaterThanOrEqual(2);
    }
  });

  it('结果按年化成本降序', () => {
    const list = result.subscriptions.map((item) => item.annualCost ?? 0);
    const sorted = [...list].sort((a, b) => b - a);
    expect(list).toEqual(sorted);
  });
});
