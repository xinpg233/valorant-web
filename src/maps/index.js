// S11 全部 13 张地图数据注册表（首图亚海悬城 + 其余 12 张）
import { ASCENT } from './ascent.js?v=262f5484';
import { BIND } from './bind.js?v=a905bd3f';
import { HAVEN } from './haven.js?v=5607aad3';
import { SPLIT } from './split.js?v=36ef04b5';
import { ICEBOX } from './icebox.js?v=5efda2e1';
import { BREEZE } from './breeze.js?v=6742a37d';
import { FRACTURE } from './fracture.js?v=9837a920';
import { PEARL } from './pearl.js?v=e627b481';
import { LOTUS } from './lotus.js?v=14d6f3db';
import { SUNSET } from './sunset.js?v=304fc023';
import { ABYSS } from './abyss.js?v=3c663af7';
import { SALT_MINE } from './saltmine.js?v=7a071709';
import { TIANSHU } from './tianshu.js?v=a2ded39f';

export const MAP_DEFS = {
  ascent: ASCENT, bind: BIND, haven: HAVEN, split: SPLIT, icebox: ICEBOX, breeze: BREEZE,
  fracture: FRACTURE, pearl: PEARL, lotus: LOTUS, sunset: SUNSET, abyss: ABYSS,
  saltmine: SALT_MINE, tianshu: TIANSHU,
};

export function getMapDef(id) { return MAP_DEFS[id] || null; }
export function mapDefIds() { return Object.keys(MAP_DEFS); }
export { ASCENT, BIND, HAVEN, SPLIT, ICEBOX, BREEZE, FRACTURE, PEARL, LOTUS, SUNSET, ABYSS, SALT_MINE, TIANSHU };