import {
  clamp, lerp, wrap, wrap360, fwd, bearingTo, turnToward, WORLD_R, SUB_REST, PERISCOPE_LIMIT, PERISCOPE_DEPTH, FIRE_LIMIT,
  CRUSH_DEPTH, MAX_DEPTH, PATROLS, WEATHER, SHIP_TYPES, ROOMS, DOORS, roomAt, groundHeight, waveHeight,
  STATIONS, SEATS, TUBES, SPOTS, LEAK_SLOTS, FIRE_SLOTS, SYSTEMS, LADDER, BRIDGE_Y, DECK_Y, HULL, onHull, MAST, SAIL_TOP, RACK, LOAD_STEPS,
} from '../shared/world.js';
import { Crew, ORDERS } from './crew.js';
import { Harbour } from './harbour.js';
import { HATCH, SIDE, calmAt, collideDeck } from '../shared/harbour.js';
import { MISSIONS } from '../shared/missions.js';
import * as Mission from './missions.js';

const TELEGRAPH = [-2.5, 0, 2.5, 5, 8, 11];  // astern, stop, slow, half, full, flank (m/s, surfaced)
export const TORP_SPEED = 21;
const TORP_RANGE = 1500;
const SHELL_SPEED = 130;
const MISSILE_SPEED = 75, MISSILE_RANGE = 1400, CREW_MISSILES = 4;
const ETORP_SPEED = 16, ETORP_LIFE = 62;          // enemy homing torpedo
const DECOYS = 6, DECOY_LIFE = 24;
const G = 9.8;
const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);

export class Game {
  constructor({ rng = Math.random, calm = false, crew = false, train = false, home = false } = {}) {
    this.homeport = home;        // starts and ends alongside in the harbour
    this.school = train;         // starts with the training trip
    this.rng = rng;
    this.calm = calm;            // tests: hits only cost hull
    this.crew = crew ? new Crew(this) : null;   // sailors worked by the computer
    this.players = new Map();
    this.events = [];
    this.time = 0;
    this.nextId = 1;
    this.restart();
  }

  rand(a, b) { return a + (b - a) * this.rng(); }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  emit(e, data = {}) { this.events.push({ e, ...data }); }
  log(text, kind = 'info') { this.emit('log', { text, kind }); }

  restart() {
    this.phase = 'play';
    this.reason = '';
    this.patrol = 0;
    this.tons = 0;
    this.sunk = 0;
    this.stats = { fired: 0, hits: 0, repairs: 0 };
    this.ships = []; this.torps = []; this.charges = []; this.shells = []; this.missiles = []; this.etorps = []; this.decoys = [];
    this.hazards = []; this.contacts = new Map(); this.crates = []; this.rafts = []; this.shots = [];
    this.waypoint = null;
    this.sub = {
      x: 0, z: 0, y: SUB_REST, depth: 0, h: 0, speed: 0, vy: 0, turn: 0, pitch: 0, roll: 0,
      throttle: 1, rudder: 0, want: 0, silent: false, battle: false, battleAuto: false,
      hull: 100, battery: 100, oxygen: 100, air: 100,
      tubes: [1, 1, 1, 1], rack: [4, 4], missiles: CREW_MISSILES, cm: DECOYS,
      // each tube: step 0 loaded, 1 open the breech, 2 torpedo onto the tray, 3 ram, 4 cable, 5 shut the breech. wet: flooded with the outer door open
      tb: [0, 1, 2, 3].map(() => ({ step: 0, k: 0, run: false, wet: 0, open: false, shot: null, from: 0 })),
      mbt: 0, pump: false, scope: 0,
      water: [0, 0, 0, 0], doors: [true, true, true], ping: 0, scopeUp: false,
    };
    this.harbour = this.homeport ? new Harbour(this) : null;
    this.auto = null; this.crew?.reset();
    this.hunted = 0; this.doorT = [0, 0, 0]; this.peaceT = 0; this.battleT = 0;
    this.drop = 0;
    for (const p of [...this.players.values()]) if (p.ai) this.players.delete(p.id); else this.spawnPlayer(p);
    this.crew?.fill();
    this.train = null; if (this.crew) this.crew.passive = false;
    if (this.school) { this.school = false; this.train = new Mission.Training(this); if (this.crew) this.crew.passive = true; this.convoy = { h: 0, v: 0 }; this.anchor = { x: 0, z: 0 }; this.report = null; this.killed = 0; this.goal = 1; return; }
    this.harbour?.begin(); this.nextPatrol();
  }

  // ---------- crew ----------
  get humans() { return [...this.players.values()].filter((p) => !p.ai); }
  get reserve() { return this.sub.rack[0] + this.sub.rack[1]; }
  /** A player comes aboard as one of the six sailors, and takes over where that sailor stood. */
  addPlayer(id, name, like) {
    const used = new Set(this.humans.map((p) => p.color));
    let color = Number.isInteger(like) && like >= 0 && like < 6 && !used.has(like) ? like : 0; while (used.has(color)) color++;
    const p = { id, name, color };
    this.spawnPlayer(p);
    const ai = this.crew?.who(color);
    if (ai) { this.crew.yield(ai); if (!ai.top && !(ai.down > 0)) Object.assign(p, { x: ai.x, z: ai.z, yaw: ai.yaw }); this.players.delete(ai.id); }
    this.players.set(id, p);
    this.log(`${name} came aboard`, 'good');
    return p;
  }
  spawnPlayer(p) {
    Object.assign(p, {
      x: 0.2 + (p.color % 2) * 0.5, y: 0, z: 0.3 + Math.floor(p.color / 2) * 0.55, yaw: 0, pitch: 0, top: false, deck: false, box: null,
      station: null, seat: null, job: null, stuck: 0, hp: 100, down: 0, work: null, move: 0, boost: 0, input: {},
    });
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.harbour?.drop(p); this.players.delete(id);
    this.log(`${p.name} left the boat`);
    if (this.crew && !p.ai) this.crew.add(p.color);
  }
  at(station) { for (const p of this.players.values()) if (p.station === station) return p; return null; }
  sitting(seat) { for (const p of this.players.values()) if (p.seat === seat) return p; return null; }

  /**
   * Battle stations. Doors stay shut, hands move faster and the tubes are loaded quicker, but running feet are heard in the water.
   * Without a player it is the hunt itself that sounds the alarm, and that one ends by itself.
   */
  battle(on, p) {
    const s = this.sub; if (s.battle === on) return;
    s.battle = on; s.battleAuto = on && !p; this.peaceT = 0;
    if (on) for (let i = 0; i < 3; i++) this.doorT[i] = Math.min(this.doorT[i], 0.6 + i * 0.35);
    this.emit('battle', { on, auto: !p }); this.log(on ? `${p ? p.name + ': b' : 'B'}attle stations!` : `${p ? p.name + ': s' : 'S'}ecure from battle stations`, on ? 'bad' : 'good');
  }
  stepBattle(dt) {
    const s = this.sub; if (!s.battle) return;
    for (let i = 0; i < 3; i++) {      // a door left open is pulled shut once everybody is through
      if (!s.doors[i] || [...this.players.values()].some((p) => !p.top && Math.abs(p.z - DOORS[i]) < 1.2 && Math.abs(p.x) < 1)) { this.doorT[i] = Math.max(this.doorT[i], 1.2); continue; }
      if ((this.doorT[i] -= dt) <= 0) { s.doors[i] = false; this.doorT[i] = 1.2; this.emit('door', { i, open: false }); }
    }
    this.peaceT = this.hunted > 0 || this.etorps.length || this.charges.length ? 0 : this.peaceT + dt;
    if (s.battleAuto && this.peaceT > 12) this.battle(false);
  }

  near(p, s, r = 1.9) { return Math.hypot(p.x - s.x, p.z - s.z) <= r; }

  /** Apply one message from a client. Everything here is untrusted. */
  input(id, m) {
    const p = this.players.get(id);
    if (!p || !m) return;
    const s = this.sub;
    switch (m.t) {
      case 'move': {
        if (p.down > 0) return;
        p.yaw = finite(m.yaw); p.pitch = clamp(finite(m.pitch), -1.55, 1.55);
        p.move = clamp(finite(m.mv), 0, 2);
        if (p.station || p.seat) return;
        if (p.deck) { const h = this.harbour, [x, z, y] = collideDeck(clamp(finite(m.x), -3, 30), clamp(finite(m.z), -50, 65), p.x, p.z, h?.k === 'moored', h?.hatch ?? 0); p.x = x; p.z = z; p.y = clamp(finite(m.y), y - 0.1, y + 1.2); return; }
        p.x = clamp(finite(m.x), -3, 3); p.z = clamp(finite(m.z), -20, 20); p.y = clamp(finite(m.y), 0, 9);
        return;
      }
      case 'use': return this.useStation(p, m.s);
      case 'sit': return this.sit(p, m.s);
      case 'leave': if (p.seat) this.stand(p); p.station = null; p.input = {}; return;
      case 'order': {         // a player tells the crew what to do
        if (!this.crew || this.phase !== 'play') return;
        if (m.k === 'fire') { this.crew.hold = !this.crew.hold; this.emit('bell'); return this.log(`${p.name}: ${this.crew.hold ? 'Hold your fire' : 'Weapons free'}`, 'good'); }
        if (!Object.hasOwn(ORDERS, m.k)) return;
        if (m.k === 'way' && !this.waypoint) return this.emit('deny', { id: p.id, text: 'Set a waypoint on the nav chart first' });
        this.crew.cmd = m.k; this.crew.t = 0; this.emit('bell'); return this.log(`${p.name}: ${ORDERS[m.k]}`, 'good');
      }
      case 'battle':
        if (this.phase !== 'play' || p.down > 0 || this.battleT > this.time) return;
        this.battleT = this.time + 1.5; return this.battle(!s.battle, p);
      case 'climb': return this.climb(p, m.to);
      case 'dock': return this.harbour?.act(p, m.a);
      case 'door': {
        const i = m.i | 0;
        if (i < 0 || i > 2 || p.top || Math.abs(p.z - DOORS[i]) > 2.4) return;
        s.doors[i] = !s.doors[i];
        return this.emit('door', { i, open: s.doors[i] });
      }
      case 'coffee':
        if (p.top || !this.near(p, SPOTS.coffee, 2.4)) return;
        p.boost = 45; p.hp = Math.min(100, p.hp + 40); return this.emit('coffee', { id });
      case 'work': return void (p.work = typeof m.k === 'string' ? m.k.slice(0, 24) : null);
      case 'keys': {        // held axes from a station, each -1..1
        p.input = { x: clamp(finite(m.x), -1, 1), y: clamp(finite(m.y), -1, 1) };
        return;
      }
      case 'act': return this.stationAction(p, m);
      case 'chat': {
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (text) this.emit('chat', { name: p.name, color: p.color, text });
        return;
      }
      case 'restart': if (this.phase !== 'play') this.restart(); return;
    }
  }

