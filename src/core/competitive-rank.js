// S16.21：竞技模式真实段位结算 —— 前 5 场定级赛，之后按胜负/击杀表现增减 RR，跨 100 晋级或降级。
import { RANKS, RANK_ORDER, rankMeta, rankIconPath } from '../data/ranks.js?v=3fe76d5a';

export const PLACEMENT_MATCHES = 5;
// 定级赛 0~5 胜对应初始段位：黑铁三 / 青铜三 / 白银二 / 黄金一 / 铂金一 / 钻石一
const PLACEMENT_TIERS = [5, 8, 10, 12, 15, 18];

export function defaultCompetitive() {
  return { matches: 0, wins: 0, tier: 0, rr: 0 };
}

export function ensureCompetitive(career) {
  if (!career) return defaultCompetitive();
  if (!career.competitive || typeof career.competitive !== 'object') career.competitive = defaultCompetitive();
  const c = career.competitive;
  if (!Number.isFinite(c.matches)) c.matches = 0;
  if (!Number.isFinite(c.wins)) c.wins = 0;
  if (!Number.isFinite(c.tier)) c.tier = 0;
  if (!Number.isFinite(c.rr)) c.rr = 0;
  if (c.tier !== 0 && !RANK_ORDER.includes(c.tier)) c.tier = 0;
  return c;
}

/** 把一场竞技模式结算写入生涯。返回本场 RR 变化与晋级/降级信息。 */
export function applyCompetitiveResult(career, { won = false, kills = 0, deaths = 0, headshots = 0 } = {}) {
  const c = ensureCompetitive(career);
  const beforeTier = c.tier;
  c.matches += 1;
  if (won) c.wins += 1;

  // 前 5 场：定级赛，期间不显示 RR
  if (c.matches < PLACEMENT_MATCHES) {
    c.tier = 0; c.rr = 0;
    return { placement: true, placementLeft: PLACEMENT_MATCHES - c.matches, delta: 0, beforeTier, tier: 0, rr: 0, promoted: false, demoted: false };
  }
  if (c.matches === PLACEMENT_MATCHES) {
    const idx = Math.max(0, Math.min(PLACEMENT_TIERS.length - 1, c.wins));
    c.tier = PLACEMENT_TIERS[idx]; c.rr = 25;
    return { placement: true, placed: true, placementLeft: 0, delta: 25, beforeTier, tier: c.tier, rr: c.rr, promoted: false, demoted: false };
  }

  // 已定级：胜场 +22 基础，按击杀/爆头小幅加成；败场 -18 基础，按击杀略减扣分
  let delta = won
    ? 22 + Math.min(10, Math.floor(Math.max(0, kills) / 3)) + Math.min(4, Math.floor(Math.max(0, headshots) / 4))
    : -18 + Math.min(6, Math.floor(Math.max(0, kills) / 5));
  // 阵亡过多（送人头）略微多扣，但不至于一场直接崩盘
  if (!won && deaths >= 18) delta -= 3;

  let idx = Math.max(0, RANK_ORDER.indexOf(c.tier));
  let rr = c.rr + delta;
  while (rr >= 100 && idx < RANK_ORDER.length - 1) { idx += 1; rr -= 100; }
  if (idx === RANK_ORDER.length - 1 && rr >= 100) rr = 99; // 最高段位封顶
  while (rr < 0 && idx > 1) { idx -= 1; rr += 100; }
  if (idx <= 1 && rr < 0) rr = 0; // 最低段位（黑铁一）保底 0 RR
  c.tier = RANK_ORDER[idx]; c.rr = rr;
  return {
    placement: false, placementLeft: 0, delta, beforeTier, tier: c.tier, rr,
    promoted: c.tier > beforeTier && beforeTier !== 0, demoted: c.tier < beforeTier && beforeTier !== 0,
  };
}

/** 生涯页展示用：当前徽章、段位名、RR/定级进度与下一段位。 */
export function rankProgress(career) {
  const c = ensureCompetitive(career);
  const placed = c.matches >= PLACEMENT_MATCHES && c.tier > 0;
  const meta = rankMeta(placed ? c.tier : 0);
  const idx = RANK_ORDER.indexOf(placed ? c.tier : 0);
  const nextMeta = placed && idx < RANK_ORDER.length - 1 ? rankMeta(RANK_ORDER[idx + 1]) : null;
  return {
    matches: c.matches, wins: c.wins, placed,
    tier: placed ? c.tier : 0, name: meta.name, group: meta.group, color: meta.color,
    icon: rankIconPath(placed ? c.tier : 0, 'large'),
    smallIcon: rankIconPath(placed ? c.tier : 0, 'small'),
    rr: placed ? c.rr : 0,
    placementDone: Math.min(PLACEMENT_MATCHES, c.matches),
    placementLeft: Math.max(0, PLACEMENT_MATCHES - c.matches),
    nextName: nextMeta ? nextMeta.name : null,
  };
}

export { RANKS };
