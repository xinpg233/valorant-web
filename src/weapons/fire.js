// 武器射击系统（Node / 浏览器共用）——按官方 9.10 / 11.08 / 12.09 后规则重写
// 散布：官方加法表（首发 / 最大散布 + 移动不精准加度数，27.5% 死区）+ 腾空追加 + 落地 7°/0.225s；
// 连射：逐发从首发扩散到最大散布（Ares 反向：连射越来越准），停火按枪械恢复时间回落；
// 后坐力：相机视角真实上抬与水平摆动（受保护弹数内不横摆，之后按 0.6s/10% 概率换向）；
// 形态：半自动 / 全自动 / 开镜（步枪 1.25x 等，幻影换弹/移速、Vandal 8.775 发/s）/ 标配右键霰弹 3 弹丸齐射（一次消耗 3 发）/
//       蜂刺开镜 4 连发 / 獠犬开镜 3 连发 / 霰弹多弹丸 / 重机枪射速爬升 / 切枪装备与换弹计时。
import { SPREAD, MOVEMENT } from '../data/rules.js?v=277ed842';
import { FEEL, feelRecoil } from './feel.js?v=36091ada';

const WALK_RATIO = MOVEMENT.walkMul; // 0.56
const CROUCH_RATIO = MOVEMENT.crouchMul; // 0.36
const DEG = Math.PI / 180;

/** 该武器右键是否有效（开镜或三连发/气爆等） */
export function hasAltFire(weapon) {
  if (!weapon || weapon.category === 'melee') return false;
  return !!(weapon.adsZoom || weapon.altBurst || weapon.altType || weapon.altPellets);
}

/** 右键是否进入开镜（改变视野/移速） */
export function isAdsWeapon(weapon) {
  return !!(weapon && weapon.adsZoom && weapon.adsZoom > 1);
}

/** 有效开火形态：{ mode: auto | semi | burst | melee, burst, alt } */
export function effectiveFireMode(weapon, ads = false) {
  if (!weapon || weapon.fireMode === 'melee') return { mode: 'melee', burst: 1, alt: false };
  const alt = !!ads && hasAltFire(weapon);
  if (alt) {
    if (weapon.altBurst) return { mode: 'burst', burst: weapon.altBurst, alt: true };
    if (weapon.adsBurst) return { mode: 'burst', burst: weapon.adsBurst, alt: true };
  }
  return { mode: weapon.fireMode, burst: 1, alt };
}

function activeAim(weapon, alt) {
  if (alt && weapon.altAim) return weapon.altAim;
  return weapon.aim || { first: [weapon.firstShotHip || 0, weapon.firstShotHip || 0], max: [weapon.firstShotHip || 0, weapon.firstShotHip || 0], move: [1, 2, 4, 8] };
}

/** 移动不精准（度，加法）——速度在 27.5% 以下不计；蹲走/静步/奔跑/腾空四档 */
export function movementPenalty(weapon, ctx = {}, rules = SPREAD) {
  const alt = !!ctx.ads && hasAltFire(weapon) && !!(weapon.adsZoom || weapon.altBurst || weapon.altPellets);
  const aim = activeAim(weapon, alt);
  const mv = aim.move || [0.5, 1, 2, 4];
  // S16.64：真人玩家走舒适层，移动/腾空散布按 FEEL 系数打折；AI 与官方测试路径保持原值
  const cm = ctx.comfort ? FEEL.movement : 1;
  if (ctx.grounded === false) return (mv[3] || 0) * (ctx.comfort ? FEEL.air : 1);
  const speedRatio = Math.max(0, ctx.speedRatio != null ? ctx.speedRatio : 0);
  const dz = rules.moveDeadzone;
  if (speedRatio <= dz) return 0;
  if (ctx.crouched) {
    const denom = Math.max(0.01, CROUCH_RATIO - dz);
    return (mv[0] || 0) * Math.min(1, (speedRatio - dz) / denom) * cm;
  }
  if (speedRatio <= WALK_RATIO) {
    return (mv[1] || 0) * Math.min(1, (speedRatio - dz) / (WALK_RATIO - dz)) * cm;
  }
  const t = Math.min(1, (speedRatio - WALK_RATIO) / (1 - WALK_RATIO));
  return ((mv[1] || 0) + ((mv[2] || 0) - (mv[1] || 0)) * t) * cm;
}

