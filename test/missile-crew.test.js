// With no torpedo left, the computer's sailors open a missile tube and launch by themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { fwd } from '../shared/world.js';
test('the crew goes to missile control when the torpedoes are gone', () => {
  let hits = 0, shots = 0; for (const seed of [3, 11, 29]) {
    let s = seed; const g = new Game({ rng: () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }, calm: true, crew: true }); g.addPlayer(1, 'Ana'); g.noWhales = true;
    Object.assign(g.sub, { depth: 20, want: 20, mbt: 1, h: 0.4, x: -500, z: -850, speed: 2, missiles: 4, rack: [0, 0], tubes: g.sub.tubes.map(() => 0) }); g.stepPatrol = () => {}; g.stepShips = () => {};
    const q = g.ships[0], f = fwd(0.4); g.ships = [q]; Object.assign(q, { type: 'cargo', cls: 'container', hp: 100, sink: 0, x: -500 + f.x * 500, z: -850 + f.z * 500, speed: 0 });
    const emit = g.emit.bind(g); let lid = 0; g.emit = (k, d) => { if (k === 'lid' && d.open) lid++; return emit(k, d); };
    for (let i = 0; i < 30 * 150 && !q.sink; i++) { g.contacts.set(q.id, { id: q.id, type: q.type, cls: q.cls, x: q.x, z: q.z, vx: 0, vz: 0, q: 1, src: 'ping', t: g.time }); g.step(1 / 30); }
    if (g.sub.missiles < 4 && lid) shots++; if (q.hp < 100) hits++;
  }
  assert.equal(shots, 3, `launched in ${shots} of 3 games`); assert.ok(hits >= 2, `hit in ${hits} of 3 games`);
});
