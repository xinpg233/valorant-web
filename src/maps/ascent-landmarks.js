// S16.33 亚海悬城官方地标补全：
//   1) 攻方出生点「BAR VOLANTE」紫蓝灰泥咖啡吧立面：飞杯壁画 + 咖啡杯招牌 + 条纹遮阳棚 + 木框橱窗 + 户外桌椅/花箱（全部桌椅花箱登记贴合碰撞）；
//   2) 中区院落中央石砌花坛水井（贴合碰撞）+ 草地色块；
//   3) 全部只做在已有可行走面上，装饰物沿墙/靠边，不堵主通道。
import * as THREE from 'three';
import { rotateCollected } from './obb-rotate.js?v=e4d1db0f';

const stdMat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.9, metalness: o.metalness ?? 0.02 });

const B = (x0, y0, z0, x1, y1, z1) => {
  const g = new THREE.BoxGeometry(Math.max(0.001, Math.abs(x1 - x0)), Math.max(0.001, Math.abs(y1 - y0)), Math.max(0.001, Math.abs(z1 - z0)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

function canvasTex(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function drawPlasterBg(c, w, h, base = '#6f73b0') {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const x = (i * 197 + 41) % w, y = (i * 113 + 29) % h, r = 30 + (i * 29) % 90;
    const g = c.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 3 ? 'rgba(170,172,220,0.10)' : 'rgba(66,68,110,0.13)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  // 斑驳砖痕/雨痕
  for (let i = 0; i < 90; i++) {
    const x = (i * 89 + 13) % w, y = (i * 157 + 7) % h;
    c.fillStyle = i % 2 ? 'rgba(70,72,108,0.10)' : 'rgba(232,232,246,0.08)';
    c.fillRect(x, y, 3 + (i % 8), 1.5 + (i % 2));
  }
}

// 翅膀咖啡杯壁画：官方攻方出生点最醒目的飞杯墙绘（多只带翼咖啡杯沿旋涡向上飞）
function drawWingedCup(c, cx, cy, s, flip = 1, rot = 0) {
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(s * flip, s);
  const ink = 'rgba(238,224,232,0.92)', shade = 'rgba(176,170,208,0.55)';
  // 双翼：向上后掠的层叠羽片（短而密，突出杯体）
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const len = 42 + k * 5.5, rise = -30 - k * 5.5;
      c.beginPath();
      c.moveTo(side * 26, -2);
      c.quadraticCurveTo(side * (26 + len * 0.55), rise - 10, side * (28 + len), rise - k * 3);
      c.quadraticCurveTo(side * (24 + len * 0.55), rise + 12, side * 24, 12);
      c.closePath();
      c.fillStyle = `rgba(238,224,232,${0.88 - k * 0.06})`; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = shade; c.stroke();
    }
  }
  // 杯身 + 杯把 + 碟（清晰咖啡杯轮廓）
  c.fillStyle = ink;
  c.beginPath(); c.moveTo(-38, -4); c.bezierCurveTo(-34, 24, -20, 38, 0, 38); c.bezierCurveTo(20, 38, 34, 24, 38, -4); c.closePath(); c.fill();
  c.lineWidth = 8; c.strokeStyle = ink; c.beginPath(); c.arc(42, 12, 15, -1.25, 1.35); c.stroke();
  c.beginPath(); c.ellipse(0, 44, 50, 9, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(139,143,191,0.85)'; c.beginPath(); c.ellipse(0, -4, 35, 7, 0, 0, Math.PI * 2); c.fill();
  // 咖啡液面 + 蒸汽
  c.fillStyle = 'rgba(190,176,214,0.9)'; c.beginPath(); c.ellipse(0, -4, 30, 5.5, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(238,224,232,0.9)'; c.lineWidth = 4.5; c.lineCap = 'round';
  for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 13, -12); c.bezierCurveTo(i * 13 + 9, -26, i * 13 - 9, -36, i * 13 + 2, -52); c.stroke(); }
  c.restore();
}

function drawMuralWing(c, cx, cy, s, side, rot = 0) {
  // 单侧大羽翼：三层飞羽从翼根向上后方扇开，官方壁画是整面墙最醒目的淡粉白翼神像
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(s * side, s);
  c.fillStyle = 'rgba(232,222,236,0.82)';
  for (let layer = 0; layer < 3; layer++) {
    const n = layer === 0 ? 7 : layer === 1 ? 9 : 11;
    const baseLen = layer === 0 ? 150 : layer === 1 ? 118 : 84;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const ang = -0.55 + t * 1.85 + layer * 0.06;
      const len = baseLen * (0.72 + 0.42 * Math.sin(t * Math.PI));
      const w = (layer === 0 ? 17 : layer === 1 ? 14 : 11) * (0.85 + 0.25 * Math.sin(t * Math.PI));
      const bx = 12 + t * 46, by = 8 - t * 26;
      const tx = bx + Math.cos(ang) * len, ty = by - Math.sin(ang) * len;
      const nx = -Math.sin(ang), ny = -Math.cos(ang);
      c.beginPath();
      c.moveTo(bx, by);
      c.quadraticCurveTo(bx + (tx - bx) * 0.45 + nx * w, by + (ty - by) * 0.45 + ny * w, tx, ty);
      c.quadraticCurveTo(bx + (tx - bx) * 0.55 - nx * w * 0.7, by + (ty - by) * 0.55 - ny * w * 0.7, bx, by);
      c.closePath();
      c.fillStyle = `rgba(${232 - layer * 10},${220 - layer * 10},${238 - layer * 8},${0.82 - layer * 0.12})`;
      c.fill();
      c.strokeStyle = 'rgba(118,116,168,0.30)'; c.lineWidth = 1.6; c.stroke();
      // 羽轴
      c.strokeStyle = 'rgba(246,238,248,0.55)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + (tx - bx) * 0.86, by + (ty - by) * 0.86); c.stroke();
    }
  }
  c.restore();
}

function drawDove(c, cx, cy, s, rot = 0) {
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(s, s);
  c.fillStyle = 'rgba(232,224,240,0.72)';
  // 双翼展开的海鸥/鸽子剪影
  c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(-28, -28, -62, -18); c.quadraticCurveTo(-34, -10, -18, 4); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(28, -30, 64, -20); c.quadraticCurveTo(36, -10, 18, 4); c.closePath(); c.fill();
  c.beginPath(); c.ellipse(0, 6, 11, 6, 0.15, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(9, 4); c.lineTo(25, 9); c.lineTo(10, 12); c.closePath(); c.fill();
  c.restore();
}

function barMuralTex() {
  // S16.54：按官方 JHJyW9TUNW 重绘整面高墙壁画：淡粉白翼神像+飞杯居中偏左，鸽群/飘带向右上飞散，
  // 画布改为 1024x600 匹配上层高墙比例，颜色随墙面改低饱和拉文德紫。
  return canvasTex(1024, 400, (c, w, h) => {
    // 以 1024x600 的设计坐标作画后纵向压到 400，匹配上层横幅高墙 2.6:1 的比例
    c.save(); c.scale(1, 400 / 600);
    // 再把画面内容纵向放大 1.34 倍铺满画布，避免壁画只占墙面中间一条
    c.translate(0, 300); c.scale(1, 1.34); c.translate(0, -300);
    const H = 600;
    c.clearRect(0, 0, w, H);
    for (let i = 0; i < 26; i++) {
      const x = (i * 149 + 37) % w, lw = 2 + (i % 4) * 2;
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(48,50,92,0.20)'); g.addColorStop(0.75, 'rgba(48,50,92,0.06)'); g.addColorStop(1, 'rgba(48,50,92,0)');
      c.fillStyle = g; c.fillRect(x, 0, lw, H * (0.5 + (i % 5) * 0.08));
    }
    // 大面积褪色手绘底
    const glow = c.createRadialGradient(430, 300, 30, 430, 300, 430);
    glow.addColorStop(0, 'rgba(210,202,226,0.12)'); glow.addColorStop(1, 'rgba(214,206,240,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 940, H);
    // 巨大的双翼（左翼展开更宽更高，翼根汇聚于中心杯形神像）
    drawMuralWing(c, 355, 350, 1.56, -1, -0.32);
    drawMuralWing(c, 505, 345, 1.22, 1, 0.08);
    // 中心升腾的翼神鸟（官方壁画是大翼神鸟/凤凰，不是咖啡杯；咖啡杯只出现在下方招牌）
    c.save(); c.translate(438, 356); c.rotate(-0.06);
    // 向下拖曳的长尾羽
    for (let i = 0; i < 6; i++) {
      const tx = -118 - i * 26 + (i % 2) * 18, ty = 150 + (i % 3) * 24;
      c.strokeStyle = `rgba(${228 - i * 4},${216 - i * 4},${236 - i * 3},${0.62 - i * 0.05})`;
      c.lineCap = 'round'; c.lineWidth = 15 - i * 1.6;
      c.beginPath(); c.moveTo(-4 - i * 3, 42 + i * 6);
      c.quadraticCurveTo(-46 - i * 8, 130 + i * 8, tx, ty); c.stroke();
      c.strokeStyle = 'rgba(112,110,166,0.24)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-4 - i * 3, 42 + i * 6);
      c.quadraticCurveTo(-46 - i * 8, 130 + i * 8, tx, ty); c.stroke();
    }
    // 修长的鸟身
    c.fillStyle = 'rgba(240,232,247,0.88)';
    c.beginPath(); c.ellipse(0, 18, 31, 72, 0.08, 0, Math.PI * 2); c.fill();
    // S 形长颈 + 头 + 喙
    c.strokeStyle = 'rgba(240,232,247,0.90)'; c.lineWidth = 22; c.lineCap = 'round';
    c.beginPath(); c.moveTo(8, -22); c.bezierCurveTo(34, -74, -8, -112, 30, -150); c.stroke();
    c.fillStyle = 'rgba(242,234,248,0.92)';
    c.beginPath(); c.ellipse(36, -156, 24, 17, -0.28, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(56, -162); c.lineTo(86, -150); c.lineTo(54, -144); c.closePath(); c.fill();
    // 羽冠
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.moveTo(26 + i * 5, -170);
      c.quadraticCurveTo(10 + i * 5, -198 - i * 8, -8 + i * 8, -196 - i * 10);
      c.quadraticCurveTo(8 + i * 6, -184, 18 + i * 4, -166); c.closePath(); c.fill();
    }
    // 胸腹羽纹
    c.strokeStyle = 'rgba(118,116,170,0.30)'; c.lineWidth = 4;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, -8 + i * 26, 20 - i * 2, 0.3, 2.5); c.stroke(); }
    c.restore();
    // 向右飞散的鸽群（从大壁画飞向建筑右侧）
    drawDove(c, 660, 150, 0.72, -0.10);
    drawDove(c, 820, 235, 0.56, -0.04);
    drawDove(c, 648, 360, 0.48, 0.08);
    drawDove(c, 900, 330, 0.44, -0.06);
    drawDove(c, 935, 165, 0.34, -0.16);
    drawDove(c, 830, 440, 0.32, 0.06);
    drawDove(c, 965, 470, 0.28, 0.02);
    // 飘带曲线贯穿全墙
    c.strokeStyle = 'rgba(212,201,220,0.26)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      c.beginPath(); c.moveTo(-30 + i * 50, 490 - i * 26);
      c.bezierCurveTo(230 + i * 70, 390 - i * 34, 460 + i * 60, 510 - i * 24, 730 + i * 50, 350 - i * 30);
      c.bezierCurveTo(850 + i * 40, 270 - i * 18, 960 + i * 20, 350, 1060, 230 - i * 14); c.stroke();
    }
    // 飞散羽毛与星点
    for (let i = 0; i < 40; i++) {
      const x = (i * 173 + 43) % w, y = 34 + (i * 97 + 11) % 520, a = i * 0.7;
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = `rgba(216,205,224,${0.12 + (i % 4) * 0.07})`;
      c.beginPath(); c.ellipse(0, 0, 9 + (i % 3) * 3, 2.6, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }
    // 手绘磨损与掉漆
    for (let i = 0; i < 230; i++) {
      const x = (i * 173 + 11) % w, y = (i * 67 + 23) % H;
      c.fillStyle = i % 3 === 0 ? 'rgba(110,112,168,0.68)' : 'rgba(54,56,100,0.22)';
      c.fillRect(x, y, 2 + (i % 5), 2 + (i % 3));
    }
    c.restore();
  });
}

function storefrontTex() {
  return canvasTex(1024, 260, (c, w, h) => {
    // 深色木框 + 暖光橱窗
    c.fillStyle = '#3f3a31'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#4d4437'; c.fillRect(0, 0, w, 14);
    const panes = [[34, 30, 300, 170], [352, 30, 300, 170], [792, 30, 200, 170]];
    for (const [x, y, pw, ph] of panes) {
      const g = c.createLinearGradient(0, y, 0, y + ph);
      g.addColorStop(0, '#2a231d'); g.addColorStop(0.55, '#3a2e21'); g.addColorStop(1, '#1f1a15');
      c.fillStyle = g; c.fillRect(x, y, pw, ph);
      // 货架 + 酒瓶剪影
      c.fillStyle = 'rgba(190,160,110,0.18)';
      for (let s = 0; s < 2; s++) {
        const sy = y + 62 + s * 54;
        c.fillRect(x + 12, sy, pw - 24, 5);
        for (let b = 0; b < 8; b++) {
          const bx = x + 24 + b * ((pw - 48) / 8);
          c.fillStyle = `rgba(${90 + b * 8},${70 + (b % 3) * 12},${44 + (b % 2) * 10},0.85)`;
          const bh = 22 + (b % 3) * 6;
          c.fillRect(bx, sy - bh, 9, bh); c.fillRect(bx + 2, sy - bh - 8, 5, 8);
        }
        c.fillStyle = 'rgba(190,160,110,0.18)';
      }
      // 暖灯
      const lg = c.createRadialGradient(x + pw * 0.5, y + 22, 4, x + pw * 0.5, y + 22, 90);
      lg.addColorStop(0, 'rgba(255,206,130,0.55)'); lg.addColorStop(1, 'rgba(255,206,130,0)');
      c.fillStyle = lg; c.fillRect(x, y, pw, ph);
      // 玻璃反光
      c.strokeStyle = 'rgba(210,220,240,0.20)'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(x + pw * 0.2, y + ph); c.lineTo(x + pw * 0.55, y); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x + pw * 0.3, y + ph); c.lineTo(x + pw * 0.65, y); c.stroke();
    }
    // 中间拱门（吧台入口）
    c.fillStyle = '#2a2620'; c.beginPath();
    c.moveTo(676, 200); c.lineTo(676, 82); c.quadraticCurveTo(722, 22, 768, 82); c.lineTo(768, 200); c.closePath(); c.fill();
    c.strokeStyle = '#a9977d'; c.lineWidth = 7; c.stroke();
    // 窗台木条
    c.fillStyle = '#5d5140'; c.fillRect(0, 200, w, 16);
    c.fillStyle = '#2a251f'; c.fillRect(0, 216, w, 44);
  });
}

