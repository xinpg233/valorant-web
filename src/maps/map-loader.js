// 网格地图生成器（多层地形版）：ASCII 网格 + 标高 / 楼梯 / 悬空平台 / 栏杆 / 道具 → 合并几何体 + 碰撞体 + 点位信息
// 图例：'#'/'X' 高墙  'W' 半墙(2.2m)  'o' 矮箱(1.0m，可跳上)  '.' 地面  'A'/'B'/'C' 包点地面  's' 进攻出生点  'd' 防守出生点  ' ' 虚空
// 高度数据（均以 def 里的格号为坐标，含两端）：
//   levels:    [x1,y1,x2,y2,h]                  可行走格的地面绝对高度（米），后写覆盖前写；未写默认 0
//   stairs:    [x1,y1,x2,y2,hLow,hHigh,dir]     楼梯；dir 为上坡方向 'N'|'S'|'E'|'W'；按 0.20m/级自动拆踏步（碰撞 + 渲染）
//   platforms: [x1,y1,x2,y2,h,color?]           悬空平台（双层：下方仍可行走，例如 A 高台下方「地狱」）
//   railings:  [x1,y1,x2,y2,h,mode]             栏杆 / 矮护墙，mode 'ground' 取本地地面高度，'platform' 取平台高度
//   props:     [x1,y1,x2,y2,h,kind,baseY?]      实体道具（发电机 / 箱子 / 柱子），baseY 省略时取本地地面高度
//   zones:     [x1,y1,x2,y2,colorHex]           地面分色（草地 / 木栈道 / 运河底等）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOutline } from '../render/toon.js?v=65909318';
import { createWorld } from '../core/collision.js?v=71e04303';
import { initSpecials } from './specials.js?v=384e4593';
import { buildAscentArchitecture } from './ascent-arch.js?v=d21bba0c';
import { buildBindArchitecture } from './bind-arch.js?v=a9ffa26c';
import { dressMap } from './map-dress.js?v=5db9d0b1';
import { applyAscentSkin } from './ascent-skin.js?v=967c3097';
import { applyAscentLandmarks } from './ascent-landmarks.js?v=fb316655';
import { applyAscentRadianite } from './ascent-radianite.js?v=aed50f9c';
import { applyAscentSpawnSquare } from './ascent-spawn-square.js?v=ddc6835e';
import { getElevation } from './elevation-data.js?v=8343498c';
import { SURFACE_STYLES } from '../data/maps.js?v=3dc3b66c';

export const TILE = 1.0;
export const WALL_H = 4.2;
export const HALF_WALL_H = 2.2;
export const CRATE_H = 1.0;
export const SLAB = 0.35;

const _m = new THREE.Matrix4();
const _c = new THREE.Color();
function tinted(hex, mul) { return _c.setHex(hex).multiplyScalar(mul).getHex(); }
// 调色 + 暖/冷偏移：warm=0xfff4e4 把灰白墙面推向奶油石色
function warmTint(hex, mul, warm) { return _c.setHex(hex).multiplyScalar(mul).multiply(_c2.setHex(warm)).getHex(); }
const _c2 = new THREE.Color();

// ── 程序化 PBR 材质系统：albedo + normal + roughness + metalness 全套贴图（512×512，按地图风格分套系）──
// 所有贴图按真实世界尺寸平铺（见 worldBoxUV）；颜色贴图接近中性灰白，乘以 MeshtandardMaterial.color 保留每张地图主题配色。
const _pbrCache = new Map();
const _noiseCache = new Map();

function _mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function _seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function _cv(S = 512) { const c = document.createElement('canvas'); c.width = c.height = S; return c; }
function _gray(ctx, g, S = 512) { const v = Math.max(0, Math.min(255, Math.round(g * 255))); ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(0, 0, S, S); }

// 每个风格一套可无缝平铺的灰阶噪声（粗颗粒云纹 + 细颗粒），贴图生成时叠加，避免大面积死平
function _noiseTile(style) {
  if (_noiseCache.has(style)) return _noiseCache.get(style);
  const S = 512, cv = _cv(S), ctx = cv.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S);
  const rnd = _mulberry(_seedOf('noise:' + style));
  const layers = [[8, 0.34], [16, 0.26], [32, 0.22], [64, 0.18], [128, 0.14], [256, 0.10]];
  ctx.imageSmoothingEnabled = true;
  for (const [size, alpha] of layers) {
    const t = _cv(size), tc = t.getContext('2d'), im = tc.createImageData(size, size), d = im.data;
    for (let i = 0; i < size * size; i++) {
      const v = Math.max(0, Math.min(255, 128 + (rnd() - 0.5) * 220 + (rnd() - 0.5) * 90));
      d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
    }
    tc.putImageData(im, 0, 0);
    ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(t, 0, 0, S, S);
    // 错位再叠一层，减少明显平铺边界
    ctx.drawImage(t, -S, 0, S, S); ctx.drawImage(t, S, 0, S, S);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  _noiseCache.set(style, cv);
  return cv;
}

function _normalFromHeight(hcv, strength) {
  const S = hcv.width, hd = hcv.getContext('2d').getImageData(0, 0, S, S).data;
  const out = _cv(S), oc = out.getContext('2d'), im = oc.createImageData(S, S), d = im.data;
  const H = (x, y) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * strength;
    const dy = (H(x, y - 1) - H(x, y + 1)) * strength;
    const dz = 1.0, len = Math.hypot(dx, dy, dz);
    const i = (y * S + x) * 4;
    d[i] = Math.round((dx / len * 0.5 + 0.5) * 255);
    d[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
    d[i + 2] = Math.round((dz / len * 0.5 + 0.5) * 255);
    d[i + 3] = 255;
  }
  oc.putImageData(im, 0, 0);
  return out;
}

