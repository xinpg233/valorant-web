// 碰撞与射线：AABB 列表 + 空间哈希宽相 + 圆柱近似（半径 r 的盒子）逐轴解算
// 坐标约定：y 向上，角色 position 为脚底中心点。
// 地图含多层地形（台基 / 台阶 / 悬空平台 / 栏杆），碰撞体数量多，统一走 4m 网格宽相查询。

const HASH_CELL = 4.0;

export function aabbFromCenter(cx, cy, cz, sx, sy, sz) {
  return { minX: cx - sx / 2, maxX: cx + sx / 2, minY: cy - sy / 2, maxY: cy + sy / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2 };
}

export function createWorld(colliders) {
  const world = { colliders, bounds: computeBounds(colliders), hash: new Map(), _stamp: 0 };
  for (const c of colliders) {
    const x0 = Math.floor(c.minX / HASH_CELL), x1 = Math.floor(c.maxX / HASH_CELL);
    const z0 = Math.floor(c.minZ / HASH_CELL), z1 = Math.floor(c.maxZ / HASH_CELL);
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const k = gx + ',' + gz;
      let arr = world.hash.get(k);
      if (!arr) { arr = []; world.hash.set(k, arr); }
      arr.push(c);
    }
  }
  return world;
}

function computeBounds(cols) {
  let b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const c of cols) {
    b.minX = Math.min(b.minX, c.minX); b.maxX = Math.max(b.maxX, c.maxX);
    b.minY = Math.min(b.minY, c.minY); b.maxY = Math.max(b.maxY, c.maxY);
    b.minZ = Math.min(b.minZ, c.minZ); b.maxZ = Math.max(b.maxZ, c.maxZ);
  }
  return b;
}

/** 宽相：返回与 XZ 矩形相交的候选碰撞体（去重；同一帧内可复用 out 数组） */
export function queryXZ(world, minX, minZ, maxX, maxZ, out = []) {
  out.length = 0;
  if (world && world.vox) return out; // 官方体素碰撞世界：不维护 AABB 候选表（由 vox* 专用解算）
  const hash = world.hash;
  if (!hash) {
    for (const c of world.colliders) if (c.maxX > minX && c.minX < maxX && c.maxZ > minZ && c.minZ < maxZ) out.push(c);
    return out;
  }
  const stamp = ++world._stamp;
  const x0 = Math.floor(minX / HASH_CELL), x1 = Math.floor(maxX / HASH_CELL);
  const z0 = Math.floor(minZ / HASH_CELL), z1 = Math.floor(maxZ / HASH_CELL);
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
    const arr = hash.get(gx + ',' + gz);
    if (!arr) continue;
    for (const c of arr) {
      if (c._q === stamp) continue;
      if (c.maxX > minX && c.minX < maxX && c.maxZ > minZ && c.minZ < maxZ) { c._q = stamp; out.push(c); }
    }
  }
  return out;
}

// 斜面碰撞体（tag==='ramp'）：顶面沿 axis 从 h0 线性升到 h1，可走、不挡水平移动
export function surfaceY(c, x, z) {
  if (c.tag !== 'ramp') return c.maxY;
  const span = c.axis === 'x' ? (c.maxX - c.minX) : (c.maxZ - c.minZ);
  if (span <= 1e-6) return c.h1;
  let t = c.axis === 'x' ? (x - c.minX) / span : (z - c.minZ) / span;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return c.h0 + (c.h1 - c.h0) * t;
}

function overlapsXZ(c, x, z, r) {
  if (c.rot !== undefined) {
    const dx = x - c.cx, dz = z - c.cz;
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const lx = cs * dx - sn * dz, lz = sn * dx + cs * dz;
    const qx = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx;
    const qz = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
    const ex = lx - qx, ez = lz - qz;
    return ex * ex + ez * ez < r * r;
  }
  return x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ;
}

