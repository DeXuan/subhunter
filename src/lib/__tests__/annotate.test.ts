import { describe, expect, it } from 'vitest';
import type { AnalysisResult, Transaction } from '../../types';
import { analyzeTransactions } from '../analysis';
import type { AnnotationSet } from '../calibration/annotate';
import { buildAnnotationList, validateAnnotationSet } from '../calibration/annotate';

/** 构造交易 */
function tx(
  date: string,
  amount: number,
  merchant: string,
  description = '会员订阅',
  source: Transaction['source'] = 'alipay',
): Transaction {
  return { date, merchant, description, amount, source };
}

/** 三个月标准月付订阅 */
function monthlyIqiyi(): Transaction[] {
  return [
    tx('2024-01-15', 25, '支付宝-爱奇艺', '黄金VIP会员连续包月'),
    tx('2024-02-15', 25, '爱奇艺（12345678）', '黄金VIP会员连续包月'),
    tx('2024-03-15', 25, '财付通-爱奇艺', '黄金VIP会员连续包月'),
  ];
}

/** 合法标注集 */
function validSet(): AnnotationSet {
  return {
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    source: 'alipay',
    annotations: [
      {
        merchant: '爱奇艺',
        predicted: true,
        confidence: 0.89,
        actual: true,
        amounts: [25, 25],
        lastDate: '2024-03-15',
      },
    ],
  };
}

describe('buildAnnotationList', () => {
  it('为周期商户生成一条标注，默认 actual 等于 predicted 且未标注', () => {
    const transactions = monthlyIqiyi();
    const result = analyzeTransactions(transactions);
    const list = buildAnnotationList(result, transactions);

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      merchant: '爱奇艺',
      predicted: true,
      actual: true,
      labeled: false,
      lastDate: '2024-03-15',
    });
    expect(list[0].confidence).toBeCloseTo(0.8867, 4);
    expect(list[0].amounts).toEqual([25, 25, 25]);
  });

  it('金额序列按日期升序，不受输入顺序影响', () => {
    const transactions = [
      tx('2024-03-15', 33, '某视频', '会员订阅'),
      tx('2024-01-15', 11, '某视频', '会员订阅'),
      tx('2024-02-15', 22, '某视频', '会员订阅'),
    ];
    const list = buildAnnotationList(analyzeTransactions(transactions), transactions);
    expect(list[0]?.amounts).toEqual([11, 22, 33]);
    expect(list[0]?.lastDate).toBe('2024-03-15');
  });

  it('低分候选标记为 predicted=false，用于统计漏报', () => {
    const transactions = [
      tx('2024-01-01', 10, '某云服务', '服务费'),
      tx('2024-02-01', 100, '某云服务', '服务费'),
    ];
    const result = analyzeTransactions(transactions);
    const list = buildAnnotationList(result, transactions);

    expect(result.subscriptions).toHaveLength(0);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      merchant: '某云服务',
      predicted: false,
      actual: false,
      confidence: 0.5212,
    });
  });

  it('同商户不同写法合并为一条标注', () => {
    const list = buildAnnotationList(analyzeTransactions(monthlyIqiyi()), monthlyIqiyi());
    expect(list).toHaveLength(1);
    expect(list[0]?.merchant).toBe('爱奇艺');
    expect(list[0]?.amounts).toHaveLength(3);
  });

  it('命中排除关键词的商户不进入待标注列表', () => {
    const transactions = ['2024-01-10', '2024-02-10', '2024-03-10'].map((date) =>
      tx(date, 30, '美团外卖', '午餐'),
    );
    expect(buildAnnotationList(analyzeTransactions(transactions), transactions)).toEqual([]);
  });

  it('同一商户单日多笔被排除', () => {
    const transactions = [
      tx('2024-01-01', 30, '某会员店', '会员消费'),
      tx('2024-01-01', 30, '某会员店', '会员消费'),
      tx('2024-02-01', 30, '某会员店', '会员消费'),
    ];
    expect(buildAnnotationList(analyzeTransactions(transactions), transactions)).toEqual([]);
  });

  it('未匹配标准周期的商户不进入待标注列表', () => {
    const transactions = [
      tx('2024-01-01', 10, '某商店', '购物'),
      tx('2024-01-10', 10, '某商店', '购物'),
      tx('2024-01-20', 10, '某商店', '购物'),
    ];
    expect(buildAnnotationList(analyzeTransactions(transactions), transactions)).toEqual([]);
  });

  it('空输入返回空列表', () => {
    expect(buildAnnotationList(analyzeTransactions([]), [])).toEqual([]);
  });

  it('分析结果中的订阅即使原始交易缺失也会保留', () => {
    const result: AnalysisResult = {
      subscriptions: [
        {
          id: 'sub-x',
          name: '手工订阅',
          merchant: '手工订阅',
          amount: 12,
          cycle: 'monthly',
          confidence: 0.8,
        },
      ],
      stats: {
        totalTransactions: 0,
        subscriptionCount: 1,
        annualTotal: 144,
        monthlyAverage: 12,
      },
    };
    const list = buildAnnotationList(result, []);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      merchant: '手工订阅',
      predicted: true,
      actual: true,
      amounts: [12],
      lastDate: '',
    });
  });

  it('结果按置信度降序排列', () => {
    const transactions = [
      ...monthlyIqiyi(),
      tx('2024-01-05', 60, '某软件', '年度会员'),
      tx('2025-01-05', 60, '某软件', '年度会员'),
    ];
    const list = buildAnnotationList(analyzeTransactions(transactions), transactions);
    const scores = list.map((item) => item.confidence);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });
});

