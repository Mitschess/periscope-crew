// The harbour: lorry, forklift, tractor, wheels and goods. Millimetres, y up, vehicles drive toward -z.
import { box, cone, ell, gauss, sm, smin, smax, clamp, hyp, noise, torus, extrude } from './sdf.mjs';
const A = Math.abs, PI = Math.PI, rect = (u, v, hu, hv, r) => { const a = A(u) - hu + r, b = A(v) - hv + r; return Math.min(Math.max(a, b), 0) + hyp(Math.max(a, 0), Math.max(b, 0)) - r; };
const any = (...L) => (x, y, z) => { let d = 1e4; for (const f of L) { const v = f(x, y, z); if (v < d) d = v; } return d; };

// ---------- lorry cab: y = 0 at the top of the chassis, wheel in the middle below ----------
const cab0 = (x, y, z) => { let d = box(x, y - 1120, z, 1220, 1130, 1000, 130); const h = Math.max(0, y - 1120); d = smax(d, (-(z + 1000) + h * 0.27) * 0.965, 90); d = smax(d, A(x) - 1222 + h * 0.085, 90); d = smax(d, z - 1000 + h * 0.03, 60); return d + 9 * gauss(y, 2120, 60); };
const shield = (x, y) => rect(x, y - 1610, 1030 - (y - 1610) * 0.07, 385, 95), side = (y, z) => { let d = rect(z + 60 + (y - 1600) * 0.06, y - 1620, 590, 360, 80); return smax(d, -(z + 830) + Math.max(0, y - 1260) * 0.34, 50); }, rear = (y, z) => rect(z - 765, y - 1640, 105, 300, 50), doorway = (y, z) => rect(z + 110, y - 1020, 640, 1010, 120);
const cab = (x, y, z) => {
  let d = cab0(x, y, z); if (d > 120) return d; const front = -z - 500, flank = A(x) - 900;
  if (front > 0) { d = smax(d, -smax(shield(x, y), -z - 1200 + 0, 1), 12); d -= 14 * gauss(shield(x, y), 26, 14); d = smax(d, -smax(rect(x, y - 640, 760, 290, 60), 955 + z, 8), 14); d += 7 * gauss(y, 1085, 9) + 8 * gauss(rect(x, y - 640, 900, 400, 90), 0, 10); }
  if (flank > 0) { d = smax(d, -side(y, z), 12); d = smax(d, -rear(y, z), 12); d += 13 * gauss(doorway(y, z), 0, 9); d -= 16 * gauss(y, 1030, 45) * sm(-950, -850, z); d -= 9 * gauss(side(y, z), 24, 12); }
  d = smax(d, -(hyp(y + 250, z - 60) - 690), 24); d -= 30 * gauss(hyp(y + 250, z - 60), 712, 22) * sm(1020, 1100, A(x));       // arch over the wheel
  return d + (noise(x * 0.004, y * 0.004, z * 0.004) - 0.5) * 5;
};
const cabGlass = (x, y, z) => { const d = cab0(x, y, z) + 30; let w = 1e4; if (z < -400) w = shield(x, y) - 8; if (A(x) > 800) w = Math.min(w, side(y, z) - 8, rear(y, z) - 8); return Math.max(d, w, -d - 40); };
const cabDark = (x, y, z) => {
  const a = A(x); let d = 1e4; for (let i = 0; i < 6; i++) d = Math.min(d, box(x, y - 420 - i * 88, z + 968 - i * 2, 735, 24, 30, 10)); d = Math.min(d, box(x, y - 640, z + 930, 750, 285, 12, 8), box(x, y - 640, z + 985, 16, 270, 18, 6));
  let b = smax(box(x, y - 25, z + 985, 1250, 205, 130, 60), -box(a - 905, y - 60, z + 1120, 205, 105, 60, 30), 14); b = smax(b, -box(x, y + 20, z + 1120, 420, 70, 40, 20), 10); d = Math.min(d, b);      // bumper
  d = Math.min(d, smax(box(x, y - 2085 - (z + 850) * 0.42, z + 850, 1040, 16, 95, 14), -(z + 1120), 10));                                          // sun visor
  for (const q of [0, 1]) d = Math.min(d, box(a - 1120, y + 110 - q * 330, z + 655 + q * 30, 130, 26, 190, 14)); d = Math.min(d, box(a - 1232, y - 1085, z - 340, 18, 24, 95, 12), box(a - 1225, y - 700, z + 110, 14, 320, 18, 8));   // steps, handle
  d = Math.min(d, cone(a, y, z, [1170, 1990, -760], [1440, 1960, -960], 17), cone(a, y, z, [1180, 1330, -790], [1440, 1420, -960], 17), box(a - 1460, y - 1690, z + 965, 105, 260, 45, 36));                                      // mirrors
  for (const s of [-430, 330]) d = Math.min(d, cone(x, y, z, [s, 1215, -1010], [s + 360, 1700, -880], 9), cone(x, y, z, [s + 90, 1640, -890], [s + 560, 1840, -838], 12), ell(x - s, y - 1212, z + 1005, 34, 24, 24)); return d;
};
const lampF = (x, y, z) => { const a = A(x); let d = box(a - 905, y - 60, z + 1068, 185, 88, 34, 30); for (const s of [-600, 0, 600]) d = Math.min(d, ell(x - s, y - 2262, z + 560, 75, 32, 40)); return d; };
const cabAll = any(cab, cabGlass, cabDark, lampF);

