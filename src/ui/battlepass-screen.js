// S16.25 端瓦「战斗通行证」界面：10 章 × 5 级 + 后记；官方玩家卡面 / 武器 / 挂饰 / 喷漆 / 源晶点数；真实购买解锁。
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const PASS_SEASON = {
  season: '第 12 赛季', act: '第一幕', title: '战火蔓延：第一幕', en: 'RECKONING: ACT 1',
  chapterEn: 'CHAPTER', cost: 1000, daysLeft: 42, maxLevel: 50,
};

const CHAPTER_DEFS = [
  { card: 'phoenix_jett', cardName: '不死鸟 vs 捷风 卡面', skin: 'phantom', skinName: '雪境 幻影', buddy: 'rgx', buddyName: 'RGX 11z Pro 挂饰', spray: 'shower', sprayName: '技能里面洗澡 喷漆' },
  { card: 'vandal_phantom', cardName: '狂徒 vs 幻影 卡面', skin: 'vandal', skinName: '霓虹 狂徒', buddy: 'skate', buddyName: '巡航滑板 挂饰', spray: 'sing', sprayName: '高歌一曲 喷漆' },
  { card: 'snake', cardName: '灵蛇贺春 卡面', skin: 'spectre', skinName: '霜焰 骇灵', buddy: 'announce', buddyName: '重大宣布 挂饰', spray: 'rooster', sprayName: '铁公鸡 喷漆' },
  { card: 'paris', cardName: '巴黎序曲 卡面', skin: 'sheriff', skinName: '圣洁 正义', buddy: 'space', buddyName: '太空穿梭 挂饰', spray: 'goat', sprayName: '史上最佳 喷漆' },
  { card: 'era', cardName: '纪元事件 卡面', skin: 'guardian', skinName: '霜噬 戍卫', buddy: 'anansi', buddyName: '阿南西 挂饰', spray: 'crab', sprayName: '悲伤螃蟹 喷漆' },
  { card: 'beach', cardName: '海滩度假 卡面', skin: 'operator', skinName: '流光 冥驹', buddy: 'apple', buddyName: '一天一苹果 挂饰', spray: 'toxicfree', sprayName: '无毒无害 喷漆' },
  { card: 'trail', cardName: '留痕之路 卡面', skin: 'bulldog', skinName: '原初 獠犬', buddy: 'star', buddyName: '海洋之星 挂饰', spray: 'highfive', sprayName: '击掌礼 喷漆' },
  { card: 'forward', cardName: '前进之路 卡面', skin: 'marshal', skinName: '银白 飞将', buddy: 'win', buddyName: '包赢 挂饰', spray: 'pixel', sprayName: '像素风 无畏契约 喷漆' },
  { card: 'hundred', cardName: '由十而百 卡面', skin: 'stinger', skinName: '脉冲 蜂刺', buddy: 'cat', buddyName: '暗影小猫 挂饰', spray: 'nice', sprayName: '打得不错 喷漆' },
  { card: 'duo', cardName: '光辉双人组 卡面', skin: 'odin', skinName: '帝王 奥丁', buddy: 'dog', buddyName: '乖狗狗 挂饰', spray: 'cake', sprayName: '熊熊蛋糕 喷漆' },
];

const RADIANITE = 'assets/ui/currency/radianite.png';
const WEAPON_NAME = { phantom: '幻影', vandal: '狂徒', spectre: '骇灵', sheriff: '正义', guardian: '戍卫', operator: '冥驹', bulldog: '獠犬', marshal: '飞将', stinger: '蜂刺', odin: '奥丁' };

function reward(ch, idx, level, kind, name, img, extra = {}) {
  return { key: `${ch.id}-${idx}`, ch: ch.id, idx, level, kind, name, img, free: idx === 4 || !!extra.free, ...extra };
}