// 旋转盒（OBB）圆柱推出：返回世界坐标位移 {x,z}，不重叠返回 null
function pushOutOBB(c, x, z, r) {
  const dx = x - c.cx, dz = z - c.cz;
  const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
  const lx = cs * dx - sn * dz, lz = sn * dx + cs * dz;
  const qx = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx;
  const qz = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
  let ex = lx - qx, ez = lz - qz;
  const d2 = ex * ex + ez * ez;
  let plx, plz;
  if (d2 > 1e-10) {
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2), push = r - d + 1e-4;
    plx = ex / d * push; plz = ez / d * push;
  } else {
    // 圆心在盒内：沿最近面法线推出
    const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
    if (px < pz) { plx = (lx >= 0 ? 1 : -1) * (px + r + 1e-4); plz = 0; }
    else { plx = 0; plz = (lz >= 0 ? 1 : -1) * (pz + r + 1e-4); }
  }
  return { x: cs * plx + sn * plz, z: -sn * plx + cs * plz };
}

// 判断脚底在 (x,y,z)、身高 h 的角色是否与某个碰撞体重叠
function overlaps3D(c, x, y, z, r, h) {
  return overlapsXZ(c, x, z, r) && y + h > c.minY + 1e-4 && y < c.maxY - 1e-4;
}

const _candX = [], _candZ = [], _candV = [];

// 水平移动：先 X 后 Z，撞墙时贴边；允许踏上台阶（stepHeight，自动拾级而上）
export function moveHorizontal(world, pos, dx, dz, r, h, stepHeight = 0.0) {
  if (world && world.vox) return voxMoveHorizontal(world, pos, dx, dz, r, h, stepHeight);
  let hitX = false, hitZ = false;
  const reach = Math.max(Math.abs(dx), Math.abs(dz)) + 0.01;
  // X 轴
  if (dx !== 0) {
    const nx = pos.x + dx;
    const cand = queryXZ(world, nx - r, pos.z - r, nx + r, pos.z + r, _candX);
    // 候选数组会被后续查询复用，这里直接遍历（只读 pos.y 并可能更新）
    for (const c of cand) {
      if (c.tag === 'ramp' || c.rot !== undefined) continue; // 斜坡不挡水平移动，由下面的坡面跟随处理；旋转盒最后统一推出
      if (!overlaps3D(c, nx, pos.y, pos.z, r, h)) continue;
      // 尝试上台阶：台阶顶面高差不超过 stepHeight，且站上去不顶头不卡墙
      if (stepHeight > 0 && c.maxY - pos.y <= stepHeight + 1e-4 && c.maxY - pos.y > 0 && canStand(world, nx, c.maxY, pos.z, r, h)) {
        pos.y = c.maxY + 1e-4; continue;
      }
      if (dx > 0) { pos.x = Math.min(pos.x, c.minX - r - 1e-4); }
      else { pos.x = Math.max(pos.x, c.maxX + r + 1e-4); }
      hitX = true;
    }
    if (!hitX) pos.x = nx;
  }
  // Z 轴
  if (dz !== 0) {
    const nz = pos.z + dz;
    const cand = queryXZ(world, pos.x - r, nz - r, pos.x + r, nz + r, _candZ);
    for (const c of cand) {
      if (c.tag === 'ramp' || c.rot !== undefined) continue;
      if (!overlaps3D(c, pos.x, pos.y, nz, r, h)) continue;
      if (stepHeight > 0 && c.maxY - pos.y <= stepHeight + 1e-4 && c.maxY - pos.y > 0 && canStand(world, pos.x, c.maxY, nz, r, h)) {
        pos.y = c.maxY + 1e-4; continue;
      }
      if (dz > 0) { pos.z = Math.min(pos.z, c.minZ - r - 1e-4); }
      else { pos.z = Math.max(pos.z, c.maxZ + r + 1e-4); }
      hitZ = true;
    }
    if (!hitZ) pos.z = nz;
  }
  // 旋转盒体（斜向立面）圆柱推出：允许沿墙滑动，多迭代处理墙角
  {
    let hitRot = false;
    for (let iter = 0; iter < 4; iter++) {
      const rc = queryXZ(world, pos.x - r - 0.2, pos.z - r - 0.2, pos.x + r + 0.2, pos.z + r + 0.2, _candX);
      let moved = false;
      for (const c of rc) {
        if (c.rot === undefined) continue;
        if (!overlaps3D(c, pos.x, pos.y, pos.z, r, h)) continue;
        if (stepHeight > 0 && c.maxY - pos.y <= stepHeight + 1e-4 && c.maxY - pos.y > 0 && canStand(world, pos.x, c.maxY, pos.z, r, h)) {
          pos.y = c.maxY + 1e-4; continue;
        }
        const push = pushOutOBB(c, pos.x, pos.z, r);
        if (push) { pos.x += push.x; pos.z += push.z; moved = true; hitRot = true; }
      }
      if (!moved) break;
    }
    if (hitRot) hitX = hitZ = true;
  }
  // 坡面跟随：脚下若有斜面，顶面在抬脚高度内就顺势抬起（连续斜坡，不是台阶）
  if (stepHeight > 0) {
    const cand = queryXZ(world, pos.x - r * 0.9, pos.z - r * 0.9, pos.x + r * 0.9, pos.z + r * 0.9, _candV);
    let best = null;
    for (const c of cand) {
      if (c.tag !== 'ramp') continue;
      if (!overlapsXZ(c, pos.x, pos.z, r * 0.9)) continue;
      const top = surfaceY(c, pos.x, pos.z);
      if (top > pos.y - 0.02 && top <= pos.y + stepHeight + 1e-3 && (best === null || top > best)) best = top;
    }
    if (best !== null && canStand(world, pos.x, best, pos.z, r, h)) pos.y = best;
  }
  return { hitX, hitZ, reach };
}

