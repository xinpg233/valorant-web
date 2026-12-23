// S10 特工技能框架（纯逻辑模块，不依赖 three.js / DOM）
//  · 30 名特工 × C/Q/E/X 共 120 个技能：按 agents.js 的 type 映射到 14 类技能原语
//  · 状态效果系统（致盲 / 震荡 / 减速 / 易伤 / 压制 / 腐坏 / 致聋 / 视野收缩 / 束缚 / 揭露 / 悬浮 / 无敌 / 作战强化 / 加速）
//  · 大招点（击杀 / 下包 / 拆包 / 能量球 +1）与大招消耗
//  · 每次施放产出统一结果对象 { ok, slot, type, name, family, effects, statuses, targets, ... }，供场景/测试/AI 共用
import { getAgent } from '../data/agents.js?v=8873bf1a';
import { SKILL_IMPLS } from './skill-impls.js?v=f2c92831';

export const SKILL_SLOTS = ['c', 'q', 'e', 'x'];
export const SLOT_INFO = {
  c: { key: 'C', label: '技能 1', hint: 'C 键' },
  q: { key: 'Q', label: '技能 2', hint: 'Q 键' },
  e: { key: 'E', label: '招牌技能', hint: 'E 键' },
  x: { key: 'X', label: '终极技能', hint: 'X 键' },
};

// 状态效果：key -> 中文名 / 是否减益 / 说明
export const STATUS_TYPES = [
  'blinded', 'stunned', 'slowed', 'vulnerable', 'suppressed', 'decayed',
  'deafened', 'nearsighted', 'tethered', 'revealed', 'levitating',
  'invulnerable', 'stimmed', 'hastened',
];
export const STATUS_INFO = {
  blinded: { name: '致盲', bad: true, desc: '视野白屏，无法看清目标' },
  stunned: { name: '震荡', bad: true, desc: '无法移动 / 瞄准 / 开火' },
  slowed: { name: '减速', bad: true, desc: '移动速度降低 40%' },
  vulnerable: { name: '易伤', bad: true, desc: '受到的伤害提高 25%' },
  suppressed: { name: '压制', bad: true, desc: '无法施放技能' },
  decayed: { name: '腐坏', bad: true, desc: '持续损失生命并降低护甲' },
  deafened: { name: '致聋', bad: true, desc: '听不到脚步与枪声' },
  nearsighted: { name: '视野收缩', bad: true, desc: '视野范围大幅收缩' },
  tethered: { name: '束缚', bad: true, desc: '被拉向中心且移动受限' },
  revealed: { name: '揭露', bad: true, desc: '轮廓被敌方标记' },
  levitating: { name: '悬浮', bad: false, desc: '短暂浮空，可越过低矮障碍' },
  invulnerable: { name: '无敌', bad: false, desc: '不会受到伤害' },
  stimmed: { name: '作战强化', bad: false, desc: '射速 / 换弹 / 移速提升' },
  hastened: { name: '加速', bad: false, desc: '移动速度提高 22%' },
};

const STATUS_KEYS = STATUS_TYPES;

// ── S15 两段式技能（官方 Wiki 机制：首次激活只「准备」，再次激活才生效）──
// 依据 wiki.playvalorant.com 各技能页 Description / Stats：
//  · jett.e 逐风 Tailwind：Windup 1s → 强化窗口 7.5s → 再次按 E 沿移动方向冲刺（11m / 0.45s）
//  · waylay.e 溯流回光 Refract：Windup 1s → 强化窗口 8s → 再次激活回到光之信标
//  · yoru.e 不请自来 Gatecrash：放下裂隙（Windup 0.6s）→ 再次激活传送到裂隙
//  · chamber.e 闪转自如 Rendezvous：放下锚点（Windup 0.4s）→ 再次激活传送回锚点
export const TWO_STAGE = {
  'jett.e': { windup: 1.0, window: 7.5, mode: 'dash', hint: '再按 E 向前冲刺' },
  'waylay.e': { windup: 1.0, window: 8.0, mode: 'anchor_self', hint: '再按 E 回到光之信标' },
  'yoru.e': { windup: 0.6, window: 20, mode: 'anchor_point', hint: '再按 E 传送到裂隙' },
  'chamber.e': { windup: 0.4, window: 30, mode: 'anchor_point', hint: '再按 E 传送到锚点' },
};
/** S16.28 施放后二次操控：首次施放立即生效并进入 armed 窗口，窗口内再次按同一键触发 recast 分支（不重复扣充能）。 */
export const RECAST_AFTER = {
  'raze.q': { window: 5.0, hint: '再按 Q 引爆炸药包' },
  'hush.q': { window: 6.0, hint: '再按 Q 拉向准星引爆' },
};
// ── S16.29 官方辅助射击（Alt Fire）模式 ──
// 依据 valorant-api 中文技能描述「按【辅助射击】…」逐条实现；游戏里用 Shift+技能键 触发（也支持 api.cast(slot, point, {alt:true})）。
export const ALT_MODES = {
  // 轻抛：距离更近（8m 内）、更低初速、更高抛物线
  'gekko.c': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'deadlock.e': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'raze.e': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'ko.c': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'ko.q': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'phoenix.q': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'viper.q': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  'killjoy.c': { kind: 'lob', hint: '轻抛（更近、更高抛物线）' },
  // 箭矢弹跳
  'sova.q': { kind: 'bounce2', hint: '增加弹跳次数，最多两次' },
  'sova.e': { kind: 'bounce2', hint: '增加弹跳次数，最多两次' },
  'tejo.q': { kind: 'bounce1', hint: '发射并使其弹跳一次' },
  // 曲球 / 蓄力 / 范围
  'phoenix.e': { kind: 'curve_right', hint: '投掷右曲球' },
  'breach.e': { kind: 'long_range', hint: '按住蓄力，增加射程与宽度' },
  // 自身/治疗/位移
  'sage.e': { kind: 'self', hint: '对自己施放（30 治疗）' },
  'miks.q': { kind: 'self_only', hint: '仅对自己施放（不触发击败刷新）' },
  'miks.c': { kind: 'heal_pulse', hint: '切换为治疗脉冲（不造成震荡）' },
  'waylay.q': { kind: 'single_dash', hint: '只向前冲刺一次（不升空）' },
  'neon.e': { kind: 'slide', hint: '向前滑行一段距离' },
  // 墙体 / 诱饵 / 扑击 / 飞刀
  'harbor.q': { kind: 'short_wall', hint: '提前中断水墙（短墙）' },
  'yoru.c': { kind: 'stationary', hint: '在当前位置放置静止诱饵' },
  'skye.q': { kind: 'pounce', hint: '命令辟林之虎向前扑击并引爆' },
  'jett.x': { kind: 'fan', hint: '扇形掷出所有剩余飞刀' },
  'fade.q': { kind: 'early_drop', hint: '使幽爪提前下落引爆' },
};
export function altModeFor(agentId, slot) { return ALT_MODES[agentId + '.' + slot] || null; }

