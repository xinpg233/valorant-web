// S16.22 端瓦「收藏」界面：特工全屏立绘 + 右侧信息/技能页签 + 底部轮播，武器分类与详情。
import { AGENTS, ROLES } from '../data/agents.js?v=8873bf1a';
import { WEAPONS } from '../data/weapons.js?v=26236046';
import { agentIconPath, agentFullPath, skillIconPath } from './agent-portraits.js?v=af888040';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + Number(n).toString(16).padStart(6, '0');
const SLOTS = [['c', 'C'], ['q', 'Q'], ['e', 'E'], ['x', 'X']];
const ROLE_DESC = {
  duelist: '决斗者是自给自足的杀手，擅长主动寻找战斗，用技能创造对枪优势。',
  initiator: '先锋负责突破防线，为队友创造进攻与探查空间。',
  controller: '控场者通过烟雾与区域控制塑造战场，阻断敌方视线。',
  sentinel: '哨卫是防守专家，能够封锁区域、保护侧翼并稳定战线。',
};
const CATS = [['all', '全部武器'], ['sidearm', '随身武器'], ['smg', '冲锋枪'], ['shotgun', '霰弹枪'], ['rifle', '步枪'], ['sniper', '狙击枪'], ['machinegun', '机枪'], ['melee', '近战']];
const CAT_NAME = Object.fromEntries(CATS);
const weaponIconPath = (id) => `assets/weapons/${id}.png`;

function topBar(save, tab) {
  const p = save.profile || {};
  return `<header class="c2-top col-top">
    <button class="c2-back" data-nav="menu" id="collection-back">‹ 返回</button>
    <div class="c2-title"><span>收藏</span><small>COLLECTION</small></div>
    <nav class="c2-tabs" id="collection-tabs">
      <button data-tab="agents" class="${tab === 'agents' ? 'on' : ''}" id="tab-agents">特工</button>
      <button data-tab="weapons" class="${tab === 'weapons' ? 'on' : ''}" id="tab-weapons">武器</button>
    </nav>
    <div class="col-cur"><span><img src="assets/ui/currency/vp.png" alt="">${Number(p.vp || 0).toLocaleString('en-US')}</span><span><img src="assets/ui/currency/kingdom.png" alt="">${Number(p.kingdom || 0).toLocaleString('en-US')}</span></div>
  </header>`;
}

function agentTabHTML(save, state) {
  const owned = new Set(save.collection?.agents || []);
  const filter = state.collectionFilter || 'all';
  const list = AGENTS.filter(a => filter === 'all' || a.role === filter);
  const selectedId = (state.collectionAgent && AGENTS.some(a => a.id === state.collectionAgent)) ? state.collectionAgent : 'jett';
  const a = AGENTS.find(x => x.id === selectedId) || AGENTS[0];
  const role = ROLES[a.role];
  const slot = SLOTS.some(([s]) => s === state.collectionSkill) ? state.collectionSkill : 'c';
  const sk = a.skills?.[slot] || { name: '—', desc: '', cost: 0, charges: 1 };
  const isOwned = owned.has(a.id);
  const isFav = save.profile?.favoriteAgent === a.id;
  const cost = 8000;
  const tabs = SLOTS.map(([s, key]) => `<button class="ca-skillbtn ${s === slot ? 'on' : ''}" data-skill="${s}" id="cskill-${s}" title="${esc(a.skills?.[s]?.name || key)}"><img src="${skillIconPath(a.id, s)}" alt=""><b>${key}</b></button>`).join('');
  const tiles = list.map(x => {
    const r = ROLES[x.role];
    return `<button class="ca-tile ${x.id === a.id ? 'on' : ''}" data-agent-id="${x.id}" style="--rc:${hex(r.color)}" title="${esc(x.name)}">
      <img src="${agentIconPath(x.id)}" alt="${esc(x.name)}" draggable="false" onerror="this.style.visibility='hidden'">
      <span>${esc(x.name)}</span>${owned.has(x.id) ? '' : '<i>未解锁</i>'}
    </button>`;
  }).join('');
  const roleBtns = [['all', '全部'], ...Object.entries(ROLES).map(([k, v]) => [k, v.name])].map(([k, n]) => `<button data-role="${k}" class="${filter === k ? 'on' : ''}">${n}</button>`).join('');
  return `<div class="col-stage" id="collection-agents" style="--ac:${hex(a.colors.accent)};--tc:${hex(a.colors.top)}">
    <div class="col-bgword" aria-hidden="true">${esc(a.en.toUpperCase())}</div>
    <div class="col-figurewrap"><img class="col-figure" id="collect-figure" src="${agentFullPath(a.id)}" alt="${esc(a.name)}" draggable="false"></div>
    <aside class="col-info">
      <div class="col-role" style="color:${hex(role.color)}">${esc(role.name)} · ${esc(a.en.toUpperCase())}</div>
      <h1 class="col-name">${esc(a.name)}<small>${esc(a.en.toUpperCase())}</small></h1>
      <div class="col-skilltabs" id="collect-skill-tabs">${tabs}</div>
      <div class="col-skill" id="collect-skill-detail">
        <div class="col-skillhead"><img src="${skillIconPath(a.id, slot)}" alt=""><div><b>${esc(sk.name)}</b><small>${slot === 'x' ? `终极技能 · ${sk.ultPoints || 0} 点` : `${sk.charges || 1} 次充能 · ${sk.cost ? sk.cost + ' 誉币' : '免费'}`}</small></div></div>
        <p>${esc(sk.desc || '技能说明来自官方特工资料。')}</p>
      </div>
      <div class="col-roledesc"><b>${esc(role.name)}</b><p>${esc(ROLE_DESC[a.role] || '')}</p></div>
      <div class="col-actions">
        <button class="c2-btn primary" id="collect-unlock" data-action="unlock" ${isOwned ? 'disabled' : ''}>${isOwned ? '已拥有' : `解锁特工 · ${cost.toLocaleString('en-US')} 王国币`}</button>
        <button class="c2-btn ghost" id="collect-favorite" data-action="favorite">${isFav ? '★ 已设为常用' : '☆ 设为常用'}</button>
      </div>
    </aside>
    <div class="col-bottom">
      <div class="col-roles" id="collect-roles">${roleBtns}</div>
      <div class="col-carousel" id="collect-carousel">${tiles}</div>
    </div>
  </div>`;
}

