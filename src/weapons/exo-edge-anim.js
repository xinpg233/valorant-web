// S16.82 镭切 EX.O Edge 满级（Level 2）第一人称官方动画播放器
// 数据来源：Riot 官方 13.11 客户端 manifest 解包的 FP_Core_Melee_Hologram_* 1P UAnimSequence
//   assets/weapons/official/animations/EXO_Hologram_1P.json（104 骨骼 / 原始 60fps 帧，已转为 three glTF 坐标）
// 本模块只做官方动画采样与播放：不再包含任何自研关键帧、IK 或程序化摆刀。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DATA_URL = 'assets/weapons/official/animations/EXO_Hologram_1P.json';
const CLIP_NAMES = ['idle', 'Attack1', 'Attack2', 'Attack3', 'Attack4', 'AttackAlt', 'EquipLv1', 'EquipLv2', 'InspectLv1', 'InspectLv2'];
// S16.89 官方实战剪辑窗口（对齐 Riot 官方第一人称实机节奏；不再把 3.1s 源剪辑按 1:1 慢放 3 秒）：
//  轻击：Attack1~4 只取官方前 0.62s 挥砍段，游戏内 0.46s 播完（与官方轻击 0.5s 节奏一致）；官方刀光在剪辑 0.02~0.42s 亮起
//  重击：AttackAlt 取官方 0~2.99s，游戏内 1.42s 播完；官方刀光在剪辑 1.30~1.84s（下劈命中段）亮起
//  切刀：EquipLv2 完整官方 1.383s；官方刀光在剪辑 0.20~0.74s（全息刃展开段）亮起
const ATTACK_SPEC = {
  light: { end: 0.62, dur: 0.46, vfxStart: 0.02, vfxEnd: 0.42 },
  heavy: { end: 2.99, dur: 1.42, vfxStart: 1.30, vfxEnd: 1.84 },
  equip: { end: 1.383, dur: 1.383, vfxStart: 0.20, vfxEnd: 0.74 },
};
const CLIP_KIND = { Attack1: 'light1', Attack2: 'light2', Attack3: 'light3', Attack4: 'light4', AttackAlt: 'heavy', EquipLv2: 'equip' };
let _dataPromise = null;

function decodeF32(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

/** 加载官方 Hologram 1P 动画数据（模块级缓存，只 fetch/解码一次） */
export function loadExoOfficialData(url = DATA_URL) {
  if (_dataPromise) return _dataPromise;
  _dataPromise = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('EXO official anim load failed: ' + res.status);
    const json = await res.json();
    const bones = json.bones || [];
    const nb = bones.length;
    const clips = {};
    for (const name of Object.keys(json.clips || {})) {
      const c = json.clips[name];
      clips[name] = { duration: c.duration || 0, frames: c.frames, rot: decodeF32(c.rot), pos: decodeF32(c.pos), scale: decodeF32(c.scale) };
    }
    // 官方各段动作最强的刀身挥动时刻（按官方 MasterWeapon 轨迹角速度自动求峰，驱动官方刀光触发时机）
    const meta = {};
    for (const name of CLIP_NAMES) {
      const c = clips[name]; if (!c) continue;
      const bi = bones.indexOf('MasterWeapon');
      const peaks = [];
      if (bi >= 0 && c.frames > 2) {
        const speeds = new Float32Array(c.frames);
        let maxS = 0;
        for (let k = 1; k < c.frames; k++) {
          const a = (k * nb + bi) * 4, b = ((k - 1) * nb + bi) * 4;
          let dot = Math.abs(c.rot[a] * c.rot[b] + c.rot[a + 1] * c.rot[b + 1] + c.rot[a + 2] * c.rot[b + 2] + c.rot[a + 3] * c.rot[b + 3]);
          dot = Math.min(1, dot);
          const ang = 2 * Math.acos(dot);
          speeds[k] = ang; if (ang > maxS) maxS = ang;
        }
        const thr = maxS * 0.36;
        let last = -99;
        for (let k = 1; k < c.frames - 1; k++) {
          if (speeds[k] >= thr && speeds[k] >= speeds[k - 1] && speeds[k] >= speeds[k + 1] && k - last > 10) {
            peaks.push({ time: c.duration * k / (c.frames - 1), speed: speeds[k] / Math.max(1e-5, maxS) });
            last = k;
          }
        }
        // 若阈值内没有峰，退回最大速度帧
        if (!peaks.length) {
          let mi = 1; for (let k = 1; k < c.frames; k++) if (speeds[k] > speeds[mi]) mi = k;
          peaks.push({ time: c.duration * mi / (c.frames - 1), speed: 1 });
        }
        peaks.sort((a, b) => a.time - b.time);
      }
      meta[name] = { peaks };
    }
    return { version: json.version || 2, bones, clips, meta };
  })();
  return _dataPromise;
}

