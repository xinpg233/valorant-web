// S16.48 对局特工 3D 模型 v3 —— 端瓦写实比例平滑人体
// 旧版（v2）人物由直角 Box/粗圆角盒拼成，近看就是体素方块人/乐高玩具。
// 本模块保留 30 名特工的配色/发型/服装档案，但改用连续曲面重新建模：
//   · 真实 7.5 头身比例（总高 1.80m，头高 ~0.24m，肩宽 ~0.42m）
//   · 躯干/四肢用 Lathe 旋转体 + Capsule 连续曲面，圆润有肌肉/布料起伏
//   · 头部：椭球颅骨 + 下颌 + 鼻 + 耳；脸部五官用 Canvas 贴图（眼白/虹膜/睫毛/眉毛/鼻影/嘴唇）
//   · 发型：发帽 + 刘海发束 + 长发/马尾/丸子头/双马尾/胡须，全是光滑椭球/胶囊/锥形
//   · 服装：贴体旋转体衣身、开襟内搭、翻领、腰带、裙摆/风衣后摆、护甲胸甲、围巾、兜帽
// 仍按部位合并为 6~8 个网格（躯干+头、左右臂、左右腿、发光件、枪），兼容原动画接口。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getAgent } from '../data/agents.js?v=8873bf1a';
import { addOutline } from '../render/toon.js?v=65909318';
import { PROFILES, buildGun } from './agent-model.js?v=a0f94f79';
import { supportsOfficialModel, loadOfficialAvatar } from './official-models.js?v=f1c5b707';

const V3 = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler;

const BUILD = {
  // S16.48：肩关节中心内收并略下移，让三角肌球体埋进躯干肩线里，消除乐高式“外露球形关节”
  slim: { sx: 0.96, sz: 0.95, hip: 0.97, arm: 0.97, leg: 0.99, shoulderY: 1.402, shoulderX: 0.160 },
  med: { sx: 1.04, sz: 1.02, hip: 1.03, arm: 1.03, leg: 1.02, shoulderY: 1.406, shoulderX: 0.174 },
  ath: { sx: 1.09, sz: 1.03, hip: 1.02, arm: 1.08, leg: 1.04, shoulderY: 1.409, shoulderX: 0.188 },
  heavy: { sx: 1.19, sz: 1.10, hip: 1.09, arm: 1.18, leg: 1.07, shoulderY: 1.412, shoulderX: 0.206 },
  robot: { sx: 1.14, sz: 1.04, hip: 1.05, arm: 1.12, leg: 1.05, shoulderY: 1.412, shoulderX: 0.196 },
};

function colorGeo(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  if (g.attributes.tangent) g.deleteAttribute('tangent');
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  const c = new THREE.Color(color);
  const h = { h: 0, s: 0, l: 0 }; c.getHSL(h);
  c.setHSL(h.h, Math.min(1, h.s * 0.88), h.l * 0.96);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function place(list, geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = colorGeo(geo, color);
  const m = new THREE.Matrix4().compose(
    new V3(pos[0], pos[1], pos[2]),
    new Q().setFromEuler(new E(rot[0], rot[1], rot[2], 'YXZ')),
    new V3(scale[0], scale[1], scale[2])
  );
  g.applyMatrix4(m);
  list.push(g);
  return g;
}

const ell = (r = 1, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const capsule = (r, len, seg = 14) => new THREE.CapsuleGeometry(r, len, 6, seg);
const rbox = (w, h, d, rad) => new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, Math.min(w, h, d) * 0.48));
const cyl = (rt, rb, h, seg = 16, open = false, ts = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl);

function merge(list) {
  if (!list.length) return null;
  const g = mergeGeometries(list, false);
  list.forEach(x => { if (x.dispose) x.dispose(); });
  return g;
}

let _clothNormal = null;
function clothNormalMap() {
  if (_clothNormal || typeof document === 'undefined') return _clothNormal;
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
  let seed = 7654321; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < S * S; i++) {
    img.data[i * 4] = 128 + (rnd() - 0.5) * 34;
    img.data[i * 4 + 1] = 128 + (rnd() - 0.5) * 34;
    img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); _clothNormal = tex; return tex;
}

function bodyMaterial(env) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0.04, color: 0xdedede, envMapIntensity: 0.5,
    normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.35, 0.35),
  });
  if (env) m.envMap = env;
  return m;
}
function glowMaterial(env) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false });
}
function partMesh(geoList, mat, thickness = 0.007) {
  const geo = merge(geoList);
  if (!geo) return null;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  // S16.66：v3 仍在走三渲二黑色描边，和端瓦写实 PBR 观感冲突；关闭墨线只保留光照塑形
  if (thickness < 0) addOutline(mesh, { thickness: -thickness, color: 0x11161c });
  return mesh;
}

// ───────────────────────── 脸部 Canvas 贴图 ─────────────────────────
const _faceTexCache = new Map();
function hexCss(hex) { return '#' + new THREE.Color(hex).getHexString(); }
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }

