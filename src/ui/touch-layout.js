// S16.13 手瓦触屏键位布局：预设（三指/二指/紧凑） + 自由布局（拖动 + 缩放） + 设置项真实应用
// 触控根 #tc-root 的按钮（#tc-*）、摇杆（#tc-joy）与技能圆（#bm-skills .bm-sk[data-slot]）统一按中心百分比定位。
import { skillIconPath } from './agent-portraits.js?v=af888040';

export const TOUCH_DEFAULTS = {
  preset: '3', custom: {}, size: 1,
  adsMode: 'toggle', crouchMode: 'toggle', walkMode: 'both',
  aimAssist: true, autoWalkFire: false,
  joyMode: 'fixed', fireLeft: 'on', fireRight: 'always',
  sensPreset: 'custom', touchY: 1.0,
};

export function getTouch(save) {
  const t = (save && save.settings && save.settings.touch) || {};
  return { ...TOUCH_DEFAULTS, ...t, custom: { ...(t.custom || {}) } };
}

// 844×390 横屏（同手机实机 2608×1200 的 CSS 视口）下各按键中心点 % 与直径 px，与 S16.12 CSS 对应
export const DEFAULT_LAYOUT = {
  joy: { x: 8.9, y: 80.8, d: 122 },
  fire: { x: 4.9, y: 45.9, d: 62 },
  fire2: { x: 95.1, y: 88.5, d: 62 },
  ads: { x: 95.1, y: 16.9, d: 40 },
  jump: { x: 95.1, y: 58.6, d: 40 },
  crouch: { x: 95.1, y: 70.9, d: 40 },
  walk: { x: 10.5, y: 59.5, d: 40 },
  reload: { x: 81.0, y: 91.8, d: 40 },
  swap: { x: 75.5, y: 91.8, d: 40 },
  use: { x: 81.0, y: 76.9, d: 40 },
  reset: { x: 89.5, y: 73.5, d: 40 },
  spec: { x: 41.5, y: 80.5, d: 40 },
  buy: { x: 50.0, y: 77.9, d: 42 },
  pause: { x: 97.0, y: 6.4, d: 34 },
  c: { x: 96.1, y: 43.9, d: 46 },
  q: { x: 90.1, y: 35.9, d: 46 },
  e: { x: 96.1, y: 31.9, d: 46 },
  x: { x: 50.0, y: 92.6, d: 50 },
};

// 二指布局：左拇指摇杆，右拇指集中在右下（左开火收起，右开火加大）
export const PRESET_2 = (() => {
  const m = { ...DEFAULT_LAYOUT };
  m.fire = { ...m.fire, d: 0 };
  m.joy = { x: 13.5, y: 73, d: 132 };
  m.walk = { x: 23.5, y: 47, d: 40 };
  m.fire2 = { x: 89.5, y: 79, d: 72 };
  m.ads = { x: 89.5, y: 57, d: 44 };
  m.jump = { x: 79, y: 69, d: 40 };
  m.crouch = { x: 79, y: 55, d: 40 };
  m.reload = { x: 63, y: 73, d: 40 };
  m.swap = { x: 63, y: 87, d: 40 };
  m.use = { x: 63, y: 59, d: 40 };
  m.spec = { x: 50, y: 90, d: 40 };
  m.buy = { x: 50, y: 78, d: 44 };
  m.pause = { x: 96.8, y: 7.5, d: 34 };
  m.e = { x: 92, y: 26, d: 46 };
  m.q = { x: 82, y: 31, d: 46 };
  m.c = { x: 92, y: 39, d: 46 };
  m.x = { x: 74, y: 88, d: 50 };
  m.reset = { x: 70, y: 80, d: 36 };
  return m;
})();

export const ITEM_NAMES = {
  joy: '移动摇杆', fire: '左开火', fire2: '右开火', ads: '瞄准', jump: '跳跃', crouch: '下蹲', walk: '静步',
  reload: '换弹', swap: '切枪', use: '互动', reset: '重置假人', spec: '换人观战', buy: '购买', pause: '设置',
  c: '技能 C', q: '技能 Q', e: '技能 E', x: '大招 X',
};

export function layoutFor(save) {
  const cfg = getTouch(save);
  const preset = cfg.preset || '3';
  if (preset === '2') return { preset, map: PRESET_2, sized: true };
  if (preset === 'custom') {
    const map = {};
    for (const id of Object.keys(DEFAULT_LAYOUT)) map[id] = { ...DEFAULT_LAYOUT[id], ...(cfg.custom[id] || {}) };
    return { preset, map, sized: true };
  }
  return { preset, map: null, sized: false };
}

