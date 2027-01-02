import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/sim.js';
import { fwd, groundHeight } from '../shared/world.js';
import { CLASSES } from '../shared/ships.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const run = (g, sec, each) => { for (let i = 0; i < sec * 30; i++) { g.step(1 / 30); if (each?.(i)) break; } };
/** One ship ahead of a boat in deep water, and the plot knows where she is */
const range = (seed, o = {}, d = 420) => {
  const g = new Game({ rng: seeded(seed), calm: true }); g.addPlayer(1, 'Ana'); g.stepPatrol = () => {}; g.noWhales = true; Object.assign(g.sub, { depth: 12, want: 12, mbt: 1, h: 0.4, x: -500, z: -850, speed: 2, throttle: 2 }); if (g.harbour) { g.harbour.k = 'sea'; g.harbour.armed = false; }
  const q = g.ships[0], f = fwd(0.4); Object.assign(q, { type: 'cargo', cls: 'container', hp: 100, sink: 0, x: -500 + f.x * d, z: -850 + f.z * d, h: 1.9, speed: 3, alert: 0, ...o }); g.ships = [q]; g.stepShips = () => { const e = fwd(q.h); q.x += e.x * q.speed / 30; q.z += e.z * q.speed / 30; };
  const plot = () => g.contacts.set(q.id, { id: q.id, type: q.type, cls: q.cls, x: q.x, z: q.z, vx: fwd(q.h).x * q.speed, vz: fwd(q.h).z * q.speed, q: 1, src: 'ping' }); plot(); const now = g.stepTorps; g.stepTorps = (dt) => { plot(); now.call(g, dt); }; return { g, q, s: g.sub, plot };
};
test('the sea of these tests is deep enough', () => { const f = fwd(0.4); for (let d = 0; d < 700; d += 20) assert.ok(groundHeight(-500 + f.x * d, -850 + f.z * d) < -20); });
test('left tubes hold torpedoes on a wire, right tubes the ones that find their own way', () => {
  const { g, q } = range(1); for (let i = 0; i < 4; i++) g.shoot(i, q.id, 0); const v = g.snapshot().torps; assert.deepEqual(v.map((t) => t.k), [0, 1, 0, 1]); assert.deepEqual(v.map((t) => t.w), [1, 0, 1, 0]);
});
test('over the wire the plot follows a ship that turns away', () => {
  let hit = 0; for (let k = 1; k <= 8; k++) { const { g, q } = range(k); g.shoot(0, q.id, 0); run(g, 50, (i) => { if (i === 240) q.h += 1.9; return q.sink; }); hit += q.sink > 0; } assert.ok(hit >= 7, `${hit} of 8`);
});
test('the wire breaks in a hard turn and in a steep dive, not in a gentle one, and then the torpedo runs straight', () => {
  const pull = (turn, vy) => { const { g, q, s } = range(3, {}, 600); g.shoot(0, q.id, 0); let at = 0; const t = g.torps[0]; for (let i = 0; i < 360 && !at; i++) { s.turn = turn; s.vy = vy; g.pullWire(t, 1 / 30); if (!t.wire) at = i / 30; } return { at, g, t, q }; };
  assert.equal(pull(0.05, 0.5).at, 0); const a = pull(0.13, 0), b = pull(0, -3.4); assert.ok(a.at > 1.5 && a.at < 6, `turn ${a.at}`); assert.ok(b.at > 1.5 && b.at < 7, `dive ${b.at}`);
  const { g, t, q } = a; assert.ok(g.events.some((e) => e.e === 'wirecut' && e.tube === 0)); run(g, 3); const h = t.h; q.x += 300; run(g, 4); assert.ok(Math.abs(t.h - h) < 0.02, 'nobody steers it now');
});
test('a real full rudder turn at speed breaks it too', () => {
  const { g, q, s } = range(4, {}, 600); Object.assign(s, { speed: 7, throttle: 4 }); g.shoot(0, q.id, 0); const p = g.players.get(1); p.station = 'helm'; g.input(1, { t: 'keys', x: 1, y: 0 }); run(g, 12, () => !g.torps[0]?.wire); assert.ok(g.events.some((e) => e.e === 'wirecut') || (g.torps[0] && !g.torps[0].wire));
});
test('the operator steers a torpedo on the wire and can send it to another ship', () => {
  const { g, q } = range(5, {}, 600); g.shoot(0, 0, 0); const t = g.torps[0], p = g.players.get(1); p.station = 'weapons'; run(g, 3); const h = t.h; g.input(1, { t: 'act', a: 'wire', tube: 0, off: 0.4 }); run(g, 3); assert.ok(Math.abs(t.h - h - 0.4) < 0.05, `${h} ${t.h}`);
  g.input(1, { t: 'act', a: 'wire', tube: 0, off: 0, target: q.id }); run(g, 40, () => q.sink); assert.ok(q.sink > 0);
});
test('fire and forget finds its ship, but a warship can fool it with a decoy, and only it', () => {
  const play = (tube, o) => { let hit = 0, lures = 0; for (let k = 1; k <= 20; k++) { const { g, q } = range(k * 7, o); g.shoot(tube, q.id, 0); run(g, 32, () => { lures = Math.max(lures, g.lures.length); return q.hp < 100; }); hit += q.hp < 100; } return { hit, lures }; };
  const man = { type: 'destroyer', cls: 'burke', hp: 100, mode: 'hunt', alert: 1 }, a = play(1, {}), b = play(1, man), c = play(0, man);
  assert.ok(a.hit >= 18, `merchant ${a.hit}`); assert.equal(a.lures, 0, 'merchants have no decoys'); assert.ok(b.lures > 0); assert.ok(b.hit < a.hit && b.hit >= 5, `warship ${b.hit}`); assert.equal(c.lures, 0, 'nothing to fool on a wire'); assert.ok(c.hit >= 18, `wire ${c.hit}`);
});
test('warships shoot at a missile with their gatling guns and sometimes bring it down', () => {
  const play = (o) => { let hit = 0, shot = 0, fire = 0; for (let k = 1; k <= 24; k++) { const { g, q, s } = range(k * 5, o, 520); s.missiles = 4; g.stepCells(0.1); s.lid[0] = 1; s.lidTo[0] = 1; g.launchMissile(g.players.get(1), q.id, 0); assert.equal(g.missiles.length, 1); let f = 0; run(g, 20, () => { if (g.snapshot().ships[0].gun) f++; return !g.missiles.length; }); fire += f > 0; const E = g.events.map((e) => e.e === 'boom' ? e.kind : e.e); hit += E.includes('missile'); shot += E.includes('shot'); assert.equal(E.includes('missile') && E.includes('shot'), false); } return { hit, shot, fire }; };
  const a = play({ type: 'destroyer', cls: 'kirov', hp: 260, mode: 'hunt' }), b = play({}); assert.equal(a.fire, 24); assert.ok(a.shot >= 9 && a.shot <= 21, `shot ${a.shot}`); assert.equal(a.hit + a.shot, 24); assert.deepEqual(b, { hit: 24, shot: 0, fire: 0 });
  assert.ok(CLASSES.filter((c) => c.guns).every((c) => c.type === 'destroyer' && c.guns[0] > 0 && c.guns[0] < 1));
});

