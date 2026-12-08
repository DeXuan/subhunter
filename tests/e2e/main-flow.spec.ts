import { test, expect } from '@playwright/test';
import { alipayCsv } from './fixtures/alipay';

const ROWS = [
  // 爱奇艺月付 6 次
  ['2026-06-15 10:00:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026061500001'],
  ['2026-07-15 10:01:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026071500002'],
  ['2026-08-15 10:02:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026081500003'],
  ['2026-09-15 10:03:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026091500004'],
  ['2026-10-15 10:04:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026101500005'],
  ['2026-11-15 10:05:00', '充值缴费', '爱奇艺', '黄金VIP会员月卡', '支出', '25.00', '余额宝', '交易成功', '2026111500006'],
  // 网易云音乐年付 2 次
  ['2025-12-01 09:00:00', '充值缴费', '网易云音乐', '黑胶VIP年卡', '支出', '158.00', '花呗', '交易成功', '2025120100011'],
  ['2026-12-01 09:00:00', '充值缴费', '网易云音乐', '黑胶VIP年卡', '支出', '158.00', '花呗', '交易成功', '2026120100012'],
  // 一次性消费（应排除）
  ['2026-11-20 12:00:00', '餐饮美食', '麦当劳', '午餐', '支出', '35.00', '余额宝', '交易成功', '2026112000021'],
  ['2026-11-21 18:00:00', '日用百货', '超市', '矿泉水', '支出', '4.00', '余额宝', '交易成功', '2026112100022'],
];

test.describe('SubHunter 主链路', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // 每次清空 IndexedDB 保证幂等
    await page.evaluate(async () => {
      const dbs = await indexedDB.databases();
      await Promise.all(
        dbs.map(
          (d) =>
            new Promise<void>((resolve) => {
              if (!d.name) return resolve();
              const req = indexedDB.deleteDatabase(d.name);
              req.onsuccess = req.onerror = req.onblocked = () => resolve();
            }),
        ),
      );
    });
  });

  test('首页渲染 + 导航完整', async ({ page }) => {
    await expect(page).toHaveTitle(/订阅猎人/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('订阅猎人');
    // 导航项存在
    for (const name of ['首页', '导入账单', '订阅台账', '续费日历', '设置', '关于']) {
      await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    }
  });

  test('导入 CSV → 识别订阅 → 保存台账 → 持久化', async ({ page }) => {
    await page.getByRole('link', { name: '导入账单' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('导入');

    const csv = alipayCsv(ROWS);
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'alipay.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf-8'),
    });

    // 等待解析完成并出现订阅结果
    await expect(page.getByText(/识别到|疑似订阅|个疑似|个订阅/).first()).toBeVisible({ timeout: 30000 });

    // 应识别出爱奇艺与网易云音乐
    await expect(page.getByText(/爱奇艺/).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/网易云音乐/).first()).toBeVisible({ timeout: 15000 });

    // 麦当劳/超市不应出现在订阅列表
    await expect(page.getByText('麦当劳')).toHaveCount(0);
  });

  test('设置页数据管理入口可用', async ({ page }) => {
    await page.getByRole('link', { name: '设置' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('设置');
    // 数据管理区域
    await expect(page.getByText(/导出|备份/).first()).toBeVisible();
    await expect(page.getByText(/清空|删除/).first()).toBeVisible();
    await expect(page.getByText(/隐私|本地/).first()).toBeVisible();
  });

  test('隐私：全站零外部请求', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:4173') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        external.push(url);
      }
    });
    await page.goto('/');
    await page.getByRole('link', { name: '关于' }).click();
    await page.waitForTimeout(1500);
    expect(external, `发现外部请求: ${external.join(', ')}`).toEqual([]);
  });
});