function faceTexture(agentId, st, c) {
  if (typeof document === 'undefined') return null;
  const key = agentId + '|' + (st.eye ?? '') + '|' + (st.beard ? 1 : 0) + (st.glasses ? 'g' : '') + (st.glasses2 ? 'h' : '');
  if (_faceTexCache.has(key)) return _faceTexCache.get(key);
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  const eyeCol = hexCss(st.eye ?? 0x4a382c);
  const skin = st.skinOverride ?? c.skin;
  const brow = shade(st.hairColor ?? c.hair, 0.62);
  const W = S / 2;
  // 脸部柔和眼窝/颧骨暗部（让脸不是一张平面白板）
  for (const sx of [-1, 1]) {
    const g = x.createRadialGradient(W + sx * 46, 112, 4, W + sx * 46, 112, 36);
    g.addColorStop(0, 'rgba(90,52,38,0.24)'); g.addColorStop(1, 'rgba(90,52,38,0)');
    x.fillStyle = g; x.fillRect(W + sx * 46 - 36, 76, 72, 72);
  }
  // 眼睛：杏仁形眼白 + 虹膜 + 瞳孔 + 高光 + 上眼线
  for (const sx of [-1, 1]) {
    const ex = W + sx * 46, ey = 108;
    x.save(); x.translate(ex, ey); x.rotate(sx * 0.055);
    // S16.66：眼型收窄为杏仁眼、去掉整圈黑眼眶（之前像贴上去的塑料眼珠），上眼睑加深做眼窝阴影
    const lid = x.createLinearGradient(0, -20, 0, 2);
    lid.addColorStop(0, 'rgba(74,44,32,0.30)'); lid.addColorStop(1, 'rgba(74,44,32,0)');
    x.fillStyle = lid; x.beginPath(); x.ellipse(0, -9, 27, 11, 0, 0, Math.PI * 2); x.fill();
    // 眼白（压暗一点，不要纯白）
    x.beginPath(); x.ellipse(0, 0, 25, 10.2, 0, 0, Math.PI * 2);
    x.fillStyle = 'rgba(226,220,211,0.9)'; x.fill();
    // 上眼睑投影压在眼白上缘
    const es = x.createLinearGradient(0, -10, 0, 0);
    es.addColorStop(0, 'rgba(38,24,20,0.42)'); es.addColorStop(1, 'rgba(38,24,20,0)');
    x.save(); x.beginPath(); x.ellipse(0, 0, 25, 10.2, 0, 0, Math.PI * 2); x.clip();
    x.fillStyle = es; x.fillRect(-27, -12, 54, 13); x.restore();
    // 虹膜
    const ig = x.createRadialGradient(0, 0.5, 1.5, 0, 0.5, 9.8);
    ig.addColorStop(0, shade(st.eye ?? 0x4a382c, 1.40));
    ig.addColorStop(0.62, eyeCol);
    ig.addColorStop(1, shade(st.eye ?? 0x4a382c, 0.38));
    x.beginPath(); x.arc(0, 0.5, 9.4, 0, Math.PI * 2); x.fillStyle = ig; x.fill();
    // 瞳孔
    x.beginPath(); x.arc(0, 0.5, 4.1, 0, Math.PI * 2); x.fillStyle = 'rgba(12,10,12,0.95)'; x.fill();
    // 高光
    x.beginPath(); x.arc(-3.0, -2.6, 2.0, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,0.88)'; x.fill();
    // 上眼线 + 眼尾
    x.strokeStyle = 'rgba(24,18,18,0.82)'; x.lineWidth = 3.4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-26, 0); x.quadraticCurveTo(-7, -14, 24, -3); x.stroke();
    x.lineWidth = 2.2; x.beginPath(); x.moveTo(22, -4); x.lineTo(31, -7); x.stroke();
    // 下眼线（细淡）
    x.strokeStyle = 'rgba(60,38,32,0.30)'; x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(-20, 5); x.quadraticCurveTo(0, 12, 21, 4); x.stroke();
    // 双眼皮线
    x.strokeStyle = 'rgba(80,48,36,0.30)'; x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(-20, -9); x.quadraticCurveTo(-3, -18, 19, -10); x.stroke();
    x.restore();
    // 眉毛
    x.save(); x.translate(W + sx * 46, 78); x.rotate(-sx * 0.12);
    x.strokeStyle = brow; x.lineWidth = 5.0; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-sx * 20, 2); x.quadraticCurveTo(0, -5, sx * 23, 1); x.stroke();
    x.restore();
  }
  // 鼻影 + 鼻头亮部
  x.strokeStyle = 'rgba(95,58,42,0.34)'; x.lineWidth = 2.4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(W - 4, 118); x.quadraticCurveTo(W - 9, 140, W - 2, 148); x.quadraticCurveTo(W + 5, 152, W + 10, 147); x.stroke();
  // 人中 + 嘴唇
  x.strokeStyle = 'rgba(95,58,42,0.18)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(W, 152); x.lineTo(W, 166); x.stroke();
  x.fillStyle = 'rgba(150,82,78,0.50)';
  x.beginPath(); x.moveTo(W - 20, 179); x.quadraticCurveTo(W - 7, 170, W, 174); x.quadraticCurveTo(W + 7, 170, W + 20, 179);
  x.quadraticCurveTo(W + 7, 184, W, 182); x.quadraticCurveTo(W - 7, 184, W - 20, 179); x.fill();
  x.fillStyle = 'rgba(184,108,102,0.46)';
  x.beginPath(); x.ellipse(W, 184, 12, 4.0, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(70,34,32,0.52)'; x.lineWidth = 1.7;
  x.beginPath(); x.moveTo(W - 20, 179); x.quadraticCurveTo(W, 182, W + 20, 179); x.stroke();
  // 胡茬
  if (st.beard) {
    const g = x.createLinearGradient(0, 150, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(30,20,16,0.28)'); g.addColorStop(1, 'rgba(24,16,12,0.44)');
    x.fillStyle = g; x.fillRect(24, 150, S - 48, 106);
    x.strokeStyle = 'rgba(36,24,18,0.55)'; x.lineWidth = 2.4;
    x.beginPath(); x.ellipse(W, 186, 36, 10, 0, 0.15, Math.PI - 0.15); x.stroke();
  }
  if (st.glasses || st.glasses2) {
    x.strokeStyle = st.glasses2 ? 'rgba(22,20,24,0.92)' : 'rgba(48,40,32,0.9)'; x.lineWidth = 4.2;
    for (const sx of [-1, 1]) { x.beginPath(); x.roundRect(W + sx * 46 - 31, 90, 62, 38, 10); x.stroke(); if (st.glasses2) { x.fillStyle = 'rgba(22,26,34,0.34)'; x.fill(); } }
    x.beginPath(); x.moveTo(W - 15, 106); x.lineTo(W + 15, 106); x.stroke();
    x.beginPath(); x.moveTo(W - 77, 104); x.lineTo(W - 104, 100); x.moveTo(W + 77, 104); x.lineTo(W + 104, 100); x.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  _faceTexCache.set(key, tex);
  return tex;
}

function addFace(list, faceMats, agentId, st, c) {
  const tex = faceTexture(agentId, st, c);
  if (!tex) return;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, alphaTest: 0.03, roughness: 0.68, metalness: 0.0,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false,
  });
  faceMats.push(mat);
  void list;
}

