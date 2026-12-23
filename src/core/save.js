// 本地存档（localStorage）：设置 / 键位 / 生涯 / 收藏
const KEY = 'valorant-web.save.v1';

export const DEFAULT_SAVE = {
  // S16.8：默认档案换成通用占位（不再使用参考截图里的个人账号资料）
  profile: { name: '新晋特工', tag: '0001', level: 7, xp: 1200, xpNext: 3000, vp: 500, radianite: 20, kingdom: 800, title: '初来乍到' },
  settings: {
    sensitivity: 0.35, adsSensitivity: 1.0, fov: 103, invertY: false,
    crosshairColor: '#00ff88', crosshairSize: 6, crosshairGap: 3, crosshairThickness: 2, crosshairDot: true, crosshairOutline: true,
    quality: '中', masterVolume: 80, sfxVolume: 80, musicVolume: 40, agentVoices: true, grain: false,
    minimapSize: 1, fpsLimit: 0,
    // S16.13 手瓦触屏设置（仅触摸设备界面展示，全部即时生效并落盘）
    touch: {
      preset: '3', custom: {}, size: 1,
      adsMode: 'toggle', crouchMode: 'toggle', walkMode: 'both',
      aimAssist: true, autoWalkFire: false,
      joyMode: 'fixed', fireLeft: 'on', fireRight: 'always',
      sensPreset: 'custom', touchY: 1.0,
    },
    keybinds: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'ControlLeft', walk: 'ShiftLeft', reload: 'KeyR', use: 'KeyF', buy: 'KeyB', scoreboard: 'Tab', fire: 'Mouse0', ads: 'Mouse2', abilityC: 'KeyC', abilityQ: 'KeyQ', abilityE: 'KeyE', abilityX: 'KeyX' },
  },
  career: { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, rounds: 0, timePlayed: 0, aces: 0, agentStats: {}, recent: [], lastMatch: null, competitive: { matches: 0, wins: 0, tier: 0, rr: 0 } },
  collection: { agents: ['jett', 'sage', 'phoenix', 'sova', 'brimstone'], skins: [], cards: ['default'] },
  // S16.25 战斗通行证：高级通行证解锁状态（免费路线自动随等级解锁）
  pass: { premium: false },
  range: { bestStreak: 0, bestDps: 0 },
};

function deepMerge(base, extra) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return extra === undefined ? base : extra;
  const out = { ...base };
  if (extra && typeof extra === 'object') {
    for (const k of Object.keys(extra)) out[k] = deepMerge(base[k], extra[k]);
  }
  return out;
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const out = deepMerge(structuredClone(DEFAULT_SAVE), JSON.parse(raw));
    // S16.8：旧默认档案（鲸鱼娘特工 / 参考截图个人号 xin培根）一次性迁移到通用占位档案
    const p = out.profile || {};
    if (p.name === '鲸鱼娘特工' || p.name === 'xin培根') {
      p.name = '新晋特工'; p.title = '初来乍到'; p.level = 7; p.xp = 1200; p.xpNext = 3000;
      p.vp = 500; p.radianite = 20; p.kingdom = 800; p.tag = '0001';
    }
    return out;
  } catch (e) {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function saveGame(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 隐私模式忽略 */ }
}

export function resetSave() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
// S16.13 只恢复设置默认值（保留生涯 / 收藏 / 档案）
export function resetSettings(save) {
  if (!save) return;
  const fresh = structuredClone(DEFAULT_SAVE.settings);
  for (const k of Object.keys(save.settings || {})) delete save.settings[k];
  Object.assign(save.settings, fresh);
  saveGame(save);
}