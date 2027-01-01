// A big old cast-iron pipe wrench. Handle along y, jaws at the top opening toward -x, flat sides face z. Millimetres.
import { box, clamp, cone, extrude, fbm, gauss, hyp, mix, noise, outline, seg2, sm, smax, smin, torus, word } from './sdf.mjs';
const SX = 16, tri = (v) => Math.abs(((v % 1) + 1) % 1 * 2 - 1);      // shank centre line, sawtooth wave 0..1
const HEAD = outline([[-35, 61, 1], [-36, 52], [-33, 40], [-26, 24], [-21, 6], [-19, -14], [-18.6, -40, 1], [3, -40, 1], [3.6, -12], [6, -3], [5, 1], [-5, 3], [-7, 12], [-4, 24], [4, 27], [33, 27, 1], [40, 32], [43, 42], [41, 56], [31, 65], [16, 67], [-2, 64], [-8, 61, 1]]);
const GRIP = outline([[-19, -20, 1], [-19.5, -120], [-20.5, -230], [-23, -300], [-25, -326], [-21, -343], [-7, -349], [7, -343], [11, -326], [9, -300], [6.5, -230], [5.5, -120], [4, -20, 1]]);
const WELL = outline([[-13, -36], [-7.5, -29], [-2, -36], [-0.8, -120], [0.2, -230], [1.6, -292], [-7, -303], [-15.6, -292], [-14.3, -230], [-13.3, -120]]);
const HOOK = outline([[SX - 9, -84], [SX - 9, 60, 1], [SX - 9.5, 88], [4, 97], [-4, 101, 1], [-42, 98.5, 1], [-50, 106], [-45, 118], [-31, 129], [-12, 139], [10, 143], [27, 137], [36, 123], [34, 106], [28, 90], [SX + 9, 74], [SX + 9, 60, 1], [SX + 9, -84], [SX + 5, -93], [SX - 5, -93]]);
const NAME = word('PERISCOPE', 9.2), SIZE = word('18', 11);
export const nicks = [[-20, -66, 8, 3.2], [-20.6, -214, -8, 4], [6, -262, 9, 3.6], [41, 50, 13, 4], [43, 38, -12, 3.4], [-35, 46, 13, 3.6], [-8, -350, 4, 4], [-19, -150, 9, 3], [6, -168, -9.5, 3]];

export function casting(x, y, z) {
  let d = extrude(HEAD(x, y), z, mix(9.2, 15.4, sm(-40, 14, y)), mix(3.4, 5.6, sm(-40, 14, y))); d = smin(d, extrude(GRIP(x, y), z, 9.5, 3.4), 7);
  const a = Math.abs(z); d = smax(d, -Math.max(WELL(x, y), 5 - a), 2.2);                                   // the long hollow in both sides
  if (a > 3 && y < -40 && y > -290) { const w = z > 0 ? NAME(-y - 84, x + 11.2) : NAME(y + 84 + NAME.len, x + 11.2); d = smin(d, smax(w - 1.05, a - 6.1, 0.8), 0.7); const q = z > 0 ? SIZE(-y - 232, x + 12.6) : SIZE(y + 232 + SIZE.len, x + 12.6); d = smin(d, smax(q - 1.35, a - 6.3, 0.8), 0.7); }
  d = smax(d, -(hyp(x + 7, y + 326) - 7), 2.4);                                                           // hanging hole
  d = smin(d, smax(Math.abs(hyp(x + 7, y + 326) - 10) - 2, a - 10.2, 1), 1.5);
  d = smax(d, -box(x - SX, y - 45, z, 10, 40, 8, 1.5), 1.2);                                              // slot for the shank
  d -= 0.38 * gauss(z, 0, 0.9) * sm(-0.3, 0.3, -Math.abs(d) + 0.6);                                       // seam left by the mould
  for (const [X, Y, Z, r] of nicks) d = smax(d, r - hyp(x - X * 1.06, y - Y, (z - Z * 1.15)) - 0.4, 1);
  return d + (noise(x * 0.3, y * 0.3, z * 0.3) - 0.5) * 0.7 + (noise(x * 0.11, y * 0.11, z * 0.11) - 0.5) * 0.7;
}
export function hook(x, y, z) {
  const k = sm(72, 100, y), d2 = HOOK(x, y); let d = extrude(d2, z, mix(6.6, 10.5, k), mix(2.2, 6.2, k));
  d = smin(d, box(x + 23, y - 104.5, z, 23, 6.3, 14, 2), 5);                                              // wide jaw face
  if (y < 112 && x < 2) d += 2.4 * tri((x - (y - 98) * 0.35) / 4.3) * sm(103.5, 99.5, y) * sm(0.5, -2, x);           // teeth
  const t = Math.pow(tri(y / 7.2), 0.75), edge = sm(4.6, 6.6, Math.abs(x - SX)); d += 2.9 * (1 - sm(0.3, 0.72, t)) * edge * sm(-85, -80, y) * sm(62, 56, y);  // thread
  d = smax(d, -Math.max(box(x - SX, y + 12, 0, 3.6, 56, 9, 3.4), 4.4 - Math.abs(z)), 1.3);                    // channel down the flat side
  const e = Math.min(Math.abs(hyp(x - SX, y + 77) - 2.5), Math.abs(hyp(x - SX, y + 82.3) - 2.8)); d = smax(d, -Math.max(e - 0.55, 5.9 - Math.abs(z)), 0.5);   // stamped 8
  return d + (fbm(x * 0.16, y * 0.16, z * 0.16, 2) - 0.5) * 0.35;
}
export function heel(x, y, z) { let d = box(x + 17, y - 66, z, 22.5, 8.6, 13.4, 1.6); d = smax(d, (-(x + 37) + (y - 66) * 0.35) * 0.9, 1.5); if (y > 66) d += 2.3 * tri((x + (y - 74) * 0.35) / 4.3) * sm(69.5, 73.5, y); return smin(d, hyp(hyp(x + 25, y - 50), Math.max(0, Math.abs(z) - 14.6) * 1.9) - 4.2, 0.6); }
export function nut(x, y, z) {
  const X = x - SX, r = hyp(X, z), a = Math.atan2(z, X) / (Math.PI * 2), v = y - 14.2; let d = extrude(r - 20.4, v, 10.6, 2); const N = 30, u = a * N, w = v / 4.2; d = smax(d, -(hyp(r - 20.6, v) - 2.1), 0.7);
  d += 1.25 * Math.max(1 - 1.5 * tri(u + w), 1 - 1.5 * tri(u - w), 0) * sm(17, 19.5, r) * sm(10, 8.5, Math.abs(v)); return smax(d, -Math.max(r - 13.5, 8.4 - Math.abs(v)), 1);
}
export const wrench = (x, y, z) => Math.min(casting(x, y, z), hook(x, y, z), heel(x, y, z), nut(x, y, z));
export const PARTS = [['paint', casting, [-44, -356, -19], [49, 74, 19]], ['steel', hook, [-54, -98, -17], [42, 148, 17]], ['steel', heel, [-44, 42, -19], [10, 79, 19]], ['dark', nut, [-8, 0, -24], [40, 28, 24]]];
