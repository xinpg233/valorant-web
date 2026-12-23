// S16.72 官方原图场景查看器（亚海悬城 / Ascent）
// 数据来自 valorstrike 官方地图资源包：scene.gltf + textures-m → Draco + WebP 压缩成单文件 GLB（28MB，220 万三角面）
// 官方 GLB 几何本身已在游戏世界坐标中（与 map.json 的 attacker/defender/sites 对齐），直接 root.position=0 使用，不做任何自绘/程序化替代；
// map.json.transform 仅用于官方 minimap 的 2D 投影换算。
// 本阶段功能：官方完整 3D 场景自由飞行 / 官方导航图地面行走 + 官方小地图 + 10 个官方机位 + 官方 Jett 第一人称手臂与狂徒/标配/近战（开火/换弹/切枪）；5v5 对局接入在后续阶段完成。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WeaponViewModel, applyWeaponEnvironment } from '../weapons/weapon-model.js?v=049f9e06';
import { preloadOfficialFP } from '../weapons/official-fp.js?v=43590a53';
import { createAudio } from '../audio/audio.js?v=aa8b6662';
import { createBallistics } from './official-ballistics.js?v=9916171f';
import { createSkillSandbox, getAgentDef, getSkillsFor, SKILL_SLOTS } from './official-skills.js?v=718110d2';
import { AGENTS } from '../data/agents.js?v=8873bf1a';
import { aoToColorAttribute, makeSkyTexture, setupOfficialLighting } from './official-relight.js?v=bd0bf77e';
import { applyAscentFog, applyAscentMaterialHaze } from '../maps/official-atmosphere.js?v=3e22f8a7';

const BASE = './assets/maps-official/ascent/';
const EYE = 1.62;

// 机位：pos 用官方 map.json 报点坐标（地面高度），target 为视线目标（官方报点坐标）
const SPOTS = [
  { id: 'atk', key: '1', name: '攻方重生点', en: 'ATTACKER SPAWN', pos: [0.0, 6.95, 49.92], target: [2.42, 7.05, 2.18] },
  { id: 'a_lobby', key: '2', name: 'A 大厅', en: 'A LOBBY', pos: [37.51, 9.05, 11.28], target: [46.0, 9.6, -8.0] },
  { id: 'a_main', key: '3', name: 'A 大道', en: 'A MAIN', pos: [47.5, 9.05, -12.0], target: [47.5, 10.0, -27.0] },
  { id: 'a_site', key: '4', name: 'A 部署区', en: 'A SITE', pos: [54.5, 9.6, -22.5], target: [46.84, 10.4, -27.39] },
  { id: 'a_rafters', key: '5', name: 'A 高台', en: 'A RAFTERS', pos: [47.0, 13.11, -38.0], target: [46.84, 10.4, -27.39] },
  { id: 'mid', key: '6', name: '中区庭院', en: 'MID COURTYARD', pos: [2.42, 7.05, 2.18], target: [10.0, 8.0, -12.0] },
  { id: 'b_lobby', key: '7', name: 'B 大厅', en: 'B LOBBY', pos: [-18.0, 7.05, 38.8], target: [-31.47, 6.05, -3.91] },
  { id: 'b_site', key: '8', name: 'B 部署区', en: 'B SITE', pos: [-52.0, 4.5, -12.0], target: [-38.31, 6.0, -19.96] },
  { id: 'b_boat', key: '9', name: 'B 船屋', en: 'B BOAT HOUSE', pos: [-59.73, 4.0, -17.92], target: [-50.0, 4.4, -8.0] },
  { id: 'def', key: '0', name: '守方重生点', en: 'DEFENDER SPAWN', pos: [0.0, 8.05, -49.92], target: [2.42, 7.05, 2.18] },
];

