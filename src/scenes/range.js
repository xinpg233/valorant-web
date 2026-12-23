// S7 训练靶场场景（?dev=range&weapon=vandal）与武器图鉴（?dev=range&gallery=1）
// 验收内容：能走、能瞄、能打、能杀；20 枪 + 刀第一人称模型；官方机制射击（射速/散布/移动不精准/后坐力/换弹/开镜/连发/霰弹/近战/护甲/穿墙）
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PlayerController, hfovToVfov } from '../core/player-controller.js?v=c4760b95';
import { MOVEMENT, SPREAD } from '../data/rules.js?v=277ed842';
import { WEAPONS, getWeapon } from '../data/weapons.js?v=26236046';
import { applyKeybinds } from '../core/keybinds.js?v=d4b20155';
import { createWorld } from '../core/collision.js?v=71e04303';
import { toon } from '../render/toon.js?v=65909318';
import { WeaponSystem, effectiveFireMode } from '../weapons/fire.js?v=0c904a78';
import { WeaponViewModel, createWeaponModel, applyWeaponEnvironment } from '../weapons/weapon-model.js?v=cc644d4f';
import { TargetDummy, hitscanShot } from '../core/combat.js?v=869e7e36';
import { buildRangeRoom, buildDummyMesh, RANGE_ROOM } from '../scenes/range-env.js?v=4310c6d0';
import { isTouchDevice } from '../core/device.js?v=27497164';
import { createTouchControls } from '../ui/touch-controls.js?v=f68ddcb2';
import { applyCrosshair, crosshairStyle } from '../ui/crosshair.js?v=01da1306';
import { getTouch } from '../ui/touch-layout.js?v=4397f3cc';
import { createAudio } from '../audio/audio.js?v=f6dede6a';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const QUICK_WEAPONS = ['classic', 'sheriff', 'spectre', 'stinger', 'bucky', 'judge', 'vandal', 'phantom', 'operator', 'odin'];
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeHoleTexture() {
  // S16.47 写实弹孔：崩边墙皮环 + 放射裂纹 + 深黑孔腔 + 孔缘高光
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = 64, cy = 64;
    const rnd = (i) => { const z = Math.sin(3.3 + i * 78.233) * 43758.5453; return z - Math.floor(z); };
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2; const r = 41 + rnd(i) * 15 - (i % 2 ? 5 : 0); const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fillStyle = 'rgba(214,205,191,0.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(68,62,54,0.55)'; ctx.lineWidth = 2.2; ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + rnd(i + 30) * 0.5; let rr = 16;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      for (let k = 0; k < 4; k++) { rr += 5 + rnd(i * 9 + k) * 8; ctx.lineTo(cx + Math.cos(a + (rnd(k + i) - 0.5) * 0.35) * rr, cy + Math.sin(a + (rnd(k + i) - 0.5) * 0.35) * rr); }
      ctx.strokeStyle = `rgba(34,30,26,${0.5 + rnd(i + 8) * 0.22})`; ctx.lineWidth = 1.6 + rnd(i + 3) * 1.2; ctx.stroke();
    }
    const cave = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 32);
    cave.addColorStop(0, 'rgba(4,4,5,0.99)'); cave.addColorStop(0.42, 'rgba(14,13,13,0.98)');
    cave.addColorStop(0.72, 'rgba(42,36,30,0.86)'); cave.addColorStop(0.9, 'rgba(120,108,92,0.45)'); cave.addColorStop(1, 'rgba(120,108,92,0)');
    ctx.fillStyle = cave; ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0.25, 1.75); ctx.strokeStyle = 'rgba(255,238,206,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fillStyle = 'rgba(2,2,3,0.99)'; ctx.fill();
  });
}


