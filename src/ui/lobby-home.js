// S16.6 国服大厅主页（按 docs/refs/s16/lobby-reference.png 还原）
// 1600×900 固定舞台，按视口等比 cover 缩放（fit 在 shell.js bind('menu') 里设置 --s）。
// 布局坐标取自 2559×1439 参考截图 × 0.625（去掉 80px 黑边后换算到 1600×900）。

export const LOBBY_ICONS = {
  v: `<svg viewBox="0 0 32 28"><path d="M1.5 1h10L23 27H13L1.5 1Z"/><path d="M20 1h10.5l-5.3 12.6H14.8L20 1Z"/></svg>`,
  career: `<svg viewBox="0 0 24 24"><path d="M14.8 2.2 21.8 9.2 9.2 21.8 2.2 14.8 14.8 2.2Zm-.9 4.2-7.5 7.5 2.3 2.3 7.5-7.5-2.3-2.3Z"/><path d="m12.2 9.4 2.4 2.4-2.4 2.4-2.4-2.4 2.4-2.4Z"/></svg>`,
  agents: `<svg viewBox="0 0 24 24"><path d="M12 3c4.6 0 8 2.6 8 6.4 0 1.5-.5 2.8-1.4 3.9L13 21h-2l-5.6-7.7A6.6 6.6 0 0 1 4 9.4C4 5.6 7.4 3 12 3Zm-4.1 5.2-.9.8c.2.7 0 1.4-.5 1.7-.4.3-1 .2-1.3-.2l-.9.7c.7.9 1.9 1.1 2.8.5 1-.6 1.4-2 .8-3.5Zm8.2 0c-.6 1.5-.2 2.9.8 3.5.9.6 2.1.4 2.8-.5l-.9-.7c-.3.4-.9.5-1.3.2-.5-.3-.7-1-.5-1.7l-.9-.8Z"/><path d="M9 12.4h6l-1.2 2.2h-3.6L9 12.4Z"/></svg>`,
  pass: `<svg viewBox="0 0 24 24"><path d="M7 2h3l2 5h-3L7 2Zm7 0h3l-2 5h-3l2-5Z"/><path d="M12 7a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 2.4a4.1 4.1 0 1 0 0 8.2 4.1 4.1 0 0 0 0-8.2Z"/><path d="m12 10.4.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3.9-1.9Z"/></svg>`,
  store: `<svg viewBox="0 0 24 24"><path d="M8 8V6.5a4 4 0 0 1 8 0V8h3.2v13H4.8V8H8Zm2 0h4V6.5a2 2 0 0 0-4 0V8Z"/></svg>`,
  cart: `<svg viewBox="0 0 24 24"><path d="M2 3h3.2l2.3 11h10.8l2.3-8H6.4L5.7 4H2V3Zm6.6 12.8a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Zm8.2 0a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Z"/></svg>`,
  diamond: `<svg viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12 12 2Zm0 5L7 12l5 5 5-5-5-5Z"/></svg>`,
  mail: `<svg viewBox="0 0 24 24"><path d="M2 5h20v14H2V5Zm2 2v.4l8 5.6 8-5.6V7H4Zm16 3.1-7.2 5a1.4 1.4 0 0 1-1.6 0L4 10.1V17h16v-6.9Z"/></svg>`,
  ticket: `<svg viewBox="0 0 24 24"><path d="M2 5h20v5.2a2 2 0 0 0 0 3.6V19H2v-5.2a2 2 0 0 0 0-3.6V5Zm9.6 3.4-1.3 2.8-3 .4 2.2 2.1-.5 3 2.6-1.5 2.6 1.5-.5-3 2.2-2.1-3-.4-1.3-2.8Z"/></svg>`,
  vp: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 8.4h2.7l2.3 5.8 2.3-5.8H17l-3.8 8.6h-2.4L7 8.4Z"/></svg>`,
  rp: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.8 7.4h4.4c1.9 0 3.2 1 3.2 2.7 0 1.2-.7 2.1-1.8 2.5l2.2 4.3h-2.5l-1.9-3.9h-1.4v3.9H8.8V7.4Zm2.2 1.8v2.2h1.9c.8 0 1.3-.4 1.3-1.1s-.5-1.1-1.3-1.1H11Z"/></svg>`,
  kingdom: `<svg viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12 12 2Zm0 2.7L4.7 12 12 19.3 19.3 12 12 4.7Z"/><path d="M9.2 8h2v3.3L13.7 8h2.5l-3 3.8 3.2 4.2h-2.5l-2-2.9-.7.9V16h-2V8Z"/></svg>`,
  gear: `<svg viewBox="0 0 24 24"><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-1.7-1l-.4-2.4h-4l-.4 2.4a7.5 7.5 0 0 0-1.7 1l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.3-.9c.5.4 1.1.8 1.7 1l.4 2.4h4l.4-2.4c.6-.3 1.2-.6 1.7-1l2.3.9 2-3.4-2-1.5ZM12 15.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Z"/></svg>`,
  range: `<svg viewBox="0 0 24 24"><path d="M11 2h2v5.1a5 5 0 0 1 3.9 3.9H22v2h-5.1a5 5 0 0 1-3.9 3.9V22h-2v-5.1A5 5 0 0 1 7.1 13H2v-2h5.1A5 5 0 0 1 11 7.1V2Zm1 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>`,
  official: `<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-2.6a15.6 15.6 0 0 0-1.4-3.1A8.1 8.1 0 0 1 18.9 8ZM12 4.2c.7 1 1.3 2.3 1.7 3.8h-3.4c.4-1.5 1-2.8 1.7-3.8ZM4.3 14a8.2 8.2 0 0 1 0-4h3a16.5 16.5 0 0 0 0 4h-3Zm.8 2h2.6c.3 1.1.8 2.2 1.4 3.1A8.1 8.1 0 0 1 5.1 16Zm2.6-8H5.1a8.1 8.1 0 0 1 4-3.1A15.6 15.6 0 0 0 7.7 8ZM12 19.8c-.7-1-1.3-2.3-1.7-3.8h3.4c-.4 1.5-1 2.8-1.7 3.8ZM14.1 14H9.9a14 14 0 0 1 0-4h4.2a14 14 0 0 1 0 4Zm.8 5.1c.6-.9 1.1-2 1.4-3.1h2.6a8.1 8.1 0 0 1-4 3.1ZM16.7 14a16.5 16.5 0 0 0 0-4h3a8.2 8.2 0 0 1 0 4h-3Z"/></svg>`,
  chat: `<svg viewBox="0 0 24 24"><path d="M3 4h18v12H9.4L4.5 20v-4H3V4Z"/><g fill="#0d1822"><circle cx="8" cy="10" r="1.4"/><circle cx="12" cy="10" r="1.4"/><circle cx="16" cy="10" r="1.4"/></g></svg>`,
  exit: `<svg viewBox="0 0 24 24"><path d="M10 4H4v16h6v-2H6V6h4V4Z"/><path d="m14 7-1.4 1.4L15.2 11H9v2h6.2l-2.6 2.6L14 17l5-5-5-5Z"/></svg>`,
  lock: `<svg viewBox="0 0 24 24"><path d="M12 2a4.5 4.5 0 0 1 4.5 4.5V9H18v11H6V9h1.5V6.5A4.5 4.5 0 0 1 12 2Zm0 2a2.5 2.5 0 0 0-2.5 2.5V9h5V6.5A2.5 2.5 0 0 0 12 4Zm0 8.2a1.7 1.7 0 0 0-.8 3.2V17h1.6v-1.6a1.7 1.7 0 0 0-.8-3.2Z"/></svg>`,
  people: `<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM5.5 6.5a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Zm13 0a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8ZM12 10.6c3 0 5.4 1.7 5.4 4.2V19H6.6v-4.2c0-2.5 2.4-4.2 5.4-4.2ZM5 12.4c1.9 0 3.4 1 3.9 2.5V19H2v-3.4c0-1.8 1.3-3.2 3-3.2Zm14 0c1.7 0 3 1.4 3 3.2V19h-6.9v-4.1c.5-1.5 2-2.5 3.9-2.5Z"/></svg>`,
  wifi: `<svg viewBox="0 0 24 24"><path d="M12 19.5a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Zm-4.6-4.2a6.7 6.7 0 0 1 9.2 0l-1.5 1.5a4.6 4.6 0 0 0-6.2 0l-1.5-1.5Zm-3-3a10.8 10.8 0 0 1 15.2 0L18.1 13.8a8.7 8.7 0 0 0-12.2 0l-1.5-1.5Z"/></svg>`,
  mute: `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4V9Zm12.6.2 1.4-1.4 2 2 2-2 1.4 1.4-2 2 2 2-1.4 1.4-2-2-2 2-1.4-1.4 2-2-2-2Z"/></svg>`,
  chev: `<svg viewBox="0 0 24 24"><path d="M12 2 2.5 11.5H6.4L12 5.9l5.6 5.6h3.9L12 2Zm0 7.2L2.5 18.7H6.4L12 13.1l5.6 5.6h3.9L12 9.2Z"/></svg>`,
  bars: `<svg viewBox="0 0 24 24"><path d="M2 5h20v3.4H2V5Zm0 5.3h20v3.4H2v-3.4ZM2 15.6h20V19H2v-3.4Z"/></svg>`,
  mode: `<svg viewBox="0 0 24 24"><path d="M12 2 22 20H2L12 2Zm0 5.4L7.1 18h9.8L12 7.4Z"/><circle cx="12" cy="14" r="2"/></svg>`,
  swirl: `<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 0 8 8h-2.2a5.8 5.8 0 1 1-5.8-5.8V4Z"/><path d="M11.3 8.4h1.6v3l2.2 1.2-.8 1.4-2.4-1.4-.6-.9V8.4Z"/></svg>`,
};

