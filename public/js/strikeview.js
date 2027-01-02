// What you see of the last job: two locks in the control room, the order on paper, the big missile, the empty base and what becomes of it.
import * as THREE from 'three';
import { Kit, sign } from './kit.js';
import { revolve, wing } from './ships/parts.js';
import { Nuke } from './nuke.js';
import { handTo } from './climb.js';
import { HALF_W, groundHeight, fwd, clamp } from '/shared/world.js';
import { LOCKS, TARGET, WINDOW, SLOW } from '/shared/strike.js';
import { silo } from '/shared/boats.js';
const PI = Math.PI, _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** A steel box with one key. +z looks out of the wall. */
function lock(title) {
  const g = new THREE.Group(), k = new Kit(0.005), add = (q, o = { room: true, cast: false }) => { const m = q.build(o); return m; };
  k.box('paint', '#2b3033', 0.34, 0.44, 0.02, 0, 0, 0.01); k.box('paint', '#5d6a5f', 0.27, 0.34, 0.1, 0, -0.005, 0.07); k.box('paint', '#1a1d1f', 0.215, 0.215, 0.006, 0, -0.045, 0.122); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.cyl('metal', '#9aa1a1', 0.011, 0.011, 0.012, a * 0.15, b * 0.2, 0.024, [PI / 2, 0, 0], 6); k.cyl('metal', '#80888a', 0.007, 0.007, 0.008, a * 0.12, b * 0.155 - 0.005, 0.122, [PI / 2, 0, 0], 6); }
  k.cyl('metal', '#c8a558', 0.041, 0.044, 0.022, 0, -0.05, 0.132, [PI / 2, 0, 0], 32); k.cyl('metal', '#e0c27a', 0.03, 0.03, 0.01, 0, -0.05, 0.146, [PI / 2, 0, 0], 28); k.cyl('metal', '#8a9293', 0.03, 0.034, 0.03, 0, 0.18, 0.07, null, 20); k.rod('metal', '#8a9293', 0.014, [0.09, 0.16, 0.05], [0.09, 0.95, 0.03], 10); g.add(add(k));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.205, 0.205), new THREE.MeshStandardMaterial({ map: dialFace(), roughness: 0.6 })); face.position.set(0, -0.045, 0.1262); g.add(face);
  const t = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.05), new THREE.MeshStandardMaterial({ map: sign(title, { w: 512, h: 106, bg: '#f0ede2', fg: '#1c2226', font: '700 60px "Barlow Condensed"', border: false }), roughness: 0.7 })); t.position.set(0, 0.115, 0.1215); g.add(t);
  const q = new Kit(0.002); q.cyl('metal', '#d7dbda', 0.0065, 0.0065, 0.05, 0, 0, 0.02, [PI / 2, 0, 0], 14); q.add(new THREE.TorusGeometry(0.02, 0.0055, 10, 28), 'metal', '#d7dbda', 0, 0, 0.066); q.box('metal', '#d7dbda', 0.012, 0.03, 0.005, 0, 0, 0.046); const key = new THREE.Group(); key.add(add(q)); key.position.set(0, -0.05, 0.15); g.add(key);
  const tag = new Kit(0.002); tag.box('cloth', '#b3261a', 0.03, 0.085, 0.004, 0, -0.085, 0); tag.rod('metal', '#9aa1a1', 0.0022, [0, 0, 0], [0, -0.045, 0], 6); const hang = new THREE.Group(); hang.add(add(tag)); hang.position.set(0, -0.07, 0.216); g.add(hang);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.029, 20, 14), new THREE.MeshBasicMaterial({ color: '#2a1a08' })); lamp.position.set(0, 0.212, 0.07); lamp.scale.y = 1.25; g.add(lamp); return { g, key, hang, lamp };
}
let face = null; function dialFace() {
  if (face) return face; const c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, 320, 320); g.translate(160, 168); g.lineCap = 'round'; g.strokeStyle = '#8f9a9c'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 104, -PI / 2, 0); g.stroke(); g.strokeStyle = '#d8402c'; g.lineWidth = 9; g.beginPath(); g.moveTo(92, 0); g.lineTo(116, 0); g.stroke(); g.strokeStyle = '#e9ecea'; g.beginPath(); g.moveTo(0, -92); g.lineTo(0, -116); g.stroke(); g.textAlign = 'center'; g.font = '700 38px "Barlow Condensed"'; g.fillStyle = '#e9ecea'; g.fillText('SAFE', 0, -124); g.save(); g.translate(132, 0); g.rotate(PI / 2); g.fillStyle = '#ff6a50'; g.fillText('LAUNCH', 0, 4); g.restore(); face = new THREE.CanvasTexture(c); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8; return face;
}
/** The big one, nose towards -z like the others */
function missile() {
  const k = new Kit(0.01), L = 13, r = 0.74; k.add(revolve([[-L / 2, 0.001], [-L / 2 + 0.06, 0.16], [-L / 2 + 0.4, 0.42], [-L / 2 + 1.1, 0.66], [-L / 2 + 1.7, r], [L / 2 - 0.5, r], [L / 2 - 0.45, r * 0.9], [L / 2, r * 0.86], [L / 2, 0.001]], 40, 2.2), 'paint', '#d3d5cf'); for (const [z, w, c] of [[-L / 2 + 1.9, 0.16, '#a3261a'], [-1.6, 0.1, '#2c3236'], [2.2, 0.1, '#2c3236'], [L / 2 - 1.1, 0.5, '#2c3236']]) k.add(revolve([[z, r * 1.006], [z + w, r * 1.006]], 40, 1), 'paint', c); k.add(revolve([[L / 2 - 0.1, 0.34], [L / 2 + 0.55, 0.52], [L / 2 + 0.5, 0.48], [L / 2 - 0.1, 0.3]], 30, 1), 'metal', '#4a4f52');
  for (const s of [-1, 1]) k.box('paint', '#b9bcb5', 0.1, 0.1, L - 3.4, s * r * 0.96, 0, 0.3); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.add(wing(0.9, 0.6, 0.36, 0.05, 0.3), 'paint', '#4a4f52', Math.cos(a) * r, Math.sin(a) * r, L / 2 - 1, [0, 0, a]); }
  const g = k.build(), hot = (c, i, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), f = new THREE.Group(); f.add(new THREE.Mesh(new THREE.ConeGeometry(0.75, 9, 20, 1, true).rotateX(PI / 2).translate(0, 0, 4.4), hot('#ff9a48', 4, 0.6)), new THREE.Mesh(new THREE.ConeGeometry(0.4, 5, 18, 1, true).rotateX(PI / 2).translate(0, 0, 2.4), hot('#fff0cf', 8, 0.9))); f.position.z = L / 2 + 0.4; g.add(f); g.userData.flame = f; g.userData.tail = L / 2; g.rotation.order = 'YXZ'; return g;
}
/** An old radar station. Nobody lives there any more. */
function base() {
  const k = new Kit(0.03), y = (x, z) => groundHeight(TARGET.x + x, TARGET.z + z), c = '#b9b7ab', d = '#6d7168', put = (x, z, w, h, l, col) => { const q = y(x, z); k.box('concrete', col, w, h + 8, l, x, q + h / 2 - 4, z); k.box('paint', d, w + 0.6, 0.4, l + 0.6, x, q + h + 0.2, z); return q + h; };
  let q = put(0, 0, 16, 7, 12, c); k.cyl('concrete', c, 5, 5.4, 4, 0, q + 2, 0, null, 30); k.add(new THREE.SphereGeometry(7.4, 36, 22), 'paint', '#e6e6de', 0, q + 9, 0); q = put(-26, 12, 20, 5, 9, '#a5a397'); for (let i = 0; i < 4; i++) k.box('void', '#14181a', 2.2, 1.6, 0.2, -33 + i * 4.6, q - 2.2, 16.55); put(24, 16, 12, 4, 16, '#a5a397');
  { const x = 30, z = -14, b = y(x, z); k.cyl('concrete', c, 2, 2.4, 9, x, b + 1, z, null, 20); k.add(new THREE.SphereGeometry(8, 30, 12, 0, PI * 2, 0, 0.9).rotateX(2.2), 'metal', '#c9ccc8', x, b + 15, z - 2); k.rod('metal', '#7b8284', 0.25, [x, b + 5, z], [x, b + 11, z + 1], 8); }
  { const x = -20, z = -16, b = y(x, z); for (const [a, e] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) k.rod('metal', '#b5482f', 0.22, [x + a, b - 2, z + e], [x, b + 42, z], 6); for (let h = 4; h < 40; h += 6) { const w = 2 * (1 - h / 44); for (const [a, e, i, o] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) k.rod('metal', '#d8d6cc', 0.1, [x + a * w, b + h, z + e * w], [x + i * w, b + h + 3, z + o * w], 5); } k.ball('glow', '#ff3b22', 0.5, x, b + 42.4, z); }
  const g = k.build(); g.position.set(TARGET.x, 0, TARGET.z); return g;
}

