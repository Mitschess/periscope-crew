// The home harbour: loading, walking on deck and quay, sailing, coming home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { ride, toBridge } from './help/climb.js';
import { PORT, groundHeight, HULL, SUB_REST, DECK_Y } from '../shared/world.js';
import { HATCH, HOLD, LEVERS, STACK, GANGWAY, QUAY_Y, FULL, SIDE, collideDeck, footing, fromPort, toPort, craneAt, mastAt, mouth, CANS, ROADS } from '../shared/harbour.js';
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const boat = (o = {}) => { const g = new Game({ rng: seeded(3), calm: true, home: true, ...o }); g.addPlayer(1, 'Ana', 0); return g; };
const run = (g, sec, until) => { for (let i = 0; i < sec * 20; i++) { g.step(0.05); if (until?.()) return true; } return !until; };
/** Walk over deck and quay like the game does: small steps, sliding along edges. */
const walk = (g, p, ...path) => { for (const [x, z] of path) for (let i = 0; i < 900 && Math.hypot(p.x - x, p.z - z) > 0.12; i++) { const d = Math.hypot(x - p.x, z - p.z), k = Math.min(0.15, d) / d; g.input(p.id, { t: 'move', x: p.x + (x - p.x) * k, z: p.z + (z - p.z) * k, y: 9, yaw: 0, pitch: 0, mv: 1 }); } };

test('the berth is deep enough, the quay is dry and both frames agree', () => {
  for (const k of [-HULL.bow, 0, 20, HULL.stern]) for (const x of [-60, -20, 0, 4]) { const w = fromPort(x, k); assert.ok(groundHeight(w.x, w.z) < SUB_REST - HULL.r - 2, `${x},${k} is ${groundHeight(w.x, w.z)}`); }
  for (const [x, z] of [[14, 0], [20, -40], [22, 55], [40, 0]]) { const w = fromPort(x, z), y = groundHeight(w.x, w.z); assert.ok(y > 0.5 && y < 2.6, `quay ground ${y}`); }
  const [a, b] = toPort(...Object.values(fromPort(7, -13))); assert.ok(Math.abs(a - 7) < 1e-6 && Math.abs(b + 13) < 1e-6); assert.ok(Math.abs(QUAY_Y - DECK_Y) < 0.5);
});

test('a game starts alongside; the crane and the dock hands load her without help', () => {
  const g = boat(), s = g.sub; assert.equal(g.harbour.k, 'moored'); assert.equal(g.reserve, 6); run(g, 75, () => g.harbour.ready);
  assert.ok(g.harbour.ready); assert.equal(g.reserve, FULL); assert.equal(s.cm, 6); assert.ok(s.missiles >= 4); assert.ok(Math.hypot(s.x - PORT.x, s.z - PORT.z) < 0.01); assert.ok(run(g, 5, () => g.harbour.hatch === 0), 'the hatch shuts when all is below');
});

test('a player climbs out, works the crane, carries a crate and goes below through the hatch', () => {
  const g = boat(), p = g.players.get(1), h = g.harbour; p.x = 1.2; p.z = 0.95; assert.ok(toBridge(g, 1)); assert.ok(p.top && !p.deck); g.input(1, { t: 'climb', to: 'deck' }); ride(g, 1, false); assert.ok(p.deck);
  walk(g, p, [SIDE.x, 5.2], [1.6, 7.2], [9.4, 7.2], [9.6, LEVERS.z], [LEVERS.x - 0.9, LEVERS.z]); assert.ok(Math.hypot(p.x - LEVERS.x, p.z - LEVERS.z) < 1.2, `at the levers: ${p.x},${p.z}`); assert.ok(Math.abs(p.y - QUAY_Y) < 1.3);
  run(g, 6, () => h.hatch >= 1); g.input(1, { t: 'work', k: 'crane' }); const r = g.reserve, t = g.time; run(g, 20, () => g.reserve > r + 1); assert.ok(g.time - t < 11.5, `two torpedoes in ${g.time - t}`); g.input(1, { t: 'work', k: null });
  const n = h.boxes.length; walk(g, p, [9.6, 0], [9.6, 12], [11.2, 15.5]); g.input(1, { t: 'dock', a: 'grab' }); assert.ok(p.box, 'has a crate'); assert.equal(h.boxes.length, n - 1);
  walk(g, p, [9.4, 7.2], [1.7, 7.2], [1.2, 9]); g.input(1, { t: 'dock', a: 'stow' }); assert.equal(p.box, null);
  walk(g, p, [1.8, 5], [1.8, -7.5], [0.9, -11.9]); assert.ok(run(g, 20, () => h.hatch >= 1 && !h.below && h.crane < 0.4)); g.input(1, { t: 'climb', to: 'hatch' }); assert.equal(p.lad, 'hatch'); ride(g, 1, false); assert.ok(!p.top && !p.deck); assert.ok(p.z < -12, 'in the torpedo room');
  h.touched = h.open = true; assert.ok(run(g, 30, () => h.hatch >= 1 && !h.below && h.crane < 0.2)); g.input(1, { t: 'climb', to: 'hatch' }); assert.equal(p.lad, 'hatch'); ride(g, 1, true); assert.ok(p.top && p.deck, 'and out again');
});