// ── S16.30 持续操控 / 再次激活取消（官方描述：「再次激活可…」「按住可使其朝准星移动」）──
// 首次施放立即生效并写入 armed 窗口；窗口内再次按同一键触发对应控制（不扣充能、绕过冷却）。
//  action: cancel=提前结束自身状态 | end=提前结束已部署领域/墙 | drop=令投掷物提前下落
//          trigger=提前引爆飞行中的投掷物 | steer=使飞行中的投掷物/召唤物转向准星
export const RECAST_CONTROL = {
  'reyna.e': { window: 2.0, action: 'cancel', statuses: ['invulnerable', 'hastened'], hint: '再按 E 提前取消无形' },
  'neon.e': { window: 4.5, action: 'cancel', statuses: ['hastened'], hint: '再按 E 取消充能疾驰' },
  'yoru.x': { window: 7.0, action: 'cancel', statuses: ['invulnerable', 'hastened'], hint: '再按 X 提前退出异空间' },
  'viper.x': { window: 8.0, action: 'end', hint: '再按 X 提前消散毒雾' },
  'harbor.x': { window: 3.0, action: 'end', hint: '再按 X 提前停止浪潮' },
  'fade.q': { window: 3.2, action: 'drop', hint: '再按 Q 使幽爪提前下落' },
  'skye.e': { window: 2.6, action: 'trigger', hint: '再按 E 提前引爆飞鹰闪光' },
  'jett.c': { window: 2.0, action: 'steer', hint: '再按 C 使瞬云转向准星' },
  'hush.e': { window: 3.0, action: 'steer', hint: '再按 E 使念落星移飞向准星' },
};
export function recastControlFor(agentId, slot) { return RECAST_CONTROL[agentId + '.' + slot] || null; }
export function twoStageDef(agentId, slot) { return TWO_STAGE[agentId + '.' + slot] || null; }
/** HUD 用：返回 { stage:'windup'|'armed', remain } 或 null */
export function pendingState(rt, slot) {
  const p = rt && rt.pending && rt.pending[slot];
  if (!p) return null;
  return p.stage === 'windup'
    ? { stage: 'windup', remain: Math.max(0, (p.windup || 0) - (p.t || 0)) }
    : { stage: 'armed', remain: Math.max(0, (p.window || 0) - (p.t || 0)) };
}

export function createSkillState(agentId = 'sage') {
  const ag = getAgent(agentId);
  const ultCost = ag?.skills?.x?.ultPoints || 8;
  return {
    agentId,
    ultCost,
    ultPoints: 0,
    statuses: Object.fromEntries(STATUS_KEYS.map(k => [k, 0])),
    cooldowns: { c: 0, q: 0, e: 0, x: 0 },
    charges: { c: 0, q: 0, e: 0, x: 0 },
    castCount: 0,
    lastCast: null,
    statusSources: {},
    pending: {},       // S15 两段式技能：{ slot: { stage:'windup'|'armed', t, windup, window } }
  };
}

/** 回合开始：免费招牌技能 E 自动充满，C/Q 清空（需在购买阶段购买），状态与冷却清空；大招点保留 */
export function resetRoundSkillState(rt, charges = null) {
  if (!rt) return rt;
  const ag = getAgent(rt.agentId);
  const sk = ag?.skills || {};
  rt.statuses = Object.fromEntries(STATUS_KEYS.map(k => [k, 0]));
  rt.cooldowns = { c: 0, q: 0, e: 0, x: 0 };
  rt.statusSources = {};
  rt.pending = {};
  if (charges) rt.charges = { c: charges.c || 0, q: charges.q || 0, e: charges.e || 0, x: 0 };
  else {
    for (const s of ['c', 'q', 'e']) {
      const def = sk[s];
      if (!def) { rt.charges[s] = 0; continue; }
      // 免费（cost 0 或未填 cost）的招牌技能每回合自动给满充能
      rt.charges[s] = (def.cost || 0) === 0 ? (def.charges || 1) : 0;
    }
  }
  rt.charges.x = 0;
  rt.ultCost = (sk.x && sk.x.ultPoints) || rt.ultCost || 8;
  return rt;
}

export function syncSkillCharges(rt, charges = {}) {
  if (!rt) return;
  rt.charges.c = charges.c || 0;
  rt.charges.q = charges.q || 0;
  rt.charges.e = charges.e || 0;
  rt.charges.x = 0;
}

/** 大招点增加：击杀 / 下包 / 拆包 / 能量球 每个 +1，达到上限则就绪 */
export function addUltPoint(rt, amount = 1, reason = 'kill') {
  if (!rt) return { points: 0, max: 8, gained: 0, ready: false, justReady: false };
  const max = rt.ultCost || 8;
  const before = rt.ultPoints || 0;
  const after = Math.min(max, Math.max(0, before + amount));
  rt.ultPoints = after;
  return {
    points: after, max, gained: after - before,
    ready: after >= max, justReady: before < max && after >= max, reason,
  };
}

// ─────────── 状态效果 ───────────
export function applyStatus(rt, type, duration, sourceId = null) {
  if (!rt || !(duration > 0) || !(type in STATUS_INFO)) return 0;
  if (!rt.statuses) rt.statuses = Object.fromEntries(STATUS_KEYS.map(k => [k, 0]));
  rt.statuses[type] = Math.max(rt.statuses[type] || 0, duration);
  if (!rt.statusSources) rt.statusSources = {};
  rt.statusSources[type] = sourceId;
  return rt.statuses[type];
}
export function clearStatuses(rt) {
  if (!rt) return;
  rt.statuses = Object.fromEntries(STATUS_KEYS.map(k => [k, 0]));
  rt.statusSources = {};
}
export function getStatus(rt, type) { return (rt && rt.statuses && rt.statuses[type]) || 0; }
export function hasStatus(rt, type) { return getStatus(rt, type) > 0; }

