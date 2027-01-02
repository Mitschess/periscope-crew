// The patrols that are not a convoy, and the enemy submarine.
import { clamp, wrap, fwd, bearingTo, turnToward, swing, nearness, wrap360, groundHeight, WORLD_R, DOORS, PORT } from '../shared/world.js';
import { TRAINING, PHOTO_RANGE, RAFT_RANGE, RAFT_SPEED } from '../shared/missions.js';
import { CLASS, classOf, pickClass } from '../shared/ships.js';
import { Strike, launchArea } from './strike.js';
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Work is out at sea: this far from the home harbour */
export const FAR = 2000, offPort = (g, x, z) => (g.harbour ? Math.hypot(x - PORT.x, z - PORT.z) : 1e9);
/** A place in deep water, near..far metres from the boat, with room to move around it. */
function place(g, near, max, room = 220) {
  const s = g.sub; let x = s.x, z = s.z;
  const home = offPort(g, s.x, s.z) < 700 ? FAR - near : 0; for (let i = 0; i < 900; i++) { const a = g.rng() * 6.283, d = g.rand(near, max) + home + i * 0.5; x = s.x + Math.sin(a) * d; z = s.z + Math.cos(a) * d; if (Math.hypot(x, z) < WORLD_R * 0.9 && offPort(g, x, z) > FAR - i && g.clearWater(x, z, room) && g.clearWater(x, z, room * 0.5)) break; }
  return { x, z };
}
export function vessel(g, type, x, z, h, more) { const id = g.nextId++, cls = more?.cls ?? pickClass(type, g.patrol, id, g.salt, g.foe), T = CLASS[cls], q = { id, type, cls, x, z, h, speed: 0, hp: T.hp, sink: 0, alert: 0, lx: 0, lz: 0, panic: 0, gunT: 4, dropT: 0, pingT: 2, mode: 'escort', zig: 0, ahead: 0, side: 0, list: 0, trim: 0, ...more }; g.ships.push(q); return q; }
/** Guards that walk a ring around a point, starting on the far side of it. */
const guard = (g, c, n, r, swing = 0) => { for (let i = 0; i < n; i++) { const a = bearingTo(c.x, c.z, g.sub.x, g.sub.z) + Math.PI + g.rand(-0.5, 0.5) + (n > 1 ? (i - 0.5) * 2.4 : 0); vessel(g, 'destroyer', c.x + Math.sin(a) * r, c.z - Math.cos(a) * r, a + Math.PI / 2, { ring: { a, r, r0: r, swing } }); } };
export function hunter(g, c) { return vessel(g, 'hunter', c.x, c.z, g.rng() * 6.28, { y: -34, dep: 34, depT: 20, torpT: 20, home: { x: c.x, z: c.z } }); }

export function begin(g, again) {
  const M = g.mission; g.rafts = []; g.shots = [];
  if (M.k === 'strike') { const c = launchArea(g); g.strike = new Strike(g, c.x, c.z); g.convoy = { h: 0, v: 0 }; g.anchor = { ...c }; g.report = null; return; }
  if (M.k === 'mystic') {      // a boat of our own on a level piece of the sea bed, not too deep and not too close to the surface
    let b = null, bad = 1e9; for (let i = 0; i < 60 && bad > 2.5; i++) { const q = place(g, 560, 900, 200), h = g.rng() * 6.283, f = fwd(h), y = [-24, -12, 0, 12, 24].flatMap((z) => [-5, 5].map((x) => groundHeight(q.x - f.x * z - f.z * x, q.z - f.z * z + f.x * x))), lo = Math.min(...y), hi = Math.max(...y), e = hi - lo + Math.max(0, lo + 46) * 2 + Math.max(0, -lo - 92) * 2; if (e < bad) { bad = e; b = { ...q, h }; } }
    g.convoy = { h: 0, v: 0 }; g.anchor = { x: b.x, z: b.z }; g.mystic.lose(b, b.h); g.report = { x: Math.round(b.x), z: Math.round(b.z), h: 0, still: true }; guard(g, b, 1, 700, 60); return;
  }
  const c = place(g, ...(M.k === 'rescue' ? [620, 740, 260] : M.k === 'photo' ? [650, 800, 380] : [600, 760, 260]));
  g.convoy = { h: 0, v: 0 }; g.anchor = { ...c }; g.report = { x: Math.round(c.x + g.rand(-60, 60)), z: Math.round(c.z + g.rand(-60, 60)), h: 0, still: true };
  if (M.k === 'rescue') { for (let i = 0, a = g.rng() * 6.28; i < g.goal - g.killed; i++, a += 2.09) g.rafts.push({ id: g.nextId++, x: c.x + Math.sin(a) * g.rand(60, 130), z: c.z + Math.cos(a) * g.rand(60, 130), k: 0 }); guard(g, c, 1, 520, 130); }
  if (M.k === 'photo') { vessel(g, 'tanker', c.x, c.z, g.rng() * 6.28, { v: 0, prize: true, cls: 'lng' }); guard(g, c, 2, 430); }
  if (M.k === 'hunter') hunter(g, c);
  if (again) g.emit('patrol', { n: g.patrol, k: M.k, goal: g.goal, again: true, weather: g.weather.name });
}

