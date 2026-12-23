// S16.85 镭切 EX.O Edge Lv2 官方挥砍特效：直接加载 Riot 13.11 客户端解包的官方刀光网格
//   assets/weapons/official/exo/vfx/models/*.glb（Melee_Hologram_Swipe_A/C/D、Alt_F、Equip_B）
//   assets/weapons/official/exo/vfx/tex/*.png（官方 Attack_TrailLight 系列遮罩）
// 坐标系：网格顶点为官方第一人称相机空间原始坐标（cm→m），这里居中原点后按官方展示片画面构图摆到相机前。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const VFX_BASE = 'assets/weapons/official/exo/vfx/';
const TEX = {
  detail: 'Melee_Hologram_Attack_TrailLight_F_Tex',
  detailI: 'Melee_Hologram_Attack_TrailLight_I_Tex',
  detailJ: 'Melee_Hologram_Attack_TrailLight_J_Tex',
  detailC: 'Melee_Hologram_Attack_TrailLight_c_Tex',
  glow: 'Melee_Hologram_Attack_TrailLight_D_Tex',
};
// 每套官方动作对应的官方刀光网格（来自官方 FXC_Melee_Hologram_Attack/N_Lv2 引用的 Swipe 粒子资产）
export const EXO_SWIPE_DEFS = {
  // S16.87：Swipe 网格是官方粒子里的细条全息破片，只作刀刃旁一小段快速闪过的辅助线路；缩小并贴近挥砍区，不再铺满半屏
  light1: { model: 'Melee_Hypedragon_Hologram_Swipe_D_01', detail: TEX.detail, life: 0.22, pos: [0.02, -0.10, -1.18], rot: [0, 0.08, 0.95], scale: 0.40 },
  light2: { model: 'Melee_Hypedragon_Hologram_Swipe_C_01', detail: TEX.detail, life: 0.24, pos: [0.04, -0.06, -1.16], rot: [0, -0.10, -0.46], scale: 0.42 },
  light3: { model: 'Melee_Hypedragon_Hologram_Swipe_D_01', detail: TEX.detail, life: 0.24, pos: [0.02, 0.00, -1.16], rot: [0, 0.08, 0.20], scale: 0.44 },
  light4: { model: 'Melee_Hypedragon_Hologram_Swipe_C_01', detail: TEX.detail, life: 0.22, pos: [0.04, -0.08, -1.18], rot: [0, -0.12, -0.95], scale: 0.42 },
  heavy: { model: 'Melee_Hypedragon_Hologram_Alt_F_01', detail: TEX.detail, life: 0.30, pos: [0.00, -0.02, -1.14], rot: [0, 0.06, 0.14], scale: 0.54, glowBoost: 1.4 },
  equip: { model: 'Melee_Hologram_Equip_B_01', detail: TEX.detail, life: 0.28, pos: [0.20, -0.16, -1.12], rot: [0.18, 0.18, 0.0], scale: 0.36 },
};