// ───────────────────────── 头发（全部曲面） ─────────────────────────
function hairCap(list, hair, opt = {}) {
  const s = opt.scale || 1;
  // 发帽主体：包住后脑与头顶，前额露出脸
  place(list, ell(.116, 24, 16), hair, [0, 1.705, 0.040], [0.05, 0, 0], [1.01 * s, 0.94 * s, 0.86 * s]);
  // 后脑发量
  place(list, ell(.108, 20, 14), hair, [0, 1.645, 0.058], [0, 0, 0], [1.0 * s, 0.95 * s, 0.72 * s]);
}
function sideLocks(list, hair, len = .085, z = -0.028, xoff = .089) {
  for (const sx of [-1, 1]) {
    place(list, ell(.032, 14, 10), hair, [sx * xoff, 1.685 - len * .5, z], [0.1, 0, sx * 0.1], [0.55, len / .032 * 0.72, 0.9]);
  }
}
function bangs(list, hair, n = 5, y = 1.778, z = -0.074, spread = .074, len = .044, flip = 0.35) {
  // S16.66：发束前移到脸部弧片之前（旧版半藏在脸片后像一排圆珠），保持短刘海只压发际线、不遮眉眼
  const zf = z - 0.034;
  place(list, ell(.070, 24, 14), hair, [0, y + 0.005, zf + 0.022], [0.36, 0, 0], [1.32, 0.50, 0.40]);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
    const x = t * spread;
    const tilt = t * flip;
    const hl = len * (0.92 + (i % 2 ? 0.24 : 0));
    place(list, ell(.028, 14, 10), hair,
      [x, y + 0.002 - Math.abs(t) * .014, zf + 0.010 + Math.abs(t) * .010],
      [0.18, 0, -tilt],
      [0.92, hl / .028 * 0.46, 0.42]);
  }
  // 两侧鬓角碎发
  for (const sx of [-1, 1]) {
    place(list, ell(.022, 12, 8), hair, [sx * (spread + 0.010), y - 0.022, zf + 0.014], [0.15, 0, sx * 0.10], [0.65, 1.35, 0.55]);
  }
}
function longBack(list, hair, color, len = .24, width = .105) {
  place(list, ell(.11, 20, 14), color, [0, 1.64 - len * .38, 0.072], [0.06, 0, 0], [width / .11, len / .11 * 0.72, 0.52]);
  place(list, ell(.095, 18, 12), color, [0, 1.66 - len * .85, 0.085], [0.1, 0, 0], [width / .11 * 0.9, len / .11 * 0.42, 0.34]);
}
function buildHair(list, glow, st, c, d) {
  const hair = st.hairColor ?? c.hair, style = st.hair;
  const accent = st.accent ?? c.accent;
  const skin = st.skinOverride ?? c.skin;

  // 机器人 / 兜帽 / 帽子等特殊头型在 head 里处理
  if (style === 'robot' || style === 'omen' || style === 'cypher' || style === 'vyseMask') return;

  if (style === 'beanie') {
    hairCap(list, hair);
    sideLocks(list, hair, .06, -0.02, .09);
    place(list, ell(.12, 24, 16), st.beanie ?? accent, [0, 1.762, 0.012], [0.05, 0, 0], [1.01, 0.78, 1.03]);
    place(list, new THREE.TorusGeometry(.108, .019, 10, 28), st.beanie ?? accent, [0, 1.728, 0.01], [Math.PI / 2, 0, 0], [1.0, 1.03, 1]);
    bangs(list, hair, 4, 1.735, -0.082, .07, .032, .25);
  } else if (style === 'beret') {
    hairCap(list, hair);
    sideLocks(list, hair, .05, -0.02, .09);
    place(list, ell(.128, 22, 14), st.beanie ?? 0xd06a2a, [0.02, 1.795, 0.01], [0.06, 0, -0.16], [1.02, 0.36, 1.0]);
    place(list, new THREE.TorusGeometry(.105, .015, 8, 24), shadeHex(st.beanie ?? 0xd06a2a, 0.8), [0.015, 1.772, 0.012], [Math.PI / 2 - 0.1, 0, -0.14], [1, 1, 1]);
  } else if (style === 'buns') {
    hairCap(list, hair); sideLocks(list, hair, .10, -0.018, .087);
    bangs(list, hair, 5, 1.780, -0.074, .070, .046, .5);
    for (const sx of [-1, 1]) {
      place(list, ell(.045, 20, 14), hair, [sx * .075, 1.834, 0.022], [0, 0, 0], [1, 1.08, 1]);
      place(list, new THREE.TorusGeometry(.028, .010, 8, 20), accent, [sx * .074, 1.802, 0.022], [Math.PI / 2 - 0.42, 0, 0]);
    }
  } else if (style === 'ponytail') {
    hairCap(list, hair); sideLocks(list, hair, .11, -0.022, .088);
    bangs(list, hair, 3, 1.782, -0.074, .062, .042, .22);
    // 高马尾：束发点 + 上翘发束 + 垂落发尾
    place(list, ell(.045, 14, 12), hair, [0, 1.79, 0.085], [0, 0, 0], [1.1, 1.0, 1.0]);
    place(list, capsule(.040, .16, 16), hair, [0, 1.73, 0.132], [0.26, 0, 0], [1.0, 1.0, 0.82]);
    place(list, capsule(.030, .17, 14), hair, [0, 1.59, 0.168], [0.12, 0, 0], [1.0, 1.0, 0.72]);
    place(list, new THREE.TorusGeometry(.038, .012, 8, 20), st.hairPin ?? accent, [0, 1.792, 0.072], [Math.PI / 2 - 0.3, 0, 0]);
  } else if (style === 'long' || style === 'longStreak' || style === 'viper' || style === 'astra' || style === 'braid' || style === 'harbor' && false) {
    hairCap(list, hair); sideLocks(list, hair, .13, -0.032, .088);
    longBack(list, hair, style === 'longStreak' ? (st.hairStreak ?? hair) : hair, .27, .112);
    bangs(list, hair, 4, 1.780, -0.077, .07, .044, .35);
    if (style === 'longStreak' || style === 'viper') {
      place(list, ell(.03, 12, 10), st.hairStreak ?? shadeHex(hair, 1.35), [0.06, 1.70, -0.088], [0.05, 0, -0.08], [0.65, 2.4, 0.5]);
    }
    if (style === 'astra') {
      place(list, ell(.118, 20, 14), hair, [0, 1.775, 0.02], [0, 0, 0], [1.04, 0.72, 1.02]);
      place(list, new THREE.TorusGeometry(.115, .012, 8, 24), st.gold ?? 0xf2c14e, [0, 1.745, 0.01], [Math.PI / 2, 0, 0]);
    }
    if (style === 'braid') {
      for (let i = 0; i < 5; i++) place(list, ell(.034 - i * .002, 12, 10), hair, [0.035 + i * 0.008, 1.60 - i * .065, 0.125], [0.06, 0, 0], [1, 1.25, 1]);
    }
  } else if (style === 'twintails') {
    hairCap(list, hair); bangs(list, hair, 5, 1.782, -0.075, .07, .046, .4);
    for (const sx of [-1, 1]) {
      place(list, ell(.044, 14, 12), hair, [sx * .104, 1.735, 0.035], [0, 0, 0], [1.0, 1.0, 1.0]);
      place(list, capsule(.037, .23, 14), hair, [sx * .128, 1.60, 0.06], [0.12, 0, sx * 0.16], [1.0, 1.0, 0.8]);
      place(list, new THREE.TorusGeometry(.037, .011, 8, 18), accent, [sx * .109, 1.712, 0.045], [Math.PI / 2, 0, sx * 0.2]);
    }
    place(list, ell(.028, 10, 8), st.hairStreak ?? 0xffd23f, [-0.02, 1.76, -0.09], [0.1, 0, 0.2], [0.7, 2.3, 0.5]);
  } else if (style === 'spiky' || style === 'shortSpike' || style === 'shortSpiky' || style === 'miks' || style === 'veto' || style === 'tejo' || style === 'swept' || style === 'sweptShort' || style === 'fade' || style === 'chamber' || style === 'deadlock') {
    hairCap(list, hair);
    sideLocks(list, hair, style === 'chamber' ? .085 : .055, -0.020, .09);
    const big = style === 'spiky' || style === 'shortSpike' || style === 'shortSpiky' || style === 'miks';
    if (big) {
      const spikes = [[-.06, .05, .05], [0, .07, .055], [.06, .05, .06], [-.03, .055, -.01], [.035, .06, -.005]];
      for (const [x, y, r] of spikes) place(list, new THREE.ConeGeometry(r * .85, y * 2.6, 12), hair, [x, 1.80 + y * .55, 0.02], [-0.25 + (x > 0 ? .2 : -.2), 0, -x * 3.2], [1, 1, .82]);
    } else {
      // 后梳 / 短碎发
      place(list, ell(.09, 18, 12), hair, [0, 1.79, 0.02], [0.22, 0, 0], [0.95, 0.55, 1.05]);
      place(list, ell(.07, 16, 10), hair, [0.01, 1.79, -0.045], [0.45, 0, 0.08], [0.9, 0.42, 0.78]);
    }
    bangs(list, hair, 4, 1.776, -0.077, .07, .038, .35);
    if (style === 'tejo' || style === 'chamber' || style === 'veto') {
      place(list, ell(.032, 12, 10), st.hairStreak ?? shadeHex(hair, 1.4), [.045, 1.757, -0.083], [0.2, 0, -0.25], [0.55, 1.7, 0.45]);
    }
  } else if (style === 'bob') {
    hairCap(list, hair); sideLocks(list, hair, .105, -0.028, .092);
    //  bob：下巴长度内扣发尾
    for (const sx of [-1, 1]) place(list, ell(.042, 16, 12), hair, [sx * .092, 1.615, 0.004], [0.05, 0, sx * 0.18], [0.72, 1.35, 0.95]);
    bangs(list, hair, 5, 1.782, -0.076, .074, .048, .42);
    if (st.hairStreak) place(list, ell(.024, 10, 8), st.hairStreak, [.045, 1.70, -0.09], [0.05, 0, -0.1], [0.6, 2.1, 0.42]);
  } else if (style === 'longBangs') {
    hairCap(list, hair); sideLocks(list, hair, .14, -0.032, .09);
    longBack(list, hair, hair, .29, .11);
    bangs(list, hair, 6, 1.784, -0.078, .08, .058, .25);
    for (const sx of [-1, 1]) place(list, ell(.035, 12, 10), hair, [sx * .084, 1.625, -0.045], [0.06, 0, sx * 0.12], [0.7, 2.1, 0.75]);
  } else if (style === 'longStreakX') {
    hairCap(list, hair);
  } else if (style === 'short' || style === 'hair' || style === 'sweptShort') {
    hairCap(list, hair); sideLocks(list, hair, .05, -0.02, .09);
    bangs(list, hair, 4, 1.776, -0.077, .068, .036, .3);
  } else {
    // 兜底：短碎发
    hairCap(list, hair); sideLocks(list, hair, .06, -0.022, .089);
    bangs(list, hair, 4, 1.778, -0.077, .07, .038, .32);
  }

  // 胡须（立体）
  if (st.beard) {
    place(list, ell(.05, 16, 12), hair, [0, 1.59, -0.076], [0.25, 0, 0], [1.15, 0.6, 0.42]);
    for (const sx of [-1, 1]) place(list, ell(.022, 10, 8), hair, [sx * .052, 1.626, -0.072], [0, 0, 0], [0.9, 1.25, 0.6]);
  }
  void skin; void d;
}
function shadeHex(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); }

