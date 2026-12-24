// S17.01 开局购买阶段出生屏障（不是壹决 C 技能墙）
// 官方 Ascent 蓝本数据：屏障位置按官方 navigation.json 的真实闸口收口坐标校准（攻方 2 道、守方 3 道）；
// 材质使用官方解包贴图 assets/particles/cascade/tex/：
//   SEQ_Q_HexaPatterning_TFX.webp（六边晶格）、SEQ_C_Shield_Gradients_A_T.webp（晶面渐变）、
//   1de1d3_tex_scanLines_gradient_01.webp（扫描线渐变）
// 外观按官方购买阶段屏障：半透明冰蓝/淡紫雾面 + 白色高亮边框/底边 + 细密蜂窝纹 + 全息流动光带。
import * as THREE from 'three';

const TEX_BASE = 'assets/particles/cascade/tex/';
const TEX_URLS = {
  hex: TEX_BASE + 'SEQ_Q_HexaPatterning_TFX.webp',
  crystal: TEX_BASE + 'SEQ_C_Shield_Gradients_A_T.webp',
  scan: TEX_BASE + '1de1d3_tex_scanLines_gradient_01.webp',
};

const BARRIER_HEIGHT = 4.8;

// 攻方 / 守方出生点闸口（世界坐标，与官方 navigation.json 的可行走面收口一致）
// axis='z'：墙沿 X 展开，放在 z=pos；axis='x'：墙沿 Z 展开，放在 x=pos
const ASCENT_WALLS = {
  attack: [
    // B Lobby → B Main 闸口（导航收口 x -19.2..-15.5 @ z=26.8）
    { axis: 'z', a: -20.3, b: -14.3, pos: 27.15, y: 6.55, h: BARRIER_HEIGHT },
    // 攻方出生点 → Mid Top / A Lobby 闸口（导航收口 x 29.5..33.2 @ z=31..32）
    { axis: 'z', a: 27.7, b: 35.0, pos: 32.9, y: 9.02, h: BARRIER_HEIGHT },
  ],
  defend: [
    // 守方出生点 → B Main / B 点闸口（导航收口 x≈-13，z -44..-39）
    { axis: 'x', a: -44.3, b: -38.7, pos: -13.1, y: 7.05, h: BARRIER_HEIGHT },
    // 守方出生点 → Mid Market 闸口（导航收口 x -6.5..5.5 @ z=-37，闸口前沿 z≈-39）
    { axis: 'z', a: -8.3, b: 6.6, pos: -38.9, y: 8.02, h: BARRIER_HEIGHT },
    // 守方出生点 → A Garden / A 点闸口（导航收口 z -52..-46 @ x=9）
    { axis: 'x', a: -52.0, b: -45.8, pos: 8.95, y: 9.0, h: BARRIER_HEIGHT },
  ],
};

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform sampler2D tHex;
uniform sampler2D tCrystal;
uniform sampler2D tScan;
uniform vec2 uTile;
uniform float uTime;
uniform float uFade;
uniform float uDissolve;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  float h = uv.y;

  // 官方蓝白屏障底色：底部冰白 → 中部蓝紫雾面 → 顶部淡蓝
  vec3 low = vec3(0.86, 0.95, 1.0);
  vec3 mid = vec3(0.50, 0.68, 1.0);
  vec3 high = vec3(0.70, 0.83, 1.0);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.55, h));
  col = mix(col, high, smoothstep(0.55, 1.0, h));
  col = mix(col, vec3(0.84, 0.93, 1.0), 0.24);

  // 官方晶面贴图：室内磨砂，随视角斜向缓动
  vec2 cuv = vec2(uv.x * uTile.x, h * uTile.y) * 0.42 + vec2(uTime * 0.012, -uTime * 0.018);
  float crystal = texture2D(tCrystal, cuv).r;
  col += vec3(0.10, 0.15, 0.24) * crystal;

  // 大块斜向流光带（官方屏障内缓慢游走的亮雾）
  float wave = sin((uv.x * 1.7 + h * 2.6) * 3.14159 - uTime * 1.15) * 0.5 + 0.5;
  float wave2 = sin((uv.x * 3.5 - h * 1.3) * 3.14159 + uTime * 0.72) * 0.5 + 0.5;
  col += vec3(0.11, 0.16, 0.25) * (wave * 0.55 + wave2 * 0.28);

  // 官方六边晶格贴图：细密蜂窝纹
  vec2 huv = uv * uTile * 1.35;
  float hex = texture2D(tHex, huv).r;
  float hexLine = smoothstep(0.30, 0.80, hex);
  col += vec3(0.46, 0.68, 1.0) * hexLine * 0.20;

  // 官方扫描线渐变贴图：竖向流动的细扫描条
  float scan = texture2D(tScan, vec2(0.5, fract(h * 1.35 - uTime * 0.075))).g;
  float scanFine = texture2D(tScan, vec2(0.5, fract(h * 17.0 - uTime * 0.35))).g;
  col += vec3(0.22, 0.34, 0.56) * (scan * 0.10 + scanFine * 0.07);

  // 白色高亮边框：左右竖边 + 底部主光带 + 顶部细边
  float edgeX = (1.0 - smoothstep(0.0, 0.070, uv.x)) + (1.0 - smoothstep(0.0, 0.070, 1.0 - uv.x));
  float edgeBot = 1.0 - smoothstep(0.0, 0.115, h);
  float edgeTop = smoothstep(0.962, 1.0, h);
  float frame = edgeX + edgeBot * 1.2 + edgeTop * 0.7;
  col += vec3(0.95, 0.99, 1.0) * frame * 1.9;

  // 底部外侧柔光（贴地亮晕）
  col += vec3(0.55, 0.82, 1.0) * exp(-h * 14.0) * 0.45;

  float alpha = 0.63 + crystal * 0.08 + hexLine * 0.06 + wave * 0.04
              + edgeX * 0.36 + edgeBot * 0.42 + edgeTop * 0.20;

  // 消散：购买阶段结束，从下往上闪亮化开
  if (uDissolve > 0.0) {
    float n = crystal * 0.30 + hexLine * 0.18;
    float front = uDissolve * 1.25 - 0.12;
    float alive = 1.0 - smoothstep(front - 0.10, front + 0.12, h + n * 0.35);
    float burn = (1.0 - smoothstep(0.0, 0.10, abs((h + n * 0.35) - front))) * 0.55;
    col += vec3(0.75, 0.92, 1.0) * burn;
    alpha = alpha * alive + burn * 0.45;
  }

  alpha = clamp(alpha * uFade, 0.0, 1.0);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let _textures = null;
