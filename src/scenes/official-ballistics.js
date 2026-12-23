// S16.73 官方原图场景 · 真实弹道 + 弹孔 + 曳光 + 命中火花/尘烟 + 弹壳
// 射线逐发命中官方场景网格（粗筛包围球 → three Raycaster），命中点贴弹孔贴花并生成命中反馈。
import * as THREE from 'three';
import { buildMeshRaycast, raycastMeshAccel } from './official-raycast.js?v=e5487e6a';

function radialTex(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function holeTexture() {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  // 外圈崩落浅灰、内圈焦黑、中心深洞
  let gr = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(4,4,4,1)');
  gr.addColorStop(0.26, 'rgba(10,9,8,0.98)');
  gr.addColorStop(0.38, 'rgba(36,32,28,0.86)');
  gr.addColorStop(0.58, 'rgba(120,114,104,0.48)');
  gr.addColorStop(0.78, 'rgba(190,184,172,0.14)');
  gr.addColorStop(1, 'rgba(190,184,172,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // 裂纹
  g.strokeStyle = 'rgba(20,18,16,0.75)'; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3, r0 = 6, r1 = 15 + (i % 3) * 5;
    g.beginPath(); g.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0);
    g.lineTo(S / 2 + Math.cos(a + 0.18) * r1 * 0.6, S / 2 + Math.sin(a + 0.18) * r1 * 0.6);
    g.lineTo(S / 2 + Math.cos(a + 0.05) * r1, S / 2 + Math.sin(a + 0.05) * r1); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,238,1)'); gr.addColorStop(0.35, 'rgba(255,214,120,0.9)'); gr.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

export function createBallistics({ scene, camera, root, viewmodel, audio }) {
  root.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const targets = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.visible) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m) return;
    // 透明叠层（涂鸦/积水/远景卡片）和植物不做弹孔，避免弹孔悬空
    if (m.transparent) return;
    if (/Plant|Foliage|Tree|Leaves|Vines|Bush|Fern|Grass|Flower|Ivy|Canopy|Conifer|Arborvitae|Palm|Wire|Cable|Chain|Rope/i.test(m.name || '')) return;
    try {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const bs = o.geometry.boundingSphere; if (!bs) return;
      const c = bs.center.clone().applyMatrix4(o.matrixWorld);
      const sc = o.matrixWorld.getMaxScaleOnAxis ? o.matrixWorld.getMaxScaleOnAxis() : 1;
      targets.push({ mesh: o, sphere: new THREE.Sphere(c, Math.max(0.1, bs.radius * sc)) });
    } catch (_) {}
  });

  const accel = buildMeshRaycast(targets);

  const texHole = holeTexture();
  const texFlash = radialTex([[0, 'rgba(255,252,230,1)'], [0.3, 'rgba(255,220,140,0.95)'], [0.65, 'rgba(255,150,60,0.45)'], [1, 'rgba(255,120,30,0)']]);
  const texSmoke = radialTex([[0, 'rgba(214,208,198,0.8)'], [0.5, 'rgba(180,174,164,0.4)'], [1, 'rgba(160,155,148,0)']]);
  const texSpark = sparkTexture();

  const holeGeo = new THREE.PlaneGeometry(1, 1);
  const holeMat = new THREE.MeshBasicMaterial({
    map: texHole, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
  });
  const decals = [];
  const tracers = [];
  const impacts = [];
  const casings = [];
  const raycaster = new THREE.Raycaster();
  raycaster.far = 260; raycaster.near = 0.05;
  const vDir = new THREE.Vector3(), vRight = new THREE.Vector3(), vUp = new THREE.Vector3(), vTmp = new THREE.Vector3(), vHit = new THREE.Vector3();
  const vMuzzle = new THREE.Vector3(), vEnd = new THREE.Vector3(), vNormal = new THREE.Vector3();
  const casingGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.019, 6);
  casingGeo.rotateZ(Math.PI / 2);
  const casingMat = new THREE.MeshBasicMaterial({ color: 0xa98a3e, toneMapped: false });
  let shotCount = 0, hitCount = 0, decalCount = 0;
  let lastHit = null;

  /** 从相机中心（带散布）向官方场景发射射线；返回 { point, normal, meshName, distance } 或 null */
  function aim(maxDist = 260, spreadDeg = 0) {
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(vDir);
    if (spreadDeg > 0) {
      vRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      vUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      const k = Math.tan(spreadDeg * Math.PI / 180);
      vDir.addScaledVector(vRight, (Math.random() * 2 - 1) * k).addScaledVector(vUp, (Math.random() * 2 - 1) * k).normalize();
    }
    const origin = camera.position;
    const best = raycastMeshAccel(accel, origin, vDir, maxDist);
    if (!best) return null;
    return { point: best.point, normal: best.normal, meshName: best.meshName, distance: best.distance, dir: vDir.clone() };
  }

  /** 只做射线检测（技能落点用），返回 {point,normal,distance} 或 null */
  function getAimPoint(maxDist = 34) {
    const h = aim(maxDist, 0);
    return h ? { point: h.point, normal: h.normal, distance: h.distance } : null;
  }

  function addDecal(hit) {
    const s = 0.16 + Math.random() * 0.08;
    const m = new THREE.Mesh(holeGeo, holeMat);
    m.scale.set(s, s, s);
    m.position.copy(hit.point).addScaledVector(hit.normal, 0.05);
    m.lookAt(vTmp.copy(hit.point).add(hit.normal));
    m.rotateZ(Math.random() * Math.PI * 2);
    m.renderOrder = 3;
    scene.add(m);
    decals.push(m);
    if (decals.length > 110) { const old = decals.shift(); scene.remove(old); }
    decalCount = decals.length;
  }

  function addTracer(from, to) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const line = new THREE.Line(geo, mat); line.frustumCulled = false; line.renderOrder = 5;
    scene.add(line);
    tracers.push({ line, geo, mat, life: 0.075, max: 0.075 });
  }

  function addImpact(hit) {
    const grp = new THREE.Group();
    const p = hit.point.clone().addScaledVector(hit.normal, 0.02);
    grp.position.copy(p);
    // 爆闪
    const flashMat = new THREE.SpriteMaterial({ map: texFlash, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flash = new THREE.Sprite(flashMat); flash.scale.setScalar(0.42); grp.add(flash);
    // 尘烟
    const smokeMat = new THREE.SpriteMaterial({ map: texSmoke, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
    const smoke = new THREE.Sprite(smokeMat); smoke.scale.setScalar(0.14); smoke.position.copy(hit.normal).multiplyScalar(0.05); grp.add(smoke);
    // 火花粒子
    const N = 9, pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) {
      pos[i * 3] = 0; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = 0;
      const rx = Math.random() * 2 - 1, ry = Math.random() * 2 - 1, rz = Math.random() * 2 - 1;
      const sp = 1.2 + Math.random() * 2.6;
      vel.push(new THREE.Vector3(hit.normal.x * 1.5 + rx * 0.9, hit.normal.y * 1.2 + ry * 0.9 + 0.5, hit.normal.z * 1.5 + rz * 0.9).normalize().multiplyScalar(sp));
    }
    const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pmat = new THREE.PointsMaterial({ map: texSpark, color: 0xffcf78, size: 0.075, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false });
    const pts = new THREE.Points(pgeo, pmat); pts.frustumCulled = false; grp.add(pts);
    scene.add(grp);
    impacts.push({ grp, flash, flashMat, smoke, smokeMat, pts, pgeo, pmat, vel, age: 0, life: 0.5, dirN: hit.normal.clone() });
  }

  function addCasing() {
    if (casings.length > 18) return;
    const m = new THREE.Mesh(casingGeo, casingMat);
    camera.updateMatrixWorld(true);
    vRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    vUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    camera.getWorldDirection(vDir);
    m.position.copy(camera.position).addScaledVector(vRight, 0.30).addScaledVector(vUp, -0.20).addScaledVector(vDir, 0.62);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const vel = new THREE.Vector3().addScaledVector(vRight, 1.5 + Math.random() * 0.6).addScaledVector(vUp, 1.1 + Math.random() * 0.5).addScaledVector(vDir, -0.3);
    scene.add(m);
    casings.push({ mesh: m, vel, spin: new THREE.Vector3(9 + Math.random() * 9, 6 + Math.random() * 8, 4), age: 0, life: 0.5 });
  }

  /** 开一枪：真实射线弹道 + 曳光 + 命中弹孔/火花/尘烟 + 抛壳 */
  function fire({ weaponId = 'vandal', spreadDeg = 0.3, tracer = true, casing = true, sound = true } = {}) {
    shotCount++;
    const hit = aim(260, spreadDeg);
    camera.getWorldDirection(vDir);
    vEnd.copy(hit ? hit.point : vTmp.copy(camera.position).addScaledVector(vDir, 70));
    if (viewmodel && typeof viewmodel.getMuzzleWorld === 'function') {
      try { if (!viewmodel.getMuzzleWorld(vMuzzle)) vMuzzle.copy(camera.position); } catch (_) { vMuzzle.copy(camera.position); }
    } else { vMuzzle.copy(camera.position).addScaledVector(vDir, 0.5); }
    if (tracer) addTracer(vMuzzle, vEnd);
    if (hit) { hitCount++; addDecal(hit); addImpact(hit); }
    if (casing) addCasing();
    if (sound && audio) { try { audio.shot(weaponId); } catch (_) {} }
    lastHit = hit ? { x: +hit.point.x.toFixed(2), y: +hit.point.y.toFixed(2), z: +hit.point.z.toFixed(2), distance: +hit.distance.toFixed(2), mesh: hit.meshName } : null;
    return { hit: !!hit, point: vEnd.clone(), normal: hit ? hit.normal : null, distance: hit ? hit.distance : 70, mesh: hit ? hit.meshName : null };
  }

  function update(dt) {
    // 曳光淡出
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i]; t.life -= dt;
      if (t.life <= 0) { scene.remove(t.line); t.geo.dispose(); t.mat.dispose(); tracers.splice(i, 1); }
      else t.mat.opacity = 0.82 * Math.max(0, t.life / t.max);
    }
    // 命中火花/尘烟/爆闪
    for (let i = impacts.length - 1; i >= 0; i--) {
      const f = impacts[i]; f.age += dt;
      const k = Math.min(1, f.age / f.life);
      f.flash.scale.setScalar(0.42 * (1 - k * 0.75));
      f.flashMat.opacity = 0.95 * Math.pow(1 - k, 1.6);
      f.smoke.scale.setScalar(0.14 + k * 0.6);
      f.smokeMat.opacity = 0.5 * (1 - k);
      f.smoke.position.copy(f.dirN).multiplyScalar(0.05 + k * 0.35);
      const arr = f.pgeo.attributes.position.array;
      for (let j = 0; j < f.vel.length; j++) {
        const v = f.vel[j]; v.y -= 7.5 * dt;
        arr[j * 3] += v.x * dt; arr[j * 3 + 1] += v.y * dt; arr[j * 3 + 2] += v.z * dt;
      }
      f.pgeo.attributes.position.needsUpdate = true;
      f.pmat.opacity = 0.95 * (1 - k * k);
      if (f.age >= f.life) {
        scene.remove(f.grp);
        f.grp.traverse(o => { if (o.isSprite) o.material.dispose(); });
        f.pgeo.dispose(); f.pmat.dispose(); f.flashMat.dispose(); f.smokeMat.dispose();
        impacts.splice(i, 1);
      }
    }
    // 弹壳
    for (let i = casings.length - 1; i >= 0; i--) {
      const s = casings[i]; s.age += dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt; s.mesh.rotation.z += s.spin.z * dt;
      if (s.age >= s.life) { scene.remove(s.mesh); casings.splice(i, 1); }
    }
  }

  function dispose() {
    for (const t of tracers) { scene.remove(t.line); t.geo.dispose(); t.mat.dispose(); }
    tracers.length = 0;
    for (const f of impacts) { scene.remove(f.grp); f.pgeo.dispose(); f.pmat.dispose(); f.flashMat.dispose(); f.smokeMat.dispose(); }
    impacts.length = 0;
    for (const s of casings) scene.remove(s.mesh); casings.length = 0;
    for (const d of decals) scene.remove(d); decals.length = 0;
    holeGeo.dispose(); holeMat.dispose(); texHole.dispose(); texFlash.dispose(); texSmoke.dispose(); texSpark.dispose();
    casingGeo.dispose(); casingMat.dispose();
  }

  return {
    fire, aim, getAimPoint, update, dispose,
    get stats() { return { shots: shotCount, hits: hitCount, decals: decals.length, tracers: tracers.length, impacts: impacts.length, casings: casings.length, rayBuildMs: +accel.buildMs.toFixed(0), rayChunks: accel.chunks }; },
    get lastHit() { return lastHit; },
    get targetCount() { return targets.length; },
  };
}