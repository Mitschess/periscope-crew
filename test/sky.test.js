import test from 'node:test'; import assert from 'node:assert/strict';
import { Sky, SKIES, weather } from '../shared/sky.js'; import { Game } from '../server/sim.js'; import { FleetGame } from '../server/fleet.js';
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
test('the weather turns by itself and comes up slowly', () => {
  const s = new Sky(3), seen = new Set(), last = {}; let max = 0; for (let i = 0; i < 4 * 3600 * 4; i++) { const r = s.rain; s.step(0.25); seen.add(s.k); max = Math.max(max, Math.abs(s.rain - r)); last[s.k] = (last[s.k] ?? 0) + 0.25; assert.ok(s.rain >= 0 && s.rain <= 1); } assert.deepEqual([...seen].sort(), Object.keys(SKIES).sort()); assert.ok(max < 0.02); assert.ok((last.rain + last.storm) / 14400 > 0.15 && last.clear / 14400 > 0.15, JSON.stringify(last));
});
test('rain shortens the view and a storm lifts the sea', () => {
  const s = new Sky(1), fine = weather(0, s); s.set('rain'); const rain = weather(0, s); s.set('storm'); const storm = weather(4, s); assert.equal(rain.name, 'Rain'); assert.equal(storm.name, 'Storm at night'); assert.ok(rain.sight < fine.sight * 0.85 && storm.amp > fine.amp + 1); assert.equal(weather(2, s).amp, 2.3);
});
test('submarine and warship send the sky, a calm game keeps it', () => {
  const g = new Game({ rng: seeded(5), crew: true }); g.addPlayer(1, 'Ana', 0); g.sky.t = 0.01; g.step(0.05); assert.notEqual(g.sky.k, 'clear'); for (let i = 0; i < 400; i++) g.step(0.05); assert.ok(g.snapshot().sky.grey > 0.2); assert.ok(g.drain().some((e) => e.e === 'sky'));
  const c = new Game({ rng: seeded(5), calm: true }); c.addPlayer(1, 'Ana', 0); c.sky.t = 0.01; for (let i = 0; i < 50; i++) c.step(0.05); assert.equal(c.sky.k, 'clear'); assert.equal(c.snapshot().sky.rain, 0);
});
test('warship: daylight goes on, and anybody may press the buttons for wipers and clear-view screens', () => {
  const f = new FleetGame({ rng: seeded(5), boat: 'burke' }), p = f.addPlayer(1, 'Ana', 3), act = (k) => f.input(1, { t: 'act', a: 'wiper', k }); f.step(0.05); assert.equal(f.snapshot().mood, 0); f.clock = 23; f.step(0.05); assert.equal(f.snapshot().mood, 4); assert.ok(!f.snapshot().own.wip); act('wipe'); assert.equal(f.snapshot().own.wip, 1); act('spin'); assert.equal(f.snapshot().own.wip, 3); act('wipe'); assert.equal(f.snapshot().own.wip, 2); act('both'); assert.ok(!f.snapshot().own.wip); act('both'); assert.equal(f.snapshot().own.wip, 3); assert.ok(p);
  const r = new FleetGame({ rng: seeded(5), boat: 'burke', from: 3 }); r.step(0.05); assert.equal(r.snapshot().mood, 2); assert.equal(r.snapshot().sky.k, 'storm');
});
