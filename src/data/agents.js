// 30 名特工数据（国服译名；技能名取自 BWIKI 无畏契约 / 国服官网）
// role: duelist / initiator / controller / sentinel
// colors: 建模用色板（hair 发色 / top 主色 / accent 点缀 / dark 下装或暗部 / skin 肤色）
// prop: 标志道具（几何体拼装的附加物）
// skills: c/q/e/x —— type 为技能原语类型（S10 技能引擎按此映射）；cost 为购买价；charges 最大载量；killReset 击杀重置；ultPoints 大招点数

import { OFFICIAL_SKILLS } from './skills-official.js?v=acba2fce';

export const AGENTS = [
  // ═════════ 决斗者（9） ═════════
  { id: 'jett', name: '捷风', en: 'Jett', role: 'duelist', colors: { hair: 0xeef2f7, top: 0x2c9aa0, accent: 0x7fd6d8, dark: 0x1e2a36, skin: 0xe9c7a9 }, prop: 'knife',
    skills: { c: { name: '瞬云', type: 'smoke', cost: 200, charges: 2 }, q: { name: '凌空', type: 'launch', cost: 150, charges: 1 }, e: { name: '逐风', type: 'dash', cost: 0, charges: 1, killReset: 2 }, x: { name: '飓刃', type: 'knife_ult', ultPoints: 8 } } },
  { id: 'phoenix', name: '不死鸟', en: 'Phoenix', role: 'duelist', colors: { hair: 0x1a1a1a, top: 0xf08a2c, accent: 0xffd35a, dark: 0x222222, skin: 0x8a5a3a }, prop: 'flame',
    skills: { c: { name: '火冒三丈', type: 'flame_wall', cost: 250, charges: 1 }, q: { name: '火热手感', type: 'molotov', cost: 200, charges: 2 }, e: { name: '闪光曲球', type: 'flash', cost: 250, charges: 2 }, x: { name: '再火一回', type: 'resurrect', ultPoints: 6 } } },
  { id: 'raze', name: '雷兹', en: 'Raze', role: 'duelist', colors: { hair: 0x2a2a2a, top: 0x2e6b3f, accent: 0xf2c14e, dark: 0x2b2b2b, skin: 0x7a4a30 }, prop: 'boom',
    skills: { c: { name: '花车巡游', type: 'bot', cost: 300, charges: 1 }, q: { name: '惊喜翻腾', type: 'blast_pack', cost: 200, charges: 2 }, e: { name: '彩雷飞溅', type: 'cluster_grenade', cost: 300, charges: 1 }, x: { name: '晚安焰火', type: 'rocket', ultPoints: 8 } } },
  { id: 'reyna', name: '芮娜', en: 'Reyna', role: 'duelist', colors: { hair: 0x2a1b33, top: 0x5b2a86, accent: 0xc06cff, dark: 0x1a1220, skin: 0xb07a6a }, prop: 'orb',
    skills: { c: { name: '睥睨', type: 'blind_eye', cost: 200, charges: 1 }, q: { name: '噬尽', type: 'soul_heal', cost: 200, charges: 2 }, e: { name: '逐散', type: 'soul_dash', cost: 0, charges: 1 }, x: { name: '女皇旨令', type: 'empress', ultPoints: 6 } } },
  { id: 'yoru', name: '夜露', en: 'Yoru', role: 'duelist', colors: { hair: 0x2b3f66, top: 0x23304a, accent: 0x5fd0ff, dark: 0x141b26, skin: 0xd9b08a }, prop: 'mask',
    skills: { c: { name: '出其不意', type: 'decoy', cost: 200, charges: 1 }, q: { name: '攻其不备', type: 'flash', cost: 250, charges: 2 }, e: { name: '不请自来', type: 'teleport', cost: 0, charges: 1, killReset: 2 }, x: { name: '神鬼不觉', type: 'dimension', ultPoints: 7 } } },
  { id: 'neon', name: '霓虹', en: 'Neon', role: 'duelist', colors: { hair: 0x2fd0ff, top: 0x2b6fd6, accent: 0xffd23f, dark: 0x1b2233, skin: 0xc98f6a }, prop: 'bolt',
    skills: { c: { name: '高速通道', type: 'energy_wall', cost: 250, charges: 1 }, q: { name: '闪电弹球', type: 'stun_bolt', cost: 200, charges: 1 }, e: { name: '充能疾驰', type: 'speed_dash', cost: 0, charges: 1 }, x: { name: '超限暴走', type: 'overdrive', ultPoints: 7 } } },
  { id: 'iso', name: '壹决', en: 'Iso', role: 'duelist', colors: { hair: 0x6b6b8a, top: 0xe8e4d8, accent: 0x7a5cff, dark: 0x2a2a3a, skin: 0xd9b08a }, prop: 'prism',
    skills: { c: { name: '绝对屏障', type: 'bullet_wall', cost: 250, charges: 1 }, q: { name: '稳态剥离', type: 'suppress_bolt', cost: 200, charges: 2 }, e: { name: '战斗心流', type: 'stim', cost: 0, charges: 1 }, x: { name: '决斗通牒', type: 'arena', ultPoints: 7 } } },
  { id: 'waylay', name: '幻棱', en: 'Waylay', role: 'duelist', colors: { hair: 0xd9dee6, top: 0xf2b632, accent: 0x9b6bff, dark: 0x262033, skin: 0xc98f6a }, prop: 'prism',
    skills: { c: { name: '光棱闪爆', type: 'slow_grenade', cost: 300, charges: 1 }, q: { name: '光速飞跃', type: 'dash', cost: 300, charges: 1 }, e: { name: '溯流回光', type: 'rewind', cost: 0, charges: 1, killReset: 2 }, x: { name: '时光修罗场', type: 'beam_field', ultPoints: 8 } } },
  { id: 'hush', name: '遐思', en: 'Hush', role: 'duelist', colors: { hair: 0x8d5fd6, top: 0x6b3fa0, accent: 0xff9bd2, dark: 0x2a1f3a, skin: 0xd9b08a }, prop: 'orb',
    skills: { c: { name: '身随念动', type: 'anchor_fly', cost: 200, charges: 1 }, q: { name: '灵光一念', type: 'flash', cost: 250, charges: 1 }, e: { name: '念落星移', type: 'pull_field', cost: 0, charges: 1, killReset: 2 }, x: { name: '万念皆空', type: 'levitate', ultPoints: 8 } } },

  // ═════════ 先锋（7） ═════════
  { id: 'sova', name: '猎枭', en: 'Sova', role: 'initiator', colors: { hair: 0xe8d27a, top: 0x3a5a8a, accent: 0x9fd4ff, dark: 0x1c2636, skin: 0xd9b08a }, prop: 'bow',
    skills: { c: { name: '枭型无人机', type: 'drone', cost: 400, charges: 1 }, q: { name: '雷击箭', type: 'shock_bolt', cost: 150, charges: 2 }, e: { name: '寻敌箭', type: 'recon_dart', cost: 0, charges: 1 }, x: { name: '狂猎之怒', type: 'hunter_ult', ultPoints: 8 } } },
  { id: 'breach', name: '铁臂', en: 'Breach', role: 'initiator', colors: { hair: 0xc06a2a, top: 0xb9512a, accent: 0xffb347, dark: 0x2a2622, skin: 0xc98f6a }, prop: 'arm',
    skills: { c: { name: '剧震余波', type: 'fault_line', cost: 200, charges: 1 }, q: { name: '闪点爆破', type: 'flash', cost: 250, charges: 2 }, e: { name: '山崩地陷', type: 'stun_quake', cost: 0, charges: 2 }, x: { name: '惊雷卷地', type: 'quake_ult', ultPoints: 9 } } },
  { id: 'skye', name: '斯凯', en: 'Skye', role: 'initiator', colors: { hair: 0x5f7a4a, top: 0x4d7a3f, accent: 0xa8d86a, dark: 0x26301f, skin: 0xc98f6a }, prop: 'hawk',
    skills: { c: { name: '愈生之息', type: 'heal', cost: 150, charges: 1 }, q: { name: '辟林之虎', type: 'wolf', cost: 250, charges: 1 }, e: { name: '引路之隼', type: 'flash_hawk', cost: 0, charges: 1 }, x: { name: '追猎之灵', type: 'seekers', ultPoints: 7 } } },
  { id: 'ko', name: 'K/O', en: 'KAY/O', role: 'initiator', colors: { hair: 0xd9d2c0, top: 0x2e3350, accent: 0xa05cff, dark: 0x1c1e2a, skin: 0xb9b4a6 }, prop: 'bot',
    skills: { c: { name: '碎片溢出', type: 'grenade', cost: 200, charges: 1 }, q: { name: '闪存过载', type: 'flash', cost: 250, charges: 2 }, e: { name: '零点嗅探', type: 'suppress_blade', cost: 0, charges: 1 }, x: { name: '无效命令', type: 'suppress_ult', ultPoints: 8 } } },
  { id: 'fade', name: '黑梦', en: 'Fade', role: 'initiator', colors: { hair: 0x2a1f33, top: 0x3a2a4a, accent: 0xb76fd6, dark: 0x1a1422, skin: 0xc9a08a }, prop: 'claw',
    skills: { c: { name: '黯兽', type: 'prowler', cost: 250, charges: 1 }, q: { name: '幽爪', type: 'snare', cost: 200, charges: 1 }, e: { name: '诡眼', type: 'recon_eye', cost: 0, charges: 1 }, x: { name: '夜临', type: 'nightfall', ultPoints: 7 } } },
  { id: 'gekko', name: '盖可', en: 'Gekko', role: 'initiator', colors: { hair: 0x6fbf4a, top: 0xd6e84a, accent: 0xf2a13a, dark: 0x24303a, skin: 0xb97a5a }, prop: 'pets',
    skills: { c: { name: '嗨爆全场', type: 'molly', cost: 250, charges: 1 }, q: { name: '顽皮搭档', type: 'stun_pet', cost: 250, charges: 1 }, e: { name: '炫晕光波', type: 'flash', cost: 0, charges: 1 }, x: { name: '无敌超鲨', type: 'shark_ult', ultPoints: 7 } } },
  { id: 'tejo', name: '钛狐', en: 'Tejo', role: 'initiator', colors: { hair: 0xcfd3d8, top: 0x3b3f4a, accent: 0xf2a13a, dark: 0x1f232b, skin: 0xb97a5a }, prop: 'drone',
    skills: { c: { name: '潜袭爬虫', type: 'drone', cost: 400, charges: 1 }, q: { name: '特快专递', type: 'stun_grenade', cost: 200, charges: 1 }, e: { name: '精准投放', type: 'missile', cost: 150, charges: 2 }, x: { name: '末日审判', type: 'carpet_bomb', ultPoints: 9 } } },

  // ═════════ 控场者（7） ═════════
  { id: 'brimstone', name: '炼狱', en: 'Brimstone', role: 'controller', colors: { hair: 0xc96a2a, top: 0x7a3b2a, accent: 0xffb347, dark: 0x2a221c, skin: 0xc98f6a }, prop: 'hat',
    skills: { c: { name: '振奋信标', type: 'stim_beacon', cost: 200, charges: 1 }, q: { name: '燃烧榴弹', type: 'molotov', cost: 250, charges: 1 }, e: { name: '空投烟幕', type: 'smoke', cost: 0, charges: 3 }, x: { name: '天基光束', type: 'orbital_ult', ultPoints: 8 } } },
  { id: 'omen', name: '幽影', en: 'Omen', role: 'controller', colors: { hair: 0x2a3f8a, top: 0x1b2233, accent: 0x4fc3ff, dark: 0x0f1420, skin: 0x3a4a6a }, prop: 'hood',
    skills: { c: { name: '践影', type: 'teleport', cost: 150, charges: 2 }, q: { name: '暗魇', type: 'blind_orb', cost: 250, charges: 1 }, e: { name: '黑瘴', type: 'smoke', cost: 0, charges: 2 }, x: { name: '离魂', type: 'shade_ult', ultPoints: 7 } } },
  { id: 'viper', name: '蝰蛇', en: 'Viper', role: 'controller', colors: { hair: 0x1a1a1a, top: 0x2a5a4a, accent: 0xa8e03a, dark: 0x14201c, skin: 0xc98f6a }, prop: 'mask',
    skills: { c: { name: '蛇吻', type: 'molotov', cost: 200, charges: 1 }, q: { name: '瘴云', type: 'smoke_orb', cost: 200, charges: 1 }, e: { name: '毒幕', type: 'toxic_wall', cost: 0, charges: 1 }, x: { name: '蝰腹', type: 'viper_pit', ultPoints: 8 } } },
  { id: 'astra', name: '星礈', en: 'Astra', role: 'controller', colors: { hair: 0x2a2a2a, top: 0x6b3fa0, accent: 0xf2c14e, dark: 0x1c1626, skin: 0x7a4a30 }, prop: 'stars',
    skills: { c: { name: '重力之阱', type: 'grav_well', cost: 0, charges: 1 }, q: { name: '新星脉冲', type: 'stun_star', cost: 0, charges: 1 }, e: { name: '星云/消散', type: 'star_smoke', cost: 0, charges: 2 }, x: { name: '星界形态/宇宙分裂', type: 'astral_ult', ultPoints: 8 } } },
  { id: 'harbor', name: '海神', en: 'Harbor', role: 'controller', colors: { hair: 0x1a1a1a, top: 0x2a7a6a, accent: 0x5fd0ff, dark: 0x16231f, skin: 0x9a6a4a }, prop: 'water',
    skills: { c: { name: '乱涌', type: 'slow_orb', cost: 200, charges: 1 }, q: { name: '狂潮', type: 'water_wall', cost: 250, charges: 1 }, e: { name: '海盾', type: 'water_shield', cost: 0, charges: 1 }, x: { name: '怒涛', type: 'wave_ult', ultPoints: 8 } } },
  { id: 'clove', name: '暮蝶', en: 'Clove', role: 'controller', colors: { hair: 0x1a1a1a, top: 0xd06a9a, accent: 0xa8e0ff, dark: 0x2a1f2a, skin: 0xe0b89a }, prop: 'butterfly',
    skills: { c: { name: '虹吸', type: 'siphon', cost: 200, charges: 2 }, q: { name: '整蛊', type: 'decay_orb', cost: 250, charges: 1 }, e: { name: '霞染', type: 'smoke', cost: 0, charges: 2 }, x: { name: '化蝶', type: 'resurrect', ultPoints: 8 } } },
  { id: 'miks', name: '迷核', en: 'Miks', role: 'controller', colors: { hair: 0x2a2018, top: 0xd67a2a, accent: 0x4fd0c0, dark: 0x2a2540, skin: 0xd9b08a }, prop: 'puff',
    skills: { c: { name: '电音脉冲', type: 'pulse_both', cost: 250, charges: 2 }, q: { name: '共振谐律', type: 'stim', cost: 200, charges: 1 }, e: { name: '声波帷幕', type: 'smoke', cost: 100, charges: 2 }, x: { name: '音脉强袭', type: 'sonic_ult', ultPoints: 8 } } },

  // ═════════ 哨卫（7） ═════════
  { id: 'sage', name: '贤者', en: 'Sage', role: 'sentinel', colors: { hair: 0x1a1a1a, top: 0xe8e4d8, accent: 0x4fc3c7, dark: 0x2a2a2a, skin: 0xe0b89a }, prop: 'orb',
    skills: { c: { name: '玉城', type: 'ice_wall', cost: 300, charges: 1 }, q: { name: '薄冰', type: 'slow_orb', cost: 200, charges: 1 }, e: { name: '逢春', type: 'heal', cost: 0, charges: 1 }, x: { name: '再起', type: 'resurrect', ultPoints: 8 } } },
  { id: 'cypher', name: '零', en: 'Cypher', role: 'sentinel', colors: { hair: 0xe8e4d8, top: 0xe8e4d8, accent: 0x2a6fd6, dark: 0x2a2622, skin: 0xb97a5a }, prop: 'hat',
    skills: { c: { name: '震慑绊线', type: 'tripwire', cost: 200, charges: 2 }, q: { name: '赛博囚笼', type: 'smoke', cost: 100, charges: 2 }, e: { name: '战术监控', type: 'camera', cost: 0, charges: 1 }, x: { name: '神经取析', type: 'neural_ult', ultPoints: 6 } } },
  { id: 'killjoy', name: '奇乐', en: 'Killjoy', role: 'sentinel', colors: { hair: 0x2a2a2a, top: 0xe8d44a, accent: 0x6fe0c0, dark: 0x2a2a2a, skin: 0xd9b08a }, prop: 'turret',
    skills: { c: { name: '纳米蜂群', type: 'molly', cost: 200, charges: 1 }, q: { name: '自动哨兵', type: 'bot_trap', cost: 200, charges: 1 }, e: { name: '哨戒炮台', type: 'turret', cost: 0, charges: 1 }, x: { name: '全面封锁', type: 'lockdown_ult', ultPoints: 8 } } },
  { id: 'chamber', name: '尚勃勒', en: 'Chamber', role: 'sentinel', colors: { hair: 0x2a2a2a, top: 0x2a3f6b, accent: 0xd67ad6, dark: 0x1c1c22, skin: 0xd9b08a }, prop: 'sniper',
    skills: { c: { name: '贵宾限行', type: 'trap_slow', cost: 200, charges: 1 }, q: { name: '金牌猎头', type: 'heavy_pistol', cost: 150, charges: 1 }, e: { name: '闪转自如', type: 'anchor_tp', cost: 0, charges: 1 }, x: { name: '孤高火力', type: 'sniper_ult', ultPoints: 8 } } },
  { id: 'deadlock', name: '钢锁', en: 'Deadlock', role: 'sentinel', colors: { hair: 0xe8e4d8, top: 0x2a2a33, accent: 0xd6d6e0, dark: 0x1a1a22, skin: 0xc98f6a }, prop: 'net',
    skills: { c: { name: '阻域屏障', type: 'barrier_net', cost: 300, charges: 1 }, q: { name: '声感陷阱', type: 'sound_trap', cost: 200, charges: 1 }, e: { name: '重力捕网', type: 'grav_net', cost: 0, charges: 1 }, x: { name: '断魂索道', type: 'cocoon_ult', ultPoints: 8 } } },
  { id: 'vyse', name: '维斯', en: 'Vyse', role: 'sentinel', colors: { hair: 0xc9c9d9, top: 0x5a3f8a, accent: 0xc06cff, dark: 0x1a1626, skin: 0xb9b4c9 }, prop: 'rose',
    skills: { c: { name: '剃刀藤蔓', type: 'thorn_trap', cost: 200, charges: 1 }, q: { name: '裁断', type: 'metal_wall', cost: 200, charges: 1 }, e: { name: '弧光玫瑰', type: 'flash_trap', cost: 0, charges: 1 }, x: { name: '铁棘禁园', type: 'garden_ult', ultPoints: 7 } } },
  { id: 'veto', name: '禁灭', en: 'Veto', role: 'sentinel', colors: { hair: 0x1a1a1a, top: 0x2a3f4a, accent: 0x4fd0ff, dark: 0x2a1f22, skin: 0x5a3f2a }, prop: 'arm',
    skills: { c: { name: '涡流折跃', type: 'anchor_tp', cost: 200, charges: 2 }, q: { name: '裂变残片', type: 'snare', cost: 200, charges: 1 }, e: { name: '噬源体', type: 'devourer', cost: 0, charges: 1 }, x: { name: '完全进化', type: 'evolve_ult', ultPoints: 7 } } },
];

