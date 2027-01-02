// The boats to choose from, and the last job with its two keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASHORE, DESK, OFF, QUAY_Y, ROOM, collideDeck, footing, fromPort } from '../shared/harbour.js';
import { Game } from '../server/sim.js';
import { BOATS, SIDES, halfAt, topAt, hullR, silo, sailX, useHull } from '../shared/boats.js';
import { swimAt, hullSide, SEA } from '../shared/swim.js';
import { LADDERS, pose, endOf } from '../shared/ladders.js';
import { PORT, PORTS, HULL, SEATS, groundHeight } from '../shared/world.js';
import { CLASS } from '../shared/ships.js';
import { TARGET, LOCKS, WINDOW } from '../shared/strike.js';
import { offPort } from '../server/missions.js';
const seeded = (a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
const run = (g, s, until) => { for (let i = 0; i < s * 20; i++) { g.step(0.05); if (until?.()) return true; } return !until; };
const sea = (boat, o = {}) => { const g = new Game({ rng: seeded(5), calm: true, boat, ...o }); g.addPlayer(1, 'Ana', 0); g.ships = []; Object.assign(g.sub, { x: 0, z: 0 }); return g; };

test('each boat has her own shape, and the deck in the middle is the same on all', () => {
  for (const B of Object.values(BOATS)) { for (let z = -15; z < 11; z++) assert.ok(Math.abs(topAt(0, z, B) - HULL.r) < 0.14, `${B.k} ${z}: ${topAt(0, z, B)}`); for (const z of [-15, -3, 7, 14]) for (const x of [-1.6, 1.6]) assert.ok(topAt(x, z, B) > 3.3, `${B.k} ${x},${z}`); assert.ok(hullR(B.stern - 3, B) < 1.9); assert.ok(Math.abs(halfAt(B.cy, 0, B) - B.half) < 0.02); assert.ok(sailX(-3, 1, B) > 0.7, 'room for the bridge'); }
  for (let i = 0; i < 20; i++) assert.ok(silo(i).z < -10 && silo(i).z > -52);
  for (const [k, L, W] of [['kilo', 73.8, 9.9], ['akula', 113.3, 13.6], ['typhoon', 175, 23], ['seawolf', 107.6, 12.2]]) { const B = BOATS[k]; assert.ok(Math.abs(B.len / L - 0.705) < 0.01, `${k} length`); assert.ok(Math.abs(B.half * 2 / W - 0.705) < 0.01, `${k} beam`); }
});
test('speed, depth, noise and damage differ', () => {
  const top = {}, hurt = {}, loud = {}; for (const k of Object.keys(BOATS)) { const g = sea(k); g.sub.throttle = 5; g.noWhales = true; run(g, 25); top[k] = g.sub.speed; g.sub.hull = 100; loud[k] = g.sub.noise; g.damageSub(20, 'test'); hurt[k] = 100 - g.sub.hull; }
  assert.ok(top.akula > top.seawolf && top.seawolf > top.kilo && top.kilo > top.typhoon, JSON.stringify(top)); assert.ok(hurt.typhoon < hurt.akula && hurt.akula < hurt.kilo); assert.ok(loud.kilo < loud.seawolf);
});
test('two games with different boats do not disturb each other', () => {
  const a = sea('kilo'), b = sea('typhoon'); a.step(0.05); b.step(0.05); a.input(1, { t: 'boat', k: 'akula' }); assert.equal(a.boat, 'kilo'); assert.equal(a.snapshot().boat, 'kilo'); assert.equal(b.snapshot().boat, 'typhoon');
});
const atDesk = (g, id = 1) => Object.assign(g.players.get(id), { top: true, deck: true, station: null, seat: null, x: DESK.x, z: DESK.z + 0.4 });
test('another boat is asked for at the desk in the barracks: this one sails and the other one is towed in', () => {
  const g = new Game({ rng: seeded(3), calm: true, home: true }); g.addPlayer(1, 'Ana', 0); g.addPlayer(2, 'Ben', 1); g.step(0.05); const was = g.boat, [ana, ben] = [1, 2].map((i) => g.players.get(i)), h = g.harbour;
  g.input(1, { t: 'boat', k: 'virginia' }); assert.equal(h.k, 'moored', 'not from inside the boat'); atDesk(g); for (const k of ['yacht', 'toString', 'akula', was]) { g.input(1, { t: 'boat', k }); assert.equal(h.k, 'moored'); }
  g.input(1, { t: 'boat', k: 'virginia' }); assert.equal(h.k, 'off'); assert.ok(ben.deck && ben.x > ASHORE && ben.y === QUAY_Y, 'everybody is ashore'); assert.equal(g.snapshot().port.next, 'virginia');
  let far = 0, deep = 0, at = null; for (let i = 0; i < 90 / 0.05 && !(h.k === 'moored'); i++) { g.step(0.05); far = Math.max(far, h.far); if (g.boat !== was && !at) { at = { far: h.far, d: g.sub.depth }; } deep = Math.max(deep, g.sub.depth); assert.ok(ana.deck && ben.deck, `washed off the quay: ${h.k} ${h.t} ${JSON.stringify([ana.x, ana.z, ana.deck, ben.x, ben.deck, ben.down, g.phase])}`); }
  assert.equal(h.k, 'moored'); assert.equal(g.boat, 'virginia'); assert.ok(at.far > 140 && at.d > 10, JSON.stringify(at)); assert.ok(g.sub.depth < 0.5); assert.equal(h.next, null);
  g.step(0.05); h.k = 'sea'; atDesk(g); g.input(1, { t: 'boat', k: 'ohio' }); assert.equal(g.boat, 'virginia'); g.phase = 'lost'; g.restart(); assert.equal(g.boat, 'virginia');
});
test('sleeping in the barracks shortens the wait', () => {
  const g = new Game({ rng: seeded(3), calm: true, home: true }); g.addPlayer(1, 'Ana', 0); g.step(0.05); const p = g.players.get(1); atDesk(g); g.input(1, { t: 'boat', k: 'ohio' }); const q = SEATS.cot1; Object.assign(p, { x: q.out[0], z: q.out[1] }); g.input(1, { t: 'sit', s: 'cot1' }); assert.equal(p.seat, 'cot1'); assert.ok(p.y > QUAY_Y); g.input(1, { t: 'sleep' }); run(g, 8); assert.equal(g.harbour.k, 'in'); assert.equal(g.boat, 'ohio'); run(g, 8); assert.ok(p.slept > 14 && g.harbour.k === 'in', 'rested in time to see her come in'); g.input(1, { t: 'leave' }); assert.ok(p.deck && p.x > ASHORE && !p.seat);
});
test('the barracks: in through the door, not through the wall, and around the furniture', () => {
  const D = ROOM.door, mid = (D[0] + D[1]) / 2, go = (x0, z0, x1, z1, n = 300) => { let [x, z] = [x0, z0]; for (let i = 0; i < n; i++) { const d = Math.hypot(x1 - x, z1 - z); if (d < 0.05) break; [x, z] = collideDeck(x + (x1 - x) / d * 0.05, z + (z1 - z) / d * 0.05, x, z, 'quay', 0); } return [x, z]; };
  const inside = go(25, mid, 29, mid); assert.ok(inside[0] > 28.9, String(inside)); const wall = go(25, -6.9 + 1.4, 29, -5.5); assert.ok(wall[0] < ROOM.x0 + OFF, String(wall)); for (const [k, q] of Object.entries(SEATS)) if (q.shore) assert.notEqual(footing(q.out[0], q.out[1], 'quay', 0), null, k); assert.notEqual(footing(DESK.x, DESK.z + 0.4, 'quay', 0), null); assert.equal(footing(1, 9, 'quay', 0), null, 'the boat is not there');
});
test('a swimmer stays out of the wide hull and climbs up her side', () => {
  useHull('typhoon'); const [x] = swimAt(2, 10, SEA - 1.42, false); assert.ok(x > 5); for (const k of ['hullL', 'hullR']) { const L = LADDERS[k]; for (let t = 0; t <= L.T; t += 0.1) { const p = pose(k, t); assert.ok(Math.abs(p.x) > hullSide(p.y + 0.7, 11.2) - 0.5, `${t}: ${p.x}`); } assert.ok(Math.abs(endOf(k, true)[0]) < 4.3); } useHull('seawolf'); assert.ok(swimAt(2, 10, SEA - 1.42, false)[0] < 5);
});
const launch = (seed = 4, boat = null) => { const g = new Game({ rng: seeded(seed), calm: true, home: true, from: 7, ...(boat ? { boat } : {}) }); g.addPlayer(1, 'Ana', 0); g.addPlayer(2, 'Budi', 1); g.noWhales = true; g.harbour.k = 'sea'; g.harbour.armed = false; Object.assign(g.sub, { x: g.strike.x, z: g.strike.z, mbt: 1, depth: 9, want: 9, speed: 0, throttle: 1 }); return g; };
const hold = (g, a, b) => { const P = [g.players.get(1), g.players.get(2)]; Object.assign(P[0], { x: LOCKS.keyA.x - 0.6, z: LOCKS.keyA.z, work: a ? 'keyA' : null }); Object.assign(P[1], { x: LOCKS.keyB.x + 0.7, z: LOCKS.keyB.z, work: b ? 'keyB' : null }); };
const type = (g, code) => { const p = g.players.get(1); p.station = 'missile'; for (const c of code) g.input(1, { t: 'act', a: 'code', n: +c }); p.station = null; };
test('the launch area lies far from home, in deep water, in sight of the island', () => {
  for (let i = 1; i < 9; i++) { const g = launch(i * 31); const q = g.strike; assert.equal(g.boat, 'ohio'); assert.ok(offPort(g, q.x, q.z) >= 1000); const d = Math.hypot(q.x - TARGET.x, q.z - TARGET.z); assert.ok(d > 800 && d < 1060); assert.ok(groundHeight(q.x, q.z) < -50); }
});
test('the missile needs the code, the depth, an open silo and both keys at once', () => {
  const g = launch(), q = g.strike; g.step(0.05); assert.equal(q.k, 'code'); type(g, q.code.replace(/./, (c) => (c === '1' ? '2' : '1'))); assert.equal(q.k, 'code'); hold(g, 1, 1); run(g, 2); assert.equal(q.k, 'code'); hold(g, 0, 0); type(g, q.code); assert.equal(q.k, 'arm');
  hold(g, 1, 1); run(g, 9); assert.equal(q.silo, 0, 'too shallow'); assert.equal(q.k, 'arm'); g.sub.want = g.sub.depth = 24; hold(g, 0, 0); run(g, 9); assert.equal(q.silo, 1);
  hold(g, 1, 0); run(g, 3); assert.equal(q.k, 'arm', 'one key is not enough'); hold(g, 0, 1); run(g, 3); assert.equal(q.k, 'arm', 'nor one after the other'); hold(g, 1, 1); run(g, 1.5); assert.equal(q.k, 'count'); hold(g, 0, 0);
  const ev = []; for (let i = 0; i < 30 * 20; i++) { g.step(0.05); ev.push(...g.drain().map((e) => e.e)); } for (const e of ['bigshot', 'ignite3', 'nuke', 'shock']) assert.ok(ev.includes(e), e); assert.equal(g.killed, g.goal); assert.ok(g.sub.hull > 99, 'deep enough to be safe'); assert.ok(g.ships.some((o) => o.type === 'destroyer'));
});
test('on the surface the shock wave hurts', () => { const g = launch(9), q = g.strike; q.k = 'hit'; q.t = 0; g.sub.depth = g.sub.want = 0; g.sub.mbt = 0; run(g, 7); assert.ok(q.felt && g.sub.hull < 97); });
test('the order only comes in near the surface, and keys do nothing outside the job', () => { const g = launch(6); g.sub.depth = g.sub.want = 50; run(g, 2); assert.equal(g.strike.k, 'sail'); const h = sea('typhoon'); h.players.get(1).work = 'keyA'; run(h, 1); assert.equal(h.snapshot().big, null); assert.ok(WINDOW[0] < WINDOW[1]); });
test('the big job after the sixth patrol calls her home first for the other boat', () => {
  const g = new Game({ rng: seeded(12), calm: true, home: true, boat: 'kilo' }); g.addPlayer(1, 'Ana', 0); g.harbour.k = 'sea'; g.patrol = 6; g.goal = 3; g.killed = 3; g.calmT = 0.1; g.ships = []; { const q = fromPort(-700, 40); Object.assign(g.sub, { x: q.x, z: q.z }); } run(g, 1); assert.ok(g.harbour.call > 0); assert.equal(g.boat, 'kilo'); assert.equal(g.patrol, 6); run(g, 400); assert.equal(g.patrol === 7, g.boat === 'typhoon'); if (g.patrol < 7) g.harbour.moor(); assert.equal(g.patrol, 7); assert.equal(g.boat, 'typhoon'); assert.ok(g.strike);
});
test('alone at one lock, a sailor turns the other one within a few seconds', () => {
  let a = 4242; const rng = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (const mine of ['keyA', 'keyB']) {
    const g = new Game({ rng, crew: true, home: true, from: 7 }); const p = g.addPlayer(1, 'Ana', 0), q = g.strike; g.harbour.k = 'sea'; g.harbour.armed = false; g.noWhales = true; g.ships.length = 0; Object.assign(g.sub, { x: q.x, z: q.z, depth: 24, want: 24, mbt: 1, speed: 0, throttle: 1 }); q.k = 'arm';
    const L = mine === 'keyA' ? { x: 1.4, z: 0 } : { x: -1.35, z: 18.8 }; let t = null; for (let i = 0; i < 40 * 20 && q.k === 'arm'; i++) { g.input(1, { t: 'move', x: L.x, y: 0, z: L.z, yaw: 0, pitch: 0 }); if (q.silo >= 1) { t ??= g.time; g.input(1, { t: 'work', k: mine }); } g.step(0.05); }
    assert.equal(q.k, 'count', mine); assert.ok(g.time - t < 16, `${mine}: ${g.time - t} s`);
  }
});
test('each navy has its own harbour, its own boats and the other one for an enemy', () => {
  for (const [side, S] of Object.entries(SIDES)) for (const k of S.boats) {
    const g = new Game({ rng: seeded(7), calm: true, home: true, boat: k }); g.addPlayer(1, 'Ana', 0); g.step(0.05); const P = PORTS[side], s = g.snapshot(); assert.equal(s.side, side, k); assert.equal(g.boat, k); assert.ok(Math.hypot(g.sub.x - P.x, g.sub.z - P.z) < 0.01, k);
    for (const o of s.ships) { const c = CLASS[o.cls]; if (o.type !== 'cargo' && o.type !== 'tanker') assert.notEqual(c.nation, side, `${k} meets ${o.cls}`); }
  }
  assert.equal(launch(3, 'kilo').boat, 'typhoon');
});
test('on deck you can walk from close to the bow all the way to the rudder, on both sides of the sail', () => {
  for (const k of Object.keys(BOATS)) { useHull(k); const B = BOATS[k]; for (const side of [-1, 1]) for (const dir of [-1, 1]) {
    let x = side * 1.2, z = k === 'typhoon' ? -20 : k === 'oscar' ? 18 : 8, y = footing(x, z, false, 0); for (let i = 0; i < 4000; i++) { const [a, b, c] = collideDeck(x, z + dir * 0.06, x, z, false, 0); assert.ok(Math.abs(c - y) < 0.2, `${k} jumps at ${z}`); [x, z, y] = [a, b, c]; } const end = dir < 0 ? B.walk0 : B.walk1; assert.ok(Math.abs(z - end) < 0.2, `${k} ${side} ${dir}: ${z.toFixed(1)} of ${end}`); assert.ok(topAt(x, z) > 2.2, `${k} under water at ${z}`); assert.ok(-B.bow - end < -1.5 && B.stern - end > 7, k); } } useHull('seawolf');
});