  useStation(p, key) {
    const st = Object.hasOwn(STATIONS, key) ? STATIONS[key] : null;
    if (!st || p.down > 0 || !!st.top !== p.top || p.deck || !this.near(p, st, 2.6)) return;
    this.relieve(p, key);
    if (this.at(key)) return this.emit('deny', { id: p.id, text: `${this.at(key).name} is using the ${st.name.toLowerCase()}` });
    const on = this.sitting(key); if (on && on !== p) return this.emit('deny', { id: p.id, text: `${on.name} is sitting there` });
    p.seat = null; p.station = key; p.input = {}; p.x = st.seat[0]; p.z = st.seat[2]; p.y = st.top ? BRIDGE_Y : 0;
  }

  sit(p, key) {
    const q = Object.hasOwn(SEATS, key) ? SEATS[key] : null;
    if (!q || p.down > 0 || p.top || p.station || p.seat || !this.near(p, q, 2.2)) return;
    this.relieve(p, key);
    const on = this.sitting(key) || this.at(key); if (on) return this.emit('deny', { id: p.id, text: `${on.name} is sitting there` });
    Object.assign(p, { seat: key, x: q.x, y: 0, z: q.z, move: 0, work: null });
  }
  /** The computer's sailors give their place to a player. */
  relieve(p, key) { const on = this.at(key) || this.sitting(key); if (on?.ai && !p.ai) { this.crew.yield(on); this.crew.left[key] = this.time; } }
  stand(p) { const q = SEATS[p.seat]; p.seat = null; p.x = q.out[0]; p.z = q.out[1]; }

  climb(p, to) {
    const s = this.sub, h = this.harbour;
    if (p.down > 0 || p.station || p.seat) return;
    if (p.deck) {
      if (to === 'hatch' && h?.open && h.hatch > 0.9 && this.near(p, HATCH, 2.6)) { if (h.crane > 0.5 && h.crane < 0.88) return this.emit('deny', { id: p.id, text: 'A torpedo is coming down there' }); h.drop(p); Object.assign(p, { top: false, deck: false, x: 0, y: 0, z: -12.5 }); } else if (to === 'bridge' && this.near(p, SIDE, 2)) { h?.drop(p); Object.assign(p, { deck: false, x: 0, y: BRIDGE_Y, z: -2.9 }); } else return;
    } else if (p.top && to === 'deck') {
      if (Math.abs(s.speed) > 4.5 && h?.k !== 'in') return this.emit('deny', { id: p.id, text: 'Too fast to walk on deck: slow down first' });
      Object.assign(p, { deck: true, x: SIDE.x, y: DECK_Y - 0.36, z: SIDE.z });
    } else if (!p.top && to === 'hatch') {
      if (!h?.open || h.hatch < 0.9 || !this.near(p, { x: 0.5, z: -12.5 }, 2)) return;
      if (h.crane > 0.5 && h.crane < 0.88) return this.emit('deny', { id: p.id, text: 'A torpedo is coming down there' });
      Object.assign(p, { top: true, deck: true, x: 0, y: DECK_Y, z: -11.9 });
    } else if (p.top) {
      if (!this.near(p, SPOTS.ladderTop, 3)) return;
      Object.assign(p, { top: false, x: LADDER.x - 0.55, y: 0, z: LADDER.z });
    } else {
      if (!this.near(p, SPOTS.ladderIn, 2)) return;
      if (s.depth > 1.2) return this.emit('deny', { id: p.id, text: 'Hatch locked: surface first' });
      Object.assign(p, { top: true, x: 0, y: BRIDGE_Y, z: -2.9 });
    }
    this.emit('climb', { id: p.id, top: p.top, deck: p.deck });
  }

  stationAction(p, m) {
    const s = this.sub, a = m.a;
    if (this.phase !== 'play') return;
    if (a === 'decoy' && ['helm', 'ballast', 'sonar', 'weapons'].includes(p.station)) return this.launchDecoy(p);
    switch (p.station) {
      case 'helm':
        if (a === 'up') s.throttle = Math.min(5, s.throttle + 1);
        if (a === 'down') s.throttle = Math.max(0, s.throttle - 1);
        if (a === 'silent') { s.silent = !s.silent; this.log(s.silent ? 'Silent running' : 'Normal running'); }
        if (a === 'up' || a === 'down') this.emit('bell');
        break;
      case 'ballast':
        if (a === 'preset') { s.want = [0, PERISCOPE_DEPTH, 40, 80][clamp(m.v | 0, 0, 3)]; this.emit('order', { depth: s.want }); }
        if (a === 'depth') { s.want = clamp(finite(m.v), 0, MAX_DEPTH); this.emit('order', { depth: Math.round(s.want) }); }
        if (a === 'pump') {
          if (!s.pump && s.depth > PERISCOPE_LIMIT) { this.emit('deny', { id: p.id, text: 'The sea is stronger than the pump down here: come up to pump out' }); break; }
          s.pump = !s.pump; this.log(s.pump ? 'Drain pump running' : 'Drain pump stopped');
        }
        if (a === 'blow') {
          if (s.air < 60) { this.emit('deny', { id: p.id, text: 'Not enough compressed air: surface to refill' }); break; }
          s.air -= 60; s.want = 0; s.vy = Math.max(s.vy, 2.5); s.blow = 9; s.pump = false;
          this.emit('blow'); this.log('Emergency blow!', 'warn');
        }
        break;
      case 'sonar': if (a === 'ping') this.ping(p); break;
      case 'periscope': if (a === 'mark') this.mark(p, finite(m.b), clamp(finite(m.tol, 0.03), 0.005, 0.06)); break;
      case 'lookout': if (a === 'mark') this.mark(p, finite(m.b), clamp(finite(m.tol, 0.03), 0.005, 0.06)); break;
      case 'weapons': if (a === 'ready') this.readyTube(p, m.tube | 0);
        if (a === 'missile') this.launchMissile(p, m.target | 0);
        if (a === 'fire') this.fire(p, m.tube | 0, m.target | 0, clamp(finite(m.off), -0.5, 0.5)); break;
      case 'nav':
        if (a === 'way') this.waypoint = { x: clamp(finite(m.x), -WORLD_R, WORLD_R), z: clamp(finite(m.z), -WORLD_R, WORLD_R) };
        if (a === 'clear') this.waypoint = null;
        break;
    }
  }

  // ---------- finding things ----------
  track(ship, src, q, jitter = 0) {
    const old = this.contacts.get(ship.id);
    const f = fwd(ship.h);
    const c = {
      id: ship.id, type: src === 'sonar' && !(old && old.seen) && ship.type !== 'hunter' ? null : ship.type, seen: (old && old.seen) || src !== 'sonar',
      x: ship.x + this.rand(-jitter, jitter), z: ship.z + this.rand(-jitter, jitter),
      vx: f.x * ship.speed, vz: f.z * ship.speed, q, src,
    };
    if (old && old.q > q) { old.q = Math.min(1, old.q + 0.02); return old; }
    this.contacts.set(ship.id, c);
    return c;
  }

  ping(p) {
    const s = this.sub;
    if (s.ping > 0) return;
    if (this.broken('sonar')) return this.emit('deny', { id: p.id, text: 'Sonar set is broken: repair it' });
    s.ping = 6;
    this.emit('ping', { own: true, x: s.x, z: s.z });
    let n = 0;
    for (const sh of this.ships) {
      const d = Math.hypot(sh.x - s.x, sh.z - s.z);
      if (sh.sink > 0 || d > 1300) continue;
      n++; this.track(sh, 'ping', 0.85, 6);
      if (sh.type === 'destroyer' && d < 1100) { sh.alert = Math.min(1.5, sh.alert + 0.75); sh.lx = s.x + this.rand(-60, 60); sh.lz = s.z + this.rand(-60, 60); }
      if (sh.type === 'hunter') sh.alert = Math.min(1.3, sh.alert + 0.5);
    }
    this.log(n ? `Ping: ${n} contact${n > 1 ? 's' : ''}` : 'Ping: nothing out there');
  }

  mark(p, bearing, tol) {
    const s = this.sub;
    if (p.station === 'periscope' && !s.scopeUp) return this.emit('deny', { id: p.id, text: this.broken('periscope') ? 'The periscope is broken: repair it' : 'Raise the periscope first' });
    let best = null, bd = 1e9;
    for (const sh of this.ships) {
      if (sh.sink > 0 || sh.type === 'hunter') continue;
      const d = Math.hypot(sh.x - s.x, sh.z - s.z);
      if (d > this.weather.sight) continue;
      const off = Math.abs(wrap(bearingTo(s.x, s.z, sh.x, sh.z) - bearing));
      const allow = tol + Math.atan2(SHIP_TYPES[sh.type].len * 0.5, d);
      if (off < allow && d < bd) { best = sh; bd = d; }
    }
    if (!best) return this.emit('deny', { id: p.id, text: 'No ship under the crosshair' });
    this.contacts.delete(best.id);
    this.track(best, 'visual', 1);
    this.emit('mark', { id: best.id, by: 'eye' }); Mission.photo(this, best, bd, p);
    this.log(`Marked: ${SHIP_TYPES[best.type].name}, ${Math.round(bd / 10) * 10} m`, 'good');
  }

  // ---------- weapons ----------
  /** Course that makes a torpedo meet a target with constant velocity. */
  static solve(sx, sz, c, speed = TORP_SPEED) {
    const dx = c.x - sx, dz = c.z - sz;
    const a = c.vx * c.vx + c.vz * c.vz - speed * speed, b = 2 * (dx * c.vx + dz * c.vz), k = dx * dx + dz * dz;
    const disc = b * b - 4 * a * k;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (!(t > 0)) return null;
    return { t, x: c.x + c.vx * t, z: c.z + c.vz * t, h: bearingTo(sx, sz, c.x + c.vx * t, c.z + c.vz * t) };
  }