const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function sampleClip(clip, t, nb, outPos, outRot, outScl) {
  const nf = clip.frames;
  if (!nf) return;
  let f = clip.duration > 1e-5 ? (t / clip.duration) * (nf - 1) : 0;
  f = Math.max(0, Math.min(nf - 1, f));
  const i0 = Math.floor(f), i1 = Math.min(nf - 1, i0 + 1), a = f - i0;
  const rot = clip.rot, pos = clip.pos, scl = clip.scale;
  const o0 = i0 * nb * 3, o1 = i1 * nb * 3;
  const r0 = i0 * nb * 4, r1 = i1 * nb * 4;
  for (let b = 0; b < nb; b++) {
    const p = b * 3;
    outPos[p] = pos[o0 + p] + (pos[o1 + p] - pos[o0 + p]) * a;
    outPos[p + 1] = pos[o0 + p + 1] + (pos[o1 + p + 1] - pos[o0 + p + 1]) * a;
    outPos[p + 2] = pos[o0 + p + 2] + (pos[o1 + p + 2] - pos[o0 + p + 2]) * a;
    outScl[p] = scl[o0 + p] + (scl[o1 + p] - scl[o0 + p]) * a;
    outScl[p + 1] = scl[o0 + p + 1] + (scl[o1 + p + 1] - scl[o0 + p + 1]) * a;
    outScl[p + 2] = scl[o0 + p + 2] + (scl[o1 + p + 2] - scl[o0 + p + 2]) * a;
    const q = b * 4;
    _q0.set(rot[r0 + q], rot[r0 + q + 1], rot[r0 + q + 2], rot[r0 + q + 3]);
    _q1.set(rot[r1 + q], rot[r1 + q + 1], rot[r1 + q + 2], rot[r1 + q + 3]);
    _q0.slerp(_q1, a);
    // 未用到的四元数分量写入 outRot
    // （outRot 仅作为临时缓冲，随后逐骨 set 到 three 骨骼）
    outRot[q] = _q0.x; outRot[q + 1] = _q0.y; outRot[q + 2] = _q0.z; outRot[q + 3] = _q0.w;
  }
}

/**
 * 官方 EX.O Edge 动作 rig：把官方 104 骨局部变换逐帧写进官方特工 FP 骨架（112 关节，共享骨名全匹配）。
 * 武器挂官方武器根骨 MasterWeapon（官方动画在相机空间驱动它），双手五指姿态全部来自官方剪辑。
 */
