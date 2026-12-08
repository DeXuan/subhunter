/**
 * 通用 CSV 解析器（RFC 4180）
 *
 * 支持：引号字段、引号内逗号/换行、双引号转义（""）、CRLF/LF、末尾空行。
 * 零依赖、纯函数。
 */

/** CSV 解析选项 */
export interface CsvParseOptions {
  /** 分隔符，默认逗号 */
  delimiter?: string;
}

/**
 * 解析 CSV 文本为二维字符串数组。
 *
 * @param text CSV 全文
 * @param options 解析选项
 * @returns 行 × 列；空行会被保留为 `['']`
 *
 * @example
 * parseCsv('a,b\n"1,2","x""y"') // [['a','b'], ['1,2','x"y']]
 */
export function parseCsv(text: string, options: CsvParseOptions = {}): string[][] {
  const delimiter = options.delimiter ?? ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = (): void => {
    row.push(field);
    field = '';
  };
  const pushRow = (): void => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.trim() === '') {
      inQuotes = true;
      field = '';
    } else if (char === delimiter) {
      pushField();
    } else if (char === '\r') {
      if (text[i + 1] === '\n') i += 1;
      pushRow();
    } else if (char === '\n') {
      pushRow();
    } else {
      field += char;
    }
  }

  // 最后一行没有换行符时补入
  if (field !== '' || row.length > 0) pushRow();
  // 去掉文件末尾空行产生的空记录
  while (rows.length > 0) {
    const last = rows[rows.length - 1];
    if (last.length === 1 && last[0].trim() === '') rows.pop();
    else break;
  }
  return rows;
}

/** 判断一行是否为空行 */
export function isBlankRow(row: readonly string[]): boolean {
  return row.every((cell) => cell.trim() === '');
}

/** 判断一行是否为 `----------` 分隔线或统计行 */
export function isSeparatorOrSummaryRow(row: readonly string[]): boolean {
  const first = (row[0] ?? '').trim();
  if (!first) return true;
  if (/^[-—=*]{3,}/.test(first)) return true;
  if (/^(共|合计|总计|已收入|已支出|收入|支出|中性交易)/.test(first)) return true;
  return false;
}

/** 规范化表头：去空格、全角括号转半角、小写 */
export function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .toLowerCase();
}

/**
 * 在 CSV 行中定位表头行。
 *
 * @param rows 已解析的行
 * @param required 表头必须包含的列名（宽松包含匹配）
 * @param maxScan 最多扫描的行数，默认 60
 * @returns 表头行下标；未找到返回 -1
 */
export function findHeaderRow(
  rows: readonly string[][],
  required: readonly string[],
  maxScan = 60,
): number {
  const targets = required.map(normalizeHeader);
  const limit = Math.min(rows.length, maxScan);
  for (let i = 0; i < limit; i += 1) {
    const cells = rows[i].map(normalizeHeader);
    const matched = targets.every((target) => cells.some((cell) => cell.includes(target)));
    if (matched) return i;
  }
  return -1;
}

/**
 * 在表头中查找列下标。
 *
 * 先做精确匹配，再做包含匹配，避免「金额」误命中「金额(元)」之外的列。
 *
 * @param header 表头单元格
 * @param names 候选列名（按优先级）
 * @returns 列下标；未找到返回 -1
 */
export function resolveColumn(header: readonly string[], names: readonly string[]): number {
  const normalized = header.map(normalizeHeader);

  for (const name of names) {
    const target = normalizeHeader(name);
    const exact = normalized.indexOf(target);
    if (exact >= 0) return exact;
  }
  for (const name of names) {
    const target = normalizeHeader(name);
    const partial = normalized.findIndex((cell) => cell.includes(target));
    if (partial >= 0) return partial;
  }
  return -1;
}

/** 按列下标安全取值并 trim */
export function cellAt(row: readonly string[], index: number): string {
  if (index < 0 || index >= row.length) return '';
  return (row[index] ?? '').trim();
}
