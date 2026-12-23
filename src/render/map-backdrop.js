// S16.18 地图远景背板：按官方场景图补齐墙外天际线（纯视觉、远端、无碰撞）。
// · ascent（亚海悬城）：暮色天空下的悬浮岩岛群、岛顶山城/钟楼、碎片岩块与远山（对照 docs/refs/m_spawn_wide.jpg / m_asite_basilica.jpg）
// · bind（源工重镇）：暖沙色摩洛哥城际线：城墙外沙堡、宣礼塔（青绿锥顶）、穹顶、平顶民居（对照官方源工重镇外景）
import * as THREE from 'three';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0.0, flatShading: true, ...extra });

function addRockMass(parent, rnd, x, y, z, radius, height, colors, buildings) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  // 上宽下尖的倒悬岩体：顶面 y=0，尖端 y=-height
  const geo = new THREE.CylinderGeometry(radius, radius * 0.16, height, 18, 6, false);
  geo.translate(0, -height / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const t = (vy + height) / height; // 0 尖端 → 1 顶面
    const ang = Math.atan2(vz, vx);
    const wob = 1 + (rnd() - 0.5) * 0.38 * (0.35 + t * 0.65) + Math.sin(ang * 3 + vy * 0.2) * 0.07;
    const taper = t > 0.82 ? 1 + (t - 0.82) * 0.25 : 1;
    pos.setX(i, vx * wob * taper);
    pos.setZ(i, vz * wob * taper);
    // 底部尖端拉长成几根参差岩锥
    if (vy < -height * 0.35) pos.setY(i, vy - Math.abs(Math.sin(ang * 2 + 0.7)) * height * 0.14 * (1 - t));
  }
  geo.computeVertexNormals();
  const rock = new THREE.Mesh(geo, mat(colors.rock, { emissive: 0x4a3a32, emissiveIntensity: 0.34 }));
  g.add(rock);
  // 顶层草甸/暖色岩帽
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.015, radius * 0.99, Math.max(1.2, height * 0.06), 14, 1), mat(colors.cap, { emissive: 0x3a3a2e, emissiveIntensity: 0.32 }));
  cap.position.y = Math.max(0.6, height * 0.03);
  g.add(cap);
  if (buildings) {
    const r = mulberry32(Math.floor(x * 17 + z * 31) + 777);
    const n = 5 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      // 建筑贴近岛缘布置并加高，保证从城内仰视时山城轮廓能越过岛顶边缘露出，而不是只看到光秃秃的岩底
      const a = (i / n) * Math.PI * 2 + r() * 0.7, d = radius * (0.34 + r() * 0.46);
      const w = radius * (0.14 + r() * 0.14), h = radius * (0.22 + r() * 0.26), dd = radius * (0.12 + r() * 0.12);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat(colors.building[i % colors.building.length]));
      b.position.set(Math.cos(a) * d, h / 2 + 1.0, Math.sin(a) * d);
      b.rotation.y = r() * 0.8;
      g.add(b);
      // 陶土红坡屋顶
      const roofH = h * (0.35 + r() * 0.2);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, dd) * 0.78, roofH, 4, 1), mat(colors.roof));
      roof.rotation.y = Math.PI / 4; roof.position.set(b.position.x, h + roofH / 2 + 1.0, b.position.z);
      g.add(roof);
    }
    // 山顶小钟楼/塔
    if (radius > 16) {
      const th = radius * (0.62 + r() * 0.25), tw = radius * 0.13;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), mat(colors.building[0]));
      tower.position.set(radius * 0.12, th / 2 + 1.0, -radius * 0.08); g.add(tower);
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(tw * 1.18, tw * 0.9, tw * 1.18), mat(colors.building[1 % colors.building.length]));
      belfry.position.set(radius * 0.12, th + tw * 0.45 + 1.0, -radius * 0.08); g.add(belfry);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(tw * 1.05, th * 0.36, 4, 1), mat(colors.roof));
      spire.rotation.y = Math.PI / 4; spire.position.set(radius * 0.12, th + tw * 0.9 + th * 0.18 + 1.0, -radius * 0.08); g.add(spire);
    }
  }
  parent.add(g);
  return g;
}

function buildAscentBackdrop(scene, rnd) {
  // S16.34：官方亚海悬城天空干净，没有漂浮岩块/悬浮岛。移除全部浮岛与空中碎岩，
  // 改为「落地」的托斯卡纳远山 + 山脚暖色城镇 + 柏树 + 钟楼地平线，所有远景底边都埋在地面以下。
  const G = new THREE.Group(); G.name = 'ascent-backdrop';
  // 0) 远景大地底盘：远城/柏树/丘陵/钟楼全部立在连续地面上，杜绝远景房屋像悬在天空里
  const landMat = mat(0x8f9a86);
  const land = new THREE.Mesh(new THREE.CircleGeometry(380, 64), landMat);
  land.rotation.x = -Math.PI / 2; land.position.y = -2.25; land.receiveShadow = false;
  G.add(land);
  // 1) 最远层：环绕 360° 的雾化远山（低饱和灰紫/暖灰，底部埋入地面，无悬空）
  const ridgeMats = [mat(0xb6a9b4), mat(0xc0b2ba), mat(0xada3b2), mat(0xc8b9bd)];
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const dist = 340 + rnd() * 80;
    const rad = 85 + rnd() * 55, h = 52 + rnd() * 46;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 9, 2), ridgeMats[i % ridgeMats.length]);
    hill.position.set(Math.sin(ang) * dist, h / 2 - 12, -Math.cos(ang) * dist);
    hill.scale.z = 0.62 + rnd() * 0.25; hill.rotation.y = rnd() * 3;
    G.add(hill);
  }
  // 2) 中远层：橄榄绿丘陵，衔接城镇与远山
  const hillMats = [mat(0x99a184), mat(0x8f997c), mat(0xa5aa8b)];
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
    const dist = 250 + rnd() * 45;
    const rad = 48 + rnd() * 34, h = 20 + rnd() * 20;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8, 1), hillMats[i % hillMats.length]);
    hill.position.set(Math.sin(ang) * dist, h / 2 - 6, -Math.cos(ang) * dist);
    hill.scale.z = 0.55 + rnd() * 0.25; hill.rotation.y = rnd() * 3;
    G.add(hill);
  }
  // 3) 山脚远城：一整圈落地的暖色意式建筑与陶土坡顶
  const townCols = [0xe4c8a8, 0xd9b596, 0xe9d3b8, 0xd0a189, 0xc4927c, 0xcdb7ad];
  const roofCols = [0xb8613e, 0xc06a45, 0xa8583b, 0xcc7a50];
  for (let i = 0; i < 72; i++) {
    const ang = (i / 72) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
    const dist = 178 + rnd() * 70;
    const w = 12 + rnd() * 16, d = 10 + rnd() * 14, h = 8 + rnd() * 18;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(townCols[Math.floor(rnd() * townCols.length)]));
    b.position.set(Math.sin(ang) * dist, h / 2 - 2.25, -Math.cos(ang) * dist);
    b.rotation.y = ang + (rnd() - 0.5) * 0.5;
    G.add(b);
    const roofH = 2.4 + rnd() * 2.6;
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.64, roofH, 4, 1), mat(roofCols[Math.floor(rnd() * roofCols.length)]));
    rf.rotation.y = b.rotation.y + Math.PI / 4;
    rf.position.set(b.position.x, h - 2.25 + roofH / 2 - 0.05, b.position.z);
    G.add(rf);
    // 少量深色窗洞，让远城有立面感
    if (rnd() < 0.55 && dist < 215) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, Math.max(1.2, h * 0.16), 0.3), mat(0x5d5148));
      win.position.set(b.position.x + Math.sin(ang + Math.PI / 2) * 0, h * 0.55 - 2.25, b.position.z + 0);
      win.rotation.y = b.rotation.y; win.translateZ(d / 2 + 0.12);
      G.add(win);
    }
  }
  // 4) 托斯卡纳柏树：深绿尖柱，立在远城与丘陵之间（落地）
  const cypMats = [mat(0x4f6247), mat(0x586b4d), mat(0x465a40)];
  for (let i = 0; i < 34; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 150 + rnd() * 70;
    const h = 9 + rnd() * 9;
    const tr = new THREE.Mesh(new THREE.ConeGeometry(1.5 + rnd() * 0.9, h, 6, 1), cypMats[i % cypMats.length]);
    tr.position.set(Math.sin(ang) * dist, h / 2 - 1.75, -Math.cos(ang) * dist);
    G.add(tr);
  }
  // 5) 西北方钟楼（Campanile）：方形砖塔 + 钟室 + 尖顶，落地
  const tower = new THREE.Group(); tower.position.set(-44, 0, -206);
  const brick = mat(0xc59b8e), stone = mat(0xdecbbb), roofM = mat(0x9a5b52);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(10, 56.25, 10), brick); shaft.position.y = 25.875; tower.add(shaft);
  for (const y of [18, 36]) { const band = new THREE.Mesh(new THREE.BoxGeometry(11.2, 1.2, 11.2), stone); band.position.y = y; tower.add(band); }
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(12.4, 10, 12.4), stone); belfry.position.y = 59; tower.add(belfry);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(9.2, 17, 4, 1), roofM); roof.position.y = 72.5; roof.rotation.y = Math.PI / 4; tower.add(roof);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(1.1, 6, 5), mat(0xe6c36a)); tip.position.y = 81.5; tower.add(tip);
  G.add(tower);
  scene.add(G);
  return G;
}

function buildBindBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'bind-backdrop';
  const sand = [0xd8b98d, 0xc9a273, 0xe2c6a0, 0xcf9a6e, 0xd6b287, 0xb98f6a];
  const roofCols = [0x2f8c86, 0x3c7f84, 0xcf6b45, 0xd9a441, 0x8a5a3e];
  // 平顶沙堡建筑群：环绕北侧与东西两翼，高 14~30m 露出 10m 围墙
  for (let i = 0; i < 34; i++) {
    const ang = -Math.PI * 0.92 + rnd() * Math.PI * 1.84;
    const dist = 138 + rnd() * 70;
    const w = 13 + rnd() * 18, d = 11 + rnd() * 16, h = 12 + rnd() * 20;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(sand[Math.floor(rnd() * sand.length)]));
    b.position.set(Math.sin(ang) * dist, h * 0.42, -Math.cos(ang) * dist);
    b.rotation.y = rnd() * 0.7;
    G.add(b);
    // 女儿墙
    const par = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.3, d + 0.8), mat(0xe6cfaa));
    par.position.set(b.position.x, h * 0.42 + h / 2 + 0.4, b.position.z); par.rotation.y = b.rotation.y; G.add(par);
    // 窗户暗点（两排，仅立面感）
    if (rnd() < 0.55) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.26, d + 0.35), mat(0x5a4330));
      win.position.set(b.position.x, h * 0.56, b.position.z); win.rotation.y = b.rotation.y; G.add(win);
    }
  }
  // 宣礼塔：方塔 + 挑台 + 青绿锥顶 + 金尖
  function minaret(x, z, h, colorIdx = 0) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const bodyM = mat(sand[colorIdx % sand.length]), trim = mat(0xe9d6b4), coneM = mat(roofCols[colorIdx % 2]);
    const baseW = h * 0.11;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(baseW, h * 0.78, baseW), bodyM); shaft.position.y = h * 0.39; t.add(shaft);
    const balc = new THREE.Mesh(new THREE.BoxGeometry(baseW * 1.42, h * 0.045, baseW * 1.42), trim); balc.position.y = h * 0.75; t.add(balc);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.78, h * 0.2, baseW * 0.78), bodyM); upper.position.y = h * 0.87; t.add(upper);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(baseW * 0.72, h * 0.24, 4, 1), coneM); cap.rotation.y = Math.PI / 4; cap.position.y = h * 1.09; t.add(cap);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(baseW * 0.15, 6, 5), mat(0xe6c36a)); orb.position.y = h * 1.23; t.add(orb);
    G.add(t);
  }
  minaret(-36, -178, 58, 1);
  minaret(82, -156, 46, 3);
  minaret(154, -52, 40, 0);
  minaret(-152, -46, 44, 2);
  // 绿松石/陶土穹顶
  function dome(x, y, z, r, color) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(color));
    d.position.set(x, y, z); G.add(d);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.1, r * 0.35, 6), mat(0xe6c36a)); tip.position.set(x, y + r + r * 0.16, z); G.add(tip);
  }
  dome(-72, 24, -164, 11, 0x2f8c86);
  dome(110, 22, -138, 9.5, 0xcf6b45);
  dome(-130, 20, -118, 8.5, 0xd9a441);
  dome(168, 21, -20, 9, 0x2f8c86);
  // 远景沙丘/山脉：低矮宽缓，暖色雾化
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.7 + i * Math.PI * 0.2;
    const dist = 280 + rnd() * 30, h = 26 + rnd() * 26, rad = 50 + rnd() * 30;
    const dune = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8, 2), mat(0xd9b98f));
    dune.position.set(Math.sin(ang) * dist, h * 0.25, -Math.cos(ang) * dist);
    dune.scale.z = 0.45; dune.rotation.y = rnd() * 3; G.add(dune);
  }
  scene.add(G);
  return G;
}


// ════════════════════════════════════════════════════════════════════
// S16.31 剩余 11 张图全景天际线：统一用「环绕半径 125~320m 的远端剪影群」，
// 纯视觉、无碰撞、全部在围墙外；用低面数盒体/锥体/柱体 + 少量发光条带，控制软渲染开销。
// ════════════════════════════════════════════════════════════════════
function bx(G, w, h, d, x, y, z, color, ry = 0, extra = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color && color.isMaterial ? color : mat(color, extra));
  m.position.set(x, y, z); m.rotation.y = ry; G.add(m); return m;
}
function cy(G, rT, rB, h, x, y, z, color, seg = 8, ry = 0, extra = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg, 1), color && color.isMaterial ? color : mat(color, extra));
  m.position.set(x, y, z); m.rotation.y = ry; G.add(m); return m;
}
function co(G, r, h, x, y, z, color, seg = 6, ry = 0, extra = {}) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg, 1), color && color.isMaterial ? color : mat(color, extra));
  m.position.set(x, y, z); m.rotation.y = ry; G.add(m); return m;
}
const glow = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...(opts.opacity !== undefined ? { transparent: true, opacity: opts.opacity } : {}) });
function glowBatch(G, specs, color, opacity = 1) {
  if (!specs.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glow(color, { opacity }), specs.length);
  const dm = new THREE.Object3D();
  specs.forEach((q, i) => {
    dm.position.set(q.x, q.y, q.z); dm.rotation.set(0, q.ry || 0, 0); dm.scale.set(q.sx, q.sy, q.sz); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
  });
  im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; G.add(im); return im;
}
// 通用楼宇：屋体 + 檐口 + 楼顶设备 + 四立面窗带光条（spec 按颜色分桶收集，最后统一 InstancedMesh）
function tower(G, rnd, x, z, w, d, h, bodyCol, roofCol, glowSpecs, opts = {}) {
  const yb = opts.yBase ?? -4, floorH = opts.floorH ?? 6.5, chance = opts.litChance ?? 0.5;
  bx(G, w, h, d, x, yb + h / 2, z, bodyCol);
  bx(G, w + 1.2, 1.3, d + 1.2, x, yb + h + 0.35, z, roofCol);
  // 退台冠部
  if (rnd() < 0.55) bx(G, w * 0.62, 3 + rnd() * 5, d * 0.62, x, yb + h + 3 + rnd() * 2, z, roofCol);
  if (opts.antenna && rnd() < 0.45) cy(G, 0.25, 0.45, h * 0.28, x, yb + h + h * 0.14 + 3, z, roofCol, 5);
  let k = 0;
  for (let fy = yb + 7.5; fy < yb + h - 4; fy += floorH) {
    k++;
    const kind = (k + (opts.seed || 0)) % 7;
    for (let f = 0; f < 4; f++) {
      if (rnd() > chance) continue;
      const bucket = (f === 0 || f === 2) ? (kind === 0 ? 1 : kind === 3 ? 2 : 0) : (kind === 1 ? 2 : kind === 4 ? 1 : 0);
      const arr = glowSpecs[bucket] || glowSpecs[0];
      if (f === 0) arr.push({ x, y: fy, z: z + d / 2 + 0.18, sx: w * (0.42 + rnd() * 0.3), sy: 0.95, sz: 0.3 });
      else if (f === 1) arr.push({ x: x + w / 2 + 0.18, y: fy, z, sx: 0.3, sy: 0.95, sz: d * (0.4 + rnd() * 0.3) });
      else if (f === 2) arr.push({ x, y: fy, z: z - d / 2 - 0.18, sx: w * (0.42 + rnd() * 0.3), sy: 0.95, sz: 0.3 });
      else arr.push({ x: x - w / 2 - 0.18, y: fy, z, sx: 0.3, sy: 0.95, sz: d * (0.4 + rnd() * 0.3) });
    }
  }
}
function polar(ang, dist) { return { x: Math.sin(ang) * dist, z: -Math.cos(ang) * dist, ang }; }
function palm(G, x, z, h, leafCol = 0x2e5f46, trunkCol = 0x6a5138, lean = 0.12) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.z = lean;
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.6, h, 6), mat(trunkCol)); tr.position.y = h / 2 - 2; g.add(tr);
  const lg = new THREE.ConeGeometry(0.62, 5.4, 4, 1); lg.translate(0, 2.6, 0);
  for (let i = 0; i < 7; i++) {
    const g2 = lg.clone(); g2.rotateZ(1.05 + (i % 2) * 0.22);
    const leaf = new THREE.Mesh(g2, mat(leafCol, { flatShading: true }));
    leaf.position.y = h - 2; leaf.rotation.y = i * (Math.PI * 2 / 7); g.add(leaf);
  }
  G.add(g);
}
function spire(G, x, z, h, rBase, rTop, color, seg = 6, capColor = null, ry = 0) {
  cy(G, rTop, rBase, h, x, h / 2 - 4, z, color, seg, ry);
  if (capColor) co(G, rTop * 1.02, h * 0.16, x, h + h * 0.08 - 4, z, capColor, seg, ry);
}
function addPagoda(G, x, z, baseY, tiers, w0, colors) {
  // 中式/东方楼阁：逐层收分 + 出挑飞檐（方锥压扁模拟歇山顶）+ 金顶
  let y = baseY, w = w0;
  for (let i = 0; i < tiers; i++) {
    const bh = w * 1.05;
    bx(G, w * 0.72, bh, w * 0.72, x, y + bh / 2, z, colors.body);
    // 檐下暗层/窗带
    bx(G, w * 0.76, bh * 0.28, w * 0.76, x, y + bh * 0.55, z, colors.window);
    const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.92, w * 0.34, 4, 1), mat(colors.roof));
    eave.rotation.y = Math.PI / 4; eave.position.set(x, y + bh + w * 0.15, z); G.add(eave);
    bx(G, w * 0.96, w * 0.09, w * 0.96, x, y + bh + w * 0.04, z, colors.trim);
    y += bh + w * 0.28; w *= 0.8;
  }
  co(G, w * 0.28, w * 1.25, x, y + w * 0.62, z, colors.trim, 6);
  cy(G, 0.12, 0.2, w * 0.6, x, y + w * 1.45, z, colors.gold, 5);
}

