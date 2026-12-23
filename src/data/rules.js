// 规则常量（国服口径；数值来源 docs/提示词_v4.md §八 + 官方机制）
// S6/S8 的对局状态机与经济/移动/散布/状态系统统一引用本文件。

export const TIMERS = {
  buy: 30,            // 购买阶段（秒）
  firstBuy: 45,       // 半场首回合 / 决胜局购买阶段 45 秒（官方 Unrated 规则）
  round: 100,         // 回合时长 1:40（官方：100 秒）
  plant: 4,           // 下包
  spike: 45,          // 爆能器引爆倒计时
  defuse: 7,          // 完整拆包
  defuseHalf: 3.5,    // 半拆（松手后保留进度、未完成前可再继续）
  postRound: 7,       // 回合结算展示
  overtimeBuy: 30,
};

export const RULES = {
  hp: 100,
  roundsToWin: 13,        // 先到 13 分胜
  halfRounds: 12,         // 12 回合后换边
  overtimeScore: 12,      // 12-12 进入加时
  otWinDiff: 2,           // 加时净胜 2 分
  otRoundsPerHalf: 3,     // 加时每半场 3 回合后换边（单回合半场制：1 回合换边）
  otCredits: 5000,        // 加时每回合发 5000
  swiftRoundsToWin: 5,    // 极速模式先 5 胜（9 局 5 胜）
  swiftHalfRounds: 4,     // 极速模式每半场 4 回合，4-4 进入决胜局
  endgameCredits: 5000,   // 普通模式 12-12 / 极速 4-4 决胜局每人 5000
  tdmSeconds: 540,        // 死斗 9 分钟
  tdmKills: 40,           // 死斗 40 杀
  tdmRespawn: 3.0,        // 死斗重生延迟（秒）
  tdmPostRound: 2.2,      // 死斗结算展示（秒）
  maxBuyCredits: 9000,
  // 官方坠落伤害：约 8m 开始 15 点，17m 达到致命 100 点，无视护盾
  fallStart: 8,
  fallMinDamage: 15,
  fallLethal: 17,
  fallMaxDamage: 100,
};

export const ECONOMY = {
  start: 800,
  max: 9000,
  kill: 200,
  plant: 300,
  defuse: 0,         // 官方信用点表：拆包不给信用点（只给 1 点终极点数）
  win: 3000,
  lossStreak: [1900, 2400, 2900], // 连败 1 / 2 / 3+ 场
  otLoss: 1900,
  otWin: 3000,
  ultPointsKill: 1,
  ultPointsDeath: 1,
  ultPointsSpike: 1,     // 下包 / 拆包 +1
  ultPointsOrb: 1,       // 拾取终极技能宝珠 +1（每回合场上 2 颗）
  orbsPerRound: 2,
  // 半场换边后经济重置为起始值（新半场 800）
  halfReset: 800,
};

// 移速（米/秒）与受击 / 状态修正
export const MOVEMENT = {
  run: 6.75,            // 基础奔跑
  walkMul: 0.56,        // 静步 ≈3.78
  crouchMul: 0.36,      // 蹲走 ≈2.43
  neonRun: 9.11,        // 霓虹充能疾驰
  hitSlowMul: 0.275,    // 受击减速（tagging）：减速 72.5% 移速 → 剩余 27.5%（提示词 §8.3）
  hitSlowTime: 1.0,     // 受击减速持续时间（秒，命中瞬间触发，短暂减速）
  slowFieldMul: 0.5,    // 减速场
  gravity: 22,
  jumpVel: 7.0,
  stepHeight: 0.45,
  playerRadius: 0.38,
  playerHeight: 1.8,
  eyeHeight: 1.62,
  crouchHeight: 1.15,
  crouchEyeHeight: 1.0,
  crouchTransition: 0.15,
  airControl: 0.35,
  footstepStride: 2.2,  // 跑步脚步间隔（米/步；6.75 m/s ≈ 3 步/秒）
  footstepRange: 50,    // 跑步脚步声可闻半径（米，官方开发者沟通/社区实测约 50m；v4 原写约 25m）；静步 / 蹲走无声
  wallTagSlowMul: 0.75, // 隔墙命中受击减速剩余速度（穿透减速 25% → 剩 75%，补丁 1.02）
  yawDegPerCount: 0.07, // 灵敏度 1.0 时每鼠标计数转动角度（度）；视角固定水平 FOV 103°（16:9）
  fixedFovH: 103,       // 官方固定水平视野（16:9 下 = 垂直 70.53°）
  landSoundMinFall: 3.0,// 落地速度阈值（m/s），高于此值落地有声
};

