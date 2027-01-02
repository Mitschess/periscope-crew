// How the two harbour tugs handle a submarine. They work on the side of the open water: round her bow or her stern if need be, then nose against her hull.
// Everything is in the frame of the berth (bow toward -Z, quay at +x). at = [x, z, heading].
import { clamp, wrap } from './world.js';
import { hull, halfAt } from './boats.js';

const WL = 1.9;              // water line over the middle of the submarine's hull
export const REACH = 8.42;   // from the middle of a tug to the front of her fender
export const REST = [[-34, -58, 2.9], [-34, 74, 0.2]];
const memo = {}, half = (z) => (memo[`${hull.k}${Math.round(z * 2)}`] ??= (() => { let w = 0; for (const q of [-0.6, 0, 0.6]) for (let y = -1.25; y <= 1.7; y += 0.42) w = Math.max(w, halfAt(WL + y, z + q)); return w; })());
/** How far from the middle line of the submarine a tug lies that pushes at z: the fender touches the widest part it can reach */
export const standOff = (z) => half(z) + REACH;
/** Where the two push, along the hull */
export const PUSH = () => (hull.half > 6 ? [-24, 21] : hull.k === 'kilo' ? [-9.5, 13] : [-11, 20]);

/** One step for tug i. b: the submarine x, z, turn h and up (on the surface). work: she is handled now; back: metres of slack between nose and hull. Returns the speed of the tug. */
export function steer(u, i, b, work, back, dt) {
  const q = u.at, C = Math.cos(b.h), N = Math.sin(b.h), put = (X, Z) => { q[0] = b.x + X * C - Z * N; q[1] = b.z + X * N + Z * C; }, x0 = q[0], z0 = q[1]; let to = REST[i], go = 7, near = 0;
  const was = u.was, z = PUSH()[i], x = -standOff(z); u.was = { x: b.x, z: b.z, h: b.h };
  if (work) {
    // a tug close to her moves with her; one that pushes turns with her too
    if (was && Math.hypot(b.x - was.x, b.z - was.z) < 3) { if (u.on) { const c = Math.cos(was.h), n = Math.sin(was.h), a = q[0] - was.x, d = q[1] - was.z; put(a * c + d * n, -a * n + d * c); q[2] += wrap(b.h - was.h); } else if (Math.hypot(q[0] - b.x, q[1] - b.z) < hull.stern + 40) { q[0] += b.x - was.x; q[1] += b.z - was.z; } }
    const a = q[0] - b.x, d = q[1] - b.z, X = a * C + d * N, Z = -a * N + d * C, end = i ? hull.stern + 11 : -hull.bow - 11, past = i ? Z > hull.stern + 9 : Z < -hull.bow - 9; let T;
    if (X < x + 0.6) T = Math.abs(Z - z) > 3 && !u.on ? [x - 5, z] : [x - back, z]; else if (past) T = [x - 6, end]; else T = [X > 0 ? Math.max(X, 4 - x) : X, end];
    to = [b.x + T[0] * C - T[1] * N, b.z + T[0] * N + T[1] * C, b.h + Math.PI / 2]; near = Math.hypot(X - x + back, Z - z); go = u.on ? 4 : X < x + 0.6 && Math.hypot(X - x, Z - z) < 9 ? 3.2 : 12;
  }
  const ex = to[0] - q[0], ez = to[1] - q[1], e = Math.hypot(ex, ez), v = Math.min(e, dt * go); if (e > 0.005) { q[0] += ex / e * v; q[1] += ez / e * v; }
  // whatever happens, nothing of her touches the hull but the fender
  if (b.up) { const a = q[0] - b.x, d = q[1] - b.z, X = a * C + d * N, Z = -a * N + d * C, over = Math.max(-hull.bow - Z, Z - hull.stern); if (over < REACH) { const clear = Math.abs(Z - z) < 0.7 && X < 0 ? -x : Math.max(half(clamp(Z - 3, -hull.bow, hull.stern)), half(clamp(Z + 3, -hull.bow, hull.stern)), half(clamp(Z, -hull.bow, hull.stern))) + (over > 0 ? Math.sqrt(REACH * REACH - over * over) : REACH); if (Math.abs(X) < clear) put((X > 0 ? 1 : -1) * clear, Z); }
    // no room between her and the quay: wait behind her end until she has swung
    if (q[0] > -0.6) { q[0] = -0.6; const A = q[0] - b.x, D = q[1] - b.z, X = A * C + D * N, Z = -A * N + D * C, end = i ? hull.stern + REACH : hull.bow + REACH; if (Math.abs(X) < hull.half + REACH && Z * (i ? 1 : -1) < end) { const t = (i ? 1 : -1) * end - Z; q[1] += t / Math.max(0.3, C); } } }
  const want = work && (u.on || (near < 9 && to[2] !== undefined)) ? b.h + Math.PI / 2 : e > 3 ? Math.atan2(ex, -ez) : to[2]; q[2] += clamp(wrap(want - q[2]), -dt * 0.9, dt * 0.9); u.on = work && near < (u.on ? 1.2 : 0.3) && Math.abs(wrap(q[2] - b.h - Math.PI / 2)) < 0.12;
  return Math.hypot(q[0] - x0, q[1] - z0) / Math.max(dt, 1e-3);
}
