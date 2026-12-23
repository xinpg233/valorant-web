// S16.75 官方技能观感重制：直接移植 B-Eddie/valorstrike 的非商用技能 FX 运行时（CC0 贴图 + 官方预览对齐着色器）
// - 不死鸟 Q 火热手感：官方 Phoenix_FirePan_TFX / Sarge_Firedecal 熔岩贴图地面 + 火毯着色器 + fire5x5 贴地火舌 + 火星 + 点光源
// - 捷风 C 瞬云：smoke_aura15 / vapor2 / vapor3 真实烟雾贴图 74 张球壳卡片 + 不透明内核（稠密白烟球，非零散棉花团）
// - 贤者 C 玉墙：sgxJADE 玉绿冰墙着色器 + 4 段圆角 ExtrudeGeometry（2.55~2.7m × 2.9~3.14m），从地面分段升起
// 与官方 Cascade 运行时互补：这三个技能改由本模块绘制主体，避免几何块/低模观感。
import * as THREE from 'three';

const TAU = Math.PI * 2;
const SHARED = (o) => { try { o.userData.shared = true; } catch (_) {} return o; };

// 全部特效共用时钟（粒子在着色器里按 uT - birth 计算寿命，CPU 零逐粒子更新）
const fxU = { value: 0 };

function rnd(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

// ─────────────────────────────── 贴图 ───────────────────────────────
const texCache = new Map();
function loadTex(url, { srgb = true, repeat = false } = {}) {
  const key = url + '|' + (srgb ? 's' : 'l') + '|' + (repeat ? 'r' : 'c');
  if (texCache.has(key)) return texCache.get(key);
  let t = null;
  try {
    t = new THREE.TextureLoader().load(url, (tx) => { tx.needsUpdate = true; });
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  } catch (_) { t = null; }
  texCache.set(key, t);
  return t;
}

function texUrl(name) {
  switch (name) {
    case 'fire': return './assets/fx/phoenix/fire5x5.png';
    case 'white': return './assets/fx/phoenix/smoke_white.png';
    case 'black': return './assets/fx/phoenix/smoke_black.png';
    case 'flash': return './assets/fx/phoenix/flash.png';
    case 'explosion': return './assets/fx/phoenix/explosion.png';
    case 'smoke15': return './assets/fx/duelist/smoke_aura15.png';
    case 'vapor1': return './assets/fx/duelist/vapor1.png';
    case 'vapor2': return './assets/fx/duelist/vapor2.png';
    case 'vapor3': return './assets/fx/duelist/vapor3.png';
    case 'magic5': return './assets/fx/duelist/magic5.png';
    case 'light1': return './assets/fx/duelist/light1.png';
    case 'pan1': return './assets/particles/cascade/tex/Phoenix_FirePan_TFX.webp';
    case 'pan2': return './assets/particles/cascade/tex/Sarge_Firedecal.webp';
    default: return './assets/fx/phoenix/smoke_white.png';
  }
}

const PHX_TEX_DEF = {
  fire: { gx: 5, gy: 5, frames: 25, key: 1 },
  white: { gx: 1, gy: 1, frames: 1, key: 0 },
  black: { gx: 1, gy: 1, frames: 1, key: 0 },
  flash: { gx: 1, gy: 1, frames: 1, key: 0 },
  explosion: { gx: 1, gy: 1, frames: 1, key: 0 },
};
const DFX_TEX_DEF = {
  smoke15: { gx: 5, gy: 3, frames: 15 },
  vapor1: { gx: 1, gy: 1, frames: 1 },
  vapor2: { gx: 1, gy: 1, frames: 1 },
  vapor3: { gx: 1, gy: 1, frames: 1 },
  magic5: { gx: 1, gy: 1, frames: 1 },
  light1: { gx: 1, gy: 1, frames: 1 },
};

let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const gr = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.32, 'rgba(255,255,255,.68)');
  gr.addColorStop(0.68, 'rgba(255,255,255,.2)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(cv);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

export function warmValorFxTextures() {
  for (const k of Object.keys(PHX_TEX_DEF)) loadTex(texUrl(k), { srgb: true });
  loadTex(texUrl('explosion'), { srgb: true });
  for (const k of Object.keys(DFX_TEX_DEF)) loadTex(texUrl(k), { srgb: true });
  loadTex(texUrl('pan1'), { srgb: false, repeat: true });
  loadTex(texUrl('pan2'), { srgb: false, repeat: true });
}

// ─────────────────────── 凤凰通用 billboard 粒子池 ───────────────────────
const PHX_VS = "uniform float uT,uGX,uGY,uAtlas,uMode;attribute vec2 aCorner,aAsp;attribute vec3 aVel;attribute vec4 aA,aB,aC,aD;varying vec2 vUv;varying vec2 vLoc;varying vec4 vCol;varying float vK;void main(){float age=uT-aA.x;float life=max(aA.y,0.0001);float k=age/life;if(age<0.0||k>=1.0){gl_Position=vec4(2.0,2.0,2.0,1.0);vUv=vec2(0.0);vLoc=vec2(0.5);vCol=vec4(0.0);vK=1.0;return;}float kk=clamp(k,0.0,1.0);float fi=smoothstep(0.0,max(aD.y,0.001),kk);float fz=min(aD.z,0.999);float fo=1.0-smoothstep(fz,1.0,kk);float sh=1.0-0.82*smoothstep(fz,1.0,kk)*aD.w;float sz=mix(aA.z,aA.w,kk)*sh;vec3 c=position+aVel*age;c.y-=0.5*aD.x*age*age;float ang=aC.z+aC.w*age;float cs=cos(ang),sn=sin(ang);vec2 q=vec2(aCorner.x*cs-aCorner.y*sn,aCorner.x*sn+aCorner.y*cs)*sz*aAsp;vec4 mv;if(uMode<0.5){mv=modelViewMatrix*vec4(c,1.0);mv.xy+=q;}else{mv=modelViewMatrix*vec4(c+vec3(q.x,0.0,q.y),1.0);}gl_Position=projectionMatrix*mv;vec2 cell=vec2(0.0);if(uAtlas>0.5){float fr=mod(aC.x+age*aC.y,25.0);cell=vec2(mod(fr,uGX),floor(fr/uGX));}vUv=vec2((aCorner.x+0.5+cell.x)/uGX,(aCorner.y+0.5+(uGY-1.0-cell.y))/uGY);vLoc=aCorner+0.5;vK=kk;vCol=vec4(aB.rgb,aB.a*fi*fo);}";
const PHX_FS = "uniform sampler2D uMap;uniform float uKey;varying vec2 vUv;varying vec2 vLoc;varying vec4 vCol;varying float vK;void main(){vec4 t=texture2D(uMap,vUv);float ed=smoothstep(0.0,0.06,vLoc.x)*smoothstep(0.0,0.06,1.0-vLoc.x)*smoothstep(0.0,0.06,vLoc.y)*smoothstep(0.0,0.06,1.0-vLoc.y);float a=t.a*vCol.a*ed*mix(1.0,max(t.r,max(t.g,t.b)),uKey);if(a<0.004)discard;vec3 col=t.rgb*vCol.rgb;col=mix(col,col*vec3(0.58,0.28,0.20),smoothstep(0.82,1.0,vK));gl_FragColor=vec4(col,a);}";

const phxMatCache = new Map();
function phxCardMat(tex, blend, mode) {
  const key = tex + '|' + blend + '|' + mode;
  const hit = phxMatCache.get(key); if (hit) return hit;
  const def = PHX_TEX_DEF[tex] || PHX_TEX_DEF.white;
  const map = loadTex(texUrl(tex), { srgb: true });
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uT: fxU, uMap: { value: map }, uGX: { value: def.gx }, uGY: { value: def.gy },
      uAtlas: { value: def.frames > 1 ? 1 : 0 }, uMode: { value: mode === 'ground' ? 1 : 0 }, uKey: { value: def.key || 0 },
    },
    vertexShader: PHX_VS, fragmentShader: PHX_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  phxMatCache.set(key, SHARED(m));
  return m;
}

