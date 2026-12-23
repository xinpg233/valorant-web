// S1 验证场景：三渲二 + 描边 + 阴影 + Bloom 的测试舞台
// 含一个几何体拼成的「方块人」（捷风配色）与若干色块，用于验证管线观感。
import * as THREE from 'three';
import { toonMesh, toon } from './toon.js?v=65909318';

function box(w, h, d, color, outline = 0.05) {
  const g = new THREE.BoxGeometry(w, h, d);
  return toonMesh(g, color, { outline });
}

/** 方块人：头 / 躯干 / 四肢 / 发型色块 / 标志道具（捷风：白蓝发髻 + 青灰背心 + 飞刀） */
export function buildBlockyAgent() {
  const g = new THREE.Group();
  g.name = 'blocky-agent';

  const SKIN = 0xe9c7a9, HAIR = 0xeef2f7, TOP = 0x2c9aa0, DARK = 0x1e2a36, ACCENT = 0x7fd6d8, BLADE = 0xdfe9f2;

  // 腿
  const legL = box(0.24, 0.72, 0.26, DARK); legL.position.set(-0.15, 0.36, 0);
  const legR = box(0.24, 0.72, 0.26, DARK); legR.position.set(0.15, 0.36, 0);
  // 躯干
  const torso = box(0.56, 0.62, 0.32, TOP); torso.position.set(0, 1.03, 0);
  // 胸口点缀
  const chest = box(0.30, 0.20, 0.34, ACCENT, 0); chest.position.set(0, 1.12, 0);
  // 手臂
  const armL = box(0.16, 0.60, 0.18, SKIN); armL.position.set(-0.40, 1.02, 0);
  const armR = box(0.16, 0.60, 0.18, SKIN); armR.position.set(0.40, 1.02, 0);
  // 头
  const head = box(0.36, 0.36, 0.34, SKIN); head.position.set(0, 1.60, 0);
  // 头发（顶部 + 发髻）
  const hair = box(0.40, 0.14, 0.38, HAIR); hair.position.set(0, 1.80, -0.01);
  const bun = box(0.22, 0.16, 0.22, HAIR); bun.position.set(0, 1.92, -0.10);
  // 眼睛（两个小黑块）
  const eyeL = box(0.045, 0.06, 0.02, 0x222833, 0); eyeL.position.set(-0.075, 1.62, 0.172);
  const eyeR = box(0.045, 0.06, 0.02, 0x222833, 0); eyeR.position.set(0.075, 1.62, 0.172);
  // 飞刀（右手旁的小刃）
  const blade = box(0.05, 0.42, 0.03, BLADE, 0.012); blade.position.set(0.52, 1.18, 0.06); blade.rotation.z = -0.35;

  g.add(legL, legR, torso, chest, armL, armR, head, hair, bun, eyeL, eyeR, blade);
  return g;
}

/** 搭测试舞台：底座 + 色块堆 + 方块人 + 灯光 */
export function buildDemoScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc6dc);
  scene.fog = new THREE.Fog(0x8fc6dc, 34, 80);

  // 灯光
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x5f6f58, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1cf, 2.0);
  sun.position.set(9, 14, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 50;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // 底座（方形微缩底座感）
  const base = toonMesh(new THREE.BoxGeometry(20, 0.5, 20), 0xd9cfb8, { outline: 0.06, outlineColor: 0x3a3428 });
  base.position.y = -0.25;
  scene.add(base);

  // 底座侧边一条「混凝土」色带
  const trim = toonMesh(new THREE.BoxGeometry(20.2, 0.12, 20.2), 0x9aa0a6, { outline: 0 });
  trim.position.y = -0.46; scene.add(trim);

  // 色块堆（占位建筑）
  const blocks = [
    [3.2, 2.6, 3.0, 0xd9d2c3, -5.2, 1.3, -3.5],
    [2.2, 1.6, 2.4, 0xb9c7b0, -5.6, 0.8, -0.2],
    [1.6, 3.6, 1.6, 0xc9b79a, 5.5, 1.8, -5.2],
    [2.4, 1.1, 2.4, 0xd77a52, 4.6, 0.55, 1.2],
    [1.2, 0.9, 1.2, 0x5f8f7a, -1.8, 0.45, -4.6],
  ];
  for (const [w, h, d, c, x, y, z] of blocks) {
    const m = box(w, h, d, c, 0.03);
    m.position.set(x, y, z);
    scene.add(m);
  }

  // 方块人
  const agent = buildBlockyAgent();
  agent.position.set(0, 0.0, 1.5);
  agent.rotation.y = 0.25;
  agent.scale.setScalar(1.15);
  scene.add(agent);

  // 一点亮色小球（测 Bloom）
  const orbGeo = new THREE.SphereGeometry(0.16, 16, 12);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffd469 });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.set(-1.8, 2.6, 0.8);
  scene.add(orb);

  return { scene, sun, agent };
}