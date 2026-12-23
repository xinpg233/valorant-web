// 源工重镇 (bind) 建筑美术包装 —— 摩洛哥·拉巴特风格（沙漠工业 + 染坊蓝墙 + 拉迪亚尼特绿箱）
// 依据：docs/refs + 官方实机参考（A 点赤陶墙面/绿色堆箱/反应堆大门/橙色 A 塔、B 点蓝灰墙/马蹄拱门与蓝绿穹顶/
// B 喷泉彩砖壁泉、A 澡堂蓝白瓷砖与淋浴管、双向传送门工业门框、进攻/防守出生点拱门。
// S16.16：所有实体几何体同步登记贴合视觉的 AABB 碰撞体（贴墙件控制在导航胶囊净空内），不改变地形高度。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ───────────────────────── 程序化贴图 ─────────────────────────
let _tex = {};
function tex(name, w, h, draw, o = {}) {
  if (_tex[name] !== undefined) return _tex[name];
  if (typeof document === 'undefined') { _tex[name] = false; return false; }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = 8; t.needsUpdate = true;
  _tex[name] = t; return t;
}
function zelligeTex(name, palette) {
  return tex(name, 128, 128, (c) => {
    c.fillStyle = palette[0]; c.fillRect(0, 0, 128, 128);
    const n = 8, s = 128 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * s, y = j * s, k = (i + j) % 2;
      c.fillStyle = k ? palette[0] : palette[1];
      c.fillRect(x, y, s, s);
      // 菱形彩砖
      c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(Math.PI / 4);
      c.fillStyle = palette[2 + ((i * 3 + j * 5) % (palette.length - 2))];
      const r = k ? s * 0.34 : s * 0.27;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.fillStyle = palette[k ? 4 % palette.length : 2 % palette.length];
      c.fillRect(-r * 0.32, -r * 0.32, r * 0.64, r * 0.64);
      c.restore();
      // 十字小白点
      c.fillStyle = 'rgba(245,235,212,0.8)';
      c.fillRect(x + s / 2 - 1.2, y + 1.5, 2.4, 2.4);
    }
    c.strokeStyle = 'rgba(20,42,48,0.35)'; c.lineWidth = 1;
    for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, 128); c.stroke(); c.beginPath(); c.moveTo(0, i * s); c.lineTo(128, i * s); c.stroke(); }
  });
}
function makeTextures() {
  return {
    zellige: zelligeTex('bind_zellige', ['#12424f', '#e6d6b4', '#1f7f8a', '#c2603f', '#2a5f9c', '#e8c16b']),
    zelligeBlue: zelligeTex('bind_zellige_blue', ['#e9e3d4', '#2f6ea6', '#9bc5de', '#1f4f86', '#d9c28f']),
    zelligeTeal: zelligeTex('bind_zellige_teal', ['#0f4b4c', '#efe3c5', '#2b8c86', '#d39b3c', '#1c6b73']),
    carpet: tex('bind_carpet', 128, 256, (c, w, h) => {
      c.fillStyle = '#74252a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d555b'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h);
      c.fillStyle = '#e2c384'; c.fillRect(14, 0, 4, h); c.fillRect(w - 18, 0, 4, h);
      c.strokeStyle = '#e2c384'; c.lineWidth = 3; c.strokeRect(26, 14, w - 52, h - 28);
      c.strokeStyle = 'rgba(226,195,132,0.55)'; c.lineWidth = 1.5; c.strokeRect(32, 20, w - 64, h - 40);
      for (let i = 0; i < 8; i++) {
        const cy = 32 + i * 27.5;
        c.save(); c.translate(w / 2, cy); c.rotate(Math.PI / 4);
        c.fillStyle = i % 2 ? '#e2c384' : '#2b8c86'; c.fillRect(-11, -11, 22, 22);
        c.fillStyle = '#f0e2c4'; c.fillRect(-4.5, -4.5, 9, 9);
        c.restore();
        c.fillStyle = '#d89a4a';
        for (const sx of [-1, 1]) { c.beginPath(); c.arc(w / 2 + sx * 28, cy, 4.2, 0, 7); c.fill(); }
      }
    }, { clamp: true }),
    aFloor: tex('bind_afloor', 512, 512, (c, w, h) => {
      c.fillStyle = '#797d7e'; c.fillRect(0, 0, w, h);
      // 混凝土方板
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const sh = 112 + ((i * 17 + j * 29) % 15) - 7;
        c.fillStyle = `rgb(${sh},${sh + 2},${sh + 1})`;
        c.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61);
      }
      c.strokeStyle = 'rgba(38,42,44,0.55)'; c.lineWidth = 2;
      for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(w, i * 64); c.stroke(); }
      // 磨损污渍
      for (let i = 0; i < 80; i++) {
        const x = (i * 97 + 31) % w, y = (i * 57 + 13) % h, r = 6 + (i % 5) * 5;
        c.fillStyle = i % 3 ? 'rgba(42,42,40,0.06)' : 'rgba(210,195,160,0.05)';
        c.beginPath(); c.ellipse(x, y, r * 1.7, r, (i % 7) * 0.4, 0, 7); c.fill();
      }
      // 白色部署区边框
      c.strokeStyle = 'rgba(238,238,228,0.92)'; c.lineWidth = 7;
      c.strokeRect(26, 26, w - 52, h - 52);
      c.lineWidth = 3; c.strokeRect(40, 40, w - 80, h - 80);
      // 黄黑警示条（贴近反应堆一侧）
      const bandY = 422, bh = 18;
      for (let x = -30; x < w + 30; x += 30) {
        c.fillStyle = '#e0a62c'; c.beginPath();
        c.moveTo(x, bandY); c.lineTo(x + 16, bandY); c.lineTo(x + 46, bandY + bh); c.lineTo(x + 30, bandY + bh); c.closePath(); c.fill();
      }
      c.fillStyle = 'rgba(36,36,36,0.85)'; c.fillRect(22, bandY - 4, w - 44, 3); c.fillRect(22, bandY + bh + 1, w - 44, 3);
    }, { clamp: true }),
    bPlaza: tex('bind_bplaza', 512, 512, (c, w, h) => {
      c.fillStyle = '#c7a97e'; c.fillRect(0, 0, w, h);
      // 砂岩石板
      for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
        const sh = ((i * 13 + j * 23) % 11) - 5;
        c.fillStyle = `rgb(${196 + sh},${166 + sh},${122 + sh})`;
        c.fillRect(i * 51.2 + 1, j * 51.2 + 1, 49, 49);
      }
      c.strokeStyle = 'rgba(96,72,46,0.35)'; c.lineWidth = 1.5;
      for (let i = 0; i <= 10; i++) { c.beginPath(); c.moveTo(i * 51.2, 0); c.lineTo(i * 51.2, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 51.2); c.lineTo(w, i * 51.2); c.stroke(); }
      // 外圈彩砖边框
      c.fillStyle = '#17555f'; c.fillRect(0, 0, w, 34); c.fillRect(0, h - 34, w, 34); c.fillRect(0, 0, 34, h); c.fillRect(w - 34, 0, 34, h);
      for (let i = 0; i < 16; i++) {
        for (const [bx, by] of [[i * 32 + 16, 17], [i * 32 + 16, h - 17], [17, i * 32 + 16], [w - 17, i * 32 + 16]]) {
          c.save(); c.translate(bx, by); c.rotate(Math.PI / 4);
          c.fillStyle = i % 2 ? '#e8d4ac' : '#c96844'; c.fillRect(-9, -9, 18, 18);
          c.fillStyle = '#f2e6cc'; c.fillRect(-3.5, -3.5, 7, 7); c.restore();
        }
      }
      // 中央八芒星徽
      c.save(); c.translate(w / 2, h / 2);
      for (let k = 0; k < 2; k++) {
        c.save(); c.rotate(k * Math.PI / 4);
        c.fillStyle = k ? '#1c6b73' : '#e6d3ad'; c.fillRect(-118, -118, 236, 236); c.restore();
      }
      c.save(); c.rotate(Math.PI / 4); c.fillStyle = '#bd5f40'; c.fillRect(-66, -66, 132, 132); c.restore();
      c.fillStyle = '#f0e2c4'; c.beginPath(); c.arc(0, 0, 34, 0, 7); c.fill();
      c.fillStyle = '#2b7c82'; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
      c.restore();
    }, { clamp: true }),
    portal: tex('bind_portal', 128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const g = c.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, 'rgba(235,255,248,0.98)');
      g.addColorStop(0.25, 'rgba(120,245,220,0.9)');
      g.addColorStop(0.62, 'rgba(30,175,170,0.62)');
      g.addColorStop(1, 'rgba(10,80,90,0)');
      c.fillStyle = g; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
      c.strokeStyle = 'rgba(230,255,250,0.85)'; c.lineWidth = 3; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        for (let a = 0; a <= 5.2; a += 0.18) {
          const r = 10 + a * 7.8;
          c.lineTo(64 + Math.cos(a + k * 2.1) * r, 64 + Math.sin(a + k * 2.1) * r);
        }
        c.stroke();
      }
    }, { clamp: true }),
    signA: letterTex('bind_signA', 'A', '#c85c40', '#e9d7b0'),
    signB: letterTex('bind_signB', 'B', '#2c6f7d', '#efe2c4'),
  };
}
function letterTex(name, letter, bg, fg) {
  return tex(name, 128, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) { c.fillStyle = i % 2 ? 'rgba(30,20,14,0.08)' : 'rgba(255,240,210,0.06)'; c.fillRect((i * 53) % w, (i * 37) % h, 3 + (i % 4), 2); }
    c.strokeStyle = 'rgba(24,18,14,0.75)'; c.lineWidth = 8; c.strokeRect(7, 7, w - 14, h - 14);
    c.strokeStyle = 'rgba(236,224,198,0.5)'; c.lineWidth = 2; c.strokeRect(16, 16, w - 32, h - 32);
    c.font = '900 86px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(12,10,8,0.55)'; c.fillText(letter, 67, 71);
    c.fillStyle = fg; c.fillText(letter, 64, 67);
  }, { clamp: true });
}

