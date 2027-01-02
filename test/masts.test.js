import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';

const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const game = (depth) => { const g = new Game({ rng: seeded(5), calm: true }); const p = g.addPlayer(1, 'Ana', 0); p.station = 'periscope'; g.noMines = true; g.patrol = 2; g.nextPatrol(); g.harbour = null; const sh = g.ships.find((q) => q.type !== 'destroyer') ?? g.ships[0]; g.ships = [sh]; Object.assign(g.sub, { depth, want: depth, y: -depth - 2, speed: 0, throttle: 1 }); const hold = () => { g.ships = [sh]; Object.assign(sh, { x: g.sub.x + 500, z: g.sub.z }); }; hold(); g.contacts.clear(); return { g, p, sh, hold }; };
const run = (q, s, f) => { const seen = []; for (let i = 0; i < s * 20; i++) { q.hold(); f?.(); q.g.step(0.05); seen.push(...q.g.events); q.g.events.length = 0; } return seen; };

test('the masts only go up at periscope depth, and come down when the boat goes deeper', () => {
  let q = game(40); q.g.input(1, { t: 'act', a: 'radar' }); q.g.input(1, { t: 'act', a: 'esm' }); assert.ok(!q.g.sub.radTo && !q.g.sub.esmTo); assert.ok(q.g.events.some((e) => e.e === 'deny' && /periscope depth/.test(e.text)));
  q = game(9); q.g.input(1, { t: 'act', a: 'radar' }); q.g.input(1, { t: 'act', a: 'esm' }); run(q, 5); assert.equal(q.g.sub.rad, 1); assert.equal(q.g.sub.esm, 1); Object.assign(q.g.sub, { depth: 20, want: 20, y: -22 }); run(q, 5); assert.equal(q.g.sub.rad, 0); assert.equal(q.g.sub.esm, 0);
});
test('ESM gives a direction and no place, radar gives the place', () => {
  const q = game(9), g = q.g; g.input(1, { t: 'act', a: 'esm' }); run(q, 5); assert.equal(g.sub.heard.length, 1); assert.ok(Math.abs(g.sub.heard[0].b - Math.PI / 2) < 0.05); assert.equal(g.snapshot().sub.heard.length, 1);
  g.contacts.clear(); g.input(1, { t: 'act', a: 'radar' }); run(q, 8); const c = g.contacts.get(q.sh.id); assert.ok(c); assert.ok(Math.hypot(c.x - q.sh.x, c.z - q.sh.z) < 15); assert.equal(c.cls, undefined, 'radar shows a dot, not a name');
});
test('a warship hears our radar, and does not hear the ESM', () => {
  const alert = (a) => { const q = game(9); Object.assign(q.sh, { type: 'destroyer', alert: 0, mode: 'escort' }); q.g.sub.silent = true; if (a) q.g.input(1, { t: 'act', a }); const hold = q.hold; q.hold = () => { hold(); q.g.sub.noise = 0; }; let top = 0; run(q, 7, () => { top = Math.max(top, q.sh.alert); }); return top; };
  const quiet = alert(null), ear = alert('esm'), loud = alert('radar'); assert.ok(loud > ear + 0.2, `${loud} ${ear}`); assert.ok(Math.abs(ear - quiet) < 0.05, `${ear} ${quiet}`);
});
