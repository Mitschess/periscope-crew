// What climbing looks like: two hands on the rungs, and the steel shaft up through the sail with its hatch.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { BRIDGE, LADDER } from '/shared/world.js';
import { RUNGS, TRUNK_TOP } from '/shared/ladders.js';
const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), X = LADDER.x - 0.3, Z = LADDER.z;

const V = THREE.Vector3, basis = (y, z) => { _y.copy(y).normalize(); _z.copy(z).addScaledVector(_y, -z.dot(_y)).normalize(); _x.crossVectors(_y, _z); return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }, _x = new V(), _y = new V(), _z = new V(), _m = new THREE.Matrix4(), _p = new V(), _t = new V(), _u = new V();

/** Turns a hand so that its thumb points along y and the forearm along z */
export const handTo = (y, z) => basis(y, z);
/** Which rung each hand holds for eyes at this height. i: 0 left, 1 right. off: how far the hand is from the ladder on its way to the next rung. */
function grip(L, y, i) { const want = (y - L.y0) / L.s, n = Math.floor((want - i) / 2) * 2 + i, N = Math.floor((L.top - L.y0) / L.s + 0.001), a = Math.min(n - 2, N), b = Math.min(n, N), k = a === b ? 1 : clamp((want - n) / 2 / 0.42), m = ease(k); return { y: L.y0 + (a + (b - a) * m) * L.s, off: Math.sin(m * PI), n: b, k }; }
/** How a hand lets go of something and takes hold again while k runs from 0 to 1: 0 closed, 1 loose, 2 open */
const fingers = (k) => (k <= 0.02 || k >= 0.97 ? 0 : k < 0.14 || k > 0.84 ? 1 : 2);

// Turning the hatch wheel. Every hand pulls the rim round for PULL degrees, lets go, and reaches back while the other one pulls. All of it follows from how far the hatch is, so it runs backwards just as well.
const TURNS = 420, PULL = 80, BACK = 40, REACH = 0.1, DONE = 0.72, LET_GO = 0.5, TILT = 1.45;
/** v: 0 shut .. 1 open -> how far the wheel is turned (degrees) and the lid is up (0..1) */
export function hatchAt(v) { const u = clamp((v - REACH) / (DONE - REACH)), step = (PULL + BACK) / 2 / (2 * PI); return { turn: u * TURNS - Math.sin(u * TURNS / step) * 0.6 * step, up: ease(clamp((v - DONE) / (1 - DONE))) }; }

