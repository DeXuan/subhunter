/**
 * 文本文件下载（浏览器端）
 *
 * 使用 Blob + 临时 <a> 触发下载；CSV 统一带 UTF-8 BOM，
 * 避免 Excel 打开中文内容时出现乱码。
 */

/** 触发一次文本文件下载 */
function downloadText(filename: string, text: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 下载 CSV 文件（自动补 UTF-8 BOM）。
 *
 * @param filename 文件名
 * @param csv 纯 CSV 文本（不含 BOM）
 */
export function downloadCsv(filename: string, csv: string): void {
  downloadText(filename, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}