/**
 * 当前首发散布（度），含官方加法移动不精准与落地惩罚；不含连射累积。
 * ctx = { speedRatio, grounded, crouched, ads, landTimer }
 */
export function computeSpread(weapon, ctx = {}, rules = SPREAD) {
  if (!weapon || weapon.category === 'melee') return 0;
  const alt = !!ctx.ads && hasAltFire(weapon) && !!(weapon.adsZoom || weapon.altBurst || weapon.altPellets);
  const aim = activeAim(weapon, alt);
  const crouched = !!ctx.crouched && ctx.grounded !== false;
  let first = aim.first ? (crouched ? aim.first[1] : aim.first[0]) : (weapon.firstShotHip || 0);
  let out = first + movementPenalty(weapon, { ...ctx, ads: alt }, rules);
  if (ctx.landTimer > 0 || ctx.landed) out += (rules.landingPenaltyDeg || 7) * (ctx.comfort ? FEEL.landing : 1);
  return Math.max(0, out);
}

/** 当前形态下的最大/最终散布（用于连射累积；Ares 的 max 低于 first，表示连射变准） */
function finalSpread(weapon, ctx = {}) {
  const alt = !!ctx.ads && hasAltFire(weapon) && !!(weapon.adsZoom || weapon.altBurst || weapon.altPellets);
  const aim = activeAim(weapon, alt);
  const crouched = !!ctx.crouched && ctx.grounded !== false;
  return aim.max ? (crouched ? aim.max[1] : aim.max[0]) : aim.first[0];
}

/** 每把武器满足「连射到最大散布」需要的弹数（官方未公开逐枪曲线，按类别 + 11.08 保护弹数校准） */
function sprayShotCount(weapon, rules = SPREAD) {
  if (!weapon || weapon.category === 'melee') return 1;
  if (weapon.id === 'ares') return 10;
  if (weapon.id === 'odin') return 22;
  if (weapon.id === 'stinger') return 6; // 11.08：蜂刺 6 发达到最大扩散
  if (rules.sprayShots && rules.sprayShots[weapon.category]) return rules.sprayShots[weapon.category];
  return 10;
}

/** 后坐力类别参数 */
export function recoilScale(weapon) {
  if (!weapon) return 1;
  const r = (SPREAD.recoil && SPREAD.recoil[weapon.category]) || SPREAD.recoil.rifle;
  return r.pitch;
}

export class WeaponSystem {
  /**
   * @param {object} weapon  weapons.js 中的武器对象
   * @param {object} opts    { reserve=Infinity, rng=Math.random, rules=SPREAD }
   */
  constructor(weapon, opts = {}) {
    this.weapon = weapon;
    this.rules = opts.rules || SPREAD;
    this.rng = opts.rng || Math.random;
    this.maxReserve = opts.reserve ?? Infinity;
    this.held = false;
    this.ads = false;       // 右键是否按住（开镜 / 标配三连发）
    this.zoomAlt = false;
    this.comfort = !!opts.comfort; // S16.64：真人玩家自研舒适枪感层
    this.reset();
  }

  reset() {
    const w = this.weapon;
    this.ammo = w.mag || 0;
    this.reserve = this.maxReserve;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadTotal = 0;
    this.equipTimer = 0;
    this.bloomProgress = 0;     // 0..1 连射扩散进度（Ares 反向）
    this.bloom = 0;             // 兼容字段：当前连射额外散布（度，可为负）
    this.lastShotAt = -99;
    this.sinceShot = 99;
    this.shotsInSpray = 0;
    this.sprayTime = 0;
    this.burstLeft = 0;
    this.burstDelay = 0;
    this.burstCycle = 0;
    this.recoilOffset = { pitch: 0, yaw: 0 };
    this.recoilPeak = 0;
    this.recoilSign = 1;
    this.lastYawSwitchT = 0;
    this.totalShots = 0;
    this.emptyClicked = false;
    this.lastSpreadDeg = 0;
    this._lastAlt = false;
    this.meleeCombo = 0;
  }

