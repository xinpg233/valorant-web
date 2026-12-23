// S16.17 音频引擎（按《枪声/击杀/命中/技能全套经验总结》重做）
// · 枪声：真实采样（assets/audio/*.mp3，fetch + decodeAudioData 预加载、去头部静音、随机速率）
//         + 始终叠加 WebAudio 低频体/瞬态 click/尾音合成层（采样未就绪时整层合成兜底，绝不静音）
// · 总线：sfx / step / voice / kill / amb / music → DynamicsCompressor(-14,20,4,.0005,.12) → master → out
// · 空间：敌方枪声 / AI 脚步走 HRTF PannerNode（inverse, ref 2.2, max 30, rolloff 1.2）；每帧 updateListener
// · 官方采样：Base_Kill_1..5 走 killBus 解码播放（未就绪回退 Audio）；播报员/特工语音保持独立计数
// · 兼容：state.shots / state.samples.last/total/byName / state.state / state.volume 等字段保持不变

import { AGENT_SLUG, WEAPON_AUDIO_SLOT, WEAPON_FIRE_CAP, AGENT_ABILITY_SAMPLES, AGENT_FOOTSTEPS } from './official-samples.js?v=6fd6abc6';

const KILL_SAMPLES = ['Base_Kill_1', 'Base_Kill_2', 'Base_Kill_3', 'Base_Kill_4', 'Base_Kill_5'];
// S16.70：官方 20 把枪独立开火/换弹采样（assets/audio/official/<slot>_fire|reload.mp3）+ 官方击杀确认音
const OFFICIAL_GUN_KEYS = [];
for (const slot of Object.values(WEAPON_AUDIO_SLOT)) OFFICIAL_GUN_KEYS.push('official/' + slot + '_fire', 'official/' + slot + '_reload');
const GUN_SAMPLE_KEYS = ['vandal', 'phantom', 'sheriff', 'sniper_fire', 'headhunter_shot', 'tdf_shot', 'smg_suppressed_fire', 'rifle_auto_fire', 'pistol_fire', 'shotgun_fire', ...OFFICIAL_GUN_KEYS, 'official/kill_confirm'];
const MISC_SAMPLE_KEYS = ['reload_rifle', 'equip_rifle', 'melee_swing', 'shield_break', 'explosion_frag', 'smoke_bloom', 'official/jump', 'official/land', 'official/footsteps'];
// S16.78：镭切 EX.O Edge 官方预览片原声（Riot 官方炫彩视频抽轨，官方挥刀/重击/检视）
const EXO_KEYS = ['official/exo_swing1', 'official/exo_swing2', 'official/exo_swing3', 'official/exo_swing4', 'official/exo_heavy', 'official/exo_equip'];
// 武器 id → 采样文件（国服/官方原皮手感）；
// 没列出的按类别回退：sidearm→pistol_fire / smg→smg_suppressed_fire / shotgun→shotgun_fire / rifle→rifle_auto_fire / sniper→sniper_fire
const WEAPON_SAMPLE = {
  vandal: 'vandal', phantom: 'phantom', ghost: 'phantom', sheriff: 'sheriff',
  operator: 'sniper_fire', marshal: 'sniper_fire', outlaw: 'sniper_fire',
  spectre: 'smg_suppressed_fire', stinger: 'smg_suppressed_fire',
  bulldog: 'rifle_auto_fire', guardian: 'rifle_auto_fire', feral: 'rifle_auto_fire', warden: 'rifle_auto_fire',
  ares: 'rifle_auto_fire', odin: 'rifle_auto_fire',
  classic: 'pistol_fire', frenzy: 'pistol_fire', tracer: 'pistol_fire', bandit: 'pistol_fire',
  shorty: 'shotgun_fire', bucky: 'shotgun_fire', judge: 'shotgun_fire',
  knife: 'melee_swing', melee: 'melee_swing',
  headhunter: 'headhunter_shot', tdf: 'tdf_shot',
};
const CAT_FALLBACK_SAMPLE = { sidearm: 'pistol_fire', smg: 'smg_suppressed_fire', shotgun: 'shotgun_fire', rifle: 'rifle_auto_fire', sniper: 'sniper_fire', machinegun: 'rifle_auto_fire', melee: 'melee_swing' };
const SAMPLE_BASE = 'assets/audio/';
const VOICE_BASE = 'assets/audio/voice/';
// 英文播报员采样与映射表已整体移除（国服无此提示音），announcer() 仅保留空接口给旧调用点。

function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// 参考实现 hqFirstVoice：在前 0.25s 找第一个 |sample| > 0.022，回退 24 采样作为起始偏移，避免开火延迟
function firstVoiceOffset(buf) {
  try {
    const ch = buf.getChannelData(0);
    // S16.92：部分官方技能采样（如 raze_q）前面有 0.3~0.6s 静音，旧版只找前 0.25s 会从头播放 → 技能音延迟半秒。
    // 改为最多向前找 1.5s 的第一个可听瞬态；找不到则从头播。
    const n = Math.min(ch.length, Math.floor(1.5 * buf.sampleRate));
    let i = 0;
    for (; i < n; i++) if (Math.abs(ch[i]) > 0.022) break;
    if (i >= n) return 0;
    return Math.max(0, Math.min(Math.max(0, ch.length - 1), i - 24));
  } catch (e) { return 0; }
}
function bufferPeak(buf) {
  let peak = 0.001;
  try {
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c);
      const step = Math.max(1, Math.floor(ch.length / 24000));
      for (let i = 0; i < ch.length; i += step) { const v = Math.abs(ch[i]); if (v > peak) peak = v; }
    }
  } catch (e) { /* ignore */ }
  return peak;
}
// S16.92 响度归一：官方采样文件峰值/平均电平差异极大（ghost_fire 比 vandal_fire 低 29dB、
// raze_q 只有 -38dB），只按峰值归一会让很多音效小到听不见、另一些又过响。取最响 80ms 窗口 RMS
// 作为感知响度，统一校平到目标电平，同时用峰值上限 0.95 防削波。
function bufferLoudRms(buf, startSec = 0) {
  let best = 0;
  try {
    const sr = buf.sampleRate;
    const ch = buf.getChannelData(0);
    const start = Math.max(0, Math.min(ch.length, Math.floor(startSec * sr)));
    const win = Math.max(64, Math.floor(0.08 * sr));
    const hop = Math.max(32, Math.floor(0.04 * sr));
    const end = Math.min(ch.length, start + Math.floor(6 * sr));
    for (let i = start; i + win <= end; i += hop) {
      let sum = 0;
      for (let j = i; j < i + win; j += 2) { const v = ch[j]; sum += v * v; }
      const rms = Math.sqrt(sum / Math.ceil(win / 2));
      if (rms > best) best = rms;
    }
    if (best === 0 && end > start) {
      let sum = 0, n = 0;
      for (let i = start; i < end; i += 2) { const v = ch[i]; sum += v * v; n++; }
      best = Math.sqrt(sum / Math.max(1, n));
    }
  } catch (e) { /* ignore */ }
  return best;
}

