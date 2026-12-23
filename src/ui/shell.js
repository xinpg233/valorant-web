// S3 客户端外壳：启动页 → 主菜单 → 模式选择 → 组队大厅 → 地图加载；生涯 / 收藏 / 商店 / 通行证 / 设置 / 退出
import { MAPS, mapSplashPath, mapLogoPath } from '../data/maps.js?v=3dc3b66c';
import { AGENTS, ROLES } from '../data/agents.js?v=8873bf1a';
import { WEAPONS, ARMORS } from '../data/weapons.js?v=26236046';
import { MODES } from '../data/rules.js?v=277ed842';
import { loadSave, saveGame, resetSave } from '../core/save.js?v=49087fc8';
import { KEY_ACTIONS, keyLabel, codeFromEvent, rebindKey, resetKeybinds } from '../core/keybinds.js?v=121ffdd6';
import { agentIconPath, agentFullPath, skillIconPath } from './agent-portraits.js?v=af888040';
import { lobbyHomeHTML, roomCodeModalHTML } from './lobby-home.js?v=eb93ac3b';
import { dailiesPanelHTML, missionsPanelHTML, patchPanelHTML, mailPanelHTML, bindPanelClose } from './lobby-panels.js?v=a4a7f761';
import { isTouchDevice } from '../core/device.js?v=27497164';
import { createAudio } from '../audio/audio.js?v=3ed532c8';
import { appNav } from '../core/app-nav.js?v=5e27eeee';
import { renderSettingsHTML, bindSettingsUI } from './settings-ui.js?v=2cba2e81';
import { rankProgress, PLACEMENT_MATCHES } from '../core/competitive-rank.js?v=cd848694';
import { careerScreenHTML, careerMatchModalHTML } from './career-screen.js?v=d725b096';
import { collectionScreenHTML } from './collection-screen.js?v=c3220665';
import { storeScreenHTML, storePurchaseModalHTML } from './store-screen.js?v=abca2e61';
import { getBundle } from '../data/store.js?v=d20b2e3b';
import { drawWeaponIcon } from './weapon-icons.js?v=ea13e011';
import { battlepassScreenHTML, battlepassModalHTML, rewardStageHTML, rewardActionState, chapterByIdx, defaultChapterIdx, passLevel, isPremium, PASS_CHAPTERS, PASS_SEASON } from './battlepass-screen.js?v=8c006ee9';

const $ = (sel, root = document) => root.querySelector(sel);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const EXTRA_MODES = [
  { id: 'competitive', name: '竞技模式', en: 'COMPETITIVE', icon: 'standard', desc: '与普通模式相同规则，计入段位与竞技评级；先到 13 分，12-12 进入加时，每回合换边，净胜 2 分获胜。' },
  { id: 'unrated', name: '普通模式', en: 'UNRATED', icon: 'standard', desc: '标准 5v5 爆破：先到 13 分，12 回合换边，12-12 进行单回合决胜局（Sudden Death）。' },
  { id: 'swift', name: '极速模式', en: 'SWIFTPLAY', icon: 'swift', desc: '9 局 5 胜，4 回合换边，4-4 进行单回合决胜局；极速经济与每半场 2 点终极点数。' },
  { id: 'tdm', name: '死斗模式', en: 'DEATHMATCH', icon: 'tdm', desc: '9 分钟 40 杀，自由交火，无回合限制。' },
  { id: 'custom', name: '自定义', en: 'CUSTOM', icon: 'botmatch', desc: '自选地图与模式，可设置回合数、时间与 AI 难度（在后续阶段开放完整配置）。' },
];

// S16.24 端瓦「对战 / PLAY」页：每个模式的特性标签
const MODE_FEATS = {
  competitive: ['5v5 爆破', '计入段位', '先到 13 分', '12 回合换边'],
  unrated: ['5v5 爆破', '不计段位', '先到 13 分', '12 回合换边'],
  swift: ['先到 5 分', '4 回合换边', '极速经济', '半场 2 点大招'],
  tdm: ['9 分钟', '40 次击杀', '自由交火', '无回合限制'],
  custom: ['自选地图', '自选模式', '可配回合', 'AI 难度可调'],
};
const MODE_NOTES = {
  competitive: '每场胜负都会影响你的竞技段位与 RR：完成 5 场定级赛后显示段位，率先拿下 13 分获胜；12-12 进入每两局一轮的加时赛。',
  unrated: '进攻方安装爆能器，防守方阻止安装或拆除爆能器。12 回合后攻防互换，先到 13 分获胜；12-12 进行单回合决胜。',
  swift: '快节奏 5v5 爆破：先到 5 分获胜，4 回合后换边，经济更充裕并每半场赠送 2 点终极技能点数。',
  tdm: '9 分钟个人乱斗，禁用技能，率先完成 40 次击杀的玩家获胜，适合热身练枪与熟悉武器手感。',
  custom: '自选地图与规则进行自定义对局，可调整回合数、时间与 AI 难度；当前网页版随对局逐步开放更多配置。',
};

const SKINS = [
  { name: '紫金狂潮', gun: '狂徒 / 标配 / 冥驹', tier: '传奇', price: 9900, c1: '#2b1b5a', c2: '#c9a24a', desc: '国服人气常青款，紫金配色 + 切枪金色光效' },
  { name: '天界神兵', gun: '狂徒 / 鬼魅 / 近战', tier: '传奇', price: 9900, c1: '#e8e2d0', c2: '#d4af37', desc: '圣洁白金，换弹展开羽翼' },
  { name: '掠影', gun: '狂徒 / 幻影 / 冥驹', tier: '传奇', price: 9900, c1: '#1d1d24', c2: '#c0392b', desc: '暗黑哥特，红黑金属' },
  { name: '混沌序曲', gun: '狂徒 / 幻影 / 判官', tier: '传奇', price: 9900, c1: '#2a1140', c2: '#ff4fd0', desc: '霓虹赛博，击杀变色' },
  { name: '源能危机', gun: '狂徒 / 鬼魅', tier: '典藏', price: 5900, c1: '#173f3a', c2: '#6fe8d0', desc: '青绿能量纹路' },
  { name: '冠军之刃', gun: '近战刀', tier: '限定', price: 5900, c1: '#1a2030', c2: '#ff4655', desc: '赛事限定折刀' },
  { name: '偃月苍龙', gun: '狂徒 / 冥驹', tier: '传奇', price: 9900, c1: '#1f3a2a', c2: '#e8c27a', desc: '中式龙纹，朱红描金' },
  { name: '雪境', gun: '幻影 / 獠犬', tier: '典藏', price: 5900, c1: '#bfd8e8', c2: '#3a6a8a', desc: '冰蓝雪意，低温白雾' },
];

// S16.23 端瓦选人界面：技能页签 / 技能详情 / 定位简介（与收藏页同一套官方技能素材）
const PICK_SLOTS = [['c', 'C'], ['q', 'Q'], ['e', 'E'], ['x', 'X']];
const PICK_ROLE_DESC = {
  duelist: '决斗者是自给自足的杀手，擅长主动寻找战斗、用技能创造对枪优势并为队伍打开突破口。',
  initiator: '先锋负责突破敌方防线，为队友探查信息并创造进攻空间。',
  controller: '控场者通过烟雾与区域封锁塑造战场，切断敌方视线并掌控节奏。',
  sentinel: '哨卫是防守专家，能够封锁区域、保护侧翼并稳定战线。',
};
function pickSkillTabsHTML(a, slot = 'c') {
  return PICK_SLOTS.map(([s, k]) => `<button class="pk-skillbtn${s === slot ? ' on' : ''}" data-skill="${s}" title="${esc(a.skills?.[s]?.name || k)}"><img src="${skillIconPath(a.id, s)}" alt="" draggable="false" onerror="this.style.display='none'"><b>${k}</b></button>`).join('');
}
function pickSkillDetailHTML(a, slot = 'c') {
  const sk = a.skills?.[slot] || { name: '—', desc: '', cost: 0, charges: 1 };
  const sub = slot === 'x' ? `终极技能 · ${sk.ultPoints || 0} 点` : `${sk.charges || 1} 次充能 · ${sk.cost ? sk.cost + ' 星币' : '免费'}`;
  return `<div class="pk-skillhead"><img src="${skillIconPath(a.id, slot)}" alt="" draggable="false" onerror="this.style.display='none'"><div><b>${esc(sk.name)}</b><small>${sub}</small></div></div><p>${esc(sk.desc || '技能说明来自官方特工资料。')}</p>`;
}