// ── 霓虹町 Split：雨夜赛博都市，高密度发光窗格 / 粉青霓虹竖条 / 巨型屏幕 ──
function buildSplitBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'split-backdrop';
  const bodies = [0x33486e, 0x3c547c, 0x474c7a, 0x2d3e60, 0x4b5f8e, 0x585684];
  const roofs = [0x17203a, 0x1c2742, 0x232c48];
  const lit = [[], [], []];
  const towers = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
    const dist = 146 + rnd() * 122;
    const p = polar(a, dist);
    const w = 14 + rnd() * 15, d = 13 + rnd() * 13;
    let h = 26 + rnd() * 58;
    if (i % 6 === 0) h = 88 + rnd() * 46;
    tower(G, rnd, p.x, p.z, w, d, h, bodies[Math.floor(rnd() * bodies.length)], roofs[Math.floor(rnd() * roofs.length)], lit, { litChance: 0.62, floorH: 5.4, antenna: true, seed: i });
    towers.push({ ...p, w, d, h, a });
  }
  // 三座地标超高层：尖塔 + 霓虹冠 + 分层退台
  const landmarks = [[-0.32, 152, 148, 24], [0.55, 178, 126, 21], [2.55, 168, 118, 22]];
  for (const [a, dist, h, w] of landmarks) {
    const p = polar(a, dist);
    bx(G, w, h, w, p.x, h / 2 - 4, p.z, 0x202a44);
    bx(G, w * 0.7, h * 0.16, w * 0.7, p.x, h * 0.9 - 4 + h * 0.08, p.z, 0x263352);
    bx(G, w * 0.44, 10, w * 0.44, p.x, h - 4 + 5, p.z, 0x2a3a5c);
    cy(G, 0.5, 1.3, h * 0.24, p.x, h - 4 + 10 + h * 0.12, p.z, 0x1a2238, 5);
    // 地标塔同样铺满窗带（此前是纯色方柱，仰视时像一块黑板）
    for (let fy = 8; fy < h - 12; fy += 6) {
      for (let f = 0; f < 4; f++) {
        if (rnd() < 0.32) continue;
        const arr = lit[(Math.floor(fy / 6) + f) % 3];
        if (f === 0) arr.push({ x: p.x, y: fy - 4, z: p.z + w / 2 + 0.2, sx: w * 0.64, sy: 1.0, sz: 0.32 });
        else if (f === 1) arr.push({ x: p.x + w / 2 + 0.2, y: fy - 4, z: p.z, sx: 0.32, sy: 1.0, sz: w * 0.64 });
        else if (f === 2) arr.push({ x: p.x, y: fy - 4, z: p.z - w / 2 - 0.2, sx: w * 0.64, sy: 1.0, sz: 0.32 });
        else arr.push({ x: p.x - w / 2 - 0.2, y: fy - 4, z: p.z, sx: 0.32, sy: 1.0, sz: w * 0.64 });
      }
    }
    // 冠顶粉青霓虹环 + 航空障碍灯
    const p1 = [0xff3fa4, 0x38e4ff];
    for (let k = 0; k < 2; k++) {
      const c = p1[k];
      bx(G, w + 0.7, 0.8, w + 0.7, p.x, h * 0.955 + k * 2.6 - 4, p.z, glow(c));
    }
    bx(G, w * 0.5 + 0.5, 0.6, w * 0.5 + 0.5, p.x, h + 9.8, p.z, glow(0x38e4ff));
    bx(G, 1.4, 1.4, 1.4, p.x, h - 4 + 10 + h * 0.24, p.z, glow(0xff4a4a));
  }
  // 霓虹竖条/边条 + 巨型广告屏：贴在外圈近处楼群朝向圆心的一面
  let neonIdx = 0;
  for (const t of towers) {
    if (t.h < 34) continue;
    if (neonIdx++ % 3 === 0) {
      const cIdx = neonIdx % 2 ? 0xff3fa4 : 0x38e4ff;
      const dx = -Math.sin(t.a), dz = Math.cos(t.a); // 朝向圆心
      const ox = t.x + dx * (t.w / 2 + 0.45), oz = t.z + dz * (t.d / 2 + 0.45);
      if (Math.abs(dx) > Math.abs(dz)) bx(G, 0.55, t.h * 0.72, 1.0, ox, t.h * 0.46 - 4, oz, glow(cIdx));
      else bx(G, 1.0, t.h * 0.72, 0.55, ox, t.h * 0.46 - 4, oz, glow(cIdx));
      // 屏幕：靠近墙外的几幢加整幅发光广告牌
      if (t.a > -1.1 && t.a < 1.1 && (neonIdx % 2 === 0)) {
        const sw = Math.min(14, t.w * 0.74), sh = 7 + rnd() * 6;
        const sx = t.x + dx * (t.w / 2 + 0.55), sz = t.z + dz * (t.d / 2 + 0.55), sy = 14 + rnd() * (Math.max(8, t.h * 0.35));
        const faceX = Math.abs(dx) > Math.abs(dz);
        // 深色屏框 + 亮色屏面 + 两条装饰扫描线（不同色）
        if (faceX) {
          bx(G, 0.5, sh + 1.4, sw + 1.4, sx, sy, sz, 0x111827);
          bx(G, 0.62, sh, sw, sx + dx * 0.08, sy, sz, glow(neonIdx % 4 ? 0xff4fa0 : 0x3fe4ff, { opacity: 0.88 }));
          bx(G, 0.66, 0.5, sw * 0.7, sx + dx * 0.1, sy + sh * 0.22, sz, glow(0xffeecc));
        } else {
          bx(G, sw + 1.4, sh + 1.4, 0.5, sx, sy, sz, 0x111827);
          bx(G, sw, sh, 0.62, sx, sy, sz + dz * 0.08, glow(neonIdx % 4 ? 0x3fe4ff : 0xff4fa0, { opacity: 0.88 }));
          bx(G, sw * 0.7, 0.5, 0.66, sx, sy + sh * 0.22, sz + dz * 0.1, glow(0xffeecc));
        }
      }
    }
  }
  // 中层霓虹灯带：贴近半径 120~150 的一圈矮裙楼雨棚灯，让墙头之上立刻有霓虹层次
  const canopyXf = [];
  for (let i = 0; i < 18; i++) {
    const p = polar(i / 18 * Math.PI * 2 + rnd() * 0.15, 118 + rnd() * 18);
    const w = 12 + rnd() * 14, h = 11 + rnd() * 10, d = 10 + rnd() * 8;
    bx(G, w, h, d, p.x, h / 2 - 4, p.z, 0x253150, 0);
    bx(G, w + 0.8, 0.55, d + 0.8, p.x, h - 3.3, p.z, glow(i % 3 === 0 ? 0xff4fa0 : i % 3 === 1 ? 0x38e4ff : 0xffb347));
  }
  // 湿地面反光色带（最外围环形低光晕，不在地图内）
  glowBatch(G, lit[0], 0xffd08a); glowBatch(G, lit[1], 0xff5fb4); glowBatch(G, lit[2], 0x4fe2ff);
  // 远景第二圈剪影，填雾
  for (let i = 0; i < 30; i++) {
    const p = polar(i / 30 * Math.PI * 2 + rnd() * 0.1, 255 + rnd() * 45);
    const h = 40 + rnd() * 90, w = 16 + rnd() * 20;
    bx(G, w, h, w, p.x, h / 2 - 4, p.z, i % 3 === 0 ? 0x1f2c4a : 0x253254);
    if (i % 4 === 0) bx(G, w * 0.2, h * 0.5, 0.5, p.x, h * 0.58 - 4, p.z + w / 2 + 0.3, glow(i % 8 === 0 ? 0xff4fa0 : 0x38e4ff));
  }
  scene.add(G); return G;
}

// ── 隐世修所 Haven：青绿群山 / 森林 / 多层东方佛塔 / 樱色点缀 ──
function buildHavenBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'haven-backdrop';
  // 远山两层：后层淡蓝青、前层翠绿
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + rnd() * 0.14, dist = 235 + rnd() * 65;
    const p = polar(a, dist), rad = 42 + rnd() * 34, h = 70 + rnd() * 75;
    const m = co(G, rad, h, p.x, h * 0.32, p.z, i % 3 === 0 ? 0x5f8584 : 0x6f9494, 7, rnd() * 3);
    m.scale.z = 0.62 + rnd() * 0.25;
  }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rnd() * 0.2, dist = 165 + rnd() * 55;
    const p = polar(a, dist), rad = 26 + rnd() * 24, h = 34 + rnd() * 44;
    co(G, rad, h, p.x, h * 0.32 - 2, p.z, i % 2 ? 0x3e6458 : 0x4b7263, 7, rnd() * 3);
  }
  // 佛塔：四方塔身 + 4~5 层出檐 + 金顶
  function pagoda(x, z, tiers, w0, baseY = -4) {
    let y = baseY, w = w0;
    bx(G, w * 0.95, 4, w * 0.95, x, y + 2, z, 0x8a8474);
    y += 4;
    for (let i = 0; i < tiers; i++) {
      const bh = w * 0.86;
      bx(G, w * 0.7, bh, w * 0.7, x, y + bh / 2, z, i % 2 ? 0x9c4133 : 0x8a362b);
      // 发光小窗/回廊
      bx(G, w * 0.74, bh * 0.26, w * 0.74, x, y + bh * 0.52, z, 0xd9b77e, 0, { emissive: 0xffb85a, emissiveIntensity: 0.55 });
      // 出檐（压扁四棱锥）
      const roofM = mat(i % 2 ? 0x2e4d4b : 0x264240);
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, w * 0.3, 4, 1), roofM);
      eave.rotation.y = Math.PI / 4; eave.position.set(x, y + bh + w * 0.13, z); G.add(eave);
      bx(G, w * 1.02, w * 0.09, w * 1.02, x, y + bh + w * 0.04, z, 0x6d3a2a);
      y += bh + w * 0.3; w *= 0.8;
    }
    const sh = w * 1.7;
    cy(G, 0.12, w * 0.28, sh, x, y + sh / 2, z, 0xd9a441, 8);
    bx(G, 1.0, 1.0, 1.0, x, y + sh + 0.4, z, 0xe8be58);
  }
  const pags = [[-64, -196, 5, 17], [84, -188, 4, 15], [0, -232, 6, 19], [164, -78, 4, 14], [-168, -68, 4, 15], [150, 92, 4, 14], [-152, 108, 4, 14], [18, 212, 5, 15]];
  for (const [x, z, t, w] of pags) pagoda(x, z, t, w);
  // 塔群脚下台基墙 & 错落小殿屋顶
  for (const [x, z] of [[-60, -170], [80, -164], [158, -48], [-164, -40], [146, 110], [-148, 122]]) {
    bx(G, 46, 10, 38, x, 1, z, 0xb5a78d);
    bx(G, 48, 1.6, 40, x, 6.4, z, 0x8f826c);
    for (let k = 0; k < 4; k++) bx(G, 30, 12 + rnd() * 6, 14, x + (rnd() - 0.5) * 22, 12 + rnd() * 4, z + (rnd() - 0.5) * 16, 0xd7c4a2);
  }
  // 近景樱花/枫树团（圆冠 + 细干），在墙头外 110~145m 处点缀粉白色
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2 + rnd() * 0.2, dist = 108 + rnd() * 40;
    const p = polar(a, dist); const s = 0.7 + rnd() * 0.7;
    cy(G, 0.45 * s, 0.7 * s, 7 * s, p.x, 3.5 * s - 2, p.z, 0x5b4636, 5);
    const cols = i % 3 === 0 ? [0xe7a7b7, 0xd88ea4] : i % 3 === 1 ? [0x3f6b52, 0x4f7f60] : [0xc77b6b, 0xb86a5c];
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry((2.6 + rnd() * 1.6) * s, 0), mat(cols[k % 2]));
      b.position.set(p.x + (rnd() - 0.5) * 4 * s, (7 + k * 2.2 + rnd()) * s - 2, p.z + (rnd() - 0.5) * 4 * s); G.add(b);
    }
  }
  scene.add(G); return G;
}

