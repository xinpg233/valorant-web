// 入口：渲染管线（三渲二 + 描边 + 阴影 + Bloom）+ 固定步长循环 + 客户端外壳 / 靶场 / 对局场景
// S16.7：单页应用内切换 —— 大厅主页 ↔ 训练靶场 ↔ 对局 共用同一个渲染器与后处理管线，
//        切场景只换 scene / camera 并用 history.pushState 同步地址栏，不再整页刷新；
//        直接打开 ?dev=range / ?dev=botmatch / ?resume=lobby 等带参地址仍然可用（刷新 / 分享直达）。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createLoop } from './core/loop.js?v=90870a02';
import { loadSave } from './core/save.js?v=49087fc8';
import { registerAppNav } from './core/app-nav.js?v=5e27eeee';
import { createShell } from './ui/shell.js?v=61b9bb37';
import { buildDemoScene } from './render/demo-scene.js?v=f80b51b5';

const rawParams = new URLSearchParams(location.search);
let params = rawParams;
let dev = params.get('dev');
// S16.14 / S16.42 / S16.46：线上入口（doubao/feishu 托管、GitHub Pages 或 /app/ 路径）**任何冷启动都先退出残留对局并落回主页大厅**。
// 之前只清 range/botmatch/resume，遇到 ?dev=map / ?dev=agents、浏览器标签页会话恢复、bfcache 返回、旧 JS 缓存时仍会直接停在上一屏；
// 这里改为：线上入口一律忽略并清空全部查询参数（包含 dev=map/agents），本地开发与自动化测试（localhost/127.0.0.1/file）仍保留 ?dev= 直达。
const LOCAL_ENTRY = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(location.hostname) || location.protocol === 'file:';
const PUBLISHED_ENTRY = !LOCAL_ENTRY || location.pathname.startsWith('/app/');
if (PUBLISHED_ENTRY) {
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  params = new URLSearchParams();
  dev = null;
}
const save = loadSave();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const dom = renderer.domElement;

let scene = null, camera = null, controls = null, agent = null, mapTest = null, rangeTest = null, shell = null, buyDemo = null, botmatch = null, gallery = null, officialMap = null;
let demo = null;           // 外壳背后的大厅演示场景（含 OrbitControls；首次需要外壳时创建并常驻）
let activeKind = 'boot';   // 'shell' | 'range' | 'botmatch' | 'map' | 'agents'
let renderPass = null, gtao = null;

// ─────────── 视图构建 / 切换 / 卸载 ───────────
function ensureDemo() {
  if (demo) return demo;
  const d = buildDemoScene();
  const cam = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 300);
  cam.position.set(4.6, 3.1, 6.4);
  const ctl = new OrbitControls(cam, dom);
  ctl.target.set(0, 1.1, 0.4);
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.08;
  ctl.minDistance = 2;
  ctl.maxDistance = 30;
  ctl.maxPolarAngle = Math.PI * 0.495;
  ctl.update();
  demo = { scene: d.scene, camera: cam, controls: ctl, agent: d.agent };
  return demo;
}

// 场景卸载：释放各网格 geometry 的显存缓冲（材质 / 贴图多为模块级缓存、跨场景复用，不动）
function disposeSceneGeometries(root) {
  if (!root) return;
  try { root.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); }); } catch (_) { /* ignore */ }
}

function activateView(kind, sc, cam) {
  activeKind = kind;
  scene = sc; camera = cam;
  if (renderPass) { renderPass.scene = sc; renderPass.camera = cam; }
  if (gtao) { gtao.scene = sc; gtao.camera = cam; }
  if (demo) demo.controls.enabled = (kind === 'shell');
  if (kind !== 'shell') { controls = null; agent = null; }
  if (window.__game) { window.__game.scene = sc; window.__game.camera = cam; }
}

function hideUi() { const ui = document.getElementById('ui-root'); if (ui) ui.style.display = 'none'; }

function ensureShell() {
  if (shell) return shell;
  shell = createShell(save);
  shell.onEnter = (name) => {
    // 回到主菜单时把地址栏恢复成干净地址（刷新后不再停在 ?resume=lobby / ?dev=…）
    if (name === 'menu' && location.search) history.replaceState(null, '', location.pathname + location.hash);
  };
  if (window.__game) window.__game.shell = shell;
  return shell;
}

