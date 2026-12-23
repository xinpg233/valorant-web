// S16.36 亚海悬城官方「源晶箱（Radianite Crate）」：B 点主箱堆 + B 点东墙叠箱 + 中区台阶旁叠箱 + A 点单箱。
// 原版外观：浅绿发光源晶玻璃面板 + 深色金属 12 边框架 + 每面斜向 X 交叉撑；碰撞按每个箱体 1:1 登记（可站上去/挡子弹/挡路）。
import * as THREE from 'three';

function boxGeo(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(Math.max(0.001, Math.abs(x1 - x0)), Math.max(0.001, Math.abs(y1 - y0)), Math.max(0.001, Math.abs(z1 - z0)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

export function applyAscentRadianite(group, { colliders } = {}) {
  const G = new THREE.Group(); G.name = 'ascent-radianite-crates';
  // 发光源晶面板：浅绿玻璃，自发光；内芯更亮
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7fe0a2, emissive: 0x35e274, emissiveIntensity: 0.95, roughness: 0.22, metalness: 0.05,
    transparent: true, opacity: 0.9,
  });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xd6ffe3, emissive: 0x7dffb2, emissiveIntensity: 1.55, roughness: 0.3 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4442, roughness: 0.55, metalness: 0.62 });
  const braceMat = new THREE.MeshStandardMaterial({ color: 0x262f2e, roughness: 0.6, metalness: 0.55 });
  const S = 1.15, T = 0.07;

  /** 单个源晶箱：中心 (cx, cz)，底面 y=base，边长 S */
  const crate = (cx, base, cz, size = S) => {
    const s = size, h = s / 2, cy = base + h;
    const core = new THREE.Mesh(new THREE.BoxGeometry(s - 0.09, s - 0.09, s - 0.09), glassMat);
    core.position.set(cx, cy, cz); core.name = 'ascent-radianite'; core.castShadow = false; G.add(core);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(s * 0.5, s * 0.5, s * 0.5), coreMat);
    glow.position.set(cx, cy, cz); glow.name = 'ascent-radianite-core'; G.add(glow);
    // 12 条金属边框
    const edges = [];
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      edges.push(boxGeo(cx - h, cy + sa * (h - T / 2) - T / 2, cz + sb * (h - T / 2) - T / 2, cx + h, cy + sa * (h - T / 2) + T / 2, cz + sb * (h - T / 2) + T / 2));
      edges.push(boxGeo(cx + sa * (h - T / 2) - T / 2, cy - h, cz + sb * (h - T / 2) - T / 2, cx + sa * (h - T / 2) + T / 2, cy + h, cz + sb * (h - T / 2) + T / 2));
      edges.push(boxGeo(cx + sa * (h - T / 2) - T / 2, cy + sb * (h - T / 2) - T / 2, cz - h, cx + sa * (h - T / 2) + T / 2, cy + sb * (h - T / 2) + T / 2, cz + h));
    }
    const frame = new THREE.Mesh(mergeBoxes(edges), frameMat); frame.name = 'ascent-radianite-frame'; G.add(frame);
    // 8 个加厚包角
    const caps = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const c = 0.115;
      caps.push(boxGeo(cx + sx * h - c / 2, cy + sy * h - c / 2, cz + sz * h - c / 2, cx + sx * h + c / 2, cy + sy * h + c / 2, cz + sz * h + c / 2));
    }
    const capM = new THREE.Mesh(mergeBoxes(caps), braceMat); capM.name = 'ascent-radianite-corner'; G.add(capM);
    // 每面 X 交叉撑（前后左右 + 顶面）
    const braces = [];
    const diag = Math.SQRT2 * (s - 2 * T);
    const bt = 0.05, bo = h + 0.022;
    for (const sg of [-1, 1]) {
      // ±Z 面（XY 平面斜撑）
      braces.push(rotBox(cx, cy, cz + sg * bo, diag, bt, 0.05, 0, 0, Math.PI / 4 * sg));
      braces.push(rotBox(cx, cy, cz + sg * bo, diag, bt, 0.05, 0, 0, -Math.PI / 4 * sg));
      // ±X 面（YZ 平面斜撑）
      braces.push(rotBox(cx + sg * bo, cy, cz, 0.05, bt, diag, Math.PI / 4 * sg, 0, 0));
      braces.push(rotBox(cx + sg * bo, cy, cz, 0.05, bt, diag, -Math.PI / 4 * sg, 0, 0));
    }
    // 顶面（XZ 平面斜撑）
    braces.push(rotBox(cx, cy + h + 0.022, cz, diag, 0.05, bt, 0, Math.PI / 4, 0));
    braces.push(rotBox(cx, cy + h + 0.022, cz, diag, 0.05, bt, 0, -Math.PI / 4, 0));
    const bm = new THREE.Mesh(mergeBoxes(braces), braceMat); bm.name = 'ascent-radianite-brace'; G.add(bm);
    // 贴合碰撞：方形包络 = 箱体实际尺寸
    if (colliders) colliders.push({ minX: cx - h, maxX: cx + h, minY: base, maxY: base + s, minZ: cz - h, maxZ: cz + h, tag: 'facade', kind: 'ascent-radianite' });
  };

  function rotBox(cx, cy, cz, sx, sy, sz, rx, ry, rz) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    g.applyMatrix4(m);
    g.translate(cx, cy, cz);
    return g;
  }
  function mergeBoxes(list) {
    // 轻量合并（同材质静态网格），避免每个箱子几十个 draw call
    let pos = 0; for (const g of list) pos += g.attributes.position.count;
    const p = new Float32Array(pos * 3), n = new Float32Array(pos * 3); let idx = []; let off = 0;
    for (const g of list) {
      const gp = g.attributes.position.array, gn = g.attributes.normal.array;
      p.set(gp, off * 3); n.set(gn, off * 3);
      const gi = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()];
      for (const k of gi) idx.push(k + off);
      off += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(p, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    out.setIndex(idx);
    return out;
  }

  // ── 摆放（全部落在可行走地面，避开主通道与包点中心）──
  // 1) B 包点主箱堆（原版 B 点默认下包位：3 只源晶箱，2 下 1 上）
  //    原通用木箱 prop [13,26,14,27] 已删除，由这里接管（world x -35..-33, z -26..-24 一带）
  crate(-34.78, 0, -25.52);
  crate(-33.46, 0, -25.26);
  crate(-34.42, S, -25.44);
  // 2) B 包点东墙叠箱（靠墙 2 只上下叠放）
  crate(-24.12, 0, -31.25);
  crate(-24.12, S, -31.25);
  // 3) 中区院子东墙台阶旁叠箱（原版 Mitte Hof 右侧的绿色源晶箱）
  crate(8.92, 0, -3.25);
  crate(8.92, S, -3.25);
  // 4) A 包点南墙单箱（大教堂前右侧）
  crate(43.95, 0, -8.45);

  group.add(G);
  return { crates: 8 };
}
