// The tugs: on the right side of every boat, touching her and never inside her or the quay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { BOATS, hull, halfAt } from '../shared/boats.js';
import { PORT, wrap } from '../shared/world.js';
import { fromPort, toPort } from '../shared/harbour.js';
import { PUSH, REST, standOff, steer } from '../shared/tugs.js';
const seeded = (a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
/** Outline of a tug: the fender in front, then her sides */
const LINE = [[0, -8.4], [0.5, -8.0], [-0.5, -8.0]]; for (let z = -7.4; z <= 7.4; z += 0.74) for (const s of [-1, 1]) LINE.push([s * 2.6 * (z < 0 ? Math.pow(Math.max(0, 1 - Math.pow(-z / 7.4, 2.3)), 0.6) : 1), z]);
function watch(g, tugs, secs, done) {
  let worst = 0, quay = -99, on = 0, t = 0, touch = 99; for (; t < secs; t += 0.05) { g.step(0.05); const h = g.harbour, [x, z] = toPort(g.sub.x, g.sub.z), b = { x, z, h: wrap(g.sub.h - PORT.h), up: g.sub.depth < 1.5 }, d = Math.hypot(x, z), work = b.up && ((h.k === 'in' && d < 190) || (h.k === 'out' && d < 60) || h.k === 'off' || (h.k === 'moored' && h.t < 6));
    tugs.forEach((u, i) => { steer(u, i, b, work, h.k === 'out' ? 2.2 : 0, 0.05); const [X, Z, H] = u.at, c = Math.cos(H), n = Math.sin(H), C = Math.cos(b.h), N = Math.sin(b.h); for (const [p, q] of LINE) { const wx = X + p * c - q * n, wz = Z + p * n + q * c; quay = Math.max(quay, wx); const a = wx - b.x, e = wz - b.z, px = a * C + e * N, pz = -a * N + e * C; if (b.up && pz > -hull.bow && pz < hull.stern) for (const y of [0.9, 1.9, 2.9]) { const w = halfAt(y, pz) - Math.abs(px); if (w > worst) worst = w; if (u.on && h.k === 'in') touch = Math.min(touch, -w); } } });
    if (tugs.every((u) => u.on)) on += 0.05; if (done(h)) break; } return { worst, quay, on, touch, t };
}
for (const k of Object.keys(BOATS)) test(`tugs bring the ${k} in and out without touching more than her side`, () => {
  const g = new Game({ rng: seeded(3), calm: true, home: true, boat: k }); g.addPlayer(1, 'Ana', 0); g.step(0.05); g.own = k; g.setBoat(k); const h = g.harbour, fresh = () => REST.map((at) => ({ at: at.slice() }));
  let tugs = fresh(); h.next = k; h.k = 'in'; h.t = 0; h.dur = 34; h.from = { x: -234, z: 0, h: PORT.h + Math.PI / 2 }; let r = watch(g, tugs, 45, (q) => q.k === 'moored' && q.t > 3); assert.ok(r.worst < 0.12 && r.quay < 8.5 && r.on > 3, 'arrival ' + JSON.stringify(r)); assert.ok(r.touch < 0.35, 'the fender touches her: ' + r.touch); tugs.forEach((u, i) => assert.ok(u.on && Math.abs(u.at[0] + standOff(PUSH()[i])) < 0.1, 'pushing from the sea side'));
  h.castOff(); r = watch(g, tugs, 30, (q) => q.k === 'sea'); assert.ok(r.worst < 0.12 && r.quay < 8.5 && r.on > 3, 'out ' + JSON.stringify(r));
  for (const [x, z, a] of [[-80, -40, 0.4], [-60, 60, -0.5], [-100, 0, 1.5], [-70, -70, 3.0], [-90, 50, -2]]) { tugs = fresh(); const w = fromPort(x, z); h.next = k; h.k = 'in'; h.t = 0; h.dur = 20; h.from = { x, z, h: PORT.h + a }; g.sub.depth = 0; Object.assign(g.sub, { x: w.x, z: w.z }); r = watch(g, tugs, 30, (q) => q.k === 'moored' && q.t > 5); assert.ok(r.worst < 0.12 && r.quay < 8.5, `${x} ${z} ${a} ` + JSON.stringify(r)); }
});
