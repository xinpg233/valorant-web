// S16.88 镭切 EX.O Edge Lv2 官方挥砍特效：直接加载 Riot 13.11 客户端解包的官方刀光网格
//   assets/weapons/official/exo/vfx/models/*.glb（Melee_Hologram_Swipe_A/C/D、Alt_F、Equip_B）
//   assets/weapons/official/exo/vfx/tex/*.png（官方 Attack_TrailLight 系列遮罩）
// 坐标系：网格顶点为官方第一人称相机空间原始坐标（cm→m），这里居中原点后按官方展示片画面构图摆到相机前。
// S16.88：按官方展示片（lvl2.mp4 9.18~9.36s）恢复官方刀光网格的大尺寸全屏横扫形态：紫粉厚光束 + 白热刀芯 + 细线路描边 + 柔光晕，
//          并配合 official-fp 在挥砍期间隐藏实体刀身（官方实战里挥砍瞬间只看到全息刀光与双手）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const VFX_BASE = 'assets/weapons/official/exo/vfx/';
const TEX = {
  body: 'Melee_Hologram_Attack_TrailLight_F_Tex',
  core: 'Melee_Hologram_Attack_TrailLight_c_Tex',
  lines: 'Melee_Hologram_Attack_TrailLight_J_Tex',
  glow: 'Melee_Hologram_Attack_TrailLight_D_Tex',
};
// 每套官方动作对应的官方刀光网格（来自官方 FXC_Melee_Hologram_Attack/N_Lv2 引用的 Swipe 粒子资产）
// flipX: 水平镜像官方网格（同模型做出反向斜划/回拉）；scale 为相机前 ~1m 处的屏幕占比（2.2×scale 米）。
export const EXO_SWIPE_DEFS = {
  // S16.88：官方 Swipe GLB 自带官方相机空间的米制构图（C_01 宽 3.4m / D_01 斜跨 2m）。这里把网格绕自身中心归一化，
  // 再用 k（缩放）与 pos（相机空间中心点）摆回官方展示片 9.18~9.36s 的全屏构图，动态缩放围绕中心不改变景深。
  light1: { model: 'Melee_Hypedragon_Hologram_Swipe_D_01', life: 0.40, pos: [0.06, -0.03, -1.56], rot: [0.00, 0.02, 0.00], k: 1.56, flipX: false },
  light2: { model: 'Melee_Hypedragon_Hologram_Swipe_C_01', life: 0.42, pos: [0.08, -0.14, -1.78], rot: [0.00, 0.01, -0.035], k: 1.30, flipX: false },
  light3: { model: 'Melee_Hypedragon_Hologram_Swipe_D_01', life: 0.40, pos: [-0.04, -0.03, -1.56], rot: [0.00, 0.02, 0.00], k: 1.56, flipX: true },
  light4: { model: 'Melee_Hypedragon_Hologram_Swipe_C_01', life: 0.42, pos: [0.07, -0.10, -1.78], rot: [0.00, 0.01, 0.035], k: 1.30, flipX: true },
  heavy: { model: 'Melee_Hypedragon_Hologram_Alt_F_01', life: 0.56, pos: [0.02, -0.04, -1.72], rot: [0.00, 0.00, 0.00], k: 1.42, glowBoost: 1.45 },
  equip: { model: 'Melee_Hologram_Equip_B_01', life: 0.34, pos: [0.28, -0.22, -1.9], rot: [0.10, 0.12, 0.0], k: 0.78 },
};

