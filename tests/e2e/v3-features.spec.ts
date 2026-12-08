import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { alipayCsv } from './fixtures/alipay';

/** 补零 */
function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 生成 YYYY-MM-DD HH:mm:ss */
function formatDateTime(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} 10:00:00`;
}

/** 最近 6 个月、每月 15 日的爱奇艺月付记录（相对今天生成，保证周期可识别） */
function monthlyRows(): string[][] {
  const today = new Date();
  const rows: string[][] = [];
  for (let offset = 6; offset >= 1; offset -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth() - offset, 15);
    rows.push([
      formatDateTime(date),
      '充值缴费',
      '爱奇艺',
      '黄金VIP会员月卡',
      '支出',
      '25.00',
      '余额宝',
      '交易成功',
      `ORDER${offset}`,
    ]);
  }
  return rows;
}

/** 导入 CSV 并保存到台账 */
async function importLedger(page: Page): Promise<void> {
  await page.getByRole('link', { name: '导入账单', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '导入账单' })).toBeVisible();

  const csv = alipayCsv(monthlyRows());
  await page.locator('input[type="file"]').setInputFiles({
    name: 'alipay.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf-8'),
  });

  await expect(page.getByText('爱奇艺').first()).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: '保存到台账' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '订阅台账' })).toBeVisible({
    timeout: 15000,
  });
}

/** 打开爱奇艺的编辑弹窗 */
async function openEditDialog(page: Page) {
  const row = page.getByRole('row').filter({ hasText: '爱奇艺' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: '编辑', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return { row, dialog };
}

test.describe('SubHunter v3 功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      localStorage.clear();
      const dbs = await indexedDB.databases();
      await Promise.all(
        dbs.map(
          (db) =>
            new Promise<void>((resolve) => {
              if (!db.name) return resolve();
              const request = indexedDB.deleteDatabase(db.name);
              request.onsuccess = request.onerror = request.onblocked = () => resolve();
            }),
        ),
      );
    });
    await page.reload();
  });

  test('编辑订阅：修改金额与分类，刷新后仍保留', async ({ page }) => {
    await importLedger(page);

    const { row, dialog } = await openEditDialog(page);
    await dialog.getByLabel('金额（元）').fill('30');
    await dialog.getByLabel('分类').selectOption('影音娱乐');
    await dialog.getByLabel(/备注/).fill('E2E 编辑测试');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('已保存', { exact: true })).toBeVisible();
    await expect(row).toContainText('¥30.00');

    // 刷新后数据仍在
    await page.reload();
    const reloadedRow = page.getByRole('row').filter({ hasText: '爱奇艺' });
    await expect(reloadedRow).toContainText('¥30.00');

    await reloadedRow.getByRole('button', { name: '编辑', exact: true }).click();
    const reopened = page.getByRole('dialog');
    await expect(reopened.getByLabel('金额（元）')).toHaveValue('30');
    await expect(reopened.getByLabel('分类')).toHaveValue('影音娱乐');
    await expect(reopened.getByLabel(/备注/)).toHaveValue('E2E 编辑测试');
    await reopened.getByRole('button', { name: '取消', exact: true }).click();
  });

  test('总览页展示 KPI 卡与分类占比', async ({ page }) => {
    await importLedger(page);
    await page.getByRole('link', { name: '总览', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1, name: '总览' })).toBeVisible();
    for (const label of ['月度支出', '年度支出', '活跃订阅', '未来 7 天待扣']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }

    await expect(page.getByRole('heading', { name: '分类占比' })).toBeVisible();
    await expect(page.getByText('其他', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '最贵的 5 个订阅' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '未来 30 天扣款' })).toBeVisible();

    await expect(page.getByText('¥25.00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('¥300.00', { exact: true }).first()).toBeVisible();
  });

  test('设置分类预算后，总览显示预算进度与超支', async ({ page }) => {
    await importLedger(page);

    // 先把爱奇艺归入「影音娱乐」
    const { dialog } = await openEditDialog(page);
    await dialog.getByLabel('分类').selectOption('影音娱乐');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await expect(dialog).toBeHidden();

    // 设置月度预算
    await page.getByRole('link', { name: '设置', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: '设置' })).toBeVisible();
    const budgetInput = page.getByLabel('影音娱乐月度预算');
    await budgetInput.fill('10');
    await budgetInput.blur();
    await expect(page.getByText('已保存「影音娱乐」预算', { exact: true })).toBeVisible();

    // 总览显示预算进度与超支徽标
    await page.getByRole('link', { name: '总览', exact: true }).click();
    await expect(page.getByText('预算 ¥10.00', { exact: true })).toBeVisible();
    await expect(page.getByText(/已用 250%/)).toBeVisible();
    await expect(page.getByText('超支', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: /影音娱乐预算进度/ })).toBeVisible();
  });

  test('台账导出 CSV：包含表头与分类列', async ({ page }) => {
    await importLedger(page);
    const { dialog } = await openEditDialog(page);
    await dialog.getByLabel('分类').selectOption('影音娱乐');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await expect(dialog).toBeHidden();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '导出 CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const filePath = await download.path();
    expect(filePath).not.toBeNull();
    const content = readFileSync(filePath as string, 'utf8');
    expect(content).toContain('名称,商户,金额,周期');
    expect(content).toContain('影音娱乐');
  });
});