export const ROLES = {
  duelist: { name: '决斗', color: 0xff6b6b },
  initiator: { name: '先锋', color: 0x6bb8ff },
  controller: { name: '控场', color: 0xb98cff },
  sentinel: { name: '哨卫', color: 0x6be0a0 },
};

export function getAgent(id) { return AGENTS.find(a => a.id === id) || null; }
export function agentsByRole(role) { return AGENTS.filter(a => a.role === role); }

// ── 按官方特工页校准技能槽位（Q/E/C/X）、价格、载量与说明 ──
// 旧数据中少数特工（如不死鸟）的 Q/E 槽位互换；这里以技能中文名与官方 Q/E/C/X 对齐后重排。
for (const a of AGENTS) {
  const off = OFFICIAL_SKILLS[a.id]; if (!off || !a.skills) continue;
  const old = a.skills; const next = {}; const used = new Set();
  for (const slot of ['c', 'q', 'e', 'x']) {
    const o = off.slots && off.slots[slot]; if (!o) { next[slot] = old[slot]; continue; }
    let key = Object.keys(old).find(k => !used.has(k) && (old[k].name === o.cn || o.cn.startsWith(old[k].name) || old[k].name.startsWith(o.cn)));
    if (!key) key = slot;
    used.add(key);
    const def = { ...old[key], name: old[key]?.name || o.cn, desc: o.desc, official: o, stats: o.stats || {} };
    if (slot !== 'x') {
      if (typeof o.creds === 'number') def.cost = o.creds; else if (slot === 'e') def.cost = 0;
      if (typeof o.uses === 'number') def.charges = def.type === 'heavy_pistol' ? 1 : o.uses;
    }
    next[slot] = def;
  }
  a.skills = next;
}