// ───────────────────────── 头部 ─────────────────────────
function buildHead(list, glow, faceMats, agentId, c, st, d) {
  const skin = st.skinOverride ?? c.skin;
  const hair = st.hairColor ?? c.hair;
  const accent = st.accent ?? c.accent;
  const style = st.hair;

  // 脖子 + 斜方肌过渡
  place(list, cyl(.047, .058, .13, 18), skin, [0, 1.495, 0.006]);
  place(list, ell(.068, 16, 10), skin, [0, 1.472, 0.006], [0, 0, 0], [1.45, .55, .9]);

  if (style === 'robot') {
    // K/O：圆润机械头盔 + 黑色面屏 + 发光目镜
    place(list, ell(.104, 22, 16), st.topColor ?? 0x3b4566, [0, 1.665, 0.004], [0, 0, 0], [0.94, 1.12, 1.0]);
    place(list, ell(.086, 18, 12), st.darkColor ?? 0x1c2030, [0, 1.655, -0.055], [0, 0, 0], [0.94, 0.72, 0.62]);
    place(glow, rbox(.125, .024, .012, .008), 0x4fc3ff, [0, 1.688, -0.116]);
    place(glow, rbox(.018, .036, .012, .006), 0x4fc3ff, [-.043, 1.688, -0.116]);
    place(glow, rbox(.018, .036, .012, .006), 0x4fc3ff, [.043, 1.688, -0.116]);
    place(list, rbox(.09, .036, .05, .014), 0x2a3352, [0, 1.6, -0.088]);
    for (const sx of [-1, 1]) {
      place(list, cyl(.034, .038, .05, 16), 0x4c5878, [sx * .102, 1.665, 0], [0, 0, Math.PI / 2]);
      place(list, new THREE.TorusGeometry(.024, .008, 8, 18), 0x8a93a6, [sx * .13, 1.665, 0], [0, Math.PI / 2, 0]);
      place(list, cyl(.011, .011, .08, 12), 0x8a93a6, [sx * .115, 1.77, 0.01], [0, 0, sx * .32]);
    }
    place(list, rbox(.05, .075, .09, .018), 0x4c5878, [0, 1.795, 0.018]);
    return;
  }

  if (style === 'omen') {
    // 幽影：兜帽包覆 + 黑暗面部 + 发光竖条
    place(list, ell(.133, 24, 18), st.cloakColor ?? 0x1b243b, [0, 1.69, 0.018], [0.04, 0, 0], [1.02, 1.12, 1.06]);
    place(list, ell(.092, 18, 14), 0x070b14, [0, 1.648, -0.072], [0, 0, 0], [0.86, 1.02, 0.55]);
    place(list, new THREE.TorusGeometry(.092, .016, 10, 28, Math.PI * 1.3), shadeHex(st.topColor ?? 0x232d4a, 1.15), [0, 1.655, -0.055], [0.15, 0, Math.PI * 1.85], [0.95, 1.1, 0.9]);
    for (const x of [-.032, 0, .032]) place(glow, rbox(.011, .042, .008, .004), 0x4fc3ff, [x, 1.668, -0.122]);
    return;
  }
  if (style === 'cypher') {
    // 零：宽檐帽 + 裹面布 + 蓝色发光目镜
    place(list, ell(.104, 22, 16), 0x2a2824, [0, 1.65, 0.01], [0, 0, 0], [0.94, 1.06, 1.0]);
    place(list, ell(.096, 20, 14), st.hat ?? 0xf0ede4, [0, 1.632, -0.03], [0, 0, 0], [0.93, 0.72, 0.78]);
    place(list, cyl(.172, .182, .022, 28), st.hat ?? 0xf0ede4, [0, 1.775, 0.006], [0.06, 0, 0]);
    place(list, cyl(.088, .106, .095, 24), st.hat ?? 0xf0ede4, [0, 1.828, 0.002], [0.06, 0, 0]);
    place(list, new THREE.TorusGeometry(.096, .012, 8, 24), accent, [0, 1.795, 0.002], [Math.PI / 2 + 0.05, 0, 0]);
    place(glow, rbox(.11, .026, .012, .008), 0x4fc3ff, [0, 1.672, -0.098]);
    place(list, ell(.088, 16, 10), 0x24262e, [0, 1.63, -0.046], [0, 0, 0], [0.92, 0.7, 0.62]);
    return;
  }
  if (style === 'vyseMask') {
    place(list, ell(.106, 24, 16), skin, [0, 1.665, 0], [0, 0, 0], [0.9, 1.1, 0.98]);
    place(list, ell(.102, 22, 14), st.maskColor ?? 0xcfc6e8, [0, 1.66, -0.012], [0, 0, 0], [0.9, 1.06, 0.94]);
    place(list, rbox(.108, .022, .014, .008), 0x201a2e, [0, 1.675, -0.102]);
    place(glow, rbox(.04, .012, .01, .005), 0xff5ad0, [-.03, 1.675, -0.108], [0, 0, 0.12]);
    place(glow, rbox(.04, .012, .01, .005), 0xff5ad0, [.03, 1.675, -0.108], [0, 0, -0.12]);
    place(list, ell(.052, 14, 10), st.maskColor ?? 0xcfc6e8, [0, 1.60, -0.075], [0.2, 0, 0], [1.0, 0.8, 0.5]);
    for (let i = -2; i <= 2; i++) {
      const len = i === 0 ? .19 : (Math.abs(i) === 1 ? .15 : .10);
      place(list, new THREE.ConeGeometry(.022, len, 12), st.maskColor ?? 0xcfc6e8, [i * .048, 1.795 + (Math.abs(i) < 2 ? .015 : 0), 0.005], [-0.08, 0, i * 0.32]);
    }
    place(list, new THREE.TorusGeometry(.098, .014, 8, 24), 0x8a7ab0, [0, 1.752, 0.008], [Math.PI / 2, 0, 0], [1, 0.96, 1]);
    return;
  }

  // ── 普通人类头型 ──
  place(list, ell(.106, 28, 20), skin, [0, 1.672, 0.004], [0, 0, 0], [0.90, 1.12, 0.97]);   // 颅骨
  place(list, ell(.07, 22, 14), skin, [0, 1.612, -0.016], [0, 0, 0], [0.92, 0.92, 1.0]);  // 下颌
  place(list, ell(.012, 12, 10), skin, [0, 1.654, -0.1], [0.2, 0, 0], [0.78, 1.15, 0.7]); // 鼻（小巧，不遮嘴唇）
  for (const sx of [-1, 1]) place(list, ell(.024, 12, 10), skin, [sx * .096, 1.66, 0.006], [0, 0, sx * 0.12], [0.42, 1.15, 0.82]);

  addFace(list, faceMats, agentId, st, c);
  buildHair(list, glow, st, c, d);
}