// ---------- forklift: y = 0 on the ground. The mast is made elsewhere, because it moves ----------
const forkBody = (x, y, z) => {
  const a = A(x); let d = box(x, y - 560, z - 1010, 545, 420, 330, 190); d = smax(d, -(z - 1290) - 0 > 0 ? -1e4 : d, 1); d = smin(d, box(x, y - 660, z - 520, 520, 190, 520, 90), 60); d = smin(d, box(x, y - 430, z - 60, 500, 130, 620, 50), 40);
  d = smin(d, box(x, y - 900, z - 690, 360, 120, 260, 80), 60); d = smin(d, smax(box(x, y - 760, z + 420, 480, 330, 60, 40), -(y - 420), 20), 30);                                         // motor cover, dashboard
  for (const [cz, r] of [[-360, 390], [880, 340]]) d = smax(d, -smax(hyp(y - r * 0.82, z - cz) - r, 300 - a, 20), 24); for (let i = 0; i < 4; i++) d += 9 * gauss(y, 420 + i * 70, 8) * sm(1290, 1320, z) * sm(330, 300, a); d += 8 * gauss(A(z - 700), 262, 7) * sm(880, 920, y);
  return d + (noise(x * 0.006, y * 0.006, z * 0.006) - 0.5) * 4; };
const forkCage = (x, y, z) => { const a = A(x); let d = Math.min(cone(a, y, z, [455, 1050, -420], [400, 2100, -190], 34), cone(a, y, z, [455, 900, 1010], [400, 2100, 640], 34), cone(a, y, z, [400, 2110, -200], [400, 2110, 650], 34), cone(x, y, z, [-400, 2110, -200], [400, 2110, -200], 30), cone(x, y, z, [-400, 2110, 650], [400, 2110, 650], 30)); for (let i = 1; i < 6; i++) d = Math.min(d, box(x, y - 2120, z + 200 - i * 142, 400, 13, 22, 5)); d = Math.min(d, cone(x, y, z, [0, 1000, -350], [0, 1250, -140], 26)); return d; };
const forkSeat = (x, y, z) => { let d = smin(box(x, y - 1050, z - 420, 235, 62, 230, 55), box(x, y - 1310, z - 640 - (y - 1310) * 0.18, 225, 260, 55, 50), 50); d += 7 * gauss(A(x), 120, 9); const u = y - 1262, v = z + 128, c = Math.cos(0.85), s = Math.sin(0.85); return Math.min(d, hyp(hyp(x, u * s + v * c) - 165, u * c - v * s) - 15, box(x, u * c - v * s, u * s + v * c, 160, 9, 20, 6)); };
const forkAll = any(forkBody, forkCage, forkSeat);

