// S16.81 亚海悬城（Ascent）官方远景大气透视
// 官方原图攻方重生点回头看：远处浮空城（z>64 的外景街区 + Vista_*/Islands_* 远景卡片）是粉紫色雾化的巨大浮空山城；
// 我们直接搬的官方 GLB 没有原版的后处理体积雾，远景 100~450m 的棕色砖墙/Vista 卡片完全不吃雾、对比过高，
// 看起来就是“天上浮着深棕尖锐碎块 + 平蓝天空”的渲染 bug。
// 修复：① 全局粉紫线性雾（22→340m，近景 15m 内不受影响）② 对地图外围（z/x/y 超出可玩区）的顶点在 shader 里
// 额外混入粉紫大气雾色（不依赖距离，合并网格也能按世界坐标生效）③ 天空换成官方浅蓝+粉白云雾渐变。
import * as THREE from 'three';

export const ASCENT_FOG_COLOR = 0xe5ccd8; // 官方参考图远景粉紫雾色（#e5ccd8）
export const ASCENT_FOG_NEAR = 22;
export const ASCENT_FOG_FAR = 420;
export const ASCENT_HAZE_COLOR = 0xe8d0db; // 远景额外大气混色（更亮一点的粉紫）
export const ASCENT_HAZE_COLOR_STR = '#e8d0db';

export function applyAscentFog(scene) {
  if (!scene) return;
  scene.fog = new THREE.Fog(ASCENT_FOG_COLOR, ASCENT_FOG_NEAR, ASCENT_FOG_FAR);
}

/**
 * 给官方 Ascent 材质挂远景大气雾 shader（Lambert / Basic 通用）。
 * 可玩区（|x|≤82, -76≤z≤64, y≤34）完全不受额外雾影响；外围街区/浮空岛/高层远景平滑混入粉紫雾色。
 */
export function applyAscentMaterialHaze(mat, name = '') {
  if (!mat) return;
  const isVista = /^(Vista|Islands|Backdrop)/i.test(name);
  const isCloud = /Cloud|Sky|Horizon/i.test(name);
  // 云层/天空卡片只吃一点点粉雾（保持云是粉白色，不能和远景建筑糊成一坨粉块）；
  // 远景岛屿卡片 & 外围街区按世界坐标混入 42%/32% 粉紫大气色，再叠加全局线性雾。
  const hazeMix = isCloud ? 0.10 : (isVista ? 0.42 : 0.32);
  const hazeHex = isCloud ? 0xf6edf2 : ASCENT_HAZE_COLOR;
  // 云层/浮空岛/远景卡片离相机 200~2000m，若继续吃全局线性雾会被整张染成纯粉剪纸（细节全丢）；
  // 关闭它们的 fog，只靠材质 shader 的 10%/42% 分层粉紫混色保留云层与山城纹理细节。
  if (isCloud || isVista) mat.fog = false;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBackHazeColor = { value: new THREE.Color(hazeHex) };
    shader.uniforms.uBackHazeMix = { value: hazeMix };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vBackHaze;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 bhWpS81 = modelMatrix * vec4(transformed, 1.0);
        float bhSouthS81 = smoothstep(64.0, 150.0, bhWpS81.z);
        float bhNorthS81 = 1.0 - smoothstep(-160.0, -76.0, bhWpS81.z);
        float bhSideS81 = smoothstep(82.0, 170.0, abs(bhWpS81.x));
        float bhHighS81 = smoothstep(34.0, 62.0, bhWpS81.y);
        vBackHaze = clamp(max(max(bhSouthS81, bhNorthS81), max(bhSideS81, bhHighS81)), 0.0, 1.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBackHaze;\nuniform vec3 uBackHazeColor;\nuniform float uBackHazeMix;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uBackHazeColor, vBackHaze * uBackHazeMix);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'ascent-backhaze-v5';
  mat.needsUpdate = true;
}