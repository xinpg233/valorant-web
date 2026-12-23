// S10 技能图标（Canvas 2D 程序化绘制，无外部图片、无皮肤元素）
// 按技能原语家族绘制 14 类图形：烟雾 / 墙 / 区域 / 爆破 / 闪光 / 位移 / 治疗 / 强化 / 侦察 / 震荡 / 压制 / 部署 / 腐坏 / 通用
import { skillIconPath } from './agent-portraits.js?v=af888040';
import { skillFamily } from '../agents/skills.js?v=b669b4bc';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y); ctx.lineTo(x + w - q, y); ctx.quadraticCurveTo(x + w, y, x + w, y + q);
  ctx.lineTo(x + w, y + h - q); ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - q);
  ctx.lineTo(x, y + q); ctx.quadraticCurveTo(x, y, x + q, y); ctx.closePath();
}

function hashType(type) {
  let h = 0;
  for (let i = 0; i < type.length; i++) h = (h * 31 + type.charCodeAt(i)) >>> 0;
  return h;
}

export function drawSkillIcon(canvas, type, opts = {}) {
  if (!canvas || !canvas.getContext) return null;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const s = Math.min(w, h) / 100;
  const color = opts.color || '#ece8e1';
  const accent = opts.accent || '#5fe3d0';
  const family = opts.family || skillFamily(type);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate((w - 100 * s) / 2, (h - 100 * s) / 2);
  ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 4.2;

  const glow = (c, blur = 10) => { ctx.shadowColor = c; ctx.shadowBlur = blur; };
  const noGlow = () => { ctx.shadowBlur = 0; };
  const seed = hashType(type);
  const variants = 4;
  const v = seed % variants;

  switch (family) {
    case 'smoke': {
      ctx.fillStyle = color; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(38, 54, 17, 0, TAU); ctx.arc(60, 44, 20, 0, TAU); ctx.arc(68, 59, 13, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(48, 65, 14, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = accent; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(26, 74); ctx.lineTo(26, 62); ctx.moveTo(20, 68); ctx.lineTo(26, 62); ctx.lineTo(32, 68);
      ctx.moveTo(74, 74); ctx.lineTo(74, 62); ctx.moveTo(68, 68); ctx.lineTo(74, 62); ctx.lineTo(80, 68); ctx.stroke();
      break;
    }
    case 'wall': {
      glow(accent, 8);
      ctx.strokeStyle = color; ctx.lineWidth = 4;
      for (let r = 0; r < 3; r++) {
        const y = 34 + r * 16;
        const off = r % 2 ? -10 : 0;
        for (let c = 0; c < 3; c++) {
          const x = 24 + c * 22 + off;
          if (x + 18 > 80) continue;
          rr(ctx, x, y, 18, 13, 2); ctx.stroke();
          if ((c + r + v) % 2 === 0) { ctx.globalAlpha = 0.22; ctx.fillRect(x + 2, y + 2, 14, 9); ctx.globalAlpha = 1; }
        }
      }
      ctx.strokeStyle = accent; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(16, 84); ctx.lineTo(84, 84); ctx.stroke();
      noGlow();
      break;
    }
    case 'zone': {
      glow('#ff7a45', 12);
      ctx.strokeStyle = '#ff9b63'; ctx.beginPath(); ctx.arc(50, 60, 24, -0.25, Math.PI + 0.25); ctx.stroke();
      ctx.strokeStyle = accent; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(50, 60, 16, 0.2, Math.PI - 0.1); ctx.stroke();
      ctx.fillStyle = '#ff9b63';
      ctx.beginPath(); ctx.moveTo(50, 26); ctx.bezierCurveTo(64, 42, 64, 52, 50, 54); ctx.bezierCurveTo(36, 52, 36, 42, 50, 26); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(50, 61, 7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      noGlow();
      break;
    }
    case 'explosive': {
      glow('#ffb14a', 12);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU - Math.PI / 2, r = i % 2 ? 16 : (i % 4 === 0 ? 33 : 25);
        const x = 50 + Math.cos(a) * r, y = 52 + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#141a20'; ctx.beginPath(); ctx.arc(50, 52, 7, 0, TAU); ctx.fill();
      noGlow(); ctx.strokeStyle = accent; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(50, 12, 5, 0.2, Math.PI - 0.2); ctx.stroke();
      break;
    }
    case 'flash': {
      glow('#ffe27a', 14);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(50, 50, 13, 0, TAU); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + v * 0.3;
        ctx.beginPath(); ctx.moveTo(50 + Math.cos(a) * 20, 50 + Math.sin(a) * 20);
        ctx.lineTo(50 + Math.cos(a) * (i % 2 ? 30 : 35), 50 + Math.sin(a) * (i % 2 ? 30 : 35)); ctx.stroke();
      }
      noGlow();
      break;
    }
    case 'mobility': {
      ctx.strokeStyle = color; ctx.lineWidth = 4.6;
      for (let i = 0; i < 3; i++) {
        const x = 28 + i * 16;
        ctx.globalAlpha = 0.45 + i * 0.27;
        ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x + 14, 50); ctx.lineTo(x, 66); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = accent; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(24, 76); ctx.quadraticCurveTo(50, 86, 76, 76); ctx.stroke();
      break;
    }
    case 'heal': {
      glow(accent, 10);
      ctx.fillStyle = accent; rr(ctx, 40, 22, 20, 56, 4); ctx.fill();
      rr(ctx, 22, 40, 56, 20, 4); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 3.2; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(50, 50, 34, 0.35, 1.2); ctx.stroke(); ctx.beginPath(); ctx.arc(50, 50, 34, Math.PI + 0.35, Math.PI + 1.2); ctx.stroke();
      ctx.globalAlpha = 1; noGlow();
      break;
    }
    case 'buff': {
      glow(accent, 10);
      ctx.strokeStyle = color; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(50, 18); ctx.lineTo(76, 28); ctx.lineTo(74, 54); ctx.quadraticCurveTo(68, 74, 50, 84);
      ctx.quadraticCurveTo(32, 74, 26, 54); ctx.lineTo(24, 28); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = accent; ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = accent; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(50, 64); ctx.lineTo(50, 36); ctx.moveTo(38, 47); ctx.lineTo(50, 35); ctx.lineTo(62, 47); ctx.stroke();
      noGlow();
      break;
    }
    case 'recon': {
      glow(accent, 8);
      ctx.strokeStyle = color; ctx.beginPath();
      ctx.moveTo(16, 50); ctx.quadraticCurveTo(50, 20, 84, 50); ctx.quadraticCurveTo(50, 80, 16, 50); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(50, 50, 12, 0, TAU); ctx.fill();
      ctx.fillStyle = '#131a20'; ctx.beginPath(); ctx.arc(50 + (v - 1.5) * 2, 50, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(50 + (v - 1.5) * 2 - 1.5, 48.5, 1.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(50, 50, 30, -0.55, 0.55); ctx.stroke(); ctx.beginPath(); ctx.arc(50, 50, 30, Math.PI - 0.55, Math.PI + 0.55); ctx.stroke();
      noGlow();
      break;
    }
    case 'stun': {
      ctx.strokeStyle = color; ctx.lineWidth = 4.4;
      ctx.beginPath();
      for (let i = 0; i <= 46; i++) {
        const a = i * 0.32, r = 4 + i * 0.78;
        const x = 50 + Math.cos(a) * r, y = 50 + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = accent; ctx.lineWidth = 3.2;
      for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3 + 0.6;
        ctx.beginPath(); ctx.moveTo(50 + Math.cos(a) * 31, 50 + Math.sin(a) * 31); ctx.lineTo(50 + Math.cos(a) * 40, 50 + Math.sin(a) * 40); ctx.stroke();
      }
      break;
    }
    case 'suppress': {
      ctx.strokeStyle = color; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(50, 50, 31, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(29, 29); ctx.lineTo(71, 71); ctx.stroke();
      ctx.strokeStyle = accent; ctx.lineWidth = 4;
      rr(ctx, 30, 42, 40, 26, 4); ctx.stroke();
      ctx.beginPath(); ctx.arc(50, 42, 11, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(50, 55, 4, 0, TAU); ctx.fill();
      break;
    }
    case 'deploy': {
      ctx.strokeStyle = color; ctx.lineWidth = 4.2;
      rr(ctx, 24, 44, 52, 28, 4); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(50, 56, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(50, 44); ctx.lineTo(50, 26); ctx.moveTo(38, 26); ctx.lineTo(62, 26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(32, 72); ctx.lineTo(26, 84); ctx.moveTo(68, 72); ctx.lineTo(74, 84); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(68, 32, 5, 0, TAU); ctx.fill();
      break;
    }
    case 'debuff': {
      ctx.strokeStyle = color; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(50, 42, 22, 0, TAU); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(42, 40, 4, 0, TAU); ctx.arc(58, 40, 4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(42, 55); ctx.quadraticCurveTo(50, 49, 58, 55); ctx.quadraticCurveTo(50, 61, 42, 55); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(50, 66); ctx.quadraticCurveTo(62, 80, 50, 86); ctx.quadraticCurveTo(38, 80, 50, 66); ctx.fill();
      break;
    }
    default: {
      ctx.strokeStyle = color; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(50, 16); ctx.lineTo(82, 50); ctx.lineTo(50, 84); ctx.lineTo(18, 50); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(50, 50, 10, 0, TAU); ctx.fill();
      break;
    }
  }

  // 角标：右上角技能槽字母 / 充能点由购买菜单与 HUD 额外叠加，图标本体保持纯图形
  ctx.restore();
  return canvas;
}

// S16.11：优先使用官方技能图标（按特工 + 槽位），无官方图时回退到本地绘制的按原语类型图标
export function skillIconURL(agentId, slot, type, opts = {}) {
  if (agentId && slot && /^[a-z0-9_]+$/.test(agentId) && /^[cqex]$/.test(slot)) return skillIconPath(agentId, slot);
  return skillIconDataURL(type, opts);
}

export function skillIconDataURL(type, opts = {}) {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = opts.width || 128; c.height = opts.height || 96;
  drawSkillIcon(c, type, opts);
  return c.toDataURL('image/png');
}