const STYLE = `
#om-hud, #om-load { position: fixed; inset: 0; z-index: 40; pointer-events: none; font-family: "HarmonyOS Sans SC","Microsoft YaHei",system-ui,sans-serif; color: #ece8e1; }
#om-hud * { box-sizing: border-box; }
#om-top { position: absolute; left: 22px; top: 18px; display: flex; align-items: stretch; gap: 10px; text-shadow: 0 2px 8px rgba(0,0,0,.75); }
#om-top .bar { width: 4px; background: #ff4655; box-shadow: 0 0 12px rgba(255,70,85,.55); }
#om-top .tag { font-size: 10.5px; letter-spacing: 3px; font-weight: 800; color: #ff4655; text-transform: uppercase; margin-bottom: 3px; }
#om-top h1 { margin: 0; font-size: 22px; letter-spacing: 3px; font-weight: 900; line-height: 1.1; }
#om-top h1 small { font-size: 10px; letter-spacing: 2.5px; color: #a9b8c4; font-weight: 700; margin-left: 8px; }
#om-spot { margin-top: 12px; display: flex; align-items: baseline; gap: 9px; }
#om-mode { display: inline-block; margin-top: 9px; padding: 3px 9px; font-size: 10px; letter-spacing: 2px; font-weight: 800; background: rgba(8,14,21,.66); border: 1px solid rgba(236,232,225,.25); color: #a9b8c4; }
#om-mode.walk { color: #0b1520; background: #ffd166; border-color: #ffd166; }
#om-spot b { font-size: 34px; font-weight: 900; letter-spacing: 4px; line-height: 1; }
#om-spot span { font-size: 11px; letter-spacing: 3px; color: #ffd166; font-weight: 800; }
#om-exit { pointer-events: auto; position: absolute; right: 22px; top: 18px; padding: 7px 14px; background: rgba(10,18,26,.78); border: 1px solid rgba(236,232,225,.28); color: #ece8e1; font-size: 12px; letter-spacing: 2px; font-weight: 700; cursor: pointer; }
#om-exit:hover { border-color: #ff4655; color: #fff; background: rgba(30,18,20,.85); }
#om-map { position: absolute; right: 22px; top: 58px; width: 196px; height: 196px; background: rgba(8,14,21,.72); border: 1px solid rgba(236,232,225,.18); box-shadow: 0 10px 30px rgba(0,0,0,.45); overflow: hidden; }
#om-map canvas { width: 100%; height: 100%; display: block; }
#om-map .cap { position: absolute; left: 8px; bottom: 6px; font-size: 9.5px; letter-spacing: 2px; color: rgba(236,232,225,.72); font-weight: 700; }
#om-cross { position: absolute; left: 50%; top: 50%; width: 16px; height: 16px; margin: -8px 0 0 -8px; opacity: .8; }
#om-cross:before, #om-cross:after { content: ''; position: absolute; background: rgba(236,232,225,.9); box-shadow: 0 0 2px rgba(0,0,0,.8); }
#om-cross:before { left: 7px; top: 0; width: 2px; height: 16px; }
#om-cross:after { top: 7px; left: 0; height: 2px; width: 16px; }
#om-spots { pointer-events: auto; position: absolute; left: 50%; bottom: 54px; transform: translateX(-50%); display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; max-width: 92vw; }
#om-spots button { padding: 7px 12px; background: rgba(8,14,21,.74); border: 1px solid rgba(236,232,225,.18); color: #cfd8de; font-size: 12px; letter-spacing: 1.5px; font-weight: 700; cursor: pointer; white-space: nowrap; font-family: inherit; }
#om-spots button b { color: #ffd166; margin-right: 5px; font-size: 10px; }
#om-spots button:hover { border-color: rgba(236,232,225,.5); color: #fff; }
#om-spots button.on { background: #ff4655; border-color: #ff8b95; color: #fff; }
#om-spots button.on b { color: #fff; }
#om-hint { position: absolute; left: 22px; right: 310px; bottom: 16px; font-size: 10.5px; letter-spacing: .5px; color: rgba(236,232,225,.78); text-shadow: 0 1px 4px rgba(0,0,0,.9); line-height: 1.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#om-hint kbd { display: inline-block; min-width: 18px; padding: 1px 5px; margin: 0 2px; text-align: center; background: rgba(236,232,225,.14); border: 1px solid rgba(236,232,225,.3); border-radius: 2px; font-family: inherit; font-size: 10px; color: #fff; }
#om-stat { position: absolute; right: 24px; bottom: 14px; font-size: 10.5px; letter-spacing: 1px; color: rgba(236,232,225,.6); text-align: right; line-height: 1.6; text-shadow: 0 1px 4px rgba(0,0,0,.85); }
#om-weapon { position: absolute; right: 24px; bottom: 52px; text-align: right; text-shadow: 0 2px 8px rgba(0,0,0,.8); }
#om-weapon .wn { font-size: 13px; font-weight: 900; letter-spacing: 2px; color: #ece8e1; }
#om-weapon .wn i { font-style: normal; font-size: 9px; letter-spacing: 2px; color: #ffd166; margin-left: 5px; }
#om-weapon .wa { line-height: 1; margin-top: 2px; }
#om-weapon .wa b { font-size: 34px; font-weight: 900; letter-spacing: 1px; color: #fff; }
#om-weapon .wa span { font-size: 13px; color: rgba(236,232,225,.65); margin-left: 5px; font-weight: 700; }
#om-weapon.reloading .wa b { color: #ff4655; }
#om-load { pointer-events: auto; background: radial-gradient(ellipse at 50% 42%, #16293a 0%, #0a1118 62%, #070b10 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; z-index: 50; }
#om-agent { pointer-events: auto; margin-top: 9px; display: inline-flex; align-items: center; gap: 7px; padding: 3px 10px 3px 4px; background: rgba(8,14,21,.72); border: 1px solid rgba(236,232,225,.25); color: #ece8e1; font-family: inherit; cursor: pointer; }
#om-agent:hover { border-color: #ffd166; }
#om-agent img { width: 28px; height: 28px; object-fit: cover; display: block; }
#om-agent b { font-size: 12.5px; letter-spacing: 1.5px; }
#om-agent span { font-size: 9px; color: #ffd166; letter-spacing: 1.5px; font-weight: 800; margin-left: 3px; }
#om-agent em { font-style: normal; font-size: 9px; color: #8fa0ae; margin-left: 4px; letter-spacing: 1px; }
#om-skills { pointer-events: auto; position: absolute; left: 22px; bottom: 76px; display: flex; gap: 6px; }
#om-skills button { position: relative; width: 66px; padding: 5px 3px 4px; background: rgba(8,14,21,.74); border: 1px solid rgba(236,232,225,.2); color: #ece8e1; font-family: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 1px; }
#om-skills button:hover { border-color: #ffd166; }
#om-skills button.use { border-color: #ff4655; box-shadow: 0 0 14px rgba(255,70,85,.55); transform: translateY(1px); }
#om-skills button.x { border-color: rgba(255,209,102,.45); }
#om-skills img { width: 30px; height: 30px; object-fit: contain; filter: brightness(1.18) drop-shadow(0 1px 3px rgba(0,0,0,.7)); pointer-events: none; }
#om-skills .k { position: absolute; left: 3px; top: 2px; font-size: 9px; font-weight: 900; color: #ffd166; text-shadow: 0 1px 3px #000; }
#om-skills .n { font-size: 10px; letter-spacing: .5px; color: #d7dee4; white-space: nowrap; max-width: 62px; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
#om-agents { position: fixed; inset: 0; z-index: 55; background: rgba(4,8,13,.8); display: none; align-items: center; justify-content: center; pointer-events: auto; }
#om-agents.on { display: flex; }
#om-agents .panel { width: min(840px, 94vw); max-height: 84vh; overflow: auto; background: #0d1822; border: 1px solid rgba(236,232,225,.25); box-shadow: 0 20px 60px rgba(0,0,0,.6); padding: 15px 18px 18px; }
#om-agents .hd { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
#om-agents h3 { margin: 0; font-size: 15px; letter-spacing: 3px; font-weight: 900; }
#om-agents h3 small { font-size: 10px; letter-spacing: 2px; color: #ffd166; margin-left: 8px; }
#om-agents .hd button { background: transparent; border: 1px solid rgba(236,232,225,.3); color: #ece8e1; font: inherit; font-size: 11px; padding: 4px 10px; cursor: pointer; }
#om-agents .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
#om-agents .ag { display: flex; align-items: center; gap: 6px; padding: 5px 6px; background: rgba(236,232,225,.05); border: 1px solid rgba(236,232,225,.12); color: #ece8e1; font: inherit; cursor: pointer; text-align: left; }
#om-agents .ag img { width: 30px; height: 30px; object-fit: cover; display: block; }
#om-agents .ag b { display: block; font-size: 12px; letter-spacing: 1px; }
#om-agents .ag i { font-style: normal; font-size: 8.5px; letter-spacing: 1px; color: #8fa0ae; }
#om-agents .ag:hover { border-color: #ffd166; }
#om-agents .ag.on { border-color: #ff4655; background: rgba(255,70,85,.2); }
#om-toast { position: absolute; left: 50%; top: 58%; transform: translateX(-50%); padding: 5px 14px; background: rgba(8,14,21,.8); border-left: 3px solid #ffd166; font-size: 13px; letter-spacing: 2px; font-weight: 800; opacity: 0; transition: opacity .15s; text-shadow: 0 1px 4px #000; white-space: nowrap; }
#om-toast.on { opacity: 1; }
#om-hit { position: absolute; left: 50%; top: 50%; width: 24px; height: 24px; margin: -12px 0 0 -12px; opacity: 0; pointer-events: none; }
#om-hit:before, #om-hit:after { content: ''; position: absolute; left: 11px; top: 1px; width: 2px; height: 22px; background: rgba(255,255,255,.95); box-shadow: 0 0 3px rgba(0,0,0,.9); transform: rotate(45deg); }
#om-hit:after { transform: rotate(-45deg); }
#om-hit.on { opacity: .95; }
#om-load .k { font-size: 11px; letter-spacing: 4px; color: #ff4655; font-weight: 800; }
#om-load h2 { margin: 0; font-size: 34px; letter-spacing: 8px; font-weight: 900; }
#om-load .bar { width: min(360px, 72vw); height: 3px; background: rgba(236,232,225,.14); overflow: hidden; }
#om-load .bar i { display: block; width: 0%; height: 100%; background: #ff4655; transition: width .25s; }
#om-load p { margin: 0; font-size: 12px; letter-spacing: 2px; color: #8fa0ae; }
@media (max-width: 760px) {
  #om-map { width: 128px; height: 128px; top: 50px; right: 10px; }
  #om-top { left: 12px; top: 12px; } #om-top h1 { font-size: 16px; } #om-spot b { font-size: 22px; }
  #om-exit { right: 10px; top: 12px; padding: 5px 9px; font-size: 10px; }
  #om-spots { bottom: 40px; gap: 4px; } #om-spots button { padding: 5px 8px; font-size: 10px; letter-spacing: .5px; }
  #om-hint { display: none; } #om-stat { display: none; }
  #om-skills { left: 8px; bottom: 66px; gap: 3px; } #om-skills button { width: 48px; padding: 3px 2px; } #om-skills img { width: 22px; height: 22px; } #om-skills .n { font-size: 8px; max-width: 44px; }
  #om-agent { margin-top: 6px; } #om-agent em { display: none; }
  #om-agents .grid { grid-template-columns: repeat(4, 1fr); } #om-agents .panel { padding: 10px; }
  #om-weapon { right: 10px; bottom: 12px; } #om-weapon .wa b { font-size: 24px; } #om-weapon .wn { font-size: 11px; }
}`;

