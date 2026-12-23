// S11 地图特殊机制：单向传送门（源工重镇）、旋转石门 / 可破坏石门（莲华古城）、可降式闸门（天枢云阙）
// 说明：动态门墙在 buildGridMap() 时先以「关闭」状态加入碰撞体与渲染，再按状态切换碰撞 AABB 的 Y 区间实现开/关，
// 这样无需重建空间哈希；导航网格在关闭状态构建（门墙作为可选捷径，不会阻断主连通路径）。
import * as THREE from 'three';
import { toon } from '../render/toon.js?v=65909318';

export function initSpecials(ctx) {
  const { def, W, H, tile, cellH, isFloor, colliders, group, theme } = ctx;
  const spec = (def.specials && typeof def.specials === 'object') ? def.specials : {};
  const toWX = (gx) => (gx + 0.5) * tile - (W * tile) / 2;
  const toWZ = (gz) => (gz + 0.5) * tile - (H * tile) / 2;
  const edgeX = (gx) => gx * tile - (W * tile) / 2;
  const edgeZ = (gz) => gz * tile - (H * tile) / 2;

  // ── 单向传送门 ──
  const teleporters = (spec.teleporters || []).map((t, i) => {
    const sx = Math.max(0, Math.min(W - 1, Math.round(t.x))), sz = Math.max(0, Math.min(H - 1, Math.round(t.z)));
    const tx = Math.max(0, Math.min(W - 1, Math.round(t.toX))), tz = Math.max(0, Math.min(H - 1, Math.round(t.toZ)));
    return {
      id: t.id || ('tp' + i), name: t.name || '传送门', cooldown: t.cooldown ?? 30,
      x: toWX(sx), y: (cellH[sz] && cellH[sz][sx]) || 0, z: toWZ(sz),
      toX: toWX(tx), toY: (cellH[tz] && cellH[tz][tx]) || 0, toZ: toWZ(tz),
      readyAt: 0, uses: 0,
    };
  });

  // ── 动态门墙 ──
  const dynamicWalls = [];
  for (const w of spec.dynamicWalls || []) {
    const [x1, y1, x2, y2] = w.rect;
    const xa = Math.max(0, Math.min(W - 1, x1)), xb = Math.max(0, Math.min(W - 1, x2));
    const za = Math.max(0, Math.min(H - 1, y1)), zb = Math.max(0, Math.min(H - 1, y2));
    const bx0 = edgeX(xa), bx1 = edgeX(xb + 1), bz0 = edgeZ(za), bz1 = edgeZ(zb + 1);
    let base = 0;
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) if (isFloor[z][x]) base = Math.min(base, cellH[z][x]);
    const h = w.height || 3.2;
    const col = w.kind === 'breakable' ? 0x4fc3ff : (theme.accent ?? 0xd9a441);
    const material = toon(col).clone();
    const geo = new THREE.BoxGeometry(bx1 - bx0, h, bz1 - bz0);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set((bx0 + bx1) / 2, base + h / 2, (bz0 + bz1) / 2);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.tag = 'dynamic';
    group.add(mesh);
    const collider = { minX: bx0, maxX: bx1, minY: base, maxY: base + h, minZ: bz0, maxZ: bz1, tag: 'dynamic', kind: w.kind, dynamicId: w.id || ('wall' + dynamicWalls.length) };
    colliders.push(collider);
    const maxHp = w.hp ?? (w.kind === 'breakable' ? 400 : 200);
    dynamicWalls.push({
      id: w.id || ('wall' + dynamicWalls.length), kind: w.kind || 'rotating', name: w.name || '石门',
      rect: [xa, za, xb, zb], x: (bx0 + bx1) / 2, z: (bz0 + bz1) / 2,
      minX: bx0, maxX: bx1, minZ: bz0, maxZ: bz1, base, height: h,
      collider, mesh, material, duration: w.duration || 8,
      maxHp, hp: maxHp, open: false, broken: false, timer: 0,
    });
  }

  function setOpen(dw, open) {
    dw.open = !!open;
    if (dw.open) {
      dw.collider.minY = -999; dw.collider.maxY = -998;
      dw.mesh.visible = false;
    } else if (!dw.broken) {
      dw.collider.minY = dw.base; dw.collider.maxY = dw.base + dw.height;
      dw.mesh.visible = true;
    }
  }

  function updateBreakColor(dw) {
    const k = Math.max(0, Math.min(1, dw.hp / dw.maxHp));
    const col = k > 0.66 ? 0x4fc3ff : (k > 0.33 ? 0xffd34d : 0xff4655);
    if (dw.material && dw.material.color) dw.material.color.setHex(col);
  }

  const mechanics = {
    teleporters, dynamicWalls,
    /** 触发/持续开门（旋转门 8s、断龙闸门 10s）；已开启时返回 false */
    activateDoor(id, now = 0) {
      const dw = dynamicWalls.find(w => w.id === id);
      if (!dw || dw.kind === 'breakable' || dw.broken) return { ok: false, reason: 'no_door' };
      if (dw.open && dw.timer > 0) return { ok: false, reason: 'already_open' };
      setOpen(dw, true);
      dw.timer = dw.duration;
      return { ok: true, id: dw.id, kind: dw.kind, duration: dw.duration, kindName: dw.name };
    },
    /** 对门/墙造成伤害：400HP 可破坏石门打碎后本回合永久打开，颜色 蓝→黄→红 */
    damageWall(id, amount) {
      const dw = dynamicWalls.find(w => w.id === id);
      if (!dw || dw.kind !== 'breakable') return { ok: false, reason: 'not_breakable' };
      if (dw.broken) return { ok: false, reason: 'already_broken', hp: 0 };
      dw.hp = Math.max(0, dw.hp - Math.max(0, amount));
      updateBreakColor(dw);
      if (dw.hp <= 0) {
        dw.broken = true; dw.timer = 0; setOpen(dw, true);
        return { ok: true, id: dw.id, hp: 0, broken: true };
      }
      return { ok: true, id: dw.id, hp: dw.hp, broken: false };
    },
    /** 旋转门 / 闸门倒计时；到时自动关闭 */
    tick(dt) {
      let closed = 0;
      for (const dw of dynamicWalls) {
        if (dw.kind === 'breakable' || !dw.open) continue;
        dw.timer -= dt;
        if (dw.timer <= 0) { dw.timer = 0; setOpen(dw, false); closed++; }
      }
      return closed;
    },
    /** 回合重置：门墙全部恢复关闭、可破坏石门回满 400HP、传送门冷却清零 */
    resetRound() {
      for (const dw of dynamicWalls) {
        dw.timer = 0; dw.broken = false; dw.hp = dw.maxHp;
        setOpen(dw, false);
        if (dw.kind === 'breakable') updateBreakColor(dw);
      }
      for (const tp of teleporters) tp.readyAt = 0;
    },
    /**
     * 角色在 (x,z) 是否踩中可用传送门：注意出口通常为单向门（无法从出口侧触发），
     * 只有入口 (tp.x,tp.z) 1.25m 内有效；冷却按该传送门 30s 独立计时。
     */
    teleportFrom(actorId, x, z, clock) {
      for (const tp of teleporters) {
        if (clock < tp.readyAt) continue;
        if (Math.hypot(x - tp.x, z - tp.z) > 1.25) continue;
        tp.readyAt = clock + tp.cooldown;
        tp.uses++;
        return { ok: true, tp: { id: tp.id, name: tp.name, cooldown: tp.cooldown }, to: { x: tp.toX, y: tp.toY, z: tp.toZ } };
      }
      return null;
    },
    /** 角色靠近门/闸门（中心 2.2m 内）自动触发开门（对应使用两侧开关） */
    tryDoorNear(x, z, now = 0) {
      for (const dw of dynamicWalls) {
        if (dw.kind === 'breakable' || dw.broken) continue;
        const cx = Math.max(dw.minX, Math.min(x, dw.maxX)), cz = Math.max(dw.minZ, Math.min(z, dw.maxZ));
        if (Math.hypot(x - cx, z - cz) > 1.6) continue;
        const r = mechanics.activateDoor(dw.id, now);
        if (r.ok) return r;
      }
      return null;
    },
    state() {
      return {
        teleporters: teleporters.map(t => ({ id: t.id, x: +t.x.toFixed(2), z: +t.z.toFixed(2), toX: +t.toX.toFixed(2), toZ: +t.toZ.toFixed(2), cooldown: t.cooldown, ready: t.readyAt <= 0 || null, uses: t.uses })),
        walls: dynamicWalls.map(w => ({ id: w.id, kind: w.kind, name: w.name, open: w.open, broken: w.broken, hp: w.hp, maxHp: w.maxHp, timer: +w.timer.toFixed(2), duration: w.duration })),
      };
    },
  };

  // 传送门与门墙的 3D 标记：入口蓝环 / 出口绿环；门墙本体已加 mesh
  for (const tp of teleporters) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0x4fd0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(tp.x, tp.y + 0.06, tp.z); group.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0x7dff9a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    ring2.rotation.x = -Math.PI / 2; ring2.position.set(tp.toX, tp.toY + 0.06, tp.toZ); group.add(ring2);
  }

  return mechanics;
}