  fire(p, tube, targetId, off) {
    const s = this.sub;
    const deny = (text) => this.emit('deny', { id: p.id, text });
    if (tube < 0 || tube > 3) return;
    if (!s.tubes[tube]) return deny(`Tube ${tube + 1} is empty: load it in the torpedo room`);
    if (s.depth > FIRE_LIMIT) return deny(`Too deep to fire: come up to ${FIRE_LIMIT} m`);
    const T = s.tb[tube], c0 = this.contacts.get(targetId);
    if (T.shot) return;
    if (c0) { const q = fwd(s.h), sol = Game.solve(s.x + q.x * HULL.bow, s.z + q.z * HULL.bow, c0); if (sol && Math.abs(wrap(sol.h - s.h)) > 2.1) return deny('Target is behind us: turn the boat'); }
    T.shot = { target: targetId, off }; this.openTube(tube);
  }
  /** Flood the tube, make the pressure equal and open the outer door. A tube that is ready fires at once. */
  openTube(i) { const T = this.sub.tb[i]; if (T.open) return; T.open = true; this.emit('flood', { tube: i }); }
  readyTube(p, i) {
    const s = this.sub; if (!(i >= 0 && i < 4) || s.tb[i].shot) return;
    if (!s.tubes[i]) return this.emit('deny', { id: p.id, text: `Tube ${i + 1} is empty` });
    if (s.tb[i].open) s.tb[i].open = false; else this.openTube(i);
  }
  stepTubes(dt) {
    const s = this.sub;
    s.tb.forEach((T, i) => {
      T.wet = clamp(T.wet + (T.open ? dt / 2.6 : -dt / 2.2), 0, 1);
      if (T.shot && T.wet >= 1) { const q = T.shot; T.shot = null; if (s.tubes[i] && s.depth <= FIRE_LIMIT) this.shoot(i, q.target, q.off); }
    });
  }
  /** The torpedo leaves from its own tube: odd numbers to port, even numbers to starboard. */
  shoot(tube, targetId, off) {
    const s = this.sub, T = s.tb[tube];
    let h = s.h + off;
    const f = fwd(s.h), side = Math.sign(TUBES[tube].x) * 2.1, ox = s.x + f.x * (HULL.bow - 7) - f.z * side, oz = s.z + f.z * (HULL.bow - 7) + f.x * side;
    const c = this.contacts.get(targetId);
    if (c) {
      const sol = Game.solve(ox, oz, c);
      if (sol) {
        h = sol.h + off + (1 - c.q) * 0.16 * this.rand(-1, 1);
      }
    }
    s.tubes[tube] = 0; Object.assign(T, { step: 1, k: 0, run: false, open: false });
    this.stats.fired++;
    this.torps.push({ id: this.nextId++, x: ox, z: oz, y: Math.min(-2.6, s.y + (TUBES[tube].y > 1.2 ? 0.5 : -0.5)), h: s.h, want: h, run: 0, deep: this.ships.some((q) => q.id === targetId && q.type === 'hunter') ? targetId : 0 });
    this.emit('launch', { tube, target: targetId });
    this.log(`Tube ${tube + 1} fired`, 'good');
    for (const sh of this.ships) {
      if (sh.type === 'destroyer' && Math.hypot(sh.x - s.x, sh.z - s.z) < 420) this.alertShip(sh, 0.35, 70);
    }
  }

