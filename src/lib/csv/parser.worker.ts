/**
 * CSV 解析 Worker：把解码 + CSV 解析移出主线程
 *
 * 输入：{ type: 'parse', buffer: ArrayBuffer }
 * 输出：{ type: 'done', result: ParsedBill } | { type: 'error', message: string }
 */
import { detectAndParseBuffer } from './worker-api';

interface ParseRequest {
  type: 'parse';
  buffer: ArrayBuffer;
}

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const data = event.data;
  if (!data || data.type !== 'parse') return;

  try {
    const result = detectAndParseBuffer(data.buffer);
    (self as unknown as Worker).postMessage({ type: 'done', result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    (self as unknown as Worker).postMessage({ type: 'error', message });
  }
};
