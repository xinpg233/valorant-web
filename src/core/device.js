// S16.7 设备能力判定：触摸优先设备（手机 / 平板）不显示「点击画面锁定鼠标」这类桌面提示
export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    if ((navigator.maxTouchPoints || 0) > 0 && window.matchMedia && window.matchMedia('(hover: none)').matches) return true;
  } catch (_) { /* ignore */ }
  return false;
}