function makeQuadPool(max) {
  const nV = max * 4, idx = new Uint16Array(max * 6);
  const pos = new Float32Array(nV * 3), cor = new Float32Array(nV * 2), asp = new Float32Array(nV * 2), vel = new Float32Array(nV * 3);
  const aA = new Float32Array(nV * 4), aB = new Float32Array(nV * 4), aC = new Float32Array(nV * 4), aD = new Float32Array(nV * 4);
  for (let i = 0; i < max; i++) {
    const b = i * 4, j = i * 6;
    cor[b * 2] = -0.5; cor[b * 2 + 1] = -0.5;
    cor[(b + 1) * 2] = 0.5; cor[(b + 1) * 2 + 1] = -0.5;
    cor[(b + 2) * 2] = 0.5; cor[(b + 2) * 2 + 1] = 0.5;
    cor[(b + 3) * 2] = -0.5; cor[(b + 3) * 2 + 1] = 0.5;
    for (let v = b * 2, e = v + 8; v < e; v++) asp[v] = 1;
    idx[j] = b; idx[j + 1] = b + 1; idx[j + 2] = b + 2; idx[j + 3] = b; idx[j + 4] = b + 2; idx[j + 5] = b + 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 2));
  g.setAttribute('aAsp', new THREE.BufferAttribute(asp, 2));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aA', new THREE.BufferAttribute(aA, 4));
  g.setAttribute('aB', new THREE.BufferAttribute(aB, 4));
  g.setAttribute('aC', new THREE.BufferAttribute(aC, 4));
  g.setAttribute('aD', new THREE.BufferAttribute(aD, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return { g, pos, asp, vel, aA, aB, aC, aD, max, used: 0 };
}

function poolMesh(pool, tex, blend, mode, renderOrder) {
  const mesh = new THREE.Mesh(pool.g, phxCardMat(tex, blend, mode));
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = renderOrder ?? (mode === 'ground' ? (blend === 'add' ? 2 : 1) : (blend === 'add' ? 5 : 4));
  return mesh;
}

function writeP(p, x, y, z, vx, vy, vz, birth, life, s0, s1, r, g, b, a, fr, fps, rot, rspd, grav, fi, fo, shrink, ax, ay) {
  if (!p || p.used >= p.max) return;
  const i = p.used++, q = p;
  for (let v = i * 4, e = v + 4; v < e; v++) {
    q.pos[v * 3] = x; q.pos[v * 3 + 1] = y; q.pos[v * 3 + 2] = z;
    q.vel[v * 3] = vx; q.vel[v * 3 + 1] = vy; q.vel[v * 3 + 2] = vz;
    q.asp[v * 2] = ax; q.asp[v * 2 + 1] = ay;
    q.aA[v * 4] = birth; q.aA[v * 4 + 1] = life; q.aA[v * 4 + 2] = s0; q.aA[v * 4 + 3] = s1;
    q.aB[v * 4] = r; q.aB[v * 4 + 1] = g; q.aB[v * 4 + 2] = b; q.aB[v * 4 + 3] = a;
    q.aC[v * 4] = fr; q.aC[v * 4 + 1] = fps; q.aC[v * 4 + 2] = rot; q.aC[v * 4 + 3] = rspd;
    q.aD[v * 4] = grav; q.aD[v * 4 + 1] = fi; q.aD[v * 4 + 2] = fo; q.aD[v * 4 + 3] = shrink;
  }
}

function flushP(p) {
  p.g.setDrawRange(0, p.used * 6);
  const at = p.g.attributes;
  at.position.needsUpdate = true; at.aAsp.needsUpdate = true; at.aVel.needsUpdate = true;
  at.aA.needsUpdate = true; at.aB.needsUpdate = true; at.aC.needsUpdate = true; at.aD.needsUpdate = true;
}

// ─────────────────────── 凤凰 Q：熔岩火毯着色器（valorstrike PHX_CARPET） ───────────────────────
const CARPET_VS = "uniform float uT;attribute vec2 aCr;attribute vec2 aSize;attribute vec4 aMisc;varying vec2 vUv;varying float vSeed;varying float vRf;varying float vAge;varying float vGain;void main(){float age=uT-aMisc.z;vAge=age;vUv=vec2(aCr.x+0.5,aCr.y);vSeed=aMisc.x;vRf=aMisc.y;vGain=aMisc.w;if(age<=0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}float gf=smoothstep(0.0,0.24,age);vec3 base=position;vec3 tc=vec3(cameraPosition.x-base.x,0.0,cameraPosition.z-base.z);float tl=length(tc);vec3 fwd=tl>0.001?tc/tl:vec3(0.0,0.0,1.0);vec3 rgt=normalize(cross(vec3(0.0,1.0,0.0),fwd));float y=aCr.y;float sw=(sin(uT*2.6+aMisc.x*7.3+y*3.0)+0.55*sin(uT*4.1+aMisc.x*13.7+y*5.2))*0.055*y*y;vec3 p=base+rgt*(aCr.x*aSize.x+sw)+vec3(0.0,y*aSize.y*gf,0.0);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);}";
const CARPET_NOISE = "float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y);}float f2(vec2 p){return 0.62*n2(p)+0.38*n2(p*2.13+vec2(4.7,1.3));}";
const CARPET_FS = "uniform float uT;uniform float uG;" + CARPET_NOISE + "varying vec2 vUv;varying float vSeed;varying float vRf;varying float vAge;varying float vGain;void main(){if(vAge<=0.0)discard;float x=vUv.x-0.5;float y=vUv.y;float t=uT;float sd=vSeed;float wave=sin(y*4.2+sd*6.3+t*3.0)*0.11*y+sin(y*7.5-t*4.4+sd*2.9)*0.06*y*y;float xn=x-wave;float taper=mix(1.0,0.16,y);float side=1.0-smoothstep(0.24*taper,0.52*taper,abs(xn));if(side<=0.004)discard;float n1=f2(vec2(sd*5.1+x*1.6+t*0.08,y*2.5-t*2.1));float n2=f2(vec2(sd*9.7+x*3.0+3.7,y*4.6-t*3.4));float topMask=1.0-smoothstep(0.72,1.02,y-(n1-0.5)*0.38-(n2-0.5)*0.16);float body=side*topMask;if(body<=0.004)discard;float base=smoothstep(0.26,0.0,y);float hot=clamp(1.0-smoothstep(0.0,0.80,vRf)+(n1-0.5)*0.35,0.0,1.0);vec3 outer=vec3(0.86,0.18,0.025),mid=vec3(0.98,0.38,0.055),brightc=vec3(1.0,0.66,0.16),hotc=vec3(1.0,0.88,0.46),core=vec3(1.0,0.97,0.82);vec3 col=mix(outer,mid,smoothstep(0.0,0.40,hot));col=mix(col,brightc,smoothstep(0.35,0.68,hot));col=mix(col,hotc,smoothstep(0.62,0.88,hot));col=mix(col,core,smoothstep(0.90,1.0,hot*0.92+0.14*(n2-0.5)));col*=0.80+0.42*n2;float edgeFade=1.0-smoothstep(0.80,1.04,vRf);float alpha=body*edgeFade*(0.52+0.32*hot+0.14*base)*vGain*uG;if(alpha<0.006)discard;gl_FragColor=vec4(col,alpha);}";

const carpetMatCache = new Map();
function carpetMat(add) {
  const key = add ? 'add' : 'norm';
  const hit = carpetMatCache.get(key); if (hit) return hit;
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fxU, uG: { value: 1 } },
    vertexShader: CARPET_VS, fragmentShader: CARPET_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  carpetMatCache.set(key, SHARED(m));
  return m;
}

