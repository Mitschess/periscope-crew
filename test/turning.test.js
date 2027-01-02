// Ships are heavy: no ship throws her rudder from side to side, in the submarine game and in the warship game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FleetGame } from '../server/fleet.js';
import { Game } from '../server/sim.js';
import { swing, nearness, wrap } from '../shared/world.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }, dt = 1 / 30;
/** The hardest change of turn of any ship, in radians per second per second, and how often she changed sides in a minute */
function watch(g, sec) {
  const M = new Map(); let jolt = 0, flips = 0;
  for (let i = 0; i < sec * 30; i++) {
    g.step(dt);
    for (const q of [...g.ships, ...(g.subs ?? [])]) {
      if (q.sink || q.rest || q.in) { M.delete(q.id); continue; }
      const m = M.get(q.id); if (!m) { M.set(q.id, { h: q.h, w: null, side: 0, turns: 0, t: 0 }); continue; }
      const w = wrap(q.h - m.h) / dt; if (m.w !== null) jolt = Math.max(jolt, Math.abs(w - m.w) / dt); m.h = q.h; m.w = w; m.t += dt;
      if (Math.abs(w) > 0.012) { if (m.side && m.side !== Math.sign(w)) m.turns++; m.side = Math.sign(w); }
      if (m.t > 60) flips = Math.max(flips, m.turns / m.t * 60);
    }
  }
  return { jolt, flips, n: M.size };
}

test('a ship eases into a turn and out of it, and ends on her course', () => {
  const q = { h: 0.2, speed: 9 }; let over = 0; for (let i = 0; i < 30 * 60; i++) { swing(q, 1.7, 0.1, dt, 3); over = Math.max(over, wrap(q.h - 1.7)); } assert.ok(Math.abs(wrap(q.h - 1.7)) < 0.01); assert.ok(over < 0.05, `swings past by ${over}`);
  assert.equal(nearness(900, 500, 200), 0); assert.equal(nearness(100, 500, 200), 1); assert.ok(Math.abs(nearness(350, 500, 200) - 0.5) < 1e-9);
});
test('warships, missile boats and submarines turn like heavy things', () => {
  for (const [boat, from] of [['tarantul', 2], ['burke', 5]]) { const g = new FleetGame({ rng: seeded(77), boat, from }); g.castoff(); const r = watch(g, 150); assert.ok(r.jolt < 0.5, `${boat} ${from}: ${r.jolt}`); assert.ok(r.flips < 7, `${boat} ${from}: ${r.flips} a minute`); }
});
test('the escorts of a convoy keep their places without weaving', () => {
  const g = new Game({ rng: seeded(5), calm: true }); g.addPlayer(1, 'Ana', 0); g.ships = []; g.patrol = 2; g.nextPatrol(); const r = watch(g, 150); assert.ok(r.n > 2); assert.ok(r.jolt < 0.5, `${r.jolt}`); assert.ok(r.flips < 3, `${r.flips} a minute`);
});