export const PASS_CHAPTERS = (() => {
  const list = CHAPTER_DEFS.map((d, ci) => {
    const id = `c${ci + 1}`;
    const base = ci * 5;
    const ch = { id, num: ci + 1, name: `第 ${ci + 1} 章`, levels: [base + 1, base + 5], rewards: [] };
    ch.rewards = [
      reward(ch, 0, base + 1, 'buddy', d.buddyName, `assets/ui/battlepass/buddies/${d.buddy}.png`, { tier: '高级' }),
      reward(ch, 1, base + 2, 'spray', d.sprayName, `assets/ui/battlepass/sprays/${d.spray}.png`, { tier: '高级' }),
      reward(ch, 2, base + 3, 'skin', d.skinName, `assets/weapons/${d.skin}.png`, { tier: '高级', weapon: d.skin, en: 'WEAPON SKIN' }),
      reward(ch, 3, base + 4, 'radianite', '10 源晶点数', RADIANITE, { tier: '高级', amount: 10 }),
      reward(ch, 4, base + 5, 'card', d.cardName, `assets/ui/playercards/${d.card}_large.jpg`, { tier: '免费', en: 'PLAYER CARD' }),
    ];
    return ch;
  });
  const epi = { id: 'epi', num: 11, name: '后记', en: 'EPILOGUE', isEpi: true, levels: [51, 55], rewards: [] };
  epi.rewards = [
    reward(epi, 0, 51, 'card', '终章：狂徒 vs 幻影 卡面', 'assets/ui/playercards/epilogue_vp_large.jpg', { free: true, tier: '后记', en: 'PLAYER CARD' }),
    reward(epi, 1, 52, 'radianite', '30 源晶点数', RADIANITE, { free: true, tier: '后记', amount: 30 }),
    reward(epi, 2, 53, 'spray', '点赞 喷漆', 'assets/ui/battlepass/sprays/like.png', { free: true, tier: '后记' }),
  ];
  list.push(epi);
  return list;
})();

export function passLevel(save) {
  const matches = Math.max(0, Number(save?.career?.matches || 0));
  return Math.min(50, 12 + matches);
}
export function passXpInLevel(save) {
  const matches = Math.max(0, Number(save?.career?.matches || 0));
  return (matches * 275) % 1000;
}
export function isPremium(save) { return !!save?.pass?.premium; }
export function rewardUnlocked(save, r) {
  if (r.level > 50) return false;
  const lv = passLevel(save);
  if (lv < r.level) return false;
  return r.free || isPremium(save);
}
export function defaultChapterIdx(save) {
  const lv = passLevel(save);
  const i = Math.min(9, Math.max(0, Math.floor((lv - 1) / 5)));
  return i;
}
export function chapterByIdx(i) { return PASS_CHAPTERS[Math.max(0, Math.min(PASS_CHAPTERS.length - 1, Number(i) || 0))]; }

const KIND_LABEL = { card: '玩家卡面', skin: '武器皮肤', buddy: '枪械挂饰', spray: '喷漆', radianite: '源晶点数' };

export function rewardStageHTML(save, ch, r) {
  const lv = passLevel(save), prem = isPremium(save), unlocked = rewardUnlocked(save, r);
  const xpIn = passXpInLevel(save);
  const art = r.kind === 'card'
    ? `<div class="bp-cardwrap"><div class="bp-cardglow"></div><img class="bp-cardart" src="${r.img}" alt="${esc(r.name)}" draggable="false" onerror="this.style.display='none'"></div>`
    : r.kind === 'skin'
      ? `<div class="bp-skinwrap"><div class="bp-skinglow"></div><img class="bp-skinart" src="${r.img}" alt="${esc(r.name)}" draggable="false" onerror="this.style.display='none'"></div>`
      : `<div class="bp-iconwrap"><div class="bp-iconglow"></div><img class="bp-iconart bp-${r.kind}" src="${r.img}" alt="${esc(r.name)}" draggable="false" onerror="this.style.display='none'"></div>`;
  const tierText = r.free ? '免费奖励' : '高级通行证奖励';
  const levelText = r.isEpi || r.level > 50 ? '等级 50 后解锁' : `等级 ${r.level} / 50`;
  return `${art}
    <div class="bp-rname" id="bp-reward-name">${esc(r.name)}</div>
    <div class="bp-rsub" id="bp-reward-sub"><span class="bp-tier ${r.free ? 'free' : ''}">${tierText}</span><span>${esc(KIND_LABEL[r.kind] || '')}</span><span>${levelText}</span></div>
    <div class="bp-rxp"><i style="width:${xpIn / 10}%"></i></div>
    <div class="bp-rxptxt"><b>Lv.${lv} / 50</b><span>${xpIn.toLocaleString('en-US')} / 1,000 经验</span></div>`;
}

export function rewardActionState(save, r) {
  const lv = passLevel(save), prem = isPremium(save), unlocked = rewardUnlocked(save, r);
  if (unlocked) return { unlocked, disabled: true, label: '已解锁', cls: 'done', hint: '已加入本赛季通行证奖励' };
  if (r.free) return { unlocked, disabled: true, label: `Lv.${r.level} 解锁`, cls: 'wait', hint: `再升 ${Math.max(0, r.level - lv)} 级即可解锁` };
  if (!prem) return { unlocked, disabled: false, label: `购买通行证 · ${PASS_SEASON.cost.toLocaleString('en-US')}`, cls: 'buy', hint: `未解锁高级通行证 · 当前余额 ${Number(save?.profile?.vp || 0).toLocaleString('en-US')} 点券` };
  return { unlocked, disabled: true, label: `Lv.${r.level} 解锁`, cls: 'wait', hint: `高级通行证已解锁 · 再升 ${Math.max(0, r.level - lv)} 级可获得` };
}

