// S16.13 分设备设置界面：触摸设备 → 手瓦风（左侧分类 + 键位自定义编辑器）；桌面 → 电脑瓦风（顶部页签）
// 所有项都真实写入 save.settings 并即时生效：写 localStorage + 派发 vw-settings（main.js 应用画质/帧率/胶片颗粒）+ ctx.onChanged（壳层音频等）
import { isTouchDevice } from '../core/device.js?v=27497164';
import { saveGame, resetSettings } from '../core/save.js?v=49087fc8';
import { KEY_ACTIONS, keyLabel, codeFromEvent, rebindKey, resetKeybinds } from '../core/keybinds.js?v=d4b20155';
import { getTouch, openTouchLayoutEditor } from './touch-layout.js?v=4397f3cc';
import { crosshairStyle } from './crosshair.js?v=01da1306';

const uiState = { mtab: 'basic', dtab: 'general' };
let styleInjected = false;

const MTABS = [['basic', '基础'], ['layout', '界面布局'], ['video', '画面设置'], ['sens', '灵敏度'], ['cross', '准星设置'], ['other', '其他']];
const DTABS = [['general', '通用'], ['controls', '控制'], ['cross', '准星'], ['video', '视频'], ['audio', '音频']];
const CH_COLORS = ['#00ff88', '#59ffc8', '#ffffff', '#ffe14d', '#ff4655', '#ff5fd2', '#7dd3fc', '#111111'];
const SENS_PRESETS = { low: 0.2, mid: 0.35, high: 0.55 };

function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
function getPath(save, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), save.settings); }
function setPath(save, path, v) {
  const ks = path.split('.'); let o = save.settings;
  for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = v;
}
function fmtVal(kind, v) {
  if (kind === 'str') return String(v);
  const n = +v;
  if (!Number.isFinite(n)) return String(v);
  switch (kind) {
    case 'dec2': return n.toFixed(2);
    case 'int': return String(Math.round(n));
    case 'pct': return Math.round(n) + '%';
    case 'px': return Math.round(n) + ' px';
    case 'mul': return Math.round(n * 100) + '%';
    default: return String(v);
  }
}
function commit(save, ctx, key) {
  try { saveGame(save); } catch (_) {}
  try { window.dispatchEvent(new CustomEvent('vw-settings', { detail: { key } })); } catch (_) {}
  try { if (ctx && ctx.onChanged) ctx.onChanged(key); } catch (_) {}
}

// ───── 准星预览 ─────
function crosshairInner(s) {
  const c = crosshairStyle(s);
  const sh = c.outline ? '0 0 0 1px rgba(0,0,0,.62)' : 'none';
  const line = (w, h, x, y) => (c.len > 0 && c.th > 0) ? `<i style="position:absolute;display:block;width:${w}px;height:${h}px;left:${x}px;top:${y}px;background:${c.color};box-shadow:${sh}"></i>` : '';
  const half = c.th / 2;
  const d = Math.max(2, Math.round(c.th));
  return line(c.th, c.len, -half, -(c.gap + c.len)) + line(c.th, c.len, -half, c.gap) + line(c.len, c.th, -(c.gap + c.len), -half) + line(c.len, c.th, c.gap, -half)
    + (c.dot ? `<i style="position:absolute;display:block;width:${d}px;height:${d}px;left:${-d / 2}px;top:${-d / 2}px;background:${c.color};box-shadow:${sh}"></i>` : '');
}

// ───── 移动端（手瓦）行组件 ─────
function mSeg(label, path, opts, value, sub = '', type = 'str') {
  return `<div class="tsr"><div class="tsr-l"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="tsr-c tsm-seg">${opts.map(([v, t]) => `<button type="button" class="${String(v) === String(value) ? 'on' : ''}" data-ts-seg="${path}" data-v="${esc(v)}" data-type="${type}">${t}</button>`).join('')}</div></div>`;
}
function mToggle(label, path, val, sub = '', onText = '开启', offText = '关闭') {
  return `<div class="tsr"><div class="tsr-l"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="tsr-c tsm-seg"><button type="button" class="tsm-tg ${val ? 'on' : ''}" data-ts-toggle="${path}" data-on="${onText}" data-off="${offText}">${val ? onText : offText}</button></div></div>`;
}
function mRange(label, path, min, max, step, kind, val, sub = '') {
  return `<div class="tsr"><div class="tsr-l"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="tsr-c tsm-range">
    <button type="button" class="tsm-step" data-ts-step="${path}" data-dv="${-step}" aria-label="减小">−</button>
    <input type="range" data-ts-range="${path}" data-fmt="${kind}" min="${min}" max="${max}" step="${step}" value="${val}">
    <button type="button" class="tsm-step" data-ts-step="${path}" data-dv="${step}" aria-label="增大">＋</button>
    <span class="tsm-val" data-ts-val="${path}">${fmtVal(kind, val)}</span></div></div>`;
}
function mColorRow(s) {
  return `<div class="tsr"><div class="tsr-l"><b>准星颜色</b><small>当前 ${esc(s.crosshairColor)}</small></div><div class="tsr-c swatches">
    ${CH_COLORS.map((c) => `<button type="button" class="tsm-sw ${String(s.crosshairColor).toLowerCase() === c ? 'on' : ''}" data-ts-color="${c}" style="background:${c}" aria-label="准星颜色 ${c}"></button>`).join('')}
    <input type="color" class="tsm-colorin" data-ts-colorin value="${esc(s.crosshairColor)}" aria-label="自定义准星颜色">
  </div></div>`;
}

