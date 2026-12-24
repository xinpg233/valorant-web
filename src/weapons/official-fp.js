// S16.77 官方第一人称视图模型：30 名特工官方 -fp 手臂 + 21 把武器官方 GLB + 官方 FP_/GN_ 动作
// 资产来源：B-Eddie/valorstrike models/valorant/{<agent>-fp.glb, <Gun>.glb, animations/FP_<Gun>.glb, animations/GN_<Gun>.glb, animations/<gun>.json}
// 构建方式对齐官方：武器挂到 R_WeaponMaster 骨，整体 root 绕 Y +90° 并把手臂 Camera 骨对齐到视图原点。
// S16.77 修复：官方 FP 动作导出是 24fps 原始时长（60fps 序列的 1.77~2.5 倍），必须用 cfg 的 SequenceLength 归一时间轴；
//   近战不再套枪械的曳光/弹孔/枪口焰，换成「镭切 EX.O Edge」太刀（按官方 fullrender/预览逐项建模：深紫刀身、霓虹紫刃线/刃口、
//   机械护手与长柄），复用官方 FP_Melee 的 Attack1-5 / Attack_Alt / Equip 动作并叠加紫色刀光。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createExoRig, loadExoOfficialData, loadOfficialHologramWeapon } from './exo-edge-anim.js?v=35c7f4cf';
import { createExoSwipeFX } from './exo-swipe-fx.js?v=a70f8a12';

export const FP_GUN_BY_WEAPON = {
  classic: 'Classic', shorty: 'Shorty', frenzy: 'Frenzy', ghost: 'Ghost', tracer: 'Bandit', sheriff: 'Sheriff',
  stinger: 'Stinger', spectre: 'Spectre', bucky: 'Bucky', judge: 'Judge', bulldog: 'Bulldog', guardian: 'Guardian',
  phantom: 'Phantom', feral: 'Warden', vandal: 'Vandal', marshal: 'Marshal', outlaw: 'Outlaw', operator: 'Operator',
  ares: 'Ares', odin: 'Odin', knife: 'Melee',
};
export const FP_AGENT_SLUG = { ko: 'kayo' };

const _glbCache = new Map();
const _cfgCache = new Map();
const _loader = new GLTFLoader();
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function loadGLB(url) {
  if (_glbCache.has(url)) return _glbCache.get(url);
  const p = new Promise((res, rej) => _loader.load(url, res, undefined, (e) => rej(new Error('load ' + url + ': ' + (e && e.message || e)))));
  p.catch(() => _glbCache.delete(url));
  _glbCache.set(url, p);
  return p;
}
function loadCfg(url) {
  if (_cfgCache.has(url)) return _cfgCache.get(url);
  const p = fetch(url).then((r) => { if (!r.ok) throw new Error('cfg ' + r.status + ' ' + url); return r.json(); });
  p.catch(() => _cfgCache.delete(url));
  _cfgCache.set(url, p);
  return p;
}
function findNode(root, raw) {
  const want = norm(raw); if (!want) return null;
  let hit = null;
  root.traverse((o) => { if (!hit && o.name && norm(o.name) === want) hit = o; });
  if (hit) return hit;
  root.traverse((o) => { if (!hit && o.name && norm(o.name).includes(want)) hit = o; });
  return hit;
}
function clipOf(clips, name) {
  if (!name || !clips || !clips.length) return null;
  const n = String(name).replace(/\.\d+$/, '');
  return clips.find((c) => c.name === name) || clips.find((c) => c.name.replace(/\.\d+$/, '') === n) || null;
}

export function isOfficialFPWeapon(weaponId) { return !!FP_GUN_BY_WEAPON[weaponId]; }

/** 预取某把枪/某特工官方 FP 资源（只缓存原始 glTF，不 clone） */
export function preloadOfficialFP(agentId, weaponId) {
  const gun = FP_GUN_BY_WEAPON[weaponId]; if (!gun) return Promise.resolve();
  const slug = FP_AGENT_SLUG[agentId] || agentId || 'jett';
  const base = 'assets/';
  const jobs = [
    loadGLB(`${base}agents/fp/${slug}-fp.glb`),
    gun === 'Melee' ? Promise.resolve(null) : loadGLB(`${base}weapons/official/${gun}.glb`),
    loadGLB(`${base}weapons/official/animations/FP_${gun}.glb`),
    loadCfg(`${base}weapons/official/cfg/${gun}.json`),
  ];
  if (gun !== 'Melee') jobs.push(loadGLB(`${base}weapons/official/animations/GN_${gun}.glb`).catch(() => null));
  return Promise.all(jobs);
}

