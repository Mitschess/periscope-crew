// The boats a crew can take out. Inside the rooms lie in the same places; outside, and in the water, every one has the lines and the size of the real boat (about seven tenths of it).
import { HULL, SAIL, sailAt, clamp, lerp } from './world.js';

const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/**
 * Hull lines. zb, ze: nose and tail, R: half height, W: half width, sq: how boxy the section is, bow [length, blunt, power], aft [length, power, size at the end],
 * top: height of the deck casing over the round hull, cw: its half width, c0/c1: where it runs, tailW: width of the tail, cy: middle line of the hull over the middle line of the rooms
 */
export function form(o) {
  const { zb, ze, R, W = R, sq = 2, bow, aft, top = 0, cw = R * 0.5, c0 = 0, c1 = 0, ramp: q0 = 7, tailW = 1, cy = 0 } = o;
  const size = (z) => { const b = z - zb; if (b <= 0) return 0; if (b < bow[0]) return Math.pow(Math.max(0, 1 - Math.pow(1 - clamp(b / bow[0], 0, 1), bow[1])), bow[2]); const u = clamp((z - (ze - aft[0])) / aft[0], 0, 1); return 1 - Math.pow(u, aft[1]) * (1 - aft[2]); };
  const wide = (z) => lerp(W / R, tailW, ramp(0.25, 1, clamp((z - (ze - aft[0])) / aft[0], 0, 1)));
  const rho = (z, a) => {
    const r = R * size(z); if (r < 1e-4) return 0; const w = r * wide(z), s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)), n = w / r > 1.02 ? lerp(2, sq, clamp(size(z) * 2 - 1, 0, 1)) : 2; let q = 1 / Math.pow(Math.pow(s / Math.max(w, 1e-4), n) + Math.pow(c / Math.max(r, 1e-4), n), 1 / n);
    if (top && Math.cos(a) > 0) { const e = ramp(c0 - q0, c0, z) * ramp(c1 + q0 * 1.4, c1, z), y = (o.level ? lerp(r, Math.max(r, R), e) : r) + (top - 0.12) * e - 0.12 * (1 - e), m = Math.min(y / Math.max(c, 0.02), Math.min(cw, w * (o.level ? 0.66 : 0.5)) / Math.max(s, 0.01)); q = Math.log(Math.exp(q * 5) + Math.exp(m * 5)) / 5 - (Math.abs(m - q) < 0.4 ? 0.02 : 0); } return q;
  };
  return { zb, ze, R, W, cy, size, rho };
}

/**
 * bow, stern: metres ahead of and behind the origin. form: her hull lines, none for the Seawolf (a plain tube). sail: front, back, half width and how its edges lean.
 * walk: how far from the middle line you can walk, walk0/walk1: where the deck begins and ends, hold: where the crates go below, dx: how much further out the rungs of the sail are, px: the same for the plug box.
 * The rest are factors on the Seawolf: speed, turn, noise, hurt (damage taken), and limits: crush depth, missiles, countermeasures.
 * big: ballistic missiles in the silos ahead of the sail. tail: how the stern looks.
 */
export const BOATS = {
  seawolf: { name: 'Seawolf', nation: 'US', num: '21', size: [108, 12], bow: 28, stern: 48, t0: 17, walk: 2.02, walk0: -17.5, walk1: 20, hold: 9.6, dx: 0, px: 0, speed: 1, turn: 1, noise: 1, hurt: 1, crush: 100, missiles: 6, big: 0, tail: 'jet', line: 'Good at everything. A pump-jet and no weak side.' },
  kilo: { name: 'Kilo', nation: 'RU', num: '409', size: [74, 10], bow: 23, stern: 29, walk: 1.9, walk0: -16.5, walk1: 16, hold: 9.6, dx: 0.12, px: 0, speed: 0.74, turn: 1.35, noise: 0.55, hurt: 1.15, crush: 85, missiles: 4, big: 0, tail: 'open', line: 'Short, slow and almost silent. Turns on the spot.',
    form: { R: 3.5, bow: [9, 2.3, 0.46], aft: [22, 1.7, 0.13], top: 0.42, cw: 1.95, c0: -15, c1: 17, ramp: 5, level: true }, sail: { z0: -6.5, z1: 5.4, w: 1.1, lean: 0.5, tail: 1.1, foot: 0.7, slab: 0.44, thin: 0.1 } },
  akula: { name: 'Akula', nation: 'RU', num: '317', size: [113, 14], bow: 29, stern: 51, walk: 2.5, walk0: -18, walk1: 21, hold: 9.6, dx: 0.5, px: 0.5, speed: 1.14, turn: 0.92, noise: 1.15, hurt: 0.85, crush: 125, missiles: 8, big: 0, tail: 'pod', line: 'Fast, deep and tough. A little louder.',
    form: { R: 4.5, W: 4.8, sq: 2.1, bow: [13, 2.1, 0.52], aft: [33, 1.65, 0.1], top: 0.3, cw: 2.5, c0: -14, c1: 20, ramp: 9 }, sail: { z0: -8.0, z1: 8.4, w: 1.5, lean: 2.4, tail: 4.4, foot: 2.2, slab: 0.62, thin: 0.16 } },
  typhoon: { name: 'Typhoon', nation: 'RU', num: '941', size: [175, 23], bow: 70, stern: 53, walk: 4.6, walk0: -50, walk1: 24, hold: 15, dx: 1.25, px: 2, speed: 0.72, turn: 0.55, noise: 1.35, hurt: 0.5, crush: 95, missiles: 6, big: 2, tail: 'twin', line: 'The giant. Takes twice the hits and carries the big missiles.',
    form: { R: 5.6, W: 8.1, sq: 2.9, tailW: 1.6, bow: [17, 2.5, 0.46], aft: [34, 2.0, 0.2], top: 0.35, cw: 4.4, c0: -52, c1: 14, ramp: 8 }, sail: { z0: -7.2, z1: 13, w: 2.3, lean: 1.5, tail: 2.2, foot: 2.2, slab: 0.44, thin: 0.14 } },
};
const top = HULL.r; for (const [k, b] of Object.entries(BOATS)) {
  b.k = k; b.len = b.bow + b.stern; b.half = b.form?.W ?? b.form?.R ?? HULL.r; if (!b.form) { b.deep = HULL.r; b.cy = 0; continue; }
  const o = { ...b.form, zb: -b.bow, ze: b.stern }; o.cy = top - form(o).rho(0, 0); b.cy = o.cy; b.deep = o.R - o.cy; b.lines = form(o); b.shape = o;
}
/** Silos of the big one, pairs from the sail forward. The first two hold a missile. The hatch for the torpedoes lies between the rows. */
export const SILO = { x: 2.25, z0: -10.9, step: -3.95, n: 10, r: 1.16 };
export const silo = (i) => ({ x: i % 2 ? SILO.x : -SILO.x, z: SILO.z0 + Math.floor(i / 2) * SILO.step });