// ── 森寒冬港 Icebox：极地雪峰 / 冰川 / 集装箱码头 / 红色龙门吊 ──
function buildIceboxBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'icebox-backdrop';
  // 雪峰两层（亮白 + 冷蓝阴影面）
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2 + rnd() * 0.12, dist = 230 + rnd() * 70;
    const p = polar(a, dist), rad = 46 + rnd() * 38, h = 88 + rnd() * 95;
    const m = co(G, rad, h, p.x, h * 0.36, p.z, i % 2 ? 0xe2eef8 : 0xcfe3f3, 6, rnd() * 3);
    m.scale.z = 0.58 + rnd() * 0.3;
  }
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2 + rnd() * 0.2, dist = 150 + rnd() * 55;
    const p = polar(a, dist), rad = 26 + rnd() * 26, h = 42 + rnd() * 48;
    const m = co(G, rad, h, p.x, h * 0.34 - 3, p.z, i % 3 ? 0xeaf4fc : 0xb9d6ec, 6, rnd() * 3);
    m.scale.z = 0.6 + rnd() * 0.2;
    // 雪线下的冰蓝岩层
    co(G, rad * 0.72, h * 0.45, p.x, h * 0.1 - 3, p.z, 0x9fc4de, 6, rnd() * 3).scale.z = 0.55;
  }
  // 集装箱堆场：围绕 115~145m 一圈，彩色箱体 + 积雪顶
  const contCols = [0xb64232, 0x2f7f96, 0xd98c2e, 0x3f6b53, 0x7a6aa8, 0xc9c2b4, 0x2b5a7a];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + rnd() * 0.1, dist = 112 + rnd() * 32;
    const p = polar(a, dist), cw = 12 + rnd() * 4, ch = 3.2, cd = 5.2;
    const stacks = 1 + Math.floor(rnd() * 3);
    for (let s = 0; s < stacks; s++) {
      const ry = (rnd() - 0.5) * 0.25;
      bx(G, cw, ch, cd, p.x, 0.8 + s * (ch + 0.15), p.z, contCols[Math.floor(rnd() * contCols.length)], ry);
      bx(G, cw + 0.2, 0.32, cd + 0.2, p.x, 0.8 + s * (ch + 0.15) + ch / 2 + 0.15, p.z, 0xeef6fd, ry);
    }
  }
  // 龙门吊：四腿门架 + 长吊臂 + 拉索 + 警示灯
  function crane(x, z, h, ry, col = 0xc24a32) {
    const g = new THREE.Group(); g.position.set(x, -3, z); g.rotation.y = ry;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) bx(g, 1.7, h, 1.7, sx * 8, h / 2, sz * 5, col, 0);
      bx(g, 19, 1.6, 1.8, 0, h * 0.42, sx * 5, col, 0);
      bx(g, 1.6, 1.4, 12, sx * 8, h * 0.78, 0, col, 0);
    }
    bx(g, 32, 2.2, 1.8, 0, h - 1, 0, col, 0);          // 主梁
    bx(g, 2.0, 2.0, 22, 9, h + 0.8, 0, col, 0);        // 跨船吊臂
    bx(g, 1.2, h * 0.42, 1.2, 0, h + h * 0.21, 0, col, 0); // 塔架
    bx(g, 8, 1.0, 1.2, 4, h + h * 0.32, 0, col, 0);
    bx(g, 16, 0.7, 0.7, 6, h + h * 0.18, 5, col, 0).rotation.x = -0.5;
    // 吊具与小灯
    bx(g, 0.3, h * 0.32, 0.3, 14, h * 0.46, 0, 0x3a3f48);
    bx(g, 1.2, 1.2, 1.2, 0, h + h * 0.42 + 1, 0, glow(0xff5a4a));
    bx(g, 1.3, 0.6, 1.3, 14, h * 0.28, 0, glow(0xffc45a));
    G.add(g);
  }
  crane(-72, -148, 46, 0.45); crane(72, -142, 52, -0.55, 0xd07a2e); crane(152, 24, 44, 1.25, 0xb64232); crane(-148, 58, 48, -1.1, 0x2f7f96);
  // 油罐 / 筒仓
  for (const [x, z, r, h] of [[-36, -162, 7, 16], [34, -166, 8, 19], [158, -48, 6, 14], [-156, -22, 6, 15]]) {
    cy(G, r, r, h, x, h / 2 - 2, z, 0xc9d6e0, 14);
    cy(G, r * 0.96, r * 0.96, 0.8, x, h - 1.6, z, 0x4f7a99, 14);
    cy(G, 0.5, 0.7, 1.8, x, h - 0.2, z, 0xf0f6fb, 6);
  }
  // 极光带：高空半透明绿/青薄片
  const auroraA = new THREE.Mesh(new THREE.PlaneGeometry(260, 26), new THREE.MeshBasicMaterial({ color: 0x5dffd0, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  auroraA.position.set(-40, 108, -210); auroraA.rotation.set(-0.25, 0.1, 0.12); G.add(auroraA);
  const auroraB = auroraA.clone(); auroraB.material = auroraA.material.clone(); auroraB.material.color.set(0x5fb8ff); auroraB.position.set(70, 122, -228); auroraB.rotation.z = -0.18; G.add(auroraB);
  scene.add(G); return G;
}

// ── 微风岛屿 Breeze：碧海 / 沙洲 / 椰林 / 火山岛 / 帆船 ──
function buildBreezeBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'breeze-backdrop';
  // 海面：大圆盘（在岛屿下方）
  const sea = new THREE.Mesh(new THREE.CircleGeometry(520, 40), new THREE.MeshStandardMaterial({ color: 0x2f93ad, roughness: 0.25, metalness: 0.15 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -3.2; G.add(sea);
  // 浅滩色环
  const shoal = new THREE.Mesh(new THREE.RingGeometry(95, 210, 40), new THREE.MeshStandardMaterial({ color: 0x58c2c4, roughness: 0.5, transparent: true, opacity: 0.55 }));
  shoal.rotation.x = -Math.PI / 2; shoal.position.y = -3.0; G.add(shoal);
  // 远处群岛 / 火山
  function island(x, z, r, h, col = 0x5d8a70, sand = 0xdcc594) {
    cy(G, r * 0.55, r * 1.1, 2.5, x, -2.2, z, sand, 12);
    const m = co(G, r * 0.82, h, x, h / 2 - 2, z, col, 8, rnd() * 3);
    m.scale.z = 0.75;
    co(G, r * 0.55, h * 0.75, x + r * 0.1, h * 0.5 - 2, z - r * 0.05, 0x46735f, 7, rnd() * 2).scale.z = 0.7;
  }
  island(-58, -215, 46, 98, 0x4f7f67);
  island(80, -222, 40, 84, 0x5c8a6c);
  island(190, -90, 38, 70, 0x598567);
  island(-190, -60, 42, 76, 0x4d7c66);
  island(170, 110, 40, 66, 0x5e8c6e);
  island(-165, 130, 38, 62, 0x527f68);
  island(20, 236, 46, 78, 0x4f7d66);
  island(-130, -168, 30, 64, 0x56856a);
  // 近处沙洲与小椰林岛
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + rnd() * 0.22, dist = 128 + rnd() * 30;
    const p = polar(a, dist);
    cy(G, 9 + rnd() * 6, 14 + rnd() * 7, 2.8, p.x, 0.2, p.z, 0xdcc594, 10);
    const nP = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < nP; k++) palm(G, p.x + (rnd() - 0.5) * 13, p.z + (rnd() - 0.5) * 9, 16 + rnd() * 8, k % 2 ? 0x2f6a4a : 0x3f7f55, 0x7a6044, (rnd() - 0.5) * 0.3);
    // 礁石
    co(G, 2.2 + rnd() * 2, 4 + rnd() * 3, p.x + 8, 0.3, p.z + 5, 0x7f8279, 6, rnd() * 3);
  }
  // 主岛近岸大树：墙外椰林剪影
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + rnd() * 0.15, dist = 116 + rnd() * 22;
    const p = polar(a, dist);
    palm(G, p.x, p.z, 20 + rnd() * 10, i % 3 ? 0x2e6b4b : 0x3f8258, 0x70583f, (rnd() - 0.5) * 0.32);
  }
  // 帆船：白帆三角 + 深色船身
  for (const [x, z, s] of [[-95, -160, 1.3], [118, -170, 1.1], [-175, -10, 1.2], [150, 80, 1.0]]) {
    bx(G, 14 * s, 1.8 * s, 4 * s, x, -1.8, z, 0xf2ead8, 0.4);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(6 * s, 20 * s, 3), mat(0xfff6e4));
    sail.position.set(x, 10 * s - 2, z); sail.rotation.y = 0.4; sail.scale.z = 0.08; G.add(sail);
  }
  scene.add(G); return G;
}

