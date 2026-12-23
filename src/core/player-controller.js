// 第一人称控制器：WASD 移动 + 鼠标视角 + 静步 / 蹲 / 跳 + AABB 碰撞滑墙 + 重力
// S6 完整化：键位改绑（存档）、受击减速（tagging 27.5%）、脚步声事件（跑步有声 / 静步蹲走无声 / 落地声）、
// 蹲下精准标记、FOV 103（取自 rules/settings）。
import * as THREE from 'three';
import { MOVEMENT, SPREAD } from '../data/rules.js?v=277ed842';
import { moveHorizontal, moveVertical, isGrounded, snapDown, raycastWorld } from './collision.js?v=71e04303';

const DEFAULT_KEYS = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'ControlLeft', walk: 'ShiftLeft' };
const DEG2RAD = Math.PI / 180;

/** 官方口径：设置里的 FOV 103 是 16:9 下的水平视野；three.js 的 camera.fov 是垂直视野，需按宽高比换算 */
export function hfovToVfov(hfovDeg, aspect) {
  const a = aspect > 0.1 ? aspect : 16 / 9;
  return 2 * Math.atan(Math.tan((hfovDeg * DEG2RAD) / 2) / a) / DEG2RAD;
}
export function vfovToHfov(vfovDeg, aspect) {
  const a = aspect > 0.1 ? aspect : 16 / 9;
  return 2 * Math.atan(Math.tan((vfovDeg * DEG2RAD) / 2) * a) / DEG2RAD;
}

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

/**
 * 指针锁定输入（S15 修复鼠标跳变）：
 * 锁定鼠标时请求原始输入（unadjustedMovement: true）—— 绕开系统「提高指针精确度」的鼠标加速，
 * 拿到的 movementX/Y 是未加速的原始计数；浏览器不支持/拒绝时自动退回不带参数的普通锁定。
 */
export function requestPointerLockRaw(dom) {
  if (!dom || !dom.requestPointerLock) return;
  const plain = () => { try { const p = dom.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {} };
  try {
    const p = dom.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => plain());
  } catch (_) { plain(); }
}

/**
 * 鼠标视角输入滤波：针对指针锁定下 movementX/Y 的「视角跳变」三个已知来源
 *  1) 重新锁定 / 切回标签页后的恢复窗口（默认 120ms）：浏览器会补发一个巨大的位移，整段丢弃；
 *  2) 长时间无事件（>250ms，例如切窗、卡顿）后的第一个 delta：整段丢弃；
 *  3) 高回报率鼠标在 Chromium/Windows 上的偶发尖峰（1 → 数百）：只丢弃「远大于近期平均且本身够大」的 delta；
 *     正常甩枪是连续多个大 delta，近期平均会被带上去，不会被误杀。
 * 另加绝对上限（屏幕长边 2 倍）截断，防止极端异常值。
 * 纯逻辑无 DOM 依赖，便于 node 单测。
 */
export class LookFilter {
  constructor({ recoverMs = 120, stallMs = 250, spikeFloor = 256, spikeRatio = 6, spikeMaxGapMs = 64, maxDelta = 0 } = {}) {
    this.recoverMs = recoverMs; this.stallMs = stallMs;
    this.spikeFloor = spikeFloor; this.spikeRatio = spikeRatio; this.spikeMaxGapMs = spikeMaxGapMs;
    this.maxDelta = maxDelta > 0 ? maxDelta : (typeof screen !== 'undefined' && screen ? Math.max(screen.width, screen.height) * 2 : 3840);
    this.lastT = 0; this.avg = 0; this.recoverUntil = 0;
    this.stats = { recovered: 0, stalled: 0, spiked: 0, clamped: 0, passed: 0 };
  }
  /** 重新锁定/切窗回来时调用：进入恢复窗口并清空速度平均 */
  reset(t = nowMs()) { this.recoverUntil = t + this.recoverMs; this.lastT = 0; this.avg = 0; }
  /** 返回 [dx, dy] 或 null（表示这一条事件丢弃） */
  push(dx, dy, t = nowMs()) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    if (t < this.recoverUntil) { this.stats.recovered++; return null; }
    const gap = t - this.lastT;
    this.lastT = t;
    if (gap > this.stallMs) { this.stats.stalled++; return null; }   // 包含首个事件（lastT=0）
    const mag = Math.hypot(dx, dy);
    if (gap <= this.spikeMaxGapMs && mag >= this.spikeFloor && mag > this.spikeRatio * Math.max(this.avg, 16)) {
      this.stats.spiked++; return null;
    }
    this.avg += (mag - this.avg) * 0.25;
    if (mag > this.maxDelta) {
      const k = this.maxDelta / mag; this.stats.clamped++;
      return [dx * k, dy * k];
    }
    this.stats.passed++;
    return [dx, dy];
  }
}

