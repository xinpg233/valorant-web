// S16.31 对局内地图街景立面装饰层（纯视觉，不新增可碰撞障碍，不改变地形/碰撞/寻路）
// 按地图风格给普通程序化街区分层：
//   urban（霓虹町/日落之城）：霓虹招牌与竖招、灯管、空调外机、雨夜水洼倒影
//   temple（隐世修所/莲华古城/天枢云阙）：红灯笼、木梁带、金檐、木牌匾、莲粉灯
//   mediterranean（亚海悬城/微风岛屿/深海明珠）：条纹遮阳棚、花箱、壁灯、藤蔓
//   frozen（森寒冬港）：女儿墙积雪、窗台雪檐、冰锥、工业警示灯
//   desert（裂变峡谷/盐海矿镇）：彩条布棚、马赛克腰线、吊灯（源工重镇已有专属建筑包装，仅补软阴影）
//   cave（幽邃地窟）：发光晶簇、倒悬钟乳石
// 另：给木箱/道具铺接地软阴影 AO，解决“东西像悬空贴在地面上”的违和感。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _hash = (x, z, s = 0) => {
  let h = Math.imul(x + 101, 73856093) ^ Math.imul(z + 211, 19349663) ^ Math.imul(s + 13, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
const B = (x0, y0, z0, x1, y1, z1) => {
  const g = new THREE.BoxGeometry(Math.max(0.001, Math.abs(x1 - x0)), Math.max(0.001, Math.abs(y1 - y0)), Math.max(0.001, Math.abs(z1 - z0)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};
const CYL = (cx, cy, cz, rTop, rBot, h, seg = 8, rx = 0, rz = 0) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  return g;
};
const OCT = (cx, cy, cz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.OctahedronGeometry(1, 0);
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  return g;
};

// ── 招牌贴图（透明底霓虹字）──
const _signCache = new Map();
function signTexture(text, color, vertical = false) {
  if (typeof document === 'undefined') return null;
  const key = text + '|' + color + '|' + (vertical ? 'v' : 'h');
  if (_signCache.has(key)) return _signCache.get(key);
  const W = vertical ? 128 : 384, H = vertical ? 384 : 144;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = color; c.shadowBlur = 20;
  c.fillStyle = '#fff7ee';
  c.strokeStyle = color;
  if (vertical) {
    const n = [...text].length, step = Math.min(100, (H - 26) / n);
    c.font = `900 ${Math.round(step * 0.8)}px "Noto Sans CJK SC","Noto Serif CJK SC","Microsoft YaHei",sans-serif`;
    [...text].forEach((ch, i) => { const y = H / 2 + (i - (n - 1) / 2) * step; c.fillText(ch, W / 2, y); c.lineWidth = 3; c.strokeText(ch, W / 2, y); });
  } else {
    let fs = 92;
    c.font = `900 ${fs}px "Noto Sans CJK SC","Noto Serif CJK SC","Microsoft YaHei",Impact,sans-serif`;
    const mw = c.measureText(text).width;
    if (mw > W - 28) { fs = Math.max(36, Math.floor(fs * (W - 28) / mw)); c.font = `900 ${fs}px "Noto Sans CJK SC","Noto Serif CJK SC","Microsoft YaHei",Impact,sans-serif`; }
    c.fillText(text, W / 2, H / 2 + 2); c.lineWidth = 4; c.strokeText(text, W / 2, H / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  _signCache.set(key, tex);
  return tex;
}

function stdMat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.82, metalness: o.metalness ?? 0.04, ...(o.emissive !== undefined ? { emissive: o.emissive, emissiveIntensity: o.emissiveIntensity ?? 1.2 } : {}), ...(o.transparent ? { transparent: true, opacity: o.opacity ?? 1 } : {}) });
}
function basicMat(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false, ...(opacity < 1 ? { transparent: true, opacity } : {}) });
}

/** 接地软阴影：在木箱/道具脚下画一张径向渐变黑斑，只有视觉（不参与碰撞） */
function addContactShadows(group, { W, H, tile, cellH, isCrate, props }) {
  if (typeof document === 'undefined') return 0;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 3, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.82)'); g.addColorStop(0.55, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv); tex.needsUpdate = true;
  const quads = [];
  const wx = (gx) => (gx + 0.5) * tile - (W * tile) / 2;
  const wz = (gz) => (gz + 0.5) * tile - (H * tile) / 2;
  const addQuad = (cx, cy, cz, sx, sz) => {
    const q = new THREE.PlaneGeometry(sx, sz);
    q.rotateX(-Math.PI / 2);
    q.translate(cx, cy + 0.014, cz);
    quads.push(q);
  };
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isCrate[z][x]) addQuad(wx(x), cellH[z][x], wz(z), tile * 1.35, tile * 1.35);
  for (const p of props || []) {
    const cx = (wx(p.x1) + wx(p.x2)) / 2, cz = (wz(p.y1) + wz(p.y2)) / 2;
    const sx = (p.x2 - p.x1 + 1) * tile + 0.95, sz = (p.y2 - p.y1 + 1) * tile + 0.95;
    addQuad(cx, p.base ?? cellH[p.y1][p.x1] ?? 0, cz, sx, sz);
  }
  if (!quads.length) return 0;
  const geo = mergeGeometries(quads, false); quads.forEach(q => q.dispose());
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.62, depthWrite: false, color: 0x000000, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'map-contact-shadow'; mesh.renderOrder = 1; mesh.userData.tag = 'contactShadow';
  group.add(mesh);
  return quads.length;
}


