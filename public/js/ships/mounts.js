// Weapons on deck that move: guns, gatling guns, launchers with rails, rocket throwers, side torpedo tubes, and the lids of the missile cells.
import * as THREE from 'three';
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI, fix = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 2);
/** lim: how far it can turn to each side, v: radians a second, lo and hi: how far it lifts, out: from the axis to the muzzle */
const KIND = { gun: { lim: 2.4, v: 0.9, lo: -0.1, hi: 1.2, out: 6 }, ciws: { lim: 2.5, v: 3.4, lo: -0.3, hi: 1.4, out: 1.7 }, arm: { lim: 2.3, v: 1.9, lo: -0.1, hi: 1.45, out: 2.4 }, ram: { lim: 2.5, v: 2.4, lo: -0.1, hi: 1.1, out: 1.1 }, rbu: { lim: 2.3, v: 1.5, lo: -0.1, hi: 1.1, out: 1 } };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();
/** Called once for every ship that is put together: remember what can move */
export function carry(g, s) {
  const L = g.userData.moving = []; g.userData.spots = s.spots; g.traverse((o) => { const k = o.name === 'gun2' ? 'gun' : o.name; if (!KIND[k]) return; const up = o.getObjectByName(k === 'gun' ? 'barrel' : 'lift'); if (up) L.push({ k, K: KIND[k], g: o, up, load: o.getObjectByName('load'), r0: o.rotation.y, e0: up.rotation.x, cmd: null, back: 0 }); });
  for (const o of g.userData.mounts || []) { o.userData.r0 = o.rotation.y; }
}
/** Which way a mount must look to see a point of the world: [turn, lift, can it] */
function look(ship, m, p) { ship.worldToLocal(_v.copy(p)).sub(m.g.position); _v.y -= m.up.position.y; const a = Math.atan2(-_v.x, -_v.z), d = wrap(a - m.r0); return [m.r0 + clamp(d, -m.K.lim, m.K.lim), clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), m.K.lo, m.K.hi), Math.abs(d) < m.K.lim + 0.05]; }
/** Turn everything on a ship. want(m) tells where a mount should look: a point, [turn, lift], or nothing. skip: kinds that someone else turns */
export function steer(ship, dt, want, skip) {
  for (const m of ship.userData.moving || []) {
    if (skip === m.k) continue; let a = m.r0, e = m.e0, v = m.K.v;
    if (m.cmd) { a = m.cmd.a; e = m.cmd.e; if ((m.cmd.t -= dt) <= 0) m.cmd = null; }
    else if (m.back > 0) { m.back -= dt; if (m.back > 0.8) { e = m.K.hi; v *= 0.7; } if (m.load && m.back < 1.3) m.load.visible = true; }
    else { const w = want?.(m); if (w) { if (w.isVector3) { const l = look(ship, m, w); if (l[2]) [a, e] = l; } else [a, e] = w; } else v *= 0.45; }
    m.g.rotation.y += clamp(a - m.g.rotation.y, -dt * v, dt * v); m.up.rotation.x += clamp(e - m.up.rotation.x, -dt * v, dt * v);
  }
  for (const o of ship.userData.mounts || []) { const u = o.userData, q = u.cmd; if (q && (q.t -= dt) <= 0) u.cmd = null; o.rotation.y += clamp((q ? q.a : u.r0) - o.rotation.y, -dt * 1.5, dt * 1.5); }
}
/** The gatling gun that can hit a place, nearest first: its muzzle in the world */
export function muzzle(ship, p, kind = 'ciws') {
  let best = null, b = 1e9; for (const m of ship.userData.moving || []) { if (m.k !== kind || !look(ship, m, p)[2]) continue; m.g.getWorldPosition(_w); const d = _w.distanceTo(p); if (d < b) { b = d; best = m; } }
  if (!best) return null; best.up.updateWorldMatrix(true, false); return new THREE.Vector3(0, 0, -best.K.out).applyMatrix4(best.up.matrixWorld);
}
/** Swing the torpedo tubes of one side outboard. h: direction off the bow */
export function swing(ship, s, h) { for (const o of ship.userData.mounts || []) if ((o.name === 'tubesPort') === (s < 0)) o.userData.cmd = { a: -s * clamp(Math.abs(wrap(h)), 0.6, 2.2), t: 4.5 }; }

// ---------- lids ----------
let SET = null; const parts = () => SET ??= { lid: new THREE.MeshStandardMaterial({ color: '#868f94', roughness: 0.62, metalness: 0.15 }), rim: new THREE.MeshStandardMaterial({ color: '#4a5154', roughness: 0.6, metalness: 0.3 }), hole: new THREE.MeshBasicMaterial({ color: '#050607' }), sq: [new THREE.BoxGeometry(0.66, 0.06, 0.7).translate(0, 0.03, -0.35), new THREE.BoxGeometry(0.58, 0.05, 0.62)], ring: new THREE.BoxGeometry(0.5, 0.05, 0.5).translate(0, -0.015, -0.35), rd: [new THREE.CylinderGeometry(1, 1.03, 0.12, 24).translate(0, 0.06, -1), new THREE.CylinderGeometry(0.93, 0.93, 0.1, 24)] };
function lid(r) { const P = parts(), g = new THREE.Group(), [a, b] = r ? P.rd : P.sq, hole = new THREE.Mesh(b, P.hole), hinge = new THREE.Group(), L = new THREE.Mesh(a, P.lid); L.castShadow = true; hinge.add(L); if (r) { hole.scale.set(r, 1, r); L.scale.set(r, 1, r); hinge.position.z = r; } else { hinge.add(new THREE.Mesh(P.ring, P.rim)); hinge.position.z = 0.35; } g.add(hole, hinge); g.userData.hinge = hinge; return g; }

