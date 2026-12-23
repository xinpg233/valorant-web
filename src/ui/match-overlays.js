// S16.26 对局内端瓦化覆盖层：ESC 暂停/设置界面 + 两阶段终局结算（Victory 展示 → 赛后总结）
// 官方参考：docs/refs/s16/esc_end/（端瓦 ESC 对局页/齿轮弹窗、Patch 5.08 国服胜利结算、赛后计分板与总结）
import { agentAvatarHTML, agentFullPath } from './agent-portraits.js?v=af888040';

export const ESC_HTML = `
<div id="bm-pause" class="bm-hide">
  <div class="esc-head">
    <div class="esc-tabs" role="tablist" aria-label="对局设置">
      <button type="button" class="esc-tab active" role="tab" aria-selected="true" data-etab="match">对局<i></i></button>
      <button type="button" class="esc-tab" role="tab" aria-selected="false" data-etab="general">通用<i></i></button>
      <button type="button" class="esc-tab" role="tab" aria-selected="false" data-etab="controls">控制<i></i></button>
      <button type="button" class="esc-tab" role="tab" aria-selected="false" data-etab="crosshair">准星<i></i></button>
      <button type="button" class="esc-tab" role="tab" aria-selected="false" data-etab="video">画面<i></i></button>
      <button type="button" class="esc-tab" role="tab" aria-selected="false" data-etab="audio">音频<i></i></button>
    </div>
    <button type="button" class="esc-gear" data-esc="gear" aria-label="菜单" title="菜单">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.3 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5ZM13 15.2A3.2 3.2 0 1 1 13 8.8a3.2 3.2 0 0 1 0 6.4Z" fill="currentColor"/></svg>
    </button>
  </div>
  <div class="esc-main">
    <div class="esc-pane active" data-epane="match" role="tabpanel">
      <div class="esc-players-wrap">
        <div class="esc-colhead"><span>玩家</span><span>操作</span><span>允许通讯</span><span>团队语音音量</span></div>
        <div class="esc-rows" id="esc-rows"></div>
      </div>
      <div class="esc-tools">
        <button type="button" class="esc-check" id="esc-mute-enemy" aria-pressed="false"><i></i><span>静音所有敌方文字聊天</span></button>
        <button type="button" class="esc-surrender" data-esc="surrender">投降</button>
        <span class="esc-scoretag" id="bm-pm-sub">比分 0 : 0 · 第 1 回合</span>
      </div>
    </div>
    <div class="esc-pane" data-epane="general" role="tabpanel">
      <div class="esc-form">
        <div class="esc-sec">界面与提示</div>
        <div class="esc-row2"><label>界面语言</label><span class="esc-static">简体中文</span></div>
        <div class="esc-row2"><label>特工语音</label><button type="button" class="esc-switch" id="pm-voice" aria-pressed="true"><i></i><span>开启</span></button></div>
        <div class="esc-row2"><label>小地图缩放</label><div class="esc-rng"><input type="range" id="pm-mm" min="0.7" max="1.3" step="0.05"><b id="pm-mm-v">1.00</b></div></div>
        <div class="esc-form-note">所有更改即时生效并保存到本机存档。键位改绑请前往主菜单 → 设置 → 控制。</div>
      </div>
    </div>
    <div class="esc-pane" data-epane="controls" role="tabpanel">
      <div class="esc-form">
        <div class="esc-sec">鼠标</div>
        <div class="esc-row2"><label>鼠标灵敏度</label><div class="esc-rng"><input type="range" id="pm-sens" min="0.05" max="2" step="0.01"><b id="pm-sens-v">0.35</b></div></div>
        <div class="esc-row2"><label>开镜灵敏度倍率</label><div class="esc-rng"><input type="range" id="pm-ads" min="0.2" max="2" step="0.05"><b id="pm-ads-v">1.00</b></div></div>
        <div class="esc-row2"><label>反转 Y 轴</label><button type="button" class="esc-switch" id="pm-inverty" aria-pressed="false"><i></i><span>关闭</span></button></div>
        <div class="esc-sec">当前键位</div>
        <div class="esc-form-note">WASD 移动 · 空格 跳跃 · Shift 静步 · Ctrl 蹲下 · 左键 开火 · 右键 开镜 · R 换弹 · B 购买 · F 互动 · C / Q / E / X 技能 · Tab 计分板</div>
      </div>
    </div>
    <div class="esc-pane" data-epane="crosshair" role="tabpanel">
      <div class="esc-ch-layout">
        <div class="esc-form">
          <div class="esc-sec">准星样式</div>
          <div class="esc-row2"><label>准星颜色</label><input type="color" id="pm-chcolor" class="esc-color"><span class="esc-static" id="pm-chcolor-v">#00FF88</span></div>
          <div class="esc-row2"><label>准星长度</label><div class="esc-rng"><input type="range" id="pm-chsize" min="0" max="12" step="1"><b id="pm-chsize-v">6</b></div></div>
          <div class="esc-row2"><label>准星粗细</label><div class="esc-rng"><input type="range" id="pm-chthick" min="1" max="6" step="1"><b id="pm-chthick-v">2</b></div></div>
          <div class="esc-row2"><label>准星间隙</label><div class="esc-rng"><input type="range" id="pm-chgap" min="0" max="12" step="1"><b id="pm-chgap-v">3</b></div></div>
          <div class="esc-row2"><label>外描边</label><button type="button" class="esc-switch" id="pm-choutline" aria-pressed="true"><i></i><span>开启</span></button></div>
          <div class="esc-row2"><label>中心点</label><button type="button" class="esc-switch" id="pm-chdot" aria-pressed="true"><i></i><span>开启</span></button></div>
        </div>
        <div class="esc-ch-prev"><span class="esc-ch-prevlbl">准星预览</span><div class="chp" id="esc-ch-prev"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="dot"></i></div></div>
      </div>
    </div>
    <div class="esc-pane" data-epane="video" role="tabpanel">
      <div class="esc-form">
        <div class="esc-sec">画面</div>
        <div class="esc-row2"><label>视野 FOV</label><div class="esc-rng"><input type="range" id="pm-fov" min="80" max="110" step="1"><b id="pm-fov-v">103</b></div></div>
        <div class="esc-row2"><label>画面质量</label><select id="pm-quality" class="esc-select"><option value="低">低</option><option value="中">中</option><option value="高">高</option></select></div>
        <div class="esc-row2"><label>胶片颗粒</label><button type="button" class="esc-switch" id="pm-grain" aria-pressed="false"><i></i><span>关闭</span></button></div>
        <div class="esc-form-note">分辨率跟随窗口大小；画面质量与颗粒感会保存并在下次进入场景时应用。</div>
      </div>
    </div>
    <div class="esc-pane" data-epane="audio" role="tabpanel">
      <div class="esc-form">
        <div class="esc-sec">音量</div>
        <div class="esc-row2"><label>主音量</label><div class="esc-rng"><input type="range" id="pm-master" min="0" max="100" step="1"><b id="pm-master-v">80</b></div></div>
        <div class="esc-row2"><label>音效音量</label><div class="esc-rng"><input type="range" id="pm-sfx" min="0" max="100" step="1"><b id="pm-sfx-v">80</b></div></div>
        <div class="esc-row2"><label>音乐音量</label><div class="esc-rng"><input type="range" id="pm-music" min="0" max="100" step="1"><b id="pm-music-v">40</b></div></div>
        <div class="esc-form-note">枪声、脚步与技能音效为官方原皮采样；特工语音可在「通用」中开关。</div>
      </div>
    </div>
  </div>
  <div class="esc-bottom"><button type="button" class="esc-close" data-pm="resume">关闭设置 <kbd>ESC</kbd></button></div>
  <div class="esc-modal bm-hide" id="esc-gear-pop">
    <div class="esc-panel esc-gearmenu">
      <button type="button" class="esc-x" data-esc="modal-close" aria-label="关闭">✕</button>
      <button type="button" class="esc-gbtn" data-esc="gear-settings">设置</button>
      <button type="button" class="esc-gbtn" data-esc="gear-support">客户服务</button>
      <button type="button" class="esc-gbtn" data-esc="gear-about">关于</button>
      <div class="esc-gap"><i></i></div>
      <button type="button" class="esc-gbtn" data-esc="leave">离开对局</button>
      <button type="button" class="esc-gbtn danger2" data-esc="exit-desktop">退出到桌面</button>
      <div class="esc-ver">客户端版本 13.08.00.5786722</div>
    </div>
  </div>
  <div class="esc-modal bm-hide" id="esc-leave-confirm">
    <div class="esc-panel esc-confirmbox">
      <button type="button" class="esc-x" data-esc="modal-close" aria-label="关闭">✕</button>
      <div class="ed-title">离开对局？</div>
      <p>你是否确定要在对局进行中离开？</p>
      <p>这会影响其他玩家的游戏体验，并且你将无法重新连接本场对局。反复逃跑会导致你无法在惩罚结束前参与对局。</p>
      <div class="ed-acts"><button type="button" class="danger" data-esc="leave-yes">离开对局</button><button type="button" data-esc="modal-close">取消</button></div>
    </div>
  </div>
  <div class="esc-modal bm-hide" id="esc-surrender-confirm">
    <div class="esc-panel esc-confirmbox">
      <button type="button" class="esc-x" data-esc="modal-close" aria-label="关闭">✕</button>
      <div class="ed-title">发起投降投票？</div>
      <p>投降需要队伍中多数玩家同意。确认后将立即结束本场对局，并记为失败。</p>
      <div class="ed-acts"><button type="button" class="danger" data-esc="surrender-yes">同意投降</button><button type="button" data-esc="modal-close">取消</button></div>
    </div>
  </div>
  <div class="esc-modal bm-hide" id="esc-info-modal">
    <div class="esc-panel esc-confirmbox">
      <button type="button" class="esc-x" data-esc="modal-close" aria-label="关闭">✕</button>
      <div class="ed-title" id="esc-info-title">客户服务</div>
      <p id="esc-info-body"></p>
      <div class="ed-acts"><button type="button" data-esc="modal-close">确定</button></div>
    </div>
  </div>
  <div class="esc-toast bm-hide" id="esc-toast"></div>
</div>`;

