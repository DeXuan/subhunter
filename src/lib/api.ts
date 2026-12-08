/**
 * 数据服务客户端（同源 /toolapi）
 *
 * 所有方法在网络失败或 API 未部署时安全返回 null/false，
 * 调用方回退到 IndexedDB / localStorage 缓存，保证离线可用。
 */
import type { Subscription, Transaction } from '../types';

const API_BASE = '/toolapi';

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
      ...init,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export interface RemoteState {
  subscriptions: Subscription[];
  annotations: Array<{
    merchant: string;
    predicted: boolean;
    confidence: number;
    actual: boolean;
    amounts: number[];
    lastDate: string;
    labeled?: boolean;
  }>;
  budgets: Record<string, number>;
}

export function fetchRemoteState(): Promise<RemoteState | null> {
  return request<RemoteState>('/subhunter/state');
}

export async function pushSubscriptions(subscriptions: readonly Subscription[]): Promise<boolean> {
  if (subscriptions.length === 0) return true;
  return (
    (await request('/subhunter/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ subscriptions }),
    })) !== null
  );
}

export async function patchSubscription(id: string, patch: Partial<Subscription>): Promise<boolean> {
  return (
    (await request(`/subhunter/subscriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })) !== null
  );
}

export async function deleteSubscriptionRemote(id: string): Promise<void> {
  await request(`/subhunter/subscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function clearSubscriptionsRemote(): Promise<void> {
  await request('/subhunter/subscriptions', { method: 'DELETE' });
}

export async function putAnnotations(annotations: ReadonlyArray<object>): Promise<void> {
  await request('/subhunter/annotations', {
    method: 'PUT',
    body: JSON.stringify({ annotations }),
  });
}

export async function putBudgets(budgets: Record<string, number>): Promise<void> {
  await request('/subhunter/budgets', {
    method: 'PUT',
    body: JSON.stringify({ budgets }),
  });
}

export async function postBill(input: {
  source: string;
  encoding?: string;
  fileName?: string;
  transactions: readonly Transaction[];
}): Promise<void> {
  await request('/subhunter/bills', { method: 'POST', body: JSON.stringify(input) });
}
