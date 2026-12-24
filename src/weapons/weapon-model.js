// S7 武器第一人称模型：按国服原皮参考图逐把程序化拼装（20 枪 + 近战刀）
// 坐标约定：+X 为枪口方向，+Y 向上，Z 为枪身宽度方向；原点在扳机 / 握把附近，y=0 为枪管轴线。
// 参考图存档：docs/refs/weapons/*.jpg（Vandal / Phantom / Sheriff / Operator / Classic / Spectre / Odin / Judge /
// Ghost / Stinger / Ares / Marshal / Bulldog / Guardian / Outlaw / Knife / 悍狼 / 追猎 / 全武器线稿）
import * as THREE from 'three';
import { createMuzzleFlash } from './muzzle-flash.js?v=8f465976';
import { FEEL, feelKickPulse } from './feel.js?v=36091ada';
import { createOfficialFP, isOfficialFPWeapon } from './official-fp.js?v=f3721e00';

// ─────────── 材质（原皮默认配色：石墨黑 / 枪钢灰 / 哑光聚合物 / 少量金属银与橙黄准星点） ───────────
let _mats = null;
// S16.47：程序化枪钢/聚合物表面贴图（擦痕反照率 + 粗糙度变化 + 细颗粒法线）。
// 之前所有枪体都是纯色材质，受光后像一块塑料板；加贴图后套筒/机匣出现真实金属拉丝、划痕和粗糙度斑驳。
let _gunTex = null;
function gunSurfaceTextures() {
  if (_gunTex) return _gunTex;
  if (typeof document === 'undefined') return null;
  const S = 256;
  const rnd = (i) => { const z = Math.sin(i * 127.1 + 311.7) * 43758.5453; return z - Math.floor(z); };
  // 反照率：中性灰底 + 拉丝/细小划痕 + 油污斑
  const ca = document.createElement('canvas'); ca.width = ca.height = S; const xa = ca.getContext('2d');
  xa.fillStyle = '#d2d2d2'; xa.fillRect(0, 0, S, S);
  for (let i = 0; i < 180; i++) {
    const y = rnd(i) * S, x0 = rnd(i + 100) * S, len = 20 + rnd(i + 200) * 180;
    xa.strokeStyle = `rgba(${rnd(i + 300) > 0.5 ? '245,245,245' : '120,120,120'},${0.08 + rnd(i + 400) * 0.12})`;
    xa.lineWidth = 0.5 + rnd(i + 500) * 1.1; xa.beginPath(); xa.moveTo(x0, y); xa.lineTo(x0 + len, y + (rnd(i + 600) - 0.5) * 3); xa.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const x = rnd(i + 700) * S, y = rnd(i + 800) * S, r = 3 + rnd(i + 900) * 9;
    const g = xa.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(70,68,64,0.10)'); g.addColorStop(1, 'rgba(70,68,64,0)');
    xa.fillStyle = g; xa.beginPath(); xa.arc(x, y, r, 0, 6.3); xa.fill();
  }
  // 粗糙度：底色均匀 + 亮划痕更粗糙 + 磨亮区更光滑
  const cr = document.createElement('canvas'); cr.width = cr.height = S; const xr = cr.getContext('2d');
  xr.fillStyle = '#c8c8c8'; xr.fillRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) {
    const y = rnd(i + 20) * S, x0 = rnd(i + 120) * S, len = 20 + rnd(i + 220) * 150;
    xr.strokeStyle = `rgba(${rnd(i + 320) > 0.45 ? '245,245,245' : '115,115,115'},${0.18 + rnd(i + 420) * 0.32})`;
    xr.lineWidth = 0.5 + rnd(i + 520) * 1.2; xr.beginPath(); xr.moveTo(x0, y); xr.lineTo(x0 + len, y + (rnd(i + 620) - 0.5) * 2); xr.stroke();
  }
  // 法线：细颗粒高度场 Sobel
  const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = (Math.sin(x * 0.11 + y * 0.07) + Math.sin(x * 0.31 - y * 0.23) * 0.6 + (rnd(y * 256 + x) - 0.5) * 1.4) * 0.5;
    hgt[y * S + x] = n;
  }
  const cn = document.createElement('canvas'); cn.width = cn.height = S; const xn = cn.getContext('2d');
  const img = xn.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = (xx, yy) => hgt[((yy + S) % S) * S + ((xx + S) % S)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.32, dy = (at(x, y + 1) - at(x, y - 1)) * 0.32;
    const nz = 1, il = 1 / Math.hypot(dx, dy, nz);
    const k = (y * S + x) * 4; img.data[k] = Math.round((-dx * il * 0.5 + 0.5) * 255); img.data[k + 1] = Math.round((-dy * il * 0.5 + 0.5) * 255); img.data[k + 2] = Math.round((nz * il * 0.5 + 0.5) * 255); img.data[k + 3] = 255;
  }
  xn.putImageData(img, 0, 0);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 2.2); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  _gunTex = { albedo: mk(ca, true), rough: mk(cr, false), normal: mk(cn, false) };
  return _gunTex;
}

let _stipTex = null;
function stippleTextures() {
  if (_stipTex) return _stipTex;
  if (typeof document === 'undefined') return null;
  const S = 128;
  const rnd = (i) => { const z = Math.sin(i * 73.1 + 19.7) * 43758.5453; return z - Math.floor(z); };
  const mk = (draw, srgb) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); draw(x, S);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(34, 34); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const albedo = mk((x, S) => {
    x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, S, S);
    for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 16; gx++) {
      const cx = gx * 8 + (gy % 2) * 4 + 2, cy = gy * 8 + 2;
      const v = rnd(gy * 31 + gx * 17);
      x.fillStyle = `rgba(${v > 0.5 ? '250,250,250' : '90,90,90'},${0.13 + v * 0.10})`;
      x.beginPath(); x.arc(cx + (v - 0.5) * 1.5, cy + (rnd(gx * 7 + gy * 3) - 0.5) * 1.5, 1.5 + v * 0.8, 0, 6.3); x.fill();
    }
  }, true);
  const rough = mk((x, S) => {
    x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, S, S);
    for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 16; gx++) {
      x.fillStyle = 'rgba(50,50,50,0.55)'; x.beginPath(); x.arc(gx * 8 + (gy % 2) * 4 + 2, gy * 8 + 2, 2.0, 0, 6.3); x.fill();
    }
  }, false);
  const normal = mk((x, S) => {
    const img = x.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const row = Math.floor(y / 8), off = (row % 2) * 4, cx = ((xx - off + 8) % 8) - 4, cy = (y % 8) - 4;
      const d = Math.sqrt(cx * cx + cy * cy), k = (y * S + xx) * 4;
      const nx = d < 3.4 ? -(cx / 3.4) * 0.75 : 0, ny = d < 3.4 ? -(cy / 3.4) * 0.75 : 0;
      img.data[k] = 128 + nx * 127; img.data[k + 1] = 128 + ny * 127; img.data[k + 2] = 150 + (d < 3.4 ? 60 : 0); img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, false);
  _stipTex = { albedo, rough, normal };
  return _stipTex;
}

export function weaponMaterials() {
  if (_mats) return _mats;
  const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  _mats = {
    // S16.61：按官方原皮参考（STANDARD VANDAL / CLASSIC）压暗并去掉塑料亮白——原皮是深石墨哑光聚合物 + 枪钢灰，靠粗糙度差与倒角反光读层次
    gun: std(0x40454d, 0.24, 0.48),
    gunLight: std(0x393e46, 0.22, 0.50),
    gunDark: std(0x24282d, 0.16, 0.60),
    gunEdge: std(0x70767f, 0.44, 0.36),
    polymer: std(0x272b31, 0.04, 0.80),
    polymerLight: std(0x343940, 0.05, 0.72),
    polymerGrip: std(0x1e2126, 0.05, 0.90),
    rubber: std(0x0e0f11, 0.02, 0.96),
    steel: std(0x9da1a6, 0.80, 0.28),
    chrome: std(0xc6c9cd, 0.88, 0.20),
    darkSlot: std(0x050607, 0.10, 0.96),
    brass: std(0xc79a43, 0.76, 0.32),
    shellRed: std(0x8f2c23, 0.30, 0.58),
    accent: std(0xd88129, 0.36, 0.48),
    gold: std(0xbf9952, 0.70, 0.34),
    glassLens: std(0x173a4d, 0.85, 0.06, { emissive: 0x0c2634, emissiveIntensity: 0.9 }),
    // 第一人称半指战术手套 / 袖口 / 皮肤
    glove: std(0x25282d, 0.03, 0.90),
    glovePad: std(0x3a4048, 0.06, 0.80),
    sleeve: std(0x232930, 0.02, 0.94),
    sleeveCuff: std(0x2c333b, 0.04, 0.88),
    skin: std(0x6f4d40, 0.0, 0.66),
    skinShade: std(0x5e4135, 0.0, 0.74),
    nail: std(0xb18a75, 0.0, 0.40),
  };
  // 给金属/聚合物枪体挂表面贴图（枪身、套筒、护木、握把、瞄具）；纯色小件/发光件保持原样
  const gt = gunSurfaceTextures();
  if (gt) {
    for (const k of ['gun', 'gunLight', 'gunDark', 'gunEdge', 'polymer', 'polymerLight', 'steel', 'chrome']) {
      const m = _mats[k];
      m.map = gt.albedo; m.roughnessMap = gt.rough; m.normalMap = gt.normal;
      m.normalScale = new THREE.Vector2(k === 'polymer' || k === 'polymerLight' ? 0.42 : 0.28, k === 'polymer' || k === 'polymerLight' ? 0.42 : 0.28);
      m.color.multiplyScalar(1.04);
      m.needsUpdate = true;
    }
  }
  // S16.61：织物/皮肤微纹理（无 DOM 环境跳过），手套与袖子不再是一块光滑橡皮泥
  const ft = handSurfaceTextures();
  if (ft) {
    for (const k of ['glove', 'glovePad', 'sleeve', 'sleeveCuff']) {
      const m = _mats[k];
      m.map = ft.albedo; m.roughnessMap = ft.rough; m.normalMap = ft.normal;
      m.normalScale = new THREE.Vector2(0.55, 0.55);
      m.needsUpdate = true;
    }
    _mats.skin.normalMap = ft.skinNormal; _mats.skin.normalScale = new THREE.Vector2(0.16, 0.16);
    _mats.skinShade.normalMap = ft.skinNormal; _mats.skinShade.normalScale = new THREE.Vector2(0.16, 0.16);
    _mats.glove.map = ft.albedo;
  }
  // S16.61：聚合物握把防滑颗粒（点阵凹凸 + 粗糙度 + 反照率），用于原皮握把/护木防滑区
  const st = stippleTextures();
  if (st) {
    const mg = _mats.polymerGrip;
    mg.map = st.albedo; mg.roughnessMap = st.rough; mg.normalMap = st.normal;
    mg.normalScale = new THREE.Vector2(0.52, 0.52);
    mg.needsUpdate = true;
  }
  return _mats;
}

