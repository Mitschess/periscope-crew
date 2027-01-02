// Between the missions: harbours of both navies, the officer with the papers, time that runs faster, and the deck of the carrier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { FleetGame } from '../server/fleet.js';
import { tick, setWarp } from '../server/warp.js';
import { PORTS, portsOf, groundHeight } from '../shared/world.js';
import { JOBS } from '../shared/fleet.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };

test('each navy has several harbours, each with its own name and deep water in front', () => {
  for (const side of ['US', 'RU']) { const L = portsOf(side); assert.ok(L.length >= 3, side); assert.equal(new Set(L.map((p) => p.name)).size, L.length); for (const p of L) assert.ok(groundHeight(p.x - 120 * p.c, p.z - 120 * p.n) < -8, p.name); }
  assert.ok(PORTS.US && PORTS.RU);
});
test('alongside, the officer waits with the papers; who casts off first gets them over the rail', () => {
  const g = new Game({ rng: seeded(5), calm: true, home: true }); g.addPlayer(1, 'Ana', 0); g.step(0.05); assert.ok(g.harbour.file); g.drain(); g.harbour.give({ id: 1, name: 'Ana' }); const e = g.drain().find((q) => q.e === 'papers'); assert.equal(e.by, 'Ana'); assert.ok(e.name && e.brief); g.harbour.give({ id: 1, name: 'Ana' }); assert.ok(!g.drain().some((q) => q.e === 'papers'));
  const f = new FleetGame({ rng: seeded(5), boat: 'burke' }); assert.ok(f.file); f.drain(); f.castoff(); assert.ok(!f.file); assert.ok(f.drain().some((q) => q.e === 'papers'));
});
test('time runs two, four or eight times faster, and normally again as soon as something happens', () => {
  const g = { time: 0, warp: 1, humans: [1], log() {}, out: [], emit(e, d) { this.out.push([e, d]); }, step(dt) { this.time += dt; }, busy() { return this.time > 4 ? 'Torpedo' : ''; } }, p = { id: 1, color: 0, name: 'Ana' };
  tick(g, 0.05); assert.ok(Math.abs(g.time - 0.05) < 1e-9); setWarp(g, p, 3); assert.equal(g.warp, 1); setWarp(g, p, 8); assert.equal(g.warp, 8); tick(g, 0.05); assert.ok(Math.abs(g.time - 0.45) < 1e-9); for (let i = 0; i < 20; i++) tick(g, 0.05); assert.equal(g.warp, 1); setWarp(g, p, 2); assert.equal(g.warp, 1); assert.ok(g.out.some(([e]) => e === 'deny'));
});
test('a ship without any weapon against submarines never has to hunt them', () => {
  const from = JOBS.findIndex((j) => j?.k === 'hunt'); assert.equal(new FleetGame({ rng: seeded(9), boat: 'burke', from }).job.k, 'hunt');
  const g = new FleetGame({ rng: seeded(9), boat: 'tarantul', from }); assert.notEqual(g.job.k, 'hunt'); g.castoff(); for (let i = 0; i < 1500; i++) g.step(1 / 30); assert.equal(g.subs.length, 0);
});
test('the jets of the carrier roll to the catapult, go up, and never use the deck two at a time for landing', () => {
  for (const boat of ['burke', 'slava']) { const g = new FleetGame({ rng: seeded(21), boat, from: JOBS.findIndex((j) => j?.k === 'carrier') }); g.castoff(); const seen = new Set(); for (let i = 0; i < 30 * 240 && g.phase === 'play'; i++) { g.step(1 / 30); const P = g.planes.filter((p) => !p.foe); for (const p of P) seen.add(p.st); assert.ok(P.filter((p) => p.st === 'land').length < 2); assert.ok(!(P.some((p) => p.st === 'land') && P.some((p) => p.st === 'taxi'))); for (const p of g.snapshot().planes) if (p.st === 'taxi') assert.ok(p.u >= 0 && p.u <= 1.02 && p.o); } for (const k of ['taxi', 'cat', 'fly']) assert.ok(seen.has(k), `${boat} ${k} ${[...seen]}`); }
});