// ── 裂变峡谷 Fracture：赤红台地 / 层状峡谷 / 实验高塔 / 雷达天线 ──
function buildFractureBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'fracture-backdrop';
  // 远景大台地（平顶红岩，4~5 层阶梯状岩层，9 边形收棱，避免几块粉红大方块直接怼在墙头）
  const strata = [
    [0x78301f, 0x8c3a26, 0x9e452d, 0xae5237, 0xbb6042],
    [0x742f22, 0x873c29, 0x974631, 0xa6523b, 0xb25f46],
    [0x7f3524, 0x93402b, 0xa44a32, 0xb2563b, 0xbe6247],
  ];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (rnd() - 0.5) * 0.14, dist = 225 + rnd() * 85;
    const p = polar(a, dist), rB = 18 + rnd() * 24, h = 46 + rnd() * 58;
    const pal = strata[i % 3], steps = [0.36, 0.26, 0.2, 0.18], rf = [1, 0.94, 0.85, 0.72, 0.58];
    let y = -4;
    for (let k = 0; k < steps.length; k++) {
      const hh = h * steps[k], jx = (rnd() - 0.5) * rB * 0.14, jz = (rnd() - 0.5) * rB * 0.14;
      cy(G, rB * rf[k + 1], rB * rf[k], hh + 0.25, p.x + jx, y + hh / 2, p.z + jz, pal[k], 9, rnd() * 3);
      y += hh;
    }
    // 台地上的稀疏灌木点/碎石块，剪影不那么规整
    bx(G, rB * 0.4, 2.2, rB * 0.32, p.x + (rnd() - 0.5) * rB * 0.5, y - 2, p.z + (rnd() - 0.5) * rB * 0.4, 0x7a5a3e, rnd() * 3);
  }
  // 中景尖岩柱 / 石拱
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + rnd() * 0.25, dist = 128 + rnd() * 42;
    const p = polar(a, dist), h = 24 + rnd() * 32, r = 8 + rnd() * 9;
    cy(G, r * 0.55, r, h * 0.62, p.x, h * 0.31 - 2, p.z, 0xb26246, 6, rnd() * 3);
    cy(G, r * 0.38, r * 0.58, h * 0.42, p.x, h * 0.62 + h * 0.21 - 2, p.z, 0xd28c62, 6, rnd() * 3);
  }
  // 科研设施：双子高塔 + 悬挑平台 + 青蓝发光带
  function labTower(x, z, h, w, col = 0xbfc3c6) {
    bx(G, w, h, w, x, h / 2 - 4, z, col);
    bx(G, w * 1.16, 2.2, w * 1.16, x, h - 3.5, z, 0x707982);
    bx(G, w * 0.76, h * 0.22, w * 0.76, x, h + h * 0.11 - 4, z, 0x9da5ab);
    for (let y = 6; y < h - 4; y += 7) {
      bx(G, w + 0.35, 1.1, w * 0.36, x, y, z, glow(0x53e0d0));
      bx(G, w * 0.36, 1.1, w + 0.35, x, y, z, glow(0x53e0d0));
    }
    cy(G, 0.35, 0.5, h * 0.34, x, h + h * 0.17 + h * 0.2 - 4, z, 0x59616a, 6);
    bx(G, 1.4, 1.4, 1.4, x, h + h * 0.34 + 3.5, z, glow(0x53e0d0));
    // 侧挂平台
    bx(G, w * 1.7, 1.6, w * 0.7, x + w * 0.85, h * 0.72 - 4, z, 0x858e96);
  }
  labTower(-52, -158, 62, 13); labTower(-74, -150, 46, 10, 0xaeb4b8); labTower(60, -164, 70, 14); labTower(134, -42, 44, 11, 0xb6bcc0); labTower(-140, -34, 48, 11);
  // 大型碟形雷达：球冠裁切 + 馈源杆
  function dish(x, y, z, r, ry, tilt) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.rotation.x = tilt;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2.6), mat(0xd6d9da, { side: THREE.DoubleSide }));
    bowl.rotation.x = Math.PI; g.add(bowl);
    cy(g, 0.25, 0.3, r * 1.1, 0, r * 0.65, 0, 0x5d6670, 5);
    bx(g, 0.5, 0.5, 0.5, 0, r * 1.22, 0, glow(0x53e0d0));
    G.add(g);
  }
  dish(-50, 63, -158, 9, 0.4, -0.75); dish(62, 70, -164, 10, -0.5, 0.6); dish(134, 44, -42, 8.5, 1.1, 0.7);
  // 通风管 / 烟囱 + 黄色工程灯
  for (const [x, z, h] of [[-120, -110, 34], [112, -118, 38], [164, 18, 30], [-154, 46, 32], [24, -186, 42]]) {
    cy(G, 2.4, 3.4, h, x, h / 2 - 3, z, 0x9a9d9e, 9);
    cy(G, 2.7, 2.7, 2.0, x, h - 3, z, 0x6d7478, 9);
    bx(G, 1.4, 1.4, 1.4, x, h + 0.4, z, glow(0xffb347));
  }
  scene.add(G); return G;
}

// ── 深海明珠 Pearl：海底穹顶城 / 珊瑚尖塔 / 珍珠光球 / 气泡柱 ──
function buildPearlBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'pearl-backdrop';
  // 深海底色渐变盘（远处深蓝海床）
  const bed = new THREE.Mesh(new THREE.CircleGeometry(520, 36), new THREE.MeshStandardMaterial({ color: 0x1d4c6a, roughness: 0.9 }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = -5; G.add(bed);
  // 远景低矮海床暗礁（此前的 300m 高岩柱被雾染成白色尖刺，已移除）
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + rnd() * 0.2, dist = 320 + rnd() * 50;
    const p = polar(a, dist), r = 30 + rnd() * 24, h = 16 + rnd() * 14;
    co(G, r, h, p.x, h * 0.32 - 4, p.z, 0x28617e, 8, rnd() * 3).scale.z = 0.8;
  }
  // 巨型玻璃穹顶城市：半球壳（半透明青蓝发光）+ 内部楼群 + 底部发光基座 + 金色环
  function domeCity(x, z, R, col = 0x4fd4e8, inner = 0x2a5a80) {
    const base = cy(G, R * 1.03, R * 1.08, 2.4, x, 0.2, z, 0x2b5f7e, 28);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.55, 6, 28), mat(0xd9b35a));
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 1.7, z); G.add(rim);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, transparent: true, opacity: 0.24, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide }));
    shell.position.set(x, 1.2, z); G.add(shell);
    // 玻璃穹顶肋条
    for (let k = 0; k < 6; k++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(R * 0.99, 0.28, 5, 18, Math.PI), mat(0x4b93ad));
      rib.position.set(x, 1.2, z); rib.rotation.y = k * Math.PI / 6; G.add(rib);
    }
    // 内部楼群
    for (let k = 0; k < 7; k++) {
      const a = rnd() * Math.PI * 2, d = rnd() * R * 0.62, bh = R * (0.35 + rnd() * 0.65), bw = R * (0.12 + rnd() * 0.12);
      bx(G, bw, bh, bw, x + Math.cos(a) * d, 1.2 + bh / 2, z + Math.sin(a) * d, inner);
      bx(G, bw + 0.3, 0.8, bw + 0.3, x + Math.cos(a) * d, 1.2 + bh, z + Math.sin(a) * d, glow(0xffd98a));
      bx(G, bw * 0.5, bh * 0.45, bw + 0.3, x + Math.cos(a) * d, 1.2 + bh * 0.55, z + Math.sin(a) * d, glow(0x7ff0ff));
    }
    // 穹顶顶灯
    const top = new THREE.Mesh(new THREE.SphereGeometry(R * 0.09, 8, 6), glow(0xbff8ff));
    top.position.set(x, R + 1.2, z); G.add(top);
  }
  domeCity(-62, -180, 40); domeCity(70, -190, 46, 0x5fd8e8); domeCity(166, -64, 34, 0x40c8d8); domeCity(-164, -74, 32, 0x5ad2e4); domeCity(146, 98, 30, 0x4fd4e8); domeCity(-142, 112, 34, 0x42c9da); domeCity(16, 218, 38, 0x55d6e6);
  // 巨大珍珠球体：架在珊瑚托座上的发光球
  for (const [x, y, z, r] of [[-128, 34, -132, 7], [124, 38, -128, 8], [188, 30, 12, 6], [-188, 28, 22, 6.5], [0, 46, -238, 9]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.2, metalness: 0.2, emissive: 0x9adbe8, emissiveIntensity: 0.45 }));
    s.position.set(x, y, z); G.add(s);
    cy(G, r * 0.5, r * 1.4, y - 2, x, (y - 2) / 2, z, 0x6c4a6c, 8);
  }
  // 珊瑚尖塔群：暖橙/粉紫/青色枝状，紧贴墙外中景
  const coralCols = [0xa8432f, 0x9e3566, 0x51409a, 0xb36a22, 0x26807c];
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2 + rnd() * 0.18, dist = 134 + rnd() * 42;
    const p = polar(a, dist), col = coralCols[i % coralCols.length], h = 12 + rnd() * 17;
    cy(G, 1.3 + rnd() * 0.6, 2.6 + rnd() * 1.4, h, p.x, h / 2 - 3, p.z, col, 6);
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI / 2 + rnd(), rr = h * 0.17;
      cy(G, 0.55, 1.2, h * 0.42, p.x + Math.cos(ang) * rr, h * 0.48 + h * 0.18 - 3, p.z + Math.sin(ang) * rr, col, 5).rotation.z = Math.cos(ang) * 0.42;
    }
    // 顶端荧光
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.9, 6, 5), glow(i % 2 ? 0xffc17a : 0x7ff0ff)); tip.position.set(p.x, h - 2.2, p.z); G.add(tip);
  }
  // 气泡柱：半透明白球串（InstancedMesh）
  const specs = [];
  for (let c = 0; c < 12; c++) {
    const p = polar(rnd() * Math.PI * 2, 150 + rnd() * 90);
    for (let k = 0; k < 8; k++) specs.push({ x: p.x + (rnd() - 0.5) * 4, y: 4 + k * 7 + rnd() * 4, z: p.z + (rnd() - 0.5) * 4, sx: 1.2 + rnd() * 2.2, sy: 1.2 + rnd() * 2.2, sz: 1.2 + rnd() * 2.2 });
  }
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xccf6ff, transparent: true, opacity: 0.35, depthWrite: false }), specs.length);
  const dm = new THREE.Object3D(); specs.forEach((q, i) => { dm.position.set(q.x, q.y, q.z); dm.scale.set(q.sx, q.sy, q.sz); dm.updateMatrix(); bub.setMatrixAt(i, dm.matrix); });
  bub.instanceMatrix.needsUpdate = true; G.add(bub);
  // 海底光柱（自穹顶向上淡蓝）
  scene.add(G); return G;
}