export function createShell(save) {
  const root = document.createElement('div');
  root.id = 'ui-root';
  $('#app').appendChild(root);
  // S14 官方音频：发现对局播报 + 界面提示音（音量沿用设置页主音量/音效音量）
  const vol = save.settings || {};
  const audio = createAudio({ enabled: true, volume: { master: (vol.masterVolume ?? 80) / 100, sfx: (vol.sfxVolume ?? 80) / 100, voice: (vol.sfxVolume ?? 80) / 100 } });
  root.addEventListener('pointerdown', () => audio.unlock(), true);
  // S16.23 预加载全部特工官方头像，选人底部横向轮播的离屏卡片也能立即显示
  if (typeof Image !== 'undefined') AGENTS.forEach(a => { const im = new Image(); im.decoding = 'async'; im.src = agentIconPath(a.id); });

  // S14：支持从对局结算「返回大厅」直接回到大厅（保留模式 / 地图 / 特工 / 难度）
  const bootQ = new URLSearchParams(location.search);
  const resumeLobby = bootQ.get('resume') === 'lobby';
  const pickParam = (key, list, fallback) => (list.some(x => x.id === bootQ.get(key)) ? bootQ.get(key) : fallback);
  const state = {
    mode: EXTRA_MODES.some(m => m.id === bootQ.get('modeKey')) ? bootQ.get('modeKey') : 'unrated',
    mapId: pickParam('map', MAPS, MAPS[0].id),
    agentId: pickParam('agent', AGENTS, 'jett'),
    difficulty: bootQ.get('difficulty') || 'normal',
    matchTimer: null,
    foundTimer: null,
    bootTimer: null,
    lobbyT: 0,
    collectionTab: 'agents',
    collectionFilter: 'all',
    collectionAgent: save.profile?.favoriteAgent || 'jett',
    collectionSkill: 'c',
    collectionWeaponCat: 'all',
    collectionWeapon: null,
    careerTab: 'history',
    careerMode: 'all',
    pickT: 20,
    privateRoom: false,
    roomCode: '',
  };
  let current = null;
  let matchTick = null;
  let pickTick = null;
  let bootRaf = 0;
  let menuQueue = null;   // 大厅主页「匹配游戏」计时器
  let menuFit = null;     // 大厅主页 1600×900 舞台缩放监听

  const screens = {};

  // ─────────── 启动页 ───────────
  screens.boot = () => `
    <div class="boot-logo">瓦罗紫特</div>
    <div class="boot-sub">VALORANT · 同人网页复刻</div>
    <div class="boot-bar"><i id="boot-fill"></i></div>
    <div class="boot-tip" id="boot-tip">正在初始化客户端…</div>`;

  // ─────────── 大厅主页（S16.6：按国服参考图 docs/refs/s16/lobby-reference.png 还原） ───────────
  screens.menu = () => {
    const p = save.profile;
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const data = {
      profile: p,
      modeName: mode.name,
      privateRoom: state.privateRoom,
      daily: save.career.matches % 5,          // 每日奖励 0/4（完成对局累计）
      quests: Math.min(3, save.career.wins),   // 任务 0/3（胜场累计）
    };
    // S16.8 手机流式大厅在实机横屏上排版错乱（用户反馈），回退为统一使用 1600×900 舞台版（触摸设备等比完整显示，不再裁切）
    return lobbyHomeHTML(data);
  };

  // ─────────── 模式选择（S16.24 端瓦「对战 / PLAY」页） ───────────
  screens.modes = () => {
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const map = MAPS.find(m => m.id === state.mapId) || MAPS[0];
    const feats = MODE_FEATS[mode.id] || [];
    return `<div class="pm-screen" id="play-modes">
      <div class="pm-bg"></div><div class="pm-glow"></div><div class="pm-vig"></div>
      <header class="screen-head pm-head">
        <button class="pm-back" data-nav="menu">‹ 返回</button>
        <div class="pm-title"><div class="kicker">PLAY</div><h1>对战</h1></div>
        <div class="pm-headright"><span class="pm-server">国服 · 单一大区</span><span class="pm-ping">32 ms</span></div>
      </header>
      <nav class="pm-tabs" id="play-mode-tabs" aria-label="对战模式">
        ${EXTRA_MODES.map(m => `<button class="mode-card${m.id === mode.id ? ' on' : ''}" data-mode="${m.id}" id="mode-${m.id}" data-en="${esc(m.en)}" data-name="${esc(m.name)}" data-desc="${esc(m.desc)}">
          <img class="mode-ic" src="assets/icons/modes/${m.icon}.png" alt="" draggable="false" onerror="this.style.display='none'">
          <span class="pm-tabtxt"><b>${esc(m.name)}</b><em>${esc(m.en)}</em></span>
        </button>`).join('')}
      </nav>
      <main class="pm-body">
        <section class="pm-hero">
          <div class="pm-herohead">
            <img class="pm-bigicon" id="pmv-icon" src="assets/icons/modes/${mode.icon}.png" alt="" draggable="false" onerror="this.style.display='none'">
            <div><div class="pm-kicker" id="pmv-en">${esc(mode.en)}</div><h2 id="pmv-name">${esc(mode.name)}</h2></div>
          </div>
          <p class="pm-desc" id="pmv-desc">${esc(mode.desc)}</p>
          <div class="pm-feats" id="pmv-feats">${feats.map(x => `<span>${esc(x)}</span>`).join('')}</div>
          <p class="pm-note" id="pmv-note">${esc(MODE_NOTES[mode.id] || '')}</p>
          <div class="pm-cta"><span>点击上方模式页签进入组队大厅</span><b>选择模式 → 组队 → 开始匹配</b></div>
          <div class="pm-watermark" id="pmv-watermark" aria-hidden="true">${esc(mode.en)}</div>
        </section>
        <aside class="pm-side">
          <div class="pm-sidehead"><span>组队大厅预览</span><em>5 人队伍</em></div>
          <div class="pm-banners" aria-hidden="true">
            <div class="pm-banner filled" style="background-image:url('assets/ui/lobby/agentcard.jpg')"><span>房主</span></div>
            ${[2, 3, 4, 5].map(i => `<div class="pm-banner"><i>+</i><span>${i}/5</span></div>`).join('')}
          </div>
          <div class="pm-mapprev"><img src="${mapSplashPath(map.id)}" alt="" draggable="false"><div><small>当前地图</small><b>${esc(map.name)}</b></div></div>
        </aside>
      </main>
      <footer class="pm-foot"><span>选择模式后进入组队大厅，可更换地图并开始匹配</span></footer>
    </div>`;
  };

  // ─────────── 组队大厅（S16.24 端瓦 PLAY 大厅） ───────────
  screens.lobby = () => {
    const map = MAPS.find(m => m.id === state.mapId) || MAPS[0];
    const me = save.profile;
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const selAgent = AGENTS.find(a => a.id === state.agentId) || AGENTS[0];
    const sites = Array.from({ length: map.nSites }, (_, i) => String.fromCharCode(65 + i)).join(' / ');
    return `<div class="lb-screen" id="play-lobby">
      <div class="lb-bg"></div><div class="lb-rays"></div><div class="lb-vig"></div>
      <header class="screen-head lb-head">
        <div class="lb-brand"><div class="kicker">PLAY · LOBBY</div><h1>${esc(mode.name)}</h1><span class="lb-en">${esc(mode.en)}</span></div>
        <div class="lb-modetabs" id="lobby-modetabs" aria-label="切换模式">
          ${EXTRA_MODES.map(m => `<button class="lb-mtab${m.id === mode.id ? ' on' : ''}" data-lobby-mode="${m.id}"><img src="assets/icons/modes/${m.icon}.png" alt="" draggable="false" onerror="this.style.display='none'">${esc(m.name)}</button>`).join('')}
        </div>
        <div class="lb-server"><span class="lb-dot"></span>国服 · 32 ms</div>
      </header>
      <div class="lb-stage">
        <div class="lb-partybar"><span class="lb-partytag">公开队伍</span><span class="lb-partylive">● 组队中</span><span class="lb-partyhint">5v5 · ${esc(mode.name)} · ${esc(selAgent.name)}已就绪</span></div>
        <div class="lb-slots" id="lobby-slots">
          <div class="lb-slot filled" style="--bc:${hex(ROLES[selAgent.role].color)}">
            <div class="lb-banner" style="background-image:url('assets/ui/lobby/agentcard.jpg')">
              <div class="lb-bannertop"><img src="${agentIconPath(selAgent.id)}" alt="" draggable="false" onerror="this.style.display='none'"><span>房主</span></div>
              <div class="lb-bannermeta"><b>${esc(me.name)}</b><small>Lv.${me.level} · ${esc(me.title)}</small></div>
            </div>
            <div class="lb-slotpill">已准备</div>
          </div>
          ${[2, 3, 4, 5].map(i => `<div class="lb-slot empty" aria-label="空队伍位置">
            <div class="lb-banner lb-emptybanner"><i>+</i><span>等待队员</span><small>${i}/5</small></div>
            <div class="lb-slotpill">空位</div>
          </div>`).join('')}
        </div>
        <div class="lobby-map lb-mapcard">
          <div class="mapart" id="lobby-mapart" style="background-image:url('${mapSplashPath(map.id)}')"></div>
          <div class="map-scrim"></div>
          <div class="map-copy">
            <img class="map-logo" id="lobby-map-logo" src="${mapLogoPath(map.id)}" alt="" draggable="false" onerror="this.style.display='none'">
            <div class="lb-mapmeta">
              <div class="lb-mapmain"><small>本次地图</small><h2 id="lobby-map-name">${esc(map.name)}</h2><div class="en">${esc(map.en.toUpperCase())} · ${map.nSites} 个包点（${sites}）</div></div>
              <p>${esc(map.blurb)}</p>
              <div class="mech">${map.special.length ? map.special.map(s => `<span class="tag">${SPECIAL_NAME[s] || s}</span>`).join('') : '<span class="tag">标准爆破</span>'}</div>
            </div>
          </div>
        </div>
      </div>
      <footer class="lb-foot lobby-bar">
        <div class="lb-timerbox"><span>组队计时</span><div class="timer" id="lobby-timer">00:00.0</div></div>
        <div class="lb-actions">
          <button class="lb-btn lb-btn-map" id="lobby-map-btn">更换地图</button>
          <button class="lb-startbtn" id="match-btn">开始匹配</button>
          <button class="lb-btn lb-btn-leave" id="lobby-back" data-nav="modes">离开队伍</button>
        </div>
        <div class="lb-hintwrap"><div class="hint">队伍 1/5 · 点击「更换地图」切换地图 · 开始匹配后进入特工选择</div></div>
      </footer>
    </div>`;
  };

  // ─────────── 选人（S16.23 端瓦布局） ───────────
  screens.pick = () => {
    const map = MAPS.find(m => m.id === state.mapId) || MAPS[0];
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const sel = AGENTS.find(a => a.id === state.agentId) || AGENTS[0];
    const role = ROLES[sel.role];
    const matePool = ['sage', 'sova', 'phoenix', 'neon', 'cypher', 'raze', 'breach', 'omen', 'killjoy', 'fade'];
    const mates = matePool.filter(id => id !== sel.id).slice(0, 4);
    const slots = [{ id: sel.id, me: true }, ...mates.map(id => ({ id, me: false }))].map((t, i) => {
      const a = AGENTS.find(x => x.id === t.id) || AGENTS[0];
      const r = ROLES[a.role];
      if (t.me) return `<div class="pk-slot me" id="pick-self" style="--rc:${hex(r.color)}">
        <img id="pick-self-icon" src="${agentIconPath(a.id)}" alt="" draggable="false" onerror="this.style.display='none'">
        <span class="pk-slotname"><b>${esc(save.profile.name)}</b><small id="pick-self-role">${esc(r.name)} · ${esc(a.name)}</small></span>
        <i class="pk-slotstate">正在选择</i>
      </div>`;
      return `<div class="pk-slot" id="pick-mate-${i}" data-slot="${i}" data-mate="${a.id}" style="--rc:${hex(r.color)}">
        <img src="${agentIconPath(a.id)}" alt="" draggable="false" onerror="this.style.display='none'">
        <span class="pk-slotname"><b>${esc(a.name)}</b><small>${esc(r.name)} · AI 队友</small></span>
        <i class="pk-slotstate">已准备</i>
      </div>`;
    }).join('');
    const roleTabs = [['all', '全部', 0xd9dee6], ['duelist', '决斗', 0xff6b6b], ['initiator', '先锋', 0x6bb8ff], ['controller', '控场', 0xb98cff], ['sentinel', '哨卫', 0x6be0a0]];
    return `<div class="pk-screen" id="pick-screen" style="--rc:${hex(role.color)};--ac:${hex(sel.colors.accent)}">
      <div class="pk-bg" id="pick-bg" style="background-image:url('${mapSplashPath(map.id)}')"></div>
      <div class="pk-vig"></div>
      <header class="pk-head">
        <div><div class="kicker">AGENT SELECT · ${esc(mode.name)} · ${esc(map.name)}</div><h1>选择你的特工</h1></div>
        <div class="pk-headright"><span class="pk-modechip">${esc(mode.name)}</span><button class="pk-backbtn" data-nav="lobby">返回大厅</button></div>
      </header>
      <aside class="pk-left">
        <div class="pk-mapcard">
          <div class="pk-mapart" style="background-image:url('${mapSplashPath(map.id)}')"></div>
          <div class="pk-mapmeta"><small>${esc(mode.name)}</small><b>${esc(map.name)}</b><em>${esc(String(map.en || '').toUpperCase())}</em></div>
          <div class="pk-clock" id="pick-clock" style="--p:1turn"><b id="pick-timer">${state.pickT}</b><small>秒</small></div>
        </div>
        <div class="pk-team" id="pick-team">${slots}</div>
      </aside>
      <div class="pk-center">
        <div class="pick-glow" id="pick-glow" style="--rc:${hex(role.color)}"></div>
        <div class="pk-floor"></div>
        <img id="pick-full" src="${agentFullPath(sel.id)}" alt="${esc(sel.name)}" draggable="false" onerror="this.style.display='none'">
      </div>
      <aside class="pk-info" id="pick-info">
        <div class="kicker pk-role" id="pick-role" style="color:${hex(role.color)}">${esc(role.name)} · ${esc(sel.role.toUpperCase())}</div>
        <h2 id="pick-name">${esc(sel.name)}</h2>
        <div class="pick-en" id="pick-en">${esc(sel.en).toUpperCase()}</div>
        <div class="pick-skills" id="pick-skills">C ${esc(sel.skills.c.name)} · Q ${esc(sel.skills.q.name)} · E ${esc(sel.skills.e.name)} · X ${esc(sel.skills.x.name)}</div>
        <div class="pk-skilltabs" id="pick-skill-tabs">${pickSkillTabsHTML(sel, 'c')}</div>
        <div class="pk-skilldetail" id="pick-skill-detail">${pickSkillDetailHTML(sel, 'c')}</div>
        <p class="pk-roledesc" id="pick-role-desc">${esc(PICK_ROLE_DESC[sel.role] || '')}</p>
      </aside>
      <div class="pk-lockwrap"><button class="pk-lockbtn" id="pick-lock">锁定 ${esc(sel.name)}</button></div>
      <footer class="pk-dock">
        <div class="pk-docktop">
          <nav class="pick-tabs" id="pick-tabs">${roleTabs.map(([k, n, c], i) => `<button data-role="${k}" class="${i === 0 ? 'on' : ''}" style="--rc:${hex(c)}"><i></i>${n}</button>`).join('')}</nav>
          <label class="pk-search"><input id="pick-search" type="search" placeholder="搜索特工 / 英文名" autocomplete="off" spellcheck="false"></label>
        </div>
        <div class="pick-carousel" id="pick-carousel" aria-label="特工列表">${AGENTS.map(a => `<button class="pick-card${a.id === sel.id ? ' on' : ''}" data-agent="${a.id}" data-role="${a.role}" style="--rc:${hex(ROLES[a.role].color)}" title="${esc(a.name)} · ${esc(a.en)}">
          <img src="${agentIconPath(a.id)}" alt="${esc(a.name)}" draggable="false" onerror="this.style.display='none'">
          <span>${esc(a.name)}</span>
        </button>`).join('')}</div>
      </footer>
    </div>`;
  };

  // ─────────── 地图加载（S16.25 端瓦 faceoff 加载界面） ───────────
  screens.loading = () => {
    const map = MAPS.find(m => m.id === state.mapId) || MAPS[0];
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const me = AGENTS.find(a => a.id === state.agentId) || AGENTS[0];
    const mateIds = ['jett', 'sage', 'sova', 'phoenix', 'neon', 'sova', 'reyna'].filter((id, i, arr) => id !== me.id && arr.indexOf(id) === i).slice(0, 4);
    const agentName = (id) => (AGENTS.find(a => a.id === id) || {}).name || id;
    const allies = [{ id: me.id, name: `我·${save.profile.name}`, sub: me.name }, ...mateIds.map(id => ({ id, name: `AI·${agentName(id)}`, sub: agentName(id) }))];
    const enemies = ['neon', 'cypher', 'breach', 'viper', 'raze'].map(id => ({ id, name: `AI·${agentName(id)}`, sub: agentName(id) }));
    const tips = ['爆能器已部署后，守住 45 秒即可获胜。', '12 回合后攻防互换，别把经济花光。', '静步（Shift）可消除脚步声并降低移动散布。', '半拆 3.5 秒后松手，进度会保留 4 秒内可续拆。'];
    const allyCards = ['valorant', 'snake', 'phoenix_jett', 'paris', 'duo'];
    const enemyCards = ['vandal_phantom', 'trail', 'hundred', 'forward', 'era'];
    const rowHTML = (t, card) => `<div class="tm"><i class="tm-agent" style="background-image:url('${agentIconPath(t.id)}')"></i><div class="tm-banner"><img class="tm-cardimg" src="assets/ui/playercards/${card}_wide.jpg" alt="" draggable="false"><i class="tm-shade"></i><div class="tm-txt"><b>${esc(t.name)}</b><em>${esc(t.sub || agentName(t.id))}</em></div></div></div>`;
    return `
    <div class="load-bg" id="load-bg" style="background-image:url('${mapSplashPath(map.id)}')"></div>
    <div class="load-shade"></div>
    <div class="load-box">
      <header class="load-title">
        <div class="load-mode"><img id="load-logo" src="${mapLogoPath(map.id)}" alt="" draggable="false" onerror="this.style.display='none'"><span class="load-modechip">${mode.name}</span><span class="load-dot">·</span><span class="load-season">${mode.en || mode.id.toUpperCase()}</span></div>
        <h1 id="load-map-name">${map.name}</h1>
        <div class="en">${map.en.toUpperCase()}</div>
      </header>
      <div class="load-faceoff load-vs">
        <div class="team atk">
          <div class="lo-teamhead"><span>进攻方</span><em>ATTACKING</em><b>5</b></div>
          ${allies.map((t, i) => rowHTML(t, allyCards[i])).join('')}
        </div>
        <div class="load-mid">
          <div class="load-vsdiamond"><span>VS</span></div>
          <div class="load-midline"></div>
          <div class="load-vsmap">${map.en.toUpperCase()}<small>${mode.name}</small></div>
        </div>
        <div class="team def">
          <div class="lo-teamhead"><span>防守方</span><em>DEFENDING</em><b>5</b></div>
          ${enemies.map((t, i) => rowHTML(t, enemyCards[i])).join('')}
        </div>
      </div>
      <footer class="load-bottom">
        <div class="load-progress">
          <div class="load-progline"><b id="load-pct">0%</b><div class="load-bar"><i id="load-fill"></i></div><span>正在载入地图资源 · LOADING</span></div>
          <div class="load-tip" id="load-tip">${tips[Math.floor(Math.random() * tips.length)]}</div>
        </div>
        <div class="load-actions" style="display:none">
          <button class="btn primary" id="load-go" disabled>加载中…</button>
        </div>
      </footer>
    </div>`;
  };

  // ─────────── 生涯（S16.22 端瓦化：比赛历史 / 特工数据 / 段位） ───────────
  screens.career = () => careerScreenHTML(save, state);

  // ─────────── 收藏（S16.22 端瓦化：特工立绘 / 技能 / 武器） ───────────
  screens.collection = () => collectionScreenHTML(save, state);

  // ─────────── 商店（S16.22 端瓦化：官方礼包原画 + 真实购买） ───────────
  screens.store = () => storeScreenHTML(save);

  // ─────────── 通行证（S16.25 端瓦战斗通行证：章节 / 奖励展示 / 真实购买） ───────────
  screens.pass = () => battlepassScreenHTML(save, state);

  // ─────────── 设置（S16.13：手机→手瓦风，电脑→电脑瓦风，见 settings-ui.js） ───────────
  screens.settings = () => renderSettingsHTML(save);

  // ─────────── 退出 ───────────
  screens.exit = () => `
    <h2>已退出到桌面</h2>
    <p>感谢游玩《瓦罗紫特》。你的存档已保存在本地。</p>
    <div style="display:flex;gap:12px;margin-top:8px"><button class="btn primary" data-nav="menu">返回主菜单</button><button class="btn" id="exit-fullscreen">尝试全屏</button></div>`;

  // ─────────── 路由 ───────────
  function render(name) {
    const html = screens[name]();
    return `<div class="screen" id="scr-${name}" data-screen="${name}">${html}</div>`;
  }

  function cleanupTimers() {
    clearInterval(matchTick); matchTick = null;
    clearInterval(pickTick); pickTick = null;
    clearTimeout(state.foundTimer); state.foundTimer = null;
    cancelAnimationFrame(bootRaf); bootRaf = 0;
    if (state.matchTimer) { clearInterval(state.matchTimer); state.matchTimer = null; }
    if (menuQueue) { clearInterval(menuQueue); menuQueue = null; }
    if (menuFit) { window.removeEventListener('resize', menuFit); menuFit = null; }
  }

  function go(name, opts = {}) {
    if (!screens[name]) return;
    const prev = current;
    let prevEl = prev ? root.querySelector('#scr-' + prev) : null;
    if (prevEl && prev === name && !opts.force) return;
    cleanupTimers();
    if (prevEl) {
      if (prev === name) { prevEl.remove(); prevEl = null; } // 同名屏幕强制刷新：立即移除旧节点，避免重复 ID 与离场层拦截点击
      else { prevEl.classList.remove('active'); prevEl.classList.add('leaving'); setTimeout(() => prevEl.remove(), 360); }
    }
    // S16.7：清掉可能残留的同名离场屏幕（离场定时器在低帧率下可能延迟触发，否则新的屏幕会被旧节点顶替）
    root.querySelectorAll('#scr-' + name).forEach(n => { if (n !== prevEl) n.remove(); });
    root.insertAdjacentHTML('beforeend', render(name));
    let el = root.lastElementChild;
    if (!el || el.id !== 'scr-' + name) el = root.querySelector('#scr-' + name);
    current = name;
    requestAnimationFrame(() => el.classList.add('active'));
    // 低帧率（软件渲染 / 后台标签页）时 rAF 可能延迟到数秒后：给入场类名加一个兜底定时器
    setTimeout(() => { if (el.isConnected && !el.classList.contains('active')) el.classList.add('active'); }, 120);
    bind(name, el);
    if (shell.onEnter) shell.onEnter(name, el);
    shell.current = name;
  }

  function toast(msg, ms = 2200) {
    const el = document.createElement('div');
    el.className = 'toast cut';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  // ─────────── 页面交互 ───────────
  function bind(name, el) {
    // 通用返回导航
    el.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => go(b.dataset.nav)));

    if (name === 'boot') {
      const fill = $('#boot-fill', el), tip = $('#boot-tip', el);
      const tips = ['正在初始化客户端…', '加载三渲二渲染管线…', '校验特工与武器数据…', '同步本地存档…'];
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 1700);
        fill.style.width = (p * 100) + '%';
        tip.textContent = tips[Math.min(tips.length - 1, Math.floor(p * tips.length))];
        if (p < 1) bootRaf = requestAnimationFrame(step);
        else if (current === 'boot') go(resumeLobby ? 'lobby' : 'menu');
      };
      bootRaf = requestAnimationFrame(step);
    }

    if (name === 'menu') {
      // 1600×900 舞台缩放：桌面等比 cover 铺满；触摸设备（手机/平板）等比 contain 完整显示（不裁切顶栏与按钮）
      const stage = $('#hm-stage', el);
      if (stage) {
        const touch = isTouchDevice();
        const fit = () => {
          const s = touch ? Math.min(window.innerWidth / 1600, window.innerHeight / 900) : Math.max(window.innerWidth / 1600, window.innerHeight / 900);
          stage.style.setProperty('--s', s.toFixed(4));
        };
        fit();
        window.addEventListener('resize', fit);
        menuFit = fit;
      }

      // 进入靶场：S16.7 应用内切换场景（不再整页刷新）
      $('#hm-range', el).addEventListener('click', () => {
        audio.unlock(); audio.ui('click');
        appNav.enterRange({ weapon: 'vandal' });
      });
      // S16.72 官方原图场景（亚海悬城官方 3D 原图查看器）
      const hmOfficial = $('#hm-official', el);
      if (hmOfficial) hmOfficial.addEventListener('click', () => {
        audio.unlock(); audio.ui('click');
        appNav.enterOfficialMap();
      });

      // S16.92 大厅二级面板：每日奖励 / 任务 / 更新公告 / 邮件（官方端瓦点开这些入口都有独立界面）
      const openLobbyPanel = (kind) => {
        audio.unlock(); audio.ui('click');
        el.querySelectorAll('[data-panel-root]').forEach(n => n.remove());
        const oldModal = el.querySelector('#hm-modal'); if (oldModal) oldModal.remove();
        const html = kind === 'dailies' ? dailiesPanelHTML(save)
          : kind === 'missions' ? missionsPanelHTML(save)
          : kind === 'patch' ? patchPanelHTML()
          : mailPanelHTML(save);
        el.insertAdjacentHTML('beforeend', html);
        bindPanelClose(el);
        const claim = $('#hm-daily-claim', el);
        if (claim) claim.addEventListener('click', () => {
          if (claim.disabled) return;
          const today = new Date().toISOString().slice(0, 10);
          if (save.profile._dailyClaimed === today) return;
          save.profile.kingdom = Number(save.profile.kingdom || 0) + 150;
          save.profile._dailyClaimed = today;
          try { saveGame(save); } catch (e) { /* ignore */ }
          audio.ui('buy');
          toast('已领取 150 王国币');
          go('menu', { force: true });
        });
      };
      const bindPanelBtn = (sel, kind) => { const b = $(sel, el); if (b) b.addEventListener('click', () => openLobbyPanel(kind)); };
      bindPanelBtn('#hm-daily-open', 'dailies');
      bindPanelBtn('#hm-tasks-open', 'missions');
      bindPanelBtn('#hm-patch-open', 'patch');
      bindPanelBtn('#hm-mail-open', 'mail');
      el.querySelectorAll('[data-panel]').forEach(b => b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLobbyPanel(b.dataset.panel); }
      }));

      // 房间代码：弹窗输入并「加入」
      $('#hm-code', el).addEventListener('click', () => {
        audio.unlock(); audio.ui('click');
        if ($('#hm-modal', el)) return;
        el.insertAdjacentHTML('beforeend', roomCodeModalHTML());
        const modal = $('#hm-modal', el);
        const input = $('#hm-code-input', modal);
        setTimeout(() => input && input.focus(), 30);
        const close = () => modal.remove();
        $('#hm-code-cancel', modal).addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#hm-code-join', modal).click(); if (e.key === 'Escape') close(); });
        $('#hm-code-join', modal).addEventListener('click', () => {
          const code = input.value.trim().toUpperCase();
          if (!code) { toast('请输入房间代码'); input.focus(); return; }
          state.roomCode = code;
          close();
          toast(`无法加入房间「${code}」：房间不存在或已关闭（本地演示）`);
        });
      });

      // 房间设为私人：开关切换（并持久化到 localStorage 以外仅内存状态）
      const priv = $('#hm-private', el);
      priv.addEventListener('click', () => {
        audio.unlock(); audio.ui('click');
        state.privateRoom = !state.privateRoom;
        priv.classList.toggle('on', state.privateRoom);
        toast(state.privateRoom ? '房间已设为私人：仅限房间代码邀请加入' : '房间已设为公开：好友可直接加入');
      });

      // 匹配游戏：3 秒匹配 → 对局已找到弹窗 → 接受进入选人
      $('#lobby-play', el).addEventListener('click', () => startMenuMatchmaking(el));
      $('#hm-help', el).addEventListener('click', () => toast('选择左侧「普通模式」切换模式与地图；点击「匹配游戏」开始匹配；顶部图标进入生涯 / 收藏 / 商店 / 通行证 / 设置。'));
    }

    if (name === 'modes') {
      const cards = [...el.querySelectorAll('.mode-card')];
      const iconEl = $('#pmv-icon', el), enEl = $('#pmv-en', el), nameEl = $('#pmv-name', el),
        descEl = $('#pmv-desc', el), featsEl = $('#pmv-feats', el), noteEl = $('#pmv-note', el), markEl = $('#pmv-watermark', el);
      const preview = (id) => {
        const m = EXTRA_MODES.find(x => x.id === id); if (!m) return;
        if (iconEl) { iconEl.src = `assets/icons/modes/${m.icon}.png`; iconEl.style.display = ''; }
        if (enEl) enEl.textContent = m.en;
        if (nameEl) nameEl.textContent = m.name;
        if (descEl) descEl.textContent = m.desc;
        if (featsEl) featsEl.innerHTML = (MODE_FEATS[m.id] || []).map(x => `<span>${esc(x)}</span>`).join('');
        if (noteEl) noteEl.textContent = MODE_NOTES[m.id] || '';
        if (markEl) markEl.textContent = m.en;
        cards.forEach(c => c.classList.toggle('on', c.dataset.mode === id));
      };
      cards.forEach(c => {
        c.addEventListener('mouseenter', () => preview(c.dataset.mode));
        c.addEventListener('focus', () => preview(c.dataset.mode));
        c.addEventListener('click', () => {
          audio.unlock(); audio.ui('click');
          state.mode = c.dataset.mode;
          go('lobby');
        });
      });
    }

    if (name === 'lobby') {
      el.querySelectorAll('[data-lobby-mode]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.lobbyMode;
        if (!id || id === state.mode) return;
        audio.unlock(); audio.ui('click');
        state.mode = id;
        go('lobby', { force: true });
      }));
      const timerEl = $('#lobby-timer', el);
      const t0 = performance.now();
      matchTick = setInterval(() => {
        const d = (performance.now() - t0) / 1000;
        const mm = String(Math.floor(d / 60)).padStart(2, '0');
        const ss = (d % 60).toFixed(1).padStart(4, '0');
        if (timerEl) timerEl.textContent = `${mm}:${ss}`;
      }, 100);
      $('#lobby-map-btn', el).addEventListener('click', () => {
        const idx = MAPS.findIndex(m => m.id === state.mapId);
        state.mapId = MAPS[(idx + 1) % MAPS.length].id;
        // 重绘地图面板
        const map = MAPS.find(m => m.id === state.mapId);
        $('#lobby-map-name', el).textContent = map.name;
        const art = $('#lobby-mapart', el); if (art) art.style.backgroundImage = `url('${mapSplashPath(map.id)}')`;
        const logo = $('#lobby-map-logo', el); if (logo) { logo.src = mapLogoPath(map.id); logo.style.display = ''; }
        $('.lobby-map .en', el).textContent = `${map.en.toUpperCase()} · ${map.nSites} 个包点（${Array.from({ length: map.nSites }, (_, i) => String.fromCharCode(65 + i)).join(' / ')}）`;
        $('.lobby-map p', el).textContent = map.blurb;
        $('.lobby-map .mech', el).innerHTML = map.special.length ? map.special.map(s => `<span class="tag">${SPECIAL_NAME[s] || s}</span>`).join('') : '<span class="tag">标准爆破</span>';
      });
      $('#match-btn', el).addEventListener('click', () => startMatchmaking(el));
    }

    if (name === 'pick') {
      let locked = false;
      const selEl = $('#pick-full', el), nameEl = $('#pick-name', el), enEl = $('#pick-en', el),
        roleEl = $('#pick-role', el), skillsEl = $('#pick-skills', el), lockBtn = $('#pick-lock', el),
        glowEl = $('#pick-glow', el), timerEl = $('#pick-timer', el), clockEl = $('#pick-clock', el),
        skillTabsEl = $('#pick-skill-tabs', el), skillDetailEl = $('#pick-skill-detail', el),
        roleDescEl = $('#pick-role-desc', el), selfIconEl = $('#pick-self-icon', el), selfRoleEl = $('#pick-self-role', el),
        backBtn = $('.pk-backbtn', el);
      const mateSlots = [...el.querySelectorAll('[data-slot]')];
      let mates = mateSlots.map(s => s.dataset.mate);
      let curSkill = 'c';
      const curAgent = () => AGENTS.find(x => x.id === state.agentId) || AGENTS[0];
      const renderSkill = (slot, playSound = false) => {
        const a = curAgent();
        curSkill = PICK_SLOTS.some(([s]) => s === slot) ? slot : 'c';
        if (playSound) audio.ui('click');
        if (skillTabsEl) skillTabsEl.innerHTML = pickSkillTabsHTML(a, curSkill);
        if (skillDetailEl) skillDetailEl.innerHTML = pickSkillDetailHTML(a, curSkill);
        if (skillTabsEl) skillTabsEl.querySelectorAll('[data-skill]').forEach(btn => {
          btn.addEventListener('click', () => renderSkill(btn.dataset.skill, true));
        });
      };
      const updateMate = (slotIndex, id) => {
        const slotEl = el.querySelector(`[data-slot="${slotIndex}"]`);
        if (!slotEl) return;
        const a = AGENTS.find(x => x.id === id) || AGENTS[0];
        const r = ROLES[a.role];
        slotEl.dataset.mate = a.id;
        slotEl.style.setProperty('--rc', hex(r.color));
        const im = slotEl.querySelector('img');
        if (im) { im.src = agentIconPath(a.id); im.style.display = ''; }
        const b = slotEl.querySelector('.pk-slotname b');
        if (b) b.textContent = a.name;
        const small = slotEl.querySelector('.pk-slotname small');
        if (small) small.textContent = `${r.name} · AI 队友`;
      };
      const lock = () => {
        if (locked || current !== 'pick') return;
        locked = true;
        audio.unlock(); audio.ui('buy');
        clearInterval(pickTick); pickTick = null;
        go('loading');
      };
      const select = (id) => {
        const a = AGENTS.find(x => x.id === id); if (!a) return;
        audio.unlock(); audio.ui('click');
        const prev = state.agentId;
        const r = ROLES[a.role];
        // 己方阵容不允许重复特工：选到 AI 队友的特工时，与该队友交换
        if (prev && prev !== a.id && mates.includes(a.id)) {
          const mi = mates.indexOf(a.id);
          mates[mi] = prev;
          if (mateSlots[mi]) updateMate(mateSlots[mi].dataset.slot, prev);
        }
        state.agentId = a.id;
        selEl.src = agentFullPath(a.id); selEl.style.display = '';
        selEl.alt = a.name;
        nameEl.textContent = a.name; enEl.textContent = a.en.toUpperCase();
        roleEl.textContent = `${r.name} · ${a.role.toUpperCase()}`; roleEl.style.color = hex(r.color);
        glowEl.style.setProperty('--rc', hex(r.color));
        el.style.setProperty('--rc', hex(r.color));
        el.style.setProperty('--ac', hex(a.colors.accent));
        if (selfIconEl) { selfIconEl.src = agentIconPath(a.id); selfIconEl.style.display = ''; }
        if (selfRoleEl) selfRoleEl.textContent = `${r.name} · ${a.name}`;
        if (roleDescEl) roleDescEl.textContent = PICK_ROLE_DESC[a.role] || '';
        skillsEl.textContent = `C ${a.skills.c.name} · Q ${a.skills.q.name} · E ${a.skills.e.name} · X ${a.skills.x.name}`;
        lockBtn.textContent = '锁定 ' + a.name;
        el.querySelectorAll('.pick-card').forEach(c => c.classList.toggle('on', c.dataset.agent === a.id));
        renderSkill('c');
        const act = el.querySelector('.pick-card.on');
        if (act && act.scrollIntoView) {
          try { act.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (_) { /* noop */ }
        }
      };
      const cards = [...el.querySelectorAll('.pick-card')];
      const tabsEl = $('#pick-tabs', el);
      const searchEl = $('#pick-search', el);
      let curRole = 'all';
      const applyFilter = () => {
        const q = (searchEl?.value || '').trim().toLowerCase();
        cards.forEach(c => {
          const a = AGENTS.find(x => x.id === c.dataset.agent) || {};
          const okRole = curRole === 'all' || c.dataset.role === curRole;
          const okQ = !q || (a.name || '').toLowerCase().includes(q) || (a.en || '').toLowerCase().includes(q) || (a.id || '').includes(q);
          c.style.display = (okRole && okQ) ? '' : 'none';
        });
      };
      cards.forEach(c => {
        c.addEventListener('click', () => select(c.dataset.agent));
        c.addEventListener('dblclick', () => { select(c.dataset.agent); lock(); });
      });
      tabsEl?.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        curRole = b.dataset.role || 'all';
        tabsEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        audio.ui('click');
        applyFilter();
      }));
      searchEl?.addEventListener('input', applyFilter);
      searchEl?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          const first = cards.find(c => c.style.display !== 'none');
          if (first) select(first.dataset.agent);
        }
      });
      renderSkill(curSkill);
      lockBtn.addEventListener('click', lock);
      backBtn?.addEventListener('click', () => { clearInterval(pickTick); pickTick = null; });
      state.pickT = 20;
      let remain = state.pickT;
      timerEl.textContent = remain;
      timerEl.classList.remove('urgent');
      if (clockEl) clockEl.style.setProperty('--p', (remain / 20) + 'turn');
      pickTick = setInterval(() => {
        if (current !== 'pick') { clearInterval(pickTick); pickTick = null; return; }
        remain = Math.max(0, remain - 1);
        state.pickT = remain; timerEl.textContent = remain;
        timerEl.classList.toggle('urgent', remain <= 5);
        if (clockEl) clockEl.style.setProperty('--p', (remain / 20) + 'turn');
        if (remain <= 0) lock();
      }, 1000);
    }

    if (name === 'loading') {
      const fill = $('#load-fill', el), tip = $('#load-tip', el), goBtn = $('#load-go', el), pctEl = $('#load-pct', el);
      const statusEl = el.querySelector('.load-progline span');
      const actionsEl = el.querySelector('.load-actions');
      const tips = ['爆能器已部署后，守住 45 秒即可获胜。', '静步（Shift）可消除脚步声并降低移动散布。', '半拆 3.5 秒后松手，进度会在 4 秒内保留。', '加时赛每回合发放 5000 经济。'];
      let p = 0;
      let autoStarted = false;
      const autoStart = () => {
        if (autoStarted || !goBtn.isConnected) return;
        autoStarted = true;
        goBtn.disabled = false; goBtn.textContent = '开始对局';
        if (statusEl) statusEl.textContent = '正在进入对局 · ENTERING';
        // S16.86：加载完成自动进入对局，不再让玩家在加载页确认（去掉 开始对局/返回大厅/主菜单 按钮）
        setTimeout(() => { if (goBtn.isConnected) goBtn.click(); }, 320);
      };
      const iv = setInterval(() => {
        p = Math.min(1, p + 0.035 + Math.random() * 0.03);
        fill.style.width = (p * 100) + '%';
        if (pctEl) pctEl.textContent = Math.round(p * 100) + '%';
        tip.textContent = tips[Math.min(tips.length - 1, Math.floor(p * tips.length))];
        if (p >= 1) {
          clearInterval(iv);
          autoStart();
        }
      }, 60);
      goBtn.addEventListener('click', async () => {
        if (goBtn.dataset.busy === '1') return;
        goBtn.dataset.busy = '1';
        audio.unlock(); audio.ui('buy');
        if (statusEl) statusEl.textContent = '正在进入对局 · ENTERING';
        el.querySelector('.load-progline')?.classList.add('entering');
        if (tip) tip.textContent = '首次进入需加载官方地图资源（约 10~20 秒），请稍候…';
        // S14：外壳 → 真实对局接线（地图 / 特工 / 难度 / 极速短局参数透传；AI 模拟/人类第一人称由 botmatch 场景接管）
        const q = new URLSearchParams();
        q.set('dev', 'botmatch');
        q.set('map', state.mapId || 'ascent');
        q.set('agent', state.agentId || 'sage');
        q.set('difficulty', state.difficulty || 'normal');
        q.set('modeKey', state.mode || 'unrated');
        // S14：极速传 short=1 走短局；死斗不再传入 short=1（走官方 9 分钟 / 40 杀完整规则），改用 mode=tdm
        if (state.mode === 'swift') q.set('short', '1');
        if (state.mode === 'tdm') q.set('mode', 'tdm');
        // S16.7：同一页面内切到对局场景（地址栏同步为 ?dev=botmatch&…，刷新可直达）
        try {
          await appNav.enterBotmatch(q);
        } catch (err) {
          console.error('[enter match]', err);
          goBtn.dataset.busy = '';
          if (actionsEl) actionsEl.style.display = '';
          goBtn.disabled = false; goBtn.textContent = '重试进入';
          if (statusEl) statusEl.textContent = '进入失败 · RETRY';
          if (tip) tip.textContent = '进入对局失败：' + ((err && err.message) || err || '未知错误') + '，点击上方按钮重试';
        }
      });
    }

    if (name === 'career') {
      // S16.22 端瓦生涯：页签 / 模式筛选 / 对局详情弹窗
      el.querySelectorAll('[data-ctab]').forEach(b => b.addEventListener('click', () => {
        state.careerTab = b.dataset.ctab;
        go('career', { force: true });
      }));
      const mf = $('#career-mode-filter', el);
      if (mf) mf.addEventListener('change', () => { state.careerMode = mf.value; go('career', { force: true }); });
      const modal = $('#career-match-modal', el);
      const closeModal = () => { if (!modal) return; modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); modal.innerHTML = ''; };
      el.querySelectorAll('[data-recent-index]').forEach(row => row.addEventListener('click', () => {
        const rec = (save.career.recent || [])[Number(row.dataset.recentIndex)];
        if (!modal || !rec) return;
        modal.innerHTML = careerMatchModalHTML(rec);
        modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
        const cb = $('#career-modal-close', modal); if (cb) cb.addEventListener('click', closeModal);
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
      }));
    }

    if (name === 'collection') {
      // S16.22 端瓦收藏：特工页签 / 定位筛选 / 轮播选择 / 技能页签 / 解锁与设常用 / 武器分类与详情
      el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
        state.collectionTab = b.dataset.tab;
        go('collection', { force: true });
      }));
      const rerender = () => go('collection', { force: true });
      el.querySelectorAll('#collect-roles [data-role]').forEach(b => b.addEventListener('click', () => {
        state.collectionFilter = b.dataset.role; rerender();
      }));
      el.querySelectorAll('[data-agent-id]').forEach(b => b.addEventListener('click', () => {
        state.collectionAgent = b.dataset.agentId; state.collectionSkill = 'c'; rerender();
      }));
      el.querySelectorAll('[data-skill]').forEach(b => b.addEventListener('click', () => {
        state.collectionSkill = b.dataset.skill; rerender();
      }));
      const sel = AGENTS.find(a => a.id === state.collectionAgent) || AGENTS[0];
      const unlock = $('#collect-unlock', el);
      if (unlock) unlock.addEventListener('click', () => {
        if (unlock.disabled) return;
        const owned = save.collection.agents || (save.collection.agents = []);
        if (owned.includes(sel.id)) return;
        const cost = 8000;
        if ((save.profile.kingdom || 0) < cost) {
          toast(`王国币不足，还差 ${(cost - (save.profile.kingdom || 0)).toLocaleString('en-US')} 王国币`);
          return;
        }
        save.profile.kingdom -= cost; owned.push(sel.id); saveGame(save);
        toast(`已解锁特工「${sel.name}」`); rerender();
      });
      const fav = $('#collect-favorite', el);
      if (fav) fav.addEventListener('click', () => {
        save.profile.favoriteAgent = sel.id; state.agentId = sel.id; saveGame(save);
        toast(`已将「${sel.name}」设为常用特工`); rerender();
      });
      el.querySelectorAll('[data-wcat]').forEach(b => b.addEventListener('click', () => {
        state.collectionWeaponCat = b.dataset.wcat; state.collectionWeapon = null; rerender();
      }));
      el.querySelectorAll('[data-weapon-id]').forEach(b => b.addEventListener('click', () => {
        state.collectionWeapon = b.dataset.weaponId; rerender();
      }));
      const drawAll = () => {
        el.querySelectorAll('canvas[data-weapon]').forEach(c => {
          try { drawWeaponIcon(c, c.dataset.weapon, { width: c.clientWidth || 180, height: c.clientHeight || 56 }); } catch (e) { /* ignore */ }
        });
      };
      requestAnimationFrame(drawAll); setTimeout(drawAll, 90); setTimeout(drawAll, 260);
    }

    if (name === 'store') {
      // S16.22 端瓦商店：礼包购买确认弹窗 + 点券扣减 + 已拥有状态
      const modal = $('#store-modal', el);
      const closeModal = () => { if (!modal) return; modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); modal.innerHTML = ''; };
      const openModal = (id) => {
        if (!modal) return;
        modal.innerHTML = storePurchaseModalHTML(id, save.profile.vp || 0);
        modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
        const cb = $('#store-modal-close', modal), cancel = $('#store-cancel-buy', modal), ok = $('#store-confirm-buy', modal);
        if (cb) cb.addEventListener('click', closeModal);
        if (cancel) cancel.addEventListener('click', closeModal);
        if (ok) ok.addEventListener('click', () => {
          const bundle = getBundle(id); if (!bundle) return;
          const owned = save.collection.skins || (save.collection.skins = []);
          if (owned.includes(id)) { closeModal(); toast('已拥有该礼包'); return; }
          if ((save.profile.vp || 0) < bundle.price) { toast(`无畏点券不足，还差 ${(bundle.price - (save.profile.vp || 0)).toLocaleString('en-US')} 点券`); return; }
          save.profile.vp -= bundle.price; owned.push(id); saveGame(save);
          closeModal(); toast(`已购买「${bundle.name}」，已加入武器收藏`);
          go('store', { force: true });
        });
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
      };
      el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); openModal(b.dataset.buy); }));
      el.querySelectorAll('[data-offer-id]').forEach(card => card.addEventListener('click', (e) => {
        if (e.target.closest('[data-buy]')) return; openModal(card.dataset.offerId);
      }));
      const toW = $('#store-to-weapons', el);
      if (toW) toW.addEventListener('click', () => { state.collectionTab = 'weapons'; go('collection'); });
    }

    if (name === 'pass') {
      // S16.25 端瓦战斗通行证：章节切换 / 奖励卡切换 / 真实购买高级通行证（扣点券并落盘）
      const screenEl = el.querySelector('.bp-screen') || el;
      if (state.bpCh === undefined || state.bpCh === null) state.bpCh = defaultChapterIdx(save);
      state.bpCh = Math.max(0, Math.min(PASS_CHAPTERS.length - 1, Number(state.bpCh) || 0));
      if (state.bpR === undefined || state.bpR === null) state.bpR = PASS_CHAPTERS[state.bpCh].rewards.length - 1;
      state.bpR = Math.max(0, Math.min(PASS_CHAPTERS[state.bpCh].rewards.length - 1, Number(state.bpR) || 0));
      let ch = chapterByIdx(state.bpCh);
      let rIdx = state.bpR;
      const swCh = (i, sound = true) => {
        const n = ((Number(i) % PASS_CHAPTERS.length) + PASS_CHAPTERS.length) % PASS_CHAPTERS.length;
        if (sound) audio.ui('click');
        state.bpCh = n; state.bpR = PASS_CHAPTERS[n].rewards.length - 1;
        go('pass', { force: true });
      };
      const stageEl = $('#bp-stage', el), stripEl = $('#bp-strip', el), sideEl = $('#bp-side', el), actionEl = $('#bp-action', el), hintEl = $('#bp-action-hint', el);
      const showReward = (i, sound = true) => {
        const list = ch.rewards;
        rIdx = ((Number(i) % list.length) + list.length) % list.length;
        state.bpR = rIdx;
        const r = list[rIdx];
        if (sound) audio.ui('click');
        if (stageEl) stageEl.innerHTML = rewardStageHTML(save, ch, r);
        if (stripEl) stripEl.querySelectorAll('[data-bp-reward]').forEach((b, bi) => b.classList.toggle('on', bi === rIdx));
        const st = rewardActionState(save, r);
        if (actionEl) { actionEl.className = 'bp-action ' + st.cls; actionEl.disabled = st.disabled; actionEl.textContent = st.label; }
        if (hintEl) hintEl.textContent = st.hint;
        const si = sideEl?.querySelector('.bp-sideidx');
        if (si) { const bar = si.querySelector('i'), txt = si.querySelector('span'); if (bar) bar.style.width = ((rIdx + 1) / list.length * 100) + '%'; if (txt) txt.textContent = `${rIdx + 1} / ${list.length}`; }
        screenEl.dataset.reward = r.key;
      };
      el.querySelectorAll('[data-bp-chapter]').forEach(b => b.addEventListener('click', () => swCh(Number(b.dataset.bpChapter))));
      el.querySelectorAll('[data-bp-dot]').forEach(d => d.addEventListener('click', () => swCh(Number(d.dataset.bpDot))));
      el.querySelectorAll('[data-bp-reward]').forEach(b => b.addEventListener('click', () => showReward(Number(b.dataset.bpReward))));
      $('#bp-prev', el)?.addEventListener('click', () => showReward(rIdx - 1));
      $('#bp-next', el)?.addEventListener('click', () => showReward(rIdx + 1));
      $('#bp-chprev', el)?.addEventListener('click', () => swCh(state.bpCh - 1));
      $('#bp-chnext', el)?.addEventListener('click', () => swCh(state.bpCh + 1));
      $('#bp-pager-prev', el)?.addEventListener('click', () => swCh(state.bpCh - 1));
      $('#bp-pager-next', el)?.addEventListener('click', () => swCh(state.bpCh + 1));
      const modal = $('#bp-modal', el);
      const closeModal = () => { if (!modal) return; modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); modal.innerHTML = ''; };
      const openModal = () => {
        if (!modal || isPremium(save)) return;
        audio.ui('click');
        modal.innerHTML = battlepassModalHTML(save);
        modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
        const closeM = () => closeModal();
        $('#bp-modal-close', modal)?.addEventListener('click', closeM);
        $('#bp-cancel', modal)?.addEventListener('click', closeM);
        modal.onclick = (e) => { if (e.target === modal) closeM(); };
        $('#bp-confirm', modal)?.addEventListener('click', () => {
          if (isPremium(save)) { closeM(); return; }
          const cost = PASS_SEASON.cost;
          const vp = Number(save.profile?.vp || 0);
          if (vp < cost) { toast(`无畏点券不足，还差 ${(cost - vp).toLocaleString('en-US')} 点券`); return; }
          save.profile.vp = vp - cost;
          if (!save.pass) save.pass = {};
          save.pass.premium = true;
          saveGame(save);
          closeM();
          audio.ui('buy');
          toast(`已解锁「${PASS_SEASON.title}」高级通行证，已达成等级奖励立即生效`);
          go('pass', { force: true });
        });
      };
      $('#bp-buy-top', el)?.addEventListener('click', openModal);
      actionEl?.addEventListener('click', () => { if (!actionEl.disabled) openModal(); });
    }

    if (name === 'settings') {
      // S16.13 全部条目即时生效：write save + vw-settings（画质/帧率/颗粒）+ 本回调（壳层音频）
      bindSettingsUI(el, {
        save, go, toast,
        onChanged: (key) => {
          const s = save.settings;
          const vol = (v) => Math.max(0, Math.min(1, (+v || 0) / 100));
          if (!key || key === '*' || key === 'masterVolume') audio.setVolume('master', vol(s.masterVolume));
          if (!key || key === '*' || key === 'sfxVolume') audio.setVolume('sfx', vol(s.sfxVolume));
          if (!key || key === '*' || key === 'musicVolume') audio.setVolume('music', vol(s.musicVolume));
          if (!key || key === '*' || key === 'sfxVolume' || key === 'agentVoices') audio.setVolume('voice', s.agentVoices === false ? 0 : vol(s.sfxVolume));
        },
      });
      return;
    }

    if (name === 'exit') {
      $('#exit-fullscreen', el).addEventListener('click', () => {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
        toast('提示：浏览器策略可能阻止自动全屏');
      });
    }
  }

  function startMatchmaking(el) {
    const btn = $('#match-btn', el);
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '匹配中…';
    const tipEl = $('.lobby-bar .hint', el);
    tipEl.textContent = '正在寻找旗鼓相当的对手… 预计 3 秒';
    const t0 = performance.now();
    const iv = setInterval(() => {
      if (!document.body.contains(btn)) { clearInterval(iv); return; }
      const left = Math.max(0, 3 - (performance.now() - t0) / 1000);
      tipEl.textContent = `正在寻找旗鼓相当的对手… 剩余 ${left.toFixed(1)} 秒`;
      if (left <= 0) {
        clearInterval(iv);
        showFound(el);
      }
    }, 100);
    state.matchTimer = iv;
  }

  // S16.6 大厅主页「匹配游戏」：再次点击取消；满 3 秒弹出「对局已找到」
  function startMenuMatchmaking(el) {
    const btn = $('#lobby-play', el), q = $('#hm-queue', el), tEl = $('#hm-queue-time', el);
    const lbl = btn.querySelector('span');
    if (menuQueue) {
      clearInterval(menuQueue); menuQueue = null;
      btn.classList.remove('searching'); q.classList.remove('show'); lbl.textContent = '匹配游戏';
      toast('已取消匹配');
      return;
    }
    audio.unlock(); audio.ui('buy');
    btn.classList.add('searching'); q.classList.add('show'); lbl.textContent = '取消匹配';
    const t0 = performance.now();
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    $('#hm-queue-mode', q).textContent = `正在寻找对局 · ${mode.name}`;
    menuQueue = setInterval(() => {
      if (!document.body.contains(btn) || current !== 'menu') { clearInterval(menuQueue); menuQueue = null; return; }
      const d = (performance.now() - t0) / 1000;
      tEl.textContent = `00:${Math.floor(d % 60).toString().padStart(2, '0')}.${Math.floor((d * 10) % 10)}`;
      if (d >= 3) {
        clearInterval(menuQueue); menuQueue = null;
        btn.classList.remove('searching'); lbl.textContent = '匹配游戏';
        showFound(el, 'menu');
      }
    }, 100);
  }

  function showFound(el, back = 'lobby') {
    audio.unlock(); audio.announcer('matchFound');
    let remain = 10;
    const map = MAPS.find(m => m.id === state.mapId) || MAPS[0];
    const mode = EXTRA_MODES.find(m => m.id === state.mode) || EXTRA_MODES[1];
    const modal = document.createElement('div');
    modal.className = 'found-modal';
    modal.innerHTML = `<div class="found-box" role="dialog" aria-label="匹配成功">
      <div class="found-eyebrow">瓦罗紫特 · MATCH FOUND</div>
      <h2>匹配成功</h2>
      <div class="found-count">
        <svg class="found-wings" viewBox="0 0 520 170" aria-hidden="true"><path d="M22 22 L108 126 L240 156 L260 156 L392 126 L478 22" fill="none" stroke="currentColor" stroke-width="2"/><path d="M64 10 L128 94 L240 122" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M456 10 L392 94 L280 122" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M260 88 L250 156 M260 88 L270 156" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M152 0 L176 28 M368 0 L344 28" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
        <div class="accept-ring" id="accept-ring">${remain}</div>
      </div>
      <p>对局已找到 · ${map.name} · ${mode.name}</p>
      <div class="found-actions">
        <button class="btn primary" id="accept-btn">接 受</button>
        <button class="btn ghost" id="decline-btn">拒 绝</button>
      </div>
      <small class="found-hint">请在倒计时结束前接受对局，超时将自动返回队列</small>
    </div>`;
    el.appendChild(modal);
    const ring = $('#accept-ring', modal);
    const iv = setInterval(() => {
      remain--;
      ring.textContent = remain;
      ring.classList.toggle('urgent', remain <= 3);
      if (remain <= 0) { clearInterval(iv); modal.remove(); if (current === back) go(back, { force: true }); }
    }, 1000);
    $('#accept-btn', modal).addEventListener('click', () => { clearInterval(iv); modal.remove(); audio.ui('buy'); go('pick'); });
    $('#decline-btn', modal).addEventListener('click', () => { clearInterval(iv); if (current === back) go(back, { force: true }); });
  }

  const shell = {
    current: null,
    state,
    save,
    audio,
    go,
    toast,
    onEnter: null,
    screens,
    getSave: () => save,
    // S16.7：从对局「返回大厅」时复用同一个外壳实例（不再整页刷新）：按对局参数恢复状态并回到组队大厅
    resumeFromMatch(p = {}) {
      if (p.modeKey && EXTRA_MODES.some(m => m.id === p.modeKey)) state.mode = p.modeKey;
      if (p.map && MAPS.some(m => m.id === p.map)) state.mapId = p.map;
      if (p.agent && AGENTS.some(a => a.id === p.agent)) state.agentId = p.agent;
      if (p.difficulty) state.difficulty = p.difficulty;
      go('lobby', { force: true });
    },
    // 外壳界面显隐（进入靶场 / 对局时隐藏 UI 根节点，回来时恢复）
    setVisible(v) { root.style.display = v ? '' : 'none'; },
  };

  go('boot');
  return shell;
}

const SPECIAL_NAME = { teleporter: '单向传送门 · 30s 冷却', two_sided_spawn: '双出生点断裂地形', rotating_door: '旋转石门', breakable_door: '可破坏木门', void_fall: '无护栏 · 掉崖即死' };
const CAT_NAME = { sidearm: '随身武器', smg: '冲锋枪', shotgun: '霰弹枪', rifle: '步枪', sniper: '狙击枪', machinegun: '机枪', melee: '近战' };