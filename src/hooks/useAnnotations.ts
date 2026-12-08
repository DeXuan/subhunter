/**
 * 标注集状态管理
 *
 * 主存储：PostgreSQL（同源 /toolapi）；localStorage 作为本地缓存与离线降级。
 * 读写都经过 `validateAnnotationSet`，避免脏数据进入回测。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Annotation, AnnotationSet } from '../lib/calibration/annotate';
import { validateAnnotationSet } from '../lib/calibration/annotate';
import { fetchRemoteState, putAnnotations } from '../lib/api';

const STORAGE_KEY = 'subhunter_annotations_v1';

/** 深拷贝，切断与外部对象的引用 */
function cloneSet(set: AnnotationSet): AnnotationSet {
  return {
    version: 1,
    createdAt: set.createdAt,
    source: set.source,
    annotations: set.annotations.map((annotation) => ({
      ...annotation,
      amounts: [...annotation.amounts],
    })),
  };
}

/** 从 localStorage 读取并校验 */
function readStoredSet(): AnnotationSet | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validateAnnotationSet(parsed) ? cloneSet(parsed) : null;
  } catch {
    return null;
  }
}

/** 写入 localStorage；存储不可用时静默降级为仅内存 */
function persistSet(set: AnnotationSet | null): void {
  try {
    if (set) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(set));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 隐私模式或配额不足时忽略 */
  }
}

export interface UseAnnotationsResult {
  annotationSet: AnnotationSet | null;
  setAnnotations: (set: AnnotationSet) => void;
  /** 翻转某条标注（用于快捷切换） */
  toggleAnnotation: (merchant: string) => void;
  /** 明确标注为 true/false；再次点击同一值视为取消标注 */
  setActual: (merchant: string, actual: boolean) => void;
  exportSet: () => string;
  importSet: (text: string) => void;
  clear: () => void;
}

/** 标注集：读取 / 保存 / 修改 / 导出 / 导入 */
export function useAnnotations(): UseAnnotationsResult {
  const initialRef = useRef<AnnotationSet | null | undefined>(undefined);
  if (initialRef.current === undefined) initialRef.current = readStoredSet();

  const [annotationSet, setState] = useState<AnnotationSet | null>(initialRef.current);
  const setRef = useRef<AnnotationSet | null>(initialRef.current);

  const apply = useCallback((next: AnnotationSet | null) => {
    setRef.current = next;
    persistSet(next);
    setState(next);
    void putAnnotations(next ? next.annotations : []);
  }, []);

  // 启动时从服务端同步标注（服务端为空时保留本地缓存）
  useEffect(() => {
    let cancelled = false;
    void fetchRemoteState().then((remote) => {
      if (cancelled || !remote) return;
      if (remote.annotations.length > 0) {
        apply({
          version: 1,
          createdAt: new Date().toISOString(),
          source: 'server',
          annotations: remote.annotations.map((item) => ({
            merchant: item.merchant,
            predicted: item.predicted,
            confidence: item.confidence,
            actual: item.actual,
            amounts: item.amounts,
            lastDate: item.lastDate,
            labeled: item.labeled,
          })),
        });
        return;
      }
      // 服务端为空时，把本地历史标注迁移到 PostgreSQL
      const local = setRef.current;
      if (local && local.annotations.length > 0) void putAnnotations(local.annotations);
    });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  const update = useCallback(
    (updater: (previous: AnnotationSet | null) => AnnotationSet | null) => {
      const previous = setRef.current;
      const next = updater(previous);
      if (next !== previous) apply(next);
    },
    [apply],
  );

  const setAnnotations = useCallback(
    (set: AnnotationSet) => {
      apply(cloneSet(set));
    },
    [apply],
  );

  const toggleAnnotation = useCallback(
    (merchant: string) => {
      update((previous) => {
        if (!previous) return previous;
        let changed = false;
        const annotations: Annotation[] = previous.annotations.map((annotation) => {
          if (annotation.merchant !== merchant) return annotation;
          changed = true;
          return { ...annotation, actual: !annotation.actual, labeled: true };
        });
        return changed ? { ...previous, annotations } : previous;
      });
    },
    [update],
  );

  const setActual = useCallback(
    (merchant: string, actual: boolean) => {
      update((previous) => {
        if (!previous) return previous;
        let changed = false;
        const annotations = previous.annotations.map((annotation) => {
          if (annotation.merchant !== merchant) return annotation;
          changed = true;
          if (annotation.labeled && annotation.actual === actual) {
            return { ...annotation, actual: annotation.predicted, labeled: false };
          }
          return { ...annotation, actual, labeled: true };
        });
        return changed ? { ...previous, annotations } : previous;
      });
    },
    [update],
  );

  const exportSet = useCallback((): string => {
    if (!annotationSet) return '';
    return JSON.stringify(annotationSet, null, 2);
  }, [annotationSet]);

  const importSet = useCallback(
    (text: string) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('标注集不是有效的 JSON');
      }
      if (!validateAnnotationSet(parsed)) {
        throw new Error(
          '标注集格式不正确：需要 version=1，且每条标注包含 merchant / predicted / confidence / actual / amounts / lastDate',
        );
      }
      apply(cloneSet(parsed));
    },
    [apply],
  );

  const clear = useCallback(() => {
    apply(null);
  }, [apply]);

  // 跨标签页同步
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readStoredSet();
      setRef.current = next;
      setState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return {
    annotationSet,
    setAnnotations,
    toggleAnnotation,
    setActual,
    exportSet,
    importSet,
    clear,
  };
}