export function canStand(world, x, y, z, r, h) {
  if (world && world.vox) return voxCanStand(world, x, y, z, r, h);
  const cand = queryXZ(world, x - r, z - r, x + r, z + r, _candV);
  for (const c of cand) {
    if (c.tag === 'ramp') continue;
    if (overlaps3D(c, x, y, z, r, h)) return false;
  }
  return true;
}

// 垂直移动：dy<0 时落地检测，dy>0 时顶头检测。返回 { landed, ceil }
export function moveVertical(world, pos, dy, r, h) {
  if (world && world.vox) return voxMoveVertical(world, pos, dy, r, h);
  let landed = false, ceil = false;
  const ny = pos.y + dy;
  if (dy <= 0) {
    let best = null;
    const cand = queryXZ(world, pos.x - r * 0.92, pos.z - r * 0.92, pos.x + r * 0.92, pos.z + r * 0.92, _candV);
    for (const c of cand) {
      if (!overlapsXZ(c, pos.x, pos.z, r * 0.92)) continue;
      const top = surfaceY(c, pos.x, pos.z);
      // 从上方落到顶面
      if (pos.y >= top - 0.06 - 1e-3 && ny <= top + 1e-4) {
        if (best === null || top > best) best = top;
      }
    }
    if (best !== null) { pos.y = best; landed = true; }
    else pos.y = Math.max(ny, -30);
  } else {
    const cand = queryXZ(world, pos.x - r * 0.92, pos.z - r * 0.92, pos.x + r * 0.92, pos.z + r * 0.92, _candV);
    for (const c of cand) {
      if (!overlapsXZ(c, pos.x, pos.z, r * 0.92)) continue;
      if (pos.y + h <= c.minY + 1e-3 && ny + h > c.minY) {
        pos.y = c.minY - h - 1e-4; ceil = true;
      }
    }
    if (!ceil) pos.y = ny;
  }
  return { landed, ceil };
}

export function isGrounded(world, pos, r) {
  if (world && world.vox) return voxGrounded(world, pos, r);
  const cand = queryXZ(world, pos.x - r * 0.92, pos.z - r * 0.92, pos.x + r * 0.92, pos.z + r * 0.92, _candV);
  for (const c of cand) {
    if (!overlapsXZ(c, pos.x, pos.z, r * 0.92)) continue;
    const d = pos.y - surfaceY(c, pos.x, pos.z);
    if (d >= -0.08 && d <= 0.06) return true;
  }
  return false;
}

