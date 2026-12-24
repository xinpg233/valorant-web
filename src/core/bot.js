// S9 AI 对手与队友：10 人完整对局的纯逻辑内核（不依赖 three.js / DOM，Node 测试与网页场景共用）
// ── 职责 ────────────────────────────────────────────────────────────────
//  · Bot：感知（视野 / 遮挡 / 听觉 / 队友报点）、难度参数、移动（复用玩家碰撞与导航路径）、
//         瞄准 / 点射 / 换弹 / 命中结算、下包 4s 与拆包 7s（半拆检查点续拆）通道。
//  · createBotMatch：10 个 actor（t0_p1..5 / t1_p1..5）+ match + economy，按回合自动购买、
//         分配出生点 / 进攻点位 / 防守架点 / 下包后守包与回防拆包，支持人类玩家接入（autopilot:false）。
// ── 设计说明 ────────────────────────────────────────────────────────────
//  · 移动直接复用 nav.js 的物理校验路径，Bot 的移动帧与玩家使用同一套碰撞（r=0.33 / h=1.75 / 台阶 0.46）。
//  · 拆包沿用 match.defuseStart / cancelDefuse / defuseKept（3.5s 检查点），拆包者阵亡由 match.kill 中断。
//  · 出生点、下包点、守包点、架点全部由地图 sites / spawns / callouts + nav 现场推导，不写死坐标。

import { createMatch } from './match.js?v=f86f40a9';
import { createEconomy } from './economy.js?v=cb3bdc8a';
import { getWeapon } from '../data/weapons.js?v=26236046';
import { getAgent } from '../data/agents.js?v=8873bf1a';
import { createSkillState, resetRoundSkillState, syncSkillCharges, tickSkillState, canAct, canUseSkills, moveSpeedMul, castSkill, addUltPoint, applyStatus, statusList, hasStatus, damageTakenMul, skillFamily } from '../agents/skills.js?v=1cb7fcf9';
import { createHitboxes, hitscanShot } from './combat.js?v=25c28f74';
import { raycastWorld, moveHorizontal, moveVertical, snapDown } from './collision.js?v=71e04303';
import { WeaponSystem, effectiveFireMode } from '../weapons/fire.js?v=1646554e';
import { MOVEMENT, TIMERS, RULES } from '../data/rules.js?v=277ed842';
import { BUY_CASTABLE } from '../data/abilities-guide.js?v=3fc0ed92';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const normYaw = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const angleDiff = (target, cur) => Math.atan2(Math.sin(target - cur), Math.cos(target - cur));
/** 从 (dx,dz) 求朝向 yaw（与第一人称相机一致：yaw=0 → 看向 -Z；yaw=π/2 → 看向 -X） */
export const yawToDir = (dx, dz) => Math.atan2(-dx, -dz);
const yawForward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const dirVec = (yaw, pitch) => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dist3D = (a, b) => Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0), a.z - b.z);
const randRange = (rng, a, b) => a + (b - a) * rng();

/** 可复现随机数（mulberry32） */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** AI 难度参数（反应时间 s / 瞄准误差圈 deg / 转头速度 deg/s / 点射节奏） */
export const BOT_DIFFICULTY = {
  easy: {
    reaction: [0.55, 0.9], aimErrorDeg: 4.6, headProb: 0.04, turnSpeed: 155,
    burstMin: 3, burstMax: 5, burstPause: [0.32, 0.62], sightRange: 52, hearingMul: 0.85,
  },
  normal: {
    reaction: [0.3, 0.48], aimErrorDeg: 2.6, headProb: 0.12, turnSpeed: 265,
    burstMin: 3, burstMax: 6, burstPause: [0.22, 0.44], sightRange: 62, hearingMul: 1.0,
  },
  hard: {
    reaction: [0.16, 0.27], aimErrorDeg: 1.3, headProb: 0.22, turnSpeed: 400,
    burstMin: 4, burstMax: 8, burstPause: [0.14, 0.28], sightRange: 72, hearingMul: 1.15,
  },
};

const ARMOR_COST = { light: 400, regen: 650, heavy: 1000 };
const ARMOR_RANK = { light: 1, regen: 1, heavy: 2 };

