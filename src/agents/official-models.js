// S16.70：30 名特工官方第三人称模型 + 官方共享 locomotion 动画包全量接入
// 资源来源（粉丝工程，非官方分发）：github.com/B-Eddie/valorstrike
//   · assets/agents/models/<agent>.glb：30 名特工官方 TP 网格/PBR 贴图/完整骨架（含 R_WeaponPoint 挂点）
//   · assets/agents/models/locomotion.json + locomotion.bin：30 名特工共享的 19 条重定向动作
//     （Idle/Walk/Jog/Crouch/Jump/Death/Fixing_Kneeling/Pistol_Aim/Pistol_Shoot/Pistol_Reload 等）
// 旧 S16.67 只有 jett/phoenix/sage/sova 4 个模型且仅自带一条待机动画；现全部特工走官方骨架 + 动作状态机，
// 程序化模型仅作为资源加载失败时的兜底。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { buildGun } from './agent-model.js?v=a0f94f79';

// 目标身高（米）：用于按官方模型绑定盒自动换算比例，替代旧版写死的 4 个 scale
const TARGET_HEIGHT = {
  astra: 1.82, breach: 1.90, brimstone: 1.88, chamber: 1.82, clove: 1.72,
  cypher: 1.80, deadlock: 1.80, fade: 1.80, gekko: 1.78, harbor: 1.84,
  hush: 1.78, iso: 1.80, jett: 1.76, killjoy: 1.70, ko: 1.86,
  miks: 1.76, neon: 1.74, omen: 1.88, phoenix: 1.83, raze: 1.75,
  reyna: 1.78, sage: 1.78, skye: 1.80, sova: 1.85, tejo: 1.84,
  veto: 1.82, viper: 1.78, vyse: 1.78, waylay: 1.78, yoru: 1.82,
};

// 30 名特工的官方 GLB（项目 id → 文件名；KAY/O 项目 id 为 ko，模型文件为 kayo.glb）
const MODELS = {
  astra: { file: 'astra.glb' }, breach: { file: 'breach.glb' }, brimstone: { file: 'brimstone.glb' },
  chamber: { file: 'chamber.glb' }, clove: { file: 'clove.glb' }, cypher: { file: 'cypher.glb' },
  deadlock: { file: 'deadlock.glb' }, fade: { file: 'fade.glb' }, gekko: { file: 'gekko.glb' },
  harbor: { file: 'harbor.glb' }, hush: { file: 'hush.glb' }, iso: { file: 'iso.glb' },
  jett: { file: 'jett.glb' }, killjoy: { file: 'killjoy.glb' }, ko: { file: 'kayo.glb' },
  miks: { file: 'miks.glb' }, neon: { file: 'neon.glb' }, omen: { file: 'omen.glb' },
  phoenix: { file: 'phoenix.glb' }, raze: { file: 'raze.glb' }, reyna: { file: 'reyna.glb' },
  sage: { file: 'sage.glb' }, skye: { file: 'skye.glb' }, sova: { file: 'sova.glb' },
  tejo: { file: 'tejo.glb' }, veto: { file: 'veto.glb' }, viper: { file: 'viper.glb' },
  vyse: { file: 'vyse.glb' }, waylay: { file: 'waylay.glb' }, yoru: { file: 'yoru.glb' },
};

const MODEL_BASE = new URL('../../assets/agents/models/', import.meta.url).href;
const cache = new Map();
const queue = [];
let running = 0;
const MAX_CONCURRENT = 3; // 加载界面期间最多 3 个 GLB 并行解析，兼顾速度与主线程流畅

function pumpQueue() {
  while (running < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    running++;
    new GLTFLoader().loadAsync(job.url).then(job.resolve, job.reject).finally(() => {
      running--;
      pumpQueue();
    });
  }
}

function loadGltf(agentId) {
  const def = MODELS[agentId];
  if (!def) return Promise.resolve(null);
  if (!cache.has(agentId)) {
    const url = MODEL_BASE + def.file;
    const p = new Promise((resolve, reject) => {
      queue.push({ url, resolve, reject });
      pumpQueue();
    }).catch(e => {
      console.warn('[official-model] 加载失败，继续用程序化模型：', agentId, e);
      cache.delete(agentId);
      return null;
    });
    cache.set(agentId, p);
  }
  return cache.get(agentId);
}