// ─────────── 图鉴模式（?dev=range&gallery=1） ───────────
function buildGallery(scene, camera, renderer, opts = {}) {
  scene.background = new THREE.Color(0x0f151d);
  buildGalleryLights(scene, renderer);
  // 背景墙（中心亮、四周暗的深蓝灰渐变，衬托石墨黑枪身）
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h * 0.46, 20, w / 2, h * 0.46, w * 0.72);
      g.addColorStop(0, '#3b4a5c'); g.addColorStop(0.5, '#222d3a'); g.addColorStop(1, '#0f151d');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(236,232,225,0.055)'; ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,70,85,0.55)'; ctx.fillRect(0, h - 10, w, 4);
    }),
  }));
  backdrop.position.set(0, 0, -0.9); scene.add(backdrop);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 8), new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.88 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.18, 1.2); scene.add(floor);

  const rows = [1.42, 0.40, -0.62, -1.64];
  const cols = [-3.33, -1.998, -0.666, 0.666, 1.998, 3.33];
  const layout = [
    ['classic', 'shorty', 'frenzy', 'ghost', 'tracer', 'sheriff'],
    ['stinger', 'spectre', 'bucky', 'judge', 'bulldog', 'guardian'],
    ['phantom', 'feral', 'vandal', 'marshal', 'outlaw', 'operator'],
    ['ares', 'odin', 'knife'],
  ];
  const slotPos = new Map();
  layout.forEach((ids, r) => {
    if (ids.length === 3) [-1.33, 0, 1.33].forEach((x, c) => slotPos.set(ids[c], { x, y: rows[r] }));
    else ids.forEach((id, c) => slotPos.set(id, { x: cols[c], y: rows[r] }));
  });
  const labelLayer = document.createElement('div');
  labelLayer.id = 'rg-gal-labels';
  document.body.appendChild(labelLayer);
  const items = [];
  const focusW = opts.focus ? WEAPONS.find(x => x.id === opts.focus) : null;
  const list = focusW ? [focusW] : WEAPONS;
  for (const w of list) {
    const sp = focusW ? { x: 0, y: 0 } : slotPos.get(w.id);
    const { group } = createWeaponModel(w.id);
    const box = new THREE.Box3().setFromObject(group);
    const cx = (box.min.x + box.max.x) / 2, cy = (box.min.y + box.max.y) / 2;
    const sc = focusW ? 1 : 1.08;
    group.scale.setScalar(sc);
    if (focusW) {
      // 单枪特写：模型居中、可绕 Y 轴旋转（?dev=range&gallery=1&focus=vandal&yaw=20）
      group.rotation.y = (opts.yaw || 0) * Math.PI / 180;
      group.position.set(-cx * sc, -cy * sc, 0.6);
      const len = Math.max(0.3, (box.max.x - box.min.x) * 1.0);
      const halfH = Math.max(0.12, (box.max.y - box.min.y) / 2);
      camera.fov = 34;
      camera.position.set(0, 0, 0.6 + Math.max(0.55, len * 1.08));
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0, 0.6);
      const lab0 = document.createElement('div');
      lab0.className = 'rg-gal-label';
      lab0.innerHTML = `<b>${w.name}</b><span>${w.en.toUpperCase()}</span>`;
      labelLayer.appendChild(lab0);
      const visHalfH = (camera.position.z - 0.6) * Math.tan(camera.fov * Math.PI / 360);
      items.push({ id: w.id, w, sp: { x: 0, y: -visHalfH * 0.9 }, label: lab0 });
      scene.add(group);
      continue;
    }
    group.position.set(sp.x - cx * sc, sp.y + 0.06 - cy * sc, 0.6);
    scene.add(group);
    const lab = document.createElement('div');
    lab.className = 'rg-gal-label';
    lab.innerHTML = `<b>${w.name}</b><span>${w.en.toUpperCase()}</span>`;
    labelLayer.appendChild(lab);
    items.push({ id: w.id, w, sp: { x: sp.x, y: sp.y - 0.3 }, label: lab });
  }
  if (focusW) {
    // 特写模式：去掉网格背景装饰，背景更干净
    backdrop.material.map = null; backdrop.material.color.set(0x121a24); backdrop.material.needsUpdate = true;
  }
  const title = document.createElement('div');
  title.id = 'rg-gal-title';
  if (focusW) {
    title.innerHTML = `<b>${focusW.name} · ${focusW.en}</b><span>原皮模型特写（对照 docs/refs/weapons/${focusW.id}.jpg）</span>`;
    title.style.display = 'none';
  } else {
    title.innerHTML = '<b>S7 武器模型一览</b><span>无畏契约国服原皮外观 · 20 把枪械 + 近战刀（按 docs/refs/weapons 参考图逐把程序化拼装）</span>';
    camera.fov = 46; camera.updateProjectionMatrix();
    camera.position.set(0, 0, 6.0); camera.lookAt(0, 0, 0);
  }
  document.body.appendChild(title);
  const v = new THREE.Vector3();
  return {
    update() {
      const W = window.innerWidth, H = window.innerHeight;
      for (const it of items) {
        v.set(it.sp.x, it.sp.y, 0.6).project(camera);
        it.label.style.left = ((v.x * 0.5 + 0.5) * W) + 'px';
        it.label.style.top = ((-v.y * 0.5 + 0.5) * H) + 'px';
      }
    },
    dispose() { labelLayer.remove(); title.remove(); },
  };
}
function buildGalleryLights(scene, renderer) {
  if (renderer) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = new RoomEnvironment(renderer);
      applyWeaponEnvironment(pmrem.fromScene(env, 0.04).texture, 0.46);
      pmrem.dispose();
    } catch (e) { /* ignore */ }
  }
  scene.add(new THREE.HemisphereLight(0xe4edff, 0x2a3440, 1.55));
  const key = new THREE.DirectionalLight(0xfff4e4, 2.1); key.position.set(3, 5, 9); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc4ff, 1.1); rim.position.set(-7, 4, 2); scene.add(rim);
  const fill2 = new THREE.DirectionalLight(0xffe2b8, 0.75); fill2.position.set(6, -3, 6); scene.add(fill2);
}

