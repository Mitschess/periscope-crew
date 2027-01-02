import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { wrap } from '../shared/world.js';

const boat = (color = 0) => { const g = new Game({ crew: true }); g.calm = true; g.addPlayer(1, 'Ana', color); g.ships.length = 0; g.stepPatrol = () => {}; return g; };
const run = (g, s) => { for (let i = 0; i < s * 20; i++) g.step(0.05); };
const said = (g, e) => g.drain().filter((q) => q.e === e);

test('the captain steers, sets speed and depth from his screen', () => {
  const g = boat(), c = (a, v) => g.input(1, { t: 'conn', a, v }); run(g, 2); const h = g.sub.h + 1; c('course', h); c('speed', 4); c('depth', 40); run(g, 60);
  assert.ok(Math.abs(wrap(h - g.sub.h)) < 0.06, 'on course'); assert.equal(g.sub.throttle, 4); assert.ok(Math.abs(g.sub.depth - 40) < 3, `depth ${g.sub.depth}`); assert.ok(g.snapshot().conn);
  c('rudder', -1); run(g, 3); assert.ok(g.sub.rudder < -0.8); c('rudder', 0); run(g, 20); assert.ok(Math.abs(g.sub.turn) < 0.01, 'steady again');
});
test('one order is read out once, after the knob stands still', () => {
  const g = boat(); g.drain(); for (let i = 1; i < 9; i++) { g.input(1, { t: 'conn', a: 'depth', v: i * 5 }); g.step(0.05); } run(g, 2); assert.deepEqual(said(g, 'order').map((q) => q.depth), [40]);
});
test('pump, blow, decoy, tubes and torpedoes work from the captain', () => {
  const g = boat(), c = (a, o) => g.input(1, { t: 'conn', a, ...o }); g.sub.depth = 15; g.sub.want = 15; const n = g.sub.cm; c('decoy'); assert.equal(g.sub.cm, n - 1); c('ready', { tube: 1 }); assert.ok(g.sub.tb[1].open); c('fire', { tube: 0, target: 0, off: 0 }); run(g, 5); assert.ok(g.torps.some((q) => q.tube === 0));
  c('silent'); assert.ok(g.sub.silent); c('blow'); assert.equal(g.sub.want, 0);
});
test('only the captain, and only inside the boat', () => {
  const g = boat(1); g.drain(); g.input(1, { t: 'conn', a: 'speed', v: 5 }); assert.ok(said(g, 'deny').length); assert.ok(!g.conn.on);
  const b = boat(), p = b.players.get(1); p.top = true; b.input(1, { t: 'conn', a: 'depth', v: 40 }); assert.ok(!b.conn.on); p.top = false; p.deck = true; b.input(1, { t: 'conn', a: 'depth', v: 40 }); assert.ok(!b.conn.on);
});
test('an order to the crew ends it, and so does leaving', () => {
  const g = boat(); g.input(1, { t: 'conn', a: 'speed', v: 2 }); assert.ok(g.conn.on); g.input(1, { t: 'order', k: 'auto' }); assert.ok(!g.conn.on); g.input(1, { t: 'conn', a: 'speed', v: 3 }); g.removePlayer(1); assert.ok(!g.conn.on);
});
test('a friend at the wheel gets the order on his screen and turns the wheel himself', () => {
  const g = boat(); g.addPlayer(2, 'Ben', 1); g.players.get(2).station = 'helm'; g.players.get(2).seat = null; g.drain(); const h = g.sub.h, want = h + 0.5; g.input(1, { t: 'conn', a: 'course', v: want }); g.input(1, { t: 'conn', a: 'speed', v: 4 }); run(g, 3);
  assert.ok(Math.abs(wrap(g.sub.h - h)) < 0.02, 'nobody turned the wheel'); assert.notEqual(g.sub.throttle, 4); const L = g.snapshot().tasks; assert.equal(L.posts.helm, 'Ben'); assert.ok(L.list.every((q) => q.to === 2)); assert.equal(L.list.length, 2); assert.equal(said(g, 'task').length, 2);
  while (g.sub.throttle < 4) g.input(2, { t: 'act', a: 'up' }); while (g.sub.throttle > 4) g.input(2, { t: 'act', a: 'down' }); run(g, 0.2); assert.equal(g.snapshot().tasks.list.length, 1, 'speed is done'); for (let i = 0; i < 900 && g.conn.tasks.length; i++) { g.input(2, { t: 'keys', x: Math.max(-1, Math.min(1, wrap(want - g.sub.h) * 3)), y: 0 }); g.step(0.05); } assert.equal(g.conn.tasks.length, 0);
  g.input(1, { t: 'conn', a: 'depth', v: 40 }); run(g, 1); assert.equal(g.sub.want, 40, 'ballast is the computer: done at once');
});
test('weapons with a friend: fire is an order, without him it fires', () => {
  const g = boat(); g.addPlayer(2, 'Ben', 4); g.input(1, { t: 'conn', a: 'fire', tube: 0, target: 0, off: 0 }); run(g, 5); assert.equal(g.torps.length, 0); assert.equal(g.snapshot().tasks.list[0].text, 'Fire tube 1 at no target, straight ahead'); g.removePlayer(2); run(g, 0.5); assert.equal(g.conn.tasks.length, 0); g.input(1, { t: 'conn', a: 'fire', tube: 0, target: 0, off: 0 }); run(g, 5); assert.equal(g.torps.length, 1);
});
test('an order is carried out by the computer when the friend walks away from his post', () => {
  const g = boat(); g.addPlayer(2, 'Ben', 4); g.input(1, { t: 'conn', a: 'fire', tube: 0, target: 0, off: 0 }); run(g, 2); assert.equal(g.stats.fired, 0); [...g.players.values()].find((q) => q.ai && q.color === 5).station = 'weapons'; run(g, 5); assert.equal(g.stats.fired, 1);
});
test('water in the rooms stays until somebody opens the cabin drain on the surface', () => {
  const g = boat(); g.sub.water = [0.2, 0.2, 0.2, 0.2, 0.2]; const sum = () => g.sub.water.reduce((a, b) => a + b, 0); g.input(1, { t: 'conn', a: 'depth', v: 0 }); run(g, 60); assert.ok(Math.abs(sum() - 1) < 0.01, `it ran out by itself ${sum()}`); const p = g.players.get(1); g.input(1, { t: 'leave' }); p.x = 1.2; p.z = 9.4; g.input(1, { t: 'work', k: 'pump' }); run(g, 2.5); assert.ok(g.sub.pump, 'the wheel opens it'); g.input(1, { t: 'work', k: null }); run(g, 90); assert.ok(sum() < 0.01, `left ${sum()}`); assert.ok(!g.sub.pump);
});
test('change places with a sailor of the computer', () => {
  const g = boat(); run(g, 6); const p = g.players.get(1), finn = [...g.players.values()].find((q) => q.color === 1); assert.equal(finn.station, 'helm'); g.input(1, { t: 'swap', color: 1 });
  assert.equal(p.color, 1); assert.equal(p.station, 'helm'); assert.equal(p.name, 'Ana'); assert.equal(g.players.size, 6); const cap = [...g.players.values()].find((q) => q.color === 0); assert.ok(cap.ai); assert.equal(cap.name, 'Marlow'); assert.equal(new Set([...g.players.values()].map((q) => q.color)).size, 6);
  run(g, 5); assert.equal(p.station, 'helm', 'the computer does not take it back'); g.input(1, { t: 'swap', color: 3 }); assert.equal(p.station, 'sonar'); run(g, 8); assert.ok(g.at('helm')?.ai, 'the pilot is back at the wheel');
});
test('nobody can take the sailor of a friend, and from deck the old sailor stays inside', () => {
  const g = boat(); g.addPlayer(2, 'Ben', 3); g.drain(); g.input(1, { t: 'swap', color: 3 }); assert.equal(g.players.get(1).color, 0); assert.ok(said(g, 'deny').length); const p = g.players.get(1); Object.assign(p, { deck: true, top: false, y: 5 }); g.input(1, { t: 'swap', color: 2 }); assert.equal(p.color, 2); assert.ok(!p.deck); assert.ok(![...g.players.values()].find((q) => q.color === 0).deck); run(g, 1); g.input(1, { t: 'swap', color: 99 }); g.input(1, { t: 'swap' }); assert.equal(p.color, 2);
});
