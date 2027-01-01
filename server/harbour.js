// The home harbour: tugs, the loading hatch, the crane, stores and repairs.
import { PORT, SUB_REST, LADDER, clamp, wrap, wrap360, } from '../shared/world.js';
import { FULL, HATCH, HOLD, LEVERS, STACK, STORES, ROADS, TUG_RANGE, SAFE_RANGE, TUG_SPEED, toPort, fromPort } from '../shared/harbour.js';
const ease = (t) => t * t * (3 - 2 * t), ramp = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
const at = (p, q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r;

export class Harbour {
  /** k: sea (out on patrol), in (tugs bring her in), moored, off (lines are let go), out (tugs pull her clear) */
  constructor(g) { this.g = g; this.k = 'sea'; this.t = 0; this.hatch = 0; this.open = false; this.crane = 0; this.boxes = []; this.carry = 0; this.armed = true; this.home = false; this.call = 0; this.safe = false; this.fixT = 0; this.touched = false; }
  get need() { return Math.max(0, FULL - this.g.reserve); }
  get ready() { return this.k === 'moored' && !this.need && !this.boxes.length && !this.crane && this.g.sub.hull > 99; }
  get far() { const s = this.g.sub; return Math.hypot(s.x - ROADS.x, s.z - ROADS.z); }

  /** A new game begins alongside, with the last stores still on the quay. */
  begin() {
    const s = this.g.sub; Object.assign(s, { x: PORT.x, z: PORT.z, h: PORT.h, rack: [3, 3], missiles: 2, cm: 3 }); this.moor();
  }
  moor() {
    const g = this.g, s = g.sub; this.k = 'moored'; this.t = 0; this.touched = false; Object.assign(s, { x: PORT.x, z: PORT.z, h: PORT.h, speed: 0, turn: 0, throttle: 1, want: 0, rudder: 0, silent: false });
    if (s.battle) g.battle(false); this.boxes = ['food', ...(s.missiles < 6 ? ['missile'] : []), ...(s.cm < 6 ? ['cm'] : []), ...(s.missiles < 4 ? ['missile'] : []), 'parts']; this.carry = 0;
    if (this.home) { g.phase = 'won'; for (const p of g.players.values()) p.station = null; g.emit('won'); return; }
    g.emit('moored', { first: !g.patrol }); if (g.patrol) g.log('Moored at the home harbour', 'good');
    if (this.call) { this.call = 0; g.nextPatrol(); }
  }
  castOff() {
    const g = this.g; if (this.k !== 'moored') return; this.k = 'off'; this.t = 0; this.open = false; g.sub.throttle = 1; if (this.crane > 0.765) this.crane = 0; g.emit('castoff'); g.log('Casting off', 'good');
    for (const p of g.players.values()) if (p.deck) { this.drop(p); Object.assign(p, { top: false, deck: false, work: null, x: LADDER.x - 0.55, y: 0, z: LADDER.z }); g.emit('climb', { id: p.id, top: false }); if (!p.ai) g.emit('deny', { id: p.id, text: 'Casting off: everybody below' }); }
  }
  /** Mission done. Does she need the harbour before the next one? */
  wanted() { const g = this.g; return g.reserve + g.sub.tubes.filter(Boolean).length < 5 || g.sub.hull < 50; }

  // ---------- what players do with their hands ----------
  drop(p) { if (p.box) { this.boxes.push(p.box); p.box = null; } }
  act(p, a) {
    const g = this.g, no = (text) => g.emit('deny', { id: p.id, text }); if (!p.deck || p.down > 0) return;
    if (a === 'hatch' && at(p, HATCH, 2.6)) { if (this.k !== 'moored') return no('The loading hatch opens only in harbour'); if (this.open && this.crane > 0.5 && this.crane < 0.86) return no('There is a torpedo in the hatch'); this.open = !this.open; this.touched = true; g.emit('hatch', { open: this.open }); }
    if (a === 'grab' && !p.box && this.k === 'moored' && at(p, STACK, 3.2)) { if (this.boxes.length <= (this.carry > 0.25 ? 1 : 0)) return no('The dock hands have the last one'); p.box = this.boxes.pop(); g.emit('grab', { id: p.id, k: p.box }); }
    if (a === 'stow' && p.box && at(p, HOLD, 2.2)) { const k = p.box; p.box = null; this.stow(k, p); }
  }
  stow(k, p) {
    const g = this.g, s = g.sub; if (k === 'missile') s.missiles = Math.min(6, s.missiles + 2); if (k === 'cm') s.cm = 6; if (k === 'parts') s.hull = Math.min(100, s.hull + 20); if (k === 'food') for (const q of g.players.values()) { q.hp = 100; q.boost = Math.max(q.boost, 45); }
    g.emit('stow', { k }); g.log(`${p ? p.name + ': ' : ''}${STORES[k]} aboard`, 'good');
  }

  // ---------- one step, before the boat moves ----------
  step(dt) {
    const g = this.g, s = g.sub; this.t += dt; const d = this.far; this.safe = d < SAFE_RANGE;
    this.hatch = clamp(this.hatch + (this.open ? dt : -dt) / 2.6, 0, 1);
    if (this.k === 'sea') {
      if (this.call && (this.call -= dt) <= 0) { this.call = 0; g.nextPatrol(); }
      if (d > TUG_RANGE + 50 || this.t > 75 || this.home || g.crew?.cmd === 'home') this.armed = true;
      if (this.armed && d < TUG_RANGE && s.depth < 1.5 && s.want < 1.5 && Math.abs(s.speed) < TUG_SPEED && (!g.at('helm')?.ai || this.home || this.call || g.crew?.cmd === 'home')) { const [x, z] = toPort(s.x, s.z); this.k = 'in'; this.t = 0; this.from = { x, z, h: s.h }; this.dur = clamp(Math.hypot(x, z) / 5, 12, 26); g.emit('tugs'); g.log('Tugs have our lines', 'good'); }
      return;
    }
    Object.assign(s, { want: 0, speed: 0, turn: 0, silent: false, blow: 0 });
    if (this.k === 'in') {
      const u = clamp(this.t / this.dur, 0, 1), e = ease(u), q = 1 - e, F = this.from, x = F.x * q * q - 84 * e * q, z = F.z * q * q, w = fromPort(x, z); Object.assign(s, { x: w.x, z: w.z, h: wrap360(F.h + wrap(PORT.h - F.h) * ramp(0, 0.62, u)), speed: u < 0.97 ? 2 : 0 }); s.throttle = 1; if (u >= 1) this.moor(); return;
    }
    if (this.k === 'off') { if (this.hatch <= 0 && this.t > 2.5) { this.k = 'out'; this.t = 0; } s.throttle = 1; return; }
    if (this.k === 'out') {
      const u = clamp(this.t / 15, 0, 1), w = fromPort(-64 * ease(u), 0); Object.assign(s, { x: w.x, z: w.z, h: wrap360(PORT.h - Math.PI / 2 * ramp(0.42, 1, u)), speed: 2 }); s.throttle = 1;
      if (u >= 1) { this.k = 'sea'; this.t = 0; this.armed = false; s.speed = 3; s.throttle = 3; g.emit('clear'); g.log('Clear of the harbour. She is yours', 'good'); } return;
    }
    // alongside
    s.x = PORT.x; s.z = PORT.z; s.h = PORT.h; if (s.throttle !== 1) { const pilot = g.at('helm'); if (s.throttle > 1 && (this.t > 1.5 || (pilot && !pilot.ai))) return this.castOff(); s.throttle = 1; }
    s.hull = Math.min(100, s.hull + dt * 2.4); s.battery = Math.min(100, s.battery + dt * 6); s.water = s.water.map((w) => Math.max(0, w - dt * 0.05)); if (g.hazards.length && (this.fixT += dt) > 3) { this.fixT = 0; g.hazards.shift(); }
    const need = this.need; if (!this.touched && !this.open && need && this.t > 2.5) { this.open = true; g.emit('hatch', { open: true }); } if (this.open && !this.touched && !need && !this.crane && this.hatch >= 1) { this.open = false; g.emit('hatch', { open: false }); }
    const hand = [...g.players.values()].find((p) => p.deck && p.work === 'crane' && at(p, LEVERS, 2.2)), was = this.crane;
    if ((need || was > 0.765) && (this.hatch >= 1 || was < 0.44 || was > 0.86)) { this.crane += dt / (hand ? 5.5 : 10); if (this.hatch < 1 && this.crane > 0.44 && was <= 0.44) this.crane = 0.44; if (was < 0.765 && this.crane >= 0.765) { const q = s.rack[0] <= s.rack[1] ? 0 : 1; s.rack[q]++; g.emit('craned', { left: this.need }); g.log(`Torpedo below. ${g.reserve} in the racks`, 'good'); } if (this.crane >= 1) this.crane = 0; } else if (!need && was < 0.765) this.crane = 0;
    if (this.boxes.length) { this.carry += dt / 10; if (this.carry >= 1) { this.carry = 0; this.stow(this.boxes.shift()); } } else this.carry = 0;
    if (this.ready && !this.told) { this.told = true; g.emit('ready'); g.log('Loaded and ready for sea', 'good'); } if (!this.ready) this.told = false;
  }
  view() { const r = (v) => Math.round(v * 1000) / 1000; return { k: this.k, t: r(this.t), hatch: r(this.hatch), open: this.open, crane: r(this.crane), need: this.need, boxes: this.boxes, carry: r(this.carry), ready: this.ready, home: this.home, call: this.call > 0 ? 1 : 0, safe: this.safe }; }
}