/** 下台阶吸附：在脚底下方 maxDrop 范围内找最高的可站立面（避免下楼梯时一阶一阶弹跳） */
export function snapDown(world, pos, r, maxDrop = 0.36) {
  if (world && world.vox) return voxSnapDown(world, pos, r, maxDrop);
  let best = null;
  const cand = queryXZ(world, pos.x - r * 0.92, pos.z - r * 0.92, pos.x + r * 0.92, pos.z + r * 0.92, _candV);
  for (const c of cand) {
    if (!overlapsXZ(c, pos.x, pos.z, r * 0.92)) continue;
    const top = surfaceY(c, pos.x, pos.z);
    if (top <= pos.y + 0.06 && top >= pos.y - maxDrop - 1e-3) {
      if (best === null || top > best) best = top;
    }
  }
  if (best !== null) { pos.y = best; return true; }
  return false;
}

// ─────────── 射线 vs AABB（slab 法） ───────────
export function rayAABB(ox, oy, oz, dx, dy, dz, c, tMax) {
  let tmin = 0, tmax = tMax;
  let axis = -1, sign = 0;
  // X
  if (Math.abs(dx) < 1e-9) { if (ox < c.minX || ox > c.maxX) return null; }
  else {
    let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 0; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Y
  if (Math.abs(dy) < 1e-9) { if (oy < c.minY || oy > c.maxY) return null; }
  else {
    let t1 = (c.minY - oy) / dy, t2 = (c.maxY - oy) / dy, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 1; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Z
  if (Math.abs(dz) < 1e-9) { if (oz < c.minZ || oz > c.maxZ) return null; }
  else {
    let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 2; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmin < 0) return null;
  return { t: tmin, axis, sign };
}

const _n = [0, 0, 0];
/** 对整张地图做射线检测；返回最近命中 { t, point, normal, collider } 或 null */
export function raycastWorld(world, origin, dir, maxDist = 200, ignoreFloor = false) {
  if (world && world.vox) return voxRaycast(world, origin, dir, maxDist, ignoreFloor);
  let best = null;
  const ox = origin.x, oy = origin.y, oz = origin.z;
  const dx = dir.x, dy = dir.y, dz = dir.z;
  const hash = world.hash;
  const testCollider = (c) => {
    if (ignoreFloor && (c.tag === 'floor' || c.tag === 'platform' || c.tag === 'stair' || c.tag === 'ramp')) return;
    if (c.tag === 'ramp') {
      const span = c.axis === 'x' ? (c.maxX - c.minX) : (c.maxZ - c.minZ);
      if (span > 1e-6) {
        const g = (c.h1 - c.h0) / span;
        const dxa = c.axis === 'x' ? dx : dz, oa = c.axis === 'x' ? ox : oz, amin = c.axis === 'x' ? c.minX : c.minZ;
        const den = dy - g * dxa;
        if (Math.abs(den) > 1e-9) {
          const t = (c.h0 + g * (oa - amin) - oy) / den;
          if (t > 0.0005 && t < (best ? best.t : maxDist)) {
            const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
            if (px >= c.minX - 1e-4 && px <= c.maxX + 1e-4 && pz >= c.minZ - 1e-4 && pz <= c.maxZ + 1e-4) {
              const nx0 = c.axis === 'x' ? -g : 0, nz0 = c.axis === 'z' ? -g : 0;
              const nl = Math.hypot(nx0, 1, nz0);
              best = { t, axis: 1, sign: 1, collider: c, rampN: { x: nx0 / nl, y: 1 / nl, z: nz0 / nl } };
            }
          }
        }
      }
      return;
    }
    if (c.rot !== undefined) {
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      const rx = ox - c.cx, rz = oz - c.cz;
      const lox = cs * rx - sn * rz, loz = sn * rx + cs * rz;
      const ldx = cs * dx - sn * dz, ldz = sn * dx + cs * dz;
      const lb = { minX: -c.hx, maxX: c.hx, minY: c.minY, maxY: c.maxY, minZ: -c.hz, maxZ: c.hz };
      const hit = rayAABB(lox, oy, loz, ldx, dy, ldz, lb, best ? best.t : maxDist);
      if (!hit || hit.t < 0.0005) return;
      let nlx = 0, nly = 0, nlz = 0;
      if (hit.axis === 0) nlx = hit.sign; else if (hit.axis === 1) nly = hit.sign; else nlz = hit.sign;
      best = { t: hit.t, axis: hit.axis, sign: hit.sign, collider: c, rotN: { x: cs * nlx + sn * nlz, y: nly, z: -sn * nlx + cs * nlz } };
      return;
    }
    const hit = rayAABB(ox, oy, oz, dx, dy, dz, c, best ? best.t : maxDist);
    if (!hit) return;
    if (hit.t < 0.0005) return; // 起点贴着表面时忽略自身接触
    best = { t: hit.t, axis: hit.axis, sign: hit.sign, collider: c };
  };
  if (!hash) {
    for (const c of world.colliders) testCollider(c);
  } else {
    // 宽相：只沿射线经过的 4m XZ 网格依次取候选（与 queryXZ 共用 world.hash），
    // 逐格按 t 递增推进；下一格的进入距离已超过当前最近命中则提前结束。
    // 碰撞体总数约 1~2 万，线性遍历每发子弹/每次 AI 视线都会卡，此 DDA 把每条射线降到几十个候选。
    const stamp = ++world._stamp;
    const CELL = HASH_CELL;
    let gx = Math.floor(ox / CELL), gz = Math.floor(oz / CELL);
    const scanCell = () => {
      const arr = hash.get(gx + ',' + gz);
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        if (c._q === stamp) continue;
        c._q = stamp;
        testCollider(c);
      }
    };
    if (Math.abs(dx) + Math.abs(dz) < 1e-9) {
      // 垂直射线：XZ 只落在一个格
      scanCell();
    } else {
      const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
      const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);
      const adx = Math.abs(dx), adz = Math.abs(dz);
      let tMaxX = stepX === 0 ? Infinity : ((stepX > 0 ? (gx + 1) * CELL - ox : ox - gx * CELL) / adx);
      let tMaxZ = stepZ === 0 ? Infinity : ((stepZ > 0 ? (gz + 1) * CELL - oz : oz - gz * CELL) / adz);
      const tDeltaX = stepX === 0 ? Infinity : CELL / adx;
      const tDeltaZ = stepZ === 0 ? Infinity : CELL / adz;
      let tEnter = 0;
      // 安全上限：即使 maxDist 很大也避免 dx/dz 极小导致无限步进
      for (let guard = 0; guard < 512; guard++) {
        if (tEnter > maxDist) break;
        if (best && tEnter > best.t + 1e-6) break;
        scanCell();
        if (tMaxX < tMaxZ) { tEnter = tMaxX; gx += stepX; tMaxX += tDeltaX; }
        else { tEnter = tMaxZ; gz += stepZ; tMaxZ += tDeltaZ; }
      }
    }
  }
  if (!best) return null;
  _n[0] = 0; _n[1] = 0; _n[2] = 0;
  if (best.rampN) { _n[0] = best.rampN.x; _n[1] = best.rampN.y; _n[2] = best.rampN.z; }
  else if (best.rotN) { _n[0] = best.rotN.x; _n[1] = best.rotN.y; _n[2] = best.rotN.z; }
  else _n[best.axis] = best.sign;
  return {
    t: best.t,
    point: { x: ox + dx * best.t, y: oy + dy * best.t, z: oz + dz * best.t },
    normal: { x: _n[0], y: _n[1], z: _n[2] },
    collider: best.collider,
  };
}
// ═══════════════════════════════════════════════════════════════════════════
// S16.76 官方体素碰撞世界（official collision.bin 离线栅格化 → 0.5×0.1×0.5 体素）
// 官方亚海悬城 GLB 有 220 万三角面、官方 collision.bin 有 245 万三角面；浏览器里逐三角做胶囊碰撞/射线不可行。
// 这里把官方碰撞栅格化成规则体素网格，用 3D DDA 做射线、局部体素扫描做移动解算，
// 既保留官方地图的门洞/台阶/箱子/斜坡/二层布局，又把每发子弹与每次 AI 视线压到几十次数组访问。
// ═══════════════════════════════════════════════════════════════════════════