function weaponDetailHTML(w) {
  if (!w) return '';
  const cat = CAT_NAME[w.category] || w.category;
  const ranges = w.ranges || [];
  const r0 = ranges[0] || { head: 0, body: 0, leg: 0 };
  const r1 = ranges[ranges.length - 1] || r0;
  const stat = (v, max) => `<span class="wd-bar"><i style="width:${Math.max(4, Math.min(100, Math.round(v / max * 100)))}%"></i></span>`;
  return `<div class="wd-head"><span class="wd-cat">${esc(cat)}</span><h2>${esc(w.name)}<small>${esc(w.en || '')}</small></h2></div>
    <img class="wd-img" id="collect-weapon-img" src="${weaponIconPath(w.id)}" alt="${esc(w.name)}" draggable="false">
    <div class="wd-price">${w.price ? `<img src="assets/ui/currency/vp.png" alt="">${w.price} 点券` : '默认装备 · 免费'}</div>
    <div class="wd-rows">
      <div><small>伤害（10m / 30m）</small><b>${ranges.length > 1 ? `${r0.head}/${r0.body} → ${r1.head}/${r1.body}` : `${r0.head} / ${r0.body} / ${r0.leg}`}</b><span>爆头 / 身体${ranges.length > 1 ? '（远距衰减）' : ' / 腿部'}</span></div>
      <div><small>射速</small><b>${w.rpm || '—'} 发/秒</b>${stat(w.rpm || 0, 20)}</div>
      <div><small>弹匣容量</small><b>${w.mag || '—'} 发</b>${stat(w.mag || 0, 100)}</div>
      <div><small>移动速度 / 穿透</small><b>${w.moveSpeed ? Number(w.moveSpeed).toFixed(2) + ' m/s' : '—'}${w.penetration ? ' · 穿透 ' + w.penetration : ''}</b></div>
    </div>`;
}

function weaponsTabHTML(state) {
  const cat = state.collectionWeaponCat || 'all';
  const list = WEAPONS.filter(w => cat === 'all' || w.category === cat);
  const selId = state.collectionWeapon && WEAPONS.some(w => w.id === state.collectionWeapon) ? state.collectionWeapon : (list[0]?.id || WEAPONS[0]?.id);
  const sel = WEAPONS.find(w => w.id === selId) || list[0] || WEAPONS[0];
  const cats = CATS.map(([id, name]) => `<button data-wcat="${id}" class="${cat === id ? 'on' : ''}" id="wcat-${id}"><span>${name}</span><small>${WEAPONS.filter(w => id === 'all' || w.category === id).length}</small></button>`).join('');
  const tiles = list.map(w => `<button class="wcol-tile ${w.id === sel.id ? 'on' : ''}" data-weapon-id="${w.id}" id="wcol-${w.id}">
    <img class="wcol-img" src="${weaponIconPath(w.id)}" alt="${esc(w.name)}" loading="lazy" draggable="false"><span class="wcol-name">${esc(w.name)}</span><small>${esc((w.en || '').toUpperCase())}</small>
  </button>`).join('');
  return `<div class="wcol-stage" id="collection-weapons">
    <aside class="wcol-cats" id="wcol-cats">${cats}</aside>
    <div class="wcol-grid scroll" id="wcol-grid">${tiles}</div>
    <aside class="wcol-detail" id="weapon-detail">${weaponDetailHTML(sel)}</aside>
  </div>`;
}

export function collectionScreenHTML(save, state) {
  const tab = state.collectionTab === 'weapons' ? 'weapons' : 'agents';
  return `<div class="c2-screen col-screen">
    ${topBar(save, tab)}
    <div class="col-body" id="collection-body">${tab === 'agents' ? agentTabHTML(save, state) : weaponsTabHTML(state)}</div>
  </div>`;
}
