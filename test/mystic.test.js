import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { BOATS, sailEnds, sailX, useHull } from '../shared/boats.js';
import { BRIDGE, SEATS, wrap } from '../shared/world.js';
import { SIDE } from '../shared/harbour.js';
import { MYSTIC, cradle } from '../shared/mystic.js';
import * as Watch from '../server/watch.js';

const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g, s, f) => { for (let i = 0; i < s * 20; i++) { f?.(i); g.step(0.05); } };
const heard = (g, k) => g.events.filter((e) => e.e === k);

test('the crew of the computer saves all sixteen men with the Mystic, with boats of every shape', () => {
  for (const [boat, seed] of [['losangeles', 1], ['typhoon', 4], ['kilo', 13]]) { const g = new Game({ rng: seeded(seed), crew: true, calm: true, from: 8, boat }); assert.equal(g.mission.k, 'mystic'); assert.ok(g.mystic.on, 'she is on deck for this mission'); let saved = 0; for (let i = 0; i < 20 * 1500 && g.patrol === 8 && g.phase === 'play'; i++) { g.step(0.05); saved = Math.max(saved, g.patrol === 8 ? g.killed : 0); g.events.length = 0; } assert.equal(g.phase, 'play', `${boat}: ${g.reason}`); assert.equal(saved, MYSTIC.men, boat); assert.ok(!g.mystic.on, 'and off again for the next job'); }
});
test('two people drive her: the pilot and the mate, each from a seat of their own', () => {
  const g = new Game({ rng: seeded(3), calm: true, crew: true, from: 8 }), a = g.addPlayer(1, 'Ana', 0), b = g.addPlayer(2, 'Ben', 1); g.crew.passive = true; g.ships = []; g.stepPatrol = () => {}; for (const p of [a, b]) Object.assign(p, { x: 0, y: 0, z: 22.1, station: null });
  const up = (p) => { g.input(p.id, { t: 'climb', to: 'mystic' }); assert.equal(p.lad, 'mystic'); for (let k = 0; k <= 32; k++) { g.input(p.id, { t: 'move', x: 0, y: 0, z: 22, yaw: 0, pitch: 0, k: k / 10 }); g.step(0.1); } g.input(p.id, { t: 'climb', to: 'off' }); }; up(a); up(b); assert.deepEqual([a.station, b.station], ['pilot', 'mate']);
  g.input(1, { t: 'act', a: 'clamps' }); assert.equal(g.mystic.k, 'deck', 'not at the surface'); const s = g.sub, M = g.mystic, w = M.wreck; Object.assign(s, { x: w.x + 90, z: w.z, depth: 30, want: 30, y: -32, mbt: 1, speed: 0, throttle: 1 }); g.step(0.05); g.input(1, { t: 'act', a: 'clamps' }); assert.equal(M.k, 'free'); g.input(1, { t: 'leave' }); assert.equal(a.station, 'pilot', 'nobody gets out under water');
  const sit = M.seat(w); Object.assign(M, { x: sit.x, y: sit.y + 0.2, z: sit.z, h: w.h, v: 0, u: 0, vy: 0, tilt: 0, t: 9 }); run(g, 3, () => { M.y = sit.y + 0.2; }); assert.equal(M.k, 'free', 'the tilt is wrong'); g.input(2, { t: 'keys', x: 0, y: 1, z: 0 }); for (let i = 0; i < 200 && M.k === 'free'; i++) { Object.assign(M, { x: sit.x, y: sit.y + 0.2, z: sit.z, v: 0, u: 0, vy: 0 }); g.step(0.05); } assert.equal(M.k, 'wreck');
  g.input(2, { t: 'act', a: 'hatch' }); run(g, 2); assert.equal(M.hatch, 0, 'never open a hatch under water'); g.input(2, { t: 'act', a: 'pump' }); run(g, MYSTIC.pump + 1); g.input(2, { t: 'act', a: 'hatch' }); run(g, 14); assert.equal(M.men, MYSTIC.cap); assert.equal(w.men, 8);
  g.input(1, { t: 'act', a: 'clamps' }); assert.equal(M.k, 'wreck', 'shut it first'); g.input(2, { t: 'act', a: 'hatch' }); run(g, 2); g.input(2, { t: 'act', a: 'pump' }); run(g, MYSTIC.pump + 1); g.input(1, { t: 'act', a: 'clamps' }); assert.equal(M.k, 'free');
  const c = cradle(), f = { x: Math.sin(s.h), z: -Math.cos(s.h) }; M.t = 9; M.tilt = 0; for (let i = 0; i < 60 && M.k === 'free'; i++) { Object.assign(M, { x: s.x - f.x * c.z, y: s.y + c.y + 0.1, z: s.z - f.z * c.z, h: s.h, v: 0, u: 0, vy: 0, tilt: 0 }); g.step(0.05); } assert.equal(M.k, 'deck'); run(g, 9); assert.equal(g.killed, 8);
});
test('the men in the deep have air for a while only', () => {
  const g = new Game({ rng: seeded(8), calm: true, from: 8 }); g.addPlayer(1, 'Ana', 0); g.ships = []; const w = g.mystic.wreck; run(g, 5); assert.equal(w.air, MYSTIC.air, 'the clock starts when you are near'); Object.assign(g.sub, { x: w.x + 100, z: w.z }); run(g, 2); assert.ok(w.air < MYSTIC.air); w.air = 1; run(g, 2); assert.equal(g.phase, 'lost');
});
test('in harbour the captain can have the Mystic put on deck, and ashore again', () => {
  const g = new Game({ rng: seeded(6), crew: true, home: true }), p = g.addPlayer(1, 'Ana', 0); assert.ok(!g.mystic.on); Object.assign(p, { top: true, deck: true, x: 13, y: 0, z: 46 }); g.input(1, { t: 'dock', a: 'mystic' }); run(g, 150); assert.ok(g.mystic.on, 'the crane brought her'); g.input(1, { t: 'dock', a: 'mystic' }); run(g, 32); assert.ok(!g.mystic.on);
});
test('sailors get tired, sleep in turns, and the night in the barracks needs everybody in bed', () => {
  const g = new Game({ rng: seeded(9), crew: true, home: true }), a = g.addPlayer(1, 'Ana', 0), b = g.addPlayer(2, 'Ben', 1); g.crew.passive = true; g.stepPatrol = () => {}; const bed = (p, k) => { Object.assign(p, { top: true, deck: true, x: SEATS[k].out[0], z: SEATS[k].out[1], y: 0 }); g.input(p.id, { t: 'sit', s: k }); g.input(p.id, { t: 'sleep' }); };
  g.clock = 12; bed(a, 'cot1'); assert.ok(!a.sleep, 'not by day'); g.clock = 22; g.input(1, { t: 'sleep' }); assert.ok(a.sleep); run(g, 6); const say = heard(g, 'sleepy'); assert.ok(say.some((e) => e.id === 2 && e.who === 'Ana') && say.some((e) => e.id === 1 && e.wait === 'Ben'), 'your friend has to sleep too'); assert.ok(Watch.hour(g) > 21);
  bed(b, 'cot2'); assert.ok(b.sleep); run(g, 6); assert.equal(heard(g, 'morning').length, 1); assert.ok(Watch.hour(g) > 6 && Watch.hour(g) < 8); assert.ok(a.rest > 98 && !a.sleep);
  const h = new Game({ rng: seeded(2), crew: true, calm: true }); h.stepPatrol = () => {}; h.ships = []; let slept = new Set(), most = 0; run(h, 1500, () => { const z = [...h.players.values()].filter((q) => q.sleep); most = Math.max(most, z.length); z.forEach((q) => slept.add(q.color)); }); assert.ok(slept.size >= 6, `${slept.size} slept`); assert.ok(most <= 2); assert.ok([...h.players.values()].every((q) => q.rest > 5), 'nobody drops');
});
test('Weapons picks the kind of torpedo for every tube', () => {
  const g = new Game({ rng: seeded(5), calm: true, crew: true }), p = g.addPlayer(1, 'Ana', 4), s = g.sub; g.stepPatrol = () => {}; g.ships = []; g.crew.passive = true; p.station = 'weapons'; assert.equal(s.tb[0].from, 0); const all = () => s.rack[0] + s.rack[1] + s.tubes.filter(Boolean).length + s.tb.filter((T, i) => !s.tubes[i] && (T.step > 2 || (T.step === 2 && T.run))).length, n = all();
  g.input(1, { t: 'act', a: 'kind', tube: 0 }); assert.ok(!s.tubes[0]); for (let i = 0; i < 20 * 120 && !s.tubes[0]; i++) { g.step(0.05); assert.equal(all(), n, 'no torpedo is lost'); } assert.ok(s.tubes[0], 'the crew loads it again'); assert.equal(s.tb[0].from, 1); assert.deepEqual(s.rack, [5, 3].map((v, i) => Math.min(v, [5, 3][i])));
  s.rack = [3, 0]; g.input(1, { t: 'act', a: 'kind', tube: 2 }); assert.ok(s.tubes[2], 'none left: nothing happens');
});
test('the bridge has room before the hatch, and the outside ladder begins there on every boat', () => {
  assert.ok(BRIDGE.hole - SIDE.z > 1); assert.ok(SIDE.z > BRIDGE.z0); for (const k of Object.keys(BOATS)) { useHull(k); assert.ok(sailEnds()[0] < BRIDGE.z0 - 0.4, k); assert.ok(sailX(BRIDGE.z0, 1) > BRIDGE.w + 0.3, k); } useHull('seawolf'); assert.ok(Number.isFinite(wrap(1)));
});
test('nothing lines her up by itself: the players bring her over the hatch, and a pilot alone can do it', () => {
  const g = new Game({ rng: seeded(3), crew: true, calm: true, from: 8 }), p = g.addPlayer(1, 'Ana', 0), M = g.mystic, s = g.sub; g.stepPatrol = () => {}; g.ships = []; g.crew.passive = true; M.fit(true); M.jobs = () => []; const w = M.wreck; Object.assign(s, { x: w.x + 90, z: w.z, depth: 30, want: 30, y: -32, mbt: 1, speed: 0, throttle: 1 });
  assert.ok(M.enter(p, 'pilot')); g.input(1, { t: 'act', a: 'clamps' }); assert.equal(M.k, 'free'); const T = M.seat(w); Object.assign(M, { x: T.x + 1, y: T.y + 1.5, z: T.z + 0.6, h: w.h + 0.3, v: 0, u: 0, vy: 0, tilt: 0, t: 9 });
  const keys = (q) => g.input(1, { t: 'keys', x: 0, y: 0, z: 0, u: 0, w: 0, ...q }); keys({ z: -1 }); run(g, 12); assert.equal(M.k, 'free', 'straight down beside the hatch does not count'); assert.ok(M.tilt < 0.01 && M.want.d > 0.6, 'nobody helps');
  const on = (v, dead) => (v > dead ? 1 : v < -dead ? -1 : 0); for (let i = 0; i < 20 * 120 && M.k === 'free'; i++) { const q = M.want, a = Math.atan2(Math.sin(w.h - M.h), Math.cos(w.h - M.h)), ok = q.d < 0.35 && Math.abs(a) < 0.15 && Math.abs(M.tilt - Math.abs(q.tilt)) < 0.05; keys({ x: on(a - (M.turn || 0) * 0.6, 0.05), y: on(q.z - M.v * 1.2, 0.12), u: on(q.x - M.u * 1.2, 0.12), w: on(Math.abs(q.tilt) - M.tilt, 0.02), z: ok ? -1 : on(1 - q.dy, 0.3) }); g.step(0.05); } assert.equal(M.k, 'wreck');
});