// ─────────────────────────────────────────────────────────────────────────
// Bot
// ─────────────────────────────────────────────────────────────────────────
export class Bot {
  constructor(opts) {
    this.id = opts.id;
    this.team = opts.team;
    this.slotIndex = opts.slotIndex ?? 0;
    this.isHuman = !!opts.isHuman;
    this.name = opts.name || opts.id;
    this.agentId = opts.agentId || 'sage';
    this.agent = getAgent(this.agentId) || { id: this.agentId, name: this.agentId, colors: { hair: '#333', top: '#2a5', accent: '#9fd', dark: '#172', skin: '#e8c4a0' } };
    this.colors = this.agent.colors;
    this.rng = opts.rng || Math.random;
    this.diff = opts.diff || BOT_DIFFICULTY.normal;
    this.nav = opts.nav;
    this.world = opts.world;
    this.ai = null;

    // 身体尺寸与导航边物理校验一致（r=0.33 / h=1.75 / 台阶 0.46）
    this.r = 0.33; this.h = 1.75; this.eye = 1.58;
    // S16.76 官方蓝本图：官方导航节点净空 0.455m，但体素碰撞含场景低矮装饰/花坛凸出，AI 水平碰撞用 0.10m 贴官方导航走，避免卡在 0.3m 小摆件上；竖直落地仍按 0.33m
    this.rMove = opts.official ? 0.10 : this.r;
    this.pos = { x: 0, y: 0, z: 0 };
    this.spawn = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.grounded = true;
    this.fallStartY = null;
    this.yaw = 0; this.pitch = 0; this.moveYaw = 0; this.holdYaw = 0; this.postYaw = 0;
    this.phaseSeed = this.rng() * Math.PI * 2;

    // 生命 / 状态
    this.alive = true;
    this.hp = 100;
    this.shield = 0;
    this.hitboxes = null;
    this.hitFlash = 0;
    this.slowTimer = 0;
    this.lastHurtAt = -99;
    this.lastAttackerId = null;
    this.deathAt = null;

    // 武器
    this.weaponId = 'classic';
    this.weaponSlot = 'sidearm';
    this.weaponCache = new Map();
    this.weapon = getWeapon('classic');
    this.ws = null;
    this.burstLeft = 0;
    this.burstPause = 0;

    // AI 感知 / 战斗
    this.clock = 0;
    this.visibleId = null;
    this.visibleDist = Infinity;
    this.targetId = null;
    this.lastSeen = null;
    this.reactTimer = 0;
    this.aimHead = false;
    this.nextScan = 0;
    this.alertUntil = 0;
    this.intel = null;
    this.heard = null;

    // 任务 / 导航
    this.mission = 'idle';
    this.path = null;
    this.pathIdx = 0;
    this.goalKey = '';
    this.goalPos = null;
    this.exactEnd = false;
    this.retryAt = 0;
    this.wantsMove = false;
    this.planting = false;
    this.plantT = 0;
    this.plantCooldown = 0;
    this.defusing = false;
    this.defuseCancelCooldown = 0;
    this.isRetriever = false;
    this.movedDist = 0;
    this.stuckTime = 0;
    this.stuckAccum = 0;
    this.stuckRepaths = 0;
    this.stepDist = 0;
    this.walkMode = false;

    // 人类玩家接入
    this.humanFire = false;
    this.humanReload = false;
    this.humanUse = false;
    this.humanClickBuf = 0; // S16.60：半自动点击缓冲（秒），按下沿触发一次，长按不再连发
    this.movingNow = false;
    this.humanCtx = { speedRatio: 0, grounded: true, ads: false };

    this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, deaths: 0, damage: 0, plants: 0, defuses: 0 };
    this.roundStats = { kills: 0, deaths: 0, damage: 0, plants: 0, defuses: 0 };
    this.skillState = createSkillState(this.agentId);
    this.resetAt({ x: 0, y: 0, z: 0 }, { yaw: 0 });
  }

  /** 装备武器（回合开始自动购买后调用 / 换枪时调用） */
  setupWeapon(weaponId) {
    const w = getWeapon(weaponId) || getWeapon('classic');
    this.weaponId = w.id;
    this.weapon = w;
    this.ws = new WeaponSystem(w, { reserve: Infinity, rng: this.rng, comfort: this.isHuman });
    if (this.isHuman) this.ws.comfort = true; // S16.64：真人玩家自研舒适枪感层
    this.ws.startEquip();
    this.burstLeft = 0;
    this.burstPause = 0;
    this.planting = false;
    this.plantT = 0;
    this.defusing = false;
  }

  /** 回合开始重置到出生点 */
  resetAt(spawn, opts = {}) {
    const keptUlt = this.skillState ? (this.skillState.ultPoints || 0) : 0;
    this.spawn = { x: spawn.x, y: spawn.y || 0, z: spawn.z };
    this.pos = { x: spawn.x, y: spawn.y || 0, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.grounded = true;
    this.fallStartY = null;
    this.alive = true;
    this.hp = 100;
    this.shield = opts.shield || 0;
    this.hitFlash = 0;
    this.slowTimer = 0;
    this.lastHurtAt = -99;
    this.lastAttackerId = null;
    this.deathAt = null;
    this.yaw = opts.yaw || 0; this.pitch = 0; this.moveYaw = this.yaw; this.holdYaw = this.yaw; this.postYaw = this.yaw;
    this.visibleId = null; this.visibleDist = Infinity; this.targetId = null; this.lastSeen = null;
    this.reactTimer = 0; this.aimHead = false; this.nextScan = 0;
    this.alertUntil = 0; this.intel = null; this.heard = null;
    this.mission = 'idle';
    this.path = null; this.pathIdx = 0; this.goalKey = ''; this.goalPos = null; this.exactEnd = false; this.retryAt = 0;
    this.wantsMove = false;
    this.planting = false; this.plantT = 0; this.plantCooldown = 0;
    this.defusing = false; this.defuseCancelCooldown = 0;
    this.isRetriever = false;
    this.burstLeft = 0; this.burstPause = 0;
    this.stuckTime = 0; this.stuckAccum = 0; this.stuckRepaths = 0; this.stepDist = 0;
    this.humanFire = false; this.humanReload = false; this.humanUse = false;
    this.humanClickBuf = 0;
    this.roundStats = { kills: 0, deaths: 0, damage: 0, plants: 0, defuses: 0 };
    this.weaponCache = new Map();
    if (opts.weaponId) {
      this.weaponSlot = opts.weaponSlot || 'primary';
      this.setupWeapon(opts.weaponId);
    } else if (this.ws) this.ws.startEquip();
    if (this.ws) this.weaponCache.set(this.weaponSlot, this.ws);
    this.syncHitboxes();
  }

  syncHitboxes() {
    this.hitboxes = this.alive ? createHitboxes(this.pos, this.yaw) : null;
  }

  cancelPlant(reason = 'cancel') {
    if (!this.planting) return;
    this.planting = false;
    this.plantT = 0;
    this.plantCooldown = 0.7;
    if (this.ai) this.ai.emit({ type: 'plantCancel', actorId: this.id, reason });
  }

  cancelDefuseSelf(reason = 'cancel') {
    if (!this.defusing) return;
    this.defusing = false;
    this.defuseCancelCooldown = 0.6;
    if (this.ai) {
      this.ai.match.cancelDefuse();
      this.ai.emit({ type: 'defuseCancel', actorId: this.id, reason });
    }
  }

  // ── 听觉 / 队友报点 ──
  receiveIntel(info) {
    if (!this.alive || this.isHuman) return;
    if (this.visibleId) return;
    if (!this.intel || info.t >= this.intel.t) {
      this.intel = { x: info.x, z: info.z, t: info.t };
      this.alertUntil = Math.max(this.alertUntil, info.t + 2.0);
    }
  }

  hear(noise) {
    if (!this.alive || this.isHuman) return;
    if (!this.heard || noise.t >= this.heard.t) this.heard = noise;
    this.alertUntil = Math.max(this.alertUntil, noise.t + 1.8);
  }

  // ── 转向 ──
  steerYaw(desiredYaw, dt, mul = 1) {
    const maxStep = this.diff.turnSpeed * DEG * mul * dt;
    const d = angleDiff(desiredYaw, this.yaw);
    if (Math.abs(d) <= maxStep) this.yaw = normYaw(desiredYaw);
    else this.yaw = normYaw(this.yaw + Math.sign(d) * maxStep);
  }

  steerPitch(desiredPitch, dt, mul = 1) {
    const maxStep = this.diff.turnSpeed * DEG * mul * dt;
    const d = desiredPitch - this.pitch;
    if (Math.abs(d) <= maxStep) this.pitch = desiredPitch;
    else this.pitch += Math.sign(d) * maxStep;
    this.pitch = clamp(this.pitch, -1.35, 1.35);
  }

  // ── 感知 ──
  perceive() {
    const now = this.clock;
    if (now < this.nextScan) {
      if (this.visibleId) {
        const e = this.ai.actors.get(this.visibleId);
        if (!e || !e.alive) { this.visibleId = null; this.visibleDist = Infinity; }
        else this.visibleDist = dist3D(this.pos, e.pos);
      }
      return;
    }
    this.nextScan = now + 0.07 + this.slotIndex * 0.004;

    const eye = { x: this.pos.x, y: this.pos.y + this.eye, z: this.pos.z };
    const fwd = yawForward(this.yaw);
    const alerted = this.alertUntil > now || now - this.lastHurtAt < 2.0;
    const enemies = this.ai.actorsOfTeam(this.team === 'team0' ? 'team1' : 'team0');
    let best = null, bestD = Infinity, current = null;
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d2 = Math.hypot(dx, dz);
      if (d2 > this.diff.sightRange) continue;
      if (!alerted && d2 > 5.5) {
        const inv = 1 / Math.max(0.001, d2);
        if ((fwd.x * dx + fwd.z * dz) * inv < 0.55) continue; // 约 57° 半角视野
      }
      const tgt = { x: e.pos.x, y: e.pos.y + 1.16, z: e.pos.z };
      const vx = tgt.x - eye.x, vy = tgt.y - eye.y, vz = tgt.z - eye.z;
      const dl = Math.hypot(vx, vy, vz);
      if (dl < 0.05) continue;
      const dir = { x: vx / dl, y: vy / dl, z: vz / dl };
      const wall = raycastWorld(this.world, eye, dir, dl);
      if (wall && wall.t < dl - 0.42) continue;
      // 官方：烟雾遮蔽视野、屏障墙阻挡视线（真正遮住 Bot 的视线，而不是纯装饰）
      if (this.ai.hasLineOfSight && !this.ai.hasLineOfSight(eye, tgt)) continue;
      if (e.id === this.visibleId) current = { e, d: dl };
      if (dl < bestD) { bestD = dl; best = e; }
    }
    // 当前目标仍可见且没有明显更近的威胁 → 不来回切枪口
    let chosen = best;
    if (current && best && current.e.id !== best.id && current.d <= bestD * 1.3) chosen = current.e;

    if (chosen) {
      const isNew = this.visibleId !== chosen.id || !this.lastSeen || this.lastSeen.id !== chosen.id;
      if (isNew) {
        const recent = this.lastSeen && this.lastSeen.id === chosen.id && now - this.lastSeen.t < 0.65;
        if (!recent) {
          const [r0, r1] = this.diff.reaction;
          this.reactTimer = randRange(this.rng, r0, r1) * (alerted ? 0.86 : 1);
          this.aimHead = this.rng() < this.diff.headProb;
        }
        const firstSpot = !this.lastSeen || this.lastSeen.id !== chosen.id || now - this.lastSeen.t > 1.5;
        if (firstSpot) this.ai.shareIntel(this, chosen);
      }
      this.visibleId = chosen.id;
      this.targetId = chosen.id;
      this.visibleDist = dist3D(this.pos, chosen.pos);
      this.lastSeen = { id: chosen.id, x: chosen.pos.x, y: chosen.pos.y, z: chosen.pos.z, t: now };
    } else {
      this.visibleId = null;
      this.visibleDist = Infinity;
      if (this.targetId && this.lastSeen && now - this.lastSeen.t > 5.0) this.targetId = null;
    }
  }

  // ── 移动 ──
  applyMove(dt, vx, vz) {
    const px = this.pos.x, pz = this.pos.z;
    const wasGrounded = this.grounded;
    if (wasGrounded) this.fallStartY = this.pos.y;
    this.vel.x = vx; this.vel.z = vz;
    this.vel.y = Math.max(-32, this.vel.y - MOVEMENT.gravity * dt);
    moveHorizontal(this.world, this.pos, vx * dt, vz * dt, this.rMove, this.h, 0.46);
    const vr = moveVertical(this.world, this.pos, this.vel.y * dt, this.r, this.h);
    if (vr && vr.landed) { this.vel.y = 0; this.grounded = true; }
    else if (this.grounded && this.vel.y <= 0 && snapDown(this.world, this.pos, this.r, 0.5)) { this.vel.y = 0; this.grounded = true; }
    else if (!vr || !vr.landed) this.grounded = false;
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;
    // 落地坠落伤害（官方：约 8m 起 15 点，17m 致命 100，无视护盾）
    if (wasGrounded && !this.grounded) { if (this.fallStartY == null) this.fallStartY = this.pos.y; }
    else if (!wasGrounded && this.grounded) {
      const fallH = (this.fallStartY ?? this.pos.y) - this.pos.y;
      this.fallStartY = null;
      const nowT = this.ai ? this.ai.clock : 0;
      const immune = this.agentId === 'waylay' && nowT < (this.waylayNoFallUntil || 0);
      const startH = RULES.fallStart + (this.agentId === 'raze' && nowT < (this.razeBoostUntil || 0) ? 6 : 0);
      if (fallH >= startH && this.ai && this.alive && !immune) {
        const dmg = Math.min(RULES.fallMaxDamage, RULES.fallMinDamage + (fallH - startH) * (RULES.fallMaxDamage - RULES.fallMinDamage) / (RULES.fallLethal - startH));
        this.ai.damageActor(this, dmg, { attackerId: null, weaponId: null, zone: 'body', ignoreShield: true, fall: true });
      }
    }
    if (this.grounded) this.fallStartY = this.pos.y;
    if (this.pos.y < -25) { this.pos.x = this.spawn.x; this.pos.y = this.spawn.y; this.pos.z = this.spawn.z; this.vel.x = this.vel.y = this.vel.z = 0; }
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    this.movedDist = moved;
    this.movingNow = moved > 0.012;
    return moved;
  }

  holdPosition(dt) {
    this.applyMove(dt, 0, 0);
  }

  setGoalTo(goal, opts = {}) {
    if (!goal) { this.wantsMove = false; return; }
    const exact = !!opts.exactEnd;
    const key = goal.x.toFixed(1) + ',' + goal.z.toFixed(1) + (exact ? 'e' : 'n');
    if (key === this.goalKey && this.path) {
      if (this.pathIdx < this.path.length) { this.wantsMove = true; return; }
      const end = this.path.length ? this.path[this.path.length - 1] : null;
      const atEnd = end ? Math.hypot(this.pos.x - end.x, this.pos.z - end.z) < 0.9 : true;
      if (atEnd) { this.wantsMove = true; return; }
      if (this.clock < this.retryAt) { this.wantsMove = false; return; }
    }
    this.goalKey = key;
    this.goalPos = { x: goal.x, y: goal.y ?? 0, z: goal.z };
    this.exactEnd = exact;
    this.goalStale = false;
    const path = this.nav.findPath(this.pos, goal, { exactEnd: exact });
    if (!path || !path.length) {
      this.path = [];
      this.pathIdx = 0;
      this.retryAt = this.clock + 0.7;
      this.wantsMove = false;
      return;
    }
    this.path = path;
    this.pathIdx = 0;
    this.retryAt = 0;
    this.stuckTime = 0;
    this.stuckAccum = 0;
    this.wantsMove = true;
  }

  followPath(dt) {
    if (!this.wantsMove || !this.path || this.pathIdx >= this.path.length) {
      this.holdPosition(dt);
      return false;
    }
    let wp = this.path[this.pathIdx];
    let dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
    let dist = Math.hypot(dx, dz);
    const isLast = this.pathIdx === this.path.length - 1;
    const tol = isLast ? 0.26 : 0.15;
    while (this.pathIdx < this.path.length - 1 && dist < tol) {
      this.pathIdx++;
      wp = this.path[this.pathIdx];
      dx = wp.x - this.pos.x; dz = wp.z - this.pos.z;
      dist = Math.hypot(dx, dz);
    }
    if (dist < 0.05 && this.pathIdx >= this.path.length - 1) {
      this.holdPosition(dt);
      return false;
    }
    const nx = dx / Math.max(0.001, dist), nz = dz / Math.max(0.001, dist);
    this.moveYaw = yawToDir(dx, dz);
    let speed = MOVEMENT.run * (this.walkMode ? MOVEMENT.walkMul : 1);
    if (this.slowTimer > 0) speed *= MOVEMENT.hitSlowMul;
    if (this.skillState) speed *= moveSpeedMul(this.skillState);
    if (this.ai && this.ai.match.state.phase === 'buy') speed = 0;
    const step = Math.min(speed * dt, dist);
    const vx = (nx * step) / Math.max(1e-5, dt), vz = (nz * step) / Math.max(1e-5, dt);
    const moved = this.applyMove(dt, vx, vz);

    if (speed > 1 && moved > 0.005) {
      this.stepDist += moved;
      if (this.stepDist >= MOVEMENT.footstepStride) {
        this.stepDist -= MOVEMENT.footstepStride;
        this.ai.emitNoise({ x: this.pos.x, y: this.pos.y, z: this.pos.z, team: this.team, sourceId: this.id, kind: 'step', radius: 23 });
      }
    }
    // 卡住检测：0.7s 内位移不足 0.15m → 重新寻路
    this.stuckTime += dt;
    this.stuckAccum += moved;
    if (this.stuckTime >= 0.7) {
      if (this.stuckAccum < 0.15 && this.wantsMove) {
        this.path = null;
        this.goalKey = '';
        this.retryAt = 0;
        this.stuckRepaths++;
        this.ai.stats.stuck++;
        this.ai.emit({ type: 'stuck', actorId: this.id, pos: { ...this.pos } });
      }
      this.stuckTime = 0; this.stuckAccum = 0;
    }
    return true;
  }

  // ── 任务决策 ──
  // 死斗：看到敌人就交给战斗逻辑处理；否则在全图目标点之间巡逻
  updateTdmMission(dt) {
    if (this.visibleId) {
      const e = this.ai.actors.get(this.visibleId);
      if (e && e.alive) { this.mission = 'engage'; return; }
    }
    const now = this.clock;
    const arrived = this.tdmGoalPos && dist2D(this.pos, this.tdmGoalPos) < 1.7;
    if (!this.tdmGoal || now >= (this.tdmGoalUntil || 0) || arrived) {
      this.tdmGoal = this.ai.pickTdmGoal(this);
      this.tdmGoalPos = this.tdmGoal;
      this.tdmGoalUntil = now + 9 + this.rng() * 7;
    }
    if (this.tdmGoal) { this.mission = 'roam'; this.setGoalTo(this.tdmGoal); }
  }

  updateMission(dt) {
    const match = this.ai.match;
    if (match.cfg.mode === 'tdm') { this.updateTdmMission(dt); return; }
    const st = match.state, spike = st.spike;
    if (this.plantCooldown > 0) this.plantCooldown = Math.max(0, this.plantCooldown - dt);
    if (this.defuseCancelCooldown > 0) this.defuseCancelCooldown = Math.max(0, this.defuseCancelCooldown - dt);
    // 通道状态与实际对局状态对齐
    if (this.defusing && (!st.defusing || st.defusing.playerId !== this.id)) this.defusing = false;
    if (this.planting && !(spike.state === 'carried' && spike.carrierId === this.id)) this.planting = false;

    // 相位进入下包后 / 结束后由 Bot.update 统一走 postplant
    if (st.phase === 'planted') {
      if (this.planting) this.cancelPlant('phase');
      this.walkMode = false;
      const side = st.sides[this.team];
      if (side === 'attack') {
        this.mission = 'postplant';
        this.setGoalTo(this.postSpot || this.plantSpot);
        return;
      }
      // 防守：最近者拆包，其余人回防架点
      this.mission = 'defend';
      const defId = this.ai.teamDefuser[this.team];
      if (defId === this.id && spike.pos) {
        if (this.defusing) {
          this.wantsMove = false;
          if (this.visibleId && !this.defusingBlockedByEnemy()) this.cancelDefuseSelf('enemy');
        }
        if (this.defusing) {
          this.mission = 'defuse';
          this.aimAtSpike(dt, spike.pos);
          return;
        }
        if (this.visibleId && this.visibleEnemyWithin(11)) {
          // 有可见敌人贴脸：先停手反击，不开始拆包
          this.wantsMove = false;
          return;
        }
        this.setGoalTo(spike.pos, { exactEnd: true });
        const d = dist2D(this.pos, spike.pos), dy = Math.abs(this.pos.y - spike.pos.y);
        if (d <= 1.7 && dy < 2.0) {
          this.wantsMove = false;
          this.planting = false;
          if (!st.defusing && this.defuseCancelCooldown <= 0) {
            const ok = match.defuseStart(this.id);
            if (ok) {
              this.defusing = true;
              this.ai.emit({ type: 'defuseStart', actorId: this.id, resumeFrom: st.defusing?.progress || 0 });
            }
          }
          if (this.defusing) this.aimAtSpike(dt, spike.pos);
          return;
        }
        // 还在赶路
        return;
      }
      // 非拆包者：回防架点 / 掩护拆包
      this.defusing = false;
      this.mission = 'retake';
      this.setGoalTo(this.retakeSpot || this.holdSpot);
      if (this.retakeSpot) {
        const d = dist2D(this.pos, this.retakeSpot);
        if (d < 1.4) this.walkMode = false;
      }
      return;
    }

    const side = st.sides[this.team];
    if (side === 'attack') {
      if (spike.state === 'carried' && spike.carrierId === this.id) {
        this.mission = 'carry';
        const goal = this.plantSpot;
        this.setGoalTo(goal);
        const d = goal ? dist2D(this.pos, goal) : 99;
        const dy = goal ? Math.abs(this.pos.y - goal.y) : 99;
        const atSpot = d <= 1.9 && dy < 2.2;
        if (atSpot && this.plantCooldown <= 0) {
          if (this.visibleId && this.visibleEnemyWithin(22)) { this.cancelPlant('enemy'); this.wantsMove = false; return; }
          if (!this.planting) {
            this.planting = true;
            this.plantT = 0;
            this.ai.emit({ type: 'plantStart', actorId: this.id, pos: { ...this.pos } });
          }
          this.plantT += dt;
          this.wantsMove = false;
          if (this.plantT >= match.cfg.plantTime) {
            this.planting = false;
            this.plantT = 0;
            const pos = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
            const ok = match.plant(this.id, pos);
            if (ok) {
              this.ai.emit({ type: 'plantDone', actorId: this.id, pos });
            } else this.plantCooldown = 0.8;
          }
          return;
        }
        if (this.planting && !atSpot) this.cancelPlant('move');
        return;
      }
      if (this.planting) this.cancelPlant('move');
      if ((spike.state === 'dropped' || spike.state === 'ground') && spike.pos) {
        if (this.isRetriever) {
          this.mission = 'retrieve';
          this.setGoalTo(spike.pos, { exactEnd: true });
          if (dist2D(this.pos, spike.pos) <= 1.7 && Math.abs(this.pos.y - spike.pos.y) < 2.0) {
            if (match.pickUpSpike(this.id)) this.ai.emit({ type: 'pickup', actorId: this.id });
          }
          return;
        }
        this.mission = 'escort';
        this.setGoalTo(this.prePost);
        return;
      }
      this.mission = 'approach';
      this.setGoalTo(this.prePost);
      return;
    }

    // 防守方 · 未下包：架点
    this.defusing = false;
    this.mission = 'hold';
    this.setGoalTo(this.holdSpot);
  }

  visibleEnemyWithin(range) {
    if (!this.visibleId) return false;
    const e = this.ai.actors.get(this.visibleId);
    return !!(e && e.alive && dist3D(this.pos, e.pos) <= range);
  }

  defusingBlockedByEnemy() {
    // 贴脸可见敌人（<= 9m）且有交火压力时取消拆包先反击；远距离敌人则继续拆（时间不够也要赌）
    if (!this.visibleId) return false;
    const e = this.ai.actors.get(this.visibleId);
    if (!e || !e.alive) return false;
    return dist3D(this.pos, e.pos) <= 9 && (this.hp < 65 || this.clock - this.lastHurtAt < 1.0 || dist3D(this.pos, e.pos) <= 4.5);
  }

  aimAtSpike(dt, sp) {
    const dx = sp.x - this.pos.x, dz = sp.z - this.pos.z;
    const dy = (sp.y ?? this.pos.y) - (this.pos.y + this.eye);
    this.steerYaw(yawToDir(dx, dz), dt, 1);
    this.steerPitch(clamp(Math.atan2(dy, Math.max(0.25, Math.hypot(dx, dz))), -1.15, 0.2), dt, 1);
  }

  aimAtEnemy(dt, enemy) {
    const tx = enemy.pos.x, ty = enemy.pos.y + (this.aimHead ? 1.66 : 1.2), tz = enemy.pos.z;
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const dy = ty - (this.pos.y + this.eye);
    const d2 = Math.hypot(dx, dz);
    const desYaw = yawToDir(dx, dz);
    const desPitch = Math.atan2(dy, Math.max(0.15, d2));
    const d = Math.hypot(d2, dy);
    const amp = this.diff.aimErrorDeg * 0.26 * DEG * (0.7 + Math.min(1, d / 32) * 0.55);
    const t = this.clock + this.phaseSeed;
    const swayYaw = Math.sin(t * 1.9) * amp + Math.sin(t * 0.72 + 1.3) * amp * 0.5;
    const swayPitch = Math.cos(t * 1.35 + 0.4) * amp * 0.55;
    const mul = this.reactTimer > 0 ? 0.55 : 1;
    this.steerYaw(normYaw(desYaw + swayYaw), dt, mul);
    this.steerPitch(clamp(desPitch + swayPitch, -1.3, 1.3), dt, mul);
  }

  idleLook(dt) {
    const now = this.clock;
    if (this.lastSeen && now - this.lastSeen.t < 1.4) {
      const dx = this.lastSeen.x - this.pos.x, dz = this.lastSeen.z - this.pos.z;
      const dy = (this.lastSeen.y + 1.15) - (this.pos.y + this.eye);
      this.steerYaw(yawToDir(dx, dz), dt, 0.9);
      this.steerPitch(clamp(Math.atan2(dy, Math.max(0.3, Math.hypot(dx, dz))), -1.2, 1.2), dt, 0.9);
      return;
    }
    if (this.intel && now - this.intel.t < 2.0) {
      this.steerYaw(yawToDir(this.intel.x - this.pos.x, this.intel.z - this.pos.z), dt, 0.9);
      return;
    }
    if (this.heard && now - this.heard.t < 1.8) {
      this.steerYaw(yawToDir(this.heard.x - this.pos.x, this.heard.z - this.pos.z), dt, 0.9);
      return;
    }
    if (this.wantsMove && this.path && this.pathIdx < this.path.length) {
      const isLast = this.pathIdx === this.path.length - 1;
      const wp = this.path[this.pathIdx];
      const near = Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < (isLast ? 0.5 : 0.6);
      if (!near) { this.steerYaw(this.moveYaw, dt, 0.7); this.steerPitch(0, dt, 0.5); return; }
    }
    // 站立架点 / 扫视
    const base = this.mission === 'postplant' ? this.postYaw : this.holdYaw;
    const desired = normYaw(base + Math.sin(now * 0.55 + this.phaseSeed) * 0.48);
    this.steerYaw(desired, dt, 0.55);
    this.steerPitch(0, dt, 0.5);
  }

  // ── 武器 ──
  botCtx() {
    return { speedRatio: this.movingNow ? 1 : 0, grounded: true, crouched: false, ads: false, time: this.clock };
  }

  updateCombat(dt, inCombat) {
    const ws = this.ws;
    if (!ws) return;
    const ctx = this.botCtx();
    if (!inCombat) {
      ws.releaseTrigger();
      this.burstLeft = 0;
      if (!ws.reloading && ws.equipTimer <= 0 && this.weapon.mag > 0) {
        const low = ws.ammo <= Math.max(1, Math.floor(this.weapon.mag * 0.25));
        if ((ws.ammo <= 0 || (low && ws.sinceShot > 1.0)) && ws.startReload()) {
          this.ai.emit({ type: 'reloadStart', actorId: this.id, weaponId: this.weaponId });
        }
      }
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      return;
    }
    if (ws.equipTimer > 0 || ws.reloading) {
      ws.releaseTrigger();
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      return;
    }
    if (ws.ammo <= 0) {
      ws.releaseTrigger();
      if (ws.startReload()) this.ai.emit({ type: 'reloadStart', actorId: this.id, weaponId: this.weaponId });
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      return;
    }
    const enemy = this.visibleId ? this.ai.actors.get(this.visibleId) : null;
    if (!enemy || !enemy.alive) { ws.releaseTrigger(); this.burstLeft = 0; this.burstPause = 0; return; }
    // 是否对准（防止在转头途中甩枪开火）
    const ty = enemy.pos.y + (this.aimHead ? 1.66 : 1.2);
    const dx = enemy.pos.x - this.pos.x, dz = enemy.pos.z - this.pos.z, dy = ty - (this.pos.y + this.eye);
    const wantYaw = yawToDir(dx, dz), wantPitch = Math.atan2(dy, Math.max(0.15, Math.hypot(dx, dz)));
    const aligned = Math.abs(angleDiff(wantYaw, this.yaw)) < 0.13 && Math.abs(wantPitch - this.pitch) < 0.17;
    const ready = this.reactTimer <= 0 && aligned;
    if (!ready) {
      ws.releaseTrigger();
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      return;
    }
    if (this.burstPause > 0) {
      this.burstPause = Math.max(0, this.burstPause - dt);
      ws.releaseTrigger();
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      return;
    }
    const mode = effectiveFireMode(this.weapon, false).mode;
    if (this.burstLeft <= 0) {
      const d = this.diff;
      this.burstLeft = mode === 'auto' || mode === 'burst'
        ? Math.floor(randRange(this.rng, d.burstMin, d.burstMax + 0.999))
        : (this.rng() < 0.45 ? 2 : 1);
      if (this.burstLeft < 1) this.burstLeft = 1;
    }
    if (mode === 'auto' || mode === 'burst') {
      ws.held = true;
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
    } else {
      if (ws.cooldown <= 0) {
        const ev = ws.pressTrigger(ctx);
        ws.releaseTrigger();
        if (ev && ev.type === 'shot') this.ai.handleWeaponEvents(this, [ev]);
      }
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
    }
  }

  // ── 每帧更新 ──
  update(dt) {
    this.clock = this.ai.clock;
    if (!this.alive) return;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.skillState && this.ai.match.state.phase !== 'buy') tickSkillState(this.skillState, dt);
    if (this.skillState && !canAct(this.skillState)) {
      // 震荡 / 束缚控制：无法行动，仅做武器冷却与碰撞同步
      if (this.ws) { this.ws.releaseTrigger(); const evs = this.ws.update(dt, this.botCtx()); if (evs && evs.length) this.ai.handleWeaponEvents(this, evs); }
      this.planting = false; this.plantT = 0; this.defusing = false;
      this.holdPosition(dt); this.syncHitboxes();
      return;
    }
    const phase = this.ai.match.state.phase;
    if (phase === 'buy') {
      if (this.ws) {
        const ctx = this.botCtx();
        const evs = this.ws.update(dt, ctx);
        if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      }
      this.holdPosition(dt);
      this.yaw = this.holdYaw;
      this.pitch = 0;
      this.syncHitboxes();
      return;
    }
    if (phase !== 'live' && phase !== 'planted') {
      if (this.ws) this.ws.releaseTrigger();
      this.planting = false; this.plantT = 0;
      this.defusing = false;
      this.holdPosition(dt);
      this.syncHitboxes();
      return;
    }

    this.perceive();
    this.updateMission(dt);

    // 若正在下包 / 拆包，则不能开火（该帧已由 updateMission 设定 wantsMove=false）
    const channeling = this.planting || this.defusing;
    if (this.reactTimer > 0) this.reactTimer = Math.max(0, this.reactTimer - dt);

    if (channeling) {
      if (this.ws) {
        this.ws.releaseTrigger();
        const evs = this.ws.update(dt, this.botCtx());
        if (evs && evs.length) this.ai.handleWeaponEvents(this, evs);
      }
      this.holdPosition(dt);
      if (this.defusing) this.aimAtSpike(dt, this.ai.match.state.spike.pos || { x: this.pos.x, y: this.pos.y, z: this.pos.z - 1 });
      this.syncHitboxes();
      return;
    }

    const enemy = this.visibleId ? this.ai.actors.get(this.visibleId) : null;
    const inCombat = !!(enemy && enemy.alive);
    if (inCombat) {
      const ed = dist3D(this.pos, enemy.pos);
      const pathActive = !!(this.path && this.pathIdx < this.path.length) && this.wantsMove;
      // 远距离 / 正在赶关键任务（拆包、下包、回防）时：边跑边瞄；近处才停步对枪
      if (pathActive && ed > 18) {
        this.followPath(dt);
        this.aimAtEnemy(dt, enemy);
        this.updateCombat(dt, ed <= 38);
      } else {
        this.aimAtEnemy(dt, enemy);
        this.updateCombat(dt, true);
        this.holdPosition(dt);
      }
    } else {
      this.followPath(dt);
      this.idleLook(dt);
      this.updateCombat(dt, false);
    }
    this.syncHitboxes();
  }

  /** 快照（HUD / 场景 / 测试） */
  snapshot() {
    return {
      id: this.id, name: this.name, team: this.team, agentId: this.agentId, isHuman: this.isHuman,
      slotIndex: this.slotIndex, alive: this.alive, hp: this.hp, shield: this.shield,
      weaponId: this.weaponId, ammo: this.ws ? this.ws.ammo : 0,
      reloading: !!(this.ws && this.ws.reloading), planting: this.planting, defusing: this.defusing,
      mission: this.mission, visibleId: this.visibleId,
      x: +this.pos.x.toFixed(3), y: +this.pos.y.toFixed(3), z: +this.pos.z.toFixed(3),
      yaw: +this.yaw.toFixed(4), pitch: +this.pitch.toFixed(4),
      hostile: false, hitFlash: this.hitFlash, grounded: this.grounded, moving: this.movedDist > 0.01,
      kills: this.stats.kills, deaths: this.stats.deaths, damage: this.stats.damage,
      shots: this.stats.shots, hits: this.stats.hits, plants: this.stats.plants, defuses: this.stats.defuses,
      roundStats: { ...this.roundStats },
      ultPoints: this.skillState ? this.skillState.ultPoints : 0,
      ultMax: this.skillState ? this.skillState.ultCost : 8,
      ultReady: !!(this.skillState && this.skillState.ultPoints >= this.skillState.ultCost),
      skills: this.skillState ? { ...this.skillState.charges } : { c: 0, q: 0, e: 0 },
      statuses: this.skillState ? statusList(this.skillState) : [],
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// 规划辅助：出生点 / 环形点位 / 站点平面
// ─────────────────────────────────────────────────────────────────────────
const otherTeam = (t) => (t === 'team0' ? 'team1' : 'team0');
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };

function copySpot(s) { return { x: s.x, y: s.y ?? 0, z: s.z }; }

function makeSpawnSpots(nav, anchor) {
  const from = { x: anchor.x, z: anchor.z };
  const out = [];
  const push = (s) => {
    if (!s) return false;
    if (out.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 0.7)) return false;
    if (Math.hypot(s.x - anchor.x, s.z - anchor.z) > 3.4) return false;
    if (!nav.findPath(from, s, {})) return false;
    out.push({ x: s.x, y: s.y, z: s.z });
    return true;
  };
  const base = nav.snap(anchor.x, anchor.z, 10);
  if (base) push(base);
  for (let i = 0; i < 10 && out.length < 5; i++) {
    const ang = i * 2.399963 + 0.5;
    const r = 0.75 + (i % 4) * 0.55;
    push(nav.snap(anchor.x + Math.sin(ang) * r, anchor.z + Math.cos(ang) * r, 10));
  }
  for (const [ox, oz] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    if (out.length >= 5) break;
    push(nav.snap(anchor.x + ox, anchor.z + oz, 12));
  }
  while (out.length < 5) out.push(copySpot(out[0] || { x: anchor.x, y: anchor.y || 0, z: anchor.z }));
  return out;
}

