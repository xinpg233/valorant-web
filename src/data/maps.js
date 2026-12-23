// 13 张地图元数据（国服译名；结构要点见 docs/提示词_v4.md §五）
// 网格化生成器（S4）按 nSites 选模板：'A-B'（两包点）/ 'A-B-C'（三包点）/ 'abyss'（无边界掉崖）
// special：地图机制 —— 'teleporter'(源工重镇单向传送门) / 'rotating_door'+'breakable_door'(莲华古城) / 'void_fall'(幽邃地窟)
// theme：场景配色（天空 / 雾 / 地面 / 墙体 / 主点缀 / 次点缀）

export const MAPS = [
  { id: 'ascent', name: '亚海悬城', en: 'Ascent', nSites: 2, template: 'A-B', special: [],
    blurb: '欧式石造小镇、窄巷、吊灯、运河', theme: { sky: 0x8fbde8, fog: 0xe3e6e6, floor: 0xd8bfa9, wall: 0xe2c487, accent: 0xc2673f, second: 0x4a7fb8 } },
  { id: 'bind', name: '源工重镇', en: 'Bind', nSites: 2, template: 'A-B', special: ['teleporter'],
    blurb: '沙漠工业风、金属管道、木箱；两条单向传送门（A 旁→中路、B 长廊→B 点，30 秒冷却）', theme: { sky: 0xa9c4de, fog: 0xe8d3b0, floor: 0xc2a273, wall: 0xdbc6a0, accent: 0xc2562c, second: 0x2f8c86 } },
  { id: 'haven', name: '隐世修所', en: 'Haven', nSites: 3, template: 'A-B-C', special: [],
    blurb: '东方院落、石阶、长廊、木门', theme: { sky: 0xb7d1e6, fog: 0xd8e4ec, floor: 0x96907e, wall: 0xd3bd98, accent: 0xb03a2a, second: 0x4a7a5a } },
  { id: 'split', name: '霓虹町', en: 'Split', nSites: 2, template: 'A-B', special: [],
    blurb: '现代都市楼宇、霓虹招牌、雨夜感；中路电梯房', theme: { sky: 0x152343, fog: 0x273a5e, floor: 0x5a6578, wall: 0x6c7a98, accent: 0xff4fa0, second: 0x4fd0ff } },
  { id: 'icebox', name: '森寒冬港', en: 'Icebox', nSites: 2, template: 'A-B', special: [],
    blurb: '雪地码头、集装箱、吊机、冰面', theme: { sky: 0xa6c8de, fog: 0xcfe0ea, floor: 0xc6d6e0, wall: 0x6a8aa0, accent: 0xff5a2a, second: 0x2a7abf } },
  { id: 'breeze', name: '微风岛屿', en: 'Breeze', nSites: 2, template: 'A-B', special: [],
    blurb: '海岛沙滩、木栈道、藤蔓石墙', theme: { sky: 0x62c2ea, fog: 0xb8e6f2, floor: 0xe2cea0, wall: 0xd7c2a0, accent: 0x2a9a8a, second: 0xf2a13a } },
  { id: 'fracture', name: '裂变峡谷', en: 'Fracture', nSites: 2, template: 'A-B', special: ['two_sided_spawn'],
    blurb: '实验设施、沙地、射线走廊；上下层断裂、攻防出生点在两侧', theme: { sky: 0xbfcdd8, fog: 0xe2e6e2, floor: 0xc4ae84, wall: 0xa6a08e, accent: 0xd24a2a, second: 0x4fd0c0 } },
  { id: 'pearl', name: '深海明珠', en: 'Pearl', nSites: 2, template: 'A-B', special: [],
    blurb: '海底风格建筑、水道、贝壳装饰', theme: { sky: 0x82bde2, fog: 0xd8e6f0, floor: 0xaab4c0, wall: 0xe3d3b8, accent: 0xd9a441, second: 0x2a8f92 } },
  { id: 'lotus', name: '莲华古城', en: 'Lotus', nSites: 3, template: 'A-B-C', special: ['rotating_door', 'breakable_door'],
    blurb: '莲花遗迹、石造回廊；A 点旋转石门、B/C 间可破坏木门', theme: { sky: 0xd9c8a6, fog: 0xecdab8, floor: 0xb3a386, wall: 0xd2ae7e, accent: 0xd06a9a, second: 0x7a9a4a } },
  { id: 'sunset', name: '日落之城', en: 'Sunset', nSites: 2, template: 'A-B', special: [],
    blurb: 'LA 街区、便利店、广告牌、夕阳', theme: { sky: 0xf29a5e, fog: 0xf0c39c, floor: 0x77747a, wall: 0xcfb29e, accent: 0xe85a3a, second: 0x3a8ad0 } },
  { id: 'abyss', name: '幽邃地窟', en: 'Abyss', nSites: 2, template: 'abyss', special: ['void_fall'],
    blurb: '地下洞穴、石桥、深渊；地图边缘无护栏，掉下即死', theme: { sky: 0x1b1d3a, fog: 0x2c2f54, floor: 0x7e7f9a, wall: 0x7a7a98, accent: 0xd9567a, second: 0x8a6ad8 } },
  { id: 'saltmine', name: '盐海矿镇', en: 'Saltmine', nSites: 2, template: 'A-B', special: [],
    blurb: '盐矿小镇、木建筑、盐山', theme: { sky: 0xa8c8e0, fog: 0xd0e0ec, floor: 0xe0dcd0, wall: 0x9a7a5a, accent: 0xd9a441, second: 0x5a8a8a } },
  { id: 'tianshu', name: '天枢云阙', en: 'Tianshu', nSites: 2, template: 'A-B', special: ['gates'],
    blurb: '国服 2026 新图；中式云上楼阁、飞檐、灯笼、朱红与金', theme: { sky: 0xf5d8aa, fog: 0xf9e4c2, floor: 0xcab695, wall: 0xb2412f, accent: 0xf2c14e, second: 0x2a6a7a } },
];

