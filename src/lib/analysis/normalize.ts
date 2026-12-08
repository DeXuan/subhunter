/**
 * 商户名归一化
 *
 * 处理顺序：剥离前缀 → 剥离订单号/流水号 → 剥离括号内编号 → 转小写去空格 → 别名表映射。
 * 目标：把同一订阅的不同账单写法收敛为同一个 key，避免重复识别。
 */

/** 别名表条目 */
interface MerchantAlias {
  /** 规范化后的商户名（也是分组 key） */
  name: string;
  /** 匹配模式（先匹配商户名，再匹配商品说明） */
  pattern: RegExp;
}

/** 已知订阅服务别名表（顺序敏感：具体项必须排在其前缀项之前） */
const ALIASES: readonly MerchantAlias[] = [
  { name: 'GitHub Copilot', pattern: /github\s*copilot|copilot/i },
  { name: 'ChatGPT', pattern: /chatgpt|openai/i },
  { name: 'Claude', pattern: /claude|anthropic/i },
  { name: 'Office 365', pattern: /office\s*365|microsoft\s*365|微软365/i },
  { name: 'iCloud', pattern: /icloud|苹果云/i },
  { name: 'Apple Music', pattern: /apple\s*music/i },
  { name: 'Apple TV+', pattern: /apple\s*tv/i },
  { name: 'Apple', pattern: /\bapple\b|itunes/i },
  { name: 'Google One', pattern: /google\s*one|谷歌one/i },
  { name: 'Google Play', pattern: /google\s*play/i },
  { name: 'Netflix', pattern: /netflix|奈飞/i },
  { name: 'Spotify', pattern: /spotify/i },
  { name: 'YouTube', pattern: /youtube/i },
  { name: 'Disney+', pattern: /disney/i },
  { name: 'Amazon', pattern: /amazon|亚马逊/i },
  { name: '爱奇艺', pattern: /爱奇艺|iqiyi/i },
  { name: '腾讯视频', pattern: /腾讯视频|tencent\s*video/i },
  { name: '优酷', pattern: /优酷|youku/i },
  { name: '芒果TV', pattern: /芒果\s*tv|芒果tv/i },
  { name: '哔哩哔哩', pattern: /哔哩哔哩|bilibili|b站/i },
  { name: '网易云音乐', pattern: /网易云音乐|网易云|net ease music|netease/i },
  { name: 'QQ音乐', pattern: /qq\s*音乐|qqmusic/i },
  { name: '酷狗音乐', pattern: /酷狗|kugou/i },
  { name: '喜马拉雅', pattern: /喜马拉雅|ximalaya/i },
  { name: '百度网盘', pattern: /百度网盘|百度云|baiduyun/i },
  { name: '迅雷', pattern: /迅雷|xunlei/i },
  { name: 'WPS', pattern: /wps|金山办公/i },
  { name: 'Notion', pattern: /notion/i },
  { name: '印象笔记', pattern: /印象笔记|evernote/i },
  { name: '滴答清单', pattern: /滴答清单|ticktick/i },
  { name: 'Keep', pattern: /\bkeep\b/i },
  { name: '薄荷健康', pattern: /薄荷健康|boohee/i },
  { name: '饿了么会员', pattern: /饿了么(超级)?会员/i },
  { name: '美团会员', pattern: /美团(外卖)?会员/i },
  { name: '京东PLUS', pattern: /京东\s*plus|京东会员/i },
  { name: '淘宝88VIP', pattern: /88\s*vip|淘宝88vip/i },
  { name: '携程', pattern: /携程|ctrip|trip\.com/i },
  { name: '飞猪', pattern: /飞猪|fliggy/i },
  { name: '知乎盐选', pattern: /知乎盐选|知乎会员/i },
  { name: '微博', pattern: /微博|weibo/i },
  { name: '樊登读书', pattern: /樊登/i },
];

/** 明确排除的高频非订阅关键词（商户名或商品名命中即排除） */
const EXCLUDE_KEYWORDS: readonly string[] = [
  '外卖', '打车', '超市', '便利店', '加油', '停车', '地铁', '公交',
  '电影票', '医院', '药房', '餐饮', '咖啡', '奶茶', '快餐',
];

