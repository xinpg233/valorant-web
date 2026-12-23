// 俯视小地图（Canvas 2D）：网格底图离屏缓存 + 每帧叠加玩家 / 队友 / 包点 / 爆能器
export class Minimap {
  constructor(canvas, map, { size = 220, showLabels = true } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.size = size;
    this.showLabels = showLabels;
    this.dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1));
    canvas.width = size * this.dpr; canvas.height = size * this.dpr;
    canvas.style.width = size + 'px'; canvas.style.height = size + 'px';
    this.pad = 8;
    // S16.76 官方原图：直接用官方 minimap.png + 官方 apiProjection 投影
    this.official = !!(map.official && map.officialMinimapImage && map.projectMinimap);
    const mw = map.W * map.tile, md = map.H * map.tile;
    this.scale = (size - this.pad * 2) / Math.max(mw, md);
    this.ox = (size - mw * this.scale) / 2;
    this.oy = (size - md * this.scale) / 2;
    this._buildBase();
  }

  toMini(x, z) {
    const m = this.map;
    if (this.official) {
      const [u, v] = m.projectMinimap(x, z);
      return { x: u * this.size, y: v * this.size };
    }
    return { x: this.ox + (x + m.width / 2) * this.scale, y: this.oy + (z + m.depth / 2) * this.scale };
  }

  _buildBase() {
    const m = this.map, S = this.size, d = this.dpr;
    const off = document.createElement('canvas');
    off.width = S * d; off.height = S * d;
    const c = off.getContext('2d');
    c.scale(d, d);
    if (this.official) {
      c.fillStyle = '#0b1520'; c.fillRect(0, 0, S, S);
      try { c.drawImage(m.officialMinimapImage, 0, 0, S, S); } catch (_) {}
      this.base = off;
      return;
    }
    c.fillStyle = 'rgba(8,14,20,0.0)';
    c.fillRect(0, 0, S, S);
    const ts = m.tile * this.scale;
    const minH = m.elevation ? m.elevation.min : 0, maxH = m.elevation ? m.elevation.max : 0;
    const span = Math.max(1e-6, maxH - minH);
    for (let z = 0; z < m.H; z++) {
      for (let x = 0; x < m.W; x++) {
        const ch = m.grid[z][x];
        if (ch === ' ' || ch === '#') continue;
        // 以高度做明暗：越高越亮（与官方小地图一致的平面投影，但能看出高差层次）
        const h = m.cellH ? m.cellH[z][x] : 0;
        const k = Math.max(0, Math.min(1, (h - minH) / span));
        const a = 0.20 + k * 0.34, l = (58 + k * 26) | 0;
        let col = `hsla(205,26%,${l}%,${a})`;
        if (m.stairAt && m.stairAt[z][x] >= 0) col = `hsla(36,72%,${(66 + k * 12) | 0}%,${0.55 + k * 0.25})`;
        if (ch === 'A' || ch === 'B' || ch === 'C') col = `hsla(354,100%,${(58 + k * 10) | 0}%,0.58)`;
        else if (ch === 's') col = 'rgba(255,120,90,0.36)';
        else if (ch === 'd') col = 'rgba(79,195,255,0.36)';
        else if (ch === 'o') col = 'rgba(236,232,225,0.42)';
        else if (ch === 'W') col = 'rgba(190,205,214,0.5)';
        const px = this.ox + x * ts, py = this.oy + z * ts;
        c.fillStyle = col;
        c.fillRect(px, py, ts + 0.4, ts + 0.4);
      }
    }
    // 悬空平台（A 高台前段）描边
    if (m.platforms) {
      c.strokeStyle = 'rgba(255,214,150,0.6)'; c.lineWidth = 0.8;
      for (const p of m.platforms) {
        c.strokeRect(this.ox + p.x1 * ts, this.oy + p.y1 * ts, (p.x2 - p.x1 + 1) * ts, (p.y2 - p.y1 + 1) * ts);
      }
    }
    // 外框
    c.strokeStyle = 'rgba(236,232,225,0.28)'; c.lineWidth = 1;
    c.strokeRect(this.ox, this.oy, m.W * ts, m.H * ts);
    this.base = off;
  }

  /**
   * @param {object} view { pos:{x,z}, yaw, team, entities:[{x,z,yaw,team,alive,isPlayer,name}], spike:{x,z,planted}, sites, fov }
   */
  draw(view) {
    const c = this.ctx, S = this.size, d = this.dpr, m = this.map;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.drawImage(this.base, 0, 0);
    c.scale(d, d);

    // 包点字母
    c.font = '900 13px "Arial Black", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const s of m.sites) {
      const p = this.toMini(s.center.x, s.center.z);
      c.fillStyle = 'rgba(255,255,255,0.92)';
      c.fillText(s.name, p.x, p.y);
    }

    // 爆能器
    if (view.spike && view.spike.planted) {
      const p = this.toMini(view.spike.x, view.spike.z);
      c.fillStyle = '#ff4655'; c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,70,85,0.5)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 8, 0, Math.PI * 2); c.stroke();
    }

    // 实体
    const ents = view.entities || (view.pos ? [{ x: view.pos.x, z: view.pos.z, yaw: view.yaw, team: view.team, isPlayer: true }] : []);
    for (const e of ents) {
      if (e.alive === false) continue;
      const p = this.toMini(e.x, e.z);
      const isPlayer = e.isPlayer;
      const col = e.team === 'attack' ? '#ff6b6b' : (e.team === 'defend' ? '#4fc3ff' : '#ece8e1');
      c.save();
      c.translate(p.x, p.y);
      let rot = -(e.yaw || 0);
      if (this.official) {
        // S16.76 官方小地图有旋转/镜像投影：用「当前位置 + 前向 2m 投影点」的屏幕向量还原箭头朝向
        const yw = e.yaw || 0;
        const p1 = this.toMini(e.x - Math.sin(yw) * 2, e.z - Math.cos(yw) * 2);
        rot = Math.atan2(p1.x - p.x, -(p1.y - p.y));
      }
      c.rotate(rot);
      if (isPlayer) {
        // 视野扇形
        c.fillStyle = 'rgba(236,232,225,0.13)';
        c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 26, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); c.closePath(); c.fill();
        c.fillStyle = '#fff';
        c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5); c.closePath(); c.fill();
        c.strokeStyle = '#0f1923'; c.lineWidth = 1.2; c.stroke();
      } else if (e.team === view.team || !view.team) {
        c.fillStyle = col;
        c.beginPath(); c.arc(0, 0, 3.6, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(11,19,27,0.9)'; c.lineWidth = 1; c.stroke();
      }
      c.restore();
    }
    // 边框角标
    c.strokeStyle = 'rgba(255,70,85,0.85)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 10); c.lineTo(0, 0); c.lineTo(10, 0); c.stroke();
    c.beginPath(); c.moveTo(S - 10, S); c.lineTo(S, S); c.lineTo(S, S - 10); c.stroke();
  }
}