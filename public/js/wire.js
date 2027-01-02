// The thin wire between the boat and a torpedo that is steered over it. It hangs a little, and it is gone when it breaks.
import * as THREE from 'three';
import { fwd, TUBES } from '/shared/world.js';
import { hull } from '/shared/boats.js';
const N = 28;
export class Wires {
  constructor(scene) { this.scene = scene; this.all = new Map(); this.mat = new THREE.LineBasicMaterial({ color: '#c9d6cf', transparent: true, opacity: 0.55 }); }
  update(s) {
    const live = new Set(), b = s.sub, f = fwd(b.h);
    for (const q of s.torps) {
      if (!q.w) continue; live.add(q.id); let l = this.all.get(q.id); if (!l) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); l = new THREE.Line(g, this.mat); l.frustumCulled = false; this.scene.add(l); this.all.set(q.id, l); }
      const T = TUBES[q.t], side = Math.sign(T.x) * 1.4, d = hull.bow - 2, x0 = b.x + f.x * d - f.z * side, y0 = b.y + Math.sin(b.pitch) * d + (T.y > 1.2 ? 0.5 : -0.5), z0 = b.z + f.z * d + f.x * side, g = fwd(q.h), x1 = q.x - g.x * 3.1, z1 = q.z - g.z * 3.1, sag = Math.min(7, Math.hypot(x1 - x0, z1 - z0) * 0.03) * (1 - q.s), p = l.geometry.attributes.position;
      for (let i = 0; i < N; i++) { const k = i / (N - 1); p.setXYZ(i, x0 + (x1 - x0) * k, y0 + (q.y - y0) * k - Math.sin(k * Math.PI) * sag, z0 + (z1 - z0) * k); } p.needsUpdate = true;
    }
    for (const [id, l] of this.all) if (!live.has(id)) { l.removeFromParent(); l.geometry.dispose(); this.all.delete(id); }
  }
}