/** 解码 collision-voxels.bin(.gz 解压后) 的 ArrayBuffer → 体素数据对象 */
export function decodeVoxelBuffer(ab) {
  const dv = new DataView(ab);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'VSV2' && magic !== 'VSV1') throw new Error('collision voxel magic mismatch: ' + magic);
  const W = dv.getUint32(4, true), H = dv.getUint32(8, true), D = dv.getUint32(12, true);
  const x0 = dv.getFloat32(16, true), y0 = dv.getFloat32(20, true), z0 = dv.getFloat32(24, true);
  const sx = dv.getFloat32(28, true), sy = dv.getFloat32(32, true), sz = dv.getFloat32(36, true);
  const bitpacked = magic === 'VSV2';
  const nbytes = bitpacked ? Math.ceil(W * H * D / 8) : W * H * D;
  const data = new Uint8Array(ab, 40, nbytes);
  return { W, H, D, x0, y0, z0, sx, sy, sz, data, bitpacked,
    minX: x0, maxX: x0 + W * sx, minY: y0, maxY: y0 + H * sy, minZ: z0, maxZ: z0 + D * sz };
}

/** 由体素数据创建 world（接口与 createWorld 兼容：moveHorizontal/moveVertical/canStand/raycastWorld 等） */
export function createVoxelWorld(vox) {
  return {
    colliders: [], vox,
    bounds: { minX: vox.minX, maxX: vox.maxX, minY: vox.minY, maxY: vox.maxY, minZ: vox.minZ, maxZ: vox.maxZ },
    hash: null, _stamp: 0,
  };
}

