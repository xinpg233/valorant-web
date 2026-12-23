// S12 原皮武器侧视剪影图标（Canvas 2D，纯代码绘制，不使用皮肤素材）
// drawWeaponIcon(canvas, weaponId, opts) —— 所有图标按 160×48 逻辑坐标绘制并自适应缩放。
const CAT = {
  classic: 'pistol', shorty: 'sawed', frenzy: 'pistol', ghost: 'silenced', tracer: 'pistol', sheriff: 'revolver',
  stinger: 'smg', spectre: 'silenced_smg', bucky: 'shotgun', judge: 'auto_shotgun',
  bulldog: 'bullpup', guardian: 'rifle_long', phantom: 'silenced_rifle', feral: 'ribbon', vandal: 'rifle',
  marshal: 'sniper_short', outlaw: 'double_sniper', operator: 'sniper', ares: 'lmg', odin: 'lmg_heavy',
  knife: 'knife', spike: 'spike',
};
function shapes(ctx, kind, c) {
  ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 1.4; ctx.lineJoin = 'miter';
  const R = (x, y, w, h) => ctx.fillRect(x, y, w, h);
  const P = (pts, close = true) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (close) ctx.closePath(); ctx.fill(); };
  const L = (x1, y1, x2, y2, w = 2) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  switch (kind) {
    case 'pistol':
      R(34, 14, 84, 9); R(112, 15, 22, 5); P([[46, 23], [76, 23], [70, 42], [51, 44], [44, 40]]); P([[74, 23], [88, 23], [84, 40], [73, 40]]); R(36, 12, 10, 3); R(56, 9, 28, 4); R(96, 10, 4, 4); R(40, 21, 30, 2);
      break;
    case 'sawed':
      R(26, 19, 94, 8); R(118, 20, 14, 6); R(34, 27, 36, 5); P([[54, 27], [84, 27], [74, 43], [58, 43]]); R(40, 16, 6, 3); R(96, 16, 16, 3); R(22, 18, 6, 10);
      break;
    case 'silenced':
      R(38, 13, 62, 10); R(98, 16, 48, 5); P([[46, 23], [72, 23], [67, 42], [52, 43], [45, 39]]); R(48, 9, 26, 4); R(92, 23, 5, 8); R(34, 17, 5, 4);
      break;
    case 'revolver':
      R(32, 15, 70, 8); R(100, 14, 34, 6); R(128, 12, 4, 3); R(46, 9, 30, 5); P([[48, 23], [74, 23], [67, 43], [52, 43], [46, 38]]); ctx.beginPath(); ctx.arc(88, 24, 8, 0, 6.3); ctx.fill(); R(84, 24, 8, 16);
      break;
    case 'smg':
      R(30, 16, 88, 11); R(118, 19, 18, 5); P([[46, 27], [68, 27], [64, 44], [49, 44]]); R(76, 27, 11, 16); R(94, 27, 8, 12); R(18, 17, 14, 5); R(24, 22, 3, 7); R(48, 11, 34, 5); R(112, 14, 6, 3);
      break;
    case 'silenced_smg':
      R(30, 16, 80, 11); R(108, 18, 36, 7); P([[46, 27], [68, 27], [64, 44], [49, 44]]); R(78, 27, 12, 16); R(96, 27, 7, 10); R(18, 17, 14, 5); R(48, 11, 34, 5);
      break;
    case 'shotgun':
      R(26, 18, 108, 7); R(62, 25, 70, 6); R(128, 17, 10, 9); P([[42, 25], [62, 25], [56, 42], [46, 42]]); R(18, 19, 12, 11); P([[70, 31], [96, 31], [92, 39], [74, 39]]); R(50, 14, 18, 4);
      break;
    case 'auto_shotgun':
      R(28, 17, 102, 9); R(126, 19, 10, 6); P([[44, 26], [64, 26], [61, 43], [49, 43]]); R(68, 26, 26, 14); R(98, 26, 12, 12); R(18, 17, 12, 5); R(46, 12, 32, 5); R(118, 26, 5, 7);
      break;
    case 'bullpup':
      R(24, 17, 112, 11); R(130, 19, 16, 5); P([[42, 28], [60, 28], [57, 43], [47, 43]]); R(76, 28, 9, 14); R(92, 15, 30, 5); R(16, 18, 8, 9); P([[70, 12], [112, 12], [120, 17], [68, 17]]);
      break;
    case 'rifle_long':
      R(20, 17, 116, 9); R(130, 19, 18, 4); P([[42, 26], [62, 26], [57, 43], [47, 43]]); R(74, 26, 9, 15); R(30, 13, 44, 4); R(98, 13, 6, 4); P([[14, 17], [26, 15], [26, 26], [14, 25]]); R(110, 26, 6, 8);
      break;
    case 'rifle':
      R(24, 17, 102, 10); R(122, 19, 14, 3); R(134, 17, 5, 7); P([[42, 27], [62, 27], [55, 43], [46, 43]]); ctx.beginPath(); ctx.moveTo(68, 27); ctx.quadraticCurveTo(70, 43, 82, 43); ctx.lineTo(82, 27); ctx.fill(); R(94, 27, 9, 15); P([[14, 17], [26, 14], [26, 28], [15, 29]]); R(48, 12, 22, 4); R(92, 12, 4, 5); R(40, 25, 26, 2);
      break;
    case 'ribbon': // 悍狼：修长机匣 + 顶部拉杆/瞄具
      R(22, 17, 108, 8); R(128, 19, 18, 3); P([[44, 25], [62, 25], [56, 43], [47, 43]]); R(76, 25, 8, 15); R(24, 13, 40, 3); R(74, 12, 22, 4); P([[12, 17], [24, 14], [24, 27], [13, 28]]);
      break;
    case 'silenced_rifle':
      R(26, 17, 92, 10); R(116, 19, 38, 5); P([[44, 27], [64, 27], [58, 43], [48, 43]]); ctx.beginPath(); ctx.moveTo(70, 27); ctx.quadraticCurveTo(72, 43, 84, 43); ctx.lineTo(84, 27); ctx.fill(); R(96, 27, 8, 14); P([[16, 17], [28, 14], [28, 28], [17, 29]]); R(48, 12, 24, 4);
      break;
    case 'sniper_short':
      R(22, 18, 112, 7); R(132, 20, 16, 3); P([[42, 25], [60, 25], [55, 42], [46, 42]]); R(72, 25, 9, 13); R(20, 13, 16, 4); R(50, 11, 46, 5); ctx.beginPath(); ctx.arc(96, 13, 4, 0, 6.3); ctx.fill(); P([[12, 18], [24, 15], [24, 26], [13, 26]]);
      break;
    case 'double_sniper':
      R(24, 16, 104, 9); R(126, 18, 22, 4); P([[44, 25], [62, 25], [56, 43], [47, 43]]); R(70, 25, 8, 13); R(84, 25, 8, 13); R(48, 11, 50, 5); ctx.beginPath(); ctx.arc(102, 13, 4, 0, 6.3); ctx.fill(); P([[14, 16], [26, 13], [26, 26], [15, 27]]);
      break;
    case 'sniper':
      R(20, 17, 116, 8); R(134, 19, 16, 4); P([[42, 25], [60, 25], [55, 43], [46, 43]]); R(72, 25, 9, 15); R(96, 25, 8, 13); R(46, 11, 56, 6); R(44, 10, 10, 8); R(94, 10, 10, 8); P([[10, 17], [22, 14], [22, 26], [11, 28]]);
      break;
    case 'lmg':
      R(20, 16, 110, 12); R(128, 19, 18, 5); P([[42, 28], [62, 28], [56, 43], [47, 43]]); R(66, 28, 26, 12); R(96, 28, 9, 12); R(16, 17, 8, 9); R(48, 11, 34, 5);
      break;
    case 'lmg_heavy':
      R(18, 15, 116, 14); R(132, 19, 16, 6); P([[42, 29], [62, 29], [56, 44], [47, 44]]); R(64, 29, 32, 13); R(100, 29, 9, 12); R(14, 16, 10, 10); R(44, 10, 44, 5); R(106, 16, 22, 4);
      break;
    case 'knife':
      P([[34, 20], [112, 13], [140, 20], [114, 25], [60, 26], [34, 25]]); R(20, 20, 18, 6); R(16, 19, 5, 8); P([[36, 26], [42, 30], [48, 26]]);
      break;
    case 'spike':
      P([[56, 12], [104, 12], [112, 22], [102, 40], [58, 40], [48, 22]]); R(66, 8, 28, 5); R(74, 40, 12, 5); ctx.clearRect(70, 18, 6, 14); ctx.clearRect(84, 18, 6, 14); ctx.clearRect(78, 32, 4, 4);
      break;
    default:
      R(34, 16, 82, 10); P([[48, 26], [68, 26], [62, 42], [51, 42]]); R(110, 18, 24, 5);
  }
}
export function drawWeaponIcon(canvas, weaponId, opts = {}) {
  if (!canvas) return;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const cw = opts.width || canvas.clientWidth || 80, ch = opts.height || canvas.clientHeight || 24;
  const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const sc = Math.min(W / 160, H / 48) * (opts.scale || 1.0);
  ctx.save();
  ctx.translate((W - 160 * sc) / 2, (H - 48 * sc) / 2);
  ctx.scale(sc, sc);
  const kind = CAT[weaponId] || CAT.classic;
  const c = opts.color || '#ece8e1';
  if (opts.glow) { ctx.shadowColor = opts.glow; ctx.shadowBlur = 6; }
  shapes(ctx, kind, c);
  ctx.restore();
}
export function weaponIconKind(id) { return CAT[id] || CAT.classic; }
