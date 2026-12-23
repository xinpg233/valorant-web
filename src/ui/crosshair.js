// S16.13 准星样式统一应用：把设置里的 颜色/长度/间隙/粗细/中心点/描边 真正写到对局 #bm-cross 与靶场 #rg-cross
export function crosshairStyle(s = {}) {
  const color = s.crosshairColor || '#00ff88';
  const len = Number.isFinite(+s.crosshairSize) ? Math.max(0, +s.crosshairSize) : 6;
  const gap = Number.isFinite(+s.crosshairGap) ? Math.max(0, +s.crosshairGap) : 3;
  const th = Number.isFinite(+s.crosshairThickness) ? Math.max(1, +s.crosshairThickness) : 2;
  const outline = s.crosshairOutline !== false;
  const dot = s.crosshairDot !== false;
  return { color, len, gap, th, outline, dot };
}

// S16.60：动态准星扩散。applyCrosshair 保存基础样式，后续每帧仅重算四根准星线的位置（间隙 = 用户设置 + 当前散布），
// 不再像旧逻辑那样直接写 CSS 变量（会被 applyCrosshair 写入的 inline left/top 覆盖，实际上扩散完全看不见）。
function placeCrossLines(container, extraPx = 0) {
  const c = container && container._chStyle;
  if (!c) return;
  const g = c.gap + Math.max(0, Math.min(36, +extraPx || 0));
  const half = c.th / 2;
  const isRange = !!container._chRange;
  const get = (sel) => container.querySelector(sel);
  const put = (el, x, y) => { if (!el || el.style.display === 'none') return; el.style.left = x + 'px'; el.style.top = y + 'px'; };
  put(get(isRange ? '.rg-ch-t' : 'i.t'), -half, -(g + c.len));
  put(get(isRange ? '.rg-ch-b' : 'i.b'), -half, g);
  put(get(isRange ? '.rg-ch-l' : 'i.l'), -(g + c.len), -half);
  put(get(isRange ? '.rg-ch-r' : 'i.r'), g, -half);
}

/** 实时扩散：extraPx 为额外像素间隙（负值按 0 处理）。靶场与对局通用。 */
export function setCrosshairBloom(container, extraPx = 0) {
  placeCrossLines(container, extraPx);
}

export function applyCrosshair(container, s = {}) {
  if (!container) return;
  const c = crosshairStyle(s);
  const isRange = container.classList.contains('rg-cross') || container.id === 'rg-cross';
  container._chStyle = c;
  container._chRange = isRange;
  const shadow = c.outline ? '0 0 0 1px rgba(0,0,0,.62)' : 'none';
  try {
    container.style.setProperty('--ch', c.color);
    container.style.setProperty('--ch-color', c.color);
  } catch (_) {}
  const q = (sel) => container.querySelector(sel);
  const line = (el, w, h, x, y) => {
    if (!el) return;
    const off = c.len <= 0 || c.th <= 0;
    el.style.display = off ? 'none' : 'block';
    el.style.width = w + 'px'; el.style.height = h + 'px';
    if (isRange) { el.style.removeProperty('left'); el.style.removeProperty('top'); }
    else { el.style.left = x + 'px'; el.style.top = y + 'px'; }
    el.style.background = c.color;
    el.style.boxShadow = shadow;
  };
  const half = c.th / 2;
  if (isRange) {
    line(q('.rg-ch-t'), c.th, c.len, -half, -(c.gap + c.len));
    line(q('.rg-ch-b'), c.th, c.len, -half, c.gap);
    line(q('.rg-ch-l'), c.len, c.th, -(c.gap + c.len), -half);
    line(q('.rg-ch-r'), c.len, c.th, c.gap, -half);
    const dot = q('.rg-ch-dot');
    if (dot) {
      dot.style.display = c.dot ? 'block' : 'none';
      const d = Math.max(2, Math.round(c.th));
      dot.style.width = d + 'px'; dot.style.height = d + 'px';
      dot.style.background = c.color; dot.style.boxShadow = shadow;
    }
  } else {
    line(q('i.t'), c.th, c.len, -half, -(c.gap + c.len));
    line(q('i.b'), c.th, c.len, -half, c.gap);
    line(q('i.l'), c.len, c.th, -(c.gap + c.len), -half);
    line(q('i.r'), c.len, c.th, c.gap, -half);
    let dot = q('i.dot');
    if (!dot) {
      dot = document.createElement('i'); dot.className = 'dot';
      container.appendChild(dot);
    }
    dot.style.display = c.dot ? 'block' : 'none';
    const d = Math.max(2, Math.round(c.th));
    dot.style.position = 'absolute';
    dot.style.left = (-d / 2) + 'px'; dot.style.top = (-d / 2) + 'px';
    dot.style.width = d + 'px'; dot.style.height = d + 'px';
    dot.style.background = c.color; dot.style.boxShadow = shadow;
  }
  placeCrossLines(container, container._chBloom || 0);
}
