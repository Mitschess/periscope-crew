// The small rescue submarine, and the boat that lies on the sea bed.
import { clamp, wrap, wrap360, fwd, bearingTo, turnToward, groundHeight } from '../shared/world.js';
import { MYSTIC as M, TRUNK, LOST, MINI, cradle, covers, hatchOf, seenFrom, spot } from '../shared/mystic.js';
import { hull, topAt, halfAt, sailEnds } from '../shared/boats.js';
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), SEATS = ['pilot', 'mate'], HUGO = 6, VERA = 7, go = (v, to, d) => v + clamp(to - v, -d, d);

export class Mystic {
  /** k: deck (on the clamps), free, wreck (sits on the hatch of the lost boat). wet: water in the skirt, hatch: 0 shut .. 1 open, men: aboard the Mystic */
  constructor(g) { this.g = g; Object.assign(this, { on: false, keep: false, k: 'deck', x: 0, y: 0, z: 0, h: 0, v: 0, u: 0, vy: 0, tilt: 0, wet: 1, pump: 0, hatch: 0, lid: 0, men: 0, t: 0, wait: 0, still: 0 }); this.wreck = null; this.home(); }
  home() { const s = this.g.sub, c = cradle(), q = spot({ x: s.x, y: s.y, z: s.z, h: s.h, tilt: 0 }, c.x, c.y, c.z); Object.assign(this, q, { h: s.h, v: 0, u: 0, vy: 0, tilt: 0 }); }
  at(seat) { return this.g.at(seat); }
  get out() { return this.on && this.k !== 'deck'; }
  get left() { return this.wreck?.men ?? 0; }
  fit(on) { this.on = on; this.k = 'deck'; this.men = 0; this.hatch = this.lid = this.pump = 0; this.wet = 1; if (!on) for (const q of SEATS) { const p = this.at(q); if (p) this.leave(p, true); } this.home(); }

  // ---------- the two seats ----------
  /** Up the ladder and into a seat: the pilot's first, then the mate's */
  enter(p, want) {
    const g = this.g, no = (text) => { Object.assign(p, { x: TRUNK.x, y: 0, z: 22.3 }); g.emit('deny', { id: p.id, text }); return false; }; if (!this.on) return no('There is nothing on top of this hatch'); if (this.k !== 'deck') return no('The Mystic is out. Nobody can go up there now');
    const free = (s) => { const q = this.at(s); return !q || (q.ai && !p.ai); }, seat = (want ? [want] : SEATS).find(free); if (!seat) return no('Both seats in the Mystic are taken');
    const was = this.at(seat); if (was) { const o = seat === 'pilot' ? 'mate' : 'pilot'; if (!this.at(o)) was.station = o; else this.leave(was, true); }
    Object.assign(p, { station: seat, seat: null, lad: null, lt: 0, top: false, deck: false, input: {}, x: TRUNK.x, y: 0, z: 22.3, work: null }); g.emit('boarded', { id: p.id, seat }); return true;
  }
  leave(p, force) { if (this.out && !force) { this.g.emit('deny', { id: p.id, text: 'We are in the open sea. Bring her back onto the deck first' }); return false; } Object.assign(p, { station: null, input: {}, job: null, x: p.color === VERA ? 0.35 : -0.35, y: 0, z: 22.1 }); return true; }
  /** A player takes over from the sailor of the computer who sits in here, wherever the Mystic is */
  swap(p, man) { const g = this.g, st = man.station, old = p.color; if (p.lad || p.swim || p.down > 0 || p.swapT > g.time) return; if (SEATS.includes(p.station)) { const t = p.station; p.station = man.station; man.station = t; p.swapT = g.time + 0.8; return; } g.harbour?.drop(p); g.players.delete(man.id); const c = man.color; g.spawnPlayer(p); Object.assign(p, { color: c, station: st, x: TRUNK.x, y: 0, z: 22.3, swapT: g.time + 0.8 }); g.crew.add(old); for (const h of g.players.values()) if (h.ai && !SEATS.includes(h.station)) h.job = null; g.crew.t = 0; g.emit('swap', { id: p.id, color: c, old }); g.log(`${p.name} takes over in the Mystic`, 'good'); }
  act(p, a) {
    const g = this.g, no = (text) => g.emit('deny', { id: p.id, text });
    if (a === 'clamps') {
      if (this.k === 'free') return no('Set her down on a hatch first'); if (this.k === 'wreck') { if (this.hatch > 0 || this.lid) return no('Shut the hatch first'); if (this.wet < 1) return no('The sea holds us down: flood the skirt first'); return this.lift(); }
      if (g.harbour && g.harbour.k !== 'sea') return no('Not in the harbour'); if (g.sub.depth < 6) return no('The boat has to dive first: 6 m or deeper'); if (Math.abs(g.sub.speed) > 1.3) return no('The boat is too fast: stop her first'); if (this.men) return no('Let the men climb down first');
      this.k = 'free'; this.t = 0; this.vy = 0.6; g.emit('undock', { id: p.id }); return g.log('Clamps open. The Mystic is free', 'good');
    }
    if (a === 'pump') { if (this.k !== 'wreck') return no(this.k === 'deck' ? 'The skirt is dry and locked' : 'First set the skirt down on a hatch'); if (this.hatch > 0 || this.lid) return no('Shut the hatch first'); this.pump = this.pump ? -this.pump : this.wet > 0.5 ? 1 : -1; return g.emit('skirt', { dry: this.pump > 0 }); }
    if (a === 'hatch') { if (this.k !== 'wreck') return no('There is no hatch under us'); if (this.wet > 0) return no('There is water in the skirt. Pump it dry first'); this.lid = 1 - this.lid; return g.emit('minihatch', { open: !!this.lid }); }
  }
  lift() { this.k = 'free'; this.t = 0; this.vy = 0.5; this.pump = 0; this.g.emit('undock', { wreck: 1 }); }

