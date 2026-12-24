// S7 训练场场景（国服「训练场 / 靶场 The Range」按 docs/refs/range 参考图重做）
// 暖色木桁架旧仓库：破洞屋顶+垂藤、米黄做旧抹灰墙+木柱石墩、左侧白框拱窗、右侧木楼梯夹层+波纹铁棚、
// 浅灰水泥地+两条金色地线、斜置深蓝控制台（技术测试/开始/练习/瞄准灵敏度）、沙袋+军绿弹药箱、
// 吊挂「得分 / 剩余」LED 计分板、红纹人形假人、左侧木箱堆与木板封窗。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld } from '../core/collision.js?v=71e04303';
import { applyWeaponEnvironment } from '../weapons/weapon-model.js?v=4d4e5688';

export const RANGE_ROOM = { halfW: 13.6, backZ: -35.6, frontZ: 10.8, height: 8.8, ridgeY: 11.9 };
export const CONSOLE_Z = 4.74;

function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ─────────── 程序化贴图 ───────────
function makePlasterTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(7);
    ctx.fillStyle = '#e4d0a9'; ctx.fillRect(0, 0, w, h);
    // 大块色斑/水渍
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * h, rad = 18 + r() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() > 0.5 ? '204,182,146' : '242,229,204';
      g.addColorStop(0, `rgba(${c},${0.10 + r() * 0.12})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // 细颗粒
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(120,98,70,0.07)' : 'rgba(255,247,230,0.08)';
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // 裂纹
    ctx.strokeStyle = 'rgba(112,90,66,0.14)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      let x = r() * w, y = r() * h; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 38; y += 8 + r() * 26; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 局部露砖
    const rows = 6, cols = 9;
    for (let k = 0; k < 2; k++) {
      const px = r() * (w - 110), py = r() * (h - 90), bw = 60 + r() * 40, bh = 36 + r() * 24;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const bx = px + i * 11 + (j % 2 ? 5 : 0), by = py + j * 7;
        if (bx > px + bw || by > py + bh) continue;
        if (r() < 0.35) continue;
        ctx.fillStyle = `rgba(${176 + r() * 22},${128 + r() * 18},${96 + r() * 12},0.32)`;
        ctx.fillRect(bx, by, 10, 5);
      }
    }
  });
}

function makeBrickTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const r = rng(13);
    ctx.fillStyle = '#c8bba2'; ctx.fillRect(0, 0, w, h);
    const bh = 18, bw = 44;
    for (let row = 0; row < Math.ceil(h / bh); row++) {
      for (let col = -1; col < Math.ceil(w / bw) + 1; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
        const t = r();
        ctx.fillStyle = t > 0.66 ? '#b07a56' : t > 0.33 ? '#a26f4e' : '#b98460';
        ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
        if (r() > 0.6) { ctx.fillStyle = 'rgba(60,35,22,0.16)'; ctx.fillRect(x + 4 + r() * 20, y + 3, 14, bh - 7); }
      }
    }
    for (let i = 0; i < 500; i++) { ctx.fillStyle = 'rgba(70,45,30,0.08)'; ctx.fillRect(r() * w, r() * h, 2, 2); }
  });
}

function makeWoodTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    const r = rng(21);
    ctx.fillStyle = '#a46937'; ctx.fillRect(0, 0, w, h);
    // 沿长轴（x）的木纹
    for (let i = 0; i < 230; i++) {
      const y0 = r() * h;
      ctx.strokeStyle = r() > 0.5 ? `rgba(52,30,14,${0.05 + r() * 0.12})` : `rgba(214,158,96,${0.05 + r() * 0.10})`;
      ctx.lineWidth = 0.7 + r() * 1.6;
      ctx.beginPath(); ctx.moveTo(0, y0); ctx.bezierCurveTo(w * 0.3, y0 + (r() - 0.5) * 12, w * 0.65, y0 + (r() - 0.5) * 12, w, y0 + (r() - 0.5) * 5); ctx.stroke();
    }
    // 木节
    for (let i = 0; i < 7; i++) {
      const x = r() * w, y = r() * h;
      ctx.strokeStyle = 'rgba(48,27,12,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 9 + r() * 8, 5 + r() * 3, r(), 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(52,30,14,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, 4, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function makePlankTexture(horizontal = false) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const r = rng(horizontal ? 33 : 31);
    ctx.fillStyle = '#9b6a3a'; ctx.fillRect(0, 0, w, h);
    const n = 5, sum = horizontal ? h : w;
    for (let i = 0; i < n; i++) {
      const a = i * sum / n, b = (i + 1) * sum / n;
      const shade = 128 + Math.floor(r() * 46);
      ctx.fillStyle = `rgb(${shade + 22},${Math.floor(shade * 0.68)},${Math.floor(shade * 0.38)})`;
      if (horizontal) ctx.fillRect(0, a + 2, w, b - a - 4); else ctx.fillRect(a + 2, 0, b - a - 4, h);
      // 木纹
      for (let k = 0; k < 12; k++) {
        ctx.strokeStyle = 'rgba(45,26,12,0.16)'; ctx.lineWidth = 1;
        if (horizontal) { const y = a + 5 + r() * (b - a - 10); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (r() - 0.5) * 6); ctx.stroke(); }
        else { const x = a + 5 + r() * (b - a - 10); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (r() - 0.5) * 6, h); ctx.stroke(); }
      }
    }
    ctx.strokeStyle = 'rgba(38,22,10,0.55)'; ctx.lineWidth = 3;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(0, i * h / n); ctx.lineTo(w, i * h / n); }
      else { ctx.moveTo(i * w / n, 0); ctx.lineTo(i * w / n, h); }
      ctx.stroke();
    }
    // 钉子
    ctx.fillStyle = 'rgba(40,36,32,0.6)';
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * sum / n;
      for (const t of [0.08, 0.5, 0.92]) {
        if (horizontal) ctx.fillRect(t * w, c - 1.5, 3, 3); else ctx.fillRect(c - 1.5, t * h, 3, 3);
      }
    }
  });
}

function makeConcreteTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(41);
    ctx.fillStyle = '#cec5b3'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h, rad = 24 + r() * 80;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() > 0.5 ? '150,140,122' : '212,205,190';
      g.addColorStop(0, `rgba(${c},${0.08 + r() * 0.12})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(80,72,60,0.07)' : 'rgba(240,235,225,0.08)';
      ctx.fillRect(r() * w, r() * h, 1.5, 1.5);
    }
    ctx.strokeStyle = 'rgba(92,84,72,0.35)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      let x = r() * w, y = r() * h; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 修补/接缝块
    ctx.strokeStyle = 'rgba(120,112,100,0.22)'; ctx.lineWidth = 2;
    ctx.strokeRect(40, 300, 180, 140); ctx.strokeRect(330, 70, 130, 190);
  });
}

function makeTileTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(51);
    const n = 4, s = w / n;
    ctx.fillStyle = '#7c8993'; ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const g = Math.floor(166 + r() * 24);
      ctx.fillStyle = `rgb(${g - 14},${g - 2},${g + 8})`;
      ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2;
      ctx.strokeRect(i * s + 6, j * s + 6, s - 12, s - 12);
    }
    for (let i = 0; i < 900; i++) { ctx.fillStyle = 'rgba(40,48,55,0.08)'; ctx.fillRect(r() * w, r() * h, 2, 2); }
  });
}

function makeCorrugatedTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#59646a'); g.addColorStop(0.35, '#818d92'); g.addColorStop(0.65, '#6a757b'); g.addColorStop(1, '#485258');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 16, h);
    }
    const r = rng(61);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? '50,42,32' : '180,145,100'},${0.05 + r() * 0.12})`;
      ctx.fillRect(r() * w, r() * h, 3 + r() * 20, 4 + r() * 30);
    }
  });
}

function makeBurlapTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const r = rng(71);
    ctx.fillStyle = '#a9845f'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = 'rgba(66,46,26,0.20)'; ctx.fillRect(i, 0, 1.5, h);
      ctx.fillStyle = 'rgba(236,208,170,0.12)'; ctx.fillRect(0, i, w, 1.5);
    }
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = `rgba(50,34,20,${0.08 + r() * 0.10})`; ctx.lineWidth = 1.5 + r() * 2;
      const y0 = r() * h; ctx.beginPath(); ctx.moveTo(0, y0);
      ctx.bezierCurveTo(w * 0.3, y0 + (r() - 0.5) * 26, w * 0.7, y0 + (r() - 0.5) * 26, w, y0 + (r() - 0.5) * 14); ctx.stroke();
    }
    for (let i = 0; i < 500; i++) { ctx.fillStyle = 'rgba(42,28,16,0.14)'; ctx.fillRect(r() * w, r() * h, 2, 2); }
  });
}

function makeLeafTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#68853f';
    ctx.beginPath(); ctx.moveTo(64, 8); ctx.bezierCurveTo(112, 32, 110, 86, 64, 120); ctx.bezierCurveTo(18, 86, 16, 32, 64, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(36,58,24,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(64, 12); ctx.lineTo(64, 116); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const y = 26 + i * 14;
      ctx.beginPath(); ctx.moveTo(64, y); ctx.lineTo(88, y - 9); ctx.moveTo(64, y); ctx.lineTo(40, y - 9); ctx.stroke();
    }
  });
}

function makeSkyTexture() {
  return canvasTexture(32, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fb8df'); g.addColorStop(0.55, '#bfd8ee'); g.addColorStop(1, '#edf4f7');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const r = rng(77);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.10 + r() * 0.16})`;
      ctx.beginPath(); ctx.ellipse(r() * w, h * (0.15 + r() * 0.5), 4 + r() * 12, 2 + r() * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function makeWindowGlassTexture() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#a9c6df'); g.addColorStop(0.55, '#d5e1e8'); g.addColorStop(1, '#b7c7cd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // 远处树叶/天空柔和斑块
    const r = rng(81);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? '126,156,120' : '255,255,255'},${0.10 + r() * 0.12})`;
      ctx.beginPath(); ctx.arc(r() * w, r() * h, 8 + r() * 18, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function makeScoreboardCanvas() {
  const W = 1024, H = 320;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  function set(score = 0, remaining = 0) {
    // 面板底色（深灰蓝 LED）
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3d5063'); g.addColorStop(0.5, '#2f3f50'); g.addColorStop(1, '#243240');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 水平扫描线 + 噪点
    for (let y = 0; y < H; y += 5) { ctx.fillStyle = 'rgba(140,200,220,0.055)'; ctx.fillRect(0, y, W, 2); }
    const r = rng(101);
    for (let i = 0; i < 500; i++) { ctx.fillStyle = 'rgba(15,22,28,0.10)'; ctx.fillRect(r() * W, r() * H, 2 + r() * 4, 2); }
    // 内边框
    ctx.strokeStyle = 'rgba(150,228,245,0.85)'; ctx.lineWidth = 7; ctx.strokeRect(20, 18, W - 40, H - 36);
    ctx.strokeStyle = 'rgba(150,214,232,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(34, 32, W - 68, H - 64);
    // 顶部标签
    ctx.fillStyle = '#9fd8e3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 40px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('得分', 310, 74);
    ctx.fillText('剩余', 730, 74);
    // LED 数字
    const drawNum = (str, cx) => {
      const val = String(Math.max(0, Math.min(99, Math.round(str)))).padStart(2, '0');
      ctx.save();
      ctx.font = '900 170px "Arial Black", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(80,220,245,0.85)'; ctx.shadowBlur = 22;
      ctx.fillStyle = '#d3f4fb'; ctx.fillText(val, cx, 198);
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(210,248,255,0.85)'; ctx.fillText(val, cx, 198);
      ctx.restore();
    };
    drawNum(score, 310); drawNum(remaining, 730);
    // 中央分界竖线
    ctx.fillStyle = 'rgba(150,214,232,0.22)'; ctx.fillRect(W / 2 - 2, 66, 4, H - 132);
    tex.needsUpdate = true;
  }
  set(0, 5);
  return { tex, set };
}

function makeConsoleTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    // 屏幕底色：深蓝青黑
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#22475f'); g.addColorStop(0.5, '#19364b'); g.addColorStop(1, '#122636');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // 扫描线
    for (let y = 0; y < h; y += 6) { ctx.fillStyle = 'rgba(120,210,235,0.045)'; ctx.fillRect(0, y, w, 2); }
    // 发光青色双层边框
    ctx.strokeStyle = '#8fe9f6'; ctx.lineWidth = 9; ctx.shadowColor = 'rgba(100,228,248,0.95)'; ctx.shadowBlur = 26;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(110,205,225,0.40)'; ctx.lineWidth = 2; ctx.strokeRect(30, 30, w - 60, h - 60);
    // 四角小切角装饰
    ctx.strokeStyle = '#9fe9f4'; ctx.lineWidth = 5;
    for (const [x, y, sx, sy] of [[14, 14, 1, 1], [w - 14, 14, -1, 1], [14, h - 14, 1, -1], [w - 14, h - 14, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x + 34 * sx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 34 * sy); ctx.stroke();
    }
    // 标题
    ctx.fillStyle = '#a8e6f1'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 48px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('技术测试', w / 2, 74);
    ctx.fillStyle = 'rgba(140,215,230,0.4)'; ctx.fillRect(240, 104, 560, 2);
    // 选项：□ 开始 / □ 练习
    const drawRow = (label, y) => {
      ctx.strokeStyle = 'rgba(150,225,238,0.78)'; ctx.lineWidth = 4;
      ctx.strokeRect(352, y - 30, 52, 52);
      ctx.strokeStyle = 'rgba(150,225,238,0.20)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(378, y - 30); ctx.lineTo(378, y + 22); ctx.moveTo(352, y - 4); ctx.lineTo(404, y - 4); ctx.stroke();
      ctx.fillStyle = 'rgba(205,244,250,0.96)'; ctx.textAlign = 'left';
      ctx.font = '600 86px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(label, 438, y + 2);
    };
    drawRow('开始', 198);
    drawRow('练习', 318);
    // 底部：瞄准灵敏度
    ctx.fillStyle = 'rgba(140,215,230,0.32)'; ctx.fillRect(52, 400, 920, 2);
    ctx.fillStyle = 'rgba(150,220,235,0.85)'; ctx.textAlign = 'center';
    ctx.font = '500 36px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('瞄准灵敏度  1.0', w / 2 + 15, 452);
    const drawBox = (x, y, big = true) => {
      const s = big ? 50 : 35;
      ctx.strokeStyle = 'rgba(150,225,238,0.72)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, s, s);
      ctx.fillStyle = 'rgba(165,232,242,0.9)'; ctx.font = `700 ${big ? 34 : 24}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('−', x + s / 2, y + s / 2 + 1);
      ctx.strokeRect(x + 70, y, s, s); ctx.fillText('+', x + 70 + s / 2, y + s / 2 + 1);
    };
    drawBox(232, 424, true);
    // 左下角小图标（装饰）
    ctx.strokeStyle = 'rgba(150,220,235,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ctx.strokeRect(64 + i * 36, 404 + j * 36, 26, 26);
  });
}

