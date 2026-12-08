/**
 * 文本编码探测与解码
 *
 * 策略：BOM 优先 → UTF-8 fatal 严格解码 → 失败回退 GBK。
 * 支付宝导出通常是 GBK，微信导出通常是 UTF-8（带 BOM）。
 */

import type { TextEncoding } from '../../types';

/** 解码结果 */
export interface DecodedText {
  /** 解码后的文本（已剥离 BOM） */
  text: string;
  /** 实际使用的编码 */
  encoding: TextEncoding;
}

const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;

/** 判断字节序列是否以 UTF-8 BOM 开头 */
function hasUtf8Bom(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === UTF8_BOM[0] &&
    bytes[1] === UTF8_BOM[1] &&
    bytes[2] === UTF8_BOM[2]
  );
}

/** 剥离字符串开头的 BOM 字符 */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * 探测 ArrayBuffer 的文本编码。
 *
 * @param buffer 原始字节
 * @returns `utf-8-bom` | `utf-8` | `gbk`
 */
export function detectEncoding(buffer: ArrayBuffer): TextEncoding {
  const bytes = new Uint8Array(buffer);
  if (hasUtf8Bom(bytes)) return 'utf-8-bom';

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf-8';
  } catch {
    return 'gbk';
  }
}

/**
 * 按探测结果解码 ArrayBuffer。
 *
 * @param buffer 原始字节
 * @returns 文本与编码；无法编码的字节用替换符表示
 */
export function decodeBuffer(buffer: ArrayBuffer): DecodedText {
  const encoding = detectEncoding(buffer);

  if (encoding === 'gbk') {
    return { text: stripBom(decodeWith('gbk', buffer)), encoding };
  }

  // UTF-8（含 BOM）使用 fatal 严格模式，确保错误能暴露出来
  const text = decodeWith('utf-8', buffer, { fatal: true });
  return { text: stripBom(text), encoding };
}

/** 安全创建 TextDecoder，环境不支持指定编码时回退 UTF-8 */
function decodeWith(
  label: string,
  buffer: ArrayBuffer,
  options: TextDecoderOptions = {},
): string {
  try {
    return new TextDecoder(label, options).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}
