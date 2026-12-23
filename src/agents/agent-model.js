// S10 对局特工 3D 模型 v2（30 名特工完整造型 · 三渲二风格化）
// ── 设计目标 ────────────────────────────────────────────────────────────────
// · 30 名特工全部拥有独立档案：体型 / 发型 / 面妆 / 上衣结构 / 袖子 / 裤装裙装 / 鞋靴 / 专属道具
// · 每个角色按部位合并为 6~10 个绘制批次（躯干+头+发型+服装+道具合并、四肢各 1 个、发光件 1 个、枪 1 个）
// · 使用保留 UV 的程序化布料法线贴图 + 顶点色 Standard 材质（环境反射 / 粗糙度 / 金属度），Bloom 发光件
// · 支持行走 / 瞄准举枪 / 下蹲下包拆包 / 受击闪红 / 倒地 动画；队伍色光环与胸口核心灯。
// · 第一人称玩家使用 weapons/weapon-model.js 的 WeaponViewModel（原皮枪模），本文件只服务第三人称角色。

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getAgent } from '../data/agents.js?v=b450e160';
import { addOutline } from '../render/toon.js?v=65909318';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const E = THREE.Euler;

function colorGeo(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  if (g.attributes.tangent) g.deleteAttribute('tangent');
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  const c = new THREE.Color(color);
  // S16.47：整体降低角色配色的荧光/塑料饱和度并压暗一点，贴近端瓦偏写实的电影配色（青色/橙色不再像玩具色）
  {
    const _hsl = { h: 0, s: 0, l: 0 }; c.getHSL(_hsl);
    c.setHSL(_hsl.h, Math.min(1, _hsl.s * 0.8), _hsl.l * 0.9);
  }
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// S16.47：特工建模原本全部由直角 Box 拼成，远看/近看都像体素方块人（用户吐槽「体素画风完全不行」）。
// 统一把 BoxGeometry 换成带圆角倒边的柔和几何（RoundedBoxGeometry），并把低边数圆柱提到 14 边，
// 让肩/臂/腿/衣摆/头发出现连续布料的受光过渡而不是硬直角。
const _softCache = new Map();
function softenGeo(geo) {
  if (!geo || !geo.parameters) return geo;
  if (geo.type === 'BoxGeometry') {
    const p = geo.parameters;
    const r = Math.min(Math.min(p.width, p.height, p.depth) * 0.26, 0.032);
    if (r > 0.0012) {
      const key = `b:${p.width.toFixed(4)}:${p.height.toFixed(4)}:${p.depth.toFixed(4)}:${r.toFixed(4)}`;
      let g = _softCache.get(key);
      if (!g) { g = new RoundedBoxGeometry(p.width, p.height, p.depth, 2, r); _softCache.set(key, g); }
      return g.clone(); // 必须克隆：colorGeo 会就地 applyMatrix4，共享缓存会把上一处变换累加到别处
    }
  } else if (geo.type === 'CylinderGeometry') {
    const p = geo.parameters;
    const seg = Math.max(18, p.radialSegments || 8);
    if (seg > (p.radialSegments || 8)) {
      const key = `c:${p.radiusTop.toFixed(4)}:${p.radiusBottom.toFixed(4)}:${p.height.toFixed(4)}:${seg}:${p.openEnded ? 1 : 0}`;
      let g = _softCache.get(key);
      if (!g) { g = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, seg, Math.max(1, p.heightSegments || 1), p.openEnded || false); _softCache.set(key, g); }
      return g.clone();
    }
  } else if (geo.type === 'SphereGeometry') {
    // S16.61：头/肩/关节原先用 8~12 段低模球，近看轮廓有明显折线；提到 24×16 段平滑轮廓
    const p = geo.parameters;
    const ws = Math.max(24, p.widthSegments || 8), hs = Math.max(16, p.heightSegments || 6);
    if (ws > (p.widthSegments || 8) || hs > (p.heightSegments || 6)) {
      const key = `s:${p.radius.toFixed(4)}:${ws}:${hs}:${p.phiStart}:${p.phiLength}:${p.thetaStart}:${p.thetaLength}`;
      let g = _softCache.get(key);
      if (!g) { g = new THREE.SphereGeometry(p.radius, ws, hs, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength); _softCache.set(key, g); }
      return g.clone();
    }
  } else if (geo.type === 'CapsuleGeometry') {
    const p = geo.parameters;
    const cs = Math.max(8, p.capSegments || 4), rs = Math.max(16, p.radialSegments || 8);
    if (cs > (p.capSegments || 4) || rs > (p.radialSegments || 8)) {
      const key = `k:${p.radius.toFixed(4)}:${p.length.toFixed(4)}:${cs}:${rs}`;
      let g = _softCache.get(key);
      if (!g) { g = new THREE.CapsuleGeometry(p.radius, p.length, cs, rs); _softCache.set(key, g); }
      return g.clone();
    }
  } else if (geo.type === 'TorusGeometry') {
    const p = geo.parameters;
    const rs = Math.max(12, p.radialSegments || 8), ts = Math.max(28, p.tubularSegments || 12);
    if (rs > (p.radialSegments || 8) || ts > (p.tubularSegments || 12)) {
      const key = `t:${p.radius.toFixed(4)}:${p.tube.toFixed(4)}:${rs}:${ts}:${p.arc}`;
      let g = _softCache.get(key);
      if (!g) { g = new THREE.TorusGeometry(p.radius, p.tube, rs, ts, p.arc); _softCache.set(key, g); }
      return g.clone();
    }
  }
  return geo;
}

function place(list, geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = colorGeo(softenGeo(geo), color);
  const m = new THREE.Matrix4().compose(
    new V3(pos[0], pos[1], pos[2]),
    new Q().setFromEuler(new E(rot[0], rot[1], rot[2], 'YXZ')),
    new V3(scale[0], scale[1], scale[2])
  );
  g.applyMatrix4(m);
  list.push(g);
  return g;
}

function merge(list) {
  if (!list.length) return null;
  const g = mergeGeometries(list, false);
  list.forEach(x => { if (x.dispose) x.dispose(); });
  return g;
}

// S16.62：连续变半径肢体管（Catmull-Rom 曲线 + 逐环半径插值）——让袖子/手臂/裤腿是一整根有肌肉与布料起伏的形体，不再叠圆柱和球关节
function limbGeo(pts, radii, { radial = 14, seg = 20, capStart = true, capEnd = true } = {}) {
  const P = pts.map(p => new V3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [], uv = [], idx = [];
  const n = radii.length;
  const radAt = (t) => {
    const f = Math.min(1, Math.max(0, t)) * (n - 1), i0 = Math.floor(f), i1 = Math.min(n - 1, i0 + 1), k = f - i0;
    const kk = k * k * (3 - 2 * k);
    return radii[i0] * (1 - kk) + radii[i1] * kk;
  };
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = radAt(t);
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      pos.push(c.x + (N.x * cs + B.x * sn) * r, c.y + (N.y * cs + B.y * sn) * r, c.z + (N.z * cs + B.z * sn) * r);
      uv.push(j / radial, t * 3);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const cap = (ring, t, flip) => {
    const c = curve.getPointAt(t), T = curve.getTangentAt(t).multiplyScalar(flip ? -1 : 1), r = radAt(t) * 0.25;
    const ci = pos.length / 3;
    pos.push(c.x + T.x * r, c.y + T.y * r, c.z + T.z * r); uv.push(0.5, 0.5);
    const base = ring * (radial + 1);
    for (let j = 0; j < radial; j++) { if (flip) idx.push(ci, base + j + 1, base + j); else idx.push(ci, base + j, base + j + 1); }
  };
  if (capStart) cap(0, 0, true);
  if (capEnd) cap(seg, 1, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function limb(list, defs, color) {
  // defs: [[x,y,z,r], ...] 按 y 从肩/髋向下排列
  const pts = defs.map(d => [d[0] || 0, d[1], d[2] || 0]);
  const radii = defs.map(d => d[3]);
  const g = colorGeo(limbGeo(pts, radii, { radial: 16, seg: 22 }), color);
  list.push(g); return g;
}
export function __limbTest(){ return { limbGeo: typeof limbGeo }; }

const DARK = 0x161a21;
const METAL = 0x565d68;
const GOLD = 0xe6c15a;
const WHITE = 0xf0ede6;

// 程序化布料微法线（无 DOM 环境返回 null）
let _clothNormal = null;
function clothNormalMap() {
  if (_clothNormal || typeof document === 'undefined') return _clothNormal;
  const S = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      // 细密斜纹 + 微粒噪声 → 法线切线扰动（幅度控制在 ±18）
      const nx = Math.sin((x + y) * 0.55) * 7 + (rnd() - 0.5) * 16;
      const ny = Math.sin((x - y) * 0.55) * 7 + (rnd() - 0.5) * 16;
      img.data[i] = 128 + nx; img.data[i + 1] = 128 + ny; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  tex.anisotropy = 4;
  _clothNormal = tex;
  return tex;
}

function bodyMaterial(env) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.78, metalness: 0.06,
    color: 0xbdbdbd,
    envMapIntensity: 0.34,
    normalMap: clothNormalMap(),
    normalScale: new THREE.Vector2(0.42, 0.42),
  });
  if (env) m.envMap = env;
  return m;
}

// S16.66：头/脸从躯干合并网格里拆出来单独用更细腻的材质——脸部不再叠布料斜纹法线（旧版脸像粗布黏土）
function headMaterial(env) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.60, metalness: 0.02,
    color: 0xcfcfcf,
    envMapIntensity: 0.46,
    normalScale: new THREE.Vector2(0.14, 0.14),
  });
  if (env) m.envMap = env;
  return m;
}

function glowMaterial(env) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, toneMapped: false, depthWrite: false });
}

function addOutlineSafe(mesh, thickness = 0.0075) {
  addOutline(mesh, { thickness, color: 0x11161c });
  return mesh;
}

function partMesh(geoList, mat, outline = 0.0075) {
  const geo = merge(geoList);
  if (!geo) return null;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  // S16.61：去掉黑色卡通描边（官方特工是写实 PBR 光照塑形，不是三渲二漫画墨线）
  if (outline > 0 && false) addOutlineSafe(mesh, outline);
  return mesh;
}

// ─────────── 体型参数 ───────────
const BUILD = {
  slim: { sx: 0.9, sz: 0.94, hip: 0.94, arm: 0.9, leg: 0.9, shoulderY: 1.395, shoulderX: 0.265 },
  med: { sx: 1.0, sz: 1.0, hip: 1.0, arm: 1.0, leg: 1.0, shoulderY: 1.395, shoulderX: 0.28 },
  ath: { sx: 1.05, sz: 1.0, hip: 0.98, arm: 1.06, leg: 1.02, shoulderY: 1.4, shoulderX: 0.3 },
  heavy: { sx: 1.17, sz: 1.1, hip: 1.06, arm: 1.2, leg: 1.06, shoulderY: 1.405, shoulderX: 0.33 },
  robot: { sx: 1.16, sz: 1.06, hip: 1.04, arm: 1.16, leg: 1.05, shoulderY: 1.4, shoulderX: 0.33 },
};

// ─────────── 30 名特工造型档案 ───────────
export const PROFILES = {
  jett: { build: 'slim', hair: 'buns', top: 'jacket', sleeve: 'none', collar: 'hoodDown', pants: 0x1b2a3a, boots: 0x2c9aa0, inner: 0xf0f4f4, prop: 'knife', hairColor: 0xe8eef6, eye: 0x5c3a2e, trims: [0xf0f4f4, 0x2c9aa0] },
  phoenix: { build: 'ath', hair: 'fade', top: 'jacket', sleeve: 'long', collar: 'high', pants: 0x24262d, boots: 0xf2efe6, inner: 0x17171b, prop: 'flame', topColor: 0xe9e6df, accent: 0xf08a2c, hairColor: 0x16161a, eye: 0x3a2418 },
  raze: { build: 'med', hair: 'beanie', top: 'jacket', sleeve: 'short', crop: true, collar: 'cap', pants: 0x2c3a2f, boots: 0xd8a23a, inner: 0x2e6b3f, prop: 'boombox', hairColor: 0x1a1a1a, accent: 0xf2a13a, beanie: 0xf28a2c, headphones: 0xf2a13a, eye: 0x3a2418 },
  reyna: { build: 'slim', hair: 'long', top: 'vest', sleeve: 'long', collar: 'high', pants: 0x1b1424, boots: 0x3c2450, inner: 0x241630, prop: 'reyna', hairColor: 0x2a1b33, accent: 0xc06cff, eye: 0xc06cff, gold: GOLD },
  yoru: { build: 'ath', hair: 'spiky', top: 'jacket', sleeve: 'long', collar: 'high', pants: 0x141b26, boots: 0x2a3550, inner: 0x1b2438, prop: 'yoru', hairColor: 0x2f4d8a, accent: 0x5fd0ff, eye: 0x2a3a55 },
  neon: { build: 'slim', hair: 'twintails', top: 'suit', sleeve: 'short', collar: 'none', pants: 0x1f3355, boots: 0x2fd0ff, inner: 0x2b6fd6, prop: 'neon', hairColor: 0x36d4ff, hairStreak: 0xffd23f, accent: 0xffd23f, eye: 0xffd23f, topColor: 0x2b6fd6 },
  iso: { build: 'ath', hair: 'bob', top: 'jacket', sleeve: 'long', collar: 'high', pants: 0x2a2a3a, boots: 0x4a3f7a, inner: 0x242432, prop: 'iso', hairColor: 0x5a5a7a, topColor: 0xdcd8e8, accent: 0x7a5cff, eye: 0x7a5cff },
  waylay: { build: 'ath', hair: 'shortSpike', top: 'jacket', sleeve: 'long', crop: true, collar: 'highBig', pants: 0x20243a, boots: 0x8b6bff, inner: 0x2b6fb6, prop: 'waylay', hairColor: 0xd9dee6, topColor: 0xf2b632, accent: 0x9b6bff, eye: 0x7a6bff },
  hush: { build: 'slim', hair: 'longBangs', top: 'corset', sleeve: 'long', collar: 'high', pants: 0x15121c, boots: 0x2a2138, inner: 0x241a34, prop: 'hush', hairColor: 0xd8b6f0, hairTips: 0xff9bd2, topColor: 0x2a1e3c, accent: 0xff9bd2, eye: 0xff4fa8, tights: true, skirt: 'pleat', skirtColor: 0x1c1628, sleeveColor: 0x2a1e3c, skinOverride: 0xe6c2a8 },
  sova: { build: 'ath', hair: 'swept', top: 'armor', sleeve: 'armor', collar: 'fur', pants: 0x263448, boots: 0x3a4a60, inner: 0x2f4668, prop: 'sova', hairColor: 0xe8d27a, accent: 0x9fd4ff, eye: 0x4a8fe8, cape: 0x2e4f86, fur: 0xcdd6e0, topColor: 0x3a5a8a },
  breach: { build: 'heavy', hair: 'sweptShort', top: 'armor', sleeve: 'armor', collar: 'none', pants: 0x3a2f26, boots: 0x4a3a2c, inner: 0x2a2622, prop: 'breach', hairColor: 0xb86a35, beard: true, topColor: 0x8a4a2a, accent: 0xffb347, eye: 0x6a4a2a, bigArms: true },
  skye: { build: 'ath', hair: 'braid', top: 'vest', sleeve: 'short', collar: 'scarf', pants: 0x3a4a2e, boots: 0x6a5a3a, inner: 0x4d7a3f, prop: 'skye', hairColor: 0x8a4a2a, accent: 0xa8d86a, eye: 0x5a8a3a, fur: 0xd8c8a8, topColor: 0x4d7a3f },
  ko: { build: 'robot', hair: 'robot', top: 'tech', sleeve: 'robot', collar: 'none', pants: 'robot', boots: 0x1c2030, inner: 0x2a3352, prop: 'ko', topColor: 0x3b4566, accent: 0x4fc3ff, darkColor: 0x1c2030, eye: 0x4fc3ff, robotGlow: 0x4fc3ff },
  fade: { build: 'slim', hair: 'longStreak', top: 'jacket', sleeve: 'long', collar: 'high', pants: 0x211a2e, boots: 0x3a2a55, inner: 0x2a2138, prop: 'fade', hairColor: 0x2a1f33, hairStreak: 0xcfd3e8, topColor: 0x3a2a4a, accent: 0xb76fd6, eye: 0xd8b6ff },
  gekko: { build: 'med', hair: 'shortSpiky', top: 'vest', sleeve: 'short', collar: 'none', pants: 0x2a3a44, boots: 0xf2a13a, inner: 0x2a3038, prop: 'gekko', hairColor: 0x6fbf4a, accent: 0xf2a13a, eye: 0x3a6a2a, topColor: 0xd6e84a },
  tejo: { build: 'ath', hair: 'tejo', top: 'coat', sleeve: 'long', collar: 'lapel', pants: 0x2f3a48, boots: 0x1f232b, inner: 0x3b2f26, prop: 'tejo', hairColor: 0x2b2b2b, hairStreak: 0xd8d8dc, accent: 0xf2a13a, topColor: 0xf0dfbf, eye: 0x1a1a1a, beardStubble: true, gold: 0xd6b06a },
  brimstone: { build: 'heavy', hair: 'beret', top: 'armor', sleeve: 'armor', collar: 'none', pants: 0x2a2a26, boots: 0x241e18, inner: 0x3a2a20, prop: 'brimstone', hairColor: 0x6b4630, beard: true, topColor: 0x5a3a2a, accent: 0xff8a3a, eye: 0x3a2a1a, beanie: 0xc65a2e },
  omen: { build: 'med', hair: 'omen', top: 'cloak', sleeve: 'long', collar: 'cowl', pants: 0x141a28, boots: 0x1a2234, inner: 0x1b243b, prop: 'omen', hairColor: 0x1b243b, topColor: 0x232d4a, accent: 0x4fc3ff, eye: 0x4fc3ff, cloakColor: 0x1b243b },
  viper: { build: 'slim', hair: 'viper', top: 'suit', sleeve: 'long', collar: 'high', pants: 0x18241f, boots: 0x1e2c26, inner: 0x1c2b25, prop: 'viper', hairColor: 0x141414, accent: 0xa8e03a, eye: 0xa8e03a, topColor: 0x253d33 },
  astra: { build: 'med', hair: 'astra', top: 'suit', sleeve: 'long', collar: 'high', pants: 0x2a1f44, boots: 0x5a3f8a, inner: 0x3c2366, prop: 'astra', hairColor: 0x1a1a1a, accent: 0xf2c14e, topColor: 0x4a2a7a, eye: 0xf2c14e, gold: 0xf2c14e, skirt: 'sash', skirtColor: 0x3a2468 },
  harbor: { build: 'ath', hair: 'harbor', top: 'coat', sleeve: 'long', collar: 'lapel', pants: 0x1e2e2c, boots: 0x2a3a36, inner: 0x2a7a6a, prop: 'harbor', hairColor: 0x3a2a1e, beard: true, topColor: 0x2a6a5e, accent: 0x5fd0ff, eye: 0x2a5a5a, sleeveColor: 0x2a5f56 },
  clove: { build: 'slim', hair: 'bob', top: 'jacket', sleeve: 'long', crop: true, collar: 'high', pants: 0x1a1420, boots: 0x5a2a4a, inner: 0x231a25, prop: 'clove', hairColor: 0xb86ad8, hairStreak: 0xff9bd2, topColor: 0x3a2a40, accent: 0xff9bd2, eye: 0xc06cff, tights: true, skirt: 'pleat', skirtColor: 0x2a1f30, skinOverride: 0xe6c2a8 },
  miks: { build: 'ath', hair: 'miks', top: 'hoodie', sleeve: 'none', collar: 'hood', pants: 0x2a3a66, boots: 0x2a2540, inner: 0x2a2540, prop: 'miks', hairColor: 0x1a1816, topColor: 0xf08a2c, accent: 0x4fd0c0, eye: 0x8a5a3a, hood: 0x5a3a9a, trim: 0xf5e6c8 },
  sage: { build: 'slim', hair: 'ponytail', top: 'robe', sleeve: 'long', collar: 'high', pants: 0xe8e4d8, boots: 0x3a8a84, inner: 0x1e2a2a, prop: 'sage', hairColor: 0x141414, topColor: 0xe8e4d8, accent: 0x3fbfb8, eye: 0x3a5a4a, trim: 0x1f2a2a, skirt: 'robe', skirtColor: 0xe8e4d8, sleeveColor: 0xe8e4d8, hairPin: 0x3fbfb8 },
  cypher: { build: 'med', hair: 'cypher', top: 'cloak', sleeve: 'long', collar: 'scarf', pants: 0x2a2622, boots: 0x3a3026, inner: 0x3a4a5a, prop: 'cypher', hairColor: 0xf0ede4, topColor: 0xd8cbb4, accent: 0x2a6fd6, eye: 0x4fc3ff, cloakColor: 0xcdbfa6, hat: 0xf0ede4, scarf: 0x2a4a78 },
  killjoy: { build: 'slim', hair: 'beanie', top: 'jacket', sleeve: 'long', collar: 'high', pants: 0x3a3a2e, boots: 0x2a2a2a, inner: 0x2a3a2a, prop: 'killjoy', hairColor: 0x2a2a2a, topColor: 0xe8c83a, accent: 0x6fe0c0, beanie: 0xf2d24a, glasses: true, eye: 0x5a4a2a },
  chamber: { build: 'slim', hair: 'chamber', top: 'jacket', sleeve: 'long', collar: 'lapel', pants: 0x1c1c22, boots: 0x4a2a1a, inner: 0xe8e6e0, prop: 'chamber', hairColor: 0xd8c07a, topColor: 0x2a3f6b, accent: 0xd67ad6, eye: 0x4a5a7a, gold: 0xd6b06a, glasses2: true, vestColor: 0xf0ede6, sleeveColor: 0xe8e6e0 },
  deadlock: { build: 'ath', hair: 'deadlock', top: 'armor', sleeve: 'armor', collar: 'high', pants: 0x262a34, boots: 0x3a4250, inner: 0x2a303a, prop: 'deadlock', hairColor: 0xe8e4d8, topColor: 0x2a2a33, accent: 0xd6d6e0, eye: 0x5a7a9a, bigArmR: true, sleeveColor: 0x3a3f4c },
  vyse: { build: 'slim', hair: 'vyseMask', top: 'tech', sleeve: 'armor', collar: 'highBig', pants: 0x241f3a, boots: 0x4a3a7a, inner: 0x3a2a5e, prop: 'vyse', hairColor: 0xc9c9d9, topColor: 0x5a3f8a, accent: 0xc06cff, eye: 0xff5ad0, sleeveColor: 0x4a3478, maskColor: 0xcfc6e8 },
  veto: { build: 'ath', hair: 'veto', top: 'jacket', sleeve: 'long', collar: 'lapel', pants: 0x5a2a2e, boots: 0x3a3a3a, inner: 0xe8e2d4, prop: 'veto', hairColor: 0x141414, topColor: 0x22262e, accent: 0x4fd0ff, eye: 0xcfd8e0, beard: true, bigArmLGlow: true, sleeveColor: 0x262b34, skinOverride: 0x6a4630 },
};