export function getMap(id) { return MAPS.find(m => m.id === id) || null; }
/** 官方地图加载图（valorant-api maps.splash，1600×900）与列表横幅（listViewIcon） */
export function mapSplashPath(id) { return `assets/maps/splash/${id}.jpg`; }
export function mapLogoPath(id) { return `assets/maps/logo/${id}.png`; }
// 程序化 PBR 贴图套系（map-loader 按此选择石材/砖/冰/金属等纹理生成器）
export const SURFACE_STYLES = {
  ascent: 'mediterranean', bind: 'desert', haven: 'temple', split: 'urban', icebox: 'frozen',
  breeze: 'mediterranean', fracture: 'desert', pearl: 'mediterranean', lotus: 'temple',
  sunset: 'urban', abyss: 'cave', saltmine: 'desert', tianshu: 'temple',
};

// 每张地图光照参数（方位角/高度角为度；exposure 为 ACES 色调映射曝光；siteGlow 为包点补光强度）
export const LIGHT_RIGS = {
  ascent:      { sun: 0xffd9b0, sunI: 3.6, az: 62, el: 27, sky: 0xc2d2f2, ground: 0x8a7a8c, hemiI: 0.58, rim: 0x8fa8ff, rimI: 0.42, exp: 1.20, fogN: 120, fogF: 620, site: 0x8fc8ff, siteI: 0 },
  bind:        { sun: 0xffdc9e, sunI: 2.9, az: -52, el: 34, sky: 0xffe4c0, ground: 0x9a7450, hemiI: 0.50, rim: 0x9ab8ff, rimI: 0.28, exp: 1.04, fogN: 80, fogF: 330, site: 0xffb060, siteI: 0 },
  haven:       { sun: 0xfff1dc, sunI: 2.75, az: 145, el: 42, sky: 0xdcecff, ground: 0x7e7a6c, hemiI: 0.52, rim: 0xa8c8ff, rimI: 0.32, exp: 1.04, fogN: 90, fogF: 320, site: 0xffc080, siteI: 0 },
  split:       { sun: 0xc6d4ff, sunI: 2.5, az: 28, el: 46, sky: 0x9ab0ff, ground: 0x3a4360, hemiI: 1.9, rim: 0xff4fa0, rimI: 1.05, exp: 1.12, fogN: 80, fogF: 330, site: 0xffb0cc, siteI: 2.5 },
  icebox:      { sun: 0xf0f8ff, sunI: 2.35, az: 70,  el: 40, sky: 0xd8ecff, ground: 0x8a9aaa, hemiI: 0.58, rim: 0xbfe4ff, rimI: 0.38, exp: 1.02, fogN: 70, fogF: 270, site: 0x80d0ff, siteI: 0 },
  breeze:      { sun: 0xfff0cc, sunI: 2.95, az: -35, el: 46, sky: 0x9fe0f8, ground: 0x9a8a6a, hemiI: 0.56, rim: 0x9ae0ff, rimI: 0.34, exp: 1.07, fogN: 110, fogF: 380, site: 0x40d0c0, siteI: 0 },
  fracture:    { sun: 0xffe6bc, sunI: 2.55, az: 110, el: 38, sky: 0xffe0b8, ground: 0x8a7a68, hemiI: 0.45, rim: 0x90d8d0, rimI: 0.35, exp: 1.02, fogN: 80, fogF: 290, site: 0x4fd0c0, siteI: 5 },
  pearl:       { sun: 0xffd8b0, sunI: 2.45, az: 60,  el: 36, sky: 0x8fb8d8, ground: 0x4a6a7a, hemiI: 0.42, rim: 0x8fd0ff, rimI: 0.38, exp: 1.01, fogN: 75, fogF: 270, site: 0xffc060, siteI: 5 },
  lotus:       { sun: 0xffe8c4, sunI: 2.7, az: 130, el: 40, sky: 0xffe8c8, ground: 0x8a7a5a, hemiI: 0.48, rim: 0xd8c0ff, rimI: 0.30, exp: 1.03, fogN: 90, fogF: 300, site: 0xff8ab0, siteI: 4 },
  sunset:      { sun: 0xffbf8a, sunI: 2.75, az: -76, el: 23, sky: 0xffd2a8, ground: 0x4a3238, hemiI: 0.52, rim: 0x7a9cff, rimI: 0.5, exp: 1.08, fogN: 90, fogF: 330, site: 0xff7040, siteI: 7 },
  abyss:       { sun: 0xc8d4ff, sunI: 2.45, az: 40,  el: 62, sky: 0xa0b0ff, ground: 0x3d3b5a, hemiI: 1.05, rim: 0x9a6aff, rimI: 1.15, exp: 1.16, fogN: 65, fogF: 270, site: 0xb070ff, siteI: 20 },
  saltmine:    { sun: 0xfff1da, sunI: 2.85, az: 55,  el: 44, sky: 0xdcecff, ground: 0x9a8a78, hemiI: 0.56, rim: 0xa0c8ff, rimI: 0.32, exp: 1.05, fogN: 100, fogF: 350, site: 0xffc060, siteI: 0 },
  tianshu:     { sun: 0xffe4ae, sunI: 2.85, az: -120, el: 40, sky: 0xffe8c8, ground: 0x8a4a3a, hemiI: 0.54, rim: 0xffd080, rimI: 0.48, exp: 1.05, fogN: 95, fogF: 340, site: 0xff8050, siteI: 6 },
};