// 共享 locomotion 包（JSON 表 + Float32 轨迹），全局只加载一次
let locoPromise = null;
function loadLocoPack() {
  if (!locoPromise) {
    locoPromise = Promise.all([
      fetch(MODEL_BASE + 'locomotion.json').then(r => { if (!r.ok) throw new Error('locomotion.json HTTP ' + r.status); return r.json(); }),
      fetch(MODEL_BASE + 'locomotion.bin').then(r => { if (!r.ok) throw new Error('locomotion.bin HTTP ' + r.status); return r.arrayBuffer(); }),
    ]).then(([h, bin]) => ({ h, f: new Float32Array(bin) })).catch(e => {
      console.warn('[official-model] locomotion 包加载失败：', e);
      locoPromise = null;
      return null;
    });
  }
  return locoPromise;
}

// S16.77：官方 Rocklan TP_Core 移动动作子集（idle / 8 向 walk·run·crouchWalk / jump / fall / land）
// 来源：valorstrike models/valorant/movement（原包 Rocklan，动作名 TP_Core_*_LB），已由 tools/extract-rocklan.mjs 抽取压缩
let rockPromise = null;
function loadRocklanPack() {
  if (!rockPromise) {
    rockPromise = Promise.all([
      fetch(MODEL_BASE + 'rocklan.json').then(r => { if (!r.ok) throw new Error('rocklan.json HTTP ' + r.status); return r.json(); }),
      fetch(MODEL_BASE + 'rocklan.bin').then(r => { if (!r.ok) throw new Error('rocklan.bin HTTP ' + r.status); return r.arrayBuffer(); }),
    ]).then(([h, bin]) => ({ h, f: new Float32Array(bin) })).catch(e => {
      console.warn('[official-model] Rocklan 官方移动动作包加载失败，回退旧 locomotion：', e);
      rockPromise = null;
      return null;
    });
  }
  return rockPromise;
}

// S16.78：镭切 EX.O Edge 第三人称挥刀 —— 官方 FP_Melee.glb 手臂骨骼（同源 L/R_Clavicle·Shoulder·Elbow·Hand）
// 以静置姿态增量方式重定向到 TP 骨架；tools/extract-melee-tp.py 离线烘焙，运行时仅 36KB JSON、零 GLB 解析。
let meleePromise = null;
function loadMeleePack() {
  if (!meleePromise) {
    meleePromise = fetch(MODEL_BASE + 'melee_tp.json?v=s1680').then(r => { if (!r.ok) throw new Error('melee_tp.json HTTP ' + r.status); return r.json(); }).catch(e => {
      console.warn('[official-model] 近战重定向动作包加载失败：', e);
      meleePromise = null;
      return null;
    });
  }
  return meleePromise;
}

// 按特工缓存 19 条 AnimationClip（同一特工的多名角色共享同一份轨道数据，只为各自实例新建 AnimationMixer）
const clipCache = new Map();
function buildClips(pack, slug, root) {
  if (clipCache.has(slug)) return clipCache.get(slug);
  const H = pack.h, F = pack.f, A = H.agents[slug];
  if (!A) return null;
  const Q = THREE.Quaternion, nodes = {}, idx = {};
  root.traverse(o => { if (o.name && !(o.name in nodes)) nodes[o.name] = o; });
  H.bones.forEach((b, k) => { idx[b] = k; if (!nodes[b]) throw new Error(slug + ' 骨骼缺失: ' + b); });
  const info = H.bones.map((b, k) => {
    const o = nodes[b], rest = new Q(); let p = o.parent; const chain = [];
    while (p && p !== root && !(p.name in idx && nodes[p.name] === p)) { chain.unshift(p); p = p.parent; }
    chain.forEach(c => rest.multiply(c.quaternion));
    let depth = 0; for (let q = o.parent; q && q !== root; q = q.parent) depth++;
    return {
      k, anc: p && p !== root ? idx[p.name] : -1, rest, depth,
      off: slug === 'gekko' ? new Q() : new Q().fromArray(A.offset[k]),
    };
  }).sort((x, y) => x.depth - y.depth);
  const W = H.bones.map(() => new Q()), pw = new Q(), loc = new Q(), I = new Q();
  const clips = H.clips.map((c, ci) => {
    const n = c.frames, times = F.slice(c.times, c.times + n), vals = H.bones.map(() => new Float32Array(n * 4));
    for (let f = 0; f < n; f++) {
      for (const b of info) {
        const o = c.world + (b.k * n + f) * 4;
        W[b.k].set(F[o], F[o + 1], F[o + 2], F[o + 3]).multiply(b.off);
        pw.copy(b.anc >= 0 ? W[b.anc] : I).multiply(b.rest);
        loc.copy(pw).invert().multiply(W[b.k]).normalize();
        loc.toArray(vals[b.k], f * 4);
      }
    }
    const pBase = A.pelvis[ci] || 0;
    const tracks = A.order.map((name) => {
      const bone = name.slice(0, name.lastIndexOf('.'));
      if (/\.position$/.test(name)) return new THREE.VectorKeyframeTrack(name, times, F.slice(pBase, pBase + n * 3));
      return new THREE.QuaternionKeyframeTrack(name, times, vals[idx[bone]]);
    });
    return new THREE.AnimationClip(c.name, c.duration, tracks);
  });
  clipCache.set(slug, clips);
  return clips;
}