/** 在中心周围半径 [rMin,rMax] 生成 n 个可走且从 from 可达的环形点位 */
function ringSpots(nav, center, n, rMin, rMax, baseAngle, rng, from = null) {
  const out = [];
  const start = baseAngle + (rng() - 0.5) * 0.5;
  const tryAdd = (x, z) => {
    const s = nav.snap(x, z, 8);
    if (!s) return false;
    if (Math.hypot(s.x - center.x, s.z - center.z) > rMax + 3.0) return false;
    if (out.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 1.2)) return false;
    if (from && !nav.findPath(from, { x: s.x, z: s.z }, {})) return false;
    out.push({ x: s.x, y: s.y, z: s.z });
    return true;
  };
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const ringIdx = Math.floor(i / n);
    const ang = start + (i % n) * (2 * Math.PI / n) + (rng() - 0.5) * 0.32;
    const r = rMin + (rMax - rMin) * ((ringIdx % 3) * 0.45 + rng() * 0.22);
    if (!tryAdd(center.x + Math.sin(ang) * r, center.z + Math.cos(ang) * r) && ringIdx >= 3) break;
  }
  // 兜底：向内收拢继续找
  for (let i = 0; i < 24 && out.length < n; i++) {
    const ang = start + i * 1.1;
    const r = 1.2 + (i % 5) * 0.8;
    tryAdd(center.x + Math.sin(ang) * r, center.z + Math.cos(ang) * r);
  }
  while (out.length < n) {
    const s = nav.snap(center.x + (out.length - n) * 0.8, center.z, 10) || { x: center.x, y: 0, z: center.z };
    out.push({ x: s.x, y: s.y ?? 0, z: s.z });
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────
// createBotMatch
// ─────────────────────────────────────────────────────────────────────────
/**
 * @param {object} opts
 *   map           buildGridMap() 地图对象（必填）
 *   nav           buildNav(map)（省略则现场构建）
 *   seed          随机种子
 *   difficulty    'easy' | 'normal' | 'hard'
 *   match         createMatch 配置（roundsToWin / half / buyTime / roundTime / spikeTime / postRound ...）
 *   playerId      人类玩家 id（如 't0_p1'）；需同时传 autopilot:false 才由外部操作
 *   autopilot     默认 true：即使给了 playerId 也由 AI 接管；false：playerId 为人类操作位
 *   agents        可选 { team0: [...5], team1: [...5] } 或 { team0Agents, team1Agents }
 */
export function createBotMatch(opts = {}) {
  const map = opts.map;
  if (!map) throw new Error('createBotMatch requires map');
  const nav = opts.nav || buildNav(map);
  const rng = makeRng(opts.seed ?? 20261218);
  const diffName = opts.difficulty || 'normal';
  const diff = BOT_DIFFICULTY[diffName] || BOT_DIFFICULTY.normal;
  const match = createMatch(opts.match || {});
  const economy = createEconomy({ match });
  const autopilot = opts.autopilot ?? true;
  const humanId = (opts.playerId && !autopilot) ? opts.playerId : null;
  const autoSkills = !!opts.aiSkills;

  const team0Agents = opts.team0Agents || opts.agents?.team0 || ['sage', 'jett', 'sova', 'brimstone', 'phoenix'];
  const team1Agents = opts.team1Agents || opts.agents?.team1 || ['reyna', 'cypher', 'omen', 'raze', 'killjoy'];

  const self = {
    map, nav, rng, match, economy, difficulty: diffName,
    clock: 0, roundStandalone: 0, roundStartClock: 0,
    events: [], actors: new Map(), actorsByTeam: { team0: [], team1: [] },
    plans: {}, postSpots: {}, retakeSpots: {}, teamDefuser: {}, spikeRetriever: null, humanId,
    roundHistory: [], plantedThisRound: false, defusedThisRound: false, detonatedThisRound: false,
    plansBuiltAt: 0,
    stats: { rounds: 0, shots: 0, hits: 0, kills: 0, plants: 0, defuses: 0, stuck: 0, noises: 0, headshots: 0 },
    worldEffects: [], skillSeq: 1, orbs: [], orbSpots: [], skillAiAt: new Map(),
  };

  // ── 事件缓冲 ──
  self.emit = (ev) => {
    self.events.push({ t: +self.clock.toFixed(3), ...ev });
    if (self.events.length > 2200) self.events.splice(0, self.events.length - 2200);
  };
  self.drainEvents = () => { const out = self.events; self.events = []; return out; };

  // ── 创建 10 个 actor ──
  let rosterIdx = { team0: 0, team1: 0 };
  for (const p of match.players.values()) {
    const slotIndex = rosterIdx[p.team]++;
    const agentList = p.team === 'team0' ? team0Agents : team1Agents;
    const agentId = agentList[slotIndex % agentList.length];
    const ag = getAgent(agentId) || { id: agentId, name: agentId };
    const isHuman = p.id === humanId;
    const b = new Bot({
      id: p.id, team: p.team, slotIndex,
      name: isHuman ? '你' : ag.name,
      agentId, isHuman, nav, world: map.world, official: !!map.official,
      rng: makeRng((opts.seed ?? 1) * 31 + slotIndex * 7 + (p.team === 'team0' ? 1 : 2) + self.stats.rounds),
      diff,
    });
    b.ai = self;
    self.actors.set(p.id, b);
    self.actorsByTeam[p.team].push(b);
  }
  self.actorsOfTeam = (team) => self.actorsByTeam[team] || [];

  // ── 出生点池 ──
  self.spawnSpots = {
    attack: makeSpawnSpots(nav, map.spawns.attack),
    defend: makeSpawnSpots(nav, map.spawns.defend),
  };
  for (const a of self.actors.values()) {
    if (economy.setAgentId) economy.setAgentId(a.id, a.agentId);
    const ep = economy.getPlayer(a.id);
    if (ep) resetRoundSkillState(a.skillState, ep.skills);
  }
  // 终极技能能量球（每回合 2 个，靠近拾取 +1 大招点）
  {
    const midCall = (map.callouts || []).find(cl => cl.name === '中路' || cl.name.includes('中区'));
    const base = midCall ? nav.snap(midCall.x, midCall.z, 12) : null;
    const spots = [];
    if (base) {
      const p1 = nav.snap(base.x + 2.4, base.z + 1.6, 10); if (p1) spots.push({ x: p1.x, y: p1.y ?? 0, z: p1.z });
      const p2 = nav.snap(base.x - 2.6, base.z - 1.4, 10); if (p2) spots.push({ x: p2.x, y: p2.y ?? 0, z: p2.z });
    }
    if (!spots.length) {
      const s0 = map.sites && map.sites[0];
      const c = s0 ? s0.center : map.spawns.attack;
      const p = nav.snap(c.x + 3, c.z + 2, 12) || { x: c.x, y: 0, z: c.z };
      spots.push({ x: p.x, y: p.y ?? 0, z: p.z });
    }
    self.orbSpots = spots;
  }

  // ── 工具：路径 / 音讯 / 报点 ──
  self.emitNoise = (noise) => {
    noise.t = self.clock;
    self.stats.noises++;
    const enemies = self.actorsOfTeam(otherTeam(noise.team));
    for (const b of enemies) {
      if (!b.alive || b.isHuman) continue;
      const d = Math.hypot(noise.x - b.pos.x, (noise.y ?? 0) - b.pos.y, noise.z - b.pos.z);
      const radius = noise.radius * b.diff.hearingMul;
      if (d > radius) continue;
      if (noise.kind === 'step' && d < 2.0) continue;
      b.hear({ x: noise.x, z: noise.z, t: noise.t, kind: noise.kind, sourceId: noise.sourceId, err: d > 12 ? 1.2 : 0.5 });
    }
  };

  const intelLast = new Map();
  self.shareIntel = (bot, enemy) => {
    const key = bot.id + '>' + enemy.id;
    const last = intelLast.get(key) ?? -99;
    if (self.clock - last < 1.5) return;
    intelLast.set(key, self.clock);
    for (const mate of self.actorsOfTeam(bot.team)) {
      if (mate === bot || !mate.alive || mate.isHuman) continue;
      if (Math.hypot(mate.pos.x - enemy.pos.x, mate.pos.z - enemy.pos.z) > 32) continue;
      mate.receiveIntel({ x: enemy.pos.x + (rng() - 0.5) * 0.8, z: enemy.pos.z + (rng() - 0.5) * 0.8, t: self.clock });
    }
  };

  // ── 规划：每回合的进攻 / 防守点位 ──
  function buildPlan(team, side) {
    const atkSpawn = map.spawns.attack, defSpawn = map.spawns.defend;
    const sites = map.sites && map.sites.length ? map.sites : [{ name: 'A', center: { x: 0, z: 0 }, radius: 10 }];
    const site = sites[Math.floor(rng() * sites.length) % sites.length];
    const c = site.center;
    const dirDef = norm2(defSpawn.x - c.x, defSpawn.z - c.z);
    const dirAtk = norm2(atkSpawn.x - c.x, atkSpawn.z - c.z);

    // 下包点：站点中心朝防守方出生点方向偏 1.6m，保证在 site 半径内且可走
    let plantS = nav.snap(c.x + dirDef.x * 1.6, c.z + dirDef.z * 1.6, 10);
    if (plantS && Math.hypot(plantS.x - c.x, plantS.z - c.z) > site.radius) plantS = nav.snap(c.x, c.z, 10);
    if (plantS && !nav.findPath(atkSpawn, { x: plantS.x, z: plantS.z }, {})) plantS = nav.snap(c.x, c.z, 10);
    if (!plantS) plantS = { x: c.x, y: nav.heightAt(c.x, c.z) || 0, z: c.z };
    const plant = { x: plantS.x, y: plantS.y, z: plantS.z };

    // 进攻方未下包前站位：围绕站点、偏进攻方来向
    const baseAng = Math.atan2(dirAtk.x, dirAtk.z);
    const rMin = Math.min(5.0, site.radius * 0.42);
    const rMax = Math.min(8.8, site.radius * 0.72);
    const prePosts = ringSpots(nav, { x: c.x, z: c.z }, 5, rMin, Math.max(rMin + 1.5, rMax), baseAng, rng, { x: atkSpawn.x, z: atkSpawn.z });
    // 朝站点中心的反方向？ring 从站点中心朝进攻方向生成，站位于进攻侧；视线转向站点中心
    // 让 prePosts 更偏向站点外沿：再挑两个靠近 site 半径 0.55 的补位
    for (let i = 0; i < prePosts.length; i++) {
      if (Math.hypot(prePosts[i].x - c.x, prePosts[i].z - c.z) < rMin * 0.8) {
        const s = nav.snap(c.x + dirAtk.x * rMin + Math.sin(i * 2.1) * 2, c.z + dirAtk.z * rMin + Math.cos(i * 2.1) * 2, 8);
        if (s && nav.findPath(atkSpawn, { x: s.x, z: s.z }, {})) prePosts[i] = { x: s.x, y: s.y, z: s.z };
      }
    }

    // 防守方 2+2+1 架点：A 两人 / B 两人 / 中路一人
    const holds = [];
    const siteAssign = [];
    const siteA = sites.find(s => s.name === 'A') || sites[0];
    const siteB = sites.find(s => s.name === 'B') || sites[1] || sites[0];
    for (const [si, sObj] of [siteA, siteB].entries()) {
      const sc = sObj.center;
      const dd = norm2(defSpawn.x - sc.x, defSpawn.z - sc.z);
      const perp = { x: -dd.z, z: dd.x };
      const r = Math.min(5.2, sObj.radius * 0.4);
      const shift = Math.min(2.4, sObj.radius * 0.2);
      const cands = [
        { x: sc.x + dd.x * shift + perp.x * r, z: sc.z + dd.z * shift + perp.z * r },
        { x: sc.x + dd.x * shift - perp.x * r, z: sc.z + dd.z * shift - perp.z * r },
        { x: sc.x + dd.x * (shift + 1.5) - perp.x * r * 0.7, z: sc.z + dd.z * (shift + 1.5) - perp.z * r * 0.7 },
        { x: sc.x + dd.x * (shift + 1.5) + perp.x * r * 0.7, z: sc.z + dd.z * (shift + 1.5) + perp.z * r * 0.7 },
        { x: sc.x + dd.x * shift, z: sc.z + dd.z * shift },
      ];
      const got = [];
      for (const cd of cands) {
        if (got.length >= 2) break;
        const s = nav.snap(cd.x, cd.z, 10);
        if (!s) continue;
        if (got.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 1.0)) continue;
        if (!nav.findPath(defSpawn, { x: s.x, z: s.z }, {})) continue;
        got.push({ x: s.x, y: s.y, z: s.z });
      }
      const f0 = nav.snap(sc.x, sc.z, 12) || { x: sc.x, y: 0, z: sc.z };
      while (got.length < 2) got.push({ x: f0.x, y: f0.y, z: f0.z });
      holds.push(got[0], got[1]);
      siteAssign.push(sObj.name);
    }
    // 中路 / 连接位：取 callout「中路」，否则取两出生点中点附近
    let mid = null;
    const midCall = (map.callouts || []).find(cl => cl.name === '中路' || cl.name.includes('中区'));
    if (midCall) mid = nav.snap(midCall.x, midCall.z, 12);
    if (!mid) mid = nav.snap((atkSpawn.x + defSpawn.x) / 2, (atkSpawn.z + defSpawn.z) / 2, 14);
    if (mid && !nav.findPath(defSpawn, { x: mid.x, z: mid.z }, {})) mid = null;
    if (!mid) {
      // 兜底：站点 B 与 A 之间朝防守方偏移
      const mA = siteA.center, mB = siteB.center;
      mid = nav.snap((mA.x + mB.x) / 2, (mA.z + mB.z) / 2, 14) || nav.snap(defSpawn.x, defSpawn.z, 10) || { x: defSpawn.x, y: defSpawn.y || 0, z: defSpawn.z };
    }
    holds.push({ x: mid.x, y: mid.y ?? nav.heightAt(mid.x, mid.z) ?? 0, z: mid.z });

    return { team, side, siteName: site.name, site, plant, prePosts, holds, siteAssign, midSpot: holds[4] };
  }

  /** 下包后围绕爆能器生成守包 / 回防点位 */
  function makePostSpots(team, spikePos, side) {
    const from = side === 'attack' ? map.spawns.attack : map.spawns.defend;
    const ang = rng() * Math.PI * 2;
    const center = { x: spikePos.x, z: spikePos.z };
    return ringSpots(nav, center, 5, 3.0, 4.9, ang, rng, { x: from.x, z: from.z });
  }

  self.assignSpots = () => {
    const st = match.state;
    for (const a of self.actors.values()) {
      const side = st.sides[a.team];
      const plan = self.plans[a.team];
      if (!plan) continue;
      if (side === 'attack') {
        a.plantSpot = plan.plant;
        a.prePost = plan.prePosts[a.slotIndex % plan.prePosts.length];
        const ps = self.postSpots[a.team];
        a.postSpot = (ps && ps[a.slotIndex % ps.length]) || a.prePost;
        a.holdSpot = a.prePost;
        a.retakeSpot = a.postSpot;
        a.holdYaw = yawToDir(plan.site.center.x - a.prePost.x, plan.site.center.z - a.prePost.z);
        a.postYaw = yawToDir(map.spawns.attack.x - a.postSpot.x, map.spawns.attack.z - a.postSpot.z);
      } else {
        a.holdSpot = plan.holds[a.slotIndex % plan.holds.length];
        const rs = self.retakeSpots[a.team];
        a.retakeSpot = (rs && rs[a.slotIndex % rs.length]) || a.holdSpot;
        a.prePost = a.holdSpot;
        a.postSpot = a.retakeSpot;
        a.holdYaw = yawToDir(map.spawns.attack.x - a.holdSpot.x, map.spawns.attack.z - a.holdSpot.z);
        a.postYaw = yawToDir((st.spike.pos ? st.spike.pos.x : map.spawns.attack.x) - a.retakeSpot.x, (st.spike.pos ? st.spike.pos.z : map.spawns.attack.z) - a.retakeSpot.z);
      }
    }
  };

  // ── 购买 ──
  function buyFor(actor) {
    if (actor.isHuman) return; // 人类玩家在购买阶段自行打开购买菜单消费（不再自动代买）
    const p = economy.getPlayer(actor.id);
    if (!p) return;
    const curP = p.weapons.primary;
    const curArmor = p.armor.type && p.armor.points > 0 ? p.armor.type : null;
    let cred = p.credits;
    // 1) 主武器
    let desired = curP;
    const isRifle = curP === 'vandal' || curP === 'phantom';
    if (!isRifle) {
      if (cred >= 2900) desired = 'vandal';
      else if (cred >= 1600) desired = curP === 'spectre' ? curP : 'spectre';
      else if (curP === 'spectre' || curP === 'stinger' || curP === 'marshal' || curP === 'bulldog' || curP === 'guardian' || curP === 'outlaw') desired = curP;
      else if (cred >= 950) desired = 'marshal';
      else desired = curP;
    }
    if (desired && desired !== curP) {
      const r = economy.buy(actor.id, desired, { inBuyZone: true });
      if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: desired });
    }
    // 2) 副武器：首回合 / 无主武器且无好手枪时买鬼魅
    const p2 = economy.getPlayer(actor.id);
    if (!p2.weapons.primary && p2.weapons.sidearm === 'classic' && p2.credits >= 500 && p2.credits < 950) {
      const r = economy.buy(actor.id, 'ghost', { inBuyZone: true });
      if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: 'ghost' });
    }
    // 3) 护甲
    const p3 = economy.getPlayer(actor.id);
    const aType = p3.armor.type && p3.armor.points > 0 ? p3.armor.type : null;
    if (aType !== 'heavy') {
      if (p3.credits >= ARMOR_COST.heavy) {
        const r = economy.buy(actor.id, 'heavy', { inBuyZone: true });
        if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: 'heavy' });
      } else if (!aType && p3.credits >= ARMOR_COST.light) {
        const r = economy.buy(actor.id, 'light', { inBuyZone: true });
        if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: 'light' });
      }
    }
    // 4) 技能（仅开启了 AI 技能的局）：优先补齐付费的 E / Q / C 各 1 充能；余钱较多时再补满第二充能
    const ag = getAgent(actor.agentId);
    if (autoSkills && ag && ag.skills) {
      const skillSlots = ['e', 'q', 'c'];
      // 第一轮：保证每个付费技能至少有 1 充能（按 E 招牌 > Q > C 的优先级）
      for (const slot of skillSlots) {
        const def = ag.skills[slot];
        if (!def || !(def.cost > 0)) continue;
        const p4 = economy.getPlayer(actor.id);
        if (!p4 || (p4.skills[slot] || 0) >= 1 || p4.credits < def.cost) continue;
        const r = economy.buy(actor.id, 'skill:' + slot, { inBuyZone: true });
        if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: 'skill:' + slot, slot });
      }
      // 第二轮：经济宽裕时把 C/Q 的第二充能备齐
      for (const slot of ['q', 'c']) {
        const def = ag.skills[slot];
        if (!def || !(def.cost > 0) || (def.charges || 1) < 2) continue;
        const p5 = economy.getPlayer(actor.id);
        if (!p5 || p5.credits < def.cost + 900 || (p5.skills[slot] || 0) >= (def.charges || 1)) continue;
        const r = economy.buy(actor.id, 'skill:' + slot, { inBuyZone: true });
        if (r.ok) self.emit({ type: 'buy', actorId: actor.id, itemId: 'skill:' + slot, slot });
      }
    }
  }

  // ── 回合生命周期 ──
  // ── 动态技能效果遮挡：烟雾/墙体阻挡视线；屏障墙阻挡子弹与移动 ──
  self.hasLineOfSight = (from, to) => {
    if (!self.worldEffects.length) return true;
    const ax = from.x, az = from.z, bx = to.x, bz = to.z;
    const dx = bx - ax, dz = bz - az, segLen2 = dx * dx + dz * dz || 1e-6;
    for (const ef of self.worldEffects) {
      if (ef.kind === 'smoke' && ef.blocksVision !== false) {
        const cx = ef.x, cz = ef.z, r = (ef.radius || 3.5) * 0.86;
        let t = ((cx - ax) * dx + (cz - az) * dz) / segLen2;
        t = Math.max(0, Math.min(1, t));
        const px = ax + dx * t, pz = az + dz * t;
        if (Math.hypot(px - cx, pz - cz) <= r) return false;
      } else if (ef.kind === 'wall' && ef.blocksLOS !== false) {
        const len = ef.length || 10, yaw = ef.yaw || 0;
        const ux = Math.cos(yaw), uz = -Math.sin(yaw);
        const hx1 = ef.x - ux * len / 2, hz1 = ef.z - uz * len / 2;
        const hx2 = ef.x + ux * len / 2, hz2 = ef.z + uz * len / 2;
        const d1 = (bx - ax) * (hz2 - hz1) - (bz - az) * (hx2 - hx1);
        if (Math.abs(d1) < 1e-6) continue;
        const t = ((hx1 - ax) * (hz2 - hz1) - (hz1 - az) * (hx2 - hx1)) / d1;
        const u = ((hx1 - ax) * (bz - az) - (hz1 - az) * (bx - ax)) / d1;
        if (t > 0.02 && t < 0.98 && u >= 0 && u <= 1) return false;
      } else if (ef.kind === 'zone' && (ef.type === 'viper_pit' || ef.type === 'nightfall')) {
        // 烟幕型领域（蝰腹/夜临）同样遮蔽视线
        const cx = ef.x, cz = ef.z, r = (ef.radius || 5) * 0.82;
        let t = ((cx - ax) * dx + (cz - az) * dz) / segLen2; t = Math.max(0, Math.min(1, t));
        if (Math.hypot(ax + dx * t - cx, az + dz * t - cz) <= r) return false;
      }
    }
    return true;
  };
  self.raycastEffectBlock = (from, to) => {
    if (!self.worldEffects.length) return null;
    let best = null;
    const ax = from.x, ay = from.y, az = from.z;
    const bx = to.x, by = to.y, bz = to.z;
    const dx = bx - ax, dz = bz - az, segLen = Math.hypot(dx, dz) || 1e-6;
    for (const ef of self.worldEffects) {
      if (ef.kind !== 'wall' || ef.blocksBullets === false) continue;
      const len = ef.length || 10, yaw = ef.yaw || 0;
      const ux = Math.cos(yaw), uz = -Math.sin(yaw);
      const hx1 = ef.x - ux * len / 2, hz1 = ef.z - uz * len / 2;
      const hx2 = ef.x + ux * len / 2, hz2 = ef.z + uz * len / 2;
      const d = dx * (hz2 - hz1) - dz * (hx2 - hx1);
      if (Math.abs(d) < 1e-6) continue;
      const t = ((hx1 - ax) * (hz2 - hz1) - (hz1 - az) * (hx2 - hx1)) / d;
      const u = ((hx1 - ax) * dz - (hz1 - az) * dx) / d;
      if (t > 0.01 && t < 1 && u >= 0 && u <= 1) {
        const hy = ay + (by - ay) * t;
        if (hy >= (ef.y || 0) - 0.6 && hy <= (ef.y || 0) + 3.6) {
          const tt = t * segLen;
          if (!best || tt < best.t) best = { t: tt, frac: t, ef };
        }
      }
    }
    return best;
  };
  self.resolveWallCollision = (a) => {
    if (!self.worldEffects.length || !a || !a.alive) return;
    const R = 0.42;
    for (const ef of self.worldEffects) {
      if (ef.kind !== 'wall' || ef.blocksMove === false) continue;
      const len = ef.length || 10, yaw = ef.yaw || 0;
      const ux = Math.cos(yaw), uz = -Math.sin(yaw);       // 沿墙方向
      const nx = Math.sin(yaw), nz = Math.cos(yaw);        // 垂直墙面法线
      const rx = a.pos.x - ef.x, rz = a.pos.z - ef.z;
      const along = rx * ux + rz * uz, across = rx * nx + rz * nz;
      const halfT = 0.18 + R;
      if (Math.abs(along) > len / 2 + R || Math.abs(across) > halfT) continue;
      if ((a.pos.y || 0) > (ef.y || 0) + 2.8) continue;
      const push = (halfT - Math.abs(across)) * (across >= 0 ? 1 : -1);
      a.pos.x += nx * push; a.pos.z += nz * push;
      if (a.syncHitboxes) a.syncHitboxes();
    }
  };

  // ── 死斗模式（团队死斗，5v5）：无购买/无爆能器/无技能；中途击杀得 1 分，阵亡 3 秒后重生 ──
  function tdmWeaponFor(a) { return (a.slotIndex % 2 === 0) ? 'vandal' : 'phantom'; }
  function tdmSpawnFor(a) {
    const list = a.team === 'team0' ? self.spawnSpots.attack : self.spawnSpots.defend;
    let best = list[0], bestScore = -1;
    const foes = self.actorsOfTeam(a.team === 'team0' ? 'team1' : 'team0').filter(b => b.alive);
    for (const sp of list) {
      let dmin = 48;
      for (const f of foes) dmin = Math.min(dmin, Math.hypot(f.pos.x - sp.x, f.pos.z - sp.z));
      const score = dmin + rng() * 2.5;
      if (score > bestScore) { bestScore = score; best = sp; }
    }
    return best;
  }
  function tdmGear(a) {
    const wid = tdmWeaponFor(a);
    const ep = economy.getPlayer(a.id);
    if (ep) {
      ep.weapons.primary = wid; ep.weapons.sidearm = 'classic'; ep.weapons.melee = 'knife';
      ep.armor.type = null; ep.armor.points = 0; ep.armor.max = 0; ep.armor.regen = false;
      ep.credits = 0; ep.skills = { c: 0, q: 0, e: 0 };
    }
    return wid;
  }
  function onTdmRoundStart(pl) {
    self.roundStartClock = self.clock;
    self.worldEffects = []; self.orbs = []; intelLast.clear();
    self.plantedThisRound = false; self.defusedThisRound = false; self.detonatedThisRound = false;
    self.plans = {}; self.postSpots = {}; self.retakeSpots = {}; self.teamDefuser = {}; self.spikeRetriever = null;
    for (const a of self.actors.values()) {
      const spawnList = a.team === 'team0' ? self.spawnSpots.attack : self.spawnSpots.defend;
      const spawn = spawnList[a.slotIndex % spawnList.length];
      const enemySpawn = a.team === 'team0' ? map.spawns.defend : map.spawns.attack;
      const yaw = yawToDir(enemySpawn.x - spawn.x, enemySpawn.z - spawn.z);
      const wid = tdmGear(a);
      a.resetAt(spawn, { yaw, weaponId: wid, weaponSlot: 'primary', shield: 0 });
      a.holdYaw = yaw; a.tdmGoal = null; a.tdmGoalPos = null; a.tdmGoalUntil = 0; a.respawnAt = 0;
      a.plantSpot = spawn; a.prePost = spawn; a.postSpot = spawn; a.holdSpot = spawn; a.retakeSpot = spawn;
      if (a.ws) a.ws.startEquip();
      const mp = match.players.get(a.id); if (mp) { mp.hp = 100; mp.alive = true; }
      if (a.skillState) resetRoundSkillState(a.skillState);
      a.slowTimer = 0; a.killResetCount = 0;
      if (self.skillAiAt) self.skillAiAt.delete(a.id);
    }
    self.emit({ type: 'roundStart', round: 1, sides: { ...match.state.sides }, durationStart: self.clock, tdm: true });
  }
  function tdmRespawn(a) {
    const sp = tdmSpawnFor(a);
    const enemySpawn = a.team === 'team0' ? map.spawns.defend : map.spawns.attack;
    const yaw = yawToDir(enemySpawn.x - sp.x, enemySpawn.z - sp.z);
    const wid = tdmWeaponFor(a);
    a.resetAt(sp, { yaw, weaponId: wid, weaponSlot: 'primary', shield: 0 });
    a.holdYaw = yaw; a.tdmGoal = null; a.tdmGoalPos = null; a.tdmGoalUntil = 0; a.respawnAt = 0; a.deathAt = null;
    a.plantSpot = sp; a.prePost = sp; a.postSpot = sp; a.holdSpot = sp; a.retakeSpot = sp;
    const mp = match.players.get(a.id); if (mp) { mp.hp = 100; mp.alive = true; }
    const ep = economy.getPlayer(a.id);
    if (ep) { ep.weapons.primary = wid; ep.weapons.sidearm = 'classic'; ep.armor.type = null; ep.armor.points = 0; ep.armor.max = 0; }
    self.emit({ type: 'revive', actorId: a.id, tdm: true, x: a.pos.x, y: a.pos.y, z: a.pos.z });
  }
  // 死斗巡逻目标：整张图上随机取一个距离 ≥14m 的可走格
  self.pickTdmGoal = (a) => {
    for (let k = 0; k < 28; k++) {
      const gx = Math.floor(rng() * nav.W), gz = Math.floor(rng() * nav.H);
      if (!nav.walkableAt(gx, gz)) continue;
      const p = nav.worldOfCell(gx, gz);
      if (Math.hypot(p.x - a.pos.x, p.z - a.pos.z) < 14) continue;
      return { x: p.x, y: p.y || 0, z: p.z };
    }
    return null;
  };

  function onRoundStart(pl) {
    if (match.cfg.mode === 'tdm') { onTdmRoundStart(pl); return; }
    self.roundStartClock = self.clock;
    self.worldEffects = [];
    self.plantedThisRound = false; self.defusedThisRound = false; self.detonatedThisRound = false;
    self.worldEffects = [];
    self.orbs = self.orbSpots.map((p, i) => ({ id: 'orb' + (i + 1), x: p.x, y: p.y, z: p.z, taken: false }));
    intelLast.clear();
    const sides = { ...match.state.sides };
    self.teamDefuser = {}; self.spikeRetriever = null;
    self.plans = {};
    for (const team of ['team0', 'team1']) self.plans[team] = buildPlan(team, sides[team]);
    self.postSpots = {}; self.retakeSpots = {};
    for (const team of ['team0', 'team1']) {
      const plan = self.plans[team];
      if (sides[team] === 'attack') self.postSpots[team] = ringSpots(nav, { x: plan.site.center.x, z: plan.site.center.z }, 5, 3.0, 4.9, 0.3, rng, { x: map.spawns.attack.x, z: map.spawns.attack.z });
      else self.retakeSpots[team] = ringSpots(nav, { x: plan.site.center.x, z: plan.site.center.z }, 5, 3.0, 4.9, 0.3, rng, { x: map.spawns.defend.x, z: map.spawns.defend.z });
    }
    self.assignSpots();

    for (const a of self.actors.values()) {
      const side = sides[a.team];
      const spawnList = side === 'attack' ? self.spawnSpots.attack : self.spawnSpots.defend;
      let spawn = spawnList[a.slotIndex % spawnList.length];
      const enemySpawn = side === 'attack' ? map.spawns.defend : map.spawns.attack;
      // 人类玩家站在队友后方约 3.8m：开局视线不被贴脸队友挡满，同时仍在购买区内
      if (a.isHuman) {
        // S16.58 亚海悬城攻方出生点：官方机位就在广场南缘（map.spawns.attack 已按官方构图校准），
        // 不再把人往后推 3.8m，否则相机退到 z39.5 广场显得又远又扁。
        if (side === 'attack' && map.id === 'ascent') {
          const hs = map.spawns.attack; spawn = { x: hs.x, y: hs.y ?? 0, z: hs.z };
        } else {
          const dx = spawn.x - enemySpawn.x, dz = spawn.z - enemySpawn.z;
          const dl = Math.hypot(dx, dz) || 1;
          let back = nav.snap(spawn.x + dx / dl * 3.8, spawn.z + dz / dl * 3.8, 12);
          if (!back || Math.hypot(back.x - spawn.x, back.z - spawn.z) < 2.2) back = nav.snap(spawn.x + dx / dl * 2.8, spawn.z + dz / dl * 2.8, 12);
          if (back && Math.hypot(back.x - spawn.x, back.z - spawn.z) > 1.2) spawn = { x: back.x, y: back.y ?? spawn.y ?? 0, z: back.z };
        }
      }
      // 亚海悬城（S16.55）：攻方出生点广场按官方构图重排后，队友分站广场左右两侧，
      // 不再全部挤在中央石楼/石阶正前方挡住主视野（站位均远离咖啡吧/报刊亭/绿篱碰撞）。
      if (side === 'attack' && map.id === 'ascent' && !a.isHuman) {
        const offs = [[-6.2, 1.4], [-5.0, -0.9], [4.6, -1.9], [2.6, 1.0]];
        // 修复：人类在守方（半场换边）或全 AI 时攻方没有「人类 slot0」，旧写法 (slotIndex-1)%4 对 slot0 取到 offs[-1] 崩回合刷新；
        // 这里只做负数取模回绕，保持原 AI 出生点序列不变（避免无谓改变整场模拟轨迹）。
        const oi = ((a.slotIndex - 1) % offs.length + offs.length) % offs.length;
        const o = offs[oi];
        const sp2 = nav.snap(map.spawns.attack.x + o[0], map.spawns.attack.z + o[1], 12);
        if (sp2) spawn = { x: sp2.x, y: sp2.y ?? spawn.y ?? 0, z: sp2.z };
      }
      let yaw = yawToDir(enemySpawn.x - spawn.x, enemySpawn.z - spawn.z);
      if (side === 'attack' && map.id === 'ascent') yaw = map.spawns.attack.yaw;
      buyFor(a);
      const ep = economy.getPlayer(a.id);
      const wid = (ep.weapons.primary || ep.weapons.sidearm || 'classic');
      const wslot = ep.weapons.primary ? 'primary' : (ep.weapons.sidearm ? 'sidearm' : 'melee');
      const shield = ep.armor.points || 0;
      a.resetAt(spawn, { yaw, weaponId: wid, weaponSlot: wslot, shield });
      if (a.team === 'team0' || a.team === 'team1') {
        // 朝初始目标方向
        if (side === 'attack') a.holdYaw = yawToDir(self.plans[a.team].site.center.x - a.pos.x, self.plans[a.team].site.center.z - a.pos.z);
      }
      const mp = match.players.get(a.id); if (mp) { mp.hp = 100; mp.alive = true; }
      if (a.ws) a.ws.startEquip();
      resetRoundSkillState(a.skillState, ep.skills);
      // 官方终极点数规则：极速模式每半场开局 2 点（9 点大招给 3 点）；竞技加时每回合设为“差 3 点充满”
      if (match.state.overtime && a.skillState) {
        a.skillState.ultPoints = Math.max(0, (a.skillState.ultCost || 8) - 3);
      } else if (match.state.mode === 'swift' && a.skillState && (pl.round === 1 || pl.round === (match.cfg.half || 4) + 1)) {
        a.skillState.ultPoints = (a.skillState.ultCost === 9) ? 3 : 2;
      }
      a.slowTimer = 0;
      a.killResetCount = 0;
      if (self.skillAiAt) self.skillAiAt.delete(a.id);
    }
    // 官方：爆能器生成在进攻方出生点前方地面；人类可自行捡包携带，AI 只会在回合开始后延迟捡取（不抢包）
    const st = match.state.spike;
    const atkTeam = sides.team0 === 'attack' ? 'team0' : 'team1';
    if (match.cfg.autoCarry) {
      // 测试/演示兼容：自动携带；若首个持包者是未操作的人类则交给 AI 队友
      const cur = st.carrierId ? self.actors.get(st.carrierId) : null;
      if (!cur || cur.isHuman) {
        const alt = self.actorsOfTeam(atkTeam).find(b => b.alive && !b.isHuman) || self.actorsOfTeam(atkTeam)[0];
        if (alt) st.carrierId = alt.id;
      }
      self.emit({ type: 'roundStart', round: pl.round, sides, durationStart: self.clock });
      return;
    }
    st.state = 'ground'; st.carrierId = null; st.planterId = null;
    const atkSpawn = map.spawns.attack;
    const siteC = self.plans[atkTeam]?.site?.center || { x: atkSpawn.x, z: atkSpawn.z + 5 };
    {
      const dx = siteC.x - atkSpawn.x, dz = siteC.z - atkSpawn.z, dl = Math.hypot(dx, dz) || 1;
      let sp = null;
      try { sp = nav.snap(atkSpawn.x + dx / dl * 2.4, atkSpawn.z + dz / dl * 2.4, 8); } catch (_) { sp = null; }
      if (!sp) sp = atkSpawn;
      st.pos = { x: sp.x, y: sp.y ?? atkSpawn.y ?? 0, z: sp.z };
    }
    self.emit({ type: 'roundStart', round: pl.round, sides, durationStart: self.clock });
  }

  function onSpikePlanted(pl) {
    self.plantedThisRound = true;
    self.stats.plants++;
    const planterActor = self.actors.get(pl.playerId);
    if (planterActor) { planterActor.stats.plants++; planterActor.roundStats.plants++; planterActor.planting = false; planterActor.plantT = 0; }
    self.teamDefuser = {}; self.spikeRetriever = null;
    const score = match.state.score;
    const atkTeam = match.state.sides.team0 === 'attack' ? 'team0' : 'team1';
    const defTeam = otherTeam(atkTeam);
    const pos = { ...pl.pos };
    const ang = rng() * Math.PI * 2;
    self.postSpots[atkTeam] = makePostSpots(atkTeam, pos, 'attack');
    self.retakeSpots[defTeam] = makePostSpots(defTeam, pos, 'defend');
    self.assignSpots();
    // 防守方回防点位朝爆能器
    for (const a of self.actorsOfTeam(defTeam)) a.holdYaw = yawToDir(pos.x - a.retakeSpot.x, pos.z - a.retakeSpot.z);
    self.addUltPoint(pl.playerId, 'plant');
    self.emit({ type: 'spikePlanted', actorId: pl.playerId, pos, round: pl.round, score: { ...score } });
  }

  function onSpikeDefused(pl) {
    self.defusedThisRound = true;
    self.stats.defuses++;
    const a = self.actors.get(pl.playerId);
    if (a) { a.stats.defuses++; a.roundStats.defuses++; a.defusing = false; }
    self.addUltPoint(pl.playerId, 'defuse');
    self.emit({ type: 'spikeDefused', actorId: pl.playerId, round: pl.round });
  }

  function onSpikeDetonated(pl) {
    self.detonatedThisRound = true;
    self.emit({ type: 'spikeDetonated', round: pl.round });
  }

  function onPlayerKilled(pl) {
    const victim = self.actors.get(pl.playerId);
    const killer = pl.killerId ? self.actors.get(pl.killerId) : null;
    if (victim) {
      victim.stats.deaths++; victim.roundStats.deaths++;
      victim.alive = false; victim.hitboxes = null; victim.planting = false; victim.defusing = false;
      victim.humanFire = false;
      victim.deathAt = self.clock;
      victim.deathYaw = victim.yaw;
      if (victim.ws) victim.ws.releaseTrigger();
    }
    if (killer && victim && killer.team !== victim.team) {
      killer.stats.kills++; killer.roundStats.kills++;
      self.addUltPoint(killer.id, 'kill');
      // 官方：被敌方特工击杀同样获得 1 点终极点数
      self.addUltPoint(victim.id, 'death');
      // 击杀重置类招牌技能：累计击杀达到 killReset 后返还 E 充能并清冷却（捷风逐风 / 夜露不请自来等）
      const kAg = getAgent(killer.agentId);
      const eDef = kAg && kAg.skills ? kAg.skills.e : null;
      if (eDef && eDef.killReset && killer.skillState) {
        killer.killResetCount = (killer.killResetCount || 0) + 1;
        const need = Math.max(1, eDef.killReset | 0 || 2);
        const maxCh = eDef.charges || 1;
        if (killer.killResetCount >= need && (killer.skillState.charges.e || 0) < maxCh) {
          killer.killResetCount = 0;
          killer.skillState.charges.e = Math.min(maxCh, (killer.skillState.charges.e || 0) + 1);
          killer.skillState.cooldowns.e = 0;
          const kep = economy.getPlayer(killer.id);
          if (kep) kep.skills.e = killer.skillState.charges.e;
          self.emit({ type: 'skillReset', actorId: killer.id, slot: 'e', charges: killer.skillState.charges.e });
        }
      }
    }
    if (match.cfg.mode === 'tdm' && victim) victim.respawnAt = self.clock + (RULES.tdmRespawn || 3);
    self.stats.kills++;
    self.emit({
      type: 'kill', victimId: pl.playerId, killerId: pl.killerId || null, weaponId: pl.weaponId || null,
      zone: pl.zone || 'body', headshot: !!pl.headshot, pos: pl.pos || null,
      killerTeam: killer?.team || null, victimTeam: victim?.team || null,
    });
  }

  function onRoundEnd(pl) {
    self.stats.rounds++;
    for (const a of self.actors.values()) {
      a.planting = false; a.plantT = 0; a.defusing = false;
      if (a.ws) a.ws.releaseTrigger();
    }
    self.teamDefuser = {};
    self.worldEffects = [];
    const ev = {
      type: 'roundEnd', round: pl.round, winner: pl.winner, reason: pl.reason, score: { ...pl.score },
      duration: +(self.clock - self.roundStartClock).toFixed(2),
      planted: self.plantedThisRound, defused: self.defusedThisRound, detonated: self.detonatedThisRound,
    };
    self.roundHistory.push({ ...ev });
    self.emit(ev);
  }

  match.on('roundStart', onRoundStart);
  match.on('spikePlanted', onSpikePlanted);
  match.on('spikeDefused', onSpikeDefused);
  match.on('spikeDetonated', onSpikeDetonated);
  match.on('playerKilled', onPlayerKilled);
  match.on('roundEnd', onRoundEnd);
  match.on('matchEnd', (pl) => {
    self.emit({ type: 'matchEnd', winner: pl?.winner || null, score: { ...match.state.score } });
  });
  // S14 播报接线：把 overtime / 换边 / 决胜局 / 爆能器掉落拾取 转发给场景层
  match.on('overtime', (pl) => self.emit({ type: 'overtime', score: { ...(pl?.score || match.state.score) } }));
  match.on('sideSwitch', (pl) => self.emit({ type: 'sideSwitch', round: pl?.round || 0, sides: { ...(pl?.sides || match.state.sides) }, overtime: !!pl?.overtime }));
  match.on('endgame', (pl) => self.emit({ type: 'endgame', score: { ...(pl?.score || match.state.score) }, round: match.state.round }));
  match.on('endgameStart', (pl) => self.emit({ type: 'endgameStart', round: pl?.round || 0 }));
  match.on('spikeDropped', (pl) => self.emit({ type: 'spikeDropped', actorId: pl.playerId, pos: pl.pos || null }));
  match.on('spikePickedUp', (pl) => self.emit({ type: 'spikePickedUp', actorId: pl.playerId }));

  // 人类玩家在购买菜单完成购买/退款后，把经济里的武器 / 护甲 / 技能充能同步到实体
  self.humanSyncLoadout = (actorId) => {
    const a = self.actors.get(actorId);
    if (!a) return false;
    const ep = economy.getPlayer(actorId);
    if (!ep) return false;
    const hasP = !!ep.weapons.primary, hasS = !!ep.weapons.sidearm;
    const widFor = (slot) => slot === 'melee' ? 'knife' : (slot === 'primary' ? ep.weapons.primary : ep.weapons.sidearm);
    let slot = a.weaponSlot || (hasP ? 'primary' : (hasS ? 'sidearm' : 'melee'));
    if (!widFor(slot)) slot = hasP ? 'primary' : (hasS ? 'sidearm' : 'melee');
    // 首回合买主武器后自动切到主武器（替换默认佩枪）
    if (a.weaponId === 'classic' && hasP) slot = 'primary';
    const wid = widFor(slot) || 'classic';
    if (a.weaponId !== wid || a.weaponSlot !== slot) {
      const st = { ...a.stats }, rst = { ...a.roundStats };
      a.weaponSlot = slot;
      a.setupWeapon(wid);
      a.weaponCache = new Map([[slot, a.ws]]);
      a.stats = st; a.roundStats = rst;
    }
    a.shield = ep.armor.points || 0;
    if (a.skillState) syncSkillCharges(a.skillState, ep.skills);
    return true;
  };

  /** 人类按键 1/2/3 切换主武器 / 副武器 / 近战；同槽位武器保留弹匣与换弹状态 */
  self.humanSelectWeapon = (actorId, slot) => {
    const a = self.actors.get(actorId);
    if (!a || !a.alive || a.planting || a.defusing) return { ok: false, reason: 'busy' };
    const ep = economy.getPlayer(actorId);
    if (!ep) return { ok: false, reason: 'no_player' };
    if (!['primary', 'sidearm', 'melee'].includes(slot)) return { ok: false, reason: 'bad_slot' };
    const wid = slot === 'melee' ? 'knife' : ep.weapons[slot];
    if (!wid) return { ok: false, reason: 'no_weapon' };
    if (a.weaponSlot === slot && a.weaponId === wid) return { ok: true, same: true, slot, weaponId: wid, weapon: a.weapon };
    let ws = a.weaponCache && a.weaponCache.get(slot);
    if (!ws || ws.weapon.id !== wid) {
      const w = getWeapon(wid) || getWeapon('classic');
      ws = new WeaponSystem(w, { reserve: Infinity, rng: a.rng, comfort: true }); // 切枪路径仅真人调用
      if (!a.weaponCache) a.weaponCache = new Map();
      a.weaponCache.set(slot, ws);
    }
    if (a.ws) { a.ws.releaseTrigger(); a.ws.held = false; }
    a.ws = ws; a.weaponId = wid; a.weapon = ws.weapon; a.weaponSlot = slot;
    a.ws.startEquip();
    a.humanFire = false; a.humanClickBuf = 0; a.burstLeft = 0; a.burstPause = 0;
    return { ok: true, slot, weaponId: wid, weapon: a.weapon };
  };

  // ── S10 技能 / 大招点 / 状态效果 ──
  self.addUltPoint = (actorId, reason = 'kill') => {
    const a = self.actors.get(actorId);
    if (!a || !a.skillState) return null;
    const ph = match.state.phase;
    if (ph !== 'live' && ph !== 'planted') return null;
    const res = addUltPoint(a.skillState, 1, reason);
    if (res.gained > 0) {
      self.emit({ type: 'ultPoint', actorId, reason, points: res.points, max: res.max, ready: res.ready, justReady: res.justReady });
    }
    return res;
  };

  /**
   * 施放技能：人类与 AI 共用。消耗充能 / 大招点，生成世界效果、状态、伤害与复活。
   * opts: { point?, target?, free?, reviveSelf? }
   */
  self.castSkill = (actorId, slot, opts = {}) => {
    const a = self.actors.get(actorId);
    if (!a || !a.alive || !a.skillState) return { ok: false, reason: 'no_actor' };
    const ph = match.state.phase;
    // 购买阶段可施放清单统一收口在 src/data/abilities-guide.js（官方 Wiki / 补丁逐条核对）
    const buySetup = ph === 'buy' && (BUY_CASTABLE[a.agentId] || []).includes(slot);
    if (ph !== 'live' && ph !== 'planted' && !buySetup) return { ok: false, reason: 'not_live' };
    const ep = economy.getPlayer(a.id);
    if (ep) syncSkillCharges(a.skillState, ep.skills);
    const enemies = self.actorsOfTeam(otherTeam(a.team)).filter(e => e.alive);
    const allies = self.actorsOfTeam(a.team);
    let revived = null;
    const ctx = {
      point: opts.point, target: opts.target, free: !!opts.free, reviveSelf: !!opts.reviveSelf, alt: !!opts.alt, altFire: !!opts.alt,
      enemies, allies, now: self.clock, phase: ph,
      los: (from, to) => self.hasLineOfSight(from, to),
      emit: (ev) => self.emit(ev),
      addEffect: (eff) => _pushEffect(eff),
      // S16.30 再次激活控制：对同一施放者、同一技能 key 的世界效果执行提前结束 / 下落 / 引爆 / 转向
      endEffects: (fxKey, ownerId) => {
        for (const ef of self.worldEffects) if (ef.fx === fxKey && ef.ownerId === ownerId) { ef.remaining = Math.min(ef.remaining ?? 0.2, 0.22); ef.ended = true; }
      },
      dropEffects: (fxKey, ownerId) => {
        for (const ef of self.worldEffects) {
          if (ef.fx !== fxKey || ef.ownerId !== ownerId || ef.kind !== 'projectile') continue;
          ef.vx = (ef.vx || 0) * 0.35; ef.vz = (ef.vz || 0) * 0.35; ef.vy = Math.min(ef.vy || 0, -26);
          ef.remaining = Math.min(ef.remaining ?? 0.48, 0.48); ef.dropped = true;
        }
      },
      triggerEffects: (fxKey, ownerId) => {
        for (const ef of self.worldEffects) {
          if (ef.fx !== fxKey || ef.ownerId !== ownerId || ef.kind !== 'projectile') continue;
          ef.remaining = Math.min(ef.remaining ?? 0.02, 0.02); ef.triggered = true;
        }
      },
      steerEffects: (fxKey, ownerId, tx, tz) => {
        for (const ef of self.worldEffects) {
          if (ef.fx !== fxKey || ef.ownerId !== ownerId || ef.kind !== 'projectile') continue;
          const dx = tx - ef.x, dz = tz - ef.z, d = Math.hypot(dx, dz) || 1;
          const sp = Math.max(16, Math.hypot(ef.vx || 0, ef.vz || 0));
          ef.vx = dx / d * sp; ef.vz = dz / d * sp; ef.vy = Math.min(ef.vy || 0, 2.2);
          ef.remaining = Math.max(ef.remaining ?? 0, 0.75); ef.steered = true; ef.steerAt = self.clock;
        }
      },
      damage: (target, amount, info = {}) => {
        if (!target || !target.alive) return;
        self.damageActor(target, amount, { attackerId: a.id, weaponId: null, zone: 'body', slow: false, skill: info.skill || null, point: info.point || null });
      },
      heal: (target, amount) => {
        if (!target || !target.alive) return 0;
        const before = target.hp;
        target.hp = Math.min(100, target.hp + amount);
        const mp = match.players.get(target.id); if (mp) mp.hp = target.hp;
        const delta = target.hp - before;
        if (delta > 0) self.emit({ type: 'heal', targetId: target.id, amount: delta, sourceId: a.id, hp: target.hp });
        return delta;
      },
      revive: (target) => {
        if (!target || target.alive) return false;
        target.alive = true; target.hp = 60; target.deathAt = null; target.slowTimer = 0;
        target.syncHitboxes();
        const mp = match.players.get(target.id); if (mp) { mp.alive = true; mp.hp = 60; }
        revived = target.id;
        self.emit({ type: 'revive', actorId: target.id, sourceId: a.id, hp: 60 });
        return true;
      },
      launch: (actor, power = 10.5) => {
        if (!actor) return;
        actor.vel.y = Math.max(actor.vel.y || 0, power); actor.grounded = false;
        actor.fallStartY = null;
      },
      moveActor: (actor, nx, ny, nz, info = {}) => {
        let dest = null;
        try { dest = nav.snap(nx, nz, 12); } catch (_) { dest = null; }
        if (!dest) return false;
        const d = Math.hypot(dest.x - actor.pos.x, dest.z - actor.pos.z);
        if (d > Math.max(9.5, (info.dist || 4.6) + 0.8)) return false;
        actor.pos.x = dest.x; actor.pos.z = dest.z; actor.pos.y = dest.y ?? actor.pos.y;
        actor.vel.x = 0; actor.vel.z = 0;
        if (actor.syncHitboxes) actor.syncHitboxes();
        return true;
      },
    };
    const res = castSkill(a.skillState, a, slot, ctx);
    if (!res.ok) return res;
    // 官方式坠落免伤标记：Jett 飘移（人类按住空格）、Waylay 光速飞跃/溯流回光、Raze 惊喜翻腾提高起伤高度
    if (a.agentId === 'waylay' && (res.type === 'dash' || res.type === 'rewind')) a.waylayNoFallUntil = self.clock + 1.6;
    if (a.agentId === 'raze' && res.type === 'blast_pack') a.razeBoostUntil = self.clock + 1.4;
    if (!opts.free) {
      if (ep) {
        for (const k of ['c', 'q', 'e']) ep.skills[k] = a.skillState.charges[k] || 0;
      }
      // 技能击杀后若击杀重置类招牌技能可返还（简化：保留配置字段，后续接入）
    }
    res.revived = revived;
    return res;
  };

  // ── S16.27 技能运行时：弹道飞行 / 弹跳 / 落地爆发、装置与召唤物 AI、持续区状态 Tick ──
  const _pushEffect = (eff) => {
    eff.id = eff.id || ('fx' + (self.skillSeq++));
    eff.remaining = Math.max(0.08, eff.remaining ?? eff.duration ?? 2);
    eff.duration = Math.max(0.08, eff.duration ?? eff.remaining);
    eff.at = eff.at ?? self.clock;
    if (eff.tickAcc == null) eff.tickAcc = 0;
    self.worldEffects.push(eff);
    return eff;
  };
  const _healActor = (target, amount) => {
    if (!target || !target.alive || !(amount > 0)) return 0;
    const before = target.hp;
    target.hp = Math.min(100, target.hp + amount);
    const mp = match.players.get(target.id); if (mp) mp.hp = target.hp;
    const delta = target.hp - before;
    if (delta > 0) self.emit({ type: 'heal', targetId: target.id, amount: delta, sourceId: null, hp: target.hp });
    return delta;
  };
  const _applyPayload = (ownerId, src, px, py, pz, fxKey, type, agentId) => {
    const owner = self.actors.get(ownerId);
    if (!owner) return;
    const team = src.team || owner.team;
    const radius = Math.max(0.3, src.effectRadius ?? src.radius ?? 3);
    const fy = py ?? (nav.heightAt(px, pz) ?? 0);
    const foes = self.actorsOfTeam(otherTeam(team)).filter(e => e.alive);
    const friends = self.actorsOfTeam(team).filter(a => a.alive);
    const inR = (a, r) => Math.hypot(a.pos.x - px, a.pos.z - pz) <= r && Math.abs((a.pos.y || 0) - fy) <= 4.2;
    const origin = { x: px, y: fy + 1.2, z: pz };
    const seen = (a) => {
      if (src.requiresLos === false) return true;
      if (ctxLosCheck(origin, { x: a.pos.x, y: (a.pos.y || 0) + 1.2, z: a.pos.z })) return true;
      try {
        if (!map || !map.world) return true;
        const dx = a.pos.x - origin.x, dy = (a.pos.y || 0) + 1.2 - origin.y, dz = a.pos.z - origin.z;
        const len = Math.hypot(dx, dy, dz); if (len < 1e-4) return true;
        const hit = raycastWorld(map.world, origin, { x: dx / len, y: dy / len, z: dz / len }, len + 0.05);
        return !hit || hit.t >= len - 0.05;
      } catch (_) { return true; }
    };
    const ctxLosCheck = (a, b) => self.hasLineOfSight(a, b);
    const blindTarget = (e) => {
      // 闪光：除非特别标注，只有面向爆点方向的敌人会致盲
      if (src.flashFacing === false) return true;
      const dx = px - e.pos.x, dz = pz - e.pos.z, dl = Math.hypot(dx, dz) || 1;
      const fx = -Math.sin(e.yaw || 0), fz = -Math.cos(e.yaw || 0);
      return fx * dx / dl + fz * dz / dl > -0.28;
    };
    // 伤害结算（购买阶段由 damageActor 自身拦截）
    const dmg = src.damage || 0;
    if (dmg > 0) {
      for (const e of foes) if (inR(e, radius) && (src.requiresLos === false || seen(e))) {
        self.damageActor(e, dmg, { attackerId: ownerId, weaponId: null, zone: src.zone || 'body', slow: false, skill: type, point: { x: px, y: fy, z: pz } });
      }
    }
    // 多段伤害（如轨道轰炸/持续爆炸）
    if (src.hits && src.hits.length) {
      for (const h of src.hits) {
        const hr = h.radius || radius, hd = h.damage || 0;
        if (hd > 0) for (const e of foes) if (inR(e, hr)) self.damageActor(e, hd, { attackerId: ownerId, weaponId: null, zone: 'body', slow: false, skill: type, point: { x: px, y: fy, z: pz } });
        if (h.status) for (const e of foes) if (inR(e, hr) && e.skillState) applyStatus(e.skillState, h.status, h.statusDur || 1.5, ownerId);
      }
    }
    // 状态：主状态 + 次状态 + 闪光 + 标记揭示
    const applySt = (status, dur, r = radius, needSeen = true, facing = null) => {
      if (!status || !(dur > 0)) return;
      for (const e of foes) {
        if (!inR(e, r) || !e.skillState) continue;
        if (needSeen && src.requiresLos !== false && !seen(e)) continue;
        if (facing === 'flash' && !blindTarget(e)) continue;
        applyStatus(e.skillState, status, dur, ownerId);
      }
    };
    applySt(src.status, src.statusDur);
    applySt(src.status2, src.status2Dur);
    applySt('blinded', src.blindDur || src.flashDur || 0, src.flashRadius || radius, true, 'flash');
    applySt('revealed', src.revealDur || 0, src.revealRadius || radius);
    applySt('decayed', src.decayDur || 0);
    if (src.suppressDur) applySt('suppressed', src.suppressDur, radius);
    // 友方治疗 / 自身治疗
    if (src.healAllies) for (const a of friends) if (inR(a, radius)) _healActor(a, src.healAllies);
    if (src.healSelf) _healActor(owner, src.healSelf);
    // 落点爆发/持续体（烟/火/域/装置/墙）由 payload.spawn 指定
    const spawnList = Array.isArray(src.spawn) ? src.spawn : (src.spawn ? [src.spawn] : []);
    for (const sp of spawnList) {
      const born = { ...sp, ownerId, team, agentId: agentId || null, fx: fxKey, type: type, x: sp.x ?? px, y: sp.y ?? (nav.heightAt(sp.x ?? px, sp.z ?? pz) ?? fy), z: sp.z ?? pz };
      if (born.relative) { born.x = px + (born.relative[0] || 0); born.z = pz + (born.relative[1] || 0); delete born.relative; }
      if (born.kind === 'smoke' && born.blocksVision == null) born.blocksVision = true;
      if (born.kind === 'zone' && born.harmful == null) born.harmful = true;
      _pushEffect(born);
    }
    // 落点爆发视觉（走同一逐技能特效 builder，产生“飞行→落地爆发”的第二阶段）
    if (src.impactFx) {
      _pushEffect({
        kind: src.impactFx, fx: fxKey, type: type, ownerId, team, agentId: agentId || null,
        x: px, y: fy, z: pz, radius: src.impactRadius || radius, duration: src.impactDuration || 0.62,
        remaining: src.impactDuration || 0.62, visualOnly: true, impactResolved: true,
      });
    }
  };
  const _detonateProjectile = (ef, px, py, pz) => {
    if (!ef || ef.dead) return;
    ef.dead = true;
    const payload = ef.payload || {};
    _applyPayload(ef.ownerId, { ...ef, ...payload }, px, py, pz, ef.fx, ef.type, ef.agentId);
    if (payload.fxDup && payload.impactFx) { /* 可选：多段爆发由 payload.hits/spawn 处理 */ }
  };
  const _tickProjectile = (ef, dt) => {
    ef.remaining -= dt;
    const floor = nav.heightAt(ef.x, ef.z) ?? 0;
    if (ef.remaining <= 0) { _detonateProjectile(ef, ef.x, ef.y, ef.z); return true; }
    const oldX = ef.x, oldY = ef.y, oldZ = ef.z;
    const vyOld = ef.vy || 0;
    ef.vy = vyOld - (ef.gravity || 0) * dt;
    let nx = oldX + (ef.vx || 0) * dt, ny = oldY + ((vyOld + ef.vy) * 0.5) * dt, nz = oldZ + (ef.vz || 0) * dt;
    const dy = ny - oldY, dx = nx - oldX, dz = nz - oldZ, seg = Math.hypot(dx, dy, dz);
    let hit = null;
    try {
      if (seg > 1e-5 && map && map.world) {
        const h = raycastWorld(map.world, { x: oldX, y: oldY, z: oldZ }, { x: dx / seg, y: dy / seg, z: dz / seg }, seg + 0.03);
        if (h && h.t < seg - 0.01) hit = { type: 'wall', t: h.t };
      }
    } catch (_) {}
    const restY = ef.restY ?? 0.12;
    const nf = nav.heightAt(nx, nz) ?? 0;
    if (ny <= nf + restY) hit = { type: 'floor', y: nf + restY };
    if (hit) {
      const maxB = ef.maxBounces ?? 0;
      if ((ef.bounce || 0) > 0 && (ef.bounces || 0) < maxB) {
        ef.bounces = (ef.bounces || 0) + 1;
        if (hit.type === 'floor') {
          ef.x = nx; ef.z = nz; ef.y = hit.y;
          ef.vy = Math.abs(ef.vy) * (ef.bounceUp || 0.5);
          ef.vx = (ef.vx || 0) * 0.72; ef.vz = (ef.vz || 0) * 0.72;
        } else {
          // 撞墙反弹：水平分量反向（无碰撞法线时近似处理，随后由导航吸附回可行走面）
          ef.x = oldX - dx * 0.25; ef.y = oldY; ef.z = oldZ - dz * 0.25;
          ef.vx = -(ef.vx || 0) * 0.7; ef.vz = -(ef.vz || 0) * 0.7; ef.vy = Math.abs(ef.vy) * 0.35;
        }
        return false;
      }
      const t = hit.type === 'wall' ? Math.max(0, (hit.t || 0) / Math.max(seg, 1e-5)) : 1;
      _detonateProjectile(ef, oldX + dx * t, hit.type === 'floor' ? hit.y : oldY + dy * t, oldZ + dz * t);
      return true;
    }
    ef.x = nx; ef.y = ny; ef.z = nz;
    return false;
  };
  const _tickDevice = (ef, dt) => {
    const owner = self.actors.get(ef.ownerId); if (!owner) return;
    const foes = self.actorsOfTeam(otherTeam(owner.team)).filter(e => e.alive);
    const seen = (a) => {
      try { return self.hasLineOfSight({ x: ef.x, y: (ef.y || 0) + 1.1, z: ef.z }, { x: a.pos.x, y: (a.pos.y || 0) + 1.1, z: a.pos.z }); } catch (_) { return true; }
    };
    const mode = ef.deviceMode || null;
    if (!mode) return;
    const aggro = mode === 'hunter' || mode === 'pet' || mode === 'roamer';
    const sensorR = aggro ? (ef.detectRadius || 14) : (ef.triggerRadius || ef.radius || 3);
    const near = foes.filter(e => Math.hypot(e.pos.x - ef.x, e.pos.z - ef.z) <= sensorR && Math.abs((e.pos.y || 0) - (ef.y || 0)) < 3.6 && (!aggro || seen(e)))
      .sort((a, b) => Math.hypot(a.pos.x - ef.x, a.pos.z - ef.z) - Math.hypot(b.pos.x - ef.x, b.pos.z - ef.z));
    if (mode === 'turret') {
      ef.tickAcc = (ef.tickAcc || 0) + dt;
      if (ef.tickAcc >= (ef.fireInterval || 0.55)) {
        ef.tickAcc = 0;
        const t = near[0];
        if (t) {
          self.damageActor(t, ef.turretDamage || 10, { attackerId: owner.id, weaponId: null, zone: 'body', slow: false, skill: ef.type, point: { x: t.pos.x, y: t.pos.y, z: t.pos.z } });
          if (ef.turretSlow && t.skillState) applyStatus(t.skillState, 'slowed', ef.turretSlow, owner.id);
        }
      }
    } else if (mode === 'trap' || mode === 'alarm' || mode === 'sensor') {
      if (!ef.triggered && near.length) {
        ef.triggered = true;
        _applyPayload(ef.ownerId, { ...ef, ...(ef.payload || {}) }, ef.x, ef.y || 0, ef.z, ef.fx, ef.type, ef.agentId);
        ef.remaining = Math.min(ef.remaining, ef.triggerLinger ?? 0.7);
      }
    } else if (mode === 'camera' || mode === 'recon') {
      ef.tickAcc = (ef.tickAcc || 0) + dt;
      if (ef.tickAcc >= (ef.pulseInterval || 0.8)) {
        ef.tickAcc = 0;
        for (const e of foes) if (Math.hypot(e.pos.x - ef.x, e.pos.z - ef.z) <= (ef.detectRadius || ef.radius || 12) && e.skillState) applyStatus(e.skillState, 'revealed', ef.revealDur || 1.8, owner.id);
      }
    } else if (mode === 'hunter' || mode === 'pet' || mode === 'roamer') {
      if (near.length) {
        const t = near[0];
        const dx = t.pos.x - ef.x, dz = t.pos.z - ef.z, dl = Math.hypot(dx, dz) || 1;
        if (dl <= (ef.triggerRadius || 1.45)) {
          _applyPayload(ef.ownerId, { ...ef, ...(ef.payload || {}) }, ef.x, nav.heightAt(ef.x, ef.z) ?? ef.y ?? 0, ef.z, ef.fx, ef.type, ef.agentId);
          ef.remaining = Math.min(ef.remaining, 0.16);
          ef.triggered = true;
        } else if (!ef.triggered) {
          const sp = (ef.speed || 5.2) * dt;
          const nx = ef.x + dx / dl * Math.min(sp, dl - 1.2), nz = ef.z + dz / dl * Math.min(sp, dl - 1.2);
          const snapped = (() => { try { return nav.snap(nx, nz, 2.0); } catch (_) { return null; } })();
          if (snapped) { ef.x = snapped.x; ef.z = snapped.z; ef.y = snapped.y ?? nav.heightAt(snapped.x, snapped.z) ?? ef.y ?? 0; }
          else { ef.x = nx; ef.z = nz; ef.y = nav.heightAt(nx, nz) ?? ef.y ?? 0; }
        }
      } else if (ef.wander && !ef.triggered) {
        ef.x += (ef.vx || 0) * dt; ef.z += (ef.vz || 0) * dt;
        ef.y = nav.heightAt(ef.x, ef.z) ?? ef.y ?? 0;
      }
    }
  };

  // 回合内世界效果倒计时 + 持续区域伤害（S16.27：投掷物/装置/区域均由同一循环逐帧推进）
  self.tickSkillEffects = (dt) => {
    if (!self.worldEffects.length) return;
    // 官方：购买阶段布置的陷阱/墙体/烟雾不消耗持续时间（冷却同样冻结到回合阶段才开始走）
    if (match.state.phase === 'buy') return;
    const live = match.state.phase === 'live' || match.state.phase === 'planted';
    for (let i = self.worldEffects.length - 1; i >= 0; i--) {
      const ef = self.worldEffects[i];
      if (!ef) continue;
      if (ef.kind === 'projectile') {
        const gone = _tickProjectile(ef, dt);
        if (gone || ef.remaining <= 0) self.worldEffects.splice(i, 1);
        continue;
      }
      if (ef.kind === 'device' || ef.kind === 'pet') _tickDevice(ef, dt);
      if (ef.visualOnly) {
        ef.remaining -= dt;
        if (ef.remaining <= 0) self.worldEffects.splice(i, 1);
        continue;
      }
      ef.age = (ef.age || 0) + dt;
      // S17.00 官方绝对屏障：成形 0.4s 后沿施放方向前推 27.5m（4.6s）；辅助射击半速
      if (ef.move && !ef.move.done) {
        const m = ef.move, t0 = m.start ?? 0, t1 = m.end ?? 1e9;
        if (ef.age >= t0 && ef.age <= t1) {
          const left = (m.distance || 0) - (m.traveled || 0);
          const d = Math.min(Math.max(0, left), Math.min(dt, 0.05) * (m.speed || 0));
          ef.x += (m.dx || 0) * d;
          ef.z += (m.dz || 0) * d;
          m.traveled = (m.traveled || 0) + d;
          if (m.traveled >= (m.distance || 0) - 1e-4) m.done = true;
        }
      }
      ef.remaining = (ef.remaining ?? 0) - dt;
      if (live && ef.harmful && ef.dps > 0 && ef.remaining > 0) {
        ef.tickAcc = (ef.tickAcc || 0) + dt;
        if (ef.tickAcc >= 0.5) {
          ef.tickAcc -= 0.5;
          for (const t of self.actors.values()) {
            if (!t.alive || t.team === ef.team) continue;
            if (Math.hypot(t.pos.x - ef.x, t.pos.z - ef.z) <= (ef.radius || 3)) {
              self.damageActor(t, (ef.dps || 10) * 0.5, { attackerId: ef.ownerId, weaponId: null, slow: false, skill: ef.type, point: { x: ef.x, y: ef.y, z: ef.z } });
              if (ef.zoneStatus && t.skillState) applyStatus(t.skillState, ef.zoneStatus, ef.zoneStatusDur || 1.2, ef.ownerId);
            }
          }
        }
      }
      if (ef.remaining <= 0) self.worldEffects.splice(i, 1);
    }
  };

  // AI 自动施放（?skills=1 或默认非短局开启；短局 seed66 测试关闭保证确定性）
  self.autoUseSkills = () => {
    if (match.cfg.mode === 'tdm') return; // 死斗无技能（官方 Deathmatch 禁用特工技能）
    if (!autoSkills) return;
    if (match.state.phase !== 'live' && match.state.phase !== 'planted') return;
    for (const a of self.actors.values()) {
      if (!a.alive || a.isHuman || !a.skillState) continue;
      const next = self.skillAiAt.get(a.id) || 0;
      if (self.clock < next) continue;
      self.skillAiAt.set(a.id, self.clock + 2.8 + a.slotIndex * 0.37);
      if (!canUseSkills(a.skillState)) continue;
      const ag = getAgent(a.agentId); if (!ag || !ag.skills) continue;
      const vis = a.visibleId ? self.actors.get(a.visibleId) : null;
      const ready = (slot) => {
        // S15 两段式：已准备就绪（armed）时即使充能已扣也算就绪，交给 autoUseSkills 触发第二段
        const pend = a.skillState.pending && a.skillState.pending[slot];
        if (pend && pend.stage === 'armed') return true;
        if (slot === 'x') return (a.skillState.ultPoints || 0) >= (a.skillState.ultCost || 8);
        return (a.skillState.charges[slot] || 0) > 0;
      };
      const cool = (slot) => (a.skillState.cooldowns[slot] || 0) <= 0;
      const off = new Set(['flash', 'blind_eye', 'blind_orb', 'flash_hawk', 'pulse_both', 'stun_bolt', 'stun_quake', 'stun_grenade', 'stun_star', 'stun_pet', 'slow_grenade', 'slow_orb', 'snare', 'grav_net', 'grav_well', 'pull_field', 'trap_slow', 'suppress_bolt', 'suppress_blade', 'suppress_ult', 'grenade', 'cluster_grenade', 'rocket', 'blast_pack', 'shock_bolt', 'missile', 'quake_ult', 'fault_line', 'knife_ult', 'hunter_ult', 'shark_ult', 'seekers', 'wolf', 'prowler']);
      const sup = new Set(['heal', 'soul_heal', 'siphon', 'resurrect', 'stim', 'stim_beacon', 'empress', 'overdrive', 'evolve_ult', 'devourer']);
      const setup = new Set(['smoke', 'smoke_orb', 'star_smoke', 'wall', 'zone', 'recon', 'deploy']);
      let slot = null;
      if (vis) {
        for (const s of ['x', 'e', 'q', 'c']) if (ready(s) && cool(s) && off.has(ag.skills[s].type)) { slot = s; break; }
        // 兜底：敌方可见时任何就绪的付费技能都可以交出（覆盖所有 97 种 type）
        if (!slot) for (const s of ['x', 'q', 'c']) if (ready(s) && cool(s) && !sup.has(ag.skills[s].type)) { slot = s; break; }
      }
      if (!slot && a.hp < 65) {
        for (const s of ['e', 'q', 'c']) if (ready(s) && cool(s) && sup.has(ag.skills[s].type)) { slot = s; break; }
      }
      if (!slot) {
        for (const s of ['e', 'q', 'c']) if (ready(s) && cool(s) && setup.has(skillFamily(ag.skills[s].type))) { slot = s; break; }
      }
      if (!slot) continue;
      const point = vis ? { x: vis.pos.x, y: vis.pos.y, z: vis.pos.z } : undefined;
      const r = self.castSkill(a.id, slot, { point });
      if (r && r.ok) a.skillAiAt = self.clock + 4.2 + a.slotIndex * 0.41;
    }
  };

  // ── 伤害 / 击杀 ──
  self.damageActor = (target, rawDamage, info = {}) => {
    if (!target || !target.alive) return;
    if (match.state.phase !== 'live' && match.state.phase !== 'planted') return;
    if (target.skillState && hasStatus(target.skillState, 'invulnerable')) return;
    const dmg = Math.max(0, Math.round(rawDamage * (target.skillState ? damageTakenMul(target.skillState) : 1)));
    if (dmg <= 0) return;
    const ep = economy.getPlayer(target.id);
    let absorbed = 0, hpDamage = dmg;
    if (ep && !info.ignoreShield) {
      const ab = economy.absorbDamage(target.id, dmg);
      absorbed = ab.absorbed; hpDamage = ab.remaining;
      target.shield = Math.max(0, ep.armor.points || 0);
    } else if (ep) {
      target.shield = Math.max(0, ep.armor.points || 0);
    }
    target.hp = Math.max(0, target.hp - hpDamage);
    target.hitFlash = 1;
    target.lastHurtAt = self.clock;
    target.alertUntil = Math.max(target.alertUntil, self.clock + 2.4);
    target.lastAttackerId = info.attackerId || null;
    if (target.slowTimer !== undefined && info.slow !== false) target.slowTimer = 0.45;
    // 受伤打断下包 / 拆包
    if (target.planting) target.cancelPlant('damage');
    if (target.defusing) target.cancelDefuseSelf('damage');
    const mp = match.players.get(target.id);
    if (mp) { mp.hp = target.hp; }
    const attacker = info.attackerId ? self.actors.get(info.attackerId) : null;
    if (attacker && attacker.team !== target.team) {
      attacker.stats.damage += dmg; attacker.roundStats.damage += dmg;
    }
    self.stats.hits++;
    if (info.zone === 'head') { self.stats.headshots++; if (attacker) attacker.stats.headshots++; }
    const lethal = target.hp <= 0;
    self.emit({
      type: 'hit', attackerId: info.attackerId || null, targetId: target.id, damage: dmg,
      absorbed, hpDamage, zone: info.zone || 'body', headshot: info.zone === 'head',
      lethal, point: info.point || null, distance: info.distance ?? 0,
    });
    if (lethal) {
      const ok = match.kill(target.id, {
        killerId: info.attackerId || null, weaponId: info.weaponId || null,
        zone: info.zone || 'body', headshot: info.zone === 'head',
        pos: { x: target.pos.x, y: target.pos.y, z: target.pos.z },
        distance: info.distance ?? 0,
      });
      if (!ok) { target.alive = false; target.hitboxes = null; }
    } else {
      target.syncHitboxes();
    }
  };

  // ── 开火结算（Bot 与人类玩家共用） ──
  self.resolveShot = (actor, ev) => {
    if (!actor.alive || !ev || ev.type !== 'shot') return;
    actor.stats.shots++; self.stats.shots++;
    const eye = { x: actor.pos.x, y: actor.pos.y + actor.eye, z: actor.pos.z };
    const enemies = self.actorsOfTeam(otherTeam(actor.team)).filter(e => e.alive && e !== actor);
    const pelletOut = [];
    let anyHit = false;

    if (ev.melee) {
      // S16.85 官方近战判定：2.3m 扇形内最近敌人；正面轻击 50 / 重击 75，背后命中伤害翻倍（轻击 100 / 重击 150）
      let best = null, bestD = 2.3;
      for (const e of enemies) {
        const d = dist3D(actor.pos, e.pos);
        if (d > bestD) continue;
        const dyaw = Math.abs(angleDiff(yawToDir(e.pos.x - actor.pos.x, e.pos.z - actor.pos.z), actor.yaw));
        if (dyaw > 0.7) continue;
        best = e; bestD = d;
      }
      let backstab = false;
      if (best) {
        let dmg = ev.heavy ? actor.weapon.damage.heavy : actor.weapon.damage.light;
        // 背击 ×2：攻击者位于目标背后半区（目标朝向与「目标→攻击者」向量点积为负）
        const toAtkX = actor.pos.x - best.pos.x, toAtkZ = actor.pos.z - best.pos.z;
        const len = Math.hypot(toAtkX, toAtkZ);
        if (len > 1e-4) {
          const fwdX = -Math.sin(best.yaw), fwdZ = -Math.cos(best.yaw);
          const dot = (toAtkX * fwdX + toAtkZ * fwdZ) / len;
          if (dot < -0.15) { backstab = true; dmg *= 2; }
        }
        anyHit = true;
        self.damageActor(best, dmg, { attackerId: actor.id, weaponId: actor.weaponId, zone: 'body', distance: bestD, melee: true, heavy: !!ev.heavy, backstab });
        pelletOut.push({ from: eye, to: { x: best.pos.x, y: best.pos.y + 1.2, z: best.pos.z }, hit: { id: best.id, zone: 'body', backstab } });
      }
      self.emit({ type: 'shot', actorId: actor.id, weaponId: actor.weaponId, melee: true, heavy: !!ev.heavy, combo: ev.combo | 0, backstab, origin: eye, pellets: pelletOut, hit: anyHit, isHuman: actor.isHuman });
      return;
    }

    // AI 额外瞄准误差（人类玩家只吃 WeaponSystem 的散布）
    let errYaw = 0, errPitch = 0;
    if (!actor.isHuman) {
      const tgt = actor.visibleId ? self.actors.get(actor.visibleId) : null;
      const td = tgt && tgt.alive ? dist3D(actor.pos, tgt.pos) : 18;
      const d = actor.diff;
      const coneDeg = d.aimErrorDeg * (0.68 + Math.min(1, td / 42) * 0.58) * (actor.slowTimer > 0 ? 1.12 : 1);
      const r = coneDeg * DEG;
      errYaw = (actor.rng() * 2 - 1) * r;
      errPitch = (actor.rng() * 2 - 1) * r * 0.72;
    }

    const pellets = ev.pellets && ev.pellets.length ? ev.pellets : [{ dYaw: 0, dPitch: 0 }];
    for (const p of pellets) {
      const yaw = actor.yaw + errYaw + (p.dYaw || 0) * DEG;
      const pitch = clamp(actor.pitch + errPitch + (p.dPitch || 0) * DEG, -1.45, 1.45);
      const dir = dirVec(yaw, pitch);
      const res = hitscanShot({
        origin: eye, dir, world: map.world, targets: enemies, weapon: actor.weapon, maxDist: 160,
      });
      const start = { x: eye.x + dir.x * 0.45, y: eye.y - 0.08 + dir.y * 0.45, z: eye.z + dir.z * 0.45 };
      let end = null, hit = null;
      // 技能屏障墙阻挡子弹（Sage 玉城等可被摧毁墙体）
      let wallBlocked = null;
      if (res.hit === 'target' && res.target && res.point) {
        const f = self.raycastEffectBlock(eye, res.point);
        if (f && f.t < res.t - 0.05) wallBlocked = f;
      } else if (res.point) {
        wallBlocked = self.raycastEffectBlock(eye, res.point);
      } else {
        const far = { x: eye.x + dir.x * 60, y: eye.y + dir.y * 60, z: eye.z + dir.z * 60 };
        wallBlocked = self.raycastEffectBlock(eye, far);
      }
      if (wallBlocked) {
        const f = wallBlocked.frac;
        end = { x: eye.x + (res.point ? res.point.x - eye.x : dir.x * 60) * f, y: eye.y + (res.point ? res.point.y - eye.y : dir.y * 60) * f, z: eye.z + (res.point ? res.point.z - eye.z : dir.z * 60) * f };
        const ef = wallBlocked.ef;
        if (Number.isFinite(ef.hp)) { ef.hp -= Math.max(10, (actor.weapon?.damage?.body || 30) * 0.6); if (ef.hp <= 0) ef.remaining = 0; }
        self.emit({ type: 'wallImpact', x: end.x, y: end.y, z: end.z, skill: ef.type });
      } else if (res.hit === 'target' && res.target) {
        end = res.point;
        hit = { id: res.target.id, zone: res.zone, damage: res.damage, wallBang: !!res.wallBang };
        anyHit = true;
        actor.stats.hits++;
        self.damageActor(res.target, res.damage, {
          attackerId: actor.id, weaponId: actor.weaponId, zone: res.zone,
          distance: res.t, point: res.point,
        });
      } else {
        const tMax = res.point ? res.t : 60;
        end = res.point || { x: eye.x + dir.x * 60, y: eye.y + dir.y * 60, z: eye.z + dir.z * 60 };
        void tMax;
      }
      pelletOut.push({ from: start, to: end, hit });
    }
    self.emit({
      type: 'shot', actorId: actor.id, weaponId: actor.weaponId, origin: eye, pellets: pelletOut,
      hit: anyHit, isHuman: actor.isHuman, spreadDeg: ev.spreadDeg, recoilPitch: ev.recoilPitch || 0,
      recoilYaw: ev.recoilYaw || 0, silencer: !!actor.weapon.silencer,
      alt: !!ev.alt, ads: !!ev.ads, count: ev.count || pellets.length,
    });
    self.emitNoise({ x: actor.pos.x, y: actor.pos.y, z: actor.pos.z, team: actor.team, sourceId: actor.id, kind: 'gun', radius: 48 });
    if (!actor.isHuman) {
      if (actor.burstLeft > 0) actor.burstLeft--;
      if (actor.burstLeft <= 0) {
        const [p0, p1] = actor.diff.burstPause;
        actor.burstPause = randRange(actor.rng, p0, p1);
        if (actor.ws) actor.ws.releaseTrigger();
      }
    }
  };

  self.handleWeaponEvents = (actor, evs) => {
    if (!evs) return;
    const arr = Array.isArray(evs) ? evs : [evs];
    for (const ev of arr) {
      if (!ev) continue;
      if (ev.type === 'shot') self.resolveShot(actor, ev);
      else if (ev.type === 'reloadStart') self.emit({ type: 'reloadStart', actorId: actor.id, weaponId: actor.weaponId });
      else if (ev.type === 'reloadDone') self.emit({ type: 'reloadDone', actorId: actor.id, ammo: ev.ammo });
      else if (ev.type === 'empty' && !actor.isHuman && actor.ws && !actor.ws.reloading) {
        if (actor.ws.startReload()) self.emit({ type: 'reloadStart', actorId: actor.id, weaponId: actor.weaponId });
      }
    }
  };

  // ── 人类玩家接口 ──
  self.syncHuman = (id, data = {}) => {
    const a = self.actors.get(id);
    if (!a || !a.isHuman) return false;
    if (Number.isFinite(data.x)) a.pos.x = data.x;
    if (Number.isFinite(data.y)) a.pos.y = data.y;
    if (Number.isFinite(data.z)) a.pos.z = data.z;
    if (Number.isFinite(data.yaw)) a.yaw = data.yaw;
    if (Number.isFinite(data.pitch)) a.pitch = clamp(data.pitch, -1.45, 1.45);
    if (data.ctx) a.humanCtx = { ...a.humanCtx, ...data.ctx };
    a.syncHitboxes();
    return true;
  };
  self.setHumanFire = (id, pressed) => {
    const a = self.actors.get(id);
    if (!a || !a.isHuman) return;
    const was = !!a.humanFire;
    a.humanFire = !!pressed;
    // S16.60：按下沿写入 ~110ms 输入缓冲（端瓦手感），让「冷却前一点点点下」也能在冷却结束瞬间出膛；
    // 长按不会重复写缓冲，因此所有半自动武器（含标配右键霰弹）按住只打 1 发。
    if (pressed && !was) a.humanClickBuf = 0.11;
    if (!pressed && a.ws) a.ws.releaseTrigger();
  };
  self.humanReload = (id) => {
    const a = self.actors.get(id);
    if (!a || !a.isHuman || !a.alive) return false;
    a.humanReload = true;
    return true;
  };
  /** 取当前存活 actor（场景接口） */
  self.actor = (id) => self.actors.get(id);
  self.aliveOf = (team) => self.actorsOfTeam(team).filter(a => a.alive).length;

  // ── 每帧推进 ──
  self.updateAssignments = () => {
    const st = match.state, spike = st.spike;
    // 防守方拆包者：正在拆的 > 之前已指派且存活的 > 距离最近的 AI 防守者（锁定后不因微小距离变化反复切换）
    if (st.phase === 'planted' && spike.pos) {
      const defTeam = st.sides.team0 === 'defend' ? 'team0' : 'team1';
      const cur = st.defusing ? self.actors.get(st.defusing.playerId) : null;
      let pick = null;
      if (cur && cur.alive && cur.team === defTeam && !cur.isHuman) pick = cur.id;
      if (!pick) {
        const prevId = self.teamDefuser[defTeam];
        const prev = prevId ? self.actors.get(prevId) : null;
        if (prev && prev.alive && prev.team === defTeam && !prev.isHuman) pick = prevId;
      }
      if (!pick) {
        let best = null, bestD = Infinity;
        for (const a of self.actorsOfTeam(defTeam)) {
          if (!a.alive || a.isHuman) continue;
          const d = Math.hypot(a.pos.x - spike.pos.x, a.pos.z - spike.pos.z);
          if (d < bestD) { bestD = d; best = a; }
        }
        if (best) pick = best.id;
      }
      self.teamDefuser = pick ? { [defTeam]: pick } : {};
      const defTeamOther = otherTeam(defTeam);
      delete self.teamDefuser[defTeamOther];
    } else {
      self.teamDefuser = {};
    }
    // 进攻方拾包者：已指派且存活 > 最近者
    const canRetrieve = spike.pos && (spike.state === 'dropped' || (spike.state === 'ground' && (st.phase === 'live' || st.phase === 'planted') && self.clock >= (self.roundStartClock || 0) + 1.2));
    if (canRetrieve) {
      const atkTeam = st.sides.team0 === 'attack' ? 'team0' : 'team1';
      let pick = null;
      const prev = self.spikeRetriever ? self.actors.get(self.spikeRetriever) : null;
      if (prev && prev.alive && prev.team === atkTeam && !prev.isHuman) pick = prev.id;
      if (!pick) {
        let best = null, bestD = Infinity;
        for (const a of self.actorsOfTeam(atkTeam)) {
          if (!a.alive || a.isHuman) continue;
          const d = Math.hypot(a.pos.x - spike.pos.x, a.pos.z - spike.pos.z);
          if (d < bestD) { bestD = d; best = a; }
        }
        if (best) pick = best.id;
      }
      self.spikeRetriever = pick;
    } else {
      self.spikeRetriever = null;
    }
    for (const a of self.actors.values()) a.isRetriever = (a.id === self.spikeRetriever);
  };

  // 人类长按 4 下包/拆包；松手、移动、受击或离开范围都会取消（拆包 3.5s 前保留半拆进度由 match 处理）
  self.setHumanUse = (actorId, pressed) => {
    const a = self.actors.get(actorId);
    if (!a || a.isHuman === false) return;
    const now = !!pressed;
    const was = !!a.humanUse;
    a.humanUse = now;
    if (was && !now) {
      if (a.planting) a.cancelPlant('release');
      if (a.defusing) a.cancelDefuseSelf('release');
    }
  };

  function updateHumanSpike(a, dt) {
    const st = match.state, sp = st.spike;
    if (!a.alive) return false;
    // 官方 Post-Round：幸存者仍可行动；若手持爆能器在回合后完成下包，只拿经济/终极点，不影响胜负
    const postPlant = st.phase === 'roundEnd' && sp.state === 'carried' && sp.carrierId === a.id && a.team === match.attackers;
    if (st.phase !== 'live' && st.phase !== 'planted' && st.phase !== 'buy' && !postPlant) {
      if (a.planting) a.cancelPlant('phase');
      if (a.defusing) a.cancelDefuseSelf('phase');
      return false;
    }
    const want = !!a.humanUse;
    const moving = !!(a.humanCtx && a.humanCtx.wantMove);
    const grounded = !a.humanCtx || a.humanCtx.grounded !== false;
    // 购买阶段/回合阶段：进攻方走过地面或掉落的爆能器自动拾取（官方不需要额外按键）
    if ((st.phase === 'buy' || st.phase === 'live') && a.team === match.attackers && sp.pos && (sp.state === 'ground' || sp.state === 'dropped')) {
      if (Math.hypot(a.pos.x - sp.pos.x, a.pos.z - sp.pos.z) <= 1.45 && Math.abs((a.pos.y || 0) - (sp.pos.y || 0)) < 2.2) {
        if (match.pickUpSpike(a.id)) self.emit({ type: 'pickup', actorId: a.id });
      }
    }
    if (st.phase === 'buy') return false;
    if (!want || moving || !grounded) {
      if (a.planting) a.cancelPlant(want ? 'move' : 'release');
      if (a.defusing) a.cancelDefuseSelf(want ? 'move' : 'release');
      return false;
    }
    if (st.phase === 'live' || postPlant) {
      if (a.defusing) a.cancelDefuseSelf('phase');
      // 进攻方走到掉落的爆能器旁自动拾取（与 AI 同一规则）
      if (sp.state === 'dropped' && sp.pos && a.team === match.attackers) {
        if (Math.hypot(a.pos.x - sp.pos.x, a.pos.z - sp.pos.z) <= 1.75 && Math.abs((a.pos.y || 0) - (sp.pos.y || 0)) < 2.0) {
          if (match.pickUpSpike(a.id)) self.emit({ type: 'pickup', actorId: a.id });
        }
      }
      const carried = sp.state === 'carried' && sp.carrierId === a.id;
      if (!carried) { if (a.planting) a.cancelPlant('nospike'); return false; }
      const sites = map.sites && map.sites.length ? map.sites : [];
      const onSite = sites.some(sc => Math.hypot(a.pos.x - sc.center.x, a.pos.z - sc.center.z) <= (sc.radius || 10) && Math.abs((a.pos.y || 0) - ((sc.center.y) || 0)) < 4.0);
      if (!onSite) { if (a.planting) a.cancelPlant('outside_site'); return false; }
      if (a.plantCooldown > 0 || a.planting) {
        if (!a.planting) return false;
      }
      a.humanFire = false; if (a.ws) a.ws.releaseTrigger();
      if (!a.planting) {
        a.planting = true; a.plantT = 0;
        self.emit({ type: 'plantStart', actorId: a.id, pos: { ...a.pos } });
      }
      a.plantT += dt;
      if (a.plantT >= (match.cfg.plantTime || 4)) {
        const pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z };
        a.planting = false; a.plantT = 0;
        if (!match.plant(a.id, pos)) a.plantCooldown = 0.8;
      }
      return true;
    }
    // planted：防守方在爆能器旁长按 4 拆包
    if (a.planting) a.cancelPlant('phase');
    if (a.team !== match.defenders || !sp.pos) { if (a.defusing) a.cancelDefuseSelf('phase'); return false; }
    const d = Math.hypot(a.pos.x - sp.pos.x, a.pos.z - sp.pos.z), dy = Math.abs((a.pos.y || 0) - (sp.pos.y || 0));
    if (d > 1.85 || dy > 2.0) { if (a.defusing) a.cancelDefuseSelf('range'); return false; }
    a.humanFire = false; if (a.ws) a.ws.releaseTrigger();
    if (!st.defusing) {
      if (a.defuseCancelCooldown > 0) return true;
      if (match.defuseStart(a.id)) {
        a.defusing = true;
        self.emit({ type: 'defuseStart', actorId: a.id, resumeFrom: st.defuseKept || 0 });
      }
    } else if (st.defusing.playerId === a.id) {
      a.defusing = true;
    }
    return true;
  }

  self.updateHuman = (a, dt) => {
    const ws = a.ws;
    if (!ws) return;
    const phase = match.state.phase;
    const ctx = { speedRatio: 0, grounded: true, crouched: false, ads: false, ...a.humanCtx, time: self.clock };
    if (!a.alive) { ws.releaseTrigger(); a.humanClickBuf = 0; return; }
    const spikeBusy = updateHumanSpike(a, dt);
    if (a.humanReload) {
      a.humanReload = false;
      if (ws.startReload()) self.emit({ type: 'reloadStart', actorId: a.id, weaponId: a.weaponId });
    }
    // S16.27：购买阶段也允许开枪（官方：购买阶段可正常开火/换弹，但伤害结算只在 live/planted 生效）
    if (phase !== 'live' && phase !== 'planted' && phase !== 'buy') {
      ws.releaseTrigger(); a.humanClickBuf = 0;
      const evs = ws.update(dt, ctx);
      if (evs && evs.length) self.handleWeaponEvents(a, evs);
      return;
    }
    if (spikeBusy || a.planting || a.defusing) {
      ws.releaseTrigger();
      a.humanClickBuf = 0;
      a.humanReload = false;
      const evs = ws.update(dt, { ...ctx, ads: false });
      if (evs && evs.length) self.handleWeaponEvents(a, evs);
      return;
    }
    // 右键：开镜武器进入 ADS（散布/射速/视野变化）；标配右键为霰弹 3 弹丸齐射；近战右键为重击
    const isMeleeW = !!(a.weapon && a.weapon.category === 'melee');
    const altCtx = !!ctx.ads && !!a.weapon && (!!a.weapon.adsZoom || a.weapon.id === 'classic' || !!a.weapon.altBurst || !!a.weapon.altPellets || isMeleeW);
    const eff = effectiveFireMode(a.weapon, altCtx);
    // S16.77 近战：左键三连横斩（按住循环），右键单次重劈（按下沿触发，避免按住连发）；重击 0.75s 冷却
    if (eff.mode === 'melee') {
      const heavyEdge = isMeleeW && !!ctx.ads && !a._meleeAltLatch;
      if (isMeleeW) a._meleeAltLatch = !!ctx.ads;
      const wantSwing = a.humanFire || heavyEdge;
      if (wantSwing && ws.cooldown <= 0 && ws.equipTimer <= 0 && !ws.reloading) {
        const ev = ws.pressTrigger(ctx); ws.releaseTrigger();
        if (ev && ev.type === 'shot') { if (a.humanFire) a.humanClickBuf = 0; self.handleWeaponEvents(a, [ev]); }
      }
    } else if (eff.mode === 'semi') {
      if (a.humanClickBuf > 0 && ws.cooldown <= 0 && ws.burstLeft <= 0 && ws.equipTimer <= 0 && !ws.reloading) {
        const ev = ws.pressTrigger(ctx);
        ws.releaseTrigger();
        if (ev && ev.type === 'shot') { a.humanClickBuf = 0; self.handleWeaponEvents(a, [ev]); }
      }
    } else if (a.humanFire) {
      if (eff.mode === 'auto' || eff.mode === 'melee') {
        ws.held = true;
        if (eff.mode === 'melee' && ws.cooldown <= 0) {
          const ev = ws.pressTrigger(ctx); ws.releaseTrigger();
          if (ev && ev.type === 'shot') self.handleWeaponEvents(a, [ev]);
        }
      } else if (eff.mode === 'burst' && ws.cooldown <= 0 && ws.burstLeft <= 0) {
        const ev = ws.pressTrigger(ctx);
        ws.releaseTrigger();
        if (ev && ev.type === 'shot') self.handleWeaponEvents(a, [ev]);
      }
    } else {
      ws.releaseTrigger();
    }
    if (a.humanClickBuf > 0) a.humanClickBuf = Math.max(0, a.humanClickBuf - dt);
    const evs = ws.update(dt, ctx);
    if (evs && evs.length) self.handleWeaponEvents(a, evs);
    if ((a.humanFire || a.humanClickBuf > 0 || (altCtx && a.weapon.id === 'classic' && a.humanFire)) && ws.ammo <= 0 && !ws.reloading && ws.equipTimer <= 0) {
      a.humanClickBuf = 0;
      if (ws.startReload()) self.emit({ type: 'reloadStart', actorId: a.id, weaponId: a.weaponId });
    }
  };

  function ws_releaseHuman(a, dt) {
    const ws = a.ws; if (!ws) return;
    ws.releaseTrigger();
    const c0 = a.humanCtx || {};
    const evs = ws.update(dt, { speedRatio: c0.speedRatio || 0, grounded: c0.grounded !== false, crouched: !!c0.crouched, ads: false, landTimer: c0.landTimer || 0, time: self.clock });
    if (evs && evs.length) self.handleWeaponEvents(a, evs);
  }

  self.tick = (dt) => {
    const phase0 = match.state.phase;
    if (phase0 === 'idle' || phase0 === 'matchEnd') return self.snapshot();
    self.clock += dt;
    match.tick(dt);
    economy.tick(dt);
    const phase = match.state.phase;
    if (phase === 'buy' || phase === 'live' || phase === 'planted' || phase === 'roundEnd') {
      if (match.cfg.mode === 'tdm' && phase === 'live') {
        for (const a of self.actors.values()) {
          if (!a.alive && a.respawnAt && self.clock >= a.respawnAt) tdmRespawn(a);
        }
      }
      self.updateAssignments();
      for (const a of self.actors.values()) {
        if (a.isHuman) {
          a.clock = self.clock;
          if (!a.alive) continue;
          if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt);
          if (a.slowTimer > 0) a.slowTimer = Math.max(0, a.slowTimer - dt);
          if (a.plantCooldown > 0) a.plantCooldown = Math.max(0, a.plantCooldown - dt);
          if (a.defuseCancelCooldown > 0) a.defuseCancelCooldown = Math.max(0, a.defuseCancelCooldown - dt);
          if (a.skillState && phase !== 'buy') tickSkillState(a.skillState, dt);
          if (a.skillState && !canAct(a.skillState)) {
            ws_releaseHuman(a, dt);
          } else {
            self.updateHuman(a, dt);
          }
          a.syncHitboxes();
        } else {
          a.update(dt);
        }
      }
      for (const a of self.actors.values()) self.resolveWallCollision(a);
      self.tickSkillEffects(dt);
      self.autoUseSkills();
      // 终极技能能量球拾取
      if (self.orbs.length && (phase === 'live' || phase === 'planted')) {
        for (const orb of self.orbs) {
          if (orb.taken) continue;
          for (const a of self.actors.values()) {
            if (!a.alive) continue;
            if (Math.hypot(a.pos.x - orb.x, a.pos.z - orb.z) <= 1.25 && Math.abs((a.pos.y || 0) - orb.y) <= 2.2) {
              orb.taken = true;
              self.addUltPoint(a.id, 'orb');
              self.emit({ type: 'ultOrb', actorId: a.id, orbId: orb.id, x: orb.x, z: orb.z });
              break;
            }
          }
        }
      }
    }
    return self.snapshot();
  };

  self.simulate = (seconds, o = {}) => {
    const dt = o.dt ?? (1 / 60);
    let t = 0;
    const stopOnMatchEnd = o.stopOnMatchEnd ?? true;
    while (t < seconds - 1e-9) {
      self.tick(dt);
      t += dt;
      if (stopOnMatchEnd && match.state.phase === 'matchEnd') break;
    }
    return self.snapshot();
  };

  self.snapshot = () => {
    const st = match.state;
    return {
      phase: st.phase, round: st.round, timer: st.timer, spikeTimer: st.spikeTimer,
      score: { ...st.score }, sides: { ...st.sides }, overtime: st.overtime, endgame: st.endgame,
      alive: { team0: self.aliveOf('team0'), team1: self.aliveOf('team1') },
      spike: { ...st.spike, pos: st.spike.pos ? { ...st.spike.pos } : null },
      defuse: st.defusing ? { ...st.defusing } : null,
      defuseKept: st.defuseKept || 0,
      teamDefuser: { ...self.teamDefuser }, spikeRetriever: self.spikeRetriever,
      players: [...self.actors.values()].map(a => a.snapshot()),
      roundHistory: self.roundHistory.map(r => ({ ...r })),
      stats: { ...self.stats },
      effects: self.worldEffects.map(e => ({ ...e })),
      orbs: self.orbs.map(o => ({ ...o })),
      winner: st.winner, lastRound: st.lastRound,
      clock: +self.clock.toFixed(3),
    };
  };

  self.restart = () => {
    self.clock = 0;
    self.roundHistory = []; self.events = [];
    self.roundStartClock = 0;
    self.plans = {}; self.postSpots = {}; self.retakeSpots = {}; self.teamDefuser = {}; self.spikeRetriever = null;
    self.stats = { rounds: 0, shots: 0, hits: 0, kills: 0, plants: 0, defuses: 0, stuck: 0, noises: 0, headshots: 0 };
    intelLast.clear();
    self.worldEffects = []; self.skillSeq = 1;
    self.skillAiAt = new Map();
    for (const a of self.actors.values()) {
      a.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, deaths: 0, damage: 0, plants: 0, defuses: 0 };
      a.roundStats = { kills: 0, deaths: 0, damage: 0, plants: 0, defuses: 0 };
      a.deathAt = null;
      a.alive = true;
      if (a.skillState) {
        a.skillState.ultPoints = 0; a.skillState.castCount = 0; a.skillState.lastCast = null;
        resetRoundSkillState(a.skillState);
      }
    }
    economy.startMatch();
    match.start();
    return self.snapshot();
  };

  if (opts.autoStart !== false) self.restart();
  return self;
}