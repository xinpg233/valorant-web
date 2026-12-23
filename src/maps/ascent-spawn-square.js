// S16.55 攻方出生点广场官方构图重排（对照 JHJyW9TUNW / Ii6r8k0VIi）：
//   左：BAR VOLANTE 紫墙咖啡吧（保留）；中：高石楼 + 木阳台 + 宽石阶 + 石拱天桥；右：灰蓝四层楼（底层石拱过街楼）+ 报刊亭/三头墨绿灯柱/长椅/纸箱/红桶/绿篱。
//   所有体量都贴面建碰撞；中间石阶同时写入地图楼梯，可实走；右侧过街楼底层保留 5m 宽通道（东侧出口不被堵）。
import * as THREE from 'three';
import { rotateCollected } from './obb-rotate.js?v=e4d1db0f';

const B = (x0, y0, z0, x1, y1, z1) => {
  const g = new THREE.BoxGeometry(Math.max(0.001, Math.abs(x1 - x0)), Math.max(0.001, Math.abs(y1 - y0)), Math.max(0.001, Math.abs(z1 - z0)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

function canvasTex(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function applyAscentSpawnSquare(group, ctx = {}) {
  const { colliders } = ctx;
  const out = new THREE.Group(); out.name = 'ascent-spawn-square';
  group.add(out);
  const add = (m) => { m.castShadow = true; m.receiveShadow = true; out.add(m); return m; };
  const col = (x0, x1, y0, y1, z0, z1, kind = 'ascent-spawn-square') => {
    if (colliders) colliders.push({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, tag: 'facade', kind });
  };
  const box = (x0, y0, z0, x1, y1, z1, mat, name) => {
    const m = add(new THREE.Mesh(B(x0, y0, z0, x1, y1, z1), mat));
    if (name) m.name = name; return m;
  };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.9, metalness: o.metalness ?? 0.02, ...(o.map ? { map: o.map } : {}), ...(o.side ? { side: o.side } : {}) });

  // ── 材质与程序贴图 ──
  const stoneMap = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#8f897d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = (i * 73 + 17) % w, y = (i * 131 + 7) % h, r = 4 + (i * 19) % 26;
      c.fillStyle = i % 3 ? 'rgba(96,86,70,0.10)' : 'rgba(238,226,202,0.12)';
      c.beginPath(); c.ellipse(x, y, r, r * 0.55, i, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = 'rgba(78,70,58,0.16)'; c.lineWidth = 1;
    for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 64) {
      const ox = ((y / 32) % 2) * 32; c.beginPath(); c.moveTo(x + ox, y); c.lineTo(x + ox, y + 32); c.stroke();
    }
  });
  const blueMap = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#918e9d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const x = (i * 67 + 11) % w, y = (i * 113 + 29) % h, r = 10 + (i * 23) % 46;
      c.fillStyle = i % 2 ? 'rgba(135,131,148,0.09)' : 'rgba(222,217,224,0.10)';
      c.beginPath(); c.ellipse(x, y, r, r * 0.7, i * 0.4, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 80; i++) { const x = (i * 41 + 9) % w, y = (i * 97 + 3) % h; c.fillStyle = 'rgba(96,92,108,0.08)'; c.fillRect(x, y, 2 + (i % 4), 12 + (i % 30)); }
  });
  const roofMap = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#a85c45'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      c.fillStyle = r % 2 ? 'rgba(122,60,46,0.48)' : 'rgba(186,108,82,0.45)'; c.fillRect(0, y, w, 30);
      c.strokeStyle = 'rgba(74,38,28,0.50)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, y + 30); c.lineTo(w, y + 30); c.stroke();
      for (let k = 0; k < 8; k++) { const x = k * 32 + (r % 2 ? 16 : 0); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 30); c.stroke(); }
    }
  });
  if (roofMap) { roofMap.wrapS = roofMap.wrapT = THREE.RepeatWrapping; roofMap.repeat.set(2.2, 1.8); }
  const mStone = std(0xffffff, { map: stoneMap, roughness: 0.94 });
  const mStoneDark = std(0x6f695c, { roughness: 0.94 });
  const mStoneLight = std(0x968d7c, { roughness: 0.9 });
  const mBlue = std(0xc6bfd0, { map: blueMap, roughness: 0.92 });
  const mBlueDark = std(0x706f7e, { roughness: 0.92 });
  const mTrim = std(0x908674, { roughness: 0.88 });
  const mRoof = std(0xffffff, { map: roofMap, roughness: 0.86 });
  const mRoofDark = std(0x7c4637, { roughness: 0.88 });
  const mWood = std(0x6a4a33, { roughness: 0.82 });
  const mWoodDark = std(0x3e2d20, { roughness: 0.84 });
  const mGlass = std(0x252b35, { roughness: 0.32, metalness: 0.25 });
  const mShutter = std(0x5c6060, { roughness: 0.9 });
  const mShutterDark = std(0x444a46, { roughness: 0.9 });
  const mIron = std(0x232a28, { roughness: 0.5, metalness: 0.65 });
  const mBushA = std(0x486a3b, { roughness: 0.96 });
  const mBushB = std(0x5c8348, { roughness: 0.96 });
  const mFlower = std(0xac7288, { roughness: 0.9 });
  const mFlowerW = std(0xcfc8c0, { roughness: 0.9 });
  const mLeaf = std(0x38562f, { roughness: 0.95 });
  const mOrangeDoor = std(0xb7642f, { roughness: 0.78 });

  const gable = (cx, baseY, cz, wx, wz, peak, ridgeAlongX = true) => {
    // ridgeAlongX=true：屋脊沿 X（三角形横跨 Z）；否则屋脊沿 Z（三角形横跨 X）
    const span = ridgeAlongX ? wz : wx, len = ridgeAlongX ? wx : wz;
    const sh = new THREE.Shape();
    sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, peak); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    const roof = add(new THREE.Mesh(g, mRoof));
    roof.rotation.y = ridgeAlongX ? Math.PI / 2 : 0;
    roof.position.set(cx, baseY, cz); roof.name = 'ascent-sq-roof';
    const ridge = ridgeAlongX
      ? box(cx - len / 2 + 0.10, baseY + peak - 0.05, cz - 0.11, cx + len / 2 - 0.10, baseY + peak + 0.12, cz + 0.11, mRoofDark, 'ascent-sq-ridge')
      : box(cx - 0.11, baseY + peak - 0.05, cz - len / 2 + 0.10, cx + 0.11, baseY + peak + 0.12, cz + len / 2 - 0.10, mRoofDark, 'ascent-sq-ridge');
    // 檐底封板，避免仰视/侧视透天
    box(cx - (ridgeAlongX ? wx : wx) / 2, baseY - 0.10, cz - wz / 2, cx + wx / 2, baseY, cz + wz / 2, mRoofDark, 'ascent-sq-eave');
    return roof;
  };

  // 石框百叶拱窗（南向 +Z）
  const archWindow = (wx, wy, ww, wh, { shutters = true, arch = true, sill = true, flowers = false, zPlane = 24.52 } = {}) => {
    const r = ww / 2;
    // 窗套
    box(wx - r - 0.15, wy - wh / 2 - 0.05, zPlane - 0.02, wx + r + 0.15, wy + wh / 2 - (arch ? r : 0), zPlane + 0.06, mStoneLight, 'ascent-sq-win-frame');
    if (arch) {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(r + 0.06, 0.10, 6, 18, Math.PI), mStoneLight));
      ring.position.set(wx, wy + wh / 2 - r, zPlane + 0.05); ring.name = 'ascent-sq-win-arch';
      const cap = add(new THREE.Mesh(new THREE.CircleGeometry(r + 0.02, 18, 0, Math.PI), mGlass));
      cap.position.set(wx, wy + wh / 2 - r, zPlane + 0.058); cap.name = 'ascent-sq-win-glass-cap';
    }
    // 玻璃与窗棂
    box(wx - r, wy - wh / 2, zPlane + 0.02, wx + r, wy + wh / 2 - (arch ? r : 0), zPlane + 0.05, mGlass, 'ascent-sq-win-glass');
    box(wx - 0.03, wy - wh / 2, zPlane + 0.05, wx + 0.03, wy + wh / 2 - (arch ? r : 0), zPlane + 0.075, mTrim, 'ascent-sq-win-mullion');
    box(wx - r, wy - 0.03, zPlane + 0.05, wx + r, wy + 0.03, zPlane + 0.075, mTrim, 'ascent-sq-win-mullion');
    if (sill) box(wx - r - 0.24, wy - wh / 2 - 0.22, zPlane - 0.02, wx + r + 0.24, wy - wh / 2 - 0.08, zPlane + 0.24, mStoneLight, 'ascent-sq-win-sill');
    if (shutters) {
      for (const sx of [-1, 1]) {
        const cx = wx + sx * (r + 0.34);
        box(cx - 0.17, wy - wh / 2 - 0.02, zPlane + 0.02, cx + 0.17, wy + wh / 2 - (arch ? 0.12 : -0.06), zPlane + 0.075, mShutter, 'ascent-sq-shutter');
        for (let k = 0; k < 5; k++) {
          const sy = wy - wh / 2 + 0.14 + k * Math.max(0.2, (wh - 0.34) / 4);
          box(cx - 0.14, sy, zPlane + 0.078, cx + 0.14, sy + 0.05, zPlane + 0.092, mShutterDark, 'ascent-sq-shutter-slat');
        }
      }
    }
    if (flowers) {
      box(wx - r - 0.12, wy - wh / 2 - 0.02, zPlane + 0.22, wx + r + 0.12, wy - wh / 2 + 0.22, zPlane + 0.46, mLeaf, 'ascent-sq-window-box');
      for (let i = 0; i < 5; i++) {
        const fx = wx - r + 0.16 + i * (2 * r - 0.3) / 4;
        const fl = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), i % 2 ? mFlower : mFlowerW));
        fl.position.set(fx, wy - wh / 2 + 0.30, zPlane + 0.40); fl.name = 'ascent-sq-window-flower';
      }
    }
  };

  const ivyCluster = (cx, cy, cz, n = 12, spread = 0.9, seed = 1) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963 * seed;
      const px = cx + Math.sin(a) * spread * (0.35 + ((i * 7) % 10) / 14);
      const py = cy + ((i * 13) % 17) / 17 * spread * 1.8 - spread * 0.9;
      const leaf = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 + (i % 4) * 0.045, 0), i % 3 ? mLeaf : mBushB));
      leaf.position.set(px, py, cz + ((i * 5) % 7) * 0.025); leaf.scale.z = 0.45; leaf.rotation.set(i, i * 0.7, 0.3);
      leaf.name = 'ascent-sq-ivy';
    }
  };

  // ════════════════════════════════════════════════════════════
  // 1) 中央建筑群（对照官方 JHJyW9TUNW 中央裁切）：
  //    左 = 窄而高的粗石残塔（带小木阳台），右 = 较宽的灰米色灰泥主楼（白石栏杆阳台 + 双窗 + 陶瓦坡顶）
  // ════════════════════════════════════════════════════════════
  {
    const ZB = 19.55;
    const TZF = 24.15, MZF = 24.02;
    const mPlasterC = std(0x979086, { roughness: 0.94 });

    // ── 1.1 左侧窄石塔 TX0..TX1，高 10.45，顶缘不齐带盖瓦残檐 ──
    {
      const TX0 = 1.85, TX1 = 3.47, TH = 10.45, ZF = TZF;
      box(TX0, 0, ZB, TX1, TH, ZF, mStone, 'ascent-sq-center-tower');
      col(TX0, TX1, 0, TH + 1.6, ZB, ZF, 'ascent-sq-center-tower');
      // 石基座 + 转角隅石 + 腰线 + 檐口
      box(TX0 - 0.06, 0, ZB - 0.05, TX1 + 0.04, 1.45, ZF + 0.07, mStoneDark, 'ascent-sq-center-base');
      for (const [ex, sgn] of [[TX0, 1], [TX1, -1]]) {
        for (let k = 0; k < 12; k++) {
          const qw = k % 2 ? 0.34 : 0.46;
          const qx = ex + sgn * qw / 2;
          box(qx - qw / 2, 1.35 + k * 0.72, ZF - 0.02, qx + qw / 2, 1.35 + k * 0.72 + 0.42, ZF + 0.09, mStoneLight, 'ascent-sq-quoin');
        }
      }
      for (const cy of [3.55, 5.35, 7.25, 9.15]) box(TX0 - 0.04, cy, ZF - 0.01, TX1 + 0.04, cy + 0.14, ZF + 0.10, mStoneLight, 'ascent-sq-course');
      // 顶部残檐：左侧高、右侧略低的一小段赤陶瓦檐 + 封檐板
      box(TX0 - 0.10, TH - 0.05, ZF - 0.05, TX1 + 0.10, TH + 0.20, ZF + 0.26, mStoneLight, 'ascent-sq-cornice');
      box(TX0 - 0.18, TH + 0.18, ZF - 0.20, TX1 - 0.45, TH + 0.44, ZF + 0.56, mRoof, 'ascent-sq-tower-tile-cap');
      box(TX1 - 0.45, TH + 0.18, ZF - 0.10, TX1 + 0.22, TH + 0.36, ZF + 0.34, mRoofDark, 'ascent-sq-tower-tile-cap-edge');
      box(TX0 + 0.35, TH + 0.42, ZF - 0.55, TX1 - 0.25, TH + 0.95, ZF - 0.10, mStone, 'ascent-sq-tower-parapet');
      // 塔身小窗（石过梁暗窗）
      const towerWin = (wx, wy, ww, wh) => {
        box(wx - ww / 2 - 0.09, wy - wh / 2 - 0.09, ZF, wx + ww / 2 + 0.09, wy + wh / 2 + 0.12, ZF + 0.055, mStoneLight, 'ascent-sq-tower-win-frame');
        box(wx - ww / 2, wy - wh / 2, ZF + 0.055, wx + ww / 2, wy + wh / 2, ZF + 0.085, mGlass, 'ascent-sq-tower-win-glass');
        box(wx - ww / 2 - 0.14, wy + wh / 2 + 0.12, ZF, wx + ww / 2 + 0.14, wy + wh / 2 + 0.25, ZF + 0.16, mStoneLight, 'ascent-sq-tower-win-lintel');
        box(wx - ww / 2 - 0.12, wy - wh / 2 - 0.16, ZF, wx + ww / 2 + 0.12, wy - wh / 2 - 0.08, ZF + 0.14, mStoneLight, 'ascent-sq-tower-win-sill');
      };
      towerWin(2.68, 8.72, 0.55, 0.92);
      towerWin(2.68, 6.72, 0.62, 1.05);
      towerWin(2.60, 4.55, 0.50, 0.78);
      // 窄石塔上的两处小木阳台（官方残塔左侧上层的小木挑台）
      const tinyWoodBalcony = (bx, by, bw, tag) => {
        box(bx - bw / 2, by, ZF, bx + bw / 2, by + 0.11, ZF + 0.42, mWood, `ascent-sq-tower-${tag}`);
        for (let i = 0; i < 5; i++) box(bx - bw / 2 + 0.05 + i * (bw - 0.10) / 4, by + 0.11, ZF + 0.34, bx - bw / 2 + 0.10 + i * (bw - 0.10) / 4, by + 0.62, ZF + 0.39, mWoodDark, 'ascent-sq-tower-baluster');
        box(bx - bw / 2, by + 0.62, ZF + 0.31, bx + bw / 2, by + 0.70, ZF + 0.44, mWood, 'ascent-sq-tower-balcony-rail');
        for (const sx of [bx - bw / 2, bx + bw / 2 - 0.06]) box(sx, by + 0.11, ZF, sx + 0.06, by + 0.68, ZF + 0.42, mWoodDark, 'ascent-sq-tower-balcony-side');
        for (const sx of [bx - bw / 2 + 0.08, bx + bw / 2 - 0.08]) box(sx - 0.03, by - 0.40, ZF, sx + 0.03, by, ZF + 0.30, mWoodDark, 'ascent-sq-tower-balcony-brace');
      };
      tinyWoodBalcony(2.26, 7.55, 0.82, 'balcony-a');
      tinyWoodBalcony(3.00, 5.48, 0.78, 'balcony-b');
      // 塔底壁灯（铁艺壁灯，暖光）
      box(2.78, 3.58, ZF, 2.86, 4.08, ZF + 0.05, mIron, 'ascent-sq-wall-lamp-plate');
      box(2.82, 4.04, ZF + 0.02, 2.90, 4.10, ZF + 0.30, mIron, 'ascent-sq-wall-lamp-arm');
      box(2.76, 3.76, ZF + 0.22, 2.96, 4.00, ZF + 0.42, std(0xffd18a, { roughness: 0.45 }), 'ascent-sq-wall-lamp-glass');
      const pl = new THREE.PointLight(0xffc880, 0.65, 6.0, 2); pl.position.set(2.86, 3.9, ZF + 0.5); out.add(pl);
    }

    // ── 1.2 右侧灰米色灰泥主楼 MX0..MX1，宽 2.55m，高 8.55m ──
    {
      const MX0 = 3.47, MX1 = 6.04, MH = 8.55, ZF = MZF;
      box(MX0, 0, ZB + 0.30, MX1, MH, ZF, mPlasterC, 'ascent-sq-center-wing');
      col(MX0, MX1, 0, MH + 1.5, ZB + 0.4, ZF, 'ascent-sq-center-wing');
      // 底层石砌墙裙
      box(MX0 - 0.02, 0, ZB + 0.28, MX1 + 0.02, 1.42, ZF + 0.06, mStone, 'ascent-sq-wing-base');
      box(MX0 - 0.04, 1.38, ZF, MX1 + 0.04, 1.52, ZF + 0.11, mStoneLight, 'ascent-sq-wing-string');
      // 各层腰线 + 檐口
      for (const cy of [4.18, 6.30, MH - 0.22]) box(MX0 - 0.03, cy, ZF, MX1 + 0.03, cy + 0.13, ZF + 0.09, mStoneLight, 'ascent-sq-wing-course');
      box(MX0 - 0.18, MH - 0.08, ZB + 0.05, MX1 + 0.18, MH + 0.16, ZF + 0.34, mWoodDark, 'ascent-sq-wing-eave');
      // 陶瓦坡顶（屋脊沿 X）
      gable((MX0 + MX1) / 2, MH + 0.10, ZB + 0.75, MX1 - MX0 + 0.62, ZF - ZB + 0.75, 1.38, true);
      // 主楼石框窗（深色玻璃 + 石过梁/窗台，部分带暗木百叶）
      const mainWin = (wx, wy, ww, wh, { shutters = true } = {}) => {
        const hw = ww / 2, hh = wh / 2;
        box(wx - hw - 0.10, wy - hh - 0.08, ZF, wx + hw + 0.10, wy + hh + 0.14, ZF + 0.05, mStoneLight, 'ascent-sq-wing-win-frame');
        box(wx - hw, wy - hh, ZF + 0.05, wx + hw, wy + hh, ZF + 0.085, mGlass, 'ascent-sq-wing-win-glass');
        box(wx - 0.025, wy - hh, ZF + 0.085, wx + 0.025, wy + hh, ZF + 0.10, mTrim, 'ascent-sq-wing-win-mullion');
        box(wx - hw, wy - 0.025, ZF + 0.085, wx + hw, wy + 0.025, ZF + 0.10, mTrim, 'ascent-sq-wing-win-mullion');
        box(wx - hw - 0.16, wy + hh + 0.14, ZF, wx + hw + 0.16, wy + hh + 0.28, ZF + 0.18, mStoneLight, 'ascent-sq-wing-win-lintel');
        box(wx - hw - 0.14, wy - hh - 0.20, ZF, wx + hw + 0.14, wy - hh - 0.08, ZF + 0.16, mStoneLight, 'ascent-sq-wing-win-sill');
        if (shutters) {
          for (const sd of [-1, 1]) {
            const cx = wx + sd * (hw + 0.22);
            box(cx - 0.14, wy - hh, ZF + 0.03, cx + 0.14, wy + hh, ZF + 0.075, mShutterDark, 'ascent-sq-wing-shutter');
            for (let k = 0; k < 4; k++) box(cx - 0.11, wy - hh + 0.12 + k * (wh - 0.24) / 3, ZF + 0.078, cx + 0.11, wy - hh + 0.16 + k * (wh - 0.24) / 3, ZF + 0.092, mWoodDark, 'ascent-sq-wing-shutter-slat');
          }
        }
      };
      // 顶层两扇小窗 + 中层两扇高窗（阳台后）+ 下层单窗
      mainWin(4.25, 7.55, 0.50, 0.82, { shutters: false });
      mainWin(5.30, 7.55, 0.50, 0.82, { shutters: false });
      mainWin(4.22, 5.62, 0.52, 1.15, { shutters: false });
      mainWin(5.32, 5.62, 0.52, 1.15, { shutters: false });
      mainWin(4.30, 3.15, 0.66, 1.05, { shutters: true });
      // 中层白石栏杆阳台（官方主楼正中的白色石栏阳台）
      {
        const by = 4.92, bx0 = 4.06, bx1 = 5.52, bz = ZF + 0.58;
        box(bx0, by, ZF, bx1, by + 0.15, bz, mStoneLight, 'ascent-sq-wing-balcony-floor');
        for (let i = 0; i < 9; i++) box(bx0 + 0.10 + i * (bx1 - bx0 - 0.20) / 8 - 0.045, by + 0.15, bz - 0.12, bx0 + 0.10 + i * (bx1 - bx0 - 0.20) / 8 + 0.045, by + 0.82, bz - 0.04, mStoneLight, 'ascent-sq-wing-baluster');
        box(bx0 - 0.04, by + 0.82, bz - 0.16, bx1 + 0.04, by + 0.96, bz + 0.02, mStoneLight, 'ascent-sq-wing-balcony-rail');
        for (const sx of [bx0, bx1 - 0.09]) box(sx, by + 0.15, ZF, sx + 0.09, by + 0.90, bz, mStoneLight, 'ascent-sq-wing-balcony-side');
        for (const sx of [bx0 + 0.10, bx1 - 0.18]) box(sx, by - 0.52, ZF, sx + 0.08, by, ZF + 0.42, mStoneLight, 'ascent-sq-wing-balcony-brace');
      }
      // 底层窄木门（石阶顶平台 y=1.22 起，低饱和旧木色，官方主楼底部小门）
      {
        const dx = 4.02, doorBase = 1.22, dw = 0.86, dh = 2.05;
        box(dx - dw / 2 - 0.12, doorBase, ZF + 0.01, dx - dw / 2, doorBase + dh + 0.10, ZF + 0.13, mStoneLight, 'ascent-sq-center-door-jamb');
        box(dx + dw / 2, doorBase, ZF + 0.01, dx + dw / 2 + 0.12, doorBase + dh + 0.10, ZF + 0.13, mStoneLight, 'ascent-sq-center-door-jamb');
        box(dx - dw / 2, doorBase, ZF + 0.015, dx + dw / 2, doorBase + dh, ZF + 0.075, std(0xb78e64, { roughness: 0.86 }), 'ascent-sq-center-door');
        box(dx - 0.03, doorBase, ZF + 0.075, dx + 0.03, doorBase + dh, ZF + 0.095, mWoodDark, 'ascent-sq-center-door-seam');
        box(dx + 0.18, doorBase + 1.0, ZF + 0.08, dx + 0.26, doorBase + 1.12, ZF + 0.12, std(0x8a7340, { metalness: 0.55, roughness: 0.45 }), 'ascent-sq-center-door-knob');
        box(dx - dw / 2 - 0.24, doorBase + dh + 0.12, ZF, dx + dw / 2 + 0.24, doorBase + dh + 0.30, ZF + 0.22, mStoneLight, 'ascent-sq-center-door-lintel');
        box(dx - dw / 2 - 0.22, doorBase - 0.02, ZF, dx + dw / 2 + 0.22, doorBase + 0.08, ZF + 0.42, mStoneLight, 'ascent-sq-center-door-step');
      }
      // 主楼右下方小窗
      box(5.46, 2.22, ZF, 5.86, 3.10, ZF + 0.055, mStoneLight, 'ascent-sq-wing-groundwin-frame');
      box(5.50, 2.26, ZF + 0.055, 5.82, 3.06, ZF + 0.08, mGlass, 'ascent-sq-wing-groundwin-glass');
      ivyCluster(5.86, 3.70, ZF + 0.08, 8, 0.34, 3);
    }
  }

  // ════════════════════════════════════════════════════════════
  // 2) 中央宽石阶 + 顶部平台（同时写入地图楼梯，可实走）
  // ════════════════════════════════════════════════════════════
  {
    const SX0 = 1.98, SX1 = 6.35, ZBottom = 26.85, STEPS = 8, RUN = 0.34, RISE = 0.15;
    const ZTop = ZBottom - STEPS * RUN;
    const stepMat = std(0xa09686, { roughness: 0.93 });
    const stepEdge = std(0x7f7668, { roughness: 0.92 });
    for (let i = 0; i < STEPS; i++) {
      const z1 = ZBottom - i * RUN, z0 = z1 - RUN;
      const top = (i + 1) * RISE;
      box(SX0, 0, z0, SX1, top, z1, stepMat, 'ascent-sq-step');
      box(SX0, top - 0.035, z1 - 0.06, SX1, top + 0.005, z1, stepEdge, 'ascent-sq-step-nose');
      col(SX0, SX1, 0, top, z0, z1, 'ascent-sq-step');
    }
    // 顶部平台（z 23.5..24.22, y=1.20）
    box(SX0, 0, 23.5, SX1, 1.22, ZTop, stepMat, 'ascent-sq-landing');
    col(SX0, SX1, 0, 1.22, 23.5, ZTop, 'ascent-sq-landing');
    // 右侧石栏墙（顺台阶斜下）
    for (let i = 0; i < STEPS; i++) {
      const z1 = ZBottom - i * RUN, z0 = z1 - RUN, top = (i + 1) * RISE + 0.62;
      box(SX1 - 0.16, (i) * RISE, z0, SX1 + 0.10, top, z1, mStoneLight, 'ascent-sq-stair-parapet');
    }
    box(SX1 - 0.20, 1.82, 23.5, SX1 + 0.14, 2.24, ZTop, mStoneLight, 'ascent-sq-stair-parapet-top');
    col(SX1 - 0.16, SX1 + 0.10, 0, 2.24, 23.5, ZBottom, 'ascent-sq-stair-parapet');
    // 左端花盆 + 绿植（靠咖啡吧墙角）
    box(2.05, 0, 25.15, 2.45, 0.42, 25.55, std(0x9d5d43, { roughness: 0.85 }), 'ascent-sq-step-planter');
    for (let i = 0; i < 5; i++) {
      const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), i % 2 ? mBushB : mBushA));
      b.position.set(2.25 + Math.sin(i * 1.7) * 0.20, 0.62 + (i % 2) * 0.12, 25.35 + Math.cos(i * 1.7) * 0.16); b.name = 'ascent-sq-step-plant';
    }
  }

  // ════════════════════════════════════════════════════════════
  // 3) 右侧灰蓝四层过街楼（底层石拱穿过东侧出口，x9.0..16.4, z18.8..24.5）
  // ════════════════════════════════════════════════════════════
  const rightChildStart = out.children.length, rightColStart = colliders ? colliders.length : 0;
  {
    const RX0 = 9.15, RX1 = 20.8, RZ0 = 18.0, RZ1 = 24.0, RZ = 24.02;
    const CEIL = 5.42, BODY_TOP = 10.85;

    // S16.58：对照官方右侧裁切——右楼是一整面封闭的灰蓝灰泥楼（底层没有大拱廊），仅最右端开一座小石拱门。
    // 视觉为整栋实墙；碰撞按底层 0..CEIL 与上层 CEIL..顶 分两块登记（均随立面绕 pivot 旋转）。
    box(RX0, 0, RZ0, RX1, BODY_TOP, RZ1, mBlue, 'ascent-sq-right-body');
    col(RX0, RX1, 0, CEIL, RZ0, RZ1, 'ascent-sq-right-groundwall');
    col(RX0, RX1 + 0.12, CEIL, BODY_TOP + 1.5, RZ0, RZ1, 'ascent-sq-right-body');
    // 底部石砌墙裙（官方底层为偏灰石砌/粗灰泥）+ 顶部腰线
    box(RX0 - 0.04, 0, RZ0, RX1 + 0.04, 1.18, RZ + 0.10, mStoneDark, 'ascent-sq-right-groundbase');
    box(RX0 - 0.05, 1.14, RZ1 - 0.02, RX1 + 0.05, 1.28, RZ + 0.16, mStoneLight, 'ascent-sq-right-plinth-cap');
    for (let i = 0; i < 12; i++) {
      const bx = RX0 + 0.55 + i * 0.92;
      if (Math.abs(bx - 19.25) < 0.95) continue;
      box(bx, 0.22, RZ + 0.02, bx + 0.72, 0.98, RZ + 0.08, i % 2 ? mBlueDark : mStone, 'ascent-sq-right-foundation-stone');
    }
    // 楼层腰线 + 檐口
    box(RX0 - 0.06, CEIL, RZ1 - 0.02, RX1 + 0.06, CEIL + 0.22, RZ + 0.16, mStoneLight, 'ascent-sq-right-ceil-trim');
    for (const cy of [7.72, 9.50]) box(RX0, cy, RZ1 - 0.01, RX1, cy + 0.10, RZ + 0.07, mBlueDark, 'ascent-sq-right-string');
    box(RX0 - 0.12, BODY_TOP - 0.34, RZ0 - 0.08, RX1 + 0.12, BODY_TOP + 0.14, RZ + 0.30, mWoodDark, 'ascent-sq-right-cornice');
    // 檐下木托架（一排深色小梁头）
    for (let i = 0; i < 16; i++) box(RX0 + 0.45 + i * 0.72, BODY_TOP - 0.52, RZ + 0.02, RX0 + 0.60 + i * 0.72, BODY_TOP - 0.30, RZ + 0.44, mWoodDark, 'ascent-sq-right-eave-bracket');
    // 低坡陶瓦屋顶 + 左侧烟囱（官方烟囱在右楼左上角）
    gable((RX0 + RX1) / 2, BODY_TOP + 0.10, (RZ0 + RZ1) / 2, RX1 - RX0 + 0.55, RZ1 - RZ0 + 0.85, 1.08, true);
    box(10.24, BODY_TOP + 0.20, 21.10, 10.80, BODY_TOP + 1.98, 21.66, mStoneDark, 'ascent-sq-right-chimney');
    box(10.16, BODY_TOP + 1.98, 21.02, 10.88, BODY_TOP + 2.16, 21.74, mStoneLight, 'ascent-sq-right-chimney-cap');
    // 落水管（官方立面两根细黑管）
    for (const px of [11.35, 16.62]) {
      box(px - 0.035, 1.28, RZ1 + 0.02, px + 0.035, BODY_TOP - 0.36, RZ1 + 0.09, mIron, 'ascent-sq-right-downpipe');
    }

    // 矩形石框窗（官方右楼为小方窗/竖长窗，不是一排拱顶百叶窗；只有少数窗下有暗绿花箱）
    const rectWin = (wx, wy, ww, wh, { flowers = false, shutters = false, mullion = true } = {}) => {
      const hw = ww / 2, hh = wh / 2;
      // 轻微内凹的深色石洞
      box(wx - hw - 0.10, wy - hh - 0.08, RZ + 0.00, wx + hw + 0.10, wy + hh + 0.12, RZ + 0.045, mStoneLight, 'ascent-sq-rwin-frame');
      box(wx - hw, wy - hh, RZ + 0.045, wx + hw, wy + hh, RZ + 0.075, mGlass, 'ascent-sq-rwin-glass');
      box(wx - hw - 0.16, wy + hh + 0.10, RZ, wx + hw + 0.16, wy + hh + 0.22, RZ + 0.17, mStoneLight, 'ascent-sq-rwin-lintel');
      box(wx - hw - 0.12, wy - hh - 0.18, RZ, wx + hw + 0.12, wy - hh - 0.06, RZ + 0.15, mStoneLight, 'ascent-sq-rwin-sill');
      if (mullion) {
        box(wx - 0.022, wy - hh, RZ + 0.075, wx + 0.022, wy + hh, RZ + 0.09, mWoodDark, 'ascent-sq-rwin-mullion');
        box(wx - hw, wy - 0.022, RZ + 0.075, wx + hw, wy + 0.022, RZ + 0.09, mWoodDark, 'ascent-sq-rwin-mullion');
      }
      if (shutters) {
        for (const sd of [-1, 1]) {
          const cx = wx + sd * (hw + 0.18);
          box(cx - 0.13, wy - hh, RZ + 0.025, cx + 0.13, wy + hh, RZ + 0.07, mShutterDark, 'ascent-sq-rwin-shutter');
          for (let k = 0; k < 4; k++) box(cx - 0.10, wy - hh + 0.12 + k * (wh - 0.24) / 3, RZ + 0.073, cx + 0.10, wy - hh + 0.16 + k * (wh - 0.24) / 3, RZ + 0.085, mWoodDark, 'ascent-sq-rwin-shutter-slat');
        }
      }
      if (flowers) {
        box(wx - hw - 0.08, wy - hh - 0.05, RZ + 0.16, wx + hw + 0.08, wy - hh + 0.14, RZ + 0.36, mLeaf, 'ascent-sq-window-box');
        // 小簇绿叶与低饱和粉白花点（压低尺寸，避免整排花箱）
        for (let i = 0; i < 4; i++) {
          const fx = wx - hw + 0.10 + i * (2 * hw - 0.2) / 3;
          const leaf = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.10, 0), i % 2 ? mBushA : mBushB));
          leaf.position.set(fx, wy - hh + 0.14, RZ + 0.30); leaf.scale.set(1.2, 0.6, 0.7); leaf.name = 'ascent-sq-window-plant';
          const fl = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), i % 2 ? mFlower : mFlowerW));
          fl.position.set(fx + 0.03, wy - hh + 0.21, RZ + 0.38); fl.scale.set(1.25, 0.7, 0.6); fl.name = 'ascent-sq-window-flower';
        }
      }
    };

    // 下层主窗列（y=7.18）—— 4 列，仅两扇窗带花箱
    for (const [wx, flowers] of [[10.45, true], [12.15, true], [13.85, false], [15.52, false]]) rectWin(wx, 6.88, 0.70, 1.20, { flowers });
    // 上层窗列（y=9.10）—— 4 列，部分带暗百叶
    for (const [wx, shutters, flowers] of [[10.45, true, false], [12.15, false, true], [13.85, false, true], [15.55, false, false]]) rectWin(wx, 8.64, 0.62, 1.00, { shutters, flowers });
    // 顶层小方窗（紧贴檐下的一排，官方右楼最显眼的特征之一）
    for (const wx of [10.40, 11.88, 13.36, 14.84, 16.32, 17.80, 19.28]) {
      box(wx - 0.26, 10.02, RZ, wx + 0.26, 10.44, RZ + 0.06, mStoneDark, 'ascent-sq-attic-window');
      box(wx - 0.20, 10.06, RZ + 0.06, wx + 0.20, 10.40, RZ + 0.09, mGlass, 'ascent-sq-attic-glass');
      box(wx - 0.32, 10.44, RZ, wx + 0.32, 10.54, RZ + 0.14, mStoneLight, 'ascent-sq-attic-lintel');
    }
    // 底层最右后方一扇暗窗（亭子右侧露出，官方有一扇小暗窗）
    rectWin(16.35, 2.55, 0.62, 0.95, { shutters: false });

    // 脱落灰泥/褪色壁画残片（官方灰蓝楼左上的浅色斑块，逐层变淡）
    const patch = canvasTex(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = 'rgba(196,188,182,0.46)';
      const pts = [[34, 194], [26, 150], [52, 112], [48, 72], [94, 54], [128, 74], [168, 62], [196, 96], [214, 144], [188, 170], [182, 212], [132, 196], [96, 224], [62, 210]];
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath(); c.fill();
      for (let i = 0; i < 40; i++) { c.clearRect((i * 53 + 11) % w, (i * 71 + 9) % h, 4 + (i % 7) * 2, 3 + (i % 5)); }
    });
    if (patch) {
      const pm = new THREE.MeshStandardMaterial({ map: patch, transparent: true, roughness: 0.95, depthWrite: false });
      const p = add(new THREE.Mesh(new THREE.PlaneGeometry(2.20, 2.15), pm));
      p.position.set(12.45, 9.18, RZ + 0.032); p.name = 'ascent-sq-right-fresco-patch';
      const p2 = add(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.45), pm.clone()));
      p2.position.set(14.55, 9.00, RZ + 0.032); p2.name = 'ascent-sq-right-fresco-patch';
    }

    // 右侧大木檐阳台（官方右楼右缘最醒目：厚木挑檐 + 白石栏杆 + 垂藤）
    {
      const bx0 = 17.28, bx1 = 20.42, by = 5.25, bz = RZ + 1.15;
      // 阳台底板 + 斜撑石托
      box(bx0, by, RZ, bx1, by + 0.16, bz, mStoneLight, 'ascent-sq-right-balcony');
      box(bx0 - 0.08, by + 0.02, bz - 0.22, bx1 + 0.08, by + 0.32, bz + 0.04, mStoneLight, 'ascent-sq-right-balcony-front');
      for (const sx of [bx0 + 0.12, (bx0 + bx1) / 2 - 0.10, bx1 - 0.26]) box(sx, by - 0.62, RZ, sx + 0.15, by, bz - 0.22, mWoodDark, 'ascent-sq-right-balcony-corbel');
      // 白石栏杆：底梁 + 瓶形栏柱 + 顶扶手
      box(bx0 + 0.08, by + 0.16, bz - 0.16, bx1 - 0.08, by + 0.30, bz - 0.02, mStoneLight, 'ascent-sq-right-balcony-botrail');
      for (let i = 0; i < 14; i++) {
        const px = bx0 + 0.18 + i * (bx1 - bx0 - 0.36) / 13;
        box(px - 0.055, by + 0.30, bz - 0.13, px + 0.055, by + 0.94, bz - 0.03, mStoneLight, 'ascent-sq-right-balcony-baluster');
        box(px - 0.075, by + 0.50, bz - 0.14, px + 0.075, by + 0.66, bz - 0.02, mStoneLight, 'ascent-sq-right-balcony-baluster-belly');
      }
      box(bx0 - 0.02, by + 0.94, bz - 0.20, bx1 + 0.02, by + 1.10, bz, mStoneLight, 'ascent-sq-right-balcony-rail');
      for (const sx of [bx0, bx1 - 0.10]) {
        box(sx, by + 0.16, RZ, sx + 0.10, by + 1.02, bz, mStoneLight, 'ascent-sq-right-balcony-side');
      }
      // 阳台后方两扇深色落地门窗
      for (const wx of [18.15, 19.65]) {
        box(wx - 0.48, by + 0.16, RZ, wx + 0.48, by + 2.22, RZ + 0.06, mWoodDark, 'ascent-sq-right-balcony-door-frame');
        box(wx - 0.38, by + 0.24, RZ + 0.06, wx + 0.38, by + 2.12, RZ + 0.09, mGlass, 'ascent-sq-right-balcony-door');
        box(wx - 0.02, by + 0.24, RZ + 0.09, wx + 0.02, by + 2.12, RZ + 0.105, mWoodDark, 'ascent-sq-right-balcony-door-mullion');
      }
      // 厚木挑檐屋顶：深色大梁 + 一排外挑椽头 + 陶瓦檐板（在墙面上投下深阴影）
      box(bx0 - 0.30, by + 2.44, bz - 0.06, bx1 + 0.30, by + 2.72, bz + 0.18, mWoodDark, 'ascent-sq-right-balcony-beam');
      for (let i = 0; i < 11; i++) {
        const rx = bx0 - 0.16 + i * (bx1 - bx0 + 0.32) / 10;
        box(rx - 0.055, by + 2.46, RZ, rx + 0.055, by + 2.64, bz + 0.62, mWoodDark, 'ascent-sq-right-balcony-rafter');
      }
      box(bx0 - 0.36, by + 2.26, RZ, bx1 + 0.36, by + 2.46, bz + 0.12, mWood, 'ascent-sq-right-balcony-soffit');
      box(bx0 - 0.40, by + 2.74, RZ, bx1 + 0.40, by + 2.94, bz + 0.70, mRoofDark, 'ascent-sq-right-balcony-eave');
      for (const px of [bx0 + 0.04, bx1 - 0.14]) box(px, by + 0.16, bz - 0.14, px + 0.10, by + 2.48, bz - 0.04, mWoodDark, 'ascent-sq-right-balcony-post');
      // 垂藤与绿植（两端低饱和深绿，不遮满栏杆）
      for (let i = 0; i < 9; i++) {
        const lf = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.15 + (i % 3) * 0.04, 0), i % 2 ? mLeaf : mBushA));
        lf.position.set(bx0 + 0.05 + (i % 3) * 0.12, by + 0.55 - (i % 4) * 0.22, bz + 0.02); lf.scale.z = 0.6; lf.rotation.set(i, i * 0.6, 0.3); lf.name = 'ascent-sq-right-balcony-ivy';
      }
      for (let i = 0; i < 6; i++) {
        const lf = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), i % 2 ? mBushA : mBushB));
        lf.position.set(bx1 - 0.25 + (i % 2) * 0.16, by + 0.38 - (i % 3) * 0.20, bz + 0.02); lf.scale.z = 0.6; lf.name = 'ascent-sq-right-balcony-ivy';
      }
    }

    // 最右端小石拱门（官方右楼右缘底层的白石拱门，内凹暗门洞；仅装饰凹龛，不阻断通行）
    {
      const AX = 19.28, AW = 1.10, SPR = 2.08, AR = AW / 2;
      // 左右白石门柱
      for (const sd of [-1, 1]) {
        const cx = AX + sd * (AR + 0.13);
        box(cx - 0.14, 0, RZ + 0.00, cx + 0.14, SPR + 0.10, RZ + 0.24, mStoneLight, 'ascent-sq-right-door-jamb');
        box(cx - 0.18, SPR - 0.06, RZ, cx + 0.18, SPR + 0.10, RZ + 0.30, mStoneLight, 'ascent-sq-right-door-capital');
        box(cx - 0.16, 0, RZ - 0.01, cx + 0.16, 0.34, RZ + 0.28, mStoneDark, 'ascent-sq-right-door-plinth');
      }
      // 门洞暗部（矩形 + 半圆）
      box(AX - AR, 0, RZ + 0.045, AX + AR, SPR, RZ + 0.075, mGlass, 'ascent-sq-right-door-glass');
      const cap = add(new THREE.Mesh(new THREE.CircleGeometry(AR, 20, 0, Math.PI), mGlass));
      cap.position.set(AX, SPR, RZ + 0.076); cap.name = 'ascent-sq-right-door-glass-cap';
      // 白石半圆拱圈 + 拱顶石
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(AR + 0.10, 0.115, 8, 22, Math.PI), mStoneLight));
      ring.position.set(AX, SPR, RZ + 0.14); ring.name = 'ascent-sq-right-arch-ring';
      box(AX - 0.10, SPR + AR + 0.04, RZ + 0.04, AX + 0.10, SPR + AR + 0.36, RZ + 0.26, mStoneLight, 'ascent-sq-right-arch-key');
      // 门内暖光小灯（暗示门厅）
      const warm = add(new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), std(0xd9a35e, { roughness: 0.8 })));
      warm.position.set(AX + 0.12, 1.25, RZ + 0.08); warm.name = 'ascent-sq-right-door-warm';
      // 门前两级石阶
      box(AX - 0.78, 0, RZ + 0.10, AX + 0.78, 0.15, RZ + 0.62, mStoneLight, 'ascent-sq-right-door-step');
    }

    // 墙面左侧爬藤（官方灰蓝楼左缘与金雀花枝，压低体量）
    ivyCluster(9.52, 4.4, RZ + 0.06, 9, 0.38, 5);
    ivyCluster(9.42, 1.5, RZ + 0.06, 6, 0.30, 6);
    // 墙脚花槽/藤架（右楼左缘底部）
    box(9.25, 0, RZ + 0.02, 10.02, 0.52, RZ + 0.34, std(0x7b6250, { roughness: 0.88 }), 'ascent-sq-right-planter');
    for (let i = 0; i < 5; i++) {
      const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), i % 2 ? mBushB : mBushA));
      b.position.set(9.34 + i * 0.14, 0.66 + (i % 2) * 0.06, RZ + 0.22); b.name = 'ascent-sq-right-plant';
    }

    // 蓝旗（官方右楼屋顶右上角的亮蓝旗，旗杆斜向上）
    {
      const poleA = new THREE.Vector3(18.70, BODY_TOP - 1.35, RZ + 0.30), poleB = new THREE.Vector3(19.70, BODY_TOP + 0.28, RZ + 0.82);
      const dir = poleB.clone().sub(poleA); const len = dir.length();
      const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, len, 8), mWoodDark));
      pole.position.copy(poleA.clone().add(poleB).multiplyScalar(0.5));
      pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      pole.name = 'ascent-sq-flag-pole';
      const fin = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), std(0xc8a652, { metalness: 0.65, roughness: 0.35 })));
      fin.position.copy(poleB); fin.name = 'ascent-sq-flag-finial';
      const flagTex = canvasTex(256, 160, (c, w, h) => {
        c.fillStyle = '#3f6fc4'; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(226,234,250,0.9)';
        c.beginPath(); c.moveTo(128, 30); c.lineTo(170, 78); c.lineTo(140, 78); c.lineTo(170, 124); c.lineTo(86, 124); c.lineTo(116, 78); c.lineTo(86, 78); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(30,56,110,0.45)'; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6);
      });
      const fm = new THREE.MeshStandardMaterial(flagTex ? { map: flagTex, roughness: 0.86, side: THREE.DoubleSide } : { color: 0x3f6fc4, roughness: 0.86, side: THREE.DoubleSide });
      const flag = add(new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.04, 6, 1), fm));
      flag.position.set(19.27, BODY_TOP - 0.38, RZ + 0.90); flag.rotation.y = -0.30; flag.rotation.z = -0.22; flag.castShadow = false; flag.name = 'ascent-sq-flag';
      const fold = add(new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.94, 4, 1), fm.clone()));
      fold.material.color = new THREE.Color(0x9db4e4); fold.material.transparent = true; fold.material.opacity = 0.30;
      fold.position.set(19.33, BODY_TOP - 0.42, RZ + 0.94); fold.rotation.y = -0.18; fold.rotation.z = -0.12; fold.name = 'ascent-sq-flag-fold';
      col(18.60, 20.10, BODY_TOP - 1.05, BODY_TOP + 0.25, RZ + 0.2, RZ + 1.2, 'ascent-sq-flag');
    }
  }

  // S16.58b：右楼横向压窄到官方比例（原宽 11.65m 超出视野，压到约 7.9m）并整体左移 0.45m，
  // 让木檐阳台/蓝旗/小石拱门完整落在画面右侧 90..99%，左缘紧贴中央石桥。
  {
    const RX_P = 9.15, RX_K = 0.678, RX_S = -0.55;
    for (let i = rightChildStart; i < out.children.length; i++) {
      const m = out.children[i];
      const p = m.position;
      const centeredAtOrigin = p.lengthSq() < 1e-10 && m.geometry && m.geometry.attributes && m.geometry.attributes.position;
      if (centeredAtOrigin) {
        const attr = m.geometry.attributes.position;
        for (let k = 0; k < attr.count; k++) attr.setX(k, RX_P + RX_K * (attr.getX(k) - RX_P) + RX_S);
        attr.needsUpdate = true;
        if (m.geometry.computeVertexNormals) m.geometry.computeVertexNormals();
        if (m.geometry.computeBoundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.computeBoundingSphere) m.geometry.computeBoundingSphere();
      } else {
        p.x = RX_P + RX_K * (p.x - RX_P) + RX_S;
        m.scale.x *= RX_K;
      }
    }
    if (colliders) for (let i = rightColStart; i < colliders.length; i++) {
      const c = colliders[i];
      c.minX = RX_P + RX_K * (c.minX - RX_P) + RX_S;
      c.maxX = RX_P + RX_K * (c.maxX - RX_P) + RX_S;
    }
    rotateCollected(THREE, out, colliders, rightChildStart, rightColStart, new THREE.Vector3(RX_P + RX_S, 0, 24.02), -0.56);
  }

  // ════════════════════════════════════════════════════════════
  // 4) 石拱天桥：连接中央主楼（x6.04）与右楼（x9.15），跨过两楼间巷道；
  //    S16.58 对照官方压缩体量：拱顶石栏改矮实心护墙，去掉高栏杆，避免视觉巨拱。
  // ════════════════════════════════════════════════════════════
  {
    const BX0 = 6.02, BX1 = 9.17, BW = BX1 - BX0, BZ0 = 21.55, BZ1 = 23.78, BD = BZ1 - BZ0;
    const SPRING = 5.15, R = BW / 2, DECK = SPRING + R + 0.12, TOP = DECK + 0.48;
    const outer = new THREE.Shape();
    outer.moveTo(0, TOP - 0.12);
    outer.lineTo(BW, TOP - 0.12);
    outer.lineTo(BW, SPRING);
    outer.absarc(BW / 2, SPRING, R, 0, Math.PI, false);
    outer.lineTo(0, TOP - 0.12);
    outer.closePath();
    const ag = new THREE.ExtrudeGeometry(outer, { depth: BD, bevelEnabled: false, curveSegments: 24 });
    const bridge = add(new THREE.Mesh(ag, mStone));
    bridge.position.set(BX0, 0, BZ0); bridge.name = 'ascent-sq-bridge';
    // 桥面压顶 + 矮实心护墙
    box(BX0 - 0.06, TOP - 0.14, BZ0 - 0.05, BX1 + 0.06, TOP, BZ1 + 0.08, mStoneLight, 'ascent-sq-bridge-deck-cap');
    box(BX0 + 0.05, TOP, BZ1 - 0.22, BX1 - 0.05, TOP + 0.10, BZ1 + 0.04, mStoneLight, 'ascent-sq-bridge-parapet');
    // 拱圈装饰环（正面 +Z，与拱洞同心，收细）
    const bring = add(new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.085, 6, 24, Math.PI), mStoneLight));
    bring.position.set((BX0 + BX1) / 2, SPRING, BZ1 + 0.02); bring.name = 'ascent-sq-bridge-ring';
    // 桥体高位碰撞（仅桥面/拱肩；桥下净空为通道）
    col(BX0, BX1, DECK - 0.35, TOP + 0.12, BZ0, BZ1 + 0.06, 'ascent-sq-bridge');
    col(BX0, BX0 + 0.42, SPRING, DECK, BZ0, BZ1, 'ascent-sq-bridge');
    col(BX1 - 0.42, BX1, SPRING, DECK, BZ0, BZ1, 'ascent-sq-bridge');
  }

  // 5) 远景柏树（官方桥后/右楼后深绿尖塔柏）+ 右楼侧小巷暖光
  {
    const cypMat = std(0x2f4a2d, { roughness: 0.96 });
    const cypDark = std(0x243a24, { roughness: 0.96 });
    const cypress = (cx, cz, h, r) => {
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const m = add(new THREE.Mesh(new THREE.ConeGeometry(r * (1 - t * 0.62), h * 0.36, 8), i % 2 ? cypDark : cypMat));
        m.position.set(cx, 1.0 + t * h * 0.68 + h * 0.14, cz); m.name = 'ascent-sq-cypress';
      }
    };
    // 拱桥后方：官方可见一段浅粉灰泥矮墙 + 黑色铁艺围栏 + 柏树，挡住旧地图露出的土黄房屋
    box(9.65, 0, 16.92, 14.3, 2.55, 17.22, std(0xc7bdc5, { roughness: 0.95 }), 'ascent-sq-back-wall');
    box(9.60, 2.50, 16.86, 14.35, 2.66, 17.28, mStoneLight, 'ascent-sq-back-wall-cap');
    col(9.65, 14.3, 0, 2.7, 16.92, 17.22, 'ascent-sq-back-wall');
    for (let i = 0; i < 16; i++) {
      const fx = 9.82 + i * 0.27;
      box(fx - 0.025, 2.66, 17.03, fx + 0.025, 3.55, 17.095, mIron, 'ascent-sq-back-fence');
    }
    box(9.65, 3.50, 16.99, 14.2, 3.60, 17.14, mIron, 'ascent-sq-back-fence-rail');
    box(9.65, 2.92, 17.01, 14.2, 2.99, 17.12, mIron, 'ascent-sq-back-fence-mid');
    cypress(9.75, 18.05, 4.9, 0.62);
    cypress(11.25, 18.35, 5.6, 0.70);
    cypress(12.65, 18.25, 4.2, 0.54);
    col(9.45, 10.05, 0, 4.9, 17.75, 18.35, 'ascent-sq-back-cypress');
    col(10.95, 11.55, 0, 5.6, 18.05, 18.65, 'ascent-sq-back-cypress');
    cypress(7.55, 16.8, 8.6, 0.95);
    cypress(16.9, 17.4, 9.2, 1.05);
    cypress(17.8, 18.2, 7.8, 0.85);
  }

  // 广场暖色补光：官方出生点广场有暖粉石砖与暖色墙面反光，压掉暗部冷灰
  {
    const warm = new THREE.PointLight(0xffc79c, 2.4, 42, 1.35);
    warm.position.set(0.5, 6.5, 33.0); warm.name = 'ascent-sq-warm-fill'; out.add(warm);
    // 广场正面无阴影暖补光：官方出生点广场石砖与右楼立面处在柔和暖反光里，不是冷灰死影
    const fill = new THREE.DirectionalLight(0xffe9d6, 1.45);
    fill.position.set(-2, 14, 40); fill.target.position.set(0, 1, 28);
    fill.name = 'ascent-sq-front-fill'; out.add(fill); out.add(fill.target);
  }
  return out;
}
