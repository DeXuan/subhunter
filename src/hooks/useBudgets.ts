/**
 * 分类预算（信封预算）
 *
 * 主存储：PostgreSQL（同源 /toolapi）；localStorage 作为本地缓存与离线降级。
 * 0 / 空值表示该分类不设预算。
 */

import { useCallback, useEffect, useState } from 'react';
import { roundMoney } from '../lib/utils/money';
import { fetchRemoteState, putBudgets } from '../lib/api';

/** localStorage key */
export const BUDGET_STORAGE_KEY = 'subhunter_budgets_v1';
/** 数据结构版本 */
export const BUDGET_VERSION = 1;

/** 分类 → 月度预算（元） */
export type BudgetMap = Record<string, number>;

interface StoredBudgets {
  version: number;
  budgets: BudgetMap;
}

/** 过滤非法预算值（非有限数或 <= 0 一律丢弃） */
function sanitizeBudgets(value: unknown): BudgetMap {
  if (!value || typeof value !== 'object') return {};
  const result: BudgetMap = {};
  for (const [category, amount] of Object.entries(value)) {
    const key = category.trim();
    if (!key) continue;
    if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
      result[key] = roundMoney(amount);
    }
  }
  return result;
}

/** 从 localStorage 读取预算 */
export function readBudgets(): BudgetMap {
  try {
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return sanitizeBudgets((parsed as { budgets?: unknown }).budgets);
  } catch {
    return {};
  }
}

/** 写入 localStorage；空预算时移除 key */
function persistBudgets(budgets: BudgetMap): void {
  try {
    if (Object.keys(budgets).length === 0) {
      window.localStorage.removeItem(BUDGET_STORAGE_KEY);
      return;
    }
    const payload: StoredBudgets = { version: BUDGET_VERSION, budgets };
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* 隐私模式或配额不足时忽略 */
  }
}

export interface UseBudgetsResult {
  /** 分类 → 月度预算 */
  budgets: BudgetMap;
  /** 设置预算；amount <= 0 等价于移除 */
  setBudget: (category: string, amount: number) => void;
  /** 移除某个分类的预算 */
  removeBudget: (category: string) => void;
  /** 从 localStorage 重新读取 */
  reload: () => void;
}

/** 分类预算：读取 / 设置 / 移除 / 重新加载 */
export function useBudgets(): UseBudgetsResult {
  const [budgets, setBudgets] = useState<BudgetMap>(() => readBudgets());

  // 状态变化后自动持久化
  useEffect(() => {
    persistBudgets(budgets);
  }, [budgets]);

  // 启动时从服务端同步（服务端为空时保留本地缓存）
  useEffect(() => {
    let cancelled = false;
    void fetchRemoteState().then((remote) => {
      if (cancelled || !remote) return;
      if (Object.keys(remote.budgets).length > 0) {
        setBudgets(remote.budgets);
      } else {
        // 服务端为空时，把本地历史预算迁移到 PostgreSQL
        const local = readBudgets();
        if (Object.keys(local).length > 0) void putBudgets(local);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setBudget = useCallback((category: string, amount: number) => {
    const key = category.trim();
    if (!key) return;
    setBudgets((previous) => {
      const next = { ...previous };
      if (Number.isFinite(amount) && amount > 0) {
        next[key] = roundMoney(amount);
      } else {
        delete next[key];
      }
      void putBudgets(next);
      return next;
    });
  }, []);

  const removeBudget = useCallback((category: string) => {
    const key = category.trim();
    if (!key) return;
    setBudgets((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      void putBudgets(next);
      return next;
    });
  }, []);

  const reload = useCallback(() => {
    setBudgets(readBudgets());
  }, []);

  // 跨标签页同步
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== BUDGET_STORAGE_KEY) return;
      reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [reload]);

  return { budgets, setBudget, removeBudget, reload };
}