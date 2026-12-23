// S16.10 触屏操控层（参照《无畏契约：源能行动》对局内界面重做；仅触摸设备创建，桌面端不渲染）
// 手瓦界面语言：圆形半透明黑底按钮 + 白色图标 + 按钮下方小字标签；
//   射击：左中「左开火」大圆 + 右下「右开火」大圆（子弹图标）；
//   常规移动：左下大圆摇杆（内圈虚线 = 静步区，推在内圈自动静步）+ 旁边「静步」持续移动开关；
//   右侧：瞄准（准星圆，右上）、技能弧（C/Q/E 小圆 + 金色 X 大招，由 .bm-touch #bm-skills 重排）、跳/蹲竖排；
//   底部：换弹 / 切枪 / 互动 / 购买（购物车方框+金币条）/ 大招金圈居右；右上：齿轮（菜单）；左上：小地图。
// 交互走 Pointer Events，按 pointerId 区分多指：摇杆、视角、开火可同时按。
// 按钮 spec：{ id, icon?, label?, cls?, toggle?:'walk', onDown?, onUp?, active?():bool, visible?():bool }

import { applyTouchLayout, getTouch } from './touch-layout.js?v=addb4d65';

let styleInjected = false;

// 白色图标（currentColor，24×24）
const ICONS = {
  fire: '<svg viewBox="0 0 24 24"><g transform="rotate(42 12 12)"><path d="M12 1.5c2.4 2.1 3.5 4.6 3.5 7.4V10H8.5V8.9c0-2.8 1.1-5.3 3.5-7.4z" fill="currentColor"/><path d="M7.5 10h9v7.1h-9z" fill="currentColor"/><path d="M6.3 17.1h11.4v2.2H6.3z" fill="currentColor" opacity=".82"/><path d="M8.1 19.3h7.8v2.6H8.1z" fill="currentColor" opacity=".55"/></g></svg>',
  ads: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 1.6v4.3M12 18.1v4.3M1.6 12h4.3M18.1 12h4.3" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
  reload: '<svg viewBox="0 0 24 24"><path d="M19.4 12a7.4 7.4 0 1 1-2.3-5.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20.8 3v5.2h-5.2z" fill="currentColor"/><rect x="9" y="8.8" width="2.3" height="6.6" rx="1.1" fill="currentColor"/><rect x="12.7" y="8.8" width="2.3" height="6.6" rx="1.1" fill="currentColor"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><circle cx="14.2" cy="4.4" r="2.1" fill="currentColor"/><path d="M13.2 7.2l-3.3 4.2 3.2 1.9-2.5 3.6M13.2 7.2l4.3 2.4 2.4-1.7M13.2 7.2l-1.2 6.1 3.7 2.2-1 4.3M5.4 19.6c1.4-1.5 3.2-2.2 5.4-2.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  crouch: '<svg viewBox="0 0 24 24"><circle cx="9.2" cy="5" r="2.1" fill="currentColor"/><path d="M9.2 8v4.1l4.6 1.6 2.9 4.5M9.2 9.7l3.8 3.1 4.9.4M6.2 19.2h12.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  walk: '<svg viewBox="0 0 24 24"><circle cx="14.6" cy="4.2" r="2.1" fill="currentColor"/><path d="M13.6 7l-3.3 4.4 3.3 2-1.6 5.4M13.6 7l4.3 2.6 2.8-1.2M13.6 7l-4.6 1.6-2.3-1.4M13.6 13.4l3.8 2 1.8 4.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M2.8 21.2l2.4-6.8 3.1-1 9.9-9.9c1.1-1.1 2.8-1.7 4.3-1.2.5 1.5-.1 3.2-1.2 4.3l-9.9 9.9-1 3.1-6.8 2.4z" fill="currentColor"/><path d="M7 15l2 2" stroke="#0d161f" stroke-width="1.3" opacity=".45"/></svg>',
  use: '<svg viewBox="0 0 24 24"><path d="M8.8 11.2V5.4a1.5 1.5 0 0 1 3 0v4.6m0-.7V4.6a1.5 1.5 0 0 1 3 0v4.7m0-.5V6a1.5 1.5 0 0 1 3 0v6.2c0 4-2.3 6.9-6.3 6.9-2.5 0-4.1-1-5.4-3.1l-2.2-3.8c-.6-.9-.2-1.9.6-2.3.8-.4 1.6-.2 2.1.5l1.4 2.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  buy: '<svg viewBox="0 0 24 24"><path d="M2.6 3.8h2.5l2.2 10.5h10.4l2-7.3H6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.4" cy="18.6" r="1.6" fill="currentColor"/><circle cx="16.8" cy="18.6" r="1.6" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" fill="currentColor"/></svg>',
  spec: '<svg viewBox="0 0 24 24"><path d="M12 5.2C6.8 5.2 2.9 8.6 1.4 12c1.5 3.4 5.4 6.8 10.6 6.8s9.1-3.4 10.6-6.8c-1.5-3.4-5.4-6.8-10.6-6.8z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
};

