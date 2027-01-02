import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { FleetGame } from '../server/fleet.js';
import { groundHeight, PORT } from '../shared/world.js';

const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const game = (seed = 5) => { const g = new Game({ rng: seeded(seed), calm: true }); g.addPlayer(1, 'Ana', 0); g.ships = []; g.patrol = 2; g.nextPatrol(); g.ships = []; return g; };
const run = (g, s, f) => { for (let i = 0; i < s * 20; i++) { f?.(); g.step(0.05); } };
const deep = (g) => { for (let i = 0; i < 400; i++) { const x = g.sub.x + g.rand(-900, 900), z = g.sub.z + g.rand(-900, 900); let ok = true; for (let a = 0; a < 6.3; a += 0.5) for (const r of [0, 90, 200]) if (groundHeight(x + Math.sin(a) * r, z + Math.cos(a) * r) > -60) ok = false; if (ok) return { x, z }; } throw Error('no deep water'); };
/** One mine at depth y, and the boat d metres beside it */
const one = (d, y = -30) => { const g = game(), p = deep(g); g.mines.clear(); g.mines.fields = [{ x: p.x, z: p.z, r: 60 }]; g.mines.list = [{ id: 99, x: p.x, z: p.z, y, bed: -70, t: -1, seen: false }]; Object.assign(g.sub, { x: p.x + d, z: p.z, h: 0, y, depth: -y - 2, want: -y - 2, speed: 2, throttle: 2 }); g.whales = []; return g; };

test('fields lie in deep water, away from harbours and from the place of the mission', () => {
  let n = 0; for (let s = 1; s < 25; s++) { const g = game(s); for (const f of g.mines.fields) { n++; assert.ok(Math.hypot(f.x - PORT.x, f.z - PORT.z) > 500); assert.ok(Math.hypot(f.x - g.sub.x, f.z - g.sub.z) > f.r + 250); assert.ok(Math.hypot(f.x - g.anchor.x, f.z - g.anchor.z) > f.r + 150); } for (const m of g.mines.list) assert.ok(m.y - m.bed > 5 && m.y < -4); } assert.ok(n > 12, `only ${n} fields`);
  const g = new Game({ rng: seeded(3), calm: true }); g.addPlayer(1, 'Ana', 0); assert.equal(g.mines.list.length, 0, 'none on the first patrol');
});
test('touching a mine hurts, passing close by wakes it, far away it stays quiet', () => {
  let g = one(0); run(g, 1); assert.ok(g.sub.hull < 85, `hull ${g.sub.hull}`); assert.equal(g.mines.list.length, 0);
  g = one(10); run(g, 0.3); assert.equal(g.mines.list.length, 1, 'it clicks first'); assert.ok(g.events.some((e) => e.e === 'mine' && e.k === 'click') || g.mines.list[0].t > 0); run(g, 2); assert.equal(g.mines.list.length, 0); assert.ok(g.sub.hull < 100);
  g = one(40); run(g, 3); assert.equal(g.mines.list.length, 1); assert.equal(g.sub.hull, 100);
});
test('a ping puts mines on the chart, a torpedo clears them, and time runs normally near a field', () => {
  let g = one(200); assert.ok(!g.mines.list[0].seen); g.ping(g.players.get(1)); assert.ok(g.mines.list[0].seen); assert.equal(g.snapshot().mines.l[0].s, 1); assert.match(g.busy(), /Mines/);
  g = one(150, -12); const q = g.mines.list[0]; g.torps.push({ id: 7, x: q.x + 60, z: q.z, y: q.y, h: -Math.PI / 2, want: -Math.PI / 2, run: 30, tube: 0, deep: 1 }); run(g, 5); assert.equal(g.mines.list.length, 0); assert.equal(g.torps.length, 0);
});
test('warships: mines hurt, shells blow them up', () => {
  const g = new FleetGame({ rng: seeded(4), boat: 'burke', from: 2 }), s = g.ship; g.quay = 'sea'; g.phase = 'play'; Object.assign(s, { x: 300, z: 300, speed: 4 }); const put = (x, z) => { g.mines.fields = [{ x, z, r: 50 }]; g.mines.list = [{ id: 5, x, z, y: -0.4, bed: -60, t: -1, seen: true }]; };
  put(300, 300); for (let i = 0; i < 40; i++) g.mines.step(1 / 20); assert.ok(s.hp < 100); assert.equal(g.mines.list.length, 0); put(600, 300); assert.ok(g.mines.hit(601, 0, 300, 5)); g.mines.step(0.05); assert.equal(g.mines.list.length, 0);
});
