// S16.27 特工技能「一技能一实现」：30 特工 × C/Q/E/X = 120 个技能全部独立编写。
// 与旧版「按键即范围结算」不同：统一走真实运行时——
//   proj() 生成有初速/重力/弹跳/撞墙的投掷物，落点由 bot.js 运行时结算二次爆发与残留区；
//   device() 生成带 AI 的装置/召唤物（陷阱触发、炮台点射、摄像头侦察、猎手追踪）；
//   wall/smoke/zone 产生真正参与视线、子弹、移动碰撞与逐帧 Tick 的世界效果；
//   blast() 处理瞬发范围爆发；selfFx() 处理自身强化与位移。
// 每条效果仍带 fx='<agentId>.<slot>'，由 src/ui/skill-fx-per.js 逐技能建模并在落点/持续阶段渲染。

const fwdOf = (E) => ({ x: -Math.sin(E.actor.yaw || 0), z: -Math.cos(E.actor.yaw || 0) });

/** 发射一枚真实弹道投掷物；S16.29：opts.altKind==='lob' 时按官方辅助射击改为轻抛（8m 内 / 低速 / 高抛物线） */
function proj(E, o = {}) {
  const a = E.actor, sx = a.pos.x, sy = (a.pos.y || 0) + 1.45, sz = a.pos.z;
  let tx = o.x ?? E.point.x, ty = o.y ?? E.point.y ?? 0.8, tz = o.z ?? E.point.z;
  const lob = E.opts.alt && E.opts.altKind === 'lob';
  if (lob) {
    const ldx = tx - sx, ldz = tz - sz, lh = Math.hypot(ldx, ldz), maxL = 8.0;
    if (lh > maxL) { tx = sx + ldx / lh * maxL; tz = sz + ldz / lh * maxL; ty = Math.min(ty, 0.25); }
  }
  const dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const horiz = Math.hypot(dx, dz);
  const speed = o.speed ?? 22;
  // 轻抛：飞行更久（1.05s 以上、水平速度约为普通 1/3），保证在 8m 目标点形成高抛物线
  const time = Math.max(0.18, o.time ?? (lob ? Math.max(1.05, horiz / (speed * 0.34)) : Math.max(0.22, horiz / speed)));
  const gravity = o.gravity ?? 9.8;
  const vx = dx / time, vz = dz / time;
  const vy = dy / time + 0.5 * gravity * time;
  E.fx({
    kind: 'projectile', x: sx, y: sy, z: sz, vx, vy, vz, gravity,
    radius: 0.22, duration: o.duration ?? (o.airburst ? time + 0.02 : 4.2),
    bounce: o.bounce ?? 0, maxBounces: o.maxBounces ?? 0, bounceUp: o.bounceUp ?? 0.42,
    restY: o.restY ?? 0.12, yaw: a.yaw || 0, lob,
    payload: o.payload || {}, impactFx: ('impactFx' in o) ? o.impactFx : 'explosive', style: o.style || 'throw',
  });
  return { x: tx, y: ty, z: tz, time };
}

/** 瞬发落点爆发：直接结算范围伤害/状态，并用该技能专属特效 builder 画落点模型 */
function blast(E, x, z, o = {}) {
  const r = o.radius || 3, y = o.y ?? E.point?.y ?? 0;
  E.fx({ kind: o.fxKind || 'explosive', x, y, z, radius: r, duration: o.fxDur || 0.55, harmful: (o.damage || 0) > 0 });
  for (const e of E.near(x, z, r)) {
    if (o.los && !E.los(E.actor, e)) continue;
    if (o.damage) E.deal(e, o.damage, { zone: o.zone || 'body' });
    for (const [st, dur] of (o.statuses || [])) E.st(e, st, dur);
  }
  if (o.heal) E.heal(E.actor, o.heal);
  if (o.zone) E.fx({ kind: 'zone', radius: o.zone.radius || r, duration: o.zone.duration || 5, dps: o.zone.dps || 10, harmful: true, x, y, z, zoneStatus: o.zone.status || null, zoneStatusDur: o.zone.statusDur || 1.2 });
  if (o.smoke) E.fx({ kind: 'smoke', radius: o.smoke.radius || r, duration: o.smoke.duration || 12, blocksVision: true, x, y: o.smoke.y ?? y, z });
  return y;
}

/** 瞬发闪光：只致盲面向爆点且在视野内的敌人 */
function flash(E, o = {}) {
  const x = o.x ?? E.point.x, z = o.z ?? E.point.z, y = o.y ?? E.point.y ?? 0, r = o.radius || 24;
  E.fx({ kind: 'flash', x, y, z, radius: r, duration: 0.48, visual: true });
  for (const e of E.enemies) {
    if (o.range && !E.inCone(e, o.range, o.cos ?? -0.25)) continue;
    if (Math.hypot(e.pos.x - x, e.pos.z - z) > r * 1.35) continue;
    if (o.los !== false && !E.los(E.actor, e)) continue;
    E.st(e, 'blinded', o.dur || 1.8);
  }
}

function smoke(E, radius, duration, o = {}) {
  E.fx({ kind: 'smoke', x: o.x ?? E.point.x, y: o.y ?? E.point.y ?? 0, z: o.z ?? E.point.z, radius, duration, blocksVision: true, ...o });
}
function zone(E, radius, duration, dps, o = {}) {
  E.fx({ kind: 'zone', x: o.x ?? E.point.x, y: o.y ?? E.point.y ?? 0, z: o.z ?? E.point.z, radius, duration, dps, harmful: dps > 0, ...o });
}
function wall(E, o = {}) {
  const yaw = o.yaw ?? E.actor.yaw ?? 0, f = fwdOf(E), len = o.length || 9;
  const x = o.x ?? (E.actor.pos.x + f.x * ((o.offset ?? 0.8) + len / 2));
  const z = o.z ?? (E.actor.pos.z + f.z * ((o.offset ?? 0.8) + len / 2));
  E.fx({ kind: 'wall', x, y: o.y ?? E.actor.pos.y ?? 0, z, radius: 1.5, duration: o.duration || 12, blocksLOS: o.blocksLOS !== false, blocksMove: o.blocksMove !== false, blocksBullets: o.blocksBullets !== false, length: len, yaw, ...o });
  return { x, z, yaw, len };
}
/** 装置/召唤物：deviceMode: trap/alarm/sensor/camera/recon/turret/hunter/pet/roamer */
function device(E, o = {}) {
  const x = o.x ?? E.point.x, z = o.z ?? E.point.z, tr = o.triggerRadius ?? o.radius ?? 3;
  E.fx({
    kind: o.kind || 'device', device: o.device || 'device', deviceMode: o.mode || 'trap',
    x, y: o.y ?? E.point.y ?? 0, z, radius: tr, triggerRadius: tr, duration: o.duration || 24,
    speed: o.speed, detectRadius: o.detectRadius, effectRadius: o.effectRadius || o.radius || 4,
    fireInterval: o.fireInterval, turretDamage: o.turretDamage, turretSlow: o.turretSlow,
    pulseInterval: o.pulseInterval, revealDur: o.revealDur, triggerLinger: o.triggerLinger,
    style: o.style || o.device || 'device', payload: o.payload || {}, yaw: E.actor.yaw || 0,
  });
}
function selfFx(E, o = {}) {
  if (o.launch) E.launch(o.launch);
  if (o.shift) {
    const fromX = E.actor.pos.x, fromZ = E.actor.pos.z;
    E.shift(o.shift, { type: o.moveType || 'dash' });
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.55, fromX, fromZ, toX: E.actor.pos.x, toZ: E.actor.pos.z });
  }
  for (const [st, dur] of (o.statuses || [])) E.st(E.actor, st, dur);
  if (o.heal) E.heal(E.actor, o.heal);
  E.fx({ kind: o.fxKind || 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: o.radius || 2.0, duration: o.fxDur || 1.6, targetId: E.actor.id ?? null, ...(o.fx || {}) });
}
function locate(E) { // 治疗目标：优先设为受伤友军，否则自己
  return E.opts.target || E.opts.healAlly || E.allies.find(a => a.alive && a !== E.actor && a.hp < 95) || E.actor;
}

