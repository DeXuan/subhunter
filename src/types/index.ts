/**
 * 领域类型定义（单一事实源）
 *
 * 说明：UI 层通过 `normalizeSubscription` 兼容部分可选字段，
 * 因此分析引擎在生成 Subscription 时只需保证核心字段完整。
 */

/**
 * 账单来源：支付宝 / 微信 / 通用银行信用卡 / 通用银行储蓄卡 /
 * 招商银行信用卡 / 工商银行储蓄卡 / 建设银行信用卡
 */
export type BillSource =
  | 'alipay'
  | 'wechat'
  | 'bank-credit'
  | 'bank-debit'
  | 'cmb-credit'
  | 'icbc-debit'
  | 'ccb-credit';

/** 扣款周期（含半年付） */
export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

/** 订阅状态 */
export type SubscriptionStatus = 'active' | 'canceled';

/** 置信度分级：高置信 / 待确认 / 排除 */
export type ConfidenceLevel = 'high' | 'pending' | 'excluded';

/** 文本编码 */
export type TextEncoding = 'utf-8' | 'utf-8-bom' | 'gbk';

/** 账单中的一条交易记录 */
export interface Transaction {
  /** 可由解析器生成的稳定 id；UI 不依赖其存在 */
  id?: string;
  /** 交易日期，ISO 格式（YYYY-MM-DD 或完整 ISO 字符串） */
  date: string;
  /** 商户名（解析层归一化前后均可） */
  merchant: string;
  /** 金额（正数，单位：元） */
  amount: number;
  /** 账单来源 */
  source: BillSource;
  /** 原始摘要 / 商品说明 */
  description?: string;
  /** 交易分类 */
  category?: string;
  /** 原始商户名（归一化前） */
  rawMerchant?: string;
  /** 原始交易状态 */
  status?: string;
}

/** 一条被识别出的订阅 */
export interface Subscription {
  id: string;
  /** 展示名称（可被用户编辑） */
  name: string;
  /** 归一化后的商户标识 */
  merchant: string;
  /** 单次扣款金额（元） */
  amount: number;
  /** 扣款周期 */
  cycle: BillingCycle;
  /** 下次扣款日期（ISO），未知时为空 */
  nextChargeDate?: string;
  /** 置信度 0~1 */
  confidence: number;
  /** 订阅状态；缺省视为 active */
  status?: SubscriptionStatus;
  /** 已观察到的扣款次数 */
  occurrences?: number;
  /** 最近一次扣款日期 */
  lastChargeDate?: string;
  /** 来源账单 */
  source?: BillSource;
  /** 分析层计算的年化成本；缺省时由 UI 按周期计算 */
  annualCost?: number;
  /** 订阅分类；缺省归为「其他」 */
  category?: string;
  /** 支付方式（支付宝 / 微信 / 银行卡 / 其他） */
  paymentMethod?: string;
  /** 用户备注（最多 200 字） */
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** 单个商户的周期性分析结果 */
export interface PeriodicityAnalysis {
  /** 最匹配的扣款周期 */
  cycle: BillingCycle;
  /** 交易次数 */
  count: number;
  /** 平均单次金额 */
  averageAmount: number;
  /** 相邻扣款间隔（天） */
  intervals: number[];
  /** 间隔规律度 0~1 */
  regularity: number;
  /** 金额稳定度 0~1 */
  stability: number;
  /** 出现次数分 0~1 */
  occurrenceScore: number;
  /** 关键词分 0 或 1 */
  keywordScore: number;
  /** 综合置信度 0~1 */
  score: number;
  /** 置信度分级 */
  level: ConfidenceLevel;
  /** 最近一次扣款日期 */
  lastDate: string;
  /** 预测的下次扣款日期 */
  nextDate: string;
}

/** 分析引擎的汇总统计 */
export interface AnalysisStats {
  totalTransactions: number;
  subscriptionCount: number;
  annualTotal: number;
  monthlyAverage: number;
  highConfidenceCount?: number;
  pendingCount?: number;
}

/** 分析引擎的返回结构 */
export interface AnalysisResult {
  subscriptions: Subscription[];
  stats: AnalysisStats;
}

/** 分析引擎可选项 */
export interface AnalysisOptions {
  /** 纳入结果的最低置信度，默认 0.55 */
  minScore?: number;
}

/** 单个账单适配器的解析结果 */
export interface BillParseResult {
  transactions: Transaction[];
  warnings: string[];
}

/** CSV 解析结果 */
export interface ParsedBill {
  source: BillSource;
  transactions: Transaction[];
  warnings: string[];
  /** 实际使用的文本编码 */
  encoding?: TextEncoding;
}

/** JSON 导出备份结构 */
export interface ExportPayload {
  app: 'subhunter';
  version: number;
  exportedAt: string;
  subscriptions: Subscription[];
}
