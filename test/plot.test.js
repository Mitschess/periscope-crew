// The weapons plot: ships keep a calm place on the screen although every sonar fix is a little off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { steady } from '../public/js/plot.js';
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
/** A ship at 5 m/s, fixed by sonar every 2.4 s with up to 32 m error, drawn ten times a second. */
function watch(sec = 120) {
  const M = { time: 0, at: new Map(), far: 900 }, r = seeded(7), ship = { x: 500, z: -300 }, c = { id: 1, src: 'sonar', vx: 5, vz: 0, x: 500, z: -300 }; let raw = 0, shown = 0, off = 0, scales = new Set(), next = 2.4;
  for (let i = 1; i <= sec * 10; i++) {
    const t = i / 10, old = { ...c }, was = M.at.get(1) && { ...M.at.get(1) }; ship.x += 0.5; c.x += 0.5;
    if (t >= next) { next += 2.4; c.x = ship.x + (r() - 0.5) * 64; c.z = ship.z + (r() - 0.5) * 64; }
    steady({ time: t, sub: { x: 0, z: 0 }, contacts: [{ ...c }] }, 1, M); const m = M.at.get(1); raw = Math.max(raw, Math.hypot(c.x - old.x, c.z - old.z)); if (was) shown = Math.max(shown, Math.hypot(m.x - was.x, m.z - was.z)); off = Math.max(off, Math.hypot(m.x - ship.x, m.z - ship.z)); scales.add(M.far);
  }
  return { raw, shown, off, scales: scales.size };
}
test('ships on the weapons plot glide, they do not jump', () => {
  const q = watch(); assert.ok(q.raw > 20, 'the fixes themselves jump: ' + q.raw); assert.ok(q.shown < 2, 'biggest step drawn: ' + q.shown); assert.ok(q.off < 32, 'still close to the real ship: ' + q.off); assert.ok(q.scales <= 2, 'the range changes rarely');
});
test('the range of the plot moves in steps and the target stays on it', () => {
  const M = { time: 0, at: new Map(), far: 900 }; let t = 0, changes = 0, was = 900;
  for (let d = 1400; d > 100; d -= 1) { steady({ time: t += 0.2, sub: { x: 0, z: 0 }, contacts: [{ id: 1, src: 'visual', vx: 0, vz: 1, x: 0, z: -d }] }, 1, M); assert.ok(d < M.far, `${d} m fits in ${M.far}`); if (M.far !== was) { changes++; was = M.far; } }
  assert.ok(changes <= 4, 'one change for each step from 1400 m to 100 m: ' + changes); steady({ time: 0, sub: { x: 0, z: 0 }, contacts: [] }, 0, M); assert.equal(M.far, 900); assert.equal(M.at.size, 0);
});
