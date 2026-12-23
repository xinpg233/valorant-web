// S8 经济系统：钱包流水 / 连败补偿 / 存活保枪 1000 / 加时 5000 / 购买与退款 / 护甲（轻甲·重甲·再生甲）/ 死亡掉落与拾取
// 纯逻辑模块（不依赖 three.js / DOM），可直接挂到 createMatch() 的对局事件上，也可单独驱动测试。
// 规则参考：docs/提示词_v4.md §8.2 + 2026 官方经济规则（docs/refs/buy/）：
//   - 每半场第 1 回合 800，上限 9000，半场换边重置 800 + 默认手枪 + 清空护甲
//   - 击杀 +200（归击杀者）；下包全攻方 +300；拆包者 +300；胜方全员 +3000
//   - 败方 1900 / 2400 / 2900（按团队连败 1 / 2 / 3+），胜方清零连败
//   - 败方存活但「攻方未下包」或「守方被爆能器引爆」只发 1000（保枪补偿，替代连败补偿）
//   - 加时每回合全员重置 5000（经济与装备重置）
//   - 护甲：轻甲 400(+25) / 重甲 1000(+50) / 再生甲 650(+25，脱战 7s 后 12/s 恢复，上限 25)
//   - 存活保留武器与剩余护甲；阵亡武器掉落可被任何人 F 拾取，护甲清空；新回合阵亡者补发标配
//   - 购买/退款仅限购买阶段、己方购买区、存活状态；可买武器与护甲；买错同回合可原价退款
import { ECONOMY, DAMAGE, RULES } from '../data/rules.js?v=277ed842';
import { WEAPONS, ARMORS, getWeapon } from '../data/weapons.js?v=26236046';
import { getAgent } from '../data/agents.js?v=8873bf1a';

const other = (t) => (t === 'team0' ? 'team1' : 'team0');
const SIDEARM_CATS = new Set(['sidearm']);
const PRIMARY_CATS = new Set(['smg', 'shotgun', 'rifle', 'sniper', 'machinegun']);

function findArmor(id) { return ARMORS.find(a => a.id === id) || null; }

