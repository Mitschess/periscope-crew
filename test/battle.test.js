import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';

const boat = (crew = false) => { const g = new Game({ crew }); g.calm = true; g.addPlayer(1, 'Ana', 0); return g; };
const run = (g, s) => { for (let i = 0; i < s * 20; i++) g.step(0.05); };

test('battle stations shuts the doors and is called off by hand', () => {
  const g = boat(); assert.deepEqual(g.sub.doors, [true, true, true]); g.input(1, { t: 'battle' }); assert.ok(g.sub.battle); run(g, 4); assert.deepEqual(g.sub.doors, [false, false, false]);
  run(g, 30); assert.ok(g.sub.battle, 'an alarm by hand stays'); g.input(1, { t: 'battle' }); assert.ok(!g.sub.battle);
});
test('a door opened in battle falls shut behind you', () => {
  const g = boat(), p = g.players.get(1); g.input(1, { t: 'battle' }); run(g, 4); p.x = 0; p.z = -8; g.input(1, { t: 'door', i: 0 }); run(g, 3); assert.ok(g.sub.doors[0], 'open while somebody stands in it'); p.z = -11; run(g, 2); assert.ok(!g.sub.doors[0]);
});
test('tubes load faster, and the boat is louder', () => {
  const time = (battle) => { const g = boat(), p = g.players.get(1); if (battle) g.input(1, { t: 'battle' }); g.sub.tubes[0] = 0; g.sub.tb[0].step = 1; p.x = 0; p.z = -15.9; let t = 0; while (!g.sub.tubes[0] && t < 60) { p.x = 0; p.z = -15.9; g.input(1, { t: 'work', k: 'tube0' }); g.step(0.05); t += 0.05; } return [t, g.sub.noise]; };
  const a = time(false), b = time(true); assert.ok(b[0] < a[0] * 0.8, `${a[0]} ${b[0]}`); assert.ok(b[1] > a[1] + 15);
});
test('the alarm of a hunt ends by itself', () => { const g = boat(); g.ships.length = 0; g.battle(true); run(g, 10); assert.ok(g.sub.battle); run(g, 4); assert.ok(!g.sub.battle); });
