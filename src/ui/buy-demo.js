// S8 购买阶段演示（?dev=range&buy=1）：把靶场当作临时舞台，接入 match 回合状态机 + economy 经济 + buy-menu UI。
// 功能：购买阶段计时 → 战斗阶段；仅购买区可买（离开会被拦回）；B 开关购买菜单；购买/退款即时换枪；
//       护甲 HUD（含再生甲恢复）；F 拾取/切换地面掉落武器；1/2/3 切换主武器/佩枪/近战；购买阶段禁止开火。
import { createMatch } from '../core/match.js?v=f86f40a9';
import { createEconomy } from '../core/economy.js?v=cb3bdc8a';
import { createBuyMenu } from './buy-menu.js?v=aa1f7351';
import { getWeapon, ARMORS } from '../data/weapons.js?v=26236046';

const BUY_ZONE = { minZ: 5.25, maxZ: 11.0, halfW: 5.4 };

export function setupBuyDemo({ range, params }) {
  const dom = range.scene && range.camera ? document.querySelector('canvas') : document.querySelector('canvas');
  const api = range.api;
  const match = createMatch({ buyTime: 30, postRound: 7 });
  const economy = createEconomy({ match });
  const playerId = 't0_p1';

  document.body.classList.add('buy-demo-mode');
  // 隐藏靶场自己的 HUD，保留场景与新购买 HUD
  for (const sel of ['#range-hud', '#rg-cross', '#rg-weapon', '#rg-stats', '#rg-hint', '#rg-empty', '#rg-lock', '#rg-scope', '#rg-feed']) {
    const el = document.querySelector(sel); if (el) el.style.display = 'none';
  }
  // 购买阶段禁止开火：拦截画布 mousedown
  let hp = 100;
  const shieldBullet = (e) => {
    if (menu.isOpen) return;
    if (match.state.phase === 'buy') { e.stopImmediatePropagation(); e.preventDefault(); banner('购买阶段无法开火 · 按 B 打开购买菜单'); return; }
    // 未锁定时第一下只允许点击锁定鼠标
    if (!api.controller.locked) return;
  };
  dom.addEventListener('mousedown', shieldBullet, true);
  const shieldWheel = (e) => {
    if (menu.isOpen || match.state.phase === 'buy') { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  window.addEventListener('wheel', shieldWheel, { capture: true, passive: false });

  // 购买阶段演示 HUD
  const hud = document.createElement('div');
  hud.id = 'buy-demo-hud';
  hud.innerHTML = `
    <div class="bd-phasebar" id="bd-phasebar">
      <span class="ph-tag" id="bd-ph-tag">购买阶段</span>
      <span class="ph-time" id="bd-ph-time">0:30</span>
      <span class="ph-round" id="bd-ph-round">第 1 回合</span>
      <span class="ph-state" id="bd-ph-state">可购买</span>
    </div>
    <div class="bd-player">
      <div class="bd-player-top"><span>新晋特工 · <b id="bd-side">进攻方</b></span><b id="bd-phase-mini">购买阶段</b></div>
      <div class="bd-player-main">
        <span class="hp" id="bd-hp">100</span>
        <span class="armor none" id="bd-armor">护甲 0</span>
        <span class="credits" id="bd-credits">¤ 800</span>
      </div>
      <div class="bd-player-gear">
        <span>主武器 <i id="bd-primary">—</i></span>
        <span>佩枪 <i id="bd-sidearm">标配</i></span>
        <span>近战 <i>刀</i></span>
      </div>
    </div>
    <div class="bd-hintbar" id="bd-hintbar"><kbd>B</kbd> 购买菜单 <span>·</span> <kbd>点击画面</kbd> 锁定鼠标 <span>·</span> 仅己方购买区可购买</div>
    <div class="bd-pickup" id="bd-pickup"></div>
    <div class="bd-banner" id="bd-banner"></div>
  `;
  document.body.appendChild(hud);
  const $ = (id) => hud.querySelector('#' + id);
  const bannerEl = $('bd-banner');
  let bannerTimer = 0;
  function banner(text, ms = 1800) {
    if (!bannerEl) return;
    bannerEl.textContent = text; bannerEl.classList.add('show');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => bannerEl.classList.remove('show'), ms);
  }

  let menu; let lastCtxKey = '';
  const onChange = (ev) => {
    if (ev.type === 'close') { api.setPaused(false); }
    if (ev.type === 'open') { api.setPaused(true); try { document.exitPointerLock?.(); } catch {} }
    if (ev.type === 'buy' || ev.type === 'refund') { syncEquip(); updateHud(); }
  };
  menu = createBuyMenu({ economy, playerId, onChange });
  economy.on('bought', () => { syncEquip(); updateHud(); });
  economy.on('refunded', () => { syncEquip(); updateHud(); });
  economy.on('picked', () => { syncEquip(); updateHud(); });
  economy.on('roundSettled', (r) => {
    const me = r.rewards.find(x => x.playerId === playerId);
    if (me) setTimeout(() => banner(`回合结算 · ${r.winner === 'team0' ? '我方获胜' : '我方落败'} · ${me.kind === 'win' ? '胜场奖励' : me.kind === 'loss_save' ? '保枪补偿' : '败方补偿'} +¤ ${me.amount}`, 3200), 60);
    updateHud();
  });
  match.on('phase', ({ phase }) => {
    if (phase === 'live') {
      if (menu.isOpen) menu.close();
      banner('购买阶段结束 · 屏障解除', 2200);
    } else if (phase === 'buy') {
      banner(`第 ${match.state.round} 回合 · 购买阶段开始`, 1800);
      syncEquip();
    }
    updateHud();
  });

  function currentPos() {
    const s = api.state.player;
    return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch };
  }
  function inBuyZone(pos = currentPos()) {
    return pos.z >= BUY_ZONE.minZ && pos.z <= BUY_ZONE.maxZ && Math.abs(pos.x) <= BUY_ZONE.halfW;
  }
  function syncEquip() {
    const p = economy.getPlayer(playerId);
    if (!p) return;
    const target = p.weapons.primary || p.weapons.sidearm || 'knife';
    if (target && api.state.weapon !== target) api.setWeapon(target);
  }
  function switchSlot(slot) {
    const p = economy.getPlayer(playerId);
    if (!p) return;
    let target = null;
    if (slot === 'primary') target = p.weapons.primary;
    else if (slot === 'sidearm') target = p.weapons.sidearm;
    else if (slot === 'melee') target = 'knife';
    if (!target) { banner('该槽位没有武器'); return; }
    if (api.state.weapon !== target) api.setWeapon(target);
  }

  // 初始：默认佩戴标配（不继承地址栏 weapon 参数，保证只能通过购买换枪）
  economy.setCredits(playerId, 800, 'demoStart'); // default 800 already
  if (api.state.weapon !== 'classic') api.setWeapon('classic');
  match.start();

  function attemptPickup() {
    const pos = currentPos();
    const drop = economy.findNearbyDrop(playerId, pos, 2.6);
    if (!drop) { banner('附近没有可拾取的武器'); return null; }
    const res = economy.pickup(playerId, drop.id, { pos, radius: 2.8 });
    if (res.ok) {
      const w = getWeapon(res.weaponId);
      banner(`已拾取 ${w ? w.name : res.weaponId}`);
      syncEquip(); updateHud();
    }
    return res;
  }

  function tryToggleBuy() {
    if (menu.isOpen) { menu.close(); return; }
    if (match.state.phase !== 'buy') { banner('购买阶段已结束'); return; }
    if (!inBuyZone()) { banner('请回到己方购买区'); return; }
    menu.setContext(ctxInfo());
    menu.open();
  }
  function currentSide() { return match.state.sides.team0 === 'attack' ? 'attack' : 'defend'; }
  function openBuyForce() {
    menu.setContext(ctxInfo());
    menu.open();
  }
  function syncMenuCtx() {
    if (!menu.isOpen) return;
    const c = ctxInfo();
    const key = [c.phase, Math.ceil(c.timer || 0), c.round, c.inBuyZone, c.sides].join('|');
    if (key !== lastCtxKey) { lastCtxKey = key; menu.setContext(c); }
  }
  function ctxInfo() {
    return {
      phase: match.state.phase, timer: match.state.timer, round: match.state.round,
      inBuyZone: inBuyZone(), sides: currentSide(), score: [match.state.score.team0, match.state.score.team1],
    };
  }

  function updateHud() {
    if (!hud) return;
    const st = match.state;
    const p = economy.getPlayer(playerId);
    if (!p) return;
    const buy = st.phase === 'buy';
    const bar = $('bd-phasebar');
    bar.classList.toggle('live', !buy);
    $('bd-ph-tag').textContent = buy ? '购买阶段' : st.phase === 'roundEnd' ? '回合结算' : '战斗阶段';
    const t = Math.max(0, st.timer || 0);
    $('bd-ph-time').textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    $('bd-ph-round').textContent = `第 ${st.round} 回合 · ${match.state.score.team0} : ${match.state.score.team1}`;
    const zone = inBuyZone();
    $('bd-ph-state').textContent = buy ? (zone ? '可购买' : '离开购买区') : st.phase === 'roundEnd' ? '结算中' : '不可购买';
    $('bd-side').textContent = currentSide() === 'attack' ? '进攻方' : '防守方';
    $('bd-phase-mini').textContent = buy ? '购买阶段' : st.phase === 'roundEnd' ? '回合结算' : '战斗中';
    $('bd-hp').textContent = Math.max(0, Math.round(hp));
    const armorPts = Math.round(p.armor.points || 0);
    const armorEl = $('bd-armor');
    armorEl.textContent = p.armor.type ? `护甲 ${armorPts}/${Math.round(p.armor.max)}${p.armor.regen ? ' · 可再生' : ''}` : '护甲 0';
    armorEl.className = 'armor' + (p.armor.type ? '' : ' none');
    $('bd-credits').textContent = `¤ ${Math.round(p.credits).toLocaleString('en-US')}`;
    const pw = p.weapons.primary ? getWeapon(p.weapons.primary) : null;
    const sw = p.weapons.sidearm ? getWeapon(p.weapons.sidearm) : null;
    $('bd-primary').textContent = pw ? pw.name : '—';
    $('bd-sidearm').textContent = sw ? sw.name : '标配';
    $('bd-hintbar').innerHTML = buy
      ? `<kbd>B</kbd> 购买菜单 <span>·</span> <kbd>点击画面</kbd> 锁定鼠标 <span>·</span> 仅己方购买区可购买 · <kbd>F</kbd> 拾取`
      : `<kbd>左键</kbd> 开火 <span>·</span> <kbd>右键</kbd> 开镜 <span>·</span> <kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> 切换主武器/佩枪/刀 <span>·</span> <kbd>F</kbd> 拾取`;
    // 地面掉落提示
    const drop = economy.findNearbyDrop(playerId, currentPos(), 2.6);
    const pk = $('bd-pickup');
    if (drop && st.phase !== 'buy') {
      const w = getWeapon(drop.weaponId);
      pk.innerHTML = `<kbd>F</kbd> 拾取 ${w ? w.name : drop.weaponId}${w ? ` · ${w.category === 'sidearm' ? '替换佩枪' : '替换主武器'}` : ''}`;
      pk.classList.add('show');
    } else pk.classList.remove('show');
    syncMenuCtx();
  }

  // 键盘（捕获阶段：拦截靶场默认数字切枪与购买阶段开火；B 开关菜单；F 拾取）
  function onKeyCapture(e) {
    if (e.code === 'KeyB' && !e.repeat) {
      e.preventDefault(); e.stopImmediatePropagation(); tryToggleBuy(); return;
    }
    if (e.code === 'KeyF' && !e.repeat && !menu.isOpen) {
      e.preventDefault(); e.stopImmediatePropagation(); attemptPickup(); return;
    }
    if (menu.isOpen) {
      if (e.code === 'Escape') { menu.close(); }
      // 菜单打开时阻止靶场按键（含数字切枪/开火），保留浏览器调试键
      if (!['F5', 'F11', 'F12'].includes(e.code)) e.stopImmediatePropagation();
      return;
    }
    if (e.code === 'Escape') return;
    if (e.code.startsWith('Digit')) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (match.state.phase === 'buy') { banner('购买阶段请按 B 打开购买菜单购买武器'); return; }
      const d = e.code === 'Digit1' ? 'primary' : e.code === 'Digit2' ? 'sidearm' : e.code === 'Digit3' ? 'melee' : null;
      if (d) switchSlot(d);
      return;
    }
  }
  window.addEventListener('keydown', onKeyCapture, true);

  // 每帧更新：推进 match 计时、再生甲、购买区约束与 HUD
  let hudAcc = 0;
  function update(dt) {
    match.tick(dt);
    economy.tick(dt);
    // 购买阶段：禁止越过屏障（拦截在购买区边界）
    if (match.state.phase === 'buy') {
      const s = api.state.player;
      if (s.z < BUY_ZONE.minZ || Math.abs(s.x) > BUY_ZONE.halfW) {
        const x = Math.max(-BUY_ZONE.halfW, Math.min(BUY_ZONE.halfW, s.x));
        api.teleport(x, s.y, Math.max(s.z, BUY_ZONE.minZ + 0.02), s.yaw, s.pitch);
        banner('购买阶段无法离开己方购买区');
      }
      syncMenuCtx();
    }
    hudAcc += dt;
    if (hudAcc >= 0.05) { hudAcc = 0; updateHud(); }
  }
  updateHud();

  const apiOut = {
    match, economy, menu, playerId, BUY_ZONE,
    update, openBuy: openBuyForce, closeBuy: () => menu.close(), toggleBuy: tryToggleBuy,
    buy: (id) => menu.tryBuy(id), refund: (id) => menu.tryRefund(id),
    select: (id) => menu.setSelected(id),
    pickup: attemptPickup,
    equip: syncEquip,
    finishRound: (winner = 'team0') => { match._endRound(winner, 'elimination'); updateHud(); },
    forceLive: () => { match.forceLive(); updateHud(); },
    spawnDrop: (weaponId, x, y, z, slot) => {
      const w = getWeapon(weaponId);
      if (!w) return null;
      const d = { id: 'demo_' + Math.random().toString(36).slice(2, 7), weaponId, slot: slot || (w.category === 'sidearm' ? 'sidearm' : 'primary'), ownerId: 'demo', team: 'team0', pos: { x, y, z } };
      economy.drops.push(d);
      updateHud();
      return d;
    },
    teleport: (x, y, z) => { api.teleport(x, y, z, 0, 0); updateHud(); },
    setTimer: (t) => { match.state.timer = t; updateHud(); },
    applyDamage: (amount) => {
      const res = economy.absorbDamage(playerId, amount);
      hp = Math.max(1, hp - res.remaining);
      updateHud();
      return { ...res, hp };
    },
    info: () => ({
      phase: match.state.phase, round: match.state.round, timer: match.state.timer,
      inBuyZone: inBuyZone(), player: economy.snapshot(playerId).player, drops: economy.drops.map(d => ({ ...d })),
      menuOpen: menu.isOpen, weapon: api.state.weapon, hp,
    }),
    advance: (sec) => { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) { update(1 / 60); if (!menu.isOpen) api.advance(1 / 60); } updateHud(); },
    dispose: () => {
      window.removeEventListener('keydown', onKeyCapture, true);
      window.removeEventListener('wheel', shieldWheel, true);
      dom.removeEventListener('mousedown', shieldBullet, true);
      menu.dispose(); hud.remove(); document.body.classList.remove('buy-demo-mode');
    },
  };
  return apiOut;
}
