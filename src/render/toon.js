// 三渲二（卡通渲染）材质与描边工具
import * as THREE from 'three';

let _gradient = null;

/** 3 阶明暗渐变贴图（暗 / 中 / 亮），全局共用 */
export function getGradientMap() {
  if (_gradient) return _gradient;
  const data = new Uint8Array([
    96, 96, 96, 255,
    170, 170, 170, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradient = tex;
  return tex;
}

/** S16.47：取消三渲二卡通材质，统一改为《无畏契约》式 PBR 写实材质（保留函数签名，调用方零改动） */
export function toon(color, opts = {}) {
  const { outline, outlineColor, gradientMap, ...rest } = opts || {};
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: rest.roughness ?? 0.74,
    metalness: rest.metalness ?? 0.06,
    ...rest,
  });
  return m;
}

// 描边材质：背面外壳 + 沿法线外扩（对象空间）
const outlineMats = new Map();
function getOutlineMaterial(color, thickness) {
  const key = `${color}_${thickness}`;
  if (outlineMats.has(key)) return outlineMats.get(key);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thickness },
    },
    vertexShader: /* glsl */`
      uniform float uThickness;
      void main() {
        vec3 p = position + normal * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 1.0); }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });
  outlineMats.set(key, mat);
  return mat;
}

/** 给 mesh 加描边壳（作为子节点）。thickness 为对象空间单位。 */
export function addOutline(mesh, { thickness = 0.02, color = 0x15161c } = {}) {
  // S16.47：官方《无畏契约》不是描边卡通渲染；线上全场景不再生成背面外扩描边壳。
  // 保留空实现与参数签名，避免地图/特工构建器大改；已有的 outline 命名子节点也不会再新增。
  return mesh;
}

/** 一步到位：卡通网格 + 描边 */
export function toonMesh(geometry, color, { outline = 0.02, outlineColor = 0x15161c, ...matOpts } = {}) {
  const mesh = new THREE.Mesh(geometry, toon(color, matOpts));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (outline > 0) addOutline(mesh, { thickness: outline, color: outlineColor });
  return mesh;
}