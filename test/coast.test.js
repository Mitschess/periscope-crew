import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { openSea, seaDistance, seaRoute } from '../server/seaway.js';
import { PORT, WORLD_R, bearingTo, fwd, groundHeight } from '../shared/world.js';
import { PLACES, ISLES, coldAt, project, shoreAt, unproject } from '../shared/coast.js';
import { ROADS } from '../shared/harbour.js';

const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (lon, lat) => project(lon, lat);

test('real places lie where they belong', () => {
  for (const [lon, lat] of [[5, 66], [-22, 64], [33, 69], [-40, 75]]) { const [a, b] = unproject(...project(lon, lat)); assert.ok(Math.abs(a - lon) < 1e-6 && Math.abs(b - lat) < 1e-6); }
  for (const [n, lon, lat] of [['London', -0.1, 51.5], ['Oslo', 10.7, 60.2], ['Moscow side', 36, 57], ['Stockholm', 17.5, 59.6], ['Iceland', -18.6, 64.9], ['Greenland', -36, 73], ['Dublin', -7, 53.3]]) assert.ok(groundHeight(...at(lon, lat)) > 1, n);
  for (const [n, lon, lat] of [['Norwegian Sea', 1, 68], ['Barents Sea', 36, 73.4], ['North Sea', 3.2, 56.4], ['Atlantic', -21, 58], ['Denmark Strait', -27, 66.9]]) assert.ok(groundHeight(...at(lon, lat)) < -40, n);
  assert.ok(coldAt(...at(-36, 73)) > 0.9 && coldAt(...at(-1, 52)) < 0.1); assert.ok(PLACES.length > 20 && ISLES[0].name === 'Scotland');
});
test('the way by sea goes around the land', () => {
  const [x, z] = at(36, 73); assert.ok(openSea(x, z)); const [bx, bz] = at(19.5, 58); assert.ok(!openSea(bx, bz), 'the Baltic is shut'); const straight = Math.hypot(x - PORT.x, z - PORT.z), d = seaDistance(PORT.x, PORT.z, x, z); assert.ok(d > straight && d < straight * 1.5);
  for (const [lon, lat] of [[36, 73], [3, 56], [-27, 66.5], [-15, 51], [5, 76]]) { let [u, v] = at(lon, lat), n = 0; for (; n < 2000 && Math.hypot(u - ROADS.x, v - ROADS.z) > 60; n++) { const w = seaRoute(u, v, ROADS.x, ROADS.z), f = fwd(bearingTo(u, v, w.x, w.z)); u += f.x * 15; v += f.z * 15; if (Math.hypot(u - ROADS.x, v - ROADS.z) > 200) assert.ok(shoreAt(u, v) < -40, `${lon},${lat}: ashore at ${u | 0},${v | 0}`); } assert.ok(n < 2000, `${lon},${lat} never came home`); }
});
test('the crew sails home from behind Scotland by itself', () => {
  const g = new Game({ rng: seeded(3), crew: true, home: true, calm: true }); g.addPlayer(1, 'Ana', 0); g.stepPatrol = () => {}; g.ships = []; g.noWhales = true; const h = g.harbour; h.k = 'sea'; h.armed = true; h.t = 0; const [x, z] = at(0.5, 57.6); Object.assign(g.sub, { x, z, h: 0, depth: 30, want: 30, y: -32, mbt: 1, speed: 5, throttle: 4 }); g.input(1, { t: 'order', k: 'home' });
  let t = 0; for (; t < 900 && h.k === 'sea'; t += 0.05) { g.step(0.05); g.ships = []; } assert.notEqual(h.k, 'sea', `still at sea: ${g.sub.x | 0},${g.sub.z | 0}`); assert.ok(g.sub.hull > 99, `hull ${g.sub.hull}`);
});
test('convoys keep off the coast', () => {
  for (let seed = 1; seed <= 6; seed++) { const g = new Game({ rng: seeded(seed), calm: true }); g.addPlayer(1, 'Ana'); g.sub.depth = g.sub.want = 60; g.stepSub = () => {}; for (let i = 0; i < 20 * 420; i++) { g.step(0.05); if (i % 40 === 0) for (const q of g.ships) if (!q.sink && Math.hypot(q.x, q.z) < WORLD_R) assert.ok(groundHeight(q.x, q.z) < -3, `seed ${seed}: ${q.type} ashore after ${i / 20 | 0} s`); } }
});