function makeSwipeMaterial(tex, kind) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex }, uAlpha: { value: 1 }, uT: { value: 0 }, uMode: { value: kind === 'glow' ? 1 : 0 },
      uMin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: `attribute vec4 aCol; varying float vA; varying vec3 vP; void main(){ vA=aCol.a; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float uAlpha; uniform float uT; uniform float uMode; uniform vec3 uMin; uniform vec3 uSize;
      varying float vA; varying vec3 vP;
      void main(){
        // 官方网格 UV0 在解包时被压平：与已验证预览一致，用网格 XY 包围盒归一化重建 UV（官方遮罩是整条斜向刀光形状）
        vec2 uv = vec2((vP.x - uMin.x) / max(0.0001, uSize.x), (vP.y - uMin.y) / max(0.0001, uSize.y));
        uv.x += uT * 0.06;
        float m = texture2D(map, uv).r;
        float core = smoothstep(0.02, 0.92, m);
        vec3 dark = vec3(0.24, 0.06, 0.62);
        vec3 light = vec3(0.96, 0.58, 1.0);
        vec3 c = mix(dark, light, core);
        c += vec3(1.0, 0.86, 1.0) * pow(core, 2.6) * 1.25;
        if (uMode > 0.5) { c = mix(vec3(0.36, 0.08, 0.95), vec3(0.85, 0.45, 1.0), m); }
        float a = (uMode > 0.5 ? m * 1.15 : clamp(m * 1.85, 0.0, 1.0)) * uAlpha * (0.55 + 0.45 * vA);
        if (a < 0.004) discard;
        gl_FragColor = vec4(c * (uMode > 0.5 ? 0.9 : 1.15 + core * 1.2), a);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
}

export function createExoSwipeFX() {
  const group = new THREE.Group();
  group.name = 'exo-official-swipe-fx';
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  const loadTex = (name) => {
    if (texCache.has(name)) return texCache.get(name);
    const p = new Promise((res) => texLoader.load(VFX_BASE + 'tex/' + name + '.png', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; res(t); }, undefined, () => res(null)));
    texCache.set(name, p); return p;
  };
  const entries = {};
  let glowTexPromise = null;
  const getGlowTex = () => (glowTexPromise || (glowTexPromise = loadTex(TEX.glow)));

  for (const [kind, def] of Object.entries(EXO_SWIPE_DEFS)) {
    entries[kind] = { def, ready: false, pivots: [] };
    (async () => {
      try {
        const [gltf, detailTex, glowTex] = await Promise.all([
          loader.loadAsync(VFX_BASE + 'models/' + def.model + '.glb'),
          loadTex(def.detail), getGlowTex(),
        ]);
        let srcGeo = null;
        gltf.scene.traverse((o) => { if (o.isMesh && !srcGeo) srcGeo = o.geometry; });
        if (!srcGeo) return;
        const geo = srcGeo.clone();
        // 解包 GLB 的顶点色（uint8 RN）→ float 属性，兼容无顶点色网格
        const col = geo.attributes.color;
        if (col) {
          const n = geo.attributes.position.count, arr = new Float32Array(n * 4);
          const inv = col.array instanceof Uint8Array ? 1 / 255 : (col.array instanceof Uint16Array ? 1 / 65535 : 1);
          for (let i = 0; i < n; i++) {
            const a = col.getX(i) * inv, b = col.getY(i) * inv, c = col.getZ(i) * inv, d = (col.itemSize >= 4 ? col.getW(i) : 1) * inv;
            arr[i * 4] = a; arr[i * 4 + 1] = b; arr[i * 4 + 2] = c; arr[i * 4 + 3] = d;
          }
          geo.setAttribute('aCol', new THREE.BufferAttribute(arr, 4));
        } else {
          const n = geo.attributes.position.count, arr = new Float32Array(n * 4).fill(1);
          geo.setAttribute('aCol', new THREE.BufferAttribute(arr, 4));
        }
        geo.computeBoundingBox();
        const bb = geo.boundingBox, ctr = new THREE.Vector3(); bb.getCenter(ctr);
        const size = new THREE.Vector3(); bb.getSize(size);
        geo.translate(-ctr.x, -ctr.y, -ctr.z);
        // 归一化到最大边 ~2.2（配合 per-kind scale 控制屏幕占比）
        const norm = 2.2 / Math.max(0.001, size.x, size.y, size.z);
        geo.scale(norm, norm, norm);
        geo.computeBoundingBox();
        const sbb = geo.boundingBox, sMin = sbb.min.clone();
        const sSize = new THREE.Vector3(); sbb.getSize(sSize);

        const pivot = new THREE.Group(); pivot.name = 'exo-swipe-' + kind; pivot.visible = false;
        let detailMesh = null, glowMesh = null;
        if (detailTex) {
          const md = makeSwipeMaterial(detailTex, 'detail');
          md.uniforms.uMin.value.copy(sMin); md.uniforms.uSize.value.copy(sSize);
          detailMesh = new THREE.Mesh(geo, md); detailMesh.frustumCulled = false; detailMesh.renderOrder = 36;
          pivot.add(detailMesh);
        }
        if (glowTex) {
          const mg = makeSwipeMaterial(glowTex, 'glow');
          mg.uniforms.uMin.value.copy(sMin); mg.uniforms.uSize.value.copy(sSize);
          glowMesh = new THREE.Mesh(geo, mg); glowMesh.frustumCulled = false; glowMesh.renderOrder = 35;
          glowMesh.scale.setScalar(1.06);
          pivot.add(glowMesh);
        }
        pivot.position.fromArray(def.pos);
        pivot.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
        const sc = def.scale || 1;
        pivot.scale.setScalar(sc);
        group.add(pivot);
        entries[kind].pivots.push({ pivot, detailMesh, glowMesh, def, active: false, t: 0, life: def.life || 0.32 });
        entries[kind].ready = true;
      } catch (e) { /* 资源缺失时静默降级，不影响主要动作 */ }
    })();
  }

  let lastKind = '';
  function trigger(kind) {
    const k = entries[kind] ? kind : (kind === 'heavy' ? 'heavy' : 'light1');
    const ent = entries[k]; if (!ent || !ent.pivots.length) return false;
    // 新一刀开始即收起其他刀光，避免多段特效叠在屏上变成乱块
    for (const other of Object.values(entries)) for (const p of other.pivots) { if (p !== ent.pivots[0]) { p.active = false; p.pivot.visible = false; } }
    const it = ent.pivots[0];
    it.active = true; it.t = 0; it.pivot.visible = true;
    lastKind = k;
    return true;
  }
  function update(dt) {
    for (const ent of Object.values(entries)) {
      for (const it of ent.pivots) {
        if (!it.active) continue;
        it.t += dt;
        const u = it.t / Math.max(0.01, it.life);
        if (u >= 1) { it.active = false; it.pivot.visible = false; continue; }
        const fadeIn = Math.min(1, u / 0.10);
        const fadeOut = 1 - Math.max(0, (u - 0.38) / 0.62);
        const env = fadeIn * fadeOut * fadeOut;
        const ease = 1 - Math.pow(1 - u, 2.2);
        const sc = (it.def.scale || 1) * (0.84 + 0.22 * ease);
        it.pivot.scale.setScalar(sc);
        if (it.detailMesh) { it.detailMesh.material.uniforms.uAlpha.value = env * 0.92; it.detailMesh.material.uniforms.uT.value = u; }
        if (it.glowMesh) { it.glowMesh.material.uniforms.uAlpha.value = env * 0.42 * (it.def.glowBoost || 1); it.glowMesh.material.uniforms.uT.value = u; }
        it.pivot.position.z += 0;
      }
    }
  }
  function dispose() {
    for (const ent of Object.values(entries)) for (const it of ent.pivots) {
      it.pivot.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
  }
  return { group, trigger, update, dispose, get ready() { return Object.values(entries).some((e) => e.ready); }, get lastKind() { return lastKind; }, entries };
}