const TC_SELECTOR = (id) => {
  if (id === 'joy') return '#tc-joy';
  if ('cqex'.includes(id) && id.length === 1) return `.bm-sk[data-slot="${id}"]`;
  return `#tc-${id}`;
};

function clearLayoutStyles(el) {
  if (!el) return;
  for (const p of ['left', 'top', 'right', 'bottom', 'width', 'height', 'margin-left', 'margin-top', 'transform', 'display']) el.style.removeProperty(p);
  delete el.dataset.tsHide;
}

function clearAll(root) {
  const tc = root.querySelector('#tc-root');
  if (tc) {
    tc.classList.remove('tc-layout', 'tc-compact', 'tc-joy-follow', 'tc-walk-inner', 'tc-walk-button');
    tc.style.removeProperty('--tc-s');
    tc.style.removeProperty('--tc-b');
    tc.style.removeProperty('--tc-lb');
  }
  for (const id of Object.keys(DEFAULT_LAYOUT)) {
    const el = root.querySelector(TC_SELECTOR(id));
    if (el) {
      clearLayoutStyles(el);
      if (!id.includes('c') || id.length > 1) { /* noop */ }
      if ('cqex'.includes(id) && id.length === 1) {
        for (const ch of el.children) { if (ch.classList && (ch.classList.contains('sk-img') || ch.classList.contains('sk-cv'))) { ch.style.removeProperty('width'); ch.style.removeProperty('height'); } }
      }
    }
  }
}

/** 把当前触屏设置（布局/大小/摇杆方案/静步模式）应用到指定场景根（#bm-root / #range-hud） */
export function applyTouchLayout(root, save) {
  if (!root) return;
  const cfg = getTouch(save);
  const tc = root.querySelector('#tc-root');
  if (!tc) return;
  const isBm = root.classList.contains('bm-touch') || root.id === 'bm-root';
  clearAll(root);
  const preset = cfg.preset || '3';
  const sizeMul = Math.max(0.7, Math.min(1.35, Number(cfg.size) || 1)) * (preset === 'compact' ? 0.82 : 1);
  // 全局按键尺寸倍率（保留 CSS clamp 比例，按当前视口换算）
  if (sizeMul !== 1) {
    const vmin = Math.min(window.innerWidth, window.innerHeight);
    const baseS = isBm ? Math.max(40, Math.min(54, vmin * 0.102)) : Math.max(44, Math.min(58, vmin * 0.112));
    const baseB = Math.max(62, Math.min(90, vmin * 0.158));
    tc.style.setProperty('--tc-s', (baseS * sizeMul).toFixed(1) + 'px');
    tc.style.setProperty('--tc-b', (baseB * sizeMul).toFixed(1) + 'px');
  }
  const skills = root.querySelectorAll('.bm-sk');
  if (sizeMul !== 1) {
    skills.forEach((el) => {
      const isUlt = el.classList.contains('ult');
      const d = (isUlt ? 50 : 46) * sizeMul;
      el.style.width = d.toFixed(1) + 'px'; el.style.height = d.toFixed(1) + 'px';
      const img = el.querySelector('.sk-img');
      if (img) { const s = (isUlt ? 36 : 32) * sizeMul; img.style.width = s.toFixed(1) + 'px'; img.style.height = s.toFixed(1) + 'px'; }
      const cv = el.querySelector('.sk-cv');
      if (cv) { cv.style.width = (27 * sizeMul).toFixed(1) + 'px'; cv.style.height = (20 * sizeMul).toFixed(1) + 'px'; }
    });
  }
  tc.classList.toggle('tc-compact', preset === 'compact');
  tc.classList.toggle('tc-joy-follow', cfg.joyMode === 'follow');
  tc.classList.toggle('tc-walk-inner', cfg.walkMode === 'inner' || cfg.walkMode === 'both');
  tc.classList.toggle('tc-walk-button', cfg.walkMode === 'button' || cfg.walkMode === 'both');
  // 位置布局：二指预设 或 自定义
  const { map } = layoutFor(save);
  if (!map) return;
  tc.classList.add('tc-layout');
  for (const id of Object.keys(map)) {
    const entry = map[id];
    const el = root.querySelector(TC_SELECTOR(id));
    if (!el || !entry) continue;
    const d = Math.round((Number(entry.d) || 0) * sizeMul);
    if (d <= 0) { el.style.display = 'none'; el.dataset.tsHide = '1'; continue; }
    el.style.left = entry.x + '%';
    el.style.top = entry.y + '%';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.width = d + 'px';
    el.style.height = d + 'px';
    el.style.marginLeft = (-d / 2) + 'px';
    el.style.marginTop = (-d / 2) + 'px';
    el.style.transform = 'none';
    if ('cqex'.includes(id) && id.length === 1) {
      const img = el.querySelector('.sk-img');
      if (img) { const s = d * 0.7; img.style.width = s.toFixed(1) + 'px'; img.style.height = s.toFixed(1) + 'px'; }
      const cv = el.querySelector('.sk-cv');
      if (cv) { cv.style.width = (d * 0.59).toFixed(1) + 'px'; cv.style.height = (d * 0.43).toFixed(1) + 'px'; }
    }
  }
}

