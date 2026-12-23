// S16.73 官方场景专用快速射线检测：三角面分块 AABB 加速（不依赖额外库）
// 官方亚海悬城 220 万三角面，整网格 raycast 单发 150~250ms 会卡手；按每 64 个三角面一组建局部空间 AABB，
// 先用包围球筛网格 → 球面入射距离排序提前退出 → 块 AABB 筛 → 只对命中块内三角面做 Möller–Trumbore。
import * as THREE from 'three';

const CHUNK = 64;

function buildMeshAccel(mesh, worldSphere) {
  const geom = mesh.geometry;
  const pos = geom && geom.attributes && geom.attributes.position;
  if (!pos) return null;
  const idx = geom.index;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  if (triCount <= 0) return null;
  const nChunks = Math.ceil(triCount / CHUNK);
  const bounds = new Float32Array(nChunks * 6);
  for (let c = 0; c < nChunks; c++) {
    const b = c * 6;
    bounds[b] = Infinity; bounds[b + 1] = Infinity; bounds[b + 2] = Infinity;
    bounds[b + 3] = -Infinity; bounds[b + 4] = -Infinity; bounds[b + 5] = -Infinity;
  }
  // 快速路径：非交错 Float32 位置 + 常见索引数组
  const arr = pos.array, ia = idx && idx.array;
  const fast = arr && !pos.isInterleavedBufferAttribute && pos.itemSize === 3 && arr.BYTES_PER_ELEMENT === 4 && !pos.normalized;
  const fastIdx = !idx || (ia && (ia.BYTES_PER_ELEMENT === 2 || ia.BYTES_PER_ELEMENT === 4));
  for (let t = 0; t < triCount; t++) {
    let x0, y0, z0, x1, y1, z1, x2, y2, z2;
    if (fast && fastIdx) {
      const i0 = idx ? ia[t * 3] * 3 : t * 9;
      const i1 = idx ? ia[t * 3 + 1] * 3 : i0 + 3;
      const i2 = idx ? ia[t * 3 + 2] * 3 : i0 + 6;
      x0 = arr[i0]; y0 = arr[i0 + 1]; z0 = arr[i0 + 2];
      x1 = arr[i1]; y1 = arr[i1 + 1]; z1 = arr[i1 + 2];
      x2 = arr[i2]; y2 = arr[i2 + 1]; z2 = arr[i2 + 2];
    } else {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : i0 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : i0 + 2;
      x0 = pos.getX(i0); y0 = pos.getY(i0); z0 = pos.getZ(i0);
      x1 = pos.getX(i1); y1 = pos.getY(i1); z1 = pos.getZ(i1);
      x2 = pos.getX(i2); y2 = pos.getY(i2); z2 = pos.getZ(i2);
    }
    let mnx = x0 < x1 ? x0 : x1; if (x2 < mnx) mnx = x2;
    let mny = y0 < y1 ? y0 : y1; if (y2 < mny) mny = y2;
    let mnz = z0 < z1 ? z0 : z1; if (z2 < mnz) mnz = z2;
    let mxx = x0 > x1 ? x0 : x1; if (x2 > mxx) mxx = x2;
    let mxy = y0 > y1 ? y0 : y1; if (y2 > mxy) mxy = y2;
    let mxz = z0 > z1 ? z0 : z1; if (z2 > mxz) mxz = z2;
    const b = ((t / CHUNK) | 0) * 6;
    if (mnx < bounds[b]) bounds[b] = mnx;
    if (mny < bounds[b + 1]) bounds[b + 1] = mny;
    if (mnz < bounds[b + 2]) bounds[b + 2] = mnz;
    if (mxx > bounds[b + 3]) bounds[b + 3] = mxx;
    if (mxy > bounds[b + 4]) bounds[b + 4] = mxy;
    if (mxz > bounds[b + 5]) bounds[b + 5] = mxz;
  }
  const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
  return { mesh, sphere: worldSphere, inv, pos, idx, triCount, chunk: CHUNK, bounds, nChunks, fast: fast && fastIdx };
}

function readTri(rec, t, out) {
  const pos = rec.pos, idx = rec.idx, a = pos.array, ia = idx && idx.array;
  if (rec.fast) {
    const i0 = idx ? ia[t * 3] * 3 : t * 9;
    const i1 = idx ? ia[t * 3 + 1] * 3 : i0 + 3;
    const i2 = idx ? ia[t * 3 + 2] * 3 : i0 + 6;
    out[0] = a[i0]; out[1] = a[i0 + 1]; out[2] = a[i0 + 2];
    out[3] = a[i1]; out[4] = a[i1 + 1]; out[5] = a[i1 + 2];
    out[6] = a[i2]; out[7] = a[i2 + 1]; out[8] = a[i2 + 2];
  } else {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : i0 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : i0 + 2;
    out[0] = pos.getX(i0); out[1] = pos.getY(i0); out[2] = pos.getZ(i0);
    out[3] = pos.getX(i1); out[4] = pos.getY(i1); out[5] = pos.getZ(i1);
    out[6] = pos.getX(i2); out[7] = pos.getY(i2); out[8] = pos.getZ(i2);
  }
}