export async function buildOfficialMap({ renderer, dom, params }) {
  if (!document.getElementById('om-style')) {
    const st = document.createElement('style'); st.id = 'om-style'; st.textContent = STYLE; document.head.appendChild(st);
  }
  const loadEl = document.createElement('div'); loadEl.id = 'om-load';
  loadEl.innerHTML = `<div class="k">OFFICIAL MAP · 原图直搬</div><h2>亚海悬城</h2><p id="om-load-txt">正在加载官方 3D 场景（28 MB）…</p><div class="bar"><i id="om-load-bar"></i></div>`;
  document.body.appendChild(loadEl);
  const bar = loadEl.querySelector('#om-load-bar'), txt = loadEl.querySelector('#om-load-txt');

  const scene = new THREE.Scene();
  scene.background = makeSkyTexture();
  const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.08, 3000);
  camera.rotation.order = 'YXZ';

  // ── 加载官方资源：Draco GLB + 官方 map.json + 官方 minimap.png ──
  const draco = new DRACOLoader();
  draco.setDecoderPath('./assets/draco/');
  draco.setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const alphaStatsP = fetch(BASE + 'alpha.json').then(r => r.json()).catch(() => ({}));
  // 官方导航图（11294 个步行节点 / 73513 条边，capsuleRadius 0.455m 碰撞净空校验通过）→ 地面行走模式
  const navP = fetch(BASE + 'navigation.json').then(r => r.json()).catch(() => null);
  // 同时预取官方第一人称手臂 + 狂徒/标配/近战官方模型动作（已有缓存则瞬时完成）
  const fpReady = Promise.all([preloadOfficialFP('jett', 'vandal'), preloadOfficialFP('jett', 'classic'), preloadOfficialFP('jett', 'knife')]).catch(() => {});
  const [gltf, meta, mmImg, alphaStats, , navData] = await Promise.all([
    new Promise((resolve, reject) => {
      loader.load(BASE + 'ascent.glb', (g) => { bar.style.width = '92%'; resolve(g); }, (ev) => {
        if (ev && ev.total) { const p = Math.min(90, Math.round(ev.loaded / ev.total * 90)); bar.style.width = p + '%'; txt.textContent = `正在加载官方 3D 场景… ${Math.round(ev.loaded / 1048576)} / ${Math.round(ev.total / 1048576)} MB`; }
        else if (ev && ev.loaded) { txt.textContent = `正在加载官方 3D 场景… ${Math.round(ev.loaded / 1048576)} MB`; bar.style.width = '45%'; }
      }, reject);
    }),
    fetch(BASE + 'map.json').then(r => r.json()),
    new Promise((resolve) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = BASE + 'minimap.png'; }),
    alphaStatsP,
    fpReady,
    navP,
  ]);

  const root = gltf.scene;
  const T = meta.transform || { cx: 0, cz: 0, angle: 0, yOffset: 0 };
  // 重要：官方 scene.gltf 的核心场景几何已经在「游戏世界坐标」里（与 map.json 的 attacker/defender/sites 完全一致），
  // 直接摆放即可；transform 只用于官方 minimap / 种植区等 API 投影换算（下方 project() 使用）。
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);

  // 官方贴图是烘焙好的成品颜色，直接无光照显示（不受我们场景的 ACES / 调色影响，保持原版观感）
  // 导出时大量材质丢了 alphaMode，这里按官方纹理 alpha 统计 + 官方运行时同款命名规则补回：
  // 植物/树叶/远景卡片/灯罩/招牌 → alpha 镂空；涂鸦/壁画 Decal → 混合叠加；缺贴图的材质直接隐藏。
  const FOLIAGE_RE = /Plant(?!er)|Vines|Foliage|Leaf|Leaves|Fern|Shrub|Creeper|Bush|MossOvergrowth|Flower|Ivy|Canopy|TreeCard|Conifer|Arborvitae|Palm|Bonsai|Bananna|Agave|Cabbage|Jasmine|Philodendron|MorningGlory|Cables/i;
  const FOLIAGE_EX = /Blend|Trunk|Bark|Planter|Wall|Floor|Stone|Rock|Tile|Brick|Plaster|Mural|Decal|Floater|Light|Lamp|Glass|Sack|Graffiti|Vista_2_M1/i;
  const OVERLAY_RE = /Puddle|TireTrack|BloodCard|Wires\w*Mask/i;
  const TERRAIN_RE = /Brick|Stone|Plaster|Stucco|Tile|Mud|Dirt|Asphalt|Gravel|Concrete|Marble|Wood_M|Trim|Roof|Floor|Canal|Wall|Ground|Terrain|Surface/i;
  const LIGHT_RE = /Light|Lamp|Sconce|WindowFrameKit_0_Panes|Wires|Flag_|Banner|Awning|Cloth/i;
  // S16.79 与对局 official-ascent.js 同步：地面 blend 材质（alpha 只是草皮混合权重，RGB 是完整地面）不裁 alphaTest，防止地面镂空
  const CARD_RE = /Foliage|Tree_|Grass_M0_Cards|Grass_M0_A_MI|Ivy|Flowers|Leaves|Vines|Plant(?!er)|Vista|Flag_|Banner|Awning|Cloth/i;
  const GROUND_BLEND_RE = /^(Brick|Tile|Stone|Dirt|Ground|Floor|Concrete|Asphalt|Gravel|Blendable|Grass)_/i;
  const FAR_CAST_EX = /^(Vista|Islands|Sky|Cloud|Backdrop)/i;
  let meshCount = 0, matCount = 0, hiddenNoTex = 0, cutCount = 0, decalCount = 0, groundFix = 0;
  const seenMat = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshCount++;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!src) { o.visible = false; return; }
    const name = src.name || '';
    const key = src.uuid;
    if (!seenMat.has(key)) { seenMat.add(key); matCount++; }
    // 缺贴图的材质（WorldGrid / 未导出的涂鸦 / Brick_M2_White 等）：显示会是纯白/纯黑方块，直接隐藏
    if (!src.map) { o.visible = false; hiddenNoTex++; return; }
    const st = alphaStats[name] || { min: 255, cut: 0, white: 0 };
    let alphaTest = 0, transparent = false, depthWrite = true, poly = false, opacity = 1;
    const color = new THREE.Color(0xffffff);
    const groundBlend = !CARD_RE.test(name) && ((src.alphaTest > 0) || st.min < 250) && GROUND_BLEND_RE.test(name) && /Grass|Blend/i.test(name);
    if (groundBlend) { alphaTest = 0; transparent = false; poly = false; groundFix++; }
    else if (src.alphaTest > 0) {
      alphaTest = 0.45; cutCount++;
    } else if (st.min < 250) {
      if (FOLIAGE_RE.test(name) && !FOLIAGE_EX.test(name) && st.cut >= 0.02) { alphaTest = 0.45; cutCount++; }
      else if ((/Decal|Floater/i.test(name) || OVERLAY_RE.test(name)) && st.min < 250) {
        transparent = true; depthWrite = false; alphaTest = 0.02; poly = true; decalCount++;
        const mask = (/Floater/i.test(name) || OVERLAY_RE.test(name)) && st.white > 0.9;
        if (mask) { color.setHex(0x2e2924); opacity = 0.45; }
        else if (/Puddle/i.test(name)) { color.setHex(0xa8bccc); opacity = 0.5; }
      }
      // S16.80：远景岛屿/云层/天际线 Card（Vista_*/Islands_*）是柔边 alpha 贴图，官方用半透明混合；
      // 之前按 alphaTest=0.35 硬切，把半透明岛体全裁碎成“天上浮空碎块”。改回 alpha blend（不写深度）。
      else if (/^(Vista|Islands)_/i.test(name)) { transparent = true; alphaTest = 0.02; depthWrite = false; cutCount++; }
      else if (LIGHT_RE.test(name)) { alphaTest = 0.3; cutCount++; }
      else if (!TERRAIN_RE.test(name) && !/^Glass/i.test(name) && st.cut >= 0.02) { alphaTest = 0.35; cutCount++; }
    }
    // S16.74 光影：不透明实体表面改用 Lambert 受光材质（太阳 + 天空半球光 + 官方顶点色 _ao 遮蔽）；
    // 植物/贴花/涂鸦/发光体保留无光照 Basic，避免 alpha 边缘和发光被压暗。
    const emissiveName = /Light|Lamp|Sconce|Glass|Vista|Floater|Decal|Puddle|Flag_|Banner|Awning|Cloth|Cables|Wires|Neon|Screen|Sign/i.test(name);
    let useLit = !transparent && alphaTest === 0 && !poly && !emissiveName;
    let aoAttr = null;
    if (useLit) {
      try { aoAttr = aoToColorAttribute(o.geometry, 0.66); } catch (_) { aoAttr = null; }
    } else {
      try { if (o.geometry.attributes._ao) o.geometry.deleteAttribute('_ao'); } catch (_) {}
    }
    const mat = useLit
      ? new THREE.MeshLambertMaterial({
          name, map: src.map, color: color.clone().multiplyScalar(1.06), side: THREE.DoubleSide,
          vertexColors: !!aoAttr, transparent: false, alphaTest: 0, opacity: 1,
          depthWrite: true, toneMapped: true,
        })
      : new THREE.MeshBasicMaterial({
          name, map: src.map, color, side: THREE.DoubleSide, transparent, alphaTest, opacity,
          toneMapped: false, depthWrite,
          polygonOffset: poly, polygonOffsetFactor: poly ? -1 : 0, polygonOffsetUnits: poly ? -4 : 0,
        });
    if (poly) mat.depthTest = true;
    mat.userData.lit = useLit;
    applyAscentMaterialHaze(mat, name);
    src.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    src.map.generateMipmaps = true;
    src.map.minFilter = THREE.LinearMipmapLinearFilter;
    o.material = mat;
    if (transparent) o.renderOrder = 2;
    const cast = useLit && !FAR_CAST_EX.test(name);
    o.castShadow = cast; o.receiveShadow = useLit; o.frustumCulled = true;
    // 官方 _AO 自定义属性无 shader 使用，删掉省显存
  });
  scene.add(root);

  // S16.74：太阳 + 天空半球光 + 反向补光（见 official-relight.js）；S16.79 开启静态太阳阴影（只烘一次）
  const lighting = setupOfficialLighting(scene, {
    shadows: true, shadowMapSize: 2048, shadowExtent: 112, shadowNear: 5, shadowFar: 520,
  });
  const prevShadowAuto = renderer && renderer.shadowMap ? renderer.shadowMap.autoUpdate : null;
  if (renderer && renderer.shadowMap) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; }

  // S16.81：官方同款粉紫大气透视（近景不受影响，远景街区/浮空岛雾化）
  applyAscentFog(scene);

  // ── 官方第一人称手臂 / 枪 / 动作（S16.71 同一套 SkeletonUtils + 官方 FP_/GN_ 动作状态机）──
  scene.add(camera);
  let weaponEnv = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    weaponEnv = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
    applyWeaponEnvironment(weaponEnv, 0.68);
    pmrem.dispose();
  } catch (e) { console.warn('[officialmap] env', e); }
  const FP_WEAPONS = [
    { id: 'vandal', name: '狂徒', en: 'VANDAL', mag: 25, auto: true, rate: 0.1, reload: 2.25 },
    { id: 'classic', name: '标配', en: 'CLASSIC', mag: 12, auto: false, rate: 0.16, reload: 1.75 },
    { id: 'knife', name: '镭切', en: 'EX.O EDGE', mag: 0, auto: false, rate: 0.42, reload: 0 },
  ];
  let fpIdx = 0, fpDef = FP_WEAPONS[0], viewmodel = null, ammo = fpDef.mag, fireCd = 0, reloadLeft = 0, reloading = false, firing = false;
  try {
    viewmodel = new WeaponViewModel(camera, 'vandal', 'jett', weaponEnv);
    viewmodel.equip = 0.55; viewmodel.equipDuration = 0.42;
  } catch (e) { console.warn('[officialmap] viewmodel', e); viewmodel = null; }

  // ── S16.73 音效（官方采样）+ 真实弹道/弹孔/曳光/命中特效 + 全特工技能沙盒 ──
  let audio = null;
  try {
    audio = createAudio({ enabled: true, volume: { master: 0.72, sfx: 0.95, voice: 0.85, music: 0.3 } });
    audio.preloadAgentSamples('jett');
  } catch (e) { console.warn('[officialmap] audio', e); audio = null; }
  const ballistics = createBallistics({ scene, camera, root, viewmodel, audio });
  let agentId = 'jett', agentSwitchSeq = 0;
  const skills = createSkillSandbox({ scene, camera, audio, getAimPoint: (d) => ballistics.getAimPoint(d), getAgentId: () => agentId });
  try { skills.setAgent('jett'); } catch (_) {}

  // ── HUD ──
  const hud = document.createElement('div'); hud.id = 'om-hud';
  hud.innerHTML = `
    <div id="om-top"><div class="bar"></div><div><div class="tag">官方原图 · OFFICIAL MAP</div><h1>亚海悬城<small>ASCENT</small></h1><div id="om-spot"><b>攻方重生点</b><span>ATTACKER SPAWN</span></div><div id="om-mode">自由飞行</div><button id="om-agent"><img id="om-agent-ico" alt=""><b id="om-agent-name">捷风</b><span id="om-agent-en">JETT</span><em>T 切换</em></button></div></div>
    <button id="om-exit">返回主页</button>
    <div id="om-map"><canvas width="392" height="392"></canvas><div class="cap">官方小地图 · 1024²</div></div>
    <div id="om-cross"></div>
    <div id="om-hit"></div>
    <div id="om-toast"></div>
    <div id="om-spots"></div>
    <div id="om-skills"></div>
    <div id="om-hint"><kbd>左键</kbd> 开火 · <kbd>右键</kbd>/<kbd>R</kbd> 换弹 · <kbd>V</kbd> 换枪 · <kbd>C</kbd><kbd>Q</kbd><kbd>E</kbd><kbd>X</kbd> 技能 · <kbd>T</kbd> 切换特工（30 名 / 120 技能）· 点击画面锁定鼠标<br><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 飞行 · <kbd>Space</kbd>/<kbd>Ctrl</kbd> 升降 · <kbd>Shift</kbd> 加速 · <kbd>G</kbd> 地面行走 · <kbd>1</kbd>–<kbd>0</kbd> 官方机位 · <kbd>Esc</kbd> 释放鼠标 · <kbd>B</kbd> 返回主页</div>
    <div id="om-weapon"><div class="wn" id="om-wname">狂徒 <i>VANDAL</i></div><div class="wa"><b id="om-wammo">25</b><span id="om-wres">/ ∞</span></div></div>
    <div id="om-stat"></div>
    <div id="om-agents"><div class="panel"><div class="hd"><h3>选择特工<small>30 名 · 120 个技能 · 官方手臂</small></h3><button id="om-agents-close">关闭 (T)</button></div><div class="grid" id="om-agents-grid"></div></div></div>`;
  document.body.appendChild(hud);
  const spotEl = hud.querySelector('#om-spot'), spotsEl = hud.querySelector('#om-spots'), statEl = hud.querySelector('#om-stat'), crossEl = hud.querySelector('#om-cross'), hitEl = hud.querySelector('#om-hit'), toastEl = hud.querySelector('#om-toast');
  const agentBtn = hud.querySelector('#om-agent'), agentIcoEl = hud.querySelector('#om-agent-ico'), agentNameEl = hud.querySelector('#om-agent-name'), agentEnEl = hud.querySelector('#om-agent-en');
  const skillsEl = hud.querySelector('#om-skills');
  const agentsEl = hud.querySelector('#om-agents'), agentsGrid = hud.querySelector('#om-agents-grid');
  agentsGrid.innerHTML = AGENTS.map(ag => `<button class="ag" data-agent="${ag.id}"><img src="./assets/agents/${ag.id}_icon.png" alt="" loading="lazy"><span><b>${ag.name}</b><i>${ag.en.toUpperCase()}</i></span></button>`).join('');
  const ROLE_CN = { duelist: '决斗者', initiator: '先锋', controller: '控场者', sentinel: '哨卫' };
  const mmCanvas = hud.querySelector('#om-map canvas'), mmCtx = mmCanvas.getContext('2d');
  spotsEl.innerHTML = SPOTS.map(s => `<button data-spot="${s.id}"><b>${s.key}</b>${s.name}</button>`).join('');
  spotsEl.querySelectorAll('button').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); teleport(btn.dataset.spot); }));
  const weaponEl = hud.querySelector('#om-weapon'), wNameEl = hud.querySelector('#om-wname'), wAmmoEl = hud.querySelector('#om-wammo'), wResEl = hud.querySelector('#om-wres');
  function updateWeaponHud() {
    if (!wNameEl) return;
    wNameEl.innerHTML = `${fpDef.name} <i>${fpDef.en}</i>`;
    if (fpDef.id === 'knife') { wAmmoEl.textContent = '—'; wResEl.textContent = ''; }
    else { wAmmoEl.textContent = reloading ? '…' : String(ammo); wResEl.textContent = '/ ∞'; }
    weaponEl.classList.toggle('reloading', reloading);
  }
  let bloom = 0, hitFlashT = 0, toastT = 0, lastSkill = null;
  function ensureAudio() { if (audio) { try { audio.unlock(); } catch (_) {} } }
  function showToast(text) { if (!toastEl) return; toastEl.textContent = text; toastEl.classList.add('on'); toastT = 1.2; }
  function renderAgentHud() {
    const ag = getAgentDef(agentId);
    if (agentIcoEl) agentIcoEl.src = `./assets/agents/${ag.id}_icon.png`;
    if (agentNameEl) agentNameEl.textContent = ag.name;
    if (agentEnEl) agentEnEl.textContent = ag.en.toUpperCase();
    if (skillsEl) {
      const list = getSkillsFor(ag.id);
      skillsEl.innerHTML = list.map(s => `<button data-slot="${s.slot}" class="${s.slot === 'x' ? 'x' : ''}" title="${ag.name} · ${s.name}（${s.key}）"><span class="k">${s.key}</span><img src="./${s.icon}" alt=""><span class="n">${s.name}</span></button>`).join('');
      skillsEl.querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); ensureAudio(); castSkill(b.dataset.slot); }));
    }
    if (agentsGrid) agentsGrid.querySelectorAll('.ag').forEach(b => b.classList.toggle('on', b.dataset.agent === ag.id));
  }
  function toggleAgents(force) {
    if (!agentsEl) return;
    const on = force == null ? !agentsEl.classList.contains('on') : !!force;
    agentsEl.classList.toggle('on', on);
    if (on) { ensureAudio(); if (document.pointerLockElement === dom) { try { document.exitPointerLock(); } catch (_) {} } }
  }
  function castSkill(slot, forAgent) {
    if (!SKILL_SLOTS.includes(slot)) return { ok: false, reason: 'bad_slot' };
    ensureAudio();
    const aid = forAgent || agentId;
    const res = skills.cast(slot, { agentId: aid });
    if (res.ok) {
      lastSkill = { ...res, agentId: aid, at: performance.now() };
      showToast(`${getAgentDef(aid).name} · ${res.name}`);
      const btn = skillsEl.querySelector(`button[data-slot="${slot}"]`);
      if (btn && aid === agentId) { btn.classList.add('use'); setTimeout(() => btn.classList.remove('use'), 170); }
    } else showToast('技能施放失败');
    return res;
  }
  async function setAgent(id, opts = {}) {
    const ag = AGENTS.find(a => a.id === id); if (!ag) return false;
    if (id === agentId && !opts.force) return true;
    agentId = id; const seq = ++agentSwitchSeq;
    renderAgentHud();
    if (audio) { try { audio.preloadAgentSamples(id); } catch (_) {} }
    try { skills.setAgent(id); } catch (_) {}
    try { await preloadOfficialFP(id, fpDef.id); } catch (_) {}
    if (seq !== agentSwitchSeq) return true;
    if (viewmodel) { try { viewmodel.setAgent(id); } catch (_) {} }
    for (const w of FP_WEAPONS) { if (w.id !== fpDef.id) { try { preloadOfficialFP(id, w.id); } catch (_) {} } }
    return true;
  }
  if (agentsEl) agentsEl.addEventListener('click', (e) => { if (e.target === agentsEl) toggleAgents(false); });
  const agentsClose = hud.querySelector('#om-agents-close');
  if (agentsClose) agentsClose.addEventListener('click', (e) => { e.stopPropagation(); toggleAgents(false); });
  if (agentsGrid) agentsGrid.addEventListener('click', (e) => {
    const b = e.target.closest('.ag'); if (!b) return;
    e.stopPropagation(); toggleAgents(false);
    const id = b.dataset.agent; setAgent(id).then(() => showToast(`特工已切换 · ${getAgentDef(id).name}`));
  });
  if (agentBtn) agentBtn.addEventListener('click', (e) => { e.stopPropagation(); ensureAudio(); toggleAgents(); });
  renderAgentHud();
  function selectWeapon(i) {
    fpIdx = ((i % FP_WEAPONS.length) + FP_WEAPONS.length) % FP_WEAPONS.length;
    fpDef = FP_WEAPONS[fpIdx]; ammo = fpDef.mag; reloading = false; reloadLeft = 0; fireCd = 0; firing = false;
    ensureAudio();
    if (audio) { try { audio.equip(); } catch (_) {} }
    if (viewmodel) { try { viewmodel.setWeapon(fpDef.id, true, fpDef.id === 'knife' ? 0.28 : 0.42); } catch (e) {} }
    updateWeaponHud();
  }
  function startReload() {
    if (fpDef.id === 'knife' || reloading || ammo === fpDef.mag) return;
    reloading = true; reloadLeft = fpDef.reload;
    if (viewmodel) viewmodel.playReload(fpDef.reload);
    ensureAudio();
    if (audio) { try { audio.reload(fpDef.reload, fpDef.id); } catch (_) {} }
    updateWeaponHud();
  }
  function tryFire() {
    if (!viewmodel || reloading || fireCd > 0) return { ok: false, reason: 'busy' };
    ensureAudio();
    if (fpDef.id === 'knife') {
      try { viewmodel.playMelee(); viewmodel.kick(0.7); } catch (e) {}
      fireCd = fpDef.rate;
      if (audio) { try { audio.shot('knife'); } catch (_) {} }
      return { ok: true, melee: true };
    }
    if (ammo <= 0) { if (audio) { try { audio.empty(); } catch (_) {} } startReload(); return { ok: false, reason: 'empty' }; }
    ammo--; fireCd = fpDef.rate;
    try { viewmodel.kick(1.0); viewmodel.flashMuzzle(1); } catch (e) {}
    // 真实弹道：射线命中官方场景 → 弹孔 + 曳光 + 命中火花/尘烟 + 抛壳 + 官方枪声
    const spread = fpDef.id === 'vandal' ? 0.26 : 0.34;
    const shot = ballistics.fire({ weaponId: fpDef.id, spreadDeg: spread, sound: true });
    // 真实后坐上抬 + 轻微水平摆动（与端瓦一致，玩家需要自己压枪）
    const kick = fpDef.id === 'vandal' ? 0.0082 + Math.random() * 0.0026 : 0.011 + Math.random() * 0.003;
    pitch = Math.max(-1.5, Math.min(1.5, pitch + kick));
    yaw += (Math.random() - 0.5) * 0.0045;
    camera.rotation.set(pitch, yaw, 0);
    bloom = 1; if (shot.hit) hitFlashT = 0.12;
    updateWeaponHud();
    if (ammo <= 0) setTimeout(() => { if (ammo <= 0 && !reloading) startReload(); }, 120);
    return { ok: true, hit: shot.hit, point: shot.point, distance: shot.distance };
  }
  updateWeaponHud();

  // ── 官方导航图地面行走（G 切换）──
  const NAV = navData && navData.nodes && navData.adj ? navData : null;
  const modeEl = hud.querySelector('#om-mode');
  let walkMode = false, navNode = -1, walkPhase = 0;
  const navPos = new THREE.Vector3();
  function nearestNav(x, yFloor, z) {
    if (!NAV) return -1;
    let best = -1, bd = 1e12;
    const ns = NAV.nodes, ok = NAV.valid;
    for (let i = 0; i < ns.length; i++) {
      if (ok && ok[i] === false) continue;
      const p = ns[i]; const dx = p[0] - x, dz = p[2] - z, dy = (p[1] - yFloor) * 1.6;
      const d = dx * dx + dz * dz + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function snapWalkTo(x, yFloor, z) {
    if (!NAV) return;
    navNode = nearestNav(x, yFloor, z);
    if (navNode < 0) return;
    const p = NAV.nodes[navNode]; navPos.set(p[0], p[1], p[2]);
    camera.position.set(p[0], p[1] + EYE, p[2]);
  }
  function setWalkMode(on) {
    if (on && !NAV) return;
    walkMode = !!on;
    if (walkMode) snapWalkTo(camera.position.x, camera.position.y - EYE, camera.position.z);
    if (modeEl) { modeEl.textContent = walkMode ? '地面行走 · 官方导航图' : '自由飞行 · 鼠标+QE'; modeEl.classList.toggle('walk', walkMode); }
  }

  // ── 相机状态 ──
  let curSpot = SPOTS[0].id;
  let yaw = camera.rotation.y, pitch = camera.rotation.x;
  function setLookAt(pos, target) {
    const y = pos[1] + EYE;
    camera.position.set(pos[0], y, pos[2]);
    const dx = target[0] - pos[0], dy = target[1] - y, dz = target[2] - pos[2];
    camera.rotation.y = Math.atan2(-dx, -dz);
    camera.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
    camera.rotation.z = 0;
    yaw = camera.rotation.y; pitch = camera.rotation.x;
  }
  function teleport(id) {
    const s = SPOTS.find(x => x.id === id) || SPOTS[0];
    curSpot = s.id;
    setLookAt(s.pos, s.target);
    if (walkMode) snapWalkTo(s.pos[0], s.pos[1], s.pos[2]);
    spotEl.innerHTML = `<b>${s.name}</b><span>${s.en}</span>`;
    spotsEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.spot === s.id));
  }
  teleport(params?.get('spot') || 'atk');

  // ── 输入：指针锁定环视 + WASD/Space/Ctrl 飞行 + 数字键机位 + C/Q/E/X 技能 + T 特工 ──
  const keys = Object.create(null);
  const onKeyDown = (e) => {
    ensureAudio();
    if (agentsEl && agentsEl.classList.contains('on')) {
      if (e.code === 'KeyT' || e.code === 'Escape') { e.preventDefault(); toggleAgents(false); return; }
    }
    if (e.code === 'KeyB') { exit(); return; }
    keys[e.code] = true;
    if (e.code === 'KeyT') { toggleAgents(); return; }
    if (e.code === 'KeyR') { startReload(); return; }
    if (e.code === 'KeyV') { selectWeapon(fpIdx + 1); return; }
    if (e.code === 'KeyG') { setWalkMode(!walkMode); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
      if (e.code === 'KeyC') { castSkill('c'); return; }
      if (e.code === 'KeyQ') { castSkill('q'); return; }
      if (e.code === 'KeyE') { castSkill('e'); return; }
      if (e.code === 'KeyX') { castSkill('x'); return; }
    }
    const n = /^Digit([0-9])$/.exec(e.code);
    if (n && !e.ctrlKey && !e.metaKey) { const k = n[1]; const s = SPOTS.find(x => x.key === k); if (s) teleport(s.id); }
  };
  const onKeyUp = (e) => { keys[e.code] = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  const onMouseMove = (e) => {
    if (document.pointerLockElement !== dom) return;
    yaw -= (e.movementX || 0) * 0.0021;
    pitch -= (e.movementY || 0) * 0.0021;
    pitch = Math.max(-1.52, Math.min(1.52, pitch));
    camera.rotation.set(pitch, yaw, 0);
  };
  document.addEventListener('mousemove', onMouseMove);
  const onLockChange = () => { if (document.pointerLockElement === dom) { yaw = camera.rotation.y; pitch = camera.rotation.x; } };
  document.addEventListener('pointerlockchange', onLockChange);
  const onClick = () => { ensureAudio(); if (document.pointerLockElement !== dom && dom.requestPointerLock) { try { dom.requestPointerLock(); } catch (_) {} } };
  dom.addEventListener('click', onClick);
  const onContextMenu = (e) => { e.preventDefault(); };
  dom.addEventListener('contextmenu', onContextMenu);
  const onMouseDown = (e) => {
    ensureAudio();
    if (e.button === 2) { e.preventDefault(); startReload(); return; }
    if (document.pointerLockElement !== dom) return;
    if (e.button !== 0) return;
    firing = true; if (fireCd <= 0) tryFire();
  };
  const onMouseUp = () => { firing = false; };
  dom.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  // 触屏：单指拖动环视 + 双指前进（手机端也能看）
  let touchLook = null, touchMove = 0;
  const onTouchStart = (e) => {
    ensureAudio();
    if (e.touches.length === 1) touchLook = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    else if (e.touches.length >= 2) touchMove = 1;
  };
  const onTouchMove = (e) => {
    if (e.touches.length === 1 && touchLook) {
      const t = e.touches[0]; const dx = t.clientX - touchLook.x, dy = t.clientY - touchLook.y;
      touchLook.x = t.clientX; touchLook.y = t.clientY;
      yaw -= dx * 0.0045; pitch = Math.max(-1.52, Math.min(1.52, pitch - dy * 0.0045));
      camera.rotation.set(pitch, yaw, 0);
    }
  };
  const onTouchEnd = (e) => { if (e.touches.length === 0) { touchLook = null; touchMove = 0; } };
  dom.addEventListener('touchstart', onTouchStart, { passive: true });
  dom.addEventListener('touchmove', onTouchMove, { passive: true });
  dom.addEventListener('touchend', onTouchEnd, { passive: true });

  let exited = false;
  function exit() {
    if (exited) return; exited = true;
    if (document.pointerLockElement === dom) { try { document.exitPointerLock(); } catch (_) {} }
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('pointerlockchange', onLockChange);
    dom.removeEventListener('click', onClick); dom.removeEventListener('contextmenu', onContextMenu); dom.removeEventListener('mousedown', onMouseDown); window.removeEventListener('mouseup', onMouseUp);
    try { ballistics.dispose(); } catch (_) {}
    try { skills.dispose(); } catch (_) {}
    try { lighting.dispose(); } catch (_) {}
    if (renderer && renderer.shadowMap) { renderer.shadowMap.autoUpdate = prevShadowAuto === null ? true : prevShadowAuto; renderer.shadowMap.needsUpdate = true; }
    try { if (audio) audio.dispose(); } catch (_) {}
    if (viewmodel) { try { viewmodel.dispose(); } catch (_) {} }
    dom.removeEventListener('touchstart', onTouchStart); dom.removeEventListener('touchmove', onTouchMove); dom.removeEventListener('touchend', onTouchEnd);
    hud.remove();
    try { root.traverse(o => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }); } catch (_) {}
    if (typeof api.onExit === 'function') api.onExit();
  }
  hud.querySelector('#om-exit').addEventListener('click', (e) => { e.stopPropagation(); exit(); });

  // ── 官方小地图投影（与官方 minimap.png 对齐）──
  const ca = Math.cos(T.angle), sa = Math.sin(T.angle), proj = meta.apiProjection || { xMultiplier: 7e-5, yMultiplier: -7e-5, xScalarToAdd: 0.813895, yScalarToAdd: 0.573242 };
  function project(x, z) {
    const sx = ca * x - sa * z + T.cx, sz = sa * x + ca * z + T.cz;
    const u = (sx * 100 * proj.xMultiplier + proj.xScalarToAdd) * 1024;
    const v = (-sz * 100 * proj.yMultiplier + proj.yScalarToAdd) * 1024;
    return [u / 1024 * mmCanvas.width, v / 1024 * mmCanvas.height];
  }
  function drawMinimap() {
    const c = mmCanvas.width;
    mmCtx.clearRect(0, 0, c, c);
    mmCtx.fillStyle = '#0b1520'; mmCtx.fillRect(0, 0, c, c);
    if (mmImg) mmCtx.drawImage(mmImg, 0, 0, c, c);
    // 机位小点
    const cur = SPOTS.find(s => s.id === curSpot);
    for (const s of SPOTS) {
      const [u, v] = project(s.pos[0], s.pos[2]);
      mmCtx.beginPath(); mmCtx.arc(u, v, s.id === curSpot ? 6 : 3.2, 0, Math.PI * 2);
      mmCtx.fillStyle = s.id === curSpot ? '#ffd166' : 'rgba(236,232,225,.55)'; mmCtx.fill();
    }
    // 玩家箭头（用投影后的前向点计算屏幕角度）
    const p0 = project(camera.position.x, camera.position.z);
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const p1 = project(camera.position.x + dx * 3, camera.position.z + dz * 3);
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    mmCtx.save(); mmCtx.translate(p0[0], p0[1]); mmCtx.rotate(ang);
    mmCtx.beginPath(); mmCtx.moveTo(17, 0); mmCtx.lineTo(-10, 10); mmCtx.lineTo(-5, 0); mmCtx.lineTo(-10, -10); mmCtx.closePath();
    mmCtx.fillStyle = '#ff4655'; mmCtx.strokeStyle = '#fff'; mmCtx.lineWidth = 2.2; mmCtx.fill(); mmCtx.stroke();
    mmCtx.restore();
    if (cur) { /* 当前机位标签点 */ }
  }

  // ── 每帧：自由飞行 ──
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  let lastStat = performance.now();
  function update(dt) {
    const now = performance.now();
    const d = Math.min(0.05, dt || 0);
    yaw = camera.rotation.y; pitch = camera.rotation.x;
    let movingAmt = 0;
    if (walkMode && NAV && navNode >= 0) {
      // 沿官方导航图节点边移动（节点 = 0.75m 网格，capsuleClear 0.455m；不会穿墙/掉出地图）
      const fwx = -Math.sin(yaw), fwz = -Math.cos(yaw), rtx = Math.cos(yaw), rtz = -Math.sin(yaw);
      let mx = 0, mz = 0;
      if (keys.KeyW || touchMove) { mx += fwx; mz += fwz; }
      if (keys.KeyS) { mx -= fwx; mz -= fwz; }
      if (keys.KeyD) { mx += rtx; mz += rtz; }
      if (keys.KeyA) { mx -= rtx; mz -= rtz; }
      const ml = Math.hypot(mx, mz);
      if (ml > 0.01) {
        mx /= ml; mz /= ml;
        const ns = NAV.nodes; let best = -1, bestScore = 0.25;
        for (const j of NAV.adj[navNode]) {
          if (NAV.valid && NAV.valid[j] === false) continue;
          const p = ns[j]; const dx = p[0] - navPos.x, dz = p[2] - navPos.z; const L = Math.hypot(dx, dz) || 1e-6;
          const sc = (dx / L) * mx + (dz / L) * mz;
          if (sc > bestScore) { bestScore = sc; best = j; }
        }
        if (best >= 0) {
          const p = ns[best]; const dx = p[0] - navPos.x, dz = p[2] - navPos.z; const L = Math.hypot(dx, dz) || 1e-6;
          const sp = (keys.ShiftLeft || keys.ShiftRight) ? 6.6 : 4.6;
          const step = sp * d;
          if (step >= L - 0.02) { navPos.set(p[0], p[1], p[2]); navNode = best; }
          else { const k = step / L; navPos.x += dx * k; navPos.z += dz * k; navPos.y += (p[1] - navPos.y) * k; }
          const prevStep = Math.floor(walkPhase / Math.PI);
          walkPhase += d * sp * 1.9; movingAmt = 1;
          if (Math.floor(walkPhase / Math.PI) !== prevStep && audio) { try { audio.footstep('concrete', 0.9, agentId); } catch (_) {} }
        }
      }
      const bobY = movingAmt ? Math.sin(walkPhase) * 0.018 : 0;
      camera.position.set(navPos.x, navPos.y + EYE + bobY, navPos.z);
    } else {
      camera.getWorldDirection(fwd);
      right.set(fwd.z, 0, -fwd.x).normalize();
      move.set(0, 0, 0);
      if (keys.KeyW || touchMove) move.add(fwd);
      if (keys.KeyS) move.sub(fwd);
      if (keys.KeyD) move.add(right);
      if (keys.KeyA) move.sub(right);
      if (keys.Space) move.y += 1;
      if (keys.ControlLeft || keys.ControlRight) move.y -= 1;
      if (move.lengthSq() > 0) {
        const sp = (keys.ShiftLeft || keys.ShiftRight) ? 26 : 9;
        move.normalize().multiplyScalar(sp * d);
        camera.position.add(move);
        movingAmt = 0.6;
      }
    }
    // 官方第一人称武器：连发 / 换弹计时 / 动画状态机
    if (fireCd > 0) fireCd -= d;
    if (firing && fpDef.auto && fireCd <= 0 && !reloading && document.pointerLockElement === dom) tryFire();
    if (reloading) { reloadLeft -= d; if (reloadLeft <= 0) { reloading = false; ammo = fpDef.mag; updateWeaponHud(); } }
    // S16.73：弹道特效 / 技能特效 / 准星扩散 / 命中标记 / 提示条
    try { ballistics.update(d); } catch (_) {}
    try { skills.update(d); } catch (_) {}
    if (bloom > 0) { bloom = Math.max(0, bloom - d * 9); crossEl.style.transform = `scale(${1 + bloom * 0.55})`; }
    if (hitFlashT > 0) { hitFlashT -= d; hitEl.classList.toggle('on', hitFlashT > 0); }
    if (toastT > 0) { toastT -= d; if (toastT <= 0) toastEl.classList.remove('on'); }
    if (audio) {
      camera.getWorldDirection(fwd);
      try { audio.updateListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: fwd.x, fy: fwd.y, fz: fwd.z, ux: 0, uy: 1, uz: 0 }); } catch (_) {}
    }
    if (viewmodel) {
      try {
        viewmodel.adsTarget = 0;
        viewmodel.update(d, { moving: movingAmt, grounded: true });
        viewmodel.root.visible = true;
      } catch (e) {}
    }
    if (now - lastStat > 350) {
      lastStat = now;
      const bs = ballistics.stats;
      statEl.innerHTML = `官方场景 · ${meshCount} 网格 / 220 万三角面<br>${walkMode ? '地面行走 · 官方导航' : '自由飞行'} · X ${camera.position.x.toFixed(1)} · Y ${camera.position.y.toFixed(1)} · Z ${camera.position.z.toFixed(1)} · ${bs.shots} 发 / ${bs.hits} 命中 / ${bs.decals} 弹孔`;
      drawMinimap();
    }
  }

  loadEl.remove();
  bar.style.width = '100%';
  drawMinimap();

  const api = {
    ready: true, scene, camera, gltf: root, meta, spots: SPOTS, meshCount, matCount, hiddenNoTex, cutCount, decalCount, lighting,
    teleport, get spot() { return curSpot; }, get yaw() { return camera.rotation.y; }, get pitch() { return camera.rotation.x; },
    get viewmodel() { return viewmodel; }, get weapon() { return fpDef.id; }, get ammo() { return ammo; }, get reloading() { return reloading; },
    selectWeapon, fireOnce: tryFire, reload: startReload,
    // S16.73：弹道 / 音效 / 全特工技能沙盒
    castSkill, castSkillFor: (id, slot) => castSkill(slot, id), clearSkills: () => skills.clear(), stepSkills: (dt = 0.05, n = 1) => { for (let i = 0; i < n; i++) skills.update(dt); },
    selectAgent: setAgent, toggleAgents, get agent() { return agentId; }, agents: AGENTS.map(a => ({ id: a.id, name: a.name, en: a.en, role: a.role })),
    get skillsEngine() { return skills.cascadeEngine; },
    get skills() { return { ...skills.stats, last: lastSkill, agents: AGENTS.length, perAgent: 4, total: AGENTS.length * 4, officialReady: skills.officialReady, cascade: skills.cascadeState }; },
    get ballistics() { return { ...ballistics.stats, lastHit: ballistics.lastHit, targets: ballistics.targetCount }; },
    get audioState() { return audio ? audio.state : null; },
    getAimPoint(dist = 60) { return ballistics.getAimPoint(dist); },
    get walkMode() { return walkMode; }, setWalkMode, get navNode() { return navNode; }, hasNav: !!NAV, navNodes: NAV ? NAV.nodes.length : 0,
    setView(x, y, z, tx, ty, tz) { setLookAt([x, y, z], [tx, ty, tz]); },
    onExit: null,
  };
  return { scene, camera, update, resize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }, api, dispose: exit };
}