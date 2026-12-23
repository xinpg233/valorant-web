// 将一批已按轴对齐世界坐标构建的子节点与碰撞体，绕竖直轴整体旋转并登记为 OBB 碰撞体。
// 用法：先记录 out.children.length / colliders.length，构建完建筑块后调用 rotateCollected。
export function rotateCollected(THREE, out, colliders, childStart, colStart, pivot, angle) {
  const Y = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(Y, angle);
  for (let i = childStart; i < out.children.length; i++) {
    const m = out.children[i];
    m.position.sub(pivot).applyAxisAngle(Y, angle).add(pivot);
    m.quaternion.premultiply(q);
  }
  if (!colliders) return;
  const cs = Math.cos(angle), sn = Math.sin(angle);
  for (let i = colStart; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.rot !== undefined) continue;
    const hx = (c.maxX - c.minX) / 2, hz = (c.maxZ - c.minZ) / 2;
    const lx = (c.minX + c.maxX) / 2 - pivot.x, lz = (c.minZ + c.maxZ) / 2 - pivot.z;
    const cx = pivot.x + cs * lx + sn * lz;
    const cz = pivot.z - sn * lx + cs * lz;
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
    const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    c.cx = cx; c.cz = cz; c.hx = hx; c.hz = hz; c.rot = angle;
    c.minX = cx - ex; c.maxX = cx + ex; c.minZ = cz - ez; c.maxZ = cz + ez;
  }
}
