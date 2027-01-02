// The clock aboard, and sleep. A day lasts twenty minutes. Whoever is awake for too long gets slow, so the sailors take turns in the bunks.
import { SEATS, SLEEP, wrap360 } from '../shared/world.js';
export const DAY = 1200, TIRED = 25, AWAKE = 1000, NIGHT = [20.5, 5.5];
export const START = [8, 17.6, 9, 19.7, 21.5];
export const isNight = (h) => h >= NIGHT[0] || h < NIGHT[1];
/** Weather and light at this hour: an index of WEATHER. A storm stays a storm */
export const light = (h) => (h >= 7 && h < 17.3 ? 0 : h >= 17.3 && h < 19.3 ? 1 : h >= 19.3 && h < 20.8 ? 3 : h >= 20.8 || h < 4.8 ? 4 : h < 5.8 ? 3 : 1);
export const begin = (g, mood) => { g.clock = START[mood] ?? 8; for (const p of g.players.values()) p.rest = p.ai ? 96 - (p.color * 23) % 50 : 100; };
export const hour = (g) => g.clock % 24;
/** How fast hands are: a tired sailor needs longer */
export const pace = (p) => (p.rest < TIRED ? 0.62 + 0.38 * Math.max(0, p.rest) / TIRED : 1);

export function step(g, dt) {
  g.clock += dt * 24 / DAY;
  for (const p of g.players.values()) { p.rest ??= 100; if (p.dead) continue; const was = p.rest; p.rest = Math.min(100, Math.max(0, p.rest + (p.sleep ? 100 / SLEEP : -100 / AWAKE) * dt)); if (!p.ai && was >= TIRED && p.rest < TIRED) g.emit('tired', { id: p.id }); }
  barracks(g);
}
/** In the barracks the night passes at once when everybody lies in bed */
function barracks(g) {
  const men = g.humans.filter((p) => !p.dead), bed = men.filter((p) => p.sleep && SEATS[p.seat]?.shore); if (!bed.length || !isNight(hour(g)) || g.harbour?.next) return;
  const up = men.filter((p) => !(p.sleep && SEATS[p.seat]?.lie)); if (up.length) { if (!(g.nagT > g.time)) { g.nagT = g.time + 9; for (const p of up) g.emit('sleepy', { id: p.id, who: bed.map((q) => q.name).join(', ') }); for (const p of bed) g.emit('sleepy', { id: p.id, wait: up.map((q) => q.name).join(', ') }); } return; }
  if (bed.some((p) => p.slept < 4)) return; const h = hour(g); g.clock += (h > 12 ? 24 - h : -h) + 6.9; for (const p of g.players.values()) { p.rest = 100; p.hp = Math.max(p.hp, 100); } for (const p of men) { p.sleep = false; p.slept = 0; } g.nagT = 0; g.emit('morning', { day: day(g) }); g.log('Good morning. Everybody is rested', 'good');
}
export const day = (g) => Math.floor(g.clock / 24) + 1;
/** May this player fall asleep here? '' or the reason */
export function may(g, p) { const q = SEATS[p.seat]; return q?.shore && !g.harbour?.next && !isNight(hour(g)) && (p.rest ?? 100) > TIRED ? 'You can sleep in the barracks only at night, after 20:30' : ''; }
/** The sailors of the computer who should lie down now: two at most, and only while it is quiet */
export function beds(g, hands) {
  const s = g.sub, calm = !s.battle && !(g.hunted > 0) && !g.etorps.length && !g.hazards.length && !g.mystic?.out && !g.strike, was = hands.filter((p) => p.job?.k === 'sleep'); if (!calm) return [];
  const list = was.filter((p) => p.rest < 99.5), low = hands.filter((p) => !list.includes(p) && !was.includes(p) && p.rest < 32 && !p.top && !p.deck && !(p.station === 'pilot' || p.station === 'mate')).sort((a, b) => a.rest - b.rest); while (list.length < 2 && low.length) list.push(low.shift());
  const used = new Set([...g.players.values()].filter((p) => p.seat).map((p) => p.seat)); return list.map((p) => { const st = p.job?.k === 'sleep' ? p.job.st : Object.keys(SEATS).find((k) => k.startsWith('bunk') && !used.has(k)); if (st) used.add(st); return st && { p, j: { k: 'sleep', st } }; }).filter(Boolean);
}