const PRESET_CARDS = [
  ['3', '三指布局', '默认', `<svg viewBox="0 0 100 56"><circle cx="16" cy="42" r="11" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.6)"/><circle cx="8" cy="25" r="7" fill="rgba(255,255,255,.5)"/><circle cx="92" cy="46" r="7" fill="rgba(255,255,255,.5)"/><circle cx="90" cy="17" r="5" fill="rgba(255,255,255,.5)"/><circle cx="81" cy="21" r="5" fill="rgba(255,255,255,.5)"/><circle cx="90" cy="29" r="5" fill="rgba(255,255,255,.5)"/><circle cx="50" cy="51" r="5" fill="rgba(255,215,106,.85)"/></svg>`],
  ['2', '二指布局', '推荐', `<svg viewBox="0 0 100 56"><circle cx="14" cy="42" r="11" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.6)"/><circle cx="86" cy="43" r="9" fill="rgba(255,255,255,.55)"/><circle cx="86" cy="27" r="5" fill="rgba(255,255,255,.45)"/><circle cx="75" cy="15" r="4.5" fill="rgba(255,255,255,.5)"/><circle cx="86" cy="13" r="4.5" fill="rgba(255,255,255,.5)"/><circle cx="76" cy="50" r="5" fill="rgba(255,215,106,.85)"/></svg>`],
  ['compact', '紧凑布局', '小屏', `<svg viewBox="0 0 100 56"><circle cx="15" cy="43" r="9" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.6)"/><circle cx="9" cy="26" r="5.5" fill="rgba(255,255,255,.5)"/><circle cx="91" cy="47" r="5.5" fill="rgba(255,255,255,.5)"/><circle cx="91" cy="20" r="4" fill="rgba(255,255,255,.5)"/><circle cx="83" cy="24" r="4" fill="rgba(255,255,255,.5)"/><circle cx="91" cy="31" r="4" fill="rgba(255,255,255,.5)"/><circle cx="50" cy="51" r="4" fill="rgba(255,215,106,.85)"/></svg>`],
  ['custom', '自定义布局', '自由', `<svg viewBox="0 0 100 56"><rect x="18" y="12" width="64" height="34" rx="3" fill="none" stroke="rgba(255,255,255,.5)" stroke-dasharray="4 3"/><circle cx="30" cy="30" r="6" fill="rgba(255,90,120,.8)"/><path d="M60 22l8 8M68 22l-8 8" stroke="rgba(255,255,255,.8)" stroke-width="2"/><path d="M70 38h12M78 35l4 3-4 3" stroke="rgba(255,255,255,.65)" stroke-width="1.6" fill="none"/></svg>`],
];

