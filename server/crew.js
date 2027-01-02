// Sailors worked by the computer. They walk, man the consoles, load, repair and follow the captain's plan.
// They only press the same buttons a player can, by way of game.input().
import * as Masts from './masts.js';
import { needsAir, snorkel } from './air.js';
import { hull } from '../shared/boats.js';
import { clearLine, seaBearing } from './seaway.js';
import { clamp, wrap, fwd, bearingTo, bottomAt, moored, collideInside, roomAt, DOORS, STATIONS, SEATS, SPOTS, TUBES, WORLD_R, PERISCOPE_LIMIT, PERISCOPE_DEPTH, FIRE_LIMIT, MISSILE_DEPTH, WAY_SPEEDS } from '../shared/world.js';
import { CREW_INFO } from '../shared/crew.js';
import { classOf } from '../shared/ships.js';
import { ROADS, fromPort, toPort } from '../shared/harbour.js';
import { AREA_R, STAND } from '../shared/strike.js';
import { beds } from './watch.js';

const [CAPTAIN, PILOT, CHIEF, SONAR, WEAPONS, ENGINEER, TORPEDO, FIRE] = [0, 1, 2, 3, 4, 5, 6, 7];
const POST = { [PILOT]: 'helm', [CHIEF]: 'ballast', [SONAR]: 'sonar', [WEAPONS]: 'weapons', [FIRE]: 'missile' };
const LANE = [0, 0.5, 0, 0, 0];                       // free way through each room
const CONN = { x: 0, z: -6.1, yaw: 0 }, TUBE_ROOM = { x: 0, z: -15.2, yaw: 0 }, MANEUVERING = { x: 0.3, z: 15.5, yaw: Math.PI + 0.35 };
export const ORDERS = {
  auto: 'Carry on, use your own judgement', scope: 'Go to periscope depth', deep: 'Go deep and quiet', surface: 'Surface the boat', attack: 'Close in and attack', way: 'Follow the route on the chart', stop: 'All stop', home: 'Head for the harbour',
};