const rockClipCache = new Map();
function buildRockClips(pack, slug, root) {
  if (!pack || !pack.h || !pack.h.agents) return null;
  const key = 'rock:' + slug;
  if (rockClipCache.has(key)) return rockClipCache.get(key);
  const row = pack.h.agents[slug] || pack.h.agents[slug === 'kayo' ? 'kayo' : slug];
  if (!row) return null;
  const nodes = new Set(); root.traverse(o => { if (o.name) nodes.add(o.name); });
  const F = pack.f, out = {};
  for (const c of row) {
    const tracks = [];
    for (const t of c.tr) {
      const dot = t.n.lastIndexOf('.'); const bone = dot > 0 ? t.n.slice(0, dot) : t.n;
      if (!nodes.has(bone)) continue;
      const times = F.slice(t.to, t.to + t.c);
      const size = t.t === 'q' ? 4 : 3;
      const vals = F.slice(t.vo, t.vo + t.c * size);
      tracks.push(t.t === 'q' ? new THREE.QuaternionKeyframeTrack(t.n, times, vals) : new THREE.VectorKeyframeTrack(t.n, times, vals));
    }
    if (!tracks.length) continue;
    out[c.n] = { clip: new THREE.AnimationClip('Rocklan_' + slug + '_' + c.n, c.d, tracks), stance: c.ss || 0 };
  }
  rockClipCache.set(key, out);
  return out;
}

export function supportsOfficialModel(agentId) { return !!MODELS[agentId]; }

/**
 * 预加载官方模型（ids 默认全部 30 名；对局内只传本局 10 名，避免一次下载 57MB / 解析 30 个 GLB）
 */
export function preloadOfficialModels(ids) {
  const list = (ids && ids.length ? ids : Object.keys(MODELS)).filter(id => MODELS[id]);
  if (!list.length) return Promise.resolve([]);
  const loco = loadLocoPack(), rock = loadRocklanPack();
  return Promise.all(list.map(id => loadGltf(id).catch(() => null))).then(arr => Promise.all([arr, loco, rock]));
}

/**
 * 创建官方模型实例（异步）。返回的 handle 结构与 v3 的 avatar 局部接口对齐，由 v3 挂到同一个 root 上驱动。
 */
