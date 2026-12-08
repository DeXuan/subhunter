/**
 * 订阅分类与支付方式常量
 *
 * 分类为预设枚举，用户未选择或缺省时归为「其他」；
 * 支付方式同理，未填写时保留为空（CSV 导出为空列）。
 */

/** 预设订阅分类 */
export const PRESET_CATEGORIES = [
  '影音娱乐',
  '音乐',
  '云服务',
  '软件工具',
  '会员服务',
  '生活服务',
  '学习教育',
  '其他',
] as const;

/** 预设分类类型 */
export type PresetCategory = (typeof PRESET_CATEGORIES)[number];

/** 缺省分类 */
export const DEFAULT_CATEGORY: PresetCategory = '其他';

/** 预设支付方式 */
export const PAYMENT_METHODS = ['支付宝', '微信', '银行卡', '其他'] as const;

/** 预设支付方式类型 */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** 判断文本是否为预设分类 */
export function isPresetCategory(value: string): value is PresetCategory {
  return (PRESET_CATEGORIES as readonly string[]).includes(value);
}

/** 判断文本是否为预设支付方式 */
export function isPaymentMethod(value: string): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

/**
 * 取订阅分类，缺省归为「其他」。
 *
 * @param category 原始分类（可能为空）
 */
export function categoryOf(category?: string | null): string {
  const value = category?.trim();
  return value || DEFAULT_CATEGORY;
}