const VEPS = 1e-3;
function voxSolid(v, ix, iy, iz) {
  if (iy < 0 || iy >= v.H) return false;
  if (ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) return true; // 地图边界视为实心墙，防止走出官方场地
  const k = (iz * v.W + ix) * v.H + iy;
  if (v.bitpacked === false) return v.data[k] !== 0;
  return (v.data[k >> 3] & (1 << (k & 7))) !== 0;
}
function voxCellRange(v, x, z, r) {
  return {
    ix0: Math.floor((x - r - v.x0) / v.sx), ix1: Math.floor((x + r - Eps0(v.sx) - v.x0) / v.sx),
    iz0: Math.floor((z - r - v.z0) / v.sz), iz1: Math.floor((z + r - Eps0(v.sz) - v.z0) / v.sz),
  };
}
function Eps0(step) { return step * 1e-4; }

function voxCanStand(world, x, y, z, r, h) {
  const v = world.vox;
  const { ix0, ix1, iz0, iz1 } = voxCellRange(v, x, z, r);
  const iy0 = Math.floor((y + VEPS - v.y0) / v.sy), iy1 = Math.floor((y + h - VEPS - v.y0) / v.sy);
  if (iy1 < 0) return true;
  if (iy0 >= v.H) return true;
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    if (ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) return false;
    for (let iy = Math.max(0, iy0); iy <= Math.min(v.H - 1, iy1); iy++) {
      if (voxSolid(v, ix, iy, iz)) return false;
    }
  }
  return true;
}