// ─────────── 主构建 ───────────
export function buildRange({ dom, save, params, renderer }) {
  const touchUI = isTouchDevice();   // S16.7：手机/平板不显示「点击画面锁定鼠标开始训练」
  const gallery = params?.get('gallery') === '1';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.03, 400);

  if (gallery) {
    const gal = buildGallery(scene, camera, renderer, { focus: params?.get('focus') || '', yaw: parseFloat(params?.get('yaw') || '0') || 0 });
    return { scene, camera, update: () => gal.update(), resize: () => {}, api: { gallery: true, count: WEAPONS.length } };
  }

  // ───── 房间 + 假人 ─────
  const { world, scoreboard } = buildRangeRoom(scene, renderer);
  const dummyDefs = [
    { id: 'd5', name: '5米 假人', x: 3.2, z: 3, shield: 0 },
    { id: 'd10', name: '10米 假人', x: 0, z: -2, shield: 0 },
    { id: 'd20', name: '20米 重甲假人', x: -2.4, z: -12, shield: 50 },
    { id: 'd30', name: '30米 假人', x: 2.4, z: -22, shield: 0 },
    { id: 'd40', name: '40米 假人', x: 0, z: -32, shield: 0 },
  ];
  const dummies = [];
  const dummyViews = [];
  for (const def of dummyDefs) {
    const d = new TargetDummy({ id: def.id, name: def.name, x: def.x, z: def.z, shield: def.shield, respawn: 2.5 });
    const mv = buildDummyMesh(def);
    scene.add(mv.root);
    dummies.push(d);
    dummyViews.push({ def, dummy: d, mesh: mv, fall: 0, wasAlive: true, flash: 0 });
  }

  // ───── 玩家控制器 ─────
  const settings = (save && save.settings) || {};
  // S16.14 靶场枪声：与对局同一套 createAudio（原皮枪声 + 空仓/换弹/命中提示）
  const audio = createAudio({ enabled: true, volume: {
    master: (settings.masterVolume ?? 80) / 100,
    sfx: (settings.sfxVolume ?? 80) / 100,
    voice: settings.agentVoices === false ? 0 : (settings.sfxVolume ?? 80) / 100,
    music: (settings.musicVolume ?? 40) / 100,
  } });
  const unlockAudio = () => { audio.unlock(); };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  const keybinds = { fire: 'Mouse0', ads: 'Mouse2', reload: 'KeyR', ...(settings.keybinds || {}) };
  const controller = new PlayerController(camera, dom, world, { sensitivity: settings.sensitivity ?? 0.35, fov: MOVEMENT.fixedFovH });
  applyKeybinds(controller, save);
  controller.invertY = !!settings.invertY;
  controller.adsSensMul = Number.isFinite(+settings.adsSensitivity) ? +settings.adsSensitivity : 1;
  controller.ySensMul = Number.isFinite(+(settings.touch && settings.touch.touchY)) ? +(settings.touch.touchY) : 1;
  // 键位：把战斗键位暴露给本场景
  controller.keys.fire = keybinds.fire; controller.keys.ads = keybinds.ads; controller.keys.reload = keybinds.reload;
  controller.setPosition(0, 0.05, 8, 0, 0);
  scene.add(camera);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = hfovToVfov(MOVEMENT.fixedFovH, camera.aspect); camera.updateProjectionMatrix();

  // ───── 武器系统 + 第一人称模型 ─────
  const paramW = params?.get('weapon');
  let currentId = paramW && getWeapon(paramW) ? paramW : 'vandal';
  let ws = null;
  let time = 0;
  const viewmodel = new WeaponViewModel(camera, currentId);
  const appliedRecoil = { pitch: 0, yaw: 0 };
  let currentZoom = 1, lastZoom = 1;
  const stats = { shots: 0, pelletsFired: 0, pelletsHit: 0, damage: 0, headshots: 0, kills: 0, wallbangs: 0, lastHit: '' };
  const state = { weaponId: currentId, ammo: 0, reloading: false, ads: false, scoped: false, zoom: 1, spreadDeg: 0, recoilPitch: 0, paused: false };

  function equipWeapon(id, animate = true) {
    const w = getWeapon(id); if (!w) return;
    currentId = id;
    ws = new WeaponSystem(w, { reserve: Infinity, comfort: true });
    ws.startEquip();
    ws.ads = false;
    appliedRecoil.pitch = 0; appliedRecoil.yaw = 0;
    viewmodel.setWeapon(id, animate, w.equip || 0.75);
    if (animate) audio.equip();
    viewmodel.adsTarget = 0;
    controller.speedMul = w.moveSpeed / MOVEMENT.run; // 官方武器自带移速（狂徒 5.4 / 刀 6.75 …）
    updateHud(true);
  }

  // ───── 特效系统 ─────
  const fx = { tracers: [], decals: [], casings: [], dmgNums: [], muzzleTimer: 0, hitmarkTimer: 0, feedTimer: 0 };
  const holeTex = makeHoleTexture();
  // S16.18 枪口焰改由 viewmodel.muzzleFlash 多层立体焰体承担（挂枪口），场景只保留动态火光照亮环境
  const muzzleLight = new THREE.PointLight(0xffb377, 0, 5.8, 2); scene.add(muzzleLight);
  const tracerMatBase = new THREE.LineBasicMaterial({ color: 0xffdd8a, transparent: true, opacity: 0.82, depthWrite: false });
  const casingGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.028, 6);
  const casingMat = new THREE.MeshStandardMaterial({ color: 0xd6a445, metalness: 0.85, roughness: 0.3 });
  const holeMat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const holeGeo = new THREE.PlaneGeometry(0.19, 0.19);

  const hudRoot = document.createElement('div'); hudRoot.id = 'range-hud';
  const crossColor = settings.crosshairColor || '#00ff88';
  hudRoot.innerHTML = `
    <div class="rg-tl"><b>训练场</b><div class="rg-tl-rows">
      <span><i>挑战</i><em>简单</em></span>
      <span><i>机器人护甲</i><em>开启</em></span>
      <span><i>无限弹药</i><em>开启</em></span>
      <span class="tip">按 F3 更改设置</span>
    </div></div>
    <div id="rg-cross" style="--ch-color:${crossColor}">
      <i class="rg-ch rg-ch-t"></i><i class="rg-ch rg-ch-b"></i><i class="rg-ch rg-ch-l"></i><i class="rg-ch rg-ch-r"></i><i class="rg-ch-dot"></i>
    </div>
    <div id="rg-hitmark"><i></i><i></i><i></i><i></i></div>
    <div id="rg-scope"><div class="rg-scope-glass"></div><div class="rg-scope-h"></div><div class="rg-scope-v"></div><div class="rg-scope-dot"></div></div>
    <div id="rg-dmgnums"></div>
    <div id="rg-feed"></div>
    <div id="rg-empty">弹匣已空 · 按 R 换弹</div>
    <div class="rg-lock" id="rg-lock">点击画面锁定鼠标开始训练</div>
    <div id="rg-hint">WASD 移动 · Shift 静步 · Ctrl 蹲 · 空格跳 · 左键开火 · 右键开镜/连发/重击 · R 换弹 · 滚轮或 1-0 切枪（1 标配 2 正义 3 骇灵 4 蜂刺 5 雄鹿 6 判官 7 狂徒 8 幻影 9 冥驹 0 奥丁）· T 重置假人 · Esc 释放鼠标</div>
    <div id="rg-weapon">
      <div class="rg-wname"><b id="rg-wname">狂徒</b><span id="rg-wen">VANDAL</span></div>
      <div class="rg-ammo"><b id="rg-ammo">25</b><span>/ ∞</span></div>
      <div class="rg-wmeta" id="rg-wmeta"></div>
      <div class="rg-wspread" id="rg-wspread"></div>
    </div>
    <div id="rg-stats"></div>`;
  document.body.appendChild(hudRoot);
  const el = (id) => hudRoot.querySelector('#' + id);
  const crossEl = el('rg-cross'), hitmarkEl = el('rg-hitmark'), scopeEl = el('rg-scope'), feedEl = el('rg-feed'), emptyEl = el('rg-empty'), lockEl = el('rg-lock'), dmgLayer = el('rg-dmgnums');
  const ammoEl = el('rg-ammo'), wnameEl = el('rg-wname'), wenEl = el('rg-wen'), wmetaEl = el('rg-wmeta'), wspreadEl = el('rg-wspread'), statsEl = el('rg-stats');
  const chLines = { t: crossEl.querySelector('.rg-ch-t'), b: crossEl.querySelector('.rg-ch-b'), l: crossEl.querySelector('.rg-ch-l'), r: crossEl.querySelector('.rg-ch-r') };
  const chGap = crosshairStyle(settings).gap;
  try { applyCrosshair(crossEl, settings); } catch (_) {}
  if (touchUI) {
    // 手机 / 平板：不显示「点击画面锁定鼠标开始训练」以及底部键鼠键位提示，并提供一个返回按钮（触屏没有 Esc）
    hudRoot.classList.add('rg-touch');
    lockEl.classList.add('hidden'); lockEl.style.display = 'none';
    const hintEl = hudRoot.querySelector('#rg-hint'); if (hintEl) hintEl.style.display = 'none';
    const backBtn = document.createElement('button');
    backBtn.id = 'rg-back'; backBtn.textContent = '← 返回大厅';
    backBtn.addEventListener('click', (e) => {
      e.stopPropagation(); e.preventDefault();
      if (history.length > 1) history.back(); else location.href = location.pathname;
    });
    hudRoot.appendChild(backBtn);
  }

  function updateHud(force = false) {
    if (!ws) return;
    const w = ws.weapon;
    if (force) {
      wnameEl.textContent = w.name; wenEl.textContent = w.en.toUpperCase();
      const fm = effectiveFireMode(w, ws.ads);
      let mode = '';
      if (w.category === 'melee') mode = '近战 · 左键轻击 50 / 右键重击 75';
      else if (fm.mode === 'burst') mode = `${fm.burst} 连发（右键）`;
      else if (w.category === 'shotgun') mode = `${w.fireMode === 'auto' ? '全自动霰弹' : '单发霰弹'} · 每发 ${w.pellets} 颗弹丸`;
      else if (w.fireMode === 'auto') mode = w.rpmMax ? `全自动 · 射速爬升 ${w.rpm}→${w.rpmMax} 发/秒` : w.rpmRampMin ? `全自动 · 射速爬升 ${w.rpmRampMin}→${w.rpm} 发/秒` : `全自动 · ${w.rpm} 发/秒`;
      else mode = `半自动 · ${w.rpm} 发/秒`;
      wmetaEl.textContent = `${mode} · 移速 ${w.moveSpeed} m/s · 穿透：${w.penetration}${w.adsZoom ? ` · 开镜 ×${w.adsZoom}` : ''}${w.silenced ? ' · 消音' : ''}`;
    }
    ammoEl.textContent = w.category === 'melee' ? '—' : String(ws.ammo);
    ammoEl.style.color = (ws.ammo <= Math.max(1, Math.floor((w.mag || 1) * 0.25))) ? '#ff5b4d' : '#ece8e1';
  }
  function showFeed(text, cls = '') {
    feedEl.textContent = text; feedEl.className = 'show ' + cls;
    clearTimeout(fx.feedTimeout);
    fx.feedTimeout = setTimeout(() => { feedEl.className = ''; }, 2200);
  }
  function showEmpty() {
    emptyEl.classList.add('show');
    clearTimeout(fx.emptyTimeout);
    fx.emptyTimeout = setTimeout(() => emptyEl.classList.remove('show'), 1100);
  }
  function showHitMarker(head, kill) {
    hitmarkEl.classList.remove('show', 'head', 'kill');
    if (head) hitmarkEl.classList.add('head');
    if (kill) hitmarkEl.classList.add('kill');
    hitmarkEl.classList.add('show');
    fx.hitmarkTimer = kill ? 0.34 : 0.16;
  }

  function getMuzzleWorld() {
    camera.updateMatrixWorld(true);
    if (viewmodel.root) viewmodel.root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    if (viewmodel.getMuzzleWorld(v)) return v;
    return camera.localToWorld(new THREE.Vector3(0.18, -0.13, -0.85));
  }
  function spawnTracer(from, to) {
    if (fx.tracers.length > 18) { const old = fx.tracers.shift(); scene.remove(old.line); old.line.geometry.dispose(); }
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = tracerMatBase.clone();
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    fx.tracers.push({ line, mat, life: 0.085, total: 0.085 });
  }
  function spawnDecal(point, normal) {
    if (fx.decals.length > 70) { const old = fx.decals.shift(); scene.remove(old); }
    const m = new THREE.Mesh(holeGeo, holeMat);
    const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
    m.position.set(point.x + n.x * 0.01, point.y + n.y * 0.01, point.z + n.z * 0.01);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    m.rotateZ(Math.random() * 6.28);
    m.scale.setScalar(0.78 + Math.random() * 0.5);
    scene.add(m); fx.decals.push(m);
  }
  function spawnCasing() {
    if (fx.casings.length > 26) { const old = fx.casings.shift(); scene.remove(old.mesh); }
    const mesh = new THREE.Mesh(casingGeo, casingMat);
    const start = camera.localToWorld(new THREE.Vector3(0.16, -0.09, -0.28));
    mesh.position.copy(start); mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 6);
    scene.add(mesh);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const fw = camera.getWorldDirection(new THREE.Vector3());
    const vel = right.clone().multiplyScalar(1.3 + Math.random() * 1.2).addScaledVector(up, 1.2 + Math.random() * 0.8).addScaledVector(fw, 0.25 + Math.random() * 0.3);
    vel.x += controller.vel.x; vel.z += controller.vel.z;
    fx.casings.push({ mesh, vel, life: 1.3, spin: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20) });
  }
  function triggerMuzzleFlash(pos, silenced = false) {
    if (viewmodel) viewmodel.flashMuzzle(1, silenced);
    muzzleLight.position.copy(pos);
    muzzleLight.intensity = silenced ? 1.7 : 3.4;
    fx.muzzleTimer = silenced ? 0.042 : 0.06;
  }
  function spawnDamageNumber(point, dmg, zone, killed, wallbang) {
    const elDiv = document.createElement('div');
    elDiv.className = 'rg-dmgnum' + (zone === 'head' ? ' head' : '') + (killed ? ' kill' : '');
    elDiv.textContent = `${zone === 'head' ? '爆头 ' : ''}${Math.round(dmg)}${killed ? ' · 击杀' : ''}${wallbang ? ' · 穿墙' : ''}`;
    dmgLayer.appendChild(elDiv);
    fx.dmgNums.push({ el: elDiv, pos: point.isVector3 ? point.clone() : new THREE.Vector3(point.x, point.y, point.z), age: 0, life: 0.95, drift: (Math.random() - 0.5) * 26 });
  }

  // ───── 开火 / 命中 ─────
  function makeCtx() {
    const w = ws.weapon;
    const speed = Math.hypot(controller.vel.x, controller.vel.z);
    const speedRatio = w.moveSpeed > 0 ? Math.min(1.25, speed / w.moveSpeed) : 0;
    return { time, speedRatio, grounded: controller.grounded, crouched: controller.isCrouched, ads: ws.ads && !ws.reloading && !ws.equipTimer };
  }
  function handleMelee(e) {
    viewmodel.playMelee();
    const eye = controller.getEye(new THREE.Vector3());
    const fw = controller.getForward(new THREE.Vector3()); fw.y = 0; fw.normalize();
    let best = null, bestD = 1.9;
    for (const d of dummies) {
      if (!d.alive) continue;
      const dx = d.pos.x - controller.pos.x, dz = d.pos.z - controller.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > bestD) continue;
      const dot = (dx * fw.x + dz * fw.z) / (dist || 1);
      if (dist > 0.8 && dot < 0.55) continue;
      best = d; bestD = dist;
    }
    if (best) {
      const res = best.takeDamage(e.damage, 'body');
      stats.damage += res.dealt;
      stats.pelletsHit++; stats.pelletsFired++;
      if (res.killed) stats.kills++;
      stats.lastHit = `${best.name} 身体 -${res.dealt}${res.killed ? ' 击杀' : ''}`;
      const pt = new THREE.Vector3(best.pos.x, 1.15, best.pos.z);
      spawnDamageNumber(pt, res.dealt, 'body', res.killed, false);
      showHitMarker(false, res.killed);
      if (res.killed) showFeed(`击杀 ${best.name} · 近战`, 'kill');
    } else stats.pelletsFired++;
    updateHud();
  }
  function handleShot(e) {
    if (!e) return;
    if (e.melee) { audio.shot(ws.weapon, { human: true }); handleMelee(e); return; }
    audio.shot(ws.weapon, { human: true });
    stats.shots++; stats.pelletsFired += e.pellets.length;
    viewmodel.kick(e.ads ? 0.55 : 1.0);
    const origin = camera.position.clone();
    const baseDir = camera.getWorldDirection(new THREE.Vector3()).normalize();
    const muzzlePos = getMuzzleWorld();
    triggerMuzzleFlash(muzzlePos, ws.weapon.silenced);
    spawnCasing();
    let anyHit = false, anyHead = false, anyKill = false, killedName = '', lastZone = '', lastWall = false, lastDmg = 0, lastPoint = null;
    for (const p of e.pellets) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.dPitch * DEG2RAD, p.dYaw * DEG2RAD, 0, 'YXZ'));
      const dir = baseDir.clone().applyQuaternion(q).normalize();
      const hit = hitscanShot({ origin, dir, world, targets: dummies, weapon: ws.weapon });
      let endPoint = origin.clone().addScaledVector(dir, hit.t || 60);
      if (hit.hit === 'target') {
        endPoint = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z);
        const targetName = hit.target.name;
        const res = hit.target.takeDamage(hit.damage, hit.zone);
        if (res.dealt > 0) {
          anyHit = true; if (hit.zone === 'head') anyHead = true; if (res.killed) { anyKill = true; killedName = targetName; }
          stats.pelletsHit++; stats.damage += res.dealt;
          if (hit.zone === 'head') stats.headshots++;
          if (res.killed) stats.kills++;
          if (hit.wallBang) stats.wallbangs++;
          stats.lastHit = `${targetName} ${hit.zone === 'head' ? '头部' : hit.zone === 'legs' ? '腿部' : '身体'} -${res.dealt}${hit.wallBang ? '（穿墙）' : ''}${res.killed ? ' 击杀' : ''}`;
          spawnDamageNumber(hit.point, res.dealt, hit.zone, res.killed, hit.wallBang);
          lastDmg = res.dealt; lastZone = hit.zone; lastWall = hit.wallBang; lastPoint = endPoint.clone();
        }
      } else if (hit.hit === 'wall') {
        endPoint = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z);
        spawnDecal(hit.point, hit.normal);
      }
      spawnTracer(muzzlePos, endPoint);
    }
    if (anyHit) {
      try { audio.hit(anyHead); } catch (_) {}
      showHitMarker(anyHead, anyKill);
      if (anyKill) showFeed(`击杀 ${killedName}${anyHead ? ' · 爆头' : ''}${lastWall ? ' · 穿墙' : ''}`, 'kill');
      else if (lastPoint) { /* 命中飘字已在 spawnDamageNumber */ }
    }
    updateHud();
  }

  // ───── 操作输入 ─────
  function pressFire() {
    const ctx = makeCtx();
    const before = ws.ammo;
    const shot = ws.pressTrigger(ctx);
    if (shot) { handleShot(shot); return shot; }
    if (ws.weapon.category !== 'melee' && before <= 0 && !ws.reloading && ws.equipTimer <= 0) { showEmpty(); audio.empty(); }
    updateHud();
    return null;
  }
  function releaseFire() { ws.releaseTrigger(); }
  function setAds(on) {
    if (!ws) return;
    on = !!on;
    const w = ws.weapon;
    // 佩枪不能开镜：只有标配右键是 3 连发切换（不缩放 FOV、不抬枪）；其余佩枪右键无功能
    if (w.category === 'sidearm' && w.id !== 'classic') return;
    if (w.id === 'classic' && on && ws.ads) return; // 已处于连发形态时不重复切换
    if (on) {
      if (ws.ads) { ws.toggleAdsZoom(); return; } // 开镜状态下再次按 ADS：切换狙击镜倍率（冥驹 5x ↔ 2.5x）
      ws.ads = true;
    } else {
      if (!ws.ads) return;
      ws.ads = false;
    }
    updateHud(true);
  }
  function reload() {
    if (ws.startReload()) { viewmodel.playReload(ws.reloadTotal || ws.weapon.reload); audio.reload(ws.reloadTotal || ws.weapon.reload, ws.weapon); }
  }
  function cycleWeapon(dir = 1) {
    const idx = WEAPONS.findIndex(w => w.id === currentId);
    const next = WEAPONS[(idx + dir + WEAPONS.length) % WEAPONS.length];
    equipWeapon(next.id);
  }
  function resetDummies() {
    for (const d of dummies) d.reset();
    for (const dv of dummyViews) { dv.fall = 0; dv.wasAlive = true; dv.mesh.root.rotation.set(0, 0, 0); dv.mesh.root.position.y = 0; }
    showFeed('训练假人已重置');
  }
  function teleport(x, y, z, yaw = 0, pitch = 0) { controller.setPosition(x, y, z, yaw, pitch); }
  function aimAtDummy(idOrIndex = 0, zone = 'body', dist = 10) {
    let d = null;
    if (typeof idOrIndex === 'string') d = dummies.find(x => x.id === idOrIndex);
    else d = dummies[idOrIndex];
    if (!d) return false;
    const zy = zone === 'head' ? 1.68 : zone === 'legs' ? 0.39 : 1.17;
    const pz = Math.min(RANGE_ROOM.frontZ - 1.5, d.pos.z + dist);
    const px = d.pos.x;
    controller.setPosition(px, 0.05, pz, 0, 0);
    const ex = px, ey = 0.05 + MOVEMENT.eyeHeight, ez = pz;
    const dx = d.pos.x - ex, dz = d.pos.z - ez, dy = zy - ey;
    controller.yaw = Math.atan2(-dx, -dz);
    controller.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    controller._clampPitch();
    controller._syncCamera();
    return true;
  }

  // ───── DOM 输入 ─────
  function onMouseDown(e) {
    if (!controller.locked) {
      if (e.target === dom) { if (!touchUI) controller.lock(); e.preventDefault(); }
      return;
    }
    const code = 'Mouse' + e.button;
    if (code === keybinds.fire) { pressFire(); e.preventDefault(); }
    else if (code === keybinds.ads) { setAds(true); e.preventDefault(); }
  }
  function onMouseUp(e) {
    const code = 'Mouse' + e.button;
    if (code === keybinds.fire) releaseFire();
    else if (code === keybinds.ads) setAds(false);
  }
  function onContextMenu(e) { e.preventDefault(); }
  function onWheel(e) { if (controller.locked) { cycleWeapon(e.deltaY > 0 ? 1 : -1); e.preventDefault(); } }
  function onKeyDown(e) {
    if (e.repeat) return;
    if (e.code === 'Escape') return;
    if (e.code === keybinds.reload) { reload(); return; }
    if (e.code === keybinds.fire) { pressFire(); return; }
    if (e.code === keybinds.ads) { setAds(true); return; }
    if (e.code === 'KeyT') { resetDummies(); return; }
    if (e.code.startsWith('Digit')) {
      const n = e.code === 'Digit0' ? 10 : Number(e.code.slice(5));
      if (n >= 1 && n <= 10) equipWeapon(QUICK_WEAPONS[n - 1]);
      return;
    }
    if (!controller.locked) { /* 允许测试用按键直接触发切枪 */ }
  }
  function onKeyUp(e) {
    if (e.code === keybinds.fire) releaseFire();
    if (e.code === keybinds.ads) setAds(false);
  }
  dom.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  dom.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  const lockCheck = setInterval(() => { if (!touchUI) lockEl.classList.toggle('hidden', controller.locked); }, 200);

  // ───── S16.8 触屏操控（仅触摸设备）：虚拟摇杆 + 拖动视角 + 开火/开镜/换弹/跳/蹲/静步/切枪/重置 ─────
  let touchCtl = null;
  const toggleTouchBtn = (name) => { controller.setTouchBtn(name, !controller.touch[name]); };
  const cycleTouchWeapon = () => {
    const i = QUICK_WEAPONS.indexOf(currentId);
    equipWeapon(QUICK_WEAPONS[(i + 1) % QUICK_WEAPONS.length]);
  };
  if (touchUI) {
    touchCtl = createTouchControls({
      dom, controller, mount: hudRoot,
      canLook: () => true,
      settings,
      onLook: (dx, dy) => controller.applyTouchLook(dx, dy, { ads: !!(ws && ws.ads) }),
      buttons: [
        { id: 'fire', icon: 'fire', label: '开火', onDown: () => pressFire(), onUp: () => releaseFire(), visible: () => getTouch(save).fireLeft !== 'off' },
        { id: 'fire2', icon: 'fire', label: '开火', onDown: () => pressFire(), onUp: () => releaseFire(), visible: () => { const fr = getTouch(save).fireRight; return fr === 'always' || (fr === 'ads' && !!(ws && ws.ads)); } },
        { id: 'ads', icon: 'ads', label: '瞄准', onDown: () => { if (getTouch(save).adsMode === 'hold') setAds(true); else { if (ws.ads) setAds(false); else setAds(true); } }, onUp: () => { if (getTouch(save).adsMode === 'hold') setAds(false); }, active: () => !!(ws && ws.ads) },
        { id: 'reload', icon: 'reload', label: '换弹', onDown: () => reload() },
        { id: 'jump', icon: 'jump', label: '跳跃', onDown: () => controller.setTouchBtn('jump', true), onUp: () => controller.setTouchBtn('jump', false) },
        { id: 'crouch', icon: 'crouch', label: '下蹲', onDown: () => { if (getTouch(save).crouchMode === 'hold') controller.setTouchBtn('crouch', true); else toggleTouchBtn('crouch'); }, onUp: () => { if (getTouch(save).crouchMode === 'hold') controller.setTouchBtn('crouch', false); }, active: () => controller.touch.crouch },
        { id: 'walk', icon: 'walk', label: '静步', toggle: 'walk', active: () => controller.touch.walk, visible: () => getTouch(save).walkMode !== 'inner' },
        { id: 'swap', icon: 'swap', label: '切枪', onDown: () => cycleTouchWeapon() },
        { id: 'reset', icon: 'reset', label: '重置', onDown: () => resetDummies() },
      ],
    });
  }

  // ───── 每帧更新 ─────
  const projV = new THREE.Vector3();
  const prevLook = { yaw: 0, pitch: 0 };
  let lastBoard = '';
  function update(dt, force = false) {
    if (state.paused && !force) return;
    time += dt;
    // 玩家移动 / 视角
    controller.update(dt);
    if (!touchUI && !controller.locked) lockEl.classList.remove('hidden');

    const ctx = makeCtx();
    const events = ws.update(dt, ctx);
    for (const e of events) {
      if (e.type === 'shot') handleShot(e);
      else if (e.type === 'empty') { showEmpty(); audio.empty(); }
      else if (e.type === 'reloadDone') { viewmodel.reload = 0; updateHud(true); }
    }
    // 后坐力同步到相机（含回正）
    const dp = ws.recoilOffset.pitch - appliedRecoil.pitch;
    const dyaw = ws.recoilOffset.yaw - appliedRecoil.yaw;
    if (Math.abs(dp) > 1e-5 || Math.abs(dyaw) > 1e-5) {
      controller.pitch += dp * DEG2RAD;
      controller.yaw -= dyaw * DEG2RAD;
      controller._clampPitch();
      appliedRecoil.pitch = ws.recoilOffset.pitch;
      appliedRecoil.yaw = ws.recoilOffset.yaw;
      controller._syncCamera();
    }
    // 开镜缩放
    const zt = (ws.ads && ws.adsZoom && !ws.reloading && ws.equipTimer <= 0) ? ws.adsZoom() : 1;
    currentZoom += (zt - currentZoom) * Math.min(1, dt * 16);
    state.scoped = currentZoom > 1.06 && zt > 1 && !!ws.weapon.scope && viewmodel.ads > 0.55;
    if (Math.abs(currentZoom - lastZoom) > 0.002 || (zt === 1 && lastZoom !== 1 && Math.abs(currentZoom - 1) < 0.005)) {
      if (zt === 1 && Math.abs(currentZoom - 1) < 0.01) currentZoom = 1;
      camera.fov = hfovToVfov(MOVEMENT.fixedFovH / currentZoom, camera.aspect);
      camera.updateProjectionMatrix();
      lastZoom = currentZoom;
    }
    // 视角滞后（武器 sway）
    const lookDx = (controller.yaw - prevLook.yaw) * RAD2DEG;
    const lookDy = (controller.pitch - prevLook.pitch) * RAD2DEG;
    if (Math.abs(lookDx) < 25 && Math.abs(lookDy) < 25) viewmodel.addSway(lookDx * 14, lookDy * 14);
    prevLook.yaw = controller.yaw; prevLook.pitch = controller.pitch;

    // 第一人称模型
    viewmodel.adsTarget = (ws.ads && ws.weapon.category !== 'sidearm' && !ws.reloading && ws.equipTimer <= 0) ? 1 : 0;
    viewmodel.spreadDeg = ws.getSpreadDeg(ctx);
    const hspeed = Math.hypot(controller.vel.x, controller.vel.z);
    viewmodel.update(dt, { moving: Math.min(1, hspeed / MOVEMENT.run), grounded: controller.grounded });
    viewmodel.root.visible = !(ws.weapon.scope && currentZoom > 1.08 && viewmodel.ads > 0.8);

    // 假人视觉更新
    for (const dv of dummyViews) {
      const d = dv.dummy, mv = dv.mesh;
      d.update(dt);
      if (d.alive && !dv.wasAlive) { dv.fall = 0; mv.root.rotation.set(0, 0, 0); mv.root.position.y = 0; }
      dv.wasAlive = d.alive;
      if (!d.alive) dv.fall = Math.min(1, dv.fall + dt * 4.5);
      else dv.fall = Math.max(0, dv.fall - dt * 6);
      mv.root.rotation.x = -1.42 * dv.fall;
      mv.root.position.y = 0.06 * dv.fall;
      const flash = d.hitFlash > 0 ? 1 : 0;
      mv.bodyMat.emissive.setRGB(flash * 0.55, flash * 0.16, flash * 0.12);
      mv.targetMat.emissive.setRGB(0.50 + flash * 0.5, 0.085 + flash * 0.22, 0.06 + flash * 0.07);
      mv.root.visible = true;
      // 官方训练场无血条：命中反馈交给准星/飘字，血条对象保留但隐藏
      mv.bar.visible = false;
    }
    // 吊挂计分板：得分（击杀累计）/ 剩余（存活假人数）
    const aliveCount = dummies.reduce((n, d) => n + (d.alive ? 1 : 0), 0);
    const bkey = `${stats.kills}|${aliveCount}`;
    if (bkey !== lastBoard) { lastBoard = bkey; if (scoreboard) scoreboard.set(stats.kills, aliveCount); }
    // 特效更新
    if (fx.muzzleTimer > 0) {
      fx.muzzleTimer -= dt;
      if (fx.muzzleTimer <= 0) muzzleLight.intensity = 0;
    }
    for (let i = fx.tracers.length - 1; i >= 0; i--) {
      const t = fx.tracers[i]; t.life -= dt;
      t.mat.opacity = Math.max(0, t.life / t.total) * 0.85;
      if (t.life <= 0) { scene.remove(t.line); t.line.geometry.dispose(); fx.tracers.splice(i, 1); }
    }
    for (let i = fx.casings.length - 1; i >= 0; i--) {
      const c = fx.casings[i]; c.life -= dt;
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.y += c.spin.y * dt; c.mesh.rotation.z += c.spin.z * dt;
      if (c.mesh.position.y < 0.015) { c.mesh.position.y = 0.015; c.vel.y *= -0.28; c.vel.x *= 0.5; c.vel.z *= 0.5; c.spin.multiplyScalar(0.5); }
      if (c.life <= 0) { scene.remove(c.mesh); fx.casings.splice(i, 1); }
    }
    for (let i = fx.dmgNums.length - 1; i >= 0; i--) {
      const n = fx.dmgNums[i]; n.age += dt;
      if (n.age >= n.life) { n.el.remove(); fx.dmgNums.splice(i, 1); continue; }
      projV.copy(n.pos).project(camera);
      if (projV.z > 1) { n.el.style.display = 'none'; continue; }
      n.el.style.display = 'block';
      const x = (projV.x * 0.5 + 0.5) * window.innerWidth + n.drift * (n.age / n.life);
      const y = (-projV.y * 0.5 + 0.5) * window.innerHeight - 18 - n.age * 46;
      n.el.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${n.age < 0.1 ? 1.15 : 1})`;
      n.el.style.opacity = String(Math.min(1, (n.life - n.age) / 0.3));
    }
    if (fx.hitmarkTimer > 0) {
      fx.hitmarkTimer -= dt;
      if (fx.hitmarkTimer <= 0) hitmarkEl.classList.remove('show', 'head', 'kill');
    }
    // HUD / 准星 / 开镜遮罩
    const spread = ws.getSpreadDeg(ctx);
    state.ads = !!ws.ads; state.zoom = currentZoom; state.spreadDeg = spread; state.ammo = ws.ammo; state.reloading = ws.reloading; state.recoilPitch = ws.recoilOffset.pitch;
    const vf = camera.fov * DEG2RAD;
    const pxPerRad = (window.innerHeight / 2) / Math.tan(vf / 2);
    const gap = Math.min(170, chGap + Math.tan(spread * DEG2RAD) * pxPerRad);
    chLines.t.style.transform = `translate(-50%, calc(-100% - ${gap}px))`;
    chLines.b.style.transform = `translate(-50%, ${gap}px)`;
    chLines.l.style.transform = `translate(calc(-100% - ${gap}px), -50%)`;
    chLines.r.style.transform = `translate(${gap}px, -50%)`;
    crossEl.style.display = (ws.reloading || state.scoped) ? 'none' : 'block';
    scopeEl.classList.toggle('show', state.scoped);
    ammoEl.textContent = ws.weapon.category === 'melee' ? '—' : String(ws.ammo);
    ammoEl.style.color = ws.ammo <= Math.max(1, Math.floor((ws.weapon.mag || 1) * 0.25)) && ws.weapon.category !== 'melee' ? '#ff5b4d' : '#ece8e1';
    const stance = !controller.grounded ? '腾空' : controller.isCrouched ? '蹲走' : controller.walking ? '静步' : hspeed > 0.2 ? '跑动' : '静止';
    wspreadEl.textContent = `散布 ${spread.toFixed(2)}° · ${stance} ${Math.round(hspeed * 10) / 10}m/s · 移速倍率 ${(controller.speedMul).toFixed(2)} · 后坐 ${ws.recoilOffset.pitch.toFixed(1)}°${ws.reloading ? ' · 换弹中…' : ''}${ws.equipTimer > 0 ? ' · 装备中…' : ''}${ws.ads ? ' · 开镜' : ''}`;
    const acc = stats.pelletsFired ? Math.round(stats.pelletsHit / stats.pelletsFired * 100) : 0;
    statsEl.innerHTML = `<b>训练统计</b><span>开火 ${stats.shots} 次 · 弹丸 ${stats.pelletsFired} · 命中 ${stats.pelletsHit}（${acc}%）</span><span>爆头 ${stats.headshots} · 击杀 ${stats.kills} · 穿墙 ${stats.wallbangs} · 总伤害 ${stats.damage}</span><span class="last">${stats.lastHit || '—'}</span>`;
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = hfovToVfov(MOVEMENT.fixedFovH / currentZoom, camera.aspect);
    camera.updateProjectionMatrix();
  }
  // 用固定步长推进（测试用，绕开低帧率）
  function advance(seconds) {
    const n = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < n; i++) update(1 / 60, true);
  }

  equipWeapon(currentId, false);
  // 初始装备也要走 equip 动画（默认 1 秒）
  ws.startEquip();
  viewmodel.equip = 1;
  viewmodel.equipDuration = Math.max(0.26, getWeapon(currentId).equip || 0.42);
  controller.speedMul = getWeapon(currentId).moveSpeed / MOVEMENT.run;
  updateHud(true);

  const api = {
    get state() { return { ...state, weapon: currentId, weaponName: ws.weapon.name, ammo: ws.ammo, mag: ws.mag, bloom: ws.bloom, recoil: ws.recoilOffset.pitch, equipTimer: ws.equipTimer, reloadTimer: ws.reloadTimer, shots: stats.shots, pelletsFired: stats.pelletsFired, pelletsHit: stats.pelletsHit, kills: stats.kills, damage: stats.damage, headshots: stats.headshots, wallbangs: stats.wallbangs, player: { x: controller.pos.x, y: controller.pos.y, z: controller.pos.z, yaw: controller.yaw, pitch: controller.pitch }, dummies: dummies.map(d => ({ id: d.id, name: d.name, hp: d.hp, shield: d.shield, alive: d.alive, damaged: d.damageTaken })) }; },
    stats, controller, get ws() { return ws; }, viewmodel, dummies, world, camera, scene, audio,
    setWeapon(id) { equipWeapon(id, true); },
    firePress: pressFire, fireRelease: releaseFire, setAds, reload, cycleWeapon, resetDummies, teleport, aimAtDummy, advance,
    setPaused(v) { state.paused = !!v; },
    getSpreadDeg() { return ws.getSpreadDeg(makeCtx()); },
    setTestKeys(k) { controller.setTestKeys(k); },
    get touch() { return touchCtl; },
    dispose() {
      clearInterval(lockCheck);
      if (touchCtl) { try { touchCtl.dispose(); } catch (_) {} touchCtl = null; }
      clearTimeout(fx.feedTimeout); clearTimeout(fx.emptyTimeout);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      dom.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      try { audio.dispose(); } catch (_) {}
      // S16.7：同一页面内卸载靶场场景 → 释放玩家控制器（document 级鼠标/键盘/指针锁监听）
      try { controller.dispose(); } catch (_) {}
      try { if (document.pointerLockElement === dom) document.exitPointerLock(); } catch (_) {}
      hudRoot.remove();
    },
  };

  return { scene, camera, update, resize, api };
}