  /** 切枪拿在手里 → 进入装备时间（官方 equip 秒） */
  startEquip() {
    this.reloading = false; this.reloadTimer = 0; this.burstLeft = 0;
    this.equipTimer = this.weapon.equip || 0;
    this.held = false;
    this.resetSpray();
  }

  startReload() {
    const w = this.weapon;
    if (!w || w.category === 'melee' || w.mag <= 0) return false;
    if (this.reloading || this.ammo >= w.mag || this.reserve <= 0) return false;
    this.reloading = true;
    this.reloadTimer = w.reload;
    this.reloadTotal = w.reload;
    this.burstLeft = 0;
    this.resetSpray();
    return true;
  }

  cancelReload() {
    if (!this.reloading) return;
    this.reloading = false; this.reloadTimer = 0; this.reloadTotal = 0;
  }

  resetSpray() {
    this.bloomProgress = 0;
    this.bloom = 0;
    this.shotsInSpray = 0;
    this.sprayTime = 0;
    this.lastYawSwitchT = 0;
  }

  /** 有效射速（发/秒） */
  currentRpm() {
    const w = this.weapon;
    if (!w) return 1;
    if (this.ads && w.id === 'classic') return w.altRpm || w.rpm; // 右键霰弹齐射 2.22 发/秒
    if (this.ads && w.adsRpm) return w.adsRpm;
    if (w.category === 'machinegun') {
      if (w.id === 'ares') {
        const lo = w.rpm * 0.77; // 10 发/s 预热 → 13 发/s
        if (this.sprayTime < 0.12) return lo;
        const t = Math.min(1, (this.sprayTime - 0.12) / 1.08);
        return lo + (w.rpm - lo) * t;
      }
      if (w.id === 'odin') {
        const lo = w.rpm; // 12 预热 → 15.6
        const t = Math.min(1, this.sprayTime / 1.0);
        return lo + ((w.adsRpm || 15.6) - lo) * t;
      }
    }
    return w.rpm;
  }

  _ctxAlt(ctx) {
    if (ctx && ctx.ads !== undefined) return !!ctx.ads && hasAltFire(this.weapon);
    return !!this.ads && hasAltFire(this.weapon);
  }

  _room(ctx) {
    const alt = this._ctxAlt(ctx);
    const aim = activeAim(this.weapon, alt);
    const crouched = !!ctx.crouched && ctx.grounded !== false;
    const first = aim.first ? (crouched ? aim.first[1] : aim.first[0]) : (this.weapon.firstShotHip || 0);
    const max = aim.max ? (crouched ? aim.max[1] : aim.max[0]) : first;
    return { room: max - first, first, max };
  }

  /** 当前总散布（度），供准星 / HUD / 枪模使用 */
  getSpreadDeg(ctx = {}) {
    const w = this.weapon;
    if (!w || w.category === 'melee') return 0;
    const c = { ...ctx, ads: ctx.ads !== undefined ? ctx.ads : this.ads };
    const base = computeSpread(w, c, this.rules);
    const { room } = this._room(c);
    return Math.max(0, base + room * this.bloomProgress);
  }

  adsZoom() {
    const w = this.weapon;
    if (!w || !w.adsZoom) return 1;
    return (this.zoomAlt && w.adsZoomAlt) ? w.adsZoomAlt : w.adsZoom;
  }
  toggleAdsZoom() { if (this.weapon && this.weapon.adsZoomAlt) this.zoomAlt = !this.zoomAlt; }

  pressTrigger(ctx = {}) {
    if (ctx.ads !== undefined && hasAltFire(this.weapon)) this.ads = !!ctx.ads;
    this.held = true;
    this.emptyClicked = false;
    const now = ctx.time ?? 0;
    return this._tryFire(now, ctx, { fromPress: true });
  }

  releaseTrigger() {
    this.held = false;
    this.emptyClicked = false;
  }