export function createExoRig({ sc, weapon, data, trailTrigger }) {
  if (!data || !data.clips) throw new Error('exo: official data missing');
  const bones = data.bones, nb = bones.length;
  const bound = new Array(nb);
  const tmpPos = new Float32Array(nb * 3), tmpRot = new Float32Array(nb * 4), tmpScl = new Float32Array(nb * 3);
  let boundCount = 0;
  // 官方 FP_Core_Skeleton 的根节点 Skeleton 与各特工 fp.glb 的插入骨架根节点朝向约定不同（后者带 Y+90°）；
  // 该节点在官方剪辑里是静态参考变换，不能覆盖，否则整条手臂旋转 45°/90° 飞出画面。其余 103 骨全部官方原值。
  const SKIP = new Set(['Skeleton']);
  for (let i = 0; i < nb; i++) {
    if (SKIP.has(bones[i])) { bound[i] = null; continue; }
    const b = sc.getObjectByName(bones[i]) || null;
    bound[i] = b; if (b) boundCount++;
  }

  // 官方最大级镭切是双臂双手武器：第一步按官方原样挂 MasterWeapon，校准旋转/位置在 weapon 根节点外层做。
  const weaponBone = sc.getObjectByName('MasterWeapon');
  let weaponMount = null;
  if (weapon && weaponBone) {
    weaponMount = new THREE.Group();
    weaponMount.name = 'exo-official-weapon-mount';
    weaponBone.add(weaponMount);
    // 校准自官方 EX.O Edge 展示片（release-13.11，右手握柄、左手自然张开、刀身朝左上）：
    // 官方 MasterWeapon 的 +Y 就是刀身指向；模型本体沿 -X 展刃、柄朝 +X、护手在握点前，
    // 故绕 Z 轴 -90° 把 -X → +Y，并把模型握点对到官方右手挂点 R_WeaponMaster (0.0165,-0.0273,0.0313)。
    weaponMount.add(weapon);
    // S16.83 校准自官方 EX.O Edge 实战第一人称观感（紫刃宽面朝向镜头、刀身自右下斜指左上、护手在拳前可见）：
    // MasterWeapon +Y 为刀身方向；先绕 Z -90°，再绕模型自身刀轴(Y)滚转 -90° 让宽面朝屏，
    // Y 轴额外 -0.8rad 把刀身压向左上，握点沿刀身上移 12mm 露出护手。
    weaponMount.rotation.set(0, -0.8, -Math.PI / 2);
    weaponMount.rotateY(-Math.PI / 2);
    weaponMount.position.set(0.0165, -0.015, 0.0313);
    weaponMount.scale.setScalar(0.62);
  }

  let mode = 'idle';
  let clipName = 'idle';
  let t = 0, dur = 0, rate = 1;
  let vfxStart = 0, vfxEnd = 0, vfxFired = false;
  let comboIdx = 0;
  let debug = null;
  let heat = 0;
  let peakIdx = 0;
  const peaks = [];
  let peakDelay = 0.08;

  function applyClip(name, time) {
    const c = data.clips[name]; if (!c) return;
    sampleClip(c, time, nb, tmpPos, tmpRot, tmpScl);
    for (let i = 0; i < nb; i++) {
      const b = bound[i]; if (!b) continue;
      const p = i * 3, q = i * 4;
      b.position.set(tmpPos[p], tmpPos[p + 1], tmpPos[p + 2]);
      b.quaternion.set(tmpRot[q], tmpRot[q + 1], tmpRot[q + 2], tmpRot[q + 3]);
      b.scale.set(tmpScl[p], tmpScl[p + 1], tmpScl[p + 2]);
    }
  }

  function startClip(name, spec) {
    if (!data.clips[name]) return false;
    clipName = name; mode = name === 'idle' ? 'idle' : 'action'; t = 0;
    const full = data.clips[name].duration || 0;
    const sp = spec || null;
    dur = sp ? (sp.end || full) : full;
    rate = sp && sp.dur > 0 ? dur / sp.dur : 1;
    vfxStart = sp ? (sp.vfxStart || 0) : 0;
    vfxEnd = sp ? (sp.vfxEnd || 0) : 0;
    vfxFired = false;
    peaks.length = 0;
    const pl = (data.meta[name] && data.meta[name].peaks) || [];
    for (const p of pl) peaks.push(p);
    peakIdx = 0;
    return true;
  }

  function enterEquip() { startClip('EquipLv2', ATTACK_SPEC.equip); }
  function startAttack(heavy = false) {
    if (heavy) { startClip('AttackAlt', ATTACK_SPEC.heavy); }
    else {
      const order = ['Attack1', 'Attack2', 'Attack3', 'Attack4'];
      startClip(order[comboIdx % order.length], ATTACK_SPEC.light); comboIdx = (comboIdx + 1) % order.length;
    }
    heat = 1;
  }
  function update(dt) {
    if (debug) {
      const c = data.clips[debug.name];
      if (c) applyClip(debug.name, c.duration * debug.u);
      if (debug.heat != null) heat = debug.heat; else heat = Math.max(0, heat - dt * 2.5);
      return;
    }
    if (mode !== 'idle') {
      const prevT = t;
      t += dt * rate;
      // 官方刀光与官方动作严格同帧：到官方剪辑的挥砍窗口起点才触发对应官方 Swipe
      if (!vfxFired && vfxStart > 0 && prevT < vfxStart && t >= vfxStart) {
        vfxFired = true;
        if (trailTrigger) trailTrigger(clipName === 'AttackAlt', CLIP_KIND[clipName] || 'light1');
      }
      const tt = Math.min(t, dur);
      applyClip(clipName, tt);
      // heat 由同一段官方挥砍窗口驱动：靠近命中段亮，远离衰减
      const mid = (vfxStart + vfxEnd) * 0.5;
      const half = Math.max(0.08, (vfxEnd - vfxStart) * 0.5 + 0.12);
      const target = vfxEnd > vfxStart ? Math.max(0, 1 - Math.abs(tt - mid) / half) : 0;
      heat = Math.max(heat * Math.max(0, 1 - dt * 2.2), target);
      if (t >= dur) { mode = 'idle'; clipName = 'idle'; t = 0; dur = 0; rate = 1; vfxStart = 0; vfxEnd = 0; vfxFired = false; applyClip('idle', 0); heat = 0; }
    } else {
      applyClip('idle', 0);
      heat = Math.max(0, heat - dt * 2.5);
    }
  }

  // 初始化直接落在官方待机末帧（所有官方剪辑收敛的同一姿态）
  applyClip('idle', 0);
  sc.updateMatrixWorld(true);

  function debugSet(name, u = 0.5, heatV = null) {
    if (name === 'idle') { debug = null; mode = 'idle'; clipName = 'idle'; t = 0; applyClip('idle', 0); return true; }
    if (!data.clips[name]) return false;
    debug = { name, u: clamp01(u) }; if (heatV != null) debug.heat = heatV;
    applyClip(name, data.clips[name].duration * debug.u);
    return true;
  }
  function debugClear() { debug = null; mode = 'idle'; clipName = 'idle'; t = 0; applyClip('idle', 0); }
  function debugSetCurl() {}

  return {
    update, startAttack, enterEquip, debugSet, debugClear, debugSetCurl,
    get mode() { return mode; }, get heat() { return heat; },
    get busy() { return mode !== 'idle' || !!debug; },
    get armOK() { return boundCount >= 95; },
    get clip() { return clipName; },
    get time() { return t; },
    get duration() { return dur; },
    get peaks() { return peaks.map((p) => p.time); },
    get weaponMount() { return weaponMount; },
    get boundCount() { return boundCount; },
    _loadNames: CLIP_NAMES,
  };
}

