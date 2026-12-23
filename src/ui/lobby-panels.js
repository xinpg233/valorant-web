// S16.92 端瓦大厅二级界面：每日奖励 / 任务 / 更新公告 / 邮件
// 官方端瓦里主界面顶部的这些入口点开后都有独立面板；旧版只是静态文字或误跳其它页面，这里按官方深色战术面板风格补全。
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七'];

function shellPanel({ id, kicker, title, en, body, foot = '' }) {
  return `<div class="hm-modal hm-panel-overlay" id="${id}" data-panel-root>
    <div class="hm-panelbox" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="hm-ph">
        <div class="hm-ptitle"><small>${esc(kicker)}</small><h2>${esc(title)}<i>${esc(en)}</i></h2></div>
        <button class="hm-pclose" data-panel-close aria-label="关闭">✕</button>
      </header>
      <div class="hm-pbody scroll">${body}</div>
      ${foot ? `<footer class="hm-pfoot">${foot}</footer>` : ''}
    </div>
  </div>`;
}

// 每日奖励（官方 DAILIES 面板：4 个菱形检查点 + 首胜 + 奖励说明）
export function dailiesPanelHTML(save) {
  const matches = Number(save.career?.matches || 0);
  const done = Math.min(4, matches % 5);
  const claimedKey = new Date().toISOString().slice(0, 10);
  const claimed = save.profile?._dailyClaimed === claimedKey;
  const canClaim = done >= 4 && !claimed;
  const diamonds = [1, 2, 3, 4].map((n, i) => {
    const complete = i < done;
    const current = i === done;
    return `<div class="hm-dm ${complete ? 'done' : ''} ${current ? 'cur' : ''}">
      <span>${complete ? '✓' : n}</span>
      ${i < 3 ? '<i class="hm-dline"></i>' : ''}
    </div>`;
  }).join('');
  const body = `
    <section class="hm-dsec hm-dfirst">
      <div class="hm-drow">
        <span class="hm-dcheck">◇</span>
        <div><b>首胜奖励</b><small>FIRST WIN OF THE DAY</small></div>
        <em>${matches > 0 ? '今日已领取' : '今日可用'}</em>
      </div>
      <div class="hm-drow hm-dreward"><span>任意对战模式获胜一场</span><b>+1,000 账号经验</b></div>
    </section>
    <section class="hm-dsec">
      <div class="hm-dhead"><b>每日检查点</b><small>DAILIES · 每日 00:00 刷新</small><em>完成 ${done} / 4</em></div>
      <div class="hm-dtrack">${diamonds}</div>
      <div class="hm-dmeta"><span>每完成一场对局点亮 1 格</span><span>每格 +200 经验 · 4 格额外 +150 王国币</span></div>
    </section>
    <section class="hm-dsec">
      <div class="hm-dhead"><b>奖励明细</b><small>REWARDS</small></div>
      <div class="hm-dtable">
        <div><span>每日检查点 1–4</span><b>+200 经验 / 格</b></div>
        <div><span>全部 4 格完成</span><b>+150 <img src="assets/ui/currency/kingdom.png" alt=""> 王国币</b></div>
        <div><span>当日首胜</span><b>+1,000 账号经验</b></div>
      </div>
    </section>
    <div class="hm-dnote">对局结束自动计入进度。已完成的对局数：${matches} 场。</div>`;
  const foot = `<button class="hm-pbtn ghost" data-panel-close>关闭</button>
    <button class="hm-pbtn primary" id="hm-daily-claim" ${canClaim ? '' : 'disabled'}>${claimed ? '今日已领取 150 王国币' : (done >= 4 ? '领取 150 王国币' : `还差 ${4 - done} 格点亮`)}</button>`;
  return shellPanel({ id: 'hm-panel-dailies', kicker: 'DAILIES', title: '每日奖励', en: 'CHECKPOINTS', body, foot });
}

// 任务（官方任务页：每日 / 每周任务列表 + 进度条 + 经验奖励）
export function missionsPanelHTML(save) {
  const c = save.career || {};
  const matches = Number(c.matches || 0), wins = Number(c.wins || 0), kills = Number(c.kills || 0);
  const daily = [
    { name: '进行 1 场对局', en: 'PLAY 1 MATCH', cur: Math.min(1, matches), max: 1, xp: 200 },
    { name: '完成 4 个每日检查点', en: 'COMPLETE 4 DAILIES', cur: Math.min(4, matches % 5 === 0 && matches > 0 ? 4 : matches % 5), max: 4, xp: 150, kc: true },
  ];
  const weekly = [
    { name: '完成 10 场对局', en: 'PLAY 10 MATCHES', cur: Math.min(10, matches), max: 10, xp: 1000 },
    { name: '赢得 3 场对局', en: 'WIN 3 MATCHES', cur: Math.min(3, wins), max: 3, xp: 1500 },
    { name: '累计击杀 30 名敌人', en: 'GET 30 KILLS', cur: Math.min(30, kills), max: 30, xp: 1200 },
  ];
  const row = (t) => {
    const pct = Math.round(t.cur / t.max * 100);
    const done = t.cur >= t.max;
    return `<div class="hm-task ${done ? 'done' : ''}">
      <div class="hm-tk-ico"><span>${done ? '✓' : '◇'}</span></div>
      <div class="hm-tk-main"><b>${esc(t.name)}</b><small>${esc(t.en)}</small>
        <div class="hm-tkbar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="hm-tk-num">${t.cur} / ${t.max}</div>
      <div class="hm-tk-xp">+${t.xp.toLocaleString('en-US')} ${t.kc ? '王国币' : '经验'}</div>
    </div>`;
  };
  const body = `
    <div class="hm-tabs"><button class="on">任务</button><span>每日与每周任务会在服务器时间 00:00 刷新</span></div>
    <section class="hm-dsec">
      <div class="hm-dhead"><b>每日任务</b><small>DAILY MISSIONS</small><em>${daily.filter(t => t.cur >= t.max).length} / ${daily.length}</em></div>
      ${daily.map(row).join('')}
    </section>
    <section class="hm-dsec">
      <div class="hm-dhead"><b>每周任务</b><small>WEEKLY MISSIONS</small><em>${weekly.filter(t => t.cur >= t.max).length} / ${weekly.length}</em></div>
      ${weekly.map(row).join('')}
    </section>`;
  return shellPanel({ id: 'hm-panel-missions', kicker: 'MISSIONS', title: '任务', en: 'TASK CENTER', body, foot: `<button class="hm-pbtn ghost" data-panel-close>关闭</button>` });
}