// ───────────────────────── 躯干与服装 ─────────────────────────
function buildTorso(list, glow, c, st, d) {
  const top = st.topColor ?? c.top;
  const accent = st.accent ?? c.accent;
  const inner = st.inner ?? c.dark;
  const trim = st.trim ?? 0xf0ede6;
  const pants = st.tights ? 0x15121c : (st.pantsColor ?? c.dark);
  const type = st.top;
  const SX = d.sx, SZ = d.sz * 0.68;

  // 骨盆（圆润旋转体）
  place(list, lathe([[0.0, .855], [.088, .862], [.132, .892], [.151, .95], [.145, 1.0], [.132, 1.045]], 24), pants, [0, 0, 0], [0, 0, 0], [SX, 1, SZ * 1.06]);

  // 衣身：收腰、挺胸、肩线自然收窄
  const torsoColor = ['robe', 'tech', 'suit', 'hoodie', 'corset'].includes(type) ? top : inner;
  const prof = [[.126, .985], [.129, 1.06], [.14, 1.16], [.161, 1.27], [.183, 1.355], [.191, 1.415], [.176, 1.462], [.098, 1.492]];
  place(list, lathe(prof, 26), torsoColor, [0, 0, 0], [0, 0, 0], [SX, 1, SZ]);

  if (type === 'jacket' || type === 'coat') {
    // 开襟外套：外壳从正面留出一条 V 形开口（缺口中心必须对准 -Z 正面），露出里面完整贴合的内搭衣身
    const open = type === 'coat' ? 0.62 : 0.42;
    const outer = [[.132, .985], [.142, 1.09], [.158, 1.24], [.182, 1.35], [.197, 1.43], [.183, 1.475], [.106, 1.5]];
    const shell = new THREE.LatheGeometry(outer.map(p => new THREE.Vector2(p[0] + .012, p[1])), 30, Math.PI + open, Math.PI * 2 - open * 2);
    place(list, shell, top, [0, 0, 0], [0, 0, 0], [SX, 1, SZ]);
    // 内搭领口（只留贴合脖子的一小圈，不再在胸口放黑色椭圆球）
    place(list, ell(.055, 16, 12), inner, [0, 1.452, -0.074], [0.12, 0, 0], [1.08, 0.78, 0.52]);
    // 翻领：沿开襟边缘两条贴体翻折
    for (const sx of [-1, 1]) {
      const lx = sx * Math.sin(open) * 0.138, lz = -Math.cos(open) * 0.132 - 0.004;
      place(list, capsule(.015, .12, 12), shadeHex(top, 1.03), [lx + sx * .012, 1.40, lz], [0.14, sx * 0.35, sx * 0.42], [1.05, 1, 0.58]);
    }
    // 金属拉链/门襟饰条（贴在露出的内搭正中）
    place(list, rbox(.012, .3, .012, .005), accent, [0, 1.255, -0.119], [0.05, 0, 0], [1, 1, 1]);
    // 胸袋/斜纹细节：外套两侧贴体小袋盖
    if (type === 'jacket') {
      for (const sx of [-1, 1]) place(list, rbox(.062, .018, .016, .006), shadeHex(top, .84), [sx * .108, 1.20, -0.071], [0.04, sx * .42, sx * .05]);
    }
    if (!st.crop) {
      // 下摆与衣尾
      place(list, new THREE.TorusGeometry(.142, .012, 8, 26), shadeHex(top, .82), [0, 1.0, 0], [Math.PI / 2, 0, 0], [SX, 1, SZ * 1.02]);
    }
    // 不死鸟：白色外套背后的橙色火焰徽记（跟随衣身表面）
    if (st.prop === 'flame') {
      place(list, ell(.045, 16, 12), accent, [0, 1.285, 0.126], [-0.04, 0, 0.22], [1, 2.05, 0.12]);
      place(list, ell(.030, 14, 10), accent, [0.022, 1.33, 0.127], [-0.04, 0, -0.55], [0.75, 1.55, 0.12]);
      place(list, ell(.022, 14, 10), 0xffc45a, [-0.008, 1.265, 0.130], [-0.04, 0, 0.25], [0.72, 1.6, 0.10]);
    }
    if (type === 'coat') {
      // 长风衣后摆（只包后半圈，前方敞开）
      const tail = cyl(.148, .185, .48, 28, true, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56);
      place(list, tail, top, [0, .735, 0.005], [0.015, 0, 0], [SX, 1, SZ * 1.16]);
      for (const sx of [-1, 1]) place(list, rbox(.085, .46, .022, .01), top, [sx * .118, .75, -0.03], [0.02, sx * .28, sx * .03], [1, 1, 1]);
    }
  } else if (type === 'armor') {
    // 胸甲：贴合胸腔的弧形甲片 + 腹部叠甲 + 发光饰条
    place(list, ell(.172, 22, 14), top, [0, 1.33, -0.032], [0.03, 0, 0], [1.0, 0.92, 0.72]);
    place(list, ell(.145, 20, 12), top, [0, 1.19, -0.03], [0.03, 0, 0], [1.0, 0.82, 0.68]);
    place(list, rbox(.22, .035, .03, .012), accent, [0, 1.385, -0.11], [0.12, 0, 0]);
    for (let i = 0; i < 2; i++) {
      place(list, new THREE.TorusGeometry(.131 - i * .008, .012, 8, 22, Math.PI * 0.9), shadeHex(top, .78), [0, 1.19 - i * .07, 0.005], [Math.PI / 2, 0, Math.PI * 1.05], [SX, 1, SZ]);
    }
    place(list, ell(.14, 18, 12), top, [0, 1.42, 0.03], [0, 0, 0], [1.18, .4, .78]);
  } else if (type === 'vest') {
    // 马甲：无袖外搭 + 内搭衬衫领口
    const shell = new THREE.LatheGeometry([[.128, 1.0], [.133, 1.1], [.147, 1.24], [.17, 1.35], [.181, 1.42], [.16, 1.465], [.10, 1.485]].map(p => new THREE.Vector2(p[0] + .014, p[1])), 26);
    place(list, shell, top, [0, 0, 0], [0, 0, 0], [SX, 1, SZ]);
    place(list, ell(.06, 16, 12), inner, [0, 1.43, -0.075], [0.1, 0, 0], [1.05, 0.85, 0.5]);
    place(list, rbox(.016, .33, .012, .006), accent, [0, 1.23, -0.127], [0.03, 0, 0]);
  } else if (type === 'robe') {
    // 贤者长袍：衣身 + 贴颈细交领 + 及踝袍摆（两侧开衩）+ 青色镶边
    for (const sx of [-1, 1]) place(list, capsule(.010, .14, 12), trim, [sx * .036, 1.398, -0.121], [0.10, sx * 0.18, sx * 0.36], [1.0, 1, 0.5]);
    place(list, new THREE.TorusGeometry(.032, .009, 8, 20), accent, [0, 1.462, -0.10], [0.22, 0, 0], [1, .9, .45]);
    const skirt = lathe([[.215, .30], [.205, .42], [.188, .58], [.162, .78], [.142, .96], [.132, 1.05]], 28);
    place(list, skirt, st.skirtColor ?? top, [0, 0, 0], [0, 0, 0], [SX * 1.02, 1, SZ * 1.15]);
    place(list, new THREE.TorusGeometry(.208, .016, 8, 28), accent, [0, .315, 0], [Math.PI / 2, 0, 0], [SX * 1.02, 1, SZ * 1.15]);
    // 腰带 + 青玉宝珠
    place(list, new THREE.TorusGeometry(.133, .02, 10, 28), trim, [0, 1.045, 0], [Math.PI / 2, 0, 0], [SX, 1, SZ * 1.04]);
    place(list, ell(.026, 12, 10), accent, [0, 1.035, -0.102], [0, 0, 0], [1, 1, .8]);
    place(list, rbox(.07, .06, .03, .014), trim, [.13, 1.015, 0.01], [0, 0, 0.1]);
    place(glow, ell(.042, 16, 12), accent, [.132, 1.01, 0.0]);
  } else if (type === 'suit') {
    // 紧身战斗服：胸腰省道 + 高领 + 拉链饰线
    place(list, new THREE.TorusGeometry(.056, .018, 10, 24), accent, [0, 1.497, 0.004], [Math.PI / 2, 0, 0]);
    place(list, rbox(.012, .4, .012, .006), accent, [0, 1.25, -0.121], [0.035, 0, 0]);
    for (const sx of [-1, 1]) place(list, capsule(.016, .17, 10), shadeHex(top, .8), [sx * .09, 1.25, -0.062], [0.05, sx * .35, 0]);
  } else if (type === 'hoodie') {
    // 连帽衫：后兜帽 + 抽绳 + 胸袋
    place(list, ell(.105, 20, 14), st.hood ?? top, [0, 1.495, 0.085], [0.3, 0, 0], [1.05, 0.62, 0.72]);
    for (const sx of [-1, 1]) place(list, capsule(.009, .13, 8), trim, [sx * .035, 1.36, -0.115], [0.06, 0, sx * 0.05]);
    place(list, ell(.075, 16, 10), shadeHex(top, .85), [0, 1.09, -0.112], [0.08, 0, 0], [1.0, 0.52, 0.28]);
  } else if (type === 'tech') {
    // 科技紧身衣：胸口能量核心 + 分段装甲纹
    place(glow, ell(.022, 14, 10), accent, [0, 1.35, -0.119], [0, 0, 0], [1.3, 1.3, 0.45]);
    place(list, new THREE.TorusGeometry(.036, .009, 8, 22), shadeHex(top, .7), [0, 1.35, -0.118], [0, 0, 0], [1, 1, .5]);
    place(list, rbox(.014, .31, .012, .006), shadeHex(accent, .7), [0, 1.16, -0.117], [0.03, 0, 0]);
  } else if (type === 'corset') {
    // 束腰胸衣：系带 + 分割线
    place(list, rbox(.012, .3, .012, .005), accent, [0, 1.27, -0.121], [0.035, 0, 0]);
    for (let i = 0; i < 4; i++) place(list, new THREE.TorusGeometry(.118 - i * .002, .006, 6, 20, Math.PI * .62), accent, [0, 1.14 + i * .07, 0], [Math.PI / 2, 0, Math.PI * 1.19], [SX, 1, SZ]);
  } else if (type === 'cloak') {
    // 斗篷：披肩 + 后摆
    const cowl = cyl(.10, .155, .16, 26, true, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9);
    place(list, cowl, st.cloakColor ?? top, [0, 1.43, 0.005], [0.06, 0, 0], [SX, 1, SZ * 1.05]);
    const back = cyl(.155, .215, .62, 28, true, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7);
    place(list, back, st.cloakColor ?? top, [0, .78, 0.015], [0.03, 0, 0], [SX, 1, SZ * 1.15]);
    place(list, new THREE.TorusGeometry(.072, .022, 10, 24), st.scarf ?? accent, [0, 1.49, 0.0], [Math.PI / 2, 0, 0], [1, 1, 1]);
    if (st.scarf) place(list, ell(.045, 14, 12), st.scarf, [0.02, 1.44, -0.09], [0.3, 0, 0.2], [1.1, 0.9, 0.5]);
  }

  // 高领 / 立领
  if (['jacket', 'coat', 'suit', 'corset', 'armor', 'tech'].includes(type) || st.collar === 'high' || st.collar === 'highBig' || st.collar === 'cowl') {
    if (type !== 'suit' && type !== 'cloak') {
      const collCol = st.collar === 'highBig' ? shadeHex(top, 1.12) : top;
      place(list, cyl(.067, .078, .058, 22, true), collCol, [0, 1.492, 0.006], [0.06, 0, 0], [1, 1, 0.92]);
    }
  }
  if (st.collar === 'scarf' || st.collar === 'fur') {
    const fc = st.fur ?? st.scarf ?? accent;
    place(list, new THREE.TorusGeometry(.072, .03, 12, 26), fc, [0, 1.497, 0.004], [Math.PI / 2 + 0.08, 0, 0], [1.05, 1.15, 1]);
    if (st.collar === 'scarf') place(list, ell(.04, 14, 10), fc, [0.05, 1.43, -0.095], [0.25, 0, 0.18], [0.9, 1.5, 0.55]);
  }
  if (st.collar === 'hoodDown' || st.collar === 'hood') {
    place(list, ell(.10, 18, 12), st.hood ?? top, [0, 1.49, 0.09], [0.35, 0, 0], [1.05, 0.55, 0.6]);
  }
  if (st.collar === 'cap') {
    place(list, cyl(.075, .068, .035, 20), st.beanie ?? accent, [0, 1.5, 0.01]);
  }
  if (st.collar === 'lapel' && (type === 'coat' || type === 'jacket')) { /* 翻领已建 */ }

  // 裙装（百褶裙 / 腰封）
  if (st.skirt === 'pleat') {
    const bot = st.prop === 'clove' ? .5 : .46;
    place(list, lathe([[.185, bot], [.17, bot + .08], [.152, .78], [.138, .95], [.132, 1.035]], 26), st.skirtColor ?? 0x1c1628, [0, 0, 0], [0, 0, 0], [SX, 1, SZ * 1.12]);
    place(list, new THREE.TorusGeometry(.148, .014, 8, 26), accent, [0, bot + .025, 0], [Math.PI / 2, 0, 0], [SX, 1, SZ * 1.12]);
  } else if (st.skirt === 'sash') {
    place(list, cyl(.148, .175, .42, 26, true, Math.PI / 2 + 0.55, Math.PI * 2 - 1.1), st.skirtColor ?? accent, [0, .78, 0.02], [0.02, 0, 0], [SX, 1, SZ * 1.05]);
    place(list, new THREE.TorusGeometry(.14, .017, 8, 26), st.gold ?? accent, [0, 1.04, 0], [Math.PI / 2, 0, 0], [SX, 1, SZ]);
  }

  // 腰带 + 战术挂包 + 专属腰挂道具
  const beltCol = 0x2a2520;
  place(list, new THREE.TorusGeometry(.131, .017, 10, 28), beltCol, [0, 1.038, 0], [Math.PI / 2, 0, 0], [SX, 1, SZ * 1.03]);
  place(list, rbox(.045, .036, .02, .009), st.gold ?? 0x8a7a58, [0, 1.038, -0.101]);
  // 腰侧小包（随机左右）
  const propSide = (st.prop === 'sova' || st.prop === 'raze' || st.prop === 'killjoy') ? -1 : 1;
  place(list, rbox(.055, .07, .04, .014), shadeHex(pants, .78), [propSide * .118, .985, -0.025], [0, propSide * .12, 0]);
  place(list, rbox(.052, .022, .042, .01), top, [propSide * .118, 1.01, -0.025], [0, propSide * .12, 0]);

  // 披风（猎枭）
  if (st.cape) {
    const cape = cyl(.16, .24, .62, 26, true, Math.PI / 2 + 0.55, Math.PI * 2 - 1.1);
    place(list, cape, st.cape, [0, 1.05, 0.045], [0.1, 0, 0], [SX, 1, SZ * 0.8]);
  }

  // 迷核/钛狐等带护腕挂件等已在手臂；维斯的胸甲纹
  void trim;
}