// ───────────────────────── S16.77→S16.78 镭切 EX.O Edge（满级升级态 · 太刀） ─────────────────────────
// 官方未公开可下载的 EX.O Edge GLB；本模型按 Riot 官方 13.11 预览片 1080p60 逐帧（b_14.0 / y_13.3 / y_14.0）
// 与 valorant-api fullrender 重建「升满级」外观：反り深紫刀身 + 双层紫色霓虹刃线/科技折线 + 大型棱角护手（紫色发光嵌条）
// + 方形机械长柄（箭头紫纹/尾锤）+ 攻击时激发的紫色能量刃鞘（max-level 能量化效果）。
// 局部坐标沿用官方 Melee 挂点：-X = 刀尖方向、+Z = 刀身宽度（反り朝 -Z）、±Y = 刀身厚度。
function leiqieMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x1b1230, metalness: opts.metalness ?? 0.86, roughness: opts.roughness ?? 0.30,
    emissive: opts.emissive ?? 0x120524, emissiveIntensity: opts.emissiveIntensity ?? 0.7,
    side: opts.side ?? THREE.DoubleSide,
  });
  if (opts.env) { m.envMap = opts.env; m.envMapIntensity = opts.envMapIntensity ?? 1.25; }
  return m;
}
function neonMat(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, side: THREE.DoubleSide, depthWrite: opacity >= 1, blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending });
}
function buildLeiqieKatana(envTex) {
  const g = new THREE.Group(); g.name = 'leiqie-exo-edge';
  // —— 材质（深靛紫金属 / 亮紫刃钢 / 哑光握柄 / 多层霓虹）——
  const dark = leiqieMaterial({ env: envTex, color: 0x1a1438, emissive: 0x12052b, emissiveIntensity: 0.75, roughness: 0.26, metalness: 0.9 });
  const deep = leiqieMaterial({ env: envTex, color: 0x100b25, emissive: 0x0a031a, emissiveIntensity: 0.5, roughness: 0.34, metalness: 0.82 });
  const edgeMetal = leiqieMaterial({ env: envTex, color: 0x3a2878, metalness: 0.94, roughness: 0.22, emissive: 0x1d0842, emissiveIntensity: 0.8 });
  const grip = leiqieMaterial({ env: envTex, color: 0x120d22, metalness: 0.6, roughness: 0.46, emissive: 0x090312, emissiveIntensity: 0.35 });
  const neonEdge = neonMat(0xead2ff);
  const neonMid = neonMat(0xb14dff);
  const neonSoft = neonMat(0x842dff, 0.85);
  const neonPink = neonMat(0xf3b4ff);
  const neonHot = neonMat(0xffffff);

  // —— 刀身：深紫反り太刀（-X 刀尖，-Z 方向反り）——
  // S16.81：EX.O Edge 满级宽刃太刀（原 0.94×0.098 太细，官方展示片是宽厚能量刃）
  const L = 1.00, NS = 36;
  const centerZ = (t) => -0.010 * t - 0.070 * t * t;            // 太刀反り：刀尖向 -Z 弧起（参考 b_14.0）
  const halfW = (t) => {
    const base = 0.060 * (1 - 0.16 * t);                         // S16.81 刀身加宽到 1:8.3，贴近官方 EX.O 宽刃轮廓
    if (t > 0.78) { const u = (t - 0.78) / 0.22; return base * Math.max(0.012, Math.cos(u * Math.PI * 0.5)); }
    return base;
  };
  const thickAt = (t, u) => 0.0135 * (1 - 0.32 * t) * (1 - 0.78 * Math.pow(Math.min(1, Math.abs(u)), 1.6));
  const US = [-1, -0.84, -0.5, -0.14, 0.24, 0.62, 0.86, 1];
  function bladeFace(side, wMul = 1, tMul = 1, mat = dark) {
    const pos = [], idx = [], cols = US.length;
    for (let i = 0; i <= NS; i++) {
      const t = i / NS, x = -t * L, zc = centerZ(t), hw = halfW(t) * wMul;
      for (const u of US) pos.push(x, side * (thickAt(t, u) * tMul + 0.0008), zc + u * hw);
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 11; return mesh;
  }
  g.add(bladeFace(1), bladeFace(-1));
  // 刀背加厚脊条（深色金属加强，提升立体感）
  const spinePts = [];
  for (let i = 0; i <= NS; i++) { const t = i / NS; spinePts.push([-t * L, centerZ(t) + halfW(t) * 0.88]); }

  // 贴合曲面的霓虹条带：uFn(t) 可随 t 折线变轨（科技纹）
  function neonRibbon(side, uFn, widthU, mat, yLift = 0.0016, t0 = 0, t1 = 1, segs = NS) {
    const pos = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = t0 + (t1 - t0) * (i / segs), x = -t * L, zc = centerZ(t), hw = halfW(t);
      const uc = typeof uFn === 'function' ? uFn(t) : uFn;
      const z0 = zc + (uc - widthU * 0.5) * hw, z1 = zc + (uc + widthU * 0.5) * hw;
      const y = side * (thickAt(t, Math.max(-1, Math.min(1, Math.abs(uc)))) + yLift);
      pos.push(x, y, z0, x, y, z1);
    }
    for (let i = 0; i < segs; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 12; return mesh;
  }
  // 科技折线：沿刀身走位，在 48%~56% 处做一次台阶式内收（对应官方 b_14.0 刃面几何紫纹）
  const techU = (t) => t < 0.46 ? -0.58 : (t < 0.54 ? (-0.58 + ((t - 0.46) / 0.08) * 0.30) : (t < 0.74 ? -0.28 : (-0.28 + ((t - 0.74) / 0.26) * 0.10)));
  const tech2U = (t) => t < 0.50 ? -0.16 : -0.24;
  for (const side of [1, -1]) {
    g.add(neonRibbon(side, -0.90, 0.105, neonEdge, 0.0014));            // 外刃口高亮霓虹（几乎贯穿全刃）
    g.add(neonRibbon(side, techU, 0.085, neonMid, 0.0019, 0.10, 0.94)); // 刃面主科技折线
    g.add(neonRibbon(side, tech2U, 0.040, neonPink, 0.0020, 0.14, 0.72)); // 内层细折线
    g.add(neonRibbon(side, 0.84, 0.050, neonSoft, 0.0014, 0.04, 0.985)); // 刀背柔光边
    g.add(neonRibbon(side, -0.72, 0.035, neonHot, 0.0018, 0.80, 0.995, 8)); // 刀尖区高光
  }

  // —— 满级能量刃鞘：攻击时紫色等离子外焰 + 加宽辉光（独立透明叠加组，随挥刀激发）——
  const energy = new THREE.Group(); energy.name = 'leiqie-energy';
  const eOuterMat = new THREE.MeshBasicMaterial({ color: 0x7a22ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const eGlowMat = new THREE.MeshBasicMaterial({ color: 0xba6bff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const eCoreMat = new THREE.MeshBasicMaterial({ color: 0xf4e4ff, transparent: true, opacity: 0.44, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const eOuter = bladeFace(1, 1.16, 1.9, eOuterMat); const eOuter2 = bladeFace(-1, 1.16, 1.9, eOuterMat);
  eOuter.renderOrder = 13; eOuter2.renderOrder = 13;
  energy.add(eOuter, eOuter2);
  for (const side of [1, -1]) {
    const glow = neonRibbon(side, -0.88, 0.22, eGlowMat, 0.0065); glow.renderOrder = 14; energy.add(glow);
    const core = neonRibbon(side, -0.905, 0.044, eCoreMat, 0.0082); core.renderOrder = 15; energy.add(core);
  }
  // 刀尖能量拖尾（延伸出刀尖一点，挥动时更锐）
  const tipGlow = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.16, 4), eGlowMat);
  tipGlow.rotation.z = Math.PI / 2; tipGlow.position.set(-L - 0.045, 0, centerZ(1) - 0.045); tipGlow.renderOrder = 14; energy.add(tipGlow);
  g.add(energy);
  g.userData.energy = { mats: [{ mat: eOuterMat, base: 0.06 }, { mat: eGlowMat, base: 0.18 }, { mat: eCoreMat, base: 0.44 }], group: energy };

  // —— 机械护手（鍔）：沿 XZ 平面挤出的棱角多翼造型（参考 b_14.0 大型紫色护手 + y_13.3 橙/紫嵌条）——
  function extrudeXZ(points, thick, mat, xOff = 0, zOff = 0, yOff = 0, bevel = 0.006) {
    const sh = new THREE.Shape();
    points.forEach(([x, z], i) => { if (i === 0) sh.moveTo(x + xOff, z + zOff); else sh.lineTo(x + xOff, z + zOff); });
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
    geo.translate(0, 0, -thick / 2); geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat); mesh.position.y = yOff; mesh.renderOrder = 11; g.add(mesh); return mesh;
  }
  // 主护手：上下翼向后上方（+X +Z / +X -Z）张开成利爪形，两侧尖角 + 中央抱刃槽
  const guardPoly = [
    [-0.095, 0.020], [-0.062, 0.062], [-0.004, 0.078], [0.040, 0.132], [0.086, 0.092],
    [0.072, 0.040], [0.052, 0.024], [0.072, -0.040], [0.086, -0.092], [0.040, -0.132],
    [-0.004, -0.078], [-0.062, -0.062], [-0.095, -0.020], [-0.038, -0.016], [-0.032, 0.016],
  ];
  extrudeXZ(guardPoly, 0.042, dark, 0, 0, 0, 0.005);
  // 内层亮紫刃钢核心板（等比内缩 0.72，形成「深色外框 + 亮紫内芯」的层叠护手）
  const innerPoly = guardPoly.map(([x, z]) => [x * 0.72, z * 0.72]);
  extrudeXZ(innerPoly, 0.048, edgeMetal, 0, 0, 0, 0.003);
  // 护手发光嵌条（正反两面，贴平在护手表面）：细紫条沿翼展方向 + 小型能量核心
  const addBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, order = 12) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.renderOrder = order; g.add(m); return m;
  };
  for (const sy of [1, -1]) {
    const yy = sy * 0.0285;
    addBox(0.092, 0.0045, 0.0060, neonMid, 0.008, yy, 0.047, 0, 0.72, 0);          // 上翼细紫条
    addBox(0.092, 0.0045, 0.0060, neonMid, 0.008, yy, -0.047, 0, -0.72, 0);        // 下翼细紫条
    addBox(0.036, 0.0042, 0.0050, neonPink, -0.040, yy, 0.023, 0, 0.50, 0);        // 刃根短高光
    addBox(0.036, 0.0042, 0.0050, neonPink, -0.040, yy, -0.023, 0, -0.50, 0);
    addBox(0.016, 0.0050, 0.020, neonEdge, 0.003, yy + sy * 0.0006, 0.0, 0, 0.0, 0); // 护手核心小菱形
    addBox(0.010, 0.0045, 0.044, neonMid, 0.043, yy, 0.0, 0, 0, 0);                // 扳机侧横条
  }
  // 护手侧面的机械夹层（深色小翼，增加体积）
  addBox(0.034, 0.060, 0.042, deep, 0.064, 0, 0.0, 0, 0, 0, 11);
  addBox(0.022, 0.070, 0.030, edgeMetal, -0.060, 0, 0.0, 0, 0, 0, 11);

  // —— 机械长柄：八棱握柄 + 分段金属环 + 紫纹 + 箭头徽记 + 棱角尾锤（参考 b_14.0 / y_13.3）——
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.030, 0.262, 8), grip);
  handle.rotation.z = -Math.PI / 2; handle.position.set(0.205, 0, 0); handle.renderOrder = 11; g.add(handle);
  // 握柄上下金属棱板（方盒感）
  addBox(0.230, 0.012, 0.040, deep, 0.205, 0.026, 0, 0, 0, 0, 11);
  addBox(0.230, 0.012, 0.040, deep, 0.205, -0.026, 0, 0, 0, 0, 11);
  // 分段金属环（4 道）+ 环间紫色侧面发光条
  for (let i = 0; i < 4; i++) {
    const x = 0.112 + i * 0.060;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0325, 0.0325, 0.013, 8), edgeMetal);
    ring.rotation.z = -Math.PI / 2; ring.position.set(x, 0, 0); ring.renderOrder = 11; g.add(ring);
    for (const sy of [1, -1]) {
      addBox(0.012, 0.0065, 0.040, neonMid, x + 0.029, sy * 0.0295, 0, 0, 0, 0, 12); // 侧面竖向紫条（参考图柄侧亮条）
    }
  }
  // 握柄长条紫纹（上下两面，两条平行）
  for (const sy of [1, -1]) {
    addBox(0.185, 0.006, 0.007, neonSoft, 0.21, sy * 0.0335, 0.010, 0, 0, 0, 12);
    addBox(0.185, 0.006, 0.007, neonSoft, 0.21, sy * 0.0335, -0.010, 0, 0, 0, 12);
    // 柄尾箭头 / X 徽记（y_13.3 官方橙/紫箭头纹）
    addBox(0.060, 0.0065, 0.008, neonPink, 0.318, sy * 0.0345, 0.014, 0, 0.62, 0, 12);
    addBox(0.060, 0.0065, 0.008, neonPink, 0.318, sy * 0.0345, -0.014, 0, -0.62, 0, 12);
  }
  // 尾锤：方形机械配重 + 紫色端面
  addBox(0.052, 0.062, 0.060, dark, 0.372, 0, 0, 0, 0, 0, 11);
  addBox(0.024, 0.070, 0.070, edgeMetal, 0.400, 0, 0, 0, 0, 0, 11);
  addBox(0.010, 0.048, 0.052, neonPink, 0.414, 0, 0, 0, 0, 0, 12);
  // 刀箍（habaki）：护手前方抱刃的深色钢套 + 细紫嵌条
  addBox(0.040, 0.030, 0.072, deep, -0.114, 0, centerZ(0.08) * 0.4, 0, 0, 0, 11);
  addBox(0.032, 0.005, 0.052, neonMid, -0.114, 0.019, centerZ(0.08) * 0.4, 0, 0, 0, 12);
  addBox(0.032, 0.005, 0.052, neonMid, -0.114, -0.019, centerZ(0.08) * 0.4, 0, 0, 0, 12);

  // S16.80：官方 Melee 原模全长 0.466m（-0.34~+0.126），镭切太刀原始全长 1.36m。
  // 修复 FOV 相机空间缩放后，按官方 Melee 手持比例收束到约 0.68m（≈1.46×官方刀），
  // 并把握柄中心（raw x≈0.205）对准官方挂点原点，保证右手真正握住柄、左手留在镜头内。
  g.scale.setScalar(0.62);
  g.position.set(-0.097, 0, 0);
  return g;
}