export class StrikeView {
  constructor(world, inside, env, fx, sound) { Object.assign(this, { world, inside, env, fx, sound, on: false, burnt: false, last: null }); this.nuke = new Nuke(world); }
  build() { this.locks = {}; for (const [k, L] of Object.entries(LOCKS)) { const q = this.locks[k] = lock(k === 'keyA' ? 'CAPTAIN' : 'WEAPONS'); q.g.position.set(Math.sign(L.x) * (HALF_W - 0.03), L.y, L.z); q.g.rotation.y = L.yaw; q.a = 0; this.inside.add(q.g); } this.rocket = missile(); this.rocket.visible = false; this.world.add(this.rocket); this.base = base(); this.world.add(this.base); }
  /** The wood on that island: gone, or back again */
  burn(v) { if (this.burnt === v) return; this.burnt = v; this.env.land.burn(v ? TARGET : null); }
  event(e) {
    const A = this.sound, fx = this.fx; switch (e.e) {
      case 'order2': A.bell(); for (let i = 0; i < 14; i++) A.noise(3200, 1500, 0.04, 0.12, 'bandpass', 0.5 + i * 0.07); break; case 'digit': A.blip(520 + e.n * 90); break; case 'armed': A.good(); A.clunk(0.8); break; case 'silo': A.hydraulic(6.5, 1); A.clunk(1); A.noise(500, 160, 5, 0.2); break; case 'silo2': A.clunk(1); A.good(); break; case 'key': A.clunk(0.9); A.blip(980); break; case 'count': A.alarm(); break;
      case 'bigshot': A.launch(); A.noise(900, 70, 3.2, 0.8); A.tone(62, 30, 2.6, 0.5); A.breakup(0.35); break; case 'ignite3': A.rocket(1); A.noise(700, 90, 7, 0.45, 'lowpass', 0.2); fx.splash(e.x, e.z, 2.4); fx.ring(e.x, e.z, 1); fx.blast(e.x, e.y - 4, e.z, 1.6); break;
      case 'nuke': this.nuke.start(e.x, Math.max(4, groundHeight(e.x, e.z)), e.z); this.nuked = true; break; case 'shock': A.boom(1); A.breakup(0.8); A.noise(160, 38, 9, 0.9); A.tone(44, 24, 6, 0.5); A.creak(); break;
    }
  }
  /** s: the snapshot, sub: our boat outside. Returns how bright the flash is now. */
  update(dt, s, sub, cam) {
    const B = s.big; if (B && !this.locks) this.build(); if (!this.locks) return 0; const open = B ? B.silo : 0, busy = !!B && B.k !== 'hit';
    for (const k of ['keyA', 'keyB']) { const L = this.locks[k], to = B ? (k === 'keyA' ? B.a : B.b) : 0; L.g.visible = !!B; L.a += (to - L.a) * Math.min(1, dt * 14); L.key.rotation.z = -L.a * PI / 2; L.hang.position.set(0, -0.05 - 0.02, 0.216); L.hang.rotation.z = Math.sin(s.time * 2.2) * 0.02 - Math.sin(L.a * PI) * 0.35; const on = B && ['count', 'fly'].includes(B.k) ? '#ff2a12' : B?.k === 'arm' && open >= 1 ? (to >= 1 ? '#52e08a' : Math.sin(s.time * 7) > 0 ? '#ffb02e' : '#4a3208') : '#2a1a08'; L.lamp.material.color.set(on).multiplyScalar(on === '#2a1a08' ? 1 : 2.2); }
    sub.silos.forEach((q, i) => q.open(B && i === B.n ? open : 0)); this.base.visible = busy; this.burn(!!B && B.k === 'hit'); if (this.nuke.t >= 0 && !B) this.nuke.stop();
    const q = B?.q, R = this.rocket; R.visible = !!q; if (q) {
      const g = fwd(q.h), c = Math.cos(q.p), n = Math.sin(q.p), T = R.userData.tail; R.position.set(q.x, q.y, q.z); R.rotation.set(q.p, -q.h, 0); const f = R.userData.flame; f.visible = !!q.on; f.scale.set(0.9 + Math.random() * 0.2, 0.9 + Math.random() * 0.2, 0.85 + Math.random() * 0.4);
      const tail = _v.set(q.x - g.x * c * T, q.y - n * T, q.z - g.z * c * T), was = this.last && this.last.distanceTo(tail) < 80 ? this.last : null, far = was ? was.distanceTo(tail) : 0;
      if (q.on) { const m = Math.min(12, Math.ceil(far / 4)); for (let i = 0; i < m; i++) { const u = (i + 1) / m; _w.copy(was).lerp(tail, u); this.fx.lit.add({ x: _w.x, y: _w.y - 3, z: _w.z, vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2.4, drag: 0.4, s: 2.2 + Math.random() * 1.4, grow: 1.3, life: 9 + Math.random() * 6, a: 0.72, c: '#e3e2dc' }); } if (q.y < 45) for (let i = 0; i < 1; i++) { const a = Math.random() * 6.283, v = 8 + Math.random() * 16; this.fx.lit.add({ x: q.x, y: 1, z: q.z, vx: Math.cos(a) * v, vy: Math.random() * 3, vz: Math.sin(a) * v, drag: 0.9, s: 3, grow: 3.4, life: 2.4 + Math.random() * 1.6, a: 0.42, c: '#eceae4' }); } }
      else if (q.y < 3) { for (let i = 0; i < 5; i++) this.fx.bubble(q.x + (Math.random() - 0.5) * 2, tail.y + Math.random() * 9, q.z + (Math.random() - 0.5) * 2, 1.5); if (q.y > -6) this.fx.column(q.x, q.z, 0.3); }
      this.last = (this.last ||= new THREE.Vector3()).copy(tail);
    } else this.last = null;
    this.nuke.update(dt, cam, this.fx); return this.nuke.glare;
  }
  /** Our own hand on the key */
  hand(h, k) { const L = this.locks?.[k]; if (!L) return; const s = Math.sign(LOCKS[k].x); L.g.updateMatrixWorld(); _v.set(0, -0.05, 0.225).applyMatrix4(L.g.matrixWorld); h.visible = true; h.position.copy(_v); const a = L.a * PI / 2; h.quaternion.copy(handTo(_v.set(0, Math.cos(a), s * Math.sin(a)), _w.set(-s, -0.5, 0.12))); }
}
/** The order on paper. big: what the server says, sub: our boat */
export function slip(big, sub) {
  const k = big.k, deep = sub.depth >= WINDOW[0] && sub.depth <= WINDOW[1], slow = Math.abs(sub.speed) <= SLOW, past = ['arm', 'count', 'fly', 'hit'].includes(k), li = (ok, now, t, n = '') => `<li class="${ok ? 'ok' : now ? 'now' : ''}">${t}${n ? `<small>${n}</small>` : ''}</li>`;
  return `<h3>Launch order</h3><div class="num">${[...big.code].map((c, i) => `<b class="${past || i < big.typed ? 'in' : ''}">${c}</b>`).join('')}</div><ol>${li(past, k === 'code', 'Type the code in Missile control', 'Keys 1 to 4')}${li(past && big.silo >= 1, k === 'arm' && big.silo < 1, `Lie still between ${WINDOW[0]} and ${WINDOW[1]} m`, k === 'arm' && big.silo < 1 ? (!deep ? `Depth ${Math.round(sub.depth)} m: ${sub.depth < WINDOW[0] ? 'go deeper' : 'come up'}` : !slow ? 'Too fast: stop the engine' : `Silo opening ${Math.round(big.silo * 100)}%`) : 'The silo opens by itself')}${li(k === 'count' || k === 'fly' || k === 'hit', k === 'arm' && big.silo >= 1, 'Turn both keys together', 'Two sailors, one at each lock')}</ol>`;
}