function cloneRepeat(tex, rx, ry) {
  const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t;
}

// ─────────── 几何小工具 ───────────
function box(parent, w, h, d, mat, x, y, z, { ry = 0, rx = 0, rz = 0, cast = false, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz, 'YXZ');
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m); return m;
}

/** 两点之间放一根方梁（沿世界坐标），depth 为 z 向厚度 */
function beamBetween(parent, x1, y1, x2, y2, thick, depth, mat, z, { cast = true, bulge = 0 } = {}) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len + bulge, thick, depth), mat);
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
  m.rotation.z = Math.atan2(dy, dx);
  m.castShadow = cast; m.receiveShadow = true;
  parent.add(m); return m;
}
function rodBetween(parent, a, b, r, mat, z, cast = false) {
  const va = new THREE.Vector3(a[0], a[1], z), vb = new THREE.Vector3(b[0], b[1], z);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = cast; parent.add(m); return m;
}
function cable(parent, pts, radius, color = 0x3f464d) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, radius, 5, false), new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.15 }));
  parent.add(m); return m;
}

// ─────────── 拱窗（白框格子窗 + 亮天光玻璃） ───────────
function archShape(w, hRect, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, hRect);
  s.absarc(0, hRect, r, 0, Math.PI, false);
  s.lineTo(-hw, 0);
  return s;
}
function archPath(w, hRect, r) {
  const p = new THREE.Path();
  const hw = w / 2;
  p.moveTo(-hw, 0); p.lineTo(hw, 0); p.lineTo(hw, hRect);
  p.absarc(0, hRect, r, 0, Math.PI, false);
  p.lineTo(-hw, 0);
  return p;
}
function createArchedWindow(glassMat, frameMat) {
  const g = new THREE.Group();
  const W = 0.94, H = 1.75, R = W / 2, F = 0.13;
  const outer = archShape(W + F * 2, H, R + F);
  outer.holes.push(archPath(W, H, R));
  const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.09, bevelEnabled: false, curveSegments: 14 });
  const frame = new THREE.Mesh(frameGeo, frameMat); frame.position.z = 0.0; frame.castShadow = false; g.add(frame);
  const innerShape = archShape(W, H, R);
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(innerShape, 18), glassMat); glass.position.z = 0.045; g.add(glass);
  // 窗格条
  const muntinMat = frameMat;
  const mw = 0.045, z = 0.085;
  const v = box(g, mw, H + R - 0.06, 0.035, muntinMat, 0, (H + R) / 2, z, { cast: false });
  const bars = [0.55, 1.05, 1.52, H + 0.02, H + 0.28, H + 0.46];
  for (const by of bars) {
    const hw = by <= H ? W / 2 : Math.sqrt(Math.max(0, R * R - (by - H) * (by - H))) - 0.03;
    box(g, Math.max(0.08, hw * 2), mw, 0.035, muntinMat, 0, by, z, { cast: false });
  }
  // 放射状拱格
  for (const sx of [-1, 1]) {
    const ang = sx * 0.72;
    box(g, 0.04, R - 0.08, 0.03, muntinMat, Math.sin(ang) * R * 0.36, H + Math.cos(ang) * R * 0.36, z, { rz: -ang, cast: false });
  }
  // 窗台石
  box(g, W + 0.42, 0.13, 0.26, new THREE.MeshStandardMaterial({ color: 0xb6ad9e, roughness: 0.95 }), 0, -0.06, 0.1, { cast: true });
  return g;
}

// ─────────── 木箱 / 弹药箱 / 桶 ───────────
function createCrate(w, h, d, mats, detail = true) {
  const { plank, woodDark } = mats;
  const g = new THREE.Group();
  const body = box(g, w, h, d, plank, 0, h / 2, 0, { cast: true });
  if (detail) {
    const t = 0.075, fz = d / 2 + 0.035;
    const edgeMat = woodDark;
    // 正面四边框
    box(g, t, h, 0.07, edgeMat, -w / 2 + t / 2, h / 2, fz, { cast: true });
    box(g, t, h, 0.07, edgeMat, w / 2 - t / 2, h / 2, fz, { cast: true });
    box(g, w, t, 0.07, edgeMat, 0, h - t / 2, fz, { cast: true });
    box(g, w, t, 0.07, edgeMat, 0, t / 2, fz, { cast: true });
    // 斜撑
    const len = Math.hypot(w - t * 2, h - t * 2);
    box(g, len, t * 0.9, 0.06, edgeMat, 0, h / 2, fz + 0.01, { rz: Math.atan2(h - t * 2, w - t * 2), cast: true });
    box(g, len, t * 0.9, 0.06, edgeMat, 0, h / 2, fz + 0.01, { rz: -Math.atan2(h - t * 2, w - t * 2), cast: true });
    // 顶盖包边
    box(g, w + 0.04, 0.06, d + 0.04, edgeMat, 0, h + 0.02, 0, { cast: true });
  }
  return g;
}

function createAmmoBox(w, h, d, mats) {
  const g = new THREE.Group();
  const { olive, oliveDark, latch } = mats;
  box(g, w, h * 0.80, d, olive, 0, h * 0.40, 0, { cast: true });
  box(g, w * 1.04, h * 0.16, d * 1.04, oliveDark, 0, h * 0.90, 0, { cast: true });
  // 箱盖接缝与侧面加强筋
  box(g, w * 1.015, 0.03, d * 1.015, latch, 0, h * 0.815, 0);
  for (const sx of [-1, 1]) {
    box(g, 0.025, h * 0.58, 0.035, oliveDark, sx * w * 0.27, h * 0.40, d / 2 + 0.01);
    box(g, w * 0.05, h * 0.36, d * 0.06, oliveDark, sx * w * 0.465, h * 0.40, d * 0.26);
    box(g, w * 0.05, h * 0.36, d * 0.06, oliveDark, sx * w * 0.465, h * 0.40, -d * 0.26);
    box(g, w * 0.20, 0.055, 0.04, latch, sx * w * 0.28, h * 0.80, d / 2 + 0.03);
    box(g, w * 0.055, h * 0.25, 0.05, latch, sx * w * 0.40, h * 0.86, 0);
  }
  // 提手
  box(g, w * 0.30, 0.045, 0.055, latch, 0, h * 1.0, 0);
  box(g, 0.04, 0.07, 0.055, latch, -w * 0.15, h * 0.975, 0);
  box(g, 0.04, 0.07, 0.055, latch, w * 0.15, h * 0.975, 0);
  // 正面铭牌点
  box(g, w * 0.22, h * 0.16, 0.02, oliveDark, 0, h * 0.46, d / 2 + 0.022);
  return g;
}

function createBarrel(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 12), mats.barrelWood);
  body.position.y = 0.475; body.castShadow = true; g.add(body);
  for (const y of [0.18, 0.48, 0.8]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.352, 0.352, 0.07, 12), mats.iron);
    band.position.y = y; g.add(band);
  }
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.33, 12), mats.woodDark); top.rotation.x = -Math.PI / 2; top.position.y = 0.955; g.add(top);
  return g;
}

