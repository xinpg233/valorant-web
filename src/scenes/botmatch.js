// S9 对局场景（?dev=botmatch&map=ascent[&sim=1][&short=1]）
// ── 目标 ────────────────────────────────────────────────────────────────
// 把 core/bot.js 的 10 人 AI 对局接入渲染：亚海悬城地图 + 三渲二特工模型 + 第一人称高精度原皮枪模 +
// 枪口火光/曳线/命中反馈/受击红屏/击杀播报/小地图/比分计时/下包拆包进度/阵亡观战/AI 导演镜头 + 回合结算。
//  · 默认（不带 sim）：第一人称操作 team0 的 t0_p1，其余 9 人为 AI；点击画面锁定鼠标。
//  · &sim=1：全部 10 人由 AI 操控，自动导播切镜头观战（可按 A/D 切换焦点，P 暂停）。
//  · &short=1：短局配置（便于测试与截图）：先赢 2 回合 / 1 回合换边 / 购买 3s / 回合 50s / 爆能器 25s。

import * as THREE from 'three';
import { getMapDef } from '../maps/index.js?v=406f6173';
import { buildGridMap } from '../maps/map-loader.js?v=f2155c60';
import { applyMapLighting } from '../render/map-lighting.js?v=48e6f86a';
import { mergeStaticMeshes } from '../render/static-batch.js?v=3f4bbb89';
import { buildNav } from '../core/nav.js?v=c6c4363b';
import { createBotMatch } from '../core/bot.js?v=15667429';
import { getMap } from '../data/maps.js?v=3dc3b66c';
import { getWeapon } from '../data/weapons.js?v=26236046';
import { getAgent, AGENTS } from '../data/agents.js?v=8873bf1a';
import { PlayerController, hfovToVfov, requestPointerLockRaw } from '../core/player-controller.js?v=9052bb5c';
import { applyKeybinds } from '../core/keybinds.js?v=121ffdd6';
import { MOVEMENT, RULES } from '../data/rules.js?v=277ed842';
import { raycastWorld } from '../core/collision.js?v=71e04303';
import { Minimap } from '../maps/minimap.js?v=e417dae6';
import { WeaponViewModel, applyWeaponEnvironment } from '../weapons/weapon-model.js?v=91da9e1c';
import { buildAgentAvatar } from '../agents/agent-model-v3.js?v=99c55d0b';
import { createBuyMenu } from '../ui/buy-menu.js?v=425b93fd';
import { drawSkillIcon } from '../ui/skill-icons.js?v=bc541e34';
import { skillIconPath } from '../ui/agent-portraits.js?v=af888040';
import { buildPerSkillFx } from '../ui/skill-fx-per.js?v=11b8a08e';
import { createIsoWallOfficial, preloadIsoWallOfficial } from '../agents/iso-wall-official.js?v=75fab36c';
import { createBuyBarrier } from './buy-barrier.js?v=b1a9c6cd';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCascade } from './cascade-runtime.js?v=156fce05';
import { createValorFx } from './valorstrike-fx.js?v=18cf595b';
import { SLOT_INFO, hasStatus, statusList, canUseSkills, moveSpeedMul, altModeFor } from '../agents/skills.js?v=1cb7fcf9';
import { createAudio } from '../audio/audio.js?v=d2878e99';
import { drawWeaponIcon } from '../ui/weapon-icons.js?v=ea13e011';
import { agentAvatarHTML, agentFullPath, agentIconPath } from '../ui/agent-portraits.js?v=af888040';
import { saveGame } from '../core/save.js?v=49087fc8';
import { applyCompetitiveResult } from '../core/competitive-rank.js?v=cd848694';
import { appNav } from '../core/app-nav.js?v=5e27eeee';
import { isTouchDevice } from '../core/device.js?v=27497164';
import { createTouchControls } from '../ui/touch-controls.js?v=7f8d1cc4';
import { applyCrosshair, setCrosshairBloom } from '../ui/crosshair.js?v=01da1306';
import { applyTouchLayout, getTouch } from '../ui/touch-layout.js?v=addb4d65';
import {
  ESC_END_CSS, ESC_HTML, END_HTML, escRowHTML, endCardsHTML,
  summaryOverviewHTML, summaryScoreboardHTML, summaryTimelineHTML, summaryPerfHTML,
} from '../ui/match-overlays.js?v=02080813';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

const REASON_CN = { elimination: '歼灭敌方', defuse: '爆能器已拆除', detonation: '爆能器引爆', timeout: '回合时间耗尽', surrender: '队伍投降，对局结束' };
const AGENT_CN = (id) => { const a = getAgent(id); return a ? a.name : id; };

const CSS = `
#bm-root{position:fixed;inset:0;pointer-events:none;z-index:6;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;color:#ece8e1;user-select:none;-webkit-user-select:none;overflow:hidden}
#bm-root *{box-sizing:border-box}
.bm-hide{display:none !important}
/* 顶栏比分 */
#bm-top{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:stretch;height:54px;filter:drop-shadow(0 4px 12px rgba(0,0,0,.55));white-space:nowrap}
#bm-top .bm-side{width:244px;display:flex;align-items:center;gap:10px;padding:0 22px;font-size:13px;letter-spacing:1.5px;font-weight:700}
#bm-top .bm-side.l{justify-content:flex-end;background:linear-gradient(90deg,rgba(18,41,40,.35),rgba(18,46,44,.93));border-bottom:2px solid #3ff0c8;clip-path:polygon(0 0,100% 0,94% 100%,0 100%)}
#bm-top .bm-side.r{justify-content:flex-start;background:linear-gradient(270deg,rgba(54,19,24,.35),rgba(64,21,27,.93));border-bottom:2px solid #ff4655;clip-path:polygon(0 0,100% 0,100% 100%,6% 100%)}
#bm-top .bm-side b{font-size:30px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1}
#bm-top .bm-side.l b{color:#3ff0c8}#bm-top .bm-side.r b{color:#ff6572}
#bm-top .bm-tag{font-size:11px;font-weight:800;letter-spacing:1px;padding:2px 7px;border-radius:2px;background:rgba(236,232,225,.16);color:#ece8e1}
#bm-top .bm-alive{font-size:11px;opacity:.8;letter-spacing:1px;font-weight:600}
#bm-clock{width:118px;background:linear-gradient(180deg,rgba(11,19,27,.96),rgba(15,25,35,.9));display:flex;flex-direction:column;align-items:center;justify-content:center;border-bottom:2px solid rgba(236,232,225,.55)}
#bm-timer{font-size:26px;font-weight:900;letter-spacing:1px;line-height:1.05;font-variant-numeric:tabular-nums}
#bm-clock small{font-size:10px;letter-spacing:2px;opacity:.72;margin-top:2px}
#bm-clock.urgent #bm-timer{color:#ff4655}
/* 小地图 */
#bm-minimap{position:absolute;left:22px;top:88px;padding:8px;background:linear-gradient(160deg,rgba(13,21,29,.82),rgba(11,17,24,.62));border:1px solid rgba(236,232,225,.14);border-left:3px solid rgba(63,240,200,.75);backdrop-filter:blur(4px)}
#bm-minimap canvas{display:block}
#bm-loc{margin-top:5px;font-size:11px;letter-spacing:2px;color:rgba(236,232,225,.82);text-align:center}
/* 左下生命/护甲 */
#bm-vitals{position:absolute;left:34px;bottom:30px;display:flex;align-items:flex-end;gap:16px;text-shadow:0 2px 8px rgba(0,0,0,.75)}
#bm-vitals .hpn{font-size:46px;font-weight:900;line-height:.9;font-variant-numeric:tabular-nums}
#bm-vitals .shn{font-size:26px;font-weight:800;line-height:1;color:#7fd8ff;font-variant-numeric:tabular-nums;padding-bottom:2px}
#bm-vitals .lbl{font-size:10px;letter-spacing:2px;opacity:.72;font-weight:700}
#bm-vitals .vcol{display:flex;flex-direction:column;gap:3px}
#bm-vitals .bar{width:132px;height:5px;background:rgba(0,0,0,.45);margin-top:3px;overflow:hidden}
#bm-vitals .bar i{display:block;height:100%;width:100%;background:#ece8e1;transition:width .12s linear}
/* 右下武器 */
#bm-weapon{position:absolute;right:34px;bottom:28px;text-align:right;text-shadow:0 2px 8px rgba(0,0,0,.8)}
#bm-weapon .wn{font-size:13px;letter-spacing:3px;font-weight:800;opacity:.88}
#bm-weapon .ammo{font-size:40px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;margin-top:2px}
#bm-weapon .ammo small{font-size:20px;font-weight:700;opacity:.62;margin-left:4px}
#bm-weapon .rhint{font-size:11px;letter-spacing:2px;color:#ffcf6a;height:14px}
/* 准星 & 命中标记 */
#bm-cross{position:absolute;left:50%;top:50%;width:0;height:0;--gap:5px}
#bm-cross i{position:absolute;background:var(--ch,#59ffc8);box-shadow:0 0 0 1px rgba(8,16,14,.55)}
#bm-cross i.t,#bm-cross i.b{width:2px;height:7px;left:-1px}
#bm-cross i.l,#bm-cross i.r{height:2px;width:7px;top:-1px}
#bm-cross i.t{top:calc(-7px - var(--gap))}
#bm-cross i.b{top:var(--gap)}
#bm-cross i.l{left:calc(-7px - var(--gap))}
#bm-cross i.r{left:var(--gap)}
#bm-cross.dark i{background:#fff}
#bm-hitmark{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0;transition:opacity .06s linear}
#bm-hitmark.show{opacity:1}
#bm-hitmark i{position:absolute;left:-3px;top:-1px;width:6px;height:2px;background:#fff;transform-origin:3px 1px;box-shadow:0 0 2px rgba(0,0,0,.8)}
#bm-hitmark i:nth-child(1){transform:rotate(45deg) translateX(9px)}
#bm-hitmark i:nth-child(2){transform:rotate(135deg) translateX(9px)}
#bm-hitmark i:nth-child(3){transform:rotate(225deg) translateX(9px)}
#bm-hitmark i:nth-child(4){transform:rotate(315deg) translateX(9px)}
#bm-hitmark.head i{background:#ffd76a}
#bm-hitmark.kill i{background:#ff4655;width:8px;left:-4px;transform-origin:4px 1px}
#bm-hitmark.show{animation:bm-hm-pop .14s cubic-bezier(.2,1.4,.4,1)}
#bm-hitmark.head i{width:8px;left:-4px;transform-origin:4px 1px;box-shadow:0 0 4px rgba(255,190,60,.9)}
#bm-hitmark.kill i{width:10px;left:-5px;height:2.5px;transform-origin:5px 1.25px;box-shadow:0 0 5px rgba(255,70,85,.95)}
#bm-hitmark.kill::after{content:'';position:absolute;left:-15px;top:-15px;width:30px;height:30px;border:2px solid rgba(255,70,85,.9);border-radius:50%;animation:bm-hm-ring .26s ease-out forwards}
@keyframes bm-hm-pop{0%{transform:scale(1.75) rotate(10deg)}55%{transform:scale(.94) rotate(-2deg)}100%{transform:scale(1) rotate(0)}}
@keyframes bm-hm-ring{0%{transform:scale(.45);opacity:.95}100%{transform:scale(1.55);opacity:0}}
#bm-dmg{position:absolute;inset:0;box-shadow:inset 0 0 170px 50px rgba(255,40,52,.55);opacity:0;transition:opacity .18s ease-out}
#bm-dmg.show{opacity:1;transition:opacity .04s linear}
/* 击杀播报 */
#bm-feed{position:absolute;right:24px;top:86px;display:flex;flex-direction:column;align-items:flex-end;gap:5px;max-width:440px}
.bm-feed-row{display:flex;align-items:center;gap:8px;padding:5px 12px;font-size:12px;font-weight:700;letter-spacing:.5px;background:linear-gradient(270deg,rgba(18,28,37,.92),rgba(18,28,37,.55));border-right:3px solid #3ff0c8;animation:bmFeedIn .16s ease-out;text-shadow:0 1px 3px rgba(0,0,0,.6);white-space:nowrap}
.bm-feed-row.mine{border-right-color:#ece8e1;background:linear-gradient(270deg,rgba(70,22,26,.95),rgba(38,20,26,.6))}
.bm-feed-row.dead{border-right-color:#ff4655}
.bm-feed-row .w{font-size:11px;opacity:.75;letter-spacing:1px;padding:1px 6px;background:rgba(236,232,225,.12);border-radius:2px}
.bm-feed-row .hs{color:#ffd76a;font-size:11px}
.bm-feed-row .k{color:#3ff0c8}.bm-feed-row .v{color:#ff6572}
.bm-feed-row.mine .k{color:#fff}
@keyframes bmFeedIn{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}
/* 中央横幅 / 提示 */
#bm-banner{position:absolute;left:50%;top:118px;transform:translateX(-50%);text-align:center;pointer-events:none;transition:opacity .25s}
#bm-banner .bmain{font-size:20px;font-weight:900;letter-spacing:5px;text-shadow:0 2px 12px rgba(0,0,0,.85)}
#bm-banner .bsub{font-size:12px;letter-spacing:2px;opacity:.85;margin-top:5px;text-shadow:0 1px 6px rgba(0,0,0,.9)}
#bm-banner.win .bmain{color:#3ff0c8}#bm-banner.lose .bmain{color:#ff6572}
#bm-banner.buy .bmain{color:#ece8e1}
#bm-channel{position:absolute;left:50%;top:63%;transform:translateX(-50%);width:320px;text-align:center;opacity:0}
#bm-channel.show{opacity:1}
#bm-channel .ct{font-size:12px;letter-spacing:3px;font-weight:800;text-shadow:0 1px 6px rgba(0,0,0,.9);margin-bottom:5px}
#bm-channel .cbar{height:7px;background:rgba(8,14,20,.72);border:1px solid rgba(236,232,225,.28);overflow:hidden}
#bm-channel .cbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff4655,#ffd76a)}
#bm-channel.defuse .cbar i{background:linear-gradient(90deg,#3ff0c8,#7fe6ff)}
#bm-channel .cs{font-size:10px;opacity:.78;margin-top:4px;letter-spacing:1px}
/* 提示条 / 观战条 */
#bm-hint{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);font-size:12px;letter-spacing:1px;padding:8px 16px;background:rgba(11,19,27,.76);border-left:3px solid #3ff0c8;white-space:nowrap;opacity:0}
#bm-specbar{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:7px 18px;background:linear-gradient(90deg,rgba(11,19,27,.86),rgba(17,28,38,.92),rgba(11,19,27,.86));border:1px solid rgba(236,232,225,.18);font-size:13px;letter-spacing:1px}
#bm-specbar b{color:#3ff0c8}#bm-specbar .sp-keys{font-size:11px;opacity:.68;letter-spacing:1px}
#bm-specbar.enemy b{color:#ff6572}
#bm-dead{position:absolute;left:50%;top:31%;transform:translateX(-50%);text-align:center;background:radial-gradient(ellipse at center,rgba(50,14,18,.86),rgba(15,18,24,.72) 72%,rgba(15,18,24,0) 100%);padding:18px 52px;border-top:1px solid rgba(255,70,85,.55);border-bottom:1px solid rgba(255,70,85,.55)}
#bm-dead .t1{font-size:28px;font-weight:900;letter-spacing:8px;color:#ff6572;text-shadow:0 2px 12px rgba(0,0,0,.8)}
#bm-dead .t2{font-size:12px;letter-spacing:2px;opacity:.85;margin-top:6px}
/* 名牌 */
.bm-plate{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform;white-space:nowrap;transition:opacity .1s;text-shadow:0 1px 4px rgba(0,0,0,.9)}
.bm-plate .nm{font-size:11px;font-weight:800;letter-spacing:.5px;padding:0 4px}
.bm-plate.ally .nm{color:#7ff5dc}.bm-plate.enemy .nm{color:#ff7b85}
.bm-plate .hb{width:58px;height:4px;background:rgba(7,12,17,.72);overflow:hidden;border:1px solid rgba(0,0,0,.35)}
.bm-plate .hb i{display:block;height:100%;width:100%;background:#3ff0c8}
.bm-plate.enemy .hb i{background:#ff4655}
.bm-plate .st{font-size:9px;font-weight:800;letter-spacing:1px;padding:1px 5px;border-radius:2px;background:rgba(255,70,85,.88);color:#fff}
.bm-plate .st.def{background:rgba(63,240,200,.9);color:#08141a}
/* 结束面板 */
#bm-end{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(11,18,26,.66),rgba(6,10,15,.88));display:flex;align-items:center;justify-content:center;pointer-events:auto}
#bm-end .panel{width:min(560px,86vw);background:linear-gradient(165deg,rgba(17,28,38,.97),rgba(10,17,24,.97));border:1px solid rgba(236,232,225,.16);border-top:3px solid #ff4655;padding:26px 34px 24px;text-align:center;box-shadow:0 24px 80px rgba(0,0,0,.55)}
#bm-end .etitle{font-size:13px;letter-spacing:6px;opacity:.72;font-weight:700}
#bm-end .escore{font-size:64px;font-weight:900;line-height:1.1;margin:6px 0 2px;font-variant-numeric:tabular-nums}
#bm-end .escore .b{color:#3ff0c8}#bm-end .escore .r{color:#ff5a68}#bm-end .escore .sep{opacity:.35;margin:0 14px;font-weight:400}
#bm-end .eres{font-size:18px;font-weight:900;letter-spacing:5px;margin-bottom:16px}
#bm-end .estats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 14px;margin:14px 0 20px;padding:14px 6px;border-top:1px solid rgba(236,232,225,.12);border-bottom:1px solid rgba(236,232,225,.12)}
#bm-end .estats div{display:flex;flex-direction:column;gap:2px}
#bm-end .estats span{font-size:10px;letter-spacing:2px;opacity:.6}
#bm-end .estats b{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}
#bm-end button{pointer-events:auto;cursor:pointer;font-family:inherit;font-size:13px;font-weight:800;letter-spacing:3px;color:#0a141c;background:#3ff0c8;border:0;padding:11px 34px;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
#bm-end button:hover{background:#6ff5d8}
#bm-end .ehint{font-size:10px;opacity:.5;margin-top:9px;letter-spacing:1px}
/* 观战/AI 演示标签 */
#bm-mode{position:absolute;right:26px;top:14px;font-size:10px;letter-spacing:2px;font-weight:800;padding:4px 9px;background:rgba(11,19,27,.72);border:1px solid rgba(236,232,225,.18);opacity:.85}
#bm-pause{position:absolute;inset:0;z-index:70;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:rgba(4,8,12,.58);backdrop-filter:blur(7px)}
#bm-pause.bm-hide{display:none}
#bm-pause .pm-card{width:392px;padding:24px 24px 18px;display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,rgba(18,26,34,.98),rgba(9,14,20,.98));border:1px solid rgba(236,232,225,.15);box-shadow:0 30px 70px rgba(0,0,0,.6)}
#bm-pause .pm-card.bm-hide{display:none}
#bm-pause .pm-kicker{font:700 11px/1 ui-monospace,monospace;letter-spacing:4px;color:#ff4655}
#bm-pause .pm-title{display:block;margin-top:6px;font-size:26px;font-weight:900;letter-spacing:2px;color:#ece8e1}
#bm-pause .pm-sub{display:block;margin-top:6px;font-size:12px;color:#8d97a3;letter-spacing:1px}
#bm-pause .pm-btn{position:relative;display:flex;align-items:center;justify-content:space-between;padding:13px 16px;font-size:14px;font-weight:800;letter-spacing:1px;color:#d8dde4;background:rgba(255,255,255,.04);border:1px solid rgba(236,232,225,.12);cursor:pointer;transition:.14s}
#bm-pause .pm-btn:hover{background:rgba(255,255,255,.1);border-color:rgba(236,232,225,.32);transform:translateX(2px)}
#bm-pause .pm-btn small{font:700 10px/1 ui-monospace,monospace;letter-spacing:2px;color:#7c8794}
#bm-pause .pm-primary{background:linear-gradient(90deg,rgba(255,70,85,.92),rgba(255,110,90,.86));border-color:transparent;color:#0b1016}
#bm-pause .pm-primary:hover{background:linear-gradient(90deg,#ff5b6b,#ff8a72)}
#bm-pause .pm-danger{color:#ff8a95}
#bm-pause .pm-foot{margin-top:6px;font-size:11px;letter-spacing:1px;color:#6f7a87;text-align:center}
#bm-pause .pm-row{display:flex;align-items:center;gap:10px;padding:7px 0;font-size:12px;color:#c7ced6}
#bm-pause .pm-row label{width:96px;flex:none;letter-spacing:.5px;color:#9aa4b0}
#bm-pause .pm-row input[type=range]{flex:1;accent-color:#ff4655}
#bm-pause .pm-row input[type=color]{width:46px;height:24px;padding:0;border:1px solid rgba(236,232,225,.25);background:none;cursor:pointer}
#bm-pause .pm-row b{width:44px;flex:none;text-align:right;font:700 12px/1 ui-monospace,monospace;color:#ece8e1}
#bm-pause .pm-keys{font-size:11px;line-height:1.7;color:#7b8694;padding:2px 0 6px}
#bm-paused{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);font-size:22px;font-weight:900;letter-spacing:8px;padding:10px 28px;background:rgba(8,14,20,.82);border:1px solid rgba(236,232,225,.2)}

/* S10 技能栏 / 状态 / 致盲 */
#bm-skills{position:absolute;left:50%;bottom:56px;transform:translateX(-50%);display:flex;gap:8px;align-items:flex-end;filter:drop-shadow(0 3px 10px rgba(0,0,0,.5))}
.bm-sk{position:relative;width:50px;height:44px;background:linear-gradient(180deg,rgba(22,30,34,.86),rgba(12,18,21,.9));border:1px solid rgba(236,232,225,.18);display:flex;align-items:center;justify-content:center;overflow:hidden}
.bm-sk canvas{width:42px;height:31px;display:block;opacity:.9}
.bm-sk .sk-img{width:40px;height:40px;object-fit:contain;display:block;opacity:.95;pointer-events:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.bm-sk .k{position:absolute;left:3px;top:1px;font-size:9px;font-weight:800;color:rgba(236,232,225,.72)}
.bm-sk .n{position:absolute;right:3px;bottom:1px;font-size:9px;font-weight:800;color:#7ff0dc;font-variant-numeric:tabular-nums}
.bm-sk .altm{position:absolute;left:3px;bottom:1px;font-size:8px;font-weight:800;color:#ffd76a;line-height:1;pointer-events:none}
.bm-sk.empty canvas{opacity:.28}.bm-sk.empty .sk-img{opacity:.28}.bm-sk.empty .k{opacity:.45}
.bm-sk.ult{border-color:rgba(255,213,106,.42);width:58px}
.bm-sk.ult .n{color:#ffd76a}
.bm-sk.ult.ready{border-color:#7ff0dc;box-shadow:0 0 12px rgba(127,240,220,.45),inset 0 0 10px rgba(127,240,220,.24);animation:bm-ultpulse 1.2s ease-in-out infinite}
.bm-sk.ult.ready .n{color:#7ff0dc}
@keyframes bm-ultpulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.35)}}
.bm-sk.cd canvas{opacity:.42}.bm-sk.cd .sk-img{opacity:.4}
#bm-status{position:absolute;left:28px;bottom:132px;display:flex;flex-wrap:wrap;gap:5px;max-width:360px}
.bm-st{font-size:10px;font-weight:700;letter-spacing:.5px;padding:2px 7px;border-radius:2px;background:rgba(32,22,24,.82);border:1px solid rgba(255,120,100,.45);color:#ffd4cc}
.bm-st.good{background:rgba(18,36,32,.82);border-color:rgba(127,240,220,.5);color:#bff8ee}
#bm-scope{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .07s linear;z-index:6}#bm-scope.show{opacity:1}#bm-scope:before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 33vh,rgba(0,0,0,.92) 33.15vh,#000 100%)}#bm-scope:after{content:'';position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(0,0,0,.85);box-shadow:0 -33vh 0 0 #000,0 33vh 0 0 #000}#bm-blind{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(255,255,255,.96),rgba(235,240,240,.9) 58%,rgba(200,210,210,.78));opacity:0;transition:opacity .08s linear;pointer-events:none}
#bm-blind.show{opacity:1}
#bm-skills-hint{position:absolute;left:50%;bottom:112px;transform:translateX(-50%);font-size:10px;color:rgba(236,232,225,.6);text-shadow:0 1px 2px #000;letter-spacing:.5px;white-space:nowrap}
`;

// S12 补充样式：原皮武器图标、击杀确认/连杀、受击方向、Tab 计分板、结算 MVP 与全员战绩
const S12CSS = `
#bm-weapon .wrow{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:2px}
#bm-weapon #bm-wicon{width:92px;height:28px;display:block;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
.bm-feed-row .wi{width:76px;height:24px;display:block;flex:0 0 auto}
.bm-feed-row.hs-row{border-right-color:#ffd76a}
.bm-feed-row.mine.hs-row{background:linear-gradient(270deg,rgba(86,52,18,.96),rgba(40,28,20,.62))}
.bm-feed-row .w{display:none}
#bm-killconf{position:absolute;left:50%;top:58.5%;transform:translate(-50%,0);display:flex;align-items:center;gap:10px;padding:6px 16px 6px 12px;background:linear-gradient(90deg,rgba(12,18,26,.0),rgba(12,18,26,.82) 16%,rgba(12,18,26,.82) 84%,rgba(12,18,26,0));opacity:0;transition:opacity .16s;white-space:nowrap}
#bm-killconf.show{opacity:1}
#bm-killconf .kc-x{width:26px;height:26px;border-radius:50%;background:#ff4655;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;box-shadow:0 0 14px rgba(255,70,85,.7)}
#bm-killconf canvas{width:84px;height:26px;display:block}
#bm-killconf .kc-name{font-size:14px;font-weight:900;letter-spacing:1.5px;color:#fff;text-shadow:0 1px 5px #000}
#bm-killconf .kc-tag{font-size:11px;font-weight:800;letter-spacing:1px;color:#ffd76a;padding:1px 6px;border:1px solid rgba(255,215,106,.6);border-radius:2px}
#bm-streak{position:absolute;left:50%;top:23%;transform:translateX(-50%) scale(.94);text-align:center;opacity:0;transition:opacity .16s,transform .16s;pointer-events:none}
#bm-streak.show{opacity:1;transform:translateX(-50%) scale(1)}
#bm-streak .s1{font-size:34px;font-weight:900;letter-spacing:10px;color:#fff;text-shadow:0 2px 0 #ff4655,0 0 26px rgba(255,70,85,.75)}
#bm-streak.ace .s1{color:#ffd76a;text-shadow:0 2px 0 #b4651a,0 0 30px rgba(255,190,70,.8)}
#bm-streak .s2{font-size:11px;letter-spacing:5px;font-weight:800;opacity:.86;margin-top:3px;text-shadow:0 1px 6px #000}
#bm-dmg-dirs{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.bm-dmg-dir{position:absolute;left:-95px;top:-95px;width:190px;height:190px;border-radius:50%;border-top:7px solid rgba(255,52,66,.95);filter:drop-shadow(0 0 8px rgba(255,40,60,.85));opacity:.95;transition:opacity .45s;clip-path:polygon(28% 0,72% 0,50% 30%);animation:bmdmgdir .45s ease-out forwards}
@keyframes bmdmgdir{0%{opacity:1;transform:rotate(var(--rot)) scale(1.16)}100%{opacity:0;transform:rotate(var(--rot)) scale(1)}}
/* Tab 计分板 */
#bm-scoreboard{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(980px,94vw);background:linear-gradient(170deg,rgba(12,19,27,.97),rgba(8,13,19,.97));border:1px solid rgba(236,232,225,.16);border-top:3px solid #ece8e1;box-shadow:0 26px 90px rgba(0,0,0,.7);padding:16px 20px 18px;z-index:20}
#bm-scoreboard .sb-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
#bm-scoreboard .sb-title{font-size:13px;font-weight:900;letter-spacing:5px;color:#ece8e1}
#bm-scoreboard .sb-title small{display:block;font-size:10px;letter-spacing:2px;opacity:.55;font-weight:600;margin-top:2px}
#bm-scoreboard .sb-score{font-size:30px;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:2px}
#bm-scoreboard .sb-score .a{color:#3ff0c8}#bm-scoreboard .sb-score .b{color:#ff5a68}#bm-scoreboard .sb-score .sep{opacity:.4;margin:0 9px}
#bm-scoreboard .sb-team{margin-top:9px}
#bm-scoreboard .sb-tt{font-size:11px;font-weight:900;letter-spacing:2px;padding:3px 8px;margin-bottom:4px;display:flex;justify-content:space-between}
#bm-scoreboard .sb-team.atk .sb-tt{background:linear-gradient(90deg,rgba(255,70,85,.34),rgba(255,70,85,.04));color:#ff8a93;border-left:3px solid #ff4655}
#bm-scoreboard .sb-team.def .sb-tt{background:linear-gradient(90deg,rgba(63,240,200,.28),rgba(63,240,200,.03));color:#8df5e2;border-left:3px solid #3ff0c8}
#bm-scoreboard table{width:100%;border-collapse:collapse;font-size:12px}
#bm-scoreboard th{font-size:9px;letter-spacing:1.5px;opacity:.5;font-weight:700;text-align:right;padding:4px 8px;border-bottom:1px solid rgba(236,232,225,.09)}
#bm-scoreboard th:nth-child(1),#bm-scoreboard td:nth-child(1),#bm-scoreboard th:nth-child(2),#bm-scoreboard td:nth-child(2){text-align:left}
#bm-scoreboard td{padding:5px 8px;border-bottom:1px solid rgba(236,232,225,.055);text-align:right;font-variant-numeric:tabular-nums}
#bm-scoreboard tr.me td{background:rgba(236,232,225,.09);font-weight:900}
#bm-scoreboard tr.dead td{opacity:.42}
#bm-scoreboard .al{display:inline-block;width:6px;height:6px;border-radius:50%;background:#3ff0c8;margin-right:6px}
#bm-scoreboard tr.dead .al{background:#697078}
#bm-scoreboard .ag{font-weight:800;color:#f3efe6}#bm-scoreboard .pn{opacity:.8}
#bm-scoreboard .tagm{font-size:9px;font-weight:800;padding:0 4px;margin-left:5px;border-radius:2px;background:rgba(236,232,225,.14);opacity:.9}
/* 结算：MVP 与全员战绩 */
#bm-end .panel{width:min(760px,92vw);max-height:92vh;overflow:auto}
#bm-end .e-mvp{display:flex;align-items:center;gap:14px;text-align:left;margin:8px 0 10px;padding:10px 14px;background:linear-gradient(90deg,rgba(255,205,92,.17),rgba(255,205,92,.03));border-left:3px solid #ffd76a}
#bm-end .e-mvp .m-ic{width:38px;height:38px;flex:0 0 auto;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe7a6,#c8891e);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;color:#2a1a02;letter-spacing:-.5px}
#bm-end .e-mvp .m-t{font-size:10px;letter-spacing:2px;color:#ffd76a;font-weight:800}
#bm-end .e-mvp .m-n{font-size:16px;font-weight:900;letter-spacing:1px}
#bm-end .e-mvp .m-s{margin-left:auto;text-align:right;font-size:11px;opacity:.85;line-height:1.45;white-space:nowrap}
#bm-end .e-mvp .m-s b{font-size:18px;color:#ffd76a}
#bm-end .e-board{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:left;margin:0 0 14px}
#bm-end .e-board .eb-col{background:rgba(0,0,0,.24);border:1px solid rgba(236,232,225,.09);padding:6px 8px 5px}
#bm-end .e-board .eb-h{font-size:10px;font-weight:900;letter-spacing:1.5px;display:flex;justify-content:space-between;padding-bottom:3px;margin-bottom:3px;border-bottom:1px solid rgba(236,232,225,.1)}
#bm-end .e-board .eb-r{display:flex;align-items:center;gap:6px;font-size:10px;padding:2px 0;opacity:.9}
#bm-end .e-board .eb-r.me{color:#ffd76a;font-weight:900;opacity:1}
#bm-end .e-board .eb-r .en{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#bm-end .e-board .eb-r b{font-variant-numeric:tabular-nums;min-width:2.1em;text-align:right}
#bm-end .estats{padding:9px 4px;margin:8px 0 12px}
#bm-end .estats b{font-size:16px}
#bm-end .e-actions{display:flex;gap:10px;justify-content:center;align-items:center}
#bm-end .e-audio{font-size:10px;opacity:.55;letter-spacing:1px;margin-top:8px}
`;

