// Soft particles: spray, smoke, fire and bubbles. Camera-facing quads drawn in three instanced batches. Under water they fade and glow like everything else (sea/water.js).
import * as THREE from 'three';
import { puffTexture } from './ocean.js';
import { seaCore, seaUniforms } from './sea/water.js';
import { bubbleTexture } from './sea/bubbles.js';
import { hull, halfAt } from '/shared/boats.js';
/** What comes out of the funnels: colour and thickness. Gas turbines are nearly clean, old steam plants and diesels are not, a reactor makes none */
const TURBINE = ['#8f9193', 0.2], STACK = { ford: null, nimitz: null, zumwalt: ['#a3a5a6', 0.12], kuznetsov: ['#1f1d1b', 0.46], sovremenny: ['#454039', 0.3], kirov: ['#6d6c69', 0.27], slava: ['#5b5955', 0.32], udaloy: ['#5f5d59', 0.29], krivak: ['#5b5955', 0.31], tarantul: ['#56534d', 0.33], stereg: ['#66645f', 0.27], gorshkov: ['#75746f', 0.22], freedom: ['#7c7c7a', 0.24], independence: ['#7c7c7a', 0.24] }, DIESEL = ['#4a4744', 0.34], WARSHIP = new Set(['burke', 'tico', 'spruance', 'perry']);
const C = new THREE.Color(), R = (a, b) => a + Math.random() * (b - a);
export class Pool {
  constructor(scene, map, add, MAX = 1100) { this.max = MAX;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('pa', this.a); g.setAttribute('pc', this.b); g.setAttribute('pr', this.c);
    this.u = { ...seaUniforms, wet: { value: 0 }, map: { value: map }, light: { value: new THREE.Color(1, 1, 1) }, fogC: { value: new THREE.Color() }, fogD: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: `${seaCore} uniform float wet; attribute vec4 pa,pc; attribute float pr; varying vec2 v; varying vec4 c; varying float d,w; varying vec3 T,I; void main(){ v=uv; c=pc; vec4 m=viewMatrix*vec4(pa.xyz,1.); float s=sin(pr),k=cos(pr); m.xy+=mat2(k,s,-s,k)*position.xy*pa.w; d=-m.z; gl_Position=projectionMatrix*m; w=wet*uSea[0].w; T=vec3(1.); I=vec3(0.);
      if(w>.5){ vec3 r=pa.xyz-seaCam; float l=length(r); r/=l; float z=max(-seaCam.y,0.); T=exp(-uSea[2].rgb*l); I=seaIn(r,l,z)*seaPhase(r,z); ${add ? '' : 'T*=mix(uSea[3].rgb*seaDay(-pa.y),vec3(uSea[3].g*seaDay(-pa.y).g),.42)*(4.2+2.4*max(dot(r,uSea[4].xyz),0.));'} c.a*=smoothstep(.2,2.,l); } }`, fragmentShader: `uniform sampler2D map; uniform vec3 light,fogC; uniform float fogD; varying vec2 v; varying vec4 c; varying float d,w; varying vec3 T,I; void main(){ vec4 t=texture2D(map,v); float a=t.a*c.a; if(a<.004) discard; vec3 q=c.rgb*t.rgb${add ? '*light' : '*(.72+.4*v.y)'}; if(w>.5) q=q*T${add ? '' : '+I'}; else { float f=1.-exp(-fogD*fogD*d*d); ${add ? 'a*=1.-f;' : 'q=mix(q*light,fogC,f);'} } gl_FragColor=vec4(q,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 4; this.g = g; g.instanceCount = 0; this.p = []; scene.add(this.m);
  }
  add(o) { if (this.p.length >= this.max) this.p.shift(); C.set(o.c || '#fff'); this.p.push({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, grow: 0, life: 1, s: 1, a: 1, r: Math.random() * 6, w: R(-0.3, 0.3), ...o, max: o.life || 1, cr: C.r * (o.k || 1), cg: C.g * (o.k || 1), cb: C.b * (o.k || 1) }); }
  update(dt, cam) {
    const P = this.p; let n = 0; for (const q of P) { q.life -= dt; if (q.life <= 0) continue; P[n++] = q; q.vy -= q.g * dt; const k = Math.max(0, 1 - q.drag * dt); q.vx *= k; q.vy *= k; q.vz *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.grow * dt; q.r += q.w * dt; if (q.om) { const c = Math.cos(q.om * dt), s = Math.sin(q.om * dt), dx = q.x - q.cx, dz = q.z - q.cz, k = 1 + (q.out || 0) * dt; q.x = q.cx + (dx * c - dz * s) * k; q.z = q.cz + (dx * s + dz * c) * k; q.om *= 1 - 0.3 * dt; } if (q.top && q.y > -0.4) q.life = Math.min(q.life, 0.15); if (q.sea && q.y < 0) q.life = Math.min(q.life, 0.12); } P.length = n;
    if (cam) { for (const q of P) q.d = (q.x - cam.x) ** 2 + (q.y - cam.y) ** 2 + (q.z - cam.z) ** 2; P.sort((a, b) => b.d - a.d); }
    for (let i = 0; i < n; i++) { const q = P[i], u = q.life / q.max; this.a.setXYZW(i, q.x, q.y, q.z, q.s); this.b.setXYZW(i, q.cr, q.cg, q.cb, q.soft ? q.a * Math.pow(u, 1.7) * Math.min(1, (1 - u) * 40 + 0.5) : q.a * Math.min(1, u * 1.8) * Math.min(1, (1 - u) * 12 + 0.2)); this.c.setX(i, q.r); } this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}
export class FX {
  constructor(scene) { const puff = puffTexture(true); this.lit = new Pool(scene, puff, false, 1300); this.hot = new Pool(scene, puff, true, 700); this.air = new Pool(scene, bubbleTexture(), false, 2600); this.haze = new Pool(scene, puff, false, 1000); this.all = [this.haze, this.lit, this.hot, this.air]; this.jobs = []; }
  light(env) { const m = env.mood, k = env.under; this.env = env; this.lit.u.light.value.copy(m.sun).multiplyScalar(0.19 * m.sunI).add(C.copy(m.hor).multiplyScalar(0.68)).lerp(C.copy(env.U.uFogCol.value).multiplyScalar(1.7), k); this.air.u.light.value.copy(this.lit.u.light.value); this.haze.u.light.value.copy(this.lit.u.light.value); this.hot.u.light.value.setScalar(Math.min(1, 1.7 / env.exposure)); for (const p of this.all) { p.u.wet.value = 1; p.u.fogC.value.copy(env.scene.fog.color); p.u.fogD.value = env.scene.fog.density; } }
  update(dt, cam) { for (let i = this.jobs.length; i--;) { const j = this.jobs[i]; j.t -= dt; j.f(dt, j); if (j.t <= 0) this.jobs.splice(i, 1); } if (this.env) this.boat(dt, cam); this.haze.update(dt, cam); this.lit.update(dt, cam); this.hot.update(dt); this.air.update(dt); }
  /** What our own boat does to the water: cavitation behind the pump-jet, air leaving the tanks, spray at the bow, spindrift in a storm. */
  boat(dt, cam) {
    const e = this.env, b = e.raw[0]; if (!b || e.hidden) { this.was = null; return; } const y = b.y ?? e.hullY, s = Math.abs(b.sp), fx = Math.sin(b.h), fz = -Math.cos(b.h), rate = this.was == null || dt <= 0 ? 0 : (y - this.was) / dt, up = this.up = (this.up || 0) + ((Math.abs(rate) > 12 ? 0 : rate) - (this.up || 0)) * Math.min(1, dt * 3), due = (k, n) => { this[k] = (this[k] || 0) + n * dt; const c = Math.floor(this[k]); this[k] -= c; return Math.min(c, 30); }; this.was = y;
    const mid = (hull.stern - hull.bow) / 2 - 3, aft = mid - hull.stern - 1, long = hull.len / 76, depth = -1.9 - y, at = (a, r, h) => [b.x + fx * a - fz * r, y + h, b.z + fz * a + fx * r];
    if (e.under > 0.02) {
      const cav = Math.min(1, Math.max(0, (s - 3.2) / 5)) * Math.exp(-Math.max(0, depth) / 45); for (let i = due('dC', 150 * cav); i--;) { const a = R(0, 6.28), q = R(0.4, 1.9), p = at(aft, Math.cos(a) * q + (hull.tail === 'twin' ? (i % 2 ? 3.9 : -3.9) : 0), hull.cy + Math.sin(a) * q), v = R(1, 3.5); this.air.add({ x: p[0], y: p[1], z: p[2], vx: -fx * v + R(-0.4, 0.4), vy: R(-0.3, 0.4), vz: -fz * v + R(-0.4, 0.4), g: -0.22, drag: 0.5, s: R(0.25, 0.7), grow: R(0.15, 0.4), life: R(1.6, 5) * (0.5 + cav), a: 0.5 * cav + 0.1, top: true }); }
      for (let i = due('dP', 16 * cav); i--;) { const p = at(aft - 1, R(-1.2, 1.2), hull.cy + R(-1.2, 1.2)); this.lit.add({ x: p[0], y: p[1], z: p[2], vx: -fx * 2, vz: -fz * 2, drag: 0.4, g: -0.05, s: R(0.9, 1.6), grow: 0.55, life: R(2.5, 5), a: 0.13 * cav, c: '#ffffff', top: true }); }
      const dive = depth > 0.2 && depth < 16 ? Math.min(1, Math.max(0, -up - 0.25) * 1.4) * (1 - depth / 18) : 0; for (let i = due('dV', 170 * dive); i--;) { const k = Math.floor(R(0, 4)), p = at([20, 11, -14, -24][k] * long + R(-0.6, 0.6), (Math.random() < 0.5 ? -1 : 1) * R(1, 1.9), 3.7); this.air.add({ x: p[0], y: p[1], z: p[2], vx: R(-0.5, 0.5), vy: R(1.5, 4.5), vz: R(-0.5, 0.5), g: -1, drag: 0.5, s: R(0.2, 0.55), grow: R(0.15, 0.5), life: R(1.5, 4), a: 0.6, top: true }); }
      const blow = depth > 0.5 ? Math.min(1, Math.max(0, up - 1.3) * 0.8) : 0; for (let i = due('dB', 200 * blow); i--;) { const r = Math.random() < 0.5 ? -1 : 1, p = at(R(-26, 23) * long, r * (hull.half - R(0.2, 1.5)), hull.cy + R(-3.2, -1)); this.air.add({ x: p[0], y: p[1], z: p[2], vx: -fz * r * R(0.4, 1.6), vy: R(1, 3.5), vz: fx * r * R(0.4, 1.6), g: -1.4, drag: 0.5, s: R(0.3, 0.8), grow: R(0.2, 0.6), life: R(1.5, 4.5), a: 0.6, top: true }); }
    } else {
      const wet = depth < 1.6 ? Math.min(1, Math.max(0, (s - 1.5) / 6)) * (0.6 + 0.5 * e.amp) : 0; for (let i = due('dS', 60 * wet); i--;) { const r = Math.random() < 0.5 ? -1 : 1, a = hull.bow - R(1.5, 11), w = halfAt(1.9, -a) + 0.9, x = b.x + fx * (a + mid) - fz * r * w, z = b.z + fz * (a + mid) + fx * r * w; this.lit.add({ x, y: e.height(x, z, e.U.uTime.value) * 0.6 + 0.1, z, vx: -fz * r * R(0.6, 2.6) + fx * s * 0.4, vy: R(0.8, 3.4) * (0.5 + wet), vz: fx * r * R(0.6, 2.6) + fz * s * 0.4, g: 6, drag: 0.5, s: R(0.06, 0.24), grow: R(0.4, 1.1), life: R(0.35, 0.8), a: R(0.06, 0.18), c: '#f2f7f8', sea: true }); }
      if (e.amp > 1.7 && cam) for (let i = due('dW', 46 * (e.amp - 1.5)); i--;) { const a = R(0, 6.28), d = R(4, 75), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, h = e.height(x, z, e.U.uTime.value); if (h < 0.42 * e.amp) continue; const v = R(6, 12); this.lit.add({ x, y: h + 0.1, z, vx: -0.86 * v, vy: R(0.3, 1.6), vz: -0.51 * v, g: 1.6, drag: 0.5, s: R(0.12, 0.45), grow: R(0.8, 1.8), life: R(0.6, 1.5), a: R(0.06, 0.2), c: '#e9eff1' }); }
    }
  }
  /** Exhaust of one funnel: hot and dark at the mouth, then bent aft by wind and speed until it thins out. f: the way she goes, v: her speed, far: how far away she is */
  exhaust(k, x, y, z, f, v, far, dt) {
    const q = k in STACK ? STACK[k] : WARSHIP.has(k) ? TURBINE : DIESEL; if (!q || Math.random() > dt * (far < 260 ? 15 : far < 700 ? 8 : 4)) return; const big = far < 260 ? 1 : far < 700 ? 1.35 : 1.9, work = 0.6 + 0.4 * Math.min(1, Math.abs(v) / 9), e = R(0.8, 1.15);
    this.haze.add({ x: x + R(-0.25, 0.25), y: y + 0.2, z: z + R(-0.25, 0.25), vx: f.x * v * 0.4 - 1.5 + R(-0.35, 0.35), vy: R(3.2, 4.8) * (0.7 + 0.3 * work), vz: f.z * v * 0.4 - 0.9 + R(-0.35, 0.35), g: 0.42, drag: 0.1, s: R(0.6, 0.85) * big, grow: R(0.7, 1.15) * big, life: R(6, 10), a: Math.min(0.8, q[1] * work * e * 1.45), soft: true, c: q[0] });
  }
  column(x, z, s = 1) { // water thrown up by an explosion
    for (let i = 0; i < 70 * s; i++) { const a = R(0, 6.28), v = R(0, 5) * s, up = R(6, 30) * Math.sqrt(s); this.lit.add({ x: x + Math.cos(a) * s, y: 0, z: z + Math.sin(a) * s, vx: Math.cos(a) * v, vy: up, vz: Math.sin(a) * v, g: 13, drag: 0.15, s: R(0.8, 2.4) * s, grow: 2.2 * s, life: R(1.6, 3.6), a: 0.75, c: '#f3f7f8', sea: true }); }
    for (let i = 0; i < 26 * s; i++) { const a = R(0, 6.28), v = R(6, 15) * s; this.lit.add({ x, y: 0.5, z, vx: Math.cos(a) * v, vy: R(1, 4), vz: Math.sin(a) * v, g: 2.5, drag: 1.1, s: R(1.5, 3) * s, grow: 2.6 * s, life: R(1.5, 3), a: 0.4, c: '#e9f1f3' }); }
  }
  blast(x, y, z, s = 1) {
    for (let i = 0; i < 30 * s; i++) { const a = R(0, 6.28), b = R(-0.2, 1.5), v = R(4, 20) * s; this.hot.add({ x, y: y + 1, z, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v, vz: Math.sin(a) * Math.cos(b) * v, g: 1, drag: 2.6, s: R(1.4, 3.6) * s, grow: 4 * s, life: R(0.3, 0.9), a: 0.8, k: R(2, 6), c: ['#ffd28a', '#ff9440', '#ff6420'][i % 3] }); }
    for (let i = 0; i < 22 * s; i++) { const a = R(0, 6.28), v = R(14, 34) * s; this.hot.add({ x, y: y + 1, z, vx: Math.cos(a) * v, vy: R(6, 24) * s, vz: Math.sin(a) * v, g: 10, drag: 0.4, s: R(0.12, 0.3), life: R(0.7, 1.9), k: 5, c: '#ffb054' }); }
    for (let i = 0; i < 34 * s; i++) { const a = R(0, 6.28); this.lit.add({ x: x + R(-2, 2) * s, y: y + R(1, 4), z: z + R(-2, 2) * s, vx: Math.cos(a) * R(1, 6), vy: R(4, 12) * s, vz: Math.sin(a) * R(1, 6), drag: 0.8, s: R(2, 4) * s, grow: 2.6, life: R(3, 8), a: 0.8, c: ['#16171a', '#2a2b2e', '#0f1012'][i % 3] }); }
  }
  /** Chunks of ship: dark, tumbling, trailing smoke */
  debris(x, y, z, n = 26, s = 1) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), v = R(6, 24) * s, up = R(12, 34) * s; for (let k = 0; k < 4; k++) this.lit.add({ x, y: y + 2, z, vx: Math.cos(a) * v * (1 - k * 0.03), vy: up * (1 - k * 0.04), vz: Math.sin(a) * v * (1 - k * 0.03), g: 12, drag: 0.1, s: k ? R(0.5, 1.1) * s : R(0.35, 0.9) * s, grow: k ? 1.3 : 0, life: R(1.6, 3.2), a: k ? 0.35 : 1, c: k ? '#3a3b3d' : '#0b0c0e', sea: true }); } }
  /** White ring racing outwards over the water */
  ring(x, z, s = 1) { for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283, v = 46 * s; this.lit.add({ x: x + Math.cos(a) * 3, y: 0.5, z: z + Math.sin(a) * 3, vx: Math.cos(a) * v, vz: Math.sin(a) * v, drag: 0.9, s: R(1.4, 2.4) * s, grow: 3 * s, life: R(1.1, 1.7), a: 0.55, c: '#f4f8f9' }); } }
  torpedoHit(x, z) {
    this.ring(x, z, 1); this.blast(x, 0, z, 1.9); this.debris(x, 3, z, 24, 1);
    for (let i = 0; i < 90; i++) { const a = R(0, 6.28), q = Math.random() ** 2, up = R(20, 52) * (1 - q * 0.5); this.lit.add({ x: x + Math.cos(a) * q * 7, y: 0, z: z + Math.sin(a) * q * 7, vx: Math.cos(a) * q * 9, vy: up, vz: Math.sin(a) * q * 9, g: 15, drag: 0.12, s: R(1.6, 4), grow: 4.2, life: R(2.2, 4.8), a: 0.8, c: i % 5 ? '#f3f7f8' : '#9aa3a6', sea: true }); }
    this.column(x, z, 1.3); setTimeout(() => { this.blast(x + R(-9, 9), 5, z + R(-9, 9), 1.5); this.debris(x, 6, z, 12, 0.8); }, R(900, 1500));
  }
  missileHit(x, y, z) { this.ring(x, z, 0.8); this.blast(x, y, z, 2.5); this.debris(x, y, z, 34, 1.15); setTimeout(() => this.blast(x + R(-8, 8), y + 2, z + R(-8, 8), 1.5), 650); for (let i = 0; i < 40; i++) setTimeout(() => this.smoke(x + R(-4, 4), y + R(0, 5), z + R(-4, 4), 4.5, '#121214', 0.8), i * 70); }
  // ---------- inside the boat ----------
  dust(z, n = 46) { for (let i = 0; i < n; i++) this.lit.add({ x: R(-1.7, 1.7), y: R(2.25, 2.5), z: z + R(-4, 4), vx: R(-0.12, 0.12), vy: R(-0.3, 0), vz: R(-0.12, 0.12), g: R(0.25, 1.1), drag: 0.9, s: R(0.012, 0.05), grow: R(0.02, 0.16), life: R(1.4, 4), a: R(0.16, 0.5), c: '#b9b5aa' }); }
  mist(x, y, z, n = 34, k = 1) { for (let i = 0; i < n; i++) this.lit.add({ x, y, z, vx: R(-0.9, 0.9) * k, vy: R(-0.3, 0.9) * k, vz: R(0.6, 3) * k, drag: 1.8, g: 0.1, s: R(0.06, 0.16), grow: R(0.25, 0.6), life: R(0.8, 2.6), a: R(0.12, 0.34), c: '#e4ebee' }); }
  sparks(x, y, z, n = 40) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), v = R(0.5, 3.2); this.hot.add({ x, y, z, vx: Math.cos(a) * v, vy: R(-0.5, 2.6), vz: Math.sin(a) * v, g: 7, drag: 0.4, s: R(0.006, 0.016), life: R(0.25, 0.9), k: 9, c: i % 3 ? '#ffc468' : '#fff0c8' }); } }
  /** A whale breathes out: a tall bushy jet of mist. ahead: it leans, as with sperm whales */
  spout(x, z, s = 1, lean = false) { this.jobs.push({ t: 0.75, f: () => { for (let i = 0; i < 4; i++) { const a = R(0, 6.28), v = R(0, 0.9) * s; this.lit.add({ x: x + R(-0.2, 0.2), y: 0.6, z: z + R(-0.2, 0.2), vx: Math.cos(a) * v + (lean ? 3 : 0.3), vy: R(6, 11.5) * Math.sqrt(s), vz: Math.sin(a) * v, g: 7.5, drag: 0.8, s: R(0.2, 0.5) * s, grow: 1.1 * s, life: R(1.4, 2.8), a: 0.5, c: '#f1f5f6' }); } } }); }
  splash(x, z, s = 0.35) { this.column(x, z, s); }
  deep(x, y, z) { this.burst(x, y, z, 1); }
  /** A gas bubble under water: a flash, a white ball that swells, falls back and breaks up into rising air. */
  burst(x, y, z, s = 1) {
    for (let i = 0; i < 14; i++) this.hot.add({ x, y, z, vx: R(-9, 9) * s, vy: R(-9, 9) * s, vz: R(-9, 9) * s, drag: 3, s: R(2, 5) * s, grow: 6 * s, life: R(0.1, 0.38), a: 0.75, k: R(3, 7), c: i % 3 ? '#fff1cf' : '#ffb870' });
    const ball = (n, v, f) => { for (let i = 0; i < n; i++) { const a = R(0, 6.28), u = R(-1, 1), q = Math.sqrt(1 - u * u), k = v * R(0.55, 1) * s; f(Math.cos(a) * q * k, u * k, Math.sin(a) * q * k); } };
    ball(60 * s, 15, (vx, vy, vz) => this.lit.add({ x, y, z, vx, vy, vz, drag: 2.7, g: -1.1, s: R(0.8, 2.1) * s, grow: R(0.5, 1.3) * s, life: R(1.1, 2.8), a: 0.55, k: 0.62 + 0.45 * vy / (15 * s) + R(-0.25, 0.3), c: '#ffffff', top: true }));
    ball(170 * s, 20, (vx, vy, vz) => this.air.add({ x, y, z, vx, vy, vz, k: R(0.8, 1.5), drag: 2.1, g: -1.7, s: R(0.35, 1.3) * s, grow: R(0.2, 0.7), life: R(1.5, 5), a: 0.75, top: true }));
    this.jobs.push({ t: 2.6, f: (dt, j) => { for (let i = 0; i < 2; i++) this.air.add({ x: x + R(-3, 3) * s, y: y + R(-1, 4) * s, z: z + R(-3, 3) * s, vx: R(-0.6, 0.6), vy: R(1, 4), vz: R(-0.6, 0.6), g: -1, drag: 0.6, s: R(0.3, 1) * s, grow: 0.4, life: R(2, 5), a: 0.2 + 0.2 * j.t, top: true }); } });
  }
  /** Torpedo on our own hull: the burst, torn plating falling away, oily smoke in the water, air pouring from the hole, and a dome of water above if it was shallow. */
  hullHit(x, y, z) {
    this.burst(x, y, z, 1.6); for (let i = 0; i < 26; i++) this.lit.add({ x, y, z, vx: R(-12, 12), vy: R(-4, 11), vz: R(-12, 12), drag: 1.7, g: 1.2, s: R(0.1, 0.4), life: R(2, 5), a: 1, c: '#0b0d0f' });
    for (let i = 0; i < 22; i++) this.lit.add({ x: x + R(-2, 2), y: y + R(-2, 2), z: z + R(-2, 2), vx: R(-3, 3), vy: R(-1, 2.5), vz: R(-3, 3), drag: 0.9, s: R(1.5, 3), grow: 1.1, life: R(3, 7), a: 0.3, c: '#1b2023', top: true });
    this.jobs.push({ t: 7, f: (dt, j) => { if (Math.random() < dt * 60) for (let i = 0; i < 2; i++) this.air.add({ x: x + R(-0.7, 0.7), y: y + R(-0.5, 0.8), z: z + R(-0.7, 0.7), vx: R(-1, 1), vy: R(1.5, 5), vz: R(-1, 1), g: -1, drag: 0.6, s: R(0.25, 0.8), grow: R(0.2, 0.6), life: R(2, 4.5), a: 0.1 * j.t, top: true }); } });
    if (y > -32) setTimeout(() => { this.ring(x, z, 0.7); this.column(x, z, 1.5); }, 120 - y * 22);
  }
  /** Acoustic countermeasure: a fizzing canister. Call it several times a second while it runs. */
  decoy(x, y, z) {
    // the gas leaves through the holes near the head and goes up, so that the turning body below it stays in sight
    for (let i = 0; i < 7; i++) { const a = R(0, 6.28), v = R(0.3, 1.5); this.air.add({ x: x + Math.cos(a) * 0.25, y: y + R(0.5, 1.3), z: z + Math.sin(a) * 0.25, vx: Math.cos(a) * v, vy: R(0.5, 1.8), vz: Math.sin(a) * v, drag: 0.9, g: -0.7, s: R(0.07, 0.34), grow: R(0.1, 0.34), life: R(1.6, 4.6), a: 0.6, top: true }); }
    this.lit.add({ x, y: y + 1.6, z, vx: R(-0.6, 0.6), vy: R(0.6, 1.5), vz: R(-0.6, 0.6), drag: 0.7, g: -0.3, s: R(0.4, 0.8), grow: R(0.5, 0.9), life: R(1.6, 3.2), a: 0.2, c: '#ffffff', top: true });
  }
  /** The swirl a boat leaves when it turns hard at speed: a slow whirl of churned water and fine air that holds together for a while. */
  knuckle(x, y, z) {
    const way = Math.random() < 0.5 ? -1 : 1, sw = (pool, n, o) => { for (let i = 0; i < n; i++) { const q = Math.sqrt(Math.random()), r = 0.6 + q * 8.5, arm = Math.floor(R(0, 3)) * 2.0944 + R(-0.5, 0.5) * (1.3 - q * 0.6) - way * r * 0.42; pool.add({ x: x + Math.cos(arm) * r, y: y + R(-2.4, 2.4) * (1 - q * 0.55), z: z + Math.sin(arm) * r, cx: x, cz: z, om: way * 2.3 / (0.7 + r * 0.24), out: R(0, 0.09), vy: R(-0.25, 0.35), drag: 0.2, ...o(q) }); } };
    sw(this.air, 260, (q) => ({ g: -0.06, s: R(0.3, 1.05), grow: R(0.05, 0.22), life: R(3, 9), a: 0.55 - q * 0.25, top: true })); sw(this.lit, 46, (q) => ({ s: R(1.6, 3.4), grow: 0.35, life: R(3.5, 8.5), a: 0.17 - q * 0.06, c: '#ffffff', top: true }));
  }
  /** Ballast tanks venting at the surface: a tall white jet that leans with the wind and comes down as mist. */
  vent(x, y, z) {
    const jet = (n, k) => { for (let i = 0; i < n; i++) { const q = Math.random(); this.lit.add({ x: x + R(-0.25, 0.25), y: y + R(0, 0.5), z: z + R(-0.25, 0.25), vx: R(-1, 1) - 1.2 * q, vy: R(8, 21) * k, vz: R(-1, 1) - 0.7 * q, g: 8.5, drag: 0.55, s: R(0.18, 0.6), grow: R(0.8, 1.9), life: R(1, 2.6), a: R(0.3, 0.65), k: R(0.95, 1.25), c: '#f4f8f9', sea: true }); if (q < 0.3) this.lit.add({ x, y: y + R(1, 7) * k, z, vx: R(-2.4, -0.6), vy: R(0.5, 3.5), vz: R(-1.6, -0.2), g: 0.9, drag: 0.5, s: R(0.8, 1.8), grow: R(0.9, 1.9), life: R(1.6, 3.6), a: R(0.05, 0.13), c: '#eef4f6' }); } }; if (this.jobs.filter((j) => j.vent).length > 7) return;
    jet(14, 1); this.jobs.push({ vent: true, t: 1.7, acc: 0, f: (dt, j) => { j.acc += dt * 110; const n = Math.min(8, Math.floor(j.acc)); j.acc -= n; jet(n, Math.min(1, 0.35 + j.t * 0.5)); } });
  }
  muzzle(x, y, z) { for (let i = 0; i < 9; i++) this.hot.add({ x, y, z, vx: R(-3, 3), vy: R(-1, 3), vz: R(-3, 3), drag: 4, s: R(0.8, 2), grow: 3, life: R(0.06, 0.18), k: 5, c: '#ffc070' }); for (let i = 0; i < 12; i++) this.lit.add({ x, y, z, vx: R(-3, 3), vy: R(0, 2.4), vz: R(-3, 3), drag: 1.5, s: R(0.7, 1.4), grow: 1.8, life: R(1, 2.8), a: 0.4, c: '#a9a9a6' }); }
  smoke(x, y, z, s = 1, c = '#4a4a4c', a = 0.5) { this.lit.add({ x, y, z, vx: R(-0.5, 0.5), vy: R(1.4, 2.8), vz: R(-0.5, 0.5), drag: 0.12, s: s * R(0.7, 1.1), grow: s * 0.75, life: R(4, 7), a, c }); }
  flame(x, y, z, s = 1) { this.hot.add({ x: x + R(-s, s), y, z: z + R(-s, s), vy: R(2, 6), s: s * R(0.9, 1.8), life: R(0.4, 0.9), a: 0.7, k: R(1.5, 4), c: Math.random() < 0.5 ? '#ff7a2a' : '#ffb050' }); }
  bubble(x, y, z, s = 0.3) { for (let i = 0; i < 2; i++) this.air.add({ x: x + R(-0.3, 0.3) * (1 + s), y: y + R(-0.3, 0.3) * (1 + s), z: z + R(-0.3, 0.3) * (1 + s), vx: R(-0.3, 0.3), vy: R(0.2, 1), vz: R(-0.3, 0.3), g: -0.3, drag: 0.5, s: R(0.5, 1.3) * s, grow: s * 0.45, life: R(1.4, 3.6), a: 0.6, top: true }); if (Math.random() < 0.3) this.lit.add({ x, y, z, vy: 0.3, s: R(0.6, 1.1) * s, grow: s * 0.7, life: R(1.2, 2.6), a: 0.2, c: '#ffffff', top: true }); }
  foam(x, z, s) { this.lit.add({ x: x + R(-1, 1), y: 0.15, z: z + R(-1, 1), s, grow: 0.5, life: 2.4, a: 0.35, c: '#ffffff' }); }
}