// ── 莲华古城 Lotus：丛林群山 / 阶梯金字塔 / 巨型莲花 / 古寺檐角 ──
function buildLotusBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'lotus-backdrop';
  // 远景雨林群山
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2 + rnd() * 0.15, dist = 215 + rnd() * 70;
    const p = polar(a, dist), rad = 44 + rnd() * 34, h = 60 + rnd() * 72;
    co(G, rad, h, p.x, h * 0.34, p.z, i % 3 ? 0x4e7363 : 0x5f8371, 7, rnd() * 3).scale.z = 0.65;
  }
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2 + rnd() * 0.2, dist = 150 + rnd() * 48;
    const p = polar(a, dist), rad = 22 + rnd() * 22, h = 34 + rnd() * 40;
    co(G, rad, h, p.x, h * 0.33 - 2, p.z, i % 2 ? 0x3f6457 : 0x4d7563, 6, rnd() * 3).scale.z = 0.72;
  }
  // 阶梯金字塔：逐层收分石台 + 中央神庙 + 顶冠
  function pyramid(x, z, base, tiers, colA = 0xb59f7e, colB = 0x8f7a61) {
    let y = -3, w = base;
    for (let i = 0; i < tiers; i++) {
      const th = 4.2 + i * 0.4;
      bx(G, w, th, w, x, y + th / 2, z, i % 2 ? colB : colA);
      bx(G, w + 1.2, 0.8, w + 1.2, x, y + th + 0.2, z, 0xcfba95);
      // 中央台阶（朝向 +Z 一面）
      bx(G, Math.max(3, w * 0.14), th, 2.4, x, y + th / 2, z + w / 2 + 0.4, 0xcbb58f);
      y += th; w *= 0.78;
    }
    bx(G, w * 0.85, w * 0.95, w * 0.85, x, y + w * 0.475, z, 0x9e573f);
    bx(G, w * 0.9, w * 0.12, w * 0.9, x, y + w * 0.95, z, 0x6d8f63);
    // 顶上的绿植/金色光球
    const orb = new THREE.Mesh(new THREE.SphereGeometry(w * 0.16, 8, 6), glow(0xffd47a)); orb.position.set(x, y + w * 1.1, z); G.add(orb);
  }
  pyramid(-68, -176, 46, 6); pyramid(74, -186, 52, 7); pyramid(168, -58, 40, 5); pyramid(-166, -52, 40, 5); pyramid(154, 102, 38, 5); pyramid(-152, 118, 38, 5); pyramid(10, 218, 46, 6);
  // 巨型莲花雕塑：8 片发光花瓣围合 + 花心金球 + 高塔花茎
  function lotusFlower(x, z, h, R, petalCol = 0xf2b6c8, coreCol = 0xffe08a) {
    cy(G, 3.2, 5.2, h, x, h / 2 - 3, z, 0x587a69, 8);
    cy(G, 6.5, 7.8, 2.0, x, h - 2.5, z, 0x6a8f77, 10);
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 9 : 6, pr = R * (ring === 0 ? 1.0 : 0.68), len = R * (ring === 0 ? 1.25 : 1.0);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + (ring ? Math.PI / n : 0);
        const pg = new THREE.ConeGeometry(pr * 0.34, len, 5, 1);
        pg.translate(0, len * 0.35, 0);
        pg.rotateZ(ring === 0 ? 0.62 : 0.36);
        const petal = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: petalCol, emissive: 0xd55a8a, emissiveIntensity: ring ? 0.42 : 0.25, roughness: 0.6, flatShading: true }));
        petal.position.set(x, h + 0.2, z); petal.rotation.y = a; G.add(petal);
      }
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.3, 10, 8), new THREE.MeshStandardMaterial({ color: coreCol, emissive: coreCol, emissiveIntensity: 1.0, roughness: 0.4 }));
    core.position.set(x, h + R * 0.32, z); G.add(core);
  }
  lotusFlower(-140, -138, 58, 15); lotusFlower(128, -148, 64, 17, 0xf5c1d2); lotusFlower(186, -2, 44, 11, 0xe8a4bd); lotusFlower(-188, 10, 46, 12); lotusFlower(36, -238, 74, 18, 0xf0b0c4);
  // 中景藤蔓巨树冠 + 石柱遗迹
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2 + rnd() * 0.2, dist = 112 + rnd() * 34;
    const p = polar(a, dist), s = 0.7 + rnd() * 0.8;
    cy(G, 1.4 * s, 2.6 * s, 20 * s, p.x, 10 * s - 3, p.z, 0x5f4a37, 6);
    for (let k = 0; k < 3; k++) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry((6 + rnd() * 4) * s, 0), mat(k % 2 ? 0x3f694f : 0x4f7f5e));
      blob.position.set(p.x + (rnd() - 0.5) * 9 * s, (20 + k * 5 + rnd() * 2) * s - 3, p.z + (rnd() - 0.5) * 9 * s); G.add(blob);
    }
  }
  // 漂浮莲叶/石台（门海上空的小型浮岛）
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + rnd() * 0.3, dist = 120 + rnd() * 80, y = 48 + rnd() * 38;
    const p = polar(a, dist);
    addRockMass(G, rnd, p.x, y, p.z, 8 + rnd() * 5, 14 + rnd() * 8, { rock: 0x8f8670, cap: 0x6c9570, building: [0xbca98a], roof: 0x8a503c }, false);
  }
  scene.add(G); return G;
}

// ── 日落之城 Sunset：LA 黄昏天际线 / 低层暖色街区 / 广告牌 / 棕榈剪影 / 远山 ──
function buildSunsetBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'sunset-backdrop';
  // 远山剪影（干热丘陵）
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + rnd() * 0.2, dist = 270 + rnd() * 40;
    const p = polar(a, dist), rad = 62 + rnd() * 36, h = 40 + rnd() * 42;
    co(G, rad, h, p.x, h * 0.28, p.z, i % 2 ? 0x6f4f5a : 0x7c5a62, 7, rnd() * 3).scale.z = 0.45;
  }
  const lit = [[], [], []];
  // 市中心高层群：集中在西北-北面（黄昏落日方向一侧），让天际线有焦点
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const dist = 126 + rnd() * 112;
    const p = polar(a, dist);
    const isDowntown = (a < -0.5 || a > 5.8) && i % 2 === 0;
    const w = 12 + rnd() * 14, d = 11 + rnd() * 13;
    let h = isDowntown ? 74 + rnd() * 64 : 22 + rnd() * 24;
    if (isDowntown && i % 8 === 0) h = 142 + rnd() * 48;
    const bodyCols = [0x9a7f78, 0xb08c7e, 0x8a7078, 0xbc9a86, 0x7c6a76, 0xa37b6e];
    const roofCols = [0x6d5560, 0x5d4a55, 0x7a5e5e];
    tower(G, rnd, p.x, p.z, w, d, h, bodyCols[i % bodyCols.length], roofCols[i % roofCols.length], lit, { litChance: 0.42, floorH: 6.2, antenna: isDowntown, seed: i });
  }
  // 落日方向地标塔群：三级退台 + 满窗暖光带 + 霓虹腰线 + 尖顶航空灯（不再是一块无窗黑板）
  {
    const p = polar(-1.7, 190);
    const segs = [[26, 94, 24, 0], [20, 30, 18, 99], [12, 20, 12, 134]];
    for (const [w, h, d, y0] of segs) bx(G, w, h, d, p.x, y0 + h / 2 - 2, p.z, y0 === 0 ? 0x5f4c5a : 0x6e5a67);
    cy(G, 0.5, 1.0, 30, p.x, 177, p.z, 0x4d3f4c, 5);
    bx(G, 2.2, 2.2, 2.2, p.x, 194, p.z, glow(0xff5648));
    // 朝向街道可见面铺窗带（+X 与 +Z 面为主，+X 面更靠近摄像机）
    for (let fy = 9; fy < 90; fy += 6.5) {
      if (fy % 13 < 6.5) {
        lit[0].push({ x: p.x + 13.25, y: fy, z: p.z, sx: 0.4, sy: 1.05, sz: 16 });
        lit[0].push({ x: p.x, y: fy, z: p.z + 12.25, sx: 18, sy: 1.05, sz: 0.4 });
      } else {
        lit[1].push({ x: p.x + 13.25, y: fy, z: p.z - 2, sx: 0.4, sy: 0.85, sz: 10 });
        lit[2].push({ x: p.x - 3, y: fy, z: p.z + 12.25, sx: 11, sy: 0.85, sz: 0.4 });
      }
    }
    for (const fy of [101, 107, 113, 119, 125]) {
      lit[0].push({ x: p.x + 10.25, y: fy, z: p.z, sx: 0.4, sy: 1.0, sz: 12 });
      lit[0].push({ x: p.x, y: fy, z: p.z + 9.25, sx: 13, sy: 1.0, sz: 0.4 });
    }
    for (const fy of [136, 142, 148]) { lit[1].push({ x: p.x + 6.25, y: fy, z: p.z, sx: 0.4, sy: 0.9, sz: 7 }); lit[0].push({ x: p.x, y: fy, z: p.z + 6.25, sx: 8, sy: 0.9, sz: 0.4 }); }
    bx(G, 26.6, 1.3, 24.6, p.x, 91, p.z, glow(0xffb35a));     // 裙楼霓虹腰线
    bx(G, 20.6, 1.1, 18.6, p.x, 127, p.z, glow(0xff6f8a));    // 退台霓虹腰线
    bx(G, 0.7, 62, 0.7, p.x + 13.1, 32, p.z + 12.1, glow(0x4fd8ff)); // 竖向青色灯带
  }
  // 中层低矮商铺/公寓：贴近 108~135m，暖粉/橙光 + 屋顶霓虹招牌
  const neonCols = [0xff6a4a, 0xffb347, 0xff4f9a, 0x4fd8ff, 0xffe08a];
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + rnd() * 0.12, dist = 112 + rnd() * 26;
    const p = polar(a, dist), w = 12 + rnd() * 12, h = 16 + rnd() * 12, d = 10 + rnd() * 8;
    bx(G, w, h, d, p.x, h / 2 - 3, p.z, i % 2 ? 0xb38d80 : 0x9c7a78);
    bx(G, w + 0.8, 1.0, d + 0.8, p.x, h - 2.5, p.z, 0x705a62);
    // 店面暖光带
    bx(G, w * 0.7, 2.0, 0.35, p.x, 2.0, p.z + d / 2 + 0.25, glow(i % 3 ? 0xffd07a : 0xff8a5a, { opacity: 0.9 }));
    // 屋顶广告牌：深框 + 亮面 + 支脚
    if (i % 2 === 0) {
      const sw = Math.min(11, w * 0.8), sh = 3.4 + rnd() * 1.8;
      bx(G, 0.8, 2.2, 0.8, p.x - sw * 0.3, h - 1.4, p.z, 0x36323a); bx(G, 0.8, 2.2, 0.8, p.x + sw * 0.3, h - 1.4, p.z, 0x36323a);
      bx(G, sw + 0.8, sh + 0.8, 0.8, p.x, h + sh / 2 + 1.4, p.z, 0x26242c);
      const nc = neonCols[i % neonCols.length];
      bx(G, sw, sh, 0.45, p.x, h + sh / 2 + 1.4, p.z + 0.55, glow(nc, { opacity: 0.92 }));
      bx(G, sw * 0.7, 0.55, 0.5, p.x, h + sh * 0.55 + 1.4, p.z + 0.6, glow(0xfff2dc));
    }
  }
  // 棕榈树剪影：沿 104~128m 环绕一排高低错落
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + rnd() * 0.14, dist = 104 + rnd() * 24;
    const p = polar(a, dist);
    palm(G, p.x, p.z, 13 + rnd() * 9, 0x3a3038, 0x352a30, (rnd() - 0.5) * 0.3);
  }
  glowBatch(G, lit[0], 0xffd08a); glowBatch(G, lit[1], 0xff8a6a); glowBatch(G, lit[2], 0xff6fb0);
  scene.add(G); return G;
}