function makeSwipeMaterial(tex, mode) {
  // mode: 0=body(F) 1=glow(D) 2=core(c) 3=lines(J)
  const uMode = mode;
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex }, uAlpha: { value: 0 }, uT: { value: 0 }, uMode: { value: uMode }, uFlipX: { value: 0 },
      uMin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: `attribute vec4 aCol; varying float vA; varying vec3 vP; void main(){ vA=aCol.a; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float uAlpha; uniform float uT; uniform float uMode; uniform float uFlipX; uniform vec3 uMin; uniform vec3 uSize;
      varying float vA; varying vec3 vP;
      void main(){
        // 官方网格 UV0 在解包时被压平：与已验证预览一致，用网格 XY 包围盒归一化重建 UV
        vec2 uv = vec2((vP.x - uMin.x) / max(0.0001, uSize.x), (vP.y - uMin.y) / max(0.0001, uSize.y));
        uv.x += uT * 0.035;
        float m = texture2D(map, uv).r;
        // 官方展示片里刀光起手端最亮（白热核心），向刀光末端渐隐：uFlipX=1 时起手端在右侧
        float ux = mix(clamp(uv.x, 0.0, 1.0), 1.0 - clamp(uv.x, 0.0, 1.0), uFlipX);
        float origin = 1.0 - smoothstep(0.02, 0.62, ux);
        vec3 c; float a;
        if (uMode < 0.5) {
          // 主体：官方 F 遮罩整体铺成饱和品红全息光束，起手端掺白热高光（官方展示片 9.18~9.27s）
          float fill = smoothstep(0.02, 0.30, m);
          float core = smoothstep(0.35, 0.95, m);
          c = mix(vec3(0.36, 0.04, 0.92), vec3(0.92, 0.26, 1.0), core);
          c = mix(c, vec3(1.0, 0.76, 1.0), clamp(origin * 0.65, 0.0, 1.0));
          a = fill * uAlpha * 0.86;
        } else if (uMode < 1.5) {
          // 柔光体：官方 D 遮罩（加色铺满，形成紫粉辉光）
          c = vec3(0.55, 0.10, 1.0) * (1.0 + origin * 0.35);
          a = clamp(m * 1.15, 0.0, 1.0) * uAlpha * 0.34;
        } else if (uMode < 2.5) {
          // 白热刀芯：官方 c 遮罩，起手端最亮（白芯）
          float core = smoothstep(0.42, 0.92, m);
          c = mix(vec3(1.0, 0.48, 1.0), vec3(1.0, 0.93, 1.0), core) * (1.2 + origin * 1.1);
          a = core * uAlpha * (0.35 + 0.50 * origin);
        } else {
          // 全息线路描边：官方 J 遮罩（细亮粉线）
          float l = smoothstep(0.14, 0.68, m);
          c = vec3(1.0, 0.58, 1.0) * (1.0 + origin * 0.5);
          a = l * uAlpha * 0.72;
        }
        a = clamp(a, 0.0, 1.0);
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: mode === 0 ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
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
  const loadJobs = [];
  for (const [kind, def] of Object.entries(EXO_SWIPE_DEFS)) {
    entries[kind] = { def, ready: false, pivots: [] };
    const job = (async () => {
      try {
        const [gltf, tBody, tCore, tLines, tGlow] = await Promise.all([
          loader.loadAsync(VFX_BASE + 'models/' + def.model + '.glb'),
          loadTex(TEX.body), loadTex(TEX.core), loadTex(TEX.lines), loadTex(TEX.glow),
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
        // S16.88：官方原始坐标（+Z 前向）→ three 相机 -Z；把网格移到自身包围盒中心，再按 k 缩放到官方展示片构图尺寸。
        geo.scale(1, 1, -1);
        geo.computeBoundingBox();
        const rawC = new THREE.Vector3(); geo.boundingBox.getCenter(rawC);
        geo.translate(-rawC.x, -rawC.y, -rawC.z);
        const k = def.k || 1;
        geo.scale(k, k, k);
        geo.computeBoundingBox();
        const sbb = geo.boundingBox, sMin = sbb.min.clone();
        const sSize = new THREE.Vector3(); sbb.getSize(sSize);

        const pivot = new THREE.Group(); pivot.name = 'exo-swipe-' + kind; pivot.visible = false;
        const meshes = [];
        // 绘制顺序：glow 底层 → body → lines → core 顶层
        const layers = [
          { tex: tGlow, mode: 1, order: 35, sc: 1.04 },
          { tex: tBody, mode: 0, order: 36, sc: 1.0 },
          { tex: tLines, mode: 3, order: 37, sc: 1.005 },
          { tex: tCore, mode: 2, order: 38, sc: 1.0 },
        ];
        for (const ly of layers) {
          if (!ly.tex) continue;
          const mat = makeSwipeMaterial(ly.tex, ly.mode);
          mat.uniforms.uMin.value.copy(sMin); mat.uniforms.uSize.value.copy(sSize); mat.uniforms.uFlipX.value = def.flipX ? 1 : 0;
          const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = ly.order;
          if (ly.sc !== 1) mesh.scale.setScalar(ly.sc);
          pivot.add(mesh); meshes.push({ mesh, mode: ly.mode });
        }
        pivot.position.fromArray(def.pos);
        pivot.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
        const sx = (def.flipX ? -1 : 1);
        pivot.userData.baseScaleX = sx; pivot.userData.baseScaleY = 1;
        pivot.scale.set(sx, 1, 1);
        group.add(pivot);
        entries[kind].pivots.push({ pivot, meshes, def, active: false, t: 0, life: def.life || 0.36 });
        entries[kind].ready = true;
      } catch (e) { /* 资源缺失时静默降级，不影响主要动作 */ }
    })();
    loadJobs.push(job);
  }

  let lastKind = '';
  let pendingKind = '';
  function showKind(k) {
    const ent = entries[k]; if (!ent || !ent.pivots.length) return false;
    // 新一刀开始即收起其他刀光，避免多段特效叠在屏上变成乱块
    for (const other of Object.values(entries)) for (const p of other.pivots) { if (p !== ent.pivots[0]) { p.active = false; p.pivot.visible = false; } }
    const it = ent.pivots[0];
    it.active = true; it.t = 0; it.pivot.visible = true;
    const bx = it.pivot.userData.baseScaleX, by = it.pivot.userData.baseScaleY;
    it.pivot.scale.set(bx * 0.74, by * 0.74, by * 0.74);
    lastKind = k;
    return true;
  }
  function trigger(kind) {
    const k = entries[kind] ? kind : (kind === 'heavy' ? 'heavy' : 'light1');
    pendingKind = k;
    if (!entries[k] || !entries[k].ready) return false;
    const ok = showKind(k); if (ok) pendingKind = '';
    return ok;
  }
  // 异步模型加载完成后，如果加载期间已经按下过挥砍，补播最近一次
  Promise.all(loadJobs).then(() => { if (pendingKind) { const k = pendingKind; pendingKind = ''; showKind(k); } });

  function update(dt) {
    for (const ent of Object.values(entries)) {
      for (const it of ent.pivots) {
        if (!it.active) continue;
        it.t += dt;
        const u = it.t / Math.max(0.01, it.life);
        if (u >= 1) { it.active = false; it.pivot.visible = false; continue; }
        const reveal = Math.min(1, u / 0.10);
        const fade = u < 0.42 ? 1 : 1 - Math.pow((u - 0.42) / 0.58, 1.5);
        const env = reveal * Math.max(0, fade);
        const grow = 1 - Math.pow(1 - Math.min(1, u / 0.28), 2.4);
        const s = 0.78 + 0.30 * grow;
        const bx = it.pivot.userData.baseScaleX, by = it.pivot.userData.baseScaleY;
        it.pivot.scale.set(bx * s, by * s, by * s);
        for (const { mesh, mode } of it.meshes) {
          const mat = mesh.material;
          mat.uniforms.uT.value = u;
          const boost = it.def.glowBoost || 1;
          let a = env;
          if (mode === 1) a = env * 0.9 * boost;
          else if (mode === 0) a = env * 1.0;
          else if (mode === 3) a = env * 0.95;
          else if (mode === 2) a = env * 1.0;
          mat.uniforms.uAlpha.value = a;
        }
      }
    }
  }
  function dispose() {
    for (const ent of Object.values(entries)) for (const it of ent.pivots) {
      it.pivot.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
  }
  return {
    group, trigger, update, dispose,
    get ready() { return Object.values(entries).some((e) => e.ready); },
    get lastKind() { return lastKind; },
    get active() { return Object.values(entries).some((e) => e.pivots.some((p) => p.active)); },
    entries,
  };
}
