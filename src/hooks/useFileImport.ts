import { useCallback, useRef, useState } from 'react';
import type { ParsedBill, Subscription } from '../types';
import { parseBillFile } from '../lib/csv/worker-client';
import { analyzeTransactions } from '../lib/analysis';
import { postBill } from '../lib/api';
import { normalizeSubscription, toErrorMessage } from './subscriptionUtils';

export type ImportStage =
  'idle' | 'reading' | 'decoding' | 'parsing' | 'analyzing' | 'done' | 'error';

export const IMPORT_STAGES: ReadonlyArray<{ key: ImportStage; label: string; hint: string }> = [
  { key: 'reading', label: '读取文件', hint: '从本地磁盘读取账单' },
  { key: 'decoding', label: '解码文本', hint: '自动识别 GBK / UTF-8 编码' },
  { key: 'parsing', label: '解析账单', hint: '识别交易记录与商户' },
  { key: 'analyzing', label: '分析订阅', hint: '检测周期与置信度' },
];

const MAX_FILE_SIZE = 50 * 1024 * 1024;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface UseFileImportResult {
  stage: ImportStage;
  isBusy: boolean;
  parsed: ParsedBill | null;
  subscriptions: Subscription[];
  error: string | null;
  startImport: (file: File) => Promise<void>;
  reset: () => void;
}

/** CSV 导入流程：校验 → 读取 → 解码 / 解析 → 分析订阅 */
export function useFileImport(): UseFileImportResult {
  const [stage, setStage] = useState<ImportStage>('idle');
  const [parsed, setParsed] = useState<ParsedBill | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const startImport = useCallback(async (file: File) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setParsed(null);
    setSubscriptions([]);
    setError(null);

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setStage('error');
      setError('仅支持 .csv 格式的账单文件');
      busyRef.current = false;
      return;
    }
    if (file.size === 0) {
      setStage('error');
      setError('文件为空，请确认导出的账单是否完整');
      busyRef.current = false;
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setStage('error');
      setError('文件超过 50MB，请分月导出后再试');
      busyRef.current = false;
      return;
    }

    try {
      setStage('reading');
      await delay(160);
      setStage('decoding');

      const parsePromise = parseBillFile(file);
      await delay(140);
      setStage('parsing');

      const bill = await parsePromise;
      if (!bill || !Array.isArray(bill.transactions)) {
        throw new Error('账单解析结果格式异常');
      }
      const normalizedBill: ParsedBill = {
        source: bill.source,
        transactions: bill.transactions,
        warnings: Array.isArray(bill.warnings)
          ? bill.warnings.filter((warning): warning is string => typeof warning === 'string')
          : [],
      };
      setParsed(normalizedBill);
      // 账单与交易明细留存到 PostgreSQL（失败不影响本地解析流程）
      void postBill({
        source: normalizedBill.source,
        fileName: file.name,
        transactions: normalizedBill.transactions,
      });
      setStage('analyzing');
      await delay(120);

      const analysis = await Promise.resolve(analyzeTransactions(normalizedBill.transactions));
      const list = Array.isArray(analysis?.subscriptions)
        ? analysis.subscriptions.map((item: Subscription) => normalizeSubscription(item))
        : [];
      setSubscriptions(list);
      setStage('done');
    } catch (err) {
      setStage('error');
      setError(toErrorMessage(err, '账单解析失败，请确认文件来自支付宝或微信'));
    } finally {
      busyRef.current = false;
    }
  }, []);

  const reset = useCallback(() => {
    setStage('idle');
    setParsed(null);
    setSubscriptions([]);
    setError(null);
    busyRef.current = false;
  }, []);

  return {
    stage,
    isBusy:
      stage === 'reading' || stage === 'decoding' || stage === 'parsing' || stage === 'analyzing',
    parsed,
    subscriptions,
    error,
    startImport,
    reset,
  };
}