export function tickSkillState(rt, dt) {
  if (!rt || !(dt > 0)) return 0;
  let changed = 0;
  for (const k of SKILL_SLOTS) {
    if ((rt.cooldowns[k] || 0) > 0) {
      rt.cooldowns[k] = Math.max(0, rt.cooldowns[k] - dt);
      if (rt.cooldowns[k] === 0) changed++;
    }
  }
  if (rt.statuses) {
    for (const k of STATUS_KEYS) {
      if (rt.statuses[k] > 0) {
        rt.statuses[k] = Math.max(0, rt.statuses[k] - dt);
        if (rt.statuses[k] === 0) changed++;
      }
    }
  }
  // S15 两段式技能计时：准备(windup) → 强化窗口(armed) → 超时失效
  if (rt.pending) {
    for (const k of Object.keys(rt.pending)) {
      const p = rt.pending[k]; if (!p) continue;
      p.t = (p.t || 0) + dt;
      if (p.stage === 'windup' && p.t >= (p.windup || 0)) { p.stage = 'armed'; p.t = 0; changed++; }
      else if (p.stage === 'armed' && p.t >= (p.window || 0)) { delete rt.pending[k]; changed++; }
    }
  }
  return changed;
}

export function canAct(rt) { return !hasStatus(rt, 'stunned') && !hasStatus(rt, 'cocoon'); }
export function canUseSkills(rt) { return !hasStatus(rt, 'suppressed') && !hasStatus(rt, 'stunned'); }
export function moveSpeedMul(rt) {
  if (!rt) return 1;
  let m = 1;
  if (hasStatus(rt, 'stunned')) return 0;
  if (hasStatus(rt, 'tethered')) m *= 0.28;
  if (hasStatus(rt, 'slowed')) m *= 0.6;
  if (hasStatus(rt, 'hastened')) m *= 1.22;
  if (hasStatus(rt, 'stimmed')) m *= 1.12;
  return m;
}
export function damageTakenMul(rt) {
  return rt && hasStatus(rt, 'vulnerable') ? 1.25 : 1;
}
export function statusList(rt) {
  if (!rt || !rt.statuses) return [];
  return STATUS_KEYS.filter(k => (rt.statuses[k] || 0) > 0)
    .map(k => ({ type: k, name: STATUS_INFO[k].name, bad: STATUS_INFO[k].bad, remaining: rt.statuses[k] }));
}

// ─────────── 技能原语分组（覆盖 agents.js 全部 97 个 type） ───────────
const GROUPS = {
  smoke: ['smoke', 'smoke_orb', 'star_smoke'],
  wall: ['bullet_wall', 'energy_wall', 'water_wall', 'ice_wall', 'metal_wall', 'barrier_net', 'water_shield', 'toxic_wall', 'flame_wall'],
  zone: ['molotov', 'molly', 'viper_pit', 'beam_field', 'sonic_ult', 'garden_ult', 'thorn_trap', 'carpet_bomb', 'orbital_ult', 'wave_ult', 'nightfall'],
  explosive: ['grenade', 'cluster_grenade', 'rocket', 'blast_pack', 'shock_bolt', 'missile', 'quake_ult', 'fault_line', 'knife_ult', 'hunter_ult', 'astral_ult', 'pulse_both'],
  flash: ['flash', 'blind_eye', 'blind_orb', 'flash_hawk', 'flash_trap'],
  mobility: ['dash', 'soul_dash', 'speed_dash', 'teleport', 'anchor_tp', 'anchor_fly', 'rewind', 'launch', 'shade_ult', 'dimension', 'levitate', 'overdrive'],
  heal: ['heal', 'soul_heal', 'siphon', 'resurrect'],
  buff: ['stim', 'stim_beacon', 'empress', 'devourer', 'evolve_ult', 'heavy_pistol', 'sniper_ult', 'arena', 'lockdown_ult', 'cocoon_ult'],
  recon: ['recon_dart', 'recon_eye', 'camera', 'neural_ult', 'drone', 'wolf', 'prowler', 'seekers', 'decoy', 'tripwire', 'sound_trap'],
  stun: ['stun_bolt', 'stun_quake', 'stun_grenade', 'stun_star', 'stun_pet', 'slow_grenade', 'slow_orb', 'snare', 'grav_net', 'grav_well', 'pull_field', 'trap_slow'],
  suppress: ['suppress_bolt', 'suppress_blade', 'suppress_ult'],
  deploy: ['bot', 'bot_trap', 'turret', 'shark_ult'],
  debuff: ['decay_orb'],
};
const FAMILY_MAP = {};
for (const [family, list] of Object.entries(GROUPS)) for (const t of list) FAMILY_MAP[t] = family;
export function skillFamily(type) { return FAMILY_MAP[type] || 'utility'; }
export function allSkillTypes() {
  const set = new Set();
  for (const ag of (getAllAgents())) for (const s of SKILL_SLOTS) if (ag.skills[s]?.type) set.add(ag.skills[s].type);
  return [...set];
}
function getAllAgents() { try { return getAgent('__all__') ? [] : AGENTS_CACHE; } catch (_) { return AGENTS_CACHE; } }
import { AGENTS } from '../data/agents.js?v=8873bf1a';
const AGENTS_CACHE = AGENTS;

// 按原语给默认参数（半径 / 时长 / 伤害 / 状态）
const DEFAULT_PARAMS = {
  smoke: { radius: 4.2, duration: 13 },
  wall: { length: 10, radius: 1.6, duration: 14 },
  zone: { radius: 4.6, duration: 6, dps: 12 },
  explosive: { radius: 4.2, damage: 55 },
  flash: { range: 22, cone: 0.35, duration: 1.6 },
  mobility: { dist: 4.6, duration: 0.5 },
  heal: { amount: 32, duration: 2.0 },
  buff: { duration: 8, radius: 8 },
  recon: { radius: 18, duration: 3.2 },
  stun: { radius: 6, duration: 1.8 },
  suppress: { radius: 20, duration: 4.5 },
  deploy: { radius: 14, duration: 12 },
  debuff: { radius: 5, duration: 4, dps: 8 },
  utility: { radius: 4, duration: 3 },
};

function defaultForward(actor) {
  const yaw = actor.yaw || 0;
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}
function resolvePoint(actor, opts) {
  if (opts && opts.point && Number.isFinite(opts.point.x)) return { x: opts.point.x, y: opts.point.y ?? actor.pos.y ?? 0, z: opts.point.z };
  const f = defaultForward(actor);
  const d = opts?.distance ?? 5.5;
  return { x: (actor.pos.x || 0) + f.x * d, y: actor.pos.y || 0, z: (actor.pos.z || 0) + f.z * d };
}
function dist2d(a, b) { return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0)); }
function enemyTeam(team) { return team === 'team0' ? 'team1' : 'team0'; }

