// S16.74 官方原图场景 · 全 30 特工 120 技能沙盒
// 复用 S16 已做好的 120 套逐技能特效模型（src/ui/skill-fx-per.js）+ 官方技能图标 + 官方技能施放采样，
// 在官方场景任意机位按 C/Q/E/X 即放即看；不依赖 botmatch 的 AI/伤害结算。
import * as THREE from 'three';
import { AGENTS } from '../data/agents.js?v=b450e160';
import { buildPerSkillFx } from '../ui/skill-fx-per.js?v=11b8a08e';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCascade } from './cascade-runtime.js?v=156fce05';
import { createValorFx } from './valorstrike-fx.js?v=18cf595b';

export const SKILL_SLOTS = ['c', 'q', 'e', 'x'];
export const SKILL_KEY_LABEL = { c: 'C', q: 'Q', e: 'E', x: 'X' };

// 自身位移/强化类：特效落在脚下（而不是准星远处）；其余落在准星射线落点
const SELF_TYPES = new Set([
  'dash', 'speed_dash', 'launch', 'teleport', 'soul_dash', 'anchor_tp', 'stim', 'empress', 'overdrive',
  'rewind', 'dimension', 'anchor_fly', 'levitate', 'shade_ult', 'heal', 'soul_heal', 'resurrect', 'siphon',
  'astral_ult', 'hunter_ult', 'empress', 'decoy', 'scout',
]);

const RADIUS_BY_TYPE = {
  smoke: 4.4, smoke_orb: 4.0, star_smoke: 4.2, smoke_orb2: 4.0, poison_cloud: 4.2,
  flame_wall: 4.0, toxic_wall: 4.0, water_wall: 4.0, energy_wall: 4.0, bullet_wall: 4.0, ice_wall: 3.8,
  molotov: 3.8, molly: 3.8, zone: 4.0, blast: 4.2, rocket: 4.6, grenade: 3.6, cluster_grenade: 4.2,
  flash: 3.4, blind_eye: 3.6, blind_orb: 3.6, flash_hawk: 3.6, pulse_both: 3.6,
  stun_quake: 5.6, quake_ult: 6.4, fault_line: 5.6, stun_bolt: 3.6, stun_star: 4.2, stun_grenade: 3.6,
  stun_pet: 3.2, shock_bolt: 3.0, suppress_bolt: 3.2, recon_dart: 3.2, recon_eye: 3.2,
  grav_well: 4.0, slow_orb: 3.6, slow_grenade: 3.4, decay_orb: 3.6, pull_field: 3.8,
  orb: 3.0, wave_ult: 5.2, carpet_bomb: 6.0, orbital_ult: 5.4, sonic_ult: 5.0, beam_field: 4.8,
  knife_ult: 2.6, sniper_ult: 1.8, shark_ult: 3.0, seekers: 4.2, nightfall: 5.0, viper_pit: 5.2,
  device: 1.8, turret: 1.4, bot_trap: 1.4, tripwire: 2.4, camera: 1.4, alarm: 1.4, sensor: 1.6,
  wall: 4.0, barrier: 4.0, arena: 5.0, ult: 4.6,
};

function soundKind(type, slot) {
  const t = String(type || '');
  if (/smoke/i.test(t)) return 'smoke';
  if (/flash|blind/i.test(t)) return 'flash';
  if (/quake|stun|shock|fault|bolt|suppress/i.test(t)) return 'shock';
  if (/wall|barrier|ice/i.test(t)) return 'wall';
  if (/heal|revive|resurrect|orb/i.test(t)) return 'heal';
  if (/dash|speed|teleport|anchor_tp|rewind|launch/i.test(t)) return 'dash';
  if (/molly|molotov|flame|fire/i.test(t)) return 'molly';
  if (slot === 'x') return 'ult';
  return 'utility';
}

export function getAgentDef(id) { return AGENTS.find(a => a.id === id) || AGENTS[0]; }

export function getSkillsFor(agentId) {
  const ag = getAgentDef(agentId);
  return SKILL_SLOTS.map(slot => ({
    slot, key: SKILL_KEY_LABEL[slot],
    name: ag.skills?.[slot]?.name || slot.toUpperCase(),
    type: ag.skills?.[slot]?.type || 'utility',
    icon: `assets/skills/${ag.id}_${slot}.png`,
  }));
}

