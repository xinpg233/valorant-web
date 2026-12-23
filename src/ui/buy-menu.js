// S8 购买菜单 UI：尽量照搬国服 2026 购买界面
// 左：五栏商品（佩枪 / 冲锋枪·霰弹枪 / 步枪·机枪 / 狙击枪 / 防护），卡片为「图标居中 + 价格/名称右下」原版样式
// 右：官方详情面板（名称 | 类别 → 主射击 + 模式/穿透 → 6 项属性条 → 人体部位伤害表 → 辅助射击）
// 仅使用原皮模型渲染出的白色剪影图标（assets/icons/weapons/*.png），不含任何皮肤内容。
// 机制：仅购买阶段 + 己方购买区可购买；已拥有显示「已有」；当回合买错可原价退款（右键 / 退款按钮）；
//      资金不足置灰；双击卡片快速购买；B 关闭（由外部场景绑定）；Esc 关闭。
import { ARMORS, getWeapon } from '../data/weapons.js?v=26236046';
import { BUY_COLUMNS } from '../core/economy.js?v=5a14a8b6';
import { getOfficialGun } from '../data/official-guns.js?v=c8763a89';
import { getAgent } from '../data/agents.js?v=8873bf1a';
import { describeSkill, SLOT_INFO } from '../agents/skills.js?v=62f89386';
import { skillIconURL } from './skill-icons.js?v=0b769f2c';
import { agentIconPath } from './agent-portraits.js?v=af888040';

const FIRE_LABEL = { semi: '半自动', auto: '全自动', melee: '近战' };

const ICON = {
  shieldLight: `<svg viewBox="0 0 48 56" class="bshield-svg"><path d="M24 3 43 10v16c0 12-8 21-19 27C13 47 5 38 5 26V10z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M24 13l9 4v9c0 6-4 11-9 14-5-3-9-8-9-14v-9z" fill="currentColor" opacity=".28"/><path d="M24 18l-7 7h14z" fill="currentColor"/></svg>`,
  shieldHeavy: `<svg viewBox="0 0 48 56" class="bshield-svg"><path d="M24 3 43 10v16c0 12-8 21-19 27C13 47 5 38 5 26V10z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M24 8l14 5v13c0 10-6 17-14 22-8-5-14-12-14-22V13z" fill="currentColor" opacity=".3"/><path d="M24 14l11 4v8c0 7-4 12-11 16-7-4-11-9-11-16v-8z" fill="currentColor"/><path d="M20 24l4 4 7-8" fill="none" stroke="#0c171f" stroke-width="2.6" stroke-linecap="square"/></svg>`,
  shieldRegen: `<svg viewBox="0 0 48 56" class="bshield-svg"><path d="M24 3 43 10v16c0 12-8 21-19 27C13 47 5 38 5 26V10z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M24 9l13 5v13c0 9-5 16-13 21-8-5-13-12-13-21V14z" fill="currentColor" opacity=".18"/><path d="M31 24a8 8 0 1 1-3.2-6.4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/><path d="M27 12.5l5 5.5-6.5 2z" fill="currentColor"/><circle cx="24" cy="26" r="3" fill="currentColor"/></svg>`,
  coin: `<svg viewBox="0 0 24 24"><path d="M12 2l8 4v8c0 4-3.4 6.8-8 8-4.6-1.2-8-4-8-8V6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v10M8.5 10.2h7M8.5 13.8h7" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>`,
  fire: `<svg viewBox="0 0 16 16"><path d="M1.5 4h2v8h-2zM4.8 4h2v8h-2zM8.1 4h2v8h-2zM11.4 4h2v8h-2z" fill="currentColor"/></svg>`,
  pierce: `<svg viewBox="0 0 16 16"><path d="M1 8h9M7 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/><path d="M12 2.5v11" stroke="currentColor" stroke-width="1.7"/></svg>`,
  armorMini: `<svg viewBox="0 0 16 16"><path d="M8 1.5 13.5 4v4.2c0 3.2-2.3 5.6-5.5 6.8-3.2-1.2-5.5-3.6-5.5-6.8V4z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.2 11.2 5.6v2.7c0 2-1.4 3.5-3.2 4.3-1.8-.8-3.2-2.3-3.2-4.3V5.6z" fill="currentColor" opacity=".35"/></svg>`,
};

