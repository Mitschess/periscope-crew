// Parking her by hand: how she lies beside her berth, what touches the quay, and when the dock hands can take the lines.
import { PORT, clamp } from './world.js';
import { hull } from './boats.js';
import { QUAY, toPort } from './harbour.js';
const PI = Math.PI, wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
export const WALL = QUAY[0] - 0.35, ENDS = [-280, 300], NEAR = 150;       // face of the fenders; how far the quay runs; from here the small motors help
/** She may come alongside inside this box. a: how crooked, v: how fast */
export const SLOT = { x0: -3.4, x1: 1.2, z: 6, a: 0.12, v: 0.7 };
/** Half her width, k metres behind her middle */
const wide = (k) => { const u = k < 0 ? -k / hull.bow : k / hull.stern; return hull.half * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, u), 5))); };
/** x, z in the frame of the berth, a: crooked by, bow and aft: free water between her ends and the quay, hit: how deep she is in it, at: where */
export function lie(s) {
  const [x, z] = toPort(s.x, s.z), a = wrap(s.h - PORT.h), c = Math.cos(a), n = Math.sin(a), N = 9; let hit = -1e9, at = 0, bow = 1e9, aft = 1e9;
  for (let i = 0; i <= N; i++) { const k = -hull.bow + 2 + (hull.bow + hull.stern - 5) * i / N, w = wide(k) * Math.sign(c || 1), px = x - n * k + c * w, pz = z + c * k + n * w; if (pz < ENDS[0] || pz > ENDS[1]) continue; const d = px - WALL; if (d > hit) { hit = d; at = k; } if (i <= 4) bow = Math.min(bow, -d); if (i >= 5) aft = Math.min(aft, -d); }
  return { x, z, a, bow: Math.max(0, bow), aft: Math.max(0, aft), hit, at, d: Math.hypot(x, z) };
}
/** What is still wrong, in the order to put it right. '' when the dock hands can throw the lines */
export function wrong(q, s) {
  if (s.depth > 1.5) return 'Come to the surface'; if (Math.abs(q.a) > PI / 2) return 'Turn round: her bow points the wrong way'; if (Math.abs(q.z) > SLOT.z) return q.z > 0 ? `${Math.round(q.z)} m further ahead` : `${Math.round(-q.z)} m further back`; if (q.x < SLOT.x0) return `${Math.max(1, Math.round(SLOT.x1 - q.x))} m closer to the quay`; if (Math.abs(q.a) > SLOT.a) return 'Lay her straight along the quay'; if (Math.abs(s.speed) > SLOT.v) return 'Stop the engine'; return '';
}
export const slow = (d) => clamp((d - 60) / 90, 0, 1);
