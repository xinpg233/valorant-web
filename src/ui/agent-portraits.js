// S13：特工官方头像/立绘素材（valorant-api.com 国服同源素材，已本地化到 assets/agents/）
// 头像 144×144（HUD 顶栏 / 击杀播报 / 计分板 / 结算卡片），立绘高 420px（结算获胜方 5 人卡片）。
export function agentIconPath(id) { return `assets/agents/${id}_icon.png`; }
export function agentFullPath(id) { return `assets/agents/${id}_full.png`; }
// S16.11：官方技能图标（valorant-api 同源，assets/skills/{id}_{slot}.png，128×128 白色剪影）
export function skillIconPath(id, slot) { return `assets/skills/${id}_${slot}.png`; }

export function agentAvatarHTML(id, cls = '', fallbackName = '?') {
  const ch = String(fallbackName || '?').slice(0, 1);
  const src = id && id !== 'spike' ? agentIconPath(id) : '';
  const img = src ? `<img src="${src}" alt="" draggable="false" onerror="this.style.display='none'">` : '';
  return `<span class="bm-av ${cls}"><b>${ch}</b>${img}</span>`;
}