// ─────────── 通用服装小件 ───────────
function addBeltGear(list, c, st, d, accent) {
  // 腰带扣 + 左右通用小包
  place(list, new THREE.BoxGeometry(0.078, 0.058, 0.032), st.gold ?? 0xe8cf8a, [0, 0.997, -0.142 * d.hip], [0, 0, 0], [1, 1, 1]);
  place(list, new THREE.BoxGeometry(0.09, 0.105, 0.055), st.inner ?? c.dark, [-0.145 * d.hip, 0.96, -0.035], [0, 0.3, 0.05], [1, 1, 1]);
  place(list, new THREE.BoxGeometry(0.075, 0.09, 0.05), st.inner ?? c.dark, [0.15 * d.hip, 0.96, 0.01], [0, -0.35, -0.05], [1, 1, 1]);
  place(list, new THREE.BoxGeometry(0.085, 0.018, 0.06), accent, [-0.145 * d.hip, 1.005, -0.035], [0, 0.3, 0.05], [1, 1, 1]);
}

function buildSkirt(list, c, st, d) {
  const type = st.skirt || 'robe';
  const col = st.skirtColor || st.inner || c.dark;
  const wx = d.hip;
  if (type === 'pleat') {
    const len = st.skirtLen || 0.42;
    place(list, new THREE.CylinderGeometry(0.155 * wx, 0.24 * wx, len, 12, 1, true), col, [0, 0.95 - len * 0.5, 0], [0, 0, 0], [1, 1, 0.82]);
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.92 + i * (Math.PI * 1.84 / 9);
      place(list, new THREE.BoxGeometry(0.035, len * 0.94, 0.022), col, [Math.sin(a) * 0.195 * wx, 0.95 - len * 0.5, -Math.cos(a) * 0.16 * wx], [0.14 * (i % 2 ? 1 : -1) * 0, a, 0.12 * (i % 2 ? 1 : -1)]);
    }
    place(list, new THREE.CylinderGeometry(0.166 * wx, 0.17 * wx, 0.045, 12), st.accent ?? c.accent, [0, 0.965, 0], [0, 0, 0], [1, 1, 0.8]);
    return;
  }
  if (type === 'sash') {
    // 星礈/礼服式斜裁长摆：右腿长、左腿短
    place(list, new THREE.BoxGeometry(0.2, 0.72, 0.05), col, [0.1 * wx, 0.6, 0.06], [0.05, 0, -0.05]);
    place(list, new THREE.BoxGeometry(0.045, 0.74, 0.058), st.accent ?? c.accent, [0.195 * wx, 0.6, 0.06], [0.05, 0, -0.05]);
    place(list, new THREE.BoxGeometry(0.17, 0.36, 0.05), col, [-0.12 * wx, 0.8, 0.05], [0.05, 0, 0.06]);
    place(list, new THREE.BoxGeometry(0.28, 0.05, 0.24), st.accent ?? c.accent, [0, 0.985, 0.01], [0, 0, 0], [1, 1, 0.8]);
    return;
  }
  // robe：前后左右四片长袍摆（前中开衩露腿）
  const trim = st.accent ?? c.accent;
  const back = place(list, new THREE.BoxGeometry(0.34 * wx, 0.8, 0.035), col, [0, 0.56, 0.095], [0.07, 0, 0]);
  place(list, new THREE.BoxGeometry(0.05, 0.8, 0.045), trim, [-0.155 * wx, 0.56, 0.095], [0.07, 0, 0]);
  place(list, new THREE.BoxGeometry(0.05, 0.8, 0.045), trim, [0.155 * wx, 0.56, 0.095], [0.07, 0, 0]);
  place(list, new THREE.BoxGeometry(0.14 * wx, 0.78, 0.035), col, [-0.155 * wx, 0.57, 0.0], [0.02, 0.25, 0.05]);
  place(list, new THREE.BoxGeometry(0.14 * wx, 0.78, 0.035), col, [0.155 * wx, 0.57, 0.0], [0.02, -0.25, -0.05]);
  place(list, new THREE.BoxGeometry(0.15 * wx, 0.64, 0.035), col, [-0.125 * wx, 0.63, -0.108], [0.0, 0.2, 0.045]);
  place(list, new THREE.BoxGeometry(0.15 * wx, 0.64, 0.035), col, [0.125 * wx, 0.63, -0.108], [0.0, -0.2, -0.045]);
  place(list, new THREE.BoxGeometry(0.032, 0.64, 0.045), trim, [-0.045 * wx, 0.63, -0.118], [0, 0.2, 0.045]);
  place(list, new THREE.BoxGeometry(0.032, 0.64, 0.045), trim, [0.045 * wx, 0.63, -0.118], [0, -0.2, -0.045]);
  place(list, new THREE.BoxGeometry(0.032, 0.64, 0.045), trim, [-0.19 * wx, 0.63, -0.1], [0, 0.2, 0.045]);
  place(list, new THREE.BoxGeometry(0.032, 0.64, 0.045), trim, [0.19 * wx, 0.63, -0.1], [0, -0.2, -0.045]);
  // 腰带 + 中央垂带
  place(list, new THREE.BoxGeometry(0.3 * wx, 0.075, 0.25 * d.sz), st.belt ?? trim, [0, 0.99, 0], [0, 0, 0], [1, 1, 0.85]);
  place(list, new THREE.BoxGeometry(0.075, 0.4, 0.03), trim, [-0.06, 0.78, -0.135], [0.03, 0, 0.07]);
  place(list, new THREE.BoxGeometry(0.075, 0.34, 0.03), trim, [0.06, 0.81, -0.135], [0.03, 0, -0.07]);
}

// ─────────── 躯干 ───────────
function buildTorso(list, glow, c, st, teamColor) {
  const d = BUILD[st.build];
  const top = st.topColor ?? c.top;
  const accent = c.accent;
  const inner = st.inner ?? c.dark;
  const trim = st.trim ?? 0xf0ede6;
  const skin = c.skin;
  const type = st.top;

  // 骨盆 / 短裤 / 内衬
  place(list, new THREE.SphereGeometry(0.165, 10, 7), st.tights ? 0x16131e : (st.skirt ? inner : (st.pantsColor ?? c.dark)), [0, 0.93, 0], [0, 0, 0], [d.hip * 1.12, 0.84, d.hip * 0.86]);
  addBeltGear(list, c, st, d, accent);

  const profTorso = (scale = 1) => [[0.155 * scale, 1.00], [0.162 * scale, 1.06], [0.148 * scale, 1.16], [0.16 * scale, 1.26], [0.197 * scale, 1.36], [0.186 * scale, 1.43], [0.095 * scale, 1.47]];

  if (st.crop && type === 'jacket') {
    // 露腰短上衣：中段皮肤 + 上段外套
    place(list, new THREE.LatheGeometry(profTorso(1).slice(0, 3).map(p => new THREE.Vector2(p[0], p[1])), 12), skin, [0, 0, 0], [0, 0, 0], [d.sx, 1, d.sz]);
    const p2 = profTorso(1.04).slice(2);
    place(list, new THREE.LatheGeometry(p2.map(p => new THREE.Vector2(p[0], p[1])), 12), top, [0, 0, 0], [0, 0, 0], [d.sx, 1, d.sz]);
    place(list, new THREE.CylinderGeometry(0.172 * d.sx, 0.176 * d.sx, 0.04, 12), accent, [0, 1.17, 0], [0, 0, 0], [1, 1, 0.76 * d.sz]);
  } else {
    const baseCol = (type === 'robe' || type === 'tech' || type === 'suit' || type === 'hoodie' || type === 'corset') ? top : inner;
    place(list, new THREE.LatheGeometry(profTorso(1).map(p => new THREE.Vector2(p[0], p[1])), 12), baseCol, [0, 0, 0], [0, 0, 0], [d.sx, 1, d.sz]);
  }

  // 各上衣款式覆盖层
  if (type === 'jacket') {
    if (!st.crop) {
      // 开襟外套：左右前片 + 内搭条
      place(list, new THREE.BoxGeometry(0.115 * d.sx, 0.43, 0.045), top, [-0.092 * d.sx, 1.24, -0.115 * d.sz], [0.02, -0.1, 0.1], [1, 1, 1]);
      place(list, new THREE.BoxGeometry(0.115 * d.sx, 0.43, 0.045), top, [0.092 * d.sx, 1.24, -0.115 * d.sz], [0.02, 0.1, -0.1], [1, 1, 1]);
      place(list, new THREE.BoxGeometry(0.03, 0.42, 0.052), top, [-0.152 * d.sx, 1.24, -0.075 * d.sz], [0, -0.5, 0.06]);
      place(list, new THREE.BoxGeometry(0.03, 0.42, 0.052), top, [0.152 * d.sx, 1.24, -0.075 * d.sz], [0, 0.5, -0.06]);
      place(list, new THREE.BoxGeometry(0.022, 0.4, 0.03), accent, [0, 1.25, -0.146 * d.sz], [0.02, 0, 0]);
    } else {
      // 短款开襟：上段左右衣片
      place(list, new THREE.BoxGeometry(0.11 * d.sx, 0.3, 0.05), top, [-0.092 * d.sx, 1.31, -0.13 * d.sz], [0.03, -0.1, 0.12]);
      place(list, new THREE.BoxGeometry(0.11 * d.sx, 0.3, 0.05), top, [0.092 * d.sx, 1.31, -0.13 * d.sz], [0.03, 0.1, -0.12]);
      place(list, new THREE.BoxGeometry(0.022, 0.29, 0.034), accent, [0, 1.31, -0.16 * d.sz], [0.02, 0, 0]);
    }
    if (st.crop) {
      place(list, new THREE.CylinderGeometry(0.10, 0.15, 0.19, 10, 1, true), inner, [0, 1.255, -0.095], [0.04, 0, 0], [0.92, 1, 0.56]);
    } else {
      // 下摆开衩衣尾
      place(list, new THREE.BoxGeometry(0.12, 0.24, 0.035), top, [-0.115 * d.sx, 1.0, 0.02], [0.06, 0.25, 0.1]);
      place(list, new THREE.BoxGeometry(0.12, 0.24, 0.035), top, [0.115 * d.sx, 1.0, 0.02], [0.06, -0.25, -0.1]);
      place(list, new THREE.BoxGeometry(0.5 * d.sx, 0.035, 0.035), accent, [0, 1.035, -0.06], [0.04, 0, 0.05]);
    }
  } else if (type === 'coat') {
    // 长风衣/敞开外套：内搭衬衫 + 大翻领 + 后摆
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.46, 0.05), top, [-0.115 * d.sx, 1.23, -0.125 * d.sz], [0.02, -0.12, 0.14]);
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.46, 0.05), top, [0.115 * d.sx, 1.23, -0.125 * d.sz], [0.02, 0.12, -0.14]);
    // 翻领
    place(list, new THREE.BoxGeometry(0.09, 0.24, 0.045), top, [-0.14 * d.sx, 1.34, -0.13 * d.sz], [0.06, -0.25, 0.34]);
    place(list, new THREE.BoxGeometry(0.09, 0.24, 0.045), top, [0.14 * d.sx, 1.34, -0.13 * d.sz], [0.06, 0.25, -0.34]);
    place(list, new THREE.BoxGeometry(0.02, 0.42, 0.04), accent, [0.065 * d.sx, 1.22, -0.152 * d.sz], [0.02, 0.05, 0]);
    place(list, new THREE.BoxGeometry(0.03, 0.4, 0.045), trim, [-0.085 * d.sx, 1.23, -0.14 * d.sz], [0.02, -0.1, 0.06], [1, 1, 1]);
    // 后摆
    place(list, new THREE.BoxGeometry(0.36 * d.sx, 0.62, 0.04), top, [0, 0.72, 0.11], [0.1, 0, 0]);
    place(list, new THREE.BoxGeometry(0.16 * d.sx, 0.58, 0.04), top, [-0.14 * d.sx, 0.74, 0.09], [0.08, 0.2, 0.06]);
    place(list, new THREE.BoxGeometry(0.16 * d.sx, 0.58, 0.04), top, [0.14 * d.sx, 0.74, 0.09], [0.08, -0.2, -0.06]);
  } else if (type === 'armor') {
    // 胸甲 + 腹甲 + 肩部甲片
    place(list, new THREE.BoxGeometry(0.34 * d.sx, 0.25, 0.09), top, [0, 1.33, -0.115 * d.sz], [0.02, 0, 0], [1, 1, 1]);
    place(list, new THREE.BoxGeometry(0.3 * d.sx, 0.075, 0.085), accent, [0, 1.405, -0.12 * d.sz], [0.02, 0, 0]);
    for (let i = 0; i < 3; i++) place(list, new THREE.BoxGeometry((0.25 - i * 0.018) * d.sx, 0.065, 0.055), top, [0, 1.185 - i * 0.06, -0.115 * d.sz], [0.06, 0, 0]);
    place(list, new THREE.BoxGeometry(0.07, 0.3, 0.115), accent, [-0.105 * d.sx, 1.36, -0.06 * d.sz], [0, 0, 0.2]);
    place(list, new THREE.BoxGeometry(0.07, 0.3, 0.115), accent, [0.105 * d.sx, 1.36, -0.06 * d.sz], [0, 0, -0.2]);
    // 战术胸挂
    place(list, new THREE.BoxGeometry(0.05, 0.34, 0.05), inner, [-0.14 * d.sx, 1.27, -0.135 * d.sz], [0.02, 0.1, -0.15]);
    place(list, new THREE.BoxGeometry(0.05, 0.34, 0.05), inner, [0.14 * d.sx, 1.27, -0.135 * d.sz], [0.02, -0.1, 0.15]);
    place(list, new THREE.BoxGeometry(0.09, 0.07, 0.06), 0xe0b45a, [-0.14 * d.sx, 1.12, -0.13 * d.sz]);
  } else if (type === 'vest') {
    // 马甲 / 战术背心：内搭 + 左右衣片
    place(list, new THREE.BoxGeometry(0.135 * d.sx, 0.4, 0.045), top, [-0.105 * d.sx, 1.25, -0.128 * d.sz], [0.02, -0.1, 0.07]);
    place(list, new THREE.BoxGeometry(0.135 * d.sx, 0.4, 0.045), top, [0.105 * d.sx, 1.25, -0.128 * d.sz], [0.02, 0.1, -0.07]);
    place(list, new THREE.BoxGeometry(0.022, 0.38, 0.04), accent, [0, 1.25, -0.155 * d.sz], [0.02, 0, 0]);
    place(list, new THREE.BoxGeometry(0.32 * d.sx, 0.05, 0.07), accent, [0, 1.1, -0.125 * d.sz]);
    place(list, new THREE.BoxGeometry(0.34 * d.sx, 0.055, 0.25 * d.sz), top, [0, 1.42, 0.01], [0, 0, 0], [1, 1, 0.9]);
  } else if (type === 'robe') {
    // 贤者式交领长袍：白色交叠衣襟 + 深色内领 + 青色滚边 + 腰部束带
    place(list, new THREE.BoxGeometry(0.125 * d.sx, 0.44, 0.05), top, [-0.075 * d.sx, 1.26, -0.125 * d.sz], [0.03, -0.16, 0.3]);
    place(list, new THREE.BoxGeometry(0.125 * d.sx, 0.44, 0.05), top, [0.075 * d.sx, 1.26, -0.118 * d.sz], [0.03, 0.16, -0.3]);
    place(list, new THREE.BoxGeometry(0.026, 0.45, 0.045), accent, [-0.075 * d.sx, 1.26, -0.155 * d.sz], [0.03, -0.16, 0.3]);
    place(list, new THREE.BoxGeometry(0.026, 0.42, 0.045), trim, [0.08 * d.sx, 1.25, -0.148 * d.sz], [0.03, 0.16, -0.3]);
    // 深色内领 V 口
    place(list, new THREE.BoxGeometry(0.11, 0.16, 0.03), trim, [0, 1.38, -0.142 * d.sz], [0.02, 0, 0], [1, 1, 1]);
    // 宽腰封
    place(list, new THREE.CylinderGeometry(0.175 * d.sx, 0.182 * d.sx, 0.13, 12), accent, [0, 1.04, 0], [0, 0, 0], [1, 1, 0.78 * d.sz]);
    place(list, new THREE.BoxGeometry(0.09, 0.09, 0.04), 0xf2e6a8, [0, 1.04, -0.14 * d.sz]);
  } else if (type === 'suit') {
    // 紧身战术服：胸口拼色 + 斜挎带 + 侧腰拼片
    place(list, new THREE.BoxGeometry(0.25 * d.sx, 0.2, 0.045), accent, [0, 1.34, -0.132 * d.sz], [0.04, 0, 0], [1, 1, 1]);
    place(list, new THREE.BoxGeometry(0.06, 0.46, 0.04), inner, [-0.11 * d.sx, 1.25, -0.128 * d.sz], [0.02, 0.08, 0.38]);
    place(list, new THREE.BoxGeometry(0.05, 0.42, 0.04), inner, [0.11 * d.sx, 1.25, -0.128 * d.sz], [0.02, -0.08, -0.38]);
    place(list, new THREE.CylinderGeometry(0.166 * d.sx, 0.178 * d.sx, 0.09, 12), inner, [0, 1.05, 0], [0, 0, 0], [1, 1, 0.78 * d.sz]);
  } else if (type === 'corset') {
    // 束腰上衣 + 高领 + 短夹克肩片
    place(list, new THREE.CylinderGeometry(0.135 * d.sx, 0.152 * d.sx, 0.34, 12), top, [0, 1.27, 0], [0, 0, 0], [1, 1, 0.76 * d.sz]);
    place(list, new THREE.BoxGeometry(0.22 * d.sx, 0.035, 0.045), accent, [0, 1.28, -0.128 * d.sz]);
    place(list, new THREE.BoxGeometry(0.22 * d.sx, 0.035, 0.045), accent, [0, 1.14, -0.128 * d.sz]);
    for (let i = -1; i <= 1; i++) place(list, new THREE.BoxGeometry(0.014, 0.25, 0.02), accent, [i * 0.055 * d.sx, 1.22, -0.135 * d.sz], [0, 0, 0]);
    // 肩部短外套
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.16, 0.2 * d.sz), st.sleeveColor ?? top, [-0.14 * d.sx, 1.4, 0.01], [0, 0, 0.12]);
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.16, 0.2 * d.sz), st.sleeveColor ?? top, [0.14 * d.sx, 1.4, 0.01], [0, 0, -0.12]);
    // 腰部绑带
    place(list, new THREE.BoxGeometry(0.29 * d.sx, 0.055, 0.23 * d.sz), 0x181320, [0, 1.06, 0]);
    place(list, new THREE.BoxGeometry(0.055, 0.065, 0.035), accent, [0, 1.06, -0.13 * d.sz]);
  } else if (type === 'hoodie') {
    // 无袖连帽背心（Miks）：橙色衣身 + 紫色兜帽内衬 + 条纹 + 大口袋
    place(list, new THREE.LatheGeometry(profTorso(1.04).slice(1).map(p => new THREE.Vector2(p[0], p[1])), 12), top, [0, 0, 0], [0, 0, 0], [d.sx, 1, d.sz]);
    place(list, new THREE.SphereGeometry(0.15, 10, 7), st.hood ?? 0x5a3a9a, [0, 1.46, 0.11], [0.35, 0, 0], [1.2, 0.7, 0.75]);
    place(list, new THREE.TorusGeometry(0.145, 0.042, 6, 12), st.hood ?? 0x5a3a9a, [0, 1.47, 0.01], [Math.PI / 2, 0.15, 0], [1, 1, 0.95]);
    // 胸前撞色斜条 + 口袋
    place(list, new THREE.BoxGeometry(0.31 * d.sx, 0.055, 0.035), 0xd85a2a, [0, 1.28, -0.132 * d.sz], [0.02, 0, 0.18]);
    place(list, new THREE.BoxGeometry(0.24 * d.sx, 0.055, 0.045), 0xf5e6c8, [0, 1.19, -0.132 * d.sz], [0.04, 0, -0.12]);
    place(list, new THREE.BoxGeometry(0.2 * d.sx, 0.1, 0.05), 0xd85a2a, [0, 1.08, -0.132 * d.sz], [0.06, 0, 0]);
    // 兜帽抽绳
    place(list, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), 0xf5e6c8, [-0.055, 1.36, -0.15 * d.sz]);
    place(list, new THREE.CylinderGeometry(0.012, 0.012, 0.17, 5), 0xf5e6c8, [0.055, 1.375, -0.15 * d.sz]);
    // 胸口小标
    place(list, new THREE.BoxGeometry(0.08, 0.035, 0.02), 0xf5e6c8, [0.07, 1.34, -0.152 * d.sz]);
  } else if (type === 'tech') {
    // 机械/重甲：分块胸甲 + 发光缝隙
    place(list, new THREE.BoxGeometry(0.3 * d.sx, 0.22, 0.11), top, [0, 1.34, -0.115 * d.sz], [0.02, 0, 0]);
    place(list, new THREE.BoxGeometry(0.22 * d.sx, 0.16, 0.1), inner, [0, 1.15, -0.11 * d.sz], [0.03, 0, 0]);
    place(list, new THREE.BoxGeometry(0.08, 0.08, 0.06), top, [0, 1.32, -0.17 * d.sz], [0.02, 0, 0]);
    // 发光胸口核心/缝隙
    place(glow, new THREE.BoxGeometry(0.16 * d.sx, 0.022, 0.02), st.robotGlow ?? accent, [0, 1.365, -0.172 * d.sz]);
    place(glow, new THREE.BoxGeometry(0.022, 0.13, 0.02), st.robotGlow ?? accent, [-0.09 * d.sx, 1.29, -0.172 * d.sz]);
    place(glow, new THREE.BoxGeometry(0.022, 0.13, 0.02), st.robotGlow ?? accent, [0.09 * d.sx, 1.29, -0.172 * d.sz]);
    place(glow, new THREE.BoxGeometry(0.12 * d.sx, 0.018, 0.02), st.robotGlow ?? accent, [0, 1.15, -0.166 * d.sz]);
    // 腰部液压杆
    place(list, new THREE.CylinderGeometry(0.022, 0.022, 0.2, 6), 0x8a93a6, [-0.12 * d.sx, 0.98, 0.06]);
    place(list, new THREE.CylinderGeometry(0.022, 0.022, 0.2, 6), 0x8a93a6, [0.12 * d.sx, 0.98, 0.06]);
  }

  // 裙装 / 长袍
  if (st.skirt) buildSkirt(list, c, st, d);

  // 高领 / 兜帽 / 围巾 / 毛领 / 披肩
  const collar = st.collar || 'none';
  if (collar === 'high' || collar === 'highBig') {
    const cr = collar === 'highBig' ? 1.22 : 1.06;
    place(list, new THREE.CylinderGeometry(0.115 * cr, 0.135 * cr, collar === 'highBig' ? 0.17 : 0.13, 10, 1, true), st.sleeveColor ?? top, [0, 1.49, 0.012], [0.05, 0, 0], [1, 1, 0.92]);
    place(list, new THREE.TorusGeometry(0.122 * cr, 0.012, 5, 12), accent, [0, 1.56, 0.01], [Math.PI / 2, 0, 0], [1, 1, 0.92]);
  } else if (collar === 'hoodDown') {
    place(list, new THREE.SphereGeometry(0.14, 10, 7), top, [0, 1.45, 0.105], [0.45, 0, 0], [1.15, 0.65, 0.8]);
    place(list, new THREE.TorusGeometry(0.14, 0.035, 6, 12), accent, [0, 1.47, 0.025], [Math.PI / 2, 0, 0], [1, 1, 0.92]);
  } else if (collar === 'scarf') {
    const sc = st.scarf ?? accent;
    place(list, new THREE.TorusGeometry(0.135, 0.055, 7, 14), sc, [0, 1.47, 0.01], [Math.PI / 2, 0, 0], [1.08, 1, 1]);
    place(list, new THREE.BoxGeometry(0.11, 0.36, 0.035), sc, [0.09, 1.29, -0.135 * d.sz], [0.08, 0, -0.1]);
  } else if (collar === 'fur') {
    place(list, new THREE.TorusGeometry(0.155, 0.068, 7, 14), st.fur ?? 0xd0d8e2, [0, 1.46, 0.025], [Math.PI / 2, 0, 0], [1.15, 1, 0.95]);
    place(list, new THREE.SphereGeometry(0.09, 8, 6), st.fur ?? 0xd0d8e2, [0, 1.43, -0.12], [0, 0, 0], [1.5, 0.6, 0.8]);
  } else if (collar === 'cowl') {
    place(list, new THREE.SphereGeometry(0.21, 10, 7), st.cloakColor ?? top, [0, 1.44, 0.035], [0.1, 0, 0], [1.18, 0.56, 0.95]);
    place(list, new THREE.TorusGeometry(0.16, 0.05, 6, 14), inner, [0, 1.49, 0.01], [Math.PI / 2, 0, 0], [1.1, 1, 0.92]);
  } else if (collar === 'lapel') {
    // 风衣翻领
    place(list, new THREE.BoxGeometry(0.1, 0.22, 0.045), top, [-0.115 * d.sx, 1.4, -0.115 * d.sz], [0.08, -0.2, 0.36]);
    place(list, new THREE.BoxGeometry(0.1, 0.22, 0.045), top, [0.115 * d.sx, 1.4, -0.115 * d.sz], [0.08, 0.2, -0.36]);
  }

  // 披风 / 长斗篷（sova / omen / cypher）
  if (st.cape) {
    place(list, new THREE.BoxGeometry(0.46 * d.sx, 0.64, 0.045), st.cape, [0, 1.12, 0.155], [0.14, 0, 0]);
    place(list, new THREE.BoxGeometry(0.08, 0.62, 0.05), accent, [-0.175 * d.sx, 1.13, 0.152], [0.14, 0, 0.05]);
    place(list, new THREE.BoxGeometry(0.08, 0.62, 0.05), accent, [0.175 * d.sx, 1.13, 0.152], [0.14, 0, -0.05]);
  }
  if (type === 'cloak') {
    const cl = st.cloakColor ?? top;
    // 披肩 + 后长摆
    place(list, new THREE.CylinderGeometry(0.20 * d.sx, 0.32 * d.sx, 0.6, 10, 1, true), cl, [0, 1.12, 0.065], [0.12, 0, 0], [1, 1, 0.8]);
    place(list, new THREE.BoxGeometry(0.38 * d.sx, 0.78, 0.04), cl, [0, 0.7, 0.135], [0.13, 0, 0]);
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.72, 0.04), cl, [-0.16 * d.sx, 0.72, 0.1], [0.12, 0.18, 0.07]);
    place(list, new THREE.BoxGeometry(0.14 * d.sx, 0.72, 0.04), cl, [0.16 * d.sx, 0.72, 0.1], [0.12, -0.18, -0.07]);
    if (st.top === 'cloak' && st.hat) {
      // 零的白色长外套前襟
      place(list, new THREE.BoxGeometry(0.13 * d.sx, 0.72, 0.045), cl, [-0.11 * d.sx, 0.68, -0.09], [0.06, -0.08, 0.03]);
      place(list, new THREE.BoxGeometry(0.13 * d.sx, 0.72, 0.045), cl, [0.11 * d.sx, 0.68, -0.09], [0.06, 0.08, -0.03]);
      place(list, new THREE.BoxGeometry(0.03, 0.7, 0.05), accent, [-0.165 * d.sx, 0.69, -0.095], [0.06, -0.08, 0.03]);
      place(list, new THREE.BoxGeometry(0.03, 0.7, 0.05), accent, [0.165 * d.sx, 0.69, -0.095], [0.06, 0.08, -0.03]);
    }
  }

  // 腰部/背部通用道具在 buildProps 中追加
  buildProps(list, glow, c, st, teamColor, d);
}