function buildSlashTrail() {
  const R0 = 0.93;
  function arc(width, color, op) {
    const seg = 30, a0 = -1.26, a1 = 1.16, pos = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = a0 + (a1 - a0) * u;
      const fade = Math.sin(Math.PI * u) ** 0.68;             // 两端收尖
      const rIn = R0 - width * fade * 0.5, rOut = R0 + width * fade * 0.5;
      pos.push(-Math.cos(a) * rIn, Math.sin(a) * rIn, 0, -Math.cos(a) * rOut, Math.sin(a) * rOut, 0);
    }
    for (let i = 0; i < seg; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 30; m.frustumCulled = false; return m;
  }
  const grp = new THREE.Group(); grp.name = 'leiqie-slash-trail';
  // 满级刀光：宽紫外焰 → 主紫弧 → 亮粉内弧 → 白芯（对应官方满级紫色能量刃挥砍）
  const R = 0.54;
  const haze = arc(0.30, 0x6a1cff, 0.32), outer = arc(0.18, 0x9b3dff, 0.62), inner = arc(0.080, 0xdfa6ff, 0.92), core = arc(0.026, 0xffffff, 1);
  for (const m of [haze, outer, inner, core]) m.geometry.scale(R / 0.93, R / 0.93, 1);
  grp.add(haze, outer, inner, core);
  grp.position.set(0.02, -0.02, -1.05);
  return { group: grp, mats: [haze.material, outer.material, inner.material, core.material], base: [0.32, 0.62, 0.92, 1] };
}