export const END_HTML = `
<div id="bm-end" class="bm-hide stage-showcase">
  <div class="end-showcase" id="bm-showcase">
    <div class="end-meta">
      <span class="end-kicker">比赛总结 // 对局结束</span>
      <span class="etitle">对局结束 · 亚海悬城</span>
    </div>
    <span class="escore-b" id="bm-es-b">0</span>
    <span class="eres" id="bm-eres">胜利</span>
    <span class="escore-r" id="bm-es-r">0</span>
    <div class="end-bgword" id="bm-endword">胜利</div>
    <div class="end-stage" id="bm-end-cards"></div>
    <button type="button" class="e-continue" id="bm-continue">继续<i>›</i></button>
    <div class="e-mvp" id="bm-emvp"></div>
    <div class="estats" id="bm-estats"></div>
    <div class="e-board" id="bm-eboard"></div>
  </div>
  <div class="end-summary bm-hide" id="bm-summary">
    <div class="sum-head">
      <div class="sum-kicker">比赛总结<span id="sum-sub">亚海悬城 · 极速模式</span></div>
      <div class="sum-score"><b class="b" id="sum-s0">0</b><span id="sum-eres">胜利</span><b class="r" id="sum-s1">0</b></div>
      <div class="sum-tabs" role="tablist" aria-label="赛后总结">
        <button type="button" class="sum-tab active" role="tab" aria-selected="true" data-stab="overview">总结<i></i></button>
        <button type="button" class="sum-tab" role="tab" aria-selected="false" data-stab="scoreboard">计分板<i></i></button>
        <button type="button" class="sum-tab" role="tab" aria-selected="false" data-stab="timeline">时间线<i></i></button>
        <button type="button" class="sum-tab" role="tab" aria-selected="false" data-stab="perf">表现<i></i></button>
      </div>
    </div>
    <div class="sum-body" id="bm-sum-body"></div>
    <div class="sum-backrow"><button type="button" class="sum-back" id="bm-back-showcase">‹ 返回结算展示</button><span class="e-xp" id="bm-exp"></span></div>
  </div>
  <div class="e-actions"><button type="button" id="bm-again">再来一局</button><button type="button" id="bm-lobby" class="ghost">返回大厅</button></div>
  <div class="e-audio" id="bm-eaudio">音效：官方原皮采样 · M 键静音切换</div>
</div>`;

const escId = (v) => String(v).replace(/[^a-zA-Z0-9_-]/g, '_');

export function escRowHTML(actor, { allied, humanId, agentCN }) {
  const aid = escId(actor.id);
  const pn = actor.name || agentCN(actor.agentId);
  const isMe = actor.id === humanId;
  const name = `${pn}${isMe && pn !== '你' ? '（你）' : ''}`;
  const acts = isMe
    ? '<span class="esc-self">对局中</span>'
    : (allied
      ? `<button type="button" class="esc-mini" data-esc-act="block" data-id="${aid}">屏蔽</button><button type="button" class="esc-mini" data-esc-act="report" data-id="${aid}">举报</button>`
      : `<button type="button" class="esc-mini" data-esc-act="report" data-id="${aid}">举报</button>`);
  const comm = allied
    ? `<button type="button" data-esc-act="text" data-id="${aid}" aria-pressed="true" title="文字聊天"><i></i>文字</button><button type="button" data-esc-act="voice" data-id="${aid}" aria-pressed="true" title="团队语音"><i></i>语音</button>`
    : `<button type="button" data-esc-act="text" data-id="${aid}" aria-pressed="true" title="文字聊天"><i></i>文字</button>`;
  const vol = allied
    ? `<input type="range" min="0" max="100" step="1" value="50" data-esc-vol="${aid}" aria-label="${name} 团队语音音量"><b data-esc-volval="${aid}">50</b>`
    : '<span class="esc-novol">—</span>';
  return `<div class="esc-row ${allied ? 'ally' : 'enemy'}${isMe ? ' me' : ''}" data-esc-row="${aid}" data-team="${allied ? 'ally' : 'enemy'}">`
    + `<div class="esc-pinfo">${agentAvatarHTML(actor.agentId, '', pn)}<span class="esc-pn"><b>${name}</b><small>${agentCN(actor.agentId)}</small></span></div>`
    + `<div class="esc-acts">${acts}</div>`
    + `<div class="esc-comm">${comm}</div>`
    + `<div class="esc-vol">${vol}</div></div>`;
}

export function endCardsHTML(players, { agentCN, humanId }) {
  // players 已按评分降序：把 MVP 放中间，其余左右平衡（官方 5 人团队照站位）
  const p = players.slice(0, 5);
  const order = p.length === 5 ? [p[3], p[1], p[0], p[2], p[4]] : p;
  return order.map((pl, i) => {
    const isMvp = pl.id === p[0].id;
    const me = pl.id === humanId ? ' me' : '';
    const rawPn = pl.name || agentCN(pl.agentId);
    const pn = rawPn + (pl.id === humanId && rawPn !== '你' ? '（你）' : '');
    const kda = pl.a ? `${pl.k} / ${pl.d} / ${pl.a}` : `${pl.k} / ${pl.d} / 0`;
    return `<div class="ec${isMvp ? ' mvp' : ''}${me}${i === 2 ? ' center' : ''}" data-agent="${pl.agentId}">`
      + `<div class="ec-portrait"><img src="${agentFullPath(pl.agentId)}" alt="${agentCN(pl.agentId)}" draggable="false" onerror="this.style.visibility='hidden'"></div>`
      + `<div class="ec-info">`
      + `<div class="ec-mvp">MVP</div>`
      + `<div class="ec-agent">${agentCN(pl.agentId)}</div>`
      + `<div class="ec-name">${pn}</div>`
      + `<div class="ec-div"></div>`
      + `<div class="ec-label">平均战斗评分</div>`
      + `<div class="ec-score"><b>${pl.acs}</b></div>`
      + `<div class="ec-label">KDA</div>`
      + `<div class="ec-kda"><b>${kda}</b></div>`
      + `</div></div>`;
  }).join('');
}

function bar(pct, cls = '') {
  const w = Math.max(0, Math.min(100, Math.round(pct || 0)));
  return `<div class="sum-bar ${cls}"><i style="width:${w}%"></i></div>`;
}

export function summaryOverviewHTML(ctx) {
  const rec = ctx.rec || {};
  const prof = ctx.profile || {};
  const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
  const quests = [
    (rec.damage || 0) >= 300,
    (rec.kills || 0) >= 3,
    (rec.rounds || 0) >= 2,
    (rec.headshots || 0) >= 1,
  ];
  const done = quests.filter(Boolean).length;
  const lvl = prof.level || 1, xp = prof.xp || 0, xpNext = prof.xpNext || 5000;
  const agentStat = (ctx.agentCareer) || { matches: 0, wins: 0, kills: 0, deaths: 0 };
  const passLv = Math.max(1, Math.min(50, Math.round((lvl || 1) + ((ctx.rounds || 0) * 0.35))));
  return `<div class="sum-ov">`
    + `<div class="sum-panel"><div class="sum-ptitle">对局结果</div>`
    + `<div class="sum-line"><span>已进行对局</span><b>1 场</b></div>`
    + `<div class="sum-line"><span>每日任务（${done} / 4）</span><span class="sum-qmarks">${quests.map(q => `<i class="${q ? 'on' : ''}">${q ? '✓' : ''}</i>`).join('')}</span></div>`
    + `<div class="sum-prog"><div class="lbl"><span>造成伤害</span><span>${rec.damage || 0} / 1,500</span></div>${bar(pct(rec.damage || 0, 1500))}</div>`
    + `<div class="sum-prog"><div class="lbl"><span>击败敌人</span><span>${rec.kills || 0} / 10</span></div>${bar(pct(rec.kills || 0, 10))}</div>`
    + `<div class="sum-prog"><div class="lbl"><span>回合参与</span><span>${rec.rounds || 0} / 8</span></div>${bar(pct(rec.rounds || 0, 8))}</div>`
    + `</div>`
    + `<div class="sum-panel"><div class="sum-ptitle">进度</div>`
    + `<div class="sum-prog"><div class="lbl"><span>账号等级 Lv.${lvl}</span><span>${xp.toLocaleString('en-US')} / ${Number(xpNext).toLocaleString('en-US')} 经验</span></div>${bar(pct(xp, xpNext), 'teal')}</div>`
    + `<div class="sum-line"><span>距离下一级</span><b class="teal-txt">${Math.max(0, xpNext - xp).toLocaleString('en-US')} 经验</b></div>`
    + `<div class="sum-prog"><div class="lbl"><span>特工契约 · ${ctx.agentName}</span><span>${agentStat.matches || 0} 场 · ${agentStat.wins || 0} 胜</span></div>${bar(pct((agentStat.matches || 0) % 5 || 1, 5), 'teal')}</div>`
    + `<div class="sum-prog"><div class="lbl"><span>战斗通行证</span><span>等级 ${passLv} / 50</span></div>${bar(pct(passLv, 50))}</div>`
    + `<div class="sum-line"><span>本局特工</span><b>${ctx.agentName} · ${rec.kills || 0} 击败 / ${rec.deaths || 0} 阵亡</b></div>`
    + `</div>`
    + `<div class="sum-totals"><div class="sum-tot gold"><label>本局获得</label><b>+${ctx.xp || 0} 经验</b></div><div class="sum-tot"><label>生涯总场次</label><b>${ctx.careerMatches || 0} 场</b></div><div class="sum-tot"><label>胜率</label><b>${ctx.careerWinRate || 0}%</b></div></div>`
    + `</div>`;
}