// ─────────── 道具 / 配件 ───────────
function buildProps(list, glow, c, st, teamColor, d) {
  const accent = c.accent;
  const gold = st.gold ?? GOLD;
  switch (st.prop) {
    case 'knife': { // 捷风：腰间苦无 ×3 + 飘带
      for (let i = 0; i < 3; i++) {
        const x = -0.18 + i * 0.055, y = 0.99 - i * 0.01;
        place(list, new THREE.ConeGeometry(0.022, 0.17, 4), 0xdfe6ef, [x, y - 0.04, 0.135 + i * 0.012], [0.35, 0, 0.25]);
        place(list, new THREE.TorusGeometry(0.026, 0.011, 5, 9), 0xdfe6ef, [x + 0.015, y + 0.07, 0.13 + i * 0.012], [0.2, 0, 0.25]);
        place(list, new THREE.BoxGeometry(0.022, 0.11, 0.022), 0x2c9aa0, [x + 0.01, y + 0.02, 0.132 + i * 0.012], [0.2, 0, 0.25]);
      }
      place(list, new THREE.BoxGeometry(0.06, 0.42, 0.03), accent, [-0.16, 0.82, 0.13], [0.12, 0, 0.22]);
      break;
    }
    case 'flame': { // 不死鸟：胸口火焰徽记 + 肩部火光
      place(glow, new THREE.ConeGeometry(0.06, 0.15, 7), 0xffb43a, [0.05, 1.33, -0.176 * d.sz], [0.05, 0, -0.18]);
      place(glow, new THREE.ConeGeometry(0.04, 0.1, 6), 0xffe07a, [0.085, 1.29, -0.174 * d.sz], [0.05, 0, 0.32]);
      place(list, new THREE.BoxGeometry(0.2, 0.06, 0.055), 0xf08a2c, [0, 1.46, -0.09], [0.22, 0, 0]);
      break;
    }
    case 'boombox': { // 雷兹：背后录音机 + 腰挂手雷
      place(list, new THREE.BoxGeometry(0.34, 0.24, 0.13), 0x262c36, [0, 1.2, 0.225]);
      place(list, new THREE.BoxGeometry(0.36, 0.035, 0.15), accent, [0, 1.33, 0.225]);
      place(list, new THREE.CylinderGeometry(0.062, 0.062, 0.035, 12), 0x101419, [-0.095, 1.2, 0.3], [Math.PI / 2, 0, 0]);
      place(list, new THREE.CylinderGeometry(0.062, 0.062, 0.035, 12), 0x101419, [0.095, 1.2, 0.3], [Math.PI / 2, 0, 0]);
      place(list, new THREE.CylinderGeometry(0.028, 0.028, 0.035, 8), accent, [-0.095, 1.2, 0.32], [Math.PI / 2, 0, 0]);
      place(list, new THREE.CylinderGeometry(0.028, 0.028, 0.035, 8), accent, [0.095, 1.2, 0.32], [Math.PI / 2, 0, 0]);
      place(list, new THREE.TorusGeometry(0.115, 0.018, 5, 12), 0x3a4350, [0, 1.38, 0.225], [0, 0, 0], [1.35, 0.65, 1]);
      place(list, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), 0x3a4350, [0.14, 1.43, 0.225], [0, 0, -0.2]);
      for (let i = -1; i <= 1; i++) {
        place(list, new THREE.SphereGeometry(0.052, 8, 6), 0x3b4a2e, [0.16 + i * 0.02, 0.97 - Math.abs(i) * 0.02, -0.13 + i * 0.055]);
        place(list, new THREE.CylinderGeometry(0.015, 0.015, 0.04, 5), 0xd8c08a, [0.16 + i * 0.02, 1.03 - Math.abs(i) * 0.02, -0.13 + i * 0.055]);
      }
      break;
    }
    case 'reyna': { // 芮娜：灵魂宝珠 + 金色腰饰 + 紫色飘带
      place(list, new THREE.TorusGeometry(0.082, 0.022, 6, 12), gold, [0, 1.38, -0.155 * d.sz], [0.1, 0, 0]);
      place(glow, new THREE.SphereGeometry(0.048, 8, 6), 0xc06cff, [0.02, 1.25, -0.185 * d.sz]);
      place(list, new THREE.TorusGeometry(0.056, 0.012, 5, 10), gold, [0.02, 1.25, -0.175 * d.sz]);
      place(list, new THREE.BoxGeometry(0.07, 0.55, 0.03), 0x5b2a86, [-0.17, 0.78, 0.13], [0.14, 0, 0.2]);
      place(list, new THREE.BoxGeometry(0.05, 0.48, 0.03), 0x7a3aae, [0.17, 0.82, 0.13], [0.14, 0, -0.2]);
      place(list, new THREE.CylinderGeometry(0.058, 0.06, 0.035, 8), gold, [-0.14, 1.3, -0.12 * d.sz], [0, 0, 0.2]);
      place(list, new THREE.CylinderGeometry(0.058, 0.06, 0.035, 8), gold, [0.14, 1.3, -0.12 * d.sz], [0, 0, -0.2]);
      break;
    }
    case 'yoru': { // 夜露：蓝色鬼面（腰侧/胸前）+ 背后双刀鞘
      place(list, new THREE.SphereGeometry(0.11, 10, 7), 0xe8e4d8, [-0.11, 1.17, -0.145 * d.sz], [0.05, 0.2, 0.25], [0.82, 1.05, 0.38]);
      place(list, new THREE.ConeGeometry(0.028, 0.12, 5), 0xe8e4d8, [-0.17, 1.26, -0.13], [0.1, 0, 0.65]);
      place(list, new THREE.ConeGeometry(0.028, 0.12, 5), 0xe8e4d8, [-0.04, 1.27, -0.13], [0.1, 0, -0.55]);
      place(glow, new THREE.BoxGeometry(0.045, 0.016, 0.02), 0x5fd0ff, [-0.145, 1.2, -0.185 * d.sz], [0, 0, 0.35]);
      place(glow, new THREE.BoxGeometry(0.045, 0.016, 0.02), 0x5fd0ff, [-0.07, 1.2, -0.185 * d.sz], [0, 0, -0.35]);
      place(list, new THREE.BoxGeometry(0.035, 0.72, 0.07), 0x1a2338, [-0.1, 1.23, 0.2], [0.12, 0.08, 0.55]);
      place(list, new THREE.BoxGeometry(0.035, 0.72, 0.07), 0x1a2338, [0.1, 1.23, 0.2], [0.12, -0.08, -0.55]);
      place(list, new THREE.CylinderGeometry(0.017, 0.017, 0.25, 6), 0x5fd0ff, [-0.1, 1.52, 0.13], [0.12, 0.08, 0.55]);
      place(list, new THREE.CylinderGeometry(0.017, 0.017, 0.25, 6), 0x5fd0ff, [0.1, 1.52, 0.13], [0.12, -0.08, -0.55]);
      break;
    }
    case 'neon': { // 霓虹：手臂发光条纹 + 腰带闪电扣 + 运动护膝在腿部
      place(glow, new THREE.BoxGeometry(0.05, 0.012, 0.012), 0xffd23f, [0.115 * d.sx, 1.36, -0.155 * d.sz], [0, 0, -0.3]);
      place(glow, new THREE.BoxGeometry(0.012, 0.3, 0.012), 0x9fe8ff, [-0.185 * d.sx, 1.23, -0.11 * d.sz], [0.02, 0, 0.15]);
      place(glow, new THREE.BoxGeometry(0.012, 0.3, 0.012), 0x9fe8ff, [0.185 * d.sx, 1.23, -0.11 * d.sz], [0.02, 0, -0.15]);
      place(glow, new THREE.BoxGeometry(0.05, 0.12, 0.03), 0xffd23f, [0, 0.995, -0.152 * d.hip], [0, 0, 0.25]);
      break;
    }
    case 'iso': { // 壹决：背后紫色棱晶 + 袖口能量环
      for (let i = 0; i < 4; i++) {
        const a = -0.55 + i * 0.37;
        place(glow, new THREE.ConeGeometry(0.035, 0.26, 4), i % 2 ? 0x9b7cff : 0xc0a8ff, [Math.sin(a) * 0.28, 1.32 + (i % 2) * 0.16, 0.21 + Math.cos(a) * 0.06], [0.2, 0, a * 1.8]);
      }
      place(glow, new THREE.TorusGeometry(0.065, 0.012, 5, 10), 0x7a5cff, [0, 1.34, -0.17 * d.sz]);
      break;
    }
    case 'waylay': { // 幻棱：虹彩光带 + 大立领 + 撞色斜带
      for (let i = 0; i < 5; i++) {
        const col = [0x9b6bff, 0x5ff0ff, 0xffe36a, 0xff8ae0, 0x7a8cff][i];
        place(glow, new THREE.BoxGeometry(0.06, 0.52 - i * 0.05, 0.018), col, [-0.24 + i * 0.12, 1.14 + (i % 2) * 0.08, 0.24 + (i % 3) * 0.025], [0.35, i * 0.2 - 0.4, 0.3 - i * 0.14]);
      }
      place(list, new THREE.BoxGeometry(0.05, 0.46, 0.035), 0x2b5a9a, [0.02, 1.26, -0.15 * d.sz], [0.02, 0, -0.5]);
      place(list, new THREE.TorusGeometry(0.13, 0.03, 6, 12), 0x9b6bff, [0, 1.52, 0.02], [Math.PI / 2, 0, 0], [1.15, 1, 0.9]);
      break;
    }
    case 'hush': { // 遐思：念力粉色飞刃 + 腰部灵能碎片
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45, rr = 0.33 + (i % 2) * 0.08;
        place(glow, new THREE.ConeGeometry(0.036, 0.23, 4), i % 2 ? 0xff7ac8 : 0xffb0e0, [Math.sin(a) * rr, 1.12 + (i % 3) * 0.14, 0.12 + Math.cos(a) * 0.12], [0.4, 0, a * 1.6 + 1.2]);
        place(glow, new THREE.ConeGeometry(0.022, 0.12, 4), 0xffe0f2, [Math.sin(a) * rr * 0.8, 1.12 + (i % 3) * 0.14, 0.07 + Math.cos(a) * 0.09], [0.4, 0, a * 1.6]);
      }
      place(list, new THREE.TorusGeometry(0.062, 0.016, 5, 10), 0xff9bd2, [0, 1.45, -0.13 * d.sz], [0.1, 0, 0]);
      place(list, new THREE.BoxGeometry(0.11, 0.1, 0.035), 0xff9bd2, [0, 1.36, -0.15 * d.sz], [0.05, 0, 0.78]);
      break;
    }
    case 'sova': { // 猎枭：长弓 + 箭袋 + 机械义眼由头部处理
      place(list, new THREE.TorusGeometry(0.32, 0.022, 6, 18, Math.PI * 1.05), 0x8c6b3f, [0.09, 1.27, 0.25], [0.15, 0.15, Math.PI * 0.5 + 0.8], [0.78, 1, 1]);
      place(list, new THREE.BoxGeometry(0.014, 0.66, 0.014), 0xd9d2c0, [0.1, 1.26, 0.26], [0.15, 0.15, 0.25]);
      place(list, new THREE.CylinderGeometry(0.055, 0.05, 0.44, 8), 0x5a4630, [-0.13, 1.24, 0.22], [0.35, 0, 0.12]);
      for (let i = 0; i < 3; i++) place(list, new THREE.ConeGeometry(0.023, 0.1, 5), 0x9fd4ff, [-0.13 + i * 0.025, 1.49, 0.14 + i * 0.02], [0.3, 0, 0.1]);
      break;
    }
    case 'breach': { // 铁臂：外骨骼背架 + 肩部铆钉
      place(list, new THREE.BoxGeometry(0.34, 0.34, 0.1), 0x3a3a32, [0, 1.28, 0.2]);
      place(glow, new THREE.BoxGeometry(0.2, 0.02, 0.02), 0xffb347, [0, 1.32, 0.258]);
      place(list, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), 0x6a6f78, [-0.19, 1.34, 0.15], [0.15, 0, 0.2]);
      place(list, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), 0x6a6f78, [0.19, 1.34, 0.15], [0.15, 0, -0.2]);
      break;
    }
    case 'skye': { // 斯凯：肩部猎鹰护肩 + 腰间草药袋 + 绿色披巾
      place(list, new THREE.SphereGeometry(0.105, 8, 6), st.fur ?? 0xd8c8a8, [-0.275 * d.sx, 1.43, 0.02], [0, 0, 0.1], [1.25, 0.62, 1.05]);
      place(list, new THREE.BoxGeometry(0.11, 0.13, 0.06), 0x6a5a3a, [0.17, 0.97, 0.05], [0, 0, 0.1]);
      place(list, new THREE.ConeGeometry(0.024, 0.08, 5), 0xa8d86a, [0.17, 1.05, 0.05], [0, 0, 0.2]);
      place(list, new THREE.BoxGeometry(0.08, 0.36, 0.03), 0x7a5a3a, [-0.17, 0.82, 0.1], [0.1, 0, 0.15]);
      break;
    }
    case 'ko': { // K/O：胸口核心 + 背包动力模块 + 肩甲机械
      place(glow, new THREE.SphereGeometry(0.038, 8, 6), 0x4fc3ff, [0, 1.33, -0.185 * d.sz]);
      place(list, new THREE.BoxGeometry(0.32, 0.28, 0.13), 0x2a3352, [0, 1.27, 0.215]);
      place(glow, new THREE.BoxGeometry(0.16, 0.02, 0.02), 0x4fc3ff, [0, 1.32, 0.285]);
      place(list, new THREE.CylinderGeometry(0.055, 0.055, 0.25, 8), 0x5a637c, [-0.13, 1.42, 0.2], [0.1, 0, 0.1]);
      place(list, new THREE.CylinderGeometry(0.055, 0.055, 0.25, 8), 0x5a637c, [0.13, 1.42, 0.2], [0.1, 0, -0.1]);
      break;
    }
    case 'fade': { // 黑梦：背部暗影触须 + 胸口锁链 + 银紫护符
      for (let i = 0; i < 4; i++) {
        const a = -0.7 + i * 0.45;
        place(list, new THREE.ConeGeometry(0.035, 0.42 + (i % 2) * 0.12, 5), 0x3a2e55, [Math.sin(a) * 0.24, 1.32 + (i % 2) * 0.14, 0.22 + Math.cos(a) * 0.05], [0.5, 0, a * 1.7]);
        place(glow, new THREE.SphereGeometry(0.026, 6, 5), 0xb76fd6, [Math.sin(a) * 0.3, 1.5 + (i % 2) * 0.16, 0.26], [0, 0, 0]);
      }
      place(list, new THREE.BoxGeometry(0.16, 0.035, 0.025), 0xbfc4d8, [0, 1.3, -0.148 * d.sz]);
      place(glow, new THREE.OctahedronGeometry(0.045, 0), 0xb76fd6, [0, 1.31, 0.23]);
      break;
    }
    case 'gekko': { // 盖可：三只小宠物 + 尾巴能量球
      const pets = [
        { x: 0.2, y: 1.06, z: 0.18, col: 0x7ad85a, s: 0.075 },
        { x: -0.2, y: 1.18, z: 0.19, col: 0xf2a13a, s: 0.07 },
        { x: 0.12, y: 1.43, z: 0.13, col: 0xd86ad8, s: 0.062 },
      ];
      for (const p of pets) {
        place(list, new THREE.SphereGeometry(p.s, 8, 6), p.col, [p.x, p.y, p.z], [0, 0, 0], [1.1, 0.92, 1.2]);
        place(glow, new THREE.SphereGeometry(0.014, 6, 4), 0xffffff, [p.x - 0.022, p.y + 0.01, p.z + p.s * 0.95]);
        place(glow, new THREE.SphereGeometry(0.014, 6, 4), 0xffffff, [p.x + 0.022, p.y + 0.01, p.z + p.s * 0.95]);
        place(list, new THREE.ConeGeometry(0.02, 0.08, 5), p.col, [p.x, p.y + p.s * 0.8, p.z], [0.2, 0, 0]);
      }
      place(list, new THREE.BoxGeometry(0.2, 0.08, 0.06), 0x3a4a3a, [0, 0.99, 0.14]);
      break;
    }
    case 'tejo': { // 钛狐：双镜片墨镜由头部 + 腰间爆破物 + 手腕发射器
      for (let i = -1; i <= 1; i++) place(list, new THREE.CylinderGeometry(0.032, 0.032, 0.09, 8), 0x2e3540, [i * 0.06, 1.0, 0.14]);
      for (let i = -1; i <= 1; i++) place(list, new THREE.CylinderGeometry(0.036, 0.036, 0.02, 8), 0xf2a13a, [i * 0.06, 1.045, 0.14]);
      place(list, new THREE.BoxGeometry(0.07, 0.2, 0.06), 0x3b3f4a, [-0.18, 1.2, -0.09], [0, 0, 0.2]);
      break;
    }
    case 'brimstone': { // 炼狱：背部/LBE 弹药包 + 肩部榴弹
      place(list, new THREE.BoxGeometry(0.32, 0.3, 0.12), 0x3a3028, [0, 1.22, 0.215]);
      for (let i = -1; i <= 1; i++) place(list, new THREE.CylinderGeometry(0.028, 0.028, 0.11, 7), 0x8a5a3a, [i * 0.085, 1.4, 0.23], [0.2, 0, 0]);
      place(list, new THREE.CylinderGeometry(0.04, 0.04, 0.12, 7), 0xff8a3a, [0.27 * d.sx, 1.26, -0.11], [0, 0, 0.2]);
      break;
    }
    case 'omen': { // 幽影：胸口绷带 + 蓝色能量裂纹 + 背后披风破布
      for (let i = 0; i < 3; i++) place(list, new THREE.BoxGeometry(0.27 * d.sx, 0.035, 0.03), 0x2a3554, [0, 1.25 + i * 0.065, -0.142 * d.sz], [0.02, 0, i % 2 ? 0.12 : -0.1]);
      place(glow, new THREE.BoxGeometry(0.14 * d.sx, 0.02, 0.02), 0x4fc3ff, [0, 1.33, -0.158 * d.sz]);
      place(glow, new THREE.BoxGeometry(0.02, 0.12, 0.02), 0x4fc3ff, [0.03, 1.3, -0.158 * d.sz], [0, 0, -0.35]);
      for (let i = -1; i <= 1; i++) place(list, new THREE.BoxGeometry(0.07, 0.34 + (i === 0 ? 0.12 : 0), 0.035), 0x1b243b, [i * 0.11, 0.5, 0.15], [0.16, 0, i * 0.08]);
      break;
    }
    case 'viper': { // 蝰蛇：背后毒液罐 + 绿色导管 + 腰带试管
      place(list, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), 0x2a3a2e, [0, 1.3, 0.225]);
      place(glow, new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10), 0xa8e03a, [0, 1.3, 0.235], [0, 0, 0], [1, 1, 0.5]);
      place(list, new THREE.CylinderGeometry(0.02, 0.02, 0.38, 6), 0x4a5a3a, [0.1, 1.17, 0.19], [0.5, 0, 0.15]);
      for (let i = -1; i <= 1; i++) place(glow, new THREE.CylinderGeometry(0.018, 0.018, 0.11, 6), 0xa8e03a, [-0.13 + i * 0.045, 0.96, -0.14]);
      break;
    }
    case 'astra': { // 星礈：悬浮金色星体 + 大金领 + 飘带
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        place(glow, new THREE.OctahedronGeometry(0.045, 0), 0xf2c14e, [Math.sin(a) * 0.36, 1.38 + Math.sin(i * 1.7) * 0.16, 0.12 + Math.cos(a) * 0.22], [0, 0, a]);
        place(list, new THREE.TorusGeometry(0.06, 0.008, 4, 10), 0xf2c14e, [Math.sin(a) * 0.36, 1.38 + Math.sin(i * 1.7) * 0.16, 0.12 + Math.cos(a) * 0.22], [Math.PI / 2, 0, 0]);
      }
      place(list, new THREE.CylinderGeometry(0.14, 0.2, 0.13, 12, 1, true), 0xf2c14e, [0, 1.5, 0.02], [0.04, 0, 0], [1.15, 1, 0.92]);
      place(list, new THREE.BoxGeometry(0.07, 0.62, 0.03), 0xf2c14e, [-0.19, 0.76, 0.1], [0.1, 0, 0.22]);
      place(list, new THREE.BoxGeometry(0.05, 0.52, 0.03), 0xf2c14e, [0.19, 0.8, 0.1], [0.1, 0, -0.22]);
      break;
    }
    case 'harbor': { // 海神：右腕/左腕水石护腕 + 腰侧水壶
      place(glow, new THREE.SphereGeometry(0.055, 8, 6), 0x5fd0ff, [-0.16 * d.sx, 1.25, -0.15 * d.sz]);
      place(list, new THREE.TorusGeometry(0.065, 0.016, 6, 12), 0xd6b06a, [-0.16 * d.sx, 1.25, -0.15 * d.sz]);
      place(list, new THREE.CylinderGeometry(0.06, 0.07, 0.18, 8), 0x2a4a44, [0.19, 1.0, 0.06]);
      place(list, new THREE.TorusGeometry(0.15, 0.035, 6, 12), 0x5fd0ff, [0.19, 1.1, 0.06], [Math.PI / 2, 0, 0], [0.6, 1, 0.6]);
      break;
    }
    case 'clove': { // 暮蝶：背后蝴蝶翼饰 + 蝴蝶发夹 + 短裙
      for (const sx of [-1, 1]) {
        place(glow, new THREE.BoxGeometry(0.19, 0.24, 0.016), 0xff9bd2, [sx * 0.2, 1.31, 0.21], [0.25, sx * -0.35, sx * 0.42]);
        place(glow, new THREE.BoxGeometry(0.14, 0.17, 0.016), 0xc06cff, [sx * 0.26, 1.15, 0.2], [0.25, sx * -0.3, sx * -0.35]);
      }
      place(list, new THREE.BoxGeometry(0.105, 0.05, 0.03), 0xff9bd2, [0.11, 1.78, -0.075], [0.1, 0, -0.5]);
      place(list, new THREE.BoxGeometry(0.02, 0.045, 0.03), 0xc06cff, [0.11, 1.78, -0.08], [0.1, 0, 0]);
      break;
    }
    case 'miks': { // 迷核：橙色兜帽由 collar 处理 + 颈挂耳机 + 左手腕音波装置 + 项链
      place(list, new THREE.TorusGeometry(0.155, 0.028, 6, 14), 0x1e2230, [0, 1.47, 0.015], [Math.PI / 2, 0, 0], [1.03, 1, 0.9]);
      place(list, new THREE.CylinderGeometry(0.062, 0.062, 0.05, 12), 0x2a3040, [-0.165, 1.44, -0.015], [0, 0, Math.PI / 2]);
      place(list, new THREE.CylinderGeometry(0.062, 0.062, 0.05, 12), 0x2a3040, [0.165, 1.44, -0.015], [0, 0, Math.PI / 2]);
      place(glow, new THREE.TorusGeometry(0.04, 0.012, 5, 12), 0x4fd0c0, [-0.195, 1.44, -0.015], [0, Math.PI / 2, 0]);
      place(list, new THREE.TorusGeometry(0.065, 0.012, 5, 12), 0xe8c878, [0, 1.41, -0.125], [0.35, 0, 0]);
      place(glow, new THREE.OctahedronGeometry(0.03, 0), 0x4fd0c0, [0, 1.345, -0.155]);
      break;
    }
    case 'sage': { // 贤者：背后玉球 + 发簪 + 腰侧衣结
      place(list, new THREE.SphereGeometry(0.082, 10, 8), 0x2fb8ae, [0, 1.3, 0.26]);
      place(list, new THREE.TorusGeometry(0.098, 0.018, 6, 14), 0xe8f4f2, [0, 1.3, 0.26], [0, 0, 0]);
      place(glow, new THREE.SphereGeometry(0.05, 8, 6), 0x5fe8d8, [-0.16, 1.0, -0.14]);
      place(list, new THREE.TorusGeometry(0.045, 0.012, 5, 10), 0x2fb8ae, [-0.16, 1.0, -0.14], [Math.PI / 2, 0, 0]);
      place(list, new THREE.BoxGeometry(0.08, 0.36, 0.025), 0x2fb8ae, [0.17, 0.8, 0.1], [0.1, 0, -0.16]);
      break;
    }
    case 'cypher': { // 零：宽檐帽由头部处理 + 胸口摄像头 + 腰间设备
      place(list, new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), 0x2a3038, [0, 1.27, -0.16 * d.sz], [Math.PI / 2, 0, 0]);
      place(glow, new THREE.TorusGeometry(0.042, 0.01, 5, 12), 0x4fc3ff, [0, 1.27, -0.195 * d.sz]);
      place(list, new THREE.BoxGeometry(0.11, 0.14, 0.06), 0x3a4a5a, [0.17, 0.97, 0.02], [0, -0.2, 0]);
      place(glow, new THREE.BoxGeometry(0.03, 0.03, 0.016), 0x4fc3ff, [0.17, 0.99, 0.052]);
      break;
    }
    case 'killjoy': { // 奇乐：背后装置背包 + 腰间小炮塔零件 + 绿色挂饰
      place(list, new THREE.BoxGeometry(0.28, 0.28, 0.14), 0x2e3a32, [0, 1.24, 0.21]);
      place(list, new THREE.BoxGeometry(0.16, 0.07, 0.025), 0x6fe0c0, [0, 1.3, 0.285]);
      place(list, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 7), 0x3a4a40, [0.12, 1.45, 0.24], [0.1, 0, 0]);
      place(glow, new THREE.SphereGeometry(0.03, 6, 5), 0x6fe0c0, [0.12, 1.67, 0.22]);
      place(list, new THREE.BoxGeometry(0.1, 0.1, 0.07), 0x3a4a40, [-0.17, 0.95, -0.06], [0, 0, 0.2]);
      place(list, new THREE.CylinderGeometry(0.022, 0.022, 0.1, 6), 0x6fe0c0, [-0.19, 1.02, -0.06], [0, 0, 0.1]);
      break;
    }
    case 'chamber': { // 尚勃勒：背后狙击枪箱 + 金表 + 金线马甲
      place(list, new THREE.BoxGeometry(0.09, 0.74, 0.16), 0x24262e, [-0.11, 1.2, 0.24], [0.15, 0.1, 0.35]);
      place(list, new THREE.BoxGeometry(0.1, 0.12, 0.17), 0x3a3c46, [-0.11, 1.52, 0.19], [0.15, 0.1, 0.35]);
      place(list, new THREE.BoxGeometry(0.1, 0.05, 0.17), st.gold ?? GOLD, [-0.11, 1.32, 0.23], [0.15, 0.1, 0.35]);
      place(list, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 10), st.gold ?? GOLD, [-0.15, 1.0, -0.12], [0, 0, 0]);
      place(list, new THREE.BoxGeometry(0.03, 0.26, 0.03), st.gold ?? GOLD, [0, 1.3, -0.168 * d.sz]);
      break;
    }
    case 'deadlock': { // 钢锁：右臂大型网捕器（手臂构建中处理）+ 背部缆线包
      place(list, new THREE.BoxGeometry(0.26, 0.24, 0.1), 0x2c303c, [0, 1.28, 0.2]);
      place(glow, new THREE.BoxGeometry(0.14, 0.02, 0.02), 0xd6d6e0, [0, 1.32, 0.255]);
      place(list, new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), 0x5a6070, [-0.14, 1.18, 0.17], [0.4, 0, 0.2]);
      break;
    }
    case 'vyse': { // 维斯：金属荆棘玫瑰 + 肩甲尖刺
      place(list, new THREE.TorusGeometry(0.075, 0.02, 6, 5), 0xc06cff, [-0.14, 0.99, -0.15], [0.2, 0, 0.5]);
      place(list, new THREE.TorusGeometry(0.045, 0.014, 5, 5), 0xe0b0ff, [-0.14, 0.99, -0.165], [0.2, 0, 0.8]);
      for (const sx of [-1, 1]) {
        place(list, new THREE.ConeGeometry(0.045, 0.22, 5), 0xcfc6e8, [sx * 0.3 * d.sx, 1.57, 0.03], [0, 0, sx * -0.45]);
        place(list, new THREE.ConeGeometry(0.032, 0.15, 5), 0xc06cff, [sx * 0.33 * d.sx, 1.47, 0.05], [0, 0, sx * -0.9]);
      }
      place(list, new THREE.BoxGeometry(0.08, 0.56, 0.035), 0x4a2f7a, [0.16, 0.78, 0.12], [0.12, 0, -0.15]);
      break;
    }
    case 'veto': { // 禁灭：左臂变异发光（手臂构建中处理）+ 金链 + 项圈
      place(list, new THREE.TorusGeometry(0.075, 0.013, 5, 12), 0xd6b06a, [0, 1.43, -0.115 * d.sz], [0.5, 0, 0]);
      place(list, new THREE.BoxGeometry(0.06, 0.05, 0.025), 0xd6b06a, [0, 1.36, -0.145 * d.sz]);
      place(list, new THREE.BoxGeometry(0.07, 0.09, 0.055), 0x2a3038, [0.17, 0.96, -0.1], [0, 0, -0.2]);
      break;
    }
    default: break;
  }
  void teamColor;
}

