// S16.76 官方蓝本亚海悬城（Ascent）——直接吃 valorstrike 官方地图资产接入 5v5 对局
//  · 视觉：28MB DRACO GLB（220 万三角面，世界坐标与官方 map.json 对齐）+ 官方重打光（Lambert + AO 顶点色 + 太阳/半球光）
//  · 碰撞：官方 collision.bin 离线栅格化的 0.125m 位图体素（VSV2，726KB gzip），由 collision.js 的 vox 世界直接分派
//  · 导航：官方 navigation.json（9557 连通节点 / 68470 条边），由 official-nav.js 提供 A* 与拉直
//  · 小地图：官方 minimap.png + 官方 apiProjection 投影；报点用官方 22 个 callout（中文名不影响坐标）
// 对外返回与 buildGridMap() 同形的 map 对象，bot.js / botmatch.js / Minimap 无缝复用。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decodeVoxelBuffer, createVoxelWorld } from '../core/collision.js?v=71e04303';
import { buildOfficialNav } from '../core/official-nav.js?v=f1b03804';
import { aoToColorAttribute, makeSkyTexture, setupOfficialLighting } from '../scenes/official-relight.js?v=bd0bf77e';
import { applyAscentFog, applyAscentMaterialHaze } from './official-atmosphere.js?v=3e22f8a7';

const BASE = './assets/maps-official/ascent/';

const CALLOUT_CN = {
  'A Tree': 'A树木', 'A Lobby': 'A大厅', 'A Main': 'A大道', 'A Window': 'A窗户', 'A Site': 'A部署区',
  'A Garden': 'A花园', 'A Rafters': 'A高台', 'A Wine': 'A酒庄',
  'B Lobby': 'B大厅', 'B Main': 'B大道', 'B Boat House': 'B船屋', 'B Site': 'B部署区',
  'Mid Bottom': '中区坡底', 'Mid Catwalk': '中区小道', 'Mid Cubby': '中区小房间', 'Mid Courtyard': '中区院子',
  'Mid Link': '中区窄道', 'Mid Pizza': '中区比萨', 'Mid Top': '中区坡顶', 'Mid Market': '中区市场',
  'Attacker Side Spawn': '攻方重生点', 'Defender Side Spawn': '守方重生点',
};
const CALLOUT_R = {
  'A Site': 13, 'B Site': 13, 'Mid Courtyard': 15, 'A Main': 14, 'B Main': 14,
  'Attacker Side Spawn': 20, 'Defender Side Spawn': 20, 'Mid Market': 11, 'Mid Pizza': 11, 'Mid Top': 12,
};

// 空机制桩（Ascent 官方原图没有传送门/旋转石门/闸门；接口与 specials.js 的 mechanics 对齐）
function emptyMechanics() {
  return {
    teleporters: [], dynamicWalls: [],
    activateDoor: () => ({ ok: false, reason: 'no_door' }),
    damageWall: () => ({ ok: false, reason: 'not_breakable' }),
    tick: () => 0,
    resetRound: () => {},
    teleportFrom: () => null,
    tryDoorNear: () => false,
  };
}

async function gunzip(ab) {
  if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持 DecompressionStream(gzip)，请升级 Chrome/Edge/Safari');
  const stream = new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

function loadGltf(loader, url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}
// S16.90 进场保护：任一官方地图资源卡住时 30s 超时抛错，交给 botmatch 回退程序化亚海悬城，绝不让加载页永久停住。
function withTimeout(p, ms, label) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('official-ascent timeout: ' + label)), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

