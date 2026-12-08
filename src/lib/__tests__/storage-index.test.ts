import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Subscription } from '../../types';

// index.ts 是薄封装层，测其导出 API 的契约与转发正确性
vi.mock('../storage/db', () => ({
  clearAll: vi.fn(async () => undefined),
  closeDatabase: vi.fn(async () => undefined),
  countSubscriptions: vi.fn(async () => 0),
  deleteSubscription: vi.fn(async () => undefined),
  isIndexedDBAvailable: vi.fn(() => true),
  loadSubscriptions: vi.fn(async () => []),
  openDatabase: vi.fn(async () => undefined),
  saveSubscriptions: vi.fn(async () => undefined),
  upsertSubscriptions: vi.fn(async () => undefined),
}));

vi.mock('../storage/export', () => ({
  createExportBlob: vi.fn(() => new Blob(['{}'], { type: 'application/json' })),
  createExportPayload: vi.fn(() => ({ version: 1, subscriptions: [] })),
  parseExport: vi.fn(() => []),
  serializeExport: vi.fn(() => '{}'),
  inspectExport: vi.fn(() => ({ count: 0 })),
}));

import * as storage from '../storage/index';
import * as db from '../storage/db';
import * as exp from '../storage/export';

const sample: Subscription = {
  id: 's1',
  name: '爱奇艺',
  merchant: '爱奇艺',
  amount: 25,
  cycle: 'monthly',
  price: 25,
  billingCycle: 'monthly',
  nextBillingDate: '2026-12-15',
  confidence: 0.9,
  canceled: false,
  createdAt: '2026-12-08T00:00:00.000Z',
} as unknown as Subscription;

describe('存储层统一入口', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exportData 读取订阅并生成 Blob', async () => {
    (db.loadSubscriptions as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce([sample]);
    const blob = await storage.exportData();
    expect(db.loadSubscriptions).toHaveBeenCalledTimes(1);
    expect(exp.createExportBlob).toHaveBeenCalledWith([sample]);
    expect(blob).toBeInstanceOf(Blob);
  });

  it('importData 解析后整体保存并返回', async () => {
    (exp.parseExport as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce([sample]);
    const result = await storage.importData('{"version":1,"subscriptions":[]}');
    expect(exp.parseExport).toHaveBeenCalledWith('{"version":1,"subscriptions":[]}');
    expect(db.saveSubscriptions).toHaveBeenCalledWith([sample]);
    expect(result).toEqual([sample]);
  });

  it('转发底层 API', async () => {
    await storage.clearAll();
    await storage.openDatabase();
    await storage.closeDatabase();
    await storage.deleteSubscription('s1');
    await storage.upsertSubscriptions([sample]);
    await storage.saveSubscriptions([sample]);
    await storage.loadSubscriptions();
    await storage.countSubscriptions();

    expect(db.clearAll).toHaveBeenCalled();
    expect(db.openDatabase).toHaveBeenCalled();
    expect(db.closeDatabase).toHaveBeenCalled();
    expect(db.deleteSubscription).toHaveBeenCalledWith('s1');
    expect(db.upsertSubscriptions).toHaveBeenCalledWith([sample]);
    expect(db.saveSubscriptions).toHaveBeenCalledWith([sample]);
    expect(db.loadSubscriptions).toHaveBeenCalled();
    expect(db.countSubscriptions).toHaveBeenCalled();
  });

  it('isIndexedDBAvailable 透传布尔值', () => {
    expect(storage.isIndexedDBAvailable()).toBe(true);
  });

  it('重新导出 export 工具', () => {
    expect(typeof storage.createExportPayload).toBe('function');
    expect(typeof storage.parseExport).toBe('function');
    expect(typeof storage.inspectExport).toBe('function');
    expect(typeof storage.serializeExport).toBe('function');
  });
});
