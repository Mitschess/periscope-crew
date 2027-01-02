// The officer with the mission papers: waits with the folder under one arm, holds it out when you come close, salutes when you have it.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { animateCrew, buildCrew } from './models.js';
import { hold } from './people.js';
import { soldier, gesture, crewCap, aboard } from './uniform.js';
import { wrap } from '/shared/world.js';
const _v = new THREE.Vector3(), _q = new THREE.Vector3();
function folder(ru) {
  const k = new Kit(0.002); k.box('paint', '#c6a468', 0.25, 0.006, 0.34, 0, 0.008, 0); k.box('paint', '#f3f0e4', 0.232, 0.01, 0.322, 0.003, 0, 0); k.box('paint', '#bd985a', 0.25, 0.005, 0.34, 0, -0.008, 0); k.box('paint', '#c6a468', 0.09, 0.005, 0.03, 0.06, -0.006, -0.182); k.box('paint', ru ? '#9c2f24' : '#2b4763', 0.252, 0.0075, 0.035, 0, 0.008, -0.06); k.box('paint', '#f3f0e4', 0.13, 0.0075, 0.06, 0, 0.008, 0.055); return k.build({ receive: false });
}
export class Officer {
  /** own: an officer of the ship in the working dress of the crew, otherwise one from the staff ashore */
  constructor(side, own = false) { this.m = own ? crewCap(buildCrew('.', 0, aboard(side, 0)), side, 0) : soldier(side, 'officer', 1); this.m.tag.visible = false; this.group = this.m.group; this.folder = folder(side === 'RU'); this.group.add(this.folder); this.out = 0; this.glad = 0; this.had = false; this.yaw = 0; }
  /** file: the folder is still there. at: where the nearest sailor stands, in the frame of the parent, or null. rest: where he looks when nobody is there */
  update(dt, file, at, rest) {
    const g = this.group, m = this.m, d = at ? Math.hypot(at.x - g.position.x, at.z - g.position.z) : 99; if (this.had && !file) this.glad = 5; this.had = !!file; this.glad = Math.max(0, this.glad - dt); const near = d < 4.2, yaw = near ? Math.atan2(-(at.x - g.position.x), -(at.z - g.position.z)) : rest; this.yaw += wrap(yaw - this.yaw) * Math.min(1, dt * 4); g.rotation.y = this.yaw;
    this.out += ((file && d < 3 ? 1 : 0) - this.out) * Math.min(1, dt * 5); animateCrew(m, dt, { mv: 0, pitch: 0 }); const f = this.folder, o = this.out; f.visible = !!file; if (!file) { if (this.glad > 0.3) gesture(m, 'salute', dt); else gesture(m, 'ease', dt); return; }
    // under the arm the folder stands against the ribs; held out it lies flat between both hands
    f.position.set(-0.255 * (1 - o), 1.14 + 0.05 * o, -0.07 - 0.43 * o); f.rotation.set(0.12 * o, 0, 1.5 * (1 - o)); g.updateWorldMatrix(true, false); f.updateMatrixWorld(true); const grip = (i, x, y, z, k) => hold(m, i, f.localToWorld(_v.set(x, y, z)), k);
    if (o > 0.04) grip(1, 0.13, -0.01, 0.1, Math.min(1, dt * 9 * o + o * o)); grip(0, -0.125, -0.012, 0.08 * o + 0.02, 1);
  }
}
