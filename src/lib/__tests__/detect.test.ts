import { describe, expect, it } from 'vitest';
import { detectEncoding, decodeBuffer } from '../csv/detect';

/** 构造 UTF-8 字节 */
function utf8(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** 构造带 BOM 的 UTF-8 字节 */
function utf8WithBom(text: string): ArrayBuffer {
  const body = new TextEncoder().encode(text);
  const bytes = new Uint8Array(body.length + 3);
  bytes.set([0xef, 0xbb, 0xbf]);
  bytes.set(body, 3);
  return bytes.buffer;
}

/** 构造测试用 GBK 字节（GBK: 支付宝交易记录） */
const GBK_BYTES = new Uint8Array([
  0xd6, 0xa7, 0xb8, 0xb6, 0xb1, 0xa6, 0xbd, 0xbb, 0xd2, 0xd7, 0xbc, 0xc7, 0xc2, 0xbc,
]);

/** 取字节数组底层 ArrayBuffer（避免 SharedArrayBuffer 类型问题） */
function toBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

describe('编码探测', () => {
  it('识别 UTF-8 BOM', () => {
    const buffer = utf8WithBom('交易时间,金额\n2024-01-01,25.00');
    expect(detectEncoding(buffer)).toBe('utf-8-bom');
    const decoded = decodeBuffer(buffer);
    expect(decoded.encoding).toBe('utf-8-bom');
    expect(decoded.text.startsWith('交易时间')).toBe(true);
    // BOM 必须被剥离
    expect(decoded.text.charCodeAt(0)).not.toBe(0xfeff);
  });

  it('识别纯 UTF-8', () => {
    const buffer = utf8('微信支付账单明细\n交易时间,金额(元)');
    expect(detectEncoding(buffer)).toBe('utf-8');
    expect(decodeBuffer(buffer).text).toContain('微信支付账单明细');
  });

  it('识别 GBK 并正确解码中文', () => {
    const buffer = toBuffer(GBK_BYTES);
    expect(detectEncoding(buffer)).toBe('gbk');
    const decoded = decodeBuffer(buffer);
    expect(decoded.encoding).toBe('gbk');
    expect(decoded.text).toBe('支付宝交易记录');
  });

  it('纯 ASCII 按 UTF-8 处理', () => {
    expect(detectEncoding(utf8('date,amount\n2024-01-01,25'))).toBe('utf-8');
  });
});
