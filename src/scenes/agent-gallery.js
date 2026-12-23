// S10 特工模型展示场景：?dev=agents&group=all|duelists|roles|closeup
// 用于检查 30 名特工的体型 / 发型 / 服装 / 专属道具 / PBR 材质与发光件。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AGENTS, getAgent } from '../data/agents.js?v=8873bf1a';
import { buildAgentAvatar } from '../agents/agent-model-v3.js?v=61596f81';

const GROUPS = {
  all: () => AGENTS.map(a => a.id),
  duelists: () => AGENTS.filter(a => a.role === 'duelist').map(a => a.id),
  initiators: () => AGENTS.filter(a => a.role === 'initiator').map(a => a.id),
  controllers: () => AGENTS.filter(a => a.role === 'controller').map(a => a.id),
  sentinels: () => AGENTS.filter(a => a.role === 'sentinel').map(a => a.id),
  roles: () => AGENTS.filter(a => a.role !== 'duelist').map(a => a.id),
  closeup: () => ['jett', 'neon', 'sage', 'hush', 'miks', 'veto', 'waylay', 'iso'],
  five: () => ['jett', 'sage', 'miks', 'hush', 'veto'],
};
const ROLE_CN = { duelist: '决斗', initiator: '先锋', controller: '控场', sentinel: '哨卫' };
const ROLE_COL = { duelist: '#ff7c6b', initiator: '#ffd166', controller: '#b48cff', sentinel: '#5ce4cf' };
const WEAPON_BY_ROLE = { duelist: 'vandal', initiator: 'phantom', controller: 'vandal', sentinel: 'spectre' };

function makeBackdropTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0a0f16'); g.addColorStop(0.55, '#121a24'); g.addColorStop(0.82, '#1b2531'); g.addColorStop(1, '#0b1017');
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeLabel(agent) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const x = cv.getContext('2d');
  x.clearRect(0, 0, 512, 128);
  x.textAlign = 'center';
  // 半透明底条
  x.fillStyle = 'rgba(8,12,18,0.72)';
  x.fillRect(24, 22, 464, 84);
  x.fillStyle = ROLE_COL[agent.role] || '#5ce4cf';
  x.fillRect(24, 22, 464, 4);
  x.fillStyle = '#f2f5ef';
  x.font = '800 44px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  x.fillText(agent.name, 256, 76);
  x.fillStyle = 'rgba(205,216,224,0.78)';
  x.font = '700 22px "Segoe UI", Arial, sans-serif';
  x.fillText(`${agent.en.toUpperCase()} · ${ROLE_CN[agent.role] || ''}`, 256, 100);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.96, 0.24, 1);
  sp.position.y = 2.08;
  return sp;
}

