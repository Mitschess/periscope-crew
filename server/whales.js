// Whales: they live where the sea is deep, sing, come up to breathe and go down again. Nobody hunts them.
import { clamp, fwd, bearingTo, turnToward, wrap360, groundHeight, WORLD_R } from '../shared/world.js';
import { WHALES } from '../shared/sounds.js';
import { offPort } from './missions.js';
const DEEP = -72, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const deep = (x, z) => groundHeight(x, z) < DEEP && [0, 1.57, 3.14, 4.71].every((a) => groundHeight(x + Math.sin(a) * 90, z + Math.cos(a) * 90) < -48);

/** Three whales on the way to the work and around it. Those that are still near stay. */
export function fill(g) {
  const s = g.sub, r = g.report || g.anchor || s; g.whales = g.whales.filter((w) => far(w, s) < 1000); const kinds = WHALES.filter((k) => !g.whales.some((w) => w.kind === k));
  for (const kind of kinds) for (let i = 0; i < 80; i++) {
    const u = g.rand(0.25, 0.9), a = g.rng() * 6.28, d = g.rand(120, 480), x = s.x + (r.x - s.x) * u + Math.sin(a) * d, z = s.z + (r.z - s.z) * u + Math.cos(a) * d; if (Math.hypot(x, z) > WORLD_R * 0.92 || !deep(x, z) || offPort(g, x, z) < 420) continue;
    const h = g.rng() * 6.28, y = g.rand(-45, -25); g.whales.push({ id: g.nextId++, type: 'whale', kind, x, z, y, h, way: h, pitch: 0, speed: 1.6, dep: -y, next: g.rand(15, 60), up: 0, blows: 0, turnT: g.rand(8, 20) }); break;
  }
}
export function step(g, dt) {
  const s = g.sub; for (const w of g.whales) {
    if ((w.turnT -= dt) <= 0) { w.turnT = g.rand(10, 26); w.way = w.h + g.rand(-0.9, 0.9); }
    const f = fwd(w.h); if (groundHeight(w.x + f.x * 120, w.z + f.z * 120) > -50 || Math.hypot(w.x + f.x * 120, w.z + f.z * 120) > WORLD_R) { let best = w.h, low = 1e9; for (let o = 0.5; o < 6.2; o += 0.5) { const q = fwd(w.h + o), x = w.x + q.x * 150, z = w.z + q.z * 150, y = groundHeight(x, z) + Math.min(o, 6.28 - o) * 6 + (Math.hypot(x, z) > WORLD_R ? 200 : 0); if (y < low) { low = y; best = w.h + o; } } w.way = best; }
    const d = far(w, s), shy = d < 60 || (d < 160 && s.ping > 4.5); if (shy) w.way = bearingTo(s.x, s.z, w.x, w.z);
    // down for a minute, then up for a few breaths
    if ((w.next -= dt) <= 0) { if (w.up) { w.up = 0; w.next = g.rand(45, 85); w.dep = w.kind === 'sperm' ? g.rand(50, 75) : g.rand(22, 48); } else { w.up = 1; w.blows = 0; w.next = 34; w.dep = 1.1; } }
    if (w.up && w.y > -1.9 && (w.blowT = (w.blowT ?? 0) - dt) <= 0) { w.blowT = g.rand(6.5, 9); w.blows++; const q = fwd(w.h); g.emit('blow2', { x: Math.round((w.x + q.x * 4.5) * 10) / 10, z: Math.round((w.z + q.z * 4.5) * 10) / 10, k: w.kind }); }
    const y = Math.max(-w.dep, groundHeight(w.x, w.z) + 12), vy = clamp((y - w.y) * 0.25, -1.3, 1.1); w.vy = (w.vy ?? 0) + clamp(vy - (w.vy ?? 0), -dt * 0.5, dt * 0.5); w.y = Math.min(-0.9, w.y + w.vy * dt);
    w.speed += clamp((shy ? 4 : w.up ? 1.5 : 2) - w.speed, -dt * 0.4, dt * 0.6); w.h = wrap360(turnToward(w.h, w.way, (shy ? 0.25 : 0.1) * dt)); w.pitch += clamp(Math.atan2(w.vy, w.speed) - w.pitch, -dt * 0.3, dt * 0.3); const q = fwd(w.h); w.x += q.x * w.speed * dt; w.z += q.z * w.speed * dt;
  }
}