function _tex(canvas, srgb, aniso = 8) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function _pbrSet(kind, style) {
  if (kind === 'prop' || kind === 'trim') kind = 'metal';
  if (kind === 'platform' || kind === 'rail') kind = 'wood';
  if (kind === 'stair') kind = 'floor';
  const key = style + '|' + kind;
  if (_pbrCache.has(key)) return _pbrCache.get(key);
  if (typeof document === 'undefined') { _pbrCache.set(key, null); return null; }
  const S = 512;
  const alb = _cv(S), hgt = _cv(S), rgh = _cv(S), met = _cv(S);
  const A = alb.getContext('2d'), H = hgt.getContext('2d'), R = rgh.getContext('2d'), M = met.getContext('2d');
  const rnd = _mulberry(_seedOf(style + '|' + kind));
  const rr = (a, b) => a + rnd() * (b - a);
  const grayFill = (ctx, g) => _gray(ctx, g, S);
  // 透明度可控的叠加绘制辅助
  const withAlpha = (ctx, a, fn) => { const p = ctx.globalAlpha; ctx.globalAlpha = a; fn(); ctx.globalAlpha = p; };

  // 各风格的基础灰度与粗糙度/金属度倾向
  const styleTone = { mediterranean: 0.93, desert: 0.92, temple: 0.90, urban: 0.86, frozen: 0.95, cave: 0.76 }[style] || 0.92;

  if (kind === 'floor' && style === 'mediterranean') {
    // S16.48 亚海悬城地面重做：端瓦出生点/中区是低对比、暖灰褐色的意式大石板路，缝隙细而克制，
    // 旧版 25cm 圆角鹅卵石 + 粗黑描边在近景像棋盘格砖墙，非常出戏。
    // 新：4×6 错缝长条石板（约 50×33cm），灰褐暖调、随机明暗与磨痕，细缝只留浅阴影 + 低高度差。
    grayFill(A, 0.36); grayFill(H, 0.52); grayFill(R, 0.88); grayFill(M, 0.02);
    const cols = 4, rows = 6, cw = S / cols, ch = S / rows;
    const rrPath = (ctx, x, y, w, h, r) => {
      ctx.beginPath(); ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    };
    for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
      const off = (r % 2) * cw * 0.5;
      const x0 = c * cw + off + rr(-2.5, 2.5), y0 = r * ch + rr(-2.6, 2.6);
      const gap = rr(0.9, 1.8);
      const sw = cw - gap * 2, sh = ch - gap * 2;
      const tone = rr(0.58, 0.80);
      const warm = rr(0.012, 0.07);
      const colA = `rgb(${Math.round(255 * Math.min(1, tone + warm + 0.035))},${Math.round(255 * (tone + 0.012))},${Math.round(255 * (tone - 0.035))})`;
      const hTone = Math.round(255 * rr(0.52, 0.62));
      const rTone = Math.round(255 * rr(0.78, 0.94));
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        const px = x0 + dx + gap, py = y0 + dy + gap;
        if (px > S + 12 || py > S + 12 || px + sw < -12 || py + sh < -12) continue;
        rrPath(A, px, py, sw, sh, 2.5); A.fillStyle = colA; A.fill();
        // 极细的石灰缝：只压暗一点，不再用粗黑网格
        A.strokeStyle = 'rgba(36,30,25,0.16)'; A.lineWidth = 0.9; A.stroke();
        // 石板受光的上沿/背光的右侧，幅度很小
        A.strokeStyle = 'rgba(255,246,232,0.055)'; A.lineWidth = 1.0;
        A.beginPath(); A.moveTo(px + 4, py + 1.6); A.lineTo(px + sw - 4, py + 1.6); A.stroke();
        A.strokeStyle = 'rgba(20,16,14,0.065)'; A.lineWidth = 1.1;
        A.beginPath(); A.moveTo(px + sw - 1.2, py + 3); A.lineTo(px + sw - 1.2, py + sh - 3); A.stroke();
        // 板面石纹/云斑/磨损（每块 3~5 处，柔和大半径渐变）
        for (let k = 0; k < 4; k++) {
          const bx = px + rr(8, sw - 8), by = py + rr(6, sh - 6), br = rr(14, 42);
          const gg = A.createRadialGradient(bx, by, 1, bx, by, br);
          const dark = rnd() < 0.55;
          gg.addColorStop(0, dark ? `rgba(48,40,34,${rr(0.05, 0.13)})` : `rgba(238,224,202,${rr(0.04, 0.10)})`);
          gg.addColorStop(1, 'rgba(0,0,0,0)');
          A.fillStyle = gg; A.fillRect(bx - br, by - br, br * 2, br * 2);
        }
        rrPath(H, px, py, sw, sh, 2.5); H.fillStyle = `rgb(${hTone},${hTone},${hTone})`; H.fill();
        H.strokeStyle = '#4c4c4c'; H.lineWidth = 1.1; H.stroke();
        rrPath(R, px, py, sw, sh, 2.5); R.fillStyle = `rgb(${rTone},${rTone},${rTone})`; R.fill();
        rrPath(M, px, py, sw, sh, 2.5); M.fillStyle = '#050505'; M.fill();
      }
    }
    // 大范围旧渍/湿痕/尘土色斑，彻底打破重复感
    for (let i = 0; i < 26; i++) {
      const px = rr(0, S), py = rr(0, S), rad = rr(22, 110);
      const g = A.createRadialGradient(px, py, 1, px, py, rad);
      const dusty = i % 2 === 0;
      g.addColorStop(0, dusty ? `rgba(62,50,38,${rr(0.08, 0.17)})` : `rgba(190,172,148,${rr(0.05, 0.11)})`);
      g.addColorStop(1, 'rgba(60,48,36,0)');
      A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    // 少量石板细裂纹与缺角，打破规则矩形
    for (let i = 0; i < 22; i++) {
      const px = rr(0, S), py = rr(0, S), len = rr(10, 42), ang = rr(-0.5, 0.5) + (i % 2 ? Math.PI / 2 : 0);
      A.strokeStyle = `rgba(30,25,22,${rr(0.10, 0.22)})`; A.lineWidth = rr(0.7, 1.3);
      A.beginPath(); A.moveTo(px, py);
      A.lineTo(px + Math.cos(ang) * len * 0.5 + rr(-3, 3), py + Math.sin(ang) * len * 0.5 + rr(-3, 3));
      A.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); A.stroke();
    }
    // 细颗粒噪点
    for (let i = 0; i < 1400; i++) {
      const px = rr(0, S), py = rr(0, S);
      A.fillStyle = i % 2 ? 'rgba(30,25,20,0.05)' : 'rgba(240,228,210,0.05)';
      A.fillRect(px, py, rr(1, 2.4), rr(1, 2.4));
    }
  } else if (kind === 'floor') {
    const base = styleTone * 0.94;
    grayFill(A, base); grayFill(H, 0.52); grayFill(R, style === 'frozen' ? 0.30 : 0.72); grayFill(M, 0.02);
    const cols = style === 'urban' ? 3 : (style === 'desert' ? 5 : 4);
    const rows = cols;
    const cw = S / cols, ch = S / rows;
    const stone = style !== 'frozen' && style !== 'urban';
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (style === 'temple' ? 0 : cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x0 = c * cw + off, y0 = r * ch;
        const tone = base + rr(-0.055, 0.055);
        // 每块石板/地砖的明暗差与轻微色温差
        A.fillStyle = `rgb(${Math.round(255 * tone)},${Math.round(255 * tone * 0.995)},${Math.round(255 * tone * 0.975)})`;
        A.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4);
        H.fillStyle = `rgb(${Math.round(255 * rr(0.60, 0.76))},${Math.round(255 * rr(0.60, 0.76))},${Math.round(255 * rr(0.60, 0.76))})`;
        H.fillRect(x0 + 3, y0 + 3, cw - 6, ch - 6);
        // 石材内部云纹 / 冰裂纹 / 磨损
        for (let k = 0; k < 7; k++) {
          const px = x0 + rr(8, cw - 8), py = y0 + rr(8, ch - 8);
          const g = A.createRadialGradient(px, py, 1, px, py, rr(12, 34));
          g.addColorStop(0, `rgba(${rnd() < 0.5 ? '40,38,34' : '255,252,246'},${rr(0.05, 0.14)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          A.fillStyle = g; A.beginPath(); A.arc(px, py, 38, 0, 6.283); A.fill();
        }
        // 石缝：albedo 深、height 低、rough 更高
        if (style !== 'temple') {
          A.strokeStyle = 'rgba(44,40,34,0.40)'; A.lineWidth = 2.2; A.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
          H.strokeStyle = '#4e4e4e'; H.lineWidth = 2.6; H.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
        }
        // 倒角高光与阴影
        A.strokeStyle = 'rgba(255,255,250,0.16)'; A.lineWidth = 1.5;
        A.beginPath(); A.moveTo(x0 + 4, y0 + ch - 5); A.lineTo(x0 + 4, y0 + 4); A.lineTo(x0 + cw - 5, y0 + 4); A.stroke();
        A.strokeStyle = 'rgba(20,18,16,0.22)';
        A.beginPath(); A.moveTo(x0 + cw - 4, y0 + 5); A.lineTo(x0 + cw - 4, y0 + ch - 4); A.lineTo(x0 + 5, y0 + ch - 4); A.stroke();
        // 随机裂纹（每块最多 1 条）
        if (rnd() < 0.34) {
          let cx = x0 + rr(10, cw - 10), cy = y0 + rr(8, ch - 8);
          A.strokeStyle = 'rgba(35,32,28,0.42)'; A.lineWidth = 1.1; H.strokeStyle = '#303030'; H.lineWidth = 1.6;
          A.beginPath(); A.moveTo(cx, cy); H.beginPath(); H.moveTo(cx, cy);
          for (let s = 0; s < 5; s++) { cx += rr(-14, 14); cy += rr(4, 14); A.lineTo(cx, cy); H.lineTo(cx, cy); }
          A.stroke(); H.stroke();
        }
      }
    }
    if (style === 'frozen') {
      // 冰面：大块冰裂 + 霜斑，低粗糙度产生高光
      R.fillStyle = 'rgba(70,70,70,0.75)'; R.fillRect(0, 0, S, S);
      for (let i = 0; i < 14; i++) {
        let x = rr(0, S), y = rr(0, S), ang = rr(0, 6.28);
        A.strokeStyle = 'rgba(255,255,255,0.5)'; A.lineWidth = rr(0.7, 1.6); H.strokeStyle = '#303030'; H.lineWidth = 2;
        A.beginPath(); A.moveTo(x, y); H.beginPath(); H.moveTo(x, y);
        for (let s = 0; s < 7; s++) { ang += rr(-0.7, 0.7); x += Math.cos(ang) * 22; y += Math.sin(ang) * 22; A.lineTo(x, y); H.lineTo(x, y); }
        A.stroke(); H.stroke();
      }
      for (let i = 0; i < 18; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(24, 70);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, 'rgba(250,253,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    } else if (style === 'urban') {
      // 城市混凝土/沥青：伸缩缝、油渍、排水口
      for (let i = 0; i < 16; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(16, 60);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, `rgba(25,25,28,${rr(0.07, 0.2)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
      A.strokeStyle = 'rgba(245,245,240,0.2)'; A.lineWidth = 2;
      for (let r = 0; r < rows; r++) { A.beginPath(); A.moveTo(0, r * ch + 3); A.lineTo(S, r * ch + 3); A.stroke(); }
    } else if (style === 'temple') {
      // 古建筑地砖：回纹刻线 + 中央磨光
      A.strokeStyle = 'rgba(50,42,32,0.34)'; A.lineWidth = 2;
      const m = 18;
      A.strokeRect(m, m, S - m * 2, S - m * 2);
      A.strokeRect(m + 8, m + 8, S - (m + 8) * 2, S - (m + 8) * 2);
      H.strokeStyle = '#404040'; H.lineWidth = 3; H.strokeRect(m, m, S - m * 2, S - m * 2);
    }
  } else if (kind === 'wall' || kind === 'stone') {
    const big = kind === 'stone';
    const base = styleTone * (big ? 0.86 : 0.95);
    grayFill(A, base); grayFill(H, 0.55); grayFill(R, 0.80); grayFill(M, style === 'frozen' ? 0.50 : 0.02);
    if (style === 'cave' && !big) {
      // 洞窟岩壁：横向层理 + 裂隙 + 湿痕
      for (let i = 0; i < 90; i++) {
        const y = i * 6 + rr(-2, 2), amp = rr(2, 7), ph = rr(0, 6.28);
        const g = rr(0.62, 0.98);
        A.strokeStyle = `rgba(${Math.round(255 * g)},${Math.round(250 * g)},${Math.round(240 * g)},0.5)`; A.lineWidth = rr(2, 7);
        A.beginPath(); H.strokeStyle = `rgba(${g < 0.75 ? '#202020' : '#c0c0c0'},0.55)`; H.lineWidth = rr(2, 5); H.beginPath();
        for (let x = 0; x <= S; x += 32) { const yy = y + Math.sin(x * 0.02 + ph) * amp; if (x === 0) { A.moveTo(x, yy); H.moveTo(x, yy); } else { A.lineTo(x, yy); H.lineTo(x, yy); } }
        A.stroke(); H.stroke();
      }
      for (let i = 0; i < 16; i++) {
        let x = rr(0, S), y = rr(0, S);
        A.strokeStyle = 'rgba(12,12,14,0.65)'; A.lineWidth = rr(1, 2.4); H.strokeStyle = '#101010'; H.lineWidth = 3;
        A.beginPath(); A.moveTo(x, y); H.beginPath(); H.moveTo(x, y);
        for (let s = 0; s < 9; s++) { x += rr(-12, 12); y += rr(6, 22); A.lineTo(x, y); H.lineTo(x, y); }
        A.stroke(); H.stroke();
      }
    } else if (style === 'urban') {
      // 现代混凝土挂板：2×3 大板、模板拉杆孔、竖向水渍
      grayFill(H, 0.62);
      const cols = big ? 2 : 2, rows = big ? 2 : 3, cw = S / cols, ch = S / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = c * cw, y0 = r * ch, t = base + rr(-0.035, 0.035);
        A.fillStyle = `rgb(${Math.round(255 * t)},${Math.round(255 * t)},${Math.round(255 * t)})`; A.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4);
        H.fillStyle = '#a8a8a8'; H.fillRect(x0 + 3, y0 + 3, cw - 6, ch - 6);
        A.strokeStyle = 'rgba(20,20,22,0.6)'; A.lineWidth = 3; A.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
        H.strokeStyle = '#242424'; H.lineWidth = 4; H.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
        // 拉杆孔
        for (const ox of [0.25, 0.75]) for (const oy of [0.25, 0.75]) {
          const px = x0 + cw * ox, py = y0 + ch * oy;
          A.fillStyle = 'rgba(15,15,18,0.72)'; A.beginPath(); A.arc(px, py, 4, 0, 6.283); A.fill();
          H.fillStyle = '#101010'; H.beginPath(); H.arc(px, py, 5, 0, 6.283); H.fill();
        }
      }
      for (let i = 0; i < 14; i++) {
        const x = rr(0, S), w = rr(3, 16), h = rr(50, 180);
        const g = A.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `rgba(30,26,22,${rr(0.08, 0.22)})`); g.addColorStop(1, 'rgba(30,26,22,0)');
        A.fillStyle = g; A.fillRect(x, 0, w, h);
      }
    } else if (style === 'frozen') {
      // 保温金属板 + 铆钉 + 霜
      grayFill(H, 0.62); grayFill(R, 0.55); grayFill(M, 0.55);
      const cols = 2, rows = big ? 3 : 4, cw = S / cols, ch = S / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = c * cw, y0 = r * ch, t = base + rr(-0.03, 0.03);
        A.fillStyle = `rgb(${Math.round(252 * t)},${Math.round(250 * t)},${Math.round(246 * t)})`; A.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4);
        H.fillStyle = '#b0b0b0'; H.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4);
        M.fillStyle = '#c8c8c8'; M.fillRect(x0 + 4, y0 + 4, cw - 8, ch - 8);
        R.fillStyle = '#888888'; R.fillRect(x0 + 4, y0 + 4, cw - 8, ch - 8);
        A.strokeStyle = 'rgba(30,38,46,0.62)'; A.lineWidth = 3; A.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
        H.strokeStyle = '#1c1c1c'; H.lineWidth = 4; H.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
        for (let k = 0; k < 8; k++) {
          const px = x0 + 10 + (k % 2) * (cw - 20), py = y0 + 12 + Math.floor(k / 2) * ((ch - 24) / 3);
          A.fillStyle = 'rgba(30,40,48,0.72)'; A.beginPath(); A.arc(px, py, 3.2, 0, 6.283); A.fill();
          H.fillStyle = '#f0f0f0'; H.beginPath(); H.arc(px, py, 3.8, 0, 6.283); H.fill();
          M.fillStyle = '#ffffff'; M.beginPath(); M.arc(px, py, 3.2, 0, 6.283); M.fill();
        }
      }
      for (let i = 0; i < 20; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(18, 54);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        R.fillStyle = 'rgba(230,230,230,0.25)'; R.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    } else if (style === 'mediterranean' && !big) {
      // S16.48 亚海悬城灰泥外墙：端瓦原版是威尼斯抹灰墙（smooth stucco），只有斑驳/雨痕/剥落，不是 1m×0.5m 的方格石砖。
      // 旧贴图每 3m 重复 3×6 道深色砖缝，让整栋楼像瓷砖贴片方格墙，是“低模粉彩”观感的主要来源之一。
      grayFill(A, base); grayFill(H, 0.62); grayFill(R, 0.86); grayFill(M, 0.02);
      // 大块手工抹灰的明暗云斑
      for (let i = 0; i < 90; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(20, 120);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        const dark = rnd() < 0.55;
        g.addColorStop(0, dark ? `rgba(70,58,44,${rr(0.05, 0.13)})` : `rgba(255,244,224,${rr(0.04, 0.11)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
      // 细颗粒砂粒
      for (let i = 0; i < 1100; i++) {
        const px = rr(0, S), py = rr(0, S);
        A.fillStyle = i % 2 ? 'rgba(40,34,28,0.055)' : 'rgba(255,250,238,0.06)';
        A.fillRect(px, py, rr(1, 2.2), rr(1, 2.2));
        H.fillStyle = i % 2 ? 'rgba(110,110,110,0.35)' : 'rgba(180,180,180,0.35)';
        H.fillRect(px, py, 2, 2);
      }
      // 雨水竖向流痕
      for (let i = 0; i < 16; i++) {
        const x = rr(0, S), w = rr(2, 12), h = rr(90, 320), y = rr(-30, S * 0.45);
        const g = A.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, 'rgba(54,44,34,0)'); g.addColorStop(0.3, `rgba(54,44,34,${rr(0.05, 0.13)})`); g.addColorStop(1, 'rgba(54,44,34,0)');
        A.fillStyle = g; A.fillRect(x, y, w, h);
      }
      // 底部返潮/积灰渐变（下端更深）
      const gb = A.createLinearGradient(0, 0, 0, S);
      gb.addColorStop(0, 'rgba(50,40,30,0.10)'); gb.addColorStop(0.12, 'rgba(50,40,30,0)');
      gb.addColorStop(0.86, 'rgba(50,40,30,0)'); gb.addColorStop(1, 'rgba(50,40,30,0.16)');
      A.fillStyle = gb; A.fillRect(0, 0, S, S);
      // 少量灰泥剥落露出底层砖/石（不规则小片，不是整面网格）
      for (let i = 0; i < 7; i++) {
        const px = rr(20, S - 20), py = rr(30, S - 30), w = rr(10, 30), h = rr(8, 22);
        A.fillStyle = `rgba(120,94,74,${rr(0.22, 0.42)})`;
        A.beginPath(); A.ellipse(px, py, w, h, rr(-0.4, 0.4), 0, Math.PI * 2); A.fill();
        A.strokeStyle = 'rgba(46,34,26,0.28)'; A.lineWidth = 1.4; A.stroke();
        H.fillStyle = 'rgba(70,70,70,0.55)'; H.beginPath(); H.ellipse(px, py, w, h, 0, 0, Math.PI * 2); H.fill();
      }
      // 几道极淡的细裂纹
      for (let i = 0; i < 5; i++) {
        let x = rr(0, S), y = rr(0, S);
        A.strokeStyle = 'rgba(48,40,32,0.16)'; A.lineWidth = rr(0.6, 1.1); H.strokeStyle = '#4a4a4a'; H.lineWidth = 1.0;
        A.beginPath(); A.moveTo(x, y); H.beginPath(); H.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += rr(-12, 12); y += rr(6, 18); A.lineTo(x, y); H.lineTo(x, y); }
        A.stroke(); H.stroke();
      }
    } else {
      // 石砌 / 砂岩 / 灰泥砌块墙（按风格变化比例）
      const cols = style === 'mediterranean' ? 3 : (big ? 2 : (style === 'temple' ? 3 : 4));
      const rows = style === 'mediterranean' ? 6 : (big ? 3 : (style === 'temple' ? 5 : 6));
      const cw = S / cols, ch = S / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * cw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x0 = c * cw + off, y0 = r * ch;
          const t = base + rr(-0.075, 0.055);
          A.fillStyle = `rgb(${Math.round(255 * t)},${Math.round(255 * t * 0.99)},${Math.round(255 * t * 0.96)})`;
          A.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4);
          H.fillStyle = `rgb(${Math.round(255 * rr(0.62, 0.86))},${Math.round(255 * rr(0.62, 0.86))},${Math.round(255 * rr(0.62, 0.86))})`;
          H.fillRect(x0 + 3, y0 + 3, cw - 6, ch - 6);
          // 石面斑驳
          for (let k = 0; k < 4; k++) {
            const px = x0 + rr(8, cw - 8), py = y0 + rr(8, ch - 8), rad = rr(8, 30);
            const g = A.createRadialGradient(px, py, 1, px, py, rad);
            g.addColorStop(0, `rgba(${rnd() < 0.5 ? '40,34,28' : '255,250,238'},${rr(0.05, 0.13)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
            A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
          }
          // 灰泥/砂岩：缝是“浅凹+脏边”，不是瓷砖黑线
          const jointA = big ? 0.30 : (style === 'temple' ? 0.34 : (style === 'mediterranean' ? 0.16 : 0.24));
          A.strokeStyle = `rgba(58,48,38,${jointA})`; A.lineWidth = style === 'desert' ? 2.6 : 1.7;
          A.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
          // 缝边积灰：内侧再描一道更淡的暖灰，模拟砂浆压光
          A.strokeStyle = 'rgba(255,248,232,0.18)'; A.lineWidth = 1.0;
          A.strokeRect(x0 + 2.4, y0 + 2.4, cw - 4.8, ch - 4.8);
          H.strokeStyle = '#5c5c5c'; H.lineWidth = 2.2; H.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
          // 风化崩角
          if (rnd() < 0.5) {
            A.fillStyle = 'rgba(30,26,22,0.25)';
            const bx = x0 + (rnd() < 0.5 ? 2 : cw - 16), by = y0 + (rnd() < 0.5 ? 2 : ch - 16);
            A.beginPath(); A.moveTo(bx, by); A.lineTo(bx + rr(6, 16), by); A.lineTo(bx, by + rr(6, 16)); A.closePath(); A.fill();
          }
        }
      }
      if (style === 'temple') {
        // 东方/古建墙面：腰线凹槽 + 回纹刻饰
        A.fillStyle = 'rgba(34,26,18,0.42)'; A.fillRect(0, 30, S, 6); A.fillRect(0, S - 36, S, 6);
        H.fillStyle = '#181818'; H.fillRect(0, 30, S, 7); H.fillRect(0, S - 36, S, 7);
        A.strokeStyle = 'rgba(30,22,14,0.3)'; A.lineWidth = 2;
        for (let x = 8; x < S; x += 26) A.strokeRect(x, 44, 14, 14);
      }
      if (style === 'mediterranean') {
        // 灰泥剥落露石 + 少量细裂纹（官方意式墙面以干净灰泥为主，不画满墙黑线）
        for (let i = 0; i < 6; i++) {
          let x = rr(0, S), y = rr(0, S);
          A.strokeStyle = 'rgba(52,44,36,0.16)'; A.lineWidth = rr(0.6, 1.0); H.strokeStyle = '#4a4a4a'; H.lineWidth = 1.0;
          A.beginPath(); A.moveTo(x, y); H.beginPath(); H.moveTo(x, y);
          for (let s = 0; s < 4; s++) { x += rr(-8, 8); y += rr(6, 14); A.lineTo(x, y); H.lineTo(x, y); }
          A.stroke(); H.stroke();
        }
      }
      if (!big) {
        // 雨痕：竖向淡色流痕，打破大面积平涂
        for (let i = 0; i < 26; i++) {
          const x = rr(0, S), w = rr(1.5, 7), h = rr(60, 260), y = rr(-40, S * 0.5);
          const g = A.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, 'rgba(46,40,32,0)');
          g.addColorStop(0.35, `rgba(46,40,32,${rr(0.05, 0.14)})`);
          g.addColorStop(1, 'rgba(46,40,32,0)');
          A.fillStyle = g; A.fillRect(x, y, w, h);
          H.fillStyle = 'rgba(90,90,90,0.35)'; H.fillRect(x, y, w, h);
        }
      }
      if (style === 'desert') {
        // 风沙磨损：顶部/底部积尘
        const g = A.createLinearGradient(0, 0, 0, S);
        g.addColorStop(0, 'rgba(40,28,18,0.22)'); g.addColorStop(0.15, 'rgba(40,28,18,0)');
        g.addColorStop(0.85, 'rgba(90,70,45,0)'); g.addColorStop(1, 'rgba(90,70,45,0.25)');
        A.fillStyle = g; A.fillRect(0, 0, S, S);
      }
    }
  } else if (kind === 'wood' || kind === 'crate') {
    const base = (style === 'frozen' ? 0.84 : 0.86);
    grayFill(A, base); grayFill(H, 0.5); grayFill(R, 0.68); grayFill(M, 0.01);
    const planks = kind === 'crate' ? 5 : 4, pw = S / planks;
    for (let i = 0; i < planks; i++) {
      const x0 = i * pw, t = base + rr(-0.08, 0.07);
      A.fillStyle = `rgb(${Math.round(255 * t)},${Math.round(255 * t * 0.96)},${Math.round(255 * t * 0.88)})`;
      A.fillRect(x0 + 2, 0, pw - 4, S);
      // 木纹：长条曲线
      for (let j = 0; j < 13; j++) {
        const gx = x0 + rr(4, pw - 4), amp = rr(1.5, 5), ph = rr(0, 6.28);
        const shade = rnd() < 0.55 ? '40,26,14' : '255,235,205';
        A.strokeStyle = `rgba(${shade},${rr(0.08, 0.24)})`; A.lineWidth = rr(0.7, 2.2);
        A.beginPath(); H.strokeStyle = rnd() < 0.5 ? 'rgba(35,35,35,0.5)' : 'rgba(205,205,205,0.5)'; H.lineWidth = 1.2; H.beginPath();
        for (let y = 0; y <= S; y += 16) {
          const xx = gx + Math.sin(y * 0.03 + ph) * amp + Math.sin(y * 0.011 + i) * amp * 0.6;
          if (y === 0) { A.moveTo(xx, y); H.moveTo(xx, y); } else { A.lineTo(xx, y); H.lineTo(xx, y); }
        }
        A.stroke(); H.stroke();
      }
      // 结疤
      if (rnd() < 0.7) {
        const kx = x0 + rr(12, pw - 12), ky = rr(20, S - 20), kr = rr(5, 11);
        for (let ring = 0; ring < 3; ring++) {
          A.strokeStyle = `rgba(45,28,14,${0.32 - ring * 0.07})`; A.lineWidth = 2;
          A.beginPath(); A.ellipse(kx, ky, kr + ring * 4, (kr + ring * 4) * 1.5, 0, 0, 6.283); A.stroke();
        }
      }
      // 板缝
      A.strokeStyle = 'rgba(22,14,8,0.72)'; A.lineWidth = 3.2;
      A.beginPath(); A.moveTo(x0, 0); A.lineTo(x0, S); A.stroke();
      H.strokeStyle = '#141414'; H.lineWidth = 4; H.beginPath(); H.moveTo(x0, 0); H.lineTo(x0, S); H.stroke();
      A.strokeStyle = 'rgba(255,240,215,0.18)'; A.lineWidth = 1.2; A.beginPath(); A.moveTo(x0 + 3, 0); A.lineTo(x0 + 3, S); A.stroke();
    }
    if (kind === 'crate') {
      // 箱体铁箍 + 铆钉
      for (const y of [S * 0.10, S * 0.90]) {
        A.fillStyle = 'rgba(40,42,46,0.72)'; A.fillRect(0, y - 9, S, 18);
        H.fillStyle = '#e0e0e0'; H.fillRect(0, y - 9, S, 18);
        R.fillStyle = '#484848'; R.fillRect(0, y - 9, S, 18);
        M.fillStyle = '#d0d0d0'; M.fillRect(0, y - 9, S, 18);
        for (let k = 12; k < S; k += 40) {
          A.fillStyle = 'rgba(190,190,195,0.85)'; A.beginPath(); A.arc(k, y, 4.2, 0, 6.283); A.fill();
          H.fillStyle = '#ffffff'; H.beginPath(); H.arc(k, y, 4.6, 0, 6.283); H.fill();
        }
      }
      A.strokeStyle = 'rgba(35,24,14,0.55)'; A.lineWidth = 3; A.strokeRect(2, 2, S - 4, S - 4);
    }
  } else { // metal / prop
    const base = style === 'frozen' ? 0.84 : 0.80;
    grayFill(A, base); grayFill(H, 0.58); grayFill(R, 0.44); grayFill(M, 0.86);
    // 拉丝
    for (let i = 0; i < 520; i++) {
      const y = rr(0, S), alpha = rr(0.03, 0.12);
      A.strokeStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '20,22,26'},${alpha})`; A.lineWidth = rr(0.5, 1.3);
      A.beginPath(); A.moveTo(0, y); A.lineTo(S, y + rr(-1.5, 1.5)); A.stroke();
      if (rnd() < 0.35) { R.strokeStyle = `rgba(40,40,40,${alpha})`; R.lineWidth = 1; R.beginPath(); R.moveTo(0, y); R.lineTo(S, y); R.stroke(); }
    }
    // 板缝 + 铆钉
    const cols = 2, rows = 2, cw = S / cols, ch = S / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = c * cw, y0 = r * ch;
      A.strokeStyle = 'rgba(12,14,18,0.68)'; A.lineWidth = 3; A.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
      H.strokeStyle = '#181818'; H.lineWidth = 4; H.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
      R.strokeStyle = '#d0d0d0'; R.lineWidth = 4; R.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
      M.strokeStyle = '#303030'; M.lineWidth = 4; M.strokeRect(x0 + 1.5, y0 + 1.5, cw - 3, ch - 3);
      A.strokeStyle = 'rgba(255,255,255,0.2)'; A.lineWidth = 1.2;
      A.beginPath(); A.moveTo(x0 + 4, y0 + ch - 4); A.lineTo(x0 + 4, y0 + 4); A.lineTo(x0 + cw - 4, y0 + 4); A.stroke();
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
        const px = x0 + 14 + i * ((cw - 28) / 4), py = y0 + (j ? ch - 14 : 14);
        A.fillStyle = 'rgba(22,26,32,0.78)'; A.beginPath(); A.arc(px, py, 4, 0, 6.283); A.fill();
        A.fillStyle = 'rgba(255,255,255,0.35)'; A.beginPath(); A.arc(px - 1.2, py - 1.2, 1.6, 0, 6.283); A.fill();
        H.fillStyle = '#f0f0f0'; H.beginPath(); H.arc(px, py, 4.6, 0, 6.283); H.fill();
        M.fillStyle = '#ffffff'; M.beginPath(); M.arc(px, py, 4.2, 0, 6.283); M.fill();
      }
    }
    // 划痕、锈斑 / 霜
    for (let i = 0; i < 26; i++) {
      const x = rr(0, S), y = rr(0, S), len = rr(18, 120), ang = rr(-0.5, 0.5) + (rnd() < 0.5 ? 0 : Math.PI / 2);
      A.strokeStyle = `rgba(235,238,242,${rr(0.12, 0.3)})`; A.lineWidth = rr(0.6, 1.5);
      A.beginPath(); A.moveTo(x, y); A.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); A.stroke();
      R.strokeStyle = 'rgba(40,40,40,0.5)'; R.beginPath(); R.moveTo(x, y); R.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); R.stroke();
    }
    if (style === 'desert' || style === 'mediterranean' || style === 'cave') {
      for (let i = 0; i < 14; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(8, 30);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, `rgba(70,40,20,${rr(0.25, 0.55)})`); g.addColorStop(1, 'rgba(70,40,20,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        R.fillStyle = 'rgba(235,235,235,0.55)'; R.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        M.fillStyle = 'rgba(20,20,20,0.65)'; M.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
    if (style === 'frozen') {
      for (let i = 0; i < 16; i++) {
        const px = rr(0, S), py = rr(0, S), rad = rr(18, 50);
        const g = A.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, 'rgba(250,254,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        A.fillStyle = g; A.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
  }

  // 叠加风格噪声（保留图案同时打破机械平整感）
  const noise = _noiseTile(style);
  const overlay = (ctx, alpha, op = 'overlay') => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op;
    for (let oy = 0; oy < S; oy += S) for (let ox = 0; ox < S; ox += S) ctx.drawImage(noise, ox, oy);
    ctx.restore();
  };
  overlay(A, 0.30, 'overlay');
  overlay(H, 0.24, 'overlay');
  overlay(R, 0.28, 'overlay');
  overlay(M, 0.18, 'overlay');

  const strength = kind === 'floor' ? 2.8 : kind === 'wall' || kind === 'stone' ? 3.4 : kind === 'wood' || kind === 'crate' ? 2.2 : 2.6;
  const normal = _normalFromHeight(hgt, strength);
  const set = {
    map: _tex(alb, true, 8), normalMap: _tex(normal, false, 8),
    roughnessMap: _tex(rgh, false, 8), metalnessMap: _tex(met, false, 8),
    normalScale: kind === 'floor' ? 1.25 : kind === 'wall' || kind === 'stone' ? 1.5 : kind === 'metal' ? 1.0 : 1.1,
  };
  _pbrCache.set(key, set);
  return set;
}

// 生成 MeshStandardMaterial（PBR）；color 作为基色与中性贴图相乘，保留地图主题配色
export function pbrMaterial(kind, color, style, opts = {}) {
  const set = _pbrSet(kind, style);
  const params = {
    color,
    roughness: 1.0, metalness: 1.0,
    envMapIntensity: 0.9,
    ...(set ? { map: set.map, normalMap: set.normalMap, normalScale: new THREE.Vector2(set.normalScale, set.normalScale), roughnessMap: set.roughnessMap, metalnessMap: set.metalnessMap } : {}),
    ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 1 } : {}),
  };
  const mat = new THREE.MeshStandardMaterial(params);
  mat.name = 'pbr-' + style + '-' + kind;
  return mat;
}

// 将合并几何体的 UV 按世界坐标三向投影，使纹理按真实尺寸铺贴，不随 Box 面拉伸
function worldBoxUV(geo, metersPerTile = 2.4) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  if (!pos || !nor || !uv) return geo;
  const k = 1 / metersPerTile;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    if (ny >= nx && ny >= nz) uv.setXY(i, x * k, z * k);
    else if (nx >= nz) uv.setXY(i, z * k, y * k);
    else uv.setXY(i, x * k, y * k);
  }
  uv.needsUpdate = true;
  return geo;
}

// 斜面板（四角不同高度）：顶面倾斜、底面水平，用于连续坡道
function wedgeGeo(x0, z0, x1, z1, yb, hA, hB, hC, hD) {
  const P = [];
  const A = [x0, hA, z0], B = [x1, hB, z0], C = [x1, hC, z1], D = [x0, hD, z1];
  const A2 = [x0, yb, z0], B2 = [x1, yb, z0], C2 = [x1, yb, z1], D2 = [x0, yb, z1];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (hA + hB + hC + hD + yb * 4) / 8;
  const tri = (p, q, r) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
    const vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (p[0] + q[0] + r[0]) / 3 - cx, my = (p[1] + q[1] + r[1]) / 3 - cy, mz = (p[2] + q[2] + r[2]) / 3 - cz;
    if (nx * mx + ny * my + nz * mz < 0) P.push(...p, ...r, ...q);
    else P.push(...p, ...q, ...r);
  };
  tri(A, B, C); tri(A, C, D);                 // 顶面
  tri(A2, C2, B2); tri(A2, D2, C2);           // 底面
  tri(A, D, D2); tri(A, D2, A2);              // x0 侧
  tri(B, B2, C2); tri(B, C2, C);              // x1 侧
  tri(A, A2, B2); tri(A, B2, B);              // z0 侧
  tri(D, C, C2); tri(D, C2, D2);              // z1 侧
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

function boxGeo(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  _m.makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.applyMatrix4(_m);
  return g;
}

// 带旋转的盒体（用于木箱斜撑、管道、装饰梁）
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _one = new THREE.Vector3(1, 1, 1);
function rotBoxGeo(cx, cy, cz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ'));
  _m.compose(_v3.set(cx, cy, cz), _q, _one);
  g.applyMatrix4(_m);
  return g;
}
function cylGeo(x, y, z, r, len, mat, rx = 0, rz = 0, seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  _q.setFromEuler(_e.set(rx, 0, rz, 'XYZ'));
  _m.compose(_v3.set(x, y, z), _q, _one);
  g.applyMatrix4(_m);
  return g;
}

// 矩形 → 网格：rects: [x1,y1,x2,y2,ch]（网格格号，含两端）
export function gridFromRects(W, H, rects) {
  const g = Array.from({ length: H }, () => new Array(W).fill('#'));
  for (const [x1, y1, x2, y2, ch] of rects) {
    for (let y = Math.max(0, y1); y <= Math.min(H - 1, y2); y++) {
      for (let x = Math.max(0, x1); x <= Math.min(W - 1, x2); x++) g[y][x] = ch || '.';
    }
  }
  return g.map(r => r.join(''));
}

const PROP_COLORS = {
  generator: 0x3c4450, box: 0xb08345, pillar: 0xcfc5b0, metal: 0x5a6470, wood: 0x95683f, stone: 0xb7ab97,
};

export function buildGridMap(def, meta) {
  const grid = def.grid || gridFromRects(def.W, def.H, def.rects || []);
  const H = grid.length, W = grid[0].length;
  // 非手工多层地图接入官方比例与实测高差场（ascent 为手工多层，保持 1 格 = 1m）
  const elevRaw = def.grid ? getElevation(def.id) : null;
  const elev = (elevRaw && elevRaw.w === W && elevRaw.h === H && !(def.levels && def.levels.length) && !(def.stairs && def.stairs.length)) ? elevRaw : null;
  const tile = elev ? elev.tile : (def.tile || TILE);
  const style = (meta && meta.style) || SURFACE_STYLES[def.id] || 'mediterranean';
  const theme = (meta && meta.theme) || {};
  const wallColor = theme.wall ?? 0xd8cfbc;
  const floorColor = theme.floor ?? 0xb9b2a4;
  const bodyColor = theme.retain ?? tinted(floorColor, 0.72);
  const accent = theme.accent ?? 0xd9a441;
  const stairColor = def.stairColor ?? 0xc6bca8;
  const platformColor = def.platformColor ?? 0x96724e;
  const railColor = def.railColor ?? 0x5b4331;

  const isGround = (ch) => ch !== ' ' && ch !== '#' && ch !== 'W' && ch !== 'X';
  const isWall = (ch) => ch === '#' || ch === 'W' || ch === 'X';
  const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const half = (a) => (a + 0.5) * tile;
  const worldX = (gx) => gx * tile - (W * tile) / 2; // 格边界
  const worldZ = (gz) => gz * tile - (H * tile) / 2;

  // ── 每格数据 ──
  const cellH = Array.from({ length: H }, () => new Float64Array(W));
  const isFloor = Array.from({ length: H }, () => new Uint8Array(W));
  const isCrate = Array.from({ length: H }, () => new Uint8Array(W));
  const stairAt = Array.from({ length: H }, () => new Int16Array(W).fill(-1));
  const platformTop = Array.from({ length: H }, () => new Float64Array(W).fill(NaN));
  const underPlatform = Array.from({ length: H }, () => new Uint8Array(W));
  const cellColor = Array.from({ length: H }, () => new Uint32Array(W));

  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = grid[z][x];
    cellColor[z][x] = floorColor;
    if (isGround(ch)) {
      isFloor[z][x] = 1;
      if (ch === 'o') isCrate[z][x] = 1;
    }
  }
  // ── 实体体量分析：区分「薄隔断」与「建筑体量」，决定墙厚/墙高/立面层数 ──
  // 依据：官方地图里贴脸的都是 1 格厚的薄墙（隔断、女儿墙、矮护墙），
  // 而大面积实心块在实机里是带窗、带腰线、带女儿墙的多层建筑，不能统一 4.2m 方块。
  const N = W * H;
  const solidM = new Uint8Array(N);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isWall(grid[z][x])) solidM[z * W + x] = 1;
  // 每格实心体到最近可行走格的距离（1 = 贴地墙皮，越大越深入体量内部）
  const wallDist = new Int16Array(N).fill(255);
  {
    const q = new Int32Array(N); let qh = 0, qt = 0;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isFloor[z][x]) { wallDist[z * W + x] = 0; q[qt++] = z * W + x; }
    while (qh < qt) {
      const i = q[qh++], x = i % W, z = (i / W) | 0, d = wallDist[i] + 1;
      if (d > 8) continue;
      for (let k = 0; k < 4; k++) {
        const nx = x + DIRS4[k][0], nz = z + DIRS4[k][1];
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const j = nz * W + nx;
        if (!solidM[j] || wallDist[j] <= d) continue;
        wallDist[j] = d; q[qt++] = j;
      }
    }
  }
  // 局部厚度（5×5 窗口内到最近可行走格的最大距离）：1 = 一格薄墙，越大越像楼体
  // 用局部厚度而不是整块面积，避免整张图的墙体连成一块就全部变成同一高度
  const thickAt = new Int16Array(N);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!solidM[z * W + x]) continue;
    let m = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (!solidM[j]) continue;
      const d = wallDist[j] === 255 ? 6 : wallDist[j];
      if (d > m) m = d;
    }
    thickAt[z * W + x] = Math.max(1, m);
  }

  // 实测高程场：每格 0.2m 步进；过渡坡度受控，相邻高差 ≤0.4m（低于 0.45m 自动上步）
  // S16.5：未量化的 0.2m 原始高程另存一份 rawH —— 坡道识别用它（0.4m 量化会把缓坡压成碎台阶）
  const rawH = elev ? Array.from({ length: H }, () => new Float64Array(W)) : null;
  if (elev) {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      if (isFloor[z][x]) {
        rawH[z][x] = Math.round(elev.heights[z * W + x] * elev.step * 100) / 100;
        cellH[z][x] = Math.round(elev.heights[z * W + x] * elev.step * 10) / 10;
      }
    }
  }
  // 台地量化：0.2m 采样在缓坡上会形成 1m 宽的细碎台阶（像碎砖），统一量化到 0.4m 一级，
  // 踏步宽 2m、级高 0.4m（仍低于 0.45m 自动上步阈值），读作真正的宽台阶；相邻高差不会超过 0.4m。
  if (elev) {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      if (!isFloor[z][x]) continue;
      cellH[z][x] = Math.round(cellH[z][x] / 0.4) * 0.4;
    }
  }
  // 标高（手工 levels 覆盖，优先级最高）
  for (const [x1, y1, x2, y2, h] of def.levels || []) {
    for (let z = Math.max(0, y1); z <= Math.min(H - 1, y2); z++)
      for (let x = Math.max(0, x1); x <= Math.min(W - 1, x2); x++)
        if (isGround(grid[z][x])) cellH[z][x] = h;
  }
  // 分色
  for (const [x1, y1, x2, y2, col] of def.zones || []) {
    for (let z = Math.max(0, y1); z <= Math.min(H - 1, y2); z++)
      for (let x = Math.max(0, x1); x <= Math.min(W - 1, x2); x++)
        if (isGround(grid[z][x])) cellColor[z][x] = col;
  }

  // ── 碰撞体 / 几何桶 ──
  const colliders = [];
  // S16.17 通用碰撞登记：过滤退化薄片，统一补 tag/kind
  const colBox = (minX, minY, minZ, maxX, maxY, maxZ, kind, tag = 'deco') => {
    const b = { minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minY: Math.min(minY, maxY), maxY: Math.max(minY, maxY), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), tag, kind };
    if (![b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ].every(Number.isFinite)) return;
    if (b.maxX - b.minX < 0.004 || b.maxZ - b.minZ < 0.004 || b.maxY - b.minY < 0.004) return;
    colliders.push(b);
  };
  const geos = { cap: new Map(), body: [], stair: [], wall: [], wallV: [[], [], []], crate: [], rail: [], prop: new Map(), platform: [], trim: [], crown: [],
    crateFrame: [], crateMetal: [], propDark: [], propTrim: [], propGlow: [], crateRope: [], band: [], pilaster: [],
    thinWall: [], thinWallV: [[], [], []], winGlass: [], winGlassLit: [], winFrame: [], coping: [], steel: [], roofProp: [], ramp: [], propDetail: [], propGlass: [],
    propWood: [], propWoodDark: [], propMetal: [], propMetalDark: [], propRust: [], propFabric: [], propPlant: [], propPaper: [], propStone: [], propWhite: [] };
  const addGeo = (key, g) => { let a = geos.cap.get(key); if (!a) { a = []; geos.cap.set(key, a); } a.push(g); };
  const RAMP_T = 0.14;
  const CAP_T = 0.14;
  const BASE_BOTTOM = -2.0, BODY_BOTTOM = -1.5;
  const rampCell = new Uint8Array(N);

  // ── 楼梯：拆踏步 ──
  const stairDefs = [];
  for (const [x1, y1, x2, y2, hLow, hHigh, dir] of def.stairs || []) {
    const xa = Math.max(0, x1), xb = Math.min(W - 1, x2), za = Math.max(0, y1), zb = Math.min(H - 1, y2);
    const horiz = dir === 'E' || dir === 'W';
    const lenCells = horiz ? (xb - xa + 1) : (zb - za + 1);
    const run = lenCells * tile;
    const rise = Math.abs(hHigh - hLow);
    // 参考图实测：亚海悬城踏步级高按 0.20m 还原（7 级=1.4m、8 级=1.6m、9 级=1.8m、11 级=2.2m、19 级=3.8m），
    // 若算出的单级高度超过 0.25m 再加密，始终远低于 stepHeight 0.45m
    let steps = Math.max(1, Math.round(rise / 0.2 - 1e-6));
    if (rise / steps > 0.25) steps = Math.ceil(rise / 0.25 - 1e-6);
    const riseEach = rise / steps, depth = run / steps;
    const id = stairDefs.length;
    stairDefs.push({ rect: [xa, za, xb, zb], hLow, hHigh, dir, steps, riseEach, depth, run });
    const baseY = Math.min(hLow, hHigh) - 1.5;
    const X0 = worldX(xa), X1 = worldX(xb + 1), Z0 = worldZ(za), Z1 = worldZ(zb + 1);
    for (let i = 0; i < steps; i++) {
      const top = hLow + (i + 1) * riseEach;
      let bx0, bx1, bz0, bz1;
      if (dir === 'N') { bx0 = X0; bx1 = X1; bz0 = Z1 - (i + 1) * depth; bz1 = Z1 - i * depth; }
      else if (dir === 'S') { bx0 = X0; bx1 = X1; bz0 = Z0 + i * depth; bz1 = Z0 + (i + 1) * depth; }
      else if (dir === 'E') { bx0 = X0 + i * depth; bx1 = X0 + (i + 1) * depth; bz0 = Z0; bz1 = Z1; }
      else { bx0 = X1 - (i + 1) * depth; bx1 = X1 - i * depth; bz0 = Z0; bz1 = Z1; }
      geos.stair.push(boxGeo(bx0, baseY, bz0, bx1, top, bz1));
      colliders.push({ minX: bx0, maxX: bx1, minY: baseY, maxY: top, minZ: bz0, maxZ: bz1, tag: 'stair' });
    }
    // 逐格写入代表高度（用于出生点 / 小地图 / BFS / 墙体高度）
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      if (!isFloor[z][x] || isCrate[z][x]) continue;
      const wx = (x + 0.5) * tile - (W * tile) / 2, wz = (z + 0.5) * tile - (H * tile) / 2;
      let t;
      if (dir === 'N') t = Z1 - wz; else if (dir === 'S') t = wz - Z0;
      else if (dir === 'E') t = wx - X0; else t = X1 - wx;
      const idx = Math.max(0, Math.min(steps - 1, Math.floor(t / depth)));
      cellH[z][x] = hLow + (idx + 1) * riseEach;
      stairAt[z][x] = id;
    }
  }

  // ── 显式坡道：def.ramps [x1,y1,x2,y2,hLow,hHigh,dir]，整块连续斜面（不是踏步） ──
  for (const [x1, y1, x2, y2, hLow, hHigh, dir] of def.ramps || []) {
    const xa = Math.max(0, x1), xb = Math.min(W - 1, x2), za = Math.max(0, y1), zb = Math.min(H - 1, y2);
    const X0 = worldX(xa), X1 = worldX(xb + 1), Z0 = worldZ(za), Z1 = worldZ(zb + 1);
    const horiz = dir === 'E' || dir === 'W';
    const fwd = dir === 'E' || dir === 'S';
    // 四角高度：沿坡向线性
    let hA, hB, hC, hD; // A(X0,Z0) B(X1,Z0) C(X1,Z1) D(X0,Z1)
    if (horiz) { const lo = fwd ? X0 : X1, hi = fwd ? X1 : X0; hA = hD = (lo === X0 ? hLow : hHigh); hB = hC = (hi === X1 ? (fwd ? hHigh : hLow) : (fwd ? hLow : hHigh)); }
    if (!horiz) { const lo = fwd ? Z0 : Z1; hA = hB = (lo === Z0 ? hLow : hHigh); hC = hD = (fwd ? hHigh : hLow); }
    if (horiz) { hA = hD = fwd ? hLow : hHigh; hB = hC = fwd ? hHigh : hLow; }
    else { hA = hB = fwd ? hLow : hHigh; hC = hD = fwd ? hHigh : hLow; }
    const baseY = Math.min(hLow, hHigh);
    geos.ramp.push(wedgeGeo(X0, Z0, X1, Z1, baseY - RAMP_T, hA, hB, hC, hD));
    if (baseY - RAMP_T > BODY_BOTTOM) geos.body.push(boxGeo(X0, BODY_BOTTOM, Z0, X1, baseY - RAMP_T, Z1));
    colliders.push({ minX: X0, maxX: X1, minY: BASE_BOTTOM, maxY: baseY - 0.02, minZ: Z0, maxZ: Z1, tag: 'floor' });
    colliders.push({ tag: 'ramp', axis: horiz ? 'x' : 'z',
      h0: horiz ? (fwd ? hLow : hHigh) : (fwd ? hLow : hHigh),
      h1: horiz ? (fwd ? hHigh : hLow) : (fwd ? hHigh : hLow),
      minX: X0, maxX: X1, minY: baseY - RAMP_T, maxY: Math.max(hLow, hHigh), minZ: Z0, maxZ: Z1 });
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      if (!isFloor[z][x]) continue;
      const wx = (x + 0.5) * tile - (W * tile) / 2, wz = (z + 0.5) * tile - (H * tile) / 2;
      const t = horiz ? (wx - X0) / Math.max(0.001, X1 - X0) : (wz - Z0) / Math.max(0.001, Z1 - Z0);
      const u = fwd ? t : 1 - t;
      cellH[z][x] = Math.round((hLow + (hHigh - hLow) * Math.min(1, Math.max(0, u))) * 20) / 20;
      rampCell[z * W + x] = 1;
    }
  }

  // ── 悬空平台（上层可行走、下层保持可通行） ──
  const platforms = [];
  for (const [x1, y1, x2, y2, h, color] of def.platforms || []) {
    const xa = Math.max(0, x1), xb = Math.min(W - 1, x2), za = Math.max(0, y1), zb = Math.min(H - 1, y2);
    platforms.push({ x1: xa, y1: za, x2: xb, y2: zb, h, color: color ?? platformColor });
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      if (!isFloor[z][x]) continue;
      platformTop[z][x] = h;
      underPlatform[z][x] = 1;
    }
    // 合并每行连续平台板块
    for (let z = za; z <= zb; z++) {
      let s = -1;
      for (let x = xa; x <= xb + 1; x++) {
        const ok = x <= xb && isFloor[z][x] && platformTop[z][x] === h;
        if (ok && s < 0) s = x;
        else if (!ok && s >= 0) {
          const bx0 = worldX(s), bx1 = worldX(x), bz0 = worldZ(z), bz1 = worldZ(z + 1);
          geos.platform.push(boxGeo(bx0, h - SLAB, bz0, bx1, h, bz1));
          colliders.push({ minX: bx0, maxX: bx1, minY: h - SLAB, maxY: h, minZ: bz0, maxZ: bz1, tag: 'platform' });
          s = -1;
        }
      }
    }
  }

  // ── 坡道：整段连续抬升合并成一块连续斜面（S16.5 按参考把大部分斜坡换成真斜坡）──
  // 旧逻辑要求垂直坡向的邻格必须齐平（flatPerp）；高程场量化后等高线是锯齿状的，
  // 真实斜坡大多过不了这一关，退回成 0.4m 一级的“碎台阶”。
  // 新逻辑：沿 X 或 Z 轴连续 2 级以上、每级 0.19~1.2m 的同向抬升就是一条斜坡，
  // 把整段（含低端与高端两格）合成一块楔形斜面：坡面从低端平台高度线性升到高端平台高度。
  // 高程场图用 0.2m 原始场（rawH）识别（缓坡也能认出来）；手工多层图（ascent）用 cellH。
  const RAMP_MIN = 0.19, RAMP_MAX = 1.2;
  const slopeAt = new Array(N).fill(null);
  const usable = (x, z) => x >= 0 && z >= 0 && x < W && z < H && isFloor[z][x] && !isCrate[z][x] && stairAt[z][x] < 0 && !rampCell[z * W + x];
  const detH = (x, z) => (rawH ? rawH[z][x] : cellH[z][x]);
  const runCands = [];
  for (const [dx, dz] of DIRS4) {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      if (!usable(x, z)) continue;
      // 只在坡段起点开始扫（前驱格不是同向抬升）
      const px0 = x - dx, pz0 = z - dz;
      if (usable(px0, pz0)) {
        const dhPrev = detH(x, z) - detH(px0, pz0);
        if (dhPrev >= RAMP_MIN && dhPrev <= RAMP_MAX) continue;
      }
      const cells = [[x, z]];
      let cx = x, cz = z, sum = 0;
      while (true) {
        const nx = cx + dx, nz = cz + dz;
        if (!usable(nx, nz)) break;
        const dh = detH(nx, nz) - detH(cx, cz);
        if (dh < RAMP_MIN || dh > RAMP_MAX) break;
        sum += dh; cells.push([nx, nz]); cx = nx; cz = nz;
        if (cells.length > 40) break;
      }
      if (cells.length < 3 || sum < 0.39) continue; // 至少 2 级抬升、总抬升 ≥0.4m
      runCands.push({ dx, dz, cells, len: cells.length - 1 });
    }
  }
  // 冲突裁决：长段优先（同一格被 X 向和 Z 向同时认领时归更长的坡段）；
  // 撞车时只截掉被占的尾巴，剩下 ≥3 格的前缀照样成坡（否则整条候选被一票否决，坡道旁会留一段 0.4m 碎台阶）。
  runCands.sort((a, b) => b.len - a.len);
  const claimedRamp = new Uint8Array(N);
  const runOfCell = new Int16Array(N).fill(-1);
  let rampRuns = [];
  const runCellLists = [];
  for (const rc of runCands) {
    let cells = rc.cells;
    let cut = cells.length;
    for (let i = 0; i < cells.length; i++) if (claimedRamp[cells[i][1] * W + cells[i][0]]) { cut = i; break; }
    if (cut < cells.length) { if (cut < 3) continue; cells = cells.slice(0, cut); }
    const dx = rc.dx, dz = rc.dz;
    const c0 = cells[0], c1 = cells[cells.length - 1];
    // 坡面两端对齐相邻的量化平台高度：低端对齐坡脚前那格、高端对齐坡顶后那格（仅当邻格是普通平台，|Δ|≤0.45）。
    // 否则量化取整会让坡顶比上一级平台低 0.4m —— 胶囊走到坡顶时差 0.4m 上不去（实测会卡在坡顶前 0.4m）。
    const nbOK = (bx, bz) => bx >= 0 && bz >= 0 && bx < W && bz < H && isFloor[bz][bx] && !isCrate[bz][bx] && stairAt[bz][bx] < 0 && !rampCell[bz * W + bx] && !claimedRamp[bz * W + bx];
    let hLow = cellH[c0[1]][c0[0]], hHigh = cellH[c1[1]][c1[0]];
    const bx0 = c0[0] - dx, bz0 = c0[1] - dz, ax0 = c1[0] + dx, az0 = c1[1] + dz;
    if (nbOK(bx0, bz0)) { const q = cellH[bz0][bx0]; if (Math.abs(q - hLow) <= 0.45) hLow = q; }
    if (nbOK(ax0, az0)) { const q = cellH[az0][ax0]; if (Math.abs(q - hHigh) <= 0.45) hHigh = q; }
    if (hHigh - hLow < 0.35) continue;
    const ri = rampRuns.length;
    for (let i = 0; i < cells.length; i++) {
      const [x, z] = cells[i];
      claimedRamp[z * W + x] = 1; rampCell[z * W + x] = 1; runOfCell[z * W + x] = ri;
    }
    rampRuns.push({ dx, dz, x1: c0[0], z1: c0[1], x2: c1[0], z2: c1[1], cells: cells.length, hLow, hHigh });
    runCellLists.push(cells);
  }

  // 第二遍：相邻坡道对账（消除“长段先建、短段后建”造成的接缝错台）。
  // 某条坡的端点格紧挨另一条坡的格子时，把端点高度校正成对方坡面在公共边中点处的高度；迭代 3 轮收敛。
  // 典型场景：屋脊（两侧坡道在脊线相接）、大斜坡的斜向坡脚（坡脚旁的小支坡）、T 字相接。
  const midX = (gx) => (gx + 0.5) * tile - (W * tile) / 2;
  const midZ = (gz) => (gz + 0.5) * tile - (H * tile) / 2;
  const rampSurfAtEdge = (ri, edgeX, edgeZ) => {
    const rr = rampRuns[ri]; const total = rr.cells * tile;
    let lowB, p, sgn;
    if (rr.dx) { lowB = rr.dx === 1 ? worldX(rr.x1) : worldX(rr.x1 + 1); p = edgeX; sgn = rr.dx; }
    else { lowB = rr.dz === 1 ? worldZ(rr.z1) : worldZ(rr.z1 + 1); p = edgeZ; sgn = rr.dz; }
    const t = Math.max(0, Math.min(1, ((p - lowB) * sgn) / total));
    return rr.hLow + (rr.hHigh - rr.hLow) * t;
  };
  for (let pass = 0; pass < 3; pass++) {
    let changed = 0;
    for (let ri = 0; ri < rampRuns.length; ri++) {
      const rr = rampRuns[ri];
      const cells = runCellLists[ri];
      const c0 = cells[0], c1 = cells[cells.length - 1];
      const bx0 = c0[0] - rr.dx, bz0 = c0[1] - rr.dz, ax0 = c1[0] + rr.dx, az0 = c1[1] + rr.dz;
      // 公共边中点的 x / z：沿本坡朝向的那条边是直线（取边界坐标）；垂直方向取端格中心
      const eXb = rr.dx ? worldX(Math.max(bx0, c0[0])) : midX(c0[0]);
      const eZb = rr.dz ? worldZ(Math.max(bz0, c0[1])) : midZ(c0[1]);
      const eXa = rr.dx ? worldX(Math.max(ax0, c1[0])) : midX(c1[0]);
      const eZa = rr.dz ? worldZ(Math.max(az0, c1[1])) : midZ(c1[1]);
      const rb = (bx0 >= 0 && bz0 >= 0 && bx0 < W && bz0 < H) ? runOfCell[bz0 * W + bx0] : -1;
      if (rb >= 0) {
        const j = rampSurfAtEdge(rb, eXb, eZb);
        if (Math.abs(j - rr.hLow) > 0.02 && Math.abs(j - rr.hLow) <= 1.0) { rr.hLow = j; changed++; }
      }
      const ra = (ax0 >= 0 && az0 >= 0 && ax0 < W && az0 < H) ? runOfCell[az0 * W + ax0] : -1;
      if (ra >= 0) {
        const j = rampSurfAtEdge(ra, eXa, eZa);
        if (Math.abs(j - rr.hHigh) > 0.02 && Math.abs(j - rr.hHigh) <= 1.0) { rr.hHigh = j; changed++; }
      }
    }
    if (!changed) break;
  }
  // 对账后高差被抹平的坡段（两端几乎等高）不算坡：撤掉认领，格子退回普通平台（保留原始量化高度）。
  // 另外：若端点紧挨另一条坡道、但两边坡面高度差 >0.45（接不上，会形成走不通的断崖），也整段放弃不做坡。
  const keptRuns = [], keptCells = [], oldToNew = new Int16Array(rampRuns.length).fill(-1);
  for (let ri = 0; ri < rampRuns.length; ri++) {
    const rr = rampRuns[ri];
    const cells = runCellLists[ri];
    const c0 = cells[0], c1 = cells[cells.length - 1];
    let seamBad = false;
    const checkSeam = (nx, nz, edgeX, edgeZ, hEnd) => {
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) return;
      const rj = runOfCell[nz * W + nx]; if (rj < 0) return;
      const jj = rampSurfAtEdge(rj, edgeX, edgeZ);
      if (Math.abs(jj - hEnd) > 0.45) seamBad = true;
    };
    const bx0s = c0[0] - rr.dx, bz0s = c0[1] - rr.dz, ax0s = c1[0] + rr.dx, az0s = c1[1] + rr.dz;
    checkSeam(bx0s, bz0s, rr.dx ? worldX(Math.max(bx0s, c0[0])) : midX(c0[0]), rr.dz ? worldZ(Math.max(bz0s, c0[1])) : midZ(c0[1]), rr.hLow);
    checkSeam(ax0s, az0s, rr.dx ? worldX(Math.max(ax0s, c1[0])) : midX(c1[0]), rr.dz ? worldZ(Math.max(az0s, c1[1])) : midZ(c1[1]), rr.hHigh);
    if (rr.hHigh - rr.hLow >= 0.35 && !seamBad) {
      oldToNew[ri] = keptRuns.length;
      keptRuns.push(rr); keptCells.push(runCellLists[ri]);
    } else {
      for (const [x, z] of runCellLists[ri]) { rampCell[z * W + x] = 0; claimedRamp[z * W + x] = 0; }
    }
  }
  rampRuns = keptRuns;
  // 回写逐格代表高度（供寻路 / 小地图 / BFS / 墙体高度）与坡面插值参数
  for (let ri = 0; ri < rampRuns.length; ri++) {
    const rr = rampRuns[ri];
    const cells = keptCells[ri];
    for (let i = 0; i < cells.length; i++) {
      const [x, z] = cells[i];
      cellH[z][x] = Math.round((rr.hLow + (rr.hHigh - rr.hLow) * (i + 0.5) / cells.length) * 20) / 20;
      slopeAt[z * W + x] = { dx: rr.dx, dz: rr.dz, dh: (rr.hHigh - rr.hLow) / (cells.length - 1), run: ri, i, n: cells.length };
    }
  }

  // ── 地面 / 台基 / 挡土墙 ──
  for (let z = 0; z < H; z++) {
    let s = -1, keyPrev = null, hPrev = 0;
    const flush = (endX) => {
      if (s < 0) return;
      const bx0 = worldX(s), bx1 = worldX(endX), bz0 = worldZ(z), bz1 = worldZ(z + 1);
      const [col, h, under] = keyPrev;
      addGeo(col, boxGeo(bx0, h - CAP_T, bz0, bx1, h, bz1));
      if (under) {
        // 平台下方（如 A 地狱）：只保留薄地面
        colliders.push({ minX: bx0, maxX: bx1, minY: h - SLAB, maxY: h, minZ: bz0, maxZ: bz1, tag: 'floor' });
      } else {
        // 实体台基：从地底一直到地面高度，侧面即挡土墙
        colliders.push({ minX: bx0, maxX: bx1, minY: BASE_BOTTOM, maxY: h, minZ: bz0, maxZ: bz1, tag: 'floor' });
        if (h - CAP_T > BODY_BOTTOM) geos.body.push(boxGeo(bx0, BODY_BOTTOM, bz0, bx1, h - CAP_T, bz1));
      }
      s = -1; keyPrev = null;
    };
    for (let x = 0; x <= W; x++) {
      let ok = false, key = null;
      if (x < W && isFloor[z][x] && !isCrate[z][x] && stairAt[z][x] < 0 && !slopeAt[z * W + x] && !rampCell[z * W + x]) {
        const h = cellH[z][x], under = underPlatform[z][x] ? 1 : 0;
        key = [cellColor[z][x], h, under];
        ok = true;
      }
      if (ok && s >= 0 && key[0] === keyPrev[0] && key[1] === keyPrev[1] && key[2] === keyPrev[2]) continue;
      flush(x);
      if (ok) { s = x; keyPrev = key; hPrev = key[1]; }
    }
  }

  // ── 坡道：每段合成一块楔形斜面（顶面 = 坡面）+ 下方实体台基 + ramp 碰撞 ──
  for (let ri = 0; ri < rampRuns.length; ri++) {
    const r = rampRuns[ri];
    const x1 = Math.min(r.x1, r.x2), x2 = Math.max(r.x1, r.x2);
    const z1 = Math.min(r.z1, r.z2), z2 = Math.max(r.z1, r.z2);
    const X0 = worldX(x1), X1 = worldX(x2 + 1), Z0 = worldZ(z1), Z1 = worldZ(z2 + 1);
    const hLow = r.hLow, hHigh = r.hHigh;
    // 四角高度：A(X0,Z0) B(X1,Z0) C(X1,Z1) D(X0,Z1)
    let hA, hB, hC, hD;
    if (r.dx === 1) { hA = hLow; hD = hLow; hB = hHigh; hC = hHigh; }
    else if (r.dx === -1) { hB = hLow; hC = hLow; hA = hHigh; hD = hHigh; }
    else if (r.dz === 1) { hA = hLow; hB = hLow; hC = hHigh; hD = hHigh; }
    else { hC = hLow; hD = hLow; hA = hHigh; hB = hHigh; }
    const baseY = hLow - RAMP_T;
    geos.ramp.push(wedgeGeo(X0, Z0, X1, Z1, baseY, hA, hB, hC, hD));
    if (baseY > BODY_BOTTOM) geos.body.push(boxGeo(X0, BODY_BOTTOM, Z0, X1, baseY, Z1));
    colliders.push({ minX: X0, maxX: X1, minY: BASE_BOTTOM, maxY: hLow - 0.02, minZ: Z0, maxZ: Z1, tag: 'floor' });
    const horiz = r.dx !== 0;
    const h0 = horiz ? (r.dx === 1 ? hLow : hHigh) : (r.dz === 1 ? hLow : hHigh);
    const h1 = horiz ? (r.dx === 1 ? hHigh : hLow) : (r.dz === 1 ? hHigh : hLow);
    colliders.push({ tag: 'ramp', axis: horiz ? 'x' : 'z', h0, h1, minX: X0, maxX: X1, minY: baseY, maxY: hHigh, minZ: Z0, maxZ: Z1, run: ri });
    // 坡顶收边石（仅视觉）：高端平台边缘压一条 7cm 石条（1cm 凸起若登记碰撞会让胶囊在坡顶前 0.4m 卡住）
    if (horiz) {
      const ex = r.dx === 1 ? X1 : X0;
      geos.trim.push(boxGeo(r.dx === 1 ? ex - 0.07 : ex, hHigh - 0.03, Z0 + 0.02, r.dx === 1 ? ex : ex + 0.07, hHigh + 0.01, Z1 - 0.02));
    } else {
      const ez = r.dz === 1 ? Z1 : Z0;
      geos.trim.push(boxGeo(X0 + 0.02, hHigh - 0.03, r.dz === 1 ? ez - 0.07 : ez, X1 - 0.02, hHigh + 0.01, r.dz === 1 ? ez : ez + 0.07));
    }
    // 坡脚两侧的挡边（仅视觉）：坡面比侧邻格低差 ≥0.25 的边补一道 12cm 石质缘石，读作“斜坡的侧墙”
  }

  // 台地边缘的踏步鼻线：凡是比相邻可行走格高 0.25m 以上的边，都加一条 0.10m 高的石质收边，
  // 逐格渲染出来的高差因此读作一级级台阶，而不是参差的砖块断面。
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isFloor[z][x] || isCrate[z][x] || rampCell[z * W + x]) continue;
    const h = cellH[z][x];
    const x0 = worldX(x), x1 = worldX(x + 1), z0 = worldZ(z), z1 = worldZ(z + 1);
    for (let k = 0; k < 4; k++) {
      const dx = DIRS4[k][0], dz = DIRS4[k][1];
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H || !isFloor[nz][nx]) continue;
      if (rampCell[nz * W + nx]) continue; // S16.5：邻格是坡道就不加鼻线（会悬空戳出坡面）
      if (h - cellH[nz][nx] < 0.25) continue;
      const d = 0.08;
      if (dx === 1) geos.trim.push(boxGeo(x1 - d, h - 0.115, z0 + 0.02, x1 + 0.015, h + 0.008, z1 - 0.02));
      else if (dx === -1) geos.trim.push(boxGeo(x0 - 0.015, h - 0.115, z0 + 0.02, x0 + d, h + 0.008, z1 - 0.02));
      else if (dz === 1) geos.trim.push(boxGeo(x0 + 0.02, h - 0.115, z1 - d, x1 - 0.02, h + 0.008, z1 + 0.015));
      else geos.trim.push(boxGeo(x0 + 0.02, h - 0.115, z0 - 0.015, x1 - 0.02, h + 0.008, z0 + d));
    }
  }

  // ── 矮箱（可跳上） ──
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isCrate[z][x]) continue;
    const base = cellH[z][x];
    const px = (x + 0.5) * tile - (W * tile) / 2, pz = (z + 0.5) * tile - (H * tile) / 2;
    const s = tile * 0.8, top = base + CRATE_H;
    geos.crate.push(boxGeo(px - s / 2, base, pz - s / 2, px + s / 2, top, pz + s / 2));
    colliders.push({ minX: px - s / 2, maxX: px + s / 2, minY: base, maxY: top, minZ: pz - s / 2, maxZ: pz + s / 2, tag: 'crate' });
    // 箱体建模细节：四角立柱 + 上下围框 + 四面斜撑 + 金属包角/合页（仅视觉，不改碰撞）
    const h = CRATE_H, halfS = s / 2, post = 0.062, out = 0.012;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      geos.crateFrame.push(rotBoxGeo(px + sx * (halfS - post / 2 + out), base + h / 2, pz + sz * (halfS - post / 2 + out), post, h + 0.03, post));
      // 金属包角（上、下）
      geos.crateMetal.push(boxGeo(px + sx * (halfS - 0.035) - 0.06 + sx * out, top - 0.085, pz + sz * (halfS - 0.035) - 0.06 + sz * out,
        px + sx * (halfS - 0.035) + 0.06 + sx * out, top + 0.02, pz + sz * (halfS - 0.035) + 0.06 + sz * out));
      geos.crateMetal.push(boxGeo(px + sx * (halfS - 0.035) - 0.06 + sx * out, base - 0.015, pz + sz * (halfS - 0.035) - 0.06 + sz * out,
        px + sx * (halfS - 0.035) + 0.06 + sx * out, base + 0.09, pz + sz * (halfS - 0.035) + 0.06 + sz * out));
    }
    for (const y of [base + 0.075, top - 0.075]) {
      geos.crateFrame.push(boxGeo(px - halfS - out, y - 0.045, pz - halfS - out, px + halfS + out, y + 0.045, pz - halfS + 0.01));
      geos.crateFrame.push(boxGeo(px - halfS - out, y - 0.045, pz + halfS - 0.01, px + halfS + out, y + 0.045, pz + halfS + out));
      geos.crateFrame.push(boxGeo(px - halfS - out, y - 0.045, pz - halfS - out, px - halfS + 0.01, y + 0.045, pz + halfS + out));
      geos.crateFrame.push(boxGeo(px + halfS - 0.01, y - 0.045, pz - halfS - out, px + halfS + out, y + 0.045, pz + halfS + out));
    }
    const diagLen = Math.hypot(s * 0.7, h * 0.7), ang = Math.atan2(h * 0.7, s * 0.7);
    for (const sz of [-1, 1]) for (const dir of [-1, 1]) {
      geos.crateFrame.push(rotBoxGeo(px, base + h * 0.5, pz + sz * (halfS + 0.014), diagLen, 0.055, 0.026, 0, 0, dir * ang));
    }
    for (const sx of [-1, 1]) for (const dir of [-1, 1]) {
      geos.crateFrame.push(rotBoxGeo(px + sx * (halfS + 0.014), base + h * 0.5, pz, 0.026, 0.055, diagLen, dir * ang, 0, 0));
    }
    // 金属合页/锁扣与顶部交叉捆绳
    geos.crateMetal.push(boxGeo(px - 0.07, top - 0.16, pz - halfS - 0.025, px + 0.07, top - 0.07, pz - halfS + 0.01));
    geos.crateRope.push(boxGeo(px - 0.022, top + 0.004, pz - halfS - 0.03, px + 0.022, top + 0.022, pz + halfS + 0.03));
    geos.crateRope.push(boxGeo(px - halfS - 0.03, top + 0.004, pz - 0.022, px + halfS + 0.03, top + 0.022, pz + 0.022));
  }

  // ── 道具（发电机 / 箱子 / 柱子等） ──
  const props = [];
  const propTaken = new Uint8Array(N);
  for (const rawProp of def.props || []) {
    let [x1, y1, x2, y2, h, kind = 'box', baseAbs] = rawProp;
    // S16.5 真斜坡：落在坡道上 / 紧贴坡道口（8 邻域）的道具会把 1 格宽的坡道通道堵死（实测胶囊走不上去），
    // 挪到最近一格同层平地（不邻坡道、不占出生点/包点）；找不到就撤掉这道具。
    let blocksRamp = false;
    for (let z = Math.max(0, y1 - 1); z <= Math.min(H - 1, y2 + 1) && !blocksRamp; z++)
      for (let x = Math.max(0, x1 - 1); x <= Math.min(W - 1, x2 + 1); x++)
        if (rampCell[z * W + x] || slopeAt[z * W + x]) { blocksRamp = true; break; }
    if (blocksRamp) {
      const bRef = baseAbs !== undefined ? baseAbs : cellH[Math.min(H - 1, y1)][Math.min(W - 1, x1)];
      let best = null, bestD = 1e9;
      for (let oz = -24; oz <= 24; oz++) for (let ox = -24; ox <= 24; ox++) {
        if (!ox && !oz) continue;
        const ax = x1 + ox, az = y1 + oz, bx = x2 + ox, bz = y2 + oz;
        if (ax < 1 || az < 1 || bx >= W - 1 || bz >= H - 1) continue;
        let ok = true;
        // 本体格 + 正交四邻不沾坡道（斜角相邻不算堵口）
        for (let z = az; z <= bz && ok; z++) for (let x = ax; x <= bx && ok; x++) {
          if (rampCell[z * W + x] || slopeAt[z * W + x]) { ok = false; break; }
          if (!isFloor[z][x] || isCrate[z][x] || stairAt[z][x] >= 0 || propTaken[z * W + x]) { ok = false; break; }
          if ('ABCsd'.includes(grid[z][x])) { ok = false; break; }
          if (Math.abs(cellH[z][x] - bRef) > 0.6) { ok = false; break; }
          for (const [ddx, ddz] of DIRS4) {
            const qx = x + ddx, qz = z + ddz;
            if (qx < 0 || qz < 0 || qx >= W || qz >= H || rampCell[qz * W + qx] || slopeAt[qz * W + qx]) { ok = false; break; }
          }
        }
        if (!ok) continue;
        const d2 = ox * ox + oz * oz;
        if (d2 < bestD) { bestD = d2; best = [ox, oz]; }
      }
      if (best) { x1 += best[0]; x2 += best[0]; y1 += best[1]; y2 += best[1]; }
      else continue; // 找不到同层空地：这道具与斜坡冲突，直接撤掉
    }
    for (let z = Math.max(0, y1); z <= Math.min(H - 1, y2); z++) for (let x = Math.max(0, x1); x <= Math.min(W - 1, x2); x++) propTaken[z * W + x] = 1;
    const xa = Math.max(0, x1), xb = Math.min(W - 1, x2), za = Math.max(0, y1), zb = Math.min(H - 1, y2);
    const base = baseAbs !== undefined ? baseAbs : cellH[za][xa];
    const bx0 = worldX(xa), bx1 = worldX(xb + 1), bz0 = worldZ(za), bz1 = worldZ(zb + 1);
    const top = base + h;
    const col = PROP_COLORS[kind] ?? PROP_COLORS.box;
    let arr = geos.prop.get(col); if (!arr) { arr = []; geos.prop.set(col, arr); }
    arr.push(boxGeo(bx0, base, bz0, bx1, top, bz1));
    colliders.push({ minX: bx0, maxX: bx1, minY: base, maxY: top, minZ: bz0, maxZ: bz1, tag: 'prop', kind });
    props.push({ x1: xa, y1: za, x2: xb, y2: zb, base, top, kind });
    // ── 道具精细建模（仅视觉附加件，碰撞保持原包围盒）──
    const w = bx1 - bx0, d = bz1 - bz0, cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
    const long = w >= d;
    if (kind === 'generator' || kind === 'metal') {
      // 底座工字钢与防滑垫、四周散热百叶、顶部排气管/阀门、状态指示灯
      for (const s of [-1, 1]) {
        geos.propDark.push(boxGeo(bx0 - 0.03, base - 0.01, bz0 - 0.03, bx1 + 0.03, base + 0.07, bz1 + 0.03));
        colBox(bx0 - 0.03, base - 0.01, bz0 - 0.03, bx1 + 0.03, base + 0.07, bz1 + 0.03, 'propSkirt');
        const tz0 = bz0 + (s > 0 ? d * 0.78 : -0.04), tz1 = bz0 + (s > 0 ? d + 0.04 : d * 0.22);
        geos.propTrim.push(boxGeo(bx0 + w * 0.1, top - 0.04, tz0, bx1 - w * 0.1, top + 0.035, tz1));
        colBox(bx0 + w * 0.1, top - 0.04, tz0, bx1 - w * 0.1, top + 0.035, tz1, 'propTopTrim');
      }
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const y = base + h * (0.34 + r * 0.11);
        for (const s of [-1, 1]) {
          // 前后面（z±）与左右面（x±）百叶格栅
          geos.propDark.push(rotBoxGeo(cx, y, cz + s * (d / 2 + 0.012), w * 0.62, 0.038, 0.026, s * 0.25, 0, 0));
          geos.propDark.push(rotBoxGeo(cx + s * (w / 2 + 0.012), y, cz, 0.026, 0.038, d * 0.62, 0, 0, s * 0.25));
        }
      }
      // 顶部排气管 + 弯头 + 法兰 + 小阀门
      const pipeR = Math.max(0.045, Math.min(0.1, Math.min(w, d) * 0.09));
      const pxp = cx + (long ? w * 0.28 : 0), pzp = cz + (long ? 0 : d * 0.28);
      geos.propTrim.push(cylGeo(pxp, top + 0.13, pzp, pipeR, 0.26, null, 0, 0, 12));
      geos.propTrim.push(cylGeo(pxp, top + 0.275, pzp, pipeR * 1.35, 0.055, null, 0, 0, 12));
      geos.propTrim.push(cylGeo(pxp + (long ? 0.09 : 0), top + 0.32, pzp + (long ? 0 : 0.09), pipeR * 0.82, 0.15, null, 0, long ? Math.PI / 2 : 0, 12));
      geos.propGlow.push(boxGeo(cx - 0.055 + (long ? w * 0.32 : 0), top - 0.36, cz - 0.03, cx + 0.055 + (long ? w * 0.32 : 0), top - 0.28, cz + 0.03));
      geos.propGlow.push(boxGeo(cx + (long ? w * 0.32 - 0.025 : 0), top - 0.2, cz + (long ? 0 : d * 0.32) - 0.03, cx + (long ? w * 0.32 + 0.025 : 0), top - 0.15, cz + (long ? 0 : d * 0.32) + 0.03));
      colBox(pxp - 0.16, top, pzp - 0.16, pxp + 0.16, top + 0.42, pzp + 0.16, 'propExhaust');
    } else if (kind === 'pillar' || kind === 'stone') {
      // 柱础、柱头、腰线与凹槽饰条；石墩顶部压板
      const over = kind === 'pillar' ? 0.16 : 0.07;
      geos.propTrim.push(boxGeo(bx0 - over, base - 0.01, bz0 - over, bx1 + over, base + (kind === 'pillar' ? 0.22 : 0.1), bz1 + over));
      geos.propTrim.push(boxGeo(bx0 - over, top - (kind === 'pillar' ? 0.2 : 0.09), bz0 - over, bx1 + over, top + 0.03, bz1 + over));
      colBox(bx0 - over, base - 0.01, bz0 - over, bx1 + over, base + (kind === 'pillar' ? 0.22 : 0.1), bz1 + over, 'propBase');
      colBox(bx0 - over, top - (kind === 'pillar' ? 0.2 : 0.09), bz0 - over, bx1 + over, top + 0.03, bz1 + over, 'propCap');
      if (kind === 'pillar') {
        geos.propTrim.push(boxGeo(bx0 - 0.06, base + h * 0.5 - 0.05, bz0 - 0.06, bx1 + 0.06, base + h * 0.5 + 0.05, bz1 + 0.06));
        colBox(bx0 - 0.06, base + h * 0.5 - 0.05, bz0 - 0.06, bx1 + 0.06, base + h * 0.5 + 0.05, bz1 + 0.06, 'propBand');
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          geos.propDark.push(boxGeo(cx + sx * (w / 2 - 0.025) - 0.018, base + 0.24, cz + sz * (d / 2 - 0.025) - 0.018,
            cx + sx * (w / 2 - 0.025) + 0.018, top - 0.22, cz + sz * (d / 2 - 0.025) + 0.018));
        }
      }
    } else {
      // 木箱/木制道具：四角包木条 + 金属捆带 + 木纹横撑
      const post = 0.075;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        geos.propTrim.push(rotBoxGeo(cx + sx * (w / 2 - post / 2), base + h / 2, cz + sz * (d / 2 - post / 2), post + 0.02, h + 0.03, post + 0.02));
      }
      for (const y of [base + h * 0.22, base + h * 0.78]) {
        geos.propDark.push(boxGeo(bx0 - 0.012, y - 0.035, bz0 - 0.012, bx1 + 0.012, y + 0.035, bz1 + 0.012));
      }
      if (h > 0.7) {
        for (const sz of [-1, 1]) {
          geos.propTrim.push(rotBoxGeo(cx, base + h * 0.5, cz + sz * (d / 2 + 0.012), Math.hypot(w * 0.72, h * 0.55), 0.055, 0.028, 0, 0, sz * Math.atan2(h * 0.55, w * 0.72)));
        }
      }
      // 包角木条/捆带/斜撑整体外凸 2.6cm（含 3cm 顶帽高）
      colBox(bx0 - 0.026, base, bz0 - 0.026, bx1 + 0.026, top + 0.015, bz1 + 0.026, 'propWoodTrim');
    }
  }

  // ── 场景陈设：按主题把参考图里的杂物铺满（逐格哈希，避免整图复制粘贴）──
  // 参考图里的地面从来不是空的：木箱、油桶、托盘、沙袋、管道、空调机、摊位、花坛、路灯、缆线……
  // 这些陈设只放在 3×3 全空的室内格，外圈 5×5 至少 14 格可走，保证不会堵死任何通路。
  // 地面格到最近实体墙的距离（陈设贴墙摆放用）
  const wallNear = new Int16Array(N).fill(99);
  {
    const q = new Int32Array(N); let qh = 0, qt = 0;
    for (let i = 0; i < N; i++) if (solidM[i]) { wallNear[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const i = q[qh++], x = i % W, z = (i / W) | 0, d = wallNear[i] + 1;
      if (d > 4) continue;
      for (const [ddx, ddz] of DIRS4) {
        const nx = x + ddx, nz = z + ddz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const j = nz * W + nx;
        if (wallNear[j] <= d) continue;
        wallNear[j] = d; q[qt++] = j;
      }
    }
  }
  const decoHash = (() => { let h = 2166136261; const str = String(def.id || 'map'); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; })();
  const rnd = (x, z, salt) => {
    let h = Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(z + 0x7f4a, 0xc2b2ae35) ^ decoHash ^ Math.imul(salt + 1, 0x27d4eb2f);
    h ^= h >>> 15; h = Math.imul(h, 0x2545f491); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
  const decoBlock = new Uint8Array(N);
  const C = { wood: 0x8a6239, metal: 0x556069, rust: 0x7d472a, fabric: 0xb04a3a, plant: 0x4a6b3d };
  // 常用小构件
  const bx = (b, x0, y0, z0, x1, y1, z1) => geos[b].push(boxGeo(x0, y0, z0, x1, y1, z1));
  const bar = (b, cx, cy, cz, sx, sy, sz, ry = 0) => geos[b].push(rotBoxGeo(cx, cy, cz, sx, sy, sz, 0, ry, 0));
  const cy = (b, cx, cyy, cz, r, len, rx = 0, rz = 0, seg = 12) => geos[b].push(cylGeo(cx, cyy, cz, r, len, 0, rx, rz, seg));

  // S16 陈设碰撞：场景陈设（木箱 / 油桶 / 托盘 / 沙袋 / 摊台……）全部可以站上去、挡子弹、挡路。
  // tag: 'deco' —— 与玩法道具（prop/crate）区分，寻路按真实碰撞自动绕行。
  const decoCol = (kind, minX, maxX, minY, maxY, minZ, maxZ) => {
    if (maxX - minX < 0.02 || maxZ - minZ < 0.02 || maxY - minY < 0.02) return;
    colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, tag: 'deco', kind });
  };

  const crate = (cx, cz, base, s, ry) => {
    const h = s * 0.92, hh = s / 2;
    bar('propWood', cx, base + h / 2, cz, s, h, s, ry);
    // 旋转后的轴对齐包围盒（碰撞用）
    const ext = (s / 2) * (Math.abs(Math.cos(ry)) + Math.abs(Math.sin(ry))) + 0.01;
    decoCol('crate', cx - ext, cx + ext, base, base + h, cz - ext, cz + ext);
    // 四角立柱 + 上下围框 + 斜撑 + 铁包角
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const pt = (ox, oz) => [cx + ox * cs - oz * sn, cz + ox * sn + oz * cs];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [px, pz] = pt(sx * (hh - 0.035), sz * (hh - 0.035));
      bar('propWoodDark', px, base + h / 2, pz, 0.07, h + 0.02, 0.07, ry);
      const [mx, mz] = pt(sx * (hh - 0.03), sz * (hh - 0.03));
      bar('propMetalDark', mx, base + h - 0.09, mz, 0.075, 0.12, 0.075, ry);
      bar('propMetalDark', mx, base + 0.065, mz, 0.075, 0.1, 0.075, ry);
    }
    for (const yy of [base + 0.12, base + h - 0.1]) for (const sz of [-1, 1]) {
      const [mx, mz] = pt(0, sz * (hh + 0.008));
      bar('propWoodDark', mx, yy, mz, s + 0.02, 0.07, 0.03, ry);
    }
    for (const zz of [-1, 0, 1]) {
      const [mx, mz] = pt(0, zz * hh * 0.55);
      bar('propWood', mx, base + h / 2, mz, 0.035, h * 0.94, s + 0.01, ry);
    }
    const [lx, lz] = pt(0, -(hh + 0.01));
    bar('propMetal', lx, base + h * 0.62, lz, 0.16, 0.07, 0.02, ry);
  };

  const A = {
    cratePile(cx, cz, base, r) {
      const n = 1 + Math.floor(r(1) * 3);
      const s0 = 0.62 + r(2) * 0.22;
      crate(cx - 0.1 + r(3) * 0.2, cz - 0.1, base, s0, r(4) * 1.2);
      if (n > 1) crate(cx + 0.34, cz + 0.2, base, s0 * 0.8, r(5) * 1.4);
      if (n > 2) crate(cx + 0.06, cz + 0.02, base + s0 * 0.92, s0 * 0.72, r(6) * 1.4);
      if (n > 2) bx('propPaper', cx - 0.45, base + 0.002, cz + 0.3, cx - 0.1, base + 0.02, cz + 0.62);
    },
    barrelGroup(cx, cz, base, r) {
      const n = 1 + Math.floor(r(7) * 3);
      for (let i = 0; i < n; i++) {
        const a = r(8 + i) * 6.283, d = i === 0 ? 0 : 0.42 + r(20 + i) * 0.12;
        const bxp = cx + Math.cos(a) * d, bzp = cz + Math.sin(a) * d;
        const col = i === 0 ? 'propRust' : 'propMetal';
        cy(col, bxp, base + 0.42, bzp, 0.25, 0.84, 0, 0, 14);
        cy('propMetalDark', bxp, base + 0.13, bzp, 0.265, 0.055, 0, 0, 14);
        cy('propMetalDark', bxp, base + 0.72, bzp, 0.265, 0.055, 0, 0, 14);
        cy('propMetalDark', bxp, base + 0.43, bzp, 0.258, 0.05, 0, 0, 14);
        cy('propMetalDark', bxp + 0.16, base + 0.6, bzp, 0.045, 0.05, 0, 1.5708, 8);
        decoCol('barrel', bxp - 0.25, bxp + 0.25, base, base + 0.85, bzp - 0.25, bzp + 0.25);
      }
    },
    palletStack(cx, cz, base, r) {
      const n = 2 + Math.floor(r(9) * 3);
      for (let i = 0; i < n; i++) {
        const y = base + i * 0.15, ox = (r(30 + i) - 0.5) * 0.08;
        for (let k = 0; k < 3; k++) bx('propWoodDark', cx - 0.5, y + 0.02, cz - 0.42 + k * 0.38, cx + 0.5, y + 0.055, cz - 0.34 + k * 0.38);
        for (let k = 0; k < 5; k++) bx('propWood', cx - 0.52 + ox, y + 0.075, cz - 0.44 + k * 0.22, cx + 0.52 + ox, y + 0.105, cz - 0.3 + k * 0.22);
        for (const sx of [-1, 1]) bx('propWoodDark', cx + sx * 0.45, y, cz - 0.44, cx + sx * 0.49, y + 0.02, cz + 0.44);
      }
      decoCol('pallet', cx - 0.54, cx + 0.54, base, base + n * 0.15, cz - 0.45, cz + 0.45);
    },
    sandbagWall(cx, cz, base, r) {
      const rows = 2 + Math.floor(r(10) * 2);
      for (let i = 0; i < rows; i++) {
        for (let k = 0; k < 3; k++) {
          const off = (i % 2) * 0.16;
          bx('propPaper', cx - 0.62 + k * 0.42 + off, base + i * 0.2, cz - 0.22, cx - 0.24 + k * 0.42 + off, base + 0.19 + i * 0.2, cz + 0.22);
          bx('propStone', cx - 0.6 + k * 0.42 + off, base + 0.14 + i * 0.2, cz - 0.2, cx - 0.26 + k * 0.42 + off, base + 0.2 + i * 0.2, cz + 0.2);
        }
      }
      decoCol('sandbag', cx - 0.62, cx + 0.78, base, base + rows * 0.2, cz - 0.24, cz + 0.24);
    },
    pipeCluster(cx, cz, base, r) {
      const n = 2 + Math.floor(r(11) * 2);
      let hMax = 0, xMax = -1e9;
      for (let i = 0; i < n; i++) {
        const ox = -0.3 + i * 0.32, h = 2.2 + r(40 + i) * 0.9;
        hMax = Math.max(hMax, h); xMax = Math.max(xMax, ox);
        cy('propMetal', cx + ox, base + h / 2, cz, 0.07, h, 0, 0, 10);
        for (const yy of [base + 0.25, base + h * 0.55, base + h - 0.2]) cy('propMetalDark', cx + ox, yy, cz, 0.12, 0.07, 0, 0, 10);
        cy('propRust', cx + ox, base + h + 0.05, cz, 0.1, 0.16, 0, 0, 10);
      }
      cy('propRust', cx, base + 1.35, cz + 0.14, 0.05, 0.7, 0, 1.5708, 8);
      cy('propMetalDark', cx + 0.36, base + 1.2, cz + 0.14, 0.18, 0.05, 1.5708, 0, 12);
      for (let k = 0; k < 6; k++) cy('propMetalDark', cx + 0.36 + Math.cos(k) * 0.16, base + 1.2 + Math.sin(k) * 0.16, cz + 0.14, 0.014, 0.32, 0, 0.3, 6);
      // 贴合实际管束：最高管顶+管帽、法兰半径、手轮外伸；顶层高过 3.2m 单独拆一段（陈设碰撞高度上限）
      decoCol('pipe', cx - 0.42, cx + Math.max(xMax + 0.14, 0.56), base, base + Math.min(3.0, hMax + 0.14), cz - 0.14, cz + 0.31);
      if (hMax + 0.14 > 3.0) decoCol('pipe-top', cx - 0.42, cx + Math.max(xMax + 0.14, 0.56), base + 2.98, base + hMax + 0.14, cz - 0.14, cz + 0.31);
    },
    acUnit(cx, cz, base, r) {
      const w = 0.86, d = 0.6, h = 0.66, ry = r(12) > 0.5 ? 0 : 1.5708;
      bar('propMetal', cx, base + h / 2, cz, w, h, d, ry);
      for (let i = 0; i < 6; i++) bar('propMetalDark', cx, base + 0.1 + i * 0.09, cz + (ry ? 0 : d / 2) + 0.006, w - 0.1, 0.035, 0.02, ry);
      bar('propMetalDark', cx, base + h - 0.06, cz, w + 0.04, 0.08, d + 0.04, ry);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar('propMetalDark', cx + sx * (w / 2 - 0.08), base + 0.05, cz + sz * (d / 2 - 0.07), 0.1, 0.1, 0.1, ry);
      cy('propRust', cx + w * 0.28, base + 0.3, cz + d * 0.55, 0.035, 1.3, 0.12, 0, 8);
      decoCol('ac', cx - (ry ? d / 2 : w / 2), cx + (ry ? d / 2 : w / 2), base, base + h, cz - (ry ? w / 2 : d / 2), cz + (ry ? w / 2 : d / 2));
    },
    stall(cx, cz, base, r) {
      const w = 1.7, d = 1.15, h = 2.25;
      // 四根方柱 + 底部横撑
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar('propWoodDark', cx + sx * (w / 2 - 0.06), base + h / 2, cz + sz * (d / 2 - 0.06), 0.1, h, 0.1);
      for (const sz of [-1, 1]) bar('propWoodDark', cx, base + 0.16, cz + sz * (d / 2 - 0.06), w - 0.1, 0.07, 0.07);
      // 台面 + 前挡板
      bx('propWood', cx - w / 2 - 0.05, base + 0.84, cz - d / 2 + 0.02, cx + w / 2 + 0.05, base + 0.94, cz + d / 2);
      bx('propWoodDark', cx - w / 2, base + 0.18, cz + d / 2 - 0.06, cx + w / 2, base + 0.84, cz + d / 2 + 0.02);
      // 条纹遮阳篷：一整块斜板 + 双色条
      for (let i = 0; i < 8; i++) {
        const col = i % 2 ? 'propFabric' : 'propPaper';
        bar(col, cx - w / 2 + 0.11 + i * 0.21, base + h + 0.06, cz, 0.215, 0.07, d + 0.4, 0);
      }
      bx('propFabric', cx - w / 2 - 0.08, base + h + 0.0, cz - d / 2 - 0.2, cx + w / 2 + 0.08, base + h + 0.03, cz - d / 2 - 0.14);
      bx('propFabric', cx - w / 2 - 0.08, base + h + 0.0, cz + d / 2 + 0.14, cx + w / 2 + 0.08, base + h + 0.03, cz + d / 2 + 0.2);
      // 摊位货：箱子 + 布袋 + 秤
      crate(cx - 0.52, cz + 0.06, base + 0.94, 0.4, 0.24);
      crate(cx + 0.46, cz - 0.04, base + 0.94, 0.32, -0.18);
      bx('propPaper', cx - 0.02, base + 0.94, cz + 0.18, cx + 0.26, base + 1.1, cz + 0.4);
      cy('propMetal', cx + 0.1, base + 1.02, cz - 0.32, 0.13, 0.04, 0, 0, 12);
      // 篷下串灯
      for (let i = 0; i < 3; i++) {
        cy('propGlow', cx - 0.55 + i * 0.55, base + h - 0.16, cz, 0.055, 0.12, 0, 0, 8);
        cy('propMetalDark', cx - 0.55 + i * 0.55, base + h - 0.05, cz, 0.012, 0.2, 0, 0, 6);
      }
      // 摊台可跳上台面；遮阳篷挡住头顶（人站不上去）
      decoCol('stall', cx - w / 2 - 0.05, cx + w / 2 + 0.05, base, base + 0.94, cz - d / 2, cz + d / 2);
      decoCol('stall-roof', cx - w / 2 - 0.08, cx + w / 2 + 0.08, base + h, base + h + 0.12, cz - d / 2 - 0.2, cz + d / 2 + 0.2);
    },
    rug(cx, cz, base, r) {
      const w = 1.5 + r(120) * 0.7, d = 1.0 + r(121) * 0.5;
      bx('propFabric', cx - w / 2, base + 0.005, cz - d / 2, cx + w / 2, base + 0.022, cz + d / 2);
      bx('propPaper', cx - w / 2 + 0.09, base + 0.022, cz - d / 2 + 0.09, cx + w / 2 - 0.09, base + 0.03, cz + d / 2 - 0.09);
      bx('propFabric', cx - w / 2 + 0.18, base + 0.03, cz - d / 2 + 0.18, cx + w / 2 - 0.18, base + 0.036, cz + d / 2 - 0.18);
      for (let i = 0; i < 6; i++) bx('propPaper', cx - w / 2 + 0.12 + i * (w - 0.3) / 5, base + 0.004, cz - d / 2 - 0.09, cx - w / 2 + 0.17 + i * (w - 0.3) / 5, base + 0.05, cz + d / 2 + 0.09);
      // 地毯含流苏总厚 5cm，登记贴地碰撞（可直接走上去）
      decoCol('rug', cx - w / 2, cx + w / 2, base, base + 0.05, cz - d / 2 - 0.09, cz + d / 2 + 0.09);
    },
    planter(cx, cz, base, r) {
      const s = 0.62 + r(13) * 0.16;
      bx('propStone', cx - s, base, cz - s, cx + s, base + 0.42, cz + s);
      bx('propStone', cx - s - 0.05, base + 0.38, cz - s - 0.05, cx + s + 0.05, base + 0.47, cz + s + 0.05);
      bx('propWoodDark', cx - s + 0.06, base + 0.4, cz - s + 0.06, cx + s - 0.06, base + 0.43, cz + s - 0.06);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.IcosahedronGeometry(0.2 + r(50 + i) * 0.12, 0);
        g.translate(cx + (r(60 + i) - 0.5) * 0.7, base + 0.6 + r(70 + i) * 0.22, cz + (r(80 + i) - 0.5) * 0.7);
        geos.propPlant.push(g);
      }
      decoCol('planter', cx - s - 0.05, cx + s + 0.05, base, base + 0.47, cz - s - 0.05, cz + s + 0.05);
    },
    lampPost(cx, cz, base, r) {
      cy('propMetalDark', cx, base + 0.06, cz, 0.19, 0.12, 0, 0, 12);
      cy('propMetal', cx, base + 1.35, cz, 0.06, 2.6, 0, 0, 10);
      bar('propMetal', cx + 0.16, base + 2.6, cz, 0.36, 0.06, 0.06);
      bar('propMetalDark', cx + 0.32, base + 2.44, cz, 0.26, 0.1, 0.26);
      cy('propGlow', cx + 0.32, base + 2.36, cz, 0.11, 0.12, 0, 0, 10);
      cy('propMetalDark', cx + 0.32, base + 2.3, cz, 0.02, 0.06, 0, 0, 6);
      decoCol('lamp', cx - 0.19, cx + 0.19, base, base + 2.66, cz - 0.19, cz + 0.19);
      // 横臂 + 灯头/灯罩/底针整体包络（可当平台站立）
      decoCol('lamp-head', cx + 0.02, cx + 0.46, base + 2.27, base + 2.66, cz - 0.15, cz + 0.15);
    },
    cableRun(cx, cz, base, r) {
      for (const sx of [-1, 1]) cy('propMetalDark', cx + sx * 0.92, base + 1.4, cz, 0.05, 2.8, 0, 0, 8);
      for (let i = 0; i < 3; i++) bar('propMetalDark', cx, base + 2.6 - i * 0.09, cz - 0.05 + i * 0.05, 1.86, 0.025, 0.025, 0);
      cy('propGlow', cx, base + 2.36, cz, 0.09, 0.14, 0, 0, 10);
      cy('propMetalDark', cx, base + 2.46, cz, 0.13, 0.05, 0, 0, 10);
      for (const sx of [-1, 1]) decoCol('cable', cx + sx * 0.92 - 0.1, cx + sx * 0.92 + 0.1, base, base + 2.8, cz - 0.1, cz + 0.1);
      // 横担 + 吊灯包络
      decoCol('cable-span', cx - 0.93, cx + 0.93, base + 2.29, base + 2.66, cz - 0.14, cz + 0.14);
    },
    machine(cx, cz, base, r) {
      const w = 1.1, d = 0.8, h = 1.25;
      bx('propMetal', cx - w / 2, base, cz - d / 2, cx + w / 2, base + h, cz + d / 2);
      bx('propMetalDark', cx - w / 2 - 0.03, base + h - 0.09, cz - d / 2 - 0.03, cx + w / 2 + 0.03, base + h, cz + d / 2 + 0.03);
      bx('propMetalDark', cx - w / 2 + 0.06, base + 0.1, cz + d / 2, cx + w / 2 - 0.06, base + 0.92, cz + d / 2 + 0.02);
      for (let i = 0; i < 5; i++) bx('propMetal', cx - w / 2 + 0.12, base + 0.18 + i * 0.14, cz + d / 2 + 0.03, cx + w / 2 - 0.12, base + 0.24 + i * 0.14, cz + d / 2 + 0.05);
      cy('propWhite', cx + 0.28, base + 0.62, cz + d / 2 + 0.05, 0.11, 0.03, 1.5708, 0, 14);
      cy('propGlow', cx - 0.2, base + 0.62, cz + d / 2 + 0.05, 0.04, 0.03, 1.5708, 0, 10);
      // 警示斜纹 + 顶部排气
      for (let i = 0; i < 4; i++) bar('propRust', cx - 0.42 + i * 0.26, base + 1.02, cz - d / 2 + 0.01, 0.1, 0.16, 0.02, 0.4);
      cy('propMetalDark', cx + 0.34, base + h + 0.28, cz, 0.1, 0.6, 0, 0, 10);
      cy('propMetalDark', cx + 0.34, base + h + 0.6, cz, 0.16, 0.08, 0, 0, 10);
      decoCol('machine', cx - w / 2 - 0.03, cx + w / 2 + 0.03, base, base + h, cz - d / 2 - 0.03, cz + d / 2 + 0.03);
      // 顶部排气管 + 法兰
      decoCol('machine-exhaust', cx + 0.34 - 0.17, cx + 0.34 + 0.17, base + h, base + h + 0.65, cz - 0.17, cz + 0.17);
    },
    tirePile(cx, cz, base, r) {
      const n = 3 + Math.floor(r(14) * 3);
      for (let i = 0; i < n; i++) {
        const a = r(90 + i) * 6.283, d = i === 0 ? 0 : 0.22;
        cy('propMetalDark', cx + Math.cos(a) * d, base + 0.07 + i * 0.13, cz + Math.sin(a) * d, 0.33, 0.12, 0, 0, 16);
      }
      // 实高 n×0.13m、外沿 = 偏移 0.22 + 半径 0.33
      decoCol('tire', cx - 0.55, cx + 0.55, base, base + n * 0.13, cz - 0.55, cz + 0.55);
    },
    coneGroup(cx, cz, base, r) {
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 0.5, oz = (r(100 + i) - 0.5) * 0.3;
        const g = new THREE.ConeGeometry(0.16, 0.55, 10);
        g.translate(cx + ox, base + 0.28, cz + oz);
        geos.propRust.push(g);
        bx('propRust', cx + ox - 0.2, base, cz + oz - 0.2, cx + ox + 0.2, base + 0.04, cz + oz + 0.2);
        bar('propPaper', cx + ox, base + 0.32, cz + oz, 0.29, 0.07, 0.29, 0);
        // 路锥：橡胶底座 0.4×0.4 + 锥体（反光带在锥体内），整体 0.56m 高
        decoCol('cone', cx + ox - 0.2, cx + ox + 0.2, base, base + 0.56, cz + oz - 0.2, cz + oz + 0.2);
      }
    },
    locker(cx, cz, base, r) {
      const ry = r(15) > 0.5 ? 0 : 0.35;
      bar('propMetal', cx, base + 0.95, cz, 0.72, 1.9, 0.52, ry);
      bar('propMetalDark', cx, base + 1.92, cz, 0.76, 0.06, 0.56);
      for (let i = 0; i < 4; i++) bar('propMetalDark', cx, base + 1.55 + i * 0.06, cz + 0.27, 0.4, 0.03, 0.01);
      bar('propMetalDark', cx + 0.28, base + 0.95, cz + 0.27, 0.05, 0.2, 0.05);
      const hx = (0.72 / 2) * Math.abs(Math.cos(ry)) + (0.52 / 2) * Math.abs(Math.sin(ry));
      const hz = (0.72 / 2) * Math.abs(Math.sin(ry)) + (0.52 / 2) * Math.abs(Math.cos(ry));
      decoCol('locker', cx - hx, cx + hx, base, base + 1.95, cz - hz, cz + hz);
    },
    woodBeam(cx, cz, base, r) {
      const n = 3 + Math.floor(r(16) * 3);
      for (let i = 0; i < n; i++) {
        const row = i % 2, y = base + Math.floor(i / 2) * 0.24;
        bar('propWood', cx, y + 0.11, cz + (row ? 0.22 : -0.2), 2.3, 0.21, 0.34, (r(110 + i) - 0.5) * 0.06);
      }
      cy('propMetal', cx - 1.0, base + 0.1, cz, 0.03, 0.5, 0, 1.5708, 6);
      decoCol('beam', cx - 1.16, cx + 1.16, base, base + Math.floor((n - 1) / 2) * 0.24 + 0.22, cz - 0.42, cz + 0.42);
    },
    gasTank(cx, cz, base, r) {
      cy('propRust', cx, base + 0.62, cz, 0.3, 1.15, 0, 0, 14);
      cy('propMetalDark', cx, base + 1.2, cz, 0.31, 0.08, 0, 0, 14);
      cy('propMetal', cx, base + 0.03, cz, 0.34, 0.06, 0, 0, 14);
      cy('propMetalDark', cx + 0.26, base + 0.95, cz, 0.04, 0.5, 0, 1.5708, 8);
      cy('propMetal', cx + 0.5, base + 0.4, cz, 0.05, 1.05, 0, 0, 8);
      for (let k = 0; k < 4; k++) cy('propMetalDark', cx - 0.3, base + 0.2 + k * 0.28, cz + 0.3, 0.015, 0.6, 0, 1.2, 6);
      decoCol('gastank', cx - 0.32, cx + 0.32, base, base + 1.24, cz - 0.32, cz + 0.32);
      // 侧面出气管 + 立管（外伸到 x+0.55）
      decoCol('gastank-pipe', cx + 0.22, cx + 0.56, base + 0.26, base + 1.08, cz - 0.09, cz + 0.09);
      decoCol('gastank-foot', cx - 0.34, cx + 0.34, base, base + 0.06, cz - 0.34, cz + 0.34);
    },
    banner(cx, cz, base, r) {
      const w = 0.72, h = 2.1;
      bx('propFabric', cx - w / 2, base + 0.35, cz - 0.02, cx + w / 2, base + h, cz + 0.02);
      bx('propFabric', cx - w / 2 - 0.04, base + h - 0.06, cz - 0.04, cx + w / 2 + 0.04, base + h, cz + 0.04);
      cy('propMetal', cx, base + h / 2, cz - 0.05, 0.025, h + 0.3, 0, 0, 8);
      bx('propPaper', cx - 0.16, base + 1.2, cz + 0.03, cx + 0.16, base + 1.55, cz + 0.05);
      for (let i = 0; i < 4; i++) bx('propFabric', cx - w / 2 + i * 0.19, base + 0.35, cz - 0.03, cx - w / 2 + i * 0.19 + 0.1, base + 0.9, cz + 0.03);
      // 旗面 + 顶横杆 + 旗杆（含杆底）
      decoCol('banner', cx - w / 2 - 0.04, cx + w / 2 + 0.04, base + 0.35, base + h, cz - 0.07, cz + 0.07);
      decoCol('banner-pole', cx - 0.05, cx + 0.05, base, base + h + 0.05, cz - 0.08, cz + 0.08);
    },
  };
  const DECO_SETS = {
    mediterranean: ['cratePile', 'barrelGroup', 'planter', 'lampPost', 'palletStack', 'woodBeam', 'stall', 'rug', 'pipeCluster'],
    desert: ['cratePile', 'barrelGroup', 'pipeCluster', 'palletStack', 'sandbagWall', 'machine', 'woodBeam', 'tirePile', 'rug'],
    temple: ['planter', 'cratePile', 'barrelGroup', 'lampPost', 'woodBeam', 'sandbagWall', 'rug', 'pipeCluster'],
    urban: ['acUnit', 'pipeCluster', 'cratePile', 'tirePile', 'coneGroup', 'locker', 'cableRun', 'machine'],
    frozen: ['acUnit', 'pipeCluster', 'cratePile', 'palletStack', 'machine', 'tirePile', 'coneGroup', 'gasTank'],
    cave: ['cratePile', 'pipeCluster', 'machine', 'gasTank', 'woodBeam', 'sandbagWall', 'lampPost', 'barrelGroup'],
  };
  // 墙面挂件：贴墙管道、壁灯、招牌、门头雨棚（参考图里立面上永远挂着这些东西）
  const decoSitePts = {};
  const decoSpawnPts = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = grid[z][x];
    const wx = (x + 0.5) * tile - (W * tile) / 2, wz = (z + 0.5) * tile - (H * tile) / 2;
    if (ch === 'A' || ch === 'B' || ch === 'C') (decoSitePts[ch] ||= []).push([wx, wz]);
    if (ch === 's' || ch === 'd') decoSpawnPts.push([wx, wz]);
  }
  const meanPt = (arr) => { let sx = 0, sz = 0; for (const p of arr) { sx += p[0]; sz += p[1]; } return [sx / arr.length, sz / arr.length]; };
  const siteCenters = Object.values(decoSitePts).map(meanPt);
  const spawnCenters = decoSpawnPts.length > 1 ? [meanPt(decoSpawnPts.filter(p => p[1] > 0)), meanPt(decoSpawnPts.filter(p => p[1] <= 0))] : decoSpawnPts;
  const wallDecoUsed = new Uint8Array(N);
  const wallDeco = (x, z, dx, dz, h, baseY) => {
    const faceX = dx !== 0 ? (dx === 1 ? worldX(x + 1) : worldX(x)) : 0;
    const faceZ = dz !== 0 ? (dz === 1 ? worldZ(z + 1) : worldZ(z)) : 0;
    const cx = dx !== 0 ? faceX : (worldX(x) + worldX(x + 1)) / 2;
    const cz = dz !== 0 ? faceZ : (worldZ(z) + worldZ(z + 1)) / 2;
    // 墙面挂件碰撞：法向沿墙面向外 off0..off1，切向 c0..c1，高 y0..y1（均以世界坐标/rel 传）
    const wallCol = (kind, off0, off1, t0, t1, y0, y1) => {
      if (dx !== 0) {
        const x0 = faceX + dx * off0, x1 = faceX + dx * off1;
        decoCol(kind, Math.min(x0, x1), Math.max(x0, x1), baseY + y0, baseY + y1, cz + t0, cz + t1);
      } else {
        const z0 = faceZ + dz * off0, z1 = faceZ + dz * off1;
        decoCol(kind, cx + t0, cx + t1, baseY + y0, baseY + y1, Math.min(z0, z1), Math.max(z0, z1));
      }
    };
    const pick = rnd(x, z, 7);
    if (pick < 0.34) {
      // 竖向管道 + 卡箍 + 水平横管
      for (let i = 0; i < 2; i++) {
        const off = (i - 0.5) * 0.22;
        const px = dx !== 0 ? faceX + dx * 0.09 : cx + off;
        const pz = dz !== 0 ? faceZ + dz * 0.09 : cz + off;
        cy('propMetal', px, baseY + 1.5, pz, 0.055, 3.0, 0, 0, 10);
      }
      for (let k = 0; k < 4; k++) {
        const y = baseY + 0.5 + k * 0.85;
        bar('propMetalDark', dx !== 0 ? faceX + dx * 0.055 : cx, y, dz !== 0 ? faceZ + dz * 0.055 : cz,
          dx !== 0 ? 0.06 : 0.5, 0.05, dx !== 0 ? 0.5 : 0.06, 0);
      }
      cy('propRust', dx !== 0 ? faceX + dx * 0.12 : cx, baseY + 2.95, dz !== 0 ? faceZ + dz * 0.12 : cz, 0.07, 0.18, 0, 0, 8);
      wallCol('wallPipes', 0, 0.20, -0.29, 0.29, 0.0, 3.06);
    } else if (pick < 0.62) {
      // 壁灯：铁支架 + 灯罩 + 暖光
      const ox = dx !== 0 ? faceX + dx * 0.16 : cx, oz = dz !== 0 ? faceZ + dz * 0.16 : cz;
      bar('propMetalDark', dx !== 0 ? faceX + dx * 0.06 : cx, baseY + 2.35, dz !== 0 ? faceZ + dz * 0.06 : cz,
        dx !== 0 ? 0.14 : 0.06, 0.06, dx !== 0 ? 0.06 : 0.14, 0);
      bar('propMetalDark', ox, baseY + 2.28, oz, dx !== 0 ? 0.3 : 0.16, 0.07, dx !== 0 ? 0.16 : 0.3, 0);
      cy('propGlow', ox, baseY + 2.18, oz, 0.1, 0.14, 0, 0, 10);
      cy('propMetalDark', ox, baseY + 2.3, oz, 0.13, 0.04, 0, 0, 10);
      wallCol('wallLamp', 0, 0.32, -0.16, 0.16, 2.10, 2.39);
    } else if (pick < 0.82) {
      // 招牌：支架 + 板 + 字条
      const ox = dx !== 0 ? faceX + dx * 0.12 : cx, oz = dz !== 0 ? faceZ + dz * 0.12 : cz;
      bar('propMetalDark', ox, baseY + 2.55, oz, dx !== 0 ? 0.24 : 0.9, 0.05, dx !== 0 ? 0.9 : 0.24, 0);
      bar('propFabric', ox, baseY + 2.2, oz, dx !== 0 ? 0.06 : 0.86, 0.62, dx !== 0 ? 0.86 : 0.06, 0);
      bar('propPaper', ox, baseY + 2.28, oz, dx !== 0 ? 0.075 : 0.66, 0.34, dx !== 0 ? 0.66 : 0.075, 0);
      wallCol('wallSign', 0, 0.25, -0.45, 0.45, 1.88, 2.60);
    } else {
      // 门头雨棚：斜板 + 两侧支撑
      const ox = dx !== 0 ? faceX + dx * 0.42 : cx, oz = dz !== 0 ? faceZ + dz * 0.42 : cz;
      bar('propFabric', ox, baseY + 2.5, oz, dx !== 0 ? 0.86 : 1.5, 0.06, dx !== 0 ? 1.5 : 0.86, 0);
      bar('propMetalDark', ox, baseY + 2.42, oz, dx !== 0 ? 0.8 : 1.42, 0.05, dx !== 0 ? 1.42 : 0.8, 0);
      for (const sgn of [-1, 1]) bar('propMetalDark', dx !== 0 ? faceX + dx * 0.4 : cx + sgn * 0.68, baseY + 2.36,
        dz !== 0 ? faceZ + dz * 0.4 : cz + sgn * 0.68, 0.04, 0.26, 0.04, 0);
      wallCol('wallAwning', 0, 0.86, -0.76, 0.76, 2.32, 2.57);
    }
  };

  const decoSet = DECO_SETS[style] || DECO_SETS.mediterranean;
  const density = 0.48 + (['urban', 'frozen', 'cave'].includes(style) ? 0.08 : 0);
  const nearGrid = (x, z, rad, fn) => { for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue; if (fn(nx, nz)) return true; } return false; };
  const decoCells = [];
  const kindCount = {};
  let decoCount = 0;
  const decoCap = 300;
  const decoOff = typeof globalThis !== 'undefined' && globalThis.__NO_DECO;
  // S16.35：亚海悬城原版地面非常干净（只有包点箱子/发电机与咖啡吧桌椅），不再铺程序化箱子堆/木桶/托盘/花箱/木梁/摊位/地毯
  const groundDecoOff = decoOff || def.id === 'ascent';
  for (let z = 3; z < H - 3 && !groundDecoOff && decoCount < decoCap; z++) for (let x = 3; x < W - 3 && decoCount < decoCap; x++) {
    if (!isFloor[z][x] || isCrate[z][x] || stairAt[z][x] >= 0 || rampCell[z * W + x] || !Number.isNaN(platformTop[z][x])) continue;
    const ch = grid[z][x];
    if (ch === 'o' || isWall(ch)) continue;
    // 陈设贴墙摆：离墙 1~2 格，8 邻至少 5 格能走（不堵 1 格宽通道，也不挡中路视线）
    const wn = wallNear[z * W + x];
    if (wn < 1) continue;
    let openN = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nz = z + dz, nx = x + dx;
      if (isFloor[nz][nx] && !isCrate[nz][nx] && stairAt[nz][nx] < 0 && !rampCell[nz * W + nx]) openN++;
    }
    if (openN < 7) continue;   // S16：陈设带碰撞，必须 8 邻全空（不占窄通道），否则会把路堵死
    let ring = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) !== 2 && Math.abs(dz) !== 2) continue;
      if (isFloor[z + dz][x + dx] && stairAt[z + dz][x + dx] < 0 && !rampCell[(z + dz) * W + x + dx]) ring++;
    }
    if (ring < 12) continue;
    // 避开出生点/包点周边、坡道楼梯、已有陈设
    const wx = (x + 0.5) * tile - (W * tile) / 2, wz = (z + 0.5) * tile - (H * tile) / 2;
    if (siteCenters.some(p => Math.hypot(p[0] - wx, p[1] - wz) < 3.2)) continue;
    if (spawnCenters.some(p => Math.hypot(p[0] - wx, p[1] - wz) < 4.5)) continue;
    if (nearGrid(x, z, 2, (nx, nz) => stairAt[nz][nx] >= 0 || rampCell[nz * W + nx] || slopeAt[nz * W + nx])) continue;
    let busy = false;
    for (let dz = -1; dz <= 1 && !busy; dz++) for (let dx = -1; dx <= 1; dx++) if (decoBlock[(z + dz) * W + x + dx]) { busy = true; break; }
    if (busy) continue;
    if (rnd(x, z, 0) > density) continue;
    let kind = decoSet[Math.floor(rnd(x, z, 1) * decoSet.length) % decoSet.length];
    const KIND_CAP = { stall: 4, lampPost: 7, machine: 6, gasTank: 5, cableRun: 5, locker: 5, woodBeam: 9, pipeCluster: 5 };
    const capOf = (k) => KIND_CAP[k] ?? Math.max(8, Math.round(decoCap * 0.18));
    for (let attempt = 0; attempt < 3; attempt++) {
      if ((kindCount[kind] || 0) < capOf(kind)) break;
      kind = decoSet[Math.floor(rnd(x, z, 9 + attempt) * decoSet.length) % decoSet.length];
    }
    // 工业件贴墙放，避免在空地上排成一列“电线杆”
    if ((kind === 'pipeCluster' || kind === 'machine' || kind === 'gasTank') && wn > 2) {
      kind = decoSet[Math.floor(rnd(x, z, 5) * decoSet.length) % decoSet.length];
    }
    kindCount[kind] = (kindCount[kind] || 0) + 1;
    const baseY = cellH[z][x];
    if (typeof A[kind] !== 'function') continue;
    A[kind]((x + 0.5) * tile - (W * tile) / 2, (z + 0.5) * tile - (H * tile) / 2, baseY, (salt) => rnd(x, z, 2 + salt));
    // 占位与碰撞：0.7m 高的东西就够挡人了，矮的只做视觉
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) decoBlock[(z + dz) * W + x + dx] = 1;
    // S16：陈设现在带真实碰撞体（decoCol，可跳上站立 / 挡子弹），寻路按碰撞自动绕行
    decoCells.push([x, z]);
    decoCount++;
  }

  // 墙面挂件扫描：每 2 格最多一件，避开道具与坡道
  for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) {
    if (decoOff) break;
    if (!isFloor[z][x] || isCrate[z][x] || stairAt[z][x] >= 0 || rampCell[z * W + x]) continue;
    // 坡道旁不放墙面挂件：雨棚/壁灯横伸 0.5~0.86m，会悬到坡道上方，玩家沿坡上升时头会撞上
    let nearRamp = false;
    for (let dz = -1; dz <= 1 && !nearRamp; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nz = z + dz, nx = x + dx;
      if (nz >= 0 && nx >= 0 && nz < H && nx < W && (rampCell[nz * W + nx] || slopeAt[nz * W + nx])) { nearRamp = true; break; }
    }
    if (nearRamp) continue;
    if (wallNear[z * W + x] !== 1) continue;
    if ('ABCsd'.includes(grid[z][x])) continue;
    let wdx = 0, wdz = 0, walls = 0;
    for (const [dx, dz] of DIRS4) if (solidM[(z + dz) * W + x + dx]) { wdx = dx; wdz = dz; walls++; }
    if (walls !== 1) continue;
    if (wallDecoUsed[z * W + x] || (z > 0 && wallDecoUsed[(z - 1) * W + x]) || (x > 0 && wallDecoUsed[z * W + x - 1])) continue;
    if (rnd(x, z, 8) > 0.55) continue;
    // 咖啡吧整面北墙是地标重做的壁画立面，不挂程序化管道/壁灯/招牌/雨棚
    if (def.id === 'ascent' && wdz === 1 && Math.abs(worldZ(z + 1) - 26.0) < 0.35 && worldX(x) >= -12.01 && worldX(x) < 1.99) continue;
    wallDeco(x, z, wdx, wdz, tile, cellH[z][x]);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nz = z + dz, nx = x + dx;
      if (nz >= 0 && nx >= 0 && nz < H && nx < W) wallDecoUsed[nz * W + nx] = 1;
    }
  }

  // ── 栏杆 / 矮护墙 ──
  for (const [x1, y1, x2, y2, h, mode = 'ground'] of def.railings || []) {
    const xa = Math.max(0, x1), xb = Math.min(W - 1, x2), za = Math.max(0, y1), zb = Math.min(H - 1, y2);
    let base;
    if (mode === 'platform') {
      base = NaN;
      for (let z = za; z <= zb && isNaN(base); z++) for (let x = xa; x <= xb; x++) if (!isNaN(platformTop[z][x])) { base = platformTop[z][x]; break; }
      if (isNaN(base)) base = 0;
    } else base = cellH[za][xa];
    // 沿长边方向的细护墙（厚 0.24m），居中于所给格带
    const T = 0.24, cx0 = (worldX(xa) + worldX(xb + 1)) / 2, cz0 = (worldZ(za) + worldZ(zb + 1)) / 2;
    let bx0, bx1, bz0, bz1;
    if ((xb - xa) >= (zb - za)) { bx0 = worldX(xa); bx1 = worldX(xb + 1); bz0 = cz0 - T / 2; bz1 = cz0 + T / 2; }
    else { bz0 = worldZ(za); bz1 = worldZ(zb + 1); bx0 = cx0 - T / 2; bx1 = cx0 + T / 2; }
    geos.rail.push(boxGeo(bx0, base, bz0, bx1, base + h, bz1));
    colliders.push({ minX: bx0, maxX: bx1, minY: base, maxY: base + h, minZ: bz0, maxZ: bz1, tag: 'railing' });
  }

  // ── 二层/高台：支撑柱 + 外沿栏杆（官方地图的高台都是可见钢构 + 栏杆，不是悬空板）──
  const addPlatformRail = (xa, za, xb, zb, h) => {
    const y = h, H1 = 1.02, t = 0.045;
    const seg = (ax, az, bx, bz) => {
      const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.1));
      const rail = (yy, th) => alongX
        ? boxGeo(Math.min(ax, bx), yy, az - th / 2, Math.max(ax, bx), yy + t, az + th / 2)
        : boxGeo(ax - th / 2, yy, Math.min(az, bz), ax + th / 2, yy + t, Math.max(az, bz));
      geos.steel.push(rail(y + H1 - t, 0.10));
      geos.steel.push(rail(y + H1 * 0.55, 0.055));
      for (let i = 0; i <= n; i++) {
        const px = ax + (bx - ax) * i / n, pz = az + (bz - az) * i / n;
        geos.steel.push(boxGeo(px - 0.032, y, pz - 0.032, px + 0.032, y + H1, pz + 0.032));
      }
      // S16.17：平台栏杆不再是纯视觉——沿整段登记 0.10m 厚碰撞体，贴合上下横杆与立柱
      colliders.push(alongX
        ? { minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minY: y, maxY: y + H1, minZ: az - 0.05, maxZ: az + 0.05, tag: 'facade', kind: 'platformRail' }
        : { minX: ax - 0.05, maxX: ax + 0.05, minY: y, maxY: y + H1, minZ: Math.min(az, bz), maxZ: Math.max(az, bz), tag: 'facade', kind: 'platformRail' });
    };
    // 逐边扫描：仅在实际有落差（或临空）的边界装栏杆；与平台同高的入口、贴墙边和
    // 已在 def.railings 里单独定义过的临包点护墙侧不再重复加栏（既保留入口/跳下缺口，也不叠模）。
    const explicit = def.railings || [];
    const hasExplicit = (side) => explicit.some(r => {
      if (r[5] !== 'platform') return false;
      if (side === 'S') return r[1] === zb && r[3] === zb;
      if (side === 'N') return r[1] === za && r[3] === za;
      if (side === 'W') return r[0] === xa && r[2] === xa;
      return r[0] === xb && r[2] === xb;
    });
    const edge = (side) => {
      if (hasExplicit(side)) return;
      const horiz = side === 'N' || side === 'S';
      const i0 = horiz ? xa : za, i1 = horiz ? xb : zb;
      const railAt = (i) => {
        const ox = side === 'W' ? xa - 1 : side === 'E' ? xb + 1 : i;
        const oz = side === 'N' ? za - 1 : side === 'S' ? zb + 1 : i;
        if (ox < 0 || oz < 0 || ox >= W || oz >= H) return false;
        if (!isFloor[oz][ox]) return false;
        const ho = !Number.isNaN(platformTop[oz][ox]) ? platformTop[oz][ox] : cellH[oz][ox];
        return Math.abs(ho - h) > 0.45;
      };
      let s = -1;
      for (let i = i0; i <= i1 + 1; i++) {
        const ok = i <= i1 && railAt(i);
        if (ok && s < 0) s = i;
        else if (!ok && s >= 0) {
          if (horiz) {
            const az = (side === 'N' ? worldZ(za) : worldZ(zb + 1)) + (side === 'N' ? 0.06 : -0.06);
            seg(worldX(s) + 0.06, az, worldX(i) - 0.06, az);
          } else {
            const ax = (side === 'W' ? worldX(xa) : worldX(xb + 1)) + (side === 'W' ? 0.06 : -0.06);
            seg(ax, worldZ(s) + 0.06, ax, worldZ(i) - 0.06);
          }
          s = -1;
        }
      }
    };
    edge('N'); edge('S'); edge('W'); edge('E');
  };
  for (const p of platforms) {
    addPlatformRail(p.x1, p.y1, p.x2, p.y2, p.h);
    for (let z = p.y1 + 1; z <= p.y2; z += 3) for (let x = p.x1 + 1; x <= p.x2; x += 3) {
      const gy = cellH[z][x];
      if (!(p.h - gy > 0.7)) continue;
      const px = (x + 0.5) * tile - (W * tile) / 2, pz = (z + 0.5) * tile - (H * tile) / 2;
      const r = Math.max(0.1, tile * 0.1);
      geos.trim.push(cylGeo(px, (gy + p.h - SLAB) / 2, pz, r, p.h - SLAB - gy, null, 0, 0, 8));
      geos.trim.push(boxGeo(px - r * 2.0, gy, pz - r * 2.0, px + r * 2.0, gy + 0.1, pz + r * 2.0));
      geos.trim.push(boxGeo(px - r * 1.6, p.h - SLAB - 0.14, pz - r * 1.6, px + r * 1.6, p.h - SLAB, pz + r * 1.6));
      // 平台支撑柱 + 柱础 + 柱帽（S16.17 不再纯视觉）
      colBox(px - r, gy, pz - r, px + r, p.h - SLAB, pz + r, 'platformColumn', 'facade');
      colBox(px - r * 2.0, gy, pz - r * 2.0, px + r * 2.0, gy + 0.1, pz + r * 2.0, 'platformColumnBase', 'facade');
      colBox(px - r * 1.6, p.h - SLAB - 0.14, pz - r * 1.6, px + r * 1.6, p.h - SLAB, pz + r * 1.6, 'platformColumnCap', 'facade');
    }
  }

  // ── 地形落差的护边石：高台边缘 0.26m 收边，避免台基看起来像被刀切开的方块 ──
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isFloor[z][x] || isCrate[z][x]) continue;
    const h = cellH[z][x];
    for (let k = 0; k < 4; k++) {
      const dx = DIRS4[k][0], dz = DIRS4[k][1];
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H || !isFloor[nz][nx]) continue;
      if (slopeAt[z * W + x] || slopeAt[nz * W + nx]) continue;
      if (h - cellH[nz][nx] < 1.0) continue;
      const T = 0.16;
      let bx0, bx1, bz0, bz1;
      if (dx === 1) { bx0 = worldX(x + 1) - T; bx1 = worldX(x + 1); bz0 = worldZ(z); bz1 = worldZ(z + 1); }
      else if (dx === -1) { bx0 = worldX(x); bx1 = worldX(x) + T; bz0 = worldZ(z); bz1 = worldZ(z + 1); }
      else if (dz === 1) { bz0 = worldZ(z + 1) - T; bz1 = worldZ(z + 1); bx0 = worldX(x); bx1 = worldX(x + 1); }
      else { bz0 = worldZ(z); bz1 = worldZ(z) + T; bx0 = worldX(x); bx1 = worldX(x + 1); }
      geos.coping.push(boxGeo(bx0, h, bz0, bx1, h + 0.26, bz1));
    }
  }

  // ── 墙体：按体量分类生成（薄隔断 / 独立墙体 / 多层建筑 / 边界楼群） ──
  const wallInfo = Array.from({ length: H }, () => new Array(W).fill(null));
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = grid[z][x];
    if (!isWall(ch)) continue;
    let mn = Infinity, mx = -Infinity;
    const faces = [];
    for (let k = 0; k < 4; k++) {
      const dx = DIRS4[k][0], dz = DIRS4[k][1];
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      if (!isFloor[nz][nx]) continue;
      faces.push([dx, dz]);
      mn = Math.min(mn, cellH[nz][nx]); mx = Math.max(mx, cellH[nz][nx]);
      if (!isNaN(platformTop[nz][nx])) mx = Math.max(mx, platformTop[nz][nx]);
    }
    if (mn === Infinity) continue;
    const th = solidM[z * W + x] ? thickAt[z * W + x] : 1;
    // 矮护墙 'W' 保持 2.2m；其余按局部厚度给高：薄隔断 3.0 / 2~3 格 4.8 / 4~5 格 6.8 / 楼体 9.2
    const cls = { thick: th <= 1 ? Math.min(0.46, tile * 0.46) : 0,
      kind: th <= 1 ? 'thin' : (th <= 3 ? 'block' : (th <= 5 ? 'mid' : 'building')) };
    // 亚海悬城：意式山城多为 1~2 层灰泥小屋，压低楼体让赤陶屋顶与天空露出（不再像办公楼）
    const ascLow = def.id === 'ascent';
    let add = ch === 'W' ? HALF_WALL_H : (ascLow ? (th <= 1 ? 3.0 : th <= 3 ? 5.0 : th <= 5 ? 6.2 : 7.2) : (th <= 1 ? 3.0 : th <= 3 ? 6.2 : th <= 5 ? 8.2 : 10.4));
    let top = mx + add;
    if (top < mx + 2.6) top = mx + 2.6;
    // 只有整块都是 1 格厚的实心体才算薄隔断，且仅沿单一法线方向收窄
    let thin = null;
    if (ch !== 'W' && cls.kind === 'thin' && cls.thick) {
      const hasX = faces.some(f => f[0] !== 0), hasZ = faces.some(f => f[1] !== 0);
      if (hasX !== hasZ) thin = { axis: hasX ? 'x' : 'z', t: Math.min(cls.thick, tile * 0.9) };
    }
    wallInfo[z][x] = {
      top: Math.round(top * 10) / 10, bottom: Math.round((mn - 0.8) * 10) / 10,
      cls: ch === 'W' ? 'parapet' : cls.kind, thin, base: mn, faces,
    };
  }
  // S16.31：相邻建筑体块按粗粒度哈希分 3 档墙色（暖亮/本白/略深），打破整张图同一面墙的单调
  const wallToneAt = (x, z, wi) => {
    const h = (Math.floor(x / 3) * 73856093 ^ Math.floor(z / 3) * 19349663 ^ Math.round(wi.top * 10) * 83492791) >>> 0;
    return h % 3;
  };
  // 厚墙按行合并；薄隔断单独逐格生成，并把碰撞同步收窄到视觉厚度
  for (let z = 0; z < H; z++) {
    let s = -1, prev = null;
    const flush = (endX) => {
      if (s < 0) return;
      const bx0 = worldX(s), bx1 = worldX(endX), bz0 = worldZ(z), bz1 = worldZ(z + 1);
      geos.wallV[prev.tone].push(boxGeo(bx0, prev.bottom, bz0, bx1, prev.top, bz1));
      colliders.push({ minX: bx0, maxX: bx1, minY: prev.bottom, maxY: prev.top, minZ: bz0, maxZ: bz1, tag: 'wall' });
      s = -1; prev = null;
    };
    for (let x = 0; x <= W; x++) {
      const wi = x < W ? wallInfo[z][x] : null;
      if (!wi || wi.thin) { flush(x); continue; }
      const tone = wallToneAt(x, z, wi);
      if (s >= 0 && wi.top === prev.top && wi.bottom === prev.bottom && tone === prev.tone) continue;
      flush(x);
      s = x; prev = { top: wi.top, bottom: wi.bottom, tone };
    }
  }
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const wi = wallInfo[z][x];
    if (!wi || !wi.thin) continue;
    const t = wi.thin.t, ax = wi.thin.axis === 'x';
    const cx = (worldX(x) + worldX(x + 1)) / 2, cz = (worldZ(z) + worldZ(z + 1)) / 2;
    const x0 = ax ? cx - t / 2 : worldX(x), x1 = ax ? cx + t / 2 : worldX(x + 1);
    const z0 = ax ? worldZ(z) : cz - t / 2, z1 = ax ? worldZ(z + 1) : cz + t / 2;
    geos.thinWallV[wallToneAt(x, z, wi)].push(boxGeo(x0, wi.bottom, z0, x1, wi.top, z1));
    colliders.push({ minX: x0, maxX: x1, minY: wi.bottom, maxY: wi.top, minZ: z0, maxZ: z1, tag: 'wall' });
    // 压顶：顶部 13cm 石质压顶，两侧各挑 5cm，薄墙有厚度不会像纸片
    const e = 0.05;
    geos.coping.push(boxGeo(ax ? x0 - e : x0, wi.top - 0.13, ax ? z0 : z0 - e,
      ax ? x1 + e : x1, wi.top + 0.02, ax ? z1 : z1 + e));
  }

  // 立面构件：沿墙面法线偏移生成盒子（o 为正 = 朝室外凸出）
  const faceBox = (x, z, dx, dz, a0, a1, y0, y1, o0, o1) => {
    const inX = dx !== 0;
    const face = inX ? (dx === 1 ? worldX(x + 1) : worldX(x)) : (dz === 1 ? worldZ(z + 1) : worldZ(z));
    const cA = inX ? (worldZ(z) + worldZ(z + 1)) / 2 : (worldX(x) + worldX(x + 1)) / 2;
    return inX ? boxGeo(face + dx * o0, y0, cA + a0, face + dx * o1, y1, cA + a1)
      : boxGeo(cA + a0, y0, face + dz * o0, cA + a1, y1, face + dz * o1);
  };
  // S16.17：给立面凸出构件登记贴合碰撞盒（同一套坐标公式，避免纯视觉）
  const pushFaceCol = (x, z, dx, dz, a0, a1, y0, y1, o0, o1, kind, tag = 'facade') => {
    const inX = dx !== 0;
    const face = inX ? (dx === 1 ? worldX(x + 1) : worldX(x)) : (dz === 1 ? worldZ(z + 1) : worldZ(z));
    const cA = inX ? (worldZ(z) + worldZ(z + 1)) / 2 : (worldX(x) + worldX(x + 1)) / 2;
    let minX, maxX, minZ, maxZ;
    if (inX) {
      const f0 = face + dx * o0, f1 = face + dx * o1;
      minX = Math.min(f0, f1); maxX = Math.max(f0, f1);
      minZ = Math.min(cA + a0, cA + a1); maxZ = Math.max(cA + a0, cA + a1);
    } else {
      const f0 = face + dz * o0, f1 = face + dz * o1;
      minZ = Math.min(f0, f1); maxZ = Math.max(f0, f1);
      minX = Math.min(cA + a0, cA + a1); maxX = Math.max(cA + a0, cA + a1);
    }
    if (![minX, maxX, y0, y1, minZ, maxZ].every(Number.isFinite)) return;
    if (maxX - minX < 0.004 || maxZ - minZ < 0.004 || y1 - y0 < 0.004) return;
    colliders.push({ minX, maxX, minY: y0, maxY: y1, minZ, maxZ, tag, kind });
  };
  const pushBoxCol = (x0, y0, z0, x1, y1, z1, kind, tag = 'facade') => {
    const b = { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minY: Math.min(y0, y1), maxY: Math.max(y0, y1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), tag, kind };
    if (![b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ].every(Number.isFinite)) return;
    if (b.maxX - b.minX < 0.004 || b.maxZ - b.minZ < 0.004 || b.maxY - b.minY < 0.004) return;
    colliders.push(b);
  };
  // 窗 / 门：凹进 0.11m 的暗色洞口 + 外凸石框 + 窗台（仅视觉，不参与碰撞）
  const addOpening = (x, z, dx, dz, y0, y1, w, opt = {}) => {
    const hw = w / 2, fr = 0.062;
    // 墙体是实心块，开洞靠“贴在墙面上的窗套 + 深色窗芯”表现：窗芯离墙 4mm、窗套再凸 30mm，
    // 阳光/环境反射打上去时窗套会投出细阴影，读作凹进的窗洞。
    geos.winFrame.push(faceBox(x, z, dx, dz, -hw, -hw + fr, y0, y1, 0.0, 0.075));
    geos.winFrame.push(faceBox(x, z, dx, dz, hw - fr, hw, y0, y1, 0.0, 0.075));
    geos.winFrame.push(faceBox(x, z, dx, dz, -hw, hw, y1 - fr, y1, 0.0, 0.075));
    geos.winFrame.push(faceBox(x, z, dx, dz, -hw, hw, y0, y0 + fr, 0.0, 0.075));
    // S16.31：按风格/时段点亮一部分窗（暖黄或冷白室内灯），打破整面黑玻璃；都市夜景点亮率最高
    const litPct = def.id === 'split' ? 55 : (def.id === 'sunset' ? 34 : (def.id === 'abyss' ? 26 : (style === 'urban' ? 30 : (style === 'frozen' ? 22 : (style === 'temple' ? 18 : (style === 'cave' ? 24 : 13))))));
    const _lh = ((Math.imul(x + 17, 73856093) ^ Math.imul(z + 31, 19349663) ^ Math.imul(dx + 2, 83492791) ^ Math.imul(dz + 3, 2971215073) ^ Math.imul(Math.round(y0 * 10) + 9, 49979687)) >>> 0) % 100;
    const _glassBucket = _lh < litPct ? geos.winGlassLit : geos.winGlass;
    _glassBucket.push(faceBox(x, z, dx, dz, -hw + fr, hw - fr, y0 + fr, y1 - fr, 0.004, 0.03));
    // 窗台石（下沿外挑）
    geos.winFrame.push(faceBox(x, z, dx, dz, -hw - 0.06, hw + 0.06, y0 - 0.08, y0 - 0.012, 0.0, 0.12));
    // 十字窗棂：把“死黑板”切成四格，远处读得出是窗
    geos.winFrame.push(faceBox(x, z, dx, dz, -0.026, 0.026, y0 + fr, y1 - fr, 0.018, 0.05));
    const midY = (y0 + y1) / 2;
    geos.winFrame.push(faceBox(x, z, dx, dz, -hw + fr, hw - fr, midY - 0.024, midY + 0.024, 0.018, 0.05));
    // 窗楣（过梁）挑出，窗上沿有一道阴影线
    geos.coping.push(faceBox(x, z, dx, dz, -hw - 0.07, hw + 0.07, y1, y1 + 0.10, 0.0, 0.13));
    // 窗/门套碰撞：外框整体 0.075 + 窗楣 0.13 + 百叶 0.062（窗台 0.12 伸进 1m 窄走廊会堵死寻路采样，不登记）
    // 正对/紧邻坡道的墙面：胶囊沿坡上升时头/侧面会贴近这些凸起，跳过薄凸碰撞，避免坡顶前几厘米卡住
    let rampFace = false;
    {
      const fx = x + dx, fz = z + dz;
      for (let oz = -1; oz <= 1 && !rampFace; oz++) for (let ox = -1; ox <= 1; ox++) {
        const qx = fx + ox, qz = fz + oz;
        if (qx >= 0 && qz >= 0 && qx < W && qz < H && (rampCell[qz * W + qx] || slopeAt[qz * W + qx])) { rampFace = true; break; }
      }
    }
    if (!rampFace) {
      pushFaceCol(x, z, dx, dz, -hw, hw, y0, y1, 0.0, 0.075, 'openingFrame');
      pushFaceCol(x, z, dx, dz, -hw - 0.07, hw + 0.07, y1, y1 + 0.10, 0.0, 0.13, 'windowLintel');
    }
    // 木百叶窗扇：两片贴在窗两侧，地中海/热带街区常见
    if (opt.shutter) {
      for (const sgn of [-1, 1]) {
        const a0 = sgn < 0 ? -hw - 0.30 : hw + 0.02, a1 = sgn < 0 ? -hw - 0.02 : hw + 0.30;
        geos.propWood.push(faceBox(x, z, dx, dz, a0, a1, y0 + 0.02, y1 - 0.02, 0.005, 0.055));
        if (!rampFace) pushFaceCol(x, z, dx, dz, a0, a1, y0 + 0.02, y1 - 0.02, 0.005, 0.062, 'shutter');
        const n = Math.max(3, Math.round((y1 - y0) / 0.16));
        for (let i = 1; i < n; i++) {
          const yy = y0 + 0.02 + (y1 - y0 - 0.04) * i / n;
          geos.propWoodDark.push(faceBox(x, z, dx, dz, a0 + 0.01, a1 - 0.01, yy - 0.012, yy + 0.012, 0.05, 0.062));
        }
      }
    }
  };

  // 踢脚 / 顶角 / 层间线 / 窗洞 / 门洞 / 二层阳台 / 女儿墙
  const isAscMap = def.id === 'ascent';
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const wi = wallInfo[z][x];
    if (!wi) continue;
    const isThin = !!wi.thin, isBig = wi.cls !== 'parapet';
    for (const [dx, dz] of wi.faces) {
      const nx = x + dx, nz = z + dz;
      const fy = cellH[nz][nx];
      // 坡顶/坡侧贴墙试走：墙面薄凸起（含相邻斜角窗套/百叶）会让胶囊在坡道前几厘米被挡，3×3 邻域有坡道就跳过装饰碰撞
      let onRampFace = false;
      for (let oz = -1; oz <= 1 && !onRampFace; oz++) for (let ox = -1; ox <= 1; ox++) {
        const qx = nx + ox, qz = nz + oz;
        if (qx >= 0 && qz >= 0 && qx < W && qz < H && (rampCell[qz * W + qx] || slopeAt[qz * W + qx])) { onRampFace = true; break; }
      }
      // S16.51：亚海悬城攻方出生点 BAR VOLANTE 咖啡吧整面北墙由地标层「整体重塑」（拉文德蓝紫灰泥+整墙壁画+橱窗+雨棚），
      // 这里不再生成程序化窗洞/百叶/落水管/门头/阳台/线脚，否则绿色百叶与粉色花箱会从壁画画面上穿模露出来。
      if (isAscMap && dz === 1 && Math.abs(worldZ(z + 1) - 26.0) < 0.35 && worldX(x) >= -12.01 && worldX(x) < 1.99) continue;
      const along = dx !== 0 ? z : x;
      const T = 0.09;
      let bx0, bx1, bz0, bz1;
      if (dx === 1) { bx0 = worldX(x + 1) - T / 2; bx1 = worldX(x + 1) + T / 2; bz0 = worldZ(z); bz1 = worldZ(z + 1); }
      else if (dx === -1) { bx0 = worldX(x) - T / 2; bx1 = worldX(x) + T / 2; bz0 = worldZ(z); bz1 = worldZ(z + 1); }
      else if (dz === 1) { bz0 = worldZ(z + 1) - T / 2; bz1 = worldZ(z + 1) + T / 2; bx0 = worldX(x); bx1 = worldX(x + 1); }
      else { bz0 = worldZ(z) - T / 2; bz1 = worldZ(z) + T / 2; bx0 = worldX(x); bx1 = worldX(x + 1); }
      // 踢脚 + 顶部压顶/檐口
      geos.trim.push(boxGeo(bx0, fy - 0.02, bz0, bx1, fy + 0.17, bz1));
      if (!onRampFace) colBox(bx0, fy - 0.02, bz0, bx1, fy + 0.17, bz1, 'wallBaseTrim', 'facade');
      if (isThin) {
        geos.crown.push(boxGeo(bx0 - (dx ? 0.05 : 0), wi.top - 0.30, bz0 - (dz ? 0.05 : 0),
          bx1 + (dx ? 0.05 : 0), wi.top - 0.10, bz1 + (dz ? 0.05 : 0)));
        if (!onRampFace) colBox(bx0 - (dx ? 0.05 : 0), wi.top - 0.30, bz0 - (dz ? 0.05 : 0),
          bx1 + (dx ? 0.05 : 0), wi.top - 0.10, bz1 + (dz ? 0.05 : 0), 'thinCrown', 'facade');
      } else {
        // 厚墙檐口：挑出 0.16m 的浅石檐口 + 檐下阴影线，屋顶轮廓立刻清楚
        geos.band.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.26, wi.top - 0.04, -0.01, 0.16));
        geos.band.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.42, wi.top - 0.30, -0.01, 0.07));
        if (!onRampFace) {
          pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.26, wi.top - 0.04, -0.01, 0.16, 'cornice');
          pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, wi.top - 0.42, wi.top - 0.30, -0.01, 0.07, 'corniceUnder');
        }
      }
      if (isThin) continue; // 薄隔断只保留踢脚/压顶，避免像楼
      // 多层层间线：每 3.15m 一道，立面从“一堵高墙”变成“几层楼”
      if (!isAscMap && wi.top - fy > 4.2) {
        for (let k = 1; k < 8; k++) {
          const by = fy + 3.15 * k;
          if (by > wi.top - 0.75) break;
          geos.band.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, by - 0.075, by + 0.075, -0.01, 0.055));
          geos.band.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, by + 0.14, by + 0.2, -0.01, 0.09));
          if (!onRampFace) {
            pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, by - 0.075, by + 0.075, -0.01, 0.055, 'floorBelt');
            pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, by + 0.14, by + 0.2, -0.01, 0.09, 'floorBeltTop');
          }
        }
      }
      // 勒脚基座：0.52m 石质基座，把墙面“落”到地上
      geos.coping.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, fy - 0.06, fy + 0.52, -0.01, 0.07));
      if (!onRampFace) pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, fy - 0.06, fy + 0.52, -0.01, 0.07, 'plinth');
      // 壁柱 / 扶壁：每 6 格一道凸出 0.12m 的竖向构件，配合顶帽形成柱式节奏
      if (!isAscMap && along % 6 === 1) {
        geos.pilaster.push(faceBox(x, z, dx, dz, -tile * 0.17, tile * 0.17, fy - 0.02, wi.top - 0.24, 0.0, 0.13));
        geos.coping.push(faceBox(x, z, dx, dz, -tile * 0.19, tile * 0.19, wi.top - 0.30, wi.top - 0.08, 0.0, 0.17));
        geos.trim.push(faceBox(x, z, dx, dz, -tile * 0.19, tile * 0.19, fy + 0.52, fy + 0.66, 0.0, 0.15));
        // 高空柱帽才登记（柱身/柱础凸出 0.13~0.15m，贴墙处会小于寻路 0.08m 余量）
        if (!onRampFace) pushFaceCol(x, z, dx, dz, -tile * 0.19, tile * 0.19, wi.top - 0.30, wi.top - 0.08, 0.0, 0.17, 'pilasterCap');
      }
      // 落水管：每 8 格一根，沿墙面落到地面
      if (along % 8 === 3) {
        geos.trim.push(faceBox(x, z, dx, dz, -0.075, 0.075, fy, wi.top - 0.34, 0.02, 0.11));
        for (let k = 1; k < 6; k++) {
          const cy = fy + 2.4 * k;
          if (cy > wi.top - 0.6) break;
          geos.trim.push(faceBox(x, z, dx, dz, -0.105, 0.105, cy - 0.035, cy + 0.035, 0.0, 0.15));
          // 管卡（高空）；立管本体 0.11m 凸出贴墙不单独登记，避免窄走廊寻路采样被堵
          if (!onRampFace) pushFaceCol(x, z, dx, dz, -0.105, 0.105, cy - 0.035, cy + 0.035, 0.0, 0.15, 'pipeClamp');
        }
      }
      if (!isBig) continue;
      // 一层门洞：每 9 格一樘，带门槛与门楣
      const doorMod = isAscMap ? 12 : 9, doorAt = isAscMap ? 4 : 3;
      if (along % doorMod === doorAt && wi.top - fy > 3.6) {
        addOpening(x, z, dx, dz, fy, fy + 2.35, Math.min(1.32, tile * 1.3));
        // 门头雨棚 + 门套
        geos.coping.push(faceBox(x, z, dx, dz, -1.0, 1.0, fy + 2.42, fy + 2.56, -0.01, 0.42));
        geos.trim.push(faceBox(x, z, dx, dz, -0.78, 0.78, fy + 2.36, fy + 2.46, -0.01, 0.1));
        if (!onRampFace) {
          pushFaceCol(x, z, dx, dz, -1.0, 1.0, fy + 2.42, fy + 2.56, -0.01, 0.42, 'doorCanopy');
          pushFaceCol(x, z, dx, dz, -0.78, 0.78, fy + 2.36, fy + 2.46, -0.01, 0.1, 'doorLintel');
        }
      }
      // 一层窗：1.55m 高窗台，和门洞错开（每 2 格一扇）
      const w1Mod = isAscMap ? 3 : 2, w1At = isAscMap ? 1 : 1;
      if (wi.top - fy > 4.0 && along % w1Mod === w1At && along % doorMod !== doorAt) {
        addOpening(x, z, dx, dz, fy + 1.55, fy + 2.7, 1.05, { shutter: isAscMap ? (along * 5 + 2) % 4 !== 0 : along % 6 === 1 });
      }
      // 窗下墙裙：每个开窗格下方一道 0.22m 深色凹带，立面有横向分层
      if (along % w1Mod === w1At && wi.top - fy > 4.0) {
        geos.band.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, fy + 1.30, fy + 1.52, -0.02, 0.02));
      }
      // 二层及以上窗洞：每 2 格一扇，交错排布
      for (let k = 1; k < 8; k++) {
        const sill = fy + 3.15 * k + 0.95;
        if (sill + 1.45 > wi.top - 0.55) break;
        if (isAscMap ? ((along + k * 2) % 3 !== 0) : ((along + k) % 2 !== 0)) continue;
        addOpening(x, z, dx, dz, sill, sill + 1.45, 1.12, { shutter: isAscMap ? ((along * 3 + k * 7) % 3 !== 0) : ((along * 3 + k * 7) % 5 === 0) });
      }
      // 二层阳台：挑出 0.60m 混凝土板 + 0.88m 实体栏板 + 两侧翼墙（官方地图的“二楼”那种出挑阳台）
      if (wi.top - fy > 6.6 && along % 9 === 5) {
        const by = fy + 3.15, wid = 1.9, dep = 0.6;
        geos.coping.push(faceBox(x, z, dx, dz, -wid / 2, wid / 2, by - 0.16, by, 0.0, dep));
        geos.coping.push(faceBox(x, z, dx, dz, -wid / 2, wid / 2, by, by + 0.88, dep - 0.14, dep));
        for (const sgn of [-1, 1]) {
          const a = sgn * (wid / 2 - 0.06);
          geos.coping.push(faceBox(x, z, dx, dz, a - 0.06, a + 0.06, by, by + 0.88, 0.0, dep));
        }
        // 阳台碰撞：板 + 正面栏板 + 两侧翼墙（S16.17 不再纯视觉）
        if (!onRampFace) {
          pushFaceCol(x, z, dx, dz, -wid / 2, wid / 2, by - 0.16, by, 0.0, dep, 'balconySlab');
          pushFaceCol(x, z, dx, dz, -wid / 2, wid / 2, by, by + 0.88, dep - 0.14, dep, 'balconyRail');
          for (const sgn of [-1, 1]) {
            const a = sgn * (wid / 2 - 0.06);
            pushFaceCol(x, z, dx, dz, a - 0.06, a + 0.06, by, by + 0.88, 0.0, dep, 'balconySide');
          }
        }
        // 牛腿托架
        for (const sgn of [-1, 1]) {
          const a = sgn * (wid / 2 - 0.35);
          geos.trim.push(faceBox(x, z, dx, dz, a - 0.07, a + 0.07, by - 0.42, by - 0.16, 0.0, dep * 0.7));
          if (!onRampFace) pushFaceCol(x, z, dx, dz, a - 0.07, a + 0.07, by - 0.42, by - 0.16, 0.0, dep * 0.7, 'balconyBracket');
        }
      }
    }
  }
  // 女儿墙：建筑顶部一圈 0.42m 实体护墙（屋面轮廓，不是平面截断）
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const wi = wallInfo[z][x];
    if (!wi || wi.thin || wi.cls === 'parapet') continue;
    for (const [dx, dz] of wi.faces) {
      const T = 0.2;
      geos.coping.push(faceBox(x, z, dx, dz, -tile / 2, tile / 2, wi.top, wi.top + 0.42, -0.02, T));
      pushFaceCol(x, z, dx, dz, -tile / 2, tile / 2, wi.top, wi.top + 0.42, -0.02, T, 'parapet');
    }
    // 屋顶设备：空调机组/通风管的体块剪影
    const hsh = (x * 73856093 ^ z * 19349663) >>> 0;
    if (wi.cls === 'building' && wi.faces.length >= 2 && hsh % 11 === 0) {
      const w = Math.min(tile * 0.8, 1.1), d = Math.min(tile * 0.8, 1.1);
      const cx = (worldX(x) + worldX(x + 1)) / 2, cz = (worldZ(z) + worldZ(z + 1)) / 2;
      const top = wi.top + 0.55 + (hsh % 3) * 0.12;
      geos.roofProp.push(boxGeo(cx - w / 2, wi.top, cz - d / 2, cx + w / 2, top, cz + d / 2));
      pushBoxCol(cx - w / 2, wi.top, cz - d / 2, cx + w / 2, top, cz + d / 2, 'roofAC');
    }
  }

  // ── 街巷空间：跨巷棚 / 遮阳布 / 外挂连廊 / 防火梯 / 屋顶棚架 ──
  // 参考图里的建筑不是"一堵墙"：二楼有外廊、头顶有棚子和电缆、墙边挂着铁梯，
  // 巷子上方还有横跨的钢棚。这些构件把只有一层高度的巷子切成有层次的立体空间。
  const solidsAt = (x, z) => x >= 0 && z >= 0 && x < W && z < H && solidM[z * W + x];
  const runTo = (x, z, dx, dz, maxD) => {
    for (let i = 1; i <= maxD; i++) {
      const nx = x + dx * i, nz = z + dz * i;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) return null;
      if (solidsAt(nx, nz)) return i;
    }
    return null;
  };
  const hcell = (x, z) => (Math.imul(x + 17, 73856093) ^ Math.imul(z + 31, 19349663)) >>> 0;
  let canopyN = 0, galleryN = 0, ladderN = 0, roofN = 0;

  for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) {
    if (!isFloor[z][x] || isCrate[z][x] || stairAt[z][x] >= 0 || rampCell[z * W + x]) continue;
    const base = cellH[z][x], hsh = hcell(x, z);
    const lx = runTo(x, z, -1, 0, 4), rx = runTo(x, z, 1, 0, 4);
    const lz = runTo(x, z, 0, -1, 4), rz = runTo(x, z, 0, 1, 4);
    const alleyZ = lx && rx && (lx + rx) <= 4;   // 沿 X 延伸的巷子（两侧墙在 Z 方向）
    const alleyX = lz && rz && (lz + rz) <= 4;
    const openX = !lx || !rx ? 99 : lx + rx;
    const openZ = !lz || !rz ? 99 : lz + rz;
    const x0 = worldX(x), x1 = worldX(x + 1), z0 = worldZ(z), z1 = worldZ(z + 1);
    // S16.66：亚海悬城是手工多层建筑（ascent-arch/spawn-square 等已逐栋还原），原版没有通用程序化连廊/斜撑/防火梯/屋顶棚架；
    // 这些程序化件在手工墙上只露出几根穿墙黑色斜撑（玩家反馈"墙上莫名其妙的东西"），整张图跳过这四类街巷加建。
    if (isAscMap) continue;

    // 1) 跨巷棚：窄巷上方每隔 6 格一道钢棚 + 吊灯
    if ((alleyZ || alleyX) && hsh % 6 === 0 && canopyN < 240) {
      if (alleyZ) {
        const za = worldZ(z - lz + 1), zb = worldZ(z + rz);
        geos.steel.push(boxGeo(x0 - 0.35, base + 3.05, za - 0.05, x1 + 0.35, base + 3.13, zb + 0.05));
        pushBoxCol(x0 - 0.35, base + 3.05, za - 0.05, x1 + 0.35, base + 3.13, zb + 0.05, 'alleyCanopyRoof');
        for (let i = 0; i < 5; i++) {
          const zz = za + (zb - za) * (i + 0.5) / 5;
          geos.roofProp.push(boxGeo(x0 - 0.3, base + 2.93, zz - 0.05, x1 + 0.3, base + 3.05, zz + 0.05));
          pushBoxCol(x0 - 0.3, base + 2.93, zz - 0.05, x1 + 0.3, base + 3.05, zz + 0.05, 'alleyCanopyRib');
        }
        geos.steel.push(boxGeo(x0 - 0.4, base + 2.86, za - 0.06, x0 - 0.28, base + 3.1, zb + 0.06));
        geos.steel.push(boxGeo(x1 + 0.28, base + 2.86, za - 0.06, x1 + 0.4, base + 3.1, zb + 0.06));
        pushBoxCol(x0 - 0.4, base + 2.86, za - 0.06, x0 - 0.28, base + 3.1, zb + 0.06, 'alleyCanopyBeam');
        pushBoxCol(x1 + 0.28, base + 2.86, za - 0.06, x1 + 0.4, base + 3.1, zb + 0.06, 'alleyCanopyBeam');
        const cx = (x0 + x1) / 2;
        geos.propGlow.push(boxGeo(cx - 0.09, base + 2.78, (za + zb) / 2 - 0.09, cx + 0.09, base + 2.9, (za + zb) / 2 + 0.09));
        geos.steel.push(boxGeo(cx - 0.02, base + 2.9, (za + zb) / 2 - 0.02, cx + 0.02, base + 3.05, (za + zb) / 2 + 0.02));
        pushBoxCol(cx - 0.09, base + 2.78, (za + zb) / 2 - 0.09, cx + 0.09, base + 2.9, (za + zb) / 2 + 0.09, 'alleyLamp');
      } else {
        const xa = worldX(x - lx + 1), xb = worldX(x + rx);
        geos.steel.push(boxGeo(xa - 0.05, base + 3.05, z0 - 0.35, xb + 0.05, base + 3.13, z1 + 0.35));
        pushBoxCol(xa - 0.05, base + 3.05, z0 - 0.35, xb + 0.05, base + 3.13, z1 + 0.35, 'alleyCanopyRoof');
        for (let i = 0; i < 5; i++) {
          const xx = xa + (xb - xa) * (i + 0.5) / 5;
          geos.roofProp.push(boxGeo(xx - 0.05, base + 2.93, z0 - 0.3, xx + 0.05, base + 3.05, z1 + 0.3));
          pushBoxCol(xx - 0.05, base + 2.93, z0 - 0.3, xx + 0.05, base + 3.05, z1 + 0.3, 'alleyCanopyRib');
        }
        geos.steel.push(boxGeo(xa - 0.06, base + 2.86, z0 - 0.4, xb + 0.06, base + 3.1, z0 - 0.28));
        geos.steel.push(boxGeo(xa - 0.06, base + 2.86, z1 + 0.28, xb + 0.06, base + 3.1, z1 + 0.4));
        pushBoxCol(xa - 0.06, base + 2.86, z0 - 0.4, xb + 0.06, base + 3.1, z0 - 0.28, 'alleyCanopyBeam');
        pushBoxCol(xa - 0.06, base + 2.86, z1 + 0.28, xb + 0.06, base + 3.1, z1 + 0.4, 'alleyCanopyBeam');
        const cz = (z0 + z1) / 2;
        geos.propGlow.push(boxGeo((xa + xb) / 2 - 0.09, base + 2.78, cz - 0.09, (xa + xb) / 2 + 0.09, base + 2.9, cz + 0.09));
        pushBoxCol((xa + xb) / 2 - 0.09, base + 2.78, cz - 0.09, (xa + xb) / 2 + 0.09, base + 2.9, cz + 0.09, 'alleyLamp');
      }
      canopyN++;
    }

    // 2) 外挂连廊（二楼外廊）：贴着某一面墙，板 + 栏杆 + 斜撑
    if (hsh % 11 === 0 && galleryN < 220) {
      for (const [dx, dz] of DIRS4) {
        const nx = x + dx, nz = z + dz;
        const wi = wallInfo[nz] && wallInfo[nz][nx];
        if (!wi || !wi.faces.length) continue;
        const face = dx === 1 ? x1 : dx === -1 ? x0 : dz === 1 ? z1 : z0;
        const depth = 1.15, y = base + 3.25;
        if (wi.top - base < 4.6) continue;
        const along0 = dx !== 0 ? z0 + 0.08 : x0 + 0.08, along1 = dx !== 0 ? z1 - 0.08 : x1 - 0.08;
        const bx0 = dx === 1 ? face : dx === -1 ? face - depth : along0;
        const bx1 = dx === 1 ? face + depth : dx === -1 ? face : along1;
        const bz0 = dz === 1 ? face : dz === -1 ? face - depth : along0;
        const bz1 = dz === 1 ? face + depth : dz === -1 ? face : along1;
        geos.coping.push(boxGeo(bx0, y - 0.16, bz0, bx1, y, bz1));
        geos.rail.push(boxGeo(bx0, y, bz0, bx1, y + 0.06, bz1));
        // 栏杆：立柱 + 上下横杆
        const edgeX = dx === 1 ? bx1 : dx === -1 ? bx0 : (dx === 0 ? (dz === 1 ? bx0 : bx0) : bx0);
        for (let k = 0; k < 4; k++) {
          const t = k / 3;
          const px = dx !== 0 ? (dx === 1 ? bx1 - 0.05 : bx0 + 0.05) : bx0 + (bx1 - bx0) * t;
          const pz = dz !== 0 ? (dz === 1 ? bz1 - 0.05 : bz0 + 0.05) : bz0 + (bz1 - bz0) * t;
          geos.steel.push(boxGeo(px - 0.03, y, pz - 0.03, px + 0.03, y + 0.92, pz + 0.03));
        }
        geos.steel.push(dx !== 0
          ? boxGeo(dx === 1 ? bx1 - 0.05 : bx0 - 0.01, y + 0.86, bz0, dx === 1 ? bx1 + 0.01 : bx0 + 0.05, y + 0.94, bz1)
          : boxGeo(bx0, y + 0.86, dz === 1 ? bz1 - 0.05 : bz0 - 0.01, bx1, y + 0.94, dz === 1 ? bz1 + 0.01 : bz0 + 0.05));
        // 外廊碰撞：楼板 + 外沿栏板 + 两端翼板（S16.17）
        pushBoxCol(bx0, y - 0.16, bz0, bx1, y, bz1, 'gallerySlab');
        if (dx !== 0) {
          const ex0 = dx === 1 ? bx1 - 0.10 : bx0, ex1 = dx === 1 ? bx1 : bx0 + 0.10;
          pushBoxCol(ex0, y, bz0, ex1, y + 0.94, bz1, 'galleryRail');
          pushBoxCol(bx0, y, bz0, bx1, y + 0.94, bz0 + 0.10, 'gallerySide');
          pushBoxCol(bx0, y, bz1 - 0.10, bx1, y + 0.94, bz1, 'gallerySide');
        } else {
          const ez0 = dz === 1 ? bz1 - 0.10 : bz0, ez1 = dz === 1 ? bz1 : bz0 + 0.10;
          pushBoxCol(bx0, y, ez0, bx1, y + 0.94, ez1, 'galleryRail');
          pushBoxCol(bx0, y, bz0, bx0 + 0.10, y + 0.94, bz1, 'gallerySide');
          pushBoxCol(bx1 - 0.10, y, bz0, bx1, y + 0.94, bz1, 'gallerySide');
        }
        // 斜撑
        for (const sgn of [-1, 1]) {
          const px = dx !== 0 ? (dx === 1 ? face - 0.05 : face + 0.05) : (x0 + x1) / 2 + sgn * 0.3;
          const pz = dz !== 0 ? (dz === 1 ? face - 0.05 : face + 0.05) : (z0 + z1) / 2 + sgn * 0.3;
          geos.steel.push(rotBoxGeo(px, y - 0.42, pz, 0.07, 1.05, 0.07, dz !== 0 ? 0.62 : 0, 0, dx !== 0 ? 0.62 : 0));
        }
        galleryN++;
        break;
      }
    }

    // 3) 防火梯：从二层外廊往上的铁梯（贴墙，不落地，纯造型）
    if (hsh % 23 === 0 && ladderN < 90) {
      for (const [dx, dz] of DIRS4) {
        const wi = wallInfo[z + dz] && wallInfo[z + dz][x + dx];
        if (!wi || wi.top - base < 6.2) continue;
        const face = dx === 1 ? x1 : dx === -1 ? x0 : dz === 1 ? z1 : z0;
        const y0 = base + 3.3, steps = 9, rise = 0.28;
        for (let k = 0; k < steps; k++) {
          const yy = y0 + k * rise;
          const px = dx !== 0 ? face + dx * 0.3 : x0 + 0.35;
          const pz = dz !== 0 ? face + dz * 0.3 : z0 + 0.35;
          geos.steel.push(boxGeo(px - (dx !== 0 ? 0.28 : 0.3), yy, pz - (dz !== 0 ? 0.28 : 0.3),
            px + (dx !== 0 ? 0.28 : 0.3), yy + 0.05, pz + (dz !== 0 ? 0.28 : 0.3)));
        }
        for (const sgn of [-1, 1]) {
          const px = dx !== 0 ? face + dx * 0.3 : x0 + 0.35 + sgn * 0.28;
          const pz = dz !== 0 ? face + dz * 0.3 : z0 + 0.35 + sgn * 0.28;
          geos.steel.push(rotBoxGeo(px, y0 + steps * rise / 2, pz, 0.06, steps * rise / Math.cos(0.55) * 0.98, 0.06, 0, 0, 0.55));
        }
        // 防火梯整体包络碰撞（台阶 + 扶手，S16.17）
        {
          const fp = dx !== 0 ? face + dx * 0.3 : x0 + 0.35;
          const fq = dz !== 0 ? face + dz * 0.3 : z0 + 0.35;
          const hx = dx !== 0 ? 0.28 : 0.34, hz = dz !== 0 ? 0.28 : 0.34;
          pushBoxCol(fp - hx, y0, fq - hz, fp + hx, y0 + steps * rise + 0.06, fq + hz, 'fireEscape');
        }
        ladderN++;
        break;
      }
    }

    // 4) 屋顶棚架：屋顶上的遮阳棚（四柱 + 横梁 + 条板）
    if (hsh % 17 === 0 && roofN < 90) {
      for (const [dx, dz] of DIRS4) {
        const wi = wallInfo[z + dz] && wallInfo[z + dz][x + dx];
        if (!wi || wi.cls !== 'building') continue;
        const top = wi.top, w = Math.min(1.6, tile * 1.2), d = Math.min(1.6, tile * 1.2);
        const cx = (x0 + x1) / 2 + dx * 0.35, cz = (z0 + z1) / 2 + dz * 0.35;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const px0 = cx + sx * (w / 2 - 0.06) - 0.04, px1 = px0 + 0.08, pz0 = cz + sz * (d / 2 - 0.06) - 0.04, pz1 = pz0 + 0.08;
          geos.steel.push(boxGeo(px0, top, pz0, px1, top + 2.1, pz1));
          pushBoxCol(px0, top, pz0, px1, top + 2.1, pz1, 'roofRackPost');
        }
        for (let k = 0; k < 5; k++) {
          const t = (k + 0.5) / 5;
          geos.roofProp.push(boxGeo(cx - w / 2, top + 2.06, cz - d / 2 + d * t - 0.06, cx + w / 2, top + 2.12, cz - d / 2 + d * t + 0.06));
        }
        geos.steel.push(boxGeo(cx - w / 2 - 0.05, top + 2.0, cz - 0.04, cx + w / 2 + 0.05, top + 2.06, cz + 0.04));
        pushBoxCol(cx - w / 2 - 0.05, top + 2.0, cz - d / 2, cx + w / 2 + 0.05, top + 2.12, cz + d / 2, 'roofRackTop');
        roofN++;
        break;
      }
    }
  }

  // 边界墙（虚空地图不加）
  if (def.boundary !== false) {
    const x0 = -W * tile / 2, x1 = W * tile / 2, z0 = -H * tile / 2, z1 = H * tile / 2, T = 2;
    colliders.push({ minX: x0 - T, maxX: x0, minY: -2, maxY: 12, minZ: z0 - T, maxZ: z1 + T, tag: 'boundary' });
    colliders.push({ minX: x1, maxX: x1 + T, minY: -2, maxY: 12, minZ: z0 - T, maxZ: z1 + T, tag: 'boundary' });
    colliders.push({ minX: x0 - T, maxX: x1 + T, minY: -2, maxY: 12, minZ: z0 - T, maxZ: z0, tag: 'boundary' });
    colliders.push({ minX: x0 - T, maxX: x1 + T, minY: -2, maxY: 12, minZ: z1, maxZ: z1 + T, tag: 'boundary' });
  }

  // ── 网格构建 ──
  const group = new THREE.Group();
  group.name = 'map-' + (def.id || 'map');
  const mats = [];
  const addMerged = (list, color, { outline = 0, outlineColor = 0x161a20, cast = true, receive = true, tag = '', texKind = null, metersPerTile = 2.4, emissive = 0, emissiveIntensity = 1 } = {}) => {
    if (!list || !list.length) return null;
    if (texKind) list.forEach(g => worldBoxUV(g, metersPerTile));
    const geo = mergeGeometries(list, false);
    list.forEach(g => g.dispose());
    const mat = pbrMaterial(texKind || 'metal', color, style, emissive ? { emissive, emissiveIntensity } : {});
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    mesh.userData.tag = tag;
    // 亚海悬城走写实意式山城观感：官方实机没有美式漫画黑描边，去掉描边让立面更柔和
    if (outline > 0 && def.id !== 'ascent') addOutline(mesh, { thickness: outline, color: outlineColor });
    group.add(mesh);
    return mesh;
  };

  for (const [col, list] of geos.cap) addMerged(list, col, { cast: false, tag: 'floor', texKind: 'floor', metersPerTile: isAscMap ? 2.0 : 3.2 });
  addMerged(geos.body, bodyColor, { cast: true, receive: true, tag: 'podium', texKind: 'stone', metersPerTile: 2.8 });
  addMerged(geos.platform, platformColor, { outline: 0.04, tag: 'platform', texKind: 'wood', metersPerTile: 1.8 });
  addMerged(geos.ramp, tinted(stairColor, 0.98), { cast: false, tag: 'ramp', texKind: 'floor', metersPerTile: 2.8 });
  addMerged(geos.stair, stairColor, { outline: 0.028, tag: 'stair', texKind: 'floor', metersPerTile: 2.6 });
  addMerged(geos.crate, tinted(accent, 0.95), { outline: 0.035, tag: 'crate', texKind: 'crate', metersPerTile: 1.1 });
  addMerged(geos.rail, railColor, { outline: 0.025, tag: 'railing', texKind: 'wood', metersPerTile: 1.2 });
  for (const [col, list] of geos.prop) addMerged(list, col, { outline: 0.04, tag: 'prop', texKind: 'metal', metersPerTile: 1.4 });
  // 墙面色阶：同一主题内 3 档暖/冷微差（与 Ascent 专属建筑石色衔接）
  const wallTones = [warmTint(wallColor, 0.97, 0xfff3e0), warmTint(wallColor, 0.88, 0xfff7ec), warmTint(wallColor, 1.05, 0xffeddb)];
  for (let k = 0; k < 3; k++) addMerged(geos.wallV[k], wallTones[k], { outline: 0.045, tag: 'wall', texKind: 'wall', metersPerTile: 3.0 });
  addMerged(geos.trim, tinted(wallColor, 0.62), { cast: false, tag: 'trim', texKind: 'stone', metersPerTile: 1.8 });
  addMerged(geos.crown, tinted(accent, 0.82), { cast: false, tag: 'crown', texKind: 'stone', metersPerTile: 1.4 });
  // 附加建模细节材质桶：木框、金属包角、道具暗部/石质饰条/发光指示灯
  addMerged(geos.crateFrame, tinted(accent, 0.7), { outline: 0.02, tag: 'crateFrame', texKind: 'crate', metersPerTile: 0.9 });
  addMerged(geos.crateMetal, 0x2f353e, { outline: 0.015, tag: 'crateMetal', texKind: 'metal', metersPerTile: 0.7 });
  addMerged(geos.crateRope, 0x8a6a3c, { cast: false, tag: 'crateRope', texKind: 'wood', metersPerTile: 0.6 });
  addMerged(geos.propTrim, tinted(wallColor, 0.86), { outline: 0.025, tag: 'propTrim', texKind: 'metal', metersPerTile: 1.0 });
  addMerged(geos.propDark, 0x20262e, { tag: 'propDark', texKind: 'metal', metersPerTile: 0.8 });
  addMerged(geos.propGlow, 0xffc06a, { cast: false, tag: 'propGlow', texKind: 'metal', metersPerTile: 0.6, emissive: 0xff7a22, emissiveIntensity: 1.4 });
  addMerged(geos.band, tinted(wallColor, 1.06), { cast: true, tag: 'wallBand', texKind: 'stone', metersPerTile: 1.6 });
  addMerged(geos.pilaster, tinted(wallColor, 1.14), { outline: 0.028, tag: 'pilaster', texKind: 'stone', metersPerTile: 1.4 });
  // 薄隔断 / 立面构件
  const thinTones = [tinted(wallColor, 0.82), tinted(wallColor, 0.74), tinted(wallColor, 0.9)];
  for (let k = 0; k < 3; k++) addMerged(geos.thinWallV[k], thinTones[k], { outline: 0.04, tag: 'thinWall', texKind: 'wall', metersPerTile: 3.0 });
  // S16.31 窗框/玻璃按风格配色：都市用深古铜框、寺庙用暖木石、冰港用冷灰钢、地中海用奶油石
  const WIN_PAL = {
    mediterranean: { frame: 0xdfd0b4, glass: 0x223448, lit: 0xffc87a },
    desert: { frame: 0xd8c3a0, glass: 0x253746, lit: 0xffc272 },
    temple: { frame: 0xb99a74, glass: 0x203038, lit: 0xffcf85 },
    urban: { frame: 0x3d4354, glass: 0x1a2940, lit: 0xffcf82 },
    frozen: { frame: 0x9db1c3, glass: 0x2f4c66, lit: 0xffd08a },
    cave: { frame: 0x6a607c, glass: 0x261f3c, lit: 0xb99cff },
  };
  let wp = WIN_PAL[style] || WIN_PAL.mediterranean;
  if (def.id === 'ascent') wp = { frame: 0xd6c2a2, glass: 0x1d2729, lit: 0xffc172 };
  addMerged(geos.winFrame, wp.frame, { cast: false, tag: 'windowFrame', texKind: 'stone', metersPerTile: 1.2 });
  const glassMesh = addMerged(geos.winGlass, wp.glass, { cast: false, tag: 'windowGlass', texKind: 'metal', metersPerTile: 1.4 });
  if (glassMesh) { glassMesh.material.roughness = 0.10; glassMesh.material.metalness = 0.72; glassMesh.material.envMapIntensity = 2.1; glassMesh.material.color.multiplyScalar(1.25); }
  const litGlassMesh = addMerged(geos.winGlassLit, wp.lit, { cast: false, tag: 'windowGlassLit', texKind: 'metal', metersPerTile: 1.4, emissive: wp.lit, emissiveIntensity: def.id === 'split' ? 0.92 : 0.95 });
  if (litGlassMesh) { litGlassMesh.material.roughness = 0.45; litGlassMesh.material.metalness = 0.15; litGlassMesh.material.envMapIntensity = 0.6; }
  addMerged(geos.coping, tinted(wallColor, isAscMap ? 1.03 : 1.16), { outline: 0.025, tag: 'coping', texKind: 'stone', metersPerTile: 1.6 });
  addMerged(geos.steel, 0x2b3139, { outline: 0.02, tag: 'steel', texKind: 'metal', metersPerTile: 1.2 });
  addMerged(geos.propWood, 0x8a6239, { outline: 0.022, tag: 'propWood', texKind: 'wood', metersPerTile: 0.72 });
  addMerged(geos.propWoodDark, 0x543a20, { outline: 0.02, tag: 'propWoodDark', texKind: 'wood', metersPerTile: 0.9 });
  addMerged(geos.propMetal, 0x5a6570, { outline: 0.018, tag: 'propMetal', texKind: 'metal', metersPerTile: 0.85 });
  addMerged(geos.propMetalDark, 0x2f363e, { outline: 0.015, tag: 'propMetalDark', texKind: 'metal', metersPerTile: 0.7 });
  addMerged(geos.propRust, 0x7d472a, { outline: 0.016, tag: 'propRust', texKind: 'metal', metersPerTile: 0.75 });
  addMerged(geos.propFabric, tinted(accent, 0.92), { cast: true, tag: 'propFabric', texKind: 'wood', metersPerTile: 1.4 });
  addMerged(geos.propPlant, 0x4a6b3d, { cast: true, tag: 'propPlant', texKind: 'wood', metersPerTile: 0.7 });
  addMerged(geos.propPaper, 0xc9b99b, { cast: false, tag: 'propPaper', texKind: 'wood', metersPerTile: 0.6 });
  addMerged(geos.propStone, 0x9a9184, { outline: 0.02, tag: 'propStone', texKind: 'stone', metersPerTile: 1.2 });
  addMerged(geos.propWhite, 0xd8d2c4, { tag: 'propWhite', texKind: 'metal', metersPerTile: 0.6 });
  addMerged(geos.roofProp, 0x4d555f, { outline: 0.02, tag: 'roofProp', texKind: 'metal', metersPerTile: 1.0 });
  // 亚海悬城专属建筑包装（按 docs/refs 参考图与开发计划：圆顶大教堂/钟楼/屋顶/吊灯/运河水面/拱门立面）
  if (def.id === 'ascent') {
    buildAscentArchitecture(group, def, meta, { wallColor, floorColor, accent, pbrMaterial, colliders });
    const skinStats = applyAscentSkin(group, { wallInfo, W, H, tile, cellH, colliders });
    // S16.33 官方地标：攻方出生点 BAR VOLANTE 咖啡吧（壁画/雨棚/桌椅）+ 中区石井花坛 + 草地
    if (def.id === 'ascent') applyAscentLandmarks(group, { wallInfo, W, H, tile, cellH, colliders });
    if (def.id === 'ascent') applyAscentSpawnSquare(group, { colliders });
    // S16.36 官方源晶箱（绿光 X 撑箱）：B 点主箱堆/东墙叠箱、中区东墙叠箱、A 点单箱
    applyAscentRadianite(group, { colliders });
    group.userData.ascentSkinStats = skinStats;
  }
  // 源工重镇专属建筑包装（摩洛哥拉巴特街区立面/反应堆大门/A 塔楼/B 拱门穹顶/壁泉/澡堂瓷砖/传送门/拉迪亚尼特箱/广场地面/街巷灯串）
  if (def.id === 'bind') buildBindArchitecture(group, def, meta, { wallColor, floorColor, accent, pbrMaterial, wallInfo, grid, W, H, tile, colliders, props, rampCell, cellFloor: (gx, gz) => (gz >= 0 && gz < H && gx >= 0 && gx < W && isFloor[gz] && isFloor[gz][gx]) ? cellH[gz][gx] : null });


  // S16.31 街景立面装饰层 + 接地软阴影（纯视觉，不增删碰撞体）
  const dress = dressMap(group, { id: def.id, style, grid, W, H, tile, wallInfo, cellH, isFloor, isCrate, rampCell, stairAt, props, accent, theme });

  // ── 点位汇总 ──
  const siteTiles = {}; const spawnTiles = { attack: [], defend: [] };
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = grid[z][x];
    const px = (x + 0.5) * tile - (W * tile) / 2, pz = (z + 0.5) * tile - (H * tile) / 2;
    if (ch === 'A' || ch === 'B' || ch === 'C') (siteTiles[ch] ||= []).push([px, pz]);
    if (ch === 's') spawnTiles.attack.push([px, pz]);
    if (ch === 'd') spawnTiles.defend.push([px, pz]);
  }
  const mean = (arr) => { let x = 0, z = 0; for (const p of arr) { x += p[0]; z += p[1]; } return { x: x / arr.length, z: z / arr.length }; };
  const blockedSitePoint = (px, pz) => colliders.some(c => (c.tag === 'prop' || c.tag === 'crate' || c.tag === 'deco' || c.tag === 'arch') &&
    px >= c.minX - 0.02 && px <= c.maxX + 0.02 && pz >= c.minZ - 0.02 && pz <= c.maxZ + 0.02);
  const sites = Object.keys(siteTiles).sort().map(k => {
    const arr = siteTiles[k];
    let sc = mean(arr);
    if (def.id !== 'ascent' && blockedSitePoint(sc.x, sc.z)) {
      // 包点中心若落在箱体/道具内部，取最近的无遮挡包点格中心（避免寻路目标成为碰撞体孤岛）
      let best = null, bd = Infinity;
      for (const p of arr) {
        if (blockedSitePoint(p[0], p[1])) continue;
        const d = Math.hypot(p[0] - sc.x, p[1] - sc.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) sc = { x: best[0], z: best[1] };
    }
    return {
      name: k, center: sc, tiles: arr,
      radius: Math.max(...arr.map(p => Math.hypot(p[0] - sc.x, p[1] - sc.z))) + tile * 0.5,
    };
  });
  const center = { x: 0, z: 0 };
  const faceYaw = (from, to) => {
    const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz) || 1;
    return Math.atan2(-dx / len, -dz / len);
  };
  const cellOf = (wx, wz) => [Math.max(0, Math.min(W - 1, Math.floor((wx + (W * tile) / 2) / tile))), Math.max(0, Math.min(H - 1, Math.floor((wz + (H * tile) / 2) / tile)))];
  const groundY = (wx, wz) => { const [gx, gz] = cellOf(wx, wz); return isFloor[gz][gx] ? cellH[gz][gx] : null; };
  const platformY = (wx, wz) => { const [gx, gz] = cellOf(wx, wz); return isNaN(platformTop[gz][gx]) ? null : platformTop[gz][gx]; };

  const attackPos = mean(spawnTiles.attack.length ? spawnTiles.attack : [[0, H * tile * 0.3]]);
  const defendPos = mean(spawnTiles.defend.length ? spawnTiles.defend : [[0, -H * tile * 0.3]]);
  const so = def.spawnOverride || {};
  const ao = so.attack || null, dop = so.defend || null;
  if (ao) { attackPos.x = ao.x; attackPos.z = ao.z; }
  if (dop) { defendPos.x = dop.x; defendPos.z = dop.z; }
  const ay = groundY(attackPos.x, attackPos.z) ?? 0;
  const dy = groundY(defendPos.x, defendPos.z) ?? 0;
  const spawns = {
    attack: { x: attackPos.x, y: ay, z: attackPos.z, yaw: ao && Number.isFinite(ao.yaw) ? ao.yaw : faceYaw(attackPos, center) },
    defend: { x: defendPos.x, y: dy, z: defendPos.z, yaw: dop && Number.isFinite(dop.yaw) ? dop.yaw : faceYaw(defendPos, center) },
  };

  // 报点：S12 官方小地图还原图直接使用官方 zh-CN callouts（不再追加泛化「中路/×点」占位报点）
  const callouts = [];
  if (!def.officialCallouts) {
    for (const s of sites) callouts.push({ name: s.name + ' 点', x: s.center.x, z: s.center.z, r: s.radius + 1 });
    callouts.push({ name: '进攻方出生点', x: attackPos.x, z: attackPos.z, r: tile * 4 });
    callouts.push({ name: '防守方出生点', x: defendPos.x, z: defendPos.z, r: tile * 4 });
    callouts.push({ name: '中路', x: 0, z: 0, r: tile * 5 });
  }
  if (def.callouts) callouts.push(...def.callouts.map(c => ({
    name: c.name,
    // 官方报点 wx/wz 以 1 格=1m 的中心坐标存储；应用真实比例 tile 时同步缩放
    x: c.wx !== undefined ? c.wx * tile : (c.x + 0.5) * tile - (W * tile) / 2,
    z: c.wz !== undefined ? c.wz * tile : (c.z + 0.5) * tile - (H * tile) / 2,
    r: (c.r || 1.5 * tile) * (c.wx !== undefined ? tile : 1),
  })));

  // S11 地图特殊机制（传送门 / 旋转门 / 可破坏石门 / 闸门）——必须在 createWorld() 前把动态碰撞体并入列表
  const mechanics = initSpecials({ def, W, H, tile, cellH, isFloor, colliders, group, theme });
  const world = createWorld(colliders);
  let minH = Infinity, maxH = -Infinity;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isFloor[z][x]) { minH = Math.min(minH, cellH[z][x]); maxH = Math.max(maxH, cellH[z][x]); }
  for (const p of platforms) { minH = Math.min(minH, p.h); maxH = Math.max(maxH, p.h); }

  const data = {
    id: def.id, name: (meta && meta.name) || def.name || def.id, meta,
    grid, W, H, tile, width: W * tile, depth: H * tile,
    group, world, colliders, sites, spawns, callouts, decoCells,
    attackSpawn: spawns.attack, defendSpawn: spawns.defend,
    spawnTiles, siteTiles,
    cellH, isFloor, isCrate, rampCell, platformTop, stairAt, platforms, stairDefs, props, rampRuns,
    elevation: { min: minH, max: maxH },
    groundY, platformY,
    special: (meta && meta.special) || [],
    specials: mechanics,
    teleporters: mechanics.teleporters,
    dynamicWalls: mechanics.dynamicWalls,
    mechanics,
    baseY: 0,
  };
  world.map = data;
  return data;
}

// 点位查询：返回离 (x,z) 最近的报点名
export function calloutAt(map, x, z) {
  let best = null, bd = Infinity;
  for (const c of map.callouts) {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < c.r && d < bd) { bd = d; best = c; }
  }
  return best ? best.name : '通道';
}