test('a torpedo from the hatch goes by hoist and tray into the rack, one at a time', () => {
  const g = boat(), s = g.sub, h = g.harbour; assert.ok(run(g, 40, () => h.haul)); const { a, n } = h.haul; assert.equal(n, s.rack[a] - 1); assert.ok(h.below, 'the ladder is not free'); assert.ok(g.trayBusy(a));
  s.tubes[a] = 0; Object.assign(s.tb[a], { step: 2, k: 0, run: false, wet: 0 }); assert.match(g.loadBlock(a), /tray is busy/); assert.ok(run(g, 7, () => !h.haul)); assert.equal(g.loadBlock(a), null);
  s.tb[a].run = true; s.tb[a].from = a; run(g, 2); const was = [...s.rack]; assert.ok(run(g, 12, () => h.haul) ); assert.equal(h.haul.a === a && s.tb[a].step < 4 && s.tb[a].run, false, 'never two on one tray'); assert.equal(s.rack[0] + s.rack[1], was[0] + was[1] + 1);
});

test('nobody walks into the sea, the hatch or the sail', () => {
  assert.equal(footing(3.5, 0, false, 0), null); assert.equal(footing(0, 0, true, 0), null); assert.equal(footing(HATCH.x, HATCH.z, true, 1), null); assert.notEqual(footing(HATCH.x, HATCH.z, true, 0), null); assert.equal(footing(4, 7.2, false, 0), null); assert.notEqual(footing(4, (GANGWAY.z0 + GANGWAY.z1) / 2, true, 0), null);
  const [x, z] = collideDeck(9, 3, 1.9, 3, false, 0); assert.ok(x < 2.1 && z === 3);
});

test('ahead at the helm lets go the lines, calls everybody below and brings her clear', () => {
  const g = boat(), p = g.players.get(1), s = g.sub; g.addPlayer(2, 'Budi', 1); Object.assign(p, { top: true, deck: true, x: 9, z: 5 }); run(g, 4); const b = g.players.get(2); b.x = -0.9; b.z = -7.1; g.input(2, { t: 'use', s: 'helm' }); g.input(2, { t: 'act', a: 'up' });
  g.step(0.05); assert.equal(g.harbour.k, 'off'); assert.ok(!p.deck && !p.top); assert.ok(run(g, 30, () => g.harbour.k === 'sea')); assert.equal(g.harbour.hatch, 0); assert.ok(s.hull === 100 && groundHeight(s.x, s.z) < -12); run(g, 20); assert.equal(g.harbour.k, 'sea', 'the tugs do not take her straight back');
});

test('tugs bring a slow boat in from any side, and not a diving or a fast one', () => {
  for (const [x, z, h] of [[-150, 30, 0], [-120, -80, 2], [-140, 70, 4.4]]) { const g = boat(), s = g.sub; g.ships = []; g.harbour.k = 'sea'; const w = fromPort(x, z); Object.assign(s, { x: w.x, z: w.z, h, hull: 40, rack: [0, 0] }); s.depth = 9; s.want = 9; s.mbt = 1; run(g, 1); assert.equal(g.harbour.k, 'sea'); s.depth = 0; s.want = 0; s.mbt = 0; s.speed = 2; run(g, 1); assert.equal(g.harbour.k, 'in'); assert.ok(run(g, 30, () => g.harbour.k === 'moored')); assert.ok(s.hull >= 40); run(g, 130, () => g.harbour.ready); assert.equal(g.reserve, FULL); assert.ok(s.hull > 99); }
});

