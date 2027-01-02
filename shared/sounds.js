// What things in the sea sound like. The sonar screen draws these spectra, the headphones play them, and the operator matches one with the other.
// Real sonar works the same way: propeller blades and machines give steady lines, a fast hull gives a broad rush, animals give calls that come and go.
import { CLASSES } from './ships.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
export const F0 = 4, F1 = 2000;                                   // the spectrum runs from 4 to 2000 Hz, each octave as wide as the next
export const at = (f) => Math.log(f / F0) / Math.log(F1 / F0);    // place on the axis, 0..1
export const freq = (u) => F0 * Math.pow(F1 / F0, u);
/** The book: every class of ship (shared/ships.js) and the whales. group: which part of the book */
export const SOUNDS = [
  ...CLASSES.map((c) => ({ ...c, group: c.rare ? 'Warship' : { cargo: 'Merchant', tanker: 'Merchant', destroyer: 'Warship', hunter: 'Submarine' }[c.type], label: c.nation ? `${c.name} (${c.role === 'Attack submarine' ? 'attack' : c.role === 'Missile submarine' ? 'missiles' : c.role === 'Cruise missile submarine' ? 'cruise' : c.role === 'Diesel submarine' ? 'diesel' : c.role.toLowerCase()})` : c.name })),
  { k: 'humpback', name: 'Humpback whale', label: 'Humpback whale', group: 'Whale', tip: 'Song that slides up and down, 120 to 900 Hz', whale: 1 },
  { k: 'sperm', name: 'Sperm whale', label: 'Sperm whale', group: 'Whale', tip: 'Clicks, two in a second, mostly above 400 Hz', whale: 1 },
  { k: 'blue', name: 'Blue whale', label: 'Blue whale', group: 'Whale', tip: 'One very deep note near 17 Hz, long, then silence', whale: 1 },
];
export const SOUND = Object.fromEntries(SOUNDS.map((s, i) => [s.k, { ...s, i }]));
export const EAR = 3;                                              // seconds of listening before you can tell
export const WHALES = ['humpback', 'sperm', 'blue'];

// The song of the humpback: [seconds, from Hz, to Hz, loud], again and again
const SONG = [[1.7, 180, 420, 1], [0.5, 0, 0, 0], [1.1, 520, 300, 0.9], [0.4, 0, 0, 0], [0.7, 340, 860, 0.8], [0.25, 0, 0, 0], [0.7, 340, 820, 0.8], [0.8, 0, 0, 0], [2.3, 260, 140, 1], [1.2, 0, 0, 0]];
export const SONG_T = SONG.reduce((a, s) => a + s[0], 0), CALL_T = 15;
/** What a whale does at time t: [Hz of its note, how loud]. Clicks: [0, loud]. */
export function call(k, t) {
  if (k === 'humpback') { let u = ((t % SONG_T) + SONG_T) % SONG_T; for (const [d, a, b, v] of SONG) { if (u < d) { if (!v) return [0, 0]; const q = u / d; return [a * Math.pow(b / a, q * q * (3 - 2 * q)) * (1 + 0.02 * Math.sin(u * 31)), v * Math.min(1, q * 7, (1 - q) * 5)]; } u -= d; } return [0, 0]; }
  if (k === 'blue') { const u = ((t % CALL_T) + CALL_T) % CALL_T; return u < 9 ? [17.4 - u * 0.12, Math.min(1, u * 0.7, (9 - u) * 0.7)] : [0, 0]; }
  const u = ((t % 0.53) + 0.53) % 0.53; return [0, Math.exp(-u * 11)];
}
const peak = (f, c, w = 0.0075) => { const d = (at(f) - at(c)) / w; return Math.exp(-d * d); };
/** How strong kind k is at f Hz. t: now, or null for the picture in the book. sp: speed compared with normal. */
export function level(k, f, t = null, sp = 1) {
  const s = SOUND[k]; let v = 0;
  if (!s.whale) { const d = (at(f) - at(s.rush[1])) / s.rush[2]; v = s.rush[0] * (0.35 + 0.65 * sp) * Math.exp(-d * d); for (const [c, h, m] of s.lines) v = Math.max(v, h * (m ? 0.55 + 0.45 * Math.min(1.2, sp) : 1) * peak(f, m ? c * (0.4 + 0.6 * sp) : c)); return Math.min(1, v); }
  if (k === 'humpback') { if (t === null) { const u = at(f), a = at(125), b = at(880); return u < a - 0.02 || u > b + 0.02 ? 0 : 0.5 + 0.34 * Math.sin((u - a) / (b - a) * Math.PI) * (0.6 + 0.4 * Math.cos(u * 190)); } const [c, a] = call(k, t); return c ? a * Math.max(0.95 * peak(f, c, 0.011), 0.5 * peak(f, c * 2, 0.011), 0.25 * peak(f, c * 3, 0.011)) : 0; }
  if (k === 'blue') { const [c, a] = t === null ? [17, 1] : call(k, t); return c ? a * Math.max(0.98 * peak(f, c, 0.012), 0.3 * peak(f, c * 3, 0.012)) : 0; }
  const d = clamp((at(f) - at(330)) / 0.16); return (t === null ? 0.85 : 0.2 + 0.8 * call(k, t)[1]) * d * (0.72 + 0.2 * Math.sin(at(f) * 60));
}
/** The sound as a pulse, 0..1: for the beat strip on the screen */
export function beat(k, t, sp = 1) { const s = SOUND[k]; if (s.whale) return call(k, t)[1]; const q = (t * s.beat * (0.4 + 0.6 * sp) / (s.blades || 4)) % 1; return (s.type === 'hunter' ? 0.3 : 0.75) * Math.pow(0.5 + 0.5 * Math.cos(q * TAU), 3) + 0.12; }
