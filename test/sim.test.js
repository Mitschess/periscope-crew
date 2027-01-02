import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { ride, wheel, toBridge } from './help/climb.js';
import { HATCH_STOP } from '../shared/ladders.js';
import { STATIONS, SEATS, TUBES, SPOTS, LEAK_SLOTS, DOORS, HALF_W, collideInside, groundHeight, bearingTo, fwd, SUB_REST } from '../shared/world.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const make = (seed = 7, calm = true) => { const g = new Game({ rng: seeded(seed), calm }); g.addPlayer(1, 'Ana'); g.addPlayer(2, 'Budi'); return g; };
const run = (g, sec, each) => { for (let i = 0; i < sec * 30; i++) { g.step(1 / 30); each?.(i); } };
const sit = (g, id, st) => { const p = g.players.get(id); p.station = null; p.x = STATIONS[st].seat[0]; p.z = STATIONS[st].seat[2]; g.input(id, { t: 'use', s: st }); assert.equal(p.station, st); };

test('two players cannot share one station', () => {
  const g = make(); sit(g, 1, 'helm');
  const p = g.players.get(2); p.x = -1.3; p.z = -7.1; g.input(2, { t: 'use', s: 'helm' });
  assert.equal(p.station, null);
  assert.ok(g.events.some((e) => e.e === 'deny' && e.id === 2));
});

test('helm steers and ballast dives', () => {
  const g = make(); g.ships = []; g.stepPatrol = () => {};
  sit(g, 1, 'helm'); sit(g, 2, 'ballast');
  g.input(1, { t: 'act', a: 'up' }); g.input(1, { t: 'act', a: 'up' }); g.input(1, { t: 'keys', x: 1, y: 0 });
  g.input(2, { t: 'act', a: 'preset', v: 1 });
  run(g, 12);
  assert.ok(g.sub.speed > 2); assert.ok(g.sub.h > 0.1 && g.sub.h < 3);
  run(g, 20);
  assert.ok(Math.abs(g.sub.depth - 9) < 0.5, `depth ${g.sub.depth}`);
});

test('a marked target is hit by a torpedo fired on the solution', () => {
  let hits = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const g = make(seed); g.stepPatrol = () => {};
    g.ships = [];
    g.convoy = { h: 1.2 }; g.anchor = { x: 0, z: 0 };
    g.ships.push({ id: 99, type: 'cargo', x: -60, z: -420, h: 1.2, speed: 4.2, hp: 100, sink: 0, alert: 0, panic: 0, zig: 0 });
    sit(g, 1, 'periscope'); sit(g, 2, 'weapons'); g.input(1, { t: 'act', a: 'mark', b: bearingTo(0, 0, -60, -420), tol: 0.03 }); assert.equal(g.contacts.size, 0, 'blind while the periscope is down');
    g.input(1, { t: 'keys', x: 0, y: 1 }); run(g, 4); assert.ok(g.sub.scopeUp);
    g.input(1, { t: 'act', a: 'mark', b: bearingTo(g.sub.x, g.sub.z, g.ships[0].x, g.ships[0].z), tol: 0.03 });
    assert.equal(g.contacts.size, 1);
    g.input(2, { t: 'act', a: 'fire', tube: 0, target: 99, off: 0 }); assert.equal(g.torps.length, 0, 'the tube floods first'); run(g, 3); assert.equal(g.torps.length, 1);
    assert.equal(g.sub.tubes[0], 0);
    run(g, 40);
    hits += g.stats.hits;
  }
  assert.ok(hits >= 7, `hits ${hits}/8`);
});

test('torpedoes cannot be fired too deep or from an empty tube', () => {
  const g = make(); sit(g, 1, 'weapons');
  g.sub.depth = 50; g.input(1, { t: 'act', a: 'fire', tube: 0 }); run(g, 3); assert.equal(g.torps.length, 0);
  g.sub.depth = 10; g.sub.want = 10; g.sub.mbt = 1; g.sub.tubes[1] = 0; g.input(1, { t: 'act', a: 'fire', tube: 1 }); run(g, 3); assert.equal(g.torps.length, 0);
  g.input(1, { t: 'act', a: 'fire', tube: 0 }); run(g, 3); assert.equal(g.torps.length, 1);
});

