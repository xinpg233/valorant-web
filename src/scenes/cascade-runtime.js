// ---- CASCADE FX ----
// VALORANT Cascade particle systems (tools/particles/cascade_pipeline.py -> assets/particles/cascade/<id>.json) played by a small
// CPU simulator: every enabled emitter of the real ParticleSystem, its baked distribution tables, flipbooks, spawn bursts and
// material parameters. On by default; ?cas=0 turns it off. Per ability mode in abilities.json: add (play on top of the original) or off.
//   CAS.wire(agent, key, fnName, id, get, set, opts)   replace a hand-made effect function (first arg = {x,y,z} position)
//   CAS.spawn(id, pos, {life, scale})  CAS.tick(dt)  CAS.reset()  CAS.state()
// UE units are cm, Z up; the game is metres, Y up: (x, y, z)ue -> (x, z, -y) * 0.01.
export function createCascade({ THREE, GLTFLoader, scene, camera, base }) {
  const G = { THREE: Object.assign({}, THREE, { GLTFLoader }) };
  var enabled = true;
  // with Cascade on, the original hand-made visuals of a wired ability are hidden (its gameplay still runs). ?casold=1 keeps both.
  var hideOld = true;
  function lockHidden(o) {
    if (!o || o.__casHid) return; o.__casHid = 1;
    try { var want = o.visible; Object.defineProperty(o, "visible", { configurable: true, get: function () { return false; }, set: function (v) { want = v; } }); o.__casWant = function () { return want; }; } catch (e) { o.visible = false; }
  }
  var K = 0.01, fx = {}, live = [], wrapped = [], stats = { loads: 0, spawns: 0, failed: 0, particles: 0, ms: 0 };
  var texCache = {}, loader = null, EXPOSURE = 1.0;
  function T() { return G.THREE; }
  function err(e) { try { if (typeof xE === "function") xE(e); else console.warn("[CAS]", e); } catch (e2) {} }
  function url(u) { try { return typeof vsAssetUrl === "function" ? vsAssetUrl(u) : u; } catch (e) { return u; } }

  // ---- baked FRawDistribution tables ----
  var TMP = [0, 0, 0, 0, 0, 0];
  function samp(d, u, out) {
    var n = d.n, s = d.s, v = d.v, i, i0, f, idx;
    if (n <= 1) { for (i = 0; i < s; i++) out[i] = v[i]; return; }
    idx = (d.ts != null ? (u - d.tb) * d.ts : u * (n - 1));
    if (idx < 0) idx = 0; else if (idx > n - 1) idx = n - 1;
    i0 = Math.floor(idx); f = idx - i0; if (i0 >= n - 1) { i0 = n - 1; f = 0; }
    for (i = 0; i < s; i++) out[i] = f > 0 ? v[i0 * s + i] * (1 - f) + v[(i0 + 1) * s + i] * f : v[i0 * s + i];
  }
  // value of a distribution at normalised time u; dims components into o (random ops draw from rnd)
  function val(d, u, o, rnd) {
    var dims = d.d, k;
    samp(d, u, TMP);
    if (d.op === 1) { for (k = 0; k < dims; k++) o[k] = TMP[k]; return o; }
    var ss = d.ss || dims, lf = d.lf || 0, r0 = rnd(), r1 = lf === 4 ? r0 : rnd(), r2 = lf === 4 ? r0 : rnd();
    if (lf === 1) r1 = r0; else if (lf === 2) r2 = r0; else if (lf === 3) r2 = r1;
    var rr = [r0, r1, r2];
    for (k = 0; k < dims; k++) {
      var lo = TMP[k], hi = TMP[ss + k], r = rr[k];
      o[k] = d.op === 3 ? (r < 0.5 ? lo : hi) : lo + (hi - lo) * r;
    }
    return o;
  }
  function v1(d, u, def, rnd) { if (!d) return def; var o = [0]; val(d, u, o, rnd); return o[0]; }

  var BASE = base || "./assets/particles/cascade/";
  // ---- loading ----
  function tex(file, dir) {
    var k = dir + file;
    if (texCache[k]) return texCache[k];
    var t = T(); if (!loader) loader = new t.TextureLoader();
    var x = loader.load(url(dir + file));
    x.wrapS = x.wrapT = t.RepeatWrapping; x.minFilter = t.LinearMipmapLinearFilter; x.anisotropy = 4;
    return (texCache[k] = x);
  }
  var meshCache = {};
  function loadMesh(file, dir) {
    var k = dir + file; if (meshCache[k]) return meshCache[k];
    return (meshCache[k] = new Promise(function (res) {
      var t = T(); var GL = t.GLTFLoader; if (!GL) { res(null); return; }
      new GL().load(url(dir + file), function (g) {
        var best = null, bn = -1; g.scene.traverse(function (o) { if (o.isMesh && o.geometry && o.geometry.attributes.position.count > bn) { best = o; bn = o.geometry.attributes.position.count; } });
        if (best) { best.updateWorldMatrix(true, false); var geo = best.geometry.clone(); geo.applyMatrix4(best.matrixWorld); res(geo); } else res(null);
      }, undefined, function () { res(null); });
    }));
  }
  function load(id) {
    if (fx[id]) return fx[id].p;
    var rec = fx[id] = { p: null, def: null, ready: false };
    rec.p = fetch(url(BASE + id + ".json")).then(function (r) { if (!r.ok) throw new Error("cascade " + id + " " + r.status); return r.json(); })
      .then(function (j) { rec.def = j; j.materials.forEach(function (m) { m._t = {}; for (var p in m.tex) m._t[p] = tex(m.tex[p], j.dir); (m.texImports || []).forEach(function (f, i) { m._t["imp" + i] = tex(f, j.dir); }); });
        var ms = []; j.emitters.forEach(function (E) { if (E.mesh && E.mesh.file) ms.push(loadMesh(E.mesh.file, j.meshDir || j.dir).then(function (g) { E.mesh.geo = g; })); });
        return Promise.all(ms).then(function () { rec.ready = true; stats.loads++; return rec; }); })
      .catch(function (e) { stats.failed++; console.warn("[CAS] " + id + ": " + e.message); return null; });
    return rec.p;
  }

  // ---- materials ----
  var VS = [
    "attribute vec3 iPos; attribute vec2 iSize; attribute float iRot; attribute vec4 iCol; attribute vec4 iFr; attribute vec4 iDyn; attribute vec3 iDir;",
    "uniform int uMode; uniform vec2 uSub; uniform vec2 uPivot;",
    "varying vec2 vUv; varying vec2 vUv2; varying vec4 vCol; varying float vBl; varying vec4 vDyn; varying float vAge;",
    "void main(){",
    " vec3 right, up; vec3 toCam = normalize(cameraPosition - iPos);",
    " if(uMode==3){ right=vec3(1.,0.,0.); up=vec3(0.,0.,-1.); }",
    " else if(uMode==2){ up=vec3(0.,1.,0.); right=normalize(cross(up,toCam)); }",
    " else if(uMode==1){ vec3 d=normalize(iDir+vec3(1e-4)); up=d; right=normalize(cross(d,toCam)); }",
    " else { right=normalize(cross(vec3(0.,1.,0.),toCam)); up=cross(toCam,right); }",
    " vec2 p=(position.xy-uPivot); float c=cos(iRot), s=sin(iRot); p=vec2(c*p.x-s*p.y, s*p.x+c*p.y);",
    " vec3 w = iPos + right*p.x*iSize.x + up*p.y*iSize.y;",
    " vec2 uv = position.xy+0.5;",
    " vBl = iFr.z; vCol=iCol; vDyn=iDyn; vAge=iFr.w;",
    " vUv = vec2((uv.x+mod(iFr.x,uSub.x))/uSub.x, (uv.y+(uSub.y-1.-floor(iFr.x/uSub.x)))/uSub.y);",
    " vUv2 = vec2((uv.x+mod(iFr.y,uSub.x))/uSub.x, (uv.y+(uSub.y-1.-floor(iFr.y/uSub.x)))/uSub.y);",
    " gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);",
    "}"
  ].join("\n");
  var VS_MESH = [
    "attribute vec3 iPos; attribute vec3 iSz3; attribute float iRot; attribute vec4 iCol; attribute vec4 iFr; attribute vec4 iDyn;",
    "varying vec2 vUv; varying vec2 vUv2; varying vec4 vCol; varying float vBl; varying vec4 vDyn; varying float vAge;",
    "void main(){",
    " float c=cos(iRot), s=sin(iRot); vec3 p=position*iSz3; p=vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z);",
    " vBl=iFr.z; vCol=iCol; vDyn=iDyn; vAge=iFr.w; vUv=uv; vUv2=uv;",
    " gl_Position = projectionMatrix*viewMatrix*vec4(iPos+p,1.);",
    "}"
  ].join("\n");
  var FS_HEAD = "precision highp float; uniform sampler2D tA, tB, tC, tD, tE; uniform vec4 uP; uniform vec4 uQ; uniform float uT; uniform float uExp; uniform int uHas; uniform float uAdd;\nvarying vec2 vUv; varying vec2 vUv2; varying vec4 vCol; varying float vBl; varying vec4 vDyn; varying float vAge;\n";
  var FS_TAIL = "\n vec3 c = col.rgb * uExp; c = 1.0 - exp(-c); gl_FragColor = vec4(c, clamp(a,0.,1.)); }";
  // GenericA01 / DecalUnlit: Emissive_Base (colour) x Alpha_Base x Alpha_Layer1.., flowmap distortion, scrolls
  var FS_GENERIC = FS_HEAD + [
    "void main(){",
    " vec2 uv=vUv; vec2 fl=vec2(0.);",
    " if(uHas>=1){ fl=(texture2D(tD, uv*vec2(1.0,1.0)+vec2(0.,uP.w*uT)).rg-0.5)*uP.z; }",
    " vec4 em=texture2D(tA, uv+fl);",
    " float a=texture2D(tB, uv+fl).r;",
    " if(uHas>=2) a*=texture2D(tC, vUv*uQ.xy+uQ.zw*uT).r;",
    " vec4 col=vec4(em.rgb*vCol.rgb, 1.);",
    " a*=vCol.a;"
  ].join("\n") + FS_TAIL;
  // Phoenix_molotov_flame: silhouette (tB) eroded by a heat map (tA); highlight streaks (tC)
  var FS_FLAME = FS_HEAD + [
    "void main(){",
    " float shape=texture2D(tB, vUv).r;",
    " float heat=texture2D(tA, vec2(vUv.x*0.5, vUv.y*0.6 - uT*0.55)).r;",
    " float ero=vDyn.x*0.9 + vDyn.y*0.9;",
    " float a=shape*smoothstep(ero, ero+0.25, heat*0.55+shape*0.55);",
    " float hl=texture2D(tC, vUv).r;",
    " vec3 base=vCol.rgb*mix(vec3(0.35,0.08,0.02), vec3(1.0,0.75,0.35), clamp(heat*shape*1.6+hl*0.5,0.,1.));",
    " vec4 col=vec4(base,1.);",
    " a*=vCol.a;"
  ].join("\n") + FS_TAIL;
  // Phoenix_E_Molotov_Decal: lava patch, three-colour ramp (DecalColorA/B/C) over a scrolling heat map, soft round edge
  var FS_DECAL = FS_HEAD + "uniform vec3 uCA; uniform vec3 uCB; uniform vec3 uCC;\n" + [
    "void main(){",
    " vec2 q=vUv-0.5; float r=length(q)*0.92*2.0;",
    " float edge=1.0-smoothstep(0.78,1.0,r);",
    " float heat=texture2D(tA, vUv*vec2(1.1,0.8)+vec2(uT*0.04,-uT*0.1)).r;",
    " float heat2=texture2D(tB, vUv*vec2(0.9,0.9)+vec2(-uT*0.03,uT*0.06)).r;",
    " float h=clamp(heat*0.55+heat2*0.3+(1.0-r)*0.3,0.,1.);",
    " vec3 lava=mix(uCA,uCB,smoothstep(0.04,0.22,h)); lava=mix(lava,uCC*0.5,smoothstep(0.62,0.95,h));",
    " vec4 col=vec4(lava*vCol.rgb*2.2,1.);",
    " float a=edge*smoothstep(0.02,0.28,h+0.3)*vDyn.x*vCol.a;"
  ].join("\n") + FS_TAIL;
  // name-driven layered shader (TextureA/B/E family: <L>Utile/Vtile/UScoll/VScoll/Pwr/Multiply, ColorA/ColorB)
  var FS_LAYERS = FS_HEAD + "uniform vec4 uL0; uniform vec4 uL1; uniform vec4 uL2; uniform vec4 uW; uniform vec3 uK0; uniform vec3 uK1; uniform float uHasK;\n" + [
    "void main(){",
    " float v=texture2D(tA, vUv*uL0.xy+uL0.zw*uT).r; v=pow(max(v,0.), uW.x)*uW.w;",
    " if(uHas>=1) v*=pow(max(texture2D(tB, vUv*uL1.xy+uL1.zw*uT).r,0.), uW.y);",
    " if(uHas>=2) v*=pow(max(texture2D(tC, vUv*uL2.xy+uL2.zw*uT).r,0.), uW.z);",
    " v=clamp(v,0.,1.);",
    " vec3 k=uHasK>0.5 ? mix(uK1,uK0,v) : vec3(v);",
    " vec4 col=vec4(k*vCol.rgb,1.);",
    " float a=v*vCol.a;"
  ].join("\n") + FS_TAIL;
  // one sprite texture (Texture/SpriteSheet/mask): colour from the sprite, alpha = sprite alpha x brightest channel
  var FS_SPRITE = FS_HEAD + [
    "void main(){",
    " vec4 s=texture2D(tA, vUv);",
    " float m=max(s.r,max(s.g,s.b));",
    " vec4 col=vec4(vCol.rgb*mix(vec3(1.),s.rgb/max(m,0.001),0.6)*(0.4+0.6*m), 1.);",
    " float a=s.a*m*vCol.a;"
  ].join("\n") + FS_TAIL;
  // m_radialGradient: soft round glow (Density, Radius)
  var FS_RADIAL = FS_HEAD + "uniform vec4 uW;\n" + [
    "void main(){",
    " float r=length(vUv-0.5)*2.0/max(uW.y,0.05);",
    " float g=pow(clamp(1.-r,0.,1.), max(uW.x*2.0,0.2));",
    " vec4 col=vec4(vCol.rgb*(0.5+g), 1.);",
    " float a=g*vCol.a;"
  ].join("\n") + FS_TAIL;
  // single flipbook sheet with its own alpha ('FB')
  var FS_FLIP = FS_HEAD + [
    "void main(){",
    " vec4 f=texture2D(tA, vUv); vec4 f2=texture2D(tA, vUv2);",
    " vec4 fb=mix(f,f2,vBl);",
    " vec4 col=vec4(vCol.rgb*mix(vec3(1.),fb.rgb,0.5)*(0.5+fb.r), 1.);",
    " float a=fb.a*vCol.a; if(uHas<0) a=fb.r*vCol.a;"
  ].join("\n") + FS_TAIL;

  function makeMaterial(m, req) {
    var t = T(), P = m.scalar || {}, V = m.vector || {}, tx = m._t || {};
    var root = m.root || "", kind = "generic", blank = null;
    function white() { return blank || (blank = new t.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)); if (blank) blank.needsUpdate = true; }
    var tA, tB, tC, tD, has = 0, frag = FS_GENERIC, scroll = [0, 0], lay = [];
    if (m.decal && V.DecalColorA) {
      kind = "decal"; frag = FS_DECAL; tA = tx.TextureB; tB = tx.TextureB_B || tx.TextureA;
    } else if (/molotov_flame$/i.test(root) || /molotov_flame/i.test(m.name)) {
      kind = "flame"; frag = FS_FLAME; tA = tx.TextureA; tB = tx.TextureB; tC = tx.FlameHighlight;
    } else if (tx.FB) {
      kind = "flip"; frag = FS_FLIP; tA = tx.FB; has = /Fst|ring|anim/i.test(m.name) ? 0 : 0;
    } else if (!tx.Emissive_Base && !tx.Alpha_Base && (tx.TextureA || tx.TextureB) && !tx.Texture) {
      kind = "layers"; frag = FS_LAYERS;
      var ls = ["A", "B", "C", "E"].filter(function (L) { return tx["Texture" + L]; });
      tA = tx["Texture" + ls[0]]; tB = ls[1] && tx["Texture" + ls[1]]; tC = ls[2] && tx["Texture" + ls[2]]; has = Math.min(ls.length - 1, 2); lay = ls;
    } else if (!Object.keys(tx).length) {
      kind = "radial"; frag = FS_RADIAL;
    } else if (!tx.Emissive_Base && !tx.Alpha_Base && (tx.Texture || tx.SpriteSheet)) {
      kind = "sprite"; frag = FS_SPRITE; tA = tx.Texture || tx.SpriteSheet;
    } else if (tx.Emissive_Base || tx.Alpha_Base) {
      tA = tx.Emissive_Base; tB = tx.Alpha_Base; tC = tx.Alpha_Layer1_Base; tD = tx.DistortUV_Base;
      has = tD ? (tC ? 2 : 1) : (tC ? 2 : 0); if (tC && !tD) has = 2;
    } else {
      var imp = Object.keys(tx).map(function (k) { return tx[k]; }); tA = imp[0]; tB = imp[1] || imp[0]; tC = imp[2];
      has = 0;
    }
    var add = /Additive/i.test(m.blend || "") ? 1 : 0;
    var U = {
      tA: { value: tA || white() }, tB: { value: tB || tA || white() }, tC: { value: tC || white() }, tD: { value: tD || white() }, tE: { value: white() },
      uP: { value: new t.Vector4(0, 0, P.DistortUV_MasterMultiply || 0, P.DistortUV_ScrollV || 0) },
      uQ: { value: new t.Vector4(P.Alpha_Layer1_ScaleU || 1, P.Alpha_Layer1_ScaleV || 1, P.Alpha_Layer1_ScrollU || 0, P.Alpha_Layer1_ScrollV || 0) },
      uT: { value: 0 }, uExp: { value: EXPOSURE }, uHas: { value: has }, uAdd: { value: add },
      uCA: { value: new t.Vector3().fromArray((V.DecalColorA || [1, 1, 1]).slice(0, 3)) }, uCB: { value: new t.Vector3().fromArray((V.DecalColorB || [1, 1, 1]).slice(0, 3)) }, uCC: { value: new t.Vector3().fromArray((V.DecalColorC || [1, 1, 1]).slice(0, 3)) },
      uMode: { value: 0 }, uSub: { value: new t.Vector2(req.subH || 1, req.subV || 1) }, uPivot: { value: new t.Vector2(0, 0) }
    };
    function lv(L) { var u = P["Texture" + L + "Utile"], v = P["Texture" + L + "Vtile"]; return new t.Vector4(u > 0 ? u : 1, v > 0 ? v : 1, P["Texture" + L + "UScoll"] || 0, P["Texture" + L + "VScoll"] || 0); }
    function pw(L) { var x = P["Texture" + L + "Pwr"]; return x > 0 ? x : 1; }
    U.uL0 = { value: lv(lay[0] || "A") }; U.uL1 = { value: lv(lay[1] || "B") }; U.uL2 = { value: lv(lay[2] || "C") };
    U.uW = { value: new t.Vector4(kind === "radial" ? (P.Density || 1) : pw(lay[0] || "A"), kind === "radial" ? (P.Radius || 1) : pw(lay[1] || "B"), pw(lay[2] || "C"), P["Texture" + (lay[0] || "A") + "Multiply"] > 0 ? P["Texture" + (lay[0] || "A") + "Multiply"] : 1) };
    function hdr(c) { c = (c || [1, 1, 1]).slice(0, 3); var mx = Math.max(c[0], c[1], c[2], 1e-3); var k = mx > 1 ? Math.min(mx, 3) / mx : 1; return new t.Vector3(c[0] * k, c[1] * k, c[2] * k); }
    U.uK0 = { value: hdr(V.ColorA || V.Color) }; U.uK1 = { value: hdr(V.ColorB || V.Color2) }; U.uHasK = { value: (V.ColorA || V.Color) ? 1 : 0 };
    var mat = new t.ShaderMaterial({ uniforms: U, vertexShader: req.meshGeo ? VS_MESH : VS, fragmentShader: frag, transparent: true, depthWrite: false, side: t.DoubleSide,
      blending: add ? t.AdditiveBlending : t.NormalBlending });
    mat.userData.kind = kind;
    return mat;
  }

  // ---- instance ----
  function mkEmitter(inst, def, E) {
    var t = T(), cap = 96, burstN = 0, i;
    (E.spawn.burst || []).forEach(function (b) { burstN += Math.max(b.c, 1) * 1.6; });
    var maxLife = E.life ? Math.max.apply(null, E.life.v) : 2;
    var rate = E.spawn.rate && E.spawn.rate.v[0] || 0;
    var nO = inst.origins.length;
    cap = Math.min(1600, Math.max(32, (Math.ceil(burstN + rate * Math.max(1, maxLife) * 1.3) + 4) * nO));
    var geo = new t.InstancedBufferGeometry(), mg = E.mesh && E.mesh.geo;
    var pl = mg || new t.PlaneGeometry(1, 1); geo.index = pl.index; geo.setAttribute("position", pl.attributes.position); if (mg && mg.attributes.uv) geo.setAttribute("uv", mg.attributes.uv);
    function attr(n, size) { var a = new t.InstancedBufferAttribute(new Float32Array(cap * size), size); a.setUsage(t.DynamicDrawUsage); geo.setAttribute(n, a); return a; }
    var em = { E: E, def: def, cap: cap, ps: [], dur: E.req.dur || 1, delay: E.req.delay || 0, subs: inst.origins.map(function (o) { return { o: o, t: 0, loop: 0, acc: 0, burstDone: {}, done: false, jit: 0 }; }),
      a: { pos: attr("iPos", 3), size: attr("iSize", 2), rot: attr("iRot", 1), col: attr("iCol", 4), fr: attr("iFr", 4), dyn: attr("iDyn", 4), dir: attr("iDir", 3), sz3: mg ? attr("iSz3", 3) : null } };
    geo.instanceCount = 0; geo.boundingSphere = new t.Sphere(new t.Vector3(), 1e5);
    var m = def.materials[E.mat], mat = makeMaterial(m, Object.assign({}, E.req, { meshGeo: !!mg }));
    if (mg) { mat.side = t.DoubleSide; mat.depthWrite = false; }
    var al = E.req.align, ax = E.axisLock || "";
    var mode = m.decal ? 3 : (al === "PSA_Velocity" ? 1 : (/EPAL_Z|EPAL_NEGATIVE_Z/.test(ax) ? 2 : 0));
    mat.uniforms.uMode.value = mode; if (E.pivot) mat.uniforms.uPivot.value.set(E.pivot[0], E.pivot[1]);
    em.isMesh = !!mg; em.mat = mat; em.mode = mode; em.sq = al === "PSA_Square";
    em.mesh = new t.Mesh(geo, mat); em.mesh.frustumCulled = false; em.mesh.renderOrder = 20 + (m.sortOffset ? -m.sortOffset : 0);
    em.sq0 = 0; em.names = (E.dyn || []).map(function (d) { return d.name; });
    em.rnd = inst.rnd;
    return em;
  }
  function rngMaker(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function spawnParticle(inst, em, u, sub) {
    if (em.ps.length >= em.cap) return;
    var E = em.E, r = em.rnd, o3 = [0, 0, 0], p = { age: 0 };
    p.life = Math.max(0.05, v1(E.life, u, 1, r));
    var sz = E.size ? val(E.size, u, [0, 0, 0], r) : [100, 100, 100]; p.sx = sz[0]; p.sy = sz[1]; p.sz = sz[2];
    p.col = E.color ? val(E.color, u, [1, 1, 1], r) : [1, 1, 1]; p.al = v1(E.alpha, u, 1, r);
    var lx = 0, ly = 0, lz = 0, vx = 0, vy = 0, vz = 0;
    (E.loc || []).forEach(function (d) { val(d, u, o3, r); lx += o3[0]; ly += o3[1]; lz += o3[2]; });
    (E.cyl || []).forEach(function (c) {
      var R = v1(c.r, u, 0, r), H = v1(c.h, u, 0, r), a = r() * Math.PI * 2, rr = c.surf ? R : R * Math.sqrt(r());
      var cx = Math.cos(a) * rr, cy = Math.sin(a) * rr, hz = (r() - 0.5) * H; if (c.loc) { val(c.loc, u, o3, r); cx += o3[0]; cy += o3[1]; hz += o3[2]; }
      lx += cx; ly += cy; lz += hz;
      if (c.vel || c.radial) { var vs = v1(c.vs, u, 1, r), l = Math.hypot(cx, cy) || 1; vx += cx / l * vs * R; vy += cy / l * vs * R; }
    });
    (E.sph || []).forEach(function (c) {
      var R = v1(c.r, u, 0, r), dx = r() * 2 - 1, dy = r() * 2 - 1, dz = r() * 2 - 1, l = Math.hypot(dx, dy, dz) || 1, rr = c.surf ? R : R * Math.cbrt(r());
      var sx = dx / l * rr, sy = dy / l * rr, sz = dz / l * rr; if (c.loc) { val(c.loc, u, o3, r); sx += o3[0]; sy += o3[1]; sz += o3[2]; }
      lx += sx; ly += sy; lz += sz; if (c.vel) { var vs = v1(c.vs, u, 1, r); vx += dx / l * vs * 100; vy += dy / l * vs * 100; vz += dz / l * vs * 100; }
    });
    (E.vel || []).forEach(function (d) {
      if (d.v) { val(d.v, u, o3, r); vx += o3[0]; vy += o3[1]; vz += o3[2]; }
      var rad = v1(d.r, u, 0, r); if (rad) { var a = r() * Math.PI * 2; vx += Math.cos(a) * rad; vy += Math.sin(a) * rad; }
    });
    p.x = lx + sub.o[0]; p.y = ly + sub.o[1]; p.z = lz; p.vx = vx; p.vy = vy; p.vz = vz;
    p.rot = E.rot ? v1(E.rot, u, 0, r) * Math.PI * 2 : 0; p.rr = E.rotRate ? v1(E.rotRate, u, 0, r) * Math.PI * 2 : 0;
    p.fr = r(); p.sd = r();
    p.spawnDyn = (E.dyn || []).map(function (d) { return d.spawn ? v1(d.v, 0, 0, r) : null; });
    p.sb = sub; em.ps.push(p);
  }

  function stepEmitter(inst, em, dt) {
    var E = em.E, R = E.req, i, p;
    // emitter clock per origin: delay, duration, loops
    em.subs.forEach(function (sb) {
      if (inst.stopped) sb.done = true;
      if (sb.done) return;
      sb.t += dt;
      if (sb.t < em.delay) return;
      var u = Math.min(1, (sb.t - em.delay) / Math.max(em.dur, 1e-3)), i;
      var rate = (E.spawn.rate ? v1(E.spawn.rate, u, 0, em.rnd) : 0) * (E.spawn.rateScale ? v1(E.spawn.rateScale, u, 1, em.rnd) : 1);
      sb.acc += rate * dt; while (sb.acc >= 1) { spawnParticle(inst, em, u, sb); sb.acc--; }
      (E.spawn.burst || []).forEach(function (b, bi) {
        var key = sb.loop + ":" + bi;
        if (!sb.burstDone[key] && u >= b.t - 1e-6) {
          sb.burstDone[key] = 1; var n = b.c; if (b.cl >= 0) n = Math.round(b.cl + (b.c - b.cl) * em.rnd());
          var sc = E.spawn.burstScale ? v1(E.spawn.burstScale, u, 1, em.rnd) : 1; n = Math.round(n * sc);
          for (i = 0; i < n; i++) spawnParticle(inst, em, u, sb);
        }
      });
      if (sb.t - em.delay >= em.dur) { sb.loop++; if (R.loops > 0 && sb.loop >= R.loops) sb.done = true; else { sb.t = em.delay; sb.burstDone = {}; } }
    });
    // particles
    var K1 = em.def.materials[E.mat] || {}, ps = em.ps, out = [];
    var tmp = [0, 0, 0], tmp2 = [0, 0, 0], aa = em.a, n = 0;
    var grav = [0, 0, 0];
    (E.acc || []).forEach(function (d) { val(d.a, 0, tmp, em.rnd); grav[0] += tmp[0]; grav[1] += tmp[1]; grav[2] += tmp[2]; });
    var drag = E.drag ? v1(E.drag, 0, 0, em.rnd) : 0;
    var ox = inst.pos.x, oy = inst.pos.y, oz = inst.pos.z, sc = inst.scale;
    var camp = (typeof camera !== "undefined" && camera) ? camera.position : { x: 0, y: 0, z: 0 };
    for (i = 0; i < ps.length; i++) {
      p = ps[i]; p.age += dt; if (p.age >= p.life) { ps.splice(i, 1); i--; continue; }
      var l = p.age / p.life;
      p.vx += grav[0] * dt; p.vy += grav[1] * dt; p.vz += grav[2] * dt;
      if (drag) { var dk = Math.exp(-drag * dt); p.vx *= dk; p.vy *= dk; p.vz *= dk; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.rr * dt;
      var s = [1, 1, 1], q, k;
      (E.scaleLife || []).forEach(function (d) { val(d, l, tmp2, em.rnd); s[0] *= tmp2[0]; s[1] *= tmp2[1]; s[2] *= tmp2[2]; });
      (E.sizeScale || []).forEach(function (d) { val(d, l, tmp2, em.rnd); s[0] *= tmp2[0]; s[1] *= tmp2[1]; s[2] *= tmp2[2]; });
      var cr = p.col[0], cg = p.col[1], cb = p.col[2], ca = p.al;
      (E.colorScale || []).forEach(function (cs) {
        var tt = cs.em ? Math.min(1, Math.max(0, (p.sb.t - em.delay) / Math.max(em.dur, 1e-3))) : l;
        if (cs.rgb) { val(cs.rgb, tt, tmp2, em.rnd); cr *= tmp2[0]; cg *= tmp2[1]; cb *= tmp2[2]; }
        if (cs.a) ca *= v1(cs.a, tt, 1, em.rnd);
      });
      if (E.colorLife) { if (E.colorLife.rgb) { val(E.colorLife.rgb, l, tmp2, em.rnd); cr *= tmp2[0]; cg *= tmp2[1]; cb *= tmp2[2]; } if (E.colorLife.a) ca *= v1(E.colorLife.a, l, 1, em.rnd); }
      var f0 = 0, f1 = 0, bl = 0, sub = E.subUV ? v1(E.subUV, l, 0, em.rnd) : 0, nf = (R.subH || 1) * (R.subV || 1);
      if (nf > 1) { if (!E.subUV) sub = (R.interp === "PSUV_Random" || R.interp === "PSUV_RandomBlend") ? Math.floor(p.fr * nf) : (R.interp === "PSUV_None" ? 0 : l * nf); f0 = Math.min(nf - 1, Math.floor(sub)); f1 = Math.min(nf - 1, f0 + 1); bl = /Blend/.test(R.interp || "") || R.interp === "PSUV_Linear" ? sub - Math.floor(sub) : 0; }
      var wx = ox + p.x * K * sc, wy = oy + p.z * K * sc, wz = oz - p.y * K * sc;
      var w = p.sx * s[0] * K * sc, h = (em.sq ? p.sx : p.sy) * s[1] * K * sc;
      if (em.mode === 3) { w = p.sy * s[1] * K * sc; h = p.sz * s[2] * K * sc; }
      aa.pos.array[n * 3] = wx; aa.pos.array[n * 3 + 1] = wy; aa.pos.array[n * 3 + 2] = wz;
      if (em.isMesh) { aa.sz3.array[n * 3] = p.sx * s[0] * sc; aa.sz3.array[n * 3 + 1] = p.sz * s[2] * sc; aa.sz3.array[n * 3 + 2] = p.sy * s[1] * sc; }
      aa.size.array[n * 2] = w; aa.size.array[n * 2 + 1] = h; aa.rot.array[n] = p.rot;
      aa.col.array[n * 4] = cr; aa.col.array[n * 4 + 1] = cg; aa.col.array[n * 4 + 2] = cb; aa.col.array[n * 4 + 3] = ca;
      aa.fr.array[n * 4] = f0; aa.fr.array[n * 4 + 1] = f1; aa.fr.array[n * 4 + 2] = bl; aa.fr.array[n * 4 + 3] = l;
      var dy = aa.dyn.array; dy[n * 4] = dy[n * 4 + 1] = dy[n * 4 + 2] = dy[n * 4 + 3] = 0;
      (E.dyn || []).forEach(function (d, di) { var slot = di; if (slot > 3) return; var vv = p.spawnDyn[di] != null ? p.spawnDyn[di] : v1(d.v, d.em ? Math.min(1, (p.sb.t - em.delay) / Math.max(em.dur, 1e-3)) : l, 0, em.rnd); dy[n * 4 + slot] = vv; });
      aa.dir.array[n * 3] = p.vx * K; aa.dir.array[n * 3 + 1] = p.vz * K; aa.dir.array[n * 3 + 2] = -p.vy * K;
      n++;
    }
    for (k in aa) if (aa[k]) aa[k].needsUpdate = true;
    em.mesh.geometry.instanceCount = n; stats.particles += n;
    em.mat.uniforms.uT.value = inst.age;
    return n;
  }


  // ---- smoke domes: VALORANT smokes are not particles. They are two concentric spheres, an outer translucent one and an inner
  // solid one, each wearing a scrolling noise texture (plus an inverted-fresnel rim), growing out fast and dissolving at the end.
  var domes = [], domeGeo = null;
  var VS_DOME = "varying vec3 vN; varying vec3 vO; varying vec3 vW; varying vec3 vV;\nvoid main(){ vO = normalize(position); vN = normalize(normalMatrix*normal); vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; vec4 mv = viewMatrix*wp; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }";
  var FS_DOME = "precision highp float; varying vec3 vN; varying vec3 vO; varying vec3 vW; varying vec3 vV;\n" +
    "uniform float uT, uFade, uDis, uSpd, uScale, uAlpha, uRim, uGround, uSolid, uStr, uBands; uniform vec3 uCol, uCol2;\n" +
    "float h3(vec3 p){ p = fract(p*0.3183099+vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }\n" +
    "float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);\n" +
    "  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y), mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }\n" +
    "float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a*vn(p); p = p*2.03+vec3(1.7,9.2,3.1); a *= 0.5; } return s; }\n" +
    "void main(){ if (vW.y < uGround) discard;\n" +
    "  float c = cos(uT*uSpd), sn = sin(uT*uSpd); vec3 d = vec3(vO.x*c - vO.z*sn, vO.y + uT*uSpd*0.35, vO.x*sn + vO.z*c);\n" +
    "  vec3 q = d*uScale; q.y *= uStr; float n = fbm(q); float n2 = fbm(q*1.9 + 7.0);\n" +
    "  float m = clamp((n*0.7 + n2*0.5 - 0.35)*1.7, 0.0, 1.0);\n" +
    "  float thr = uDis; float a = smoothstep(thr, thr + 0.25, m + 0.35*(1.0 - thr));\n" +
    "  vec3 nn = normalize(vN); float fr = pow(1.0 - abs(dot(nn, normalize(vV))), 2.2);\n" +
    "  vec3 col = mix(uCol2, uCol, smoothstep(0.15, 0.85, m)); col += uCol*fr*uRim;\n" +
    "  if (uBands > 0.0){ float bd = sin(d.y*uBands*3.14159 + (n - 0.5)*5.0 + d.x*1.5); col = mix(uCol, uCol2, smoothstep(-0.1, 0.1, bd)) * (0.9 + 0.1*m) + uCol*fr*uRim; m = 1.0; }\n" +
    "\n" +
    "  float al = mix(uAlpha*(0.55 + 0.45*m), 1.0, uSolid) * a * uFade; if (al < 0.01) discard;\n" +
    "  gl_FragColor = vec4(col, al); }";
  function smoke(pos, o) {
    o = o || {}; if (!enabled || typeof scene === "undefined" || !scene) return null;
    var t = T(); if (!domeGeo) domeGeo = new t.SphereGeometry(1, 40, 28);
    var R = o.r || 4, life = o.life || 8, col = o.color || [0.62, 0.6, 0.58], d = { age: 0, life: life, R: R, ms: [], root: new t.Group(), grow: o.grow || 0.55 };
    d.root.position.set(pos.x, pos.y + R * (o.lift != null ? o.lift : 0.55), pos.z);
    var cols = function (k) { return new t.Color(col[0] * k, col[1] * k, col[2] * k); };
    [{ k: 1.0, sc: 1.0, spd: 0.30, scale: 2.2, alpha: o.alpha != null ? o.alpha : 0.78, rim: o.rim != null ? o.rim : 0.5, solid: 0 }, { k: 0.8, sc: 0.975, spd: 0.17, scale: 1.4, alpha: o.alpha != null ? Math.min(1, o.alpha * 1.4) : 1.0, rim: 0.0, solid: o.solid != null ? o.solid : 1 }].forEach(function (L) {
      var m = new t.ShaderMaterial({ vertexShader: VS_DOME, fragmentShader: FS_DOME, transparent: true, depthWrite: !!L.solid, side: t.FrontSide,
        uniforms: { uT: { value: 0 }, uFade: { value: 0 }, uDis: { value: 0 }, uSpd: { value: L.spd }, uScale: { value: L.scale }, uAlpha: { value: L.alpha }, uRim: { value: L.rim }, uGround: { value: pos.y + 0.02 }, uSolid: { value: L.solid }, uStr: { value: o.stretch || 1 }, uBands: { value: o.bands || 0 }, uCol: { value: cols(L.k) }, uCol2: { value: o.color2 ? new t.Color(o.color2[0], o.color2[1], o.color2[2]) : cols(L.k * 0.32) } } });
      var mesh = new t.Mesh(domeGeo, m); mesh.userData.sc = L.sc; mesh.renderOrder = L.solid ? 1 : 2; mesh.frustumCulled = false; d.root.add(mesh); d.ms.push(mesh);
    });
    scene.add(d.root); domes.push(d); return d;
  }
  function stepDomes(dt) {
    for (var i = domes.length - 1; i >= 0; i--) {
      var d = domes[i]; d.age += dt; var g = Math.min(1, d.age / d.grow), e = 1 - Math.pow(1 - g, 3), out = Math.max(0, (d.age - (d.life - 1.6)) / 1.6);
      var inside = false; try { if (typeof camera !== "undefined" && camera) { var cp = camera.position, rp = d.root.position; inside = Math.hypot(cp.x - rp.x, cp.y - rp.y, cp.z - rp.z) < d.R * 1.02; } } catch (e) {}
      var sd = inside ? T().BackSide : T().FrontSide;
      d.ms.forEach(function (m) { if (m.material.side !== sd) { m.material.side = sd; m.material.needsUpdate = true; } var u = m.material.uniforms; m.scale.setScalar(Math.max(0.001, d.R * m.userData.sc * (0.2 + 0.8 * e) * (1 - 0.06 * out))); u.uT.value = d.age; u.uFade.value = Math.min(1, d.age / 0.12) * (1 - out * out); u.uDis.value = out * 0.7; });
      if (d.age >= d.life) { try { scene.remove(d.root); d.ms.forEach(function (m) { m.material.dispose(); }); } catch (e) {} domes.splice(i, 1); }
    }
  }
  var SMOKES = { jfxCbCloud: { color: [0.74, 0.88, 1.0], alpha: 0.32, solid: 0.0, rim: 0.9, r: 4 }, b12SkySmoke: { color: [0.80, 0.58, 0.40], stretch: 3.2, rim: 0.2 }, vpxPoisonCloud: { color: [0.32, 1.0, 0.10], rim: 0.9 }, omxCoverDome: { color: [0.24, 0.18, 0.60], stretch: 3.0, rim: 0.3 }, asxNebulaSmoke: { color: [0.55, 0.4, 0.95], alpha: 0.6, solid: 0.4 }, cvxRuseAt: { color: [0.55, 0.32, 0.92], color2: [0.95, 0.93, 1.0], bands: 4, alpha: 0.95, solid: 0.75, rim: 0.3, r: 4 } };


  // ---- walls: a tall translucent slab with scrolling noise, a ragged/spiky top, a hot base and optional facets or stars ----
  var walls = [], wallGeo = null;
  var VS_WALL = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  var FS_WALL = "precision highp float; varying vec2 vUv; uniform float uT, uFade, uGrow, uLen, uH, uAlpha, uSpike, uFacet, uStars; uniform vec3 uCol, uCol2;\n" +
    "float h3(vec3 p){ p = fract(p*0.3183099+vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }\n" +
    "float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);\n" +
    "  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y), mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }\n" +
    "float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03+vec3(1.7,9.2,3.1); a *= 0.5; } return s; }\n" +
    "void main(){ float v = vUv.y / max(uGrow, 0.02); if (v > 1.0) discard; vec2 w = vec2(vUv.x*uLen, vUv.y*uH);\n" +
    "  float n = fbm(vec3(w.x*0.35 + uT*0.25, w.y*0.3 - uT*0.55, uT*0.15)); float n2 = fbm(vec3(w.x*0.8 - uT*0.4, w.y*0.6 - uT*0.9, 3.0));\n" +
    "  float m = clamp(n*0.75 + n2*0.4, 0.0, 1.0);\n" +
    "  float top = 1.0 - uSpike*(0.10 + 0.35*vn(vec3(w.x*1.3, uT*0.8, 1.0))); float a = 1.0 - smoothstep(top - 0.05, top, v);\n" +
    "  vec3 col = mix(uCol2, uCol, smoothstep(0.15, 0.8, m)); col = mix(col, uCol2*1.3, smoothstep(0.35, 0.0, v)*0.8);\n" +
    "  float edge = smoothstep(top - 0.2, top, v); col += uCol*edge*0.6; float alpha = uAlpha*(0.55 + 0.45*m);\n" +
    "  if (uFacet > 0.0){ vec2 g = w*vec2(0.55, 0.55); vec2 id = floor(g + vec2(0.0, floor(g.x)*0.5)); float r = h3(vec3(id, 2.0)); col *= 0.78 + 0.4*r; vec2 f = abs(fract(g)-0.5); float ln = smoothstep(0.47, 0.5, max(f.x, f.y)); col += vec3(0.7,1.0,0.95)*ln*0.5; alpha = max(alpha*(0.7+0.3*r), ln*0.4); }\n" +
    "  if (uStars > 0.0){ vec2 sw = w*2.2; vec2 cc = fract(sw) - 0.5; float st = step(0.93, h3(vec3(floor(sw), floor(uT*1.5)))) * smoothstep(0.14, 0.02, length(cc)); col += vec3(1.0)*st; alpha = max(alpha, st); }\n" +
    "  float bf = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x); alpha *= a * uFade * bf; if (alpha < 0.01) discard; gl_FragColor = vec4(col, alpha); }";
  function wall(pos, yawLen, o) {
    o = o || {}; if (!enabled || typeof scene === "undefined" || !scene) return null;
    var t = T(); if (!wallGeo) wallGeo = new t.PlaneGeometry(1, 1);
    var L = o.len || 8, H = o.h || 3.5, col = o.color || [0.3, 0.9, 0.6], col2 = o.color2 || col.map(function (x) { return x * 0.45; });
    var m = new t.ShaderMaterial({ vertexShader: VS_WALL, fragmentShader: FS_WALL, transparent: true, depthWrite: false, side: t.DoubleSide,
      uniforms: { uT: { value: 0 }, uFade: { value: 0 }, uGrow: { value: 0.01 }, uLen: { value: L }, uH: { value: H }, uAlpha: { value: o.alpha != null ? o.alpha : 0.8 }, uSpike: { value: o.spike || 0 }, uFacet: { value: o.facets || 0 }, uStars: { value: o.stars || 0 },
        uCol: { value: new t.Color(col[0], col[1], col[2]) }, uCol2: { value: new t.Color(col2[0], col2[1], col2[2]) } } });
    var mesh = new t.Mesh(wallGeo, m); mesh.scale.set(L, H, 1); mesh.rotation.y = yawLen; mesh.position.set(pos.x, pos.y + H / 2, pos.z); mesh.frustumCulled = false; mesh.renderOrder = 3;
    scene.add(mesh); var d = { mesh: mesh, age: 0, life: o.life || 8 }; walls.push(d); return d;
  }
  function stepWalls(dt) {
    for (var i = walls.length - 1; i >= 0; i--) {
      var d = walls[i]; d.age += dt; var u = d.mesh.material.uniforms, g = Math.min(1, d.age / 0.45), out = Math.max(0, (d.age - (d.life - 0.9)) / 0.9);
      u.uT.value = d.age; u.uGrow.value = Math.max(0.02, 1 - Math.pow(1 - g, 3)); u.uFade.value = Math.min(1, d.age / 0.1) * (1 - out);
      if (d.age >= d.life) { try { scene.remove(d.mesh); d.mesh.material.dispose(); } catch (e) {} walls.splice(i, 1); }
    }
  }
  // fn -> how its arguments describe the wall. mode "fwd": runs away from p along the facing for len (start m in); "ctr": centred on p along the facing's right hand
  var WALLS = {
    sgxBarrierWall: { mode: "ctr", yaw: 1, len: 10, h: 3.4, color: [0.18, 0.85, 0.72], color2: [0.08, 0.45, 0.62], alpha: 0.8, facets: 1, life: 14 },
    a18ToxWall: { mode: "fwd", yaw: 1, lenArg: 2, start: 3.6, h: 4, color: [0.3, 1.0, 0.14], color2: [0.08, 0.55, 0.1], alpha: 0.92, spike: 1, life: 8 },
    asxCosmicDivide: { mode: "ctr", yaw: 1, halfArg: 2, h: 9, color: [0.62, 0.22, 0.92], color2: [0.32, 0.1, 0.62], alpha: 0.72, stars: 1, lifeArg: 3, life: 20 },
    phxBlaze: { mode: "dir", dirArg: 1, lenArg: 2, h: 3.6, color: [1.0, 0.42, 0.3], color2: [1.0, 0.78, 0.22], alpha: 0.78, spike: 1, life: 8 },
    neoxFastLane: { mode: "fwd", yaw: 1, len: 20, start: 0, sep: 2.4, h: 3.4, color: [0.1, 0.6, 1.0], color2: [0.7, 0.95, 0.2], alpha: 0.8, lifeArg: 2, life: 8 }
  };
  function playWall(fnName, a, pos) {
    var W = WALLS[fnName]; if (!W) return;
    if (W.mode === "dir") { var dv = a[W.dirArg], dl = +a[W.lenArg]; if (!dv || !(dl > 1 && dl < 60)) return; var dn = Math.hypot(dv.x, dv.z) || 1; wall({ x: pos.x + dv.x / dn * dl / 2, y: pos.y, z: pos.z + dv.z / dn * dl / 2 }, Math.atan2(-dv.z, dv.x), (function () { var q = {}, kk; for (kk in W) q[kk] = W[kk]; q.len = dl; return q; })()); return; }
    var yaw = +a[W.yaw] || 0, len = W.lenArg != null ? +a[W.lenArg] : (W.halfArg != null ? 2 * (+a[W.halfArg]) : W.len); if (!(len > 1 && len < 120)) len = W.len || 10;
    var life = W.lifeArg != null ? +a[W.lifeArg] : 0; life = life > 1 && life < 60 ? life : W.life;
    var fx_ = -Math.sin(yaw), fz_ = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), o = {}, k;
    for (k in W) o[k] = W[k]; o.len = len; o.life = life;
    var sides = W.sep ? [-W.sep / 2, W.sep / 2] : [0];
    sides.forEach(function (sd) {
      var cx = pos.x + rx * sd, cz = pos.z + rz * sd;
      if (W.mode === "fwd") { var c = (W.start || 0) + len / 2; wall({ x: cx + fx_ * c, y: pos.y, z: cz + fz_ * c }, yaw + Math.PI / 2, o); }
      else wall({ x: cx, y: pos.y, z: cz }, yaw, o);
    });
  }


  // ---- zones: a swirling disc on the ground (gravity well, acid pool, fire patch, seize pool) ----
  var zones = [], zoneGeo = null;
  var VS_ZONE = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  var FS_ZONE = "precision highp float; varying vec2 vUv; uniform float uT, uFade, uGrow, uSwirl, uAlpha, uRim; uniform vec3 uCol, uCol2;\n" +
    "float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\n" +
    "float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }\n" +
    "float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.07+vec2(3.1,1.7); a *= 0.5; } return s; }\n" +
    "void main(){ vec2 q = (vUv - 0.5)*2.0; float r = length(q) / max(uGrow, 0.02); if (r > 1.0) discard;\n" +
    "  float ang = atan(q.y, q.x); float sw = uSwirl*(1.2 - r)*uT*0.9;\n" +
    "  vec2 rq = vec2(cos(sw)*q.x - sin(sw)*q.y, sin(sw)*q.x + cos(sw)*q.y);\n" +
    "  float n = fbm(rq*3.0 + uT*0.25) , n2 = fbm(rq*6.0 - uT*0.4 + 4.0); float m = clamp(n*0.8 + n2*0.5 - 0.1, 0.0, 1.0);\n" +
    "  float band = 0.5 + 0.5*sin(ang*3.0 + r*9.0 - uT*2.0*uSwirl + n*3.0);\n" +
    "  vec3 col = mix(uCol2, uCol, smoothstep(0.2, 0.8, mix(m, band, 0.35*abs(uSwirl)))); float rim = smoothstep(0.86, 0.95, r)*(1.0 - smoothstep(0.97, 1.0, r));\n" +
    "  col += uCol*rim*uRim; float alpha = uAlpha*(0.6 + 0.4*m)*(1.0 - smoothstep(0.93, 1.0, r)) + rim*0.8; alpha *= uFade; if (alpha < 0.01) discard; gl_FragColor = vec4(col, alpha); }";
  function zone(pos, o) {
    o = o || {}; if (!enabled || typeof scene === "undefined" || !scene) return null;
    var t = T(); if (!zoneGeo) { zoneGeo = new t.PlaneGeometry(1, 1); zoneGeo.rotateX(-Math.PI / 2); }
    var R = o.r || 4, col = o.color || [0.6, 0.3, 0.9], col2 = o.color2 || col.map(function (x) { return x * 0.35; });
    var m = new t.ShaderMaterial({ vertexShader: VS_ZONE, fragmentShader: FS_ZONE, transparent: true, depthWrite: false, side: t.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uT: { value: 0 }, uFade: { value: 0 }, uGrow: { value: 0.02 }, uSwirl: { value: o.swirl != null ? o.swirl : 1 }, uAlpha: { value: o.alpha != null ? o.alpha : 0.8 }, uRim: { value: o.rim != null ? o.rim : 0.8 },
        uCol: { value: new t.Color(col[0], col[1], col[2]) }, uCol2: { value: new t.Color(col2[0], col2[1], col2[2]) } } });
    var mesh = new t.Mesh(zoneGeo, m); mesh.scale.set(R * 2, 1, R * 2); mesh.position.set(pos.x, pos.y + 0.05, pos.z); mesh.frustumCulled = false; mesh.renderOrder = 1;
    scene.add(mesh); var d = { mesh: mesh, age: 0, life: o.life || 8 }; zones.push(d); return d;
  }
  function stepZones(dt) {
    for (var i = zones.length - 1; i >= 0; i--) {
      var d = zones[i]; d.age += dt; var u = d.mesh.material.uniforms, g = Math.min(1, d.age / 0.5), out = Math.max(0, (d.age - (d.life - 1)) / 1);
      u.uT.value = d.age; u.uGrow.value = Math.max(0.02, 1 - Math.pow(1 - g, 3)); u.uFade.value = Math.min(1, d.age / 0.15) * (1 - out);
      if (d.age >= d.life) { try { scene.remove(d.mesh); d.mesh.material.dispose(); } catch (e) {} zones.splice(i, 1); }
    }
  }
  var ZONES = {
    asxGravityWell: { color: [0.66, 0.28, 0.98], color2: [0.18, 0.06, 0.4], swirl: 1.4, alpha: 0.85, r: 5, life: 6 },
    a18AcidPool: { color: [0.4, 1.0, 0.16], color2: [0.1, 0.5, 0.08], swirl: 0.3, alpha: 0.85, rim: 0.6, r: 3.5, life: 8 },
    brxIncendiary: { color: [1.0, 0.5, 0.1], color2: [0.7, 0.12, 0.02], swirl: 0.5, alpha: 0.85, rim: 0.9, r: 4.5, life: 8 },
    b12Incendiary: { color: [1.0, 0.5, 0.1], color2: [0.7, 0.12, 0.02], swirl: 0.5, alpha: 0.85, rim: 0.9, r: 4.5, life: 8 },
    fdxSeizePool: { color: [0.35, 0.3, 0.95], color2: [0.05, 0.04, 0.2], swirl: 0.8, alpha: 0.9, rim: 0.6, r: 5, life: 5 },
    b12SeizePool: { color: [0.35, 0.3, 0.95], color2: [0.05, 0.04, 0.2], swirl: 0.8, alpha: 0.9, rim: 0.6, r: 5, life: 5 }
  };

  function spawn(id, pos, opts) {
    var rec = fx[id]; if (!rec || !rec.ready) return null;
    opts = opts || {};
    var t = T(), inst = { id: id, def: rec.def, pos: { x: pos.x, y: pos.y, z: pos.z }, age: 0, ems: [], root: new t.Group(), scale: opts.scale || 1, life: opts.life || 4, stopped: false,
      origins: opts.origins || [[0, 0]],
      rnd: rngMaker((Math.random() * 4294967296) | 0) };
    var anyP = rec.def.emitters.length; rec.def.emitters.forEach(function (E) { if (E.mat == null || !rec.def.materials[E.mat]) return; try { var em = mkEmitter(inst, rec.def, E); em.delay = E.req.delay || 0; inst.ems.push(em); inst.root.add(em.mesh); } catch (e) { err(e); } });
    if (typeof scene !== "undefined" && scene) scene.add(inst.root);
    live.push(inst); stats.spawns++; return inst;
  }
  function retire(inst) { try { if (inst.root.parent) inst.root.parent.remove(inst.root); inst.ems.forEach(function (em) { em.mesh.geometry.dispose(); em.mat.dispose(); }); } catch (e) {} }
  function tick(dt) {
    if (domes.length) stepDomes(Math.min(dt || 0.016, 0.1));
    if (walls.length) stepWalls(Math.min(dt || 0.016, 0.1));
    if (zones.length) stepZones(Math.min(dt || 0.016, 0.1));
    if (!live.length) return;
    var t0 = performance.now(); stats.particles = 0; dt = Math.min(dt || 0.016, 0.1);
    for (var i = live.length - 1; i >= 0; i--) {
      var inst = live[i]; inst.age += dt; if (inst.age >= inst.life) inst.stopped = true;
      var n = 0; inst.ems.forEach(function (em) { n += stepEmitter(inst, em, dt); });
      if (inst.stopped && n === 0 && inst.age > inst.life + 0.1) { retire(inst); live.splice(i, 1); }
    }
    stats.ms += performance.now() - t0;
  }
  function reset() { live.forEach(retire); live.length = 0; domes.forEach(function (d) { try { scene.remove(d.root); } catch (e) {} }); domes.length = 0; walls.forEach(function (d) { try { scene.remove(d.mesh); } catch (e) {} }); walls.length = 0; zones.forEach(function (d) { try { scene.remove(d.mesh); } catch (e) {} }); zones.length = 0; }

  // ---- recipes: which systems make up one ability effect (assets/particles/cascade/recipes.json) ----
  var recipes = null, recipesP = null;
  function loadRecipes() {
    if (recipesP) return recipesP;
    recipesP = fetch(url("assets/particles/cascade/recipes.json")).then(function (r) { return r.json(); }).then(function (j) { recipes = j; return j; })
      .catch(function (e) { recipes = {}; console.warn("[CAS] recipes: " + e.message); return recipes; });
    return recipesP;
  }
  function recipeReady(name) {
    var r = recipes && recipes[name]; if (!r) return false;
    return r.parts.every(function (pt) { return fx[pt.id] && fx[pt.id].ready; });
  }
  function loadRecipe(name) { return loadRecipes().then(function () { var r = recipes[name]; return r ? Promise.all(r.parts.map(function (pt) { return load(pt.id); })) : null; }); }
  // spawn every part of a recipe at pos; radius in metres (capped by the recipe's maxRadius cm); returns the instances
  function spawnRecipe(name, pos, o) {
    o = o || {}; var r = recipes && recipes[name]; if (!r || !recipeReady(name)) return null;
    var rad = Math.min((o.radius || r.radius || 4.75) * 100, r.maxRadius || 1e9), life = o.life || r.life || 4;
    return r.parts.map(function (pt) { return spawn(pt.id, pos, { life: life, scale: o.scale || 1, origins: gridOrigins(rad, pt.spacing) }); });
  }
  // ---- per-ability systems (assets/particles/cascade/abilities.json, built by cascade_bulk.py abilities) ----
  var abil = null, abilP = null, throttle = {};
  function loadAbilities() {
    if (abilP) return abilP;
    abilP = fetch(url("assets/particles/cascade/abilities.json")).then(function (r) { return r.json(); }).then(function (j) { abil = j; return j; })
      .catch(function (e) { abil = {}; console.warn("[CAS] abilities: " + e.message); return abil; });
    return abilP;
  }
  function playAbility(agent, slot, pos, o) {
    o = o || {}; if (!abil) { loadAbilities().then(function () { playAbility(agent, slot, pos, o); }); return null; }
    var A = abil[agent] && abil[agent][slot]; if (!A || A.mode === "off") return null;
    var key = agent + slot + (o.tag || ""), now = (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (throttle[key] && now - throttle[key] < (o.gap || 350)) return null; throttle[key] = now;
    var role = o.role || "world", parts = A.parts.filter(function (pt) { return pt.role === role && !/ScreenOverlay/i.test(pt.id); }), out = [];
    var t0 = now, life = o.life || 5;
    parts.forEach(function (pt) {
      var id = "sys/" + pt.id, go = function (rem) { var i = spawn(id, pos, { life: rem, scale: (o.scale || 1) * (pt.scale || 1) }); if (i) out.push(i); };
      if (fx[id] && fx[id].ready) go(life);
      else load(id).then(function () { var late = (performance.now() - t0) / 1000; if (late < 40 && fx[id] && fx[id].ready) go(Math.max(0.5, life - Math.min(late, life - 0.5))); });   // first cast: play when the files arrive (cached afterwards)
    });
    return out;
  }
  function preloadAgent(agent) {
    loadAbilities().then(function () { var d = abil[agent]; if (!d) return; Object.keys(d).forEach(function (sl) { if (d[sl].mode === "off") return; d[sl].parts.forEach(function (pt) { if (pt.role === "world") load("sys/" + pt.id); }); }); });
  }
  // wrap an ability effect function: run it, then also play the ability's systems at the position taken from its arguments
  function A_SMOKE() { return true; }
  function wireFx(agent, slot, fnName, get, set, sp) {
    if (!enabled) return false;
    var fn = get(); if (typeof fn !== "function" || fn.__cas) return false;
    var w = function () {
      var A = abil && abil[agent] && abil[agent][slot], own = !!(SMOKES[fnName] || WALLS[fnName] || ZONES[fnName]);
      var hide = hideOld && (own || (A && A.mode !== "off")), got = null, sa = null, pe = null, pool = null;
      if (hide && typeof scene !== "undefined" && scene) {
        got = []; sa = scene.add; scene.add = function () { for (var i = 0; i < arguments.length; i++) got.push(arguments[i]); return sa.apply(this, arguments); };
        try { pool = (typeof P2G !== "undefined" && P2G) || null; if (pool && typeof pool.emit === "function") { pe = pool.emit; pool.emit = function () {}; } } catch (e) { pool = null; }
      }
      var r;
      try { r = fn.apply(this, arguments); }
      finally { if (got) { scene.add = sa; if (pe) pool.emit = pe; got.forEach(lockHidden); } }
      try {
        var a = arguments, pos = null, k = sp.pos;
        if (k[0] === "n") pos = { x: +a[k[1]], y: +a[k[2]], z: +a[k[3]] };
        else if (k[0] === "xz") pos = { x: +a[k[1]], y: 0, z: +a[k[2]] };
        else { var o = a[k[1]]; if (o && o.position) o = o.position; if (o && typeof o.x === "number") pos = { x: o.x, y: o.y, z: o.z }; }
        if (pos && isFinite(pos.x + pos.y + pos.z) && SMOKES[fnName] && A_SMOKE(agent, slot)) { var rr = sp.r != null ? +a[sp.r] : 0, l2 = sp.life != null ? +a[sp.life] : 0; var SM = SMOKES[fnName], so = {}; for (var kk in SM) so[kk] = SM[kk]; so.r = rr > 1 && rr < 12 ? rr : (SM.r || 4); so.life = l2 > 1 && l2 < 60 ? l2 : 8; smoke(pos, so); }
        if (pos && isFinite(pos.x + pos.y + pos.z) && WALLS[fnName]) playWall(fnName, a, pos);
        if (pos && isFinite(pos.x + pos.y + pos.z) && ZONES[fnName]) { var Z = ZONES[fnName], zo = {}, zk; for (zk in Z) zo[zk] = Z[zk]; var zr = sp.r != null ? +a[sp.r] : 0, zl = sp.life != null ? +a[sp.life] : 0; if (zr > 1 && zr < 14) zo.r = zr; if (zl > 1 && zl < 60) zo.life = zl; zone(pos, zo); }
        if (pos && isFinite(pos.x + pos.y + pos.z)) { var lf = sp.life != null ? +a[sp.life] : 0; playAbility(agent, slot, pos, { life: lf > 0 && lf < 60 ? lf : 5, tag: "" }); }
      } catch (e) { err(e); }
      return r;
    };
    w.__cas = 1; w.__orig = fn; set(w); wrapped.push(agent + "." + slot + ":" + fnName); return true;
  }
  // cell centres (cm, UE x/y offsets) filling a disc of radius r at the given spacing; 0 = a single origin
  function gridOrigins(r, spacing) {
    if (!spacing) return [[0, 0]];
    var pts = [], n = Math.floor(r / spacing);
    for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) { var x = i * spacing, y = j * spacing; if (Math.hypot(x, y) <= r) pts.push([x, y]); }
    return pts;
  }
  function wire(agent, key, fnName, id, get, set, opts) {
    if (!enabled) return false;
    opts = opts || {};
    var fn = get ? get() : G[fnName]; if (typeof fn !== "function" || fn.__cas) return false;
    id = id || (String(agent).toLowerCase() + "-" + String(key).toLowerCase());
    load(id);
    var name = opts.recipe || id; if (opts.recipe) loadRecipe(name);
    else { load(id); }
    var wrapper = function (c, R, life) {
      try {
        if (c && typeof c.x === "number") {
          var insts = null;
          if (opts.recipe) insts = spawnRecipe(name, { x: c.x, y: c.y, z: c.z }, { radius: R, life: life, scale: opts.scale });
          else if (fx[id] && fx[id].ready) insts = [spawn(id, { x: c.x, y: c.y, z: c.z }, { life: opts.life || life || 4, scale: opts.scale || 1 })];
          if (insts && opts.replace) return { done: function () { insts.forEach(function (i) { if (i) i.stopped = true; }); }, kill: function () { insts.forEach(function (i) { if (i) i.stopped = true; }); } };
        }
      } catch (e) { err(e); }
      return fn.apply(this, arguments);
    };
    wrapper.__cas = 1; wrapper.__orig = fn; if (set) set(wrapper); else G[fnName] = wrapper;
    wrapped.push({ fnName: fnName, id: id });
    return true;
  }
  return { enabled: enabled, playAbility: playAbility, hideOld: function () { return hideOld; }, smoke: smoke, wall: wall, zone: zone, preloadAgent: preloadAgent, wireFx: wireFx, loadAbilities: loadAbilities, abilities: function () { return abil; }, wire: wire, load: load, loadRecipe: loadRecipe, loadRecipes: loadRecipes, spawnRecipe: spawnRecipe, recipes: function () { return recipes; }, spawn: spawn, tick: tick, reset: reset, setExposure: function (x) { EXPOSURE = x; },
    state: function () { return { enabled: enabled, wrapped: wrapped.slice(), live: live.length, loaded: Object.keys(fx).filter(function (k) { return fx[k].ready; }), stats: stats }; } };
}