// 块 AABB slab 测试；返回进入距离或 -1
function slabHit(o, d, b, base, tLimit) {
  let tmin = 0, tmax = tLimit;
  // X
  if (Math.abs(d.x) < 1e-9) { if (o.x < b[base] || o.x > b[base + 3]) return -1; }
  else { const inv = 1 / d.x; let t1 = (b[base] - o.x) * inv, t2 = (b[base + 3] - o.x) * inv; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return -1; }
  // Y
  if (Math.abs(d.y) < 1e-9) { if (o.y < b[base + 1] || o.y > b[base + 4]) return -1; }
  else { const inv = 1 / d.y; let t1 = (b[base + 1] - o.y) * inv, t2 = (b[base + 4] - o.y) * inv; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return -1; }
  // Z
  if (Math.abs(d.z) < 1e-9) { if (o.z < b[base + 2] || o.z > b[base + 5]) return -1; }
  else { const inv = 1 / d.z; let t1 = (b[base + 2] - o.z) * inv, t2 = (b[base + 5] - o.z) * inv; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return -1; }
  return tmin;
}

const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _cv = new THREE.Vector3();
const _wp = new THREE.Vector3(), _wn = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _tri = new Float32Array(9);

// 对单个网格在局部空间做加速求交；返回 { point, normal, distance }（世界空间）或 null
function intersectMesh(rec, origin, dir, maxDist, bestDist) {
  const inv = rec.inv;
  _lo.copy(origin).applyMatrix4(inv);
  _ld.copy(dir).transformDirection(inv);
  const limit = bestDist < maxDist ? bestDist : maxDist;
  let bestT = limit, hit = false;
  let hx = 0, hy = 0, hz = 0, nx = 0, ny = 0, nz = 0;
  const b = rec.bounds, nCh = rec.nChunks, chunk = rec.chunk;
  const o = _lo, d = _ld;
  for (let c = 0; c < nCh; c++) {
    const base = c * 6;
    const te = slabHit(o, d, b, base, bestT);
    if (te < 0) continue;
    const t0 = c * chunk;
    const t1 = Math.min(rec.triCount, t0 + chunk);
    for (let t = t0; t < t1; t++) {
      readTri(rec, t, _tri);
      const ax = _tri[0], ay = _tri[1], az = _tri[2];
      const e1x = _tri[3] - ax, e1y = _tri[4] - ay, e1z = _tri[5] - az;
      const e2x = _tri[6] - ax, e2y = _tri[7] - ay, e2z = _tri[8] - az;
      // Möller–Trumbore（双面）
      const px = d.y * e2z - d.z * e2y;
      const py = d.z * e2x - d.x * e2z;
      const pz = d.x * e2y - d.y * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-10 && det < 1e-10) continue;
      const invDet = 1 / det;
      const sx = o.x - ax, sy = o.y - ay, sz = o.z - az;
      const u = (sx * px + sy * py + sz * pz) * invDet;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y;
      const qy = sz * e1x - sx * e1z;
      const qz = sx * e1y - sy * e1x;
      const v = (d.x * qx + d.y * qy + d.z * qz) * invDet;
      if (v < 0 || u + v > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * invDet;
      if (tt <= 0.02 || tt >= bestT) continue;
      bestT = tt; hit = true;
      hx = o.x + d.x * tt; hy = o.y + d.y * tt; hz = o.z + d.z * tt;
      // 面法线 = e1 × e2
      nx = e1y * e2z - e1z * e2y; ny = e1z * e2x - e1x * e2z; nz = e1x * e2y - e1y * e2x;
      if (nx * d.x + ny * d.y + nz * d.z > 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
  }
  if (!hit) return null;
  _wp.set(hx, hy, hz).applyMatrix4(rec.mesh.matrixWorld);
  const dist = _wp.distanceTo(origin);
  if (dist > maxDist) return null;
  _nm.getNormalMatrix(rec.mesh.matrixWorld);
  _wn.set(nx, ny, nz).applyMatrix3(_nm).normalize();
  // 保险：法线始终朝向射线来向
  if (_wn.x * dir.x + _wn.y * dir.y + _wn.z * dir.z > 0) _wn.negate();
  const m = Array.isArray(rec.mesh.material) ? rec.mesh.material[0] : rec.mesh.material;
  return { point: _wp.clone(), normal: _wn.clone(), meshName: (m && m.name) || rec.mesh.name || '', distance: dist };
}

/** 预建所有目标网格的分块加速结构 */
export function buildMeshRaycast(targets) {
  const recs = [];
  const tBuild = typeof performance !== 'undefined' ? performance.now() : 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    t.mesh.updateMatrixWorld(true);
    const rec = buildMeshAccel(t.mesh, t.sphere);
    if (rec) recs.push(rec);
  }
  const buildMs = (typeof performance !== 'undefined' ? performance.now() : 0) - tBuild;
  return { recs, buildMs, triangles: recs.reduce((s, r) => s + r.triCount, 0), chunks: recs.reduce((s, r) => s + r.nChunks, 0) };
}

// 世界空间射线求交；返回最近命中 { point, normal, meshName, distance } 或 null
export function raycastMeshAccel(accel, origin, dir, maxDist) {
  const recs = accel.recs;
  const v = _cv;
  const cand = [];
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i];
    const sp = rec.sphere;
    v.copy(sp.center).sub(origin);
    const tca = v.dot(dir);
    const d2 = v.lengthSq() - tca * tca;
    const rr = sp.radius * sp.radius;
    if (d2 > rr) continue;
    const thc = Math.sqrt(Math.max(0, rr - d2));
    const t1 = tca + thc;
    if (t1 < 0) continue;
    const entry = Math.max(0, tca - thc);
    if (entry <= maxDist) cand.push({ rec, t: entry });
  }
  cand.sort((a, b) => a.t - b.t);
  let best = null, bestDist = maxDist;
  for (let i = 0; i < cand.length; i++) {
    const c = cand[i];
    if (c.t > bestDist) break;
    const h = intersectMesh(c.rec, origin, dir, maxDist, bestDist);
    if (h && h.distance < bestDist) { best = h; bestDist = h.distance; }
  }
  return best;
}