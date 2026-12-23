// S16.74 官方原图场景光影重做
// 原官方 GLB 是烘焙 albedo + Unreal 无光照 MeshBasic，几乎没有任何明暗关系；
// 这里用官方顶点色 _ao（R/G 通道为烘焙 AO/遮蔽）+ 暖色太阳平行光 + 天空/地面半球光，把静态原图重新打光。
import * as THREE from 'three';

// _ao 是 RGBA8（normalized），R/G 为烘焙遮蔽通道。合成成灰度 AO 顶点色（bytes，normalized）。
export function aoToColorAttribute(geometry, floor = 0.52) {
  const g = geometry;
  const ao = g && g.attributes && g.attributes._ao;
  if (!ao || !ao.array) return null;
  const n = ao.count;
  const arr = ao.array;
  const stride = ao.itemSize || 4;
  const out = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const b = i * stride;
    const r = arr[b] / 255, gg = arr[b + 1] / 255;
    // R/G 双通道混合；0.85 指数让大面积亮部保持原色，只在缝隙/转角压暗
    const v = Math.pow(Math.max(0, Math.min(1, r * 0.45 + gg * 0.55)), 0.85);
    const c = Math.round((floor + (1 - floor) * v) * 255);
    out[i * 3] = c; out[i * 3 + 1] = c; out[i * 3 + 2] = c;
  }
  const attr = new THREE.BufferAttribute(out, 3, true);
  g.setAttribute('color', attr);
  g.deleteAttribute('_ao');
  return attr;
}

// 竖直渐变天空（顶深天蓝 → 地平线暖白），比单色背景更有空气感
export function makeSkyTexture() {
  // S16.81：按官方 Ascent 参考图重做天空——浅蓝渐变 + 粉白薄云（旧版 #4f8ad6 深蓝平涂与官方粉紫雾化远景完全不搭）
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0.00, '#7fa7dc');
  gr.addColorStop(0.26, '#9fbde4');
  gr.addColorStop(0.50, '#c6d5e8');
  gr.addColorStop(0.68, '#e4d8e5');
  gr.addColorStop(0.84, '#f0dde2');
  gr.addColorStop(1.00, '#e7cdd8');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 512, 256);
  // 柔和云团（低对比、大片粉白，模拟官方参考图里的薄云）
  const clouds = [
    [64, 52, 90, 24, 0.34, '255,252,252'], [150, 38, 70, 18, 0.26, '255,250,250'],
    [250, 72, 120, 28, 0.30, '255,248,248'], [370, 44, 85, 20, 0.24, '250,242,248'],
    [455, 80, 90, 26, 0.28, '255,246,248'], [110, 116, 120, 30, 0.22, '250,222,232'],
    [300, 132, 150, 34, 0.24, '252,230,238'], [450, 150, 110, 30, 0.20, '248,214,226'],
    [30, 160, 100, 30, 0.18, '244,208,222'], [205, 105, 64, 18, 0.18, '255,252,252'],
    [395, 105, 70, 20, 0.16, '255,250,250'],
  ];
  for (const [cx, cy, rx, ry, a, rgb] of clouds) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(rx, ry);
    const rg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    rg.addColorStop(0, `rgba(${rgb},${a})`);
    rg.addColorStop(0.55, `rgba(${rgb},${(a * 0.55).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function setupOfficialLighting(scene, {
  sunDir = [-0.42, 0.78, 0.46],
  sunIntensity = 3.5,
  hemiIntensity = 1.7,
  fillIntensity = 0.55,
  shadows = false,
  shadowMapSize = 2048,
  shadowExtent = 112,
  shadowNear = 5,
  shadowFar = 520,
} = {}) {
  const hemi = new THREE.HemisphereLight(0xdbe8ff, 0x9a8872, hemiIntensity);
  hemi.position.set(0, 120, 0);
  const sun = new THREE.DirectionalLight(0xfff0d2, sunIntensity);
  const d = new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]).normalize().multiplyScalar(180);
  sun.position.copy(d);
  sun.target.position.set(0, 0, 0);
  scene.add(hemi); scene.add(sun); scene.add(sun.target);
  // 冷色反向补光，让背光面不死黑（压低强度，避免把太阳投影冲平）
  const fill = new THREE.DirectionalLight(0xa9c8ff, fillIntensity);
  fill.position.set(-sun.position.x * 0.6, 55, -sun.position.z * 0.6);
  scene.add(fill);
  if (shadows) {
    // S16.79 官方 Ascent 静态太阳阴影：正交视锥一次覆盖整张地图，配合 renderer.shadowMap.autoUpdate=false 只烘一次
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    const sc = sun.shadow.camera;
    sc.left = -shadowExtent; sc.right = shadowExtent;
    sc.top = shadowExtent; sc.bottom = -shadowExtent;
    sc.near = shadowNear; sc.far = shadowFar;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.08;
    sun.shadow.radius = 2.2;
  }
  return {
    hemi, sun, fill,
    dispose() {
      sun.castShadow = false;
      try { if (sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } catch (_) {}
      scene.remove(hemi); scene.remove(sun); scene.remove(sun.target); scene.remove(fill);
    },
  };
}
