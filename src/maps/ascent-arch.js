// 亚海悬城建筑美术包装 —— 严格按 docs/开发计划.md 待办清单与 docs/refs 实机参考图落位：
//   · 圆顶大教堂（m_asite_basilica.jpg / m_asite_basilica2.jpg / m_asite_wide.jpg）：A 包点东侧，石柱立面 + 中央拱门木门 + 三角山花 + 铜绿穹顶
//   · 钟楼（m_spawn_wide.jpg）：攻方重生点望向漂浮岛天际线中央偏右的高耸钟楼尖塔
//   · 拱门立面（m_arch_stairs.jpg）：守方重生点 → A 花园台阶顶端的石拱门与暖光壁灯
//   · 屋顶（m_asite_aerial.jpg / m_asite_heaven_sk.jpg / m_spawn_wide.jpg）：A 点东侧、攻方重生点两侧与钟楼下方赤陶瓦坡屋顶
//   · 吊灯（提示词_v4 §地图主题：欧式石造小镇、窄巷、吊灯、运河）：B 船屋木梁下的铁艺吊灯
//   · 运河水面（m_bsite_early.jpg）：B 部署区干涸运河底的低水位水面与木板桥面
// S16.16：所有实体几何体同步登记贴合视觉的 AABB 碰撞体（带门洞的拱墙按左右墩+门楣三块登记，保留通行门洞）；
// 贴花平面/圆盘/细铁饰环不单独登记，由背后实体承接；不改变现有地形高度。
import * as THREE from 'three';
import { toon, addOutline } from '../render/toon.js?v=65909318';