/** Everything that is being launched right now, from every ship */
export class Arsenal {
  /** fired(job, place): called at the moment the missile leaves */
  constructor({ fx, fired }) { Object.assign(this, { fx, fired }); this.jobs = []; this.rockets = []; this.off = new Map(); }
  clear() { for (const j of this.jobs) j.lid?.removeFromParent(); this.jobs.length = this.rockets.length = 0; this.off.clear(); }
  /** e: the 'launch' event of the server */
  launch(ship, e, hs) {
    const c = e.c, j = { ship, e, t: 0, at: new THREE.Vector3(...c), m: null, lid: null, done: false }, near = (x, z) => Math.hypot(x - c[0], z - c[2]);
    if (e.m === 'cell') {
      const f = (ship.userData.spots || []).filter((q) => q[0] === 'vls').sort((a, b) => near(a[1], a[3]) - near(b[1], b[3]))[0]; if (f && near(f[1], f[3]) < 14) {
        const [, x, y, z, nx, nz, r, step] = f, used = ship.userData.used ??= [], n = nx * nz; let i = 0; for (let q = 0; q < 12; q++) { i = Math.floor(Math.random() * n); if (!used.includes(i + z)) break; } used.push(i + z); if (used.length > Math.min(8, n - 1)) used.shift();
        j.at.set(x + (i % nx - (nx - 1) / 2) * (step || 0.78), y + (step ? 0.45 : 0.49), z + (Math.floor(i / nx) - (nz - 1) / 2) * (step || 0.86)); j.lid = lid(r); j.lid.position.copy(j.at); ship.add(j.lid); this.off.set(e.n, { v: j.at.clone().sub(_v.set(...c)).applyEuler(ship.rotation), t: 0 });
      }
    } else if (e.m !== 'tube') {
      const m = j.m = (ship.userData.moving || []).filter((q) => q.k === e.m || (e.m === 'ram' && q.k === 'ciws')).sort((a, b) => near(a.g.position.x, a.g.position.z) - near(b.g.position.x, b.g.position.z))[0]; if (m) { const d = wrap(-wrap(e.h - hs) - m.r0); m.cmd = { a: m.r0 + clamp(d, -m.K.lim, m.K.lim), e: clamp(e.el, m.K.lo, m.K.hi), t: e.w + (e.m === 'rbu' ? 2.2 : 0.7) }; m.back = 0; if (m.load) m.load.visible = true; }
    } this.jobs.push(j); return j;
  }
  /** The missile of a job starts at the real cell, not in the middle of the field */
  shift(id, pos, dt) { const o = this.off.get(id); if (!o) return; o.t += dt; const k = 1 - o.t / 1.4; if (k <= 0) this.off.delete(id); else pos.addScaledVector(o.v, k); }
  update(dt) {
    for (const j of this.jobs) {
      j.t += dt; const w = j.e.w; if (j.lid) { const open = fix(j.t / 0.5) * (1 - fix((j.t - w - 1.6) / 0.9)); j.lid.userData.hinge.rotation.x = open * 1.9; }
      if (!j.done && j.t >= w) { j.done = true; const p = j.at.clone(); if (j.m) { j.m.up.updateWorldMatrix(true, false); p.set(0, 0, -j.m.K.out).applyMatrix4(j.m.up.matrixWorld); if (j.m.load) { j.m.load.visible = false; j.m.back = 4; } if (j.e.m === 'rbu') j.salvo = 0; } else j.ship.localToWorld(p); this.fired(j, p); }
      if (j.salvo < 6 && j.t > w + j.salvo * 0.24) { j.salvo++; const m = j.m; m.up.updateWorldMatrix(true, false); const a = Math.random() * 3.9 - 0.4, p = new THREE.Vector3(Math.cos(a) * 0.7, Math.sin(a) * 0.5 + 0.1, -1).applyMatrix4(m.up.matrixWorld); m.up.getWorldDirection(_d).negate(); this.rockets.push({ p, v: _d.clone().multiplyScalar(62 + Math.random() * 12).add(_w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4)), t: 0, s: 0 }); this.fx.muzzle(p.x, p.y, p.z); this.rocket?.(p); }
      if (j.done && j.t > w + 2.6) { j.lid?.removeFromParent(); j.gone = true; }
    } if (this.jobs.some((j) => j.gone)) this.jobs = this.jobs.filter((j) => !j.gone);
    for (const r of this.rockets) { r.t += dt; r.v.y -= 9.8 * dt; r.p.addScaledVector(r.v, dt); this.fx.hot.add({ x: r.p.x, y: r.p.y, z: r.p.z, s: r.t < 1 ? 0.5 : 0.2, life: 0.08, k: 5, c: '#ffb36a' }); if ((r.s -= dt) <= 0 && r.t < 3) { r.s = 0.05; this.fx.smoke(r.p.x, r.p.y, r.p.z, r.t < 1 ? 0.5 : 0.25, '#cfd2d0', 0.3); } if (r.p.y < 0) { r.gone = true; this.fx.splash(r.p.x, r.p.z, 0.22); this.splash?.(r.p); } } this.rockets = this.rockets.filter((r) => !r.gone);
  }
}