  /** Anti-ship missile: leaves the tube in a capsule, breaks the surface and skims the waves. Strong, rare and very visible. */
  launchMissile(p, targetId) {
    const s = this.sub, deny = (text) => this.emit('deny', { id: p.id, text });
    const c = this.contacts.get(targetId), sh = this.ships.find((q) => q.id === targetId && !q.sink);
    if (s.missiles <= 0) return deny('No missiles left: pick up supplies');
    if (s.depth > FIRE_LIMIT) return deny(`Too deep to launch: come up to ${FIRE_LIMIT} m`);
    if (!c || !sh) return deny('A missile needs a target on the chart');
    if (sh.type === 'hunter') return deny('A missile cannot reach a submarine under water');
    if (Math.hypot(c.x - s.x, c.z - s.z) > MISSILE_RANGE) return deny('Target is out of range');
    if (this.missiles.length) return deny('Wait for the missile in the air');
    s.missiles--; this.stats.fired++;
    const f = fwd(s.h);
    this.missiles.push({ id: this.nextId++, target: sh.id, x: s.x + f.x * (HULL.bow + 4), z: s.z + f.z * (HULL.bow + 4), y: s.y, h: s.h, p: 1.2, run: 0, air: 0 });
    this.emit('launch', { tube: -1, target: sh.id }); this.log('Missile away', 'good');
    for (const q of this.ships) if (q.type === 'destroyer' && Math.hypot(q.x - s.x, q.z - s.z) < 1100) this.alertShip(q, 0.8, 60);
  }
  stepMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const q = this.missiles[i], f = fwd(q.h), sh = this.ships.find((o) => o.id === q.target && !o.sink);
      if (q.y < 0 && !q.air) { q.y += 14 * dt; q.x += f.x * 5 * dt; q.z += f.z * 5 * dt; if (q.y >= 0) { q.air = 0.001; this.emit('ignite2', { x: q.x, z: q.z }); } continue; }
      q.air += dt; const v = Math.min(MISSILE_SPEED, 18 + q.air * 30), want = q.air < 1.2 ? 1.1 : clamp((9 - q.y) * 0.05, -0.5, 0.3);
      q.p += clamp(want - q.p, -dt * 1.6, dt * 1.6); q.y = Math.max(3, q.y + Math.sin(q.p) * v * dt);
      if (sh && q.air > 0.8) q.h = turnToward(q.h, bearingTo(q.x, q.z, sh.x, sh.z), dt * 1.5);
      q.x += f.x * Math.cos(q.p) * v * dt; q.z += f.z * Math.cos(q.p) * v * dt; q.run += v * dt;
      let gone = q.run > MISSILE_RANGE * 1.5 || groundHeight(q.x, q.z) > q.y;
      // close-in guns on an alert destroyer can shoot it down
      if (!gone && !q.dodged) for (const d of this.ships) if (d.type === 'destroyer' && !d.sink && d.mode === 'hunt' && Math.hypot(d.x - q.x, d.z - q.z) < 220) {
        q.dodged = true; if (this.rng() < 0.3) { this.emit('boom', { kind: 'shell', x: q.x, y: q.y, z: q.z }); this.log('Missile shot down', 'warn'); this.emit('shot'); gone = true; } break;
      }
      if (!gone) for (const o of this.ships) {
        if (o.sink > 0 || o.type === 'hunter') continue;
        const T = SHIP_TYPES[o.type], g = fwd(o.h), dx = q.x - o.x, dz = q.z - o.z;
        if (q.y < 16 && Math.abs(dx * g.x + dz * g.z) < T.len / 2 && Math.abs(dx * -g.z + dz * g.x) < T.beam / 2 + 1.5) {
          this.stats.hits++; this.emit('boom', { kind: 'missile', x: q.x, y: q.y, z: q.z }); this.log('Missile hit!', 'good'); this.hurtShip(o, 100); gone = true; break;
        }
      }
      if (gone) this.missiles.splice(i, 1);
    }
  }

  alertShip(sh, amount, err) {
    sh.alert = Math.min(1.5, sh.alert + amount);
    sh.lx = this.sub.x + this.rand(-err, err); sh.lz = this.sub.z + this.rand(-err, err);
  }

  hurtShip(sh, dmg, x, y, z) {
    if (sh.sink > 0) return;
    sh.hp -= dmg;
    for (const o of this.ships) { o.panic = 40; if (o.type === 'destroyer' && Math.hypot(o.x - sh.x, o.z - sh.z) < 800) this.alertShip(o, 0.55, 130); }
    if (sh.hp > 0) return;
    sh.sink = 0.001; sh.list = this.rand(-1, 1); sh.trim = this.pick([-1, 1]) * this.rand(0.5, 1);
    this.contacts.delete(sh.id);
    const T = SHIP_TYPES[sh.type];
    this.tons += T.tons; this.sunk++; { const k = MISSIONS[this.patrol]?.k; if (k === 'hunter' ? sh.type === 'hunter' : k === 'convoy' || !k) this.killed++; }
    this.emit('sunk', { type: sh.type, x: Math.round(sh.x), z: Math.round(sh.z), tons: T.tons });
    this.log(`${T.name} sunk! +${T.tons.toLocaleString('en-US')} tons`, 'good');
    if (this.rng() < 0.7) this.addCrate(sh.x + this.rand(-25, 25), sh.z + this.rand(-25, 25));
  }

  // ---------- damage to the boat ----------
  broken(sys) { return this.hazards.some((h) => h.type === 'broken' && h.sys === sys); }
  addHazard(type, slot) {
    if (type === 'broken') {
      const free = Object.keys(SYSTEMS).filter((k) => !this.broken(k));
      const sys = slot ?? (free.length ? this.pick(free) : null);
      if (!sys || this.broken(sys)) return null;
      const h = { id: this.nextId++, type, sys, ...SYSTEMS[sys], room: roomAt(SYSTEMS[sys].z), fix: 0 };
      this.hazards.push(h); this.log(`${SYSTEMS[sys].name} is broken`, 'bad'); this.emit('spark', { x: h.x, y: h.y, z: h.z, sys });
      return h;
    }
    const slots = type === 'leak' ? LEAK_SLOTS : FIRE_SLOTS;
    const taken = new Set(this.hazards.filter((h) => h.type === type).map((h) => h.slot));
    const free = slots.map((_, i) => i).filter((i) => !taken.has(i));
    if (slot === undefined) { if (!free.length) return null; slot = this.pick(free); } else if (taken.has(slot)) return null;
    const h = { id: this.nextId++, type, slot, ...slots[slot], room: roomAt(slots[slot].z), fix: 0, size: type === 'fire' ? 0.5 : 1 };
    this.hazards.push(h);
    this.log(`${type === 'leak' ? 'Pipe burst' : 'Fire'} in the ${ROOMS[h.room].name.toLowerCase()}`, 'bad');
    this.emit(type === 'leak' ? 'burst' : 'ignite', { x: h.x, y: h.y, z: h.z, room: h.room });
    return h;
  }
  /** The nearest free place to a point along the boat, so a hit forward leaks forward. */
  slotNear(type, z) { const taken = new Set(this.hazards.filter((h) => h.type === type).map((h) => h.slot)), list = (type === 'leak' ? LEAK_SLOTS : FIRE_SLOTS).map((q, i) => ({ i, d: Math.abs(q.z - z) + this.rng() * 3 })).filter((q) => !taken.has(q.i)).sort((a, b) => a.d - b.d); return list[0]?.i; }
  /** Something hit us. z: where along the boat (bow is negative). Nothing breaks by itself. */
  damageSub(dmg, why, z = this.rand(-15, 15)) {
    const s = this.sub;
    if (this.phase !== 'play') return;
    s.hull = Math.max(0, s.hull - dmg);
    this.emit('hit', { dmg });
    if (!this.calm) {
      const leaks = Math.floor(dmg / 9 + this.rng() * 0.9); z = clamp(z, -16, 16);
      for (let i = 0; i < Math.min(leaks, 3); i++) { const q = this.slotNear('leak', z); if (q !== undefined) this.addHazard('leak', q); }
      if (this.rng() < dmg / 42) { const q = this.slotNear('fire', z); if (q !== undefined) this.addHazard('fire', q); }
      if (this.rng() < dmg / 32) this.addHazard('broken');
    }
    if (s.hull <= 0) this.lose(why);
  }
  lose(reason) {
    if (this.phase !== 'play') return;
    this.phase = 'lost'; this.reason = reason;
    for (const p of this.players.values()) p.station = null;
    this.emit('lost', { reason });
  }

  // ---------- patrols ----------
  /** How sharp the enemy is: patrol 1 is for learning, full strength from patrol 4. */
  get skill() { return Math.min(0.7, 0.5 + this.patrol * 0.05); }
  get weather() { return WEATHER[(Math.max(1, this.patrol) - 1) % WEATHER.length]; }

  nextPatrol() {
    this.patrol++;
    this.killed = 0;
    this.calmT = this.patrol === 1 ? 6 : 14;
    this.ships = this.ships.filter((s) => s.sink > 0);
    this.contacts.clear();
    const crew = Math.max(1, this.humans.length), n = this.patrol, M = MISSIONS[n];
    this.goal = M.goal; this.rafts = []; this.shots = [];
    if (M.k !== 'convoy') Mission.begin(this); else this.spawnConvoy(this.goal + 1, clamp((n > 2 ? 1 : 0) + (crew > 2 ? 1 : 0) + (n === PATROLS ? 1 : 0), 1, 3));
    if (n === PATROLS) Mission.hunter(this, { x: this.anchor.x + fwd(this.convoy.h).x * 120, z: this.anchor.z + fwd(this.convoy.h).z * 120 });
    this.emit('patrol', { n, k: M.k, goal: this.goal, weather: this.weather.name });
    for (let i = 0; i < 2; i++) {
      const a = this.rng() * 6.28, d = this.rand(220, 480);
      this.addCrate(this.sub.x + Math.sin(a) * d, this.sub.z + Math.cos(a) * d);
    }
  }

  clearWater(x, z, r = 60) {
    for (let a = 0; a < 6.28; a += 0.785) if (groundHeight(x + Math.sin(a) * r, z + Math.cos(a) * r) > -14) return false;
    return groundHeight(x, z) < -14;
  }

  spawnConvoy(merchants, escorts) {
    const s = this.sub;
    let sx = 0, sz = 0, course = 0;
    for (let tries = 0; tries < 900; tries++) {
      const b = this.rng() * 6.28, d = this.rand(620, 820) + tries * 0.3;
      sx = s.x + Math.sin(b) * d; sz = s.z - Math.cos(b) * d;
      // pass the boat at a few hundred metres instead of running straight over it
      const side = this.rng() < 0.5 ? -1 : 1;
      course = b + Math.PI + side * Math.asin(clamp((this.patrol === 1 ? this.rand(370, 450) : this.rand(180, 320)) / d, -1, 1));
      let ok = Math.hypot(sx, sz) < WORLD_R;
      const f = fwd(course);
      for (let k = -330; ok && k < 1250; k += 50) ok = this.clearWater(sx + f.x * k, sz + f.z * k, 150);
      if (ok) break;
    }
    const f = fwd(course), rx = -f.z, rz = f.x;
    this.convoy = { h: course, v: 3.8 };
    this.report = { x: Math.round(sx + this.rand(-90, 90)), z: Math.round(sz + this.rand(-90, 90)), h: course };   // what headquarters radios in
    const add = (type, ahead, side) => {
      const T = SHIP_TYPES[type];
      const ship = {
        id: this.nextId++, type, x: sx + f.x * ahead + rx * side, z: sz + f.z * ahead + rz * side, h: course, speed: T.speed,
        hp: T.hp, sink: 0, alert: 0, lx: 0, lz: 0, panic: 0, gunT: 4, dropT: 0, pingT: 2, mode: 'escort', zig: this.rng() * 6,
        ahead, side, list: 0, trim: 0,
      };
      this.ships.push(ship);
    };
    for (let i = 0; i < merchants; i++) add(i % 3 === 1 ? 'tanker' : 'cargo', -Math.floor(i / 2) * 190, i % 2 ? 70 : -70);
    const posts = [[190, 0], [-80, 140], [-80, -140], [-330, 0]];
    for (let i = 0; i < escorts; i++) add('destroyer', ...posts[i]);
    this.anchor = { x: sx, z: sz };
  }

  addCrate(x, z) {
    for (let i = 0; i < 20 && groundHeight(x, z) > -10; i++) { x += this.rand(-120, 120); z += this.rand(-120, 120); }
    if (this.crates.length < 8) this.crates.push({ id: this.nextId++, x, z });
  }

  // ---------- main step ----------
  step(dt) {
    this.time += dt;
    this.crew?.step(dt);
    for (const p of this.players.values()) this.stepPlayer(p, dt);
    if (this.phase === 'play') this.harbour?.step(dt);
    if (this.phase === 'play') {
      this.stepSub(dt);
      this.stepTubes(dt);
      this.stepHazards(dt);
      this.stepBattle(dt);
      this.stepContacts(dt);
    } else if (this.phase === 'lost') {
      const s = this.sub, floor = groundHeight(s.x, s.z) + 3.2;
      s.y = Math.max(floor, s.y - 3 * dt); s.depth = SUB_REST - s.y; s.speed *= 1 - dt * 0.5;
      s.pitch = lerp(s.pitch, s.y > floor ? 0.18 : 0.06, dt);
      s.water = s.water.map((w) => Math.min(0.75, w + dt * 0.03));
    }
    this.stepShips(dt);
    this.stepTorps(dt);
    this.stepShells(dt);
    this.stepMissiles(dt);
    this.stepCharges(dt);
    this.stepEnemyTorps(dt);
    if (this.phase === 'play') this.stepPatrol(dt);
  }

  stepPlayer(p, dt) {
    const s = this.sub;
    p.boost = Math.max(0, p.boost - dt);
    if (p.down > 0) {
      p.down -= dt;
      if (p.down <= 0) { const c = p.color; this.spawnPlayer(p); p.z = 6.3; p.x = -0.5 + (c % 3) * 0.4; this.emit('respawn', { id: p.id, x: p.x, z: p.z }); }
      return;
    }
    if (p.deck && Math.abs(s.speed) > 5.2 && this.harbour?.k !== 'in') { Object.assign(p, { top: false, deck: false, x: LADDER.x - 0.55, y: 0, z: LADDER.z }); this.emit('climb', { id: p.id, top: false }); this.emit('deny', { id: p.id, text: 'Waves wash over the deck: you went below' }); }
    if (p.top && s.depth > 1.6) {
      this.harbour?.drop(p); Object.assign(p, { top: false, deck: false, station: null, x: LADDER.x - 0.55, y: 0, z: LADDER.z });
      this.emit('climb', { id: p.id, top: false }); this.emit('deny', { id: p.id, text: 'You slid down the hatch just in time' });
    }
    let harm = 0;
    if (!p.top) {
      for (const h of this.hazards) if (h.type === 'fire' && Math.hypot(p.x - h.x, p.z - h.z) < 0.55 + h.size * 0.35) harm += 11 * h.size;
      if (s.water[roomAt(p.z)] > 0.78) harm += 14;
      if (s.oxygen <= 0) harm += 4;
    }
    p.hp = clamp(p.hp + (harm ? -harm : 3) * dt, 0, 100);
    if (p.hp <= 0) {
      p.down = 7; if (p.seat) this.stand(p); p.station = null;
      this.log(`${p.name} passed out`, 'bad'); this.emit('down', { id: p.id });
    }
  }

  stepSub(dt) {
    const s = this.sub;
    const deep = s.depth > 2.5;
    const powered = s.battery > 0;
    const helm = this.at('helm'), ballast = this.at('ballast');

    // helm
    const order = helm?.input.x ?? this.auto?.x ?? 0;
    s.rudder += clamp(order - s.rudder, -dt * 0.9, dt * 0.9);
    let want = TELEGRAPH[s.throttle] * (deep ? 1 : 0.75);   // a modern hull is faster under water
    if (s.silent) want = clamp(want, -1.5, 2.5);
    if (this.broken('engine')) want *= 0.3;
    if (!powered) want *= 0.25;
    const flood = s.water.reduce((a, b) => a + b, 0) / 4;
    want *= 1 - flood * 0.6;
    s.speed += clamp(want - s.speed, -dt * 0.9, dt * 0.75);
    const grip = clamp(Math.abs(s.speed) / 3, 0, 1) * Math.sign(s.speed || 1);
    const rate = s.rudder * (this.broken('rudder') ? 0.25 : 1) * 0.13 * (grip * 0.85 + 0.15);
    s.turn += clamp(rate - s.turn, -dt * 0.12, dt * 0.12);
    s.h = wrap360(s.h + s.turn * dt);

    // depth
    if (ballast && ballast.input.y) s.want = clamp(s.want - ballast.input.y * 9 * dt, 0, MAX_DEPTH);
    s.blow = Math.max(0, (s.blow ?? 0) - dt);
    // The main tanks hold her up. Vents open: they fill and she can dive. At the surface a blower pushes the water out again.
    const venting = s.want > 1.5 && !s.blow;
    if (venting && !s.venting && s.depth < 2) this.emit('vent');
    s.venting = venting;
    s.mbt = clamp(s.mbt + (venting ? dt / 4.5 : s.blow ? -dt / 2 : s.depth < 4 ? -dt / 6 : 0), 0, 1);
    // The pilot's planes need speed to bite. Let go and she holds that depth.
    const plane = helm?.input.y ?? 0;
    if (plane) {
      if (s.mbt > 0.9) { const go = (0.35 + Math.abs(s.speed) * 0.3) * plane; s.want = clamp(s.depth - go * 2.6, plane > 0 ? 0 : 2, MAX_DEPTH); } else if (plane < 0 && !(this.ventT > this.time)) { this.ventT = this.time + 5; this.emit('deny', { id: helm.id, text: 'The tanks are full of air: the ballast panel has to dive the boat first' }); }
    }
    s.planes = clamp(plane || (s.depth - s.want) * 0.1, -1, 1);
    const rateMax = s.blow > 0 ? 5 : 1.5 + Math.abs(s.speed) * 0.22;
    let vy = clamp((s.depth - Math.min(s.want, s.mbt > 0.95 ? 999 : s.mbt * 4)) * 0.35, -rateMax, rateMax);   // + is up
    const heavy = flood - (s.mbt < 0.2 ? 0.5 : 0.18); if (heavy > 0 && !s.blow) vy -= heavy * 9;   // water inside drags her down
    s.vy += clamp(vy - s.vy, -dt * 0.9, dt * 0.9);
    const f = fwd(s.h);
    const held = !!this.harbour && this.harbour.k !== 'sea', nx = held ? s.x : s.x + f.x * s.speed * dt, nz = held ? s.z : s.z + f.z * s.speed * dt;
    let depth = s.depth - s.vy * dt;
    if (depth < 0) { depth = 0; s.vy = Math.min(0, s.vy); }

    // land and sea floor
    let floor = -1e9;
    for (const k of [0, HULL.bow - 2, 4 - HULL.stern]) floor = Math.max(floor, groundHeight(nx + f.x * k, nz + f.z * k));
    const maxDepth = SUB_REST - (floor + HULL.r + 0.8);
    if (maxDepth < 0 && !held) {
      if (Math.abs(s.speed) > 1) { this.damageSub(5 + Math.abs(s.speed) * 2, 'The boat was wrecked on the rocks'); this.log('We ran aground!', 'bad'); }
      s.speed *= -0.45; s.throttle = 1;
      // nudge back toward open water
      let bx = 0, bz = 0;
      for (let a = 0; a < 6.28; a += 0.5) { const g = groundHeight(s.x + Math.sin(a) * 45, s.z + Math.cos(a) * 45); bx -= Math.sin(a) * (g + 60); bz -= Math.cos(a) * (g + 60); }
      const bl = Math.hypot(bx, bz) || 1; s.x += (bx / bl) * 3 * dt * 10; s.z += (bz / bl) * 3 * dt * 10;
      depth = Math.min(depth, s.depth);
    } else {
      s.x = nx; s.z = nz;
      if (depth > maxDepth) {
        if (s.vy < -1.2) { this.damageSub(6, 'The boat broke up on the sea floor'); this.log('We hit the bottom!', 'bad'); }
        depth = maxDepth; s.vy = Math.max(0, s.vy);
        s.want = Math.min(s.want, maxDepth);
      }
    }
    const r = Math.hypot(s.x, s.z);
    if (r > WORLD_R) {
      s.x *= WORLD_R / r; s.z *= WORLD_R / r;
      if (!this.edgeT || this.time - this.edgeT > 15) { this.edgeT = this.time; this.log('Edge of the patrol area: turn back', 'warn'); }
    }
    s.depth = depth;
    const bob = clamp(1 - depth / 9, 0, 1), amp = this.weather.amp * (held ? 0.08 : this.harbour ? calmAt(this.harbour.far) : 1), t = this.time;
    const wv = (k, side = 0) => waveHeight(s.x + f.x * k - f.z * side, s.z + f.z * k + f.x * side, t, amp);
    s.y = SUB_REST - depth + wv(0) * 0.55 * bob;
    s.pitch = lerp(s.pitch, clamp(s.vy * 0.055, -0.22, 0.22) + Math.atan2(wv(20) - wv(-30), 50) * 0.6 * bob, Math.min(1, dt * 2));
    s.roll = lerp(s.roll, -s.turn * s.speed * 0.09 + Math.atan2(wv(0, 4) - wv(0, -4), 8) * 0.4 * bob, Math.min(1, dt * 2));

    // supplies
    const load = Math.abs(s.speed) / 9;   // the reactor runs hot at speed and cools when slow
    s.battery = clamp(s.battery + dt * ((this.broken('engine') ? 0.3 : depth < 1.5 ? 2.2 : 1.1) - load * load * 2.6), 0, 100);
    if (deep) {
      // the oxygen generator keeps up unless something burns
      if (s.battery > 0 && !this.hazards.some((h) => h.type === 'fire')) s.oxygen = Math.min(100, s.oxygen + dt * 0.35);
      s.oxygen = Math.max(0, s.oxygen - dt * (s.battery > 0 ? 0.05 : 0.5));
    } else if (depth < 1.5) {
      s.oxygen = Math.min(100, s.oxygen + dt * 7); s.air = Math.min(100, s.air + dt * 4);
    }
    for (const [k, label] of [['battery', 'Reactor is running hot: slow down to cool it'], ['oxygen', 'The air is foul: put out fires or surface']]) {
      const low = s[k] < 20, key = `${k}Low`;
      if (low && !this[key]) this.log(label, 'bad');
      this[key] = s[k] < 25 && (low || this[key]);
    }

    // pressure
    if (depth > CRUSH_DEPTH) {
      s.hull = Math.max(0, s.hull - dt * (depth - CRUSH_DEPTH) * 0.07);
      if (!this.calm && this.rng() < dt * (0.05 + (depth - CRUSH_DEPTH) * 0.012)) { this.addHazard('leak'); this.emit('creak'); }
      if (s.hull <= 0) this.lose('Crushed by the deep');
    } else if (depth > 60 && this.rng() < dt * 0.1) this.emit('creak');
    if (depth > MAX_DEPTH + 20) this.lose('Crushed by the deep');

    s.ping = Math.max(0, s.ping - dt);
    // periscope: a hoist you run up and down. What counts is how far the head stands out of the water
    const eye = this.at('periscope'), run = clamp(eye?.input.y ?? 0, -1, 1);
    if (run && !this.broken('periscope')) { if (run > 0 && depth > 24) { if (!(this.hoistT > this.time)) { this.hoistT = this.time + 4; this.emit('deny', { id: eye.id, text: 'Too deep to raise the periscope' }); } } else s.scope = clamp(s.scope + run * dt / 3.2, 0, 1); }
    if (depth > 26 && s.scope > 0) { if (s.scope === 1) this.log('Periscope coming down: too deep', 'warn'); s.scope = Math.max(0, s.scope - dt / 2); }
    s.head = s.y + SAIL_TOP + 0.4 + s.scope * MAST; s.scopeUp = s.scope > 0.15 && s.head > 0.25 && !this.broken('periscope');
    if (s.scope > 0.3 && Math.abs(s.speed) > 7) { this.strain = (this.strain || 0) + dt; if (this.strain > 1 && !(this.strainT > this.time)) { this.strainT = this.time + 6; this.log('Too fast with the periscope up: it will bend', 'warn'); } if (this.strain > 9) { this.strain = 0; this.addHazard('broken', 'periscope'); } } else this.strain = Math.max(0, (this.strain || 0) - dt);
    // the screw boils the water when it turns too fast for the depth, and that is loud
    s.cav = !s.silent && Math.abs(s.speed) > 4.6 + depth * 0.09;
    s.noise = (s.silent ? 40 + Math.abs(s.speed) * 12 : 65 + Math.abs(s.speed) * 38) * (s.cav ? 1.3 : 1) + (s.pump ? 40 : 0) + (s.battle && !s.silent ? 25 : 0);
    // a hard turn at speed leaves a whirl of bubbles that can fool a torpedo
    if (Math.abs(s.turn) > 0.105 && Math.abs(s.speed) > 7 && !(this.knuckleT > this.time)) { this.knuckleT = this.time + 9; this.decoys.push({ id: this.nextId++, x: s.x - f.x * 42, y: s.y, z: s.z - f.z * 42, life: 8, knuckle: true }); this.emit('knuckle', { x: s.x - f.x * 42, y: s.y, z: s.z - f.z * 42 }); }

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      if (depth < 2 && Math.hypot(c.x - s.x, c.z - s.z) < 48) {
        this.crates.splice(i, 1);
        for (let n = 0; n < 3; n++) { const q = s.rack[0] <= s.rack[1] ? 0 : 1; if (s.rack[q] < RACK) s.rack[q]++; }
        s.cm = Math.min(DECOYS, s.cm + 3); s.missiles = Math.min(6, s.missiles + 1); s.hull = Math.min(100, s.hull + 15);
        this.emit('crate'); this.log('Supplies hauled aboard: +3 torpedoes, +1 missile, hull patched', 'good');
      }
    }
  }

  stepHazards(dt) {
    const s = this.sub;
    // who is working on what
    let pumping = 0;
    const work = new Map(), loading = new Map();
    for (const p of this.players.values()) {
      if (!p.work || p.down > 0 || p.top || p.station || p.seat) continue;
      if (p.work === 'pump' && this.near(p, SPOTS.pump, 2)) { pumping++; continue; }
      if (p.work.startsWith('tube')) {
        const i = +p.work.slice(4);
        if (TUBES[i] && this.near(p, TUBES[i], 2.6) && !s.tubes[i]) loading.set(i, p);
        continue;
      }
      const id = +p.work;
      const h = this.hazards.find((q) => q.id === id);
      if (h && this.near(p, h, 2.7)) work.set(id, (work.get(id) || 0) + (p.ai ? 0.7 : p.boost > 0 ? 1.5 : 1));
    }
    // Loading. Hands work the doors and the cable, machines move the torpedo once the lever is pulled.
    const rush = s.battle ? 1.35 : 1;
    for (let i = 0; i < 4; i++) {
      const T = s.tb[i], p = loading.get(i), L = LOAD_STEPS[T.step]; if (!L || s.tubes[i]) continue;
      if (p && !p.ready && !T.run) { p.ready = true; this.emit('lever', { tube: i }); }
      const wait = this.loadBlock(i);
      if (wait) { if (p && !p.ai && !(p.denyT > this.time)) { p.denyT = this.time + 3; this.emit('deny', { id: p.id, text: wait }); } continue; }
      if (L.machine) { if (p && !T.run) { T.run = true; if (T.step === 2) { const a = TUBES[i].x < 0 ? 0 : 1; T.from = s.rack[a] ? a : 1 - a; s.rack[T.from]--; } this.emit('machine', { tube: i, step: T.step }); } if (T.run) T.k += dt * rush / L.time; } else T.k = p ? T.k + dt * rush * (p.boost > 0 ? 1.5 : 1) / L.time : Math.max(0, T.k - dt * 0.4);
      if (T.k < 1) continue;
      this.emit('clunk', { step: T.step, tube: i }); T.k = 0; T.run = false; T.step = T.step === 5 ? 0 : T.step + 1;
      if (!T.step) { s.tubes[i] = 1; if (p) p.work = null; this.emit('loaded', { tube: i }); this.log(`Tube ${i + 1} loaded`, 'good'); }
    }
    for (const p of this.players.values()) if (!p.work) p.ready = false;

    const press = 0.35 + clamp(s.depth / 50, 0, 2.6);   // the deeper, the harder it comes in
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i], w = work.get(h.id) || 0;
      if (h.type === 'leak') s.water[h.room] = Math.min(1, s.water[h.room] + dt * 0.011 * press);
      if (h.type === 'fire') {
        h.size = Math.min(1.5, h.size + dt * 0.03);
        s.oxygen = Math.max(0, s.oxygen - dt * 0.25 * h.size);
        s.hull = Math.max(0, s.hull - dt * 0.09 * h.size);
        if (s.water[h.room] > 0.3) h.fix += dt * 0.3;
        if (h.size > 1.3 && !this.calm && this.rng() < dt * 0.02) this.addHazard('fire');
        if (s.hull <= 0) this.lose('The boat burned');
      }
      const time = h.type === 'leak' ? 2.6 : h.type === 'fire' ? 2.2 : 4.5;
      h.fix = w ? h.fix + (dt * w) / time : Math.max(0, h.fix - dt * 0.15);
      if (h.fix >= 1) {
        this.hazards.splice(i, 1); this.stats.repairs++;
        this.emit('fixed', { type: h.type, sys: h.sys, x: h.x, y: h.y, z: h.z });
        this.log(h.type === 'leak' ? 'Leak sealed' : h.type === 'fire' ? 'Fire out' : `${h.name} repaired`, 'good');
      }
    }
    // water finds its level through open doors
    for (let i = 0; i < 3; i++) {
      if (!s.doors[i]) continue;
      const a = s.water[i], b = s.water[i + 1], flow = clamp((a - b) * 0.35 * dt, -0.05, 0.05);
      s.water[i] -= flow; s.water[i + 1] += flow;
    }
    const wet = s.water.filter((w) => w > 0).length;
    // Water only leaves through the pumps, and they cannot push it out against the deep sea.
    const lift = s.depth < 3 ? 1 : s.depth <= PERISCOPE_LIMIT ? 0.25 : 0, pump = ((s.pump && s.battery > 0 ? 0.014 : 0) + pumping * 0.016) * lift;
    if (wet) s.water = s.water.map((w) => Math.max(0, w - dt * pump * (4 / wet) * 0.6));
    if (s.pump && (!wet || !lift)) { s.pump = false; this.log(wet ? 'Too deep: the drain pump cannot push it out' : 'The boat is dry', wet ? 'warn' : 'good'); }
    s.pumping = lift ? pumping + (s.pump ? 1 : 0) : 0;
    const flood = s.water.reduce((a, b) => a + b, 0) / 4;
    if (flood > 0.72) this.lose('The boat flooded');
  }
  /** Why the next loading step cannot start, or null. The doors can never be open at both ends. */
  loadBlock(i) {
    const s = this.sub, T = s.tb[i], o = s.tb[i ^ 2], busy = (o.step === 2 && o.run) || o.step === 3;
    if (T.step === 1 && T.wet > 0) return 'The outer door is still closing';
    if (T.step === 2 && !T.run && busy) return 'The tray is in use for the other tube on this side';
    if (T.step === 2 && !T.run && !this.reserve) return 'No torpedoes left: pick up supplies';
    return null;
  }

  stepContacts(dt) {
    const s = this.sub;
    for (const [id, c] of this.contacts) {
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.q -= dt * (c.src === 'visual' ? 0.011 : 0.02);
      if (c.q <= 0 || !this.ships.some((q) => q.id === id && !q.sink)) this.contacts.delete(id);
    }
    const op = this.at('sonar');
    this.heard = [];
    const deaf = this.broken('sonar') ? 0 : clamp(1.25 - Math.abs(s.speed) * 0.1, 0.35, 1.2);
    for (const sh of this.ships) {
      if (sh.sink > 0) continue;
      const d = Math.hypot(sh.x - s.x, sh.z - s.z), T = SHIP_TYPES[sh.type];
      const range = T.noise * (0.7 + 0.5 * (Math.abs(sh.speed) / T.speed)) * 2.1 * deaf;
      if (d < range) this.heard.push({ id: sh.id, b: bearingTo(s.x, s.z, sh.x, sh.z), v: clamp(1.15 - d / range, 0.08, 1), type: sh.type });
    }
    if (op) {
      this.hydro = wrap360((this.hydro ?? 0) + (op.input.x || 0) * dt * 0.9);
      let hit = null, bd = 0.13;
      for (const h of this.heard) { const o = Math.abs(wrap(h.b - this.hydro)); if (o < bd) { bd = o; hit = h; } }
      if (hit && this.listen?.id === hit.id) this.listen.t += dt / 2.4; else this.listen = hit ? { id: hit.id, t: 0 } : null;
      if (this.listen && this.listen.t >= 1) {
        this.listen.t = 0;
        const sh = this.ships.find((q) => q.id === hit.id);
        const fresh = !this.contacts.has(sh.id);
        this.track(sh, 'sonar', 0.62, 32);
        this.emit('mark', { id: sh.id });
        if (fresh) { this.log('New sonar contact on the chart', 'good'); this.emit('contact', { id: sh.id }); }
      }
    } else this.listen = null;
  }

  stepShips(dt) {
    const s = this.sub, play = this.phase === 'play';
    this.hunted = 0;
    if (this.convoy) { const f = fwd(this.convoy.h); this.anchor.x += f.x * this.convoy.v * dt; this.anchor.z += f.z * this.convoy.v * dt; }
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const sh = this.ships[i], T = SHIP_TYPES[sh.type];
      if (sh.sink > 0) { sh.sink += dt / 30; sh.speed *= 1 - dt * 0.35; const f = fwd(sh.h); sh.x += f.x * sh.speed * dt; sh.z += f.z * sh.speed * dt; if (sh.sink > 1) this.ships.splice(i, 1); continue; }
      const d = Math.hypot(sh.x - s.x, sh.z - s.z);
      if (sh.type === 'hunter') { Mission.stepHunter(this, sh, d, dt); if (play && Math.abs(s.y - sh.y) < 8 && d < 30 && !(sh.bumpT > this.time)) { sh.bumpT = this.time + 8; this.damageSub(18, 'Collided with a submarine'); this.hurtShip(sh, 40); this.log('Collision!', 'bad'); } continue; }
      let want = sh.h, speed = T.speed, turn = 0.05;
      if (sh.type !== 'destroyer') {
        sh.panic = Math.max(0, sh.panic - dt); sh.zig += dt;
        want = sh.v === 0 ? sh.h : this.convoy.h + (sh.panic ? Math.sin(sh.zig * 0.22) * 0.6 : 0);
        speed = (sh.v ?? T.speed) * (sh.panic ? 1.3 : 1);
      } else {
        turn = 0.24;
        if (play) this.detect(sh, d, dt);
        if (sh.mode === 'hunt' && play) {
          this.hunted = Math.max(this.hunted, sh.alert);
          const dl = Math.hypot(sh.lx - sh.x, sh.lz - sh.z);
          if (s.depth < 3 && sh.sees) {
            // surfaced: circle at gun range
            const b = bearingTo(sh.x, sh.z, s.x, s.z);
            want = d > 260 ? b : b + 1.35; speed = 9.5;
            sh.gunT -= dt;
            if (sh.gunT <= 0 && d < 750) { sh.gunT = this.rand(2.6, 4.2) / this.skill; this.shipGun(sh, d); }
          } else {
            want = dl > 30 ? bearingTo(sh.x, sh.z, sh.lx, sh.lz) : sh.h;
            speed = dl < 130 ? 10 : 12.5;
            sh.torpT = (sh.torpT ?? this.rand(8, 16) / this.skill) - dt;
            if (sh.torpT <= 0 && d > 170 && d < 620 && sh.alert > 0.55 && this.etorps.length < (this.patrol > 2 ? 2 : 1)) { sh.torpT = this.rand(42, 65) / this.skill; this.launchEnemyTorp(sh); }
            sh.pingT -= dt;
            if (sh.pingT <= 0) {
              sh.pingT = 3.4; this.emit('ping', { x: sh.x, z: sh.z });
              // deep under the warm layer, slow and quiet, the echo often gets lost: that is how you slip away
              const echo = (1.15 - d / 420) * (s.depth > 60 ? 0.5 : 1) * (Math.abs(s.speed) < 3.4 ? 0.7 : 1) * this.skill;
              if (d < 380 && this.rng() < echo) { const e = s.depth > 60 ? 48 : 20; const lead = fwd(s.h), k = clamp(d / 10, 0, 14) * s.speed; sh.lx = s.x + lead.x * k + this.rand(-e, e); sh.lz = s.z + lead.z * k + this.rand(-e, e); sh.alert = Math.min(1.5, sh.alert + 0.12); }
            }
            sh.dropT -= dt;
            if (dl < 42 && sh.dropT <= 0 && s.depth >= 3) { sh.dropT = 13; sh.left = this.patrol < 3 ? 3 : 5; sh.nextDrop = 0; sh.guess = Math.max(12, s.depth + this.rand(-16, 16)); }
          }
        } else {
          if (sh.ring) { sh.ring.a += dt * 5 / sh.ring.r; sh.ring.r = sh.ring.r0 + Math.sin(sh.ring.a * 2.3) * sh.ring.swing; }
          const f = fwd(this.convoy.h), px = sh.ring ? this.anchor.x + Math.sin(sh.ring.a) * sh.ring.r : this.anchor.x + f.x * sh.ahead - f.z * sh.side, pz = sh.ring ? this.anchor.z - Math.cos(sh.ring.a) * sh.ring.r : this.anchor.z + f.z * sh.ahead + f.x * sh.side;
          const dp = Math.hypot(px - sh.x, pz - sh.z);
          want = dp > 25 ? bearingTo(sh.x, sh.z, px, pz) : this.convoy.h;
          speed = clamp(3.8 + dp * 0.06, 3.2, 10);
        }
        if (sh.left > 0) {
          sh.nextDrop -= dt;
          if (sh.nextDrop <= 0) {
            sh.left--; sh.nextDrop = 0.75; const f = fwd(sh.h), side = this.pick([-1, 1]) * this.rand(3, 11);
            this.charges.push({ id: this.nextId++, x: sh.x - f.x * 46 - f.z * side, z: sh.z - f.z * 46 + f.x * side, y: 1, set: -(sh.guess + this.rand(-7, 7)) });
            this.emit('drop', { x: sh.x, z: sh.z });
          }
        }
      }
      // keep off the land
      const f0 = fwd(sh.h);
      if (groundHeight(sh.x + f0.x * 110, sh.z + f0.z * 110) > -10) {
        const g = (o) => { const q = fwd(sh.h + o); return groundHeight(sh.x + q.x * 95, sh.z + q.z * 95); };
        want = sh.h + (g(0.9) < g(-0.9) ? 1.2 : -1.2); speed *= 0.6; turn *= 2.2;
      }
      sh.h = wrap360(turnToward(sh.h, want, turn * dt));
      sh.speed += clamp(speed - sh.speed, -dt * 0.8, dt * 0.8);
      const f = fwd(sh.h); sh.x += f.x * sh.speed * dt; sh.z += f.z * sh.speed * dt;
      // collision with the boat
      if (play && s.depth < 7 && d < T.len * 0.5 + 26) {
        const dx = s.x - sh.x, dz = s.z - sh.z, along = dx * f.x + dz * f.z, across = dx * -f.z + dz * f.x;
        if (Math.abs(along) < T.len / 2 + 12 && Math.abs(across) < T.beam / 2 + 9 && !(sh.bumpT > this.time)) {
          sh.bumpT = this.time + 5; this.damageSub(22, 'Rammed by a ship'); this.hurtShip(sh, 25); this.log('Collision!', 'bad');
          s.x += -f.z * Math.sign(across || 1) * 9; s.z += f.x * Math.sign(across || 1) * 9;
        }
      }
    }
  }

  detect(sh, d, dt) {
    const s = this.sub;
    const sight = this.weather.sight / 1150 * this.skill;
    if (this.harbour?.safe) { sh.sees = false; sh.alert = Math.max(0, sh.alert - dt * 0.12); if (sh.mode === 'hunt' && sh.alert < 0.3) { sh.mode = 'escort'; this.log('The shore guns drove the destroyer off', 'good'); this.emit('slipped'); } return; }
    let gain = 0;
    sh.sees = s.depth < 3 && d < 620 * sight;
    if (sh.sees) gain += 0.3 * (1.2 - d / (620 * sight));
    if (s.scopeUp && s.depth >= 3 && d < (120 + clamp(s.head, 0, 5) * 32) * sight) gain += 0.14;   // the higher the mast, the easier to see
    // a warship cannot hear well over its own rush, and not at all straight down
    const hear = (s.noise ?? 100) * (s.depth > 60 ? 0.55 : 1) * (sh.speed > 9 ? 0.7 : 1) * (s.depth > 40 && d < s.depth ? 0.5 : 1) * this.skill;
    if (d < hear) gain += 0.26 * (1.15 - d / hear);
    if (gain > 0) { sh.alert = Math.min(1.5, sh.alert + gain * dt); if (sh.mode === 'hunt' || sh.alert > 0.6) { sh.lx = s.x; sh.lz = s.z; } } else sh.alert = Math.max(0, sh.alert - dt * 0.03);
    if (sh.mode === 'escort' && sh.alert >= 1) {
      sh.mode = 'hunt'; sh.dropT = 1; sh.gunT = 3;
      this.emit('alarm'); this.log('Destroyer is hunting us!', 'bad'); this.battle(true);
    } else if (sh.mode === 'hunt' && sh.alert < 0.3) { sh.mode = 'escort'; this.log('Destroyer lost us', 'good'); this.emit('slipped'); }
  }

  shipGun(sh, d) {
    const s = this.sub, t = d / SHELL_SPEED, e = clamp(d / 32, 4, 20) / this.skill, f = fwd(s.h);
    const tx = s.x + f.x * s.speed * t + this.rand(-e, e), tz = s.z + f.z * s.speed * t + this.rand(-e, e);
    this.shells.push({ id: this.nextId++, x: sh.x, y: 8, z: sh.z, vx: (tx - sh.x) / t, vz: (tz - sh.z) / t, vy: (0.5 - 8 + 0.5 * G * t * t) / t, mine: false, life: 12 });
    this.emit('gun', { x: sh.x, y: 8, z: sh.z, mine: false });
  }

  stepTorps(dt) {
    for (let i = this.torps.length - 1; i >= 0; i--) {
      const q = this.torps[i];
      q.run += TORP_SPEED * dt;
      if (q.run > 20) q.h = turnToward(q.h, q.want, dt * 0.75);
      const prey = q.deep && this.ships.find((o) => o.id === q.deep && !o.sink);      // against a submarine it dives and homes, unless she drops a decoy
      if (prey) { const e = Math.hypot(prey.x - q.x, prey.z - q.z); if (e < 150 && !q.near) { q.near = true; if (this.rng() < 0.3) { q.fooled = true; this.emit('edecoy', { x: prey.x, y: prey.y, z: prey.z }); this.log('She dropped a decoy', 'warn'); } } if (e < 240 && !q.fooled && q.run > 20) q.want = bearingTo(q.x, q.z, prey.x, prey.z); }
      q.y += clamp((prey ? prey.y : -2.6) - q.y, -dt * 6, dt * 6);
      const f = fwd(q.h); q.x += f.x * TORP_SPEED * dt; q.z += f.z * TORP_SPEED * dt;
      let boom = false;
      if (q.run > 55) for (const sh of this.ships) {
        if (sh.sink > 0 || (sh.type === 'hunter' && (q.fooled || Math.abs(q.y - sh.y) > 7))) continue;
        const T = SHIP_TYPES[sh.type], g = fwd(sh.h), dx = q.x - sh.x, dz = q.z - sh.z;
        if (Math.abs(dx * g.x + dz * g.z) < T.len / 2 + 1 && Math.abs(dx * -g.z + dz * g.x) < T.beam / 2 + 1.2) {
          boom = true; this.stats.hits++;
          this.emit('boom', { kind: 'torpedo', x: q.x, y: sh.type === 'hunter' ? q.y : 0, z: q.z });
          this.log('Torpedo hit!', 'good'); this.hurtShip(sh, 100); break;
        }
      }
      if (boom || q.run > TORP_RANGE || groundHeight(q.x, q.z) > q.y) {
        if (!boom) { if (q.run <= TORP_RANGE) this.emit('boom', { kind: 'torpedo', x: q.x, y: q.y, z: q.z }); this.log('Torpedo missed', 'warn'); this.emit('miss'); }
        this.torps.splice(i, 1);
      }
    }
  }

  stepShells(dt) {
    const s = this.sub;
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const q = this.shells[i]; let gone = false;
      for (let k = 0; k < 3 && !gone; k++) {
        const t = dt / 3;
        q.vy -= G * t; q.x += q.vx * t; q.y += q.vy * t; q.z += q.vz * t;
        if (s.depth < 3 && q.y < 4 && this.phase === 'play') {
          const g = fwd(s.h), dx = q.x - s.x, dz = q.z - s.z;
          const a = dx * g.x + dz * g.z; if (a === onHull(a) && Math.abs(dx * -g.z + dz * g.x) < 4.6) { gone = true; this.emit('boom', { kind: 'shell', x: q.x, y: 2, z: q.z }); this.damageSub(this.rand(6, 10) * (0.4 + this.skill * 0.6), 'Sunk by gunfire', -a); }
        }
        if (!gone && (q.y < 0 || q.y < groundHeight(q.x, q.z))) { gone = true; this.emit('splash', { x: q.x, z: q.z }); }
      }
      q.life -= dt;
      if (gone || q.life < 0) this.shells.splice(i, 1);
    }
  }

  stepCharges(dt) {
    const s = this.sub;
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i];
      c.y -= (c.y > 0 ? 7 : 8.5) * dt;
      if (c.y > c.set && c.y > groundHeight(c.x, c.z)) continue;
      this.charges.splice(i, 1);
      this.emit('boom', { kind: 'charge', x: c.x, y: c.y, z: c.z });
      if (this.phase !== 'play') continue;
      // distance to the hull as a line, not a point
      const f = fwd(s.h), along = onHull((c.x - s.x) * f.x + (c.z - s.z) * f.z);
      const d = Math.hypot(c.x - s.x - f.x * along, c.y - s.y, c.z - s.z - f.z * along);
      if (d < 30) this.damageSub(d < 7 ? 20 : 15 * (1 - (d - 7) / 23) + 1, 'Sunk by depth charges', -along);
    }
  }

  // ---------- enemy torpedoes and our countermeasures ----------
  launchEnemyTorp(sh) {
    const h = bearingTo(sh.x, sh.z, sh.lx, sh.lz), f = fwd(h);
    this.etorps.push({ id: this.nextId++, x: sh.x + f.x * 12, z: sh.z + f.z * 12, y: sh.y ?? -2, h, life: ETORP_LIFE, run: 0, tx: sh.lx, tz: sh.lz, blind: 0, fooled: new Set() });
    this.emit('etorp', { x: sh.x, z: sh.z }); this.log('Torpedo in the water!', 'bad');
  }
  launchDecoy(p) {
    const s = this.sub, deny = (text) => this.emit('deny', { id: p.id, text });
    if (s.cm <= 0) return deny('No countermeasures left: pick up supplies'); if (this.cmT > this.time) return; this.cmT = this.time + 2;
    const f = fwd(s.h), side = (this.cmSide = -(this.cmSide ?? 1)); s.cm--;
    this.decoys.push({ id: this.nextId++, x: s.x - f.x * 6 - f.z * side * 7, y: s.y + 1, z: s.z - f.z * 6 + f.x * side * 7, life: DECOY_LIFE });
    this.emit('decoy', { side }); this.log('Countermeasure launched', 'good');
  }
  /** They run to where we were heard, then listen ahead and go for the loudest thing: us, a decoy or a knuckle. */
  stepEnemyTorps(dt) {
    const s = this.sub, fs = fwd(s.h);
    for (let i = this.decoys.length - 1; i >= 0; i--) { const q = this.decoys[i]; q.life -= dt; if (!q.knuckle) q.y += clamp(-s.depth - 4 - q.y, -0.3, 0.3) * dt; if (q.life <= 0) this.decoys.splice(i, 1); }
    for (let i = this.etorps.length - 1; i >= 0; i--) {
      const q = this.etorps[i]; q.life -= dt; q.run += ETORP_SPEED * dt; q.blind = Math.max(0, q.blind - dt);
      const along = clamp((q.x - s.x) * fs.x + (q.z - s.z) * fs.z, -HULL.stern + 4, HULL.bow - 3), hx = s.x + fs.x * along, hz = s.z + fs.z * along, d = Math.hypot(q.x - hx, q.y - s.y, q.z - hz);
      const ahead = (x, z) => Math.abs(wrap(bearingTo(q.x, q.z, x, z) - q.h)) < 0.95; let want = q.h, dive = -12, best = 0; q.lock = null;
      if (Math.hypot(q.tx - q.x, q.tz - q.z) > 60 && !q.seen) want = bearingTo(q.x, q.z, q.tx, q.tz); else q.seen = true;
      if (q.run > 60 && !q.blind) {
        const reach = 130 + clamp(s.noise ?? 100, 0, 420) * 0.35; if (d < reach && ahead(hx, hz)) { best = (1.1 - d / reach) * (0.45 + clamp(s.noise ?? 100, 0, 420) / 900); q.lock = 'sub'; want = bearingTo(q.x, q.z, hx, hz); dive = s.y; q.seen = true; }
        for (const c of this.decoys) { if (q.fooled.has(c.id)) continue; const e = Math.hypot(c.x - q.x, c.z - q.z); if (e > 260 || !ahead(c.x, c.z)) continue; const v = (1.15 - e / 260) * (c.knuckle ? 0.7 : 1.7); if (v > best) { best = v; q.lock = 'decoy'; want = bearingTo(q.x, q.z, c.x, c.z); dive = c.y; q.seen = true; if (e < 9) { q.fooled.add(c.id); q.blind = 3.5; } } }
      }
      if (!q.lock && q.seen) want = q.h + 0.9;                                 // nothing there: circle and search
      q.h = turnToward(q.h, want, dt * 0.42); q.y += clamp(dive - q.y, -dt * 5, dt * 5); const f = fwd(q.h); q.x += f.x * ETORP_SPEED * dt; q.z += f.z * ETORP_SPEED * dt;
      if (this.phase === 'play' && d < HULL.r + 1.6) { this.emit('boom', { kind: 'etorp', x: q.x, y: q.y, z: q.z }); this.log('We are hit by a torpedo!', 'bad'); this.damageSub(24 + 12 * this.skill, 'Sunk by a torpedo', -along); this.etorps.splice(i, 1); continue; }
      if (q.life <= 0 || groundHeight(q.x, q.z) > q.y) { if (q.life > 0) this.emit('boom', { kind: 'etorp', x: q.x, y: q.y, z: q.z }); this.etorps.splice(i, 1); if (!this.etorps.length) { this.log('The torpedo lost us', 'good'); this.emit('dodged'); } }
    }
  }

  stepPatrol(dt) {
    if (this.train) return this.train.step(dt);
    const convoy = MISSIONS[this.patrol].k === 'convoy'; if (!convoy) Mission.step(this, dt);
    const merchants = !convoy ? [] : this.ships.filter((q) => (q.type === 'cargo' || q.type === 'tanker') && !q.sink);
    for (const q of merchants) if (Math.hypot(q.x - this.sub.x, q.z - this.sub.z) > 1900 || Math.hypot(q.x, q.z) > WORLD_R + 700) { q.gone = true; }
    if (merchants.some((q) => q.gone)) this.ships = this.ships.filter((q) => !q.gone);
    const left = merchants.filter((q) => !q.gone).length;
    if (convoy && this.killed < this.goal && left < this.goal - this.killed) {
      // not enough targets left: send another convoy, keep the score
      this.log('The convoy got away. Another one is reported', 'warn');
      this.ships = this.ships.filter((q) => q.sink > 0 || q.mode === 'hunt' || q.type === 'hunter');
      this.spawnConvoy(this.goal - this.killed + 1, clamp(Math.floor((this.patrol + 1) / 2), 1, 3));
      this.emit('patrol', { n: this.patrol, k: 'convoy', goal: this.goal, again: true, weather: this.weather.name });
    }
    if (this.killed >= this.goal) {
      // the patrol ends once the hunters are shaken off
      if (this.hunted > 0) { if (!this.slipT) { this.slipT = 1; this.log('All done. Now lose the destroyers!', 'warn'); } return; }
      this.calmT -= dt;
      if (this.calmT > 0) return;
      this.slipT = 0;
      if (this.harbour) { const h = this.harbour; if (this.patrol >= PATROLS) { if (!h.home) { h.home = true; this.emit('homeward', { last: true }); this.log('The last patrol is done. Sail home', 'good'); if (h.k === 'moored') h.moor(); } return; } if (h.call) return; if (h.k === 'sea' && h.wanted()) { h.call = 260; this.emit('homeward', { last: false }); this.log('Low on stores: call at the harbour', 'warn'); return; } }
      if (this.patrol >= PATROLS) { this.phase = 'won'; for (const p of this.players.values()) p.station = null; this.emit('won'); return; }
      this.sub.hull = Math.min(100, this.sub.hull + 20);
      this.nextPatrol();
    }
  }

  // ---------- what clients see ----------
  snapshot() {
    const r = (v, k = 100) => Math.round(v * k) / k, s = this.sub;
    return {
      t: 's', time: r(this.time, 1000), phase: this.phase, reason: this.reason,
      patrol: this.patrol, goal: this.goal, killed: this.killed, tons: this.tons, sunk: this.sunk, stats: this.stats, hunted: r(this.hunted),
      sub: {
        x: r(s.x), z: r(s.z), y: r(s.y, 1000), h: r(s.h, 10000), pitch: r(s.pitch, 10000), roll: r(s.roll, 10000), speed: r(s.speed), depth: r(s.depth), vy: r(s.vy),
        throttle: s.throttle, rudder: r(s.rudder), want: r(s.want), silent: s.silent, battle: s.battle, hull: r(s.hull, 10), battery: r(s.battery, 10), oxygen: r(s.oxygen, 10), air: r(s.air, 10),
        tubes: s.tubes, load: s.tb.map((q) => (q.step ? r((q.step - 1 + q.k) / 5) : 0)), tb: s.tb.map((q) => [q.step, r(q.k), q.run ? 1 : 0, r(q.wet), q.shot ? 1 : 0, q.from]), rack: s.rack, reserve: this.reserve, missiles: s.missiles, cm: s.cm, water: s.water.map((w) => r(w, 1000)),
        doors: s.doors, ping: r(s.ping), scopeUp: s.scopeUp, scope: r(s.scope, 1000), mbt: r(s.mbt), blow: s.blow > 0, pump: s.pump, planes: r(s.planes || 0), cav: !!s.cav, noise: Math.round(s.noise || 0), pumping: s.pumping || 0,
      },
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), pitch: r(p.pitch), top: p.top, deck: p.deck ? 1 : 0, box: p.box || 0, st: p.station, seat: p.seat, ai: p.ai ? 1 : 0,
        hp: Math.round(p.hp), down: r(Math.max(0, p.down), 10), work: p.work, mv: p.move, boost: p.boost > 0,
      })),
      ships: this.ships.map((q) => ({ id: q.id, type: q.type, x: r(q.x), z: r(q.z), y: q.y === undefined ? 0 : r(q.y), h: r(q.h, 1000), sp: r(q.speed), hp: Math.max(0, q.hp), sink: r(q.sink, 1000), list: r(q.list), trim: r(q.trim), hunt: q.mode === 'hunt' })),
      torps: this.torps.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000) })),
      etorps: this.etorps.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), on: q.lock === 'sub' ? 1 : 0 })),
      decoys: this.decoys.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), k: q.knuckle ? 1 : 0 })),
      charges: this.charges.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z) })),
      shells: this.shells.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z) })),
      missiles: this.missiles.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), p: r(q.p, 1000) })),
      rafts: this.rafts.map((q) => ({ id: q.id, x: r(q.x), z: r(q.z), k: r(q.k), fast: q.fast ? 1 : 0 })), train: this.train && this.train.i >= 0 ? { i: this.train.i, h: r(this.train.h, 1000) } : null,
      crates: this.crates.map((c) => ({ id: c.id, x: r(c.x), z: r(c.z) })),
      hazards: this.hazards.map((h) => ({ id: h.id, type: h.type, x: h.x, y: h.y, z: h.z, room: h.room, sys: h.sys, name: h.name, fix: r(h.fix), size: r(h.size || 1) })),
      contacts: [...this.contacts.values()].map((c) => ({ id: c.id, type: c.type, x: r(c.x, 1), z: r(c.z, 1), vx: r(c.vx), vz: r(c.vz), q: r(c.q), src: c.src })),
      sonar: { b: r(this.hydro ?? 0, 1000), lock: this.listen ? r(this.listen.t) : -1, heard: (this.heard || []).map((h) => [r(h.b, 1000), r(h.v)]) },
      port: this.harbour?.view() ?? null, way: this.waypoint, report: this.report, plan: this.crew ? { k: this.crew.plan.k, h: r(wrap360(this.crew.plan.h), 1000), depth: this.crew.plan.depth, thr: this.crew.plan.thr, cmd: this.crew.cmd, hold: this.crew.hold } : null,
    };
  }
  drain() { const e = this.events; this.events = []; return e; }
}
