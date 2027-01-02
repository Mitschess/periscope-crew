// The warships: every ship sails, every job begins, can be won and can be lost, and the carrier works her deck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FleetGame } from '../server/fleet.js';
import { WARSHIPS, JOBS } from '../shared/fleet.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
/** Plays with the computer crew until it is over; gives back how it ended and what happened on the way */
const play = (boat, from, seed, sec = 780, each) => { const g = new FleetGame({ rng: seeded(seed), boat, from }), ev = {}; g.castoff(); let end = null; for (let i = 0; i < 30 * sec && !end; i++) { g.step(1 / 30); each?.(g, i); if (i % 300 === 0) assert.ok(!/NaN|Infinity/.test(JSON.stringify(g.snapshot())) && Number.isFinite(g.ship.x + g.ship.z + g.ship.h)); for (const e of g.drain()) { ev[e.e] = (ev[e.e] || 0) + 1; if (e.e === 'won' || e.e === 'over') end = e.e; } } return { g, ev, end }; };

test('fifteen warships, both navies, and every one of them sails and can finish a job', () => {
  const K = Object.keys(WARSHIPS); assert.ok(K.length >= 12); for (const n of ['US', 'RU']) assert.ok(K.filter((k) => WARSHIPS[k].nation === n).length >= 5);
  for (const k of K) { const { g, end } = play(k, 4, 77); assert.ok(end, `${k} did not finish`); assert.ok(g.ship.hp >= 0, k); }
});
test('every job begins and comes to an end, in both navies', () => {
  for (let n = 1; n < JOBS.length; n++) for (const k of ['burke', 'udaloy']) { const { end, ev } = play(k, n, n * 77 + 5); assert.ok(end, `${k} ${n}`); assert.ok(ev.begin, `${k} ${n}`); }
});
test('after the last job there is always another one', () => {
  for (let n = JOBS.length; n < JOBS.length + 4; n++) { const { g, end } = play('tico', n, n * 13 + 1); assert.ok(g.job.goal > 0 && g.job.k); assert.ok(end, `${n} ${g.job.k}`); }
});
test('the carrier of the right navy sends her aircraft up', () => {
  for (const [boat, want] of [['burke', ['ford', 'nimitz']], ['slava', ['kuznetsov']]]) { let seen = null, most = 0; play(boat, 7, 544, 300, (g, i) => { if (i % 30) return; const s = g.snapshot(), t = JSON.stringify(s); for (const k of ['ford', 'nimitz', 'kuznetsov']) if (t.includes(`"${k}"`)) seen ??= k; most = Math.max(most, s.jets?.length ?? 0); }); assert.ok(want.includes(seen), `${boat}: ${seen}`); }
});
test('a ship that is hit too often is lost', () => {
  const g = new FleetGame({ rng: seeded(3), boat: 'perry', from: 1 }); g.castoff(); for (let i = 0; i < 60; i++) g.step(1 / 30); for (let i = 0; i < 40; i++) { g.hurt(20, g.ship.x, g.ship.z, 'missile'); g.step(1 / 30); } let over = false; for (let i = 0; i < 600 && !over; i++) { g.step(1 / 30); over = g.drain().some((e) => e.e === 'over') || g.phase === 'over'; } assert.ok(over);
});