// ---------- small tractor that pulls the carts ----------
const tugBody = (x, y, z) => { const a = A(x); let d = box(x, y - 560, z + 700, 430, 300, 560, 110); d = smax(d, (-(z + 1260) + (y - 560) * 0.25), 50); d = smin(d, box(x, y - 400, z, 420, 90, 1150, 40), 40); for (const s of [1]) d = smin(d, box(a - 455, y - 590, z - 640, 150, 300, 480, 130), 40); d = smin(d, box(x, y - 560, z - 760, 420, 230, 380, 70), 50);
  d = smax(d, -smax(hyp(y - 330, z - 640) - 395, 345 - a, 16), 20); d = smax(d, -smax(hyp(y - 260, z + 800) - 315, 300 - a, 16), 20); d = smax(d, -box(x, y - 640, z + 1290, 330, 150, 60, 30), 10); for (let i = 0; i < 5; i++) d += 9 * gauss(z, -560 - i * 70, 8) * sm(390, 420, a) * sm(520, 560, y); return d + (noise(x * 0.006, y * 0.006, z * 0.006) - 0.5) * 4; };
const tugDark = (x, y, z) => { const a = A(x); let d = Math.min(box(x, y - 900, z - 560, 230, 60, 220, 50), box(x, y - 1130, z - 790, 225, 230, 50, 45), cone(x, y, z, [0, 760, -250], [0, 1090, 60], 26)); const u = y - 1120, v = z - 90, c = Math.cos(0.7), s = Math.sin(0.7); d = Math.min(d, hyp(hyp(x, u * s + v * c) - 170, u * c - v * s) - 15, box(x, u * c - v * s, u * s + v * c, 165, 9, 20, 6)); for (let i = 0; i < 5; i++) d = Math.min(d, box(x, y - 530 - i * 55, z + 1268 - i * 13, 315, 14, 20, 6)); return Math.min(d, box(x, y - 330, z + 1290, 440, 75, 60, 24), box(x, y - 430, z - 1230, 70, 50, 120, 20)); };
const tugLamp = (x, y, z) => ell(A(x) - 360, y - 720, z + 1225, 62, 62, 40), tugAll = any(tugBody, tugDark, tugLamp);

// ---------- wheel: axle along x, outside toward +x. 520 mm radius ----------
const tyre = (x, y, z) => { const r = hyp(y, z), a = Math.atan2(z, y); let d = smax(r - 520 + Math.pow(A(x) / 150, 4) * 16, A(x) - 150, 46); d = smax(d, 292 - r, 14); if (r > 455) { const s = x > 0 ? 1 : -1, t = ((a / (2 * PI) * 30 + (s > 0 ? 0.5 : 0) + A(x) * 0.0012) % 1 + 1) % 1, g = A(t - 0.5) * 2 * 54; d += 17 * sm(13, 6, g) * sm(30, 46, A(x)) + 15 * gauss(A(x), 22, 7); } d += 4 * gauss(r, 400, 5) + 5 * gauss(r, 330, 6) - 5 * gauss(r, 442, 10); return d; };
const rim = (x, y, z) => { const r = hyp(y, z), dish = 62 - 70 * sm(120, 230, r) + 95 * sm(238, 285, r); let d = smax(r - 300, A(x - dish + 12) - 14, 8); const n = Math.round(Math.atan2(z, y) / (PI / 4)) * PI / 4; d = smax(d, -(hyp(y - Math.cos(n) * 185, z - Math.sin(n) * 185) - 33), 10); d = smin(d, smax(r - 78, A(x - 70) - 62, 14), 16); d = Math.min(d, smax(A(r - 288) - 12, A(x) - 138, 8)); return d; };
const nuts = (x, y, z) => { const r = hyp(y, z), n = Math.round(Math.atan2(z, y) / (PI / 5)) * PI / 5, u = y - Math.cos(n) * 112, v = z - Math.sin(n) * 112; return Math.min(smax(hyp(u, v) - 15, A(x - 74) - 20, 3), smax(r - 44, A(x - 140) - 14, 10)); }, wheelAll = any(tyre, rim, nuts);