test('each tube fires from its own side, and only that tube goes empty', () => {
  for (let i = 0; i < 4; i++) {
    const g = make(); g.ships = []; g.stepPatrol = () => {}; sit(g, 1, 'weapons'); g.sub.h = 0.9; g.input(1, { t: 'act', a: 'fire', tube: i, target: 0, off: 0 });
    for (let k = 0; k < 200 && !g.torps.length; k++) g.step(1 / 30);
    assert.deepEqual(g.sub.tubes, [0, 1, 2, 3].map((k) => (k === i ? 0 : 1)));
    const q = g.torps[0], s = g.sub, right = (q.x - s.x) * Math.cos(s.h) + (q.z - s.z) * Math.sin(s.h); assert.equal(Math.sign(right), i % 2 ? 1 : -1, `tube ${i + 1}`); assert.equal(Math.sign(TUBES[i].x), i % 2 ? 1 : -1);
  }
});

test('loading: breech, tray, ram, cable, breech, with a torpedo from the rack on that side', () => {
  const g = make(); g.ships = []; g.stepPatrol = () => {}; const p = g.players.get(1); g.sub.tubes[3] = 0; g.sub.tb[3].step = 1; g.sub.tb[3].wet = 1;
  p.x = 0; p.z = -15.85; g.input(1, { t: 'work', k: 'tube3' }); run(g, 1); assert.equal(g.sub.tb[3].step, 1, 'not while the outer door is open'); assert.equal(g.sub.tb[3].k, 0);
  const seen = new Set(); run(g, 4.6, () => seen.add(g.sub.tb[3].step)); assert.ok(seen.has(2)); run(g, 0.5); g.input(1, { t: 'work', k: null });
  assert.ok(g.sub.tb[3].run, 'the machine goes on by itself'); assert.deepEqual(g.sub.rack, [4, 3]); run(g, 4); assert.equal(g.sub.tb[3].step, 3); assert.equal(g.sub.tubes[3], 0);
  g.sub.tubes[1] = 0; g.sub.tb[1].step = 2; g.input(1, { t: 'work', k: 'tube1' }); run(g, 1); assert.equal(g.sub.tb[1].run, false, 'one tray on each side');
  g.input(1, { t: 'work', k: 'tube3' }); run(g, 11); assert.equal(g.sub.tubes[3], 1); assert.equal(g.reserve, 7);
});

test('leaks flood a room, shut doors hold the water, repair stops it', () => {
  const g = make(); g.sub.doors = DOORS.map(() => false); const h = g.addHazard('leak', 0);
  run(g, 20);
  assert.ok(g.sub.water[0] > 0.02); assert.equal(g.sub.water[1], 0);
  const p = g.players.get(1); p.x = h.x + 0.6; p.z = h.z; g.input(1, { t: 'work', k: String(h.id) }); run(g, 3);
  assert.equal(g.hazards.length, 0);
});

test('unattended flooding loses the boat and the crew can restart', () => {
  const g = make(); g.ships = []; g.stepPatrol = () => {}; for (let i = 0; i < 6; i++) g.addHazard('leak', i);
  run(g, 400);
  assert.equal(g.phase, 'lost');
  g.input(1, { t: 'restart' }); assert.equal(g.phase, 'play'); assert.equal(g.sub.hull, 100);
});

test('surfacing refills battery and oxygen', () => {
  const g = make(); g.ships = []; g.stepPatrol = () => {}; g.sub.battery = 30; g.sub.oxygen = 30; run(g, 20);
  assert.ok(g.sub.battery > 60 && g.sub.oxygen > 90);
});