export function battlepassScreenHTML(save, state) {
  const lv = passLevel(save), prem = isPremium(save);
  const chIdx = Math.max(0, Math.min(PASS_CHAPTERS.length - 1, state.bpCh === undefined ? defaultChapterIdx(save) : Number(state.bpCh)));
  const ch = PASS_CHAPTERS[chIdx];
  const rIdx = Math.max(0, Math.min(ch.rewards.length - 1, state.bpR ?? ch.rewards.length - 1));
  const r = ch.rewards[rIdx];
  const action = rewardActionState(save, r);
  const vp = Number(save?.profile?.vp || 0);
  const tabs = PASS_CHAPTERS.map((c, i) => `<button class="bp-num${i === chIdx ? ' on' : ''}${c.isEpi ? ' epi' : ''}" data-bp-chapter="${i}" title="${c.isEpi ? '后记' : c.name}">${c.isEpi ? '后记' : c.num}</button>`).join('');
  const tiles = ch.rewards.map((rw, i) => {
    const un = rewardUnlocked(save, rw);
    const active = i === rIdx;
    let thumb;
    if (rw.kind === 'card') thumb = `<img src="${rw.img}" alt="" draggable="false">`;
    else if (rw.kind === 'skin') thumb = `<img class="tile-skin" src="${rw.img}" alt="" draggable="false">`;
    else thumb = `<img class="tile-icon" src="${rw.img}" alt="" draggable="false">`;
    return `<button class="bp-tile${active ? ' on' : ''}${un ? ' unlocked' : ' locked'}${rw.free ? ' free' : ''}" data-bp-reward="${i}" title="${esc(rw.name)} · 等级 ${rw.level}">
      <span class="bp-tilelv">${rw.isEpi || rw.level > 50 ? '★' : rw.level}</span>
      <span class="bp-tilethumb">${thumb}</span>
      ${un ? '<span class="bp-tilecheck">✓</span>' : '<span class="bp-tilelock"><svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10H7Zm2 0h6V7a3 3 0 0 0-6 0v3Z"/></svg></span>'}
      ${rw.free ? '<span class="bp-tilefree">免费</span>' : ''}
    </button>`;
  }).join('');
  const dots = PASS_CHAPTERS.map((c, i) => `<i class="${i === chIdx ? 'on' : ''}" data-bp-dot="${i}"></i>`).join('');
  const nextChapter = PASS_CHAPTERS[(chIdx + 1) % PASS_CHAPTERS.length];
  const prevChapter = PASS_CHAPTERS[(chIdx - 1 + PASS_CHAPTERS.length) % PASS_CHAPTERS.length];
  return `<div class="bp-screen" data-chapter="${ch.id}" data-reward="${r.key}">
    <div class="bp-bg"><i class="bp-beam b1"></i><i class="bp-beam b2"></i><svg class="bp-wing wl" viewBox="0 0 200 520" aria-hidden="true"><path d="M0 30 L86 260 L8 500 L42 500 L120 260 L26 30 Z"/><path d="M0 120 L58 260 L0 400" fill="none" stroke="currentColor" stroke-width="5"/><path d="M0 200 L28 260 L0 320" fill="none" stroke="currentColor" stroke-width="4"/></svg><svg class="bp-wing wr" viewBox="0 0 200 520" aria-hidden="true"><path d="M0 30 L86 260 L8 500 L42 500 L120 260 L26 30 Z"/><path d="M0 120 L58 260 L0 400" fill="none" stroke="currentColor" stroke-width="5"/><path d="M0 200 L28 260 L0 320" fill="none" stroke="currentColor" stroke-width="4"/></svg></div>
    <header class="bp-top">
      <button class="c2-back" data-nav="menu" id="bp-back">‹ 返回</button>
      <div class="c2-title"><span>战斗通行证</span><small>BATTLEPASS</small></div>
      <div class="bp-wedge"><span>对战</span><i>PLAY</i></div>
      <div class="bp-topright">
        <span class="bp-days">距结束还有 <b>${PASS_SEASON.daysLeft}</b> 天</span>
        <span class="bp-vp"><img src="assets/ui/currency/vp.png" alt="">${vp.toLocaleString('en-US')}</span>
        <button class="bp-topbuy${prem ? ' owned' : ''}" id="bp-buy-top" ${prem ? 'disabled' : ''}>${prem ? '高级通行证已解锁' : `<img src="assets/ui/currency/vp.png" alt="">${PASS_SEASON.cost.toLocaleString('en-US')} 解锁`}</button>
      </div>
    </header>
    <div class="bp-head">
      <div class="bp-headcenter">
        <div class="bp-acten">${PASS_SEASON.season} · ${PASS_SEASON.en}</div>
        <h1>${PASS_SEASON.title}</h1>
        <div class="bp-tabs" id="bp-tabs">${tabs}</div>
        <div class="bp-tabline"><i style="width:${(chIdx + 1) / PASS_CHAPTERS.length * 100}%"></i></div>
      </div>
      <div class="bp-headmeta">
        <small>战斗通行证进度</small>
        <b>Lv.${lv} <em>/ 50</em></b>
        <span>${prem ? '高级通行证 · 已解锁' : '免费路线 · 可升级高级通行证'}</span>
      </div>
    </div>
    <main class="bp-main">
      <section class="bp-showcase">
        <button class="bp-arrow left" id="bp-prev" aria-label="上一个奖励">‹</button>
        <div class="bp-stage" id="bp-stage">${rewardStageHTML(save, ch, r)}</div>
        <button class="bp-arrow right" id="bp-next" aria-label="下一个奖励">›</button>
        <aside class="bp-side" id="bp-side">
          <div class="bp-sidech"><small>${ch.isEpi ? 'EPILOGUE' : `CHAPTER ${String(ch.num).padStart(2, '0')}`}</small><b>${ch.name}</b><span>${ch.isEpi ? '满级后的额外奖励' : `等级 ${ch.levels[0]} – ${ch.levels[1]}`}</span></div>
          <div class="bp-sideidx"><i style="width:${(rIdx + 1) / ch.rewards.length * 100}%"></i><span>${rIdx + 1} / ${ch.rewards.length}</span></div>
          <button class="bp-action ${action.cls}" id="bp-action" data-bp-action ${action.disabled ? 'disabled' : ''}>${action.label}</button>
          <p class="bp-actionhint" id="bp-action-hint">${action.hint}</p>
        </aside>
      </section>
      <footer class="bp-bottom">
        <div class="bp-striplabel"><span>本章奖励</span><em>${ch.isEpi ? 'EPILOGUE REWARDS' : 'CHAPTER REWARDS'} · 点击查看</em></div>
        <div class="bp-striprow">
          <button class="bp-strnav" id="bp-chprev" aria-label="上一章">‹</button>
          <div class="bp-strip" id="bp-strip">${tiles}</div>
          <button class="bp-strnav" id="bp-chnext" aria-label="下一章">›</button>
        </div>
        <div class="bp-pager"><button id="bp-pager-prev" aria-label="上一页">‹</button><div class="bp-dots">${dots}</div><span>${chIdx + 1} / ${PASS_CHAPTERS.length} · ${ch.name}</span><button id="bp-pager-next" aria-label="下一页">›</button></div>
      </footer>
    </main>
    <div class="c2-modal bp-modal" id="bp-modal" aria-hidden="true"></div>
  </div>`;
}

