/**
 * Worker 客户端：在 Worker 中解析，失败时回退主线程
 *
 * 小文件（<200KB）直接主线程解析，避免 Worker 启动开销；
 * 大文件走 Worker，保证 UI 不卡顿。
 */

import type { ParsedBill } from '../../types';
import { detectAndParse } from './index';

const WORKER_THRESHOLD = 200 * 1024; // 200KB

interface WorkerDone {
  type: 'done';
  result: ParsedBill;
}
interface WorkerError {
  type: 'error';
  message: string;
}
type WorkerResponse = WorkerDone | WorkerError;

/**
 * 解析账单：按文件大小自动选择 Worker / 主线程。
 *
 * @param file 用户选择的 CSV 文件
 * @returns 统一结构的账单解析结果
 */
export async function parseBillFile(file: File): Promise<ParsedBill> {
  if (file.size < WORKER_THRESHOLD || typeof Worker === 'undefined') {
    return detectAndParse(file);
  }

  const buffer = await file.arrayBuffer();

  return new Promise<ParsedBill>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      // Worker 不可用时回退主线程
      detectAndParse(file).then(resolve, reject);
      return;
    }

    const cleanup = () => worker.terminate();

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (data.type === 'done') {
        cleanup();
        resolve(data.result);
      } else if (data.type === 'error') {
        cleanup();
        reject(new Error(data.message));
      }
    };

    worker.onerror = (event) => {
      cleanup();
      // Worker 加载/执行失败：回退主线程
      detectAndParse(file).then(resolve, reject);
      event.preventDefault();
    };

    worker.postMessage({ type: 'parse', buffer }, [buffer]);
  });
}
