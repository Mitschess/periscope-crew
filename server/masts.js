// Two masts on the sail that only work with their heads out of the water, so at periscope depth or on the surface.
// ESM listens: it gives the direction of every radar out there, and nobody notices. Radar sends: it shows every ship exactly, and tells a warship where we are.
import { clamp, bearingTo, groundHeight } from '../shared/world.js';
/** out: deepest the boat may be, run: seconds to run one up, sweep: seconds for one turn of the radar */
export const MAST_OUT = 11, RUN = 3.5, SWEEP = 2.6, ESM_FAR = 1900, RADAR_FAR = 1500, HEARD = 1250;
const NAME = { esm: 'ESM mast', radar: 'Radar mast' }, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** A hill between them swallows radar */
const clear = (a, b) => { for (let i = 1; i < 12; i++) if (groundHeight(a.x + (b.x - a.x) * i / 12, a.z + (b.z - a.z) * i / 12) > 6) return false; return true; };
/** Who out there has a radar turning: every ship on the surface. A warship's is much stronger than a merchant's */
const sends = (q) => !q.sink && q.type !== 'hunter' && !q.kind;
export const fresh = () => ({ esm: 0, rad: 0, esmTo: false, radTo: false, heard: [], swept: 0 });
export function raise(g, p, k, on) {
  const s = g.sub, to = k === 'esm' ? 'esmTo' : 'radTo', up = on ?? !s[to]; if (up === s[to]) return;
  if (up && s.depth > MAST_OUT) return p && g.emit('deny', { id: p.id, text: `Too deep for the ${NAME[k]}: come up to periscope depth` });
  s[to] = up; g.emit('mast', { k, on: up }); if (up) g.log(k === 'esm' ? 'ESM mast going up: it listens for their radars' : 'Radar going up: it sees every ship, and they can hear it', k === 'esm' ? 'info' : 'warn'); else g.log(`${NAME[k]} down`);
}
export function stepMasts(g, dt) {
  const s = g.sub; if (s.depth > MAST_OUT && (s.esmTo || s.radTo)) { s.esmTo = s.radTo = false; g.emit('mast', { k: 'both', on: false }); g.log('Masts coming down: too deep', 'warn'); }
  const go = (v, to) => clamp(v + (to ? dt : -dt) / RUN, 0, 1); s.esm = go(s.esm, s.esmTo); s.rad = go(s.rad, s.radTo);
  s.earT = (s.earT ?? 0) - dt;
  if (s.esm < 1) s.heard = []; else if (s.earT <= 0) { s.earT = 0.5; s.heard = []; for (const q of g.ships) { if (!sends(q)) continue; const war = q.type === 'destroyer', d = far(q, s), R = war ? ESM_FAR : ESM_FAR * 0.6; if (d > R || !clear(s, q)) continue; s.heard.push({ id: q.id, b: bearingTo(s.x, s.z, q.x, q.z), v: clamp(1.15 - d / R, 0.1, 1), war }); if (war) q.rough = true; if (war && d < 520 && !(s.warnT > g.time)) { s.warnT = g.time + 25; g.log('ESM: strong warship radar, she is close', 'bad'); g.emit('mast', { k: 'warn' }); } } }
  if (s.rad < 1) { s.swept = 0; return; }
  s.swept += dt / SWEEP; if (s.swept < 1) return; s.swept -= 1;
  for (const q of g.ships) if (sends(q) && far(q, s) < RADAR_FAR && clear(s, q)) { const old = g.contacts.get(q.id); g.track(q, old?.src === 'visual' ? 'visual' : 'radar', 1); }
}
/** How much a warship learns from our masts */
export function given(s, d, sight) { let v = 0; if (s.rad >= 1 && d < HEARD) v += 0.13 + 0.16 * (1 - d / HEARD); if (Math.max(s.esm, s.rad) > 0.5 && s.depth >= 3 && !s.scopeUp && d < 190 * sight) v += 0.1; return v; }