  // ---------- the lost boat ----------
  lose(c, h) { const g = this.g, L = LOST[g.side]; let y = -999; for (const z of [-20, 0, 20]) { const f = fwd(h); y = Math.max(y, groundHeight(c.x - f.x * z, c.z - f.z * z)); } this.wreck = { side: g.side, x: c.x, z: c.z, y: y + L.r, h, tilt: (g.rng() < 0.5 ? -1 : 1) * g.rand(0.15, 0.26), men: M.men, air: M.air, seen: false }; }
  /** One after the other up through the hatch, and down the ladder into our own boat */
  climb(dt) {
    const g = this.g, w = this.wreck; if (this.k === 'wreck' && this.hatch >= 1 && w.men && this.men < M.cap) { if ((this.wait -= dt) <= 0) { this.wait = M.step; w.men--; this.men++; g.emit('aboard', { n: this.men, left: w.men }); if (!w.men || this.men === M.cap) g.log(w.men ? `${this.men} men aboard. We are full` : 'That is the last of them', 'good'); } return; }
    if (this.k === 'deck' && this.men) { if ((this.wait -= dt) <= 0) { this.wait = M.step * 0.8; this.men--; if (g.mission?.k === 'mystic') g.killed++; g.emit('saved', { n: g.killed, left: this.men }); if (!this.men) g.log(this.left ? `${g.killed} men are safe. ${this.left} still wait down there` : 'Everybody is safe aboard', 'good'); } return; }
    this.wait = 0.6;
  }