// ───── 编辑模式 CSS（仅编辑器自己的 #tl-edit 使用，独立于对局样式） ─────
const EDIT_CSS = `
#tl-edit{position:fixed;inset:0;z-index:99999;background:linear-gradient(160deg,#2b3550 0%,#3a4664 42%,#2b3850 100%);font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;color:#f2f5fa;user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
#tl-edit::before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
#tl-edit .tl-head{position:absolute;top:6px;left:8px;right:auto;z-index:5;display:flex;align-items:center;gap:7px;height:34px;padding:4px 8px;background:rgba(12,16,26,.88);border:1px solid rgba(255,255,255,.14);border-radius:4px;box-shadow:0 4px 14px rgba(0,0,0,.35);max-width:calc(100% - 150px)}
#tl-edit .tl-title{font-size:14px;font-weight:900;letter-spacing:1.5px;white-space:nowrap}
#tl-edit .tl-tip{font-size:9.5px;color:rgba(236,240,248,.68);letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tl-edit .tl-btn{pointer-events:auto;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.08);color:#eef2f8;font:700 10.5px/1 inherit;letter-spacing:1px;padding:7px 10px;border-radius:3px;cursor:pointer;white-space:nowrap}
#tl-edit .tl-btn.save{background:#ff3b5c;border-color:#ff3b5c;color:#fff;box-shadow:0 0 12px rgba(255,59,92,.45)}
#tl-edit .tl-btn.ghost{background:transparent}
#tl-edit .tl-stage{position:absolute;inset:0;overflow:hidden}
#tl-edit .tl-watermark{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 64px/1 "Arial Black",sans-serif;letter-spacing:10px;color:rgba(255,255,255,.05);pointer-events:none;white-space:nowrap}
#tl-edit .tl-item{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:50%;background:radial-gradient(circle at 50% 40%,rgba(58,72,92,.62),rgba(16,24,34,.72));border:1.6px solid rgba(240,244,248,.62);box-shadow:0 3px 12px rgba(0,0,0,.4),inset 0 0 10px rgba(0,0,0,.28);color:#f4f7fb;font-size:11px;font-weight:800;letter-spacing:1px;cursor:grab;touch-action:none}
#tl-edit .tl-item img{width:62%;height:62%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.55))}
#tl-edit .tl-item.skill{border-color:rgba(240,244,248,.5)}
#tl-edit .tl-item.ult{border-color:#ffd76a;background:radial-gradient(circle at 50% 40%,rgba(98,78,40,.66),rgba(32,24,12,.74));box-shadow:0 0 14px rgba(255,215,106,.38)}
#tl-edit .tl-item.joy{border-style:dashed;background:radial-gradient(circle,rgba(16,26,34,.16),rgba(16,26,34,.36));font-size:10px}
#tl-edit .tl-item.sel{border-color:#ff4b66;box-shadow:0 0 0 2px rgba(255,75,102,.65),0 0 18px rgba(255,75,102,.5)}
#tl-edit .tl-item .tl-resize{position:absolute;right:-7px;bottom:-7px;width:22px;height:22px;border-radius:50%;background:#ff3b5c;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-size:11px;line-height:1;color:#fff;cursor:nwse-resize;touch-action:none}
#tl-edit .tl-item .tl-nm{position:absolute;top:calc(100% + 3px);left:50%;transform:translateX(-50%);white-space:nowrap;font-size:10px;color:rgba(244,247,252,.92);text-shadow:0 1px 3px #000;pointer-events:none}
#tl-edit .tl-dock{position:absolute;top:46px;left:8px;z-index:5;width:420px;max-width:calc(100% - 16px);height:32px;display:flex;align-items:center;gap:6px;padding:3px 8px;background:rgba(10,14,22,.88);border:1px solid rgba(255,255,255,.12);border-radius:4px;box-shadow:0 4px 14px rgba(0,0,0,.3)}
#tl-edit .tl-dock .tl-sel-name{font-size:11px;font-weight:800;color:#ffd0d8;min-width:56px;white-space:nowrap}
#tl-edit .tl-dock input[type=range]{flex:1;accent-color:#ff3b5c;height:20px;margin:0}
#tl-edit .tl-dock .tl-sz{font:800 11px/1 ui-monospace,monospace;color:#ffe6a3;min-width:42px;text-align:right}
#tl-edit .tl-dock .tl-dock-tip{display:none}
#tl-edit .tl-dock .tl-btn{padding:5px 8px}
`;
function ensureEditStyle() {
  if (document.getElementById('tl-edit-style')) return;
  const st = document.createElement('style'); st.id = 'tl-edit-style'; st.textContent = EDIT_CSS;
  document.head.appendChild(st);
}