const _ascSignCache = new Map();
function ascentSignTexture(text, bg, fg) {
  if (typeof document === 'undefined') return null;
  const key = text + '|' + bg + '|' + fg;
  if (_ascSignCache.has(key)) return _ascSignCache.get(key);
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 112;
  const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, 384, 112);
  // 做旧漆面边框 + 细磨损
  c.strokeStyle = 'rgba(40,28,16,0.55)'; c.lineWidth = 10; c.strokeRect(5, 5, 374, 102);
  c.strokeStyle = fg; c.lineWidth = 2.5; c.strokeRect(16, 16, 352, 80);
  for (let i = 0; i < 70; i++) {
    const x = (i * 83 + 17) % 384, y = (i * 47 + 9) % 112;
    c.fillStyle = i % 2 ? 'rgba(60,45,28,0.10)' : 'rgba(255,240,215,0.07)';
    c.fillRect(x, y, 3 + (i % 5), 1.4);
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = 56;
  c.font = `700 ${fs}px Georgia, "Times New Roman", "Noto Serif CJK SC", serif`;
  const mw = c.measureText(text).width;
  if (mw > 316) { fs = Math.floor(fs * 316 / mw); c.font = `700 ${fs}px Georgia, "Times New Roman", "Noto Serif CJK SC", serif`; }
  c.fillStyle = fg; c.fillText(text, 192, 59);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  _ascSignCache.set(key, tex);
  return tex;
}

