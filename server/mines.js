// Mines: round ones on a chain, laid in fields. The chart shows where a field was reported; single mines show after a ping or when they are very close.
// They go off when something touches them, and a moment after steel passes close by. Any other explosion near them sets them off as well.
import { clamp, fwd, groundHeight, PORT } from '../shared/world.js';
const r1 = (v) => Math.round(v * 10) / 10, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** touch: distance from the hull that sets a mine off at once, near: the iron of the hull wakes it, ping: how far a ping finds them, eye: found without one, show: how far away they are drawn */
export const TOUCH = 2.2, NEAR = 10, PING = 430, EYE = 60, SHOW = 260, FUSE = 1.1;
/** How far a point is from the line a-b */
const beside = (p, a, b) => { const x = b.x - a.x, z = b.z - a.z, t = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1), 0, 1); return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t); };
export class Mines {
  /** hull(): { x, z, y, h, bow, stern, half }, the ship they can hurt. struck(mine, distance, along): what an explosion does to it */
  constructor(g, hull, struck) { Object.assign(this, { g, hull, struck }); this.clear(); }
  clear() { this.fields = []; this.list = []; this.said = new Set(); this.nearT = 0; }
  /** One field of n mines round a place. lo and hi: how deep they hang */
  lay(x, z, r, n, lo, hi) {
    const g = this.g, f = { x: Math.round(x + g.rand(-20, 20)), z: Math.round(z + g.rand(-20, 20)), r: Math.round(r + 30) }; let made = 0;
    for (let i = 0; i < n * 14 && made < n; i++) { const a = g.rng() * 6.283, d = Math.sqrt(g.rng()) * r, q = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }, bed = groundHeight(q.x, q.z), y = -(lo + Math.pow(g.rng(), 1.5) * (hi - lo)); if (bed > y - 6 || this.list.some((m) => far(m, q) < 26)) continue; this.list.push({ id: g.nextId++, ...q, y, bed, t: -1, seen: false }); made++; }
    if (made) this.fields.push(f); return made;
  }
  /** A field beside the way from a to b: in deep water, not on the way itself, away from harbours and from the places in keep */
  beside(a, b, keep, { r = [75, 110], n = [14, 20], lo = 5, hi = 52, side = [150, 300], from = 380 } = {}) {
    const g = this.g, L = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
    for (let i = 0; i < 50; i++) { const t = g.rand(0.35, 0.8) * L, s = g.rand(...side) * (g.rng() < 0.5 ? -1 : 1), R = g.rand(...r), p = { x: a.x + u.x * t - u.z * s, z: a.z + u.z * t + u.x * s }; if (far(p, a) < from + R || far(p, PORT) < 600 || keep.some(([q, d]) => far(q, p) < d + R) || this.fields.some((f) => far(f, p) < f.r + R + 120)) continue; let ok = true; for (let c = 0; c < 6.28 && ok; c += 0.785) for (const k of [0, 0.6, 1]) if (groundHeight(p.x + Math.sin(c) * R * k, p.z + Math.cos(c) * R * k) > -26) { ok = false; break; } if (ok && this.lay(p.x, p.z, R, Math.round(g.rand(...n)), lo, hi)) return p; }
    return null;
  }
  /** Is this place shut for a careful helmsman? Outside a field all of it is; inside only the water round each mine */
  shut(x, z) { if (!this.fields.length) return false; const s = this.hull(), inside = this.fields.some((f) => far(f, s) < f.r + 25); return inside ? this.list.some((m) => Math.hypot(m.x - x, m.z - z) < 24) : this.fields.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 55); }
  close(room = 190) { const s = this.hull(); return this.fields.some((f) => far(f, s) < f.r + room) && this.list.length > 0; }
  ping() { const s = this.hull(); let n = 0; for (const m of this.list) if (!m.seen && far(m, s) < PING) { m.seen = true; n++; } if (n) this.g.log(`Echoes from ${n} mine${n > 1 ? 's' : ''}. They are on the chart`, 'warn'); return n; }
  /** Something exploded here */
  blast(x, y, z, reach = 17) { for (const m of this.list) if (m.t < 0 && Math.hypot(m.x - x, m.y - y, m.z - z) < reach) m.t = 0.12 + this.g.rng() * 0.25; }
  /** Does this point run into a mine? */
  hit(x, y, z, r = 3) { const m = this.list.find((q) => Math.hypot(q.x - x, q.y - y, q.z - z) < r); if (m) m.t = 0; return !!m; }
  /** Place along the hull and distance from it */
  gap(m, s) { const f = fwd(s.h), dx = m.x - s.x, dz = m.z - s.z, along = clamp(dx * f.x + dz * f.z, -s.stern, s.bow), y = s.tall ? Math.max(0, Math.abs(m.y - s.y) - s.tall) : m.y - s.y, side = Math.hypot(dx - f.x * along, dz - f.z * along); return [s.tall ? Math.hypot(Math.max(0, side - s.half), y) : Math.max(0, Math.hypot(side, y) - s.half), along]; }
  step(dt) {
    if (!this.list.length) return; const g = this.g, s = this.hull(); this.nearT -= dt;
    for (const f of this.fields) if (!this.said.has(f) && far(f, s) < f.r + 230) { this.said.add(f); g.log('Mine field ahead. It is marked on the chart: steer round it', 'warn'); g.emit('mine', { k: 'field' }); }
    for (const m of this.list) {
      if (far(m, s) < s.bow + 80) { const [d, along] = this.gap(m, s); if (d < EYE && !m.seen) { m.seen = true; if (this.nearT <= 0) { this.nearT = 9; g.log('Mine close by! Slow, and away from it', 'bad'); g.emit('mine', { k: 'near' }); } } if (m.t < 0 && !this.deaf) { if (d < TOUCH) m.t = 0; else if (d < NEAR && Math.abs(s.speed) > 0.4) { m.t = FUSE; g.emit('mine', { k: 'click', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); } } if (m.t >= 0) { m.d = d; m.along = along; } else continue; }
      if (m.t >= 0 && (m.t -= dt) <= 0) m.gone = true;
    }
    const gone = this.list.filter((m) => m.gone); if (!gone.length) return; this.list = this.list.filter((m) => !m.gone);
    for (const m of gone) { g.emit('boom', { kind: 'mine', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); this.blast(m.x, m.y, m.z, 24); const [d, along] = this.gap(m, s); this.struck(m, d, along); } if (!this.list.length) this.fields = [];
  }
  snap() { const s = this.hull(); return { f: this.fields, l: this.list.filter((m) => m.seen || far(m, s) < SHOW).map((m) => ({ id: m.id, x: r1(m.x), y: r1(m.y), z: r1(m.z), b: r1(m.bed), s: m.seen ? 1 : 0, t: m.t >= 0 ? 1 : 0 })) }; }
}
