// The way by sea. A coarse grid of deep water, and for any place a field that says how far it is from everywhere by ship.
import { PORT, PORTS, WORLD_R, bearingTo, moored, portsOf } from '../shared/world.js';
import { shoreAt } from '../shared/coast.js';
const CELL = 80, N = Math.ceil(WORLD_R * 2 / CELL) + 1, at = (i) => i * CELL - WORLD_R, near = (v) => Math.max(0, Math.min(N - 1, Math.round((v + WORLD_R) / CELL)));
const wet = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) wet[j * N + i] = shoreAt(at(i), at(j)) < -95 && Math.hypot(at(i), at(j)) < WORLD_R - 60 && !moored(at(i), at(j), 30) ? 1 : 0;
/** The nearest cell of deep water, or -1 */
function cell(x, z) { const a = near(x), b = near(z); if (wet[b * N + a]) return b * N + a; let best = -1, bd = 1e9; for (let j = Math.max(0, b - 5); j <= Math.min(N - 1, b + 5); j++) for (let i = Math.max(0, a - 5); i <= Math.min(N - 1, a + 5); i++) if (wet[j * N + i]) { const d = (at(i) - x) ** 2 + (at(j) - z) ** 2; if (d < bd) { bd = d; best = j * N + i; } } return best; }
const fields = new Map(), STEP = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]];
/** Distance from every cell to (x, z), in fifths of a cell; 65535: no way there */
function field(x, z) {
  const c = cell(x, z); if (c < 0) return null; let D = fields.get(c); if (D) return D; D = new Uint16Array(N * N).fill(65535); D[c] = 0; const ring = [[c]];
  for (let d = 0; d < ring.length; d++) for (const q of ring[d] ?? []) { if (D[q] !== d) continue; const i = q % N, j = (q - i) / N; for (const [a, b, w] of STEP) { const u = i + a, v = j + b, k = v * N + u; if (u < 0 || v < 0 || u >= N || v >= N || !wet[k] || D[k] <= d + w) continue; D[k] = d + w; (ring[d + w] ??= []).push(k); } }
  if (fields.size > 20) fields.delete([...fields.keys()][KEEP]); fields.set(c, D); return D;
}
for (const p of Object.values(PORTS)) field(p.x, p.z);      // these stay: the ways home
const KEEP = fields.size;
/** Open sea that can be reached from home? */
export function openSea(x, z) { const i = near(x), j = near(z); return field(PORT.x, PORT.z)[j * N + i] < 65535; }
/** Nothing but deep water on the straight line? It may come no nearer to a shore than its two ends are, if those are close in. */
export function clearLine(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 25), A = shoreAt(ax, az) + 4, B = shoreAt(bx, bz) + 4; for (let i = 1; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, s = shoreAt(x, z); if (moored(x, z, d * t < 110 || d * (1 - t) < 110 ? 0 : 35) || s > Math.max(-75, d * t < 100 ? A : -999, d * (1 - t) < 200 ? B : -999)) return false; } return true; }
/** How far by sea, in metres */
export function seaDistance(ax, az, bx, bz) { const c = cell(ax, az), D = field(bx, bz); return c < 0 || !D || D[c] === 65535 ? Infinity : D[c] * CELL / 5; }
/** The harbour of a navy that is nearest by sea. not: one that does not count */
export function nearPort(side, x, z, not) { let b = null, bd = Infinity; for (const p of portsOf(side)) { const d = p.id === not ? Infinity : Math.min(1e7, seaDistance(x, z, p.x, p.z)); if (d < bd) { bd = d; b = p; } } return b ?? PORTS[side]; }
/** The next point to steer for on the way from a to b: b itself when nothing is in between */
export function seaRoute(ax, az, bx, bz) {
  if (clearLine(ax, az, bx, bz)) return { x: bx, z: bz }; const D = field(bx, bz); let c = cell(ax, az), best = null; if (c < 0 || !D || D[c] === 65535) return { x: bx, z: bz };
  for (let n = 0; n < 160 && D[c] > 0; n++) { const i = c % N, j = (c - i) / N, p = { x: at(i), z: at(j) }; if (Math.hypot(p.x - ax, p.z - az) > 60) { if (!best || clearLine(ax, az, p.x, p.z)) best = p; else break; } let k = c; for (const [a, b, w] of STEP) { const u = i + a, v = j + b, q = v * N + u; if (u >= 0 && v >= 0 && u < N && v < N && D[q] + w <= D[c] && D[q] < D[k]) k = q; } if (k === c) break; c = k; }
  return best ?? { x: bx, z: bz };
}
export const seaBearing = (ax, az, bx, bz) => { const w = seaRoute(ax, az, bx, bz); return bearingTo(ax, az, w.x, w.z); };