test('a destroyer that spots the boat hunts it and drops charges once it dives', () => {
  const g = make(); g.stepPatrol = () => {}; g.ships = g.ships.filter((s) => s.type === 'destroyer').slice(0, 1);
  const d = g.ships[0]; d.x = g.sub.x + 300; d.z = g.sub.z;
  const seen = new Set();
  run(g, 15, () => g.drain().forEach((e) => seen.add(e.e)));
  assert.ok(seen.has('alarm')); g.sub.want = 35;
  run(g, 120, () => g.drain().forEach((e) => seen.add(e.e)));
  assert.ok(seen.has('drop'), [...seen].join()); assert.ok(g.sub.hull < 100);
});

test('bad input from a client is ignored', () => {
  const g = make(); sit(g, 1, 'weapons');
  for (const m of [null, {}, { t: 'move', x: NaN, z: 'a', yaw: null }, { t: 'use', s: '__proto__' }, { t: 'use', s: 'constructor' }, { t: 'act', a: 'fire', tube: 9 }, { t: 'act', a: 'fire', tube: -1 }, { t: 'door', i: 88 }, { t: 'work', k: {} }, { t: 'chat' }, { t: 'aim', yaw: 'x' }]) { g.input(1, m); g.input(2, m); }
  run(g, 1);
  assert.ok(Number.isFinite(g.sub.x)); for (const p of g.players.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
});

test('every station, tube and repair point can be reached on foot', () => {
  // flood fill the walkable floor from the spawn point with all doors open
  const ok = (x, z) => { const [a, b] = collideInside(x, z, DOORS.map(() => true)); return Math.hypot(a - x, b - z) < 0.02; };
  const step = 0.1, key = (i, j) => `${i},${j}`, seen = new Map(), q = [[2, 3]];
  seen.set(key(2, 3), [0.2, 0.3]);
  while (q.length) {
    const [i, j] = q.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b), x = (i + a) * step, z = (j + b) * step; if (!seen.has(k) && ok(x, z)) { seen.set(k, [x, z]); q.push([i + a, j + b]); } }
  }
  const pts = [...seen.values()], reach = (p, r) => pts.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < r);
  for (const [k, s] of Object.entries(STATIONS)) if (!s.top) assert.ok(reach(s, 1.5), k);
  for (const k of ['coffee', 'pump', 'ladderIn']) assert.ok(reach(SPOTS[k], 1.5), k);
  TUBES.forEach((t, i) => assert.ok(reach(t, 1.6), `tube ${i}`));
});

test('closed doors block walking', () => {
  const [, z] = collideInside(0, DOORS[0] + 0.05, [false, true, true]); assert.ok(z > DOORS[0] + 0.2);
  assert.ok(Math.abs(collideInside(5, 0, [true, true, true])[0]) < HALF_W);
});

test('long unattended soak stays finite and never throws', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = make(seed, false); sit(g, 1, 'helm'); sit(g, 2, 'ballast');
    for (let i = 0; i < 30 * 420; i++) {
      if (i % 300 === 0) { g.input(1, { t: 'act', a: seed % 2 ? 'up' : 'down' }); g.input(1, { t: 'keys', x: Math.sin(i), y: 0 }); g.input(2, { t: 'act', a: 'preset', v: (i / 300) % 4 }); }
      g.step(1 / 30); g.drain();
      if (i % 30 === 0) for (const v of [g.sub.x, g.sub.y, g.sub.z, g.sub.h, g.sub.speed, ...g.ships.flatMap((s) => [s.x, s.z, s.h])]) assert.ok(Number.isFinite(v));
    }
    JSON.stringify(g.snapshot());
  }
});

test('the start position and convoy route are open water', () => {
  assert.ok(groundHeight(0, 0) < -60);
  let aground = 0;
  for (let seed = 1; seed <= 20; seed++) { const g = make(seed); for (const s of g.ships) { const f = fwd(s.h); for (let k = 0; k < 900; k += 60) if (groundHeight(s.x + f.x * k, s.z + f.z * k) > -8) aground++; } }
  assert.equal(aground, 0); assert.ok(SUB_REST < 0);
});

