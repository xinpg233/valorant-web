// S17.00 壹决 C「绝对屏障」官方资源直搬
// 网格：官方解包 C_SEQ_C_Wave_Idle_Resizeable_PS 的 Seq_C_Wall_Base（77f9c3cf_Seq_C_Wall_Base.glb）
//       原网格 4.53m 宽 × 1.525m 高 × 1.59m 折角纵深，官方 UV 是 U=竖向、V=横向；叠 2 层=3.05m 高。
// 材质：官方技能贴图 SEQ_C_Wall_FlowerPattern_V1_T / SEQ_C_Shield_Gradients_A_T / SEQ_C_Shield_Seed_B_T
//       官方 MI 参数 SEQ_C_Wall_BaseContact_MI_Resizeable.Dark = (0.04248, 0.04248, 0.90625)
// 尺寸/行为：官方 cast 距离 5m、总时长 5.4s、4.6s 前推 27.5m（辅助射击半速 13.75m）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MESH_URL = 'assets/particles/cascade/mesh/77f9c3cf_Seq_C_Wall_Base.glb';
const TEX_BASE = 'assets/particles/cascade/tex/';
export const ISO_WALL_PANEL_H = 1.525;
export const ISO_WALL_HEIGHT = ISO_WALL_PANEL_H * 2;
const PANEL_BOTTOM_LOCAL = -0.3001355528831482; // 网格本地 y 最小值（贴地补偿）
const ROW_UV = 0.2368; // 网格 UV 每层占的 U 高度（0.763..1.0）

const VERT = `
varying vec2 vUv;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform sampler2D tFlower;
uniform sampler2D tGrad;
uniform sampler2D tSeed;
uniform float uTime;
uniform float uFade;
uniform float uForm;
uniform float uRow;
uniform float uPanelY;
varying vec2 vUv;
varying vec3 vLocal;

void main() {
  vec2 uv = vec2(vUv.x + uRow, vUv.y);
  vec4 fl = texture2D(tFlower, uv);
  float grad = texture2D(tGrad, uv).r;
  float seed = texture2D(tSeed, uv).r;

  // 官方 MI Dark 向量（线性空间），用 Seed/Gradients 压成深靛蓝晶面
  vec3 dark = vec3(0.04248, 0.04248, 0.90625);
  vec3 base = dark * (0.28 + grad * 0.42 + seed * 0.48);
  base += vec3(0.22, 0.17, 0.55) * smoothstep(0.55, 0.95, seed) * 0.5;

  float h = vLocal.y + uPanelY; // 0..3.05m（自地面起）
  float pulse = 0.84 + 0.16 * sin(uTime * 3.1 - vUv.y * 8.5 + h * 2.4);

  // 官方花形霓虹骨架（SEQ_C_Wall_FlowerPattern_V1_T 的 alpha 为花纹遮罩）
  float lum = max(fl.r, max(fl.g, fl.b));
  float pat = clamp(lum * fl.a * 1.05, 0.0, 1.35);
  vec3 lineCol = fl.rgb * (0.95 + 0.25 * pulse);
  vec3 col = base * (0.88 + 0.18 * pulse) + lineCol * pat;
  col += vec3(0.70, 0.64, 1.0) * pow(clamp(lum * fl.a, 0.0, 1.0), 2.2) * 0.28;

  // 底部贴地高光 / 顶部 + 两端折边发光
  float bottom = exp(-h * 2.15);
  float topRim = smoothstep(2.58, 3.05, h) * 0.42;
  float ends = smoothstep(0.80, 1.0, abs(vUv.y * 2.0 - 1.0)) * 0.34;
  col += vec3(0.55, 0.44, 1.0) * (bottom * 0.58 + topRim * 0.38 + ends * 0.32) * (0.80 + 0.20 * pulse);

  // 0.4s 成形：沿地面向上展开，前沿带一道亮边
  float front = uForm * 3.25 - 0.15;
  float reveal = 1.0 - smoothstep(front - 0.22, front + 0.02, h);
  float growGlow = (1.0 - smoothstep(0.0, 0.24, abs(h - front))) * (1.0 - uForm) * 1.5;
  col += vec3(0.86, 0.80, 1.0) * growGlow;

  float alpha = clamp((0.96 + 0.04 * fl.a) * uFade * reveal, 0.0, 1.0);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(col * uFade * reveal, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let _assets = null;
let _promise = null;

function loadTex(url, srgb) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      t.needsUpdate = true;
      resolve(t);
    }, undefined, reject);
  });
}

/** 预载官方能量墙网格 + 官方贴图（模块级缓存，只加载一次） */
export function preloadIsoWallOfficial() {
  if (_assets) return Promise.resolve(_assets);
  if (_promise) return _promise;
  _promise = (async () => {
    const loader = new GLTFLoader();
    const [gltf, flower, grad, seed] = await Promise.all([
      loader.loadAsync(MESH_URL),
      loadTex(TEX_BASE + 'SEQ_C_Wall_FlowerPattern_V1_T.webp', true),
      loadTex(TEX_BASE + 'SEQ_C_Shield_Gradients_A_T.webp', false),
      loadTex(TEX_BASE + 'SEQ_C_Shield_Seed_B_T.webp', false),
    ]);
    let mesh = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    if (!mesh || !mesh.geometry) throw new Error('Iso wall official mesh missing');
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    _assets = { geo, flower, grad, seed };
    return _assets;
  })();
  return _promise;
}

function makePanelMat(A, row, panelY) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tFlower: { value: A.flower }, tGrad: { value: A.grad }, tSeed: { value: A.seed },
      uTime: { value: 0 }, uFade: { value: 1 }, uForm: { value: 1 },
      uRow: { value: row }, uPanelY: { value: panelY },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
  });
}

/** 建立官方绝对屏障：2 层官方网格叠成 3.05m 高，组原点在墙前沿中心（x=0 朝前）。 */
export function createIsoWallOfficial() {
  const g = new THREE.Group();
  g.userData.officialIsoWall = true;

  const build = (A) => {
    if (g.userData.disposed) return;
    for (let row = 0; row < 2; row++) {
      const panelY = (row === 0 ? -PANEL_BOTTOM_LOCAL : ISO_WALL_PANEL_H - PANEL_BOTTOM_LOCAL);
      const mat = makePanelMat(A, row === 0 ? 0 : -ROW_UV, panelY);
      const m = new THREE.Mesh(A.geo, mat);
      m.position.y = panelY;
      m.frustumCulled = false;
      g.add(m);
    }
    g.userData.ready = true;
  };

  if (_assets) build(_assets);
  else preloadIsoWallOfficial().then(build).catch((e) => console.warn('[iso-wall] official load', e));

  g.userData.tick = (grp, prog, rem, total) => {
    const age = Math.max(0, total - rem);
    const uForm = Math.min(1, age / 0.4);
    const uFade = Math.min(1, rem / 0.45);
    const now = performance.now() * 0.001;
    for (const c of grp.children) {
      if (c.userData && c.userData.fxLight) continue;
      const u = c.material && c.material.uniforms;
      if (!u) continue;
      u.uTime.value = now;
      u.uForm.value = uForm;
      u.uFade.value = uFade;
    }
    // 官方消失：快速缩回地面
    grp.scale.y = 0.22 + 0.78 * Math.min(1, rem / 0.4);
  };

  return g;
}