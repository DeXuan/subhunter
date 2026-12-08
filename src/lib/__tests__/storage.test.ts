import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Subscription } from '../../types';
import {
  clearAll,
  closeDatabase,
  countSubscriptions,
  deleteSubscription,
  loadSubscriptions,
  saveSubscriptions,
  upsertSubscriptions,
} from '../storage/db';

/** 构造订阅 */
function makeSub(id: string, name = `订阅${id}`): Subscription {
  return {
    id,
    name,
    merchant: name,
    amount: 25,
    cycle: 'monthly',
    confidence: 0.9,
  };
}

describe('IndexedDB 存储', () => {
  beforeEach(async () => {
    await closeDatabase();
    await clearAll();
  });

  afterEach(async () => {
    await clearAll();
    await closeDatabase();
  });

  it('保存后读取', async () => {
    await saveSubscriptions([makeSub('a'), makeSub('b')]);
    const list = await loadSubscriptions();
    expect(list).toHaveLength(2);
    expect(list.map((item) => item.id).sort()).toEqual(['a', 'b']);
  });

  it('整体覆盖保存', async () => {
    await saveSubscriptions([makeSub('a'), makeSub('b')]);
    await saveSubscriptions([makeSub('c')]);
    const list = await loadSubscriptions();
    expect(list.map((item) => item.id)).toEqual(['c']);
  });

  it('增量写入与删除', async () => {
    await upsertSubscriptions([makeSub('a')]);
    await upsertSubscriptions([makeSub('b')]);
    expect(await countSubscriptions()).toBe(2);
    await deleteSubscription('a');
    expect(await countSubscriptions()).toBe(1);
  });

  it('清空全部数据', async () => {
    await saveSubscriptions([makeSub('a'), makeSub('b')]);
    await clearAll();
    expect(await loadSubscriptions()).toEqual([]);
  });

  it('空列表保存不报错', async () => {
    await saveSubscriptions([]);
    expect(await countSubscriptions()).toBe(0);
  });
});
