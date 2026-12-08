import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  diffDays,
  formatISODate,
  normalizeDateText,
  parseDateText,
  toDayNumber,
} from '../utils/date';

describe('日期解析', () => {
  it('解析横线格式（带时间）', () => {
    expect(normalizeDateText('2024-01-05 10:30:00')).toBe('2024-01-05');
    expect(normalizeDateText('2024-1-5')).toBe('2024-01-05');
  });

  it('解析斜杠与点号格式', () => {
    expect(normalizeDateText('2024/01/05')).toBe('2024-01-05');
    expect(normalizeDateText('2024.01.05')).toBe('2024-01-05');
  });

  it('解析中文格式', () => {
    expect(normalizeDateText('2024年1月5日')).toBe('2024-01-05');
    expect(normalizeDateText('2024年1月5日 10:30')).toBe('2024-01-05');
  });

  it('解析紧凑格式', () => {
    expect(normalizeDateText('20240105')).toBe('2024-01-05');
  });

  it('非法日期返回空串/null', () => {
    expect(normalizeDateText('2024-02-30')).toBe('');
    expect(normalizeDateText('不是日期')).toBe('');
    expect(parseDateText('')).toBeNull();
  });

  it('计算跨月间隔天数', () => {
    expect(diffDays('2024-03-31', '2024-03-01')).toBe(30);
    expect(diffDays('2024-01-15', '2024-01-15')).toBe(0);
    expect(diffDays('bad', '2024-01-01')).toBeNull();
  });

  it('日期加天数', () => {
    expect(addDays('2024-01-30', 2)).toBe('2024-02-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('日期加月份处理月末', () => {
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2023-01-31', 1)).toBe('2023-02-28');
    expect(addMonths('2024-01-15', 12)).toBe('2025-01-15');
  });

  it('日期序号与格式化稳定', () => {
    expect(toDayNumber('2024-01-01')).toBe(19723);
    expect(formatISODate(new Date(2024, 0, 5))).toBe('2024-01-05');
  });
});
