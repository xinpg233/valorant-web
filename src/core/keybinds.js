// S6 键位改绑：动作表 / 国服键名显示 / 冲突交换 / 写入 localStorage 存档
import { saveGame, DEFAULT_SAVE } from './save.js?v=49087fc8';

// 动作表（id 与 save.settings.keybinds 的键一致；只列可改绑的按键类动作，鼠标左右键固定）
export const KEY_ACTIONS = [
  { id: 'forward', label: '前进', group: '移动' },
  { id: 'back', label: '后退', group: '移动' },
  { id: 'left', label: '左移', group: '移动' },
  { id: 'right', label: '右移', group: '移动' },
  { id: 'jump', label: '跳跃', group: '移动' },
  { id: 'crouch', label: '蹲下', group: '移动' },
  { id: 'walk', label: '静步', group: '移动' },
  { id: 'fire', label: '开火', group: '战斗' },
  { id: 'ads', label: '开镜 / 次要射击', group: '战斗' },
  { id: 'reload', label: '换弹', group: '战斗' },
  { id: 'use', label: '交互 / 下包 / 拆包', group: '战斗' },
  { id: 'buy', label: '购买菜单', group: '战斗' },
  { id: 'abilityC', label: '技能 C', group: '技能' },
  { id: 'abilityQ', label: '技能 Q', group: '技能' },
  { id: 'abilityE', label: '技能 E（招牌）', group: '技能' },
  { id: 'abilityX', label: '终极技能 X', group: '技能' },
  { id: 'scoreboard', label: '计分板', group: '界面' },
];

const CODE_NAMES = {
  Space: '空格', ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
  AltLeft: '左 Alt', AltRight: '右 Alt', Tab: 'Tab', CapsLock: 'Caps', Enter: '回车', Backspace: '退格',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Mouse0: '鼠标左键', Mouse1: '鼠标中键', Mouse2: '鼠标右键', Mouse3: '鼠标侧键1', Mouse4: '鼠标侧键2',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\',
};

/** 事件/代码 → 显示用键名（国服口径） */
export function keyLabel(code) {
  if (!code) return '—';
  if (CODE_NAMES[code]) return CODE_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return '小键盘 ' + code.slice(6);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  return code;
}

/** 从键盘 / 鼠标事件取键码（改绑录制用）；返回 null 表示该键不可改绑 */
export function codeFromEvent(e) {
  if (e.type === 'mousedown') return 'Mouse' + e.button;
  if (e.type === 'keydown') {
    if (e.code === 'Escape') return null;
    return e.code || null;
  }
  return null;
}

/** 该键码是否可绑定（Esc 保留给取消/菜单，不允许占用） */
export function isBindable(code) {
  return !!code && code !== 'Escape';
}

/**
 * 改绑一个动作：若目标键已被其它动作占用，则两者互换（不产生重复键位）。
 * 写回 save.settings.keybinds 并立即存 localStorage。
 * @returns {{ok:boolean, action:string, code:string, swapped?:string, error?:string}}
 */
export function rebindKey(save, action, code) {
  if (!isBindable(code)) return { ok: false, action, error: '该键不可绑定' };
  const kb = save.settings.keybinds;
  if (!(action in kb)) return { ok: false, action, error: '未知动作' };
  if (kb[action] === code) return { ok: true, action, code, swapped: null };
  let swapped = null;
  for (const id of Object.keys(kb)) {
    if (id !== action && kb[id] === code) { swapped = id; kb[id] = kb[action]; break; }
  }
  kb[action] = code;
  saveGame(save);
  return { ok: true, action, code, swapped };
}

/** 恢复默认键位（仅键位，不影响其它设置） */
export function resetKeybinds(save) {
  save.settings.keybinds = { ...DEFAULT_SAVE.settings.keybinds };
  saveGame(save);
}

/** 把存档里的键位应用到玩家控制器（只用移动相关 7 个键） */
export function applyKeybinds(controller, save) {
  const kb = save?.settings?.keybinds;
  if (!kb) return;
  controller.setKeybinds({
    forward: kb.forward, back: kb.back, left: kb.left, right: kb.right,
    jump: kb.jump, crouch: kb.crouch, walk: kb.walk,
  });
}