// S16.92 官方体素碰撞补洞：官方 collision-voxels 在 A 高台/箱子顶、B 点箱顶、中区平台等 28 个官方导航可行走节点
// 下方缺少支撑体素（导航图判定可走，体素却是空的）——玩家走上去直接掉进地图底。这里以官方 navigation.json 的
// valid 节点为准，凡节点脚底半径 0.3m 内找不到 y±0.25m 的支撑顶面，就在节点脚下补一块 0.95m × 0.95m 的碰撞地板。
function patchVoxelWalkGaps(vox, navData) {
  if (!vox || !navData || !Array.isArray(navData.nodes) || !Array.isArray(navData.valid)) return 0;
  const { W, H, D, x0, y0, z0, sx, sy, sz, data, bitpacked } = vox;
  const solid = (ix, iy, iz) => {
    if (iy < 0 || iy >= H) return false;
    if (ix < 0 || ix >= W || iz < 0 || iz >= D) return true;
    const k = (iz * W + ix) * H + iy;
    if (bitpacked === false) return data[k] !== 0;
    return (data[k >> 3] & (1 << (k & 7))) !== 0;
  };
  const setSolid = (ix, iy, iz) => {
    if (iy < 0 || iy >= H || ix < 0 || ix >= W || iz < 0 || iz >= D) return;
    const k = (iz * W + ix) * H + iy;
    if (bitpacked === false) data[k] = 1;
    else data[k >> 3] |= (1 << (k & 7));
  };
  const hasSupport = (x, y, z, r) => {
    const ix0 = Math.floor((x - r - x0) / sx), ix1 = Math.floor((x + r - 1e-4 - x0) / sx);
    const iz0 = Math.floor((z - r - z0) / sz), iz1 = Math.floor((z + r - 1e-4 - z0) / sz);
    const iyHi = Math.min(H - 1, Math.floor((y + 0.06 - y0) / sy) + 1);
    const iyLo = Math.max(0, Math.floor((y - 0.25 - y0) / sy) - 1);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      for (let iy = iyHi; iy >= iyLo; iy--) {
        if (!solid(ix, iy, iz)) continue;
        const top = y0 + (iy + 1) * sy;
        if (Math.abs(top - y) <= 0.25) return true;
        break;
      }
    }
    return false;
  };
  let fixed = 0;
  for (let i = 0; i < navData.nodes.length; i++) {
    if (!navData.valid[i]) continue;
    const p = navData.nodes[i]; if (!p) continue;
    const x = p[0], y = p[1], z = p[2];
    if (hasSupport(x, y, z, 0.3)) continue;
    fixed++;
    // 支撑顶面尽量贴合官方导航节点高度；铺 4 格厚避免薄层被下坠穿透，半径约 0.5m（覆盖玩家胶囊半径）
    const iyTop = Math.max(0, Math.min(H - 1, Math.round((y - 0.04 - y0) / sy) - 1));
    const ix0 = Math.floor((x - 0.5 - x0) / sx), ix1 = Math.floor((x + 0.5 - x0) / sx);
    const iz0 = Math.floor((z - 0.5 - z0) / sz), iz1 = Math.floor((z + 0.5 - z0) / sz);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) for (let t = 0; t < 4; t++) setSolid(ix, iyTop - t, iz);
  }
  if (fixed) vox._patchedGaps = fixed;
  return fixed;
}

