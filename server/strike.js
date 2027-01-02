// The launch: an order by radio, a code, an open silo, two keys at the same moment, and what comes after.
import { SUB_REST, WORLD_R, clamp, fwd, bearingTo, groundHeight, wrap } from '../shared/world.js';
import { TARGET, AREA_R, WINDOW, SLOW, RADIO, KEY_TIME, WAVE } from '../shared/strike.js';
import { silo, hull } from '../shared/boats.js';
const FLIGHT = 9.5, UP = 3.4;      // seconds on the curve to the island, and straight up before that

export class Strike {
  /** k: sail (to the area), code (the order is here), arm (code is right), count, fly, hit */
  constructor(g, x, z) { this.g = g; this.k = 'sail'; this.x = x; this.z = z; this.code = Array.from({ length: 4 }, () => 1 + Math.floor(g.rng() * 4)).join(''); this.typed = ''; this.silo = 0; this.keys = { keyA: 0, keyB: 0 }; this.t = 0; this.q = null; this.n = g.stats.big || 0; }
  get steady() { const s = this.g.sub; return s.depth >= WINDOW[0] && s.depth <= WINDOW[1] && Math.abs(s.speed) <= SLOW; }
  get inside() { const s = this.g.sub; return Math.hypot(s.x - this.x, s.z - this.z) < AREA_R; }
  /** Somebody at the missile console types a number */
  type(p, n) {
    const g = this.g; if (this.k !== 'code' || !(n >= 1 && n <= 4)) return; this.typed += n; g.emit('digit', { n: this.typed.length }); if (this.typed.length < 4) return;
    if (this.typed === this.code) { this.k = 'arm'; this.t = 0; g.emit('armed'); g.log('Code accepted. The silo opens between 15 and 35 m', 'good'); } else { g.emit('deny', { id: p.id, text: 'Wrong code. Read the order again' }); } this.typed = '';
  }
  step(dt) {
    const g = this.g, s = g.sub; this.t += dt;
    if (this.k === 'sail' && this.inside && s.depth < RADIO) { this.k = 'code'; this.t = 0; g.emit('order2'); g.log('Launch order received. Code on the slip', 'warn'); }
    if (this.k === 'code' || this.k === 'arm') if (!this.inside && Math.hypot(s.x - this.x, s.z - this.z) > AREA_R * 1.5) { if (!(this.outT > g.time)) { this.outT = g.time + 20; g.log('We left the launch area: turn back', 'warn'); } }
    const open = (this.k === 'arm' && this.steady) || this.k === 'count' || (this.k === 'fly' && this.t < 7), was = this.silo; this.silo = clamp(this.silo + (open ? dt / 7 : -dt / 5), 0, 1);
    if (open && !was) g.emit('silo', { open: true }); if (was < 1 && this.silo >= 1 && this.k === 'arm') { g.emit('silo2'); g.log('Silo open. Both keys, together', 'good'); }
    // the keys spring back when you let go
    const held = { keyA: false, keyB: false }; for (const p of g.players.values()) if (Object.hasOwn(held, p.work) && !p.top && g.atLock(p)) held[p.work] = true;
    for (const k of ['keyA', 'keyB']) { const a = this.keys[k], ok = held[k] && this.k === 'arm' && this.silo >= 1; this.keys[k] = this.k === 'count' || this.k === 'fly' ? 1 : clamp(a + (ok ? dt / KEY_TIME : -dt * 2.5), 0, 1); if (a < 1 && this.keys[k] >= 1) g.emit('key', { k }); }
    if (this.k === 'arm' && this.keys.keyA >= 1 && this.keys.keyB >= 1) { this.k = 'count'; this.t = 0; g.emit('count'); g.log('Both keys are turned. Launching', 'bad'); }
    if (this.k === 'count' && this.t >= 4) this.fire();
    if (this.k === 'fly') this.fly(dt);
    if (this.k === 'hit') { const d = Math.hypot(s.x - TARGET.x, s.z - TARGET.z); if (!this.felt && this.t * WAVE >= d) { this.felt = true; const up = clamp(1 - s.depth / 14, 0, 1); g.emit('shock', { k: 0.35 + up * 0.65 }); if (up > 0.3) g.damageSub(16 * up, 'Broken by the shock wave'); } }
  }
  fire() {
    const g = this.g, s = g.sub, p = silo(this.n % 2), f = fwd(s.h); this.k = 'fly'; this.t = 0; g.stats.big = (g.stats.big || 0) + 1;
    this.q = { x: s.x - f.z * p.x - f.x * p.z, z: s.z + f.x * p.x - f.z * p.z, y: s.y + 2, vy: 9, h: bearingTo(s.x, s.z, TARGET.x, TARGET.z), p: Math.PI / 2, air: 0, u: 0 };
    g.emit('bigshot', { tube: this.n % 2 }); g.log('The missile is away', 'bad');
  }
  fly(dt) {
    const g = this.g, q = this.q; if (!q) return;
    if (!q.air) { q.vy = Math.min(17, q.vy + dt * 6); q.y += q.vy * dt; if (q.y >= 7) { q.air = 0.001; q.vy = 12; g.emit('ignite3', { x: q.x, z: q.z, y: q.y }); this.witness(); } return; }
    q.air += dt; if (q.air < UP) { q.vy += dt * (q.air < 0.35 ? -6 : 19); q.y += q.vy * dt; return; }
    if (!q.a) { const gy = Math.max(2, groundHeight(TARGET.x, TARGET.z)), run = q.vy * FLIGHT / 3; q.a = [q.x, q.y, q.z]; q.b = [q.x, q.y + run, q.z]; q.d = [TARGET.x, gy, TARGET.z]; q.c = [TARGET.x - (TARGET.x - q.x) * 0.12, gy + 430, TARGET.z - (TARGET.z - q.z) * 0.12]; }
    q.u = Math.min(1, q.u + dt / FLIGHT); const u = q.u, v = 1 - u, at = (i) => v * v * v * q.a[i] + 3 * v * v * u * q.b[i] + 3 * v * u * u * q.c[i] + u * u * u * q.d[i], d = [0, 1, 2].map((i) => v * v * (q.b[i] - q.a[i]) + 2 * v * u * (q.c[i] - q.b[i]) + u * u * (q.d[i] - q.c[i]));
    q.x = at(0); q.y = at(1); q.z = at(2); q.p = Math.atan2(d[1], Math.hypot(d[0], d[2]));
    if (u >= 1) { this.q = null; this.k = 'hit'; this.t = 0; g.killed = g.goal; g.stats.hits++; g.emit('nuke', { x: TARGET.x, z: TARGET.z }); g.log('Target destroyed', 'good'); }
  }
  /** Everybody for miles has seen that. */
  witness() {
    const g = this.g, s = g.sub; for (let i = 0; i < (g.humans.length > 1 ? 2 : 1); i++) for (let t = 0; t < 60; t++) { const a = g.rng() * 6.283, d = g.rand(1120, 1380), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (Math.hypot(x, z) > WORLD_R || !g.clearWater(x, z, 90) || Math.hypot(x - TARGET.x, z - TARGET.z) < 420) continue; const q = g.newShip('destroyer', x, z, bearingTo(x, z, s.x, s.z)); g.alertShip(q, 0.5, 260); break; }
  }
  view() { const r = (v, k = 100) => Math.round(v * k) / k, q = this.q; return { k: this.k, x: r(this.x, 1), z: r(this.z, 1), code: this.k === 'sail' ? '' : this.code, typed: this.typed.length, silo: r(this.silo, 1000), n: this.n % 2, a: r(this.keys.keyA), b: r(this.keys.keyB), ok: this.steady ? 1 : 0, t: r(this.t), q: q && { x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), p: r(q.p, 1000), on: q.air > 0.35 ? 1 : 0 } }; }
}
/** A place for the launch: deep water, far from home, the island in sight. */
export function launchArea(g) {
  let best = null; for (let i = 0; i < 1500; i++) { const a = g.rng() * 6.283, d = g.rand(820, 1050), x = TARGET.x + Math.sin(a) * d, z = TARGET.z + Math.cos(a) * d; if (Math.hypot(x, z) > WORLD_R * 0.88 || g.fromPort(x, z) < 2000 || !g.clearWater(x, z, AREA_R) || !g.clearWater(x, z, AREA_R * 0.5) || groundHeight(x, z) > -58) continue; best = { x, z }; break; }
  return best ?? { x: TARGET.x + 640, z: TARGET.z + 640 };
}