// S13 国服原版对局 HUD 视觉重做（参照 docs/refs/s12/ui_refs 实机截图与 docs/refs/s13 说明）
const S13CSS = `
/* ── 顶栏：5 头像 + 比分 + 计时 + 5 头像 ── */
#bm-top{top:10px;height:42px;display:flex;align-items:center;justify-content:center;gap:0;filter:drop-shadow(0 3px 8px rgba(0,0,0,.5));width:auto}
#bm-top .bm-team{display:flex;align-items:center;gap:8px;height:40px;width:min(300px,27vw);min-width:200px;padding:0 20px}
#bm-top .bm-team.l{justify-content:flex-end;background:linear-gradient(90deg,rgba(20,64,58,0),rgba(22,74,66,.72) 26%,rgba(22,74,66,.9));border-bottom:2px solid rgba(79,227,200,.55);clip-path:polygon(0 0,100% 0,93% 100%,0 100%)}
#bm-top .bm-team.r{justify-content:flex-start;background:linear-gradient(270deg,rgba(70,22,28,0),rgba(76,24,30,.74) 26%,rgba(76,24,30,.9));border-bottom:2px solid rgba(255,86,100,.55);clip-path:polygon(0 0,100% 0,100% 100%,7% 100%)}
#bm-top .bm-team b{font-size:27px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1;color:#f4f5f1;text-shadow:0 1px 4px rgba(0,0,0,.65);min-width:22px;text-align:center}
#bm-top .bm-avs{display:flex;align-items:center;gap:4px}
#bm-top #bm-clock{width:110px;height:40px;background:linear-gradient(180deg,rgba(9,14,20,.94),rgba(16,24,32,.86));display:flex;flex-direction:column;align-items:center;justify-content:center;border-bottom:2px solid rgba(236,232,225,.55);clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%);flex:0 0 auto}
#bm-top #bm-timer{font-size:23px;font-weight:800;letter-spacing:1px;line-height:1;color:#f4f5f1}
#bm-top #bm-clock small{font-size:8px;letter-spacing:1px;opacity:.62;margin-top:2px;font-weight:600}
#bm-top #bm-clock.urgent #bm-timer{color:#ff5562}
.bm-av{position:relative;width:28px;height:28px;flex:0 0 auto;border-radius:2px;overflow:hidden;background:#202b34;border:1px solid rgba(236,232,225,.32);display:inline-flex;align-items:center;justify-content:center;vertical-align:middle}
.bm-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 16%;display:block}
.bm-av b{font-size:11px;color:#fff;opacity:.75;font-weight:800;line-height:1}
.bm-av.dead{filter:grayscale(1) brightness(.55);opacity:.5}
.bm-av.dead::after{content:'✕';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#ff6b76;font-size:15px;font-weight:900;text-shadow:0 1px 3px #000}
#bm-top .bm-team.l .bm-av{border-color:rgba(79,227,200,.52)}
#bm-top .bm-team.r .bm-av{border-color:rgba(255,110,122,.52)}
/* ── 左上无框圆形小地图 + 报点名 ── */
#bm-minimap{left:22px;top:16px;padding:0;background:none;border:0;box-shadow:none;backdrop-filter:none;display:flex;flex-direction:column;align-items:flex-start}
#bm-minimap #bm-loc{margin:0 0 2px 2px;font-size:11px;letter-spacing:1.5px;font-weight:800;color:#f3f5f1;text-shadow:0 1px 4px rgba(0,0,0,.9)}
#bm-minimap canvas{display:block;border-radius:50%;background:radial-gradient(circle,rgba(14,22,28,.5),rgba(14,22,28,.16) 64%,rgba(14,22,28,0) 73%)}
/* ── 右上击杀播报：双色扁平条 + 头像 + 白色武器剪影 ── */
#bm-feed{right:18px;top:76px;gap:4px;max-width:560px}
.bm-feed-row{position:relative;display:flex;align-items:center;gap:5px;height:30px;padding:2px 3px;border-radius:3px;font-size:11px;font-weight:800;letter-spacing:.2px;border:0;border-right:0;background:linear-gradient(90deg,var(--kc) 0 50%,var(--vc) 50% 100%);box-shadow:0 2px 6px rgba(0,0,0,.42);animation:bmFeedIn .14s ease-out;text-shadow:0 1px 2px rgba(0,0,0,.75);white-space:nowrap;overflow:hidden}
.bm-feed-row.mine,.bm-feed-row.mine.hs-row{background:linear-gradient(90deg,var(--kc) 0 50%,var(--vc) 50% 100%);border-right:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.95),0 0 12px rgba(255,255,255,.2)}
.bm-feed-row.hs-row{border-right:0}
.bm-feed-row.dead{opacity:.88}
.bm-feed-row .kf-av{display:inline-flex;flex:0 0 auto}
.bm-feed-row .kf-av .bm-av{width:24px;height:24px;border:0;border-radius:2px;background:rgba(8,12,16,.35)}
.bm-feed-row .kf-av .bm-av b{font-size:9px}
.bm-feed-row .kf-name{color:#fff;font-size:11px;font-weight:800;max-width:92px;overflow:hidden;text-overflow:ellipsis}
.bm-feed-row .kf-k{text-align:left;min-width:30px}
.bm-feed-row .kf-v{text-align:right;min-width:30px}
.bm-feed-row .wi{width:56px;height:18px;display:block;flex:0 0 auto;filter:drop-shadow(0 1px 1px rgba(0,0,0,.55))}
.bm-feed-row .kf-hs{display:none;font-size:9px;color:#ffe08a;letter-spacing:0;font-weight:900}
.bm-feed-row.hs-row .kf-hs{display:inline}
.bm-feed-row .w{display:none}
/* ── 顶部中央回合/购买横幅：半透明队伍色色带 ── */
#bm-banner{top:64px;min-width:300px;max-width:560px;padding:6px 40px 7px;background:linear-gradient(90deg,rgba(10,16,22,0),rgba(16,25,32,.82) 12%,rgba(16,25,32,.82) 88%,rgba(10,16,22,0));border-top:1px solid rgba(236,232,225,.14);border-bottom:1px solid rgba(236,232,225,.12);transition:opacity .22s;opacity:0}
#bm-banner .bmain{font-size:21px;font-weight:900;letter-spacing:5px;color:#f5f6f2;text-shadow:0 2px 8px rgba(0,0,0,.8);line-height:1.2}
#bm-banner .bsub{font-size:11px;letter-spacing:1.5px;opacity:.92;margin-top:3px;text-shadow:0 1px 5px rgba(0,0,0,.9)}
#bm-banner.win{background:linear-gradient(90deg,rgba(24,74,66,0),rgba(24,78,69,.88) 12%,rgba(24,78,69,.88) 88%,rgba(24,74,66,0));border-top-color:rgba(79,227,200,.55);border-bottom-color:rgba(79,227,200,.38)}
#bm-banner.win .bmain{color:#f4fffb}
#bm-banner.lose{background:linear-gradient(90deg,rgba(86,24,32,0),rgba(92,26,34,.88) 12%,rgba(92,26,34,.88) 88%,rgba(86,24,32,0));border-top-color:rgba(255,110,122,.55);border-bottom-color:rgba(255,110,122,.38)}
#bm-banner.lose .bmain{color:#fff2f3}
#bm-banner.buy{background:linear-gradient(90deg,rgba(10,16,22,0),rgba(14,22,28,.78) 14%,rgba(14,22,28,.78) 86%,rgba(10,16,22,0));border-top-color:rgba(236,232,225,.16);border-bottom-color:rgba(236,232,225,.1)}
/* ── 底部中央：官方圆形击杀徽章 + 中文标签 + 进度条（不再中央弹窗） ── */
#bm-killconf{position:absolute;left:50%;top:auto;bottom:118px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:0;padding:0;background:none;opacity:0;transition:opacity .16s;white-space:nowrap;pointer-events:none;filter:drop-shadow(0 2px 6px rgba(0,0,0,.65));z-index:6}
#bm-killconf.show{opacity:1}
#bm-killconf .kc-inner{display:flex;flex-direction:column;align-items:center}
#bm-killconf .kc-ring{position:relative;width:210px;height:210px;margin-bottom:-22px;opacity:1;transform:scale(1);transition:opacity .32s,transform .32s;--kc-main:#66ead2;--kc-glow:rgba(102,234,210,.62);--kc-star:#f8faf7}
#bm-killconf .kc-ring.fade{opacity:0;transform:scale(.86)}
#bm-killconf[data-n="2"] .kc-ring{--kc-main:#7df2a6;--kc-glow:rgba(125,242,166,.62);--kc-star:#a8ffc7}
#bm-killconf[data-n="3"] .kc-ring{--kc-main:#62b8ff;--kc-glow:rgba(98,184,255,.65);--kc-star:#bfe1ff}
#bm-killconf[data-n="4"] .kc-ring{--kc-main:#c78bff;--kc-glow:rgba(199,139,255,.66);--kc-star:#ead2ff}
#bm-killconf[data-n="5"] .kc-ring{--kc-main:#ffca55;--kc-glow:rgba(255,202,85,.72);--kc-star:#fff0b8}
#bm-killconf .kc-ring::before,#bm-killconf .kc-ring::after{content:'';position:absolute;left:50%;top:50%;border-radius:50%;pointer-events:none;opacity:0;transform:translate(-50%,-50%)}
#bm-killconf .kc-ring::before{width:186px;height:186px;border:1px dashed var(--kc-glow);box-shadow:0 0 18px var(--kc-glow),inset 0 0 16px rgba(0,0,0,.45)}
#bm-killconf .kc-ring::after{width:232px;height:232px;border:2px solid transparent;border-top-color:var(--kc-glow);border-bottom-color:var(--kc-main);filter:drop-shadow(0 0 8px var(--kc-glow))}
#bm-killconf .kc-ring.pop::before{animation:kcOrbitIn .52s ease-out forwards}
#bm-killconf .kc-ring.pop::after{animation:kcSweep .62s cubic-bezier(.16,.9,.28,1) forwards}
#bm-killconf .kc-impact{position:absolute;left:50%;top:50%;width:110px;height:110px;margin:-55px 0 0 -55px;border-radius:50%;border:2px solid var(--kc-glow);opacity:0;pointer-events:none}
#bm-killconf .kc-ring.pop .kc-impact{animation:kcImpact .5s ease-out forwards}
#bm-killconf .kc-stars{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
#bm-killconf .kc-stars i{position:absolute;left:-5px;top:-5px;width:10px;height:10px;opacity:0;transform-origin:0 0;background:var(--kc-star);clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);filter:drop-shadow(0 0 6px var(--kc-glow))}
#bm-killconf .kc-ring.pop .kc-stars i.on{animation:kcStarPop .42s cubic-bezier(.2,1.4,.4,1) forwards, kcStarFloat 2.2s ease-in-out .45s infinite alternate}
#bm-killconf .kc-ring.pop .kc-stars i.on:nth-child(1){--sa:-118deg}
#bm-killconf .kc-ring.pop .kc-stars i.on:nth-child(2){--sa:-62deg}
#bm-killconf .kc-ring.pop .kc-stars i.on:nth-child(3){--sa:0deg}
#bm-killconf .kc-ring.pop .kc-stars i.on:nth-child(4){--sa:62deg}
#bm-killconf .kc-ring.pop .kc-stars i.on:nth-child(5){--sa:118deg}
#bm-killconf .kc-ring.pop{animation:kcPop .38s cubic-bezier(.2,1.25,.35,1)}
#bm-killconf .kc-ring.pop img.kc-icon{animation:kcIconFlash .42s ease-out}
@keyframes kcPop{0%{transform:scale(.74) translateY(10px);filter:brightness(1.9)}62%{transform:scale(1.07) translateY(-2px)}100%{transform:scale(1) translateY(0)}}
@keyframes kcIconFlash{0%{filter:drop-shadow(0 0 18px var(--kc-glow)) brightness(1.75)}100%{filter:drop-shadow(0 2px 4px rgba(0,0,0,.55)) brightness(1)}}
@keyframes kcImpact{0%{opacity:.95;transform:scale(1.55)}100%{opacity:0;transform:scale(2.25)}}
@keyframes kcOrbitIn{0%{opacity:0;transform:translate(-50%,-50%) scale(.72) rotate(-40deg)}35%{opacity:.9}100%{opacity:.65;transform:translate(-50%,-50%) scale(1) rotate(12deg)}}
@keyframes kcSweep{0%{opacity:0;transform:translate(-50%,-50%) scale(.76) rotate(0)}30%{opacity:.95}100%{opacity:.7;transform:translate(-50%,-50%) scale(1) rotate(190deg)}}
@keyframes kcStarPop{0%{opacity:0;transform:rotate(var(--sa)) translateY(0) scale(.2)}70%{opacity:1;transform:rotate(var(--sa)) translateY(-96px) scale(1.25)}100%{opacity:1;transform:rotate(var(--sa)) translateY(-90px) scale(1)}}
@keyframes kcStarFloat{0%{filter:drop-shadow(0 0 4px var(--kc-glow)) brightness(1)}100%{filter:drop-shadow(0 0 11px var(--kc-glow)) brightness(1.35)}}
#bm-killconf[data-n="5"] .kc-ring.pop .kc-stars i.on{animation-duration:.42s,1.35s}
#bm-killconf[data-n="5"] .kc-label{color:#fff0b8;text-shadow:0 0 12px rgba(255,202,85,.55),0 1px 5px rgba(0,0,0,.9)}
#bm-killconf .kc-bar{border-color:var(--kc-main,#66ead2)}
#bm-killconf[data-n="1"] .kc-ring{--kc-main:#66ead2;--kc-glow:rgba(102,234,210,.62)}
#bm-killconf[data-n="2"] .kc-bar{border-color:#7df2a6}#bm-killconf[data-n="3"] .kc-bar{border-color:#62b8ff}#bm-killconf[data-n="4"] .kc-bar{border-color:#c78bff}#bm-killconf[data-n="5"] .kc-bar{border-color:#ffca55}
#bm-killconf[data-n="2"] .kc-fill{background:linear-gradient(90deg,#3fd6b8,#7df2a6)}
#bm-killconf[data-n="3"] .kc-fill{background:linear-gradient(90deg,#3fd6b8,#62b8ff)}
#bm-killconf[data-n="4"] .kc-fill{background:linear-gradient(90deg,#62b8ff,#c78bff)}
#bm-killconf[data-n="5"] .kc-fill{background:linear-gradient(90deg,#c78bff,#ffca55 55%,#fff0b8)}
#bm-killconf img.kc-icon{width:100%;height:100%;display:block;filter:drop-shadow(0 2px 4px rgba(0,0,0,.55));pointer-events:none;user-select:none}
#bm-killconf .kc-label{font-size:21px;font-weight:900;letter-spacing:2px;color:#f8faf7;text-shadow:0 1px 5px rgba(0,0,0,.9);line-height:1.2;margin-bottom:6px}
#bm-killconf .kc-label.hs{color:#ffe6a3}
#bm-killconf .kc-bar{position:relative;width:min(400px,36vw);height:14px;background:rgba(18,26,32,.55);border:1px solid rgba(242,246,242,.88);box-shadow:inset 0 0 0 1px rgba(0,0,0,.38),0 2px 6px rgba(0,0,0,.35);overflow:hidden}
#bm-killconf .kc-fill{position:absolute;left:2px;top:2px;bottom:2px;width:100%;background:linear-gradient(90deg,#3fd6b8,#66ead2);transition:width .1s linear}
#bm-killconf .kc-sub{display:none!important}
/* ── 底部中央技能栏：无卡片边框 + 充能条/菱形点 + 键位 ── */
#bm-skills{bottom:28px;gap:18px;align-items:flex-end;filter:drop-shadow(0 2px 5px rgba(0,0,0,.75));padding:8px 26px 16px;background:radial-gradient(ellipse at 50% 100%,rgba(8,12,16,.46),rgba(8,12,16,.16) 52%,rgba(8,12,16,0) 74%)}
.bm-sk{position:relative;width:52px;height:50px;background:none!important;border:0!important;box-shadow:none!important;display:flex;align-items:center;justify-content:center;overflow:visible;animation:none!important}
.bm-sk canvas{position:absolute;left:5px;top:2px;width:42px;height:32px;display:block;opacity:.93}
.bm-sk .sk-img{position:absolute;left:50%;top:45%;width:40px;height:40px;transform:translate(-50%,-50%);object-fit:contain;display:block;opacity:.96;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))}
.bm-sk .k{position:absolute;left:0;right:0;bottom:-12px;top:auto;text-align:center;font-size:10px;font-weight:800;color:rgba(242,245,241,.86);text-shadow:0 1px 3px #000;line-height:1}
.bm-sk .n{position:absolute;inset:0;right:auto;bottom:auto;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#fff;background:rgba(7,11,15,.62);border-radius:2px;opacity:0;pointer-events:none}
.bm-sk.cd .n{opacity:1}
.bm-sk.ult .n{display:none}
.bm-sk .chg{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);display:flex;gap:3px;align-items:center}
.bm-sk .chg i{width:8px;height:3px;border-radius:1px;background:rgba(242,245,241,.24);display:block}
.bm-sk .chg i.on{background:#ece8e1;box-shadow:0 0 4px rgba(236,232,225,.45)}
.bm-sk.ult{width:56px}
.bm-sk.ult .chg{gap:4px;bottom:3px}
.bm-sk.ult .chg i{width:5px;height:5px;transform:rotate(45deg);border-radius:0;background:rgba(242,245,241,.22)}
.bm-sk.ult .chg i.on{background:#ffd76a;box-shadow:0 0 4px rgba(255,215,106,.55)}
.bm-sk.ult.ready{background:none!important;border:0!important;box-shadow:none!important;animation:bm-ultpulse 1.2s ease-in-out infinite}
.bm-sk.ult.ready .chg i.on{background:#7ff0dc;box-shadow:0 0 6px rgba(127,240,220,.8)}
.bm-sk.empty canvas{opacity:26%}
.bm-sk.empty .sk-img{opacity:.26}
.bm-sk.empty .k{opacity:.5}
#bm-skills-hint{bottom:3px;font-size:9px;opacity:.4;letter-spacing:.5px}
/* ── 左下：六边形护盾值 + 大号 HP + 斜折线 ── */
#bm-vitals{position:absolute;left:30px;bottom:26px;display:flex;align-items:flex-end;gap:8px;text-shadow:0 2px 6px rgba(0,0,0,.85)}
#bm-vitals .shield-wrap{position:relative;width:34px;height:38px;flex:0 0 auto;margin-bottom:2px}
#bm-vitals .shield-wrap svg{position:absolute;inset:0;width:100%;height:100%;display:block}
#bm-vitals #bm-sh{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:#f3f5f1;font-variant-numeric:tabular-nums;line-height:1}
#bm-vitals .hpn{font-size:44px;font-weight:800;line-height:.95;letter-spacing:-1px;color:#f5f6f2;font-variant-numeric:tabular-nums}
#bm-vitals .vline{width:66px;height:16px;border-top:2px solid rgba(242,245,241,.88);border-bottom:2px solid rgba(242,245,241,.3);transform:skewX(-32deg);margin:0 0 7px -5px;position:relative;display:block}
#bm-vitals .vline::after{content:'';position:absolute;left:12px;top:-6px;width:2px;height:22px;background:rgba(242,245,241,.55);transform:skewX(22deg)}
#bm-vitals .bar,#bm-vitals .lbl,#bm-vitals .vcol{display:none!important}
/* ── 右下：大号当前弹药 + 子弹图标 + 备用弹药 + 斜线；武器名切换时短暂显示 ── */
#bm-weapon{right:30px;bottom:26px;display:flex;flex-direction:column;align-items:flex-end;text-shadow:0 2px 6px rgba(0,0,0,.85)}
#bm-weapon .wrow{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-bottom:3px;opacity:1;transition:opacity .4s}
#bm-weapon .wrow.fade{opacity:0}
#bm-weapon #bm-wicon{width:86px;height:26px;display:block;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
#bm-weapon .wn{font-size:11px;letter-spacing:1.5px;font-weight:700;opacity:.82}
#bm-weapon .ammo{display:flex;align-items:center;gap:6px;margin-top:0;font-size:41px;font-weight:800;line-height:1;color:#f5f6f2;font-variant-numeric:tabular-nums}
#bm-weapon .ammo small{font-size:18px;font-weight:700;opacity:.86;margin-left:1px}
#bm-weapon .bullet-ic{display:inline-flex;gap:2.5px;align-items:center;margin-left:1px;transform:translateY(-1px)}
#bm-weapon .bullet-ic i{display:block;width:3px;height:15px;background:#f2f4ef;transform:skewX(14deg);opacity:.95}
#bm-weapon .bullet-ic i:nth-child(3){opacity:.5}
#bm-weapon .rhint{font-size:10px;letter-spacing:1px;color:#ffcf6a;height:12px}
#bm-weapon .wline{position:absolute;right:100%;bottom:16px;width:64px;height:18px;border-top:2px solid rgba(242,245,241,.86);border-left:2px solid rgba(242,245,241,.34);transform:skewX(-30deg);margin-right:-8px;pointer-events:none;display:block}
/* 阵亡时不再中央弹大卡片，改用官方底部观战条 */
#bm-dead{display:none!important}
#bm-specbar{bottom:16px;background:linear-gradient(90deg,rgba(10,16,22,0),rgba(10,16,22,.82) 16%,rgba(10,16,22,.82) 84%,rgba(10,16,22,0));border:0;padding:6px 30px}
/* 顶部提示条（无法施放技能等）沿用官方色带位置，降低存在感 */
#bm-channel{top:58%}
#bm-channel .ct{font-size:12px;letter-spacing:2px}
#bm-channel .cbar{height:6px;background:rgba(8,12,16,.62);border:1px solid rgba(242,246,242,.55)}
/* ── Tab 计分板：官方半透明 6 列布局 ── */
#bm-scoreboard{left:50%;top:50%;transform:translate(-50%,-50%);width:min(1080px,94vw);background:none;border:0;box-shadow:none;padding:0;z-index:20}
#bm-scoreboard .sb-wrap{background:rgba(9,14,18,.42);backdrop-filter:blur(3px);border-top:1px solid rgba(236,232,225,.12);border-bottom:1px solid rgba(236,232,225,.12);box-shadow:0 16px 48px rgba(0,0,0,.35)}
#bm-scoreboard .sb-table{width:100%;border-collapse:collapse;table-layout:fixed}
#bm-scoreboard .sb-table th{height:28px;padding:0 8px;font-size:10px;letter-spacing:1.5px;color:rgba(243,239,230,.86);font-weight:800;background:rgba(9,13,17,.78);text-align:center;border-bottom:1px solid rgba(236,232,225,.1)}
#bm-scoreboard .sb-table th:first-child{text-align:left;width:27%}
#bm-scoreboard .sb-table td{height:43px;padding:0 8px;text-align:center;font-size:12px;font-weight:700;color:#f3efe6;border-bottom:1px solid rgba(255,255,255,.055);font-variant-numeric:tabular-nums;vertical-align:middle}
#bm-scoreboard .sb-table td.sb-name{text-align:left;display:flex;align-items:center;gap:8px;height:43px}
#bm-scoreboard .sb-table td:nth-child(2){text-align:center}
#bm-scoreboard .sb-table td.sb-name .bm-av{width:38px;height:38px;border-radius:0;border:0;overflow:hidden}
#bm-scoreboard .sb-table td.sb-name .nm{display:flex;flex-direction:column;line-height:1.16;min-width:0}
#bm-scoreboard .sb-table td.sb-name .nm b{font-size:12px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-scoreboard .sb-table td.sb-name .nm small{font-size:9px;opacity:.55;font-weight:600}
#bm-scoreboard .sb-team-left tr{background:linear-gradient(90deg,rgba(28,102,86,.68),rgba(30,108,92,.46))}
#bm-scoreboard .sb-team-right tr{background:linear-gradient(90deg,rgba(118,36,44,.64),rgba(100,32,40,.46))}
#bm-scoreboard .sb-table tr.me{box-shadow:inset 0 0 0 1px rgba(255,255,255,.78);background:linear-gradient(90deg,rgba(44,138,116,.82),rgba(34,112,95,.62))}
#bm-scoreboard .sb-table tr.dead td{opacity:.55}
#bm-scoreboard .sb-table td.sb-ult.ready{color:#f7f8f5;font-weight:800}
#bm-scoreboard .sb-table td .load{display:flex;align-items:center;justify-content:center;gap:7px}
#bm-scoreboard .sb-table td .load img{width:72px;height:22px;object-fit:contain;filter:brightness(0) invert(1);opacity:.9}
#bm-scoreboard .sb-table td .load .sh{font-size:9px;font-weight:800;border:1px solid rgba(255,255,255,.7);padding:1px 3px;min-width:17px;display:inline-block;line-height:1.2}
#bm-scoreboard .sb-cred{display:inline-flex;align-items:center;gap:3px}
#bm-scoreboard .sb-cred::before{content:'¤';font-size:11px;opacity:.86}
#bm-scoreboard .sb-mid{display:flex;align-items:center;gap:14px;height:36px;padding:0 16px;background:rgba(9,13,17,.72);color:#ece8e1;font-size:11px;font-weight:800}
#bm-scoreboard .sb-mid .side{letter-spacing:1px;display:flex;align-items:center;gap:6px}
#bm-scoreboard .sb-mid .side.l{color:#7fe7d4}
#bm-scoreboard .sb-mid .side.r{color:#ff8b95}
#bm-scoreboard .sb-mid .side b{font-size:16px;color:#f4f5f1}
#bm-scoreboard .sb-mid .marks{display:flex;gap:5px;flex-wrap:wrap;flex:1;align-items:center}
#bm-scoreboard .sb-mid .mk{width:11px;height:11px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:7px;font-weight:900;line-height:1}
#bm-scoreboard .sb-mid .mk.win-l{background:rgba(79,227,200,.9);color:#061815}
#bm-scoreboard .sb-mid .mk.win-r{background:rgba(255,82,96,.9);color:#1c0507}
/* ── 终局结算：全屏大字 + 获胜方 5 人立绘卡片，MVP 白卡上移 ── */
#bm-end{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 36%,rgba(24,34,40,.86),rgba(7,11,15,.96) 78%);display:flex;align-items:center;justify-content:center;pointer-events:auto;overflow:hidden}
#bm-end .end-bgword{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-size:min(22vw,290px);font-weight:900;letter-spacing:12px;line-height:1;white-space:nowrap;pointer-events:none;color:rgba(236,232,225,.075);text-shadow:0 10px 60px rgba(0,0,0,.4)}
#bm-end.win .end-bgword{color:rgba(79,227,200,.11)}
#bm-end.lose .end-bgword{color:rgba(255,70,85,.11)}
#bm-end .end-wrap{position:relative;z-index:2;width:min(1160px,95vw);max-height:95vh;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:10px;padding:8px 4px 12px;text-align:center}
#bm-end .end-top{display:flex;flex-direction:column;align-items:center;gap:2px}
#bm-end .etitle{font-size:11px;letter-spacing:5px;opacity:.72;font-weight:700;color:#ece8e1}
#bm-end .eres{display:none}
#bm-end .escore{font-size:32px;font-weight:900;line-height:1.05;letter-spacing:2px;color:#ece8e1;margin-top:0}
#bm-end .escore .b{color:#7ff0dc}#bm-end .escore .r{color:#ff7b85}#bm-end .escore .sep{opacity:.4;margin:0 8px;font-weight:400}
#bm-end .end-cards{display:flex;align-items:flex-end;justify-content:center;gap:10px;min-height:338px;padding-top:34px;width:100%}
#bm-end .ec{position:relative;width:min(192px,17.2vw);height:322px;flex:0 0 auto;background:linear-gradient(180deg,rgba(27,37,44,.86),rgba(12,18,24,.94));border:1px solid rgba(236,232,225,.16);border-radius:2px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.45)}
#bm-end .ec.mvp{height:366px;background:linear-gradient(180deg,#f4f2ea,#d8d6cd);color:#11171c;border-color:#fff;box-shadow:0 20px 46px rgba(0,0,0,.62),0 0 0 1px rgba(255,255,255,.85);transform:translateY(-40px)}
#bm-end .ec.me{outline:1px solid rgba(79,227,200,.8);outline-offset:-2px}
#bm-end .ec-mvp{display:none;position:absolute;left:0;right:0;top:0;height:24px;background:#ffd76a;color:#231803;font-size:10px;font-weight:900;letter-spacing:2px;align-items:center;justify-content:center;z-index:3}
#bm-end .ec.mvp .ec-mvp{display:flex}
#bm-end .ec-portrait{flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;padding:20px 4px 0;overflow:hidden}
#bm-end .ec-portrait img{max-width:100%;height:100%;object-fit:contain;object-position:bottom center;filter:drop-shadow(0 4px 12px rgba(0,0,0,.5))}
#bm-end .ec:not(.mvp) .ec-portrait img{filter:brightness(.92) saturate(.92) drop-shadow(0 4px 12px rgba(0,0,0,.5))}
#bm-end .ec-info{padding:8px 10px 10px;background:rgba(7,11,15,.72);display:flex;flex-direction:column;gap:1px;text-align:left;flex:0 0 auto}
#bm-end .ec.mvp .ec-info{background:rgba(255,255,255,.78);color:#10161b}
#bm-end .ec-agent{font-size:9px;letter-spacing:1.5px;opacity:.62;font-weight:800}
#bm-end .ec-name{font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bm-end .ec-kda{font-size:11px;font-weight:700;opacity:.9}
#bm-end .ec-kda b{font-size:15px;font-weight:900}
#bm-end .ec-score{margin-top:2px;font-size:9px;letter-spacing:.5px;opacity:.82;display:flex;justify-content:space-between;align-items:baseline}
#bm-end .ec-score b{font-size:17px;font-weight:900;opacity:1}
#bm-end .e-mvp,#bm-end .e-board{position:absolute!important;left:-9999px!important;top:-9999px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important}
#bm-end .estats{display:grid;grid-template-columns:repeat(6,auto);gap:20px;justify-content:center;margin:0;padding:7px 20px;border-top:1px solid rgba(236,232,225,.12);border-bottom:1px solid rgba(236,232,225,.08);background:rgba(9,14,18,.5)}
#bm-end .estats div{display:flex;flex-direction:column;gap:1px;align-items:center}
#bm-end .estats span{font-size:9px;letter-spacing:1px;opacity:.55}
#bm-end .estats b{font-size:15px;font-weight:800;color:#f1f3ef}
#bm-end .e-actions{margin-top:2px;display:flex;gap:10px;justify-content:center;align-items:center}
#bm-end button{pointer-events:auto;cursor:pointer;font-family:inherit;font-size:12px;font-weight:800;letter-spacing:3px;color:#11171c;background:#f1efe8;border:0;padding:10px 42px;clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}
#bm-end button:hover{background:#fff}
#bm-end button.ghost{background:transparent;color:#ece8e1;border:1px solid rgba(236,232,225,.34);clip-path:none;padding:9px 30px}
#bm-end button.ghost:hover{background:rgba(236,232,225,.12);border-color:#ece8e1}
#bm-end .e-xp{font-size:10px;letter-spacing:1.5px;color:#ffd76a;font-weight:800}
#bm-end .e-audio{font-size:10px;opacity:.55;letter-spacing:1px;margin-top:0}
@media (max-width:900px){
  #bm-top .bm-team{width:min(230px,29vw);padding:0 12px;gap:5px}
  #bm-top .bm-avs{gap:2px}
  .bm-av{width:24px;height:24px}
  #bm-top #bm-clock{width:86px}
  #bm-top #bm-timer{font-size:18px}
  #bm-end .end-cards{gap:4px}
  #bm-end .ec{width:19vw;height:240px}
  #bm-end .ec.mvp{height:270px;transform:translateY(-24px)}
  #bm-end .estats{gap:8px;padding:5px 6px}
  #bm-end .estats span{font-size:8px}
  #bm-end .estats b{font-size:12px}
  #bm-killconf{bottom:108px}
}
`;

// S16.12 手瓦手机端对局 HUD（只在 .bm-touch 下生效；桌面端保持 S13 样式不变）
// 参照《无畏契约：源能行动》实机截图：顶栏 头像+比分+徽记+梯形计时；左上大雷达小地图；右上绿/红双色播报；底部一体条 HP·菱形·弹药
const S16CSS = `
.bm-emb{display:none}
#bm-mbar{display:none}
#bm-root:not(.bm-touch) #bm-minimap{transform:scale(var(--mm-scale,1));transform-origin:top left}
#bm-root.bm-touch #bm-top{top:max(3px, env(safe-area-inset-top, 0px) + 2px);height:34px;transform:translateX(-50%);align-items:center;gap:0;background:linear-gradient(180deg, rgba(20,26,30,.62), rgba(12,17,21,.44));border-top:1px solid rgba(255,255,255,.38);border-bottom:1px solid rgba(255,255,255,.14);clip-path:polygon(10px 0, calc(100% - 10px) 0, 100% 100%, 0 100%);filter:drop-shadow(0 2px 6px rgba(0,0,0,.42))}
#bm-root.bm-touch #bm-top .bm-team{width:auto;height:34px;min-width:0;padding:0 7px;gap:6px}
#bm-root.bm-touch #bm-top .bm-team.l{background:linear-gradient(90deg, rgba(40,102,90,0), rgba(44,112,98,.42) 30%, rgba(54,130,114,.52));border-bottom:0;clip-path:none}
#bm-root.bm-touch #bm-top .bm-team.r{background:linear-gradient(270deg, rgba(126,34,44,0), rgba(136,38,48,.44) 30%, rgba(150,44,54,.54));border-bottom:0;clip-path:none}
#bm-root.bm-touch #bm-top .bm-avs{gap:3px;padding-bottom:4px}
#bm-root.bm-touch #bm-top .bm-av{width:24px;height:24px;border:0;border-radius:2px;box-shadow:0 0 0 1px rgba(255,255,255,.5), 0 3.5px 0 0 rgba(255,255,255,.92)}
#bm-root.bm-touch #bm-top .bm-av.dead{box-shadow:0 0 0 1px rgba(255,255,255,.28), 0 3.5px 0 0 rgba(255,255,255,.3)}
#bm-root.bm-touch #bm-top .bm-av.dead::after{font-size:13px}
#bm-root.bm-touch #bm-top .bm-team b{font-size:23px;min-width:16px;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7)}
#bm-root.bm-touch #bm-top #bm-clock{width:72px;height:34px;background:linear-gradient(180deg, rgba(8,12,16,.82), rgba(14,20,26,.68));border-bottom:0;clip-path:polygon(0 0,100% 0,86% 100%,14% 100%);position:relative}
#bm-root.bm-touch #bm-top #bm-clock::after{content:'';position:absolute;left:50%;bottom:2px;width:2px;height:5px;background:rgba(255,255,255,.78);transform:translateX(-50%)}
#bm-root.bm-touch #bm-top #bm-timer{font-size:20px;font-weight:800;letter-spacing:.5px;margin-top:-2px}
#bm-root.bm-touch #bm-top #bm-clock small{display:none}
.bm-touch .bm-emb{display:block;width:20px;height:20px;flex:0 0 auto;background:center/contain no-repeat;opacity:.92}
.bm-touch .bm-emb.emb-def{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2.4 20.4 6v6c0 4.6-3.6 7.9-8.4 9.6C7.2 19.9 3.6 16.6 3.6 12V6Z' fill='none' stroke='%23fff' stroke-width='1.6'/%3E%3Cpath d='M12 7.2 15.4 12 12 16.8 8.6 12Z' fill='none' stroke='%23fff' stroke-width='1.4'/%3E%3C/svg%3E")}
.bm-touch .bm-emb.emb-atk{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='6.4' fill='none' stroke='%23fff' stroke-width='1.6'/%3E%3Cpath d='M12 2.2v4.6M12 17.2v4.6M2.2 12h4.6M17.2 12h4.6' stroke='%23fff' stroke-width='1.8'/%3E%3C/svg%3E")}
#bm-root.bm-touch #bm-minimap{left:4px;top:max(4px, env(safe-area-inset-top, 0px) + 1px);transform:scale(.68);transform-origin:top left}
#bm-root.bm-touch #tc-root .tc-btn.tc-fire{top:38%}
#bm-root.bm-touch #bm-minimap #bm-loc{font-size:12px;letter-spacing:1px}
#bm-root.bm-touch #bm-feed{top:50px;right:6px;transform:scale(.72);transform-origin:top right;gap:3px}
#bm-root.bm-touch #bm-mbar{display:block;position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(50%,440px);height:46px;background:linear-gradient(180deg, rgba(5,8,12,0) 0%, rgba(5,8,12,.34) 42%, rgba(5,8,12,.66) 100%);border-top:1px solid rgba(255,255,255,.14);pointer-events:none;z-index:1}
#bm-root.bm-touch #bm-mbar::before{content:'';position:absolute;left:8%;right:8%;top:6px;height:1px;background:linear-gradient(90deg, rgba(255,255,255,.55), rgba(255,255,255,.08) 40%, rgba(255,255,255,.08) 60%, rgba(255,255,255,.55))}
#bm-root.bm-touch #bm-mbar::after{content:'';position:absolute;left:50%;top:4px;width:9px;height:9px;transform:translateX(-50%) rotate(45deg);border:1.4px solid rgba(255,255,255,.62);background:rgba(8,12,16,.6)}
#bm-root.bm-touch #bm-vitals{left:auto;right:57.5%;bottom:max(5px, env(safe-area-inset-bottom, 0px) + 3px);transform:none;align-items:flex-end;gap:5px;z-index:2}
#bm-root.bm-touch #bm-vitals .shield-wrap{width:21px;height:25px;margin-bottom:1px}
#bm-root.bm-touch #bm-vitals #bm-sh{font-size:10px;font-weight:800}
#bm-root.bm-touch #bm-vitals .hpn{font-size:31px;font-weight:900;letter-spacing:-.5px;line-height:.9}
#bm-root.bm-touch #bm-vitals .vline{width:36px;height:11px;margin:0 0 4px -2px;border-top-width:1.6px;border-bottom-width:1.6px;border-top-color:rgba(242,245,241,.9)}
#bm-root.bm-touch #bm-vitals .vline::after{display:none}
#bm-root.bm-touch #bm-vitals.low .hpn{color:#ff5a66;text-shadow:0 0 10px rgba(255,60,80,.55),0 2px 5px rgba(0,0,0,.85)}
#bm-root.bm-touch #bm-vitals.low .vline{border-top-color:#ff5a66}
#bm-root.bm-touch #bm-weapon{right:auto;left:56.5%;bottom:max(5px, env(safe-area-inset-bottom, 0px) + 3px);transform:none;text-align:left;display:flex;flex-direction:row;align-items:flex-end;gap:6px;z-index:2}
#bm-root.bm-touch #bm-weapon .wrow,#bm-root.bm-touch #bm-weapon .wrow.fade{opacity:1;margin:0 0 4px;gap:0}
#bm-root.bm-touch #bm-weapon #bm-wicon{width:48px;height:15px;opacity:.9}
#bm-root.bm-touch #bm-weapon .wn{display:none}
#bm-root.bm-touch #bm-weapon .ammo{font-size:31px;font-weight:900;gap:4px;align-items:center}
#bm-root.bm-touch #bm-weapon .ammo small{font-size:13px;font-weight:700;opacity:.82;margin-left:0}
#bm-root.bm-touch #bm-weapon .bullet-ic{gap:2px;margin-left:0}
#bm-root.bm-touch #bm-weapon .bullet-ic i{width:2.4px;height:11px}
#bm-root.bm-touch #bm-weapon .wline{display:none}
`;

// 简单径向贴图（命中火花 / 冲击）
function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.22, 'rgba(255,220,140,0.96)');
  g.addColorStop(0.5, 'rgba(255,140,48,0.5)');
  g.addColorStop(1, 'rgba(255,90,15,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = 'rgba(255,244,210,0.92)'; x.lineWidth = 5; x.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.25;
    x.beginPath(); x.moveTo(64 + Math.cos(a) * 9, 64 + Math.sin(a) * 9);
    x.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// S16.65：柔和径向光斑（无星芒），用于曳光弹亮头 / 命中闪光 / 墙面尘雾
function makeSoftTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.20)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// S16.47 写实弹孔贴图（128px，3 张随机变体）：外圈崩裂灰白墙皮 + 放射裂纹 + 黑腔 + 内缘受光
let _holeTexCache = null;
function makeBulletHoleTextures() {
  if (_holeTexCache) return _holeTexCache;
  _holeTexCache = [];
  for (let v = 0; v < 3; v++) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const cx = 64, cy = 64; const seed = v * 1.7 + 0.4; const rnd = (i) => { const z = Math.sin(seed * 13.7 + i * 78.233) * 43758.5453; return z - Math.floor(z); };
    // 外缘崩裂墙皮（不规则多边形）
    x.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2; const r = 40 + rnd(i) * 14 - (i % 2 ? 5 : 0); const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.closePath(); x.fillStyle = 'rgba(211,202,188,0.52)'; x.fill();
    x.strokeStyle = 'rgba(70,64,56,0.55)'; x.lineWidth = 2.2; x.stroke();
    // 放射裂纹
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + rnd(i + 20) * 0.6;
      let rr = 16, px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { rr += 5 + rnd(i * 9 + k) * 8; px = cx + Math.cos(a + (rnd(k + i) - 0.5) * 0.35) * rr; py = cy + Math.sin(a + (rnd(k + i) - 0.5) * 0.35) * rr; x.lineTo(px, py); }
      x.strokeStyle = `rgba(34,30,26,${0.55 + rnd(i + 5) * 0.2})`; x.lineWidth = 1.6 + rnd(i + 3) * 1.2; x.stroke();
    }
    // 孔腔：由上向下沉入的深黑渐变
    const cave = x.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 31);
    cave.addColorStop(0, 'rgba(4,4,5,0.99)'); cave.addColorStop(0.42, 'rgba(14,13,13,0.98)');
    cave.addColorStop(0.72, 'rgba(42,36,30,0.86)'); cave.addColorStop(0.9, 'rgba(120,108,92,0.45)'); cave.addColorStop(1, 'rgba(120,108,92,0)');
    x.fillStyle = cave; x.beginPath(); x.arc(cx, cy, 31, 0, Math.PI * 2); x.fill();
    // 孔缘右下受光高光弧
    x.beginPath(); x.arc(cx, cy, 18, 0.25, 1.75); x.strokeStyle = 'rgba(255,238,206,0.5)'; x.lineWidth = 2.4; x.stroke();
    // 中心深黑孔
    x.beginPath(); x.arc(cx, cy, 10 + v, 0, Math.PI * 2); x.fillStyle = 'rgba(2,2,3,0.99)'; x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _holeTexCache.push(t);
  }
  return _holeTexCache;
}

