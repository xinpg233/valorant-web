// 地图共享光照与天空系统：程序化天空穹顶 + 基于主题的 PMREM 环境反射 + ACES 色调映射 + 主光/半球光/轮廓光/包点补光
import * as THREE from 'three';
import { LIGHT_RIGS } from '../data/maps.js?v=3dc3b66c';
import { addMapBackdrop } from './map-backdrop.js?v=af92b668';

const _envCache = new Map();
let _domeGeo = null;
const _domeMats = new Map();

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAG = /* glsl */`
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uNight;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float sunAmountEdge(float dens, float s) {
    return clamp(dens * 0.55 + pow(s, 2.0) * 0.6, 0.0, 1.0);
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 sky = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
    vec3 col = mix(uHorizon, uGround, smoothstep(0.0, -0.22, h));
    col = mix(col, sky, smoothstep(-0.02, 0.10, h));
    // 云层：向地平线压扁的多层 fbm 噪声（四层细节，边缘蓬松）
    vec2 cp = d.xz / max(0.18, d.y + 0.22) * 1.8;
    float cl = noise(cp) * 0.50 + noise(cp * 2.17 + 4.1) * 0.28 + noise(cp * 4.4 + 9.3) * 0.14 + noise(cp * 8.7 + 1.7) * 0.08;
    float cloudMask = smoothstep(0.50, 0.80, cl) * smoothstep(0.02, 0.30, h);
    float clDen = smoothstep(0.50, 0.96, cl);
    // 太阳/月亮方向
    vec3 sd = normalize(uSunDir);
    float s = max(dot(d, sd), 0.0);
    // 云体受光：向光面染暖色并提亮，背光/云底压暗；夜间切换为冷蓝灰
    vec3 litCloud = mix(vec3(0.97, 0.96, 0.94), uSunColor, 0.26 + 0.46 * pow(s, 2.0));
    litCloud *= mix(0.74, 1.10, 0.35 + 0.65 * sunAmountEdge(clDen, s));
    vec3 nightCloud = vec3(0.26, 0.30, 0.44);
    vec3 cloudCol = mix(litCloud, nightCloud, uNight);
    col = mix(col, cloudCol, cloudMask * (0.46 + uNight * 0.12));
    // 地平线暖霞：靠近太阳一侧更亮更暖
    float hz = exp(-max(h, 0.0) * 6.5) * (0.22 + 0.78 * pow(s, 3.0));
    col += uSunColor * hz * 0.13 * (1.0 - uNight * 0.75);
    // 太阳/月亮光晕 + 光斑
    col += uSunColor * (pow(s, 900.0) * 2.8 + pow(s, 34.0) * 0.34 + pow(s, 5.0) * 0.10);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function getDomeGeo() {
  if (!_domeGeo) _domeGeo = new THREE.SphereGeometry(420, 48, 24);
  return _domeGeo;
}

function getDomeMaterial(meta, rig, sunDir, night) {
  const key = meta.id + ':' + night;
  if (_domeMats.has(key)) return _domeMats.get(key);
  const sky = new THREE.Color(meta.theme.sky);
  const fog = new THREE.Color(meta.theme.fog);
  const ground = new THREE.Color(meta.theme.floor).multiplyScalar(0.36);
  const top = sky.clone().lerp(new THREE.Color(0xffffff), night ? 0.04 : 0.06).multiplyScalar(night ? 0.82 : 0.88);
  const horizon = sky.clone().lerp(fog, night ? 0.55 : 0.30).lerp(new THREE.Color(0xffffff), 0.06).multiplyScalar(night ? 0.80 : 0.92);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: top }, uHorizon: { value: horizon }, uGround: { value: ground },
      uSunColor: { value: new THREE.Color(rig.sun) }, uSunDir: { value: sunDir.clone() },
      uNight: { value: night },
    },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  _domeMats.set(key, mat);
  return mat;
}

function buildEnvTexture(renderer, meta, rig, sunDir, night) {
  const key = meta.id + ':' + night;
  if (_envCache.has(key)) return _envCache.get(key);
  if (!renderer) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const dome = new THREE.Mesh(getDomeGeo(), getDomeMaterial(meta, rig, sunDir, night));
    envScene.add(dome);
    const tex = pmrem.fromScene(envScene, 0.025, 1, 900).texture;
    pmrem.dispose();
    _envCache.set(key, tex);
    return tex;
  } catch (e) {
    console.warn('[map-lighting] env map failed', e);
    return null;
  }
}

/**
 * 为地图场景应用统一 PBR 光照。
 * @param {THREE.Object3D} scene
 * @param {THREE.WebGLRenderer|null} renderer
 * @param {object} meta  MAPS 元数据（含 theme）
 * @param {object} map   buildGridMap 结果（取 width/depth/sites）
 */
export function applyMapLighting(scene, renderer, meta, map) {
  const id = meta.id || 'ascent';
  const rig = LIGHT_RIGS[id] || LIGHT_RIGS.ascent;
  const theme = meta.theme || {};
  const W = map?.width || 128, D = map?.depth || 128;
  const night = id === 'abyss' ? 1 : 0;

  // 天空方向
  const az = (rig.az || 40) * Math.PI / 180, el = (rig.el || 50) * Math.PI / 180;
  const sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();

  // 背景色 + 雾 + 天空穹顶
  scene.background = new THREE.Color(theme.sky ?? 0x9fc6e8);
  scene.fog = new THREE.Fog(theme.fog ?? 0xcfe2f0, (rig.fogN || 85) * 1.35, (rig.fogF || 300) * 1.3);
  const dome = new THREE.Mesh(getDomeGeo(), getDomeMaterial(meta, rig, sunDir, night));
  dome.name = 'sky-dome'; dome.frustumCulled = false; dome.renderOrder = -10;
  scene.add(dome);
  // S16.18 官方场景远景背板（悬浮岛群 / 沙漠宣礼塔城际线，纯视觉无碰撞）
  addMapBackdrop(scene, id);

  // 环境反射（PBR 材质依赖）
  const envTex = buildEnvTexture(renderer, meta, rig, sunDir, night);
  if (envTex) {
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.6;
  }

  // 半球光：天空/地面反弹色
  const skyCol = new THREE.Color(rig.sky || 0xffffff);
  const groundCol = new THREE.Color(rig.ground || 0x6a7a8a);
  const hemi = new THREE.HemisphereLight(skyCol, groundCol, (rig.hemiI ?? 0.45) * 0.66);
  hemi.name = 'hemi'; scene.add(hemi);

  // S16.31 夜景/洞窟补一层无方向环境光：半球光只提亮朝上法线，垂直墙面仍然死黑
  if (id === 'split') scene.add(new THREE.AmbientLight(0x8098d8, 0.62));
  if (id === 'abyss') scene.add(new THREE.AmbientLight(0x8a86d0, 0.42));

  // 主方向光（带 4096 阴影）
  const sun = new THREE.DirectionalLight(rig.sun || 0xfff2dc, (rig.sunI ?? 2.5) * 1.22);
  const dist = Math.max(70, Math.max(W, D) * 1.15);
  sun.position.copy(sunDir).multiplyScalar(dist);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  const ext = Math.max(46, Math.max(W, D) * 0.58);
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
  sc.near = 1; sc.far = dist * 2.4 + 120;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.045;
  sc.updateProjectionMatrix();
  scene.add(sun); scene.add(sun.target);

  // 反方向轮廓光（冷/暖对比，让转角、人物与枪模有立体边缘）
  const rim = new THREE.DirectionalLight(rig.rim || 0x9cc8ff, (rig.rimI ?? 0.32) * 0.8);
  rim.position.set(-sunDir.x * 70, 30, -sunDir.z * 70);
  rim.name = 'rim'; scene.add(rim);

  // 包点彩色补光（仅部分主题开启）：强化空间层次
  if (rig.siteI && map?.sites) {
    const pts = [];
    for (const s of map.sites.slice(0, 3)) {
      const pl = new THREE.PointLight(rig.site || 0xffffff, rig.siteI, Math.max(26, W * 0.22), 2.0);
      pl.position.set(s.center.x, 4.2, s.center.z);
      pl.name = 'site-glow-' + s.name;
      scene.add(pl); pts.push(pl);
    }
    scene.userData.siteLights = pts;
  }

  // 渲染器统一步调：ACES 电影级色调映射 + 柔和阴影 + sRGB 输出
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = (rig.exp ?? 1.02) * 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  return { sun, hemi, rim, envTex, skyDir: sunDir };
}