function makeCarpet(cx, cz, yRef, R, now, grow, op) {
  op = op || {};
  const rMax = R * (op.rMax == null ? 0.97 : op.rMax), gain = op.gain == null ? 1 : op.gain, seedBase = op.seed || 1.3;
  const pos = [], cr = [], size = [], misc = [], idx = []; let vi = 0;
  const add = (sd, x, z, rr) => {
    const rf = Math.min(1.05, rr / R);
    const hgt = ((op.baseH || 0.38) + (op.topH == null ? 0.80 : op.topH) * Math.pow(Math.max(0, 1 - Math.min(1, rf)), 0.85)) * (0.84 + rnd(sd + 2) * 0.32);
    const wid = ((op.baseW || 0.64) + rnd(sd + 3) * (op.widVar == null ? 0.34 : op.widVar)) * (1.0 + 0.18 * (1 - rf));
    const birth = now + grow * rf + rnd(sd + 4) * 0.06, seed = rnd(sd + 5) * 10.0;
    for (let c = 0; c < 4; c++) {
      const cxs = (c === 1 || c === 2) ? 0.5 : -0.5, cys = c >= 2 ? 1 : 0;
      pos.push(x, yRef, z); cr.push(cxs, cys); size.push(wid, hgt); misc.push(seed, rf, birth, gain);
    }
    const b = vi; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); vi += 4;
  };
  if (op.scatter) {
    const count = op.count || 180;
    for (let k = 0; k < count; k++) {
      const sd = seedBase + k * 11.37, rk = rMax * Math.sqrt((k + 0.5) / count), a = k * 2.39996 + rnd(sd) * 1.3;
      const rr = Math.min(rMax, rk * (0.86 + rnd(sd + 1) * 0.28));
      add(sd, cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, rr);
    }
  } else {
    const rings = op.rings || 7, spacing = op.spacing || 0.42;
    for (let k = 0; k < rings; k++) {
      const rk = rMax * Math.sqrt((k + 0.5) / rings), sectors = Math.max(5, Math.round(TAU * rk / spacing));
      const aoff = k * 0.61 + rnd(seedBase + k) * 2.0;
      for (let s = 0; s < sectors; s++) {
        const sd = seedBase + k * 37.3 + s * 7.13;
        const a = aoff + (s + (rnd(sd) - 0.5) * 0.55) * (TAU / sectors);
        const rr = Math.min(rMax, rk * (0.82 + rnd(sd + 1) * 0.34));
        add(sd, cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, rr);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aCr', new THREE.Float32BufferAttribute(cr, 2));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 2));
  geo.setAttribute('aMisc', new THREE.Float32BufferAttribute(misc, 4));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, carpetMat(!!op.add));
  mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.renderOrder = op.add ? 5 : 4;
  return mesh;
}

// 熔岩地面着色器：官方 Phoenix_FirePan_TFX + Sarge_Firedecal 双层滚动，热裂纹 + 炽红底 + 径向渐隐
const LAVA_VS = "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}";
const LAVA_FS = "uniform float uT,uA,uSeed;uniform sampler2D uPan1,uPan2;varying vec2 vUv;void main(){vec2 p=vUv*2.0-1.0;float r=length(p)+(texture2D(uPan1,p*0.42+vec2(uSeed*0.3,uSeed)).r-0.5)*0.13;float edge=1.0-smoothstep(0.76,1.0,r);if(edge<=0.002)discard;float ca=cos(uT*0.09+uSeed),sa=sin(uT*0.09+uSeed);vec2 q=vec2(p.x*ca-p.y*sa,p.x*sa+p.y*ca);vec3 t1=texture2D(uPan1,q*1.42+vec2(uSeed*0.13+uT*0.020,uSeed*0.31-uT*0.015)).rgb;vec3 t2=texture2D(uPan2,q*1.16+vec2(-uT*0.016,uT*0.024)+uSeed*0.21).rgb;float p1=max(t1.r,t1.g),p2=max(t2.r,t2.g);float heat=clamp(0.86-r*0.40+(p1-0.5)*0.46+(p2-0.5)*0.30+0.04*sin(uT*5.0+uSeed*7.0),0.0,1.18);vec3 deep=vec3(0.30,0.025,0.006),red=vec3(0.82,0.10,0.015),orange=vec3(0.98,0.33,0.035),yellow=vec3(1.0,0.68,0.16),whitec=vec3(1.0,0.92,0.62);vec3 col=mix(deep,red,smoothstep(0.0,0.34,heat));col=mix(col,orange,smoothstep(0.30,0.64,heat));col=mix(col,yellow,smoothstep(0.66,0.95,heat));float vein=smoothstep(0.64,0.95,p1)*mix(0.32,1.0,smoothstep(0.46,0.90,p2));col=mix(col,whitec,clamp(vein*(0.45+0.62*heat),0.0,0.9));col+=vec3(1.0,0.52,0.14)*pow(vein,1.5)*(0.28+0.5*heat);col*=0.66+0.44*p1;float pulse=0.93+0.07*sin(uT*7.0+uSeed*3.0+r*5.0);float alpha=edge*uA*(0.90+0.08*p2)*pulse;if(alpha<0.004)discard;gl_FragColor=vec4(col,min(alpha,1.0));}";
const lavaMatCache = [];
function makeLavaMat(seed) {
  const pan1 = loadTex(texUrl('pan1'), { srgb: false, repeat: true });
  const pan2 = loadTex(texUrl('pan2'), { srgb: false, repeat: true });
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: fxU, uA: { value: 1 }, uSeed: { value: seed || 0 }, uPan1: { value: pan1 }, uPan2: { value: pan2 } },
    vertexShader: LAVA_VS, fragmentShader: LAVA_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.NormalBlending,
  });
  return m;
}