export class PlayerController {
  constructor(camera, dom, world, { sensitivity = 0.35, fov = MOVEMENT.fixedFovH, keys = null, onFootstep = null, onLand = null, surfaceAt = null } = {}) {
    this.camera = camera;
    this.dom = dom;
    this.world = world;
    this.sensitivity = sensitivity;
    this.keys = { ...DEFAULT_KEYS, ...(keys || {}) };
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.r = MOVEMENT.playerRadius;
    this.height = MOVEMENT.playerHeight;
    this.eye = MOVEMENT.eyeHeight;
    this.stance = 'stand';
    this.grounded = true;
    this.walking = false;
    this.speedMul = 1;       // 外部状态倍率（加速/减速/霓虹）
    this.mouseSensMul = 1;
    this.enabled = false;
    this.slowTimer = 0;      // 受击减速剩余时间（秒）
    this.landPenaltyTimer = 0; // 落地后 0.225s 内追加 7° 散布（官方 11.08）
    this.onFootstep = onFootstep;
    this.onLand = onLand;
    this.surfaceAt = surfaceAt || (() => 'concrete');
    this._stepAcc = 0;       // 跑步脚步累计位移
    this._footstepCount = 0;
    this._testKeys = null;
    // S16.8 触屏输入：虚拟摇杆模拟量（f 前 / s 右，范围 -1..1）+ 触屏按键开关（由 ui/touch-controls.js 写入）
    this.touch = { f: 0, s: 0, walk: false, crouch: false, jump: false };
    this.invertY = false; this.adsHeld = false; this.adsSensMul = 1; this.ySensMul = 1;
    this.touchLookDegPerPx = 0.30;   // 触屏拖动 1px 转多少度（灵敏度 0.35 基准，随设置灵敏度等比缩放）
    this._crouchLerp = 0;
    this._hasDOM = typeof document !== 'undefined';
    this._lookFilter = new LookFilter();
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onLockChange = this._onLockChange.bind(this);
    this._onFocusReset = () => { this._lookFilter.reset(); };
    if (this._hasDOM) {
      document.addEventListener('mousemove', this._onMouseMove);
      document.addEventListener('keydown', this._onKeyDown);
      document.addEventListener('keyup', this._onKeyUp);
      document.addEventListener('pointerlockchange', this._onLockChange);
      document.addEventListener('pointerlockerror', this._onFocusReset);
      document.addEventListener('visibilitychange', this._onFocusReset);
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('focus', this._onFocusReset);
    }
    this.pressed = new Set();
    camera.rotation.order = 'YXZ';
    this.hfov = fov;                      // 水平视野（官方固定 103°）
    this.applyFov();
  }

  /** 按当前宽高比把水平 FOV 换算为 three.js 垂直 FOV（16:9 → 70.53°）；窗口缩放后调用 */
  applyFov(aspect = this.camera.aspect) {
    const v = hfovToVfov(this.hfov, aspect);
    if (Math.abs(this.camera.fov - v) > 1e-4) { this.camera.fov = v; this.camera.updateProjectionMatrix(); }
    return v;
  }

