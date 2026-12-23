// S16.22 端瓦「生涯」界面：比赛历史 / 特工数据 / 段位，替代原原创面板式生涯页。
// 参考端瓦生涯页：顶部页签、居中段位徽章、模式筛选、带特工头像与地图原画的对局行。
import { AGENTS, ROLES } from '../data/agents.js?v=b450e160';
import { MAPS, mapSplashPath } from '../data/maps.js?v=3dc3b66c';
import { rankProgress, PLACEMENT_MATCHES } from '../core/competitive-rank.js?v=762215c5';
import { rankMeta, rankIconPath, RANKS, RANK_ORDER } from '../data/ranks.js?v=3fe76d5a';
import { agentIconPath } from './agent-portraits.js?v=af888040';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + Number(n).toString(16).padStart(6, '0');
const MODE_NAMES = { competitive: '竞技模式', unrated: '普通模式', swift: '极速模式', tdm: '死斗模式', custom: '自定义' };
const TABS = [['history', '比赛历史'], ['agents', '特工数据'], ['ranks', '段位']];
const FILTERS = [['all', '全部模式'], ['competitive', '竞技模式'], ['unrated', '普通模式'], ['swift', '极速模式'], ['tdm', '死斗模式'], ['custom', '自定义']];

const agentOf = (id) => AGENTS.find(a => a.id === id) || null;
const agentName = (id) => agentOf(id)?.name || id || '—';
const mapOf = (id) => MAPS.find(m => m.id === id) || null;
const fmtDate = (ts) => { if (!ts) return '—'; const d = new Date(ts); const p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const fmtDur = (sec) => { const s = Math.max(0, Math.round(sec || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function topTabs(active) {
  return `<nav class="c2-tabs" id="career-tabs">${TABS.map(([id, label]) => `<button data-ctab="${id}" class="${active === id ? 'on' : ''}" id="ctab-${id}">${label}</button>`).join('')}</nav>`;
}

function rankHero(rp, opts = {}) {
  const pct = rp.placed ? Math.min(100, rp.rr) : Math.round(rp.placementDone / PLACEMENT_MATCHES * 100);
  const sub = rp.placed
    ? (rp.nextName ? `再获得 ${Math.max(0, 100 - rp.rr)} RR 晋级 ${rp.nextName}` : '已达最高段位 · 源能战魂')
    : (rp.placementLeft ? `完成剩余 ${rp.placementLeft} 场竞技对局后定级（当前 ${rp.wins} 胜 / ${rp.placementDone} 场）` : '未定级');
  return `<div class="c2-rankhero ${opts.compact ? 'compact' : ''}">
    <div class="c2-badge" style="--rc:${rp.color}"><img id="career-rank-badge" src="${rp.icon}" alt="${esc(rp.name)}" draggable="false"></div>
    <div class="c2-rankmeta">
      <div class="c2-rank-k">当前段位${rp.placed ? ' · 竞技模式' : ''}</div>
      <div class="c2-rank-name" id="career-rank-name" style="color:${rp.color}">${esc(rp.name)}</div>
      <div class="c2-rank-rr" id="career-rank-rr">${rp.placed ? `${rp.rr} / 100 RR` : `定级赛 ${rp.placementDone} / ${PLACEMENT_MATCHES}`}</div>
      <div class="c2-rankbar"><i style="width:${pct}%;background:${rp.color}"></i></div>
      <div class="c2-rank-sub" id="career-rank-sub">${esc(sub)}</div>
    </div>
  </div>`;
}

function historyTab(save, state) {
  const c = save.career; const rp = rankProgress(c);
  const filter = state.careerMode || 'all';
  const recent = Array.isArray(c.recent) ? c.recent : [];
  const rows = recent.map((r, i) => ({ r, i })).filter(({ r }) => filter === 'all' || (r.mode || 'unrated') === filter);
  const list = rows.length ? rows.map(({ r, i }) => {
    const ag = agentOf(r.agentId); const m = mapOf(r.mapId);
    const kda = `${r.kills || 0} / ${r.deaths || 0} / ${r.headshots || 0}`;
    const s0 = r.score?.team0 ?? 0, s1 = r.score?.team1 ?? 0;
    return `<button class="recent-row c2-match ${r.win ? 'win' : 'lose'}" data-recent-index="${i}" type="button">
      <span class="c2-mres">${r.win ? '胜' : '负'}</span>
      <span class="c2-mav"><img src="${agentIconPath(r.agentId || 'jett')}" alt="" draggable="false" onerror="this.style.visibility='hidden'"></span>
      <span class="c2-mmain">
        <b class="c2-mkda">KDA ${kda}</b>
        <small>${esc(agentName(r.agentId))} · ${esc(MODE_NAMES[r.mode] || r.mode || '普通模式')} · ${fmtDate(r.ts)}</small>
      </span>
      <span class="c2-mmid"><b>${r.win ? '胜利' : '失败'}</b><span>${s0} - ${s1} · ${r.rounds || 0} 回合</span></span>
      <span class="c2-mmap" style="background-image:url('${mapSplashPath(r.mapId || 'ascent')}')"><i>${esc(r.mapName || m?.name || r.mapId || '地图')}</i></span>
      <span class="c2-mgo">›</span>
    </button>`;
  }).join('') : `<div class="c2-empty"><b>暂无对局记录</b><span>${filter === 'all' ? '完成一场对局后，这里会显示比赛历史与段位变化。' : `当前没有「${esc(MODE_NAMES[filter] || filter)}」的对局记录。`}</span></div>`;
  return `<div class="c2-tabpane" id="career-pane-history">
    ${rankHero(rp)}
    <div class="c2-listbar">
      <select id="career-mode-filter" class="c2-select" aria-label="模式筛选">${FILTERS.map(([v, n]) => `<option value="${v}" ${filter === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span class="c2-count">共 ${rows.length} 场对局</span>
      <span class="c2-live">本地战绩自动同步 · 点击对局查看详情</span>
    </div>
    <div class="c2-matchlist" id="career-match-list">${list}</div>
  </div>`;
}

function agentsTab(save) {
  const c = save.career;
  const kd = c.deaths ? (c.kills / c.deaths).toFixed(2) : '0.00';
  const wr = c.matches ? Math.round(c.wins / c.matches * 100) : 0;
  const hs = c.kills ? Math.round(c.headshots / c.kills * 100) : 0;
  const stats = [
    [c.matches || 0, '对局数'], [`${wr}%`, '胜率'], [kd, 'K/D'], [c.kills || 0, '总击杀'], [`${hs}%`, '爆头率'], [c.aces || 0, '五杀'],
  ];
  const rows = Object.entries(c.agentStats || {}).filter(([, s]) => (s.matches || 0) > 0).sort((a, b) => (b[1].matches || 0) - (a[1].matches || 0) || (b[1].kills || 0) - (a[1].kills || 0));
  const list = rows.length ? rows.map(([id, s], idx) => {
    const a = agentOf(id); const role = a ? ROLES[a.role] : null;
    const winRate = s.matches ? Math.round((s.wins || 0) / s.matches * 100) : 0;
    const kda = s.deaths ? ((s.kills || 0) / s.deaths).toFixed(2) : (s.kills || 0).toFixed(2);
    return `<div class="c2-agentrow" style="--rc:${role ? hex(role.color) : '#8b979f'}">
      <span class="c2-arank">${idx + 1}</span>
      <span class="c2-mav big"><img src="${agentIconPath(id)}" alt="" draggable="false" onerror="this.style.visibility='hidden'"></span>
      <span class="c2-aname"><b>${esc(a?.name || id)}</b><small>${role ? role.name : '特工'} · ${esc(a?.en || '')}</small></span>
      <span class="c2-astat"><b>${s.matches || 0}</b><small>场次</small></span>
      <span class="c2-astat"><b>${winRate}%</b><small>胜率</small></span>
      <span class="c2-astat"><b>${kda}</b><small>K/D</small></span>
      <span class="c2-astat"><b>${s.kills || 0}</b><small>击杀</small></span>
      <span class="c2-abar"><i style="width:${winRate}%"></i></span>
    </div>`;
  }).join('') : `<div class="c2-empty"><b>还没有特工数据</b><span>完成对局后，这里会按场次展示你的常用特工、胜率与 K/D。</span></div>`;
  return `<div class="c2-tabpane" id="career-pane-agents">
    <div class="stat-grid c2-statgrid">${stats.map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}</div>
    <div class="c2-panel"><h3>特工表现</h3><div class="c2-agentlist">${list}</div></div>
  </div>`;
}

function ranksTab(save) {
  const c = save.career; const rp = rankProgress(c);
  const recent = (c.recent || []).map((r, i) => ({ r, i })).filter(({ r }) => r.competitive && r.rankChange);
  const log = recent.length ? recent.map(({ r }) => {
    const rc = r.rankChange; const after = rankMeta(rc.tier);
    const deltaText = rc.placement ? (rc.placed ? `定级完成 · ${after.name}` : `剩余 ${rc.placementLeft ?? 0} 场`) : `${rc.delta >= 0 ? '+' : ''}${rc.delta} RR`;
    const deltaLabel = rc.placement ? (rc.placed ? '定级' : '定级赛') : (rc.promoted ? '晋级' : rc.demoted ? '降级' : (rc.delta >= 0 ? '胜场' : '败场'));
    return `<div class="c2-rrrow ${rc.delta >= 0 ? 'up' : 'down'}">
      <span class="c2-mres">${r.win ? '胜' : '负'}</span>
      <span class="c2-rrinfo"><b>${esc(r.mapName || r.mapId)} · ${esc(agentName(r.agentId))}</b><small>${fmtDate(r.ts)} · 比分 ${r.score?.team0 ?? 0}:${r.score?.team1 ?? 0}</small></span>
      <span class="c2-rrval"><b>${esc(deltaLabel)}</b><small>当前 ${esc(after.name)} ${rc.placement && !rc.placed ? '' : `${rc.rr ?? 0} RR`}</small></span>
      <span class="c2-rrdelta">${esc(deltaText)}</span>
    </div>`;
  }).join('') : `<div class="c2-empty"><b>暂无竞技段位记录</b><span>进入竞技模式完成对局，定级与每次 RR 变化都会记录在这里。</span></div>`;
  const curIdx = rp.placed ? RANK_ORDER.indexOf(rp.tier) : 0;
  const ladder = RANKS.map((rk, idx) => `<div class="c2-ladder-item ${idx === curIdx ? 'cur' : ''} ${idx > curIdx && rp.placed ? 'locked' : ''}" style="--rc:${rk.color}">
    <img src="${rankIconPath(rk.tier, 'small')}" alt="" draggable="false"><span>${esc(rk.name)}</span>${idx === curIdx ? '<i>当前</i>' : ''}
  </div>`).join('');
  return `<div class="c2-tabpane" id="career-pane-ranks">
    <div class="c2-panel c2-rankpanel">${rankHero(rp)}
      <div class="c2-rankfoot"><span>竞技模式定级：前 ${PLACEMENT_MATCHES} 场完成定级</span><span>胜场 +22~36 RR · 败场 -15~-21 RR</span><span>0 RR 再败降级 · 最高源能战魂封顶 99 RR</span></div>
    </div>
    <div class="c2-rankcols">
      <div class="c2-panel c2-rrlog"><h3>最近竞技记录</h3><div class="c2-rrlist">${log}</div></div>
      <div class="c2-panel c2-ladderwrap"><h3>段位晋升之路</h3><div class="c2-ladder" id="career-rank-ladder">${ladder}</div></div>
    </div>
  </div>`;
}

export function careerScreenHTML(save, state) {
  const tab = state.careerTab || 'history';
  const p = save.profile || {};
  const rp = rankProgress(save.career);
  return `<div class="c2-screen">
    <header class="c2-top">
      <button class="c2-back" data-nav="menu" id="career-back">‹ 返回</button>
      <div class="c2-title"><span>生涯</span><small>CAREER</small></div>
      ${topTabs(tab)}
      <div class="c2-profile"><span class="c2-pav"><img src="assets/ui/lobby/agentcard.jpg" alt=""></span><span><b>${esc(p.name || '新晋特工')}</b><small>#${esc(p.tag || '0001')} · Lv.${p.level || 1} · ${esc(rp.name)}</small></span></div>
    </header>
    <div class="c2-body scroll" id="career-body">
      ${tab === 'history' ? historyTab(save, state) : tab === 'agents' ? agentsTab(save) : ranksTab(save)}
    </div>
    <div class="c2-modal" id="career-match-modal" aria-hidden="true"></div>
  </div>`;
}

export function careerMatchModalHTML(rec) {
  if (!rec) return '';
  const ag = agentOf(rec.agentId); const m = mapOf(rec.mapId); const rc = rec.rankChange;
  const mode = MODE_NAMES[rec.mode] || rec.mode || '普通模式';
  const s0 = rec.score?.team0 ?? 0, s1 = rec.score?.team1 ?? 0;
  const rows = [
    ['击杀 / 阵亡 / 爆头', `${rec.kills || 0} / ${rec.deaths || 0} / ${rec.headshots || 0}`],
    ['总伤害', rec.damage ?? 0], ['部署爆能器', rec.plants ?? 0], ['拆除爆能器', rec.defuses ?? 0],
    ['回合数', rec.rounds ?? 0], ['时长', fmtDur(rec.duration)], ['获得经验', `+${rec.xp || 0} XP`],
  ];
  const rcLine = rec.competitive && rc ? `<div class="c2-md-rank"><img src="${rankIconPath(rc.tier, 'small')}" alt=""><span>${rc.placement ? (rc.placed ? `定级完成 · ${rankMeta(rc.tier).name} · 初始 ${rc.rr} RR` : `定级赛进度 · 剩余 ${rc.placementLeft} 场`) : `${rc.delta >= 0 ? '+' : ''}${rc.delta} RR · ${rankMeta(rc.tier).name} ${rc.rr} RR${rc.promoted ? ' · 晋级' : rc.demoted ? ' · 降级' : ''}`}</span></div>` : '';
  return `<div class="c2-modalbox" role="dialog" aria-label="对局详情">
    <button class="c2-mclose" id="career-modal-close" aria-label="关闭">✕</button>
    <div class="c2-mhero" style="background-image:url('${mapSplashPath(rec.mapId || 'ascent')}')"><div class="c2-mscrim"></div>
      <div class="c2-mherotxt"><span class="c2-mtag ${rec.win ? 'win' : 'lose'}">${rec.win ? '胜利' : '失败'}</span><h2>${esc(rec.mapName || m?.name || rec.mapId)}</h2><p>${esc(mode)} · ${fmtDate(rec.ts)} · 比分 ${s0} : ${s1}</p></div>
    </div>
    <div class="c2-mbody">
      <div class="c2-magent"><span class="c2-mav big"><img src="${agentIconPath(rec.agentId || 'jett')}" alt="" onerror="this.style.visibility='hidden'"></span><div><b>${esc(ag?.name || rec.agentId)}</b><small>${esc(ag?.en || '')}</small></div></div>
      ${rcLine}
      <div class="c2-mgrid">${rows.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
    </div>
  </div>`;
}