export function summaryScoreboardHTML(ctx) {
  const rows = ctx.players.map((p, idx) => {
    const ally = p.team === ctx.myTeam;
    return `<tr class="${ally ? 'ally' : 'enemy'}${p.isMe ? ' me' : ''}" data-player="${p.id}">`
      + `<td class="sum-namecell"><span class="sum-rank">${idx + 1}</span>${agentAvatarHTML(p.agentId, '', p.shortName)}<span class="sn"><b>${p.name}</b><small>${p.shortName}</small></span></td>`
      + `<td>${p.acs}</td><td>${p.k} / ${p.d} / ${p.a}</td><td>${p.econ}</td><td>${p.firstKills}</td><td>${p.plants}</td><td>${p.defuses}</td></tr>`;
  }).join('');
  return `<div class="sum-tablewrap"><table class="sum-table"><thead><tr>`
    + `<th>按个人评分排序</th><th>平均战斗评分</th><th>KDA</th><th>经济评分</th><th>率先击败</th><th>部署</th><th>拆除</th>`
    + `</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function summaryTimelineHTML(ctx) {
  const hist = ctx.roundHistory || [];
  if (!hist.length) return '<div class="sum-empty">本局暂无可展示的回合记录</div>';
  const items = hist.map((r, i) => {
    const allyWin = r.winner === ctx.myTeam;
    const rn = r.round || (i + 1);
    const sc = r.score ? `${r.score.team0} : ${r.score.team1}` : '';
    return `<div class="sum-tlrow ${allyWin ? 'win' : 'lose'}"><span class="sum-tlnum">${rn}</span><b>${allyWin ? '我方获胜' : '敌方获胜'}</b><span class="sum-tlreason">${(ctx.reasonCN && ctx.reasonCN[r.reason]) || r.reason || '回合结束'}</span>${sc ? `<span class="sum-tlscore">${sc}</span>` : ''}</div>`;
  }).join('');
  return `<div class="sum-tlwrap"><div class="sum-tl-head"><span>回合</span><span>结果</span><span>方式</span><span>比分</span></div><div class="sum-tl">${items}</div></div>`;
}

export function summaryPerfHTML(ctx) {
  const me = ctx.players.find(p => p.isMe) || ctx.players[0];
  if (!me) return '<div class="sum-empty">暂无表现数据</div>';
  const mates = ctx.players.filter(p => p.team === ctx.myTeam).sort((a, b) => b.acs - a.acs);
  const maxAcs = Math.max(1, ...mates.map(p => p.acs));
  const isTop = ctx.players[0] && ctx.players[0].id === me.id;
  const hsRate = me.k > 0 ? Math.min(100, Math.round((me.hs / Math.max(1, me.k)) * 100)) : 0;
  const tags = [];
  if (isTop) tags.push('本场最佳');
  if (ctx.won) tags.push('胜利');
  if (me.k >= 10) tags.push('两位数击败');
  if (hsRate >= 30) tags.push('精准枪法');
  if (!tags.length) tags.push('继续磨炼');
  const advice = me.k < 3 ? '尝试跟随队友补枪，先保证存活再找交火机会。'
    : hsRate < 15 ? '爆头命中偏少，可把准星预瞄在头部高度再开火。'
      : me.d > me.k ? '阵亡偏多，交火后及时利用掩体撤退。'
        : '保持当前节奏，多与队友同步技能与进点时机。';
  return `<div class="sum-perf">`
    + `<div class="sum-pcard"><div class="sum-pav">${agentAvatarHTML(me.agentId, '', me.shortName)}</div>`
    + `<div class="sum-pname">${me.name}</div><div class="sum-pagent">${me.shortName}</div>`
    + `<div class="sum-plabel">平均战斗评分</div><div class="sum-pacs">${me.acs}</div>`
    + `<div class="sum-pstats"><div><small>击败</small><b>${me.k}</b></div><div><small>阵亡</small><b>${me.d}</b></div><div><small>助攻</small><b>${me.a}</b></div>`
    + `<div><small>伤害</small><b>${me.dmg}</b></div><div><small>爆头</small><b>${me.hs}</b></div><div><small>爆头率</small><b>${hsRate}%</b></div></div>`
    + `<div class="sum-ptags">${tags.map(t => `<span>${t}</span>`).join('')}</div></div>`
    + `<div class="sum-panel sum-teambar"><div class="sum-ptitle">我方队伍表现对比</div>`
    + mates.map(p => `<div class="sum-barrow${p.isMe ? ' me' : ''}"><span class="bn">${agentAvatarHTML(p.agentId, '', p.shortName)}<b>${p.name}</b></span><div class="sum-bar teal"><i style="width:${Math.max(4, Math.round((p.acs / maxAcs) * 100))}%"></i></div><em>${p.acs}</em></div>`).join('')
    + `<div class="sum-advice"><b>提升建议</b>${advice}</div></div></div>`;
}

export const ESC_END_CSS = `
/* ══════════════ S16.26 ESC 暂停/设置界面（端瓦官方版式） ══════════════ */
#bm-pause{position:absolute;inset:0;z-index:70;pointer-events:auto;display:block!important;color:#ece8e1;background:radial-gradient(ellipse at 50% 20%,rgba(14,24,31,.9),rgba(4,8,12,.97) 72%)}
#bm-pause.bm-hide{display:none!important}
#bm-pause *{box-sizing:border-box}
#bm-pause .esc-head{position:absolute;left:0;right:0;top:0;height:58px;border-bottom:1px solid rgba(236,232,225,.14);background:rgba(5,9,13,.42);z-index:4}
#bm-pause .esc-tabs{position:absolute;left:50%;top:0;transform:translateX(-50%);height:100%;display:flex;align-items:stretch;white-space:nowrap}
#bm-pause .esc-tab{position:relative;height:100%;padding:0 30px;background:none;border:0;color:rgba(236,232,225,.6);font-family:inherit;font-size:13px;font-weight:800;letter-spacing:2px;cursor:pointer;transition:color .12s}
#bm-pause .esc-tab:hover{color:#f1efe8}
#bm-pause .esc-tab.active{color:#f5f3ec}
#bm-pause .esc-tab i{position:absolute;left:50%;bottom:-4px;width:6px;height:6px;background:#ece8e1;transform:translateX(-50%) rotate(45deg);opacity:0}
#bm-pause .esc-tab.active i{opacity:1}
#bm-pause .esc-gear{position:absolute;right:22px;top:13px;width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:none;border:0;color:#ece8e1;cursor:pointer;opacity:.86}
#bm-pause .esc-gear svg{width:24px;height:24px;display:block}
#bm-pause .esc-gear:hover{opacity:1;background:rgba(236,232,225,.1)}
#bm-pause .esc-main{position:absolute;left:50%;top:76px;bottom:94px;transform:translateX(-50%);width:min(1040px,93vw);overflow:hidden}
#bm-pause .esc-pane{display:none;height:100%;overflow-y:auto;padding:6px 2px 14px;scrollbar-width:thin;scrollbar-color:rgba(236,232,225,.25) transparent}
#bm-pause .esc-pane.active{display:block}
#bm-pause .esc-players-wrap{width:100%}
#bm-pause .esc-colhead,#bm-pause .esc-row{display:grid;grid-template-columns:minmax(180px,1.55fr) 150px 186px 132px;align-items:center}
#bm-pause .esc-colhead{padding:4px 12px 8px;font-size:10px;letter-spacing:2px;font-weight:700;color:rgba(236,232,225,.62)}
#bm-pause .esc-colhead span:nth-child(2),#bm-pause .esc-colhead span:nth-child(3),#bm-pause .esc-colhead span:nth-child(4){text-align:center}
#bm-pause .esc-rows{display:flex;flex-direction:column;gap:2px}
#bm-pause .esc-row{min-height:36px;padding:0 12px;text-shadow:0 1px 2px rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(255,255,255,.03)}
#bm-pause .esc-row.ally{background:linear-gradient(90deg,rgba(36,94,82,.9),rgba(56,120,106,.6) 46%,rgba(31,82,72,.9))}
#bm-pause .esc-row.enemy{background:linear-gradient(90deg,rgba(102,34,44,.9),rgba(128,45,55,.58) 46%,rgba(88,29,38,.9))}
#bm-pause .esc-row.me{box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}
#bm-pause .esc-row.blocked{opacity:.5}
#bm-pause .esc-pinfo{display:flex;align-items:center;gap:9px;min-width:0}
#bm-pause .esc-pinfo .bm-av{width:30px;height:30px;flex:0 0 auto;border-radius:0;overflow:hidden;border:0;background:rgba(6,12,16,.5)}
#bm-pause .esc-pinfo .bm-av img{width:100%;height:100%;object-fit:cover;display:block}
#bm-pause .esc-pinfo .bm-av b{display:none}
#bm-pause .esc-pn{display:flex;flex-direction:column;min-width:0;line-height:1.15}
#bm-pause .esc-pn b{font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-pause .esc-pn small{font-size:9.5px;opacity:.65;margin-top:1px;font-weight:600}
#bm-pause .esc-acts{display:flex;justify-content:center;gap:6px}
#bm-pause .esc-mini{height:22px;min-width:52px;padding:0 7px;background:rgba(236,232,225,.15);border:1px solid rgba(236,232,225,.08);color:#ece8e1;font-family:inherit;font-size:9.5px;font-weight:700;letter-spacing:.5px;cursor:pointer}
#bm-pause .esc-mini:hover{background:rgba(236,232,225,.3)}
#bm-pause .esc-mini.on{background:#ece8e1;color:#172227}
#bm-pause .esc-self{font-size:10px;letter-spacing:1px;padding:3px 10px;background:rgba(236,232,225,.14);color:rgba(236,232,225,.82);font-weight:700}
#bm-pause .esc-comm{display:flex;align-items:center;justify-content:center;gap:10px}
#bm-pause .esc-comm button{display:inline-flex;align-items:center;gap:4px;padding:2px 2px;background:none;border:0;color:rgba(236,232,225,.9);font-family:inherit;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap}
#bm-pause .esc-comm button i{display:inline-block;width:6px;height:6px;border:1.5px solid currentColor;transform:rotate(45deg);flex:none}
#bm-pause .esc-comm button[aria-pressed="false"]{color:rgba(236,232,225,.35);text-decoration:line-through}
#bm-pause .esc-vol{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
#bm-pause .esc-vol input[type=range]{width:76px;accent-color:#ece8e1;cursor:pointer}
#bm-pause .esc-vol b{width:20px;font-size:10px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
#bm-pause .esc-novol{opacity:.4;font-size:11px}
#bm-pause .esc-tools{display:flex;align-items:center;gap:18px;margin-top:10px;padding:0 6px}
#bm-pause .esc-check{display:inline-flex;align-items:center;gap:8px;background:none;border:0;color:rgba(236,232,225,.86);font-family:inherit;font-size:11px;font-weight:700;letter-spacing:.5px;cursor:pointer;padding:4px 0}
#bm-pause .esc-check i{width:10px;height:10px;border:1.5px solid rgba(236,232,225,.75);transform:rotate(45deg);display:inline-block;background:transparent}
#bm-pause .esc-check[aria-pressed="true"] i{background:#ece8e1;box-shadow:inset 0 0 0 2px #1a2a30}
#bm-pause .esc-surrender{width:132px;height:32px;background:rgba(236,232,225,.16);border:1px solid rgba(236,232,225,.08);color:#f1efe8;font-family:inherit;font-size:11px;font-weight:800;letter-spacing:2px;cursor:pointer}
#bm-pause .esc-surrender:hover{background:rgba(236,232,225,.26)}
#bm-pause .esc-scoretag{margin-left:auto;font-size:10.5px;letter-spacing:1px;color:rgba(236,232,225,.52)}
#bm-pause .esc-bottom{position:absolute;left:0;right:0;bottom:20px;display:flex;justify-content:center;z-index:5}
#bm-pause .esc-close{min-width:232px;height:46px;padding:0 26px;display:inline-flex;align-items:center;justify-content:center;gap:10px;background:#72d2bf;border:1px solid rgba(255,255,255,.62);color:#081a1c;font-family:inherit;font-size:15px;font-weight:900;letter-spacing:3px;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.35);transition:.12s}
#bm-pause .esc-close:hover{background:#8fe4d2}
#bm-pause .esc-close kbd{font:800 9px/1 ui-monospace,monospace;border:1px solid rgba(8,26,28,.4);padding:3px 5px;letter-spacing:1px}
#bm-pause .esc-form{width:min(680px,100%);margin:0 auto;padding:6px 0 20px}
#bm-pause .esc-sec{font-size:10px;letter-spacing:2.5px;color:rgba(236,232,225,.55);font-weight:800;margin:14px 0 6px;padding:0 2px 6px;border-bottom:1px solid rgba(236,232,225,.12)}
#bm-pause .esc-row2{display:flex;align-items:center;justify-content:space-between;gap:18px;min-height:46px;padding:7px 14px;background:rgba(238,242,242,.055);border-bottom:1px solid rgba(236,232,225,.055);font-size:13px}
#bm-pause .esc-row2 label{font-weight:700;color:#e9e7e0;letter-spacing:.5px}
#bm-pause .esc-static{font-size:12px;color:rgba(236,232,225,.72);font-weight:600}
#bm-pause .esc-rng{display:flex;align-items:center;gap:12px;min-width:0;flex:0 1 360px;justify-content:flex-end}
#bm-pause .esc-rng input[type=range]{flex:1;min-width:90px;max-width:270px;accent-color:#72d2bf;cursor:pointer}
#bm-pause .esc-rng b{width:46px;text-align:right;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums}
#bm-pause .esc-switch{display:inline-flex;align-items:center;gap:8px;height:28px;padding:0 10px 0 4px;background:rgba(8,14,19,.6);border:1px solid rgba(236,232,225,.2);color:rgba(236,232,225,.75);font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;min-width:88px}
#bm-pause .esc-switch i{width:20px;height:20px;background:rgba(236,232,225,.55);display:block;transition:.12s}
#bm-pause .esc-switch[aria-pressed="true"]{border-color:rgba(114,210,191,.7);color:#8fe4d2}
#bm-pause .esc-switch[aria-pressed="true"] i{background:#72d2bf}
#bm-pause .esc-color{width:54px;height:26px;padding:0;border:1px solid rgba(236,232,225,.28);background:none;cursor:pointer}
#bm-pause .esc-select{height:28px;min-width:120px;background:rgba(8,14,19,.7);color:#ece8e1;border:1px solid rgba(236,232,225,.22);font-family:inherit;font-size:12px;font-weight:700;padding:0 8px;cursor:pointer}
#bm-pause .esc-form-note{font-size:11px;line-height:1.75;color:rgba(236,232,225,.52);padding:12px 3px 0;letter-spacing:.3px}
#bm-pause .esc-ch-layout{display:grid;grid-template-columns:minmax(0,1fr) 236px;gap:22px;align-items:start}
#bm-pause .esc-ch-prev{position:relative;height:220px;margin-top:20px;background:linear-gradient(180deg,#93a2a3 0%,#6c7d7f 52%,#425255 100%);border:1px solid rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:inset 0 0 40px rgba(0,0,0,.2)}
#bm-pause .esc-ch-prev::before{content:'';position:absolute;left:12%;right:12%;bottom:0;height:44%;background:linear-gradient(180deg,transparent,rgba(16,26,28,.28))}
#bm-pause .esc-ch-prevlbl{position:absolute;left:10px;top:8px;font-size:9px;letter-spacing:2px;color:rgba(255,255,255,.65);font-weight:700}
#bm-pause .esc-ch-prev .chp{position:relative;width:0;height:0}
#bm-pause .esc-ch-prev .chp i{position:absolute;display:block;background:var(--pch,#00ff88)}
#bm-pause .esc-modal{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(2,5,8,.62)}
#bm-pause .esc-panel{position:relative;width:min(350px,88vw);padding:22px 30px 15px;display:flex;flex-direction:column;gap:7px;background:linear-gradient(180deg,rgba(29,39,49,.99),rgba(13,20,27,.99));border:1px solid rgba(236,232,225,.22);border-top:2px solid rgba(240,236,228,.6);box-shadow:0 30px 80px rgba(0,0,0,.72);text-align:center}
#bm-pause .esc-x{position:absolute;right:10px;top:8px;width:26px;height:26px;background:none;border:0;color:#ece8e1;font-size:15px;cursor:pointer;opacity:.72}
#bm-pause .esc-x:hover{opacity:1}
#bm-pause .esc-gbtn{height:44px;background:rgba(236,232,225,.15);border:1px solid rgba(236,232,225,.08);color:#f1efe8;font-family:inherit;font-size:14px;font-weight:800;letter-spacing:2px;cursor:pointer;transition:.1s}
#bm-pause .esc-gbtn:hover{background:rgba(236,232,225,.26)}
#bm-pause .esc-gbtn.danger{background:rgba(118,92,98,.72)}
#bm-pause .esc-gbtn.danger2{background:#c5626a}
#bm-pause .esc-gbtn.danger2:hover{background:#dc747c}
#bm-pause .esc-gap{height:18px;display:flex;align-items:center;justify-content:center}
#bm-pause .esc-gap i{width:6px;height:6px;border:1px solid rgba(236,232,225,.65);transform:rotate(45deg);display:block}
#bm-pause .esc-ver{font:600 9px/1.4 ui-monospace,monospace;letter-spacing:1px;opacity:.45;margin-top:4px}
#bm-pause .esc-confirmbox{width:min(460px,90vw);padding:24px 28px 20px;text-align:left;gap:8px}
#bm-pause .esc-confirmbox .ed-title{font-size:18px;font-weight:900;letter-spacing:2px;color:#ff6f77;text-align:center;margin-bottom:4px}
#bm-pause .esc-confirmbox p{font-size:12px;line-height:1.8;color:rgba(236,232,225,.82);margin:0}
#bm-pause .esc-confirmbox .ed-acts{display:flex;gap:10px;justify-content:center;margin-top:12px}
#bm-pause .esc-confirmbox .ed-acts button{min-width:132px;height:38px;padding:0 16px;background:rgba(236,232,225,.16);border:1px solid rgba(236,232,225,.12);color:#f1efe8;font-family:inherit;font-size:13px;font-weight:800;letter-spacing:1px;cursor:pointer}
#bm-pause .esc-confirmbox .ed-acts button:hover{background:rgba(236,232,225,.28)}
#bm-pause .esc-confirmbox .ed-acts button.danger{background:#c8656d}
#bm-pause .esc-confirmbox .ed-acts button.danger:hover{background:#dd7780}
#bm-pause .esc-toast{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);z-index:30;padding:8px 18px;background:rgba(10,16,22,.95);border:1px solid rgba(114,210,191,.6);font-size:12px;letter-spacing:1px;box-shadow:0 8px 24px rgba(0,0,0,.45)}

/* ══════════════ S16.26 终局结算（官方 Patch 5.08 团队展示 + 赛后总结） ══════════════ */
#bm-root #bm-end{position:absolute;inset:0;z-index:80;display:block;overflow:hidden;pointer-events:auto;color:#ece8e1;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;text-align:left}
#bm-root #bm-end.bm-hide{display:none!important}
#bm-end.stage-showcase.win{background:radial-gradient(ellipse 86% 74% at 50% 32%,#237c71 0%,#135755 36%,#0a3438 64%,#062024 100%)}
#bm-end.stage-showcase.lose{background:radial-gradient(ellipse 86% 74% at 50% 32%,#892a36 0%,#5a1924 38%,#320e17 68%,#18070c 100%)}
#bm-end.stage-showcase::before{content:'';position:absolute;inset:0;z-index:0;pointer-events:none;background:repeating-linear-gradient(114deg,rgba(255,255,255,.032) 0 2px,transparent 2px 120px),linear-gradient(180deg,rgba(0,0,0,.06) 0%,rgba(0,0,0,0) 46%,rgba(0,0,0,.38) 100%)}
#bm-end .end-showcase{position:absolute;inset:0;display:block}
#bm-end .end-meta{position:absolute;left:26px;top:18px;z-index:5;display:flex;flex-direction:column;gap:2px;text-align:left;pointer-events:none}
#bm-end .end-kicker{font-size:9px;letter-spacing:2.5px;font-weight:700;color:rgba(236,232,225,.58)}
#bm-end .etitle{font-size:11px;letter-spacing:1.5px;font-weight:800;color:rgba(236,232,225,.86);opacity:1}
#bm-end .eres{display:none!important}
#bm-end .escore-b,#bm-end .escore-r{position:absolute;top:6.6vh;z-index:4;font-size:clamp(42px,6.8vw,96px);font-weight:900;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-1.5px;text-shadow:0 4px 20px rgba(0,0,0,.28);pointer-events:none}
#bm-end .escore-b{left:7.5vw;color:#45f0cf}
#bm-end .escore-r{right:7.5vw;color:#ff4d5b}
#bm-end .end-bgword{position:absolute;left:50%;top:.5vh;transform:translateX(-50%);z-index:1;font-family:"Arial Black","Noto Sans SC","Microsoft YaHei",sans-serif;font-size:min(42vh,30vw);font-weight:900;line-height:1;letter-spacing:.08em;white-space:nowrap;pointer-events:none;user-select:none;color:rgba(104,232,211,.64);text-shadow:0 10px 44px rgba(0,0,0,.12)}
#bm-end.lose .end-bgword{color:rgba(255,98,110,.56)}
#bm-end .end-stage{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:88vw;max-width:1540px;height:100%;z-index:2;display:flex;align-items:flex-end;justify-content:center;gap:1.25vw;pointer-events:none}
#bm-end .ec{position:relative;display:block;width:17.2%;flex:0 0 17.2%;height:100%;pointer-events:auto;background:none!important;border:0!important;border-radius:0!important;overflow:visible!important;box-shadow:none!important;transform:none!important;color:#f4f2ec}
#bm-end .ec-portrait{position:absolute;left:50%;bottom:3vh;transform:translateX(-50%);height:68vh;min-height:0;padding:0;overflow:visible;display:flex;align-items:flex-end;justify-content:center;z-index:0;pointer-events:none}
#bm-end .ec.mvp .ec-portrait{height:72vh;bottom:2.4vh}
#bm-end .ec.mvp{background:none!important;border:0!important;box-shadow:none!important;transform:none!important;color:#f4f2ec!important}
#bm-end .ec.me{outline:none!important}
#bm-end .ec-portrait img{height:100%;width:auto;max-width:none;display:block;filter:drop-shadow(0 10px 20px rgba(0,0,0,.34));user-select:none}
#bm-end .ec-info{position:absolute;left:0;right:0;bottom:20.5vh;height:24.5vh;min-height:190px;max-height:266px;z-index:3;flex:none;padding:10px 8px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#f4f2ec;background:linear-gradient(180deg,rgba(22,46,50,.8),rgba(10,26,31,.88));border:1px solid rgba(255,255,255,.17);box-shadow:0 14px 34px rgba(0,0,0,.25)}
#bm-end .ec.mvp .ec-info{background:linear-gradient(180deg,rgba(16,38,42,.9) 0%,rgba(24,43,45,.9) 40%,rgba(154,44,55,.95) 100%);border-color:rgba(255,255,255,.25)}
#bm-end .ec-info::before{content:'';position:absolute;left:50%;top:-4px;width:7px;height:7px;background:#f1efe8;transform:translateX(-50%) rotate(45deg)}
#bm-end .ec-mvp{display:none;position:absolute;left:50%;right:auto;top:auto;bottom:100%;transform:translateX(-50%);width:108px;height:38px;align-items:center;justify-content:center;background:#f3f1ea;color:#0f181d;font-size:21px;font-weight:900;letter-spacing:2px;box-shadow:0 4px 12px rgba(0,0,0,.28)}
#bm-end .ec.mvp .ec-mvp{display:flex}
#bm-end .ec-agent{font-size:11px;line-height:1.25;letter-spacing:1px;font-weight:600;color:rgba(236,232,225,.75);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#bm-end .ec-name{font-size:clamp(14px,1.35vw,21px);line-height:1.3;font-weight:900;letter-spacing:.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#bm-end .ec.mvp .ec-name{color:#ffd76a}
#bm-end .ec-div{width:72%;height:1px;background:rgba(236,232,225,.32);margin:6px 0 5px;flex:none}
#bm-end .ec-label{font-size:10px;line-height:1.25;letter-spacing:.5px;color:rgba(236,232,225,.68);font-weight:500}
#bm-end .ec-score{display:block;line-height:1.05;margin:1px 0 2px;font-size:inherit;opacity:1}
#bm-end .ec-score b{font-size:clamp(22px,2.5vw,36px);font-weight:900;font-variant-numeric:tabular-nums;color:#f4f2ec}
#bm-end .ec-kda{font-size:clamp(13px,1.42vw,20px);line-height:1.25;font-weight:800;letter-spacing:.5px;color:#f4f2ec;opacity:1;font-variant-numeric:tabular-nums;white-space:nowrap}
#bm-end .e-continue{position:absolute;left:50%;bottom:4.2vh;transform:translateX(-50%);z-index:6;width:clamp(150px,13vw,214px);height:44px;padding:0;display:flex;align-items:center;justify-content:center;gap:8px;background:#eeece5;color:#0e1a1e;border:1px solid rgba(255,255,255,.75);font-family:inherit;font-size:13px;font-weight:800;letter-spacing:2px;clip-path:none;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.28);transition:.12s}
#bm-end .e-continue:hover{background:#fff;transform:translateX(-50%) scale(1.02)}
#bm-end .e-continue i{font-style:normal;font-size:18px;line-height:1;margin-top:-2px;opacity:.65}
#bm-end .e-mvp,#bm-end .e-board,#bm-end .estats{position:absolute!important;left:-9999px!important;top:-9999px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important}
#bm-end .e-actions{position:absolute;top:16px;right:20px;z-index:9;display:flex;gap:8px;margin:0}
#bm-end .e-actions button{height:30px;min-height:0;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;background:rgba(6,18,22,.45);color:#f1efe8;border:1px solid rgba(255,255,255,.38);font-family:inherit;font-size:11px;font-weight:800;letter-spacing:1px;clip-path:none;cursor:pointer;transition:.12s;box-shadow:none}
#bm-end .e-actions button:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.7)}
#bm-end .e-audio{position:absolute;right:18px;bottom:12px;z-index:4;font-size:9px;letter-spacing:.6px;opacity:.45;color:#ece8e1;pointer-events:none;margin:0}
/* 赛后总结阶段 */
#bm-end .end-summary{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;background:radial-gradient(ellipse 86% 62% at 50% 0%,#1a454d 0%,#0f2a34 38%,#08161e 74%,#050e14 100%)}
#bm-end .end-summary::before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(115deg,rgba(255,255,255,.02) 0 2px,transparent 2px 130px)}
#bm-end.stage-summary .end-showcase{display:none}
#bm-end.stage-showcase .end-summary{display:none}
#bm-end .sum-head{position:relative;z-index:2;flex:none;display:flex;flex-direction:column;align-items:center;padding-top:1.8vh}
#bm-end .sum-kicker{position:absolute;left:24px;top:18px;display:flex;flex-direction:column;gap:5px;font-size:11px;font-weight:800;letter-spacing:2px;color:rgba(236,232,225,.78);text-align:left}
#bm-end .sum-kicker span{font-size:9px;font-weight:600;letter-spacing:1px;opacity:.5}
#bm-end .sum-score{display:flex;align-items:baseline;gap:15px;line-height:1}
#bm-end .sum-score b{font-size:clamp(28px,4.2vh,46px);font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-1px}
#bm-end .sum-score b.b{color:#45f0cf}
#bm-end .sum-score b.r{color:#ff5563}
#bm-end .sum-score span{font-size:clamp(30px,4.6vh,50px);font-weight:900;letter-spacing:3px;color:#f3f1ea}
#bm-end .sum-tabs{display:flex;justify-content:space-between;gap:clamp(16px,3.5vw,48px);width:min(760px,86vw);margin-top:1vh;padding:0 34px;border-bottom:1px solid rgba(236,232,225,.14)}
#bm-end .sum-tab{position:relative;height:auto;margin:0;padding:7px 4px 10px;background:none;border:0;clip-path:none;color:rgba(236,232,225,.58);font-family:inherit;font-size:12px;font-weight:700;letter-spacing:1.5px;cursor:pointer;box-shadow:none}
#bm-end .sum-tab:hover{color:#f1efe8;background:none}
#bm-end .sum-tab.active{color:#f5f3ec;font-weight:800}
#bm-end .sum-tab.active::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:2px;background:#55d6c1;box-shadow:0 0 12px rgba(85,214,193,.65)}
#bm-end .sum-tab.active i{position:absolute;left:50%;bottom:-4px;width:6px;height:6px;background:#55d6c1;transform:translateX(-50%) rotate(45deg)}
#bm-end .sum-body{position:relative;z-index:2;flex:1;min-height:0;overflow-y:auto;width:min(1180px,92vw);margin:0 auto;padding:16px 0 78px;scrollbar-width:thin;scrollbar-color:rgba(236,232,225,.25) transparent}
#bm-end .sum-ov{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
#bm-end .sum-panel{background:rgba(8,20,27,.58);border:1px solid rgba(236,232,225,.11);padding:12px 16px 14px}
#bm-end .sum-ptitle{font-size:10px;letter-spacing:2.5px;text-align:center;color:rgba(236,232,225,.62);font-weight:800;margin-bottom:8px}
#bm-end .sum-line{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(236,232,225,.07);font-size:12px;color:rgba(236,232,225,.86)}
#bm-end .sum-line b{color:#ffd76a;font-weight:800}
#bm-end .sum-line b.teal-txt{color:#72e2cf}
#bm-end .sum-qmarks{display:inline-flex;gap:8px}
#bm-end .sum-qmarks i{width:15px;height:15px;border:1px solid rgba(236,232,225,.35);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:9px;color:#0b1a1e;transform:rotate(45deg)}
#bm-end .sum-qmarks i.on{background:#e9e6de;border-color:#fff}
#bm-end .sum-qmarks i.on::first-letter{display:block}
#bm-end .sum-prog{margin:9px 0}
#bm-end .sum-prog .lbl{display:flex;justify-content:space-between;gap:8px;font-size:11px;margin-bottom:4px;color:rgba(236,232,225,.82)}
#bm-end .sum-bar{height:5px;background:rgba(236,232,225,.14);overflow:hidden}
#bm-end .sum-bar i{display:block;height:100%;background:linear-gradient(90deg,#c9ae60,#f1dc9c)}
#bm-end .sum-bar.teal i{background:linear-gradient(90deg,#2fb59f,#7fe8d5)}
#bm-end .sum-totals{grid-column:1/-1;display:flex;justify-content:center;gap:8vw;padding-top:2px;text-align:center}
#bm-end .sum-tot label{display:block;font-size:10px;letter-spacing:1.5px;opacity:.55;margin-bottom:3px}
#bm-end .sum-tot b{font-size:26px;font-weight:900;color:#72e2cf;font-variant-numeric:tabular-nums}
#bm-end .sum-tot.gold b{color:#ffd76a}
#bm-end .sum-tablewrap{overflow-x:auto;background:rgba(7,16,22,.62);border:1px solid rgba(236,232,225,.1)}
#bm-end .sum-table{width:100%;min-width:840px;border-collapse:collapse;table-layout:fixed}
#bm-end .sum-table th{height:34px;padding:0 8px;background:rgba(10,23,31,.92);font-size:11px;font-weight:700;letter-spacing:1px;color:rgba(236,232,225,.68);text-align:center;border-bottom:1px solid rgba(236,232,225,.12)}
#bm-end .sum-table th:first-child{text-align:left;width:29%}
#bm-end .sum-table td{height:46px;padding:0 8px;text-align:center;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;color:#f1efe8;border-bottom:1px solid rgba(255,255,255,.055)}
#bm-end .sum-table tr.ally td{background:rgba(36,104,91,.56)}
#bm-end .sum-table tr.enemy td{background:rgba(108,37,48,.58)}
#bm-end .sum-table tr.me td{box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(255,255,255,.45)}
#bm-end .sum-table td.sum-namecell{text-align:left;display:flex;align-items:center;gap:8px;height:46px}
#bm-end .sum-rank{width:16px;font-size:10px;opacity:.5;flex:none;text-align:center}
#bm-end .sum-namecell .bm-av{width:34px;height:34px;flex:0 0 auto;border-radius:0;overflow:hidden;border:0;background:rgba(6,12,16,.5)}
#bm-end .sum-namecell .bm-av img{width:100%;height:100%;object-fit:cover;display:block}
#bm-end .sum-namecell .bm-av b{display:none}
#bm-end .sum-namecell .sn{display:flex;flex-direction:column;min-width:0;line-height:1.15}
#bm-end .sum-namecell .sn b{font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-end .sum-namecell .sn small{font-size:9px;opacity:.55;font-weight:600;margin-top:1px}
#bm-end .sum-tlwrap{padding:4px 0}
#bm-end .sum-tl-head{display:grid;grid-template-columns:48px 110px 1fr 76px;gap:12px;padding:0 12px 6px;font-size:10px;letter-spacing:1.5px;color:rgba(236,232,225,.5);font-weight:700}
#bm-end .sum-tl-head span:nth-child(4){text-align:right}
#bm-end .sum-tl{display:grid;grid-template-columns:1fr 1fr;gap:7px 16px}
#bm-end .sum-tlrow{display:flex;align-items:center;gap:10px;padding:8px 12px;background:rgba(8,20,27,.6);border-left:3px solid #3ff0c8;font-size:12px;min-width:0}
#bm-end .sum-tlrow.lose{border-left-color:#ff5563}
#bm-end .sum-tlnum{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(236,232,225,.14);font-size:10px;font-weight:800;flex:none}
#bm-end .sum-tlrow b{font-weight:800;white-space:nowrap}
#bm-end .sum-tlrow.win b{color:#6fe4d1}
#bm-end .sum-tlrow.lose b{color:#ff7b85}
#bm-end .sum-tlreason{opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-end .sum-tlscore{margin-left:auto;font-weight:800;font-variant-numeric:tabular-nums;opacity:.9;white-space:nowrap}
#bm-end .sum-empty{padding:40px 0;text-align:center;font-size:12px;opacity:.55}
#bm-end .sum-perf{display:grid;grid-template-columns:270px minmax(0,1fr);gap:18px;align-items:start}
#bm-end .sum-pcard{background:rgba(9,21,28,.72);border:1px solid rgba(236,232,225,.13);padding:16px 16px 14px;text-align:center}
#bm-end .sum-pav{display:flex;justify-content:center}
#bm-end .sum-pav .bm-av{width:72px;height:72px;border-radius:0;overflow:hidden;border:0;background:rgba(6,12,16,.5)}
#bm-end .sum-pav .bm-av img{width:100%;height:100%;object-fit:cover}
#bm-end .sum-pav .bm-av b{display:none}
#bm-end .sum-pname{font-size:16px;font-weight:900;margin-top:7px}
#bm-end .sum-pagent{font-size:10px;opacity:.55;letter-spacing:1px;margin-top:2px}
#bm-end .sum-plabel{font-size:10px;letter-spacing:1px;opacity:.55;margin-top:10px}
#bm-end .sum-pacs{font-size:44px;font-weight:900;line-height:1.1;color:#f4f2ec;font-variant-numeric:tabular-nums}
#bm-end .sum-pstats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 4px;margin-top:10px;padding-top:10px;border-top:1px solid rgba(236,232,225,.11)}
#bm-end .sum-pstats div{display:flex;flex-direction:column;gap:2px}
#bm-end .sum-pstats small{font-size:9px;opacity:.5}
#bm-end .sum-pstats b{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
#bm-end .sum-ptags{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin-top:10px}
#bm-end .sum-ptags span{padding:2px 7px;font-size:9px;font-weight:800;letter-spacing:1px;background:rgba(114,210,191,.16);border:1px solid rgba(114,210,191,.42);color:#8fe4d2}
#bm-end .sum-teambar .sum-barrow{display:grid;grid-template-columns:minmax(90px,150px) 1fr 36px;align-items:center;gap:10px;margin:9px 0}
#bm-end .sum-barrow .bn{display:flex;align-items:center;gap:6px;min-width:0}
#bm-end .sum-barrow .bn .bm-av{width:22px;height:22px;flex:none;border-radius:0;overflow:hidden;border:0}
#bm-end .sum-barrow .bn .bm-av img{width:100%;height:100%;object-fit:cover}
#bm-end .sum-barrow .bn .bm-av b{display:none}
#bm-end .sum-barrow .bn b{font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-end .sum-barrow em{font-style:normal;font-size:12px;font-weight:800;text-align:right;font-variant-numeric:tabular-nums}
#bm-end .sum-barrow.me .bn b{color:#ffd76a}
#bm-end .sum-advice{margin-top:12px;padding:9px 11px;background:rgba(236,232,225,.055);border-left:2px solid #d4b965;font-size:11.5px;line-height:1.7;color:rgba(236,232,225,.82)}
#bm-end .sum-advice b{display:block;font-size:10px;letter-spacing:2px;color:#ffd76a;margin-bottom:3px}
#bm-end .sum-backrow{position:absolute;left:26px;bottom:20px;z-index:7;display:flex;flex-direction:column;align-items:flex-start;gap:5px}
#bm-end .sum-back{height:32px;padding:0 12px;background:none;border:1px solid rgba(236,232,225,.3);color:rgba(236,232,225,.86);font-family:inherit;font-size:11px;font-weight:700;letter-spacing:1px;clip-path:none;cursor:pointer;box-shadow:none}
#bm-end .sum-back:hover{background:rgba(236,232,225,.12);color:#fff}
#bm-end.stage-summary .e-actions{top:auto;right:auto;left:50%;bottom:18px;transform:translateX(-50%);gap:10px}
#bm-end.stage-summary .e-actions button{height:42px;padding:0 34px;font-size:13px;letter-spacing:2px;background:#d2515c;color:#fff;border:1px solid rgba(255,255,255,.25);box-shadow:0 8px 22px rgba(0,0,0,.3)}
#bm-end.stage-summary .e-actions button:hover{background:#e6646f}
#bm-end.stage-summary .e-actions button.ghost{background:rgba(236,232,225,.1);color:#ece8e1;border-color:rgba(236,232,225,.3)}
#bm-end.stage-summary .e-actions button.ghost:hover{background:rgba(236,232,225,.2)}
#bm-end.stage-summary .e-audio{display:none}

/* ── S16.26 响应式：小高度横屏（含手机横屏 869×400）── */
@media (max-height:560px){
  #bm-pause .esc-head{height:42px}
  #bm-pause .esc-tab{padding:0 16px;font-size:10px;letter-spacing:1.2px}
  #bm-pause .esc-gear{top:5px;right:10px;width:30px;height:30px}
  #bm-pause .esc-gear svg{width:19px;height:19px}
  #bm-pause .esc-main{top:46px;bottom:48px;width:96vw}
  #bm-pause .esc-pane{padding:2px 0 4px}
  #bm-pause .esc-colhead{padding:0 8px 3px;font-size:8px;letter-spacing:1px}
  #bm-pause .esc-row{min-height:24px;padding:0 8px}
  #bm-pause .esc-rows{gap:1px}
  #bm-pause .esc-pinfo{gap:5px}
  #bm-pause .esc-pinfo .bm-av{width:20px;height:20px}
  #bm-pause .esc-pn b{font-size:9.5px}
  #bm-pause .esc-pn small{font-size:7.5px;margin-top:0}
  #bm-pause .esc-mini{height:16px;min-width:40px;padding:0 4px;font-size:7.5px}
  #bm-pause .esc-acts{gap:3px}
  #bm-pause .esc-comm{gap:6px}
  #bm-pause .esc-comm button{font-size:7.5px;gap:2px}
  #bm-pause .esc-comm button i{width:4px;height:4px}
  #bm-pause .esc-vol input[type=range]{width:48px;height:10px}
  #bm-pause .esc-vol b{font-size:7.5px;width:14px}
  #bm-pause .esc-tools{margin-top:3px;gap:10px;padding:0 4px}
  #bm-pause .esc-check{font-size:8.5px;gap:5px}
  #bm-pause .esc-check i{width:7px;height:7px}
  #bm-pause .esc-surrender{width:86px;height:22px;font-size:8.5px;letter-spacing:1px}
  #bm-pause .esc-scoretag{font-size:8px}
  #bm-pause .esc-bottom{bottom:6px}
  #bm-pause .esc-close{min-width:152px;height:30px;font-size:10px;letter-spacing:1.5px;padding:0 14px}
  #bm-pause .esc-close kbd{font-size:7px;padding:2px 3px}
  #bm-pause .esc-form{padding:0 0 6px}
  #bm-pause .esc-sec{margin:5px 0 3px;padding-bottom:3px;font-size:8px}
  #bm-pause .esc-row2{min-height:28px;padding:2px 10px;font-size:10px}
  #bm-pause .esc-rng{flex-basis:260px}
  #bm-pause .esc-rng b{font-size:10px;width:34px}
  #bm-pause .esc-switch{height:20px;min-width:70px;font-size:9px;padding:0 7px 0 3px}
  #bm-pause .esc-switch i{width:14px;height:14px}
  #bm-pause .esc-select{height:22px;font-size:10px;min-width:86px}
  #bm-pause .esc-form-note{font-size:8.5px;padding-top:5px;line-height:1.5}
  #bm-pause .esc-ch-prev{height:130px;margin-top:8px}
  #bm-pause .esc-panel{padding:12px 20px 8px;gap:4px;width:min(300px,80vw)}
  #bm-pause .esc-gbtn{height:28px;font-size:10px}
  #bm-pause .esc-gap{height:9px}
  #bm-pause .esc-ver{font-size:7px;margin-top:1px}
  #bm-pause .esc-confirmbox{padding:12px 18px 10px}
  #bm-pause .esc-confirmbox .ed-title{font-size:13px}
  #bm-pause .esc-confirmbox p{font-size:9px;line-height:1.55}
  #bm-pause .esc-confirmbox .ed-acts{margin-top:5px}
  #bm-pause .esc-confirmbox .ed-acts button{height:26px;min-width:96px;font-size:10px}
  #bm-end .end-meta{left:8px;top:5px}
  #bm-end .end-kicker{font-size:7px;letter-spacing:1.2px}
  #bm-end .etitle{font-size:8px;letter-spacing:.6px}
  #bm-end .escore-b,#bm-end .escore-r{top:5.5vh;font-size:38px}
  #bm-end .escore-b{left:5vw}#bm-end .escore-r{right:5vw}
  #bm-end .end-bgword{top:0;font-size:min(38vh,25vw);letter-spacing:.06em}
  #bm-end .end-stage{width:94vw;gap:1vw}
  #bm-end .ec-portrait{height:76vh;bottom:0}
  #bm-end .ec.mvp .ec-portrait{height:80vh;bottom:0}
  #bm-end .ec-info{bottom:18.5vh;height:33vh;min-height:0;max-height:none;padding:4px 3px 3px}
  #bm-end .ec-agent{font-size:8px;letter-spacing:.2px}
  #bm-end .ec-name{font-size:11.5px;letter-spacing:0}
  #bm-end .ec-div{margin:2px 0;width:66%}
  #bm-end .ec-label{font-size:7px;letter-spacing:0}
  #bm-end .ec-score{margin:0}
  #bm-end .ec-score b{font-size:17px}
  #bm-end .ec-kda{font-size:10px;letter-spacing:0}
  #bm-end .ec-mvp{width:62px;height:22px;font-size:12px;letter-spacing:1px}
  #bm-end .ec-info::before{width:5px;height:5px;top:-3px}
  #bm-end .e-continue{bottom:6px;width:118px;height:28px;font-size:9.5px;letter-spacing:1px}
  #bm-end .e-continue i{font-size:13px}
  #bm-end .e-actions{top:5px;right:8px;gap:5px}
  #bm-end .e-actions button{height:22px;padding:0 8px;font-size:8.5px;letter-spacing:.5px}
  #bm-end .e-audio{display:none}
  #bm-end .sum-head{padding-top:2px}
  #bm-end .sum-kicker{left:10px;top:6px;font-size:8px;letter-spacing:1px;gap:1px}
  #bm-end .sum-kicker span{font-size:7px}
  #bm-end .sum-score{gap:9px}
  #bm-end .sum-score b{font-size:22px}
  #bm-end .sum-score span{font-size:24px;letter-spacing:2px}
  #bm-end .sum-tabs{margin-top:2px;width:min(520px,80vw);padding:0 10px}
  #bm-end .sum-tab{padding:3px 2px 5px;font-size:9px;letter-spacing:1px}
  #bm-end .sum-body{width:95vw;padding:6px 0 46px}
  #bm-end .sum-ov{gap:7px}
  #bm-end .sum-panel{padding:5px 8px 6px}
  #bm-end .sum-ptitle{font-size:7.5px;margin-bottom:3px;letter-spacing:1.5px}
  #bm-end .sum-line{font-size:8px;padding:2px 0}
  #bm-end .sum-prog{margin:3px 0}
  #bm-end .sum-prog .lbl{font-size:7.5px;margin-bottom:2px}
  #bm-end .sum-totals{padding-top:0}
  #bm-end .sum-tot label{font-size:7px;margin-bottom:0}
  #bm-end .sum-tot b{font-size:15px}
  #bm-end .sum-qmarks i{width:9px;height:9px;font-size:6px}
  #bm-end .sum-table th{height:22px;font-size:8px;padding:0 4px}
  #bm-end .sum-table td{height:29px;font-size:9px;padding:0 4px}
  #bm-end .sum-table td.sum-namecell{height:29px;gap:5px}
  #bm-end .sum-namecell .bm-av{width:22px;height:22px}
  #bm-end .sum-namecell .sn b{font-size:9px}
  #bm-end .sum-namecell .sn small{font-size:7px}
  #bm-end .sum-rank{width:10px;font-size:7px}
  #bm-end .sum-tl{grid-template-columns:1fr 1fr;gap:3px 8px}
  #bm-end .sum-tlrow{padding:4px 6px;font-size:8px;gap:5px}
  #bm-end .sum-tlnum{width:15px;height:15px;font-size:7px}
  #bm-end .sum-tl-head{display:none}
  #bm-end .sum-perf{grid-template-columns:170px 1fr;gap:8px}
  #bm-end .sum-pcard{padding:6px 8px}
  #bm-end .sum-pav .bm-av{width:38px;height:38px}
  #bm-end .sum-pname{font-size:11px;margin-top:2px}
  #bm-end .sum-pagent{font-size:7px;margin-top:0}
  #bm-end .sum-plabel{font-size:7px;margin-top:4px}
  #bm-end .sum-pacs{font-size:24px}
  #bm-end .sum-pstats{margin-top:4px;padding-top:4px;gap:2px}
  #bm-end .sum-pstats small{font-size:6.5px}
  #bm-end .sum-pstats b{font-size:9px}
  #bm-end .sum-ptags{margin-top:4px;gap:3px}
  #bm-end .sum-ptags span{font-size:6.5px;padding:1px 4px}
  #bm-end .sum-teambar .sum-barrow{margin:4px 0;grid-template-columns:minmax(70px,120px) 1fr 26px;gap:5px}
  #bm-end .sum-barrow .bn .bm-av{width:15px;height:15px}
  #bm-end .sum-barrow .bn b{font-size:8px}
  #bm-end .sum-barrow em{font-size:8px}
  #bm-end .sum-advice{margin-top:4px;padding:4px 6px;font-size:8px;line-height:1.45}
  #bm-end .sum-advice b{font-size:7px;margin-bottom:1px}
  #bm-end .sum-backrow{left:8px;bottom:6px;gap:2px}
  #bm-end .sum-back{height:24px;padding:0 8px;font-size:8.5px}
  #bm-end .sum-backrow .e-xp{display:none}
  #bm-end.stage-summary .e-actions{bottom:5px;gap:6px}
  #bm-end.stage-summary .e-actions button{height:28px;padding:0 16px;font-size:10px;letter-spacing:1px}
}
/* ── S16.26 响应式：竖屏 / 窄屏（含 390×844）── */
@media (max-width:640px){
  #bm-pause .esc-head{height:44px}
  #bm-pause .esc-tabs{left:0;transform:none;padding:0 38px 0 4px;overflow-x:auto;max-width:100%;scrollbar-width:none}
  #bm-pause .esc-tabs::-webkit-scrollbar{display:none}
  #bm-pause .esc-tab{padding:0 9px;font-size:10px;letter-spacing:.8px;flex:none}
  #bm-pause .esc-gear{position:fixed;right:8px;top:7px;background:rgba(8,14,19,.82);width:30px;height:30px}
  #bm-pause .esc-main{top:48px;bottom:56px;width:95vw}
  #bm-pause .esc-colhead,#bm-pause .esc-row{grid-template-columns:minmax(92px,1.2fr) 88px 76px 58px}
  #bm-pause .esc-colhead{padding:2px 5px 5px;font-size:7px;letter-spacing:.5px}
  #bm-pause .esc-row{min-height:31px;padding:0 5px}
  #bm-pause .esc-rows{gap:2px}
  #bm-pause .esc-pinfo{gap:4px}
  #bm-pause .esc-pinfo .bm-av{width:23px;height:23px}
  #bm-pause .esc-pn b{font-size:9.5px}
  #bm-pause .esc-pn small{font-size:7.5px}
  #bm-pause .esc-acts{gap:2px}
  #bm-pause .esc-mini{height:19px;min-width:34px;padding:0 3px;font-size:7.5px;letter-spacing:0}
  #bm-pause .esc-comm{gap:3px}
  #bm-pause .esc-comm button{font-size:7.5px;gap:2px;padding:1px 0}
  #bm-pause .esc-comm button i{width:4px;height:4px;border-width:1px}
  #bm-pause .esc-vol{gap:2px}
  #bm-pause .esc-vol input[type=range]{width:34px}
  #bm-pause .esc-vol b{width:14px;font-size:7.5px}
  #bm-pause .esc-tools{flex-wrap:wrap;gap:6px 10px;margin-top:6px;padding:0 4px}
  #bm-pause .esc-check{font-size:9px}
  #bm-pause .esc-surrender{width:84px;height:24px;font-size:9px}
  #bm-pause .esc-scoretag{width:100%;margin-left:0;font-size:8.5px}
  #bm-pause .esc-bottom{bottom:10px}
  #bm-pause .esc-close{min-width:170px;height:36px;font-size:11px;letter-spacing:1.5px;padding:0 14px}
  #bm-pause .esc-close kbd{font-size:8px;padding:2px 4px}
  #bm-pause .esc-toast{bottom:58px;font-size:10px;white-space:nowrap}
  #bm-pause .esc-form{padding:2px 0 10px}
  #bm-pause .esc-sec{margin:8px 0 4px;font-size:8.5px}
  #bm-pause .esc-row2{min-height:40px;padding:5px 8px;font-size:11.5px;gap:8px}
  #bm-pause .esc-rng{flex:0 1 196px;gap:7px}
  #bm-pause .esc-rng b{width:34px;font-size:11px}
  #bm-pause .esc-switch{min-width:76px;height:24px;font-size:9.5px}
  #bm-pause .esc-switch i{width:16px;height:16px}
  #bm-pause .esc-ch-layout{grid-template-columns:1fr;gap:8px}
  #bm-pause .esc-ch-prev{height:112px;margin-top:4px;order:-1}
  #bm-pause .esc-form-note{font-size:9.5px;line-height:1.6;padding-top:7px}
  #bm-pause .esc-panel{width:88vw;padding:18px 18px 12px}
  #bm-pause .esc-gbtn{height:38px;font-size:12px}
  #bm-pause .esc-confirmbox p{font-size:11px}
  #bm-end .end-meta{left:8px;top:10px}
  #bm-end .end-kicker{font-size:7px;letter-spacing:1px}
  #bm-end .etitle{font-size:8.5px;letter-spacing:.4px}
  #bm-end .escore-b,#bm-end .escore-r{top:8.5vh;font-size:34px;letter-spacing:-1px}
  #bm-end .escore-b{left:12px}#bm-end .escore-r{right:12px}
  #bm-end .end-bgword{top:7.5vh;font-size:34vw;letter-spacing:0}
  #bm-end .end-stage{width:96vw;gap:1.1vw}
  #bm-end .ec-portrait{height:62vh;bottom:8vh}
  #bm-end .ec.mvp .ec-portrait{height:65vh;bottom:7vh}
  #bm-end .ec-info{bottom:18vh;height:20vh;min-height:0;max-height:none;padding:5px 2px 4px}
  #bm-end .ec-agent{font-size:7.5px;letter-spacing:0}
  #bm-end .ec-name{font-size:10px;letter-spacing:0}
  #bm-end .ec-div{width:64%;margin:3px 0}
  #bm-end .ec-label{font-size:6.5px;letter-spacing:0}
  #bm-end .ec-score b{font-size:17px}
  #bm-end .ec-kda{font-size:8.5px;letter-spacing:0}
  #bm-end .ec-mvp{width:52px;height:20px;font-size:10px;letter-spacing:.5px}
  #bm-end .ec-info::before{width:5px;height:5px;top:-3px}
  #bm-end .e-continue{bottom:2.2vh;width:140px;height:36px;font-size:11px}
  #bm-end .e-actions{top:12px;right:10px;gap:4px}
  #bm-end .e-actions button{height:24px;padding:0 8px;font-size:8.5px;letter-spacing:.4px}
  #bm-end .e-audio{display:none}
  #bm-end.stage-summary .e-actions{bottom:9px}
  #bm-end.stage-summary .e-actions button{height:32px;padding:0 18px;font-size:10.5px}
  #bm-end .sum-head{padding-top:12px}
  #bm-end .sum-kicker{left:10px;top:8px;font-size:8.5px;letter-spacing:1px}
  #bm-end .sum-kicker span{font-size:7px}
  #bm-end .sum-score{gap:10px}
  #bm-end .sum-score b{font-size:28px}
  #bm-end .sum-score span{font-size:30px}
  #bm-end .sum-tabs{width:92vw;padding:0 6px;margin-top:4px;gap:0}
  #bm-end .sum-tab{padding:6px 2px 8px;font-size:10px;letter-spacing:.5px;flex:1}
  #bm-end .sum-body{width:94vw;padding:8px 0 54px}
  #bm-end .sum-ov{grid-template-columns:1fr;gap:8px}
  #bm-end .sum-panel{padding:9px 11px}
  #bm-end .sum-line{font-size:10.5px;padding:4px 0}
  #bm-end .sum-prog .lbl{font-size:9.5px}
  #bm-end .sum-totals{gap:6vw}
  #bm-end .sum-tot label{font-size:8px}
  #bm-end .sum-tot b{font-size:18px}
  #bm-end .sum-table{min-width:720px}
  #bm-end .sum-tl{grid-template-columns:1fr;gap:5px}
  #bm-end .sum-tl-head{display:none}
  #bm-end .sum-tlrow{padding:7px 9px;font-size:10px}
  #bm-end .sum-perf{grid-template-columns:1fr;gap:8px}
  #bm-end .sum-pcard{padding:10px}
  #bm-end .sum-pav .bm-av{width:50px;height:50px}
  #bm-end .sum-pname{font-size:13px}
  #bm-end .sum-pacs{font-size:32px}
  #bm-end .sum-pstats{grid-template-columns:repeat(6,1fr);gap:2px}
  #bm-end .sum-pstats small{font-size:7px}
  #bm-end .sum-pstats b{font-size:11px}
  #bm-end .sum-advice{font-size:10px;padding:7px 8px}
  #bm-end .sum-backrow{left:8px;bottom:12px;gap:0}
  #bm-end .sum-back{height:26px;font-size:9px;padding:0 8px}
  #bm-end .sum-backrow .e-xp{display:none}
}
`;