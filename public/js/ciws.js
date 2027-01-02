// The gatling guns of warships: a stream of tracers from the mount to the missile, and the long tearing noise of it.
import * as THREE from 'three';
import { classOf } from '/shared/ships.js';
const N = 260, SPEED = 430, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), R = (a) => (Math.random() - 0.5) * 2 * a;

export class Ciws {
  constructor(scene, fx, sound) {
    this.fx = fx; this.s = sound; this.shots = []; this.due = new Map(); this.brr = 0; const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1).rotateX(Math.PI / 2);
    this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8f3c').multiplyScalar(5), fog: false }), N); this.m.frustumCulled = false; this.m.count = 0; scene.add(this.m);
  }
  /** groups: the ship models by id. near(x, y, z): how loud something is there */
  update(dt, s, groups, near) {
    let loud = 0;
    for (const o of s.ships) {
      const q = o.gun && s.missiles.find((m) => m.id === o.gun), G = classOf(o).guns, m = groups.get(o.id); if (!q || !G || !m) { this.due.delete(o.id); continue; }
      const L = classOf(o).len; let best = 1e9; m.updateMatrixWorld(); for (const [x, y, u] of G.slice(1)) for (const k of x ? [-1, 1] : [1]) { _b.set(x * k, y, (u - 0.5) * L).applyMatrix4(m.matrixWorld); const d = _b.distanceTo(_d.set(q.x, q.y, q.z)); if (d < best) { best = d; _a.copy(_b); } }
      let due = (this.due.get(o.id) ?? 0) + dt * 52; loud = Math.max(loud, near(_a.x, _a.y, _a.z));
      for (; due >= 1; due--) { const t = best / SPEED, c = Math.cos(q.p ?? 0) * 75 * t, e = best * 0.011; _d.set(q.x + Math.sin(q.h) * c + R(e), q.y + R(e), q.z - Math.cos(q.h) * c + R(e)).sub(_a).normalize(); this.shots.push({ p: _a.clone().addScaledVector(_d, 1.5 + Math.random() * SPEED * dt), v: _d.clone().multiplyScalar(SPEED), t: 0, life: best / SPEED + 0.25 + Math.random() * 0.5 }); if (this.shots.length > N) this.shots.shift(); }
      this.due.set(o.id, due); this.fx.muzzle(_a.x + R(0.2), _a.y, _a.z + R(0.2)); if (Math.random() < dt * 20) this.fx.smoke(_a.x, _a.y, _a.z, 0.7, '#c9ccc9', 0.28);
    }
    if (loud > 0 && (this.brr -= dt) <= 0) { this.brr = 0.09; this.s.noise(3400, 900, 0.13, 0.5 * loud, 'bandpass'); this.s.tone(78, 72, 0.13, 0.34 * loud, 'sawtooth'); } else if (!loud) this.brr = 0;
    for (let i = this.shots.length; i--;) { const q = this.shots[i]; q.t += dt; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0 && q.v.y < 0) { if (Math.random() < 0.3) this.fx.foam(q.p.x, q.p.z, 0.8); q.t = 9; } if (q.t > q.life) this.shots.splice(i, 1); }
    this.m.count = this.shots.length; this.shots.forEach((q, i) => { const l = 5.5; _q.setFromUnitVectors(Z, _d.copy(q.v).normalize()); this.m.setMatrixAt(i, _m.compose(q.p, _q, _s.set(0.06, 0.06, l))); }); this.m.instanceMatrix.needsUpdate = true;
  }
}
