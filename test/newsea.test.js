// Naming sounds, whales, sleep, the valves of the torpedo tubes, and how far away the work is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { CLASSES, CLASS } from '../shared/ships.js';
import { SOUND, EAR, level, F0 } from '../shared/sounds.js';
import { PORT } from '../shared/world.js';
const seeded = (a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, make = (o = {}) => { const g = new Game({ rng: seeded(77), ...o }), p = g.addPlayer(1, 'Ana', 0); return { g, p }; };
const atSea = (g) => { if (g.harbour) { g.harbour.k = 'sea'; g.harbour.armed = false; } };

test('enough different ships, each with a sound of her own', () => {
  const n = (t) => CLASSES.filter((c) => t.includes(c.type)).length; assert.ok(n(['hunter']) >= 8); assert.ok(n(['destroyer']) >= 12); assert.ok(n(['cargo', 'tanker']) >= 6);
  const prints = CLASSES.map((c) => { assert.ok(SOUND[c.k], c.k); return Array.from({ length: 200 }, (_, i) => level(c.k, F0 * 1.032 ** i).toFixed(2)).join(); }); assert.equal(new Set(prints).size, prints.length);
});
test('sonar: right, nearly right and wrong', () => {
  const { g, p } = make(); g.drain(); const sh = g.newShip('destroyer', 200, 200, 0), k = sh.cls, other = CLASSES.find((c) => c.type === 'destroyer' && c.k !== k).k, last = () => g.drain().filter((e) => e.e === 'classed').at(-1); p.station = 'sonar'; g.listen = { id: sh.id, t: 1 };
  sh.ear = 0; g.classify(p, k); assert.equal(last(), undefined); sh.ear = EAR; g.classify(p, 'humpback'); assert.equal(last().ok, false); g.unsure = 0; g.classify(p, other); { const e = last(); assert.ok(!e.ok && e.near); } assert.equal(g.contacts.get(sh.id).type, 'destroyer');
  g.classify(p, k); assert.equal(last(), undefined, 'he has to listen again first'); g.unsure = 0; g.classify(p, k); assert.ok(last().ok); assert.equal(g.contacts.get(sh.id).cls, k); assert.ok(CLASS[k]);
});
test('whales swim far from the quay, and nobody hunts them', () => {
  const { g } = make({ crew: true, home: true }); atSea(g); g.sub.x = -500; g.sub.z = -700; for (let i = 0; i < 20 * 60; i++) g.step(0.05); assert.ok(g.whales.length > 0); assert.ok(!g.ships.some((s) => s.type === 'whale')); for (const w of g.whales) assert.ok(Math.hypot(w.x - PORT.x, w.z - PORT.z) > 300);
});
test('asleep in a bunk until somebody calls battle stations', () => {
  const { g, p } = make({ home: true }); atSea(g); p.seat = 'bunk1'; g.input(1, { t: 'sleep' }); assert.ok(p.sleep); p.hp = 50; for (let i = 0; i < 60; i++) g.step(0.05); assert.ok(p.hp > 70, String(p.hp)); g.sub.battle = true; g.step(0.05); assert.ok(!p.sleep); g.input(1, { t: 'sleep' }); assert.ok(!p.sleep, 'not during a fight');
});
test('the tube is drained through its valves before the door opens', () => {
  const { g, p } = make(); g.sub.tubes[0] = 0; const T = Object.assign(g.sub.tb[0], { step: 1, k: 0, water: 1, vent: 0, drain: 0 }); Object.assign(p, { x: -0.5, z: -15.6, y: 0 });
  const hold = (k, s) => { for (let i = 0; i < s * 20; i++) { g.input(1, { t: 'move', x: -0.5, y: 0, z: -15.6, yaw: 0, pitch: 0 }); g.input(1, { t: 'work', k }); g.step(0.05); } g.input(1, { t: 'work', k: null }); g.step(0.05); };
  hold('tube0', 6); assert.equal(T.step, 1, 'full of water: the door stays shut'); hold('vent0', 2.5); assert.equal(T.vent, 1); hold('drain0', 2.5); assert.equal(T.drain, 1); for (let i = 0; i < 300; i++) g.step(0.05); assert.equal(T.water, 0); hold('tube0', 6); assert.ok(T.step > 1);
});
test('the work is far from the harbour', () => { for (let from = 1; from <= 6; from++) { const { g } = make({ home: true, from }); const r = g.report || g.anchor; if (r) assert.ok(Math.hypot(r.x - PORT.x, r.z - PORT.z) > 1700, `patrol ${from}`); } });