  update(dt, ctx = {}) {
    const events = [];
    const w = this.weapon;
    const now = ctx.time ?? 0;
    if (ctx.ads !== undefined && hasAltFire(w)) this.ads = !!ctx.ads;

    if (this.equipTimer > 0) {
      this.equipTimer = Math.max(0, this.equipTimer - dt);
      if (this.equipTimer === 0) events.push({ type: 'equipDone' });
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.sinceShot += dt;
    this.lastShotAt = now;

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const need = w.mag - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take;
        if (this.reserve !== Infinity) this.reserve -= take;
        this.reloading = false; this.reloadTimer = 0; this.reloadTotal = 0;
        events.push({ type: 'reloadDone', ammo: this.ammo });
      }
    } else {
      // 形态切换（腰射 ↔ 开镜 / 标配右键）立即重置连射累积
      const altNow = this._ctxAlt(ctx);
      if (altNow !== this._lastAlt) {
        this._lastAlt = altNow;
        this.resetSpray();
      }
      // 连射扩散回落：停火 sprayDecayDelay 后按恢复时间回落
      if (!this.held && this.burstLeft <= 0 && this.sinceShot > (this.rules.sprayDecayDelay || 0.08) && this.bloomProgress > 0) {
        const rec = this.rules.gunRecoveryTime || 0.4;
        this.bloomProgress = Math.max(0, this.bloomProgress - dt / rec);
        this.bloom = (this._roomDeg || 0) * this.bloomProgress;
      }
      if (this.sinceShot > 0.35) { this.sprayTime = 0; this.shotsInSpray = 0; }
      // 连发（burst）：一次按下打出 N 发
      if (this.burstLeft > 0) {
        this.burstDelay -= dt;
        if (this.burstDelay <= 0 && this.cooldown <= 0) {
          const r = this._fireOne(now, ctx, { burstShot: true });
          if (r) events.push(r);
          this.burstLeft--;
          if (this.burstLeft > 0) {
            this.burstDelay = this._burstInterval();
          } else {
            this.cooldown = Math.max(this.cooldown, this.burstCycle || 0);
          }
        }
      } else if (this.held && this.equipTimer <= 0) {
        const fm = effectiveFireMode(w, this.ads);
        if (fm.mode === 'auto' && this.cooldown <= 0) {
          const r = this._tryFire(now, ctx, { fromPress: false });
          if (r) events.push(r);
          else if (r === null && this.ammo <= 0 && !this.emptyClicked) {
            this.emptyClicked = true;
            events.push({ type: 'empty' });
          }
        } else if (fm.mode === 'burst' && this.cooldown <= 0 && ctx.altAuto !== false && ctx.altHeld) {
          // 右键按住连发（标准）。bot 侧仅在右键时传 altHeld；单独调用时由 pressTrigger 触发
          const r = this._tryFire(now, ctx, { fromPress: false });
          if (r) events.push(r);
        }
      }
      // 相机后坐力回正（S16.64：真人舒适层停火 0.07s 后以更快速度回正）
      if (this.sinceShot > (this.comfort ? FEEL.recoverDelay : 0.12)) {
        const k = Math.exp(-(this.comfort ? FEEL.recoverRate : (this.rules.recoilRecoverRate || 8)) * dt);
        this.recoilOffset.pitch *= k;
        this.recoilOffset.yaw *= k;
        if (Math.abs(this.recoilOffset.pitch) < 1e-4) this.recoilOffset.pitch = 0;
        if (Math.abs(this.recoilOffset.yaw) < 1e-4) this.recoilOffset.yaw = 0;
      }
    }
    return events;
  }

  _burstInterval() {
    const w = this.weapon;
    if (w.altBurst) return 1 / Math.max(1, (w.altRpm || w.rpm));
    if (w.adsBurst && w.adsRpm) return 1 / w.adsRpm;
    return 1 / Math.max(1, w.rpm);
  }

  _tryFire(now, ctx, { fromPress }) {
    const w = this.weapon;
    if (this.equipTimer > 0 || this.reloading) return null;
    if (w.category === 'melee') {
      if (this.cooldown > 0) return null;
      const heavy = !!this.ads || !!ctx.alt || !!ctx.ads;
      // S16.85 官方近战节奏：轻击 0.5s 一次（官方 Attack1→4 四段连击），重击 1.2s 一次（官方 AttackAlt）
      this.cooldown = heavy ? 1.2 : 1 / Math.max(0.5, w.rpm || 2);
      this.totalShots++;
      this.sprayTime = 0;
      const combo = heavy ? 0 : (this.meleeCombo++ % 4);
      if (heavy) this.meleeCombo = 0;
      return { type: 'shot', weaponId: w.id, melee: true, heavy, combo, damage: heavy ? w.damage.heavy : w.damage.light, pellets: [], spreadDeg: 0, recoilPitch: 0, recoilYaw: 0, time: now };
    }
    const fm = effectiveFireMode(w, this._ctxAlt(ctx));
    if (fm.mode === 'burst') {
      if (this.cooldown > 0 || this.burstLeft > 0) return null;
      if (this.ammo <= 0) return null;
      const shot = this._fireOne(now, ctx, { burstShot: true });
      if (!shot) return null;
      this.burstLeft = fm.burst - 1;
      this.burstDelay = this._burstInterval();
      this.burstCycle = w.adsRpm ? 1 / w.adsRpm : 1 / w.rpm;
      return shot;
    }
    return this._fireOne(now, ctx, { fromPress });
  }

  _fireOne(now, ctx, opts = {}) {
    const w = this.weapon;
    if (this.cooldown > 0 || this.equipTimer > 0 || this.reloading) return null;
    if (this.ammo <= 0) return null;
    const altMode = this._ctxAlt(ctx);
    const fm = effectiveFireMode(w, altMode);
    if (fm.mode === 'semi' && !this.held) return null;

    const spreadCtx = { ...ctx, ads: altMode };
    // 当前这一发使用「首发 + 连射累积」；首发弹的 bloomProgress=0
    const base = computeSpread(w, { ...spreadCtx, comfort: this.comfort }, this.rules);
    const { room } = this._room(spreadCtx);
    const extra = room * this.bloomProgress * (this.comfort ? FEEL.bloom : 1);
    const totalSpread = Math.max(0, base + extra);

    // 枪口散布采样：在圆内均匀分布（误差中心偏置在 11.08 移动射击改为近乎均匀）
    // 标配右键：霰弹式 3 弹丸同时发射（每个弹丸独立散布、分别命中结算），一次扣 3 发弹药
    const altPellets = (altMode && w.altPellets) ? w.altPellets : 0;
    const ammoCost = altPellets ? Math.min(w.altAmmo || altPellets, this.ammo) : 1;
    const count = altPellets ? ammoCost : (w.pellets || 1);
    const pellets = [];
    for (let i = 0; i < count; i++) {
      if (totalSpread > 0.0001) {
        const a = this.rng() * Math.PI * 2;
        const r = Math.sqrt(this.rng()) * totalSpread;
        pellets.push({ dYaw: Math.cos(a) * r, dPitch: Math.sin(a) * r });
      } else {
        pellets.push({ dYaw: 0, dPitch: 0 });
      }
    }

    // 后坐力：真人舒适层（S16.64）按类别自研参数；AI 继续用官方规则表
    const comfort = this.comfort;
    const cat = comfort ? feelRecoil(w.category) : ((this.rules.recoil && this.rules.recoil[w.category]) || this.rules.recoil.rifle);
    const adsMul = altMode ? (cat.adsMul || 0.86) : 1;
    const crouchStationary = !!ctx.crouched && (ctx.speedRatio || 0) <= this.rules.moveDeadzone;
    const yawMul = crouchStationary ? (cat.crouchYawMul || 1.0) : 1;
    const speedRatio = ctx.speedRatio || 0;
    let runMul = 1;
    if (speedRatio > WALK_RATIO) runMul = comfort ? (w.category === 'sniper' ? 1.25 : 1.32) : ((w.category === 'rifle' || w.category === 'smg') ? (this.rules.runRecoilMul || 1.8) : 1.5);
    const shotIdx = this.shotsInSpray; // 0-based
    const pattern = comfort ? FEEL.pitchPattern : [0.72, 0.86, 0.96, 1.02, 1.06, 1.0, 1.04, 0.98, 1.03, 0.99, 1.02, 1.0];
    const pat = pattern[Math.min(shotIdx, pattern.length - 1)];
    const jitter = comfort ? (0.95 + 0.10 * this.rng()) : (0.9 + 0.2 * this.rng());
    let pitch = cat.pitch * pat * jitter * adsMul * runMul;
    if (crouchStationary && !comfort) pitch *= 0.96;
    if (comfort && crouchStationary) pitch *= 0.92;
    if (w.category === 'sniper' && !comfort) pitch = cat.pitch * (altMode ? 1 : 1.1);

    const protectedN = comfort ? FEEL.protectedBullets
      : ((this.rules.protectedBullets && this.rules.protectedBullets[w.id]) || (w.category === 'rifle' ? 6 : (w.category === 'smg' ? 5 : 0)));
    let yaw = 0;
    if (comfort) {
      // 自研平滑横摆：受保护弹数后按正弦缓慢左右摆，幅度随连射加宽但封顶，不随机抽搐
      if (shotIdx >= protectedN && w.fireMode === 'auto') {
        const n = shotIdx - protectedN + 1;
        const ramp = 0.55 + 0.45 * Math.min(1, n / 8);
        yaw = Math.sin(n * 0.62) * cat.yaw * ramp * adsMul * yawMul;
      }
    } else if (shotIdx >= protectedN && w.fireMode === 'auto') {
      const switchSec = (this.rules.yawSwitchSec && this.rules.yawSwitchSec[w.id]) || 0.5;
      if (this.sprayTime - this.lastYawSwitchT >= switchSec) {
        if (this.rng() < (this.rules.yawSwitchChance || 0.1) || (shotIdx % 5 === 0)) this.recoilSign = -this.recoilSign;
        this.lastYawSwitchT = this.sprayTime;
      }
      // 左右交替的水平摆动，幅度逐渐增大
      const sway = Math.sin((shotIdx - protectedN + 1) * 0.9) * 0.75 + (shotIdx % 2 === 0 ? 0.25 : -0.25);
      yaw = this.recoilSign * sway * cat.yaw * (0.75 + 0.5 * this.rng()) * adsMul * yawMul;
    }
    if (comfort) {
      // 垂直后坐有上限：长按不会把准星顶出屏幕；小幅回弹让平台期更稳
      this.recoilOffset.pitch = Math.min(cat.cap || 99, this.recoilOffset.pitch + pitch);
      this.recoilOffset.yaw = Math.max(-2.6, Math.min(2.6, this.recoilOffset.yaw + yaw));
      if (shotIdx >= protectedN + 7 && w.fireMode === 'auto') this.recoilOffset.pitch = Math.max(0, this.recoilOffset.pitch - 0.03);
    } else {
      this.recoilOffset.pitch += pitch;
      this.recoilOffset.yaw += yaw;
    }
    this.recoilPeak = Math.max(this.recoilPeak, this.recoilOffset.pitch);

    // 连射扩散累积（本发之后下一发使用更高扩散，直到最大散布）
    const shotsToMax = sprayShotCount(w, this.rules);
    this.bloomProgress = Math.min(1, this.bloomProgress + 1 / Math.max(1, shotsToMax));
    this._roomDeg = room;
    this.bloom = room * this.bloomProgress * (comfort ? FEEL.bloom : 1);

    const rpmNow = this.currentRpm();
    this.ammo -= ammoCost;
    this.totalShots += 1;
    this.shotsInSpray += 1;
    this.sprayTime += 1 / Math.max(1, rpmNow);
    this.sinceShot = 0;
    // 连发形态内部由 burstLeft 调度，cooldown 仅作为单发间隔；普通形态直接使用射速
    if (this.burstLeft <= 0) this.cooldown = 1 / Math.max(0.1, rpmNow);
    else this.cooldown = 0;
    this.lastSpreadDeg = totalSpread;
    this._lastAlt = altMode;

    return {
      type: 'shot', weaponId: w.id, fireMode: fm.mode, pellets, count,
      spreadDeg: totalSpread, baseSpreadDeg: base, bloomDeg: extra,
      recoilPitch: pitch, recoilYaw: yaw, ammo: this.ammo, rpm: rpmNow,
      time: now, ads: altMode, alt: altMode, silencer: !!w.silenced,
    };
  }
}