  // ---------- moving ----------
  step(dt) {
    const g = this.g, s = g.sub, w = this.wreck; if (w) { const d = far(w, s); if (d < 420 && !w.seen) { w.seen = true; g.emit('wreck', { d: Math.round(d) }); g.log(`Knocking on the hull: the ${LOST[w.side].name} is ${Math.round(d / 10) * 10} m away`, 'good'); } if (w.men && w.seen && this.k !== 'wreck') { const was = w.air; w.air = Math.max(0, w.air - dt); for (const q of [300, 120, 45]) if (was > q && w.air <= q) g.log(`Air in the lost boat for ${q > 60 ? `${q / 60} minutes` : `${q} seconds`}`, 'bad'); if (!w.air) this.late(); } }
    if (!this.on) return; if (g.harbour && g.harbour.k !== 'sea' && this.out) this.fit(true);
    this.crew(dt); this.t += dt; if (this.pump) { this.wet = clamp(this.wet - this.pump * dt / M.pump, 0, 1); if (this.wet === (this.pump > 0 ? 0 : 1)) { g.emit('skirted', { dry: this.pump > 0 }); this.pump = 0; } } const was = this.hatch; this.hatch = clamp(this.hatch + (this.lid ? dt : -dt) / M.lid, 0, 1); if (was !== this.hatch && !(this.hatch % 1)) g.emit('clunk'); this.climb(dt);
    if (this.k === 'deck') return this.home(); if (this.k === 'wreck') { const q = this.seat(w); Object.assign(this, { x: q.x, y: q.y, z: q.z, v: 0, u: 0, vy: 0 }); return; }
    const P = this.at('pilot'), A = this.at('mate'), i = P?.ai || !P ? null : P.input, j = A?.ai || !A ? null : A.input, to = P?.ai ? this.auto() : { v: (i?.y || 0) * ((i?.y || 0) > 0 ? M.v : 1.3), turn: (i?.x || 0) * M.turn, vy: (i?.z || 0) * M.up, u: 0 };
    // hands on the sticks: nothing lines her up by itself. A pilot without a friend beside them has the side thrusters and the tilt too
    if (j || i) { const u = j ? j.x : i.u || 0, lean = j ? j.y || 0 : i.w || 0; if (!P?.ai || (this.want && this.want.d < 7)) to.u = u * M.side; to.tilt = clamp(this.tilt + lean * 0.16 * dt, 0, 0.42); } else to.tilt = go(this.tilt, this.want ? Math.abs(this.want.tilt) : 0, dt * 0.05);
    this.v = go(this.v, to.v, dt * 0.9); this.u = go(this.u, to.u, dt * 0.7); this.vy = go(this.vy, to.vy, dt * 0.8); this.turn = go(this.turn || 0, to.turn, dt * 0.7); this.tilt = to.tilt; this.h = wrap360(this.h + this.turn * dt);
    const f = fwd(this.h); this.x += (f.x * this.v - f.z * this.u) * dt; this.z += (f.z * this.v + f.x * this.u) * dt; this.y += this.vy * dt; this.touch(dt); this.y = Math.min(this.y, -3); this.aim(); this.dock(dt);
  }
  /** The place of her middle line when she sits on the hatch of w */
  seat(w) { const L = LOST[w.side]; return spot(w, 0, L.y + M.skirt + M.r, L.z); }
  /** Everything about the nearest hatch: x right, z ahead, dy over it, d: distance across */
  aim() {
    const s = this.g.sub, w = this.wreck, c = cradle(), H = spot({ x: s.x, y: s.y, z: s.z, h: s.h, tilt: 0 }, c.x, c.y, c.z), W = w && this.seat(w), at = (T, k, tilt, h) => { const q = seenFrom(this, T.x, T.y, T.z); return { k, T, h, x: q.x, z: -q.z, dy: -q.y, d: Math.hypot(q.x, q.z), tilt }; };
    const a = at(H, 'home', 0, s.h), b = W && at(W, 'wreck', w.tilt, w.h); this.want = b && (b.d < a.d && w.men || (w.men && !this.men && b.d < 400 && a.d > 9)) ? b : a; return this.want;
  }
  /** The rubber lip of the skirt has to sit on the ring of the hatch: right over it, along the hull, level with it and slow. Only the people at the sticks bring her there */
  dock(dt) {
    const q = this.want, g = this.g; if (this.t < 4 || q.d > M.near || q.dy > 0.5 || q.dy < -0.5) { this.still = 0; if (this.t > 4 && q.d < 2.6 && q.dy < 0.35 && q.dy > -1 && !(this.nagT > g.time)) { this.nagT = g.time + 5; const far = (v, a, b) => (Math.abs(v) > 0.25 ? `${Math.abs(v).toFixed(1)} m ${v > 0 ? a : b}` : ''), text = `Beside the hatch. It is ${[far(q.x, 'to the right', 'to the left'), far(q.z, 'ahead', 'behind')].filter(Boolean).join(', ')}`; for (const s of SEATS) { const p = this.at(s); if (p && !p.ai) g.emit('deny', { id: p.id, text }); } } return; } const off = Math.abs(this.tilt - Math.abs(q.tilt)), turn = Math.abs(wrap(q.h - this.h)), side = Math.min(turn, Math.PI - turn);
    const why = Math.hypot(this.v, this.u) > 0.75 ? 'Too fast for the hatch' : off > M.tilt ? 'The tilt is wrong: the mate has to match the hatch' : (q.k === 'home' ? turn : side) > 0.24 ? 'Turn her along the hull' : ''; if (why) { this.still = 0; if (!(this.nagT > g.time)) { this.nagT = g.time + 4; for (const s of SEATS) { const p = this.at(s); if (p && !p.ai) g.emit('deny', { id: p.id, text: why }); } } return; }
    if ((this.still += dt) < 0.5) return; this.still = 0; if (q.k === 'home') { this.k = 'deck'; this.home(); this.wet = 1; g.emit('docked', { home: 1 }); g.log(this.men ? `The Mystic is back with ${this.men} men` : 'The Mystic is back on deck', 'good'); } else { this.k = 'wreck'; this.h = turn > Math.PI / 2 ? wrap360(q.h + Math.PI) : q.h; this.tilt = Math.abs(q.tilt); this.wet = 1; this.pump = 0; g.emit('docked', { wreck: 1 }); g.log('We sit on the hatch. Pump the skirt dry', 'good'); }
  }
  /** Mud, the lost boat and our own hull push her away */
  touch() {
    const g = this.g, s = g.sub, w = this.wreck; let bump = 0; for (const a of [-4.4, 0, 4.4]) { const f = fwd(this.h), y = groundHeight(this.x + f.x * a, this.z + f.z * a) + M.r + 0.5; if (this.y < y) { bump = Math.max(bump, Math.abs(this.v) + Math.max(0, -this.vy)); this.y = y; this.vy = Math.max(0, this.vy); this.v *= 0.97; } }
    const off = (q, B, z0, z1, R) => { for (const a of [-3.8, 0, 3.8]) { const f = fwd(this.h), p = seenFrom(q, this.x + f.x * a, this.y, this.z + f.z * a), t = p.z < z0 ? z0 : p.z > z1 ? z1 : p.z, r = R(t, p.y), d = Math.hypot(p.x, p.y, p.z - t), m = r + M.r + M.skirt * clamp(p.y / (d || 1), 0, 1) - 0.06; if (d < m && d > 0.01) { const k = (m - d) / d, n = spot({ ...q, tilt: 0 }, p.x * (1 + k), p.y * (1 + k), t + (p.z - t) * (1 + k)); bump = Math.max(bump, Math.hypot(this.v, this.vy)); this.x = n.x - f.x * a; this.y = n.y; this.z = n.z - f.z * a; this.v *= 0.985; if (p.y > 0) this.vy = Math.max(0, this.vy); } } };
    off({ x: s.x, y: s.y + hull.cy, z: s.z, h: s.h }, hull, -hull.bow + 5, hull.stern - 8, (z, y) => (y > 0 ? topAt(0, z) - hull.cy : halfAt(hull.cy, z))); if (w) { const L = LOST[w.side]; off(w, null, -24, 24, () => L.y); }
    { const p = seenFrom(s, this.x, this.y, this.z), [z0, z1] = sailEnds(), y = 8.9, wide = 2.1 + M.r; if (this.k === 'free' && p.y - M.r - M.skirt < y && p.y > hull.cy && p.z > z0 - 4.5 && p.z < z1 + 4.5 && Math.abs(p.x) < wide) { const n = z1 + 4.5 - p.z < wide - Math.abs(p.x) ? spot({ ...s, tilt: 0 }, p.x, p.y, z1 + 4.5) : spot({ ...s, tilt: 0 }, (Math.sign(p.x) || 1) * wide, p.y, p.z); bump = Math.max(bump, Math.hypot(this.v, this.u)); this.x = n.x; this.z = n.z; this.v *= 0.9; } }      // the sail
    if (bump > 0.9 && !(this.bumpT > g.time)) { this.bumpT = g.time + 1.5; g.emit('minibump', { v: clamp(bump / 3, 0.2, 1) }); }
  }