let __entryWarmed = false;
// S16.89 进场提速：玩家还在大厅/匹配/选人时后台把对局模块与 28MB 官方亚海悬城 GLB 预热进浏览器缓存，
// 点击进入时不再等待动态 import 瀑布与地图下载（地图解析仍需数秒，但不会几十秒卡在 100%）。
function warmMatchEntry() {
  if (__entryWarmed) return;
  __entryWarmed = true;
  setTimeout(() => {
    try {
      import('./scenes/botmatch.js?v=e5c9d253').catch(() => {});
      import('./maps/official-ascent.js?v=92501b12').catch(() => {});
      import('./weapons/official-fp.js?v=43590a53').catch(() => {});
      import('./agents/official-models.js?v=f1c5b707').catch(() => {});
      const cache = 'force-cache';
      fetch('assets/maps-official/ascent/ascent.glb', { cache }).then(r => { if (r.ok) return r.arrayBuffer(); }).catch(() => {});
      fetch('assets/maps-official/ascent/collision-voxels.bin.gz', { cache }).catch(() => {});
      fetch('assets/maps-official/ascent/navigation.json', { cache }).catch(() => {});
    } catch (_) {}
  }, 350);
}

function showShellView() {
  const d = ensureDemo();
  ensureShell();
  const ui = document.getElementById('ui-root');
  if (ui) ui.style.display = '';
  controls = d.controls; agent = d.agent;
  activateView('shell', d.scene, d.camera);
  warmMatchEntry();
}

async function mountRange(q) {
  try {
    const { preloadOfficialFP } = await import('./weapons/official-fp.js?v=43590a53');
    const pw = (q.get('weapon') || 'vandal').trim() || 'vandal';
    await Promise.race([preloadOfficialFP('jett', pw), new Promise(r => setTimeout(r, 6000))]);
  } catch (e) { console.warn('[preload fp range]', e); }
  const { buildRange } = await import('./scenes/range.js?v=6eb5990c');
  rangeTest = buildRange({ dom, save, params: q, renderer });
  if (q.get('buy') === '1') {
    // S8 购买阶段演示（经济 / 购买菜单 / 护甲 / 掉落拾取）
    const { setupBuyDemo } = await import('./ui/buy-demo.js?v=83fa2df8');
    buyDemo = setupBuyDemo({ range: rangeTest, params: q });
  }
  activateView('range', rangeTest.scene, rangeTest.camera);
  if (window.__game) { window.__game.range = rangeTest.api; window.__game.buyDemo = buyDemo || null; }
}

function timedImport(spec, ms, label) {
  return Promise.race([
    import(spec),
    new Promise((_, rej) => setTimeout(() => rej(new Error((label || spec) + ' 加载超时')), ms)),
  ]);
}
async function mountBotmatch(q) {
  // S16.69 卡死修复：加载画面期间先把官方特工 GLB 与着色器全部预热好，避免对局中途异步换模型/首次编译触发整屏停顿
  const roster = ['jett', 'sage', 'sova', 'phoenix'];
  const reqA = (q.get('agent') || '').trim();
  if (reqA && !roster.includes(reqA)) roster.push(reqA);
  const fpAgent = reqA || 'sage';
  // S16.90 进场硬超时：预载（含动态 import）最多占 1.6s，网络卡住也不会永远停在加载页
  try {
    await Promise.race([
      (async () => {
        const { preloadOfficialModels } = await import('./agents/official-models.js?v=f1c5b707');
        const { preloadOfficialFP } = await import('./weapons/official-fp.js?v=43590a53');
        await preloadOfficialFP(fpAgent, 'classic').catch(() => {});
      })(),
      new Promise(r => setTimeout(r, 1600)),
    ]);
  } catch (e) { console.warn('[preload official]', e); }
  const mod = await timedImport('./scenes/botmatch.js', 25000, '对局模块');
  const { buildBotmatch } = mod;
  botmatch = await Promise.race([
    buildBotmatch({ dom, save, params: q, renderer }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('对局场景构建超时，请重试')), 50000)),
  ]);
  activateView('botmatch', botmatch.scene, botmatch.camera);
  if (window.__game) window.__game.botmatch = botmatch.api;
  // 进场后再空闲预热其余官方特工 / 近战，不与首次地图加载抢带宽
  setTimeout(() => {
    try {
      if (!botmatch) return;
      preloadOfficialModels(roster).catch(() => {});
      preloadOfficialFP((q.get('agent') || 'sage'), 'knife').catch(() => {});
    } catch (_) {}
  }, 4500);
  // S16.89 卡死修复：绝不在加载页同步编译 220 万面场景；先进入对局，再异步并行编译着色器（compileAsync 不阻塞主线程）
  if (q.get('norender') !== '1' && botmatch) {
    setTimeout(() => {
      if (!botmatch) return;
      try {
        if (typeof renderer.compileAsync === 'function') {
          renderer.compileAsync(botmatch.scene, botmatch.camera).catch(() => {});
        }
      } catch (_) {}
    }, 60);
  }
}
function camera_or_botmatch_compile(b) { renderer.compile(b.scene, b.camera); }

