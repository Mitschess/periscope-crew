// The boats a crew can take out. Inside the rooms lie in the same places; outside, and in the water, every one has the lines and the size of the real boat (about seven tenths of it).
// `side` is the navy she belongs to: a crew sails for one of the two and can only ask for boats (and ships) of its own.
import { CELLS, HULL, SAIL, sailAt, clamp, lerp } from './world.js';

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
  seawolf: { name: 'Seawolf', nation: 'US', num: '21', size: [108, 12], bow: 28, stern: 48, t0: 17, walk: 2.02, walk0: -25, walk1: 36, hold: 9.6, dx: 0, px: 0, speed: 1, turn: 1, noise: 1, hurt: 1, crush: 100, breath: 1150, missiles: 6, big: 0, tail: 'jet', line: 'Good at everything. A pump-jet and no weak side.' },
  kilo: { name: 'Kilo', nation: 'RU', num: '409', size: [74, 10], bow: 23, stern: 29, walk: 1.9, walk0: -21.3, walk1: 19.8, hold: 9.6, dx: 0.12, px: 0, speed: 0.74, turn: 1.35, noise: 0.55, hurt: 1.15, crush: 85, breath: 460, missiles: 4, big: 0, cz: -5.2, moor: [-17.4, 18.3], tail: 'open', line: 'Short, slow and almost silent. Turns on the spot.',
    form: { R: 3.5, bow: [9, 2.3, 0.46], aft: [22, 1.7, 0.13], top: 0.42, cw: 1.95, c0: -15, c1: 17, ramp: 5, level: true }, sail: { z0: -6.5, z1: 5.4, w: 1.1, lean: 0.5, tail: 1.1, foot: 0.7, slab: 0.44, thin: 0.1 } },
  akula: { name: 'Akula', nation: 'RU', num: '317', size: [113, 14], bow: 29, stern: 51, walk: 2.5, walk0: -25.5, walk1: 34.8, hold: 9.6, dx: 0.5, px: 0.5, speed: 1.14, turn: 0.92, noise: 1.15, hurt: 0.85, crush: 125, breath: 1000, missiles: 8, big: 0, tail: 'pod', line: 'Fast, deep and tough. A little louder.',
    form: { R: 4.5, W: 4.8, sq: 2.1, bow: [13, 2.1, 0.52], aft: [33, 1.65, 0.1], top: 0.3, cw: 2.5, c0: -14, c1: 20, ramp: 9 }, sail: { z0: -8.0, z1: 8.4, w: 1.5, lean: 2.4, tail: 4.4, foot: 2.2, slab: 0.62, thin: 0.16 } },
  typhoon: { name: 'Typhoon', nation: 'RU', num: '941', size: [175, 23], bow: 70, stern: 53, walk: 4.6, walk0: -64.5, walk1: 35.7, hold: 15, dx: 1.25, px: 2, speed: 0.72, turn: 0.55, noise: 1.35, hurt: 0.5, crush: 95, breath: 1500, missiles: 6, big: 2, tail: 'twin', line: 'The giant. Takes twice the hits and carries the big missiles.',
    form: { R: 5.6, W: 8.1, sq: 2.9, tailW: 1.6, bow: [17, 2.5, 0.46], aft: [34, 2.0, 0.2], top: 0.35, cw: 4.4, c0: -52, c1: 14, ramp: 8 }, sail: { z0: -7.2, z1: 13, w: 2.3, lean: 1.5, tail: 2.2, foot: 2.2, slab: 0.44, thin: 0.14 } },
  losangeles: { name: 'Los Angeles', nation: 'US', num: '719', size: [110, 10], bow: 29, stern: 48.5, walk: 1.95, walk0: -27, walk1: 36.7, hold: 9.6, dx: 0.12, px: 0, speed: 1.1, turn: 1.08, noise: 1.08, hurt: 1.08, crush: 92, breath: 980, missiles: 8, big: 0, tail: 'cross', line: 'The old hand. Quick, lively, a full load of cruise missiles.',
    form: { R: 3.56, bow: [9, 2.2, 0.5], aft: [24, 1.9, 0.14], top: 0.42, cw: 1.95, c0: -15, c1: 18, ramp: 5, level: true }, sail: { z0: -6.5, z1: 5.3, w: 1.12, lean: 0.2, tail: 0.7, foot: 0.5, slab: 0.42, thin: 0.06 } },
  virginia: { name: 'Virginia', nation: 'US', num: '774', size: [115, 10], bow: 30, stern: 51, walk: 1.95, walk0: -27.8, walk1: 39.8, hold: 9.6, dx: 0.12, px: 0, speed: 0.95, turn: 1.0, noise: 0.62, hurt: 1.0, crush: 105, breath: 1250, missiles: 8, big: 0, tail: 'jet', line: 'The newest. Hardly a sound, and she sees everything.',
    form: { R: 3.66, bow: [10, 2.1, 0.5], aft: [22, 1.8, 0.3], top: 0.4, cw: 1.95, c0: -15, c1: 20, ramp: 5, level: true }, sail: { z0: -6.4, z1: 5.2, w: 1.12, lean: 0.05, tail: 0.3, foot: 1.1, slab: 0.38, thin: 0.06 } },
  ohio: { name: 'Ohio', nation: 'US', num: '732', size: [171, 13], bow: 33, stern: 87.5, walk: 2.6, walk0: -30.2, walk1: 73.2, hold: 9.6, dx: 0.3, px: 0.5, speed: 0.78, turn: 0.55, noise: 0.72, hurt: 0.62, crush: 92, breath: 1500, missiles: 6, big: 2, tail: 'cross', line: 'Long, heavy and quiet. Twenty-four big missiles behind the sail.', silo: { x: 1.5, z0: 26.2, step: 3.15, n: 12, r: 1.02 },
    form: { R: 4.52, bow: [12, 2.2, 0.5], aft: [28, 1.9, 0.13], top: 0.35, cw: 3.0, c0: -15, c1: 62, ramp: 8, level: true }, sail: { z0: -6.9, z1: 5.9, w: 1.3, lean: 0.2, tail: 0.7, foot: 0.6, slab: 0.42, thin: 0.08 } },
  victor: { name: 'Victor III', nation: 'RU', num: '671', size: [107, 11], bow: 27.5, stern: 48, walk: 1.95, walk0: -24.8, walk1: 34, hold: 9.6, dx: 0.3, px: 0, speed: 1.08, turn: 1.1, noise: 1.1, hurt: 1.05, crush: 100, breath: 820, missiles: 4, big: 0, tail: 'coax', line: 'The hunter of the seventies. Agile, with two screws on one shaft.',
    form: { R: 3.74, bow: [12, 2.0, 0.56], aft: [31, 1.6, 0.1], top: 0.4, cw: 1.95, c0: -15, c1: 17, ramp: 6, level: true }, sail: { z0: -7.3, z1: 6.9, w: 1.28, lean: 1.3, tail: 2.5, foot: 1.0, slab: 0.56, thin: 0.12 } },
  alfa: { name: 'Alfa', nation: 'RU', num: '705', size: [81, 10], bow: 24.5, stern: 32.6, walk: 1.9, walk0: -22.2, walk1: 21.8, hold: 9.6, dx: 0.45, px: 0, speed: 1.5, turn: 1.4, noise: 1.6, hurt: 1.2, crush: 130, breath: 640, missiles: 4, big: 0, cz: -5.2, moor: [-16.4, 18.6], tail: 'dart', line: 'Small, titanium, the fastest of all. Everybody hears her come.',
    form: { R: 3.35, bow: [11, 1.9, 0.56], aft: [23, 1.5, 0.09], top: 0.42, cw: 1.95, c0: -15, c1: 16, ramp: 5, level: true }, sail: { z0: -8.2, z1: 8.6, w: 1.42, lean: 2.6, tail: 4.8, foot: 2.0, slab: 0.72, thin: 0.14 } },
  oscar: { name: 'Oscar II', nation: 'RU', num: '949', size: [155, 18], bow: 44, stern: 65.3, walk: 3.3, walk0: -39.8, walk1: 48, hold: 15, dx: 0.9, px: 1.2, speed: 0.92, turn: 0.68, noise: 1.2, hurt: 0.62, crush: 110, breath: 1300, missiles: 12, big: 0, tail: 'pair', line: 'Made to sink fleets: twelve cruise missiles and a hide like a whale.',
    form: { R: 4.7, W: 6.42, sq: 2.35, tailW: 1.5, bow: [16, 2.2, 0.5], aft: [38, 1.8, 0.16], top: 0.3, cw: 3.2, c0: -30, c1: 18, ramp: 9 }, sail: { z0: -7.6, z1: 12.4, w: 1.9, lean: 1.5, tail: 3.0, foot: 1.4, slab: 0.44, thin: 0.14 } },
};
export const SIDES = { US: { name: 'United States', navy: 'US Navy', foe: 'RU', boats: ['seawolf', 'losangeles', 'virginia', 'ohio'] }, RU: { name: 'Russia', navy: 'Russian Navy', foe: 'US', boats: ['kilo', 'victor', 'akula', 'alfa', 'oscar', 'typhoon'] } };
/** The boat each navy keeps its ballistic missiles in */
export const BIG = { US: 'ohio', RU: 'typhoon' };
const top = HULL.r; for (const [k, b] of Object.entries(BOATS)) {
  b.k = k; b.len = b.bow + b.stern; b.half = b.form?.W ?? b.form?.R ?? HULL.r; if (!b.form) { b.deep = HULL.r; b.cy = 0; continue; }
  const o = { ...b.form, zb: -b.bow, ze: b.stern }; o.cy = top - form(o).rho(0, 0); b.cy = o.cy; b.deep = o.R - o.cy; b.lines = form(o); b.shape = o;
}
BOATS.typhoon.silo = { x: 2.25, z0: -10.9, step: -3.95, n: 10, r: 1.16 };
/** Silos of the big ones, in pairs: ahead of the sail on the Typhoon (the torpedo hatch lies between the rows), behind it on the Ohio. The first two hold a missile. */
export const silo = (i, B = hull) => { const S = B.silo || BOATS.typhoon.silo; return { x: i % 2 ? S.x : -S.x, z: S.z0 + Math.floor(i / 2) * S.step }; };