  setKeybinds(keys) { this.keys = { ...this.keys, ...keys }; }
  setPosition(x, y, z, yaw = 0, pitch = 0) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = pitch;
    this.stance = 'stand'; this.grounded = true; this.slowTimer = 0; this.landPenaltyTimer = 0; this._stepAcc = 0; this._crouchLerp = 0;
    this.walking = false;
    this._syncCamera();
  }

  lock() { requestPointerLockRaw(this.dom); }
  unlock() { if (this._hasDOM && document.pointerLockElement === this.dom) document.exitPointerLock(); }
  get locked() { return this._hasDOM && document.pointerLockElement === this.dom; }
  _onLockChange() {
    this.enabled = this.locked;
    this._lookFilter.reset();     // 重新锁定/解锁都进恢复窗口：重新锁定后的第一个 delta 不可信，丢弃
    if (!this.enabled) this.pressed.clear();
  }

  _onMouseMove(e) {
    if (!this.enabled || !this._hasDOM || document.pointerLockElement !== this.dom) return;
    const d = this._lookFilter.push(e.movementX, e.movementY);
    if (!d) return;
    this.applyLookDelta(d[0], d[1]);
  }
  /** 官方转动量：0.07° / 鼠标计数 × 灵敏度（线性无加速；DOR / ValTrainer / AimFinder 社区标准） */
  applyLookDelta(dx, dy) {
    const s = this.sensitivity * this.mouseSensMul * (this.adsHeld ? (this.adsSensMul ?? 1) : 1) * MOVEMENT.yawDegPerCount * DEG2RAD;
    this.yaw -= dx * s;
    this.pitch -= (this.invertY ? -dy : dy) * s;
    this._clampPitch();
  }
  _clampPitch() { const lim = Math.PI / 2 - 0.02; this.pitch = Math.max(-lim, Math.min(lim, this.pitch)); }
  _onKeyDown(e) { if (this.enabled && !e.repeat) this.pressed.add(e.code); }
  _onKeyUp(e) { this.pressed.delete(e.code); }

  /** 测试用：对象形式 {forward,walk,...} 或原始键码数组 ['KeyW','ShiftLeft']（走真实键位映射） */
  setTestKeys(k) { this._testKeys = k; if (k === null || k === undefined) this.pressed.clear(); }
  has(code) {
    if (Array.isArray(this._testKeys)) return this._testKeys.includes(code);
    if (this._testKeys) return !!this._testKeys[code];
    return this.pressed.has(code);
  }

  // ── S16.8 触屏输入 ──
  /** 虚拟摇杆：f 前(+)/后(-)，s 右(+)/左(-)，均为 -1..1 模拟量 */
  setTouchAxis(f = 0, s = 0) {
    this.touch.f = Math.max(-1, Math.min(1, Number(f) || 0));
    this.touch.s = Math.max(-1, Math.min(1, Number(s) || 0));
  }
  /** 触屏按键：walk 静步 / crouch 蹲 / jump 跳 */
  setTouchBtn(name, on) { if (name === 'walk' || name === 'crouch' || name === 'jump') this.touch[name] = !!on; }
  resetTouch() { this.touch.f = 0; this.touch.s = 0; this.touch.walk = false; this.touch.crouch = false; this.touch.jump = false; }
  /** 触屏拖动视角（像素增量）：灵敏度设置等比缩放（与鼠标一致共用 sensitivity） */
  applyTouchLook(dx, dy, { ads = false } = {}) {
    const adsMul = ads ? (this.adsSensMul ?? 1) : 1;
    const k = this.touchLookDegPerPx * (this.sensitivity / 0.35) * adsMul * DEG2RAD;
    this.yaw -= dx * k;
    this.pitch -= dy * k * (this.ySensMul ?? 1);
    this._clampPitch();
    this._syncCamera();
  }

  /** 受击减速（tagging）：命中瞬间触发，移速降至 27.5%，持续 hitSlowTime 秒（可被新命中刷新） */
  applyHitSlow(seconds = MOVEMENT.hitSlowTime) { this.slowTimer = Math.max(this.slowTimer, seconds); }
  get tagged() { return this.slowTimer > 0; }
  get isCrouched() { return this.stance === 'crouch'; }
  /** 蹲下精准加成（0.15 = 散布 ×0.85；S7 射击系统读取） */
  get precisionBonus() { return this.stance === 'crouch' ? SPREAD.crouchBonus : 0; }
  get footstepCount() { return this._footstepCount; }

  // 当前输入合成
  _input() {
    const k = this.keys, t = this._testKeys;
    const raw = Array.isArray(t);
    const f = raw ? (this.has(k.forward) ? 1 : 0) - (this.has(k.back) ? 1 : 0) : t ? (t.forward ? 1 : 0) - (t.back ? 1 : 0) : (this.has(k.forward) ? 1 : 0) - (this.has(k.back) ? 1 : 0);
    const s = raw ? (this.has(k.right) ? 1 : 0) - (this.has(k.left) ? 1 : 0) : t ? (t.right ? 1 : 0) - (t.left ? 1 : 0) : (this.has(k.right) ? 1 : 0) - (this.has(k.left) ? 1 : 0);
    const walk = t && !raw ? !!t.walk : this.has(k.walk);
    const crouch = t && !raw ? !!t.crouch : this.has(k.crouch);
    const jump = t && !raw ? !!t.jump : this.has(k.jump);
    // S16.8 触屏：摇杆模拟量覆盖数字方向（幅度 = 摇杆偏移量），触屏按键与键盘/测试键取或
    const tc = this.touch;
    const tf = Math.abs(tc.f) > 0.01 || Math.abs(tc.s) > 0.01;
    return { f: tf ? tc.f : f, s: tf ? tc.s : s, walk: walk || tc.walk, crouch: crouch || tc.crouch, jump: jump || tc.jump };
  }

  _emitFootstep(kind, extra = {}) {
    const surface = this.surfaceAt(this.pos.x, this.pos.z);
    const ev = { kind, x: this.pos.x, y: this.pos.y, z: this.pos.z, surface, loud: kind === 'step' || kind === 'land' ? true : false, range: MOVEMENT.footstepRange, ...extra };
    if (kind === 'step') this._footstepCount++;
    if (this.onFootstep) this.onFootstep(ev);
    return ev;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    const inp = this._input();
    // 蹲起（站/蹲插值）
    const wantCrouch = inp.crouch && this.grounded;
    this._crouchLerp += ((wantCrouch ? 1 : 0) - this._crouchLerp) * Math.min(1, dt / MOVEMENT.crouchTransition);
    if (Math.abs(this._crouchLerp - (wantCrouch ? 1 : 0)) < 0.01) this._crouchLerp = wantCrouch ? 1 : 0;
    this.stance = wantCrouch ? 'crouch' : 'stand';
    this.height = MOVEMENT.playerHeight + (MOVEMENT.crouchHeight - MOVEMENT.playerHeight) * this._crouchLerp;
    this.eye = MOVEMENT.eyeHeight + (MOVEMENT.crouchEyeHeight - MOVEMENT.eyeHeight) * this._crouchLerp;
    this.walking = inp.walk && !wantCrouch;

    // 受击减速倒计时
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.landPenaltyTimer > 0) this.landPenaltyTimer = Math.max(0, this.landPenaltyTimer - dt);
    const tagMul = this.tagged ? MOVEMENT.hitSlowMul : 1;

    // 期望速度：奔跑 6.75 / 静步 3.78（×0.56）/ 蹲走 2.43（×0.36）；受击减速额外 ×0.275
    const speedBase = MOVEMENT.run * this.speedMul * tagMul * (wantCrouch ? MOVEMENT.crouchMul : (inp.walk ? MOVEMENT.walkMul : 1));
    let wx = 0, wz = 0;
    if (inp.f || inp.s) {
      const len = Math.hypot(inp.f, inp.s) || 1;
      const mag = Math.min(1, len);   // 键盘/测试键 |向量|≥1 → 1；触屏摇杆按偏移幅度给速度（模拟量）
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      // 前向 = (-sin, -cos)，右向 = (cos, -sin)
      const fx = -sin, fz = -cos, rx = cos, rz = -sin;
      wx = (fx * inp.f / len + rx * inp.s / len) * speedBase * mag;
      wz = (fz * inp.f / len + rz * inp.s / len) * speedBase * mag;
    }
    // 松键即停：地面水平速度直接等于期望速度（无滑步）
    if (this.grounded) { this.vel.x = wx; this.vel.z = wz; }
    else {
      const acc = MOVEMENT.airControl * dt;
      this.vel.x += (wx - this.vel.x) * acc; this.vel.z += (wz - this.vel.z) * acc;
    }
    // 跳跃（落地/台阶边缘均允许起跳）
    if (inp.jump && this.grounded) { this.vel.y = MOVEMENT.jumpVel; this.grounded = false; }
    // 重力
    this.vel.y -= MOVEMENT.gravity * dt;
    if (this.vel.y < -40) this.vel.y = -40;

    // 碰撞移动
    const px = this.pos.x, pz = this.pos.z;
    const wasGrounded = this.grounded;
    const fallVy = this.vel.y;
    moveHorizontal(this.world, this.pos, this.vel.x * dt, this.vel.z * dt, this.r, this.height, MOVEMENT.stepHeight);
    const vres = moveVertical(this.world, this.pos, this.vel.y * dt, this.r, this.height);
    if (vres.landed) { this.vel.y = 0; this.grounded = true; }
    else if (wasGrounded && this.vel.y <= 0 && snapDown(this.world, this.pos, this.r, MOVEMENT.stepHeight * 0.8)) {
      // 走下台阶：小落差直接吸附到下一级踏面，不进入腾空
      this.vel.y = 0; this.grounded = true;
    }
    else this.grounded = isGrounded(this.world, this.pos, this.r);
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;
    if (!wasGrounded && this.grounded) {
      this._stepAcc = 0;
      this.landPenaltyTimer = SPREAD.landingPenaltyDur || 0.225;
      if (this.onLand) {
        const v = Math.max(0, -fallVy);
        this.onLand({ speed: v, fallHeight: (v * v) / (2 * MOVEMENT.gravity) });
      }
      if (fallVy < -MOVEMENT.landSoundMinFall) this._emitFootstep('land', { speed: -fallVy });
    }

    // 脚步声：仅跑步（腾空 / 静步 / 蹲走均无声）；按位移累计步幅触发
    if (this.grounded && !inp.walk && !wantCrouch) {
      const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
      if (moved > 1e-4) {
        this._stepAcc += moved;
        if (this._stepAcc >= MOVEMENT.footstepStride) {
          this._stepAcc -= MOVEMENT.footstepStride;
          if (this._stepAcc >= MOVEMENT.footstepStride) this._stepAcc = 0;
          this._emitFootstep('step');
        }
      }
    } else if (inp.walk || wantCrouch) {
      this._stepAcc = 0;
    }

    // 掉出地图兜底
    if (this.pos.y < -25 && this.onFall) this.onFall();

    this._syncCamera();
  }

  _syncCamera() {
    this.camera.position.set(this.pos.x, this.pos.y + this.eye, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  getEye(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
  getForward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)).normalize(); }
  getSpeed() { return Math.hypot(this.vel.x, this.vel.z); }
  isMoving() { return this.getSpeed() > 0.1; }

  aimRay(maxDist = 200, ignoreFloor = false) {
    const o = this.getEye(new THREE.Vector3());
    const d = this.getForward(new THREE.Vector3());
    const hit = raycastWorld(this.world, o, d, maxDist, ignoreFloor);
    return { origin: o, dir: d, hit };
  }

  dispose() {
    if (!this._hasDOM) return;
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('pointerlockchange', this._onLockChange);
    document.removeEventListener('pointerlockerror', this._onFocusReset);
    document.removeEventListener('visibilitychange', this._onFocusReset);
    if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('focus', this._onFocusReset);
  }
}