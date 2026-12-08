import { describe, expect, it } from 'vitest';
import type { Subscription } from '../../types';
import {
  createExportPayload,
  inspectExport,
  parseExport,
  serializeExport,
} from '../storage/export';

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

describe('JSON 导入导出', () => {
  it('导出载荷结构完整', () => {
    const now = new Date('2024-06-01T00:00:00.000Z');
    const payload = createExportPayload([makeSub()], now);
    expect(payload.app).toBe('subhunter');
    expect(payload.version).toBe(1);
    expect(payload.exportedAt).toBe('2024-06-01T00:00:00.000Z');
    expect(payload.subscriptions).toHaveLength(1);
  });

  it('序列化后可重新解析', () => {
    const list = [makeSub(), makeSub({ id: 'sub-2', name: 'Netflix' })];
    const parsed = parseExport(serializeExport(list));
    expect(parsed).toHaveLength(2);
    expect(parsed[1].name).toBe('Netflix');
  });

  it('兼容裸数组与 data 字段', () => {
    expect(parseExport(JSON.stringify([makeSub()]))).toHaveLength(1);
    expect(parseExport(JSON.stringify({ data: [makeSub()] }))).toHaveLength(1);
  });

  it('非法 JSON 抛出可读错误', () => {
    expect(() => parseExport('not-json')).toThrow(/JSON/);
  });

  it('结构不符抛出可读错误', () => {
    expect(() => parseExport('{"foo":1}')).toThrow(/subscriptions/);
  });

  it('过滤无效记录', () => {
    const payload = { subscriptions: [makeSub(), { id: 1 }, null] };
    expect(parseExport(JSON.stringify(payload))).toHaveLength(1);
  });

  it('inspectExport 返回统计信息', () => {
    const input = serializeExport([makeSub(), makeSub({ id: 'sub-2' })]);
    const info = inspectExport(input);
    expect(info.total).toBe(2);
    expect(info.exportedAt).toBeTruthy();
  });
});