export function createEconomy(opts = {}) {
  const match = opts.match || null;
  const mode = opts.mode || (match?.cfg?.mode) || 'unrated';
  const listeners = new Map();
  function on(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); return () => off(type, fn); }
  function off(type, fn) { const a = listeners.get(type); if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  function emit(type, payload) {
    const rec = { t: state.elapsed, type, ...payload };
    log.push(rec);
    if (log.length > 600) log.shift();
    const a = listeners.get(type);
    if (a) for (const fn of a.slice()) fn(payload, state);
  }

  const players = new Map();
  const drops = [];
  const log = [];
  let dropSeq = 1;

  const state = {
    phase: 'idle',          // idle | buy | live | planted | roundEnd | matchEnd
    round: 0,
    overtime: false,
    endgame: false,
    sides: { team0: 'attack', team1: 'defend' },
    elapsed: 0,
    halfResetPending: true,
    firstRound: true,
    plantedThisRound: false,
    defusedThisRound: false,
    plantTeam: null,
    roundSettled: false,
  };
  const lossStreak = { team0: 0, team1: 0 };

  // 每个玩家：credits / 武器槽 / 护甲 / 本回合购买记录（用于退款）
  const purchases = new Map();   // playerId -> [{ slot, id, price, prev }]
  const lastDamageAt = new Map(); // playerId -> elapsed

  function newPlayer(id, team) {
    players.set(id, {
      id, team, credits: ECONOMY.start,
      weapons: { melee: 'knife', sidearm: 'classic', primary: null },
      armor: { type: null, points: 0, max: 0, regen: false },
      agentId: null,
      skills: { c: 0, q: 0, e: 0 },
      alive: true,
    });
    purchases.set(id, []);
    lastDamageAt.set(id, -1e9);
    return players.get(id);
  }

  function syncPlayersFromMatch() {
    if (!match) return;
    players.clear();
    for (const p of match.players.values()) newPlayer(p.id, p.team);
  }
  if (match) syncPlayersFromMatch();
  else if (opts.players) for (const p of opts.players) newPlayer(p.id, p.team);
  else {
    for (let i = 1; i <= 5; i++) { newPlayer('t0_p' + i, 'team0'); newPlayer('t1_p' + i, 'team1'); }
  }

  function getPlayer(playerId) { return players.get(playerId) || null; }

  // S10：设置玩家所用特工（决定可购买的 C/Q/E 技能与免费招牌技能充能）
  function setAgentId(playerId, agentId) {
    const p = getPlayer(playerId);
    if (p) { p.agentId = agentId || null; resetRoundSkills(p); }
  }
  function defaultSkills(agentId) {
    const ag = agentId ? getAgent(agentId) : null;
    const skills = { c: 0, q: 0, e: 0 };
    if (!ag) { skills.e = 1; return skills; }
    for (const slot of ['c', 'q', 'e']) {
      const def = ag.skills && ag.skills[slot];
      if (def && !(def.cost > 0)) skills[slot] = def.charges || 1;
    }
    return skills;
  }
  // 半场 / 加时 / 决胜局：技能充能重置（免费招牌技能满充，付费技能清零）
  function resetRoundSkills(p) {
    p.skills = defaultSkills(p.agentId);
  }
  // 普通回合开始：官方规则下已购买但未使用的技能充能会保留；免费招牌技能每回合自动补满
  function refreshRoundSkills(p) {
    const ag = p.agentId ? getAgent(p.agentId) : null;
    if (!ag) { p.skills.e = 1; return; }
    for (const slot of ['c', 'q', 'e']) {
      const def = ag.skills && ag.skills[slot];
      if (!def) continue;
      if (!(def.cost > 0)) p.skills[slot] = def.charges || 1;
      else p.skills[slot] = Math.min(def.charges || 1, p.skills[slot] || 0);
    }
  }

  function addCredits(playerId, amount, reason = '') {
    const p = getPlayer(playerId);
    if (!p || !amount) return 0;
    const before = p.credits;
    p.credits = Math.max(0, Math.min(ECONOMY.max, p.credits + amount));
    const delta = p.credits - before;
    if (delta !== 0) emit('credits', { playerId, amount: delta, reason, credits: p.credits });
    return delta;
  }

  function setCredits(playerId, value, reason = 'reset') {
    const p = getPlayer(playerId);
    if (!p) return;
    const v = Math.max(0, Math.min(ECONOMY.max, value));
    const delta = v - p.credits;
    p.credits = v;
    emit('credits', { playerId, amount: delta, reason, credits: p.credits });
  }

  function resetLoadout(p) {
    p.weapons = { melee: 'knife', sidearm: 'classic', primary: null };
    p.armor = { type: null, points: 0, max: 0, regen: false };
  }

  function resetRoundPurchases() {
    for (const list of purchases.values()) list.length = 0;
  }

  // ─────────── 回合生命周期 ───────────
  function startMatch() {
    state.firstRound = true;
    state.halfResetPending = true;
    state.elapsed = 0;
    lossStreak.team0 = 0; lossStreak.team1 = 0;
    drops.length = 0;
    for (const p of players.values()) {
      p.weapons = { melee: 'knife', sidearm: 'classic', primary: null };
      p.armor = { type: null, points: 0, max: 0, regen: false };
      p.alive = true;
      p.credits = ECONOMY.start;
      resetRoundSkills(p);
      lastDamageAt.set(p.id, -1e9);
    }
    resetRoundPurchases();
  }

  function onRoundStart(payload = {}) {
    state.round = payload.round || state.round + 1;
    state.overtime = !!payload.overtime;
    state.endgame = !!payload.endgame;
    if (payload.sides) state.sides = { ...payload.sides };
    state.phase = 'buy';
    state.plantedThisRound = false;
    state.defusedThisRound = false;
    state.plantTeam = null;
    state.roundSettled = false;
    drops.length = 0;
    resetRoundPurchases();
    for (const p of players.values()) p.alive = true;
    const first = state.firstRound;
    const isOt = state.overtime;
    const isEndgame = state.endgame;
    if (first) {
      for (const p of players.values()) {
        resetLoadout(p); resetRoundSkills(p);
        p.credits = 0; setCredits(p.id, ECONOMY.start, 'matchStart'); p.alive = true;
        lastDamageAt.set(p.id, -1e9);
      }
      state.halfResetPending = false;
      state.firstRound = false;
    } else if (isOt || isEndgame) {
      // 加时每回合 / 决胜局：全员 5000，装备护甲与技能充能重置（不让上一回合滚雪球）
      for (const p of players.values()) {
        resetLoadout(p); resetRoundSkills(p);
        p.alive = true;
        setCredits(p.id, RULES.otCredits, isEndgame ? 'endgame' : 'overtime');
        lastDamageAt.set(p.id, -1e9);
      }
      state.halfResetPending = false;
    } else if (state.halfResetPending) {
      // 半场换边：800 / 默认手枪 / 清空护甲 / 清空连败 / 技能重置
      lossStreak.team0 = 0; lossStreak.team1 = 0;
      for (const p of players.values()) {
        resetLoadout(p); resetRoundSkills(p);
        p.alive = true;
        setCredits(p.id, ECONOMY.halfReset, 'halfReset');
        lastDamageAt.set(p.id, -1e9);
      }
      state.halfResetPending = false;
    } else {
      // 普通回合：保留已购买且未使用的技能充能，免费招牌技能自动补满
      for (const p of players.values()) refreshRoundSkills(p);
    }
    emit('roundStart', { round: state.round, overtime: state.overtime, endgame: state.endgame });
  }

  function onPhase(payload = {}) {
    if (!payload.phase) return;
    state.phase = payload.phase;
    if (payload.timer != null) state.timer = payload.timer;
    emit('phase', { phase: state.phase, round: state.round });
  }

  function onSideSwitch() {
    state.halfResetPending = true;
  }

  // ─────────── 击杀 / 下包 / 拆包 ───────────
  function onKill(payload = {}) {
    const victim = getPlayer(payload.playerId);
    if (!victim) return;
    victim.alive = false;
    const killerId = payload.killerId || payload.by || payload.attackerId || null;
    if (killerId && killerId !== victim.id) {
      const killer = getPlayer(killerId);
      if (killer && killer.team !== victim.team) addCredits(killerId, ECONOMY.kill, 'kill');
    }
    // 阵亡掉落：非默认武器全部落到地面，护甲清空
    const pos = payload.pos || payload.position || { x: 0, y: 0, z: 0 };
    const dropPos = { x: pos.x ?? 0, y: pos.y ?? 0, z: pos.z ?? 0 };
    if (victim.weapons.primary) {
      drops.push({ id: 'd' + (dropSeq++), weaponId: victim.weapons.primary, slot: 'primary', ownerId: victim.id, team: victim.team, pos: { ...dropPos } });
    }
    if (victim.weapons.sidearm && victim.weapons.sidearm !== 'classic') {
      drops.push({ id: 'd' + (dropSeq++), weaponId: victim.weapons.sidearm, slot: 'sidearm', ownerId: victim.id, team: victim.team, pos: { ...dropPos } });
    }
    resetLoadout(victim);
    lastDamageAt.set(victim.id, -1e9);
    emit('death', { playerId: victim.id, killerId, drops: drops.filter(d => d.ownerId === victim.id).map(d => ({ ...d })) });
  }

  function onPlanted(payload = {}) {
    if (state.plantedThisRound) return;
    state.plantedThisRound = true;
    const planter = getPlayer(payload.playerId);
    const atkTeam = planter ? planter.team : state.sides.team0 === 'attack' ? 'team0' : 'team1';
    state.plantTeam = atkTeam;
    for (const p of players.values()) if (p.team === atkTeam) addCredits(p.id, ECONOMY.plant, 'plant');
    emit('plantReward', { playerId: payload.playerId, team: atkTeam, amount: ECONOMY.plant });
  }

  function onDefused(payload = {}) {
    if (state.defusedThisRound) return;
    state.defusedThisRound = true;
    // 官方信用点表：拆包不加信用点（拆包者获得 1 点终极点数，由对局层结算）
    if (ECONOMY.defuse > 0) addCredits(payload.playerId, ECONOMY.defuse, 'defuse');
    emit('defuseReward', { playerId: payload.playerId, amount: ECONOMY.defuse });
  }

  // ─────────── 回合结算 ───────────
  function settleRound({ winner, reason, round, overtime = false, endgame = state.endgame }) {
    if (state.roundSettled) return null;
    state.roundSettled = true;
    state.phase = 'roundEnd';
    if (!winner) return null;
    const loser = other(winner);
    const out = { round, winner, loser, reason, overtime, endgame, rewards: [] };
    if (overtime || endgame) {
      // 加时每回合 / 决胜局开局已统一发 5000 并重置装备，不再叠加常规胜败奖励
      emit('roundSettled', out);
      return out;
    }
    if (mode === 'swift') {
      // 官方极速模式经济表：第 2 回合 +2400（首回合胜者额外 +600）；第 3/4 回合 +4250；无连败补偿
      lossStreak[winner] = 0; lossStreak[loser] = 0;
      const half = match?.cfg?.half || RULES.swiftHalfRounds || 4;
      const rih = ((round - 1) % half) + 1;
      for (const p of players.values()) {
        let amount = 0, kind = 'swift_none';
        if (rih === 1) { const wonFirst = p.team === winner; amount = wonFirst ? 3000 : 2400; kind = wonFirst ? 'swift_win' : 'swift_loss'; }
        else if (rih === 2 || rih === 3) { amount = 4250; kind = 'swift_flat'; }
        const added = addCredits(p.id, amount, kind);
        out.rewards.push({ playerId: p.id, team: p.team, kind, amount: added, credits: p.credits });
      }
      out.lossStreak = { ...lossStreak };
      emit('roundSettled', out);
      return out;
    }
    lossStreak[winner] = 0;
    lossStreak[loser] = Math.min(3, (lossStreak[loser] || 0) + 1);
    const lossBase = ECONOMY.lossStreak[Math.min(3, Math.max(1, lossStreak[loser])) - 1];

    for (const p of players.values()) {
      let amount = 0, kind = '';
      if (p.team === winner) {
        amount = ECONOMY.win; kind = 'win';
      } else {
        const isAtk = state.plantTeam ? p.team === state.plantTeam : (state.sides[p.team] === 'attack');
        // 官方保枪规则：攻方存活且本回合未下包 / 守方存活且爆能器引爆 → 只发 1000（不含连败补偿）
        const saved = p.alive && ((isAtk && !state.plantedThisRound) || (!isAtk && reason === 'detonation'));
        if (saved) { amount = 1000; kind = 'loss_save'; }
        else { amount = lossBase; kind = 'loss'; }
      }
      const added = addCredits(p.id, amount, kind);
      out.rewards.push({ playerId: p.id, team: p.team, kind, amount: added, credits: p.credits });
    }
    out.lossStreak = { ...lossStreak };
    emit('roundSettled', out);
    return out;
  }

  function onRoundEnd(payload = {}) {
    return settleRound({
      winner: payload.winner, reason: payload.reason, round: payload.round ?? state.round,
      overtime: payload.overtime ?? !!state.overtime, endgame: payload.endgame ?? state.endgame,
    });
  }

  // ─────────── 购买 / 退款 ───────────
  function buyPhaseActive() { return state.phase === 'buy'; }

  function resolveItem(itemId, playerId = null) {
    const sm = /^skill:([cqe])$/.exec(String(itemId || ''));
    if (sm) {
      const p = playerId ? getPlayer(playerId) : null;
      const ag = p && p.agentId ? getAgent(p.agentId) : null;
      const slot = sm[1];
      const def = ag && ag.skills ? ag.skills[slot] : null;
      if (!def || !(def.cost > 0)) return null;
      return { kind: 'skill', slot: 'skill:' + slot, skillSlot: slot, id: 'skill:' + slot, price: def.cost, name: def.name, maxCharges: def.charges || 1, data: def };
    }
    const w = getWeapon(itemId);
    if (w && w.category !== 'melee') {
      if (w.category === 'sidearm') return { kind: 'weapon', slot: 'sidearm', id: w.id, price: w.price, name: w.name, data: w };
      if (PRIMARY_CATS.has(w.category)) return { kind: 'weapon', slot: 'primary', id: w.id, price: w.price, name: w.name, data: w };
      return null;
    }
    const a = findArmor(itemId);
    if (a) return { kind: 'armor', slot: 'armor', id: a.id, price: a.price, name: a.name, data: a };
    return null;
  }

  function canBuy(playerId, itemId, opts = {}) {
    const p = getPlayer(playerId);
    const item = resolveItem(itemId, playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    if (!item) return { ok: false, reason: 'no_item' };
    if (!buyPhaseActive()) return { ok: false, reason: 'not_buy_phase' };
    if (opts.inBuyZone === false) return { ok: false, reason: 'outside_buy_zone' };
    if (!p.alive) return { ok: false, reason: 'dead' };
    if (item.kind === 'weapon' && p.weapons[item.slot] === item.id) return { ok: false, reason: 'already_owned' };
    if (item.kind === 'armor' && p.armor.type === item.id && p.armor.points >= p.armor.max) return { ok: false, reason: 'already_owned' };
    if (item.kind === 'skill' && (p.skills[item.skillSlot] || 0) >= item.maxCharges) return { ok: false, reason: 'max_charges' };
    if (p.credits < item.price) return { ok: false, reason: 'no_credits', need: item.price, credits: p.credits };
    return { ok: true, item };
  }

  function refundRecord(playerId, idx) {
    const p = getPlayer(playerId); const list = purchases.get(playerId);
    if (!p || !list || idx < 0 || idx >= list.length) return null;
    const rec = list.splice(idx, 1)[0];
    if (rec.slot === 'armor') p.armor = { ...rec.prev };
    else if (String(rec.slot).startsWith('skill:')) {
      const sk = rec.slot.slice(6);
      p.skills[sk] = Math.max(0, (p.skills[sk] || 0) - 1);
    } else p.weapons[rec.slot] = rec.prev;
    addCredits(playerId, rec.price, 'refund');
    emit('refunded', { playerId, itemId: rec.id, amount: rec.price, credits: p.credits });
    return rec;
  }

  function buy(playerId, itemId, opts = {}) {
    const check = canBuy(playerId, itemId, opts);
    if (!check.ok) return check;
    const p = getPlayer(playerId);
    const item = check.item;
    const list = purchases.get(playerId) || [];
    // 同槽位已在本回合买过别的 → 先自动原价退掉那笔（保持 prev 始终是“进入购买阶段时”的状态）
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].slot === item.slot && item.kind !== 'skill') refundRecord(playerId, i);
    }
    let prev;
    if (item.kind === 'armor') {
      prev = { ...p.armor };
      p.armor = { type: item.id, points: item.data.shield, max: item.data.shield, regen: !!item.data.regen };
      lastDamageAt.set(playerId, -1e9);
    } else if (item.kind === 'skill') {
      prev = null;
      p.skills[item.skillSlot] = (p.skills[item.skillSlot] || 0) + 1;
    } else {
      prev = p.weapons[item.slot];
      p.weapons[item.slot] = item.id;
    }
    p.credits = Math.max(0, p.credits - item.price);
    list.push({ slot: item.slot, id: item.id, price: item.price, prev, round: state.round });
    purchases.set(playerId, list);
    emit('bought', { playerId, itemId: item.id, slot: item.slot, price: item.price, credits: p.credits });
    return { ok: true, item, credits: p.credits };
  }

  function refund(playerId, itemId, opts = {}) {
    const p = getPlayer(playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    if (!buyPhaseActive()) return { ok: false, reason: 'not_buy_phase' };
    if (opts.inBuyZone === false) return { ok: false, reason: 'outside_buy_zone' };
    if (!p.alive) return { ok: false, reason: 'dead' };
    const list = purchases.get(playerId) || [];
    for (let i = list.length - 1; i >= 0; i--) {
      if (!itemId || list[i].id === itemId || (itemId === 'armor' && list[i].slot === 'armor')) {
        const rec = refundRecord(playerId, i);
        return { ok: true, refunded: rec.id, slot: rec.slot, amount: rec.price, credits: p.credits };
      }
    }
    return { ok: false, reason: 'not_purchased_this_round' };
  }

  // ─────────── 护甲 / 再生甲 / 伤害 ───────────
  /** 护甲吸收伤害，返回 { absorbed, remaining }；会重置再生甲脱战计时 */
  function absorbDamage(playerId, amount) {
    const p = getPlayer(playerId);
    if (!p || amount <= 0) return { absorbed: 0, remaining: amount };
    const a = p.armor;
    if (a.points <= 0) return { absorbed: 0, remaining: amount };
    const absorbed = Math.min(a.points, amount);
    a.points -= absorbed;
    lastDamageAt.set(playerId, state.elapsed);
    emit('armor', { playerId, absorbed, points: a.points, type: a.type });
    return { absorbed, remaining: amount - absorbed };
  }

  /** 每帧推进再生甲恢复：脱战 DAMAGE.regenDelay 秒后按 regenRate/s 回满上限 */
  function tick(dt, opts = {}) {
    state.elapsed += dt;
    if (state.phase !== 'live' && state.phase !== 'planted' && state.phase !== 'buy') return state;
    if (opts.allowRegen === false) return state;
    for (const p of players.values()) {
      if (!p.alive) continue;
      const a = p.armor;
      if (!a.regen || a.points >= a.max || a.max <= 0) continue;
      if (state.elapsed - lastDamageAt.get(p.id) >= DAMAGE.regenDelay) {
        a.points = Math.min(a.max, a.points + DAMAGE.regenRate * dt);
      }
    }
    return state;
  }

  // ─────────── 掉落 / 拾取 / 主动丢弃 ───────────
  function dropOwn(playerId, slot, pos = { x: 0, y: 0, z: 0 }) {
    const p = getPlayer(playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    if (!p.alive) return { ok: false, reason: 'dead' };
    if (slot !== 'primary' && slot !== 'sidearm') return { ok: false, reason: 'bad_slot' };
    const wid = p.weapons[slot];
    if (!wid || (slot === 'sidearm' && wid === 'classic')) return { ok: false, reason: 'nothing_to_drop' };
    const drop = { id: 'd' + (dropSeq++), weaponId: wid, slot, ownerId: playerId, team: p.team, pos: { x: pos.x ?? 0, y: pos.y ?? 0, z: pos.z ?? 0 } };
    drops.push(drop);
    p.weapons[slot] = slot === 'sidearm' ? 'classic' : null;
    emit('dropped', { playerId, slot, weaponId: wid, dropId: drop.id });
    return { ok: true, drop: { ...drop } };
  }

  function findNearbyDrop(playerId, pos, radius = 1.5) {
    const p = getPlayer(playerId); if (!p || !p.alive) return null;
    let best = null, bestD = radius * radius;
    for (const d of drops) {
      const dx = d.pos.x - pos.x, dy = d.pos.y - pos.y, dz = d.pos.z - pos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= bestD) { bestD = d2; best = d; }
    }
    return best ? { ...best } : null;
  }

  function pickup(playerId, dropId, opts = {}) {
    const p = getPlayer(playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    if (!p.alive) return { ok: false, reason: 'dead' };
    if (opts.inBuyZone === false && opts.requireLive !== false && (state.phase === 'live' || state.phase === 'planted')) { /* distance handled by caller */ }
    if (opts.maxDist != null && opts.pos && opts.drop) { /* optional helper not used */ }
    const idx = drops.findIndex(d => d.id === dropId);
    if (idx < 0) return { ok: false, reason: 'no_drop' };
    const d = drops[idx];
    if (opts.pos && d.pos) {
      const dx = d.pos.x - opts.pos.x, dz = d.pos.z - opts.pos.z, dy = d.pos.y - opts.pos.y;
      if (Math.hypot(dx, dy, dz) > (opts.radius ?? 1.8)) return { ok: false, reason: 'too_far' };
    }
    drops.splice(idx, 1);
    const old = p.weapons[d.slot];
    // 换枪：旧枪（非默认）掉到原地，双方都可以再捡
    if (old && !(d.slot === 'sidearm' && old === 'classic') && old !== d.weaponId) {
      drops.push({ id: 'd' + (dropSeq++), weaponId: old, slot: d.slot, ownerId: playerId, team: p.team, pos: { ...d.pos } });
    }
    p.weapons[d.slot] = d.weaponId;
    emit('picked', { playerId, weaponId: d.weaponId, slot: d.slot, dropId });
    return { ok: true, weaponId: d.weaponId, slot: d.slot };
  }

  // 便于 UI / 测试读取的快照
  function snapshot(playerId) {
    const p = playerId ? getPlayer(playerId) : null;
    const pSnap = (x) => ({
      id: x.id, team: x.team, credits: x.credits, alive: x.alive,
      weapons: { ...x.weapons }, armor: { ...x.armor }, agentId: x.agentId, skills: { ...x.skills }, purchases: (purchases.get(x.id) || []).map(r => ({ ...r })),
    });
    return {
      phase: state.phase, round: state.round, overtime: state.overtime, endgame: state.endgame, sides: { ...state.sides },
      lossStreak: { ...lossStreak }, plantedThisRound: state.plantedThisRound,
      drops: drops.map(d => ({ ...d, pos: { ...d.pos } })),
      player: p ? pSnap(p) : null,
      players: p ? null : [...players.values()].map(pSnap),
    };
  }

  // ─────────── 绑定对局事件 ───────────
  let offMatch = null;
  function attachMatch(m) {
    if (offMatch) offMatch();
    syncPlayersFromMatch();
    const unsubs = [
      m.on('roundStart', (pl) => onRoundStart(pl)),
      m.on('phase', (pl) => onPhase(pl)),
      m.on('sideSwitch', () => onSideSwitch()),
      m.on('playerKilled', (pl) => onKill(pl)),
      m.on('spikePlanted', (pl) => onPlanted(pl)),
      m.on('spikeDefused', (pl) => onDefused(pl)),
      m.on('roundEnd', (pl) => onRoundEnd(pl)),
      m.on('matchEnd', () => { state.phase = 'matchEnd'; }),
    ];
    offMatch = () => unsubs.forEach(u => u());
    return m;
  }
  if (match) attachMatch(match);

  return {
    state, players, drops, log, lossStreak,
    startMatch, attachMatch,
    on, off,
    getPlayer, addCredits, setCredits, setAgentId,
    getPurchases(playerId) { return (purchases.get(playerId) || []).map(r => ({ ...r })); },
    tick, absorbDamage,
    buy, canBuy, refund,
    dropOwn, pickup, findNearbyDrop,
    snapshot,
    // 直接驱动（测试 / 独立模式）
    _beginRound(payload) { onRoundStart(payload); },
    _beginRoundEnd(payload) { return onRoundEnd(payload); },
    _onKill(payload) { onKill(payload); },
    _onPlanted(payload) { onPlanted(payload); },
    _onDefused(payload) { onDefused(payload); },
    _sideSwitch() { onSideSwitch(); },
  };
}

// UI 分组：官方四栏（佩枪 / 冲锋枪+霰弹枪 / 步枪+狙击+机枪 / 护甲）
export const BUY_COLUMNS = [
  {
    id: 'sidearm', title: '佩枪', en: 'SIDEARMS',
    groups: [{ title: '佩枪', ids: ['classic', 'shorty', 'frenzy', 'ghost', 'tracer', 'sheriff'] }],
  },
  {
    id: 'smg', title: '冲锋枪', en: 'SMGS',
    groups: [
      { title: '冲锋枪', ids: ['stinger', 'spectre'] },
      { title: '霰弹枪', ids: ['bucky', 'judge'] },
    ],
  },
  {
    id: 'rifle', title: '步枪', en: 'RIFLES',
    groups: [{ title: '步枪', ids: ['bulldog', 'guardian', 'phantom', 'vandal', 'feral'] }],
  },
  {
    id: 'sniper', title: '狙击枪', en: 'SNIPERS',
    groups: [
      { title: '狙击枪', ids: ['marshal', 'outlaw', 'operator'] },
      { title: '机枪', ids: ['ares', 'odin'] },
    ],
  },
  {
    id: 'armor', title: '防护', en: 'DEFENSE',
    groups: [{ title: '防护', ids: ['light', 'regen', 'heavy'] }],
  },
];

// 经济规则速查（UI / 文档用）
export const ECONOMY_NOTES = {
  start: ECONOMY.start, max: ECONOMY.max, kill: ECONOMY.kill, plant: ECONOMY.plant, defuse: ECONOMY.defuse,
  win: ECONOMY.win, lossStreak: ECONOMY.lossStreak, saveOnLoss: 1000, overtime: 5000,
};
