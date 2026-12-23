// S16.64 自研「舒适枪感」层（只作用于真人玩家；AI/官方散布规则不变）
// 设计目标：不逐把照搬官方后坐力表，而是按类别给一套「好压、好收、不飘、反馈足」的手感：
//   · 垂直后坐上抬温和且有上限（长按不会把准星顶到天上），停火后快速回正
//   · 水平摆动改成平滑的正弦摆，不再随机反向抽搐
//   · 移动/腾空/落地散布打折，跑打也能摸到人；连射扩散略收
//   · 第一人称枪模冲量更有劲、回弹更快（短促顿挫而不是拖泥带水）
export const FEEL = {
  // 散布舒适系数（相对官方数值的倍率）
  movement: 0.55,     // 移动不精准 ×0.55
  air: 0.50,          // 腾空 ×0.5
  landing: 0.50,      // 落地惩罚 ×0.5
  bloom: 0.85,        // 连射扩散累积 ×0.85

  // 后坐力回正
  recoverDelay: 0.13, // 持续连射期间不回正（射速间隔约 0.1~0.114s），松手 0.13s 后开始快速回正
  recoverRate: 12.0,  // 回正速度（指数）
  protectedBullets: 5, // 前 5 发只有垂直上抬、不横摆，给玩家稳定的起手

  // 按武器类别的舒适后坐力参数（度/发）
  recoil: {
    rifle:      { pitch: 0.34, yaw: 0.15, adsMul: 0.72, cap: 4.4 },
    smg:        { pitch: 0.24, yaw: 0.13, adsMul: 0.72, cap: 3.4 },
    sidearm:    { pitch: 0.40, yaw: 0.14, adsMul: 0.78, cap: 4.0 },
    shotgun:    { pitch: 0.72, yaw: 0.20, adsMul: 0.82, cap: 5.2 },
    sniper:     { pitch: 1.05, yaw: 0.22, adsMul: 0.84, cap: 5.8 },
    machinegun: { pitch: 0.27, yaw: 0.16, adsMul: 0.74, cap: 4.6 },
  },
  // 垂直上抬节奏：起手稳、中段略抬、后段回落成平台
  pitchPattern: [0.82, 0.92, 0.98, 1.02, 1.05, 1.04, 1.02, 1.0, 1.0, 0.98, 0.97, 0.96],

  // 第一人称枪模后坐弹簧
  viewKick: {
    kick: 0.68, kickCap: 1.5, z: 0.058,
    pitch: 0.048, pitchCap: 0.16,
    yaw: 0.024, yawCap: 0.085,
    roll: 0.045, rollCap: 0.13,
    recover: { kick: 15, pitch: 12.5, yaw: 11, roll: 10 },
  },
};

/** 取某武器类别的舒适后坐力配置（未知类别按步枪处理） */
export function feelRecoil(category) {
  return FEEL.recoil[category] || FEEL.recoil.rifle;
}

/** 该武器在舒适层下是否走自动连射横摆逻辑（仅自动武器） */
export function isAutoComfort(weapon) {
  return !!weapon && weapon.fireMode === 'auto';
}

/** 第一人称枪模开火冲量（供 weapon-model.js 与测试共用） */
export function feelKickPulse(n = 0) {
  const k = FEEL.viewKick;
  const yawJ = Math.sin(n * 2.399963) * k.yaw;
  const rollJ = Math.sin(n * 1.713 + 0.6) * k.roll;
  const pitchJ = 0.94 + 0.14 * Math.sin(n * 1.37);
  return { kick: k.kick, z: k.z, yaw: yawJ, roll: rollJ, pitch: k.pitch * pitchJ };
}