// S4 地图调试场景：俯视总览 ↔ 第一人称行走（?dev=map&map=ascent）
import * as THREE from 'three';
import { getMapDef } from './index.js?v=406f6173';
import { buildGridMap } from './map-loader.js?v=f2155c60';
import { Minimap } from './minimap.js?v=e417dae6';
import { PlayerController, hfovToVfov } from '../core/player-controller.js?v=9052bb5c';
import { getMap } from '../data/maps.js?v=3dc3b66c';
import { MOVEMENT } from '../data/rules.js?v=277ed842';
import { applyKeybinds } from '../core/keybinds.js?v=121ffdd6';
import { applyMapLighting } from '../render/map-lighting.js?v=48e6f86a';

export function buildMapTest({ mapId = 'ascent', dom, save, renderer = null }) {
  const meta = getMap(mapId) || getMap('ascent');
  const def = getMapDef(mapId) || getMapDef('ascent');
  const scene = new THREE.Scene();
  // 先按真实比例与实测高程生成地图，再按地图尺寸/主题布置天空、PBR 环境与主光阴影
  const map = buildGridMap(def, meta);
  applyMapLighting(scene, renderer, meta, map);
  scene.add(map.group);
  // 俯视相机按真实地图尺寸自适应（含 tile 比例）
  const TOP_CAM = { x: 0, y: Math.max(104, Math.max(map.width, map.depth) * 1.12), z: map.depth * 0.22, lookX: 0, lookY: 0, lookZ: 0 };

  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.08, 500);

  // HUD：小地图 + 准星 + 操作提示（仅调试场景）
  const hud = document.createElement('div');
  hud.id = 'map-hud';
  hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;';
  hud.innerHTML = `
    <div id="mm-wrap" style="position:absolute;left:24px;top:24px;padding:6px;background:rgba(15,25,35,.72);border:1px solid rgba(236,232,225,.18)">
      <canvas id="mm-canvas"></canvas>
      <div id="mm-callout" style="color:#ece8e1;font-size:12px;letter-spacing:2px;text-align:center;margin-top:4px">A 大道</div>
    </div>
    <div id="crosshair" style="position:absolute;left:50%;top:50%;width:18px;height:18px;transform:translate(-50%,-50%);display:none">
      <i style="position:absolute;left:0;top:50%;width:6px;height:2px;background:#00ff88;transform:translateY(-50%)"></i>
      <i style="position:absolute;right:0;top:50%;width:6px;height:2px;background:#00ff88;transform:translateY(-50%)"></i>
      <i style="position:absolute;left:50%;top:0;width:2px;height:6px;background:#00ff88;transform:translateX(-50%)"></i>
      <i style="position:absolute;left:50%;bottom:0;width:2px;height:6px;background:#00ff88;transform:translateX(-50%)"></i>
    </div>
    <div id="map-hint" style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);color:#ece8e1;background:rgba(15,25,35,.78);padding:10px 18px;font-size:13px;letter-spacing:1px;border-left:3px solid #ff4655">俯视总览 · 按 V 切换第一人称（点击画面锁定鼠标，WASD 移动，Shift 静步，Ctrl 蹲，空格跳，Esc 释放鼠标）</div>
    <div id="map-pos" style="position:absolute;right:24px;top:24px;color:#ece8e1;background:rgba(15,25,35,.72);padding:8px 12px;font-size:12px;line-height:1.7;font-variant-numeric:tabular-nums"></div>`;
  document.body.appendChild(hud);
  const mm = new Minimap(hud.querySelector('#mm-canvas'), map, { size: 220 });
  const hintEl = hud.querySelector('#map-hint'), posEl = hud.querySelector('#map-pos'), crossEl = hud.querySelector('#crosshair'), callEl = hud.querySelector('#mm-callout');

  camera.fov = 48; camera.updateProjectionMatrix();
  camera.position.set(TOP_CAM.x, TOP_CAM.y, TOP_CAM.z); camera.lookAt(TOP_CAM.lookX, TOP_CAM.lookY, TOP_CAM.lookZ);

  const settings = (save && save.settings) || { sensitivity: 0.35, fov: 103 };
  const fovH = settings.fov || MOVEMENT.fixedFovH; // 官方固定水平视野 103°（16:9 垂直 70.53°）
  const stepLog = [];
  const controller = new PlayerController(camera, dom, map.world, {
    sensitivity: settings.sensitivity, fov: fovH,
    onFootstep: (ev) => { stepLog.push(ev); if (stepLog.length > 40) stepLog.shift(); },
  });
  if (save) applyKeybinds(controller, save);
  const spawnPos = (key) => { const sp = map.spawns[key]; return { x: sp.x, y: (sp.y ?? 0) + 0.05, z: sp.z, yaw: sp.yaw }; };
  controller.onFall = () => { const s = spawnPos('attack'); controller.setPosition(s.x, s.y, s.z, s.yaw); };

  const state = { mode: 'top' };

  function enterFP(spawn = 'attack') {
    state.mode = 'fp';
    const sp = spawnPos(spawn);
    controller.setPosition(sp.x, sp.y, sp.z, sp.yaw, 0);
    camera.fov = hfovToVfov(fovH, camera.aspect); camera.updateProjectionMatrix();
    controller._syncCamera();
    crossEl.style.display = 'block';
    hintEl.textContent = '第一人称 · 点击画面锁定鼠标 · WASD 移动 · Shift 静步 · Ctrl 蹲 · 空格跳 · V 俯视 · Esc 释放鼠标 · R 复位到出生点 · F 攻击石门（莲华古城）';
    controller.lock();
  }
  function exitFP() {
    state.mode = 'top';
    controller.unlock();
    controller.setTestKeys(null);
    crossEl.style.display = 'none';
    camera.fov = 48; camera.updateProjectionMatrix();
    camera.position.set(TOP_CAM.x, TOP_CAM.y, TOP_CAM.z); camera.lookAt(TOP_CAM.lookX, TOP_CAM.lookY, TOP_CAM.lookZ);
    hintEl.textContent = '俯视总览 · 按 V 切换第一人称（点击画面锁定鼠标，WASD 移动，Shift 静步，Ctrl 蹲，空格跳，Esc 释放鼠标）';
  }
  function toggle() { state.mode === 'top' ? enterFP() : exitFP(); }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyV') toggle();
    if (e.code === 'KeyR' && state.mode === 'fp') { const sp = spawnPos('attack'); controller.setPosition(sp.x, sp.y, sp.z, sp.yaw, 0); }
    if (e.code === 'KeyF' && state.mode === 'fp') {
      // 调试：对 4m 内最近的可破坏石门造成 100 伤害（400 → 300 → 200 → 100 → 破开）
      let best = null, bd = 4.0;
      for (const dw of map.dynamicWalls) {
        if (dw.kind !== 'breakable' || dw.broken) continue;
        const cx = Math.max(dw.minX, Math.min(controller.pos.x, dw.maxX)), cz = Math.max(dw.minZ, Math.min(controller.pos.z, dw.maxZ));
        const d = Math.hypot(controller.pos.x - cx, controller.pos.z - cz);
        if (d < bd) { bd = d; best = dw; }
      }
      if (best) map.mechanics.damageWall(best.id, 100);
    }
  });

  let t = 0;
  function update(dt) {
    t += dt;
    map.mechanics.tick(dt);
    if (state.mode === 'fp') {
      controller.applyFov(); // 第一人称：按窗口宽高比把水平 103° 换算成垂直 FOV
      controller.update(dt);
      // S11 特殊机制：靠近旋转门/闸门自动开门；踩中传送门入口单向传送；掉出地面（虚空）回出生点
      map.mechanics.tryDoorNear(controller.pos.x, controller.pos.z, t);
      const tp = map.mechanics.teleportFrom('debug', controller.pos.x, controller.pos.z, t);
      if (tp) { controller.setPosition(tp.to.x, tp.to.y + 0.05, tp.to.z, controller.yaw, 0); controller._syncCamera(); }
      mm.draw({ pos: controller.pos, yaw: controller.yaw, team: 'attack', entities: [{ x: controller.pos.x, z: controller.pos.z, yaw: controller.yaw, isPlayer: true }] });
      const last = stepLog[stepLog.length - 1];
      const mechInfo = map.teleporters.length || map.dynamicWalls.length
        ? `<br>机制 ${map.teleporters.length ? `传送门 ${map.teleporters.length}` : ''}${map.teleporters.length && map.dynamicWalls.length ? ' · ' : ''}${map.dynamicWalls.length ? map.dynamicWalls.map(w => `${w.name}:${w.broken ? '已破坏' : (w.open ? '开启' : (w.kind === 'breakable' ? w.hp + '/' + w.maxHp : '关闭'))}`).join(' / ') : ''}`
        : '';
      posEl.innerHTML = `位置 ${controller.pos.x.toFixed(1)}, ${controller.pos.z.toFixed(1)} · 高度 ${controller.pos.y.toFixed(2)}<br>速度 ${controller.getSpeed().toFixed(2)} m/s · ${controller.stance === 'crouch' ? '蹲走（无声 · 精准 +15%）' : controller.walking ? '静步（无声）' : '奔跑（有声）'}${controller.grounded ? '' : ' · 腾空'}${controller.tagged ? ' · 受击减速' : ''}<br>脚步 ${controller.footstepCount} 次${last ? ` · 最近：${last.kind === 'land' ? '落地' : '脚步'}（${last.surface}）` : ''}${mechInfo}`;
      callEl.textContent = calloutOf(controller.pos.x, controller.pos.z);
    } else {
      // 俯视缓慢环视
      const a = Math.sin(t * 0.12) * 0.30;
      camera.position.set(TOP_CAM.x + Math.sin(a) * 10, TOP_CAM.y, TOP_CAM.z + Math.cos(a) * 3);
      camera.lookAt(TOP_CAM.lookX, TOP_CAM.lookY, TOP_CAM.lookZ);
      if ((t * 10 | 0) % 3 === 0) mm.draw({ pos: controller.pos, yaw: controller.yaw, team: 'attack', entities: [{ x: controller.pos.x, z: controller.pos.z, yaw: controller.yaw, isPlayer: true }] });
      posEl.innerHTML = `地图 ${map.name} · ${map.W}×${map.H} 格（${map.width}×${map.depth} m）<br>地面标高 ${map.elevation.min.toFixed(1)} ~ ${map.elevation.max.toFixed(1)} m · 台阶 ${map.stairDefs.length} 段 · 悬空平台 ${map.platforms.length} 处<br>碰撞体 ${map.colliders.length} · 包点 ${map.sites.map(s => s.name).join('/')}${map.teleporters.length ? ` · 传送门 ${map.teleporters.length}` : ''}${map.dynamicWalls.length ? ` · 门墙 ${map.dynamicWalls.length}` : ''}${map.special.includes('void_fall') ? ' · 无边界虚空' : ''}`;
    }
  }

  function calloutOf(x, z) {
    let best = '通道', bd = Infinity;
    for (const c of map.callouts) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r && d < bd) { bd = d; best = c.name; } }
    return best;
  }

  // 供自动化测试调用
  const api = {
    map, controller, state, mm, enterFP, exitFP, toggle,
    mechanics: map.mechanics, teleporters: map.teleporters, dynamicWalls: map.dynamicWalls,
    stepLog,
    hitSlow: (sec) => controller.applyHitSlow(sec),
    keybinds: () => ({ ...controller.keys }),
    // 传送：默认落在该格地面高度上；可显式传入 y（如站到平台上）
    teleport: (x, z, yaw = 0, y = null) => {
      const gy = map.groundY(x, z);
      const py = map.platformY(x, z);
      let base = y;
      if (base === null) base = (gy !== null ? gy : (py !== null ? py : 0));
      controller.setPosition(x, base + 0.05, z, yaw, 0);
      controller._syncCamera();
      return controller.pos.y;
    },
    // 同步模拟：用给定按键走 seconds 秒（固定 1/60 步长），返回位移
    simulate(seconds, keys) {
      const p0 = controller.pos.clone();
      controller.setTestKeys(keys);
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) controller.update(1 / 60);
      controller.setTestKeys(null);
      return { from: { x: p0.x, y: p0.y, z: p0.z }, to: { x: controller.pos.x, y: controller.pos.y, z: controller.pos.z }, dist: Math.hypot(controller.pos.x - p0.x, controller.pos.z - p0.z), speed: controller.getSpeed() };
    },
    // 走通一条路线（世界坐标路点），看是否被卡住；记录 y 以校验上下台阶
    walkRoute(points, speed = 'run') {
      const keys = speed === 'run' ? { forward: true } : speed === 'walk' ? { forward: true, walk: true } : { forward: true, crouch: true };
      const log = [];
      controller.setTestKeys(keys);
      for (const [tx, tz] of points) {
        let stuck = 0, steps = 0;
        while (steps < 60 * 12) {
          const dx = tx - controller.pos.x, dz = tz - controller.pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) break;
          // 朝向目标点
          controller.yaw = Math.atan2(-dx / d, -dz / d);
          const before = controller.pos.clone();
          controller.update(1 / 60);
          steps++;
          if (controller.pos.distanceTo(before) < 0.005) { stuck++; if (stuck > 20) break; } else stuck = 0;
        }
        log.push({ target: [tx, tz], reached: Math.hypot(tx - controller.pos.x, tz - controller.pos.z) < 0.8, pos: [+controller.pos.x.toFixed(2), +controller.pos.z.toFixed(2)], y: +controller.pos.y.toFixed(2), steps });
      }
      controller.setTestKeys(null);
      return log;
    },
  };

  return { scene, camera, update, api, dispose: () => { hud.remove(); controller.dispose(); } };
}