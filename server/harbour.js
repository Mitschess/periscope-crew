// The home harbour: tugs, the loading hatch, the crane, stores and repairs.
import { relieve } from './air.js';
import { NEAR, lie, wrong } from '../shared/docking.js';
import { PORT, portsOf, SUB_REST, RACK, clamp, wrap, wrap360 } from '../shared/world.js';
import { hull, BOATS } from '../shared/boats.js';
import { TOWER } from '../shared/mystic.js';
import { ASHORE, DESK, footed, FULL, HATCH, HOLD, LEVERS, MLEVERS, OFFICER, QUAY_Y, STACK, STORES, ROADS, TUG_RANGE, SAFE_RANGE, TUG_SPEED, HAUL, toPort, fromPort } from '../shared/harbour.js';
const ease = (t) => t * t * (3 - 2 * t), ramp = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
const at = (p, q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r;

export class Harbour {
  /** k: sea (out on patrol), in (tugs bring her in), moored, off (lines are let go), out (tugs pull her clear) */
  constructor(g) { this.g = g; this.k = 'sea'; this.t = 0; this.hatch = 0; this.open = false; this.crane = 0; this.mast = 0; this.tube = 0; this.can = 0; this.boxes = []; this.carry = 0; this.armed = true; this.home = false; this.call = 0; this.safe = false; this.fixT = 0; this.touched = false; this.mys = 0; }
  /** Does the crane put the Mystic aboard? For the mission that needs her, or because the captain wants her along */
  get wantMys() { const g = this.g, M = g.mission; return !M?.big && !this.next && (g.mystic.keep || (M?.k === 'mystic' && g.killed < g.goal)); }
  stepMys(dt) {
    const g = this.g, to = this.wantMys ? 1 : 0, was = this.mys; if (was % 1 === 0 && (this.mast || (this.crane > 0 && this.crane < 1) || (to && this.rockets) || g.mystic.men || this.t < 2)) return;
    if (was === to) return; if (was === 1) g.mystic.fit(false); this.mys = to ? Math.min(1, was + dt / 26) : Math.max(0, was - dt / 26); if (was % 1 === 0) { g.emit('mystic', { on: !!to, k: 'crane' }); g.log(to ? 'The crane lifts the Mystic aboard. Stand clear of the deck' : 'The crane takes the Mystic ashore', 'info'); } if (this.mys === 1) { g.mystic.fit(true); g.emit('mystic', { on: true, k: 'fast' }); g.log('The Mystic is fast on deck', 'good'); }
  }
  get need() { return Math.max(0, FULL - this.g.reserve); }
  get rockets() { return Math.max(0, hull.missiles - this.g.sub.missiles); }
  get ready() { return this.k === 'moored' && !this.need && !this.rockets && !this.mast && !this.boxes.length && !this.crane && this.g.sub.hull > 99 && this.mys === (this.wantMys ? 1 : 0); }
  get far() { const s = this.g.sub; return Math.hypot(s.x - ROADS.x, s.z - ROADS.z); }

  /** A new game begins alongside, with the last stores still on the quay. */
  begin() {
    const s = this.g.sub; Object.assign(s, { x: PORT.x, z: PORT.z, h: PORT.h, rack: [3, 3], missiles: hull.missiles - 2, cm: 3 }); this.moor();
  }
  moor() {
    const g = this.g, s = g.sub; this.k = 'moored'; this.t = 0; this.touched = false; const came = this.next; this.next = null; Object.assign(s, { x: PORT.x, z: PORT.z, h: PORT.h, speed: 0, turn: 0, throttle: 1, want: 0, rudder: 0, silent: false });
    this.mys = g.mystic.on ? 1 : 0; if (g.mystic.out) g.mystic.fit(true); relieve(g); if (s.battle) g.battle(false); this.boxes = ['food', ...(s.cm < 6 ? ['cm'] : []), 'food', 'parts']; this.carry = 0;
    if (this.home) { g.phase = 'won'; for (const p of g.players.values()) p.station = null; g.emit('won'); return; }
    g.emit('moored', { first: !g.patrol && !came, came: came || undefined }); if (came) g.log(`The ${BOATS[came].name} is alongside. Go aboard over the gangway`, 'good'); else if (g.patrol) g.log(`Moored at ${PORT.name}`, 'good');
    if (this.call) { this.call = 0; g.nextPatrol(); }
  }
  /** Somebody asked for another boat at the desk in the barracks. A relief crew takes this one out to sea, where she dives; the other one comes up there and the tugs bring her in. Everybody waits ashore and can watch. */
  order(p, k) {
    const g = this.g; if (this.k !== 'moored') return; this.next = k; g.emit('ordered', { id: p.id, k }); let n = 0;
    for (const q of g.players.values()) if (!q.ai && !(q.deck && q.x > ASHORE && !q.lad && !q.swim)) { this.drop(q); if (q.station || q.seat) { q.station = q.seat = null; q.sleep = false; } Object.assign(q, { top: true, deck: true, swim: false, lad: null, lt: 0, work: null, move: 0, x: 11.5 + (n % 3) * 0.9, z: 10.6 + Math.floor(n++ / 3) * 0.9, y: QUAY_Y }); }
    this.castOff(); g.log(`${p.name} asks for the ${BOATS[k].name}`, 'good');
  }
  /** The officer with the papers: to whoever comes for them, or over the rail when nobody did */
  give(p) { if (!this.file) return; this.file = 0; this.g.emit('papers', { id: p?.id ?? 0, by: p?.name, ...this.g.orders() }); this.g.log(p ? `${p.name} has the orders` : 'The officer hands the orders over the rail', 'good'); }
  castOff() {
    const g = this.g; if (this.k !== 'moored') return; if (!this.next) this.give(); this.alone = false; this.k = 'off'; this.t = 0; this.haul = null; this.swap = null; this.open = false; g.sub.throttle = 1; if (this.crane > 0.765) this.crane = 0; g.emit('castoff'); g.log('Casting off', 'good');
    for (const p of g.players.values()) if (!(this.next && p.deck && p.x > ASHORE) && (p.deck || p.lad === 'side' || p.lad === 'hatch')) { if (p.lad === 'hatch' && !p.top) { Object.assign(p, { lad: null, lt: 0, x: 0, y: 0, z: -12.5 }); continue; } g.slide(p); if (!p.ai) g.emit('deny', { id: p.id, text: 'Casting off: everybody below' }); }
  }
  /** Mission done. Does she need the harbour before the next one? */
  wanted() { const g = this.g; return g.reserve + g.sub.tubes.filter(Boolean).length < 5 || g.sub.hull < 50; }

  // ---------- by hand ----------
  /** Is there a person who steers? Then the tugs wait until they are called. */
  get byHand() { const g = this.g, m = g.at('helm'); return !this.next && ((m && !m.ai) || g.conn.on); }
  /** From the helm, or the captain: call the tugs, or cast off without them */
  signal(p, a) {
    const g = this.g, s = g.sub, no = (text) => g.emit('deny', { id: p.id, text }); if (p.down > 0 || !(p.station === 'helm' || p.color === 0)) return; if (a === 'tugs') { if (this.k !== 'sea') return; if (this.far > TUG_RANGE) return no('Too far away: the tugs wait off the quay'); if (s.depth > 1.5) return no('Surface first: the tugs cannot take a boat under water'); this.tow = this.armed = true; g.emit('bell'); return g.log(`${p.name} calls the tugs`, 'good'); }
    if (a === 'letgo' && this.k === 'moored' && !this.next) { this.castOff(); this.alone = true; g.log('No tugs: take her out yourself', 'info'); }
  }
  /** What she touches while nobody but the helmsman moves her. Runs after the boat has moved. */
  quay(dt) {
    const g = this.g, s = g.sub; if (this.k !== 'sea' || s.depth > 6) return; const q = lie(s); this.at = q; if (q.d > NEAR + 260) { this.hint = null; return; }
    if (q.hit > 0) {
      const v = s.speed * Math.sin(q.a) + (s.slide || 0) * Math.cos(q.a) - s.turn * q.at * Math.cos(q.a); const w = fromPort(q.x - q.hit, q.z); s.x = w.x; s.z = w.z; s.h = wrap360(s.h + Math.sign(q.at || 1) * Math.min(0.03, q.hit * 0.02) * (Math.abs(q.a) > 0.01 ? 1 : 0)); s.slide = Math.min(0, s.slide || 0); s.turn *= 0.4;
      if (v > 0.15 && !(this.bump > g.time)) { this.bump = g.time + 1.2; g.emit('bump', { v: Math.min(1, v / 3) }); if (v > 0.9) { g.damageSub((v - 0.7) * 9, 'The boat was wrecked on the quay'); g.log(v > 2 ? 'We rammed the quay!' : 'Too fast: we hit the quay', 'bad'); } s.speed *= 0.55; }
    }
    const no = wrong(q, s); this.hint = no; this.calm = !no && s.throttle === 1 && Math.abs(s.slide || 0) < 0.3 ? (this.calm || 0) + dt : 0; if (this.calm > 1.2 && this.armed) { this.k = 'lines'; this.t = 0; this.calm = 0; this.from = { x: q.x, z: q.z, a: q.a }; g.emit('lines'); g.log('Lines are over. The dock hands have her', 'good'); }
  }

  // ---------- what players do with their hands ----------
  drop(p) { if (p.box) { this.boxes.push(p.box); p.box = null; } }
  act(p, a) {
    if (a === 'tugs' || a === 'letgo') return this.signal(p, a); const g = this.g, no = (text) => g.emit('deny', { id: p.id, text }); if (!p.deck || p.swim || p.down > 0) return;
    if (a === 'papers') { if (this.k === 'moored' && at(p, OFFICER, 3)) this.give(p); return; }
    if (a === 'mystic') { if (this.k !== 'moored' || p.x < ASHORE || !at(p, TOWER, 16)) return; if (p.color !== 0 && g.humans.some((q) => q.color === 0)) return no('The captain decides that'); if (g.mission?.k === 'mystic') return no('This job needs the Mystic: she has to come along'); if (g.mission?.big) return no('The big missiles need that deck'); g.mystic.keep = !g.mystic.keep; g.emit('mystic', { on: g.mystic.keep, k: 'ask' }); return g.log(g.mystic.keep ? `${p.name} wants the Mystic along` : `${p.name} leaves the Mystic ashore`, 'good'); }
    if (a === 'hatch' && at(p, HATCH, 2.6)) { if (this.k !== 'moored') return no('The loading hatch opens only in harbour'); if (this.open && this.crane > 0.5 && this.crane < 0.86) return no('There is a torpedo in the hatch'); this.open = !this.open; this.touched = true; g.emit('hatch', { open: this.open }); }
    if (a === 'grab' && !p.box && this.k === 'moored' && at(p, STACK, 3.2)) { if (this.boxes.length <= (this.carry > 0.25 ? 1 : 0)) return no('The dock hands have the last one'); p.box = this.boxes.pop(); g.emit('grab', { id: p.id, k: p.box }); }
    if (a === 'stow' && p.box && at(p, HOLD, 2.2)) { const k = p.box; p.box = null; this.stow(k, p); }
  }
  stow(k, p) {
    const g = this.g, s = g.sub; if (k === 'cm') s.cm = 6; if (k === 'parts') s.hull = Math.min(100, s.hull + 20); if (k === 'food') for (const q of g.players.values()) { q.hp = 100; q.boost = Math.max(q.boost, 45); }
    g.emit('stow', { k }); g.log(`${p ? p.name + ': ' : ''}${STORES[k]} aboard`, 'good');
  }

  /** The missile crane: a canister into the emptiest upright tube, whose lid stands open just as long. Works by itself, twice as fast with somebody at the levers. */
  stepMast(dt) {
    const g = this.g, s = g.sub, i = this.tube, home = this.k === 'moored', lid = (v) => { if (s.lidTo[i] !== v) { s.lidTo[i] = v; g.emit('lid', { i, open: !!v }); } }, was = this.mast, put = () => { s.missiles++; s.cell[i]++; this.can++; this.mast = Math.max(this.mast, 0.765); g.emit('canned', { i, left: this.rockets }); g.log(`Missile in tube ${i + 1}. ${s.missiles} aboard`, 'good'); };
    if (!was) { if (!home || !this.rockets || this.t < 3) return; this.tube = s.cell.indexOf(Math.min(...s.cell)); this.mast = 1e-4; return; }
    if (!home) { if (was >= 0.52 && was < 0.765) return put(); if (was < 0.765) { this.mast = Math.max(0, was - dt / 6); lid(0); return; } }
    const hand = home && [...g.players.values()].some((p) => p.deck && p.work === 'crane' && at(p, MLEVERS, 2.2)); this.mast += dt / (hand ? 6 : 12); if (this.mast > 0.3 && this.mast < 0.8) lid(1); if (this.mast > 0.52 && was <= 0.52 && s.lid[i] < 1) this.mast = 0.52; if (this.mast >= 0.765 && was < 0.765) put(); if (this.mast >= 0.845) lid(0); if (this.mast >= 1) this.mast = 0;
  }
  /** Is the crane busy over this upright tube? */
  over(i) { return this.mast > 0.25 && this.mast < 0.85 && this.tube === i; }

  // ---------- one step, before the boat moves ----------
  step(dt) {
    const g = this.g, s = g.sub; this.t += dt; const d = this.far; this.safe = d < SAFE_RANGE;
    this.hatch = clamp(this.hatch + (this.open ? dt : -dt) / 2.6, 0, 1); this.stepMast(dt);
    if (this.k === 'sea') {
      if ((this.lookT = (this.lookT ?? 0) - dt) <= 0) { this.lookT = 1; for (const p of portsOf(g.side)) if (p.id !== PORT.id && Math.hypot(p.x - s.x, p.z - s.z) < Math.min(760, d)) { g.goPort(p.id); this.armed = true; this.at = null; g.log(`${p.name} is close. We can moor there`, 'info'); break; } }
      if (this.call && (this.call -= dt) <= 0) { this.call = 0; g.nextPatrol(); }
      if (d > TUG_RANGE + 50 || this.t > 75 || (this.at && this.at.d > 30) || this.home || g.crew?.cmd === 'home') this.armed = true;
      if (this.armed && d < TUG_RANGE && s.depth < 1.5 && s.want < 1.5 && Math.abs(s.speed) < TUG_SPEED && (this.byHand ? this.tow : !g.at('helm')?.ai || this.home || this.call || g.crew?.cmd === 'home')) { this.tow = false; const [x, z] = toPort(s.x, s.z); this.k = 'in'; this.t = 0; this.from = { x, z, h: s.h }; this.dur = clamp(Math.hypot(x, z) / 5, 12, 26); g.emit('tugs'); g.log('Tugs have our lines', 'good'); }
      return;
    }
    Object.assign(s, { want: 0, speed: 0, turn: 0, silent: false, blow: 0, slide: 0 }); this.hint = null; this.tow = false;
    if (this.k === 'lines') { const e = ease(clamp(this.t / 7, 0, 1)), F = this.from, w = fromPort(F.x * (1 - e), F.z * (1 - e)); Object.assign(s, { x: w.x, z: w.z, h: wrap360(PORT.h + F.a * (1 - e)), throttle: 1 }); if (this.t >= 7.6) { this.moor(); g.log('Well parked, without a tug', 'good'); } return; }
    if (this.k === 'in') {
      const u = clamp(this.t / this.dur, 0, 1), e = ease(u), q = 1 - e, F = this.from, x = F.x * q * q - 84 * e * q, z = F.z * q * q, w = fromPort(x, z); Object.assign(s, { x: w.x, z: w.z, h: wrap360(F.h + wrap(PORT.h - F.h) * ramp(0, 0.62, u)), speed: u < 0.97 ? 2 : 0 }); if (this.next) s.depth = 15 * (1 - ramp(0.02, 0.2, u)); s.throttle = 1; if (u >= 1) this.moor(); return;
    }
    if (this.k === 'off') { if (this.mys % 1) { this.stepMys(dt); return; } if (this.mys !== (this.wantMys ? 1 : 0) && !this.next && g.mission?.k === 'mystic') { this.mys = 1; g.mystic.fit(true); } if (this.hatch <= 0 && this.t > 2.5 && !g.sub.lid.some(Boolean)) { if (this.alone) { this.alone = false; this.k = 'sea'; this.t = 0; this.armed = false; this.at = null; s.throttle = 1; g.emit('clear', { alone: 1 }); g.log('All lines are in. Push her off the quay', 'good'); return; } this.k = 'out'; this.t = 0; } s.throttle = 1; return; }
    if (this.k === 'out') {
      const u = clamp(this.t / 15, 0, 1), v = this.next ? clamp((this.t - 15) / 16, 0, 1) : 0, w = fromPort(-64 * ease(u) - 170 * v * v, 0); Object.assign(s, { x: w.x, z: w.z, h: wrap360(PORT.h - Math.PI / 2 * ramp(0.42, 1, u)), speed: 2 + v * 5 }); s.throttle = 1;
      if (this.next) { s.depth = 16 * ramp(0.5, 1, v); const men = [...g.players.values()].filter((q) => !q.ai); if (v >= 1 || (men.length && men.every((q) => q.sleep && q.slept > 2.5))) { g.own = this.next; g.setBoat(this.next); s.missiles = Math.max(0, hull.missiles - 2); this.k = 'in'; this.t = 0; this.dur = 34; this.from = { x: -234, z: 0, h: wrap360(PORT.h + Math.PI / 2) }; s.depth = 15; g.emit('arriving', { k: this.next }); g.log(`The ${BOATS[this.next].name} is coming in`, 'good'); } return; }
      if (u >= 1) { this.k = 'sea'; this.t = 0; this.armed = false; s.speed = 3; s.throttle = 3; g.emit('clear'); g.log('Clear of the harbour. She is yours', 'good'); } return;
    }
    // alongside
    this.stepMys(dt);
    if (this.haul && (this.haul.t += dt) > HAUL) this.haul = null; if (this.swap && !this.below) { const [id, k] = this.swap, p = g.players.get(id); this.swap = null; if (p) this.order(p, k); }
    s.x = PORT.x; s.z = PORT.z; s.h = PORT.h; if (s.throttle !== 1) { const pilot = g.at('helm'); if (s.throttle > 1 && (this.t > 1.5 || (pilot && !pilot.ai))) return this.castOff(); s.throttle = 1; }
    s.hull = Math.min(100, s.hull + dt * 2.4); s.battery = Math.min(100, s.battery + dt * 6); s.water = s.water.map((w) => Math.max(0, w - dt * 0.05)); if (g.hazards.length && (this.fixT += dt) > 3) { this.fixT = 0; g.hazards.shift(); }
    const need = this.need; if (!this.touched && !this.open && need && this.t > 2.5) { this.open = true; g.emit('hatch', { open: true }); } if (this.open && !this.touched && !need && !this.crane && this.hatch >= 1) { this.open = false; g.emit('hatch', { open: false }); }
    const hand = [...g.players.values()].find((p) => p.deck && p.work === 'crane' && at(p, LEVERS, 2.2)), was = this.crane;
    if ((need || was > 0.765) && (this.hatch >= 1 || was < 0.44 || was > 0.86)) { this.crane += dt / (hand ? 5.5 : 10); if (this.hatch < 1 && this.crane > 0.44 && was <= 0.44) this.crane = 0.44; if (this.crane > 0.5 && was <= 0.5 && [...g.players.values()].some((p) => p.lad === 'hatch')) this.crane = 0.5; if (was < 0.765 && this.crane >= 0.765) { const q = (s.rack[0] <= s.rack[1] ? [0, 1] : [1, 0]).find((a) => s.rack[a] < RACK && !g.trayBusy(a)) ?? -1; if (q < 0) { this.crane = 0.7649; return; } this.haul = { a: q, n: s.rack[q], t: 0 }; s.rack[q]++; g.emit('craned', { left: this.need }); g.log(`Torpedo below. ${g.reserve} in the racks`, 'good'); } if (this.crane >= 1) this.crane = 0; } else if (!need && was < 0.765) this.crane = 0;
    if (this.boxes.length) { this.carry += dt / 10; if (this.carry >= 1) { this.carry = 0; this.stow(this.boxes.shift()); } } else this.carry = 0;
    if (this.ready && !this.told) { this.told = true; g.emit('ready'); g.log('Loaded and ready for sea', 'good'); } if (!this.ready) this.told = false;
  }
  /** Is a torpedo in the hatch, or on its way from there to the racks? */
  get below() { return (this.crane > 0.5 && this.crane < 0.88) || (this.haul?.t < 3.6); }
  view() { const r = (v) => Math.round(v * 1000) / 1000; return { k: this.k, t: r(this.t), hatch: r(this.hatch), open: this.open, crane: r(this.crane), haul: this.haul ? [this.haul.a, this.haul.n, r(this.haul.t)] : null, below: this.below || undefined, need: this.need, mast: this.mast ? [r(this.mast), this.tube, this.can] : null, rockets: this.rockets, mys: r(this.mys), boxes: this.boxes, carry: r(this.carry), ready: this.ready, home: this.home, call: this.call > 900 ? 2 : this.call > 0 ? 1 : 0, id: PORT.id, file: this.file || undefined, next: this.next || undefined, hint: this.hint ?? undefined, tow: this.tow ? 1 : undefined, hand: this.k === 'sea' && this.byHand && this.far < TUG_RANGE + 40 ? 1 : undefined, safe: this.safe }; }
}
