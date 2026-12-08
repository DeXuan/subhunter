import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUDGET_STORAGE_KEY, useBudgets } from '../useBudgets';

describe('useBudgets', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('默认没有预算，且不写空数据', () => {
    const { result } = renderHook(() => useBudgets());
    expect(result.current.budgets).toEqual({});
    expect(window.localStorage.getItem(BUDGET_STORAGE_KEY)).toBeNull();
  });

  it('设置预算后持久化到 localStorage', () => {
    const { result } = renderHook(() => useBudgets());
    act(() => result.current.setBudget('影音娱乐', 100));

    expect(result.current.budgets).toEqual({ 影音娱乐: 100 });
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw ?? '')).toEqual({
      version: 1,
      budgets: { 影音娱乐: 100 },
    });
  });

  it('重复设置覆盖旧值，设置 0 等价于移除', () => {
    const { result } = renderHook(() => useBudgets());
    act(() => result.current.setBudget('影音娱乐', 100));
    act(() => result.current.setBudget('影音娱乐', 250.5));
    expect(result.current.budgets).toEqual({ 影音娱乐: 250.5 });

    act(() => result.current.setBudget('影音娱乐', 0));
    expect(result.current.budgets).toEqual({});
    expect(window.localStorage.getItem(BUDGET_STORAGE_KEY)).toBeNull();
  });

  it('removeBudget 只删除指定分类', () => {
    const { result } = renderHook(() => useBudgets());
    act(() => result.current.setBudget('影音娱乐', 100));
    act(() => result.current.setBudget('音乐', 50));
    act(() => result.current.removeBudget('影音娱乐'));

    expect(result.current.budgets).toEqual({ 音乐: 50 });
    expect(JSON.parse(window.localStorage.getItem(BUDGET_STORAGE_KEY) ?? '')).toEqual({
      version: 1,
      budgets: { 音乐: 50 },
    });
  });

  it('reload 读取外部写入的数据，非法数据被忽略', () => {
    const { result } = renderHook(() => useBudgets());
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ version: 1, budgets: { 音乐: 50, 云服务: -5, 软件工具: 'x' } }),
    );
    act(() => result.current.reload());
    expect(result.current.budgets).toEqual({ 音乐: 50 });

    window.localStorage.setItem(BUDGET_STORAGE_KEY, 'not-json');
    act(() => result.current.reload());
    expect(result.current.budgets).toEqual({});
  });
});