export async function buildBotmatch({ dom, save, params, renderer }) {
  const touchUI = isTouchDevice();   // S16.7：手机/平板不显示「点击画面开始」等鼠标锁定提示
  const mapId = params?.get('map') || 'ascent';
  const sim = params?.get('sim') === '1';
  const short = params?.get('short') === '1';
  const difficulty = params?.get('difficulty') || 'normal';
  const modeKeyParam = params?.get('modeKey');
  const shellMode = ['competitive', 'unrated', 'swift', 'tdm', 'custom'].includes(modeKeyParam)
    ? modeKeyParam : (params?.get('mode') === 'tdm' ? 'tdm' : (short ? 'swift' : 'unrated'));
  const seedParam = Number(params?.get('seed') || 20261218);
  const meta = getMap(mapId) || getMap('ascent');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(meta.theme.sky);
  scene.fog = new THREE.Fog(meta.theme.fog, 130, 340);

  // ───── 地图 + 导航 + 对局内核 ─────
  // S16.76：亚海悬城默认接官方蓝本（官方 GLB + 官方 collision.bin 体素 + 官方 navigation.json + 官方 minimap）；
  // ?official=0 可回退程序化地图（仅用于旧回归/对比）。
  const useOfficial = mapId === 'ascent' && params?.get('official') !== '0';
  let map = null, lighting = null, officialLoaded = false;
  if (useOfficial) {
    try {
      const { buildOfficialAscentMap } = await import('../maps/official-ascent.js?v=7fa8ade1');
      map = await buildOfficialAscentMap({ renderer, scene });
      lighting = map.lighting || {};
      officialLoaded = true;
    } catch (e) {
      // S16.90 兜底：官方地图 30s 超时/请求失败不再把加载页卡死，自动回退程序化亚海悬城保证能进对局
      console.warn('[botmatch] 官方地图加载失败，回退程序化地图:', e && e.message || e);
      map = null; lighting = null;
    }
  }
  if (!officialLoaded) {
    const mapDef = getMapDef(mapId) || getMapDef('ascent');
    map = buildGridMap(mapDef, meta);
    // 统一 PBR 光照：天空穹顶 + PMREM 环境反射 + ACES + 主光/半球光/轮廓光 + 包点补光
    lighting = applyMapLighting(scene, renderer, meta, map);
    scene.add(map.group);
    // S16.68 性能：静态地图按材质合批（2085 个网格 → 数百个），首次渲染前执行，不影响碰撞/机制/动态门墙
    mergeStaticMeshes(map.group);
    for (const ch of scene.children) if (ch && ch.name && ch.name.endsWith('-backdrop')) mergeStaticMeshes(ch);
  }
  // S17.01 开局购买阶段出生屏障（官方 Ascent 闸口位置 + 官方解包贴图材质）
  const buyBarrier = createBuyBarrier({ mapId: map.id || mapId, map, scene });
  const envTex = lighting.envTex || map.envTex || null;
  if (envTex) applyWeaponEnvironment(envTex, 0.68);
  // S16.68 性能：地图里 10+ 盏暖光点光源会让每个像素多跑十几轮 PBR 光照。
  // 收进「2 盏就近灯光池」：每帧把离相机最近的 2 个灯位搬到池灯上，墙边光晕基本不变，点光源数量固定为 2（不触发着色器重编译）
  const mapLampDefs = [];
  {
    const found = [];
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isPointLight) found.push(o); });
    for (const l of found) {
      const wp = new THREE.Vector3(); l.getWorldPosition(wp);
      mapLampDefs.push({ x: wp.x, y: wp.y, z: wp.z, color: l.color.getHex(), intensity: l.intensity, distance: l.distance, decay: l.decay });
      if (l.parent) l.parent.remove(l);
    }
  }
  const mapLampPool = [];
  for (let i = 0; i < 2; i++) {
    const pl = new THREE.PointLight(0xffc880, 0, 12, 2);
    pl.name = 'map-lamp-pool-' + i; pl.castShadow = false; pl.visible = true;
    scene.add(pl); mapLampPool.push(pl);
  }
  // S16.69 卡死修复：Three 的材质着色器按「点光源数量」分程序，对局中动态 new/remove PointLight 会让画面里所有材质
  // 重新编译着色器（一次释放/编译几百个程序，表现为随机整屏卡死 1~3 秒）。这里固定 2 盏特效灯常驻（强度 0 也不移除），
  // 技能/爆能器只提供灯位参数，由 syncFxLightPool() 每帧填给这两盏灯，点光源总数全程恒定。
  const fxLightPool = [];
  for (let i = 0; i < 2; i++) {
    const pl = new THREE.PointLight(0xffffff, 0, 14, 2);
    pl.name = 'fx-light-pool-' + i; pl.position.set(0, -999, 0); pl.visible = true;
    scene.add(pl); fxLightPool.push(pl);
  }
  function fxLightStub(color = 0xffffff, intensity = 1, distance = 10, decay = 2) {
    const o = new THREE.Object3D();
    o.userData.fxLight = { color, intensity, distance, decay };
    return o;
  }

  function updateMapLampPool() {
    if (!mapLampDefs.length) { for (const l of mapLampPool) l.intensity = 0; return; }
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    let best0 = -1, best1 = -1, d0 = Infinity, d1 = Infinity;
    for (let i = 0; i < mapLampDefs.length; i++) {
      const df = mapLampDefs[i];
      const dx = df.x - cx, dy = df.y - cy, dz = df.z - cz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < d0) { d1 = d0; best1 = best0; d0 = d; best0 = i; }
      else if (d < d1) { d1 = d; best1 = i; }
    }
    for (let k = 0; k < mapLampPool.length; k++) {
      const pl = mapLampPool[k]; const def = mapLampDefs[k === 0 ? best0 : best1];
      if (!def) { pl.intensity = 0; continue; }
      pl.position.set(def.x, def.y, def.z);
      pl.color.setHex(def.color); pl.intensity = def.intensity; pl.distance = def.distance; pl.decay = def.decay;
    }
  }
  const nav = map.official ? map.nav : buildNav(map);
  // 官方模式规则：普通 13 胜/12 回合换边/12-12 决胜局；极速 5 胜/4 回合换边/4-4 决胜局；竞技 13 胜/12-12 加时净胜 2 分
  const isTdmMode = shellMode === 'tdm';
  const baseModeCfg = isTdmMode
    ? { mode: 'tdm', roundsToWin: RULES.tdmKills, half: 999, ot: false, endgame: false, buyTime: 0, firstBuyTime: 0, roundTime: RULES.tdmSeconds, postRound: RULES.tdmPostRound }
    : shellMode === 'swift'
      ? { mode: 'swift', roundsToWin: 5, half: 4, ot: false, endgame: true, buyTime: 30, firstBuyTime: 45, roundTime: 100 }
      : shellMode === 'competitive'
        ? { mode: 'competitive', roundsToWin: 13, half: 12, ot: true, endgame: false, buyTime: 30, firstBuyTime: 45, roundTime: 100 }
        : { mode: 'unrated', roundsToWin: 13, half: 12, ot: false, endgame: true, buyTime: 30, firstBuyTime: 45, roundTime: 100 };
  // 短局配置与 tools/test-botmatch.mjs 的 seed 66 固定参数一致：保证三回合依次演示 timeout(超时) / defuse(拆包) / detonation(引爆)
  // 死斗不走短局覆盖（否则会被改成 3 回合）
  const matchCfg = (short && !isTdmMode)
    ? { ...baseModeCfg, roundsToWin: 3, half: 2, buyTime: 2, firstBuyTime: 2, roundTime: 55, plantTime: 4, spikeTime: 20, defuseTime: 7, defuseHalf: 3.5, postRound: 1.0, ot: false, endgame: false }
    : baseModeCfg;
  // 可选 human 特工：?agent=jett 等；模拟/短局保持默认 10 人名单以保证 seed66 确定性
  const reqAgent = params?.get('agent');
  const humanAgentId = reqAgent && getAgent(reqAgent) ? reqAgent : 'sage';
  const DEF0 = ['sage', 'jett', 'sova', 'brimstone', 'phoenix'];
  const DEF1 = ['reyna', 'cypher', 'omen', 'raze', 'killjoy'];
  let team0Agents = DEF0, team1Agents = DEF1;
  if (!sim) {
    team0Agents = [humanAgentId, ...DEF0.filter(id => id !== humanAgentId)].slice(0, 5);
    const used = new Set(team0Agents);
    team1Agents = [];
    for (const id of [...DEF1, ...AGENTS.map(a => a.id)]) {
      if (!used.has(id) && !team1Agents.includes(id)) team1Agents.push(id);
      if (team1Agents.length >= 5) break;
    }
  }
  const autoSkillsOn = isTdmMode ? false : (short ? params?.get('skills') === '1' : params?.get('skills') !== '0');
  const ai = createBotMatch({
    map, nav, seed: seedParam, difficulty, match: matchCfg,
    team0Agents, team1Agents, aiSkills: autoSkillsOn,
    playerId: sim ? undefined : 't0_p1', autopilot: sim ? true : false, autoStart: false,
  });
  const humanId = sim ? null : 't0_p1';
  const humanMode = !!humanId;
  const humanActor = humanId ? ai.actor(humanId) : null;
  const humanTeam = 'team0';
  ai.restart();

  // ───── 相机 + 第一人称控制器 ─────
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.03, map.official ? 1800 : 500);
  scene.add(camera);
  const settings = (save && save.settings) || {};
  const fovH = settings.fov || MOVEMENT.fixedFovH;
  const controller = new PlayerController(camera, dom, map.world, {
    sensitivity: settings.sensitivity ?? 0.35, fov: fovH,
  });
  if (save) applyKeybinds(controller);
  controller.invertY = !!settings.invertY;
  controller.adsSensMul = Number.isFinite(+settings.adsSensitivity) ? +settings.adsSensitivity : 1;
  controller.ySensMul = Number.isFinite(+(settings.touch && settings.touch.touchY)) ? +(settings.touch.touchY) : 1;
  // 官方坠落伤害：约 8m 开始 15 点，逐渐增至 ~17m 致命 100 点，无视护盾
  controller.onLand = (info = {}) => {
    if (!humanMode || !humanActor || !humanActor.alive) return;
    const v = info.speed || 0;
    const fallH = info.fallHeight ?? ((v * v) / (2 * (MOVEMENT.gravity || 22)));
    const agId = humanActor.agentId;
    // 官方免伤：Jett 下落按住空格飘移无坠落伤害；Waylay 施放光速飞跃后落地免伤；Raze 惊喜翻腾提高起伤距离
    if (agId === 'jett' && controller._input && controller._input().jump) return;
    if (agId === 'waylay' && ai.clock < (humanActor.waylayNoFallUntil || 0)) return;
    const startH = RULES.fallStart + (agId === 'raze' && ai.clock < (humanActor.razeBoostUntil || 0) ? 6 : 0);
    if (fallH < startH) return;
    const dmg = Math.min(RULES.fallMaxDamage, RULES.fallMinDamage + (fallH - startH) * (RULES.fallMaxDamage - RULES.fallMinDamage) / (RULES.fallLethal - startH));
    ai.damageActor(humanActor, dmg, { attackerId: null, weaponId: null, zone: 'body', ignoreShield: true, fall: true });
    if (humanActor.alive) showBanner('坠落伤害', `-${Math.round(dmg)} 生命值 · 无视护甲`, '', 1.1);
  };
  // S16.92 防掉图兜底：每帧记录最近一次「站稳且在地图内」的位置；即使走到残留碰撞缺口掉下去，也回到安全点而不是死了/卡死
  const lastSafe = { x: humanActor ? humanActor.pos.x : 0, y: humanActor ? humanActor.pos.y : 0, z: humanActor ? humanActor.pos.z : 0, yaw: humanActor ? humanActor.yaw : 0, ok: false };
  controller.onFall = () => {
    if (humanMode && humanActor && humanActor.alive) {
      if (map.special.includes('void_fall')) {
        // 幽邃地窟：掉下悬崖即死（不可被贤者复活，由击杀事件走正常阵亡/观战流程）
        ai.damageActor(humanActor, 9999, { attackerId: null, weaponId: null, zone: 'body', distance: 0 });
        state.fireHeld = false; state.adsHeld = false;
        return;
      }
      const a = humanActor;
      const sp = lastSafe.ok ? lastSafe : { x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw };
      controller.setPosition(sp.x, sp.y + 0.05, sp.z, sp.yaw ?? a.yaw, 0);
      controller._syncCamera && controller._syncCamera();
      showBanner('已返回安全位置', '检测到地图碰撞缺口，自动拉回', '', 1.1);
    }
  };
  if (humanMode) {
    controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, humanActor.yaw, 0);
    camera.fov = hfovToVfov(fovH, camera.aspect); camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // 高精度第一人称武器模型（原皮）
  let viewmodel = null;
  try {
    viewmodel = new WeaponViewModel(camera, 'classic', humanAgentId, envTex);
    viewmodel.root.visible = humanMode;
  } catch (e) { viewmodel = null; }

  // ───── 角色模型（10 名特工） ─────
  const avatarEnv = envTex || null;
  const actorViews = new Map();
  for (const actor of ai.actors.values()) {
    const avatar = buildAgentAvatar(actor.agentId, { team: actor.team, env: avatarEnv });
    scene.add(avatar.root);
    actorViews.set(actor.id, {
      actor, avatar,
      prevPos: { x: actor.pos.x, y: actor.pos.y, z: actor.pos.z },
      speed: 0, flash: 0,
    });
  }
  // 人类玩家在第一人称时隐藏自己的身体模型
  const selfView = humanMode ? actorViews.get(humanId) : null;

  // 爆能器 3D 模型（安放后显示；掉地时也显示）
  const spikeGroup = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.45, metalness: 0.65, envMap: envTex, envMapIntensity: 0.6 }));
    body.position.y = 0.15; spikeGroup.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x3a424e, roughness: 0.4, metalness: 0.7, envMap: envTex, envMapIntensity: 0.7 }));
    cap.position.y = 0.34; spikeGroup.add(cap);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4655 });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 20), ringMat);
    ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.2; spikeGroup.add(ring1);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff4655, transparent: true, opacity: 0.35, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), glowMat);
    glow.position.y = 0.2; spikeGroup.add(glow);
    spikeGroup.userData = { glowMat, ringMat, glow, ring1 };
    const pl = fxLightStub(0xff3a4a, 0, 9, 2); pl.position.y = 0.3; spikeGroup.add(pl);
    spikeGroup.userData.light = pl;
  }
  spikeGroup.visible = false;
  scene.add(spikeGroup);

  // ───── S16.90 官方 Cascade 技能粒子（直接照搬官方技能原版粒子系统/贴图/网格，替换对局内自绘技能特效） ─────
  const cascade = createCascade({ THREE, GLTFLoader, scene, camera, base: './assets/particles/cascade/' });
  preloadIsoWallOfficial().catch(() => {});
  let cascadeAbil = null;
  try { cascade.loadAbilities().then((a) => { cascadeAbil = a; }).catch(() => {}); } catch (_) {}
  const CASCADE_OFF = params?.get('cas') === '0';
  // 与官方场景一致：这 5 个大招粒子会铺满屏幕/只剩残影，仍用逐技能模型兜底
  const CASCADE_BLOCK = new Set(['brimstone.x', 'harbor.x', 'iso.x', 'omen.x', 'raze.x']);
  // 与官方场景一致：三大技能主体直接用 valorstrike 官方技能特效运行时（白烟球 / 熔岩火毯 / 玉墙）
  const INLINE_FX = new Set(['phoenix.q', 'jett.c', 'sage.c']);
  const valorFx = createValorFx({ scene, camera });
  const AGENT_EN_BY_ID = new Map(AGENTS.map((a) => [a.id, a.en]));
  function officialSkillFor(ef) {
    if (CASCADE_OFF || !cascadeAbil) return null;
    // 烟雾罩（Omen/Brimstone 等 Dome 粒子）在轻量 Cascade 运行时里贴图走错着色器会变彩虹条纹，继续用逐技能烟雾模型
    if (ef.kind === 'smoke' || /smoke/i.test(String(ef.type || ''))) return null;
    const fxKey = ef.fx || '';
    const dot = fxKey.indexOf('.');
    if (dot <= 0) return null;
    const aid = fxKey.slice(0, dot), slot = fxKey.slice(dot + 1);
    if (CASCADE_BLOCK.has(fxKey) || INLINE_FX.has(fxKey)) return null;
    const en = AGENT_EN_BY_ID.get(aid);
    const A = en && cascadeAbil[en] && cascadeAbil[en][slot.toUpperCase()];
    if (!A || A.mode === 'off') return null;
    if (!(A.parts || []).some((pt) => pt.role === 'world')) return null;
    return { en, slot: slot.toUpperCase() };
  }
  // 进场后空闲预载玩家/友方特工的官方技能粒子（不抢首次地图加载带宽）
  setTimeout(() => {
    try { for (const id of team0Agents) { const en = AGENT_EN_BY_ID.get(id); if (en) cascade.preloadAgent(en); } } catch (_) {}
  }, 5000);

  // ───── S10 技能世界效果（烟雾 / 墙 / 区域 / 闪光 / 侦察 / 治疗 / 装置） ─────
  const skillFx = new Map();
  function skillFxMat(color, opts = {}) {
    const m = opts.basic
      ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.5, depthWrite: false, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending })
      : new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.55, metalness: opts.metalness ?? 0.1, transparent: true, opacity: opts.opacity ?? 0.78, depthWrite: false, envMap: envTex, envMapIntensity: 0.5, side: opts.double ? THREE.DoubleSide : THREE.FrontSide });
    m.userData.baseOpacity = m.opacity;
    return m;
  }
  function makeSkillFx(ef) {
    const g = new THREE.Group();
    const mats = [];
    const add = (mesh, mat) => { mesh.material = mat; mats.push(mat); g.add(mesh); return mesh; };
    const x = ef.x || 0, y = ef.y || 0, z = ef.z || 0, r = ef.radius || 3;
    const teamCol = ef.team === 'team0' ? 0x5fe3d0 : 0xff6b78;
    // S16.27 真实弹道投掷物：飞行小球 + 能量光晕 + 旋转尾环，位置由 bot.js 运行时逐帧驱动
    if (ef.kind === 'projectile') {
      const pc = ef.team === 'team0' ? 0x8ff4ff : 0xff9a8a;
      const coreM = skillFxMat(pc, { basic: true, opacity: 0.95, additive: true }); mats.push(coreM);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), coreM); g.add(core);
      const glowM = skillFxMat(pc, { basic: true, opacity: 0.32, additive: true }); mats.push(glowM);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), glowM); g.add(glow);
      const ringM = skillFxMat(0xffffff, { basic: true, opacity: 0.7, additive: true }); mats.push(ringM);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 6, 18), ringM); ring.rotation.x = Math.PI / 2; g.add(ring);
      const pl = fxLightStub(pc, 1.6, 6, 2); g.add(pl);
      g.position.set(x, y, z); g.userData.spin = 5.2;
      scene.add(g); return g;
    }
    // S17.00 壹决 C：官方 Seq_C_Wall_Base 网格 + 官方贴图/参数（不用逐技能自绘）
    if (ef.fx === 'iso.c' && ef.kind === 'wall') {
      const g = createIsoWallOfficial();
      g.position.set(x, y, z);
      g.rotation.y = (ef.yaw || 0) + Math.PI / 2; // 网格 +X 为墙前沿法线
      const pl = new THREE.Object3D();
      pl.userData.fxLight = { color: 0x8a6cff, intensity: 2.6, distance: 12, decay: 2 };
      pl.position.set(0.7, 1.55, 0);
      g.add(pl);
      scene.add(g); return g;
    }
    // S16：逐技能独立特效（120 个技能各有专属模型/配色/动效），装置/召唤物走下方通用实体模型；未命中再回退旧 kind switch
    if (ef.fx && ef.kind !== 'device' && ef.kind !== 'pet') {
      try {
        if (buildPerSkillFx(ef, g, mats, skillFxMat)) {
          // S16.28 动态粒子层：所有逐技能模型统一叠加会随生命周期运动的雾团/火星/升腾光点
          const dynMat = (color, opacity) => {
            const m = skillFxMat(color, { basic: true, opacity, additive: true });
            m.userData = m.userData || {}; m.userData.baseOpacity = opacity; mats.push(m); return m;
          };
          const addDyn = (size, color, opacity, ud) => {
            const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 6, 4), dynMat(color, opacity));
            Object.assign(mesh.userData, ud); mesh.position.set(ud.x || 0, ud.y || 0, ud.z || 0);
            mesh.userData.baseY = ud.y || 0; g.add(mesh); return mesh;
          };
          const kind = ef.kind || '';
          if (kind === 'explosive' || kind === 'flash' || kind === 'stun' || kind === 'suppress' || kind === 'field') {
            const n = 12, sparkCol = kind === 'flash' ? 0xffffff : (kind === 'stun' || kind === 'suppress' ? 0xc7a6ff : teamCol);
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, up = Math.random() * 0.9 + 0.1;
              const h = Math.hypot(1, up);
              addDyn(0.055 + Math.random() * 0.05, sparkCol, 0.85, { fxAnim: 'spark', ux: Math.cos(a) / h, uy: up / h, uz: Math.sin(a) / h,
                reach: Math.max(1.2, Math.min(4.5, r * 0.55)) * (0.55 + Math.random() * 0.6), seed: Math.random() * 6.28 });
            }
          } else if (kind === 'smoke') {
            for (let i = 0; i < 7; i++) {
              addDyn(0.26 + Math.random() * 0.22, i % 2 ? 0xffffff : teamCol, 0.18,
                { fxAnim: 'puff', orbR: r * (0.34 + Math.random() * 0.28), baseY: 0.55 + Math.random() * Math.min(2.2, r * 0.42), seed: Math.random() * 6.28, dir: i % 2 ? 1 : -1 });
            }
          } else if (kind === 'wall') {
            const len = ef.length || 8;
            for (let i = 0; i < 9; i++) {
              addDyn(0.06 + Math.random() * 0.04, i % 2 ? 0xffffff : teamCol, 0.65,
                { fxAnim: 'rise', x: -len / 2 + Math.random() * len, z: (Math.random() - 0.5) * 0.5, seed: Math.random(), speed: 0.6 + Math.random() * 0.6, h: 2.0 + Math.random() * 1.2 });
            }
          } else if (kind === 'zone' || kind === 'heal' || kind === 'buff' || kind === 'resurrect') {
            const rr = Math.max(1.2, r * 0.78), col = kind === 'heal' ? 0x6fe8a0 : (kind === 'resurrect' ? 0xffe08a : teamCol);
            for (let i = 0; i < 9; i++) {
              const a = Math.random() * Math.PI * 2;
              addDyn(0.05 + Math.random() * 0.045, col, 0.7,
                { fxAnim: 'mote', orbR: rr * (0.25 + Math.random() * 0.65), x: Math.cos(a) * rr, z: Math.sin(a) * rr,
                  seed: Math.random(), speed: 0.35 + Math.random() * 0.45, h: Math.min(3.0, 1.1 + r * 0.22) });
            }
          }
          g.position.set(x, y, z);
          if (ef.yaw != null) g.rotation.y = ef.yaw;
          scene.add(g);
          return g;
        }
      } catch (err) { console.warn('per-skill fx error', ef.fx, err); }
    }
    switch (ef.kind) {
      case 'smoke': {
        const smokePal = {
          'jett:smoke': [0xd7eef5, 0.42], 'brimstone:smoke': [0x6f6a5f, 0.56], 'omen:smoke': [0x2b2f5e, 0.64],
          'clove:smoke': [0xc08ab8, 0.52], 'miks:smoke': [0x5fd0c0, 0.5], 'viper:smoke_orb': [0x7fbf3a, 0.55],
          'astra:star_smoke': [0x9a7fe0, 0.55], 'cypher:smoke': [0x4a6a8a, 0.5],
        };
        const sp = smokePal[`${ef.agentId}:${ef.type}`] || [0xaab6ba, 0.5];
        add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14)), skillFxMat(sp[0], { basic: true, opacity: sp[1] }));
        const wm = skillFxMat(0xffffff, { basic: true, opacity: 0.08 });
        add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.03, 12, 8), wm), wm);
        g.children[1].material.wireframe = true;
        g.children[0].scale.y = 0.8; g.children[0].position.y = 0.9;
        g.children[1].scale.y = 0.8; g.children[1].position.y = 0.9;
        g.position.set(x, y, z);
        break;
      }
      case 'wall': {
        // 每种墙独立配色：火焰橙红 / 毒幕荧光绿 / 能量蓝青 / 水墙海蓝 / 玉城冰青 / 金属银灰 等
        const pal = {
          flame_wall: [0xff7a22, 0xffc15a, 0xff4a1a, 0xffe0a0, 0xffd08a],
          toxic_wall: [0x5fa82a, 0xb6ff5a, 0x3f8a1a, 0xe0ffb0, 0xa8ff6a],
          energy_wall: [0x2fd8ff, 0x9fe8ff, 0x1a8fff, 0xe0fbff, 0xa8f0ff],
          water_wall: [0x2f8fd8, 0x8fe0ff, 0x1a5fbf, 0xe0f6ff, 0x9fe0ff],
          water_shield: [0x3fb8e8, 0x9fe8ff, 0x2a7fd0, 0xe0f8ff, 0x9fe8ff],
          ice_wall: [0x8ee4ee, 0xd4f8ff, 0x5fc8d8, 0xeaffff, 0xc8f4fa],
          metal_wall: [0x8a94a6, 0xd0d8e4, 0x5f6878, 0xe8eef6, 0xb8c2d0],
          barrier_net: [0xffc04a, 0xffe08a, 0xd89a2a, 0xfff0c0, 0xffd884],
          bullet_wall: [0xd8c88a, 0xf2e6b0, 0x9f8a4a, 0xfff4cc, 0xe6d8a0],
        };
        const pcol = pal[ef.type] || [0xd8c88a, 0xf2e6b0, 0x9f8a4a, 0xfff4cc, 0xe6d8a0];
        const col = pcol[0];
        const len = ef.length || 8;
        const baseM = skillFxMat(col, { basic: true, opacity: 0.26, double: true });
        add(new THREE.Mesh(new THREE.BoxGeometry(len, 2.5, 0.28)), baseM);
        const seg = len / 10;
        for (let i = 0; i < 10; i++) {
          const h = 2.3 - (i % 3) * 0.22 + (i % 2) * 0.1;
          const cm = skillFxMat(i % 2 ? pcol[1] : pcol[2], { basic: true, opacity: 0.16 + (i % 3) * 0.05, double: true });
          const slab = add(new THREE.Mesh(new THREE.BoxGeometry(seg * 0.82, h, 0.34), cm), cm);
          slab.position.set(-len / 2 + (i + 0.5) * seg, -1.25 + h / 2, 0);
        }
        const edge = skillFxMat(pcol[3], { basic: true, opacity: 0.55, double: true });
        const em = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.07, 0.4), edge); em.position.y = 1.25; g.add(em); mats.push(edge);
        const em2 = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.05, 0.4), skillFxMat(col, { basic: true, opacity: 0.45, double: true })); em2.position.y = -1.23; g.add(em2); mats.push(em2.material);
        for (let i = 0; i <= 4; i++) {
          const pm = skillFxMat(pcol[4], { basic: true, opacity: 0.42 });
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.5, 0.36), pm);
          pillar.position.set(-len / 2 + i * (len / 4), 0, 0); g.add(pillar); mats.push(pm);
        }
        g.rotation.y = ef.yaw || 0; g.position.set(x, (ef.y || 0), z);
        for (const ch of g.children) ch.position.y += 1.25;
        g.userData.flicker = ['flame_wall', 'toxic_wall', 'energy_wall', 'water_wall'].includes(ef.type);
        break;
      }
      case 'zone': case 'debuff': case 'field': {
        const col = ef.type === 'viper_pit' || ef.type === 'garden_ult' || ef.type === 'thorn_trap' ? 0x8fe05a : (ef.type === 'nightfall' ? 0x9b6fd6 : (ef.type === 'astral_ult' ? 0xc9a7ff : 0xff8a45));
        add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 30)), skillFxMat(col, { basic: true, opacity: 0.28 }));
        const ringM = skillFxMat(col, { basic: true, opacity: 0.75, additive: true });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 36), ringM);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; g.add(ring); mats.push(ringM);
        g.position.set(x, y, z); g.userData.spin = 0.35;
        break;
      }
      case 'explosive': {
        const m = skillFxMat(0xffb14a, { basic: true, opacity: 0.55, additive: true });
        add(new THREE.Mesh(new THREE.SphereGeometry(Math.min(3.4, r * 0.62), 16, 12)), m);
        const pl = fxLightStub(0xff9a3a, 3.2, 14, 2); g.add(pl);
        g.position.set(x, y + 1.0, z);
        break;
      }
      case 'flash': {
        const m = skillFxMat(0xfff3b8, { basic: true, opacity: 0.85, additive: true });
        add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 10)), m);
        const pl = fxLightStub(0xfff0b0, 5.0, 26, 2); g.add(pl);
        g.position.set(x, y + 1.4, z);
        break;
      }
      case 'recon': case 'suppress': case 'stun': {
        const col = ef.kind === 'stun' ? 0xc08cff : (ef.kind === 'suppress' ? 0xa05cff : 0x5fe3d0);
        const rm = skillFxMat(col, { basic: true, opacity: 0.16, double: true });
        const sph = new THREE.Mesh(new THREE.SphereGeometry(ef.kind === 'recon' ? 4 : r, 14, 10), rm);
        sph.position.y = 1.2; g.add(sph); mats.push(rm);
        const ringM = skillFxMat(col, { basic: true, opacity: 0.8, additive: true });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(8, r), 0.08, 6, 36), ringM);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring); mats.push(ringM);
        g.position.set(x, y, z); g.userData.spin = 1.1;
        break;
      }
      case 'heal': case 'buff': case 'resurrect': {
        const col = ef.kind === 'heal' ? 0x6fe8a0 : (ef.kind === 'resurrect' ? 0xffe08a : teamCol);
        const bm = skillFxMat(col, { basic: true, opacity: 0.38, double: true, additive: true });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 2.6, 16, 1, true), bm);
        cyl.position.y = 1.3; g.add(cyl); mats.push(bm);
        const ringM = skillFxMat(col, { basic: true, opacity: 0.85, additive: true });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 28), ringM);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring); mats.push(ringM);
        g.position.set(x, y, z); g.userData.spin = 0.7;
        break;
      }
      case 'trail': {
        const a = new THREE.Vector3(ef.fromX ?? x, (ef.y || 0) + 0.95, ef.fromZ ?? z);
        const b = new THREE.Vector3(ef.toX ?? x, (ef.y || 0) + 0.95, ef.toZ ?? z);
        if (a.distanceTo(b) > 20) break;
        const tm = new THREE.LineBasicMaterial({ color: teamCol, transparent: true, opacity: 0.85 }); tm.userData.baseOpacity = 0.85; mats.push(tm);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), tm); g.add(line);
        break;
      }
      case 'device': case 'pet': {
        const dm = skillFxMat(0x2b333d, { roughness: 0.45, metalness: 0.45, opacity: 0.95 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(ef.kind === 'pet' ? 0.5 : 0.8, ef.kind === 'pet' ? 0.36 : 0.55, 0.6), dm);
        body.position.y = ef.kind === 'pet' ? 0.3 : 0.5; g.add(body); mats.push(dm);
        const lm = skillFxMat(teamCol, { basic: true, opacity: 0.9 });
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lm); eye.position.set(0, body.position.y + 0.16, -0.32); g.add(eye); mats.push(lm);
        g.position.set(x, y, z);
        if (ef.kind === 'pet') g.userData.spin = 1.6;
        break;
      }
      default: {
        const m = skillFxMat(teamCol, { basic: true, opacity: 0.4, additive: true });
        add(new THREE.Mesh(new THREE.TorusGeometry(Math.min(3, r), 0.08, 6, 28), m), m);
        g.rotation.x = Math.PI / 2; g.position.set(x, y + 0.15, z); g.userData.spin = 0.9;
        break;
      }
    }
    scene.add(g);
    return g;
  }
  function syncSkillFx(dt) {
    try { cascade.tick(dt); } catch (_) {}
    try { valorFx.update(dt); } catch (_) {}
    const live = new Set();
    for (const ef of ai.worldEffects) {
      if (!ef || !ef.id) continue;
      live.add(ef.id);
      let rec = skillFx.get(ef.id);
      if (!rec) {
        const fxKey = ef.fx || '';
        const staticWorld = ef.kind !== 'projectile' && ef.kind !== 'device' && ef.kind !== 'pet' && ef.kind !== 'trail';
        const inline = staticWorld && INLINE_FX.has(fxKey);
        const official = (staticWorld && !inline) ? officialSkillFor(ef) : null;
        if (inline) {
          // S16.90 三大技能主体照搬官方场景同款 valorstrike FX（Jett 白烟 / Phoenix 熔岩 / Sage 玉墙）
          const g = new THREE.Group(); g.visible = false;
          const pt = { x: ef.x ?? 0, y: ef.y ?? 0, z: ef.z ?? 0 };
          const life = Math.min(14, Math.max(0.8, ef.duration || 4));
          try {
            if (fxKey === 'phoenix.q') valorFx.spawnHotHands(pt, { radius: Math.max(3.0, Math.min(4.0, ef.radius || 3.3)), life });
            else if (fxKey === 'jett.c') { try { cascade.smoke(pt, { r: 3.25, life, color: [0.74, 0.8, 0.84], color2: [0.36, 0.45, 0.5], alpha: 1.0, rim: 0.35, solid: 0.88 }); } catch (_) { valorFx.spawnJettCloud(pt, { radius: 2.15, life }); } }
            else if (fxKey === 'sage.c') valorFx.spawnSageWall({ x: pt.x, z: pt.z }, ef.yaw || 0, { baseY: pt.y, life });
          } catch (e) { console.warn('[botmatch] valorFx cast', fxKey, e); }
          rec = { obj: g, mats: [], eff: ef, baseYaw: ef.yaw || 0, spin: 0, officialCas: true, officialInline: true };
        } else if (official) {
          // 官方 Cascade 原版粒子接管技能主体；隐藏占位 group 保持生命周期/清理逻辑一致
          const g = new THREE.Group(); g.visible = false;
          let casInsts = null;
          try {
            casInsts = cascade.playAbility(official.en, official.slot, { x: ef.x ?? 0, y: ef.y ?? 0, z: ef.z ?? 0 }, {
              role: 'world', life: Math.min(14, Math.max(0.8, ef.duration || 3)), tag: String(ef.id),
            });
          } catch (e) { console.warn('[botmatch] cascade cast', ef.fx, e); }
          rec = { obj: g, mats: [], eff: ef, baseYaw: ef.yaw || 0, spin: 0, officialCas: true, casInsts: Array.isArray(casInsts) ? casInsts : null };
        } else {
          rec = { obj: makeSkillFx(ef), mats: [], eff: ef, baseYaw: ef.yaw || 0, spin: 0 };
        }
        skillFx.set(ef.id, rec);
      }
      rec.eff = ef;
      // S16.27 投掷物/装置/召唤物由运行时逐帧更新位置；S17.00 能量墙前推也同步
      if (ef.kind === 'projectile' || ef.kind === 'device' || ef.kind === 'pet' || ef.kind === 'wall') rec.obj.position.set(ef.x || 0, ef.y || 0, ef.z || 0);
      const total = Math.max(0.1, ef.duration || 1), rem = Math.max(0, ef.remaining ?? 0);
      const fade = Math.min(1, rem / Math.min(1.2, total) * 1.1 + 0.05);
      const prog = 1 - Math.min(1, rem / total);
      const flick = rec.obj.userData.flicker ? (0.78 + 0.22 * Math.sin(performance.now() * 0.011 + (rec.obj.position.x + rec.obj.position.z))) : 1;
      for (const m of rec.obj.children) {
        const ud = m.userData || {};
        // S16.28 动态粒子：雾团绕心旋转 / 火星向外抛射 / 墙体上升光屑 / 区域浮游光点
        if (ud.fxAnim) {
          if (ud.fxAnim === 'puff') {
            const a = (ud.seed || 0) + prog * 1.7 * (ud.dir || 1), rr = ud.orbR || 1;
            m.position.set(Math.cos(a) * rr, (ud.baseY || 1) + Math.sin(prog * 5 + (ud.seed || 0)) * 0.3, Math.sin(a) * rr);
            m.scale.setScalar(0.65 + Math.min(1, prog * 3) * 0.55);
            ud.fxFade = Math.min(1, prog * 6);
          } else if (ud.fxAnim === 'spark') {
            const k = 0.35 + prog * 1.0, dist = (ud.reach || 2) * k;
            m.position.set((ud.ux || 0) * dist, 0.75 + (ud.uy || 0) * dist, (ud.uz || 0) * dist);
            m.scale.setScalar(Math.max(0.15, 1 - prog * 0.65));
            ud.fxFade = Math.max(0, 1 - prog * 1.05);
          } else if (ud.fxAnim === 'rise') {
            m.position.y = ((prog * (ud.speed || 0.8) + (ud.seed || 0)) % 1) * (ud.h || 2.4);
            ud.fxFade = Math.max(0.05, 1 - prog * 0.85);
          } else if (ud.fxAnim === 'mote') {
            const a = (ud.seed || 0) * 6.283 + prog * 1.3;
            m.position.set(Math.cos(a) * (ud.orbR || 1), 0.15 + ((prog * (ud.speed || 0.5) + (ud.seed || 0)) % 1) * (ud.h || 1.8), Math.sin(a) * (ud.orbR || 1));
            ud.fxFade = 0.25 + (1 - prog) * 0.75;
          }
        }
        if (m.material && m.material.userData && m.material.userData.baseOpacity != null) {
          const extra = ud.fxFade != null ? ud.fxFade : 1;
          m.material.opacity = Math.max(0.015, Math.min(1, m.material.userData.baseOpacity * fade * flick * extra));
        }
      }
      if (rec.obj.userData.spin && ef.kind !== 'wall') {
        if (ef.kind === 'projectile') rec.obj.rotation.y += dt * rec.obj.userData.spin;
        else { rec.spin += dt * rec.obj.userData.spin; rec.obj.rotation.y = rec.baseYaw + rec.spin; }
      }
      if (rec.obj.userData.tick) rec.obj.userData.tick(rec.obj, prog, rem, total);
      if (ef.kind === 'explosive' || ef.kind === 'flash') {
        rec.obj.scale.setScalar(0.45 + prog * 0.9);
      }
    }
    for (const [id, rec] of skillFx) {
      if (live.has(id)) continue;
      if (rec.obj.userData.officialIsoWall) rec.obj.userData.disposed = true;
      scene.remove(rec.obj);
      rec.obj.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      if (rec.casInsts) { for (const inst of rec.casInsts) { try { if (inst) inst.stopped = true; } catch (_) {} } }
      skillFx.delete(id);
    }
  }
  function clearSkillFx() {
    for (const rec of skillFx.values()) {
      if (rec.obj.userData.officialIsoWall) rec.obj.userData.disposed = true;
      scene.remove(rec.obj);
      rec.obj.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    skillFx.clear();
    try { cascade.reset(); } catch (_) {}
    try { valorFx.clear(); } catch (_) {}
  }


  // ───── 枪口火光 + 曳线 + 弹壳特效 ─────
  let glowTex = null;
  try { glowTex = makeGlowTexture(); } catch (e) { glowTex = null; }
  let softTex = null;
  try { softTex = makeSoftTexture(); } catch (e) { softTex = null; }
  // S16.18 枪口焰改由 viewmodel.muzzleFlash 多层立体焰体承担（挂枪口），场景只保留动态火光照亮环境
  const muzzleLight = new THREE.PointLight(0xffb377, 0, 5.8, 2); scene.add(muzzleLight);
  const tracers = [];
  const sparks = [];
  const puffs = []; // S16.65：墙面尘雾 + 命中闪光
  const decals = [];
  // S16.77 镭切刀痕：独立的紫色斜斩发光贴花，绝不复用枪械弹孔
  const slashMarks = [];
  const slashPool = []; // S16.77：刀痕对象池，复用材质/网格，运行期不销毁材质（避免 S16.69 着色器程序 churn）
  let slashTex = null;
  // S16.63：曳光弹改细（官方是 2~4px 暖黄细线，不是粗光柱）
  const tracerGeo = new THREE.CylinderGeometry(0.0042, 0.0062, 1, 5, 1, true);
  const tracerBase = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const sparkGeo = new THREE.PlaneGeometry(1, 1);
  const decalGeo = new THREE.PlaneGeometry(0.19, 0.19);
  const decalMats = makeBulletHoleTextures().map(tex => new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: true,
  }));
  const decalMat = decalMats[0]; // 兼容旧引用
  // S16.47 对局内可见弹壳：从抛壳窗跳出、受重力下坠、落地弹跳滚动后静止
  const casings = [];
  const casingGeo = new THREE.CylinderGeometry(0.0056, 0.0056, 0.022, 8);
  const casingMat = new THREE.MeshStandardMaterial({ color: 0xbf9448, metalness: 0.86, roughness: 0.34, emissive: 0x241705, emissiveIntensity: 0.18 });
  const casingMatRed = new THREE.MeshStandardMaterial({ color: 0x9e3328, metalness: 0.15, roughness: 0.62 });
  // S16.69 卡死修复：瞬时特效（曳光/尘雾/火花）改对象池复用，绝不 dispose 材质。
  // Three 的 material.dispose() 会把着色器程序引用计数减到 0 并销毁程序，下一发子弹新建同类型材质时
  // 会在开火瞬间同步重编译 GPU 着色器（整屏卡死 1~3 秒）。池化后程序全程保活，开火零分配零重编译。
  const tracerPool = [];
  function acquireTracer(color) {
    let tr = tracerPool.pop();
    if (!tr) {
      const mat = tracerBase.clone(); mat.opacity = 0.9;
      const mesh = new THREE.Mesh(tracerGeo, mat); mesh.frustumCulled = false;
      let head = null, headMat = null;
      if (softTex) {
        headMat = new THREE.SpriteMaterial({ map: softTex, color: 0xffe6a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
        head = new THREE.Sprite(headMat); head.renderOrder = 26;
      }
      tr = { mesh, mat, head, headMat };
    }
    tr.mat.color.setHex(color || 0xffe2a0); tr.mat.opacity = 0.9;
    tr.mesh.visible = false; scene.add(tr.mesh);
    if (tr.head) { tr.head.visible = false; tr.headMat.opacity = 0.9; tr.headMat.color.setHex(0xffe6a8); scene.add(tr.head); }
    return tr;
  }
  function releaseTracer(t) {
    scene.remove(t.mesh); if (t.head) scene.remove(t.head);
    t.mesh.visible = false; if (t.head) t.head.visible = false;
    tracerPool.push({ mesh: t.mesh, mat: t.mat, head: t.head, headMat: t.headMat });
  }
  const puffPools = { flash: [], dust: [] };
  function acquirePuff(kind) {
    const pool = kind === 'flash' ? puffPools.flash : puffPools.dust;
    let rec = pool.pop();
    if (!rec) {
      const mat = kind === 'flash'
        ? new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false })
        : new THREE.SpriteMaterial({ map: softTex, color: 0x8d8375, transparent: true, opacity: 0.58, blending: THREE.NormalBlending, depthWrite: false, depthTest: true, toneMapped: false });
      const sp = new THREE.Sprite(mat);
      rec = { obj: sp, mat };
    }
    scene.add(rec.obj); rec.obj.visible = true;
    return rec;
  }
  function releasePuff(p) {
    scene.remove(p.obj); p.obj.visible = false;
    (p.poolKey === 'flash' ? puffPools.flash : puffPools.dust).push({ obj: p.obj, mat: p.mat });
  }
  const sparkPool = [];
  function acquireSpark(color) {
    let rec = sparkPool.pop();
    if (!rec) {
      const mat = new THREE.MeshBasicMaterial({ map: softTex || glowTex, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false });
      const obj = new THREE.Mesh(sparkGeo, mat);
      rec = { obj, mat };
    }
    rec.mat.color.setHex(color); rec.mat.opacity = 0.9;
    scene.add(rec.obj); rec.obj.visible = true;
    return rec;
  }
  function releaseSpark(sp) { scene.remove(sp.obj); sp.obj.visible = false; sparkPool.push({ obj: sp.obj, mat: sp.mat }); }

  // S16.69 着色器预热组：隐藏挂在场景里，进入对局时由 renderer.compile 一次编译完
  // 首次开火（曳光/枪口闪光/火花/弹孔/抛壳）与首次施法用到的材质变体，避免战中首次触发同步编译卡顿
  const warmGroup = new THREE.Group(); warmGroup.name = 'shader-warmup'; warmGroup.visible = false; scene.add(warmGroup);
  {
    const addWarm = (o) => { warmGroup.add(o); return o; };
    addWarm(new THREE.Mesh(tracerGeo, tracerBase));
    const fRec = acquirePuff('flash');
    addWarm(new THREE.Sprite(fRec.mat)); releasePuff({ obj: fRec.obj, mat: fRec.mat, poolKey: 'flash' });
    const dRec = acquirePuff('dust');
    addWarm(new THREE.Sprite(dRec.mat)); releasePuff({ obj: dRec.obj, mat: dRec.mat, poolKey: 'dust' });
    const sRec = acquireSpark(0xffffff);
    addWarm(new THREE.Mesh(sparkGeo, sRec.mat)); releaseSpark({ obj: sRec.obj, mat: sRec.mat });
    addWarm(new THREE.Mesh(casingGeo, casingMat));
    addWarm(new THREE.Mesh(casingGeo, casingMatRed));
    addWarm(new THREE.Mesh(decalGeo, decalMats[0]));
    const fxWarm = [
      skillFxMat(0x9fe8ff, { basic: true, opacity: 0.5 }),
      skillFxMat(0x9fe8ff, { basic: true, opacity: 0.5, double: true }),
      skillFxMat(0x9fe8ff, { basic: true, opacity: 0.5, additive: true }),
      skillFxMat(0x9fe8ff, { basic: true, opacity: 0.5, additive: true, double: true }),
      skillFxMat(0x9fe8ff, { opacity: 0.78 }),
      skillFxMat(0x9fe8ff, { opacity: 0.78, double: true }),
    ];
    for (const m of fxWarm) addWarm(new THREE.Mesh(sparkGeo, m));
  }
  const UP_V = new THREE.Vector3(0, 1, 0);
  let muzzleTimer = 0;
  const tmpV = new THREE.Vector3();

  function getMuzzleWorld() {
    camera.updateMatrixWorld(true);
    if (viewmodel && viewmodel.root) viewmodel.root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    if (viewmodel && viewmodel.getMuzzleWorld(v)) return v;
    return camera.localToWorld(new THREE.Vector3(0.22, -0.16, -0.8));
  }
  // 曳光弹：不再是一条 1px 瞬间直线，而是有飞行速度的发光弹道（头段先走、尾迹跟随、到点消失）
  function spawnTracer(from, to, color) {
    if (tracers.length > 36) releaseTracer(tracers.shift());
    const delta = new THREE.Vector3().subVectors(to, from);
    const dist = delta.length();
    if (dist < 0.5) return;
    const dir = delta.clone().multiplyScalar(1 / dist);
    const tr = acquireTracer(color);
    const mesh = tr.mesh, mat = tr.mat, head = tr.head, headMat = tr.headMat;
    const len = Math.min(5.5, Math.max(1.4, dist * 0.18));
    const travel = Math.min(0.115, dist / 300); // 300m/s 左右视觉飞行速度
    tracers.push({ mesh, mat, from: from.clone(), to: to.clone(), dir, dist, len, travel, t: 0, fade: 0.06, head, headMat });
  }
  // 命中火花 + 墙面尘雾/闪光 + 墙面弹孔
  function spawnPuff(pos, rayDir, opts = {}) {
    if (!softTex) return;
    if (opts.flash) {
      // 命中敌人：中心暖白爆点，极短促
      if (puffs.length > 40) releasePuff(puffs.shift());
      const pr = acquirePuff('flash'); const mat = pr.mat, sp = pr.obj;
      mat.color.setHex(0xffe4b4); mat.opacity = 0.95;
      sp.position.copy(pos); sp.scale.setScalar(0.16); sp.renderOrder = 27;
      puffs.push({ obj: sp, mat, poolKey: 'flash', sprite: true, vel: new THREE.Vector3(0, 0, 0), life: 0.075, total: 0.075, s0: 0.16, s1: 0.30, op0: 0.95, exp: 1 });
      return;
    }
    // 墙面弹着尘雾：2 团柔和灰尘，沿法线外飘并扩散淡出
    const n = new THREE.Vector3(); const ax = Math.abs(rayDir.x), ay = Math.abs(rayDir.y), az = Math.abs(rayDir.z);
    if (ax >= ay && ax >= az) n.set(-Math.sign(rayDir.x) || 1, 0, 0);
    else if (ay >= ax && ay >= az) n.set(0, -Math.sign(rayDir.y) || 1, 0);
    else n.set(0, 0, -Math.sign(rayDir.z) || 1);
    for (let i = 0; i < 2; i++) {
      if (puffs.length > 40) releasePuff(puffs.shift());
      const pr = acquirePuff('dust'); const mat = pr.mat, sp = pr.obj;
      mat.color.setHex(0x8d8375); mat.opacity = 0.58;
      sp.position.copy(pos).addScaledVector(n, 0.03 + i * 0.015);
      sp.scale.setScalar(0.09); sp.renderOrder = 5;
      const vel = n.clone().multiplyScalar(0.45 + Math.random() * 0.35).add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.22 + Math.random() * 0.22, (Math.random() - 0.5) * 0.35));
      puffs.push({ obj: sp, mat, poolKey: 'dust', sprite: true, vel, life: 0.34 + Math.random() * 0.12, total: 0.46, s0: 0.18, s1: 0.86 + i * 0.20, op0: 0.60, exp: 1.25 });
    }
  }
  function spawnImpact(pos, rayDir, opts = {}) {
    const isHit = !!opts.hit;
    const color = isHit ? 0xff4b38 : 0xffb347;
    const n = isHit ? 4 : 6;
    for (let i = 0; i < n; i++) {
      if (sparks.length > 130) releaseSpark(sparks.shift());
      const sr = acquireSpark(color); const mat = sr.mat, obj = sr.obj;
      obj.position.copy(pos);
      obj.scale.setScalar(isHit ? 0.12 : 0.15);
      const rv = new THREE.Vector3((Math.random() - 0.5), (Math.random() * 0.8 + 0.1), (Math.random() - 0.5)).normalize().multiplyScalar((isHit ? 1.2 : 1.7) + Math.random() * (isHit ? 1.7 : 3.0));
      rv.addScaledVector(rayDir, -0.75);
      sparks.push({ obj, mat, vel: rv, life: 0.16 + Math.random() * 0.22, total: 0.38, scale: isHit ? 0.15 : 0.21 });
    }
    if (isHit) spawnPuff(pos, rayDir, { flash: true });
    else {
      // 墙面弹着点瞬间暖白闪光，随后由尘雾接管
      if (softTex) {
        if (puffs.length > 40) releasePuff(puffs.shift());
        const pr = acquirePuff('flash'); const fm = pr.mat, fs = pr.obj;
        fm.color.setHex(0xfff2d8); fm.opacity = 0.95;
        fs.position.copy(pos); fs.scale.setScalar(0.42); fs.renderOrder = 27;
        puffs.push({ obj: fs, mat: fm, poolKey: 'flash', sprite: true, vel: new THREE.Vector3(0, 0, 0), life: 0.085, total: 0.085, s0: 0.42, s1: 0.74, op0: 0.95, exp: 1.4, expScale: 1 });
      }
      spawnPuff(pos, rayDir, {});
    }
    if (!isHit && decals.length < 90 && decalGeo) {
      // S16.47：旧实现把贴花法线朝墙内（背面剔除→完全看不见）；现按墙面主轴反推外法线，贴花贴墙 1.2cm 朝外，
      // 每发随机变体/旋转/尺寸，清晰呈现崩裂墙皮 + 放射裂纹 + 黑孔的写实弹孔
      const ax = Math.abs(rayDir.x), ay = Math.abs(rayDir.y), az = Math.abs(rayDir.z);
      const n = new THREE.Vector3();
      if (ax >= ay && ax >= az) n.set(-Math.sign(rayDir.x) || 1, 0, 0);
      else if (ay >= ax && ay >= az) n.set(0, -Math.sign(rayDir.y) || 1, 0);
      else n.set(0, 0, -Math.sign(rayDir.z) || 1);
      const m = new THREE.Mesh(decalGeo, decalMats[(Math.random() * decalMats.length) | 0]);
      m.position.copy(pos).addScaledVector(n, 0.014);
      m.lookAt(m.position.clone().add(n));
      m.rotateZ(Math.random() * Math.PI * 2);
      const sc = 1.05 + Math.random() * 0.5;
      m.scale.set(sc, sc, sc);
      m.renderOrder = 3;
      scene.add(m);
      decals.push({ mesh: m, life: 22 });
    }
  }
  // S16.77 镭切命中/砍墙：紫色霓虹刀痕 + 命中电离火花（不再生成曳光/弹孔/枪口焰）
  function ensureSlashTex() {
    if (slashTex) return slashTex;
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
      x.clearRect(0, 0, 256, 128); x.lineCap = 'round';
      const stroke = (w, col, blur, dx = 0, dy = 0, a = 1) => {
        x.save(); x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w; x.shadowColor = col; x.shadowBlur = blur;
        x.beginPath(); x.moveTo(38 + dx, 104 + dy); x.quadraticCurveTo(124 + dx, 48 + dy, 222 + dx, 20 + dy); x.stroke(); x.restore();
      };
      stroke(18, '#6c1cff', 26, 0, 0, 0.8); stroke(10, '#b768ff', 18, 0, 0, 0.95);
      stroke(4.5, '#f1dcff', 10, 0, -1, 1); stroke(2, '#ffffff', 4, 0, -1, 1);
      // 细小分叉与末端溅点
      stroke(3, '#c98bff', 8, 12, 14, 0.8); stroke(2, '#e7c8ff', 6, -16, -8, 0.8);
      for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? '#d7a6ff' : '#8a2dff'; x.globalAlpha = 0.5 + Math.random() * 0.4; x.beginPath(); x.arc(36 + Math.random() * 190, 18 + Math.random() * 92, 0.8 + Math.random() * 1.6, 0, 7); x.fill(); }
      slashTex = new THREE.CanvasTexture(c); slashTex.colorSpace = THREE.SRGBColorSpace; slashTex.needsUpdate = true;
    } catch (e) { slashTex = null; }
    return slashTex;
  }
  function acquireSlashMark(tex) {
    let rec = slashPool.pop();
    if (!rec) {
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.98, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      rec = { mesh: m, mat };
    }
    rec.mesh.visible = true; rec.mat.opacity = 0.98;
    return rec;
  }
  function releaseSlashMark(rec) {
    scene.remove(rec.mesh); rec.mesh.visible = false;
    if (slashPool.length < 24) slashPool.push(rec);
  }
  function spawnSlashMark(pos, normal, heavy) {
    const tex = ensureSlashTex(); if (!tex) return;
    while (slashMarks.length >= 20) releaseSlashMark(slashMarks.shift());
    const rec = acquireSlashMark(tex), m = rec.mesh;
    m.scale.set(heavy ? 1.25 : 0.92, heavy ? 0.62 : 0.44, 1);
    const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
    m.position.set(pos.x, pos.y, pos.z).addScaledVector(n, 0.02);
    m.lookAt(m.position.clone().add(n));
    m.rotateZ((heavy ? 1 : 0.78) * (Math.random() < 0.5 ? 1 : -1) * (0.75 + Math.random() * 0.3));
    m.rotateZ(0.2 * (Math.random() - 0.5));
    m.renderOrder = 4; scene.add(m);
    slashMarks.push({ mesh: m, mat: rec.mat, life: heavy ? 8.5 : 6.5, total: heavy ? 8.5 : 6.5 });
  }
  function spawnMeleeHitFx(pos, dir, heavy) {
    const n = heavy ? 9 : 6;
    for (let i = 0; i < n; i++) {
      if (sparks.length > 130) releaseSpark(sparks.shift());
      const sr = acquireSpark(i % 2 ? 0xd9a6ff : 0xffffff); const mat = sr.mat, obj = sr.obj;
      obj.position.copy(pos); obj.scale.setScalar(heavy ? 0.15 : 0.11);
      const rv = new THREE.Vector3((Math.random() - 0.5), (Math.random() * 0.8 + 0.1), (Math.random() - 0.5)).normalize().multiplyScalar((heavy ? 2.2 : 1.6) + Math.random() * 2.2);
      rv.addScaledVector(dir, -0.85);
      sparks.push({ obj, mat, vel: rv, life: 0.16 + Math.random() * 0.18, total: 0.34, scale: heavy ? 0.20 : 0.16 });
    }
    if (softTex) {
      if (puffs.length > 40) releasePuff(puffs.shift());
      const pr = acquirePuff('flash'); const fm = pr.mat, fs = pr.obj;
      fm.color.setHex(0xd6a0ff); fm.opacity = 0.95; fs.position.copy(pos); fs.scale.setScalar(heavy ? 0.42 : 0.30); fs.renderOrder = 27;
      puffs.push({ obj: fs, mat: fm, poolKey: 'flash', sprite: true, vel: new THREE.Vector3(0, 0, 0), life: 0.11, total: 0.11, s0: heavy ? 0.42 : 0.30, s1: heavy ? 0.78 : 0.58, op0: 0.95, exp: 1.2 });
    }
  }
  // 抛壳：从第一人称枪模右侧抛壳窗附近弹出（黄铜弹壳 / 霰弹红色塑料壳）
  function spawnCasing(shotW) {
    if (casings.length >= 28) { const old = casings.shift(); scene.remove(old.mesh); }
    const shell = shotW && (shotW.category === 'shotgun');
    const mesh = new THREE.Mesh(casingGeo, shell ? casingMatRed : casingMat);
    const start = camera.localToWorld(new THREE.Vector3(0.235, -0.098, -0.365));
    mesh.position.copy(start);
    if (shell) mesh.scale.set(1.5, 1.25, 1.5);
    mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 6);
    scene.add(mesh);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const fw = camera.getWorldDirection(new THREE.Vector3());
    const vel = right.clone().multiplyScalar(1.5 + Math.random() * 1.1).addScaledVector(up, 1.15 + Math.random() * 0.75).addScaledVector(fw, 0.15 + Math.random() * 0.3);
    if (controller && controller.vel) { vel.x += controller.vel.x || 0; vel.z += controller.vel.z || 0; }
    casings.push({ mesh, vel, life: 2.6, rest: false, spin: new THREE.Vector3((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 26) });
  }
  const _fxReqs = [];
  const _fxWp = new THREE.Vector3();
  function syncFxLightPool() {
    _fxReqs.length = 0;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    function pushReq(o, d, visible) {
      if (!visible || !d || !(d.intensity > 0.01)) return;
      o.getWorldPosition(_fxWp);
      const dx = _fxWp.x - cx, dy = _fxWp.y - cy, dz = _fxWp.z - cz;
      _fxReqs.push({ x: _fxWp.x, y: _fxWp.y, z: _fxWp.z, color: d.color, intensity: d.intensity, distance: d.distance, decay: d.decay, score: d.intensity / (1 + dx * dx + dy * dy + dz * dz) });
    }
    if (spikeGroup.visible) { const sl = spikeGroup.userData.light; pushReq(sl, sl && sl.userData.fxLight, true); }
    for (const rec of skillFx.values()) {
      rec.obj.traverse(o => { const d = o.userData && o.userData.fxLight; if (d) pushReq(o, d, rec.obj.visible); });
    }
    if (_fxReqs.length > 1) _fxReqs.sort((a, b) => b.score - a.score);
    for (let i = 0; i < fxLightPool.length; i++) {
      const pl = fxLightPool[i], r = _fxReqs[i];
      if (!r) { pl.intensity = 0; pl.position.set(0, -999, 0); continue; }
      pl.position.set(r.x, r.y, r.z); pl.color.setHex(r.color);
      pl.intensity = r.intensity; pl.distance = r.distance; pl.decay = r.decay;
    }
  }
  function updateFx(dt) {
    if (muzzleTimer > 0) { muzzleTimer -= dt; if (muzzleTimer <= 0) muzzleLight.intensity = 0; }
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i]; t.t += dt;
      if (t.t <= t.travel) {
        const head = Math.min(t.dist, t.t * 300);
        const tail = Math.max(0, head - t.len);
        const segLen = Math.max(0.15, head - tail);
        t.mesh.visible = true;
        t.mesh.scale.set(1, segLen, 1);
        t.mesh.quaternion.setFromUnitVectors(UP_V, t.dir);
        t.mesh.position.copy(t.from).addScaledVector(t.dir, tail + segLen / 2);
        t.mat.opacity = 0.9;
        if (t.head) {
          t.head.visible = true;
          t.head.position.copy(t.from).addScaledVector(t.dir, head);
          const hs = 0.11 + 0.022 * Math.sin(t.t * 190);
          t.head.scale.setScalar(hs);
          t.headMat.opacity = 0.95;
        }
      } else {
        const k = 1 - (t.t - t.travel) / t.fade;
        if (k <= 0) { releaseTracer(t); tracers.splice(i, 1); continue; }
        t.mesh.visible = true;
        t.mesh.scale.set(1, Math.max(0.2, Math.min(t.len, t.dist) * k), 1);
        const head = t.dist, tail = Math.max(0, head - Math.min(t.len, t.dist) * k);
        t.mesh.quaternion.setFromUnitVectors(UP_V, t.dir);
        t.mesh.position.copy(t.from).addScaledVector(t.dir, (head + tail) / 2);
        t.mat.opacity = 0.9 * k;
        if (t.head) { t.head.position.copy(t.from).addScaledVector(t.dir, t.dist); t.headMat.opacity = 0.95 * k; t.head.scale.setScalar(0.11 * (0.6 + 0.4 * k)); }
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.life -= dt;
      if (p.life <= 0) { releasePuff(p); puffs.splice(i, 1); continue; }
      const k = p.life / p.total;
      p.obj.position.addScaledVector(p.vel, dt);
      if (p.vel) p.vel.multiplyScalar(1 - Math.min(0.9, dt * 2.2));
      p.obj.scale.setScalar(p.s0 + (p.s1 - p.s0) * Math.pow(1 - k, p.expScale || 0.55));
      p.mat.opacity = p.op0 * Math.pow(k, p.exp);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i]; sp.life -= dt;
      if (sp.life <= 0) { releaseSpark(sp); sparks.splice(i, 1); continue; }
      sp.vel.y -= 7.5 * dt;
      sp.obj.position.addScaledVector(sp.vel, dt);
      const k = sp.life / sp.total;
      sp.obj.scale.setScalar(sp.scale * (0.6 + k * 1.4));
      sp.mat.opacity = Math.max(0, k) * 0.95;
      sp.obj.quaternion.copy(camera.quaternion);
    }
    for (let i = casings.length - 1; i >= 0; i--) {
      const c = casings[i]; c.life -= dt;
      if (c.life <= 0) { scene.remove(c.mesh); casings.splice(i, 1); continue; }
      if (!c.rest) {
        c.vel.y -= 9.2 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.y += c.spin.y * dt; c.mesh.rotation.z += c.spin.z * dt;
        const gy = (controller && controller.pos ? controller.pos.y : 0) + 0.022;
        if (c.mesh.position.y <= gy) {
          c.mesh.position.y = gy;
          if (Math.abs(c.vel.y) > 0.55) { c.vel.y = -c.vel.y * 0.38; c.vel.x *= 0.55; c.vel.z *= 0.55; c.spin.multiplyScalar(0.5); }
          else { c.rest = true; c.mesh.rotation.x = Math.PI / 2; c.mesh.rotation.z = Math.random() * Math.PI; }
        }
      }
    }
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i]; d.life -= dt;
      if (d.life <= 0) { scene.remove(d.mesh); decals.splice(i, 1); }
    }
    for (let i = slashMarks.length - 1; i >= 0; i--) {
      const d = slashMarks[i]; d.life -= dt;
      d.mat.opacity = d.life < 1.4 ? Math.max(0, d.life / 1.4) * 0.98 : 0.98;
      if (d.life <= 0) { releaseSlashMark(d); slashMarks.splice(i, 1); }
    }
  }

  // ───── DOM HUD ─────
  const old = document.getElementById('bm-root'); if (old) old.remove();
  if (!document.getElementById('bm-style')) {
    const st = document.createElement('style'); st.id = 'bm-style'; st.textContent = CSS + S12CSS + S13CSS + S16CSS + ESC_END_CSS; document.head.appendChild(st);
  }
  const root = document.createElement('div'); root.id = 'bm-root';
  root.style.setProperty('--mm-scale', String(Math.max(0.6, Math.min(1.4, Number(settings.minimapSize) || 1))));
  root.innerHTML = `
    <div id="bm-hud">
      <div id="bm-top">
        <div class="bm-team l"><div class="bm-avs" id="bm-avs-l"></div><b id="bm-score-l">0</b></div>
        <i class="bm-emb emb-def" aria-hidden="true"></i>
        <div id="bm-clock"><span id="bm-timer">1:40</span><small id="bm-round">回合 1</small></div>
        <i class="bm-emb emb-atk" aria-hidden="true"></i>
        <div class="bm-team r"><b id="bm-score-r">0</b><div class="bm-avs" id="bm-avs-r"></div></div>
      </div>
      <div id="bm-mbar" aria-hidden="true"></div>
      <div id="bm-mode" style="${sim ? '' : 'display:none'}">${sim ? 'AI 演示 · 观战' : '第一人称 · 对局'}</div>
      <div id="bm-minimap"><div id="bm-loc">${meta.name || mapId}</div><canvas id="bm-mm"></canvas></div>
      <div id="bm-feed"></div>
      <div id="bm-banner"><div class="bmain" id="bm-bmain"></div><div class="bsub" id="bm-bsub"></div></div>
      <div id="bm-channel"><div class="ct" id="bm-ct"></div><div class="cbar"><i id="bm-cfill"></i></div><div class="cs" id="bm-cs"></div></div>
      <div id="bm-hitmark"><i></i><i></i><i></i><i></i></div>
      <div id="bm-cross"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i></div>
      <div id="bm-dmg"></div>
      <div id="bm-dmg-dirs"></div>
      <div id="bm-killconf">
        <div class="kc-inner">
          <div class="kc-ring"><span class="kc-impact"></span><div class="kc-stars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><img class="kc-icon" src="assets/ui/kill-banner/default_banner.png" alt="默认击杀徽记" draggable="false"></div>
          <div class="kc-label">击败</div>
          <div class="kc-bar"><i class="kc-fill"></i></div>
          <div class="kc-sub"></div>
        </div>
      </div>
      <div id="bm-scope"></div>
      <div id="bm-blind"></div>
      <div id="bm-status"></div>
      <div id="bm-skills"></div>
      <div id="bm-skills-hint">C / Q / E / X 施放技能 · B 购买 · 1/2/3 · 滚轮切枪</div>
      <div id="bm-vitals">
        <span class="shield-wrap"><svg viewBox="0 0 34 38" aria-hidden="true"><path d="M17 2 L31 9 L31 26 L17 36 L3 26 L3 9 Z" fill="rgba(8,12,16,.32)" stroke="rgba(243,245,241,.94)" stroke-width="1.8" stroke-linejoin="round"/></svg><span id="bm-sh">0</span></span>
        <span class="hpn" id="bm-hp">100</span>
        <span class="vline"></span>
        <span id="bm-hpbar" style="display:none"></span>
      </div>
      <div id="bm-weapon">
        <div class="wrow"><canvas id="bm-wicon" width="92" height="28"></canvas><div class="wn" id="bm-wname">标配</div></div>
        <div class="ammo"><span id="bm-ammo">13</span><span class="bullet-ic"><i></i><i></i><i></i></span><small id="bm-res">39</small></div>
        <div class="rhint" id="bm-rhint"></div>
        <span class="wline"></span>
      </div>
      <div id="bm-dead" class="bm-hide"><div class="t1">你已阵亡</div><div class="t2" id="bm-deadtip">观战队友中 · A / D 或数字键切换</div></div>
      <div id="bm-specbar" class="bm-hide"><span>观战中</span><b id="bm-specname">—</b><span id="bm-specinfo"></span><span class="sp-keys">A / D 切换焦点</span></div>
      <div id="bm-hint">点击画面开始 · WASD 移动 · 鼠标瞄准 · 左键开火 · 右键开镜 · R 换弹 · B 购买 · C/Q/E/X 技能 · 1/2/3 或滚轮切枪</div>
      <div id="bm-paused" class="bm-hide">已暂停</div>
      ${ESC_HTML}
      <div id="bm-plates"></div>
    </div>
    <div id="bm-scoreboard" class="bm-hide">
      <div id="bm-sb-body"></div>
    </div>
    ${END_HTML}`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id);
  const el = {
    scoreL: $('bm-score-l'), scoreR: $('bm-score-r'), avsL: $('bm-avs-l'), avsR: $('bm-avs-r'),
    clock: $('bm-clock'), timer: $('bm-timer'), round: $('bm-round'),
    feed: $('bm-feed'), banner: $('bm-banner'), bmain: $('bm-bmain'), bsub: $('bm-bsub'),
    channel: $('bm-channel'), ct: $('bm-ct'), cfill: $('bm-cfill'), cs: $('bm-cs'),
    hitmark: $('bm-hitmark'), cross: $('bm-cross'), dmg: $('bm-dmg'), dmgDirs: $('bm-dmg-dirs'),
    killconf: $('bm-killconf'), kcImg: root.querySelector('#bm-killconf img.kc-icon'), kcLabel: root.querySelector('#bm-killconf .kc-label'),
    kcFill: root.querySelector('#bm-killconf .kc-fill'), kcSub: root.querySelector('#bm-killconf .kc-sub'), kcRing: root.querySelector('#bm-killconf .kc-ring'),
    kcStars: root.querySelectorAll('#bm-killconf .kc-stars i'),
    wicon: $('bm-wicon'), wrow: root.querySelector('#bm-weapon .wrow'),
    scoreboard: $('bm-scoreboard'), sbBody: $('bm-sb-body'),
    vitals: root.querySelector('#bm-vitals'), hp: $('bm-hp'), hpbar: $('bm-hpbar'), sh: $('bm-sh'), wname: $('bm-wname'), ammo: $('bm-ammo'), res: $('bm-res'), rhint: $('bm-rhint'),
    dead: $('bm-dead'), specbar: $('bm-specbar'), specname: $('bm-specname'), specinfo: $('bm-specinfo'),
    hint: $('bm-hint'), paused: $('bm-paused'), plates: $('bm-plates'), loc: $('bm-loc'),
    blind: $('bm-blind'), scope: $('bm-scope'), status: $('bm-status'), skills: $('bm-skills'), skillHint: $('bm-skills-hint'),
    end: $('bm-end'), esB: $('bm-es-b'), esR: $('bm-es-r'), eres: $('bm-eres'), estats: $('bm-estats'), again: $('bm-again'), lobby: $('bm-lobby'),
    emvp: $('bm-emvp'), eboard: $('bm-eboard'), eaudio: $('bm-eaudio'), mode: $('bm-mode'), exp: $('bm-exp'),
    endword: $('bm-endword'), endCards: $('bm-end-cards'),
    showcase: $('bm-showcase'), summary: $('bm-summary'), sumBody: $('bm-sum-body'), sumSub: $('sum-sub'),
    sumS0: $('sum-s0'), sumS1: $('sum-s1'), sumEres: $('sum-eres'), continueBtn: $('bm-continue'), backShow: $('bm-back-showcase'),
  };
  if (touchUI) {
    el.hint.style.display = 'none';
    root.classList.add('bm-touch');
    // 触屏端：死亡/观战提示改成触摸操作说明
    const deadTip = root.querySelector('#bm-deadtip'); if (deadTip) deadTip.textContent = '观战队友中 · 点按屏幕或「切换」按钮换人';
  }

  // ───── S16.26 ESC 暂停/设置界面（端瓦官方版式：对局玩家列表 + 通用/控制/准星/画面/音频 + 齿轮弹窗）─────
  const pmRoot = $('bm-pause'), pmSub = $('bm-pm-sub');
  const pmSens = $('pm-sens'), pmAds = $('pm-ads'), pmFov = $('pm-fov'), pmMm = $('pm-mm');
  const pmMaster = $('pm-master'), pmSfx = $('pm-sfx'), pmMusic = $('pm-music'), pmColor = $('pm-chcolor');
  const pmChSize = $('pm-chsize'), pmChThick = $('pm-chthick'), pmChGap = $('pm-chgap'), pmQuality = $('pm-quality');
  const pmVoice = $('pm-voice'), pmInvertY = $('pm-inverty'), pmChOutline = $('pm-choutline'), pmChDot = $('pm-chdot'), pmGrain = $('pm-grain');
  const pmColV = $('pm-chcolor-v');
  const pmVals = {
    sens: $('pm-sens-v'), ads: $('pm-ads-v'), fov: $('pm-fov-v'), mm: $('pm-mm-v'),
    master: $('pm-master-v'), sfx: $('pm-sfx-v'), music: $('pm-music-v'),
    chsize: $('pm-chsize-v'), chthick: $('pm-chthick-v'), chgap: $('pm-chgap-v'),
  };
  const escRowsEl = $('esc-rows'), escMuteEnemy = $('esc-mute-enemy'), escGearPop = $('esc-gear-pop');
  const escLeaveModal = $('esc-leave-confirm'), escSurrenderModal = $('esc-surrender-confirm'), escInfoModal = $('esc-info-modal');
  const escInfoTitle = $('esc-info-title'), escInfoBody = $('esc-info-body'), escToastEl = $('esc-toast');
  let pauseOpen = false, escTab = 'match', escToastTimer = 0;
  // S16.88：ESC 防抖与指针锁抑制——解决 Esc 关暂停菜单后立刻被 pointerlockchange/同一次按键弹回、一直关不掉的问题
  let escOpenedAt = 0, escSuppressLockUntil = 0;
  const escNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const escBlocked = new Map(), escComm = new Map(), escVol = new Map();
  let muteEnemyChat = !!(save && save.settings && save.settings.muteEnemyText);

  function escSave() { try { if (save) saveGame(save); } catch (_) {} }
  function escSetSw(btn, on) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const sp = btn.querySelector('span'); if (sp) sp.textContent = on ? '开启' : '关闭';
  }
  function escSyncPreview() {
    const p = $('esc-ch-prev'); if (!p) return;
    const color = pmColor.value || '#00ff88';
    const len = +pmChSize.value, gap = +pmChGap.value, th = +pmChThick.value;
    const dot = pmChDot.getAttribute('aria-pressed') === 'true';
    const outline = pmChOutline.getAttribute('aria-pressed') === 'true';
    p.style.setProperty('--pch', color);
    const sh = outline ? '0 0 0 1px rgba(0,0,0,.62)' : 'none';
    const set = (sel, w, h, left, top) => {
      const el = p.querySelector(sel); if (!el) return;
      el.style.display = (len <= 0 || th <= 0) ? 'none' : 'block';
      el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.boxShadow = sh; el.style.background = color;
    };
    set('.t', th, len, -th / 2, -(gap + len));
    set('.b', th, len, -th / 2, gap);
    set('.l', len, th, -(gap + len), -th / 2);
    set('.r', len, th, gap, -th / 2);
    const d = p.querySelector('.dot'); const ds = Math.max(2, th);
    d.style.display = dot ? 'block' : 'none';
    d.style.width = ds + 'px'; d.style.height = ds + 'px'; d.style.left = (-ds / 2) + 'px'; d.style.top = (-ds / 2) + 'px';
    d.style.boxShadow = sh; d.style.background = color;
  }
  function pmSync() {
    const st = (save && save.settings) || {};
    pmSens.value = st.sensitivity ?? controller.sensitivity ?? 0.35;
    pmAds.value = st.adsSensitivity ?? controller.adsSensMul ?? 1;
    pmFov.value = st.fov ?? controller.hfov ?? 103;
    pmMm.value = st.minimapSize ?? 1;
    pmMaster.value = st.masterVolume ?? 80;
    pmSfx.value = st.sfxVolume ?? 80;
    pmMusic.value = st.musicVolume ?? 40;
    pmColor.value = st.crosshairColor || '#00ff88';
    pmChSize.value = st.crosshairSize ?? 6;
    pmChThick.value = st.crosshairThickness ?? 2;
    pmChGap.value = st.crosshairGap ?? 3;
    pmQuality.value = st.quality || '中';
    escSetSw(pmVoice, st.agentVoices !== false);
    escSetSw(pmInvertY, !!controller.invertY || !!st.invertY);
    escSetSw(pmChOutline, st.crosshairOutline !== false);
    escSetSw(pmChDot, st.crosshairDot !== false);
    escSetSw(pmGrain, !!st.grain);
    pmVals.sens.textContent = (+pmSens.value).toFixed(2);
    pmVals.ads.textContent = (+pmAds.value).toFixed(2);
    pmVals.fov.textContent = Math.round(+pmFov.value);
    pmVals.mm.textContent = (+pmMm.value).toFixed(2);
    pmVals.master.textContent = Math.round(+pmMaster.value);
    pmVals.sfx.textContent = Math.round(+pmSfx.value);
    pmVals.music.textContent = Math.round(+pmMusic.value);
    pmVals.chsize.textContent = String(Math.round(+pmChSize.value));
    pmVals.chthick.textContent = String(Math.round(+pmChThick.value));
    pmVals.chgap.textContent = String(Math.round(+pmChGap.value));
    if (pmColV) pmColV.textContent = String(pmColor.value || '#00ff88').toUpperCase();
    root.style.setProperty('--ch', pmColor.value);
    escSyncPreview();
  }
  function pmApply(key) {
    const st = save && save.settings;
    switch (key) {
      case 'sens': controller.sensitivity = +pmSens.value; if (st) st.sensitivity = +pmSens.value; pmVals.sens.textContent = (+pmSens.value).toFixed(2); break;
      case 'ads': controller.adsSensMul = +pmAds.value; if (st) st.adsSensitivity = +pmAds.value; pmVals.ads.textContent = (+pmAds.value).toFixed(2); break;
      case 'inverty': { const on = pmInvertY.getAttribute('aria-pressed') === 'true'; controller.invertY = on; if (st) st.invertY = on; break; }
      case 'fov': controller.hfov = +pmFov.value; controller.applyFov(); if (st) st.fov = +pmFov.value; pmVals.fov.textContent = Math.round(+pmFov.value); break;
      case 'mm': { const v = +pmMm.value; if (st) st.minimapSize = v; root.style.setProperty('--mm-scale', String(Math.max(0.6, Math.min(1.4, v)))); pmVals.mm.textContent = v.toFixed(2); break; }
      case 'master': audio.setVolume('master', +pmMaster.value / 100); if (st) st.masterVolume = +pmMaster.value; pmVals.master.textContent = Math.round(+pmMaster.value); if (+pmMaster.value > 0) audio.unlock(); break;
      case 'sfx': audio.setVolume('sfx', +pmSfx.value / 100); if (st) { st.sfxVolume = +pmSfx.value; if (st.agentVoices !== false) audio.setVolume('voice', +pmSfx.value / 100); } pmVals.sfx.textContent = Math.round(+pmSfx.value); break;
      case 'music': audio.setVolume('music', +pmMusic.value / 100); if (st) st.musicVolume = +pmMusic.value; pmVals.music.textContent = Math.round(+pmMusic.value); if (+pmMusic.value > 0) audio.unlock(); break;
      case 'voice': { const on = pmVoice.getAttribute('aria-pressed') === 'true'; if (st) st.agentVoices = on; audio.setVolume('voice', on ? ((st && st.sfxVolume) ?? 80) / 100 : 0); if (on) audio.unlock(); break; }
      case 'grain': { const on = pmGrain.getAttribute('aria-pressed') === 'true'; if (st) st.grain = on; try { document.body.classList.toggle('vw-grain', on); window.dispatchEvent(new Event('vw-settings')); } catch (_) {} break; }
      case 'quality': if (st) st.quality = pmQuality.value; try { window.dispatchEvent(new Event('vw-settings')); } catch (_) {} break;
      case 'color': if (st) st.crosshairColor = pmColor.value; root.style.setProperty('--ch', pmColor.value); if (pmColV) pmColV.textContent = String(pmColor.value).toUpperCase(); escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      case 'chsize': if (st) st.crosshairSize = +pmChSize.value; pmVals.chsize.textContent = String(Math.round(+pmChSize.value)); escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      case 'chthick': if (st) st.crosshairThickness = +pmChThick.value; pmVals.chthick.textContent = String(Math.round(+pmChThick.value)); escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      case 'chgap': if (st) st.crosshairGap = +pmChGap.value; pmVals.chgap.textContent = String(Math.round(+pmChGap.value)); escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      case 'choutline': if (st) st.crosshairOutline = pmChOutline.getAttribute('aria-pressed') === 'true'; escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      case 'chdot': if (st) st.crosshairDot = pmChDot.getAttribute('aria-pressed') === 'true'; escSyncPreview(); try { applyCrosshair(root.querySelector('#bm-cross'), (save && save.settings) || {}); } catch (_) {} break;
      default: break;
    }
    escSave();
  }
  function escSetTab(tab) {
    escTab = tab || 'match';
    pmRoot.querySelectorAll('.esc-tab').forEach(b => {
      const on = b.dataset.etab === escTab;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    pmRoot.querySelectorAll('.esc-pane').forEach(p => p.classList.toggle('active', p.dataset.epane === escTab));
    const act = pmRoot.querySelector('.esc-pane.active'); if (act) act.scrollTop = 0;
  }
  function escHideModals() {
    [escGearPop, escLeaveModal, escSurrenderModal, escInfoModal].forEach(m => m && m.classList.add('bm-hide'));
  }
  function escOpenModal(m) { escHideModals(); if (m) m.classList.remove('bm-hide'); }
  function escInfoShow(title, body) {
    if (escInfoTitle) escInfoTitle.textContent = title;
    if (escInfoBody) { escInfoBody.textContent = ''; body.split('\n').forEach((ln, i) => { if (i) escInfoBody.appendChild(document.createElement('br')); escInfoBody.appendChild(document.createTextNode(ln)); }); }
    escOpenModal(escInfoModal);
  }
  function escToast(msg) {
    if (!escToastEl) return;
    escToastEl.textContent = msg; escToastEl.classList.remove('bm-hide');
    clearTimeout(escToastTimer); escToastTimer = setTimeout(() => escToastEl.classList.add('bm-hide'), 1700);
  }
  function escSyncRow(id) {
    const row = escRowsEl && escRowsEl.querySelector(`[data-esc-row="${id}"]`); if (!row) return;
    const blocked = !!escBlocked.get(id);
    row.classList.toggle('blocked', blocked);
    const bb = row.querySelector('[data-esc-act="block"]');
    if (bb) { bb.classList.toggle('on', blocked); bb.textContent = blocked ? '已屏蔽' : '屏蔽'; }
    ['text', 'voice'].forEach(k => {
      const btn = row.querySelector(`[data-esc-act="${k}"]`); if (!btn) return;
      const on = escComm.has(id + ':' + k) ? !!escComm.get(id + ':' + k) : true;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (k === 'text' && row.classList.contains('enemy') && muteEnemyChat) btn.setAttribute('aria-pressed', 'false');
    });
  }
  function escRenderPlayers() {
    if (!escRowsEl) return;
    const mine = ai.actorsOfTeam(humanTeam).slice().sort((a, b) => (a.id === humanId ? -1 : 0) - (b.id === humanId ? -1 : 0));
    const foes = ai.actorsOfTeam(humanTeam === 'team0' ? 'team1' : 'team0');
    const nick = (list, prefix) => list.map((a, i) => {
      if (a.id === humanId) return { ...a, name: a.name || '你' };
      const isAgentName = !a.name || a.name === a.agentId || a.name === AGENT_CN(a.agentId);
      return { ...a, name: isAgentName ? `${prefix} ${i + 1}` : a.name };
    });
    escRowsEl.innerHTML = nick(mine, '队友').map(a => escRowHTML(a, { allied: true, humanId, agentCN: AGENT_CN })).join('')
      + nick(foes, '敌方').map(a => escRowHTML(a, { allied: false, humanId, agentCN: AGENT_CN })).join('');
    escRowsEl.querySelectorAll('[data-esc-row]').forEach(r => {
      const id = r.dataset.escRow;
      if (escVol.has(id)) {
        const inp = r.querySelector(`[data-esc-vol="${id}"]`), b = r.querySelector(`[data-esc-volval="${id}"]`);
        if (inp) inp.value = escVol.get(id); if (b) b.textContent = String(escVol.get(id));
      }
      escSyncRow(id);
    });
    if (escMuteEnemy) escMuteEnemy.setAttribute('aria-pressed', muteEnemyChat ? 'true' : 'false');
  }
  function escDoSurrender() {
    try {
      const st = ai.match && ai.match.state; if (!st) return;
      if (st.phase === 'matchEnd' || st.phase === 'roundEnd') { closePauseMenu(false); return; }
      const opp = humanTeam === 'team0' ? 'team1' : 'team0';
      const target = (ai.match.cfg && ai.match.cfg.roundsToWin) || 13;
      if ((st.score[opp] || 0) < target - 1) st.score[opp] = target - 1;
      closePauseMenu(false);
      ai.match._endRound(opp, 'surrender');
      if (ai.match.state.phase === 'roundEnd') ai.match.state.timer = Math.min(ai.match.state.timer, 0.65);
    } catch (_) { closePauseMenu(false); }
  }
  function escKeyBack() {
    if (!pauseOpen) return false;
    const anyModal = [escGearPop, escLeaveModal, escSurrenderModal, escInfoModal].some(m => m && !m.classList.contains('bm-hide'));
    if (anyModal) { escHideModals(); return true; }
    return false;
  }
  function openPauseMenu() {
    if (!humanMode || state.endShown) return false;
    if (pauseOpen) return true;
    pauseOpen = true;
    escOpenedAt = escNow();
    state.paused = true;
    state.fireHeld = false; state.adsHeld = false;
    try { controller.resetTouch(); } catch (_) {}
    if (humanId) ai.setHumanFire(humanId, false);
    el.paused.classList.add('bm-hide');
    escHideModals();
    if (escToastEl) escToastEl.classList.add('bm-hide');
    escSetTab('match');
    pmSync();
    escRenderPlayers();
    const sc = ai.match.state.score || {};
    const a = sc.team0 ?? sc.att ?? 0, b = sc.team1 ?? sc.def ?? 0;
    if (pmSub) pmSub.textContent = `比分 ${a} : ${b} · 第 ${ai.match.state.round} 回合`;
    try { document.body.classList.toggle('vw-grain', !!(save && save.settings && save.settings.grain)); } catch (_) {}
    pmRoot.classList.remove('bm-hide');
    el.hint.style.opacity = '0';
    if (document.pointerLockElement === dom) { try { document.exitPointerLock(); } catch (_) {} }
    return true;
  }
  function closePauseMenu(relock = true, fromEsc = false) {
    if (!pauseOpen) return;
    pauseOpen = false;
    escHideModals();
    if (escToastEl) escToastEl.classList.add('bm-hide');
    pmRoot.classList.add('bm-hide');
    state.paused = false;
    // S16.88：关闭后短时间内禁止 pointerlockchange 再次弹暂停；Esc 关闭时不立刻重新请求鼠标锁
    // （浏览器在 Esc 退出指针锁后约 1s 内会拒绝重新锁定，立刻请求失败/回弹会让菜单像“关不掉一直跳”）
    escSuppressLockUntil = escNow() + (fromEsc ? 520 : 260);
    if (relock && !fromEsc && humanMode && !state.endShown && !touchUI) {
      requestPointerLockRaw(dom);
    } else if (humanMode && !touchUI) el.hint.style.opacity = state.locked ? '0' : '1';
  }
  pmRoot.addEventListener('click', (e) => {
    const tabBtn = e.target.closest && e.target.closest('.esc-tab');
    if (tabBtn) { escSetTab(tabBtn.dataset.etab); audio.ui('click'); return; }
    const sw = e.target.closest && e.target.closest('.esc-switch');
    if (sw) {
      const on = sw.getAttribute('aria-pressed') !== 'true';
      escSetSw(sw, on);
      const map = { 'pm-voice': 'voice', 'pm-inverty': 'inverty', 'pm-choutline': 'choutline', 'pm-chdot': 'chdot', 'pm-grain': 'grain' };
      if (map[sw.id]) pmApply(map[sw.id]);
      audio.ui('click'); return;
    }
    const rowAct = e.target.closest && e.target.closest('[data-esc-act]');
    if (rowAct) {
      e.preventDefault(); e.stopPropagation();
      const act = rowAct.dataset.escAct, id = rowAct.dataset.id;
      if (act === 'block') {
        if (escBlocked.get(id)) escBlocked.delete(id); else escBlocked.set(id, true);
        escSyncRow(id); audio.ui('click');
        const row = escRowsEl && escRowsEl.querySelector(`[data-esc-row="${id}"]`); const nm = row?.querySelector('.esc-pn b')?.textContent || ai.actor(id)?.name || '该玩家'; escToast(escBlocked.get(id) ? `已屏蔽 ${nm} 的文字与语音` : `已取消屏蔽 ${nm}`);
      } else if (act === 'report') {
        const row = escRowsEl && escRowsEl.querySelector(`[data-esc-row="${id}"]`); const nm = row?.querySelector('.esc-pn b')?.textContent || ai.actor(id)?.name || '该玩家';
        escToast(`已举报 ${nm} · 举报已提交`);
        audio.ui('click');
      } else if (act === 'text' || act === 'voice') {
        if (act === 'text' && rowAct.closest('.enemy') && muteEnemyChat) { escToast('已开启「静音所有敌方文字聊天」'); return; }
        const key = id + ':' + act;
        const cur = escComm.has(key) ? !!escComm.get(key) : true;
        escComm.set(key, !cur); escSyncRow(id); audio.ui('click');
      }
      return;
    }
    const escBtn = e.target.closest && e.target.closest('[data-esc]');
    if (escBtn) {
      e.preventDefault(); e.stopPropagation();
      const act = escBtn.dataset.esc;
      audio.ui('click');
      if (act === 'gear') escOpenModal(escGearPop);
      else if (act === 'modal-close') escHideModals();
      else if (act === 'gear-settings') { escHideModals(); escSetTab('general'); }
      else if (act === 'gear-support') { escHideModals(); escInfoShow('客户服务', '如在对局中遇到异常、卡顿或疑似违规行为，可在「对局」页签中屏蔽玩家或提交举报。\n所有设置更改都会即时生效并保存到本机。'); }
      else if (act === 'gear-about') { escHideModals(); escInfoShow('关于', '瓦罗紫特 · 无畏契约网页版 S16.26\n端瓦界面还原：ESC 暂停菜单 / 终局结算 / 赛后总结。\n本作为个人学习向网页复刻，与 Riot Games 官方无关。'); }
      else if (act === 'leave') { escHideModals(); escLeaveModal.classList.remove('bm-hide'); }
      else if (act === 'leave-yes') { escHideModals(); closePauseMenu(false); returnToLobby(); }
      else if (act === 'exit-desktop') { escHideModals(); escToast('网页版无法直接关闭页面，已返回大厅'); closePauseMenu(false); returnToLobby(); }
      else if (act === 'surrender') { escOpenModal(escSurrenderModal); }
      else if (act === 'surrender-yes') { escHideModals(); escDoSurrender(); }
      return;
    }
    const pmBtn = e.target.closest && e.target.closest('[data-pm]');
    if (pmBtn) {
      e.preventDefault(); e.stopPropagation();
      const act = pmBtn.dataset.pm;
      if (act === 'resume') closePauseMenu();
      else if (act === 'restart') { closePauseMenu(false); restartMatch(); }
      else if (act === 'quit') { closePauseMenu(false); returnToLobby(); }
      audio.ui('click');
    }
  });
  pmRoot.addEventListener('input', (e) => {
    const id = e.target.id;
    const volId = e.target.dataset && e.target.dataset.escVol;
    if (volId) {
      escVol.set(volId, +e.target.value);
      const b = escRowsEl.querySelector(`[data-esc-volval="${volId}"]`); if (b) b.textContent = String(e.target.value);
      return;
    }
    if (id === 'pm-sens') pmApply('sens');
    else if (id === 'pm-ads') pmApply('ads');
    else if (id === 'pm-fov') pmApply('fov');
    else if (id === 'pm-mm') pmApply('mm');
    else if (id === 'pm-master') pmApply('master');
    else if (id === 'pm-sfx') pmApply('sfx');
    else if (id === 'pm-music') pmApply('music');
    else if (id === 'pm-chcolor') pmApply('color');
    else if (id === 'pm-chsize') pmApply('chsize');
    else if (id === 'pm-chthick') pmApply('chthick');
    else if (id === 'pm-chgap') pmApply('chgap');
  });
  pmRoot.addEventListener('change', (e) => {
    if (e.target.id === 'pm-quality') pmApply('quality');
  });
  if (escMuteEnemy) escMuteEnemy.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    muteEnemyChat = !muteEnemyChat;
    escMuteEnemy.setAttribute('aria-pressed', muteEnemyChat ? 'true' : 'false');
    if (save && save.settings) save.settings.muteEnemyText = muteEnemyChat;
    escSave();
    if (escRowsEl) escRowsEl.querySelectorAll('.esc-row.enemy').forEach(r => escSyncRow(r.dataset.escRow));
    audio.ui('click');
  });
  // S12 程序化音频（原皮；模拟演示默认静音，可用 ?audio=1 开）
  const audio = createAudio({ enabled: humanMode || params?.get('audio') === '1', volume: { master: (settings.masterVolume ?? 80) / 100, sfx: (settings.sfxVolume ?? 80) / 100, voice: settings.agentVoices === false ? 0 : (settings.sfxVolume ?? 80) / 100, music: (settings.musicVolume ?? 40) / 100 } });
  // S16.70：预载本局 10 名特工的官方技能施放音 + 官方实录脚步（错峰解码）
  try { audio.preloadAgentSamples([...team0Agents, ...team1Agents]); } catch (e) { /* ignore */ }
  window.__bmAudio = audio;
  const meAgent = () => (humanMode && humanActor && humanActor.agentId) || humanAgentId;
  const unlockAudio = () => {
    audio.unlock();
    if (humanMode && !state.matchStartingPlayed) { state.matchStartingPlayed = true; audio.announcer('matchStarting'); }
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  if (!humanMode && audio.enabled) audio.announcer('matchStarting');

  let minimap = null;
  try { minimap = new Minimap($('bm-mm'), map, { size: 176, showLabels: true }); } catch (e) { minimap = null; }

  // 名牌
  const plates = new Map();
  for (const a of ai.actors.values()) {
    const d = document.createElement('div');
    d.className = 'bm-plate ' + ((humanMode && a.team === humanTeam) ? 'ally' : (humanMode ? 'enemy' : (a.team === 'team0' ? 'ally' : 'enemy')));
    d.innerHTML = `<span class="nm">${a.name || AGENT_CN(a.agentId)}</span><span class="hb"><i></i></span><span class="st bm-hide"></span>`;
    d.style.display = 'none';
    el.plates.appendChild(d);
    plates.set(a.id, { el: d, hb: d.querySelector('.hb i'), st: d.querySelector('.st'), vis: false, lastLos: -9, los: false });
  }

  // ───── 运行状态 ─────
  const state = {
    time: 0, paused: false, prevPhase: '', endShown: false, resultRecorded: false, matchStartingPlayed: false, spectateId: null, focusId: null,
    deathCam: null,
    focusLocked: false, autoFocusAt: 0, fireHeld: false, adsHeld: false, locked: false, adsBlend: 0,
    hitmarkT: 0, dmgT: 0, bannerUntil: 0, speed: 0,
    camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), camInit: false,
    viewWeaponId: '', lastHudPhase: '', weaponShowUntil: 3.2,
    roundKills: 0, killChainAt: -99, kcUntil: -1, kcStart: -1, kcDur: 4.4, kcHead: false, kcN: 1, kcEmblemDrawn: false,
    scoreboard: false, sbTick: 0, stepT: 0, beepKey: '', topAv: new Map(), topSig: '',
    // S14：残局 / 零封 / 赛点 播报跟踪
    clutchArmed: false, roundDeaths: { team0: 0, team1: 0 },
  };
  // 相机后坐力：WeaponSystem.recoilOffset 真实驱动第一人称视角（含停火回正）
  const appliedRecoil = { ws: null, pitch: 0, yaw: 0 };
  function resetAppliedRecoil(ws = null) {
    appliedRecoil.ws = ws || null;
    appliedRecoil.pitch = ws ? ws.recoilOffset.pitch : 0;
    appliedRecoil.yaw = ws ? ws.recoilOffset.yaw : 0;
  }
  // 顶栏 5 人特工头像（阵亡变灰打叉）
  function buildTopAvatars() {
    const build = (team, host) => {
      host.innerHTML = '';
      for (const a of ai.actorsOfTeam(team)) {
        const wrap = document.createElement('span');
        wrap.innerHTML = agentAvatarHTML(a.agentId, '', AGENT_CN(a.agentId));
        const av = wrap.firstElementChild;
        av.dataset.id = a.id; av.title = `${AGENT_CN(a.agentId)} · ${a.name || ''}`;
        host.appendChild(av);
        state.topAv.set(a.id, av);
      }
    };
    build('team0', el.avsL); build('team1', el.avsR);
  }
  buildTopAvatars();
  // 计分板装备栏武器剪影（离屏 Canvas 缓存成 dataURL）
  const wiconURLCache = new Map();
  function weaponIconURL(id) {
    const key = id || 'classic';
    if (wiconURLCache.has(key)) return wiconURLCache.get(key);
    let url = '';
    try {
      const cv = document.createElement('canvas'); cv.width = 160; cv.height = 48;
      drawWeaponIcon(cv, key, { width: 160, height: 48, color: '#ffffff' });
      url = cv.toDataURL('image/png');
    } catch (e) { url = ''; }
    wiconURLCache.set(key, url);
    return url;
  }
  const keys = { a: false, d: false };

  // ───── S10 技能栏（Canvas 2D 图标）+ 购买菜单 ─────
  const skillBar = { agentId: null, items: [], sig: '' };
  function buildSkillBar(agentId) {
    if (!el.skills || skillBar.agentId === agentId) return;
    const ag = getAgent(agentId) || getAgent('sage');
    if (!ag) return;
    skillBar.agentId = agentId;
    el.skills.innerHTML = '';
    skillBar.items = [];
    for (const slot of ['c', 'q', 'e', 'x']) {
      const def = ag.skills[slot];
      const box = document.createElement('div');
      box.className = 'bm-sk' + (slot === 'x' ? ' ult' : '');
      box.dataset.slot = slot;
      box.dataset.name = def.name || slot.toUpperCase();
      // S16.11：优先显示官方技能图标（valorant-api 同源 assets/skills/{id}_{slot}.png），加载失败回退本地绘制 canvas
      const img = document.createElement('img'); img.className = 'sk-img'; img.alt = ''; img.draggable = false; img.src = skillIconPath(agentId, slot);
      const cv = document.createElement('canvas'); cv.width = 96; cv.height = 72; cv.className = 'sk-cv'; cv.style.display = 'none';
      drawSkillIcon(cv, def.type, { color: '#f1f3ef', accent: slot === 'x' ? '#ffd76a' : '#4fe3c8', width: 96, height: 72 });
      img.addEventListener('error', () => { img.style.display = 'none'; cv.style.display = ''; });
      const k = document.createElement('span'); k.className = 'k'; k.textContent = SLOT_INFO[slot].key;
      const n = document.createElement('span'); n.className = 'n'; n.textContent = '0';
      const chg = document.createElement('span'); chg.className = 'chg';
      const maxPips = slot === 'x' ? Math.min(9, def.ultPoints || 8) : (def.charges || 1);
      const pips = [];
      for (let i = 0; i < maxPips; i++) { const pip = document.createElement('i'); chg.appendChild(pip); pips.push(pip); }
      box.appendChild(img); box.appendChild(cv); box.appendChild(k); box.appendChild(n); box.appendChild(chg);
      const altDef = altModeFor(agentId, slot);
      if (altDef) {
        const altm = document.createElement('span'); altm.className = 'altm'; altm.textContent = '⇧'; box.appendChild(altm);
        box.dataset.alt = altDef.kind;
      }
      if (slot === 'x') box.title = `终极技能：${def.name}（X 键，集满 ${def.ultPoints} 点大招点）` + (altDef ? `\n辅助射击：Shift+X · ${altDef.hint}` : '');
      else box.title = `${SLOT_INFO[slot].label}：${def.name}（${SLOT_INFO[slot].key} 键，充能上限 ${def.charges || 1}）\n${def.desc || ''}` + (altDef ? `\n辅助射击：Shift+${SLOT_INFO[slot].key} · ${altDef.hint}` : '');
      el.skills.appendChild(box);
      skillBar.items.push({ slot, box, n, def, pips, chg });
    }
    if (touchUI && touchCtl && touchCtl.refreshLayout) { try { touchCtl.refreshLayout(); } catch (_) {} }
  }

  let buyMenu = null;
  function inBuyZone(a) {
    if (!a) return false;
    const sp = ai.match.state.sides[a.team] === 'attack' ? map.spawns.attack : map.spawns.defend;
    return Math.hypot(a.pos.x - sp.x, a.pos.z - sp.z) <= 24;
  }
  function buyContext() {
    const st = ai.match.state;
    const side = st.sides[humanTeam];
    const a = humanActor;
    return {
      phase: st.phase, timer: st.timer, round: st.round,
      inBuyZone: a ? (a.alive && inBuyZone(a)) : true,
      score: [st.score.team0, st.score.team1], sides: side,
      agentId: a?.agentId || humanAgentId, playerName: '你不许虾丸',
    };
  }
  function openBuyMenu() {
    if (!buyMenu || !humanActor) return false;
    const st = ai.match.state;
    if (st.phase !== 'buy') {
      if (ai.match.cfg.mode !== 'tdm') showBanner('购买阶段已结束', '仅回合开始的购买阶段可以购买武器与技能', '', 1.6);
      return false;
    }
    if (!humanActor.alive) return false;
    buyMenu.setContext(buyContext());
    buyMenu.open();
    return true;
  }
  function closeBuyMenu() { if (buyMenu && buyMenu.isOpen) buyMenu.close(); }

  if (humanMode) {
    buyMenu = createBuyMenu({
      economy: ai.economy, playerId: humanId, agentId: humanActor.agentId, playerName: '你不许虾丸',
      container: document.body, defaultSelected: 'vandal',
      onChange(ev) {
        if (ev.type === 'open') {
          state.fireHeld = false; state.adsHeld = false;
          try { controller.resetTouch(); } catch (_) {}
          if (humanId) ai.setHumanFire(humanId, false);
          if (document.pointerLockElement === dom) { try { document.exitPointerLock(); } catch (_) {} }
        } else if (ev.type === 'buy' || ev.type === 'refund') {
          ai.humanSyncLoadout(humanId);
          if (syncViewWeapon(false, true)) audio.equip(state.viewWeaponId);
          audio.ui(ev.type === 'buy' ? 'buy' : 'click');
        }
      },
    });
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('wheel', onWheel, { passive: false });
  dom.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  dom.addEventListener('contextmenu', onCtx);
  document.addEventListener('pointerlockchange', onLockChange);
  el.again.addEventListener('click', () => { restartMatch(); });
  el.lobby.addEventListener('click', () => { returnToLobby(); });
  if (el.continueBtn) el.continueBtn.addEventListener('click', () => { audio.ui('click'); openSummary(); });
  if (el.backShow) el.backShow.addEventListener('click', () => { audio.ui('click'); backToShowcase(); });
  if (el.summary) el.summary.addEventListener('click', (e) => {
    const tb = e.target.closest && e.target.closest('.sum-tab');
    if (!tb) return;
    e.preventDefault(); e.stopPropagation();
    renderSummaryTab(tb.dataset.stab || 'overview');
    audio.ui('click');
  });

  function onCtx(e) { e.preventDefault(); }
  function onLockChange() {
    state.locked = document.pointerLockElement === dom;
    if (state.locked) el.hint.style.opacity = '0';
    else {
      state.fireHeld = false; state.adsHeld = false;
      if (humanMode && humanActor?.alive && !isSpectating()) el.hint.style.opacity = '1';
      // 玩家按 Esc 解锁指针（浏览器不允许拦截）→ 弹出暂停菜单；购买/结算界面除外
      // S16.88：刚关闭菜单/程序化解锁的抑制窗口内不再弹回，避免暂停页反复跳出来关不掉
      if (humanMode && !sim && !state.endShown && !(buyMenu && buyMenu.isOpen) && !pauseOpen && escNow() >= escSuppressLockUntil) openPauseMenu();
    }
  }
  function onMouseDown(e) {
    if (buyMenu && buyMenu.isOpen) return;
    if (e.target.closest && e.target.closest('#bm-end')) return;
    if (humanMode && !sim && !state.locked) {
      if (state.endShown) return;
      if (!touchUI) requestPointerLockRaw(dom);   // S16.7：触摸设备不请求鼠标锁
      return;
    }
    if (!humanMode) return;
    if (e.button === 0) { state.fireHeld = true; ai.setHumanFire(humanId, true); }
    else if (e.button === 2) state.adsHeld = true;
  }
  function onMouseUp(e) {
    if (buyMenu && buyMenu.isOpen) { if (e.button === 0) state.fireHeld = false; return; }
    if (e.button === 0) { state.fireHeld = false; if (humanId) ai.setHumanFire(humanId, false); }
    else if (e.button === 2) state.adsHeld = false;
  }
  function isSpectating() { return !!state.spectateId; }

  function aliveOfTeam(team) { return ai.actorsOfTeam(team).filter(a => a.alive); }
  function pickTeammateForSpec(exclude = null) {
    const arr = aliveOfTeam(humanTeam).filter(a => a.id !== exclude && a.id !== humanId);
    if (!arr.length) return null;
    return arr[(Math.max(0, arr.findIndex(a => a.id === state.spectateId)) + 1) % arr.length]?.id || arr[0].id;
  }
  function startSpectate(preferId = null) {
    state.deathCam = null;
    state.spectateId = preferId || pickTeammateForSpec(null);
    state.camInit = false;
    state.fireHeld = false; state.adsHeld = false;
    state.dmgT = 0; el.dmg.classList.remove('show'); el.dead.classList.add('bm-hide');
    if (humanId) ai.setHumanFire(humanId, false);
  }
  function stopSpectate() { state.spectateId = null; state.deathCam = null; state.camInit = false; }

  const SKILL_REASON = {
    no_charge: touchUI ? '技能充能不足 · 点「购买」补充' : '技能充能不足 · 购买阶段按 B 补充', cooldown: '技能冷却中', ult_not_ready: '大招点不足',
    suppressed: '被压制 · 无法施放技能', stunned: '震荡中 · 无法行动', not_live: '当前阶段无法施放技能',
    dead: '已阵亡', no_actor: '未找到角色', bad_args: '无效技能', tdm_disabled: '死斗模式不开放特工技能',
    preparing: '技能准备中 · 稍等片刻再按一次激活',
    no_alt: '该技能没有辅助射击模式',
  };
  function castHumanSkill(slot, alt = false) {
    if (isTdmMode) return { ok: false, reason: 'tdm_disabled' };
    if (!humanMode || !humanActor || !humanActor.alive || state.spectateId || state.endShown) return { ok: false, reason: 'dead' };
    const st = ai.match.state;
    if (st.phase !== 'live' && st.phase !== 'planted' && st.phase !== 'buy') return { ok: false, reason: 'not_live' };
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    // 命中准星指向的墙面/地面（最多 28m），没有命中的投掷物按 9m 落点
    let dist = 9;
    try {
      const eye = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
      const hit = raycastWorld(map.world, eye, { x: dir.x, y: dir.y, z: dir.z }, 28);
      if (hit && hit.t > 1.0) dist = Math.max(1.0, hit.t - 0.35);
    } catch (_) { /* ignore */ }
    let point = { x: camera.position.x + dir.x * dist, y: Math.max(0.2, camera.position.y + dir.y * dist), z: camera.position.z + dir.z * dist };
    // 布置类技能落点向下贴地（墙/烟/陷阱不应悬在半空）
    try {
      const down = raycastWorld(map.world, { x: point.x, y: point.y + 0.6, z: point.z }, { x: 0, y: -1, z: 0 }, 6);
      if (down && down.t != null) point.y = Math.max(0, point.y + 0.6 - down.t);
    } catch (_) { /* ignore */ }
    if (st.phase === 'buy') {
      // 官方购买阶段：屏障内可预置布置类技能；施放点限制在己方出生屏障半径内
      const sp = st.sides[humanTeam] === 'attack' ? map.spawns.attack : map.spawns.defend;
      if (sp) {
        const dx = point.x - sp.x, dz = point.z - sp.z, d = Math.hypot(dx, dz);
        if (d > 23.5) { const k = 23.5 / d; point.x = sp.x + dx * k; point.z = sp.z + dz * k; }
      }
    }
    const before = { x: humanActor.pos.x, y: humanActor.pos.y, z: humanActor.pos.z };
    const res = ai.castSkill(humanId, slot, { point, alt: !!alt });
    if (!res.ok) showBanner('无法施放技能', SKILL_REASON[res.reason] || res.reason || '技能未就绪', '', 1.35);
    else if (res.prepared) {
      // S15 两段式技能（官方 Wiki）：首次按下只进入准备，强化窗口内再按一次才生效
      showBanner(res.name || '技能', `已准备 · ${res.windup.toFixed(1)} 秒后${res.hint || '再按一次激活'}（${res.window.toFixed(1)} 秒内有效）`, 'buy', 1.3);
    } else {
      const si = SLOT_INFO[slot];
      // 位移/传送类技能施放成功后，把结果同步回第一人称控制器（否则下一帧会被 syncHuman 覆盖回去）
      const moved = Math.hypot(humanActor.pos.x - before.x, humanActor.pos.z - before.z) > 0.25 || Math.abs(humanActor.pos.y - before.y) > 0.15;
      if (res.type === 'launch') {
        controller.vel.y = 10.5; controller.grounded = false;
      } else if (res.type === 'blast_pack') {
        controller.vel.y = Math.max(controller.vel.y, 4.6); controller.grounded = false;
      } else if (moved && res.family === 'mobility') {
        controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, controller.yaw, 0);
      }
      showBanner(res.alt ? `辅助射击 · ${res.name || '技能'}` : (res.name || '技能'), res.alt ? `${res.altHint || '辅助射击模式'} ${si ? '· Shift+' + si.key : ''}` : `${si ? si.label + ' · ' + si.key + ' 键' : ''} 已施放`, 'buy', res.alt ? 1.25 : 0.95);
    }
    return res;
  }

  // S16.8：切枪 / 下包拆包抽成函数（键盘与触屏按钮共用）
  function humanSelectSlot(slot) {
    if (!humanMode || !humanActor?.alive || isSpectating() || pauseOpen || state.endShown) return { ok: false };
    const res = ai.humanSelectWeapon(humanId, slot);
    if (res.ok) {
      state.fireHeld = false; state.adsHeld = false;
      ai.setHumanFire(humanId, false);
      if (!res.same) {
        syncViewWeapon(true, true);
        state.crossBloom = 0;
        try { setCrosshairBloom(el.cross, 0); } catch (_) {}
        audio.equip(state.viewWeaponId);
      } else syncViewWeapon(true, false);
      if (!res.same) audio.ui('click');
    }
    return res;
  }
  const WEAPON_SLOTS = ['primary', 'sidearm', 'melee'];
  function humanSelectNext(dir = 1) {
    const cur = humanActor?.weaponSlot || 'primary';
    const i = Math.max(0, WEAPON_SLOTS.indexOf(cur));
    const d = dir < 0 ? -1 : 1;
    for (let k = 1; k <= 3; k++) {
      const r = humanSelectSlot(WEAPON_SLOTS[(i + d * k + 3) % 3]);
      if (r && r.ok) return r;
    }
    return { ok: false };
  }
  // S16.79 滚轮切枪（端瓦同款手感）：上滚/下滚在主武器→副武器→近战之间循环；空槽自动跳过，90ms 防连发
  let lastWheelAt = -1e9;
  function onWheel(e) {
    if (!humanMode || pauseOpen || state.endShown || isSpectating()) return;
    if (buyMenu && buyMenu.isOpen) return;
    if (!humanActor?.alive) return;
    const dy = Number(e.deltaY) || 0;
    if (Math.abs(dy) < 1) return;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - lastWheelAt < 90) { e.preventDefault(); return; }
    lastWheelAt = now;
    e.preventDefault();
    humanSelectNext(dy > 0 ? 1 : -1);
  }
  function humanUse(on) {
    if (!humanMode) return;
    if (on) {
      if (humanActor?.alive && !isSpectating() && !pauseOpen && !state.endShown) { state.useHeld = true; ai.setHumanUse(humanId, true); }
    } else {
      state.useHeld = false;
      if (humanId) ai.setHumanUse(humanId, false);
    }
  }

  function onKeyDown(e) {
    // S16.84：购买菜单自己的 Esc 监听先关闭了菜单并 preventDefault；这里不能再把同一次 Esc 当成「打开暂停/设置」
    if (e.defaultPrevented) return;
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!state.endShown) { state.scoreboard = true; renderScoreboard(); el.scoreboard.classList.remove('bm-hide'); }
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      const on = audio.toggle();
      if (on) audio.unlock();
      const base = sim ? 'AI 演示 · 观战' : '第一人称 · 对局';
    if (el.mode) el.mode.style.display = sim ? '' : 'none';
      el.mode.textContent = base + (on ? ' · 音效 开' : ' · 音效 关');
      showBanner(on ? '音效已开启' : '音效已静音', '官方原皮采样 · 仅原皮', 'buy', 1.1);
      return;
    }
    if (buyMenu && buyMenu.isOpen) {
      if (e.code === 'KeyB' || e.code === 'Escape') { e.preventDefault(); buyMenu.close(); return; }
      // S16.79：购买菜单开着时按 1/2/3 直接关店并切到对应武器（此前会被 return 吞掉，表现为「切不了刀」）
      if (/^Digit[123]$/.test(e.code) && !e.repeat && humanMode && humanActor?.alive && !isSpectating()) { buyMenu.close(); }
      else return;
    }
    if (e.code === 'Escape') {
      if (e.repeat) { e.preventDefault(); return; }
      if (state.endShown) {
        if (el.end.classList.contains('stage-summary')) { e.preventDefault(); backToShowcase(); }
        return;
      }
      e.preventDefault();
      if (pauseOpen) {
        const anyModal = [escGearPop, escLeaveModal, escSurrenderModal, escInfoModal].some(m => m && !m.classList.contains('bm-hide'));
        // 同一次 Esc 刚从指针锁解锁并弹出暂停页时，浏览器可能继续派发 keydown，忽略它避免立刻又被关掉/弹回
        if (!anyModal && escNow() - escOpenedAt < 200) return;
        if (escKeyBack()) return;
        closePauseMenu(false, true);   // Esc 关闭菜单：不立刻回锁，点击画面后再锁定鼠标
      } else openPauseMenu();
      return;
    }
    if (pauseOpen) return;
    if (e.code === 'Enter' && state.endShown) {
      if (el.end.classList.contains('stage-showcase')) openSummary(); else restartMatch();
      return;
    }
    if (e.code === 'KeyP') { state.paused = !state.paused; el.paused.classList.toggle('bm-hide', !state.paused); return; }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = true;
    if (sim || isSpectating()) {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') cycleFocus(-1);
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') cycleFocus(1);
      else if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5)); if (n >= 1 && n <= 5) {
          const a = ai.actorsOfTeam(sim ? 'team0' : humanTeam)[n - 1];
          if (a && a.alive) focusOn(a.id, true);
        }
      }
    }
    if (!humanMode) return;
    if ((e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') && !e.repeat) {
      if (humanActor?.alive && !isSpectating()) {
        const slot = e.code === 'Digit1' ? 'primary' : (e.code === 'Digit2' ? 'sidearm' : 'melee');
        humanSelectSlot(slot);
      }
      return;
    }
    if (e.code === 'Digit4' && !e.repeat) { humanUse(true); return; }
    if (e.code === 'KeyR' && humanActor?.alive && !isSpectating()) { ai.humanReload(humanId); }
    if (e.code === 'KeyB' && !e.repeat) {
      if (buyMenu && buyMenu.isOpen) buyMenu.close(); else openBuyMenu();
      return;
    }
    if (!e.repeat && (e.code === 'KeyC' || e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyX')) {
      castHumanSkill(e.code.slice(3).toLowerCase(), !!e.shiftKey);
    }
  }
  function onKeyUp(e) {
    if (e.code === 'Tab') { state.scoreboard = false; el.scoreboard.classList.add('bm-hide'); return; }
    if (e.code === 'Digit4') { state.useHeld = false; if (humanId) ai.setHumanUse(humanId, false); return; }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = false;
  }

  // ───── S16.8 触屏操控（仅触摸设备）：摇杆 + 拖动视角 + 开火/开镜/换弹/跳/蹲/静步/切枪/互动 + 技能图标可点 + 购买/菜单 ─────
  let touchCtl = null;
  const toggleTouchBtn = (name) => { controller.setTouchBtn(name, !controller.touch[name]); };
  function touchCanControl() {
    if (!humanMode || state.paused || state.endShown || state.spectateId || pauseOpen) return false;
    if (buyMenu && buyMenu.isOpen) return false;
    if (!humanActor || !humanActor.alive) return false;
    const ph = ai.match.state.phase;
    return ph === 'live' || ph === 'planted' || ph === 'buy' || ph === 'roundEnd';
  }
  if (touchUI) {
    const tapCycle = () => { if (isSpectating()) cycleFocus(1, true); };
    touchCtl = createTouchControls({
      dom, controller, mount: root,
      canLook: touchCanControl,
      settings,
      onLook: (dx, dy) => { if (touchCanControl()) controller.applyTouchLook(dx, dy, { ads: !!state.adsHeld }); },
      onCanvasTap: tapCycle,
      rootHidden: () => !!(buyMenu && buyMenu.isOpen) || pauseOpen || state.endShown,
      buttons: [
        { id: 'fire', icon: 'fire', label: '开火', onDown: () => { if (touchCanControl()) { state.fireHeld = true; ai.setHumanFire(humanId, true); } }, onUp: () => { state.fireHeld = false; if (humanId) ai.setHumanFire(humanId, false); }, visible: () => getTouch(save).fireLeft !== 'off' },
        { id: 'fire2', icon: 'fire', label: '开火', onDown: () => { if (touchCanControl()) { state.fireHeld = true; ai.setHumanFire(humanId, true); } }, onUp: () => { state.fireHeld = false; if (humanId) ai.setHumanFire(humanId, false); }, visible: () => { const fr = getTouch(save).fireRight; return fr === 'always' || (fr === 'ads' && !!state.adsHeld); } },
        { id: 'ads', icon: 'ads', label: '瞄准', onDown: () => { if (!touchCanControl()) return; if (getTouch(save).adsMode === 'hold') { state.adsHeld = true; } else { state.adsHeld = !state.adsHeld; } audio.ui('click'); }, onUp: () => { if (getTouch(save).adsMode === 'hold') { state.adsHeld = false; try { controller.adsHeld = false; } catch (_) {} } }, active: () => !!state.adsHeld },
        { id: 'reload', icon: 'reload', label: '换弹', onDown: () => { if (touchCanControl()) ai.humanReload(humanId); } },
        { id: 'jump', icon: 'jump', label: '跳跃', onDown: () => controller.setTouchBtn('jump', true), onUp: () => controller.setTouchBtn('jump', false) },
        { id: 'crouch', icon: 'crouch', label: '下蹲', onDown: () => { if (getTouch(save).crouchMode === 'hold') controller.setTouchBtn('crouch', true); else toggleTouchBtn('crouch'); }, onUp: () => { if (getTouch(save).crouchMode === 'hold') controller.setTouchBtn('crouch', false); }, active: () => controller.touch.crouch },
        { id: 'walk', icon: 'walk', label: '静步', toggle: 'walk', active: () => controller.touch.walk, visible: () => getTouch(save).walkMode !== 'inner' },
        { id: 'swap', icon: 'swap', label: '切枪', onDown: () => { if (touchCanControl()) humanSelectNext(); } },
        { id: 'use', icon: 'use', label: '互动', onDown: () => humanUse(true), onUp: () => humanUse(false) },
        { id: 'spec', icon: 'spec', label: '换人', onDown: () => tapCycle(), visible: () => !!state.spectateId },
        { id: 'buy', icon: 'buy', label: '购买', onDown: () => { if (humanMode && !state.endShown && !pauseOpen) { if (buyMenu && buyMenu.isOpen) closeBuyMenu(); else openBuyMenu(); } }, visible: () => !state.endShown && !state.spectateId && !pauseOpen && ai.match.state.phase === 'buy' && !!humanActor && humanActor.alive },
        { id: 'pause', icon: 'pause', label: '设置', onDown: () => { if (pauseOpen) closePauseMenu(); else if (humanMode && !state.endShown) openPauseMenu(); }, visible: () => !state.endShown },
      ],
    });
    // 技能栏直接点按施放（C/Q/E/X）
    if (el.skills) {
      el.skills.addEventListener('pointerdown', (e) => {
        const sk = e.target && e.target.closest ? e.target.closest('.bm-sk[data-slot]') : null;
        if (!sk) return;
        e.preventDefault(); e.stopPropagation();
        sk.classList.add('down');
        setTimeout(() => sk.classList.remove('down'), 180);
        if (isSpectating() || state.endShown || pauseOpen || state.paused) return;
        if (buyMenu && buyMenu.isOpen) return;
        castHumanSkill(sk.dataset.slot);
      });
    }
  }

  try { applyCrosshair(root.querySelector('#bm-cross'), save.settings || {}); } catch (_) {}

  function focusOn(id, lock = false) {
    const a = ai.actor(id); if (!a) return false;
    state.focusId = id; state.focusLocked = lock; state.camInit = false; state.autoFocusAt = state.time + 8.5;
    return true;
  }
  function cycleFocus(dir = 1, lock = false) {
    if (sim) {
      const list = [...ai.actors.values()].filter(a => a.alive);
      if (!list.length) return;
      const i = Math.max(0, list.findIndex(a => a.id === state.focusId));
      focusOn(list[(i + dir + list.length) % list.length].id, lock);
    } else if (isSpectating()) {
      const list = aliveOfTeam(humanTeam).filter(a => a.id !== humanId);
      if (!list.length) return;
      const i = Math.max(0, list.findIndex(a => a.id === state.spectateId));
      const nx = list[(i + dir + list.length) % list.length];
      state.spectateId = nx.id; state.camInit = false;
    }
  }
  function chooseDirectorFocus() {
    const alive = [...ai.actors.values()].filter(a => a.alive);
    if (!alive.length) return null;
    // 优先下包/拆包者 → 正在交火者 → 顺位下一个
    let pick = alive.find(a => a.defusing) || alive.find(a => a.planting) || alive.find(a => a.visibleId && ai.actors.get(a.visibleId)?.alive);
    if (!pick) {
      const i = Math.max(-1, alive.findIndex(a => a.id === state.focusId));
      pick = alive[(i + 1) % alive.length];
    }
    return pick.id;
  }

  // ───── 事件处理 ─────
  const feedRows = [];
  function actorLabel(a) {
    if (!a) return '?';
    const an = AGENT_CN(a.agentId);
    const pn = a.name || an;
    return a.id === humanId ? `${pn}（你）` : pn;
  }
  function playerNameExtra(a) {
    const an = AGENT_CN(a.agentId), pn = a.name || '';
    return pn && pn !== an ? ` · ${pn}` : '';
  }
  function addFeed(row) {
    const d = document.createElement('div');
    d.className = 'bm-feed-row' + (row.mine ? ' mine' : '') + (row.dead ? ' dead' : '') + (row.head ? ' hs-row' : '');
    const teamCol = (t) => t === 'team1' ? 'rgba(214,56,72,.94)' : 'rgba(30,154,134,.94)';
    d.style.setProperty('--kc', teamCol(row.kTeam));
    d.style.setProperty('--vc', teamCol(row.vTeam));
    d.innerHTML = `<span class="kf-av">${agentAvatarHTML(row.kAgentId || '', '', row.k)}</span>`
      + `<span class="kf-name kf-k">${row.k}</span>`
      + `<canvas class="wi"></canvas><span class="kf-hs">◎</span>`
      + `<span class="kf-name kf-v">${row.v}</span>`
      + `<span class="kf-av">${agentAvatarHTML(row.vAgentId || '', '', row.v)}</span>`;
    el.feed.appendChild(d);
    const cv = d.querySelector('canvas.wi');
    try { drawWeaponIcon(cv, row.weaponId || 'spike', { width: 56, height: 18, color: '#ffffff' }); } catch (e) { /* ignore */ }
    feedRows.push({ el: d, until: state.time + 5.2 });
    while (feedRows.length > 5) { const r = feedRows.shift(); r.el.remove(); }
  }
  function clearFeed() { for (const r of feedRows) r.el.remove(); feedRows.length = 0; }
  function showHitmark(kind, dur = 0.16) {
    // S16.65：每次命中都重播「弹出→回正」动画，爆头金色加大、击杀红色带扩散环
    el.hitmark.className = '';
    void el.hitmark.offsetWidth;
    el.hitmark.className = 'show' + (kind === 'head' ? ' head' : kind === 'kill' ? ' kill' : '');
    state.hitmarkT = dur;
  }
  function showBanner(main, sub = '', cls = '', dur = 2.4) {
    el.bmain.textContent = main; el.bsub.textContent = sub;
    el.banner.className = cls; el.banner.style.opacity = '1';
    state.bannerUntil = state.time + dur;
  }
  function flashDmg() { el.dmg.classList.add('show'); state.dmgT = 0.24; }
  // S13：国服原版底部击杀横幅——普通「击败」/「二连…五连击败」+ 进度条；爆头不再显示「爆头击败」四字，改用官方 Default_HS 红色爆头图标
  function showKillBanner(n = 1, head = false, victimName = '', weaponId = '') {
    const idx = Math.max(1, Math.min(5, n | 0 || 1));
    const multi = { 2: '二连击败', 3: '三连击败', 4: '四连击败', 5: '五连击败' };
    const hsOnly = !!head && idx < 2;
    const label = idx >= 2 ? multi[idx] : (hsOnly ? '' : '击败');
    if (el.kcImg) el.kcImg.src = head ? 'assets/ui/kill-banner/default_banner_hs.png' : 'assets/ui/kill-banner/default_banner.png';
    el.kcLabel.textContent = label;
    el.kcLabel.style.display = label ? '' : 'none';
    el.kcSub.textContent = '';
    el.killconf.dataset.victim = victimName || '';
    el.killconf.dataset.head = head ? '1' : '0';
    el.killconf.dataset.n = String(idx);
    el.killconf.dataset.weapon = weaponId || '';
    el.killconf.dataset.tier = String(idx);
    el.killconf.classList.add('show');
    el.kcRing.classList.remove('fade');
    // 连杀档位：1~5 颗星 = 连杀数；重播弹出/冲击环/星轨动画
    if (el.kcStars && el.kcStars.length) for (let i = 0; i < el.kcStars.length; i++) el.kcStars[i].classList.toggle('on', i < idx);
    el.kcRing.classList.remove('pop');
    void el.kcRing.offsetWidth;
    el.kcRing.classList.add('pop');
    state.kcStart = state.time; state.kcDur = 4.4; state.kcUntil = state.time + 4.4;
    state.kcHead = !!head; state.kcN = idx;
    el.kcFill.style.width = '100%';
  }
  function showStreak() { /* S13：国服不在屏幕上方弹“双杀”大字，多杀只更新底部圆形横幅文字与音效 */ }
  function spawnDamageDir(attackerId) {
    let ang = 0;
    try {
      const att = attackerId ? ai.actor(attackerId) : null;
      const px = humanActor ? controller.pos.x : camera.position.x, pz = humanActor ? controller.pos.z : camera.position.z;
      const yaw = controller.yaw || 0;
      let dx, dz;
      if (att) { dx = att.pos.x - px; dz = att.pos.z - pz; }
      else { dx = (Math.random() - 0.5); dz = -1; }
      // yaw=0 面向 -Z；右方向 (cos yaw, -sin yaw)
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const lx = dx * rx + dz * rz, ly = dx * fx + dz * fz;
      ang = Math.atan2(lx, ly) * 180 / Math.PI;
    } catch (e) { ang = 0; }
    const d = document.createElement('div'); d.className = 'bm-dmg-dir';
    d.style.setProperty('--rot', ang.toFixed(1) + 'deg');
    el.dmgDirs.appendChild(d);
    setTimeout(() => { try { d.remove(); } catch (e) {} }, 520);
  }
  // S13：官方 Tab 计分板（NAME / ULTIMATE / KDA / LOADOUT / CREDS / PING，友方青绿 5 行在上、敌方红 5 行在下）
  function renderScoreboard() {
    const st = ai.match.state;
    const sL = st.score.team0, sR = st.score.team1;
    const ultInfo = (a) => {
      const ag = getAgent(a.agentId) || getAgent('sage');
      const def = ag && ag.skills && ag.skills.x;
      const total = (a.skillState && a.skillState.ultCost) || (def && def.ultPoints) || 8;
      const pts = (a.skillState && a.skillState.ultPoints) || 0;
      return pts >= total ? { txt: 'READY', ready: true } : { txt: `${pts} / ${total}`, ready: false };
    };
    const rowHTML = (a) => {
      const s = a.stats || {};
      const ep = ai.economy && ai.economy.getPlayer ? ai.economy.getPlayer(a.id) : null;
      const credits = ep && Number.isFinite(ep.credits) ? ep.credits : 0;
      const u = ultInfo(a);
      const wid = a.weaponId || 'classic';
      const icon = weaponIconURL(wid);
      const shield = Math.max(0, Math.round(a.shield || 0));
      const ping = 12 + ((a.id.charCodeAt(a.id.length - 1) * 7 + a.id.length * 5) % 26);
      const me = a.id === humanId ? ' me' : '';
      const pn = a.name || AGENT_CN(a.agentId);
      const loadHTML = (icon ? `<img src="${icon}" alt="">` : '') + `<span class="sh">${shield > 0 ? shield : '—'}</span>`;
      return `<tr class="${me}${a.alive ? '' : ' dead'}">`
        + `<td class="sb-name">${agentAvatarHTML(a.agentId, '', AGENT_CN(a.agentId))}<span class="nm"><b>${pn}${me ? '（你）' : ''}</b><small>${AGENT_CN(a.agentId)}</small></span></td>`
        + `<td class="sb-ult${u.ready ? ' ready' : ''}">${u.txt}</td>`
        + `<td class="kda"><b>${s.kills || 0}</b> / <b>${s.deaths || 0}</b> / 0</td>`
        + `<td><span class="load">${loadHTML}</span></td>`
        + `<td><span class="sb-cred">${Number(credits).toLocaleString('en-US')}</span></td>`
        + `<td class="sb-ping">${ping}</td></tr>`;
    };
    const sortTeam = (team) => ai.actorsOfTeam(team).slice().sort((a, b) => perfScore(b) - perfScore(a));
    const rowsL = sortTeam('team0').map(rowHTML).join('');
    const rowsR = sortTeam('team1').map(rowHTML).join('');
    const head = '<tr><th>NAME</th><th>ULTIMATE</th><th>KDA</th><th>LOADOUT</th><th>CREDS</th><th>PING</th></tr>';
    const hist = (ai.snapshot ? ai.snapshot().roundHistory : []) || [];
    const marks = hist.map(r => {
      const lw = r.winner === 'team0';
      return `<span class="mk ${lw ? 'win-l' : 'win-r'}" title="第 ${r.round || ''} 回合 · ${REASON_CN[r.reason] || r.reason || ''}">${lw ? '◆' : '✕'}</span>`;
    }).join('');
    const lSide = st.sides.team0 === 'attack' ? 'ATK' : 'DEF';
    const rSide = st.sides.team1 === 'attack' ? 'ATK' : 'DEF';
    el.sbBody.innerHTML = `<div class="sb-wrap">`
      + `<table class="sb-table sb-team-left"><thead>${head}</thead><tbody>${rowsL}</tbody></table>`
      + `<div class="sb-mid"><span class="side l">${lSide} <b id="bm-sb-a">${sL}</b></span>`
      + `<span id="bm-sb-map" style="display:none">${meta.name || mapId}</span><span id="bm-sb-round" style="display:none">${st.round}</span>`
      + `<div class="marks">${marks}</div>`
      + `<span class="side r"><b id="bm-sb-b">${sR}</b> ${rSide}</span></div>`
      + `<table class="sb-table sb-team-right"><tbody>${rowsR}</tbody></table>`
      + `</div>`;
  }
  function perfScore(a) {
    const s = a.stats || {};
    return (s.kills || 0) * 150 + (s.damage || 0) * 0.6 + (s.headshots || 0) * 50 + (s.plants || 0) * 50 + (s.defuses || 0) * 50;
  }
  // S16.58 出生相机初始俯仰：亚海悬城攻方官方构图机位略微上仰，让屋顶/阳台/报刊亭完整入画
  function spawnInitPitch() {
    try { const st = ai && ai.match && ai.match.state; const side = st ? st.sides[humanTeam] : null; return (map.id === 'ascent' && side === 'attack') ? 0.12 : 0; } catch (_) { return 0; }
  }
  function resetHumanForRound() {
    if (!humanMode) return;
    stopSpectate();
    state.fireHeld = false; state.adsHeld = false; state.adsBlend = 0;
    if (el.scope) el.scope.classList.remove('show');
    resetAppliedRecoil(humanActor ? humanActor.ws : null);
    const a = humanActor;
    if (a) {
      controller.setPosition(a.pos.x, a.pos.y + 0.05, a.pos.z, a.yaw, spawnInitPitch());
      camera.fov = hfovToVfov(fovH, camera.aspect); camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      ai.setHumanFire(humanId, false);
    }
  }

  function handleEvent(e) {
    switch (e.type) {
      case 'roundStart': {
        clearFeed(); state.endShown = false; el.end.classList.add('bm-hide');
        state.roundKills = 0; state.killChainAt = -99; state.kcUntil = -1; state.kcStart = -1; state.beepKey = '';
        el.killconf.classList.remove('show'); el.scoreboard.classList.add('bm-hide'); state.scoreboard = false;
        closeBuyMenu(); clearSkillFx(); audio.ui('click');
        map.mechanics.resetRound();
        resetHumanForRound();
        if (humanMode) ai.humanSyncLoadout?.(humanId);
        state.roundDeaths = { team0: 0, team1: 0 };
        if (isTdmMode || e.tdm) {
          // S14 死斗：没有购买阶段，开局直接开打（发官方 Deathmatch 播报）
          state.clutchArmed = false;
          showBanner('死斗模式', '9 分钟 · 先达 40 杀 · 阵亡 3 秒后重生', 'buy', 2.6);
          audio.announcer('deathmatch');
          break;
        }
        const side = ai.match.state.sides[humanTeam];
        showBanner('购买阶段', `第 ${e.round} 回合 · ${side === 'attack' ? '进攻方' : '防守方'}${humanMode ? (touchUI ? ' · 点右上角「购买」' : ' · 按 B 打开购买菜单') : ''}`, 'buy', 1.9);
        // S14 播报：上半场 / 下半场的最后一个回合（加时不适用）
        {
          const mcfg = ai.match.cfg;
          if (!ai.match.state.overtime && e.round > 0 && (e.round === mcfg.half || e.round === mcfg.half * 2)) {
            audio.announcer('lastRoundOfHalf');
          }
        }
        break;
      }
      case 'phase': {
        if (e.phase === 'buy') {
          if (state.time > state.bannerUntil - 0.1) showBanner('购买阶段', `第 ${ai.match.state.round} 回合 · ${humanMode ? (touchUI ? '点右上角「购买」选购' : '按 B 打开购买菜单') : 'AI 正在自动购买'}`, 'buy', 1.6);
        } else if (e.phase === 'live') {
          closeBuyMenu();
          // 官方进入战斗阶段不弹中央“回合开始”大字，直接收掉购买横幅
          el.banner.style.opacity = '0'; state.bannerUntil = 0;
        }
        break;
      }
      case 'buy': {
        if (humanMode && e.actorId === humanId) {
          const ch = syncViewWeapon(false, true);
          if (ch) audio.equip(state.viewWeaponId);
          audio.ui('buy'); audio.agentVoice(meAgent(), 'buying1', { gap: 8, volume: 0.82 });
        }
        break;
      }
      case 'shot': {
        const isHuman = e.actorId === humanId;
        const shotW = getWeapon(e.weaponId || (isHuman && humanActor ? humanActor.weaponId : null));
        // S16.77 近战完全独立分流：只播官方近战动作/挥刀音/紫色刀光/刀痕，不再走枪口闪光、曳光、弹孔、抛壳、后坐与准星 bloom
        const meleeSwing = !!e.melee || !!(shotW && shotW.category === 'melee');
        if (meleeSwing) {
          const actor = ai.actor(e.actorId);
          if (actor) { actor._shotAt = state.time; actor._meleeAt = state.time; actor._meleeHeavy = !!e.heavy; }
          const heavy = !!e.heavy;
          if (isHuman) {
            if (viewmodel) viewmodel.playMelee(heavy, e.combo || 0);
            audio.shot(shotW || 'knife', { human: true, heavy });
          } else if (actor) {
            // S16.78：AI/其他角色挥刀走官方 FP_Melee 手臂重定向第三人称动作
            const mv = actorViews.get(e.actorId);
            if (mv && mv.avatar && mv.avatar.playMelee) mv.avatar.playMelee(heavy, e.combo || 0);
            if (humanMode && actor.team !== humanTeam) {
            const d = Math.hypot(actor.pos.x - controller.pos.x, actor.pos.z - controller.pos.z);
            if (d < 30) audio.shot(shotW || 'knife', { human: false, distance: d, x: actor.pos.x, y: actor.pos.y + 1.35, z: actor.pos.z, heavy });
            }
          }
          // 人类近战：向前 2.25m 做一次扇形刀痕判定；命中目标则出紫色电离火花，不生成任何子弹效果
          if (isHuman) {
            const originV = camera.getWorldPosition(new THREE.Vector3());
            const dirV = camera.getWorldDirection(new THREE.Vector3());
            const hitT = e.pellets && e.pellets[0] && e.pellets[0].hit ? ai.actor(e.pellets[0].hit.id) : null;
            if (hitT) {
              const hp = new THREE.Vector3(hitT.pos.x, hitT.pos.y + 1.15, hitT.pos.z);
              spawnMeleeHitFx(hp, dirV, heavy);
            } else {
              try {
                const wh = raycastWorld(map.world, originV, { x: dirV.x, y: dirV.y, z: dirV.z }, 2.25);
                if (wh && wh.point && wh.normal) spawnSlashMark(wh.point, wh.normal, heavy);
              } catch (err) {}
            }
          }
          break;
        }
        if (isHuman) audio.shot(shotW || e.weaponId, { human: true });
        else if (humanMode) {
          const sa = ai.actor(e.actorId);
          if (sa && sa.team !== humanTeam) {
            const d = Math.hypot(sa.pos.x - controller.pos.x, sa.pos.z - controller.pos.z);
            if (d < 55) audio.shot(shotW || e.weaponId, { human: false, distance: d, x: sa.pos.x, y: sa.pos.y + 1.45, z: sa.pos.z });
          }
        }
        const wallShotDmg = shotW && shotW.ranges && shotW.ranges[0] ? (shotW.ranges[0].body || 30) : 30;
        if (isHuman) {
          const kickScale = shotW ? (shotW.category === 'sniper' ? 1.45 : shotW.category === 'shotgun' ? 1.25 : shotW.category === 'sidearm' ? 0.85 : 1.0) : 1.0;
          if (viewmodel) viewmodel.kick((e.ads ? 0.55 : 1.0) * kickScale);
          if (!e.melee && !(shotW && shotW.category === 'melee')) spawnCasing(shotW);
          const mp = getMuzzleWorld();
          const silenced = !!(shotW && shotW.silenced);
          if (viewmodel) viewmodel.flashMuzzle(e.ads ? 0.85 : 1, silenced);
          muzzleLight.position.copy(mp); muzzleLight.intensity = silenced ? 1.7 : 3.4; muzzleTimer = silenced ? 0.042 : 0.06;
          // S16.60：开火这一帧立即把准星推到当前散布（不延迟一帧），之后每帧由 updateHuman 平滑跟随扩散/回落
          const shotBloom = spreadToBloomPx(e.spreadDeg || 0);
          state.crossBloom = Math.max(state.crossBloom || 0, shotBloom);
          if (el.cross) { el.cross._chBloom = state.crossBloom; setCrosshairBloom(el.cross, state.crossBloom); }
        }
        const from = isHuman ? getMuzzleWorld() : new THREE.Vector3(e.origin.x, e.origin.y, e.origin.z);
        let color = isHuman ? 0xffe8b0 : 0xffc98a;
        const actor = ai.actor(e.actorId);
        if (actor) actor._shotAt = state.time; // S16.70：驱动官方开火动画
        if (actor && humanMode && actor.team !== humanTeam) color = 0xff9a7a;
        const pellets = (e.pellets || []).slice(0, 5);
        for (const p of pellets) {
          const to = p.to && Number.isFinite(p.to.x) ? new THREE.Vector3(p.to.x, p.to.y, p.to.z) : from.clone().add(new THREE.Vector3(0, 0, -12));
          // 避免枪口在近处产生巨大透视误差
          if (from.distanceTo(to) < 0.5) continue;
          spawnTracer(from, to, color);
          const rayDir = tmpV.copy(to).sub(from).normalize();
          spawnImpact(to, rayDir, { hit: !!p.hit });
          // S11 可破坏石门：子弹打在 400HP 石门上扣血（满血时阻挡穿透，破开后本回合通道打开）
          if (!p.hit) {
            for (const dw of map.dynamicWalls) {
              if (dw.kind !== 'breakable' || dw.broken) continue;
              if (to.x < dw.minX - 0.35 || to.x > dw.maxX + 0.35 || to.z < dw.minZ - 0.35 || to.z > dw.maxZ + 0.35) continue;
              if (to.y < dw.base - 0.2 || to.y > dw.base + dw.height + 0.5) continue;
              const res = map.mechanics.damageWall(dw.id, wallShotDmg);
              if (res.ok && res.broken) showBanner('石门已破坏', '可破坏石门已碎 · 本回合该通道打开', 'win', 1.8);
              break;
            }
          }
        }
        break;
      }
      case 'reloadStart': {
        if (humanMode && e.actorId === humanId && viewmodel) {
          const w = getWeapon(e.weaponId || humanActor.weaponId);
          viewmodel.playReload((w && w.reload) || 2.2);
          audio.reload((w && w.reload) || 2.2, e.weaponId || humanActor.weaponId);
          audio.agentVoice(meAgent(), 'reloading1', { gap: 4, volume: 0.8 });
        }
        break;
      }
      case 'reloadDone': {
        if (humanMode && e.actorId === humanId && viewmodel) viewmodel.reload = 0;
        break;
      }
      case 'hit': {
        if (humanMode && e.attackerId === humanId) {
          showHitmark(e.lethal ? 'kill' : (e.zone === 'head' ? 'head' : ''), e.lethal ? 0.28 : 0.16);
          audio.hit(e.zone === 'head', !!e.lethal);
          // 护盾破碎：本次吸收后目标剩余护盾归零，补破碎采样
          const tv0 = actorViews.get(e.targetId || e.victimId);
          const targetA = ai.actor(e.targetId || e.victimId);
          if (e.absorbed > 0 && targetA && targetA.team !== humanTeam && (targetA.shield || 0) <= 0.01 && tv0 && state.time - (tv0._sbAt ?? -9) > 1.5) {
            tv0._sbAt = state.time;
            audio.shieldBreak();
          }
        }
        const hitTarget = e.targetId || e.victimId;
        if (humanMode && hitTarget === humanId) { flashDmg(); audio.hurt(); spawnDamageDir(e.attackerId); }
        const tv = actorViews.get(hitTarget); if (tv) tv.flash = 1;
        break;
      }
      case 'skillCast': {
        const stype = e.skillType || '';
        const fam = e.family || '';
        const nm = e.name || '';
        const sig = stype + ' ' + fam + ' ' + nm;
        let kind = 'shock';
        if (/smoke|cloud|烟雾|毒幕/.test(sig)) kind = 'smoke';
        else if (/flash|blind|闪|致盲/.test(sig)) kind = 'flash';
        else if (/wall|barrier|ice|墙|屏障|玉城/.test(sig)) kind = 'wall';
        else if (/molly|fire|incend|burn|火|燃烧/.test(sig)) kind = 'molly';
        else if (/heal|revive|resurrect|治疗|复活/.test(sig)) kind = 'heal';
        else if (/dash|blink|teleport|瞬|冲刺|影步/.test(sig)) kind = 'dash';
        else if (e.slot === 'x' || /ult|ultimate|终极/.test(sig)) kind = 'ult';
        if (humanMode) {
          const pos = e.pos || {};
          const dist = Math.hypot((pos.x ?? 0) - controller.pos.x, (pos.z ?? 0) - controller.pos.z);
          const caster = ai.actor(e.actorId);
          if (e.actorId === humanId || dist < 48) audio.ability(kind, { x: pos.x ?? 0, y: (pos.y ?? 0) + 1.0, z: pos.z ?? 0, distance: e.actorId === humanId ? 0 : dist, agentId: caster ? caster.agentId : (e.actorId === humanId ? humanAgentId : null), slot: String(e.slot || '').toLowerCase() });
        }
        break;
      }
      case 'kill': {
        const ka = ai.actor(e.killerId), va = ai.actor(e.victimId);
        const kn = ka ? ka.name : '爆能器';
        const vn = va ? va.name : '?';
        const mine = humanMode && e.killerId === humanId;
        const dead = humanMode && e.victimId === humanId;
        addFeed({
          k: kn + (e.teamKill ? '（误伤）' : ''), v: vn, weaponId: e.weaponId || (kn === '爆能器' ? 'spike' : null),
          head: !!e.headshot, mine, dead,
          kTeam: ka ? ka.team : 'team1', vTeam: va ? va.team : 'team0',
          kAgentId: ka ? (ka.agentId || (ka.isHuman ? humanAgentId : '')) : '', vAgentId: va ? (va.agentId || '') : '',
        });
        if (mine) {
          showHitmark('kill', 0.32);
          if (state.time - state.killChainAt > 8) state.roundKills = 0;
          state.roundKills++; state.killChainAt = state.time;
          showKillBanner(state.roundKills, !!e.headshot, vn, e.weaponId);
          audio.kill(!!e.headshot, state.roundKills); // 官方原皮采样 Base_Kill_1..5
          // S14 官方特工语音：爆头 / 普通击杀，按特工声线；五杀触发官方播报员 ACE
          if (e.headshot) audio.agentVoice(meAgent(), Math.random() < 0.5 ? 'headshot1' : 'headshot2', { gap: 2.4, volume: 0.78 });
          else audio.agentVoice(meAgent(), Math.random() < 0.5 ? 'kill1' : 'kill2', { gap: 2.4, volume: 0.78 });
          if (state.roundKills === 5) {
            audio.announcer('ace');
            // S14：五杀时播放特工本人的官方 ACE 语音
            audio.agentVoice(meAgent(), 'ace1', { gap: 6, force: true, volume: 0.86 });
          }
        }
        if (va) state.roundDeaths[va.team] = (state.roundDeaths[va.team] || 0) + 1;
        // S16.77 官方死亡方案：尸体按「击杀者 → 受害者」方向滑倒；正面中弹后倒、背后中弹前扑
        if (va) {
          let ddx = 0, ddz = 0, kdx = 0, kdz = 0;
          if (ka && ka.id !== va.id) {
            ddx = va.pos.x - ka.pos.x; ddz = va.pos.z - ka.pos.z;
            kdx = -ddx; kdz = -ddz;
          } else if (ka) {
            ddx = -Math.sin(ka.yaw || 0); ddz = -Math.cos(ka.yaw || 0);
            kdx = ddx; kdz = ddz;
          }
          const dl = Math.hypot(ddx, ddz) || 1; ddx /= dl; ddz /= dl;
          const vfx = -Math.sin(va.yaw || 0), vfz = -Math.cos(va.yaw || 0);
          const vk = Math.hypot(kdx, kdz) || 1;
          const frontDot = (kdx / vk) * vfx + (kdz / vk) * vfz;
          const tv = actorViews.get(va.id);
          if (tv) { tv.deathSlide = { dx: ddx, dz: ddz, t: 0 }; tv.deathVariant = frontDot > 0.12 ? 2 : 1; }
          if (dead && !isTdmMode) {
            state.deathCam = {
              t: 0, dur: 2.75, victimId: va.id, killerId: e.killerId || null,
              dx: ddx, dz: ddz,
              px: va.pos.x, py: va.pos.y, pz: va.pos.z,
              kx: ka ? ka.pos.x : null, ky: ka ? ka.pos.y : null, kz: ka ? ka.pos.z : null,
              camPos: null, camLook: null,
            };
          }
        }
        if (dead) {
          spawnDamageDir(e.killerId);
          audio.agentVoice(meAgent(), 'death1', { gap: 1, force: true, volume: 0.8 });
          ai.setHumanFire(humanId, false); state.fireHeld = false; state.adsHeld = false;
          const aliveMates = aliveOfTeam(humanTeam).filter(a => a.id !== humanId);
          if (isTdmMode) {
            // 死斗：阵亡直接等 3 秒重生，不切队友视角
            showBanner('阵亡', '3 秒后在出生点重生', '', 1.5);
          }
          // 非死斗：先播放 2.75s 官方尸体镜头（updateDeathCamera），结束后才交给队友观战
        }
        // S14 残局（Clutch）判定的起点：人类玩家成为己方最后一名存活者，且敌方仍有人存活
        if (humanMode && humanActor && humanActor.alive && !isTdmMode && !state.clutchArmed) {
          const myTeam = humanActor.team, foeTeamId = myTeam === 'team0' ? 'team1' : 'team0';
          const myAlive = ai.actorsOfTeam(myTeam).filter(a => a.alive);
          const foeAlive = ai.actorsOfTeam(foeTeamId).filter(a => a.alive);
          if (myAlive.length === 1 && myAlive[0].id === humanId && foeAlive.length >= 1) {
            state.clutchArmed = true;
            audio.announcer('lastPlayerLeft');
          }
        }
        if (sim && e.victimId === state.focusId) { state.camInit = false; }
        break;
      }
      case 'plantStart': {
        if (sim && !state.focusLocked) focusOn(e.actorId, false);
        if (humanMode && e.actorId === humanId) state.fireHeld = false;
        break;
      }
      case 'defuseStart': {
        if (sim && !state.focusLocked) focusOn(e.actorId, false);
        if (humanMode && e.actorId === humanId) audio.defuse();
        break;
      }
      case 'spikePlanted': {
        showBanner('爆能器已安放', '爆能器正在倒计时 · 守方需尽快拆除', '', 2.2);
        audio.plant();
        if (humanMode && e.actorId === humanId) audio.agentVoice(meAgent(), 'plant1', { gap: 2, force: true, volume: 0.82 });
        if (!isTdmMode) {
          // S14 播报：我方是攻方 → 提醒守包（Protect Spike）；否则播报 Spike Planted
          if (humanMode && ai.match.state.sides[humanTeam] === 'attack') audio.announcer('protectSpike');
          else audio.announcer('spikePlanted');
        }
        break;
      }
      case 'spikeDefused': {
        audio.announcer('defuseSpike');
        if (humanMode && e.actorId === humanId) audio.agentVoice(meAgent(), 'defuse1', { gap: 2, force: true, volume: 0.82 });
        break;
      }
      case 'spikeDetonated': break;
      case 'roundEnd': {
        state.fireHeld = false; if (humanId) ai.setHumanFire(humanId, false);
        const winTeam = e.winner;
        const reasonTxt = (reason, won) => {
          if (reason === 'elimination') return won ? '敌方队伍被淘汰' : '我方队伍被淘汰';
          return REASON_CN[reason] || reason || '';
        };
        if (humanMode) {
          const won = winTeam === humanTeam;
          showBanner(won ? '获胜' : '失败', reasonTxt(e.reason, won), won ? 'win' : 'lose', 2.9);
          audio.round(won, ai.match.state.sides ? ai.match.state.sides[winTeam] : null);
        } else {
          const sideName = (t) => (t === 'team0' ? '青队' : '红队');
          const wonByL = winTeam === 'team0';
          showBanner(`${sideName(winTeam)}获胜`, reasonTxt(e.reason, wonByL), wonByL ? 'win' : 'lose', 2.9);
          audio.round(wonByL, ai.match.state.sides ? ai.match.state.sides[winTeam] : null);
        }
        // S14 播报：残局（Clutch）→ 零封（Flawless）→ 赛点（Match Point），同一时刻只播一条避免叠音
        {
          let spoke = false;
          const stNow = ai.match.state;
          if (state.clutchArmed && humanMode && winTeam === humanTeam) {
            audio.announcer('clutch');
            audio.agentVoice(meAgent(), 'clutch1', { gap: 3, force: true, volume: 0.85 });
            spoke = true;
          }
          state.clutchArmed = false;
          if (!isTdmMode && !e.tdm && !spoke) {
            const deaths = state.roundDeaths || { team0: 0, team1: 0 };
            if ((deaths[winTeam] || 0) === 0) { audio.announcer('flawless'); spoke = true; }
          }
          if (!isTdmMode && !e.tdm && !spoke) {
            const mcfg = ai.match.cfg;
            const mx = Math.max(e.score.team0, e.score.team1);
            if (!stNow.pendingWinner && !stNow.pendingEndgame && !stNow.endgame && mx === mcfg.roundsToWin - 1) {
              audio.announcer('matchPoint'); spoke = true;
            }
          }
          void spoke;
        }
        break;
      }
      case 'matchEnd': {
        closeBuyMenu();
        audio.matchEnd(humanMode ? e.winner === humanTeam : e.winner === 'team0');
        showEndScreen(e);
        break;
      }
      case 'overtime': {
        audio.announcer('overtime');
        showBanner('加时赛', '先领先 2 分的队伍获胜 · 每回合换边', 'buy', 2.5);
        break;
      }
      case 'sideSwitch': {
        audio.announcer('switchSides');
        showBanner('攻防互换', e.overtime ? '加时赛换边' : '下半场开始', 'buy', 2.2);
        break;
      }
      case 'endgame': {
        audio.announcer('endgame');
        showBanner('决胜局', '一回合定胜负 · 每人 5000 经济', 'buy', 2.6);
        break;
      }
      case 'endgameStart': {
        break;
      }
      case 'spikeDropped': {
        if (e.pos && !isTdmMode) {
          let best = null, bd = 1e9;
          for (const stSite of (map.sites || [])) {
            const c = stSite.center; if (!c) continue;
            const d = Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
            if (d < bd) { bd = d; best = stSite; }
          }
          if (best && bd <= 26) audio.announcer(best.name === 'B' ? 'spikeDownB' : 'spikeDownA');
        }
        break;
      }
      case 'revive': {
        if (humanMode && e.actorId === humanId && humanActor) {
          stopSpectate();
          controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, humanActor.yaw, 0);
          camera.fov = hfovToVfov(fovH, camera.aspect); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
          showBanner('已复活', '重返战场', 'win', 1.8);
        }
        break;
      }
      case 'ultPoint': {
        if (humanMode && e.actorId === humanId && e.justReady && humanActor) {
          showBanner('终极技能已就绪', `按 X 施放 · ${humanActor.name || AGENT_CN(humanActor.agentId)}`, 'win', 1.8);
          audio.ui('buy');
        }
        break;
      }
      case 'ultOrb': {
        if (humanMode && e.actorId === humanId) showBanner('终极技能能量球', '大招点 +1', 'buy', 1.15);
        break;
      }
      default: break;
    }
  }

  let aiEventDepth = 0; // >0 表示处于 AI 内部 tick / 快进模拟中，事件由外层统一 drain，避免嵌套处理
  function drainAiEvents() {
    const evs = ai.drainEvents();
    // 快进后一次涌入大量事件时，只保留对 UI 有意义的（最近 12 条），避免 DOM 抖动
    const start = Math.max(0, evs.length - 40);
    for (let i = start; i < evs.length; i++) handleEvent(evs[i]);
    return evs.length;
  }

  function recordMatchResult(e, won, s0, s1) {
    if (state.resultRecorded || !save) return null;
    state.resultRecorded = true;
    const st = ai.match.state;
    const me = humanMode ? humanActor : (ai.actorsOfTeam(humanTeam)[0] || null);
    const ms = (me && me.stats) || {};
    const agentId = (me && me.agentId) || params?.get('agent') || 'jett';
    const kills = ms.kills || 0, deaths = ms.deaths || 0, headshots = ms.headshots || 0;
    const xpGain = 100 + (won ? 150 : 50) + kills * 10;
    const rec = {
      ts: Date.now(), mode: shellMode, mapId: meta.id || mapId, mapName: meta.name || mapId, agentId,
      win: !!won, score: { team0: s0, team1: s1 }, kills, deaths, headshots,
      damage: Math.round(ms.damage || 0), plants: ms.plants || 0, defuses: ms.defuses || 0,
      rounds: ai.stats.rounds || 0, duration: Math.round(state.time), xp: xpGain,
      competitive: shellMode === 'competitive',
    };
    const c = save.career;
    if (shellMode === 'competitive') {
      // S16.21：竞技模式真实定级/RR 结算（前 5 场定级，之后按胜负与表现升降）
      rec.rankChange = applyCompetitiveResult(c, { won: !!won, kills, deaths, headshots });
    }
    c.matches = (c.matches || 0) + 1;
    if (won) c.wins = (c.wins || 0) + 1;
    c.kills = (c.kills || 0) + kills; c.deaths = (c.deaths || 0) + deaths;
    c.headshots = (c.headshots || 0) + headshots; c.rounds = (c.rounds || 0) + rec.rounds;
    c.timePlayed = (c.timePlayed || 0) + rec.duration;
    if (!c.agentStats) c.agentStats = {};
    const as = c.agentStats[agentId] || { kills: 0, deaths: 0, matches: 0, wins: 0 };
    as.kills += kills; as.deaths += deaths; as.matches = (as.matches || 0) + 1; if (won) as.wins = (as.wins || 0) + 1;
    c.agentStats[agentId] = as;
    if (!Array.isArray(c.recent)) c.recent = [];
    c.recent.unshift(rec); c.recent = c.recent.slice(0, 10);
    c.lastMatch = rec;
    const p = save.profile;
    p.xp = (p.xp || 0) + xpGain;
    p.xpNext = p.xpNext || 5000;
    while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.level = (p.level || 1) + 1; p.xpNext = Math.round(p.xpNext * 1.12 / 100) * 100; }
    saveGame(save);
    void st;
    return rec;
  }

  function returnToLobby() {
    const me = humanMode ? humanActor : (ai.actorsOfTeam(humanTeam)[0] || null);
    // S16.7：应用内切回大厅（不整页刷新；地址栏同步为 ?resume=lobby&…）
    appNav.resumeLobby({
      modeKey: shellMode,
      map: mapId,
      agent: (me && me.agentId) || params?.get('agent') || 'jett',
      difficulty,
    });
  }

  const MODE_CN = { competitive: '竞技模式', unrated: '普通模式', swift: '极速模式', tdm: '团队死斗', custom: '自定义' };

  function buildEndCtx(rec, won, s0, s1, winTeam, displayTeam) {
    const actors = [...ai.actors.values()];
    const myTeamId = humanMode ? humanTeam : 'team0';
    const counts = { ally: 1, enemy: 0 };
    const nickMap = new Map();
    actors.slice().sort((a, b) => (a.id === humanId ? -1 : 0) - (b.id === humanId ? -1 : 0)).forEach(a => {
      if (a.id === humanId) { nickMap.set(a.id, a.name || '你'); return; }
      const isAgentName = !a.name || a.name === a.agentId || a.name === AGENT_CN(a.agentId);
      if (!isAgentName) { nickMap.set(a.id, a.name); return; }
      const ally = a.team === myTeamId;
      nickMap.set(a.id, ally ? `队友 ${++counts.ally}` : `敌方 ${++counts.enemy}`);
    });
    const players = actors.map(a => {
      const s = a.stats || {};
      const pn = nickMap.get(a.id) || a.name || AGENT_CN(a.agentId);
      const kills = s.kills || 0, dmg = Math.round(s.damage || 0);
      return {
        id: a.id, team: a.team, agentId: a.agentId, name: pn, shortName: AGENT_CN(a.agentId), isMe: a.id === humanId,
        acs: Math.round(perfScore(a)), k: kills, d: s.deaths || 0, a: s.assists || 0, dmg, hs: s.headshots || 0,
        firstKills: s.firstKills || 0, plants: s.plants || 0, defuses: s.defuses || 0,
        econ: Math.min(100, Math.max(5, Math.round(30 + kills * 2.4 + dmg * 0.11 + (s.plants || 0) * 4 + (s.defuses || 0) * 5))),
      };
    }).sort((a, b) => b.acs - a.acs);
    const hist = (ai.snapshot ? ai.snapshot().roundHistory : []) || [];
    const meP = players.find(p => p.isMe) || players.find(p => p.team === displayTeam) || players[0] || { agentId: 'jett' };
    const agentId = meP.agentId || 'jett';
    const st = ai.match.state;
    const career = save.career || {};
    const agentCareer = (career.agentStats && career.agentStats[agentId]) || null;
    return {
      players, myTeam: humanMode ? humanTeam : displayTeam, displayTeam, winTeam, won: !!won,
      score: { team0: +s0, team1: +s1 }, mapName: meta.name || mapId, modeName: MODE_CN[shellMode] || '普通模式',
      rounds: st.round || (ai.stats && ai.stats.rounds) || 0, duration: Math.round(state.time),
      xp: rec ? rec.xp : 0, profile: { ...(save.profile || {}) }, rec: rec || {}, roundHistory: hist, reasonCN: REASON_CN,
      agentId, agentName: AGENT_CN(agentId), agentCareer,
      careerMatches: career.matches || 0,
      careerWinRate: career.matches ? Math.round(((career.wins || 0) / career.matches) * 100) : 0,
      humanId,
    };
  }

  function renderSummaryTab(tab) {
    const ctx = state.endCtx; if (!ctx || !el.sumBody) return;
    state.sumTab = tab || 'overview';
    if (el.summary) el.summary.querySelectorAll('.sum-tab').forEach(tb => {
      const on = tb.dataset.stab === state.sumTab;
      tb.classList.toggle('active', on); tb.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (state.sumTab === 'scoreboard') el.sumBody.innerHTML = summaryScoreboardHTML(ctx);
    else if (state.sumTab === 'timeline') el.sumBody.innerHTML = summaryTimelineHTML(ctx);
    else if (state.sumTab === 'perf') el.sumBody.innerHTML = summaryPerfHTML(ctx);
    else el.sumBody.innerHTML = summaryOverviewHTML(ctx);
    el.sumBody.scrollTop = 0;
  }

  function openSummary() {
    if (!state.endShown || !state.endCtx) return;
    if (el.showcase) el.showcase.classList.add('bm-hide');
    if (el.summary) el.summary.classList.remove('bm-hide');
    el.end.classList.remove('stage-showcase'); el.end.classList.add('stage-summary');
    renderSummaryTab(state.sumTab || 'overview');
  }

  function backToShowcase() {
    if (!state.endShown) return;
    if (el.summary) el.summary.classList.add('bm-hide');
    if (el.showcase) el.showcase.classList.remove('bm-hide');
    el.end.classList.remove('stage-summary'); el.end.classList.add('stage-showcase');
  }

  function showEndScreen(e) {
    state.endShown = true; state.scoreboard = false; el.scoreboard.classList.add('bm-hide');
    // 终局必须释放鼠标锁，否则点击会继续落到 canvas，导致「继续 / 再来一局 / 返回大厅」无法点击
    try { if (document.pointerLockElement === dom) document.exitPointerLock(); } catch (_) {}
    clearFeed();
    el.killconf.classList.remove('show'); state.kcUntil = -1;
    const st = ai.match.state;
    const s0 = e.score?.team0 ?? st.score.team0, s1 = e.score?.team1 ?? st.score.team1;
    const winTeam = e.winner || (s0 >= s1 ? 'team0' : 'team1');
    const won = humanMode ? winTeam === humanTeam : winTeam === 'team0';
    const displayTeam = humanMode ? humanTeam : winTeam;
    const titleEl = el.end.querySelector('.etitle');
    if (titleEl) titleEl.textContent = '对局结束 · ' + (meta.name || mapId);
    el.esB.textContent = s0; el.esR.textContent = s1;
    el.eres.textContent = won ? '胜利' : '失败';
    el.endword.textContent = won ? '胜利' : '失败';
    el.end.classList.remove('win', 'lose', 'stage-summary');
    el.end.classList.add(won ? 'win' : 'lose', 'stage-showcase');
    // 兼容旧自检/导出：6 项统计与 10 人完整战绩保留在隐藏节点
    const st2 = ai.stats;
    const rows = [
      ['回合数', st2.rounds], ['总击杀', st2.kills], ['爆头命中', st2.headshots],
      ['安放爆能器', st2.plants], ['拆除爆能器', st2.defuses], ['AI 卡死次数', st2.stuck],
    ];
    el.estats.innerHTML = rows.map(r => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
    const rec = recordMatchResult(e, won, s0, s1);
    const ctx = buildEndCtx(rec, won, s0, s1, winTeam, displayTeam);
    state.endCtx = ctx; state.sumTab = 'overview';
    const teamPlayers = ctx.players.filter(p => p.team === displayTeam).sort((a, b) => b.acs - a.acs);
    const mvpP = teamPlayers[0] || ctx.players[0];
    // 官方团队展示：5 名己方特工全身立绘站在半透明数据卡后，MVP 居中（白底 MVP 标签 + 红色渐变卡底）
    el.endCards.innerHTML = endCardsHTML(teamPlayers, { agentCN: AGENT_CN, humanId });
    if (mvpP) {
      const ms = mvpP;
      const meTxt = mvpP.id === humanId ? ' · 你' : '';
      el.emvp.innerHTML = `<div class="m-ic">MVP</div><div><div class="m-t">对局最佳 · MVP${meTxt}</div><div class="m-n">${AGENT_CN(mvpP.agentId)}${playerNameExtra(ai.actor(mvpP.id) || {})}</div></div><div class="m-s">评分 <b>${ms.acs}</b><br>${ms.k} 击杀 · ${ms.d} 阵亡 · ${ms.dmg} 伤害 · ${ms.hs} 爆头</div>`;
    } else el.emvp.innerHTML = '';
    const boardCol = (team) => {
      const list = ctx.players.filter(p => p.team === team).sort((a, b) => b.acs - a.acs);
      const tname = humanMode ? (team === humanTeam ? '我方' : '敌方') : (team === 'team0' ? '青队' : '红队');
      const head = `<div class="eb-h"><span>${tname} · ${team === 'team0' ? s0 : s1} 分</span><span>击杀 / 阵亡 / 伤害</span></div>`;
      const rows2 = list.map(p => `<div class="eb-r${p.isMe ? ' me' : ''}"><span class="en">${AGENT_CN(p.agentId)}${p.name && p.name !== AGENT_CN(p.agentId) ? ' · ' + p.name : ''}${p.isMe ? '（你）' : ''}</span><b>${p.k}</b><b>${p.d}</b><b>${p.dmg}</b></div>`).join('');
      return `<div class="eb-col">${head}${rows2}</div>`;
    };
    el.eboard.innerHTML = boardCol('team0') + boardCol('team1');
    el.eaudio.textContent = '音效：官方原皮采样 + WebAudio 合成环境音 · M 键静音切换 · ' + (audio.enabled ? '当前开启' : '当前静音');
    if (el.exp) el.exp.textContent = rec ? `+${rec.xp} 经验 · 已记入生涯战绩（第 ${save.career.matches} 场）` : '';
    // 赛后总结头部数据
    if (el.sumS0) el.sumS0.textContent = String(s0);
    if (el.sumS1) el.sumS1.textContent = String(s1);
    if (el.sumEres) el.sumEres.textContent = won ? '胜利' : '失败';
    if (el.sumSub) el.sumSub.textContent = `${ctx.mapName} · ${ctx.modeName}`;
    if (el.summary) el.summary.classList.add('bm-hide');
    if (el.showcase) el.showcase.classList.remove('bm-hide');
    el.end.classList.remove('bm-hide');
  }

  // S16.60：把真实角散布换算成屏幕像素（同一 FOV 下与靶场一致），并限制在屏幕可读范围
  function spreadToBloomPx(spreadDeg) {
    const vf = camera.fov * Math.PI / 180;
    const pxPerRad = (window.innerHeight / 2) / Math.max(0.05, Math.tan(vf / 2));
    return Math.min(32, Math.max(0, Math.tan(Math.max(0, spreadDeg || 0) * Math.PI / 180) * pxPerRad));
  }
  function syncViewWeapon(force = false, animate = false) {
    if (!humanMode || !viewmodel || !humanActor) return false;
    const wid = humanActor.weaponId || 'classic';
    const changed = wid !== state.viewWeaponId;
    if (force || changed) {
      state.viewWeaponId = wid;
      state.weaponShowUntil = state.time + 2.6;
      const w = humanActor.weapon || getWeapon(wid) || {};
      try { viewmodel.setWeapon(wid, !!animate, w.equip || 0.75); } catch (e) { /* ignore */ }
      return changed;
    }
    return false;
  }

  // ───── 快进后同步 ─────
  function syncAfterSim() {
    state.adsBlend = 0;
    resetAppliedRecoil(humanActor ? humanActor.ws : null);
    if (humanMode && humanActor) {
      if (humanActor.alive) {
        controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, humanActor.yaw, spawnInitPitch());
        camera.fov = hfovToVfov(fovH, camera.aspect); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        state.spectateId = null; state.deathCam = null;
      } else if (!state.spectateId && !state.deathCam) {
        const aliveMates = aliveOfTeam(humanTeam).filter(a => a.id !== humanId);
        if (aliveMates.length) state.spectateId = aliveMates[0].id;
      }
    }
    for (const v of actorViews.values()) {
      v.prevPos.x = v.actor.pos.x; v.prevPos.y = v.actor.pos.y; v.prevPos.z = v.actor.pos.z; v.speed = 0;
    }
    state.camInit = false;
    syncViewWeapon(true);
  }

  function restartMatch() {
    closeBuyMenu(); clearSkillFx();
    ai.restart();
    if (humanMode && humanId) ai.humanSyncLoadout?.(humanId);
    state.endShown = false; state.resultRecorded = false; state.endCtx = null; state.sumTab = 'overview';
    el.end.classList.add('bm-hide'); el.end.classList.remove('win', 'lose', 'stage-summary'); el.end.classList.add('stage-showcase');
    if (el.summary) el.summary.classList.add('bm-hide');
    if (el.showcase) el.showcase.classList.remove('bm-hide');
    el.banner.style.opacity = '1';
    el.killconf.classList.remove('show'); state.kcUntil = -1; state.kcStart = -1;
    clearFeed(); stopSpectate(); state.prevPhase = ''; state.lastHudPhase = '';
    state.viewWeaponId = ''; state.camInit = false; state.time = Math.max(state.time, 0);
    state.fireHeld = false; state.adsHeld = false; state.adsBlend = 0; state.useHeld = false;
    if (humanId) ai.setHumanUse(humanId, false);
    resetAppliedRecoil(humanActor ? humanActor.ws : null);
    if (el.scope) el.scope.classList.remove('show');
    state.roundKills = 0; state.killChainAt = -99; state.weaponShowUntil = state.time + 3;
    ai.drainEvents();
    const st = ai.match.state;
    if (humanMode && humanActor) {
      controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, humanActor.yaw, 0);
      camera.updateMatrixWorld();
    }
    for (const v of actorViews.values()) {
      v.prevPos.x = v.actor.pos.x; v.prevPos.y = v.actor.pos.y; v.prevPos.z = v.actor.pos.z; v.speed = 0;
      v.speed = 0; v.flash = 0;
    }
    syncViewWeapon(true);
    showBanner('购买阶段', `第 ${st.round} 回合 · ${humanMode ? (touchUI ? '点右上角「购买」选购武器与技能' : '按 B 打开购买菜单 · 购买武器与技能') : 'AI 正在自动购买 · 稍后出门'}`, 'buy', 2.0);
    void aliveOfTeam;
  }

  // ───── 人类玩家每帧更新 ─────
  const lookPrev = { yaw: 0, pitch: 0 };
  function updateHuman(dt) {
    if (!humanMode || !humanActor) return;
    const a = humanActor, st = ai.match.state;
    const inRound = st.phase === 'live' || st.phase === 'planted';
    const inBuy = st.phase === 'buy';
    // 官方 Post-Round：回合结束后的 7 秒内幸存者仍可移动/行动，但不能影响已经确定的胜负
    const inPost = st.phase === 'roundEnd';
    const menuBlock = !!(buyMenu && buyMenu.isOpen);
    const canControl = a.alive && !state.spectateId && (inRound || inBuy || inPost) && !state.endShown && !menuBlock;
    const tcfg = getTouch(save);
    // 开火时自动静步（手瓦操作设置）
    if (canControl && touchUI && tcfg.autoWalkFire && state.fireHeld) { if (!state._autoWalk) { state._autoWalk = true; controller.setTouchBtn('walk', true); } }
    else if (state._autoWalk) { state._autoWalk = false; controller.setTouchBtn('walk', false); }
    const inp = canControl ? controller._input() : { f: 0, s: 0, jump: false };
    const wantMove = !!(inp.f || inp.s || inp.jump);
    // 长按 4 下包/拆包时人物定身；一移动按键就取消动作
    const spikeBusy = !!(a.planting || a.defusing);
    if (spikeBusy && wantMove) {
      state.useHeld = false;
      ai.setHumanUse(humanId, false);
    }
    const rooted = !!(a.planting || a.defusing);
    if (canControl && !rooted) {
      const speedMul = a.skillState ? moveSpeedMul(a.skillState) : 1;
      controller.adsHeld = !!state.adsHeld;
      const wasGrounded = controller.grounded, preVy = controller.vel.y;
      controller.update(dt * speedMul);
      // S16.96：官方起跳/落地采样（仅人类第一人称）
      if (wasGrounded && !controller.grounded && controller.vel.y > 0) audio.jump();
      else if (!wasGrounded && controller.grounded) audio.land({ loud: Math.max(0.55, Math.min(1.15, 0.55 + Math.abs(preVy) * 0.04)) });
      // 技能屏障墙（贤者玉城等）对第一人称控制器同样生效，不能直接穿墙
      if (ai.worldEffects && ai.worldEffects.length) {
        const probe = { pos: { x: controller.pos.x, y: controller.pos.y, z: controller.pos.z }, alive: true };
        ai.resolveWallCollision(probe);
        const wx = probe.pos.x - controller.pos.x, wz = probe.pos.z - controller.pos.z;
        if (Math.abs(wx) + Math.abs(wz) > 1e-4) {
          controller.pos.x = probe.pos.x; controller.pos.z = probe.pos.z;
          controller.vel.x = 0; controller.vel.z = 0; controller._syncCamera();
        }
      }
      // 购买阶段：挡在真实闸口屏障内（官方 Ascent 2+3 道屏障；其他图回退圆形屏障）
      if (inBuy) {
        const side = st.sides[humanTeam] === 'attack' ? 'attack' : 'defend';
        if (buyBarrier) {
          const solved = buyBarrier.collide(controller.pos.x, controller.pos.z, side);
          if (Math.abs(solved.x - controller.pos.x) + Math.abs(solved.z - controller.pos.z) > 1e-4) {
            controller.pos.x = solved.x; controller.pos.z = solved.z;
            controller.vel.x = 0; controller.vel.z = 0;
            controller._syncCamera();
          }
        } else {
          const sp = side === 'attack' ? map.spawns.attack : map.spawns.defend;
          const dx = controller.pos.x - sp.x, dz = controller.pos.z - sp.z, bd = Math.hypot(dx, dz);
          if (bd > 23.5) {
            const k = 23.5 / bd;
            controller.pos.x = sp.x + dx * k; controller.pos.z = sp.z + dz * k;
            controller.vel.x = 0; controller.vel.z = 0;
            controller._syncCamera();
          }
        }
      }
      // 记录安全落点（只在地面且不在 buying 边界外/虚空中时刷新）
      if (a.alive && controller.grounded && Number.isFinite(controller.pos.y)) {
        lastSafe.x = controller.pos.x; lastSafe.y = controller.pos.y; lastSafe.z = controller.pos.z; lastSafe.yaw = controller.yaw; lastSafe.ok = true;
      }
      if (map.special.includes('void_fall')) {
        // 幽邃地窟：无边界，跌出地面即坠崖身亡
        if (controller.pos.y < -5) controller.onFall && controller.onFall();
      } else if (controller.pos.y < -6) controller.onFall && controller.onFall();
      // 源工重镇单向传送门：踩进入口环立即传到出口，30s 独立冷却
      if (a.alive) {
        const tp = map.mechanics.teleportFrom(humanId, controller.pos.x, controller.pos.z, ai.clock);
        if (tp) {
          controller.setPosition(tp.to.x, tp.to.y + 0.05, tp.to.z, controller.yaw, 0);
          controller._syncCamera();
          showBanner('已通过传送门', `${tp.tp.name} · 单向 · 冷却 ${tp.tp.cooldown} 秒`, 'buy', 1.6);
        }
      }
    } else {
      controller.vel.x = 0; controller.vel.z = 0;
    }
    if (!a.alive && state.useHeld) { state.useHeld = false; ai.setHumanUse(humanId, false); }
    const hspeed = rooted ? 0 : Math.hypot(controller.vel.x, controller.vel.z);
    state.speed = Math.min(1, hspeed / MOVEMENT.run);
    if (canControl && inRound && controller.grounded && hspeed > 1.4) {
      state.stepT -= dt;
      if (state.stepT <= 0) { state.stepT = 0.46 - state.speed * 0.12; audio.footstep('concrete', 0.45 + state.speed * 0.55, a.agentId || humanAgentId); }
    } else if (state.stepT > 0.06) state.stepT = 0.06;
    const w = getWeapon(a.weaponId);
    const ws = a.ws;
    const adsAllowed = adsHeldAllowed(w);
    // 1) 后坐力：把 WeaponSystem 的相机后坐力（上抬 + 水平摆动，含回正）真实施加到第一人称视角
    if (canControl && ws) {
      if (appliedRecoil.ws !== ws) {
        if (appliedRecoil.ws && canControl) { controller.pitch -= appliedRecoil.pitch / RAD; controller.yaw += appliedRecoil.yaw / RAD; controller._clampPitch(); }
        resetAppliedRecoil(ws);
      }
      const dp = ws.recoilOffset.pitch - appliedRecoil.pitch;
      const dyaw = ws.recoilOffset.yaw - appliedRecoil.yaw;
      if (Math.abs(dp) > 1e-5 || Math.abs(dyaw) > 1e-5) {
        controller.pitch += dp / RAD;
        controller.yaw -= dyaw / RAD;
        controller._clampPitch();
        appliedRecoil.pitch = ws.recoilOffset.pitch;
        appliedRecoil.yaw = ws.recoilOffset.yaw;
        controller._syncCamera();
      }
    }
    // 2) 视角摆动 → 枪模 sway（含后坐力即时抖动）
    if (canControl && viewmodel) {
      const dx = (controller.yaw - lookPrev.yaw) * RAD, dy = (controller.pitch - lookPrev.pitch) * RAD;
      if (Math.abs(dx) < 25 && Math.abs(dy) < 25) viewmodel.addSway(dx * 14, dy * 14);
    }
    lookPrev.yaw = controller.yaw; lookPrev.pitch = controller.pitch;

    // 手瓦辅助瞄准（触屏 + 设置开启）：开火/开镜时把准星缓慢吸向准星附近最近敌人
    if (canControl && touchUI && tcfg.aimAssist && (state.fireHeld || state.adsHeld)) {
      let bestA = 0.12, bestD = 60, bx = 0, by = 0, bz = 0;
      for (const e of ai.actors.values()) {
        if (!e.alive || e.team === humanTeam) continue;
        const dx = e.pos.x - controller.pos.x, dy = (e.pos.y + 1.25) - (controller.pos.y + 1.55), dz = e.pos.z - controller.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > bestD || dist < 1.2) continue;
        const dyaw = Math.atan2(-dx, -dz) - controller.yaw;
        const ny = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        const dpitch = Math.atan2(dy, dist) - controller.pitch;
        const d2 = ny * ny + dpitch * dpitch;
        if (d2 < bestA) { bestA = d2; bestD = dist; bx = ny; by = dpitch; }
      }
      if (bestD < 60) {
        const pull = Math.min(1, (1 - bestA / 0.12) + 0.35) * 1.6 * dt;// 越接近准星吸得越快
        controller.yaw += Math.max(-Math.abs(bx), Math.min(Math.abs(bx), bx * pull));
        controller.pitch += Math.max(-Math.abs(by), Math.min(Math.abs(by), by * pull));
        controller._clampPitch(); controller._syncCamera();
      }
    }
    // 3) 同步给 BotMatch（位置 / 含后坐力的朝向 / 官方加法散布上下文 / 开镜 / 落地惩罚）
    const altHeld = !!(adsAllowed && state.adsHeld && !a.ws?.reloading && (a.ws?.equipTimer || 0) <= 0);
    ai.syncHuman(humanId, {
      x: controller.pos.x, y: controller.pos.y, z: controller.pos.z,
      yaw: controller.yaw, pitch: controller.pitch,
      ctx: { speedRatio: state.speed, grounded: controller.grounded, crouched: controller.stance === 'crouch', ads: altHeld, landTimer: controller.landPenaltyTimer || 0, wantMove: canControl && wantMove },
    });

    // 4) 武器视图模型 + 开镜视野 / 狙击镜遮罩
    if (viewmodel) {
      syncViewWeapon();
      const adsVisual = !!(altHeld && w && w.adsZoom);
      viewmodel.adsTarget = (adsVisual && !a.ws?.reloading) ? 1 : 0;
      viewmodel.spreadDeg = ws && ws.getSpreadDeg ? ws.getSpreadDeg({ speedRatio: state.speed, grounded: controller.grounded, crouched: controller.stance === 'crouch', ads: adsVisual, landTimer: controller.landPenaltyTimer || 0, time: state.time }) : 0;
      viewmodel.update(dt, { moving: state.speed, grounded: controller.grounded });
      // S16.60：动态准星扩散实时跟随实际散布（移动/腾空/落地/连射 bloom 回落/开镜/蹲下），平滑过渡
      const spreadNow = viewmodel.spreadDeg || 0;
      const bloomTarget = spreadToBloomPx(spreadNow);
      state.crossBloom = (state.crossBloom || 0) + (bloomTarget - (state.crossBloom || 0)) * Math.min(1, dt * 24);
      if (el.cross) { el.cross._chBloom = state.crossBloom; setCrosshairBloom(el.cross, state.crossBloom); }
      const targetZoom = adsVisual ? (ws && ws.adsZoom ? ws.adsZoom() : 1) : 1;
      const kb = Math.min(1, dt * 16);
      state.adsBlend += ((targetZoom > 1 ? 1 : 0) - state.adsBlend) * kb;
      const zoom = 1 + (targetZoom - 1) * state.adsBlend;
      if (canControl) {
        const zfov = hfovToVfov(fovH / Math.max(1, zoom), camera.aspect);
        if (Math.abs(camera.fov - zfov) > 0.05) { camera.fov = zfov; camera.updateProjectionMatrix(); }
      }
      const scoped = !!(w && w.scope && adsVisual && state.adsBlend > 0.5);
      viewmodel.root.visible = !scoped && !rooted;
      if (el.scope) el.scope.classList.toggle('show', scoped);
    }
  }
  function adsHeldAllowed(w) {
    if (!w) return false;
    if (w.category === 'melee') return true; // S16.77 近战右键 = 镭切重劈（只传 alt 给武器系统，不做开镜视野）
    // 右键有效：所有开镜武器（步枪/冲锋枪/霰弹枪/狙击枪） + 标配霰弹 3 弹丸齐射；其余佩枪右键无功能
    return !!(w.adsZoom || w.altBurst || w.adsBurst || w.altPellets);
  }

  // ───── 相机 ─────
  // S16.77 官方死亡镜头（valorstrike death_runtime 方案适配）：
