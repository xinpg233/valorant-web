// S16.76 官方亚海悬城导航适配器（直接读 valorstrike 蓝本的 navigation.json）
// 官方 navigation.json：step=0.75m，11294 个采样节点、8 邻接、capsuleRadius=0.455（官方保证可站净空）。
// 这里不做任何手写地图估算：从官方 spawnNodes 出发取连通节点集，A* 直接在官方邻接图上跑，
// 路径拉直时用官方节点高度 + 官方体素碰撞（collision.js vox 世界）验证真实可走性。
// 对外接口与 src/core/nav.js 的 buildNav() 产物一致，bot.js / botmatch.js 可无缝调用。

function makeHeap() {
  const f = [], idx = [];
  return {
    get size() { return f.length; },
    push(key, val) {
      f.push(key); idx.push(val);
      let i = f.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (f[p] <= f[i]) break;
        [f[p], f[i]] = [f[i], f[p]];
        [idx[p], idx[i]] = [idx[i], idx[p]];
        i = p;
      }
    },
    pop() {
      if (!f.length) return null;
      const top = idx[0];
      const lf = f.pop(), li = idx.pop();
      if (f.length) {
        f[0] = lf; idx[0] = li;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < f.length && f[l] < f[m]) m = l;
          if (r < f.length && f[r] < f[m]) m = r;
          if (m === i) break;
          [f[m], f[i]] = [f[i], f[m]];
          [idx[m], idx[i]] = [idx[i], idx[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

/**
 * @param {object} navData 官方 navigation.json（nodes, adj, valid, spawnNodes, siteNodes, step, capsuleRadius）
 * @param {object} opts { world }
 */
export function buildOfficialNav(navData, opts = {}) {
  const nodes = navData.nodes;
  const adjRaw = navData.adj;
  const validRaw = navData.valid;
  const step = navData.step || 0.75;
  const N = nodes.length;
  const world = opts.world || null;
  const active = new Uint8Array(N);
  const valid = i => !validRaw || validRaw[i] !== false;
  // 从官方双方出生点出发求连通集（与 valorstrike 的到达性规则一致：排除屋顶/装饰层等不可达节点）
  {
    const q = [];
    for (const s of navData.spawnNodes || []) if (valid(s)) { active[s] = 1; q.push(s); }
    if (!q.length) for (let i = 0; i < N; i++) if (valid(i)) { active[i] = 1; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of adjRaw[u]) if (valid(v) && !active[v]) { active[v] = 1; q.push(v); }
    }
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    if (!active[i]) continue;
    const p = nodes[i];
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
  }
  const x0 = minX, z0 = minZ;
  const W = Math.round((maxX - minX) / step) + 1;
  const H = Math.round((maxZ - minZ) / step) + 1;
  const halfW = W * step / 2, halfH = H * step / 2;
  const cellIdx = (gx, gz) => gz * W + gx;
  const cellX = gx => x0 + gx * step;
  const cellZ = gz => z0 + gz * step;
  const gxs = new Int16Array(N), gzs = new Int16Array(N);
  const reps = new Int32Array(W * H).fill(-1);
  const buckets = new Array(W * H);
  // 只保留官方图内真正允许的高差邻接：每步上升 ≤0.5m（官方 8 邻接里 306 条 >0.46m 的“爬墙边”属于跳跃/装饰连接）
  const MAX_RISE = 0.5;
  const neighbors = new Array(N);
  let edgeCount = 0;
  for (let i = 0; i < N; i++) {
    if (!active[i]) continue;
    const p = nodes[i];
    const gx = Math.max(0, Math.min(W - 1, Math.round((p[0] - x0) / step)));
    const gz = Math.max(0, Math.min(H - 1, Math.round((p[2] - z0) / step)));
    gxs[i] = gx; gzs[i] = gz;
    const ci = cellIdx(gx, gz);
    if (!buckets[ci]) buckets[ci] = [];
    buckets[ci].push(i);
    if (reps[ci] < 0 || p[1] < nodes[reps[ci]][1]) reps[ci] = i;
  }
  for (let i = 0; i < N; i++) {
    if (!active[i]) continue;
    const p = nodes[i];
    const list = [];
    for (const j of adjRaw[i]) {
      if (!active[j]) continue;
      const q = nodes[j];
      if (q[1] - p[1] > MAX_RISE + 1e-3) continue;
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) > step * 1.6) continue;
      list.push(j);
    }
    neighbors[i] = list;
    edgeCount += list.length;
  }

  // 空间网格：环状扩展找最近官方节点
  function nearestNode(wx, wz, maxR = 18, yHint = null) {
    const cx = Math.round((wx - x0) / step), cz = Math.round((wz - z0) / step);
    const maxRing = Math.ceil(maxR / step) + 1;
    let best = -1, bestScore = Infinity;
    for (let r = 0; r <= maxRing; r++) {
      if (best >= 0 && r > 1) {
        // 找到候选后，外环最小可能距离已超过当前最佳时提前结束
        const minD = (r - 1) * step;
        const bd = Math.hypot(nodes[best][0] - wx, nodes[best][2] - wz);
        if (minD > bd) break;
      }
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const gx = cx + dx, gz = cz + dz;
        if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue;
        const arr = buckets[cellIdx(gx, gz)];
        if (!arr) continue;
        for (const i of arr) {
          const p = nodes[i];
          const dh = Math.hypot(p[0] - wx, p[2] - wz);
          if (dh > maxR) continue;
          let score = dh;
          if (yHint !== null && yHint !== undefined) score += Math.abs(p[1] - yHint) * 0.45;
          if (score < bestScore) { bestScore = score; best = i; }
        }
      }
      if (best >= 0 && r === 0) break;
    }
    return best;
  }
  function nodeObj(i) { const p = nodes[i]; return { x: p[0], y: p[1], z: p[2], gx: gxs[i], gz: gzs[i], i }; }
  function cellOfWorld(wx, wz) {
    return { gx: Math.max(0, Math.min(W - 1, Math.round((wx - x0) / step))), gz: Math.max(0, Math.min(H - 1, Math.round((wz - z0) / step))) };
  }
  function walkableAt(gx, gz) { return gx >= 0 && gz >= 0 && gx < W && gz < H && reps[cellIdx(gx, gz)] >= 0; }
  function worldOfCell(gx, gz) { const i = reps[cellIdx(gx, gz)]; return i >= 0 ? nodeObj(i) : null; }
  function heightAtCell(gx, gz) { const i = reps[cellIdx(gx, gz)]; return i >= 0 ? nodes[i][1] : 0; }
  function heightAt(wx, wz, yHint = null) {
    let i = nearestNode(wx, wz, 2.2, yHint);
    if (i < 0) i = nearestNode(wx, wz, 8, yHint);
    if (i < 0) i = nearestNode(wx, wz, 24, yHint);
    return i >= 0 ? nodes[i][1] : null;
  }
  function nearestCell(wx, wz, maxR = 18) {
    const i = nearestNode(wx, wz, maxR);
    return i >= 0 ? { gx: gxs[i], gz: gzs[i], i } : null;
  }
  function snap(wx, wz, maxR = 18, yHint = null) {
    const i = nearestNode(wx, wz, maxR, yHint);
    return i >= 0 ? nodeObj(i) : null;
  }

  // 路径拉直验证：沿线段每 0.3m 检查官方节点高度连续 + 官方体素碰撞净空。
  // 胶囊底部抬高到地面+0.40m 检查：楼梯/0.125m 台阶属可上步范围，不计为堵路；墙体/高箱仍会挡住。
  function lineClear(ax, az, bx, bz, ay = null, by = null) {
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return true;
    const n = Math.max(1, Math.ceil(dist / 0.15));
    let prevY = null;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = ax + dx * t, z = az + dz * t;
      const ci = cellOfWorld(x, z);
      let rep = reps[cellIdx(ci.gx, ci.gz)];
      if (rep < 0) {
        let bd = 1e9;
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          const gx = ci.gx + ox, gz = ci.gz + oz;
          if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue;
          const r = reps[cellIdx(gx, gz)];
          if (r < 0) continue;
          const p = nodes[r];
          const d = Math.hypot(p[0] - x, p[2] - z);
          if (d < bd) { bd = d; rep = r; }
        }
        if (rep < 0 || bd > 0.62) return false;
      }
      const hy = nodes[rep][1];
      const expect = (ay !== null && by !== null) ? (ay + (by - ay) * t) : hy;
      if (Math.abs(hy - expect) > 0.95) return false;
      if (prevY !== null && Math.abs(hy - prevY) > 0.62) return false;
      if (world && !navClearAt(world, x, hy + 0.36, z, 0.385, 1.36)) return false;
      prevY = hy;
    }
    return true;
  }

  // A*（带版本戳避免每次分配 11k 数组）
  const seenStamp = new Int32Array(N), closedStamp = new Int32Array(N);
  const gScore = new Float32Array(N), cameFrom = new Int32Array(N);
  let stamp = 0;
  function astar(startIdx, goalIdx, maxRise = MAX_RISE) {
    stamp++;
    const heap = makeHeap();
    const gx = nodes[goalIdx][0], gy = nodes[goalIdx][1], gz = nodes[goalIdx][2];
    const start = nodes[startIdx];
    const heur = i => { const p = nodes[i]; return Math.hypot(p[0] - gx, p[1] - gy, p[2] - gz) * 1.02; };
    seenStamp[startIdx] = stamp; gScore[startIdx] = 0; cameFrom[startIdx] = -1;
    heap.push(heur(startIdx), startIdx);
    let found = false, expanded = 0;
    while (heap.size) {
      const u = heap.pop();
      if (closedStamp[u] === stamp) continue;
      closedStamp[u] = stamp;
      if (u === goalIdx) { found = true; break; }
      if (++expanded > 20000) break;
      const pu = nodes[u], gu = gScore[u];
      for (const v of neighbors[u]) {
        if (closedStamp[v] === stamp) continue;
        const pv = nodes[v];
        const dy = pv[1] - pu[1];
        if (dy > maxRise + 1e-3) continue;
        const d = Math.hypot(pv[0] - pu[0], pv[2] - pu[2]);
        const stepCost = d + Math.max(0, dy) * 0.35 + Math.abs(dy) * 0.15;
        const ng = gu + stepCost;
        if (seenStamp[v] !== stamp || ng < gScore[v]) {
          seenStamp[v] = stamp; gScore[v] = ng; cameFrom[v] = u;
          heap.push(ng + heur(v), v);
        }
      }
    }
    if (!found) return null;
    const out = [];
    for (let cur = goalIdx; cur !== -1; cur = cameFrom[cur]) out.push(cur);
    out.reverse();
    void start;
    return out;
  }

  function findPath(from, to, o = {}) {
    if (!from || !to) return null;
    const startIdx = nearestNode(from.x, from.z, 7, from.y ?? null);
    const goalIdx = nearestNode(to.x, to.z, 16, to.y ?? null);
    if (startIdx < 0 || goalIdx < 0) return null;
    let chain = astar(startIdx, goalIdx, MAX_RISE);
    if (!chain) chain = astar(startIdx, goalIdx, 0.9);
    if (!chain) chain = astar(startIdx, goalIdx, 99);
    if (!chain) return null;
    const pts = chain.map(nodeObj);
    if (o.raw) return pts;
    // 贪心拉直（官方节点序列 → 少量可直达路点）
    const out = [];
    if (pts.length === 1) {
      const p = pts[0];
      if (o.exactEnd) return [{ x: to.x, y: heightAt(to.x, to.z, to.y ?? null) ?? p.y, z: to.z }];
      if (Math.hypot(p.x - from.x, p.z - from.z) > 0.35) return [{ x: p.x, y: p.y, z: p.z }];
      return null;
    }
    let i = 0;
    while (i < pts.length - 1) {
      // 单调近似成立：二分找最远可直达节点，失败则退回官方邻接下一节点（一定能走）
      let lo = i + 1, hi = pts.length - 1, bestJ = i + 1;
      const clearNext = lineClear(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z, pts[i].y, pts[i + 1].y);
      if (clearNext) {
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (lineClear(pts[i].x, pts[i].z, pts[mid].x, pts[mid].z, pts[i].y, pts[mid].y)) { bestJ = mid; lo = mid + 1; }
          else hi = mid - 1;
        }
      }
      const p = pts[bestJ];
      out.push({ x: p.x, y: p.y, z: p.z });
      i = bestJ;
    }
    if (o.exactEnd) {
      const last = out[out.length - 1] || pts[0];
      const tx = to.x, tz = to.z;
      const tgx = Math.round((tx - x0) / step), tgz = Math.round((tz - z0) / step);
      const tRep = (tgx >= 0 && tgz >= 0 && tgx < W && tgz < H) ? reps[cellIdx(tgx, tgz)] : -1;
      if (tRep >= 0 && lineClear(last.x, last.z, tx, tz, last.y, heightAt(tx, tz, to.y ?? null) ?? last.y)) {
        const ty = heightAt(tx, tz, to.y ?? null) ?? last.y;
        if (Math.hypot(tx - last.x, tz - last.z) > 0.15) out.push({ x: tx, y: ty, z: tz });
      }
    }
    return out.length ? out : null;
  }

  function pathLength(from, to) {
    const p = findPath(from, to);
    if (!p) return Infinity;
    let len = 0, px = from.x, pz = from.z, py = from.y ?? heightAt(from.x, from.z) ?? 0;
    for (const q of p) { len += Math.hypot(q.x - px, q.z - pz) + Math.abs(q.y - py) * 0.5; px = q.x; pz = q.z; py = q.y; }
    return len;
  }

  return {
    W, H, tile: step, halfW, halfH, walkCount: N,
    cellOfWorld, worldOfCell, walkableAt, heightAtCell, heightAt,
    nearestCell, snap, lineClear, findPath, pathLength,
    official: true,
    stats: { activeNodes: active.reduce((a, b) => a + b, 0), edges: edgeCount, step, grid: [W, H], origin: [x0, z0], maxRise: MAX_RISE },
    _nodes: nodes, _active: active,
  };
}

// 体素净空测试（只依赖 world.vox；位图 VSV2 / 非位图 VSV1 都支持）
function navClearAt(world, x, y, z, r, h) {
  const v = world.vox;
  if (!v) return true;
  const eps = 1e-3;
  const ix0 = Math.floor((x - r - v.x0) / v.sx), ix1 = Math.floor((x + r - eps - v.x0) / v.sx);
  const iz0 = Math.floor((z - r - v.z0) / v.sz), iz1 = Math.floor((z + r - eps - v.z0) / v.sz);
  const iy0 = Math.max(0, Math.floor((y + eps - v.y0) / v.sy)), iy1 = Math.min(v.H - 1, Math.floor((y + h - eps - v.y0) / v.sy));
  if (iy1 < iy0) return true;
  const bits = v.bitpacked !== false;
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    if (ix < 0 || ix >= v.W || iz < 0 || iz >= v.D) return false;
    let k = (iz * v.W + ix) * v.H + iy0;
    for (let iy = iy0; iy <= iy1; iy++, k++) {
      if (bits) { if (v.data[k >> 3] & (1 << (k & 7))) return false; }
      else if (v.data[k]) return false;
    }
  }
  return true;
}