export async function loadOfficialAvatar(agentId, opts = {}) {
  const def = MODELS[agentId];
  if (!def) return null;
  const gltf = await loadGltf(agentId);
  if (!gltf) return null;
  const [pack, rockPack, meleePack] = await Promise.all([loadLocoPack(), loadRocklanPack(), loadMeleePack()]);

  const model = skeletonClone(gltf.scene);
  const mats = [];
  let weaponBone = null, handBone = null, pelvisBone = null, spineBone = null, masterWeaponAim = null;
  const armBones = {};
  model.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      // 官方蒙皮网格不投影（省掉每帧 8 万+ 蒙皮三角面 shadow pass）；关闭视锥剔除避免动画大位移时整只角色消失
      o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false;
      const geo = o.geometry;
      if (geo && !geo.userData._boundsExpanded) {
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        if (geo.boundingSphere) geo.boundingSphere.radius *= 1.35;
        geo.userData._boundsExpanded = true;
      }
      if (o.material) {
        const m = o.material.clone();
        if (opts.env) { m.envMap = opts.env; m.envMapIntensity = 0.75; }
        m.needsUpdate = true;
        m.userData.baseEmissive = m.emissive ? m.emissive.clone() : null;
        m.userData.baseEmissiveIntensity = m.emissiveIntensity ?? 1;
        o.material = m;
        mats.push(m);
      }
    }
    if (o.isBone) {
      if (!weaponBone && /^R_WeaponPoint(?:_\d+)?$/.test(o.name)) weaponBone = o;
      if (!handBone && o.name === 'R_Hand') handBone = o;
      if (!pelvisBone && o.name === 'Pelvis') pelvisBone = o;
      if (!spineBone && o.name === 'Spine1') spineBone = o;
      if (!masterWeaponAim && o.name === 'MasterWeaponAim') masterWeaponAim = o;
      // S16.78：记录 TP 手臂骨骼的静置局部旋转，供官方 FP_Melee 增量重定向
      if (!armBones[o.name] && /^(L|R)_(Clavicle|Shoulder|Elbow|Elbow_Ndl|Hand)$/.test(o.name)) armBones[o.name] = { node: o, rest: o.quaternion.clone() };
    }
  });
  // S16.77：MasterWeaponAim 原本挂在静态 Splitter 下，重定向/官方动作只动 Pelvis，导致捷风苦无/贤者腰间挂件在尸体倒下时浮空；
  // 改挂到 Pelvis 下（保持原始世界变换），挂件随骨盆一起运动、倒地时贴回身体。
  if (pelvisBone && masterWeaponAim && masterWeaponAim.parent !== pelvisBone) {
    try { model.updateMatrixWorld(true); pelvisBone.attach(masterWeaponAim); } catch (e) { /* ignore */ }
  }
  // S16.70 实测：R_WeaponPoint 在新骨架里离手掌偏移过大（枪会浮在角色身旁），优先挂 R_Hand 手腕，由每帧世界朝向对齐保持枪口指向
  if (handBone) weaponBone = handBone;

  // 按绑定盒自动换算比例（30 个模型绑定身高 2.08~2.14m 不等，不能再用写死 scale）
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const boundH = Math.max(0.2, box.max.y - box.min.y);
  const targetH = TARGET_HEIGHT[agentId] || 1.8;
  const scale = targetH / boundH;
  const baseY = -box.min.y * scale;

  // wrap：root 的子节点，负责朝向翻转（官方模型面朝 +Z，游戏角色前进方向是 -Z）与比例
  const wrap = new THREE.Group();
  wrap.name = 'official-' + agentId;
  wrap.rotation.y = Math.PI;
  wrap.scale.setScalar(scale);
  wrap.position.y = baseY;
  wrap.add(model);

  // 手部挂点挂第三人称枪模（模型本身不带枪）
  const gunHolder = new THREE.Group();
  gunHolder.name = 'official-gun-holder';
  let gunMesh = null;
  const state = { weaponId: 'classic' };
  let holderReady = false;

  function setWeapon(weaponId) {
    if (!weaponBone) return;
    state.weaponId = weaponId || 'classic';
    if (gunMesh) gunHolder.remove(gunMesh); // 枪模共享缓存，不 dispose
    gunMesh = buildGun(state.weaponId);
    // holder 每帧对齐世界朝向（枪管 -Z 指向角色前方），子网格只做尺寸与握持点补偿
    gunMesh.scale.setScalar(0.92 / scale);
    gunMesh.rotation.set(0, 0, 0);
    gunMesh.position.set(0, 0.055, 0.0);
    gunHolder.add(gunMesh);
    if (!holderReady) {
      weaponBone.add(gunHolder);
      holderReady = true;
    }
  }

  // ───── S16.77 官方动作：下半身用 Rocklan 官方 TP_Core（8 向跑/走/蹲走、跳落），上半身保留官方骨架持枪层 ─────
  let clips = null;
  try { if (pack) clips = buildClips(pack, agentId === 'ko' ? 'kayo' : agentId, model); }
  catch (e) { console.warn('[official-model] 动画解码失败，使用静态官方模型：', agentId, e); }
  let rockClips = null;
  try { if (rockPack) rockClips = buildRockClips(rockPack, agentId === 'ko' ? 'kayo' : agentId, model); }
  catch (e) { console.warn('[official-model] Rocklan 官方移动动作解码失败：', agentId, e); }
  const mixer = clips ? new THREE.AnimationMixer(model) : null;
  const actions = {};
  const ubActions = {};
  const rockActions = {}, rockStance = {};
  // 骨盆/双腿/Spine1 交给 Rocklan 官方下半身；Spine2 以上 + 双臂/头/手由官方骨架上半身层驱动，绝不拉伸腿骨
  const LOWER_BONE = new Set(['Pelvis', 'Spine1', 'L_Hip', 'L_Knee', 'L_Foot', 'L_Toe', 'R_Hip', 'R_Knee', 'R_Foot', 'R_Toe']);
  const LOOP_ONCE = new Set(['Death01', 'Death02', 'Pistol_Shoot', 'Hit_Chest', 'Hit_Head', 'OverhandThrow', 'Spell_Simple_Shoot']);
  if (mixer && clips) {
    for (const clip of clips) {
      if (!clip || !clip.name) continue;
      const a = mixer.clipAction(clip);
      if (LOOP_ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      else a.setLoop(THREE.LoopRepeat, Infinity);
      actions[clip.name] = a;
    }
    for (const clip of clips) {
      if (!clip || !clip.name) continue;
      const tr = clip.tracks.filter(t => { const bone = t.name.split('.')[0]; return !LOWER_BONE.has(bone); });
      if (!tr.length) continue;
      const ua = mixer.clipAction(new THREE.AnimationClip(clip.name + '_UB', clip.duration, tr));
      ua.setLoop(THREE.LoopRepeat, Infinity);
      ubActions[clip.name] = ua;
    }
  }
  if (mixer && rockClips) {
    for (const [name, rec] of Object.entries(rockClips)) {
      const a = mixer.clipAction(rec.clip);
      a.setLoop(THREE.LoopRepeat, Infinity);
      rockActions[name] = a; rockStance[name] = rec.stance || 0;
    }
  }
  const hasRock = !!(mixer && rockActions.idle && ubActions.Pistol_Aim_Neutral);
  // S16.77：勇士骨架里 Spine1 与 Pelvis 是 Splitter 下的同级骨（Pelvis 只管腿，Spine1 管上半身）。
  // 动作包只有 Pelvis.position 位移轨，导致倒地/下蹲/跑动时骨盆与腿下移、上半身却停站立高度（尸体会断成两截）。
  // 这里每帧把 Spine1.position 同步到 Pelvis.position + 固定偏移，旋转仍各用各的动作轨，全身保证连在一起。
  const restSpineDelta = (pelvisBone && spineBone) ? spineBone.position.clone().sub(pelvisBone.position) : null;
  const _spOff = new THREE.Vector3();
  function syncSpineToPelvis() {
    if (!restSpineDelta || !pelvisBone || !spineBone) return;
    _spOff.copy(restSpineDelta).applyQuaternion(pelvisBone.quaternion).add(pelvisBone.position);
    spineBone.position.copy(_spOff);
  }

  let mode = 'full';                 // 'full'（全身一次性/死亡/下包）或 'layer'（官方下半身 + 上半身持枪）
  let curFullAct = null, curFullName = '';
  let curUbAct = null, curUbName = '';
  let curLowAct = null, curLowName = '';
  let upperLockT = 0, upperLockName = '';
  let dead = false, wasFiring = false, wasReloading = false;

  // ───── S16.78 官方 FP_Melee → TP 手臂重定向（第三人称挥刀）─────
  let meleeT = 99, meleeDur = 0, meleeClip = null, meleeComboShown = -1;
  const _mqA = new THREE.Quaternion(), _mqB = new THREE.Quaternion(), _mqD = new THREE.Quaternion();
  function playMelee(heavy = false, combo = 0) {
    if (!meleePack || !meleePack.clips) return false;
    const name = heavy ? 'Alt' : ('Attack' + (1 + (Math.max(0, combo | 0) % 3)));
    const c = meleePack.clips[name] || meleePack.clips.Attack1;
    if (!c) return false;
    // S16.80：与官方 FP_Melee 有效挥刀窗口一致（Attack2 是两段旋斩 0.56s，重击 Alt 抬刀+下劈 0.44s）
    const MELEE_DUR = { Attack1: 0.35, Attack2: 0.56, Attack3: 0.35, Attack4: 0.35, Attack5: 0.35, Alt: 0.44 };
    meleeClip = c; meleeDur = MELEE_DUR[name] || (heavy ? 0.44 : 0.35); meleeT = 0; meleeComboShown = combo | 0;
    // 确保上半身先切到官方 Sword_Idle（刀持握姿态），避免枪械持握姿势叠挥刀
    if (hasRock && state.weaponId === 'knife' && ubActions.Sword_Idle && mode === 'layer' && curUbAct !== ubActions.Sword_Idle) {
      playLayer('Sword_Idle', curLowName || 'idle', curLowAct ? curLowAct.getEffectiveTimeScale() : 1, 0.08);
    }
    return true;
  }
  // 调试/验收：把官方重定向挥刀定格到归一化时刻 u（0~1），便于逐帧检查姿态
  function poseMelee(heavy = false, combo = 0, u = 0) {
    if (!playMelee(heavy, combo)) return false;
    const name = heavy ? 'Alt' : ('Attack' + (1 + (Math.max(0, combo | 0) % 3)));
    const c = meleePack.clips[name] || meleePack.clips.Attack1;
    if (!c) return false;
    meleeClip = c; meleeDur = 10; meleeT = Math.max(0, Math.min(0.999, Number(u) || 0)) * 10;
    applyMeleePose();
    return true;
  }
  function applyMeleePose() {
    if (!meleeClip || !meleePack || !meleePack.bones) return;
    const K = meleePack.keys || 20;
    const u = Math.max(0, Math.min(0.9999, meleeT / Math.max(0.001, meleeDur)));
    const fi = u * (K - 1), i0 = Math.floor(fi), i1 = Math.min(K - 1, i0 + 1), fr = fi - i0;
    for (const b of meleePack.bones) {
      const rec = armBones[b], arr = meleeClip.data[b];
      if (!rec || !arr) continue;
      const o0 = i0 * 4, o1 = i1 * 4;
      _mqA.set(arr[o0], arr[o0 + 1], arr[o0 + 2], arr[o0 + 3]);
      _mqB.set(arr[o1], arr[o1 + 1], arr[o1 + 2], arr[o1 + 3]);
      _mqD.copy(_mqA).slerp(_mqB, fr).normalize();
      rec.node.quaternion.copy(rec.rest).multiply(_mqD);
    }
  }

  function fadeOutAct(a, fade) { if (a && a.isRunning()) a.fadeOut(fade); }

  function playFull(name, { fade = 0.12, once = false, ts = 1, force = false } = {}) {
    const a = actions[name]; if (!a) return false;
    if (!force && mode === 'full' && curFullAct === a) { a.setEffectiveTimeScale(ts); return true; }
    const prevFull = (mode === 'full' && curFullAct && curFullAct !== a) ? curFullAct : null;
    if (mode === 'layer') { fadeOutAct(curUbAct, fade); fadeOutAct(curLowAct, fade); }
    if (curFullAct && curFullAct !== a && mode === 'full' && curFullAct !== prevFull) fadeOutAct(curFullAct, fade);
    curUbAct = null; curUbName = ''; curLowAct = null; curLowName = '';
    upperLockT = 0; upperLockName = '';
    a.stopFading();
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.enabled = true;
    a.setEffectiveTimeScale(ts);
    a.setEffectiveWeight(1);
    a.play();
    if (prevFull && prevFull.isRunning()) a.crossFadeFrom(prevFull, fade, false);
    mode = 'full'; curFullAct = a; curFullName = name;
    return true;
  }

  function playLayer(ubName, lowName, lowTS = 1, fade = 0.16) {
    const ubA = ubActions[ubName], lowA = rockActions[lowName];
    if (!ubA || !lowA) return false;
    if (mode !== 'layer') {
      if (curFullAct) { fadeOutAct(curFullAct, fade); curFullAct = null; curFullName = ''; }
      curUbAct = null; curUbName = ''; curLowAct = null; curLowName = '';
      mode = 'layer';
    }
    if (curUbAct !== ubA) {
      const prev = curUbAct;
      ubA.stopFading(); ubA.reset(); ubA.enabled = true;
      ubA.setLoop(THREE.LoopRepeat, Infinity); ubA.clampWhenFinished = false;
      ubA.setEffectiveTimeScale(1); ubA.setEffectiveWeight(1); ubA.play();
      if (prev && prev.isRunning()) ubA.crossFadeFrom(prev, fade, false);
      curUbAct = ubA; curUbName = ubName;
    } else if (curUbName !== ubName) curUbName = ubName;
    if (curLowAct !== lowA) {
      const prev = curLowAct;
      lowA.stopFading(); lowA.reset(); lowA.enabled = true;
      lowA.setLoop(THREE.LoopRepeat, Infinity); lowA.clampWhenFinished = false;
      lowA.setEffectiveTimeScale(lowTS || 1); lowA.setEffectiveWeight(1); lowA.play();
      if (prev && prev.isRunning()) lowA.crossFadeFrom(prev, fade, false);
      curLowAct = lowA; curLowName = lowName;
    } else {
      lowA.setEffectiveTimeScale(lowTS || 1);
    }
    return true;
  }

  function playUpperOnce(name, dur, ts = 1, fade = 0.05) {
    const ua = ubActions[name]; if (!ua || mode !== 'layer') return false;
    const prev = curUbAct;
    ua.stopFading(); ua.reset(); ua.enabled = true;
    ua.setLoop(THREE.LoopOnce, 1); ua.clampWhenFinished = true;
    ua.setEffectiveTimeScale(ts); ua.setEffectiveWeight(1); ua.play();
    if (prev && prev !== ua && prev.isRunning()) ua.crossFadeFrom(prev, fade, false);
    curUbAct = ua; curUbName = name + '*';
    upperLockT = dur; upperLockName = name;
    return true;
  }

  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function dirFromVel(o) {
    const vx = o.vx || 0, vz = o.vz || 0;
    if (Math.hypot(vx, vz) < 0.08) return 'N';
    const yaw = o.yaw || 0;
    const f = -Math.sin(yaw) * vx - Math.cos(yaw) * vz;   // 前后分量
    const side = Math.cos(yaw) * vx - Math.sin(yaw) * vz; // 右方向分量
    const a = (Math.atan2(-side, f) / (Math.PI / 4) + 8) % 8;
    return DIRS[Math.round(a) % 8];
  }
  function stanceTS(lowName, moveSpeed) {
    const st = rockStance[lowName] || 0;
    if (!st) return 1;
    return THREE.MathUtils.clamp((moveSpeed || 5.4) / st, 0.55, 1.85);
  }

  function startDeath(variant = 0) {
    const want = variant === 2 ? 'Death02' : 'Death01';
    const d1 = actions[want] ? want : (actions['Death01'] ? 'Death01' : (actions['Death02'] ? 'Death02' : null));
    if (!d1) return;
    playFull(d1, { once: true, ts: 1.5, fade: 0.10, force: true });
  }

  function pickLower(o, speed, crouch) {
    const dir = dirFromVel(o);
    if (o.air) {
      const name = (o.vy || 0) > 0.5 ? 'jump' : 'fall';
      return { name, ts: 1 };
    }
    if (crouch > 0.55) {
      if (speed > 0.08) { const n = 'crouchWalk' + dir; return { name: n, ts: stanceTS(n, o.moveSpeed) }; }
      return { name: 'crouch', ts: 1 };
    }
    if (speed > 0.08) {
      const gait = speed > 0.42 ? 'run' : 'walk';
      const n = gait + dir;
      return { name: n, ts: stanceTS(n, o.moveSpeed) };
    }
    return { name: 'idle', ts: 1 };
  }

  // 无 Rocklan 包时的旧全身上半身兜底选择
  function legacySelect(o, speed, crouch) {
    if (o.planting || o.defusing) { playFull(actions.Fixing_Kneeling ? 'Fixing_Kneeling' : 'Idle_Loop', { ts: 0.85, fade: 0.14 }); return; }
    let target = 'Idle_Loop', ts = 1;
    if (crouch > 0.55) { target = speed > 0.12 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop'; ts = speed > 0.12 ? 1.15 : 1.0; }
    else if (speed > 0.72) { target = 'Jog_Fwd_Loop'; ts = 1.04; }
    else if (speed > 0.08) { target = 'Walk_Loop'; ts = 0.95 + speed * 0.55; }
    else if (o.aiming) { target = 'Pistol_Aim_Neutral'; ts = 1.0; }
    if (!actions[target]) target = actions.Idle_Loop ? 'Idle_Loop' : null;
    if (target) playFull(target, { ts, fade: 0.16 });
  }

  function selectLayer(o, speed, crouch) {
    if (o.planting || o.defusing) {
      if (!(mode === 'full' && curFullName === 'Fixing_Kneeling')) playFull(actions.Fixing_Kneeling ? 'Fixing_Kneeling' : 'Idle_Loop', { ts: 0.85, fade: 0.14 });
      return;
    }
    const low = pickLower(o, speed, crouch);
    let ubName = curUbName;
    if (upperLockT <= 0) {
      ubName = (state.weaponId === 'knife' && ubActions.Sword_Idle) ? 'Sword_Idle' : 'Pistol_Aim_Neutral';
      if (!ubActions[ubName]) ubName = 'Idle_Loop';
    }
    const ok = playLayer(ubName, low.name, low.ts, 0.16);
    if (!ok) legacySelect(o, speed, crouch);
  }

  // 初始站姿
  if (actions['Idle_Loop']) playFull('Idle_Loop', { fade: 0, force: true });
  else if (clips && clips[0] && mixer) { const a = mixer.clipAction(clips[0]); a.play(); curFullAct = a; curFullName = clips[0].name; }
  if (mixer) { mixer.update(0); syncSpineToPelvis(); }

  let wasFlashing = false;
  let mixAcc = 0;
  const _qBone = new THREE.Quaternion(), _qDes = new THREE.Quaternion(), _eDes = new THREE.Euler();

  function update(dt, o = {}) {
    const rawSpeed = o.speed || 0;
    const speed = Math.max(0, Math.min(1, rawSpeed));
    const crouch = Math.max(0, Math.min(1, o.crouch || 0));
    const dying = Math.max(0, Math.min(1, o.death || 0));
    const alive = o.alive !== false && dying < 0.999;
    const firing = !!o.firing;
    const reloading = !!o.reloading;

    if (mixer) {
      if (!alive) {
        if (!dead) { dead = true; meleeDur = 0; meleeT = 99; startDeath(o.deathVariant || 0); }
        wasFiring = firing; wasReloading = reloading;
      } else {
        if (dead) {
          dead = false; wasFiring = false; wasReloading = false; upperLockT = 0;
          mode = 'full'; curFullAct = null; curUbAct = null; curLowAct = null;
          if (actions['Idle_Loop']) playFull('Idle_Loop', { fade: 0.12, force: true });
        }
        if (!hasRock) {
          legacySelect(o, speed, crouch);
        } else {
          if (upperLockT > 0) upperLockT = Math.max(0, upperLockT - dt);
          if (mode === 'layer') {
            if (firing && !wasFiring && upperLockT <= 0) playUpperOnce('Pistol_Shoot', 0.30, 2.0);
            else if (reloading && !wasReloading && upperLockT <= 0) playUpperOnce('Pistol_Reload', 1.55, 1.08);
          }
          selectLayer(o, speed, crouch);
        }
        wasFiring = firing; wasReloading = reloading;
      }
      if (alive && meleeDur > 0 && meleeT < meleeDur) meleeT += dt;
      mixAcc += dt;
      if (mixAcc >= 1 / 30) {
        mixer.update(Math.min(mixAcc, 0.1));
        syncSpineToPelvis();
        mixAcc = 0;
      }
      // 官方手臂增量重定向：必须写在 mixer.update 之后，覆盖上半身层的手臂四元数
      if (alive && meleeDur > 0 && meleeT < meleeDur) applyMeleePose();
    }

    state.mode = mode; state.upper = curUbName; state.lower = curLowName; state.full = curFullName; state.rockClips = Object.keys(rockActions).length; state.hasRock = hasRock; state.meleeT = meleeT; state.meleeDur = meleeDur; state.meleeBones = Object.keys(armBones).length;

    const t = (o.time || 0);
    const bob = (alive && speed > 0.05) ? Math.abs(Math.sin(t * 8.2)) * 0.018 * speed : 0;
    // 蹲/死亡姿态由官方动作驱动，这里不再人为压扁或翻转整只角色
    wrap.position.y = baseY + bob;
    wrap.rotation.x = (alive ? (-(o.pitch || 0) * 0.05 + speed * 0.025) : 0);
    wrap.rotation.z = (alive && speed > 0.05) ? Math.sin(t * 8.2) * 0.012 * speed : 0;
    if (gunHolder) gunHolder.visible = o.gunVisible !== false && alive;
    // 枪模跟手：挂点位置由官方骨架动画驱动，朝向每帧对齐角色世界朝向（yaw + pitch）
    if (weaponBone && holderReady && gunHolder.visible) {
      weaponBone.getWorldQuaternion(_qBone);
      _qDes.setFromEuler(_eDes.set(-(o.pitch || 0) * 0.55, o.yaw || 0, 0, 'YXZ'));
      gunHolder.quaternion.copy(_qBone.invert()).multiply(_qDes);
    }

    const fl = Math.max(0, o.hitFlash || 0);
    const em = fl > 0.01 ? Math.min(1, fl * 1.4) : 0;
    if (em > 0.01 || wasFlashing) {
      for (const m of mats) {
        if (!m.emissive) continue;
        if (em > 0.01) m.emissive.setRGB(0.95 * em, 0.22 * em, 0.16 * em);
        else if (m.userData.baseEmissive) m.emissive.copy(m.userData.baseEmissive);
      }
      wasFlashing = em > 0.01;
    }
  }


  function dispose() {
    if (mixer) mixer.stopAllAction();
    // 几何/贴图/动画轨道属于 gltf 缓存被所有实例共享，不能随单个实例销毁；只销毁克隆材质
    for (const m of mats) m.dispose();
    // 枪模共享缓存不销毁
  }

  setWeapon('classic');

  return { wrap, update, setWeapon, playMelee, poseMelee, dispose, state, meshes: mats.length, hasWeaponBone: !!weaponBone, clips: clips ? clips.length : 0, meleeClips: meleePack && meleePack.clips ? Object.keys(meleePack.clips).length : 0 };
}