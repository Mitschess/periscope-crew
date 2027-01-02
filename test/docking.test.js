// Parking by hand, and leaving without tugs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { BOATS } from '../shared/boats.js';
import { PORT } from '../shared/world.js';
import { fromPort } from '../shared/harbour.js';
import { WALL, lie } from '../shared/docking.js';
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (boat, x, z, a) => { const g = new Game({ rng: seeded(4), calm: true, home: true, boat }), p = g.addPlayer(1, 'Ana', 0); g.step(0.05); g.ships = []; g.stepPatrol = () => {}; Object.assign(g.harbour, { k: 'sea', t: 0, armed: true, at: null }); const w = fromPort(x, z); Object.assign(g.sub, { x: w.x, z: w.z, h: PORT.h + a, depth: 0, want: 0, speed: 0, throttle: 1, rack: [4, 4] }); p.station = 'helm'; return { g, p, s: g.sub, h: g.harbour }; };
/** Steers like a careful person: straight first, then ahead or back, then sideways */
function drive({ g, p, s, h }, secs, until) {
  for (let t = 0; t < secs; t += 0.05) { const q = lie(s), far = Math.abs(q.z) > 3; s.throttle = far && Math.abs(q.a) < 0.2 ? (q.z > 0 ? 2 : 0) : 1; p.input = { x: Math.max(-1, Math.min(1, -q.a * 6 - s.turn * 20)), y: q.x < -0.5 && Math.abs(q.a) < 0.3 && Math.abs(q.z) < 12 ? -1 : 0 }; g.step(0.05); if (until()) return t; } return 0;
}
for (const k of Object.keys(BOATS)) test(`the ${k} can be parked by hand without a scratch`, () => {
  const o = at(k, -26, 24, 0.25), hull = o.s.hull; const t = drive(o, 150, () => o.h.k === 'lines'); assert.ok(t > 5, `k ${o.h.k} ${o.h.hint} ${JSON.stringify(lie(o.s))}`); assert.ok(o.s.hull >= hull - 0.01, `hull ${o.s.hull}`); for (let i = 0; i < 200; i++) o.g.step(0.05); assert.equal(o.h.k, 'moored'); assert.ok(Math.abs(o.s.x - PORT.x) < 0.01);
});
test('the quay is solid, and hitting it fast costs hull', () => {
  const o = at('seawolf', -30, 10, 1.1); o.h.armed = false; o.s.speed = 5; o.s.throttle = 4; for (let i = 0; i < 300; i++) { o.g.step(0.05); assert.ok(lie(o.s).hit < 0.7, 'inside the quay'); } assert.ok(o.s.hull < 99, String(o.s.hull)); assert.ok(WALL > 8);
});
test('tugs wait for a call when a person steers', () => {
  const o = at('kilo', -60, 20, 0.5); for (let i = 0; i < 100; i++) o.g.step(0.05); assert.equal(o.h.k, 'sea'); o.g.input(1, { t: 'dock', a: 'tugs' }); o.g.step(0.05); assert.equal(o.h.k, 'in');
});
test('she leaves on her own without tugs', () => {
  const g = new Game({ rng: seeded(4), calm: true, home: true }), p = g.addPlayer(1, 'Ana', 0); for (let i = 0; i < 20; i++) g.step(0.05); Object.assign(p, { station: 'helm', top: false, deck: false }); g.ships = []; g.stepPatrol = () => {}; g.input(1, { t: 'dock', a: 'letgo' }); for (let i = 0; i < 200; i++) g.step(0.05); assert.equal(g.harbour.k, 'sea'); assert.ok(lie(g.sub).d < 3);
  p.input = { x: 0, y: 1 }; for (let i = 0; i < 400; i++) g.step(0.05); const q = lie(g.sub); assert.ok(q.x < -8, String(q.x)); assert.equal(g.harbour.k, 'sea'); assert.ok(g.sub.hull === 100);
});