export function dressMap(group, ctx) {
  if (!group || !ctx) return null;
  const { id, style, grid, W, H, tile, wallInfo, cellH, isFloor, isCrate, rampCell, stairAt, props } = ctx;
  const root = new THREE.Group(); root.name = 'map-dress-' + style; root.userData.style = style; group.add(root);
  const wx = (gx) => gx * tile - (W * tile) / 2;
  const wz = (gz) => gz * tile - (H * tile) / 2;
  const cellX = (x) => (x + 0.5) * tile - (W * tile) / 2;
  const cellZ = (z) => (z + 0.5) * tile - (H * tile) / 2;
  // 与 map-loader.faceBox 同一套坐标：沿墙面法线 (dx,dz) 从 face 偏移 o0..o1，沿墙方向 a0..a1
  const faceBox = (x, z, dx, dz, a0, a1, y0, y1, o0, o1) => {
    const inX = dx !== 0;
    const face = inX ? (dx === 1 ? wx(x + 1) : wx(x)) : (dz === 1 ? wz(z + 1) : wz(z));
    const cA = inX ? cellZ(z) : cellX(x);
    return inX ? B(face + dx * o0, y0, cA + a0, face + dx * o1, y1, cA + a1)
      : B(cA + a0, y0, face + dz * o0, cA + a1, y1, face + dz * o1);
  };
  const facePoint = (x, z, dx, dz, a, o) => {
    const inX = dx !== 0;
    const face = inX ? (dx === 1 ? wx(x + 1) : wx(x)) : (dz === 1 ? wz(z + 1) : wz(z));
    const cA = inX ? cellZ(z) : cellX(x);
    return inX ? { x: face + dx * o, y: 0, z: cA + a, ry: Math.atan2(dx, dz) } : { x: cA + a, y: 0, z: face + dz * o, ry: Math.atan2(dx, dz) };
  };
  const bucket = new Map();
  const push = (key, geo) => { let a = bucket.get(key); if (!a) { a = []; bucket.set(key, a); } a.push(geo); };
  const signCount = { n: 0 };
  const addSignPlane = (x, z, dx, dz, a, o, y, w, h, text, color, vertical) => {
    const tex = signTexture(text, color, vertical);
    if (!tex) return false;
    const p = facePoint(x, z, dx, dz, a, o);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false });
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.x, y, p.z);
    mesh.rotation.y = vertical ? p.ry + Math.PI / 2 : p.ry;
    mesh.renderOrder = 3; mesh.userData.tag = 'mapSign';
    root.add(mesh);
    signCount.n++;
    return true;
  };
  const addMerged = (key, mat, opts = {}) => {
    const list = bucket.get(key); if (!list || !list.length) return null;
    const geo = mergeGeometries(list, false); list.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = opts.cast ?? false; mesh.receiveShadow = opts.receive ?? true;
    mesh.name = 'dress-' + key; mesh.userData.tag = 'mapDress';
    root.add(mesh);
    return mesh;
  };

  const NEON = { pink: 0xff3fa4, cyan: 0x35e6ff, amber: 0xffb347, violet: 0xa86bff, green: 0x5dffa0, red: 0xff5648 };
  const neonKeys = Object.keys(NEON);

  // ═══════════════ 风格化立面装饰 ═══════════════
  if (style === 'urban') {
    const isSplit = id === 'split';
    const SPLIT_TEXTS = ['霓虹町', '夜市场', '拉面', '电玩', 'OPEN', '24H', '未来', '雨夜', 'HOTEL', 'BAR'];
    const SUNSET_TEXTS = ['日落大道', '便利店', '汽车旅馆', 'LIQUOR', 'DINER', 'TACOS', 'MOTEL', 'OPEN', 'RECORDS', 'PIZZA'];
    const texts = isSplit ? SPLIT_TEXTS : SUNSET_TEXTS;
    const pal = isSplit ? ['pink', 'cyan', 'violet', 'pink', 'amber', 'cyan', 'green'] : ['amber', 'red', 'pink', 'cyan', 'amber', 'red'];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi || wi.cls === 'parapet') continue;
      for (const [dx, dz] of wi.faces) {
        const nx = x + dx, nz = z + dz;
        const fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x;
        const hsh = _hash(x, z, dx * 3 + dz * 7);
        // ① 霓虹招牌：横向贴在二层窗上方 / 竖向挑出墙面的刀旗招 / 纯灯管
        const pct = isSplit ? 11 : 7;
        if (faceH >= 3.5 && hsh % 100 < pct) {
          const kind = hsh % 4;
          const colKey = pal[hsh % pal.length], col = NEON[colKey];
          const text = texts[hsh % texts.length];
          // 尽量放在 1~2 层之间，避开最底下的踢脚与门洞
          let sy = fy + 3.12 + (hsh % 3) * 0.28;
          if (sy + 1.5 > wi.top + 3.2) sy = fy + 2.9;
          if (kind === 0) {
            const w = 2.05 + (hsh % 3) * 0.28, h = 0.66 + (hsh % 2) * 0.14;
            push('signFrame', faceBox(x, z, dx, dz, -w / 2 - 0.05, w / 2 + 0.05, sy - h / 2 - 0.05, sy + h / 2 + 0.05, 0, 0.09));
            push(colKey, faceBox(x, z, dx, dz, -w / 2 - 0.03, w / 2 + 0.03, sy + h / 2 + 0.02, sy + h / 2 + 0.065, 0.06, 0.115));
            push(colKey, faceBox(x, z, dx, dz, -w / 2 - 0.03, w / 2 + 0.03, sy - h / 2 - 0.065, sy - h / 2 - 0.02, 0.06, 0.115));
            addSignPlane(x, z, dx, dz, 0, 0.125, sy, w, h, text, '#' + col.toString(16).padStart(6, '0'), false);
          } else if (kind === 1) {
            // 竖招：垂直墙面挑出 0.62m，双面可见
            const bh = 2.25 + (hsh % 2) * 0.45, bw = 0.72;
            const p = facePoint(x, z, dx, dz, 0.0, bw / 2 + 0.15);
            const tang = dx !== 0 ? 'z' : 'x';
            if (tang === 'z') {
              push('signFrame', B(p.x - bw / 2, sy - 0.15, p.z - bh / 2, p.x + bw / 2, sy + bh - 0.15, p.z + bh / 2));
              push('signFrame', B(p.x - bw / 2, sy + bh - 0.22, p.z - 0.07, p.x + bw / 2, sy + bh - 0.14, p.z + 0.07));
              // 支架臂
              push('signFrame', faceBox(x, z, dx, dz, -0.04, 0.04, sy + bh - 0.22, sy + bh - 0.12, 0, bw / 2 + 0.2));
            } else {
              push('signFrame', B(p.x - bh / 2, sy - 0.15, p.z - bw / 2, p.x + bh / 2, sy + bh - 0.15, p.z + bw / 2));
              push('signFrame', faceBox(x, z, dx, dz, -0.07, 0.07, sy + bh - 0.22, sy + bh - 0.14, 0, bw / 2 + 0.2));
              push('signFrame', faceBox(x, z, dx, dz, -0.04, 0.04, sy + bh - 0.22, sy + bh - 0.12, 0, bw / 2 + 0.2));
            }
            // 灯管边框（绕着竖招两侧）
            push(colKey, faceBox(x, z, dx, dz, -0.04, 0.04, sy - 0.12, sy + bh - 0.2, bw / 2 + 0.13, bw / 2 + 0.19));
            addSignPlane(x, z, dx, dz, 0, bw / 2 + 0.2, sy + bh / 2 - 0.16, bw * 0.86, bh * 0.86, text, '#' + col.toString(16).padStart(6, '0'), true);
          } else {
            // 纯灯管图案：随机 2~4 条横/竖霓虹灯带
            const bars = 2 + (hsh % 3);
            for (let i = 0; i < bars; i++) {
              const bw = 0.8 + ((hsh >> (i * 3)) % 5) * 0.24;
              const bh = 0.075;
              const yy = sy + i * 0.16 - 0.2;
              push(neonKeys[(hsh + i) % neonKeys.length], faceBox(x, z, dx, dz, -bw / 2, bw / 2, yy, yy + bh, 0.035, 0.095));
            }
          }
        }
        // ② 空调外机：挑出墙面 0.3m，深色机箱 + 百叶 + 冷凝管
        if (faceH >= 3.0 && hsh % 100 >= 20 && hsh % 100 < 26) {
          const ay = fy + 2.55 + (hsh % 3) * 0.35;
          if (ay + 0.45 < wi.top - 0.1) {
            push('metal', faceBox(x, z, dx, dz, -0.42, 0.42, ay, ay + 0.46, 0.02, 0.34));
            push('metalDark', faceBox(x, z, dx, dz, -0.34, 0.34, ay + 0.07, ay + 0.39, 0.34, 0.365));
            push('metalDark', faceBox(x, z, dx, dz, -0.46, 0.46, ay - 0.05, ay + 0.02, 0.02, 0.38));
            // 冷凝管沿墙向下
            push('pipe', CYL(facePoint(x, z, dx, dz, 0.5, 0.1).x, 0, facePoint(x, z, dx, dz, 0.5, 0.1).z, 0.035, 0.035, Math.max(0.3, Math.min(2.4, faceH - 1.2)), 6));
          }
        }
        // ③ 落水管 / 竖向线槽：都市楼宇立面细节
        if (along % 7 === 2 && faceH > 3.5) {
          push('pipe', faceBox(x, z, dx, dz, -0.055, 0.055, fy + 0.1, wi.top - 0.3, 0.02, 0.12));
          for (let yy = fy + 1.4; yy < wi.top - 0.6; yy += 2.1) push('metalDark', faceBox(x, z, dx, dz, -0.09, 0.09, yy, yy + 0.09, 0.02, 0.15));
        }
      }
    }
    // 雨夜水洼 + 霓虹倒影（仅都市；纯视觉贴地薄片）
    const puddles = [], pGlowA = [], pGlowB = [];
    for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
      if (!isFloor[z][x] || isCrate[z][x] || rampCell[z * W + x] || stairAt[z][x] >= 0) continue;
      const h = _hash(x, z, 991);
      if (h % 37 !== 0) continue;
      if (!isFloor[z][x + 1] || !isFloor[z + 1][x] || stairAt[z][x + 1] >= 0 || stairAt[z + 1][x] >= 0) continue;
      if (Math.abs(cellH[z][x] - cellH[z][x + 1]) > 0.05 || Math.abs(cellH[z][x] - cellH[z + 1][x]) > 0.05) continue;
      const r = (0.24 + ((h >> 4) % 24) / 100) * tile;
      const cy = cellH[z][x] + 0.012, cx = cellX(x) + 0.08, cz = cellZ(z) + 0.05;
      const g = new THREE.CircleGeometry(r, 12);
      g.rotateX(-Math.PI / 2); g.scale(1.5, 1, 0.8); g.rotateY(((h >> 9) % 180) / 180 * Math.PI);
      g.translate(cx, cy, cz);
      puddles.push(g);
      // 霓虹倒影：水洼上 2~3 道细长发光条（纯视觉加法混合）
      const glowN = 1 + (h % 2);
      for (let i = 0; i < glowN; i++) {
        const gw = r * (0.9 + (i * 0.4)), gh = 0.035 + (i * 0.02);
        const q = new THREE.PlaneGeometry(gw, gh);
        q.rotateX(-Math.PI / 2);
        q.translate(cx + ((h >> (i * 3 + 2)) % 11 - 5) * 0.025, cy + 0.006, cz + (i - 0.5) * r * 0.36);
        (i === 0 ? pGlowA : pGlowB).push(q);
      }
    }
    if (puddles.length) {
      const geo = mergeGeometries(puddles, false); puddles.forEach(g => g.dispose());
      const mat = new THREE.MeshStandardMaterial({ color: 0x31486a, roughness: 0.2, metalness: 0.0, transparent: true, opacity: 0.32, envMapIntensity: 0.7 });
      const mesh = new THREE.Mesh(geo, mat); mesh.name = 'dress-puddles'; mesh.userData.tag = 'mapDress'; mesh.renderOrder = 1; root.add(mesh);
    }
    for (const [arr, col] of [[pGlowA, 0xff4fa0], [pGlowB, 0x3fdcff]]) {
      if (!arr.length) continue;
      const geo = mergeGeometries(arr, false); arr.forEach(g => g.dispose());
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: isSplit ? 0.34 : 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mesh.name = 'dress-puddle-glow'; mesh.renderOrder = 2; mesh.userData.tag = 'mapDress'; root.add(mesh);
    }
    addMerged('signFrame', stdMat(0x1a1f2c, { roughness: 0.45, metalness: 0.55 }), { cast: true });
    addMerged('metal', stdMat(0x6f7b8c, { roughness: 0.5, metalness: 0.45 }));
    addMerged('metalDark', stdMat(0x252b36, { roughness: 0.55, metalness: 0.5 }));
    addMerged('pipe', stdMat(0x363e4a, { roughness: 0.5, metalness: 0.55 }));
    for (const k of neonKeys) addMerged(k, basicMat(NEON[k]));
  } else if (style === 'temple') {
    const isTian = id === 'tianshu', isLotus = id === 'lotus';
    const TEXTS = isTian ? ['天枢', '云阙', '仙居', '茶', '福'] : (isLotus ? ['莲华', '古莲', '灵莲', '泉'] : ['修所', '茶屋', '福', '禅']);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi || wi.cls === 'parapet') continue;
      for (const [dx, dz] of wi.faces) {
        const nx = x + dx, nz = z + dz, fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x, hsh = _hash(x, z, dx * 5 + dz * 11);
        // 木梁腰线：每层一道深木色枋带
        if (faceH > 3.2) {
          for (let yy = fy + 3.05; yy < wi.top - 0.4; yy += 3.15) {
            push('timber', faceBox(x, z, dx, dz, -tile / 2, tile / 2, yy - 0.09, yy + 0.09, 0, 0.085));
            push('timber', faceBox(x, z, dx, dz, -tile / 2, tile / 2, yy + 0.22, yy + 0.28, 0, 0.06));
          }
        }
        // 金檐：天枢云阙每格檐口下加金色压条 + 檐角起翘
        if (isTian && faceH > 2.6) {
          push('gold', faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.36, wi.top - 0.24, 0.0, 0.19));
          if (along % 4 === 0) push('gold', faceBox(x, z, dx, dz, -0.16, 0.16, wi.top - 0.24, wi.top + 0.12, 0.04, 0.25));
          push('redLacquer', faceBox(x, z, dx, dz, -0.075, 0.075, fy, wi.top - 0.36, 0.0, 0.13));
        }
        // 红灯笼：沿墙每 3 格挂一盏，铁支架 + 灯身 + 金口 + 流苏
        if (along % 3 === 1 && faceH >= 2.4) {
          const ly = Math.min(wi.top - 0.75, fy + 2.55 + (hsh % 2) * 0.22);
          if (ly > fy + 1.9) {
            const p = facePoint(x, z, dx, dz, 0, 0.34);
            const sx = p.x, sz = p.z;
            push('timber', faceBox(x, z, dx, dz, -0.045, 0.045, ly + 0.30, ly + 0.37, 0, 0.4));
            push('gold', CYL(sx, ly - 0.02, sz, 0.075, 0.085, 0.08, 8));
            push(isLotus && hsh % 3 === 0 ? 'lanternPink' : 'lantern', CYL(sx, ly - 0.24, sz, 0.13, 0.155, 0.36, 10));
            push('lanternCore', CYL(sx, ly - 0.24, sz, 0.14, 0.165, 0.2, 8));
            push('gold', CYL(sx, ly - 0.46, sz, 0.075, 0.06, 0.07, 8));
            push('tassel', CYL(sx, ly - 0.62, sz, 0.022, 0.03, 0.26, 5));
          }
        }
        // 木牌匾（横匾/竖匾）
        if (faceH >= 3.2 && hsh % 100 < 4) {
          const text = TEXTS[hsh % TEXTS.length];
          const w = 1.25, h = 0.52;
          const sy = fy + 2.95;
          push('plaque', faceBox(x, z, dx, dz, -w / 2 - 0.06, w / 2 + 0.06, sy - h / 2 - 0.06, sy + h / 2 + 0.06, 0, 0.08));
          push('gold', faceBox(x, z, dx, dz, -w / 2 - 0.08, w / 2 + 0.08, sy + h / 2 + 0.05, sy + h / 2 + 0.1, 0.03, 0.1));
          addSignPlane(x, z, dx, dz, 0, 0.095, sy, w * 0.93, h * 0.93, text, '#ffd684', false);
        }
        // 廊柱木格栅：部分墙脚加竖向木条，增强中式木构感
        if (along % 4 === 2 && faceH > 2.8) {
          const baseY = fy + 0.52;
          push('timber', faceBox(x, z, dx, dz, -0.46, 0.46, baseY, baseY + 0.1, 0, 0.1));
          for (let i = -2; i <= 2; i++) push('timber', faceBox(x, z, dx, dz, i * 0.19 - 0.035, i * 0.19 + 0.035, baseY + 0.1, baseY + 1.55, 0.0, 0.075));
          push('timber', faceBox(x, z, dx, dz, -0.48, 0.48, baseY + 1.55, baseY + 1.67, 0, 0.09));
        }
      }
    }
    addMerged('timber', stdMat(0x4a2c20, { roughness: 0.78 }), { cast: true });
    addMerged('gold', stdMat(0xe0b04a, { roughness: 0.32, metalness: 0.65, emissive: 0x8a5a12, emissiveIntensity: 0.35 }));
    addMerged('redLacquer', stdMat(0x8f2a24, { roughness: 0.55 }));
    addMerged('plaque', stdMat(0x2a1712, { roughness: 0.6 }));
    addMerged('tassel', stdMat(0xc9a13a, { roughness: 0.8 }));
    addMerged('lantern', stdMat(0xd8242c, { roughness: 0.6, emissive: 0xc41a22, emissiveIntensity: 0.95 }), { cast: true });
    addMerged('lanternCore', basicMat(0xff7b4a, 0.42));
    addMerged('lanternPink', stdMat(0xe86aa4, { roughness: 0.6, emissive: 0xc4457c, emissiveIntensity: 0.85 }), { cast: true });
  } else if (style === 'mediterranean') {
    const isAscent = id === 'ascent';
    const AWN = [[0xd87a52, 0xf0e2c8], [0x2f8f8a, 0xf2e6cf], [0xc9453e, 0xf4e8d2], [0x3f6fa8, 0xf0e6d0]];
    // 亚海悬城官方实机：遮阳棚以暖赭/砖红/灰绿为主，数量克制，不是高饱和彩色条纹
    const AWN_ASC = [[0xc98058, 0xecdcc0], [0xb85a45, 0xf0e3c9], [0x6f8a7c, 0xeee2c8], [0xc9a25f, 0xf1e4c9]];
    const AWN_KEYS = ['awnTerracotta', 'awnTeal', 'awnRed', 'awnBlue'];
    const ASC_SIGNS = [['CAFFÈ', '#4b2b1d', '#f0d9ab'], ['GELATERIA', '#274238', '#f0dfbe'], ['PASTICCERIA', '#5b2d24', '#f3dfba'], ['FRUTTA e VERDURA', '#3b2318', '#f3e0b4'], ['BOTTEGA', '#2e3d4a', '#f0e2c6'], ['FIORI', '#3d4a2b', '#f3e3bd'], ['PANETTERIA', '#55341f', '#f1d7a3'], ['ENOTECA', '#3e2a2e', '#eed9b5'], ['SARTORIA', '#2b3a4a', '#e9dcc0'], ['FARMACIA', '#2f4a3b', '#e6efe0']];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi || wi.cls === 'parapet') continue;
      for (const [dx, dz] of wi.faces) {
        // 攻方出生点 BAR VOLANTE 咖啡吧整面墙由 ascent-landmarks 接管，不再叠程序化遮阳棚/招牌/藤蔓/花箱/壁灯
        // S16.51：旧条件写死 z===25 / x 36..49 与当前网格尺寸对不上，导致绿叶粉花与壁灯整片浮在壁画上穿模；改用世界坐标判定。
        if (isAscent && dz === 1 && Math.abs(wz(z + 1) - 26.0) < 0.55 && cellX(x) > -12.6 && cellX(x) < 2.6) continue;
        const nx = x + dx, nz = z + dz, fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x, hsh = _hash(x, z, dx * 7 + dz * 13);
        // 条纹遮阳棚：正好罩在一层窗（亚海悬城 addOpening 每 3 格一扇）上方，向外下倾 24°
        const w1Cond = isAscent ? (along % 3 === 1 && along % 12 !== 4) : (along % 2 === 1 && along % 9 !== 3);
        if (faceH > 4.0 && w1Cond && (!isAscent || hsh % 2 === 0)) {
          const pairIdx = (along + (hsh % 2)) % AWN.length, pairKeys = [AWN_KEYS[pairIdx], 'awnCream'];
          if (isAscent) pairKeys[0] = AWN_KEYS[(along + (hsh % 3)) % 2 + (((hsh >> 3) % 2) ? 2 : 0)];
          const y0 = fy + 2.86, dep = 0.62, wid = 1.18, tilt = 0.42;
          const inX = dx !== 0;
          const face = inX ? (dx === 1 ? wx(x + 1) : wx(x)) : (dz === 1 ? wz(z + 1) : wz(z));
          const cA = inX ? cellZ(z) : cellX(x);
          for (let s = 0; s < 5; s++) {
            const a0 = -wid / 2 + (wid / 5) * s, a1 = a0 + wid / 5;
            const g = inX ? new THREE.BoxGeometry(dep, 0.05, a1 - a0) : new THREE.BoxGeometry(a1 - a0, 0.05, dep);
            if (inX) { g.rotateZ(-dx * tilt); g.translate(face + dx * dep * 0.46, y0 - 0.15, cA + (a0 + a1) / 2); }
            else { g.rotateX(-dz * tilt); g.translate(cA + (a0 + a1) / 2, y0 - 0.15, face + dz * dep * 0.46); }
            push(s % 2 === 0 ? pairKeys[0] : pairKeys[1], g);
          }
          // 棚前垂边
          push('awnEdge', faceBox(x, z, dx, dz, -wid / 2, wid / 2, y0 - 0.43, y0 - 0.32, dep * 0.9, dep * 0.96));
          // 铁支架
          for (const sgn of [-1, 1]) push('iron', faceBox(x, z, dx, dz, sgn * wid * 0.44 - 0.02, sgn * wid * 0.44 + 0.02, y0 - 0.31, y0 - 0.26, 0.02, dep * 0.88));
        }
        // 花箱：窗台下方挂陶土花箱 + 绿植 + 粉/红花点
        if (faceH > 3.8 && w1Cond && hsh % 3 !== 0 && (!isAscent || hsh % 4 === 0)) {
          const by = fy + 1.33;
          push('terracotta', faceBox(x, z, dx, dz, -0.52, 0.52, by, by + 0.2, 0.03, 0.24));
          push('leaves', faceBox(x, z, dx, dz, -0.48, 0.48, by + 0.2, by + 0.44, 0.05, 0.23));
          for (let i = 0; i < 3; i++) {
            const a = -0.34 + i * 0.34 + ((hsh >> i) % 3 - 1) * 0.04;
            push(i % 2 ? 'flowerPink' : 'flowerRed', faceBox(x, z, dx, dz, a - 0.09, a + 0.09, by + 0.38, by + 0.5, 0.13, 0.27));
          }
        }
        // 门侧壁灯（与门洞相邻：亚海悬城门洞 along%12===4）
        if (faceH > 3.2 && (isAscent ? along % 12 === 3 : along % 9 === 2)) {
          const ly = fy + 2.38;
          push('iron', faceBox(x, z, dx, dz, -0.03, 0.03, ly + 0.2, ly + 0.26, 0, 0.3));
          push('iron', faceBox(x, z, dx, dz, -0.13, 0.13, ly + 0.26, ly + 0.32, 0.24, 0.36));
          const p = facePoint(x, z, dx, dz, 0, 0.31);
          push('lampGlass', CYL(p.x, ly + 0.08, p.z, 0.085, 0.11, 0.23, 6));
          push('lampCore', CYL(p.x, ly + 0.08, p.z, 0.095, 0.12, 0.16, 6));
        }
        // 藤蔓/三角梅：部分立面挂下来
        if (faceH > 3.0 && hsh % 100 >= 30 && hsh % 100 < 37) {
          // 不规则爬山虎叶团：从檐下垂落成片状，不再是细长“绿梯子”
          const vh = Math.min(faceH - 0.6, 1.1 + (hsh % 4) * 0.38);
          const vx = -0.36 + (hsh % 3) * 0.22;
          for (let k = 0; k < 5; k++) {
            const f = k / 5;
            const yy = wi.top - 0.42 - vh * f;
            const sw = 0.26 + ((hsh >> k) % 3) * 0.10 - f * 0.06;
            const cx = vx + (((hsh >> (k + 2)) % 3) - 1) * 0.13 * f;
            push('leaves', faceBox(x, z, dx, dz, cx - sw, cx + sw, yy - vh * 0.24, yy + 0.05, 0.025, 0.10 + (k % 2) * 0.035));
            // 侧向伸出的叶片团，打破直线轮廓
            const sx2 = k % 2 ? cx + sw * 0.9 : cx - sw * 1.5;
            push('leaves', faceBox(x, z, dx, dz, sx2, sx2 + 0.20, yy - vh * 0.2, yy - 0.02, 0.03, 0.085));
            if ((hsh + k) % 4 === 0) push('flowerPink', faceBox(x, z, dx, dz, cx - 0.06, cx + 0.06, yy - 0.1, yy + 0.03, 0.10, 0.16));
          }
        }
        // 亚海悬城门头店铺招牌：门洞正上方（沿 12 格一樘门），深色底板 + 米黄/衬线字，贴墙 9cm 不占通道
        if (isAscent && faceH > 3.8 && along % 12 === 4) {
          const def = ASC_SIGNS[(hsh >>> 3) % ASC_SIGNS.length];
          const p = facePoint(x, z, dx, dz, 0, 0.115);
          const tex = ascentSignTexture(def[0], def[1], def[2]);
          if (tex) {
            // S16.45：官方 B 点俯视 9HVGJ3HKvh 的「FRUTTA e VERDURA」长招牌 —— 长店名加宽加高牌面并贴墙
            const longName = def[0].length > 10;
            const boardW = longName ? 2.36 : 1.58, boardH = longName ? 0.56 : 0.46, sy = fy + (longName ? 3.2 : 3.16);
            push('signBoard', faceBox(x, z, dx, dz, -boardW / 2 - 0.05, boardW / 2 + 0.05, sy - boardH / 2 - 0.05, sy + boardH / 2 + 0.05, 0.035, 0.10));
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
            mesh.position.set(p.x, sy, p.z); mesh.rotation.y = p.ry; mesh.renderOrder = 2; mesh.userData.tag = 'ascSign';
            root.add(mesh); signCount.n++;
          }
        }
        // 屋顶赤陶檐口线（地中海/海岛风格辨识度）
        if (!isAscent && wi.cls !== 'thin' && faceH > 4.0) {
          push('terracotta', faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top + 0.42, wi.top + 0.54, -0.02, 0.22));
        }
      }
    }
    for (let i = 0; i < AWN.length; i++) addMerged(AWN_KEYS[i], stdMat((isAscent ? AWN_ASC[i][0] : AWN[i][0]), { roughness: 0.86 }), { cast: true });
    addMerged('awnCream', stdMat(0xf0e2c8, { roughness: 0.86 }), { cast: true });
    addMerged('awnEdge', stdMat(0xb8563a, { roughness: 0.86 }));
    addMerged('iron', stdMat(0x25282d, { roughness: 0.45, metalness: 0.7 }));
    addMerged('terracotta', stdMat(0xb86548, { roughness: 0.8 }));
    addMerged('leaves', stdMat(0x4d7a42, { roughness: 0.9 }), { cast: true });
    addMerged('flowerPink', stdMat(0xd9578f, { roughness: 0.8, emissive: 0x5a1830, emissiveIntensity: 0.18 }));
    addMerged('flowerRed', stdMat(0xc23a37, { roughness: 0.8 }));
    addMerged('lampGlass', stdMat(0xffcf86, { roughness: 0.4, emissive: 0xffa63e, emissiveIntensity: 1.15 }));
    addMerged('lampCore', basicMat(0xffe3a8, 0.7));
    addMerged('signBoard', stdMat(0x2c2018, { roughness: 0.72, metalness: 0.18 }), { cast: false });
  } else if (style === 'frozen') {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi) continue;
      for (const [dx, dz] of wi.faces || []) {
        const nx = x + dx, nz = z + dz, fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x, hsh = _hash(x, z, dx * 9 + dz * 17);
        // 女儿墙顶积雪
        if (wi.cls === 'parapet') {
          push('snow', faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.02, wi.top + 0.09, -0.03, 0.24));
        } else if (!wi.thin) {
          push('snow', faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top + 0.42, wi.top + 0.52, -0.03, 0.25));
        }
        // 窗台积雪
        if (faceH > 4.0 && along % 2 === 1 && along % 9 !== 3) {
          push('snow', faceBox(x, z, dx, dz, -0.62, 0.62, fy + 1.46, fy + 1.56, 0.0, 0.2));
          // 积雪下沿垂冰锥
          for (let i = 0; i < 3; i++) {
            const a = -0.45 + i * 0.45 + ((hsh >> i) % 3 - 1) * 0.07;
            const len = 0.16 + ((hsh >> (i + 2)) % 5) * 0.065;
            push('ice', CYL(facePoint(x, z, dx, dz, a, 0.14).x, fy + 1.46 - len / 2, facePoint(x, z, dx, dz, a, 0.14).z, 0.035, 0.005, len, 5));
          }
        }
        // 檐口垂冰
        if (faceH > 3.2 && along % 2 === 0) {
          const len = 0.22 + (hsh % 6) * 0.085;
          push('ice', CYL(facePoint(x, z, dx, dz, (hsh % 3 - 1) * 0.28, 0.13).x, wi.top - 0.27 - len / 2, facePoint(x, z, dx, dz, (hsh % 3 - 1) * 0.28, 0.13).z, 0.045, 0.005, len, 5));
        }
        // 工业橙警示灯/暖光壁灯（门头）
        if (faceH > 3.0 && along % 9 === 3) {
          push('hazard', faceBox(x, z, dx, dz, -0.26, 0.26, fy + 2.86, fy + 2.96, 0.0, 0.13));
          push('lampAmber', faceBox(x, z, dx, dz, -0.2, 0.2, fy + 2.72, fy + 2.86, 0.02, 0.11));
        }
        // 外露保温管 / 通风管
        if (faceH > 3.4 && along % 6 === 1) {
          push('pipe', faceBox(x, z, dx, dz, -0.09, 0.09, fy + 0.2, wi.top - 0.5, 0.03, 0.21));
          for (let yy = fy + 1.6; yy < wi.top - 0.7; yy += 2.2) push('metalDark', faceBox(x, z, dx, dz, -0.13, 0.13, yy, yy + 0.1, 0.03, 0.25));
        }
      }
    }
    addMerged('snow', stdMat(0xeef6fb, { roughness: 0.82, metalness: 0.0 }), { cast: false });
    addMerged('ice', stdMat(0xcdeaff, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.82 }));
    addMerged('pipe', stdMat(0x516171, { roughness: 0.5, metalness: 0.55 }));
    addMerged('metalDark', stdMat(0x2a323c, { roughness: 0.55, metalness: 0.55 }));
    addMerged('hazard', stdMat(0xe08a2e, { roughness: 0.62 }));
    addMerged('lampAmber', stdMat(0xffc46a, { roughness: 0.4, emissive: 0xff8a2a, emissiveIntensity: 1.25 }));
  } else if (style === 'desert' && id !== 'bind') {
    const AWN = [0x2f8c86, 0xd07a45, 0xe3d2b0, 0xb84a3e];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi || wi.cls === 'parapet') continue;
      for (const [dx, dz] of wi.faces) {
        const nx = x + dx, nz = z + dz, fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x, hsh = _hash(x, z, dx * 11 + dz * 19);
        // 彩条布棚（斜挑 + 垂边）
        if (faceH > 4.0 && along % 3 === 1) {
          const cKey = ['clothTeal', 'clothOrange', 'clothCream', 'clothRed'][(along + hsh) % 4];
          const dep = 0.72, wid = 1.7, tilt = 0.34, y0 = fy + 2.88;
          const inX = dx !== 0;
          const face = inX ? (dx === 1 ? wx(x + 1) : wx(x)) : (dz === 1 ? wz(z + 1) : wz(z));
          const cA = inX ? cellZ(z) : cellX(x);
          const g = inX ? new THREE.BoxGeometry(dep, 0.055, wid) : new THREE.BoxGeometry(wid, 0.055, dep);
          if (inX) { g.rotateZ(-dx * tilt); g.translate(face + dx * dep * 0.46, y0 - 0.13, cA); }
          else { g.rotateX(-dz * tilt); g.translate(cA, y0 - 0.13, face + dz * dep * 0.46); }
          push(cKey, g);
          push(cKey, faceBox(x, z, dx, dz, -wid / 2, wid / 2, y0 - 0.39, y0 - 0.3, dep * 0.9, dep * 0.97));
        }
        // 马赛克腰线（蓝绿/橙/白小瓷砖）
        if (faceH > 3.0 && along % 5 === 0) {
          for (let i = -2; i <= 2; i++) {
            const c = ['tileTeal', 'tileOrange', 'tileCream'][Math.abs(i + (hsh % 3)) % 3];
            push(c, faceBox(x, z, dx, dz, i * 0.2 - 0.085, i * 0.2 + 0.085, fy + 2.72, fy + 2.98, 0.0, 0.055));
          }
        }
        // 铜/玻璃吊灯
        if (along % 4 === 2 && faceH >= 2.4) {
          const ly = fy + 2.6;
          const p = facePoint(x, z, dx, dz, 0, 0.29);
          push('metalDark', faceBox(x, z, dx, dz, -0.028, 0.028, ly + 0.2, ly + 0.26, 0, 0.33));
          push('brass', CYL(p.x, ly + 0.08, p.z, 0.08, 0.14, 0.22, 6));
          push('lampAmber', CYL(p.x, ly + 0.06, p.z, 0.07, 0.125, 0.18, 6));
        }
      }
    }
    addMerged('clothTeal', stdMat(AWN[0], { roughness: 0.88 }), { cast: true });
    addMerged('clothOrange', stdMat(AWN[1], { roughness: 0.88 }), { cast: true });
    addMerged('clothCream', stdMat(AWN[2], { roughness: 0.88 }), { cast: true });
    addMerged('clothRed', stdMat(AWN[3], { roughness: 0.88 }), { cast: true });
    addMerged('tileTeal', stdMat(0x2c8b8a, { roughness: 0.4 }));
    addMerged('tileOrange', stdMat(0xd06a3c, { roughness: 0.4 }));
    addMerged('tileCream', stdMat(0xe8dcc2, { roughness: 0.4 }));
    addMerged('metalDark', stdMat(0x2b2c2e, { roughness: 0.55, metalness: 0.5 }));
    addMerged('brass', stdMat(0xb08d4a, { roughness: 0.36, metalness: 0.68 }));
    addMerged('lampAmber', stdMat(0xffcf82, { roughness: 0.4, emissive: 0xffa63e, emissiveIntensity: 1.35 }));
  } else if (style === 'cave') {
    const CRYSTAL_COLS = [0xa070ff, 0x5fe6ff, 0xff5fa8];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const wi = wallInfo[z][x]; if (!wi) continue;
      for (const [dx, dz] of wi.faces) {
        const nx = x + dx, nz = z + dz, fy = cellH[nz][nx], faceH = wi.top - fy;
        const along = dx !== 0 ? z : x, hsh = _hash(x, z, dx * 13 + dz * 23);
        // 发光晶簇：贴墙生长（离墙 ≤0.3m，纯视觉）
        if (hsh % 100 < 8) {
          const p = facePoint(x, z, dx, dz, (hsh % 5 - 2) * 0.1, 0.05);
          const ck = 'crystal' + (hsh % 3);
          const n = 2 + (hsh % 3);
          for (let i = 0; i < n; i++) {
            const ang = (hsh >> (i * 2)) % 6;
            const len = 0.2 + ((hsh >> (i * 3 + 2)) % 5) * 0.09;
            const offA = (i - (n - 1) / 2) * 0.13;
            const px = p.x + (dx === 0 ? offA : dx * (0.025 + ang * 0.01));
            const pz = p.z + (dz === 0 ? offA : dz * (0.025 + ang * 0.01));
            const py = fy + 0.18 + ((hsh >> (i + 5)) % 3) * 0.16;
            push(ck, OCT(px, py, pz, 0.08 + len * 0.18, len, 0.08 + len * 0.18, (ang - 2.5) * 0.3, ang * 0.5, dx * 0.35 + dz * 0.22));
          }
        }
        // 高阶墙面挂晶簇
        if (faceH > 5.0 && hsh % 100 >= 70 && hsh % 100 < 74) {
          const p = facePoint(x, z, dx, dz, 0, 0.16);
          const ck = 'crystal' + (hsh % 2);
          for (let i = 0; i < 3; i++) push(ck, OCT(p.x + (dx ? dx * 0.06 : (i - 1) * 0.16), fy + 3.2 + (i % 2) * 0.4, p.z + (dz ? dz * 0.06 : (i - 1) * 0.16), 0.13, 0.42, 0.13, 0.2 * i, 0.6 * i, 0.4));
        }
        // 悬垂钟乳石：檐口下探
        if (wi.top > fy + 5 && along % 2 === 0) {
          const len = 0.6 + (hsh % 6) * 0.22;
          push('stalactite', CYL(facePoint(x, z, dx, dz, (hsh % 3 - 1) * 0.26, 0.18).x, wi.top - len / 2, facePoint(x, z, dx, dz, (hsh % 3 - 1) * 0.26, 0.18).z, 0.16, 0.02, len, 6));
        }
      }
    }
    addMerged('crystal0', stdMat(0xa070ff, { roughness: 0.18, metalness: 0.1, emissive: 0x7a3cff, emissiveIntensity: 1.9, transparent: true, opacity: 0.94 }), { cast: true });
    addMerged('crystal1', stdMat(0x5fe6ff, { roughness: 0.18, metalness: 0.1, emissive: 0x1b9fd0, emissiveIntensity: 1.8, transparent: true, opacity: 0.94 }), { cast: true });
    addMerged('crystal2', stdMat(0xff5fa8, { roughness: 0.18, metalness: 0.1, emissive: 0xb32066, emissiveIntensity: 1.7, transparent: true, opacity: 0.94 }), { cast: true });
    addMerged('stalactite', stdMat(0x3a3656, { roughness: 0.95, metalness: 0.0 }), { cast: true });
  }

  const shadowCount = addContactShadows(group, { W, H, tile, cellH, isCrate, props });
  root.userData.stats = { signs: signCount.n, shadows: shadowCount };
  return root;
}