// ---------- goods ----------
const sack = (x, y, z, n) => { const k = 1 - 0.2 * Math.min(1, (x / 320) ** 2) - 0.12 * Math.min(1, (z / 200) ** 2); let d = box(x, y / k, z, 300, 74, 192, 60) * 0.8; d = smin(d, box(A(x) - 300, y + 8, z, 34, 12, 176, 10), 46); return d + (noise(x * 0.011 + n, y * 0.006, z * 0.011) - 0.5) * 17 + (noise(x * 0.034 + n, y * 0.02, z * 0.034) - 0.5) * 5; };
const sacks = (x, y, z) => { let d = 1e4; for (let j = 0; j < 4; j++) for (let i = 0; i < (j === 3 ? 3 : 4); i++) { const odd = j % 2, u = [-1, 1, -1, 1][i], v = [-1, -1, 1, 1][i], X = x - (odd ? u * 210 : u * 315) - (i * 37 % 11), Z = z - (odd ? v * 300 : v * 205), Y = y - 72 - j * 127; const q = odd ? sack(Z * 0.97, Y, X, i + j * 5) : sack(X, Y, Z, i + j * 5); if (q < d) d = q; } return d; };
const tarp = (x, y, z) => { const t = clamp(1 - y / 900), a = Math.atan2(z, x), e = Math.max(A(x), A(z)); let d = box(x, y - 430, z, 560 + t * 40, 470, 560 + t * 40, 80); d += (Math.sin(a * 23 + Math.sin(a * 5) * 3) * 15 + Math.sin(a * 9 + 1) * 10) * t * sm(300, 520, e); d += (noise(x * 0.006, y * 0.006, z * 0.006) - 0.5) * 46 + (noise(x * 0.02, y * 0.011, z * 0.02) - 0.5) * 16; d += 16 * gauss(x, -190, 20) + 16 * gauss(x, 210, 20); return smax(d, -y - 0, 8); };
const tarpRope = (x, y, z) => { let d = 1e4; for (const c of [-190, 210]) d = Math.min(d, smax(A(tarp(x, y, z) + 6) - 11, hyp(x - c, 0) - 13, 6)); return d; };
const drum = (x, y, z) => { const r = hyp(x, z); let d = smax(r - 288, A(y - 440) - 438, 6); d -= 15 * (gauss(y, 300, 13) + gauss(y, 585, 13)) + 9 * (gauss(y, 14, 9) + gauss(y, 868, 9)); d = smax(d, -smax(r - 272, 862 - y, 3), 4); d = smin(d, smax(hyp(x - 190, z) - 30, A(y - 868) - 9, 4), 3); return d + 13 * gauss(hyp(x + 250, y - 430, z - 130), 0, 90) + (noise(x * 0.008, y * 0.008, z * 0.008) - 0.5) * 5; };
const coil = (x, y, z) => { const a = Math.atan2(z, x), r = hyp(x, z); let d = 1e4; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { const R = 330 + i * 62 - j * 6 + Math.sin(a * 3 + j * 2 + i) * 11, Y = 32 + j * 54 + Math.sin(a * 2 + i + j) * 7, u = r - R, v = y - Y, q = hyp(u, v) - 29; if (q < d) d = q; } return Math.min(d, cone(x, y, z, [520, 32, 60], [860, 30, 260], 29)); };
const helmet = (x, y, z) => { const r = hyp(x, z * 0.84); let d = smax(ell(x, y, z, 128, 128, 152), -y - 2, 6); d = smin(d, smax(hyp(x * 1.06, (z + 16) * 0.85) - 145, A(y - 3 + Math.max(0, -z) * 0.05) - 4, 3), 10); d -= 7 * gauss(x, 0, 13) * sm(40, 90, y) + 4 * gauss(A(x), 46, 8) * sm(40, 90, y); return smax(d, -ell(x, y + 6, z, 119, 119, 143), 3); };
// ---------- gull ----------
const gullBody = (x, y, z) => { let d = ell(x, y, z, 62, 58, 165); d = smin(d, ell(x, y - 52, z + 150, 40, 38, 48), 42); d = smin(d, box(x, y - 8, z - 205, 46 + (z - 150) * 0.16, 5, 80, 5), 40); return d; }, beak = (x, y, z) => cone(x, y, z, [0, 46, -192], [0, 38, -244], 11, 4), gullWing = (x, y, z) => { const t = clamp(x / 620), c = -18 + t * 60 + Math.max(0, t - 0.5) * 150, w = 96 * (1 - t * 0.78); return smax(box(x - 305, y - Math.sin(t * PI) * 30, z - c, 318, 7 - t * 3, w, 4), -x - 10, 4); };

