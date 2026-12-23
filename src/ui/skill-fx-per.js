// S16 逐技能独立特效：120 个技能各有自己的特效模型构造（不再按 14 家族共用）。
// 由 scenes/botmatch.js 的 makeSkillFx(ef) 在 ef.fx 命中时调用：
//   buildPerSkillFx(ef, group, mats, matFn) -> true(已建) / false(回退旧 switch)
// 约定：所有 mesh 直接加入 group（botmatch 的淡出循环只遍历 group.children）；材质经 matFn 创建
//       （自带 userData.baseOpacity，随 remaining 淡出）；K.ef 为效果记录，K.r 为 radius。
import * as THREE from 'three';

function makeKit(g, mats, matFn, ef) {
  const put = (mesh, color, o = {}) => {
    const m = matFn(color, { basic: o.basic !== false, opacity: o.opacity ?? 0.55, double: o.double, additive: o.additive });
    mesh.material = m; mats.push(m); g.add(mesh);
    if (o.x !== undefined || o.y !== undefined || o.z !== undefined) mesh.position.set(o.x || 0, o.y || 0, o.z || 0);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) mesh.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    return mesh;
  };
  const K = {
    ef, r: ef.radius || 3,
    mat: (color, o) => {
      const m = matFn(color, o || {});
      if (!m.userData) m.userData = {};
      if (m.userData.baseOpacity == null) m.userData.baseOpacity = m.opacity;
      return m;
    },
    sphere: (rad, color, o = {}) => put(new THREE.Mesh(new THREE.SphereGeometry(rad, o.ws || 16, o.hs || 12)), color, o),
    ring: (rad, tube, color, o = {}) => put(new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 6, o.seg || 32)), color, { rx: Math.PI / 2, ...o }),
    cyl: (rt, rb, h, color, o = {}) => put(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg || 20, 1, !!o.open)), color, o),
    box: (w, h, d, color, o = {}) => put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d)), color, o),
    cone: (rad, h, color, o = {}) => put(new THREE.Mesh(new THREE.ConeGeometry(rad, h, o.seg || 14)), color, o),
    plane: (w, h, color, o = {}) => put(new THREE.Mesh(new THREE.PlaneGeometry(w, h)), color, { double: true, ...o }),
    // S16.69：不再动态创建真实 PointLight（会改变点光源数量→全部材质重编译着色器导致卡死），
    // 改为灯位占位对象，由 botmatch 的固定 2 盏特效灯池每帧取最近的灯位渲染。
    light: (color, intensity, dist, o = {}) => {
      const l = new THREE.Object3D();
      l.userData.fxLight = { color, intensity, distance: dist, decay: 2 };
      if (o.x !== undefined || o.y !== undefined || o.z !== undefined) l.position.set(o.x || 0, o.y || 0, o.z || 0);
      g.add(l); return l;
    },
    spin: (v) => { g.userData.spin = v; },
    flicker: () => { g.userData.flicker = true; },
    tick: (fn) => { g.userData.tick = fn; },
  };
  return K;
}