test('a blast close by rattles the boat; several of them open a seam', () => {
  const { g } = range(40, {}, 900); g.etorps = []; g.calm = false; const n = g.hazards.length, s = g.sub, ev = []; const emit = g.emit.bind(g); g.emit = (k, d) => { ev.push([k, d]); emit(k, d); };
  g.rattle(s.x + 400, s.y, s.z); assert.equal(ev.length, 0);                        // far away: nothing
  g.rattle(s.x + 45, s.y, s.z); assert.ok(ev.some(([k, d]) => k === 'near' && d.v > 0.3 && d.v < 0.72)); assert.equal(g.hazards.length, n);
  for (let i = 0; i < 4; i++) g.rattle(s.x + 45, s.y, s.z); assert.ok(g.hazards.some((h) => h.type === 'leak'));
});

test('a torpedo on its wire goes up and down by hand', () => {
  const { g } = range(5, {}, 600); g.shoot(0, 0, 0); const t = g.torps[0], p = g.players.get(1); p.station = 'weapons'; run(g, 2);
  g.input(1, { t: 'act', a: 'wire', tube: 0, deep: 30 }); run(g, 8); assert.ok(Math.abs(t.y + 30) < 1, `at ${t.y}`); assert.equal(t.off, 0);
  g.input(1, { t: 'act', a: 'wire', tube: 0, deep: 10 }); run(g, 6); assert.ok(Math.abs(t.y + 10) < 1, `at ${t.y}`);
});