export function battlepassModalHTML(save) {
  const vp = Number(save?.profile?.vp || 0);
  const cost = PASS_SEASON.cost;
  const enough = vp >= cost;
  return `<div class="c2-modalbox bp-modalbox" role="dialog" aria-label="解锁高级通行证">
    <button class="c2-mclose" id="bp-modal-close" aria-label="关闭">✕</button>
    <div class="bp-modalhero">
      <div class="bp-modalglyph"><svg viewBox="0 0 100 100"><path d="M6 14 L50 86 L94 14 L74 14 L50 54 L26 14 Z"/></svg></div>
      <small>BATTLEPASS UPGRADE</small>
      <h2>解锁高级通行证</h2>
      <p>${PASS_SEASON.title} · 立即获得本赛季全部高级路线奖励，已达成等级的奖励立刻解锁。</p>
    </div>
    <div class="bp-modalbody">
      <div class="bp-mrow"><span>高级通行证价格</span><b><img src="assets/ui/currency/vp.png" alt="">${cost.toLocaleString('en-US')} 点券</b></div>
      <div class="bp-mrow"><span>当前余额</span><b class="${enough ? '' : 'lack'}"><img src="assets/ui/currency/vp.png" alt="">${vp.toLocaleString('en-US')} 点券</b></div>
      <div class="bp-mlist"><span>✓ 第 1–10 章高级路线全部奖励</span><span>✓ 已达成等级的奖励立即解锁</span><span>✓ 后记奖励在 50 级后继续领取</span></div>
      ${enough ? '' : `<div class="bp-mwarn">无畏点券不足，还差 ${(cost - vp).toLocaleString('en-US')} 点券</div>`}
      <div class="bp-mactions">
        <button class="bp-confirm" id="bp-confirm" ${enough ? '' : 'disabled'}>确认解锁 · ${cost.toLocaleString('en-US')} 点券</button>
        <button class="c2-btn ghost" id="bp-cancel">取消</button>
      </div>
    </div>
  </div>`;
}
