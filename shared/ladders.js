// The ladders, and the way a body goes along them. A sailor on a ladder has a name (lad) and a place on its path in seconds (lt); W and S move that place.
import { BRIDGE_Y as B, DECK_Y as D, LADDER } from './world.js';
import { SIDE, HATCH, QUAY, QUAY_Y } from './harbour.js';
import { SEA, FLOAT, hullSide } from './swim.js';
import { BOATS, hull, useHull, topAt } from './boats.js';
const PI = Math.PI, R = -PI / 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Rungs in the boat's own metres. at(y): where the rung is, yaw: which way you look when you hold on, s: step between rungs, y0: height of rung 0, top: nothing to hold above this. */
export const SAIL_RUNGS = { y0: D - 0.1, s: 0.32, n: 15, x: 1.27 }, TRUNK_TOP = B - 0.12;
export const STEPS = { z: 11.2, s: 0.34, n: 9, y0: SEA - 0.75 };                 // steps up the side of the hull, on both sides
export const QUAY_LADDERS = [-30, 27], QUAY_RUNG = { x: QUAY[0] - 0.17, y0: QUAY_Y - 0.25 - 12 * 0.32, s: 0.32, n: 13 };
const up = (i) => ({ at: () => [QUAY_RUNG.x - 0.04, QUAY_LADDERS[i]], yaw: R, s: QUAY_RUNG.s, y0: QUAY_RUNG.y0, top: QUAY_Y + 0.7 }), steps = (q) => ({ at: (y) => [q * (hullSide(y, STEPS.z) + 0.07), STEPS.z], yaw: q * PI / 2, s: STEPS.s, y0: STEPS.y0, top: STEPS.y0 + (STEPS.n - 1) * STEPS.s });
export const RUNGS = {
  quay0: up(0), quay1: up(1), hullL: steps(-1), hullR: steps(1),
  main: { at: (y) => [y < 2.6 ? 1.95 - 0.0885 * y : 1.72, LADDER.z], yaw: R, s: 2.6 / 9, y0: 0, top: TRUNK_TOP - 0.13 },
  hole: { at: () => [0, -2.84], yaw: 0, s: 0.29, y0: B - 0.2 - 8 * 0.29, top: B - 0.19 },
  below: { at: (y) => [0.64 - 0.0565 * y, HATCH.z1 + 0.05], yaw: R, s: 0.31, y0: 0, top: 2.45 },
  well: { at: () => [0, HATCH.z1 - 0.1], yaw: PI, s: 0.32, y0: D - 0.25 - 7 * 0.32, top: D - 0.2 },
  trunk: { at: () => [0, 23.06], yaw: PI, s: 0.3, y0: 0.02, top: 2.9 },
  sail: { at: () => [SAIL_RUNGS.x + hull.dx + 0.05, SIDE.z], yaw: PI / 2, s: SAIL_RUNGS.s, y0: SAIL_RUNGS.y0, top: B + 1 },
};
// parts: inside or outside the boat. keys: [time, x, feet, z, way you face, rungs]; the rungs count for the stretch that begins there.
// up: does time run upward? low, high: where you stand after stepping off.
const WET = { top: true, deck: true, swim: true }, DRY = { top: true, deck: true }, W = SEA - FLOAT;
const wall = (i) => ({ up: 1, low: WET, high: DRY, parts: [{ out: true, keys: [[0, QUAY[0] - 0.62, W, QUAY_LADDERS[i], R, 'quay' + i], [2.3, QUAY[0] - 0.58, QUAY_Y - 0.55, QUAY_LADDERS[i], R, 'quay' + i], [2.8, QUAY[0] - 0.1, QUAY_Y + 0.06, QUAY_LADDERS[i], R], [3.25, QUAY[0] + 0.75, QUAY_Y, QUAY_LADDERS[i], R]] }] });
/** Puts times to a line of points, at a climber's speed */
const along = (p) => { let t = 0; return p.map(([x, y], i) => { if (i) t += Math.hypot(x - p[i - 1][0], y - p[i - 1][1]) / 1.6; return [t, x, y]; }); };
const flank = (q, e = hull.walk - 0.57) => ({ up: 1, low: WET, high: DRY, parts: [{ out: true, keys: along([0, 0.7, 1.4, 2, 2.4, 2.7, 2.95].map((h) => [q * Math.max(e + 0.45, hullSide(W + h + 0.6, STEPS.z) + 0.42), W + h]).concat([[q * (e + 0.35), topAt(e, STEPS.z) + 1.2], [q * e, topAt(e, STEPS.z) + 1.25]])).map(([t, x, y], i) => [t, x, y, STEPS.z, q * PI / 2, ...(i < 6 ? [q < 0 ? 'hullL' : 'hullR'] : [])]) }] });
/** Down the outside of the sail, from the bridge to the deck */
const side = () => { const d = hull.dx, y = topAt(1.72 + d, SIDE.z) - topAt(1.72, SIDE.z, BOATS.seawolf); return { up: -1, high: { top: true, deck: false }, low: { top: true, deck: true }, parts: [
  { out: true, keys: [[0, 0, B, SIDE.z + 0.1, R], [0.4, 0.2, B, SIDE.z, R], [1.15, 0.5, B + 1.12, SIDE.z, R], [1.75, 1.0 + d * 0.8, B + 1.12, SIDE.z, PI / 2], [2.35, 1.6 + d, B + 0.55, SIDE.z, PI / 2, 'sail'], [4.7, 1.72 + d, D - 0.36 + y, SIDE.z, PI / 2]] }] }; };