export const EXO_OFFICIAL_CLIPS = CLIP_NAMES;


// ───────────────────────── S16.83 官方 EX.O Edge 满级武器模型（Riot 13.11 客户端解包）─────────────────────────
// 来源：ShooterGame/Content/Equippables/Melee/Hologram/Models/EQ_Melee_Hologram_Lv2_Skelmesh.uasset
// 贴图：Melee_Hologram_DF/NM/MRS/AEM/AR/AR_OutlineMask、Melee_Hologram_AR_Line_01 等
const HOLO_GLB_URL = 'assets/weapons/official/Hologram_Lv2.glb';
const HOLO_TEX_BASE = 'assets/weapons/official/textures/Hologram/';
let _holoWeaponPromise = null;

function loadTex(loader, file, srgb = false) {
  return new Promise((res) => {
    loader.load(HOLO_TEX_BASE + file + '.png', (t) => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false; // glTF 的 UV 原点在左上
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      res(t);
    }, undefined, () => res(null));
  });
}

/** 加载官方 EX.O Edge Lv2 武器 GLB + 官方贴图，并按 Riot 材质参数重建材质（全息刀身/发光紫线/金属刀柄） */
export function loadOfficialHologramWeapon(envTex = null) {
  if (_holoWeaponPromise) return _holoWeaponPromise;
  _holoWeaponPromise = (async () => {
    const loader = new GLTFLoader();
    const [gltf, df, nm, mrs, aem, ar, arLines, arOutline, iridMask, iridBase] = await Promise.all([
      loader.loadAsync(HOLO_GLB_URL),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_DF', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_NM', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_MRS', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AEM', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR_Line_01', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR_OutlineMask', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_Iridescence_Mask_v3', false),
      loadTex(new THREE.TextureLoader(), 'Iridescence_Base_Hologram', false),
    ]);
    const root = gltf.scene;
    root.name = 'leiqie-exo-edge-official';

    // S16.99：材质严格按客户端解包的官方 MI 参数重建（不再手调深紫/自发光数值）：
    //  Melee_Hologram_MI.json：BlendMode 0 / AresFirstPerson，DF+NM+MRS+AEM，Iridescence Mask 0.2，
    //    UseDiffuseEmissive=true，Emissive Color #8C0073，Emissive Intensity 6.0。
    //  Melee_Hologram_Holographic_MI.json：BlendMode 2 TranslucentGreyTransmittance / Unlit / TwoSided，
    //    BaseBicolorD #3F00FF、GradientColor (1.67,0,10)、LineColor (3.47,0.2,10)、BrightEdge 白 300、
    //    ScanlineUV (1,320,2,2) / ScanlineColor 等。刀身改为 Unlit 半透明全息着色器。
    const bodyMat = new THREE.MeshPhysicalMaterial({
      name: 'Melee_Hologram_MI_Official', color: 0xffffff,
      map: df || null, normalMap: nm || null, roughnessMap: mrs || null,
      aoMap: aem || null, aoMapIntensity: 0.85,
      metalness: 0.86, roughness: 0.34,
      emissive: new THREE.Color(0x8c0073), emissiveMap: df || null, emissiveIntensity: 1.55,
      iridescence: iridMask ? 0.2 : 0.0, iridescenceMap: iridMask || null, iridescenceIOR: 1.3,
      iridescenceThicknessRange: [120, 380],
      clearcoat: 0.22, clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    });
    if (envTex) { bodyMat.envMap = envTex; bodyMat.envMapIntensity = 1.25; }
    if (iridBase) iridBase.dispose?.(); // 4px 渐变条仅用于官方 Iridescence 采样，Three 用 iridescenceIOR 近似

    // 官方 EmissiveLines_Purple：护手/柄部细线发光
    const linesMat = new THREE.MeshBasicMaterial({
      name: 'Hologram_Lines_Official', color: 0xf0b8ff, toneMapped: false,
      transparent: true, opacity: 0.96, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    // 官方 Holographic 全息刃：Unlit 半透明（NormalBlending 对应 TranslucentGreyTransmittance），
    // AR 面板底纹 + AR_Line_01 线路 + OutlineMask 亮刃缘 + 官方扫描线；沿刀身 +Y 由柄向刀尖扫描展开。
    const bladeMat = new THREE.ShaderMaterial({
      name: 'Melee_Hologram_Holographic_MI_Official',
      uniforms: {
        tAR: { value: ar || null }, tLine: { value: arLines || null }, tOutline: { value: arOutline || null },
        uTime: { value: 0 }, uReveal: { value: 1.2 }, uHeat: { value: 0 }, uAlpha: { value: 1.0 },
      },
      vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        varying vec2 vUv; varying vec3 vNW; varying vec3 vVW; varying float vY;
        void main() {
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          vUv = uv; vY = transformed.y;
          vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
          vNW = normalize(transformedNormal);
          vVW = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }`,
      fragmentShader: `
        uniform sampler2D tAR; uniform sampler2D tLine; uniform sampler2D tOutline;
        uniform float uTime; uniform float uReveal; uniform float uHeat; uniform float uAlpha;
        varying vec2 vUv; varying vec3 vNW; varying vec3 vVW; varying float vY;
        void main() {
          vec4 b = texture2D(tAR, vUv);
          vec4 ln = texture2D(tLine, vUv);
          float edge = texture2D(tOutline, vUv).r;
          // OutlineMask 只有 0.74 以上才是真正刃缘亮线（0.4~0.7 是面板灰阶，不能整个刷白）
          float edgeHi = smoothstep(0.74, 0.97, edge);
          float lum = max(max(b.r, b.g), b.b);

          // 官方 BaseBicolorD (#3F00FF) → AR 霓虹面板底纹；GradientColor 紫粉渐变
          vec3 baseCol = mix(vec3(0.10, 0.02, 0.95), b.rgb * 1.42, 0.72);
          // AR_Line_01 是打包通道（R 大面/描边，G 内部渐变形状，B=0），只用 G 做内部紫粉流光
          float gradMask = clamp(ln.g, 0.0, 1.0);
          baseCol += vec3(0.42, 0.10, 0.95) * gradMask * 0.38;
          // 官方 LineColor (3.466,0.2,10.0)：沿 AR 亮纹再叠一层霓虹紫线
          float neon = smoothstep(0.45, 0.90, lum) * (1.0 - smoothstep(0.55, 0.85, edge));
          baseCol += vec3(0.85, 0.16, 1.0) * neon * 0.50;

          // 官方 ScanlineUV (1,320,2,2)、Scanline Rotation 0.25、Scanline Intensity 0.3
          float sc = 0.5 + 0.5 * sin((vUv.y * 320.0 + vUv.x * 1.0) * 6.2831853 + uTime * 1.6);
          float scan = mix(1.0, 0.78 + 0.22 * sc, 0.30);

          // 菲涅尔边缘：内缘亮紫、外缘粉白（对应官方 GradientColor / Bright Edge）
          float ndv = abs(dot(normalize(vNW), normalize(vVW)));
          float rim = pow(1.0 - ndv, 2.4);
          float rimHot = pow(1.0 - ndv, 4.8);
          vec3 col = baseCol * (0.86 + rim * 0.80) * scan;
          col += vec3(1.0, 0.78, 1.0) * edgeHi * (1.05 + rim * 0.50);
          col += vec3(0.55, 0.16, 1.0) * rimHot * 0.85;
          // 挥砍热区：整体推亮并转粉白（官方展示片一闪），但保留内部纹路
          vec3 hotCol = mix(col, vec3(1.0, 0.82, 1.0) * 1.18, 0.42);
          col = mix(col, hotCol, clamp(uHeat, 0.0, 1.0));

          float alpha = clamp(0.54 + lum * 0.26 + edgeHi * 0.36 + rim * 0.18, 0.0, 0.96) * uAlpha;
          // 切刀 EquipLv2：沿刀身局部 +Y 从护手向刀尖扫描展开（0 → 1.2），不做模型缩放
          float rv = mix(0.02, 1.32, clamp(uReveal, 0.0, 1.0));
          float on = 1.0 - smoothstep(rv - 0.10, rv, vY);
          float front = smoothstep(rv - 0.10, rv - 0.02, vY) * (1.0 - smoothstep(rv - 0.02, rv + 0.05, vY));
          if (on < 0.01) discard;
          alpha *= on;
          col += vec3(1.0, 0.62, 1.0) * front * 2.2;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.NormalBlending, toneMapped: false,
    });

    const bladeMeshes = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mname = (o.material && o.material.name) || '';
      o.frustumCulled = false;
      if (/Holographic/i.test(mname)) {
        o.material = bladeMat; o.renderOrder = 15; bladeMeshes.push(o);
      } else if (/EmissiveLines/i.test(mname)) {
        o.material = linesMat; o.renderOrder = 16; bladeMeshes.push(o);
      } else {
        o.material = bodyMat; o.renderOrder = 14;
      }
      o.castShadow = false; o.receiveShadow = false;
    });

    root.userData.energy = {
      mats: [
        { mat: linesMat, base: 0.96 },
      ],
      bladeMat, linesMat,
      baseEmissive: 1.55,
      baseEmissiveColor: new THREE.Color(0x8c0073),
      hotEmissiveColor: new THREE.Color(0xff8cf5),
      baseLinesColor: new THREE.Color(0xf0b8ff),
      hotLinesColor: new THREE.Color(0xffffff),
      group: root,
      official: true,
    };
    root.userData.isOfficialHologram = true;
    return root;
  })();
  _holoWeaponPromise.catch(() => { _holoWeaponPromise = null; });
  return _holoWeaponPromise;
}