function unmountRange() {
  if (!rangeTest) return;
  try { if (rangeTest.api && rangeTest.api.dispose) rangeTest.api.dispose(); } catch (e) { console.warn('[range] dispose', e); }
  disposeSceneGeometries(rangeTest.scene);
  rangeTest = null; buyDemo = null;
  if (window.__game) { window.__game.range = null; window.__game.buyDemo = null; }
}

function unmountBotmatch() {
  if (!botmatch) return;
  try { if (botmatch.api && botmatch.api.dispose) botmatch.api.dispose(); } catch (e) { console.warn('[botmatch] dispose', e); }
  disposeSceneGeometries(botmatch.scene);
  botmatch = null;
  if (window.__game) window.__game.botmatch = null;
}

// ─────────── 应用内导航（S16.7）───────────
function pushQuery(q) {
  const qs = typeof q === 'string' ? q : (q ? q.toString() : '');
  history.pushState(null, '', location.pathname + (qs ? '?' + qs : ''));
}

async function navEnterRange(q, opts = {}) {
  if (opts.push !== false) pushQuery(q);
  unmountBotmatch();
  await mountRange(q);      // 首次进入需拉取场景模块；构建完成后再隐藏外壳界面
  hideUi();
}

async function navEnterBotmatch(q, opts = {}) {
  if (opts.push !== false) pushQuery(q);
  unmountRange();
  await mountBotmatch(q);
  hideUi();
}

async function navResumeLobby(p = {}, opts = {}) {
  const q = new URLSearchParams({
    resume: 'lobby',
    modeKey: p.modeKey || 'unrated',
    map: p.map || 'ascent',
    agent: p.agent || 'jett',
    difficulty: p.difficulty || 'normal',
  });
  if (opts.push !== false) pushQuery(q);
  unmountRange();
  unmountBotmatch();
  if (!shell) {
    // 直接以 ?dev=botmatch 直达的对局：创建外壳，createShell 读取地址栏里的 ?resume=lobby，启动页后进入大厅
    showShellView();
    return;
  }
  showShellView();
  shell.resumeFromMatch({ modeKey: q.get('modeKey'), map: q.get('map'), agent: q.get('agent'), difficulty: q.get('difficulty') });
}

// 浏览器前进 / 后退：按地址栏重新选择要显示的视图
async function applyLocation() {
  const p = new URLSearchParams(location.search);
  const d = p.get('dev');
  if (d === 'map' || d === 'agents') { location.reload(); return; }
  if (d === 'range') { await navEnterRange(p, { push: false }); return; }
  if (d === 'botmatch') { await navEnterBotmatch(p, { push: false }); return; }
  unmountRange();
  unmountBotmatch();
  if (!shell) { showShellView(); return; }
  if (p.get('resume') === 'lobby') shell.resumeFromMatch({ modeKey: p.get('modeKey'), map: p.get('map'), agent: p.get('agent'), difficulty: p.get('difficulty') });
  showShellView();
}