/** The bottom for somebody who plans ahead: room for the stern to swing past the piers */
const keel = (x, z) => (moored(x, z, 40) ? 3 : bottomAt(x, z));
export class Crew {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.cmd = 'auto'; this.hold = false; this.plan = { k: 'search', h: 0, depth: PERISCOPE_DEPTH, thr: 3, target: 0 }; this.t = 0; this.shots = new Map(); this.left = {}; this.quiet = 0; this.cmT = 0; this.steerT = 0; this.sweep = 0; this.scopeT = 0; this.wantM = null; }
  get hands() { return [...this.g.players.values()].filter((p) => p.ai); }
  who(color) { return this.hands.find((p) => p.color === color); }

  /** Everybody who is not a player, at their post. */
  fill() {
    const used = new Set([...this.g.players.values()].map((p) => p.color));
    for (let c = 0; c < CREW_INFO.length; c++) if (!used.has(c)) this.add(c);
  }
  add(color) {
    const g = this.g, p = { id: -1 - color, name: CREW_INFO[color].name, color, ai: true }; g.spawnPlayer(p); g.players.set(p.id, p);
    const st = POST[color]; if (st && !g.at(st) && !g.sitting(st)) { p.x = SEATS[st].out[0]; p.z = SEATS[st].out[1]; g.useStation(p, st); } else { const q = color === ENGINEER ? MANEUVERING : color === TORPEDO ? TUBE_ROOM : CONN; Object.assign(p, { x: q.x, z: q.z, yaw: q.yaw }); } return p;
  }
  /** A player wants this console: the sailor gets up at once. */
  yield(p) { const k = p.station || p.seat, q = SEATS[k]; if (k === 'pilot' || k === 'mate') { this.g.mystic.leave(p); return; } p.sleep = false; p.station = p.seat = null; p.input = {}; p.job = null; if (q) { p.x = q.out[0]; p.z = q.out[1]; } else if (k === 'periscope') { p.x = 0.55; p.z = -1.7; } }

  // ---------- one step ----------
  step(dt) {
    const g = this.g; this.t -= dt; this.cmT -= dt; g.auto = null;
    for (const p of g.players.values()) if (!p.ai && p.station) this.left[p.station] = g.time;
    if (g.phase !== 'play') return;
    if (this.t <= 0) { this.t = 0.3; if (!this.passive) this.think(); this.assign(); }
    for (const p of this.hands) { if (p.down > 0) { p.job = null; continue; } this.act(p, dt); }
    { const s = g.sub, can = s.depth > 1.5 && s.depth < PERISCOPE_DEPTH + 1, b = g.at('ballast'), calm = !(g.hunted > 0) && !g.ships.some((q) => q.type === 'destroyer' && !q.sink && Math.hypot(q.x - s.x, q.z - s.z) < 420); if ((!b || b.ai) && !this.passive) { if (!s.snort && can && calm && s.oxygen < (this.plan.k === 'air' ? 88 : 70)) snorkel(g, null, true); else if (s.snort && (s.oxygen > 97 || !calm)) snorkel(g, null, false); } if (this.plan.k !== 'air') this.pipeT = g.time; }
    const chief = g.at('ballast'); if (!this.passive && !g.at('helm') && chief?.ai) { g.auto = { x: this.rudder() }; this.speed(dt); }   // the copilot can steer too
  }

  // ---------- the captain decides ----------
  threat() {
    const s = this.g.sub; let best = null, bd = 1e9;
    for (const q of this.g.etorps) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < bd && d < 800) { bd = d; best = q; } } return best && { q: best, d: bd };
  }
  think() {
    const g = this.g, s = g.sub, P = this.plan, was = P.k, flood = s.water.reduce((a, b) => a + b, 0) / 4, leaks = g.hazards.filter((h) => h.type === 'leak').length, th = this.threat();
    const near = (t) => g.ships.filter((q) => !q.sink && (q.type === 'destroyer') === t).map((q) => ({ q, d: Math.hypot(q.x - s.x, q.z - s.z) })).sort((a, b) => a.d - b.d), dd = near(true)[0], known = [...g.contacts.values()].filter((c) => c.type !== 'destroyer' && c.type !== 'whale' && !g.whales.some((w) => w.id === c.id) && !g.ships.some((q) => q.id === c.id && q.prize)).map((c) => ({ c, d: Math.hypot(c.x - s.x, c.z - s.z) })).sort((a, b) => a.d - b.d);
    P.silent = false; P.target = 0;
    if (g.conn.on) { Object.assign(P, { k: 'conn', h: g.conn.h, depth: s.want, thr: s.throttle, silent: s.silent }); return; }      // the captain steers: everybody only does his own job
    const away = (x, z, off = 0) => wrap(bearingTo(x, z, s.x, s.z) + off);
    if (g.harbour && g.harbour.k !== 'sea') {                                     // in the hands of the harbour: sail when she is loaded and nobody is outside
      const h = g.harbour, out = [...g.players.values()].some((p) => p.deck || p.top), go = h.k === 'moored' && h.t > 6 && (['attack', 'way', 'scope', 'deep'].includes(this.cmd) || (h.ready && this.cmd === 'auto' && !out)); Object.assign(P, { k: 'port', h: s.h, depth: 0, thr: go ? 3 : 1 }); if (this.cmd === 'home' && h.k === 'moored') this.cmd = 'auto'; if (P.k !== was) g.emit('plan', { k: P.k }); return;
    }
    if (th && this.cmd !== 'surface') {                                            // a torpedo is coming: run across its path, change depth
      const b = bearingTo(th.q.x, th.q.z, s.x, s.z), side = wrap(s.h - b) >= 0 ? 1 : -1; Object.assign(P, { k: 'evade', h: b + side * 1.15, thr: 5, depth: s.depth > 45 ? 25 : 70 });
    } else if (this.cmd === 'surface' || flood > 0.42 || (flood > 0.05 && !leaks && !g.hunted)) Object.assign(P, { k: flood > 0.05 ? 'pump' : 'surface', depth: 0, thr: 2, h: dd ? away(dd.q.x, dd.q.z) : s.h });
    else if (needsAir(this, dd)) Object.assign(P, { k: 'air', depth: s.oxygen < 14 || g.time - (this.pipeT ?? g.time) > 40 && !s.snort ? 0 : PERISCOPE_DEPTH, thr: 2, h: dd ? away(dd.q.x, dd.q.z) : s.h });
    else if (this.cmd === 'deep' || g.hunted > 0 || g.time < this.quiet) {
      // sprint only while charges fall, then creep away under the noise
      const run = g.charges.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 110) || (s.depth < 30 && dd && dd.d < 130);
      if (g.hunted > 0) this.quiet = g.time + 25; Object.assign(P, { k: 'deep', depth: 72, thr: run ? 4 : 2, silent: !run, h: dd ? away(dd.q.x, dd.q.z, 0.35 * Math.sign(wrap(s.h - bearingTo(dd.q.x, dd.q.z, s.x, s.z)) || 1)) : s.h });
    } else if (this.cmd === 'stop') Object.assign(P, { k: 'stop', thr: 1, depth: this.rest ?? PERISCOPE_DEPTH, h: s.h });
    else if (this.cmd === 'way' && g.waypoint) { const w = g.waypoint, d = Math.hypot(w.x - s.x, w.z - s.z); if (d < 45) { g.route.shift(); g.emit('bell'); const n = g.waypoint; if (n) g.log(`Waypoint reached. Next: ${n.d ? n.d + ' m' : 'on the surface'}, ${WAY_SPEEDS[n.t].toLowerCase()} speed`, 'good'); else { this.cmd = 'stop'; this.rest = w.d; g.log('End of the route: stopped here, waiting for your orders', 'good'); } } Object.assign(P, { k: 'way', h: seaBearing(s.x, s.z, w.x, w.z), thr: d < 120 && g.route.length < 2 ? 2 : w.t, depth: w.d }); } else if (this.harbour(P)) { /* on the way home */ } else if (this.errand(P, dd)) { /* the mission says where to go */ } else if (known.length) {
      const { c, d } = known[0], sol = g.constructor.solve(s.x, s.z, c, 21); Object.assign(P, { k: 'attack', target: c.id, depth: PERISCOPE_DEPTH, thr: d > 520 ? 3 : d > 300 ? 2 : 2, h: d > 300 ? (sol && clearLine(s.x, s.z, c.x, c.z) ? sol.h : seaBearing(s.x, s.z, c.x, c.z)) : bearingTo(s.x, s.z, c.x, c.z) + 1.9 });
    } else {                                                                       // steer to cut across the reported course
      const r = g.anchor || { x: 0, z: 0 }, f = fwd(g.convoy?.h ?? 0); let best = r, lead = 0; for (let i = 0; i < 8; i++) { const v = g.convoy?.v ?? 3.8, x = r.x + f.x * v * lead, z = r.z + f.z * v * lead; best = { x, z }; lead = Math.hypot(x - s.x, z - s.z) / 6; } Object.assign(P, { k: 'search', depth: this.cmd === 'attack' ? PERISCOPE_DEPTH : Math.hypot(r.x - s.x, r.z - s.z) > 700 ? 30 : PERISCOPE_DEPTH, thr: Math.hypot(r.x - s.x, r.z - s.z) > 1000 ? 4 : 3, h: seaBearing(s.x, s.z, best.x, best.z) });
    }
    if (this.cmd === 'scope' && !th && P.k !== 'pump') P.depth = PERISCOPE_DEPTH;
    // never under somebody's keel at periscope depth
    if (P.depth < 20 && P.depth > 0) for (const o of g.ships) { const d = Math.hypot(o.x - s.x, o.z - s.z); if (!o.sink && d < 130) { P.depth = 32; break; } }
    if (s.battery < 18) P.thr = Math.min(P.thr, 2);
    if (P.k !== 'port') P.h = this.clearCourse(P.h, P.depth); else if (!P.close) P.h = this.clearCourse(P.h, P.depth);
    // a big turn: not with the bow across a shore, if the other way round has deep water
    { const off = wrap(P.h - s.h), way = Math.sign(off), shoal = (k) => { let t = -999; for (let a = 0.3; a < (k === way ? Math.abs(off) : 6.28 - Math.abs(off)); a += 0.3) { const f = fwd(s.h + k * a); for (const d of [40, 80, 120]) t = Math.max(t, keel(s.x + f.x * d, s.z + f.z * d)); } return t; }; if (Math.abs(off) > 1 && !P.close && shoal(way) > -28 && shoal(-way) < -34) P.h = s.h - way * 1.5; }
    // keep water under the keel: here, the way she points now, and the way she is going to turn
    let top = bottomAt(s.x, s.z); for (const a of [s.h, P.h, s.h + clamp(wrap(P.h - s.h), -0.6, 0.6)]) { const f = fwd(a); for (let d = 20; d < 60 + Math.abs(s.speed) * 14; d += 20) top = Math.max(top, bottomAt(s.x + f.x * d, s.z + f.z * d)); }
    if (top > -24 && P.k !== 'port') P.thr = Math.min(P.thr, 2);      // a shore in front: slow, she turns in less room
    const room = -top - 15; if (P.depth > room) { P.depth = Math.max(PERISCOPE_DEPTH, room); if (room < s.depth - 4) P.thr = Math.min(P.thr, 2); }
    if (P.k !== was) g.emit('plan', { k: P.k });
  }
  /** To the roads off the harbour, where the tugs take over. From behind the island she goes around first. */
  harbour(P) {
    const g = this.g, s = g.sub, h = g.harbour; if (!h || !(this.cmd === 'home' || h.home || h.call)) return false; const d = h.far, [x, z] = toPort(s.x, s.z), round = x > -150 && d > 150, w = round ? fromPort(-345, clamp(z, -150, 170)) : ROADS, run = Math.hypot(w.x - s.x, w.z - s.z); P.close = !round && d < 420;
    // a destroyer on the way: slow, deep and quiet, in a wide bow around him
    const foe = d < 420 ? null : g.ships.filter((q) => q.type === 'destroyer' && !(q.sink > 0)).map((q) => ({ q, r: Math.hypot(q.x - s.x, q.z - s.z) })).filter((o) => o.r < 750).sort((m, n) => m.r - n.r)[0];
    if (foe) { const home = bearingTo(s.x, s.z, w.x, w.z), at = bearingTo(s.x, s.z, foe.q.x, foe.q.z), off = wrap(home - at); Object.assign(P, { k: 'port', h: Math.abs(off) < 1.5 ? at + (off >= 0 ? 1.5 : -1.5) : home, depth: 60, thr: foe.r < 520 ? 2 : 3, silent: foe.r < 520 }); return true; }
    P.silent = false;
    Object.assign(P, { k: 'port', h: seaBearing(s.x, s.z, w.x, w.z), depth: d < 420 ? 0 : 30, thr: d < 190 ? 3 : run > 90 ? 4 : 3 }); return true;
  }
  /** Rescue and spy missions: nothing to shoot at, somewhere to be. */
  errand(P, dd) {
    const g = this.g, s = g.sub, near = (q) => Math.hypot(q.x - s.x, q.z - s.z);
    if (g.strike && g.strike.k !== 'hit') {     // to the launch area, up for the radio, then hang still at launch depth until the missile is gone
      const q = g.strike, d = near(q), on = d < AREA_R * 0.45 || (this.hang && d < AREA_R * 0.9); this.hang = on; Object.assign(P, { k: 'strike', h: d > 60 ? seaBearing(s.x, s.z, q.x, q.z) : s.h, depth: q.k === 'sail' ? (d > 420 ? 40 : PERISCOPE_DEPTH) : q.k === 'code' ? (on ? 24 : PERISCOPE_DEPTH) : 24, thr: on || q.k === 'count' || q.k === 'fly' ? 1 : d < 300 ? 2 : 4, silent: false }); return true;
    }
    if (g.rafts.length) {
      const q = [...g.rafts].sort((a, b) => near(a) - near(b))[0], d = near(q), clear = !dd || dd.d > 430; Object.assign(P, { k: 'rescue', h: seaBearing(s.x, s.z, q.x, q.z), depth: d < 190 && clear ? 0 : PERISCOPE_DEPTH, thr: d < 40 ? 1 : d < 120 ? 2 : 3 }); return true;
    }
    const M = g.mystic, w = M?.wreck; if (w && (w.men || M.out || M.men)) {      // lie still beside the lost boat while the Mystic goes back and forth
      const d = near(w), deep = clamp(-w.y - 26, 12, 44); if (M.out || M.men) { Object.assign(P, { k: 'mystic', h: s.h, depth: this.rest ?? deep, thr: 1, silent: true }); return true; } const on = d < Math.max(75, hull.bow + 45) || (this.lie && d < 170); this.lie = on; this.rest = undefined; Object.assign(P, { k: 'mystic', h: on ? s.h : seaBearing(s.x, s.z, w.x, w.z), depth: deep, thr: on ? 1 : d < 190 ? 2 : 3, silent: d < 400 }); return true;
    }
    const ship = g.ships.find((q) => q.prize && !q.sink); if (!ship || g.killed >= g.goal) return false;
    const d = near(ship), b = (d > 420 ? seaBearing : bearingTo)(s.x, s.z, ship.x, ship.z); Object.assign(P, { k: 'photo', h: d > 350 ? b : d < 200 ? b + 2.2 : b + 1.45, depth: d > 620 ? 40 : PERISCOPE_DEPTH, thr: d > 620 ? 3 : 2, silent: d < 620 }); return true;
  }
  /** The nearest heading that stays in deep water and inside the patrol area. */
  clearCourse(h, depth) {
    const s = this.g.sub, need = -(Math.max(s.depth, depth) + 12), ok = (a) => { const f = fwd(a); for (let d = 30; d < 380; d += 25) { const x = s.x + f.x * d, z = s.z + f.z * d; if (Math.hypot(x, z) > WORLD_R - 20 && Math.hypot(x, z) > Math.hypot(s.x, s.z)) return false; if (this.g.mines.shut(x, z)) return false; if (keel(x, z) > (d < 200 ? need : Math.max(need, -40))) return false; } return true; };
    if (ok(h)) return h; for (let o = 0.25; o < 3.2; o += 0.25) { if (ok(h + o)) return h + o; if (ok(h - o)) return h - o; } return h;
  }

  // ---------- who does what ----------
  assign() {
    const g = this.g, s = g.sub, free = new Set(this.hands.filter((p) => !(p.down > 0))), job = new Map(), take = (order, j) => { const p = order.map((c) => this.who(c)).find((q) => q && free.has(q)); if (p) { free.delete(p); job.set(p, j); } return p; };
    const flood = s.water.reduce((a, b) => a + b, 0) / s.water.length, helped = new Set([...g.players.values()].filter((p) => !p.ai && p.work).map((p) => p.work)), gone = (st) => !g.at(st) && !g.sitting(st) && g.time - (this.left[st] ?? -99) > 6, mine = (st) => { const p = g.at(st); return p?.ai ? p : null; };
    // two in the Mystic, and the tired ones in their bunks
    const mini = g.mystic?.jobs() ?? []; for (const q of mini) { const p = q.who && free.has(q.who) ? q.who : this.hands.find((o) => free.has(o) && o.job?.k === 'mystic' && o.job.st === q.st); if (p) { free.delete(p); job.set(p, { k: 'mystic', st: q.st }); q.ok = true; } } for (const q of mini) if (!q.ok) take([FIRE, TORPEDO, ENGINEER, SONAR, WEAPONS], { k: 'mystic', st: q.st });
    if (!this.passive) for (const q of beds(g, [...free].filter((p) => p.color !== CHIEF || g.harbour?.k === 'moored' || g.at('helm')?.ai))) { free.delete(q.p); job.set(q.p, q.j); }
    const danger = (h) => (h.type === 'leak' ? 2 : h.type === 'fire' ? 3 : 1), list = g.hazards.filter((h) => !helped.has(String(h.id))).sort((a, b) => danger(b) - danger(a));
    for (const h of list) { const keep = [...this.hands].find((p) => p.job?.k === 'fix' && p.job.id === h.id && free.has(p)); if (keep) { free.delete(keep); job.set(keep, keep.job); } }
    for (const h of list) if (![...job.values()].some((j) => j.id === h.id)) take(h.type === 'broken' ? [ENGINEER, CAPTAIN] : h.z < -9 ? [TORPEDO, ENGINEER, CAPTAIN, WEAPONS, CHIEF, SONAR] : h.z > 17 ? [FIRE, ENGINEER, TORPEDO, CAPTAIN, WEAPONS, CHIEF, SONAR] : [ENGINEER, TORPEDO, CAPTAIN, WEAPONS, CHIEF, SONAR], { k: 'fix', id: h.id, x: h.x, z: h.z });
    if (!g.humans.length && flood > 0.015 && s.depth < 3 && !s.pump) take([ENGINEER], { k: 'pump', x: 1.2, z: 9.35 });      // with players aboard it is their decision
    // fire control sits at the missile console; if she cannot, somebody goes there when there is something to do: the code of the last job, or a missile that the weapons man wants away
    if (this.wantM && (g.time > this.wantM.t || !s.missiles || g.missiles.length)) this.wantM = null;
    if (((g.strike?.k === 'code' && g.strike.t > 20) || this.wantM) && !g.humans.some((p) => p.station === 'missile' || p.seat === 'missile')) { const on = mine('missile'); if (on && free.has(on)) { free.delete(on); job.set(on, { k: 'station', st: 'missile' }); } else if (!on) take([FIRE, WEAPONS, CAPTAIN, ENGINEER], { k: 'station', st: 'missile' }); }
    for (const [c, st] of Object.entries(POST)) { const p = this.who(+c); if (p && free.has(p) && (mine(st) === p || gone(st))) { free.delete(p); job.set(p, { k: 'station', st }); } }
    // empty chairs are taken by whoever is free, the captain first
    for (const st of ['weapons', 'sonar', 'helm']) if (![...job.values()].some((j) => j.st === st) && (gone(st) || (mine(st) && free.has(mine(st)))) && !(st === 'helm' && g.at('ballast'))) { const on = mine(st); if (on) { free.delete(on); job.set(on, { k: 'station', st }); } else take([CAPTAIN, PILOT, CHIEF, SONAR, WEAPONS], { k: 'station', st }); }
    if (g.strike?.k === 'arm' && g.strike.silo > 0.15) {      // the second key: a sailor stands by at the lock the player is not at
      const men = g.humans.filter((p) => !p.top), dist = (k) => Math.min(99, ...men.map((p) => Math.hypot(p.x - STAND[k].x, p.z - STAND[k].z))), k = helped.has('keyA') ? 'keyB' : helped.has('keyB') ? 'keyA' : dist('keyA') < dist('keyB') ? 'keyB' : 'keyA';
      if (men.length && !helped.has(k)) { const on = this.hands.find((p) => p.job?.k === 'key' && free.has(p)), j = { k: 'key', i: k, ...STAND[k], go: helped.has('keyA') || helped.has('keyB') }; if (on) { free.delete(on); job.set(on, j); } else take([CAPTAIN, ENGINEER, WEAPONS, CHIEF], j); }
    }
    const want = [0, 1, 2, 3].filter((i) => !s.tubes[i] && !['tube', 'vent', 'drain'].some((k) => helped.has(k + i))).sort((a, b) => s.tb[b].step - s.tb[a].step || a - b)[0]; if (want !== undefined && (s.rack[0] + s.rack[1] > 0 || s.tb[want].step > 2)) take([TORPEDO, ENGINEER, WEAPONS], { k: 'load', i: want, x: 0, z: -15.85 });
    const cap = this.who(CAPTAIN); if (cap && free.has(cap)) { free.delete(cap); const look = (s.depth < PERISCOPE_LIMIT && !g.hunted && !['deep', 'evade'].includes(this.plan.k)) && !g.broken('periscope'); job.set(cap, look && (mine('periscope') === cap || gone('periscope')) ? { k: 'station', st: 'periscope' } : { k: 'stand', ...CONN }); }
    for (const p of free) { const q = p.color === ENGINEER ? MANEUVERING : p.color === TORPEDO ? (g.harbour?.haul ? { x: 0.3, z: -9.75, yaw: 0 } : TUBE_ROOM) : { x: p.color === PILOT ? -0.2 : 0.45, z: [0.4, -1.2, 1.1, 1.9, 0.2][p.color] ?? 0.5, yaw: p.color }; job.set(p, { k: 'stand', ...q }); }
    for (const p of this.hands) { const j = job.get(p), o = p.job; if (!o || !j || o.k !== j.k || o.st !== j.st || o.id !== j.id || o.i !== j.i) { p.work = null; if ((p.station || p.sleep) && !(j?.k === 'station' && j.st === p.station) && !(j?.k === 'mystic' && j.st === p.station)) this.yield(p); } p.job = j; }
  }

  act(p, dt) {
    const g = this.g, s = g.sub, j = p.job; p.move = 0; if (!j) return;
    if (j.k === 'mystic') { if (p.station === j.st) return; if (p.station) this.yield(p); if (this.walk(p, 0, 22.1, dt, 2.6)) g.mystic.enter(p, j.st); return; }
    if (j.k === 'sleep') { if (p.seat === j.st) { if (!p.sleep) { p.sleep = true; p.slept = 0; } return; } const q = SEATS[j.st]; if (this.walk(p, q.out[0], q.out[1], dt, 1.7)) g.sit(p, j.st); return; }
    if (j.k === 'station') { if (p.station === j.st) return this.console(p, j.st, dt); const q = SEATS[j.st], t = q ? { x: q.out[0], z: q.out[1] } : { x: 0.5, z: -1.6 }; if (this.walk(p, t.x, t.z, dt, s.battle ? 3.2 : 1.9)) g.useStation(p, j.st); return; }
    const hurry = (p.rest < 25 ? 0.8 : 1) * (j.k === 'fix' ? 3.3 : j.k === 'stand' ? 1.5 : 2.4) * (s.battle ? 1.3 : 1);
    if (j.k === 'fix') { const side = j.x < 0 ? 1 : -1, reach = Math.abs(j.x) > 1.2 ? 1.1 : 0.85, x = Math.abs(j.x) > 1 ? j.x + side * reach : j.x > 0 ? j.x - 0.8 : j.x + 0.8; if (this.walk(p, clamp(x, -1, 1), clamp(j.z, -16, j.z > 17 ? 23 : 15.9), dt, hurry, 0.5) || Math.hypot(p.x - j.x, p.z - j.z) < 1.3) { this.face(p, j.x, j.z, dt); p.work = String(j.id); } else p.work = null; return; }
    if (this.walk(p, j.x, j.z, dt, hurry)) { if (j.k === 'pump') { this.face(p, SPOTS.pump.x + 0.5, SPOTS.pump.z, dt); p.work = 'pump'; } else if (j.k === 'key') { this.face(p, Math.sign(j.x) * 2.2, j.z, dt); p.work = j.go ? j.i : null; } else if (j.k === 'load') { this.face(p, TUBES[j.i].x, -16.4, dt); p.work = g.loadKey(j.i); } else p.yaw += wrap(j.yaw - p.yaw) * Math.min(1, dt * 4); } else p.work = null;
  }
  face(p, x, z, dt) { p.yaw += wrap(Math.atan2(p.x - x, p.z - z) - p.yaw) * Math.min(1, dt * 7); p.pitch = -0.1; }

  /** Walk through rooms and doors. True when there. */
  walk(p, tx, tz, dt, speed, near = 0.16) {
    const g = this.g, s = g.sub, a = roomAt(p.z), b = roomAt(tz); let x = tx, z = tz;
    if (Math.hypot(tx - p.x, tz - p.z) < near) { p.stuck = 0; return true; }
    if (a !== b) { const dir = Math.sign(b - a), d = dir > 0 ? a : a - 1, dz = DOORS[d]; if (Math.abs(p.z - dz) < 0.75 && Math.abs(p.x) < 0.2) { if (!s.doors[d]) { if (!(p.doorT > g.time)) { p.doorT = g.time + 1.2; s.doors[d] = true; g.emit('door', { i: d, open: true }); } return false; } x = 0; z = dz + dir * 0.9; } else { x = 0; z = dz - dir * 0.6; } }
    const lane = LANE[a]; if (Math.abs(z - p.z) > 0.45) { const col = a === 1 && Math.min(z, p.z) < -1.6 && Math.max(z, p.z) > -3.2; const L = col ? 0.5 : DOORS.some((d) => Math.abs(p.z - d) < 1) ? 0 : lane; if (Math.abs(p.x - L) > 0.14) { x = L; z = p.z + Math.sign(z - p.z) * (Math.abs(p.x) > 0.7 ? 0.05 : 0.5); } else x = L; }
    const wet = s.water[a], v = speed * (1 - clamp(wet, 0, 0.8) * 0.6) * dt, dx = x - p.x, dz2 = z - p.z, l = Math.hypot(dx, dz2) || 1, ox = p.x, oz = p.z; [p.x, p.z] = collideInside(p.x + dx / l * Math.min(v, l), p.z + dz2 / l * Math.min(v, l), s.doors);
    const went = Math.hypot(p.x - ox, p.z - oz); p.move = speed / 3; p.pitch = 0; if (went > 0.002) p.yaw += wrap(Math.atan2(-(p.x - ox), -(p.z - oz)) - p.yaw) * Math.min(1, dt * 9);
    p.stuck = went < v * 0.25 ? (p.stuck || 0) + dt : Math.max(0, (p.stuck || 0) - dt); if (p.stuck > 2.5) { p.stuck = 0; [p.x, p.z] = collideInside(lane, clamp(p.z + Math.sign(tz - p.z) * 0.5, -16, 23), s.doors); } return false;
  }

  // ---------- consoles ----------
  rudder() { const s = this.g.sub; return clamp(wrap(this.plan.h - s.h) * 2 - s.turn * 7, -1, 1); }
  speed() { const g = this.g, s = g.sub; if (g.conn.on || g.time < this.steerT) return; const d = Math.sign(this.plan.thr - s.throttle); if (d) { s.throttle += d; g.emit('bell'); this.steerT = g.time + 0.7; } else if (!!this.plan.silent !== s.silent) { s.silent = !!this.plan.silent; g.log(s.silent ? 'Silent running' : 'Normal running'); this.steerT = g.time + 3; } }
  /** Noise makers belong to the weapons post. The others only help when nobody has done it and the torpedo is close */
  decoy(p) { const th = this.threat(), g = this.g, s = g.sub, late = p.station !== 'weapons' && !!g.at('weapons'); if (!th || this.cmT > 0 || th.d > (late ? 190 : 300) || g.decoys.some((q) => q.life > 60 && !q.knuckle)) return; this.cmT = 5; g.input(p.id, { t: 'act', a: 'decoy' }); }
  console(p, st, dt) {
    const g = this.g, s = g.sub, P = this.plan, act = (a, o) => g.input(p.id, { t: 'act', a, ...o }), look = STATIONS[st].look; p.yaw = Math.atan2(p.x - look[0], p.z - look[2]); p.pitch = -0.1;
    if (st === 'helm') { p.input = { x: this.rudder(), y: 0 }; this.speed(); }
    if (st === 'ballast') {
      const pilot = g.at('helm'), player = pilot && !pilot.ai; let want = player && this.cmd === 'auto' ? null : P.depth; if (player && pilot.input.y < 0 && s.mbt < 0.9 && s.want < 2) want = PERISCOPE_DEPTH;
      if (g.conn.on) want = null; if (want !== null && Math.abs(s.want - want) > 3 && !(p.actT > g.time)) { p.actT = g.time + 2; act('depth', { v: want }); }
      const flood = s.water.reduce((a, b) => a + b, 0); if (flood > 2 && s.depth > 15 && s.air >= 60 && !s.blow && s.vy < 0) act('blow'); this.decoy(p);
    }
    if (st === 'sonar') { this.decoy(p); if (g.listen && !(p.actT > g.time)) { const h = g.heard.find((q) => q.id === g.listen.id); if (h && !h.of.known && h.of.ear > 4.5) { p.actT = g.time + 2; act('class', { v: h.k }); } } const list = (g.heard || []).filter((h) => h.type !== 'whale').map((h) => ({ h, c: g.contacts.get(h.id) })).filter((o) => !o.c || o.c.q < 0.5).sort((a, b) => (a.c?.q ?? 0) - (b.c?.q ?? 0) || b.h.v - a.h.v), t = list[0]; p.input = { x: t ? clamp(wrap(t.h.b - (g.hydro ?? 0)) * 3.5, -1, 1) : 0.35, y: 0 }; }
    if (st === 'periscope') {
      this.scopeT += dt; const dd = g.ships.some((q) => q.type === 'destroyer' && !q.sink && Math.hypot(q.x - s.x, q.z - s.z) < 260), up = !dd && s.depth < PERISCOPE_LIMIT && this.scopeT % 46 < 26; p.input = { x: 0, y: up ? (s.scope < 0.98 ? 1 : 0) : s.scope > 0 ? -1 : 0 }; if (g.sub.esmTo !== (up && s.scope > 0.5)) Masts.raise(g, null, 'esm', up && s.scope > 0.5); this.sweep = wrap(this.sweep + dt * 0.42); p.yaw = -this.sweep; p.pitch = 0;
      if (s.scopeUp && !(p.actT > g.time)) { const q = g.ships.find((o) => !o.sink && Math.hypot(o.x - s.x, o.z - s.z) < g.weather.sight * 0.8 && Math.abs(wrap(bearingTo(s.x, s.z, o.x, o.z) - s.h - this.sweep)) < 0.05 && (g.contacts.get(o.id)?.q ?? 0) < 0.8); if (q) { p.actT = g.time + 1.5; act('mark', { b: bearingTo(s.x, s.z, q.x, q.z), tol: 0.02 }); } }
    }
    if (st === 'missile') {      // nobody else does it
      const q = g.strike; if (p.actT > g.time) return; if (q?.k === 'code' && q.t > 20) { p.actT = g.time + 0.9; return act('code', { n: +q.code[q.typed.length] }); }
      const m = this.wantM; if (!m || s.depth > MISSILE_DEPTH) return; const i = s.cell.findIndex((n, q) => n > 0 && !(s.acc[q] > 0)); if (i < 0) return; p.actT = g.time + 0.8; if (!s.lidTo[i]) return act('lid', { i }); if (s.lid[i] >= 1) { act('missile', { target: m.id, i }); if (g.missiles.length) { this.shots.set(m.id, { n: 0, t: g.time }); this.wantM = null; } }
    }
    if (st === 'weapons') {
      this.decoy(p);
      if (this.hold || P.k !== 'attack' || s.depth > FIRE_LIMIT) return; const c = g.contacts.get(P.target), sh = c && g.ships.find((q) => q.id === c.id); if (!sh) return; const f = fwd(s.h), d = Math.hypot(c.x - s.x, c.z - s.z), sol = g.constructor.solve(s.x + f.x * hull.bow, s.z + f.z * hull.bow, c, 21); if (!sol || d > 640 || d < 150 || g.sure(c) < 0.5 || Math.abs(wrap(sol.h - s.h)) > 1.3) return;
      const n = this.shots.get(c.id) || { n: 0, t: -99 }, need = Math.max(sh.type === 'hunter' ? 2 : 1, Math.ceil(classOf(sh).hp / 100) + (classOf(sh).rare ? 1 : 0)); if (g.time - n.t < (n.n % need ? 5 : 45) || s.tb.some((q) => q.shot)) return; const side = (this.side = 1 - (this.side ?? 0)), i = [side, side + 2, 1 - side, 3 - side].find((k) => s.tubes[k]); if (i === undefined) { if (s.missiles && !g.missiles.length && d > 250 && !(s.rack[0] + s.rack[1])) { this.wantM ??= { id: c.id, t: g.time + 45 }; } return; }
      this.shots.set(c.id, { n: n.n + 1, t: g.time }); act('fire', { tube: i, target: c.id, off: 0 });
    }
  }
}