// ─────────── 头发 / 头饰 / 面部 ───────────
function faceEyes(list, glow, c, st, eyePos = 1.656, eyeZ = -0.131, eyeColor) {
  const col = eyeColor ?? st.eye ?? 0x2a3442;
  const dark = 0x100e12;
  // S16.66：眼睛改回真人比例（原 5.4cm 大眼像动漫贴片）；白眼球/虹膜/瞳孔/上眼睑/眉分层
  for (const sx of [-1, 1]) {
    const ex = sx * 0.047;
    place(list, new THREE.SphereGeometry(0.019, 14, 10), 0xf1ede6, [ex, eyePos, eyeZ], [0, 0, 0], [1.0, 0.5, 0.30]);
    place(list, new THREE.SphereGeometry(0.0108, 12, 8), col, [ex, eyePos - 0.0005, eyeZ - 0.0055], [0, 0, 0], [1, 1.05, 0.32]);
    place(list, new THREE.SphereGeometry(0.0052, 10, 6), dark, [ex, eyePos - 0.0005, eyeZ - 0.0085], [0, 0, 0], [1, 1, 0.35]);
    place(list, new THREE.SphereGeometry(0.0018, 6, 4), 0xffffff, [ex - sx * 0.0035, eyePos + 0.003, eyeZ - 0.0102], [0, 0, 0], [1, 1, 0.4]);
    // 上眼睑/睫毛线
    place(list, new THREE.BoxGeometry(0.042, 0.0055, 0.011), 0x1c1518, [ex, eyePos + 0.0105, eyeZ - 0.0065], [0.12, 0, sx * -0.06], [1, 1, 1]);
    // 眉毛
    place(list, new THREE.BoxGeometry(0.046, 0.0085, 0.012), (st.hairColor ?? c.hair) === 0xe8eef6 ? 0x707884 : 0x221a16, [ex + sx * 0.003, eyePos + 0.031, eyeZ - 0.003], [0.08, 0, sx * -0.13], [1, 1, 1]);
  }
  // 鼻梁 + 鼻头（球体代替尖锥）+ 人中阴影
  const skin = c.skin;
  place(list, new THREE.SphereGeometry(0.0105, 10, 8), skin, [0, eyePos - 0.008, eyeZ - 0.008], [0, 0, 0], [0.85, 1.7, 0.9]);
  place(list, new THREE.SphereGeometry(0.0155, 12, 10), skin, [0, eyePos - 0.034, eyeZ - 0.014], [0, 0, 0], [0.82, 1.0, 0.95]);
  place(list, new THREE.SphereGeometry(0.0072, 8, 6), skin, [-0.012, eyePos - 0.036, eyeZ - 0.010], [0, 0, 0], [1, 0.7, 0.8]);
  place(list, new THREE.SphereGeometry(0.0072, 8, 6), skin, [0.012, eyePos - 0.036, eyeZ - 0.010], [0, 0, 0], [1, 0.7, 0.8]);
  // 嘴唇：上下两层，宽度收窄
  place(list, new THREE.SphereGeometry(0.022, 10, 6), 0x9c5a54, [0, eyePos - 0.078, eyeZ - 0.001], [0, 0, 0], [1.05, 0.30, 0.42]);
  place(list, new THREE.SphereGeometry(0.019, 10, 6), 0xb46c64, [0, eyePos - 0.083, eyeZ - 0.002], [0, 0, 0], [1.0, 0.34, 0.40]);
}

