import { describe, expect, it } from 'vitest';
import { findHeaderRow, parseCsv, resolveColumn } from '../csv/parse';

describe('通用 CSV 解析', () => {
  it('解析基础表格', () => {
    expect(parseCsv('a,b,c\n1,2,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('引号内的逗号不拆分字段', () => {
    const rows = parseCsv('name,remark\n"支付宝-爱奇艺,会员",x');
    expect(rows[1]).toEqual(['支付宝-爱奇艺,会员', 'x']);
  });

  it('引号内的换行保留在字段中', () => {
    const rows = parseCsv('a,b\n"第一行\n第二行",x');
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe('第一行\n第二行');
  });

  it('双引号转义（"" → "）', () => {
    const rows = parseCsv('a,b\n"他说""你好""",x');
    expect(rows[1][0]).toBe('他说"你好"');
  });

  it('支持 CRLF 与末尾无换行', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('忽略文件末尾空行', () => {
    expect(parseCsv('a,b\n1,2\n\n\n')).toHaveLength(2);
  });

  it('空字符串返回空数组', () => {
    expect(parseCsv('')).toEqual([]);
  });

  it('自动定位含「交易时间」「金额」的表头行', () => {
    const rows = parseCsv(
      '支付宝交易记录明细查询\n说明行\n交易时间,交易对方,金额\n2024-01-01,x,25.00',
    );
    const index = findHeaderRow(rows, ['交易时间', '金额']);
    expect(index).toBe(2);
    expect(resolveColumn(rows[index], ['金额'])).toBe(2);
  });

  it('定位不到表头返回 -1', () => {
    const rows = parseCsv('foo,bar\n1,2');
    expect(findHeaderRow(rows, ['交易时间', '金额'])).toBe(-1);
  });

  it('表头匹配兼容全角括号与空格', () => {
    const rows = parseCsv('交易时间, 金额（元） ,交易对方\n2024-01-01,25,爱奇艺');
    const index = findHeaderRow(rows, ['交易时间', '金额']);
    expect(index).toBe(0);
    expect(resolveColumn(rows[index], ['金额(元)'])).toBe(1);
  });
});