let _handTex = null;
function handSurfaceTextures() {
  if (_handTex) return _handTex;
  if (typeof document === 'undefined') return null;
  const S = 128;
  const rnd = (i) => { const z = Math.sin(i * 91.7 + 17.3) * 43758.5453; return z - Math.floor(z); };
  const mk = (draw, srgb) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); draw(x, S);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const albedo = mk((x, S) => {
    x.fillStyle = '#e2e2e2'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const gx = Math.floor(rnd(i) * S), gy = Math.floor(rnd(i + 50) * S);
      x.fillStyle = `rgba(${rnd(i + 100) > 0.5 ? '255,255,255' : '110,110,110'},${0.12 + rnd(i + 150) * 0.16})`;
      x.fillRect(gx, gy, 2, 1);
    }
    for (let y = 0; y < S; y += 4) { x.fillStyle = 'rgba(70,70,70,0.08)'; x.fillRect(0, y, S, 1); }
  }, true);
  const rough = mk((x, S) => {
    x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(90,90,90,${0.3})`; x.fillRect(Math.floor(rnd(i) * S), Math.floor(rnd(i + 70) * S), 3, 2); }
  }, false);
  const normal = mk((x, S) => {
    const img = x.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const k = (y * S + xx) * 4, n = (rnd(y * 13 + xx * 7) - 0.5) * 2 + Math.sin((xx + y) * 0.9) * 0.35;
      img.data[k] = 128 + n * 34; img.data[k + 1] = 128 + (rnd(y * 5 + xx * 11) - 0.5) * 68; img.data[k + 2] = 245; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, false);
  const skinNormal = mk((x, S) => {
    const img = x.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const k = (y * S + xx) * 4, n = (rnd(y * 17 + xx * 3) - 0.5) * 1.3;
      img.data[k] = 128 + n * 12; img.data[k + 1] = 128 + (rnd(y * 9 + xx * 19) - 0.5) * 24; img.data[k + 2] = 240; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, false);
  _handTex = { albedo, rough, normal, skinNormal };
  return _handTex;
}

/** 为武器材质挂上环境反射贴图（只影响枪模，不改变场景曝光） */
export function applyWeaponEnvironment(envTex, intensity = 0.5) {
  const mats = weaponMaterials();
  for (const k of Object.keys(mats)) {
    const m = mats[k];
    m.envMap = envTex;
    m.envMapIntensity = intensity * (m.metalness >= 0.6 ? 1.1 : m.metalness >= 0.32 ? 0.60 : m.metalness >= 0.12 ? 0.26 : 0.12);
    m.needsUpdate = true;
  }
}

// ─────────── 几何辅助 ───────────
/** 圆角矩形点集（逆时针） */
function rrect(x1, y1, x2, y2, r = 0.008) {
  r = Math.min(r, (x2 - x1) / 2 - 0.0005, (y2 - y1) / 2 - 0.0005);
  const pts = [];
  const corner = (cx, cy, a0) => { for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(x2 - r, y1 + r, -Math.PI / 2);
  corner(x2 - r, y2 - r, 0);
  corner(x1 + r, y2 - r, Math.PI / 2);
  corner(x1 + r, y1 + r, Math.PI);
  return pts;
}
function extrude(pts, depth, mat, holes = null, bevel = 0.0022) {
  const shape = new THREE.Shape();
  pts.forEach((p, i) => (i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1])));
  shape.closePath();
  if (holes) for (const h of holes) {
    const path = new THREE.Path();
    h.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
    path.closePath();
    shape.holes.push(path);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, steps: 1, curveSegments: 12,
  });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, mat);
}
/** S16.62：沿 X 轴的圆角矩形截面放样体（真正有体积与圆角过渡的枪身/套筒，替代扁平 2D 拉伸板）
 *  sections: [{ x, cy, cz, hy, hz, r }]（y 上下半高 hy、z 宽度半宽 hz、圆角半径 r）
 *  subdiv: 关键截面之间的 Catmull-Rom 细分段数（默认 3），生成连续的曲面高光。 */
function loftX(sections, mat, { subdiv = 3, arcSeg = 5, capStart = true, capEnd = true } = {}) {
  const F = ['x', 'cy', 'cz', 'hy', 'hz', 'r'];
  const key = sections.map(s => ({
    x: s.x, cy: s.cy || 0, cz: s.cz || 0, hy: s.hy, hz: s.hz,
    r: Math.max(0.0008, s.r ?? Math.min(s.hy, s.hz) * 0.4),
  }));
  const samp = [];
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  for (let i = 0; i < key.length - 1; i++) {
    const a = key[Math.max(0, i - 1)], b = key[i], c = key[i + 1], d = key[Math.min(key.length - 1, i + 2)];
    const steps = Math.max(1, subdiv);
    for (let k = 0; k < steps; k++) {
      const t = k / steps, o = {};
      for (const f of F) o[f] = cr(a[f], b[f], c[f], d[f], t);
      o.hy = Math.max(0.0012, o.hy); o.hz = Math.max(0.0012, o.hz);
      o.r = Math.max(0.0008, Math.min(o.r, o.hy - 0.0002, o.hz - 0.0002));
      samp.push(o);
    }
  }
  const last = key[key.length - 1];
  samp.push({ ...last, r: Math.max(0.0008, Math.min(last.r, last.hy - 0.0002, last.hz - 0.0002)) });
  // 统一按 x 升序（法线朝外）
  if (samp[0].x > samp[samp.length - 1].x) samp.reverse();
  const P = 4 * (arcSeg + 1);
  const ringPts = (s) => {
    const pts = [];
    const centers = [
      [s.hy - s.r, s.hz - s.r, 0],            // 上右
      [-(s.hy - s.r), s.hz - s.r, Math.PI / 2], // 下右
      [-(s.hy - s.r), -(s.hz - s.r), Math.PI],  // 下左
      [s.hy - s.r, -(s.hz - s.r), Math.PI * 1.5], // 上左
    ];
    for (let c = 0; c < 4; c++) {
      const [y0, z0, a0] = centers[c];
      for (let k = 0; k <= arcSeg; k++) {
        const a = a0 + (k / arcSeg) * Math.PI / 2;
        const y = s.cy + y0 + Math.cos(a) * s.r;
        const z = s.cz + z0 + Math.sin(a) * s.r;
        pts.push([s.x, y, z]);
      }
    }
    return pts;
  };
  const pos = [], uv = [], idx = [];
  const xmin = samp[0].x, xmax = samp[samp.length - 1].x, xlen = Math.max(0.001, xmax - xmin);
  for (let i = 0; i < samp.length; i++) {
    const pts = ringPts(samp[i]);
    for (let j = 0; j < P; j++) {
      pos.push(...pts[j]);
      uv.push((samp[i].x - xmin) / xlen, j / P);
    }
  }
  for (let i = 0; i < samp.length - 1; i++) {
    for (let j = 0; j < P; j++) {
      const j2 = (j + 1) % P;
      const a = i * P + j, b = (i + 1) * P + j, c = i * P + j2, d = (i + 1) * P + j2;
      idx.push(a, c, b, c, d, b);
    }
  }
  // 端盖（单独顶点，保持端面硬边）
  const addCap = (s, flip) => {
    const pts = ringPts(s);
    const ci = pos.length / 3;
    pos.push(s.x, s.cy, s.cz); uv.push(flip ? 0 : 1, 0.5);
    const base = pos.length / 3;
    for (let j = 0; j < P; j++) { pos.push(...pts[j]); uv.push(j / P, 0.5); }
    for (let j = 0; j < P; j++) {
      const a = base + j, b = base + (j + 1) % P;
      if (flip) idx.push(ci, b, a); else idx.push(ci, a, b);
    }
  };
  if (capStart) addCap(samp[0], true);
  if (capEnd) addCap(samp[samp.length - 1], false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

function box(w, h, d, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function cylX(r, len, x, y, z, mat, r2 = r, seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), mat);
  m.rotation.z = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}
function cylY(r, len, x, y, z, mat, r2 = r, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), mat);
  m.position.set(x, y, z);
  return m;
}
function cylZ(r, len, x, y, z, mat, r2 = r, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}
/** 在枪身两侧贴一块薄板（pts 为 XY 绝对坐标），用于装甲面板 / 握把片 / 散热槽等 */
function plate(g, pts, halfW, thick, mat, bevel = 0.0012) {
  for (const side of [1, -1]) {
    const m = extrude(pts, thick, mat, null, bevel);
    m.position.z = side * (halfW + thick / 2 - 0.0008);
    g.add(m);
  }
}
/** 两侧细缝（面板线） */
function seam(g, x, y, len, halfW, vert = false, mat = null, w = 0.0022, thick = 0.003) {
  mat = mat || weaponMaterials().darkSlot;
  for (const side of [1, -1]) {
    const b = vert ? box(w, len, thick, x, y, side * (halfW + thick / 2 - 0.0008), mat)
      : box(len, w, thick, x, y, side * (halfW + thick / 2 - 0.0008), mat);
    g.add(b);
  }
}
/** 两侧螺栓 */
function boltHead(g, x, y, halfW, mat = null, r = 0.0065) {
  mat = mat || weaponMaterials().steel;
  for (const side of [1, -1]) {
    g.add(cylZ(r, 0.005, x, y, side * (halfW + 0.0012), mat, r, 10));
    g.add(box(r * 1.1, r * 0.28, 0.0022, x, y, side * (halfW + 0.0036), weaponMaterials().gunDark));
  }
}
function pin(g, x, y, halfW, mat = null, r = 0.0042) {
  mat = mat || weaponMaterials().gunDark;
  for (const side of [1, -1]) g.add(cylZ(r, 0.004, x, y, side * (halfW + 0.0008), mat, r, 10));
}
function rail(x1, x2, y, z = 0, mat) {
  mat = mat || weaponMaterials().gunDark;
  const g = new THREE.Group();
  const w = x2 - x1, cx = (x1 + x2) / 2;
  g.add(box(w, 0.007, 0.027, cx, y + 0.0035, z, mat));
  const n = Math.max(1, Math.floor(w / 0.02));
  for (let i = 0; i < n; i++) g.add(box(0.011, 0.005, 0.031, x1 + (i + 0.5) * (w / n), y + 0.009, z, mat));
  return g;
}
/** 两侧圆角长孔（散热孔 / 减重孔），pts 数组每项 [x1,y1,x2,y2,r] */
function sideVents(g, halfW, list, mat = null, thick = 0.004) {
  mat = mat || weaponMaterials().darkSlot;
  for (const [x1, y1, x2, y2, r] of list) plate(g, rrect(x1, y1, x2, y2, r ?? 0.004), halfW, thick, mat, 0.0008);
}
/** 顶部散热槽 / 导轨槽 */
function slots(x1, x2, y, h, n, z, mat, depth = 0.05) {
  const g = new THREE.Group();
  const w = (x2 - x1) / n;
  for (let i = 0; i < n; i++) g.add(box(w * 0.52, h, depth, x1 + (i + 0.5) * w, y, z, mat));
  return g;
}
/** 准星座（前）：底座 + 中柱 + 护耳，柱尖 = sightY（与照门缺口同高） */
function sightFront(g, x, yBase, mat, m, { sightY = yBase + 0.04, w = 0.034, accent = true, ears = true } = {}) {
  const baseH = 0.01;
  g.add(box(0.034, baseH, w, x, yBase + baseH / 2, 0, mat));
  const h = Math.max(0.008, sightY - (yBase + baseH));
  g.add(box(0.009, h, 0.009, x, yBase + baseH + h / 2, 0, mat));
  if (ears) for (const sgn of [1, -1]) {
    const eh = h * 1.02 + 0.008;
    g.add(box(0.014, eh, 0.005, x, yBase + baseH + eh / 2, sgn * w * 0.38, mat));
    g.add(box(0.018, 0.004, 0.007, x, yBase + baseH + eh + 0.002, sgn * w * 0.38, weaponMaterials().gunEdge));
  }
  if (accent) g.add(box(0.011, 0.007, 0.011, x, sightY - 0.002, 0, m.accent));
  else g.add(box(0.008, 0.005, 0.008, x, sightY - 0.002, 0, m.gunEdge));
}
/** 照门（后）：底座 + 抬高照门座（实心）+ 两侧短护耳，缺口顶 = sightY（贴近相机时不遮挡视野） */
function sightRear(g, x, yBase, mat, { sightY = yBase + 0.03, w = 0.034 } = {}) {
  const mm = weaponMaterials();
  const baseH = 0.01, earH = 0.016;
  const pedTop = Math.max(yBase + baseH + 0.004, sightY - earH);
  g.add(box(0.034, baseH, w, x, yBase + baseH / 2, 0, mat));
  // 抬高照门座
  const ph = pedTop - (yBase + baseH);
  g.add(box(0.026, ph, w * 0.66, x, yBase + baseH + ph / 2, 0, mat));
  g.add(box(0.03, 0.0045, w * 0.7, x, pedTop + 0.0022, 0, mm.gunEdge));
  g.add(box(0.03, 0.004, w * 0.74, x, yBase + baseH + 0.002, 0, mm.gunDark));
  // 两侧短护耳（顶部 = sightY）+ 顶缘高光
  for (const sgn of [1, -1]) {
    const zc = sgn * w * 0.3;
    g.add(box(0.016, earH, w * 0.19, x - 0.002, pedTop + earH / 2, zc, mat));
    g.add(box(0.02, 0.004, w * 0.22, x - 0.002, sightY + 0.001, zc, mm.gunEdge));
    // 护耳内侧斜切
    const cut = box(0.012, earH * 0.6, w * 0.05, x + 0.006, pedTop + earH * 0.55, sgn * w * 0.22, mm.gunDark);
    cut.rotation.x = sgn * 0.25; g.add(cut);
  }
}
/** 环形照门（戍卫 / 判官，按官方 ADS 截图：圆环 + 上扬护翼，环心 = sightY） */
function ringSightRear(g, x, yBase, mat, { sightY, r = 0.022, w = 0.046, wings = true } = {}) {
  const mm = weaponMaterials();
  const cy = sightY;
  g.add(box(0.036, 0.012, w, x, yBase + 0.006, 0, mat));
  const sup = cy - r - (yBase + 0.012);
  if (sup > 0.002) g.add(box(0.026, sup + 0.004, w * 0.66, x, yBase + 0.012 + sup / 2 + 0.002, 0, mat));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0054, 10, 28), mat);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(x, cy, 0);
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(r - 0.0058, 0.0018, 8, 24), mm.gunEdge);
  inner.rotation.y = Math.PI / 2; inner.position.set(x - 0.001, cy, 0); g.add(inner);
  g.add(box(0.018, 0.008, w * 0.34, x, cy + r + 0.003, 0, mm.gunEdge));
  g.add(box(0.018, 0.008, w * 0.34, x, cy - r - 0.003, 0, mat));
  if (wings) for (const sgn of [1, -1]) {
    const pts = [
      [x - 0.024, yBase + 0.008], [x + 0.016, yBase + 0.008],
      [x + 0.038, cy - r * 0.1], [x + 0.04, cy + r * 0.55],
      [x + 0.02, cy + r + 0.01], [x - 0.004, cy + r + 0.006], [x - 0.02, cy + r * 0.2],
    ];
    const wing = extrude(pts, 0.009, mat, null, 0.0018);
    wing.position.z = sgn * (w / 2 + 0.002); g.add(wing);
    const hi = extrude([[x - 0.014, cy + r * 0.35], [x + 0.03, cy + r * 0.38], [x + 0.024, cy + r * 0.92], [x + 0.004, cy + r + 0.008]], 0.003, mm.gunEdge, null, 0.0008);
    hi.position.z = sgn * (w / 2 + 0.0085); g.add(hi);
  }
}
/** 环形准星（配环形照门）：底座 + 细柱 + 橙色三角，柱顶 = sightY */
function ringSightFront(g, x, yBase, mat, m, { sightY, w = 0.03 } = {}) {
  g.add(box(0.03, 0.01, w, x, yBase + 0.005, 0, mat));
  const h = Math.max(0.008, sightY - yBase - 0.01);
  g.add(box(0.007, h, 0.007, x, yBase + 0.01 + h / 2, 0, mat));
  g.add(box(0.01, 0.006, 0.01, x, sightY - 0.002, 0, m.gunEdge));
  g.add(extrude([[x - 0.015, yBase + 0.011], [x + 0.015, yBase + 0.011], [x, yBase + 0.038]], 0.008, m.accent, null, 0.001));
}
/** V 型护翼照门（獠犬 / 战神 / 奥丁，按官方 ADS 截图：低矮基座 + 左右外张护翼，护翼顶 = sightY） */
function vSightRear(g, x, yBase, mat, m, { sightY, w = 0.05 } = {}) {
  const mm = weaponMaterials();
  const baseH = 0.018;
  g.add(box(0.054, baseH, w * 0.74, x, yBase + baseH / 2, 0, mat));
  g.add(box(0.044, 0.008, w * 0.86, x + 0.002, yBase + 0.003, 0, mm.gunDark));
  g.add(box(0.03, 0.012, w * 0.34, x, yBase + baseH + 0.006, 0, mat));
  const th = 0.36;
  const earH = Math.max(0.018, (sightY - yBase - baseH) / Math.cos(th) * 0.8 + 0.002);
  for (const sgn of [1, -1]) {
    const zc = sgn * (w * 0.27 + (earH / 2) * Math.sin(th) * 0.5);
    const yc = yBase + baseH - 0.004 + (earH / 2) * Math.cos(th);
    const wing = box(0.024, earH, 0.01, x - 0.002, yc, zc, mat);
    wing.rotation.x = sgn * th; g.add(wing);
    const cap = box(0.027, 0.004, 0.012, x - 0.002, yc + (earH / 2) * Math.cos(th) + 0.001, zc + sgn * (earH / 2) * Math.sin(th), mm.gunEdge);
    cap.rotation.x = sgn * th; g.add(cap);
  }
}
/** V 型护翼准星（配 vSightRear）：底座 + 中柱 + 两侧外张护翼 + 橙色三角，柱顶 = sightY */
function vSightFront(g, x, yBase, mat, m, { sightY, w = 0.036 } = {}) {
  const mm = weaponMaterials();
  g.add(box(0.044, 0.014, w * 0.8, x, yBase + 0.007, 0, mat));
  g.add(box(0.03, 0.012, w, x, yBase + 0.02, 0, mat));
  const h = Math.max(0.008, sightY - yBase - 0.026);
  g.add(box(0.008, h, 0.008, x, yBase + 0.026 + h / 2, 0, mat));
  g.add(box(0.011, 0.006, 0.011, x, sightY - 0.002, 0, mm.gunEdge));
  const eh = Math.max(0.024, h + 0.014);
  for (const sgn of [1, -1]) {
    const zc = sgn * (w * 0.34 + eh * 0.2);
    const wing = box(0.024, eh, 0.011, x + 0.002, yBase + 0.026 + (eh / 2) * Math.cos(0.42) - 0.006, zc, mat);
    wing.rotation.x = sgn * 0.42; g.add(wing);
  }
  g.add(extrude([[x - 0.014, yBase + 0.024], [x + 0.014, yBase + 0.024], [x, yBase + 0.048]], 0.008, m.accent, null, 0.001));
}
/** 幻影专属后照门（按官方原皮 ADS 实机截图）：方形照门座 + 中央圆环孔径（鬼环）+ 左右橙色亮点，环心 = sightY */
function peepSightRear(g, x, yBase, mat, m, { sightY, w = 0.05, r = 0.0085 } = {}) {
  const mm = weaponMaterials();
  g.add(box(0.04, 0.012, w, x, yBase + 0.006, 0, mat));
  const ph = Math.max(0.008, sightY - yBase - 0.012);
  for (const sgn of [1, -1]) {
    const zc = sgn * w * 0.35;
    const pil = box(0.034, ph + 0.014, 0.012, x, yBase + 0.012 + (ph + 0.014) / 2 - 0.003, zc, mat);
    pil.rotation.x = -sgn * 0.14; g.add(pil);
    const cap = box(0.038, 0.004, 0.014, x - 0.002, yBase + 0.012 + ph + 0.011, zc - sgn * 0.003, mm.gunEdge);
    cap.rotation.x = -sgn * 0.14; g.add(cap);
    // 左右橙色圆形亮点（朝向相机，与官方截图一致）
    g.add(cylX(0.0032, 0.005, x - 0.02, sightY + 0.001, sgn * w * 0.33, m.accent, 0.0032, 12));
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0038, 10, 26), mat);
  ring.rotation.y = Math.PI / 2; ring.position.set(x - 0.002, sightY, 0); g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(r - 0.004, 0.0012, 8, 24), mm.gunEdge);
  inner.rotation.y = Math.PI / 2; inner.position.set(x - 0.0025, sightY, 0); g.add(inner);
  const supH = Math.max(0.004, sightY - r - yBase - 0.012);
  g.add(box(0.028, supH + 0.002, 0.018, x - 0.001, yBase + 0.012 + supH / 2, 0, mat));
}

/** 镂空扳机护圈（圆角矩形环） */
function guardLoop(g, x1, y1, x2, y2, depth, mat, t = 0.007) {
  const outer = rrect(x1, y1, x2, y2, 0.012);
  const inner = rrect(x1 + t, y1 + t, x2 - t, y2 - t, 0.008);
  g.add(extrude(outer, depth, mat, [inner], 0.0018));
}
function trigger(g, x, y, mat = null, tilt = 0.3) {
  mat = mat || weaponMaterials().steel;
  const tr = box(0.007, 0.03, 0.011, x, y, 0, mat);
  tr.rotation.z = tilt; g.add(tr);
  const tr2 = box(0.006, 0.014, 0.012, x + 0.006, y + 0.012, 0, mat);
  tr2.rotation.z = tilt - 0.5; g.add(tr2);
}
function triggerGroup(g, x, y, mat = null) {
  // 通用：小型护圈（圆角环）+ 扳机
  mat = mat || weaponMaterials().gunDark;
  guardLoop(g, x - 0.022, y - 0.05, x + 0.045, y - 0.008, 0.022, mat, 0.006);
  trigger(g, x + 0.008, y - 0.03, weaponMaterials().steel, 0.25);
}
function screw(g, x, y, z, mat, r = 0.006) { g.add(cylZ(r, 0.004, x, y, z, mat, r, 10)); }

/** 握把：符合原皮造型的聚合物握把 —— 圆润背脊 + 轻微前倾指槽 + 深色橡胶侧板 + 暗纹 + 一体底板（无外凸横棱） */
function pistolGrip(g, x, yTop, len, tilt, depth, mats, ribs = 4) {
  const bs = 0.03, fx = 0.023;
  const tx = (t, v) => [x + tilt * len * t + v, yTop - len * t];
  const pts = [
    tx(0, -bs), tx(0, fx),
    tx(0.2, fx * 0.99), tx(0.34, fx * 0.94), tx(0.42, fx * 0.86), tx(0.50, fx * 0.89),
    tx(0.66, fx * 0.92), tx(0.84, fx * 0.86), tx(0.96, fx * 0.78),
    tx(1.02, fx * 0.65), tx(1.04, fx * 0.12), tx(1.03, -bs * 0.5), tx(0.98, -bs * 0.86),
    tx(0.74, -bs * 0.9), tx(0.42, -bs * 0.97), tx(0.1, -bs * 0.99),
  ];
  g.add(extrude(pts, depth, mats.polymerGrip || mats.polymer, null, 0.0046));
  // 官方原皮握把：整体哑光黑聚合物、光滑无外凸横棱/无浅色贴片；
  // 仅在拇指与虎口处保留一道极窄的成型合模线与底部橙色细条点缀
  const [sx, sy] = tx(0.2, 0.004);
  seam(g, sx, sy, len * 0.74, depth / 2 + 0.0008, true, mats.polymerLight, 0.0018, 0.0012);
  for (const sgn of [1, -1]) {
    const [ox, oy] = tx(1.0, 0.001);
    const line = box(0.03, 0.004, 0.0022, ox, oy - 0.0035, sgn * (depth / 2 + 0.0012), mats.accent);
    line.rotation.z = Math.atan(tilt); g.add(line);
  }
  // 底部微校平盖
  const [bx, by] = tx(1.0, 0);
  g.add(extrude(rrect(bx - bs * 0.72, by - 0.008, bx + fx * 0.58, by + 0.002, 0.004), depth + 0.0025, mats.polymer, null, 0.0018));
}

/** 托底板（带横向防滑棱） */
function buttPad(g, x, yBot, yTop, depth, mat) {
  g.add(extrude(rrect(x - 0.01, yBot, x + 0.012, yTop, 0.012), depth, mat, null, 0.0025));
  const n = 5;
  for (let i = 0; i < n; i++) {
    const yy = yBot + (yTop - yBot) * (0.14 + i * 0.72 / (n - 1));
    g.add(box(0.008, 0.004, depth + 0.002, x - 0.01, yy, 0, mat));
  }
}
/** 弹匣 + 肋条（独立 group，name='mag' 供换弹动画） */
function makeMag(pts, depth, mat, opts = {}) {
  const g = new THREE.Group(); g.name = 'mag';
  g.add(extrude(pts, depth, mat, opts.holes || null, 0.002));
  if (opts.ribs) for (const r of opts.ribs) {
    const rb = box(r.w || 0.007, r.h || 0.03, depth + 0.003, r.x, r.y, r.z || 0, opts.ribMat || mat);
    if (r.rot) rb.rotation.z = r.rot;
    g.add(rb);
  }
  if (opts.base) {
    const b = opts.base;
    const bs = box(b.w, b.h || 0.014, depth + 0.004, b.x, b.y, 0, b.mat || mat);
    if (b.rot) bs.rotation.z = b.rot;
    g.add(bs);
  }
  return g;
}
/** 光学瞄准镜：镜筒 + 物镜喇叭 + 目镜 + 调节旋钮 + 镜环 + 镜片 */
function scope(g, x, y, len, r, mats, { bell = 1.25, eye = 1.15, turret = true, lensFront = true, mount = true } = {}) {
  const seg = 20;
  g.add(cylX(r, len, x, y, 0, mats.gunLight, r, seg));
  // 物镜端
  g.add(cylX(r * bell, len * 0.24, x + len / 2 - len * 0.12, y, 0, mats.gunDark, r * bell, seg));
  g.add(cylX(r * bell * 0.95, 0.012, x + len / 2 - 0.004, y, 0, mats.gun, r * bell * 0.95, seg));
  if (lensFront) g.add(cylX(r * bell * 0.82, 0.004, x + len / 2 + 0.0022, y, 0, mats.glassLens, r * bell * 0.82, seg));
  // 目镜端
  g.add(cylX(r * eye, len * 0.18, x - len / 2 + len * 0.09, y, 0, mats.gunDark, r * eye, seg));
  g.add(cylX(r * eye * 0.86, 0.004, x - len / 2 - 0.0012, y, 0, mats.glassLens, r * eye * 0.86, seg));
  // 装饰环
  g.add(cylX(r * 1.1, 0.016, x + len * 0.25, y, 0, mats.gun, r * 1.1, seg));
  g.add(cylX(r * 1.1, 0.016, x - len * 0.23, y, 0, mats.gun, r * 1.1, seg));
  // 视差 / 风偏 / 高低旋钮
  if (turret) {
    g.add(cylY(r * 0.52, 0.03, x, y + r * 0.9, 0, mats.gunLight, r * 0.52, 14));
    g.add(cylY(r * 0.58, 0.008, x, y + r * 1.38, 0, mats.gunDark, r * 0.58, 14));
    g.add(cylZ(r * 0.5, 0.03, x, y, r * 0.86, mats.gunLight, r * 0.5, 14));
    g.add(cylZ(r * 0.56, 0.008, x, y, r * 1.34, mats.gunDark, r * 0.56, 14));
  }
  // 镜环与底座
  if (mount) {
    for (const fx of [-0.27, 0.25]) {
      const rx = x + len * fx;
      g.add(cylX(r * 1.16, 0.024, rx, y, 0, mats.gunDark, r * 1.16, seg));
      g.add(box(0.03, r * 1.15 + 0.018, r * 1.7, rx, y - r * 1.28, 0, mats.gun));
      g.add(box(0.044, 0.01, r * 2.3, rx, y - r * 1.28 - (r * 1.15 + 0.018) / 2, 0, mats.gun));
    }
  }
}
/** 多室枪口制退器 / 消焰器：主体 + 两侧与顶部泄气孔 */
function muzzleBrake(g, x, y, len, r, mat, mats, n = 3, boxy = false) {
  if (boxy) {
    g.add(extrude(rrect(x - len / 2, y - r, x + len / 2, y + r, 0.006), r * 2, mat, null, 0.0025));
    for (let i = 0; i < n; i++) {
      const xx = x - len / 2 + (i + 0.5) * (len / n);
      plate(g, rrect(xx - 0.007, y - r * 0.55, xx + 0.007, y + r * 0.55, 0.003), r, 0.004, mats.darkSlot, 0.0006);
      g.add(box(0.014, 0.004, r * 1.1, xx, y + r + 0.0005, 0, mats.darkSlot));
    }
  } else {
    g.add(cylX(r, len, x, y, 0, mat, r, 16));
    for (let i = 0; i < n; i++) {
      const xx = x - len / 2 + (i + 0.5) * (len / n);
      g.add(cylX(r * 1.08, 0.008, xx, y, 0, mats.gunDark, r * 1.08, 16));
      g.add(box(0.012, 0.006, r * 1.7, xx, y + 0.0005, 0, mats.darkSlot));
    }
  }
}
/** 折叠两脚架（收拢在护木 / 枪管下方） */
function bipodFolded(g, x, y, len, mats) {
  g.add(box(0.03, 0.02, 0.052, x, y, 0, mats.gun));
  g.add(cylZ(0.008, 0.06, x, y, 0, mats.gunLight, 0.008, 10));
  for (const z of [0.018, -0.018]) {
    g.add(box(len, 0.011, 0.01, x + len / 2, y - 0.012, z, mats.gunDark));
    g.add(cylX(0.006, 0.016, x + len + 0.004, y - 0.012, z, mats.gunDark, 0.005, 10));
  }
}
function cheekRest(g, x1, x2, y, mat, h = 0.012) {
  g.add(extrude(rrect(x1, y, x2, y + h, 0.008), 0.05, mat, null, 0.002));
}

// ─────────── 逐把武器构建器（形状对照 docs/refs/weapons 参考图） ───────────
/** 标配专用：握把上半段固定 + 下半段（含弹匣/底板/橙色细条）为独立 name='mag' 组，可随换弹抽出 */
function makeDetachablePistolGrip(g, x, yTop, len, tilt, depth, mats) {
  const bs = 0.03, fx = 0.023;
  const tx = (t, v) => [x + tilt * len * t + v, yTop - len * t];
  const upper = [
    tx(0, -bs), tx(0, fx), tx(0.2, fx * 0.99), tx(0.34, fx * 0.94), tx(0.42, fx * 0.86), tx(0.56, fx * 0.89), tx(0.62, fx * 0.9),
    tx(0.62, -bs * 0.92), tx(0.42, -bs * 0.97), tx(0.1, -bs * 0.99),
  ];
  g.add(extrude(upper, depth, mats.polymerGrip || mats.polymer, null, 0.0046));
  const [sx, sy] = tx(0.2, 0.004);
  seam(g, sx, sy, len * 0.62, depth / 2 + 0.0008, true, mats.polymerLight, 0.0018, 0.0012);
  const mag = new THREE.Group(); mag.name = 'mag';
  const mp = [
    tx(0.54, fx * 0.89), tx(0.66, fx * 0.92), tx(0.84, fx * 0.86), tx(0.96, fx * 0.78), tx(1.02, fx * 0.65), tx(1.04, 0.12),
    tx(1.03, -bs * 0.5), tx(0.98, -bs * 0.86), tx(0.74, -bs * 0.9), tx(0.54, -bs * 0.94),
  ];
  mag.add(extrude(mp, depth - 0.003, mats.gunDark, null, 0.0032));
  for (const sgn of [1, -1]) {
    const [ox, oy] = tx(1.0, 0.001);
    const line = box(0.03, 0.004, 0.0024, ox, oy - 0.004, sgn * (depth / 2 - 0.0002), mats.accent);
    line.rotation.z = Math.atan(tilt); mag.add(line);
  }
  const [bx, by] = tx(1.0, 0);
  mag.add(extrude(rrect(bx - bs * 0.72, by - 0.008, bx + fx * 0.58, by + 0.002, 0.004), depth + 0.0025, mats.polymer, null, 0.0018));
  g.add(mag);
  return mag;
}

const BUILDERS = {
  vandal(g, m) {
    // 狂徒（原皮 STANDARD VANDAL，按 docs/refs/weapons2/vandal_side_1920.jpg + 第一人称实机图重建）
    // 1) 实心聚合物枪托：顶部贴腮斜面 + 大三角凹压纹（凹框+更深底板）+ 斜向凹槽 + 尾部橙色竖条 + 背带槽 + 上后金属圆钉
    const sph = 0.028;
    // 实心枪托主形体：圆角截面放样（不再是平板拉伸；侧面弧面能连续受光并带出倒角过渡）
    g.add(loftX([
      { x: -0.458, cy: -0.039, hy: 0.041, hz: 0.0268, r: 0.0125 },
      { x: -0.442, cy: -0.037, hy: 0.0425, hz: 0.0272, r: 0.0125 },
      { x: -0.385, cy: -0.036, hy: 0.0395, hz: 0.0272, r: 0.0120 },
      { x: -0.30, cy: -0.027, hy: 0.0365, hz: 0.0275, r: 0.0120 },
      { x: -0.21, cy: -0.011, hy: 0.0310, hz: 0.0278, r: 0.0120 },
      { x: -0.145, cy: -0.003, hy: 0.0370, hz: 0.0278, r: 0.0115 },
    ], m.polymer, { subdiv: 3 }));
    const triOut = [[-0.408, -0.05], [-0.408, -0.004], [-0.255, -0.03]];
    const triIn = [[-0.392, -0.043], [-0.392, -0.015], [-0.292, -0.033]];
    for (const sgn of [1, -1]) {
      const rim = extrude(triOut, 0.0035, m.gunDark, [triIn], 0.0008);
      rim.position.z = sgn * (sph + 0.0016); g.add(rim);
      const inner = extrude(triIn, 0.002, m.rubber, null, 0.0006);
      inner.position.z = sgn * (sph + 0.0008); g.add(inner);
      const gr = box(0.008, 0.062, 0.0026, -0.352, -0.038, sgn * (sph + 0.001), m.gunDark); gr.rotation.z = -0.72; g.add(gr);
      g.add(box(0.007, 0.056, 0.004, -0.446, -0.03, sgn * (sph + 0.0012), m.accent));
      const low = box(0.05, 0.006, 0.0022, -0.37, -0.066, sgn * (sph + 0.0008), m.gunDark); low.rotation.z = 0.25; g.add(low);
    }
    for (const sgn of [1, -1]) {
      const stRidge = box(0.20, 0.004, 0.0030, -0.30, 0.014, sgn * (sph - 0.001), m.gun); stRidge.rotation.z = 0.105; g.add(stRidge);
      const stLow = box(0.17, 0.003, 0.0028, -0.33, -0.068, sgn * (sph - 0.001), m.gunDark); stLow.rotation.z = -0.07; g.add(stLow);
    }
    boltHead(g, -0.372, -0.006, sph, m.steel, 0.0085);
    sideVents(g, sph + 0.002, [[-0.432, -0.06, -0.408, -0.03, 0.009]], m.darkSlot, 0.003);
    g.add(box(0.19, 0.008, 0.04, -0.31, 0.025, 0, m.polymerLight));
    buttPad(g, -0.462, -0.078, 0.03, 0.052, m.rubber);

    // 2) 机匣 + 防尘盖（后段横向防滑棱 + 后部复位钮）
    // 机匣主壳体：圆角截面放样（顶部/底部/侧棱连续曲面），前面板/棱线叠在其上
    g.add(loftX([
      { x: -0.162, cy: -0.007, hy: 0.0355, hz: 0.0288, r: 0.0115 },
      { x: -0.105, cy: -0.004, hy: 0.0395, hz: 0.0288, r: 0.0120 },
      { x: -0.02, cy: -0.006, hy: 0.0415, hz: 0.0290, r: 0.0120 },
      { x: 0.06, cy: -0.008, hy: 0.0405, hz: 0.0288, r: 0.0115 },
      { x: 0.135, cy: -0.005, hy: 0.0355, hz: 0.0282, r: 0.0105 },
      { x: 0.175, cy: -0.006, hy: 0.0295, hz: 0.0272, r: 0.0095 },
    ], m.gun, { subdiv: 3 }));
    // 机匣上下倒角受光棱（窄金属边，打破大平面死黑）
    for (const sgn of [1, -1]) {
      g.add(box(0.29, 0.0032, 0.0030, -0.005, 0.0315, sgn * 0.0272, m.gunEdge));
      g.add(box(0.16, 0.0028, 0.0030, -0.075, -0.0425, sgn * 0.0272, m.gun));
      g.add(box(0.11, 0.0030, 0.0032, 0.085, -0.0365, sgn * 0.0272, m.gunDark));
    }
    // 机匣侧面浅浮起加强板（微倒角边缘在侧光下形成端瓦那种硬朗切面层次）
    for (const sgn of [1, -1]) {
      const pan = extrude([[-0.145, -0.036], [-0.06, -0.042], [0.075, -0.038], [0.145, -0.028], [0.148, 0.020], [0.02, 0.028], [-0.145, 0.022]], 0.0022, m.gunLight, null, 0.0012);
      pan.position.z = sgn * 0.0286; g.add(pan);
    }
    // 机匣侧面斜向压型线 + 尾部加强筋
    for (const sgn of [1, -1]) {
      const rib = box(0.17, 0.006, 0.0034, -0.015, -0.020, sgn * 0.0284, m.gunDark); rib.rotation.z = 0.10; g.add(rib);
      const rib2 = box(0.044, 0.004, 0.0032, -0.128, 0.004, sgn * 0.0286, m.gunLight); rib2.rotation.z = -0.35; g.add(rib2);
    }
    // 顶部防尘盖：放样圆角盖体（带前后落差和顶部弧度）
    g.add(loftX([
      { x: -0.158, cy: 0.033, hy: 0.0125, hz: 0.0275, r: 0.0100 },
      { x: -0.125, cy: 0.0375, hy: 0.0150, hz: 0.0272, r: 0.0100 },
      { x: -0.060, cy: 0.0425, hy: 0.0160, hz: 0.0272, r: 0.0100 },
      { x: 0.020, cy: 0.0432, hy: 0.0153, hz: 0.0270, r: 0.0098 },
      { x: 0.075, cy: 0.0388, hy: 0.0143, hz: 0.0262, r: 0.0090 },
      { x: 0.098, cy: 0.0340, hy: 0.0095, hz: 0.0240, r: 0.0075 },
    ], m.gun, { subdiv: 3 }));
    for (let i = 0; i < 7; i++) {
      const xx = -0.14 + i * 0.019;
      const ribsTop = [0.050, 0.0535, 0.0562, 0.0579, 0.0585, 0.0586, 0.0582];
      const topY = ribsTop[i];
      g.add(box(0.009, 0.0018, 0.043, xx, topY + 0.0002, 0, i % 2 ? m.gunDark : m.gunLight));
    }
    g.add(cylX(0.0075, 0.02, -0.163, 0.046, 0, m.gunEdge, 0.0075, 10));
    seam(g, -0.02, 0.04, 0.19, 0.026, false, m.gunDark, 0.0022, 0.0025);

    // 3) 抛壳窗 + 亮色枪机 + 银色导轨条 + 拉机柄
    plate(g, rrect(0.012, 0.008, 0.092, 0.036, 0.004), 0.0295, 0.003, m.gunDark, 0.0008);
    plate(g, rrect(0.018, 0.012, 0.086, 0.034, 0.003), 0.031, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.07, 0.007, 0.004, 0.05, 0.04, 0.0315, m.steel));
    g.add(cylZ(0.0065, 0.07, 0.03, 0.024, 0.056, m.steel, 0.0065, 10));
    g.add(box(0.034, 0.012, 0.012, 0.05, 0.024, 0.05, m.gunEdge));
    g.add(cylZ(0.008, 0.01, 0.012, 0.041, 0.034, m.gunEdge, 0.008, 10));
    g.add(cylZ(0.0075, 0.05, 0.012, 0.041, 0.055, m.steel, 0.0075, 10));
    pin(g, -0.13, -0.018, 0.03, m.gunDark, 0.0045);
    pin(g, -0.115, 0.004, 0.03, m.gunDark, 0.0045);
    pin(g, 0.085, -0.022, 0.03, m.gunDark, 0.0045);
    boltHead(g, 0.055, -0.032, 0.03, m.steel, 0.0055);
    seam(g, -0.02, -0.03, 0.2, 0.03, false, m.gunDark, 0.002, 0.0022);
    for (const sgn of [1, -1]) {
      const sel = box(0.075, 0.009, 0.008, 0.055, -0.014, sgn * 0.034, m.gunEdge); sel.rotation.z = -0.14; g.add(sel);
      g.add(cylZ(0.0105, 0.008, 0.02, -0.018, sgn * 0.034, m.gunDark, 0.0105, 12));
      g.add(cylZ(0.004, 0.01, 0.034, -0.01, sgn * 0.036, m.accent, 0.004, 8));
    }

    // 4) 照门：官方位于防尘盖前端 / 护木后方（表尺座 + 缺口式照门叶），缺口顶 = 0.116
    g.add(extrude([[0.005, 0.056], [0.062, 0.056], [0.056, 0.067], [0.02, 0.069]], 0.044, m.gun, null, 0.002));
    sightRear(g, 0.012, 0.064, m.gun, { sightY: 0.094, w: 0.042 });

    // 5) 下护木（前下斜切鹰嘴 + 侧面 9 条斜向防滑棱）+ 上导气盖（顶部 4 个散热槽）
    // 下护木 + 前斜切鹰嘴：一体放样，前端截面逐步收窄下折
    g.add(loftX([
      { x: 0.138, cy: -0.006, hy: 0.0365, hz: 0.0282, r: 0.0110 },
      { x: 0.20, cy: -0.0075, hy: 0.0360, hz: 0.0285, r: 0.0110 },
      { x: 0.27, cy: -0.006, hy: 0.0345, hz: 0.0282, r: 0.0108 },
      { x: 0.32, cy: -0.0045, hy: 0.0325, hz: 0.0275, r: 0.0100 },
      { x: 0.352, cy: -0.006, hy: 0.0265, hz: 0.0262, r: 0.0090 },
      { x: 0.373, cy: -0.013, hy: 0.0165, hz: 0.0220, r: 0.0072 },
    ], m.polymer, { subdiv: 3 }));
    for (let i = 0; i < 9; i++) {
      const xx = 0.165 + i * 0.019;
      for (const sgn of [1, -1]) {
        const rb = box(0.0075, 0.03, 0.0035, xx, -0.01, sgn * 0.0285, i % 2 ? m.polymerLight : m.gunDark);
        rb.rotation.z = 0.42; g.add(rb);
      }
    }
    g.add(loftX([
      { x: 0.132, cy: 0.0390, hy: 0.0135, hz: 0.0250, r: 0.0090 },
      { x: 0.20, cy: 0.0405, hy: 0.0135, hz: 0.0248, r: 0.0090 },
      { x: 0.27, cy: 0.0400, hy: 0.0128, hz: 0.0242, r: 0.0086 },
      { x: 0.315, cy: 0.0368, hy: 0.0118, hz: 0.0235, r: 0.0080 },
      { x: 0.345, cy: 0.0300, hy: 0.0080, hz: 0.0210, r: 0.0062 },
    ], m.gun, { subdiv: 3 }));
    for (let i = 0; i < 4; i++) {
      g.add(box(0.03, 0.004, 0.03, 0.165 + i * 0.04, 0.0525, 0, m.darkSlot));
      g.add(box(0.032, 0.003, 0.032, 0.165 + i * 0.04, 0.0505, 0, m.gunDark));
    }
    sideVents(g, 0.024, [[0.165, 0.036, 0.3, 0.046, 0.006]], m.gunDark, 0.0015);

    // 6) 导气管 + 导气箍 + 枪管 + 清洁杆
    g.add(cylX(0.0095, 0.3, 0.235, 0.042, 0, m.gun, 0.0095, 12));
    g.add(extrude([[0.345, 0.018], [0.395, 0.018], [0.395, 0.054], [0.365, 0.058], [0.345, 0.04]], 0.036, m.gun, null, 0.002));
    g.add(cylX(0.0115, 0.42, 0.35, 0, 0, m.gunDark, 0.0115, 16));
    g.add(cylX(0.0045, 0.31, 0.365, -0.02, 0, m.steel, 0.0045, 8));

    // 7) 前准星（导气箍上方筒式护耳座 + 护耳 + 准星柱，橙点；柱顶 = 0.116）
    g.add(box(0.026, 0.022, 0.038, 0.42, 0.062, 0, m.gun));
    sightFront(g, 0.42, 0.068, m.gun, m, { sightY: 0.094, w: 0.04 });

    // 8) 斜切枪口制退器（短筒 + 3 道环槽 + 斜切尾缘）
    g.add(cylX(0.017, 0.075, 0.525, 0, 0, m.gun, 0.0165, 18));
    g.add(cylX(0.019, 0.014, 0.49, 0, 0, m.gunDark, 0.019, 18));
    for (let i = 0; i < 3; i++) g.add(box(0.011, 0.037, 0.032, 0.505 + i * 0.018, 0, 0, m.darkSlot));
    g.add(cylX(0.013, 0.006, 0.565, 0, 0, m.darkSlot, 0.013, 16));

    // 9) 握把 / 扳机护圈（前部垂直挡片）/ 扳机 / 弹匣座
    pistolGrip(g, -0.05, -0.034, 0.115, -0.30, 0.04, m, 5);
    guardLoop(g, -0.028, -0.09, 0.062, -0.04, 0.028, m.gun, 0.0075);
    g.add(extrude([[-0.005, -0.042], [0.018, -0.042], [0.012, -0.078], [-0.006, -0.084]], 0.032, m.gun, null, 0.002));
    trigger(g, 0.022, -0.062, m.steel, 0.3);
    g.add(extrude([[-0.02, -0.042], [0.05, -0.045], [0.06, -0.064], [0.0, -0.066]], 0.048, m.gun, null, 0.002));

    // 10) AK 式弯弹匣（按官方 STANDARD VANDAL 侧视图与 AK 蓝图）：上段近乎垂直下垂，下段才向枪口方向弯出；
    // 前脊 7 道横向肋条 + 深色斜底板 + 底板前角橙色挂环
    const mag = makeMag([
      [0.050, -0.044], [0.122, -0.044],
      [0.128, -0.100], [0.152, -0.165], [0.193, -0.232], [0.205, -0.250],
      [0.145, -0.272],
      [0.098, -0.190], [0.066, -0.100],
    ], 0.038, m.gunDark, {
      ribs: [],
      base: { x: 0.175, y: -0.262, w: 0.074, h: 0.016, rot: 0.35, mat: m.gun },
    });
    g.add(mag);
    // 前脊横向肋条（沿曲线前缘排布，随弹匣弯曲角度逐渐倾斜）
    const spineRibs = [
      [0.1222, -0.065, 6], [0.1245, -0.09, 10], [0.1334, -0.12, 20], [0.1463, -0.155, 25],
      [0.1622, -0.185, 31], [0.1788, -0.212, 32], [0.1930, -0.235, 33],
    ];
    for (const [fxr, fyr, deg] of spineRibs) {
      const rb = box(0.022, 0.0075, 0.039, fxr - 0.002, fyr, 0, m.gun);
      rb.rotation.z = deg * Math.PI / 180; g.add(rb);
    }
    // 底板前角橙色挂环（官方原皮标志性细节）
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0034, 8, 18), m.accent);
    loop.rotation.y = Math.PI / 2; loop.position.set(0.213, -0.253, 0); g.add(loop);
    return { sightY: 0.094, grip: { x: -0.056, y: -0.09 }, fore: { x: 0.23, y: -0.03 }, muzzle: [0.57, 0, 0], adsZ: -0.31 };
  },

  phantom(g, m) {
    // 幻影（原皮 STANDARD PHANTOM，按 docs/refs/weapons2/phantom_side_shop.jpg + phantom_ads_default.jpg 重建）
    // 1) 枪托：一体式聚合物，侧面大凹框 + 底部橙色细线 + 背带槽
    g.add(extrude([[-0.15, 0.036], [-0.42, 0.03], [-0.428, 0.012], [-0.428, -0.072], [-0.36, -0.086], [-0.30, -0.078], [-0.24, -0.062], [-0.15, -0.042]], 0.052, m.gun, null, 0.0035));
    plate(g, [[-0.398, -0.058], [-0.398, 0.004], [-0.24, -0.026], [-0.31, -0.068]], 0.026, 0.0035, m.gunDark, 0.001);
    plate(g, [[-0.38, -0.048], [-0.38, -0.006], [-0.28, -0.03], [-0.32, -0.056]], 0.026, 0.0025, m.gun, 0.0008);
    for (const sgn of [1, -1]) g.add(box(0.05, 0.005, 0.003, -0.395, -0.072, sgn * 0.0266, m.accent));
    sideVents(g, 0.026, [[-0.41, -0.05, -0.398, -0.03, 0.008]], m.darkSlot, 0.003);
    buttPad(g, -0.436, -0.082, 0.036, 0.056, m.rubber);
    cheekRest(g, -0.385, -0.225, 0.032, m.gunLight, 0.011);

    // 2) 机匣 + 顶部导轨 + 银色长条 + 抛壳窗
    g.add(extrude([[-0.16, -0.042], [-0.16, 0.045], [-0.02, 0.046], [0.10, 0.044], [0.14, 0.034], [0.33, 0.034], [0.33, -0.028], [0.12, -0.04], [0.05, -0.046]], 0.056, m.gun, null, 0.003));
    g.add(box(0.31, 0.013, 0.048, -0.025, 0.05, 0, m.gunLight));
    g.add(box(0.2, 0.006, 0.018, 0.1, 0.055, 0, m.steel));
    plate(g, rrect(-0.135, -0.03, 0.085, 0.026, 0.006), 0.028, 0.003, m.gunLight, 0.0008);
    seam(g, -0.02, 0.0, 0.2, 0.0295, false, m.gunDark, 0.002, 0.002);
    seam(g, 0.02, 0.03, 0.12, 0.028, false, m.gunDark, 0.002, 0.002);
    pin(g, -0.12, -0.02, 0.029, m.gunDark, 0.0045);
    boltHead(g, 0.1, -0.018, 0.029, m.steel, 0.0055);
    plate(g, rrect(0.005, 0.012, 0.08, 0.034, 0.004), 0.029, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.03, 0.01, 0.012, 0.06, 0.024, 0.05, m.gunEdge));
    g.add(box(0.06, 0.006, 0.003, 0.05, 0.04, 0.0305, m.steel));
    seam(g, 0.06, 0.034, 0.09, 0.0295, false, m.darkSlot, 0.005, 0.003);

    // 3) 顶部中央阶梯形凸盖（带官方橙色三角形描边标记 △，ADS 截图可见）
    g.add(extrude([[0.04, 0.054], [0.165, 0.054], [0.148, 0.068], [0.095, 0.073], [0.06, 0.066]], 0.05, m.gunDark, null, 0.0025));
    g.add(extrude([[0.058, 0.06], [0.142, 0.06], [0.112, 0.068], [0.075, 0.066]], 0.046, m.gun, null, 0.0015));
    for (const sgn of [1, -1]) {
      const tOut = [[0.083, 0.054], [0.121, 0.054], [0.102, 0.0655]];
      const tIn = [[0.092, 0.0565], [0.112, 0.0565], [0.102, 0.062]];
      const dec = extrude(tOut, 0.0022, m.accent, [tIn], 0.0004);
      dec.position.z = sgn * 0.0262; g.add(dec);
    }

    // 4) 前护木（侧面 2 个长圆散热孔）+ 前倾握把块
    sideVents(g, 0.0285, [[0.175, 0.0, 0.23, 0.016, 0.004], [0.245, 0.0, 0.30, 0.016, 0.004]]);
    g.add(extrude([[0.19, -0.04], [0.25, -0.04], [0.265, -0.082], [0.225, -0.086]], 0.046, m.gun, null, 0.0025));
    seam(g, 0.23, -0.06, 0.03, 0.024, true, m.gunDark, 0.002, 0.002);

    // 5) 照门：官方为「方形照门座 + 中央圆环孔径（鬼环）+ 左右两颗橙色亮点」，环心 = 0.112
    g.add(box(0.048, 0.012, 0.05, -0.115, 0.06, 0, m.gun));
    peepSightRear(g, -0.115, 0.062, m.gun, m, { sightY: 0.088, w: 0.05, r: 0.0085 });
    // 前准星：带护耳 + 橙色准星点（与照门环心同高 0.088）
    g.add(box(0.03, 0.012, 0.042, 0.27, 0.062, 0, m.gun));
    sightFront(g, 0.27, 0.064, m.gun, m, { sightY: 0.088, w: 0.04 });

    // 6) 方形消音器（圆角矩形截面 + 尾环 + 前部三道斜纹环 + 前盖）
    g.add(extrude(rrect(0.33, -0.036, 0.585, 0.034, 0.012), 0.058, m.gunDark, null, 0.003));
    g.add(extrude(rrect(0.322, -0.04, 0.352, 0.038, 0.01), 0.064, m.gun, null, 0.002));
    for (let i = 0; i < 3; i++) seam(g, 0.515 + i * 0.02, -0.001, 0.06, 0.03, true, m.gun, 0.004, 0.0025);
    g.add(extrude(rrect(0.575, -0.033, 0.59, 0.031, 0.01), 0.052, m.gun, null, 0.0015));

    // 7) 握把 / 圆角护圈 / 弹匣座 / 直弹匣
    pistolGrip(g, -0.075, -0.038, 0.118, -0.3, 0.044, m, 5);
    guardLoop(g, -0.055, -0.092, 0.025, -0.044, 0.028, m.gun, 0.0065);
    trigger(g, -0.012, -0.064, m.steel, 0.28);
    g.add(extrude([[-0.04, -0.042], [0.07, -0.042], [0.078, -0.058], [0.02, -0.064], [-0.03, -0.062]], 0.052, m.gun, null, 0.002));
    const mag = makeMag([[0.022, -0.045], [0.086, -0.045], [0.088, -0.09], [0.09, -0.2], [0.034, -0.2], [0.034, -0.09]], 0.042, m.gunDark, {
      ribs: [
        { x: 0.056, y: -0.125, w: 0.005, h: 0.065, ribMat: m.gun },
        { x: 0.071, y: -0.125, w: 0.005, h: 0.065, ribMat: m.gun },
      ],
      base: { x: 0.062, y: -0.203, w: 0.068, h: 0.012, mat: m.gun },
    });
    g.add(mag);
    return { sightY: 0.088, grip: { x: -0.078, y: -0.095 }, fore: { x: 0.21, y: -0.034 }, muzzle: [0.595, 0, 0], adsZ: -0.29 };
  },

  spectre(g, m) {
    // 骇灵：紧凑机匣 + 消音器 + 钢丝折叠托 + 长弯弹匣
    // 折叠钢丝托
    g.add(box(0.19, 0.013, 0.014, -0.215, 0.032, 0.018, m.gun));
    g.add(box(0.19, 0.013, 0.014, -0.215, 0.032, -0.018, m.gun));
    const lowL = box(0.2, 0.011, 0.011, -0.215, -0.028, 0.018, m.gun); lowL.rotation.z = -0.1; g.add(lowL);
    const lowR = box(0.2, 0.011, 0.011, -0.215, -0.028, -0.018, m.gun); lowR.rotation.z = -0.1; g.add(lowR);
    g.add(extrude(rrect(-0.335, -0.095, -0.295, 0.05, 0.012), 0.05, m.polymer, null, 0.003));
    g.add(box(0.01, 0.09, 0.036, -0.34, -0.025, 0, m.rubber));
    g.add(cylZ(0.012, 0.054, -0.14, 0.03, 0.0, m.gunDark, 0.012, 10));
    // 机匣
    g.add(extrude([[-0.12, -0.04], [-0.12, 0.044], [0.12, 0.044], [0.175, 0.03], [0.175, -0.03], [0.06, -0.044], [-0.02, -0.046]], 0.054, m.gun, null, 0.003));
    plate(g, rrect(-0.1, -0.03, 0.13, 0.03, 0.006), 0.0275, 0.003, m.gunLight, 0.0008);
    seam(g, 0.015, 0.0, 0.24, 0.0295, false, m.gunDark, 0.002, 0.002);
    // 两个椭圆散热孔（参考图机匣后部）
    sideVents(g, 0.0295, [[-0.045, 0.006, -0.008, 0.03, 0.011], [0.02, 0.006, 0.062, 0.028, 0.01]]);
    pin(g, -0.1, -0.018, 0.03, m.gunDark, 0.0045);
    boltHead(g, 0.09, -0.02, 0.03, m.steel, 0.0055);
    plate(g, rrect(0.075, 0.008, 0.125, 0.03, 0.004), 0.03, 0.003, m.darkSlot, 0.0006); // 抛壳窗
    g.add(box(0.028, 0.01, 0.012, 0.115, 0.02, 0.052, m.gunEdge));
    // 顶部导轨 + 前后瞄具
    g.add(box(0.22, 0.01, 0.04, 0.01, 0.048, 0, m.gunLight));
    g.add(rail(-0.11, 0.155, 0.053));
    sightRear(g, -0.095, 0.064, m.gun, { sightY: 0.106, w: 0.034 });
    sightFront(g, 0.125, 0.064, m.gun, m, { sightY: 0.106, w: 0.034 });
    // 前护木斜切 + 消音器
    g.add(extrude([[0.16, -0.03], [0.175, 0.034], [0.26, 0.03], [0.26, -0.026]], 0.05, m.gun, null, 0.002));
    g.add(cylX(0.024, 0.21, 0.365, 0.001, 0, m.gunDark, 0.024, 18));
    g.add(cylX(0.026, 0.03, 0.28, 0.001, 0, m.gun, 0.026, 18));
    for (let i = 0; i < 3; i++) g.add(cylX(0.0255, 0.006, 0.415 + i * 0.022, 0.001, 0, m.gun, 0.0255, 18));
    g.add(extrude(rrect(0.455, -0.022, 0.475, 0.022, 0.01), 0.05, m.gun, null, 0.0015));
    g.add(cylX(0.017, 0.004, 0.473, 0.001, 0, m.darkSlot, 0.017, 16));
    // 握把 / 护圈 / 弹匣
    pistolGrip(g, -0.02, -0.04, 0.108, -0.27, 0.042, m, 5);
    guardLoop(g, -0.012, -0.094, 0.055, -0.045, 0.026, m.gun, 0.0065);
    trigger(g, 0.018, -0.064, m.steel, 0.28);
    g.add(extrude([[-0.005, -0.042], [0.06, -0.044], [0.072, -0.062], [0.02, -0.066]], 0.046, m.gun, null, 0.002));
    const mag = makeMag([[0.035, -0.045], [0.095, -0.045], [0.118, -0.125], [0.15, -0.225], [0.098, -0.245], [0.058, -0.15], [0.02, -0.065]], 0.036, m.gunDark, {
      ribs: [
        { x: 0.062, y: -0.078, w: 0.007, h: 0.03, rot: 0.3, ribMat: m.gun },
        { x: 0.09, y: -0.128, w: 0.007, h: 0.03, rot: 0.28, ribMat: m.gun },
        { x: 0.114, y: -0.176, w: 0.007, h: 0.03, rot: 0.26, ribMat: m.gun },
      ],
      base: { x: 0.123, y: -0.238, w: 0.058, h: 0.013, rot: 0.25, mat: m.gun },
    });
    g.add(mag);
    return { sightY: 0.106, grip: { x: -0.024, y: -0.095 }, fore: { x: 0.17, y: -0.028 }, muzzle: [0.48, 0.001, 0], adsZ: -0.28 };
  },

  sheriff(g, m) {
    // 正义：重型左轮 —— 粗壮枪管 + 下护管 + 通风肋条 + 银色转轮弹巢 + 外露击锤 + 橙黄准星
    // 主枪管（粗壮方圆形）+ 下护管
    g.add(extrude(rrect(0.05, 0.008, 0.325, 0.05, 0.006), 0.032, m.gun, null, 0.0025));
    g.add(cylX(0.0135, 0.28, 0.185, 0.032, 0, m.gunDark, 0.0135, 16));
    g.add(cylX(0.0145, 0.006, 0.328, 0.032, 0, m.darkSlot, 0.0145, 16));
    g.add(extrude(rrect(0.06, -0.006, 0.30, 0.014, 0.006), 0.034, m.gun, null, 0.002));
    g.add(cylX(0.0065, 0.19, 0.185, -0.004, 0, m.steel, 0.0065, 12)); // 退壳杆
    g.add(box(0.03, 0.01, 0.02, 0.275, -0.012, 0, m.gun));
    // 顶部通风肋条
    g.add(extrude([[0.06, 0.05], [0.318, 0.05], [0.318, 0.062], [0.26, 0.064], [0.22, 0.056], [0.06, 0.056]], 0.028, m.gunLight, null, 0.0018));
    for (let i = 0; i < 3; i++) g.add(box(0.022, 0.014, 0.034, 0.10 + i * 0.055, 0.052, 0, m.darkSlot));
    // 准星（斜坡底座 + 橙黄准星片；与照门缺口同高 0.088）
    g.add(extrude([[0.272, 0.056], [0.326, 0.056], [0.316, 0.07], [0.286, 0.07]], 0.014, m.gun, null, 0.001));
    sightFront(g, 0.30, 0.06, m.gun, m, { sightY: 0.088, w: 0.02, ears: false });
    // 转轮座 / 枪身框架
    g.add(extrude([[-0.02, -0.03], [-0.02, 0.042], [0.092, 0.042], [0.095, 0.012], [0.07, -0.018], [0.03, -0.032], [0.0, -0.038]], 0.048, m.gun, null, 0.003));
    plate(g, rrect(0.065, 0.018, 0.09, 0.042, 0.004), 0.024, 0.0025, m.gunLight, 0.0008);
    // 大号银色弹巢（带 6 道凹槽 + 前后钢环）
    g.add(cylZ(0.041, 0.056, 0.04, 0.008, 0, m.steel, 0.041, 24));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      g.add(cylZ(0.006, 0.054, 0.04 + Math.cos(a) * 0.034, 0.008 + Math.sin(a) * 0.034, 0, m.gunDark, 0.006, 8));
    }
    g.add(cylZ(0.044, 0.008, 0.04, 0.008, 0, m.chrome, 0.044, 24));
    g.add(box(0.065, 0.012, 0.036, 0.05, 0.043, 0, m.gun));
    // 照门（框架后上方，缺口顶 0.088）
    sightRear(g, -0.012, 0.044, m.gun, { sightY: 0.088, w: 0.028 });
    // 外露击锤
    g.add(extrude([[-0.018, 0.03], [0.006, 0.03], [0.022, 0.052], [0.01, 0.066], [-0.008, 0.05], [-0.014, 0.04]], 0.02, m.steel, null, 0.0018));
    // 握把（弧线大握把）+ 防滑纹 + 侧板
    const gp = [[-0.105, -0.145], [-0.078, -0.14], [-0.04, -0.078], [-0.042, -0.036], [-0.08, -0.024], [-0.115, -0.038], [-0.128, -0.085], [-0.125, -0.12]];
    g.add(extrude(gp, 0.04, m.polymer, null, 0.0032));
    plate(g, rrect(-0.112, -0.125, -0.058, -0.058, 0.012), 0.02, 0.0022, m.polymerLight, 0.0008);
    for (let i = 0; i < 4; i++) {
      const yy = -0.062 - i * 0.02;
      seam(g, -0.085, yy, 0.05, 0.0222, false, m.rubber, 0.0025, 0.002);
    }
    // 扳机护圈（圆弧）+ 扳机
    g.add(extrude([[-0.038, -0.03], [0.045, -0.03], [0.036, -0.068], [-0.03, -0.072], [-0.042, -0.05]], 0.024, m.gun, [[[-0.026, -0.04], [0.026, -0.04], [0.022, -0.058], [-0.02, -0.061], [-0.03, -0.048]]], 0.002));
    trigger(g, -0.006, -0.052, m.steel, 0.32);
    g.add(box(0.05, 0.012, 0.046, -0.02, -0.03, 0, m.gun));
    return { sightY: 0.088, grip: { x: -0.085, y: -0.095 }, fore: null, muzzle: [0.335, 0.032, 0], adsZ: -0.26, pistol: true };
  },

  stinger(g, m) {
    // 蜂刺：方盒机匣 + 三角骨架托 + 前部散热棱 + 长直弹匣 + 短枪管
    // 三角形骨架枪托（中空）
    g.add(extrude([[-0.12, 0.04], [-0.305, 0.028], [-0.31, -0.072], [-0.28, -0.072], [-0.275, -0.03], [-0.16, -0.018], [-0.12, -0.03]], 0.044, m.gunDark, [[[-0.265, 0.004], [-0.155, 0.002], [-0.16, -0.004], [-0.262, -0.012]], [[-0.285, -0.012], [-0.272, -0.055], [-0.16, -0.03], [-0.16, -0.022]]], 0.0022));
    g.add(extrude(rrect(-0.335, -0.085, -0.30, 0.042, 0.01), 0.048, m.polymer, null, 0.0025));
    g.add(box(0.008, 0.095, 0.04, -0.34, -0.025, 0, m.rubber));
    // 机匣 + 斜切前护木
    g.add(extrude([[-0.13, -0.04], [-0.13, 0.044], [0.15, 0.044], [0.225, 0.032], [0.26, 0.008], [0.26, -0.024], [0.18, -0.038], [0.08, -0.045], [0.0, -0.048]], 0.052, m.gun, null, 0.003));
    plate(g, rrect(-0.11, -0.03, 0.14, 0.032, 0.006), 0.026, 0.003, m.gunLight, 0.0008);
    // 前部散热棱（竖向 5 条）
    for (let i = 0; i < 5; i++) seam(g, 0.155 + i * 0.022, -0.002, 0.056, 0.0275, true, m.darkSlot, 0.006, 0.003);
    seam(g, 0.02, 0.004, 0.24, 0.0275, false, m.gunDark, 0.002, 0.002);
    pin(g, -0.11, -0.018, 0.028, m.gunDark, 0.0045);
    boltHead(g, 0.1, -0.02, 0.028, m.steel, 0.0055);
    plate(g, rrect(0.085, 0.012, 0.13, 0.032, 0.004), 0.028, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.028, 0.01, 0.012, 0.12, 0.022, 0.05, m.gunEdge));
    // 顶部导轨 + 瞄具
    g.add(box(0.22, 0.008, 0.036, 0.01, 0.048, 0, m.gunLight));
    g.add(rail(-0.105, 0.175, 0.052));
    sightRear(g, -0.09, 0.062, m.gun, { sightY: 0.104, w: 0.034 });
    sightFront(g, 0.15, 0.062, m.gun, m, { sightY: 0.104, w: 0.034 });
    // 枪口
    g.add(cylX(0.013, 0.07, 0.285, 0.006, 0, m.gunDark, 0.013, 16));
    g.add(cylX(0.017, 0.026, 0.30, 0.006, 0, m.gun, 0.017, 16));
    for (let i = 0; i < 2; i++) g.add(cylX(0.018, 0.005, 0.29 + i * 0.012, 0.006, 0, m.darkSlot, 0.018, 16));
    g.add(cylX(0.0105, 0.004, 0.314, 0.006, 0, m.darkSlot, 0.0105, 12));
    // 握把 / 护圈 / 长直弹匣
    pistolGrip(g, 0.015, -0.04, 0.108, -0.22, 0.04, m, 5);
    guardLoop(g, 0.0, -0.094, 0.075, -0.042, 0.026, m.gun, 0.0065);
    trigger(g, 0.035, -0.062, m.steel, 0.28);
    g.add(extrude([[0.04, -0.045], [0.108, -0.045], [0.112, -0.06], [0.06, -0.062]], 0.044, m.gun, null, 0.002));
    const mag = makeMag([[0.062, -0.04], [0.108, -0.04], [0.104, -0.165], [0.10, -0.275], [0.054, -0.275], [0.058, -0.16]], 0.032, m.gunDark, {
      ribs: [
        { x: 0.081, y: -0.10, w: 0.005, h: 0.13, ribMat: m.gun },
        { x: 0.096, y: -0.1, w: 0.004, h: 0.13, ribMat: m.gun },
      ],
      base: { x: 0.077, y: -0.28, w: 0.062, h: 0.012, mat: m.gun },
    });
    g.add(mag);
    return { sightY: 0.104, grip: { x: 0.012, y: -0.095 }, fore: { x: 0.19, y: -0.03 }, muzzle: [0.32, 0.006, 0], adsZ: -0.28 };
  },

  classic(g, m) {
    // 标配（原皮 CLASSIC，按 docs/refs/weapons2/classic_default_hip.jpg + docs/refs/weapons/classic.jpg 重建）
    // 方正套筒 + 倒角顶面 / 前后防滑纹 / 抛壳窗亮钢枪管 / 空仓挂机与分解杆 / 聚合物防滑颗粒握把 + 导轨护圈
    const gripM = m.polymerGrip || m.polymer;
    // 1) 下机匣：聚合物骨架；后部海狸尾上翘包住套筒尾端，前段防尘盖带下导轨
    g.add(extrude([[-0.108, -0.004], [-0.108, 0.012], [-0.086, 0.014], [-0.072, 0.012], [0.10, 0.012], [0.116, 0.003], [0.112, -0.014], [0.068, -0.019], [0.045, -0.022], [0.006, -0.03], [-0.052, -0.031], [-0.086, -0.022]], 0.033, m.polymer, null, 0.0038));
    // 海狸尾（握把上方护手弧面，贴合手掌虎口）
    g.add(extrude(rrect(-0.108, -0.014, -0.070, 0.015, 0.010), 0.036, m.polymer, null, 0.004));
    // 防尘盖侧面造型线 + 下导轨（两段横槽）
    seam(g, 0.055, -0.004, 0.098, 0.0170, false, m.polymerLight, 0.005, 0.0022);
    g.add(extrude(rrect(0.040, -0.034, 0.104, -0.023, 0.004), 0.020, m.polymer, null, 0.0022));
    for (let i = 0; i < 2; i++) g.add(box(0.008, 0.008, 0.022, 0.060 + i * 0.024, -0.030, 0, m.darkSlot));
    // 2) 上套筒：圆角截面放样主壳体（顶部大圆角肩线/前端收口一次成型，不再是扁平方盒）
    g.add(loftX([
      { x: -0.100, cy: 0.0245, hy: 0.0130, hz: 0.0150, r: 0.0050 },
      { x: -0.086, cy: 0.0260, hy: 0.0190, hz: 0.0178, r: 0.0068 },
      { x: -0.045, cy: 0.0265, hy: 0.0208, hz: 0.0186, r: 0.0075 },
      { x: 0.030, cy: 0.0265, hy: 0.0210, hz: 0.0186, r: 0.0075 },
      { x: 0.080, cy: 0.0260, hy: 0.0202, hz: 0.0182, r: 0.0072 },
      { x: 0.108, cy: 0.0248, hy: 0.0180, hz: 0.0172, r: 0.0064 },
      { x: 0.120, cy: 0.0235, hy: 0.0132, hz: 0.0145, r: 0.0052 },
    ], m.gun, { subdiv: 3 }));
    // 套筒顶部中线（防反光凹槽线）
    g.add(box(0.128, 0.0018, 0.0028, 0.004, 0.0472, 0, m.gunDark));
    // 套筒前/后斜肩高光棱（细窄，不抢材质）
    for (const side of [1, -1]) {
      g.add(box(0.172, 0.0022, 0.0020, 0.004, 0.0412, side * 0.0178, m.gunEdge));
      g.add(box(0.086, 0.0018, 0.0020, 0.032, 0.0123, side * 0.0174, m.gun));
    }
    // 后部 7 道斜向防滑纹 + 前部 3 道直防滑纹（凹槽 + 凸棱交替）
    for (let i = 0; i < 7; i++) {
      for (const side of [1, -1]) {
        const b0 = box(0.0050, 0.026, 0.0030, -0.079 + i * 0.0087, 0.027, side * 0.0184, m.gunDark);
        b0.rotation.z = -0.13; g.add(b0);
        const b1 = box(0.0022, 0.023, 0.0034, -0.083 + i * 0.0087, 0.027, side * 0.0186, m.gunLight);
        b1.rotation.z = -0.13; g.add(b1);
      }
    }
    for (let i = 0; i < 3; i++) for (const side of [1, -1]) {
      g.add(box(0.0040, 0.024, 0.0030, 0.078 + i * 0.008, 0.026, side * 0.0184, m.gunDark));
      g.add(box(0.0018, 0.020, 0.0032, 0.0802 + i * 0.008, 0.026, side * 0.0186, m.gunLight));
    }
    // 套筒侧线
    seam(g, 0.0, 0.0165, 0.176, 0.0186, false, m.gunDark, 0.0016, 0.0018);
    // 3) 空仓挂机杆 / 分解杆 / 弹匣释放钮（两侧）
    for (const side of [1, -1]) {
      const stop = extrude(rrect(-0.042, 0.0150, 0.040, 0.0215, 0.0025), 0.0030, m.gunEdge, null, 0.0008);
      stop.position.z = side * 0.0190; g.add(stop);
      g.add(cylZ(0.0036, 0.0042, -0.036, 0.0185, side * 0.0188, m.gunDark, 0.0036, 12));
      const take = extrude(rrect(0.060, 0.0105, 0.082, 0.0150, 0.0020), 0.0030, m.gunEdge, null, 0.0007);
      take.position.z = side * 0.0189; g.add(take);
    }
    // 4) 抛壳窗 + 亮钢枪管/枪机 + 抽壳钩（右侧，第一人称镜像后正对镜头）
    plate(g, rrect(-0.004, 0.0225, 0.050, 0.0418, 0.0035), 0.0184, 0.0024, m.darkSlot, 0.0006);
    g.add(box(0.036, 0.009, 0.0024, 0.022, 0.0315, 0.0196, m.steel));
    g.add(cylX(0.0062, 0.042, 0.028, 0.0290, 0.0188, m.gunEdge, 0.0062, 12));
    g.add(box(0.022, 0.005, 0.0030, 0.055, 0.0330, 0.0196, m.gunEdge));
    // 5) 枪口：套筒前脸倒角 + 内凹枪管口（官方无外凸银色衬管）
    g.add(cylX(0.0100, 0.006, 0.117, 0.025, 0, m.gunEdge, 0.0096, 20));
    g.add(cylX(0.0078, 0.012, 0.110, 0.025, 0, m.darkSlot, 0.0078, 18));
    g.add(cylX(0.0052, 0.008, 0.119, 0.025, 0, m.blackHole || m.darkSlot, 0.0052, 14));
    // 6) 准星（三角片 + 橙点）与照门（双耳缺口 + 两粒橙点）；顶 = 0.053
    g.add(extrude([[0.092, 0.0465], [0.112, 0.0390], [0.112, 0.0468], [0.092, 0.0525]], 0.014, m.gun, null, 0.0015));
    g.add(box(0.007, 0.0075, 0.0065, 0.104, 0.0500, 0, m.gun));
    g.add(cylX(0.0024, 0.004, 0.100, 0.0520, 0, m.accent, 0.0024, 10));
    g.add(box(0.018, 0.006, 0.029, -0.086, 0.0495, 0, m.gun));
    for (const sgn of [1, -1]) {
      g.add(box(0.013, 0.0085, 0.0065, -0.083, 0.0515, sgn * 0.0095, m.gun));
      g.add(cylX(0.0018, 0.003, -0.088, 0.0536, sgn * 0.0095, m.accent, 0.0018, 8));
    }
    // 7) 扳机护圈（方中带弧 + 前指托钩）+ 扳机
    guardLoop(g, -0.052, -0.075, 0.030, -0.029, 0.024, m.polymer, 0.0075);
    g.add(extrude([[0.016, -0.030], [0.036, -0.030], [0.031, -0.052], [0.016, -0.064], [0.008, -0.060]], 0.022, m.polymer, null, 0.0022));
    trigger(g, -0.010, -0.052, m.gunDark, 0.32);
    // 8) 握把 + 可抽出弹匣（独立 group，name='mag'）；握把防滑颗粒材质
    makeDetachablePistolGrip(g, -0.056, -0.026, 0.104, -0.16, 0.034, { ...m, polymerGrip: gripM });
    // 握把指槽侧板与橙色弹匣底板线（stipple 面 + 边缘压条）
    for (const side of [1, -1]) {
      const gp = extrude(rrect(-0.092, -0.100, -0.046, -0.038, 0.016), 0.0020, m.polymerLight, null, 0.0005);
      gp.position.z = side * 0.0174; g.add(gp);
      const inset = extrude(rrect(-0.088, -0.096, -0.050, -0.042, 0.013), 0.0012, gripM, null, 0.0004);
      inset.position.z = side * 0.0183; g.add(inset);
      for (let i = 0; i < 3; i++) {
        const groove = box(0.005, 0.054, 0.0024, -0.084 + i * 0.0125, -0.069, side * 0.0190, m.polymer);
        groove.rotation.z = -0.22; g.add(groove);
      }
    }
    return { sightY: 0.053, grip: { x: -0.060, y: -0.092 }, fore: null, muzzle: [0.120, 0.025, 0], adsZ: -0.33, pistol: true };
  },

  shorty(g, m) {
    // 短炮：短粗双管霰弹 —— 并排双管 + 顶部肋条 + 大型双孔枪口 + 带槽泵动护木 + 短握把
    g.add(cylX(0.021, 0.31, 0.085, 0.024, 0.023, m.gun, 0.021, 18));
    g.add(cylX(0.021, 0.31, 0.085, 0.024, -0.023, m.gun, 0.021, 18));
    g.add(cylX(0.025, 0.036, 0.25, 0.024, 0.023, m.gunLight, 0.025, 18));
    g.add(cylX(0.025, 0.036, 0.25, 0.024, -0.023, m.gunLight, 0.025, 18));
    g.add(cylX(0.016, 0.008, 0.27, 0.024, 0.023, m.darkSlot, 0.016, 16));
    g.add(cylX(0.016, 0.008, 0.27, 0.024, -0.023, m.darkSlot, 0.016, 16));
    g.add(extrude([[0.0, 0.043], [0.22, 0.043], [0.22, 0.052], [0.0, 0.054]], 0.018, m.gunDark, null, 0.0018));
    g.add(box(0.014, 0.008, 0.03, 0.225, 0.056, 0, m.gun)); // 准星座
    sightFront(g, 0.225, 0.06, m.gun, m, { sightY: 0.082, w: 0.02, ears: false });
    // 泵动护木（带散热槽与底棱）
    g.add(extrude(rrect(0.02, -0.048, 0.085, 0.03, 0.008), 0.074, m.polymer, null, 0.003));
    for (let i = 0; i < 4; i++) seam(g, 0.03 + i * 0.015, -0.01, 0.06, 0.037, true, m.polymerLight, 0.004, 0.0025);
    g.add(extrude([[0.128, -0.034], [0.128, 0.038], [-0.02, 0.044], [0.02, 0.03], [0.025, -0.014], [0.0, -0.034]], 0.052, m.gun, null, 0.003));
    plate(g, rrect(-0.112, -0.024, 0.005, 0.026, 0.006), 0.0275, 0.003, m.gunLight, 0.0008);
    boltHead(g, -0.085, 0.002, 0.03, m.steel, 0.0055);
    pin(g, -0.055, -0.016, 0.03, m.gunDark, 0.004);
    // 后部瞄具缺口（与准星同高 0.082）
    g.add(box(0.018, 0.012, 0.036, -0.09, 0.046, 0, m.gun));
    sightRear(g, -0.09, 0.052, m.gun, { sightY: 0.082, w: 0.036 });
    // 握把 / 护圈 / 双扳机
    pistolGrip(g, -0.085, -0.03, 0.108, -0.32, 0.04, m, 4);
    guardLoop(g, -0.07, -0.09, 0.02, -0.04, 0.026, m.gun, 0.0065);
    trigger(g, -0.032, -0.06, m.steel, 0.3);
    return { sightY: 0.082, grip: { x: -0.09, y: -0.082 }, fore: { x: 0.052, y: -0.022 }, muzzle: [0.272, 0.024, 0], adsZ: -0.25, pistol: true };
  },

  frenzy(g, m) {
    // 狂怒：冲锋手枪 —— 长套筒 + 前倾加长弹匣 + 护圈 + 橙底板
    g.add(extrude([[-0.082, 0.008], [-0.082, 0.044], [0.06, 0.046], [0.088, 0.032], [0.088, 0.01]], 0.036, m.gun, null, 0.0025));
    g.add(extrude([[-0.08, -0.022], [-0.08, 0.01], [0.078, 0.01], [0.086, -0.012], [0.01, -0.028], [-0.058, -0.03]], 0.034, m.polymer, null, 0.0025));
    // 防滑纹
    for (let i = 0; i < 5; i++) for (const side of [1, -1]) g.add(box(0.005, 0.024, 0.0028, 0.058 - i * 0.01, 0.028, side * 0.0188, m.gunDark));
    // 抛壳窗 + 枪管
    plate(g, rrect(0.0, 0.026, 0.04, 0.043, 0.003), 0.018, 0.0022, m.darkSlot, 0.0005);
    g.add(cylX(0.0075, 0.03, 0.1, 0.022, 0, m.steel, 0.0075, 14));
    g.add(cylX(0.006, 0.006, 0.117, 0.022, 0, m.darkSlot, 0.006, 12));
    // 准星 / 照门（同高 0.066）
    sightFront(g, 0.076, 0.046, m.gun, m, { sightY: 0.066, w: 0.016, ears: false });
    sightRear(g, -0.073, 0.046, m.gun, { sightY: 0.066, w: 0.028 });
    g.add(box(0.022, 0.014, 0.008, -0.068, 0.042, 0.021, m.gunEdge)); // 保险杆
    // 下导轨 + 护圈
    g.add(extrude([[0.035, -0.028], [0.084, -0.02], [0.082, -0.012], [0.035, -0.02]], 0.026, m.gun, null, 0.0015));
    guardLoop(g, -0.02, -0.072, 0.05, -0.026, 0.022, m.polymer, 0.007);
    trigger(g, 0.008, -0.05, m.steel, 0.3);
    pistolGrip(g, -0.05, -0.026, 0.1, -0.15, 0.032, m, 4);
    g.add(box(0.008, 0.012, 0.012, -0.004, -0.026, 0.018, m.gunEdge));
    // 前倾加长弹匣
    const mag = makeMag([[-0.048, -0.1], [-0.006, -0.092], [0.012, -0.215], [-0.03, -0.224]], 0.028, m.gunDark, {
      ribs: [
        { x: -0.02, y: -0.12, w: 0.005, h: 0.012, rot: 0.18, ribMat: m.gun },
        { x: -0.014, y: -0.17, w: 0.005, h: 0.012, rot: 0.18, ribMat: m.gun },
      ],
      base: { x: -0.01, y: -0.22, w: 0.05, h: 0.011, rot: 0.15, mat: m.accent },
    });
    g.add(mag);
    return { sightY: 0.066, grip: { x: -0.052, y: -0.08 }, fore: null, muzzle: [0.122, 0.022, 0], adsZ: -0.33, pistol: true };
  },

  ghost(g, m) {
    // 鬼魅：细长套筒 + 长方形消音器 + 长下导轨 + 前后防滑纹
    g.add(extrude([[-0.088, -0.022], [-0.088, 0.012], [0.128, 0.012], [0.136, 0.0], [0.092, -0.018], [0.0, -0.028], [-0.06, -0.032]], 0.032, m.polymer, null, 0.0028));
    g.add(extrude([[-0.095, 0.012], [-0.095, 0.044], [0.10, 0.044], [0.134, 0.028], [0.134, 0.012]], 0.034, m.gun, null, 0.0025));
    for (let i = 0; i < 5; i++) for (const side of [1, -1]) g.add(box(0.005, 0.024, 0.0028, 0.078 - i * 0.011, 0.028, side * 0.0178, m.gunDark));
    for (let i = 0; i < 4; i++) for (const side of [1, -1]) g.add(box(0.004, 0.018, 0.0028, 0.128 + i * 0.007, 0.03, side * 0.0178, m.gunDark));
    plate(g, rrect(0.012, 0.022, 0.06, 0.042, 0.003), 0.017, 0.0025, m.darkSlot, 0.0005);
    g.add(cylX(0.008, 0.028, 0.14, 0.024, 0, m.gunDark, 0.008, 14));
    // 准星（橙） / 照门（同高 0.064）
    sightFront(g, 0.112, 0.046, m.gun, m, { sightY: 0.064, w: 0.016, ears: false });
    sightRear(g, -0.086, 0.046, m.gun, { sightY: 0.064, w: 0.028 });
    // 长下导轨 + 槽
    g.add(extrude([[0.04, -0.03], [0.13, -0.02], [0.128, -0.006], [0.04, -0.016]], 0.028, m.gun, null, 0.002));
    for (let i = 0; i < 3; i++) g.add(box(0.012, 0.007, 0.03, 0.06 + i * 0.018, -0.025, 0, m.darkSlot));
    // 长方形消音器（圆角 + 前斜切 + 尾环）
    g.add(extrude(rrect(0.14, 0.004, 0.385, 0.042, 0.009), 0.04, m.gunDark, null, 0.0028));
    g.add(extrude(rrect(0.136, 0.0, 0.168, 0.046, 0.008), 0.046, m.gun, null, 0.002));
    for (let i = 0; i < 3; i++) seam(g, 0.33 + i * 0.014, 0.023, 0.03, 0.021, true, m.gun, 0.003, 0.002);
    g.add(extrude(rrect(0.375, 0.008, 0.392, 0.038, 0.007), 0.036, m.gun, null, 0.0015));
    // 护圈 / 握把
    guardLoop(g, -0.048, -0.072, 0.022, -0.026, 0.022, m.polymer, 0.007);
    trigger(g, -0.01, -0.05, m.steel, 0.3);
    pistolGrip(g, -0.052, -0.028, 0.11, -0.2, 0.032, m, 5);
    g.add(box(0.008, 0.012, 0.012, -0.008, -0.028, 0.018, m.gunEdge));
    return { sightY: 0.064, grip: { x: -0.055, y: -0.085 }, fore: null, muzzle: [0.40, 0.023, 0], adsZ: -0.33, pistol: true };
  },

  tracer(g, m) {
    // 追猎：长套筒 + 银色顶条 + 前部补偿器开孔 + 加长弹匣底板 + 黄准星
    g.add(extrude([[-0.088, -0.02], [-0.088, 0.014], [0.155, 0.014], [0.165, -0.004], [0.12, -0.022], [0.03, -0.03], [-0.058, -0.032]], 0.036, m.polymer, null, 0.0028));
    g.add(extrude([[-0.098, 0.014], [-0.098, 0.047], [0.125, 0.047], [0.125, 0.038], [0.195, 0.038], [0.195, 0.018], [0.125, 0.014]], 0.038, m.gun, null, 0.0025));
    // 银色顶条（滑套上部）
    g.add(extrude(rrect(-0.07, 0.043, 0.115, 0.051, 0.002), 0.024, m.steel, null, 0.0012));
    // 补偿器开孔（前部顶 + 侧）
    for (let i = 0; i < 4; i++) {
      g.add(box(0.012, 0.006, 0.04, 0.135 + i * 0.014, 0.04, 0, m.darkSlot));
      for (const side of [1, -1]) g.add(box(0.01, 0.014, 0.003, 0.135 + i * 0.014, 0.028, side * 0.0198, m.darkSlot));
    }
    // 前后防滑纹
    for (let i = 0; i < 5; i++) for (const side of [1, -1]) g.add(box(0.005, 0.024, 0.003, 0.068 - i * 0.011, 0.03, side * 0.0198, m.gunDark));
    // 抛壳窗 + 导轨槽
    plate(g, rrect(0.0, 0.024, 0.052, 0.043, 0.003), 0.019, 0.0025, m.darkSlot, 0.0005);
    g.add(extrude([[0.07, -0.03], [0.165, -0.018], [0.16, -0.004], [0.07, -0.014]], 0.028, m.gun, null, 0.002));
    for (let i = 0; i < 3; i++) g.add(box(0.012, 0.006, 0.03, 0.09 + i * 0.02, -0.024, 0, m.darkSlot));
    // 准星 / 照门（同高 0.066）
    sightFront(g, 0.108, 0.047, m.gun, m, { sightY: 0.066, w: 0.017, ears: false });
    sightRear(g, -0.088, 0.048, m.gun, { sightY: 0.066, w: 0.03 });
    // 弹匣座底板（加长）
    g.add(extrude(rrect(-0.1, -0.05, -0.06, -0.022, 0.006), 0.042, m.gunDark, null, 0.0025));
    // 护圈 / 扳机 / 握把
    guardLoop(g, -0.05, -0.072, 0.024, -0.022, 0.024, m.polymer, 0.007);
    trigger(g, -0.01, -0.048, m.steel, 0.28);
    pistolGrip(g, -0.052, -0.03, 0.105, -0.18, 0.034, m, 4);
    g.add(box(0.008, 0.012, 0.012, -0.006, -0.03, 0.02, m.gunEdge));
    g.add(box(0.02, 0.014, 0.008, -0.03, 0.012, -0.02, m.gunEdge));
    return { sightY: 0.066, grip: { x: -0.055, y: -0.085 }, fore: null, muzzle: [0.2, 0.028, 0], adsZ: -0.33, pistol: true };
  },

  bucky(g, m) {
    // 雄鹿：泵动霰弹枪 —— 传统枪托 + 长枪管 + 管式弹仓 + 带棱护木
    g.add(extrude([[-0.13, 0.038], [-0.41, 0.025], [-0.415, -0.078], [-0.36, -0.085], [-0.22, -0.064], [-0.13, -0.038]], 0.046, m.polymer, null, 0.003));
    plate(g, rrect(-0.38, -0.055, -0.215, -0.015, 0.008), 0.023, 0.0025, m.polymerLight, 0.0008);
    cheekRest(g, -0.38, -0.22, 0.028, m.gunLight, 0.01);
    buttPad(g, -0.425, -0.082, 0.03, 0.052, m.rubber);
    // 机匣
    g.add(extrude([[-0.14, -0.036], [-0.14, 0.04], [0.02, 0.044], [0.03, 0.022], [0.03, -0.02], [0.0, -0.036]], 0.05, m.gun, null, 0.003));
    plate(g, rrect(-0.105, 0.004, -0.02, 0.03, 0.004), 0.025, 0.003, m.darkSlot, 0.0006); // 抛壳窗
    g.add(box(0.03, 0.01, 0.01, -0.045, 0.016, 0.048, m.gunEdge));
    boltHead(g, -0.1, -0.018, 0.026, m.steel, 0.005);
    pin(g, -0.06, -0.02, 0.026, m.gunDark, 0.004);
    // 枪管 + 管式弹仓 + 连接箍
    g.add(cylX(0.0155, 0.47, 0.255, 0.024, 0, m.gun, 0.0155, 18));
    g.add(cylX(0.0135, 0.43, 0.235, -0.008, 0, m.gunDark, 0.0135, 16));
    g.add(cylX(0.019, 0.026, 0.492, 0.024, 0, m.gunLight, 0.019, 16));
    g.add(cylX(0.014, 0.006, 0.507, 0.024, 0, m.darkSlot, 0.014, 14));
    g.add(cylX(0.016, 0.026, 0.445, -0.008, 0, m.gun, 0.016, 14));
    g.add(box(0.014, 0.05, 0.03, 0.445, 0.008, 0, m.gun)); // 枪管 / 弹仓连接块
    g.add(box(0.018, 0.012, 0.022, 0.455, 0.04, 0, m.gun)); // 准星座
    sightFront(g, 0.455, 0.045, m.gun, m, { sightY: 0.076, w: 0.018, ears: false });
    // 照门放在机匣尾部（贴近射手；缺口顶 0.076）
    g.add(box(0.03, 0.008, 0.034, -0.108, 0.044, 0, m.gun));
    sightRear(g, -0.108, 0.048, m.gun, { sightY: 0.076, w: 0.034 });
    // 泵动护木（带护槽）
    g.add(extrude(rrect(0.075, -0.036, 0.235, 0.008, 0.012), 0.052, m.polymer, null, 0.003));
    for (let i = 0; i < 6; i++) seam(g, 0.09 + i * 0.024, -0.012, 0.04, 0.027, true, m.polymerLight, 0.004, 0.0025);
    // 握把 / 护圈 / 扳机
    pistolGrip(g, -0.075, -0.03, 0.1, -0.34, 0.038, m, 4);
    guardLoop(g, -0.06, -0.088, 0.02, -0.036, 0.026, m.gun, 0.0065);
    trigger(g, -0.02, -0.06, m.steel, 0.3);
    return { sightY: 0.076, grip: { x: -0.08, y: -0.082 }, fore: { x: 0.155, y: -0.02 }, muzzle: [0.51, 0.024, 0], adsZ: -0.24 };
  },

  judge(g, m) {
    // 判官：转轮弹鼓霰弹枪 —— 实心战术托 + 长机匣护罩 + 弹鼓 + 4 发红壳霰弹 + 前准星
    // 实心战术枪托
    g.add(extrude([[-0.13, 0.04], [-0.375, 0.03], [-0.38, -0.078], [-0.31, -0.086], [-0.2, -0.05], [-0.13, -0.038]], 0.052, m.polymer, null, 0.003));
    plate(g, rrect(-0.345, -0.055, -0.17, -0.005, 0.012), 0.026, 0.003, m.polymerLight, 0.0008);
    cheekRest(g, -0.35, -0.19, 0.034, m.gunLight, 0.012);
    buttPad(g, -0.388, -0.084, 0.036, 0.056, m.rubber);
    // 机匣
    g.add(extrude([[-0.16, -0.045], [-0.16, 0.052], [0.05, 0.058], [0.12, 0.05], [0.18, 0.044], [0.18, -0.02], [0.08, -0.04], [-0.02, -0.046]], 0.06, m.gun, null, 0.003));
    plate(g, rrect(-0.14, -0.02, 0.12, 0.04, 0.006), 0.03, 0.003, m.gunLight, 0.0008);
    seam(g, -0.01, 0.01, 0.26, 0.032, false, m.gunDark, 0.002, 0.002);
    boltHead(g, 0.11, -0.012, 0.031, m.steel, 0.0055);
    pin(g, -0.11, 0.008, 0.031, m.gunDark, 0.0045);
    plate(g, rrect(-0.11, 0.012, -0.04, 0.032, 0.004), 0.031, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.03, 0.01, 0.012, -0.075, 0.022, 0.058, m.gunEdge));
    // 粗壮枪管护罩 + 3 条大型散热槽
    g.add(extrude([[0.17, -0.03], [0.17, 0.048], [0.41, 0.043], [0.42, 0.01], [0.41, -0.018]], 0.056, m.gun, null, 0.003));
    sideVents(g, 0.029, [[0.195, 0.006, 0.245, 0.032, 0.006], [0.265, 0.006, 0.315, 0.032, 0.006], [0.335, 0.006, 0.385, 0.032, 0.006]]);
    seam(g, 0.29, -0.01, 0.2, 0.029, false, m.gunDark, 0.002, 0.002);
    g.add(cylX(0.016, 0.06, 0.43, 0.014, 0.008, m.gunDark, 0.016, 16));
    g.add(cylX(0.016, 0.06, 0.43, 0.014, -0.008, m.gunDark, 0.016, 16));
    g.add(cylX(0.013, 0.005, 0.462, 0.014, 0.008, m.darkSlot, 0.013, 14));
    g.add(cylX(0.013, 0.005, 0.462, 0.014, -0.008, m.darkSlot, 0.013, 14));
    // 顶部导轨 + 瞄具
    g.add(box(0.22, 0.01, 0.042, 0.03, 0.056, 0, m.gunLight));
    g.add(rail(-0.135, 0.15, 0.061));
    // 判官原皮 ADS：后部高座环形照门（圆孔）+ 前准星带双耳
    ringSightRear(g, -0.12, 0.066, m.gun, { sightY: 0.112, r: 0.017, w: 0.046, wings: false });
    sightFront(g, 0.135, 0.066, m.gun, m, { sightY: 0.112, w: 0.036 });
    // 弹鼓 + 4 发红色霰弹（黄铜底火在右侧）
    const drum = new THREE.Group(); drum.name = 'mag';
    drum.add(cylZ(0.064, 0.078, 0.03, -0.085, 0, m.gunDark, 0.064, 24));
    drum.add(cylZ(0.068, 0.01, 0.03, -0.085, 0.04, m.gun, 0.068, 24));
    drum.add(cylZ(0.068, 0.01, 0.03, -0.085, -0.04, m.gun, 0.068, 24));
    drum.add(cylZ(0.03, 0.082, 0.03, -0.085, 0, m.gun, 0.03, 18));
    for (let i = 0; i < 4; i++) {
      const yy = -0.048 - i * 0.026;
      for (const zz of [0.044, -0.044]) {
        drum.add(cylX(0.0115, 0.085, 0.03, yy, zz, m.shellRed, 0.0115, 12));
        drum.add(cylX(0.0128, 0.02, 0.068, yy, zz, m.brass, 0.0128, 12));
        drum.add(cylX(0.004, 0.004, 0.079, yy, zz, m.gunEdge, 0.004, 8));
      }
    }
    g.add(drum);
    g.add(box(0.075, 0.048, 0.07, 0.03, -0.03, 0, m.gun)); // 弹鼓上座
    // 握把 / 护圈 / 扳机
    pistolGrip(g, -0.035, -0.038, 0.108, -0.3, 0.04, m, 5);
    guardLoop(g, -0.02, -0.096, 0.06, -0.042, 0.028, m.gun, 0.0065);
    trigger(g, 0.02, -0.064, m.steel, 0.28);
    g.add(extrude([[-0.005, -0.042], [0.08, -0.042], [0.1, -0.062], [0.06, -0.066], [-0.01, -0.062]], 0.05, m.gun, null, 0.002));
    return { sightY: 0.112, grip: { x: -0.04, y: -0.095 }, fore: { x: 0.26, y: -0.034 }, muzzle: [0.465, 0.014, 0], adsZ: -0.30 };
  },

  bulldog(g, m) {
    // 獠犬：无托步枪 —— 一体角形枪身 + 顶部镂空轨 + 后置弹匣 + 大护圈前握把 + 斜切前护木
    // 主体（含顶部两个长槽镂空 + 枪托减重孔）
    g.add(extrude([[-0.315, -0.062], [-0.315, 0.055], [0.10, 0.062], [0.17, 0.048], [0.33, 0.03], [0.345, -0.008], [0.30, -0.04], [0.16, -0.052], [0.05, -0.05], [-0.1, -0.06], [-0.2, -0.075], [-0.28, -0.072]], 0.054, m.gun, [
      [[-0.285, -0.052], [-0.22, -0.055], [-0.22, -0.03], [-0.285, -0.02]],
      [[-0.27, 0.03], [-0.19, 0.032], [-0.17, 0.05], [-0.27, 0.048]],
      [[-0.12, 0.03], [-0.04, 0.032], [-0.02, 0.05], [-0.12, 0.048]],
    ], 0.003));
    g.add(box(0.014, 0.115, 0.058, -0.325, -0.004, 0, m.rubber));
    // 侧面装甲板 + 缝线 + 细节
    plate(g, rrect(-0.3, -0.02, 0.12, 0.022, 0.006), 0.027, 0.003, m.gunLight, 0.0008);
    seam(g, -0.08, 0.0, 0.4, 0.029, false, m.gunDark, 0.002, 0.002);
    seam(g, 0.16, 0.018, 0.15, 0.029, false, m.gunDark, 0.002, 0.002);
    boltHead(g, -0.26, 0.0, 0.03, m.steel, 0.0055);
    boltHead(g, 0.09, 0.002, 0.03, m.steel, 0.0055);
    plate(g, rrect(-0.21, 0.004, -0.15, 0.022, 0.003), 0.03, 0.0025, m.darkSlot, 0.0005); // 抛壳窗
    // 顶部导轨 + 准星
    g.add(box(0.28, 0.012, 0.036, -0.02, 0.061, 0, m.gunLight));
    g.add(rail(-0.155, 0.115, 0.067));
    vSightRear(g, -0.135, 0.074, m.gun, m, { sightY: 0.112, w: 0.052 });
    vSightFront(g, 0.088, 0.074, m.gun, m, { sightY: 0.112, w: 0.04 });
    // 前护木斜切 + 枪管 + 制退器
    g.add(extrude([[0.17, 0.03], [0.32, 0.018], [0.345, -0.012], [0.30, -0.04], [0.17, -0.05], [0.22, -0.015], [0.22, 0.02]], 0.05, m.gunDark, null, 0.0025));
    g.add(cylX(0.011, 0.1, 0.24, 0.012, 0, m.gunDark, 0.011, 14));
    g.add(cylX(0.016, 0.062, 0.315, 0.012, 0, m.gun, 0.016, 16));
    for (let i = 0; i < 3; i++) g.add(box(0.009, 0.033, 0.038, 0.30 + i * 0.016, 0.012, 0, m.darkSlot));
    g.add(cylX(0.0105, 0.004, 0.348, 0.012, 0, m.darkSlot, 0.0105, 12));
    // 大护圈 + 前握把块 + 扳机 + 握把
    guardLoop(g, -0.02, -0.118, 0.11, -0.045, 0.034, m.gun, 0.008);
    g.add(extrude(rrect(0.085, -0.128, 0.125, -0.042, 0.008), 0.038, m.polymer, null, 0.0025));
    for (let i = 0; i < 3; i++) seam(g, 0.105, -0.075 - i * 0.016, 0.028, 0.02, false, m.polymerLight, 0.003, 0.002);
    trigger(g, 0.025, -0.075, m.steel, 0.28);
    pistolGrip(g, -0.03, -0.048, 0.098, -0.18, 0.036, m, 4);
    // 后置弹匣（略前倾）
    const mag = makeMag([[-0.205, -0.07], [-0.135, -0.048], [-0.118, -0.185], [-0.18, -0.21]], 0.036, m.gunDark, {
      ribs: [
        { x: -0.18, y: -0.1, w: 0.03, h: 0.005, ribMat: m.gun },
        { x: -0.165, y: -0.14, w: 0.03, h: 0.005, ribMat: m.gun },
        { x: -0.15, y: -0.18, w: 0.03, h: 0.005, ribMat: m.gun },
      ],
      base: { x: -0.152, y: -0.207, w: 0.075, h: 0.014, rot: -0.2, mat: m.gun },
    });
    g.add(mag);
    return { sightY: 0.112, grip: { x: -0.03, y: -0.1 }, fore: { x: 0.10, y: -0.085 }, muzzle: [0.35, 0.012, 0], adsZ: -0.30 };
  },

  guardian(g, m) {
    // 戍卫：半自动步枪 —— 镂空枪托 + 长枪管 + 多室制退器 + 长护木散热孔 + 护耳准星 + 10 发短弹匣
    g.add(extrude([[-0.14, 0.042], [-0.445, 0.03], [-0.45, -0.08], [-0.38, -0.086], [-0.24, -0.058], [-0.14, -0.038]], 0.05, m.gunDark, [
      [[-0.405, -0.05], [-0.405, 0.004], [-0.23, -0.02], [-0.315, -0.058]],
      [[-0.36, 0.012], [-0.22, 0.008], [-0.24, 0.018], [-0.36, 0.022]],
    ], 0.003));
    buttPad(g, -0.458, -0.084, 0.034, 0.054, m.rubber);
    cheekRest(g, -0.4, -0.24, 0.03, m.gunLight, 0.01);
    // 机匣
    g.add(extrude([[-0.15, -0.04], [-0.15, 0.042], [0.03, 0.045], [0.14, 0.04], [0.14, -0.03], [0.05, -0.042], [-0.04, -0.045]], 0.054, m.gun, null, 0.003));
    plate(g, rrect(-0.13, -0.03, 0.09, 0.03, 0.006), 0.027, 0.003, m.gunLight, 0.0008);
    seam(g, -0.02, 0.0, 0.2, 0.029, false, m.gunDark, 0.002, 0.002);
    pin(g, -0.11, -0.02, 0.029, m.gunDark, 0.0045);
    boltHead(g, 0.075, -0.02, 0.029, m.steel, 0.0055);
    plate(g, rrect(0.0, 0.01, 0.07, 0.032, 0.004), 0.029, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.03, 0.01, 0.012, 0.04, 0.02, 0.056, m.gunEdge));
    // 长护木 + 4 条散热孔 + 导气管
    g.add(extrude([[0.12, -0.03], [0.12, 0.036], [0.355, 0.032], [0.37, 0.008], [0.36, -0.022]], 0.05, m.gun, null, 0.003));
    sideVents(g, 0.026, [[0.14, 0.004, 0.20, 0.024, 0.005], [0.215, 0.004, 0.275, 0.024, 0.005], [0.29, 0.004, 0.345, 0.022, 0.005]]);
    g.add(cylX(0.009, 0.3, 0.25, 0.041, 0, m.gunDark, 0.009, 12));
    g.add(box(0.036, 0.028, 0.03, 0.37, 0.04, 0, m.gun));
    g.add(box(0.16, 0.012, 0.044, 0.03, 0.046, 0, m.gunLight));
    g.add(rail(-0.13, 0.34, 0.052));
    // 长枪管 + 多室制退器
    g.add(cylX(0.011, 0.42, 0.34, 0.005, 0, m.gunDark, 0.011, 16));
    muzzleBrake(g, 0.555, 0.005, 0.095, 0.017, m.gun, m, 3, false);
    // 官方 ADS：后部大圆环（鬼环）+ 两侧上扬护翼，前准星细柱 + 橙色三角
    g.add(box(0.05, 0.012, 0.044, -0.115, 0.061, 0, m.gun));
    ringSightRear(g, -0.115, 0.066, m.gun, { sightY: 0.114, r: 0.025, w: 0.052, wings: true });
    ringSightFront(g, 0.402, 0.05, m.gun, m, { sightY: 0.114, w: 0.032 });
    // 弹匣（10 发短匣）
    const mag = makeMag([[0.02, -0.04], [0.088, -0.04], [0.098, -0.105], [0.092, -0.165], [0.032, -0.168], [0.024, -0.1]], 0.04, m.gunDark, {
      ribs: [
        { x: 0.06, y: -0.08, w: 0.05, h: 0.006, ribMat: m.gun },
        { x: 0.06, y: -0.115, w: 0.05, h: 0.006, ribMat: m.gun },
      ],
      base: { x: 0.062, y: -0.17, w: 0.07, h: 0.011, mat: m.gun },
    });
    g.add(mag);
    // 握把 / 护圈
    pistolGrip(g, -0.065, -0.038, 0.11, -0.3, 0.038, m, 5);
    guardLoop(g, -0.045, -0.092, 0.03, -0.04, 0.026, m.gun, 0.0065);
    trigger(g, -0.002, -0.062, m.steel, 0.28);
    return { sightY: 0.114, grip: { x: -0.07, y: -0.095 }, fore: { x: 0.24, y: -0.032 }, muzzle: [0.605, 0.005, 0], adsZ: -0.30 };
  },

  feral(g, m) {
    // 悍狼：长消音精准步枪 —— 大型消音器 + 石墨黑机匣 + 顶部 2 倍镜 + 镂空托 + 暗金点缀
    // 镂空枪托
    g.add(extrude([[-0.14, 0.042], [-0.43, 0.03], [-0.435, -0.082], [-0.37, -0.088], [-0.24, -0.06], [-0.14, -0.036]], 0.052, m.gun, [
      [[-0.39, -0.052], [-0.39, 0.004], [-0.22, -0.022], [-0.3, -0.06]],
    ], 0.003));
    buttPad(g, -0.444, -0.086, 0.034, 0.056, m.rubber);
    g.add(box(0.04, 0.012, 0.058, -0.405, -0.07, 0, m.gold));
    cheekRest(g, -0.39, -0.23, 0.03, m.gunLight, 0.012);
    plate(g, rrect(-0.34, 0.0, -0.2, 0.022, 0.008), 0.027, 0.0025, m.gunLight, 0.0008);
    // 机匣 + 长护木
    g.add(extrude([[-0.155, -0.04], [-0.155, 0.045], [0.04, 0.046], [0.12, 0.042], [0.40, 0.038], [0.415, 0.01], [0.405, -0.026], [0.14, -0.04], [0.04, -0.046]], 0.056, m.gun, null, 0.003));
    plate(g, rrect(-0.13, -0.03, 0.09, 0.034, 0.006), 0.028, 0.003, m.gunLight, 0.0008);
    seam(g, -0.02, 0.002, 0.2, 0.03, false, m.gunDark, 0.002, 0.002);
    pin(g, -0.11, -0.02, 0.03, m.gunDark, 0.0045);
    boltHead(g, 0.078, -0.02, 0.03, m.steel, 0.0055);
    plate(g, rrect(0.0, 0.008, 0.075, 0.032, 0.004), 0.03, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.03, 0.01, 0.012, 0.04, 0.02, 0.058, m.gold));
    // 护木散热孔 + 顶轨
    sideVents(g, 0.029, [[0.15, 0.004, 0.21, 0.024, 0.005], [0.225, 0.004, 0.285, 0.024, 0.005], [0.30, 0.004, 0.355, 0.022, 0.005]]);
    g.add(box(0.28, 0.012, 0.046, 0.005, 0.048, 0, m.gunLight));
    g.add(rail(-0.1, 0.35, 0.054));
    // 枪管 + 大型消音器（圆角矩形，斜纹 + 金环）
    g.add(cylX(0.011, 0.1, 0.42, 0.002, 0, m.gunDark, 0.011, 14));
    g.add(extrude(rrect(0.42, -0.032, 0.605, 0.038, 0.011), 0.052, m.gunDark, null, 0.003));
    g.add(extrude(rrect(0.412, -0.036, 0.445, 0.042, 0.01), 0.058, m.gun, null, 0.002));
    for (let i = 0; i < 3; i++) {
      for (const side of [1, -1]) {
        const gr = box(0.006, 0.064, 0.003, 0.455 + i * 0.016, 0.003, side * 0.0272, m.gun);
        gr.rotation.z = 0.35; g.add(gr);
      }
    }
    g.add(box(0.012, 0.072, 0.058, 0.432, 0.003, 0, m.gold));
    g.add(extrude(rrect(0.595, -0.028, 0.61, 0.034, 0.02), 0.046, m.gun, null, 0.0015));
    // 2 倍光学镜
    g.add(extrude([[-0.06, 0.054], [0.145, 0.054], [0.155, 0.068], [0.125, 0.082], [-0.03, 0.082], [-0.07, 0.07]], 0.048, m.gunDark, null, 0.0025));
    scope(g, 0.04, 0.096, 0.13, 0.019, m, { bell: 1.16, eye: 1.08, turret: true, mount: false });
    g.add(box(0.014, 0.024, 0.056, -0.015, 0.076, 0, m.gun));
    g.add(box(0.014, 0.024, 0.056, 0.085, 0.078, 0, m.gun));
    // 折叠机械瞄（镜后）
    sightRear(g, -0.085, 0.058, m.gun, { sightY: 0.082, w: 0.028 });
    // 弯弹匣（暗金底板）
    const mag = makeMag([[0.015, -0.04], [0.082, -0.04], [0.098, -0.095], [0.118, -0.195], [0.06, -0.2], [0.03, -0.095]], 0.04, m.gunDark, {
      ribs: [
        { x: 0.06, y: -0.085, w: 0.006, h: 0.028, rot: 0.3, ribMat: m.gun },
        { x: 0.08, y: -0.135, w: 0.006, h: 0.028, rot: 0.28, ribMat: m.gun },
      ],
      base: { x: 0.088, y: -0.196, w: 0.06, h: 0.013, rot: 0.24, mat: m.gold },
    });
    g.add(mag);
    // 握把 / 护圈
    pistolGrip(g, -0.07, -0.038, 0.11, -0.28, 0.04, m, 5);
    guardLoop(g, -0.052, -0.094, 0.03, -0.042, 0.028, m.gun, 0.0065);
    trigger(g, -0.008, -0.064, m.steel, 0.28);
    g.add(extrude([[-0.03, -0.042], [0.03, -0.044], [0.036, -0.062], [0.0, -0.064], [-0.04, -0.062]], 0.046, m.gun, null, 0.002));
    return { sightY: 0.096, grip: { x: -0.075, y: -0.095 }, fore: { x: 0.26, y: -0.034 }, muzzle: [0.615, 0.002, 0], adsZ: -0.12, scoped: true };
  },

  marshal(g, m) {
    // 飞将：栓动狙击枪 —— 细长枪管 + 小倍镜 + 一体式聚合物枪托 + 拉机柄 + 橙准星
    // 枪身 / 枪托（带拇指孔）
    g.add(extrude([[-0.14, 0.036], [-0.44, 0.024], [-0.445, -0.092], [-0.37, -0.098], [-0.25, -0.07], [-0.16, -0.05], [-0.18, -0.095], [-0.1, -0.078], [-0.06, -0.04], [0.09, -0.034], [0.13, -0.012], [0.08, 0.036]], 0.046, m.gunDark, [
      [[-0.155, -0.055], [-0.06, -0.04], [-0.065, -0.082], [-0.14, -0.086]],
    ], 0.003));
    buttPad(g, -0.454, -0.096, 0.028, 0.052, m.rubber);
    cheekRest(g, -0.37, -0.2, 0.026, m.gun, 0.016);
    plate(g, rrect(-0.35, -0.05, -0.19, -0.01, 0.008), 0.024, 0.0025, m.polymerLight, 0.0008);
    // 前护木（包住枪管，带手指槽）
    g.add(extrude([[0.04, 0.028], [0.30, 0.032], [0.30, -0.006], [0.22, -0.024], [0.1, -0.03], [0.03, -0.018]], 0.044, m.gunDark, null, 0.0028));
    for (let i = 0; i < 4; i++) seam(g, 0.1 + i * 0.032, 0.012, 0.026, 0.0225, true, m.polymerLight, 0.004, 0.002);
    // 枪管 + 枪口冠 + 准星
    g.add(cylX(0.0105, 0.56, 0.36, 0.024, 0, m.gunDark, 0.0105, 16));
    g.add(cylX(0.0135, 0.024, 0.64, 0.024, 0, m.gun, 0.0135, 16));
    g.add(cylX(0.008, 0.004, 0.653, 0.024, 0, m.darkSlot, 0.008, 12));
    g.add(box(0.02, 0.01, 0.016, 0.615, 0.04, 0, m.gun));
    g.add(box(0.009, 0.014, 0.009, 0.615, 0.05, 0, m.accent));
    sightRear(g, 0.11, 0.04, m.gun, { sightY: 0.058, w: 0.024 });
    // 枪机 + 拉机柄
    g.add(extrude(rrect(0.0, 0.024, 0.115, 0.05, 0.008), 0.04, m.gunLight, null, 0.0025));
    g.add(cylZ(0.0075, 0.075, 0.055, 0.04, 0.04, m.steel, 0.0075, 12));
    g.add(cylZ(0.012, 0.014, 0.055, 0.04, 0.078, m.steel, 0.012, 12));
    // 小弹匣 + 护圈
    g.add(extrude([[0.065, -0.03], [0.115, -0.03], [0.118, -0.075], [0.07, -0.078]], 0.038, m.gunDark, null, 0.002));
    g.add(box(0.054, 0.008, 0.042, 0.093, -0.076, 0, m.gun));
    g.add(box(0.07, 0.007, 0.022, -0.045, -0.108, 0, m.gun));
    g.add(box(0.007, 0.04, 0.022, -0.012, -0.09, 0, m.gun));
    trigger(g, -0.042, -0.086, m.steel, 0.3);
    g.add(extrude([[-0.018, -0.05], [0.005, -0.05], [0.018, -0.09], [-0.006, -0.09]], 0.022, m.steel, null, 0.0015)); // 枪机尾
    // 小倍镜
    scope(g, 0.035, 0.102, 0.18, 0.016, m, { bell: 1.22, eye: 1.12, turret: true });
    return { sightY: 0.102, grip: { x: -0.08, y: -0.07 }, fore: { x: 0.18, y: -0.012 }, muzzle: [0.66, 0.024, 0], adsZ: -0.12, scoped: true };
  },

  outlaw(g, m) {
    // 莽侠：双管狙击枪 —— 上下双管 + 短镜 + 一体枪托 + 枪管中肋 + 双扳机
    // 上下双管 + 中肋
    g.add(cylX(0.0135, 0.56, 0.30, 0.032, 0, m.gun, 0.0135, 18));
    g.add(cylX(0.0135, 0.56, 0.30, -0.004, 0, m.gun, 0.0135, 18));
    g.add(extrude([[0.10, 0.022], [0.59, 0.022], [0.59, 0.032], [0.10, 0.032]], 0.022, m.gunDark, null, 0.0015));
    // 双孔枪口块
    g.add(extrude(rrect(0.575, -0.026, 0.64, 0.052, 0.008), 0.052, m.gunDark, null, 0.0025));
    g.add(cylX(0.011, 0.008, 0.642, 0.032, 0, m.darkSlot, 0.011, 14));
    g.add(cylX(0.011, 0.008, 0.642, -0.004, 0, m.darkSlot, 0.011, 14));
    g.add(box(0.022, 0.012, 0.018, 0.57, 0.058, 0, m.gun));
    g.add(box(0.009, 0.014, 0.009, 0.57, 0.068, 0, m.accent));
    // 护木（中间聚合物，带防滑槽）
    g.add(extrude([[0.10, 0.014], [0.30, 0.014], [0.30, -0.028], [0.24, -0.04], [0.12, -0.04], [0.08, -0.028]], 0.048, m.polymer, null, 0.003));
    for (let i = 0; i < 4; i++) seam(g, 0.12 + i * 0.04, -0.012, 0.032, 0.0245, true, m.polymerLight, 0.004, 0.002);
    // 机匣（中折式）
    g.add(extrude([[-0.13, -0.05], [-0.13, 0.048], [0.03, 0.05], [0.12, 0.044], [0.12, 0.0], [0.05, -0.026], [-0.03, -0.05]], 0.054, m.gun, null, 0.003));
    plate(g, rrect(-0.1, -0.03, 0.04, 0.032, 0.008), 0.027, 0.003, m.gunLight, 0.0008);
    seam(g, -0.02, 0.006, 0.13, 0.0285, false, m.gunDark, 0.002, 0.002);
    boltHead(g, 0.055, 0.004, 0.029, m.steel, 0.0055);
    pin(g, 0.085, -0.014, 0.029, m.gunDark, 0.004);
    // 顶部开锁拨杆
    g.add(extrude([[-0.02, 0.05], [0.04, 0.05], [0.045, 0.06], [0.01, 0.058]], 0.026, m.gunLight, null, 0.0015));
    // 枪托
    g.add(extrude([[-0.13, 0.044], [-0.44, 0.03], [-0.445, -0.092], [-0.37, -0.098], [-0.22, -0.062], [-0.13, -0.038]], 0.05, m.gunDark, null, 0.003));
    plate(g, rrect(-0.38, -0.06, -0.21, -0.01, 0.01), 0.025, 0.0025, m.gun, 0.0008);
    buttPad(g, -0.454, -0.094, 0.034, 0.054, m.rubber);
    cheekRest(g, -0.39, -0.22, 0.03, m.gun, 0.014);
    // 短瞄准镜
    scope(g, 0.07, 0.102, 0.15, 0.019, m, { bell: 1.26, eye: 1.12, turret: true });
    // 双扳机护圈
    guardLoop(g, -0.06, -0.104, 0.015, -0.05, 0.028, m.gun, 0.007);
    trigger(g, -0.035, -0.08, m.steel, 0.3);
    trigger(g, -0.013, -0.08, m.steel, 0.3);
    return { sightY: 0.102, grip: { x: -0.085, y: -0.07 }, fore: { x: 0.2, y: -0.03 }, muzzle: [0.65, 0.014, 0], adsZ: -0.12, scoped: true };
  },

  operator(g, m) {
    // 冥驹：重型狙击枪 —— 超长枪管 + 大型三室制退器 + 大倍镜 + 镂空枪托 + 折叠脚架
    // 枪管
    g.add(cylX(0.015, 0.58, 0.41, 0.012, 0, m.gunDark, 0.015, 18));
    muzzleBrake(g, 0.675, 0.012, 0.13, 0.03, m.gun, m, 3, true);
    g.add(cylX(0.022, 0.025, 0.605, 0.012, 0, m.gun, 0.022, 16));
    // 机匣与底盘
    g.add(extrude([[-0.2, -0.05], [-0.2, 0.042], [0.1, 0.046], [0.16, 0.036], [0.16, 0.0], [0.08, -0.025], [0.04, -0.06], [-0.06, -0.062], [-0.1, -0.035]], 0.056, m.gun, null, 0.003));
    plate(g, rrect(-0.18, -0.03, 0.13, 0.03, 0.006), 0.028, 0.003, m.gunLight, 0.0008);
    seam(g, -0.02, 0.0, 0.28, 0.03, false, m.gunDark, 0.002, 0.002);
    boltHead(g, -0.14, -0.016, 0.03, m.steel, 0.0055);
    pin(g, 0.08, -0.01, 0.03, m.gunDark, 0.0045);
    plate(g, rrect(0.0, 0.008, 0.07, 0.032, 0.004), 0.03, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.035, 0.012, 0.014, 0.035, 0.02, 0.056, m.gunEdge));
    // 折叠脚架（护木下方）
    bipodFolded(g, 0.26, -0.042, 0.2, m);
    // 前护木
    g.add(extrude([[0.14, -0.012], [0.14, 0.034], [0.38, 0.03], [0.4, 0.01], [0.39, -0.016], [0.3, -0.026]], 0.05, m.gunDark, null, 0.0025));
    sideVents(g, 0.026, [[0.17, 0.002, 0.24, 0.022, 0.005], [0.26, 0.002, 0.33, 0.022, 0.005]]);
    g.add(box(0.26, 0.012, 0.046, 0.04, 0.048, 0, m.gunLight));
    g.add(rail(-0.1, 0.1, 0.054));
    // 大倍镜（大物镜 + 大目镜 + 高低/风偏旋钮 + 镜环）
    scope(g, 0.0, 0.122, 0.34, 0.027, m, { bell: 1.32, eye: 1.16, turret: true });
    g.add(cylY(0.019, 0.036, 0.0, 0.176, 0, m.gunLight, 0.019, 14));
    // 镂空枪托 + 贴腮板 + 托底
    g.add(extrude([[-0.2, 0.044], [-0.49, 0.032], [-0.495, -0.096], [-0.42, -0.102], [-0.3, -0.072], [-0.2, -0.04]], 0.052, m.gunDark, [
      [[-0.455, -0.06], [-0.455, 0.006], [-0.27, 0.0], [-0.33, -0.052]],
      [[-0.33, -0.064], [-0.245, -0.05], [-0.25, -0.078], [-0.31, -0.088]],
    ], 0.003));
    buttPad(g, -0.505, -0.098, 0.036, 0.058, m.rubber);
    cheekRest(g, -0.44, -0.26, 0.034, m.gun, 0.014);
    // 弹匣 / 握把 / 护圈
    const mag = makeMag([[0.02, -0.058], [0.095, -0.058], [0.1, -0.17], [0.04, -0.176]], 0.044, m.gunDark, {
      ribs: [
        { x: 0.06, y: -0.09, w: 0.06, h: 0.006, ribMat: m.gun },
        { x: 0.06, y: -0.13, w: 0.06, h: 0.006, ribMat: m.gun },
      ],
      base: { x: 0.068, y: -0.176, w: 0.07, h: 0.012, mat: m.gun },
    });
    g.add(mag);
    pistolGrip(g, -0.085, -0.062, 0.1, -0.24, 0.044, m, 5);
    guardLoop(g, -0.068, -0.122, 0.02, -0.064, 0.028, m.gun, 0.007);
    trigger(g, -0.022, -0.09, m.steel, 0.3);
    // 拉机柄
    g.add(cylZ(0.008, 0.06, 0.09, 0.02, 0.045, m.steel, 0.008, 10));
    return { sightY: 0.122, grip: { x: -0.09, y: -0.105 }, fore: { x: 0.24, y: -0.03 }, muzzle: [0.745, 0.012, 0], adsZ: -0.10, scoped: true };
  },

  ares(g, m) {
    // 战神：轻机枪 —— 长护木大散热孔 + 倾斜前握把 + 弹鼓 + 折叠脚架 + 三角镂空枪托
    // 长枪管 + 多孔制退器
    g.add(cylX(0.012, 0.44, 0.37, 0.012, 0, m.gunDark, 0.012, 16));
    muzzleBrake(g, 0.585, 0.012, 0.08, 0.017, m.gun, m, 3, false);
    // 长护木（大圆角散热孔 + 顶部导轨）
    g.add(extrude([[0.06, -0.03], [0.06, 0.046], [0.36, 0.04], [0.385, 0.018], [0.38, -0.02], [0.32, -0.034]], 0.054, m.gun, null, 0.003));
    sideVents(g, 0.028, [
      [0.085, 0.004, 0.155, 0.032, 0.012], [0.17, 0.004, 0.24, 0.032, 0.012],
      [0.255, 0.004, 0.325, 0.03, 0.012],
    ]);
    seam(g, 0.2, -0.018, 0.28, 0.0285, false, m.gunDark, 0.002, 0.002);
    g.add(box(0.26, 0.012, 0.046, 0.01, 0.05, 0, m.gunLight));
    g.add(rail(-0.155, 0.34, 0.056));
    // 倾斜前握把
    g.add(extrude([[0.175, -0.034], [0.215, -0.034], [0.225, -0.105], [0.195, -0.112], [0.165, -0.07]], 0.038, m.polymer, null, 0.003));
    for (let i = 0; i < 3; i++) seam(g, 0.192, -0.062 - i * 0.015, 0.03, 0.02, false, m.polymerLight, 0.003, 0.002);
    // 折叠两脚架
    bipodFolded(g, 0.395, -0.018, 0.19, m);
    // 弹鼓（圆盘形 + 外缘加强筋 + 底部卡扣）
    const mag = new THREE.Group(); mag.name = 'mag';
    mag.add(cylZ(0.07, 0.062, 0.03, -0.095, 0, m.gunDark, 0.07, 24));
    mag.add(cylZ(0.074, 0.01, 0.03, -0.095, 0.034, m.gun, 0.074, 24));
    mag.add(cylZ(0.074, 0.01, 0.03, -0.095, -0.034, m.gun, 0.074, 24));
    mag.add(cylZ(0.034, 0.068, 0.03, -0.095, 0, m.gun, 0.034, 18));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mag.add(cylZ(0.006, 0.066, 0.03 + Math.cos(a) * 0.052, -0.095 + Math.sin(a) * 0.052, 0, m.gunLight, 0.006, 10));
    }
    g.add(mag);
    g.add(box(0.08, 0.05, 0.062, 0.03, -0.03, 0, m.gun));
    // 机匣
    g.add(extrude([[-0.14, -0.042], [-0.14, 0.05], [0.08, 0.054], [0.11, 0.04], [0.11, -0.02], [0.04, -0.04], [-0.03, -0.046]], 0.056, m.gun, null, 0.003));
    plate(g, rrect(-0.12, -0.03, 0.09, 0.034, 0.006), 0.028, 0.003, m.gunLight, 0.0008);
    seam(g, 0.0, 0.006, 0.2, 0.03, false, m.gunDark, 0.002, 0.002);
    pin(g, -0.11, -0.018, 0.03, m.gunDark, 0.0045);
    boltHead(g, 0.07, -0.02, 0.03, m.steel, 0.0055);
    plate(g, rrect(0.005, 0.008, 0.07, 0.032, 0.004), 0.03, 0.003, m.darkSlot, 0.0006);
    g.add(box(0.03, 0.01, 0.012, 0.045, 0.02, 0.058, m.gunEdge));
    // 镂空枪托 + 托底
    g.add(extrude([[-0.14, 0.046], [-0.445, 0.034], [-0.45, -0.088], [-0.38, -0.096], [-0.24, -0.064], [-0.14, -0.036]], 0.052, m.gunDark, [
      [[-0.405, -0.056], [-0.405, 0.006], [-0.22, -0.02], [-0.3, -0.062]],
    ], 0.003));
    buttPad(g, -0.458, -0.094, 0.038, 0.056, m.rubber);
    cheekRest(g, -0.4, -0.25, 0.032, m.gunLight, 0.012);
    plate(g, rrect(-0.36, -0.048, -0.21, -0.012, 0.01), 0.027, 0.0025, m.gun, 0.0008);
    // 握把 / 护圈 / 瞄具
    pistolGrip(g, -0.075, -0.04, 0.11, -0.26, 0.04, m, 5);
    guardLoop(g, -0.058, -0.096, 0.025, -0.042, 0.028, m.gun, 0.0065);
    trigger(g, -0.012, -0.064, m.steel, 0.28);
    vSightRear(g, -0.11, 0.062, m.gun, m, { sightY: 0.12, w: 0.062 });
    vSightFront(g, 0.345, 0.058, m.gun, m, { sightY: 0.12, w: 0.042 });
    return { sightY: 0.12, grip: { x: -0.08, y: -0.095 }, fore: { x: 0.19, y: -0.07 }, muzzle: [0.63, 0.012, 0], adsZ: -0.30 };
  },

  odin(g, m) {
    // 奥丁：重型机枪 —— 巨型多孔制退器 + 厚重护木 + 外露黄铜弹链 + 大弹箱 + 环形提手托
    // 巨型枪口制退器 + 粗枪管
    g.add(extrude(rrect(0.545, -0.048, 0.69, 0.056, 0.01), 0.062, m.gun, null, 0.003));
    for (let i = 0; i < 4; i++) {
      const xx = 0.565 + i * 0.03;
      plate(g, rrect(xx, -0.026, xx + 0.016, 0.034, 0.005), 0.031, 0.004, m.darkSlot, 0.0008);
      g.add(box(0.016, 0.006, 0.05, xx + 0.008, 0.051, 0, m.darkSlot));
    }
    g.add(cylX(0.017, 0.42, 0.34, 0.008, 0, m.gunDark, 0.017, 18));
    g.add(cylX(0.023, 0.028, 0.53, 0.008, 0, m.gun, 0.023, 18));
    // 厚重护木
    g.add(extrude([[0.04, -0.05], [0.04, 0.056], [0.42, 0.05], [0.45, 0.02], [0.44, -0.028], [0.24, -0.046]], 0.064, m.gun, null, 0.003));
    sideVents(g, 0.033, [[0.085, 0.012, 0.165, 0.04, 0.008], [0.185, 0.012, 0.265, 0.04, 0.008], [0.285, 0.012, 0.36, 0.038, 0.008]]);
    seam(g, 0.24, -0.022, 0.34, 0.0335, false, m.gunDark, 0.002, 0.002);
    g.add(box(0.2, 0.014, 0.068, 0.33, 0.052, 0, m.gunLight));
    g.add(rail(-0.17, 0.37, 0.06));
    // 前握把
    g.add(extrude(rrect(0.21, -0.108, 0.25, -0.044, 0.01), 0.04, m.polymer, null, 0.0025));
    for (let i = 0; i < 3; i++) seam(g, 0.23, -0.06 - i * 0.014, 0.03, 0.021, false, m.polymerLight, 0.003, 0.002);
    // 机匣 + 侧面外露黄铜弹链（4 发，双侧）
    g.add(extrude([[-0.17, -0.046], [-0.17, 0.06], [0.02, 0.064], [0.11, 0.058], [0.14, 0.03], [0.09, -0.045], [-0.02, -0.056]], 0.072, m.gun, null, 0.003));
    plate(g, rrect(-0.15, -0.03, 0.09, 0.036, 0.006), 0.036, 0.003, m.gunLight, 0.0008);
    seam(g, 0.0, 0.008, 0.25, 0.038, false, m.gunDark, 0.002, 0.002);
    for (let i = 0; i < 4; i++) {
      const yy = -0.016 + i * 0.026;
      for (const side of [1, -1]) {
        const zz = side * 0.044;
        g.add(cylX(0.011, 0.085, 0.005, yy, zz, m.brass, 0.011, 12));
        g.add(cylX(0.0122, 0.02, -0.032, yy, zz, m.brass, 0.0122, 12));
        g.add(cylX(0.0118, 0.012, 0.04, yy, zz, m.gold, 0.0118, 12));
      }
    }
    g.add(box(0.14, 0.026, 0.08, 0.0, 0.048, 0, m.gunLight));
    boltHead(g, -0.145, -0.015, 0.037, m.steel, 0.006);
    pin(g, 0.075, 0.02, 0.037, m.gunDark, 0.005);
    // 大弹箱 / 弹鼓盒（带侧板与锁扣）
    const mag = new THREE.Group(); mag.name = 'mag';
    mag.add(extrude(rrect(-0.045, -0.215, 0.105, -0.058, 0.02), 0.088, m.gunDark, null, 0.003));
    plate(mag, rrect(-0.025, -0.195, 0.085, -0.078, 0.01), 0.044, 0.003, m.gunLight, 0.0008);
    plate(mag, rrect(-0.01, -0.175, 0.07, -0.098, 0.008), 0.0455, 0.003, m.gun, 0.0008);
    mag.add(box(0.1, 0.014, 0.092, 0.03, -0.06, 0, m.gunLight));
    mag.add(box(0.06, 0.012, 0.09, 0.03, -0.214, 0, m.gun));
    boltHead(mag, 0.03, -0.205, 0.044, m.gunEdge, 0.005);
    g.add(mag);
    // 后部环形提手与枪托
    g.add(extrude([[-0.17, 0.02], [-0.35, 0.0], [-0.49, 0.036], [-0.49, -0.092], [-0.44, -0.098], [-0.4, -0.048], [-0.27, -0.03], [-0.17, -0.044]], 0.056, m.gunDark, [
      [[-0.465, -0.06], [-0.465, 0.012], [-0.36, 0.002], [-0.3, -0.01], [-0.38, -0.042]],
      [[-0.44, 0.03], [-0.36, 0.02], [-0.22, 0.03], [-0.22, 0.04], [-0.42, 0.048]],
    ], 0.003));
    buttPad(g, -0.498, -0.096, 0.038, 0.06, m.rubber);
    // 握把 / 护圈 / 瞄具
    pistolGrip(g, -0.09, -0.046, 0.115, -0.26, 0.042, m, 5);
    guardLoop(g, -0.072, -0.104, 0.02, -0.048, 0.028, m.gun, 0.0065);
    trigger(g, -0.022, -0.07, m.steel, 0.28);
    vSightRear(g, -0.125, 0.062, m.gun, m, { sightY: 0.126, w: 0.066 });
    vSightFront(g, 0.405, 0.06, m.gun, m, { sightY: 0.126, w: 0.044 });
    return { sightY: 0.126, grip: { x: -0.095, y: -0.1 }, fore: { x: 0.23, y: -0.08 }, muzzle: [0.695, 0.008, 0], adsZ: -0.30 };
  },

  knife(g, m) {
    // 近战刀：战术直刀 —— 宽刃 + 5 齿背锯齿 + 血槽 + 护手 + 指槽防滑柄 + 两颗银螺丝 + 尾环
    const blade = [[0.02, 0.026], [0.13, 0.034], [0.2, 0.004], [0.165, -0.03], [0.07, -0.032], [0.04, -0.026], [0.02, -0.018]];
    g.add(extrude(blade, 0.012, m.gunDark, null, 0.0022));
    // 刃面高光（斜磨线）
    g.add(extrude([[0.06, 0.022], [0.165, 0.004], [0.198, 0.004], [0.16, -0.026], [0.07, -0.028]], 0.014, m.gun, null, 0.0008));
    g.add(extrude([[0.055, 0.018], [0.148, 0.006], [0.145, -0.002], [0.06, 0.008]], 0.015, m.gunDark, null, 0.0006)); // 血槽
    for (let i = 0; i < 5; i++) { // 背部锯齿
      const t = box(0.016, 0.01, 0.01, 0.04 + i * 0.024, 0.037, 0, m.gun);
      t.rotation.z = 0.5; g.add(t);
    }
    // 护手
    g.add(extrude([[0.0, 0.04], [0.03, 0.04], [0.035, -0.022], [0.005, -0.028], [-0.005, 0.0]], 0.026, m.steel, null, 0.002));
    // 握把（指槽）
    g.add(extrude([[-0.145, 0.03], [-0.01, 0.036], [-0.01, -0.022], [-0.045, -0.032], [-0.06, -0.018], [-0.085, -0.036], [-0.102, -0.018], [-0.125, -0.036], [-0.145, -0.02]], 0.03, m.polymer, null, 0.0025));
    plate(g, rrect(-0.135, -0.012, -0.02, 0.02, 0.006), 0.015, 0.002, m.polymerLight, 0.0008);
    for (let i = 0; i < 5; i++) seam(g, -0.115 + i * 0.022, 0.006, 0.034, 0.017, true, m.polymerLight, 0.004, 0.002);
    screw(g, -0.03, 0.008, 0.018, m.steel, 0.007);
    screw(g, -0.118, 0.008, 0.018, m.steel, 0.007);
    screw(g, -0.03, 0.008, -0.018, m.steel, 0.007);
    screw(g, -0.118, 0.008, -0.018, m.steel, 0.007);
    g.add(extrude(rrect(-0.168, 0.004, -0.142, 0.032, 0.006), 0.022, m.gunDark, null, 0.0018)); // 尾环座
    g.add(cylZ(0.007, 0.028, -0.16, 0.02, 0, m.steel, 0.007, 12));
    return { sightY: 0.03, grip: { x: -0.08, y: -0.02 }, fore: null, muzzle: [0.2, 0, 0], adsZ: -0.22, melee: true };
  },
};

// ─────────── 第一人称手部（半指战术手套：手背/腕为深灰织物，裸露指节为暖肤色，随模型挂接；图鉴不显示） ───────────
/** S16.61：变半径平滑管（CatmullRom 曲线 + 逐环半径插值），用于自然弯曲的手指/拇指/前臂，替代球节胶囊串 */
function smoothLimb(points, radii, mat, { radial = 12, seg = 22, capEnd = true, capStart = true } = {}) {
  const pts = points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [], nor = [], uv = [], idx = [];
  const n = pts.length;
  const radAt = (t) => {
    if (radii.length === 1) return radii[0];
    const f = Math.min(1, Math.max(0, t)) * (n - 1), i0 = Math.floor(f), i1 = Math.min(n - 1, i0 + 1), k = f - i0;
    const kk = k * k * (3 - 2 * k);
    return radii[i0] * (1 - kk) + radii[i1] * kk;
  };
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, P = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = radAt(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
      const nx = N.x * c + B.x * s2, ny = N.y * c + B.y * s2, nz = N.z * c + B.z * s2;
      pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r);
      nor.push(nx, ny, nz);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const addCap = (ring, t, flip) => {
    const P = curve.getPointAt(t), T = curve.getTangentAt(t).multiplyScalar(flip ? -1 : 1), r = radAt(t);
    const ci = pos.length / 3;
    pos.push(P.x + T.x * r * 0.35, P.y + T.y * r * 0.35, P.z + T.z * r * 0.35);
    nor.push(T.x, T.y, T.z); uv.push(0.5, 0.5);
    const base = ring * (radial + 1);
    for (let j = 0; j < radial; j++) {
      if (flip) idx.push(ci, base + j + 1, base + j); else idx.push(ci, base + j, base + j + 1);
    }
  };
  if (capStart) addCap(0, 0, true);
  if (capEnd) addCap(seg, 1, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** S16.61：写实第一人称手部（连续手掌 + 鱼际 + 变半径弯曲手指/拇指 + 半指手套 + 袖口 + 前臂衣料） */
function buildHands(meta, m) {
  const g = new THREE.Group(); g.name = 'hands';
  const glove = m.glove, pad = m.glovePad, skin = m.skin, skinShade = m.skinShade || m.skin;
  const sleeve = m.sleeve || m.glove, cuff = m.sleeveCuff || m.glovePad;
  // 朝向镜头的 z 方向：长枪在模型局部 -Z；手枪由 WeaponViewModel 对 hands 做 scale.z=-1 镜像后局部 +Z 朝镜头
  const vs = meta.pistol ? 1 : -1;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const addEllipsoid = (parent, mat, pos, scale, rot = [0, 0, 0], seg = 22) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(12, Math.round(seg * 0.72))), mat);
    mesh.position.set(pos[0], pos[1], pos[2]); mesh.scale.set(scale[0], scale[1], scale[2]); mesh.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(mesh); return mesh;
  };
  // 手指：整根皮肤平滑管 + 前半段半指手套包覆 + 指尖球 + 指甲片
  const addFinger = (parent, pts, radii, { gloveFrac = 0.32, nail = null, tipMat = skin } = {}) => {
    parent.add(smoothLimb(pts, radii, skin, { radial: 12, seg: 20 }));
    const P0 = V3(...pts[0]), P1 = V3(...pts[pts.length - 1]);
    const tip = addEllipsoid(parent, tipMat, [P1.x, P1.y, P1.z], [radii[radii.length - 1] * 0.98, radii[radii.length - 1] * 0.98, radii[radii.length - 1] * 0.98], [0, 0, 0], 14);
    if (gloveFrac > 0.01) {
      const curve = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'centripetal');
      const up = [];
      for (let i = 0; i <= 3; i++) { const p = curve.getPointAt((i / 3) * gloveFrac); up.push([p.x, p.y, p.z]); }
      const radLerp = (t) => {
        const f = Math.min(1, Math.max(0, t)) * (radii.length - 1), i0 = Math.floor(f), i1 = Math.min(radii.length - 1, i0 + 1), k = f - i0;
        return radii[i0] * (1 - k) + radii[i1] * k;
      };
      const rr = [0, 1 / 3, 2 / 3, 1].map(k => radLerp(k * gloveFrac) + 0.0015);
      parent.add(smoothLimb(up, rr, glove, { radial: 14, seg: 8, capEnd: true }));
      // 手套指口卷边（完整闭合的厚卷边，盖住手套管口，不再露出锯齿状皮肤边）
      const pe = curve.getPointAt(gloveFrac), te = curve.getTangentAt(gloveFrac);
      const bendR = radLerp(gloveFrac);
      const fullGlove = gloveFrac > 0.985;
      // 手套指口：只留一圈与手套同色、很细的收边（不再用浅灰粗环，避免裸指上出现「手镯」）
      const band = new THREE.Mesh(new THREE.TorusGeometry(bendR + 0.0014, 0.0011, 6, 20), glove);
      band.position.copy(pe);
      band.quaternion.setFromUnitVectors(V3(0, 0, 1), te);
      if (fullGlove) band.visible = false;
      parent.add(band);
    }
    if (nail) {
      const t = nail.t || 'end';
      const base = t === 'mid' ? V3(...pts[pts.length - 2]) : P1;
      const r = t === 'mid' ? radii[radii.length - 2] : radii[radii.length - 1];
      addEllipsoid(parent, m.nail || skin, [base.x + (nail.dx || 0), base.y + (nail.dy || 0), base.z + vs * (r * 1.10)], [r * 0.72, r * 1.12, r * 0.30], [0, 0, nail.rot || 0.25], 18);
      // 拇指关节骨节隆起（裸指段中段轻微加宽，避免整根手指像等径软管）
      if (gloveFrac < 0.55) {
        const tc2 = Math.min(0.80, Math.max(0.30, gloveFrac + (1 - gloveFrac) * 0.58));
        const curve2 = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'centripetal');
        const pc2 = curve2.getPointAt(tc2);
        const rr2 = radii[0] * 0.55 + radii[radii.length - 1] * 0.45;
        addEllipsoid(parent, skin, [pc2.x, pc2.y, pc2.z + vs * rr2 * 0.06], [rr2 * 1.10, rr2 * 1.15, rr2 * 1.02], [0, 0, 0.2], 20);
      }
    }
    return tip;
  };
  // 手套掌背 / 护垫 / 腕部袖口 / 前臂衣料
  const addGlovePalm = (parent, pos, scale, rot) => {
    addEllipsoid(parent, glove, pos, scale, rot, 28);
    // 手背整片护垫（贴合手背的大块碳纤/橡胶护片，不再做成凸出的两个球）
    addEllipsoid(parent, pad, [pos[0] + 0.004, pos[1] - 0.012, pos[2] + vs * scale[2] * 0.80], [scale[0] * 0.62, scale[1] * 0.54, scale[2] * 0.18], rot, 22);
  };
  const addSleeve = (parent, wrist, dir, scale = 1, lenScale = 1) => {
    // wrist 为腕点，dir 为前臂延伸方向（单位向量），所有点沿 -dir 远离手部
    const D = V3(...dir).normalize();
    const at = (a, b, c) => [wrist[0] + D.x * a + b, wrist[1] + D.y * a + c, wrist[2] + D.z * a + (vs * 0.0)];
    // 先画腕部过渡（手套→皮肤小段→袖口）
    addEllipsoid(parent, skinShade, [wrist[0], wrist[1], wrist[2]], [0.0265 * scale, 0.0270 * scale, 0.0260 * scale], [0, 0, 0], 18);
    // 袖口（沿前臂方向的加厚织物段：与手臂同轴，绝不出现悬空圆环）
    const c0 = [wrist[0] + D.x * 0.012, wrist[1] + D.y * 0.012, wrist[2]];
    const c1 = [wrist[0] + D.x * 0.038, wrist[1] + D.y * 0.038, wrist[2]];
    const c2 = [wrist[0] + D.x * 0.066, wrist[1] + D.y * 0.066, wrist[2]];
    parent.add(smoothLimb([c0, c1, c2], [0.0312 * scale, 0.0324 * scale, 0.0302 * scale], cuff, { radial: 20, seg: 7, capEnd: true, capStart: false }));
    // 前臂袖管：3 段渐粗 + 布料微收腰褶皱（同一根连续管）
    const L = lenScale;
    const s0 = [wrist[0] + D.x * 0.058 * L, wrist[1] + D.y * 0.058 * L, wrist[2]];
    const s1 = [wrist[0] + D.x * 0.10 * L, wrist[1] + D.y * 0.10 * L, wrist[2] + vs * 0.004];
    const s2 = [wrist[0] + D.x * 0.155 * L, wrist[1] + D.y * 0.155 * L, wrist[2] + vs * 0.010];
    const s3 = [wrist[0] + D.x * 0.24 * L, wrist[1] + D.y * 0.24 * L, wrist[2] + vs * 0.018];
    const s4 = [wrist[0] + D.x * 0.40 * L, wrist[1] + D.y * 0.40 * L, wrist[2] + vs * 0.026];
    parent.add(smoothLimb([s0, s1, s2, s3, s4], [0.0318 * scale, 0.0365 * scale, 0.0350 * scale, 0.0395 * scale, 0.0420 * scale], sleeve, { radial: 20, seg: 22, capEnd: true, capStart: false }));
  };

  // ── 右手：握住握把 ──
  if (meta.grip) {
    const gx = meta.grip.x, gy = meta.grip.y;
    const h = new THREE.Group(); h.position.set(gx, gy, 0);
    if (meta.pistol) {
      // 手枪（参考 docs/refs/weapons2/classic_default_hip.jpg）：右手掌背/手套在握把右下，粗壮裸拇指竖在握把右侧，食指沿机匣前伸
      addGlovePalm(h, [-0.060, -0.018, vs * 0.024], [0.035, 0.048, 0.022], [0, 0, -0.10]);
      addEllipsoid(h, glove, [-0.036, -0.060, vs * 0.018], [0.027, 0.030, 0.022], [0, 0, -0.25], 20);
      // 裸拇指：从掌背向上弯，沿握把/套筒右侧竖起（官方经典姿势；比上一版收细 20%，掌根半段被手套包住）
      const thumbPts = [
        [-0.058, -0.014, vs * 0.031],
        [-0.068, 0.018, vs * 0.038],
        [-0.062, 0.052, vs * 0.042],
        [-0.044, 0.082, vs * 0.040],
        [-0.022, 0.092, vs * 0.034],
      ];
      addFinger(h, thumbPts, [0.0138, 0.0128, 0.0114, 0.0098, 0.0080], { gloveFrac: 0.42, nail: { t: 'end', rot: 0.35, dx: 0.0, dy: 0.002 } });
      // 食指沿机匣/扳机护圈上缘前伸（金手指）
      const idxPts = [
        [-0.034, 0.056, vs * 0.034],
        [-0.006, 0.074, vs * 0.036],
        [0.028, 0.078, vs * 0.032],
        [0.056, 0.072, vs * 0.026],
        [0.072, 0.062, vs * 0.020],
      ];
      addFinger(h, idxPts, [0.0110, 0.0100, 0.0090, 0.0082, 0.0072], { gloveFrac: 0.22, nail: { t: 'mid', rot: 0.08 } });
      // 中指/无名指沿握把前缘下包（被左手遮住大半，露出握把侧面的指节）
      for (const [oy, rr] of [[0.012, 0.0098], [-0.006, 0.0092]]) {
        const pts = [
          [-0.046, oy - 0.014, vs * 0.034],
          [-0.018, oy - 0.016, vs * 0.040],
          [0.010, oy - 0.014, vs * 0.034],
          [0.026, oy - 0.018, vs * 0.014],
        ];
        addFinger(h, pts, [rr, rr * 0.98, rr * 0.92, rr * 0.82], { gloveFrac: 0.25 });
      }
      // 腕部与深色半指手套袖口（画面右下）
      // 右前臂深色袖管（从掌根后方直接向下伸出画面，无独立袖口环，避免环状物横切拇指）
      h.add(smoothLimb([
        [-0.072, -0.050, vs * 0.018],
        [-0.086, -0.104, vs * 0.026],
        [-0.099, -0.190, vs * 0.038],
        [-0.112, -0.300, vs * 0.050],
      ], [0.030, 0.0345, 0.0385, 0.0430], sleeve, { radial: 20, seg: 18, capStart: false, capEnd: true }));
      // 左支撑手：从扳机护圈下方包住握把前缘（官方截图里枪身左下侧露出的深色手套手指 + 裸指尖）
      const lh = new THREE.Group(); lh.position.set(0.030, 0.028, 0.004);
      addEllipsoid(lh, glove, [0.028, -0.066, vs * 0.000], [0.034, 0.026, 0.029], [0, 0, -0.16], 22);
      addEllipsoid(lh, pad, [0.034, -0.078, vs * 0.022], [0.028, 0.013, 0.011], [0, 0, -0.1], 16);
      for (let i = 0; i < 3; i++) {
        const ox = 0.012 + i * 0.0125, fan = (i - 1) * 0.0035;
        const pts = [
          [ox + 0.012, -0.086, vs * 0.008],
          [ox + 0.014, -0.054, vs * 0.027],
          [ox + 0.010 + fan, -0.025, vs * 0.035],
          [ox - 0.001 + fan, 0.001, vs * 0.028],
          [ox - 0.009 + fan, 0.017, vs * 0.016],
        ];
        addFinger(lh, pts, [0.0088 - i * 0.0004, 0.0087 - i * 0.0004, 0.0081 - i * 0.0004, 0.0075 - i * 0.0004, 0.0066 - i * 0.0004], { gloveFrac: 0.78, nail: { t: 'mid', rot: 0.15 } });
      }
      addSleeve(lh, [0.038, -0.070, vs * 0.004], [-0.58, -0.81, vs * 0.12], 0.78, 0.54);
      h.add(lh);
    } else {
      // 长枪右手：半指手套包住握把，拇指压住可见侧，食指沿机匣前伸；仅右下角局部入画
      // 手掌主体后移到握把右后侧（官方狂徒第一人称几乎看不到右手掌，只露扳机上的食指与握把一侧的指节）
      addGlovePalm(h, [-0.070, -0.030, vs * 0.030], [0.030, 0.036, 0.022], [0, 0, 0.22]);
      const thumbPts = [
        [-0.038, 0.036, vs * 0.032],
        [-0.012, 0.052, vs * 0.043],
        [0.018, 0.042, vs * 0.047],
        [0.036, 0.020, vs * 0.041],
        [0.030, -0.002, vs * 0.032],
      ];
      addFinger(h, thumbPts, [0.0128, 0.0120, 0.0108, 0.0098, 0.0084], { gloveFrac: 0.66, nail: { t: 'end', rot: -0.35, dx: -0.001, dy: 0.001 } });
      const idxPts = [
        [-0.038, 0.054, vs * 0.034],
        [-0.006, 0.074, vs * 0.035],
        [0.032, 0.079, vs * 0.032],
        [0.064, 0.076, vs * 0.026],
        [0.082, 0.070, vs * 0.020],
      ];
      addFinger(h, idxPts, [0.0096, 0.0090, 0.0083, 0.0076, 0.0066], { gloveFrac: 0.58, nail: { t: 'mid', rot: 0.05 } });
      // 三根环握指贴在握把后侧、被握把与手掌遮住：改为握把侧面的三枚手套指节护垫（第一人称官方几乎看不到整根手指，避免露出手指管口）
      for (const [oy, rr2] of [[0.010, 0.0110], [-0.008, 0.0105], [-0.025, 0.0098]]) {
        addEllipsoid(h, glove, [-0.040, oy, vs * 0.033], [rr2 * 1.15, rr2 * 1.05, rr2 * 0.95], [0.1, 0, 0.25], 20);
      }
      // 前臂布料从掌心后方直接向下伸出画面，避开短袖口露出的断口与皮肤球
      h.add(smoothLimb([
        [-0.072, -0.046, vs * 0.024],
        [-0.088, -0.092, vs * 0.030],
        [-0.112, -0.165, vs * 0.036],
        [-0.142, -0.270, vs * 0.044],
      ], [0.030, 0.034, 0.037, 0.040], sleeve, { radial: 20, seg: 18, capEnd: true, capStart: true }));
    }
    g.add(h);
  }

  // ── 左手托护木（非手枪 / 非近战）：按官方狂徒第一人称实机参考（vandal_hip_fire.jpg） ──
  // 官方画面里近镜头一侧只露出裸肤色的大拇指/虎口与竖直向上的前臂，四指绕到护木对侧被枪身遮住。
  // 用一根连续的变半径管把「前臂→腕→鱼际→拇指→指尖」一次成型，避免多段拼接触发球状关节。
  if (meta.fore && !meta.pistol && !meta.melee) {
    const fx = meta.fore.x, fy = meta.fore.y;
    const h = new THREE.Group(); h.position.set(fx, fy, 0);
    // 掌根垫在护木下方（裸手，藏在护木后侧）
    addEllipsoid(h, skinShade, [0.004, -0.052, vs * 0.002], [0.037, 0.027, 0.029], [0.1, 0, 0.05], 22);
    const leftArmPts = [
      [-0.047, -0.128, vs * 0.056],
      [-0.044, -0.104, vs * 0.048],
      [-0.040, -0.078, vs * 0.039],
      [-0.035, -0.050, vs * 0.042],
      [-0.022, -0.024, vs * 0.050],
      [-0.005, -0.002, vs * 0.052],
      [0.014, 0.016, vs * 0.044],
      [0.030, 0.032, vs * 0.031],
    ];
    const leftArmR = [0.0315, 0.0305, 0.0285, 0.0258, 0.0215, 0.0168, 0.0124, 0.0090];
    // 皮肤总成（仅露腕部以上：官方狂徒参考里袖口紧贴腕下，露肤段很短）
    h.add(smoothLimb(leftArmPts, leftArmR, skin, { radial: 22, seg: 36, capEnd: true, capStart: true }));
    // 指尖指甲（贴合拇指末节背侧，低对比）
    addEllipsoid(h, m.nail || skin, [0.026, 0.032, vs * 0.0400], [0.0056, 0.0080, 0.0017], [0, 0, -0.72], 14);
    // 深色半指手套腕管：紧贴腕下套入，盖住皮肤下缘并延伸出画面
    const gloveArmPts = [
      [-0.048, -0.094, vs * 0.050],
      [-0.053, -0.140, vs * 0.062],
      [-0.060, -0.215, vs * 0.086],
      [-0.072, -0.330, vs * 0.124],
      [-0.086, -0.450, vs * 0.160],
    ];
    h.add(smoothLimb(gloveArmPts, [0.0405, 0.0430, 0.0455, 0.0485, 0.0520], sleeve, { radial: 24, seg: 22, capStart: false, capEnd: true }));
    // 手套袖口翻边（同轴短段，口径明显大于裸露手腕，完整吞住皮肤下缘）
    h.add(smoothLimb([
      [-0.047, -0.080, vs * 0.045],
      [-0.049, -0.102, vs * 0.052],
      [-0.051, -0.124, vs * 0.058],
    ], [0.0408, 0.0440, 0.0456], cuff, { radial: 24, seg: 8, capStart: false, capEnd: false }));
    g.add(h);
  }
  return g;
}

// 兜底：未知武器（灰色占位块，防止崩溃）
function fallback(g, m) {
  g.add(box(0.5, 0.08, 0.05, 0.1, 0.01, 0, m.gun));
  g.add(box(0.1, 0.12, 0.04, -0.05, -0.08, 0, m.polymer));
  return { sightY: 0.06, grip: { x: -0.05, y: -0.08 }, fore: { x: 0.15, y: -0.03 }, muzzle: [0.36, 0, 0], adsZ: -0.2 };
}

const _cache = new Map();

/** 创建一把武器模型（缓存原型并 clone）；返回 { group, meta } */
export function createWeaponModel(weaponId) {
  const m = weaponMaterials();
  let proto = _cache.get(weaponId);
  if (!proto) {
    const g = new THREE.Group();
    g.name = 'weapon-' + weaponId;
    const builder = BUILDERS[weaponId] || fallback;
    const meta = builder(g, m) || fallback(g, m);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    proto = { group: g, meta };
    _cache.set(weaponId, proto);
  }
  const group = proto.group.clone(true);
  group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  const meta = { ...proto.meta };
  return { group, meta };
}

/** 第一人称视角模型：挂到相机上，带鼠标跟随滞后、开镜（ADS）与后坐力弹簧 */
export class WeaponViewModel {
  constructor(camera, weaponId = 'vandal', agentId = 'jett', envTex = null) {
    this.camera = camera;
    this.agentId = agentId || 'jett';
    this.envTex = envTex || null;
    this.officialRig = null;             // 官方第一人称手臂+枪+动作 rig（加载完成后替代程序化 viewmodel）
    this._loadingOfficial = false;       // 官方 rig 异步加载中（期间不暴露程序化低模）
    this._officialWrap = null;           // 官方 rig 外层（整体缩放/右下偏移校准，绕相机原点缩放）
    this._officialToken = 0;
    this._officialMuzzleInCamera = false;
    this.root = new THREE.Group();       // 挂相机
    this.root.name = 'viewmodel';
    this.holder = new THREE.Group();     // 跟随滞后（sway）
    this.root.add(this.holder);
    camera.add(this.root);
    // S16.47：第一人称枪模专用补光（只照亮近处枪身，不污染场景）：暖主光读机匣/握把细节，冷轮廓光勾金属边
    // 注意：灯光是 root 的子节点，坐标相对持枪点（持枪点已在相机右下方），不是相对相机原点。
    // S16.61：玩家在枪的右侧，看到的是枪身左侧+顶面——主光放相对持枪点的左前上方，真正照亮镜头可见的枪身左侧面。
    // root 自身带持枪旋转（Y≈π/2），所以灯光坐标是「随枪旋转」的局部系：局部 +X 朝枪口、+Y 上、+Z 朝屏幕右侧；
    // 镜头看到的是枪的左侧面（局部 -Z），主光必须放在局部 -Z 一侧（root-local z 为负）才会真正照亮镜头可见枪身。
    // S16.68 性能：3 盏补光（key/top/rim）合并为 1 盏主光，顶/轮廓高光交给环境反射（applyWeaponEnvironment 已提亮），
    // 每个像素少算 2 轮点光源 PBR；两盏旧灯的字段保留为空对象，避免外部引用报错
    this.keyLight = new THREE.PointLight(0xfff1e2, 1.78, 2.25, 1.25);
    this.keyLight.position.set(-0.24, 0.11, -0.24);
    this.root.add(this.keyLight);
    this.topLight = null;
    this.rimLight = null;
    this.weaponId = null;
    this.model = null;
    this.meta = null;
    this.spreadDeg = 0;                  // 当前散布（度），供准星扩张
    this.recoil = { kick: 0, pitch: 0, yaw: 0, roll: 0 }; // S16.60：视觉后坐力增加横向摆头/侧倾
    this._kickN = 0;
    this.time = 0;
    this.equipDuration = 0.42;           // S16.60：拔枪动画时长（按武器 equip 字段）
    this.swayX = 0; this.swayY = 0;
    this.bob = 0;
    this.ads = 0;                        // 0 腰射 → 1 完全开镜
    this.adsTarget = 0;
    this.reload = 0;                     // 0..1 换弹动画进度
    this.equip = 1;                      // 1 → 0 切枪动画
    this.meleeSwing = 0;
    this.muzzleFlash = createMuzzleFlash();
    this.setWeapon(weaponId, false);
  }

  /** 切换第一人称特工手臂（官方 <agent>-fp.glb）；重载当前武器的官方 rig */
  setAgent(agentId) {
    const id = agentId || 'jett';
    if (id === this.agentId) return;
    this.agentId = id;
    if (this.weaponId) this._loadOfficial(this.weaponId, false, this.equipDuration);
  }

  /** 场景环境反射贴图（官方枪 PBR 材质需要 envMap 才不发黑） */
  setEnvironment(envTex) {
    this.envTex = envTex || null;
    if (this.officialRig) {
      this.officialRig.weapon.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m.isMeshStandardMaterial && this.envTex) { m.envMap = this.envTex; m.envMapIntensity = 0.95; m.needsUpdate = true; }
      });
    }
  }

  _restoreMuzzleToModel() {
    const mf = this.muzzleFlash && this.muzzleFlash.group;
    if (!mf) return;
    if (this._officialMuzzleInCamera) {
      mf.removeFromParent();
      mf.rotation.set(0, 0, 0);
      mf.scale.setScalar(1);
      if (this.model) this.model.add(mf);
      const mm = this.meta && this.meta.muzzle;
      mf.position.set(mm ? mm[0] : 0.5, mm ? (mm[1] || 0) : 0, mm ? (mm[2] || 0) : 0);
      this._officialMuzzleInCamera = false;
    }
  }

  _deactivateOfficial() {
    this._loadingOfficial = false;
    if (this.officialWrap) { try { this.officialWrap.removeFromParent(); } catch (e) {} this.officialWrap = null; }
    if (this.officialRig) {
      try { this.officialRig.dispose(); } catch (e) {}
      this.officialRig = null;
    }
    this.holder.visible = true;
    if (this.keyLight) this.keyLight.position.set(-0.24, 0.11, -0.24);
    this._restoreMuzzleToModel();
  }

  _activateOfficial(rig, animate, equipSeconds) {
    if (this.officialWrap) { try { this.officialWrap.removeFromParent(); } catch (e) {} this.officialWrap = null; }
    if (this.officialRig) { try { this.officialRig.dispose(); } catch (e) {} }
    this.officialRig = rig;
    // 官方 rig 按 43.383° 第一人称相机烘焙；外层留作构图微调，FOV 匹配在每帧按相机 fov 动态套 valorstrike 同款公式
    const wrap = new THREE.Group();
    wrap.name = 'official-fp-wrap';
    wrap.add(rig.root);
    // S16.81/82：镭切刀本体已改挂官方 MasterWeapon 骨（无 cameraSpace 时自动跳过）
    if (rig.cameraSpace) wrap.add(rig.cameraSpace);
    this._officialOrigin = rig.root.position.clone();
    this.officialWrap = wrap;
    this.root.add(wrap);
    // S16.77 镭切刀光：挂在相机原点的屏幕空间月牙弧，不随官方骨架挂点乱飘
    if (rig.trailGroup) {
      this.camera.add(rig.trailGroup);
      rig.trailGroup.position.set(0.02, -0.02, -1.05);
      rig.trailGroup.visible = false;
    }
    // S16.85：官方 EX.O Edge Swipe 刀光特效挂相机空间（相机朝 -Z，网格已按官方第一人称相机空间摆位）
    if (rig.swipeGroup) {
      this.camera.add(rig.swipeGroup);
      rig.swipeGroup.position.set(0, 0, 0); rig.swipeGroup.rotation.set(0, 0, 0); rig.swipeGroup.scale.setScalar(1);
    }
    this.holder.visible = false;         // 隐藏程序化枪+手臂，只显示官方 rig
    // 枪口焰改挂相机，每帧对齐官方 Muzzle 骨
    const mf = this.muzzleFlash && this.muzzleFlash.group;
    if (mf) {
      mf.removeFromParent();
      this.camera.add(mf);
      // 相机看向 -Z，muzzle-flash 焰舌沿局部 +X 喷出：绕 Y +90° 才能把 +X 对到 -Z（朝前）；
      // 之前写 -90° 会把火焰朝镜头/身后喷，导致开火看不到枪口焰。
      mf.rotation.set(0, Math.PI / 2, 0);
      this._officialMuzzleInCamera = true;
    }
    if (this.keyLight) this.keyLight.position.set(0.50, 0.20, 0.42);
    if (animate) rig.enterEquip(equipSeconds || this.equipDuration);
  }

  _loadOfficial(weaponId, animate, equipSeconds) {
    const token = ++this._officialToken;
    if (!isOfficialFPWeapon(weaponId)) { this._deactivateOfficial(); return; }
    // S16.71：官方 rig 加载期间不再把粗模程序化枪露出来——若已有上一把官方 rig 则保留到新 rig 就绪后原子替换；
    // 首次加载则暂时隐藏 holder（空手一瞬间好过闪回低模），加载失败才回退程序化兜底。
    this._loadingOfficial = true;
    if (!this.officialRig) this.holder.visible = false;
    const agent = this.agentId;
    createOfficialFP(agent, weaponId, this.envTex).then((rig) => {
      if (token !== this._officialToken || this.weaponId !== weaponId || this.agentId !== agent) { try { rig.dispose(); } catch (e) {} return; }
      this._loadingOfficial = false;
      this._activateOfficial(rig, animate, equipSeconds);
    }).catch((e) => {
      if (token !== this._officialToken) return;
      this._loadingOfficial = false;
      this._deactivateOfficial();        // 清掉旧 rig，回退程序化模型
      this.holder.visible = true;
      try { console.warn('[official-fp] fallback procedural:', e && e.message || e); } catch (e2) {}
    });
  }

  setWeapon(weaponId, animate = true, equipSeconds = 0) {
    if (this.model) { this.holder.remove(this.model); this.model = null; }
    const { group, meta } = createWeaponModel(weaponId);
    this.model = group; this.meta = meta; this.weaponId = weaponId;
    // S16.48：官方第一人称手枪展示的是套筒「右侧」（抛壳窗/空仓挂机那面），而玩家视点位于枪左后方；
    // 因此第一人称仅镜像枪身 Z（不影响世界里的枪模），再把手部 Z 反向补偿回原侧，使手仍从右侧包住握把。
    if (meta.pistol) group.scale.z = -1;
    const hands = buildHands(meta, weaponMaterials());
    if (meta.pistol) hands.scale.z = -1;
    group.add(hands);
    // 枪口焰直接挂在枪模枪口（+X 沿枪管），自动继承后坐、摆动、换弹与开镜动作
    if (meta && meta.muzzle) {
      this.muzzleFlash.group.position.set(meta.muzzle[0], meta.muzzle[1] || 0, meta.muzzle[2] || 0);
    } else {
      this.muzzleFlash.group.position.set(0.5, 0, 0);
    }
    // 若旧官方 rig 仍在屏幕（等待新官方 rig 替换）则枪口焰留在相机上，等新 rig 就绪由 _activateOfficial 接管
    if (!this.officialRig) group.add(this.muzzleFlash.group);
    this.holder.add(group);
    // 第一人称摆放：右手持枪，枪口朝 -Z（模型 +X 旋转 Y +90°）
    // 官方《无畏契约》腰射即用准星瞄准，枪身从右下角斜向屏幕中央（枪口偏左上、枪托在右下，并带侧倾露出枪身侧面），
    // 不把机瞄贴到眼睛上；右键开镜则抬枪回正、对齐机械瞄具并缩小 FOV（官方 PC ADS）。
    // 对照官方靶场/实机截图（docs/refs/weapons2/vandal_hip_range.jpg、phantom_hip_close.jpg、classic_default_hip.jpg）：
    // 长枪右移+斜转+右倾；手枪枪身短，需更大内收角才能呈现官方那种侧面斜持。
    // S16.18 对照官方 1280×720 狂徒腰射实机截图（muzzle≈(778,435)、准星(640,360)）重新校准：
    // 旧参数枪模过大且枪口压到屏幕中线附近（muzzle≈(705,450)），枪身几乎正对镜头显得诡异；
    // 新参数整体右移+下压+略缩，保持枪管由右下指向准星方向、枪托切出右下角，并减少正对镜头的透视压缩。
    // S16.47：对照端瓦 16:9 腰射截图重新收小并右移下压：枪械在右下角占屏 ~35%，枪口自然指向准星但不再横跨半个屏幕
    // S16.48：手枪腰射改回端瓦官方实机那种「右下斜持、枪口指向左上准星、握把与护圈露出」的姿态。
    // 旧参数 y=-0.172 过低+z=-0.44 过近，导致手枪像一块横在屏幕右下角的巨大黑砖、手部完全切出屏幕。
    const p = meta.pistol ? { x: 0.252, y: -0.086, z: -0.445 } : meta.melee ? { x: 0.185, y: -0.148, z: -0.33 } : { x: 0.305, y: -0.192, z: -0.500 };
    const s = meta.pistol ? 1.15 : meta.melee ? 1.0 : 0.76;
    this.modelScale = s;
    this.holder.scale.setScalar(s);
    this.hipPos = new THREE.Vector3(p.x, p.y, p.z);
    // 开镜：官方 PC 版 ADS 会把枪抬到屏幕中央对准照门/准星（并缩小 FOV：步枪 1.25x 等；狙击/悍狼走镜内遮罩）
    const adsZ = meta.adsZ ?? (meta.pistol ? -0.24 : -0.30);
    this.adsPos = new THREE.Vector3(0, -(meta.sightY || 0.07) * s + (meta.pistol ? 0.002 : 0.0), adsZ);
    this.baseRot = new THREE.Euler(
      meta.pistol ? 0.02 : 0.004,
      Math.PI / 2 + (meta.pistol ? 0.58 : meta.melee ? 0.08 : 0.085),
      meta.pistol ? 0.33 : meta.melee ? -0.06 : -0.03
    );
    this.adsRot = new THREE.Euler(0, Math.PI / 2, 0);
    this.equipDuration = Math.max(0.26, equipSeconds || 0.42);
    this.equip = animate ? 1 : 0;
    this.recoil.kick = 0; this.recoil.pitch = 0; this.recoil.yaw = 0; this.recoil.roll = 0;
    // 尝试加载该特工+该武器的官方第一人称手臂/枪模/官方动作；加载期间先显示程序化模型兜底
    this._loadOfficial(weaponId, animate, this.equipDuration);
  }

  /** 当前枪口世界坐标（官方 rig 优先，否则程序化枪口） */
  getMuzzleWorld(out) {
    if (this.officialRig) {
      this.camera.updateMatrixWorld(true);
      this.root.updateMatrixWorld(true);
      if (this.officialRig.muzzleWorld(out)) return true;
    }
    if (this.model && this.meta && this.meta.muzzle) {
      out.set(this.meta.muzzle[0], this.meta.muzzle[1] || 0, 0);
      this.model.localToWorld(out);
      return true;
    }
    return false;
  }

  addSway(dx, dy) {
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00018, -0.03, 0.03);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00018, -0.025, 0.025);
  }
  kick(amount = 1) {
    // S16.64：自研枪感——更短促有力的枪模顿挫（冲量加大、回弹更快，带确定性微横摆/侧倾）
    const n = ++this._kickN;
    const p = feelKickPulse(n);
    const vk = FEEL.viewKick;
    this.recoil.kick = Math.min(vk.kickCap, this.recoil.kick + p.kick * amount);
    this.recoil.pitch = Math.min(vk.pitchCap, this.recoil.pitch + p.pitch * amount);
    this.recoil.yaw = THREE.MathUtils.clamp(this.recoil.yaw + p.yaw * amount, -vk.yawCap, vk.yawCap);
    this.recoil.roll = THREE.MathUtils.clamp(this.recoil.roll + p.roll * amount, -vk.rollCap, vk.rollCap);
    if (this.officialRig) { try { this.officialRig.fire(); } catch (e) {} }
  }
  /** 触发枪口焰：scale 为基础缩放（开镜 0.8 / 腰射 1），silenced 自动收小 */
  flashMuzzle(scale = 1, silenced = false) {
    if (!this.muzzleFlash) return;
    // S16.64：枪口爆闪要像「开枪」而不是打火机——长枪放大到 1.32 倍、手枪 0.86 倍（此前 1.0/0.58 过小）
    const base = this.meta && this.meta.pistol ? 0.86 : 1.32;
    this.muzzleFlash.flash(scale * base * (silenced ? 0.62 : 1));
  }
  playReload(duration) {
    this.reload = duration; this.reloadTotal = duration;
    if (this.officialRig) { try { this.officialRig.enterReload(duration); } catch (e) {} }
  }
  playMelee(heavy = false, combo = 0) {
    this.meleeSwing = heavy ? 0.42 : 0.34;
    if (this.officialRig) { try { this.officialRig.attack(!!heavy, combo | 0); } catch (e) {} }
  }

  update(dt, { moving = 0, grounded = true } = {}) {
    this.ads += (this.adsTarget - this.ads) * Math.min(1, dt * 14);
    this.swayX += (0 - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (0 - this.swayY) * Math.min(1, dt * 8);
    this.time += dt;
    const kr = FEEL.viewKick.recover;
    this.recoil.kick += (0 - this.recoil.kick) * Math.min(1, dt * kr.kick);
    this.recoil.pitch += (0 - this.recoil.pitch) * Math.min(1, dt * kr.pitch);
    this.recoil.yaw += (0 - this.recoil.yaw) * Math.min(1, dt * kr.yaw);
    this.recoil.roll += (0 - this.recoil.roll) * Math.min(1, dt * kr.roll);
    if (this.equip > 0) this.equip = Math.max(0, this.equip - dt / Math.max(0.12, this.equipDuration));
    if (this.reload > 0) this.reload = Math.max(0, this.reload - dt);
    if (this.meleeSwing > 0) this.meleeSwing = Math.max(0, this.meleeSwing - dt);
    if (this.muzzleFlash) this.muzzleFlash.update(dt);

    const a = this.ads;
    if (this.officialRig) {
      // 官方 rig 自己带相机对齐（手臂 Camera 骨 / 绕 Y +90°）；这里只叠自研枪感的后坐/摆动/开镜微移，保持手感
      const rig = this.officialRig;
      try { rig.update(dt); } catch (e) {}
      // 对齐官方第一人称 43.383° 视模 FOV：valorstrike 实机同款公式（世界相机 70° 下不放大变形）
      try {
        // S16.80：官方 FP 骨架/动作按游戏内 70.5° 竖直视野烘焙（官方 103° 水平 FOV），
        // rig 自带的 Camera 骨对齐已经把视模放到正确位置，不能再额外乘 tan(camFov/2)/tan(43.383°/2)。
        // 之前 1.78× 的额外缩放把手臂/枪模整体放大到画面外——左手被挤出屏、手枪变巨物、
        // 近战刀横跨整屏，看着完全不像官方动作。保持官方原始比例（scale=1）即与官方截图一致。
        if (this.officialWrap) this.officialWrap.scale.set(1, 1, 1);
        rig.root.scale.set(1, 1, 1);
        rig.root.position.copy(this._officialOrigin);
      } catch (e) {}
      const mv = moving * (1 - a * 0.80), spd = moving * dt * 8.5;
      this.bob += grounded ? spd : 0;
      const ox = this.swayX * (1 - a * 0.55) + Math.sin(this.bob) * 0.0035 * mv;
      const oy = this.swayY * (1 - a * 0.55) + Math.abs(Math.cos(this.bob)) * 0.0032 * mv + Math.sin(this.time * 1.7) * 0.0007 * (1 - mv) - this.equip * this.equip * 0.018 + a * 0.012;
      const oz = this.recoil.kick * FEEL.viewKick.z * 0.72 + this.equip * 0.012;
      this.root.position.set(ox, oy, oz);
      this.root.rotation.set(
        -this.recoil.pitch * 0.55 - this.equip * 0.035 - this.recoil.roll * 0.10,
        Math.sin(this.bob) * 0.0035 * mv + this.recoil.yaw * (1 - a * 0.5),
        this.recoil.roll * (1 - a * 0.4) - this.recoil.pitch * 0.22,
        'YXZ'
      );
      if (this.muzzleFlash && this.muzzleFlash.group && this._officialMuzzleInCamera) {
        const v = _fpMuzzleV;
        if (rig.muzzleWorld(v)) {
          this.camera.worldToLocal(v);
          this.muzzleFlash.group.position.copy(v);
          // S16.80：恢复官方原始 1:1 视模比例后，枪口离相机约 1.15m（旧版误乘 1.78 时约 2.1m）；
          // 枪口焰仍按到相机距离等比换算，除数 0.55→0.31 抵消这次缩小，屏幕上维持与官方一致的爆闪尺寸。
          const dist = Math.max(0.35, v.length());
          this.muzzleFlash.group.scale.setScalar(THREE.MathUtils.clamp(dist / 0.31, 0.8, 5.5));
        }
      }
      return;
    }
    const pos = this.hipPos.clone().lerp(this.adsPos, a);
    // 行走摆动（开镜时大幅降低）
    const mv = moving * (1 - a * 0.82), spd = moving * dt * 8.5;
    this.bob += grounded ? spd : 0;
    pos.x += Math.sin(this.bob) * 0.006 * mv + this.swayX * (1 - a * 0.6);
    pos.y += Math.abs(Math.cos(this.bob)) * 0.006 * mv + this.swayY * (1 - a * 0.6) + Math.sin(this.bob * 0.5) * 0.002;
    // S16.60：持枪待机呼吸微动 + 拔枪抬起轨迹（枪从右下抬起回正，与 equip 计时一致）
    const idle = (1 - mv) * (1 - a * 0.72);
    pos.x += Math.sin(this.time * 0.9) * 0.0011 * idle + this.equip * 0.035;
    pos.y += Math.sin(this.time * 1.7) * 0.0014 * idle - this.equip * this.equip * 0.165;
    pos.z += this.recoil.kick * FEEL.viewKick.z + this.equip * 0.12;
    // S16.47 换弹动画重做（端瓦节奏）：① 枪身下沉并内倾 → ② 弹匣拔出下坠 → ③ 新弹匣顶入并上推 → ④ 枪身回正
    let reloadRotX = 0, reloadRotZ = 0, reloadY = 0, reloadX = 0, reloadRotY = 0;
    if (this.reload > 0 && this.reloadTotal > 0) {
      const t = Math.min(1, 1 - this.reload / this.reloadTotal);
      const sm = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
      const down = t < 0.15 ? sm(t / 0.15) : t > 0.82 ? 1 - sm((t - 0.82) / 0.18) : 1;
      const jolt = Math.sin(Math.min(1, Math.max(0, (t - 0.16) / 0.34)) * Math.PI) * 0.035 + Math.sin(Math.min(1, Math.max(0, (t - 0.54) / 0.3)) * Math.PI) * 0.028;
      reloadY = -0.095 * down - jolt; reloadX = -0.035 * down;
      reloadRotX = 0.52 * down + jolt * 2.4; reloadRotZ = -0.42 * down; reloadRotY = 0.16 * down;
      let mk = 0;
      if (t > 0.16 && t <= 0.42) mk = sm((t - 0.16) / 0.26);
      else if (t > 0.42 && t <= 0.56) mk = 1;
      else if (t > 0.56 && t <= 0.82) mk = 1 - sm((t - 0.56) / 0.26);
      const mag = this.model && this.model.getObjectByName('mag');
      if (mag) {
        mag.position.y = -0.36 * mk;
        mag.position.x = -0.035 * mk;
        mag.rotation.z = -0.3 * mk;
        mag.visible = mk < 0.97;
      }
    } else if (this.model) {
      const mag = this.model.getObjectByName('mag');
      if (mag) { mag.position.y = 0; mag.position.x = 0; mag.rotation.z = 0; mag.visible = true; }
    }
    // 近战挥砍
    let meleeRot = 0, meleeZ = 0;
    if (this.meleeSwing > 0) {
      const t = 1 - this.meleeSwing / 0.32;
      meleeRot = Math.sin(t * Math.PI) * 1.1; meleeZ = Math.sin(t * Math.PI) * -0.2;
    }
    this.root.position.copy(pos);
    this.root.position.y += reloadY;
    this.root.position.x += reloadX;
    this.root.rotation.set(
      this.baseRot.x * (1 - a) + this.adsRot.x * a - this.recoil.pitch - reloadRotX - meleeRot - this.equip * 0.46,
      this.baseRot.y * (1 - a) + this.adsRot.y * a + Math.sin(this.bob) * 0.006 * mv + reloadRotY + this.recoil.yaw * (1 - a * 0.5),
      this.baseRot.z * (1 - a) + this.adsRot.z * a + reloadRotZ + meleeZ + this.recoil.roll * (1 - a * 0.4) + this.equip * 0.20,
      'YXZ'
    );
  }

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}

const _fpMuzzleV = new THREE.Vector3();
export const WEAPON_MODEL_IDS = Object.keys(BUILDERS);