/** The hull everybody below asks about. One game is worked on at a time, so each one says first which boat it has. */
export let hull = BOATS.seawolf;
export const useHull = (k) => { hull = BOATS[k] || BOATS.seawolf; return hull; };

/** Half the height of the hull at z */
export function hullR(z, B = hull) { if (B.lines) return B.lines.R * B.lines.size(z); const b = z + B.bow; if (b <= 0) return 0; if (b < 13) return HULL.r * Math.pow(Math.max(0, 1 - Math.pow(1 - b / 13, 2.15)), 0.53); if (z < B.t0) return HULL.r; const u = (z - B.t0) / (B.stern - 2.5 - B.t0); return HULL.r * Math.max(0, 1 - Math.pow(u, 1.75) * 0.74); }
/** Distance from her middle line (which lies B.cy over that of the rooms) to the skin at z, at the angle a from straight up */
export const rho = (z, a, B = hull) => (B.lines ? B.lines.rho(z, a) : hullR(z, B));
/** Half the width of the hull at z, y metres over the middle line of the rooms */
export function halfAt(y, z, B = hull) { y -= B.cy; const r = hullR(z, B); if (!B.lines) return Math.abs(y) >= r ? 0 : Math.sqrt(r * r - y * y); if (r <= 0 || y >= rho(z, 0, B) || y <= -r) return 0; let a = 0, b = Math.PI / 2; if (y < 0) { a = b; b = Math.PI; } for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (Math.cos(m) * rho(z, m, B) > y) a = m; else b = m; } return Math.sin(a) * rho(z, a, B); }
/** Height of the skin at x, z over the middle line of the rooms */
export function topAt(x, z, B = hull) { x = Math.abs(x); if (!B.lines) { const r = hullR(z, B); return Math.sqrt(Math.max(0, r * r - x * x)); } let a = 0, b = Math.PI / 2; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (Math.sin(m) * rho(z, m, B) < x) a = m; else b = m; } return B.cy + Math.cos(a) * rho(z, a, B); }

/** Outline of her sail. t = 0 at the foot (0.95 m under the deck) .. 1 at the top, a runs once around it from the front edge. Gives [x, z]. */
export function sailPt(t, a, inset = 0, B = hull) {
  const S = B.sail; if (!S) return sailAt(t, a, inset); const s = a < 0.5 ? 1 : -1, p = a < 0.5 ? a * 2 : 2 - a * 2, u = p * p * (3 - 2 * p) * 0.6 + p * 0.4, f = Math.pow(clamp(1 - t * 1.9, 0, 1), 2.4) * S.foot, z0 = S.z0 + S.lean * t - 1.9 * f + inset, z1 = S.z1 - S.tail * t + 0.9 * f - inset;
  return [s * Math.max(0.006, S.w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.72))), S.slab) * (1 - S.thin * t + f * 0.5 / S.w) - inset * (u > 0.02 && u < 0.98 ? 1 : 0.2)), lerp(z0, z1, u)];
}
/** Front and back edge of the sail at the top */
export const sailEnds = (B = hull) => (B.sail ? [B.sail.z0 + B.sail.lean, B.sail.z1 - B.sail.tail] : [SAIL.z0, SAIL.z1]);
/** Half width of the sail at z, t as above */
export function sailX(z, t = 1, B = hull) { let lo = 0, hi = 0.5; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (sailPt(t, m, 0, B)[1] < z) lo = m; else hi = m; } return sailPt(t, (lo + hi) / 2, 0, B)[0]; }
