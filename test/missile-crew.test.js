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
test('the access door of a missile tube: wheel and swing, never with the lid open, and no launch while it is open', () => {
  const g = new Game({ rng: () => 0.5, calm: true }); const p = g.addPlayer(1, 'Ana', 0), s = g.sub; s.missiles = 4; s.depth = s.want = 10; const go = (sec) => { for (let i = 0; i < sec * 20; i++) g.step(0.05); };
  Object.assign(p, { x: -0.5, z: 20.85 }); go(0.2); g.input(1, { t: 'work', k: 'acc0' }); go(1); assert.ok(s.acc[0] > 0.2 && s.acc[0] < 0.5); go(3); assert.equal(s.acc[0], 1); assert.deepEqual(g.snapshot().sub.acc, [1, 0, 0, 0]);
  g.drain(); g.openCell(p, 0); assert.equal(s.lidTo[0], 0); assert.ok(g.drain().some((e) => e.e === 'deny')); g.input(1, { t: 'work', k: null }); go(0.2); g.input(1, { t: 'work', k: 'acc0' }); go(4); assert.equal(s.acc[0], 0); g.input(1, { t: 'work', k: null }); go(0.1);
  g.openCell(p, 0); assert.equal(s.lidTo[0], 1); go(0.5); g.input(1, { t: 'work', k: 'acc0' }); go(1); assert.equal(s.acc[0], 0); p.x = 1.5; p.z = -10; g.input(1, { t: 'work', k: 'acc1' }); go(1); assert.equal(s.acc[1], 0);
  s.acc[2] = 1; s.battle = true; go(4); assert.equal(s.acc[2], 0);
});
test('fire control works out a torpedo solution at the missile console, the weapons man can ask for it or do it himself', () => {
  const g = new Game({ rng: () => 0.5, crew: true }), s = g.sub; const go = (sec) => { for (let i = 0; i < sec * 20; i++) g.step(0.05); }; go(1);
  const vera = g.at('missile'); assert.equal(vera?.color, 7); assert.equal([...g.players.values()].find((p) => p.color === 6).station, null); g.crew.passive = true; g.stepPatrol = () => {}; g.calm = true;
  const mk = (id, x) => { const q = { ...g.ships[0], id, x: s.x + x, z: s.z - 400 }; return q; }; g.ships = [mk(901, 0), mk(902, 300)]; for (const q of g.ships) g.track(q, 'sonar', 0.5, 30);
  const p = g.addPlayer(1, 'Ana', 4); g.useStation(p, 'weapons'); g.input(1, { t: 'act', a: 'solve', target: 902 }); assert.equal(g.fc.id, 902); const before = g.contacts.get(902).q; go(6); assert.ok(g.fc.k > 0.35 && g.fc.k < 0.9); assert.ok(g.sure(g.contacts.get(902)) > before); go(8); assert.equal(g.fc.k, 1);
  const c = g.contacts.get(902), sh = g.ships.find((q) => q.id === 902); assert.ok(Math.hypot(c.x - sh.x, c.z - sh.z) < 40); assert.equal(g.snapshot().sub.fc[0], 902);
  const cm = s.cm; g.input(1, { t: 'act', a: 'decoy' }); assert.equal(s.cm, cm - 1, 'noise makers from the weapons console');
  g.crew.step = () => {}; vera.station = null; vera.job = null; g.fc = { id: 0, k: 0, asked: false }; g.contacts.clear(); for (const q of g.ships) g.track(q, 'sonar', 0.9, 5); g.input(1, { t: 'act', a: 'solve', target: 901 }); go(5); assert.ok(g.fc.k > 0.2 && g.fc.k < 0.3, 'alone it takes longer: ' + g.fc.k);
});