/** On the bridge there is no ladder: the hands come from in front of you and go back there. */
const NO_RUNGS = { at: () => [0.75, 0], yaw: PI / 2, s: 0.01, y0: 0.35, top: 0.36 };
/** Your two hands on a ladder. Each has three shapes, a closed, a loose and an open one. The bar that a hand holds always runs through the middle of its fist. */
export class ClimbHands {
  constructor() { this.g = [new THREE.Group(), new THREE.Group()]; this.last = [null, null]; this.w = 0; this.heave = 0; }
  /** make(pose, mirror) gives one hand with its arm */
  fill(make) { this.g.forEach((g, i) => { g.clear(); for (const k of ['grip', 'loose', 'open']) { const m = make(k, i === 0); m.visible = false; g.add(m); } g.visible = false; }); }
  /** eye: height of the eyes. rung() is called when a hand takes hold. wheel: { x, y, z, r, hx, v } while the hands work the hatch wheel; hx: where its hinge is, v: how far the hatch is. */
  update(dt, p, parent, eye, rung, wheel) {
    const L = p?.rungs ?? (wheel?.top || (this.at?.top && this.w > 0 && !p) ? NO_RUNGS : null), H = wheel && hatchAt(wheel.v), on = wheel && H.up < LET_GO; if (wheel) this.at = { ...wheel, ...H }; this.w = clamp(this.w + (on ? dt / 0.34 : -dt / 0.4)); const w = ease(this.w); this.heave = w * (this.at ? Math.sin(this.at.turn / (PULL + BACK) * 4 * PI) : 0) * (on && H.turn > 1 ? 1 : 0);
    this.g.forEach((g, i) => {
      g.visible = !!L; if (!L) { this.last[i] = null; return; } if (g.parent !== parent) parent.add(g); const s = i ? 1 : -1, h = grip(L, eye + 0.34, i), [x, z] = L.at(h.y), c = Math.cos(L.yaw), n = Math.sin(L.yaw), b = 0.004 + h.off * 0.1; let shape = fingers(h.k);
      // on a rung: thumb inwards, forearm down and towards you
      g.position.set(x + s * 0.13 * c + b * n, h.y + h.off * 0.03, z - s * 0.13 * n + b * c); _t.set(-s * c, 0, s * n); _u.set(n * 0.62, -0.78, c * 0.62); g.quaternion.copy(basis(_t, _u));
      if (this.w > 0 && this.at) {
        const W = this.at, f = (((W.turn + (i ? 0 : 60)) % (PULL + BACK)) + PULL + BACK) % (PULL + BACK), back = f > PULL ? (f - PULL) / BACK : 0, k = ease(clamp((back - 0.16) / 0.66)), a = (W.top ? -s : s) * PI / 2 + ((back ? PULL / 2 - k * PULL : f - PULL / 2) * PI) / 180, lift = Math.sin(k * PI), r = W.r + lift * 0.05, C = Math.cos(TILT * W.up), N = Math.sin(TILT * W.up), T = W.top ? -1 : 1;
        _p.set(Math.cos(a) * r + W.x - W.hx, -T * lift * 0.055 + W.y - W.hy, Math.sin(a) * r); _p.set(W.hx + _p.x * C - _p.y * N, W.hy + _p.x * N + _p.y * C, W.z + _p.z);   // the lid carries the wheel, and the wheel carries the hands
        _t.set(-Math.sin(a) * s * T, 0, Math.cos(a) * s * T); _t.set(_t.x * C, _t.x * N, _t.z); if (W.top) _u.set(W.ex - _p.x, W.ey - 0.3 - _p.y, W.ez - s * 0.24 - _p.z); else _u.set(0.12, -1, s * 0.1); if (W.top) { _u.normalize(); _t.addScaledVector(_u, -_t.dot(_u)); } const q = basis(_t, _u), reach = Math.sin(w * PI) * 0.06 * T; g.position.lerp(_p, w); g.position.y -= reach; g.quaternion.slerp(q, w); shape = w >= 0.995 ? fingers(back) : w > 0.02 ? (w > 0.86 || w < 0.14 ? 1 : 2) : shape;
      }
      g.children.forEach((m, j) => { m.visible = j === shape; }); if (this.last[i] !== null && this.last[i] !== h.n) rung?.(); this.last[i] = h.n;
    });
  }
}