// ───────────────────────── 手臂 ─────────────────────────
function buildArm(list, glow, c, st, side, d) {
  const s = side, skin = c.skin;
  const top = st.topColor ?? c.top, accent = st.accent ?? c.accent;
  const sleeve = st.sleeve || 'long';
  const sleeveCol = st.sleeveColor ?? top;
  const robot = sleeve === 'robot', armored = sleeve === 'armor';
  const big = st.bigArms || (st.bigArmR && s === 1) || (st.bigArmLGlow && s === -1);
  const A = d.arm;

  if (robot) {
    place(list, ell(.078 * A, 18, 14), top, [0, -0.01, 0]);
    place(list, lathe([[.052 * A, -.24], [.06 * A, -.16], [.064 * A, -.06], [.05 * A, .015]], 16), 0x2e3650, [0, 0, 0]);
    place(list, ell(.054 * A, 16, 12), 0x1c2030, [0, -.27, 0]);
    place(list, rbox(.105 * A, .2, .11 * A, .03), top, [0, -.38, 0]);
    place(glow, rbox(.06 * A, .016, .012, .005), 0x4fc3ff, [0, -.37, -.056 * A]);
    place(list, rbox(.08 * A, .06, .085 * A, .022), 0x1c2030, [0, -.5, 0]);
    place(list, ell(.045 * A, 14, 10), 0x8a93a6, [0, -.56, -0.005], [0, 0, 0], [1, 1.15, .85]);
    return;
  }

  const shoulderR = .058 * A * (big ? 1.18 : 1) * (armored ? 1.12 : 1) * (st.build === 'heavy' ? 1.06 : 1);
  const shoulderCol = sleeve === 'none' ? skin : (armored ? top : sleeveCol);
  // 肩
  place(list, ell(shoulderR, 20, 14), shoulderCol, [s * 0.006, -0.004, 0], [0, 0, s * 0.1], [1.02, 0.95, 0.96]);
  if (armored || big) {
    // 弧面肩甲片
    place(list, ell(shoulderR * 1.18, 20, 12), top, [-s * 0.008, 0.022, 0], [0, 0, s * 0.2], [1.02, 0.72, 1.02]);
    place(list, new THREE.TorusGeometry(shoulderR * 0.94, .011, 8, 22, Math.PI * 1.1), accent, [-s * .005, 0.004, 0], [Math.PI / 2, 0, Math.PI * (s > 0 ? 0.95 : 0.95) + s * 0.05], [1, 1, 1]);
  }
  // 上臂
  const upperCol = sleeve === 'none' ? skin : sleeveCol;
  place(list, lathe([[.047 * A, -.275], [.055 * A, -.21], [.059 * A, -.13], [.06 * A, -.05], [.054 * A, .018]], 18), upperCol, [0, 0, 0]);
  place(list, ell(.056 * A, 16, 12), upperCol, [0, -.27, 0]);
  // 前臂
  if (sleeve === 'short') {
    place(list, lathe([[.038 * A, -.5], [.05 * A, -.42], [.055 * A, -.34], [.054 * A, -.28]], 16), skin, [0, 0, 0]);
  } else if (sleeve === 'none') {
    place(list, lathe([[.037 * A, -.5], [.048 * A, -.42], [.054 * A, -.32], [.052 * A, -.27]], 16), skin, [0, 0, 0]);
  } else {
    place(list, lathe([[.042 * A, -.5], [.051 * A, -.42], [.057 * A, -.33], [.054 * A, -.27]], 16), sleeveCol, [0, 0, 0]);
  }
  if (armored) {
    // 臂甲片 + 发光条
    place(list, ell(.061 * A, 16, 12), top, [0, -.39, 0], [0, 0, 0], [1.0, 1.75, 1.0]);
    place(glow, rbox(.016, .12 * A, .01, .005), accent, [0, -.39, -.058 * A]);
  }
  // 护腕 / 袖口
  const cuffCol = sleeve === 'none' || sleeve === 'short' ? accent : shadeHex(sleeveCol, .76);
  if (sleeve === 'none' || sleeve === 'short') {
    place(list, new THREE.TorusGeometry(.044 * A, .011, 8, 20), accent, [0, -.345, 0], [Math.PI / 2, 0, 0]);
  } else {
    place(list, cyl(.045 * A, .041 * A, .045, 18), cuffCol, [0, -.485, 0]);
  }
  // 手（手套） + 拇指
  const gloveCol = st.glove ?? 0x363b43;
  place(list, ell(.042 * A, 16, 12), gloveCol, [0, -.55, -0.004], [0.1, 0, 0], [0.95, 1.25, 0.82]);
  place(list, ell(.018 * A, 10, 8), gloveCol, [-s * .03 * A, -.535, -0.022], [0.3, 0, s * .5], [0.9, 1.35, 0.9]);
  // 手指关节
  place(list, ell(.039 * A, 14, 10), gloveCol, [0, -.594, -0.008], [0.2, 0, 0], [0.95, 0.55, 0.86]);

  // 专属手臂配件
  if (st.bracer === 'left' && s === -1) {
    place(list, cyl(.056 * A, .054 * A, .075, 18), 0x2e3540, [0, -.42, 0]);
    place(glow, rbox(.03, .016, .012, .005), 0xf2a13a, [0, -.42, -.056 * A]);
  }
  if (st.prop === 'harbor' && s === -1) {
    place(list, new THREE.TorusGeometry(.05 * A, .016, 8, 22), 0xd6b06a, [0, -.38, 0], [Math.PI / 2, 0, 0]);
  }
  if (st.prop === 'neon' && s !== 0) {
    place(glow, rbox(.014, .16 * A, .014, .006), 0xffd23f, [s * .048 * A, -.2, -.01]);
  }
  if (st.bigArmLGlow && s === -1) {
    place(glow, ell(.06 * A, 18, 14), 0x4fd0ff, [0, -.42, 0], [0, 0, 0], [1, 1.8, 1]);
  }
}