function signCupTex() {
  return canvasTex(512, 208, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#3a2f2c';
    // 咖啡杯招牌外轮廓
    c.beginPath(); c.moveTo(58, 74); c.quadraticCurveTo(66, 158, 156, 160); c.quadraticCurveTo(246, 158, 254, 74); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(156, 168, 122, 20, 0, 0, Math.PI * 2); c.fill();
    c.lineWidth = 18; c.beginPath(); c.arc(268, 108, 30, -1.3, 1.35); c.strokeStyle = '#3a2f2c'; c.stroke();
    // 蒸汽
    c.lineWidth = 8; c.strokeStyle = 'rgba(216,200,184,0.6)';
    for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(104 + i * 38, 60); c.bezierCurveTo(122 + i * 38, 42, 86 + i * 38, 30, 106 + i * 38, 10); c.stroke(); }
    c.fillStyle = '#efe4cf';
    c.font = 'bold 64px Georgia, "Times New Roman", serif'; c.textAlign = 'center';
    c.fillText('BAR', 156, 118);
    c.font = 'bold 29px Georgia, "Times New Roman", serif';
    c.fillText('VOLANTE', 156, 152);
  });
}

function awningTex() {
  return canvasTex(256, 128, (c, w, h) => {
    const stripes = 16, sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      c.fillStyle = i % 2 ? '#f1e8da' : '#8e97c4';
      c.fillRect(i * sw, 0, sw + 1, h);
      c.fillStyle = 'rgba(40,44,70,0.12)'; c.fillRect(i * sw, 0, 2, h);
    }
    // 底部阴影
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(30,32,50,0.22)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

let _wellStoneTex = null;
function wellStoneTex() {
  if (_wellStoneTex !== null) return _wellStoneTex;
  if (typeof document === 'undefined') { _wellStoneTex = false; return false; }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#7d7466'; c.fillRect(0, 0, 256, 128);
  const rows = 4, bh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * bh, off = (r % 2) ? 32 : 0;
    for (let k = -1; k < 4; k++) {
      const x = k * 64 + off;
      const n = (r * 17 + k * 31 + 64) % 9;
      c.fillStyle = `rgb(${150 + n * 4},${140 + n * 4},${124 + n * 4})`;
      c.fillRect(x + 2, y + 2, 60, bh - 4);
      c.fillStyle = 'rgba(255,246,230,0.16)'; c.fillRect(x + 2, y + 2, 60, 3);
      c.fillStyle = 'rgba(46,40,32,0.20)'; c.fillRect(x + 2, y + bh - 4, 60, 2);
    }
  }
  // 底部青苔
  const g = c.createLinearGradient(0, 70, 0, 128);
  g.addColorStop(0, 'rgba(70,96,52,0)'); g.addColorStop(1, 'rgba(64,90,46,0.55)');
  c.fillStyle = g; c.fillRect(0, 70, 256, 58);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  _wellStoneTex = t; return t;
}

function grassTex() {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#667f45'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const x = (i * 73 + 11) % w, y = (i * 151 + 7) % h;
      c.fillStyle = i % 3 === 0 ? 'rgba(126,150,72,0.55)' : (i % 3 === 1 ? 'rgba(74,96,46,0.5)' : 'rgba(158,152,104,0.28)');
      c.fillRect(x, y, 2 + (i % 2), 4 + (i % 4));
    }
  });
}

function barWallTex() {
  return canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#848296'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = (i * 197 + 41) % w, y = (i * 113 + 29) % h, r = 26 + (i * 29) % 84;
      const g = c.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 3 ? 'rgba(164,166,214,0.13)' : 'rgba(64,66,108,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // 拉文德紫石砌墙面：错缝石块 + 浅色勾缝
    const rows = 12, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh, off = (r % 2) * 42;
      for (let x = -60 + off; x < w; x += 84) {
        const shade = ((r * 7 + Math.floor((x + 60) / 84) * 13) % 5);
        c.fillStyle = shade === 0 ? 'rgba(178,176,220,0.16)' : shade === 1 ? 'rgba(60,62,104,0.14)' : 'rgba(110,112,168,0.08)';
        c.fillRect(x + 2, y + 2, 80, rh - 4);
        c.strokeStyle = 'rgba(52,54,96,0.26)'; c.lineWidth = 2.2;
        c.strokeRect(x + 1, y + 1, 82, rh - 2);
      }
    }
    // 雨痕
    for (let i = 0; i < 20; i++) {
      const x = (i * 149 + 37) % w, lw = 3 + (i % 4) * 3;
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(44,46,88,0.22)'); g.addColorStop(0.7, 'rgba(44,46,88,0.07)'); g.addColorStop(1, 'rgba(44,46,88,0)');
      c.fillStyle = g; c.fillRect(x, 0, lw, h * (0.45 + (i % 5) * 0.09));
    }
  });
}

function barShopWindowTex() {
  return canvasTex(640, 260, (c, w, h) => {
    c.fillStyle = '#3c372f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#4a4236'; c.fillRect(0, 0, w, 16);
    const panes = [[24, 26, 276, 176], [326, 26, 290, 176]];
    for (const [x, y, pw, ph] of panes) {
      const g = c.createLinearGradient(0, y, 0, y + ph);
      g.addColorStop(0, '#261f1a'); g.addColorStop(0.55, '#3a2e21'); g.addColorStop(1, '#1d1713');
      c.fillStyle = g; c.fillRect(x, y, pw, ph);
      for (let s = 0; s < 2; s++) {
        const sy = y + 68 + s * 56;
        c.fillStyle = 'rgba(190,160,110,0.20)'; c.fillRect(x + 12, sy, pw - 24, 5);
        for (let b = 0; b < 9; b++) {
          const bx = x + 22 + b * ((pw - 44) / 9);
          c.fillStyle = `rgba(${92 + b * 7},${70 + (b % 3) * 12},${44 + (b % 2) * 10},0.85)`;
          const bh = 20 + (b % 3) * 6;
          c.fillRect(bx, sy - bh, 9, bh); c.fillRect(bx + 2, sy - bh - 7, 5, 7);
        }
      }
      const lg = c.createRadialGradient(x + pw * 0.5, y + 24, 4, x + pw * 0.5, y + 24, 100);
      lg.addColorStop(0, 'rgba(255,206,130,0.58)'); lg.addColorStop(1, 'rgba(255,206,130,0)');
      c.fillStyle = lg; c.fillRect(x, y, pw, ph);
      c.strokeStyle = 'rgba(210,220,240,0.20)'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(x + pw * 0.2, y + ph); c.lineTo(x + pw * 0.55, y); c.stroke();
    }
    // 窗间木柱与窗台
    c.fillStyle = '#4a4236'; c.fillRect(300, 16, 26, 190);
    c.fillStyle = '#5d5140'; c.fillRect(0, 202, w, 16);
    c.fillStyle = '#2a251f'; c.fillRect(0, 218, w, 42);
  });
}

function barDoorTex() {
  return canvasTex(256, 420, (c, w, h) => {
    c.fillStyle = '#848296'; c.fillRect(0, 0, w, h);
    // 浅色石拱门套
    c.fillStyle = '#c9bda9';
    c.beginPath(); c.moveTo(16, h); c.lineTo(16, 142); c.arc(128, 142, 112, Math.PI, 0); c.lineTo(240, h); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(92,84,78,0.35)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(34, h); c.lineTo(34, 144); c.arc(128, 144, 94, Math.PI, 0); c.lineTo(222, h); c.stroke();
    // 拱形木门
    c.fillStyle = '#372f27';
    c.beginPath(); c.moveTo(58, h); c.lineTo(58, 166); c.arc(128, 166, 70, Math.PI, 0); c.lineTo(198, h); c.closePath(); c.fill();
    c.strokeStyle = '#6f5b47'; c.lineWidth = 6;
    c.beginPath(); c.arc(128, 166, 58, Math.PI, 0); c.stroke();
    // 扇形亮窗
    c.strokeStyle = 'rgba(154,166,184,0.55)'; c.lineWidth = 4;
    for (const a of [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25]) {
      c.beginPath(); c.moveTo(128, 166); c.lineTo(128 + Math.cos(a) * 58, 166 + Math.sin(a) * 58); c.stroke();
    }
    // 门板与拉手
    c.strokeStyle = 'rgba(120,98,72,0.55)'; c.lineWidth = 4;
    for (const px of [78, 178]) { c.beginPath(); c.moveTo(px, 244); c.lineTo(px, 400); c.stroke(); }
    for (const py of [280, 344]) { c.beginPath(); c.moveTo(64, py); c.lineTo(192, py); c.stroke(); }
    c.fillStyle = '#c8a260'; c.beginPath(); c.arc(144, 310, 6, 0, Math.PI * 2); c.fill();
    // 门槛
    c.fillStyle = '#8a8175'; c.fillRect(16, h - 16, 224, 16);
  });
}