function hairBangs(list, color, opts = {}) {
  // S16.66：整片弧形刘海打底 + 长短错落的发梢；整体前移 2~3cm 离开额头皮肤（旧版半嵌在脸里只露出几个圆球）
  const n = opts.n ?? 4, w = opts.w ?? 0.07, y = opts.y ?? 1.75, z = opts.z ?? -0.130;
  const h = opts.h ?? 0.085, flip = opts.flip ?? 0.45;
  // 打底发片：从头顶发际线向前额压下来的一片连续弧面
  place(list, new THREE.SphereGeometry(0.105, 18, 12), color, [0, y + 0.018, z + 0.030], [0.30, 0, 0], [1.22, 0.56, 0.54]);
  // 发梢：横向错开、长短交替，彼此叠压成连续一片
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1) - 0.5;
    const len = h * (0.86 + (i % 2 ? 0.20 : 0) + Math.abs(t) * 0.10);
    place(list, new THREE.SphereGeometry(0.05, 12, 9), color,
      [t * 0.19, y - len * 0.30 - Math.abs(t) * 0.012, z + 0.002 + Math.abs(t) * 0.022],
      [0.18, -t * 0.55, t * flip],
      [Math.max(0.55, w / 0.05 * 0.74), len / 0.085 * 0.82, 0.60]);
  }
}

function hairBase(list, c, hairColor, scale = 1) {
  // S16.66：旧发帽球（r.148 @ z.02）正面会包住整张脸和眼睛，角色看起来像一颗黏土头；
  // 现在只包头顶 + 后脑，额前留给各发型的刘海/发际线组件，脸完整露出来。
  place(list, new THREE.SphereGeometry(0.148, 16, 12), hairColor, [0, 1.705, 0.045], [0.06, 0, 0], [0.99 * scale, 0.92, 1.0 * scale]);
  place(list, new THREE.SphereGeometry(0.11, 14, 10), hairColor, [0, 1.60, 0.085], [0, 0, 0], [1.08 * scale, 1.08, 0.8 * scale]);
  // 两侧鬓角过渡，避免额头两侧露头皮边
  place(list, new THREE.SphereGeometry(0.05, 10, 8), hairColor, [-0.112, 1.705, -0.035], [0.05, 0, 0.12], [0.56, 1.12, 0.85]);
  place(list, new THREE.SphereGeometry(0.05, 10, 8), hairColor, [0.112, 1.705, -0.035], [0.05, 0, -0.12], [0.56, 1.12, 0.85]);
  // 发际线：一条贴合额头的弧形发带（替代 5 颗独立圆球，避免正面看像一排牙齿）
  place(list, new THREE.SphereGeometry(0.115, 16, 10), hairColor, [0, 1.752, -0.040], [0.34, 0, 0], [0.94, 0.40, 0.62]);
}

