import { test, expect } from '@playwright/test';

/** 构造支付宝格式 CSV（含说明行 + 表头 + 6 期爱奇艺月付） */
function alipayCsv(): string {
  const header = '交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,订单号';
  const preamble = [
    '支付宝交易记录明细查询',
    '账号:[test@example.com]',
    '起始日期:[2026-01-01 00:00:00]    终止日期:[2026-12-31 23:59:59]',
    '---------------------------------交易记录明细列表------------------------------------',
  ];
  const rows = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map(
    (month, index) => `${month}-15 10:0${index}:00,充值缴费,爱奇艺,黄金VIP会员月卡,支出,25.00,余额宝,交易成功,2026${month.slice(5)}150000${index}`,
  );
  return [...preamble, header, ...rows, '', '------------------------------------------------------------------------------------'].join('\n');
}

test.describe('SubHunter 校准工作台', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('导入账单 → 人工标注 → 回测指标出现', async ({ page }) => {
    await page.goto('/web/subhunter/calibration');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('校准工作台');

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'alipay-calibration.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(alipayCsv(), 'utf-8'),
    });

    // 待标注清单出现爱奇艺
    await expect(page.getByText('爱奇艺').first()).toBeVisible({ timeout: 30000 });

    // 标记为「确实是订阅」
    const markGroup = page.getByRole('group', { name: '标注 爱奇艺' });
    await markGroup.getByRole('button', { name: '确实是订阅' }).click();

    // 标注进度更新
    await expect(page.getByRole('group', { name: '标注进度' })).toContainText('已标注');
    await expect(page.getByText('1 /')).toBeVisible();

    // 回测指标出现
    await expect(page.getByText('Precision', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Recall', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('F1', { exact: true }).first()).toBeVisible();
    await expect(page.locator('[aria-label="混淆矩阵"]')).toBeVisible();
  });
});