  // ---------- the computer ----------
  /** The pilot of the computer: over the hatch first, high enough, then straight down */
  auto() {
    const s = this.g.sub, home = this.men >= M.cap || !this.left || (this.men && this.wreck.air < 60), c = cradle(), T = home ? spot({ x: s.x, y: s.y, z: s.z, h: s.h, tilt: 0 }, c.x, c.y, c.z) : this.seat(this.wreck), h0 = home ? s.h : this.wreck.h, d = far(this, T), b = bearingTo(this.x, this.z, T.x, T.z), f = fwd(this.h);
    const near = d < 7, face = near ? (home || Math.abs(wrap(h0 - this.h)) < 1.57 ? h0 : h0 + Math.PI) : b; let floor = -999; for (const k of [0, 10, 20, 30]) floor = Math.max(floor, groundHeight(this.x + fwd(b).x * k, this.z + fwd(b).z * k)); const own = seenFrom(s, this.x, this.y, this.z), over = !home && Math.abs(own.x) < hull.half + 4 && own.z > -hull.bow - 7 && own.z < hull.stern + 7; const set = d < 0.5 && Math.abs(wrap(face - this.h)) < 0.2, y = set ? T.y - 0.15 : over ? s.y + Math.max(c.y + 5, 12) : Math.max(T.y + (home && d > 14 ? 9 : 4.5), floor + 7), low = this.y < T.y + 3 && !set && d < 30 && d > 1.2, sp = low || (over && own.y < 11.1) ? 0 : Math.min(M.v, d * 0.34), w = { x: Math.sin(b) * sp, z: -Math.cos(b) * sp }, ahead = w.x * f.x + w.z * f.z;
    return { v: near ? ahead : Math.max(0, ahead), u: near ? clamp(-w.x * f.z + w.z * f.x, -M.side, M.side) : 0, turn: clamp(wrap(face - this.h) * 1.1, -M.turn, M.turn), vy: clamp((y - this.y) * 0.6, set && this.y < T.y + 2.5 ? -0.35 : -M.up, M.up) };
  }
  /** What the sailors of the computer press in their seats */
  crew(dt) {
    const g = this.g, P = this.at('pilot'), A = this.at('mate'), any = [P, A].find((p) => p?.ai); if (!any) return; const alone = [P, A].every((p) => !p || p.ai); if ((this.press = (this.press ?? 0) - dt) > 0) return; this.press = 0.5;
    if (this.k === 'deck') { if (P?.ai && A && this.left && !this.men && Math.abs(g.sub.speed) < 0.6 && g.sub.depth > 8 && far(g.sub, this.wreck) < 300 && g.harbour?.k !== 'in') { this.ready = (this.ready || 0) + 0.5; if (this.ready > (alone ? 2 : 5)) { this.ready = 0; this.act(P, 'clamps'); } } else this.ready = 0; return; }
    if (this.k !== 'wreck' || (!A?.ai && !alone)) return; const full = !this.left || this.men >= M.cap;
    if (!full) { if (this.wet >= 1 && !this.pump) this.act(any, 'pump'); else if (this.wet <= 0 && !this.lid) this.act(any, 'hatch'); } else if (this.lid) this.act(any, 'hatch'); else if (this.hatch <= 0) { if (this.wet <= 0 && !this.pump) this.act(any, 'pump'); else if (this.wet >= 1 && P?.ai) this.lift(); }
  }
  /** Which sailor of the computer has to sit in which seat now. Called by the crew when it shares out the work */
  jobs(hands) {
    if (!this.on) return []; const g = this.g, s = g.sub, man = SEATS.map((q) => this.at(q)), human = man.some((p) => p && !p.ai), here = this.left && !this.men && far(s, this.wreck) < 230 && Math.abs(s.speed) < 0.8 && s.depth > 8 && !(g.hunted > 0) && !g.etorps.length && (!g.harbour || g.harbour.k === 'sea');
    if (here && !human && !this.out) { this.pause = (this.pause ?? (g.humans.length ? 75 : 2)) - 0.3; if (g.humans.length && !this.said) { this.said = true; g.emit('mini', {}); g.log('We are close enough. Two people into the Mystic: ladder at the end of missile control', 'good'); } } else if (!this.out && !here) this.pause = undefined;
    if (!this.out && !human && !(here && this.pause <= 0) && !(this.men && man.some(Boolean))) return []; if (!this.out && human && g.harbour && g.harbour.k !== 'sea') return [];
    return SEATS.flatMap((q, i) => (man[i] && !man[i].ai ? [] : [{ k: 'mystic', st: q, who: man[i] ?? null }]));
  }
  late() { const g = this.g, w = this.wreck; w.men = 0; if (g.killed + this.men >= M.men / 2) { g.goal = g.killed + this.men; g.log('The others ran out of air. We bring home the men we have', 'bad'); } else g.lose(`The crew of the ${LOST[w.side].name} ran out of air`); }
  view() {
    const r = (v, k = 100) => Math.round(v * k) / k, w = this.wreck, q = this.want, T = w && LOST[w.side]; return { on: this.on ? 1 : 0, keep: this.keep ? 1 : 0, k: this.k, x: r(this.x), y: r(this.y), z: r(this.z), h: r(this.h, 10000), v: r(this.v), u: r(this.u), vy: r(this.vy), tilt: r(this.tilt, 1000), turned: this.k === 'wreck' && w && Math.abs(wrap(w.h - this.h)) > 1.57 ? 1 : 0, wet: r(this.wet), pump: this.pump, hatch: r(this.hatch), lid: this.lid, men: this.men,
      to: this.k === 'free' && q ? { k: q.k, x: r(q.x), z: r(q.z), dy: r(q.dy), tilt: r(q.tilt, 1000), h: r(q.h, 1000) } : null, wreck: w ? { k: T.k, side: w.side, name: T.name, x: r(w.x), y: r(w.y), z: r(w.z), h: r(w.h, 1000), tilt: r(w.tilt, 1000), men: w.men, air: Math.round(w.air), seen: w.seen ? 1 : 0 } : null };
  }
}
export { covers, MINI };