const priceTxt = (p) => p > 0 ? `¤ ${p.toLocaleString('en-US')}` : '免费';
const fmtNum = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : String(Number(Number(n).toFixed(3))));
const clampPct = (v) => Math.max(0.05, Math.min(1, v)) * 100;
const normPct = (v, min, max) => clampPct((v - min) / (max - min));
const invPct = (v, min, max) => clampPct(1 - (v - min) / (max - min));
const numOf = (v, fallback = 0) => {
  const m = String(v ?? '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : fallback;
};

// 人体部位伤害表用的小人图（官方面板同款：圆环 + 白色人形 + 三条部位引线）
const FIGURE_SVG = `<svg class="bd-figure-svg" viewBox="0 0 128 118" aria-hidden="true">
  <g transform="translate(40 59) scale(1.15) translate(-40 -59)">
    <circle cx="40" cy="59" r="37" fill="none" stroke="rgba(224,231,227,.22)" stroke-width="1"/>
    <path d="M8 59a32 32 0 0 1 11-24M72 59a32 32 0 0 1-11 24" fill="none" stroke="rgba(224,231,227,.26)" stroke-width="1"/>
    <path d="M7 59l7-6v12zM73 59l-7-6v12z" fill="rgba(224,231,227,.34)"/>
    <g fill="#f1f3ed">
      <circle cx="40" cy="25" r="7.2"/>
      <path d="M33 35 Q40 31 47 35 L50 40 L49 52 L46 57 L50 64 L51 72 L51 80 L53 93 Q53 97 49 97 L46 97 Q44 97 44 94 L42 73 L38 73 L36 94 Q36 97 34 97 L31 97 Q27 97 27 93 L29 80 L29 72 L30 64 L34 57 L31 52 L30 40 Z"/>
      <path d="M34 35 Q29 36 28 41 L25 58 Q25 64 29 65 Q32 65 33 60 L37 45 Z"/>
      <path d="M46 35 Q51 36 52 41 L55 58 Q55 64 51 65 Q48 65 47 60 L43 45 Z"/>
    </g>
  </g>
  <g stroke="rgba(224,231,227,.42)" stroke-width="1">
    <path d="M64 30H124"/><path d="M64 57H124"/><path d="M64 86H124"/>
  </g>
</svg>`;

// 辅助射击（右键）信息，按项目已实现规则 + 国服展示格式
function auxInfo(w) {
  if (w.id === 'classic') return { title: '霰弹枪', lines: [['弹丸计数', '3'], ['射速', '2.22 点射/秒']] };
  if (w.id === 'stinger') return { title: '连发', lines: [['弹丸计数', '4'], ['射速', `${fmtNum(w.rpm)} 点射/秒`]] };
  if (w.id === 'bulldog') return { title: '连发', lines: [['弹丸计数', '3'], ['射速', `${fmtNum(w.rpm)} 点射/秒`], ['解锁方式', '开镜后可用']] };
  if (w.category === 'sidearm') return null;
  if (w.scope) {
    const lines = [['放大倍率', `${fmtNum(w.adsZoom)} 倍`]];
    if (w.adsZoomAlt) lines.push(['可切换倍率', `${fmtNum(w.adsZoomAlt)} 倍`]);
    lines.push(['开镜首发偏差', fmtNum(w.firstShotAds)]);
    return { title: '开镜', lines };
  }
  if (w.adsZoom) return { title: '开镜', lines: [['放大倍率', `${fmtNum(w.adsZoom)} 倍`], ['开镜首发偏差', fmtNum(w.firstShotAds)]] };
  return null;
}

export function createBuyMenu(opts = {}) {
  const economy = opts.economy;
  const playerId = opts.playerId || 't0_p1';
  const onChange = opts.onChange || (() => {});
  const container = opts.container || document.body;

  let isOpen = false;
  let agentId = opts.agentId || 'sage';
  const playerName = opts.playerName || '你不许虾丸';
  let builtAgent = null;
  const skillCards = new Map();
  let selectedId = opts.defaultSelected || 'vandal';
  let focusId = selectedId;
  let ctx = { phase: 'buy', timer: 30, round: 1, inBuyZone: true, score: [0, 0], match: null };

  const root = document.createElement('div');
  root.id = 'buy-screen';
  root.className = 'buy-screen';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '购买菜单');
  root.innerHTML = `
    <div class="buy-backdrop"></div>
    <div class="buy-frame">
      <header class="buy-top">
        <div class="buy-scorebar">
          <div class="bs-side bs-left">
            <span class="bs-emblem"><svg viewBox="0 0 24 24"><path d="M12 2l8 5v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V7z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 6.5l4.5 3v4c0 2.8-1.9 4.5-4.5 5.4-2.6-.9-4.5-2.6-4.5-5.4v-4z" fill="currentColor" opacity=".5"/></svg></span>
            <span class="bs-bar"></span>
            <span class="bs-portrait"><img src="./assets/ui/agent_portrait_cn.png" alt=""></span>
            <b class="bs-score" id="bs-score-l">0</b>
          </div>
          <div class="bs-timerwrap"><b id="buy-timer">0:30</b></div>
          <div class="bs-side bs-right">
            <b class="bs-score" id="bs-score-r">0</b>
            <span class="bs-bar"></span>
            <span class="bs-emblem"><svg viewBox="0 0 24 24"><path d="M12 2l8 5v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V7z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 6.5l4.5 3v4c0 2.8-1.9 4.5-4.5 5.4-2.6-.9-4.5-2.6-4.5-5.4v-4z" fill="currentColor" opacity=".5"/></svg></span>
          </div>
        </div>
        <button type="button" class="buy-close" id="buy-close-btn" aria-label="关闭购买菜单">✕</button>
        <div class="buy-zone" id="buy-zone-state"><i></i>己方购买区</div>
        <div class="buy-round" id="buy-round-label" hidden>第 1 回合 · 进攻方</div>
      </header>
      <main class="buy-main">
        <aside class="buy-player" id="buy-player">
          <div class="bp-card">
            <div class="bp-avatar"><img id="bp-avatar-img" src="./assets/ui/agent_portrait_cn.png" alt="贤者"></div>
            <div class="bp-info">
              <div class="bp-name" id="bp-name">你不许虾丸</div>
              <div class="bp-loadout">
                <span class="bp-shield" id="bp-shield" title="护甲"><svg viewBox="0 0 40 46"><path d="M20 3 35 9v13c0 9-6 16-15 21C11 38 5 31 5 22V9z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></span>
                <span class="bp-sidearm"><img id="bp-sidearm-img" src="./assets/icons/weapons/classic.png" alt="" draggable="false"></span>
              </div>
              <div class="bp-credits"><i>¤</i><b id="buy-credits">800</b></div>
            </div>
          </div>
          <div class="bp-next"><span>下回合最少:</span><span class="bp-next-val"><b id="buy-next-min">¤ 2,700</b><i class="bp-coin-gold"></i></span></div>
          <div class="bp-suggest">
            <button type="button" data-suggest="buy" class="on">建议购买</button>
            <button type="button" data-suggest="rich">我手头宽裕</button>
            <button type="button" data-suggest="save">建议存钱</button>
          </div>
          <div class="bp-rule"><i></i></div>
        </aside>
        <section class="buy-center">
          <div class="buy-columns" id="buy-columns"></div>
          <div class="buy-skills" id="buy-skills">
            <div class="buy-skills-head"><span>技能</span></div>
            <div class="buy-skills-row" id="buy-skills-row"></div>
          </div>
        </section>
        <aside class="buy-detail" id="buy-detail"></aside>
      </main>
      <footer class="buy-foot">
        <span class="buy-tips"><b>TIPS:</b> 当你的经济富余时，满足队友的枪械需求，能对团队战斗力起到很大帮助</span>
        <span class="buy-msg" id="buy-msg"></span>
      </footer>
    </div>
  `;
  container.appendChild(root);

  const columnsEl = root.querySelector('#buy-columns');
  const detailEl = root.querySelector('#buy-detail');
  const creditsEl = root.querySelector('#buy-credits');
  const roundEl = root.querySelector('#buy-round-label');
  const timerEl = root.querySelector('#buy-timer');
  const zoneEl = root.querySelector('#buy-zone-state');
  const msgEl = root.querySelector('#buy-msg');
  const nextMinEl = root.querySelector('#buy-next-min');
  const sidearmImgEl = root.querySelector('#bp-sidearm-img');
  const shieldEl = root.querySelector('#bp-shield');
  const scoreLEl = root.querySelector('#bs-score-l');
  const scoreREl = root.querySelector('#bs-score-r');
  const closeBtn = root.querySelector('#buy-close-btn');
  const skillsRowEl = root.querySelector('#buy-skills-row');
  const nameEl = root.querySelector('#bp-name');
  const avatarImgEl = root.querySelector('#bp-avatar-img');

  const cards = new Map(); // id -> element
  let lastDetailSig = '';

  function itemSlot(id) {
    const w = getWeapon(id);
    if (w) return w.category === 'sidearm' ? 'sidearm' : 'primary';
    return 'armor';
  }
  function getPlayer() { return economy ? economy.getPlayer(playerId) : null; }

  function armorSvg(id) {
    return id === 'light' ? ICON.shieldLight : id === 'heavy' ? ICON.shieldHeavy : ICON.shieldRegen;
  }

  function buildColumns() {
    let html = '';
    for (const col of BUY_COLUMNS) {
      if (col.id === 'armor') {
        html += `<section class="buy-col buy-col-armor" data-col="armor">
          <div class="buy-col-head"><b>${col.title}</b></div>
          <div class="buy-col-body">`;
        for (const id of col.groups[0].ids) {
          const a = ARMORS.find(x => x.id === id);
          html += armorCardHtml(a);
        }
        html += `</div></section>`;
        continue;
      }
      const hasSub = col.groups.length > 1;
      html += `<section class="buy-col buy-col-${col.id}" data-col="${col.id}">
        <div class="buy-col-head"><b>${col.title}</b></div>
        <div class="buy-col-body${hasSub ? ' has-sub' : ''}">`;
      col.groups.forEach((g, gi) => {
        const cardsHtml = g.ids.map(id => { const w = getWeapon(id); return w ? cardHtml(w) : ''; }).join('');
        if (gi === 0) {
          html += `<div class="buy-group buy-group-main">${cardsHtml}</div>`;
        } else {
          html += `<div class="buy-group-head"><span>${g.title}</span></div><div class="buy-group buy-group-sub">${cardsHtml}</div>`;
        }
      });
      html += `</div></section>`;
    }
    columnsEl.innerHTML = html;
    cards.clear();
    for (const el of columnsEl.querySelectorAll('[data-item]')) {
      const id = el.dataset.item;
      cards.set(id, el);
      el.addEventListener('click', () => { focusId = id; selectedId = id; refresh(); });
      el.addEventListener('dblclick', (e) => { e.preventDefault(); focusId = selectedId = id; tryBuy(id); });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); focusId = id; tryRefund(id); });
    }
  }

  function cardHtml(w) {
    return `<button type="button" class="buy-card" data-item="${w.id}" data-slot="${itemSlot(w.id)}">
      <span class="card-ico"><img src="./assets/icons/weapons/${w.id}.png" alt="${w.name}" draggable="false"></span>
      <span class="card-meta">
        <span class="card-price">${priceTxt(w.price)}</span>
        <span class="card-badge"></span>
        <b class="card-name">${w.name}</b>
      </span>
    </button>`;
  }

  function armorCardHtml(a) {
    return `<button type="button" class="buy-armor-card" data-item="${a.id}" data-slot="armor">
      <span class="barmor-ico">${armorSvg(a.id)}</span>
      <span class="card-meta">
        <span class="barmor-price">${priceTxt(a.price)}</span>
        <span class="card-badge"></span>
        <b class="barmor-name">${a.name}</b>
      </span>
    </button>`;
  }
  buildColumns();

  function skillSlotOf(id) { const m = /^skill:([cqe])$/.exec(String(id || '')); return m ? m[1] : null; }
  function currentAgent() { return getAgent(agentId) || getAgent('sage'); }
  function skillDef(slot) { const ag = currentAgent(); return ag && ag.skills ? ag.skills[slot] : null; }

  function buildSkills(force = false) {
    if (!force && builtAgent === agentId) return;
    builtAgent = agentId;
    const ag = currentAgent();
    const p = getPlayer();
    // 玩家卡：特工名 / 官方特工头像（assets/agents/{id}_icon.png；加载失败时回退色块首字）
    if (nameEl) nameEl.textContent = playerName;
    if (avatarImgEl) {
      const av = avatarImgEl.parentElement;
      const col = (v) => '#' + Number(v || 0x6b8f8a).toString(16).padStart(6, '0');
      const showMono = () => {
        avatarImgEl.style.display = 'none';
        if (av) {
          av.classList.add('mono');
          av.style.background = `radial-gradient(circle at 38% 30%, ${col(ag.colors.accent)}, ${col(ag.colors.top)} 62%, #10161b)`;
          av.dataset.initial = ag.name.slice(0, 1);
        }
      };
      if (av) { av.classList.remove('mono'); av.style.background = ''; }
      avatarImgEl.onerror = showMono;
      avatarImgEl.src = agentIconPath(ag.id); avatarImgEl.style.display = ''; avatarImgEl.alt = ag.name;
    }
    skillCards.clear();
    skillsRowEl.innerHTML = '';
    for (const slot of ['c', 'q', 'e']) {
      const def = ag.skills[slot];
      if (!def) continue;
      const id = 'skill:' + slot;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'buy-skill-slot' + (slot === 'e' ? ' teal' : '');
      btn.dataset.item = id;
      btn.dataset.slot = id;
      btn.dataset.skill = slot;
      const icon = skillIconURL(ag.id, slot, def.type, { width: 128, height: 96, color: '#eef2ec', accent: slot === 'e' ? '#7ff0dc' : '#bcd8d0' });
      btn.innerHTML = `<img class="skill-glyph-img" src="${icon}" alt="${def.name}" draggable="false">
        <span class="skill-slot-key">${SLOT_INFO[slot].key}</span>
        <span class="skill-slot-meta">
          <b class="skill-slot-name">${def.name}</b>
          <span class="skill-slot-price">${def.cost > 0 ? priceTxt(def.cost) : '免费'}</span>
        </span>
        <span class="skill-slot-count"></span>`;
      btn.title = `${SLOT_INFO[slot].key} · ${def.name} · ${describeSkill(def.type, def)}`;
      btn.addEventListener('click', () => { focusId = id; selectedId = id; refresh(); });
      btn.addEventListener('dblclick', (e) => { e.preventDefault(); focusId = selectedId = id; if (def.cost > 0) tryBuy(id); });
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); focusId = id; tryRefund(id); });
      skillsRowEl.appendChild(btn);
      skillCards.set(slot, { el: btn, def, id });
    }
    void p;
  }

  function currentItem() {
    const skSlot = skillSlotOf(focusId);
    if (skSlot) {
      const def = skillDef(skSlot);
      if (!def) return null;
      return { kind: 'skill', data: def, price: def.cost || 0, id: 'skill:' + skSlot, skillSlot: skSlot, maxCharges: def.charges || 1 };
    }
    const w = getWeapon(focusId);
    if (w && w.id !== 'knife') return { kind: 'weapon', data: w, price: w.price, id: w.id };
    const a = ARMORS.find(x => x.id === focusId);
    if (a) return { kind: 'armor', data: a, price: a.price, id: a.id };
    return null;
  }

  function ownedState(id) {
    const p = getPlayer(); if (!p) return { owned: false, refundable: false };
    const skSlot = skillSlotOf(id);
    if (skSlot) {
      const def = skillDef(skSlot);
      const charges = (p.skills && p.skills[skSlot]) || 0;
      const maxCharges = (def && def.charges) || 1;
      const list = economy.getPurchases ? economy.getPurchases(playerId) : (p.purchases || []);
      return { owned: charges > 0, refundable: list.some(r => r.id === id), charges, maxCharges };
    }
    const w = getWeapon(id);
    let owned;
    if (w) owned = w.category === 'sidearm' ? p.weapons.sidearm === id : p.weapons.primary === id;
    else {
      const a = ARMORS.find(x => x.id === id);
      owned = !!(a && p.armor.type === id);
    }
    const list = economy.getPurchases ? economy.getPurchases(playerId) : (p.purchases || []);
    const refundable = list.some(r => r.id === id);
    return { owned, refundable };
  }

  function statTile(label, value, unit, pct) {
    const w = Math.max(5, Math.min(100, Math.round(pct)));
    const longCls = String(value).length > 5 ? ' class="long"' : '';
    return `<div class="bd-stat">
      <span class="bd-stat-label"><em>${label}</em></span>
      <div class="bd-stat-box">
        <div class="bd-stat-val"><b${longCls}>${value}</b>${unit ? `<span>${unit}</span>` : ''}</div>
        <div class="bd-stat-bar"><i style="width:${w}%"></i></div>
      </div>
    </div>`;
  }

  function renderSkillDetail(item, p) {
    const def = item.data, slot = item.skillSlot;
    const { owned, refundable, charges, maxCharges } = ownedState(item.id);
    const inBuy = ctx.phase === 'buy';
    const canZone = ctx.inBuyZone !== false;
    const ag = currentAgent();
    const icon = skillIconURL(ag.id, slot, def.type, { width: 192, height: 144, color: '#eef2ec', accent: slot === 'e' ? '#7ff0dc' : '#c8ddd6' });
    const price = def.cost || 0;
    let actionHtml = '';
    if (price <= 0) {
      actionHtml = `<button type="button" class="buy-action owned" disabled>招牌技能 · 每回合自动充满</button>`;
    } else if (charges >= maxCharges) {
      actionHtml = refundable
        ? `<button type="button" class="buy-action refund" data-act="refund">退款 · +¤ ${price.toLocaleString('en-US')}</button>`
        : `<button type="button" class="buy-action owned" disabled>本回合已买满</button>`;
    } else {
      const affordable = p && p.credits >= price;
      const disabled = !inBuy || !canZone || !affordable;
      const label = !inBuy ? '购买阶段已结束' : !canZone ? '不在购买区' : !affordable ? `信用点不足 · 还差 ¤ ${(price - p.credits).toLocaleString('en-US')}` : `购买 · ${priceTxt(price)}`;
      actionHtml = `<button type="button" class="buy-action ${disabled ? 'disabled' : ''}" data-act="buy" ${disabled ? 'disabled' : ''}>${label}</button>`;
    }
    detailEl.innerHTML = `
      <div class="bd-head">
        <div class="bd-titlebar">
          <div class="bd-title"><b>${def.name}</b><i>|</i><span class="bd-cat">${SLOT_INFO[slot].label} · ${ag.name}</span></div>
          ${owned ? '<em class="bd-owned">已有</em>' : ''}
        </div>
        <div class="bd-subbar">
          <span class="bd-firelead">技能</span>
          <span class="bd-tags"><span class="bd-tag">${SLOT_INFO[slot].key} 键</span><span class="bd-tag">${def.type}</span></span>
        </div>
      </div>
      <div class="bd-body skill-detail-body">
        <div class="skill-detail-ico"><img src="${icon}" alt="${def.name}"></div>
        <div class="skill-detail-desc">${describeSkill(def.type, def)}</div>
        <div class="skill-detail-rows">
          <div><span>购买价格</span><b>${priceTxt(price)}</b></div>
          <div><span>每回合充能上限</span><b>${maxCharges}</b></div>
          <div><span>本回合已拥有</span><b>${charges}/${maxCharges}</b></div>
          <div><span>使用方式</span><b>${SLOT_INFO[slot].hint}</b></div>
        </div>
      </div>
      <div class="bd-actions">${actionHtml}<div class="bd-hint">${price <= 0 ? '招牌技能每回合自动补满，无需购买' : (refundable ? '本回合购买，可在购买阶段原价退款' : '购买后本回合内可原价退款；回合结束未使用充能清空')}</div></div>
    `;
    const act = detailEl.querySelector('[data-act]');
    if (act && !act.disabled) act.addEventListener('click', () => {
      if (act.dataset.act === 'refund') tryRefund(item.id); else tryBuy(item.id);
    });
  }

  function renderDetail() {
    const item = currentItem();
    if (!item) { detailEl.innerHTML = ''; return; }
    const p = getPlayer();
    if (item.kind === 'skill') { renderSkillDetail(item, p); return; }
    const { owned, refundable } = ownedState(item.id);
    const inBuy = ctx.phase === 'buy';
    const canZone = ctx.inBuyZone !== false;
    let detailHtml = '';

    if (item.kind === 'weapon') {
      const w = item.data;
      const og = getOfficialGun(w.id);
      const typeName = og?.type_name || (w.category === 'sidearm' ? '佩枪' : w.category === 'smg' ? '冲锋枪' : w.category === 'shotgun' ? '霰弹枪' : w.category === 'rifle' ? '步枪' : w.category === 'sniper' ? '狙击枪' : '机枪');
      const fireLabel = og?.main_firing_mode || FIRE_LABEL[w.fireMode] || w.fireMode;
      const penLabel = og?.penetration_name || w.penetration || '中';
      const moveSpeed = String(og?.moving_speed ?? w.moveSpeed);
      const equipSpeed = String(og?.equipping_speed ?? w.equip);
      const reloadRaw = String(og?.loading_speed ?? w.reload).replace(/\s+/g, ' ').trim();
      const reloadVal = reloadRaw.split(' ')[0];
      const fireRate = String(og?.firing_speed ?? fmtNum(w.rpm));
      const mag = String(og?.cli_size ?? w.mag);
      const traj = String(og?.trajectory_deflection ?? fmtNum(w.firstShotHip));
      const supTraj = String(og?.sup_trajectory_deflection ?? fmtNum(w.firstShotAds));
      const isSidearm = w.category === 'sidearm';
      const spreadVal = (isSidearm || traj === supTraj) ? traj : `${traj}/${supTraj}`;

      const statsHtml = [
        statTile('奔跑速度', moveSpeed, '米/秒', normPct(numOf(moveSpeed), 4.8, 5.75)),
        statTile('装备时间', equipSpeed, '秒', invPct(numOf(equipSpeed), 0.65, 1.65)),
        statTile('换弹', reloadVal, '秒', invPct(numOf(reloadVal), 1.2, 3.2)),
        statTile('弹匣', mag, '发', normPct(numOf(mag), 0, 24)),
        statTile('射速', fireRate, '发/秒', normPct(numOf(fireRate), 0, 10)),
        statTile('首发偏差', spreadVal, '° 腰/镜', invPct(numOf(traj), 0, 5)),
      ].join('');

      // 伤害表：照搬国服官网分段（-- 视为 0至50米）
      let ranges = [];
      if (og && Array.isArray(og.damage) && og.damage.length) {
        ranges = og.damage.map(d => ({
          label: (!d.distance || d.distance === '--') ? '0至50米' : String(d.distance).replace('-', '至'),
          head: d.head, body: d.body, leg: d.leg,
        }));
      } else if (w.ranges && w.ranges.length) {
        let prev = 0;
        ranges = w.ranges.map(r => { const lbl = `${prev}至${r.max}米`; prev = r.max; return { label: lbl, head: r.head, body: r.body, leg: r.leg }; });
      }
      let dmgHtml = '';
      if (ranges.length) {
        const cols = `repeat(${ranges.length}, minmax(0, 1fr))`;
        const headRow = ranges.map(r => `<span>${r.label}</span>`).join('');
        const row = (key) => `<div class="bd-dmg-row">${ranges.map(r => `<b>${r[key]}</b>`).join('')}</div>`;
        dmgHtml = `<div class="bd-dmg">
          <div class="bd-dmg-head"><span>伤害</span><div class="bd-dmg-ranges" style="grid-template-columns:${cols}">${headRow}</div></div>
          <div class="bd-dmg-content">
            <div class="bd-figure">${FIGURE_SVG}</div>
            <div class="bd-dmg-table" style="grid-template-columns:${cols}">
              ${row('head')}${row('body')}${row('leg')}
            </div>
          </div>
        </div>`;
      }

      const aux = auxInfo(w);
      const auxHtml = aux ? `<div class="bd-aux">
        <div class="bd-aux-head">辅助射击 <i>|</i> <span>${aux.title}</span></div>
        ${aux.lines.map(([k, v]) => `<div class="bd-aux-line"><i>≫</i><span>${k}: ${v}</span></div>`).join('')}
      </div>` : '';

      detailHtml = `
        <div class="bd-head">
          <div class="bd-titlebar">
            <div class="bd-title"><b>${w.name}</b><i>|</i><span class="bd-cat">${typeName}</span></div>
            ${owned ? '<em class="bd-owned">已有</em>' : ''}
          </div>
          <div class="bd-subbar">
            <span class="bd-firelead">主射击</span>
            <span class="bd-tags"><span class="bd-tag">${ICON.fire}${fireLabel}</span><span class="bd-tag">${ICON.pierce}${penLabel}</span></span>
          </div>
        </div>
        <div class="bd-body">
          <div class="bd-stats">${statsHtml}</div>
          ${dmgHtml}
          ${auxHtml}
        </div>`;
    } else {
      const a = item.data;
      const cur = p && p.armor.type === a.id ? Math.round(p.armor.points) : 0;
      const curTxt = p && p.armor.type === a.id ? `${cur}/${a.shield}` : `—/${a.shield}`;
      const statsHtml = [
        statTile('护甲值', `+${a.shield}`, '点', normPct(a.shield, 0, 50)),
        statTile('伤害吸收', '66', '%', clampPct(0.66)),
        statTile('当前护甲', curTxt, '点', cur > 0 ? clampPct(cur / a.shield) : 0.05),
        statTile('恢复方式', a.regen ? '脱战恢复' : '不恢复', a.regen ? '' : '', a.regen ? 1 : 0.22),
      ].join('');
      const armorLines = [
        '吸收 66% 所受伤害，受击时优先扣除护甲',
        '存活时剩余护甲保留至下一回合',
        '阵亡后护甲清空',
        ...(a.regen
          ? ['脱战 7 秒后每秒恢复 12 点', '恢复上限 25 点']
          : ['可在购买阶段重新购买补满']),
      ];
      detailHtml = `
        <div class="bd-head">
          <div class="bd-titlebar">
            <div class="bd-title"><b>${a.name}</b><i>|</i><span class="bd-cat">防护</span></div>
            ${owned ? '<em class="bd-owned">已有</em>' : ''}
          </div>
          <div class="bd-subbar">
            <span class="bd-firelead">防护装备</span>
            <span class="bd-tags"><span class="bd-tag">${ICON.armorMini}护甲</span><span class="bd-tag">${ICON.fire}吸收 66%</span></span>
          </div>
        </div>
        <div class="bd-body">
          <div class="bd-stats bd-stats-armor">${statsHtml}</div>
          <div class="bd-aux">
            <div class="bd-aux-head">防护说明</div>
            ${armorLines.map(l => `<div class="bd-aux-line"><i>≫</i><span>${l}</span></div>`).join('')}
          </div>
        </div>`;
    }

    let actionHtml = '';
    if (owned && item.kind === 'weapon') {
      actionHtml = refundable
        ? `<button type="button" class="buy-action refund" data-act="refund">退款 · +¤ ${item.price.toLocaleString('en-US')}</button>`
        : `<button type="button" class="buy-action owned" disabled>已拥有</button>`;
    } else if (owned && item.kind === 'armor') {
      const partial = p && p.armor.points < p.armor.max;
      if (refundable) actionHtml = `<button type="button" class="buy-action refund" data-act="refund">退款 · +¤ ${item.price.toLocaleString('en-US')}</button>`;
      else if (partial) actionHtml = `<button type="button" class="buy-action" data-act="buy">补满护甲 · ${priceTxt(item.price)}</button>`;
      else actionHtml = `<button type="button" class="buy-action owned" disabled>已拥有</button>`;
    } else {
      const affordable = p && p.credits >= item.price;
      const disabled = !inBuy || !canZone || !affordable;
      const label = !inBuy ? '购买阶段已结束' : !canZone ? '不在购买区' : !affordable ? `信用点不足 · 还差 ¤ ${(item.price - p.credits).toLocaleString('en-US')}` : `购买 · ${priceTxt(item.price)}`;
      actionHtml = `<button type="button" class="buy-action ${disabled ? 'disabled' : ''}" data-act="buy" ${disabled ? 'disabled' : ''}>${label}</button>`;
    }

    detailEl.innerHTML = `${detailHtml}
      <div class="bd-actions">${actionHtml}<div class="bd-hint">${refundable ? '本回合购买，可在购买阶段原价退款' : '购买后本回合内可原价退款'}</div></div>
    `;
    const act = detailEl.querySelector('[data-act]');
    if (act && !act.disabled) act.addEventListener('click', () => {
      if (act.dataset.act === 'refund') tryRefund(item.id); else tryBuy(item.id);
    });
  }

  function flashMsg(text, tone = 'warn') {
    msgEl.textContent = text;
    msgEl.className = 'buy-msg show ' + tone;
    clearTimeout(flashMsg._t);
    flashMsg._t = setTimeout(() => msgEl.classList.remove('show'), 1800);
  }

  const REASON = {
    not_buy_phase: '仅购买阶段可以购买', outside_buy_zone: '请回到己方购买区后再购买', no_credits: '信用点不足',
    already_owned: '已拥有该装备', dead: '阵亡状态无法购买', not_purchased_this_round: '仅本回合购买的装备可退款', max_charges: '该技能已买满本回合充能', no_item: '该技能不可购买',
  };

  function tryBuy(id) {
    if (!economy) return { ok: false };
    const res = economy.buy(playerId, id, { inBuyZone: ctx.inBuyZone !== false });
    if (!res.ok) { flashMsg(REASON[res.reason] || '无法购买', 'warn'); refresh(); return res; }
    const sk = skillSlotOf(id); const sdef = sk ? skillDef(sk) : null; flashMsg(`已购买 ${getWeapon(id)?.name || ARMORS.find(a => a.id === id)?.name || (sdef && sdef.name) || id}`, 'ok');
    selectedId = focusId = id;
    onChange({ type: 'buy', id, res });
    refresh();
    return res;
  }

  function tryRefund(id) {
    if (!economy) return { ok: false };
    const res = economy.refund(playerId, id || focusId, { inBuyZone: ctx.inBuyZone !== false });
    if (!res.ok) { flashMsg(REASON[res.reason] || '无法退款', 'warn'); refresh(); return res; }
    flashMsg(`已退款 +¤ ${res.amount.toLocaleString('en-US')}`, 'ok');
    onChange({ type: 'refund', id: res.refunded, res });
    refresh();
    return res;
  }

  function refresh() {
    buildSkills();
    const p = getPlayer();
    if (!p) return;
    creditsEl.textContent = Math.round(p.credits).toLocaleString('en-US');
    if (nextMinEl) nextMinEl.textContent = `¤ ${Math.round(p.credits + 1900).toLocaleString('en-US')}`;
    if (sidearmImgEl) sidearmImgEl.src = `./assets/icons/weapons/${p.weapons.sidearm || 'classic'}.png`;
    if (shieldEl) shieldEl.classList.toggle('on', !!(p.armor && p.armor.type));
    if (scoreLEl && scoreREl) {
      const sc = Array.isArray(ctx.score) ? ctx.score : [0, 0];
      scoreLEl.textContent = sc[0] ?? 0;
      scoreREl.textContent = sc[1] ?? 0;
    }
    const sideTxt = ctx.sides ? (ctx.sides === 'attack' ? '进攻方' : '防守方') : (ctx.round <= 12 ? '进攻方' : '防守方');
    roundEl.textContent = `第 ${ctx.round} 回合 · ${sideTxt}`;
    const t = Math.max(0, ctx.timer ?? 0);
    timerEl.textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const inBuy = ctx.phase === 'buy';
    zoneEl.className = 'buy-zone ' + (inBuy && ctx.inBuyZone !== false ? 'on' : 'off');
    zoneEl.innerHTML = `<i></i>${inBuy ? (ctx.inBuyZone !== false ? '己方购买区' : '离开购买区 · 无法购买') : '购买阶段已结束'}`;

    for (const [id, el] of cards) {
      const w = getWeapon(id);
      const a = w ? null : ARMORS.find(x => x.id === id);
      const price = w ? w.price : a.price;
      const { owned, refundable } = ownedState(id);
      const afford = p.credits >= price;
      el.classList.toggle('selected', selectedId === id || focusId === id);
      el.classList.toggle('pinned', selectedId === id);
      el.classList.toggle('owned', owned);
      el.classList.toggle('refundable', refundable);
      el.classList.toggle('unaffordable', !owned && !afford);
      const locked = !inBuy || ctx.inBuyZone === false;
      el.classList.toggle('locked', locked);
      el.setAttribute('aria-pressed', selectedId === id ? 'true' : 'false');
      const badge = el.querySelector('.card-badge');
      if (badge) badge.innerHTML = owned ? `<i>${refundable ? '已购' : '已有'}</i>` : '';
      const priceEl = el.querySelector('.card-price') || el.querySelector('.barmor-price');
      if (priceEl && a) priceEl.textContent = priceTxt(price);
      el.title = locked ? '仅购买阶段 / 购买区可购买' : owned ? (refundable ? '右键原价退款' : '已拥有') : (afford ? '左键查看 · 双击购买' : '信用点不足');
    }
    // 底部技能区：充能数量 / 已满 / 免费 / 选中 / 买不起
    const skillState = p.skills || { c: 0, q: 0, e: 0 };
    for (const [slot, sc] of skillCards) {
      const def = sc.def, el = sc.el;
      const charges = skillState[slot] || 0, maxC = def.charges || 1;
      const price = def.cost || 0;
      const afford = price <= 0 || p.credits >= price;
      const locked = !inBuy || ctx.inBuyZone === false;
      el.classList.toggle('selected', selectedId === sc.id || focusId === sc.id);
      el.classList.toggle('pinned', selectedId === sc.id);
      el.classList.toggle('owned', charges > 0 || price <= 0);
      el.classList.toggle('full', charges >= maxC);
      el.classList.toggle('unaffordable', price > 0 && charges < maxC && !afford);
      el.classList.toggle('locked', locked);
      el.setAttribute('aria-pressed', selectedId === sc.id ? 'true' : 'false');
      const cnt = el.querySelector('.skill-slot-count');
      if (cnt) cnt.textContent = price <= 0 ? '免费' : `${charges}/${maxC}`;
      const pr = el.querySelector('.skill-slot-price');
      if (pr) pr.textContent = price <= 0 ? '自动充满' : (charges >= maxC && price > 0 ? '已满' : priceTxt(price));
    }
    const item = currentItem();
    const purchases = economy.getPurchases ? economy.getPurchases(playerId) : (p.purchases || []);
    const detailSig = item ? [focusId, Math.round(p.credits), ctx.phase, ctx.inBuyZone !== false, p.armor.type, Math.round(p.armor.points), purchases.map(r => r.id).join(','), `${skillState.c}/${skillState.q}/${skillState.e}`, ctx.agentId || agentId].join('|') : '';
    if (detailSig !== lastDetailSig) { lastDetailSig = detailSig; renderDetail(); }
  }

  function setContext(next = {}) {
    ctx = { ...ctx, ...next };
    if (ctx.agentId && ctx.agentId !== agentId) { agentId = ctx.agentId; buildSkills(true); }
    if (isOpen) refresh();
  }
  function open() {
    if (isOpen) return;
    isOpen = true;
    root.classList.add('show');
    document.body.classList.add('buy-open');
    selectedId = focusId;
    refresh();
    onChange({ type: 'open' });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('show');
    document.body.classList.remove('buy-open');
    onChange({ type: 'close' });
  }
  function toggle() { if (isOpen) close(); else open(); }

  root.addEventListener('contextmenu', (e) => e.preventDefault());
  if (closeBtn) closeBtn.addEventListener('click', () => close());
  for (const b of root.querySelectorAll('.bp-suggest button')) {
    b.addEventListener('click', () => {
      for (const x of root.querySelectorAll('.bp-suggest button')) x.classList.toggle('on', x === b);
      flashMsg(b.dataset.suggest === 'save' ? '已标记：建议存钱' : b.dataset.suggest === 'rich' ? '已标记：我手头宽裕' : '已标记：建议购买', 'ok');
    });
  }
  // S16.84：Escape 关闭改由宿主统一处理（botmatch / buy-demo）。此前与 botmatch 的 Esc 监听重复，
  // 购买菜单先关掉后同一次 Esc 又落到 botmatch 的暂停逻辑上，买完按 Esc 关商店会直接弹出设置页。
  function dispose() { root.remove(); }

  refresh();

  return {
    root, el: root, open, close, toggle, refresh, setContext, tryBuy, tryRefund, dispose,
    get isOpen() { return isOpen; },
    get selectedId() { return selectedId; },
    setSelected(id) { selectedId = focusId = id; refresh(); },
    setAgent(id) { if (id && id !== agentId) { agentId = id; buildSkills(true); } refresh(); },
    get context() { return { ...ctx }; },
  };
}