import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
import { AIR, CANDLE, MASKS } from '../shared/world.js';
const make = (boat = 'seawolf') => { const g = new Game({ rng: seeded(5), crew: true, calm: true, boat }); g.addPlayer(1, 'Ana'); g.harbour && Object.assign(g.harbour, { k: 'sea', armed: false }); Object.assign(g.sub, { x: -300, z: 200, depth: 40, want: 40 }); g.ships = []; g.stepPatrol = () => {}; return g; };
const run = (g, s) => { for (let t = 0; t < s; t += 0.1) g.step(0.1); };

test('the air gets worse under water, sooner in the small boat', () => {
  const at = (boat) => { const g = make(boat); g.crew.think = () => {}; g.crew.step = () => {}; run(g, 200); return g.sub.oxygen; }; const wolf = at('seawolf'), kilo = at('kilo');
  assert.ok(wolf < 90 && wolf > 75, `seawolf ${wolf}`); assert.ok(kilo < 65 && kilo > 45, `kilo ${kilo}`);
});
test('the snorkel and a candle bring air back', () => {
  const g = make(); g.crew.step = () => {}; Object.assign(g.sub, { depth: 9, want: 9, oxygen: 40 }); const p = g.players.get(1); p.station = 'ballast'; g.stationAction(p, { a: 'snort' }); assert.ok(g.sub.snort); run(g, 20); assert.ok(g.sub.oxygen > 60, String(g.sub.oxygen));
  g.sub.want = 40; run(g, 20); assert.equal(g.sub.snort, false); const o = g.sub.oxygen; p.station = null; Object.assign(p, { x: CANDLE.x - 0.6, z: CANDLE.z }); g.input?.(1, { t: 'air', a: 'candle' });  assert.equal(g.sub.candles, 2); run(g, 30); assert.ok(g.sub.oxygen > o + 8);
});
test('without air the crew passes out and dies, and the patrol is lost when nobody is left', () => {
  const g = make(); g.crew.step = () => {}; g.sub.oxygen = 0; g.sub.air = AIR.keep; run(g, 30); const p = g.players.get(1); assert.ok(p.down > 0 && !p.dead); run(g, 90); assert.ok(p.dead); assert.equal(g.phase, 'lost');
});
test('a mask keeps a sailor awake, fresh air wakes up who lies there', () => {
  const g = make(); g.crew.step = () => {}; g.sub.oxygen = 0; const p = g.players.get(1); p.mask = true; run(g, 25); assert.equal(p.down, 0); const q = [...g.players.values()].find((w) => w.ai); q.mask = false; q.reach = -99; run(g, 30); assert.ok(q.down > 0); g.sub.oxygen = 60; run(g, 10); assert.ok(!q.dead && q.down <= 0);
});
test('the computer looks after the air by itself', () => {
  const g = make('kilo'); let low = 100; for (let i = 0; i < 9000; i++) { g.step(0.1); low = Math.min(low, g.sub.oxygen); } assert.ok(low > 12, `lowest ${low}`); assert.ok([...g.players.values()].every((p) => !p.dead)); assert.ok(MASKS.length > 2);
});
test('a dead sailor stays where he is and the player goes on as another one', () => {
  const g = make(); const p = g.players.get(1), old = p.color; p.dead = true; p.down = 999; g.phase = 'play'; const to = [0, 1, 2, 3, 4, 5].find((c) => c !== old); g.input?.(1, { t: 'swap', color: to }); assert.equal(p.color, to); assert.ok(!p.dead); assert.ok([...g.players.values()].some((q) => q.ai && q.color === old && q.dead));
});