export const PER_SKILL_FX = {
  // ───────────── 捷风 Jett ─────────────
  'jett.c': (K) => { // 瞬云：青白气旋烟团 + 多层云瓣 + 风环（S16.28 降低玻璃球感，改为多团叠加）
    K.sphere(K.r * 0.62, 0xd7eef5, { x: -0.9, y: 0.95, z: 0.4, sy: 0.8, opacity: 0.2 });
    K.sphere(K.r * 0.55, 0xe7f8fc, { x: 0.95, y: 0.85, z: -0.35, sy: 0.78, opacity: 0.18 });
    K.sphere(K.r * 0.52, 0xc8eef6, { x: 0.2, y: 1.3, z: 0.75, sy: 0.8, opacity: 0.16 });
    K.sphere(K.r * 0.5, 0x9fe4f0, { y: 0.5, x: 0, z: 0, sy: 0.55, opacity: 0.1, additive: true });
    K.ring(K.r * 0.82, 0.045, 0xaef0ff, { y: 0.28, additive: true, opacity: 0.45 });
    K.ring(K.r * 0.56, 0.035, 0xe8fbff, { y: 1.15, additive: true, opacity: 0.3 });
    K.spin(1.4);
  },
  'jett.q': (K) => { // 凌空：脚下卷起的上升气流柱
    K.cyl(0.28, 0.72, 2.2, 0xbfe9f5, { y: 1.1, open: true, opacity: 0.35 });
    K.ring(0.5, 0.045, 0xe8fbff, { y: 0.15, additive: true, opacity: 0.85 });
    K.ring(0.38, 0.04, 0xcff4ff, { y: 1.2, additive: true, opacity: 0.7 });
    K.ring(0.26, 0.035, 0xe8fbff, { y: 2.1, additive: true, opacity: 0.5 });
    K.flicker(); K.spin(2.4);
  },
  'jett.e': (K) => { // 逐风：冲刺留下的长条风尾
    K.box(0.5, 0.12, 4.4, 0xbfe9f5, { y: 1.0, opacity: 0.5, additive: true, double: true });
    K.box(0.16, 0.06, 4.8, 0xffffff, { y: 1.15, opacity: 0.65, additive: true, double: true });
    K.ring(0.42, 0.04, 0xaef0ff, { y: 1.0, additive: true, opacity: 0.7 });
  },
  'jett.x': (K) => { // 飓刃：5 把飞刃扇形排开
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.22;
      K.box(0.05, 0.34, 1.3, i % 2 ? 0xbfe9f5 : 0xe8fbff, { x: Math.sin(a) * 1.4, y: 1.3, z: Math.cos(a) * 0.8, ry: a, additive: true, opacity: 0.8 });
    }
    K.ring(0.9, 0.04, 0xaef0ff, { y: 1.3, opacity: 0.55, additive: true });
  },

  // ───────────── 不死鸟 Phoenix ─────────────
  'phoenix.c': (K) => { // 火冒三丈：沿墙脊跳动的火舌
    const L = K.ef.length || 10;
    K.box(L, 0.5, 0.3, 0xff7a22, { y: 0.3, opacity: 0.5, additive: true, double: true });
    for (let i = 0; i < 9; i++) K.cone(0.26, 0.95 + (i % 3) * 0.2, i % 2 ? 0xffc15a : 0xff5a1a, { x: -L / 2 + 0.5 + i * (L - 1) / 8, y: 0.42, opacity: 0.55, additive: true, ry: i * 0.7 });
    K.flicker(); K.light(0xff7a22, 2.6, 12, { y: 1.0 });
  },
  'phoenix.q': (K) => { // 火热手感：地面的火焰旋涡
    K.cyl(K.r, K.r, 0.06, 0xff7a22, { y: 0.05, opacity: 0.3 });
    K.ring(K.r, 0.1, 0xffb14a, { y: 0.08, additive: true, opacity: 0.8 });
    for (let i = 0; i < 6; i++) K.cone(0.3, 1.0, 0xffc15a, { x: Math.cos(i * 1.05) * K.r * 0.55, y: 0.5, z: Math.sin(i * 1.05) * K.r * 0.55, opacity: 0.45, additive: true });
    K.flicker(); K.spin(0.9); K.light(0xff8a2a, 2.4, 12, { y: 1.0 });
  },
  'phoenix.e': (K) => { // 闪光曲球：带弧光尾迹的亮球
    K.sphere(1.8, 0xffe8a8, { y: 1.6, opacity: 0.85, additive: true });
    K.ring(1.1, 0.07, 0xffc15a, { y: 1.6, additive: true, opacity: 0.9 });
    K.ring(1.8, 0.05, 0xff7a22, { y: 1.2, additive: true, opacity: 0.6 });
    K.light(0xffd890, 5.0, 24, { y: 1.6 });
  },
  'phoenix.x': (K) => { // 再火一回：从地面升起的凤凰火柱
    K.cyl(0.55, 0.9, 3.2, 0xff9a3a, { y: 1.6, open: true, opacity: 0.42, additive: true });
    for (let i = 0; i < 5; i++) K.cone(0.28, 1.1, 0xffd08a, { x: Math.cos(i * 1.25) * 0.7, y: 0.8 + (i % 2) * 0.5, z: Math.sin(i * 1.25) * 0.7, opacity: 0.6, additive: true });
    K.ring(1.1, 0.08, 0xffe0a0, { y: 0.1, additive: true, opacity: 0.9 });
    K.light(0xff9a3a, 3.4, 16, { y: 1.6 }); K.flicker();
  },

  // ───────────── 雷兹 Raze ─────────────
  'raze.c': (K) => { // 花车巡游：Boom Bot 小车车体 + 轮子 + 警示灯
    K.box(0.5, 0.3, 0.62, 0x3a3f44, { y: 0.22, basic: false, roughness: 0.5, metalness: 0.5, opacity: 0.95 });
    K.cyl(0.1, 0.1, 0.08, 0x1a1d20, { x: 0.28, y: 0.1, z: 0.18, rz: Math.PI / 2 });
    K.cyl(0.1, 0.1, 0.08, 0x1a1d20, { x: 0.28, y: 0.1, z: -0.18, rz: Math.PI / 2 });
    K.sphere(0.07, 0xff5a2a, { y: 0.44, additive: true, opacity: 0.95 });
    K.light(0xff5a2a, 1.4, 6, { y: 0.5 });
    K.tick((o, k) => { o.position.x = Math.sin(k * 6) * 0.0; });
  },
  'raze.q': (K) => { // 惊喜翻腾：脚下炸开的圆形冲击波
    K.ring(1.0, 0.08, 0xffb14a, { y: 0.12, additive: true, opacity: 0.85 });
    K.ring(1.9, 0.06, 0xff6a2a, { y: 0.1, additive: true, opacity: 0.6 });
    K.sphere(0.9, 0xffd28a, { y: 0.5, opacity: 0.55, additive: true });
    K.light(0xff9a3a, 2.8, 12, { y: 0.6 });
    K.tick((o, k) => { o.scale.setScalar(0.6 + k * 0.8); });
  },
  'raze.e': (K) => { // 彩雷飞溅：主雷 + 四枚子雷小爆点
    K.sphere(1.5, 0xffb14a, { y: 1.0, opacity: 0.6, additive: true });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      K.sphere(0.38, 0xffe0a0, { x: Math.cos(a) * K.r * 0.62, y: 0.45, z: Math.sin(a) * K.r * 0.62, opacity: 0.75, additive: true });
    }
    K.ring(K.r, 0.08, 0xff6a2a, { y: 0.1, additive: true, opacity: 0.7 });
    K.light(0xffa04a, 3.0, 14, { y: 1.0 });
  },
  'raze.x': (K) => { // 晚安焰火：大范围火箭爆炸球 + 双层火环
    K.sphere(K.r * 0.55, 0xffc15a, { y: 1.2, opacity: 0.6, additive: true });
    K.sphere(K.r * 0.32, 0xfff0c0, { y: 1.2, opacity: 0.8, additive: true });
    K.ring(K.r * 0.9, 0.14, 0xff6a2a, { y: 0.14, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.55, 0.1, 0xffd08a, { y: 0.2, additive: true, opacity: 0.7 });
    K.light(0xff9a3a, 5.0, 24, { y: 1.6 });
  },

  // ───────────── 芮娜 Reyna ─────────────
  'reyna.c': (K) => { // 睥睨：悬浮的暗紫窥视之眼
    K.sphere(0.42, 0xa64bd8, { y: 1.5, opacity: 0.85, additive: true });
    K.ring(0.62, 0.05, 0xd18cff, { y: 1.5, additive: true, opacity: 0.8 });
    K.ring(1.2, 0.04, 0x7a2fc0, { y: 1.5, opacity: 0.5, additive: true });
    K.light(0xa64bd8, 3.0, 16, { y: 1.5 });
  },
  'reyna.q': (K) => { // 噬尽：向自身汇聚的紫色魂流
    K.cyl(0.5, 0.95, 2.2, 0xa64bd8, { y: 1.1, open: true, opacity: 0.34, additive: true });
    K.ring(0.8, 0.06, 0xd18cff, { y: 0.12, additive: true, opacity: 0.85 });
    K.sphere(0.3, 0xff9ad8, { y: 1.2, opacity: 0.75, additive: true });
    K.light(0xa64bd8, 2.0, 10, { y: 1.2 }); K.flicker();
  },
  'reyna.e': (K) => { // 逐散：一截暗紫残影
    K.box(0.42, 1.3, 0.5, 0x7a2fc0, { y: 0.9, opacity: 0.45, additive: true });
    K.ring(0.5, 0.05, 0xd18cff, { y: 0.9, additive: true, opacity: 0.6 });
  },
  'reyna.x': (K) => { // 女皇旨令：背后的紫金皇冠光环
    K.ring(1.1, 0.08, 0xd18cff, { y: 1.35, additive: true, opacity: 0.85 });
    K.cyl(0.9, 0.9, 2.4, 0xa64bd8, { y: 1.2, open: true, opacity: 0.25, additive: true });
    for (let i = 0; i < 5; i++) K.cone(0.1, 0.45, 0xffd08a, { x: Math.cos(i * 1.256) * 0.85, y: 1.9, z: Math.sin(i * 1.256) * 0.85, additive: true, opacity: 0.8 });
    K.light(0xc07ae8, 2.6, 12, { y: 1.4 }); K.spin(0.8);
  },

  // ───────────── 夜露 Yoru ─────────────
  'yoru.c': (K) => { // 出其不意：半透明的蓝色假身轮廓
    K.box(0.42, 1.25, 0.3, 0x2f6bff, { y: 0.85, opacity: 0.3, additive: true });
    K.ring(0.35, 0.04, 0x7ea8ff, { y: 1.55, opacity: 0.5, additive: true });
    K.ring(0.5, 0.04, 0x2f6bff, { y: 0.1, opacity: 0.5, additive: true });
    K.flicker();
  },
  'yoru.q': (K) => { // 攻其不备：蓝白裂隙闪光
    K.sphere(1.6, 0x9fc4ff, { y: 1.5, opacity: 0.8, additive: true });
    K.ring(1.3, 0.06, 0x2f6bff, { y: 1.5, opacity: 0.8, additive: true });
    K.box(0.08, 1.8, 0.08, 0xdfeaff, { y: 1.4, opacity: 0.9, additive: true });
    K.light(0x7ea8ff, 4.5, 20, { y: 1.5 });
  },
  'yoru.e': (K) => { // 不请自来：地面上的蓝色裂隙门
    K.ring(0.8, 0.07, 0x2f6bff, { y: 0.1, additive: true, opacity: 0.85 });
    K.box(0.07, 1.9, 0.07, 0x7ea8ff, { y: 1.0, additive: true, opacity: 0.8 });
    K.box(0.07, 1.9, 0.07, 0x7ea8ff, { x: 0.55, y: 1.0, additive: true, opacity: 0.6 });
    K.box(0.07, 1.9, 0.07, 0x7ea8ff, { x: -0.55, y: 1.0, additive: true, opacity: 0.6 });
    K.sphere(0.35, 0x9fc4ff, { y: 0.9, opacity: 0.6, additive: true });
  },
  'yoru.x': (K) => { // 神鬼不觉：缠绕周身的蓝色面具裂隙
    K.ring(0.75, 0.06, 0x2f6bff, { y: 1.3, opacity: 0.7, additive: true });
    K.ring(0.95, 0.04, 0x9fc4ff, { y: 1.0, rx: 0.5, opacity: 0.6, additive: true });
    K.sphere(0.5, 0x2f6bff, { y: 1.55, opacity: 0.25, additive: true });
    K.flicker(); K.spin(1.2);
  },

  // ───────────── 霓虹 Neon ─────────────
  'neon.c': (K) => { // 高速通道：一条明亮的电蓝跑道
    const L = K.ef.length || 12;
    K.box(0.16, 0.05, L, 0x2fd8ff, { y: 0.06, additive: true, opacity: 0.85, double: true });
    K.box(0.5, 0.04, L, 0x9fe8ff, { y: 0.05, additive: true, opacity: 0.4, double: true });
    K.tick((o, k) => { o.position.y = 0.06 + Math.sin(k * 18) * 0.02; });
    K.flicker();
  },
  'neon.q': (K) => { // 闪电弹球：噼啪作响的电弧球
    K.sphere(0.42, 0x9fe8ff, { y: 0.5, opacity: 0.9, additive: true });
    for (let i = 0; i < 4; i++) K.box(0.04, 0.04, 1.1, 0x2fd8ff, { x: Math.cos(i * 1.57) * 0.7, y: 0.5, z: Math.sin(i * 1.57) * 0.7, ry: i * 1.57, additive: true, opacity: 0.8 });
    K.ring(K.r * 0.7, 0.05, 0x2fd8ff, { y: 0.12, additive: true, opacity: 0.65 });
    K.light(0x2fd8ff, 3.0, 14, { y: 0.6 }); K.flicker();
  },
  'neon.e': (K) => { // 充能疾驰：脚下电弧光环
    K.ring(0.62, 0.06, 0x2fd8ff, { y: 0.1, additive: true, opacity: 0.85 });
    K.ring(0.9, 0.04, 0x9fe8ff, { y: 0.18, additive: true, opacity: 0.55 });
    K.box(0.05, 0.05, 1.2, 0x9fe8ff, { y: 1.0, additive: true, opacity: 0.6, double: true });
    K.flicker();
  },
  'neon.x': (K) => { // 超限暴走：周身的蓝色闪电光束
    K.cyl(0.7, 0.9, 2.4, 0x2fd8ff, { y: 1.2, open: true, opacity: 0.28, additive: true });
    for (let i = 0; i < 4; i++) K.box(0.06, 0.06, 1.5, 0x9fe8ff, { x: Math.cos(i * 1.57) * 0.5, y: 1.1, z: Math.sin(i * 1.57) * 0.5, ry: i * 0.8 + 0.4, additive: true, opacity: 0.85 });
    K.ring(0.85, 0.06, 0x2fd8ff, { y: 0.12, additive: true, opacity: 0.85 });
    K.light(0x2fd8ff, 3.2, 14, { y: 1.2 }); K.flicker(); K.spin(2.0);
  },

  // ───────────── 壹决 Iso ─────────────
  'iso.c': (K) => { // 绝对屏障：紫色菱形晶面能量墙
    const L = K.ef.length || 6;
    K.box(L, 2.2, 0.16, 0xb48cff, { y: 1.1, opacity: 0.32, additive: true, double: true });
    for (let i = 0; i < 4; i++) K.box(0.06, 2.2, 0.2, 0xe6d8ff, { x: -L / 2 + 0.4 + i * (L - 0.8) / 3, y: 1.1, opacity: 0.7, additive: true });
    K.box(L, 0.07, 0.24, 0xe6d8ff, { y: 2.2, additive: true, opacity: 0.8 });
    K.flicker();
  },
  'iso.q': (K) => { // 稳态剥离：一束紫色削弱射线
    K.cyl(0.02, 0.14, 4.4, 0xb48cff, { y: 1.2, rx: Math.PI / 2, opacity: 0.65, additive: true });
    K.ring(0.5, 0.05, 0xe6d8ff, { y: 1.2, additive: true, opacity: 0.8 });
    K.light(0xb48cff, 2.4, 12, { y: 1.2 });
  },
  'iso.e': (K) => { // 战斗心流：环绕躯干的淡紫晶盾
    K.cyl(0.62, 0.72, 2.0, 0xb48cff, { y: 1.05, open: true, opacity: 0.28, additive: true });
    K.ring(0.66, 0.05, 0xe6d8ff, { y: 1.2, additive: true, opacity: 0.8 });
    K.box(0.5, 0.5, 0.06, 0xd8c8ff, { y: 1.25, ry: 0.78, additive: true, opacity: 0.55 });
    K.spin(1.2);
  },
  'iso.x': (K) => { // 决斗通牒：紫色竞技场围栏
    K.cyl(K.r, K.r, 2.4, 0xb48cff, { y: 1.2, open: true, opacity: 0.22, additive: true, double: true });
    K.ring(K.r, 0.09, 0xe6d8ff, { y: 0.14, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.6, 0.05, 0xb48cff, { y: 0.1, additive: true, opacity: 0.6 });
    for (let i = 0; i < 6; i++) K.box(0.07, 2.4, 0.07, 0xd8c8ff, { x: Math.cos(i * 1.047) * K.r, y: 1.2, z: Math.sin(i * 1.047) * K.r, additive: true, opacity: 0.65 });
    K.spin(0.4); K.light(0xb48cff, 2.4, 14, { y: 1.2 });
  },

  // ───────────── 幻棱 Waylay ─────────────
  'waylay.c': (K) => { // 光棱闪爆：折光棱镜碎晶
    K.cyl(K.r, K.r, 0.05, 0x9fe8ff, { y: 0.04, opacity: 0.25 });
    K.ring(K.r, 0.08, 0xffe08a, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) K.box(0.14, 0.5, 0.14, 0xffe08a, { x: Math.cos(i * 1.256) * K.r * 0.5, y: 0.55, z: Math.sin(i * 1.256) * K.r * 0.5, rx: 0.5, rz: i, additive: true, opacity: 0.7 });
    K.light(0xffe08a, 2.2, 12, { y: 0.5 });
  },
  'waylay.q': (K) => { // 光速飞跃：金色光带
    K.box(0.45, 0.1, 4.2, 0xffe08a, { y: 1.0, opacity: 0.55, additive: true, double: true });
    K.box(0.12, 0.05, 4.6, 0xffffff, { y: 1.12, opacity: 0.7, additive: true, double: true });
    K.ring(0.4, 0.04, 0xfff0b0, { y: 1.0, additive: true, opacity: 0.7 });
  },
  'waylay.e': (K) => { // 溯流回光：光之信标菱形
    K.box(0.3, 0.3, 0.3, 0xffe08a, { y: 1.4, rx: Math.PI / 4, ry: Math.PI / 4, additive: true, opacity: 0.8 });
    K.ring(0.5, 0.05, 0xfff0b0, { y: 1.4, additive: true, opacity: 0.7 });
    K.cyl(0.34, 0.34, 2.6, 0xffe08a, { y: 1.3, open: true, opacity: 0.2, additive: true });
    K.spin(1.6);
  },
  'waylay.x': (K) => { // 时光修罗场：折光之环与时之刻度
    K.cyl(K.r, K.r, 0.06, 0xffe08a, { y: 0.04, opacity: 0.2 });
    K.ring(K.r, 0.08, 0xffe08a, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(K.r * 0.66, 0.06, 0x9fe8ff, { y: 0.14, additive: true, opacity: 0.65 });
    for (let i = 0; i < 12; i++) K.box(0.05, 0.3, 0.05, 0xfff0b0, { x: Math.cos(i * 0.5236) * K.r * 0.86, y: 0.3, z: Math.sin(i * 0.5236) * K.r * 0.86, additive: true, opacity: 0.6 });
    K.spin(0.5); K.light(0xffe08a, 2.4, 14, { y: 0.6 });
  },

  // ───────────── 遐思 Hush ─────────────
  'hush.c': (K) => { // 身随念动：淡紫念力轨迹
    K.box(0.4, 0.1, 4.0, 0xb388ff, { y: 1.0, opacity: 0.45, additive: true, double: true });
    K.ring(0.5, 0.04, 0xd8c0ff, { y: 0.2, additive: true, opacity: 0.7 });
    K.sphere(0.22, 0xd8c0ff, { y: 1.1, opacity: 0.8, additive: true });
  },
  'hush.q': (K) => { // 灵光一念：一颗放光的念力珠
    K.sphere(1.5, 0xd8c0ff, { y: 1.6, opacity: 0.75, additive: true });
    K.ring(1.0, 0.05, 0xb388ff, { y: 1.6, additive: true, opacity: 0.8 });
    K.light(0xb388ff, 4.0, 20, { y: 1.6 });
  },
  'hush.e': (K) => { // 念落星移：向中心收束的向心光环
    K.cyl(K.r, K.r, 0.05, 0xb388ff, { y: 0.04, opacity: 0.22 });
    K.ring(K.r, 0.08, 0xd8c0ff, { y: 0.1, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.5, 0.06, 0xb388ff, { y: 0.16, additive: true, opacity: 0.7 });
    K.sphere(0.4, 0xd8c0ff, { y: 1.0, opacity: 0.45, additive: true });
    K.spin(-1.0);
  },
  'hush.x': (K) => { // 万念皆空：盘旋上升的念力柱
    K.cyl(0.7, 1.1, 3.4, 0xb388ff, { y: 1.7, open: true, opacity: 0.24, additive: true });
    K.ring(0.9, 0.05, 0xd8c0ff, { y: 0.4, additive: true, opacity: 0.7 });
    K.ring(0.6, 0.05, 0xd8c0ff, { y: 1.8, additive: true, opacity: 0.6 });
    K.sphere(0.3, 0xf0e8ff, { y: 2.9, opacity: 0.65, additive: true });
    K.spin(0.7); K.light(0xb388ff, 2.0, 12, { y: 2.0 });
  },

  // ───────────── 猎枭 Sova ─────────────
  'sova.c': (K) => { // 枭型无人机：小型无人机机身 + 双旋翼 + 蓝色扫描眼
    K.box(0.46, 0.2, 0.5, 0x3a4452, { y: 1.4, basic: false, roughness: 0.45, metalness: 0.6, opacity: 0.95 });
    K.ring(0.24, 0.025, 0x9fc4ff, { x: 0.32, y: 1.56, additive: true, opacity: 0.8 });
    K.ring(0.24, 0.025, 0x9fc4ff, { x: -0.32, y: 1.56, additive: true, opacity: 0.8 });
    K.sphere(0.08, 0x4aa8ff, { y: 1.36, z: 0.26, additive: true, opacity: 0.95 });
    K.light(0x4aa8ff, 1.4, 6, { y: 1.4 });
  },
  'sova.q': (K) => { // 雷击箭：一道垂直落下的蓝白雷束
    K.cyl(0.03, 0.22, 5.5, 0x9fd0ff, { y: 2.7, opacity: 0.7, additive: true });
    K.sphere(K.r * 0.6, 0x4aa8ff, { y: 0.5, opacity: 0.6, additive: true });
    K.ring(K.r, 0.07, 0xd0e8ff, { y: 0.1, additive: true, opacity: 0.85 });
    K.light(0x6ab8ff, 3.4, 16, { y: 1.0 });
  },
  'sova.e': (K) => { // 寻敌箭：地面的声呐扫描环（三圈脉冲）
    K.cyl(K.r, K.r, 0.05, 0x4aa8ff, { y: 0.05, opacity: 0.14 });
    K.ring(K.r, 0.07, 0x9fd0ff, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(K.r * 0.66, 0.05, 0x4aa8ff, { y: 0.14, additive: true, opacity: 0.6 });
    K.ring(K.r * 0.33, 0.05, 0xd0e8ff, { y: 0.18, additive: true, opacity: 0.7 });
    K.tick((o, k) => { o.scale.set(0.7 + k * 0.4, 1, 0.7 + k * 0.4); });
  },
  'sova.x': (K) => { // 狂猎之怒：三束贯穿的蓝白能量箭
    for (let i = 0; i < 3; i++) K.box(0.12, 0.12, 14, i % 2 ? 0xd0e8ff : 0x4aa8ff, { x: (i - 1) * 0.5, y: 1.5, additive: true, opacity: 0.8 });
    K.ring(1.0, 0.06, 0x9fd0ff, { y: 1.5, additive: true, opacity: 0.7 });
    K.light(0x6ab8ff, 4.0, 20, { y: 1.5 });
  },

  // ───────────── 铁臂 Breach ─────────────
  'breach.c': (K) => { // 剧震余波：地面向前推进的震波带
    const L = K.ef.length || 12;
    for (let i = 0; i < 6; i++) K.ring(0.5, 0.06, 0xff8a3a, { x: 0, y: 0.12, z: -L / 2 + 1 + i * (L - 2) / 5, additive: true, opacity: 0.7 });
    K.box(0.8, 0.06, L, 0xff8a3a, { y: 0.06, opacity: 0.3, additive: true, double: true });
    K.flicker();
  },
  'breach.q': (K) => { // 闪点爆破：扇形三连闪光
    K.sphere(1.7, 0xfff0b8, { y: 1.4, opacity: 0.85, additive: true });
    for (let i = 0; i < 3; i++) K.ring(1.0 + i * 0.4, 0.05, 0xffc15a, { y: 1.4, additive: true, opacity: 0.7 });
    K.light(0xffe0a0, 4.2, 20, { y: 1.4 });
  },
  'breach.e': (K) => { // 山崩地陷：地面炸开的橙色震波
    K.cyl(K.r, K.r, 0.05, 0xff8a3a, { y: 0.04, opacity: 0.22 });
    K.ring(K.r * 0.5, 0.08, 0xffb060, { y: 0.1, additive: true, opacity: 0.85 });
    K.ring(K.r, 0.07, 0xff8a3a, { y: 0.1, additive: true, opacity: 0.65 });
    K.sphere(0.8, 0xffc15a, { y: 0.6, opacity: 0.45, additive: true });
    K.light(0xff8a3a, 2.8, 14, { y: 0.6 }); K.flicker();
  },
  'breach.x': (K) => { // 惊雷卷地：三道向前推进的地裂扇面
    for (let i = -1; i <= 1; i++) K.box(0.3, 0.08, 12, 0xffb060, { ry: i * 0.34, y: 0.08, z: -6, additive: true, opacity: 0.5 });
    for (let i = 0; i < 3; i++) K.ring(1.2 + i * 0.3, 0.07, 0xff8a3a, { y: 0.12, z: -2 - i * 3, additive: true, opacity: 0.65 });
    K.light(0xff8a3a, 3.6, 18, { y: 0.6 }); K.flicker();
  },

  // ───────────── 斯凯 Skye ─────────────
  'skye.c': (K) => { // 愈生之息：翠绿治愈光柱
    K.cyl(0.55, 0.8, 2.4, 0x66d18a, { y: 1.2, open: true, opacity: 0.32, additive: true });
    K.ring(0.75, 0.06, 0xa8f0c0, { y: 0.1, additive: true, opacity: 0.85 });
    K.sphere(0.26, 0xc8ffd8, { y: 1.6, opacity: 0.7, additive: true });
    K.spin(0.7); K.light(0x66d18a, 2.2, 10, { y: 1.2 });
  },
  'skye.q': (K) => { // 辟林之虎：翠绿虎灵跃出的身形
    K.box(0.42, 0.34, 0.9, 0x66d18a, { y: 0.5, opacity: 0.55, additive: true });
    K.cone(0.16, 0.42, 0xa8f0c0, { y: 0.62, z: 0.5, rx: -Math.PI / 2, additive: true, opacity: 0.8 });
    K.ring(0.7, 0.05, 0x66d18a, { y: 0.1, additive: true, opacity: 0.6 });
  },
  'skye.e': (K) => { // 引路之隼：展翅的金色隼形
    K.box(1.1, 0.06, 0.4, 0xffd08a, { y: 1.7, opacity: 0.7, additive: true });
    K.box(0.32, 0.1, 0.5, 0x66d18a, { y: 1.7, z: -0.1, opacity: 0.8, additive: true });
    K.ring(0.8, 0.05, 0xffe0a0, { y: 1.7, additive: true, opacity: 0.6 });
    K.light(0xffd08a, 2.6, 14, { y: 1.7 });
  },
  'skye.x': (K) => { // 追猎之灵：三只满场奔跑的翠绿灵体
    for (let i = 0; i < 3; i++) {
      K.sphere(0.34, 0x66d18a, { x: Math.cos(i * 2.09) * 2.2, y: 0.6, z: Math.sin(i * 2.09) * 2.2, opacity: 0.6, additive: true });
      K.ring(0.5, 0.04, 0xa8f0c0, { x: Math.cos(i * 2.09) * 2.2, y: 0.12, z: Math.sin(i * 2.09) * 2.2, additive: true, opacity: 0.6 });
    }
    K.ring(K.r * 0.6, 0.06, 0x66d18a, { y: 0.1, additive: true, opacity: 0.6 });
    K.spin(1.3);
  },

  // ───────────── K/O ─────────────
  'ko.c': (K) => { // 碎片溢出：蓝色碎片飞溅爆炸
    K.sphere(1.4, 0x3f8cff, { y: 1.0, opacity: 0.55, additive: true });
    for (let i = 0; i < 7; i++) K.box(0.16, 0.16, 0.16, 0x9fc4ff, { x: Math.cos(i * 0.9) * K.r * 0.55, y: 0.6 + (i % 3) * 0.4, z: Math.sin(i * 0.9) * K.r * 0.55, rx: i, ry: i * 1.3, additive: true, opacity: 0.8 });
    K.light(0x3f8cff, 3.0, 14, { y: 1.0 });
  },
  'ko.q': (K) => { // 闪存过载：方形的数字闪光
    K.box(1.6, 1.6, 1.6, 0x9fc4ff, { y: 1.5, opacity: 0.55, additive: true, rx: 0.6, ry: 0.6 });
    K.sphere(1.2, 0xd8e8ff, { y: 1.5, opacity: 0.7, additive: true });
    K.light(0x9fc4ff, 4.5, 22, { y: 1.5 });
  },
  'ko.e': (K) => { // 零点嗅探：蓝色压制刀刃落地
    K.box(0.12, 0.12, 0.9, 0x9fc4ff, { y: 1.4, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.8, 0.06, 0x3f8cff, { y: 0.12, additive: true, opacity: 0.75 });
    K.cyl(0.4, 0.4, 2.2, 0x3f8cff, { y: 1.1, open: true, opacity: 0.22, additive: true });
    K.light(0x3f8cff, 2.6, 12, { y: 1.2 }); K.spin(0.8);
  },
  'ko.x': (K) => { // 无效命令：大范围的蓝色 EMP 环形波纹
    for (let i = 0; i < 3; i++) K.ring(3.5 + i * 3.5, 0.12, i % 2 ? 0x9fc4ff : 0x3f8cff, { y: 0.2 + i * 0.5, additive: true, opacity: 0.75 });
    K.cyl(K.r * 0.5, K.r * 0.5, 0.08, 0x3f8cff, { y: 0.05, opacity: 0.2 });
    K.light(0x3f8cff, 5.0, 26, { y: 1.5 });
    K.tick((o, k) => { o.scale.set(0.6 + k * 0.6, 1, 0.6 + k * 0.6); });
  },

  // ───────────── 黑梦 Fade ─────────────
  'fade.c': (K) => { // 黯兽：伏在地面的暗紫兽影
    K.box(0.5, 0.34, 0.9, 0x6a3fc0, { y: 0.4, opacity: 0.55, additive: true });
    K.sphere(0.16, 0xd8a8ff, { y: 0.5, z: 0.48, opacity: 0.85, additive: true });
    K.ring(0.8, 0.05, 0x6a3fc0, { y: 0.1, additive: true, opacity: 0.55 });
  },
  'fade.q': (K) => { // 幽爪：地面伸出暗紫色的束缚之爪
    K.cyl(K.r, K.r, 0.05, 0x6a3fc0, { y: 0.04, opacity: 0.22 });
    K.ring(K.r, 0.08, 0xb388ff, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) K.cone(0.13, 0.85, 0xb388ff, { x: Math.cos(i * 1.256) * K.r * 0.45, y: 0.45, z: Math.sin(i * 1.256) * K.r * 0.45, additive: true, opacity: 0.7 });
    K.light(0x6a3fc0, 2.2, 12, { y: 0.5 });
  },
  'fade.e': (K) => { // 诡眼：睁开的一只发光竖瞳
    K.sphere(0.38, 0x6a3fc0, { y: 1.6, opacity: 0.8, additive: true });
    K.box(0.05, 0.42, 0.05, 0xe0c0ff, { y: 1.6, additive: true, opacity: 0.95 });
    K.ring(0.62, 0.05, 0xb388ff, { y: 1.6, additive: true, opacity: 0.75 });
    K.light(0x6a3fc0, 2.6, 14, { y: 1.6 });
  },
  'fade.x': (K) => { // 夜临：吞噬一切的暗紫梦魇球
    K.sphere(K.r * 0.86, 0x3a1f6a, { y: 1.2, sy: 0.8, opacity: 0.55 });
    K.sphere(K.r * 0.6, 0x6a3fc0, { y: 1.0, opacity: 0.35, additive: true });
    for (let i = 0; i < 4; i++) K.ring(K.r * (0.4 + i * 0.15), 0.06, 0x6a3fc0, { y: 0.2 + i * 0.5, additive: true, opacity: 0.6 });
    K.light(0x6a3fc0, 3.0, 18, { y: 1.2 }); K.flicker(); K.spin(0.6);
  },

  // ───────────── 盖可 Gekko ─────────────
  'gekko.c': (K) => { // 嗨爆全场：地面黏液泡泡 + 咧嘴的嗨宝
    K.cyl(K.r, K.r, 0.05, 0x4fd08a, { y: 0.04, opacity: 0.25 });
    K.ring(K.r, 0.09, 0x8ff0b8, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) K.sphere(0.24, 0x4fd08a, { x: Math.cos(i * 1.256) * K.r * 0.5, y: 0.2, z: Math.sin(i * 1.256) * K.r * 0.5, opacity: 0.5, additive: true });
    K.light(0x4fd08a, 2.2, 12, { y: 0.4 });
  },
  'gekko.q': (K) => { // 顽皮搭档：皮蛋的小身形 + 大眼睛
    K.sphere(0.32, 0xd8c08a, { y: 0.36, opacity: 0.85 });
    K.sphere(0.07, 0x1a1a1a, { x: 0.12, y: 0.5, z: -0.24, opacity: 0.9 });
    K.sphere(0.07, 0x1a1a1a, { x: -0.12, y: 0.5, z: -0.24, opacity: 0.9 });
    K.ring(0.6, 0.05, 0x8ff0b8, { y: 0.08, additive: true, opacity: 0.6 });
  },
  'gekko.e': (K) => { // 炫晕光波：亮绿色闪光波
    K.sphere(1.5, 0xa8ffd0, { y: 1.6, opacity: 0.8, additive: true });
    K.ring(1.2, 0.06, 0x4fd08a, { y: 1.6, additive: true, opacity: 0.8 });
    K.ring(1.9, 0.05, 0x8ff0b8, { y: 1.3, additive: true, opacity: 0.55 });
    K.light(0x8ff0c0, 4.0, 20, { y: 1.6 });
  },
  'gekko.x': (K) => { // 无敌超鲨：破浪而出的翠色巨鲨
    K.box(1.2, 0.8, 2.6, 0x4fd08a, { y: 0.8, opacity: 0.5, additive: true });
    K.cone(0.54, 1.1, 0x8ff0b8, { y: 1.5, z: -0.4, additive: true, opacity: 0.7 });
    K.ring(K.r, 0.1, 0x8ff0b8, { y: 0.12, additive: true, opacity: 0.8 });
    K.light(0x4fd08a, 3.4, 16, { y: 1.0 });
  },

  // ───────────── 钛狐 Tejo ─────────────
  'tejo.c': (K) => { // 潜袭爬虫：贴地的橙色小车 + 探测光
    K.box(0.42, 0.2, 0.6, 0x3a3230, { y: 0.16, basic: false, roughness: 0.5, metalness: 0.5, opacity: 0.95 });
    K.box(0.24, 0.1, 0.12, 0xff9a3a, { y: 0.28, z: -0.24, additive: true, opacity: 0.9 });
    K.ring(0.5, 0.04, 0xff9a3a, { y: 0.08, additive: true, opacity: 0.6 });
    K.light(0xff9a3a, 1.4, 6, { y: 0.3 });
  },
  'tejo.q': (K) => { // 特快专递：橙色震荡手雷爆炸环
    K.sphere(1.4, 0xffb060, { y: 1.0, opacity: 0.6, additive: true });
    K.ring(K.r, 0.09, 0xff9a3a, { y: 0.12, additive: true, opacity: 0.85 });
    for (let i = 0; i < 3; i++) K.ring(1.2 + i * 0.9, 0.05, 0xffd08a, { y: 0.3 + i * 0.3, additive: true, opacity: 0.55 });
    K.light(0xff9a3a, 3.2, 16, { y: 1.0 });
  },
  'tejo.e': (K) => { // 精准投放：两道从天而降的制导光柱
    for (const ox of [-1.2, 1.2]) K.cyl(0.08, 0.3, 9, 0xff9a3a, { x: ox, y: 4.5, opacity: 0.5, additive: true });
    K.ring(K.r, 0.09, 0xffb060, { y: 0.12, additive: true, opacity: 0.85 });
    K.sphere(1.1, 0xffd08a, { y: 1.0, opacity: 0.5, additive: true });
    K.light(0xff9a3a, 3.4, 16, { y: 1.0 });
  },
  'tejo.x': (K) => { // 末日审判：横贯落点的轰炸弹道网格
    for (let i = 0; i < 4; i++) K.ring(1.6, 0.08, 0xffb060, { y: 0.1, z: -6 + i * 4, additive: true, opacity: 0.75 });
    for (let i = 0; i < 3; i++) K.cyl(0.1, 0.35, 9, 0xff9a3a, { x: (i - 1) * 2.2, y: 4.5, opacity: 0.45, additive: true });
    K.light(0xff9a3a, 4.2, 22, { y: 1.2 }); K.flicker();
  },

  // ───────────── 炼狱 Brimstone ─────────────
  'brimstone.c': (K) => { // 振奋信标：橙色脉冲信标柱
    K.cyl(0.1, 0.1, 2.0, 0xff8a2a, { y: 1.0, opacity: 0.7, additive: true });
    K.ring(0.5, 0.06, 0xffb060, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(2.4, 0.05, 0xff8a2a, { y: 0.12, additive: true, opacity: 0.5 });
    K.sphere(0.2, 0xffd08a, { y: 2.1, opacity: 0.8, additive: true });
    K.spin(1.2); K.light(0xff8a2a, 2.0, 10, { y: 1.0 });
  },
  'brimstone.q': (K) => { // 燃烧榴弹：落地弹跳的燃烧池
    K.cyl(K.r, K.r, 0.05, 0xff8a2a, { y: 0.04, opacity: 0.3 });
    K.ring(K.r, 0.09, 0xffb060, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) K.cone(0.28, 0.9, 0xffc15a, { x: Math.cos(i * 1.256) * K.r * 0.5, y: 0.45, z: Math.sin(i * 1.256) * K.r * 0.5, opacity: 0.45, additive: true });
    K.flicker(); K.light(0xff8a2a, 2.4, 12, { y: 0.6 });
  },
  'brimstone.e': (K) => { // 空投烟幕：从天而降的烟柱
    for (const ox of [-4.6, 0, 4.6]) {
      K.sphere(K.r * 0.9, 0x6f6a5f, { x: ox, y: 1.6, sy: 0.8, opacity: 0.55 });
      K.cyl(0.5, 0.9, 6, 0x9a9488, { x: ox, y: 4.0, open: true, opacity: 0.16 });
    }
    K.spin(0.3);
  },
  'brimstone.x': (K) => { // 天基光束：自天而降的粗大橙色光柱
    K.cyl(1.6, 1.8, 30, 0xff8a2a, { y: 15, open: true, opacity: 0.32, additive: true });
    K.cyl(0.7, 0.9, 30, 0xffe0a0, { y: 15, open: true, opacity: 0.42, additive: true });
    K.ring(K.r, 0.12, 0xffb060, { y: 0.14, additive: true, opacity: 0.85 });
    K.sphere(1.6, 0xffd08a, { y: 0.6, opacity: 0.5, additive: true });
    K.light(0xff8a2a, 5.0, 26, { y: 2.0 }); K.flicker();
  },

  // ───────────── 幽影 Omen ─────────────
  'omen.c': (K) => { // 践影：脚下绽开又收拢的暗影圈
    K.ring(0.7, 0.06, 0x4a3fbf, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(0.45, 0.05, 0x8a7ae8, { y: 0.2, additive: true, opacity: 0.6 });
    K.sphere(0.36, 0x2a1f6a, { y: 1.0, opacity: 0.55, additive: true });
    K.flicker();
  },
  'omen.q': (K) => { // 暗魇：一条向前奔涌的暗影带
    K.box(0.9, 1.2, 7.5, 0x4a3fbf, { y: 1.2, z: -3.4, opacity: 0.42, additive: true, double: true });
    K.box(0.4, 0.7, 7.2, 0x8a7ae8, { y: 1.3, z: -3.4, opacity: 0.4, additive: true, double: true });
    K.sphere(0.7, 0x2a1f6a, { y: 1.3, z: -1.0, opacity: 0.5, additive: true });
    K.flicker();
  },
  'omen.e': (K) => { // 黑瘴：暗紫近黑的球形烟团
    K.sphere(K.r, 0x2b2f5e, { y: 1.1, sy: 0.82, opacity: 0.62 });
    K.sphere(K.r * 0.72, 0x4a3fbf, { y: 0.9, opacity: 0.24, additive: true });
    K.ring(K.r * 0.8, 0.06, 0x8a7ae8, { y: 0.3, additive: true, opacity: 0.5 });
    K.spin(0.5);
  },
  'omen.x': (K) => { // 离魂：暗影镰形残影
    K.ring(1.0, 0.1, 0x4a3fbf, { y: 1.3, opacity: 0.7, additive: true, rx: 1.1 });
    K.ring(0.75, 0.06, 0x8a7ae8, { y: 1.3, opacity: 0.6, additive: true, rx: 1.9 });
    K.sphere(0.5, 0x2a1f6a, { y: 1.3, opacity: 0.45, additive: true });
    K.flicker(); K.spin(1.2);
  },

  // ───────────── 蝰蛇 Viper ─────────────
  'viper.c': (K) => { // 蛇吻：冒泡的黄绿色毒池
    K.cyl(K.r, K.r, 0.05, 0x7fbf3a, { y: 0.04, opacity: 0.4 });
    K.ring(K.r, 0.09, 0xb6ff5a, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) K.sphere(0.2, 0xb6ff5a, { x: Math.cos(i * 1.256) * K.r * 0.55, y: 0.15, z: Math.sin(i * 1.256) * K.r * 0.55, opacity: 0.5, additive: true });
    K.light(0x7fbf3a, 2.0, 12, { y: 0.5 }); K.flicker();
  },
  'viper.q': (K) => { // 瘴云：黄绿色毒气烟球
    K.sphere(K.r, 0x7fbf3a, { y: 1.0, sy: 0.8, opacity: 0.5 });
    K.sphere(K.r * 0.75, 0xb6ff5a, { y: 0.9, opacity: 0.22, additive: true });
    K.ring(K.r * 0.85, 0.06, 0xb6ff5a, { y: 0.25, additive: true, opacity: 0.55 });
    K.spin(0.6);
  },
  'viper.e': (K) => { // 毒幕：长长的黄绿色毒墙
    const L = K.ef.length || 14;
    K.box(L, 2.4, 0.22, 0x7fbf3a, { y: 1.2, opacity: 0.4, double: true });
    for (let i = 0; i < 10; i++) K.box(L / 10 * 0.8, 2.2 + (i % 3) * 0.15, 0.28, i % 2 ? 0xb6ff5a : 0x3f8a1a, { x: -L / 2 + (i + 0.5) * L / 10, y: 1.1, opacity: 0.3, additive: true, double: true });
    K.flicker();
  },
  'viper.x': (K) => { // 蝰腹：巨大的黄绿色毒雾穹顶
    K.sphere(K.r, 0x3f6a1a, { y: 1.4, sy: 0.8, opacity: 0.5 });
    K.sphere(K.r * 0.82, 0x7fbf3a, { y: 1.2, opacity: 0.22, additive: true });
    K.ring(K.r, 0.1, 0xb6ff5a, { y: 0.12, additive: true, opacity: 0.7 });
    K.light(0x7fbf3a, 2.6, 16, { y: 1.2 }); K.spin(0.4);
  },

  // ───────────── 星礈 Astra ─────────────
  'astra.c': (K) => { // 重力之阱：向内的紫色星环
    K.cyl(K.r, K.r, 0.05, 0x9a7fe0, { y: 0.04, opacity: 0.3 });
    K.ring(K.r, 0.09, 0xc9a7ff, { y: 0.1, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.55, 0.07, 0x9a7fe0, { y: 0.16, additive: true, opacity: 0.7 });
    K.sphere(0.4, 0xc9a7ff, { y: 0.6, opacity: 0.6, additive: true });
    K.spin(-1.3); K.light(0x9a7fe0, 2.6, 14, { y: 0.5 });
  },
  'astra.q': (K) => { // 新星脉冲：紫色星爆环
    K.sphere(1.3, 0xc9a7ff, { y: 1.0, opacity: 0.6, additive: true });
    K.ring(K.r, 0.09, 0x9a7fe0, { y: 0.12, additive: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) K.box(0.06, 0.06, 1.4, 0xe8d8ff, { x: Math.cos(i * 1.047) * K.r * 0.5, y: 1.0, z: Math.sin(i * 1.047) * K.r * 0.5, ry: i * 1.047, additive: true, opacity: 0.75 });
    K.light(0x9a7fe0, 3.2, 16, { y: 1.0 });
  },
  'astra.e': (K) => { // 星云：星尘弥漫的淡紫烟团
    K.sphere(K.r, 0x9a7fe0, { y: 1.1, sy: 0.82, opacity: 0.5 });
    K.sphere(K.r * 0.66, 0xe8d8ff, { y: 0.9, opacity: 0.25, additive: true });
    for (let i = 0; i < 6; i++) K.sphere(0.08, 0xffffff, { x: Math.cos(i * 1.047) * K.r * 0.6, y: 1.2 + (i % 3) * 0.4, z: Math.sin(i * 1.047) * K.r * 0.6, opacity: 0.8, additive: true });
    K.spin(0.9);
  },
  'astra.x': (K) => { // 星界之墙：横贯的紫色星幕
    const L = K.ef.length || 20;
    K.box(0.25, 3.4, L, 0x9a7fe0, { y: 1.7, opacity: 0.42, additive: true, double: true });
    for (let i = 0; i < 10; i++) K.sphere(0.1, 0xffffff, { x: 0, y: 0.6 + (i % 5) * 0.6, z: -L / 2 + 1 + i * (L - 2) / 9, opacity: 0.8, additive: true });
    K.flicker();
  },

  // ───────────── 海神 Harbor ─────────────
  'harbor.c': (K) => { // 乱涌：弹跳的蓝色水球与涌流
    K.sphere(0.42, 0x3fa8e8, { y: 0.6, opacity: 0.75, additive: true });
    K.cyl(K.r, K.r, 0.05, 0x3fa8e8, { y: 0.04, opacity: 0.25 });
    K.ring(K.r, 0.08, 0x8fe0ff, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(K.r * 0.6, 0.05, 0x8fe0ff, { y: 0.14, additive: true, opacity: 0.6 });
    K.light(0x3fa8e8, 2.2, 12, { y: 0.6 });
  },
  'harbor.q': (K) => { // 狂潮：向前推进的水墙
    const L = K.ef.length || 12;
    K.box(L, 1.8, 0.3, 0x3fa8e8, { y: 0.95, opacity: 0.42, double: true });
    for (let i = 0; i < 8; i++) K.cone(0.25, 0.8, 0x8fe0ff, { x: -L / 2 + 0.6 + i * (L - 1.2) / 7, y: 1.9, additive: true, opacity: 0.55 });
    K.flicker();
  },
  'harbor.e': (K) => { // 海盾：球形水盾
    K.sphere(K.r, 0x3fa8e8, { y: 1.1, sy: 0.86, opacity: 0.36 });
    K.sphere(K.r * 0.98, 0x8fe0ff, { y: 1.1, sy: 0.86, opacity: 0.15, additive: true });
    K.ring(K.r * 0.9, 0.07, 0x8fe0ff, { y: 0.3, additive: true, opacity: 0.6 });
    K.spin(0.4);
  },
  'harbor.x': (K) => { // 怒涛：三道向前翻卷的巨浪
    for (let i = -1; i <= 1; i++) K.cyl(0.6, 0.9, 7, 0x3fa8e8, { x: i * 1.4, y: 0.6, z: -3, rx: Math.PI / 2, open: true, opacity: 0.32, additive: true });
    K.ring(2.6, 0.1, 0x8fe0ff, { y: 0.14, z: -3, additive: true, opacity: 0.8 });
    K.sphere(1.0, 0x8fe0ff, { y: 0.8, z: -3, opacity: 0.4, additive: true });
    K.light(0x3fa8e8, 3.4, 18, { y: 1.0 }); K.flicker();
  },

  // ───────────── 暮蝶 Clove ─────────────
  'clove.c': (K) => { // 虹吸：粉色的生命之流汇向自身
    K.cyl(0.5, 0.9, 2.2, 0xd08ab8, { y: 1.1, open: true, opacity: 0.3, additive: true });
    K.ring(0.75, 0.06, 0xffb8d8, { y: 0.1, additive: true, opacity: 0.85 });
    K.sphere(0.24, 0xffd0e8, { y: 1.3, opacity: 0.75, additive: true });
    K.spin(0.8); K.light(0xd08ab8, 2.2, 10, { y: 1.1 });
  },
  'clove.q': (K) => { // 整蛊：粉紫色的腐坏雾团
    K.cyl(K.r, K.r, 0.05, 0xd08ab8, { y: 0.04, opacity: 0.22 });
    K.sphere(K.r * 0.7, 0xc080b0, { y: 0.8, sy: 0.7, opacity: 0.45 });
    K.ring(K.r, 0.08, 0xffb8d8, { y: 0.1, additive: true, opacity: 0.8 });
    K.sphere(0.32, 0xffd0e8, { y: 1.2, opacity: 0.5, additive: true });
    K.light(0xd08ab8, 2.0, 12, { y: 0.8 }); K.spin(0.9);
  },
  'clove.e': (K) => { // 霞染：粉紫霞光烟幕
    K.sphere(K.r, 0xc08ab8, { y: 1.05, sy: 0.82, opacity: 0.52 });
    K.sphere(K.r * 0.7, 0xffb8d8, { y: 0.9, opacity: 0.22, additive: true });
    K.ring(K.r * 0.82, 0.06, 0xffb8d8, { y: 0.28, additive: true, opacity: 0.55 });
    K.spin(0.5);
  },
  'clove.x': (K) => { // 化蝶：升腾的粉色蝶群
    K.cyl(0.55, 0.9, 2.8, 0xffb8d8, { y: 1.4, open: true, opacity: 0.28, additive: true });
    K.ring(0.9, 0.07, 0xffd0e8, { y: 0.12, additive: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) K.box(0.24, 0.02, 0.3, 0xffd0e8, { x: Math.cos(i * 1.047) * 0.8, y: 0.8 + (i % 3) * 0.6, z: Math.sin(i * 1.047) * 0.8, rx: 0.6, ry: i, additive: true, opacity: 0.7 });
    K.light(0xffb8d8, 2.4, 12, { y: 1.4 }); K.spin(0.9);
  },

  // ───────────── 迷核 Miks ─────────────
  'miks.c': (K) => { // 电音脉冲：一圈圈扩散的青绿声波
    K.ring(1.0, 0.07, 0x5fd0c0, { y: 0.4, additive: true, opacity: 0.85 });
    K.ring(2.2, 0.06, 0x9ff0e0, { y: 0.6, additive: true, opacity: 0.6 });
    K.ring(3.6, 0.05, 0x5fd0c0, { y: 0.8, additive: true, opacity: 0.45 });
    K.light(0x5fd0c0, 3.0, 16, { y: 0.8 }); K.flicker();
  },
  'miks.q': (K) => { // 共振谐律：环绕的声波谐律线
    K.cyl(0.6, 0.7, 2.0, 0x5fd0c0, { y: 1.0, open: true, opacity: 0.26, additive: true });
    K.ring(0.66, 0.05, 0x9ff0e0, { y: 1.1, additive: true, opacity: 0.8 });
    K.box(0.05, 1.6, 0.05, 0x9ff0e0, { x: 0.6, y: 1.0, additive: true, opacity: 0.6 });
    K.spin(1.4);
  },
  'miks.e': (K) => { // 声波帷幕：青绿烟幕 + 声波纹
    K.sphere(K.r, 0x5fd0c0, { y: 1.05, sy: 0.82, opacity: 0.48 });
    K.ring(K.r * 0.8, 0.05, 0x9ff0e0, { y: 0.6, additive: true, opacity: 0.55 });
    K.ring(K.r * 0.55, 0.05, 0x9ff0e0, { y: 1.2, additive: true, opacity: 0.45 });
    K.spin(0.7);
  },
  'miks.x': (K) => { // 音脉强袭：大范围的音浪风暴
    K.cyl(K.r, K.r, 0.05, 0x5fd0c0, { y: 0.04, opacity: 0.22 });
    for (let i = 0; i < 4; i++) K.ring(K.r * (0.3 + i * 0.22), 0.07, i % 2 ? 0x9ff0e0 : 0x5fd0c0, { y: 0.2 + i * 0.4, additive: true, opacity: 0.75 });
    K.light(0x5fd0c0, 3.6, 18, { y: 1.2 }); K.flicker(); K.spin(0.5);
  },

  // ───────────── 贤者 Sage ─────────────
  'sage.c': (K) => { // 玉城：青玉冰晶墙
    const L = K.ef.length || 8;
    K.box(L, 2.2, 0.34, 0x6fe8d0, { y: 1.1, opacity: 0.5, double: true });
    for (let i = 0; i < 7; i++) K.box(L / 7 * 0.72, 1.6 + (i % 2) * 0.5, 0.42, i % 2 ? 0xb8fff0 : 0x4ac8b0, { x: -L / 2 + (i + 0.5) * L / 7, y: 1.0 + (i % 2) * 0.2, opacity: 0.38, double: true });
    K.box(L + 0.06, 0.1, 0.5, 0xd8fff8, { y: 2.2, opacity: 0.75 });
    K.flicker();
  },
  'sage.q': (K) => { // 薄冰：地面蔓延的冰晶
    K.cyl(K.r, K.r, 0.05, 0x6fe8d0, { y: 0.04, opacity: 0.28 });
    K.ring(K.r, 0.08, 0xb8fff0, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 6; i++) K.cone(0.13, 0.5, 0xb8fff0, { x: Math.cos(i * 1.047) * K.r * 0.55, y: 0.25, z: Math.sin(i * 1.047) * K.r * 0.55, additive: true, opacity: 0.65 });
    K.light(0x6fe8d0, 2.0, 12, { y: 0.4 });
  },
  'sage.e': (K) => { // 逢春：温润的翠白治疗光
    K.cyl(0.55, 0.8, 2.4, 0x6fe8d0, { y: 1.2, open: true, opacity: 0.3, additive: true });
    K.ring(0.74, 0.06, 0xd8fff8, { y: 0.1, additive: true, opacity: 0.85 });
    K.sphere(0.24, 0xe8fff8, { y: 1.5, opacity: 0.7, additive: true });
    K.spin(0.6); K.light(0x6fe8d0, 2.0, 10, { y: 1.2 });
  },
  'sage.x': (K) => { // 再起：翠白复苏之环
    K.cyl(0.6, 1.0, 3.0, 0x6fe8d0, { y: 1.5, open: true, opacity: 0.28, additive: true });
    K.ring(1.0, 0.08, 0xd8fff8, { y: 0.12, additive: true, opacity: 0.9 });
    K.ring(0.6, 0.06, 0xb8fff0, { y: 1.4, additive: true, opacity: 0.7 });
    K.sphere(0.3, 0xffffff, { y: 2.2, opacity: 0.6, additive: true });
    K.spin(0.6); K.light(0xb8fff0, 2.4, 12, { y: 1.4 });
  },

  // ───────────── 零 Cypher ─────────────
  'cypher.c': (K) => { // 震慑绊线：两桩之间的细线
    for (const ox of [-0.9, 0.9]) K.cyl(0.035, 0.035, 0.9, 0x9ad8d8, { x: ox, y: 0.45, opacity: 0.9, basic: false, roughness: 0.4, metalness: 0.6 });
    K.box(1.8, 0.02, 0.02, 0xff5a5a, { y: 0.82, opacity: 0.95, additive: true });
    K.ring(0.3, 0.03, 0x9ad8d8, { y: 0.06, additive: true, opacity: 0.6 });
  },
  'cypher.q': (K) => { // 赛博囚笼：数据网格塔
    K.cyl(K.r, K.r, 2.0, 0x4a8a9a, { y: 1.0, open: true, opacity: 0.34 });
    K.ring(K.r, 0.06, 0x9ad8d8, { y: 0.12, additive: true, opacity: 0.8 });
    for (let i = 0; i < 4; i++) K.ring(K.r * 0.98, 0.03, 0x9ad8d8, { y: 0.4 + i * 0.5, additive: true, opacity: 0.5 });
    K.flicker();
  },
  'cypher.e': (K) => { // 战术监控：摄像头机身 + 镜头
    K.box(0.22, 0.2, 0.34, 0x3a4a52, { y: 1.3, basic: false, roughness: 0.45, metalness: 0.5, opacity: 0.95 });
    K.cyl(0.07, 0.07, 0.12, 0x9ad8d8, { y: 1.3, z: 0.2, rx: Math.PI / 2, additive: true, opacity: 0.9 });
    K.ring(0.34, 0.03, 0x9ad8d8, { y: 1.3, additive: true, opacity: 0.5 });
    K.light(0x9ad8d8, 1.2, 6, { y: 1.3 });
  },
  'cypher.x': (K) => { // 神经取析：数据棱镜扫描光锥
    K.cone(2.2, 5, 0x9ad8d8, { y: 2.5, opacity: 0.16, additive: true, open: true });
    K.ring(2.2, 0.08, 0x9ad8d8, { y: 0.12, additive: true, opacity: 0.8 });
    K.ring(1.2, 0.05, 0xffffff, { y: 1.4, additive: true, opacity: 0.5 });
    K.spin(0.8); K.light(0x9ad8d8, 3.0, 20, { y: 1.5 });
  },

  // ───────────── 奇乐 Killjoy ─────────────
  'killjoy.c': (K) => { // 纳米蜂群：满地爬动的黄色纳米球
    K.cyl(K.r, K.r, 0.05, 0xffd24a, { y: 0.04, opacity: 0.22 });
    K.ring(K.r, 0.08, 0xffe88a, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 7; i++) K.sphere(0.14, 0xffe88a, { x: Math.cos(i * 0.9) * K.r * (0.3 + (i % 3) * 0.2), y: 0.16, z: Math.sin(i * 0.9) * K.r * (0.3 + (i % 3) * 0.2), opacity: 0.75, additive: true });
    K.light(0xffd24a, 2.0, 12, { y: 0.4 }); K.spin(1.4);
  },
  'killjoy.q': (K) => { // 自动哨兵：黄色警戒小机器人
    K.cyl(0.24, 0.3, 0.34, 0xffd24a, { y: 0.2, basic: false, roughness: 0.5, metalness: 0.3, opacity: 0.9 });
    K.sphere(0.09, 0xff5a3a, { y: 0.42, additive: true, opacity: 0.95 });
    K.ring(0.7, 0.04, 0xffd24a, { y: 0.08, additive: true, opacity: 0.5 });
  },
  'killjoy.e': (K) => { // 哨戒炮台：三脚炮台 + 炮管
    K.cyl(0.3, 0.42, 0.3, 0x454a4f, { y: 0.18, basic: false, roughness: 0.5, metalness: 0.5, opacity: 0.95 });
    K.cyl(0.1, 0.12, 0.7, 0xffd24a, { y: 0.6, basic: false, roughness: 0.5, metalness: 0.4, opacity: 0.95 });
    K.box(0.1, 0.1, 0.7, 0x2a2e32, { y: 0.72, z: -0.36, basic: false, roughness: 0.4, metalness: 0.6, opacity: 0.95 });
    K.sphere(0.05, 0xff5a3a, { y: 0.72, z: -0.72, additive: true, opacity: 0.95 });
    K.ring(0.8, 0.05, 0xffd24a, { y: 0.08, additive: true, opacity: 0.6 });
  },
  'killjoy.x': (K) => { // 全面封锁：带三根立柱的黄色封锁罩
    K.cyl(K.r, K.r, 3.0, 0xffd24a, { y: 1.5, open: true, opacity: 0.24, additive: true, double: true });
    K.ring(K.r, 0.1, 0xffe88a, { y: 0.14, additive: true, opacity: 0.85 });
    K.ring(K.r, 0.06, 0xffd24a, { y: 2.9, additive: true, opacity: 0.6 });
    for (let i = 0; i < 3; i++) K.cyl(0.08, 0.08, 3.0, 0xffe88a, { x: Math.cos(i * 2.094) * K.r * 0.5, y: 1.5, z: Math.sin(i * 2.094) * K.r * 0.5, opacity: 0.7, additive: true });
    K.light(0xffd24a, 2.8, 16, { y: 1.5 }); K.spin(0.3);
  },

  // ───────────── 尚勃勒 Chamber ─────────────
  'chamber.c': (K) => { // 贵宾限行：金色的地标装置
    K.cyl(0.16, 0.2, 0.4, 0xd8b04a, { y: 0.2, basic: false, roughness: 0.35, metalness: 0.7, opacity: 0.95 });
    K.ring(0.42, 0.04, 0xffe08a, { y: 0.06, additive: true, opacity: 0.7 });
    K.box(0.05, 0.6, 0.05, 0xffe08a, { y: 0.7, additive: true, opacity: 0.5 });
  },
  'chamber.q': (K) => { // 金牌猎头：金色手枪轮廓与准星
    K.box(0.07, 0.18, 0.5, 0xd8b04a, { x: 0.3, y: 1.3, basic: false, roughness: 0.3, metalness: 0.8, opacity: 0.95 });
    K.box(0.07, 0.26, 0.12, 0xd8b04a, { x: 0.3, y: 1.14, z: 0.2, basic: false, roughness: 0.3, metalness: 0.8, opacity: 0.95 });
    K.ring(0.22, 0.025, 0xffe08a, { x: 0.3, y: 1.3, additive: true, opacity: 0.85 });
    K.light(0xffe08a, 2.2, 10, { x: 0.3, y: 1.3 });
  },
  'chamber.e': (K) => { // 闪转自如：金色锚点信标
    K.box(0.26, 0.26, 0.26, 0xd8b04a, { y: 1.1, rx: Math.PI / 4, ry: Math.PI / 4, basic: false, roughness: 0.3, metalness: 0.8, opacity: 0.95 });
    K.ring(0.5, 0.05, 0xffe08a, { y: 0.1, additive: true, opacity: 0.8 });
    K.ring(0.34, 0.04, 0xffe08a, { y: 1.1, additive: true, opacity: 0.7 });
    K.spin(1.2);
  },
  'chamber.x': (K) => { // 孤高火力：一道笔直的金色狙击射线
    K.box(0.05, 0.05, 22, 0xffe08a, { y: 1.5, z: -11, additive: true, opacity: 0.85 });
    K.box(0.14, 0.14, 2, 0xd8b04a, { y: 1.5, z: -1.2, additive: true, opacity: 0.8 });
    K.ring(0.3, 0.03, 0xffe08a, { y: 1.5, z: -1.2, additive: true, opacity: 0.8 });
    K.light(0xffe08a, 3.0, 16, { y: 1.5 });
  },

  // ───────────── 钢锁 Deadlock ─────────────
  'deadlock.c': (K) => { // 阻域屏障：钢制网状屏障
    const L = K.ef.length || 9;
    K.box(L, 2.0, 0.1, 0x9fb0c0, { y: 1.0, opacity: 0.42, basic: false, roughness: 0.4, metalness: 0.6, double: true });
    for (let i = 0; i < 6; i++) K.box(0.05, 2.0, 0.14, 0xd0dbe4, { x: -L / 2 + 0.4 + i * (L - 0.8) / 5, y: 1.0, opacity: 0.7, basic: false, roughness: 0.3, metalness: 0.7 });
    K.flicker();
  },
  'deadlock.q': (K) => { // 声感陷阱：钢色传感器 + 声波纹
    K.cyl(0.16, 0.22, 0.3, 0x9fb0c0, { y: 0.15, basic: false, roughness: 0.4, metalness: 0.6, opacity: 0.95 });
    K.ring(0.34, 0.03, 0xd0dbe4, { y: 0.36, additive: true, opacity: 0.8 });
    K.ring(0.6, 0.03, 0xd0dbe4, { y: 0.5, additive: true, opacity: 0.5 });
  },
  'deadlock.e': (K) => { // 重力捕网：钢线编织的网罩
    K.cyl(K.r, K.r, 0.06, 0x9fb0c0, { y: 0.05, opacity: 0.22 });
    K.ring(K.r, 0.08, 0xd0dbe4, { y: 0.12, additive: true, opacity: 0.8 });
    for (let i = 0; i < 4; i++) K.ring(K.r * (0.4 + i * 0.18), 0.04, 0x9fb0c0, { y: 0.3 + i * 0.28, opacity: 0.55 });
    K.spin(-0.8); K.light(0x9fb0c0, 2.0, 12, { y: 0.6 });
  },
  'deadlock.x': (K) => { // 断魂索道：巨型钢索构成的牢笼
    K.cyl(K.r, K.r, 3.0, 0x9fb0c0, { y: 1.5, open: true, opacity: 0.22, additive: true });
    K.ring(K.r, 0.12, 0xd0dbe4, { y: 0.16, additive: true, opacity: 0.85 });
    for (let i = 0; i < 8; i++) K.box(0.06, 3.0, 0.06, 0xd0dbe4, { x: Math.cos(i * 0.785) * K.r * 0.82, y: 1.5, z: Math.sin(i * 0.785) * K.r * 0.82, opacity: 0.65, basic: false, roughness: 0.3, metalness: 0.7 });
    K.spin(0.3); K.light(0x9fb0c0, 2.6, 16, { y: 1.5 });
  },

  // ───────────── 维斯 Vyse ─────────────
  'vyse.c': (K) => { // 剃刀藤蔓：金属紫色藤蔓丛
    K.cyl(K.r, K.r, 0.05, 0xa06ad0, { y: 0.04, opacity: 0.22 });
    K.ring(K.r, 0.08, 0xd0a8ff, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 6; i++) K.cone(0.1, 1.2, 0xd0a8ff, { x: Math.cos(i * 1.047) * K.r * 0.5, y: 0.6, z: Math.sin(i * 1.047) * K.r * 0.5, rz: Math.cos(i) * 0.4, additive: true, opacity: 0.7 });
    K.light(0xa06ad0, 2.2, 12, { y: 0.6 }); K.flicker();
  },
  'vyse.q': (K) => { // 裁断：泛着冷光的金属巨墙
    const L = K.ef.length || 8;
    K.box(L, 2.4, 0.2, 0xa06ad0, { y: 1.2, opacity: 0.5, basic: false, roughness: 0.3, metalness: 0.75, double: true });
    for (let i = 0; i < 5; i++) K.box(L / 5 * 0.7, 2.2, 0.26, 0xd0a8ff, { x: -L / 2 + (i + 0.5) * L / 5, y: 1.2, opacity: 0.45, basic: false, roughness: 0.25, metalness: 0.8 });
    K.box(L + 0.06, 0.09, 0.32, 0xe8d0ff, { y: 2.4, opacity: 0.8 });
  },
  'vyse.e': (K) => { // 弧光玫瑰：绽放的紫色电弧花
    K.sphere(0.4, 0xd0a8ff, { y: 1.3, opacity: 0.85, additive: true });
    for (let i = 0; i < 5; i++) K.ring(0.42 + i * 0.1, 0.03, 0xa06ad0, { y: 1.3, rx: i * 0.7, ry: i * 0.5, additive: true, opacity: 0.7 });
    K.light(0xd0a8ff, 3.6, 18, { y: 1.3 });
  },
  'vyse.x': (K) => { // 铁棘禁园：环形金属荆棘之园
    K.cyl(K.r, K.r, 0.06, 0xa06ad0, { y: 0.05, opacity: 0.22 });
    K.ring(K.r, 0.12, 0xd0a8ff, { y: 0.14, additive: true, opacity: 0.85 });
    K.ring(K.r * 0.72, 0.06, 0xa06ad0, { y: 0.2, additive: true, opacity: 0.6 });
    for (let i = 0; i < 10; i++) K.cone(0.12, 1.6, 0xd0a8ff, { x: Math.cos(i * 0.628) * K.r * 0.86, y: 0.8, z: Math.sin(i * 0.628) * K.r * 0.86, additive: true, opacity: 0.65 });
    K.light(0xa06ad0, 3.0, 16, { y: 1.0 }); K.spin(0.4);
  },

  // ───────────── 禁灭 Veto ─────────────
  'veto.c': (K) => { // 涡流折跃：旋转的品红涡流
    K.ring(0.6, 0.06, 0xd04a9a, { y: 0.2, additive: true, opacity: 0.85 });
    K.ring(0.36, 0.05, 0xff9ad0, { y: 0.5, additive: true, opacity: 0.7 });
    K.sphere(0.3, 0xff9ad0, { y: 1.0, opacity: 0.6, additive: true });
    K.spin(2.2);
  },
  'veto.q': (K) => { // 裂变残片：品红碎片向四周迸散
    K.cyl(K.r, K.r, 0.05, 0xd04a9a, { y: 0.04, opacity: 0.22 });
    K.ring(K.r, 0.07, 0xff9ad0, { y: 0.1, additive: true, opacity: 0.8 });
    for (let i = 0; i < 6; i++) K.box(0.12, 0.12, 0.24, 0xff9ad0, { x: Math.cos(i * 1.047) * K.r * 0.55, y: 0.5, z: Math.sin(i * 1.047) * K.r * 0.55, rx: i, ry: i * 1.2, additive: true, opacity: 0.8 });
    K.light(0xd04a9a, 2.4, 12, { y: 0.6 });
  },
  'veto.e': (K) => { // 噬源体：缠绕周身的品红触须
    K.cyl(0.55, 0.8, 2.2, 0xd04a9a, { y: 1.1, open: true, opacity: 0.3, additive: true });
    for (let i = 0; i < 4; i++) K.ring(0.5, 0.04, 0xff9ad0, { y: 0.5 + i * 0.42, rx: 0.35, ry: i * 0.8, additive: true, opacity: 0.6 });
    K.sphere(0.22, 0xffd0e8, { y: 1.3, opacity: 0.7, additive: true });
    K.spin(1.2); K.light(0xd04a9a, 2.4, 10, { y: 1.2 });
  },
  'veto.x': (K) => { // 完全进化：蝶翼般的品红进化光环
    K.ring(0.9, 0.08, 0xff9ad0, { y: 1.3, additive: true, opacity: 0.85 });
    K.ring(1.2, 0.05, 0xd04a9a, { y: 0.9, rx: 0.6, additive: true, opacity: 0.65 });
    K.ring(1.2, 0.05, 0xd04a9a, { y: 0.9, rx: -0.6, additive: true, opacity: 0.65 });
    K.cyl(0.66, 0.9, 2.6, 0xd04a9a, { y: 1.3, open: true, opacity: 0.22, additive: true });
    K.light(0xff9ad0, 2.8, 14, { y: 1.3 }); K.spin(0.9);
  },
};

export function buildPerSkillFx(ef, g, mats, matFn) {
  const builder = ef && ef.fx ? PER_SKILL_FX[ef.fx] : null;
  if (!builder) return false;
  const K = makeKit(g, mats, matFn, ef);
  builder(K);
  return true;
}

export const PER_SKILL_FX_COUNT = Object.keys(PER_SKILL_FX).length;