function buildHead(list, glow, c, st, d) {
  const skin = c.skin, hair = st.hairColor ?? c.hair, accent = c.accent;
  const h = st.hair;
  // 脖子 + 头 + 下颌
  place(list, new THREE.CylinderGeometry(0.056, 0.072, 0.135, 14), skin, [0, 1.505, 0.008], [0.06, 0, 0]);
  // 颅骨 + 下颌 + 颧骨 + 下巴：多球体融合成有下颌角的头型（原来只有一颗蛋 + 一颗下巴球）
  place(list, new THREE.SphereGeometry(0.136, 20, 14), skin, [0, 1.648, -0.004], [0, 0, 0], [0.93, 1.06, 0.97]);
  place(list, new THREE.SphereGeometry(0.086, 16, 12), skin, [0, 1.575, -0.042], [0, 0, 0], [0.98, 0.80, 0.90]);
  place(list, new THREE.SphereGeometry(0.048, 12, 10), skin, [0, 1.548, -0.098], [0, 0, 0], [1.02, 0.82, 0.72]);
  for (const sx of [-1, 1]) {
    place(list, new THREE.SphereGeometry(0.042, 12, 9), skin, [sx * 0.078, 1.612, -0.075], [0, 0, 0], [0.92, 0.78, 0.8]);
    // 耳朵：缩小并后移，只留耳廓轮廓
    place(list, new THREE.SphereGeometry(0.028, 10, 8), skin, [sx * 0.122, 1.642, 0.006], [0, sx * -0.2, 0], [0.34, 0.95, 0.62]);
    place(list, new THREE.SphereGeometry(0.016, 8, 6), 0xb8886a, [sx * 0.130, 1.642, 0.001], [0, sx * -0.2, 0], [0.3, 0.8, 0.5]);
  }

  // 机器人 / 全脸面罩
  if (h === 'robot') {
    place(list, new THREE.BoxGeometry(0.235, 0.22, 0.225), st.topColor ?? 0x3b4566, [0, 1.665, 0.0]);
    place(list, new THREE.BoxGeometry(0.2, 0.085, 0.03), 0x10141c, [0, 1.675, -0.118]);
    place(glow, new THREE.BoxGeometry(0.15, 0.022, 0.02), 0x4fc3ff, [0, 1.676, -0.132]);
    place(glow, new THREE.BoxGeometry(0.018, 0.04, 0.02), 0x4fc3ff, [-0.05, 1.676, -0.132]);
    place(glow, new THREE.BoxGeometry(0.018, 0.04, 0.02), 0x4fc3ff, [0.05, 1.676, -0.132]);
    place(list, new THREE.BoxGeometry(0.14, 0.05, 0.06), 0x2a3352, [0, 1.585, -0.11]);
    place(list, new THREE.BoxGeometry(0.05, 0.16, 0.16), 0x4c5878, [0, 1.8, 0.02]);
    place(list, new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), 0x8a93a6, [-0.13, 1.67, 0.0], [0, 0, 0.2]);
    place(list, new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), 0x8a93a6, [0.13, 1.67, 0.0], [0, 0, -0.2]);
    faceBeard(list, c, st, 0, false);
    return;
  }
  if (h === 'vyseMask') {
    // 维斯：银紫金属面具 + 荆棘王冠 + 发光眼缝
    place(list, new THREE.SphereGeometry(0.15, 11, 8), st.maskColor ?? 0xcfc6e8, [0, 1.655, 0.0], [0, 0, 0], [0.94, 1.1, 0.98]);
    place(list, new THREE.BoxGeometry(0.205, 0.075, 0.035), 0x2a2038, [0, 1.662, -0.132]);
    place(glow, new THREE.BoxGeometry(0.07, 0.018, 0.02), 0xff5ad0, [-0.055, 1.664, -0.15], [0, 0, 0.14]);
    place(glow, new THREE.BoxGeometry(0.07, 0.018, 0.02), 0xff5ad0, [0.055, 1.664, -0.15], [0, 0, -0.14]);
    place(list, new THREE.BoxGeometry(0.035, 0.14, 0.05), 0x8a7ab0, [0, 1.57, -0.12]);
    for (let i = -2; i <= 2; i++) {
      const len = i === 0 ? 0.3 : (Math.abs(i) === 1 ? 0.22 : 0.14);
      place(list, new THREE.ConeGeometry(0.03, len, 5), 0xcfc6e8, [i * 0.068, 1.84 + (Math.abs(i) < 2 ? 0.02 : 0), 0.015], [-0.1, 0, i * 0.22]);
    }
    place(list, new THREE.TorusGeometry(0.145, 0.02, 5, 14), 0x7a5fb0, [0, 1.77, 0.01], [Math.PI / 2, 0, 0], [1, 0.95, 1]);
    faceBeard(list, c, st, 0, false);
    return;
  }

  // 有脸角色
  faceEyes(list, glow, c, st, 1.652, -0.128, st.eye);

  // 各发型
  if (h === 'buns') {
    hairBase(list, c, hair, 0.98);
    place(list, new THREE.SphereGeometry(0.052, 14, 10), hair, [-0.078, 1.838, 0.052], [0, 0, 0], [1, 1.08, 1]);
    place(list, new THREE.SphereGeometry(0.052, 14, 10), hair, [0.078, 1.838, 0.052], [0, 0, 0], [1, 1.08, 1]);
    place(list, new THREE.TorusGeometry(0.032, 0.011, 8, 14), 0x2c9aa0, [-0.076, 1.798, 0.052], [Math.PI / 2, 0, 0.12]);
    place(list, new THREE.TorusGeometry(0.032, 0.011, 8, 14), 0x2c9aa0, [0.076, 1.798, 0.052], [Math.PI / 2, 0, -0.12]);
    hairBangs(list, hair, { n: 4, w: 0.064, h: 0.075, flip: 0.55 });
    place(list, new THREE.BoxGeometry(0.055, 0.2, 0.05), hair, [-0.12, 1.63, -0.045], [0.05, 0, 0.1]);
    place(list, new THREE.BoxGeometry(0.055, 0.16, 0.05), hair, [0.12, 1.65, -0.04], [0.05, 0, -0.1]);
  } else if (h === 'ponytail') {
    hairBase(list, c, hair, 0.97);
    // 中分刘海
    place(list, new THREE.BoxGeometry(0.1, 0.085, 0.055), hair, [-0.062, 1.74, -0.102], [0.1, 0.2, 0.18]);
    place(list, new THREE.BoxGeometry(0.1, 0.085, 0.055), hair, [0.062, 1.74, -0.102], [0.1, -0.2, -0.18]);
    place(list, new THREE.SphereGeometry(0.07, 9, 7), hair, [0, 1.79, 0.095], [0, 0, 0], [1, 0.95, 1]);
    place(list, new THREE.TorusGeometry(0.056, 0.018, 6, 10), st.hairPin ?? accent, [0, 1.765, 0.1], [1.2, 0, 0]);
    place(list, new THREE.CapsuleGeometry(0.05, 0.38, 4, 8), hair, [0, 1.5, 0.215], [0.16, 0, 0], [1, 1, 0.82]);
    place(list, new THREE.CapsuleGeometry(0.032, 0.22, 4, 6), hair, [0.03, 1.25, 0.255], [0.24, 0, 0.1], [1, 1, 0.8]);
    place(list, new THREE.BoxGeometry(0.04, 0.34, 0.045), hair, [-0.125, 1.58, -0.045], [0.03, 0, 0.06]);
    place(list, new THREE.BoxGeometry(0.04, 0.28, 0.045), hair, [0.125, 1.6, -0.045], [0.03, 0, -0.06]);
  } else if (h === 'swept') {
    hairBase(list, c, hair, 1.02);
    place(list, new THREE.SphereGeometry(0.135, 11, 8), hair, [0, 1.77, 0.045], [0.15, 0, 0], [1.02, 0.78, 1.06]);
    place(list, new THREE.BoxGeometry(0.25, 0.1, 0.15), hair, [0.03, 1.81, -0.04], [0.22, 0, -0.18]);
    place(list, new THREE.BoxGeometry(0.12, 0.3, 0.06), hair, [-0.125, 1.62, -0.03], [0.04, 0, 0.08]);
    place(list, new THREE.BoxGeometry(0.1, 0.25, 0.06), hair, [0.125, 1.64, -0.02], [0.04, 0, -0.06]);
    place(list, new THREE.CapsuleGeometry(0.055, 0.28, 4, 7), hair, [0, 1.5, 0.2], [0.2, 0, 0], [1.2, 1, 0.7]);
    // 机械义眼（右眼）
    place(glow, new THREE.TorusGeometry(0.032, 0.01, 5, 12), 0x6fd0ff, [0.052, 1.652, -0.143]);
    place(glow, new THREE.SphereGeometry(0.014, 6, 4), 0x9fe4ff, [0.052, 1.652, -0.146]);
  } else if (h === 'sweptShort') {
    hairBase(list, c, hair, 1.0);
    place(list, new THREE.SphereGeometry(0.135, 10, 7), hair, [0, 1.78, 0.03], [0.1, 0, 0], [1.0, 0.72, 1.05]);
    place(list, new THREE.BoxGeometry(0.24, 0.075, 0.13), hair, [0.02, 1.81, -0.035], [0.18, 0, -0.12]);
  } else if (h === 'fade') {
    hairBase(list, c, hair, 0.99);
    // 渐变短发：顶部蓬松 + 两侧贴头
    place(list, new THREE.SphereGeometry(0.125, 10, 7), hair, [0, 1.795, -0.01], [0.08, 0, 0], [1.05, 0.62, 1.08]);
    place(list, new THREE.BoxGeometry(0.22, 0.08, 0.13), hair, [0, 1.805, -0.06], [0.3, 0, 0]);
    place(list, new THREE.BoxGeometry(0.025, 0.1, 0.12), hair, [-0.137, 1.69, 0.0], [0, 0, 0.05]);
    place(list, new THREE.BoxGeometry(0.025, 0.1, 0.12), hair, [0.137, 1.69, 0.0], [0, 0, -0.05]);
  } else if (h === 'long' || h === 'longStreak' || h === 'longBangs' || h === 'deadlock' || h === 'viper' || h === 'chamber') {
    const isHush = h === 'longBangs', isDead = h === 'deadlock', isViper = h === 'viper', isChamb = h === 'chamber';
    if (h === 'longStreak') {
      hairBase(list, c, hair, 0.98);
      // 银白挑染前发
      place(list, new THREE.BoxGeometry(0.075, 0.11, 0.055), st.hairStreak ?? 0xcfd3e8, [0.075, 1.735, -0.1], [0.1, -0.2, -0.25]);
      place(list, new THREE.BoxGeometry(0.06, 0.085, 0.05), hair, [-0.07, 1.74, -0.102], [0.1, 0.2, 0.2]);
      place(list, new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), hair, [0, 1.46, 0.18], [0.14, 0, 0], [1.15, 1, 0.68]);
      place(list, new THREE.BoxGeometry(0.065, 0.28, 0.055), hair, [-0.12, 1.58, -0.045], [0.03, 0, 0.08]);
      place(list, new THREE.BoxGeometry(0.065, 0.34, 0.055), st.hairStreak ?? 0xcfd3e8, [0.12, 1.55, -0.04], [0.03, 0, -0.08]);
    } else if (isChamb) {
      hairBase(list, c, hair, 1.0);
      place(list, new THREE.SphereGeometry(0.135, 10, 8), hair, [0.015, 1.78, 0.03], [0.16, 0, 0], [1.02, 0.78, 1.06]);
      place(list, new THREE.BoxGeometry(0.24, 0.085, 0.14), hair, [0.025, 1.81, -0.045], [0.2, 0, -0.14]);
      place(list, new THREE.BoxGeometry(0.075, 0.1, 0.05), hair, [-0.105, 1.71, -0.085], [0.05, 0.15, 0.15]);
      // 细框眼镜
      place(list, new THREE.BoxGeometry(0.075, 0.045, 0.018), 0x1c1c22, [-0.055, 1.652, -0.134]);
      place(list, new THREE.BoxGeometry(0.075, 0.045, 0.018), 0x1c1c22, [0.055, 1.652, -0.134]);
      place(list, new THREE.BoxGeometry(0.025, 0.012, 0.015), 0x1c1c22, [0, 1.656, -0.136]);
    } else if (isHush) {
      hairBase(list, c, hair, 1.0);
      // 姬发式齐刘海 + 超长直发（发尾渐变粉紫）
      place(list, new THREE.BoxGeometry(0.235, 0.085, 0.04), hair, [0, 1.742, -0.118], [0.08, 0, 0]);
      place(list, new THREE.BoxGeometry(0.055, 0.16, 0.04), hair, [-0.11, 1.66, -0.108], [0.04, 0.08, 0.06]);
      place(list, new THREE.BoxGeometry(0.055, 0.16, 0.04), hair, [0.11, 1.66, -0.108], [0.04, -0.08, -0.06]);
      place(list, new THREE.CapsuleGeometry(0.095, 0.5, 4, 9), hair, [0, 1.36, 0.19], [0.08, 0, 0], [1.25, 1, 0.62]);
      place(list, new THREE.CapsuleGeometry(0.06, 0.38, 4, 8), hair, [-0.14, 1.2, 0.12], [0.06, 0, 0.06], [1, 1, 0.7]);
      place(list, new THREE.CapsuleGeometry(0.06, 0.38, 4, 8), hair, [0.14, 1.2, 0.12], [0.06, 0, -0.06], [1, 1, 0.7]);
      const tips = st.hairTips ?? 0xff9bd2;
      place(list, new THREE.CapsuleGeometry(0.085, 0.22, 4, 8), tips, [0, 1.02, 0.225], [0.05, 0, 0], [1.2, 1, 0.55]);
      place(list, new THREE.CapsuleGeometry(0.05, 0.2, 4, 6), tips, [-0.15, 0.95, 0.15], [0.05, 0, 0.05], [1, 1, 0.6]);
      place(list, new THREE.CapsuleGeometry(0.05, 0.2, 4, 6), tips, [0.15, 0.95, 0.15], [0.05, 0, -0.05], [1, 1, 0.6]);
    } else {
      hairBase(list, c, hair, 0.98);
      if (isViper) {
        // 蝰蛇：黑色长直发 + 齐刘海 + 绿色呼吸面罩
        place(list, new THREE.BoxGeometry(0.21, 0.075, 0.045), hair, [0, 1.74, -0.112], [0.06, 0, 0]);
        place(list, new THREE.CapsuleGeometry(0.08, 0.36, 4, 8), hair, [0, 1.46, 0.155], [0.14, 0, 0], [1.2, 1, 0.65]);
        place(list, new THREE.BoxGeometry(0.055, 0.24, 0.045), hair, [-0.122, 1.6, -0.04], [0.02, 0, 0.06]);
        place(list, new THREE.BoxGeometry(0.055, 0.24, 0.045), hair, [0.122, 1.6, -0.04], [0.02, 0, -0.06]);
        // 面罩
        place(list, new THREE.BoxGeometry(0.18, 0.075, 0.04), 0x1c2822, [0, 1.61, -0.125]);
        place(list, new THREE.CylinderGeometry(0.045, 0.055, 0.07, 8), 0x2a3a30, [0, 1.595, -0.15], [Math.PI / 2, 0, 0]);
        place(glow, new THREE.BoxGeometry(0.065, 0.014, 0.02), 0xa8e03a, [-0.055, 1.657, -0.145], [0, 0, 0.1]);
        place(glow, new THREE.BoxGeometry(0.065, 0.014, 0.02), 0xa8e03a, [0.055, 1.657, -0.145], [0, 0, -0.1]);
      } else if (isDead) {
        // 钢锁：金色高马尾 + 侧分刘海 + 耳麦
        place(list, new THREE.SphereGeometry(0.07, 9, 7), hair, [0, 1.82, 0.095], [0, 0, 0], [1, 0.9, 1]);
        place(list, new THREE.CapsuleGeometry(0.052, 0.32, 4, 8), hair, [0.02, 1.56, 0.23], [0.16, 0, 0.06], [1, 1, 0.8]);
        place(list, new THREE.BoxGeometry(0.09, 0.08, 0.055), hair, [-0.055, 1.74, -0.1], [0.1, 0.2, 0.22]);
        place(list, new THREE.BoxGeometry(0.085, 0.08, 0.055), hair, [0.065, 1.74, -0.1], [0.1, -0.2, -0.22]);
        place(list, new THREE.TorusGeometry(0.04, 0.012, 5, 10), 0x3a5a78, [-0.13, 1.64, 0.0], [0, Math.PI / 2, 0]);
        place(glow, new THREE.BoxGeometry(0.012, 0.07, 0.012), 0x9fe4ff, [-0.16, 1.58, -0.04], [0.2, 0, 0]);
      } else {
        hairBangs(list, hair, { n: 3, w: 0.075, h: 0.095, flip: 0.5 });
        place(list, new THREE.CapsuleGeometry(0.075, 0.34, 4, 8), hair, [0, 1.46, 0.175], [0.14, 0, 0], [1.15, 1, 0.68]);
        place(list, new THREE.BoxGeometry(0.06, 0.25, 0.05), hair, [-0.12, 1.6, -0.045], [0.03, 0, 0.08]);
        place(list, new THREE.BoxGeometry(0.06, 0.25, 0.05), hair, [0.12, 1.6, -0.045], [0.03, 0, -0.08]);
      }
    }
  } else if (h === 'spiky') {
    hairBase(list, c, hair, 0.99);
    // 夜露：向上竖起的蓝色刺发
    for (let i = 0; i < 7; i++) {
      const x = -0.13 + i * 0.043, len = 0.16 + (i % 3) * 0.05;
      place(list, new THREE.ConeGeometry(0.045, len, 5), hair, [x, 1.85 + (i % 2) * 0.02, 0.02 + ((i % 3) - 1) * 0.06], [-0.35 + (i % 2) * 0.2, 0, (i - 3) * 0.15]);
    }
    place(list, new THREE.BoxGeometry(0.07, 0.11, 0.055), hair, [0.07, 1.735, -0.1], [0.1, -0.15, -0.28]);
    place(list, new THREE.BoxGeometry(0.07, 0.1, 0.055), hair, [-0.075, 1.74, -0.1], [0.1, 0.15, 0.25]);
  } else if (h === 'twintails') {
    hairBase(list, c, hair, 0.98);
    const scr = st.hairStreak ?? 0xffd23f;
    // 双马尾：从两侧高束点垂下长发，黄色挑染
    for (const sx of [-1, 1]) {
      place(list, new THREE.SphereGeometry(0.05, 8, 6), hair, [sx * 0.135, 1.8, 0.03], [0, 0, 0], [1, 0.9, 1]);
      place(list, new THREE.TorusGeometry(0.045, 0.014, 5, 10), scr, [sx * 0.15, 1.765, 0.035], [Math.PI / 2, 0, sx * 0.3]);
      place(list, new THREE.CapsuleGeometry(0.055, 0.38, 4, 8), hair, [sx * 0.205, 1.5, 0.08], [0.1, 0, sx * 0.26], [1, 1, 0.82]);
      place(list, new THREE.CapsuleGeometry(0.032, 0.26, 4, 6), scr, [sx * 0.26, 1.24, 0.11], [0.1, 0, sx * 0.32], [1, 1, 0.8]);
    }
    hairBangs(list, hair, { n: 4, w: 0.06, h: 0.085, flip: 0.5 });
    place(list, new THREE.BoxGeometry(0.04, 0.09, 0.05), scr, [0.075, 1.735, -0.1], [0.1, -0.15, -0.3]);
    // 闪电发带
    place(glow, new THREE.BoxGeometry(0.045, 0.1, 0.02), 0xffd23f, [-0.11, 1.77, -0.07], [0.1, 0, 0.35]);
  } else if (h === 'bob') {
    hairBase(list, c, hair, 1.0);
    // 漫画感波波头：两侧包脸 + 刘海 + 挑染
    place(list, new THREE.BoxGeometry(0.065, 0.21, 0.14), hair, [-0.135, 1.63, 0.0], [0.05, 0, 0.08]);
    place(list, new THREE.BoxGeometry(0.065, 0.21, 0.14), hair, [0.135, 1.63, 0.0], [0.05, 0, -0.08]);
    place(list, new THREE.SphereGeometry(0.125, 10, 8), hair, [0, 1.71, 0.06], [0, 0, 0], [1.15, 0.9, 0.9]);
    hairBangs(list, hair, { n: 4, w: 0.066, h: 0.095, flip: 0.5 });
    if (st.hairStreak) place(list, new THREE.BoxGeometry(0.05, 0.095, 0.05), st.hairStreak, [0.075, 1.732, -0.105], [0.1, -0.18, -0.25]);
    place(list, new THREE.BoxGeometry(0.045, 0.16, 0.055), hair, [0.14, 1.54, -0.01], [0.02, 0, -0.05]);
  } else if (h === 'shortSpike' || h === 'shortSpiky' || h === 'miks' || h === 'tejo' || h === 'veto' || h === 'harbor') {
    hairBase(list, c, hair, 1.0);
    if (h === 'shortSpike' || h === 'shortSpiky') {
      // 短刺发（霓虹/幻棱/盖可）
      for (let i = 0; i < 5; i++) {
        const x = -0.105 + i * 0.052;
        const col = (st.hairStreak && i === 4) ? st.hairStreak : hair;
        place(list, new THREE.ConeGeometry(0.042, 0.1 + (i % 2) * 0.03, 5), col, [x, 1.84, -0.02 + (i % 3) * 0.03], [-0.25, 0, (i - 2) * 0.15]);
      }
      if (st.hairStreak) place(list, new THREE.BoxGeometry(0.05, 0.085, 0.05), st.hairStreak, [0.07, 1.735, -0.105], [0.1, -0.15, -0.2]);
      place(list, new THREE.BoxGeometry(0.2, 0.055, 0.09), hair, [0, 1.77, -0.09], [0.25, 0, 0]);
    } else if (h === 'miks') {
      // 迷核：黑短发前刺 + 分束刘海
      place(list, new THREE.SphereGeometry(0.125, 10, 7), hair, [0, 1.795, 0.0], [0.08, 0, 0], [1.01, 0.66, 1.05]);
      for (let i = 0; i < 4; i++) {
        const x = -0.095 + i * 0.063;
        place(list, new THREE.ConeGeometry(0.038, 0.12, 5), hair, [x, 1.82, -0.085], [0.55, 0, (i - 1.5) * 0.15]);
      }
      place(list, new THREE.BoxGeometry(0.055, 0.12, 0.055), hair, [-0.12, 1.66, -0.04], [0.02, 0, 0.08]);
      // 亮色挑染
      place(list, new THREE.ConeGeometry(0.02, 0.11, 5), 0xd8d8c8, [0.055, 1.81, -0.105], [0.55, 0, -0.2]);
    } else if (h === 'tejo') {
      // 钛狐：黑发 + 银白前发挑染，向后梳
      place(list, new THREE.SphereGeometry(0.132, 10, 8), hair, [0, 1.79, 0.035], [0.1, 0, 0], [1.02, 0.74, 1.05]);
      place(list, new THREE.BoxGeometry(0.22, 0.085, 0.13), hair, [0.02, 1.82, -0.035], [0.24, 0, -0.1]);
      const streak = st.hairStreak ?? 0xd8d8dc;
      place(list, new THREE.BoxGeometry(0.065, 0.08, 0.06), streak, [-0.045, 1.79, -0.1], [0.3, 0.1, 0.15]);
      place(list, new THREE.BoxGeometry(0.05, 0.07, 0.055), streak, [0.095, 1.81, -0.06], [0.25, -0.1, -0.25]);
      // 黄色镜片墨镜
      place(list, new THREE.BoxGeometry(0.09, 0.052, 0.024), 0xf2c14e, [-0.055, 1.654, -0.135]);
      place(list, new THREE.BoxGeometry(0.09, 0.052, 0.024), 0xf2c14e, [0.055, 1.654, -0.135]);
      place(list, new THREE.BoxGeometry(0.025, 0.014, 0.02), 0x2a2a2a, [0, 1.658, -0.137]);
      place(list, new THREE.BoxGeometry(0.02, 0.014, 0.12), 0x2a2a2a, [-0.108, 1.655, -0.075]);
      place(list, new THREE.BoxGeometry(0.02, 0.014, 0.12), 0x2a2a2a, [0.108, 1.655, -0.075]);
    } else if (h === 'veto') {
      // 禁灭：贴头玉米辫（多条凸起发辫）
      for (let i = -2; i <= 2; i++) {
        place(list, new THREE.CapsuleGeometry(0.017, 0.19, 3, 5), hair, [i * 0.047, 1.78, 0.015], [1.35, 0, i * 0.08], [1, 1, 0.8]);
      }
      place(list, new THREE.BoxGeometry(0.2, 0.06, 0.08), hair, [0, 1.75, -0.095], [0.2, 0, 0]);
    } else if (h === 'harbor') {
      // 海神：棕色中长发 + 络腮胡
      place(list, new THREE.SphereGeometry(0.14, 10, 8), hair, [0, 1.76, 0.035], [0.12, 0, 0], [1.02, 0.82, 1.06]);
      hairBangs(list, hair, { n: 3, w: 0.075, h: 0.09, flip: 0.4 });
      place(list, new THREE.BoxGeometry(0.06, 0.19, 0.06), hair, [-0.125, 1.63, -0.045], [0.02, 0, 0.06]);
      place(list, new THREE.BoxGeometry(0.06, 0.19, 0.06), hair, [0.125, 1.63, -0.045], [0.02, 0, -0.06]);
    }
  } else if (h === 'beanie') {
    hairBase(list, c, hair, 0.99);
    const bc = st.beanie ?? 0xf2d24a;
    place(list, new THREE.CylinderGeometry(0.155, 0.17, 0.16, 14), bc, [0, 1.82, 0.015], [0.06, 0, 0], [1.02, 1, 1.05]);
    place(list, new THREE.SphereGeometry(0.152, 12, 8), bc, [0, 1.9, 0.02], [0, 0, 0], [1.03, 0.55, 1.05]);
    place(list, new THREE.TorusGeometry(0.158, 0.026, 6, 14), bc, [0, 1.765, 0.015], [Math.PI / 2, 0, 0], [1.02, 1, 1.04]);
    hairBangs(list, hair, { n: 4, w: 0.062, h: 0.08, y: 1.715, z: -0.11, flip: 0.5 });
    if (st.headphones) {
      // 雷兹：耳机
      place(list, new THREE.TorusGeometry(0.168, 0.022, 6, 14, Math.PI), 0x222831, [0, 1.79, 0.015], [0, 0, 0]);
      place(list, new THREE.CylinderGeometry(0.068, 0.068, 0.055, 12), 0x222831, [-0.165, 1.73, 0.015], [0, 0, Math.PI / 2]);
      place(list, new THREE.CylinderGeometry(0.068, 0.068, 0.055, 12), 0x222831, [0.165, 1.73, 0.015], [0, 0, Math.PI / 2]);
      place(list, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), st.headphones, [-0.17, 1.73, 0.015], [0, 0, Math.PI / 2]);
      place(list, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), st.headphones, [0.17, 1.73, 0.015], [0, 0, Math.PI / 2]);
    }
    if (st.glasses) {
      // 奇乐：圆框护目镜 + 绿色反光
      for (const sx of [-1, 1]) {
        place(list, new THREE.TorusGeometry(0.042, 0.012, 5, 12), 0x1c2426, [sx * 0.058, 1.652, -0.135]);
        place(glow, new THREE.CircleGeometry(0.036, 12), 0x6fe0c0, [sx * 0.058, 1.652, -0.138], [0, Math.PI, 0]);
      }
      place(list, new THREE.BoxGeometry(0.03, 0.014, 0.02), 0x1c2426, [0, 1.656, -0.136]);
    }
  } else if (h === 'beret') {
    hairBase(list, c, hair, 0.98);
    // S16.66：贝雷帽从「盖住整颗头的橙色大圆筒」改小并斜戴在头顶，鬓角短发收边
    const bc = st.beanie ?? 0xc65a2e;
    place(list, new THREE.CylinderGeometry(0.132, 0.158, 0.062, 20), bc, [0.018, 1.806, 0.012], [0.10, 0, 0.20], [1.02, 1, 1.04]);
    place(list, new THREE.SphereGeometry(0.132, 18, 10), bc, [0.018, 1.832, 0.012], [0, 0, 0.20], [1.02, 0.38, 1.04]);
    place(list, new THREE.TorusGeometry(0.136, 0.011, 8, 22), 0x9c4220, [0.018, 1.782, 0.012], [Math.PI / 2 + 0.10, 0, 0.20], [1.02, 1, 1.04]);
    place(list, new THREE.CylinderGeometry(0.017, 0.017, 0.04, 10), 0xffb347, [0.072, 1.862, 0.012], [0, 0, 0.2]);
    // 灰白鬓角 + 额前短碎发
    place(list, new THREE.SphereGeometry(0.036, 8, 6), 0x8a8378, [-0.116, 1.685, -0.035], [0, 0, 0.15], [0.4, 0.9, 0.7]);
    place(list, new THREE.SphereGeometry(0.036, 8, 6), 0x8a8378, [0.116, 1.685, -0.035], [0, 0, -0.15], [0.4, 0.9, 0.7]);
    hairBangs(list, hair, { n: 3, w: 0.065, h: 0.06, y: 1.745, z: -0.104, flip: 0.3 });
  } else if (h === 'astra') {
    hairBase(list, c, hair, 0.97);
    // 星礈：高发髻 + 金色头冠 + 金耳饰
    place(list, new THREE.SphereGeometry(0.085, 10, 8), hair, [0, 1.86, 0.04], [0, 0, 0], [1, 1.05, 1]);
    place(list, new THREE.TorusGeometry(0.075, 0.018, 6, 12), st.gold ?? GOLD, [0, 1.79, 0.035], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.19, 0.035, 0.045), st.gold ?? GOLD, [0, 1.78, -0.068], [0.12, 0, 0]);
    for (let i = -1; i <= 1; i++) place(glow, new THREE.OctahedronGeometry(0.026, 0), 0xf2c14e, [i * 0.07, 1.8 + (i === 0 ? 0.035 : 0), -0.085], [0, 0, 0]);
    place(list, new THREE.SphereGeometry(0.024, 6, 5), st.gold ?? GOLD, [-0.14, 1.57, -0.02]);
    place(list, new THREE.SphereGeometry(0.024, 6, 5), st.gold ?? GOLD, [0.14, 1.57, -0.02]);
    hairBangs(list, hair, { n: 3, w: 0.07, h: 0.07, y: 1.74, z: -0.105, flip: 0.5 });
  } else if (h === 'braid') {
    hairBase(list, c, hair, 1.0);
    hairBangs(list, hair, { n: 3, w: 0.078, h: 0.09, flip: 0.5 });
    place(list, new THREE.BoxGeometry(0.07, 0.13, 0.06), hair, [-0.125, 1.65, -0.045], [0, 0, 0.08]);
    place(list, new THREE.BoxGeometry(0.07, 0.13, 0.06), hair, [0.125, 1.65, -0.045], [0, 0, -0.08]);
    // 侧麻花辫（分段胶囊）
    for (let i = 0; i < 5; i++) {
      place(list, new THREE.SphereGeometry(0.048 - i * 0.004, 7, 6), hair, [0.145 + i * 0.01, 1.56 - i * 0.085, 0.055 + i * 0.015], [0, 0, i % 2 ? 0.4 : -0.4], [1, 1.15, 0.9]);
    }
    place(list, new THREE.TorusGeometry(0.03, 0.01, 5, 10), 0xa8d86a, [0.19, 1.2, 0.12], [0.4, 0, 0]);
  } else if (h === 'cypher') {
    // 零：白色宽檐帽 + 白色全脸面罩 + 蓝色目镜 + 竖条纹
    hairBase(list, c, hair, 0.9);
    const hatc = st.hat ?? 0xf0ede4;
    place(list, new THREE.CylinderGeometry(0.36, 0.38, 0.035, 18), hatc, [0, 1.805, 0.01], [0.06, 0, 0], [1, 1, 0.95]);
    place(list, new THREE.CylinderGeometry(0.16, 0.19, 0.19, 14), hatc, [0, 1.9, 0.0], [0, 0, 0]);
    place(list, new THREE.SphereGeometry(0.16, 12, 7), hatc, [0, 1.985, 0.0], [0, 0, 0], [1, 0.42, 1]);
    place(list, new THREE.CylinderGeometry(0.19, 0.192, 0.045, 14), 0x2a4a78, [0, 1.85, 0.0]);
    // 面罩
    place(list, new THREE.SphereGeometry(0.148, 12, 8), 0xe8e6e0, [0, 1.64, -0.01], [0, 0, 0], [0.92, 1.06, 0.98]);
    place(list, new THREE.BoxGeometry(0.2, 0.068, 0.04), 0x141a24, [0, 1.675, -0.125]);
    place(glow, new THREE.BoxGeometry(0.062, 0.026, 0.02), 0x4fc3ff, [-0.052, 1.675, -0.148], [0, 0, 0.1]);
    place(glow, new THREE.BoxGeometry(0.062, 0.026, 0.02), 0x4fc3ff, [0.052, 1.675, -0.148], [0, 0, -0.1]);
    // 面罩竖纹
    for (let i = -2; i <= 2; i++) place(list, new THREE.BoxGeometry(0.012, 0.11, 0.02), 0x2a4a78, [i * 0.03, 1.585, -0.135]);
  } else if (h === 'omen') {
    // 幽影：尖顶兜帽 + 暗影脸 + 三条蓝色发光缝
    const hc = st.topColor ?? 0x232d4a;
    place(list, new THREE.SphereGeometry(0.185, 12, 9), hc, [0, 1.68, 0.035], [0.06, 0, 0], [1.02, 1.1, 1.08]);
    place(list, new THREE.ConeGeometry(0.155, 0.3, 10), hc, [0, 1.87, 0.115], [-0.55, 0, 0]);
    place(list, new THREE.SphereGeometry(0.132, 10, 8), 0x080c14, [0, 1.635, -0.062], [0, 0, 0], [0.95, 1.06, 0.88]);
    place(glow, new THREE.BoxGeometry(0.042, 0.028, 0.025), 0x4fc3ff, [-0.049, 1.655, -0.183], [0, 0, 0.15]);
    place(glow, new THREE.BoxGeometry(0.042, 0.028, 0.025), 0x4fc3ff, [0.049, 1.655, -0.183], [0, 0, -0.15]);
    place(glow, new THREE.BoxGeometry(0.1, 0.018, 0.025), 0x4fc3ff, [0, 1.735, -0.165]);
    place(list, new THREE.TorusGeometry(0.155, 0.038, 6, 12), 0x1b243b, [0, 1.5, 0.025], [Math.PI / 2, 0, 0], [1.12, 1, 0.95]);
  } else {
    // 通用短发
    hairBase(list, c, hair, 1.0);
    hairBangs(list, hair, { n: 3, w: 0.075, h: 0.085, flip: 0.4 });
  }

  // 胡须
  faceBeard(list, c, st, 0.0, !!st.beard);
  void d;
}

function faceBeard(list, c, st, _x, full) {
  const hair = st.hairColor ?? c.hair;
  if (full) {
    // S16.66：从「几块大方砖」改成贴合下颌的圆润络腮胡 + 八字胡（保留唇部露出）
    place(list, new THREE.SphereGeometry(0.095, 18, 12), hair, [0, 1.520, -0.056], [0.10, 0, 0], [1.0, 0.62, 0.82]);
    place(list, new THREE.SphereGeometry(0.058, 14, 10), hair, [0, 1.538, -0.108], [0.08, 0, 0], [1.15, 0.72, 0.62]);
    for (const sx of [-1, 1]) {
      place(list, new THREE.CapsuleGeometry(0.021, 0.062, 4, 10), hair, [sx * 0.108, 1.590, -0.052], [0.06, 0, sx * 0.10], [1.0, 1.0, 0.72]);
      place(list, new THREE.SphereGeometry(0.030, 12, 8), hair, [sx * 0.036, 1.613, -0.130], [0, 0, sx * 0.28], [1.35, 0.42, 0.55]);
    }
    place(list, new THREE.SphereGeometry(0.030, 12, 8), hair, [0, 1.612, -0.132], [0, 0, 0], [0.8, 0.38, 0.5]);
  } else if (st.beardStubble) {
    place(list, new THREE.BoxGeometry(0.16, 0.045, 0.055), hair, [0, 1.565, -0.085], [0.14, 0, 0], [1, 1, 0.6]);
    place(list, new THREE.BoxGeometry(0.075, 0.018, 0.028), hair, [0, 1.602, -0.133], [0.05, 0, 0]);
  }
}