// ─────────────────────── 捷风通用 dfx billboard 粒子池（valorstrike b5DenseSmoke） ───────────────────────
const DFX_VS = "uniform float uT,uGX,uGY,uFrames,uMode;attribute vec2 aCorner,aAsp;attribute vec3 aVel;attribute vec4 aA,aB,aC,aD;varying vec2 vUv;varying vec2 vLoc;varying vec4 vCol;void main(){float age=uT-aA.x;float life=max(aA.y,0.0001);float k=age/life;if(age<0.0||k>=1.0){gl_Position=vec4(2.0,2.0,2.0,1.0);vUv=vec2(0.0);vLoc=vec2(0.5);vCol=vec4(0.0);return;}float kk=clamp(k,0.0,1.0);float fi=smoothstep(0.0,max(aD.y,0.001),kk);float fz=min(aD.z,0.999);float fo=1.0-smoothstep(fz,1.0,kk);float sh=1.0-aD.w*smoothstep(fz,1.0,kk);float sz=mix(aA.z,aA.w,kk)*sh;vec3 c=position+aVel*age;c.y-=0.5*aD.x*age*age;float ang=aC.z+aC.w*age;float cs=cos(ang),sn=sin(ang);vec2 q=vec2(aCorner.x*cs-aCorner.y*sn,aCorner.x*sn+aCorner.y*cs)*sz*aAsp;vec4 mv;if(uMode<0.5){mv=modelViewMatrix*vec4(c,1.0);mv.xy+=q;}else{mv=modelViewMatrix*vec4(c+vec3(q.x,0.0,q.y),1.0);}gl_Position=projectionMatrix*mv;vec2 cell=vec2(0.0);if(uFrames>1.5){float fr=min(uFrames-1.0,aC.x+floor(kk*aC.y));cell=vec2(mod(fr,uGX),floor(fr/uGX));}vUv=vec2((aCorner.x+0.5+cell.x)/uGX,(aCorner.y+0.5+(uGY-1.0-cell.y))/uGY);vLoc=aCorner+0.5;vCol=vec4(aB.rgb,aB.a*fi*fo);}";
const DFX_FS = "uniform sampler2D uMap;uniform float uLift;varying vec2 vUv;varying vec2 vLoc;varying vec4 vCol;void main(){vec4 t=texture2D(uMap,vUv);float ed=smoothstep(0.0,0.05,vLoc.x)*smoothstep(0.0,0.05,1.0-vLoc.x)*smoothstep(0.0,0.05,vLoc.y)*smoothstep(0.0,0.05,1.0-vLoc.y);float a=t.a*vCol.a*ed;if(a<0.004)discard;vec3 tc=mix(t.rgb,vec3(1.0),uLift);gl_FragColor=vec4(tc*vCol.rgb,a);}";

const dfxMatCache = new Map();
function dfxCardMat(tex, blend, mode) {
  const key = tex + '|' + blend + '|' + mode;
  const hit = dfxMatCache.get(key); if (hit) return hit;
  const def = DFX_TEX_DEF[tex] || DFX_TEX_DEF.vapor2;
  const map = loadTex(texUrl(tex), { srgb: true });
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uT: fxU, uMap: { value: map }, uGX: { value: def.gx }, uGY: { value: def.gy }, uFrames: { value: def.frames },
      uMode: { value: mode === 'ground' ? 1 : 0 },
      uLift: { value: tex === 'smoke15' ? 0.62 : 0.42 },
    },
    vertexShader: DFX_VS, fragmentShader: DFX_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  dfxMatCache.set(key, SHARED(m));
  return m;
}

function makeDfxPool(tex, blend, mode, max, renderOrder) {
  const q = makeQuadPool(max);
  const mesh = new THREE.Mesh(q.g, dfxCardMat(tex, blend, mode));
  mesh.frustumCulled = false; mesh.raycast = () => {};
  mesh.renderOrder = renderOrder ?? (mode === 'ground' ? 1 : (blend === 'add' ? 5 : 4));
  return { q, mesh, max, used: 0 };
}

function dfxPush(pool, x, y, z, vx, vy, vz, birth, life, s0, s1, r, g, b, a, fr, adv, rot, rspd, grav, fi, fo, shrink, ax, ay) {
  if (!pool || pool.q.used >= pool.q.max) return;
  writeP(pool.q, x, y, z, vx, vy, vz, birth, life, s0, s1, r, g, b, a, fr, adv, rot, rspd, grav, fi, fo, shrink, ax, ay);
  pool.used = pool.q.used;
}

// ─────────────────────── 捷风 C 烟球主体着色器（体积噪声 + 表面起伏，替代光滑内核球） ───────────────────────
const FX_NOISE3 = "float fxH(vec3 p){p=fract(p*.3183099+vec3(.11,.23,.37));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float fxN(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(fxH(i),fxH(i+vec3(1,0,0)),f.x),mix(fxH(i+vec3(0,1,0)),fxH(i+vec3(1,1,0)),f.x),f.y),mix(mix(fxH(i+vec3(0,0,1)),fxH(i+vec3(1,0,1)),f.x),mix(fxH(i+vec3(0,1,1)),fxH(i+vec3(1,1,1)),f.x),f.y),f.z);}float fxF(vec3 p){float n=0.0;float a=0.56;for(int i=0;i<4;i++){n+=a*fxN(p);p=p*2.07+vec3(5.1,1.7,9.2);a*=0.5;}return n;}";
const CLOUD_VS = "uniform float uT,uSeed;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vec3 p=position;float t=uT;float lump=sin(p.x*2.6+t*0.27+uSeed)*sin(p.y*2.4-t*0.23+uSeed*1.7)*sin(p.z*2.8+t*0.31+uSeed*0.6);float lump2=sin(p.x*4.9-t*0.41+1.3)*sin(p.y*4.5+t*0.33+2.1)*sin(p.z*5.1-t*0.37+0.7);p*=1.0+0.10*lump+0.048*lump2;vP=position;vec4 mv=modelViewMatrix*vec4(p,1.0);vV=-mv.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*mv;}";
const CLOUD_FS = "uniform float uT,uA,uSeed;varying vec3 vN;varying vec3 vV;varying vec3 vP;" + FX_NOISE3 + "void main(){vec3 n=normalize(vN);vec3 v=normalize(vV);float f=pow(1.0-abs(dot(n,v)),1.55);vec3 q=normalize(vP)*2.55+vec3(uSeed,uSeed*0.7,uSeed*1.3);float t=uT*0.13;float n1=fxF(q+vec3(0.0,t,0.0));float n2=fxF(q*2.15+vec3(3.1,-t*1.35,1.7));float n3=fxF(q*4.2+vec3(-1.7,t*2.0,4.2));float cloud=clamp(n1*0.56+n2*0.30+n3*0.14,0.0,1.0);vec3 shade=vec3(0.58,0.65,0.73);vec3 litc=vec3(0.97,0.99,1.0);vec3 col=mix(shade,litc,smoothstep(0.30,0.74,cloud));col+=vec3(0.88,0.94,1.0)*f*0.26;col*=0.86+0.24*n2;float body=smoothstep(0.12,0.50,cloud);float rim=mix(1.0,0.42+0.46*n2,pow(f,2.1));float a=(0.58+0.40*body)*rim*uA;if(a<0.01)discard;gl_FragColor=vec4(col,min(a,1.0));}";
function makeCloudBodyMat(seed) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: fxU, uA: { value: 1 }, uSeed: { value: seed || 0 } },
    vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.FrontSide, blending: THREE.NormalBlending,
  });
}

