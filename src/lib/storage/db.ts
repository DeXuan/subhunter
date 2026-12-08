/**
 * IndexedDB 适配器（原生 API，零依赖）
 *
 * 数据库：`subhunter`，对象仓库：`subscriptions`（keyPath = id）。
 * 所有操作均返回 Promise，失败时抛出可读错误。
 */

import type { Subscription } from '../../types';
import { logger } from '../utils/logger';

const log = logger.child('storage.db');

/** 数据库名 */
export const DB_NAME = 'subhunter';
/** 数据库版本 */
export const DB_VERSION = 1;
/** 订阅对象仓库名 */
export const STORE_NAME = 'subscriptions';

let dbPromise: Promise<IDBDatabase> | null = null;

/** 当前环境是否支持 IndexedDB */
export function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

/** 获取 IndexedDB 工厂，缺失时抛出可读错误 */
function getFactory(): IDBFactory {
  if (!isIndexedDBAvailable()) {
    throw new Error('当前浏览器不支持 IndexedDB，无法保存本地台账');
  }
  return indexedDB;
}

/** 把 IDBRequest 包装为 Promise */
function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 请求失败'));
  });
}

/** 把事务完成事件包装为 Promise */
function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 事务失败'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务被中止'));
  });
}

/**
 * 打开（或复用）数据库连接。
 *
 * @returns 已就绪的数据库实例
 */
export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = getFactory().open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_merchant', 'merchant', { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('打开本地数据库失败'));
    request.onblocked = () => reject(new Error('本地数据库被其他页面占用，请关闭其他标签页后重试'));
  });

  // 打开失败时清除缓存，允许下次重试
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

/** 关闭数据库连接（测试/清理用） */
export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return;
  try {
    const db = await dbPromise;
    db.close();
  } catch {
    // 忽略关闭失败
  }
  dbPromise = null;
}

/** 过滤出结构上可用的订阅记录 */
function isSubscriptionRecord(value: unknown): value is Subscription {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && record.id.length > 0;
}

/**
 * 读取全部订阅。
 *
 * @returns 按 id 去重后的订阅列表
 */
export async function loadSubscriptions(): Promise<Subscription[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const records = await requestToPromise<unknown[]>(tx.objectStore(STORE_NAME).getAll());
  return records.filter(isSubscriptionRecord);
}

/**
 * 整体覆盖保存订阅列表。
 *
 * @param subscriptions 完整列表（空数组等价于清空）
 */
export async function saveSubscriptions(subscriptions: readonly Subscription[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.clear();
  for (const item of subscriptions) store.put(item);
  await transactionDone(tx);
  log.debug('订阅已保存', { count: subscriptions.length });
}

/**
 * 增量写入（已存在的 id 覆盖，不存在的新增）。
 *
 * @param subscriptions 待写入列表
 * @returns 实际写入数量
 */
export async function upsertSubscriptions(
  subscriptions: readonly Subscription[],
): Promise<number> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  for (const item of subscriptions) store.put(item);
  await transactionDone(tx);
  return subscriptions.length;
}

/**
 * 删除单条订阅。
 *
 * @param id 订阅 id
 */
export async function deleteSubscription(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).delete(id);
  await transactionDone(tx);
}

/** 清空全部订阅数据 */
export async function clearAll(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).clear();
  await transactionDone(tx);
  log.info('本地台账已清空');
}

/**
 * 统计订阅数量。
 *
 * @returns 仓库内记录数
 */
export async function countSubscriptions(): Promise<number> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, 'readonly');
  return requestToPromise<number>(tx.objectStore(STORE_NAME).count());
}