// 与官方查看器 official-map.js 完全一致的材质补全 + 重打光规则（贴图烘焙色 + Lambert 受光 + AO 顶点色）
function prepareOfficialMaterials(root, alphaStats, renderer) {
  const FOLIAGE_RE = /Plant(?!er)|Vines|Foliage|Leaf|Leaves|Fern|Shrub|Creeper|Bush|MossOvergrowth|Flower|Ivy|Canopy|TreeCard|Conifer|Arborvitae|Palm|Bonsai|Bananna|Agave|Cabbage|Jasmine|Philodendron|MorningGlory|Cables/i;
  const FOLIAGE_EX = /Blend|Trunk|Bark|Planter|Wall|Floor|Stone|Rock|Tile|Brick|Plaster|Mural|Decal|Floater|Light|Lamp|Glass|Sack|Graffiti|Vista_2_M1/i;
  const OVERLAY_RE = /Puddle|TireTrack|BloodCard|Wires\w*Mask/i;
  const TERRAIN_RE = /Brick|Stone|Plaster|Stucco|Tile|Mud|Dirt|Asphalt|Gravel|Concrete|Marble|Wood_M|Trim|Roof|Floor|Canal|Wall|Ground|Terrain|Surface/i;
  const LIGHT_RE = /Light|Lamp|Sconce|WindowFrameKit_0_Panes|Wires|Flag_|Banner|Awning|Cloth/i;
  // S16.79 地面 blend 材质修复：GLB 把 Brick_M6_HerringBoneGrass / Dirt_M1_GravelSmallGrass / Grass_M0_Dirtblend 等
  // 地面混合材质标成 alphaMode=MASK，但贴图 RGB 本身就是完整地面，alpha 只是草皮混合权重——绝不能当 alphaTest 裁成镂空。
  // 真正的草叶卡片/植被/树叶（Cards/Foliage/Tree/Ivy…）仍保留切图。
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
    if (!src.map) { o.visible = false; hiddenNoTex++; return; }
    const st = alphaStats[name] || { min: 255, cut: 0, white: 0 };
    let alphaTest = 0, transparent = false, depthWrite = true, poly = false, opacity = 1;
    const color = new THREE.Color(0xffffff);
    const groundBlend = !CARD_RE.test(name) && ((src.alphaTest > 0) || st.min < 250) && GROUND_BLEND_RE.test(name) && /Grass|Blend/i.test(name);
    if (groundBlend) { alphaTest = 0; transparent = false; poly = false; groundFix++; }
    else if (src.alphaTest > 0) { alphaTest = 0.45; cutCount++; }
    else if (st.min < 250) {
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
    const emissiveName = /Light|Lamp|Sconce|Glass|Vista|Floater|Decal|Puddle|Flag_|Banner|Awning|Cloth|Cables|Wires|Neon|Screen|Sign/i.test(name);
    let useLit = !transparent && alphaTest === 0 && !poly && !emissiveName;
    let aoAttr = null;
    if (useLit) { try { aoAttr = aoToColorAttribute(o.geometry, 0.66); } catch (_) { aoAttr = null; } }
    else { try { if (o.geometry.attributes._ao) o.geometry.deleteAttribute('_ao'); } catch (_) {} }
    const mat = useLit
      ? new THREE.MeshLambertMaterial({
          name, map: src.map, color: color.clone().multiplyScalar(1.06), side: THREE.DoubleSide,
          vertexColors: !!aoAttr, transparent: false, alphaTest: 0, opacity: 1, depthWrite: true, toneMapped: true,
        })
      : new THREE.MeshBasicMaterial({
          name, map: src.map, color, side: THREE.DoubleSide, transparent, alphaTest, opacity,
          toneMapped: false, depthWrite,
          polygonOffset: poly, polygonOffsetFactor: poly ? -1 : 0, polygonOffsetUnits: poly ? -4 : 0,
        });
    if (poly) mat.depthTest = true;
    mat.userData.lit = useLit;
    // S16.81：远景外围街区 / Vista 卡片按世界坐标额外混入粉紫大气雾（官方原图的远景雾化观感）
    applyAscentMaterialHaze(mat, name);
    src.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    src.map.generateMipmaps = true;
    src.map.minFilter = THREE.LinearMipmapLinearFilter;
    o.material = mat;
    if (transparent) o.renderOrder = 2;
    // S16.79 静态太阳阴影：受光实体墙/地面/屋顶投+收阴影，远景/透明贴花/发光体不参与
    const cast = useLit && !FAR_CAST_EX.test(name);
    o.castShadow = cast; o.receiveShadow = useLit; o.frustumCulled = true;
  });
  return { meshCount, matCount, hiddenNoTex, cutCount, decalCount, groundFix };
}

