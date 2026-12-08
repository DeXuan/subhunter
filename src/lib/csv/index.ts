/**
 * CSV 解析层统一入口
 *
 * `detectAndParse(file)`：读字节 → 委托 `detectAndParseBuffer` 做编码探测/格式嗅探/适配器解析。
 * 主线程与 Web Worker 共用同一套解析逻辑（worker-api.ts），避免两处实现漂移。
 */

import type { ParsedBill } from '../../types';
import { logger } from '../utils/logger';
import { detectAndParseBuffer } from './worker-api';

const log = logger.child('csv');

/**
 * 读取文件字节。
 *
 * 优先使用 `File.arrayBuffer()`；旧浏览器/测试环境缺失时回退 FileReader。
 *
 * @param file 用户选择的文件
 */
async function readFileBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (result instanceof ArrayBuffer) resolve(result);
      else reject(new Error('读取账单文件失败'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('读取账单文件失败'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * 探测并解析账单文件。
 *
 * @param file 用户选择的 CSV 文件
 * @returns 统一结构的账单解析结果
 * @throws 文件为空、编码不支持、格式无法识别时抛出可读错误
 */
export async function detectAndParse(file: File): Promise<ParsedBill> {
  const buffer = await readFileBuffer(file);
  const bill = detectAndParseBuffer(buffer);
  log.info('账单解析完成', {
    source: bill.source,
    encoding: bill.encoding,
    count: bill.transactions.length,
  });
  return bill;
}

export { detectEncoding, decodeBuffer } from './detect';
export { detectAndParseBuffer } from './worker-api';
export { parseCsv } from './parse';
export { parseAlipayBill } from './alipay';
export { parseWechatBill } from './wechat';
export { parseBankCreditBill } from './bank-credit';
export { parseBankDebitBill } from './bank-debit';
export { parseCmbCreditBill } from './cmb-credit';
export { parseIcbcDebitBill } from './icbc-debit';
export { parseCcbCreditBill } from './ccb-credit';