// ─────────── 首屏视图 ───────────
if (dev === 'agents') {
  // S10 30 名特工模型展示（独立调试页，不参与应用内切换）
  const { buildAgentGallery } = await import('./scenes/agent-gallery.js?v=1141cc46');
  gallery = buildAgentGallery({ renderer, params });
  scene = gallery.scene; camera = gallery.camera; activeKind = 'agents';
} else if (dev === 'map') {
  // S4 地图调试场景（独立调试页）
  const { buildMapTest } = await import('./maps/map-test.js?v=1f40907a');
  mapTest = buildMapTest({ mapId: params.get('map') || 'ascent', dom, save, renderer });
  scene = mapTest.scene; camera = mapTest.camera; activeKind = 'map';
} else if (dev === 'range') {
  await mountRange(params);
} else if (dev === 'botmatch') {
  await mountBotmatch(params);
} else if (dev === 'officialmap') {
  // S16.72 官方原图场景查看器（独立调试页，本地开发/自动化测试直达）
  const { buildOfficialMap } = await import('./scenes/official-map.js?v=61753692');
  officialMap = await buildOfficialMap({ renderer, dom, params });
  officialMap.api.onExit = () => { location.href = location.pathname; };
  scene = officialMap.scene; camera = officialMap.camera; activeKind = 'officialmap';
} else {
  showShellView();
}