/** From the third patrol on there may be mine fields beside the way. Headquarters knows roughly where. */
export function mines(g) {
  const n = g.patrol, M = g.mission, a = g.anchor; g.mines.clear(); if (g.train || g.noMines || n < 3 || M.big || !a || (n > 3 && g.rng() > 0.7)) return; const keep = [[a, M.k === 'mystic' ? 340 : 220], ...g.rafts.map((q) => [q, 120])], s = { x: g.sub.x, z: g.sub.z };
  for (let i = 0, k = n > 8 ? 2 : 1; i < k; i++) g.mines.beside(s, a, keep); if (g.mines.fields.length) g.log('Mines are reported on the way. See the chart', 'warn');
}

export function step(g, dt) {
  const M = g.mission, s = g.sub; g.strike?.step(dt);
  if (M.k === 'rescue') for (let i = g.rafts.length - 1; i >= 0; i--) {
    const q = g.rafts[i], near = s.depth < 2 && far(q, s) < RAFT_RANGE, ok = near && Math.abs(s.speed) < RAFT_SPEED; q.fast = near && !ok; q.k = clamp(q.k + (ok ? dt / 5 : -dt / 8), 0, 1);
    if (q.k >= 1) { g.rafts.splice(i, 1); g.killed++; g.emit('raft', { left: g.rafts.length }); g.log('Survivors are aboard', 'good'); }
  }
  if (M.k === 'photo' && g.killed < g.goal && !g.ships.some((q) => q.prize && !q.sink)) { g.killed = 0; g.log('That ship was not to be sunk. Headquarters found another one', 'bad'); g.ships = g.ships.filter((q) => q.sink > 0 || q.mode === 'hunt'); begin(g, true); }
  if (M.k === 'hunter' && g.killed < g.goal && !g.ships.some((q) => q.type === 'hunter' && !q.sink)) begin(g, true);
}

/** Every mark through the periscope or the binoculars is also a picture. */
export function photo(g, sh, d, p) {
  if (!sh.prize || g.mission?.k !== 'photo' || g.killed >= g.goal) return;
  if (d > PHOTO_RANGE) return g.emit('deny', { id: p.id, text: `Too far for a good picture: get within ${PHOTO_RANGE} m` });
  const a = wrap(bearingTo(sh.x, sh.z, g.sub.x, g.sub.z) - sh.h); if (g.shots.some((b) => Math.abs(wrap(a - b)) < 0.95)) return g.emit('deny', { id: p.id, text: 'We have that side. Sail around and take another side' });
  g.shots.push(a); g.killed++; g.emit('photo', { id: p.id, left: g.goal - g.killed }); g.log(g.killed < g.goal ? 'Good picture. Now from another side' : 'That is the last picture. Slip away', 'good');
}

/** The enemy submarine: patrols, listens, shoots, and dodges what comes back. */
export function stepHunter(g, sh, d, dt) {
  const s = g.sub, play = g.phase === 'play', T = classOf(sh); let speed = T.speed, turn = 0.1;
  const hear = (s.noise ?? 100) * 2.3 * g.skill * (sh.speed > 4.5 ? 0.6 : 1) * (g.harbour?.safe ? 0 : 1); sh.alert = clamp(sh.alert + (play && d < hear ? 0.16 * (1.2 - d / hear) : -0.02) * dt, 0, 1.3);
  if (sh.alert > 0.5) { const e = 25 + d * 0.1; if (!(sh.fixT > g.time)) { sh.fixT = g.time + 4; sh.lx = s.x + g.rand(-e, e); sh.lz = s.z + g.rand(-e, e); } }
  const torp = g.torps.find((q) => far(q, sh) < 260); let want;
  if (torp) { const b = bearingTo(torp.x, torp.z, sh.x, sh.z); want = b + (wrap(sh.h - b) >= 0 ? 1.2 : -1.2); speed = 7; turn = 0.16; if (!sh.scared) { sh.scared = true; sh.dep = sh.dep > 38 ? 20 : 55; } } else {
    sh.scared = false;
    if (sh.alert > 0.5 && play) { const b = bearingTo(sh.x, sh.z, sh.lx, sh.lz); want = b + 2.5 * nearness(d, 540, 200); sh.torpT -= dt; if (sh.torpT <= 0 && d > 150 && d < 640 && !g.etorps.length) { sh.torpT = g.rand(45, 65) / g.skill; g.launchEnemyTorp(sh); g.battle(true); } } else { sh.turnT = (sh.turnT ?? 0) - dt; if (sh.turnT <= 0) { sh.turnT = g.rand(18, 34); sh.way = Math.hypot(sh.x - sh.home.x, sh.z - sh.home.z) > 230 ? bearingTo(sh.x, sh.z, sh.home.x, sh.home.z) : sh.h + g.rand(-1, 1); } want = d > 1100 ? bearingTo(sh.x, sh.z, s.x, s.z) : sh.way; }
  }
  if ((sh.depT -= dt) <= 0) { sh.depT = g.rand(22, 40); sh.dep = g.rand(20, 58); }
  const f = fwd(sh.h); let top = -200; for (const k of [0, 60, 120]) top = Math.max(top, groundHeight(sh.x + f.x * k, sh.z + f.z * k));
  if (top > -24) { const q = (o) => { const e = fwd(sh.h + o); return groundHeight(sh.x + e.x * 110, sh.z + e.z * 110); }; want = sh.h + (q(0.9) < q(-0.9) ? 1.2 : -1.2); turn = 0.2; speed = Math.min(speed, 3); }
  const y = Math.max(Math.min(-sh.dep, -9), Math.min(-9, top + 13)); sh.y += clamp(y - sh.y, -dt * 1.3, dt * 1.3);
  swing(sh, want, turn, dt, 3); sh.speed += clamp(speed - sh.speed, -dt * 0.5, dt * 0.5); const q = fwd(sh.h); sh.x += q.x * sh.speed * dt; sh.z += q.z * sh.speed * dt;
}