// ─────────────────────── 贤者 C 玉墙（valorstrike sgxJADE / sgxBarrierWall） ───────────────────────
const SAGE_JADE_FS = "uniform float uT;uniform float uP;uniform float uSeed;uniform float uA;uniform float uD;varying vec3 vN;varying vec3 vV;varying vec3 vP;varying vec2 vUv;float sgxH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.9);float sw=0.5+0.5*sin(vP.y*2.2+uT*0.5+uSeed*3.0+sin(vP.x*1.8+uSeed)*1.6);float d2=0.5+0.5*sin(vP.x*3.1-uSeed*2.0+sin(vP.y*2.6)*1.2);vec3 c=mix(vec3(0.018,0.34,0.31),vec3(0.22,0.84,0.60),sw*0.4+d2*0.2+f*0.4);vec2 gp=vP.xy*(1.15+0.8*fract(uSeed*0.731))+vec2(uSeed*7.3,uSeed*3.1);vec2 ip=floor(gp);vec2 fp=fract(gp);float f1=8.0;float f2=8.0;vec2 cid=vec2(0.0);for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){vec2 g=vec2(float(i),float(j));vec2 o=vec2(sgxH(ip+g),fract(sin(dot(ip+g,vec2(269.5,183.3)))*28001.8));float dd=length(g+o-fp);if(dd<f1){f2=f1;f1=dd;cid=ip+g;}else if(dd<f2){f2=dd;}}}float h1=sgxH(cid*1.7);float rh=sgxH(floor(gp*0.31)+vec2(uSeed));float w=0.03+0.15*rh;float vein=1.0-smoothstep(0.0,w,f2-f1);vein*=smoothstep(0.30,0.62,fract(h1*9.0+rh*5.0));c*=0.90+0.16*h1+0.06*clamp(f1,0.0,1.0);c+=vec3(0.42,0.95,0.80)*vein*0.10;float damage=clamp(uD,0.0,1.0);float fracture=(1.0-smoothstep(0.006,0.018+damage*0.025,f2-f1))*smoothstep(1.0-damage,1.05-damage,h1);c=mix(c,vec3(0.025,0.14,0.17),fracture*0.88);c+=vec3(0.36,0.92,0.70)*pow(f,3.0)*0.46;float a=(0.82+0.18*f)*uA*(1.0-uP);if(a<0.004)discard;gl_FragColor=vec4(c,a);}";
const SAGE_VS = "uniform float uT;uniform float uP;uniform float uSeed;varying vec3 vN;varying vec3 vV;varying vec3 vP;varying vec2 vUv;void main(){vUv=uv;vP=position;vec4 mv=modelViewMatrix*vec4(position,1.0);vV=-mv.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*mv;}";