/**
 * 打开自定义布局编辑器（手瓦键位方案页）：拖动改位置、拖右下角圆点或滑条改大小
 * @param {object} save
 * @param {{ onSaved?:Function, onClose?:Function }} opts
 */
export function openTouchLayoutEditor(save, { onSaved, onClose } = {}) {
  ensureEditStyle();
  const old = document.getElementById('tl-edit'); if (old) old.remove();
  const cfg = getTouch(save);
  // 起始布局：自定义 → 已存；二指 → 二指预设；其余 → 默认布局（当前场景按钮）
  const start = {};
  for (const id of Object.keys(DEFAULT_LAYOUT)) {
    const base = cfg.preset === '2' ? PRESET_2[id] : DEFAULT_LAYOUT[id];
    start[id] = { ...base, ...((cfg.preset === 'custom' && cfg.custom[id]) || {}) };
  }
  const root = document.createElement('div');
  root.id = 'tl-edit';
  const ids = Object.keys(DEFAULT_LAYOUT);
  root.innerHTML = `
    <div class="tl-head">
      <span class="tl-title">自定义布局</span>
      <span class="tl-tip">拖动按键改位置 · 拖右下角红点或下方滑块改大小 · 改动自动保存在本机</span>
      <button type="button" class="tl-btn ghost" data-act="reset">重置</button>
      <button type="button" class="tl-btn ghost" data-act="cancel">取消</button>
      <button type="button" class="tl-btn save" data-act="save">保存并使用</button>
    </div>
    <div class="tl-stage">
      <div class="tl-watermark">瓦罗紫特</div>
      ${ids.map((id) => {
        const it = start[id];
        const isSkill = 'cqex'.includes(id) && id.length === 1;
        const content = isSkill
          ? `<img src="${skillIconPath('sage', id)}" alt="" draggable="false"><span class="tl-nm">${ITEM_NAMES[id]}</span>`
          : (id === 'joy' ? `<span>移动</span>` : `<span>${ITEM_NAMES[id]}</span>`);
        return `<div class="tl-item${isSkill ? ' skill' : ''}${id === 'x' ? ' ult' : ''}${id === 'joy' ? ' joy' : ''}" data-id="${id}" style="left:${it.x}%;top:${it.y}%;width:${it.d}px;height:${it.d}px;margin-left:${-it.d / 2}px;margin-top:${-it.d / 2}px">${content}<span class="tl-resize" data-resize="1">⤡</span></div>`;
      }).join('')}
    </div>
    <div class="tl-dock">
      <span class="tl-sel-name" id="tl-selname">未选中</span>
      <button type="button" class="tl-btn ghost" data-act="minus">－</button>
      <input type="range" id="tl-size" min="24" max="150" step="1" value="40" aria-label="按键大小">
      <button type="button" class="tl-btn ghost" data-act="plus">＋</button>
      <span class="tl-sz" id="tl-szv">40 px</span>
      <span class="tl-dock-tip">点击按键后拖动 / 调大小；「重置」恢复默认布局</span>
    </div>`;
  document.body.appendChild(root);
  const stage = root.querySelector('.tl-stage');
  const items = new Map();
  for (const el of root.querySelectorAll('.tl-item')) items.set(el.dataset.id, { el, x: start[el.dataset.id].x, y: start[el.dataset.id].y, d: start[el.dataset.id].d });
  let selId = null;
  const sizeInput = root.querySelector('#tl-size'), sizeVal = root.querySelector('#tl-szv'), selName = root.querySelector('#tl-selname');
  const renderItem = (id) => {
    const it = items.get(id); if (!it) return;
    it.el.style.left = it.x + '%'; it.el.style.top = it.y + '%';
    it.el.style.width = it.d + 'px'; it.el.style.height = it.d + 'px';
    it.el.style.marginLeft = (-it.d / 2) + 'px'; it.el.style.marginTop = (-it.d / 2) + 'px';
    it.el.style.display = it.d > 0 ? 'flex' : 'none';
  };
  const select = (id) => {
    selId = id;
    for (const [k, it] of items) it.el.classList.toggle('sel', k === id);
    if (id) {
      const it = items.get(id);
      selName.textContent = ITEM_NAMES[id] || id;
      sizeInput.min = id === 'joy' ? 70 : 24; sizeInput.max = id === 'joy' ? 220 : 120;
      sizeInput.value = Math.max(+sizeInput.min, Math.min(+sizeInput.max, Math.round(it.d)));
      sizeVal.textContent = Math.round(it.d) + ' px';
    } else { selName.textContent = '未选中'; }
  };
  // 拖动 / 缩放
  for (const [id, it] of items) {
    const el = it.el;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const isResize = !!(e.target && e.target.dataset && e.target.dataset.resize);
      select(id);
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      const sr = stage.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, x0 = it.x, y0 = it.y, d0 = it.d;
      let moved = false;
      const onMove = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (isResize) {
          const dd = d0 + (dx + dy) * 0.9;
          it.d = Math.max(id === 'joy' ? 70 : 24, Math.min(id === 'joy' ? 220 : 120, dd));
          sizeInput.value = Math.round(it.d); sizeVal.textContent = Math.round(it.d) + ' px';
        } else {
          it.x = Math.max(3, Math.min(97, x0 + dx / sr.width * 100));
          it.y = Math.max(5, Math.min(95, y0 + dy / sr.height * 100));
        }
        renderItem(id);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      void moved;
    });
  }
  stage.addEventListener('pointerdown', (e) => { if (e.target === stage) select(null); });
  sizeInput.addEventListener('input', () => {
    if (!selId) return;
    const it = items.get(selId);
    it.d = +sizeInput.value;
    sizeVal.textContent = Math.round(it.d) + ' px';
    renderItem(selId);
  });
  const stepSize = (dv) => { if (!selId) return; const it = items.get(selId); it.d = Math.max(idMin(selId), Math.min(idMax(selId), it.d + dv)); sizeInput.value = Math.round(it.d); sizeVal.textContent = Math.round(it.d) + ' px'; renderItem(selId); };
  const idMin = (id) => id === 'joy' ? 70 : 24; const idMax = (id) => id === 'joy' ? 220 : 120;
  const close = () => { root.remove(); if (onClose) onClose(); };
  const saveAndClose = () => {
    const custom = {};
    for (const [id, it] of items) custom[id] = { x: +it.x.toFixed(2), y: +it.y.toFixed(2), d: Math.round(it.d) };
    const st = save.settings;
    if (!st.touch) st.touch = { ...TOUCH_DEFAULTS };
    st.touch.custom = custom; st.touch.preset = 'custom';
    if (st.touch.fireLeft === 'off' && (custom.fire.d || 0) > 0) st.touch.fireLeft = 'on';
    try { localStorage.setItem('valorant-web.save.v1', JSON.stringify(save)); } catch (_) {}
    window.dispatchEvent(new CustomEvent('vw-settings', { detail: { key: 'touch' } }));
    root.remove();
    if (onSaved) onSaved();
  };
  root.addEventListener('click', (e) => {
    const act = e.target && e.target.dataset ? e.target.dataset.act : '';
    if (act === 'save') saveAndClose();
    else if (act === 'cancel') close();
    else if (act === 'reset') { for (const [id, it] of items) { const b = DEFAULT_LAYOUT[id]; it.x = b.x; it.y = b.y; it.d = b.d; renderItem(id); } if (selId) select(selId); }
    else if (act === 'minus') stepSize(-2);
    else if (act === 'plus') stepSize(2);
  });
  return { root, close, save: saveAndClose };
}