function voxMoveHorizontal(world, pos, dx, dz, r, h, stepHeight = 0.0) {
  const v = world.vox;
  let hitX = false, hitZ = false;
  const reach = Math.max(Math.abs(dx), Math.abs(dz)) + 0.01;
  const moveAxis = (axis, delta) => {
    if (delta === 0) return false;
    const nx = axis === 0 ? pos.x + delta : pos.x;
    const nz = axis === 2 ? pos.z + delta : pos.z;
    // 地图边界
    let bMin = Infinity, bMax = -Infinity, bBlock = false;
    if (axis === 0) {
      if (nx - r < v.minX) { bBlock = true; bMin = v.minX; }
      if (nx + r > v.maxX) { bBlock = true; bMax = v.maxX; }
    } else {
      if (nz - r < v.minZ) { bBlock = true; bMin = v.minZ; }
      if (nz + r > v.maxZ) { bBlock = true; bMax = v.maxZ; }
    }
    const { ix0, ix1, iz0, iz1 } = voxCellRange(v, nx, nz, r);
    const iy0 = Math.floor((pos.y + VEPS - v.y0) / v.sy), iy1 = Math.floor((pos.y + h - VEPS - v.y0) / v.sy);
    let blocked = bBlock, maxTop = -Infinity, minFace = bMin, maxFace = bMax;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        if (!voxSolid(v, ix, iy, iz)) continue;
        blocked = true;
        const top = v.y0 + (iy + 1) * v.sy;
        if (top > maxTop) maxTop = top;
        if (axis === 0) { const f0 = v.x0 + ix * v.sx; if (f0 < minFace) minFace = f0; const f1 = f0 + v.sx; if (f1 > maxFace) maxFace = f1; }
        else { const f0 = v.z0 + iz * v.sz; if (f0 < minFace) minFace = f0; const f1 = f0 + v.sz; if (f1 > maxFace) maxFace = f1; }
      }
    }
    if (!blocked) { if (axis === 0) pos.x = nx; else pos.z = nz; return false; }
    // 台阶自动上步：挡路体素顶面全部在 stepHeight 内，且站上去不顶头
    if (stepHeight > 0 && maxTop - pos.y <= stepHeight + 1e-4 && maxTop - pos.y > -0.05 && voxCanStand(world, nx, maxTop + VEPS, nz, r, h)) {
      pos.y = maxTop + VEPS;
      if (axis === 0) pos.x = nx; else pos.z = nz;
      return false;
    }
    // 贴边：把位移夹到阻挡面外侧
    if (axis === 0) {
      if (delta > 0) pos.x = Math.min(pos.x, (Number.isFinite(minFace) ? minFace : nx) - r - 1e-4);
      else pos.x = Math.max(pos.x, (Number.isFinite(maxFace) ? maxFace : nx) + r + 1e-4);
    } else {
      if (delta > 0) pos.z = Math.min(pos.z, (Number.isFinite(minFace) ? minFace : nz) - r - 1e-4);
      else pos.z = Math.max(pos.z, (Number.isFinite(maxFace) ? maxFace : nz) + r + 1e-4);
    }
    return true;
  };
  hitX = moveAxis(0, dx);
  hitZ = moveAxis(2, dz);
  return { hitX, hitZ, reach };
}

// 在脚底下方 maxDown..maxUp 找最高体素顶面（用于落地/下台阶/站立检测）
function voxGroundTop(world, x, z, r, maxUp, minTop) {
  const v = world.vox;
  const { ix0, ix1, iz0, iz1 } = voxCellRange(v, x, z, r);
  const iyHi = Math.min(v.H - 1, Math.floor((maxUp - v.y0) / v.sy) + 1);
  const iyLo = Math.max(0, Math.floor((minTop - v.y0) / v.sy) - 1);
  let best = null;
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    for (let iy = iyHi; iy >= iyLo; iy--) {
      if (!voxSolid(v, ix, iy, iz)) continue;
      const top = v.y0 + (iy + 1) * v.sy;
      if (top > maxUp + 1e-5) continue;
      if (top < minTop - 1e-5) break;
      if (best === null || top > best) best = top;
      break;
    }
  }
  return best;
}

function voxMoveVertical(world, pos, dy, r, h) {
  const v = world.vox;
  let landed = false, ceil = false;
  const ny = pos.y + dy;
  if (dy <= 0) {
    const rr = r * 0.92;
    const best = voxGroundTop(world, pos.x, pos.z, rr, pos.y + 0.06, ny);
    if (best !== null) { pos.y = best; landed = true; }
    else pos.y = Math.max(ny, -30);
  } else {
    const { ix0, ix1, iz0, iz1 } = voxCellRange(v, pos.x, pos.z, r * 0.92);
    const head0 = pos.y + h;
    let hitY = null;
    const iyHi = Math.min(v.H - 1, Math.ceil((ny + h - v.y0) / v.sy));
    for (let iy = Math.max(0, Math.floor((head0 - 0.08 - v.y0) / v.sy)); iy <= iyHi; iy++) {
      const bottom = v.y0 + iy * v.sy;
      if (bottom < head0 - 0.08) continue;
      if (bottom > ny + h + 1e-4) break;
      let solid = false;
      for (let iz = iz0; iz <= iz1 && !solid; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        if (voxSolid(v, ix, iy, iz)) { solid = true; break; }
      }
      if (solid && bottom >= head0 - 0.08) { hitY = bottom; break; }
    }
    if (hitY !== null) { pos.y = hitY - h - 1e-4; ceil = true; }
    else pos.y = ny;
  }
  return { landed, ceil };
}