export function createSkillSandbox({ scene, camera, audio, getAimPoint, getAgentId }) {
  const active = [];
  const stats = { casts: 0, bySkill: {}, officialCasts: 0, inlineCasts: 0, fallbackCasts: 0 };
  // S16.75 官方预览对齐技能主体（valorstrike FX：火毯熔岩 / 稠密白烟球 / 玉绿圆角玉墙）
  const valorFx = createValorFx({ scene, camera });
  const INLINE_FX = new Set(['phoenix.q', 'jett.c', 'sage.c']);
  // S16.74：官方 Cascade 粒子系统运行时（valorstrike 导出的官方技能粒子 JSON + 官方贴图/网格）
  let cascade = null, abil = null;
  try {
    cascade = createCascade({ THREE, GLTFLoader, scene, camera, base: './assets/particles/cascade/' });
    cascade.loadAbilities().then((a) => { abil = a; }).catch(() => { abil = {}; });
  } catch (e) { console.warn('[official-skills] cascade init', e); cascade = null; }
  // 官方 Cascade 中会铺满屏幕/只剩残影的个例（缺渲染管线支持），改走 S16.73 自绘主体特效，避免遮挡视野
  const CASCADE_BLOCK = new Set(['brimstone.x', 'harbor.x', 'iso.x', 'omen.x', 'raze.x']);
  function officialCascadeFor(agentDef, slot) {
    if (!cascade || !abil) return null;
    if (CASCADE_BLOCK.has(agentDef.id + '.' + slot)) return null;
    const a = abil[agentDef.en] && abil[agentDef.en][slot.toUpperCase()];
    if (!a || !Array.isArray(a.parts)) return null;
    const world = a.parts.filter(pt => pt.role === 'world');
    return world.length ? a : null;
  }
  function preloadOfficial(agentDef) {
    if (!cascade) return;
    try { cascade.preloadAgent(agentDef.en); } catch (_) {}
  }
  const vDir = new THREE.Vector3();
  const matSet = new Set();

  function matFn(color, o = {}) {
    const op = o.opacity ?? 0.55;
    const col = new THREE.Color(color);
    // 官方场景是 MeshBasic 无光照且无 bloom：降低不透明度/叠加亮度，避免变成刺眼纯白块
    if (o.basic === false) col.lerp(new THREE.Color(0xffffff), 0.16);
    const outOp = o.additive ? Math.min(0.85, op * 0.8) : Math.min(0.68, op * 0.92);
    const m = new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity: outOp, side: THREE.DoubleSide,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false, toneMapped: false,
    });
    m.userData.baseOpacity = outOp;
    matSet.add(m);
    return m;
  }

  function cleanup(rec) {
    scene.remove(rec.group);
    const gs = new Set(), ms = new Set();
    rec.group.traverse((o) => {
      if (o.isMesh || o.isSprite || o.isLine) {
        if (o.geometry && !o.geometry.userData.__shared) gs.add(o.geometry);
        if (o.material && o.material !== matFn) ms.add(o.material);
      }
    });
    for (const g of gs) { try { g.dispose(); } catch (_) {} }
    for (const m of ms) { try { m.dispose(); } catch (_) {} matSet.delete(m); }
  }

  // S16.75 官方预览对齐技能主体（全部委托给 valorstrike-fx.js，内部统一 tick/清理）
  function spawnFlamePatch(point, radius, life) {
    try { return valorFx.spawnHotHands(point, { radius, life: Math.max(4.0, life) }); } catch (e) { console.warn('[official-skills] hot hands', e); return null; }
  }
  function spawnSmokeCloud(point, radius, life) {
    try { return valorFx.spawnJettCloud(point, { radius, life: Math.max(4.0, life) }); } catch (e) { console.warn('[official-skills] cloudburst', e); return null; }
  }
  function spawnSageWall(center, rotY, baseY, life) {
    try { return valorFx.spawnSageWall(center, rotY, { baseY, life: Math.max(4.2, life) }); } catch (e) { console.warn('[official-skills] barrier orb', e); return null; }
  }

  /**
   * 释放当前特工的技能。
   * @param {'c'|'q'|'e'|'x'} slot
   * @param {{ point?:{x,y,z}, agentId?:string, life?:number, radius?:number }} [opts]
   */
  function cast(slot, opts = {}) {
    const agentId = opts.agentId || getAgentId();
    const ag = getAgentDef(agentId);
    const def = ag.skills?.[slot];
    if (!def) return { ok: false, reason: 'no_skill' };
    const type = def.type || 'utility';
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(vDir);
    const feetY = camera.position.y - 1.56;
    let point;
    if (opts.point) {
      point = { x: opts.point.x, y: opts.point.y ?? feetY, z: opts.point.z };
    } else if (SELF_TYPES.has(type)) {
      // 自身技能特效摆在面前 4.2m（不把模型罩在相机里/挡住第一人称视野）
      point = { x: camera.position.x + vDir.x * 4.2, y: feetY, z: camera.position.z + vDir.z * 4.2 };
    } else {
      const aim = getAimPoint ? getAimPoint(16) : null;
      if (aim && aim.point) point = { x: aim.point.x, y: aim.point.y, z: aim.point.z };
      else point = { x: camera.position.x + vDir.x * 11, y: feetY, z: camera.position.z + vDir.z * 11 };
    }
    // 超过 13m 的位置沿视线拉近，保证在官方大场景里技能模型清晰可见
    const dx = point.x - camera.position.x, dz = point.z - camera.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 13) {
      const k = 13 / d;
      point.x = camera.position.x + dx * k;
      point.z = camera.position.z + dz * k;
      if (!opts.point && d > 16) point.y = feetY;
    }

    const radius = (opts.radius ?? RADIUS_BY_TYPE[type] ?? 3.4) * (slot === 'x' ? 1.22 : 1);
    const fxKey = `${ag.id}.${slot}`;
    const life = opts.life ?? 4.0;
    stats.casts++;
    stats.bySkill[fxKey] = (stats.bySkill[fxKey] || 0) + 1;
    if (audio) {
      try { audio.ability(soundKind(type, slot), { agentId: ag.id, slot, x: point.x, y: point.y + 1.1, z: point.z }); } catch (_) {}
    }
    // S16.75 三大技能主体：按官方预览直接照搬 valorstrike 的非商用 FX 运行时
    if (ag.id === 'sage' && slot === 'c' && opts.wall !== false) {
      const dxw = point.x - camera.position.x, dzw = point.z - camera.position.z;
      const dl = Math.hypot(dxw, dzw) || 1;
      const dw = Math.min(12.5, Math.max(7.6, (dl || 8) + 1.4));
      const wx = camera.position.x + (dxw / dl) * dw, wz = camera.position.z + (dzw / dl) * dw;
      const wy = Math.abs(point.y - feetY) < 2.2 ? point.y : feetY;
      spawnSageWall({ x: wx, z: wz }, camera.rotation.y, wy, life);
    }
    if (ag.id === 'phoenix' && slot === 'q') spawnFlamePatch(point, 3.3, life);
    if (ag.id === 'jett' && slot === 'c') spawnSmokeCloud(point, 2.15, life);
    if (INLINE_FX.has(fxKey)) {
      stats.inlineCasts++;
      return { ok: true, official: true, inline: true, fx: fxKey, slot, name: def.name, type, point: { x: +point.x.toFixed(2), y: +point.y.toFixed(2), z: +point.z.toFixed(2) }, radius, built: true, spawned: 1 };
    }
    // S16.74 首选：直接播放官方 Cascade 粒子系统（官方技能原版粒子 + 官方贴图 + 官方网格）
    const hasOfficial = !!officialCascadeFor(ag, slot);
    if (hasOfficial) {
      let spawned = [];
      try {
        spawned = cascade.playAbility(ag.en, slot.toUpperCase(), point, {
          role: 'world', life, scale: (opts.scale ?? 1) * (slot === 'x' ? 1.08 : 1), tag: String(Math.random()),
        }) || [];
      } catch (e) { console.warn('[official-skills] cascade cast', fxKey, e); }
      stats.officialCasts++;
      return { ok: true, official: true, fx: fxKey, slot, name: def.name, type, point: { x: +point.x.toFixed(2), y: +point.y.toFixed(2), z: +point.z.toFixed(2) }, radius, built: true, spawned: spawned.length };
    }
    // 无官方粒子的极少数技能：回退到逐技能自绘特效模型
    stats.fallbackCasts++;
    const ef = { fx: fxKey, radius, length: opts.length ?? 8, x: point.x, y: point.y, z: point.z, duration: 2.8, ownerId: 'viewer', agentId: ag.id, slot };
    const group = new THREE.Group();
    group.position.set(point.x, point.y, point.z);
    const mats = [];
    let built = false;
    try { built = buildPerSkillFx(ef, group, mats, matFn); } catch (e) { console.warn('[official-skills] build', fxKey, e); built = false; }
    if (!built || group.children.length === 0) {
      // 兜底：发光球 + 地面光环（正常情况下 120 个技能都有独立模型）
      const m1 = matFn(slot === 'x' ? 0xffd166 : 0x7fe3ff, { opacity: 0.5, additive: true });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.32, 18, 12), m1); sphere.position.y = 0.9; group.add(sphere); mats.push(m1);
      const m2 = matFn(0xffffff, { opacity: 0.7, additive: true });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, 0.05, 6, 36), m2); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; group.add(ring); mats.push(m2);
    }
    group.renderOrder = 4;
    group.scale.setScalar(SELF_TYPES.has(type) ? 0.78 : 1.0);
    if (SELF_TYPES.has(type)) group.userData.__self = true;
    scene.add(group);
    const rec = { group, mats, age: 0, life: opts.life ?? 2.6, spin: group.userData.spin || 0, tick: group.userData.tick || null, flicker: !!group.userData.flicker, fxKey };
    active.push(rec);
    return { ok: true, official: false, fx: fxKey, slot, name: def.name, type, point: { x: +point.x.toFixed(2), y: +point.y.toFixed(2), z: +point.z.toFixed(2) }, radius, built };
  }

  function update(dt) {
    if (cascade) { try { cascade.tick(dt); } catch (_) {} }
    try { valorFx.update(dt); } catch (e) { console.warn('[official-skills] valorFx', e); }
    for (let i = active.length - 1; i >= 0; i--) {
      const rec = active[i]; rec.age += dt;
      const t = Math.min(1, rec.age / rec.life);
      const fade = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      let grow = 0.94 + 0.12 * Math.min(1, t * 3);
      if (rec.group.userData.__growWall) grow = 0.55 + 0.45 * Math.min(1, rec.age / 0.28);
      const baseScale = rec.group.userData.__self ? 0.78 : 1.0;
      rec.group.scale.setScalar(baseScale * grow * (rec.flicker ? 1 + Math.sin(rec.age * 26) * 0.035 : 1));
      if (rec.spin) rec.group.rotation.y += rec.spin * dt * 0.8;
      if (rec.tick) { try { rec.tick(rec.group, t, 1 - t, rec.age); } catch (_) {} }
      for (let j = 0; j < rec.mats.length; j++) {
        const m = rec.mats[j];
        if (m && m.userData) m.opacity = (m.userData.baseOpacity ?? 0.55) * fade * (m.userData.opMul ?? 1);
      }
      // 非 mats 数组里的材质（理论上没有）统一兜底层
      if (rec.mats.length === 0) rec.group.traverse(o => { if (o.material) { if (o.material.userData.baseOpacity == null) o.material.userData.baseOpacity = o.material.opacity ?? 0.55; o.material.opacity = o.material.userData.baseOpacity * fade; } });
      if (t >= 1) { cleanup(rec); active.splice(i, 1); }
    }
  }

  function dispose() {
    if (cascade) { try { cascade.reset(); } catch (_) {} }
    try { valorFx.dispose(); } catch (_) {}
    for (const rec of active) cleanup(rec);
    active.length = 0;
    for (const m of matSet) { try { m.dispose(); } catch (_) {} }
    matSet.clear();
  }

  function clear() {
    if (cascade) { try { cascade.reset(); } catch (_) {} }
    try { valorFx.clear(); } catch (_) {}
    for (const rec of active) cleanup(rec); active.length = 0;
  }

  function setAgent(agentId) { const ag = getAgentDef(agentId); if (ag) preloadOfficial(ag); }
  return {
    cast, update, dispose, clear, setAgent, preloadAll: () => { if (cascade) { for (const a of AGENTS) preloadOfficial(a); } },
    get cascadeState() { return cascade ? cascade.state() : null; },
    get cascadeEngine() { return cascade; },
    get officialReady() { return !!abil; },
    get activeCount() { return active.length; },
    get inlineFx() { return valorFx; },
    get stats() { return { casts: stats.casts, bySkill: { ...stats.bySkill }, active: active.length, officialCasts: stats.officialCasts, inlineCasts: stats.inlineCasts, fallbackCasts: stats.fallbackCasts }; },
    get skillsCount() { return AGENTS.length * 4; },
  };
}