export async function buildOfficialAscentMap({ renderer, scene, onProgress } = {}) {
  const step = (t) => { try { onProgress && onProgress(t); } catch (_) {} };
  step('正在加载官方亚海悬城资源（GLB / 碰撞体素 / 导航 / 小地图）…');
  const draco = new DRACOLoader();
  draco.setDecoderPath('./assets/draco/');
  draco.setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);

  const [gltf, meta, alphaStats, navData, voxRaw, mmImg] = await withTimeout(Promise.all([
    loadGltf(loader, BASE + 'ascent.glb'),
    fetch(BASE + 'map.json').then(r => { if (!r.ok) throw new Error('map.json ' + r.status); return r.json(); }),
    fetch(BASE + 'alpha.json').then(r => r.json()).catch(() => ({})),
    fetch(BASE + 'navigation.json').then(r => { if (!r.ok) throw new Error('navigation.json ' + r.status); return r.json(); }),
    fetch(BASE + 'collision-voxels.bin.gz').then(r => { if (!r.ok) throw new Error('voxels ' + r.status); return r.arrayBuffer(); }).then(gunzip),
    new Promise((resolve) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = BASE + 'minimap.png'; }),
  ]), 30000, 'resources');
  step('正在生成官方碰撞世界与导航…');
  const vox = decodeVoxelBuffer(voxRaw);
  const patchedGaps = patchVoxelWalkGaps(vox, navData);
  if (patchedGaps) console.warn('[official-ascent] 补上官方体素碰撞缺口', patchedGaps, '处（导航可行走节点缺支撑）');
  const world = createVoxelWorld(vox);
  const nav = buildOfficialNav(navData, { world });

  const root = gltf.scene;
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const stats = prepareOfficialMaterials(root, alphaStats, renderer);

  if (scene) {
    scene.background = makeSkyTexture();
    applyAscentFog(scene);
    scene.add(root);
  }
  const lighting = setupOfficialLighting(scene || new THREE.Scene(), {
    shadows: true, shadowMapSize: 2048, shadowExtent: 112, shadowNear: 5, shadowFar: 520,
  });
  // 静态地图阴影只烘一次：renderer.shadowMap.autoUpdate=false + needsUpdate=true；离开对局 dispose 时恢复
  const prevShadowAuto = renderer && renderer.shadowMap ? renderer.shadowMap.autoUpdate : null;
  if (renderer && renderer.shadowMap) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  // PBR 环境（武器 / 特工模型用；官方 MAP 本身是 Lambert/Basic 不吃 envMap）
  let envTex = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
    pmrem.dispose();
  } catch (_) { envTex = null; }

  const atk = meta.attacker || [0.25, 7.0659, 50];
  const def = meta.defender || [0.25, 8.0658, -49.75];
  const faceYaw = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
  const center = [2.42, 7.05, 2.18];
  const spawns = {
    attack: { x: atk[0], y: atk[1], z: atk[2], yaw: faceYaw(atk, center) },
    defend: { x: def[0], y: def[1], z: def[2], yaw: faceYaw(def, center) },
  };
  const siteObj = meta.sites || { A: [46.75, 10.0658, -27.25], B: [-38.75, 4.159, -19.75] };
  const sites = Object.keys(siteObj).sort().map(name => {
    const p = siteObj[name];
    return { name, center: { x: p[0], z: p[2] }, pos: { x: p[0], y: p[1], z: p[2] }, radius: 9.5, tiles: [] };
  });
  const callouts = (meta.callouts || []).map(c => {
    const p = c.position || [0, 0, 0];
    return {
      name: CALLOUT_CN[c.name] || c.name, en: c.name,
      x: p[0], y: p[1], z: p[2], r: CALLOUT_R[c.name] ?? 9.5,
    };
  });

  // 官方 minimap 投影（与官方查看器同一套公式；返回 0..1 归一化坐标）
  const T = meta.transform || { cx: 0, cz: 0, angle: 0 };
  const proj = meta.apiProjection || { xMultiplier: 7e-5, yMultiplier: -7e-5, xScalarToAdd: 0.813895, yScalarToAdd: 0.573242 };
  const ca = Math.cos(T.angle || 0), sa = Math.sin(T.angle || 0);
  const projectMinimap = (x, z) => {
    const sx = ca * x - sa * z + T.cx, sz = sa * x + ca * z + T.cz;
    return [
      sx * 100 * proj.xMultiplier + proj.xScalarToAdd,
      -sz * 100 * proj.yMultiplier + proj.yScalarToAdd,
    ];
  };

  const W = nav.W, H = nav.H, tile = nav.tile;
  const map = {
    id: 'ascent', name: '亚海悬城', en: 'ASCENT', official: true, meta,
    W, H, tile, width: W * tile, depth: H * tile,
    halfW: W * tile / 2, halfH: H * tile / 2,
    group: root, world, colliders: [], nav,
    sites, spawns, callouts,
    attackSpawn: spawns.attack, defendSpawn: spawns.defend,
    special: [], specials: emptyMechanics(), mechanics: emptyMechanics(),
    teleporters: [], dynamicWalls: [],
    lighting, envTex,
    officialMinimapImage: mmImg, projectMinimap,
    stats,
    dispose() {
      try { lighting.dispose(); } catch (_) {}
      try { draco.dispose(); } catch (_) {}
      if (renderer && renderer.shadowMap) {
        renderer.shadowMap.autoUpdate = prevShadowAuto === null ? true : prevShadowAuto;
        renderer.shadowMap.needsUpdate = true;
      }
    },
  };
  map.mechanics = map.specials;
  world.map = map;
  step('官方亚海悬城就绪');
  return map;
}