let _roofTex = null;
function roofTexture() {
  if (_roofTex !== null) return _roofTex;
  if (typeof document === 'undefined') { _roofTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a85f49'; ctx.fillRect(0, 0, 128, 128);
  // 赤陶筒瓦：一排排半圆瓦片，深缝 + 高光
  const rows = 8, cols = 6;
  for (let r = 0; r < rows; r++) {
    const y = r * 16;
    for (let c = -1; c < cols; c++) {
      const x = c * 24 + (r % 2) * 12;
      const g = ctx.createLinearGradient(x, 0, x + 24, 0);
      g.addColorStop(0, '#7a3f31'); g.addColorStop(0.35, '#c97c5f'); g.addColorStop(0.7, '#b86a50'); g.addColorStop(1, '#6d372b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 16); ctx.lineTo(x + 2, y + 5); ctx.quadraticCurveTo(x + 12, y - 5, x + 22, y + 5); ctx.lineTo(x + 22, y + 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(50,24,18,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,205,180,0.28)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 12, y + 1); ctx.lineTo(x + 12, y + 15); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(45,22,16,0.35)'; ctx.fillRect(0, y + 14, 128, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.65, 0.65); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  _roofTex = t; return t;
}

let _brickTex = null;
function brickTexture() {
  if (_brickTex !== null) return _brickTex;
  if (typeof document === 'undefined') { _brickTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  // 灰缝底色
  ctx.fillStyle = '#8d7d6c'; ctx.fillRect(0, 0, 256, 256);
  // 错缝红砖：6 皮 × 4 块（贴图 repeat 2.4 配合 archWallGeo 的 0.28 UV 缩放 → 约 6cm 皮高、30cm 砖长）
  const rows = 6, cols = 4, rh = 256 / rows, cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const y = r * rh, off = (r % 2) * cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off;
      const t = ((r * 7 + c * 13 + 128) % 9) - 4;
      ctx.fillStyle = `rgb(${168 + t * 3},${88 + t * 2},${64 + t * 2})`;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      // 受光上沿 / 背光下沿 + 风化斑
      ctx.fillStyle = 'rgba(255,210,180,0.22)'; ctx.fillRect(x + 2, y + 2, cw - 4, 2.5);
      ctx.fillStyle = 'rgba(46,22,16,0.28)'; ctx.fillRect(x + 2, y + rh - 4.5, cw - 4, 2.5);
      ctx.fillStyle = 'rgba(40,20,14,0.16)'; ctx.fillRect(x + cw - 5, y + 3, 2.5, rh - 6);
      for (let k = 0; k < 2; k++) {
        const px = x + 8 + ((r * 31 + c * 17 + k * 47) % (cw - 18)), py = y + 7 + ((r * 19 + c * 29 + k * 23) % (rh - 14));
        ctx.fillStyle = 'rgba(60,30,20,0.16)'; ctx.fillRect(px, py, 5, 3);
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 2.4); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  _brickTex = t; return t;
}

let _boatPlankTex = null;
function boatPlankTexture() {
  if (_boatPlankTex !== null) return _boatPlankTex;
  if (typeof document === 'undefined') { _boatPlankTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  // 官方 B 船屋顶（9HVGJ3HKvh 俯视）：褪色浅灰米色木板/锌板条，沿屋脊方向铺设
  const cols = 8, cw = 256 / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const t = ((i * 37 + 11) % 13) - 6;
    c.fillStyle = `rgb(${193 + t * 2},${181 + t * 2},${166 + t * 2})`;
    c.fillRect(x, 0, cw, 256);
    // 板缝 / 受光边 / 木纹噪点
    c.fillStyle = 'rgba(84,73,62,0.42)'; c.fillRect(x, 0, 2.2, 256);
    c.fillStyle = 'rgba(255,246,232,0.26)'; c.fillRect(x + 2.2, 0, 2.4, 256);
    for (let k = 0; k < 5; k++) {
      const yy = (i * 53 + k * 67) % 256;
      c.fillStyle = 'rgba(110,96,80,0.18)'; c.fillRect(x + 5, yy, cw - 8, 2);
    }
    for (let k = 0; k < 9; k++) {
      const yy = (i * 31 + k * 29 + 7) % 256, xx = x + 5 + ((i * 7 + k * 11) % (cw - 10));
      c.fillStyle = 'rgba(255,250,240,0.10)'; c.fillRect(xx, yy, 3, 18);
    }
  }
  // 局部做旧雨痕
  for (let i = 0; i < 7; i++) {
    const px = (i * 41 + 23) % 256, py = (i * 89 + 17) % 256, r = 18 + (i * 13) % 26;
    const g = c.createRadialGradient(px, py, 1, px, py, r);
    g.addColorStop(0, 'rgba(96,82,68,0.18)'); g.addColorStop(1, 'rgba(96,82,68,0)');
    c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.36, 0.36); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  _boatPlankTex = t; return t;
}

let _stoneTex = null, _woodTex = null;
function stoneTexture() {
  if (_stoneTex !== null) return _stoneTex;
  if (typeof document === 'undefined') { _stoneTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ededed'; ctx.fillRect(0, 0, 96, 128);
  // 4 层错缝方石：每层 3 块，灰缝 + 受光上沿 + 轻微风化斑
  const rows = 4, rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh, off = (r % 2) * 16;
    for (let c = -1; c < 3; c++) {
      const x = c * 32 + off;
      const shade = 224 + ((r * 7 + c * 13 + 96) % 17) - 8;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x + 1, y + 1, 30, rh - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 1, y + 1, 30, 2);
      ctx.fillStyle = 'rgba(70,64,78,0.25)'; ctx.fillRect(x + 1, y + rh - 3, 30, 2);
    }
    ctx.strokeStyle = 'rgba(74,68,84,0.42)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(96, y); ctx.stroke();
    for (let c = 0; c < 2; c++) {
      const x = c * 32 + off;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rh); ctx.stroke();
    }
  }
  // 噪点风化
  for (let i = 0; i < 220; i++) {
    const x = (i * 37) % 96, y = (i * 53) % 128;
    ctx.fillStyle = `rgba(${i % 2 ? 90 : 255},${i % 2 ? 84 : 255},${i % 2 ? 96 : 255},0.035)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  _stoneTex = t; return t;
}
function woodTexture() {
  if (_woodTex !== null) return _woodTex;
  if (typeof document === 'undefined') { _woodTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = `rgba(60,45,30,${0.06 + (i % 3) * 0.035})`;
    ctx.lineWidth = 0.6 + (i % 3) * 0.4;
    ctx.beginPath();
    const y = i * 3.6;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(18, y + ((i * 5) % 7) - 3, 40, y - ((i * 3) % 5) + 2, 64, y + 0.5);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  _woodTex = t; return t;
}
let _waterTex = null;
function waterTexture() {
  if (_waterTex !== null) return _waterTex;
  if (typeof document === 'undefined') { _waterTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#1c3942'); g.addColorStop(0.5, '#244851'); g.addColorStop(1, '#18333c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  // 水波高光与暗纹
  for (let i = 0; i < 26; i++) {
    const y0 = (i * 19 + 7) % 128, x0 = (i * 31) % 128;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(180,225,225,0.22)' : 'rgba(10,30,38,0.28)';
    ctx.lineWidth = i % 3 === 0 ? 1.4 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x0 - 20, y0);
    ctx.bezierCurveTo(x0, y0 - 6, x0 + 14, y0 + 6, x0 + 34, y0 - 1);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const x = (i * 43) % 128, y = (i * 29) % 128;
    ctx.fillStyle = 'rgba(200,240,235,0.16)';
    ctx.beginPath(); ctx.ellipse(x, y, 5 + (i % 4) * 2, 0.9, 0, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3.2, 3.2); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  _waterTex = t; return t;
}
function scaleBoxUV(geo, w, h, d, meters) {
  const uv = geo.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const horiz = (f < 2) ? d : w;
    const vert = (f < 2 || f >= 4) ? h : d;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * horiz / meters, uv.getY(i) * vert / meters);
    }
  }
  uv.needsUpdate = true;
}
function scaleGeoUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true; return geo;
}

function stdHex(c, k) { return new THREE.Color(c).multiplyScalar(k).getHex(); }

function addMesh(root, geo, mat, outline = 0, cast = true) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  if (outline > 0) addOutline(mesh, { thickness: outline });
  root.add(mesh);
  return mesh;
}
function boxMesh(root, mat, w, h, d, x, y, z, outline = 0, rot = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (mat.map && mat.userData.uvMeters) scaleBoxUV(geo, w, h, d, mat.userData.uvMeters);
  if (rot) { geo.rotateX(rot.x || 0); geo.rotateY(rot.y || 0); geo.rotateZ(rot.z || 0); }
  const m = addMesh(root, geo, mat, outline);
  m.position.set(x, y, z);
  return m;
}
function cylMesh(root, mat, rTop, rBot, h, x, y, z, seg = 16, outline = 0) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  if (mat.map && mat.userData.uvMeters) {
    const m = mat.userData.uvMeters, rr = Math.max(rTop, rBot) * Math.PI * 2;
    scaleGeoUV(geo, Math.max(1, Math.round(rr / m)), Math.max(1, h / m));
  }
  const m = addMesh(root, geo, mat, outline);
  m.position.set(x, y, z);
  return m;
}

// 带圆拱洞的墙板：局部 X 宽、Y 高、+Z 挤出
function archWallGeo(width, height, openW, springH, depth) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(width / 2, height); s.lineTo(-width / 2, height); s.closePath();
  const r = openW / 2;
  const h = new THREE.Path();
  h.moveTo(-r, 0); h.lineTo(-r, springH);
  h.absarc(0, springH, r, Math.PI, 0, true);
  h.lineTo(r, 0); h.closePath();
  s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 });
  g.userData.archWall = { width, height, openW, springH, depth };
  return scaleGeoUV(g, 0.28, 0.28);
}

// 实心三角/梯形山花或拱券填板
function archInfilledPanelGeo(width, height, springH, depth) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(width / 2, springH); s.lineTo(-width / 2, springH); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 });
}

function gableRoof(root, roofMat, ridgeMat, x, y, z, along, length, width, peak) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0); shape.lineTo(width / 2, 0); shape.lineTo(0, peak); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  const mesh = addMesh(root, geo, roofMat, 0.05);
  mesh.position.set(x, y, z);
  mesh.rotation.y = along === 'x' ? Math.PI / 2 : 0;
  // 屋脊瓦 + 檐口木条
  if (along === 'x') {
    boxMesh(root, ridgeMat, length + 0.2, 0.16, 0.22, x, y + peak + 0.05, z, 0.02);
    boxMesh(root, ridgeMat, length + 0.1, 0.12, width + 0.16, x, y - 0.04, z, 0.02);
  } else {
    boxMesh(root, ridgeMat, 0.22, 0.16, length + 0.2, x, y + peak + 0.05, z, 0.02);
    boxMesh(root, ridgeMat, width + 0.16, 0.12, length + 0.1, x, y - 0.04, z, 0.02);
  }
  return mesh;
}

function windowFrame(root, mat, darkMat, x, y, z, w, h, face, arch = false) {
  // face: 'x+' / 'x-' / 'z+' / 'z-' 表示窗面朝向
  const g = new THREE.Group(); g.position.set(x, y, z);
  if (face === 'x+') g.rotation.y = Math.PI / 2;
  else if (face === 'x-') g.rotation.y = -Math.PI / 2;
  else if (face === 'z-') g.rotation.y = Math.PI;
  root.add(g);
  boxMesh(g, mat, w + 0.24, h + 0.24, 0.1, 0, 0, 0.02, 0.015);
  boxMesh(g, darkMat, w, h, 0.12, 0, 0, 0.05, 0);
  if (arch) {
    const half = new THREE.CylinderGeometry(w / 2, w / 2, 0.12, 16, 1, false, 0, Math.PI);
    // 上半圆窗楣（圆柱切半，旋转后弧面朝上）
    const m = addMesh(g, half, mat, 0.015);
    m.rotation.set(Math.PI / 2, 0, 0);
    m.scale.set(1.14, 1, 0.66);
    m.position.set(0, h / 2, 0.02);
  }
  // 十字窗棂
  boxMesh(g, mat, 0.05, h, 0.04, 0, 0, 0.11, 0);
  boxMesh(g, mat, w, 0.05, 0.04, 0, 0, 0.11, 0);
  return g;
}

function wallLantern(root, mats, x, y, z, face) {
  // 按 m_arch_stairs.jpg 实机壁灯：铁艺墙板 + 悬臂 + 六角灯罩 + 暖光灯泡
  const g = new THREE.Group(); g.position.set(x, y, z);
  if (face === 'x+') g.rotation.y = Math.PI / 2;
  else if (face === 'x-') g.rotation.y = -Math.PI / 2;
  else if (face === 'z+') g.rotation.y = Math.PI;
  root.add(g);
  boxMesh(g, mats.iron, 0.24, 0.42, 0.06, 0, 0, 0.03, 0.015);
  boxMesh(g, mats.iron, 0.07, 0.07, 0.34, 0, 0.04, -0.16, 0.012);
  boxMesh(g, mats.iron, 0.28, 0.06, 0.28, 0, 0.32, -0.31, 0.015);
  cylMesh(g, mats.iron, 0.13, 0.09, 0.08, 0, 0.26, -0.31, 8, 0.012);
  boxMesh(g, mats.glow, 0.18, 0.28, 0.18, 0, 0.10, -0.31, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxMesh(g, mats.iron, 0.03, 0.32, 0.03, sx * 0.10, 0.10, -0.31 + sz * 0.10, 0);
  boxMesh(g, mats.iron, 0.22, 0.04, 0.22, 0, -0.06, -0.31, 0.01);
  const pl = new THREE.PointLight(0xffcf8e, 0.85, 7.5, 2);
  pl.position.set(0, 0.1, -0.48); g.add(pl);
  return g;
}

export function buildAscentArchitecture(group, def, meta, ctx = {}) {
  const root = new THREE.Group();
  root.name = 'ascent-architecture';
  group.add(root);
  const colliders = Array.isArray(ctx.colliders) ? ctx.colliders : null;

  const roofMap = roofTexture(), stoneMap = stoneTexture(), woodMap = woodTexture(), waterMap = waterTexture();
  const pbr = ctx.pbrMaterial || null;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.78, metalness: o.metalness ?? 0.03, ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.emissiveIntensity ?? 1 } : {}) });
  const sm = (c, meters = 3.5) => {
    const m = pbr ? pbr('stone', c, 'mediterranean') : std(c, { map: stoneMap || null, roughness: 0.82 });
    m.userData.uvMeters = meters; return m;
  };
  const wm = (c, meters = 1.4) => {
    const m = pbr ? pbr('wood', c, 'mediterranean') : std(c, { map: woodMap || null, roughness: 0.68 });
    m.userData.uvMeters = meters; return m;
  };
  // S16.48：大面立面改用 smooth stucco（wall）而不是 2×6 砌块石材贴图，
  // 否则广场住宅整面墙都是一块块粗缝石砖（低模方格观感的主因）；石材只留给雕像/檐口等小构件。
  const pm = (c, meters = 3.4) => {
    const m = pbr ? pbr('wall', c, 'mediterranean') : std(c, { map: stoneMap || null, roughness: 0.86 });
    m.userData.uvMeters = meters; return m;
  };
  // S16.31：官方亚海悬城是暖奶油石 + 赤陶橙的意大利山城，旧配色偏紫灰（截图整面墙发薰衣草色）已按实机参考校正
  const brickMap = brickTexture();
  const boatPlankMap = boatPlankTexture();
  const mats = {
    brick: new THREE.MeshStandardMaterial({ color: brickMap ? 0xffffff : 0xa85a44, map: brickMap || null, roughness: 0.92, metalness: 0.01 }),
    boatRoof: new THREE.MeshStandardMaterial({ color: boatPlankMap ? 0xffffff : 0xc1b5a6, map: boatPlankMap || null, roughness: 0.88, metalness: 0.04 }),
    stone: pm(0xd9bd92, 3.4), stoneLight: pm(0xe8d0a6, 3.6), stoneDark: sm(0xa98860),
    trim: sm(0xf2dcb2, 2.4), cream: pm(0xe4cfae, 3.2), orange: pm(0xc8794f, 3.2), bluePlaster: pm(0x8588c2, 3.2),
    roof: std(0xc07255, { map: roofMap || null, roughness: 0.78, metalness: 0.02 }),
    roofDark: std(0x864d38, { roughness: 0.82 }),
    wood: wm(0x5d4431), woodDark: wm(0x3a2a20),
    bronze: std(0x8a744c, { roughness: 0.38, metalness: 0.72 }),
    gold: std(0xc9a65c, { roughness: 0.32, metalness: 0.78 }),
    dome: std(0x6f9891, { roughness: 0.56, metalness: 0.28 }),
    domeDark: std(0x4b716c, { roughness: 0.6, metalness: 0.24 }),
    glass: std(0x3a2e22, { roughness: 0.2, metalness: 0.3 }),
    iron: std(0x24272d, { roughness: 0.42, metalness: 0.72 }),
    glow: std(0xffd79a, { emissive: 0xffa63e, emissiveIntensity: 1.7, roughness: 0.5 }),
    water: new THREE.MeshStandardMaterial({ color: 0xffffff, map: waterMap || null, transparent: true, opacity: 0.93, roughness: 0.12, metalness: 0.32, envMapIntensity: 1.15 }),
    planks: wm(0x8a6a49, 1.1),
  };

  // 城外大地基底（漂浮岛台地）：避免墙外建筑底部露出虚空/天空
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 200), std(0x8a8d7d, { roughness: 0.94, metalness: 0.0 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.28, 0); ground.receiveShadow = true;
    root.add(ground);
    // 基底上的暖色石板广场纹理带，呼应欧式石造小镇地面
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(150, 160), std(0x9b927f, { roughness: 0.9, metalness: 0.0 }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, -0.26, 0); plaza.receiveShadow = true;
    root.add(plaza);
  }

  // ════════════════════════════════════════════════════════════
  // 1) A 包点东侧：圆顶大教堂（依据 m_asite_basilica.jpg / m_asite_basilica2.jpg / m_asite_wide.jpg）
  //    世界坐标：A 包点地面 +3.2；边界 x=48；立面朝西（-x），中轴 z=-19（A 点中心偏北）
  // ════════════════════════════════════════════════════════════
  {
    const bx = 46.7, bz = -19, by = 3.2;
    // 主殿与大穹顶鼓座
    boxMesh(root, mats.stone, 12.4, 15.6, 26, bx + 6.1, by + 7.8, bz, 0.07);
    boxMesh(root, mats.stone, 12.4, by + 2.0, 26, bx + 6.1, (by - 2.0) / 2, bz, 0.07);
    // 两翼侧殿（略低）+ 赤陶坡屋顶
    for (const s of [-1, 1]) {
      const wz = bz + s * 16.2;
      boxMesh(root, mats.stoneLight, 10.5, 11.4, 6.2, bx + 5.6, by + 5.7, wz, 0.06);
      boxMesh(root, mats.stone, 10.5, by + 2.0, 6.2, bx + 5.6, (by - 2.0) / 2, wz, 0.06);
      gableRoof(root, mats.roof, mats.roofDark, bx + 5.6, by + 11.4, wz, 'x', 10.8, 6.6, 2.1);
      // 侧翼拱窗
      windowFrame(root, mats.trim, mats.glass, bx + 0.25, by + 7.6, wz, 1.15, 2.4, 'x-', true);
    }
    // 正立面：带中央大拱洞的石墙板（朝西）
    {
      const geo = archWallGeo(26.8, 14.6, 5.4, 6.4, 0.95);
      const mesh = addMesh(root, geo, mats.stoneLight, 0.06);
      mesh.position.set(bx - 0.62, by, bz);
      mesh.rotation.y = -Math.PI / 2;
      // 门洞内：深色木门 + 半圆拱楣
      boxMesh(root, mats.woodDark, 0.28, 6.3, 5.0, bx - 1.2, by + 3.15, bz, 0.03);
      const lun = new THREE.Mesh(new THREE.CircleGeometry(2.45, 24, 0, Math.PI), mats.glass);
      lun.rotation.y = -Math.PI / 2; lun.position.set(bx - 1.36, by + 6.4, bz); root.add(lun);
      // 双扇门板与金属饰条
      for (const s of [-1, 1]) {
        boxMesh(root, mats.wood, 0.09, 5.7, 2.25, bx - 1.37, by + 2.95, bz + s * 1.2, 0.02);
        boxMesh(root, mats.bronze, 0.05, 4.9, 0.08, bx - 1.42, by + 2.95, bz, 0);
        for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
          boxMesh(root, mats.woodDark, 0.04, 1.15, 0.72, bx - 1.43, by + 2.95 + sy * 1.35, bz + s * 1.2 + sz * 0.52, 0);
          boxMesh(root, mats.bronze, 0.05, 0.08, 0.78, bx - 1.46, by + 2.95 + sy * 1.35 + 0.6, bz + s * 1.2 + sz * 0.52, 0);
        }
        // 门环
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16), mats.gold);
        ring.rotation.y = Math.PI / 2; ring.position.set(bx - 1.49, by + 3.1, bz + s * 0.45); root.add(ring);
      }
    }
    // S16.33 巴洛克立面装饰：金色拱券 + 拱心石 + 横向石线脚 + 柱间浮雕嵌板/金环圆章
    {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.52, 0.16, 8, 28, Math.PI), mats.gold);
      ring.rotation.y = Math.PI / 2; ring.position.set(bx - 1.46, by + 6.4, bz); root.add(ring);
      boxMesh(root, mats.gold, 0.28, 0.62, 0.50, bx - 1.48, by + 9.02, bz, 0.03);
      boxMesh(root, mats.trim, 0.26, 0.22, 23.0, bx - 0.84, by + 2.20, bz, 0.04);
      boxMesh(root, mats.trim, 0.24, 0.20, 23.0, bx - 0.84, by + 7.48, bz, 0.04);
      for (const dz of [-9.5, -5.7, 5.7, 9.5]) {
        // 窗下浅浮雕嵌板 + 金盾徽
        boxMesh(root, mats.trim, 0.16, 1.25, 1.55, bx - 0.77, by + 3.08, bz + dz, 0.04);
        const sh = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), mats.gold);
        sh.rotation.y = -Math.PI / 2; sh.position.set(bx - 0.86, by + 3.08, bz + dz); root.add(sh);
        // 窗上金环圆章
        const med = new THREE.Mesh(new THREE.CircleGeometry(0.50, 20), mats.stoneLight);
        med.rotation.y = -Math.PI / 2; med.position.set(bx - 0.86, by + 8.18, bz + dz); root.add(med);
        const mr = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.07, 8, 20), mats.gold);
        mr.rotation.y = Math.PI / 2; mr.position.set(bx - 0.88, by + 8.18, bz + dz); root.add(mr);
      }
    }
    // 六根科林斯式石柱（中拱两侧对称），柱础/柱身/柱头/金环
    for (const dz of [-11.4, -7.6, -3.8, 3.8, 7.6, 11.4]) {
      const cx = bx - 2.65, cz = bz + dz;
      boxMesh(root, mats.stone, 1.45, 0.65, 1.45, cx, by + 0.33, cz, 0.04);
      cylMesh(root, mats.stoneLight, 0.50, 0.58, 9.2, cx, by + 0.65 + 4.6, cz, 18, 0.045);
      cylMesh(root, mats.stone, 0.72, 0.52, 0.42, cx, by + 9.92, cz, 18, 0.03);
      boxMesh(root, mats.stoneLight, 1.5, 0.42, 1.5, cx, by + 10.25, cz, 0.035);
      for (const sy of [0.78, 9.82]) {
        const tor = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.085, 8, 18), mats.bronze);
        tor.rotation.x = Math.PI / 2; tor.position.set(cx, by + sy, cz); root.add(tor);
      }
      // 柱头卷涡装饰
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const vol = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mats.trim);
        vol.position.set(cx + sx * 0.58, by + 10.02, cz + sz * 0.58); root.add(vol);
      }
    }
    // 壁龛拱窗（柱间）
    for (const dz of [-9.5, -5.7, 5.7, 9.5]) {
      windowFrame(root, mats.trim, mats.glass, bx - 0.62, by + 4.3, bz + dz, 1.1, 2.9, 'x-', true);
    }
    // 檐部：额枋 + 齿饰 + 挑檐
    boxMesh(root, mats.stone, 3.2, 1.45, 27.4, bx - 1.85, by + 11.68, bz, 0.05);
    boxMesh(root, mats.stoneLight, 3.7, 0.42, 28.6, bx - 2.0, by + 12.55, bz, 0.05);
    for (let i = -13; i <= 13; i++) {
      boxMesh(root, mats.trim, 0.32, 0.26, 0.42, bx - 3.78, by + 12.05, bz + i * 0.95, 0);
    }
    // 三角山花
    {
      const s = new THREE.Shape();
      s.moveTo(-7.4, 0); s.lineTo(7.4, 0); s.lineTo(0, 3.1); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: false });
      const mesh = addMesh(root, geo, mats.stoneLight, 0.05);
      mesh.position.set(bx - 3.95, by + 12.8, bz); mesh.rotation.y = -Math.PI / 2;
      // 山花内圆形浮雕
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), mats.stone);
      disc.rotation.y = -Math.PI / 2; disc.position.set(bx - 4.03, by + 14.0, bz); root.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.09, 8, 24), mats.gold);
      ring.rotation.y = Math.PI / 2; ring.position.set(bx - 4.06, by + 14.0, bz); root.add(ring);
    }
    // 穹顶：鼓座 + 铜绿半球 + 经线肋条 + 采光亭 + 十字尖顶
    const dx = bx + 6.9, dz0 = bz, domeBase = by + 15.6;
    cylMesh(root, mats.stoneLight, 4.9, 5.1, 4.1, dx, domeBase + 2.05, dz0, 24, 0.05);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      boxMesh(root, mats.trim, 0.34, 3.9, 0.34, dx + Math.sin(a) * 5.0, domeBase + 2.05, dz0 + Math.cos(a) * 5.0, 0);
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.15, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.dome);
    dome.position.set(dx, domeBase + 4.1, dz0); dome.castShadow = true; addOutline(dome, { thickness: 0.06 }); root.add(dome);
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.12, 6, 26, Math.PI), mats.domeDark);
      rib.position.set(dx, domeBase + 4.1, dz0); rib.rotation.y = i / 8 * Math.PI;
      root.add(rib);
    }
    cylMesh(root, mats.trim, 1.25, 1.45, 1.7, dx, domeBase + 4.1 + 5.15 + 0.5, dz0, 16, 0.04);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(1.35, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.dome);
    cup.position.set(dx, domeBase + 4.1 + 5.15 + 1.35, dz0); cup.castShadow = true; root.add(cup);
    cylMesh(root, mats.gold, 0.08, 0.12, 1.5, dx, domeBase + 4.1 + 5.15 + 3.4, dz0, 8, 0.02);
    const cross1 = boxMesh(root, mats.gold, 0.16, 0.95, 0.16, dx, domeBase + 4.1 + 5.15 + 4.3, dz0, 0.02);
    const cross2 = boxMesh(root, mats.gold, 0.6, 0.14, 0.14, dx, domeBase + 4.1 + 5.15 + 4.45, dz0, 0.02);
    cross1.castShadow = cross2.castShadow = false;
    // 立面两盏参考图中的壁灯（m_asite_basilica2.jpg）
    wallLantern(root, mats, bx - 3.2, by + 6.8, bz - 4.9, 'x-');
    wallLantern(root, mats, bx - 3.2, by + 6.8, bz + 4.9, 'x-');
  }

  // 2) 钟楼已移除：旧版测试图的浮空岛背景与远山钟楼不属于现版端瓦亚海悬城出生点（对照官方 JHJyW9TUNW：出生点正前方只有咖啡吧与街屋，屋顶上方无孤立钟楼/浮空房屋）

  // ════════════════════════════════════════════════════════════
  // 3) 守方重生点 → A 花园：石拱门立面（m_arch_stairs.jpg）
  //    网格 x59..68, 拱门在花园北边界 z=-33；楼梯从 +1.6 上到 +5.4
  // ════════════════════════════════════════════════════════════
  {
    const gx = 16.0, gz = -33.1, gy = 1.6;
    const geo = archWallGeo(12.6, 9.2, 5.8, 4.35, 0.85);
    const wall = addMesh(root, geo, mats.cream, 0.055);
    wall.position.set(gx, gy, gz);
    // 拱券石框 + 两侧壁柱
    const archRing = new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.24, 8, 28, Math.PI), mats.trim);
    archRing.position.set(gx, gy + 4.35, gz - 0.06); root.add(archRing);
    for (const s of [-1, 1]) {
      boxMesh(root, mats.trim, 0.46, 4.35, 0.32, gx + s * 3.02, gy + 2.175, gz - 0.02, 0.025);
      boxMesh(root, mats.trim, 1.0, 0.35, 1.0, gx + s * 3.02, gy + 0.18, gz, 0.03);
      wallLantern(root, mats, gx + s * 4.15, gy + 4.9, gz - 0.05, 'z-');
    }
    // 顶部挑檐与齿饰
    boxMesh(root, mats.trim, 13.2, 0.38, 1.15, gx, gy + 9.35, gz, 0.04);
    for (let i = -6; i <= 6; i++) boxMesh(root, mats.stoneLight, 0.42, 0.22, 0.3, gx + i * 1.0, gy + 9.05, gz - 0.1, 0);
    // 门洞上方半圆填板（与墙面同色的拱腹线脚）
    const tympanum = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24, 0, Math.PI), mats.stoneLight);
    tympanum.position.set(gx, gy + 4.35, gz + 0.86); root.add(tympanum);
  }

  // ════════════════════════════════════════════════════════════
  // 4) B 部署区：运河水面 + 木板桥 + 船屋拱门立面与屋顶 + 铁艺吊灯
  //    B 点网格 x7..24,y19..35（世界 x -41..-24, z -33..-17），地面 0m
  // ════════════════════════════════════════════════════════════
  {
    // 官方亚海悬城 B 点是干涸运河底 + 局部潮湿水洼，不是整片水池（旧版整块蓝色水面像泳池）
    // 干地 + 局部小水洼（不再整片铺透明水面）
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x33434a, transparent: true, opacity: 0.48, roughness: 0.16, metalness: 0.18, envMapIntensity: 0.7, depthWrite: false });
    for (const [px, pz, rx, rz, rot] of [[-37.4, -29.0, 2.6, 1.1, 0.4], [-28.2, -21.2, 2.1, 0.9, -0.5], [-34.3, -18.8, 1.7, 0.8, 0.2], [-26.0, -30.5, 1.5, 0.7, 0.8]]) {
      const pud = new THREE.Mesh(new THREE.CircleGeometry(1, 18), puddleMat);
      pud.rotation.x = -Math.PI / 2; pud.rotation.z = rot; pud.scale.set(rx, rz, 1); pud.position.set(px, 0.022, pz);
      pud.receiveShadow = true; root.add(pud);
    }
    // 木栈桥面（参考图 B 点中央木板）
    for (let i = 0; i < 10; i++) {
      boxMesh(root, mats.planks, 2.8, 0.07, 0.5, -32.2, 0.095, -29.2 + i * 0.78, 0.015);
    }
    boxMesh(root, mats.woodDark, 0.16, 0.14, 8.2, -33.62, 0.13, -25.7, 0.02);
    boxMesh(root, mats.woodDark, 0.16, 0.14, 8.2, -30.78, 0.13, -25.7, 0.02);
    // 船屋（网格 x1..6,y20..32 → 世界 x -47..-42, z -32..-20）：东侧连拱立面 + 赤陶屋顶
    const bhx = -41.05, bhz = -26;
    {
      // S16.37：对照官方 B 点实机（febbE6kwBx / d2USQEh20V）——船屋正面是红砖立面 + 小尺度石砌拱门洞，
      // 旧版整面灰奶油大拱墙板 + 粗石柱像纪念堂，已改为红砖墙板 + 细石拱券/细石压顶。
      for (const zc of [bhz - 3.0, bhz + 3.0]) {
        const wall = addMesh(root, archWallGeo(5.9, 5.8, 3.5, 2.7, 0.7), mats.brick, 0.05);
        wall.position.set(bhx, 0, zc); wall.rotation.y = -Math.PI / 2;
        // 拱券石框（浅奶油石，比砖墙略凸出）
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.13, 8, 24, Math.PI), mats.trim);
        ring.rotation.y = Math.PI / 2; ring.position.set(bhx + 0.05, 2.7, zc); root.add(ring);
        for (const s2 of [-1, 1]) boxMesh(root, mats.trim, 0.18, 2.7, 0.22, bhx + 0.07, 1.35, zc + s2 * 1.82, 0.02);
        // 拱顶石
        boxMesh(root, mats.trim, 0.24, 0.42, 0.3, bhx + 0.09, 4.82, zc, 0.02);
      }
      // 两拱之间的砖壁石隅柱（贴墙薄柱，不再用 0.6m 粗石柱）+ 石压顶檐口
      boxMesh(root, mats.trim, 0.24, 5.8, 0.38, bhx + 0.05, 2.9, bhz, 0.03);
      for (const s2 of [-1, 1]) boxMesh(root, mats.trim, 0.24, 5.8, 0.34, bhx + 0.05, 2.9, bhz + s2 * 5.82, 0.03);
      boxMesh(root, mats.trim, 0.42, 0.36, 12.5, bhx + 0.1, 5.94, bhz, 0.035);
      // S16.44：对照官方 B 点俯视 9HVGJ3HKvh，船屋顶是褪色浅灰米色木板/锌板条坡顶 + 外露深木椽，不是赤陶瓦
      gableRoof(root, mats.boatRoof, mats.woodDark, bhx - 2.3, 5.8, bhz, 'z', 13.4, 6.4, 2.1);
      {
        const rcx = bhx - 2.3, rcy = 5.8, rcz = bhz, rw = 6.4, rp = 2.1;
        const slopeAng = Math.atan2(rp, rw / 2), slopeLen = Math.hypot(rw / 2, rp) + 0.12;
        for (const sz of [-5.6, -2.8, 0, 2.8, 5.6]) for (const sd of [-1, 1]) {
          boxMesh(root, mats.woodDark, slopeLen, 0.09, 0.16, rcx + sd * rw / 4, rcy + rp / 2 + 0.07, rcz + sz, 0, { z: sd > 0 ? -slopeAng : slopeAng });
        }
        // 檐口封檐板（浅木色，沿两条长檐）
        for (const sd of [-1, 1]) boxMesh(root, mats.wood, 0.14, 0.16, 13.5, rcx + sd * (rw / 2 + 0.03), rcy - 0.02, rcz, 0.02);
      }
      // 船屋内部：只保留后墙、两侧墙与暗色木梁天花，让拱洞真正通透
      boxMesh(root, mats.stone, 0.4, 5.8, 12.6, -47.1, 2.9, bhz, 0.05);
      boxMesh(root, mats.stone, 5.6, 5.8, 0.4, -44.4, 2.9, bhz - 6.2, 0.05);
      boxMesh(root, mats.stone, 5.6, 5.8, 0.4, -44.4, 2.9, bhz + 6.2, 0.05);
      boxMesh(root, mats.woodDark, 5.9, 0.24, 12.6, bhx - 2.55, 5.68, bhz, 0.03);
      for (const bz2 of [-30.5, -26.0, -21.5]) boxMesh(root, mats.wood, 0.26, 0.2, 5.4, bhx - 2.55, 5.48, bz2, 0.02);
      // 船屋内部石砌拱腹阴影层，增强进深感
      boxMesh(root, mats.stoneDark, 3.6, 0.12, 12.2, -45.2, 0.01, bhz, 0);
    }
    // 铁艺吊灯：船屋木梁下（提示词_v4「吊灯」），链长垂到约 3.1m，从 B 点拱门外可见
    {
      const cx = -44.4, cy = 5.6, cz = -23.0;
      boxMesh(root, mats.woodDark, 5.6, 0.26, 0.32, cx, cy + 0.05, cz, 0.03);
      cylMesh(root, mats.iron, 0.035, 0.035, 2.28, cx, cy - 1.1, cz, 8, 0.02);
      // 顶部装饰盘与吊环
      cylMesh(root, mats.bronze, 0.18, 0.24, 0.12, cx, cy - 0.14, cz, 12, 0.02);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 8, 24), mats.iron);
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, cy - 2.26, cz); root.add(ring);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), mats.bronze);
      hub.position.set(cx, cy - 2.26, cz); root.add(hub);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const ax = Math.cos(a), az = Math.sin(a);
        boxMesh(root, mats.iron, 0.82, 0.05, 0.05, cx + ax * 0.54, cy - 2.3, cz + az * 0.54, 0, { y: -a });
        // 卷曲副臂
        boxMesh(root, mats.iron, 0.34, 0.04, 0.04, cx + ax * 0.36, cy - 2.46, cz + az * 0.36, 0, { y: -a, z: 0.55 });
        boxMesh(root, mats.bronze, 0.18, 0.07, 0.18, cx + ax * 0.94, cy - 2.25, cz + az * 0.94, 0);
        cylMesh(root, mats.trim, 0.06, 0.07, 0.24, cx + ax * 0.94, cy - 2.11, cz + az * 0.94, 10, 0);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mats.glow);
        bulb.position.set(cx + ax * 0.94, cy - 1.93, cz + az * 0.94); root.add(bulb);
      }
      const pl = new THREE.PointLight(0xffc57a, 1.25, 13, 2);
      pl.position.set(cx, cy - 1.85, cz); root.add(pl);
    }
  }

  // ════════════════════════════════════════════════════════════
  // 5) 攻方重生点左侧街屋（对照官方 JHJyW9TUNW / Beebom 出生点：BAR 左侧不是矮蓝盒，
  //    而是与其同高的暖橙/奶油石砌三层街屋：石基座、石砌门窗套、木百叶、赤陶坡顶、烟囱与壁灯）
  // ════════════════════════════════════════════════════════════
  {
    const zc = 22.8, depth = 4.0, zf = zc + depth / 2;
    const shutterMat = std(0x4e5a47, { roughness: 0.86 });
    const shutterDark = std(0x3c4638, { roughness: 0.88 });
    const doorWood = std(0x4a3a2b, { roughness: 0.75 });

    // 带木百叶/石窗套/窗台的窗；grille=true 时底层加铁栅栏，arch=true 时拱顶
    const shutteredWindow = (wx, wy, ww, wh, { arch = false, grille = false, shutters = true } = {}) => {
      windowFrame(root, mats.trim, mats.glass, wx, wy, zf + 0.01, ww, wh, 'z+', arch);
      boxMesh(root, mats.trim, ww + 0.42, 0.16, 0.34, wx, wy - wh / 2 - 0.20, zf + 0.12, 0.025);
      if (shutters) {
        for (const sx of [-1, 1]) {
          const cx = wx + sx * (ww / 2 + 0.34);
          boxMesh(root, shutterMat, 0.34, wh + 0.10, 0.07, cx, wy + 0.02, zf + 0.055, 0.02);
          for (let k = 0; k < 5; k++) {
            boxMesh(root, shutterDark, 0.27, 0.045, 0.025, cx, wy - wh / 2 + 0.22 + k * (wh - 0.34) / 4, zf + 0.095, 0);
          }
        }
      }
      if (grille) {
        for (let k = -2; k <= 2; k++) boxMesh(root, mats.iron, 0.035, wh * 0.92, 0.035, wx + k * ww * 0.18, wy, zf + 0.14, 0);
        boxMesh(root, mats.iron, ww + 0.08, 0.045, 0.04, wx, wy, zf + 0.15, 0);
      }
    };

    const streetHouse = (o) => {
      const { cx, w, h, mat, roofH, rows = [4.95, 7.15], cols = [-0.26, 0.26], doorX = null, doorW = 1.25, doorH = 2.35, lamps = [] } = o;
      // 墙体 + 石基座
      boxMesh(root, mat, w, h, depth, cx, h / 2, zc, 0.06);
      boxMesh(root, mats.stoneDark, w + 0.10, 1.15, depth + 0.10, cx, 0.575, zc, 0.04);
      boxMesh(root, mats.trim, w + 0.16, 0.22, 0.26, cx, 1.18, zf + 0.06, 0.03);
      // 楼层腰线 + 顶部檐口
      for (const cy of o.courses || [3.55, h - 0.28]) {
        boxMesh(root, mats.trim, w + 0.14, 0.20, 0.22, cx, cy, zf + 0.05, 0.03);
      }
      // 转角隅石
      for (const sx of [-1, 1]) {
        for (let k = 0; k < Math.floor((h - 0.9) / 0.78); k++) {
          const qw = k % 2 ? 0.42 : 0.56;
          const qx = cx + sx * (w / 2 - qw / 2 + 0.02);
          boxMesh(root, mats.trim, qw, 0.46, 0.13, qx, 0.78 + k * 0.76, zf + 0.045, 0.02);
        }
      }
      // 赤陶屋顶 + 屋脊 + 烟囱
      gableRoof(root, mats.roof, mats.roofDark, cx, h, zc, 'x', w + 0.55, depth + 0.85, roofH);
      const chn = o.chimneys || [-w * 0.28, w * 0.26];
      for (const chx of chn) {
        const cxp = cx + chx, cyp = h + roofH * 0.58;
        boxMesh(root, mats.brick, 0.58, 1.25, 0.58, cxp, cyp + 0.25, zc - 0.3, 0.03);
        boxMesh(root, mats.trim, 0.74, 0.16, 0.74, cxp, cyp + 0.92, zc - 0.3, 0.025);
      }
      // 窗列
      for (const wy of rows) {
        for (const c of cols) {
          const wx = cx + c * w;
          // 顶层/中间层窗高略收，保证不顶到檐口
          const wh = Math.min(1.72, (h - wy - 0.45) * 1.45);
          shutteredWindow(wx, wy, 0.92, Math.max(1.35, wh), { arch: o.archWindows !== false });
        }
      }
      // 底层：窗 + 拱门
      if (o.groundWindows !== false) {
        for (const c of cols) {
          if (doorX !== null && Math.abs((cx + c * w) - doorX) < 1.55) continue;
          shutteredWindow(cx + c * w, 2.25, 0.86, 1.25, { arch: false, grille: true, shutters: false });
        }
      }
      if (doorX !== null) {
        windowFrame(root, mats.trim, doorWood, doorX, 0.16 + doorH / 2, zf + 0.012, doorW, doorH, 'z+', true);
        // 门套石墩 + 门槛台阶 + 门楣
        for (const sx of [-1, 1]) boxMesh(root, mats.trim, 0.26, doorH + 0.25, 0.32, doorX + sx * (doorW / 2 + 0.16), (doorH + 0.25) / 2 + 0.12, zf + 0.10, 0.03);
        boxMesh(root, mats.stoneDark, doorW + 0.8, 0.14, 0.55, doorX, 0.07, zf + 0.26, 0.03);
        boxMesh(root, mats.trim, doorW + 0.95, 0.22, 0.34, doorX, 0.16 + doorH + 0.26, zf + 0.12, 0.03);
        // 木门分缝与门把
        boxMesh(root, mats.woodDark, 0.055, doorH * 0.9, 0.04, doorX, 0.16 + doorH / 2, zf + 0.075, 0);
        boxMesh(root, mats.bronze, 0.09, 0.09, 0.07, doorX + 0.18, 1.25, zf + 0.09, 0.02);
      }
      // 壁灯
      for (const [lx, ly] of lamps) wallLantern(root, mats, cx + lx, ly, zf + 0.02, 'z+');
    };

    // A）最左：奶油石砌楼（顶部小阁楼窗）
    streetHouse({
      cx: -38.0, w: 6.0, h: 8.3, mat: mats.cream, roofH: 2.0,
      rows: [4.45, 6.75], cols: [-0.25, 0.25],
      groundWindows: true, doorX: null, lamps: [[-2.35, 3.0]],
    });
    // B）中间：暖赭橙石砌楼（官方 Beebom 出生点左侧橙楼：底层石拱木门 + 铁栅窗，二层百叶拱窗）
    streetHouse({
      cx: -31.4, w: 6.7, h: 8.55, mat: mats.orange, roofH: 2.15,
      rows: [4.75, 6.95], cols: [-0.27, 0.27],
      doorX: -31.4, doorW: 1.3, doorH: 2.4, lamps: [[-2.55, 3.35]],
    });
    // C）靠 BAR 的窄蓝灰楼（衔接咖啡吧左缘，避免再出现矮蓝盒）
    {
      const cx = -30.1, w = 4.3, h = 8.0, mat = mats.bluePlaster, roofH = 1.95;
      boxMesh(root, mat, w, h, depth, cx, h / 2, zc, 0.06);
      boxMesh(root, mats.stoneDark, w + 0.1, 1.15, depth + 0.1, cx, 0.575, zc, 0.04);
      boxMesh(root, mats.trim, w + 0.14, 0.20, 0.22, cx, 3.55, zf + 0.05, 0.03);
      boxMesh(root, mats.trim, w + 0.14, 0.20, 0.22, cx, h - 0.28, zf + 0.05, 0.03);
      for (const sx of [-1, 1]) for (let k = 0; k < 9; k++) {
        const qw = k % 2 ? 0.40 : 0.52;
        boxMesh(root, mats.trim, qw, 0.45, 0.13, cx + sx * (w / 2 - qw / 2 + 0.02), 0.78 + k * 0.76, zf + 0.045, 0.02);
      }
      gableRoof(root, mats.roof, mats.roofDark, cx, h, zc, 'x', w + 0.55, depth + 0.85, roofH);
      for (const wy of [4.65, 6.65]) shutteredWindow(cx - 0.55, wy, 0.90, 1.45, { arch: true });
      shutteredWindow(cx - 0.55, 2.25, 0.84, 1.22, { arch: false, grille: true, shutters: false });
      wallLantern(root, mats, cx + 1.35, 3.3, zf + 0.02, 'z+');
    }
  }

  // ════════════════════════════════════════════════════════════
  // 6) 赤陶瓦屋顶建筑群（m_asite_aerial.jpg / m_asite_heaven_sk.jpg / m_spawn_wide.jpg）
  //    全部放在可玩边界之外，作为墙后小镇天际线，不占任何可行走格
  // ════════════════════════════════════════════════════════════
  {
    // A 包点东南侧：橙灰泥 + 赤陶屋顶（参照 m_asite_aerial 右下与 m_asite_heaven_sk 右侧）
    boxMesh(root, mats.cream, 9.5, 6.2, 13.0, 53.2, 3.1, 9.0, 0.06);
    gableRoof(root, mats.roof, mats.roofDark, 53.2, 6.2, 9.0, 'z', 13.6, 10.4, 2.7);
    for (const z of [4.8, 9.0, 13.2]) windowFrame(root, mats.trim, mats.glass, 48.38, 4.0, z, 0.95, 1.7, 'x-', true);
    // A 花园/守方走廊外侧：蓝灰泥建筑（m_asite_heaven_sk.jpg 中上部）
    boxMesh(root, mats.bluePlaster, 9.0, 8.8, 10.0, 24.5, 4.4, -30.5, 0.06);
    gableRoof(root, mats.roof, mats.roofDark, 24.5, 8.8, -30.5, 'x', 10.4, 9.8, 2.5);
    for (const z of [-33.2, -30.2, -27.2]) windowFrame(root, mats.trim, mats.glass, 19.95, 6.2, z, 0.9, 1.7, 'x-', true);
    // 攻方重生点右侧：橙色灰泥楼 + 阳台 + 屋顶（m_spawn_wide.jpg 右侧）
    // S16.57：整体外移到可行走边界（x22）之外，不再压住 A 大厅出口通道
    boxMesh(root, mats.orange, 8.4, 7.2, 14.0, 27.5, 3.6, 35.0, 0.06);
    gableRoof(root, mats.roof, mats.roofDark, 27.5, 7.2, 35.0, 'z', 14.8, 9.2, 2.6);
    for (const z of [31.2, 35.0, 38.8]) {
      windowFrame(root, mats.trim, mats.glass, 23.25, 4.8, z, 0.95, 1.9, 'x-', true);
      windowFrame(root, mats.trim, mats.glass, 23.25, 2.2, z, 0.95, 1.9, 'x-', true);
    }
    boxMesh(root, mats.trim, 1.4, 0.2, 13.4, 22.7, 3.45, 35.0, 0.03);
    for (let i = 0; i < 12; i++) boxMesh(root, mats.iron, 0.05, 0.9, 0.05, 22.15, 3.95, 29.0 + i * 1.1, 0);
    boxMesh(root, mats.iron, 0.07, 0.07, 13.2, 22.15, 4.4, 35.0, 0);
    // 攻方重生点左侧：浅蓝灰楼 + 屋顶（m_spawn_wide.jpg 左侧）
    boxMesh(root, mats.bluePlaster, 7.8, 6.8, 14.5, -33.0, 3.4, 39.0, 0.06);
    gableRoof(root, mats.roof, mats.roofDark, -33.0, 6.8, 39.0, 'z', 15.3, 8.6, 2.5);
    for (const z of [34.8, 39.0, 43.2]) windowFrame(root, mats.trim, mats.glass, -28.98, 4.5, z, 0.95, 1.8, 'x+', true);
    // B 船屋后方与市场外侧：橙色建筑与屋顶（m_bsite_early.jpg 右上橙色楼）
    boxMesh(root, mats.orange, 7.0, 8.0, 12.0, -52.5, 4.0, -26.0, 0.06);
    gableRoof(root, mats.roof, mats.roofDark, -52.5, 8.0, -26.0, 'z', 12.6, 7.8, 2.3);
    // 市场北侧天窗建筑（m_mid_beebom.jpg 中区窄道建筑，灰白墙 + 青绿玻璃条）
    boxMesh(root, mats.cream, 12.0, 5.2, 4.4, -21.0, 4.2, -36.2, 0.05);
    gableRoof(root, mats.roof, mats.roofDark, -21.0, 6.8, -36.2, 'x', 12.4, 4.8, 1.5);
    for (const x of [-25.2, -21.0, -16.8]) boxMesh(root, std(0x66e0c0, { emissive: 0x2b9e86, emissiveIntensity: 0.8, roughness: 0.5 }), 2.1, 0.8, 0.12, x, 5.2, -33.92, 0);
  }

  // ── S16.16 碰撞体：遍历所有实体几何，按世界矩阵生成贴合 AABB ──
  if (colliders) {
    root.updateWorldMatrix(true, true);
    const out = [];
    const v = new THREE.Vector3();
    const pushLocalBox = (mesh, x0, x1, y0, y1, z0, z1) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
        v.set(x, y, z).applyMatrix4(mesh.matrixWorld);
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
        if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
      }
      const EPS = 0.015;
      if (!(maxX - minX > EPS && maxY - minY > EPS && maxZ - minZ > EPS)) return;
      out.push({ minX, maxX, minY, maxY, minZ, maxZ, tag: 'arch', kind: 'ascent-arch' });
    };
    root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.userData.noCollide || o.name === 'outline') return;
      const g = o.geometry;
      const type = g.type || '';
      // 贴花/水面/地面：平面、圆盘、细圆环装饰不单独登记
      if (type === 'PlaneGeometry' || type === 'CircleGeometry' || type === 'TorusGeometry') return;
      const aw = g.userData && g.userData.archWall;
      if (aw) {
        const hw = aw.width / 2, r = aw.openW / 2;
        // 左右门墩（全高）+ 拱顶门楣（半圆顶以上），中央保留 openW×拱高门洞
        if (hw - r > 1e-4) {
          pushLocalBox(o, -hw, -r, 0, aw.height, 0, aw.depth);
          pushLocalBox(o, r, hw, 0, aw.height, 0, aw.depth);
        }
        const topY = aw.springH + r;
        if (aw.height - topY > 1e-4) pushLocalBox(o, -r, r, topY, aw.height, 0, aw.depth);
        return;
      }
      g.computeBoundingBox();
      const bb = g.boundingBox;
      if (!bb) return;
      const dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z;
      // 细小装饰件：灯泡/细铁杆/窗棂/卷涡球不单独登记（背后墙体/窗框承接）
      if (type === 'SphereGeometry' && Math.max(dx, dy, dz) < 0.5) return;
      if ((dx <= 0.09 && dz <= 0.09) || dy <= 0.055) return;
      pushLocalBox(o, bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z);
    });
    for (const c of out) colliders.push(c);
    root.userData.colliderCount = out.length;
  }

  return root;
}