function mobilePanelHTML(save, tab) {
  const s = save.settings; const t = getTouch(save);
  if (tab === 'basic') {
    return `<div class="tsm-h"><b>基础</b><small>操作</small></div>
      ${mSeg('静步操作模式', 'touch.walkMode', [['inner', '摇杆内圈静步'], ['button', '按钮静步'], ['both', '同时开启']], t.walkMode, '摇杆内圈：轻推摇杆自动静步；按钮静步：只显示独立静步键')}
      ${mSeg('开镜模式', 'touch.adsMode', [['toggle', '点击开镜'], ['hold', '长按开镜']], t.adsMode, '点击开镜：点一下开镜再点取消；长按开镜：按住瞄准键时开镜')}
      ${mSeg('下蹲模式', 'touch.crouchMode', [['toggle', '点击切换'], ['hold', '长按下蹲']], t.crouchMode)}
      ${mToggle('辅助瞄准', 'touch.aimAssist', t.aimAssist, '开火 / 开镜时准星轻微吸附准星附近最近的敌人')}
      ${mToggle('开火时自动静步', 'touch.autoWalkFire', t.autoWalkFire, '按住开火瞬间自动切静步，降低移动时的子弹散布')}
      <div class="tsm-note">灵敏度、准星样式在左侧对应页签调整；按键位置与大小请在「界面布局」中拖拽自定义。所有修改即时生效并自动保存在本机。</div>`;
  }
  if (tab === 'layout') {
    return `<div class="tsm-h"><b>界面布局</b><small>操作布局</small></div>
      <div class="tsm-cards">${PRESET_CARDS.map(([k, name, tag, svg]) => `<button type="button" class="tsm-card ${t.preset === k ? 'on' : ''}" data-ts-preset="${k}"><span class="tag">${tag}</span>${svg}<b>${name}</b></button>`).join('')}</div>
      <button type="button" class="tsm-bigbtn" data-ts-edit-layout>编辑键位 · 拖动位置 / 调整大小</button>
      <div class="tsm-sub">关联设置</div>
      ${mSeg('摇杆方案', 'touch.joyMode', [['fixed', '固定摇杆'], ['follow', '跟随手指']], t.joyMode, '跟随手指：在左半屏任意处按下即在触点唤出摇杆')}
      ${mSeg('左开火键', 'touch.fireLeft', [['on', '开启'], ['off', '关闭']], t.fireLeft, '二指或左拇指只负责移动时可关闭左开火键')}
      ${mSeg('右开火键', 'touch.fireRight', [['always', '总是开启'], ['ads', '开镜开启'], ['off', '总是关闭']], t.fireRight)}
      ${mRange('按键大小', 'touch.size', 0.7, 1.3, 0.05, 'mul', t.size, '整体缩放全部触屏按键与技能圆（与自定义布局中的单键大小相乘）')}
      <button type="button" class="tsm-danger" data-ts-reset-layout>恢复默认三指布局</button>`;
  }
  if (tab === 'sens') {
    return `<div class="tsm-h"><b>灵敏度</b><small>滑屏设置</small></div>
      ${mSeg('灵敏度方案', 'touch.sensPreset', [['low', '低'], ['mid', '中'], ['high', '高'], ['custom', '自定义']], t.sensPreset, '低 0.20 · 中 0.35 · 高 0.55，手动拖动下方滑块后自动切换为「自定义」')}
      ${mRange('滑屏灵敏度', 'sensitivity', 0.05, 1.5, 0.01, 'dec2', s.sensitivity, '拖动屏幕转视角的灵敏度，对局与靶场即时生效')}
      ${mRange('开镜灵敏度', 'adsSensitivity', 0.3, 1.5, 0.05, 'dec2', s.adsSensitivity, '开镜状态下的视角灵敏度倍率')}
      ${mRange('垂直灵敏度（Y 轴）', 'touch.touchY', 0.5, 1.5, 0.02, 'mul', t.touchY, '上下滑动视角的倍率，左右不受影响')}`;
  }
  if (tab === 'cross') {
    return `<div class="tsm-h"><b>准星设置</b><small>预览与参数</small></div>
      <div class="ts-chprev"><div class="ts-ch">${crosshairInner(s)}</div></div>
      ${mColorRow(s)}
      ${mRange('准星长度', 'crosshairSize', 0, 16, 1, 'px', s.crosshairSize, '四条准星线的长度，0 为隐藏四线只留中心点')}
      ${mRange('准星间隙', 'crosshairGap', 0, 10, 1, 'px', s.crosshairGap)}
      ${mRange('准星粗细', 'crosshairThickness', 1, 6, 1, 'px', s.crosshairThickness)}
      ${mToggle('中心点', 'crosshairDot', s.crosshairDot !== false)}
      ${mToggle('黑色描边', 'crosshairOutline', s.crosshairOutline !== false, '亮色背景下更容易看清准星')}`;
  }
  if (tab === 'video') {
    return `<div class="tsm-h"><b>画面设置</b><small>性能与画质</small></div>
      ${mSeg('画质', 'quality', [['低', '低'], ['中', '中'], ['高', '高']], s.quality, '低：渲染像素比 1.0 更省电；高：按设备分辨率上限渲染更清晰')}
      ${mSeg('帧率上限', 'fpsLimit', [[30, '30'], [60, '60'], [120, '120'], [0, '不限']], s.fpsLimit, '限制渲染帧率以省电降温；「不限」跟随屏幕刷新率', 'num')}
      ${mToggle('胶片颗粒', 'grain', s.grain, '全屏叠加轻微胶片颗粒质感（电影感）')}
      <div class="tsm-note">画质、帧率上限与胶片颗粒修改后立即生效，返回对局无需重进。</div>`;
  }
  // other
  return `<div class="tsm-h"><b>其他</b><small>音频与重置</small></div>
    <div class="tsm-sub">音频</div>
    ${mRange('主音量', 'masterVolume', 0, 100, 1, 'pct', s.masterVolume)}
    ${mRange('音效音量', 'sfxVolume', 0, 100, 1, 'pct', s.sfxVolume, '枪声、技能、脚步、界面提示音')}
    ${mRange('音乐音量', 'musicVolume', 0, 100, 1, 'pct', s.musicVolume)}
    ${mToggle('特工语音', 'agentVoices', s.agentVoices !== false, '关闭后不再播放特工语音与对局播报')}
    <div class="tsm-sub">重置</div>
    <div class="tsr"><div class="tsr-l"><b>恢复默认设置</b><small>恢复全部操作 / 灵敏度 / 准星 / 画面 / 音频默认值（保留生涯与收藏）</small></div><div class="tsr-c"><button type="button" class="tsm-tg" data-ts-reset>恢复默认</button></div></div>
    <div class="tsm-note">瓦罗紫特 S16.70 —— 手机端手瓦风设置界面；电脑打开会自动使用电脑瓦风界面。</div>`;
}

// ───── 桌面端（电脑瓦）行组件 ─────
function dRow(label, ctrl, sub = '') {
  return `<div class="tsr tsd-row"><div class="tsr-l"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="tsd-ctrl">${ctrl}</div></div>`;
}
function dRange(label, path, min, max, step, kind, val, sub = '') {
  return dRow(label, `<span class="tsd-num" data-ts-val="${path}">${fmtVal(kind, val)}</span><input type="range" data-ts-range="${path}" data-fmt="${kind}" min="${min}" max="${max}" step="${step}" value="${val}">`, sub);
}
function dSeg(label, path, opts, value, type = 'str', sub = '') {
  return dRow(label, `<div class="tsr-c tsd-seg">${opts.map(([v, t]) => `<button type="button" class="${String(v) === String(value) ? 'on' : ''}" data-ts-seg="${path}" data-v="${esc(v)}" data-type="${type}">${t}</button>`).join('')}</div>`, sub);
}
function dToggle(label, path, val, sub = '') {
  return dSeg(label, path, [[true, '开启'], [false, '关闭']], !!val, 'bool', sub);
}

