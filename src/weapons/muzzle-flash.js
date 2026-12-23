// S16.63b 枪口焰：按官方实机参考（vandal_hip_fire.jpg）做成「紧贴枪口、短促尖锐的不对称爆闪」：
//   · 外层焰舌用普通混合（NormalBlending）上饱和橙红/珊瑚色，避免在亮墙背景上被加色冲成白团
//   · 白热内焰/焰心用加色混合叠出黄白高温中心
//   · 主焰 + 上挑/下斜/近侧/远侧 4 根细尖刺，全部从枪口根部发散、前向为主；逐发随机滚转/长度/显隐
//   · 小尺寸径向柔光晕（绝无星形/十字贴图）、3D 白热焰心、6 颗火星、3 团柔和硝烟贴图
import * as THREE from 'three';

const VERT = /* glsl */`
attribute float aT;
varying float vT;
varying float vFres;
void main() {
  vT = aT;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vec3 v = normalize(-mv.xyz);
  vFres = abs(dot(n, v));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uOpacity;
uniform float uPower;
uniform float uSolid;
varying float vT;
varying float vFres;
void main() {
  float k = clamp(1.0 - vT, 0.0, 1.0);
  float body = pow(k, uPower);
  vec3 col = mix(uColor, uCore, pow(k, 2.3));
  float edge = smoothstep(0.02, 0.60, vFres);
  float a = body * uOpacity * (uSolid + (1.0 - uSolid) * edge);
  col *= 0.84 + 0.46 * k;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

function makeGlowTexture(size = 64, power = 2.2) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
    const r = Math.min(1, Math.hypot(dx, dy));
    const a = Math.pow(1 - r, power);
    const k = (y * size + x) * 4;
    data[k] = 255; data[k + 1] = 255; data[k + 2] = 255; data[k + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function makeSmokeTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
    const r = Math.min(1, Math.hypot(dx, dy));
    const lobe = 0.72 + 0.28 * Math.sin(dx * 5.3 + dy * 3.7) * Math.sin(dy * 6.1 - dx * 2.3);
    const a = Math.pow(Math.max(0, 1 - r), 1.7) * lobe;
    const k = (y * size + x) * 4;
    data[k] = 255; data[k + 1] = 255; data[k + 2] = 255; data[k + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/**
 * 焰舌几何：沿 +X，t=0 贴枪口、t=1 收成尖刺。
 * prof(t) 在根部 15%~30% 处鼓腰，随后按 (1-t)^0.78 快速收尖；bend 让焰舌略微上翘/弯曲；
 * 截面按方位加 3/5 次谐波扰动，flatY/flatZ 压扁拉宽，避免规则圆锥观感。
 */
function jetGeometry(length, radius, seed = 0, { radial = 14, rings = 18, flatY = 0.8, flatZ = 1.08, bend = 0 } = {}) {
  const pos = [], aT = [], uv = [], idx = [];
  const ph1 = seed * 2.7, ph2 = seed * 5.1;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const bulge = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.50)), 1.35);
    const prof = (0.26 + 0.98 * bulge) * Math.pow(1 - t, 0.64);
    const x = t * length;
    const cy = bend * length * t * t;
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      const wob = 1 + 0.17 * Math.sin(ang * 3 + ph1 + t * 4.5) + 0.07 * Math.sin(ang * 5 - ph2 - t * 7);
      const r = radius * prof * wob;
      pos.push(x, cy + Math.cos(ang) * r * flatY, Math.sin(ang) * r * flatZ);
      aT.push(t); uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

function jetMaterial(color, core, opacity, power = 1.45, { additive = false, solid = 0.42 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uCore: { value: new THREE.Color(core) },
      uOpacity: { value: opacity },
      uPower: { value: power },
      uSolid: { value: solid },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

export function createMuzzleFlash() {
  const group = new THREE.Group();
  group.name = 'muzzleFlash';
  group.visible = false;

  const flashGroup = new THREE.Group(); flashGroup.name = 'flashCore';
  const smokeGroup = new THREE.Group(); smokeGroup.name = 'flashSmoke';
  const sparkGroup = new THREE.Group(); sparkGroup.name = 'flashSparks';
  group.add(flashGroup, sparkGroup, smokeGroup);

  const glowTex = makeGlowTexture(64, 2.2);
  const smokeTex = makeSmokeTexture(64);
  const jets = [];

  function addJet({ length, radius, dir = [1, 0, 0], color, core, opacity, power = 1.45, offset = 0, seed = 1, flatY = 0.8, flatZ = 1.08, bend = 0, additive = false, solid = 0.42 }) {
    const mat = jetMaterial(color, core, opacity, power, { additive, solid });
    const mesh = new THREE.Mesh(jetGeometry(length, radius, seed, { flatY, flatZ, bend }), mat);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...dir).normalize());
    mesh.position.x = offset;
    mesh.frustumCulled = false; mesh.renderOrder = 22;
    flashGroup.add(mesh);
    jets.push({ mesh, mat, baseOpacity: opacity, lenScale: 1 });
    return mesh;
  }

  // 外层主焰：普通混合的橙红/珊瑚色尖刺，略带弧度（官方是前向长刺而不是圆叶）
  addJet({ length: 0.40, radius: 0.032, color: 0xff5622, core: 0xffd07c, opacity: 0.95, power: 1.35, seed: 1, flatY: 0.72, flatZ: 1.36, bend: 0.06, solid: 0.24 });
  // 上挑尖刺（偏离枪管轴约 32°）
  const topJet = addJet({ length: 0.150, radius: 0.0135, dir: [0.68, 0.70, 0.18], bend: 0.10, color: 0xff5e26, core: 0xffcc74, opacity: 0.88, power: 1.55, seed: 3, offset: 0.005, flatY: 0.74, flatZ: 1.0, solid: 0.18 });
  // 下斜尖刺（朝下前方约 35°）
  const lowJet = addJet({ length: 0.135, radius: 0.0120, dir: [0.66, -0.72, 0.20], bend: -0.10, color: 0xff5a22, core: 0xffc86c, opacity: 0.86, power: 1.6, seed: 4, offset: 0.006, flatY: 0.72, flatZ: 0.95, solid: 0.18 });
  // 近侧短尖刺（靠镜头一侧逸出）
  const sideJet = addJet({ length: 0.095, radius: 0.0105, dir: [0.36, 0.08, 0.92], color: 0xff6a2a, core: 0xffd080, opacity: 0.76, power: 1.65, seed: 5, offset: 0.008, flatY: 0.7, flatZ: 0.9, solid: 0.18 });
  // 远侧细小尖刺（右上前方）
  const farJet = addJet({ length: 0.085, radius: 0.0088, dir: [0.44, 0.70, -0.56], color: 0xff6428, core: 0xffcf7e, opacity: 0.70, power: 1.7, seed: 6, offset: 0.008, flatY: 0.7, flatZ: 0.9, solid: 0.16 });
  // 白热内焰：加色叠出高温黄白中心
  addJet({ length: 0.195, radius: 0.0145, color: 0xff9a2c, core: 0xfff2cc, opacity: 0.86, power: 1.35, seed: 2, flatY: 0.78, flatZ: 1.08, additive: true, solid: 0.18 });
  // 根部白热短核（贴着制退器喷口）
  addJet({ length: 0.058, radius: 0.0185, color: 0xffc66a, core: 0xfff8dc, opacity: 0.86, power: 1.0, seed: 7, flatY: 0.8, flatZ: 1.05, additive: true, solid: 0.32 });

  // 3D 白热焰心（小椭球）
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffe6b4, transparent: true, opacity: 0.84, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, toneMapped: false,
  });
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.020, 14, 10), coreMat);
  coreMesh.scale.set(1.35, 0.78, 0.88); coreMesh.position.x = 0.018;
  coreMesh.renderOrder = 23; coreMesh.frustumCulled = false;
  flashGroup.add(coreMesh);

  // 柔光核 / 外晕（径向渐变 Sprite，小尺寸，只做 bloom 光晕，不含星形图案）
  function addGlow(color, opacity, baseSize, x) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(baseSize); sp.position.x = x; sp.renderOrder = 24;
    flashGroup.add(sp);
    return { sp, mat, baseOpacity: opacity, baseSize };
  }
  const haloTip = addGlow(0xff5a1e, 0.30, 0.20, 0.062);
  const haloMid = addGlow(0xff8a3a, 0.18, 0.12, 0.036);
  const glowCore = addGlow(0xffdf9e, 0.48, 0.068, 0.018);

  // S16.64：枪口爆闪核心（两枚大尺寸径向 Sprite，只亮 1~2 帧后急速衰减）——
  // 解决「像打火机」：开火瞬间整团爆亮一下，再留下尖刺焰舌尾迹
  function addBloom(color, opacity) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    });
    const sp = new THREE.Sprite(mat); sp.renderOrder = 26; sp.visible = false;
    flashGroup.add(sp);
    return { sp, mat, baseOpacity: opacity, baseSize: 0.3 };
  }
  const bloomWhite = addBloom(0xfff0cc, 0.68);
  const bloomWarm = addBloom(0xff9a48, 0.32);
  const bloomWide = addBloom(0xff6a22, 0.15);

  // 火星：6 颗前向/侧向飞出的亮点
  const sparks = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xffd27a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.renderOrder = 25;
    sparkGroup.add(sp);
    sparks.push({ sp, mat, vx: 0, vy: 0, vz: 0, life: 0, total: 0.2, ox: 0, oy: 0, oz: 0, size: 0.02 });
  }

  // 硝烟：3 团柔和烟团贴图 Sprite
  const smokes = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex, color: 0x8f8b84, transparent: true, opacity: 0,
      depthWrite: false, depthTest: true, toneMapped: false,
      blending: THREE.NormalBlending, rotation: 0,
    });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.renderOrder = 20;
    smokeGroup.add(sp);
    smokes.push({ sp, mat, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: 0, rot: 0, size: 0.12 });
  }

  let life = 0, total = 0.07;
  let smokeLife = 0; const smokeTotal = 0.34;
  let sparkLife = 0; const sparkTotal = 0.22;
  let baseScale = 1;

  function flash(scale = 1) {
    baseScale = Math.max(0.2, scale) * (0.94 + Math.random() * 0.14);
    total = 0.068 + Math.random() * 0.018;
    life = total;
    group.visible = true; flashGroup.visible = true;

    // 每发随机：滚转 + 各火舌长度/显隐变化
    flashGroup.rotation.x = (Math.random() - 0.5) * 1.25;
    flashGroup.scale.setScalar(baseScale * 1.16);
    for (const j of jets) {
      j.mesh.visible = true;
      j.mesh.scale.set(1, 1, 1);
      j.lenScale = 0.88 + Math.random() * 0.26;
      j.mat.uniforms.uOpacity.value = j.baseOpacity;
    }
    topJet.visible = Math.random() < 0.94;
    lowJet.visible = Math.random() < 0.90;
    sideJet.visible = Math.random() < 0.72;
    farJet.visible = Math.random() < 0.60;
    jets[2].lenScale = 0.82 + Math.random() * 0.40;
    jets[3].lenScale = 0.80 + Math.random() * 0.40;
    jets[4].lenScale = 0.75 + Math.random() * 0.45;
    jets[5].lenScale = 0.75 + Math.random() * 0.45;
    coreMat.opacity = 0.84;
    // 爆闪：首帧最大最亮
    const bs = baseScale * (0.92 + Math.random() * 0.18);
    bloomWhite.baseSize = 0.155 * bs; bloomWarm.baseSize = 0.235 * bs; bloomWide.baseSize = 0.34 * bs;
    bloomWhite.sp.position.set(0.030, 0, 0); bloomWarm.sp.position.set(0.040, 0, 0); bloomWide.sp.position.set(0.055, 0, 0);
    for (const b of [bloomWhite, bloomWarm, bloomWide]) {
      b.sp.visible = true; b.mat.opacity = b.baseOpacity; b.sp.scale.setScalar(b.baseSize);
    }
    for (const g of [haloTip, haloMid, glowCore]) {
      g.mat.opacity = g.baseOpacity; g.sp.visible = true;
      g.sp.scale.setScalar(g.baseSize * baseScale * (0.94 + Math.random() * 0.14));
    }

    // 火星
    sparkLife = sparkTotal;
    for (const s of sparks) {
      s.total = 0.12 + Math.random() * 0.14; s.life = s.total;
      const a = Math.random() * Math.PI * 2;
      s.vx = 1.1 + Math.random() * 2.2;
      s.vy = Math.sin(a) * (0.30 + Math.random() * 0.55) + 0.08;
      s.vz = Math.cos(a) * (0.30 + Math.random() * 0.55);
      s.ox = 0.015; s.oy = (Math.random() - 0.5) * 0.02; s.oz = (Math.random() - 0.5) * 0.02;
      s.size = (0.016 + Math.random() * 0.014) * baseScale;
      s.sp.position.set(s.ox, s.oy, s.oz); s.sp.visible = true; s.sp.scale.setScalar(s.size);
      s.mat.opacity = 0.95;
    }

    // 硝烟
    smokeLife = smokeTotal;
    for (let i = 0; i < smokes.length; i++) {
      const s = smokes[i];
      s.ox = 0.025 + i * 0.025; s.oy = (Math.random() - 0.5) * 0.03; s.oz = (Math.random() - 0.5) * 0.03;
      s.vx = 0.38 + i * 0.08 + Math.random() * 0.12; s.vy = 0.10 + Math.random() * 0.10; s.vz = (Math.random() - 0.5) * 0.16;
      s.rot = Math.random() * 6.28; s.size = (0.10 + i * 0.03) * baseScale;
      s.sp.position.set(s.ox, s.oy, s.oz); s.sp.material.rotation = s.rot;
      s.sp.scale.setScalar(s.size); s.sp.visible = true; s.mat.opacity = 0;
    }
  }

  function update(dt) {
    if (life > 0) {
      life -= dt;
      if (life <= 0) {
        life = 0; coreMat.opacity = 0;
        for (const j of jets) { j.mat.uniforms.uOpacity.value = 0; j.mesh.visible = false; }
        for (const g of [haloTip, haloMid, glowCore]) { g.mat.opacity = 0; g.sp.visible = false; }
        for (const b of [bloomWhite, bloomWarm, bloomWide]) { b.mat.opacity = 0; b.sp.visible = false; }
        flashGroup.visible = false;
      } else {
        const k = life / total;                 // 1 → 0
        const fade = k > 0.40 ? 1 : Math.pow(k / 0.40, 0.75);
        const punch = 1 + 0.14 * k * k;       // 首帧最粗，快速收束
        flashGroup.scale.setScalar(baseScale * punch);
        for (const j of jets) {
          j.mat.uniforms.uOpacity.value = j.baseOpacity * fade;
          if (j.mesh.visible) j.mesh.scale.x = j.lenScale * (0.94 + 0.08 * (1 - k));
        }
        coreMat.opacity = 0.84 * fade;
        // 爆闪比焰舌衰减更快：k 的 2.6 次方，前 30% 生命周期最亮，随后只剩余焰
        const burst = Math.pow(k, 3.2);
        const burstGrow = 0.92 + 0.28 * (1 - k);
        for (const b of [bloomWhite, bloomWarm, bloomWide]) {
          b.mat.opacity = b.baseOpacity * burst;
          b.sp.scale.setScalar(b.baseSize * burstGrow);
          if (burst < 0.01) b.sp.visible = false;
        }
        for (const g of [haloTip, haloMid, glowCore]) {
          g.mat.opacity = g.baseOpacity * fade;
          g.sp.scale.setScalar(g.baseSize * baseScale * (0.94 + 0.16 * (1 - k)));
        }
      }
    }
    if (sparkLife > 0) {
      sparkLife -= dt;
      for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) { s.sp.visible = false; s.mat.opacity = 0; continue; }
        s.ox += s.vx * dt; s.oy += s.vy * dt; s.oz += s.vz * dt;
        s.vy -= 2.2 * dt;
        s.sp.position.set(s.ox, s.oy, s.oz);
        const kk = s.life / s.total;
        s.mat.opacity = 0.95 * kk;
        s.sp.scale.setScalar(s.size * (0.55 + 0.55 * kk) * baseScale);
      }
      if (sparkLife <= 0) { for (const s of sparks) { s.sp.visible = false; s.mat.opacity = 0; } sparkLife = 0; }
    }
    if (smokeLife > 0) {
      smokeLife -= dt;
      const k = Math.max(0, smokeLife / smokeTotal);
      for (const s of smokes) {
        s.ox += s.vx * dt; s.oy += s.vy * dt; s.oz += s.vz * dt;
        s.sp.position.set(s.ox, s.oy, s.oz);
        const grow = 0.75 + (1 - k) * 1.9;
        s.sp.scale.setScalar(s.size * grow * baseScale);
        s.sp.material.rotation = s.rot + (1 - k) * 0.8;
        const a = Math.pow(k, 1.1) * Math.min(1, (1 - k) * 8 + 0.25);
        s.mat.opacity = 0.16 * a;
        if (smokeLife <= 0) { s.sp.visible = false; s.mat.opacity = 0; }
      }
      if (smokeLife <= 0) smokeLife = 0;
    }
    if (life <= 0 && sparkLife <= 0 && smokeLife <= 0) group.visible = false;
  }

  return { group, flash, update, get active() { return life > 0 && group.visible; } };
}