function voxGrounded(world, pos, r) {
  const top = voxGroundTop(world, pos.x, pos.z, r * 0.92, pos.y + 0.06, pos.y - 0.08);
  return top !== null && pos.y - top >= -0.08 && pos.y - top <= 0.06;
}

function voxSnapDown(world, pos, r, maxDrop = 0.36) {
  const top = voxGroundTop(world, pos.x, pos.z, r * 0.92, pos.y + 0.06, pos.y - maxDrop);
  if (top !== null) { pos.y = top; return true; }
  return false;
}

// 3D DDA 体素射线（与 AABB 版 raycastWorld 返回结构一致）
function voxRaycast(world, origin, dir, maxDist = 200, ignoreFloor = false) {
  const v = world.vox;
  let ox = origin.x, oy = origin.y, oz = origin.z;
  let dx = dir.x, dy = dir.y, dz = dir.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-9) return null;
  dx /= len; dy /= len; dz /= len;
  let ix = Math.floor((ox - v.x0) / v.sx), iy = Math.floor((oy - v.y0) / v.sy), iz = Math.floor((oz - v.z0) / v.sz);
  if (iy < 0 || ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) {
    if (ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) return null;
  }
  if (iy >= 0 && iy < v.H && ix >= 0 && ix < v.W && iz >= 0 && iz < v.D && voxSolid(v, ix, iy, iz)) return null; // 起点在实心内
  const signX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const signY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const signZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
  const invX = dx !== 0 ? 1 / Math.abs(dx) : Infinity;
  const invY = dy !== 0 ? 1 / Math.abs(dy) : Infinity;
  const invZ = dz !== 0 ? 1 / Math.abs(dz) : Infinity;
  let tMaxX = signX === 0 ? Infinity : ((signX > 0 ? v.x0 + (ix + 1) * v.sx - ox : ox - (v.x0 + ix * v.sx)) * invX);
  let tMaxY = signY === 0 ? Infinity : ((signY > 0 ? v.y0 + (iy + 1) * v.sy - oy : oy - (v.y0 + iy * v.sy)) * invY);
  let tMaxZ = signZ === 0 ? Infinity : ((signZ > 0 ? v.z0 + (iz + 1) * v.sz - oz : oz - (v.z0 + iz * v.sz)) * invZ);
  const tDeltaX = v.sx * invX, tDeltaY = v.sy * invY, tDeltaZ = v.sz * invZ;
  let t = 0, axis = -1, sign = 0;
  for (let guard = 0; guard < 8000; guard++) {
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) { t = tMaxX; tMaxX += tDeltaX; ix += signX; axis = 0; sign = -signX; }
    else if (tMaxY <= tMaxZ) { t = tMaxY; tMaxY += tDeltaY; iy += signY; axis = 1; sign = -signY; }
    else { t = tMaxZ; tMaxZ += tDeltaZ; iz += signZ; axis = 2; sign = -signZ; }
    if (t > maxDist) return null;
    if (iy < 0) { if (signY < 0) return null; continue; }
    if (iy >= v.H) { if (signY > 0) return null; continue; }
    if (ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) return null;
    if (!voxSolid(v, ix, iy, iz)) continue;
    // ignoreFloor：忽略朝上的地面命中（技能落点用）
    if (ignoreFloor && axis === 1 && sign === 1) continue;
    const minX = v.x0 + ix * v.sx, maxX = minX + v.sx, minY = v.y0 + iy * v.sy, maxY = minY + v.sy, minZ = v.z0 + iz * v.sz, maxZ = minZ + v.sz;
    const normal = { x: axis === 0 ? sign : 0, y: axis === 1 ? sign : 0, z: axis === 2 ? sign : 0 };
    const tag = (axis === 1 && sign === 1) ? 'floor' : (axis === 1 && sign === -1 ? 'ceil' : 'wall');
    return {
      t, point: { x: ox + dx * t, y: oy + dy * t, z: oz + dz * t }, normal,
      collider: { minX, maxX, minY, maxY, minZ, maxZ, tag, thickness: axis === 1 ? v.sy : (axis === 0 ? v.sx : v.sz), voxel: true },
    };
  }
  return null;
}
