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
    const [gltf, df, nm, mrs, aem, ar, arLines, arOutline] = await Promise.all([
      loader.loadAsync(HOLO_GLB_URL),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_DF', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_NM', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_MRS', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AEM', false),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR_Line_01', true),
      loadTex(new THREE.TextureLoader(), 'Melee_Hologram_AR_OutlineMask', false),
    ]);
    const root = gltf.scene;
    root.name = 'leiqie-exo-edge-official';
    // 官方材质（名称来自 GLB）：
    //  Melee_Hologram_MI = 金属刀柄/护手（DF/NM/MRS/AEM）
    //  Hologram_EmissiveLines_Purple_MI = 紫色自发光纹路
    //  Melee_Hologram_Holographic_MI = 半透明全息能量刀身（AR + OutlineMask + 扫描线，BlendMode=TranslucentGreyTransmittance / Unlit）
    const bodyMat = new THREE.MeshStandardMaterial({
      name: 'Hologram_Body_Official', color: 0xffffff,
      map: df || null, normalMap: nm || null,
      metalness: 0.82, roughness: 0.30,
      emissive: new THREE.Color(0x16062e), emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    if (mrs) { bodyMat.roughnessMap = mrs; bodyMat.metalnessMap = null; }
    if (aem) { bodyMat.aoMap = aem; bodyMat.aoMapIntensity = 0.7; }
    if (envTex) { bodyMat.envMap = envTex; bodyMat.envMapIntensity = 1.4; }

    // 官方 Hologram_EmissiveLines_Purple_MI：EmissiveColor_A #76167F / B #6B50A4
    const linesMat = new THREE.MeshBasicMaterial({
      name: 'Hologram_Lines_Official', color: 0xe0a6ff, toneMapped: false,
      transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    // 官方 Melee_Hologram_Holographic_MI：BlendMode 2（TranslucentGreyTransmittance）
    // 官方展示片里满级刀身是「深紫实体金属刃 + 紫色全息内纹 + 亮紫刃缘」，不是整片透明发光。
    // 底刃：深紫金属 PBR + 官方 AR 贴图做自发光纹路；叠层：AR_OutlineMask 做亮紫刃缘泛光。
    const bladeMat = new THREE.MeshStandardMaterial({
      name: 'Hologram_Blade_Official', color: 0xbfa0ff,
      map: ar || null,
      metalness: 0.30, roughness: 0.34,
      emissive: new THREE.Color(0xb44dff), emissiveMap: ar || null, emissiveIntensity: 3.2,
      side: THREE.DoubleSide,
    });
    if (envTex) { bladeMat.envMap = envTex; bladeMat.envMapIntensity = 1.5; }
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
        { mat: linesMat, base: 0.92 },
      ],
      // S16.86：官方展示片挥砍瞬间刀身爆亮粉白（EmissiveLines/Blade 叠加强闪光），运行时由 official-fp 按官方动作热区驱动
      bladeMat, linesMat,
      baseEmissive: 3.2,
      baseEmissiveColor: new THREE.Color(0xb44dff),
      hotEmissiveColor: new THREE.Color(0xff8cf5),
      baseLinesColor: new THREE.Color(0xe0a6ff),
      hotLinesColor: new THREE.Color(0xffe6ff),
      group: root,
      official: true,
    };
    root.userData.isOfficialHologram = true;
    return root;
  })();
  _holoWeaponPromise.catch(() => { _holoWeaponPromise = null; });
  return _holoWeaponPromise;
}