// ───────────────────────── 腿 / 靴 ─────────────────────────
function buildLeg(list, glow, c, st, side, d) {
  const skin = c.skin, accent = st.accent ?? c.accent, top = st.topColor ?? c.top;
  const robot = st.build === 'robot';
  const L = d.leg;
  const tights = !!st.tights;
  const pantsCol = tights ? 0x18141c : (st.pantsColor ?? c.dark);
  const bootCol = st.boots ?? 0x2a2c30;

  if (robot) {
    place(list, lathe([[.055 * L, -.42], [.072 * L, -.32], [.088 * L, -.18], [.085 * L, -.04], [.068 * L, .015]], 18), 0x2e3650, [0, 0, 0]);
    place(list, ell(.058 * L, 16, 12), 0x1c2030, [0, -.42, 0]);
    place(list, rbox(.105 * L, .3, .11 * L, .03), st.topColor ?? 0x3b4566, [0, -.58, 0]);
    place(glow, rbox(.075 * L, .018, .012, .005), 0x4fc3ff, [0, -.44, -.056 * L]);
    place(list, rbox(.1 * L, .09, .25, .03), 0x1c2030, [0, -.855, -0.05]);
    place(list, rbox(.108 * L, .03, .26, .012), 0x0f1217, [0, -.9, -0.05]);
    return;
  }

  // 大腿（上粗下细，圆润贴体）
  place(list, lathe([[.062 * L, -.43], [.069 * L, -.36], [.082 * L, -.24], [.094 * L, -.1], [.089 * L, .0], [.07 * L, .022]], 20), pantsCol, [0, 0, 0], [0, 0, 0], [1, 1, 0.96]);
  // 膝盖
  place(list, ell(.064 * L, 18, 12), pantsCol, [0, -.425, -0.008], [0, 0, 0], [0.96, 1.05, 1.02]);
  // 小腿（腓肠肌鼓起 → 脚踝收细）
  const calfCol = tights ? 0x15121c : pantsCol;
  place(list, lathe([[.043 * L, -.83], [.052 * L, -.76], [.066 * L, -.66], [.068 * L, -.57], [.059 * L, -.47], [.054 * L, -.42]], 20), calfCol, [0, 0, 0], [0, 0, 0], [1, 1, 0.95]);
  // 裤脚/靴筒
  place(list, lathe([[.052 * L, -.84], [.056 * L, -.78], [.059 * L, -.74], [.057 * L, -.71]], 18), bootCol, [0, 0, 0]);
  place(list, new THREE.TorusGeometry(.053 * L, .011, 8, 22), shadeHex(bootCol, .7), [0, -.725, 0], [Math.PI / 2, 0, 0]);
  if (tights) place(list, new THREE.TorusGeometry(.048 * L, .008, 8, 20), accent, [0, -.79, 0], [Math.PI / 2, 0, 0]);
  // 鞋面 + 鞋头 + 鞋跟 + 鞋底
  place(list, ell(.052 * L, 18, 12), bootCol, [0, -.868, -0.032], [0.08, 0, 0], [0.96, 0.78, 1.55]);
  place(list, ell(.051 * L, 18, 12), bootCol, [0, -.88, -0.098], [0, 0, 0], [0.98, 0.72, 1.15]);
  place(list, ell(.046 * L, 16, 10), shadeHex(bootCol, .72), [0, -.89, 0.028], [0, 0, 0], [0.95, 0.82, 0.8]);
  place(list, rbox(.1 * L, .028, .245, .012), 0x14161a, [0, -.918, -0.045]);
  if (st.prop === 'neon' || st.prop === 'jett' || st.prop === 'raze') {
    place(list, ell(.05 * L, 16, 12), st.prop === 'neon' ? accent : shadeHex(pantsCol, .78), [0, -.425, -0.045], [0.1, 0, 0], [1.0, 1.1, 0.72]);
    if (st.prop === 'neon') place(glow, rbox(.04, .014, .012, .005), 0x9fe8ff, [0, -.425, -.09]);
  }
  if (st.build === 'heavy' || st.prop === 'sova' || st.prop === 'deadlock') {
    place(list, new THREE.TorusGeometry(.086 * L, .013, 8, 22), accent, [0, -.17, 0], [Math.PI / 2, 0, 0], [1, 1, .96]);
    place(list, rbox(.07, .05, .035, .012), shadeHex(pantsCol, .72), [side * .078 * L, -.17, 0], [0, 0, side * .1]);
  }
  void skin; void top;
}