test('a missile needs a contact, then hits its target and gives the boat away', () => {
  const g = make(3); g.stepPatrol = () => {}; g.ships = g.ships.filter((s) => s.type === 'cargo').slice(0, 1); const sh = g.ships[0];
  const sit2 = () => sit(g, 2, 'missile'), go = (i = 1) => g.input(2, { t: 'act', a: 'missile', target: sh.id, i }), lid = (i = 1) => g.input(2, { t: 'act', a: 'lid', i }); sit2(); g.step(0.05); assert.deepEqual(g.sub.cell, [1, 1, 1, 1]); go(); assert.equal(g.missiles.length, 0);
  g.track(sh, 'visual', 1); go(); assert.equal(g.missiles.length, 0, 'the lid is shut'); g.sub.depth = g.sub.want = 60; g.sub.mbt = 1; g.sub.y = -60; lid(); run(g, 1); assert.equal(g.sub.lid[1], 0, 'too deep'); g.sub.depth = g.sub.want = 40; lid(); run(g, 4); assert.equal(g.sub.lid[1], 1); sit2(); g.track(sh, 'visual', 1); go();
  assert.equal(g.missiles.length, 1, 'from 40 m under water'); assert.ok(g.missiles[0].y < -30); assert.equal(g.sub.missiles, 3); assert.deepEqual(g.sub.cell, [1, 0, 1, 1]); run(g, 7); assert.equal(g.sub.lid[1], 0, 'the lid shuts by itself');
  run(g, 40); assert.equal(g.stats.hits, 1); assert.ok(sh.sink > 0 || !g.ships.includes(sh));
});

test('binoculars on the bridge mark ships, only while surfaced', () => {
  const g = make(); g.stepPatrol = () => {}; const p = g.players.get(1), sh = g.ships[0];
  p.x = SPOTS.ladderIn.x - 0.5; p.z = SPOTS.ladderIn.z; assert.ok(toBridge(g, 1));
  sit(g, 1, 'lookout'); g.input(1, { t: 'act', a: 'mark', b: bearingTo(g.sub.x, g.sub.z, sh.x, sh.z), tol: 0.03 }); assert.equal(g.contacts.size, 1);
  g.sub.want = 20; run(g, 12); assert.equal(p.top, false); assert.equal(p.station, null);
});
test('the bridge hatch: shut until somebody turns the wheel, shut again when she dives', () => {
  const g = make(); g.stepPatrol = () => {}; const p = g.players.get(1); p.x = 1.2; p.z = SPOTS.ladderIn.z; g.input(1, { t: 'climb' }); assert.equal(p.lad, 'main'); assert.equal(p.top, false);
  assert.equal(ride(g, 1, true), 'hatch', 'stops under the lid'); assert.ok(p.y > 6 && !p.top); g.input(1, { t: 'move', k: 99 }); assert.ok(p.lt <= HATCH_STOP); g.input(1, { t: 'climb', to: 'off' }); assert.equal(p.lad, 'main', 'nobody steps off halfway');
  assert.ok(wheel(g, 1)); assert.equal(g.sub.hk, 1); assert.equal(ride(g, 1, true), 'main'); assert.ok(p.top); assert.ok(wheel(g, 1), 'it can be shut from above'); assert.equal(g.sub.hk, 0); g.input(1, { t: 'climb' }); assert.equal(p.lad, null, 'no way down through a shut hatch'); wheel(g, 1); g.input(1, { t: 'climb' }); ride(g, 1, false); assert.ok(!p.top && p.y === 0);
  g.sub.want = 20; run(g, 14); assert.equal(g.sub.hk, 0, 'shut under water'); g.input(1, { t: 'climb' }); ride(g, 1, true); wheel(g, 1); assert.equal(g.sub.hk, 0, 'and it stays shut down there'); ride(g, 1, false); assert.equal(p.lad, null);
});
test('chairs: one person each, and you always get up onto free floor', () => {
  const g = make(), a = g.players.get(1), b = g.players.get(2);
  for (const [k, q] of Object.entries(SEATS)) {
    if (q.shore) continue;   // the bunks of the barracks: see boats.test.js
    Object.assign(a, { x: q.out[0], z: q.out[1] }); Object.assign(b, { x: q.out[0], z: q.out[1] });
    g.input(1, { t: 'sit', s: k }); assert.equal(a.seat, k); g.input(2, { t: 'sit', s: k }); assert.equal(b.seat, null, 'taken');
    g.input(1, { t: 'move', x: 0, y: 0, z: 0, yaw: 1, pitch: 0, mv: 1 }); assert.equal(a.x, q.x, 'stays in the chair'); assert.equal(a.yaw, 1, 'but can look around');
    if (STATIONS[k]) { g.input(2, { t: 'use', s: k }); assert.equal(b.station, null, 'the console belongs to whoever sits there'); g.input(1, { t: 'use', s: k }); assert.equal(a.station, k); assert.equal(a.seat, null); g.input(2, { t: 'sit', s: k }); assert.equal(b.seat, null); g.input(1, { t: 'leave' }); a.x = q.out[0]; a.z = q.out[1]; g.input(1, { t: 'sit', s: k }); }
    g.input(1, { t: 'leave' }); assert.equal(a.seat, null); const [x, z] = collideInside(a.x, a.z, [true, true, true]); assert.ok(Math.hypot(x - a.x, z - a.z) < 0.01, `${k}: stands on free floor`);
  }
  g.input(1, { t: 'sit', s: 'constructor' }); assert.equal(a.seat, null); a.x = 0; a.z = 12; g.input(1, { t: 'sit', s: 'helm' }); assert.equal(a.seat, null, 'too far away');
});