export const SKILL_IMPLS = {
  // ══════════════════════════════ 捷风 Jett ══════════════════════════════
  'jett.c': (E) => { // 瞬云：可弯曲弹道的烟雾弹；再次按 C（官方按住激活）使飞行中的烟团转向准星
    if (E.opts.recast && E.opts.ctrlAction === 'steer') {
      E.steerOwnEffects(E.point.x, E.point.z);
      return;
    }
    proj(E, { speed: 24, gravity: 4.5, payload: { radius: 4.2, requiresLos: false, spawn: [{ kind: 'smoke', radius: 4.0, duration: 2.6, blocksVision: true }] }, impactFx: 'smoke', style: 'cloudburst' });
  },
  'jett.q': (E) => { // 凌空：垂直上升气流，无水平位移，可空中漂移
    selfFx(E, { launch: 10.5, statuses: [['hastened', 0.55]], fxKind: 'trail', fx: { fromX: E.actor.pos.x, fromZ: E.actor.pos.z, toX: E.actor.pos.x, toZ: E.actor.pos.z, style: 'updraft' }, radius: 0.9 });
  },
  'jett.e': (E) => { // 逐风：准备 1 秒后 7.5 秒窗口内二段冲刺 11m
    const fromX = E.actor.pos.x, fromZ = E.actor.pos.z;
    E.shift(11, { dist: 11 });
    E.st(E.actor, 'hastened', 0.4);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.55, fromX, fromZ, toX: E.actor.pos.x, toZ: E.actor.pos.z });
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.3, duration: 0.6, targetId: E.actor.id ?? null });
  },
  'jett.x': (E) => { // 飓刃：飞刀依次投掷；S16.29 辅助射击＝扇形掷出所有剩余飞刀（不触发击败刷新）
    const fan = !!E.opts.alt;
    E.fx({ kind: 'explosive', x: E.actor.pos.x, y: (E.actor.pos.y || 0) + 1.2, z: E.actor.pos.z, radius: 2.4, duration: 0.5, blades: 5, fan });
    E.st(E.actor, 'hastened', 4.0);
    if (fan) {
      // 五把飞刀同时向 ±0.36rad 扇形展开，落点沿扇形弧线排开
      const f = fwdOf(E), baseAng = Math.atan2(f.z, f.x);
      for (let i = 0; i < 5; i++) {
        const ang = baseAng + (i - 2) * 0.18, d = 12;
        proj(E, { speed: 46, gravity: 0.2, time: 0.30, y: 1.2 + (i - 2) * 0.08, x: E.actor.pos.x + Math.cos(ang) * d, z: E.actor.pos.z + Math.sin(ang) * d, payload: { radius: 0.85, damage: 45, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', style: 'blade' });
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * 0.09;
        proj(E, { speed: 42, gravity: 0.4, time: 0.34, y: 1.2 + Math.sin(a) * 4, x: E.point.x + Math.cos(a) * 5, z: E.point.z + Math.sin(a) * 5, payload: { radius: 0.7, damage: i === 0 ? 50 : 38, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', style: 'blade' });
      }
    }
  },

  // ══════════════════════════════ 不死鸟 Phoenix ══════════════════════════════
  'phoenix.c': (E) => { // 火冒三丈：可弯曲火焰墙
    const yaw = E.actor.yaw || 0, len = 12, f = fwdOf(E);
    const cx = E.actor.pos.x + f.x * (0.8 + len / 2), cz = E.actor.pos.z + f.z * (0.8 + len / 2);
    wall(E, { x: cx, z: cz, yaw, length: len, duration: 8, blocksLOS: true, blocksMove: false, blocksBullets: false, harmful: true, dps: 10, zoneStatus: 'vulnerable', style: 'blazeWall' });
    for (const e of E.near(cx, cz, len / 2 + 1.2)) {
      const rx = e.pos.x - cx, rz = e.pos.z - cz;
      const across = Math.abs(rx * Math.sin(yaw) + rz * Math.cos(yaw));
      if (across <= 1.4) E.st(e, 'slowed', 1.2);
    }
  },
  'phoenix.q': (E) => { // 火热手感：火球落地生成扩散火池
    proj(E, { speed: 21, gravity: 9.8, payload: { radius: 4.5, requiresLos: false, spawn: [{ kind: 'zone', radius: 4.5, duration: 4.0, dps: 24, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 1.0 }], impactFx: 'zone' }, impactFx: 'zone', style: 'fireball' });
    E.heal(E.actor, 12);
  },
  'phoenix.e': (E) => { // 闪光曲球：普通＝左曲球，辅助射击＝右曲球（官方两段弧线）
    const side = E.opts.alt ? 1 : -1, yaw = E.actor.yaw || 0;
    proj(E, { speed: 21, gravity: 6.5, time: 0.55, x: E.point.x + Math.cos(yaw) * 2.2 * side, z: E.point.z - Math.sin(yaw) * 2.2 * side, payload: { radius: 18, flashRadius: 18, blindDur: 1.5, requiresLos: true, impactFx: 'flash', flashFacing: true }, impactFx: 'flash', style: 'curveball' });
  },
  'phoenix.x': (E) => { // 再火一回：阵亡/结束返回标记复活
    const dead = E.allies.find(a => a.alive === false) || (E.opts.reviveSelf ? E.actor : null);
    E.st(E.actor, 'invulnerable', 1.2);
    if (dead) { E.revive(dead); E.st(dead, 'invulnerable', 1.0); }
    else E.heal(E.actor, 20);
    E.fx({ kind: 'resurrect', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.6, duration: 1.6, targetId: dead?.id ?? E.actor.id ?? null, style: 'rebirth' });
  },

  // ══════════════════════════════ 雷兹 Raze ══════════════════════════════
  'raze.c': (E) => { // 花车巡游：追踪敌人爆炸的 Boom Bot
    device(E, { device: 'boombot', mode: 'hunter', duration: 10, speed: 6.0, radius: 7, triggerRadius: 1.5, effectRadius: 5.5, style: 'boombot',
      payload: { damage: 55, status: 'slowed', statusDur: 1.0, requiresLos: false, impactFx: 'explosive' } });
  },
  'raze.q': (E) => { // 惊喜翻腾：首次掷出并粘附炸药包，5 秒窗口内再次按 Q 引爆（弹起自己并伤害周围）
    if (!E.opts.recast) {
      proj(E, { speed: 18, gravity: 9.0, bounce: 1, maxBounces: 1, duration: 1.6,
        payload: { radius: 0.4, requiresLos: false, spawn: [{ kind: 'device', deviceMode: 'none', device: 'satchel', duration: 5.0, radius: 0.7, style: 'blastPack', y: 0.15 }] },
        impactFx: null, style: 'blastPack' });
      return;
    }
    const p = E.opts.anchorPoint || E.point;
    blast(E, p.x, p.z, { radius: 3.4, damage: 35, statuses: [['slowed', 1.2]], fxKind: 'explosive', fxDur: 0.55, y: 0 });
    if (Math.hypot(E.actor.pos.x - p.x, E.actor.pos.z - p.z) <= 5.2) { E.launch(5.2); E.st(E.actor, 'hastened', 0.8); }
    E.fx({ kind: 'explosive', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 2.6, duration: 0.45 });
  },
  'raze.e': (E) => { // 彩雷飞溅：先爆一次再散出 4 枚子雷；轻抛时子雷围绕轻抛落点散开
    let tx = E.point.x, tz = E.point.z;
    if (E.opts.alt && E.opts.altKind === 'lob') {
      const dx = tx - E.actor.pos.x, dz = tz - E.actor.pos.z, d = Math.hypot(dx, dz);
      if (d > 8) { tx = E.actor.pos.x + dx / d * 8; tz = E.actor.pos.z + dz / d * 8; }
    }
    const base = { x: tx, z: tz };
    proj(E, { speed: 20, gravity: 9.8, x: tx, z: tz, payload: { radius: 4.3, damage: 40, requiresLos: false, impactFx: 'explosive',
      spawn: [1, 2, 3, 4].map(i => ({ kind: 'projectile', x: base.x + Math.cos(i * 1.57) * 2.4, y: 0.8, z: base.z + Math.sin(i * 1.57) * 2.4, vx: Math.cos(i * 1.57) * 2.2, vy: 3.4, vz: Math.sin(i * 1.57) * 2.2, gravity: 9.8, radius: 0.2, duration: 0.8, remaining: 0.8, payload: { radius: 2.3, damage: 22, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', bounce: 0 })) }, impactFx: 'explosive', style: 'clusterNade' });
  },
  'raze.x': (E) => { // 晚安焰火：火箭大范围爆炸
    proj(E, { speed: 36, gravity: 1.2, time: 0.42, payload: { radius: 6.4, damage: 90, status: 'vulnerable', statusDur: 2.0, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', style: 'bigBoom' });
    E.st(E.actor, 'hastened', 0.6);
  },

  // ══════════════════════════════ 芮娜 Reyna ══════════════════════════════
  'reyna.c': (E) => { // 睥睨：可被击碎的眼球，面向者致盲
    proj(E, { speed: 20, gravity: 3.0, time: 0.5, payload: { radius: 18, flashRadius: 18, blindDur: 1.8, requiresLos: true, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'leer' });
  },
  'reyna.q': (E) => { // 噬尽：持续回血并短暂加速
    selfFx(E, { statuses: [['hastened', 2.6], ['stimmed', 2.0]], heal: 70, fxKind: 'heal', fxDur: 1.8, radius: 1.5 });
  },
  'reyna.e': (E) => { // 逐散：吞噬魂珠进入无形（2s 无敌加速），官方没有位移；再次激活可提前取消
    if (E.opts.recast && E.opts.ctrlAction === 'cancel') {
      E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.6, duration: 0.4, targetId: E.actor.id ?? null, style: 'dismissEnd', ended: true });
      return;
    }
    E.st(E.actor, 'invulnerable', 2.0); E.st(E.actor, 'hastened', 2.0);
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.8, duration: 1.6, targetId: E.actor.id ?? null, style: 'dismiss', intangible: true });
  },
  'reyna.x': (E) => { // 女皇旨令：12 秒强化射速/移速
    selfFx(E, { statuses: [['stimmed', 12], ['hastened', 12]], fxKind: 'buff', fxDur: 2.0, radius: 2.2, fx: { buff: 'empress' } });
  },

  // ══════════════════════════════ 夜露 Yoru ══════════════════════════════
  'yoru.c': (E) => { // 出其不意：普通＝带脚步声假身向前跑；辅助射击＝在当前位置放置静止诱饵
    const f = fwdOf(E), still = !!E.opts.alt;
    const ax = E.actor.pos.x, az = E.actor.pos.z;
    device(E, { device: 'decoy', mode: still ? 'trap' : 'roamer', duration: 5.0, speed: still ? 0 : 5.0, radius: still ? 8 : 10, triggerRadius: 2.2, effectRadius: 6.5, style: 'footstepDecoy', x: ax, z: az,
      payload: { flashRadius: 8, blindDur: 1.2, status: 'revealed', statusDur: 1.5, requiresLos: true, impactFx: 'flash' } });
    E.fx({ kind: 'recon', x: ax + f.x * (still ? 0 : 6), y: 1.0, z: az + f.z * (still ? 0 : 6), radius: 8, duration: 2.2, visual: true, decoy: true });
  },
  'yoru.q': (E) => { // 攻其不备：碰墙反弹后引爆闪光
    proj(E, { speed: 27, gravity: 3.2, bounce: 1, maxBounces: 2, duration: 1.35, payload: { radius: 16, flashRadius: 16, blindDur: 1.6, requiresLos: true, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'flashbang' });
  },
  'yoru.e': (E) => { // 不请自来：首次放下裂隙锚点；窗口内再次按 E 传送到锚点
    const ap = E.opts.recast && E.opts.anchorPoint ? E.opts.anchorPoint : E.point;
    const d = Math.max(1, Math.min(20, Math.hypot(ap.x - E.actor.pos.x, ap.z - E.actor.pos.z)));
    const fx0 = E.actor.pos.x, fz0 = E.actor.pos.z;
    E.move(ap.x, ap.z, { type: 'teleport', dist: d });
    E.st(E.actor, 'hastened', 0.9);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.5, fromX: fx0, fromZ: fz0, toX: E.actor.pos.x, toZ: E.actor.pos.z });
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.4, duration: 0.8, targetId: E.actor.id ?? null });
  },
  'yoru.x': (E) => { // 神鬼不觉：异空间 7 秒无敌加速；再次激活可提前退出
    if (E.opts.recast && E.opts.ctrlAction === 'cancel') {
      E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.8, duration: 0.4, targetId: E.actor.id ?? null, style: 'dimensionEnd', ended: true });
      return;
    }
    selfFx(E, { statuses: [['invulnerable', 1.8], ['hastened', 7.0]], fxKind: 'buff', fxDur: 1.8, radius: 2.2, fx: { buff: 'dimension' } });
  },

  // ══════════════════════════════ 霓虹 Neon ══════════════════════════════
  'neon.c': (E) => { // 高速通道：两道平行电墙
    const yaw = E.actor.yaw || 0, len = 13, f = fwdOf(E), px = Math.cos(yaw), pz = -Math.sin(yaw);
    const cx = E.actor.pos.x + f.x * (1.2 + len / 2), cz = E.actor.pos.z + f.z * (1.2 + len / 2);
    for (const s of [1, -1]) wall(E, { x: cx + px * 1.25 * s, z: cz + pz * 1.25 * s, yaw, length: len, duration: 4.5, blocksLOS: false, blocksMove: false, blocksBullets: false, harmful: true, dps: 10, zoneStatus: 'slowed', zoneStatusDur: 1.0, style: s > 0 ? 'fastLaneA' : 'fastLaneB' });
    E.st(E.actor, 'hastened', 2.0);
  },
  'neon.q': (E) => { // 闪电弹球：电弧球反弹后震荡
    proj(E, { speed: 25, gravity: 4.2, bounce: 1, maxBounces: 2, duration: 1.6, payload: { radius: 4.6, status: 'stunned', statusDur: 1.4, status2: 'deafened', status2Dur: 2.0, requiresLos: false, impactFx: 'stun' }, impactFx: 'stun', style: 'relayBolt' });
  },
  'neon.e': (E) => { // 充能疾驰：持续高速移动；再次激活可取消；辅助射击＝向前滑行一段距离
    if (E.opts.recast && E.opts.ctrlAction === 'cancel') {
      E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.5, duration: 0.35, targetId: E.actor.id ?? null, style: 'highGearEnd', ended: true });
      return;
    }
    if (E.opts.alt) {
      const fx0 = E.actor.pos.x, fz0 = E.actor.pos.z;
      E.shift(8.5, { type: 'slide' });
      E.st(E.actor, 'hastened', 1.4);
      E.fx({ kind: 'trail', radius: 0.9, duration: 0.55, fromX: fx0, fromZ: fz0, toX: E.actor.pos.x, toZ: E.actor.pos.z, style: 'slide' });
      E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.6, duration: 0.9, targetId: E.actor.id ?? null, style: 'slide' });
      return;
    }
    selfFx(E, { statuses: [['hastened', 4.5]], fxKind: 'buff', fxDur: 1.6, radius: 1.8, fx: { buff: 'highGear' } });
  },
  'neon.x': (E) => { // 超限暴走：12 秒闪电光束
    selfFx(E, { statuses: [['stimmed', 12]], fxKind: 'buff', fxDur: 2.0, radius: 2.0, fx: { buff: 'overdrive' } });
    proj(E, { speed: 46, gravity: 0, time: 0.28, payload: { radius: 1.2, damage: 60, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', style: 'overdriveBolt' });
  },

  // ══════════════════════════════ 壹决 Iso ══════════════════════════════
  'iso.c': (E) => { // 绝对屏障：官方数据——施放距离 5m、总时长 5.4s（成形 0.4s）、4.6s 前推 27.5m，辅助射击半速 13.75m；不可摧毁、挡子弹/视野、人和技能可穿
    const yaw = E.actor.yaw || 0, f = fwdOf(E), alt = !!E.opts.alt;
    wall(E, {
      x: E.actor.pos.x + f.x * 5.0, z: E.actor.pos.z + f.z * 5.0, yaw,
      length: 4.53, duration: 5.4, blocksLOS: true, blocksMove: false, blocksBullets: true, style: 'containmentWall',
      move: { dx: f.x, dz: f.z, speed: alt ? (13.75 / 4.6) : (27.5 / 4.6), distance: alt ? 13.75 : 27.5, start: 0.4, end: 5.0 },
    });
  },
  'iso.q': (E) => { // 稳态剥离：穿墙能量弹，易伤并压制
    proj(E, { speed: 34, gravity: 0, time: 0.36, payload: { radius: 2.0, damage: 40, status: 'vulnerable', statusDur: 4.0, status2: 'suppressed', status2Dur: 4.0, requiresLos: false, impactFx: 'suppress' }, impactFx: 'suppress', style: 'undercut' });
  },
  'iso.e': (E) => { // 战斗心流：短暂延迟获得伤害护盾与专注
    selfFx(E, { statuses: [['stimmed', 8.0], ['invulnerable', 0.35]], fxKind: 'buff', fxDur: 1.6, radius: 1.8, fx: { buff: 'doubleTap' } });
  },
  'iso.x': (E) => { // 决斗通牒：将一名敌人拉入 1v1 竞技场
    E.st(E.actor, 'invulnerable', 1.0);
    E.fx({ kind: 'field', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 9, duration: 6, harmful: true, style: 'killContract' });
    const t = E.byDist[0];
    if (t && Math.hypot(t.pos.x - E.point.x, t.pos.z - E.point.z) <= 24) { E.st(t, 'tethered', 4.0); E.st(t, 'suppressed', 4.0); }
    for (const e of E.near(E.point.x, E.point.z, 9)) E.deal(e, 30, { zone: 'body' });
  },

  // ══════════════════════════════ 幻棱 Waylay ══════════════════════════════
  'waylay.c': (E) => { // 光棱闪爆：落地蓄能后爆炸，减速并易伤
    proj(E, { speed: 22, gravity: 9.8, payload: { radius: 5.2, damage: 25, status: 'slowed', statusDur: 2.6, status2: 'vulnerable', status2Dur: 2.0, requiresLos: false, impactFx: 'stun', spawn: [{ kind: 'zone', radius: 5.2, duration: 2.2, dps: 10, harmful: true, zoneStatus: 'slowed', zoneStatusDur: 1.0 }] }, impactFx: 'stun', style: 'lightPrism' });
  },
  'waylay.q': (E) => { // 光速飞跃：普通＝两段冲刺（第一次带升空）；辅助射击＝只向前冲刺一次、不升空
    const fromX = E.actor.pos.x, fromZ = E.actor.pos.z, single = !!E.opts.alt;
    E.shift(single ? 7.2 : 7.2, { dist: 7.2 });
    if (!single) E.launch(4.4);
    E.st(E.actor, 'hastened', single ? 0.8 : 1.2);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.55, fromX, fromZ, toX: E.actor.pos.x, toZ: E.actor.pos.z, single });
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.5, duration: 0.7, targetId: E.actor.id ?? null, single });
  },
  'waylay.e': (E) => { // 溯流回光：首次在脚下放置光之信标；再次按 E 回到信标并短暂无敌
    const ap = E.opts.recast && E.opts.anchorPos ? E.opts.anchorPos : E.actor.pos;
    const d = Math.max(1, Math.hypot(ap.x - E.actor.pos.x, ap.z - E.actor.pos.z));
    const fx0 = E.actor.pos.x, fz0 = E.actor.pos.z;
    E.move(ap.x, ap.z, { type: 'rewind', dist: d });
    E.st(E.actor, 'invulnerable', 0.6); E.st(E.actor, 'hastened', 1.2);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.5, fromX: fx0, fromZ: fz0, toX: E.actor.pos.x, toZ: E.actor.pos.z });
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.6, duration: 1.3, targetId: E.actor.id ?? null });
  },
  'waylay.x': (E) => { // 时光修罗场：减速减防的棱镜领域
    zone(E, 5.4, 6, 12, { zoneStatus: 'slowed', zoneStatusDur: 1.2, style: 'chronoField' });
    for (const e of E.near(E.point.x, E.point.z, 5.4)) { E.st(e, 'vulnerable', 3.0); E.st(e, 'slowed', 3.0); }
    E.st(E.actor, 'stimmed', 6.0); E.st(E.actor, 'hastened', 6.0);
  },

  // ══════════════════════════════ 遐思 Hush ══════════════════════════════
  'hush.c': (E) => { // 身随念动：在前方固定距离生成锚点并延时飞向锚点
    const f = fwdOf(E), d = Math.max(5, Math.min(12, Math.hypot(E.point.x - E.actor.pos.x, E.point.z - E.actor.pos.z)));
    const fromX = E.actor.pos.x, fromZ = E.actor.pos.z;
    E.shift(d, { dist: d }); E.launch(2.2);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.55, fromX, fromZ, toX: E.actor.pos.x, toZ: E.actor.pos.z });
    E.fx({ kind: 'buff', x: fromX + f.x * d * 0.5, y: 1.2, z: fromZ + f.z * d * 0.5, radius: 1.8, duration: 0.9, targetId: E.actor.id ?? null });
  },
  'hush.q': (E) => { // 灵光一念：首次掷出弹跳闪光球；窗口内再次按 Q 将其拉向准星并引爆
    if (E.opts.recast) {
      flash(E, { x: E.point.x, y: E.point.y ?? 0.8, z: E.point.z, radius: 16, dur: 1.6, los: false });
      E.fx({ kind: 'flash', x: E.point.x, y: (E.point.y ?? 0.8) + 0.4, z: E.point.z, radius: 5.2, duration: 0.5, visual: true });
      return;
    }
    proj(E, { speed: 24, gravity: 5.0, bounce: 1, maxBounces: 2, duration: 1.6, payload: { radius: 16, flashRadius: 16, blindDur: 1.6, requiresLos: true, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'thoughtFlash' });
  },
  'hush.e': (E) => { // 念落星移：掷出骰子落地后牵引范围内敌人并震荡；再次按 E 使其转向准星飞去
    if (E.opts.recast && E.opts.ctrlAction === 'steer') {
      E.steerOwnEffects(E.point.x, E.point.z);
      return;
    }
    proj(E, { speed: 21, gravity: 8.4, bounce: 1, maxBounces: 1, duration: 1.5, payload: { radius: 5.0, status: 'tethered', statusDur: 2.2, status2: 'deafened', status2Dur: 2.4, requiresLos: true, impactFx: 'stun', spawn: [{ kind: 'zone', radius: 5.0, duration: 1.4, dps: 0, harmful: false, zoneStatus: 'slowed', zoneStatusDur: 1.2 }] }, impactFx: 'stun', style: 'pullField' });
  },
  'hush.x': (E) => { // 万念皆空：升空悬浮并投下念力场
    selfFx(E, { launch: 3.0, statuses: [['levitating', 4.0], ['invulnerable', 1.4]], fxKind: 'buff', fxDur: 2.4, radius: 6.0, fx: { buff: 'levitate' } });
    zone(E, 5.5, 4.5, 14, { zoneStatus: 'slowed', zoneStatusDur: 1.0, style: 'levitationField' });
    for (const e of E.enemies) if (E.inCone(e, 18, 0.1)) E.st(e, 'tethered', 2.0);
  },

  // ══════════════════════════════ 猎枭 Sova ══════════════════════════════
  'sova.c': (E) => { // 枭型无人机：放出可操控无人机，命中标记敌人
    const f = fwdOf(E);
    device(E, { kind: 'pet', device: 'drone', mode: 'roamer', duration: 6, speed: 6.5, radius: 12, detectRadius: 14, triggerRadius: 2.2, effectRadius: 4, style: 'owlDrone',
      payload: { status: 'revealed', statusDur: 3.0, damage: 15, requiresLos: true, impactFx: 'recon' } });
    E.fx({ kind: 'recon', x: E.actor.pos.x + f.x * 5, y: 2.2, z: E.actor.pos.z + f.z * 5, radius: 8, duration: 2.0, visual: true });
  },
  'sova.q': (E) => { // 雷击箭：落点小范围爆炸；辅助射击＝最多弹跳两次后爆炸
    const alt = !!E.opts.alt;
    proj(E, { speed: 40, gravity: 3.8, ...(alt ? { bounce: 1, maxBounces: 2, bounceUp: 0.46, duration: 1.8 } : { time: 0.46 }), payload: { radius: 2.5, damage: 75, requiresLos: false, impactFx: 'explosive', spawn: [{ kind: 'zone', radius: 2.5, duration: 0.8, dps: 15, harmful: true }] }, impactFx: 'explosive', style: 'shockBolt' });
  },
  'sova.e': (E) => { // 寻敌箭：三次脉冲暴露敌人；辅助射击＝箭矢最多弹跳两次，最终落点生成侦察箭
    if (E.opts.alt) {
      proj(E, { speed: 40, gravity: 3.8, bounce: 1, maxBounces: 2, bounceUp: 0.46, duration: 1.8,
        payload: { radius: 14, status: 'revealed', statusDur: 2.5, requiresLos: true, impactFx: 'recon', spawn: [{ kind: 'device', deviceMode: 'recon', device: 'reconDart', duration: 3.2, radius: 14, detectRadius: 14, pulseInterval: 0.85, revealDur: 2.5, style: 'reconDart' }] }, impactFx: 'recon', style: 'reconDart' });
      return;
    }
    device(E, { device: 'reconDart', mode: 'recon', duration: 3.2, radius: 14, detectRadius: 14, pulseInterval: 0.85, revealDur: 2.5, style: 'reconDart' });
    E.fx({ kind: 'recon', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 14, duration: 3.0, visual: true, pulses: 3, style: 'reconDart' });
    for (const e of E.near(E.point.x, E.point.z, 14)) E.st(e, 'revealed', 2.0);
  },
  'sova.x': (E) => { // 狂猎之怒：三道穿墙能量束
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    for (let i = 0; i < 3; i++) {
      const dist = 14 + i * 2;
      E.fx({ kind: 'explosive', x: E.actor.pos.x + f.x * dist, y: (E.actor.pos.y || 0) + 1.2, z: E.actor.pos.z + f.z * dist, radius: 2.6, duration: 0.6, yaw, shots: 3 });
      for (const e of E.enemies) if (E.inCone(e, 30, 0.62)) { E.deal(e, 48, { zone: 'body' }); E.st(e, 'revealed', 2.5); }
    }
  },

  // ══════════════════════════════ 铁臂 Breach ══════════════════════════════
  'breach.c': (E) => { // 剧震余波：穿墙聚能冲击，延迟爆发多段伤害
    const yaw = E.actor.yaw || 0, f = fwdOf(E), len = 12;
    const cx = E.actor.pos.x + f.x * (1 + len / 2), cz = E.actor.pos.z + f.z * (1 + len / 2);
    E.fx({ kind: 'stun', x: cx, y: 0, z: cz, radius: 3.4, duration: 1.0, harmful: true, yaw, style: 'aftershock' });
    zone(E, 3.4, 2.2, 52, { x: cx, z: cz, harmful: true, style: 'aftershock' });
    for (const e of E.enemies) if (E.inCone(e, 26, 0.72)) E.st(e, 'slowed', 1.2);
  },
  'breach.q': (E) => { // 闪点爆破：穿墙闪光
    proj(E, { speed: 32, gravity: 0, time: 0.36, payload: { radius: 16, flashRadius: 16, blindDur: 2.0, requiresLos: false, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'flashpoint' });
  },
  'breach.e': (E) => { // 山崩地陷：沿直线震地；辅助射击＝蓄力增加射程（20m）与宽度
    const yaw = E.actor.yaw || 0, f = fwdOf(E), alt = !!E.opts.alt, len = alt ? 20 : 14;
    const cx = E.actor.pos.x + f.x * (1 + len / 2), cz = E.actor.pos.z + f.z * (1 + len / 2);
    E.fx({ kind: 'stun', x: cx, y: 0, z: cz, radius: alt ? 8.5 : 6.5, duration: alt ? 1.2 : 1.0, harmful: true, yaw, style: 'faultLine', length: len });
    for (const e of E.enemies) {
      const dx = e.pos.x - E.actor.pos.x, dz = e.pos.z - E.actor.pos.z;
      const along = dx * f.x + dz * f.z, across = Math.abs(dx * f.z - dz * f.x);
      if (along > 0 && along < len && across < (alt ? 4.2 : 3.4)) { E.st(e, 'stunned', 2.2); E.st(e, 'deafened', 2.6); }
    }
  },
  'breach.x': (E) => { // 惊雷卷地：大范围震荡波逐段推进
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    for (let i = 0; i < 4; i++) {
      const dist = 5 + i * 5;
      E.fx({ kind: 'stun', x: E.actor.pos.x + f.x * dist, y: 0, z: E.actor.pos.z + f.z * dist, radius: 5.5, duration: 1.0, harmful: true, yaw, style: 'rollingThunder' });
    }
    for (const e of E.enemies) if (E.inCone(e, 30, 0.35)) { E.st(e, 'stunned', 3.2); E.st(e, 'deafened', 3.6); E.deal(e, 25, { zone: 'body' }); }
  },

  // ══════════════════════════════ 斯凯 Skye ══════════════════════════════
  'skye.c': (E) => { // 愈生之息：引导治疗视野内友军
    const t = locate(E);
    const amt = t === E.actor ? 30 : 72;
    E.heal(t, amt); E.st(t, 'stimmed', 2.5);
    if (t !== E.actor) E.heal(E.actor, 12);
    E.fx({ kind: 'heal', x: t.pos.x, y: t.pos.y || 0, z: t.pos.z, radius: 2.0, duration: 1.8, targetId: t.id ?? null });
  },
  'skye.q': (E) => { // 辟林之虎：操控虎形召唤物；辅助射击＝命令它向前扑出并引爆，震荡范围内敌人
    if (E.opts.alt) {
      blast(E, E.point.x, E.point.z, { radius: 4.6, damage: 30, statuses: [['stunned', 1.2], ['deafened', 1.8]], fxKind: 'stun', fxDur: 0.75 });
      E.fx({ kind: 'trail', radius: 0.9, duration: 0.5, fromX: E.actor.pos.x, fromZ: E.actor.pos.z, toX: E.point.x, toZ: E.point.z, style: 'pounce' });
      return;
    }
    device(E, { kind: 'pet', device: 'wolf', mode: 'hunter', duration: 6.5, speed: 6.6, radius: 9, detectRadius: 16, triggerRadius: 1.8, effectRadius: 4.6, style: 'trailblazer',
      payload: { damage: 30, status: 'stunned', statusDur: 1.2, status2: 'deafened', status2Dur: 1.8, requiresLos: false, impactFx: 'stun' } });
  },
  'skye.e': (E) => { // 引路之隼：放出可操控飞鹰；再次按 E 提前引爆，致盲目击者（未引爆则飞行结束时自动引爆）
    if (E.opts.recast && E.opts.ctrlAction === 'trigger') {
      E.triggerOwnEffects();
      return;
    }
    proj(E, { speed: 12, gravity: 0.8, time: 0.85, duration: 2.4, payload: { radius: 14, flashRadius: 14, blindDur: 1.7, requiresLos: true, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'guidingHawk' });
  },
  'skye.x': (E) => { // 追猎之灵：放出 3 只追踪者锁定最近敌人
    for (let i = 0; i < 3; i++) {
      const tx = E.enemies[i]?.pos.x ?? E.point.x, tz = E.enemies[i]?.pos.z ?? E.point.z;
      device(E, { kind: 'pet', device: 'seeker', mode: 'hunter', duration: 8, speed: 6.4, radius: 10, detectRadius: 30, triggerRadius: 1.5, effectRadius: 3.0, style: 'seekers',
        payload: { damage: 20, status: 'nearsighted', statusDur: 2.5, status2: 'slowed', status2Dur: 2.0, requiresLos: false, impactFx: 'recon' } });
      E.fx({ kind: 'recon', x: tx, y: 1.0, z: tz, radius: 3.2, duration: 1.2, visual: true });
    }
  },

  // ══════════════════════════════ K/O ══════════════════════════════
  'ko.c': (E) => { // 碎片溢出：黏地后周期爆炸的压制手雷
    proj(E, { speed: 21, gravity: 9.8, payload: { radius: 4.2, requiresLos: false, impactFx: 'explosive', spawn: [{ kind: 'zone', radius: 4.2, duration: 3.2, dps: 45, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 1.0 }] }, impactFx: 'explosive', style: 'fragment' });
  },
  'ko.q': (E) => { // 闪存过载：弹跳闪光弹
    proj(E, { speed: 24, gravity: 6.0, bounce: 1, maxBounces: 1, duration: 0.95, payload: { radius: 18, flashRadius: 18, blindDur: 1.8, requiresLos: true, flashFacing: true, impactFx: 'flash' }, impactFx: 'flash', style: 'flashDrive' });
  },
  'ko.e': (E) => { // 零点嗅探：黏墙匕首扫描并压制
    device(E, { device: 'zeroPoint', mode: 'recon', duration: 1.2, radius: 8.5, detectRadius: 8.5, pulseInterval: 0.3, revealDur: 4.0, style: 'zeroPoint',
      payload: { status: 'suppressed', statusDur: 4.5, status2: 'revealed', status2Dur: 4.0, requiresLos: false, impactFx: 'suppress' } });
    zone(E, 8.5, 0.7, 0, { harmful: false, zoneStatus: 'suppressed', zoneStatusDur: 4.5, style: 'zeroPoint' });
    for (const e of E.near(E.point.x, E.point.z, 8.5)) { E.st(e, 'suppressed', 4.5); E.st(e, 'revealed', 3.0); }
  },
  'ko.x': (E) => { // 无效命令：启动后脉冲压制范围内敌人
    E.st(E.actor, 'stimmed', 12); E.st(E.actor, 'hastened', 12);
    zone(E, 14, 2.0, 0, { harmful: false, zoneStatus: 'suppressed', zoneStatusDur: 6.0, style: 'nullCmd' });
    for (const e of E.near(E.actor.pos.x, E.actor.pos.z, 16)) { E.st(e, 'suppressed', 6.0); E.st(e, 'revealed', 2.5); }
    E.fx({ kind: 'suppress', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 16, duration: 1.2, harmful: true, style: 'nullCmd' });
  },

  // ══════════════════════════════ 黑梦 Fade ══════════════════════════════
  'fade.c': (E) => { // 黯兽：追踪敌方足迹的黯兽，命中致盲并标记
    device(E, { kind: 'pet', device: 'prowler', mode: 'hunter', duration: 6.5, speed: 6.2, radius: 9, detectRadius: 16, triggerRadius: 1.6, effectRadius: 4.0, style: 'prowler',
      payload: { status: 'nearsighted', statusDur: 2.2, status2: 'decayed', status2Dur: 2.4, revealed: true, revealDur: 2.0, requiresLos: false, impactFx: 'recon' } });
  },
  'fade.q': (E) => { // 幽爪：落地后拖延爆发，束缚并腐坏；辅助射击/再次激活＝提前下落引爆
    if (E.opts.recast && E.opts.ctrlAction === 'drop') {
      E.dropOwnEffects();
      E.fx({ kind: 'trail', radius: 0.8, duration: 0.3, fromX: E.actor.pos.x, fromZ: E.actor.pos.z, toX: E.point.x, toZ: E.point.z, style: 'earlyDrop' });
      return;
    }
    const alt = !!E.opts.alt;
    proj(E, { speed: 21, gravity: 9.2, ...(alt ? { time: 0.2, arc: 0.25, duration: 0.6 } : {}), payload: { radius: 4.8, status: 'tethered', statusDur: 2.2, status2: 'decayed', status2Dur: 2.8, requiresLos: true, impactFx: 'stun', spawn: [{ kind: 'zone', radius: 4.8, duration: alt ? 1.1 : 1.5, dps: 0, harmful: false, zoneStatus: 'slowed', zoneStatusDur: 1.2 }] }, impactFx: 'stun', style: 'haunt' });
  },
  'fade.e': (E) => { // 诡眼：落地短暂延迟扫描并标记
    device(E, { device: 'hauntEye', mode: 'recon', duration: 0.8, radius: 13, detectRadius: 13, pulseInterval: 0.35, revealDur: 3.5, style: 'prowlerEye',
      payload: { status: 'revealed', statusDur: 3.5, requiresLos: true, impactFx: 'recon' } });
    E.fx({ kind: 'recon', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 13, duration: 0.9, visual: true, style: 'prowlerEye' });
    for (const e of E.near(E.point.x, E.point.z, 13)) if (E.los(E.actor, e)) E.st(e, 'revealed', 3.2);
  },
  'fade.x': (E) => { // 夜临：恐惧波推进，致聋、腐坏并留痕
    zone(E, 8, 5.5, 12, { x: E.point.x, z: E.point.z, zoneStatus: 'decayed', zoneStatusDur: 2.0, style: 'nightfall' });
    for (const e of E.near(E.point.x, E.point.z, 8)) { E.st(e, 'deafened', 3.0); E.st(e, 'decayed', 3.5); E.st(e, 'revealed', 2.5); }
    E.st(E.actor, 'hastened', 2.0);
  },

  // ══════════════════════════════ 盖可 Gekko ══════════════════════════════
  'gekko.c': (E) => { // 嗨爆全场：落地先持续伤害，3 秒后大爆炸
    proj(E, { speed: 21, gravity: 9.8, payload: { radius: 5.5, requiresLos: false, impactFx: 'explosive', spawn: [{ kind: 'zone', radius: 5.5, duration: 3.0, dps: 20, harmful: true, style: 'moshPit' }] }, impactFx: 'explosive', style: 'moshPit' });
  },
  'gekko.q': (E) => { // 顽皮搭档：追击敌人震荡
    device(E, { kind: 'pet', device: 'wingman', mode: 'hunter', duration: 6.0, speed: 6.2, radius: 9, detectRadius: 15, triggerRadius: 1.6, effectRadius: 3.2, style: 'wingman',
      payload: { status: 'stunned', statusDur: 1.4, status2: 'deafened', status2Dur: 1.6, requiresLos: false, impactFx: 'stun' } });
  },
  'gekko.e': (E) => { // 炫晕光波：丢丢发射电浆致盲
    proj(E, { speed: 19, gravity: 4.0, time: 0.6, payload: { radius: 18, flashRadius: 18, blindDur: 2.0, requiresLos: true, flashFacing: false, impactFx: 'flash' }, impactFx: 'flash', style: 'dizzy' });
  },
  'gekko.x': (E) => { // 无敌超鲨：操控鲨鲨，冲刺爆炸并束缚
    device(E, { kind: 'pet', device: 'thrash', mode: 'hunter', duration: 7.5, speed: 8.2, radius: 10, detectRadius: 18, triggerRadius: 2.0, effectRadius: 5.0, style: 'thrash',
      payload: { damage: 60, status: 'tethered', statusDur: 4.0, status2: 'slowed', status2Dur: 2.0, requiresLos: false, impactFx: 'explosive' } });
  },

  // ══════════════════════════════ 钛狐 Tejo ══════════════════════════════
  'tejo.c': (E) => { // 潜袭爬虫：隐身无人机侦察并压制
    device(E, { kind: 'pet', device: 'crawler', mode: 'roamer', duration: 5.5, speed: 5.5, radius: 12, detectRadius: 14, triggerRadius: 2.5, effectRadius: 6.0, style: 'crawlerDrone',
      payload: { status: 'suppressed', statusDur: 3.2, status2: 'revealed', status2Dur: 2.8, requiresLos: true, impactFx: 'suppress' } });
    E.fx({ kind: 'recon', x: E.point.x, y: 1.2, z: E.point.z, radius: 7, duration: 1.6, visual: true });
  },
  'tejo.q': (E) => { // 特快专递：黏地震荡手雷；辅助射击＝发射并使其弹跳一次后再爆炸
    const alt = !!E.opts.alt;
    proj(E, { speed: 22, gravity: 9.2, ...(alt ? { bounce: 1, maxBounces: 1, bounceUp: 0.5, duration: 1.5 } : {}), payload: { radius: 5.0, damage: 30, status: 'stunned', statusDur: 2.0, status2: 'deafened', status2Dur: 2.4, requiresLos: false, impactFx: 'stun' }, impactFx: 'stun', style: 'specialDelivery' });
  },
  'tejo.e': (E) => { // 精准投放：地图标记最多两处，导弹依次命中
    for (let i = 0; i < 2; i++) {
      const tx = E.point.x + (i ? 2.6 : 0), tz = E.point.z + (i ? -2.2 : 0);
      E.fx({ kind: 'explosive', x: tx, y: 0, z: tz, radius: 4.6, duration: 0.6, style: 'guidedSalvo', strikes: 2 });
    }
    zone(E, 4.8, 1.2, 20, { harmful: true, style: 'guidedSalvo' });
    for (const e of E.near(E.point.x, E.point.z, 5.2)) { E.deal(e, 55, { zone: 'body' }); E.st(e, 'slowed', 1.2); }
  },
  'tejo.x': (E) => { // 末日审判：沿路径连续轰炸
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    for (let i = 0; i < 5; i++) {
      const dist = 4 + i * 5;
      E.fx({ kind: 'explosive', x: E.actor.pos.x + f.x * dist, y: 0, z: E.actor.pos.z + f.z * dist, radius: 4.2, duration: 0.6, style: 'armageddon', yaw });
    }
    for (const e of E.enemies) if (E.inCone(e, 30, 0.3)) { E.deal(e, 80, { zone: 'body' }); E.st(e, 'deafened', 2.5); }
  },

  // ══════════════════════════════ 炼狱 Brimstone ══════════════════════════════
  'brimstone.c': (E) => { // 振奋信标：投出信标生成加速射速光场
    proj(E, { speed: 18, gravity: 8.0, payload: { radius: 6.5, requiresLos: false, impactFx: 'buff', spawn: [{ kind: 'zone', radius: 6.5, duration: 6, dps: 0, harmful: false, style: 'stimBeacon' }] }, impactFx: 'buff', style: 'stimBeacon' });
    E.st(E.actor, 'stimmed', 6.0);
    for (const a of E.allies) if (a.alive && Math.hypot(a.pos.x - E.actor.pos.x, a.pos.z - E.actor.pos.z) < 7) E.st(a, 'stimmed', 5.0);
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 3.2, duration: 2.2, targetId: E.actor.id ?? null });
  },
  'brimstone.q': (E) => { // 燃烧榴弹：弹跳后生成持续灼烧区
    proj(E, { speed: 20, gravity: 9.8, bounce: 1, maxBounces: 1, duration: 1.5, payload: { radius: 4.6, requiresLos: false, impactFx: 'zone', spawn: [{ kind: 'zone', radius: 4.6, duration: 7, dps: 24, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 1.0 }] }, impactFx: 'zone', style: 'incendiary' });
  },
  'brimstone.e': (E) => { // 空投烟幕：同时落下三团烟
    for (const [ox, oz] of [[0, 0], [4.6, 0], [-4.6, 0]]) smoke(E, 4.2, 19, { x: E.point.x + ox, z: E.point.z + oz, style: 'skySmoke' });
  },
  'brimstone.x': (E) => { // 天基光束：大范围持续高伤并遮挡视线
    zone(E, 6.4, 8, 64, { x: E.point.x, z: E.point.z, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 1.0, style: 'orbitalStrike' });
    for (const e of E.near(E.point.x, E.point.z, 6.4)) E.st(e, 'deafened', 2.0);
  },

  // ══════════════════════════════ 幽影 Omen ══════════════════════════════
  'omen.c': (E) => { // 践影：标记落点后短暂引导传送到位
    const d = Math.min(9, Math.hypot(E.point.x - E.actor.pos.x, E.point.z - E.actor.pos.z));
    E.move(E.point.x, E.point.z, { type: 'teleport', dist: d });
    E.st(E.actor, 'hastened', 0.6);
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.4, duration: 0.8, targetId: E.actor.id ?? null });
  },
  'omen.q': (E) => { // 暗魇：穿墙暗影弹，致近视
    proj(E, { speed: 34, gravity: 0, time: 0.42, payload: { radius: 2.2, status: 'nearsighted', statusDur: 2.4, requiresLos: false, impactFx: 'flash' }, impactFx: 'flash', style: 'paranoia' });
  },
  'omen.e': (E) => { // 黑瘴：地图瞄准后隐形飞行的烟雾弹
    smoke(E, 4.4, 15, { style: 'darkCover' });
  },
  'omen.x': (E) => { // 离魂：地图选点传送
    const d = Math.min(30, Math.hypot(E.point.x - E.actor.pos.x, E.point.z - E.actor.pos.z));
    E.move(E.point.x, E.point.z, { type: 'shade_ult', dist: d });
    E.st(E.actor, 'hastened', 1.2); E.st(E.actor, 'invulnerable', 0.35);
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 2.0, duration: 1.4, targetId: E.actor.id ?? null });
  },

  // ══════════════════════════════ 蝰蛇 Viper ══════════════════════════════
  'viper.c': (E) => { // 蛇吻：落地生成致易伤与持续伤害的毒池
    proj(E, { speed: 21, gravity: 9.8, payload: { radius: 4.4, requiresLos: false, impactFx: 'zone', spawn: [{ kind: 'zone', radius: 4.4, duration: 5.5, dps: 30, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 1.4 }] }, impactFx: 'zone', style: 'snakeBite' });
  },
  'viper.q': (E) => { // 瘴云：投出可回收发射器，激活生成耗燃料毒烟
    proj(E, { speed: 21, gravity: 9.0, payload: { radius: 4.6, requiresLos: false, impactFx: 'smoke', spawn: [{ kind: 'smoke', radius: 4.6, duration: 12, blocksVision: true, zoneStatus: 'decayed', zoneStatusDur: 1.2 }] }, impactFx: 'smoke', style: 'poisonCloud' });
  },
  'viper.e': (E) => { // 毒幕：长毒墙
    const yaw = E.actor.yaw || 0, len = 14, f = fwdOf(E);
    const cx = E.actor.pos.x + f.x * (0.8 + len / 2), cz = E.actor.pos.z + f.z * (0.8 + len / 2);
    wall(E, { x: cx, z: cz, yaw, length: len, duration: 12, blocksLOS: true, blocksMove: false, blocksBullets: false, harmful: true, dps: 10, zoneStatus: 'decayed', zoneStatusDur: 1.6, style: 'toxicWall' });
  },
  'viper.x': (E) => { // 蝰腹：以自身为中心大范围毒雾；再次激活可提前消散
    if (E.opts.recast && E.opts.ctrlAction === 'end') {
      E.endOwnEffects();
      E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 6.0, duration: 0.3, targetId: E.actor.id ?? null, style: 'vipersPitEnd', ended: true });
      return;
    }
    zone(E, 6.2, 8, 14, { x: E.actor.pos.x, z: E.actor.pos.z, zoneStatus: 'decayed', zoneStatusDur: 1.5, style: 'vipersPit' });
    smoke(E, 6.0, 8, { x: E.actor.pos.x, z: E.actor.pos.z, style: 'vipersPit' });
  },

  // ══════════════════════════════ 星礈 Astra ══════════════════════════════
  'astra.c': (E) => { // 重力之阱：生成引力井，拉拽后施加易伤
    zone(E, 4.6, 2.6, 12, { x: E.point.x, z: E.point.z, harmful: true, zoneStatus: 'tethered', zoneStatusDur: 1.2, style: 'gravityWell' });
    for (const e of E.near(E.point.x, E.point.z, 4.6)) { E.st(e, 'tethered', 2.4); E.st(e, 'vulnerable', 2.6); }
    E.st(E.actor, 'hastened', 1.0);
  },
  'astra.q': (E) => { // 新星脉冲：延迟后爆炸，眩晕
    proj(E, { speed: 26, gravity: 0, time: 0.25, payload: { radius: 5.0, damage: 10, status: 'stunned', statusDur: 2.0, status2: 'deafened', status2Dur: 2.4, requiresLos: false, impactFx: 'stun' }, impactFx: 'stun', style: 'novaPulse' });
  },
  'astra.e': (E) => { // 星云/消散：激活星体生成烟雾；打断控制时消散
    if (E.opts.buyDissipate || E.opts.cancel) { E.fx({ kind: 'recon', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 2.5, duration: 0.6, visual: true }); return; }
    smoke(E, 4.6, 14, { style: 'nebula' });
  },
  'astra.x': (E) => { // 宇宙分裂：选两点生成贯穿地图的宇宙裂隙墙
    const yaw = (E.actor.yaw || 0) + Math.PI / 2;
    wall(E, { x: E.point.x, z: E.point.z, yaw, length: 22, duration: 12, blocksLOS: true, blocksMove: false, blocksBullets: true, style: 'cosmicDivide' });
    for (const e of E.near(E.point.x, E.point.z, 10)) E.st(e, 'deafened', 2.5);
  },

  // ══════════════════════════════ 海神 Harbor ══════════════════════════════
  'harbor.c': (E) => { // 乱涌：落地延迟喷发水柱，致近视并减速
    proj(E, { speed: 21, gravity: 9.6, payload: { radius: 5.0, requiresLos: false, impactFx: 'stun', blindDur: 1.6, spawn: [{ kind: 'zone', radius: 5.0, duration: 1.8, dps: 15, harmful: true, zoneStatus: 'slowed', zoneStatusDur: 1.2 }] }, impactFx: 'stun', style: 'cascade' });
    for (const e of E.near(E.point.x, E.point.z, 5.0)) { E.st(e, 'slowed', 3.2); E.st(e, 'nearsighted', 1.8); }
  },
  'harbor.q': (E) => { // 狂潮：可控制方向的水墙；辅助射击＝提前中断（短墙）
    const yaw = E.actor.yaw || 0, alt = !!E.opts.alt, len = alt ? 6 : 12, f = fwdOf(E);
    const cx = E.actor.pos.x + f.x * (1 + len / 2), cz = E.actor.pos.z + f.z * (1 + len / 2);
    wall(E, { x: cx, z: cz, yaw, length: len, duration: alt ? 4 : 8, blocksLOS: true, blocksMove: false, blocksBullets: false, harmful: true, dps: 10, zoneStatus: 'slowed', zoneStatusDur: 1.4, style: 'waterWall' });
  },
  'harbor.e': (E) => { // 海盾：球形水盾，可挡子弹
    E.fx({ kind: 'wall', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 4.2, duration: 10, blocksLOS: true, blocksMove: false, blocksBullets: true, length: 8, yaw: E.actor.yaw || 0, style: 'cove' });
    smoke(E, 4.0, 10, { style: 'cove' });
  },
  'harbor.x': (E) => { // 怒涛：大范围浪潮，致近视减速；再次激活可提前停止
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    const cx = E.actor.pos.x + f.x * 8, cz = E.actor.pos.z + f.z * 8;
    if (E.opts.recast && E.opts.ctrlAction === 'end') {
      E.endOwnEffects();
      E.fx({ kind: 'buff', x: cx, y: 0, z: cz, radius: 7.5, duration: 0.3, targetId: E.actor.id ?? null, style: 'reckoningEnd', ended: true });
      return;
    }
    zone(E, 7.5, 2.4, 15, { x: cx, z: cz, harmful: true, zoneStatus: 'nearsighted', zoneStatusDur: 1.8, style: 'reckoning', yaw });
    for (const e of E.enemies) if (E.inCone(e, 26, 0.15)) { E.st(e, 'nearsighted', 2.4); E.st(e, 'slowed', 2.4); E.deal(e, 25, { zone: 'body' }); }
  },

  // ══════════════════════════════ 暮蝶 Clove ══════════════════════════════
  'clove.c': (E) => { // 虹吸：击杀后激活过量治疗与加速
    const t = E.opts.target || E.nearest;
    if (t) { E.deal(t, 30, { zone: 'body' }); E.heal(E.actor, 24); } else E.heal(E.actor, 12);
    selfFx(E, { statuses: [['hastened', 2.0], ['stimmed', 1.5]], fxKind: 'buff', fxDur: 1.6, radius: 1.8 });
  },
  'clove.q': (E) => { // 整蛊：黏液团落地生成腐坏区
    proj(E, { speed: 21, gravity: 9.2, payload: { radius: 5.0, damage: 20, status: 'decayed', statusDur: 3.6, requiresLos: true, impactFx: 'zone', spawn: [{ kind: 'zone', radius: 5.0, duration: 1.6, dps: 16, harmful: true, zoneStatus: 'decayed', zoneStatusDur: 1.5 }] }, impactFx: 'zone', style: 'meddle' });
  },
  'clove.e': (E) => { // 霞染：地图选点后空投烟幕
    smoke(E, 4.2, 10, { style: 'ruse' });
    E.fx({ kind: 'smoke', x: E.point.x + 2.2, y: 0, z: E.point.z + 1.2, radius: 3.8, duration: 10, blocksVision: true, style: 'ruse' });
  },
  'clove.x': (E) => { // 化蝶：阵亡窗口内按下复生
    const dead = E.allies.find(a => a.alive === false) || (E.opts.reviveSelf ? E.actor : null);
    if (dead) { E.revive(dead); E.st(dead, 'invulnerable', 1.2); }
    E.st(E.actor, 'invulnerable', 0.8);
    E.fx({ kind: 'resurrect', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.6, duration: 1.8, targetId: dead?.id ?? E.actor.id ?? null });
  },

  // ══════════════════════════════ 迷核 Miks ══════════════════════════════
  'miks.c': (E) => { // 电音脉冲：震荡脉冲装置；辅助射击＝切换为治疗脉冲（范围内友方回血，不造成震荡）
    if (E.opts.alt) {
      E.fx({ kind: 'device', device: 'mPulse', deviceMode: 'none', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 6.0, duration: 10, style: 'pulseWaveHeal' });
      for (const a of [E.actor, ...E.allies]) {
        if (!a || !a.alive || Math.hypot(a.pos.x - E.point.x, a.pos.z - E.point.z) > 6.0) continue;
        E.heal(a, 30);
        E.st(a, 'hastened', 1.5);
        E.fx({ kind: 'heal', x: a.pos.x, y: a.pos.y || 0, z: a.pos.z, radius: 1.6, duration: 1.5, targetId: a.id ?? null, style: 'pulseWaveHeal' });
      }
      return;
    }
    device(E, { device: 'mPulse', mode: 'trap', duration: 10, radius: 6.0, triggerRadius: 2.2, effectRadius: 6.0, style: 'pulseWave',
      payload: { damage: 20, status: 'stunned', statusDur: 1.4, status2: 'deafened', status2Dur: 1.8, healAllies: 30, requiresLos: false, impactFx: 'flash' } });
    E.fx({ kind: 'flash', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 6.0, duration: 0.55, visual: true, style: 'pulseWave' });
  },
  'miks.q': (E) => { // 共振谐律：普通＝强化自己与附近一名队友；辅助射击＝只强化自己且不触发击败刷新
    const alt = !!E.opts.alt;
    const mate = alt ? null : (E.opts.target || E.allies.find(a => a && a.alive && a.id !== E.actor.id && Math.hypot(a.pos.x - E.actor.pos.x, a.pos.z - E.actor.pos.z) <= 18) || null);
    selfFx(E, { statuses: [['stimmed', 8], ['hastened', 8]], fxKind: 'buff', fxDur: 1.8, radius: 2.2, fx: { buff: 'resonance', selfOnly: alt, refreshOnKill: !alt } });
    if (mate) {
      E.st(mate, 'stimmed', 8); E.st(mate, 'hastened', 8);
      E.fx({ kind: 'buff', x: mate.pos.x, y: mate.pos.y || 0, z: mate.pos.z, radius: 1.6, duration: 1.8, targetId: mate.id ?? null, style: 'resonanceLink' });
    }
  },
  'miks.e': (E) => { // 声波帷幕：地图选点空投声波烟
    smoke(E, 4.4, 13, { style: 'sonicVeil' });
  },
  'miks.x': (E) => { // 音脉强袭：锥形音浪，击退并致聋减速
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    const cx = E.actor.pos.x + f.x * 7, cz = E.actor.pos.z + f.z * 7;
    E.fx({ kind: 'zone', x: cx, y: 0, z: cz, radius: 6.0, duration: 4.0, harmful: true, style: 'sonicStorm', yaw });
    for (const e of E.enemies) if (E.inCone(e, 22, 0.35)) { E.deal(e, 70, { zone: 'body' }); E.st(e, 'deafened', 3.0); E.st(e, 'slowed', 3.0); }
  },

  // ══════════════════════════════ 贤者 Sage ══════════════════════════════
  'sage.c': (E) => { // 玉城：升起多段可破坏冰墙
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    wall(E, { x: E.actor.pos.x + f.x * 4.2, z: E.actor.pos.z + f.z * 4.2, yaw, length: 8, duration: 14, blocksLOS: true, blocksMove: true, blocksBullets: true, hp: 400, style: 'jadeWall' });
  },
  'sage.q': (E) => { // 薄冰：命中地面铺开减速水晶
    proj(E, { speed: 21, gravity: 9.6, payload: { radius: 5.2, requiresLos: false, impactFx: 'stun', spawn: [{ kind: 'zone', radius: 5.2, duration: 7, dps: 0, harmful: false, zoneStatus: 'slowed', zoneStatusDur: 1.4 }] }, impactFx: 'stun', style: 'slowOrb' });
  },
  'sage.e': (E) => { // 逢春：普通＝治疗友军 100；辅助射击＝对自己施放（最多 30 治疗）
    const t = E.opts.alt ? E.actor : locate(E);
    const amt = t === E.actor ? 30 : Math.min(100, Math.max(0, 100 - (t.hp ?? 100)));
    E.heal(t, amt); E.st(t, 'stimmed', 2.5);
    E.fx({ kind: 'heal', x: t.pos.x, y: t.pos.y || 0, z: t.pos.z, radius: 2.0, duration: 1.8, targetId: t.id ?? null, style: 'healingOrb' });
  },
  'sage.x': (E) => { // 再起：引导后复活阵亡友军
    const dead = E.allies.find(a => a.alive === false) || (E.opts.reviveSelf ? E.actor : null);
    if (dead) { E.revive(dead); E.st(dead, 'invulnerable', 1.3); E.st(dead, 'hastened', 2.0); }
    E.fx({ kind: 'resurrect', x: dead?.pos?.x ?? E.actor.pos.x, y: dead?.pos?.y ?? 0, z: dead?.pos?.z ?? E.actor.pos.z, radius: 1.8, duration: 2.2, targetId: dead?.id ?? E.actor.id ?? null });
  },

  // ══════════════════════════════ 零 Cypher ══════════════════════════════
  'cypher.c': (E) => { // 震慑绊线：触发捆缚、致聋并暴露
    device(E, { device: 'tripwire', mode: 'trap', duration: 30, radius: 3.2, triggerRadius: 2.6, effectRadius: 3.2, triggerLinger: 1.8, style: 'tripwire',
      payload: { status: 'tethered', statusDur: 2.4, status2: 'deafened', status2Dur: 2.4, revealed: true, revealDur: 2.4, damage: 10, requiresLos: false, impactFx: 'stun' } });
  },
  'cypher.q': (E) => { // 赛博囚笼：投掷后生成烟笼
    proj(E, { speed: 19, gravity: 7.0, payload: { radius: 4.2, requiresLos: false, impactFx: 'smoke', spawn: [{ kind: 'smoke', radius: 4.2, duration: 7, blocksVision: true, zoneStatus: 'slowed', zoneStatusDur: 1.0 }] }, impactFx: 'smoke', style: 'cyberCage' });
  },
  'cypher.e': (E) => { // 战术监控：隐形摄像头，可接管并标记
    device(E, { device: 'spycam', mode: 'camera', duration: 24, radius: 12, detectRadius: 12, pulseInterval: 0.9, revealDur: 2.2, style: 'spycam',
      payload: { status: 'revealed', statusDur: 2.2, requiresLos: true, impactFx: 'recon' } });
  },
  'cypher.x': (E) => { // 神经取析：连续两次揭示所有存活敌人
    for (const e of E.enemies) E.st(e, 'revealed', 3.2);
    E.fx({ kind: 'recon', x: E.point.x, y: E.point.y || 0, z: E.point.z, radius: 20, duration: 1.2, visual: true, style: 'neuralTheft' });
    zone(E, 20, 2.0, 0, { harmful: false, zoneStatus: 'revealed', zoneStatusDur: 1.6, x: E.actor.pos.x, z: E.actor.pos.z, style: 'neuralTheft' });
  },

  // ══════════════════════════════ 奇乐 Killjoy ══════════════════════════════
  'killjoy.c': (E) => { // 纳米蜂群：落地激活蜂群浴
    proj(E, { speed: 20, gravity: 9.4, payload: { radius: 4.2, requiresLos: false, impactFx: 'zone', spawn: [{ kind: 'zone', radius: 4.2, duration: 5, dps: 35, harmful: true, zoneStatus: 'vulnerable', zoneStatusDur: 0.8 }] }, impactFx: 'zone', style: 'nanoswarm' });
  },
  'killjoy.q': (E) => { // 自动哨兵：侦测并追击敌人使其易伤
    device(E, { device: 'alarmbot', mode: 'trap', duration: 26, radius: 4.0, triggerRadius: 3.6, effectRadius: 4.0, style: 'alarmbot',
      payload: { status: 'vulnerable', statusDur: 2.6, status2: 'revealed', status2Dur: 2.6, revealed: true, revealDur: 2.6, requiresLos: true, impactFx: 'recon' } });
  },
  'killjoy.e': (E) => { // 哨戒炮台：自动扫描并持续点射
    device(E, { device: 'turret', mode: 'turret', duration: 22, radius: 8.5, triggerRadius: 8.5, effectRadius: 8.5, fireInterval: 0.55, turretDamage: 11, turretSlow: 0.5, style: 'turret' });
  },
  'killjoy.x': (E) => { // 全面封锁：延迟后大范围禁锢
    zone(E, 9.0, 6.0, 0, { harmful: false, zoneStatus: 'tethered', zoneStatusDur: 1.4, style: 'lockdown' });
    for (const e of E.near(E.actor.pos.x, E.actor.pos.z, 9)) { E.st(e, 'tethered', 5.0); E.st(e, 'deafened', 3.0); }
    E.fx({ kind: 'field', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 9.0, duration: 1.4, harmful: true, style: 'lockdown' });
  },

  // ══════════════════════════════ 尚勃勒 Chamber ══════════════════════════════
  'chamber.c': (E) => { // 贵宾限行：扫描陷阱，触发减速并易伤
    device(E, { device: 'trademarker', mode: 'trap', duration: 24, radius: 4.0, triggerRadius: 3.4, effectRadius: 4.0, style: 'trademarker',
      payload: { status: 'slowed', statusDur: 3.2, status2: 'vulnerable', status2Dur: 2.0, revealed: true, revealDur: 2.0, requiresLos: true, impactFx: 'recon' } });
  },
  'chamber.q': (E) => { // 金牌猎头：切换重型手枪，8 发弹药
    selfFx(E, { statuses: [['stimmed', 8.0]], fxKind: 'buff', fxDur: 1.2, radius: 1.5, fx: { buff: 'headhunter' } });
    proj(E, { speed: 60, gravity: 0, time: 0.24, payload: { radius: 0.8, damage: 70, requiresLos: false, impactFx: 'explosive' }, impactFx: 'explosive', style: 'headhunter' });
  },
  'chamber.e': (E) => { // 闪转自如：首次在准星处（≤8.5m）部署锚点；窗口内再次按 E 传送到锚点
    const ap = E.opts.recast && E.opts.anchorPoint ? E.opts.anchorPoint : E.point;
    const fx0 = E.actor.pos.x, fz0 = E.actor.pos.z;
    const d = Math.min(18, Math.hypot(ap.x - E.actor.pos.x, ap.z - E.actor.pos.z));
    E.move(ap.x, ap.z, { type: 'anchor_tp', dist: d });
    E.st(E.actor, 'hastened', 0.8);
    E.fx({ kind: 'trail', radius: 0.8, duration: 0.5, fromX: fx0, fromZ: fz0, toX: E.actor.pos.x, toZ: E.actor.pos.z });
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.4, duration: 0.9, targetId: E.actor.id ?? null });
  },
  'chamber.x': (E) => { // 孤高火力：召唤大狙
    proj(E, { speed: 80, gravity: 0, time: 0.22, payload: { radius: 1.4, damage: 120, requiresLos: false, impactFx: 'explosive', spawn: [{ kind: 'zone', radius: 3.2, duration: 3.0, dps: 0, harmful: false, zoneStatus: 'slowed', zoneStatusDur: 1.4 }] }, impactFx: 'explosive', style: 'tourDeForce' });
    E.st(E.actor, 'stimmed', 8.0);
    E.fx({ kind: 'explosive', x: E.actor.pos.x, y: (E.actor.pos.y || 0) + 1.2, z: E.actor.pos.z, radius: 2.0, duration: 0.6 });
  },

  // ══════════════════════════════ 钢锁 Deadlock ══════════════════════════════
  'deadlock.c': (E) => { // 阻域屏障：升起阻挡移动的网状屏障
    const yaw = (E.actor.yaw || 0) + Math.PI / 2, f = fwdOf(E);
    wall(E, { x: E.actor.pos.x + f.x * 3.8, z: E.actor.pos.z + f.z * 3.8, yaw, length: 9, duration: 10, blocksLOS: false, blocksMove: true, blocksBullets: false, style: 'barrierMesh' });
  },
  'deadlock.q': (E) => { // 声感陷阱：检测脚步，触发震荡并暴露
    device(E, { device: 'sonictrap', mode: 'sensor', duration: 26, radius: 4.0, triggerRadius: 4.0, effectRadius: 4.5, style: 'sonicSensor',
      payload: { status: 'deafened', statusDur: 2.8, status2: 'stunned', status2Dur: 1.0, revealed: true, revealDur: 2.5, requiresLos: false, impactFx: 'stun' } });
  },
  'deadlock.e': (E) => { // 重力捕网：落地后束缚并减速
    proj(E, { speed: 21, gravity: 9.2, payload: { radius: 4.6, status: 'tethered', statusDur: 2.4, status2: 'slowed', status2Dur: 2.4, requiresLos: false, impactFx: 'stun' }, impactFx: 'stun', style: 'gravNet' });
  },
  'deadlock.x': (E) => { // 断魂索道：能量束锁定首名敌人，拖拽并压制
    proj(E, { speed: 46, gravity: 0, time: 0.34, payload: { radius: 2.2, damage: 50, status: 'tethered', statusDur: 4.0, status2: 'suppressed', status2Dur: 4.0, requiresLos: false, impactFx: 'field' }, impactFx: 'field', style: 'annihilation' });
    E.st(E.actor, 'invulnerable', 0.8);
  },

  // ══════════════════════════════ 维斯 Vyse ══════════════════════════════
  'vyse.c': (E) => { // 剃刀藤蔓：金属藤蔓巢束缚
    proj(E, { speed: 20, gravity: 9.0, payload: { radius: 4.6, requiresLos: false, impactFx: 'zone', spawn: [{ kind: 'zone', radius: 4.6, duration: 3.6, dps: 14, harmful: true, zoneStatus: 'tethered', zoneStatusDur: 0.9, style: 'razorvine' }] }, impactFx: 'zone', style: 'razorvine' });
  },
  'vyse.q': (E) => { // 裁断：液态金属墙
    const yaw = E.actor.yaw || 0, f = fwdOf(E);
    wall(E, { x: E.actor.pos.x + f.x * 4.0, z: E.actor.pos.z + f.z * 4.0, yaw, length: 8, duration: 12, blocksLOS: true, blocksMove: true, blocksBullets: true, hp: 300, style: 'shear' });
  },
  'vyse.e': (E) => { // 弧光玫瑰：贴墙布置闪光装置
    device(E, { device: 'arcRose', mode: 'trap', duration: 26, radius: 4.5, triggerRadius: 2.6, effectRadius: 6.0, style: 'arcRose',
      payload: { flashRadius: 8.5, blindDur: 1.8, requiresLos: true, flashFacing: true, impactFx: 'flash' } });
  },
  'vyse.x': (E) => { // 铁棘禁园：大范围金属棘刺园
    zone(E, 7.5, 6.0, 12, { zoneStatus: 'tethered', zoneStatusDur: 1.2, style: 'steelGarden' });
    for (const e of E.near(E.point.x, E.point.z, 7.5)) { E.st(e, 'tethered', 4.0); E.st(e, 'slowed', 4.0); }
    E.fx({ kind: 'field', x: E.point.x, y: 0, z: E.point.z, radius: 7.5, duration: 1.4, harmful: true, style: 'steelGarden' });
  },

  // ══════════════════════════════ 禁灭 Veto ══════════════════════════════
  'veto.c': (E) => { // 涡流折跃：向目标点折跃并留下可回收锚点
    const d = Math.min(11, Math.hypot(E.point.x - E.actor.pos.x, E.point.z - E.actor.pos.z));
    E.move(E.point.x, E.point.z, { type: 'anchor_tp', dist: d });
    E.st(E.actor, 'hastened', 0.8);
    E.fx({ kind: 'buff', x: E.actor.pos.x, y: E.actor.pos.y || 0, z: E.actor.pos.z, radius: 1.4, duration: 0.9, targetId: E.actor.id ?? null });
  },
  'veto.q': (E) => { // 裂变残片：命中后束缚并造成伤害
    proj(E, { speed: 23, gravity: 8.8, payload: { radius: 4.4, damage: 40, status: 'tethered', statusDur: 2.0, status2: 'slowed', status2Dur: 2.0, requiresLos: false, impactFx: 'stun' }, impactFx: 'stun', style: 'fissionShard' });
  },
  'veto.e': (E) => { // 噬源体：命中敌人后汲取生命并强化自身
    const t = E.opts.target || E.nearest;
    if (t) { E.deal(t, 30, { zone: 'body' }); E.heal(E.actor, 22); }
    else E.heal(E.actor, 12);
    selfFx(E, { statuses: [['hastened', 2.2], ['stimmed', 2.0]], fxKind: 'buff', fxDur: 1.6, radius: 1.8 });
  },
  'veto.x': (E) => { // 完全进化：10 秒大幅强化
    selfFx(E, { statuses: [['invulnerable', 1.2], ['stimmed', 10.0], ['hastened', 10.0]], fxKind: 'buff', fxDur: 2.0, radius: 2.4 });
  },
};

export const SKILL_IMPL_KEYS = Object.keys(SKILL_IMPLS);