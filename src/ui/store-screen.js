// S16.22 端瓦「商店」界面：官方礼包原画主推面板 + 4 张每日精选 + 点券购买确认/已拥有状态。
import { FEATURED_BUNDLE, DAILY_BUNDLES, getBundle } from '../data/store.js?v=d20b2e3b';
import { agentIconPath } from './agent-portraits.js?v=af888040';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function priceHTML(n) {
  return `<img src="assets/ui/currency/vp.png" alt="">${Number(n).toLocaleString('en-US')}`;
}

export function storeScreenHTML(save) {
  const p = save.profile || {};
  const owned = new Set(save.collection?.skins || []);
  const feat = FEATURED_BUNDLE;
  const featOwned = owned.has(feat.id);
  const daily = DAILY_BUNDLES.map(b => {
    const own = owned.has(b.id);
    return `<div class="st2-offer ${own ? 'owned' : ''}" data-offer-id="${b.id}" id="store-offer-${b.id}" style="background-image:url('${b.image}')" role="button" tabindex="0" aria-label="${esc(b.name)}">
      <div class="st2-oscrim"></div>
      <span class="st2-otag">${esc(b.tag)}</span>
      <div class="st2-oinfo"><b>${esc(b.name)}</b><small>${esc(b.tier)} · ${esc(b.en)}</small></div>
      <button class="st2-buy" data-buy="${b.id}" id="store-buy-${b.id}" ${own ? 'disabled' : ''}>${own ? '已拥有' : priceHTML(b.price)}</button>
    </div>`;
  }).join('');
  return `<div class="c2-screen st2-screen">
    <header class="c2-top st2-top">
      <button class="c2-back" data-nav="menu" id="store-back">‹ 返回</button>
      <div class="c2-title"><span>商店</span><small>STORE</small></div>
      <nav class="c2-tabs"><button class="on">精选</button><button id="store-to-weapons">武器收藏</button></nav>
      <div class="col-cur"><span id="store-vp-balance"><img src="assets/ui/currency/vp.png" alt="">${Number(p.vp || 0).toLocaleString('en-US')}</span><span><img src="assets/ui/currency/radianite.png" alt="">${Number(p.radianite || 0).toLocaleString('en-US')}</span></div>
    </header>
    <div class="st2-body scroll" id="store-body">
      <section class="st2-feature" style="background-image:url('${feat.image}')" id="store-feature">
        <div class="st2-fscrim"></div>
        <div class="st2-fcontent">
          <div class="st2-kicker">FEATURED <i>//</i> 限时套装</div>
          <h1>${esc(feat.name)}<small>${esc(feat.en)}</small></h1>
          <p>${esc(feat.desc)}</p>
          <div class="st2-chips">${feat.weapons.map(w => `<span>${esc(w)}</span>`).join('')}<span class="tier">${esc(feat.tier)}</span></div>
          <div class="st2-factions">
            <button class="st2-mainbuy ${featOwned ? 'owned' : ''}" data-buy="${feat.id}" id="store-buy-${feat.id}" ${featOwned ? 'disabled' : ''}>${featOwned ? '已拥有该礼包' : `购买礼包 · ${priceHTML(feat.price)}`}</button>
            <span class="st2-fnote">${featOwned ? '已加入你的武器收藏' : '购买后永久加入收藏，可在武器收藏中查看'}</span>
          </div>
        </div>
        <aside class="st2-fside">
          <img class="st2-fside-av" src="${agentIconPath('jett')}" alt="">
          <div><small>礼包内容</small><b>${feat.weapons.length} 件武器 / 近战</b></div>
          <ul>${feat.weapons.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        </aside>
      </section>
      <div class="st2-dailyhead"><h3>每日精选</h3><span>每日 00:00 刷新 · 点击礼包查看并购买</span></div>
      <section class="st2-daily" id="store-daily">${daily}</section>
    </div>
    <div class="c2-modal" id="store-modal" aria-hidden="true"></div>
  </div>`;
}

export function storePurchaseModalHTML(bundleId, balance) {
  const b = getBundle(bundleId);
  if (!b) return '';
  const enough = Number(balance) >= b.price;
  return `<div class="c2-modalbox st2-modalbox" role="dialog" aria-label="确认购买">
    <button class="c2-mclose" id="store-modal-close" aria-label="关闭">✕</button>
    <div class="st2-mart" style="background-image:url('${b.image}')"><div class="st2-mscrim"></div><span class="st2-otag">${esc(b.tag)}</span><h2>${esc(b.name)}<small>${esc(b.en)}</small></h2></div>
    <div class="st2-mbody">
      <p>${esc(b.desc)}</p>
      <div class="st2-mchips">${b.weapons.map(w => `<span>${esc(w)}</span>`).join('')}</div>
      <div class="st2-mrow"><span>礼包价格</span><b>${priceHTML(b.price)}</b></div>
      <div class="st2-mrow"><span>当前余额</span><b class="${enough ? '' : 'lack'}">${priceHTML(balance)}</b></div>
      ${enough ? '' : `<div class="st2-mwarn">无畏点券不足，还差 ${Number(b.price - balance).toLocaleString('en-US')} 点券</div>`}
      <div class="st2-mactions">
        <button class="st2-mainbuy" id="store-confirm-buy" data-confirm="${b.id}" ${enough ? '' : 'disabled'}>确认购买 · ${priceHTML(b.price)}</button>
        <button class="c2-btn ghost" id="store-cancel-buy">取消</button>
      </div>
    </div>
  </div>`;
}