// 电影感调色：S 曲线对比 + 暗部偏冷 / 亮部偏暖 + 轻微去饱和 + 暗角 + 极细颗粒
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uStrength: { value: 1.0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uStrength;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 lin = max(c.rgb, vec3(0.0));
      vec3 col = pow(lin, vec3(1.0 / 2.2));            // 转到近似感知空间做分级
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // S 曲线：压暗部、提亮部，中间调保持
      vec3 s = clamp((col - 0.5) * 1.18 + 0.5, 0.0, 1.0);
      col = mix(col, s, 0.9);
      // 分离色调：阴影偏青蓝，高光偏暖
      vec3 cool = vec3(0.972, 0.996, 1.026);
      vec3 warm = vec3(1.048, 1.014, 0.962);
      col *= mix(cool, warm, smoothstep(0.12, 0.82, lum));
      // 轻微去饱和 + 提亮高光
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.87);
      col = pow(col, vec3(0.985));
      // 暗角
      float d = length((vUv - 0.5) * vec2(1.02, 1.0));
      float vig = smoothstep(0.86, 0.22, d);
      col *= mix(0.82, 1.0, vig);
      // 极细颗粒（静态，避免截图噪点）
      float g = fract(sin(dot(vUv * 1024.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * 0.012;
      vec3 outc = pow(max(col, vec3(0.0)), vec3(2.2));
      gl_FragColor = vec4(mix(lin, outc, uStrength), c.a);
    }`,
};

// 后处理：RenderPass -> GTAO -> Bloom -> 电影感调色 -> OutputPass（切换场景时只换 scene / camera）
const composer = new EffectComposer(renderer);
renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
// 环境光遮蔽：给转角、缝隙、道具底部压出接触阴影，去掉“平涂感”
gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 0.92;
gtao.updateGtaoMaterial({ radius: 1.15, distanceExponent: 1.4, thickness: 1.6, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
gtao.updatePdMaterial({ lumaPhi: 10.0, depthPhi: 2.0, normalPhi: 3.0, radius: 6.0, radiusExponent: 1.0, rings: 2, samples: 16 });
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.18, 0.42, 0.9);
composer.addPass(bloom);
const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);
composer.addPass(new OutputPass());

const loop = createLoop(
  (dt) => {
    if (botmatch) botmatch.update(dt);
    if (officialMap) officialMap.update(dt);
    if (gallery) gallery.update(dt);
    if (rangeTest) rangeTest.update(dt);
    if (buyDemo) buyDemo.update(dt);
    if (!rangeTest && mapTest) mapTest.update(dt);
    else if (agent) agent.rotation.y += dt * 0.25;
  },
  () => {
    if (controls && controls.enabled) controls.update();
    // S16.6 / S16.22：大厅、生涯、收藏、商店等所有壳页面都是不透明全屏 UI，跳过背后 3D 场景渲染，界面更跟手也更省电
    // norender=1 仅供自动化测试跳过软件渲染，不改变正常游玩画面
    if (activeKind === 'shell' || params.get('norender') === '1') return;
    // S16.72 官方原图场景：贴图本身是官方烘焙成品颜色，直接渲染（不走 GTAO/Bloom/调色，观感原汁原味且省性能）
    if (activeKind === 'officialmap' && officialMap) { renderer.render(officialMap.scene, officialMap.camera); return; }
    // S16.76 官方蓝本亚海悬城对局：官方 GLB 已烘焙配色 + 官方重打光，直出绕过 GTAO/Bloom/调色（保真且省性能）
    if (activeKind === 'botmatch' && botmatch && botmatch.directRender) { renderer.render(botmatch.scene, botmatch.camera); return; }
    gradePass.uniforms.uTime.value = performance.now() * 0.001;
    composer.render();
  }
);
loop.start();

// ───── S16.13 设置即时生效（画质 / 帧率上限 / 胶片颗粒 / 音量等统一由 vw-settings 事件驱动） ─────
function applyRuntimeSettings() {
  const st = save.settings || {};
  try {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pr = st.quality === '低' ? 1 : st.quality === '高' ? dpr : Math.min(dpr, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  } catch (_) {}
  try { loop.setFpsLimit(st.fpsLimit || 0); } catch (_) {}
  try { document.body.classList.toggle('vw-grain', !!st.grain); } catch (_) {}
  try { document.body.classList.toggle('vw-lowq', st.quality === '低'); } catch (_) {}
}
applyRuntimeSettings();
window.addEventListener('vw-settings', applyRuntimeSettings);
// 供设置界面/测试直接调用
window.__applyRuntimeSettings = applyRuntimeSettings;

window.addEventListener('resize', () => {
  if (camera) {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  if (botmatch) botmatch.resize();
  if (gallery) gallery.resize();
  if (rangeTest && rangeTest.resize) rangeTest.resize();
  if (officialMap && officialMap.resize) officialMap.resize();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// 测试与调试句柄
window.__game = {
  composer,
  gradePass,
  ready: false,
  fps: 0,
  drawCalls: 0,
  THREE,
  scene,
  camera,
  renderer,
  loop,
  shell,
  save,
  mapTest: mapTest ? mapTest.api : null,
  range: rangeTest ? rangeTest.api : null,
  buyDemo: buyDemo || null,
  botmatch: botmatch ? botmatch.api : null,
  gallery: gallery ? gallery.api : null,
  officialMap: officialMap ? officialMap.api : null,
};

// S16.72 官方原图场景：大厅 → 原图场景（应用内切换）、退出回大厅
async function enterOfficialMap() {
  if (officialMap) return;
  unmountRange(); unmountBotmatch();
  hideUi();
  try {
    const { buildOfficialMap } = await import('./scenes/official-map.js?v=61753692');
    const om = await buildOfficialMap({ renderer, dom, params: new URLSearchParams() });
    officialMap = om;
    om.api.onExit = () => exitOfficialMap();
    window.__game.officialMap = om.api;
    scene = om.scene; camera = om.camera; activeKind = 'officialmap';
    if (renderPass) { renderPass.scene = om.scene; renderPass.camera = om.camera; }
  } catch (e) {
    console.error('[officialmap] 加载失败', e);
    officialMap = null;
    showShellView();
  }
}
function exitOfficialMap() {
  const om = officialMap;
  if (!om) return;
  officialMap = null;
  if (window.__game) window.__game.officialMap = null;
  try { om.dispose(); } catch (_) {}
  disposeSceneGeometries(om.scene);
  showShellView();
}
window.__game.openOfficialMap = enterOfficialMap;
window.__game.exitOfficialMap = exitOfficialMap;

// S16.7：注册应用内导航实现（shell / botmatch 通过 appNav 切场景，不再整页刷新）
registerAppNav({
  enterRange: (q) => navEnterRange(q),
  enterBotmatch: (q) => navEnterBotmatch(q),
  resumeLobby: (p) => navResumeLobby(p),
  enterOfficialMap: () => enterOfficialMap(),
});
window.addEventListener('popstate', () => { applyLocation(); });
// S16.46：浏览器/手机从后台恢复标签页时若命中 bfcache（pageshow.persisted），脚本不会重新执行，
// 画面会原样停在上一局对局里。线上入口一旦命中 bfcache 恢复，清掉残留参数并强制重载回主页大厅。
window.addEventListener('pageshow', (e) => {
  if (!PUBLISHED_ENTRY || !e.persisted) return;
  try { if (location.search) history.replaceState(null, '', location.pathname + location.hash); } catch (_) { /* ignore */ }
  location.reload();
});

// 第一帧渲染完成后置 ready
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    window.__game.ready = true;
    window.__game.drawCalls = renderer.info.render.calls;
  });
});
setInterval(() => { window.__game.fps = loop.stats.fps; window.__game.drawCalls = renderer.info.render.calls; }, 500);