const shareGeo = {};
function sharedSphere() { if (!shareGeo.sph) shareGeo.sph = SHARED(new THREE.SphereGeometry(1, 20, 14)); return shareGeo.sph; }
function sharedTetra() { if (!shareGeo.tetra) shareGeo.tetra = SHARED(new THREE.TetrahedronGeometry(1)); return shareGeo.tetra; }
function sharedShardMat() {
  if (!shareGeo.shardMat) shareGeo.shardMat = SHARED(new THREE.MeshBasicMaterial({ color: 0x9af7e2, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  return shareGeo.shardMat;
}

function roundedBlock(w, h, t, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: t - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(t - r * 2) / 2);
  return SHARED(g);
}
function sageWallGeos() {
  if (!shareGeo.wall) {
    shareGeo.wall = [0, 1, 2, 3].map((i) => roundedBlock(2.55 + (i % 2) * 0.15, 2.9 + ((i * 7) % 3) * 0.12, 0.55 + (i % 2) * 0.08, 0.17));
  }
  return shareGeo.wall;
}

// ─────────────────────── 运行时 ───────────────────────
export function createValorFx({ scene, camera }) {
  const live = [];
  let seq = 0;
  warmValorFxTextures();

  function release(rec) {
    try { scene.remove(rec.group); } catch (_) {}
    rec.group.traverse((o) => {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) { try { o.geometry.dispose(); } catch (_) {} }
      if (o.material && !(o.material.userData && o.material.userData.shared)) { try { o.material.dispose(); } catch (_) {} }
    });
  }
  function push(rec) {
    rec.group.name = rec.name || 'valor-fx';
    scene.add(rec.group);
    live.push(rec);
    return rec;
  }

  // ── 不死鸟 Q · 火热手感：官方熔岩贴图地面 + 低矮火毯 + 火星 + 焦烟 ──
  function spawnHotHands(point, opts = {}) {
    seq++;
    const R = Math.max(2.4, Math.min(4.0, opts.radius || 3.3));
    const ttl = Math.max(3.4, opts.life || 4.4);
    const t0 = fxU.value;
    const group = new THREE.Group();
    group.position.set(point.x, point.y, point.z);
    const seed = 1.7 + (seq % 7) * 1.13;
    const mats = [];

    // 1) 外圈热光晕
    const glowMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff5a16, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    glowMat.userData.baseOpacity = 0.5; mats.push(glowMat);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1, 44), glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.012; glow.scale.setScalar(R * 1.42); glow.renderOrder = 1; group.add(glow);

    // 外圈焦土（暗色烟熏环，压住地面边缘）
    const scorchMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x160b06, transparent: true, opacity: 0.58, depthWrite: false, toneMapped: false });
    scorchMat.userData.baseOpacity = 0.58; mats.push(scorchMat);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), scorchMat);
    scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.008; scorch.scale.setScalar(R * 1.34); scorch.renderOrder = 1; group.add(scorch);

    // 2) 官方熔岩贴图地面（Phoenix_FirePan_TFX + Sarge_Firedecal）
    const lavaMat = makeLavaMat(seed);
    const lavaGeo = new THREE.CircleGeometry(R * 1.08, 64);
    const lava = new THREE.Mesh(lavaGeo, lavaMat);
    lava.rotation.x = -Math.PI / 2; lava.rotation.z = (seq * 1.71) % TAU;
    lava.position.y = 0.02; lava.renderOrder = 2; lava.raycast = () => {}; group.add(lava);

    // 3) 两层火毯：底层暗红火舌 + 中心亮核
    const carpetNorm = makeCarpet(0, 0, 0.025, R * 0.97, t0, 0.26, {
      scatter: true, count: 210, seed: seed + 0.4, baseH: 0.30, topH: 0.95, baseW: 0.52, widVar: 0.42, gain: 1.15,
    });
    const carpetAdd = makeCarpet(0, 0, 0.035, R * 0.72, t0 + 0.04, 0.22, {
      rings: 5, spacing: 0.5, seed: seed + 4.2, baseH: 0.16, topH: 0.56, baseW: 0.40, widVar: 0.28, gain: 0.72, add: true,
    });
    group.add(carpetNorm, carpetAdd);

    // 4) 黑烟细缕（贴地缓慢升起）
    const smokePool = makeQuadPool(34);
    let si = 0;
    for (let wave = 0; wave < 5; wave++) {
      const waveBirth = t0 + 0.12 + wave * (ttl * 0.19);
      for (let k = 0; k < 7 && si < smokePool.max; k++, si++) {
        const sd = seed * 13.1 + wave * 7.7 + k * 3.31;
        const a = rnd(sd) * TAU, rr = R * (0.18 + rnd(sd + 1) * 0.68);
        writeP(smokePool, Math.cos(a) * rr, 0.28 + rnd(sd + 2) * 0.3, Math.sin(a) * rr,
          Math.cos(a) * 0.16, 0.38 + rnd(sd + 3) * 0.3, Math.sin(a) * 0.16,
          waveBirth + rnd(sd + 4) * 0.35, 1.15 + rnd(sd + 5) * 0.5, 0.85, 1.9,
          0.15 + rnd(sd + 6) * 0.06, 0.115, 0.10, 0.30,
          0, 0, rnd(sd + 7) * TAU, (rnd(sd + 8) - 0.5) * 0.4, 0, 0.16, 0.45, 0, 1.05, 1);
      }
    }
    flushP(smokePool);
    const smokeMesh = poolMesh(smokePool, 'black', 'norm', 'bill', 3);
    group.add(smokeMesh);

    // 4b) 火舌序列帧（fire5x5：22fps，8 波交错覆盖整段持续时间，贴地直立、随风摇摆）
    const flamePool = makeQuadPool(124);
    const WAVES = 8, PER = 15;
    let fi2 = 0;
    for (let wave = 0; wave < WAVES; wave++) {
      const wb = t0 + 0.04 + wave * (Math.max(2.6, ttl - 0.7) / WAVES);
      for (let k = 0; k < PER && fi2 < flamePool.max; k++, fi2++) {
        const sd = seed * 19.7 + wave * 7.31 + k * 5.53;
        const a = rnd(sd) * TAU, rr = R * 0.9 * Math.sqrt(rnd(sd + 1));
        const sz = 0.50 + rnd(sd + 2) * 0.38;
        writeP(flamePool, Math.cos(a) * rr, 0.03 + sz * 0.34, Math.sin(a) * rr,
          (rnd(sd + 3) - 0.5) * 0.12, 0.24 + rnd(sd + 4) * 0.22, (rnd(sd + 5) - 0.5) * 0.12,
          wb + rnd(sd + 6) * 0.30, 0.52 + rnd(sd + 7) * 0.22, sz * 0.86, sz * 1.06,
          1.0, 0.90 + rnd(sd + 8) * 0.12, 0.72, 0.95,
          Math.floor(rnd(sd + 9) * 25), 22, (rnd(sd + 10) - 0.5) * 0.42, (rnd(sd + 11) - 0.5) * 0.35, 0,
          0.10, 0.72, 0.30, 0.78, 1.04);
      }
    }
    flushP(flamePool);
    const flameMesh = poolMesh(flamePool, 'fire', 'add', 'bill', 5);
    group.add(flameMesh);

    // 5) 火星（加法混合小亮点，向上飘散并循环）
    const emberN = 64;
    const ePos = new Float32Array(emberN * 3);
    const emberSeed = [];
    for (let i = 0; i < emberN; i++) {
      const sd = seed * 29.3 + i * 5.17;
      emberSeed.push({
        x: (rnd(sd) * 2 - 1) * R * 0.82, z: (rnd(sd + 1) * 2 - 1) * R * 0.82,
        phase: rnd(sd + 2), speed: 0.26 + rnd(sd + 3) * 0.45, drift: (rnd(sd + 4) - 0.5) * 0.32,
        h: 1.3 + rnd(sd + 5) * 1.3, wob: rnd(sd + 6) * TAU,
      });
    }
    const eGeo = new THREE.BufferGeometry(); eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    const eMat = new THREE.PointsMaterial({
      map: glowTex(), color: 0xffa545, size: 0.085, sizeAttenuation: true, transparent: true, opacity: 0.88,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    mats.push(eMat);
    const embers = new THREE.Points(eGeo, eMat); embers.frustumCulled = false; embers.renderOrder = 6; group.add(embers);

    // 6) 命中原爆（火球落点炸开的一撮橙白闪光）
    const burstMat = new THREE.SpriteMaterial({ map: loadTex(texUrl('explosion'), { srgb: true }), color: 0xffb050, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    mats.push(burstMat);
    const burst = new THREE.Sprite(burstMat); burst.position.set(0, 0.55, 0); burst.scale.setScalar(1.1); burst.renderOrder = 7; group.add(burst);

    // 7) 火光点光源（照亮周围墙体/地面）
    const light = new THREE.PointLight(0xff6a22, 0, 11, 2);
    light.position.set(0, 1.15, 0); group.add(light);

    const rec = {
      group, age: 0, ttl, name: 'phoenix-hot-hands',
      tick(dt, age) {
        const grow = easeOutCubic(age / 0.34);
        const fade = Math.min(1, Math.max(0, (ttl - age) / 0.65));
        lavaMat.uniforms.uA.value = grow * fade;
        lava.scale.setScalar(0.55 + 0.45 * grow);
        glowMat.opacity = (0.42 + 0.08 * Math.sin(age * 6.3)) * grow * fade;
        glow.scale.setScalar(R * (1.18 + 0.36 * grow + 0.04 * Math.sin(age * 4.1)));
        // 火毯在尾段熄灭
        carpetMat(false).uniforms.uG.value = Math.min(1, age / 0.2) * fade;
        carpetMat(true).uniforms.uG.value = Math.min(1, age / 0.2) * fade;
        // 火星
        for (let i = 0; i < emberN; i++) {
          const e = emberSeed[i];
          const k = (e.phase + age * e.speed) % 1;
          ePos[i * 3] = e.x + Math.sin(age * 1.7 + e.wob) * 0.18 + e.drift * k;
          ePos[i * 3 + 1] = 0.1 + k * e.h;
          ePos[i * 3 + 2] = e.z + Math.cos(age * 1.3 + e.wob) * 0.18;
        }
        eGeo.attributes.position.needsUpdate = true;
        eMat.opacity = 0.92 * fade * Math.min(1, age / 0.25);
        // 初始爆闪
        const bk = Math.min(1, age / 0.34);
        burstMat.opacity = age < 0.36 ? 0.9 * (1 - bk) * (1 - bk) : 0;
        burst.visible = age < 0.36;
        burst.scale.setScalar(1.1 + 3.4 * easeOutCubic(bk));
        burst.position.y = 0.5 + 0.5 * easeOutCubic(bk);
        // 点光源
        light.intensity = 22 * grow * fade * (0.82 + 0.18 * Math.sin(age * 11.0));
      },
    };
    rec.group.userData.__fxKind = 'hotHands';
    return push(rec);
  }

  // ── 捷风 C · 瞬云：valorstrike b5DenseSmoke 稠密白烟球 ──
  function spawnJettCloud(point, opts = {}) {
    seq++;
    const R = Math.max(1.9, Math.min(2.9, opts.radius || 2.15));
    const ttl = Math.max(3.6, opts.life || 4.4);
    const t0 = fxU.value;
    const centerY = R * 0.94;
    const group = new THREE.Group();
    group.position.set(point.x, point.y + centerY, point.z);
    const mats = [];
    const pal = {
      core: 0xd8e0e5,
      sh: [1.0, 1.0, 1.0],
      lit: [0.86, 0.93, 1.0],
    };

    // 体积烟球主体：4 层 fbm 噪声 + 顶点起伏，边缘由噪声散开成絮状（不是光滑圆球/平面圆片）
    const cloudMat = makeCloudBodyMat(2.3 + (seq % 5) * 1.37);
    mats.push(cloudMat);
    const core = new THREE.Mesh(sharedSphere(), cloudMat);
    core.renderOrder = 3; core.raycast = () => {}; group.add(core);

    // 74 张球壳烟雾卡片（smoke_aura15 15 帧序列 + vapor2 + vapor3）
    const sm = makeDfxPool('smoke15', 'norm', 'bill', 38, 4);
    const v1 = makeDfxPool('vapor2', 'norm', 'bill', 34, 4);
    const v2 = makeDfxPool('vapor3', 'norm', 'bill', 30, 4);
    const gw = makeDfxPool('magic5', 'add', 'bill', 16, 5);
    const gr = makeDfxPool('vapor3', 'norm', 'ground', 4, 1);
    const gl = makeDfxPool('light1', 'add', 'ground', 3, 2);
    const N = 74;
    for (let i = 0; i < N; i++) {
      const a = i * 2.399963, yy = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(Math.max(0, 1 - yy * yy));
      const dx = Math.cos(a) * rr, dz = Math.sin(a) * rr;
      const rad = R * (0.45 + 0.25 * rnd(i * 1.7 + 3));
      const x = dx * rad, y = yy * rad * 0.78, z = dz * rad;
      const L = i % 3 === 0 ? sm : (i % 3 === 1 ? v1 : v2);
      const s0 = R * (0.70 + 0.10 * rnd(i + 9)), s1 = R * (0.88 + 0.20 * rnd(i * 2.3));
      const sh = 0.82 + 0.18 * rnd(i * 3.3 + 2);
      dfxPush(L, x, y, z, dx * 0.12, 0.06 + 0.10 * rnd(i + 5), dz * 0.12,
        t0 + i * 0.003, ttl * 0.96, s0, s1,
        pal.sh[0] * sh, pal.sh[1] * sh, pal.sh[2] * sh, 0.90,
        i % 3 === 0 ? rnd(i * 13) * 5 : 0, i % 3 === 0 ? 9 : 0,
        rnd(i * 7) * TAU, (rnd(i * 11) - 0.5) * 0.06, 0, 0.005, 0.93, 0.14, 1, 1);
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, yy = 0.55 - 1.1 * rnd(i * 1.9 + 4), rr = Math.sqrt(Math.max(0, 1 - yy * yy));
      const rad = R * (0.42 + 0.28 * rnd(i + 2));
      dfxPush(gw, Math.cos(a) * rr * rad, yy * rad * 0.7, Math.sin(a) * rr * rad, 0, 0.05, 0,
        t0 + 0.03 + i * 0.006, ttl * 0.9, R * 0.7, R * 1.0,
        pal.lit[0], pal.lit[1], pal.lit[2], 0.10,
        0, 0, rnd(i * 5) * TAU, 0.2, 0, 0.006, 0.93, 0.18, 1, 1);
    }
    const gy = -centerY + 0.045;
    dfxPush(gr, 0, gy, 0, 0, 0, 0, t0, ttl, R * 0.75, R * 1.35, 0.84, 0.90, 0.95, 0.42, 0, 0, rnd(5) * TAU, 0, 0, 0.12, 0.5, 0, R * 0.75, R * 1.35);
    dfxPush(gl, 0, gy + 0.01, 0, 0, 0, 0, t0, ttl, R * 0.6, R * 1.2, pal.lit[0], pal.lit[1], pal.lit[2], 0.16, 0, 0, 0, 0, 0, 0.12, 0.6, 0, R * 0.6, R * 1.2);
    for (const p of [sm, v1, v2, gw, gr, gl]) { flushP(p.q); group.add(p.mesh); }

    const rec = {
      group, age: 0, ttl, name: 'jett-cloudburst',
      tick(dt, age) {
        const g = Math.min(1, age / 0.32), e = easeOutCubic(g);
        const d = Math.max(0, Math.min(1, (ttl - age) / 0.55));
        core.scale.set(R * 0.78 * e * d, R * 0.70 * e * d, R * 0.78 * e * d);
        cloudMat.uniforms.uA.value = Math.min(1, age / 0.18) * d;
        group.scale.setScalar(0.56 + 0.44 * e);
        group.position.y = point.y + centerY * (0.8 + 0.2 * e);
      },
    };
    rec.group.userData.__fxKind = 'jettCloud';
    return push(rec);
  }

  // ── 贤者 C · 玉墙：sgxBarrierWall 4 段圆角玉绿冰墙 + 底座霜雾 + 冰屑 ──
  function spawnSageWall(center, yaw, opts = {}) {
    seq++;
    const baseY = opts.baseY ?? 0;
    const ttl = Math.max(3.6, opts.life || 4.6);
    const t0 = fxU.value;
    const group = new THREE.Group();
    group.position.set(center.x, baseY + 0.02, center.z);
    group.rotation.y = yaw || 0;
    const mats = [];
    const geos = sageWallGeos();
    const jit = [[0, 0.04], [-0.05, -0.03], [0.03, 0.05], [-0.02, -0.04]];
    const segs = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uT: fxU, uP: { value: 0 }, uSeed: { value: i * 2.3 + 0.07 * seq }, uA: { value: 1 }, uD: { value: 0 } },
        vertexShader: SAGE_VS, fragmentShader: SAGE_JADE_FS,
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      });
      mats.push(mat);
      const m = new THREE.Mesh(geos[i], mat);
      m.position.set((i - 1.5) * 2.56 + jit[i][0], -3, jit[i][1]);
      m.rotation.y = jit[i][0] * 0.6; m.visible = false;
      m.renderOrder = 3 + (i % 2); m.raycast = () => {};
      group.add(m);
      segs.push({ mesh: m, mat, alpha: 0, delay: i * 0.09, burstDone: false });
    }

    // 地面青绿霜光（沿墙展开）
    const floorMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x4effd6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    mats.push(floorMat);
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorMat);
    floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.set(0, 0.05, 0.1);
    floorGlow.scale.set(11.2, 3.2, 1); floorGlow.renderOrder = 2; group.add(floorGlow);

    // 底座升腾的霜雾（白烟贴图，淡青白色）
    const mistPool = makeQuadPool(26);
    let mi = 0;
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 6 && mi < mistPool.max; k++, mi++) {
        const sd = 3.1 + i * 9.7 + k * 4.13;
        const x = (i - 1.5) * 2.56 + (rnd(sd) - 0.5) * 1.6;
        const z = (rnd(sd + 1) - 0.5) * 0.7;
        writeP(mistPool, x, 0.16 + rnd(sd + 2) * 0.25, z,
          (rnd(sd + 3) - 0.5) * 0.3, 0.5 + rnd(sd + 4) * 0.6, (rnd(sd + 5) - 0.5) * 0.25,
          t0 + 0.04 + i * 0.09 + rnd(sd + 6) * 0.16, 1.0 + rnd(sd + 7) * 0.45,
          0.9 + rnd(sd + 8) * 0.4, 1.8 + rnd(sd + 9) * 0.5,
          0.72, 0.95, 0.93, 0.30 + rnd(sd + 10) * 0.12,
          0, 0, rnd(sd + 11) * TAU, (rnd(sd + 12) - 0.5) * 0.3, 0, 0.16, 0.5, 0, 1.1, 0.85);
      }
    }
    flushP(mistPool);
    group.add(poolMesh(mistPool, 'white', 'norm', 'bill', 4));

    // 青绿点光源
    const light = new THREE.PointLight(0x4dffd4, 0, 10, 2);
    light.position.set(0, 1.45, 1.0); group.add(light);

    // 升起完成时的冰屑爆散
    const shards = [];
    function burstAt(localX) {
      for (let k = 0; k < 6; k++) {
        const m = new THREE.Mesh(sharedTetra(), sharedShardMat());
        const sd = seq * 7.7 + localX * 3.1 + k * 2.7;
        const sc = 0.055 + rnd(sd) * 0.10;
        m.scale.setScalar(sc);
        m.position.set(localX + (rnd(sd + 1) - 0.5) * 0.9, 0.35 + rnd(sd + 2) * 0.6, (rnd(sd + 3) - 0.5) * 0.45);
        m.rotation.set(rnd(sd + 4) * 6, rnd(sd + 5) * 6, 0);
        group.add(m);
        const a = rnd(sd + 6) * TAU;
        shards.push({ m, age: 0, life: 0.72 + rnd(sd + 7) * 0.32, vx: Math.cos(a) * (0.8 + rnd(sd + 8) * 1.4), vy: 1.7 + rnd(sd + 9) * 2.2, vz: Math.sin(a) * (0.6 + rnd(sd + 10) * 1.0), rx: (rnd(sd + 11) - 0.5) * 7, rz: (rnd(sd + 12) - 0.5) * 7 });
      }
    }

    const rec = {
      group, age: 0, ttl, name: 'sage-barrier',
      tick(dt, age) {
        const endFade = Math.min(1, Math.max(0, (ttl - age) / 0.55));
        segs.forEach((s, i) => {
          const t = (age - s.delay) / 0.55;
          if (t <= 0) return;
          if (t < 1) {
            const e = easeOutCubic(t);
            s.mesh.visible = true;
            s.mesh.position.y = -3 + e * 4.47;
            s.alpha = e;
          } else {
            if (!s.burstDone) { s.burstDone = true; burstAt((i - 1.5) * 2.56 + jit[i][0]); }
            s.mesh.position.y = 1.47;
            s.alpha = 1;
          }
          const settle = 1 - 0.012 * Math.sin(age * 8 + i);
          s.mesh.scale.y = settle;
          s.mat.uniforms.uA.value = s.alpha * endFade;
        });
        floorMat.opacity = Math.min(1, Math.max(0, (age - 0.05) / 0.35)) * 0.42 * endFade * (0.9 + 0.1 * Math.sin(age * 3.6));
        floorGlow.scale.set(11.2 * (0.6 + 0.4 * easeOutCubic(age / 0.4)), 3.2 * (0.6 + 0.4 * easeOutCubic(age / 0.4)), 1);
        light.intensity = 12 * Math.min(1, age / 0.35) * endFade;
        // 冰屑
        for (let i = shards.length - 1; i >= 0; i--) {
          const s = shards[i];
          s.age += dt;
          s.vy -= 9.5 * dt;
          s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
          s.m.rotation.x += s.rx * dt; s.m.rotation.z += s.rz * dt;
          if (s.m.position.y < 0.03) { s.m.position.y = 0.03; s.vy *= -0.28; s.vx *= 0.6; s.vz *= 0.6; }
          if (s.age >= s.life) { group.remove(s.m); shards.splice(i, 1); }
        }
      },
    };
    rec.group.userData.__fxKind = 'sageWall';
    return push(rec);
  }

  function update(dt) {
    const d = Math.max(0, dt || 0);
    fxU.value += d;
    for (let i = live.length - 1; i >= 0; i--) {
      const rec = live[i];
      rec.age += d;
      try { rec.tick(d, rec.age); } catch (e) { console.warn('[valor-fx] tick', e); }
      if (rec.age >= rec.ttl) { release(rec); live.splice(i, 1); }
    }
  }

  function clear() {
    for (let i = live.length - 1; i >= 0; i--) release(live[i]);
    live.length = 0;
  }

  function dispose() { clear(); }

  return {
    spawnHotHands, spawnJettCloud, spawnSageWall, update, clear, dispose,
    get activeCount() { return live.length; },
    get stats() { return { active: live.length, clock: +fxU.value.toFixed(2), textures: texCache.size }; },
  };
}