function desktopPanelHTML(save, tab) {
  const s = save.settings;
  if (tab === 'general') {
    return `<div class="tsd-cat">鼠标 / 视角</div>
      ${dRange('鼠标灵敏度', 'sensitivity', 0.05, 2, 0.01, 'dec2', s.sensitivity, '官方线性：0.07° / 计数 × 灵敏度')}
      ${dRange('开镜灵敏度', 'adsSensitivity', 0.2, 2, 0.05, 'dec2', s.adsSensitivity, '开镜后的视角灵敏度倍率')}
      ${dToggle('反转鼠标 Y 轴', 'invertY', s.invertY)}
      <div class="tsd-cat">地图</div>
      ${dRange('小地图大小', 'minimapSize', 0.7, 1.3, 0.05, 'mul', s.minimapSize, '对局左上小地图缩放')}`;
  }
  if (tab === 'controls') {
    const kb = s.keybinds || {};
    return `<div class="tsd-cat">键位（点击键位按钮后按下新按键改绑，Esc 取消；冲突自动互换并立即存档）</div>
      ${['移动', '战斗', '技能', '界面'].map((g) => `<div class="tsd-cat" style="margin:8px 0 4px">${g}</div><div class="tsd-keys">${KEY_ACTIONS.filter((a) => a.group === g).map((a) => `<div class="tsd-key"><span>${a.label}</span><button type="button" data-ts-rebind="${a.id}">${keyLabel(kb[a.id])}</button></div>`).join('')}</div>`).join('')}
      <div style="display:flex;justify-content:flex-end;margin-top:10px"><button type="button" class="tsd-btn ghost" data-ts-keyreset>恢复默认键位</button></div>`;
  }
  if (tab === 'cross') {
    return `<div class="tsd-prev"><div class="ts-ch">${crosshairInner(s)}</div></div>
      ${dRow('准星颜色', `<span class="tsd-num" style="flex:0 0 70px;color:#cfd6dc">${esc(s.crosshairColor)}</span><input type="color" data-ts-colorin value="${esc(s.crosshairColor)}" style="width:44px;height:26px;padding:0;border:1px solid rgba(236,232,225,.3);background:none">`)}
      ${dRange('准星长度', 'crosshairSize', 0, 16, 1, 'px', s.crosshairSize, '内线长度，0 为隐藏四线')}
      ${dRange('准星间隙', 'crosshairGap', 0, 10, 1, 'px', s.crosshairGap)}
      ${dRange('准星粗细', 'crosshairThickness', 1, 6, 1, 'px', s.crosshairThickness)}
      ${dToggle('中心点', 'crosshairDot', s.crosshairDot !== false)}
      ${dToggle('黑色描边', 'crosshairOutline', s.crosshairOutline !== false)}`;
  }
  if (tab === 'video') {
    return `<div class="tsd-cat">画质</div>
      ${dSeg('画面质量', 'quality', [['低', '低'], ['中', '中'], ['高', '高']], s.quality, 'str', '低：渲染像素比 1.0；高：按设备分辨率上限渲染')}
      ${dSeg('帧率上限', 'fpsLimit', [[30, '30'], [60, '60'], [120, '120'], [0, '不限']], s.fpsLimit, 'num')}
      ${dToggle('胶片颗粒', 'grain', s.grain, '全屏叠加轻微胶片颗粒质感')}`;
  }
  // audio
  return `<div class="tsd-cat">音量</div>
    ${dRange('主音量', 'masterVolume', 0, 100, 1, 'pct', s.masterVolume)}
    ${dRange('音效音量', 'sfxVolume', 0, 100, 1, 'pct', s.sfxVolume, '枪声、技能、脚步、界面提示音')}
    ${dRange('音乐音量', 'musicVolume', 0, 100, 1, 'pct', s.musicVolume)}
    <div class="tsd-cat">语音</div>
    ${dToggle('特工语音', 'agentVoices', s.agentVoices !== false, '关闭后不再播放特工语音与对局播报')}`;
}

