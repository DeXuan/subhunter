import { describe, expect, it } from 'vitest';
import type { Subscription } from '../../types';
import { subscriptionsToCsv } from '../storage/export';

const HEADER = '名称,商户,金额,周期,月均,年化,下次扣款,状态,分类,支付方式,备注';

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

describe('CSV 导出', () => {
  it('空列表只输出表头', () => {
    expect(subscriptionsToCsv([])).toBe(HEADER);
  });

  it('按固定列顺序输出完整字段', () => {
    const csv = subscriptionsToCsv([
      makeSub({
        nextChargeDate: '2026-12-15',
        category: '影音娱乐',
        paymentMethod: '支付宝',
        notes: '家庭共享',
      }),
    ]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('爱奇艺,爱奇艺,25.00,每月,25.00,300.00,2026-12-15,进行中,影音娱乐,支付宝,家庭共享');
  });

  it('缺省分类归为其他，缺失支付方式 / 备注 / 日期输出空列', () => {
    const line = subscriptionsToCsv([makeSub()]).split('\n')[1];
    expect(line).toBe('爱奇艺,爱奇艺,25.00,每月,25.00,300.00,,进行中,其他,,');
  });

  it('已取消订阅导出为已取消，年付折算正确', () => {
    const line = subscriptionsToCsv([
      makeSub({ amount: 158, cycle: 'yearly', status: 'canceled' }),
    ]).split('\n')[1];
    expect(line).toContain('158.00,每年,13.17,158.00');
    expect(line).toContain(',已取消,');
  });

  it('逗号字段整体加引号', () => {
    const csv = subscriptionsToCsv([makeSub({ name: '爱奇艺,豪华版' })]);
    expect(csv).toContain('"爱奇艺,豪华版"');
  });

  it('引号转义为双引号', () => {
    const csv = subscriptionsToCsv([makeSub({ merchant: 'A"B', notes: '他说"好"' })]);
    expect(csv).toContain('"A""B"');
    expect(csv).toContain('"他说""好"""');
  });

  it('换行字段整体加引号保留换行', () => {
    const csv = subscriptionsToCsv([makeSub({ notes: '第一行\n第二行' })]);
    expect(csv).toContain('"第一行\n第二行"');
  });

  it('下次扣款只保留日期部分，非法金额按 0 输出', () => {
    const line = subscriptionsToCsv([
      makeSub({ nextChargeDate: '2026-12-15T10:00:00.000Z', amount: Number.NaN }),
    ]).split('\n')[1];
    expect(line).toContain(',2026-12-15,');
    expect(line.split(',')[2]).toBe('0.00');
  });

  it('公式注入防护：= + - @ 开头的字段前置单引号', () => {
    const csv = subscriptionsToCsv([
      makeSub({ name: '=HYPERLINK("http://evil")', notes: '+SUM(A1)' }),
    ]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+SUM(A1)");
  });
});