// ─────────── 靶场房间主体 ───────────
export function buildRangeRoom(scene, renderer) {
  const R = RANGE_ROOM;
  const { halfW, backZ, frontZ, height, ridgeY } = R;
  const len = frontZ - backZ, midZ = (frontZ + backZ) / 2;

  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(0xcbd8e1, 90, 230);
  if (renderer) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = new RoomEnvironment(renderer);
      applyWeaponEnvironment(pmrem.fromScene(env, 0.04).texture, 0.32);
      pmrem.dispose();
    } catch (e) { /* ignore */ }
  }

  // ── 贴图 & 材质 ──
  const T = {
    plaster: makePlasterTexture(), brick: makeBrickTexture(), wood: makeWoodTexture(),
    plank: makePlankTexture(false), plankH: makePlankTexture(true), concrete: makeConcreteTexture(),
    tile: makeTileTexture(), corrugated: makeCorrugatedTexture(), burlap: makeBurlapTexture(),
    leaf: makeLeafTexture(), window: makeWindowGlassTexture(),
  };
  const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.02, ...opts });
  const M = {
    wood: std({ map: cloneRepeat(T.wood, 1.6, 1), color: 0xf0cf9f, roughness: 0.84 }),
    woodDark: std({ color: 0x845a36, map: cloneRepeat(T.wood, 1.4, 1), roughness: 0.88 }),
    woodLight: std({ color: 0xd9ae7c, map: cloneRepeat(T.wood, 1.6, 1), roughness: 0.86 }),
    plank: std({ map: cloneRepeat(T.plank, 1, 1), roughness: 0.88 }),
    plankH: std({ map: cloneRepeat(T.plankH, 2, 2), roughness: 0.88 }),
    roof: std({ map: cloneRepeat(T.plankH, 5, 1), roughness: 0.92, side: THREE.DoubleSide, color: 0xc29c74 }),
    steel: std({ color: 0x737e88, roughness: 0.5, metalness: 0.55 }),
    steelDark: std({ color: 0x434d56, roughness: 0.55, metalness: 0.5 }),
    iron: std({ color: 0x2f3338, roughness: 0.62, metalness: 0.5 }),
    navy: std({ color: 0x1d2c39, roughness: 0.62, metalness: 0.25 }),
    navyDark: std({ color: 0x121c26, roughness: 0.66, metalness: 0.2 }),
    stone: std({ color: 0xc9c0b1, roughness: 0.96 }),
    stoneDark: std({ color: 0xa0978a, roughness: 0.96 }),
    olive: std({ color: 0x4c5f45, roughness: 0.86 }),
    oliveDark: std({ color: 0x354330, roughness: 0.88 }),
    latch: std({ color: 0x24282c, roughness: 0.55, metalness: 0.5 }),
    latchGold: std({ color: 0xa89763, roughness: 0.5, metalness: 0.4 }),
    sandbag: std({ map: cloneRepeat(T.burlap, 2, 2), color: 0xe7c8a5, roughness: 1.0 }),
    barrelWood: std({ color: 0x7e5b37, map: cloneRepeat(T.plank, 1, 1), roughness: 0.9 }),
    red: std({ color: 0xb23a2d, roughness: 0.72 }),
    whiteFrame: std({ color: 0xe4dfd3, roughness: 0.8 }),
    glassWindow: new THREE.MeshBasicMaterial({ map: makeWindowGlassTexture() }),
  };

  // 分块贴图墙材质（避免 UV 拉伸）
  function plasterMat(rx, ry, tone = 0xffffff) {
    return std({ map: cloneRepeat(T.plaster, rx, ry), color: tone, roughness: 0.96 });
  }
  function brickMat(rx, ry) { return std({ map: cloneRepeat(T.brick, rx, ry), roughness: 0.95 }); }

  // ── 灯光 ──
  const hemi = new THREE.HemisphereLight(0xfff5e6, 0x97856f, 1.08); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6bd, 3.0);
  sun.position.set(26, 34, -2); sun.target.position.set(-6, 0, -22);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 34; sc.bottom = -34; sc.near = 4; sc.far = 110;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0xe4edff, 0.72); fill.position.set(-10, 14, 34); fill.target.position.set(0, 2, -18); scene.add(fill); scene.add(fill.target);
  const warmA = new THREE.PointLight(0xfff0dc, 34, 34, 1.6); warmA.position.set(0, 7.6, -4); scene.add(warmA);
  const warmB = new THREE.PointLight(0xffedd4, 36, 38, 1.6); warmB.position.set(0, 7.8, -21); scene.add(warmB);
  const warmC = new THREE.PointLight(0xffe8cc, 42, 36, 1.6); warmC.position.set(0, 7.6, -30.5); scene.add(warmC);
  // 屋顶破洞照下来的暖色光斑（在左后墙/地面形成参考图里的斜阳）
  const sunPool = new THREE.SpotLight(0xffe4b8, 140, 64, 0.50, 1.0, 1.6);
  sunPool.position.set(4.4, 10.4, -11.5); sunPool.target.position.set(-2.4, 0.2, -22.0);
  scene.add(sunPool); scene.add(sunPool.target);

  // ── 地面 ──
  const floorMat = std({ map: cloneRepeat(T.concrete, 5, 10), roughness: 0.97 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, len), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, midZ); floor.receiveShadow = true; scene.add(floor);
  // 射击台蓝灰方砖平台
  const tileMat = std({ map: cloneRepeat(T.tile, 7, 4), roughness: 0.86 });
  const platform = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 6.4), tileMat);
  platform.rotation.x = -Math.PI / 2; platform.position.set(0, 0.012, 7.6); platform.receiveShadow = true; scene.add(platform);
  box(scene, 10.94, 0.05, 0.12, M.steelDark, 0, 0.012, 4.38, { receive: true });
  box(scene, 0.03, 0.012, 6.4, M.steelDark, -5.4, 0.02, 7.6);

  // 金色发光地线（两条主靶道线 + 前段两侧斜线）
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xffc45c });
  const goldGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9d2e, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  function goldLine(x1, z1, x2, z2, w = 0.055) {
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    for (const [ww, mat, yy] of [[w, goldMat, 0.018], [w * 3.2, goldGlowMat, 0.016]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, L), mat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = -ang;
      m.position.set((x1 + x2) / 2, yy, (z1 + z2) / 2); scene.add(m);
    }
  }
  goldLine(-1.52, 4.05, -2.55, backZ + 0.9, 0.11);
  goldLine(1.52, 4.05, 2.55, backZ + 0.9, 0.11);
  goldLine(-2.05, 4.02, -8.6, 1.7, 0.07);
  goldLine(2.05, 4.02, 8.6, 1.7, 0.07);

  // ── 墙体 ──
  const wallT = 0.6;
  // 后墙
  const backWall = box(scene, halfW * 2 + wallT, height, wallT, plasterMat(5.2, 2.2), 0, height / 2, backZ - wallT / 2, { cast: true });
  box(scene, halfW * 2, 0.62, 0.10, M.stoneDark, 0, 0.31, backZ + 0.05, { cast: false });
  // 侧墙
  box(scene, wallT, height, len + wallT, plasterMat(9, 2.2), -halfW - wallT / 2, height / 2, midZ, { cast: true });
  box(scene, wallT, height, len + wallT, plasterMat(9, 2.2), halfW + wallT / 2, height / 2, midZ, { cast: true });
  box(scene, 0.10, 0.62, len, M.stoneDark, -halfW + 0.05, 0.31, midZ, { cast: false });
  box(scene, 0.10, 0.62, len, M.stoneDark, halfW - 0.05, 0.31, midZ, { cast: false });
  // 前墙（玩家背后）
  box(scene, halfW * 2 + wallT, height, wallT, plasterMat(5.2, 2.2), 0, height / 2, frontZ + wallT / 2, { cast: true });
  // 前墙大拱门（装饰，玩家回头可见）
  const doorArch = new THREE.Mesh(new THREE.ShapeGeometry(archShape(3.6, 2.2, 1.8), 18), new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.95 }));
  doorArch.position.set(0, 0, frontZ - 0.02); doorArch.rotation.y = Math.PI; scene.add(doorArch);

  // 墙面砖块/剥落装饰片
  const brickPatchMat = std({ map: cloneRepeat(T.brick, 1.4, 1.0), color: 0xe6ddcd, roughness: 0.96 });
  const addWallBrick = (w, h, x, y, z, ry = 0, rx = 0) => box(scene, w, h, 0.035, brickPatchMat, x, y, z, { ry, rx, cast: false });

  // ── 木柱（方木 + 石墩 + 斜撑） ──
  const columnXs = [-9.3, -4.75, 4.75, 9.3];
  for (const x of columnXs) {
    box(scene, 0.74, 0.86, 0.74, M.stone, x, 0.43, backZ + 0.16, { cast: true });
    box(scene, 0.48, height - 0.7, 0.46, M.wood, x, 0.7 + (height - 0.7) / 2, backZ + 0.17, { cast: true });
    // 柱头金属箍
    box(scene, 0.54, 0.16, 0.52, M.steel, x, height - 0.35, backZ + 0.17, { cast: false });
    // 斜撑
    if (Math.abs(x) < 9) {
      beamBetween(scene, x - 0.2, 7.8, x - 1.55, 8.65, 0.22, 0.24, M.wood, backZ + 0.24);
      beamBetween(scene, x + 0.2, 7.8, x + 1.55, 8.65, 0.22, 0.24, M.wood, backZ + 0.24);
    }
  }
  // 后墙正中木柱（计分板正下方，官方构图轴线）
  {
    const cx = 0, cz = backZ + 0.22;
    box(scene, 0.86, 0.9, 0.82, M.stone, cx, 0.45, cz, { cast: true });
    box(scene, 0.84, 0.12, 0.80, M.stoneDark, cx, 0.92, cz, { cast: false });
    box(scene, 0.52, height - 0.9, 0.50, M.wood, cx, 0.9 + (height - 0.9) / 2, cz, { cast: true });
    box(scene, 0.60, 0.18, 0.58, M.steel, cx, height - 0.36, cz, { cast: false });
    beamBetween(scene, -0.25, height - 1.15, -1.7, height - 0.28, 0.24, 0.26, M.wood, cz + 0.08);
    beamBetween(scene, 0.25, height - 1.15, 1.7, height - 0.28, 0.24, 0.26, M.wood, cz + 0.08);
  }
  // 侧墙木柱
  const sideColsZ = [4.0, -8.5, -18.0, -25.0, backZ + 0.9];
  for (const sx of [-1, 1]) {
    for (const z of sideColsZ) {
      box(scene, 0.64, 0.82, 0.64, M.stone, sx * (halfW - 0.2), 0.41, z, { cast: true });
      box(scene, 0.40, height - 0.7, 0.40, M.wood, sx * (halfW - 0.22), 0.7 + (height - 0.7) / 2, z, { cast: true });
      box(scene, 0.46, 0.14, 0.46, M.steel, sx * (halfW - 0.22), height - 0.36, z, { cast: false });
    }
  }

  // ── 后墙木板封窗补丁 + 拱顶砖楦 + 斜靠木板 + 托盘 ──
  const patchMatA = std({ map: cloneRepeat(T.plank, 2.2, 2.4), color: 0xe6cfae, roughness: 0.94 });
  const patchMatB = std({ map: cloneRepeat(T.plankH, 1.6, 1.6), color: 0xdcc3a0, roughness: 0.94 });
  function backPatch(cx) {
    // 大木板补丁 + 钉压木条
    box(scene, 2.35, 2.55, 0.10, patchMatA, cx, 3.05, backZ + 0.08, { cast: true });
    box(scene, 2.52, 0.12, 0.06, M.wood, cx, 4.32, backZ + 0.15, { cast: true });
    box(scene, 2.52, 0.12, 0.06, M.wood, cx, 1.80, backZ + 0.15, { cast: true });
    box(scene, 0.12, 2.64, 0.06, M.wood, cx - 1.20, 3.05, backZ + 0.15, { cast: true });
    box(scene, 0.12, 2.64, 0.06, M.wood, cx + 1.20, 3.05, backZ + 0.15, { cast: true });
    // 白色窗台条
    box(scene, 2.45, 0.14, 0.18, M.stone, cx, 2.15, backZ + 0.16, { cast: true });
    // 木托盘钉在补丁上
    const palW = 2.25, palY = 1.62;
    for (let i = 0; i < 3; i++) box(scene, palW, 0.11, 0.09, M.woodDark, cx, palY + i * 0.17, backZ + 0.17, { cast: true });
    for (let i = 0; i < 4; i++) box(scene, 0.14, 0.46, 0.07, M.wood, cx - palW / 2 + 0.15 + i * (palW - 0.3) / 3, palY + 0.17, backZ + 0.21, { cast: true });
    // 补丁侧边不规则竖板
    box(scene, 0.42, 2.2, 0.07, M.woodLight, cx - 1.45, 2.55, backZ + 0.12, { rz: 0.04, cast: true });
    box(scene, 0.5, 1.6, 0.07, M.wood, cx + 1.42, 2.15, backZ + 0.13, { rz: -0.03, cast: true });
  }
  backPatch(-2.35); backPatch(2.35);
  // 左侧斜靠的木板/托盘
  box(scene, 0.16, 2.9, 0.52, M.plank, -7.0, 1.43, backZ + 0.42, { rx: -0.08, rz: 0.03, cast: true });
  box(scene, 0.22, 2.2, 0.4, M.woodDark, -6.5, 1.1, backZ + 0.5, { rx: -0.05, rz: -0.06, cast: true });
  box(scene, 1.15, 2.45, 0.12, patchMatB, -6.1, 1.22, backZ + 0.28, { rx: -0.10, cast: true });
  box(scene, 0.95, 1.35, 0.11, patchMatB, -7.9, 0.68, backZ + 0.3, { rz: 0.08, cast: true });

  // ── 左墙白框拱窗（两对） ──
  for (const zc of [-14.8, -27.5]) {
    for (const dz of [-0.63, 0.63]) {
      const win = createArchedWindow(M.glassWindow, M.whiteFrame);
      win.rotation.y = Math.PI / 2; // 朝 +X
      win.scale.setScalar(1.2);
      win.position.set(-halfW + 0.03, 2.05, zc + dz);
      scene.add(win);
      // 窗洞砖楦边框
      const archB = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.10, 5, 14, Math.PI), brickMat(0.8, 0.6));
      archB.scale.setScalar(1.2); archB.rotation.y = Math.PI / 2; archB.position.set(-halfW + 0.06, 4.16, zc + dz); scene.add(archB);
    }
  }

  // ── 屋顶（木桁架 + 木板屋面 + 右侧破洞 + 垂藤） ──
  const slopeA = Math.atan2(ridgeY - height, halfW); // ≈0.21
  const slopeL = Math.hypot(halfW, ridgeY - height) + 0.2;
  const roofGroup = new THREE.Group(); scene.add(roofGroup);
  const depthRoof = len + 1.2;
  // 左坡整片
  {
    const g = new THREE.Group(); g.position.set(0, ridgeY, midZ); g.rotation.z = slopeA;
    const mat = std({ map: cloneRepeat(T.plankH, 4.6, 7.5), color: 0xc9a57e, roughness: 0.94, side: THREE.DoubleSide });
    box(g, slopeL, 0.14, depthRoof, mat, -slopeL / 2, 0, 0, { cast: true });
    roofGroup.add(g);
  }
  // 右坡：留破洞（s 1.8..8.8, 世界 z -24.8..-4.2）
  const holeS0 = 1.8, holeS1 = 8.8, holeZFront = -4.2, holeZBack = -22.8;
  {
    const g = new THREE.Group(); g.position.set(0, ridgeY, midZ); g.rotation.z = -slopeA;
    const zLocal1 = holeZFront - midZ, zLocal2 = holeZBack - midZ; // 正 -> 负
    const addRoofPanel = (s0, s1, z0, z1) => {
      const sx = s1 - s0, sz = z1 - z0;
      const mat = std({ map: cloneRepeat(T.plankH, Math.max(1, sx / 1.2), Math.max(1, sz / 3.2)), color: 0xcda982, roughness: 0.94, side: THREE.DoubleSide });
      box(g, sx, 0.14, sz, mat, (s0 + s1) / 2, 0, (z0 + z1) / 2, { cast: true });
    };
    const zF = depthRoof / 2 - 0.02, zB = -depthRoof / 2 + 0.02;
    addRoofPanel(0, holeS0, zB, zF);
    addRoofPanel(holeS1, slopeL, zB, zF);
    addRoofPanel(holeS0, holeS1, zLocal1, zF);
    addRoofPanel(holeS0, holeS1, zB, zLocal2);
    roofGroup.add(g);
  }
  // 破洞边缘参差断板
  {
    const g = new THREE.Group(); g.position.set(0, ridgeY, midZ); g.rotation.z = -slopeA; roofGroup.add(g);
    const brokenMat = std({ color: 0xb58a5b, map: cloneRepeat(T.wood, 1.2, 1), roughness: 0.9, side: THREE.DoubleSide });
    const brokenDark = std({ color: 0x6f4a2a, map: cloneRepeat(T.wood, 1.2, 1), roughness: 0.92, side: THREE.DoubleSide });
    const zLocal1 = holeZFront - midZ, zLocal2 = holeZBack - midZ;
    // 前后边缘：断裂木板条垂落
    const r = rng(303);
    for (let i = 0; i < 7; i++) {
      const s = holeS0 + 0.5 + (holeS1 - holeS0 - 1) * r();
      const tilt = (r() - 0.5) * 0.9;
      const len = 0.8 + r() * 1.5;
      box(g, 0.22 + r() * 0.16, 0.06, len, r() > 0.5 ? brokenMat : brokenDark, s, -0.10 - r() * 0.22, zLocal1 + 0.25 + r() * 0.55, { rx: tilt, rz: (r() - 0.5) * 0.7, cast: true });
      box(g, 0.22 + r() * 0.16, 0.06, len, r() > 0.5 ? brokenMat : brokenDark, s, -0.10 - r() * 0.22, zLocal2 - 0.25 - r() * 0.55, { rx: -tilt, rz: (r() - 0.5) * 0.7, cast: true });
    }
    // 左右边缘断梁
    for (let i = 0; i < 4; i++) {
      const zl = zLocal2 + 1 + (zLocal1 - zLocal2 - 2) * r();
      box(g, 1.0 + r() * 1.3, 0.10, 0.24 + r() * 0.15, brokenMat, holeS0 - 0.2 - r() * 0.5, -0.12 - r() * 0.15, zl, { rz: (r() - 0.5) * 1.1, rx: (r() - 0.5) * 0.5, cast: true });
      box(g, 1.0 + r() * 1.3, 0.10, 0.24 + r() * 0.15, brokenDark, holeS1 + 0.2 + r() * 0.5, -0.12 - r() * 0.15, zl, { rz: (r() - 0.5) * 1.1, rx: (r() - 0.5) * 0.5, cast: true });
    }
  }
  // 椽子（沿坡）与檩条（沿 Z）
  const rafterMat = std({ color: 0xc08a56, map: cloneRepeat(T.wood, 2.6, 1), roughness: 0.86 });
  for (const s of [2.6, 4.8, 7.0, 9.4, 11.7]) {
    const px = s * Math.cos(slopeA), py = ridgeY - s * Math.sin(slopeA) - 0.30;
    for (const sx of [-1, 1]) {
      const inHole = sx === 1 && s > holeS0 && s < holeS1;
      if (inHole) {
        // 断成前后两截
        const zF1 = depthRoof / 2, zF2 = (holeZFront - midZ) + 0.6, zB1 = (holeZBack - midZ) - 0.6, zB2 = -depthRoof / 2;
        box(roofGroup, 0.15, 0.2, zF1 - zF2, rafterMat, sx * px, py, midZ + (zF1 + zF2) / 2, { cast: true });
        box(roofGroup, 0.15, 0.2, zB1 - zB2, rafterMat, sx * px, py, midZ + (zB1 + zB2) / 2, { cast: true });
      } else {
        box(roofGroup, 0.15, 0.2, depthRoof, rafterMat, sx * px, py, midZ, { cast: true });
      }
    }
  }
  for (let z = frontZ - 1.2; z >= backZ + 1.2; z -= 2.3) {
    // 左右坡斜椽
    beamBetween(roofGroup, -halfW, height - 0.18, 0, ridgeY - 0.16, 0.16, 0.13, rafterMat, z);
    const inHole = z < holeZFront && z > holeZBack;
    if (!inHole) {
      beamBetween(roofGroup, 0, ridgeY - 0.16, halfW, height - 0.18, 0.16, 0.13, rafterMat, z);
    } else {
      // 洞边短椽
      beamBetween(roofGroup, 0, ridgeY - 0.16, 2.1, ridgeY - 0.46, 0.15, 0.12, rafterMat, z);
      beamBetween(roofGroup, 8.9, height + 0.15, halfW, height - 0.18, 0.15, 0.12, rafterMat, z);
    }
  }

  // 屋脊主梁 + 纵向檩条
  const ridgeMat = std({ color: 0xb98754, map: cloneRepeat(T.wood, 14, 1), roughness: 0.86 });
  box(roofGroup, 0.34, 0.42, depthRoof, ridgeMat, 0, ridgeY - 0.32, midZ, { cast: true });
  for (const sx of [-1, 1]) {
    beamBetween(roofGroup, sx * halfW * 0.5, height + (ridgeY - height) * 0.5 - 0.34, sx * halfW * 0.5 + 0.02, height + (ridgeY - height) * 0.5 - 0.34, 0.22, depthRoof, ridgeMat, midZ, { cast: true });
  }
  // 木桁架（人字屋架 + 钢拉杆 + 节点铁板）
  const trussZ = [6.0, 0.4, -5.2, -10.8, -16.4, -22.0, -27.6, -33.2];
  for (const z of trussZ) {
    const broken = z < holeZFront + 0.5 && z > holeZBack - 0.5;
    // 下弦
    box(roofGroup, halfW * 2 + 0.8, 0.46, 0.40, M.wood, 0, height - 0.16, z, { cast: true });
    // 中央王柱
    box(roofGroup, 0.36, ridgeY - height - 0.2, 0.34, M.wood, 0, (height + ridgeY) / 2 - 0.12, z, { cast: true });
    // 主椽（左整 / 右可能断）
    beamBetween(roofGroup, -halfW - 0.1, height + 0.02, 0, ridgeY - 0.10, 0.34, 0.32, M.wood, z);
    if (!broken) {
      beamBetween(roofGroup, 0, ridgeY - 0.10, halfW + 0.1, height + 0.02, 0.34, 0.32, M.wood, z);
    } else {
      beamBetween(roofGroup, 0.25, ridgeY - 0.12, 1.9, ridgeY - 0.47, 0.26, 0.26, M.wood, z);
      beamBetween(roofGroup, 8.7, height + 0.70, halfW + 0.1, height + 0.02, 0.26, 0.26, M.wood, z);
      // 断口垂下碎木
      box(roofGroup, 0.12, 0.95, 0.2, M.wood, 2.05, ridgeY - 0.86, z, { rz: 0.28 + ((z * 13) % 5) * 0.06, cast: true });
    }
    // 后柱（在 +x=±3.5 处）
    box(roofGroup, 0.24, ridgeY - height - 1.0, 0.24, M.wood, -3.55, height + (ridgeY - height - 1.0) / 2, z, { cast: true });
    box(roofGroup, 0.24, ridgeY - height - 1.0, 0.24, M.wood, 3.55, height + (ridgeY - height - 1.0) / 2, z, { cast: true });
    // 斜撑
    beamBetween(roofGroup, -5.4, height - 0.02, -3.5, ridgeY - 0.95, 0.20, 0.22, M.wood, z);
    beamBetween(roofGroup, 5.4, height - 0.02, 3.5, ridgeY - 0.95, 0.20, 0.22, M.wood, z);
    // 钢制 X 斜撑（扁钢带，官方灰蓝色钢构）
    const strapMat = std({ color: 0x8b969d, roughness: 0.5, metalness: 0.45 });
    beamBetween(roofGroup, -3.5, height + 0.20, 3.3, ridgeY - 0.78, 0.17, 0.11, strapMat, z + 0.02);
    beamBetween(roofGroup, 3.5, height + 0.20, -3.3, ridgeY - 0.78, 0.17, 0.11, strapMat, z - 0.02);
    beamBetween(roofGroup, -3.55, height + 0.72, 3.55, height + 0.72, 0.13, 0.10, strapMat, z);
    // 节点铁板 + 螺栓
    const plateMat = M.steel;
    for (const [gx, gy, gw, gh] of [[-halfW + 0.55, height + 0.16, 0.72, 0.7], [halfW - 0.55, height + 0.16, 0.72, 0.7], [0, ridgeY - 0.42, 0.62, 0.78], [0, height - 0.12, 0.7, 0.62], [-3.55, height + 0.62, 0.5, 0.7], [3.55, height + 0.62, 0.5, 0.7]]) {
      box(roofGroup, gw, gh, 0.38, plateMat, gx, gy, z, { cast: false });
      for (const [dx, dy] of [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 6), M.iron);
        bolt.rotation.x = Math.PI / 2; bolt.position.set(gx + dx, gy + dy, z); roofGroup.add(bolt);
      }
    }
  }

  // 两侧钢轨灯架 + 吊挂配件
  for (const sx of [-1, 1]) {
    box(scene, 0.14, 0.18, len - 1.0, M.steel, sx * (halfW - 0.55), height - 1.45, midZ, { cast: false });
    box(scene, 0.10, 0.12, len - 1.0, M.steelDark, sx * (halfW - 0.55), height - 1.72, midZ, { cast: false });
    for (let z = 8; z > backZ + 0.8; z -= 5.6) {
      box(scene, 0.55, 0.34, 0.24, M.steelDark, sx * (halfW - 0.55), height - 1.42, z, { cast: false });
      box(scene, 0.12, 0.55, 0.10, M.steel, sx * (halfW - 0.55), height - 1.05, z, { cast: false });
      // 小射灯/轨道灯
      box(scene, 0.24, 0.18, 0.42, M.iron, sx * (halfW - 1.05), height - 1.62, z + 1.1, { cast: false });
    }
  }

  // ── 屋顶破洞垂藤（InstancedMesh 叶片） ──
  {
    const leafGeo = new THREE.PlaneGeometry(0.23, 0.36);
    const leafMat = new THREE.MeshStandardMaterial({ map: T.leaf, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, color: 0xffffff });
    const leafMat2 = new THREE.MeshStandardMaterial({ map: T.leaf, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, color: 0xb9d18a });
    const strands = [];
    const holeTopY = (x) => ridgeY - x * Math.tan(slopeA);
    // 破洞前缘
    for (const x of [2.6, 3.6, 4.9, 6.1, 7.3, 8.3]) strands.push({ x, y: holeTopY(x) - 0.18, z: holeZFront + 0.05, len: 1.3 + (x % 1.7) * 0.9, phase: x });
    // 破洞后缘
    for (const x of [3.1, 4.4, 5.8, 7.0, 8.1]) strands.push({ x, y: holeTopY(x) - 0.18, z: holeZBack - 0.05, len: 1.2 + (x % 1.3) * 0.9, phase: -x });
    // 破洞右缘
    for (const z of [-8.0, -12.0, -16.0, -20.0]) strands.push({ x: 8.45, y: holeTopY(8.45) - 0.15, z, len: 1.4 + ((-z) % 1.5) * 0.6, phase: z });
    // 右墙顶/屋架
    for (const z of [-5.5, -14.5, -22.0, -29.5]) strands.push({ x: halfW - 0.7, y: height + 0.2, z, len: 1.2 + ((-z) % 1.2) * 0.7, phase: z * 0.7 });
    // 中央屋架少量
    strands.push({ x: -1.2, y: height + 0.1, z: -18.2, len: 0.8, phase: 2 });
    // 破洞四角大簇
    for (const [vx, vz] of [[2.3, -5.0], [8.55, -5.2], [2.3, -22.9], [8.5, -22.9], [5.2, -5.0], [5.6, -22.9]]) {
      strands.push({ x: vx, y: holeTopY(vx) - 0.12, z: vz, len: 2.0 + (vx % 1.4), phase: vx + vz });
    }
    // 破洞前/后沿整排垂藤
    for (let i = 0; i < 8; i++) {
      const vx = 2.2 + i * 0.88;
      strands.push({ x: vx, y: holeTopY(vx) - 0.14, z: holeZFront + 0.02, len: 0.9 + ((i * 0.7) % 1.3), phase: i * 1.7 });
      if (i % 2 === 0) strands.push({ x: vx + 0.3, y: holeTopY(vx) - 0.14, z: holeZBack - 0.02, len: 1.0 + ((i * 0.5) % 1.2), phase: -i * 1.3 });
    }
    let totalLeaves = 0;
    const items = [];
    const r = rng(505);
    for (const st of strands) {
      const n = Math.max(6, Math.round(st.len / 0.115));
      totalLeaves += n;
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1);
        const sway = Math.sin(t * 3.2 + st.phase) * 0.16;
        items.push({
          pos: [st.x + sway + (r() - 0.5) * 0.16, st.y - st.len * t + (r() - 0.5) * 0.08, st.z + Math.cos(t * 2.4 + st.phase) * 0.12 + (r() - 0.5) * 0.18],
          rot: [(r() - 0.5) * 0.9, r() * Math.PI * 2, (r() - 0.5) * 1.1],
          sc: 0.75 + r() * 0.65,
        });
      }
    }
    const dummy = new THREE.Object3D();
    for (let m = 0; m < 2; m++) {
      const count = Math.ceil(totalLeaves / 2);
      const inst = new THREE.InstancedMesh(leafGeo, m ? leafMat2 : leafMat, count);
      inst.castShadow = false; inst.frustumCulled = false;
      let idx = 0;
      for (let i = m; i < items.length; i += 2) {
        const it = items[i];
        dummy.position.set(...it.pos); dummy.rotation.set(...it.rot); dummy.scale.setScalar(it.sc);
        dummy.updateMatrix(); inst.setMatrixAt(idx++, dummy.matrix);
      }
      inst.count = idx; inst.instanceMatrix.needsUpdate = true; scene.add(inst);
    }
  }

  // 破洞透下来的斜向光束（很淡的体积光）
  {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9c2, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, z, w, l, rot] of [[5.2, -12, 4.2, 14, -0.34], [6.5, -17, 3.0, 12, -0.34], [3.8, -8, 2.6, 11, -0.34]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, l), beamMat);
      p.position.set(x - 3.0, 5.0, z - 2.0); p.rotation.set(0.25, 0.25, rot);
      scene.add(p);
    }
  }

  // ── 吊挂计分板 ──
  const board = makeScoreboardCanvas();
  const boardGroup = new THREE.Group();
  const boardZ = -17.4, boardY = 5.45;
  boardGroup.position.set(0, boardY, boardZ);
  // 外框（圆角感用多层暗色金属盒）
  box(boardGroup, 6.62, 2.18, 0.28, M.steelDark, 0, 0, 0, { cast: true });
  box(boardGroup, 6.28, 1.86, 0.06, M.iron, 0, 0, 0.145, { cast: false });
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(6.18, 1.84), new THREE.MeshBasicMaterial({ map: board.tex }));
  boardFace.position.set(0, 0, 0.18); boardGroup.add(boardFace);
  // 四角螺栓 + 两侧竖灯条
  for (const [bx, by] of [[-3.06, 0.92], [3.06, 0.92], [-3.06, -0.92], [3.06, -0.92]]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 10), M.steel);
    bolt.rotation.x = Math.PI / 2; bolt.position.set(bx, by, 0.19); boardGroup.add(bolt);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.025), M.iron); slot.position.set(bx, by, 0.22); slot.rotation.z = bx > 0 ? 0.7 : -0.7; boardGroup.add(slot);
  }
  for (const sx of [-1, 1]) {
    box(boardGroup, 0.09, 1.28, 0.06, new THREE.MeshBasicMaterial({ color: 0xbdf2fb }), sx * 3.20, 0, 0.15, { cast: false });
    box(boardGroup, 0.14, 1.5, 0.10, M.steel, sx * 3.23, 0, 0.07, { cast: false });
  }
  // 吊杆
  for (const sx of [-2.55, 2.55]) {
    const rodTop = height - 0.1, rodBot = boardY + 1.06;
    box(boardGroup, 0.11, rodTop - rodBot, 0.11, M.steel, sx, (rodTop + rodBot) / 2 - boardY, 0, { cast: true });
    box(boardGroup, 0.36, 0.18, 0.34, M.steelDark, sx, 1.16, 0, { cast: false });
  }
  scene.add(boardGroup);
  // 计分板背后电缆 + 墙面电箱
  const pipeMat = std({ color: 0x5d6872, roughness: 0.55, metalness: 0.45 });
  box(scene, 1.55, 1.45, 0.26, pipeMat, 5.9, 6.32, backZ + 0.18, { cast: true });
  box(scene, 1.15, 0.95, 0.12, M.steelDark, 5.9, 6.35, backZ + 0.34, { cast: false });
  box(scene, 0.09, 3.2, 0.09, pipeMat, 5.25, 4.15, backZ + 0.16, { cast: false });
  box(scene, 0.5, 0.36, 0.14, M.steel, 3.9, 3.3, backZ + 0.18, { cast: false });
  cable(scene, [[-1.9, boardY - 0.9, boardZ], [-2.15, boardY - 1.45, boardZ - 0.4], [-2.8, boardY - 1.25, -21], [-3.5, 4.9, backZ + 0.55], [-3.9, 5.6, backZ + 0.25]], 0.045);
  cable(scene, [[1.9, boardY - 0.9, boardZ], [2.2, boardY - 1.5, boardZ - 0.5], [2.75, boardY - 1.05, -21.5], [3.5, 4.8, backZ + 0.8], [4.9, 5.5, backZ + 0.3]], 0.045);
  cable(scene, [[2.1, boardY - 0.9, boardZ], [2.35, boardY - 1.2, -19.5], [3.3, 5.0, -20.8], [4.8, 6.05, backZ + 0.35]], 0.04);
  // 屋架间横跨电缆
  cable(scene, [[-halfW + 0.8, height - 0.9, -6.2], [-4, height - 1.7, -9], [2, height - 1.55, -12], [7, height - 0.8, -16.4]], 0.035);
  cable(scene, [[-halfW + 0.8, height - 0.9, -19.0], [-3, height - 1.8, -22], [3, height - 1.35, -25], [9, height - 0.7, -29.0]], 0.032);

  // ── 右侧夹层 + 波纹铁棚 + 木楼梯 + 下方杂物区 ──
  {
    const MZ0 = -15.2, MZ1 = backZ + 0.35, MLEN = MZ0 - MZ1, MZC = (MZ0 + MZ1) / 2;
    // 夹层下的暗区（视觉纵深）
    box(scene, 0.12, 4.0, MLEN, new THREE.MeshStandardMaterial({ color: 0x5c5044, roughness: 0.96 }), halfW - 0.18, 2.0, MZC, { cast: false });
    // 夹层下石墙板与壁柱（让暗区有层次）
    for (const boxZ of [-17.5, -22.3, -27.5, -32.7]) {
      box(scene, 0.22, 3.9, 0.62, M.stoneDark, halfW - 0.32, 1.98, boxZ, { cast: false });
      box(scene, 0.18, 0.16, 0.72, M.woodDark, halfW - 0.30, 3.86, boxZ, { cast: false });
    }
    box(scene, 0.08, 0.34, MLEN - 3.0, std({ color: 0x6d6052, roughness: 0.95 }), halfW - 0.26, 0.45, MZC, { cast: false });
    // 夹层木地板
    const deckMat = std({ map: cloneRepeat(T.plank, 5, 1.5), color: 0xb28a5c, roughness: 0.9 });
    box(scene, 3.85, 0.18, MLEN, deckMat, 11.55, 4.12, MZC, { cast: true });
    box(scene, 0.14, 0.42, MLEN, M.woodDark, 9.62, 3.98, MZC, { cast: true });
    // 支撑木柱（避开楼梯口）
    for (const z of [-15.8, -19.5, -24.0, -31.2, -34.4]) {
      box(scene, 0.64, 0.45, 0.64, M.stone, 9.64, 0.225, z, { cast: true });
      box(scene, 0.34, 4.0, 0.34, M.wood, 9.64, 2.0, z, { cast: true });
      if (z < -20) beamBetween(scene, 9.7, 3.5, 9.95, 4.05, 0.2, 0.22, M.woodDark, z + 0.35);
    }
    // 栏杆（楼梯口 z -29.35..-27.85 留空）
    const railSpans = [[MZ1 + 0.12, -29.4], [-27.8, MZ0 - 0.1]];
    for (const [z0, z1] of railSpans) {
      box(scene, 0.10, 0.10, z1 - z0, M.woodDark, 9.64, 5.08, (z0 + z1) / 2, { cast: true });
      box(scene, 0.07, 0.07, z1 - z0, M.wood, 9.64, 4.62, (z0 + z1) / 2, { cast: false });
      for (let z = z0; z <= z1 + 0.01; z += 0.42) {
        box(scene, 0.055, 0.94, 0.055, M.wood, 9.64, 4.60, z, { cast: false });
      }
      for (let z = z0; z <= z1 + 0.01; z += 2.1) {
        box(scene, 0.14, 1.14, 0.14, M.woodDark, 9.64, 4.60, z, { cast: true });
      }
    }
    // 波纹铁皮棚屋（夹层上方靠右墙，随新纵深从 z≈-19.6 延伸到后墙）
    const corrMat = std({ map: cloneRepeat(T.corrugated, 6, 2), roughness: 0.68, metalness: 0.22, color: 0xe2e4dd });
    const corrSide = std({ map: cloneRepeat(T.corrugated, 1.2, 2), roughness: 0.68, metalness: 0.22, color: 0xd6d8d0 });
    const shedZC = -27.35, shedD = 15.6;
    box(scene, 0.14, 4.55, shedD, corrMat, 11.72, 6.38, shedZC, { cast: true }); // 面向 -X 的立面
    box(scene, 3.8, 0.16, shedD + 0.2, corrSide, 11.58, 8.54, shedZC, { rx: 0, cast: true }); // 顶
    box(scene, 2.95, 0.10, shedD + 0.4, std({ map: cloneRepeat(T.corrugated, 4, 1.2), roughness: 0.6, metalness: 0.35, color: 0xaeb5b6 }), 10.45, 8.24, shedZC + 0.1, { rz: 0.26, cast: true }); // 雨棚
    // 铁棚格子窗（朝 -X，三扇工业格窗）
    const shedGlass = new THREE.MeshStandardMaterial({ color: 0x8ea4ae, roughness: 0.32, metalness: 0.2, emissive: 0x2a3c46, emissiveIntensity: 0.6 });
    const shedWin = (zc, wz, wy, hh) => {
      box(scene, 0.09, hh + 0.2, wz + 0.2, M.woodDark, 11.64, wy, zc, { cast: true });
      box(scene, 0.05, hh, wz, shedGlass, 11.59, wy, zc, { cast: false });
      const nc = Math.round(wz / 0.42), nr = Math.round(hh / 0.34);
      for (let i = 0; i <= nc; i++) box(scene, 0.035, hh + 0.04, 0.05, M.woodDark, 11.55, wy, zc - wz / 2 + i * wz / nc, { cast: false });
      for (let j = 0; j <= nr; j++) box(scene, 0.035, 0.05, wz + 0.04, M.woodDark, 11.55, wy - hh / 2 + j * hh / nr, zc, { cast: false });
    };
    shedWin(-30.6, 3.8, 6.66, 2.0);
    shedWin(-34.0, 2.0, 6.66, 1.65);
    shedWin(-22.4, 2.8, 6.86, 1.35);
    // 雨棚下的长木柱
    for (const z of [-20.6, -25.2, -29.9, -34.4]) {
      box(scene, 0.22, 3.85, 0.22, M.wood, 9.72, 6.0, z, { cast: true });
      box(scene, 0.32, 0.24, 0.32, M.steelDark, 9.72, 7.95, z, { cast: false });
    }
    // 棚屋檐下横梁
    box(scene, 0.16, 0.22, shedD + 0.2, M.woodDark, 9.58, 7.88, shedZC, { cast: true });

    // 木楼梯（从地面 x=6.55 升到夹层 x=9.55，z=-28.6）
    const stepMat = std({ map: cloneRepeat(T.plank, 1, 1), color: 0xb08a5d, roughness: 0.9 });
    const stairZ = -28.6, stairW = 1.64;
    const nStep = 13, run = 3.0 / nStep, rise = 4.12 / nStep;
    for (let i = 0; i < nStep; i++) {
      const x = 6.55 + (i + 0.5) * run, y = (i + 1) * rise;
      box(scene, run + 0.04, 0.085, stairW, stepMat, x, y - 0.043, stairZ, { cast: true });
      // 竖板
      box(scene, 0.04, rise, stairW, M.woodDark, x - run / 2, y - rise / 2, stairZ, { cast: false });
      // 两侧斜梁扶手立柱
      if (i % 2 === 0 || i === nStep - 1) {
        for (const dz of [-stairW / 2 - 0.03, stairW / 2 + 0.03]) {
          box(scene, 0.09, 1.05, 0.09, M.woodDark, x, y + 0.5, stairZ + dz, { cast: true });
        }
      }
    }
    for (const dz of [-stairW / 2 - 0.03, stairW / 2 + 0.03]) {
      beamBetween(scene, 6.45, 0.2, 9.6, 3.9, 0.20, 0.12, M.woodDark, stairZ + dz);
      beamBetween(scene, 6.5, 1.15, 9.6, 5.02, 0.10, 0.10, M.woodDark, stairZ + dz);
    }
    // 楼梯下与夹层下杂物：木箱、桶、红罐、木板
    const placeCrate = (x, z, w, h, d, ry = 0, detail = false, y = 0) => {
      const c = createCrate(w, h, d, { plank: M.plankH, woodDark: M.woodDark }, detail);
      c.position.set(x, y, z); c.rotation.y = ry; scene.add(c); return c;
    };
    placeCrate(12.2, -18.2, 1.05, 0.95, 1.05, 0.08, false);
    placeCrate(12.25, -18.3, 0.88, 0.8, 0.9, -0.12, false, 0.99);
    placeCrate(11.2, -21.4, 1.1, 1.0, 1.1, -0.1, true);
    placeCrate(12.35, -22.2, 1.0, 0.85, 1.0, 0.16, false);
    placeCrate(11.5, -33.2, 1.15, 1.0, 1.05, 0.05, true);
    placeCrate(12.55, -34.5, 1.0, 0.9, 1.0, -0.1, false, 0);
    placeCrate(12.35, -31.5, 1.0, 0.85, 1.0, 0.12, false);
    placeCrate(7.2, -31.6, 0.9, 0.8, 0.9, 0.2, false);
    placeCrate(8.2, -31.4, 0.7, 0.62, 0.72, -0.18, false, 0.8);
    const barrel1 = createBarrel(M); barrel1.position.set(12.35, 0, -25.0); scene.add(barrel1);
    const barrel2 = createBarrel(M); barrel2.position.set(12.25, 0, -30.4); scene.add(barrel2);
    const barrel3 = createBarrel(M); barrel3.position.set(11.05, 0, -26.0); barrel3.scale.setScalar(0.92); scene.add(barrel3);
    box(scene, 0.42, 0.62, 0.42, M.red, 10.5, 0.31, -20.5, { ry: 0.2, cast: true });
    box(scene, 0.46, 0.08, 0.46, M.steelDark, 10.5, 0.66, -20.5, { ry: 0.2, cast: false });
    // 夹层下更多木箱堆、木架与杂物（暗区丰富度）
    placeCrate(11.6, -16.3, 1.0, 0.9, 1.0, 0.08, false);
    placeCrate(12.55, -16.5, 0.9, 0.8, 0.9, -0.1, false, 0);
    placeCrate(11.95, -19.0, 0.85, 0.75, 0.85, 0.2, false);
    placeCrate(12.4, -27.6, 0.95, 0.9, 0.95, 0.06, false);
    placeCrate(11.5, -28.0, 0.8, 0.7, 0.82, -0.14, false, 0);
    placeCrate(11.55, -34.3, 0.95, 0.85, 0.9, 0.1, false);
    placeCrate(12.45, -32.7, 0.95, 0.85, 0.9, -0.08, false);
    placeCrate(12.45, -32.7, 0.72, 0.62, 0.7, 0.18, false, 0.87);
    placeCrate(10.9, -33.6, 0.95, 0.9, 0.95, 0.04, false);
    // 木架（两层搁板 + 小件）
    for (const [sx0, sz0] of [[11.85, -23.4], [11.9, -28.3]]) {
      box(scene, 0.55, 0.08, 2.1, M.plankH, sx0, 1.35, sz0, { cast: true });
      box(scene, 0.55, 0.08, 2.1, M.plankH, sx0, 2.3, sz0, { cast: true });
      for (const dz of [-0.95, 0.95]) box(scene, 0.10, 2.5, 0.10, M.woodDark, sx0, 1.25, sz0 + dz, { cast: true });
      box(scene, 0.42, 0.34, 0.5, M.olive, sx0, 1.57, sz0 - 0.45, { cast: true });
      box(scene, 0.38, 0.28, 0.42, M.oliveDark, sx0, 1.54, sz0 + 0.35, { cast: true });
      box(scene, 0.34, 0.3, 0.36, M.red, sx0, 2.50, sz0 + 0.2, { cast: true });
    }
    // 红罐集中
    box(scene, 0.36, 0.54, 0.36, M.red, 11.9, 0.27, -24.8, { ry: 0.2, cast: true });
    box(scene, 0.36, 0.54, 0.36, M.red, 11.65, 0.27, -25.35, { ry: -0.1, cast: true });
    box(scene, 0.38, 0.07, 0.38, M.steelDark, 11.9, 0.57, -24.8, { ry: 0.2, cast: false });
    // 斜靠旧木板
    for (let i = 0; i < 4; i++) {
      box(scene, 0.18, 2.4 + i * 0.18, 0.08, i % 2 ? M.wood : M.woodLight, 12.62 - i * 0.26, 1.2, -27.4 - i * 0.12, { rz: 0.1 + i * 0.01, rx: -0.1, cast: true });
    }
  }

  // ── 左侧木箱堆 / 木板 / 托盘 / 斜坡 ──
  const placeCrateL = (x, z, w, h, d, ry = 0, detail = true, y = 0) => {
    const c = createCrate(w, h, d, { plank: M.plankH, woodDark: M.woodDark }, detail);
    c.position.set(x, y, z); c.rotation.y = ry; scene.add(c); return c;
  };
  // 左后角箱堆
  placeCrateL(-11.7, -34.1, 1.3, 1.15, 1.15, 0.06, true);
  placeCrateL(-10.2, -34.3, 1.0, 0.95, 1.0, -0.12, false);
  placeCrateL(-11.6, -34.15, 0.95, 0.85, 0.92, -0.06, false, 1.17);
  placeCrateL(-12.25, -32.3, 1.0, 0.9, 1.05, 0.14, true);
  placeCrateL(-11.2, -32.4, 0.85, 0.7, 0.8, 0.3, false, 0.94);
  placeCrateL(-10.35, -32.5, 1.0, 0.9, 1.0, -0.08, true);
  // 左中箱堆（靠墙，靶区左侧留空）
  placeCrateL(-12.2, -20.5, 1.25, 1.1, 1.15, 0.04, true);
  placeCrateL(-11.0, -21.0, 0.95, 0.85, 0.95, -0.14, false);
  placeCrateL(-12.15, -18.6, 1.05, 0.9, 1.0, -0.06, false, 1.02);
  // 左前（靠近玩家左前方视野内）
  placeCrateL(-12.0, -7.0, 1.3, 1.15, 1.15, 0.05, true);
  placeCrateL(-10.9, -7.2, 0.95, 0.9, 0.95, 0.22, false);
  placeCrateL(-12.0, -7.05, 0.92, 0.85, 0.9, -0.1, false, 1.17);
  placeCrateL(-12.15, -4.9, 1.05, 0.95, 1.0, -0.08, true);
  placeCrateL(-10.5, -11.5, 0.9, 0.8, 0.9, 0.18, false);
  // 左侧斜靠木板（官方左墙斜靠的木板）
  for (let i = 0; i < 3; i++) {
    box(scene, 0.16, 2.2 + i * 0.22, 0.06, i === 1 ? M.wood : M.woodLight, -12.9, 1.12 + i * 0.05, -9.4 - i * 0.38, { rx: 0.05, rz: 0.16, cast: true });
  }
  box(scene, 2.2, 1.8, 0.1, patchMatB, -12.55, 0.94, -8.9, { ry: 0.35, rx: 0.12, cast: true });
  // 左墙木制装卸台（矮平台 + 堆叠木箱，对照官方左墙）
  {
    const px = -12.15, pz0 = -8.4, pz1 = -13.4, pLen = pz0 - pz1, pz = (pz0 + pz1) / 2;
    box(scene, 1.75, 0.16, pLen, M.plankH, px, 0.62, pz, { cast: true });
    box(scene, 1.55, 0.12, pLen - 0.4, M.woodDark, px, 0.48, pz, { cast: false });
    for (const lz of [pz0 - 0.35, pz + 0.2, pz1 + 0.35]) {
      for (const lx of [-12.85, -11.45]) box(scene, 0.16, 0.56, 0.16, M.woodDark, lx, 0.28, lz, { cast: true });
    }
    // 斜跳板（朝右前方）
    box(scene, 1.55, 0.10, 0.9, M.plankH, -11.1, 0.34, -8.8, { rz: -0.36, ry: 0.12, cast: true });
    placeCrateL(-12.15, -9.55, 1.08, 0.92, 1.0, 0.05, true, 0.70);
    placeCrateL(-12.25, -11.15, 1.0, 0.86, 0.98, -0.07, true, 0.70);
    placeCrateL(-12.1, -12.65, 0.95, 0.82, 0.92, 0.12, false, 0.70);
    placeCrateL(-12.15, -9.6, 0.82, 0.72, 0.82, -0.12, false, 1.62);
    placeCrateL(-12.15, -11.5, 0.75, 0.62, 0.78, 0.16, false, 1.56);
  }
  // 左前倒放木托盘与矮板
  box(scene, 1.9, 0.12, 1.2, M.plankH, -8.3, 0.12, -3.0, { ry: 0.2, cast: true });
  box(scene, 1.5, 0.1, 0.9, M.plank, -8.5, 0.26, -3.15, { ry: -0.1, cast: true });
  // 后墙脚木板/托盘
  box(scene, 1.5, 1.1, 0.12, patchMatB, 7.7, 0.6, backZ + 0.35, { rx: -0.14, rz: 0.04, cast: true });
  box(scene, 1.2, 0.85, 0.12, M.wood, 8.7, 0.45, backZ + 0.32, { rx: -0.08, rz: -0.07, cast: true });
  // 左墙下方斜木板/长凳/工作台
  const benchMat = M.plankH;
  placeCrateL(-12.2, -12.9, 1.1, 0.9, 1.0, 0.06, true);
  box(scene, 2.1, 0.12, 0.65, benchMat, -12.1, 1.02, -10.9, { cast: true, ry: 0.08 });
  box(scene, 0.12, 0.98, 0.12, M.woodDark, -12.85, 0.5, -10.7, { cast: true });
  box(scene, 0.12, 0.98, 0.12, M.woodDark, -11.3, 0.5, -11.05, { cast: true });

  // ── 玩家位：斜置深蓝控制台 + 侧翼台面 + 灯条 + 军绿弹药箱 + 弹壳 + 沙袋 ──
  {
    const consoleTex = makeConsoleTexture();
    const cg = new THREE.Group(); scene.add(cg);

    // 斜置主屏组（屏幕法线朝上+朝玩家；整体倾斜 -0.68rad）
    const sg = new THREE.Group(); sg.position.set(0, 0.76, 4.58); sg.rotation.x = -0.70; cg.add(sg);
    box(sg, 2.08, 1.11, 0.11, M.navy, 0, 0, -0.015, { cast: false });          // 深蓝外壳（在屏幕后方）
    box(sg, 1.94, 0.98, 0.05, M.navyDark, 0, 0, 0.045, { cast: false });     // 内衬
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.93), new THREE.MeshBasicMaterial({ map: consoleTex }));
    screen.position.set(0, 0, 0.085); sg.add(screen);
    // 屏幕上下包边（很薄）
    box(sg, 2.08, 0.05, 0.13, M.navyDark, 0, 0.56, 0.02, { cast: false });
    box(sg, 2.08, 0.05, 0.13, M.navyDark, 0, -0.56, 0.02, { cast: false });
    box(sg, 2.0, 0.64, 0.58, M.navyDark, 0, -0.08, -0.40, { cast: true }); // 背部箱体
    // 底座
    box(cg, 2.05, 0.30, 0.70, M.navyDark, 0, 0.15, 4.20, { cast: true });
    box(cg, 2.15, 0.09, 0.78, M.navy, 0, 0.32, 4.22, { cast: false });
    // 控制台两侧的白色竖灯条（细长，不抢画面）
    for (const sx of [-1, 1]) {
      box(cg, 0.15, 0.60, 0.15, M.navyDark, sx * 1.16, 0.72, 4.52, { cast: false });
      box(cg, 0.048, 0.42, 0.035, new THREE.MeshBasicMaterial({ color: 0xfff9ea }), sx * 1.16, 0.72, 4.62, { cast: false });
      box(cg, 0.08, 0.50, 0.02, M.navy, sx * 1.16, 0.72, 4.605, { cast: false });
    }

    // 左右侧翼：较矮的深蓝挡板 + 木台面 + 格栅（不遮挡靶道视线）
    for (const sx of [-1, 1]) {
      box(cg, 2.42, 0.62, 0.42, M.navy, sx * 3.02, 0.31, 4.90, { cast: true });
      box(cg, 2.50, 0.085, 0.54, M.woodDark, sx * 3.02, 0.665, 4.88, { cast: true });
      for (let i = 0; i < 3; i++) {
        box(cg, 0.60, 0.28, 0.04, M.navyDark, sx * (2.18 + i * 0.78), 0.34, 5.11, { cast: false });
      }
      // 侧翼外端箱体 + 台面延伸
      box(cg, 0.92, 0.60, 0.56, M.navyDark, sx * 4.60, 0.30, 5.06, { cast: true });
      box(cg, 1.02, 0.095, 0.64, M.woodDark, sx * 4.60, 0.655, 5.04, { cast: true });
      box(cg, 0.10, 0.13, 0.66, M.woodDark, sx * 4.10, 0.645, 5.04, { cast: false });
    }
    // 中央控制台前的窄台沿（低矮不挡屏）
    box(cg, 1.55, 0.07, 0.20, M.navyDark, 0, 0.29, 5.10, { cast: true });
    box(cg, 1.25, 0.22, 0.09, M.navyDark, 0, 0.16, 5.14, { cast: true });

    // 军绿色弹药箱（台面 + 左右地台）
    const ammoMat = { olive: M.olive, oliveDark: M.oliveDark, latch: M.latch, latchGold: M.latchGold };
    const abDefs = [
      [-2.95, 0.71, 4.64, 0.14, 0.54, 0.30, 0.38],
      [-4.15, 0.71, 4.72, -0.20, 0.58, 0.32, 0.40],
      [3.10, 0.71, 4.66, -0.16, 0.56, 0.32, 0.40],
      [4.30, 0.71, 4.74, 0.22, 0.50, 0.30, 0.36],
      [-3.55, 0.02, 5.72, 0.26, 0.62, 0.36, 0.42],
      [-4.45, 0.02, 5.98, -0.22, 0.56, 0.34, 0.40],
      [-2.62, 0.02, 5.94, 0.42, 0.50, 0.30, 0.36],
      [3.45, 0.02, 5.86, -0.3, 0.56, 0.34, 0.40],
      [4.55, 0.02, 5.76, 0.24, 0.52, 0.32, 0.38],
    ];
    for (const [x, y, z, ry, w, h, d] of abDefs) {
      const a = createAmmoBox(w, h, d, ammoMat); a.position.set(x, y, z); a.rotation.y = ry; scene.add(a);
    }

    // 散落弹壳（平台 + 台面）
    const casingGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.052, 6);
    const casingMat = new THREE.MeshStandardMaterial({ color: 0xb98d3f, metalness: 0.85, roughness: 0.32 });
    const casings = new THREE.InstancedMesh(casingGeo, casingMat, 30);
    const cr = rng(909), d4 = new THREE.Object3D();
    for (let i = 0; i < 30; i++) {
      const zone = i < 16 ? 0 : i < 24 ? 1 : 2;
      const px = zone === 0 ? -2.4 + cr() * 4.8 : zone === 1 ? -2.7 - cr() * 1.3 : 2.0 + cr() * 1.5;
      const pz = zone === 0 ? 5.35 + cr() * 1.5 : 4.75;
      const py = zone === 0 ? 0.035 : 0.715;
      d4.position.set(px, py, pz); d4.rotation.set(Math.PI / 2, 0, cr() * Math.PI);
      d4.updateMatrix(); casings.setMatrixAt(i, d4.matrix);
    }
    scene.add(casings);

    // 沙袋堆（左右各一堆：贴着控制台两侧，向画面左下/右下角升高）
    const bagGeo = new THREE.CapsuleGeometry(0.205, 0.5, 4, 8);
    bagGeo.rotateZ(Math.PI / 2);
    const bagR = rng(707);
    for (const sx of [-1, 1]) {
      const rows = [
        { z: 5.22, layers: 2, cols: 6, x0: 2.10 },
        { z: 5.82, layers: 3, cols: 6, x0: 2.18 },
        { z: 6.40, layers: 4, cols: 5, x0: 2.30 },
      ];
      for (const row of rows) {
        for (let xi = 0; xi < row.cols; xi++) {
          const bx = sx * (row.x0 + xi * 0.74) + (bagR() - 0.5) * 0.08;
          for (let ly = 0; ly < Math.min(row.layers, 4); ly++) {
            if (ly > 0 && xi % 2 === (ly % 2)) continue;
            const by = 0.18 + ly * 0.255 + (bagR() - 0.5) * 0.02;
            const bag = new THREE.Mesh(bagGeo, M.sandbag);
            bag.position.set(bx + (ly % 2 ? 0.20 : 0), by, row.z + (bagR() - 0.5) * 0.08);
            bag.rotation.y = (bagR() - 0.5) * 0.22 + (ly % 2 ? 0.05 : -0.04);
            bag.scale.set(0.98 + bagR() * 0.1, 0.68 + bagR() * 0.09, 1.04);
            bag.castShadow = true; bag.receiveShadow = true;
            scene.add(bag);
          }
        }
      }
    }
    // 沙袋上搭着的弹药箱/木箱
    const sandCrate = createAmmoBox(0.62, 0.38, 0.46, ammoMat); sandCrate.position.set(-6.55, 0.78, 5.3); sandCrate.rotation.set(0, 0.3, 0.08); scene.add(sandCrate);
    const sandCrate2 = createCrate(0.78, 0.58, 0.6, { plank: M.plankH, woodDark: M.woodDark }, false); sandCrate2.position.set(6.4, 0.76, 5.3); sandCrate2.rotation.y = -0.22; scene.add(sandCrate2);
  }

  // ── 碰撞世界 ──
  const colliders = [
    { minX: -halfW, maxX: halfW, minY: -1, maxY: 0, minZ: backZ, maxZ: frontZ, tag: 'floor' },
    { minX: -halfW - 1, maxX: -halfW, minY: 0, maxY: height + 3, minZ: backZ - 1, maxZ: frontZ + 1, tag: 'wall' },
    { minX: halfW, maxX: halfW + 1, minY: 0, maxY: height + 3, minZ: backZ - 1, maxZ: frontZ + 1, tag: 'wall' },
    { minX: -halfW, maxX: halfW, minY: 0, maxY: height + 3, minZ: backZ - 1, maxZ: backZ, tag: 'wall' },
    { minX: -halfW, maxX: halfW, minY: 0, maxY: height + 3, minZ: frontZ, maxZ: frontZ + 1, tag: 'wall' },
    // 控制台底座（不挡 W 前进 0.45s 的散布测试：maxZ=4.9）
    { minX: -1.5, maxX: 1.5, minY: 0, maxY: 1.15, minZ: 3.7, maxZ: 4.92, tag: 'prop' },
  ];
  return {
    world: createWorld(colliders),
    scene,
    scoreboard: { set: board.set },
  };
}

