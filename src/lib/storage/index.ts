/**
 * 存储层统一入口
 *
 * 对上层（hooks/UI）暴露统一 API：
 * - `loadSubscriptions` / `saveSubscriptions` / `clearAll` 操作 IndexedDB
 * - `exportData` / `importData` 处理 JSON 备份
 */

import type { Subscription } from '../../types';
import {
  clearAll,
  closeDatabase,
  countSubscriptions,
  deleteSubscription,
  isIndexedDBAvailable,
  loadSubscriptions,
  openDatabase,
  saveSubscriptions,
  upsertSubscriptions,
} from './db';
import { createExportBlob, parseExport, serializeExport } from './export';

/**
 * 导出订阅数据为 JSON Blob。
 *
 * @returns 可直接下载的 Blob
 */
export async function exportData(): Promise<Blob> {
  const subscriptions = await loadSubscriptions();
  return createExportBlob(subscriptions);
}

/**
 * 从 JSON 文本导入订阅并整体保存。
 *
 * @param input JSON 文本
 * @returns 导入后的订阅列表
 */
export async function importData(input: string): Promise<Subscription[]> {
  const subscriptions = parseExport(input);
  await saveSubscriptions(subscriptions);
  return subscriptions;
}

export {
  clearAll,
  closeDatabase,
  countSubscriptions,
  deleteSubscription,
  isIndexedDBAvailable,
  loadSubscriptions,
  openDatabase,
  saveSubscriptions,
  serializeExport,
  upsertSubscriptions,
};
export { createExportPayload, parseExport, inspectExport } from './export';