const CSS = `
:root { --tc-s: clamp(44px, 11.2vmin, 58px); --tc-b: clamp(62px, 15.8vmin, 90px); --tc-lb: clamp(9px, 2vmin, 12px); }
#tc-root { position: absolute; inset: 0; pointer-events: none; z-index: 30; font-family: "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif; color: #fff; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
#tc-root.tc-off { display: none !important; }
#tc-root .tc-hide { display: none !important; }
#tc-root * { box-sizing: border-box; }

/* ── 摇杆（左下固定大圆 + 内圈静步区） ── */
#tc-joy { position: absolute; left: max(14px, env(safe-area-inset-left, 0px) + 10px); bottom: max(14px, env(safe-area-inset-bottom, 0px) + 10px); width: clamp(122px, 30vmin, 184px); height: clamp(122px, 30vmin, 184px); border-radius: 50%; pointer-events: auto; touch-action: none; background: radial-gradient(circle, rgba(16,26,34,.10) 0%, rgba(16,26,34,.26) 52%, rgba(16,26,34,.46) 100%); border: 1.5px solid rgba(236,232,225,.34); box-shadow: 0 4px 18px rgba(0,0,0,.32), inset 0 0 22px rgba(0,0,0,.22); }
#tc-joy::before { content: ""; position: absolute; inset: 22.5%; border-radius: 50%; border: 1px dashed rgba(236,232,225,.30); pointer-events: none; }
#tc-joy .tc-knob { position: absolute; left: 50%; top: 50%; width: 38%; height: 38%; margin: -19% 0 0 -19%; border-radius: 50%; background: radial-gradient(circle at 38% 32%, rgba(248,247,243,.96), rgba(196,206,214,.92) 62%, rgba(110,124,138,.94)); border: 1.5px solid rgba(255,255,255,.72); box-shadow: 0 3px 10px rgba(0,0,0,.55), 0 0 0 4px rgba(255,255,255,.10); will-change: transform; pointer-events: none; }
#tc-joy .tc-knob::after { content: ""; position: absolute; inset: 30%; border-radius: 50%; border: 1.5px solid rgba(15,25,35,.38); }
#tc-joy.active { border-color: rgba(236,232,225,.62); }
#tc-joy.inner { border-color: rgba(63,240,200,.75); box-shadow: 0 0 14px rgba(63,240,200,.28), inset 0 0 22px rgba(63,240,200,.16); }
#tc-joy.inner::before { border-color: rgba(63,240,200,.75); }

/* ── 圆形图标按钮（手瓦风） ── */
#tc-root .tc-btn { position: absolute; pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; display: flex; align-items: center; justify-content: center; width: var(--tc-s); height: var(--tc-s); padding: 0; margin: 0; color: #fff; background: radial-gradient(circle at 50% 40%, rgba(50,62,72,.58), rgba(14,22,30,.62)); border: 1.6px solid rgba(236,232,225,.46); border-radius: 50%; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.38), inset 0 0 10px rgba(0,0,0,.25); transition: background .07s, border-color .07s, transform .06s, box-shadow .07s; }
#tc-root .tc-btn svg { width: 56%; height: 56%; display: block; pointer-events: none; filter: drop-shadow(0 1px 2px rgba(0,0,0,.65)); }
#tc-root .tc-btn .tc-lb { position: absolute; top: calc(100% + 2px); left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: var(--tc-lb); line-height: 1; font-weight: 700; letter-spacing: 1px; color: rgba(246,248,244,.94); text-shadow: 0 1px 3px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.55); pointer-events: none; }
#tc-root .tc-btn.down { background: radial-gradient(circle at 50% 40%, rgba(120,236,214,.55), rgba(24,92,86,.62)); border-color: #7ff5df; transform: scale(.94); }
#tc-root .tc-btn.on { border-color: #3ff0c8; color: #8ff8e4; background: radial-gradient(circle at 50% 40%, rgba(52,128,114,.62), rgba(12,38,38,.68)); box-shadow: 0 0 12px rgba(63,240,200,.48), inset 0 0 10px rgba(63,240,200,.28); }
#tc-root .tc-btn.on .tc-lb { color: #8ff8e4; }

/* 大小与定位（按手瓦布局） */
#tc-root .tc-btn.tc-fire, #tc-root .tc-btn.tc-fire2 { width: var(--tc-b); height: var(--tc-b); border-width: 2px; border-color: rgba(236,232,225,.56); background: radial-gradient(circle at 50% 40%, rgba(44,56,66,.52), rgba(12,19,26,.60)); }
#tc-root .tc-btn.tc-fire svg, #tc-root .tc-btn.tc-fire2 svg { width: 54%; height: 54%; }
#tc-root .tc-btn.tc-fire { left: max(10px, env(safe-area-inset-left, 0px) + 6px); top: 30%; }
#tc-root .tc-btn.tc-fire2 { right: max(10px, env(safe-area-inset-right, 0px) + 6px); bottom: max(14px, env(safe-area-inset-bottom, 0px) + 8px); }
#tc-root .tc-btn.tc-ads { right: max(10px, env(safe-area-inset-right, 0px) + 6px); top: max(48px, env(safe-area-inset-top, 0px) + 44px); }
#tc-root .tc-btn.tc-jump { right: max(10px, env(safe-area-inset-right, 0px) + 6px); top: 54%; }
#tc-root .tc-btn.tc-crouch { right: max(10px, env(safe-area-inset-right, 0px) + 6px); top: calc(54% + var(--tc-s) + 8px); }
#tc-root .tc-btn.tc-jump .tc-lb, #tc-root .tc-btn.tc-crouch .tc-lb { display: none; }
#tc-root .tc-btn.tc-walk { left: calc(10.5% - var(--tc-s) / 2); top: calc(59.5% - var(--tc-s) / 2); bottom: auto; }
#tc-root .tc-btn.tc-reload { right: calc(var(--tc-b) + 20vmin); bottom: max(12px, env(safe-area-inset-bottom, 0px) + 8px); }
#tc-root .tc-btn.tc-swap { right: calc(var(--tc-b) + 32vmin); bottom: max(12px, env(safe-area-inset-bottom, 0px) + 8px); }
#tc-root .tc-btn.tc-use { right: calc(var(--tc-b) + 20vmin); bottom: 18vmin; }
#tc-root .tc-btn.tc-reset { left: calc(89.5% - var(--tc-s) / 2); top: calc(73.5% - var(--tc-s) / 2); right: auto; bottom: auto; }
#tc-root .tc-btn.tc-buy { left: 50%; transform: translateX(-50%); bottom: 17vmin; }
#tc-root .tc-btn.tc-spec { left: calc(41.5% - var(--tc-s) / 2); top: calc(80.5% - var(--tc-s) / 2); right: auto; bottom: auto; }
#tc-root .tc-btn.tc-spec.down { transform: scale(.94); }
#tc-root .tc-btn.tc-buy { width: calc(var(--tc-s) + 2px); height: calc(var(--tc-s) + 2px); border-radius: 8px; border-color: rgba(246,248,244,.85); background: rgba(14,24,32,.42); box-shadow: 0 2px 8px rgba(0,0,0,.35); overflow: hidden; }
#tc-root .tc-btn.tc-buy svg { width: 50%; height: 50%; margin-bottom: 5px; }
#tc-root .tc-btn.tc-buy::after { content: ""; position: absolute; left: 5px; right: 5px; bottom: 4px; height: 4px; border-radius: 1px; background: linear-gradient(90deg, #ffd76a, #eeb63a); box-shadow: 0 0 4px rgba(255,215,106,.45); }
#tc-root .tc-btn.tc-buy .tc-lb { display: none; }
#tc-root .tc-btn.tc-buy.down { transform: translateX(-50%) scale(.95); border-radius: 8px; }
#tc-root .tc-btn.tc-buy.on { border-radius: 8px; }
#tc-root .tc-btn.tc-pause { top: max(8px, env(safe-area-inset-top, 0px) + 4px); right: max(8px, env(safe-area-inset-right, 0px) + 4px); width: 34px; height: 34px; border-width: 1.2px; border-color: rgba(236,232,225,.34); background: rgba(12,20,28,.55); box-shadow: 0 2px 8px rgba(0,0,0,.35); }
#tc-root .tc-btn.tc-pause svg { width: 58%; height: 58%; }
#tc-root .tc-btn.tc-pause .tc-lb { display: none; }

/* ── 靶场 HUD 避让（手瓦式：左上设置，左中左开火，左下摇杆，右侧瞄准/跳/蹲） ── */
#range-hud.rg-touch .rg-tl { transform: scale(.8); transform-origin: top left; left: 10px; top: 8px; }
#range-hud.rg-touch .rg-tl .tip { display: none !important; }
#range-hud.rg-touch #rg-back { left: auto; right: 10px; top: 8px; transform: none; padding: 6px 12px; font-size: 12px; }
#range-hud.rg-touch #rg-weapon { left: 172px; right: auto; top: 8px; bottom: auto; min-width: 0; max-width: 42vw; padding: 5px 10px 5px 12px; text-align: left; border-right: 0; border-left: 3px solid #ff4655; background: linear-gradient(225deg, rgba(15,25,35,.42), rgba(15,25,35,.66)); }
#range-hud.rg-touch #rg-weapon .rg-wname { justify-content: flex-start; }
#range-hud.rg-touch #rg-weapon .rg-wname b { font-size: 15px; }
#range-hud.rg-touch #rg-weapon .rg-ammo { justify-content: flex-start; margin: 1px 0 0; }
#range-hud.rg-touch #rg-weapon .rg-ammo b { font-size: 24px; }
#range-hud.rg-touch #rg-weapon .rg-wmeta, #range-hud.rg-touch #rg-weapon .rg-wspread { display: none; }
#range-hud.rg-touch #rg-stats { right: auto; left: 172px; top: 100px; width: max-content; max-width: none; align-items: flex-start; transform: scale(.66); transform-origin: top left; opacity: .82; }
#range-hud.rg-touch #rg-feed { top: 46px; font-size: 12px; }

/* ── 对局 HUD 避让 + 手瓦式技能栏（C/Q/E 右侧弧形小圆，X 金色大招圆居右下） ── */
.bm-touch #bm-mode, .bm-touch #bm-hint, .bm-touch #bm-skills-hint { display: none; }
.bm-touch #bm-minimap { left: 8px; top: 6px; transform: scale(.52); transform-origin: top left; }
.bm-touch #bm-vitals { left: auto; right: 58%; bottom: 6px; transform: scale(.8); transform-origin: bottom right; }
.bm-touch #bm-weapon { right: auto; left: 50%; bottom: 3px; transform: translateX(-50%) scale(.82); transform-origin: bottom center; text-align: center; }
.bm-touch #bm-weapon .rhint { display: none; }
.bm-touch #bm-top { top: max(6px, env(safe-area-inset-top, 0px) + 4px); transform: translateX(-50%) scale(.84); transform-origin: top center; }
.bm-touch #bm-feed { top: 54px; right: 8px; transform: scale(.78); transform-origin: top right; }
.bm-touch #bm-specbar { bottom: calc(env(safe-area-inset-bottom, 0px) + 64px); font-size: 11px; padding: 5px 14px; gap: 8px; }
.bm-touch #bm-dead { top: 24%; padding: 12px 26px; }
.bm-touch #bm-dead .t1 { font-size: 22px; }
.bm-touch #bm-pause .pm-card { width: min(392px, 92vw); max-height: 90vh; overflow-y: auto; }
.bm-touch #bm-end .e-audio { display: none; }
.bm-touch #bm-skills { left: 0; top: 0; right: 0; bottom: 0; transform: none; display: block; padding: 0; background: none; filter: none; pointer-events: none; }
.bm-touch #tc-root { --tc-s: clamp(40px, 10.2vmin, 54px); --tc-lb: clamp(8px, 1.9vmin, 11px); }
.bm-touch #tc-root .tc-btn.tc-ads { top: max(46px, env(safe-area-inset-top, 0px) + 42px); }
.bm-touch #tc-root .tc-btn.tc-jump { top: 53.5%; }
.bm-touch #tc-root .tc-btn.tc-crouch { top: calc(53.5% + var(--tc-s) + 8px); }
.bm-touch .bm-sk { position: absolute; width: 46px; height: 46px; border-radius: 50%; background: radial-gradient(circle at 50% 40%, rgba(50,62,72,.60), rgba(14,22,30,.66)) !important; border: 1.6px solid rgba(236,232,225,.46) !important; box-shadow: 0 2px 10px rgba(0,0,0,.38), inset 0 0 10px rgba(0,0,0,.25) !important; pointer-events: auto; touch-action: none; cursor: pointer; overflow: visible; }
.bm-touch .bm-sk canvas { position: absolute; left: 50%; top: 42%; width: 27px; height: 20px; transform: translate(-50%, -50%); opacity: .95; }
.bm-touch .bm-sk .sk-img { position: absolute; left: 50%; top: 44%; width: 32px; height: 32px; transform: translate(-50%, -50%); object-fit: contain; opacity: .96; pointer-events: none; filter: drop-shadow(0 1px 3px rgba(0,0,0,.55)); }
.bm-touch .bm-sk.empty .sk-img { opacity: .34; filter: grayscale(.5) drop-shadow(0 1px 3px rgba(0,0,0,.55)); }
.bm-touch .bm-sk.cd .sk-img { opacity: .3; }
.bm-touch .bm-sk .k { display: none; }
.bm-touch .bm-sk .n { inset: 0; right: auto; bottom: auto; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; color: #fff; background: rgba(7,11,15,.62); border-radius: 50%; opacity: 0; pointer-events: none; }
.bm-touch .bm-sk.cd .n { opacity: 1; }
.bm-touch .bm-sk.ult .n { display: flex; }
.bm-touch .bm-sk .chg { left: 50%; bottom: 5px; transform: translateX(-50%); display: flex; gap: 3px; }
.bm-touch .bm-sk .chg i { width: 6px; height: 3px; border-radius: 1px; background: rgba(242,245,241,.28); }
.bm-touch .bm-sk .chg i.on { background: #3ff0c8; box-shadow: 0 0 4px rgba(63,240,200,.7); }
.bm-touch .bm-sk::after { content: attr(data-name); position: absolute; top: calc(100% + 2px); left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: var(--tc-lb); line-height: 1; font-weight: 700; letter-spacing: 1px; color: rgba(246,248,244,.94); text-shadow: 0 1px 3px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.55); pointer-events: none; }
.bm-touch .bm-sk.empty .chg i.on { background: rgba(242,245,241,.4); box-shadow: none; }
.bm-touch .bm-sk.down { filter: brightness(1.55); transform: scale(.95); }
.bm-touch .bm-sk[data-slot="e"] { right: max(10px, env(safe-area-inset-right, 0px) + 6px); top: 26%; }
.bm-touch .bm-sk[data-slot="q"] { right: calc(max(10px, env(safe-area-inset-right, 0px) + 6px) + 13vmin); top: 30%; }
.bm-touch .bm-sk[data-slot="c"] { right: max(10px, env(safe-area-inset-right, 0px) + 6px); top: 38%; }
.bm-touch .bm-sk.ult { right: auto; left: 50%; transform: translateX(-50%); bottom: max(4px, env(safe-area-inset-bottom, 0px) + 2px); top: auto; width: 50px; height: 50px; border-color: rgba(255,215,106,.62) !important; background: radial-gradient(circle at 50% 40%, rgba(86,70,38,.62), rgba(26,20,10,.68)) !important; }
.bm-touch .bm-sk.ult.down { transform: translateX(-50%) scale(.95); }
.bm-touch .bm-sk.ult::after { display: none; }
.bm-touch .bm-sk.ult canvas { top: 46%; width: 30px; height: 23px; }
.bm-touch .bm-sk.ult .sk-img { top: 46%; width: 36px; height: 36px; filter: drop-shadow(0 1px 4px rgba(255,215,106,.45)); }
.bm-touch .bm-sk.ult.empty .sk-img { opacity: .42; filter: drop-shadow(0 1px 3px rgba(0,0,0,.55)); }
.bm-touch .bm-sk.ult .chg { bottom: 4px; gap: 3px; }
.bm-touch .bm-sk.ult .chg i { width: 5px; height: 5px; transform: rotate(45deg); border-radius: 0; background: rgba(242,245,241,.24); }
.bm-touch .bm-sk.ult .chg i.on { background: #ffd76a; box-shadow: 0 0 4px rgba(255,215,106,.6); }
.bm-touch .bm-sk.ult .n { font-size: 9px; background: none; color: #ffe6a3; align-items: flex-end; padding-bottom: 9px; text-shadow: 0 1px 2px #000; }
.bm-touch .bm-sk.ult.ready { border-color: #ffd76a !important; box-shadow: 0 0 14px rgba(255,215,106,.62), inset 0 0 10px rgba(255,215,106,.32) !important; animation: bm-ultpulse 1.2s ease-in-out infinite; }
.bm-touch .bm-sk.ult.ready .chg i.on { background: #ffe9a8; box-shadow: 0 0 6px rgba(255,215,106,.9); }

/* S16.13 布局/尺寸/跟随摇杆/静步模式 */
#tc-joyzone { display: none; position: absolute; left: 0; top: 12%; width: 46%; bottom: 0; pointer-events: none; z-index: 1; }
#tc-root.tc-joy-follow #tc-joyzone { display: block; pointer-events: auto; touch-action: none; }
#tc-root.tc-joy-follow #tc-joy { opacity: 0; pointer-events: none; transition: opacity .08s; z-index: 2; }
#tc-root.tc-joy-follow.joy-follow-on #tc-joy { opacity: 1; }
#tc-joy.no-inner::before { display: none; }
#tc-root.tc-layout .tc-btn.down, #tc-root.tc-layout .tc-btn.tc-buy.down, #tc-root.tc-layout .tc-btn.tc-spec.down { transform: scale(.94) !important; }
#tc-root.tc-layout .tc-btn.tc-buy.on, #tc-root.tc-layout .tc-btn.tc-buy.down { border-radius: 8px; }
.bm-touch.tc-layout .bm-sk.down { transform: scale(.95) !important; }
.bm-touch.tc-layout .bm-sk.ult.down { filter: brightness(1.55); }
`;