export function applyAscentLandmarks(group, ctx) {
  const { colliders } = ctx;
  const out = new THREE.Group(); out.name = 'ascent-landmarks';
  const add = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; out.add(mesh); return mesh; };
  const col = (minX, maxX, minY, maxY, minZ, maxZ, kind) => {
    if (colliders) colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, tag: 'facade', kind });
  };
  const box = (x0, y0, z0, x1, y1, z1, mat, name) => {
    const m = add(new THREE.Mesh(B(x0, y0, z0, x1, y1, z1), mat));
    if (name) m.name = name; return m;
  };
  const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true;
    out.add(m); return m;
  };

  // ───────── 1. 攻方出生点 BAR VOLANTE 咖啡吧（北墙 z=26，朝 +Z）─────────
  const barChildStart = out.children.length, barColStart = colliders ? colliders.length : 0;
  // S16.49：官方整栋咖啡吧 14m 宽立面全部是拉文德蓝紫灰泥（对应北墙格 x=36..49 → 世界 -12..+2），
  // 旧范围 -10.5..0.6 两侧各漏 1.4m 奶油墙，看起来像墙上贴了一块紫色横幅。
  const BX0 = -5.8, BX1 = 2.0, BZ = 26.0, ZH = 26.112;
  // S16.54：按官方 JHJyW9TUNW，BAR VOLANTE 不是一层高的广告牌，而是三层拉文德蓝紫砖石楼：
  // 底层深色木橱窗+条纹雨棚，上面两层整面飞翼飞杯壁画，右侧一列带百叶的木窗与小阳台，顶上是赤陶瓦坡屋顶。
  const BAR_TOP = 7.8, BAR_BACK = 21.95, BAR_PEAK = 1.95;
  const wallMap = barWallTex();
  if (wallMap) { wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping; wallMap.repeat.set(2.6, 1.5); }
  const plasterMat = new THREE.MeshStandardMaterial({ map: wallMap || null, color: wallMap ? 0xa6a1bc : 0x66657c, roughness: 0.95 });
  // 紫蓝色实墙基体：整栋楼体量（一直落到地面，并向后延伸出进深）
  const barBase = box(BX0, 0.0, BAR_BACK, BX1, BAR_TOP, ZH - 0.02, plasterMat, 'ascent-bar-wall');
  col(BX0, BX1, 0, BAR_TOP, BAR_BACK, ZH - 0.02, 'ascent-bar-body');
  // 线脚：底层与上层之间腰线 + 顶部檐口 + 转角隅石
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x88839a, roughness: 0.93 });
  box(BX0 - 0.05, 3.52, BZ, BX1 + 0.05, 3.70, BZ + 0.18, trimMat, 'ascent-bar-course');
  box(BX0 - 0.08, BAR_TOP - 0.30, BZ, BX1 + 0.08, BAR_TOP + 0.16, BZ + 0.32, trimMat, 'ascent-bar-cornice');
  // 吧台入口石质门罩（盖住原程序化门头雨棚，和拱门位置对齐）
  box(-2.68, 2.52, BZ, -1.32, 2.76, BZ + 0.24, trimMat, 'ascent-bar-door-hood');
  for (const qx of [BX0 - 0.02]) {
    for (let k = 0; k < 9; k++) {
      const qy = 0.30 + k * 0.66;
      box(qx, qy, ZH - 0.02, qx + 0.46, qy + 0.50, ZH + 0.02, stdMat(0x817d92, { roughness: 0.95 }), 'ascent-bar-quoin');
    }
  }
  // 官方最左缘的转角石砌侧墙（朝镜头斜切，避免左侧直接露出空背景）
  box(BX0 - 1.25, 0, ZH, BX0, 6.2, ZH + 3.9, new THREE.MeshStandardMaterial({ map: wallMap || null, color: wallMap ? 0x8e8aa7 : 0x65627e, roughness: 0.95 }), 'ascent-bar-side-wing');
  box(BX0 - 0.18, 0, ZH + 3.9, BX0, 6.0, ZH + 4.02, stdMat(0x7d7891, { roughness: 0.95 }), 'ascent-bar-side-wing-cap');
  col(BX0 - 1.25, BX0, 0, 6.4, ZH, ZH + 3.95, 'ascent-bar-side-wing');
  // 石砌墙裙
  box(BX0, 0, ZH - 0.01, BX1, 0.62, ZH + 0.05, stdMat(0x78758b, { roughness: 0.96 }), 'ascent-bar-plinth');
  // 上层建筑碰撞：把 5m 以上的整面墙与屋檐算进实体（下方 0..5m 沿用原墙碰撞）
  col(BX0 - 0.07, BX1 + 0.07, 5.0, BAR_TOP + 0.2, BAR_BACK, ZH + 0.14, 'ascent-bar-upper-wall');
  // 赤陶瓦双坡屋顶（实心三角棱柱，屋脊沿 X，前后挑檐，底面封闭）
  {
    const roofTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#8c5b4c'; c.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        const y = r * 32;
        c.fillStyle = r % 2 ? 'rgba(112,64,52,0.5)' : 'rgba(160,104,88,0.42)';
        c.fillRect(0, y, w, 30);
        c.strokeStyle = 'rgba(74,36,28,0.55)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(0, y + 30); c.lineTo(w, y + 30); c.stroke();
        for (let k = 0; k < 8; k++) {
          const x = k * 32 + (r % 2 ? 16 : 0);
          c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 30); c.stroke();
        }
      }
    });
    if (roofTex) { roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.repeat.set(3.2, 2.4); }
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex || null, color: roofTex ? 0xffffff : 0x9c5540, roughness: 0.86 });
    const zSpan = ZH + 0.52 - BAR_BACK, len = (BX1 - BX0) + 0.96;
    const sh = new THREE.Shape();
    sh.moveTo(-zSpan / 2, 0); sh.lineTo(zSpan / 2, 0); sh.lineTo(0, BAR_PEAK); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    rg.translate(0, 0, -len / 2);
    const roof = add(new THREE.Mesh(rg, roofMat));
    roof.rotation.y = Math.PI / 2;
    roof.position.set((BX0 + BX1) / 2, BAR_TOP - 0.02, (BAR_BACK + ZH + 0.52) / 2);
    roof.name = 'ascent-bar-roof';
    box((BX0 + BX1) / 2 - len / 2 + 0.2, BAR_TOP + BAR_PEAK - 0.06, (BAR_BACK + ZH + 0.52) / 2 - 0.12,
      (BX0 + BX1) / 2 + len / 2 - 0.2, BAR_TOP + BAR_PEAK + 0.12, (BAR_BACK + ZH + 0.52) / 2 + 0.12,
      new THREE.MeshStandardMaterial({ color: 0x7f4334, roughness: 0.82 }), 'ascent-bar-ridge');
    // 屋顶体量碰撞（贴合挑檐到屋脊）
    col(BX0 - 0.48, BX1 + 0.48, BAR_TOP - 0.1, BAR_TOP + BAR_PEAK + 0.12, BAR_BACK - 0.5, ZH + 0.56, 'ascent-bar-roof');
  }
  // 上层右端三扇窄拱窗（按官方 JHJyW9TUNW 右侧裁切：白石门套 + 深色玻璃，不再是白框绿百叶方窗）
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xa7a092, roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x20242e, roughness: 0.96, metalness: 0.0 });
    const archWin = (wx, yBot, ww, wh) => {
      const r = ww / 2, topSpring = yBot + wh - r;
      // 石框：左右竖框 + 窗台
      for (const sd of [-1, 1]) box(wx + sd * (r + 0.06) - 0.06, yBot, ZH + 0.01, wx + sd * (r + 0.06) + 0.06, topSpring + 0.03, ZH + 0.075, frameMat, 'ascent-bar-window-frame');
      box(wx - r - 0.16, yBot - 0.10, ZH, wx + r + 0.16, yBot + 0.06, ZH + 0.15, frameMat, 'ascent-bar-window-sill');
      // 玻璃（下矩形 + 上半圆）
      box(wx - r, yBot, ZH + 0.04, wx + r, topSpring, ZH + 0.065, glassMat, 'ascent-bar-window-glass');
      const cap = add(new THREE.Mesh(new THREE.CircleGeometry(r, 16, 0, Math.PI), glassMat));
      cap.position.set(wx, topSpring, ZH + 0.068); cap.name = 'ascent-bar-window-glass-cap';
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(r + 0.07, 0.065, 6, 16, Math.PI), frameMat));
      ring.position.set(wx, topSpring, ZH + 0.065); ring.name = 'ascent-bar-window-arch';
      box(wx - 0.028, yBot, ZH + 0.07, wx + 0.028, topSpring + r, ZH + 0.085, frameMat, 'ascent-bar-window-mullion');
      for (const my of [yBot + (topSpring - yBot) * 0.48]) box(wx - r, my - 0.025, ZH + 0.07, wx + r, my + 0.025, ZH + 0.085, frameMat, 'ascent-bar-window-mullion');
    };
    archWin(-1.35, 5.18, 0.46, 1.58);
    archWin(-0.57, 5.18, 0.46, 1.58);
    archWin(0.21, 5.18, 0.46, 1.58);
  }
  // 壁画 + 橱窗贴面（挂在实墙正面，厚 1cm）
  const muralMap = barMuralTex();
  if (muralMap) {
    const mat = new THREE.MeshStandardMaterial({ map: muralMap, roughness: 0.95, transparent: true, depthWrite: false });
    mat.color = new THREE.Color(0xd8cbd8); mat.opacity = 0.80;
    const p = plane(4.85, 2.95, mat, -3.18, 5.28, ZH + 0.006);
    p.name = 'ascent-bar-mural';
  }
  // 底层：左侧窄酒吧橱窗（只在雨棚下）+ 右侧石拱木门，其余留紫灰泥墙面
  const shopMap = barShopWindowTex();
  if (shopMap) {
    const mat = new THREE.MeshStandardMaterial({ map: shopMap, roughness: 0.86 });
    const p = plane(2.45, 1.95, mat, -4.22, 1.50, ZH + 0.008);
    p.name = 'ascent-bar-storefront';
  }
  const doorMap = barDoorTex();
  if (doorMap) {
    const mat = new THREE.MeshStandardMaterial({ map: doorMap, roughness: 0.88 });
    const p = plane(1.06, 2.42, mat, -2.00, 1.21, ZH + 0.009);
    p.name = 'ascent-bar-door';
  }
  // 咖啡杯造型招牌（在壁画和雨棚之间）
  const cupMap = signCupTex();
  const signMat = cupMap
    ? new THREE.MeshBasicMaterial({ map: cupMap, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0x3a2f2c, roughness: 0.8 });
  const signX = -4.18;
  const sign = plane(1.56, 0.74, signMat, signX, 3.38, ZH + 0.30);
  sign.name = 'ascent-bar-sign'; sign.castShadow = false;
  // 招牌挑臂
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2e2b28, roughness: 0.6, metalness: 0.5 });
  // 右侧空墙上的铁艺壁灯（官方壁画楼右段有壁灯）
  {
    const lampGlass = new THREE.MeshStandardMaterial({ color: 0xffe3ae, emissive: 0xffbd6a, emissiveIntensity: 1.1, roughness: 0.4 });
    box(-1.62, 3.42, ZH + 0.01, -1.52, 3.48, ZH + 0.42, ironMat, 'ascent-bar-wall-lamp-arm');
    box(-1.66, 3.18, ZH + 0.36, -1.48, 3.42, ZH + 0.54, lampGlass, 'ascent-bar-wall-lamp-glass');
    box(-1.70, 3.42, ZH + 0.32, -1.44, 3.48, ZH + 0.58, ironMat, 'ascent-bar-wall-lamp-cap');
  }
  box(signX - 0.38, 3.66, ZH, signX - 0.33, 3.72, ZH + 0.32, ironMat, 'ascent-bar-sign-arm');
  box(signX + 0.33, 3.66, ZH, signX + 0.38, 3.72, ZH + 0.32, ironMat, 'ascent-bar-sign-arm');
  // 条纹遮阳棚：只罩住左侧酒吧橱窗（官方雨棚约在立面左 1/3），不再横贯整栋楼
  const awMap = awningTex();
  const awX0 = -5.38, awX1 = -2.98, awCx = (awX0 + awX1) / 2, awW = awX1 - awX0, awH = 1.15;
  const awMat = awMap
    ? new THREE.MeshStandardMaterial({ map: awMap, roughness: 0.9, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0xc9c2d6, roughness: 0.9, side: THREE.DoubleSide });
  const tilt = -Math.PI * 0.30;
  const aw = plane(awW, awH, awMat, awCx, 2.26, ZH + 0.60, 0, tilt);
  aw.name = 'ascent-bar-awning'; aw.castShadow = true;
  // 雨棚前沿垂帘 + 支架
  const valMat = new THREE.MeshStandardMaterial({ color: 0x8e97c4, roughness: 0.9 });
  const valCream = new THREE.MeshStandardMaterial({ color: 0xf1e8da, roughness: 0.9 });
  box(awX0, 1.92, ZH + 1.02, awX1, 2.06, ZH + 1.06, valMat, 'ascent-bar-awning-valance');
  for (let i = 0; i < 7; i++) {
    const sx = awX0 + 0.15 + i * ((awW - 0.30) / 6) - 0.16;
    if (i % 2 === 0) box(sx, 1.92, ZH + 1.025, sx + 0.30, 2.065, ZH + 1.07, valCream, 'ascent-bar-valance-stripe');
  }
  for (const px of [awX0 + 0.14, awX1 - 0.14]) {
    box(px - 0.03, 1.66, ZH + 0.96, px + 0.03, 2.24, ZH + 1.03, ironMat, 'ascent-bar-awning-post');
  }
  // 窗下花箱（在吧台橱窗前，低矮不挡路）
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x49673a, roughness: 0.92 });
  // 左侧墙角爬藤（官方壁画楼左缘的常春藤）
  {
    const ivyMat = new THREE.MeshStandardMaterial({ color: 0x3f5c36, roughness: 0.94 });
    const ivyMat2 = new THREE.MeshStandardMaterial({ color: 0x527544, roughness: 0.94 });
    // 主藤茎贴着左墙角往上爬，叶片簇紧贴墙面不悬空
    box(BX0 + 0.06, 0.35, ZH + 0.015, BX0 + 0.18, 4.05, ZH + 0.085, ivyMat, 'ascent-bar-ivy-stem');
    let seed = 17;
    const rr = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0xffff; };
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const gy = 0.55 + t * 3.55 + (rr() - 0.5) * 0.25;
      const gx = BX0 + 0.16 + rr() * 0.34 + Math.sin(t * 9) * 0.12;
      const gz = ZH + 0.055 + rr() * 0.035;
      const g = new THREE.IcosahedronGeometry(1, 0);
      const sc = 0.10 + rr() * 0.15;
      g.scale(sc * (0.9 + rr() * 0.5), sc * (0.9 + rr() * 0.7), 0.055);
      g.translate(gx, gy, gz);
      const m = add(new THREE.Mesh(g, i % 3 === 0 ? ivyMat2 : ivyMat));
      m.name = 'ascent-bar-ivy';
    }
  }
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xe7e1d6, roughness: 0.85 });
  for (const fx of [-4.95, -3.45]) {
    box(fx - 0.55, 0.0, 26.25, fx + 0.55, 0.42, 26.78, new THREE.MeshStandardMaterial({ color: 0x6e5a44, roughness: 0.92 }), 'ascent-bar-flowerbox');
    for (let i = 0; i < 5; i++) {
      const bx = fx - 0.42 + i * 0.21;
      box(bx - 0.12, 0.42, 26.32, bx + 0.12, 0.68 + (i % 3) * 0.08, 26.72, leafMat, 'ascent-bar-flower-leaf');
      if (i % 2 === 0) box(bx - 0.07, 0.68 + (i % 3) * 0.08, 26.38, bx + 0.07, 0.80 + (i % 3) * 0.08, 26.66, bloomMat, 'ascent-bar-flower-bloom');
    }
    col(fx - 0.55, fx + 0.55, 0, 0.85, 26.25, 26.78, 'ascent-bar-flowerbox');
  }
  // 户外桌椅：圆桌（米白桌布）+ 木椅
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xd8cfc6, roughness: 0.95, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc4a488, roughness: 0.86 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x876c55, roughness: 0.88 });
  // 桌布垂褶几何（上窄下摆微张的薄壳，S16.51 替换原先实心圆筒“白鼓”）
  const clothProfile = [new THREE.Vector2(0.452, 0.585), new THREE.Vector2(0.444, 0.66), new THREE.Vector2(0.428, 0.76), new THREE.Vector2(0.425, 0.815), new THREE.Vector2(0.432, 0.848)];
  const clothGeo = new THREE.LatheGeometry(clothProfile, 22);
  const tableSet = (tx, tz, rot) => {
    // 底座 + 细桌腿 + 薄桌布垂裙 + 桌面
    const foot = add(new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.035, 12), woodDark)); foot.position.set(tx, 0.018, tz);
    const leg = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.80, 10), woodDark)); leg.position.set(tx, 0.40, tz);
    const cloth = add(new THREE.Mesh(clothGeo, clothMat)); cloth.position.set(tx, 0, tz);
    const top = add(new THREE.Mesh(new THREE.CylinderGeometry(0.432, 0.432, 0.028, 22), clothMat)); top.position.set(tx, 0.856, tz);
    col(tx - 0.47, tx + 0.47, 0, 0.88, tz - 0.47, tz + 0.47, 'ascent-bar-table');
    // 两把椅子，绕桌摆开
    for (let ci = 0; ci < 2; ci++) {
      const a = rot + ci * Math.PI + 0.25;
      const chx = tx + Math.cos(a) * 0.78, chz = tz + Math.sin(a) * 0.78;
      const seat = add(new THREE.Mesh(B(chx - 0.21, 0.425, chz - 0.21, chx + 0.21, 0.47, chz + 0.21), woodMat)); seat.name = 'ascent-bar-chair';
      // 四条细椅腿
      for (const [ox, oz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
        box(chx + ox - 0.022, 0, chz + oz - 0.022, chx + ox + 0.022, 0.425, chz + oz + 0.022, woodDark, 'ascent-bar-chair-leg');
      }
      // 靠背：两根立柱 + 两条横档（背向桌子一侧，沿椅背切向排布）
      const bx = chx - Math.cos(a) * 0.20, bz = chz - Math.sin(a) * 0.20;
      const txv = -Math.sin(a), tzv = Math.cos(a);
      for (const sx of [-1, 1]) {
        const px = bx + txv * 0.175 * sx, pz = bz + tzv * 0.175 * sx;
        box(px - 0.020, 0.44, pz - 0.020, px + 0.020, 1.03, pz + 0.020, woodMat, 'ascent-bar-chair-back-post');
      }
      for (const [sy, sh] of [[0.80, 0.085], [0.935, 0.10]]) {
        const slat = add(new THREE.Mesh(new THREE.BoxGeometry(0.39, sh, 0.028), woodMat));
        slat.position.set(bx, sy, bz); slat.rotation.y = -Math.PI / 2 - a; slat.name = 'ascent-bar-chair-back-slat';
      }
      col(chx - 0.30, chx + 0.30, 0, 1.05, chz - 0.30, chz + 0.30, 'ascent-bar-chair');
    }
  };
  tableSet(-4.45, 28.15, 1.8);
  tableSet(-2.68, 27.22, 2.6);

  // 咖啡吧地面小地毯/石板门槛（平面贴地 1.5cm，无碰撞）
  const matDark = new THREE.MeshStandardMaterial({ color: 0x5f5b70, roughness: 0.95 });
  const threshold = box(BX0 + 1.1, 0.0, 26.10, BX1 - 1.1, 0.035, 26.62, matDark, 'ascent-bar-threshold');
  threshold.castShadow = false;

  // S16.57：按官方照片，咖啡吧是沿广场左侧斜向退远的立面（不是正面横墙）
  rotateCollected(THREE, out, colliders, barChildStart, barColStart, new THREE.Vector3(BX1, 0, ZH), 0.56);

  // ───────── 2. 中区院落：按官方实机（Mitte Hof）重做地形 —— 整片草地院落 + 小型石砌圆井 ─────────
  // 官方中区院子是草地 + 泥土，中央只是直径约 1.2m、高约 0.8m 的矮圆石井（下带一圈矮石台阶），
  // 不是占满视野的大圆坛。全部落地实体登记贴合碰撞。
  const WX = 1.0, WZ = -1.0;
  const wMap = wellStoneTex();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, ...(wMap ? { map: wMap } : { color: 0x958b7c }), roughness: 0.95 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x6f675b, roughness: 0.96 });
  const stoneLight = new THREE.MeshStandardMaterial({ color: 0xa79c8b, roughness: 0.94 });
  // 圆形矮石台阶（可踏上去，高 0.12m，自动上步）
  const base = add(new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.20, 0.12, 20), stoneDark));
  base.position.set(WX, 0.06, WZ); base.name = 'ascent-mid-well-base';
  // 井身（矮圆石鼓 0.64m 高，带竖向嵌板线脚）
  const body = add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.62, 16), stoneMat));
  body.position.set(WX, 0.43, WZ); body.name = 'ascent-mid-well';
  for (let i = 0; i < 8; i++) {
    const a2 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rib = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.50, 0.05), stoneLight));
    rib.position.set(WX + Math.cos(a2) * 0.635, 0.43, WZ + Math.sin(a2) * 0.635);
    rib.rotation.y = -a2 + Math.PI / 2; rib.name = 'ascent-mid-well-rib';
  }
  // 井沿圆环
  const rim = add(new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.71, 0.09, 16), stoneDark));
  rim.position.set(WX, 0.775, WZ); rim.name = 'ascent-mid-well-rim';
  // 浅穹顶石盖 + 顶珠（官方矮井的圆润顶盖）
  const dome = add(new THREE.Mesh(new THREE.SphereGeometry(0.60, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), stoneMat));
  dome.scale.y = 0.34; dome.position.set(WX, 0.82, WZ); dome.name = 'ascent-mid-well-dome';
  const knob = add(new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), stoneDark));
  knob.position.set(WX, 1.03, WZ); knob.name = 'ascent-mid-well-knob';
  // 碰撞：矮台阶（0.12m，可上步）+ 井身（0.66 半径对齐圆井外缘）
  col(WX - 1.16, WX + 1.16, 0, 0.12, WZ - 1.16, WZ + 1.16, 'ascent-mid-well-base');
  col(WX - 0.68, WX + 0.68, 0, 1.08, WZ - 0.68, WZ + 0.68, 'ascent-mid-well');

  // 整片草地院落（官方中区院子为草地/泥土地面，不是石板广场；贴地 2cm，无碰撞）
  const gMap = grassTex();
  if (gMap) {
    const gTex = gMap.clone(); gTex.needsUpdate = true;
    gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(7, 5.4);
    const gMat = new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.97, color: 0xdfe8cf });
    const carpet = plane(17.0, 13.0, gMat, 1.5, 0.022, -0.5, 0, -Math.PI / 2);
    carpet.name = 'ascent-mid-grass'; carpet.castShadow = false;
    // 井周一小圈夯土/碎石（贴地，纯装饰）
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x8d7d63, roughness: 0.98 });
    const dirt = add(new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.03, 20), dirtMat));
    dirt.position.set(WX, 0.032, WZ); dirt.name = 'ascent-mid-dirt-patch'; dirt.castShadow = false;
  }


  // ───────── 3. 攻方出生点广场右前：官方「GIORNALE」报刊亭 + 墨绿三头灯柱 + 木长椅 + 纸箱/红桶 + 灌木 ─────────
  // S16.55 对照 JHJyW9TUNW 重排：报刊亭移到广场右前（正立面朝南面向玩家，青绿铜皮浅坡顶 + 百叶卷帘 + GIORNALE 招牌），
  // 灯柱/长椅/纸箱/红桶/绿篱按官方前景右侧位置摆放。
  {
    const KX0 = 8.72, KX1 = 10.62, KZ0 = 27.50, KZ1 = 29.35, KTop = 2.24, KMidX = (KX0 + KX1) / 2, KMidZ = (KZ0 + KZ1) / 2;
    const kioskStart = out.children.length, kioskColStart = colliders ? colliders.length : 0;
    const kioskWood = new THREE.MeshStandardMaterial({ color: 0x8d7866, roughness: 0.88 });
    const kioskWoodDark = new THREE.MeshStandardMaterial({ color: 0x5e4d40, roughness: 0.88 });
    const kioskTrim = new THREE.MeshStandardMaterial({ color: 0x9f9486, roughness: 0.9 });
    const kioskRoofMat = new THREE.MeshStandardMaterial({ color: 0x4a666b, roughness: 0.78, metalness: 0.18 });
    const kioskRoofDark = new THREE.MeshStandardMaterial({ color: 0x365056, roughness: 0.82, metalness: 0.16 });
    // 亭身主体 + 石质基座
    box(KX0, 0.14, KZ0, KX1, KTop, KZ1, kioskWood, 'ascent-spawn-kiosk');
    box(KX0 - 0.05, 0.0, KZ0 - 0.05, KX1 + 0.05, 0.16, KZ1 + 0.05, kioskTrim, 'ascent-spawn-kiosk-base');
    for (const [kx, kz] of [[KX0, KZ0], [KX0, KZ1], [KX1, KZ0], [KX1, KZ1]]) {
      box(kx - 0.09, 0.0, kz - 0.09, kx + 0.09, KTop + 0.02, kz + 0.09, kioskWoodDark, 'ascent-spawn-kiosk-post');
    }
    box(KX0 - 0.10, KTop - 0.12, KZ0 - 0.10, KX1 + 0.10, KTop + 0.06, KZ1 + 0.10, kioskWoodDark, 'ascent-spawn-kiosk-cornice');
    // 青绿浅坡顶（屋脊沿 X，两坡朝南北出檐 0.60m）
    {
      const dSpan = (KZ1 - KZ0) + 0.96, L = (KX1 - KX0) + 0.96, peak = 0.56;
      const sh = new THREE.Shape();
      sh.moveTo(-dSpan / 2, 0); sh.lineTo(dSpan / 2, 0); sh.lineTo(0, peak); sh.closePath();
      const rg = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false });
      rg.translate(0, 0, -L / 2);
      const roof = add(new THREE.Mesh(rg, kioskRoofMat));
      roof.rotation.y = Math.PI / 2; roof.position.set(KMidX, KTop + 0.05, KMidZ);
      roof.name = 'ascent-spawn-kiosk-roof';
      box(KMidX - L / 2 + 0.08, KTop + 0.05 + peak - 0.03, KMidZ - 0.09, KMidX + L / 2 - 0.08, KTop + 0.05 + peak + 0.10, KMidZ + 0.09, kioskRoofDark, 'ascent-spawn-kiosk-ridge');
    }
    // 正面（+Z 朝南面向广场）：橱窗凹槽 + 卷帘百叶 + 窗台 + 招牌
    box(KX0 + 0.22, 0.98, KZ1 + 0.005, KX1 - 0.22, 1.86, KZ1 + 0.035, kioskWoodDark, 'ascent-spawn-kiosk-hatch');
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x9c8468, roughness: 0.86 });
    {
      for (let i = 0; i < 8; i++) {
        const sy = 1.03 + i * 0.10;
        box(KX0 + 0.27, sy, KZ1 + 0.03, KX1 - 0.27, sy + 0.07, KZ1 + 0.065, slatMat, 'ascent-spawn-kiosk-shutter-slat');
      }
    }
    box(KX0 + 0.28, 0.96, KZ1 + 0.02, KX1 - 0.28, 1.16, KZ1 + 0.06, new THREE.MeshStandardMaterial({ color: 0x1f1b18, roughness: 0.95 }), 'ascent-spawn-kiosk-mouth');
    box(KX0 + 0.14, 0.90, KZ1 - 0.02, KX1 - 0.14, 0.98, KZ1 + 0.22, kioskWoodDark, 'ascent-spawn-kiosk-counter');
    // 左侧（西面）卷帘板，侧视也完整
    box(KX0 - 0.035, 1.04, KZ0 + 0.38, KX0 - 0.005, 1.96, KZ1 - 0.38, kioskWoodDark, 'ascent-spawn-kiosk-side-panel');
    for (let i = 0; i < 6; i++) box(KX0 - 0.06, 1.08 + i * 0.115, KZ0 + 0.42, KX0 - 0.03, 1.15 + i * 0.115, KZ1 - 0.42, slatMat, 'ascent-spawn-kiosk-side-slat');
    // GIORNALE 招牌（Canvas 贴图，朝南 +Z）
    const gTex = canvasTex(512, 140, (c, w, h) => {
      c.fillStyle = '#5d4636'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c8b28f'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#e9dcc4'; c.font = 'bold 62px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('GIORNALE', w / 2, h / 2 + 4);
    });
    {
      const gMat = new THREE.MeshStandardMaterial(gTex ? { map: gTex, roughness: 0.85 } : { color: 0x5d4636, roughness: 0.85 });
      const sp = plane(1.44, 0.38, gMat, KMidX, 2.05, KZ1 + 0.075);
      sp.name = 'ascent-spawn-kiosk-sign';
      box(KX0 + 0.22, 1.81, KZ1 + 0.02, KX1 - 0.22, 2.26, KZ1 + 0.055, kioskWoodDark, 'ascent-spawn-kiosk-sign-board');
    }
    // 亭体碰撞（含挑出的窗台，贴合视觉轮廓）
    col(KX0 - 0.05, KX1 + 0.05, 0, KTop + 0.45, KZ0 - 0.06, KZ1 + 0.27, 'ascent-spawn-kiosk');
    // S16.58b：报刊亭按官方比例改窄拉高（宽 ×0.80、高 ×1.14），再旋转 -0.78 朝西南面向玩家并移到广场中右，
    // 给左侧石阶→桥下中区通道留出足够净宽（避免报刊亭+台阶侧栏把出口夹死）
    {
      const KSX = 0.78, KSY = 1.05, KSZ = 0.88;
      for (let i = kioskStart; i < out.children.length; i++) {
        const m = out.children[i], p = m.position;
        if (p.lengthSq() < 1e-10 && m.geometry && m.geometry.attributes && m.geometry.attributes.position) {
          const attr = m.geometry.attributes.position;
          for (let k = 0; k < attr.count; k++) {
            attr.setX(k, KMidX + (attr.getX(k) - KMidX) * KSX);
            attr.setY(k, attr.getY(k) * KSY);
            attr.setZ(k, KMidZ + (attr.getZ(k) - KMidZ) * KSZ);
          }
          attr.needsUpdate = true;
          if (m.geometry.computeVertexNormals) m.geometry.computeVertexNormals();
          if (m.geometry.computeBoundingBox) m.geometry.computeBoundingBox();
          if (m.geometry.computeBoundingSphere) m.geometry.computeBoundingSphere();
        } else if (m.name === 'ascent-spawn-kiosk-roof') {
          m.geometry.scale(KSZ, KSY, KSX);
          p.x = KMidX + (p.x - KMidX) * KSX; p.y *= KSY; p.z = KMidZ + (p.z - KMidZ) * KSZ;
        } else {
          p.x = KMidX + (p.x - KMidX) * KSX; p.y *= KSY; p.z = KMidZ + (p.z - KMidZ) * KSZ;
          m.scale.x *= KSX; m.scale.y *= KSY; m.scale.z *= KSZ;
        }
      }
      if (colliders) for (let i = kioskColStart; i < colliders.length; i++) {
        const c = colliders[i];
        c.minX = KMidX + (c.minX - KMidX) * KSX; c.maxX = KMidX + (c.maxX - KMidX) * KSX;
        c.minZ = KMidZ + (c.minZ - KMidZ) * KSZ; c.maxZ = KMidZ + (c.maxZ - KMidZ) * KSZ;
        c.minY *= KSY; c.maxY *= KSY;
      }
    }
    rotateCollected(THREE, out, colliders, kioskStart, kioskColStart, new THREE.Vector3(KMidX, 0, KMidZ), -0.78);
    const kdx = 7.40 - KMidX, kdz = 28.50 - KMidZ;
    for (let i = kioskStart; i < out.children.length; i++) { out.children[i].position.x += kdx; out.children[i].position.z += kdz; }
    if (colliders) for (let i = kioskColStart; i < colliders.length; i++) { const c = colliders[i]; c.cx += kdx; c.cz += kdz; c.minX += kdx; c.maxX += kdx; c.minZ += kdz; c.maxZ += kdz; }

    // 3.2 墨绿灯柱：三灯头（一主两副）+ 暖光灯罩 + 低强度暖光
    const LX = 8.45, LZ = 29.72;
    const LAMP_K = 0.80;
    const lampIron = new THREE.MeshStandardMaterial({ color: 0x2c4a3f, roughness: 0.55, metalness: 0.55 });
    const lampGlass = new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffc878, emissiveIntensity: 1.15, roughness: 0.4 });
    const lpost = add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.5 * LAMP_K, 10), lampIron));
    lpost.position.set(LX, 2.25 * LAMP_K, LZ); lpost.name = 'ascent-spawn-lamp-post';
    const lbase = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.5, 10), lampIron));
    lbase.position.set(LX, 0.25, LZ); lbase.name = 'ascent-spawn-lamp-base';
    const lantern = (lx, ly, lz, s = 1) => {
      const g = new THREE.Group(); g.position.set(lx, ly, lz); g.scale.setScalar(s); out.add(g);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.22, 8), lampIron); cap.position.y = 0.34; cap.castShadow = true; g.add(cap);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.34, 6), lampGlass); glass.position.y = 0.06; g.add(glass);
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), lampIron); bottom.position.y = -0.13; g.add(bottom);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.38, 0.03), lampIron); bar.position.set(sx * 0.135, 0.05, sz * 0.135); g.add(bar);
      }
      return g;
    };
    lantern(LX, 4.62 * LAMP_K, LZ, 0.95);
    box(LX - 0.62, 3.86 * LAMP_K, LZ - 0.03, LX - 0.08, 3.93 * LAMP_K, LZ + 0.03, lampIron, 'ascent-spawn-lamp-arm');
    box(LX + 0.08, 3.86 * LAMP_K, LZ - 0.03, LX + 0.62, 3.93 * LAMP_K, LZ + 0.03, lampIron, 'ascent-spawn-lamp-arm');
    lantern(LX - 0.66, 4.02 * LAMP_K, LZ, 0.82);
    lantern(LX + 0.66, 4.02 * LAMP_K, LZ, 0.82);
    const ll = new THREE.PointLight(0xffd79a, 0.55, 7.5, 2); ll.position.set(LX, 3.55, LZ); out.add(ll);
    col(LX - 0.22, LX + 0.22, 0, 4.05, LZ - 0.22, LZ + 0.22, 'ascent-spawn-lamp');

    // 3.3 木条长椅（灯柱右前，面向广场）
    {
      const bx = 6.30, bz = 31.38, ry = -0.55;
      const bg = new THREE.Group(); bg.name = 'ascent-spawn-bench'; bg.position.set(bx, 0, bz); bg.rotation.y = ry; out.add(bg);
      const benchWood = new THREE.MeshStandardMaterial({ color: 0x8a5f3c, roughness: 0.86 });
      const benchIron = new THREE.MeshStandardMaterial({ color: 0x2a2c2c, roughness: 0.6, metalness: 0.5 });
      for (let i = 0; i < 4; i++) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.045, 0.105), benchWood);
        sl.position.set(0, 0.45, -0.18 + i * 0.12); sl.castShadow = true; sl.receiveShadow = true; bg.add(sl);
      }
      for (let i = 0; i < 3; i++) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.10, 0.045), benchWood);
        sl.position.set(0, 0.66 + i * 0.16, 0.30 - i * 0.035); sl.castShadow = true; bg.add(sl);
      }
      for (const sx of [-0.78, 0.78]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.5), benchIron); leg.position.set(sx, 0.225, 0.02); leg.castShadow = true; leg.receiveShadow = true; bg.add(leg);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), benchIron); back.position.set(sx, 0.72, 0.31); back.rotation.x = -0.12; bg.add(back);
      }
      const s = Math.abs(Math.cos(ry)), c = Math.abs(Math.sin(ry));
      const hx = 0.95 * s + 0.35 * c, hz = 0.95 * c + 0.35 * s;
      col(bx - hx, bx + hx, 0, 1.02, bz - hz, bz + hz, 'ascent-spawn-bench');
    }

    // 3.4 纸箱堆（亭右）+ 红色垃圾桶（亭左前）
    {
      const carton = new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.94 });
      const tape = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 });
      box(8.42, 0, 28.25, 9.02, 0.56, 28.83, carton, 'ascent-spawn-box');
      box(8.69, 0.555, 28.25, 8.75, 0.61, 28.83, tape, 'ascent-spawn-box-tape');
      box(9.06, 0, 28.30, 9.56, 0.46, 28.76, carton, 'ascent-spawn-box');
      const b2 = add(new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.36, 0.44), carton)); b2.position.set(8.74, 0.74, 28.54); b2.rotation.y = 0.18; b2.castShadow = true; b2.name = 'ascent-spawn-box';
      col(8.36, 9.62, 0, 0.94, 28.19, 28.89, 'ascent-spawn-boxes');
      const binMat = new THREE.MeshStandardMaterial({ color: 0xa23b32, roughness: 0.62, metalness: 0.25 });
      const binLid = new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.6, metalness: 0.35 });
      const bin = add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.68, 12), binMat)); bin.position.set(5.95, 0.34, 29.72); bin.name = 'ascent-spawn-bin';
      const lid = add(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 12), binLid)); lid.position.set(5.95, 0.72, 29.72); lid.name = 'ascent-spawn-bin-lid';
      col(5.67, 6.23, 0, 0.78, 29.44, 30.00, 'ascent-spawn-bin');
    }

    // 3.5 右前角绿篱（画面右下前景，官方同款圆团灌木，登记碰撞）
    {
      const bushA = new THREE.MeshStandardMaterial({ color: 0x5c7f38, roughness: 0.95 });
      const bushB = new THREE.MeshStandardMaterial({ color: 0x7d9c46, roughness: 0.95 });
      const clumps = [[1.12, 0.30, 35.28, 0.34], [1.40, 0.52, 35.10, 0.36], [1.95, 0.40, 35.02, 0.52], [2.55, 0.48, 34.84, 0.58], [3.15, 0.40, 34.64, 0.50], [2.35, 0.72, 34.68, 0.46], [2.95, 0.28, 35.34, 0.40], [1.58, 0.28, 35.28, 0.38], [2.55, 0.86, 34.92, 0.38], [3.45, 0.30, 35.02, 0.36], [2.30, 0.25, 35.42, 0.34], [1.82, 0.18, 35.36, 0.26], [2.78, 0.22, 34.95, 0.28], [3.28, 0.54, 34.82, 0.28], [2.16, 0.56, 35.26, 0.26], [2.72, 0.66, 35.18, 0.26]];
      clumps.forEach(([px, py, pz, r], i) => {
        const m = add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), i % 2 ? bushB : bushA));
        m.position.set(px, py, pz); m.scale.y = 0.82; m.rotation.set(i * 0.7, i * 1.3, 0.2); m.name = 'ascent-spawn-bush';
      });
      col(1.02, 3.82, 0, 1.12, 34.22, 35.82, 'ascent-spawn-bush');
    }
  }


  // ───────── 4. 中区北侧：官方石拱门洞 + 灰色金属柜 + 源晶青绿踏步灯带 + 拱顶爬藤（参照 uTWphV8UeE.jpg）─────────
  {
    // 4.1 石拱门洞：横跨中区北入口（x -7..4），中间 3.0m 拱洞可正常通行，贴合碰撞分左右墩+拱顶过梁
    const ACX = -1.5, AZ = -7.32, AW = 11.0, AH = 5.0, AQW = 3.0, SPRING = 2.2, THICK = 0.5;
    const archStone = new THREE.MeshStandardMaterial({ color: 0xd9c39a, roughness: 0.92 });
    const archStoneDark = new THREE.MeshStandardMaterial({ color: 0xb79f77, roughness: 0.93 });
    const archStoneLight = new THREE.MeshStandardMaterial({ color: 0xead7b2, roughness: 0.9 });
    {
      const sh = new THREE.Shape();
      sh.moveTo(-AW / 2, 0); sh.lineTo(AW / 2, 0); sh.lineTo(AW / 2, AH); sh.lineTo(-AW / 2, AH); sh.closePath();
      const r = AQW / 2;
      const hole = new THREE.Path();
      hole.moveTo(-r, 0); hole.lineTo(-r, SPRING);
      hole.absarc(0, SPRING, r, Math.PI, 0, true);
      hole.lineTo(r, 0); hole.closePath();
      sh.holes.push(hole);
      const ag = new THREE.ExtrudeGeometry(sh, { depth: THICK, bevelEnabled: false, curveSegments: 18 });
      const am = add(new THREE.Mesh(ag, archStone));
      am.position.set(ACX, 0, AZ - THICK / 2); am.name = 'ascent-mid-arch';
    }
    // 拱券石框（半圆环 + 拱顶石 + 放射券石）
    {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.15, 8, 26, Math.PI), archStoneLight));
      ring.position.set(ACX, SPRING, AZ + THICK / 2 + 0.04); ring.name = 'ascent-mid-arch-ring';
      const key = box(ACX - 0.2, SPRING + 1.48, AZ + THICK / 2, ACX + 0.2, SPRING + 2.02, AZ + THICK / 2 + 0.14, archStoneLight, 'ascent-mid-arch-key');
      for (let i = 1; i <= 6; i++) {
        const a = (i / 7) * Math.PI;
        const vx = ACX + Math.cos(a) * 1.5, vy = SPRING + Math.sin(a) * 1.5;
        const vb = add(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.13), i % 2 ? archStoneLight : archStoneDark));
        vb.position.set(vx, vy, AZ + THICK / 2 + 0.045); vb.rotation.z = a - Math.PI / 2; vb.name = 'ascent-mid-arch-voussoir';
      }
      // 门柱石脚 + 压顶线脚 + 两侧隅石
      for (const sx of [ACX - AQW / 2 - 0.12, ACX + AQW / 2 + 0.12]) {
        box(sx - 0.14, 0, AZ + THICK / 2, sx + 0.14, SPRING + 0.02, AZ + THICK / 2 + 0.1, archStoneLight, 'ascent-mid-arch-pier-trim');
      }
      box(ACX - AW / 2 - 0.05, AH - 0.22, AZ - THICK / 2 - 0.08, ACX + AW / 2 + 0.05, AH + 0.05, AZ + THICK / 2 + 0.1, archStoneDark, 'ascent-mid-arch-cornice');
      // 墙顶赤陶瓦压顶，和两侧屋顶连成一片
      box(ACX - AW / 2 - 0.12, AH + 0.05, AZ - THICK / 2 - 0.14, ACX + AW / 2 + 0.12, AH + 0.24, AZ + THICK / 2 + 0.16, new THREE.MeshStandardMaterial({ color: 0xb5674a, roughness: 0.86 }), 'ascent-mid-arch-roofcap');
      // 墙裙石脚 + 水平腰线 + 分段壁柱（打破整面白墙的空白感）
      box(ACX - AW / 2, 0, AZ + THICK / 2, ACX + AW / 2, 0.82, AZ + THICK / 2 + 0.07, archStoneDark, 'ascent-mid-arch-base');
      box(ACX - AW / 2, 0.82, AZ + THICK / 2, ACX + AW / 2, 0.92, AZ + THICK / 2 + 0.10, archStoneLight, 'ascent-mid-arch-base-cap');
      box(ACX - AW / 2 - 0.02, 2.05, AZ + THICK / 2, ACX - AQW / 2 - 0.28, 2.17, AZ + THICK / 2 + 0.08, archStoneDark, 'ascent-mid-arch-string');
      box(ACX + AQW / 2 + 0.28, 2.05, AZ + THICK / 2, ACX + AW / 2 + 0.02, 2.17, AZ + THICK / 2 + 0.08, archStoneDark, 'ascent-mid-arch-string');
      for (const px of [ACX - AW / 2 + 0.22, ACX - AQW / 2 - 0.55, ACX + AQW / 2 + 0.55, ACX + AW / 2 - 0.22]) {
        box(px - 0.16, 0.08, AZ + THICK / 2, px + 0.16, AH - 0.25, AZ + THICK / 2 + 0.09, archStoneLight, 'ascent-mid-arch-pilaster');
      }
      // 左右侧开间各一扇深色木百叶窗（官方拱门两侧立面）
      for (const wx of [ACX - 3.95, ACX + 3.35]) {
        for (let k = 0; k < 2; k++) {
          box(wx - 0.78, 2.45, AZ + THICK / 2, wx - 0.80 + 0.02, 3.85, AZ + THICK / 2 + 0.06, archStoneDark, 'ascent-mid-arch-window');
        }
        box(wx - 0.62, 2.55, AZ + THICK / 2 + 0.01, wx + 0.62, 3.75, AZ + THICK / 2 + 0.05, new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.8 }), 'ascent-mid-arch-window');
        box(wx - 0.76, 2.42, AZ + THICK / 2, wx + 0.76, 2.52, AZ + THICK / 2 + 0.12, archStoneLight, 'ascent-mid-arch-sill');
        box(wx - 0.74, 3.78, AZ + THICK / 2, wx + 0.74, 3.92, AZ + THICK / 2 + 0.11, archStoneLight, 'ascent-mid-arch-lintel');
        for (const sd of [-1, 1]) {
          const shut = box(wx + sd * 0.66 - 0.14, 2.54, AZ + THICK / 2 + 0.02, wx + sd * 0.66 + 0.14, 3.76, AZ + THICK / 2 + 0.08, new THREE.MeshStandardMaterial({ color: 0x6a4c36, roughness: 0.88 }), 'ascent-mid-arch-shutter');
          for (let k = 0; k < 5; k++) box(wx + sd * 0.66 - 0.12, 2.64 + k * 0.22, AZ + THICK / 2 + 0.08, wx + sd * 0.66 + 0.12, 2.72 + k * 0.22, AZ + THICK / 2 + 0.095, archStoneDark, 'ascent-mid-arch-shutter-slat');
        }
      }
      for (const ex of [ACX - AW / 2, ACX + AW / 2 - 0.42]) {
        for (let k = 0; k < 5; k++) {
          const qy = 0.35 + k * 0.94;
          box(ex - 0.03, qy, AZ + THICK / 2, ex + 0.45, qy + 0.56, AZ + THICK / 2 + 0.035, archStoneLight, 'ascent-mid-arch-quoin');
        }
      }
      // 拱顶爬藤与垂挂枝叶（官方拱门上方有浓密绿植）
      const ivyA = new THREE.MeshStandardMaterial({ color: 0x4c7a3f, roughness: 0.96 });
      const ivyB = new THREE.MeshStandardMaterial({ color: 0x6a9a52, roughness: 0.96 });
      // 贴墙攀援爬藤：压扁的大叶团紧贴拱券外缘与墙顶，向下垂挂，不再是悬浮圆球
      const ivies = [
        [-4.75, 4.55, 0.62, 0.42], [-4.35, 3.85, 0.42, 0.30], [-4.0, 3.25, 0.30, 0.22],
        [-3.55, 4.72, 0.56, 0.36], [-2.75, 4.86, 0.50, 0.32], [-1.5, 4.92, 0.46, 0.26],
        [-0.35, 4.8, 0.54, 0.34], [0.55, 4.45, 0.50, 0.32], [0.95, 3.82, 0.38, 0.26], [1.15, 3.25, 0.26, 0.20],
        [2.35, 4.65, 0.48, 0.30], [3.35, 4.78, 0.44, 0.28], [3.85, 4.2, 0.34, 0.22],
        [-3.82, 4.35, 0.36, 0.22], [0.35, 3.98, 0.30, 0.20], [2.9, 4.3, 0.32, 0.2],
      ];
      ivies.forEach(([ix, iy, rx, ry], i) => {
        const m = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), i % 2 ? ivyB : ivyA));
        m.position.set(ACX + ix, iy, AZ + THICK / 2 + 0.11 + (i % 3) * 0.025);
        m.scale.set(rx * 1.15, ry, 0.16); m.rotation.set(0.1, 0, (i % 5 - 2) * 0.25); m.name = 'ascent-mid-arch-ivy';
      });
    }
    // 碰撞：左墩(-7..-3)、右墩(0..4)、拱顶过梁；中洞 3m 保持通行
    col(-7.0, -3.0, 0, AH, AZ - THICK / 2, AZ + THICK / 2 + 0.1, 'ascent-mid-arch');
    col(0.0, 4.0, 0, AH, AZ - THICK / 2, AZ + THICK / 2 + 0.1, 'ascent-mid-arch');
    col(-3.0, 0.0, SPRING + 1.5, AH, AZ - THICK / 2, AZ + THICK / 2 + 0.1, 'ascent-mid-arch');

    // 4.2 灰色金属双门柜（官方中区左侧，靠西墙 x=-7 朝东）
    {
      const CX0 = -6.96, CX1 = -6.18, CZ0 = -5.62, CZ1 = -4.06, CH = 1.98;
      const cabBody = new THREE.MeshStandardMaterial({ color: 0x778084, roughness: 0.62, metalness: 0.45 });
      const cabDark = new THREE.MeshStandardMaterial({ color: 0x4c555a, roughness: 0.58, metalness: 0.5 });
      const cabLight = new THREE.MeshStandardMaterial({ color: 0x96a0a3, roughness: 0.55, metalness: 0.45 });
      box(CX0, 0.06, CZ0, CX1, CH, CZ1, cabBody, 'ascent-mid-cabinet');
      box(CX0 - 0.02, 0.0, CZ0 - 0.03, CX1 + 0.04, 0.08, CZ1 + 0.03, cabDark, 'ascent-mid-cabinet-plinth');
      box(CX0 - 0.02, CH, CZ0 - 0.04, CX1 + 0.05, CH + 0.07, CZ1 + 0.04, cabLight, 'ascent-mid-cabinet-top');
      // 正面（+X 面朝东）：双门中缝 + 内凹门板 + 把手 + 百叶通风口
      const fx = CX1 + 0.012, midZ = (CZ0 + CZ1) / 2;
      box(fx, 0.14, midZ - 0.018, fx + 0.025, CH - 0.08, midZ + 0.018, cabDark, 'ascent-mid-cabinet-seam');
      for (const [za, zb] of [[CZ0 + 0.08, midZ - 0.04], [midZ + 0.04, CZ1 - 0.08]]) {
        // 凹板外框（略凸）+ 内板（略深）
        box(fx, 0.16, za, fx + 0.02, CH - 0.10, za + 0.045, cabLight, 'ascent-mid-cabinet-frame');
        box(fx, 0.16, zb - 0.045, fx + 0.02, CH - 0.10, zb, cabLight, 'ascent-mid-cabinet-frame');
        box(fx, 0.16, za, fx + 0.02, 0.21, zb, cabLight, 'ascent-mid-cabinet-frame');
        box(fx, CH - 0.15, za, fx + 0.02, CH - 0.10, zb, cabLight, 'ascent-mid-cabinet-frame');
        box(fx - 0.004, 0.21, za + 0.045, fx + 0.012, CH - 0.15, zb - 0.045, cabDark, 'ascent-mid-cabinet-door');
        // 把手
        box(fx + 0.02, 0.95, za + 0.055, fx + 0.055, 1.22, za + 0.10, cabLight, 'ascent-mid-cabinet-handle');
        // 底部百叶
        for (let k = 0; k < 4; k++) box(fx + 0.012, 0.32 + k * 0.075, za + 0.10, fx + 0.03, 0.355 + k * 0.075, zb - 0.10, cabDark, 'ascent-mid-cabinet-vent');
      }
      // 侧面百叶与检修盖
      for (let k = 0; k < 5; k++) box(CX0 + 0.16, 1.35 + k * 0.085, CZ1 + 0.005, CX1 - 0.12, 1.385 + k * 0.085, CZ1 + 0.025, cabDark, 'ascent-mid-cabinet-side-vent');
      col(CX0, CX1 + 0.05, 0, CH + 0.08, CZ0 - 0.04, CZ1 + 0.04, 'ascent-mid-cabinet');
    }

    // 4.3 源晶青绿踏步灯（官方中区右侧台阶侧面的一排青绿发光方块，贴在抬高的东侧平台立面）
    {
      const teal = new THREE.MeshStandardMaterial({ color: 0x39e6cf, emissive: 0x1fd2bd, emissiveIntensity: 1.45, roughness: 0.35 });
      const tealFrame = new THREE.MeshStandardMaterial({ color: 0x243537, roughness: 0.6, metalness: 0.4 });
      const spots = [[-5.75, 0.42], [-5.15, 0.62], [-4.55, 0.82], [-3.95, 1.02], [-3.35, 1.2], [-2.75, 1.2]];
      for (const [sz, sy] of spots) {
        box(8.94, sy - 0.16, sz - 0.16, 8.995, sy + 0.16, sz + 0.16, tealFrame, 'ascent-mid-steplight-frame');
        box(8.92, sy - 0.11, sz - 0.11, 8.945, sy + 0.11, sz + 0.11, teal, 'ascent-mid-steplight');
      }
    }
  }


  // ───────── 5. 官方细节补全：出生点东墙蓝色垂旗（JHJyW9TUNW）+ A 点发电机金色环形徽标（wAjffAXTeh）─────────
  {
    // 5.1 蓝色垂旗：挂在出生点东侧建筑外墙（x=16 西立面）上方，斜挑杆 + 三角垂旗
    const FX = 15.9, FY = 4.35, FZ = 34.25;
    const poleA = new THREE.Vector3(FX, FY, FZ), poleB = new THREE.Vector3(FX - 1.6, FY + 0.88, FZ);
    const pdir = poleB.clone().sub(poleA); const plen = pdir.length();
    const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, plen, 8), new THREE.MeshStandardMaterial({ color: 0x3a3a36, roughness: 0.5, metalness: 0.55 })));
    pole.position.copy(poleA).addScaledVector(pdir, 0.5);
    pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pdir.clone().normalize());
    pole.name = 'ascent-spawn-flag-pole';
    const fin = add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: 0xc9a65c, roughness: 0.35, metalness: 0.7 })));
    fin.position.copy(poleB); fin.name = 'ascent-spawn-flag-finial';
    {
      const sh = new THREE.Shape();
      sh.moveTo(0.0, 0.0); sh.lineTo(1.42, -0.40); sh.lineTo(0.55, -1.12); sh.closePath();
      const fg = new THREE.ShapeGeometry(sh);
      const flagBlue = new THREE.MeshStandardMaterial({ color: 0x355fb5, roughness: 0.86, side: THREE.DoubleSide });
      const flag = add(new THREE.Mesh(fg, flagBlue));
      flag.position.set(FX - 1.58, FY + 0.86, FZ + 0.02); flag.castShadow = false; flag.name = 'ascent-spawn-flag';
      // 浅色折痕条与旗缘，模拟布料垂坠
      const foldSh = new THREE.Shape();
      foldSh.moveTo(0.22, -0.14); foldSh.lineTo(1.10, -0.42); foldSh.lineTo(0.56, -0.88); foldSh.closePath();
      const fold = add(new THREE.Mesh(new THREE.ShapeGeometry(foldSh), new THREE.MeshStandardMaterial({ color: 0x4f7ad0, roughness: 0.86, side: THREE.DoubleSide })));
      fold.position.set(FX - 1.58, FY + 0.86, FZ + 0.035); fold.castShadow = false; fold.name = 'ascent-spawn-flag-fold';
    }
    col(FX - 1.62, FX + 0.02, FY - 0.35, FY + 1.0, FZ - 0.06, FZ + 0.06, 'ascent-spawn-flag');

    // 5.2 A 点发电机金色环形徽标（官方黑色发电机正/侧面有金色分段环+三角标志），贴在发电机外表面
    const emblemTex = canvasTex(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      // 深色底圆
      c.fillStyle = '#23272b'; c.beginPath(); c.arc(cx, cy, 122, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#121416'; c.lineWidth = 8; c.beginPath(); c.arc(cx, cy, 118, 0, Math.PI * 2); c.stroke();
      // 12 段金色梯形花瓣环
      c.save(); c.translate(cx, cy);
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.fillStyle = i % 2 ? '#e6b64a' : '#d29c33';
        c.beginPath();
        c.moveTo(46, -11); c.lineTo(100, -26); c.lineTo(104, 24); c.lineTo(46, 12); c.closePath(); c.fill();
        c.strokeStyle = '#5c4218'; c.lineWidth = 3; c.stroke();
      }
      c.restore();
      // 内环 + 中心黑色圆盘 + 金色小三角
      c.fillStyle = '#262b2e'; c.beginPath(); c.arc(cx, cy, 48, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#e6b64a'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 44, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#e6b64a'; c.beginPath(); c.moveTo(cx, cy - 24); c.lineTo(cx + 22, cy + 16); c.lineTo(cx - 22, cy + 16); c.closePath(); c.fill();
      c.fillStyle = '#262b2e'; c.beginPath(); c.moveTo(cx, cy - 4); c.lineTo(cx + 9, cy + 12); c.lineTo(cx - 9, cy + 12); c.closePath(); c.fill();
    });
    const emblemMat = emblemTex
      ? new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, alphaTest: 0.15, side: THREE.FrontSide })
      : new THREE.MeshBasicMaterial({ color: 0xd8a53c });
    // 发电机世界包围盒：x 32..33, z -22..-19, y 3.2..5.0
    const eFront = plane(1.05, 1.05, emblemMat, 32.5, 4.28, -18.985, 0);
    eFront.name = 'ascent-asite-generator-emblem'; eFront.castShadow = false;
    const eEast = plane(1.05, 1.05, emblemMat, 33.012, 4.28, -20.5, Math.PI / 2);
    eEast.name = 'ascent-asite-generator-emblem'; eEast.castShadow = false;
    // 徽标下方小号警示楔形（金色小三角）
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xf0c04a });
    for (const [wy, ws] of [[3.62, 0.3], [5.02, 0.22]]) {
      const tri = add(new THREE.Mesh(new THREE.CircleGeometry(ws, 3), warnMat));
      tri.position.set(32.5, wy, -18.982); tri.rotation.z = wy < 4 ? Math.PI : 0; tri.castShadow = false; tri.name = 'ascent-asite-generator-mark';
    }
  }


  // ───────── 6. B 点官方细节（febbE6kwBx）：船屋石匾 + 南墙矮拱木酒窖门 + 砖墙顶石栏杆/垂挂爬藤 ─────────
  {
    const bStoneL = new THREE.MeshStandardMaterial({ color: 0xd8c8a8, roughness: 0.9 });
    const bStoneD = new THREE.MeshStandardMaterial({ color: 0x9f8f74, roughness: 0.92 });
    const bWood = new THREE.MeshStandardMaterial({ color: 0x5e4632, roughness: 0.88 });
    const bWoodD = new THREE.MeshStandardMaterial({ color: 0x3f2f22, roughness: 0.9 });
    const bIron = new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.55, metalness: 0.55 });
    const vineA = new THREE.MeshStandardMaterial({ color: 0x476f38, roughness: 0.96 });
    const vineB = new THREE.MeshStandardMaterial({ color: 0x668f4b, roughness: 0.96 });

    // 6.1 船屋拱门上方石匾（两拱中央上方，浅石底 + 凹刻铭文条）
    box(-41.04, 5.02, -27.0, -40.95, 5.56, -25.0, bStoneL, 'ascent-bsite-plaque');
    box(-40.955, 5.10, -26.86, -40.93, 5.48, -25.14, bStoneD, 'ascent-bsite-plaque-inset');
    for (let i = 0; i < 5; i++) {
      const gw = 0.16 + (i % 2) * 0.08;
      box(-40.94, 5.22 + (i % 2) * 0.1, -26.72 + i * 0.34, -40.922, 5.28 + (i % 2) * 0.1, -26.72 + i * 0.34 + gw, bStoneL, 'ascent-bsite-plaque-glyph');
    }

    // 6.2 南墙矮拱木酒窖门（贴内墙面 z=-16，朝北 -Z）：石拱框 + 木板门 + 铁箍
    {
      const DX = -35.6, DZ = -16.04, R = 0.78, SPR = 0.58;
      const ds = new THREE.Shape();
      ds.moveTo(-R, -0.12); ds.lineTo(R, -0.12); ds.lineTo(R, SPR);
      ds.absarc(0, SPR, R, 0, Math.PI, false); ds.lineTo(-R, -0.12); ds.closePath();
      const dg = new THREE.ExtrudeGeometry(ds, { depth: 0.07, bevelEnabled: false, curveSegments: 16 });
      const door = add(new THREE.Mesh(dg, bWood));
      door.position.set(DX, 0.02, DZ - 0.02); door.rotation.y = Math.PI; door.name = 'ascent-bsite-cellar-door';
      // 竖向木板缝 + 两条铁箍
      for (let i = -2; i <= 2; i++) box(DX + i * 0.29 - 0.02, 0.0, DZ + 0.012, DX + i * 0.29 + 0.02, SPR + 0.32, DZ + 0.03, bWoodD, 'ascent-bsite-cellar-plank');
      for (const by of [0.32, 0.82]) box(DX - R + 0.04, by, DZ + 0.02, DX + R - 0.04, by + 0.07, DZ + 0.045, bIron, 'ascent-bsite-cellar-band');
      // 石拱框
      const cring = add(new THREE.Mesh(new THREE.TorusGeometry(R + 0.06, 0.11, 8, 22, Math.PI), bStoneL));
      cring.position.set(DX, SPR + 0.02, DZ + 0.03); cring.name = 'ascent-bsite-cellar-arch';
      for (const sx of [-1, 1]) box(DX + sx * (R + 0.06) - 0.12, 0, DZ, DX + sx * (R + 0.06) + 0.12, SPR + 0.06, DZ + 0.12, bStoneL, 'ascent-bsite-cellar-jamb');
      // 门槛石阶
      box(DX - R - 0.2, 0, DZ - 0.02, DX + R + 0.2, 0.1, DZ + 0.35, bStoneD, 'ascent-bsite-cellar-step');
    }

    // 6.3 南墙顶石栏杆（横贯 B 点南侧砖墙顶部，官方阳台式石栏杆）
    {
      const RX0 = -40.4, RX1 = -24.6, RY = 5.02, RZ = -15.78;
      box(RX0, RY + 0.52, RZ - 0.16, RX1, RY + 0.68, RZ + 0.16, bStoneL, 'ascent-bsite-balustrade-rail');
      box(RX0, RY - 0.02, RZ - 0.14, RX1, RY + 0.12, RZ + 0.14, bStoneD, 'ascent-bsite-balustrade-base');
      for (let x = RX0 + 0.35; x < RX1 - 0.2; x += 0.62) {
        box(x - 0.08, RY + 0.12, RZ - 0.08, x + 0.08, RY + 0.52, RZ + 0.08, bStoneL, 'ascent-bsite-baluster');
        box(x - 0.115, RY + 0.24, RZ - 0.115, x + 0.115, RY + 0.38, RZ + 0.115, bStoneL, 'ascent-bsite-baluster-belly');
      }
    }

    // 6.4 垂挂爬藤：沿船屋立面顶沿与南/北砖墙顶沿成片垂落（压扁叶团紧贴墙面）
    const vines = [
      // 船屋立面 (朝向 +X，压扁 X)
      [-40.92, 5.72, -31.5, 0.16, 0.62, 0.86, 0], [-40.92, 5.42, -31.15, 0.14, 0.46, 0.55, 1], [-40.92, 5.86, -28.4, 0.16, 0.5, 0.72, 1],
      [-40.92, 5.78, -23.2, 0.16, 0.56, 0.8, 0], [-40.92, 5.46, -22.75, 0.14, 0.44, 0.5, 1], [-40.92, 5.88, -20.9, 0.16, 0.52, 0.62, 0],
      // 南墙内侧 (z=-16，压扁 Z)
      [-39.2, 5.42, -15.96, 0.85, 0.46, 0.15, 1], [-37.9, 5.6, -15.95, 0.75, 0.42, 0.15, 0], [-33.8, 5.4, -15.96, 0.9, 0.48, 0.15, 0], [-32.4, 5.66, -15.95, 0.8, 0.44, 0.15, 1], [-29.6, 5.55, -15.96, 0.95, 0.5, 0.15, 0], [-28.1, 5.8, -15.95, 0.72, 0.38, 0.15, 1],
      // 北墙内侧 (z=-33，压扁 Z)
      [-38.2, 5.15, -33.04, 0.9, 0.44, 0.15, 0], [-36.6, 5.0, -33.05, 0.78, 0.36, 0.15, 1], [-30.2, 5.06, -33.04, 0.86, 0.42, 0.15, 0], [-28.4, 5.12, -33.05, 0.7, 0.34, 0.15, 1],
    ];
    vines.forEach(([vx, vy, vz, sx, sy, sz, m], i) => {
      const vm = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m ? vineB : vineA));
      vm.position.set(vx, vy, vz); vm.scale.set(sx, sy, sz); vm.rotation.set(0.2 * i, i * 0.6, 0.15 * (i % 3)); vm.name = 'ascent-bsite-vine';
    });
    // 垂藤：从顶沿向下挂的细长叶串
    const trails = [[-40.9, 4.95, -31.45], [-40.9, 5.0, -23.0], [-40.9, 5.05, -20.85], [-38.1, 4.9, -15.95], [-29.5, 4.95, -15.95], [-36.7, 4.55, -33.05]];
    trails.forEach(([tx, ty, tz], i) => {
      for (let k = 0; k < 3; k++) {
        const vm = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), k % 2 ? vineA : vineB));
        const narrow = Math.abs(tx) > 40 ? [0.14, 0.28, 0.34] : [0.32, 0.28, 0.14];
        vm.position.set(tx, ty - k * 0.26, tz); vm.scale.set(narrow[0], narrow[1] * (1 - k * 0.15), narrow[2]); vm.rotation.y = i + k; vm.name = 'ascent-bsite-vine';
      }
    });
  }


  // ───────── 7. A 点大教堂墙脚官方植被（wAjffAXTeh）：贴西立面墙根攀援爬藤 + 地缝杂草丛 ─────────
  {
    const aIvyA = new THREE.MeshStandardMaterial({ color: 0x4a7339, roughness: 0.96 });
    const aIvyB = new THREE.MeshStandardMaterial({ color: 0x6d9750, roughness: 0.96 });
    const aGrass = new THREE.MeshStandardMaterial({ color: 0x5a8440, roughness: 0.97 });
    // 贴大教堂西立面实际前缘（x≈45.13，朝西 -X，压扁 X）的攀援藤团：仅落在拱门两侧实墙开间（门洞 z -21.7..-16.3 不遮挡）
    const wallIvy = [
      // 左开间 z -27..-22.4
      [-26.7, 4.02, 0.38, 0.48, 0], [-26.1, 3.62, 0.27, 0.36, 1], [-24.6, 3.88, 0.34, 0.42, 1], [-24.0, 3.56, 0.26, 0.32, 0],
      [-23.1, 4.08, 0.32, 0.4, 0], [-22.75, 3.66, 0.22, 0.28, 1],
      // 右开间 z -15.5..-9
      [-15.2, 3.92, 0.34, 0.42, 0], [-14.6, 3.58, 0.26, 0.32, 1], [-13.3, 4.06, 0.36, 0.44, 1],
      [-12.7, 3.62, 0.25, 0.32, 0], [-11.4, 3.84, 0.32, 0.38, 0], [-10.8, 3.54, 0.23, 0.28, 1],
      [-9.8, 3.74, 0.28, 0.34, 0], [-9.2, 3.5, 0.22, 0.26, 1],
    ];
    wallIvy.forEach(([vz, vy, ry, rz, m], i) => {
      const vm = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m ? aIvyB : aIvyA));
      vm.position.set(45.05 - (i % 3) * 0.015, vy, vz); vm.scale.set(0.14, ry, rz); vm.rotation.x = i * 0.7; vm.name = 'ascent-asite-ivy';
    });
    // 墙脚地缝杂草丛（低矮贴地，贴着大教堂墙根 20~55cm 内，不挡路）
    const grassTufts = [[44.85, -26.5, 0.34], [44.7, -25.5, 0.26], [44.82, -24.2, 0.3], [44.68, -23.0, 0.36], [44.9, -22.55, 0.22], [44.8, -15.3, 0.3], [44.68, -14.3, 0.26], [44.88, -13.0, 0.34], [44.72, -11.9, 0.28], [44.86, -10.6, 0.3], [44.74, -9.5, 0.24]];
    grassTufts.forEach(([gx, gz, gr], i) => {
      for (let k = 0; k < 3; k++) {
        const gm = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), aGrass));
        gm.position.set(gx + (k - 1) * 0.12, 3.2 + 0.11, gz + ((k + i) % 2 ? 0.09 : -0.07));
        gm.scale.set(0.19 * (1 - k * 0.12), 0.17 + k * 0.04, 0.15); gm.rotation.y = i * 0.8 + k; gm.name = 'ascent-asite-grass';
      }
    });
  }

  group.add(out);
  return { bar: true, well: { x: WX, z: WZ } };
}