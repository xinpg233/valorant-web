// S7 战斗结算：hitscan 射线、头 / 身 / 腿 hitbox、距离衰减、护甲先扣、穿墙衰减、训练假人
import { raycastWorld } from './collision.js?v=71e04303';
import { SPREAD } from '../data/rules.js?v=277ed842';

const EPS = 1e-6;

/** 射线 vs 轴对齐包围盒，返回入射距离 t（不相交返回 -1）；同时可带回 exit（出射 t） */
export function raySlab(ox, oy, oz, dx, dy, dz, b, tMax = Infinity) {
  let tmin = 0, tmax = tMax;
  let axis = -1, sign = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  const mn = [b.minX, b.minY, b.minZ], mx = [b.maxX, b.maxY, b.maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < mn[i] || o[i] > mx[i]) return null;
    } else {
      let t1 = (mn[i] - o[i]) / d[i], t2 = (mx[i] - o[i]) / d[i];
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (tmin < 0) return null;
  return { t: tmin, exit: tmax, axis, sign };
}

/** 人形 hitbox（头 / 身 / 腿），pos 为脚底中心，yaw 仅交换宽深（90° 倍数时更贴合） */
export function createHitboxes(pos, yaw = 0, baseY = 0) {
  const x = pos.x, y = (pos.y ?? 0) + baseY, z = pos.z;
  const quarter = Math.round(yaw / (Math.PI / 2));
  const swap = Math.abs(quarter) % 2 === 1;
  const W = swap ? 0.28 : 0.46, D = swap ? 0.46 : 0.28;
  const mk = (zone, cy, h, w, d) => ({ zone, minX: x - w / 2, maxX: x + w / 2, minY: y + cy - h / 2, maxY: y + cy + h / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return [
    mk('head', 1.68, 0.24, 0.24, 0.24),
    mk('body', 1.17, 0.78, W, D),
    mk('legs', 0.39, 0.78, W * 0.86, D * 0.9),
  ];
}

/** 射线 vs 一组目标（每个目标需有 alive 与 hitboxes），返回最近命中 */
export function raycastTargets(origin, dir, targets, maxDist = 250, minT = 0) {
  let best = null;
  for (const tg of targets) {
    if (!tg || tg.alive === false || !tg.hitboxes) continue;
    for (const hb of tg.hitboxes) {
      const r = raySlab(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, hb, maxDist);
      if (!r || r.t <= minT) continue;
      if (!best || r.t < best.t) {
        best = { t: r.t, zone: hb.zone, target: tg, exits: r.exit };
      }
    }
  }
  if (!best) return null;
  best.point = { x: origin.x + dir.x * best.t, y: origin.y + dir.y * best.t, z: origin.z + dir.z * best.t };
  best.distance = best.t;
  return best;
}

/** 伤害表查询：按距离取第一段 max >= distance（最后一段封顶），zone: head | body | legs */
export function computeDamage(weapon, distance, zone = 'body') {
  if (!weapon || !weapon.ranges || weapon.ranges.length === 0) return 0;
  let seg = weapon.ranges[weapon.ranges.length - 1];
  for (const r of weapon.ranges) { if (distance <= r.max + EPS) { seg = r; break; } }
  const key = zone === 'head' ? 'head' : zone === 'legs' || zone === 'leg' ? 'leg' : 'body';
  return seg[key] ?? seg.body ?? 0;
}

/** 护甲先扣：伤害先扣护盾，溢出部分扣血；返回实际伤害与击杀标记 */
export function applyDamage(target, amount) {
  const dmg = Math.max(0, Math.round(amount));
  let remain = dmg;
  let shieldAbsorb = 0;
  if (target.shield > 0) {
    shieldAbsorb = Math.min(target.shield, remain);
    target.shield -= shieldAbsorb;
    remain -= shieldAbsorb;
  }
  target.hp = Math.max(0, target.hp - remain);
  const killed = target.hp <= 0 && target.alive !== false;
  if (killed) target.alive = false;
  return { dealt: dmg, shieldAbsorb, hpDamage: remain, killed };
}

/**
 * 单发弹丸 hitscan：
 * 先测地图墙体；目标在墙前 → 命中目标；墙挡在前面时若武器穿透不为「低」，
 * 计算墙体厚度（<=1.2m 才可穿），继续射到墙后检查目标，伤害按 wallPen 衰减（中 0.5 / 高 1.0）。
 */
export function hitscanShot({ origin, dir, world, targets = [], weapon, maxDist = 200, wallPen = SPREAD.wallPen }) {
  const tWallHit = world ? raycastWorld(world, origin, dir, maxDist) : null;
  const maxTarget = tWallHit ? Math.min(tWallHit.t, maxDist) : maxDist;
  const tHit = raycastTargets(origin, dir, targets, maxTarget + 1e-4);
  if (tHit && (!tWallHit || tHit.t <= tWallHit.t + 1e-3)) {
    const damage = computeDamage(weapon, tHit.t, tHit.zone);
    return { hit: 'target', t: tHit.t, point: tHit.point, target: tHit.target, zone: tHit.zone, distance: tHit.t, damage, wallBang: false, penMul: 1 };
  }
  if (!tWallHit) return { hit: 'none', t: maxDist, point: { x: origin.x + dir.x * maxDist, y: origin.y + dir.y * maxDist, z: origin.z + dir.z * maxDist }, wallBang: false, penMul: 1 };

  const mode = weapon?.penetration || '低';
  const penMul = wallPen[mode] ?? 0;
  const wallPoint = tWallHit.point;
  const c = tWallHit.collider;
  let thickness = 0.3, tExit = tWallHit.t + 0.3;
  if (c && c.minX != null) {
    const ex = raySlab(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, c, maxDist);
    if (ex && ex.exit > ex.t) { tExit = ex.exit; thickness = ex.exit - ex.t; }
  }
  if (penMul > 0 && thickness <= 1.2) {
    const behind = raycastTargets(origin, dir, targets, maxDist, tExit - 1e-3);
    if (behind) {
      const damage = computeDamage(weapon, behind.t, behind.zone) * penMul;
      return { hit: 'target', t: behind.t, point: behind.point, target: behind.target, zone: behind.zone, distance: behind.t, damage, wallBang: true, penMul, wallPoint };
    }
  }
  return { hit: 'wall', t: tWallHit.t, point: wallPoint, normal: tWallHit.normal, wallBang: false, penMul: 0, penetrable: penMul > 0 && thickness <= 1.2, thickness };
}

/** 训练假人：100 血 / 可选护盾，可被击杀并在 respawn 秒后复活 */
export class TargetDummy {
  constructor({ id = 'dummy', name = '训练假人', x = 0, z = 0, y = 0, hp = 100, shield = 0, respawn = 2.5, yaw = 0 } = {}) {
    this.id = id; this.name = name;
    this.pos = { x, y, z };
    this.yaw = yaw;
    this.maxHp = hp; this.maxShield = shield;
    this.hp = hp; this.shield = shield;
    this.alive = true;
    this.respawnTime = respawn;
    this.respawnTimer = 0;
    this.hitFlash = 0;
    this.hitCount = 0;
    this.damageTaken = 0;
    this.lastZone = null;
    this.hitboxes = createHitboxes(this.pos, this.yaw);
  }
  takeDamage(amount, zone = 'body') {
    if (!this.alive) return { dealt: 0, killed: false, ignand: true };
    const res = applyDamage(this, amount);
    this.hitCount++;
    this.damageTaken += res.dealt;
    this.lastZone = zone;
    this.hitFlash = 0.16;
    if (res.killed) {
      this.respawnTimer = this.respawnTime;
      this.hitboxes = null;
    }
    return res;
  }
  update(dt) {
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.reset();
    }
  }
  reset() {
    this.hp = this.maxHp; this.shield = this.maxShield;
    this.alive = true; this.respawnTimer = 0;
    this.hitboxes = createHitboxes(this.pos, this.yaw);
  }
  /** 兼容实时命中：动态更新位置 */
  setPos(x, y, z, yaw = this.yaw) {
    this.pos.x = x; this.pos.y = y; this.pos.z = z; this.yaw = yaw;
    if (this.alive) this.hitboxes = createHitboxes(this.pos, this.yaw);
  }
}