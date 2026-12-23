// S16.32 亚海悬城「意式山城」立面换肤：
//   1) 把 1m 网格挤出的平顶白墙按「同高连通体」聚成建筑，给每栋楼加盖赤陶四坡屋顶（带挑檐、屋脊瓦、烟囱）；
//   2) 给每栋楼刷上官方亚海悬城的灰泥色板（奶油/赭黄/鲑粉/灰蓝/灰绿），自带斑驳灰泥贴图，整面墙不再一个米色；
//   3) 屋顶/烟囱登记贴合碰撞（屋顶位于墙体正上方，不改动任何可行走空间）。
// 仅处理已有墙体的外观，所有装饰面板贴墙 +1.4cm，不新增落地障碍、不改地形。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let _roofTex = null, _plasterTex = null;
function roofTexture() {
  if (_roofTex !== null) return _roofTex;
  if (typeof document === 'undefined') { _roofTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#b96a4e'; c.fillRect(0, 0, 128, 128);
  const rows = 8, cols = 6;
  for (let r = 0; r < rows; r++) {
    const y = r * 16;
    for (let k = -1; k < cols; k++) {
      const x = k * 24 + (r % 2) * 12;
      const g = c.createLinearGradient(x, 0, x + 24, 0);
      const tone = 0.9 + ((r * 7 + k * 11 + 64) % 13) * 0.012;
      const rr = Math.round(201 * tone), gg = Math.round(122 * tone), bb = Math.round(92 * tone);
      g.addColorStop(0, '#7d4334'); g.addColorStop(0.36, `rgb(${rr},${gg},${bb})`); g.addColorStop(0.7, '#b4674d'); g.addColorStop(1, '#6e392c');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(x + 2, y + 16); c.lineTo(x + 2, y + 5); c.quadraticCurveTo(x + 12, y - 4, x + 22, y + 5); c.lineTo(x + 22, y + 16); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(54,26,20,0.52)'; c.lineWidth = 1.3; c.stroke();
      c.strokeStyle = 'rgba(255,214,188,0.20)'; c.lineWidth = 1.0;
      c.beginPath(); c.moveTo(x + 12, y + 1); c.lineTo(x + 12, y + 15); c.stroke();
    }
    c.fillStyle = 'rgba(50,24,18,0.34)'; c.fillRect(0, y + 14, 128, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  _roofTex = t; return t;
}
function plasterTexture() {
  if (_plasterTex !== null) return _plasterTex;
  if (typeof document === 'undefined') { _plasterTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#e8e4dc'; c.fillRect(0, 0, 256, 256);
  // 大块手工抹灰的明暗斑 + 细颗粒
  for (let i = 0; i < 46; i++) {
    const x = (i * 97 + 31) % 256, y = (i * 53 + 17) % 256, r = 22 + (i * 19) % 46;
    const dark = i % 3 === 0;
    const g = c.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, dark ? 'rgba(92,82,70,0.14)' : 'rgba(255,252,244,0.18)');
    g.addColorStop(1, dark ? 'rgba(92,82,70,0)' : 'rgba(255,252,244,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256, y = (i * 151) % 256;
    c.fillStyle = i % 2 ? 'rgba(80,72,62,0.045)' : 'rgba(255,255,250,0.05)';
    c.fillRect(x, y, 1 + (i % 2), 1 + (i % 3 === 0 ? 1 : 0));
  }
  // 雨水从上往下流的淡条纹
  for (let i = 0; i < 20; i++) {
    const x = (i * 41 + 9) % 256, w = 2 + (i % 4);
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(88,78,66,0.10)'); g.addColorStop(0.5, 'rgba(88,78,66,0.03)'); g.addColorStop(1, 'rgba(88,78,66,0.0)');
    c.fillStyle = g; c.fillRect(x, 0, w, 256);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  _plasterTex = t; return t;
}

let _brickTex = null;
function brickTexture() {
  if (_brickTex !== null) return _brickTex;
  if (typeof document === 'undefined') { _brickTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#b57462'; c.fillRect(0, 0, 256, 256);
  const bh = 16, bw = 42;
  for (let r = 0; r < 16; r++) {
    const y = r * bh;
    for (let k = -1; k < 8; k++) {
      const x = k * bw + (r % 2 ? bw / 2 : 0);
      const n = (r * 37 + k * 61 + 128) % 11;
      const rr = 150 + n * 3, gg = 78 + n * 2, bb = 64 + n * 2;
      c.fillStyle = `rgb(${rr},${gg},${bb})`;
      c.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      // 砖面斑驳
      c.fillStyle = 'rgba(255,220,200,0.10)'; c.fillRect(x + 3, y + 3, bw - 12, 2);
      c.fillStyle = 'rgba(60,25,20,0.16)'; c.fillRect(x + 2, y + bh - 5, bw - 4, 2);
    }
  }
  for (let i = 0; i < 500; i++) {
    const x = (i * 89 + 13) % 256, y = (i * 131 + 7) % 256;
    c.fillStyle = i % 2 ? 'rgba(70,36,28,0.10)' : 'rgba(255,226,208,0.08)';
    c.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  _brickTex = t; return t;
}

let _boatRoofTex = null;
function boatRoofTexture() {
  if (_boatRoofTex !== null) return _boatRoofTex;
  if (typeof document === 'undefined') { _boatRoofTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#d6ccbd'; c.fillRect(0, 0, 256, 256);
  // 船屋浅色帆布/木板屋顶的板缝与做旧
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    c.fillStyle = i % 2 ? 'rgba(120,104,86,0.12)' : 'rgba(255,250,240,0.10)';
    c.fillRect(x, 0, 15, 256);
    c.fillStyle = 'rgba(90,74,58,0.28)'; c.fillRect(x + 15, 0, 1.5, 256);
  }
  // 褪色船帆壁画：弧形帆 + 水波线（官方 B 船屋屋顶的彩绘）
  c.strokeStyle = 'rgba(86,128,128,0.55)'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(58, 196); c.quadraticCurveTo(128, 70, 198, 196); c.stroke();
  c.strokeStyle = 'rgba(170,124,84,0.55)'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(128, 78); c.lineTo(128, 196); c.stroke();
  c.beginPath(); c.moveTo(70, 214); c.quadraticCurveTo(128, 188, 186, 214); c.stroke();
  c.beginPath(); c.moveTo(86, 232); c.quadraticCurveTo(128, 216, 170, 232); c.stroke();
  for (let i = 0; i < 140; i++) {
    const x = (i * 83 + 7) % 256, y = (i * 149 + 11) % 256;
    c.fillStyle = i % 2 ? 'rgba(96,84,70,0.08)' : 'rgba(255,252,244,0.08)';
    c.fillRect(x, y, 3 + (i % 4), 1.5);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  _boatRoofTex = t; return t;
}

// S16.48：旧色板整片都是高亮度粉彩（薰衣草紫/薄荷/桃粉），像糖果小镇。
// 对照端瓦亚海悬城实机（docs/refs/ascent_s164）：主调是沉稳的威尼斯暖赭石、晒旧奶油灰泥、赤陶红、灰橄榄，
// 以及少量低饱和石板蓝/鼠尾草绿作为百叶窗/墙面跳色；整体明度降低、灰度和黄褐倾向提升。
const PALETTE = [
  0xd9c29d, 0xd0ae80, 0xc39a68, 0xe2d2b6, 0xcfb590,
  0xb98466, 0xaa6c58, 0x8b8cc6, 0x9b98c4, 0xa9a0b8, 0xdcc8aa, 0x8f9aa8,
];
// 官方中区/出生点以暖奶油赭石 + 拉文德蓝紫灰泥交替（参考 JHJyW9TUNW/HMjMS6k3Qm）
const MID_PAL = [0xd2b184, 0xc39a68, 0xd8c19b, 0xb98466, 0x8b8cc6, 0xdcc8aa, 0x9b98c4];
const _hash = (x, z, s = 0) => {
  let h = Math.imul(x + 57, 73856093) ^ Math.imul(z + 131, 19349663) ^ Math.imul(s + 29, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
const B = (x0, y0, z0, x1, y1, z1) => {
  const g = new THREE.BoxGeometry(Math.max(0.001, Math.abs(x1 - x0)), Math.max(0.001, Math.abs(y1 - y0)), Math.max(0.001, Math.abs(z1 - z0)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

// 四坡屋顶几何：矩形檐口 (x0..x1,z0..z1) 于 y=baseY，屋脊沿长边，峰值 peakH
function hipRoofGeo(x0, x1, z0, z1, baseY, peakH) {
  const dx = x1 - x0, dz = z1 - z0;
  const alongX = dx >= dz;
  const short = alongX ? dz : dx;
  const inset = Math.min(dx, dz) * (Math.min(dx, dz) < 3 ? 0.20 : 0.36);
  const y = baseY, yp = baseY + peakH;
  let A, Bp, C, D, R1, R2; // A(x0,z0) B(x1,z0) C(x1,z1) D(x0,z1)
  A = [x0, y, z0]; Bp = [x1, y, z0]; C = [x1, y, z1]; D = [x0, y, z1];
  if (alongX) {
    const zc = (z0 + z1) / 2;
    R1 = [x0 + inset, yp, zc]; R2 = [x1 - inset, yp, zc];
  } else {
    const xc = (x0 + x1) / 2;
    R1 = [xc, yp, z0 + inset]; R2 = [xc, yp, z1 - inset];
  }
  const v = [];
  const push = (...pts) => { for (const p of pts) v.push(p[0], p[1], p[2]); };
  const tri = (a, b, c, outwardHint) => {
    // 保证法线朝外（上）
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) push(a, c, b); else push(a, b, c);
  };
  if (alongX) {
    // 南坡(D,C,R2,R1) 北坡(B,A,R1,R2) 西三角(A,D,R1) 东三角(C,B,R2)
    push(D, C, R2); push(D, R2, R1);
    push(Bp, A, R1); push(Bp, R1, R2);
    push(A, D, R1); push(C, Bp, R2);
  } else {
    push(D, C, R2); push(D, R2, R1);
    push(Bp, A, R1); push(Bp, R1, R2);
    push(A, D, R1); push(C, Bp, R2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  // 无纹理 UV：按世界坐标展开，瓦片纹理用 repeat 控制
  const uv = [];
  for (let i = 0; i < v.length; i += 3) uv.push(v[i] * 0.42, (v[i + 2] + v[i + 1] * 0.6) * 0.42);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * @param {THREE.Group} group 地图根组
 * @param {object} ctx { wallInfo, W, H, tile, cellH, colliders }
 */
export function applyAscentSkin(group, ctx) {
  const { wallInfo, W, H, tile } = ctx;
  if (!wallInfo) return { clusters: 0, roofs: 0, panels: 0 };
  const wx = (x) => x * tile - (W * tile) / 2;
  const wz = (z) => z * tile - (H * tile) / 2;

  const roofMap = roofTexture(), plasterMap = plasterTexture();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, ...(roofMap ? { map: roofMap } : { color: 0xc0745a }), roughness: 0.84, metalness: 0.02 });
  roofMat.userData.uvMeters = 2.3;
  const fasciaMat = new THREE.MeshStandardMaterial({ color: 0x6d4c36, roughness: 0.85, metalness: 0.02 });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x8a4534, roughness: 0.8, metalness: 0.03 });
  const brickMap = brickTexture();
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, ...(brickMap ? { map: brickMap } : { color: 0xa85e4e }), roughness: 0.94, metalness: 0.0 });
  brickMat.userData.uvMeters = 1.35;
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x56743c, roughness: 0.93, metalness: 0.0 });
  const canopyGeos = [];
  const ivyGeos = [];
  const boatRoofGeos = [];
  const boatRoofMap = boatRoofTexture();
  const boatRoofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, ...(boatRoofMap ? { map: boatRoofMap } : { color: 0xd6ccbd }), roughness: 0.9, metalness: 0.0 });
  boatRoofMat.userData.uvMeters = 2.8;
  const plasterMats = new Map();
  const plasterMat = (col) => {
    if (plasterMats.has(col)) return plasterMats.get(col);
    const m = new THREE.MeshStandardMaterial({ color: col, ...(plasterMap ? { map: plasterMap } : {}), roughness: 0.93, metalness: 0.0 });
    m.userData.uvMeters = 2.6;
    plasterMats.set(col, m); return m;
  };

  const isMass = (x, z) => {
    if (x < 0 || z < 0 || x >= W || z >= H) return null;
    const wi = wallInfo[z][x];
    if (!wi || wi.thin || wi.cls === 'parapet') return null;
    return wi;
  };

  // 同高 4 连通体 → 一栋楼
  const owner = Array.from({ length: H }, () => new Int32Array(W).fill(-1));
  const clusters = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (owner[z][x] >= 0) continue;
    const wi0 = isMass(x, z);
    if (!wi0) continue;
    const id = clusters.length;
    const stack = [[x, z]]; owner[z][x] = id;
    const cells = [];
    let minX = x, maxX = x, minZ = z, maxZ = z, top = wi0.top;
    while (stack.length) {
      const [cx, cz] = stack.pop();
      cells.push([cx, cz]);
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
      if (cz < minZ) minZ = cz; if (cz > maxZ) maxZ = cz;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H || owner[nz][nx] >= 0) continue;
        const wi = isMass(nx, nz);
        if (!wi || Math.abs(wi.top - wi0.top) > 0.05) continue;
        owner[nz][nx] = id; stack.push([nx, nz]);
      }
    }
    const bw = maxX - minX + 1, bd = maxZ - minZ + 1;
    clusters.push({ id, cells, minX, maxX, minZ, maxZ, top, bw, bd, fill: cells.length / (bw * bd) });
  }

  const roofGeos = [], fasciaGeos = [], ridgeGeos = [], flatGeos = [];
  const cypressGeos = [], trunkGeos = [];
  const CYPRESS = [[0x39513a, 1.0], [0x415c3d, 1.08], [0x334a36, 0.94]];
  const addCollider = (c) => { if (ctx.colliders) ctx.colliders.push(c); };

  // 建筑集群分组：合并相邻且 bbox 接触、同 top 的集群不必要；直接逐集群处理
  let roofN = 0;
  for (const cl of clusters) {
    const wx0 = wx(cl.minX), wx1 = wx(cl.maxX + 1), wz0 = wz(cl.minZ), wz1 = wz(cl.maxZ + 1);
    const cx = (wx0 + wx1) / 2, cz = (wz0 + wz1) / 2;
    const h = _hash(Math.round(cx), Math.round(cz), 11);
    const isBrick = cx > -48 && cx < -20 && cz > -38 && cz < -12;
    const isMid = cx > -14 && cx < 16 && cz > -14 && cz < 12;
    const col = isBrick ? 'brick' : (isMid ? MID_PAL[h % MID_PAL.length] : PALETTE[h % PALETTE.length]);
    cl.color = col;
    const spanX = wx1 - wx0, spanZ = wz1 - wz0;
    const minSpan = Math.min(spanX, spanZ);
    // S16.54：出生点咖啡吧所在的两格厚北墙带（x≈-13..+7, z≈24..26）已由地标重建成三层高楼，
    // 这里不再生成旧的 5m 高四坡屋顶（否则旧屋檐会横切新楼立面/壁画）；仅给两侧邻屋补平瓦顶。
    if (wx0 >= -13.6 && wx1 <= 7.6 && wz0 >= 23.6 && wz1 <= 26.2 && spanX > 15 && spanZ < 3.2) {
      for (const [x, z] of cl.cells) {
        const cwx = wx(x);
        if (cwx >= -12.6 && cwx <= 2.6) continue;
        const fy = cl.top + 0.43;
        flatGeos.push(B(wx(x) + 0.02, fy, wz(z) + 0.02, wx(x + 1) - 0.02, fy + 0.10, wz(z + 1) - 0.02));
      }
      continue;
    }
    // B 点红砖院落上方探出的大冠绿树（对应官方 B 点墙头的大树冠，高挂于墙顶之上不挡路）
    if (isBrick && cl.cells.length >= 5 && ((h >>> 4) % 2 === 0)) {
      const ty = cl.top + 0.35, rrBase = Math.min(2.5, 1.5 + cl.cells.length * 0.06);
      for (let ti = 0; ti < 3; ti++) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const rr = rrBase - ti * 0.28;
        g.scale(rr * 1.28, rr * 0.62, rr * 1.22);
        g.translate(cx + (ti - 1) * 1.45, ty + (ti === 1 ? 0.55 : 0), cz + ((ti % 2) * 0.8 - 0.4));
        canopyGeos.push(g);
      }
    }
    // 四坡/双坡屋顶：矩形完整墙体簇（填充率≥0.8）。程序化街区多为 1~2 格厚的墙带，
    // 所以放宽到短边≥1.4m：1 格厚墙带也会沿墙顶生成连续赤陶坡屋顶 + 挑檐，形成意式屋顶轮廓
    if (cl.fill >= 0.8 && minSpan >= 0.95 && Math.max(spanX, spanZ) >= 2.0) {
      const OH = 0.42; // 挑檐
      const baseY = cl.top + 0.42; // 女儿墙之上
      const peakH = Math.max(0.95, Math.min(3.0, (minSpan + OH * 2) * 0.42));
      // 官方 B 点船屋：浅色帆布/木板屋顶带褪色船帆彩绘，不再盖赤陶瓦
      const isBoat = cx < -34 && cx > -48 && cz > -34 && cz < -18;
      (isBoat ? boatRoofGeos : roofGeos).push(hipRoofGeo(wx0 - OH, wx1 + OH, wz0 - OH, wz1 + OH, baseY, peakH));
      // 檐口封底板：整片实心檐底，仰视时不再透出天空（封闭挑檐下表面，屋檐与墙顶贴合）
      fasciaGeos.push(B(wx0 - OH, baseY - 0.175, wz0 - OH, wx1 + OH, baseY - 0.005, wz1 + OH));
      // 檐口木封板（四周）
      const fy0 = baseY - 0.16, fy1 = baseY + 0.02;
      fasciaGeos.push(B(wx0 - OH, fy0, wz0 - OH, wx1 + OH, fy1, wz0 - OH + 0.16));
      fasciaGeos.push(B(wx0 - OH, fy0, wz1 + OH - 0.16, wx1 + OH, fy1, wz1 + OH));
      fasciaGeos.push(B(wx0 - OH, fy0, wz0 - OH, wx0 - OH + 0.16, fy1, wz1 + OH));
      fasciaGeos.push(B(wx1 + OH - 0.16, fy0, wz0 - OH, wx1 + OH, fy1, wz1 + OH));
      // 屋脊瓦 + 两端脊饰
      const yTop = baseY + peakH + 0.035;
      if (spanX >= spanZ) {
        const zc = (wz0 + wz1) / 2, inset = (minSpan + OH * 2) * (minSpan < 3 ? 0.20 : 0.36);
        ridgeGeos.push(B(cx - spanX / 2 + inset - 0.28, yTop - 0.08, zc - 0.12, cx + spanX / 2 - inset + 0.28, yTop + 0.09, zc + 0.12));
      } else {
        const xc = (wx0 + wx1) / 2, inset = (minSpan + OH * 2) * (minSpan < 3 ? 0.20 : 0.36);
        ridgeGeos.push(B(xc - 0.12, yTop - 0.08, cz - spanZ / 2 + inset - 0.28, xc + 0.12, yTop + 0.09, cz + spanZ / 2 - inset + 0.28));
      }
      // 烟囱：每栋 0-2 个，落在屋面靠边位置（方形砖烟囱 + 压顶）
      const nCh = (h >>> 5) % 3;
      for (let i = 0; i < nCh; i++) {
        const px = wx0 + spanX * (i === 0 ? 0.24 : 0.74), pz = wz0 + spanZ * (0.30 + 0.36 * ((h >>> (8 + i * 3)) % 2));
        const chH = 1.35 + ((h >>> (12 + i)) % 3) * 0.25;
        const cw = 0.62, cd = 0.62;
        const roofAt = baseY + peakH * Math.max(0.2, 1 - Math.abs(px - cx) / (spanX / 2) * 0.5 - Math.abs(pz - cz) / (spanZ / 2) * 0.5);
        flatGeos.push(B(px - cw / 2, roofAt - 0.2, pz - cd / 2, px + cw / 2, roofAt + chH, pz + cd / 2));
        fasciaGeos.push(B(px - cw / 2 - 0.09, roofAt + chH, pz - cd / 2 - 0.09, px + cw / 2 + 0.09, roofAt + chH + 0.14, pz + cd / 2 + 0.09));
      }
      // 屋顶碰撞：略小于檐口的建筑轮廓（位于既有墙体正上方，不改变任何可行走空间）
      addCollider({ minX: wx0 - 0.1, maxX: wx1 + 0.1, minY: cl.top, maxY: baseY + peakH, minZ: wz0 - 0.1, maxZ: wz1 + 0.1, tag: 'facade', kind: 'ascent-roof' });
      // 托斯卡纳柏树：部分建筑屋后/屋角长出细高深绿柏树（树干落在既有墙体占地内，高处树冠无碰撞）
      if (cl.cells.length >= 10 && (h % 5 === 0 || h % 7 === 0)) {
        const nTree = 1 + (h % 2);
        for (let ti = 0; ti < nTree; ti++) {
          const cell = cl.cells[(h >>> (ti * 4 + 2)) % cl.cells.length];
          const tx = wx(cell[0]) + 0.5 + ((h >>> (ti * 3)) % 3 - 1) * 0.18;
          const tz = wz(cell[1]) + 0.5 + ((h >>> (ti * 5)) % 3 - 1) * 0.18;
          const th = 3.6 + ((h >>> (ti * 2 + 9)) % 4) * 0.7;
          const byTree = baseY - 0.1;
          trunkGeos.push(B(tx - 0.13, byTree, tz - 0.13, tx + 0.13, byTree + th * 0.5, tz + 0.13));
          const g1 = new THREE.IcosahedronGeometry(1, 1); g1.scale(0.68, th * 0.46, 0.68); g1.translate(tx, byTree + th * 0.56, tz); cypressGeos.push(g1);
          const g2 = new THREE.IcosahedronGeometry(1, 1); g2.scale(0.47, th * 0.36, 0.47); g2.translate(tx, byTree + th * 0.86, tz); cypressGeos.push(g2);
        }
      }
      roofN++;
    } else {
      // 不规则/小体量：平铺赤陶瓦屋面（贴在墙顶，不挑檐）
      const y = cl.top + 0.43;
      for (const [x, z] of cl.cells) flatGeos.push(B(wx(x) + 0.02, y, wz(z) + 0.02, wx(x + 1) - 0.02, y + 0.09, wz(z + 1) - 0.02));
    }
  }

  // 灰泥墙面面板：每栋楼沿可见立面贴一层 2cm 厚彩色灰泥（位于窗套/线脚/百叶之下）
  const panelGeos = new Map(); // color -> [geo]
  let panelN = 0;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const wi = wallInfo[z][x];
    if (!wi || wi.thin || wi.cls === 'parapet') continue;
    const cid = owner[z][x];
    const cl = clusters[cid];
    if (!cl) continue;
    const col = cl.color;
    for (const [dx, dz] of wi.faces) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const fy = ctx.cellH[nz][nx];
      const y0 = fy + 0.52, y1 = wi.top - 0.44;
      if (y1 - y0 < 0.8) continue;
      let g;
      const o = 0.014, t = 0.02, e = 0.012; // 沿墙面略宽，杜绝相邻格缝隙
      if (dx === 1) { const fx = wx(x + 1); g = B(fx + o - t, y0, wz(z) - e, fx + o, y1, wz(z + 1) + e); }
      else if (dx === -1) { const fx = wx(x); g = B(fx - o, y0, wz(z) - e, fx - o + t, y1, wz(z + 1) + e); }
      else if (dz === 1) { const fz = wz(z + 1); g = B(wx(x) - e, y0, fz + o - t, wx(x + 1) + e, y1, fz + o); }
      else { const fz = wz(z); g = B(wx(x) - e, y0, fz - o, wx(x + 1) + e, y1, fz - o + t); }
      if (!panelGeos.has(col)) panelGeos.set(col, []);
      panelGeos.get(col).push(g); panelN++;
      // B 点红砖墙头垂挂的片状爬藤（贴砖面 3~7cm，高挂墙顶不挡路）
      if (col === 'brick') {
        const hh = _hash(x, z, dx * 5 + dz * 9);
        if (hh % 100 < 42) {
          const fxo = wx(x), fzo = wz(z);
          const pushIvy = (a0, a1, yy0, yy1, thk) => {
            if (dx === 1) ivyGeos.push(B(fxo + 1 + o + 0.002, yy0, fzo + a0, fxo + 1 + o + 0.002 + thk, yy1, fzo + a1));
            else if (dx === -1) ivyGeos.push(B(fxo - o - 0.002 - thk, yy0, fzo + a0, fxo - o - 0.002, yy1, fzo + a1));
            else if (dz === 1) ivyGeos.push(B(fxo + a0, yy0, fzo + 1 + o + 0.002, fxo + a1, yy1, fzo + 1 + o + 0.002 + thk));
            else ivyGeos.push(B(fxo + a0, yy0, fzo - o - 0.002 - thk, fxo + a1, yy1, fzo - o - 0.002));
          };
          const nClump = 3 + (hh % 3);
          for (let k = 0; k < nClump; k++) {
            const w = 0.28 + ((hh >> (k * 2 + 1)) & 1) * 0.20;
            const ac = (((hh >> (k * 3 + 2)) % 5) - 2) * 0.17;
            const top = y1 - 0.10 - k * 0.30;
            const bot = top - 0.36 - ((hh >> k) & 1) * 0.12;
            if (bot < y0 + 0.4) break;
            pushIvy(ac - w / 2, ac + w / 2, bot, top, 0.045 + (k & 1) * 0.02);
            const ac2 = ac + (k & 1 ? 0.26 : -0.26);
            pushIvy(ac2 - w * 0.34, ac2 + w * 0.34, bot + 0.08, top - 0.05, 0.035);
          }
        }
      }
    }
  }

  const out = new THREE.Group(); out.name = 'ascent-skin';
  const addMerged = (geos, mat, name) => {
    if (!geos.length) return null;
    const merged = mergeGeometries(geos, false);
    if (!merged) return null;
    // 平面 UV 按世界尺寸换算（BoxGeometry 默认 UV 0..1，合并后用包围盒法线方向展开）
    const pos = merged.attributes.position, nor = merged.attributes.normal, uv = merged.attributes.uv;
    if (uv) {
      const s = mat.userData.uvMeters ? 1 / mat.userData.uvMeters : 0.5;
      for (let i = 0; i < pos.count; i++) {
        const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
        if (ay >= ax && ay >= az) uv.setXY(i, pos.getX(i) * s, pos.getZ(i) * s);
        else if (ax >= az) uv.setXY(i, pos.getZ(i) * s, pos.getY(i) * s);
        else uv.setXY(i, pos.getX(i) * s, pos.getY(i) * s);
      }
      uv.needsUpdate = true;
    }
    const m = new THREE.Mesh(merged, mat); m.name = name;
    m.castShadow = true; m.receiveShadow = true;
    out.add(m); return m;
  };
  addMerged(roofGeos, roofMat, 'ascent-roofs');
  addMerged(boatRoofGeos, boatRoofMat, 'ascent-boat-roof');
  addMerged(fasciaGeos, fasciaMat, 'ascent-eaves');
  addMerged(ridgeGeos, ridgeMat, 'ascent-ridges');
  addMerged(flatGeos, roofMat, 'ascent-flat-roofs');
  if (cypressGeos.length) {
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x3d5839, roughness: 0.92, metalness: 0.0 });
    addMerged(cypressGeos, treeMat, 'ascent-cypress');
    addMerged(trunkGeos, new THREE.MeshStandardMaterial({ color: 0x5a4432, roughness: 0.9 }), 'ascent-cypress-trunk');
  }
  for (const [col, geos] of panelGeos) addMerged(geos, col === 'brick' ? brickMat : plasterMat(col), 'ascent-plaster');
  if (canopyGeos.length) addMerged(canopyGeos, canopyMat, 'ascent-canopy');
  if (ivyGeos.length) addMerged(ivyGeos, canopyMat, 'ascent-brick-ivy');
  group.add(out);

  // 烟囱/屋顶碰撞登记（tag arch 与专属建筑一致）
  return { clusters: clusters.length, roofs: roofN, panels: panelN, roofGeos: roofGeos.length, flatGeos: flatGeos.length, trees: cypressGeos.length, fills: clusters.map(c => +c.fill.toFixed(2)) };
}