// 射击散布 / 后坐力（度）。moveMul 见 weapons.js 每把武器的 {walk, run}。
export const SPREAD = {
  // ── 官方 9.10 / 11.08 / 12.09 之后的枪械散布模型（加法度数） ──
  moveDeadzone: 0.275,       // 移速 < 27.5% 不计移动不精准
  crouchBonus: 0.15,         // 兼容旧接口：蹲下 15% 精准加成（实际数值取武器表 crouched 列）
  landingPenaltyDeg: 7,      // 腾空落地后追加 7° 散布
  landingPenaltyDur: 0.225,  // 落地惩罚持续 0.225 秒
  gunRecoveryTime: 0.4,      // 步枪连射恢复时间（秒，官方 Vandal 0.375~0.4）
  sprayDecayDelay: 0.08,     // 停火多久后开始回落
  sprayShots: { rifle: 12, smg: 10, sidearm: 8, machinegun: 22, shotgun: 1, sniper: 1 },
  protectedBullets: { vandal: 6, feral: 6, phantom: 8, spectre: 5, stinger: 6, bulldog: 6, odin: 6, ares: 6 },
  yawSwitchSec: { vandal: 0.6, feral: 0.6, phantom: 0.6, bulldog: 0.6, odin: 0.55, ares: 0.55, spectre: 0.28, stinger: 0.28 },
  yawSwitchChance: 0.10,     // 11.08：步枪横向偏转每隔约 0.6 秒有 10% 概率反向
  runRecoilMul: 1.8,         // 奔跑时垂直后坐力倍率（Phantom/Spectre/Vandal；其他按类别略低）
  shotgunPelletSpread: 2.8,  // 兼容旧字段（霰弹弹丸扩散由武器 max 散布驱动）
  wallPen: { 低: 0.0, 中: 0.5, 高: 1.0 }, // 穿墙伤害衰减（低=不穿，中=减半，高=全额）
  // 后坐力基础（度/发，按类别；实际由 WeaponSystem 的弹道图与随机摆动生成）
  recoil: {
    rifle: { pitch: 0.58, yaw: 0.26, adsMul: 0.86, crouchYawMul: 0.85 },
    smg: { pitch: 0.38, yaw: 0.24, adsMul: 0.84, crouchYawMul: 0.85 },
    sidearm: { pitch: 0.48, yaw: 0.20, adsMul: 0.86, crouchYawMul: 0.85 },
    shotgun: { pitch: 0.90, yaw: 0.30, adsMul: 0.9, crouchYawMul: 0.85 },
    sniper: { pitch: 1.60, yaw: 0.35, adsMul: 0.90, crouchYawMul: 0.85 },
    machinegun: { pitch: 0.44, yaw: 0.28, adsMul: 0.86, crouchYawMul: 0.85 },
  },
  recoilRecoverRate: 8.0,    // 停火后相机后坐力回正速度（指数）
};

// 伤害倍率
export const DAMAGE = {
  headMul: 3.0,           // 爆头 ×3（武器表已直接给出爆头数值）
  legMul: 0.85,           // 腿部 ×0.85（同上，表为最终值）
  armorAbsorb: 1.0,       // 护甲先扣护盾
  regenDelay: 7.0,        // 再生甲脱战恢复延迟（秒）
  regenRate: 12,          // 每秒恢复护盾
};

// 14 种状态效果（提示词 §八 状态列表）
export const STATUS = {
  blind:      { name: '致盲',   dur: 1.5, desc: '屏幕白屏/黑屏，视野受限' },
  concussed:  { name: '震荡',   dur: 2.0, desc: '视角抖动、移动减速、无法开火' },
  slow:       { name: '减速',   dur: 2.0, desc: '移速降低、射速/精度下降' },
  vulnerable: { name: '易伤',   dur: 2.0, desc: '受到伤害提高' },
  suppressed: { name: '压制',   dur: 8.0, desc: '技能禁用、终极技能封锁' },
  decay:      { name: '腐坏',   dur: 4.0, desc: '生命上限持续扣减' },
  deafened:   { name: '致聋',   dur: 2.0, desc: '听不到脚步与枪声' },
  nearsighted:{ name: '视野收缩', dur: 2.0, desc: '只能看清近距离目标' },
  rooted:     { name: '束缚',   dur: 2.0, desc: '无法移动（可转向与开火）' },
  revealed:   { name: '揭露',   dur: 3.0, desc: '轮廓被标记' },
  levitate:   { name: '悬浮',   dur: 2.0, desc: '被抬升、无法自由移动' },
  invulnerable:{ name: '无敌',  dur: 1.5, desc: '免疫伤害' },
  buffed:     { name: '作战强化', dur: 8.0, desc: '射速/后坐力/移速增益' },
  haste:      { name: '加速',   dur: 3.0, desc: '移速提高' },
};

// 默认对局配置
export const MATCH_DEFAULTS = { mode: 'unrated', mapId: 'ascent', teamSize: 5, aiDifficulty: 'normal' };

// 模式定义（大厅可选）
export const MODES = [
  { id: 'unrated', name: '普通模式', desc: '先到 13 分，12 回合换边，12-12 单回合决胜局', roundsToWin: 13, half: 12, ot: false, endgame: true, buy: 30, round: 100 },
  { id: 'swift', name: '极速模式', desc: '9 局 5 胜，4 回合换边，4-4 单回合决胜局', roundsToWin: 5, half: 4, ot: false, endgame: true, buy: 30, round: 100 },
  { id: 'tdm', name: '死斗模式', desc: '9 分钟 40 杀', roundsToWin: 40, half: 999, ot: false, buy: 0, round: 540 },
  { id: 'range', name: '靶场', desc: '自由练习', roundsToWin: 999, half: 999, ot: false, buy: 0, round: 99999 },
];