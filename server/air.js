// The air in the boat. The crew uses it up under water; it is made new on the surface, through the snorkel, or by burning an oxygen candle.
// Without air they pass out, and after a while they die. A mask on the boat's compressed air keeps them on their feet.
import { AIR, PERISCOPE_DEPTH, MASKS, CANDLE, clamp, roomAt } from '../shared/world.js';
import { hull } from '../shared/boats.js';

/** What changes the air right now, in percent a second */
export function airFlow(g) {
  const s = g.sub, top = s.depth < 1.5, flood = s.water.reduce((a, b) => a + b, 0) / s.water.length, living = [...g.players.values()].filter((p) => !p.dead).length || 1;
  if (top) return s.hk > 0.5 ? 8 : 3.2;
  let v = -100 / hull.breath * (0.55 + living * 0.075) * (s.battle ? 1.25 : 1) * (1 + flood * 2) * (g.broken('engine') ? 2 : 1) * (s.battery <= 0 ? 3 : 1);
  if (s.snort && s.depth <= AIR.pipe) v += 1.7; if (s.burn > 0) v += AIR.candle / AIR.burn; return v;
}
export function stepAir(g, dt) {
  const s = g.sub, before = s.oxygen; if (g.harbour && g.harbour.k !== 'sea') { s.oxygen = Math.min(100, s.oxygen + dt * 8); s.air = Math.min(100, s.air + dt * 4); s.snort = false; return tell(g, before); }
  if (s.snort && s.depth > AIR.pipe + 1.5) { s.snort = false; g.emit('snort', { on: false }); g.log('The sea shut the snorkel: too deep', 'warn'); } if (s.burn > 0) s.burn = Math.max(0, s.burn - dt);
  const v = airFlow(g); s.flow = v; s.oxygen = clamp(s.oxygen + v * dt, 0, 100); if (s.depth < 1.5) s.air = Math.min(100, s.air + dt * 4); else if (s.snort) s.air = Math.min(100, s.air + dt * 0.8);
  let masks = 0; for (const p of g.players.values()) if (p.mask && !p.dead) { if (s.oxygen > 45 && p.ai || p.top || p.deck) p.mask = false; else masks++; } s.air = Math.max(AIR.keep, s.air - masks * dt * 0.1) || 0; if (s.air < AIR.keep) s.air = AIR.keep; tell(g, before);
}
/** One word at each step down */
function tell(g, before) {
  const s = g.sub, now = s.oxygen; for (const [v, text, kind] of [[50, 'Half of our air is gone', 'warn'], [25, 'The air is foul: surface, snorkel or burn a candle', 'bad'], [AIR.faint, 'No air left to breathe: put on the masks!', 'bad']]) if (before > v && now <= v) { g.log(text, kind); g.emit('foul', { v }); }
  if (before < 97 && now >= 97) { g.log('Fresh air in the whole boat', 'good'); g.emit('fresh'); }
}
/** What bad air does to one sailor. Returns the harm for this step. */
export function breathe(g, p, dt) {
  const s = g.sub; if (p.top || p.deck || p.swim) { p.choke = 0; return 0; } const masked = p.mask && s.air > AIR.keep;
  if (p.ai && !p.mask && s.oxygen < 18 && !(p.down > 0)) { p.reach = (p.reach || 0) + dt; if (p.reach > 4 + p.color * 1.5 && s.air > AIR.keep + 5) { p.mask = true; p.reach = 0; g.emit('mask', { id: p.id, on: true }); } } else if (p.ai) p.reach = 0;
  return masked || s.oxygen > AIR.faint ? 0 : 3 + (AIR.faint - s.oxygen) * 0.45;
}
/** Somebody lies on the floor in foul air. With fresh air he wakes up, without it he dies. */
export function lieThere(g, p, dt) {
  const s = g.sub, bad = s.oxygen <= AIR.faint + 3 && !p.top && !p.deck; if (!bad) { p.choke = Math.max(0, (p.choke || 0) - dt * 2); return false; } p.choke = (p.choke || 0) + dt; if (p.choke > AIR.die) die(g, p, 'had no air'); return true;
}
export function die(g, p, why) {
  if (p.dead) return; if (p.seat) g.stand(p); Object.assign(p, { dead: true, down: 999, hp: 0, station: null, work: null, mask: false, sleep: false, job: null, input: {} }); g.stats.lost = (g.stats.lost || 0) + 1; g.log(`${p.name} is dead: ${why}`, 'bad'); g.emit('dead', { id: p.id, color: p.color });
  if ([...g.players.values()].every((q) => q.dead)) g.lose('Nobody is left alive: the air ran out');
}
/** Mask from the box on the wall, an oxygen candle from the rack */
export function airWork(g, p, m) {
  const s = g.sub, no = (text) => g.emit('deny', { id: p.id, text }); if (p.down > 0 || g.phase !== 'play') return;
  if (m.a === 'mask') { if (p.mask) { p.mask = false; return g.emit('mask', { id: p.id, on: false }); } if (p.top || p.deck || !MASKS.some((q) => g.near(p, q, 2.4))) return; if (s.air <= AIR.keep) return no('No compressed air left for the masks'); p.mask = true; return g.emit('mask', { id: p.id, on: true }); }
  if (m.a === 'candle') { if (p.top || p.deck || !g.near(p, CANDLE, 2.4)) return; if (s.burn > 0) return no('One candle is burning already'); if (!s.candles) return no('The rack is empty'); light(g, p); }
}
export function light(g, p) { const s = g.sub; s.candles--; s.burn = AIR.burn; g.emit('candle', { id: p?.id }); g.log(`Oxygen candle is burning, ${s.candles} left`, 'good'); }
export function snorkel(g, p, on = !g.sub.snort) {
  const s = g.sub, no = (text) => p && g.emit('deny', { id: p.id, text }); if (on === !!s.snort) return; if (on && s.depth < 1.5) return no('We are on the surface: the air comes in by itself'); if (on && s.depth > AIR.pipe) return no(`The snorkel reaches up from ${PERISCOPE_DEPTH} m, not deeper`);
  s.snort = on; g.emit('snort', { on }); g.log(on ? 'Snorkel is up: fresh air comes in, and they can see and hear it' : 'Snorkel is down', on ? 'good' : 'info');
}
/** Where the computer's crew looks after the air: true if the plan has to be fresh air now */
export function needsAir(crew, dd) {
  const g = crew.g, s = g.sub, safe = !(g.hunted > 0) && !(dd && dd.d < 420) && !g.etorps.length; if (crew.gasp && s.oxygen > 88) crew.gasp = false; if (s.oxygen < (g.mystic?.out ? 15 : 30) && safe) crew.gasp = true; if (s.oxygen < 11) crew.gasp = true; if (crew.gasp && !safe && s.oxygen > 16) return false;
  if (s.oxygen < 20 && !safe && s.candles && !(s.burn > 0) && crew.hands.some((p) => !(p.down > 0))) light(g, crew.hands.find((p) => !(p.down > 0))); return !!crew.gasp;
}
/** In harbour the places of the dead are filled again */
export function relieve(g) { for (const p of g.players.values()) if (p.dead) { const c = p.color; g.spawnPlayer(p); p.dead = false; p.choke = 0; p.mask = false; p.z = 6.3; p.x = -0.5 + (c % 3) * 0.4; g.emit('respawn', { id: p.id, x: p.x, z: p.z }); } g.sub.candles = AIR.candles; }