const J = (mat, f, lo, hi, step, all, o) => ({ mat, f, lo, hi, step, all, aoR: 130, edgeR: 9, eps: 1.2, ...o }), S = { aoR: 70, edgeR: 5, eps: 0.8 };
export const QUAY = {
  'q-cab': [J('coat', cab, [-1290, -260, -1060], [1290, 2300, 1060], 21, cabAll), J('glass', cabGlass, [-1230, 1180, -1010], [1230, 2050, 960], 24, cabAll), J('dark', cabDark, [-1600, -240, -1180], [1600, 2180, 420], 17, cabAll, S), J('glass:front', lampF, [-1110, -60, -1120], [1110, 2310, -500], 16, cabAll, S)],
  'q-fork': [J('coat', forkBody, [-570, 120, -560], [570, 1080, 1370], 15, forkAll), J('dark', forkCage, [-500, 860, -470], [500, 2170, 1060], 13, forkAll, S), J('leather', forkSeat, [-260, 960, -320], [260, 1620, 800], 12, forkAll, S)],
  'q-tug': [J('coat', tugBody, [-640, 230, -1310], [640, 940, 1190], 15, tugAll), J('dark', tugDark, [-470, 230, -1370], [470, 1400, 1380], 13, tugAll, S), J('glass:front', tugLamp, [-440, 640, -1280], [440, 800, -1170], 9, tugAll, S)],
  'q-wheel': [J('leather', tyre, [-165, -530, -530], [165, 530, 530], 9.5, wheelAll, S), J('enamel', rim, [-150, -310, -310], [150, 310, 310], 9, wheelAll, S), J('steel', nuts, [40, -135, -135], [165, 135, 135], 6, wheelAll, { aoR: 30, edgeR: 3 })],
  'q-sacks': [J('cloth', sacks, [-700, -20, -560], [700, 640, 560], 13, sacks, S)],
  'q-tarp': [J('cloth', tarp, [-700, -10, -700], [700, 960, 700], 15, any(tarp, tarpRope)), J('cloth:rope', tarpRope, [-230, 0, -700], [250, 960, 700], 9, any(tarp, tarpRope), S)],
  'q-drum': [J('coat', drum, [-315, -10, -315], [315, 890, 315], 10, drum, S)], 'q-coil': [J('cloth', coil, [-600, -5, -600], [900, 320, 600], 12, coil, { aoR: 50, edgeR: 5, eps: 0.8 })],
  'q-helmet': [J('plastic', helmet, [-160, -12, -195], [160, 150, 170], 5, helmet, { aoR: 30, edgeR: 3, eps: 0.5 })],
  'q-gull': [J('cloth', gullBody, [-80, -70, -220], [80, 100, 300], 7, gullBody, { aoR: 30, edgeR: 4 }), J('leather:beak', beak, [-14, 20, -250], [14, 62, -176], 4, beak, { aoR: 10 })], 'q-wing': [J('cloth', gullWing, [-16, -12, -130], [640, 60, 190], 7, gullWing, { aoR: 20, edgeR: 3 })],
};