/** Lamp light inside the shaft, painted into its own copies of the materials: real lamps would cost light everywhere else. */
const LAMPS = [4.1, 6.3, 8.1], lit = new Map();
function lamplight(group, near) {
  group.traverse((o) => { if (!o.isMesh || o.material.isMeshBasicMaterial) return; const key = o.material.uuid + near; let w = lit.get(key);
    if (!w) { const m = o.material; w = m.clone(); const first = m.onBeforeCompile, name = m.customProgramCacheKey.call(m); w.customProgramCacheKey = () => 'shaft' + near + name; w.onBeforeCompile = (s, r) => { first.call(m, s, r);
      if (near) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;');
      const pool = near ? LAMPS.map((y) => `exp(-2.6*dot(vL-vec3(${(X - 0.25).toFixed(3)},${y.toFixed(2)},${(Z - 0.29).toFixed(3)}),vL-vec3(${(X - 0.25).toFixed(3)},${y.toFixed(2)},${(Z - 0.29).toFixed(3)})))`).join('+') : '.8'; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + (near ? '\nvarying vec3 vL;' : '')).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.9,.74)*(.24+.85*(${pool}))*(.55+.45*abs(normal.z));`); }; lit.set(key, w); }
    o.material = w; });
  return group;
}

/** The round way up through the sail: a steel tube with a ladder and lamps, and the bridge hatch at the end. Seen from inside only. */
export function buildTrunk() {
  const g = new THREE.Group(), x = X, z = Z, y0 = 2.6, h = TRUNK_TOP - y0, k = new Kit(0), s0 = RUNGS.main.s, wall = new THREE.CylinderGeometry(0.44, 0.44, h, 40, 1, true).toNonIndexed(), p = wall.attributes.position, q = wall.attributes.normal;
  for (let i = 0; i < p.count; i += 3) for (const a of [p, q]) for (let c = 0; c < 3; c++) { const v = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, v); } for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), 0, -q.getZ(i));
  k.add(wall, 'paint', '#b3b9b2', x, y0 + h / 2, z); for (let y = 3.3; y < TRUNK_TOP - 0.3; y += 1.3) k.add(new THREE.TorusGeometry(0.435, 0.022, 8, 40).rotateX(PI / 2), 'paint', '#7c8588', x, y, z);
  for (const s of [-1, 1]) k.rod('metal', '#b9bebe', 0.02, [x + 0.32, y0, z + s * 0.2], [x + 0.32, TRUNK_TOP - 0.1, z + s * 0.2], 10); for (let i = 9; i * s0 < TRUNK_TOP - 0.12; i++) k.rod('metal', '#aab0af', 0.014, [x + 0.3, i * s0, z - 0.2], [x + 0.3, i * s0, z + 0.2], 10);
  for (const [a, r] of [[2.3, 0.02], [2.55, 0.014], [2.72, 0.014]]) k.rod('paint', '#26292b', r, [x + Math.cos(a) * 0.4, y0, z + Math.sin(a) * 0.4], [x + Math.cos(a) * 0.4, y0 + h, z + Math.sin(a) * 0.4], 8);
  for (const y of [4.1, 6.3, 8.1]) { k.cyl('paint', '#59636a', 0.05, 0.05, 0.05, x - 0.27, y, z - 0.31, [0, 0.85, PI / 2], 16); k.ball('glow', '#ffe9c4', 0.045, x - 0.25, y, z - 0.29); }
  // the seat of the hatch
  k.add(new THREE.RingGeometry(0.335, 0.45, 44).rotateX(PI / 2), 'paint', '#8f958e', x, TRUNK_TOP, z); k.add(new THREE.TorusGeometry(0.34, 0.02, 8, 44).rotateX(PI / 2), 'metal', '#b9bebe', x, TRUNK_TOP - 0.005, z); for (let i = 0; i < 8; i++) k.cyl('metal', '#70787a', 0.014, 0.014, 0.02, x + Math.cos(i * PI / 4 + 0.39) * 0.39, TRUNK_TOP - 0.01, z + Math.sin(i * PI / 4 + 0.39) * 0.39, null, 6);
  g.add(lamplight(k.build({ room: true, cast: false }), true)); 
  // what you see through the open hatch: the walls of the bridge around it, and the real sky above them. In here +x is towards the bow.
  const sky = new THREE.Group(), y1 = TRUNK_TOP + 0.12, y2 = y1 + 1.12, hz = (BRIDGE.z0 + BRIDGE.z1) / 2 + 0.36, bow = x + hz - BRIDGE.z0, aft = x - (BRIDGE.z1 - hz), half = BRIDGE.w, pane = new THREE.PlaneGeometry(6, 6).rotateX(PI / 2).translate(x, y2 + 0.05, z), air = new THREE.ShaderMaterial({ uniforms: { uSky: { value: null }, uH: { value: 0 } }, vertexShader: 'varying vec3 vD; void main(){ vec4 p=modelMatrix*vec4(position,1.); vD=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'uniform samplerCube uSky; uniform float uH; varying vec3 vD; void main(){ float c=cos(uH),s=sin(uH); vec3 d=normalize(vec3(vD.z*c+vD.x*s,vD.y*.42,vD.z*s-vD.x*c)); gl_FragColor=vec4(textureLod(uSky,d,0.).rgb,1.); }' }), steel = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  { const at = [], col = [], idx = [], ring = [[aft, z - half, 0.8], [bow, z - half, 0.8], [bow, z - half, 0.62], [bow, z + half, 0.62], [bow, z + half, 1], [aft, z + half, 1], [aft, z + half, 0.7], [aft, z - half, 0.7]]; for (let i = 0; i < 8; i += 2) for (const [a, b] of [[ring[i], ring[i + 1]]]) { const n = at.length / 3; at.push(a[0], y1, a[1], b[0], y1, b[1], b[0], y2, b[1], a[0], y2, a[1]); for (const v of [0.1, 0.1, 0.34, 0.34]) col.push(v * a[2], v * a[2] * 1.07, v * a[2] * 1.12); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); w.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); w.setIndex(idx); sky.add(new THREE.Mesh(pane, air), new THREE.Mesh(w, steel)); } g.add(sky);
  // lid, its hand wheel and the eight dogs that the wheel pulls in
  const l = new Kit(0.004); l.cyl('paint', '#a3a9a2', 0.335, 0.335, 0.05, -0.34, 0.03, 0, null, 44); l.add(new THREE.TorusGeometry(0.3, 0.016, 8, 44).rotateX(PI / 2), 'paint', '#1b1f22', -0.34, 0.006, 0); l.cyl('paint', '#7d8580', 0.062, 0.085, 0.04, -0.34, -0.012, 0, null, 28); l.cyl('metal', '#70787a', 0.03, 0.036, 0.075, -0.34, -0.05, 0, null, 20); l.box('metal', '#8b9394', 0.1, 0.04, 0.14, -0.03, 0.02, 0); const lid = lamplight(l.build({ room: true, cast: false }), false), hinge = new THREE.Group(); hinge.position.set(x - 0.34, TRUNK_TOP, z); hinge.add(lid);
  const R0 = 0.165, w = new Kit(0.002); w.add(new THREE.TorusGeometry(R0, 0.0125, 12, 56).rotateX(PI / 2), 'paint', '#9b2d20', 0, 0, 0); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; w.rod('paint', '#9b2d20', 0.0105, [0, 0.012, 0], [Math.cos(a) * R0, 0, Math.sin(a) * R0], 10); } w.cyl('metal', '#a9afb0', 0.018, 0.018, 0.1, 0, 0.045, 0, null, 14); w.cyl('paint', '#9b2d20', 0.036, 0.03, 0.03, 0, 0.01, 0, null, 24); w.cyl('metal', '#c6cbca', 0.017, 0.017, 0.016, 0, -0.01, 0, null, 6); const wheel = lamplight(w.build({ room: true, cast: false }), false); wheel.position.set(-0.34, -0.1, 0); hinge.add(wheel);
  const arm = new THREE.Group(); arm.rotation.y = PI; arm.add(...hinge.children); hinge.add(arm); const d = new Kit(0.003); d.box('metal', '#b9bebe', 0.13, 0.018, 0.035, 0.235, -0.004, 0); const one = lamplight(d.build({ room: true, cast: false }), false), dogs = Array.from({ length: 6 }, (_, i) => { const a = new THREE.Group(), m = one.clone(); a.add(m); a.position.x = -0.34; a.rotation.y = i * PI / 3 + 0.5; a.userData.m = m; arm.add(a); return a; }); g.add(hinge);
  /** v: 0 shut and locked .. 1 open. The wheel turns first, then the lid goes up. */
  g.userData = { day(cube, h, tint) { air.uniforms.uSky.value = cube; air.uniforms.uH.value = h; const l = (tint.r + tint.g + tint.b) / 3; steel.color.setRGB(l, l, l).lerp(tint, 0.25); }, wheel: { x, y: TRUNK_TOP - 0.1, z, r: R0, hx: x - 0.34, hy: TRUNK_TOP, v: 0 }, open(v) { const q = hatchAt(v); g.userData.wheel.v = v; wheel.rotation.y = -q.turn * PI / 180; for (const a of dogs) a.userData.m.position.x = -0.1 * ease(clamp(q.turn / TURNS)); hinge.rotation.z = q.up * TILT; sky.visible = q.up > 0.001; } }; g.userData.open(0); g.visible = false; return g;
}
