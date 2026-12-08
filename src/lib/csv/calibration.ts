/**
 * 参数校准框架
 *
 * 把周期检测里散落的可调参数集中为一份 `CalibrationParams`：
 * 默认值取自现有实现（周期容差、置信度阈值、最小出现次数），
 * 改动参数不会影响既有调用方的行为——所有函数都默认使用 `DEFAULT_CALIBRATION`。
 */

import type { BillingCycle } from '../../types';
import { DEFAULT_EXCLUDE_KEYWORDS } from '../analysis/normalize';

/** 标准周期的名义天数（周期定义的事实源） */
export const PERIOD_DAYS: Readonly<Record<BillingCycle, number>> = {
  weekly: 7,
  monthly: 30,
  quarterly: 90,
  semiannual: 182,
  yearly: 365,
};

/** 可校准参数集合 */
export interface CalibrationParams {
  /** 周期容差（天）：monthly: 30±2 → tolerance 2 */
  periodTolerance: Record<BillingCycle, number>;
  /** 金额变异系数上限；CV 达到该值时金额稳定度降为 0 */
  amountCvThreshold: number;
  /** 置信度阈值：>= high 为高置信，>= confirm 为待确认，其余排除 */
  confidenceThresholds: { high: number; confirm: number };
  /** 最小出现次数（少于该次数不参与周期分析） */
  minOccurrences: number;
  /** 排除关键词（命中商户名/摘要即视为非订阅） */
  excludeKeywords: string[];
}

/** 默认参数：与现有 periodicity.ts / normalize.ts 的行为一致 */
export const DEFAULT_CALIBRATION: CalibrationParams = {
  periodTolerance: {
    weekly: 1,
    monthly: 2,
    quarterly: 5,
    semiannual: 7,
    yearly: 10,
  },
  amountCvThreshold: 1,
  confidenceThresholds: { high: 0.75, confirm: 0.55 },
  minOccurrences: 2,
  excludeKeywords: [...DEFAULT_EXCLUDE_KEYWORDS],
};

/**
 * 合并局部参数与默认值，返回完整、可安全修改的新对象。
 *
 * 嵌套对象（periodTolerance / confidenceThresholds）做浅层合并，
 * 数组会被复制，避免调用方修改返回值时污染 DEFAULT_CALIBRATION。
 *
 * @param partial 局部参数
 * @returns 完整参数
 */
export function mergeCalibration(partial: Partial<CalibrationParams> = {}): CalibrationParams {
  return {
    periodTolerance: {
      ...DEFAULT_CALIBRATION.periodTolerance,
      ...partial.periodTolerance,
    },
    amountCvThreshold: partial.amountCvThreshold ?? DEFAULT_CALIBRATION.amountCvThreshold,
    confidenceThresholds: {
      ...DEFAULT_CALIBRATION.confidenceThresholds,
      ...partial.confidenceThresholds,
    },
    minOccurrences: partial.minOccurrences ?? DEFAULT_CALIBRATION.minOccurrences,
    excludeKeywords: [...(partial.excludeKeywords ?? DEFAULT_CALIBRATION.excludeKeywords)],
  };
}

/** 校验单个数值是否为正整数 */
function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * 校验参数是否合法。
 *
 * 只做结构合理性检查（范围、阈值顺序、容差不超过周期天数），
 * 不尝试判断「参数是否能得到理想结果」。
 *
 * @param params 待校验参数
 * @returns 错误信息列表；空数组表示通过
 */
export function validateCalibration(params: CalibrationParams): string[] {
  const errors: string[] = [];

  for (const [cycle, days] of Object.entries(PERIOD_DAYS) as [BillingCycle, number][]) {
    const tolerance = params.periodTolerance?.[cycle];
    if (typeof tolerance !== 'number' || !Number.isFinite(tolerance)) {
      errors.push(`periodTolerance.${cycle} 必须是数字`);
    } else if (tolerance < 0) {
      errors.push(`periodTolerance.${cycle} 不能为负数`);
    } else if (!Number.isInteger(tolerance)) {
      errors.push(`periodTolerance.${cycle} 必须是整数天`);
    } else if (tolerance >= days) {
      errors.push(`periodTolerance.${cycle} 必须小于周期天数 ${days}`);
    }
  }

  const cv = params.amountCvThreshold;
  if (typeof cv !== 'number' || !Number.isFinite(cv) || cv <= 0) {
    errors.push('amountCvThreshold 必须是大于 0 的有限数');
  }

  const { high, confirm } = params.confidenceThresholds ?? { high: NaN, confirm: NaN };
  if (!Number.isFinite(high) || high < 0 || high > 1) {
    errors.push('confidenceThresholds.high 必须落在 0~1');
  }
  if (!Number.isFinite(confirm) || confirm < 0 || confirm > 1) {
    errors.push('confidenceThresholds.confirm 必须落在 0~1');
  }
  if (Number.isFinite(high) && Number.isFinite(confirm) && high <= confirm) {
    errors.push('confidenceThresholds.high 必须大于 confirm');
  }

  if (!isPositiveInteger(params.minOccurrences) || params.minOccurrences < 2) {
    errors.push('minOccurrences 必须是 >= 2 的整数');
  }

  if (!Array.isArray(params.excludeKeywords)) {
    errors.push('excludeKeywords 必须是字符串数组');
  } else if (params.excludeKeywords.some((keyword) => typeof keyword !== 'string' || !keyword.trim())) {
    errors.push('excludeKeywords 不能包含空字符串');
  }

  return errors;
}

/**
 * 判断商户/摘要是否命中排除关键词。
 *
 * @param merchant 商户名
 * @param description 交易摘要
 * @param params 校准参数
 */
export function isKeywordExcluded(
  merchant: string,
  description: string,
  params: CalibrationParams = DEFAULT_CALIBRATION,
): boolean {
  const text = `${merchant} ${description}`.toLowerCase();
  return params.excludeKeywords.some((keyword) => text.includes(keyword.toLowerCase()));
}