/** 非订阅品牌：不含「会员/订阅」等字样时按一次性消费排除 */
const NON_SUBSCRIPTION_BRANDS: readonly string[] = [
  '饿了么', '滴滴', '高德打车', '美团外卖', '朴朴', '叮咚买菜', '每日优鲜',
];

/** 订阅关键词（用于关键词分） */
const SUBSCRIPTION_KEYWORDS: readonly string[] = [
  '会员', '订阅', '自动续费', '包月', '包年', '年费', '月费', '续费',
];

const PREFIX_PATTERN = /^(?:支付宝|财付通|微信支付|美团|银联|网联|快捷支付)\s*[-—–_·]\s*/;
const SPECIAL_PREFIX_PATTERN = /^[（(]特约[）)]\s*/;

/** 剥离商户名前缀 */
function stripPrefix(text: string): string {
  let result = text;
  for (let i = 0; i < 3; i += 1) {
    const next = result.replace(PREFIX_PATTERN, '').replace(SPECIAL_PREFIX_PATTERN, '').trim();
    if (next === result) break;
    result = next;
  }
  return result;
}

/** 剥离订单号/流水号与括号内编号 */
function stripNumbers(text: string): string {
  return text
    .replace(/[（(][^（）()]*\d{4,}[^（）()]*[）)]/g, '')
    .replace(/[\s\-_|:：·#]*\d{8,}[\s\-_|:：·#]*/g, ' ')
    .replace(/(?:订单号?|流水号?|单号)\s*$/g, '')
    .trim();
}

/** 归一化到用于匹配的紧凑文本 */
function compact(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·|:：,，.。]/g, '');
}

/** 查找别名：商户名优先，商品说明作为补充证据 */
function matchAlias(merchant: string, description: string): MerchantAlias | null {
  for (const alias of ALIASES) {
    if (alias.pattern.test(merchant)) return alias;
  }
  for (const alias of ALIASES) {
    if (alias.pattern.test(description)) return alias;
  }
  return null;
}

/**
 * 归一化商户名。
 *
 * @param raw 原始商户名
 * @param description 商品说明（可选，用于辅助识别别名）
 * @returns 规范化后的商户名；空输入返回空字符串
 *
 * @example
 * normalizeMerchant('支付宝-爱奇艺（12345678）') // '爱奇艺'
 * normalizeMerchant('财付通-腾讯视频VIP会员') // '腾讯视频'
 */
export function normalizeMerchant(raw: string, description = ''): string {
  if (typeof raw !== 'string') return '';
  let text = stripPrefix(raw.normalize('NFKC').trim());
  text = stripNumbers(text);
  const merchant = compact(text);
  const desc = compact(description);
  if (!merchant && !desc) return '';

  const alias = matchAlias(text, description);
  if (alias) return alias.name;
  return merchant;
}

/** 判断商户/商品文本是否命中订阅关键词 */
export function hasSubscriptionKeyword(merchant: string, description = ''): boolean {
  const text = `${merchant} ${description}`.toLowerCase();
  return SUBSCRIPTION_KEYWORDS.some((keyword) => text.includes(keyword));
}

/**
 * 判断是否应排除为「非订阅」商户。
 *
 * @param merchant 商户名（原始或归一化均可）
 * @param description 商品说明
 */
export function shouldExcludeMerchant(merchant: string, description = ''): boolean {
  const text = `${merchant} ${description}`.toLowerCase();
  if (EXCLUDE_KEYWORDS.some((keyword) => text.includes(keyword))) return true;

  const isBrand = NON_SUBSCRIPTION_BRANDS.some((brand) => text.includes(brand));
  return isBrand && !hasSubscriptionKeyword(merchant, description);
}

/** 生成展示用名称（别名优先，否则保留原文并清理噪声） */
export function displayMerchantName(raw: string, description = ''): string {
  const alias = matchAlias(raw, description);
  if (alias) return alias.name;
  const cleaned = stripNumbers(stripPrefix(raw.normalize('NFKC').trim()));
  return cleaned || raw.trim() || '未知商户';
}

export { ALIASES as MERCHANT_ALIASES, EXCLUDE_KEYWORDS as DEFAULT_EXCLUDE_KEYWORDS };