/**
 * @param {string} agentId
 * @param {{team?:string, env?:THREE.Texture}} opts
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
    pantsColor: prof.pants ?? colors.dark, skinOverride: colors.skin, hairColor: colors.hair,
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
  const glowMat = glowMaterial(env);
  const faceMats = [];

  // 躯干 + 头 + 发型 + 服装
  const torsoList = [], torsoGlow = [];
  buildTorso(torsoList, torsoGlow, colors, style, d);
  buildHead(torsoList, torsoGlow, faceMats, agentId, colors, style, d);
  const torsoMesh = partMesh(torsoList, bodyMat, 0.0075);
  if (torsoMesh) rig.add(torsoMesh);
  // 面部贴图弧片（普通材质带 map，独立网格）
  const faceGroup = new THREE.Group(); faceGroup.name = 'face';
  if (faceMats.length) {
    // addFace 把 mesh 塞进了 torsoList 末尾，partMesh→merge 会跳过非 BufferGeometry，这里单独取出重建
    for (const fm of faceMats) {
      const geo = new THREE.CylinderGeometry(0.1105, 0.1105 * 0.985, 0.212, 28, 4, true, Math.PI - 0.66, 1.32);
      const mesh = new THREE.Mesh(geo, fm);
      mesh.position.set(0, 1.668, -0.006); mesh.scale.set(0.90, 1, 0.985); mesh.renderOrder = 3;
      faceGroup.add(mesh);
    }
  }
  rig.add(faceGroup);
  const torsoGlowMesh = partMesh(torsoGlow, glowMat, 0);
  if (torsoGlowMesh) rig.add(torsoGlowMesh);

  // 手臂
  const armL = new THREE.Group(); armL.position.set(-d.shoulderX, d.shoulderY, 0);
  const armR = new THREE.Group(); armR.position.set(d.shoulderX, d.shoulderY, 0);
  const lL = [], gL = [], lR = [], gR = [];
  buildArm(lL, gL, colors, style, -1, d); buildArm(lR, gR, colors, style, +1, d);
  const armLMesh = partMesh(lL, armMat, 0.007); const armRMesh = partMesh(lR, armMat, 0.007);
  if (armLMesh) armL.add(armLMesh); if (armRMesh) armR.add(armRMesh);
  const armGlowL = partMesh(gL, glowMat, 0); if (armGlowL) armL.add(armGlowL);
  const armGlowR = partMesh(gR, glowMat, 0); if (armGlowR) armR.add(armGlowR);
  rig.add(armL, armR);

  // 腿
  const legL = new THREE.Group(); legL.position.set(-0.09 * d.sx, 0.93, 0);
  const legR = new THREE.Group(); legR.position.set(0.09 * d.sx, 0.93, 0);
  const lLegL = [], gLL = [], lLegR = [], gLR = [];
  buildLeg(lLegL, gLL, colors, style, -1, d); buildLeg(lLegR, gLR, colors, style, +1, d);
  const legLMesh = partMesh(lLegL, legMat, 0.007); const legRMesh = partMesh(lLegR, legMat, 0.007);
  if (legLMesh) legL.add(legLMesh); if (legRMesh) legR.add(legRMesh);
  const legGlowL = partMesh(gLL, glowMat, 0); if (legGlowL) legL.add(legGlowL);
  const legGlowR = partMesh(gLR, glowMat, 0); if (legGlowR) legR.add(legGlowR);
  rig.add(legL, legR);

  // 武器
  const gunPivot = new THREE.Group();
  let gunMesh = buildGun('classic');
  gunPivot.add(gunMesh);
  gunPivot.position.set(0.15, 1.305, -0.255);
  gunPivot.rotation.set(0.08, 0, 0);
  gunPivot.scale.setScalar(0.9);
  rig.add(gunPivot);

  const coreMat = new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0 });
  const ringMat = new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.41, 30), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.025; ring.visible = false;
  root.add(ring);

  // S16.67：有官方照搬 GLB 的特工（捷风/不死鸟/贤者/猎枭）异步替换为官方 TP 模型，程序化模型留作兜底
  let official = null, disposed = false, officialStarted = false;
  const state = {
    walk: 0, aim: 0, crouch: 0, death: 0, flash: 0, weaponId: 'classic', dead: false,
    plantArm: 0, defuseArm: 0,
  };
  // S16.68：支持 opts.lazyOfficial（展示页 30 人只给当前分组里出现的特工加载官方 GLB，避免一进页面就解 4 个模型卡死）
  function ensureOfficial() {
    if (!supportsOfficialModel(agent.id) || officialStarted || disposed) return;
    officialStarted = true;
    loadOfficialAvatar(agent.id, { env }).then(h => {
      if (disposed || !h) return;
      official = h;
      rig.visible = false;
      root.add(h.wrap);
      h.setWeapon(state.weaponId);
    }).catch(e => { console.warn('[official-model] 初始化失败，保留程序化模型', agent.id, e); });
  }
  if (!opts.lazyOfficial) ensureOfficial();

  // S16.78：第三人称挥刀（官方 FP_Melee 手臂动画重定向；官方模型未就绪时静默跳过）
  function playMelee(heavy = false, combo = 0) {
    if (official && official.playMelee) return official.playMelee(heavy, combo);
    return false;
  }
  function poseMelee(heavy = false, combo = 0, u = 0) {
    if (official && official.poseMelee) return official.poseMelee(heavy, combo, u);
    return false;
  }

  function setWeapon(weaponId) {
    if (weaponId === state.weaponId && gunMesh.parent) return;
    state.weaponId = weaponId;
    if (official) official.setWeapon(weaponId);
    const ng = buildGun(weaponId);
    gunPivot.remove(gunMesh);
    // 枪模几何/材质为全局缓存共享，不 dispose（销毁会把着色器程序也释放掉导致下次换枪重编译卡顿）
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
    const gunVis = alive && o.gunVisible !== false;
    if (gunPivot.visible !== gunVis) gunPivot.visible = gunVis;
    state.walk += dt * (4.5 + speed * 7.5) * (speed > 0.04 ? 1 : 0);
    const kLerp = Math.min(1, dt * 12);
    state.aim += ((aiming ? 1 : 0) - state.aim) * kLerp;
    state.crouch += (((planting || defusing || o.crouched) ? 1 : 0) - state.crouch) * kLerp;
    state.death += ((alive ? 0 : 1) - state.death) * Math.min(1, dt * 7.5);
    root.rotation.y = o.yaw || 0;
    root.position.set(o.x || 0, (o.y || 0), o.z || 0);

    if (official) {
      state.time = (state.time || 0) + dt;
      official.update(dt, {
        crouch: state.crouch, death: state.death, speed, pitch: o.pitch || 0,
        yaw: o.yaw || 0, hitFlash: o.hitFlash || 0, alive, gunVisible: alive && o.gunVisible !== false, deathVariant: o.deathVariant || 0,
        planting, defusing, aiming, firing: !!o.firing, time: state.time,
        // S16.77 官方 8 向移动/开火/换弹状态
        vx: o.vx || 0, vz: o.vz || 0, moveSpeed: o.moveSpeed || 0,
        air: !!o.air, vy: o.vy || 0, reloading: !!o.reloading, crouched: !!o.crouched,
      });
      ring.visible = false; ringMat.opacity = 0; coreMat.opacity = 0;
      bodyMat.emissive.setRGB(0, 0, 0); armMat.emissive.setRGB(0, 0, 0); legMat.emissive.setRGB(0, 0, 0);
      return;
    }

    const crouch = state.crouch, death = state.death;
    const swing = Math.sin(state.walk) * 0.58 * speed;
    const kneel = crouch * 1.05;
    legL.rotation.x = swing * (1 - crouch) - kneel;
    legR.rotation.x = -swing * (1 - crouch) - kneel;
    legL.rotation.z = 0.035 + crouch * 0.16;
    legR.rotation.z = -0.035 - crouch * 0.16;
    rig.position.y = -crouch * 0.30 - death * 0.1;
    rig.rotation.x = death * 1.42 + crouch * 0.2 - (o.lean || 0);

    const readyBase = (alive && o.gunVisible !== false) ? 0.82 : 0;
    const aL = Math.max(state.aim, readyBase), ch = crouch;
    const armAimR = 1.28 + (o.pitch || 0) * 0.5;
    const armAimL = 1.24 + (o.pitch || 0) * 0.45;
    const idleR = -swing * 0.5 + 0.1, idleL = swing * 0.5 + 0.1;
    const targetR = aL * armAimR + ch * (1 - aL) * 1.3 + (1 - aL) * (1 - ch) * idleR;
    const targetL = aL * armAimL + ch * (1 - aL) * 1.2 + (1 - aL) * (1 - ch) * idleL;
    armR.rotation.x += (targetR - armR.rotation.x) * Math.min(1, dt * 14);
    armL.rotation.x += (targetL - armL.rotation.x) * Math.min(1, dt * 14);
    armR.rotation.z = -0.10 - aL * 0.22 - ch * 0.1;
    armL.rotation.z = 0.10 + aL * 0.22 + ch * 0.1;

    const stow = Math.max(ch, death);
    const gx = 0.15 * (1 - aL) + 0.02 * aL - stow * 0.08;
    const gy = 1.30 + aL * 0.0 - stow * 0.5;
    const gz = -0.24 - aL * 0.36 - stow * 0.04;
    gunPivot.position.x += (gx - gunPivot.position.x) * Math.min(1, dt * 14);
    gunPivot.position.y += (gy - gunPivot.position.y) * Math.min(1, dt * 14);
    gunPivot.position.z += (gz - gunPivot.position.z) * Math.min(1, dt * 14);
    const wantRotX = (o.pitch || 0) * aL + 0.1 - ch * 0.4;
    gunPivot.rotation.x += (wantRotX - gunPivot.rotation.x) * Math.min(1, dt * 16);
    gunPivot.rotation.z = -0.06 * aL;

    state.flash = Math.max(0, state.flash - dt * 5.5);
    const fl = Math.max(state.flash, o.hitFlash > 0 ? Math.min(1, o.hitFlash * 1.4) : 0);
    const em = fl > 0.01 ? 0.55 * fl : 0;
    bodyMat.emissive.setRGB(em, em * 0.22, em * 0.18);
    armMat.emissive.setRGB(em, em * 0.22, em * 0.18);
    legMat.emissive.setRGB(em, em * 0.22, em * 0.18);

    const pulse = 0.86 + Math.sin(state.walk * 0.7 + 1.3) * 0.08;
    glowMat.opacity = 0.5 * pulse * (1 - death * 0.7);
    ringMat.opacity = (o.ringOpacity != null ? o.ringOpacity : 0) * (1 - death);
    ring.visible = false;
    coreMat.opacity = 0.95 * (1 - death * 0.8);
  }

  function dispose() {
    disposed = true;
    if (official) { official.dispose(); official = null; }
    root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    bodyMat.dispose(); armMat.dispose(); legMat.dispose(); glowMat.dispose(); coreMat.dispose(); ringMat.dispose();
    faceMats.forEach(m => m.dispose());
    // gunMesh 几何/材质共享缓存，不随单个特工销毁
  }

  return { root, rig, update, dispose, setWeapon, playMelee, poseMelee, ensureOfficial, state, colors, agentId: agent.id, profile: prof, get officialDebug() { return official ? { state: official.state, meleeClips: official.meleeClips } : null; } };
}