test('nothing breaks by itself: only hits and depth do damage', () => {
  const g = make(5, false); g.ships = []; g.stepPatrol = () => {}; g.sub.want = 60; run(g, 900); assert.equal(g.hazards.length, 0); assert.equal(g.sub.hull, 100);
  g.sub.want = 120; run(g, 90); assert.ok(g.hazards.some((h) => h.type === 'leak'), 'too deep: she leaks');
});
test('a hit forward leaks forward, and the water stays until it is pumped out at the surface', () => {
  const g = make(5, false); g.ships = []; g.stepPatrol = () => {}; g.damageSub(30, 'x', -14); assert.ok(g.hazards.filter((h) => h.type === 'leak').every((h) => h.room <= 1)); assert.ok(g.hazards.length >= 3);
  g.hazards = []; g.sub.mbt = 1; g.sub.depth = g.sub.want = 50; g.sub.water = [0.3, 0.3, 0.2, 0, 0]; g.sub.doors = DOORS.map(() => false); const sum = () => g.sub.water.reduce((a, b) => a + b, 0), w0 = sum(); run(g, 60); assert.ok(Math.abs(sum() - w0) < 0.001, 'nobody takes it away');
  sit(g, 1, 'ballast'); g.input(1, { t: 'act', a: 'pump' }); assert.equal(g.sub.pump, false, 'not down here'); g.input(1, { t: 'act', a: 'preset', v: 0 }); run(g, 60); assert.ok(g.sub.depth < 1); g.input(1, { t: 'act', a: 'pump' }); run(g, 90); assert.ok(sum() < 0.01, `left ${sum()}`);
});
test('an enemy torpedo hits a boat that does nothing and floods it, a decoy saves it', () => {
  const play = (save, n = 10) => { let hits = 0; for (let seed = 1; seed <= n; seed++) { const g = make(seed, false); g.ships = []; g.stepPatrol = () => {}; Object.assign(g.sub, { depth: 20, want: 20, mbt: 1, throttle: 3, speed: 5 }); sit(g, 1, 'helm'); const a = seed * 0.63, tx = Math.sin(a) * 380, tz = Math.cos(a) * 380; g.launchEnemyTorp({ x: tx, z: tz - 60, lx: 10, lz: -60 }); let hit = false; run(g, 70, (i) => { const q = g.etorps[0]; if (save && q && Math.hypot(q.x - g.sub.x, q.z - g.sub.z) < 260) { g.input(1, { t: 'act', a: 'decoy' }); const s = g.sub, b = bearingTo(q.x, q.z, s.x, s.z), d = Math.atan2(Math.sin(b + 1 - s.h), Math.cos(b + 1 - s.h)); g.input(1, { t: 'keys', x: Math.max(-1, Math.min(1, d * 2 - s.turn * 7)), y: 0 }); s.throttle = 5; } hit ||= g.drain().some((e) => e.e === 'hit'); }); if (hit) { hits++; assert.ok(g.hazards.some((h) => h.type === 'leak')); } } return hits; };
  const a = play(false), b = play(true, 30); assert.ok(a >= 8, `hits without defence ${a}/10`); assert.ok(b <= 13, `hits with decoys ${b}/30`);
});
test('planes need flooded tanks, and she holds the depth when you let go', () => {
  const g = make(); g.ships = []; g.stepPatrol = () => {}; sit(g, 1, 'helm'); g.sub.throttle = 3; g.input(1, { t: 'keys', x: 0, y: -1 }); run(g, 6); assert.ok(g.sub.depth < 1); assert.ok(g.events.some((e) => e.e === 'deny' && /tanks/.test(e.text)));
  sit(g, 2, 'ballast'); g.input(1, { t: 'keys', x: 0, y: 0 }); g.input(2, { t: 'act', a: 'preset', v: 1 }); run(g, 30); g.input(1, { t: 'keys', x: 0, y: -1 }); run(g, 15); const d = g.sub.depth; assert.ok(d > 20, `depth ${d}`); g.input(1, { t: 'keys', x: 0, y: 0 }); run(g, 20); assert.ok(Math.abs(g.sub.depth - d) < 8, `${d} then ${g.sub.depth}`);
});
const crewed = (seed) => new Game({ rng: seeded(seed), crew: true });
test('eight sailors: a player takes the place of one, and it comes back when the player leaves', () => {
  const g = crewed(3); assert.equal(g.players.size, 8); assert.equal(g.at('sonar')?.ai, true); const p = g.addPlayer(1, 'Ana', 3); assert.equal(p.color, 3); assert.equal(g.players.size, 8); assert.equal(g.at('sonar'), null);
  const q = g.addPlayer(2, 'Budi', 3); assert.notEqual(q.color, 3, 'that one is taken'); assert.equal(g.players.size, 8);
  const c = g.players.get(-5); assert.equal(g.at('weapons'), c); sit(g, 1, 'weapons'); assert.equal(c.station, null, 'the sailor gets up for a player'); run(g, 20); g.input(1, { t: 'leave' }); run(g, 20); assert.equal(g.at('weapons')?.ai, true, 'and sits down again later');
  g.removePlayer(1); g.removePlayer(2); assert.equal(g.players.size, 8); assert.ok([...g.players.values()].every((k) => k.ai));
});
test('the crew alone dives, finds ships, sinks some, reloads and repairs', () => {
  let sunk = 0, loaded = 0, fixed = 0, hits = 0, lived = 0;
  for (let seed = 1; seed <= 6; seed++) { const g = crewed(seed); run(g, 600, () => { for (const e of g.drain()) { if (e.e === 'loaded') loaded++; if (e.e === 'fixed') fixed++; if (e.e === 'hit') hits++; } for (const p of g.players.values()) assert.ok(Number.isFinite(p.x + p.z + p.yaw)); }); sunk += g.sunk; lived += g.phase !== 'lost'; }
  console.log({ sunk, loaded, fixed, hits, lived }); assert.ok(sunk >= 8, `sunk ${sunk}`); assert.ok(loaded >= 5, `loaded ${loaded}`); assert.ok(lived >= 3, `lived ${lived}/6`);
});
test('orders from a player are followed', () => {
  const g = crewed(2); g.addPlayer(1, 'Ana', 5); g.ships = []; g.stepPatrol = () => {}; g.input(1, { t: 'order', k: 'deep' }); run(g, 90); assert.ok(g.sub.depth > 60, `${g.sub.depth}`); g.input(1, { t: 'order', k: 'surface' }); run(g, 90); assert.ok(g.sub.depth < 1); g.input(1, { t: 'order', k: 'constructor' }); g.input(1, { t: 'order', k: 'fire' }); assert.equal(g.crew.hold, true);
});