// ───────────────────────── 主入口 ─────────────────────────
export function buildBindArchitecture(group, def, meta, ctx = {}) {
  const root = new THREE.Group(); root.name = 'bind-architecture'; group.add(root);
  const T = makeTextures();
  const W = def.W || 128, H = def.H || 128;
  // 本地坐标保持「1 格 = 1 单位」的旧世界坐标（便于与网格/地标坐标对应），
  // 最终整组按真实 tile 缩放 XZ（bind 因高程场 tile=1.32415）；Y 始终为真实米，叠加各处地面标高 YOFF。
  const tile = 1;
  const tileK = ctx.tile || def.tile || 1;
  const colliders = Array.isArray(ctx.colliders) ? ctx.colliders : null;
  const rampCell = ctx.rampCell || null;
  let colCount = 0;
  root.scale.set(tileK, 1, tileK);
  const grid = def.grid || [];
  const wallInfo = ctx.wallInfo || null;
  if (!grid.length) return;
  const cellFloor = typeof ctx.cellFloor === 'function' ? ctx.cellFloor : null;
  const floorAt = (gx, gz) => {
    if (gx < 0 || gz < 0 || gx >= W || gz >= H) return null;
    const v = cellFloor ? cellFloor(gx, gz) : null;
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  };
  const floorAtOld = (x, z) => floorAt(Math.floor(x + W / 2), Math.floor(z + H / 2));
  const baseNearOld = (x, z, r = 2) => {
    const gx = Math.floor(x + W / 2), gz = Math.floor(z + H / 2);
    const v0 = floorAt(gx, gz); if (v0 !== null) return v0;
    let sum = 0, n = 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const v = floorAt(gx + dx, gz + dz); if (v !== null) { sum += v; n++; } }
    return n ? sum / n : null;
  };
  const baseAtFace = (F, extra = 0.75) => {
    const px = F.bx + F.nx * extra, pz = F.bz + F.nz * extra;
    return baseNearOld(px, pz, 3) ?? 0;
  };
  let YOFF = 0;   // 当前正在生成的立面/地标的局部地面标高（真实米）

  // ── 材质 ──
  const matCache = new Map();
  const std = (color, o = {}) => {
    const key = `${color}|${o.rough ?? 0.86}|${o.metal ?? 0.02}|${o.emissive || 0}|${o.ei ?? 1}`;
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.86, metalness: o.metal ?? 0.02 });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
    matCache.set(key, m); return m;
  };
  const mapMat = (map, color = 0xffffff, o = {}) => new THREE.MeshStandardMaterial({ color, map: map || null, roughness: o.rough ?? 0.82, metalness: o.metal ?? 0.02, transparent: !!o.transparent, opacity: o.opacity ?? 1, depthWrite: o.depthWrite !== false, side: o.side ?? THREE.FrontSide, emissive: o.emissive ? new THREE.Color(o.emissive) : undefined, emissiveIntensity: o.ei ?? 1 });
  const M = {
    stoneDark: std(0x4f5b60, { rough: 0.9 }), stoneWarm: std(0xa58a68, { rough: 0.9 }),
    trim: std(0xe0cfae, { rough: 0.82 }), trimLight: std(0xeee2ca, { rough: 0.8 }),
    wood: std(0x7c5132, { rough: 0.78 }), woodDark: std(0x452c1d, { rough: 0.82 }), tealWood: std(0x276468, { rough: 0.72 }),
    iron: std(0x22282d, { rough: 0.5, metal: 0.55 }), metal: std(0x68737b, { rough: 0.52, metal: 0.55 }),
    rust: std(0x80492f, { rough: 0.78, metal: 0.2 }), copper: std(0x6d8a80, { rough: 0.55, metal: 0.45 }),
    orangeSteel: std(0xc4692e, { rough: 0.55, metal: 0.25 }), hazardY: std(0xe1a32a, { rough: 0.62, metal: 0.15 }), hazardK: std(0x24272a, { rough: 0.68 }),
    radGreen: std(0x2f9d74, { rough: 0.48, metal: 0.25, emissive: 0x1c8a5f, ei: 0.55 }),
    radLight: std(0x7fe0b0, { rough: 0.4, metal: 0.2, emissive: 0x35c98f, ei: 0.85 }),
    radDark: std(0x1d3f35, { rough: 0.62, metal: 0.35 }),
    glowWarm: std(0xffcf8a, { rough: 0.5, emissive: 0xffa53a, ei: 1.8 }),
    glowTeal: std(0x74f3df, { rough: 0.45, emissive: 0x1dbfae, ei: 1.6 }),
    recess: std(0x1e1a19, { rough: 0.94 }), darkRecess: std(0x141314, { rough: 0.96 }),
    doorDark: std(0x241812, { rough: 0.9 }), navy: std(0x1d3b4b, { rough: 0.82 }),
    dome: std(0x2c8b88, { rough: 0.46, metal: 0.28 }), domeDark: std(0x1d5f64, { rough: 0.52, metal: 0.24 }),
    domeWarm: std(0xb76345, { rough: 0.6, metal: 0.12 }), brass: std(0xb98d4f, { rough: 0.35, metal: 0.72 }),
    awCream: std(0xe3d2b2, { rough: 0.86 }), awRed: std(0xb84f38, { rough: 0.86 }), awTeal: std(0x2d7d7c, { rough: 0.86 }), awOchre: std(0xcf9b46, { rough: 0.86 }),
    fabricRed: std(0x9e3c31, { rough: 0.9 }), fabricBlue: std(0x275d80, { rough: 0.9 }),
    signA: mapMat(T.signA, 0xffffff, { rough: 0.7 }), signB: mapMat(T.signB, 0xffffff, { rough: 0.7 }),
    zellige: mapMat(T.zellige, 0xffffff, { rough: 0.5 }), zelligeBlue: mapMat(T.zelligeBlue, 0xffffff, { rough: 0.5 }),
    zelligeTeal: mapMat(T.zelligeTeal, 0xffffff, { rough: 0.5 }), carpet: mapMat(T.carpet, 0xffffff, { rough: 0.95 }),
    water: mapMat(null, 0x2d7f8d, { rough: 0.12, metal: 0.3, transparent: true, opacity: 0.78, depthWrite: false }),
    portal: new THREE.MeshBasicMaterial({ map: T.portal || null, color: 0x9ff7e8, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  };
  const plasterPool = [0xbb6c50, 0xc78663, 0xd4a17b, 0xc07a59, 0xd9b78e, 0x60808e, 0x78a0ab, 0xa85a43, 0xcf9c6a];
  const plaster = (hex) => std(hex, { rough: 0.9 });

  // ── 几何批量合并 ──
  const buckets = new Map();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _sc = new THREE.Vector3();
  function addGeo(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, collide = true) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y + YOFF, z); _sc.set(sx, sy, sz);
    _m.compose(_p, _q, _sc); geo.applyMatrix4(_m);
    // S16.16 贴合碰撞：每个有体积的实体几何体都按其世界包围盒登记 AABB（平面/圆形贴花由背后实体承接，不重复加）
    if (colliders && collide && geo.type !== 'PlaneGeometry' && geo.type !== 'CircleGeometry') {
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const minX = bb.min.x * tileK, maxX = bb.max.x * tileK;
      const minZ = bb.min.z * tileK, maxZ = bb.max.z * tileK;
      const minY = bb.min.y, maxY = bb.max.y;
      // 极薄装饰条（窗棂/铁条/布边 <8cm）由背后窗框/墙体承接碰撞，避免细条挂住移动胶囊；其余实体全部登记
      if (maxX - minX > 0.08 && maxZ - minZ > 0.08 && maxY - minY > 0.004) {
        colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, tag: 'arch', kind: 'bind-arch' });
        colCount++;
      }
    }
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
    return geo;
  }
  const box = (mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => addGeo(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  const cyl = (mat, rT, rB, h, x, y, z, seg = 12, rx = 0, ry = 0, rz = 0) => addGeo(mat, new THREE.CylinderGeometry(rT, rB, h, seg), x, y, z, rx, ry, rz);
  const sph = (mat, r, x, y, z, sy = 1, seg = 12) => addGeo(mat, new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2 | 0)), x, y, z, 0, 0, 0, 1, sy, 1);
  const cone = (mat, r, h, x, y, z, seg = 12, ry = 0) => addGeo(mat, new THREE.ConeGeometry(r, h, seg), x, y, z, 0, ry, 0);
  const torus = (mat, r, tube, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2) => addGeo(mat, new THREE.TorusGeometry(r, tube, 8, 20, arc), x, y, z, rx, ry, rz);
  function plane(mat, w, h, x, y, z, rx = 0, ry = 0, rz = 0, repU = 1, repV = 1) {
    const g = new THREE.PlaneGeometry(w, h);
    if (repU !== 1 || repV !== 1) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repU, uv.getY(i) * repV); uv.needsUpdate = true; }
    return addGeo(mat, g, x, y, z, rx, ry, rz);
  }
  function circle(mat, r, x, y, z, thetaStart = 0, thetaLen = Math.PI, ry = 0) {
    return addGeo(mat, new THREE.CircleGeometry(r, 18, thetaStart, thetaLen), x, y, z, 0, ry, 0);
  }

  // 坐标辅助：boundary 点 + 法线 n + 切线 t
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const worldX = (gx) => (gx + 0.5) * tile - (W * tile) / 2;
  const worldZ = (gz) => (gz + 0.5) * tile - (H * tile) / 2;
  function faceCtx(bx, bz, nx, nz) {
    const theta = Math.atan2(nx, nz);
    const tx = nz, tz = -nx; // t = (nz, -nx)
    return { bx, bz, nx, nz, tx, tz, theta, px: (u, out) => bx + tx * u + nx * out, pz: (u, out) => bz + tz * u + nz * out };
  }
  const FO = 0.08;          // 立面板中心（板厚 0.14 → 表面 0.15，贴墙且不占 2 格走廊导航净空）
  const FS = 0.15;          // 立面表面
  function hashStr(...parts) {
    let h = 2166136261;
    for (const p of parts) { const s = String(p); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
    return ((h >>> 0) % 10000) / 10000;
  }
  function wallTopNear(wx, wz, r = 2) {
    let best = 0; const gx = Math.round(wx + W / 2 - 0.5), gz = Math.round(wz + H / 2 - 0.5);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const wi = wallInfo && wallInfo[gz + dz] && wallInfo[gz + dz][gx + dx];
      if (wi && wi.top > best) best = wi.top;
    }
    return best || 6.2;
  }

  // ───────────────────────── 颜色分区 ─────────────────────────
  function zonePalette(cx, cz, h) {
    let base;
    if (cx < -13 && cz > -42 && cz < 24) base = [0x678492, 0x71909d, 0x5a7889, 0x7a98a2];        // B 点蓝灰墙
    else if (cx > 12 && cz > -34 && cz < 4) base = [0xb5674c, 0xc0785a, 0xaa5a42, 0xc98a67];      // A 点赤陶
    else if (cz > 34) base = [0xcf9e6e, 0xc79262, 0xd8ad7c, 0xb98558];                           // 攻方南侧沙色
    else if (cz < -42) base = [0xd2b38b, 0xdcbf99, 0xc8a77f, 0xd7bb98];                          // 守方北侧奶油石
    else base = [0xc47d5f, 0xd1a17e, 0xb87054, 0xd9b68f, 0x6f8e99];
    return { upper: base[Math.floor(h * base.length) % base.length], trim: 0xe3d2b2 };
  }
  const trimMat = () => M.trim;

  // 单扇窗（含可开百叶/花格）——按立面局部坐标
  function addWindow(F, u, y, w, h, hh, style) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    let [x, z] = c(u, FS + 0.004);
    plane(M.recess, w, h, x, y, z, 0, F.theta);                        // 暗窗洞（贴面板的平面贴花）
    [x, z] = c(u, FS + 0.014);
    circle(M.recess, w / 2, x, y + h / 2, z, 0, Math.PI, F.theta);      // 圆拱顶
    // 窗框
    for (const s of [-1, 1]) { const [xx, zz] = c(u + s * (w / 2 + 0.055), FS + 0.035); box(M.trim, 0.11, h + 0.2, 0.075, xx, y + 0.03, zz, F.theta); }
    { const [xx, zz] = c(u, FS + 0.045); box(M.trim, w + 0.28, 0.09, 0.16, xx, y - h / 2 - 0.08, zz, F.theta); }
    { const [xx, zz] = c(u, FS + 0.035); box(M.trim, w + 0.18, 0.07, 0.06, xx, y + h / 2 + 0.02, zz, F.theta); }
    // 十字窗棂
    { const [xx, zz] = c(u, FS + 0.048); box(M.woodDark, 0.045, h, 0.04, xx, y, zz, F.theta); box(M.woodDark, w, 0.045, 0.04, xx, y, zz, F.theta); }
    // 百叶窗扇（左右打开）
    const shutMat = style.blue ? M.tealWood : (style.wood || M.tealWood);
    const open = hh > 0.42;
    if (open) {
      for (const s of [-1, 1]) {
        const [xx, zz] = c(u + s * (w / 2 + 0.24), FS + 0.025);
        box(shutMat, 0.32, h * 0.96, 0.045, xx, y, zz, F.theta);
        const [xx2, zz2] = c(u + s * (w / 2 + 0.24), FS + 0.052);
        for (let k = -2; k <= 2; k++) box(M.woodDark, 0.25, 0.028, 0.02, xx2, y + k * h * 0.16, zz2, F.theta);
      }
    } else {
      const [xx, zz] = c(u, FS + 0.035);
      box(shutMat, w * 0.95, h * 0.95, 0.04, xx, y, zz, F.theta);
      box(M.woodDark, 0.04, h * 0.9, 0.03, xx, y, z, F.theta);
    }
    // 小铁艺护栏（部分窗）
    if (hh > 0.66 && style.rail !== false) {
      const [xx, zz] = c(u, FS + 0.2); box(M.iron, w + 0.36, 0.045, 0.045, xx, y - h / 2 - 0.02, zz, F.theta);
      for (let k = -2; k <= 2; k++) { const [bx, bz] = c(u + k * (w + 0.3) / 4, FS + 0.2); box(M.iron, 0.03, 0.42, 0.03, bx, y - h / 2 + 0.2, bz, F.theta); }
    }
    return { u, y };
  }

  // 木门 / 店门
  function addDoor(F, u, style, hh) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    const W0 = 1.12, H0 = 2.02;
    // 石框 + 拱券（贴墙 ≤0.12m，避免门框越出导航净空）
    for (const s of [-1, 1]) { const [x, z] = c(u + s * (W0 / 2 + 0.12), FS - 0.01); box(M.trim, 0.2, H0 + 0.5, 0.07, x, (H0 + 0.5) / 2, z, F.theta); }
    { const [x, z] = c(u, FS - 0.008); circle(M.trim, W0 / 2 + 0.24, x, H0 + 0.28, z, 0, Math.PI, F.theta); }
    { const [x, z] = c(u, FS + 0.004); circle(M.recess, W0 / 2, x, H0 + 0.02, z, 0, Math.PI, F.theta); }
    { const [x, z] = c(u, FS + 0.004); plane(M.recess, W0, H0, x, H0 / 2, z, 0, F.theta); }
    // 双扇木门 + 铁饰
    for (const s of [-1, 1]) {
      const [x, z] = c(u + s * (W0 / 4 - 0.01), FS - 0.012);
      box(style.blue ? M.woodDark : M.wood, W0 / 2 - 0.06, H0 - 0.08, 0.06, x, H0 / 2, z, F.theta);
      for (let k = 0; k < 3; k++) { const [xx, zz] = c(u + s * (W0 / 4 - 0.01), FS + 0.015); box(M.iron, W0 / 2 - 0.14, 0.055, 0.02, xx, 0.48 + k * 0.58, zz, F.theta); }
      const [kx, kz] = c(u + s * 0.1, FS + 0.02); box(M.brass, 0.06, 0.24, 0.04, kx, 1.05, kz, F.theta);
    }
    // 门槛（低矮台阶，可自动迈上）
    { const [x, z] = c(u, FS + 0.02); box(M.stoneWarm, W0 + 0.5, 0.11, 0.24, x, 0.055, z, F.theta); }
    // 壁灯
    wallLantern(F, u - W0 / 2 - 0.45, 2.25);
    return true;
  }
  function wallLantern(F, u, y) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    let [x, z] = c(u, FS + 0.015); box(M.iron, 0.12, 0.32, 0.04, x, y + 0.2, z, F.theta);
    [x, z] = c(u, FS + 0.07); box(M.iron, 0.045, 0.045, 0.14, x, y + 0.32, z, F.theta);
    [x, z] = c(u, FS + 0.15); box(M.iron, 0.17, 0.045, 0.17, x, y + 0.3, z, F.theta);
    [x, z] = c(u, FS + 0.15); box(M.glowWarm, 0.11, 0.2, 0.11, x, y + 0.14, z, F.theta);
    [x, z] = c(u, FS + 0.15); box(M.iron, 0.14, 0.035, 0.14, x, y + 0.01, z, F.theta);
  }

  // 遮阳棚 + 吊灯 + 招牌
  function addAwning(F, u, halfW, style, hh, seed) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    const matA = style.blue ? M.awTeal : M.awRed, matB = M.awCream;
    const stripes = 6, sw = halfW * 2 / stripes, tilt = 0.26;
    for (let i = 0; i < stripes; i++) {
      const uu = u - halfW + sw * (i + 0.5);
      const [x, z] = c(uu, FS + 0.42);
      box(i % 2 ? matB : matA, sw + 0.01, 0.055, 0.9, x, 2.62, z, F.theta, tilt, 0);
    }
    // 木撑杆
    for (const s of [-1, 1]) {
      const [x, z] = c(u + s * (halfW - 0.08), FS + 0.36);
      box(M.woodDark, 0.065, 0.065, 0.95, x, 2.42, z, F.theta, tilt, 0);
      const [x2, z2] = c(u + s * (halfW - 0.08), FS + 0.1);
      box(M.woodDark, 0.055, 0.42, 0.055, x2, 2.48, z2, F.theta);
    }
    // 吊灯 ×2
    for (const s of [-1, 1]) {
      const [x, z] = c(u + s * halfW * 0.52, FS + 0.62);
      box(M.iron, 0.028, 0.26, 0.028, x, 2.28, z, F.theta);
      box(M.glowWarm, 0.15, 0.2, 0.15, x, 2.06, z, F.theta);
      box(M.iron, 0.2, 0.045, 0.2, x, 2.18, z, F.theta);
      box(M.iron, 0.13, 0.035, 0.13, x, 1.95, z, F.theta);
    }
    // 横招牌（彩色底板 + 米白内芯）
    const signM = [M.awTeal, M.awOchre, M.awRed][Math.floor(seed * 3) % 3];
    const sw2 = Math.min(halfW * 1.05, 1.05);
    let [x, z] = c(u, FS + 0.1);
    box(signM, sw2 * 2, 0.35, 0.06, x, 2.86, z, F.theta);
    [x, z] = c(u, FS + 0.14);
    box(M.awCream, sw2 * 2 - 0.22, 0.17, 0.035, x, 2.86, z, F.theta);
    [x, z] = c(u, FS + 0.165);
    for (let k = -1; k <= 1; k++) box(M.woodDark, sw2 * 0.36, 0.045, 0.02, F.px(u + k * sw2 * 0.58, FS + 0.165), 2.86, F.pz(u + k * sw2 * 0.58, FS + 0.165), F.theta);
  }

  // 阳台（木格栅）
  function addBalcony(F, u, width) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    let [x, z] = c(u, FS + 0.27); box(M.wood, width, 0.11, 0.56, x, 3.26, z, F.theta);
    [x, z] = c(u, FS + 0.5); box(M.woodDark, width + 0.08, 0.07, 0.07, x, 4.02, z, F.theta);
    const n = Math.max(3, Math.round(width / 0.23));
    for (let i = 0; i <= n; i++) {
      const [xx, zz] = c(u - width / 2 + width * i / n, FS + 0.5);
      box(M.wood, 0.045, 0.74, 0.045, xx, 3.66, zz, F.theta);
    }
    for (const s of [-1, 1]) {
      const [bx, bz] = c(u + s * (width / 2 - 0.12), FS + 0.28);
      box(M.woodDark, 0.09, 0.42, 0.09, bx, 3.02, bz, F.theta, 0, 0);
    }
  }

  // 屋顶杂物：卫星锅 / 水箱 / 楼梯间
  function addRoofClutter(F, u, h, seed, style) {
    const c = (uu, out) => [F.px(uu, out), F.pz(uu, out)];
    if (seed < 0.42) {
      const [x, z] = c(u, FO - 0.05);
      cyl(M.metal, 0.05, 0.05, 0.72, x, h + 0.36, z, 8);
      addGeo(M.metal, new THREE.SphereGeometry(0.58, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.46), x, h + 0.88, z, -0.95, F.theta + 0.35, 0, 1, 0.55, 1);
      const [ax, az] = c(u, FO + 0.12);
      box(M.iron, 0.035, 0.035, 0.42, ax, h + 0.72, az, F.theta, 0.55, 0);
    } else if (seed < 0.7) {
      const [x, z] = c(u, FO - 0.08);
      box(plaster(0xd8c3a2), 1.25, 1.15, 1.05, x, h + 0.57, z, F.theta);
      box(M.woodDark, 1.45, 0.09, 1.25, x, h + 1.2, z, F.theta);
      box(M.tealWood, 0.5, 0.78, 0.06, F.px(u, FO + 0.46), h + 0.44, F.pz(u, FO + 0.46), F.theta);
    }
  }

  // 逐立面段生成（摩洛哥街区立面）
  const MAX_RUN = 128;
  let faceSeq = 0;
  for (const [dx, dz] of DIRS) {
    const seen = new Set();
    for (let gz = 0; gz < H; gz++) for (let gx = 0; gx < W; gx++) {
      const wi = wallInfo && wallInfo[gz] && wallInfo[gz][gx];
      if (!wi) continue;
      const hasDir = (x, z, cls) => {
        const w2 = wallInfo[z] && wallInfo[z][x];
        return !!(w2 && w2.faces && w2.faces.some(f => f[0] === dx && f[1] === dz) && (cls === undefined || w2.cls === cls));
      };
      const cls0 = wi.cls;
      if (wi.thin || cls0 === 'parapet' || !hasDir(gx, gz)) continue;
      const key = gx + ',' + gz;
      if (seen.has(key)) continue;
      let cells = [];
      if (dx !== 0) {
        let z = gz;
        while (z >= 0 && z < H && hasDir(gx, z, cls0)) {
          if (seen.has(gx + ',' + z)) break;
          seen.add(gx + ',' + z); cells.push([gx, z]); z++;
          if (cells.length > MAX_RUN) break;
        }
      } else {
        let x = gx;
        while (x >= 0 && x < W && hasDir(x, gz, cls0)) {
          if (seen.has(x + ',' + gz)) break;
          seen.add(x + ',' + gz); cells.push([x, gz]); x++;
          if (cells.length > MAX_RUN) break;
        }
      }
      const L = cells.length; if (L < 2) continue;
      const mid = cells[Math.floor(L / 2)];
      // 坡道旁的立面只保留平整墙板/基座/腰线/落水管，不放门窗/遮阳棚/壁灯/陶罐等凸出物，
      // 否则斜坡把玩家抬高后会撞到原本贴墙的装饰，堵死坡道（S16.16 实测修正）。
      const rampFace = !!(rampCell && cells.some(([cx0, cz0]) => {
        const fx = cx0 + dx, fz = cz0 + dz;
        return fx >= 0 && fz >= 0 && fx < W && fz < H && rampCell[fz * W + fx];
      }));
      // 偶数长度墙段的几何中心在两条中线之间；用首尾格求精确中心，避免整段立面偏移半格戳进相邻通道/坡道
      const cxRun = (cells[0][0] + cells[L - 1][0] + 1) / 2 - W / 2;
      const czRun = (cells[0][1] + cells[L - 1][1] + 1) / 2 - H / 2;
      const bx = cxRun + dx * 0.5 * tile, bz = czRun + dz * 0.5 * tile;
      const baseY = Math.min(...cells.map(c => (wallInfo[c[1]][c[0]].base ?? 0)));
      const maxTop = Math.max(...cells.map(c => (wallInfo[c[1]][c[0]].top || (baseY + 4))));
      const h = Math.max(4.2, Math.min(13.5, maxTop - baseY + 0.12));
      const seed = hashStr(mid[0], mid[1], dx, dz, L);
      if (seed > 0.86 && L < 5) continue; // 留一部分原始墙面，避免全图过度拥挤
      YOFF = baseY;
      const F = faceCtx(bx, bz, dx, dz);
      const spanU = L * tile;
      const pal = zonePalette(bx + dx * 6, bz + dz * 6, hashStr(mid[0] + 7, mid[1] + 3, dx - dz));
      const upperMat = plaster(pal.upper);
      const style = { blue: pal.upper === 0x60808e || pal.upper === 0x78a0ab || pal.upper === 0x678492 || pal.upper === 0x71909d || pal.upper === 0x5a7889 || pal.upper === 0x7a98a2 || pal.upper === 0x6f8e99, wood: seed > 0.55 ? M.wood : M.tealWood, rail: seed > 0.35 };
      const lowerHex = style.blue ? 0x3b5a6b : (seed > 0.5 ? 0x8a6a52 : 0x5d747d);
      const lowerMat = plaster(lowerHex);
      faceSeq++;

      // 立面主体板 + 基座 + 腰线 + 顶檐
      // 坡道面：只做 4cm 超薄抹灰挂板 + 彩砖腰线贴片，贴死在原墙面上，不占坡道行走净空
      const fFO = rampFace ? 0.02 : FO;
      const fFS = rampFace ? 0.04 : FS;
      let [x, z] = [F.px(0, fFO), F.pz(0, fFO)];
      box(upperMat, spanU + 0.02, h, rampFace ? 0.04 : 0.14, x, h / 2, z, F.theta);
      if (!rampFace) {
        box(M.stoneWarm, spanU + 0.04, 0.26, 0.13, F.px(0, FO + 0.025), 0.13, F.pz(0, FO + 0.025), F.theta);
        box(lowerMat, spanU + 0.03, 1.35, 0.06, F.px(0, FO + 0.045), 0.78, F.pz(0, FO + 0.045), F.theta);
      }
      // 彩砖腰线
      if (L >= 2) {
        const zt = style.blue ? M.zelligeBlue : M.zellige;
        plane(zt, spanU - 0.12, 0.42, F.px(0, fFS + 0.006), 2.18, F.pz(0, fFS + 0.006), 0, F.theta, 0, Math.max(1, (spanU - 0.1) / 1.05), 0.42 / 1.05);
      }
      if (!rampFace) {
        box(M.trim, spanU + 0.14, 0.17, 0.3, F.px(0, FO + 0.06), h - 0.04, F.pz(0, FO + 0.06), F.theta);
        // 摩洛哥城垛女儿墙
        const nMer = Math.max(2, Math.floor((spanU - 0.2) / 0.78));
        for (let i = 0; i < nMer; i++) {
          const u = -spanU / 2 + spanU * (i + 0.5) / nMer;
          box(M.trim, Math.min(0.48, spanU / nMer * 0.62), 0.33, 0.23, F.px(u, FO + 0.05), h + 0.16, F.pz(u, FO + 0.05), F.theta);
        }
        // 雨水管 + 墙顶电缆
        const u = (seed > 0.5 ? -1 : 1) * (spanU / 2 - 0.24);
        const [px, pz] = [F.px(u, FS - 0.045), F.pz(u, FS - 0.045)];
        cyl(M.metal, 0.05, 0.05, Math.min(h - 0.55, 7.2), px, (Math.min(h - 0.55, 7.2)) / 2 + 0.22, pz, 8);
        box(M.iron, 0.14, 0.045, 0.08, px, 1.4, pz, F.theta);
        box(M.iron, 0.14, 0.045, 0.08, px, Math.min(h - 0.8, 4.4), pz, F.theta);
        box(M.iron, spanU - 0.2, 0.035, 0.035, F.px(0, FS + 0.02), h - 0.62, F.pz(0, FS + 0.02), F.theta);
      }

      // 门 / 橱窗 + 遮阳棚
      const doorU = (seed - 0.5) * (spanU - 2.2) * 0.55;
      const hasShop = !rampFace && L >= 3 && seed < 0.45;
      if (hasShop) {
        const hw = Math.min(1.15, spanU / 2 - 0.35);
        // 店铺暗橱窗
        plane(M.recess, hw * 1.7, 1.85, F.px(0, FS + 0.004), 1.12, F.pz(0, FS + 0.004), 0, F.theta);
        for (let k = -2; k <= 2; k++) box(M.woodDark, 0.055, 1.85, 0.04, F.px(k * hw * 0.34, FS - 0.002), 1.12, F.pz(k * hw * 0.34, FS - 0.002), F.theta);
        box(M.woodDark, hw * 1.84, 0.08, 0.06, F.px(0, FS - 0.002), 2.06, F.pz(0, FS - 0.002), F.theta);
        addAwning(F, 0, hw + 0.28, style, seed, seed);
      } else if (!rampFace && L >= 3 && seed > 0.5) {
        addDoor(F, doorU, style, seed);
      }

      // 窗户（上层；坡道面只留素墙，不凸窗框/百叶）
      let winSlots = [];
      if (rampFace) {
        // no-op
      } else if (h >= 5.4) {
        const count = Math.max(1, Math.min(5, Math.floor((spanU - 0.9) / 2.05)));
        for (let i = 0; i < count; i++) {
          const u = -spanU / 2 + (spanU) * (i + 0.5) / count + ((seed - 0.5) * 0.25);
          const wy = Math.min(h - 1.9, 4.35);
          addWindow(F, u, wy, 0.72, 1.02, hashStr(faceSeq, i, 13), style);
          winSlots.push(u);
        }
        // 高层小窗
        if (h >= 8.2 && L >= 4 && seed < 0.7) {
          const n2 = Math.max(1, Math.floor(L / 3));
          for (let i = 0; i < n2; i++) {
            const u = -spanU / 2 + spanU * (i + 0.5) / n2 + 0.35;
            addWindow(F, u, h - 2.05, 0.52, 0.72, 0.1, { ...style, rail: false });
          }
        }
      } else {
        // 矮墙：小高窗
        addWindow(F, (seed - 0.5) * spanU * 0.4, h - 1.15, 0.5, 0.52, 0.1, { ...style, rail: false });
      }

      // 阳台（避开有遮阳棚的正面）
      if (!rampFace && !hasShop && h >= 6.4 && L >= 3 && seed > 0.58) {
        const bw = Math.min(2.0, spanU - 1.1);
        const bu = winSlots.length ? winSlots[Math.min(winSlots.length - 1, Math.floor(seed * winSlots.length))] : 0;
        addBalcony(F, bu, bw);
        box(M.woodDark, bw * 0.72, 1.5, 0.06, F.px(bu, FS + 0.06), 4.02, F.pz(bu, FS + 0.06), F.theta);
      }

      // 空调 / 配电盒
      if (!rampFace && h >= 5.2 && seed > 0.36 && seed < 0.8) {
        const u = spanU / 2 - 0.62;
        box(M.metal, 0.62, 0.42, 0.25, F.px(u, FS + 0.145), h - 1.4, F.pz(u, FS + 0.145), F.theta);
        for (let k = -1; k <= 1; k++) box(M.iron, 0.44, 0.035, 0.02, F.px(u, FS + 0.28), h - 1.4 + k * 0.1, F.pz(u, FS + 0.28), F.theta);
        box(M.iron, 0.7, 0.07, 0.07, F.px(u, FS + 0.1), h - 1.64, F.pz(u, FS + 0.1), F.theta);
      }

      // 壁灯（没有门/店铺时也点一盏）
      if (!rampFace && !hasShop && seed <= 0.5) wallLantern(F, spanU / 2 - 0.62, 2.35);

      // 屋顶：穹顶小亭 / 水箱 / 卫星锅
      if (!rampFace && h >= 6.2 && L >= 4) {
        addRoofClutter(F, (seed - 0.5) * (spanU - 1.6), h, hashStr(faceSeq, 'roof'), style);
        if (h >= 8.2 && L >= 6 && seed > 0.64) {
          const u = -spanU / 2 + 1.1;
          box(plaster(pal.upper), 1.5, 1.7, 1.5, F.px(u, FO - 0.15), h + 0.85, F.pz(u, FO - 0.15), F.theta);
          box(M.trim, 1.72, 0.13, 1.72, F.px(u, FO - 0.15), h + 1.76, F.pz(u, FO - 0.15), F.theta);
          sph(style.blue ? M.dome : M.domeWarm, 0.78, F.px(u, FO - 0.15), h + 1.82, F.pz(u, FO - 0.15), 0.86, 10);
          cyl(M.brass, 0.035, 0.02, 0.5, F.px(u, FO - 0.15), h + 2.5, F.pz(u, FO - 0.15), 6);
        }
      }
      // 墙边陶罐绿植（部分立面，仅贴墙 0.3m）
      if (!rampFace && !hasShop && h >= 5.4 && seed > 0.45) {
        for (const s of [-1, 1]) {
          if (hashStr(faceSeq, s, 'pot') > 0.55) continue;
          const u = s * (spanU / 2 - 0.42);
          const [px, pz] = [F.px(u, FS + 0.04), F.pz(u, FS + 0.04)];
          cyl(M.rust, 0.18, 0.13, 0.36, px, 0.18, pz, 8);
          sph(std(0x3d6a45, { rough: 0.9 }), 0.34, px, 0.62, pz, 1.1, 8);
          sph(std(0x4f7d4d, { rough: 0.9 }), 0.24, px + 0.1, 0.82, pz - 0.08, 1.0, 7);
        }
      }
      YOFF = 0;
    }
  }

  // ───────────────────────── 专属地标 ─────────────────────────
  // 1) A 点：反应堆工业大门（face center (+24.5,-31) n=(0,+1) len=13 → 取中心 x=28 宽 5.6）
  {
    const F = faceCtx(27.2, -31.0, 0, 1);
    YOFF = baseAtFace(F);
    const out = (o) => FS + o;
    const P = (u, o) => [F.px(u, out(o)), F.pz(u, out(o))];
    // 外框：深钢立柱 + 顶梁
    for (const s of [-1, 1]) { const [x, z] = P(s * 2.65, 0.36); box(M.iron, 0.62, 6.0, 0.6, x, 3.0, z, F.theta); const [x2, z2] = P(s * 2.65, 0.68); box(M.rust, 0.24, 5.7, 0.08, x2, 3.0, z2, F.theta); }
    { const [x, z] = P(0, 0.36); box(M.iron, 6.0, 0.68, 0.62, x, 5.72, z, F.theta); const [x2, z2] = P(0, 0.69); box(M.orangeSteel, 4.9, 0.16, 0.06, x2, 5.4, z2, F.theta); }
    // 反应堆拱门：大圆拱钢框 + 深色内腔
    { const [x, z] = P(0, 0.18); box(M.darkRecess, 3.3, 3.3, 0.06, x, 1.85, z, F.theta); }
    { const [x, z] = P(0, out(0.2)); circle(M.darkRecess, 1.68, x, 3.45, z, 0, Math.PI, F.theta); }
    // 内腔暖光条 + 工业百叶 + 警示三角
    { const [x, z] = P(0, out(0.22)); box(M.rust, 2.7, 0.12, 0.05, x, 3.35, z, F.theta); }
    for (const s of [-1, 1]) { const [x, z] = P(s * 1.22, 0.24); box(M.glowWarm, 0.16, 2.9, 0.05, x, 1.75, z, F.theta); }
    for (let k = 0; k < 4; k++) { const [x, z] = P(0, 0.27); box(M.iron, 2.55, 0.1, 0.08, x, 0.95 + k * 0.62, z, F.theta); }
    // 拱形钢圈
    { const [x, z] = P(0, 0.46); torus(M.orangeSteel, 1.68, 0.14, x, 3.45, z, 0, F.theta, 0, Math.PI); }
    { const [x, z] = P(0, 0.48); torus(M.iron, 1.95, 0.1, x, 3.45, z, 0, F.theta, 0, Math.PI); }
    // 警示三角牌（黄底黑边）
    { const [x, z] = P(0, 0.5); addGeo(M.hazardY, new THREE.CylinderGeometry(0.52, 0.52, 0.08, 3), x, 5.15, z, Math.PI / 2, F.theta, 0); }
    { const [x, z] = P(0, 0.56); addGeo(M.hazardK, new THREE.CylinderGeometry(0.3, 0.3, 0.06, 3), x, 5.15, z, Math.PI / 2, F.theta, 0); }
    // 两侧管道 & 压力表
    for (const s of [-1, 1]) {
      const [px, pz] = P(s * 3.25, 0.24);
      cyl(M.metal, 0.14, 0.14, 4.6, px, 2.3, pz, 10);
      const [bx, bz] = P(s * 3.25, 0.24); box(M.rust, 0.42, 0.16, 0.16, bx, 3.7, bz, F.theta); box(M.rust, 0.42, 0.16, 0.16, bx, 1.2, bz, F.theta);
      const [gx, gz] = P(s * 3.25, 0.42); circle(M.trimLight, 0.2, gx, 2.45, gz, 0, Math.PI * 2, F.theta);
      const [nx2, nz2] = P(s * 3.25, 0.44); box(M.hazardK, 0.035, 0.17, 0.03, nx2, 2.49, nz2, F.theta, 0, 0);
    }
    // 大门顶部钢雨棚
    { const [x, z] = P(0, 0.95); box(M.metal, 6.4, 0.12, 1.7, x, 6.28, z, F.theta, -0.1, 0); const [x2, z2] = P(0, 0.55); box(M.orangeSteel, 6.2, 0.18, 0.16, x2, 6.05, z2, F.theta); }
    // 反应堆“A”标识
    { const [x, z] = P(0, 0.5); box(M.rust, 0.98, 0.98, 0.08, x, 4.62, z, F.theta); const [x2, z2] = P(0, 0.55); plane(M.signA, 0.82, 0.82, x2, 4.62, z2, 0, F.theta); }
    // 门脚黄黑路沿
    { const [x, z] = P(0, 0.52); box(M.hazardY, 4.4, 0.12, 0.34, x, 0.06, z, F.theta); for (let k = 0; k < 7; k++) { const [hx, hz] = P(-1.9 + k * 0.63, 0.55); box(M.hazardK, 0.26, 0.13, 0.31, hx, 0.095, hz, F.theta, 0, 0.55); } }
    YOFF = 0;
  }

  // 2) A 塔楼 / 天堂：赤陶楼群上方的钢木瞭望塔（位于 A 点北侧墙体顶部）
  {
    YOFF = 0;
    const tx = 29.16, tz = -37.0;
    const top = wallTopNear(tx, tz, 2);
    // 基座石台
    box(M.domeWarm, 4.6, 1.1, 4.2, tx, top + 0.5, tz);
    box(M.trim, 4.9, 0.18, 4.5, tx, top + 1.1, tz);
    // 四根钢柱 + 交叉斜撑
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.iron, 0.26, 4.4, 0.26, tx + sx * 1.9, top + 3.2, tz + sz * 1.75);
    for (const sx of [-1, 1]) { box(M.rust, 0.14, 4.1, 0.14, tx + sx * 1.9, top + 3.1, tz - 1.75, 0, 0, sx * 0.62); }
    // 二层观景平台（朝 A 点 +z 伸出）
    box(M.wood, 4.4, 0.18, 3.8, tx, top + 4.6, tz + 0.4);
    box(M.woodDark, 4.4, 0.12, 0.14, tx, top + 5.55, tz + 2.25);
    for (let i = 0; i < 9; i++) box(M.wood, 0.07, 0.9, 0.07, tx - 2.05 + i * 0.51, top + 5.1, tz + 2.25);
    for (const sx of [-1, 1]) { box(M.wood, 0.12, 0.12, 3.8, tx + sx * 2.12, top + 5.55, tz + 0.4); for (let i = 0; i < 4; i++) box(M.wood, 0.07, 0.9, 0.07, tx + sx * 2.12, top + 5.1, tz - 1.2 + i * 0.01 + i * 0.95); }
    // 顶棚：波纹钢板 + 橙色封檐 + 立柱
    box(M.metal, 5.1, 0.16, 4.7, tx, top + 7.5, tz + 0.3, 0, -0.06, 0);
    box(M.orangeSteel, 5.2, 0.26, 0.18, tx, top + 7.32, tz + 2.66);
    box(M.orangeSteel, 0.18, 0.26, 4.7, tx - 2.56, top + 7.32, tz + 0.3);
    box(M.orangeSteel, 0.18, 0.26, 4.7, tx + 2.56, top + 7.32, tz + 0.3);
    for (const sx of [-1, 1]) box(M.iron, 0.18, 2.9, 0.18, tx + sx * 2.2, top + 6.05, tz + 2.35);
    // 后墙橙色铁皮 + 通风管 + 大探照灯
    box(M.orangeSteel, 4.0, 2.7, 0.16, tx, top + 6.0, tz - 1.65);
    for (let k = -1; k <= 1; k++) box(M.rust, 3.6, 0.08, 0.05, tx, top + 5.15 + k * 0.5, tz - 1.74);
    cyl(M.metal, 0.24, 0.24, 4.2, tx + 1.35, top + 2.8, tz - 1.95, 10);
    cyl(M.iron, 0.34, 0.34, 0.18, tx + 1.35, top + 4.95, tz - 1.95, 10);
    // 吊灯（朝 A 点）
    { const lx = tx, ly = top + 7.1, lz = tz + 2.2; box(M.iron, 0.08, 0.5, 0.08, lx, ly - 0.25, lz); box(M.glowWarm, 0.5, 0.22, 0.42, lx, ly - 0.55, lz); box(M.iron, 0.62, 0.1, 0.52, lx, ly - 0.42, lz); }
    // 天线 + 警示灯
    cyl(M.metal, 0.035, 0.035, 2.6, tx - 1.9, top + 9.0, tz - 1.4, 6);
    sph(M.glowWarm, 0.11, tx - 1.9, top + 10.35, tz - 1.4, 1, 8);
    // 塔楼 A 标识（朝球场 +z）
    box(M.woodDark, 1.22, 1.22, 0.07, tx + 2.2, top + 6.2, tz + 2.44);
    plane(M.signA, 0.98, 0.98, tx + 2.2, top + 6.2, tz + 2.485, 0, 0);
  }

  // 3) B 点：大堂立面 —— 马蹄拱大门 + 蓝绿穹顶 + 宣礼塔（长face (-22,-40) n=(0,+1) len=32）
  {
    const F = faceCtx(-27.5, -40.0, 0, 1);
    const baseY = baseAtFace(F);
    YOFF = baseY;
    const top = wallTopNear(-27.5, -40.0, 2);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    // 中央石拱门：外框
    { const [x, z] = P(0, FS + 0.16); box(M.trimLight, 7.6, 6.0, 0.22, x, 3.0, z, F.theta); }
    // 彩砖边带（矩形 U 形）
    { const [x, z] = P(0, FS + 0.285); plane(M.zelligeTeal, 7.2, 0.36, x, 5.7, z, 0, F.theta, 0, 8, 0.4); }
    for (const s of [-1, 1]) { const [x, z] = P(s * 3.5, FS + 0.285); plane(M.zelligeTeal, 0.36, 5.4, x, 3.0, z, 0, F.theta, 0, 0.4, 6); }
    // 马蹄拱洞（大圆 + 下半延伸的圆底马蹄）：深青木门
    { const [x, z] = P(0, FS + 0.26); circle(M.darkRecess, 1.9, x, 3.2, z, 0, Math.PI * 2, F.theta); }
    { const [x, z] = P(0, FS + 0.26); box(M.darkRecess, 3.8, 3.3, 0.06, x, 1.65, z, F.theta); }
    // 门扇：直板 + 大半圆顶（青绿雕花木门）
    { const [x, z] = P(0, FS + 0.32); box(M.tealWood, 3.24, 3.3, 0.08, x, 1.65, z, F.theta); circle(M.tealWood, 1.62, x, 3.3, z, 0, Math.PI, F.theta); }
    { const [x, z] = P(0, FS + 0.365); box(M.darkRecess, 0.09, 4.8, 0.03, x, 2.5, z, F.theta); }
    // 门板雕花框 & 铜钉
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const [x, z] = P(s * 0.82, FS + 0.365); box(M.brass, 1.22, 0.07, 0.035, x, 0.62 + k * 1.05, z, F.theta);
      }
      for (let k = 0; k < 4; k++) { const [x, z] = P(s * 0.48, FS + 0.405); sph(M.brass, 0.075, x, 1.25 + k * 0.86, z, 1, 7); const [x2, z2] = P(s * 1.22, FS + 0.405); sph(M.brass, 0.075, x2, 1.25 + k * 0.86, z2, 1, 7); }
    }
    { const [x, z] = P(0, FS + 0.4); circle(M.tealWood, 1.35, x, 3.3, z, 0, Math.PI, F.theta); const [x2, z2] = P(0, FS + 0.415); circle(M.brass, 0.46, x2, 3.55, z2, 0, Math.PI * 2, F.theta); const [x3, z3] = P(0, FS + 0.425); circle(M.zelligeTeal, 0.33, x3, 3.55, z3, 0, Math.PI * 2, F.theta); }
    // 拱门两侧圆柱与小拱壁龛
    for (const s of [-1, 1]) {
      const [x, z] = P(s * 2.28, FS + 0.36); cyl(M.trimLight, 0.27, 0.31, 4.3, x, 2.15, z, 14);
      const [bx, bz] = P(s * 2.28, FS + 0.36); box(M.trimLight, 0.8, 0.22, 0.62, bx, 0.11, bz, F.theta); box(M.trimLight, 0.74, 0.22, 0.58, bx, 4.34, bz, F.theta);
      const [cx, cz] = P(s * 2.28, FS + 0.36); circle(M.recess, 0.6, cx, 3.7, cz, 0, Math.PI, F.theta);
      // 侧边盲拱 + 彩砖
      const [sx, sz] = P(s * 3.0, FS + 0.24); circle(M.recess, 0.62, sx, 2.55, sz, 0, Math.PI, F.theta); box(M.recess, 1.24, 1.55, 0.05, sx, 1.0, sz, F.theta);
      const [tx2, tz2] = P(s * 3.0, FS + 0.3); circle(M.zelligeTeal, 0.74, tx2, 2.55, tz2, 0, Math.PI, F.theta);
      const [t3, z3] = P(s * 3.0, FS + 0.22); box(M.zelligeTeal, 1.48, 1.55, 0.05, t3, 1.0, z3, F.theta); const [t4, z4] = P(s * 3.0, FS + 0.26); box(M.recess, 1.0, 1.35, 0.05, t4, 0.98, z4, F.theta);
    }
    // 壁灯
    for (const s of [-1, 1]) { const F2 = faceCtx(F.px(s * 3.1, 0), F.pz(s * 3.1, 0), 0, 1); wallLantern(F2, 0, 3.05); }
    // B 标识
    { const [x, z] = P(5.15, FS + 0.1); box(M.woodDark, 1.5, 1.5, 0.1, x, 3.45, z, F.theta); box(M.trim, 1.72, 1.72, 0.07, P(5.15, FS + 0.06)[0], 3.45, P(5.15, FS + 0.06)[1], F.theta);
      const [x2, z2] = P(5.15, FS + 0.165); plane(M.signB, 1.26, 1.26, x2, 3.45, z2, 0, F.theta); }

    // 屋顶蓝绿大穹顶 + 鼓座（位于墙顶之上）
    {
      const dx = -27.5, dz = -41.2, dy = top + 0.15 - baseY;
      cyl(plaster(0xd8bf98), 2.55, 2.75, 1.5, dx, dy + 0.75, dz, 16);
      torus(M.trimLight, 2.62, 0.13, dx, dy + 1.45, dz, Math.PI / 2, 0, 0);
      addGeo(M.dome, new THREE.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dx, dy + 1.5, dz, 0, 0, 0, 1, 1.18, 1);
      // 穹顶棱线（8 条细铜条，贴着球面）
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4 * Math.PI / 2; const rr = Math.cos(t) * 2.5; box(M.copper, 0.055, 0.13, 0.075, dx + Math.cos(a) * rr, dy + 1.5 + Math.sin(t) * 2.5 * 1.18, dz + Math.sin(a) * rr, -a, 0, 0); }
      }
      cyl(M.brass, 0.08, 0.11, 0.75, dx, dy + 4.55, dz, 8);
      sph(M.brass, 0.19, dx, dy + 4.98, dz, 1, 8);
      // 穹顶下沿灯带
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; box(M.glowWarm, 0.12, 0.14, 0.1, dx + Math.cos(a) * 2.76, dy + 1.15, dz + Math.sin(a) * 2.76, -a); }
      // 宣礼塔（右侧后方）
      const mx = -34.6, mz = -41.6, my = wallTopNear(mx, mz, 2) - baseY;
      box(plaster(0xd4b489), 1.75, 5.6, 1.75, mx, my + 2.8, mz);
      box(M.zellige, 2.0, 0.32, 2.0, mx, my + 4.35, mz);
      box(M.trimLight, 2.05, 0.2, 2.05, mx, my + 5.62, mz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.trimLight, 0.22, 1.3, 0.22, mx + sx * 0.82, my + 6.0, mz + sz * 0.82);
      box(M.trimLight, 2.0, 0.16, 2.0, mx, my + 6.65, mz);
      addGeo(M.domeDark, new THREE.SphereGeometry(0.86, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mx, my + 6.72, mz, 0, 0, 0, 1, 1.25, 1);
      cyl(M.brass, 0.035, 0.02, 0.62, mx, my + 7.95, mz, 6);
    }
    YOFF = 0;
  }

  // 4) B 点：彩砖壁泉（face (-25,+16) n=(-1,0) len=4 → 中心 z=16.5，朝向 -x）
  {
    const F = faceCtx(-25.0, 16.5, -1, 0);
    YOFF = baseAtFace(F);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    // 奶油石框
    { const [x, z] = P(0, FS + 0.15); box(M.trimLight, 4.0, 4.25, 0.24, x, 2.12, z, F.theta); }
    { const [x, z] = P(0, FS + 0.15); circle(M.trimLight, 2.0, x, 4.15, z, 0, Math.PI, F.theta); }
    // 彩砖大壁面 + 圆拱
    { const [x, z] = P(0, FS + 0.285); box(M.zellige, 3.25, 3.3, 0.05, x, 1.9, z, F.theta); circle(M.zellige, 1.62, x, 3.55, z, 0, Math.PI, F.theta); }
    // 下沿蓝白瓷砖群 + 石台
    { const [x, z] = P(0, FS + 0.31); box(M.zelligeBlue, 3.55, 0.72, 0.05, x, 0.5, z, F.theta); }
    // 马蹄小拱龛（深色水口）
    { const [x, z] = P(0, FS + 0.33); circle(M.recess, 0.55, x, 2.5, z, 0, Math.PI, F.theta); const [x2, z2] = P(0, FS + 0.33); box(M.recess, 1.1, 1.35, 0.05, x2, 1.72, z2, F.theta); }
    // 铜出水口 + 石水钵 + 水面
    { const [x, z] = P(0, FS + 0.52); box(M.brass, 0.16, 0.14, 0.5, x, 2.28, z, F.theta); const [x2, z2] = P(0, FS + 0.78); box(M.brass, 0.2, 0.2, 0.22, x2, 2.13, z2, F.theta); }
    { const [x, z] = P(0, FS + 0.58); box(M.stoneWarm, 1.5, 0.18, 0.72, x, 1.16, z, F.theta); for (const s of [-1, 1]) { const [sx, sz] = P(s * 0.66, FS + 0.58); box(M.stoneWarm, 0.18, 0.52, 0.62, sx, 0.9, sz, F.theta); } }
    { const [x, z] = P(0, FS + 0.6); box(M.water, 1.2, 0.04, 0.56, x, 1.255, z, F.theta); }
    // 两侧壁灯 + 陶罐绿植
    for (const s of [-1, 1]) {
      const F2 = faceCtx(F.px(s * 1.62, 0), F.pz(s * 1.62, 0), -1, 0); wallLantern(F2, 0, 3.0);
      const [x, z] = P(s * 2.1, FS + 0.34);
      cyl(M.rust, 0.26, 0.18, 0.48, x, 0.24, z, 10); sph(std(0x3d6a45, { rough: 0.9 }), 0.4, x, 0.78, z, 1.15, 8); sph(std(0x557f4e, { rough: 0.9 }), 0.28, x + 0.08, 1.02, z - 0.05, 1.0, 7);
    }
    // 地面水渍小石板
    { const [x, z] = P(0, FS + 1.0); plane(M.stoneWarm, 3.0, 1.3, x, 0.035, z, -Math.PI / 2, 0, 0); }
    YOFF = 0;
  }

  // 5) A 澡堂：蓝白瓷砖墙 + 淋浴管 + 木凳（face (+45,-12) n=(0,+1) len=8）
  {
    const F = faceCtx(44.5, -12.0, 0, 1);
    YOFF = baseAtFace(F);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    { const [x, z] = P(0, FS + 0.06); box(M.trimLight, 7.2, 3.1, 0.12, x, 1.68, z, F.theta); }
    { const [x, z] = P(0, FS + 0.125); plane(M.zelligeBlue, 7.0, 2.55, x, 1.4, z, 0, F.theta, 0, 6.4, 2.33); }
    { const [x, z] = P(0, FS + 0.13); plane(M.zellige, 7.0, 0.32, x, 2.8, z, 0, F.theta, 0, 6.4, 0.3); }
    // 顶部石沿
    { const [x, z] = P(0, FS + 0.2); box(M.trim, 7.25, 0.17, 0.24, x, 3.2, z, F.theta); }
    // 铜管 + 3 个淋浴喷头
    { const [x, z] = P(0, FS + 0.24); cyl(M.metal, 0.065, 0.065, 6.6, x, 2.48, z, 8, 0, 0, Math.PI / 2); }
    for (const u of [-2.1, 0, 2.1]) {
      const [x, z] = P(u, FS + 0.24); cyl(M.metal, 0.042, 0.042, 0.46, x, 2.26, z, 7);
      const [x2, z2] = P(u, FS + 0.42); cyl(M.metal, 0.075, 0.145, 0.13, x2, 2.02, z2, 10);
      const [x3, z3] = P(u + 0.2, FS + 0.22); box(M.brass, 0.2, 0.055, 0.07, x3, 2.18, z3, F.theta); box(M.brass, 0.06, 0.24, 0.07, x3, 2.18, z3, F.theta);
    }
    // 靠墙木凳（浅，不挡路）
    { const [x, z] = P(0, FS + 0.35); box(M.wood, 3.1, 0.12, 0.46, x, 0.48, z, F.theta); for (const s of [-1, 1]) { const [sx, sz] = P(s * 1.25, FS + 0.35); box(M.woodDark, 0.14, 0.46, 0.4, sx, 0.23, sz, F.theta); } }
    // 铜牌标识
    { const [x, z] = P(0, FS + 0.22); box(M.brass, 1.1, 0.42, 0.05, x, 3.42, z, F.theta); }
    YOFF = 0;
  }

  // 6) 双向传送门：工业圆拱门框 + 旋转能量膜（入口位置来自 def.specials.teleporters）
  {
    const tps = (def.specials && def.specials.teleporters) || [];
    const tpList = tps.length ? tps : [{ x: 19, z: 56 }, { x: 78, z: 53 }];
    for (const tp of tpList) {
      const wx = worldX(tp.x), wz = worldZ(tp.z);
      // 选最近墙面法线：入口 1.5m 内若有朝 +x 的墙面，就把门框贴墙；否则按默认朝 +x
      let nx = 1, nz = 0, px = wx - 1.15, pz = wz;
      const gx = Math.round(wx + W / 2 - 0.5), gz = Math.round(wz + H / 2 - 0.5);
      // 若西侧 1~2 格内是实心墙，则把门框中心贴到墙边界外 0.34m
      if (gx - 2 >= 0 && wallInfo && wallInfo[gz] && wallInfo[gz][gx - 2]) { px = worldX(gx - 2) + 0.5 + 0.36; }
      const F = faceCtx(px, pz, nx, nz);
      YOFF = baseNearOld(wx, wz, 2) ?? 0;
      const P = (u, o) => [F.px(u, o), F.pz(u, o)];
      // 地面能量圈 + 暗金属底座
      addGeo(M.glowTeal, new THREE.TorusGeometry(0.95, 0.075, 8, 24), px + 0.42, 0.075, pz, Math.PI / 2, 0, 0, 1, 1, 1, false);
      cyl(M.iron, 1.15, 1.25, 0.12, px + 0.42, 0.06, pz, 18);
      // 两侧立柱（切线方向 z±1.18）
      for (const s of [-1, 1]) {
        const [x, z] = P(s * 1.2, 0.25);
        box(M.iron, 0.42, 2.55, 0.42, x, 1.28, z, F.theta);
        box(M.metal, 0.22, 2.0, 0.46, x + 0.1, 1.35, z, F.theta);
        box(M.hazardY, 0.08, 0.48, 0.44, x + 0.25, 0.42, z, F.theta);
        box(M.hazardK, 0.085, 0.13, 0.45, x + 0.26, 0.32, z, F.theta); box(M.hazardK, 0.085, 0.13, 0.45, x + 0.26, 0.54, z, F.theta);
        // 侧管
        const [px2, pz2] = P(s * 1.5, 0.25); cyl(M.metal, 0.07, 0.07, 2.3, px2, 1.2, pz2, 8);
        const [px3, pz3] = P(s * 1.2, 0.25); box(M.rust, 0.5, 0.16, 0.8, px3, 2.52, pz3, F.theta);
      }
      // 圆拱（朝 +x 平面的 YZ 半圆）+ 内发光环
      const ax = px + 0.25;
      addGeo(M.iron, new THREE.TorusGeometry(1.2, 0.17, 8, 18, Math.PI), ax, 2.52, pz, 0, Math.PI / 2, 0);
      addGeo(M.glowTeal, new THREE.TorusGeometry(1.02, 0.055, 6, 18, Math.PI), ax + 0.02, 2.52, pz, 0, Math.PI / 2, 0);
      addGeo(M.glowTeal, new THREE.TorusGeometry(0.92, 0.05, 6, 20), ax + 0.03, 1.5, pz, 0, Math.PI / 2, 0);
      // 能量膜（透明旋转贴图）
      const g = new THREE.CircleGeometry(0.92, 22);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
      const gm = new THREE.Mesh(g, M.portal); gm.position.set(ax + 0.045, 1.5, pz); gm.rotation.y = Math.PI / 2; gm.renderOrder = 2; root.add(gm);
      // 底部警示带
      const [hx, hz] = P(0, 0.44); box(M.hazardY, 2.6, 0.09, 0.14, hx, 0.05, hz, F.theta);
      // 顶部小灯
      const [lx, lz] = P(0, 0.42); sph(M.glowTeal, 0.11, lx, 3.86, lz, 1, 8);
      // 地面能量膜也按地面标高摆放（发光环已随 YOFF）
      gm.position.y += YOFF;
      YOFF = 0;
    }
  }

  // 7) 进攻方重生点：沙漠门楼（face (+12,+59) n=(0,-1) len=6，朝 -z 即面向玩家出生方向）
  {
    const F = faceCtx(12.0, 59.0, 0, -1);
    YOFF = baseAtFace(F);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    // 两侧塔柱
    for (const s of [-1, 1]) {
      const [x, z] = P(s * 2.55, 0.42);
      box(plaster(0xcf9c6a), 1.3, 5.9, 1.05, x, 2.95, z, F.theta);
      box(M.trim, 1.52, 0.2, 1.25, x, 5.92, z, F.theta);
      for (let k = -1; k <= 1; k++) box(M.trim, 0.36, 0.3, 0.3, x + F.tx * k * 0.46, 6.16, z + F.tz * k * 0.46, F.theta);
      const [sx, sz] = P(s * 2.55, 0.96); box(M.trimLight, 0.42, 0.85, 0.05, sx, 3.6, sz, F.theta); box(M.trimLight, 0.2, 1.25, 0.05, sx, 3.6, sz, F.theta);
      const [lx, lz] = P(s * 2.55, 1.03); box(M.glowWarm, 0.2, 0.3, 0.16, lx, 2.5, lz, F.theta); box(M.iron, 0.28, 0.07, 0.28, lx, 2.7, lz, F.theta);
    }
    // 中央门洞：深色拱 + 大木门
    { const [x, z] = P(0, 0.31); box(M.trimLight, 3.1, 3.3, 0.16, x, 1.65, z, F.theta); }
    { const [x, z] = P(0, 0.42); circle(M.trimLight, 1.55, x, 3.3, z, 0, Math.PI, F.theta); }
    { const [x, z] = P(0, 0.45); box(M.darkRecess, 2.55, 3.15, 0.06, x, 1.58, z, F.theta); const [x2, z2] = P(0, 0.45); circle(M.darkRecess, 1.27, x2, 3.15, z2, 0, Math.PI, F.theta); }
    { const [x, z] = P(0, 0.5); box(M.woodDark, 2.3, 2.95, 0.07, x, 1.48, z, F.theta); circle(M.woodDark, 1.15, x, 3.0, z, 0, Math.PI, F.theta); }
    for (const s of [-1, 1]) {
      const [dx, dz] = P(s * 0.6, 0.545); box(M.wood, 0.95, 2.75, 0.05, dx, 1.42, dz, F.theta); box(M.iron, 0.95, 0.07, 0.025, dx, 1.2, dz, F.theta); box(M.iron, 0.95, 0.07, 0.025, dx, 2.1, dz, F.theta);
      for (let k = 0; k < 3; k++) { const [bx, bz] = P(s * (0.32 + k * 0.29), 0.58); sph(M.brass, 0.055, bx, 0.9 + (k % 2) * 0.6, bz, 1, 6); }
      const [kx, kz] = P(s * 0.12, 0.59); cyl(M.brass, 0.05, 0.05, 0.22, kx, 1.35, kz, 8);
    }
    // 门楣彩砖 + 顶部城垛
    { const [x, z] = P(0, 0.44); box(M.zellige, 3.0, 0.42, 0.08, x, 4.15, z, F.theta); }
    { const [x, z] = P(0, 0.41); box(plaster(0xcf9c6a), 4.2, 1.55, 0.85, x, 5.3, z, F.theta); }
    for (let k = -2; k <= 2; k++) { const [x, z] = P(k * 0.86, 0.41); box(M.trim, 0.44, 0.36, 0.9, x, 6.28, z, F.theta); }
    // 垂挂布幡
    for (const s of [-1, 1]) {
      const [fx, fz] = P(s * 1.42, 0.92); box(s > 0 ? M.fabricBlue : M.fabricRed, 0.72, 1.85, 0.05, fx, 4.55, fz, F.theta);
      const [fx2, fz2] = P(s * 1.42, 0.9); box(M.brass, 0.85, 0.07, 0.07, fx2, 5.5, fz2, F.theta); box(M.brass, 0.08, 0.44, 0.3, fx2, 5.5, fz2, F.theta);
    }
    // 门前台阶
    { const [x, z] = P(0, 0.65); box(M.stoneWarm, 4.6, 0.14, 0.5, x, 0.07, z, F.theta); }
    YOFF = 0;
  }

  // 8) 防守方重生点：背景城门建筑 + 陶红穹顶（face (+2.5,-63) n=(0,+1) len=7）
  {
    const F = faceCtx(2.5, -63.0, 0, 1);
    const baseY = baseAtFace(F);
    YOFF = baseY;
    const top = wallTopNear(2.5, -63.0, 2);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    // 三联马蹄拱门（中央高、两侧低）
    { const [x, z] = P(0, FS + 0.14); box(M.trimLight, 6.9, 5.7, 0.26, x, 2.85, z, F.theta); }
    const arch = (u, w, hgt) => {
      const [x, z] = P(u, FS + 0.3);
      box(M.darkRecess, w, hgt, 0.06, x, hgt / 2, z, F.theta);
      circle(M.darkRecess, w / 2, x, hgt, z, 0, Math.PI * 2, F.theta);
      box(M.darkRecess, w * 1.02, 0.6, 0.065, x, hgt - 0.1, z, F.theta);
      const [dx, dz] = P(u, FS + 0.345);
      box(M.tealWood, w * 0.86, hgt - 0.1, 0.06, dx, (hgt - 0.1) / 2, dz, F.theta);
      circle(M.tealWood, w * 0.43, dx, hgt + 0.04, dz, 0, Math.PI, F.theta);
      const [fx, fz] = P(u, FS + 0.38);
      box(M.brass, 0.06, hgt - 0.4, 0.03, fx, (hgt - 0.2) / 2, fz, F.theta);
      const [rx, rz] = P(u, FS + 0.26);
      circle(M.zelligeTeal, w / 2 + 0.24, rx, hgt, rz, 0, Math.PI, F.theta);
      const [lx, lz] = P(u - w / 2 - 0.32, FS + 0.34);
      box(M.iron, 0.11, hgt + 0.38, 0.16, lx, (hgt + 0.38) / 2, lz, F.theta);
      const [rx2, rz2] = P(u + w / 2 + 0.32, FS + 0.34);
      box(M.iron, 0.11, hgt + 0.38, 0.16, rx2, (hgt + 0.38) / 2, rz2, F.theta);
    };
    arch(0, 2.05, 2.55);
    arch(-2.38, 1.42, 2.1);
    arch(2.38, 1.42, 2.1);
    // 顶部彩砖横带 + 城垛
    { const [x, z] = P(0, FS + 0.24); box(M.zelligeTeal, 6.6, 0.38, 0.06, x, 5.45, z, F.theta); }
    for (let k = -4; k <= 4; k++) { const [x, z] = P(k * 0.78, FS + 0.12); box(M.trim, 0.46, 0.34, 0.3, x, 5.88, z, F.theta); }
    // 屋顶赤陶穹顶 + 小塔
    {
      const dx = 2.5, dz = -64.0, dy = top + 0.2 - baseY;
      cyl(plaster(0xd7bd96), 2.05, 2.2, 1.05, dx, dy + 0.52, dz, 16);
      torus(M.trimLight, 2.1, 0.11, dx, dy + 1.05, dz, Math.PI / 2, 0, 0);
      addGeo(M.domeWarm, new THREE.SphereGeometry(2.05, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), dx, dy + 1.1, dz, 0, 0, 0, 1, 1.18, 1);
      cyl(M.brass, 0.065, 0.09, 0.62, dx, dy + 3.66, dz, 8);
      sph(M.brass, 0.16, dx, dy + 4.0, dz, 1, 8);
    }
    // 两侧旗帜
    for (const s of [-1, 1]) { const [fx, fz] = P(s * 3.15, FS + 0.36); box(s > 0 ? M.fabricRed : M.fabricBlue, 0.62, 1.7, 0.05, fx, 3.9, fz, F.theta); }
    YOFF = 0;
  }

  // 9) A 点绿色拉迪亚尼特箱（按 map-loader 实际落位的 props 包外壳，避开坡道；含堆叠上层）
  {
    const rawProps = Array.isArray(ctx.props) ? ctx.props.filter(p => p.kind === 'box' && p.x2 - p.x1 <= 1 && p.y2 - p.y1 <= 1) : [];
    const crateSpots = rawProps.length
      ? rawProps.map(p => ({
          x: (p.x1 + p.x2) / 2 + 0.5 - W / 2,
          z: (p.y1 + p.y2) / 2 + 0.5 - H / 2,
          base: p.base ?? 0,
        }))
      : [[27.5, -24.5], [32.5, -25.5]].map(([x, z]) => ({ x, z, base: baseNearOld(x, z, 2) ?? 0 }));
    const crate = (cx, cy, cz, s, top = true) => {
      const hs = s / 2, t = 0.075;
      // 绿色发光面板（六面）
      box(M.radGreen, s - 0.06, s - 0.06, s - 0.09, cx, cy, cz);
      // 顶面浅绿发光面板
      if (top) box(M.radGreen, s * 0.66, 0.03, s * 0.66, cx, cy + hs + 0.005, cz);
      // 深色金属框架 12 条棱
      for (const sy of [-1, 1]) for (const sz of [-1, 1]) box(M.iron, s, t, t, cx, cy + sy * hs, cz + sz * hs);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) box(M.iron, t, t, s, cx + sx * hs, cy + sy * hs, cz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.iron, t, s, t, cx + sx * hs, cy, cz + sz * hs);
      // 各面板 X 交叉加强筋 + 中心菱形高光
      for (const sz of [-1, 1]) {
        const zf = cz + sz * (hs + 0.01);
        box(M.radDark, s * 0.96, s * 0.07, 0.035, cx, cy, zf, 0, 0, Math.PI / 4);
        box(M.radDark, s * 0.96, s * 0.07, 0.035, cx, cy, zf, 0, 0, -Math.PI / 4);
        box(M.iron, s * 0.28, s * 0.28, 0.045, cx, cy, zf + sz * 0.004, 0, 0, Math.PI / 4);
        box(M.radLight, s * 0.13, s * 0.13, 0.05, cx, cy, zf + sz * 0.012, 0, 0, Math.PI / 4);
      }
      for (const sx of [-1, 1]) {
        const xf = cx + sx * (hs + 0.01);
        box(M.radDark, s * 0.07, s * 0.96, 0.035, xf, cy, cz, Math.PI / 2, Math.PI / 4, 0);
        box(M.radDark, s * 0.07, s * 0.96, 0.035, xf, cy, cz, Math.PI / 2, -Math.PI / 4, 0);
        box(M.iron, s * 0.28, s * 0.28, 0.045, xf + sx * 0.004, cy, cz, Math.PI / 2, Math.PI / 4, 0);
        box(M.radLight, s * 0.13, s * 0.13, 0.05, xf + sx * 0.012, cy, cz, Math.PI / 2, Math.PI / 4, 0);
      }
      // 角部包铁
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box(M.iron, 0.15, 0.15, 0.15, cx + sx * (hs - 0.03), cy + hs - 0.03, cz + sz * (hs - 0.03)); box(M.iron, 0.15, 0.15, 0.15, cx + sx * (hs - 0.03), cy - hs + 0.03, cz + sz * (hs - 0.03)); }
    };
    for (const sp of crateSpots) { YOFF = sp.base; crate(sp.x, 0.53, sp.z, 1.08, true); }
    if (crateSpots.length) {
      const sp0 = crateSpots[0]; YOFF = sp0.base; crate(sp0.x, 1.62, sp0.z, 1.05, false); // 上层堆箱
    }
    if (crateSpots.length > 1) {
      const sp1 = crateSpots[1]; YOFF = sp1.base;
      box(M.radGreen, 1.0, 0.75, 0.08, sp1.x, 0.45, sp1.z + 0.56, 0.12); // 斜靠箱旁的小面板
    }
    YOFF = 0;
  }

  // 10) B 点蓝墙彩砖壁画（face (-34,-26) n=(+1,0)，B 包点西墙）
  {
    const F = faceCtx(-34.0, -26.0, 1, 0);
    YOFF = baseAtFace(F);
    const P = (u, o) => [F.px(u, o), F.pz(u, o)];
    { const [x, z] = P(0, FS + 0.14); box(M.trimLight, 2.9, 4.7, 0.2, x, 2.35, z, F.theta); }
    { const [x, z] = P(0, FS + 0.26); box(M.zelligeBlue, 2.3, 2.1, 0.05, x, 2.25, z, F.theta); }
    { const [x, z] = P(0, FS + 0.28); circle(M.zelligeBlue, 1.15, x, 3.3, z, 0, Math.PI, F.theta); }
    { const [x, z] = P(0, FS + 0.29); box(M.trimLight, 1.2, 0.15, 0.1, x, 4.55, z, F.theta); box(M.trimLight, 1.2, 0.15, 0.1, x, 0.55, z, F.theta); }
    { const [x, z] = P(0, FS + 0.31); circle(M.water, 0.42, x, 2.7, z, 0, Math.PI * 2, F.theta); }
    for (const s of [-1, 1]) { const F2 = faceCtx(F.px(s * 1.9, 0), F.pz(s * 1.9, 0), 1, 0); wallLantern(F2, 0, 3.05); }
    YOFF = 0;
  }

  // ───────────────────────── 地面广场 / 地毯（逐格贴合真实地面标高）─────────────────────────
  {
    const groundMat = (map) => new THREE.MeshStandardMaterial({ map: map || null, color: map ? 0xffffff : 0x8a7b68, roughness: 0.92, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // 把 [x0,x1]×[z0,z1]（旧格坐标/本地单位）内每个可行走格贴一张四边形，随 cellH 起伏，UV 铺满整块贴图
    const conform = (mat, x0, x1, z0, z1, yOff = 0.035) => {
      const gx0 = Math.floor(x0 + W / 2), gx1 = Math.floor(x1 + W / 2 - 0.001);
      const gz0 = Math.floor(z0 + H / 2), gz1 = Math.floor(z1 + H / 2 - 0.001);
      const geos = [];
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        const y = floorAt(gx, gz); if (y === null) continue;
        const cx = worldX(gx), cz = worldZ(gz);
        const g = new THREE.PlaneGeometry(1.008, 1.008);
        // UV：整块贴图映射到区域外接矩形
        const uv = g.attributes.uv;
        const ua = (cx - 0.5 - x0) / (x1 - x0), ub = (cx + 0.5 - x0) / (x1 - x0);
        const va = 1 - (cz - 0.5 - z0) / (z1 - z0), vb = 1 - (cz + 0.5 - z0) / (z1 - z0);
        uv.setXY(0, ua, vb); uv.setXY(1, ub, vb); uv.setXY(2, ua, va); uv.setXY(3, ub, va); uv.needsUpdate = true;
        // 本地 XY → 世界 XZ，UV 方向与 -z 对应
        g.rotateX(-Math.PI / 2); g.translate(cx, y + yOff, cz);
        geos.push(g);
      }
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      if (!merged) return;
      const m = new THREE.Mesh(merged, mat); m.receiveShadow = true; m.userData.groundDecal = true; root.add(m);
      geos.forEach(g => g.dispose());
    };
    const aMat = groundMat(T.aFloor), bMat = groundMat(T.bPlaza), cMat = groundMat(T.carpet);
    conform(aMat, 21.7, 35.0, -27.9, -17.0, 0.045);
    conform(bMat, -33.2, -20.0, -33.4, -23.2, 0.045);
    conform(cMat, -28.6, -26.4, -39.2, -31.2, 0.05);
    // 攻/守出生点圆形石嵌饰（按所在格地面高度摆放）
    const spMat = groundMat(T.bPlaza);
    for (const [sx, sz, rr] of [[10.7, 57.6, 1.9], [2.5, -50.5, 2.0]]) {
      const fy = baseNearOld(sx, sz, 1); if (fy === null) continue;
      const g = new THREE.CircleGeometry(rr, 28); const m = new THREE.Mesh(g, spMat); m.rotation.x = -Math.PI / 2; m.position.set(sx, fy + 0.045, sz); m.receiveShadow = true; m.userData.groundDecal = true; root.add(m);
    }
  }

  // ───────────────────────── 街巷挂灯串 ─────────────────────────
  {
    const isWall = (gx, gz) => gz >= 0 && gz < H && gx >= 0 && gx < W && (grid[gz][gx] === '#' || grid[gz][gx] === 'X');
    const isOpen = (gx, gz) => gz >= 0 && gz < H && gx >= 0 && gx < W && !isWall(gx, gz) && grid[gz][gx] !== ' ';
    function spanRow(wx, wz) {
      const gz = Math.round(wz + H * tile / 2 - 0.5), gx = Math.round(wx + W * tile / 2 - 0.5);
      if (!isOpen(gx, gz)) return null;
      let l = gx, r = gx;
      while (l - 1 >= 0 && isOpen(l - 1, gz) && gx - l < 12) l--;
      while (r + 1 < W && isOpen(r + 1, gz) && r - gx < 12) r++;
      if (!isWall(l - 1, gz) || !isWall(r + 1, gz)) return null;
      const len = r - l + 1; if (len < 3 || len > 11) return null;
      return { axis: 'x', x0: worldX(l - 1) + 0.5, x1: worldX(r + 1) - 0.5, z: worldZ(gz), cx: (worldX(l) + worldX(r)) / 2 };
    }
    function spanCol(wx, wz) {
      const gx = Math.round(wx + W * tile / 2 - 0.5), gz = Math.round(wz + H * tile / 2 - 0.5);
      if (!isOpen(gx, gz)) return null;
      let t = gz, b = gz;
      while (t - 1 >= 0 && isOpen(gx, t - 1) && gz - t < 12) t--;
      while (b + 1 < H && isOpen(gx, b + 1) && b - gz < 12) b++;
      if (!isWall(gx, t - 1) || !isWall(gx, b + 1)) return null;
      const len = b - t + 1; if (len < 3 || len > 11) return null;
      return { axis: 'z', z0: worldZ(t - 1) + 0.5, z1: worldZ(b + 1) - 0.5, x: worldX(gx), cz: (worldZ(t) + worldZ(b)) / 2 };
    }
    const spots = [
      ['B长道', -39.34, 1.95], ['B短道', -13.23, 3.78], ['A短道', 15.92, -0.44], ['A大厅', 33.7, 13.68],
      ['A出口', 54.21, 2.83], ['B出口', -3.47, -7.53], ['B喷泉', -30.86, 16.52], ['攻方洞', 11.79, 30.24],
      ['B大厅', -25.5, -33.0], ['A部署区', 29.0, -20.5], ['B部署区', -26.6, -23.0], ['守方重生点', 2.5, -50.5],
    ];
    let hangCount = 0;
    for (const [nm, wx, wz] of spots) {
      let sp = spanRow(wx, wz) || spanCol(wx, wz);
      if (!sp) continue;
      const by = baseNearOld(wx, wz, 3); if (by === null) continue;
      const yEnd = by + 4.05, sag = 0.42, bulbs = Math.max(4, Math.round((sp.axis === 'x' ? sp.x1 - sp.x0 : sp.z1 - sp.z0) / 0.72));
      const N = bulbs * 2;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N, tm = (t0 + t1) / 2;
        const cat = (t) => yEnd - sag * 4 * t * (1 - t);
        let ax, az, bx2, bz2;
        if (sp.axis === 'x') { ax = sp.x0 + (sp.x1 - sp.x0) * t0; bx2 = sp.x0 + (sp.x1 - sp.x0) * t1; az = bz2 = sp.z; }
        else { az = sp.z0 + (sp.z1 - sp.z0) * t0; bz2 = sp.z0 + (sp.z1 - sp.z0) * t1; ax = bx2 = sp.x; }
        const ya = cat(t0), yb = cat(t1);
        const mx = (ax + bx2) / 2, mz = (az + bz2) / 2, my = (ya + yb) / 2;
        const dx = bx2 - ax, dy = yb - ya, dz = bz2 - az, len = Math.hypot(dx, dy, dz);
        const g = new THREE.BoxGeometry(len, 0.032, 0.032);
        // 朝向：让局部 X 沿 (dx,dy,dz)
        const dir = new THREE.Vector3(dx, dy, dz).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        const m4 = new THREE.Matrix4().compose(new THREE.Vector3(mx, my, mz), q, new THREE.Vector3(1, 1, 1));
        g.applyMatrix4(m4);
        if (!buckets.has(M.iron)) buckets.set(M.iron, []); buckets.get(M.iron).push(g);
        // 每两段挂一只灯泡
        if (i % 2 === 0) {
          const px = mx, pz = mz, py = cat(tm);
          box(M.iron, 0.035, 0.16, 0.035, px, py - 0.09, pz);
          box(M.glowWarm, 0.15, 0.22, 0.15, px, py - 0.26, pz);
          box(M.iron, 0.19, 0.045, 0.19, px, py - 0.14, pz);
          box(M.iron, 0.13, 0.035, 0.13, px, py - 0.38, pz);
        }
      }
      // 两端铁钩固定板
      if (sp.axis === 'x') { box(M.iron, 0.14, 0.14, 0.2, sp.x0, yEnd - 0.06, sp.z); box(M.iron, 0.14, 0.14, 0.2, sp.x1, yEnd - 0.06, sp.z); }
      else { box(M.iron, 0.2, 0.14, 0.14, sp.x, yEnd - 0.06, sp.z0); box(M.iron, 0.2, 0.14, 0.14, sp.x, yEnd - 0.06, sp.z1); }
      hangCount++;
    }
  }

  // ───────────────────────── 合并输出 ─────────────────────────
  for (const [mat, list] of buckets) {
    if (!list.length) continue;
    let merged = null;
    try { merged = mergeGeometries(list, false); } catch (e) { merged = null; }
    if (merged) {
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mat !== M.water && mat !== M.portal && !mat.transparent;
      mesh.receiveShadow = mat !== M.portal;
      mesh.userData.tag = 'bind-arch';
      root.add(mesh);
      list.forEach(g => g.dispose());
    } else {
      for (const g of list) { const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mat !== M.water && mat !== M.portal && !mat.transparent; mesh.receiveShadow = mat !== M.portal; mesh.userData.tag = 'bind-arch'; root.add(mesh); }
    }
  }
  buckets.clear();
  root.userData.colliderCount = colCount;
  return root;
}