describe('validateAnnotationSet', () => {
  it('接受合法标注集', () => {
    expect(validateAnnotationSet(validSet())).toBe(true);
  });

  it('拒绝 null 与非对象', () => {
    expect(validateAnnotationSet(null)).toBe(false);
    expect(validateAnnotationSet('x')).toBe(false);
    expect(validateAnnotationSet([])).toBe(false);
  });

  it('拒绝错误的 version', () => {
    expect(validateAnnotationSet({ ...validSet(), version: 2 })).toBe(false);
    expect(validateAnnotationSet({ ...validSet(), version: '1' })).toBe(false);
  });

  it('拒绝缺失 createdAt 或 source', () => {
    expect(validateAnnotationSet({ ...validSet(), createdAt: '' })).toBe(false);
    expect(validateAnnotationSet({ ...validSet(), source: undefined })).toBe(false);
  });

  it('拒绝 annotations 不是数组', () => {
    expect(validateAnnotationSet({ ...validSet(), annotations: {} })).toBe(false);
  });

  it('拒绝布尔字段类型错误', () => {
    const data = validSet();
    const bad = {
      ...data,
      annotations: [{ ...data.annotations[0], predicted: 'yes' }],
    };
    expect(validateAnnotationSet(bad)).toBe(false);
  });

  it('拒绝越界或非有限置信度', () => {
    const data = validSet();
    for (const confidence of [-0.1, 1.1, Number.NaN, Infinity]) {
      const bad = { ...data, annotations: [{ ...data.annotations[0], confidence }] };
      expect(validateAnnotationSet(bad)).toBe(false);
    }
  });

  it('拒绝金额序列中的非数字', () => {
    const data = validSet();
    const bad = { ...data, annotations: [{ ...data.annotations[0], amounts: [25, '25'] }] };
    expect(validateAnnotationSet(bad)).toBe(false);
  });

  it('拒绝空商户名与非字符串最近日期', () => {
    const data = validSet();
    expect(
      validateAnnotationSet({
        ...data,
        annotations: [{ ...data.annotations[0], merchant: '   ' }],
      }),
    ).toBe(false);
    expect(
      validateAnnotationSet({
        ...data,
        annotations: [{ ...data.annotations[0], lastDate: 20240101 }],
      }),
    ).toBe(false);
  });

  it('labeled 可选，存在时必须是布尔值', () => {
    const data = validSet();
    expect(
      validateAnnotationSet({ ...data, annotations: [{ ...data.annotations[0], labeled: true }] }),
    ).toBe(true);
    expect(
      validateAnnotationSet({ ...data, annotations: [{ ...data.annotations[0], labeled: 1 }] }),
    ).toBe(false);
  });
});
