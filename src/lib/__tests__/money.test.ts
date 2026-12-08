import { describe, expect, it } from 'vitest';
import { fromCents, parseMoney, roundMoney, sumMoney, toCents } from '../utils/money';

describe('金额解析', () => {
  it('解析普通小数', () => {
    expect(parseMoney('39.00')).toBe(39);
    expect(parseMoney('0.01')).toBe(0.01);
  });

  it('剥离货币符号', () => {
    expect(parseMoney('¥39.00')).toBe(39);
    expect(parseMoney('￥39.00')).toBe(39);
    expect(parseMoney('$12.5')).toBe(12.5);
  });

  it('解析千分位', () => {
    expect(parseMoney('1,234.56')).toBe(1234.56);
    expect(parseMoney('￥12,345.00')).toBe(12345);
  });

  it('解析负数三种写法', () => {
    expect(parseMoney('-39.00')).toBe(-39);
    expect(parseMoney('−39.00')).toBe(-39);
    expect(parseMoney('(39.00)')).toBe(-39);
    expect(parseMoney('（39.00）')).toBe(-39);
  });

  it('解析「分」与「角」单位', () => {
    expect(parseMoney('3900分', { unit: 'auto' })).toBe(39);
    expect(parseMoney('390角', { unit: 'auto' })).toBe(39);
    expect(parseMoney(3900, { unit: 'cent' })).toBe(39);
  });

  it('数字直接透传', () => {
    expect(parseMoney(25)).toBe(25);
    expect(parseMoney(-25.5)).toBe(-25.5);
  });

  it('非法输入返回 null', () => {
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('--39')).toBeNull();
    expect(parseMoney(null)).toBeNull();
    expect(parseMoney(Number.NaN)).toBeNull();
  });

  it('处理元/分转换与精度', () => {
    expect(toCents(39.99)).toBe(3999);
    expect(fromCents(3999)).toBe(39.99);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it('求和保持两位小数', () => {
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6);
    expect(sumMoney([])).toBe(0);
  });
});