// ─────────── 训练假人（灰黑机械骨架人形 + 红色发光面罩/肩甲/胸口核心/前臂，对照官方参考精修） ───────────
export function buildDummyMesh(def) {
  const root = new THREE.Group();
  root.position.set(def.x, 0, def.z);
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x515963, roughness: 0.48, metalness: 0.34 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22272e, roughness: 0.58, metalness: 0.32 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xc6cbd1, roughness: 0.4, metalness: 0.32 });
  const targetMat = new THREE.MeshStandardMaterial({ color: 0xd8372f, roughness: 0.42, metalness: 0.15, emissive: 0x6a100c, emissiveIntensity: 1.0 });
  const targetDim = new THREE.MeshStandardMaterial({ color: 0xa42a25, roughness: 0.48, metalness: 0.2, emissive: 0x420a08, emissiveIntensity: 0.9 });
  const glowMats = [armorMat, targetMat];
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 8);
  const S = (r) => new THREE.SphereGeometry(r, 9, 7);
  // ── 双腿（修长深灰机械腿 + 红色膝甲 + 银灰踝箍 + 战靴）──
  for (const sx of [-1, 1]) {
    add(S(0.078), darkMat, sx * 0.145, 0.845, 0);                      // 髋关节
    add(C(0.066, 0.25), darkMat, sx * 0.125, 0.65, 0, 0, 0, sx * 0.015); // 大腿
    add(B(0.095, 0.20, 0.055), armorMat, sx * 0.125, 0.65, 0.052, 0.04); // 大腿前甲
    add(B(0.05, 0.14, 0.04), targetDim, sx * 0.168, 0.65, 0.012);      // 腿侧红条
    add(S(0.062), darkMat, sx * 0.13, 0.445, 0.008);                   // 膝关节
    add(B(0.082, 0.075, 0.04), targetMat, sx * 0.13, 0.445, 0.068);    // 红色膝甲
    add(C(0.051, 0.25), armorMat, sx * 0.13, 0.245, 0.0);              // 小腿
    add(B(0.06, 0.20, 0.03), darkMat, sx * 0.13, 0.25, -0.052);        // 小腿后侧
    add(B(0.088, 0.042, 0.10), silverMat, sx * 0.13, 0.105, 0.005);    // 踝箍
    add(B(0.105, 0.085, 0.25), darkMat, sx * 0.13, 0.045, 0.045);      // 战靴
    add(B(0.09, 0.035, 0.08), armorMat, sx * 0.13, 0.085, 0.125);      // 靴面甲
  }
  // ── 骨盆 / 腰（收窄的机械腰身）──
  add(B(0.27, 0.13, 0.18), darkMat, 0, 0.90, 0);
  add(B(0.085, 0.15, 0.20), armorMat, 0, 0.885, 0);
  add(B(0.20, 0.11, 0.155), darkMat, 0, 1.00, 0);
  add(B(0.075, 0.026, 0.02), targetDim, 0, 1.005, 0.085);
  add(B(0.21, 0.03, 0.17), silverMat, 0, 0.935, 0);
  // ── 躯干 / 胸甲 + 胸口红色核心 ──
  add(B(0.25, 0.17, 0.175), armorMat, 0, 1.10, 0);
  add(B(0.085, 0.035, 0.02), targetMat, 0, 1.20, 0.092);
  add(B(0.39, 0.25, 0.22), armorMat, 0, 1.335, 0);
  add(B(0.33, 0.09, 0.235), darkMat, 0, 1.45, 0);
  add(B(0.26, 0.20, 0.09), darkMat, 0, 1.34, -0.13);
  // 胸口核心
  add(new THREE.CylinderGeometry(0.058, 0.058, 0.045, 14), targetMat, 0, 1.355, 0.112, Math.PI / 2);
  add(new THREE.TorusGeometry(0.07, 0.017, 6, 16), darkMat, 0, 1.355, 0.115);
  add(B(0.15, 0.022, 0.03), darkMat, 0, 1.245, 0.115);
  // ── 肩甲 / 双臂（红色发光肩甲 + 红色前臂板）──
  for (const sx of [-1, 1]) {
    add(S(0.098), targetMat, sx * 0.265, 1.465, 0, 0, 0, sx * 0.12);
    add(B(0.115, 0.155, 0.205), targetMat, sx * 0.305, 1.44, 0, 0, 0, sx * 0.34);
    add(B(0.065, 0.055, 0.215), darkMat, sx * 0.255, 1.515, 0, 0, 0, sx * 0.34);
    add(C(0.045, 0.19), darkMat, sx * 0.33, 1.27, 0, 0, 0, sx * 0.05);
    add(S(0.052), darkMat, sx * 0.338, 1.125, 0.008);
    add(C(0.047, 0.19), armorMat, sx * 0.345, 0.995, 0.022, 0.10, 0, sx * -0.03);
    add(B(0.045, 0.155, 0.072), targetMat, sx * 0.388, 1.00, 0.018, 0.10, 0, sx * -0.03);
    add(B(0.072, 0.095, 0.08), darkMat, sx * 0.345, 0.83, 0.045);
  }
  // ── 颈 / 头（灰黑头盔 + 银灰顶箍 + 大块红色发光面罩）──
  add(new THREE.CylinderGeometry(0.042, 0.05, 0.09, 8), darkMat, 0, 1.56, 0);
  add(B(0.19, 0.225, 0.20), darkMat, 0, 1.70, -0.005);
  add(B(0.20, 0.052, 0.215), silverMat, 0, 1.805, -0.002);
  add(B(0.145, 0.11, 0.032), targetMat, 0, 1.70, 0.105);
  add(B(0.19, 0.04, 0.045), darkMat, 0, 1.775, 0.10);
  add(B(0.10, 0.04, 0.04), silverMat, 0, 1.622, 0.10);
  for (const sx of [-1, 1]) {
    add(B(0.035, 0.095, 0.085), armorMat, sx * 0.108, 1.715, -0.01);
    add(B(0.022, 0.028, 0.02), silverMat, sx * 0.06, 1.815, 0.105);
  }
  // 血条（对象保留以兼容旧接口，默认隐藏：官方训练场无血条）
  const bar = new THREE.Group(); bar.position.set(0, 2.12, 0); root.add(bar); bar.visible = false;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.075), new THREE.MeshBasicMaterial({ color: 0x10151b, transparent: true, opacity: 0.85, depthTest: false }));
  bg.position.z = -0.002; bar.add(bg);
  const hpGeo = new THREE.PlaneGeometry(0.58, 0.048); hpGeo.translate(0.29, 0, 0);
  const hpFill = new THREE.Mesh(hpGeo, new THREE.MeshBasicMaterial({ color: 0x53f583, depthTest: false }));
  hpFill.position.set(-0.29, 0, 0); bar.add(hpFill);
  const shieldGeo = new THREE.PlaneGeometry(0.58, 0.032); shieldGeo.translate(0.29, 0, 0);
  const shieldFill = new THREE.Mesh(shieldGeo, new THREE.MeshBasicMaterial({ color: 0x6fd0ff, depthTest: false }));
  shieldFill.position.set(-0.29, 0.062, 0); bar.add(shieldFill);
  bar.renderOrder = 10;

  return { root, bodyMat: armorMat, darkMat, targetMat, glowMats, bar, hpFill, shieldFill };
}