/** Where the lid of upright missile tube i lies in the deck. On the short boats they lie further forward, where she is still wide. */
export const cellAt = (i, B = hull) => { const q = CELLS[i], z = q.z + (B.cz || 0); return { x: Math.sign(q.x) * Math.min(1.5, halfAt(B.cy, z, B) * 0.55), z }; };

/** The hull everybody below asks about. One game is worked on at a time, so each one says first which boat it has. */
export let hull = BOATS.seawolf;
/** Is the Mystic on her deck? Set together with useHull: you walk around it. z: her middle */
export const load = { on: false, z: 29 };
export const useHull = (k) => { hull = BOATS[k] || BOATS.seawolf; return hull; };

/** Half the height of the hull at z */
export function hullR(z, B = hull) { if (B.lines) return B.lines.R * B.lines.size(z); const b = z + B.bow; if (b <= 0) return 0; if (b < 13) return HULL.r * Math.pow(Math.max(0, 1 - Math.pow(1 - b / 13, 2.15)), 0.53); if (z < B.t0) return HULL.r; const u = (z - B.t0) / (B.stern - 2.5 - B.t0); return HULL.r * Math.max(0, 1 - Math.pow(u, 1.75) * 0.74); }
/** Distance from her middle line (which lies B.cy over that of the rooms) to the skin at z, at the angle a from straight up */
export const rho = (z, a, B = hull) => (B.lines ? B.lines.rho(z, a) : hullR(z, B));
/** Half the width of the hull at z, y metres over the middle line of the rooms */
export function halfAt(y, z, B = hull) { y -= B.cy; const r = hullR(z, B); if (!B.lines) return Math.abs(y) >= r ? 0 : Math.sqrt(r * r - y * y); if (r <= 0 || y >= rho(z, 0, B) || y <= -r) return 0; let a = 0, b = Math.PI / 2; if (y < 0) { a = b; b = Math.PI; } for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (Math.cos(m) * rho(z, m, B) > y) a = m; else b = m; } return Math.sin(a) * rho(z, a, B); }
/** Height of the skin at x, z over the middle line of the rooms */
export function topAt(x, z, B = hull) { x = Math.abs(x); if (!B.lines) { const r = hullR(z, B); return Math.sqrt(Math.max(0, r * r - x * x)); } let a = 0, b = Math.PI / 2; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (Math.sin(m) * rho(z, m, B) < x) a = m; else b = m; } return B.cy + Math.cos(a) * rho(z, a, B); }