// every boat has her own sides, so these three differ from one to the next
function flanks() { const was = hull.k, all = {}; for (const k of Object.keys(BOATS)) { useHull(k); all[k] = { hullL: flank(-1), hullR: flank(1), side: side() }; for (const L of Object.values(all[k])) finish(L); } useHull(was); return { get hullL() { return all[hull.k].hullL; }, get hullR() { return all[hull.k].hullR; }, get side() { return all[hull.k].side; } }; }
function finish(L) { const P = L.parts; L.T = P.at(-1).keys.at(-1)[0]; L.cut = P.length > 1 ? P[1].keys[0][0] : -9; L.swing = P.length > 1 ? wrap(P[1].keys[0][4] - P[0].keys.at(-1)[4]) : 0; }
export const LADDERS = {
  quay0: wall(0), quay1: wall(1), main: { up: 1, low: { top: false, deck: false }, high: { top: true, deck: false }, parts: [
    { out: false, keys: [[0, 1.17, 0, 0.95, R], [0.4, 1.3, 0, 0.95, R, 'main'], [4.1, 1.33, B - 2.12, 0.95, R, 'main']] },
    { out: true, keys: [[4.1, 0, B - 1.5, -2.6, 0, 'hole'], [5.05, 0, B - 0.1, -2.6, 0], [5.5, 0, B + 0.1, -2.84, 0], [5.9, 0, B, -3.25, 0]] }] },
  hatch: { up: -1, high: { top: true, deck: true }, low: { top: false, deck: false }, parts: [
    { out: true, keys: [[0, 0, D, -11.9, PI], [0.45, 0, D, -12.3, PI], [1.05, 0, D - 0.45, -13.1, PI, 'well'], [2.25, 0, D - 2.3, -13.12, PI, 'well']] },
    { out: false, keys: [[2.25, 0.14, 0.86, -12.5, R, 'below'], [2.95, 0.12, 0, -12.5, R], [3.25, 0, 0, -12.5, R]] }] },
  mystic: { up: 1, low: { top: false, deck: false }, high: { top: false, deck: false }, parts: [{ out: false, keys: [[0, 0, 0, 22.35, PI], [0.4, 0, 0, 22.62, PI, 'trunk'], [2.9, 0, 1.75, 22.62, PI, 'trunk']] }] },   // missile control, up into the Mystic
  slide: { up: -1, parts: [{ out: false, keys: [[0, 1.33, 3.1, 0.95, R, 'main'], [0.95, 1.3, 0, 0.95, R], [1.3, 1.17, 0, 0.95, R]] }] },
};
for (const L of Object.values(LADDERS)) finish(L);
Object.defineProperties(LADDERS, Object.getOwnPropertyDescriptors(flanks()));
/** Under a shut bridge hatch this is as far as you get. */
export const HATCH_TIME = 5.4;   // seconds at the wheel
export const HATCH_STOP = LADDERS.main.cut - 0.14;

/** Where the body is at time t. The path is averaged over a short while, so that it has no corners. */
export function pose(name, t) {
  const L = LADDERS[name], P = L.parts, i = P.length > 1 && t >= L.cut ? 1 : 0, K = P[i].keys, t0 = K[0][0], t1 = K.at(-1)[0], o = [0, 0, 0], seg = (q) => { let k = 0; while (k < K.length - 2 && q >= K[k + 1][0]) k++; return k; };
  for (let j = -3; j <= 3; j++) { const q = clamp(t + j * 0.055, t0, t1), k = seg(q), u = clamp((q - K[k][0]) / (K[k + 1][0] - K[k][0])); for (let c = 0; c < 3; c++) o[c] += (K[k][c + 1] + (K[k + 1][c + 1] - K[k][c + 1]) * u) / 7; }
  const k = seg(t), d = name === 'mystic' ? clamp((t - 2.35) / 0.5) : name === 'slide' ? clamp(1 - t / 0.35) : clamp(1.2 - Math.abs(t - L.cut) / 0.115);
  return { x: o[0], y: o[1], z: o[2], yaw: K[k + (t > (K[k][0] + K[k + 1][0]) / 2 ? 1 : 0)][4], out: P[i].out, part: i, rungs: RUNGS[K[k][5]] ?? null, dark: ease(d) };
}
/** Where you stand at the lower or upper end: [x, feet, z] */
export const endOf = (name, high) => { const L = LADDERS[name], K = high === (L.up > 0) ? L.parts.at(-1).keys.at(-1) : L.parts[0].keys[0]; return [K[1], K[2], K[3]]; };