// ── 幽邃地窟 Abyss：地下巨洞 / 钟乳石穹顶 / 巨型发光晶簇 / 深渊雾 —— 全环 360° ──
function buildAbyssBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'abyss-backdrop';
  // 洞壁：环状巨岩柱 + 顶部连拱，把天空封成洞窟
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2 + rnd() * 0.1, dist = 170 + rnd() * 70;
    const p = polar(a, dist), r = 34 + rnd() * 26, h = 150 + rnd() * 80;
    cy(G, r * 0.55, r, h, p.x, h / 2 - 30, p.z, i % 3 ? 0x2c294c : 0x37325c, 7, rnd() * 3);
    // 顶部内倾的洞顶凸起
    const cap = co(G, r * 0.9, 46 + rnd() * 30, p.x - Math.sin(a) * 12, h - 24, p.z + Math.cos(a) * 12, 0x262344, 6, rnd() * 3);
    cap.rotation.z = 0.45; cap.rotation.x = -0.45 * Math.cos(a);
  }
  // 倒悬钟乳石：从 120~175m 高处向下探的深紫锥体群（InstancedMesh 精简 draw call）
  const stal = [], glowStal = [];
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2, dist = 90 + rnd() * 150;
    const p = polar(a, dist), len = 22 + rnd() * 46, r = 3 + rnd() * 6, yTop = 132 + rnd() * 48;
    stal.push({ x: p.x, y: yTop - len / 2, z: p.z, sx: r, sy: len, sz: r });
    if (i % 5 === 0) glowStal.push({ x: p.x, y: yTop - len - 1.2, z: p.z, sx: 1.6, sy: 2.6, sz: 1.6 });
  }
  // 用圆锥实例（尖朝下）
  const sg = new THREE.ConeGeometry(1, 1, 6, 1); sg.rotateX(Math.PI);
  const sm = new THREE.InstancedMesh(sg, mat(0x2b274c), stal.length); const dm = new THREE.Object3D();
  stal.forEach((q, i) => { dm.position.set(q.x, q.y, q.z); dm.scale.set(q.sx, q.sy, q.sz); dm.rotation.set(0, i, 0); dm.updateMatrix(); sm.setMatrixAt(i, dm.matrix); });
  sm.instanceMatrix.needsUpdate = true; sm.frustumCulled = false; G.add(sm);
  if (glowStal.length) glowBatch(G, glowStal, 0xb388ff);
  // 巨型发光晶簇：环 110~210m，紫/青/品红三色 + 深色围岩
  const crystalCols = [0x9c6bff, 0x53e0ff, 0xff58b0];
  for (let i = 0; i < 42; i++) {
    const a = i / 42 * Math.PI * 2 + rnd() * 0.18, dist = 108 + rnd() * 80;
    const p = polar(a, dist), c = crystalCols[i % 3], baseR = 5.5 + rnd() * 7.5, h = 20 + rnd() * 44;
    // 围岩
    cy(G, baseR * 0.6, baseR * 1.35, h * 0.34, p.x, h * 0.17 - 3, p.z, 0x322e55, 6);
    // 主晶柱（八面体拉长）+ 2~3 根副晶
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat(c, { emissive: c, emissiveIntensity: 1.7, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.96, flatShading: true }));
    main.position.set(p.x, h * 0.46, p.z); main.scale.set(baseR, h * 0.72, baseR); main.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5); G.add(main);
    for (let k = 0; k < 3; k++) {
      const sub = main.clone(); const sc = 0.45 + rnd() * 0.28;
      sub.position.set(p.x + (rnd() - 0.5) * baseR * 2.4, h * (0.2 + rnd() * 0.18), p.z + (rnd() - 0.5) * baseR * 2.4);
      sub.scale.set(baseR * sc, h * 0.5 * sc, baseR * sc); sub.rotation.set((rnd() - 0.5) * 0.9, rnd() * 3, (rnd() - 0.5) * 0.9); G.add(sub);
    }
    // 晶簇底部辉光片（贴地圆形加色光晕，增强洞窟氛围但不抢戏）
    const halo = new THREE.Mesh(new THREE.CircleGeometry(baseR * 2.3, 14), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.set(p.x, -2.8, p.z); G.add(halo);
  }
  // 中景漂浮碎岩小岛 + 远端冷雾柱
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2, dist = 105 + rnd() * 60, y = 44 + rnd() * 40;
    const p = polar(a, dist);
    co(G, 5 + rnd() * 4, 16 + rnd() * 10, p.x, y, p.z, 0x34305a, 6, rnd() * 3).rotation.x = Math.PI;
  }
  scene.add(G); return G;
}