/**
 * 施放技能（核心入口）
 * @param rt 施放者技能状态（createSkillState）
 * @param actor { id, team, pos:{x,y,z}, yaw, hp, maxHp, alive, skillState? }
 * @param slot 'c' | 'q' | 'e' | 'x'
 * @param ctx { enemies?, allies?, target?, point?, emit?, addEffect?, damage?, heal?, revive?, setPos?, now?, free? }
 */
export function castSkill(rt, actor, slot, ctx = {}) {
  if (!rt || !actor || !SKILL_SLOTS.includes(slot)) return { ok: false, reason: 'bad_args' };
  const ag = getAgent(rt.agentId) || (actor.agentId ? getAgent(actor.agentId) : null);
  const def = ag?.skills?.[slot];
  if (!def) return { ok: false, reason: 'no_skill' };
  if (actor.alive === false) return { ok: false, reason: 'dead' };
  if (!canUseSkills(rt)) return { ok: false, reason: hasStatus(rt, 'stunned') ? 'stunned' : 'suppressed' };
  const type = def.type;
  const family = skillFamily(type);
  const isUlt = slot === 'x';
  const agId2 = rt.agentId || actor.agentId || '';
  const altDef = ALT_MODES[agId2 + '.' + slot] || null;
  const ctrlDef = RECAST_CONTROL[agId2 + '.' + slot] || null;
  const tsDef = TWO_STAGE[agId2 + '.' + slot];
  const reDef = RECAST_AFTER[agId2 + '.' + slot];
  rt.pending = rt.pending || {};
  const pendNow = rt.pending[slot];
  const tsArmedNow = !!(tsDef && pendNow && pendNow.stage === 'armed');
  const afterArmed = !!(reDef && pendNow && pendNow.stage === 'armed' && pendNow.mode === 'after');
  const ctrlRecast = !!(ctrlDef && pendNow && pendNow.stage === 'armed' && pendNow.mode === 'ctrl');
  const wantAlt = !!(ctx.alt || ctx.altFire);
  if (wantAlt && !altDef && !ctrlRecast) return { ok: false, reason: 'no_alt' };
  const altOn = wantAlt && !!altDef && !ctrlRecast;
  // 二次激活不重新扣充能、也不被首次施放写入的冷却拦住
  if ((rt.cooldowns[slot] || 0) > 0 && !ctx.free && !tsArmedNow && !afterArmed && !ctrlRecast) return { ok: false, reason: 'cooldown', cooldown: rt.cooldowns[slot] };
  const point = resolvePoint(actor, ctx);
  // S16.30 再次激活控制：提前取消自身状态（逐散/充能疾驰/神鬼不觉）
  if (ctrlRecast && ctrlDef.action === 'cancel') {
    const sts = actor.skillState && actor.skillState.statuses;
    if (sts) for (const s of (ctrlDef.statuses || [])) sts[s] = 0;
  }
  // ── S16.28 两段式：第一段只消耗充能并进入「准备」，强化窗口内再次激活才生效 ──
  let tsRecast = false, recastAnchor = null, recastAnchorPos = null;
  if (tsDef) {
    if (pendNow && pendNow.stage === 'windup') {
      return { ok: false, reason: 'preparing', remaining: Math.max(0, (pendNow.windup || tsDef.windup) - (pendNow.t || 0)) };
    }
    if (pendNow && pendNow.stage === 'armed') {
      tsRecast = true;
      recastAnchor = pendNow.anchorPoint || null;
      recastAnchorPos = pendNow.anchorPos || null;
    } else {
      if (!ctx.free) {
        if (isUlt) {
          if ((rt.ultPoints || 0) < (rt.ultCost || def.ultPoints || 8)) return { ok: false, reason: 'ult_not_ready', need: rt.ultCost || def.ultPoints || 8, points: rt.ultPoints || 0 };
          rt.ultPoints = 0;
        } else {
          if ((rt.charges[slot] || 0) <= 0) return { ok: false, reason: 'no_charge' };
          rt.charges[slot]--;
        }
      }
      const anchorPoint = { x: point.x, y: point.y, z: point.z };
      const ax0 = (actor.pos?.x || 0), az0 = (actor.pos?.z || 0);
      const adx = point.x - ax0, adz = point.z - az0, add = Math.hypot(adx, adz) || 1;
      const maxDeploy = (agId2 === 'chamber' && slot === 'e') ? 8.5 : ((agId2 === 'yoru' && slot === 'e') ? 12 : 0);
      if (maxDeploy && add > maxDeploy) { anchorPoint.x = ax0 + adx / add * maxDeploy; anchorPoint.z = az0 + adz / add * maxDeploy; }
      rt.pending[slot] = { stage: 'windup', t: 0, windup: tsDef.windup, window: tsDef.window, mode: tsDef.mode || 'anchor',
        anchorPoint, anchorPos: { x: actor.pos?.x || 0, y: actor.pos?.y || 0, z: actor.pos?.z || 0 } };
      rt.castCount = (rt.castCount || 0) + 1;
      rt.lastCast = { slot, type, name: def.name, family, at: ctx.now ?? null, ok: true, stage: 'prepare' };
      const prep = { kind: 'prepare', type, ownerId: actor.id ?? null, agentId: agId2 || null, team: actor.team, x: actor.pos?.x || 0, y: actor.pos?.y || 0, z: actor.pos?.z || 0, duration: tsDef.windup, radius: 1.4 };
      if (typeof ctx.addEffect === 'function') ctx.addEffect(prep);
      if (typeof ctx.emit === 'function') ctx.emit({ type: 'skillPrepare', actorId: actor.id ?? null, slot, skillType: type, name: def.name, windup: tsDef.windup, window: tsDef.window, pos: { x: prep.x, y: prep.y, z: prep.z } });
      return { ok: true, slot, type, name: def.name, family, isUlt, prepared: true, stage: 'windup', windup: tsDef.windup, window: tsDef.window, hint: tsDef.hint || '', effects: [prep], statuses: [], targets: [actor.id ?? null], damage: 0, moved: false, charges: { ...rt.charges }, ultPoints: rt.ultPoints, cooldown: 0 };
    }
  }
  if (!ctx.free && !tsRecast && !afterArmed && !ctrlRecast) {
    if (isUlt) {
      if ((rt.ultPoints || 0) < (rt.ultCost || def.ultPoints || 8)) return { ok: false, reason: 'ult_not_ready', need: rt.ultCost || def.ultPoints || 8, points: rt.ultPoints || 0 };
      rt.ultPoints = 0;
    } else {
      if ((rt.charges[slot] || 0) <= 0) return { ok: false, reason: 'no_charge' };
      rt.charges[slot]--;
    }
  }
  const opts = { ...ctx, alt: altOn, altKind: altDef ? altDef.kind : null, recast: tsRecast || afterArmed || ctrlRecast, ctrlAction: ctrlRecast ? ctrlDef.action : null, anchorPoint: recastAnchor, anchorPos: recastAnchorPos, pendingPoint: point };
  const fwd = defaultForward(actor);
  const enemies = (opts.enemies || []).filter(e => e && e.alive !== false && e.id !== actor.id);
  const allies = (opts.allies || []).filter(e => e && e.alive !== false && e.id !== actor.id);
  const params = { ...(DEFAULT_PARAMS[family] || DEFAULT_PARAMS.utility) };
  if (type === 'resurrect') params.amount = 100;
  if (type === 'heal' || type === 'soul_heal') params.amount = 36;
  if (type === 'knife_ult' || type === 'hunter_ult' || type === 'rocket' || type === 'orbital_ult' || type === 'carpet_bomb') params.damage = 85;
  if (type === 'flash' || type === 'blind_orb' || type === 'pulse_both') params.duration = 1.8;
  if (type === 'stun_quake' || type === 'quake_ult' || type === 'stun_star') params.duration = 2.2;
  // ── 官方 Wiki 技能页 Stats 校准（def.stats 来自 skills-official.js）──
  const stats = def.stats || {};
  const numFirst = (v) => { const m = String(v == null ? '' : v).match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  const numMax = (v) => { const a = String(v == null ? '' : v).match(/-?\d+(?:\.\d+)?/g); return a ? Math.max(...a.map(Number)) : null; };
  const statRadius = numFirst(stats['Radius']);
  if (statRadius) params.radius = statRadius;
  const durKey = Object.keys(stats).find(k => /^Duration$/i.test(k)) || Object.keys(stats).find(k => /duration/i.test(k));
  if (durKey) { const d = numFirst(stats[durKey]); if (d && d > 0 && d <= 90) params.duration = d; }
  const healRaw = stats['Healing'];
  if (healRaw) {
    const totalM = String(healRaw).match(/total\s*(\d+)/i);
    if (totalM) params.amount = parseFloat(totalM[1]);
    else { const per = numFirst(healRaw); if (per) params.amount = per * (params.duration || 5); }
  }
  const dmgRaw = stats['Damage'];
  if (dmgRaw) {
    const totalM = String(dmgRaw).match(/Total\s*(\d+)/i);
    const dv = totalM ? parseFloat(totalM[1]) : numFirst(dmgRaw);
    if (dv) {
      if (family === 'zone') params.dps = Math.max(4, Math.min(80, dv / Math.max(1, params.duration || 4)));
      else params.damage = Math.min(150, dv);
    }
  }
  const lenRaw = stats['Length'] || stats['Size'];
  if (lenRaw) { const lv = numMax(lenRaw); if (lv) params.length = Math.min(28, lv); }
  const distKey = Object.keys(stats).find(k => /(base )?(max )?(cast )?distance/i.test(k));
  if (distKey && family === 'mobility') { const dv = numFirst(stats[distKey]); if (dv) params.dist = Math.min(15, dv); }
  if (type === 'slow_orb') { params.duration = params.duration || 7; params.radius = 5.2; }
  // 烟雾持续按官方：Jett 2.5s / Brim 19s / Omen 15s / Viper 12s / Clove 10s / Astra 14s / Harbor 等由技能页 Duration 给出
  if (family === 'smoke' && !durKey) {
    const smokeDur = { smoke: 14, smoke_orb: 12, star_smoke: 14, star_smoke: 14 };
    params.duration = smokeDur[type] || 14;
  }

  const effects = [];
  const statuses = [];
  const targets = [];
  let damage = 0;
  let moved = false;

  const addEffect = (e) => {
    const rec = { kind: family, type, ownerId: actor.id, agentId: actor.agentId || rt.agentId || null, team: actor.team, x: point.x, y: point.y, z: point.z, duration: params.duration || 3, radius: params.radius || 3, ...(opts.alt ? { alt: true, altKind: opts.altKind || null } : {}), ...e };
    effects.push(rec);
    if (typeof opts.addEffect === 'function') opts.addEffect(rec);
    return rec;
  };
  const st = (target, status, duration, extra = {}) => {
    if (!target) return;
    const trt = target.skillState || target.skill || null;
    if (trt) applyStatus(trt, status, duration, actor.id);
    statuses.push({ targetId: target.id ?? null, status, duration, ...extra });
    if (typeof opts.onStatus === 'function') opts.onStatus(target, status, duration);
  };
  const deal = (target, amount, info = {}) => {
    if (!target) return 0;
    const amt = Math.max(0, Math.round(amount * (target.skillState ? damageTakenMul(target.skillState) : 1)));
    if (!amt) return 0;
    if (target.skillState && hasStatus(target.skillState, 'invulnerable')) return 0;
    damage += amt;
    targets.push(target.id ?? null);
    if (typeof opts.damage === 'function') opts.damage(target, amt, { ...info, skill: type, sourceId: actor.id });
    else if (typeof target.hp === 'number') target.hp = Math.max(0, target.hp - amt);
    return amt;
  };
  const heal = (target, amount) => {
    if (!target) return 0;
    if (typeof opts.heal === 'function') return opts.heal(target, amount) || 0;
    const max = target.maxHp || 100;
    const before = target.hp ?? 100;
    target.hp = Math.min(max, before + amount);
    return target.hp - before;
  };
  const revive = (target) => {
    if (!target) return false;
    if (typeof opts.revive === 'function') return !!opts.revive(target);
    target.alive = true; target.hp = target.maxHp || 100; return true;
  };

  // ── S16：一技能一实现。30 特工 × 4 技能 = 120 个技能各自独立实现（skill-impls.js），
  //    只有找不到独立实现时才回退到旧的 14 家族 switch。每条效果都带 fx='<agent>.<slot>'。──
  const implKey = (agId2 || '') + '.' + slot;
  const impl = SKILL_IMPLS[implKey];
  if (impl) {
    const fx = (rec) => addEffect({ fx: implKey, ...rec });
    const byDist = [...enemies].sort((a, b) => dist2d(a.pos, actor.pos) - dist2d(b.pos, actor.pos));
    const near = (x, z, r) => enemies.filter(e => dist2d(e.pos, { x, z }) <= r);
    const inCone = (t, range = 25, cosHalf = -1) => {
      const dx = t.pos.x - (actor.pos.x || 0), dz = t.pos.z - (actor.pos.z || 0), d = Math.hypot(dx, dz);
      if (d > range) return false;
      if (d < 1e-4) return true;
      return (dx / d) * fwd.x + (dz / d) * fwd.z >= cosHalf;
    };
    const move = (nx, nz, info = {}) => {
      if (typeof opts.moveActor === 'function') {
        const ok = opts.moveActor(actor, nx, actor.pos.y || 0, nz, { type, ...info });
        if (ok !== false) { moved = true; return true; }
        return false;
      }
      actor.pos.x = nx; actor.pos.z = nz; moved = true; return true;
    };
    const shift = (dist, info = {}) => move((actor.pos.x || 0) + fwd.x * dist, (actor.pos.z || 0) + fwd.z * dist, { dist, ...info });
    const launch = (power = 10.5) => {
      if (typeof opts.launch === 'function') opts.launch(actor, power);
      else if (actor.vel) { actor.vel.y = Math.max(actor.vel.y || 0, power); actor.grounded = false; }
      moved = true;
    };
    const los = (a, b) => (typeof opts.los === 'function' ? !!opts.los(a, b) : true);
    impl({
      key: implKey, agentId: agId2, slot, type, family, isUlt, def, stats, actor, point, fwd, enemies, allies, opts,
      st, deal, heal, revive, fx, near, inCone, byDist, nearest: byDist[0] || null, move, shift, launch, los,
      endOwnEffects: () => { if (typeof opts.endEffects === 'function') opts.endEffects(implKey, actor.id ?? null); },
      dropOwnEffects: () => { if (typeof opts.dropEffects === 'function') opts.dropEffects(implKey, actor.id ?? null); },
      triggerOwnEffects: () => { if (typeof opts.triggerEffects === 'function') opts.triggerEffects(implKey, actor.id ?? null); },
      steerOwnEffects: (x, z) => { if (typeof opts.steerEffects === 'function') opts.steerEffects(implKey, actor.id ?? null, x, z); },
    });
  } else switch (family) {
    case 'smoke': {
      addEffect({ kind: 'smoke', radius: params.radius, duration: params.duration || 13, blocksVision: true });
      for (const e of enemies) if (dist2d(e.pos, point) <= (params.radius || 4.2)) st(e, 'nearsighted', 2.2);
      break;
    }
    case 'wall': {
      const len = params.length || 10;
      const fw = { x: -Math.sin(actor.yaw || 0), z: -Math.cos(actor.yaw || 0) };
      const forwardTypes = new Set(['flame_wall', 'toxic_wall', 'energy_wall', 'water_wall']);
      let wx = point.x, wz = point.z, wy = point.y, yawW = actor.yaw || 0;
      if (forwardTypes.has(type)) {
        // 官方：火冒三丈 / 毒幕 / 高速通道 / 狂潮 从施放者面前沿直线向前延伸
        const startOff = type === 'energy_wall' ? 1.4 : 0.8;
        const cx = actor.pos.x + fw.x * (startOff + len / 2), cz = actor.pos.z + fw.z * (startOff + len / 2);
        wx = cx; wz = cz; wy = actor.pos.y || 0;
      }
      const mkWall = (ox, oz, l, extra = {}) => addEffect({ kind: 'wall', radius: params.radius, duration: params.duration || 14, blocksLOS: true, blocksMove: true, blocksBullets: true, length: l, yaw: yawW, hp: type === 'ice_wall' ? 400 : (type === 'metal_wall' ? 300 : Infinity), ...extra, x: ox, z: oz });
      if (type === 'energy_wall') {
        // 霓虹高速通道：两道平行能量墙夹出一条可加速的通道
        const px = Math.cos(yawW), pz = -Math.sin(yawW);
        mkWall(wx + px * 1.25, wz + pz * 1.25, len);
        mkWall(wx - px * 1.25, wz - pz * 1.25, len);
      } else {
        mkWall(wx, wz, len);
      }
      if (type === 'flame_wall' || type === 'toxic_wall') {
        for (const e of enemies) {
          const rx = e.pos.x - wx, rz = e.pos.z - wz;
          const along = Math.abs(rx * Math.cos(yawW) - rz * Math.sin(yawW));
          const across = Math.abs(rx * Math.sin(yawW) + rz * Math.cos(yawW));
          if (along <= len / 2 + 0.8 && across <= 1.3) {
            if (type === 'flame_wall') deal(e, 30, { zone: true });
            st(e, type === 'toxic_wall' ? 'decayed' : 'slowed', 1.4);
          }
        }
      } else {
        for (const e of enemies) if (dist2d(e.pos, { x: wx, z: wz }) <= (params.radius || 1.6) + 0.8) st(e, 'slowed', 1.2);
      }
      break;
    }
    case 'zone': {
      // 持续伤害区域：火墙 / 毒池 / 轨道轰炸 / 荆棘园等
      addEffect({ kind: 'zone', radius: params.radius, duration: type === 'orbital_ult' ? 8 : (params.duration || 6), dps: params.dps || 12, harmful: true });
      for (const e of enemies) if (dist2d(e.pos, point) <= params.radius) {
        deal(e, type === 'orbital_ult' ? 90 : 26, { zone: true });
        if (type === 'viper_pit' || type === 'nightfall' || type === 'decay_orb') st(e, 'decayed', 3.0);
        if (type === 'thorn_trap' || type === 'garden_ult') st(e, 'tethered', 1.6);
        else if (type === 'wave_ult' || type === 'sonic_ult' || type === 'flame_wall') st(e, 'slowed', 1.5);
      }
      break;
    }
    case 'explosive': {
      addEffect({ kind: 'explosive', radius: params.radius, duration: 0.45, harmful: true, damage: params.damage });
      for (const e of enemies) if (dist2d(e.pos, point) <= params.radius) {
        deal(e, params.damage, { explosive: true });
        if (type === 'blast_pack' || type === 'fault_line' || type === 'quake_ult') st(e, 'stunned', 1.4);
        else if (type === 'knife_ult' || type === 'hunter_ult') st(e, 'vulnerable', 2.0);
      }
      break;
    }
    case 'flash': {
      addEffect({ kind: 'flash', radius: params.range, duration: 0.45, visual: true });
      for (const e of enemies) {
        const d = dist2d(e.pos, actor.pos || { x: 0, z: 0 });
        if (d > params.range) continue;
        const dx = e.pos.x - actor.pos.x, dz = e.pos.z - actor.pos.z;
        const dl = Math.hypot(dx, dz) || 1;
        const facing = d < 4.5 || (dx / dl) * fwd.x + (dz / dl) * fwd.z > -params.cone;
        // 官方：闪光需要目标处于朝向/视线内；有视线回调时被墙体/烟雾遮挡的目标不会被闪
        const losOk = typeof opts.los === 'function' ? opts.los(actor, e) : true;
        if (facing && losOk) {
          st(e, 'blinded', params.duration);
          if (type === 'pulse_both') { deal(e, 18); st(e, 'deafened', 2.0); }
        }
      }
      break;
    }
    case 'mobility': {
      if (type === 'launch') {
        // 官方凌空：垂直腾空（不产生水平位移）
        if (typeof opts.launch === 'function') opts.launch(actor, 10.5); else if (actor.vel) { actor.vel.y = 10.5; actor.grounded = false; }
        st(actor, 'hastened', 0.6);
        moved = true;
        addEffect({ kind: 'trail', radius: 0.8, duration: 0.5, fromX: actor.pos.x, fromZ: actor.pos.z, toX: actor.pos.x, toZ: actor.pos.z });
        break;
      }
      if (type === 'speed_dash' || type === 'overdrive') {
        // 官方 Wiki：霓虹 充能疾驰 High Gear 是「加速状态」（+35% 移速 / 更远跳跃），超限暴走 Overdrive 是强化状态（闪电光束）——
        // 二者都不是瞬移，不产生水平位移
        const dur = type === 'overdrive' ? 12 : 4;
        st(actor, type === 'overdrive' ? 'stimmed' : 'hastened', dur);
        addEffect({ kind: 'buff', radius: 1.8, duration: Math.min(2, dur), targetId: actor.id ?? null, buff: type });
        targets.push(actor.id ?? null);
        break;
      }
      const dist = type === 'teleport' || type === 'anchor_tp' ? Math.max(4.2, Math.min(15, params.dist || 4.2)) : (type === 'rewind' ? -3.2 : params.dist);
      const dx = fwd.x * dist, dz = fwd.z * dist;
      const nx = (actor.pos.x || 0) + dx, nz = (actor.pos.z || 0) + dz;
      if (typeof opts.moveActor === 'function') {
        const ok = opts.moveActor(actor, nx, actor.pos.y || 0, nz, { type, dist });
        moved = ok !== false;
      } else {
        actor.pos.x = nx; actor.pos.z = nz; moved = true;
      }
      st(actor, type === 'overdrive' ? 'stimmed' : (type === 'levitate' ? 'levitating' : 'hastened'), type === 'overdrive' ? 12 : 1.2);
      addEffect({ kind: 'trail', radius: 0.8, duration: 0.55, fromX: actor.pos.x - dx, fromZ: actor.pos.z - dz, toX: actor.pos.x, toZ: actor.pos.z });
      if (type === 'launch' || type === 'blast_pack') {
        addEffect({ kind: 'explosive', radius: 2.8, duration: 0.3, damage: 20 });
        for (const e of enemies) if (dist2d(e.pos, actor.pos) <= 2.8) { deal(e, 20); st(e, 'slowed', 1.0); }
      }
      break;
    }
    case 'heal': {
      if (type === 'resurrect') {
        const deadAlly = allies.find(a => a.alive === false) || (opts.reviveSelf ? actor : null);
        if (deadAlly) {
          revive(deadAlly);
          st(deadAlly, 'invulnerable', 1.2);
          addEffect({ kind: 'resurrect', radius: 1.2, duration: 2.2, targetId: deadAlly.id ?? null });
          targets.push(deadAlly.id ?? null);
        } else {
          st(actor, 'invulnerable', 1.5);
          heal(actor, 20);
          addEffect({ kind: 'resurrect', radius: 1.2, duration: 1.2, targetId: actor.id ?? null });
        }
      } else if (type === 'siphon') {
        const t = opts.target || enemies.sort((a, b) => dist2d(a.pos, actor.pos) - dist2d(b.pos, actor.pos))[0];
        if (t) { deal(t, 30, { siphon: true }); heal(actor, 18); }
        st(actor, 'hastened', 2.0);
        addEffect({ kind: 'siphon', radius: 12, duration: 0.8, targetId: t?.id ?? null });
      } else {
        const t = opts.target || (opts.healAlly || (actor.hp != null && actor.hp < 70 ? actor : (allies[0] || actor)));
        st(t, 'stimmed', 2.5);
        heal(t, params.amount || 32);
        addEffect({ kind: 'heal', radius: 1.4, duration: 2.0, targetId: t.id ?? null });
        targets.push(t.id ?? null);
      }
      break;
    }
    case 'buff': {
      const dur = type === 'empress' || type === 'overdrive' ? 12 : (type === 'arena' || type === 'cocoon_ult' ? 6 : params.duration);
      if (type === 'lockdown_ult' || type === 'arena' || type === 'cocoon_ult') {
        addEffect({ kind: 'field', radius: 9, duration: dur, harmful: type !== 'lockdown_ult' });
        for (const e of enemies) if (dist2d(e.pos, point) <= 9) {
          st(e, type === 'cocoon_ult' ? 'tethered' : 'stunned', dur);
          if (type === 'arena') deal(e, 35);
        }
        st(actor, 'invulnerable', 1.0);
      } else {
        st(actor, type === 'stim' || type === 'stim_beacon' ? 'stimmed' : (type === 'evolve_ult' ? 'invulnerable' : 'hastened'), dur);
        if (type === 'heavy_pistol' || type === 'sniper_ult') st(actor, 'stimmed', 8);
        st(actor, 'invulnerable', type === 'evolve_ult' ? 1.2 : 0.35);
        if (type === 'devourer') { deal(opts.target || enemies[0] || actor, 24); heal(actor, 16); }
        addEffect({ kind: 'buff', radius: 2.2, duration: 1.8, targetId: actor.id ?? null, buff: type });
        targets.push(actor.id ?? null);
      }
      break;
    }
    case 'recon': {
      addEffect({ kind: 'recon', radius: params.radius, duration: 0.7, visual: true });
      let found = 0;
      for (const e of enemies) {
        const d = dist2d(e.pos, point);
        if (d <= params.radius) {
          st(e, 'revealed', params.duration);
          if (type === 'wolf' || type === 'prowler' || type === 'seekers' || type === 'shark_ult') { st(e, 'slowed', 1.6); deal(e, type === 'shark_ult' ? 55 : 22); }
          if (type === 'neural_ult') st(e, 'deafened', 3.0);
          if (type === 'decoy') st(e, 'nearsighted', 1.2);
          found++;
        }
      }
      if (type === 'tripwire' || type === 'sound_trap' || type === 'camera') addEffect({ kind: 'device', radius: 2.4, duration: 25, device: type });
      if (type === 'wolf' || type === 'prowler' || type === 'drone' || type === 'seekers' || type === 'shark_ult') addEffect({ kind: 'pet', radius: 1.2, duration: 6, device: type, found });
      break;
    }
    case 'stun': {
      addEffect({ kind: 'stun', radius: params.radius, duration: 0.8, harmful: true });
      for (const e of enemies) if (dist2d(e.pos, point) <= params.radius + 1.2) {
        if (type === 'slow_orb' || type === 'slow_grenade' || type === 'trap_slow') {
          // 官方：薄冰 50% 减速、无伤害；光棱闪爆/贵宾限行同为减速类
          st(e, 'slowed', params.duration);
          if (type === 'trap_slow') st(e, 'revealed', 1.2);
        } else if (type === 'snare' || type === 'pull_field' || type === 'grav_net') {
          // 幽爪/念落星移/重力捕网：束缚并减速，不直接眩晕
          st(e, 'tethered', params.duration);
          st(e, 'slowed', params.duration);
        } else if (type === 'stun_pet') {
          st(e, 'stunned', 1.1);
        } else {
          // 震荡弹类：眩晕 + 致聋 + 少量伤害
          st(e, 'stunned', params.duration);
          st(e, 'deafened', params.duration + 0.6);
          deal(e, type === 'stun_grenade' ? 20 : 10);
        }
      }
      break;
    }
    case 'suppress': {
      addEffect({ kind: 'suppress', radius: params.radius, duration: 0.9, harmful: true });
      for (const e of enemies) if (dist2d(e.pos, point) <= (type === 'suppress_ult' ? 32 : params.radius + 6)) {
        st(e, 'suppressed', type === 'suppress_ult' ? 8 : params.duration);
        st(e, 'revealed', 2.5);
      }
      break;
    }
    case 'deploy': {
      addEffect({ kind: 'device', radius: params.radius, duration: 18, device: type, health: 100 });
      if (type === 'shark_ult') {
        addEffect({ kind: 'pet', radius: 1.4, duration: 8, device: type });
        for (const e of enemies) if (dist2d(e.pos, point) <= 6) { deal(e, 60); st(e, 'slowed', 2.0); }
      } else {
        for (const e of enemies) if (dist2d(e.pos, point) <= params.radius) st(e, 'revealed', 2.2);
      }
      break;
    }
    case 'debuff': {
      addEffect({ kind: 'zone', radius: params.radius, duration: params.duration, dps: params.dps, harmful: true });
      for (const e of enemies) if (dist2d(e.pos, point) <= params.radius) {
        st(e, 'decayed', params.duration);
        st(e, 'slowed', 2.0);
        deal(e, 18);
      }
      break;
    }
    default: {
      addEffect({ kind: 'utility', radius: params.radius, duration: params.duration });
      for (const e of enemies) if (dist2d(e.pos, point) <= params.radius) st(e, 'slowed', 1.5);
      targets.push(actor.id ?? null);
      break;
    }
  }

  if (tsRecast || afterArmed || ctrlRecast) { delete rt.pending[slot]; }
  // 首次施放后进入二次操控窗口（雷兹炸药包 / 遐思闪光球）
  if (reDef && !afterArmed) {
    rt.pending[slot] = { stage: 'armed', t: 0, window: reDef.window, mode: 'after', anchorPoint: { x: point.x, y: point.y, z: point.z }, hint: reDef.hint };
  }
  // S16.30 首次施放后进入持续操控窗口（提前取消 / 结束 / 下落 / 引爆 / 转向）
  if (ctrlDef && !ctrlRecast) {
    rt.pending[slot] = { stage: 'armed', t: 0, window: ctrlDef.window, mode: 'ctrl', action: ctrlDef.action, hint: ctrlDef.hint, statuses: ctrlDef.statuses || [] };
  }
  // 冷却：大招 5s（测试与连续施放保护），其余 1.5~4s 简化；生产环境按回合/充能限制为主
  rt.cooldowns[slot] = isUlt ? 5 : (type === 'resurrect' ? 6 : 2.5);
  rt.castCount = (rt.castCount || 0) + 1;
  const result = {
    ok: true, slot, type, name: def.name, family, isUlt, alt: altOn, altMode: altDef ? altDef.kind : null, altHint: altDef ? altDef.hint : '',
    reactivated: tsRecast || afterArmed || ctrlRecast, ctrlAction: ctrlRecast ? ctrlDef.action : null, ctrlHint: ctrlDef ? ctrlDef.hint : '',
    desc: def.desc || '', stats: stats,
    x: +point.x.toFixed(3), y: +point.y.toFixed(3), z: +point.z.toFixed(3),
    effects, statuses, targets: [...new Set(targets)], damage, moved,
    charges: { ...rt.charges }, ultPoints: rt.ultPoints, cooldown: rt.cooldowns[slot],
  };
  rt.lastCast = { slot, type, name: def.name, family, alt: altOn, ctrlAction: ctrlRecast ? ctrlDef.action : null, at: opts.now ?? null, ok: true };
  if (typeof opts.emit === 'function') {
    opts.emit({
      type: 'skillCast', actorId: actor.id ?? null, slot, skillType: type, name: def.name, family, alt: altOn, altMode: altDef ? altDef.kind : null,
      ctrlAction: ctrlRecast ? ctrlDef.action : null,
      pos: { x: point.x, y: point.y, z: point.z }, duration: params.duration || 3, radius: params.radius || 3,
      statuses: statuses.length, damage, moved,
    });
  }
  return result;
}

/** 技能简述（购买菜单 / HUD / 提示用） */
export function describeSkill(type, def = null) {
  if (def && def.desc) return def.desc;
  const family = skillFamily(typeof type === 'string' ? type : type?.type);
  const map = {
    smoke: '投掷烟雾弹，遮蔽视野 13 秒。',
    wall: '部署一道屏障墙，阻挡视线与通行。',
    zone: '在目标区域制造持续伤害 / 控制区域。',
    explosive: '引爆范围伤害并对目标附加控制效果。',
    flash: '致盲面向范围内的敌人。',
    mobility: '快速位移一段距离并短暂加速。',
    heal: '治疗自己或队友，复活类技能可让阵亡队友重返战场。',
    buff: '强化自身或队友，免疫控制并获得战斗增益。',
    recon: '侦察目标区域，揭露敌人位置。',
    stun: '震晕 / 束缚范围内的敌人。',
    suppress: '压制敌人技能，使其暂时无法施放技能。',
    deploy: '部署自动装置 / 炮台 / 追踪单位。',
    debuff: '腐坏目标区域内的敌人，持续造成伤害。',
    utility: '施放战术技能。',
  };
  return map[family] || map.utility;
}