export function buildAgentGallery({ renderer, params }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1017);
  scene.fog = new THREE.Fog(0x0b1017, 26, 70);

  // 工作室背景球 + 地面
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(55, 24, 16),
    new THREE.MeshBasicMaterial({ map: makeBackdropTexture(), side: THREE.BackSide, fog: false })
  );
  scene.add(sky);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x111821, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.55 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(42, 56), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // 地面同心刻度环 + 中轴发光条
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x3a4a5a, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  for (const r of [6, 9, 12, 15]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.015, r + 0.015, 96), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; scene.add(ring);
  }
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x5ce4cf, transparent: true, opacity: 0.22 });
  const backBar = new THREE.Mesh(new THREE.PlaneGeometry(30, 0.035), lineMat); backBar.position.set(0, 2.8, -3.6); scene.add(backBar);

  // 灯光：主光暖白 + 侧补冷蓝 + 背后双侧轮廓光
  scene.add(new THREE.HemisphereLight(0xdce8ff, 0x26303c, 0.52));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.38);
  key.position.set(6, 11, 9); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 9; sc.bottom = -2; sc.near = 1; sc.far = 30;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9cc8ff, 0.5); fill.position.set(-8, 5, 6); scene.add(fill);
  const rimL = new THREE.PointLight(0x4fd8ff, 22, 24, 2); rimL.position.set(-7, 3.2, -3.2); scene.add(rimL);
  const rimR = new THREE.PointLight(0xff5a6a, 18, 24, 2); rimR.position.set(7, 3.2, -3.2); scene.add(rimR);

  let envTex = null;
  if (renderer) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
      pmrem.dispose();
    } catch (_) { envTex = null; }
  }

  // 构建 30 名特工
  const entries = new Map();
  let shadowCount = 0;
  for (const ag of AGENTS) {
    const avatar = buildAgentAvatar(ag.id, { team: 'team0', env: envTex, lazyOfficial: true });
    avatar.root.visible = false;
    // 只让少量模型投影，降低软渲染压力
    if (shadowCount < 8) { avatar.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); shadowCount++; }
    const label = makeLabel(ag);
    label.visible = false;
    scene.add(avatar.root); scene.add(label);
    entries.set(ag.id, {
      ag, avatar, label, x: 0, y: 0, z: 0, yaw: Math.PI, turn: 0,
      weapon: WEAPON_BY_ROLE[ag.role] || 'vandal',
    });
  }

  const camera = new THREE.PerspectiveCamera(27, window.innerWidth / window.innerHeight, 0.1, 120);
  const time = { t: 0, yawOff: 0, zoom: 1, cols: 0, rows: 0, curGroup: 'all', camBase: new THREE.Vector3(0, 2.4, 14), target: new THREE.Vector3(0, 1.0, 0) };
  const state = { group: params?.get('group') || 'all', yaw: Number(params?.get('yaw') || 0), drag: false, lastX: 0 };

  function layout(ids, cols) {
    for (const e of entries.values()) { e.avatar.root.visible = false; e.label.visible = false; }
    const n = ids.length;
    if (!n) return;
    const single = n === 1;
    const c = Math.max(1, Math.min(cols || Math.min(5, n), n));
    const rows = Math.ceil(n / c);
    let gapX, gapZ, elevDeg;
    if (single) { gapX = 1.4; gapZ = 0; elevDeg = 5; }
    else if (state.group === 'all') { gapX = 1.22; gapZ = 1.32; elevDeg = 24; }
    else if (state.group === 'closeup') { gapX = 1.38; gapZ = 1.25; elevDeg = 16; }
    else if (state.group === 'roles' || state.group === 'initiators' || state.group === 'controllers' || state.group === 'sentinels') { gapX = 1.3; gapZ = 1.3; elevDeg = rows > 2 ? 23 : 17; }
    else { gapX = c <= 5 ? 1.42 : 1.22; gapZ = 1.5; elevDeg = rows > 1 ? 18 : 7; }
    const stagger = rows > 1 ? gapX * 0.5 : 0;
    for (let i = 0; i < n; i++) {
      const e = entries.get(ids[i]); if (!e) continue;
      e.avatar.ensureOfficial && e.avatar.ensureOfficial();
      const r = Math.floor(i / c), col = i % c;
      const rowCount = r === rows - 1 ? (n - r * c) : c;
      let x = (col - (rowCount - 1) / 2) * gapX;
      if (stagger && r % 2 === 1) x += stagger * 0.5;
      if (stagger && r % 2 === 0 && rows >= 3) x -= stagger * 0.35;
      const z = (r - (rows - 1) / 2) * gapZ;
      e.x = x; e.z = z; e.y = 0;
      e.avatar.root.visible = true;
      e.avatar.root.position.set(x, 0, z);
      e.turn = single ? 0.16 : ((i + r) % 2 ? 1 : -1) * 0.13;
      e.avatar.root.rotation.y = Math.PI + state.yaw * Math.PI / 180 + e.turn;
      e.label.visible = state.yaw === 0;
      e.label.position.set(x, 2.1, z);
      e.avatar.update(0.016, { x, y: 0, z, yaw: Math.PI + state.yaw * Math.PI / 180 + e.turn, alive: true, speed: 0, aiming: false, gunVisible: false, ringOpacity: single || (state.ids || []).length <= 5 ? 0.65 : 0.34, weaponId: e.weapon });
    }
    // 相机自动适配（俯角排布多行 + 交错行，避免前后排遮挡）
    const aspect = Math.max(0.6, window.innerWidth / window.innerHeight);
    const vfov = camera.fov * Math.PI / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const elev = elevDeg * Math.PI / 180;
    const totalW = c * gapX + (rows > 1 && stagger ? stagger * 0.5 : 0) + (single ? 0.1 : 0.7);
    const rowSpan = Math.max(0, rows - 1) * gapZ;
    const projH = 2.28 + rowSpan * Math.sin(elev);
    const distW = (totalW * 0.5) / Math.tan(hfov / 2);
    const distH = (projH * 0.5) / Math.tan(vfov / 2);
    const dist = Math.max(distW, distH) * (single ? 1.06 : 1.0) + (single ? 0.15 : 0.45);
    const lookY = 1.02 + rowSpan * Math.sin(elev) * 0.36;
    const camY = lookY + Math.tan(elev) * dist;
    time.camBase.set(0, camY, dist);
    time.target.set(0, lookY, rows > 1 ? -rowSpan * 0.18 : 0);
    time.cols = c; time.rows = rows; time.curGroup = state.group;
    state.ids = ids.slice();
    applyCamera();
  }

  function applyCamera() {
    const z = Math.max(2.2, time.camBase.z * time.zoom);
    camera.position.set(time.camBase.x, time.camBase.y, z);
    camera.lookAt(time.target);
  }

  function setGroup(name, opts = {}) {
    const fn = GROUPS[name] || GROUPS.all;
    state.group = GROUPS[name] ? name : 'all';
    let ids = fn();
    if (opts.ids) ids = opts.ids.filter(id => getAgent(id));
    if (!ids.length) ids = fn();
    if (opts.yaw != null) state.yaw = opts.yaw;
    const defCols = state.group === 'all' ? 8 : (state.group === 'five' ? 5 : (state.group === 'duelists' ? 5 : (state.group === 'closeup' ? 4 : (state.group === 'roles' ? 7 : 7))));
    layout(ids, opts.cols ?? defCols);
    return ids.length;
  }

  // 简单鼠标拖拽旋转 / 滚轮缩放
  function onDown(e) { state.drag = true; state.lastX = e.clientX; }
  function onMove(e) {
    if (!state.drag) return;
    const dx = e.clientX - state.lastX; state.lastX = e.clientX;
    state.yaw = (state.yaw + dx * 0.45) % 360;
    for (const id of state.ids || []) {
      const ent = entries.get(id); if (!ent) continue;
      ent.yaw = Math.PI + state.yaw * Math.PI / 180;
      ent.avatar.root.rotation.y = ent.yaw + ent.turn;
      ent.label.visible = Math.abs(((state.yaw + 180) % 360) - 180) < 12;
    }
  }
  function onUp() { state.drag = false; }
  function onWheel(e) { e.preventDefault(); time.zoom = Math.max(0.55, Math.min(1.8, time.zoom * (e.deltaY > 0 ? 1.07 : 0.93))); applyCamera(); }
  const dom = renderer ? renderer.domElement : null;
  if (dom) { dom.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); dom.addEventListener('wheel', onWheel, { passive: false }); }

  setGroup(state.group, { yaw: state.yaw, cols: params?.get('cols') ? Number(params.get('cols')) : undefined });

  function update(dt) {
    time.t += dt;
    for (const id of state.ids || []) {
      const ent = entries.get(id); if (!ent) continue;
      // 极轻微的待机呼吸（上下 6mm）
      const bob = Math.sin(time.t * 1.6 + (ent.x * 0.7 + ent.z)) * 0.006;
      const yaw = Math.PI + state.yaw * Math.PI / 180 + ent.turn;
      ent.avatar.update(dt, { x: ent.x, y: bob, z: ent.z, yaw, alive: true, speed: 0, aiming: false, gunVisible: false, ringOpacity: (state.ids || []).length <= 5 ? 0.65 : 0.34, weaponId: ent.weapon });
    }
  }
  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    setGroup(state.group, { cols: time.cols });
  }

  const api = {
    scene, camera,
    get count() { return entries.size; },
    get visibleIds() { return (state.ids || []).slice(); },
    get group() { return state.group; },
    get cols() { return time.cols; }, get rows() { return time.rows; },
    setGroup, show(ids, cols) { state.group = 'custom'; layout(ids.filter(id => entries.has(id)), cols); return state.ids.length; }, setYaw(v) { state.yaw = v % 360; for (const id of state.ids || []) { const ent = entries.get(id); if (!ent) continue; ent.avatar.root.rotation.y = Math.PI + state.yaw * Math.PI / 180; } },
    resetCamera() { time.zoom = 1; applyCamera(); },
    meta() {
      return [...entries.values()].map(e => ({
        id: e.ag.id, name: e.ag.name, role: e.ag.role, build: e.avatar.profile?.build || 'med',
        hair: e.avatar.profile?.hair || 'short', top: e.avatar.profile?.top || 'jacket', prop: e.avatar.profile?.prop || 'none',
        triangles: (() => { let n = 0; e.avatar.root.traverse(o => { if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); })(),
      }));
    },
    dispose() {
      if (dom) dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
      if (dom) dom.removeEventListener('wheel', onWheel);
      for (const e of entries.values()) { e.avatar.dispose(); e.label.material.map.dispose(); e.label.material.dispose(); }
    },
  };

  return { scene, camera, update, resize, api };
}
