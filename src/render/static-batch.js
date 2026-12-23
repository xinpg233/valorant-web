// S16.68 性能：把静态地图/背板里同材质的不透明小网格合并成单个 Mesh，
// 保持世界矩阵与材质/阴影/渲染顺序完全不变，只减少 draw call（亚海悬城 2000+ → 数百）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function isDynamicNode(o) {
  if (!o || !o.userData) return false;
  const u = o.userData;
  return !!(u.noMerge || u.dynamic || u.spin || u.tag === 'dynamic');
}

export function mergeStaticMeshes(root) {
  if (!root) return { groups: 0, before: 0, after: 0 };
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  let scanned = 0;
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh) return;
    if (Array.isArray(o.material) || !o.geometry || !o.material) return;
    if (o.children.length || !o.visible) return;
    if (isDynamicNode(o)) return;
    let p = o.parent, blocked = false;
    while (p && p !== root) { if (isDynamicNode(p)) { blocked = true; break; } p = p.parent; }
    if (blocked) return;
    const m = o.material;
    if (m.transparent || m.depthWrite === false || (m.opacity ?? 1) < 0.999 || (m.alphaTest || 0) > 0) return;
    if (m.isShaderMaterial || m.isSpriteMaterial) return;
    const g = o.geometry;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (g.attributes.tangent) return;
    // 镜像负缩放会把三角形绕序翻面，合并后可能被背面剔除，跳过
    if (o.matrixWorld.determinant() < 0) return;
    const attrs = Object.keys(g.attributes).sort()
      .map(k => k + ':' + g.attributes[k].itemSize + ':' + (g.attributes[k].normalized ? 1 : 0)).join(',');
    if (!attrs) return;
    scanned++;
    const key = m.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + '|' +
      (o.renderOrder || 0) + '|' + (g.index ? 'i' : 'n') + '|' + attrs;
    let b = buckets.get(key);
    if (!b) { b = { material: m, cast: o.castShadow, receive: o.receiveShadow, renderOrder: o.renderOrder || 0, items: [] }; buckets.set(key, b); }
    b.items.push(o);
  });

  let groups = 0, mergedIn = 0;
  const m4 = new THREE.Matrix4();
  for (const b of buckets.values()) {
    if (b.items.length < 2) continue;
    const geos = [];
    for (const o of b.items) {
      const g = o.geometry.clone();
      m4.multiplyMatrices(rootInv, o.matrixWorld);
      g.applyMatrix4(m4);
      geos.push(g);
    }
    let merged = null;
    try { merged = mergeGeometries(geos, false); } catch (_) { merged = null; }
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive; mesh.renderOrder = b.renderOrder;
    mesh.name = 'static-batch-' + groups;
    mesh.userData.tag = 'static-batch';
    for (const o of b.items) { if (o.parent) o.parent.remove(o); }
    root.add(mesh);
    groups++; mergedIn += b.items.length;
  }
  return { groups, before: scanned, after: scanned - mergedIn + groups };
}