/** A first trip with one thing to learn at a time. The sailors keep their chairs warm but leave the work to you. */
export class Training {
  constructor(g) { this.g = g; this.i = -1; this.t = 0; this.h = 0; }
  enter() {
    const g = this.g, s = g.sub, id = TRAINING[this.i].id; this.t = 0;
    if (id === 'course') this.h = wrap360(Math.round((s.h + 1) * 18 / Math.PI) * Math.PI / 18);
    if (id === 'mark' || id === 'shoot') this.ship();
    if (id === 'load' && s.tubes.every(Boolean)) { s.tubes[0] = 0; Object.assign(s.tb[0], { step: 1, k: 0, water: 1, vent: 0, drain: 0 }); } if (id === 'load') this.had = s.tubes.filter(Boolean).length;
    if (id === 'leak') { g.addHazard('leak', 5); s.water[1] = Math.max(s.water[1], 0.012); }
    if (id === 'battle' && s.battle) g.battle(false);
    if (id === 'decoy') this.shot();
    if (id === 'end') { g.etorps = []; if (s.battle) g.battle(false); }
  }
  ship() { const g = this.g, s = g.sub; if (g.ships.some((q) => !q.sink)) return; const b = s.h + g.pick([-0.35, 0.35]), f = fwd(b); g.convoy = { h: b + 1.4, v: 1.5 }; vessel(g, 'cargo', s.x + f.x * 400, s.z + f.z * 400, b + 1.4, { speed: 1.5, v: 1.5, cls: 'container' }); }
  shot() { const g = this.g, s = g.sub, f = fwd(s.h + 1.5); g.launchEnemyTorp({ x: s.x + f.x * 430, z: s.z + f.z * 430, lx: s.x, lz: s.z }); }
  done() {
    const g = this.g, s = g.sub, by = (st) => { const p = g.at(st); return p && !p.ai; };
    switch (TRAINING[this.i].id) {
      case 'helm': return by('helm'); case 'engine': return s.throttle >= 3; case 'course': return Math.abs(wrap(s.h - this.h)) < 0.08;
      case 'dive': return s.depth > 7.5; case 'scope': return by('periscope') && s.scope > 0.9;
      case 'mark': this.ship(); return [...g.contacts.values()].some((c) => c.src === 'visual');
      case 'shoot': if (!s.tubes.some(Boolean) && !g.torps.length && !g.ships.some((q) => q.sink)) for (let i = 0; i < 4; i++) { s.tubes[i] = 1; Object.assign(s.tb[i], { step: 0, k: 0, run: false }); } this.ship(); return g.ships.some((q) => q.sink > 0);
      case 'load': return s.tubes.filter(Boolean).length > this.had; case 'leak': return !g.hazards.some((h) => h.type === 'leak');
      case 'dry': return s.depth < 2 && s.water.every((w) => w < 0.004); case 'battle': return s.battle;
      case 'decoy': if (!g.etorps.length && !g.decoys.length) this.shot(); return g.decoys.some((q) => !q.knuckle);
      default: return false;
    }
  }
  step(dt) {
    const g = this.g, s = g.sub; if (this.i < 0) { this.i = 0; g.emit('lesson', { i: 0 }); this.enter(); return; } this.t += dt; s.hull = Math.max(45, s.hull); s.oxygen = Math.max(50, s.oxygen); s.battery = Math.max(50, s.battery); s.cm = Math.max(2, s.cm); g.hazards = g.hazards.filter((h) => h.type !== 'fire');
    if (TRAINING[this.i].id === 'end') { if (this.t > 9) { g.train = null; if (g.crew) g.crew.passive = false; for (let i = 0; i < 4; i++) { s.tubes[i] = 1; Object.assign(s.tb[i], { step: 0, k: 0, run: false }); } Object.assign(s, { rack: [4, 4], cm: 6, hull: 100, doors: DOORS.map(() => true) }); g.ships = g.ships.filter((q) => q.sink); g.sunk = g.tons = 0; g.stats = { fired: 0, hits: 0, repairs: 0 }; g.nextPatrol(); } return; }
    if (this.t > 0.8 && this.done()) { this.i++; g.emit('lesson', { i: this.i }); this.enter(); }
  }
}