let _texPromise = null;

function loadTextures() {
  if (_textures) return _textures;
  const loader = new THREE.TextureLoader();
  const mk = (url, repeat) => {
    const t = loader.load(url);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  _textures = {
    hex: mk(TEX_URLS.hex, true),
    crystal: mk(TEX_URLS.crystal, true),
    scan: mk(TEX_URLS.scan, true),
  };
  return _textures;
}

export function preloadBuyBarrier() {
  if (_texPromise) return _texPromise;
  const tex = loadTextures();
  const loader = new THREE.TextureLoader();
  _texPromise = Promise.all(Object.values(TEX_URLS).map((url) => new Promise((resolve) => {
    loader.load(url, () => resolve(true), undefined, () => resolve(false));
  }))).then((ok) => ({ ok: ok.every(Boolean), textures: tex }));
  return _texPromise;
}

function makeMaterial(width, height, shared) {
  const tex = shared || loadTextures();
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      tHex: { value: tex.hex },
      tCrystal: { value: tex.crystal },
      tScan: { value: tex.scan },
      uTile: { value: new THREE.Vector2(Math.max(1, width / 1.05), Math.max(1, height / 1.05)) },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uDissolve: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  return mat;
}

function normalizeWall(def, spawn, id) {
  const sgnZ = Math.sign(spawn.z - def.pos) || 1;
  const sgnX = Math.sign(spawn.x - def.pos) || 1;
  if (def.axis === 'z') {
    const cx = (def.a + def.b) / 2, cz = def.pos;
    return {
      id, cx, cz, nx: 0, nz: sgnZ,
      half: Math.abs(def.b - def.a) / 2,
      width: Math.abs(def.b - def.a), y: def.y, h: def.h || BARRIER_HEIGHT,
      rotationY: 0,
    };
  }
  const cx = def.pos, cz = (def.a + def.b) / 2;
  return {
    id, cx, cz, nx: sgnX, nz: 0,
    half: Math.abs(def.b - def.a) / 2,
    width: Math.abs(def.b - def.a), y: def.y, h: def.h || BARRIER_HEIGHT,
    rotationY: Math.PI / 2,
  };
}

function buildRing(spawn, radius, team, height) {
  const walls = [];
  const segs = 28;
  const step = (Math.PI * 2) / segs;
  const halfChord = radius * Math.sin(step / 2);
  const centerR = radius * Math.cos(step / 2);
  for (let i = 0; i < segs; i++) {
    const th = i * step;
    const cx = spawn.x + Math.cos(th) * centerR;
    const cz = spawn.z + Math.sin(th) * centerR;
    walls.push({
      id: `${team}-ring-${i}`,
      cx, cz, nx: -Math.cos(th), nz: -Math.sin(th),
      half: halfChord + 0.06,
      width: halfChord * 2 + 0.18,
      y: (spawn.y || 0) - 0.05, h: height,
      rotationY: -(th + Math.PI / 2),
      ring: true, team,
    });
  }
  return walls;
}

function buildAscentWalls(spawns) {
  const walls = [];
  for (const team of ['attack', 'defend']) {
    const spawn = spawns[team];
    for (let i = 0; i < ASCENT_WALLS[team].length; i++) {
      const w = normalizeWall(ASCENT_WALLS[team][i], spawn, `${team}-${i}`);
      w.team = team;
      walls.push(w);
    }
  }
  return walls;
}

export function createBuyBarrier({ mapId, map, scene }) {
  if (!map || !map.spawns || !scene) return null;
  const spawns = {
    attack: map.spawns.attack || map.spawns.attacker || map.spawns.attackSpawn,
    defend: map.spawns.defend || map.spawns.defender || map.spawns.defendSpawn,
  };
  if (!spawns.attack || !spawns.defend) return null;

  const isAscent = mapId === 'ascent' && map.official;
  const walls = isAscent ? buildAscentWalls(spawns) : [
    ...buildRing(spawns.attack, 23.5, 'attack', 4.0),
    ...buildRing(spawns.defend, 23.5, 'defend', 4.0),
  ];

  const group = new THREE.Group();
  group.name = 'buy-phase-barriers';
  scene.add(group);

  const sharedRingMat = (!isAscent) ? makeMaterial(1, 1) : null;
  const byTeam = { attack: [], defend: [] };
  for (const w of walls) {
    const geo = new THREE.PlaneGeometry(w.width, w.h);
    const mat = w.ring ? sharedRingMat : makeMaterial(w.width, w.h);
    if (w.ring) mat.uniforms.uTile.value.set(Math.max(1, w.width / 1.05), Math.max(1, w.h / 1.05));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'buy-barrier-' + w.id;
    mesh.position.set(w.cx, w.y + w.h / 2 - 0.10, w.cz);
    mesh.rotation.y = w.rotationY;
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    group.add(mesh);
    const rec = { ...w, mesh, mat };
    byTeam[w.team].push(rec);
  }

  const materials = new Set();
  for (const t of ['attack', 'defend']) for (const w of byTeam[t]) materials.add(w.mat);
  const state = { visible: true, dissolve: 0, fade: 1, phase: 'buy', time: 0 };

  function setAll(visible) {
    group.visible = visible;
  }

  function update(dt, phase) {
    state.time += dt;
    if (phase === 'buy') {
      state.phase = 'buy';
      state.dissolve = 0;
      state.fade = 1;
      state.visible = true;
      setAll(true);
    } else {
      if (state.visible) {
        if (state.phase === 'buy') { state.phase = 'end'; state.dissolve = 0.0001; }
        state.dissolve = Math.min(1.18, state.dissolve + dt / 0.55);
        if (state.dissolve >= 1.15) { state.visible = false; setAll(false); }
      }
    }
    for (const mat of materials) {
      mat.uniforms.uTime.value = state.time;
      mat.uniforms.uFade.value = state.fade;
      mat.uniforms.uDissolve.value = state.phase === 'buy' ? 0 : state.dissolve;
    }
  }

  // 人类第一人称移动碰撞：按闸口线段把玩家挡在出生区一侧（替代原 23.5m 隐形圆形空气墙）
  function collide(x, z, side, radius = 0.48) {
    const list = byTeam[side === 'attack' ? 'attack' : 'defend'];
    let nx = x, nz = z, hit = false;
    for (let iter = 0; iter < 2; iter++) {
      for (const w of list) {
        const dx = nx - w.cx, dz = nz - w.cz;
        const lateral = dx * (-w.nz) + dz * w.nx; // 沿墙方向
        if (Math.abs(lateral) > w.half + radius) continue;
        const d = dx * w.nx + dz * w.nz; // 朝出生区一侧为正
        if (d < radius) {
          nx += w.nx * (radius - d);
          nz += w.nz * (radius - d);
          hit = true;
        }
      }
    }
    return { x: nx, z: nz, hit };
  }

  // 初始就是购买阶段：先显示
  update(0, 'buy');

  return {
    group,
    walls: byTeam,
    state,
    isAscent,
    update,
    collide,
    setVisible(v) { state.visible = v; group.visible = v; },
  };
}