// Over the side, swimming, and every way out of the water again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { LADDERS, endOf, pose } from '../shared/ladders.js';
import { QUAY, QUAY_Y, footing } from '../shared/harbour.js';
import { SEA, FLOAT, SWIM_FAR, hullAt, swimAt, overEdge } from '../shared/swim.js';

const begin = () => { const g = new Game({ rng: () => 0.5, calm: true, home: true }); g.addPlayer(1, 'Ana', 0); return { g, p: g.players.get(1) }; };
const deck = (p, x, z, y) => Object.assign(p, { deck: true, top: true, lad: null, station: null, seat: null, x, z, y });
const jump = (g, p, x, z) => g.input(p.id, { t: 'climb', to: 'swim', x, z });

test('you go over the edge of the deck and of the quay, but not through a wall or off the gangway', () => {
  const { g, p } = begin(); assert.equal(g.harbour.k, 'moored');
  deck(p, 0.5, 8, 5.5); jump(g, p, 0.6, 8); assert.equal(!!p.swim, false, 'the middle of the deck is no edge');
  assert.equal(overEdge(2.2, 7.2, 1.9, true), false, 'the gangway'); assert.equal(overEdge(24.9, 0, 24.5, true), false, 'the shed');
  deck(p, -2, 8, 5.2); jump(g, p, -2.1, 8); assert.equal(p.swim, true); g.slide(p); assert.equal(p.swim, false);
  deck(p, 6.6, 0, QUAY_Y); jump(g, p, 6.4, 0); assert.equal(p.swim, true);
});
test('a swimmer stays out of the hull and the quay wall, can dive under the boat, and keeps in reach', () => {
  for (const z of [-25, -10, 0, 12, 30, 44]) for (const x of [-3, -0.5, 0.5, 3]) { const [a] = swimAt(x, z, SEA - FLOAT, false); assert.ok(Math.abs(a) >= hullAt(SEA - FLOAT, z) - 1e-6, `${x} ${z}`); }
  assert.equal(swimAt(0.3, 5, -6, true)[0], 0.3, 'under the keel');
  for (let z = -44; z < 60; z += 1.5) { const [a] = swimAt(9, z, SEA - FLOAT, true); assert.ok(a <= QUAY[0] - 0.39); } assert.ok(swimAt(500, -500, 0, false).every((v) => Math.abs(v) <= SWIM_FAR));
});
test('four ladders lead out of the water, each ends on firm ground, and down again', () => {
  for (const k of ['quay0', 'quay1', 'hullL', 'hullR']) {
    const { g, p } = begin(), [x, y, z] = endOf(k, false); deck(p, x, z, y); p.swim = true; g.input(p.id, { t: 'climb', to: 'steps' }); assert.equal(p.lad, k); assert.equal(p.lt, 0);
    for (let t = 0; t <= LADDERS[k].T; t += 0.05) g.input(p.id, { t: 'move', k: t }); g.input(p.id, { t: 'move', k: LADDERS[k].T }); g.input(p.id, { t: 'climb', to: 'off' });
    assert.equal(p.lad, null, k); assert.equal(p.swim, false); assert.equal(p.deck, true); const f = footing(p.x, p.z, true, 0); assert.ok(f !== null && Math.abs(f - p.y) < 0.35, `${k}: stands at ${p.y}, ground ${f}`);
    g.input(p.id, { t: 'climb', to: 'steps' }); assert.equal(p.lad, k, 'and down'); g.input(p.id, { t: 'move', k: 0 }); g.input(p.id, { t: 'climb', to: 'off' }); assert.equal(p.swim, true, k);
    for (let t = 0; t < LADDERS[k].T; t += 0.05) { const a = pose(k, t), b = pose(k, t + 0.05); assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.16, `${k} jumps at ${t}`); }
  }
});
test('nobody is left behind: casting off, diving and drifting away all end below deck', () => {
  let { g, p } = begin(); deck(p, -6, 5, 1.7); p.swim = true; g.harbour.castOff(); assert.equal(p.swim, false); assert.equal(p.top, false);
  for (const far of [[-SWIM_FAR, 0, 0], [-10, 0, 4]]) { ({ g, p } = begin()); g.harbour.k = 'sea'; deck(p, far[0], far[1], 1.7); p.swim = true; g.sub.depth = far[2]; g.stepPlayer(p, 0.05); assert.equal(p.swim, false); assert.equal(p.deck, false); }
});
test('a swimmer cannot work the harbour and drops what was in his hands', () => {
  const { g, p } = begin(); deck(p, 6.6, 15, QUAY_Y); p.box = 'food'; const n = g.harbour.boxes.length; jump(g, p, 6.4, 15); assert.equal(p.swim, true); assert.equal(p.box, null); assert.equal(g.harbour.boxes.length, n + 1); deck(p, 10, 15, 1.7); g.input(p.id, { t: 'dock', a: 'grab' }); assert.equal(p.box, null);
});
test('crouching is seen by the others, and not while you sit or climb', () => {
  const { g, p } = begin(); g.input(p.id, { t: 'move', x: p.x, y: 0, z: p.z, lo: 1 }); const me = () => g.snapshot().players.find((q) => q.id === p.id); assert.equal(me().low, 1); g.input(p.id, { t: 'move', x: p.x, y: 0, z: p.z }); assert.equal(me().low, 0); p.station = 'helm'; g.input(p.id, { t: 'move', lo: 1 }); assert.equal(me().low, 0);
});