test('computer crew alone loads, sails, and comes home when told to', () => {
  const g = new Game({ rng: seeded(11), calm: true, crew: true, home: true }); assert.ok(run(g, 120, () => g.harbour.k === 'sea'), 'sailed'); g.ships = []; g.rafts = []; run(g, 40); g.crew.cmd = 'home'; assert.ok(run(g, 400, () => g.harbour.k === 'moored'), `came home: ${g.harbour.far.toFixed(0)} m off, depth ${g.sub.depth}`); assert.ok(g.sub.hull > 60);
});

test('after the seventh patrol the war goes on: the own boat waits in the harbour, and a new job follows', () => {
  const g = new Game({ rng: seeded(12), calm: true, crew: true, home: true, boat: 'akula' }); run(g, 120, () => g.harbour.k === 'sea'); g.patrol = 7; g.setBoat('typhoon'); g.goal = 1; g.killed = 1; g.calmT = 1; g.ships = []; run(g, 3); assert.ok(g.harbour.call > 900); assert.equal(g.phase, 'play'); assert.ok(run(g, 700, () => { g.ships = []; return g.patrol === 8; }), `home: ${g.harbour.far.toFixed(0)} m`); assert.equal(g.boat, 'akula'); assert.ok(g.mission.name && g.goal > 0); new Game({ calm: true });
});

test('the crane swings from the lorry to the hatch and back', () => {
  const a = craneAt(0), b = craneAt(0.6), c = craneAt(1); assert.ok(Math.abs(a.a - c.a) < 1e-9 && Math.abs(a.a - b.a) > 1); assert.ok(craneAt(0.76).y < -2 && a.full && !c.full); assert.ok(ROADS.x < PORT.x);
});

test('the missile crane fills the upright tubes one by one, each through its own open lid', () => {
  const g = new Game({ rng: seeded(3), calm: true, home: true }); g.addPlayer(1, 'Ana', 0); g.step(0.05); const h = g.harbour, s = g.sub, had = s.missiles, max = had + h.rockets; assert.equal(h.rockets, 2); let bad = 0, opened = 0;
  for (let i = 0; i < 60 / 0.05 && (h.rockets || h.mast); i++) { g.step(0.05); const C = mastAt(h.mast, h.tube, h.can); if (C.full && h.mast && C.y + QUAY_Y < mouth(h.tube).y - 0.05 && s.lid[h.tube] < 1) bad++; if (s.lid[h.tube] === 1) opened++; if (h.over(h.tube) && h.mast > 0.5 && h.mast < 0.7) { const was = s.lidTo[h.tube]; g.openCell(g.players.get(1), h.tube); assert.equal(s.lidTo[h.tube], was, 'nobody shuts the lid on it'); } }
  assert.equal(bad, 0, 'nothing goes through a shut lid'); assert.ok(opened > 20); assert.equal(s.missiles, max); assert.equal(s.cell.reduce((a, b) => a + b), max); run(g, 5); assert.ok(s.lid.every((v) => v === 0), 'all shut again');
  const a = mastAt(0, 0, 0), b = mastAt(0.6, 0, 0); assert.ok(Math.abs(a.x - CANS.x) < 1e-9 && Math.hypot(b.x - mouth(0).x, b.z - mouth(0).z) < 1e-9);
});
test('leaving while the missile crane works: nothing is lost and she does not sail with an open tube', () => {
  for (const c of [0.3, 0.6]) { const g = new Game({ rng: seeded(3), calm: true, home: true }); g.addPlayer(1, 'Ana', 0); const h = g.harbour, s = g.sub; assert.ok(run(g, 40, () => h.mast > c)); const had = s.missiles; h.castOff(); assert.ok(run(g, 20, () => h.k === 'out')); assert.ok(s.lid.every((v) => v === 0)); assert.equal(s.missiles, had + (c > 0.5 ? 1 : 0)); assert.equal(s.cell.reduce((a, b) => a + b), s.missiles); run(g, 12); assert.equal(h.mast, 0); }
});
