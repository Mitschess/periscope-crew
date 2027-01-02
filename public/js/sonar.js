// The sonar screen: who makes noise where, what it is made of (spectrum), how that changes (waterfall), and a book of known sounds to compare with.
import { SOUNDS, SOUND, WHALES, level, beat, call, at, freq } from '/shared/sounds.js';
import { wrap, wrap360, bearingTo, TAU } from '/shared/world.js';
import { CLASS } from '/shared/ships.js';
import { K } from './keys.js';
import { facts, profile } from './profiles.js';
const C = { bg: '#060b0f', line: '#1d3540', dim: '#7b98a3', text: '#e4eef0', mint: '#4fd996', amber: '#f0b13f', red: '#ec5a41', blue: '#54b4ea' };
const F = (s, w = 600) => `${w} ${s}px "Barlow Condensed"`, deg = (r) => String(Math.round(wrap360(r) * 180 / Math.PI) % 360).padStart(3, '0');
const text = (g, s, x, y, size, col = C.text, al = 'left', w = 600) => { g.font = F(size, w); g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const arc = (g, x, y, r, a = 0, b = TAU) => { g.beginPath(); g.arc(x, y, r, a, b); }, line = (g, a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
const FALL = 156, SPAN = 0.11, X0 = 312, X1 = 756, N = X1 - X0, FS = Float32Array.from({ length: N }, (_, i) => freq(i / (N - 1)));
const seen = { fall: null, live: new Float32Array(N), book: new Map(), t: 0, pulse: new Float32Array(100) };
/** How clearly the listened bearing hears a source */
export const ear = (h, b) => { const o = Math.abs(wrap(h[0] - b)) / SPAN; return h[1] * Math.exp(-o * o * 1.6); };
/** The strongest sound on the yellow line: [what, how loud, speed, id] */
export function heardAt(s) { let best = null, v = 0.02; for (const h of s.sonar.heard) { const e = ear(h, s.sonar.b); if (e > v) { v = e; best = h; } } return best && { k: SOUNDS[best[2]].k, v, sp: best[3], id: best[4], ear: best[5], known: !!best[6] }; }
const picture = (k) => { let p = seen.book.get(k); if (!p) { p = Float32Array.from(FS, (f) => level(k, f)); seen.book.set(k, p); } return p; };

function listen(s, t) {
  const L = seen.live, own = Math.abs(s.sub.speed), deaf = s.hazards.some((q) => q.sys === 'sonar');
  for (let i = 0; i < N; i++) { const u = i / N; let v = 0.07 + 0.11 * Math.exp(-u * 3) + Math.random() * 0.1 + own * 0.014 * Math.exp(-(((u - 0.52) / 0.2) ** 2)); L[i] = deaf ? Math.random() * 0.08 : v; }
  if (deaf) return; for (const h of s.sonar.heard) { const e = ear(h, s.sonar.b); if (e < 0.02) continue; const k = SOUNDS[h[2]].k, q = Math.min(1, 0.42 + e * 0.75), rough = 0.28 * (1 - h[5] * 0.75); for (let i = 0; i < N; i++) { const v = level(k, FS[i], t + h[4] * 1.7, h[3]); if (v > 0.01) L[i] = Math.max(L[i], v * q * (1 - rough * Math.random()) + L[i] * 0.35); } }
}
const tone = (v) => { v = Math.min(1, Math.max(0, v)); return [v * v * v * 235, 16 + v * 238, 14 + v * 92 + v * v * 60]; };
/** One row of the waterfall: speckle, and a thin bright line for every tone of what you hear. The lines wander a little, as they do. */
function lines(s, t) {
  const R = seen.row ??= new Float32Array(N), own = Math.abs(s.sub.speed); for (let i = 0; i < N; i++) { const u = i / N; R[i] = 0.05 + Math.pow(Math.random(), 3) * (0.3 + 0.16 * Math.exp(-u * 4)) + own * 0.01 * Math.exp(-(((u - 0.52) / 0.2) ** 2)) * Math.random(); } if (s.hazards.some((q) => q.sys === 'sonar')) return R;
  for (const h of s.sonar.heard) { const e = ear(h, s.sonar.b); if (e < 0.02) continue; const o = SOUNDS[h[2]], q = Math.min(1, 0.5 + e * 0.7), T = t + h[4] * 1.7; for (let i = 0; i < N; i++) { const v = level(o.k, FS[i], T, h[3]); if (v > 0.03) R[i] = Math.max(R[i], R[i] * 0.6 + v * v * q * (0.5 + 0.3 * Math.random())); }
    if (!o.whale) for (const [f, a] of SOUND[o.k].lines || []) { const x = at(f) * N + Math.sin(T * 0.42 + f) * 2.6 + Math.sin(T * 0.17 + f * 3) * 2.2, lo = Math.max(0, Math.floor(x - 3)), hi = Math.min(N - 1, Math.ceil(x + 3)); for (let i = lo; i <= hi; i++) R[i] = Math.max(R[i], Math.min(1, 0.5 + a * 0.6) * q * Math.exp(-((i - x) ** 2) / 1.5) * (0.72 + 0.28 * Math.random())); } }
  return R;
}
function plot(g, L, y0, h, col, fill, k = 1) { g.beginPath(); g.moveTo(X0, y0 + h); for (let i = 0; i < N; i++) g.lineTo(X0 + i, y0 + h - Math.min(1, L[i] * k) * h); g.lineTo(X1, y0 + h); if (fill) { g.fillStyle = fill; g.fill(); } if (col) { g.strokeStyle = col; g.lineWidth = 2; g.stroke(); } }
const WAR = (c) => c.type === 'destroyer' || c.type === 'hunter', SHORT = { cargo: 'CARGO', tanker: 'TANKER', destroyer: 'WARSHIP', hunter: 'SUB', whale: 'WHALE' }, called = (c) => (CLASS[c.cls]?.name || SHORT[c.type]).toUpperCase();
const ROWS = 4;
/** A card out of the recognition book: what she looks like from the side, how big she is and what she carries */
function card(g, x, y, w, h, k) {
  const f = facts(k), ink = '#17191b'; g.fillStyle = '#b8ae8c'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(60,44,20,.16)'; g.fillRect(x, y, w, 2); g.fillRect(x, y + h - 2, w, 2); text(g, f.name, x + 12, y + 17, 25, '#7a1a10', 'left', 700); const n = g.measureText(f.name).width; if (f.role) text(g, f.role, x + 21 + n, y + 18, 19, '#4a4331'); text(g, f.size, x + w - 12, y + 17, 20, ink, 'right', 700);
  g.fillStyle = 'rgba(40,34,18,.4)'; g.fillRect(x + 12, y + 30, w - 24, 1); profile(g, k, x + 16, y + 34, w - 32, h - 62, ink); text(g, f.tons, x + 12, y + h - 13, 20, ink, 'left', 700); text(g, f.arms, x + w - 12, y + h - 13, 19, '#4a4331', 'right');
}
/** Pages of the book: [name, first sound, how many] */
export const PAGES = ['Merchant', 'Warship', 'Submarine', 'Whale'].map((n) => [n, SOUNDS.findIndex((o) => o.group === n), SOUNDS.filter((o) => o.group === n).length]);

export function drawSonar(g, w, h, s, ui) {
  const b = s.sub, t = performance.now() / 1000, a = s.sonar.b, cx = 150, cy = 150, r = 124, pick = SOUNDS[ui.book ?? 0], on = heardAt(s), broken = s.hazards.some((q) => q.sys === 'sonar'); g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
  // ---- where: compass with a beam for everything that makes noise
  g.fillStyle = '#04140f'; arc(g, cx, cy, r); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#15402f'; for (const k of [0.5, 1]) { arc(g, cx, cy, r * k); g.stroke(); } for (let i = 0; i < 12; i++) { const q = i * TAU / 12; line(g, cx + Math.sin(q) * r * 0.16, cy - Math.cos(q) * r * 0.16, cx + Math.sin(q) * r, cy - Math.cos(q) * r); }
  for (const [q, v, , , id, , known] of s.sonar.heard) { const d = 0.05 + 0.03 * (1 - v), f = 0.7 + 0.3 * Math.sin(t * 5 + id); g.fillStyle = known ? `rgba(79,169,220,${0.16 + v * 0.3 * f})` : `rgba(93,255,176,${0.2 + v * 0.42 * f})`; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, q - Math.PI / 2 - d, q - Math.PI / 2 + d); g.fill(); }
  if (b.ping > 0) { const k = (6 - b.ping) / 1.6; if (k < 1) { g.strokeStyle = C.mint; g.lineWidth = 5; arc(g, cx, cy, r * k); g.stroke(); } }
  for (const c of s.contacts) { const d = Math.hypot(c.x - b.x, c.z - b.z), q = bearingTo(b.x, b.z, c.x, c.z), k = Math.min(1, d / 1300) * r; g.fillStyle = WAR(c) ? C.red : c.type === 'whale' ? C.blue : c.type ? C.mint : C.text; g.globalAlpha = 0.35 + c.q * 0.65; arc(g, cx + Math.sin(q) * k, cy - Math.cos(q) * k, 6.5); g.fill(); if (c.type) text(g, called(c), cx + Math.sin(q) * k, cy - Math.cos(q) * k - 15, 17, g.fillStyle, 'center', 700); g.globalAlpha = 1; }
  for (const q of s.etorps) { const d = Math.min(1, Math.hypot(q.x - b.x, q.z - b.z) / 700) * r, z = bearingTo(b.x, b.z, q.x, q.z), X = cx + Math.sin(z) * d, Y = cy - Math.cos(z) * d; g.strokeStyle = g.fillStyle = Math.sin(t * 14) > 0 ? '#ff3b2a' : '#8a1d12'; g.lineWidth = 3; line(g, cx, cy, X, Y); g.beginPath(); g.moveTo(X, Y - 10); g.lineTo(X + 9, Y + 7); g.lineTo(X - 9, Y + 7); g.fill(); }
  for (const q of s.decoys) if (!q.k) { const d = Math.min(1, Math.hypot(q.x - b.x, q.z - b.z) / 700) * r, z = bearingTo(b.x, b.z, q.x, q.z); g.strokeStyle = C.blue; g.lineWidth = 2; arc(g, cx + Math.sin(z) * d, cy - Math.cos(z) * d, 4 + (t * 14) % 10); g.stroke(); }
  g.strokeStyle = C.amber; g.lineWidth = 4; line(g, cx, cy, cx + Math.sin(a) * (r + 8), cy - Math.cos(a) * (r + 8)); g.save(); g.translate(cx, cy); g.rotate(b.h); g.fillStyle = '#f5ecd2'; g.beginPath(); g.ellipse(0, 0, 5, 15, 0, 0, TAU); g.fill(); g.restore(); text(g, 'N', cx, 13, 20, C.text, 'center', 700);
  text(g, deg(a) + '°', 290, 22, 34, C.amber, 'right', 700);
  // ---- what: spectrum of the yellow line, with the chosen page of the book laid over it
  const y0 = 28, H = 76; g.fillStyle = '#071318'; g.fillRect(X0, y0, N, H); g.lineWidth = 1; for (const f of [5, 10, 20, 50, 100, 200, 500, 1000]) { const x = X0 + at(f) * N; g.strokeStyle = '#12262d'; line(g, x, y0, x, y0 + H); text(g, f < 1000 ? String(f) : '1k', x, 13, 19, C.dim, 'center'); } text(g, 'Hz', X1, 13, 19, C.dim, 'right');
  listen(s, t); plot(g, seen.live, y0, H, null, 'rgba(69,208,140,.5)'); plot(g, seen.live, y0, H, C.mint); g.setLineDash([5, 4]); plot(g, picture(pick.k), y0, H, C.amber, null, 0.93); g.setLineDash([]);
  // ---- how it changes: one row for each moment, newest on top
  const c = seen.fall ??= Object.assign(document.createElement('canvas'), { width: N, height: FALL }), q = c.getContext('2d', { willReadFrequently: true }); if (t - seen.t > 0.085) { seen.t = t; q.drawImage(c, 0, 0, N, FALL - 1, 0, 1, N, FALL - 1); const im = q.createImageData(N, 1), row = lines(s, t); for (let i = 0; i < N; i++) { const [R, G, B] = tone(row[i]); im.data.set([R, G, B, 255], i * 4); } q.putImageData(im, 0, 0); seen.pulse.copyWithin(1, 0); seen.pulse[0] = on ? beat(on.k, t + on.id * 1.7, on.sp) * Math.min(1, 0.3 + on.v) : 0.05 + Math.random() * 0.05; }
  g.drawImage(c, X0, 112); g.strokeStyle = C.line; g.lineWidth = 2; g.strokeRect(X0 - 1, y0 - 1, N + 2, H + 2); g.strokeRect(X0 - 1, 111, N + 2, FALL + 2); for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(190,255,214,.5)'; g.fillRect(X0, 112 + i * FALL / 4, 7, 1.5); g.fillRect(X1 - 7, 112 + i * FALL / 4, 7, 1.5); }
  // ---- the book of sounds
  const now = ui.book ?? 0, page = PAGES.findIndex(([, a, n]) => now >= a && now < a + n), [, first, many] = PAGES[page], from = first + Math.min(Math.max(0, now - first - 2), Math.max(0, many - ROWS));
  PAGES.forEach(([n], i) => { const x = 12 + i * 111.5, sel = i === page; g.fillStyle = sel ? '#2a2413' : '#0b151a'; g.fillRect(x, 282, 109, 30); text(g, n.toUpperCase(), x + 9, 298, 20, sel ? C.amber : C.dim, 'left', 700); text(g, String(i + 1), x + 102, 298, 18, sel ? C.amber : '#4a666f', 'right'); });
  if (many > ROWS) { g.fillStyle = '#10222a'; g.fillRect(459, 316, 5, 118); g.fillStyle = C.amber; g.fillRect(459, 316 + (from - first) / many * 118, 5, ROWS / many * 118); }
  SOUNDS.slice(from, Math.min(first + many, from + ROWS)).forEach((o, j) => { const i = from + j, y = 316 + j * 30, sel = i === now; g.fillStyle = sel ? '#2a2413' : '#0b151a'; g.fillRect(12, y, 444, 28); if (sel) { g.strokeStyle = C.amber; g.lineWidth = 2; g.strokeRect(13, y + 1, 442, 26); } text(g, o.label, 22, y + 15, 21, sel ? C.amber : C.text, 'left', sel ? 700 : 600); const P = picture(o.k); g.fillStyle = sel ? C.amber : '#3f6f62'; for (let n = 0; n < 220; n++) { const m = Math.max(P[n * 2], P[n * 2 + 1] || 0) * 23; if (m > 0.6) g.fillRect(226 + n, y + 26 - m, 1.3, m); } });
  card(g, 12, 440, 452, 127, pick.k);
  // ---- verdict
  const R = 474, half = on && !on.known && s.contacts.find((c) => c.id === on.id && c.type), known = on && SOUND[on.k].name, full = on?.ear ?? 0; g.fillStyle = '#0b151a'; g.fillRect(R, 284, 282, 283);
  text(g, broken ? 'SONAR IS BROKEN' : !on ? 'ONLY SEA HERE' : on.known ? known.toUpperCase() : half ? `${SHORT[half.type]}, WHICH ONE?` : 'UNKNOWN SOUND', R + 14, 306, 29, broken ? C.red : !on ? C.dim : on.known ? C.blue : C.mint, 'left', 700);
  g.fillStyle = '#071318'; g.fillRect(R + 14, 324, 254, 34); g.fillStyle = on ? C.mint : '#24453c'; for (let i = 0; i < 100; i++) { const v = seen.pulse[i] * 15; g.fillRect(R + 264 - i * 2.5, 341 - v, 1.7, v * 2); }
  const wordy = (str, y, size, col) => { g.font = F(size); let row = ''; for (const w2 of str.split(' ')) { if (g.measureText(row + w2).width > 254) { text(g, row, R + 14, y, size, col); y += size + 2; row = ''; g.font = F(size); } row += w2 + ' '; } text(g, row, R + 14, y, size, col); return y + size + 2; };
  if (on && !on.known) { g.fillStyle = '#132228'; g.fillRect(R + 14, 366, 254, 8); g.fillStyle = full >= 1 ? C.mint : C.amber; g.fillRect(R + 14, 366, 254 * full, 8); text(g, full >= 1 ? `${K.label('KeyF')} = ${pick.name}` : 'Hold still, the picture gets clearer', R + 14, 390, 21, full >= 1 ? C.text : C.amber, 'left', 700); } else if (!on) text(g, 'Turn the line onto a green beam', R + 14, 390, 21, C.dim);
  if (on?.known) { profile(g, on.k, R + 14, 364, 254, 58, C.blue); wordy(pick.tip, 440, 21, C.amber); } else wordy(pick.tip, 420, 21, C.amber);
  if (s.etorps.length) { g.fillStyle = C.red; g.fillRect(R + 14, 478, 254, 78); text(g, 'TORPEDO', R + 141, 500, 34, '#fff', 'center', 700); text(g, `PRESS ${K.label('KeyX').toUpperCase()}`, R + 141, 535, 28, '#fff', 'center', 700); }
  else { text(g, 'PING (LOUD)', R + 14, 494, 21, C.dim); text(g, b.ping > 0 ? b.ping.toFixed(0) + ' s' : 'READY', R + 268, 494, 27, b.ping > 0 ? C.amber : C.mint, 'right', 700); text(g, 'DECOYS', R + 14, 522, 21, C.dim); text(g, String(b.cm), R + 268, 522, 27, b.cm ? C.text : C.red, 'right', 700); text(g, 'ON CHART', R + 14, 550, 21, C.dim); text(g, String(s.contacts.length), R + 268, 550, 27, C.text, 'right', 700); }
}

// ---------- the headphones ----------
const LOOP = 12.0;
/** One loop of what a source sounds like. Very deep notes are raised until a small speaker can play them, as whale researchers do. */
function record(c, k) {
  const sr = 24000, whale = WHALES.includes(k), sec = k === 'blue' ? 15 : k === 'humpback' ? 9.65 : k === 'sperm' ? 5.3 : LOOP, n = Math.floor(sec * sr), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), s = SOUND[k]; let lo = 0, hi = 0, ph = 0, ph2 = 0; const W = () => Math.random() * 2 - 1;
  if (!whale) { const blades = s.blades || 4, rate = Math.round(s.beat / blades * sec) / sec, tones = s.lines.filter((q) => !q[2]).map(([f, h]) => [Math.round(f * sec) / sec, h]), cut = { cargo: 0.05, tanker: 0.03, destroyer: 0.16, hunter: 0.04 }[s.type], loud = { cargo: 1.5, tanker: 2.2, destroyer: 0.75, hunter: 0.45 }[s.type];
    for (let i = 0; i < n; i++) { const t = i / sr, turn = t * rate, b = (turn * blades) % 1, w = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(b * TAU), 3) * (0.8 + 0.2 * Math.cos(turn * TAU)); lo += (W() - lo) * cut; hi += (lo - hi) * 0.004; let v = (lo - hi) * loud * w; for (const [f, h] of tones) v += Math.sin(t * f * TAU) * h * (s.type === 'hunter' ? 0.1 : 0.05); d[i] = v; } }
  else for (let i = 0; i < n; i++) { const t = i / sr; if (k === 'sperm') { const u = t % 0.53; d[i] = W() * Math.exp(-u * 420) * 0.9 + W() * Math.exp(-Math.abs(u - 0.006) * 900) * 0.4; } else { const u = k === 'blue' ? t : t * 1, [f, a] = k === 'blue' ? (u < 9 ? [(17.4 - u * 0.12) * 4, Math.min(1, u * 0.7, (9 - u) * 0.7)] : [60, 0]) : song(u); ph += (f || 200) / sr; ph2 += (f || 200) * 2.01 / sr; d[i] = a * (Math.sin(ph * TAU) * 0.5 + Math.sin(ph2 * TAU) * 0.16 + Math.sin(ph * 3 * TAU) * 0.07); } }
  const e = Math.floor(sr * 0.02); if (whale) for (let i = 0; i < e; i++) { d[i] *= i / e; d[n - 1 - i] *= i / e; } return buf;
}
const song = (t) => call('humpback', t);
export class Headphones {
  constructor(sound) { this.sound = sound; this.on = new Map(); this.next = 0; }
  /** Call often. s: what the server says; wearing: is this player at the sonar */
  update(s, wearing) {
    const A = this.sound, c = A.c; if (!c || c.state !== 'running') return; const want = new Map(); if (wearing && !s.hazards.some((q) => q.sys === 'sonar')) for (const h of s.sonar.heard) { const e = ear(h, s.sonar.b); if (e > 0.02) { const k = SOUNDS[h[2]].k, o = want.get(k); if (!o || o[0] < e) want.set(k, [e, h[3]]); } }
    for (const [k, [v, sp]] of want) { let o = this.on.get(k); if (!o) { if (performance.now() < this.next) continue; this.next = performance.now() + 120; const n = c.createBufferSource(), g = c.createGain(); n.buffer = (this.tapes ??= {})[k] ??= record(c, k); n.loop = true; g.gain.value = 0; n.connect(g); g.connect(A.fx); if (A.deep) { const q = c.createGain(); q.gain.value = WHALES.includes(k) ? 0.5 : 0.12; g.connect(q).connect(A.deep); } n.start(0, Math.random() * 3); this.on.set(k, o = { n, g }); } o.g.gain.setTargetAtTime(0.1 + v * 0.55, c.currentTime, 0.15); if (!WHALES.includes(k)) o.n.playbackRate.setTargetAtTime(0.55 + 0.45 * sp, c.currentTime, 0.4); o.idle = 0; }
    for (const [k, o] of this.on) if (!want.has(k)) { o.g.gain.setTargetAtTime(0, c.currentTime, 0.2); if (!o.idle) o.idle = performance.now(); else if (performance.now() - o.idle > 1500) { o.n.stop(); o.g.disconnect(); this.on.delete(k); } }
  }
}