function ensureStyle() {
  if (styleInjected) return;
  styleInjected = true;
  if (document.getElementById('tc-style')) return;
  const st = document.createElement('style'); st.id = 'tc-style'; st.textContent = CSS;
  document.head.appendChild(st);
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.dom       渲染画布（视角拖动区域）
 * @param {object} opts.controller     PlayerController
 * @param {HTMLElement} opts.mount     挂载容器（range: #range-hud；botmatch: #bm-root）
 * @param {Array} opts.buttons         按钮 spec 列表
 * @param {(dx:number,dy:number)=>void} [opts.onLook] 视角拖动回调（像素增量）
 * @param {()=>boolean} [opts.canLook] 当前是否允许转视角
 * @param {()=>void} [opts.onCanvasTap] 点按画布（未拖动）回调（对局里用于观战切换）
 * @param {boolean} [opts.joy=true]    是否创建虚拟摇杆
 * @param {()=>boolean} [opts.rootHidden] 整体隐藏（如购买菜单打开时）
 */
export function createTouchControls({ dom, controller, mount, buttons = [], onLook, canLook, onCanvasTap, joy = true, rootHidden = null, settings = null }) {
  ensureStyle();
  const root = document.createElement('div');
  root.id = 'tc-root';
  let html = '';
  if (joy) html += `<div id="tc-joyzone" aria-label="移动区域"></div><div id="tc-joy" aria-label="移动摇杆"><div class="tc-knob"></div></div>`;
  html += buttons.map((b) => {
    const icon = b.icon && ICONS[b.icon] ? ICONS[b.icon] : '';
    const lb = b.label ? `<span class="tc-lb">${b.label}</span>` : '';
    return `<button type="button" tabindex="-1" class="tc-btn tc-${b.id}${b.cls ? ' ' + b.cls : ''}" id="tc-${b.id}" data-tc="${b.id}" aria-label="${b.label || b.id}">${icon}${lb}</button>`;
  }).join('');
  root.innerHTML = html;
  mount.appendChild(root);

  const cleanups = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); cleanups.push(() => el.removeEventListener(ev, fn, opt)); };

  // ───── S16.13 设置读取（实时读取，无需重进场景） ─────
  const wrapSave = { get settings() { return settings || {}; } };
  const cfgNow = () => getTouch(wrapSave);
  const walkInnerOn = () => { const m = cfgNow().walkMode; return m === 'inner' || m === 'both'; };

  // ───── 静步：摇杆内圈（自动） + 「静步」持续移动开关 ─────
  let walkLatch = false, joyWalk = false;
  const applyWalk = () => controller.setTouchBtn('walk', walkLatch || joyWalk);

  // ───── 虚拟摇杆（内圈 55% 半径内自动静步；跟随手指模式下左半屏按下即在触点唤出摇杆） ─────
  const joyEl = joy ? root.querySelector('#tc-joy') : null;
  const joyZone = joy ? root.querySelector('#tc-joyzone') : null;
  let joyActive = false;
  if (joyEl) {
    const knob = joyEl.querySelector('.tc-knob');
    let jid = null, cx = 0, cy = 0, R = 48;
    const update = (e) => {
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const rawMag = Math.hypot(dx, dy) / R;
      const mag = Math.hypot(dx, dy);
      if (mag > R) { dx *= R / mag; dy *= R / mag; }
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      let nx = dx / R, ny = dy / R;
      const dead = 0.14;
      const n = Math.hypot(nx, ny);
      if (n < dead) { controller.setTouchAxis(0, 0); joyWalk = false; joyEl.classList.remove('inner'); applyWalk(); return; }
      const k = (n - dead) / (1 - dead) / n;
      nx *= k; ny *= k;
      controller.setTouchAxis(-ny, nx);   // 屏幕上方 = 前进；右 = 右移
      joyWalk = walkInnerOn() && rawMag < 0.55;   // 手瓦：摇杆内圈 = 静步（按钮静步模式下关闭内圈判定）
      joyEl.classList.toggle('inner', joyWalk);
      joyEl.classList.toggle('no-inner', !walkInnerOn());
      applyWalk();
    };
    const endJoy = (e, targetEl) => {
      if (e.pointerId !== jid) return;
      jid = null; joyActive = false;
      knob.style.transform = 'translate(0px, 0px)';
      joyEl.classList.remove('active', 'inner');
      root.classList.remove('joy-follow-on');
      if (targetEl) targetEl.classList.remove('active-zone');
      controller.setTouchAxis(0, 0);
      joyWalk = false; applyWalk();
      if (root.classList.contains('tc-joy-follow')) {
        joyEl.style.removeProperty('left'); joyEl.style.removeProperty('top'); joyEl.style.removeProperty('bottom');
      }
    };
    const beginJoy = (e, targetEl, centerX, centerY, radius) => {
      if (jid !== null) return;
      jid = e.pointerId; joyActive = true;
      try { targetEl.setPointerCapture(jid); } catch (_) {}
      cx = centerX; cy = centerY; R = radius;
      joyEl.classList.add('active');
      update(e);
      const move = (ev) => { if (ev.pointerId !== jid) return; ev.preventDefault(); update(ev); };
      const up = (ev) => { if (ev.pointerId !== jid) return; endJoy(ev, targetEl); targetEl.removeEventListener('pointermove', move); targetEl.removeEventListener('pointerup', up); targetEl.removeEventListener('pointercancel', up); targetEl.removeEventListener('lostpointercapture', up); };
      targetEl.addEventListener('pointermove', move);
      targetEl.addEventListener('pointerup', up);
      targetEl.addEventListener('pointercancel', up);
      targetEl.addEventListener('lostpointercapture', up);
    };
    on(joyEl, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (cfgNow().joyMode === 'follow') return;
      const r = joyEl.getBoundingClientRect();
      beginJoy(e, joyEl, r.left + r.width / 2, r.top + r.height / 2, r.width * 0.34);
    });
    if (joyZone) {
      on(joyZone, 'pointerdown', (e) => {
        if (cfgNow().joyMode !== 'follow') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        if (jid !== null) return;
        const rootR = root.getBoundingClientRect();
        const r = joyEl.getBoundingClientRect();
        const w = r.width || Math.min(150, rootR.height * 0.32);
        // 摇杆跟随手指：在触点处唤出
        joyEl.style.left = (e.clientX - rootR.left - w / 2) + 'px';
        joyEl.style.top = (e.clientY - rootR.top - r.height / 2) + 'px';
        joyEl.style.bottom = 'auto';
        root.classList.add('joy-follow-on');
        joyZone.classList.add('active-zone');
        beginJoy(e, joyZone, e.clientX, e.clientY, w * 0.34);
      });
    }
  }

  // ───── 按钮 ─────
  const btnState = [];
  for (const b of buttons) {
    const el = root.querySelector('#tc-' + b.id);
    if (!el) continue;
    const st = { downIds: new Set(), el, spec: b };
    btnState.push(st);
    const down = (e) => {
      if (e.pointerType === 'mouse' && e.button === 2) return;
      e.preventDefault();
      if (st.downIds.has(e.pointerId)) return;
      st.downIds.add(e.pointerId);
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('down');
      if (b.toggle === 'walk') { walkLatch = !walkLatch; applyWalk(); return; }
      if (b.onDown) { try { b.onDown(e); } catch (err) { console.error(err); } }
    };
    const up = (e) => {
      if (!st.downIds.has(e.pointerId)) return;
      st.downIds.delete(e.pointerId);
      if (st.downIds.size === 0) {
        el.classList.remove('down');
        if (b.toggle !== 'walk' && b.onUp) { try { b.onUp(e); } catch (err) { console.error(err); } }
      }
    };
    on(el, 'pointerdown', down);
    on(el, 'pointerup', up);
    on(el, 'pointercancel', up);
    on(el, 'lostpointercapture', up);
    on(el, 'contextmenu', (e) => e.preventDefault());
  }

  // ───── 画布：拖动视角 / 点按 ─────
  const prevTouchAction = dom.style.touchAction;
  dom.style.touchAction = 'none';
  cleanups.push(() => { dom.style.touchAction = prevTouchAction; });
  let lid = null, lastX = 0, lastY = 0, startX = 0, startY = 0, startT = 0, moved = 0;
  on(dom, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.target !== dom) return;
    const allowed = !canLook || canLook();
    if (!allowed) { if (onCanvasTap) onCanvasTap(e); return; }
    if (lid !== null) return;
    e.preventDefault();
    lid = e.pointerId; lastX = startX = e.clientX; lastY = startY = e.clientY; startT = performance.now(); moved = 0;
    try { dom.setPointerCapture(lid); } catch (_) {}
  });
  on(dom, 'pointermove', (e) => {
    if (e.pointerId !== lid) return;
    e.preventDefault();
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (onLook && (dx || dy)) onLook(dx, dy);
  });
  const endLook = (e) => {
    if (e.pointerId !== lid) return;
    lid = null;
    if (moved < 12 && performance.now() - startT < 380 && onCanvasTap) onCanvasTap(e);
  };
  on(dom, 'pointerup', endLook);
  on(dom, 'pointercancel', endLook);
  on(dom, 'lostpointercapture', (e) => { if (e.pointerId === lid) lid = null; });
  on(dom, 'touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

  // ───── 每帧同步 active / visible 状态 ─────
  let raf = 0, alive = true;
  const refresh = () => {
    // 外部 resetTouch（打开购买/暂停等）后同步清掉静步锁存
    if (!joyActive && walkLatch && !controller.touch.walk) walkLatch = false;
    if (joyEl) joyEl.classList.toggle('no-inner', !walkInnerOn());
    for (const st of btnState) {
      const b = st.spec;
      if (b.visible) { const v = !!b.visible(); if (st.el.classList.contains('tc-hide') === v) st.el.classList.toggle('tc-hide', !v); }
      if (b.active) { const a = !!b.active(); if (st.el.classList.contains('on') !== a) st.el.classList.toggle('on', a); }
    }
    if (rootHidden) {
      const h = !!rootHidden();
      if (root.classList.contains('tc-off') !== h) root.classList.toggle('tc-off', h);
      if (h) {
        if (walkLatch || joyWalk) { walkLatch = false; joyWalk = false; try { applyWalk(); } catch (_) {} }
        if (joyEl) joyEl.classList.remove('inner');
      }
    }
  };
  const tick = () => { if (!alive) return; refresh(); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);

  // 应用 S16.13 布局/大小/跟随摇杆/静步模式（技能圆可能在之后才由场景创建，场景可再次调用）
  const refreshLayout = () => { try { applyTouchLayout(mount, wrapSave); } catch (err) { console.warn(err); } };
  refreshLayout();
  return {
    el: root,
    refresh,
    refreshLayout,
    dispose() {
      alive = false; cancelAnimationFrame(raf);
      walkLatch = false; joyWalk = false;
      for (const c of cleanups) { try { c(); } catch (_) {} }
      try { controller.resetTouch(); } catch (_) {}
      root.remove();
    },
  };
}