// ─────────── 手臂 ───────────
function buildArm(list, glow, c, st, side, d) {
  const s = side; // -1 左（-X） / +1 右（+X）
  const skin = c.skin;
  const accent = c.accent;
  const top = st.topColor ?? c.top;
  const sleeve = st.sleeve || 'long';
  const armR = 0.058 * d.arm;
  const robot = sleeve === 'robot';
  const armored = sleeve === 'armor';
  const bigArm = (st.bigArms) || (st.bigArmR && s === 1) || (st.bigArmLGlow && s === -1);
  const glowArm = st.bigArmLGlow && s === -1;
  const sleeveCol = st.sleeveColor ?? (st.top === 'robe' ? top : top);

  if (robot) {
    // K/O 机械臂
    place(list, new THREE.SphereGeometry(armR * 1.5, 9, 7), top, [0, 0, 0], [0, 0, 0], [1.15, 0.9, 1.05]);
    place(list, new THREE.CylinderGeometry(armR * 1.05, armR * 0.92, 0.24, 8), 0x2e3650, [0, -0.16, 0]);
    place(list, new THREE.SphereGeometry(armR * 1.05, 8, 6), 0x1c2030, [0, -0.3, 0]);
    place(list, new THREE.BoxGeometry(armR * 2.35, 0.25, armR * 2.3), top, [0, -0.43, 0]);
    place(glow, new THREE.BoxGeometry(armR * 1.7, 0.022, armR * 0.3), 0x4fc3ff, [0, -0.43, -armR * 1.17]);
    place(list, new THREE.BoxGeometry(armR * 1.8, 0.12, armR * 1.8), 0x1c2030, [0, -0.59, 0]);
    place(list, new THREE.BoxGeometry(armR * 1.2, 0.055, armR * 0.6), 0x8a93a6, [0, -0.66, -armR * 0.5]);
    return;
  }

  // 肩甲 / 肩袖
  if (armored || bigArm) {
    place(list, new THREE.SphereGeometry(armR * 1.55, 9, 7), armorOr(top, sleeveCol), [-s * 0.02, 0.01, 0], [0, 0, s * 0.15], [1.2, 0.92, 1.08]);
    place(list, new THREE.BoxGeometry(armR * 2.1, 0.055, armR * 2.5), accent, [-s * 0.025, 0.065, 0], [0, 0, s * 0.12]);
  } else if (sleeve !== 'none') {
    place(list, new THREE.SphereGeometry(armR * 1.25, 8, 6), sleeveCol, [0, 0.01, 0], [0, 0, 0], [1.08, 0.9, 1.05]);
  } else {
    place(list, new THREE.SphereGeometry(armR * 1.18, 8, 6), skin, [0, 0.01, 0], [0, 0, 0], [1.05, 0.9, 1.05]);
  }

  const gloveCol = st.glove ?? 0x1e2228;
  const wristSkin = (fromY, fromR) => {
    limb(list, [
      [0, fromY, 0, fromR],
      [0, (fromY - 0.60) / 2, 0.002, (fromR + armR * 0.64) / 2],
      [0, -0.60, 0, armR * 0.64],
      [0, -0.635, -0.004, armR * 0.60],
    ], skin);
  };
  if (sleeve === 'none') {
    // 无袖：肩→三角肌→上臂→肘→前臂→腕 一整根连续皮肤管（有收放起伏）
    limb(list, [
      [0, 0.005, 0, armR * 1.20], [0, -0.075, 0, armR * 1.12], [0, -0.16, 0, armR * 1.00],
      [0, -0.26, 0.004, armR * 0.92], [0, -0.33, 0.008, armR * 0.94], [0, -0.42, 0.004, armR * 0.86],
      [0, -0.52, 0, armR * 0.78], [0, -0.62, -0.004, armR * 0.64],
    ], skin);
    place(list, new THREE.TorusGeometry(armR * 0.84, 0.016, 8, 24), accent, [0, -0.38, 0.008], [Math.PI / 2, 0, 0]);
    if (st.prop === 'miks' && s === -1) {
      place(list, new THREE.CylinderGeometry(0.062, 0.058, 0.075, 20), 0x1c2430, [0, -0.48, 0]);
      place(glow, new THREE.TorusGeometry(0.045, 0.012, 6, 20), 0x4fd0c0, [0, -0.48, -0.058]);
    }
    place(list, new THREE.SphereGeometry(armR * 0.86, 20, 14), gloveCol, [0, -0.645, -0.008], [0, 0, 0], [0.95, 1.06, 0.86]);
  } else if (sleeve === 'short') {
    // 短袖：袖管是一根带卷边的连续管 → 裸露小臂一根连续皮肤管
    limb(list, [
      [0, 0.005, 0, armR * 1.22], [0, -0.07, 0, armR * 1.14], [0, -0.15, 0, armR * 1.03], [0, -0.205, 0, armR * 1.05], [0, -0.23, 0, armR * 0.99],
    ], sleeveCol);
    place(list, new THREE.TorusGeometry(armR * 0.98, 0.018, 8, 24), sleeveCol, [0, -0.225, 0], [Math.PI / 2, 0, 0]);
    limb(list, [
      [0, -0.19, 0, armR * 0.92], [0, -0.28, 0.002, armR * 0.9], [0, -0.36, 0.006, armR * 0.86],
      [0, -0.46, 0.004, armR * 0.80], [0, -0.56, 0, armR * 0.72], [0, -0.63, -0.004, armR * 0.62],
    ], skin);
    place(list, new THREE.TorusGeometry(armR * 0.84, 0.016, 8, 24), accent, [0, -0.37, 0.006], [Math.PI / 2, 0, 0]);
    place(list, new THREE.SphereGeometry(armR * 0.86, 20, 14), gloveCol, [0, -0.645, -0.008], [0, 0, 0], [0.95, 1.06, 0.86]);
  } else {
    // 长袖（默认）：肩→上臂→肘部褶皱→前臂→袖口收束 一整根连续管，再从袖口露出渐变细的手腕
    limb(list, [
      [0, 0.005, 0, armR * 1.24], [0, -0.075, 0, armR * 1.14], [0, -0.16, 0, armR * 1.01],
      [0, -0.255, 0.004, armR * 0.93], [0, -0.315, 0.006, armR * 0.955], [0, -0.39, 0.004, armR * 0.90],
      [0, -0.47, 0, armR * 0.84], [0, -0.535, 0, armR * 0.78], [0, -0.56, 0, armR * 0.74],
    ], sleeveCol);
    place(list, new THREE.TorusGeometry(armR * 0.76, 0.019, 8, 24), accent, [0, -0.50, 0], [Math.PI / 2, 0, 0]);
    place(list, new THREE.TorusGeometry(armR * 0.715, 0.011, 6, 24), sleeveCol, [0, -0.555, 0], [Math.PI / 2, 0, 0]);
    limb(list, [
      [0, -0.545, 0, armR * 0.68], [0, -0.59, 0, armR * 0.65], [0, -0.63, -0.003, armR * 0.61],
    ], skin);
    place(list, new THREE.SphereGeometry(armR * 0.86, 20, 14), gloveCol, [0, -0.645, -0.008], [0, 0, 0], [0.95, 1.06, 0.86]);
  }

  // 手臂专属配件
  if (st.bracer === 'left' && s === -1 && !armored) {
    // 钛狐左腕发射器
    place(list, new THREE.CylinderGeometry(armR * 1.35, armR * 1.35, 0.17, 8), 0x2e3540, [0, -0.43, 0]);
    place(glow, new THREE.BoxGeometry(0.045, 0.02, 0.02), 0xf2a13a, [0, -0.43, -armR * 1.4]);
    place(list, new THREE.BoxGeometry(0.08, 0.1, 0.14), 0x3b3f4a, [0, -0.52, -armR * 1.25], [0.3, 0, 0]);
  }
  if (st.prop === 'sova' && s === 1) {
    // 猎枭右小臂护甲箭筒
    place(list, new THREE.BoxGeometry(armR * 2.5, 0.15, armR * 2.4), 0x3a5a8a, [0, -0.42, 0]);
    place(glow, new THREE.BoxGeometry(armR * 1.6, 0.02, 0.02), 0x9fd4ff, [0, -0.42, -armR * 1.25]);
  }
  if (st.prop === 'harbor' && s === -1) {
    // 海神左臂水石护腕
    place(list, new THREE.CylinderGeometry(armR * 1.55, armR * 1.4, 0.2, 8), 0xd6b06a, [0, -0.44, 0]);
    place(glow, new THREE.SphereGeometry(0.058, 8, 6), 0x5fd0ff, [0, -0.45, -armR * 1.25]);
  }
  if (st.prop === 'breach' || st.bigArms) {
    // 铁臂：机械前臂 + 液压管线
    place(list, new THREE.BoxGeometry(armR * 2.9, 0.24, armR * 2.7), 0x5a5148, [0, -0.42, 0]);
    place(list, new THREE.CylinderGeometry(armR * 0.72, armR * 0.72, 0.2, 8), 0x3a3a32, [0, -0.5, -armR * 1.0], [0.2, 0, 0]);
    place(glow, new THREE.BoxGeometry(armR * 2.0, 0.02, 0.02), 0xffb347, [0, -0.36, -armR * 1.36]);
  }
  if (st.prop === 'deadlock' && s === 1) {
    // 钢锁右臂大型网捕器
    place(list, new THREE.BoxGeometry(armR * 3.4, 0.26, armR * 3.1), 0x4a5060, [0, -0.42, -0.01]);
    place(list, new THREE.TorusGeometry(armR * 1.65, 0.03, 6, 12), 0xd6d6e0, [0, -0.42, -armR * 1.5]);
    place(glow, new THREE.BoxGeometry(armR * 2.2, 0.02, 0.02), 0xd6d6e0, [0, -0.35, -armR * 1.56]);
    place(list, new THREE.CylinderGeometry(armR * 0.82, armR * 0.82, 0.19, 8), 0x2a2e38, [0, -0.43, -armR * 1.65], [Math.PI / 2, 0, 0]);
  }
  if (st.prop === 'fade' && s === 1) {
    // 黑梦右臂暗影爪
    place(list, new THREE.BoxGeometry(armR * 2.4, 0.2, armR * 2.4), 0x3a2e55, [0, -0.43, 0]);
    for (let i = -1; i <= 1; i++) {
      place(list, new THREE.ConeGeometry(0.022, 0.18, 4), 0xb76fd6, [i * armR * 0.85, -0.58, -armR * 1.1], [1.25, 0, i * 0.18]);
    }
    place(glow, new THREE.SphereGeometry(0.032, 6, 5), 0xb76fd6, [0, -0.43, -armR * 1.25]);
  }
  if (glowArm) {
    // 禁灭：左臂变异成发光蓝色巨爪
    place(list, new THREE.BoxGeometry(armR * 2.9, 0.28, armR * 2.8), 0x2b3550, [0, -0.42, 0]);
    place(glow, new THREE.BoxGeometry(armR * 2.6, 0.22, armR * 2.5), 0x3fa8e8, [0, -0.44, 0]);
    place(glow, new THREE.CylinderGeometry(armR * 1.15, armR * 0.95, 0.25, 8), 0x4fd0ff, [0, -0.62, 0]);
    for (let i = -1; i <= 1; i++) place(glow, new THREE.ConeGeometry(0.036, 0.2, 5), 0x9fe4ff, [i * 0.07, -0.78, -0.02], [0.15, 0, i * 0.25]);
    place(glow, new THREE.TorusGeometry(armR * 1.25, 0.016, 5, 12), 0x9fe4ff, [0, -0.36, 0], [Math.PI / 2, 0, 0]);
  }
  if (st.prop === 'neon' && s !== 0) {
    place(glow, new THREE.BoxGeometry(0.016, 0.24, 0.016), 0xffd23f, [s * armR * 1.02, -0.22, -armR * 0.15]);
    place(glow, new THREE.TorusGeometry(armR * 0.86, 0.012, 5, 10), 0x9fe8ff, [0, -0.5, 0], [Math.PI / 2, 0, 0]);
  }
  void accent;
}

function armorOr(a, b) { return a; }

// ─────────── 腿 / 靴 ───────────
function buildLeg(list, glow, c, st, side, d) {
  const skin = c.skin, accent = c.accent, top = st.topColor ?? c.top;
  const robot = st.build === 'robot';
  const heavy = st.build === 'heavy';
  const r = 0.076 * d.leg * (heavy ? 1.1 : 1);
  const isTights = !!st.tights;
  const pantsCol = isTights ? (st.skirtColor ?? 0x15121c) : (st.pantsColor ?? c.dark);
  const bootCol = st.boots ?? 0x1e2228;
  if (robot) {
    place(list, new THREE.BoxGeometry(r * 2.5, 0.26, r * 2.7), 0x2e3650, [0, -0.16, 0]);
    place(list, new THREE.SphereGeometry(r * 1.2, 8, 6), 0x1c2030, [0, -0.34, 0]);
    place(list, new THREE.BoxGeometry(r * 2.2, 0.28, r * 2.4), st.topColor ?? 0x3b4566, [0, -0.5, 0]);
    place(glow, new THREE.BoxGeometry(r * 1.7, 0.025, 0.02), 0x4fc3ff, [0, -0.38, -r * 1.28]);
    place(list, new THREE.BoxGeometry(r * 2.8, 0.16, 0.31), 0x1c2030, [0, -0.77, -0.055]);
    place(list, new THREE.BoxGeometry(r * 2.9, 0.05, 0.32), 0x0f1217, [0, -0.835, -0.055]);
    return;
  }
  // S16.62：髋→大腿→膝→小腿→踝 一整根连续裤腿管（大腿外侧有肌肉弧度、膝下收紧、小腿肚回收，不再是胶囊+球+圆柱三段）
  const kneePad = (st.prop === 'neon' || st.prop === 'raze' || st.prop === 'jett') && side === 1;
  const legR = (k) => r * k;
  limb(list, [
    [0, 0.01, 0, legR(1.24)], [0, -0.09, 0, legR(1.17)], [0, -0.19, 0.002, legR(1.08)],
    [0, -0.29, 0.002, legR(1.01)], [0, -0.355, -0.006, legR(0.97)], [0, -0.40, -0.004, legR(0.94)],
    [0, -0.46, 0.002, legR(0.98)], [0, -0.53, 0.002, legR(0.90)], [0, -0.60, 0, legR(0.82)], [0, -0.66, 0, legR(0.80)],
  ], pantsCol);
  // 绑腿 / 大腿带
  if (!isTights && (heavy || st.prop === 'deadlock' || st.prop === 'sova')) {
    place(list, new THREE.TorusGeometry(r * 1.03, 0.016, 8, 24), accent, [0, -0.24, 0.001], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.07, 0.10, 0.035), accent, [side * r * 1.0, -0.24, -0.02]);
  }
  // 护膝 / 特殊膝甲
  if (kneePad) {
    place(list, new RoundedBoxGeometry(0.105, 0.135, 0.07, 3, 0.02), st.prop === 'neon' ? accent : 0x242a30, [0, -0.365, -0.062]);
    if (st.prop === 'neon') place(glow, new THREE.BoxGeometry(0.06, 0.02, 0.02), 0x9fe8ff, [0, -0.36, -0.102]);
  } else if (heavy) {
    place(list, new RoundedBoxGeometry(r * 1.45, 0.12, 0.06, 3, 0.018), 0x2a3038, [0, -0.36, -r * 0.94]);
  }
  if (isTights) {
    limb(list, [
      [0, -0.44, 0.002, legR(0.98)], [0, -0.53, 0.002, legR(0.90)], [0, -0.64, 0, legR(0.81)],
    ], 0x14101a);
  }
  // 靴筒
  place(list, new THREE.CylinderGeometry(r * 0.86, r * 0.78, 0.17, 8), bootCol, [0, -0.68, 0]);
  place(list, new THREE.TorusGeometry(r * 0.86, 0.018, 5, 10), accent, [0, -0.62, 0], [Math.PI / 2, 0, 0]);
  // 鞋面 + 鞋头 + 鞋底
  place(list, new THREE.BoxGeometry(r * 1.75, 0.085, 0.26), bootCol, [0, -0.79, -0.055]);
  place(list, new THREE.SphereGeometry(r * 0.9, 8, 6), bootCol, [0, -0.795, -0.165], [0, 0, 0], [1.02, 0.72, 1.1]);
  place(list, new THREE.BoxGeometry(r * 1.86, 0.034, 0.275), 0x121418, [0, -0.834, -0.06]);
  place(list, new THREE.BoxGeometry(r * 1.2, 0.03, 0.11), accent, [0, -0.745, -0.135], [0.12, 0, 0]);
}

