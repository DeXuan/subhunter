import { describe, expect, it } from 'vitest';
import {
  ANNUAL_MULTIPLIERS,
  addCycle,
  annualizeCost,
  calculateNextChargeDate,
  monthlyizeCost,
} from '../analysis/annualize';

describe('年化计算', () => {
  it('各周期年化乘数正确', () => {
    expect(annualizeCost(10, 'weekly')).toBe(520);
    expect(annualizeCost(10, 'monthly')).toBe(120);
    expect(annualizeCost(10, 'quarterly')).toBe(40);
    expect(annualizeCost(10, 'semiannual')).toBe(20);
    expect(annualizeCost(10, 'yearly')).toBe(10);
  });

  it('年化乘数表与需求一致', () => {
    expect(ANNUAL_MULTIPLIERS).toEqual({
      weekly: 52,
      monthly: 12,
      quarterly: 4,
      semiannual: 2,
      yearly: 1,
    });
  });

  it('月均成本按年化折算', () => {
    expect(monthlyizeCost(25, 'monthly')).toBe(25);
    expect(monthlyizeCost(120, 'yearly')).toBe(10);
    expect(monthlyizeCost(30, 'quarterly')).toBe(10);
  });

  it('非法金额返回 0', () => {
    expect(annualizeCost(Number.NaN, 'monthly')).toBe(0);
    expect(annualizeCost(Number.POSITIVE_INFINITY, 'yearly')).toBe(0);
  });

  it('下次扣款：周付 +7 天', () => {
    expect(addCycle('2024-01-01', 'weekly')).toBe('2024-01-08');
    expect(calculateNextChargeDate('2024-06-30', 'weekly')).toBe('2024-07-07');
  });

  it('下次扣款：月付处理月末', () => {
    expect(addCycle('2024-01-31', 'monthly')).toBe('2024-02-29');
    expect(addCycle('2023-01-31', 'monthly')).toBe('2023-02-28');
    expect(addCycle('2024-01-15', 'monthly')).toBe('2024-02-15');
  });

  it('下次扣款：季/半年/年付', () => {
    expect(addCycle('2024-01-15', 'quarterly')).toBe('2024-04-15');
    expect(addCycle('2024-07-01', 'semiannual')).toBe('2025-01-01');
    expect(addCycle('2024-02-29', 'yearly')).toBe('2025-02-28');
  });

  it('无法解析日期返回空串', () => {
    expect(addCycle('不是日期', 'monthly')).toBe('');
  });
});