// 更新公告（官方 Patch Notes 页面风格）
export function patchPanelHTML() {
  const body = `
    <div class="hm-patchhero" style="background-image:url('assets/ui/playercards/valorant_wide.jpg')">
      <div class="hm-patchscrim"></div>
      <small>PATCH NOTES · 13.11</small>
      <h1>更新公告</h1>
      <span>2026 年 12 月 23 日 · 客户端更新</span>
    </div>
    <div class="hm-patchbody">
      <section><h3>特工与技能</h3>
        <p><b>捷风 · 瞬云：</b>烟雾改用更接近官方的灰蓝体积烟团，边缘柔和、内部有翻滚层次；投掷到落点后持续 7 秒。</p>
        <p><b>技能音效：</b>统一按响度校平官方采样，修正了部分技能音过轻、延迟与音量对不上的问题。</p>
      </section>
      <section><h3>地图</h3>
        <p><b>亚海悬城：</b>补上官方体素碰撞的 28 处可行走缺口（A 点高台/箱顶、B 点箱顶、中区平台等），不会再从镂空处掉下去；若不慎跌出地图会自动拉回安全位置。</p>
      </section>
      <section><h3>武器与音效</h3>
        <p><b>枪声：</b>20 把武器改用官方独立开火采样，取消叠加的闷响合成层，枪声不再跑调，加入尾部淡出避免“咔”声。</p>
        <p><b>击杀音：</b>移除重复播放的击杀确认音，只保留官方击杀横幅采样。</p>
        <p><b>镭切 EX.O Edge：</b>官方第一人称动作、刀光、刀身隐藏与官方音效整套保留。</p>
      </section>
      <section><h3>界面</h3>
        <p>大厅新增「每日奖励」「任务」「更新公告」「邮件」二级面板，点击顶部入口即可查看；商店、收藏、通行证、生涯、设置页签均可直接进入。</p>
      </section>
      <section><h3>已知问题</h3>
        <p>• 极少数低配设备首次加载官方地图资源较慢，加载页会自动等待，不会卡死。</p>
      </section>
    </div>`;
  return shellPanel({ id: 'hm-panel-patch', kicker: 'NEWS', title: '更新公告', en: '13.11', body, foot: `<button class="hm-pbtn primary" data-panel-close>知道了</button>` });
}

// 邮件（官方收件箱：发件人 / 主题 / 正文，点击展开）
export function mailPanelHTML(save) {
  const name = esc(save.profile?.name || '新晋特工');
  const mails = [
    { from: '瓦罗紫特运营团队', subj: '欢迎来到瓦罗紫特', time: '今天', body: `欢迎，${name}！<br>这里是无畏契约同人网页复刻版。点击大厅顶部图标可以进入生涯、收藏、商店与通行证；左侧可以选择模式、进入靶场或官方原图场景。<br>祝你游戏愉快。` },
    { from: '每日奖励', subj: '每日检查点已刷新', time: '今天', body: '今日 4 个检查点已刷新。完成任意对局即可点亮 1 格，全部点亮后可领取 150 王国币与额外经验。点击大厅「每日奖励」查看进度。' },
    { from: '客户端更新', subj: '13.11 版本更新说明', time: '今天', body: '本次更新修正了枪声/技能音音量与延迟问题，补上了亚海悬城官方地图的碰撞缺口，并新增每日奖励、任务、邮件与更新公告面板。<br>点击大厅右侧「更新公告」查看完整内容。' },
  ];
  const body = `<div class="hm-mailtabs"><button class="on">全部邮件</button><span>共 ${mails.length} 封 · 未读 ${mails.filter((m, i) => i === 0).length}</span></div>
    <div class="hm-maillist">${mails.map((m, i) => `<details class="hm-mail" ${i === 0 ? 'open' : ''}>
      <summary><span class="hm-mdot"></span><div class="hm-mfrom"><b>${esc(m.from)}</b><small>${esc(m.subj)}</small></div><em>${esc(m.time)}</em></summary>
      <div class="hm-mbody">${m.body}</div>
    </details>`).join('')}</div>`;
  return shellPanel({ id: 'hm-panel-mail', kicker: 'MAIL', title: '邮件', en: 'INBOX', body, foot: `<button class="hm-pbtn ghost" data-panel-close>关闭</button>` });
}

// 面板打开 / 关闭的通用逻辑（点击遮罩、✕、关闭按钮、Esc 均可关闭）
export function bindPanelClose(rootEl) {
  const overlay = rootEl.querySelector('[data-panel-root]');
  if (!overlay) return () => {};
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  overlay.querySelectorAll('[data-panel-close]').forEach(b => b.addEventListener('click', close));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  return close;
}
