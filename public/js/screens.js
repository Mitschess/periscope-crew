// Live instrument screens drawn on 2D canvases.
import { ROADS, TUG_RANGE } from '/shared/harbour.js';
import { PORT, ROOMS, WORLD_R, groundHeight, wrap, wrap360, bearingTo, SHIP_TYPES, FIRE_LIMIT, PERISCOPE_DEPTH, TAU, WAY_SPEEDS } from '/shared/world.js';
import { CLASS } from '/shared/ships.js';
import { hull } from '/shared/boats.js';
import { WINDOW, SLOW, AREA_R, TARGET } from '/shared/strike.js';
const F = (s, w = 600) => `${w} ${s}px "Barlow Condensed"`, deg = (r) => String(Math.round(wrap360(r) * 180 / Math.PI) % 360).padStart(3, '0');
import { BORDERS, EDGE, PLACES, coldAt } from '/shared/coast.js';
import { MISSIONS } from '/shared/missions.js';
import { K } from './keys.js';
import { drawSonar } from './sonar.js';
import { MAIN, remember } from './panels.js';
const WAR = (c) => c.type === 'destroyer' || c.type === 'hunter';
const C = { bg: '#05090c', line: '#1a2f38', dim: '#6f8c96', text: '#dbe6e8', mint: '#45d08c', amber: '#e8ab3a', red: '#e5533b', blue: '#4fa9dc' };
export const ORDERS = ['ASTERN', 'STOP', 'SLOW', 'HALF', 'FULL', 'FLANK'];
const text = (g, s, x, y, size, col = C.text, al = 'left', w = 600) => { g.font = F(size, w); g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const arc = (g, x, y, r, a = 0, b = TAU) => { g.beginPath(); g.arc(x, y, r, a, b); };
const line = (g, a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
function clear(g, w, h) { g.fillStyle = C.bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#0c171c'; g.lineWidth = 1; for (let i = 32; i < w; i += 32) line(g, i, 0, i, h); for (let i = 32; i < h; i += 32) line(g, 0, i, w, i); }

const draw = {
  ...MAIN,
  sonar: drawSonar,
  nav(g, w, h, s, ui) {
    const b = s.sub, k = ui.zoom, cx = w / 2, cy = h / 2, P = (x, z) => [cx + (x - b.x) * k, cy + (z - b.z) * k]; g.fillStyle = '#c3d8de'; g.fillRect(0, 0, w, h); const [mx, my] = P(-EDGE, -EDGE); g.imageSmoothingEnabled = true; g.drawImage(chart(), mx, my, EDGE * 2 * k, EDGE * 2 * k);
    g.strokeStyle = 'rgba(60,70,80,.22)'; g.lineWidth = 2; for (let v = -4600; v <= 4600; v += 200) { const [x, y] = P(v, v); line(g, x, 0, x, h); line(g, 0, y, w, y); } g.strokeStyle = '#a33b2c'; g.setLineDash([16, 12]); g.lineWidth = 4; const [ox, oy] = P(0, 0); arc(g, ox, oy, WORLD_R * k); g.stroke(); g.setLineDash([]); placeNames(g, P, k, w, h, { sea: 'rgba(28,82,120,.8)', land: 'rgba(70,56,30,.85)', town: '#3d3220', border: 'rgba(120,70,40,.55)' }, 1.5);
    const M = MISSIONS[s.patrol]?.k; if (s.report && M !== 'rescue' && !s.contacts.some((c) => c.type !== 'destroyer')) { const [x, y] = P(s.report.x, s.report.z), r = 160 * k; g.fillStyle = 'rgba(163,59,44,.18)'; arc(g, x, y, r); g.fill(); g.strokeStyle = '#a33b2c'; g.lineWidth = 4; arc(g, x, y, r); g.stroke(); const f = [Math.sin(s.report.h), -Math.cos(s.report.h)]; if (!s.report.still) line(g, x, y, x + f[0] * r * 2, y + f[1] * r * 2); text(g, M === 'hunter' ? 'SUBMARINE REPORTED' : M === 'photo' ? 'SHIP REPORTED' : 'CONVOY REPORTED', x, y - r - 18, 26, '#a33b2c', 'center', 700); }
    if (s.big) { const on = s.big.k !== 'hit', [x, y] = P(s.big.x, s.big.z), [tx, ty] = P(TARGET.x, TARGET.z); g.strokeStyle = g.fillStyle = '#a33b2c'; g.lineWidth = 4; if (on) { g.globalAlpha = 0.14; arc(g, x, y, AREA_R * k); g.fill(); g.globalAlpha = 1; g.setLineDash([14, 10]); arc(g, x, y, AREA_R * k); g.stroke(); line(g, x, y, tx, ty); g.setLineDash([]); text(g, 'LAUNCH AREA', x, y - AREA_R * k - 18, 26, '#a33b2c', 'center', 700); } const r = 20; arc(g, tx, ty, r); g.stroke(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(g, tx + a * r * 0.5, ty + c * r * 0.5, tx + a * r * 1.6, ty + c * r * 1.6); text(g, on ? 'TARGET' : 'DESTROYED', tx + 38, ty, 26, '#a33b2c', 'left', 700); }
    for (const q of s.etorps) { const [x, y] = P(q.x, q.z); g.strokeStyle = g.fillStyle = '#d11f10'; g.lineWidth = 4; line(g, x, y, x - Math.sin(q.h) * 30, y + Math.cos(q.h) * 30); arc(g, x, y, 7); g.fill(); }
    for (const c of s.rafts) { const [x, y] = P(c.x, c.z); g.strokeStyle = '#c2541c'; g.lineWidth = 4; arc(g, x, y, Math.max(9, 48 * k)); g.stroke(); g.fillStyle = '#c2541c'; arc(g, x, y, 8); g.fill(); text(g, 'LIFE RAFT', x + 16, y - 20, 24, '#a5400f', 'left', 700); }
    if (s.port) { const [x, y] = P(ROADS.x, ROADS.z), [q, r] = P(PORT.x, PORT.z); g.save(); g.translate(q, r); g.rotate(PORT.h); g.fillStyle = '#5a5f5c'; g.fillRect(6 * k, -46 * k, 18 * k, 108 * k); g.restore(); g.strokeStyle = g.fillStyle = '#14507a'; g.lineWidth = 3; g.setLineDash([6, 7]); arc(g, x, y, TUG_RANGE * k); g.stroke(); g.setLineDash([]); g.lineWidth = 4; arc(g, x, y - 12, 4); g.stroke(); line(g, x, y - 8, x, y + 14); line(g, x - 7, y - 3, x + 7, y - 3); g.beginPath(); g.arc(x, y + 3, 11, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); text(g, 'HOME HARBOUR', x, y + TUG_RANGE * k + 20, 24, '#14507a', 'center', 700); }
    for (const c of s.crates) { const [x, y] = P(c.x, c.z); g.fillStyle = '#2f7d4f'; g.fillRect(x - 9, y - 9, 18, 18); g.fillStyle = '#fff6e0'; g.fillRect(x - 2, y - 7, 4, 14); g.fillRect(x - 7, y - 2, 14, 4); }
    for (const c of s.contacts) { const [x, y] = P(c.x, c.z), col = WAR(c) ? '#b32617' : c.type ? '#14507a' : '#5b4a72'; g.globalAlpha = 0.4 + c.q * 0.6; g.strokeStyle = g.fillStyle = col; g.lineWidth = 4; line(g, x, y, x + c.vx * 40 * k, y + c.vz * 40 * k); g.save(); g.translate(x, y); g.rotate(Math.atan2(c.vx, -c.vz)); g.beginPath(); g.moveTo(0, -18); g.lineTo(9, 12); g.lineTo(-9, 12); g.fill(); g.restore(); text(g, c.type ? CLASS[c.cls]?.name || SHIP_TYPES[c.type].name : 'Sonar contact', x + 18, y - 14, 24, col, 'left', 700); g.globalAlpha = 1; }
    drawRoute(g, s, ui, P, cx, cy);
    g.save(); g.translate(cx, cy); g.rotate(b.h); g.fillStyle = '#153a46'; g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(14, -6, 8, 24); g.lineTo(-8, 24); g.quadraticCurveTo(-14, -6, 0, -26); g.fill(); g.strokeStyle = '#153a46'; g.lineWidth = 2; line(g, 0, -28, 0, -70); g.restore();
    g.fillStyle = 'rgba(245,236,210,.85)'; g.fillRect(w - 250, h - 62, 236, 48); const m = k > 0.5 ? 200 : 400; g.fillStyle = '#153a46'; g.fillRect(w - 236, h - 30, m * k, 6); text(g, m + ' m', w - 30, h - 42, 24, '#153a46', 'right'); text(g, 'N ↑', 40, 40, 38, '#a33b2c', 'left', 700);
    if (ui.navOn) { g.strokeStyle = '#c0392b'; g.lineWidth = 4; const [x, y] = ui.cur; line(g, x - 18, y, x + 18, y); line(g, x, y - 18, x, y + 18); arc(g, x, y, 11); g.stroke(); }
  },
};
const cruise = draw.missile; draw.missile = (g, w, h, s, ui) => (s.big && !['sail', 'hit'].includes(s.big.k) ? launch(g, w, h, s) : cruise(g, w, h, s, ui));
/** The missile console during the last job: code, depth, silo, keys */
function launch(g, w, h, s) {
  const b = s.sub, q = s.big, past = q.k !== 'code', hot = q.k === 'count' || q.k === 'fly', box = (x, y, bw, bh, on, t, c = C.mint) => { g.fillStyle = on ? c : '#101d23'; g.fillRect(x, y, bw, bh); text(g, t, x + bw / 2, y + bh / 2 + 1, 28, on ? '#06140d' : C.dim, 'center', 700); }; clear(g, w, h);
  text(g, 'BALLISTIC MISSILE', 24, 36, 40, C.text, 'left', 700); text(g, `SILO ${q.n + 1}`, 744, 36, 34, C.amber, 'right', 700);
  text(g, past ? 'CODE ACCEPTED' : 'TYPE THE CODE: KEYS 1 TO 4', 24, 92, 26, past ? C.mint : C.amber, 'left', 700); for (let i = 0; i < 4; i++) { const on = past || i < q.typed, x = 24 + i * 118; g.fillStyle = '#0b1419'; g.fillRect(x, 114, 104, 112); g.lineWidth = i === q.typed && !past ? 6 : 3; g.strokeStyle = on ? C.mint : i === q.typed ? C.amber : C.line; g.strokeRect(x, 114, 104, 112); text(g, on ? q.code[i] : '', x + 52, 174, 88, C.mint, 'center', 700); }
  const dok = b.depth >= WINDOW[0] && b.depth <= WINDOW[1], sok = Math.abs(b.speed) <= SLOW; text(g, 'DEPTH', 24, 272, 24, C.dim); text(g, `${Math.round(b.depth)} m`, 24, 312, 54, dok ? C.mint : C.red, 'left', 700); text(g, `${WINDOW[0]} TO ${WINDOW[1]} m`, 24, 352, 24, C.dim); text(g, 'SPEED', 230, 272, 24, C.dim); text(g, `${Math.abs(b.speed * 1.94).toFixed(1)} kn`, 230, 312, 54, sok ? C.mint : C.red, 'left', 700); text(g, `UNDER ${(SLOW * 1.94).toFixed(0)} kn`, 230, 352, 24, C.dim);
  text(g, 'SILO', 24, 404, 24, C.dim); g.fillStyle = '#101d23'; g.fillRect(24, 422, 462, 26); g.fillStyle = q.silo >= 1 ? C.mint : C.amber; g.fillRect(24, 422, 462 * q.silo, 26); text(g, q.silo >= 1 ? 'OPEN' : q.silo > 0 ? 'OPENING' : 'SHUT', 486, 404, 26, q.silo >= 1 ? C.mint : C.dim, 'right', 700);
  box(24, 476, 224, 76, q.a >= 1, 'CAPTAIN’S KEY'); box(262, 476, 224, 76, q.b >= 1, 'WEAPONS KEY');
  // the missile in its tube
  g.save(); g.translate(632, 0); g.strokeStyle = hot ? C.red : C.dim; g.lineWidth = 4; line(g, -62, 130, -62, 540); line(g, 62, 130, 62, 540); line(g, -62, 540, 62, 540); g.save(); g.translate(-62, 130); g.rotate(-q.silo * 1.75); g.strokeStyle = q.silo >= 1 ? C.mint : C.amber; g.lineWidth = 9; line(g, 0, 0, 124, 0); g.restore(); const up = q.k === 'fly' ? Math.min(700, q.t * 260) : 0; g.beginPath(); g.rect(-130, 60, 260, 500); g.clip(); g.fillStyle = hot ? C.red : past ? C.amber : '#31434b'; g.beginPath(); g.moveTo(0, 158 - up); g.quadraticCurveTo(38, 196 - up, 42, 250 - up); g.lineTo(42, 512 - up); g.lineTo(-42, 512 - up); g.lineTo(-42, 250 - up); g.quadraticCurveTo(-38, 196 - up, 0, 158 - up); g.fill(); g.fillStyle = '#05090c'; for (const y of [268, 360, 440]) g.fillRect(-42, y - up, 84, 6); g.restore();
  if (q.k === 'count') text(g, Math.max(1, Math.ceil(4 - q.t)).toString(), 632, 340, 150, '#fff', 'center', 700); if (q.k === 'fly') text(g, 'AWAY', 632, 330, 60, C.red, 'center', 700);
}
let map; export function chart() { // land, heights and shallow water, drawn once
  const N = 1150, S = EDGE * 2 / N; if (map) return map; map = document.createElement('canvas'); map.width = map.height = N; const g = map.getContext('2d'), im = g.createImageData(N, N), D = im.data, H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = groundHeight(-EDGE + (i + 0.5) * S, -EDGE + (j + 0.5) * S);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, y = H[q]; let c; if (y > 1) { const k = coldAt(-EDGE + i * S, -EDGE + j * S), u = Math.min(1, y / 110), sun = Math.max(-26, Math.min(26, (y - H[Math.max(0, q - N - 1)]) * 2.4)); c = [214 + k * 24 - u * 34 + sun, 200 + k * 36 - u * 40 + sun, 150 + k * 84 - u * 34 + sun]; } else c = y > -1 ? [96, 112, 88] : y > -14 ? [115, 182, 239] : y > -70 ? [152, 197, 242] : y > -95 ? [186, 213, 225] : [204, 224, 230]; D[q * 4] = c[0]; D[q * 4 + 1] = c[1]; D[q * 4 + 2] = c[2]; D[q * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return map; }
/** Names of seas, countries and towns, and the borders. k: pixels for a metre. ink: colours for sea, land, town, border. u: size of the letters */
export function placeNames(g, P, k, w, h, ink, u = 1) {
  g.save(); g.lineJoin = 'round'; g.strokeStyle = ink.border; g.lineWidth = 1.5 * u; g.setLineDash([7 * u, 4 * u, 2 * u, 4 * u]); for (const L of BORDERS) { g.beginPath(); L.forEach((q, i) => { const p = P(...q); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.stroke(); } g.setLineDash([]);
  for (const q of PLACES) { const sea = q.k === 'sea' || q.k === 'strait', isle = q.k === 'isle', town = q.k === 'town'; if ((town && k < 0.17) || ((isle || q.k === 'strait') && k < 0.115) || (q.k === 'minor' && k < 0.15)) continue; const [x, y] = P(q.x, q.z), s = u * (town || isle ? 15 : Math.min(34, 13 + k * 42)); if (x < -200 || y < -40 || x > w + 200 || y > h + 40) continue; g.font = `${sea ? 'italic 600' : '700'} ${s}px "Barlow Condensed"`; g.letterSpacing = sea || !town ? `${s * 0.16}px` : '0px'; g.textAlign = town ? 'left' : 'center'; g.textBaseline = 'middle'; g.fillStyle = sea ? ink.sea : town ? ink.town : ink.land; if (town) { g.beginPath(); g.arc(x, y, 3.2 * u, 0, TAU); g.fill(); } const X = x + (town ? 8 * u : 0), Y = y + (isle ? 26 * u : 0); if (ink.halo) { g.strokeStyle = ink.halo; g.lineWidth = 3 * u; g.strokeText(q.name, X, Y); } g.fillText(q.name, X, Y); }
  g.restore();
}
/** The captain's route: numbered points, and a card with the depth and speed ordered for each leg. */
function drawRoute(g, s, ui, P, cx, cy) {
  const b = s.sub, R = s.route, ink = '#a5480a', on = s.plan?.cmd === 'way', pick = Math.min(ui.way ?? 0, R.length - 1); if (!R.length) return;
  g.strokeStyle = '#d0731e'; g.lineWidth = 4; let px = cx, py = cy; R.forEach((w, i) => { const [x, y] = P(w[0], w[1]); g.setLineDash(i ? [10, 8] : on ? [] : [10, 8]); line(g, px, py, x, y); px = x; py = y; }); g.setLineDash([]);
  R.forEach((w, i) => { const [x, y] = P(w[0], w[1]), me = i === pick && ui.navOn; if (me) { g.strokeStyle = ink; g.lineWidth = 3; arc(g, x, y, 27); g.stroke(); } g.fillStyle = me ? ink : '#d0731e'; arc(g, x, y, 19); g.fill(); text(g, i + 1, x, y + 1, 26, '#fff8ea', 'center', 700); text(g, `${w[2] ? w[2] + ' m' : 'SURFACE'}, ${WAY_SPEEDS[w[3]]}`, x + 32, y, 24, ink, 'left', 700); });
  const rows = R.slice(0, 8), W = 404, H = 84 + rows.length * 34 + (R.length > 8 ? 28 : 0), X = 1024 - W - 16, Y = 16, V = [0, 0, 2.5, 5, 8, 11]; g.fillStyle = 'rgba(247,240,220,.93)'; g.fillRect(X, Y, W, H); g.strokeStyle = 'rgba(21,58,70,.5)'; g.lineWidth = 2; g.strokeRect(X, Y, W, H);
  text(g, 'ROUTE', X + 16, Y + 26, 30, '#153a46', 'left', 700); text(g, on ? 'CREW ON THE WAY' : 'NOT ORDERED YET', X + W - 16, Y + 26, 24, on ? '#2b7048' : '#a33b2c', 'right', 700); let x = b.x, z = b.z, t = 0;
  rows.forEach((w, i) => { const d = Math.hypot(w[0] - x, w[1] - z), y = Y + 64 + i * 34; t += d / (V[w[3]] * hull.speed); [x, z] = w; if (i === pick && ui.navOn) { g.fillStyle = 'rgba(208,115,30,.2)'; g.fillRect(X + 8, y - 16, W - 16, 32); } const c = '#153a46'; text(g, i + 1, X + 30, y, 25, ink, 'center', 700); text(g, w[2] ? w[2] + ' m' : 'SURF', X + 112, y, 25, c, 'right'); text(g, WAY_SPEEDS[w[3]], X + 130, y, 25, c); text(g, Math.round(d / 10) * 10 + ' m', X + 300, y, 25, c, 'right'); text(g, `${Math.floor(t / 60)}:${String(Math.round(t % 60) % 60).padStart(2, '0')}`, X + W - 16, y, 25, c, 'right'); });
  if (R.length > 8) text(g, `and ${R.length - 8} more`, X + 16, Y + H - 30, 22, '#153a46');
}
export function paintScreen(key, scr, snap, ui) { remember(snap); const c = scr.ctx.canvas; scr.ctx.setTransform(1, 0, 0, 1, 0, 0); draw[key](scr.ctx, c.width, c.height, snap, ui); scr.tex.needsUpdate = true; }

function marks(g, list) {
  for (const m of list) { const s = Math.min(Math.max(22, m.size), g.canvas.height * 0.3); g.strokeStyle = m.hostile ? C.red : C.amber; g.lineWidth = 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(m.x + a * s, m.y + b * s * 0.6 - b * 10); g.lineTo(m.x + a * s, m.y + b * s * 0.6); g.lineTo(m.x + a * s - a * 10, m.y + b * s * 0.6); g.stroke(); } text(g, `${m.name}  ${m.range} m`, m.x, m.y - s * 0.6 - 16, 22, m.hostile ? C.red : C.amber, 'center', 700); }
}
/** Full-window periscope view: mask, crosshair, bearing tape and ship marks. */
export function paintScope(g, W, H, o) {
  g.clearRect(0, 0, W, H); const cx = W / 2, cy = H / 2, r = Math.min(W, H) * 0.47; g.fillStyle = '#030506'; 
  if (o.binoc) { // two overlapping round fields
    const R = Math.min(H * 0.48, W * 0.33), d = R * 0.5; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) { const q = g.createRadialGradient(cx + s * d, cy, R * 0.9, cx + s * d, cy, R); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; arc(g, cx + s * d, cy, R); g.fill(); } g.globalCompositeOperation = 'source-over'; marks(g, o.marks);
    g.strokeStyle = 'rgba(10,16,18,.8)'; g.lineWidth = 2; line(g, cx - 16, cy, cx + 16, cy); line(g, cx, cy - 16, cx, cy + 16); text(g, deg(o.bearing) + '°', cx, cy + R * 0.72, 32, '#fff', 'center', 700); text(g, `${o.zoom.toFixed(1)}×`, cx, cy + R * 0.72 + 32, 24, '#fff', 'center'); return; }
  g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, cy, r, 0, TAU, true); g.fill();
  const v = g.createRadialGradient(cx, cy, r * 0.72, cx, cy, r); v.addColorStop(0, 'rgba(4,9,11,0)'); v.addColorStop(1, 'rgba(4,9,11,.85)'); g.fillStyle = v; arc(g, cx, cy, r + 2); g.fill();
  if (o.dead) { g.fillStyle = 'rgba(4,9,11,.93)'; arc(g, cx, cy, r + 2); g.fill(); text(g, o.dead, cx, cy, 34, C.amber, 'center', 700); return; }
  g.strokeStyle = g.fillStyle = 'rgba(10,20,22,.85)'; g.lineWidth = 2; line(g, cx - r, cy, cx - 14, cy); line(g, cx + 14, cy, cx + r, cy); line(g, cx, cy - r, cx, cy - 14); line(g, cx, cy + 14, cx, cy + r); for (let i = 1; i < 13; i++) for (const s of [-1, 1]) { const q = i * r / 13, l = i % 4 ? 7 : 15; line(g, cx + s * q, cy - l, cx + s * q, cy + l); if (i % 4 === 0) line(g, cx - l, cy + s * q, cx + l, cy + s * q); }
  marks(g, o.marks);
  const y = cy - r + Math.max(54, r * 0.13), low = y + 22, half = Math.sqrt(Math.max(0, r * r - (cy - low) ** 2)), ppd = half / 31; g.save(); g.fillStyle = 'rgba(3,5,6,.5)'; g.beginPath(); g.arc(cx, cy, r + 3, 0, TAU); g.clip(); g.fillRect(cx - r - 4, cy - r - 4, r * 2 + 8, low - cy + r + 4); g.fillStyle = 'rgba(226,232,232,.28)'; g.fillRect(cx - half, low - 1, half * 2, 1.5); for (let d = -40; d <= 40; d++) { const b = Math.round(wrap360(o.bearing) * 57.2958) + d, x = cx + (d - (wrap360(o.bearing) * 57.2958 - Math.round(wrap360(o.bearing) * 57.2958))) * ppd, fade = Math.max(0, Math.min(1, (half - 14 - Math.abs(x - cx)) / (half * 0.22))); if (fade <= 0) continue; g.globalAlpha = fade; g.fillStyle = C.text; g.fillRect(x - 1, low - (b % 10 ? (b % 5 ? 5 : 9) : 14), b % 5 ? 1 : 2, b % 10 ? (b % 5 ? 5 : 9) : 14); if (b % 5) continue; if (b % 10 === 0) text(g, String((b + 360) % 360).padStart(3, '0'), x, y - 7, 22, C.text, 'center'); } g.restore(); g.fillStyle = C.amber; g.beginPath(); g.moveTo(cx, low + 1); g.lineTo(cx - 8, low + 14); g.lineTo(cx + 8, low + 14); g.fill(); text(g, `${o.zoom.toFixed(1)}×`, cx + r * 0.62, cy + r * 0.62, 28, C.text, 'center', 700);
}