/**
 * S16.83 官方刀光残影带：直接采样官方刀身骨架在世界空间的「护手→刀尖」扫掠轨迹，
 * 生成随官方动作挥出的紫色全息能量残影（贴图用官方 Melee_Hologram_AR_Line_01，不再用自绘月牙）。
 */
function buildOfficialBladeRibbon() {
  const N = 24;
  const pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2), col = new Float32Array(N * 2 * 3);
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, vertexColors: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 32;
  const group = new THREE.Group(); group.name = 'leiqie-official-ribbon'; group.add(mesh);
  // S16.83 官方 VFX 贴图（Hologram AR_Line_01）改造成灰度 alpha 遮罩，叠在官方刀尖轨迹残影上（不再用彩色图导致彩虹扇）
  try {
    new THREE.TextureLoader().load('assets/weapons/official/textures/Hologram/Melee_Hologram_AR_Line_01.png', (tex) => {
      try {
        const cv = document.createElement('canvas'); cv.width = tex.image.width; cv.height = tex.image.height;
        const cx = cv.getContext('2d'); cx.drawImage(tex.image, 0, 0);
        const d = cx.getImageData(0, 0, cv.width, cv.height);
        for (let i = 0; i < d.data.length; i += 4) {
          const l = Math.max(d.data[i], d.data[i + 1], d.data[i + 2]);
          d.data[i] = d.data[i + 1] = d.data[i + 2] = l;
        }
        cx.putImageData(d, 0, 0);
        const at = new THREE.CanvasTexture(cv); at.wrapS = at.wrapT = THREE.RepeatWrapping; at.needsUpdate = true;
        mat.alphaMap = at; mat.needsUpdate = true;
      } catch (_) {}
    }, undefined, () => {});
  } catch (_) {}
  const samples = []; let rec = 0, fadeT = 0, dur = 0.30, active = false;
  function start(kind) {
    const cf = ({ light1: { rec: 0.13, dur: 0.18 }, light2: { rec: 0.15, dur: 0.20 }, light3: { rec: 0.13, dur: 0.18 }, light4: { rec: 0.13, dur: 0.18 }, heavy: { rec: 0.17, dur: 0.24 } })[kind] || { rec: 0.13, dur: 0.18 };
    samples.length = 0; rec = cf.rec; fadeT = cf.dur; dur = cf.dur; active = rec > 0;
    if (!active) group.visible = false;
  }
  const _b = new THREE.Vector3(), _t = new THREE.Vector3();
  function update(dt, leiqie) {
    if (!active && fadeT <= 0) { group.visible = false; return; }
    group.position.set(0, 0, 0); group.rotation.set(0, 0, 0); group.scale.set(1, 1, 1);
    const parent = group.parent;
    if (parent && leiqie) {
      leiqie.updateWorldMatrix(true, false);
      // 只取官方长弯刀刀刃前段（78%→100%）采样，生成贴合刀尖轨迹的细月牙残影带
      _b.set(-0.096, 1.17, 0); _t.set(-0.10, 1.26, 0);
      _b.applyMatrix4(leiqie.matrixWorld); _t.applyMatrix4(leiqie.matrixWorld);
      parent.worldToLocal(_b); parent.worldToLocal(_t);
      if (rec > 0) {
        rec = Math.max(0, rec - dt);
        samples.unshift({ b: _b.clone(), t: _t.clone(), age: 0 });
        // S16.87：只保留最近 0.13s 的刀尖扫掠，短促细亮贴合官方展示片的一闪，不再拖出大片半透明面
        for (const sm of samples) sm.age += dt;
        while (samples.length > N || (samples.length > 2 && samples[samples.length - 1].age > 0.13)) samples.pop();
      } else {
        for (const sm of samples) sm.age += dt;
      }
    }
    if (fadeT > 0) fadeT = Math.max(0, fadeT - dt);
    const n = samples.length;
    if (n < 2) { group.visible = false; return; }
    for (let i = 0; i < n; i++) {
      const sm = samples[i];
      const age = i / Math.max(1, n - 1);
      const taper = Math.pow(1 - age, 0.85);             // 尾端淡出
      const u = i / (n - 1);
      const o = i * 6;
      pos[o] = sm.b.x; pos[o + 1] = sm.b.y; pos[o + 2] = sm.b.z;
      pos[o + 3] = sm.t.x; pos[o + 4] = sm.t.y; pos[o + 5] = sm.t.z;
      // 颜色：刃口端白紫亮、护手端深紫暗，尾部随 age 时间衰减（加法混合下自然消隐）
      const lifeK = Math.max(0, 1 - sm.age / 0.13);
      const a = Math.pow(lifeK, 1.15) * (0.36 + 0.64 * u);
      // 内端深紫、刃尖粉白，中心叠加接近纯白的高光
      const r = 0.50 * a, g = 0.14 * a, b = 1.0 * a;
      const r2 = 1.0 * a, g2 = 0.86 * a, b2 = 1.0 * a;
      col[o] = r; col[o + 1] = g; col[o + 2] = b; col[o + 3] = r2; col[o + 4] = g2; col[o + 5] = b2;
      const q = i * 4; uv[q] = u * 3.0; uv[q + 1] = 0; uv[q + 2] = u * 3.0; uv[q + 3] = 1;
    }
    geo.setDrawRange(0, (n - 1) * 6);
    geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    const life = dur > 0 ? fadeT / dur : 0;
    mat.opacity = Math.min(0.92, life * 1.5);
    group.visible = mat.opacity > 0.02;
  }
  return { group, isOfficialRibbon: true, start, update, mats: [mat], base: [1] };
}

/**
 * 构建一套官方第一人称 rig（克隆手臂+武器，按配置挂骨/挂附件/建动作状态机）。
 * @param {string} agentId 项目特工 id（ko → kayo）
 * @param {string} weaponId 项目武器 id（tracer → Bandit, feral → Warden, knife → Melee）
 * @param {THREE.Texture|null} envTex 武器金属反射环境贴图
 */