function renderPanel(root, save, ctx) {
  const isMobile = root.querySelector('.ts-root.ts-m');
  if (isMobile) {
    root.querySelectorAll('.tsm-nav [data-ts-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tsTab === uiState.mtab));
    const panel = root.querySelector('.tsm-panel');
    if (panel) { panel.innerHTML = mobilePanelHTML(save, uiState.mtab); panel.scrollTop = 0; }
  } else {
    root.querySelectorAll('.tsd-tabs [data-ts-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tsTab === uiState.dtab));
    const panel = root.querySelector('.tsd-inner');
    if (panel) { panel.innerHTML = desktopPanelHTML(save, uiState.dtab); }
    const body = root.querySelector('.tsd-body'); if (body) body.scrollTop = 0;
  }
}
function updateCrosshairPreview(root, save) {
  const s = save.settings;
  root.querySelectorAll('.ts-chprev .ts-ch, .tsd-prev .ts-ch').forEach((el) => { el.innerHTML = crosshairInner(s); });
}

export function renderSettingsHTML(save) {
  ensureStyle();
  const touch = isTouchDevice();
  if (touch) {
    return `<div class="ts-root ts-m" data-ts-mode="mobile">
      <div class="tsm-top">
        <button type="button" class="tsm-back" data-ts-back aria-label="返回">‹</button>
        <span class="tsm-title">设置</span>
        <span class="tsm-spacer"></span>
        <span class="tsm-hint">自动保存 · 即时生效</span>
        <span class="tsm-prof"><i>${esc((save.profile && save.profile.name || '特').slice(0, 1))}</i>${esc(save.profile && save.profile.name || '')}</span>
      </div>
      <div class="tsm-body">
        <nav class="tsm-nav">${MTABS.map(([k, n]) => `<button type="button" data-ts-tab="${k}" class="${uiState.mtab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
        <section class="tsm-panel">${mobilePanelHTML(save, uiState.mtab)}</section>
      </div>
    </div>`;
  }
  return `<div class="ts-root ts-d" data-ts-mode="desktop">
    <div class="tsd-top">
      <div class="tsd-tabs">${DTABS.map(([k, n]) => `<button type="button" data-ts-tab="${k}" class="${uiState.dtab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <button type="button" class="tsd-x" data-ts-close aria-label="关闭">✕</button>
    </div>
    <div class="tsd-body"><div class="tsd-inner">${desktopPanelHTML(save, uiState.dtab)}</div></div>
    <div class="tsd-foot">
      <button type="button" class="tsd-btn ghost" id="set-exit" data-ts-exit>退出到桌面</button>
      <button type="button" class="tsd-btn ghost" data-ts-reset>恢复默认设置</button>
      <button type="button" class="tsd-btn pri" data-ts-close>关闭设置</button>
    </div>
  </div>`;
}

export function bindSettingsUI(root, ctx) {
  const save = ctx.save;
  const isMobile = () => !!root.querySelector('.ts-root.ts-m');
  ctx.toast = ctx.toast || (() => {});
  const findRange = (path) => root.querySelector(`[data-ts-range="${path}"]`);
  const refreshVal = (path, kind, v) => root.querySelectorAll(`[data-ts-val="${path}"]`).forEach((sp) => { sp.textContent = fmtVal(kind, v); });
  const refreshSeg = (path, v) => root.querySelectorAll(`[data-ts-seg="${path}"]`).forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(v)));
  ctx.rerender = () => renderPanel(root, save, ctx);

  root.addEventListener('click', (e) => {
    const tgt = e.target;
    if (!tgt || !tgt.closest) return;
    const tab = tgt.closest('[data-ts-tab]');
    if (tab) {
      if (isMobile()) uiState.mtab = tab.dataset.tsTab; else uiState.dtab = tab.dataset.tsTab;
      renderPanel(root, save, ctx);
      return;
    }
    if (tgt.closest('[data-ts-exit]')) {
      try { saveGame(save); } catch (_) {}
      if (ctx.go) ctx.go('exit');
      return;
    }
    if (tgt.closest('[data-ts-back], [data-ts-close]')) {
      try { saveGame(save); } catch (_) {}
      if (ctx.go) ctx.go('menu', { force: true });
      return;
    }
    const preset = tgt.closest('[data-ts-preset]');
    if (preset) {
      const v = preset.dataset.tsPreset;
      if (v === 'custom') {
        openTouchLayoutEditor(save, {
          onSaved: () => { commit(save, ctx, 'touch'); try { ctx.toast && ctx.toast('键位布局已保存，进入对局生效'); } catch (_) {} renderPanel(root, save, ctx); },
          onClose: () => { renderPanel(root, save, ctx); },
        });
      } else {
        save.settings.touch.preset = v;
        commit(save, ctx, 'touch');
        renderPanel(root, save, ctx);
      }
      return;
    }
    if (tgt.closest('[data-ts-edit-layout]')) {
      openTouchLayoutEditor(save, {
        onSaved: () => { commit(save, ctx, 'touch'); try { ctx.toast && ctx.toast('键位布局已保存，进入对局生效'); } catch (_) {} renderPanel(root, save, ctx); },
        onClose: () => { renderPanel(root, save, ctx); },
      });
      return;
    }
    if (tgt.closest('[data-ts-reset-layout]')) {
      save.settings.touch.preset = '3'; save.settings.touch.custom = {};
      commit(save, ctx, 'touch');
      try { ctx.toast && ctx.toast('已恢复默认三指布局'); } catch (_) {}
      renderPanel(root, save, ctx);
      return;
    }
    const seg = tgt.closest('[data-ts-seg]');
    if (seg) {
      const path = seg.dataset.tsSeg; let v = seg.dataset.v;
      if (seg.dataset.type === 'num') v = +v; else if (seg.dataset.type === 'bool') v = v === 'true';
      const orig = v;
      if (path === 'touch.sensPreset') {
        if (v !== 'custom' && SENS_PRESETS[v] != null) {
          save.settings.sensitivity = SENS_PRESETS[v];
          const inp = findRange('sensitivity'); if (inp) inp.value = SENS_PRESETS[v];
          refreshVal('sensitivity', 'dec2', SENS_PRESETS[v]);
        }
      }
      if (path === 'fpsLimit' || path === 'quality' || path === 'touch.walkMode' || path === 'touch.adsMode' || path === 'touch.crouchMode' || path === 'touch.joyMode' || path === 'touch.fireLeft' || path === 'touch.fireRight') { /* 无需重绘 */ }
      setPath(save, path, orig);
      refreshSeg(path, orig);
      if (path === 'touch.sensPreset') {
        // 自定义时保持原值；重绘会让滑块状态更直观
        renderPanel(root, save, ctx);
      }
      commit(save, ctx, path);
      return;
    }
    const tg = tgt.closest('[data-ts-toggle]');
    if (tg) {
      const path = tg.dataset.tsToggle;
      const v = !getPath(save, path);
      setPath(save, path, v);
      tg.classList.toggle('on', v);
      tg.textContent = v ? (tg.dataset.on || '开启') : (tg.dataset.off || '关闭');
      commit(save, ctx, path);
      if (path.startsWith('crosshair')) updateCrosshairPreview(root, save);
      return;
    }
    const step = tgt.closest('[data-ts-step]');
    if (step) {
      const path = step.dataset.tsStep; const inp = findRange(path); if (!inp) return;
      const min = +inp.min, max = +inp.max, stepV = Math.abs(+step.dataset.dv) || (+inp.step || 1);
      let v = Math.max(min, Math.min(max, (+inp.value || 0) + (+step.dataset.dv)));
      v = Math.round(v / stepV) * stepV;
      v = Math.max(min, Math.min(max, +v.toFixed(4)));
      inp.value = v;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const col = tgt.closest('[data-ts-color]');
    if (col) {
      save.settings.crosshairColor = col.dataset.tsColor;
      root.querySelectorAll('.tsm-sw').forEach((x) => x.classList.toggle('on', x.dataset.tsColor === col.dataset.tsColor));
      const ci = root.querySelector('[data-ts-colorin]'); if (ci) ci.value = col.dataset.tsColor;
      updateCrosshairPreview(root, save);
      commit(save, ctx, 'crosshairColor');
      return;
    }
    const rb = tgt.closest('[data-ts-rebind]');
    if (rb) {
      const action = rb.dataset.tsRebind;
      const actLabel = (KEY_ACTIONS.find((a) => a.id === action) || {}).label || action;
      rb.textContent = '按新键…'; rb.classList.add('on');
      let done = false;
      const finish = (code) => {
        if (done) return; done = true;
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('mousedown', onMouse, true);
        if (!code) { renderPanel(root, save, ctx); return; }
        const res = rebindKey(save, action, code);
        if (!res.ok) { try { ctx.toast && ctx.toast(res.error || '改绑失败'); } catch (_) {} renderPanel(root, save, ctx); return; }
        const sw = res.swapped ? `，原「${(KEY_ACTIONS.find((a) => a.id === res.swapped) || {}).label || res.swapped}」与之互换为 ${keyLabel(save.settings.keybinds[res.swapped])}` : '';
        try { ctx.toast && ctx.toast(`「${actLabel}」已改绑为 ${keyLabel(code)}${sw}（已存档）`); } catch (_) {}
        commit(save, ctx, 'keybinds');
        renderPanel(root, save, ctx);
      };
      const onKey = (ev) => { ev.preventDefault(); ev.stopPropagation(); finish(codeFromEvent(ev)); };
      const onMouse = (ev) => { ev.preventDefault(); ev.stopPropagation(); finish('Mouse' + ev.button); };
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('mousedown', onMouse, true);
      return;
    }
    if (tgt.closest('[data-ts-keyreset]')) {
      resetKeybinds(save);
      try { ctx.toast && ctx.toast('已恢复默认键位'); } catch (_) {}
      commit(save, ctx, 'keybinds');
      renderPanel(root, save, ctx);
      return;
    }
    if (tgt.closest('[data-ts-reset]')) {
      resetSettings(save);
      commit(save, ctx, '*');
      try { ctx.toast && ctx.toast('已恢复默认设置'); } catch (_) {}
      renderPanel(root, save, ctx);
      updateCrosshairPreview(root, save);
      return;
    }
  });

  const onInput = (e) => {
    const tgt = e.target; if (!tgt) return;
    const ci = tgt.closest && tgt.closest('[data-ts-colorin]');
    if (ci) {
      save.settings.crosshairColor = ci.value;
      root.querySelectorAll('.tsm-sw').forEach((x) => x.classList.toggle('on', x.dataset.tsColor === ci.value));
      updateCrosshairPreview(root, save);
      commit(save, ctx, 'crosshairColor');
      return;
    }
    const inp = tgt.closest && tgt.closest('[data-ts-range]');
    if (!inp) return;
    const path = inp.dataset.tsRange, kind = inp.dataset.fmt || 'str';
    const v = kind === 'str' ? inp.value : parseFloat(inp.value);
    setPath(save, path, v);
    refreshVal(path, kind, v);
    if (path === 'sensitivity' || path === 'adsSensitivity' || path === 'touch.touchY') {
      if (save.settings.touch && save.settings.touch.sensPreset !== 'custom') {
        save.settings.touch.sensPreset = 'custom';
        refreshSeg('touch.sensPreset', 'custom');
      }
    }
    if (path.startsWith('crosshair')) updateCrosshairPreview(root, save);
    commit(save, ctx, path);
  };
  root.addEventListener('input', onInput);
  root.addEventListener('change', onInput);
}

// ───── 样式（只注入一次） ─────
function ensureStyle() {
  if (styleInjected || document.getElementById('ts-style')) { styleInjected = true; return; }
  styleInjected = true;
  const st = document.createElement('style'); st.id = 'ts-style';
  st.textContent = `
#scr-settings{background:transparent!important}
.ts-root{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;pointer-events:auto;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC","Segoe UI",sans-serif;user-select:none;-webkit-user-select:none}
.ts-root button{pointer-events:auto;font-family:inherit}
/* ═════════ 手机端 · 手瓦风（深紫底 + 红色高亮 + 左侧分类） ═════════ */
.ts-m{color:#f0edf7;background:radial-gradient(120% 150% at 76% 28%,#3d2c5c 0%,#261c40 36%,#191329 70%,#120e1e 100%)}
.ts-m::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 86% 12%,rgba(255,80,120,.16),transparent 42%),linear-gradient(180deg,rgba(255,255,255,.03),transparent 30%)}
.tsm-top{position:relative;z-index:2;flex:0 0 auto;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;background:linear-gradient(180deg,rgba(8,6,16,.78),rgba(8,6,16,.3));border-bottom:1px solid rgba(255,255,255,.08)}
.tsm-back{width:28px;height:28px;border:0;background:none;color:#fff;font-size:21px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer}
.tsm-title{font-size:15px;font-weight:800;letter-spacing:2px;text-shadow:0 1px 4px rgba(0,0,0,.5)}
.tsm-spacer{flex:1}
.tsm-hint{font-size:10px;color:#a79fc0;letter-spacing:1px}
.tsm-prof{display:inline-flex;align-items:center;gap:5px;font-size:10px;color:#e6dff5;padding:2px 8px 2px 3px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)}
.tsm-prof i{width:18px;height:18px;border-radius:50%;background:linear-gradient(135deg,#ff5a7a,#7c4dff);font-style:normal;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center}
.tsm-body{position:relative;z-index:2;flex:1;min-height:0;display:flex}
.tsm-nav{flex:0 0 92px;display:flex;flex-direction:column;padding:2px 0;overflow-y:auto;background:linear-gradient(180deg,rgba(12,9,22,.42),rgba(12,9,22,.24));border-right:1px solid rgba(255,255,255,.06)}
.tsm-nav button{position:relative;border:0;background:none;color:#b3adc7;font-size:12px;font-weight:600;letter-spacing:1px;text-align:left;padding:12px 4px 12px 14px;cursor:pointer;white-space:nowrap}
.tsm-nav button.on{color:#fff;font-weight:800;background:linear-gradient(90deg,rgba(255,59,92,.95),rgba(255,59,92,.42) 66%,rgba(255,59,92,0))}
.tsm-nav button.on::before{content:'';position:absolute;left:0;top:6px;bottom:6px;width:3px;background:#ff6c85}
.tsm-panel{flex:1;min-width:0;overflow-y:auto;padding:6px 14px 22px 12px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent}
.tsm-h{display:flex;align-items:baseline;gap:8px;margin:2px 0 7px;padding-left:8px;border-left:3px solid #ff3b5c}
.tsm-h b{font-size:14px;font-weight:800;letter-spacing:1.5px}
.tsm-h small{font-size:10px;color:#aaa3c0}
.tsm-sub{margin:10px 0 4px;font-size:11px;font-weight:800;letter-spacing:1.5px;color:#ffb3c0;padding-left:2px}
.tsr{display:flex;align-items:center;gap:8px;min-height:38px;padding:5px 8px;margin-bottom:4px;border-radius:3px;background:linear-gradient(90deg,rgba(255,255,255,.07),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.055)}
.tsr-l{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.tsr-l b{font-size:12px;font-weight:700;color:#f2eff9;letter-spacing:.4px;white-space:nowrap}
.tsr-l small{font-size:9.5px;color:#9d97b4;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tsr-c{flex:0 0 auto;display:flex;align-items:center;gap:4px}
.tsm-seg button{min-width:52px;padding:7px 8px;font-size:11px;font-weight:700;line-height:1;color:#cfc9de;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:2px;cursor:pointer;white-space:nowrap;letter-spacing:.5px}
.tsm-seg button.on{color:#fff;font-weight:800;background:linear-gradient(180deg,#ff4b6b,#e02c50);border-color:#ff6c85;box-shadow:0 0 10px rgba(255,60,95,.42)}
.tsm-seg button.tsm-tg{min-width:64px}
.tsm-range input[type=range]{width:100px;height:22px;accent-color:#ff4666;margin:0}
.tsm-step{width:22px;height:22px;border-radius:2px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:#fff;font-size:13px;font-weight:800;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.tsm-val{min-width:42px;text-align:right;font:800 11px/1 ui-monospace,monospace;color:#ffe6a3}
.tsm-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:2px 0 8px}
.tsm-card{position:relative;padding:6px 5px 6px;background:linear-gradient(160deg,rgba(44,36,70,.92),rgba(24,19,42,.92));border:1.5px solid rgba(255,255,255,.12);border-radius:3px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:#d9d4e8}
.tsm-card.on{border-color:#ff546f;box-shadow:0 0 14px rgba(255,70,100,.35),inset 0 0 18px rgba(255,70,100,.12);color:#fff}
.tsm-card svg{width:100%;height:46px;background:linear-gradient(180deg,rgba(120,130,160,.24),rgba(40,44,64,.36));border-radius:2px;display:block}
.tsm-card b{font-size:11px;font-weight:800;letter-spacing:.5px}
.tsm-card .tag{position:absolute;right:3px;top:3px;font-size:8px;padding:1px 4px;background:rgba(255,255,255,.16);border-radius:2px;color:#efeaf8}
.tsm-card.on .tag{background:#ff3b5c;color:#fff}
.tsm-bigbtn{display:block;width:100%;padding:10px;margin:0 0 4px;background:linear-gradient(90deg,#ff3b5c,#e22a55);border:0;border-radius:3px;color:#fff;font-size:12px;font-weight:800;letter-spacing:2px;cursor:pointer;box-shadow:0 4px 14px rgba(255,50,90,.35)}
.tsm-danger{display:block;width:100%;margin-top:6px;padding:8px;background:rgba(255,70,90,.08);border:1px solid rgba(255,90,110,.45);border-radius:3px;color:#ff97a8;font-size:11px;font-weight:700;letter-spacing:1px;cursor:pointer}
.tsm-note{font-size:10px;color:#9d97b4;line-height:1.65;margin:6px 2px 0}
.ts-chprev{position:relative;height:74px;margin:2px 0 7px;border-radius:3px;background:radial-gradient(circle at 50% 46%,#75818d 0%,#4c5560 58%,#343b44 100%);border:1px solid rgba(255,255,255,.12);overflow:hidden}
.ts-chprev::before{content:'';position:absolute;left:0;right:0;top:38%;height:16%;background:rgba(20,24,30,.28)}
.ts-ch{position:absolute;left:50%;top:50%;width:0;height:0}
.ts-ch i{display:block}
.swatches{flex-wrap:wrap;justify-content:flex-end;max-width:300px}
.tsm-sw{width:23px;height:23px;border-radius:3px;border:2px solid rgba(255,255,255,.22);cursor:pointer;padding:0}
.tsm-sw.on{border-color:#fff;box-shadow:0 0 0 2px #ff3b5c}
.tsm-colorin{width:30px;height:23px;padding:0;border:1px solid rgba(255,255,255,.3);background:none}
/* ═════════ 电脑端 · 电脑瓦风（#0f1923 + 顶部页签 + 米白/红） ═════════ */
.ts-d{color:#ece8e1;background:linear-gradient(160deg,#1a2d3c 0%,#0f1923 46%,#0b131b 100%)}
.ts-d::before{content:'';position:absolute;inset:0;pointer-events:none;opacity:.5;background:repeating-linear-gradient(115deg,rgba(255,255,255,.018) 0 2px,transparent 2px 46px),radial-gradient(60% 50% at 70% 20%,rgba(63,140,160,.16),transparent 70%)}
.tsd-top{position:relative;z-index:2;flex:0 0 auto;display:flex;align-items:center;justify-content:center;height:46px;border-bottom:1px solid rgba(236,232,225,.12);background:rgba(9,15,21,.55)}
.tsd-tabs{display:flex;gap:36px}
.tsd-tabs button{position:relative;border:0;background:none;color:#8d99a4;font-size:11px;font-weight:800;letter-spacing:3px;padding:15px 2px 13px;cursor:pointer}
.tsd-tabs button.on{color:#fff}
.tsd-tabs button.on::after{content:'';position:absolute;left:50%;bottom:5px;width:5px;height:5px;transform:translateX(-50%) rotate(45deg);background:#ff4655;box-shadow:0 0 6px rgba(255,70,85,.8)}
.tsd-x{position:absolute;right:24px;top:9px;width:28px;height:28px;border:0;background:none;color:#cfd6dc;font-size:18px;cursor:pointer}
.tsd-x:hover{color:#fff}
.tsd-body{position:relative;z-index:2;flex:1;min-height:0;overflow-y:auto;padding:8px 0 10px}
.tsd-inner{width:min(880px,86%);margin:0 auto}
.tsd-cat{font-size:10px;font-weight:800;letter-spacing:3px;color:#93a0aa;margin:10px 2px 5px;text-transform:uppercase}
.tsd-row{background:rgba(255,255,255,.045);border:0;border-radius:0;margin-bottom:2px;padding:6px 12px;min-height:38px}
.tsd-row .tsr-l b{font-size:12.5px;font-weight:600;letter-spacing:.8px;color:#d8dfe5;white-space:normal}
.tsd-row .tsr-l small{font-size:9.5px;color:#8391a0}
.tsd-ctrl{flex:0 0 370px;display:flex;align-items:center;justify-content:flex-end;gap:10px}
.tsd-ctrl input[type=range]{flex:1;accent-color:#ff4655;height:20px;margin:0}
.tsd-num{flex:0 0 46px;text-align:right;font:700 12px/1 ui-monospace,monospace;color:#f1ebe1}
.tsd-seg{display:flex;width:100%;background:rgba(255,255,255,.055)}
.tsd-seg button{flex:1;padding:8px 0;background:transparent;border:1px solid transparent;color:#93a0aa;font-size:11px;font-weight:700;letter-spacing:1.5px;cursor:pointer}
.tsd-seg button.on{background:rgba(236,232,225,.2);color:#fff;border-color:rgba(236,232,225,.32)}
.tsd-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:2px 12px}
.tsd-key{display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,.045);padding:5px 10px;font-size:11.5px;color:#cfd6dc}
.tsd-key button{min-width:86px;padding:5px 8px;background:rgba(255,255,255,.09);border:1px solid rgba(236,232,225,.22);color:#ece8e1;font-size:11px;font-weight:700;cursor:pointer}
.tsd-key button.on{background:#ff4655;border-color:#ff4655}
.tsd-prev{position:relative;height:140px;margin-bottom:10px;background:linear-gradient(180deg,#72818d 0%,#566370 55%,#3f4a55 100%);border:1px solid rgba(236,232,225,.12);overflow:hidden}
.tsd-prev::before{content:'';position:absolute;left:0;right:0;top:40%;height:14%;background:rgba(20,24,30,.28)}
.tsd-foot{position:relative;z-index:2;flex:0 0 auto;display:flex;justify-content:center;gap:12px;padding:8px 0 12px;background:linear-gradient(180deg,rgba(8,13,18,0),rgba(8,13,18,.62))}
.tsd-btn{padding:9px 42px;font-size:12px;font-weight:800;letter-spacing:2px;border:0;cursor:pointer}
.tsd-btn.pri{background:#79e0c8;color:#0c1a1a;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
.tsd-btn.pri:hover{background:#94efd9}
.tsd-btn.ghost{background:transparent;color:#cfd6dc;border:1px solid rgba(236,232,225,.3)}
.tsd-btn.ghost:hover{background:rgba(236,232,225,.1);color:#fff}
`;
  document.head.appendChild(st);
}