// ── 盐海矿镇 Saltmine：粉白盐山 / 盐田梯田 / 矿井井架 / 输送栈桥 / 筒仓 ──
function buildSaltmineBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'saltmine-backdrop';
  // 粉白盐山：柔和锥体群（粉调来自盐矿嗜盐藻）
  const saltCols = [0xeadfd2, 0xe3d3c7, 0xf2e9de, 0xdccac2, 0xe8d6cf];
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2 + rnd() * 0.15, dist = 190 + rnd() * 90;
    const p = polar(a, dist), rad = 42 + rnd() * 36, h = 54 + rnd() * 68;
    co(G, rad, h, p.x, h * 0.32, p.z, saltCols[i % saltCols.length], 8, rnd() * 3).scale.z = 0.72;
    // 山腰岩层条带
    cy(G, rad * 0.56, rad * 0.7, h * 0.1, p.x, h * 0.35, p.z, 0xcdb6b2, 8, rnd() * 3).scale.z = 0.7;
  }
  // 盐田梯田：低矮圆柱白台 + 淡粉/淡青盐水池面（中景 110~145m）
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2 + rnd() * 0.14, dist = 124 + rnd() * 30;
    const p = polar(a, dist), r = 10 + rnd() * 10, h = 2.2 + rnd() * 3.5;
    cy(G, r, r * 1.04, h, p.x, h / 2 - 2, p.z, 0xe8dccf, 11);
    const pool = cy(G, r * 0.82, r * 0.82, 0.15, p.x, h - 1.9, p.z, i % 3 === 0 ? 0xe9b7c4 : i % 3 === 1 ? 0xbfe0e0 : 0xf3ece2, 11);
    pool.material.roughness = 0.25;
    // 一小堆盐锥
    if (i % 2 === 0) co(G, r * 0.28, 3 + rnd() * 2.5, p.x + r * 0.5, h - 1 + 1.5, p.z + r * 0.2, 0xf5f0ea, 7);
  }
  // 工业矿井建筑：筒仓 / 提升井架 / 输送栈桥 / 烟囱 / 暖黄作业灯
  function silo(x, z, r, h, col = 0xb9b0a6) {
    cy(G, r, r, h, x, h / 2 - 3, z, col, 14);
    cy(G, r * 0.98, r * 0.98, 1.2, x, h - 3.4, z, 0x7f7a73, 14);
    co(G, r * 1.04, r * 0.85, x, h - 3 + r * 0.42, z, 0x9c948b, 14);
    bx(G, r * 0.8, 1.0, 0.6, x, h * 0.5, z + r + 0.3, glow(0xffc26a));
  }
  silo(-46, -156, 7.5, 28); silo(-63, -154, 6.2, 24, 0xc7bdb1); silo(68, -168, 8.2, 32); silo(86, -160, 6.6, 25, 0xc9bfb4); silo(150, -34, 6.8, 24); silo(-158, 24, 7.2, 26);
  // 井架：A 字钢架 + 天轮 + 提升绳
  function headframe(x, z, h, col = 0x5c6168) {
    const g = new THREE.Group(); g.position.set(x, -3, z); g.rotation.y = Math.atan2(-x, -z) * 0.3;
    for (const sx of [-1, 1]) {
      bx(g, 1.0, h, 1.0, sx * 6, h * 0.42, 0, col, 0).rotation.z = -sx * 0.12;
      bx(g, 1.0, h, 1.0, sx * 5.2, h * 0.42, 0, col, 0).rotation.z = sx * 0.14;
    }
    bx(g, 13, 1.2, 1.2, 0, h * 0.78, 0, col, 0);
    bx(g, 9, 1.0, 1.0, 0, h * 0.55, 0, col, 0);
    bx(g, 5, 2.2, 5, 0, h * 0.86, 0, 0x7c8389, 0);
    // 天轮（圆盘）
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 1.2, 14), mat(0x8a5a3c)); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, h + 0.6, 0); g.add(wheel);
    bx(g, 0.35, h * 0.85, 0.35, 2.6, h * 0.5, 0, 0x2e3238);
    bx(g, 1.4, 1.4, 1.4, 0, h + 4.4, 0, glow(0xffb14a));
    bx(g, 12, 1.0, 1.0, -6, h * 0.78, 2, col, 0);
    G.add(g);
  }
  headframe(-38, -142, 44); headframe(76, -150, 50, 0x666b72); headframe(142, -42, 38);
  // 输送栈桥：长斜箱体 + 钢支架
  for (const [x, z, len, ry, tilt] of [[-48, -148, 58, 0.25, -0.32], [74, -154, 66, -0.35, -0.28], [142, -44, 44, 1.15, -0.25]]) {
    const g = new THREE.Group(); g.position.set(x, 8, z); g.rotation.y = ry;
    const br = new THREE.Mesh(new THREE.BoxGeometry(len, 3.4, 3.2), mat(0x7d8489)); br.rotation.z = tilt; g.add(br);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len * 0.9, 0.35, 3.3), mat(0xd8d0c4)); cap.rotation.z = tilt; cap.position.y = 1.9; g.add(cap);
    for (let k = -2; k <= 2; k++) bx(g, 0.9, 16, 0.9, k * len * 0.2, -8, 0, 0x555b61);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(len * 0.4, 0.45, 0.6), glow(0xffc06a)));
    G.add(g);
  }
  // 烟囱 / 盐尘塔
  for (const [x, z, h] of [[-112, -104, 34], [118, -108, 38], [166, 54, 30], [-150, 76, 32]]) {
    cy(G, 2.4, 4.0, h, x, h / 2 - 3, z, 0xcfc4b8, 10);
    cy(G, 2.2, 2.4, 2.2, x, h - 3, z, 0x8b7d74, 10);
  }
  // 暖黄作业灯串（贴地半透明光斑，照亮盐田）
  const lampSpecs = [];
  for (let i = 0; i < 48; i++) { const p = polar(rnd() * Math.PI * 2, 115 + rnd() * 60); lampSpecs.push({ x: p.x, y: 1.2 + rnd() * 8, z: p.z, sx: 1.6, sy: 1.6, sz: 1.6 }); }
  glowBatch(G, lampSpecs, 0xffc45a);
  scene.add(G); return G;
}

// ── 天枢云阙 Tianshu：云海 / 喀斯特仙峰 / 峰顶楼阁 / 飞檐金顶 / 浮空山 ──
function buildTianshuBackdrop(scene, rnd) {
  const G = new THREE.Group(); G.name = 'tianshu-backdrop';
  // 远景天柱群峰：高瘦喀斯特石柱，下灰褐上青绿
  const peaks = [];
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + rnd() * 0.15, dist = 190 + rnd() * 100;
    const p = polar(a, dist), h = 96 + rnd() * 90, rB = 18 + rnd() * 16, rT = rB * 0.62;
    cy(G, rT, rB, h, p.x, h / 2 - 4, p.z, i % 2 ? 0x8b7d78 : 0x9d8d80, 8, rnd() * 3);
    cy(G, rT * 1.02, rT * 0.94, h * 0.26, p.x, h * 0.86 - 4, p.z, 0x4f7c5e, 8, rnd() * 3);
    co(G, rT * 0.9, h * 0.14, p.x, h + h * 0.07 - 4, p.z, 0x5a8b67, 7, rnd() * 3);
    if (i % 3 === 0) peaks.push({ x: p.x, z: p.z, top: h - 1 });
  }
  // 中景峰柱（带仙松与楼阁）
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + rnd() * 0.2, dist = 128 + rnd() * 48;
    const p = polar(a, dist), h = 62 + rnd() * 46, rB = 13 + rnd() * 11, rT = rB * 0.6;
    cy(G, rT, rB, h, p.x, h / 2 - 4, p.z, i % 2 ? 0x927f74 : 0xa08c7c, 7, rnd() * 3);
    cy(G, rT * 1.1, rT * 0.96, h * 0.16, p.x, h * 0.94 - 4, p.z, 0x4f7f5f, 7, rnd() * 3);
    peaks.push({ x: p.x, z: p.z, top: h - 1 + h * 0.08 });
  }
  // 峰顶中式楼阁（飞檐红柱金顶）+ 松树
  const pagCols = { body: 0x9a3a2c, window: 0xffcf8a, roof: 0x2f6a62, trim: 0xd9a441, gold: 0xf0c257 };
  for (const pk of peaks) {
    addPagoda(G, pk.x, pk.z, pk.top, 2 + Math.floor(rnd() * 2), 7 + rnd() * 3, pagCols);
    for (let k = 0; k < 2; k++) {
      const ox = (rnd() - 0.5) * 11, oz = (rnd() - 0.5) * 11;
      cy(G, 0.25, 0.45, 4.5, pk.x + ox, pk.top + 2.2, pk.z + oz, 0x4a3b30, 5);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.0 + rnd(), 4.0 + rnd() * 2, 5), mat(0x2f6a4d));
      crown.position.set(pk.x + ox, pk.top + 6.0, pk.z + oz); G.add(crown);
    }
  }
  // 云海：环绕 135~260m 的多层半透明乳白云团（压扁球体，无碰撞、高透明）
  const cloudSpecs = [];
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, dist = 132 + rnd() * 128;
    const p = polar(a, dist), y = 14 + rnd() * 26;
    const s = 12 + rnd() * 18;
    cloudSpecs.push({ x: p.x, y, z: p.z, sx: s, sy: 2.6 + rnd() * 3.6, sz: s * (0.6 + rnd() * 0.4) });
  }
  const cg = new THREE.SphereGeometry(1, 9, 6);
  const cm = new THREE.MeshStandardMaterial({ color: 0xfff3e0, emissive: 0xffe2bc, emissiveIntensity: 0.32, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false });
  const cim = new THREE.InstancedMesh(cg, cm, cloudSpecs.length); const dm = new THREE.Object3D();
  cloudSpecs.forEach((q, i) => { dm.position.set(q.x, q.y, q.z); dm.scale.set(q.sx, q.sy, q.sz); dm.updateMatrix(); cim.setMatrixAt(i, dm.matrix); });
  cim.instanceMatrix.needsUpdate = true; cim.frustumCulled = false; cim.renderOrder = 1; G.add(cim);
  // 浮空仙岛（带楼阁、倒垂岩锥、金链）
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + rnd() * 0.3, dist = 128 + rnd() * 70, y = 52 + rnd() * 34;
    const p = polar(a, dist);
    const grp = new THREE.Group(); grp.position.set(p.x, y, p.z);
    const r = 9 + rnd() * 7;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.2, 16 + rnd() * 8, 7, 2), mat(0x99867a)); body.position.y = -8; grp.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.98, 1.8, 7), mat(0x4f7f5f)); cap.position.y = 0.9; grp.add(cap);
    G.add(grp);
    addPagoda(G, p.x, p.z, y + 2, 2, 5.5 + rnd() * 1.5, pagCols);
    // 岛底垂挂的发光金链/灵脉
    bx(G, 0.5, 10 + rnd() * 8, 0.5, p.x + 2, y - 24 - rnd() * 4, p.z, glow(0xffd47a, { opacity: 0.85 }));
  }
  // 天边飞鹤/灵鸟：小型 V 字剪影
  for (let i = 0; i < 10; i++) {
    const p = polar(rnd() * Math.PI * 2, 120 + rnd() * 100);
    const y = 46 + rnd() * 42, s = 1.4 + rnd();
    bx(G, 3.4 * s, 0.25 * s, 0.55 * s, p.x, y, p.z, 0xfff4dc, 0.4).rotation.z = 0.28;
    bx(G, 3.4 * s, 0.25 * s, 0.55 * s, p.x + 1.6 * s, y + 0.1, p.z + 0.4 * s, 0xfff4dc, 0.4).rotation.z = -0.28;
  }
  scene.add(G); return G;
}

const EXTRA_BUILDERS = {
  split: buildSplitBackdrop, haven: buildHavenBackdrop, icebox: buildIceboxBackdrop, breeze: buildBreezeBackdrop,
  fracture: buildFractureBackdrop, pearl: buildPearlBackdrop, lotus: buildLotusBackdrop, sunset: buildSunsetBackdrop,
  abyss: buildAbyssBackdrop, saltmine: buildSaltmineBackdrop, tianshu: buildTianshuBackdrop,
};

export function addMapBackdrop(scene, mapId) {
  let seed = 20261219;
  for (let i = 0; i < mapId.length; i++) seed = (Math.imul(seed, 31) + mapId.charCodeAt(i)) | 0;
  const rnd = mulberry32(seed);
  try {
    if (mapId === 'ascent') return buildAscentBackdrop(scene, rnd);
    if (mapId === 'bind') return buildBindBackdrop(scene, rnd);
    const fn = EXTRA_BUILDERS[mapId];
    if (fn) return fn(scene, rnd);
  } catch (e) { if (typeof console !== 'undefined') console.warn('[backdrop]', mapId, e); /* 背板失败不影响主场景 */ }
  return null;
}