// ─────────── 第三人称武器 ───────────
const gunProtoCache = new Map();
export function buildGun(weaponId) {
  // S16.69 卡死修复：共享几何与材质原型（原先每把枪每次换枪都新建材质，并在换枪时 dispose，
  // 会把该着色器程序引用计数清零销毁，下一次换枪/另一名特工换枪瞬间全屏同步重编译卡死）
  const cached = gunProtoCache.get(weaponId);
  if (cached) { const mesh = new THREE.Mesh(cached.geo, cached.mat); mesh.castShadow = true; return mesh; }
  const list = [];
  // S16.77 近战换成「镭切 EX.O Edge」太刀（第三人称手持）：深紫刀身 + 紫色霓虹刃线 + 机械护手 + 长柄
  if (weaponId === 'knife') {
    // S16.78 镭切 EX.O Edge（满级升级态，第三人称）：深靛紫反り太刀 + 双霓虹刃线 + 科技折线 + V 形棱角护手 + 方形机械柄
    const blade = 0x2a1b55, bladeHi = 0x40298a, spine = 0x1b1238, edgeM = 0x7a4ad6, guardC = 0x241a48, guardIn = 0x3a2a74, handleC = 0x120e22;
    const neon = 0xa24dff, neonHot = 0xf2dcff, neonDeep = 0x6a22ff;
    // 反り刀身：8 段沿二次曲线 y = 0.085t² 上弯，前段略收窄，刀尖斜切
    const segsN = 8, L = 0.94;
    const pathY = (t) => 0.016 + 0.012 * t + 0.085 * t * t;
    for (let i = 0; i < segsN; i++) {
      const t0 = i / segsN, t1 = (i + 1) / segsN, tm = (t0 + t1) / 2;
      const z0 = -t0 * L, z1 = -t1 * L, y0 = pathY(t0), y1 = pathY(t1);
      const len = Math.hypot(z1 - z0, y1 - y0) + 0.008;
      const ang = Math.atan2(y1 - y0, Math.abs(z1 - z0));
      const zm = (z0 + z1) / 2, ym = (y0 + y1) / 2;
      const hw = 0.048 * (1 - 0.16 * tm) * (tm > 0.88 ? 0.72 : 1);
      // 刀身主体（上下两片叠出刀背/刃面折面）
      place(list, new THREE.BoxGeometry(hw * 2, 0.016, len), blade, [0, ym, zm], [ang, 0, 0]);
      place(list, new THREE.BoxGeometry(hw * 2 - 0.004, 0.007, len * 0.98), bladeHi, [0, ym + 0.010, zm], [ang, 0, 0]);
      place(list, new THREE.BoxGeometry(hw * 0.85, 0.009, len * 0.96), spine, [0, ym - 0.011, zm], [ang, 0, 0]);
      // 两侧霓虹刃口（切割边亮白芯 + 紫色外沿）
      for (const sx of [-1, 1]) {
        place(list, new THREE.BoxGeometry(0.005, 0.006, len * 0.96), neonHot, [sx * hw * 0.93, ym - hw * 0.62, zm], [ang, 0, 0]);
        place(list, new THREE.BoxGeometry(0.007, 0.005, len * 0.9), neon, [sx * hw * 0.90, ym - hw * 0.38, zm], [ang, 0, 0]);
        // 刀背细紫纹
        place(list, new THREE.BoxGeometry(0.004, 0.004, len * 0.86), neonDeep, [sx * hw * 0.78, ym + hw * 0.62, zm], [ang, 0, 0]);
      }
      // 科技折线（刀身中段内收台阶）
      if (i === 3 || i === 4) {
        for (const sx of [-1, 1]) {
          place(list, new THREE.BoxGeometry(0.0052, 0.004, len * 0.62), neon, [sx * (hw * 0.62 - (i === 4 ? 0.008 : 0)), ym + 0.006, zm], [ang, 0, 0.18 * sx]);
        }
      }
    }
    // 刀尖：收尖的斜切刀锋 + 白色能量芯
    place(list, new THREE.ConeGeometry(0.036, 0.17, 4), bladeHi, [0, pathY(1) + 0.012, -1.015], [-Math.PI / 2 + 0.22, Math.PI / 4, 0]);
    place(list, new THREE.BoxGeometry(0.009, 0.009, 0.18), neonHot, [0, pathY(1) + 0.010, -0.935], [0.20, 0, 0]);
    for (const sx of [-1, 1]) {
      place(list, new THREE.BoxGeometry(0.006, 0.008, 0.19), neon, [sx * 0.030, pathY(0.93) - 0.006, -0.86], [0.18, 0, 0]);
    }
    // 刀箍（habaki）：深色钢套 + 细紫条
    place(list, new THREE.BoxGeometry(0.074, 0.052, 0.030), guardIn, [0, 0.016, -0.008]);
    place(list, new THREE.BoxGeometry(0.078, 0.008, 0.014), neon, [0, 0.016, -0.012]);
    // 满级 V 形棱角护手：左右上挑双翼 + 内缩发光板 + 中央菱形核心
    for (const sx of [-1, 1]) {
      place(list, new THREE.BoxGeometry(0.115, 0.044, 0.046), guardC, [sx * 0.070, 0.034, 0.0], [0, 0, sx * 0.56]);
      place(list, new THREE.BoxGeometry(0.100, 0.020, 0.052), guardIn, [sx * 0.064, 0.028, 0.0], [0, 0, sx * 0.56]);
      place(list, new THREE.BoxGeometry(0.086, 0.0065, 0.058), neon, [sx * 0.064, 0.030, 0.0], [0, 0, sx * 0.56]);
      place(list, new THREE.BoxGeometry(0.050, 0.030, 0.040), guardC, [sx * 0.118, 0.086, 0.0], [0, 0, sx * 0.56]);
      place(list, new THREE.BoxGeometry(0.034, 0.008, 0.045), neonHot, [sx * 0.120, 0.088, 0.0], [0, 0, sx * 0.56]);
    }
    place(list, new THREE.BoxGeometry(0.098, 0.060, 0.050), guardC, [0, 0.016, 0.0]);
    place(list, new THREE.BoxGeometry(0.070, 0.042, 0.056), guardIn, [0, 0.016, 0.0]);
    place(list, new THREE.BoxGeometry(0.030, 0.030, 0.062), guardIn, [0, 0.016, 0.0], [0, 0, Math.PI / 4]);
    place(list, new THREE.BoxGeometry(0.016, 0.016, 0.066), neonHot, [0, 0.016, 0.0], [0, 0, Math.PI / 4]);
    place(list, new THREE.BoxGeometry(0.012, 0.044, 0.058), neon, [0, 0.016, 0.0]);
    // 方形机械柄：八棱柱 + 上下棱板 + 4 道金属环 + 侧向紫条 + 尾锤
    place(list, new THREE.CylinderGeometry(0.0205, 0.0225, 0.27, 8), handleC, [0, 0.016, 0.155], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.048, 0.010, 0.25), guardC, [0, 0.038, 0.155]);
    place(list, new THREE.BoxGeometry(0.048, 0.010, 0.25), guardC, [0, -0.006, 0.155]);
    for (let i = 0; i < 4; i++) {
      const z = 0.055 + i * 0.060;
      place(list, new THREE.CylinderGeometry(0.027, 0.027, 0.013, 8), guardIn, [0, 0.016, z], [Math.PI / 2, 0, 0]);
      place(list, new THREE.BoxGeometry(0.034, 0.054, 0.007), neon, [0, 0.016, z - 0.013]);
      place(list, new THREE.BoxGeometry(0.012, 0.024, 0.007), neonHot, [0, 0.016, z - 0.013]);
    }
    for (const sx of [-1, 1]) {
      place(list, new THREE.BoxGeometry(0.007, 0.032, 0.165), neonDeep, [sx * 0.0245, 0.016, 0.150]);
      place(list, new THREE.BoxGeometry(0.004, 0.008, 0.13), neon, [sx * 0.027, 0.028, 0.150]);
    }
    // 尾锤 + X/箭头紫徽
    place(list, new THREE.BoxGeometry(0.064, 0.066, 0.044), guardC, [0, 0.016, 0.305]);
    place(list, new THREE.BoxGeometry(0.040, 0.042, 0.030), guardIn, [0, 0.016, 0.336]);
    place(list, new THREE.BoxGeometry(0.030, 0.008, 0.012), neonHot, [0, 0.016, 0.352]);
    place(list, new THREE.BoxGeometry(0.009, 0.034, 0.012), neonHot, [0, 0.016, 0.352]);
    const matK = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.8, envMapIntensity: 1.0 });
    const geoK = merge(list);
    gunProtoCache.set(weaponId, { geo: geoK, mat: matK });
    const meshK = new THREE.Mesh(geoK, matK); meshK.castShadow = true; return meshK;
  }
  let cat = 'rifle';
  if (['classic', 'shorty', 'frenzy', 'ghost', 'sheriff', 'tracer'].includes(weaponId)) cat = 'pistol';
  else if (['spectre', 'stinger'].includes(weaponId)) cat = 'smg';
  else if (['marshal', 'outlaw', 'operator'].includes(weaponId)) cat = 'sniper';
  else if (['bucky', 'judge'].includes(weaponId)) cat = 'shotgun';
  else if (['odin', 'ares'].includes(weaponId)) cat = 'mg';
  const g = 0x2a303a, d = 0x171c24, m = 0x525b68, acc = 0x6a7482;
  if (cat === 'pistol') {
    // S16.66：第三人称制式手枪重做——圆角套筒/防滑纹/抛壳窗/准星照门/扳机护圈/后倾握把/弹匣底盖，替换原先的方盒+大圆筒
    // 注意：不要直接 new RoundedBoxGeometry——它的 type 仍是 BoxGeometry 且 parameters 为 1×1×1，会被 softenGeo 二次替换成 1 米方块
    const rb = (w, h, dp, r) => new THREE.BoxGeometry(w, h, dp);
    place(list, rb(0.042, 0.058, 0.215, 0.008), g, [0, 0.048, -0.085]);
    place(list, rb(0.020, 0.008, 0.185, 0.003), m, [0, 0.079, -0.085]);
    place(list, new THREE.BoxGeometry(0.018, 0.010, 0.042), 0x0d1015, [0.017, 0.069, -0.045]);
    for (let i = 0; i < 4; i++) {
      place(list, new THREE.BoxGeometry(0.044, 0.046, 0.007), m, [0, 0.048, -0.008 + i * 0.014]);
    }
    place(list, rb(0.038, 0.030, 0.170, 0.006), d, [0, 0.008, -0.060]);
    place(list, new THREE.BoxGeometry(0.028, 0.012, 0.070), d, [0, -0.012, -0.132]);
    place(list, new THREE.TorusGeometry(0.027, 0.0055, 8, 18, Math.PI * 1.25), d, [0, -0.034, -0.012], [0, Math.PI / 2, Math.PI * 0.42]);
    place(list, new THREE.BoxGeometry(0.009, 0.030, 0.010), m, [0, -0.030, -0.004], [0.35, 0, 0]);
    place(list, rb(0.044, 0.122, 0.068, 0.012), d, [0, -0.096, 0.030], [-0.20, 0, 0]);
    for (let i = 0; i < 3; i++) {
      place(list, new THREE.BoxGeometry(0.046, 0.010, 0.072), g, [0, -0.070 - i * 0.026, 0.025 + i * 0.0052], [-0.20, 0, 0]);
    }
    place(list, rb(0.046, 0.016, 0.074, 0.006), m, [0, -0.157, 0.047], [-0.20, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.0125, 0.0125, 0.030, 12), m, [0, 0.048, -0.199], [Math.PI / 2, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 10), 0x06080b, [0, 0.048, -0.215], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.008, 0.012, 0.014), acc, [0, 0.086, -0.170]);
    for (const sx of [-1, 1]) place(list, new THREE.BoxGeometry(0.008, 0.012, 0.010), acc, [sx * 0.009, 0.086, 0.006]);
    place(list, new THREE.BoxGeometry(0.016, 0.026, 0.012), m, [0, 0.034, 0.024], [0.30, 0, 0]);
  } else if (cat === 'sniper') {
    place(list, new THREE.BoxGeometry(0.07, 0.1, 0.52), g, [0, 0.01, -0.16]);
    place(list, new THREE.BoxGeometry(0.065, 0.13, 0.24), d, [0, -0.055, 0.02]);
    place(list, new THREE.BoxGeometry(0.06, 0.16, 0.09), d, [0, -0.11, 0.12], [-0.25, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), m, [0, 0.02, -0.63], [Math.PI / 2, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), d, [0, 0.115, -0.12], [Math.PI / 2, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), acc, [0, 0.115, -0.28], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.04, 0.05, 0.28), m, [0, -0.05, 0.26]);
  } else if (cat === 'smg') {
    place(list, new THREE.BoxGeometry(0.07, 0.11, 0.36), g, [0, 0.02, -0.1]);
    place(list, new THREE.BoxGeometry(0.065, 0.13, 0.16), d, [0, -0.065, 0.005]);
    place(list, new THREE.BoxGeometry(0.05, 0.2, 0.075), d, [0, -0.16, -0.08], [0.12, 0, 0]);
    place(list, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), m, [0, 0.03, -0.38], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.04, 0.04, 0.16), acc, [0, 0.085, -0.1]);
  } else if (cat === 'mg') {
    place(list, new THREE.BoxGeometry(0.09, 0.13, 0.52), g, [0, 0.02, -0.15]);
    place(list, new THREE.BoxGeometry(0.08, 0.15, 0.18), d, [0, -0.06, 0.02]);
    place(list, new THREE.CylinderGeometry(0.075, 0.075, 0.14, 12), d, [0, -0.12, -0.08], [0, 0, Math.PI / 2]);
    place(list, new THREE.CylinderGeometry(0.024, 0.024, 0.38, 8), m, [0, 0.025, -0.59], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.06, 0.06, 0.24), acc, [0, 0.09, -0.12]);
  } else {
    place(list, new THREE.BoxGeometry(0.075, 0.12, 0.46), g, [0, 0.02, -0.14]);
    place(list, new THREE.BoxGeometry(0.07, 0.13, 0.18), d, [0, -0.055, 0.01]);
    place(list, new THREE.BoxGeometry(0.06, 0.22, 0.09), d, [0, -0.16, -0.05], [0.24, 0, 0]);
    place(list, new THREE.BoxGeometry(0.07, 0.11, 0.26), m, [0, 0.0, 0.19]);
    place(list, new THREE.CylinderGeometry(0.022, 0.022, 0.38, 8), m, [0, 0.028, -0.51], [Math.PI / 2, 0, 0]);
    place(list, new THREE.BoxGeometry(0.04, 0.05, 0.16), acc, [0, 0.03, -0.32]);
    place(list, new THREE.BoxGeometry(0.035, 0.08, 0.03), acc, [0, 0.09, -0.16]);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.40, metalness: 0.52, envMapIntensity: 0.62 });
  if (typeof clothNormalMap === 'function') mat.normalMap = clothNormalMap();
  mat.normalScale = new THREE.Vector2(0.10, 0.10);
  const geo = merge(list);
  gunProtoCache.set(weaponId, { geo, mat });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * @param {string} agentId
 * @param {{team?:string, env?:THREE.Texture}} opts  team: 'team0' | 'team1'（脚下光环与胸口核心灯）
 */
export function buildAgentAvatar(agentId, opts = {}) {
  const agent = getAgent(agentId) || { id: agentId, colors: { hair: 0x2a2a2a, top: 0x3a6a8a, accent: 0x7fd6d8, dark: 0x1e2630, skin: 0xd9b08a }, prop: 'orb' };
  const prof = PROFILES[agentId] || { build: 'med', hair: 'short', top: 'jacket', sleeve: 'long', collar: 'high', prop: 'none' };
  const colors = {
    hair: prof.hairColor ?? agent.colors.hair,
    top: prof.topColor ?? agent.colors.top,
    accent: prof.accent ?? agent.colors.accent,
    dark: prof.darkColor ?? agent.colors.dark,
    skin: prof.skinOverride ?? agent.colors.skin,
  };
  const style = {
    ...prof,
    topColor: colors.top, accent: colors.accent, inner: prof.inner ?? colors.dark,
    pantsColor: prof.pants ?? colors.dark, skinOverride: colors.skin,
    hairColor: colors.hair,
  };
  if (agent.prop && !style.prop) style.prop = agent.prop;
  const d = BUILD[style.build] || BUILD.med;
  const teamColor = opts.team === 'team1' ? 0xff4655 : 0x3ff0c8;
  const env = opts.env || null;

  const root = new THREE.Group();
  root.name = 'agent-' + agentId;
  const rig = new THREE.Group();
  root.add(rig);

  const bodyMat = bodyMaterial(env);
  const armMat = bodyMaterial(env);
  const legMat = bodyMaterial(env);
  const headMat = headMaterial(env);
  const glowMat = glowMaterial(env);

  // 躯干（静态合并 1 个网格 + 1 个发光网格）
  const torsoList = []; const torsoGlow = [];
  buildTorso(torsoList, torsoGlow, colors, style, teamColor);
  const torsoMesh = partMesh(torsoList, bodyMat, 0.0075);
  rig.add(torsoMesh);
  const torsoGlowMesh = partMesh(torsoGlow, glowMat, 0);
  if (torsoGlowMesh) rig.add(torsoGlowMesh);

  // S16.66：头/脸/发型单独合并成头部网格，用无布料颗粒的细腻材质（避免脸被斜纹法线糊成黏土）
  const headList = []; const headGlow = [];
  buildHead(headList, headGlow, colors, style, d);
  const headMesh = partMesh(headList, headMat, 0.0075);
  if (headMesh) rig.add(headMesh);
  const headGlowMesh = partMesh(headGlow, glowMat, 0);
  if (headGlowMesh) rig.add(headGlowMesh);

  // 手臂
  const armLX = -d.shoulderX, armRX = d.shoulderX;
  const armL = new THREE.Group(); armL.position.set(armLX, d.shoulderY, 0);
  const armR = new THREE.Group(); armR.position.set(armRX, d.shoulderY, 0);
  const lL = [], gL = [], lR = [], gR = [];
  buildArm(lL, gL, colors, style, -1, d); buildArm(lR, gR, colors, style, +1, d);
  const armLMesh = partMesh(lL, armMat, 0.007); const armRMesh = partMesh(lR, armMat, 0.007);
  if (armLMesh) armL.add(armLMesh); if (armRMesh) armR.add(armRMesh);
  const armGlowL = partMesh(gL, glowMat, 0); if (armGlowL) armL.add(armGlowL);
  const armGlowR = partMesh(gR, glowMat, 0); if (armGlowR) armR.add(armGlowR);
  rig.add(armL, armR);

  // 腿
  const legL = new THREE.Group(); legL.position.set(-0.105 * d.hip, 0.85, 0);
  const legR = new THREE.Group(); legR.position.set(0.105 * d.hip, 0.85, 0);
  const lLegL = [], gLL = [], lLegR = [], gLR = [];
  buildLeg(lLegL, gLL, colors, style, -1, d);
  buildLeg(lLegR, gLR, colors, style, +1, d);
  const legLMesh = partMesh(lLegL, legMat, 0.007); const legRMesh = partMesh(lLegR, legMat, 0.007);
  if (legLMesh) legL.add(legLMesh); if (legRMesh) legR.add(legRMesh);
  const legGlowL = partMesh(gLL, glowMat, 0); if (legGlowL) legL.add(legGlowL);
  const legGlowR = partMesh(gLR, glowMat, 0); if (legGlowR) legR.add(legGlowR);
  rig.add(legL, legR);

  // 武器（挂在胸口前方右手的持枪挂点）
  const gunPivot = new THREE.Group();
  let gunMesh = buildGun('classic');
  gunPivot.add(gunMesh);
  gunPivot.position.set(0.12, 1.23, -0.2);
  gunPivot.rotation.set(0.1, 0, 0);
  rig.add(gunPivot);

  // 敌我识别：脚下阵营光环（避免在胸口加非原版的发光核心，保持原皮外观）
  const coreMat = new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0 });

  // 脚下阵营光环
  const ringMat = new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.41, 30), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  root.add(ring);
  ring.visible = false; // S16.47：原版端瓦脚下没有阵营光环，去掉 MOBA/玩具感

  const state = {
    walk: 0, aim: 0, crouch: 0, death: 0, flash: 0, weaponId: 'classic', dead: false,
    plantArm: 0, defuseArm: 0,
  };

  function setWeapon(weaponId) {
    if (weaponId === state.weaponId && gunMesh.parent) return;
    state.weaponId = weaponId;
    const ng = buildGun(weaponId);
    gunPivot.remove(gunMesh);
    if (gunMesh.geometry) gunMesh.geometry.dispose();
    if (gunMesh.material) gunMesh.material.dispose();
    gunMesh = ng;
    gunPivot.add(gunMesh);
  }

  function update(dt, o = {}) {
    const speed = Math.max(0, Math.min(1, o.speed || 0));
    const aiming = !!o.aiming && !!o.alive;
    const planting = !!o.planting && !!o.alive;
    const defusing = !!o.defusing && !!o.alive;
    const alive = o.alive !== false;
    if (o.weaponId && o.weaponId !== state.weaponId) setWeapon(o.weaponId);
    const gunVis = o.gunVisible !== false;
    if (gunPivot.visible !== gunVis) gunPivot.visible = gunVis;
    state.walk += dt * (4.5 + speed * 7.5) * (speed > 0.04 ? 1 : 0);
    const kLerp = Math.min(1, dt * 12);
    state.aim += ((aiming ? 1 : 0) - state.aim) * kLerp;
    state.crouch += (((planting || defusing || o.crouched) ? 1 : 0) - state.crouch) * kLerp;
    state.death += ((alive ? 0 : 1) - state.death) * Math.min(1, dt * 7.5);
    const dir = o.yaw || 0;
    root.rotation.y = dir;
    root.position.set(o.x || 0, (o.y || 0), o.z || 0);

    const crouch = state.crouch;
    const death = state.death;
    const swing = Math.sin(state.walk) * 0.62 * speed;
    const kneel = crouch * 1.15;
    legL.rotation.x = swing * (1 - crouch) - kneel;
    legR.rotation.x = -swing * (1 - crouch) - kneel;
    legL.rotation.z = 0.055 + crouch * 0.22;
    legR.rotation.z = -0.055 - crouch * 0.22;
    rig.position.y = -crouch * 0.33 - death * 0.1;
    rig.rotation.x = death * 1.42 + crouch * 0.2 - (o.lean || 0);

    const readyBase = (alive && o.gunVisible !== false) ? 0.86 : 0;
    const aL = Math.max(state.aim, readyBase), ch = crouch;
    const armAimR = 1.24 + (o.pitch || 0) * 0.5;
    const armAimL = 1.22 + (o.pitch || 0) * 0.45;
    const chanL = 1.25, chanR = 1.35;
    const idleR = -swing * 0.55 + 0.12, idleL = swing * 0.55 + 0.12;
    const targetR = aL * armAimR + ch * (1 - aL) * chanR + (1 - aL) * (1 - ch) * idleR;
    const targetL = aL * armAimL + ch * (1 - aL) * chanL + (1 - aL) * (1 - ch) * idleL;
    armR.rotation.x += (targetR - armR.rotation.x) * Math.min(1, dt * 14);
    armL.rotation.x += (targetL - armL.rotation.x) * Math.min(1, dt * 14);
    armR.rotation.z = -0.14 - aL * 0.19 - ch * 0.1;
    armL.rotation.z = 0.14 + aL * 0.19 + ch * 0.1;

    const stow = Math.max(ch, death);
    const gx = 0.125 * (1 - aL) + 0.015 * aL - stow * 0.08;
    const gy = 1.21 + aL * 0.005 - stow * 0.55;
    const gz = -0.18 - aL * 0.345 - stow * 0.05;
    gunPivot.position.x += (gx - gunPivot.position.x) * Math.min(1, dt * 14);
    gunPivot.position.y += (gy - gunPivot.position.y) * Math.min(1, dt * 14);
    gunPivot.position.z += (gz - gunPivot.position.z) * Math.min(1, dt * 14);
    const wantRotX = (o.pitch || 0) * aL + 0.12 - ch * 0.4;
    gunPivot.rotation.x += (wantRotX - gunPivot.rotation.x) * Math.min(1, dt * 16);
    gunPivot.rotation.z = -0.08 * aL;

    // 受击闪红
    state.flash = Math.max(0, state.flash - dt * 5.5);
    const fl = Math.max(state.flash, o.hitFlash > 0 ? Math.min(1, o.hitFlash * 1.4) : 0);
    const em = fl > 0.01 ? 0.58 * fl : 0;
    bodyMat.emissive.setRGB(em, em * 0.24, em * 0.2);
    armMat.emissive.setRGB(em, em * 0.24, em * 0.2);
    legMat.emissive.setRGB(em, em * 0.24, em * 0.2);

    // 发光件呼吸
    const pulse = 0.86 + Math.sin(state.walk * 0.7 + 1.3) * 0.08;
    glowMat.opacity = 0.42 * pulse * (1 - death * 0.7);

    ringMat.opacity = (o.ringOpacity != null ? o.ringOpacity : 0) * (1 - death);
    ring.visible = false;
    coreMat.opacity = 0.95 * (1 - death * 0.8);
  }

  function dispose() {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
    });
    bodyMat.dispose(); armMat.dispose(); legMat.dispose(); glowMat.dispose(); coreMat.dispose(); ringMat.dispose();
    if (gunMesh && gunMesh.material) gunMesh.material.dispose();
  }

  return { root, rig, update, dispose, setWeapon, state, colors, agentId: agent.id, profile: prof };
}