export async function createOfficialFP(agentId, weaponId, envTex = null) {
  const gun = FP_GUN_BY_WEAPON[weaponId];
  if (!gun) throw new Error('no official fp weapon: ' + weaponId);
  const slug = FP_AGENT_SLUG[agentId] || agentId || 'jett';
  const base = 'assets/';
  const isMelee = gun === 'Melee';
  const [armsGltf, weaponGltf, fpGltf, gnGltf, cfg, exoData, holoWeapon] = await Promise.all([
    loadGLB(`${base}agents/fp/${slug}-fp.glb`),
    isMelee ? Promise.resolve(null) : loadGLB(`${base}weapons/official/${gun}.glb`),
    loadGLB(`${base}weapons/official/animations/FP_${gun}.glb`),
    isMelee ? Promise.resolve(null) : loadGLB(`${base}weapons/official/animations/GN_${gun}.glb`).catch(() => null),
    loadCfg(`${base}weapons/official/cfg/${gun}.json`),
    // S16.82：镭切满级使用 Riot 官方客户端解包的 Hologram 1P 官方动画数据（不再用自研关键帧）
    isMelee ? loadExoOfficialData().catch((e) => { console.warn('[exo] 官方动作数据加载失败', e); return null; }) : Promise.resolve(null),
    // S16.83：官方客户端解包的 EX.O Edge Lv2 武器模型 GLB + 材质贴图（不再用程序化建模）
    isMelee ? loadOfficialHologramWeapon(envTex).catch((e) => { console.warn('[exo] 官方武器模型加载失败', e); return null; }) : Promise.resolve(null),
  ]);

  const sc = cloneSkeleton(armsGltf.scene);
  const mh = cfg.MODEL_HELD_JSON || {};
  const wa = cfg.WEAPONS_ANIMS_JSON || {};
  const fpSettings = (mh.Settings && mh.Settings.FP) || {};

  // 武器：近战换成镭切太刀；枪械沿用官方 GLB 与附件约束
  let ws;
  let leiqie = null, trail = null, swipes = null;
  if (isMelee) {
    ws = new THREE.Group(); ws.name = 'leiqie-weapon-root';
    // S16.83：直接用 Riot 官方 EX.O Edge Lv2 武器 GLB（EQ_Melee_Hologram_Lv2_Skelmesh + 官方材质贴图）
    leiqie = holoWeapon || buildLeiqieKatana(envTex);
    leiqie.name = 'leiqie-exo-edge';
    ws.add(leiqie);
    // S16.88：官方 GLB 接入后只用官方 Swipe 刀光网格（不再叠加自研细月牙残影带，避免非官方观感）
    swipes = holoWeapon ? createExoSwipeFX() : null;
    trail = holoWeapon ? null : buildSlashTrail();
  } else {
    ws = cloneSkeleton(weaponGltf.scene);
    // 武器附件：FPExclusiveObjects（备用弹匣等）默认隐藏；Constraints 把独立弹匣/瞄具等静态件挂到武器骨骼上，随官方换弹/开火动画运动
    for (const raw of (mh.FPExclusiveObjects || [])) {
      const o = findNode(ws, raw); if (o) o.visible = false;
    }
    for (const c of (mh.Constraints || [])) {
      if (c.Type !== 'ObjectToBone' || !c.Bone || !c.SourceObject) continue;
      const bone = findNode(ws, c.Bone);
      const src = findNode(ws, c.SourceObject);
      if (!bone || !src || src === bone) continue;
      try { src.updateWorldMatrix(true, false); bone.updateWorldMatrix(true, false); bone.attach(src); } catch (e) {}
    }
  }

  // 材质：手臂用 Lambert（官方同款，避免皮肤发灰）；枪械保留 PBR 并挂环境反射
  const convArm = (m) => {
    const n = new THREE.MeshLambertMaterial({
      name: m.name || '',
      color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
      map: m.map || null,
      side: THREE.DoubleSide,
    });
    if (n.map) n.map.colorSpace = THREE.SRGBColorSpace;
    return n;
  };
  sc.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.length && mats.every((m) => /^(?:AB)?TP_/i.test((m && m.name) || ''))) { o.visible = false; return; }
    o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; o.renderOrder = 10;
    o.material = Array.isArray(o.material) ? o.material.map(convArm) : convArm(o.material);
  });
  if (!isMelee) {
    const convGun = (m) => {
      const n = m.clone();
      n.side = THREE.DoubleSide;
      if (n.map) n.map.colorSpace = THREE.SRGBColorSpace;
      if (envTex && n.isMeshStandardMaterial) { n.envMap = envTex; n.envMapIntensity = 0.95; }
      n.needsUpdate = true;
      return n;
    };
    ws.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; o.renderOrder = 11;
      o.material = Array.isArray(o.material) ? o.material.map(convGun) : convGun(o.material);
    });
  }

  // 挂点：枪械挂右手 R_WeaponMaster；镭切挂官方武器根骨 MasterWeapon（在 createExoRig 内完成）
  let cameraSpace = null;
  if (!isMelee) {
    const holder = findNode(sc, fpSettings.Bone || 'R_WeaponMaster') || sc.getObjectByName('R_WeaponMaster');
    if (!holder) throw new Error('official fp: R_WeaponMaster missing');
    holder.add(ws);
    const rot = fpSettings.Rotation || { X: 0, Y: 90, Z: 0 };
    ws.position.set(0, 0, 0);
    ws.rotation.set((rot.X || 0) * Math.PI / 180, (rot.Y || 0) * Math.PI / 180, (rot.Z || 0) * Math.PI / 180);
  }

  // 视图根：绕 Y +90°，把手臂 Camera 骨对齐到相机原点（与 valorstrike xvFPLoad 一致）
  const root = new THREE.Group();
  root.name = 'official-fp-root';
  root.add(sc);
  root.rotation.y = Math.PI / 2;
  sc.updateMatrixWorld(true);
  const camBone = sc.getObjectByName('Camera') || sc.getObjectByName('VFX_Camera');
  const camPos = camBone ? camBone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.67, 0);
  root.position.copy(camPos).negate();

  // 枪口节点（Muzzle 或 MuzzlePoint）
  const muzzle = isMelee ? null : (findNode(ws, 'Muzzle') || findNode(ws, 'MuzzlePoint'));

  // ───── 动作：按 cfg.SequenceLength 归一官方原始 24fps 导出时长（S16.77 修复枪/刀动作过慢） ─────
  const am = new THREE.AnimationMixer(sc);
  const gm = new THREE.AnimationMixer(ws);
  const fpClips = fpGltf.animations || [];
  const gnClips = (gnGltf && gnGltf.animations ? gnGltf.animations : []).concat(weaponGltf && weaponGltf.animations || []);
  const states = {};
  for (const e of (wa.Animations || [])) {
    const role = e.Translatable || e.Name; if (!role || states[role]) continue;
    const ac = clipOf(fpClips, e.Name);
    const gunClipName = e.WeaponAnimName || 'Idle';
    // 注意：武器 GLB 自带的 'Idle' 是检视/展示动画（手枪会竖起来），不是持枪待机；Idle 只播手臂 IdlePose
    const gc = (role !== 'Idle' || clipOf(gnGltf && gnGltf.animations || [], gunClipName)) ? clipOf(gnClips, gunClipName) : null;
    const armAction = ac ? am.clipAction(ac) : null;
    const gunAction = gc ? gm.clipAction(gc) : null;
    if (!armAction && !gunAction) continue;
    const armDur = ac ? ac.duration : 0, gunDur = gc ? gc.duration : 0;
    // 官方 SequenceLength 是游戏内秒；原始 glTF clip 时长通常为其 1.77~2.5 倍 → timeScale = raw / seq
    const seqDur = Number(e.SequenceLength) > 0.01 ? Number(e.SequenceLength) : Math.max(armDur, gunDur, 0.2);
    states[role] = {
      armAction, gunAction, armDur, gunDur, seqDur,
      armRate: armDur ? THREE.MathUtils.clamp(armDur / seqDur, 0.5, 8) : 1,
      gunRate: gunDur ? THREE.MathUtils.clamp(gunDur / seqDur, 0.5, 8) : 1,
    };
  }
  const idleState = states.Idle || states['IdlePose'] || null;

  // ───── S16.82 镭切 EX.O Edge 满级官方第一人称动作（Riot 官方 Hologram 1P 剪辑逐帧回放）─────
  let exo = null;
  if (isMelee && exoData) {
    exo = createExoRig({
      root, sc, weapon: ws, leiqie, am, data: exoData,
      trailTrigger: (heavy, kind) => startTrailKind(heavy, kind),
    });
  }

  let current = '';
  let oneShotLeft = 0;
  let swipeHideBlade = false;
  let energyKick = 0;
  let attackIdx = 0;
  let trailT = 0, trailDur = 0, trailDelay = 0, trailRoll = 0, trailDir = 1, trailBaseS = 0.9, trailWarm = false, trailKind = 'light1';

  function setActions(role, { once = false, armRate = 1, gunRate = 1, fade = 0.07, immediate = false, armOnce = once, gunOnce = once } = {}) {
    const st = states[role]; if (!st) return false;
    for (const r of Object.keys(states)) {
      if (r === role) continue;
      const os = states[r];
      for (const a of [os.armAction, os.gunAction]) if (a && a.isRunning()) a.fadeOut(fade);
    }
    if (st.armAction) {
      const a = st.armAction;
      a.reset();
      a.setLoop(armOnce ? THREE.LoopOnce : THREE.LoopRepeat, armOnce ? 1 : Infinity);
      a.clampWhenFinished = armOnce;
      a.setEffectiveTimeScale(armRate);
      a.setEffectiveWeight(1);
      if (immediate) { a.stopFading(); a.play(); } else { a.fadeIn(0.05).play(); }
    }
    if (st.gunAction) {
      const a = st.gunAction;
      a.reset();
      a.setLoop(gunOnce ? THREE.LoopOnce : THREE.LoopRepeat, gunOnce ? 1 : Infinity);
      a.clampWhenFinished = gunOnce;
      a.setEffectiveTimeScale(gunRate);
      a.setEffectiveWeight(1);
      if (immediate) { a.stopFading(); a.play(); } else { a.fadeIn(0.05).play(); }
    }
    current = role;
    return true;
  }
  function playIdle(immediate = false) {
    if (exo) return;
    if (!idleState) return;
    const role = states.Idle ? 'Idle' : 'IdlePose';
    setActions(role, { immediate, armRate: idleState.armRate, gunRate: idleState.gunRate });
  }
  function enterEquip(duration = 0.6) {
    if (exo) { exo.enterEquip(); if (leiqie) leiqie.visible = true; return; }
    const st = states.Equip;
    if (!st) { playIdle(); return; }
    const d = Math.max(0.18, duration || st.seqDur || 0.6);
    // S16.80：不再按目标时长压缩整段（会把抬起枪/刀的动作压成 80ms 闪一下），
    // 改为官方 1:1 节奏（raw/SequenceLength）播放前 d 秒，随后淡回 Idle。
    const armRate = st.armRate || 1;
    const gunRate = st.gunRate || 1;
    setActions('Equip', { once: true, armRate, gunRate, fade: 0.06 });
    oneShotLeft = Math.min(d, Math.max(0.26, st.seqDur || d));
  }
  function fire() {
    const role = states.Fire ? 'Fire' : (states['Alt Fire'] ? 'Alt Fire' : null);
    if (!role) return;
    const st = states[role];
    // 连发时重置同一段开火动作；timeScale 用 SequenceLength 归一，开火后 0.09~0.34s 回到待机
    for (const [a, rate] of [[st.armAction, st.armRate], [st.gunAction, st.gunRate]]) {
      if (!a) continue;
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveTimeScale(rate || 1); a.setEffectiveWeight(1); a.play();
    }
    for (const r of Object.keys(states)) {
      if (r === role) continue;
      const os = states[r];
      for (const a of [os.armAction, os.gunAction]) if (a && a.isRunning()) a.fadeOut(0.05);
    }
    current = role;
    oneShotLeft = Math.min(0.34, Math.max(0.10, st.seqDur || 0.28));
  }
  function enterReload(duration = 2.4) {
    const st = states.Reload; if (!st) return;
    const d = Math.max(0.5, duration || 2.4);
    const armRate = st.armDur ? THREE.MathUtils.clamp(st.armDur / d, 0.55, 10) : 1;
    const gunRate = st.gunDur ? THREE.MathUtils.clamp(st.gunDur / d, 0.55, 10) : 1;
    setActions('Reload', { once: true, armRate, gunRate, fade: 0.07 });
    oneShotLeft = d;
  }
  // S16.80：官方 FP_Melee 原始剪辑的有效挥刀窗口（原始时间轴，24fps 导出为游戏内 1/2.5 速）。
  // 例：Attack1 抬刀 0~0.4、横斩 0.4~0.8（游戏内 0.16~0.32s）→ 0.36s 回到待机正好覆盖完整一斩；
  // Attack2 是一套两段旋斩（0~0.3 + 0.4~0.56s）→ 0.56s；Alt 是抬刀+下劈 0~0.32s → 0.44s。
  // 以前用 armDur/target≈14× 把整条 4.79s 压进 0.34s，真正挥刀只占 50ms（1~2 帧），观感就是“没有官方动作”。
  const MELEE_WINDOW = {
    'Attack 1': { end: 0.36, delay: 0.06, dur: 0.26 },
    'Attack 2': { end: 0.56, delay: 0.04, dur: 0.46 },
    'Attack 3': { end: 0.36, delay: 0.06, dur: 0.26 },
    'Attack 4': { end: 0.36, delay: 0.06, dur: 0.26 },
    'Attack 5': { end: 0.36, delay: 0.06, dur: 0.26 },
    'Alt Attack': { end: 0.44, delay: 0.08, dur: 0.28 },
  };
  // S16.81 EX.O 满级动作配套刀光：每套动作的延迟/弧向/大小都不同（横斩横弧、竖劈竖弧）
  function startTrailKind(heavy, kind = 'light1') {
    energyKick = 1;
    // S16.89：官方动作播到挥砍帧时直接触发同段官方 Swipe 刀光（由 exo 官方剪辑窗口驱动）
    if (swipes) {
      try { swipes.trigger(heavy ? 'heavy' : kind); } catch (_) {}
      swipeHideBlade = kind !== 'equip';
      return;
    }
    if (!trail) return;
    if (trail.isOfficialRibbon) { trailKind = kind; trail.start(heavy ? 'heavy' : kind); return; }
    trailKind = kind;
    const conf = {
      equip:  { delay: 0.10, dur: 0.24, roll: -0.50, scale: 0.86, dir: 1 },
      light1: { delay: 0.095, dur: 0.25, roll: 0.98, scale: 1.00, dir: 1 },
      light2: { delay: 0.090, dur: 0.26, roll: -0.98, scale: 1.00, dir: -1 },
      light3: { delay: 0.095, dur: 0.27, roll: 0.58, scale: 1.08, dir: 1 },
      heavy:  { delay: 0.16, dur: 0.34, roll: 0.02, scale: 1.34, dir: 1 },
    }[kind] || { delay: 0.09, dur: 0.25, roll: 0.4, scale: 1.0, dir: 1 };
    if (!trailWarm) { trailWarm = true; for (const m of trail.mats) m.needsUpdate = true; }
    trailDur = conf.dur; trailDelay = conf.delay; trailT = trailDelay > 0 ? 0 : trailDur;
    trailDir = conf.dir; trailBaseS = conf.scale; trailRoll = conf.roll;
    trail.group.rotation.set(0, 0, trailRoll);
    trail.group.scale.set(trailBaseS * trailDir, trailBaseS, 1);
    for (const c of trail.group.children) c.visible = true;
    trail.group.visible = false;
    energyKick = 1;
  }
  function startTrail(heavy, combo, win) {
    if (exo) { startTrailKind(heavy, win && win.kind); return; }
    if (!trail) return;
    if (!trailWarm) { trailWarm = true; for (const m of trail.mats) m.needsUpdate = true; }
    const dir = combo % 2 === 0 ? 1 : -1;
    const dur = (win && win.dur) || (heavy ? 0.28 : 0.24);
    trailDur = dur; trailDelay = (win && win.delay) || 0; trailT = trailDelay > 0 ? 0 : dur;
    trailDir = dir; trailBaseS = heavy ? 1.06 : 0.9;
    trailRoll = dir * (heavy ? 0.26 : 0.38);
    trail.group.rotation.set(0, 0, trailRoll);
    trail.group.scale.set(trailBaseS * dir, trailBaseS, 1);
    for (const c of trail.group.children) c.visible = true;
    trail.group.visible = false;   // 等抬刀到位（trailDelay）再亮，和真正斩击对齐
    energyKick = 1;   // S16.78 满级能量刃鞘激发
  }
  function attack(heavy = false, combo = attackIdx) {
    if (exo) {
      // S16.89：只启动官方整段动作；官方刀光与隐藏刀身在 exo 播到官方挥砍帧时同帧触发（不再一按下就脱节弹刀光）
      exo.startAttack(heavy);
      oneShotLeft = 0;
      return;
    }
    const altRole = states['Alt Attack'] ? 'Alt Attack' : null;
    let role;
    if (heavy && altRole) {
      role = altRole; attackIdx = 0;
    } else {
      const roles = Object.keys(states).filter((r) => /^Attack \d$/i.test(r)).sort((a, b) => parseInt(a.slice(-1)) - parseInt(b.slice(-1)));
      if (roles.length) { attackIdx = (Math.max(0, combo | 0)) % Math.min(3, roles.length); role = roles[attackIdx]; attackIdx = (attackIdx + 1) % roles.length; }
      else role = altRole;
    }
    if (!role) return;
    const st = states[role];
    // S16.80：按官方 1:1 节奏（st.armRate = raw/SequenceLength）播放，只截有效挥刀窗口；
    // 不再把整条含静止保持的 4.79s/9.58s 剪辑压进 0.34s/0.40s（那会把斩击压成 1~2 帧）。
    const win = MELEE_WINDOW[role] || { end: heavy ? 0.44 : 0.36, delay: heavy ? 0.08 : 0.06, dur: heavy ? 0.28 : 0.24 };
    const armRate = st.armRate || 1;
    const gunRate = st.gunRate || 1;
    setActions(role, { once: true, armRate, gunRate, fade: 0.05 });
    oneShotLeft = win.end;
    startTrail(heavy, Math.max(0, combo | 0), win);
  }
  function updateTrailAndEnergy(dt) {
    if (trail && trail.isOfficialRibbon) {
      trail.update(dt, leiqie);
    } else if (trailDelay > 0) {
      trailDelay = Math.max(0, trailDelay - dt);
      if (trailDelay > 0 && trail) trail.group.visible = false;
      else if (trail) trailT = trailDur;
    }
    if (trail && !trail.isOfficialRibbon && trailT > 0) {
      trailT = Math.max(0, trailT - dt);
      const k = trailT / Math.max(0.001, trailDur), vis = k > 0;
      trail.group.visible = vis;
      if (vis) {
        const o = Math.pow(k, 1.35);
        trail.mats[0].opacity = trail.base[0] * o; trail.mats[1].opacity = trail.base[1] * o; trail.mats[2].opacity = trail.base[2] * o;
        const sw = (1 - k);
        trail.group.rotation.z = trailRoll + trailDir * sw * 0.55;
        const sc = trailBaseS * (1 + sw * 0.10);
        trail.group.scale.set(sc * trailDir, sc, 1);
      }
    }
    if (leiqie && leiqie.userData.energy) {
      const en = leiqie.userData.energy;
      const tt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.0042;
      if (exo) {
        // S16.83：官方 EX.O Edge Lv2 能量刃变化——切刀 EquipLv2 阶段全息刃从护手扫描式展开，挥砍峰值变宽提亮
        energyKick = Math.max(0, energyKick - dt * 3.4);
        const kick = Math.max(0, Math.min(1, energyKick));
        const h = Math.max(0, Math.min(1, exo.heat));
        const hk = Math.max(h, kick);
        const pulse = 0.86 + 0.10 * Math.sin(tt) + 0.05 * Math.sin(tt * 2.7 + 1.1);
        if (en.official) {
          const clip = exo.clip, tt2 = exo.time, dd = Math.max(0.01, exo.duration || 1);
          // S16.99：不再缩放整个武器 group（旧版切刀把刀柄/护手一起压扁拉长，明显不是官方）；
          // 切刀的全息刃展开改由官方材质 shader 的 uReveal 沿刀身 +Y 从护手扫向刀尖。
          let reveal = 1.0;
          if (clip === 'EquipLv2') {
            const u = Math.min(1, Math.max(0, tt2 / dd));
            const r = Math.min(1, Math.max(0, (u - 0.04) / 0.42));
            reveal = r * r * (3 - 2 * r);
          }
          if (en.group) en.group.scale.set(1, 1, 1);
          if (en.bladeMat && en.bladeMat.isShaderMaterial) {
            const bm = en.bladeMat;
            bm.uniforms.uTime.value = tt;
            bm.uniforms.uReveal.value = reveal;
            bm.uniforms.uHeat.value = clip === 'EquipLv2' ? 0 : Math.min(1, Math.max(hk, kick * 0.92));
            bm.uniforms.uAlpha.value = 1.0;
          }
          const linePulse = clip === 'EquipLv2' ? (0.55 + 0.45 * reveal) * (0.92 + 0.08 * Math.sin(tt)) : pulse;
          for (const e of en.mats) e.mat.opacity = Math.min(1, e.base * linePulse);
          // 官方挥砍热区（exo.heat）+ 按下瞬间 kick → 刀身自发光/全息纹路爆亮偏粉白，还原展示片一闪
          if (clip !== 'EquipLv2') {
            const k = Math.max(hk, kick * 0.92);
            if (en.bladeMat && !en.bladeMat.isShaderMaterial) {
              const hot = Math.min(1, k);
              en.bladeMat.emissiveIntensity = en.baseEmissive * (1 + hot * 3.6 + kick * 1.6);
              if (en.baseEmissiveColor && en.hotEmissiveColor) en.bladeMat.emissive.copy(en.baseEmissiveColor).lerp(en.hotEmissiveColor, hot);
            }
            if (en.linesMat) {
              en.linesMat.opacity = Math.min(1, 0.96 * pulse + kick * 0.30);
              if (en.baseLinesColor && en.hotLinesColor) en.linesMat.color.copy(en.baseLinesColor).lerp(en.hotLinesColor, kick);
            }
          } else {
            if (en.bladeMat && !en.bladeMat.isShaderMaterial) {
              en.bladeMat.emissiveIntensity = en.baseEmissive;
              if (en.baseEmissiveColor) en.bladeMat.emissive.copy(en.baseEmissiveColor);
            }
            if (en.linesMat && en.baseLinesColor) en.linesMat.color.copy(en.baseLinesColor);
          }
        } else {
          const kk = pulse * (1 + h * 2.6);
          for (const e of en.mats) e.mat.opacity = Math.min(1, e.base * kk);
          if (en.group) en.group.scale.set(1 + h * 0.28, 1 + h * 0.50, 1 + h * 0.38);
        }
      } else {
        energyKick = Math.max(0, energyKick - dt * 2.4);
        const pulse = 0.86 + 0.10 * Math.sin(tt) + 0.05 * Math.sin(tt * 2.7 + 1.1);
        const kk = pulse * (1 + Math.min(1, energyKick) * 2.0);
        for (const e of en.mats) e.mat.opacity = Math.min(1, e.base * kk);
      }
    }
  }
  function update(dt) {
    if (exo) {
      am.update(dt);          // 无激活 action（官方数据直接写骨骼）
      exo.update(dt);         // 官方 Hologram 1P 官方剪辑
      updateTrailAndEnergy(dt);
      if (swipes) {
        try { swipes.update(dt); } catch (_) {}
        // 仅攻击的官方刀光期间隐藏实体刀身（切刀扫描展开不隐藏），刀光结束立即恢复
        if (!swipes.active) swipeHideBlade = false;
        if (leiqie) leiqie.visible = !(swipeHideBlade && swipes.active);
      }
      return;
    }
    if (oneShotLeft > 0) {
      oneShotLeft -= dt;
      if (oneShotLeft <= 0 && current !== 'Idle' && current !== 'IdlePose') playIdle();
    }
    updateTrailAndEnergy(dt);
    am.update(dt);
    gm.update(dt);
  }
  function muzzleWorld(out) {
    root.updateMatrixWorld(true);
    if (muzzle) { muzzle.getWorldPosition(out); return true; }
    return false;
  }
  function dispose() {
    try { am.stopAllAction(); gm.stopAllAction(); } catch (e) {}
    if (trail && trail.group) trail.group.removeFromParent();
    if (swipes) { try { swipes.group.removeFromParent(); swipes.dispose(); } catch (_) {} }
    root.removeFromParent();
    root.traverse((o) => { if (o.isMesh && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } });
  }
  /** 供测试/动画调试读取归一后的动作时长（秒） */
  function debugState() {
    const o = {}; for (const [r, s] of Object.entries(states)) o[r] = { seqDur: +s.seqDur.toFixed(3), armDur: +s.armDur.toFixed(3), armRate: +s.armRate.toFixed(2) };
    return o;
  }

  // 先播 Idle 定住第一帧姿态（immediate 权重=1，避免首帧绑定 T-pose），再播放 Equip
  if (exo) {
    am.update(0);
    try { exo.update(0); } catch (_) {}
  } else if (idleState) { playIdle(true); am.update(0); gm.update(0); }
  sc.updateMatrixWorld(true);

  function debugFreezeTrail(kind = 'light1') {
    startTrailKind(kind === 'heavy', kind);
    trailDelay = 0; trailDur = 1000; trailT = 1000;
    if (trail) {
      trail.group.visible = true;
      trail.group.rotation.set(0, 0, trailRoll);
      trail.group.scale.set(trailBaseS * trailDir, trailBaseS, 1);
      for (let i = 0; i < trail.mats.length; i++) trail.mats[i].opacity = trail.base[i];
    }
  }
  function debugClearTrail() {
    trailT = 0; trailDelay = 0;
    if (trail) trail.group.visible = false;
  }
  return {
    root, cameraSpace, exo, scene: sc, weapon: ws, muzzle, agentId, weaponId, gun, isMelee,
    debugFreezeTrail, debugClearTrail,
    clips: Object.keys(states),
    enterEquip, fire, enterReload, attack, update, muzzleWorld, dispose, debugState,
    trailGroup: trail ? trail.group : null,
    swipeGroup: swipes ? swipes.group : null,
    swipes,
    get trailActive() { return !!(trail && trailT > 0); },
  };
}

/** 供测试/调试：清空缓存 */
export function _clearOfficialFPCache() { _glbCache.clear(); _cfgCache.clear(); }