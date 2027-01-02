// Walking on a warship. Outside the floor comes straight from the model of the ship: whatever steel is there, you stand on it, and walls stop you.
// Inside it is the plan of the rooms. All places are in metres in the frame of the ship, or of the rooms.
import * as THREE from 'three';
import { plan, solids, DECK_UP } from '/shared/fleet.js';
const R = 0.24, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export class Deck {
  /** root: what you can stand on and bump into. It has to stand at the origin while this runs */
  constructor(root, len, beam) {
    root.updateWorldMatrix(true, true); const T = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; this.x0 = -Math.ceil(beam / 2) - 2; this.z0 = -Math.ceil(len / 2) - 3; this.w = -this.x0 * 2; this.d = -this.z0 * 2;
    root.traverse((m) => { if (!m.isMesh || m.name === 'glow') return; const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); if (Math.max(v[0].y, v[1].y, v[2].y) < 1.2) continue; for (const q of v) T.push(q.x, q.y, q.z); } });
    this.T = new Float32Array(T); const cells = this.w * this.d, count = new Uint32Array(cells + 1), N = T.length / 9, each = (i, f) => { const t = this.T, o = i * 9, a = clamp(Math.floor(Math.min(t[o], t[o + 3], t[o + 6]) - this.x0), 0, this.w - 1), b = clamp(Math.floor(Math.max(t[o], t[o + 3], t[o + 6]) - this.x0), 0, this.w - 1), c = clamp(Math.floor(Math.min(t[o + 2], t[o + 5], t[o + 8]) - this.z0), 0, this.d - 1), e = clamp(Math.floor(Math.max(t[o + 2], t[o + 5], t[o + 8]) - this.z0), 0, this.d - 1); for (let z = c; z <= e; z++) for (let x = a; x <= b; x++) f(z * this.w + x); };
    for (let i = 0; i < N; i++) each(i, (q) => count[q + 1]++); for (let i = 0; i < cells; i++) count[i + 1] += count[i]; const at = count.slice(), list = new Uint32Array(count[cells]); for (let i = 0; i < N; i++) each(i, (q) => { list[at[q]++] = i * 9; }); this.start = count; this.list = list;
  }
  cell(x, z) { const a = Math.floor(x - this.x0), b = Math.floor(z - this.z0); return a < 0 || b < 0 || a >= this.w || b >= this.d ? -1 : b * this.w + a; }
  /** The highest steel at this place that is not above `top`, or null */
  floor(x, z, top) {
    const q = this.cell(x, z); if (q < 0) return null; const t = this.T; let best = null;
    for (let i = this.start[q]; i < this.start[q + 1]; i++) { const o = this.list[i], ax = t[o], az = t[o + 2], bx = t[o + 3], bz = t[o + 5], cx = t[o + 6], cz = t[o + 8], D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-7) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const y = u * t[o + 1] + v * t[o + 4] + w * t[o + 7]; if (y > top || (best !== null && y <= best)) continue; const e1 = [bx - ax, t[o + 4] - t[o + 1], bz - az], e2 = [cx - ax, t[o + 7] - t[o + 1], cz - az], nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; if (Math.abs(ny) < 0.62 * Math.hypot(nx, ny, nz)) continue; best = y; }
    return best;
  }
  /** Is there something between knee and head of somebody who stands here? */
  blocked(x, z, y, r = R) {
    const t = this.T, seen = new Set(); for (const [a, b] of [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]]) { const q = this.cell(a, b); if (q < 0 || seen.has(q)) continue; seen.add(q);
      for (let i = this.start[q]; i < this.start[q + 1]; i++) { const o = this.list[i]; for (const h of [0.55, 1.05, 1.55]) { const Y = y + h, s = []; for (let k = 0; k < 3; k++) { const p = o + k * 3, n = o + ((k + 1) % 3) * 3, ya = t[p + 1] - Y, yb = t[n + 1] - Y; if (ya * yb < 0) { const u = ya / (ya - yb); s.push(t[p] + (t[n] - t[p]) * u, t[p + 2] + (t[n + 2] - t[p + 2]) * u); } } if (s.length < 4) continue; const dx = s[2] - s[0], dz = s[3] - s[1], u = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(s[0] + dx * u - x, s[1] + dz * u - z) < r) return true; } } }
    return false;
  }
  /** One step. Returns [x, y, z]: you never walk off an edge, and slide along walls */
  step(x, y, z, nx, nz) { const ok = (a, b) => { const f = this.floor(a, b, y + 0.46); return f !== null && f > y - 0.62 && !this.blocked(a, b, f) ? f : null; }; for (const [a, b] of [[nx, nz], [nx, z], [x, nz]]) { const f = ok(a, b); if (f !== null) return [a, f, b]; } return [x, this.floor(x, z, y + 0.46) ?? y, z]; }
  /** Where the door on this side of the superstructure leads to: the open deck beside it */
  door(s, z, deckY, half) { for (let k = 0; k < 90; k++) { const Z = z + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.6, top = deckY(Z) + 0.7; for (let a = half * 0.35; a < half - 0.45; a += 0.2) { const f = this.floor(s * a, Z, top), g = f !== null && f > top - 1.5 && !this.blocked(s * a, Z, f, 0.34); if (!g) continue; if (!this.blocked(s * (a - 0.7), Z, f, 0.1) && !this.blocked(s * (a - 0.35), Z, f, 0.2)) break; return { x: s * (a + 0.12), y: f, z: Z, s, wall: s * (a - 0.34) }; } } return null; }
}
/** The rooms: where you can stand. Returns the height of the floor, or null */
export function footing(size, x, z, y) {
  const P = plan(size), S = P.stair; if (x > S[0] && x < S[1] && z > S[2] && z < S[3]) { const h = DECK_UP * (1 - (z - S[2]) / (S[3] - S[2])); if (Math.abs(h - y) < 0.75) return h; }
  for (const [a, b, c, d, h] of P.zones) if (Math.abs(h - y) < 0.5 && x >= a && x <= b && z >= c && z <= d) { if (solids(size).some((q) => q[4] === h && x > q[0] - R && x < q[1] + R && z > q[2] - R && z < q[3] + R)) return null; return h; }
  return null;
}
export function stepIn(size, x, y, z, nx, nz) { for (const [a, b] of [[nx, nz], [nx, z], [x, nz]]) { const f = footing(size, a, b, y); if (f !== null) return [a, f, b]; } return [x, y, z]; }
/** Which room this is */
export function roomOf(size, z, y) { const P = plan(size); return y > 0.6 ? (z > 1.5 ? 'vestibule' : 'bridge') : z < 1.5 ? 'cic' : z < 6.5 ? 'vestibule' : z < P.n[0] ? 'passage' : z < P.n[1] ? 'engine' : 'hangar'; }
