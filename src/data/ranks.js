// S16.21：官方竞技段位徽章（valorant-api competitivetiers 最新 Episode5 数据表）
// tier 0=未定级，3..27=黑铁一..源能战魂（API 中 1/2 为空缺号）；图标由 tools/fetch-ui-icons.py 下载。
export const RANKS = [
  { tier: 0,  name: '未定级',   group: '未定级',   color: '#8b98a2' },
  { tier: 3,  name: '黑铁一',   group: '黑铁',     color: '#7b8086' },
  { tier: 4,  name: '黑铁二',   group: '黑铁',     color: '#7b8086' },
  { tier: 5,  name: '黑铁三',   group: '黑铁',     color: '#7b8086' },
  { tier: 6,  name: '青铜一',   group: '青铜',     color: '#b07a52' },
  { tier: 7,  name: '青铜二',   group: '青铜',     color: '#b07a52' },
  { tier: 8,  name: '青铜三',   group: '青铜',     color: '#b07a52' },
  { tier: 9,  name: '白银一',   group: '白银',     color: '#b6c4cd' },
  { tier: 10, name: '白银二',   group: '白银',     color: '#b6c4cd' },
  { tier: 11, name: '白银三',   group: '白银',     color: '#b6c4cd' },
  { tier: 12, name: '黄金一',   group: '黄金',     color: '#e8bd52' },
  { tier: 13, name: '黄金二',   group: '黄金',     color: '#e8bd52' },
  { tier: 14, name: '黄金三',   group: '黄金',     color: '#e8bd52' },
  { tier: 15, name: '铂金一',   group: '铂金',     color: '#4fd3c4' },
  { tier: 16, name: '铂金二',   group: '铂金',     color: '#4fd3c4' },
  { tier: 17, name: '铂金三',   group: '铂金',     color: '#4fd3c4' },
  { tier: 18, name: '钻石一',   group: '钻石',     color: '#b58cff' },
  { tier: 19, name: '钻石二',   group: '钻石',     color: '#b58cff' },
  { tier: 20, name: '钻石三',   group: '钻石',     color: '#b58cff' },
  { tier: 21, name: '超凡一',   group: '超凡',     color: '#3bd18a' },
  { tier: 22, name: '超凡二',   group: '超凡',     color: '#3bd18a' },
  { tier: 23, name: '超凡三',   group: '超凡',     color: '#3bd18a' },
  { tier: 24, name: '神话一',   group: '神话',     color: '#e8576f' },
  { tier: 25, name: '神话二',   group: '神话',     color: '#e8576f' },
  { tier: 26, name: '神话三',   group: '神话',     color: '#e8576f' },
  { tier: 27, name: '源能战魂', group: '源能战魂', color: '#f4df9a' },
];

export const RANK_ORDER = RANKS.map(r => r.tier);
export const RANK_BY_TIER = Object.fromEntries(RANKS.map(r => [r.tier, r]));

export function rankMeta(tier) {
  return RANK_BY_TIER[tier] || RANK_BY_TIER[0];
}
export function rankIconPath(tier, size = 'large') {
  const t = RANK_BY_TIER[tier] ? tier : 0;
  return `assets/ranks/rank_${t}_${size === 'small' ? 'small' : 'large'}.png`;
}