const num = (n) => Number(n || 0).toLocaleString('en-US');
// S16.21：大厅顶栏货币改用官方货币图标（assets/ui/currency，来源 valorant-api currencies）
const curImg = (key, label) => `<img class="cur-ic" src="assets/ui/currency/${key}.png" alt="${label}" title="${label}" draggable="false">`;

// 空位旗帜（五边形尖底 + 内描线），返回内联 SVG
function slotBanner(w, h, cut) {
  const tip = w / 2;
  return `<svg class="sq-bg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <polygon points="0.5,0.5 ${w - 0.5},0.5 ${w - 0.5},${h - cut - 0.5} ${tip},${h - 0.5} 0.5,${h - cut - 0.5}"/>
    <polyline points="7,${h - cut - 6} ${tip},${h - 9} ${w - 7},${h - cut - 6}"/>
  </svg>`;
}

export function lobbyHomeHTML(v) {
  const p = v.profile || {};
  const daily = Math.min(4, v.daily ?? 0);
  const quests = Math.min(3, v.quests ?? 0);
  const name = String(p.name || '新晋特工');
  const title = String(p.title || '初来乍到');
  const level = p.level ?? 7;
  const IC = LOBBY_ICONS;

  return `
  <div class="hm-wrap">
    <div class="hm-stage" id="hm-stage">
      <img class="hm-bg" src="assets/ui/lobby/bg.jpg" alt="" draggable="false">
      <svg class="hm-deco" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="0,0 420,0 0,372" fill="#131313"/>
        <polygon points="0,0 436,0 458,0 22,384 0,384" fill="rgba(20,20,20,.9)"/>
        <line x1="0" y1="366" x2="414" y2="3" stroke="#cfa657" stroke-width="7"/>
        <polygon points="296,104 408,4 424,24 342,110" fill="#d5ad5c"/>
        <polygon points="1319,900 1600,582 1600,900" fill="#141414"/>
        <line x1="1319" y1="900" x2="1600" y2="582" stroke="#cfa657" stroke-width="7"/>
        <polygon points="1304,846 1340,834 1372,866 1336,878" fill="#d5ad5c"/>
      </svg>
      <div class="hm-vig"></div>

      <!-- 顶栏 -->
      <header class="hm-top">
        <button class="hm-title" data-nav="menu" title="对战">
          <span class="hm-v">${IC.v}</span><span>对战</span>
        </button>
        <nav class="hm-nav">
          <button id="nav-career" data-nav="career" title="生涯">${IC.career}</button>
          <button id="nav-collection" data-nav="collection" title="收藏">${IC.agents}</button>
          <button id="nav-pass" data-nav="pass" title="通行证">${IC.pass}</button>
          <button id="nav-store" data-nav="store" title="商店">${IC.store}</button>
          <button id="nav-store2" data-nav="store" title="武器商店">${IC.cart}</button>
          <button id="nav-cards" data-nav="collection" title="特工图鉴">${IC.diamond}</button>
        </nav>
        <div class="hm-workbrand" aria-label="瓦罗紫特"><i></i><b>瓦罗紫特</b><span>VALORANT 同人复刻</span></div>
        <div class="hm-topright">
          <button class="hm-tico" data-nav="pass" title="活动">${IC.ticket}</button>
          <button class="hm-tico" id="hm-mail-open" data-panel="mail" title="邮件">${IC.mail}</button>
          <span class="hm-cur" title="无畏点券">${curImg('vp', '无畏点券')}<b>${num(p.vp)}</b></span>
          <span class="hm-cur" title="源晶点数">${curImg('radianite', '源晶点数')}<b>${num(p.radianite)}</b></span>
          <span class="hm-cur" title="王国币">${curImg('kingdom', '王国币')}<b>${num(p.kingdom)}</b></span>
          <button class="hm-gear" id="nav-settings" data-nav="settings" title="设置">${IC.gear}</button>
        </div>
      </header>

      <!-- 每日奖励 / 任务 -->
      <div class="hm-daily">
        <button class="dl hm-dailybtn" id="hm-daily-open" type="button" title="查看每日奖励"><b>每日奖励</b><span>${daily}/4</span></button>
        <div class="badge"><i>${Math.min(4, daily + 1)}</i></div>
        <div class="sep"></div>
        <button class="dl tasks hm-dailybtn" id="hm-tasks-open" type="button" title="查看任务"><div><b>任务</b><span>${quests}/3</span></div><i class="tbars">${IC.bars}</i></button>
      </div>

      <!-- 左列：模式面板 -->
      <aside class="hm-left">
        <button class="hm-mode" id="nav-start" data-nav="modes" title="选择模式">
          <img src="assets/ui/lobby/modethumb.jpg" alt="" draggable="false">
          <div class="shade"></div>
          <div class="lbl">${IC.mode}<b>${v.modeName || '普通模式'}</b></div>
        </button>
        <button class="hm-row" id="hm-range"><span>进入靶场</span>${IC.range}</button>
        <button class="hm-row" id="hm-official"><span>官方原图场景</span>${IC.official}</button>
        <button class="hm-row" id="hm-code"><span>房间代码</span>${IC.chat}</button>
        <button class="hm-row hm-toggle${v.privateRoom ? ' on' : ''}" id="hm-private"><span>房间设为私人</span><i class="sw"><u>${IC.lock}</u></i></button>
        <button class="hm-row hm-disabled" id="hm-leave" disabled title="你当前不在自定义房间中"><span>离开房间</span>${IC.exit}</button>
      </aside>

      <!-- 中间：5 人小队 -->
      <div class="hm-squad">
        <div class="sq-top"><span class="ch">${IC.chev}</span><span class="sig">${IC.bars}</span></div>
        <div class="sq-slot outer left">${slotBanner(134, 360, 58)}<i class="plus"><b>+</b></i></div>
        <div class="sq-slot inner left">${slotBanner(193, 430, 52)}<i class="plus"><b>+</b></i></div>
        <div class="sq-me">
          <div class="sq-lvl"><em>${level}</em></div>
          <img class="sq-art" src="assets/ui/lobby/agentcard.jpg" alt="" draggable="false">
          <div class="sq-grad"></div>
          <div class="sq-ready">就绪</div>
          <div class="sq-rline"></div>
          <div class="sq-name">${name}</div>
          <div class="sq-title">${title}</div>
          <svg class="sq-tail" viewBox="0 0 203 156" preserveAspectRatio="none">
            <polygon points="0,0 203,0 203,100 101.5,156 0,100" fill="#0b1520"/>
            <polyline points="0,100 101.5,155 203,100" fill="none" stroke="rgba(236,232,225,.28)" stroke-width="1"/>
            <polygon points="0,0 0,12 84,84 62,88" fill="#d9b25f"/>
            <polygon points="203,0 203,12 119,84 141,88" fill="#d9b25f"/>
          </svg>
          <div class="sq-mute">${IC.mute}</div>
        </div>
        <div class="sq-slot inner right">${slotBanner(193, 430, 52)}<i class="plus"><b>+</b></i></div>
        <div class="sq-slot outer right">${slotBanner(134, 360, 58)}<i class="plus"><b>+</b></i></div>
      </div>

      <!-- 右列：主打 / 异变轮战 / 更新公告 -->
      <aside class="hm-right">
        <div class="hm-card feature" data-nav="store" title="主打系列">
          <img src="assets/ui/lobby/bundle.jpg" alt="" draggable="false">
          <div class="cap"><b>主打</b><span>系列</span></div>
        </div>
        <div class="hm-mut-wrap" data-nav="modes" title="异变轮战">
          <div class="hm-mut">
            <img src="assets/ui/lobby/mutator.jpg" alt="" draggable="false">
            <div class="mut-in">
              <h4>异变轮战</h4>
              <em>新内容</em>
              <p>现已支持2人及以上队伍规模！一起组队，<br/>与朋友对战，尝试全新技能！</p>
            </div>
          </div>
        </div>
        <div class="hm-card patch" id="hm-patch-open" data-panel="patch" title="更新公告 13.11" role="button" tabindex="0">
          <div class="hm-pv">
            <svg viewBox="0 0 200 98" preserveAspectRatio="xMidYMid slice">
              <rect width="200" height="98" fill="#2c1219"/>
              <circle cx="100" cy="52" r="74" fill="#3d1a22" opacity=".8"/>
              <g fill="#e33d49">
                <polygon points="30,10 70,10 128,88 88,88"/>
                <polygon points="112,10 152,10 132,42 92,42"/>
              </g>
              <g fill="#c2303b" opacity=".65">
                <rect x="12" y="16" width="6" height="6"/><rect x="24" y="76" width="10" height="5"/>
                <rect x="58" y="30" width="5" height="5"/><rect x="168" y="20" width="12" height="5"/>
                <rect x="176" y="72" width="8" height="8"/><rect x="150" y="84" width="14" height="4"/>
                <rect x="8" y="54" width="9" height="4"/><rect x="100" y="6" width="5" height="5"/>
              </g>
            </svg>
          </div>
          <div class="hm-pf"><b>更新公告</b><span>13.11</span></div>
        </div>
      </aside>

      <!-- 右侧好友栏：S16.8 起留空（只保留好友图标与空占位格，不放任何好友头像） -->
      <aside class="hm-side" id="hm-side">
        <div class="hd" title="好友">${IC.people}</div>
        ${'<div class="f-ph"></div>'.repeat(7)}
      </aside>

      <!-- 底部 -->
      <div class="hm-queue" id="hm-queue">
        <b id="hm-queue-mode">正在寻找对局 · ${v.modeName || '普通模式'}</b>
        <i id="hm-queue-time">00:00.0</i>
        <span>再次点击「取消匹配」可退出队列</span>
      </div>
      <button class="hm-play" id="lobby-play"><span>匹配游戏</span></button>
      <div class="hm-bstrip"></div>
      <div class="hm-room">房间：</div>
      <div class="hm-voice" title="语音已连接">${IC.swirl}</div>
      <button class="hm-help" id="hm-help" title="帮助">?</button>
    </div>
  </div>`;
}