export function createAudio(opts = {}) {
  const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  let ctx = null, master = null, comp = null, sfx = null, stepBus = null, voice = null, killBus = null, ambBus = null, music = null, noiseBuf = null;
  let enabled = opts.enabled !== false;
  let unlocked = false;
  const vol = { master: 0.7, sfx: 0.85, voice: 0.9, music: 0.35, ...(opts.volume || {}) };
  // 兼容既有测试：sampleCache 仍是 Base_Kill 的 Audio 兜底缓存；WebAudio 解码缓存分开
  const sampleCache = new Map();
  const samplePlays = { total: 0, last: '', byName: {} };
  const voiceCache = new Map();
  const voicePlays = { total: 0, last: '', byName: {} };
  const lastVoiceAt = new Map();
  // WebAudio 解码缓存：name → { buffer, offset, peak, norm, dur }
  const audioBuffers = new Map();
  const loading = new Map();
  const failedLoads = new Set();
  const gunStats = { sampled: 0, fallback: 0, lastKey: '', lastMode: '', loaded: [], failed: [] };
  const killStats = { webAudio: 0, htmlAudioFallback: 0 };
  // S16.70：官方照搬资源播放统计（官方枪声/换弹/击杀确认/技能/脚步）
  const officialStats = { gun: 0, reload: 0, killConfirm: 0, footstep: 0, ability: 0, melee: 0 };
  const pendingAgents = new Set();
  let agentPreloadCursor = 0;
  const spatialStats = { shots3D: 0, steps3D: 0, listenerUpdates: 0, panShots: 0 };
  let abilityCount = 0;
  let lastKillN = 0;
  let activeKillSrc = null;
  let shotCount = 0;
  let listenerSet = false;

  function preloadKillAudio() {
    if (typeof Audio === 'undefined') return;
    for (const n of KILL_SAMPLES) {
      if (sampleCache.has(n)) continue;
      try {
        const a = new Audio(SAMPLE_BASE + n + '.mp3');
        a.preload = 'auto';
        sampleCache.set(n, a);
      } catch (e) { /* ignore */ }
    }
  }
  preloadKillAudio();

  function loadDecoded(name) {
    if (!ctx || !name) return Promise.resolve(null);
    if (audioBuffers.has(name)) return Promise.resolve(audioBuffers.get(name));
    if (loading.has(name)) return loading.get(name);
    if (failedLoads.has(name)) return Promise.resolve(null);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const url = SAMPLE_BASE + name + '.mp3';
    const p = fetch(url).then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then((ab) => new Promise((resolve, reject) => {
      const c = ctx;
      if (!c) { resolve(null); return; }
      try {
        const ret = c.decodeAudioData(ab, (b) => resolve(b), (err) => reject(err || new Error('decode')));
        if (ret && typeof ret.then === 'function') ret.then((b) => resolve(b), (err) => reject(err));
      } catch (e) { reject(e); }
    })).then((buf) => {
      if (!buf || !ctx) return null;
      const peak = bufferPeak(buf);
      const off = firstVoiceOffset(buf);
      const rms = bufferLoudRms(buf, off / Math.max(1, buf.sampleRate));
      // 感知响度归一：目标最响 80ms RMS ≈ 0.16 (-16dBFS)，并用 0.95/peak 限制峰值不削波
      const loudGain = Math.min(0.16 / Math.max(0.004, rms), 0.95 / Math.max(0.02, peak));
      const norm = clamp(loudGain, 0.2, 24);
      const entry = { buffer: buf, offset: off, peak, rms, norm, dur: buf.duration };
      audioBuffers.set(name, entry);
      if (gunStats.loaded.indexOf(name) < 0) gunStats.loaded.push(name);
      loading.delete(name);
      return entry;
    }).catch(() => {
      failedLoads.add(name); loading.delete(name);
      if (gunStats.failed.indexOf(name) < 0) gunStats.failed.push(name);
      return null;
    });
    loading.set(name, p);
    return p;
  }
  function preloadAllSamples() {
    if (!ctx) return;
    // S16.69：错峰解码，避免进对局首次点击瞬间 20+ 条 mp3 同时解码/重采样阻塞主线程
    const fireFirst = Object.values(WEAPON_AUDIO_SLOT).map((sl) => 'official/' + sl + '_fire');
    const seen = new Set();
    const names = [...fireFirst, ...KILL_SAMPLES, ...GUN_SAMPLE_KEYS, ...MISC_SAMPLE_KEYS, ...EXO_KEYS].filter((n) => (seen.has(n) ? false : (seen.add(n), true)));
    names.forEach((n, i) => { setTimeout(() => loadDecoded(n), 20 + i * 24); });
    flushAgentPreloads();
  }
  // S16.70：按特工预载官方技能施放音 + 官方实录脚步（只预载对局出现的特工，避免一次解码 300+ 文件）
  function agentSampleKeys(agentId) {
    const ab = AGENT_ABILITY_SAMPLES[agentId]; const slug = AGENT_SLUG[agentId] || agentId; const keys = [];
    if (ab) for (const slot of Object.keys(ab)) {
      const acts = ab[slot] || [];
      const act = acts.includes('cast_fire') ? 'cast_fire' : acts.includes('deploy') ? 'deploy' : acts.includes('equip') ? 'equip' : acts[0];
      if (act) keys.push('official/' + slug + '_' + slot + '_' + act);
    }
    const ft = AGENT_FOOTSTEPS[agentId];
    if (ft) for (const name of ft) keys.push('footsteps/' + name);
    return keys;
  }
  function flushAgentPreloads() {
    if (!ctx || !pendingAgents.size) return;
    const baseDelay = 20 + (KILL_SAMPLES.length + GUN_SAMPLE_KEYS.length + MISC_SAMPLE_KEYS.length + EXO_KEYS.length + 20) * 24;
    for (const id of pendingAgents) {
      pendingAgents.delete(id);
      const keys = agentSampleKeys(id);
      for (const k of keys) {
        if (audioBuffers.has(k) || loading.has(k) || failedLoads.has(k)) continue;
        setTimeout(() => loadDecoded(k), baseDelay + (agentPreloadCursor++) * 22);
      }
    }
  }
  function preloadAgentSamples(ids) {
    const list = Array.isArray(ids) ? ids : [ids];
    for (const id of list) if (id) pendingAgents.add(String(id));
    flushAgentPreloads();
  }

  function ensure() {
    if (!AC) return null;
    if (ctx) return ctx;
    try {
      ctx = new AC();
      // 总线 → 压缩器 → 主音量 → 输出（参考参数：threshold -14, knee 20, ratio 4, attack 0.0005, release 0.12）
      comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
      if (comp) {
        try { comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 4; comp.attack.value = 0.0005; comp.release.value = 0.12; } catch (e) { /* ignore */ }
      }
      master = ctx.createGain(); master.gain.value = vol.master;
      if (comp) { comp.connect(master); master.connect(ctx.destination); } else master.connect(ctx.destination);
      const src = comp || master;
      sfx = ctx.createGain(); sfx.gain.value = vol.sfx; sfx.connect(src);
      stepBus = ctx.createGain(); stepBus.gain.value = vol.sfx; stepBus.connect(src);
      voice = ctx.createGain(); voice.gain.value = vol.voice; voice.connect(src);
      killBus = ctx.createGain(); killBus.gain.value = Math.min(1.25, vol.sfx * 1.12); killBus.connect(src);
      ambBus = ctx.createGain(); ambBus.gain.value = vol.sfx * 0.7; ambBus.connect(src);
      music = ctx.createGain(); music.gain.value = vol.music; music.connect(src);
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      preloadAllSamples();
    } catch (e) { ctx = null; master = null; comp = null; sfx = stepBus = voice = killBus = ambBus = music = null; }
    return ctx;
  }
  function unlock() {
    if (unlocked) return;
    const c = ensure(); if (!c) return;
    try { if (c.state === 'suspended') c.resume(); unlocked = true; } catch (e) { /* ignore */ }
  }
  function ok() { if (!enabled) return null; const c = ensure(); if (!c) return null; if (c.state === 'suspended') { try { c.resume(); } catch (e) {} } return c; }

  // ───── 3D / 声像输出 ─────
  function setPannerPos(p, x, y, z) {
    try {
      if (p.positionX && typeof p.positionX.setValueAtTime === 'function') {
        const t = ctx.currentTime;
        p.positionX.setValueAtTime(x, t); p.positionY.setValueAtTime(y, t); p.positionZ.setValueAtTime(z, t);
      } else if (typeof p.setPosition === 'function') p.setPosition(x, y, z);
    } catch (e) { /* ignore */ }
  }
  function createSpatialIn(c, o, dest, gainValue = 1) {
    const input = c.createGain(); input.gain.value = gainValue;
    const hasPos = o && (o.pos || (Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z)));
    if (hasPos && o.spatial !== false && c.createPanner) {
      try {
        const p = c.createPanner();
        p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
        p.refDistance = 2.2; p.maxDistance = 30; p.rolloffFactor = 1.2;
        const px = o.pos ? o.pos.x : o.x, py = o.pos ? (o.pos.y ?? 0) : o.y, pz = o.pos ? o.pos.z : o.z;
        setPannerPos(p, px, py, pz);
        input.connect(p); p.connect(dest);
        return input;
      } catch (e) { /* fall through */ }
    }
    if (o && Number.isFinite(o.pan) && Math.abs(o.pan) > 0.01 && c.createStereoPanner) {
      try {
        const sp = c.createStereoPanner(); sp.pan.value = clamp(o.pan, -1, 1);
        input.connect(sp); sp.connect(dest); return input;
      } catch (e) { /* fall through */ }
    }
    input.connect(dest);
    return input;
  }
  // 每帧调用：listener = { x,y,z, fx,fy,fz, ux,uy,uz }（相机位置与朝向）
  function updateListener(o) {
    const c = ctx;
    if (!c || !c.listener || !o) return;
    try {
      const L = c.listener, t = c.currentTime;
      const x = o.x ?? (o.pos && o.pos.x) ?? 0, y = o.y ?? (o.pos && o.pos.y) ?? 0, z = o.z ?? (o.pos && o.pos.z) ?? 0;
      if (L.positionX) {
        L.positionX.setValueAtTime(x, t); L.positionY.setValueAtTime(y, t); L.positionZ.setValueAtTime(z, t);
      } else if (typeof L.setPosition === 'function') L.setPosition(x, y, z);
      let fx = o.fx, fy = o.fy, fz = o.fz;
      if (fx == null) { fx = 0; fy = 0; fz = -1; }
      if (L.forwardX) {
        L.forwardX.setValueAtTime(fx, t); L.forwardY.setValueAtTime(fy, t); L.forwardZ.setValueAtTime(fz, t);
        L.upX.setValueAtTime(o.ux ?? 0, t); L.upY.setValueAtTime(o.uy ?? 1, t); L.upZ.setValueAtTime(o.uz ?? 0, t);
      } else if (typeof L.setOrientation === 'function') L.setOrientation(fx, fy, fz, o.ux ?? 0, o.uy ?? 1, o.uz ?? 0);
      listenerSet = true; spatialStats.listenerUpdates++;
    } catch (e) { /* ignore */ }
  }

  // S16.18 按用户要求：
  // · 特工语音（jett 等特工的击杀/爆头/购买/换弹/下包/拆包/残局/阵亡等语音）保留播放；
  // · 英文播报员（announcer：匹配成功/开赛/下包/拆包/残局/ACE/赛点/加时/回合胜负等）全部取消，接口保留为空实现，调用方无需改动。
  // voice 状态字段仍只统计特工语音，击杀横幅 samples.total 不受影响。
  function playVoiceFile(path, gain = 0.9) {
    if (!enabled) return null;
    // 国服特工语音只允许中文语音目录；英文播报/英文残留音轨一律拒绝播放
    if (!path || path.indexOf(VOICE_BASE) !== 0 || path.indexOf('/announcer/') >= 0 || path.indexOf('/breach/defuse1.mp3') >= 0) return null;
    ok();
    voicePlays.total++; voicePlays.last = path;
    voicePlays.byName[path] = (voicePlays.byName[path] || 0) + 1;
    try {
      const base = voiceCache.get(path);
      const a = base ? base.cloneNode(true) : new Audio(path);
      if (!base) { a.preload = 'auto'; voiceCache.set(path, a); }
      a.volume = clamp01(gain);
      try { a.currentTime = 0; } catch (e) { /* ignore */ }
      const p = a.play();
      if (p && p.catch) p.catch(() => { /* 自动播放被拦截时静默 */ });
      return a;
    } catch (e) { return null; }
  }
  // 英文播报员：已取消（返回 null，不加载也不播放任何 announcer 采样）
  function announcer() { return null; }
  // 特工语音：保留原逻辑（冷却间隔 + force 强制 + 音量）
  function agentVoice(agentId, cat, o = {}) {
    if (!agentId || !cat) return null;
    const key = agentId + '|' + cat;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const gap = o.gap == null ? 2.0 : o.gap;
    if (!o.force && lastVoiceAt.has(key) && now - lastVoiceAt.get(key) < gap) return null;
    lastVoiceAt.set(key, now);
    return playVoiceFile(`${VOICE_BASE}${agentId}/${cat}.mp3`, o.volume == null ? 0.9 : o.volume);
  }

  // ───── 基础合成器 ─────
  function env(g, t0, a, d, peak = 1) {
    try {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.max(0.001, a));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + Math.max(0.01, d));
    } catch (e) { /* ignore */ }
  }
  function toneAt(c, dest, t0, { f = 440, f2 = null, type = 'sine', a = 0.004, d = 0.12, peak = 0.25, delay = 0 } = {}) {
    if (!c || !dest) return;
    try {
      const t = t0 + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + a + d);
      env(g, t, a, d, peak); o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + a + d + 0.04);
    } catch (e) { /* ignore */ }
  }
  function noiseAt(c, dest, t0, { dur = 0.12, f = 1200, q = 0.7, peak = 0.3, type = 'bandpass', delay = 0, f2 = null, a = 0.002 } = {}) {
    if (!c || !dest || !noiseBuf) return;
    try {
      const t = t0 + delay;
      const src = c.createBufferSource(); src.buffer = noiseBuf;
      const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
      if (f2) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      const g = c.createGain(); env(g, t, a, dur, peak);
      src.connect(flt); flt.connect(g); g.connect(dest);
      const offset = Math.random() * 0.3;
      src.start(t, offset); src.stop(t + dur + 0.04);
    } catch (e) { /* ignore */ }
  }
  function tone(p) { const c = ok(); if (!c) return; const bus = p.bus || sfx; toneAt(c, bus, c.currentTime, p); }
  function noise(p) { const c = ok(); if (!c) return; const bus = p.bus || sfx; noiseAt(c, bus, c.currentTime, p); }

  // ───── 真实采样播放（带随机速率、削头部静音、可叠低频/瞬态） ─────
  function playDecoded(name, { dest = null, gain = 1, rate = 1, delay = 0, offsetOverride = null, durCap = null, maxDur = null, fadeOut = 0.03, onSource = null } = {}) {
    const c = ctx; const ent = c && audioBuffers.get(name);
    if (!c || !ent || !dest) return false;
    try {
      const src = c.createBufferSource(); src.buffer = ent.buffer;
      const rr = clamp(rate, 0.5, 2.0);
      src.playbackRate.value = rr;
      const g = c.createGain(); g.gain.value = gain;
      src.connect(g); g.connect(dest);
      const off = offsetOverride != null ? offsetOverride : ent.offset;
      const t = c.currentTime + Math.max(0, delay);
      const full = Math.max(0.05, (ent.dur - off) / rr);
      const capVal = durCap != null ? durCap : maxDur;
      const capped = capVal != null && capVal < full;
      const playDur = capped ? Math.max(0.03, capVal) : full;
      if (capped && fadeOut > 0) {
        // 尾部淡出，避免硬截断产生“咔”声（官方 mp3 尾音被截时尤其明显）
        const fo = Math.min(fadeOut, playDur * 0.45);
        g.gain.setValueAtTime(gain, t);
        g.gain.setValueAtTime(gain, t + Math.max(0, playDur - fo));
        g.gain.linearRampToValueAtTime(0.0001, t + playDur);
      }
      src.start(t, Math.max(0, Math.min(off, Math.max(0, ent.dur - 0.01))), playDur);
      if (onSource) { try { onSource(src, g); } catch (e) { /* ignore */ } }
      return true;
    } catch (e) { return false; }
  }
  function playMiscSample(name, gain = 0.7, rate = 1, dest = null) {
    const c = ok(); if (!c) return false;
    const ent = audioBuffers.get(name);
    if (!ent) return false;
    return playDecoded(name, { dest: dest || sfx, gain: ent.norm * gain, rate });
  }

  // 枪声合成参数（采样未就绪时完整合成；就绪时按比例作为低频体/瞬态叠层）
  const SHOT_SYNTH = {
    sidearm: { nf: 1900, nd: 0.11, nb: 0.34, tf: 150, td: 0.08, tb: 0.20, sub: 68, sd: 0.10, sb: 0.18 },
    smg: { nf: 2100, nd: 0.09, nb: 0.30, tf: 170, td: 0.07, tb: 0.18, sub: 78, sd: 0.08, sb: 0.15 },
    shotgun: { nf: 900, nd: 0.26, nb: 0.46, tf: 95, td: 0.16, tb: 0.30, sub: 52, sd: 0.22, sb: 0.36 },
    rifle: { nf: 1500, nd: 0.16, nb: 0.38, tf: 120, td: 0.10, tb: 0.24, sub: 60, sd: 0.15, sb: 0.26 },
    sniper: { nf: 800, nd: 0.34, nb: 0.55, tf: 70, td: 0.22, tb: 0.40, sub: 44, sd: 0.30, sb: 0.44 },
    machinegun: { nf: 1300, nd: 0.14, nb: 0.34, tf: 105, td: 0.09, tb: 0.22, sub: 66, sd: 0.13, sb: 0.24 },
  };
  const SAMPLE_BODY_LAYER = { sidearm: 0.22, smg: 0.20, shotgun: 0.28, rifle: 0.22, sniper: 0.30, machinegun: 0.22 };
  const SAMPLE_OUT_GAIN = { sidearm: 0.82, smg: 0.68, shotgun: 0.90, rifle: 0.84, sniper: 0.98, machinegun: 0.78 };
  // S16.92：按武器区分官方开火采样的相对响度（消音枪更轻、狙击/霰弹更炸），避免所有枪一样响
  const WEAPON_OUT_GAIN = {
    classic: 0.86, shorty: 0.92, frenzy: 0.80, ghost: 0.64, tracer: 0.88, sheriff: 0.94,
    stinger: 0.72, spectre: 0.64, bucky: 0.96, judge: 0.86, bulldog: 0.80, guardian: 0.92,
    phantom: 0.74, feral: 0.88, vandal: 0.86, marshal: 1.0, outlaw: 1.02, operator: 1.06,
    ares: 0.78, odin: 0.82,
  };
  function synthShotLayer(c, dest, t0, P, silenced, level) {
    const nf = P.nf * (silenced ? 0.72 : 1), nb = P.nb * (silenced ? 0.62 : 1);
    // 1) 主噪声爆音（高频 → 中频扫频）
    noiseAt(c, dest, t0, { dur: P.nd, f: nf, q: 0.8, peak: nb * level, f2: nf * 0.35, a: 0.0015 });
    // 2) 中频击发体（三角波快速下坠）
    toneAt(c, dest, t0, { f: P.tf, f2: P.tf * 0.4, type: 'triangle', a: 0.002, d: P.td, peak: P.tb * level });
    // 3) 瞬态 click
    noiseAt(c, dest, t0, { dur: 0.018, f: 3600, q: 1.1, peak: 0.16 * level, a: 0.0008 });
    // 4) 低频体 sub（保证小音箱也有"胸口感"）
    toneAt(c, dest, t0, { f: P.sub, f2: P.sub * 0.62, type: 'sine', a: 0.004, d: P.sd, peak: P.sb * level });
  }

  function shotSampleKey(id, cat) {
    // S16.70：优先官方每把枪独立开火采样；未加载/失败时回退旧采样，再回退类别通用采样
    const slot = WEAPON_AUDIO_SLOT[id];
    if (slot) {
      const k = 'official/' + slot + '_fire';
      if (audioBuffers.has(k)) return k;
      // S16.92：仍在 loading 的官方采样不能当作就绪 —— 旧版 loading 阶段返回官方 key，shot() 取不到 buffer
      // 直接掉进纯合成枪声，加载完成的几秒内枪声完全不对。这里立即催加载并继续用旧采样兜底。
      if (!loading.has(k) && !failedLoads.has(k)) loadDecoded(k);
    }
    if (WEAPON_SAMPLE[id]) return WEAPON_SAMPLE[id];
    return CAT_FALLBACK_SAMPLE[cat] || 'pistol_fire';
  }

  // 枪声：真实采样 + 叠层；o = { human, distance, x,y,z, pos, pan, volume }
  function shot(weapon, o = {}) {
    shotCount++;
    const id = typeof weapon === 'string' ? weapon : (weapon && weapon.id) || 'classic';
    const cat = (weapon && weapon.category) || (id === 'operator' || id === 'marshal' || id === 'outlaw' ? 'sniper' : id === 'odin' || id === 'ares' ? 'machinegun' : id === 'judge' || id === 'bucky' || id === 'shorty' ? 'shotgun' : id === 'knife' ? 'melee' : 'rifle');
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    const enemy = o.human === false;
    const att = enemy && Number.isFinite(o.distance) ? clamp(1 - (o.distance - 3) / 36, 0.06, 1) : 1;
    const hasPos = !!(o.pos || (Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z)));
    const gainBase = Math.max(0.05, Math.min(1.6, o.volume == null ? 1 : o.volume));
    const out = createSpatialIn(c, hasPos || Number.isFinite(o.pan) ? o : { ...o, spatial: false }, sfx, enemy ? att * gainBase : gainBase);
    if (hasPos) spatialStats.shots3D++;
    else if (Number.isFinite(o.pan) && Math.abs(o.pan) > 0.01) spatialStats.panShots++;

    if (cat === 'melee' || id === 'knife') {
      const hv = !!o.heavy;
      let played = false, usedKey = '';
      // S16.78：优先官方 EX.O Edge 预览片原声（轻击四选一 / 重击专用长挥砍；语音截自 Riot 官方炫彩展示片）
      const exoKey = hv ? 'official/exo_heavy' : EXO_KEYS[(Math.floor(Math.random() * 4)) % 4];
      const exoEnt = audioBuffers.get(exoKey);
      if (exoEnt) {
        played = playDecoded(exoKey, { dest: out, gain: exoEnt.norm * (hv ? 0.88 : 0.80) * att, rate: hv ? 1.0 : (0.97 + Math.random() * 0.06), maxDur: hv ? 0.76 : 0.50 });
        if (played) { usedKey = exoKey; officialStats.melee++; }
      }
      if (!played) {
        const ent = audioBuffers.get('melee_swing');
        if (ent) { played = playDecoded('melee_swing', { dest: out, gain: ent.norm * (hv ? 0.72 : 0.55) * att, rate: hv ? 0.74 : (0.92 + Math.random() * 0.14), maxDur: hv ? 0.46 : 0.34 }); if (played) usedKey = 'melee_swing'; }
      }
      // 仅保留极轻的空间体感层：官方原声已含完整破风/金属能量刃质感，不再用合成声盖住
      noiseAt(c, out, t0, { dur: hv ? 0.13 : 0.08, f: hv ? 1400 : 2600, q: 1.3, peak: (hv ? 0.16 : 0.12) * att * (played ? 0.34 : 1), f2: hv ? 420 : 900 });
      if (hv && !played) noiseAt(c, out, t0 + 0.035, { dur: 0.22, f: 240, q: 0.8, peak: 0.24 * att, f2: 110 });
      if (played) gunStats.sampled++; else gunStats.fallback++;
      gunStats.lastKey = usedKey || 'melee_swing'; gunStats.lastMode = played ? 'official-sample' : 'synth';
      return;
    }
    const key = shotSampleKey(id, cat);
    const ent = audioBuffers.get(key);
    const isOfficial = key.startsWith('official/');
    let played = false;
    if (ent) {
      const outGain = isOfficial ? (WEAPON_OUT_GAIN[id] || SAMPLE_OUT_GAIN[cat] || 0.85) : (SAMPLE_OUT_GAIN[cat] || 0.85);
      // 官方 mp3 尾部较长：按枪截断并做 30ms 淡出（连发不糊、不产生硬截断咔声、保留枪管尾音）
      const cap = isOfficial ? (WEAPON_FIRE_CAP[id] || 0.36) : 0.9;
      // 官方原声音高不随机漂移（旧版 ±4.5% 会让枪声跑调），只保留 ±0.8% 的细微变化
      const rate = isOfficial ? 0.992 + Math.random() * 0.016 : 0.97 + Math.random() * 0.06;
      played = playDecoded(key, { dest: out, gain: ent.norm * outGain, rate, durCap: cap, fadeOut: 0.03 });
      if (played && isOfficial) officialStats.gun++;
    }
    if (played) gunStats.sampled++; else gunStats.fallback++;
    gunStats.lastKey = key; gunStats.lastMode = played ? (isOfficial ? 'official-sample' : 'sample+synth') : 'synth';
    // 合成层：官方完整采样已含低频/瞬态/尾音 → 不再叠自制合成层（旧版固定叠 0.36 会让枪声发闷、响度对不上）；
    // 旧非官方采样只留很薄的瞬态层；采样未就绪时才用完整合成兜底。
    const silenced = id === 'ghost' || id === 'spectre' || id === 'phantom';
    const P = SHOT_SYNTH[cat] || SHOT_SYNTH.rifle;
    const layer = played ? (isOfficial ? 0 : (SAMPLE_BODY_LAYER[cat] || 0.22)) : 1.0;
    if (layer > 0) synthShotLayer(c, out, t0, P, silenced, layer * att);
  }

  // 换弹 / 切枪 / 护盾破碎 / 爆炸 / 烟雾等道具采样 + 合成兜底
  function reload(dur = 2.2, weapon = null) {
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    const wid = typeof weapon === 'string' ? weapon : (weapon && weapon.id) || null;
    const slot = wid ? WEAPON_AUDIO_SLOT[wid] : null;
    // S16.93：官方换弹采样本身已是完整音色。旧版在其上又叠泛用 reload_rifle、合成卡榫，
    // 还按 2.2/dur 变速导致跑调——三层叠一起就是"换弹声又怪又响"。
    // 现在官方采样原速原调单独播放；只有官方换弹不可用时才回退泛用采样/合成。
    if (slot) {
      const rk = 'official/' + slot + '_reload'; const rent = audioBuffers.get(rk);
      if (rent) {
        if (playDecoded(rk, { dest: sfx, gain: rent.norm * 0.86, rate: 1 })) { officialStats.reload++; return; }
      } else if (!loading.has(rk) && !failedLoads.has(rk)) {
        loadDecoded(rk);
      }
    }
    if (playMiscSample('reload_rifle', 0.72, 1)) return;
    noiseAt(c, sfx, t0, { dur: 0.05, f: 2600, q: 2, peak: 0.22, delay: 0.04 });
    toneAt(c, sfx, t0, { f: 560, f2: 320, type: 'square', a: 0.002, d: 0.04, peak: 0.08, delay: 0.08 });
  }
  function equip(weaponId = '') {
    const c = ok(); if (!c) return false;
    // S16.78：切到镭切时用官方 EX.O Edge 预览片的出鞘/检视原声
    if (weaponId === 'knife' || weaponId === 'melee') {
      const ee = audioBuffers.get('official/exo_equip');
      if (ee && playDecoded('official/exo_equip', { dest: sfx, gain: ee.norm * 0.66, rate: 1 })) { officialStats.melee++; return true; }
      // S16.94：镭切官方出鞘采样未就绪时催加载，绝不回退成步枪上膛声
      if (!loading.has('official/exo_equip') && !failedLoads.has('official/exo_equip')) loadDecoded('official/exo_equip');
      return false;
    }
    if (playMiscSample('equip_rifle', 0.62, 1)) return true;
    noiseAt(c, sfx, c.currentTime, { dur: 0.07, f: 2200, q: 1.6, peak: 0.16 });
    toneAt(c, sfx, c.currentTime, { f: 420, f2: 260, type: 'triangle', a: 0.002, d: 0.06, peak: 0.1 });
    return false;
  }
  function empty() {
    const c = ok(); if (!c) return;
    toneAt(c, sfx, c.currentTime, { f: 1800, f2: 1100, type: 'square', a: 0.001, d: 0.035, peak: 0.12 });
    noiseAt(c, sfx, c.currentTime, { dur: 0.03, f: 3200, q: 3, peak: 0.12 });
  }
  // 命中音：普通 / 爆头 / 击杀三态（高频"叮"更清楚，仍走 sfx 总线）
  function hit(head = false, isKill = false) {
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    if (isKill) {
      // S16.92：致命命中不再额外叠 official/kill_confirm —— 紧接着 kill() 会播放官方 Base_Kill_n 击杀音，
      // 旧版两个 0.9s/3s 击杀音重叠，听感又糊又响、像两个提示音打架。
      toneAt(c, sfx, t0, { f: 1480, type: 'sine', a: 0.001, d: 0.09, peak: 0.12 });
      noiseAt(c, sfx, t0, { dur: 0.024, f: 3600, q: 1.2, peak: 0.08 });
    } else if (head) {
      toneAt(c, sfx, t0, { f: 1180, f2: 860, type: 'square', a: 0.001, d: 0.055, peak: 0.25 });
      toneAt(c, sfx, t0, { f: 2360, type: 'sine', a: 0.0008, d: 0.10, peak: 0.11 });
      noiseAt(c, sfx, t0, { dur: 0.026, f: 3700, q: 1.2, peak: 0.14 });
    } else {
      toneAt(c, sfx, t0, { f: 760, f2: 540, type: 'square', a: 0.0008, d: 0.045, peak: 0.22 });
      noiseAt(c, sfx, t0, { dur: 0.024, f: 2500, q: 1.2, peak: 0.12 });
    }
  }
  function hurt() {
    const c = ok(); if (!c) return;
    toneAt(c, sfx, c.currentTime, { f: 170, f2: 90, type: 'sawtooth', a: 0.003, d: 0.16, peak: 0.2 });
    noiseAt(c, sfx, c.currentTime, { dur: 0.12, f: 700, q: 0.6, peak: 0.22 });
  }
  function shieldBreak() {
    const c = ok(); if (!c) return;
    if (!playMiscSample('shield_break', 0.7, 1)) {
      noiseAt(c, sfx, c.currentTime, { dur: 0.18, f: 2600, q: 1.2, peak: 0.24, f2: 900 });
      toneAt(c, sfx, c.currentTime, { f: 1320, f2: 620, type: 'triangle', a: 0.002, d: 0.14, peak: 0.16 });
    }
  }
  function explosion(o = {}) {
    const c = ok(); if (!c) return;
    const out = createSpatialIn(c, o, sfx, 1);
    const att = Number.isFinite(o.distance) ? clamp(1 - (o.distance - 4) / 50, 0.1, 1) : 1;
    out.gain.value = att;
    const played = playDecoded('explosion_frag', { dest: out, gain: (audioBuffers.get('explosion_frag')?.norm || 1) * 0.8, rate: 0.94 + Math.random() * 0.1 });
    if (!played) {
      noiseAt(c, out, c.currentTime, { dur: 0.42, f: 480, q: 0.6, peak: 0.5, f2: 120, type: 'lowpass' });
      toneAt(c, out, c.currentTime, { f: 58, f2: 28, type: 'sine', a: 0.004, d: 0.42, peak: 0.5 });
    } else {
      toneAt(c, out, c.currentTime, { f: 54, f2: 28, type: 'sine', a: 0.006, d: 0.3, peak: 0.24 });
    }
  }
  // 技能音效（smoke / flash / shock / wall / heal / dash / ult / explosion / Molly）
  function ability(kind = 'smoke', o = {}) {
    abilityCount++;
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    const out = createSpatialIn(c, o, sfx, 1);
    const att = Number.isFinite(o.distance) ? clamp(1 - (o.distance - 4) / 44, 0.1, 1) : 1;
    out.gain.value = att;
    const k = String(kind || '').toLowerCase();
    // S16.70：优先播放该特工该槽位的官方技能施放采样（如 jett_q_cast_fire.mp3），未收录时再走合成兜底
    if (o.agentId) {
      const slot = String(o.slot || '').toLowerCase();
      const ab = AGENT_ABILITY_SAMPLES[o.agentId];
      const acts = ab && ab[slot];
      if (acts && acts.length) {
        const slug = AGENT_SLUG[o.agentId] || o.agentId;
        const order = ['cast_fire', 'deploy', 'alt_fire', 'explode', 'reactivate', 'equip', 'recall'];
        const act = order.find(a => acts.includes(a)) || acts[0];
        const akey = 'official/' + slug + '_' + slot + '_' + act;
        const ent = audioBuffers.get(akey);
        if (ent && playDecoded(akey, { dest: out, gain: ent.norm * 0.58, rate: 0.985 + Math.random() * 0.03, durCap: 2.4 })) {
          officialStats.ability++;
          return;
        }
        if (!ent && !loading.has(akey) && !failedLoads.has(akey)) loadDecoded(akey);
      }
    }
    if (k === 'smoke' || k === 'cloud' || k === 'smokescreen') {
      const played = playDecoded('smoke_bloom', { dest: out, gain: (audioBuffers.get('smoke_bloom')?.norm || 1) * 0.55, rate: 0.97 + Math.random() * 0.06, maxDur: 1.8 });
      if (!played) noiseAt(c, out, t0, { dur: 0.9, f: 620, q: 0.5, peak: 0.26, f2: 180, type: 'lowpass' });
      toneAt(c, out, t0, { f: 110, f2: 62, type: 'sine', a: 0.02, d: 0.5, peak: 0.14 });
    } else if (k === 'flash' || k === 'blind') {
      noiseAt(c, out, t0, { dur: 0.16, f: 3200, q: 0.9, peak: 0.34, f2: 900 });
      toneAt(c, out, t0, { f: 1760, f2: 880, type: 'sine', a: 0.002, d: 0.36, peak: 0.16 });
    } else if (k === 'shock' || k === 'stun' || k === 'concuss' || k === 'fault') {
      noiseAt(c, out, t0, { dur: 0.20, f: 680, q: 0.7, peak: 0.32, f2: 180, type: 'lowpass' });
      toneAt(c, out, t0, { f: 92, f2: 42, type: 'sine', a: 0.003, d: 0.28, peak: 0.2 });
    } else if (k === 'wall' || k === 'barrier' || k === 'ice' || k === 'sage_wall') {
      noiseAt(c, out, t0, { dur: 0.26, f: 420, q: 0.6, peak: 0.3, f2: 130, type: 'lowpass' });
      toneAt(c, out, t0, { f: 150, f2: 74, type: 'triangle', a: 0.004, d: 0.28, peak: 0.2 });
      noiseAt(c, out, t0, { dur: 0.11, f: 2600, q: 1.4, peak: 0.1, delay: 0.03 });
    } else if (k === 'heal' || k === 'revive' || k === 'orb') {
      [660, 880, 1320].forEach((f, i) => toneAt(c, out, t0, { f, type: 'sine', a: 0.004, d: 0.28, peak: 0.09, delay: i * 0.08 }));
    } else if (k === 'dash' || k === 'blink' || k === 'step') {
      noiseAt(c, out, t0, { dur: 0.16, f: 2200, q: 1.2, peak: 0.22, f2: 500 });
    } else if (k === 'ult' || k === 'ultimate') {
      [220, 277, 330, 440].forEach((f, i) => toneAt(c, out, t0, { f, type: 'sawtooth', a: 0.02, d: 0.5, peak: 0.10, delay: i * 0.05 }));
      noiseAt(c, out, t0, { dur: 0.42, f: 900, q: 0.8, peak: 0.16, f2: 240 });
    } else if (k === 'molly' || k === 'fire') {
      noiseAt(c, out, t0, { dur: 0.5, f: 1200, q: 0.5, peak: 0.2, f2: 420 });
    } else {
      noiseAt(c, out, t0, { dur: 0.14, f: 1400, q: 0.8, peak: 0.2, f2: 500 });
    }
  }

  // S16.95：连杀时官方击杀横幅音应替换上一条（旧版 1..4 各 3.12s 同时叠播，像两个提示音打架）；
  // 同时切掉采样尾部 1.3s 纯静音段，普通击杀 1.9s、ACE 5 为 4.9s。
  function stopActiveKill() {
    if (!activeKillSrc || !ctx) return;
    const { src, g } = activeKillSrc; activeKillSrc = null;
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.05);
      src.stop(t + 0.06);
    } catch (e) { /* ignore */ }
  }
  // 官方原皮击杀横幅音：Base_Kill_n（1..5；5 为 ACE 长尾），走独立 killBus + 解码缓存，未就绪回退 Audio
  function kill(head = false, n = 1, opts2 = {}) {
    const idx = Math.max(1, Math.min(5, n | 0 || 1));
    lastKillN = idx;
    const name = 'Base_Kill_' + idx;
    samplePlays.total++; samplePlays.last = name;
    samplePlays.byName[name] = (samplePlays.byName[name] || 0) + 1;
    const gain = clamp((opts2.volume ?? 0.86) * (0.92 + 0.055 * (idx - 1)), 0.05, 1.1);
    const c = ok();
    let webPlayed = false;
    if (c && audioBuffers.has(name)) {
      const ent = audioBuffers.get(name);
      stopActiveKill();
      // S16.70：击杀横幅直接播放官方默认击杀横幅原声（Base_Kill_1..5.mp3 已替换为官方 Default_1..5 原文件），不再叠自制合成叮声
      webPlayed = playDecoded(name, { dest: killBus, gain: ent.norm * gain * 0.62, rate: 0.985 + 0.01 * (idx - 1), maxDur: idx >= 5 ? 4.9 : 1.9, fadeOut: 0.08, onSource: (src, g) => { activeKillSrc = { src, g }; } });
      if (webPlayed) killStats.webAudio++;
    }
    if (!webPlayed) {
      killStats.htmlAudioFallback++;
      // 回退 1：Audio 元素采样（官方 mp3）
      let a = null;
      try {
        if (typeof Audio !== 'undefined') {
          const base = sampleCache.get(name);
          a = base ? base.cloneNode(true) : new Audio(SAMPLE_BASE + name + '.mp3');
          if (!base) { a.preload = 'auto'; sampleCache.set(name, a); }
          a.volume = clamp01(gain);
          try { a.currentTime = 0; } catch (e2) { /* ignore */ }
          const p = a.play();
          if (p && p.catch) p.catch(() => { /* 自动播放被拦截时静默 */ });
        }
      } catch (e2) { a = null; }
      // 回退 2：双音提示（Audio 也不可用时）
      if (!a && typeof Audio === 'undefined') {
        toneAt(c, killBus || sfx, c.currentTime, { f: head ? 1320 : 980, type: 'triangle', a: 0.001, d: 0.09, peak: 0.28 });
        toneAt(c, killBus || sfx, c.currentTime, { f: head ? 1980 : 1480, type: 'sine', a: 0.001, d: 0.18, peak: 0.22, delay: 0.045 });
      }
    }
    return idx;
  }
  function multikill(n = 2, head = false) { return kill(head, n); }

  // 脚步：玩家自身走 stepBus；S16.70 优先播放该特工的官方实录单步采样，未加载时回退合成
  function footstep(surface = 'concrete', loud = 1, agentId = null) {
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    // S16.97：优先官方 Wwise 实录脚步（Play_FS_CombatBootMale_Run，valorstrike 解包）；非混凝土表面保留原处理
    if (surface === 'concrete') {
      const of = audioBuffers.get('official/footsteps');
      if (of && playDecoded('official/footsteps', { dest: stepBus, gain: of.norm * 0.42 * loud, rate: 0.985 + Math.random() * 0.03, durCap: 0.30, fadeOut: 0.04 })) {
        officialStats.footstep++;
        return;
      }
    }
    if (agentId) {
      const list = AGENT_FOOTSTEPS[agentId];
      if (list && list.length) {
        const key = 'footsteps/' + list[(Math.random() * list.length) | 0];
        const ent = audioBuffers.get(key);
        if (ent && playDecoded(key, { dest: stepBus, gain: ent.norm * 0.42 * loud, rate: 0.985 + Math.random() * 0.03, durCap: 0.36 })) {
          officialStats.footstep++;
          return;
        }
      }
    }
    const isMetal = surface === 'metal', isSand = surface === 'sand', isWater = surface === 'water';
    const f = isMetal ? 1700 : isSand ? 480 : isWater ? 760 : 950;
    noiseAt(c, stepBus, t0, { dur: 0.05, f, q: 0.85, peak: 0.10 * loud, f2: 420 });
    noiseAt(c, stepBus, t0, { dur: 0.035, f: f * 2.1, q: 1.1, peak: 0.04 * loud, delay: 0.014 });
    toneAt(c, stepBus, t0, { f: isMetal ? 130 : 82, f2: 48, type: 'sine', a: 0.002, d: 0.05, peak: 0.075 * loud });
  }
  // 3D 脚步（AI/远处）：HRTF Panner + stepBus
  function step3D(x, y, z, o = {}) {
    const c = ok(); if (!c) return;
    const t0 = c.currentTime;
    const loud = o.loud == null ? 1 : o.loud;
    const out = createSpatialIn(c, { x, y, z }, stepBus, 1);
    spatialStats.steps3D++;
    // 距离音量（与 HRTF 叠加但避免 30m 外完全听不到）
    const dx = x - (listenerPos.x || 0), dy = y - (listenerPos.y || 0), dz = z - (listenerPos.z || 0);
    const d = Math.hypot(dx, dy, dz);
    if (d > 26) return;
    out.gain.value = clamp(1 - (d - 2) / 34, 0.12, 1) * loud;
    if ((o.surface || 'concrete') === 'concrete') {
      const of = audioBuffers.get('official/footsteps');
      if (of && playDecoded('official/footsteps', { dest: out, gain: of.norm * 0.54, rate: 0.985 + Math.random() * 0.03, durCap: 0.32, fadeOut: 0.04 })) {
        officialStats.footstep++;
        return;
      }
    }
    if (o.agentId) {
      const list = AGENT_FOOTSTEPS[o.agentId];
      if (list && list.length) {
        const key = 'footsteps/' + list[(Math.random() * list.length) | 0];
        const ent = audioBuffers.get(key);
        if (ent && playDecoded(key, { dest: out, gain: ent.norm * 0.54, rate: 0.985 + Math.random() * 0.03, durCap: 0.38 })) {
          officialStats.footstep++;
          return;
        }
      }
    }
    const surface = o.surface || 'concrete';
    const f = surface === 'metal' ? 1700 : surface === 'sand' ? 480 : 950;
    noiseAt(c, out, t0, { dur: 0.055, f, q: 0.85, peak: 0.14, f2: 420 });
    noiseAt(c, out, t0, { dur: 0.035, f: f * 2.0, q: 1.1, peak: 0.05, delay: 0.016 });
    toneAt(c, out, t0, { f: 84, f2: 50, type: 'sine', a: 0.002, d: 0.055, peak: 0.10 });
  }
  // S16.96：官方起跳/落地音（valorstrike 从 Wwise bank 解出的 Play_FS_CombatBootMale_Jump/Land）
  function jump() {
    const c = ok(); if (!c) return;
    const ent = audioBuffers.get('official/jump');
    if (ent && playDecoded('official/jump', { dest: stepBus, gain: ent.norm * 0.58, rate: 0.985 + Math.random() * 0.03, durCap: 0.5 })) { officialStats.footstep++; return; }
    noiseAt(c, stepBus, c.currentTime, { dur: 0.07, f: 1300, q: 0.8, peak: 0.08, f2: 500 });
  }
  function land(o = {}) {
    const c = ok(); if (!c) return;
    const loud = clamp(o.loud == null ? 0.9 : o.loud, 0.25, 1.25);
    const ent = audioBuffers.get('official/land');
    if (ent && playDecoded('official/land', { dest: stepBus, gain: ent.norm * 0.72 * loud, rate: 0.985 + Math.random() * 0.03, durCap: 0.5 })) { officialStats.footstep++; return; }
    noiseAt(c, stepBus, c.currentTime, { dur: 0.09, f: 420, q: 0.7, peak: 0.14 * loud, f2: 160, type: 'lowpass' });
    toneAt(c, stepBus, c.currentTime, { f: 78, f2: 46, type: 'sine', a: 0.002, d: 0.08, peak: 0.09 * loud });
  }
  const listenerPos = { x: 0, y: 1.6, z: 0 };
  // 记录 listener 位置供 step3D 距离判断
  const _origUpdateListener = updateListener;
  function updateListenerTracked(o) {
    if (o) {
      const x = o.x ?? (o.pos && o.pos.x), y = o.y ?? (o.pos && o.pos.y), z = o.z ?? (o.pos && o.pos.z);
      if (Number.isFinite(x)) listenerPos.x = x;
      if (Number.isFinite(y)) listenerPos.y = y;
      if (Number.isFinite(z)) listenerPos.z = z;
    }
    _origUpdateListener(o);
  }

  function ui(kind = 'click') { if (kind === 'buy') { tone({ f: 880, type: 'triangle', d: 0.07, peak: 0.14 }); tone({ f: 1320, type: 'sine', d: 0.1, peak: 0.1, delay: 0.04 }); } else if (kind === 'error') tone({ f: 220, f2: 160, type: 'square', d: 0.1, peak: 0.1 }); else tone({ f: 720, type: 'sine', d: 0.05, peak: 0.09 }); }
  function plant() { if (!announcer('spikePlanted')) for (let i = 0; i < 3; i++) tone({ f: 1040 + i * 60, type: 'square', a: 0.001, d: 0.09, peak: 0.13, delay: i * 0.16 }); }
  function defuse() { for (let i = 0; i < 2; i++) tone({ f: 680 + i * 140, type: 'triangle', d: 0.12, peak: 0.14, delay: i * 0.13 }); }
  function spikeBeep(fast = false) { tone({ f: fast ? 1820 : 1380, type: 'sine', a: 0.001, d: 0.06, peak: 0.16, bus: voice }); }
  function round(win = true, side = null) {
    if (side === 'attack' || side === 'defend') announcer(side === 'attack' ? 'attackerWin' : 'defenderWin');
    if (win) { [523, 659, 784, 1047].forEach((f, i) => tone({ f, type: 'triangle', a: 0.004, d: 0.26, peak: 0.09, delay: i * 0.11, bus: voice })); }
    else { [330, 262].forEach((f, i) => tone({ f, f2: f * 0.96, type: 'sawtooth', a: 0.01, d: 0.25, peak: 0.055, delay: i * 0.14, bus: voice })); }
  }
  function matchEnd(win = true) {
    if (win) [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, type: 'triangle', a: 0.005, d: 0.42, peak: 0.16, delay: i * 0.13, bus: voice }));
    else [330, 294, 262, 196].forEach((f, i) => tone({ f, type: 'sawtooth', a: 0.008, d: 0.4, peak: 0.11, delay: i * 0.16, bus: voice }));
  }
  function setEnabled(v) { enabled = !!v; return enabled; }
  function toggle() { return setEnabled(!enabled); }

  function setVolume(k, v) {
    if (!(k in vol)) return;
    vol[k] = clamp01(v);
    if (k === 'master' && master) master.gain.value = vol.master;
    else if (k === 'sfx') {
      if (sfx) sfx.gain.value = vol.sfx;
      if (stepBus) stepBus.gain.value = vol.sfx;
      if (killBus) killBus.gain.value = Math.min(1.25, vol.sfx * 1.12);
      if (ambBus) ambBus.gain.value = vol.sfx * 0.7;
    } else if (k === 'voice' && voice) voice.gain.value = vol.voice;
    else if (k === 'music' && music) music.gain.value = vol.music;
  }
  // S16.7：同一页面内卸载对局场景时关闭本实例的 AudioContext
  function dispose() {
    try { if (ctx && ctx.state !== 'closed') ctx.close(); } catch (_) {}
    ctx = null; master = comp = sfx = stepBus = voice = killBus = ambBus = music = null;
    enabled = false; unlocked = false; listenerSet = false;
    sampleCache.clear(); voiceCache.clear(); audioBuffers.clear(); loading.clear(); failedLoads.clear();
  }
  return {
    unlock, shot, reload, equip, empty, hit, kill, multikill, hurt, shieldBreak, explosion, ability, footstep, step3D, jump, land, preloadAgentSamples, updateListener: updateListenerTracked, ui, plant, defuse, spikeBeep, round, matchEnd, announcer, agentVoice, setEnabled, toggle, setVolume, dispose,
    get enabled() { return enabled; }, get unlocked() { return unlocked; },
    get state() {
      return {
        available: !!AC, created: !!ctx, state: ctx ? ctx.state : 'none', enabled, unlocked, lastKill: lastKillN, shots: shotCount,
        samples: { ...samplePlays, byName: { ...samplePlays.byName } },
        voice: { ...voicePlays, byName: { ...voicePlays.byName } },
        volume: { ...vol },
        guns: { sampled: gunStats.sampled, fallback: gunStats.fallback, lastKey: gunStats.lastKey, lastMode: gunStats.lastMode, loaded: [...gunStats.loaded], failed: [...gunStats.failed], pending: [...loading.keys()] },
        kills: { ...killStats },
        official: { ...officialStats },
        spatial: { ...spatialStats },
        abilities: abilityCount,
        bus: { compressor: !!comp, kill: !!killBus, step: !!stepBus, listener: listenerSet },
      };
    },
  };
}