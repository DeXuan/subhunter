import { useCallback, useEffect, useRef, useState } from 'react';
import type { Subscription } from '../types';
import {
  clearAll,
  exportData,
  importData,
  loadSubscriptions,
  saveSubscriptions,
} from '../lib/storage';
import {
  clearSubscriptionsRemote,
  deleteSubscriptionRemote,
  fetchRemoteState,
  patchSubscription,
  pushSubscriptions,
} from '../lib/api';
import { normalizeSubscription, toErrorMessage } from './subscriptionUtils';

const DATA_EVENT = 'subhunter:data-change';
export interface UseSubscriptionsResult {
  subscriptions: Subscription[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<Subscription[]>;
  addSubscriptions: (items: Subscription[]) => Promise<number>;
  updateSubscription: (id: string, patch: Partial<Subscription>) => Promise<void>;
  removeSubscription: (id: string) => Promise<void>;
  clearSubscriptions: () => Promise<void>;
  exportToFile: () => Promise<void>;
  importFromFile: (file: File) => Promise<number>;
}

function subscriptionKey(sub: Subscription): string {
  return `${sub.name.trim().toLowerCase()}|${sub.amount.toFixed(2)}|${sub.cycle}`;
}

function extractList(data: unknown): Subscription[] {
  if (Array.isArray(data)) return data.map((item) => normalizeSubscription(item as Subscription));
  if (data && typeof data === 'object') {
    const record = data as { subscriptions?: unknown; items?: unknown; data?: unknown };
    for (const candidate of [record.subscriptions, record.items, record.data]) {
      if (Array.isArray(candidate)) {
        return candidate.map((item) => normalizeSubscription(item as Subscription));
      }
    }
  }
  return [];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function notifyDataChanged(): void {
  window.dispatchEvent(new Event(DATA_EVENT));
}

/** 订阅台账数据：读取 / 保存 / 编辑 / 导出 / 导入 */
export function useSubscriptions(): UseSubscriptionsResult {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<Subscription[]>([]);
  const readyRef = useRef(false);

  const applyList = useCallback((list: Subscription[]) => {
    stateRef.current = list;
    setSubscriptions(list);
  }, []);

  const reload = useCallback(
    async (silent = false): Promise<Subscription[]> => {
      if (!silent) setLoading(true);
      try {
        const data = await loadSubscriptions();
        let list = extractList(data);
        // 服务端为主存储；本地 IndexedDB 作为缓存与离线降级
        const remote = await fetchRemoteState();
        if (remote) {
          if (remote.subscriptions.length > 0) {
            list = remote.subscriptions.map((item) => normalizeSubscription(item));
            await saveSubscriptions(list);
          } else if (list.length > 0) {
            // 首次接入：把本地历史数据迁移到 PostgreSQL
            await pushSubscriptions(list);
          }
        }
        applyList(list);
        readyRef.current = true;
        setError(null);
        return list;
      } catch (err) {
        setError(toErrorMessage(err, '读取本地台账失败'));
        return stateRef.current;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [applyList],
  );

  const getCurrentList = useCallback(async (): Promise<Subscription[]> => {
    if (readyRef.current) return stateRef.current;
    return reload(true);
  }, [reload]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onDataChange = () => {
      void reload(true);
    };
    window.addEventListener(DATA_EVENT, onDataChange);
    return () => window.removeEventListener(DATA_EVENT, onDataChange);
  }, [reload]);

  const addSubscriptions = useCallback(
    async (items: Subscription[]): Promise<number> => {
      const current = await getCurrentList();
      const seen = new Set(current.map(subscriptionKey));
      const fresh: Subscription[] = [];
      for (const item of items) {
        const sub = normalizeSubscription(item);
        const key = subscriptionKey(sub);
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(sub);
      }
      if (fresh.length === 0) return 0;
      const next = [...current, ...fresh];
      await saveSubscriptions(next);
      void pushSubscriptions(fresh);
      applyList(next);
      notifyDataChanged();
      return fresh.length;
    },
    [applyList, getCurrentList],
  );

  const updateSubscription = useCallback(
    async (id: string, patch: Partial<Subscription>): Promise<void> => {
      const current = await getCurrentList();
      const next = current.map((sub) => (sub.id === id ? { ...sub, ...patch } : sub));
      await saveSubscriptions(next);
      void patchSubscription(id, patch);
      applyList(next);
      notifyDataChanged();
    },
    [applyList, getCurrentList],
  );

  const removeSubscription = useCallback(
    async (id: string): Promise<void> => {
      const current = await getCurrentList();
      const next = current.filter((sub) => sub.id !== id);
      await saveSubscriptions(next);
      void deleteSubscriptionRemote(id);
      applyList(next);
      notifyDataChanged();
    },
    [applyList, getCurrentList],
  );

  const clearSubscriptions = useCallback(async (): Promise<void> => {
    await clearAll();
    void clearSubscriptionsRemote();
    applyList([]);
    notifyDataChanged();
  }, [applyList]);

  const exportToFile = useCallback(async (): Promise<void> => {
    const raw: unknown = await (exportData as unknown as () => Promise<unknown>)();
    let blob: Blob;
    if (raw instanceof Blob) {
      blob = raw;
    } else if (typeof raw === 'string') {
      blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    } else {
      const payload = raw ?? {
        app: 'subhunter',
        version: 1,
        exportedAt: new Date().toISOString(),
        subscriptions: stateRef.current,
      };
      blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
    }
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(blob, `subhunter-backup-${date}.json`);
  }, []);

  const importFromFile = useCallback(
    async (file: File): Promise<number> => {
      const text = await file.text();
      try {
        JSON.parse(text);
      } catch {
        throw new Error('文件不是有效的 JSON 备份');
      }
      await (importData as unknown as (input: string) => Promise<unknown>)(text);
      const list = await reload();
      void pushSubscriptions(list);
      notifyDataChanged();
      return list.length;
    },
    [reload],
  );

  return {
    subscriptions,
    loading,
    error,
    reload,
    addSubscriptions,
    updateSubscription,
    removeSubscription,
    clearSubscriptions,
    exportToFile,
    importFromFile,
  };
}
