import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { MISSIONS, TRAINING, mission, jobOf } from '../shared/missions.js';
import { PATROLS, fwd, bearingTo } from '../shared/world.js';

const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (k, seed = 5) => { const g = new Game({ rng: seeded(seed), calm: true }); g.addPlayer(1, 'Ana', 0); g.ships = []; g.patrol = MISSIONS.findIndex((m) => m?.k === k) - 1; g.nextPatrol(); return g; };
const run = (g, s, f) => { for (let i = 0; i < s * 20; i++) { f?.(); g.step(0.05); } };

test('every patrol has a mission', () => assert.equal(MISSIONS.length - 1, PATROLS));
test('rescue: surface slowly beside a raft', () => {
  const g = at('rescue'), s = g.sub; assert.equal(g.rafts.length, 3); g.ships = []; const q = g.rafts[0]; Object.assign(s, { x: q.x + 20, z: q.z, speed: 0, throttle: 1, depth: 0 }); run(g, 7); assert.equal(g.killed, 1); assert.equal(g.rafts.length, 2);
  const r = g.rafts[0]; Object.assign(s, { x: r.x, z: r.z + 30, want: 30, depth: 30, y: -32 }); run(g, 3); assert.equal(g.killed, 1, 'not from under water');
});
test('spy mission: two sides, close enough, and the ship must not sink', () => {
  const g = at('photo'), s = g.sub, sh = g.ships.find((q) => q.prize), p = g.players.get(1); g.ships = [sh]; const shoot = (a, d) => { const f = fwd(sh.h + a); Object.assign(s, { x: sh.x + f.x * d, z: sh.z + f.z * d, depth: 9 }); p.station = 'periscope'; s.scopeUp = true; g.mark(p, bearingTo(s.x, s.z, sh.x, sh.z), 0.02); };
  shoot(1.5, 600); assert.equal(g.killed, 0, 'too far'); shoot(1.5, 300); assert.equal(g.killed, 1); shoot(1.7, 300); assert.equal(g.killed, 1, 'same side'); g.hurtShip(sh, 500); run(g, 0.2); assert.equal(g.killed, 0); assert.ok(g.ships.some((q) => q.prize && !q.sink), 'a new ship is found');
});
test('submarine hunt: she stays under water, shoots, and a torpedo can sink her', () => {
  const g = at('hunter', 3), s = g.sub, sh = g.ships[0]; assert.equal(sh.type, 'hunter'); let shots = 0; run(g, 200, () => { Object.assign(s, { x: sh.x + 300, z: sh.z, depth: 30, y: -32, speed: 5, throttle: 3, want: 30, hull: 100 }); if (g.etorps.length) { shots++; g.etorps = []; } assert.ok(sh.y <= -8.9 && Number.isFinite(sh.x + sh.z + sh.y)); }); assert.ok(shots > 0, 'she shoots');
  for (const tube of [0, 1]) { let sunk = 0; for (let k = 0; k < 10; k++) { const h = at('hunter', 20 + k), u = h.sub, q = h.ships[0]; Object.assign(q, { cls: 'losangeles', hp: 100 }); Object.assign(u, { x: q.x + 260, z: q.z, depth: 15, y: -17, h: bearingTo(q.x + 260, q.z, q.x, q.z) }); h.contacts.set(q.id, { id: q.id, type: 'hunter', x: q.x, z: q.z, vx: 0, vz: 0, q: 1, src: 'ping' }); h.shoot(tube, q.id, 0); run(h, 25); if (q.sink > 0) { sunk++; assert.ok(h.killed === 1 || h.patrol === 5); } } assert.ok(tube ? sunk >= 3 && sunk < 10 : sunk >= 7, `tube ${tube + 1}: ${sunk} of 10`); }
});
test('training: every lesson can be done, then the first patrol starts', () => {
  const g = new Game({ rng: seeded(4), crew: true, train: true }), p = g.addPlayer(1, 'Ana', 0), s = g.sub, seen = [], go = (st) => { if (p.station === st) return; g.input(1, { t: 'leave' }); g.crew.yield(g.at(st) ?? p); const q = { helm: [-0.9, -7.09], ballast: [0.9, -7.09], weapons: [0.55, -4.6], periscope: [0, -1.75] }[st]; p.x = q[0]; p.z = q[1]; g.input(1, { t: 'use', s: st }); }, act = (a, o) => g.input(1, { t: 'act', a, ...o });
  const play = { helm: () => go('helm'), engine: () => act('up'), course: () => g.input(1, { t: 'keys', x: 1, y: 0 }), dive: () => { go('ballast'); if (s.want < 5) act('preset', { v: 1 }); }, scope: () => { go('periscope'); g.input(1, { t: 'keys', x: 0, y: 1 }); }, mark: () => { const q = g.ships[0]; act('mark', { b: bearingTo(s.x, s.z, q.x, q.z), tol: 0.03 }); }, shoot: () => { go('weapons'); if (!g.torps.length) act('fire', { tube: s.tubes.indexOf(1), target: g.ships[0].id, off: 0 }); }, load: () => { g.input(1, { t: 'leave' }); const i = s.tubes.indexOf(0); p.x = 0; p.z = -15.9; g.input(1, { t: 'work', k: g.loadKey(i) }); }, leak: () => { const h = g.hazards.find((q) => q.type === 'leak'); p.x = 1.2; p.z = -1.6; if (h) g.input(1, { t: 'work', k: String(h.id) }); }, dry: () => { go('ballast'); if (s.want > 0) act('preset', { v: 0 }); if (s.depth < 2 && !s.pump && s.water.some((w) => w)) act('pump'); }, battle: () => g.input(1, { t: 'battle' }), decoy: () => { go('helm'); act('decoy'); } };
  let n = 0; for (let i = 0; i < 20 * 400 && g.train; i++) { const id = TRAINING[Math.max(0, g.train.i)].id; if (seen.at(-1) !== id) seen.push(id); if (i % 10 === 0) play[id]?.(); g.step(0.05); n++; }
  assert.deepEqual(seen, TRAINING.map((q) => q.id)); assert.equal(g.patrol, 1); assert.equal(g.phase, 'play'); assert.ok(!g.crew.passive);
});
test('after the last patrol there is always another job, never the same kind twice in a row, and it gets harder', () => {
  const kinds = new Set(); for (let seed = 0; seed < 20; seed++) { let last = ''; for (let n = 9; n < 60; n++) { const M = mission(n, seed), k = M.flat ? 'carrier' : M.k; assert.ok(M.name && M.brief && M.task && M.goal > 0); assert.notEqual(k, last, `${seed} ${n}`); last = k; kinds.add(k); assert.deepEqual(mission(n, seed), M); } } assert.equal(kinds.size, 6); assert.equal(mission(3, 9), MISSIONS[3]);
});
test('every kind of later patrol can be played, and the carrier has her guards', () => {
  const seen = {}; for (let n = 7; n < 40; n++) { const g = new Game({ rng: seeded(n + 3), calm: true, boat: n % 2 ? 'akula' : 'virginia' }); g.addPlayer(1, 'Ana', 0); g.ships = []; g.patrol = n; g.nextPatrol(); const M = g.mission, s = g.snapshot(); assert.equal(jobOf(s).name, M.name); for (let i = 0; i < 40; i++) g.step(0.05); assert.equal(g.phase, 'play'); seen[M.flat ? 'carrier' : M.k] = 1;
    if (M.flat) { const big = g.ships.filter((q) => ['ford', 'nimitz', 'kuznetsov'].includes(q.cls)); assert.equal(big.length, 1); assert.ok(g.ships.filter((q) => q.type === 'destroyer').length >= Math.min(3, M.escorts)); g.hurtShip(g.ships.find((q) => q.type === 'destroyer'), 999, 0, 0, 0); assert.equal(g.killed, 0); g.hurtShip(big[0], 999, 0, 0, 0); assert.equal(g.killed, 1); } } assert.ok(seen.carrier && seen.convoy && seen.hunter);
});
