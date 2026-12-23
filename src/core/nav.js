// S9 导航网格：基于 buildGridMap() 生成的可走格（含高差 / 楼梯 / 悬空平台）做 4 邻接 A* + 路径拉直
// 纯逻辑模块（不依赖 three.js），Node 无头测试与浏览器对局共用。
// 约定：世界坐标与 map-loader 一致，x ∈ [-W*tile/2, W*tile/2]，z ∈ [-H*tile/2, H*tile/2]；
//       角色 y 为脚底高度，导航节点高度取该格可站立的最高面（平台格取平台顶面）。

import { moveHorizontal, moveVertical, queryXZ, canStand } from './collision.js?v=71e04303';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(node) {
    const a = this.a; a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

/**
 * 由 buildGridMap() 的地图对象构建导航栅格。
 * @param {object} map  { W,H,tile,grid,isFloor,cellH,platformTop,stairAt,width,depth,sites,spawns }
 * @param {object} opts { maxStep=0.5, clearance=0.30 }
 */
export function buildNav(map, opts = {}) {
  const W = map.W, H = map.H, tile = map.tile || 1;
  const halfW = W * tile / 2, halfH = H * tile / 2;
  const maxStep = opts.maxStep ?? 0.5;
  const clearance = opts.clearance ?? 0.30;
  const N = W * H;
  const walk = new Uint8Array(N);
  const nodeOK = new Uint8Array(N); // S16：地面格中真正可站人、可作导航节点的格（剔除被陈设压住的格）
  const height = new Float32Array(N);
  let walkCount = 0;

  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const ch = map.grid ? map.grid[z][x] : '.';
      if (!map.isFloor[z][x]) continue;
      if (ch === 'o') continue;                 // 矮箱留给玩家跳上，AI 绕行
      const idx = z * W + x;
      let h = map.cellH ? map.cellH[z][x] : 0;
      const pt = map.platformTop ? map.platformTop[z][x] : NaN;
      if (!Number.isNaN(pt) && pt > h) h = pt;  // 平台格走上层
      walk[idx] = 1; nodeOK[idx] = 1; height[idx] = h; walkCount++;
    }
  }

  const inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
  const idxOf = (gx, gz) => gz * W + gx;
  const cellX = (gx) => (gx + 0.5) * tile - halfW;
  const cellZ = (gz) => (gz + 0.5) * tile - halfH;
  const overlapsCap = (c, x, y, z, r) => x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ;
  // S16：导航胶囊半径须大于玩家碰撞半径（0.38），否则贴边 0.2m 的陈设会把路“算通但走不过去”
  const R = 0.42;
  const world = opts.world || map.world || null;
  // S16：格心必须真能站下（胶囊半径 R）——陈设（花坛 / 木箱 / 沙袋）边角压住格心的伪可走格直接剔除，
  // 否则路径会给 bot 一个它永远站不上去的路点，卡在物体角上反复重寻路。
  if (world) {
    const _c = [];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x;
      if (!nodeOK[i]) continue;
      // 只查 2m 内存在实体（deco / crate / prop 等）的格，其余直接放行（省 ~90% 查询）
      queryXZ(world, cellX(x) - 1.2, cellZ(z) - 1.2, cellX(x) + 1.2, cellZ(z) + 1.2, _c);
      let blocked = false;
      for (const c of _c) {
        if (c.tag === 'floor' || c.tag === 'platform' || c.tag === 'stair' || c.tag === 'ramp') continue;
        if (c.maxY <= height[i] + 0.46 + 1e-4 || c.minY >= height[i] + 1.75) continue; // 可跨上 / 在头顶之上
        if (overlapsCap(c, cellX(x), height[i] + 0.02, cellZ(z), R)) { blocked = true; break; }
      }
      if (blocked) nodeOK[i] = 0;
    }
  }
  // 4 邻接边是否能真实走通：直接拿角色胶囊在地图碰撞体上试走一小步（自动上台阶 / 撞墙 / 道具 / 矮箱全部以物理为准）
  const edgeOK = new Uint8Array(N * 4); // 方向索引同 DIRS
  const BODY_H = 1.75, STEP_H = 0.46;

  function settleAt(x, z, nearH) {
    const pos = { x, y: nearH + 0.65, z };
    moveVertical(world, pos, -3.0, R, BODY_H);
    return pos;
  }
  function canWalkEdge(ax, az, ah, bx, bz, bh) {
    if (!world) return Math.abs(bh - ah) <= 0.55;
    const pos = settleAt(ax, az, ah);
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    const n = Math.max(4, Math.ceil(dist / 0.08));
    const sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      moveHorizontal(world, pos, sx, sz, R, BODY_H, STEP_H);
      moveVertical(world, pos, -Math.max(0.05, Math.abs(sz) + Math.abs(sx)), R, BODY_H);
    }
    // 落地校准后再看是否到了目标格中心附近
    const tx = bx, tz = bz;
    const got = Math.hypot(pos.x - tx, pos.z - tz);
    if (got > 0.42) return false;
    const p2 = settleAt(tx, tz, bh);
    return Math.abs(pos.y - p2.y) <= 0.7;
  }
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const a = idxOf(x, z);
      if (!nodeOK[a]) continue;
      // 只算 +X (0) / +Z (2) 两条，反向 (1 / 3) 共享结果
      for (const d of [0, 2]) {
        const [dx, dz] = DIRS[d];
        const nx = x + dx, nz = z + dz;
        if (!inb(nx, nz)) continue;
        const b = idxOf(nx, nz);
        if (!nodeOK[b]) continue;
        if (canWalkEdge(cellX(x), cellZ(z), height[a], cellX(nx), cellZ(nz), height[b])) {
          edgeOK[a * 4 + d] = 1;
          edgeOK[b * 4 + (d ^ 1)] = 1;
        }
      }
    }
  }
  const cellOfWorld = (wx, wz) => ({
    gx: clamp(Math.floor((wx + halfW) / tile), 0, W - 1),
    gz: clamp(Math.floor((wz + halfH) / tile), 0, H - 1),
  });
  const worldOfCell = (gx, gz) => ({ x: cellX(gx), y: height[idxOf(gx, gz)], z: cellZ(gz), gx, gz });
  const walkableAt = (gx, gz) => inb(gx, gz) && nodeOK[idxOf(gx, gz)] === 1;
  const heightAtCell = (gx, gz) => height[idxOf(gx, gz)];
  const heightAt = (wx, wz) => {
    const { gx, gz } = cellOfWorld(wx, wz);
    return walkableAt(gx, gz) ? height[idxOf(gx, gz)] : null;
  };

  /** 最近可走格：以目标格为中心逐圈向外找，优先欧氏距离最近 */
  function nearestCell(wx, wz, maxR = 18) {
    const c = cellOfWorld(wx, wz);
    for (let r = 0; r <= maxR; r++) {
      let best = null, bd = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const gx = c.gx + dx, gz = c.gz + dz;
          if (!walkableAt(gx, gz)) continue;
          const px = cellX(gx), pz = cellZ(gz);
          const d = (px - wx) * (px - wx) + (pz - wz) * (pz - wz) + Math.abs(height[idxOf(gx, gz)] - (heightAt(c.gx, c.gz) ?? 0)) * 0.01;
          if (d < bd) { bd = d; best = { gx, gz }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** 吸附到最近可走格中心，返回世界坐标 */
  function snap(wx, wz, maxR = 18) {
    const c = nearestCell(wx, wz, maxR);
    if (c) return worldOfCell(c.gx, c.gz);
    return null;
  }

  const _lineCand = [];
  /** 直线可走性：沿线采样，检查经过的格间边必须物理连通，并带 0.28m 净空防贴角 */
  function lineClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return true;
    const n = Math.max(1, Math.ceil(dist / 0.12));
    let prevIdx = -1, prevGx = 0, prevGz = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = ax + dx * t, z = az + dz * t;
      const c = cellOfWorld(x, z);
      if (!walkableAt(c.gx, c.gz)) return false;
      const idx = idxOf(c.gx, c.gz);
      if (prevIdx >= 0 && idx !== prevIdx) {
        const sdx = c.gx - prevGx, sdz = c.gz - prevGz;
        if (Math.abs(sdx) + Math.abs(sdz) !== 1) return false;
        let dir = -1;
        for (let d = 0; d < 4; d++) if (DIRS[d][0] === sdx && DIRS[d][1] === sdz) { dir = d; break; }
        if (dir < 0 || !edgeOK[prevIdx * 4 + dir]) return false;
      }
      prevIdx = idx; prevGx = c.gx; prevGz = c.gz;
      for (const [ox, oz] of [[0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36]]) {
        const nc = cellOfWorld(x + ox, z + oz);
        if (!walkableAt(nc.gx, nc.gz)) return false;
      }
    }
    // S16：物理扫掠——格子边界 `o` 判不出的贴边陈设（花坛 / 木箱 / 沙袋 / 桶 等 deco 碰撞体）会“格子算通、真走卡死”。
    // 对每个候选碰撞体求“线段到 AABB 最近点”，距离 < R 且高出可跨台阶 → 该直线不可直达（改走格子路点绕行）。
    if (world) {
      const cand = queryXZ(world, Math.min(ax, bx) - R, Math.min(az, bz) - R, Math.max(ax, bx) + R, Math.max(az, bz) + R, _lineCand);
      if (cand.length) {
        const SWEEP_R = R - 0.06, SWEEP_STEP = 0.46, SWEEP_H = 1.75;
        const len2 = dx * dx + dz * dz;
        for (const c of cand) {
          if (c.tag === 'ramp' || c.tag === 'stair') continue; // 斜面 / 台阶可拾级而上
          // 求线段上离该 AABB 最近的点（投影迭代 3 次即可收敛）
          let t = clamp(((c.minX + c.maxX) * 0.5 - ax) * dx + ((c.minZ + c.maxZ) * 0.5 - az) * dz, 0, len2 * 1.0001) / (len2 || 1);
          let px = ax + dx * t, pz = az + dz * t;
          for (let k = 0; k < 3; k++) {
            const qx = clamp(px, c.minX, c.maxX), qz = clamp(pz, c.minZ, c.maxZ);
            t = clamp(((qx - ax) * dx + (qz - az) * dz) / (len2 || 1), 0, 1);
            px = ax + dx * t; pz = az + dz * t;
          }
          const qx = clamp(px, c.minX, c.maxX), qz = clamp(pz, c.minZ, c.maxZ);
          const ddx = px - qx, ddz = pz - qz;
          if (ddx * ddx + ddz * ddz >= SWEEP_R * SWEEP_R) continue;
          const y = heightAt(px, pz);
          if (y === null) continue;
          if (c.maxY <= y + SWEEP_STEP || c.minY >= y + SWEEP_H) continue; // 够得着当台阶上 / 在头顶之上
          return false;
        }
      }
    }
    return true;
  }

  /**
   * 寻路：返回世界坐标路点数组（不含起点，终点为吸附后的可走格中心）；无路返回 null。
   * @param {{x:number,z:number}} from
   * @param {{x:number,z:number}} to
   * @param {object} o { exactEnd=false, maxExpand=20000 }
   */
  function findPath(from, to, o = {}) {
    if (!from || !to) return null;
    const sc = nearestCell(from.x, from.z, 6);
    const gc = nearestCell(to.x, to.z, 18);
    if (!sc || !gc) return null;
    const startIdx = idxOf(sc.gx, sc.gz), goalIdx = idxOf(gc.gx, gc.gz);
    if (startIdx === goalIdx) {
      const p = worldOfCell(gc.gx, gc.gz);
      return [{ x: o.exactEnd ? to.x : p.x, y: p.y, z: o.exactEnd ? to.z : p.z }];
    }
    const g = new Float32Array(N); g.fill(Infinity);
    const f = new Float32Array(N); f.fill(Infinity);
    const came = new Int32Array(N); came.fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    const hx = (idx) => { const x = idx % W, z = (idx / W) | 0; return Math.abs(x - gc.gx) + Math.abs(z - gc.gz); };
    g[startIdx] = 0; f[startIdx] = hx(startIdx);
    heap.push({ idx: startIdx, f: f[startIdx] });
    let expanded = 0, found = false;
    const maxExpand = o.maxExpand ?? 20000;
    while (heap.size) {
      const cur = heap.pop();
      const u = cur.idx;
      if (closed[u]) continue;
      closed[u] = 1;
      if (u === goalIdx) { found = true; break; }
      if (++expanded > maxExpand) break;
      const ux = u % W, uz = (u / W) | 0, uh = height[u];
      for (const [dx, dz] of DIRS) {
        const nx = ux + dx, nz = uz + dz;
        if (!walkableAt(nx, nz)) continue;
        const v = idxOf(nx, nz);
        if (closed[v]) continue;
        let d = -1;
        for (let k = 0; k < 4; k++) if (DIRS[k][0] === dx && DIRS[k][1] === dz) { d = k; break; }
        if (d < 0 || !edgeOK[u * 4 + d]) continue;
        const dh = Math.abs(height[v] - uh);
        // 台阶略加代价让路线优先走平路
        const step = 1 + Math.min(0.8, dh) * 0.35;
        const ng = g[u] + step;
        if (ng < g[v]) {
          g[v] = ng; came[v] = u;
          f[v] = ng + hx(v) * 1.02;
          heap.push({ idx: v, f: f[v] });
        }
      }
    }
    if (!found) return null;
    // 回溯格路径
    const cells = [];
    for (let cur = goalIdx; cur !== -1; cur = came[cur]) cells.push(cur);
    cells.reverse();
    // 拉直：贪心找最远可直达点
    const pts = cells.map((idx) => worldOfCell(idx % W, (idx / W) | 0));
    const out = [];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !lineClear(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
      const p = pts[j];
      out.push({ x: p.x, y: p.y, z: p.z });
      i = j;
    }
    if (!out.length) return null;
    if (o.exactEnd) {
      // 若终点就在可走格内且直线可达，直接收尾到真实目标点
      const last = out[out.length - 1];
      const tx = to.x, tz = to.z;
      if (walkableAt(cellOfWorld(tx, tz).gx, cellOfWorld(tx, tz).gz) && lineClear(last.x, last.z, tx, tz)) {
        out.push({ x: tx, y: heightAt(tx, tz) ?? last.y, z: tz });
      }
    }
    return out;
  }

  /** 粗略最短路长度（格数），用于分配最近队员 */
  function pathLength(from, to) {
    const p = findPath(from, to);
    if (!p) return Infinity;
    let len = 0, px = from.x, pz = from.z, py = from.y ?? heightAt(from.x, from.z) ?? 0;
    for (const q of p) { len += Math.hypot(q.x - px, q.z - pz) + Math.abs(q.y - py) * 0.5; px = q.x; pz = q.z; py = q.y; }
    return len;
  }

  return {
    W, H, tile, halfW, halfH, walk, nodeOK, height, walkCount, edgeOK,
    maxStep, clearance, world,
    cellOfWorld, worldOfCell, walkableAt, heightAtCell, heightAt,
    nearestCell, snap, lineClear, findPath, pathLength,
  };
}