const walks = {};
/** How far from the middle line you can walk at z: less where the hull gets thin and low, toward the bow and the screw */
export function walkAt(z, B = hull) { const T = walks[B.k] ??= (() => { const m = topAt(0, 8, B) - 1.3; return Array.from({ length: Math.ceil((B.walk1 - B.walk0) * 2) + 2 }, (_, i) => B.walk * clamp((topAt(0, B.walk0 + i / 2, B) - 1.3) / (m * 0.82), 0.2, 1)); })(), i = clamp((z - B.walk0) * 2, 0, T.length - 1.001), k = Math.floor(i); return lerp(T[k], T[k + 1], i - k); }

/** Outline of her sail. t = 0 at the foot (0.95 m under the deck) .. 1 at the top, a runs once around it from the front edge. Gives [x, z]. */
export function sailPt(t, a, inset = 0, B = hull) {
  const S = B.sail; if (!S) return sailAt(t, a, inset); const s = a < 0.5 ? 1 : -1, p = a < 0.5 ? a * 2 : 2 - a * 2, u = p * p * (3 - 2 * p) * 0.6 + p * 0.4, f = Math.pow(clamp(1 - t * 1.9, 0, 1), 2.4) * S.foot, z0 = S.z0 + S.lean * t - 1.9 * f + inset, z1 = S.z1 - S.tail * t + 0.9 * f - inset;
  return [s * Math.max(0.006, S.w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.72))), S.slab) * (1 - S.thin * t + f * 0.5 / S.w) - inset * (u > 0.02 && u < 0.98 ? 1 : 0.2)), lerp(z0, z1, u)];
}
/** Front and back edge of the sail at the top */
export const sailEnds = (B = hull) => (B.sail ? [B.sail.z0 + B.sail.lean, B.sail.z1 - B.sail.tail] : [SAIL.z0, SAIL.z1]);
/** Half width of the sail at z, t as above */
export function sailX(z, t = 1, B = hull) { let lo = 0, hi = 0.5; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (sailPt(t, m, 0, B)[1] < z) lo = m; else hi = m; } return sailPt(t, (lo + hi) / 2, 0, B)[0]; }