// 眼后 1.1m / 上方 0.5m 起手（看向击杀者头部 70% 与自身 30%），0.55s 抬升、约 0.8s 转向俯看尸体，
// 最终停在尸体后上方 1.5m / 2.6m，墙体 0.3m 避让，2.75s 后交给队友观战。
  function _dcSmooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function updateDeathCamera(dt) {
    const dc = state.deathCam; if (!dc) return;
    dc.t += dt;
    const t = dc.t;
    const slideK = 1 - Math.pow(1 - Math.min(1, t / 0.38), 3);
    const cx = dc.px + dc.dx * 0.45 * slideK, cz = dc.pz + dc.dz * 0.45 * slideK;
    const bodyDrop = _dcSmooth(0.10, 1.25, t);
    const chest = new THREE.Vector3(cx, dc.py + 1.18 - 0.86 * bodyDrop, cz);
    const head = new THREE.Vector3(dc.px, dc.py + 1.62, dc.pz);
    const startPos = new THREE.Vector3(head.x - dc.dx * 1.1, head.y + 0.5, head.z - dc.dz * 1.1);
    const endPos = new THREE.Vector3(cx - dc.dx * 1.5, dc.py + 2.6, cz - dc.dz * 1.5);
    // 目标点避墙：从尸体胸口往期望机位打一条射线，留 0.3m
    const clampCam = (want) => {
      const from = { x: chest.x, y: chest.y + 0.35, z: chest.z };
      const ddx = want.x - from.x, ddy = want.y - from.y, ddz = want.z - from.z;
      const dist = Math.hypot(ddx, ddy, ddz) || 1e-3;
      try {
        const hit = raycastWorld(map.world, from, { x: ddx / dist, y: ddy / dist, z: ddz / dist }, dist + 0.2);
        if (hit && hit.t < dist) { const k = Math.max(0.35, hit.t - 0.3) / dist; return new THREE.Vector3(from.x + ddx * k, from.y + ddy * k, from.z + ddz * k); }
      } catch (e) {}
      return want;
    };
    const rise = _dcSmooth(0, 1.15, t);
    const p0 = clampCam(startPos), p1 = clampCam(endPos);
    const desiredPos = p0.clone().lerp(p1, rise);
    const kHead = dc.kx != null ? new THREE.Vector3(dc.kx, dc.ky + 1.52, dc.kz) : chest.clone().add(new THREE.Vector3(0, 0.1, 0));
    const lookStart = chest.clone().multiplyScalar(0.3).addScaledVector(kHead, 0.7);
    const turnK = _dcSmooth(0.40, 1.35, t);
    const desiredLook = lookStart.clone().lerp(new THREE.Vector3(cx - dc.dx * 0.12, dc.py + 0.28, cz - dc.dz * 0.12), turnK);
    if (!dc.camPos) { dc.camPos = startPos.clone(); dc.camLook = lookStart.clone(); }
    const kp = 1 - Math.exp(-dt * (t < 0.5 ? 30 : 10));
    dc.camPos.lerp(desiredPos, kp);
    dc.camLook.lerp(desiredLook, 1 - Math.exp(-dt * 12));
    camera.position.copy(dc.camPos); camera.lookAt(dc.camLook);
    if (Math.abs(camera.fov - 68) > 0.2) { camera.fov = 68; camera.updateProjectionMatrix(); }
    if (t >= dc.dur) {
      const mates = aliveOfTeam(humanTeam).filter(a => a.id !== humanId);
      if (mates.length) startSpectate(mates[0].id);
      else dc.t = dc.dur; // 无存活队友：保持死亡镜头到回合结束
    }
  }
  function updateCamera(dt) {
    if (humanMode) {
      if (humanActor && humanActor.alive && !state.spectateId) {
        // 第一人称：follow controller camera
        if (viewmodel) viewmodel.root.visible = true;
        return;
      }
      if (state.deathCam) {
        if (viewmodel) viewmodel.root.visible = false;
        updateDeathCamera(dt);
        return;
      }
      // 阵亡观战：追尾队友
      const focus = state.spectateId ? ai.actor(state.spectateId) : null;
      if (viewmodel) viewmodel.root.visible = false;
      if (focus && focus.alive) { chaseCamera(focus, dt, 3.0); return; }
    } else {
      if (viewmodel) viewmodel.root.visible = false;
      if (!state.focusLocked && state.time > state.autoFocusAt) {
        const id = chooseDirectorFocus(); if (id) { state.focusId = id; state.camInit = false; } state.autoFocusAt = state.time + 7.5;
      }
      const focus = state.focusId ? ai.actor(state.focusId) : null;
      if (focus && focus.alive) { chaseCamera(focus, dt, 3.3); return; }
      const id = chooseDirectorFocus(); if (id) { state.focusId = id; state.camInit = false; const f2 = ai.actor(id); if (f2) { chaseCamera(f2, dt, 3.3); return; } }
    }
    // 无存活角色：航拍地图
    const targetPos = new THREE.Vector3(0, 46, 36), look = new THREE.Vector3(0, 0, 0);
    if (!state.camInit) { state.camPos.copy(targetPos); state.camLook.copy(look); state.camInit = true; }
    state.camPos.lerp(targetPos, Math.min(1, dt * 3)); state.camLook.lerp(look, Math.min(1, dt * 4));
    camera.position.copy(state.camPos); camera.lookAt(state.camLook);
    camera.fov = 58; camera.updateProjectionMatrix();
  }
  function chaseCamera(actor, dt, dist = 3.2) {
    const yaw = actor.yaw, pitch = Math.max(-0.65, Math.min(0.65, actor.pitch || 0)) * 0.65;
    const cp = Math.cos(pitch);
    const fw = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const eye = { x: actor.pos.x, y: actor.pos.y + 1.55, z: actor.pos.z };
    const back = { x: -fw.x, y: 0, z: -fw.z };
    const bl = Math.hypot(back.x, back.z) || 1; back.x /= bl; back.z /= bl;
    let d = dist;
    try {
      const hit = raycastWorld(map.world, { x: eye.x, y: eye.y + 0.35, z: eye.z }, { x: back.x, y: 0.12, z: back.z }, dist + 0.5);
      if (hit) d = Math.max(0.85, hit.t - 0.3);
    } catch (e) { /* ignore */ }
    const up = 0.34 + Math.sin(pitch) * -0.2;
    const desired = new THREE.Vector3(
      eye.x + back.x * d + rx * 0.48 * (d / dist),
      eye.y + 0.25 + up,
      eye.z + back.z * d + rz * 0.48 * (d / dist)
    );
    // 防止相机钻入地面
    const minY = actor.pos.y + 0.45; if (desired.y < minY) desired.y = minY;
    const look = new THREE.Vector3(eye.x + fw.x * 2.6, eye.y + fw.y * 2.2 + 0.08, eye.z + fw.z * 2.6);
    if (!state.camInit) { state.camPos.copy(desired); state.camLook.copy(look); state.camInit = true; }
    const k = Math.min(1, dt * 6.5), kl = Math.min(1, dt * 9);
    state.camPos.lerp(desired, k); state.camLook.lerp(look, kl);
    camera.position.copy(state.camPos); camera.lookAt(state.camLook);
    const wantFov = 62;
    if (Math.abs(camera.fov - wantFov) > 0.2) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
  }

  // ───── 角色动画同步 ─────
  function syncAvatars(dt) {
    for (const v of actorViews.values()) {
      const a = v.actor, av = v.avatar;
      const isSelfFP = humanMode && a.id === humanId && a.alive && !state.spectateId;
      av.root.visible = !isSelfFP;
      if (!a.alive) v.speed = 0;
      else if (dt > 1e-4) {
        const dx = a.pos.x - v.prevPos.x, dz = a.pos.z - v.prevPos.z;
        const s = Math.min(1.2, Math.hypot(dx, dz) / dt / MOVEMENT.run);
        // 台阶/瞬移修正：位移过大不当成奔跑
        const tele = Math.hypot(dx, dz) > Math.max(0.6, dt * 12);
        v.speed = tele ? 0 : s;
        v.wvx = tele ? 0 : dx / dt; v.wvz = tele ? 0 : dz / dt;
      } else { v.speed = 0; v.wvx = 0; v.wvz = 0; }
      // 阵亡尸体：朝远离击杀者方向滑倒 0.45m（官方死亡方案）
      let corpseX = a.pos.x, corpseZ = a.pos.z;
      if (!a.alive && v.deathSlide) {
        const ds = v.deathSlide; ds.t = Math.min(1, ds.t + dt / 0.38);
        const k = 1 - Math.pow(1 - ds.t, 3);
        corpseX += ds.dx * 0.45 * k; corpseZ += ds.dz * 0.45 * k;
      }
      v.prevPos.x = a.pos.x; v.prevPos.y = a.pos.y; v.prevPos.z = a.pos.z;
      if (!isSelfFP) {
        const aiming = a.alive && !a.planting && !a.defusing && (a.isHuman ? true : (!!a.visibleId || (a.clock - (a.lastHurtAt ?? -99)) < 1.2));
        av.update(dt, {
          x: corpseX, y: a.pos.y, z: corpseZ, yaw: a.yaw, pitch: a.pitch || 0,
          speed: Math.min(1, v.speed || 0) * 0.9, aiming: aiming && (v.speed || 0) < 0.9,
          planting: !!a.planting, defusing: !!a.defusing, alive: a.alive,
          firing: a.alive && (state.time - (a._shotAt ?? -99)) < 0.16,
          reloading: !!(a.alive && a.ws && a.ws.reloading),
          weaponId: a.weaponId, hitFlash: a.alive ? (a.hitFlash || 0) : 0,
          vx: v.wvx || 0, vz: v.wvz || 0, moveSpeed: Math.hypot(v.wvx || 0, v.wvz || 0),
          air: !a.grounded, vy: (a.vel && a.vel.y) || 0, crouched: !!a.crouched,
          deathVariant: v.deathVariant || 0,
        });
      }
    }
    // 爆能器模型
    const sp = ai.match.state.spike;
    if (sp && sp.pos && (sp.state === 'planted' || sp.state === 'dropped')) {
      spikeGroup.visible = true;
      spikeGroup.position.set(sp.pos.x, sp.pos.y ?? 0, sp.pos.z);
      spikeGroup.rotation.y += dt * 0.7;
      const pulse = sp.state === 'planted' ? 0.55 + 0.45 * Math.sin(state.time * (ai.match.state.spikeTimer < 10 ? 14 : 6)) : 0.35;
      spikeGroup.userData.glowMat.opacity = 0.22 + pulse * 0.3;
      spikeGroup.userData.glow.scale.setScalar(0.85 + pulse * 0.35);
      spikeGroup.userData.light.userData.fxLight.intensity = sp.state === 'planted' ? 1.4 + pulse * 1.8 : 0.5;
    } else spikeGroup.visible = false;
  }

  // ───── HUD 更新 ─────
  let lockHintT = 0;
  function fmtTime(t) {
    t = Math.max(0, Math.ceil(t));
    const m = Math.floor(t / 60), s = t % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function updateHud(dt) {
    const st = ai.match.state;
    const sides = st.sides;
    // 顶栏：5 头像 + 比分 + 计时
    el.scoreL.textContent = st.score.team0; el.scoreR.textContent = st.score.team1;
    let aliveSig = '';
    for (const [id, av] of state.topAv) { const a = ai.actor(id); const alive = !!(a && a.alive); av.classList.toggle('dead', !alive); aliveSig += alive ? '1' : '0'; }
    // 时钟
    let timer = 0, urgent = false, phaseLabel = '第 ' + st.round + ' 回合';
    if (st.phase === 'buy') { timer = st.timer; phaseLabel = '购买阶段'; }
    else if (st.phase === 'live') { timer = st.timer; phaseLabel = isTdmMode ? '死斗模式' : ('第 ' + st.round + ' 回合'); }
    else if (st.phase === 'planted') { timer = st.spikeTimer; urgent = st.spikeTimer <= 10; phaseLabel = '爆能器已安放'; }
    else if (st.phase === 'roundEnd') {
      timer = st.timer; phaseLabel = isTdmMode ? '对局结束' : '回合结束';
      const lr = st.lastRound || st.pendingWinner;
      void lr;
    } else if (st.phase === 'matchEnd') { timer = 0; phaseLabel = '对局结束'; }
    el.timer.textContent = ['buy', 'live', 'planted', 'roundEnd'].includes(st.phase) ? fmtTime(timer) : '—';
    el.round.textContent = phaseLabel;
    el.clock.classList.toggle('urgent', urgent);
    // S12 爆能器蜂鸣（越接近引爆越急促）
    if (st.phase === 'planted' && st.spikeTimer > 0) {
      const fast = st.spikeTimer <= 10, step = fast ? 0.28 : 0.9;
      const key = (fast ? 'f' : 's') + Math.floor(st.spikeTimer / step);
      if (key !== state.beepKey) { state.beepKey = key; audio.spikeBeep(fast); }
    } else state.beepKey = '';

    // 个人面板：观战/演示时展示当前焦点角色；第一人称展示自己
    let viewActor = humanActor;
    if (humanMode && isSpectating()) viewActor = ai.actor(state.spectateId) || humanActor;
    if (sim) viewActor = ai.actor(state.focusId) || humanActor;
    if (viewActor) {
      el.hp.textContent = Math.max(0, Math.round(viewActor.hp));
      if (el.vitals) el.vitals.classList.toggle('low', viewActor.hp > 0 && viewActor.hp <= 25);
      el.hpbar.style.width = Math.max(0, Math.min(100, viewActor.hp)) + '%';
      el.hpbar.style.background = viewActor.hp > 50 ? '#ece8e1' : (viewActor.hp > 25 ? '#ffcf6a' : '#ff4655');
      el.sh.textContent = Math.max(0, Math.round(viewActor.shield || 0));
      const w = getWeapon(viewActor.weaponId);
      el.wname.textContent = w ? w.name : '标配';
      const widNow = viewActor.weaponId || 'classic';
      if (state._wiconId !== widNow) {
        state._wiconId = widNow;
        state.weaponShowUntil = state.time + 2.4;
        try { drawWeaponIcon(el.wicon, widNow, { width: 92, height: 28, color: '#ece8e1' }); } catch (e) { /* ignore */ }
      }
      el.wrow.classList.toggle('fade', state.time > state.weaponShowUntil);
      const ws = viewActor.ws;
      if (ws) {
        el.ammo.textContent = ws.reloading ? '--' : ws.ammo;
        el.res.textContent = String(Number.isFinite(ws.reserve) ? ws.reserve : '∞');
        el.rhint.textContent = ws.reloading ? '换弹中…' : (ws.ammo <= 0 ? '按 R 换弹' : '');
      } else { el.ammo.textContent = '—'; el.res.textContent = ''; el.rhint.textContent = ''; }
    }
    // S10：技能栏（C/Q/E/X 图标、充能、冷却、大招点） / 致盲 / 状态条
    if (viewActor) {
      buildSkillBar(viewActor.agentId);
      const epV = (humanMode && viewActor.id === humanId) ? ai.economy.getPlayer(viewActor.id) : null;
      const ss = viewActor.skillState;
      for (const item of skillBar.items) {
        const slot = item.slot, def = item.def;
        if (slot === 'x') {
          const pts = ss ? (ss.ultPoints || 0) : 0, maxP = ss ? (ss.ultCost || def.ultPoints || 8) : (def.ultPoints || 8);
          item.n.textContent = `${pts}/${maxP}`;
          const ready = pts >= maxP;
          item.box.classList.toggle('ready', ready);
          item.box.classList.toggle('empty', !ready);
          const ratio = maxP > 0 ? pts / maxP : 0;
          for (let i = 0; i < item.pips.length; i++) item.pips[i].classList.toggle('on', (i + 1) / item.pips.length <= ratio + 1e-6 || ready);
        } else {
          const pend = ss && ss.pending && ss.pending[slot];
          if (pend) {
            // S15 两段式：准备阶段显示倒计时，强化窗口内显示「就绪」
            item.n.textContent = pend.stage === 'windup' ? `${Math.max(0, pend.windup - pend.t).toFixed(1)}s` : (pend.mode === 'ctrl' && pend.action === 'cancel' ? '可取消' : '就绪');
            item.box.classList.toggle('ready', pend.stage === 'armed');
            item.box.classList.toggle('empty', false);
            item.box.classList.toggle('cd', pend.stage === 'windup');
            for (let i = 0; i < item.pips.length; i++) item.pips[i].classList.toggle('on', pend.stage === 'armed');
            continue;
          }
          const charges = epV ? (epV.skills?.[slot] || 0) : (ss ? (ss.charges?.[slot] || 0) : 0);
          const maxC = def.charges || 1;
          const cd = ss ? (ss.cooldowns?.[slot] || 0) : 0;
          item.n.textContent = cd > 0.05 ? `${cd.toFixed(1)}s` : `${charges}/${maxC}`;
          item.box.classList.toggle('empty', charges <= 0 && cd <= 0.05);
          item.box.classList.toggle('cd', cd > 0.05);
          for (let i = 0; i < item.pips.length; i++) item.pips[i].classList.toggle('on', i < charges);
        }
      }
      // S15 两段式：windup → armed 的瞬间给人类玩家一条「技能已就绪」提示
      if (humanMode && viewActor.id === humanId && ss) {
        for (const sl of ['c', 'q', 'e', 'x']) {
          const p = ss.pending && ss.pending[sl];
          const sig = p ? p.stage : '';
          const kk = '_pendSig_' + sl;
          if (state[kk] !== sig) {
            if (sig === 'armed') { const inf = SLOT_INFO[sl]; showBanner(p && p.mode === 'ctrl' ? '技能生效中' : '技能已就绪', p && p.hint ? p.hint : `再次按 ${inf ? inf.key : sl.toUpperCase()} 激活`, 'buy', 1.25); }
            state[kk] = sig;
          }
        }
      }
    }
    const blindOn = humanMode && !!(humanActor && humanActor.alive && humanActor.skillState && hasStatus(humanActor.skillState, 'blinded'));
    el.blind.classList.toggle('show', blindOn);
    if (humanMode && humanActor && humanActor.skillState) {
      const list = statusList(humanActor.skillState);
      const sig = list.map(s => s.type + ':' + s.remaining.toFixed(1)).join('|');
      if (sig !== state._statusSig) {
        state._statusSig = sig;
        el.status.innerHTML = list.map(s => `<span class="bm-st${s.bad ? '' : ' good'}">${s.name} ${s.remaining.toFixed(1)}s</span>`).join('');
      }
    } else if (state._statusSig !== '') { state._statusSig = ''; el.status.innerHTML = ''; }
    el.skillHint.style.display = humanMode ? '' : 'none';
    // 准星显示
    const fpAlive = humanMode && humanActor?.alive && !state.spectateId && !state.deathCam && (st.phase === 'live' || st.phase === 'planted') && !state.endShown;
    el.cross.classList.toggle('bm-hide', !fpAlive);
    // 阵亡/观战条
    if (humanMode) {
      const deadNow = humanActor && !humanActor.alive && (st.phase === 'live' || st.phase === 'planted' || st.phase === 'roundEnd');
      el.dead.classList.toggle('bm-hide', !(deadNow && !state.spectateId && !state.deathCam));
      if (isSpectating()) {
        const f = ai.actor(state.spectateId);
        el.specbar.classList.remove('bm-hide');
        el.specbar.classList.toggle('enemy', false);
        el.specname.textContent = f ? (f.name || AGENT_CN(f.agentId)) : '—';
        const wf = f ? getWeapon(f.weaponId) : null;
        el.specinfo.textContent = f ? `· ${wf ? wf.name : ''} · HP ${Math.round(f.hp)}` : '';
        el.specbar.querySelector('.sp-keys').textContent = touchUI ? '点按屏幕或「切换」按钮换人' : 'A / D 或 1-5 切换视角';
      } else el.specbar.classList.add('bm-hide');
    } else {
      el.dead.classList.add('bm-hide');
      const f = ai.actor(state.focusId);
      if (f && st.phase !== 'buy') {
        el.specbar.classList.remove('bm-hide');
        el.specbar.classList.toggle('enemy', f.team === 'team1');
        const wf2 = getWeapon(f.weaponId);
        el.specinfo.textContent = `· ${AGENT_CN(f.agentId)} · ${f.team === 'team0' ? '青队' : '红队'} · ${wf2 ? wf2.name : ''} · HP ${Math.round(f.hp)}`;
        el.specbar.querySelector('.sp-keys').textContent = state.focusLocked ? '已锁定焦点 · 点击 P 暂停 / D 切换' : 'A / D 切换焦点 · 1-5 跳转 · P 暂停';
      } else el.specbar.classList.add('bm-hide');
    }
    // 提示条
    if (humanMode) {
      const locked = state.locked;
      lockHintT -= dt;
      if (buyMenu && buyMenu.isOpen) el.hint.style.opacity = '0';
      else {
        const buyHint = humanActor && humanActor.alive && !state.spectateId && st.phase === 'buy' && !state.endShown && !locked;
        if (buyHint) { el.hint.style.opacity = '1'; el.hint.textContent = `第 ${st.round} 回合 · 购买阶段 · 按 B 打开购买菜单 · 点击画面开始对局`; }
        else if (fpAlive && !locked) { el.hint.style.opacity = '1'; el.hint.textContent = '点击画面开始 · WASD 移动 · 鼠标瞄准 · 左键开火 · 右键开镜 · R 换弹 · C/Q/E/X 技能 · 1/2/3 或滚轮切枪'; }
        else if (fpAlive && locked) el.hint.style.opacity = '0';
        else el.hint.style.opacity = '0';
      }
    } else el.hint.style.opacity = '0';

    // 下包 / 拆包进度条
    let chEl = null;
    if (st.phase === 'live') {
      const planter = [...ai.actors.values()].find(a => a.alive && a.planting);
      if (planter) {
        const pct = Math.min(1, (planter.plantT || 0) / (ai.match.cfg.plantTime || 4));
        el.channel.classList.add('show'); el.channel.classList.remove('defuse');
        el.ct.textContent = humanMode && planter.isHuman ? '安放爆能器' : `${planter.name} 正在安放爆能器`;
        el.cfill.style.width = (pct * 100).toFixed(1) + '%';
        el.cs.textContent = touchUI ? '按住「互动」不放 · 松开或移动/开火会中断' : '按 4 秒松开即中断 · 移动/开火会中断'; chEl = true;
      }
    } else if (st.phase === 'planted' && st.defusing) {
      const defuser = ai.actor(st.defusing.playerId);
      const pct = Math.min(1, (st.defusing.progress || 0) / (ai.match.cfg.defuseTime || 7));
      el.channel.classList.add('show', 'defuse');
      el.ct.textContent = defuser && defuser.isHuman ? '拆除爆能器' : `${defuser ? defuser.name : ''} 正在拆除爆能器`;
      el.cfill.style.width = (pct * 100).toFixed(1) + '%';
      el.cs.textContent = (ai.match.cfg.defuseHalf || 3.5).toFixed(1) + ' 秒半拆检查点 · 已拆 ' + (st.defusing.progress || 0).toFixed(1) + 's / ' + (ai.match.cfg.defuseTime || 7) + 's';
      chEl = true;
    }
    if (!chEl) el.channel.classList.remove('show');

    // 横幅自动隐藏
    if (!state.endShown && el.banner.className === 'buy' && (st.phase === 'live' || st.phase === 'planted')) { el.banner.style.opacity = '0'; state.bannerUntil = 0; }
    if (state.bannerUntil > 0 && state.time > state.bannerUntil) { el.banner.style.opacity = '0'; state.bannerUntil = 0; }

    // 击杀播报过期
    for (let i = feedRows.length - 1; i >= 0; i--) {
      if (state.time > feedRows[i].until) { feedRows[i].el.remove(); feedRows.splice(i, 1); }
    }
    // 命中标记 / 受击红屏计时
    if (state.hitmarkT > 0) { state.hitmarkT -= dt; if (state.hitmarkT <= 0) el.hitmark.className = ''; }
    if (state.dmgT > 0) { state.dmgT -= dt; if (state.dmgT <= 0) el.dmg.classList.remove('show'); }
    // S13 击杀横幅：圆形徽章 1.15 秒后先淡出，中文标签与进度条保留至计时结束
    if (state.kcUntil > state.time) {
      const rem = Math.max(0, state.kcUntil - state.time);
      el.kcFill.style.width = ((rem / state.kcDur) * 100).toFixed(1) + '%';
      el.kcRing.classList.toggle('fade', state.time - state.kcStart > 1.15);
    } else if (state.kcUntil > 0) {
      state.kcUntil = -1;
      el.killconf.classList.remove('show');
    }
    if (state.scoreboard && !state.endShown) {
      state.sbTick -= dt;
      if (state.sbTick <= 0) { state.sbTick = 0.25; renderScoreboard(); }
    } else if (!state.scoreboard) state.sbTick = 0;

    // 小地图（10Hz 足够，省 CPU）
    if (minimap && (state.hudTick = (state.hudTick || 0) + dt) > 0.08) {
      state.hudTick = 0;
      const side = st.sides[humanTeam];
      const ents = [];
      for (const a of ai.actors.values()) {
        if (!a.alive) continue;
        const s = st.sides[a.team];
        const isSelf = humanMode && a.id === humanId && !state.spectateId;
        if (humanMode && !sim) {
          if (a.team !== humanTeam) continue;
          ents.push({ x: a.pos.x, z: a.pos.z, yaw: a.yaw, team: s, alive: true, isPlayer: a.id === humanId && !state.spectateId, name: a.name });
        } else {
          ents.push({ x: a.pos.x, z: a.pos.z, yaw: a.yaw, team: s, alive: true, isPlayer: false, name: a.name });
        }
        void isSelf;
      }
      let viewPos = { x: humanActor ? controller.pos.x : 0, z: humanActor ? controller.pos.z : 0 }, viewYaw = controller.yaw;
      let viewTeam = side;
      if (humanMode && state.spectateId) { const f = ai.actor(state.spectateId); if (f) { viewPos = f.pos; viewYaw = f.yaw; } }
      if (sim) {
        const f = ai.actor(state.focusId);
        if (f) { ents.push({ x: f.pos.x, z: f.pos.z, yaw: f.yaw, team: st.sides[f.team], alive: true, isPlayer: true, name: f.name }); viewPos = f.pos; viewYaw = f.yaw; }
        viewTeam = null;
      }
      if (humanMode && state.spectateId) {
        // 观战队友：把该队友临时标成玩家箭头
        const f = ai.actor(state.spectateId);
        if (f) {
          const idx = ents.findIndex(e => e.x === f.pos.x && e.z === f.pos.z);
          if (idx >= 0) { ents[idx].isPlayer = true; ents[idx].name = ''; }
        }
      }
      const sp = st.spike;
      try {
        minimap.draw({
          pos: { x: viewPos.x, z: viewPos.z }, yaw: viewYaw,
          team: viewTeam || undefined,
          entities: ents,
          spike: sp.pos && sp.state === 'planted' ? { x: sp.pos.x, z: sp.pos.z, planted: true } : null,
        });
      } catch (e) { /* ignore */ }
    }

    // 位置/交叉点称呼（小地图下方）
    let locTxt = meta.name || mapId;
    try {
      const px = viewActor ? viewActor.pos.x : 0, pz = viewActor ? viewActor.pos.z : 0;
      let best = null, bd = 1e9;
      for (const c of (map.callouts || [])) {
        if (!c || !Number.isFinite(c.x)) continue;
        const d = Math.hypot(c.x - px, c.z - pz) - (c.r || 0);
        if (d < bd) { bd = d; best = c; }
      }
      if (best && bd < 14) locTxt = best.name || best.label || locTxt;
    } catch (e) { /* ignore */ }
    el.loc.textContent = locTxt;
  }

  // ───── 名牌投影 ─────
  const proj = new THREE.Vector3();
  function updatePlates() {
    const st = ai.match.state;
    for (const a of ai.actors.values()) {
      const p = plates.get(a.id);
      const headH = 2.06 - (a.planting || a.defusing ? 0.35 : 0);
      let show = a.alive && !state.endShown;
      if (humanMode) {
        const isSelf = a.id === humanId && !state.spectateId;
        if (isSelf) show = false;
        else if (a.team !== humanTeam) {
          // 敌人：视线无遮挡且距离 < 34m 才显示（模拟官方只在可见时显示敌方名牌）
          const d = Math.hypot(a.pos.x - controller.pos.x, a.pos.z - controller.pos.z);
          if (d > 34) show = false;
          else {
            const from = camera.position, to = { x: a.pos.x, y: a.pos.y + 1.45, z: a.pos.z };
            const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, dl = Math.hypot(dx, dy, dz) || 1;
            if (state.time - p.lastLos > 0.12) {
              p.lastLos = state.time;
              let hit = null;
              try { hit = raycastWorld(map.world, { x: from.x, y: from.y, z: from.z }, { x: dx / dl, y: dy / dl, z: dz / dl }, dl - 0.35); } catch (e) { hit = null; }
              p.los = !hit;
            }
            show = p.los;
          }
        }
      } else {
        const d = Math.hypot(a.pos.x - camera.position.x, a.pos.z - camera.position.z);
        show = show && d < 46;
      }
      if (!show) { p.el.style.display = 'none'; p.vis = false; continue; }
      proj.set(a.pos.x, a.pos.y + headH, a.pos.z).project(camera);
      if (proj.z < -1 || proj.z > 1 || Math.abs(proj.x) > 1.08 || Math.abs(proj.y) > 1.12) {
        p.el.style.display = 'none'; p.vis = false; continue;
      }
      if (!p.vis) { p.el.style.display = 'flex'; p.vis = true; }
      const sx = (proj.x * 0.5 + 0.5) * window.innerWidth, sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      p.el.style.transform = `translate(-50%,-100%) translate(${sx.toFixed(1)}px,${(sy - 8).toFixed(1)}px)`;
      p.hb.style.width = Math.max(0, Math.min(100, a.hp)) + '%';
      const carrying = st.spike && st.spike.state === 'carried' && st.spike.carrierId === a.id;
      let stTxt = '', stCls = '';
      if (a.defusing) { stTxt = '拆包'; stCls = 'def'; }
      else if (a.planting) stTxt = '下包';
      else if (carrying) stTxt = '携带爆能器';
      if (stTxt) { p.st.textContent = stTxt; p.st.className = 'st ' + stCls; } else if (!p.st.classList.contains('bm-hide')) p.st.className = 'st bm-hide';
    }
  }

  // ───── 3D 音频：listener 每帧跟随相机；AI 脚步按位移节拍走 HRTF ─────
  const _audioDir = new THREE.Vector3();
  const botStepTrack = new Map();
  function syncAudioListener() {
    if (!humanMode || !audio || !audio.updateListener) return;
    camera.getWorldDirection(_audioDir);
    audio.updateListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: _audioDir.x, fy: _audioDir.y, fz: _audioDir.z });
  }
  function updateBotFootsteps3D() {
    if (!humanMode || !humanActor) return;
    const stride = MOVEMENT.footstepStride || 2.2;
    for (const a of ai.actors.values()) {
      if (a.isHuman || !a.alive) { botStepTrack.delete(a.id); continue; }
      let rec = botStepTrack.get(a.id);
      if (!rec) { rec = { x: a.pos.x, z: a.pos.z, acc: 0 }; botStepTrack.set(a.id, rec); continue; }
      const d = Math.hypot(a.pos.x - rec.x, a.pos.z - rec.z);
      rec.x = a.pos.x; rec.z = a.pos.z;
      if (d > 0.5) { rec.acc = 0; continue; } // 传送/复活/快进瞬移不计步
      if (d <= 0.0005) continue;
      rec.acc += d;
      if (rec.acc >= stride) {
        rec.acc %= stride;
        const dist = Math.hypot(a.pos.x - controller.pos.x, a.pos.z - controller.pos.z);
        if (dist < 28 && a.team !== humanTeam) audio.step3D(a.pos.x, a.pos.y + 0.1, a.pos.z, { surface: a.surface || 'concrete', loud: a.walkMode ? 0.42 : 0.95, agentId: a.agentId });
      }
    }
  }

  // ───── 每帧更新 ─────
  let firstTick = true;
  function update(dt) {
    dt = Math.min(dt, 0.05);
    state.time += dt;
    // 购买阶段自动切换视图模型（AI 自动购买事件可能被快进吞掉）
    if (!state.paused) {
      if (humanMode) { updateHuman(dt); syncAudioListener(); }
      aiEventDepth++;
      try { ai.tick(dt); } finally { aiEventDepth--; }
      if (humanMode) updateBotFootsteps3D();
      drainAiEvents();
      // S11 地图特殊机制：旋转门/闸门倒计时 + 角色靠近自动开门；幽邃地窟 AI 坠崖即死
      map.mechanics.tick(dt);
      if (humanMode && humanActor && humanActor.alive) map.mechanics.tryDoorNear(controller.pos.x, controller.pos.z, ai.clock);
      for (const a of ai.actors.values()) {
        if (!a.alive) continue;
        if (!a.isHuman) {
          map.mechanics.tryDoorNear(a.pos.x, a.pos.z, ai.clock);
          if (map.special.includes('void_fall') && a.pos.y < -4) {
            ai.damageActor(a, 9999, { attackerId: null, weaponId: null, zone: 'body', distance: 0 });
          }
        }
      }
    }
    if (humanMode && humanActor && humanActor.alive && !state.spectateId) {
      // 角色复活/新回合若控制器未对齐（比如从快进返回）做一次同步
      const st = ai.match.state;
      if (st.phase === 'buy' && firstTick) { resetHumanForRound(); }
      const d2 = Math.hypot(controller.pos.x - humanActor.pos.x, controller.pos.z - humanActor.pos.z);
      if (d2 > 4) controller.setPosition(humanActor.pos.x, humanActor.pos.y + 0.05, humanActor.pos.z, humanActor.yaw, 0);
    }
    firstTick = false;
    if (buyBarrier) buyBarrier.update(dt, ai.match.state.phase);
    syncAvatars(dt);
    syncSkillFx(dt);
    syncFxLightPool();
    updateFx(dt);
    if (buyMenu && humanActor) {
      const c = buyContext();
      const key = `${c.phase}|${Math.ceil(c.timer * 10)}|${c.round}|${c.inBuyZone}|${c.score[0]}:${c.score[1]}|${c.agentId}`;
      if (state._buyKey !== key) { state._buyKey = key; buyMenu.setContext(c); }
      if (c.phase !== 'buy' && buyMenu.isOpen) closeBuyMenu();
    }
    updateCamera(dt);
    updateMapLampPool();
    if (humanMode) syncAudioListener();
    updateHud(dt);
    updatePlates();
    // 结束面板
    const st = ai.match.state;
    if (st.phase === 'matchEnd' && !state.endShown) {
      showEndScreen({ winner: st.winner, score: st.score });
    }
  }

  // 初始回合横幅
  syncViewWeapon(true);
  showBanner(`第 ${ai.match.state.round} 回合 · 购买阶段`, humanMode ? (touchUI ? '点右上角「购买」选购武器与技能' : '按 B 打开购买菜单 · 购买武器与技能') : 'AI 正在自动购买 · 稍后出门', 'buy', 2.2);

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    if (humanMode && humanActor?.alive && !state.spectateId) camera.fov = hfovToVfov(fovH, camera.aspect);
    camera.updateProjectionMatrix();
  }

  // ───── 调试 & 测试 API ─────
  const api = {
    ai, map, nav, scene, camera, audio, official: !!map.official, buyBarrier,
    humanId, humanMode, sim, short, seed: seedParam,
    get phase() { return ai.match.state.phase; },
    get snapshot() { return ai.snapshot(); },
    get round() { return ai.match.state.round; },
    get score() { return { ...ai.match.state.score }; },
    get actorCount() { return actorViews.size; },
    get spectating() { return state.spectateId; },
    get touch() { return touchCtl; },
    get focusId() { return state.focusId; },
    get viewmodel() { return viewmodel; },
    get state() { return state; },
    avatarOf(id) { const v = actorViews.get(id); return v ? v.avatar : null; },
    setPaused(v) { state.paused = !!v; el.paused.classList.toggle('bm-hide', !state.paused); },
    fire(pressed) { if (humanMode && humanId) { state.fireHeld = !!pressed; ai.setHumanFire(humanId, !!pressed); } },
    ads(v) { state.adsHeld = !!v; },
    reload() { if (humanMode && humanId) ai.humanReload(humanId); },
    move(k) { controller.setTestKeys(k || null); },
    look(yaw, pitch) {
      if (!humanMode) return;
      controller.yaw = yaw; controller.pitch = Math.max(-1.45, Math.min(1.45, pitch || 0)); controller._clampPitch();
      controller._syncCamera();
    },
    teleport(x, y, z, yaw = 0) {
      if (!humanMode) return;
      controller.setPosition(x, y ?? (nav.heightAt ? nav.heightAt(x, z) : 0) + 0.05, z, yaw, 0);
      controller._syncCamera();
    },
    focus(id, lock = true) { return focusOn(id, lock); },
    autoFocus() { state.focusLocked = false; state.autoFocusAt = state.time; },
    cycleFocus(dir = 1) { cycleFocus(dir, true); },
    // 测试钩子：仅推进 HUD 计时器（不推进对局），用于验证横幅淡出/过期动画
    skipHudTime(seconds = 1) { state.time += Math.max(0, seconds); updateHud(Math.max(0.1, 0.016)); return state.time; },
    fastForward(seconds = 1) {
      aiEventDepth++;
      let r;
      try { r = ai.simulate(seconds, { dt: 1 / 60, stopOnMatchEnd: false }); } finally { aiEventDepth--; }
      ai.drainEvents();
      syncAfterSim();
      return r;
    },
    advanceTo(phase, maxSeconds = 90) {
      const step = 1 / 60; let t = 0;
      aiEventDepth++;
      try {
        while (t < maxSeconds && ai.match.state.phase !== phase && ai.match.state.phase !== 'matchEnd') {
          ai.simulate(step, { dt: step, stopOnMatchEnd: false }); t += step;
        }
      } finally { aiEventDepth--; }
      drainAiEvents(); syncAfterSim();
      return ai.match.state.phase;
    },
    restart() { restartMatch(); },
    openBuy() { return openBuyMenu(); },
    closeBuy() { closeBuyMenu(); },
    get buyOpen() { return !!(buyMenu && buyMenu.isOpen); },
    get buyMenu() { return buyMenu; },
    buy(itemId) { if (!buyMenu) return { ok: false }; const r = buyMenu.tryBuy(itemId); ai.humanSyncLoadout?.(humanId); if (syncViewWeapon(false, true)) audio.equip(state.viewWeaponId); return r; },
    refund(itemId) { if (!buyMenu) return { ok: false }; const r = buyMenu.tryRefund(itemId); ai.humanSyncLoadout?.(humanId); if (syncViewWeapon(false, true)) audio.equip(state.viewWeaponId); return r; },
    cast(slot, point, o = {}) { if (!humanMode) return { ok: false }; if (point) { const r = ai.castSkill(humanId, slot, { point, alt: !!o.alt, free: !!o.free }); drainAiEvents(); return r; } const r = castHumanSkill(slot, !!o.alt); drainAiEvents(); return r; },
    skillState(actorId = humanId) { const a = ai.actor(actorId); return a && a.skillState ? JSON.parse(JSON.stringify({ agentId: a.skillState.agentId, charges: a.skillState.charges, cooldowns: a.skillState.cooldowns, ultPoints: a.skillState.ultPoints, ultCost: a.skillState.ultCost, castCount: a.skillState.castCount, statuses: statusList(a.skillState) })) : null; },
    fxCounts() { return { decals: decals.length, slashes: slashMarks.length, casings: casings.length, sparks: sparks.length, tracers: tracers.length }; },
    cascadeState() { try { return JSON.parse(JSON.stringify(cascade.state())); } catch (_) { return null; } },
    officialFxState() { let cas = 0, inline = 0, self = 0; const keys = []; for (const r of skillFx.values()) { if (r.officialCas) { cas++; keys.push((r.officialInline ? 'inline:' : 'cas:') + (r.eff && r.eff.fx || '?')); if (r.officialInline) inline++; } else self++; } return { cascadeEffects: cas, inlineEffects: inline, selfDrawnEffects: self, abilitiesLoaded: !!cascadeAbil, keys }; },
    // 测试钩子：按真实帧更新逻辑手动推进 n 帧（用于自动化截图/验证，不受浏览器 rAF 节流影响）
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < Math.max(1, n | 0); i++) update(dt); return { phase: ai.match.state.phase, fx: { decals: decals.length, slashes: slashMarks.length, casings: casings.length, sparks: sparks.length, tracers: tracers.length } }; },
    showScoreboard(v = true) { state.scoreboard = !!v; if (state.scoreboard) { renderScoreboard(); el.scoreboard.classList.remove('bm-hide'); } else el.scoreboard.classList.add('bm-hide'); },
    dispose() { clearSkillFx(); if (buyMenu) { buyMenu.dispose(); buyMenu = null; }
      if (touchCtl) { try { touchCtl.dispose(); } catch (_) {} touchCtl = null; }
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerdown', unlockAudio); window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('mouseup', onMouseUp);
      dom.removeEventListener('mousedown', onMouseDown); dom.removeEventListener('contextmenu', onCtx);
      document.removeEventListener('pointerlockchange', onLockChange);
      // S16.7：同一页面内卸载对局场景 → 释放控制器监听、音频上下文与鼠标锁
      try { controller.dispose(); } catch (_) {}
      try { if (document.pointerLockElement === dom) document.exitPointerLock(); } catch (_) {}
      try { if (map.official && map.dispose) map.dispose(); } catch (_) {}
      try { audio.dispose && audio.dispose(); } catch (_) {}
      if (window.__bmAudio === audio) window.__bmAudio = null;
      root.remove();
    },
  };

  // 测试/调试/场景外部直接调用 ai.damageActor 时，立即处理产生的事件（击杀/命中/声音/播报），不用等下一帧 rAF；
  // AI 内部 tick 与快进模拟通过 aiEventDepth 隔离，仍由外层统一 drain。
  const _rawDamageActor = ai.damageActor;
  ai.damageActor = (...args) => {
    const r = _rawDamageActor.apply(ai, args);
    if (!aiEventDepth) drainAiEvents();
    return r;
  };

  return { scene, camera, update, resize, api, official: !!map.official, directRender: !!map.official };
}