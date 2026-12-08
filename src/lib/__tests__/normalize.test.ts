import { describe, expect, it } from 'vitest';
import {
  displayMerchantName,
  hasSubscriptionKeyword,
  normalizeMerchant,
  shouldExcludeMerchant,
} from '../analysis/normalize';

describe('商户名归一化', () => {
  it('剥离支付宝前缀', () => {
    expect(normalizeMerchant('支付宝-爱奇艺')).toBe('爱奇艺');
    expect(normalizeMerchant('支付宝-腾讯视频')).toBe('腾讯视频');
  });

  it('剥离财付通与微信支付前缀', () => {
    expect(normalizeMerchant('财付通-腾讯视频VIP会员')).toBe('腾讯视频');
    expect(normalizeMerchant('微信支付-网易云音乐')).toBe('网易云音乐');
  });

  it('剥离（特约）前缀', () => {
    expect(normalizeMerchant('（特约）滴滴出行')).toBe('滴滴出行');
    expect(normalizeMerchant('(特约)美团')).toBe('美团');
  });

  it('剥离括号内订单号', () => {
    expect(normalizeMerchant('支付宝-爱奇艺（12345678）')).toBe('爱奇艺');
    expect(normalizeMerchant('腾讯视频(订单2024010112345678)')).toBe('腾讯视频');
  });

  it('剥离长数字流水号后缀', () => {
    expect(normalizeMerchant('某某科技123456789012')).toBe('某某科技');
    expect(normalizeMerchant('网易云音乐-202401011234567890')).toBe('网易云音乐');
  });

  it('转小写并去除空格', () => {
    expect(normalizeMerchant('  NETFLIX  ')).toBe('Netflix');
    expect(normalizeMerchant('Apple Music')).toBe('Apple Music');
  });

  it('别名映射：视频与音乐订阅', () => {
    expect(normalizeMerchant('爱奇艺')).toBe('爱奇艺');
    expect(normalizeMerchant('IQIYI')).toBe('爱奇艺');
    expect(normalizeMerchant('芒果TV')).toBe('芒果TV');
    expect(normalizeMerchant('QQ音乐')).toBe('QQ音乐');
    expect(normalizeMerchant('Spotify AB')).toBe('Spotify');
  });

  it('别名映射：工具与网盘订阅', () => {
    expect(normalizeMerchant('百度网盘超级会员')).toBe('百度网盘');
    expect(normalizeMerchant('WPS会员')).toBe('WPS');
    expect(normalizeMerchant('Microsoft 365')).toBe('Office 365');
    expect(normalizeMerchant('iCloud')).toBe('iCloud');
    expect(normalizeMerchant('APPLE.COM/BILL', 'ITUNES.COM')).toBe('Apple');
  });

  it('别名映射：AI 与效率订阅', () => {
    expect(normalizeMerchant('CHATGPT SUBSCRIPTION', 'OPENAI')).toBe('ChatGPT');
    expect(normalizeMerchant('Claude Pro', 'ANTHROPIC')).toBe('Claude');
    expect(normalizeMerchant('GITHUB COPILOT')).toBe('GitHub Copilot');
    expect(normalizeMerchant('Notion Labs')).toBe('Notion');
    expect(normalizeMerchant('滴答清单')).toBe('滴答清单');
  });

  it('别名映射：生活与会员订阅', () => {
    expect(normalizeMerchant('京东PLUS会员')).toBe('京东PLUS');
    expect(normalizeMerchant('淘宝88VIP')).toBe('淘宝88VIP');
    expect(normalizeMerchant('饿了么超级会员')).toBe('饿了么会员');
    expect(normalizeMerchant('Keep会员')).toBe('Keep');
  });

  it('商品说明辅助识别别名', () => {
    expect(normalizeMerchant('某某科技', '腾讯视频VIP连续包月')).toBe('腾讯视频');
  });

  it('空输入返回空串', () => {
    expect(normalizeMerchant('')).toBe('');
    expect(normalizeMerchant('   ')).toBe('');
  });

  it('展示名保留可读形式', () => {
    expect(displayMerchantName('支付宝-某某便利店')).toBe('某某便利店');
    expect(displayMerchantName('支付宝-爱奇艺')).toBe('爱奇艺');
  });

  it('识别订阅关键词', () => {
    expect(hasSubscriptionKeyword('爱奇艺', '黄金VIP会员连续包月')).toBe(true);
    expect(hasSubscriptionKeyword('某某店', '自动续费')).toBe(true);
    expect(hasSubscriptionKeyword('某某店', '午餐')).toBe(false);
  });

  it('排除高频非订阅消费', () => {
    expect(shouldExcludeMerchant('美团外卖')).toBe(true);
    expect(shouldExcludeMerchant('滴滴出行', '快车')).toBe(true);
    expect(shouldExcludeMerchant('全家便利店')).toBe(true);
    expect(shouldExcludeMerchant('中石化加油站')).toBe(true);
  });

  it('餐饮关键词排除但不误伤会员', () => {
    expect(shouldExcludeMerchant('星巴克咖啡')).toBe(true);
    expect(shouldExcludeMerchant('饿了么', '超级会员')).toBe(false);
  });
});