// S16.8 手机端大厅主页：竖屏/横屏自适应流式布局（触摸设备或窄屏时由 shell.js 选用），复用桌面端 class 与全部交互 id。
export function lobbyHomeMobileHTML(v) {
  const p = v.profile || {};
  const daily = Math.min(4, v.daily ?? 0);
  const quests = Math.min(3, v.quests ?? 0);
  const name = String(p.name || '新晋特工');
  const title = String(p.title || '初来乍到');
  const level = p.level ?? 7;
  const IC = LOBBY_ICONS;
  return `
  <div class="hm-wrap hmm-wrap">
    <div class="hmm" id="hm-mobile">
      <img class="hmm-bg" src="assets/ui/lobby/bg.jpg" alt="" draggable="false">
      <div class="hm-vig"></div>

      <header class="hmm-top">
        <button class="hmm-title" data-nav="menu" title="对战"><span class="hmm-v">${IC.v}</span><span>对战</span></button>
        <nav class="hmm-nav">
          <button id="nav-career" data-nav="career" title="生涯">${IC.career}</button>
          <button id="nav-collection" data-nav="collection" title="收藏">${IC.agents}</button>
          <button id="nav-pass" data-nav="pass" title="通行证">${IC.pass}</button>
          <button id="nav-store" data-nav="store" title="商店">${IC.store}</button>
          <button id="nav-store2" data-nav="store" title="武器商店">${IC.cart}</button>
          <button id="nav-cards" data-nav="collection" title="特工图鉴">${IC.diamond}</button>
        </nav>
        <div class="hmm-cur">
          <span title="无畏点券">${curImg('vp', '无畏点券')}<b>${num(p.vp)}</b></span>
          <span title="源晶点数">${curImg('radianite', '源晶点数')}<b>${num(p.radianite)}</b></span>
          <span title="王国币">${curImg('kingdom', '王国币')}<b>${num(p.kingdom)}</b></span>
        </div>
        <button class="hmm-ico" data-nav="pass" title="活动">${IC.ticket}</button>
        <button class="hmm-gear" id="nav-settings" data-nav="settings" title="设置">${IC.gear}</button>
      </header>

      <div class="hmm-scroll">
        <div class="hm-daily">
          <button class="dl hm-dailybtn" id="hm-daily-open" type="button" title="查看每日奖励"><b>每日奖励</b><span>${daily}/4</span></button>
          <div class="badge"><i>${Math.min(4, daily + 1)}</i></div>
          <div class="sep"></div>
          <button class="dl tasks hm-dailybtn" id="hm-tasks-open" type="button" title="查看任务"><div><b>任务</b><span>${quests}/3</span></div><i class="tbars">${IC.bars}</i></button>
        </div>

        <button class="hm-mode" id="nav-start" data-nav="modes" title="选择模式">
          <img src="assets/ui/lobby/modethumb.jpg" alt="" draggable="false">
          <div class="shade"></div>
          <div class="lbl">${IC.mode}<b>${v.modeName || '普通模式'}</b></div>
        </button>

        <div class="hmm-squad">
          <div class="hmm-slot">${slotBanner(110, 300, 34)}<i class="plus"><b>+</b></i></div>
          <div class="sq-me">
            <div class="sq-lvl"><em>${level}</em></div>
            <img class="sq-art" src="assets/ui/lobby/agentcard.jpg" alt="" draggable="false">
            <div class="sq-grad"></div>
            <div class="sq-ready">就绪</div>
            <div class="sq-rline"></div>
            <div class="sq-name">${name}</div>
            <div class="sq-title">${title}</div>
            <svg class="sq-tail" viewBox="0 0 203 156" preserveAspectRatio="none">
              <polygon points="0,0 203,0 203,100 101.5,156 0,100" fill="#0b1520"/>
              <polyline points="0,100 101.5,155 203,100" fill="none" stroke="rgba(236,232,225,.28)" stroke-width="1"/>
              <polygon points="0,0 0,12 84,84 62,88" fill="#d9b25f"/>
              <polygon points="203,0 203,12 119,84 141,88" fill="#d9b25f"/>
            </svg>
            <div class="sq-mute">${IC.mute}</div>
          </div>
          <div class="hmm-slot">${slotBanner(110, 300, 34)}<i class="plus"><b>+</b></i></div>
        </div>

        <div class="hmm-rows">
          <button class="hm-row" id="hm-range"><span>进入靶场</span>${IC.range}</button>
          <button class="hm-row" id="hm-official"><span>官方原图场景</span>${IC.official}</button>
          <button class="hm-row" id="hm-code"><span>房间代码</span>${IC.chat}</button>
          <button class="hm-row hm-toggle${v.privateRoom ? ' on' : ''}" id="hm-private"><span>房间设为私人</span><i class="sw"><u>${IC.lock}</u></i></button>
          <button class="hm-row hm-disabled" id="hm-leave" disabled title="你当前不在自定义房间中"><span>离开房间</span>${IC.exit}</button>
        </div>

        <div class="hmm-cards">
          <div class="hm-card feature" data-nav="store" title="主打系列">
            <img src="assets/ui/lobby/bundle.jpg" alt="" draggable="false">
            <div class="cap"><b>主打</b><span>系列</span></div>
          </div>
          <div class="hm-mut-wrap" data-nav="modes" title="异变轮战">
            <div class="hm-mut">
              <img src="assets/ui/lobby/mutator.jpg" alt="" draggable="false">
              <div class="mut-in">
                <h4>异变轮战</h4>
                <em>新内容</em>
                <p>现已支持2人及以上队伍规模！</p>
              </div>
            </div>
          </div>
          <div class="hm-card patch" id="hm-patch-open" data-panel="patch" title="更新公告 13.11" role="button" tabindex="0">
            <div class="hm-pv">
              <svg viewBox="0 0 200 98" preserveAspectRatio="xMidYMid slice">
                <rect width="200" height="98" fill="#2c1219"/>
                <circle cx="100" cy="52" r="74" fill="#3d1a22" opacity=".8"/>
                <g fill="#e33d49">
                  <polygon points="30,10 70,10 128,88 88,88"/>
                  <polygon points="112,10 152,10 132,42 92,42"/>
                </g>
              </svg>
            </div>
            <div class="hm-pf"><b>更新公告</b><span>13.11</span></div>
          </div>
        </div>
      </div>

      <footer class="hmm-foot">
        <div class="hm-room">房间：</div>
        <button class="hm-play" id="lobby-play"><span>匹配游戏</span></button>
        <button class="hm-help" id="hm-help" title="帮助">?</button>
      </footer>

      <div class="hm-queue" id="hm-queue">
        <b id="hm-queue-mode">正在寻找对局 · ${v.modeName || '普通模式'}</b>
        <i id="hm-queue-time">00:00.0</i>
        <span>再次点击「取消匹配」可退出队列</span>
      </div>
    </div>
  </div>`;
}

// 房间代码弹窗
export function roomCodeModalHTML() {
  return `<div class="hm-modal" id="hm-modal">
    <div class="hm-mbox">
      <h3>房间代码</h3>
      <p>输入好友分享的房间代码加入自定义房间</p>
      <input id="hm-code-input" maxlength="9" placeholder="输入房间代码" autocomplete="off" spellcheck="false" />
      <div class="hm-mact">
        <button id="hm-code-cancel">取消</button>
        <button id="hm-code-join" class="primary">加入房间</button>
      </div>
    </div>
  </div>`;
}