import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CALIBRATION,
  mergeCalibration,
  validateCalibration,
  isKeywordExcluded,
} from '../csv/calibration';

describe('参数校准框架', () => {
  it('默认参数与现有实现一致', () => {
    expect(DEFAULT_CALIBRATION.periodTolerance).toEqual({
      weekly: 1,
      monthly: 2,
      quarterly: 5,
      semiannual: 7,
      yearly: 10,
    });
    expect(DEFAULT_CALIBRATION.amountCvThreshold).toBe(1);
    expect(DEFAULT_CALIBRATION.confidenceThresholds).toEqual({ high: 0.75, confirm: 0.55 });
    expect(DEFAULT_CALIBRATION.minOccurrences).toBe(2);
    expect(DEFAULT_CALIBRATION.excludeKeywords.length).toBeGreaterThan(0);
  });

  it('合并局部参数时保持其余默认值', () => {
    const merged = mergeCalibration({
      amountCvThreshold: 2,
      confidenceThresholds: { high: 0.9, confirm: 0.6 },
    });
    expect(merged.amountCvThreshold).toBe(2);
    expect(merged.confidenceThresholds).toEqual({ high: 0.9, confirm: 0.6 });
    expect(merged.periodTolerance).toEqual(DEFAULT_CALIBRATION.periodTolerance);
    expect(merged.minOccurrences).toBe(2);
  });

  it('合并时深拷贝数组与嵌套对象，避免污染默认值', () => {
    const merged = mergeCalibration({ excludeKeywords: ['自定义'] });
    merged.excludeKeywords.push('新增');
    merged.periodTolerance.monthly = 99;
    expect(DEFAULT_CALIBRATION.excludeKeywords).not.toContain('新增');
    expect(DEFAULT_CALIBRATION.periodTolerance.monthly).toBe(2);
  });

  it('默认参数校验通过', () => {
    expect(validateCalibration(DEFAULT_CALIBRATION)).toEqual([]);
  });

  it('校验捕获非法周期容差与阈值顺序', () => {
    const list = validateCalibration(
      mergeCalibration({
        periodTolerance: { ...DEFAULT_CALIBRATION.periodTolerance, monthly: 60 },
        confidenceThresholds: { high: 0.5, confirm: 0.8 },
      }),
    );
    expect(list.some((item) => item.includes('monthly'))).toBe(true);
    expect(list.some((item) => item.includes('confidenceThresholds.high'))).toBe(true);
  });

  it('校验捕获非法最小出现次数与金额阈值', () => {
    const list = validateCalibration(mergeCalibration({ minOccurrences: 0, amountCvThreshold: -1 }));
    expect(list.some((item) => item.includes('minOccurrences'))).toBe(true);
    expect(list.some((item) => item.includes('amountCvThreshold'))).toBe(true);
  });

  it('排除关键词命中商户或摘要', () => {
    expect(isKeywordExcluded('美团外卖', '午餐')).toBe(true);
    expect(isKeywordExcluded('爱奇艺', '会员订阅')).toBe(false);
    expect(isKeywordExcluded('爱奇艺', '会员订阅', mergeCalibration({ excludeKeywords: ['爱奇艺'] }))).toBe(
      true,
    );
  });
});