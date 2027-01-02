import { Conn, swap, CAPTAIN } from './conn.js';
import {
  clamp, lerp, wrap, wrap360, fwd, bearingTo, turnToward, swing, nearness, WORLD_R, SUB_REST, PERISCOPE_LIMIT, PERISCOPE_DEPTH, FIRE_LIMIT,
  PATROLS, WEATHER, ROOMS, DOORS, roomAt, groundHeight, bottomAt, PORT, usePort, waveHeight,
  WAY_DEPTHS, ROUTE_MAX, STATIONS, SEATS, TUBES, SPOTS, LEAK_SLOTS, FIRE_SLOTS, SYSTEMS, LADDER, BRIDGE_Y, DECK_Y, HULL, MAST, SAIL_TOP, RACK, LOAD_STEPS, VALVES, VALVE_TIME, DRAIN_TIME, SLEEP, CELLS, CELL_TIME, MISSILE_DEPTH,
} from '../shared/world.js';
import { Crew, ORDERS } from './crew.js';
import { CREW_INFO } from '../shared/crew.js';
import { Mystic, covers } from './mystic.js';
import { cradle, TRUNK } from '../shared/mystic.js';
import * as Watch from './watch.js';
import { Harbour } from './harbour.js';
import { ASHORE, DESK, HATCH, SIDE, calmAt, collideDeck, footed, toPort } from '../shared/harbour.js';
import { SEA, FLOAT, SWIM_FAR, swimAt, overEdge } from '../shared/swim.js';
import { setWarp } from './warp.js';
import { mission } from '../shared/missions.js';
import { Sky, TURN, weather } from '../shared/sky.js';
import { nearPort, openSea } from './seaway.js';
import { shoreAt } from '../shared/coast.js';
import { Mines } from './mines.js';
import * as Masts from './masts.js';
import * as Mission from './missions.js';
import * as Whales from './whales.js';
import { SOUND, EAR } from '../shared/sounds.js';
import { CLASS, classOf, flatTop, pickClass, title } from '../shared/ships.js';
import { BIG, BOATS, cellAt, hull, load, useHull } from '../shared/boats.js';
import { doorFlow } from '../shared/flood.js';
import { Strike } from './strike.js';
import { LOCKS } from '../shared/strike.js';
import { slow } from '../shared/docking.js';
import { airWork, breathe, lieThere, snorkel, stepAir } from './air.js';
import { LADDERS, HATCH_STOP, HATCH_TIME, pose, endOf } from '../shared/ladders.js';

const TELEGRAPH = [-2.5, 0, 2.5, 5, 8, 11];  // astern, stop, slow, half, full, flank (m/s, surfaced)
export const TORP_SPEED = 21;
const TORP_RANGE = 1500;
const SHELL_SPEED = 130;
const MISSILE_SPEED = 75, MISSILE_RANGE = 1400, CREW_MISSILES = 4;
const ETORP_SPEED = 16, ETORP_LIFE = 62;          // enemy homing torpedo
const DECOYS = 6, DECOY_LIFE = 75, DECOY_FADE = 15, SHED = 3, power = (q) => clamp(q.life / DECOY_FADE, 0, 1);   // a decoy runs for more than a minute and then slowly runs down
const G = 9.8;
const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);

const TORP_DEEP = 150;      // as deep as a torpedo can be steered
export class Game {
  constructor({ rng = Math.random, calm = false, crew = false, train = false, home = false, boat = 'seawolf', from = 1 } = {}) {
    this.own = Object.hasOwn(BOATS, boat) ? boat : 'seawolf';   // the boat the crew picked
    this.side = BOATS[this.own].nation; this.foe = this.side === 'US' ? 'RU' : 'US';   // her navy, and the other one
    this.from = clamp(from | 0 || 1, 1, PATROLS);               // the first patrol
    this.homeport = home;        // starts and ends alongside in the harbour
    this.school = train;         // starts with the training trip
    this.rng = rng;
    this.calm = calm;            // tests: hits only cost hull
    this.crew = crew ? new Crew(this) : null;   // sailors worked by the computer
    this.players = new Map();
    this.conn = new Conn(this);  // the captain steers from his own screen
    this.events = [];
    this.time = 0;
    this.nextId = 1;
    this.salt = rng === Math.random ? Math.floor(rng() * 1000) : 0;   // which classes sail in this game
    this.sky = new Sky(rng === Math.random ? undefined : 7);
    this.restart();
  }

  rand(a, b) { return a + (b - a) * this.rng(); }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  emit(e, data = {}) { this.events.push({ e, ...data }); if (e === 'boom' && data.kind !== 'mine' && data.y < 2) this.mines?.blast(data.x, data.y, data.z); }
  log(text, kind = 'info') { this.emit('log', { text, kind }); }

  restart() {
    this.phase = 'play'; this.setBoat(this.own); this.strike = null;
    this.reason = '';
    this.patrol = this.from - 1;
    this.tons = 0;
    this.sunk = 0;
    this.stats = { fired: 0, hits: 0, repairs: 0 };
    this.ships = []; this.torps = []; this.charges = []; this.shells = []; this.missiles = []; this.etorps = []; this.decoys = []; this.lures = [];
    this.hazards = []; this.contacts = new Map(); this.fc = { id: 0, k: 0, asked: false }; this.crates = []; this.rafts = []; this.shots = []; this.whales = [];
    this.route = [];                       // waypoints in order: { x, z, d: depth, t: telegraph }
    this.sub = {
      x: 0, z: 0, y: SUB_REST, depth: 0, h: 0, speed: 0, vy: 0, turn: 0, pitch: 0, roll: 0,
      throttle: 1, rudder: 0, want: 0, silent: false, battle: false, battleAuto: false,
      hull: 100, battery: 100, oxygen: 100, air: 100, candles: 3, burn: 0, snort: false, flow: 0,
      tubes: [1, 1, 1, 1], rack: [4, 4], missiles: Math.min(CREW_MISSILES, hull.missiles), cm: DECOYS,
      // each tube: step 0 loaded, 1 open the breech, 2 torpedo onto the tray, 3 ram, 4 cable, 5 shut the breech. wet: flooded with the outer door open
      tb: [0, 1, 2, 3].map((i) => ({ step: 0, k: 0, run: false, wet: 0, open: false, shot: null, from: i % 2, water: 0, vent: 0, drain: 0 })),
      mbt: 0, pump: false, dv: 0, scope: 0, hk: 0, hto: 0,   // hk: bridge hatch, 0 shut .. 1 open; hto: which way the wheel turns
      water: ROOMS.map(() => 0), doors: DOORS.map(() => true), cell: [0, 0, 0, 0], lid: [0, 0, 0, 0], lidTo: [0, 0, 0, 0], acc: [0, 0, 0, 0], ping: 0, scopeUp: false, ...Masts.fresh(),
    };
    this.harbour = this.homeport ? new Harbour(this) : null;
    this.mines = new Mines(this, () => { const s = this.sub; return { x: s.x, z: s.z, y: s.y, h: s.h, speed: s.speed, bow: hull.bow, stern: hull.stern, half: hull.half }; }, (m, d, along) => { if (d < 15) { this.log('We hit a mine!', 'bad'); this.damageSub(d < 4 ? 30 : 24 * (1 - (d - 4) / 11) + 2, 'Sunk by a mine', -along); } else this.rattle(m.x, m.y, m.z, 90); });
    this.mystic = new Mystic(this); this.clock = 8;
    this.auto = null; this.crew?.reset(); this.conn.reset();
    this.hunted = 0; this.doorT = DOORS.map(() => 0); this.peaceT = 0; this.battleT = 0;
    this.drop = 0;
    for (const p of [...this.players.values()]) if (p.ai) this.players.delete(p.id); else this.spawnPlayer(p);
    this.crew?.fill();
    this.train = null; if (this.crew) this.crew.passive = false;
    if (this.school) { this.school = false; this.train = new Mission.Training(this); if (this.crew) this.crew.passive = true; this.convoy = { h: 0, v: 0 }; this.anchor = { x: 0, z: 0 }; this.report = null; this.killed = 0; this.goal = 1; return; }
    { const q = (mission(this.from, this.salt)?.wx ?? this.from - 1) % WEATHER.length; this.sky.set(q === 2 ? 'storm' : 'clear'); } this.warp = 1; Watch.begin(this, (mission(this.from, this.salt)?.wx ?? this.from - 1) % WEATHER.length); this.goPort(this.side); this.harbour?.begin(); this.nextPatrol();
  }

  /** Several crews play on one server: the shared tables are set to this one's boat and harbour first. */
  use() { useHull(this.boat); usePort(this.base ?? this.side); load.on = !!this.mystic?.on && !this.mystic.out; load.z = cradle().z; }
  /** Another harbour of her navy is the one she belongs to now */
  goPort(id) { this.base = id; usePort(id); }
  /** What stands in the papers for this patrol */
  orders() { const M = this.mission; return { n: this.patrol, k: M.k, name: M.name, brief: M.brief, task: M.task, flat: M.flat, goal: this.goal, weather: this.weather.name, port: PORT.name, land: PORT.land, mines: this.mines.fields.length || undefined }; }
  /** Why time has to run normally, or '' */
  busy() {
    const s = this.sub, h = this.harbour; if (this.phase !== 'play' || this.train) return 'Not now'; if (h && h.k !== 'sea') return 'In harbour'; if (h && h.far < (h.call ? 300 : 130)) return 'Close to the harbour'; if (this.etorps.length || this.torps.length || this.missiles?.length) return 'Weapons in the water'; if (this.hunted > 0) return 'They are hunting us'; if (s.battle) return 'Battle stations'; if (this.hazards.length) return 'Damage aboard'; if (s.oxygen < 20) return 'The air is running out';
    for (const q of this.ships) if (!q.sink && Math.hypot(q.x - s.x, q.z - s.z) < (q.type === 'cargo' || q.type === 'tanker' ? 750 : 900)) return 'Ships are near'; for (const q of this.rafts) if (Math.hypot(q.x - s.x, q.z - s.z) < 250) return 'Life rafts are near'; const q = this.strike; if (q && Math.hypot(q.x - s.x, q.z - s.z) < 260) return 'At the launch area'; const w = this.mystic?.wreck; if (this.mystic?.out || (w?.men && Math.hypot(w.x - s.x, w.z - s.z) < 320)) return 'At the lost boat'; if (this.mines.close()) return 'Mines are near'; return '';
  }
  /** Another boat under the same crew. Everything aboard stays as it is. */
  setBoat(k) { const was = this.boat; this.boat = k; this.use(); if (this.sub && was !== k) { this.sub.missiles = Math.min(this.sub.missiles, hull.missiles); this.sub.want = Math.min(this.sub.want, hull.crush + 30); this.emit('boat', { k }); } }
  pickBoat(p, k) {
    const h = this.harbour, no = (text) => this.emit('deny', { id: p.id, text }); if (!Object.hasOwn(BOATS, k) || k === this.boat) return; if (BOATS[k].nation !== this.side) return no('She belongs to the other navy');
    if (h?.k !== 'moored') return no('You can change boats only in harbour'); if (!p.deck || p.swim || Math.hypot(p.x - DESK.x, p.z - DESK.z) > 2.6) return no('Ask for another boat at the desk in the barracks'); if (this.mission?.big) return no('This job needs the big one'); if (h.below) { h.swap = [p.id, k]; return this.log('One moment: a torpedo is on its way down', 'info'); }
    h.swap = null; h.order(p, k);
  }
  atLock(p) { const L = LOCKS[p.work]; return !!L && Math.hypot(p.x - L.x, p.z - L.z) < 1.6; }
  fromPort(x, z) { return Mission.offPort(this, x, z); }
  newShip(type, x, z, h) { return Mission.vessel(this, type, x, z, h); }

  // ---------- crew ----------
  get humans() { return [...this.players.values()].filter((p) => !p.ai); }
  get reserve() { return this.sub.rack[0] + this.sub.rack[1]; }
  /** A player comes aboard as one of the sailors, and takes over where that sailor stood. */
  addPlayer(id, name, like) {
    const used = new Set(this.humans.map((p) => p.color));
    let color = Number.isInteger(like) && like >= 0 && like < CREW_INFO.length && !used.has(like) ? like : 0; while (used.has(color)) color++;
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
      x: 0.2 + (p.color % 2) * 0.5, y: 0, z: 0.3 + Math.floor(p.color / 2) * 0.55, yaw: 0, pitch: 0, top: false, deck: false, swim: false, low: false, box: null,
      station: null, seat: null, job: null, stuck: 0, hp: 100, down: 0, dead: false, mask: false, choke: 0, lad: null, lt: 0, work: null, move: 0, boost: 0, input: {},
    });
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.harbour?.drop(p); this.players.delete(id);
    this.log(`${p.name} left the boat`);
    if (!p.ai && p.color === CAPTAIN) this.conn.drop(); if (this.crew && !p.ai) this.crew.add(p.color);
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
    if (on) for (let i = 0; i < DOORS.length; i++) this.doorT[i] = Math.min(this.doorT[i], 0.6 + i * 0.35);
    this.emit('battle', { on, auto: !p }); this.log(on ? `${p ? p.name + ': b' : 'B'}attle stations!` : `${p ? p.name + ': s' : 'S'}ecure from battle stations`, on ? 'bad' : 'good');
  }
  stepBattle(dt) {
    const s = this.sub; if (!s.battle) return;
    for (let i = 0; i < DOORS.length; i++) {      // a door left open is pulled shut once everybody is through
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
    this.use();
    const s = this.sub; if (p.lad && ['use', 'sit', 'door', 'dock', 'coffee'].includes(m.t)) return;
    switch (m.t) {
      case 'move': {
        if (p.down > 0 || (Number.isInteger(m.c) && m.c !== p.color)) return;      // sent before he became somebody else
        p.yaw = finite(m.yaw); p.pitch = clamp(finite(m.pitch), -1.55, 1.55);
        p.move = clamp(finite(m.mv), 0, 2); p.low = !!m.lo && !p.station && !p.seat && !p.lad;
        if (p.station || p.seat) return;
        if (p.lad) { const T = LADDERS[p.lad].T; p.lt = clamp(finite(m.k, p.lt), 0, p.lad === 'main' && s.hk < 1 && p.lt <= HATCH_STOP + 0.01 ? HATCH_STOP : T); const q = pose(p.lad, p.lt); p.x = q.x; p.y = q.y; p.z = q.z; return; }
        if (p.swim) { const moored = this.harbour?.k === 'moored'; p.y = clamp(finite(m.y), -14, 7); [p.x, p.z] = swimAt(finite(m.x), finite(m.z), p.y, moored); return; }
        if (p.deck) { const h = this.harbour, [x, z, y] = collideDeck(clamp(finite(m.x), -6, 36), clamp(finite(m.z), -72, 80), p.x, p.z, footed(h?.k, p), h?.hatch ?? 0); p.x = x; p.z = z; p.y = clamp(finite(m.y), y - 0.1, y + 1.2); return; }
        p.x = clamp(finite(m.x), -3, 3); p.z = clamp(finite(m.z), -20, 23.3); p.y = clamp(finite(m.y), 0, 9);
        return;
      }
      case 'use': return this.useStation(p, m.s);
      case 'sit': return this.sit(p, m.s);
      case 'sleep': if (!SEATS[p.seat]?.lie || p.down > 0) return; if (!p.sleep && s.battle) return this.emit('deny', { id, text: 'Nobody sleeps at battle stations' }); { const no = p.sleep ? '' : Watch.may(this, p); if (no) return this.emit('deny', { id, text: no }); } p.sleep = !p.sleep; p.slept = 0; return;
      case 'leave': if (p.station === 'pilot' || p.station === 'mate') return void this.mystic.leave(p); if (p.seat) this.stand(p); p.station = null; p.input = {}; return;
      case 'order': {         // a player tells the crew what to do
        if (!this.crew || this.phase !== 'play') return;
        if (m.k === 'fire') { this.crew.hold = !this.crew.hold; this.emit('bell'); return this.log(`${p.name}: ${this.crew.hold ? 'Hold your fire' : 'Weapons free'}`, 'good'); }
        if (m.k === 'drain') { if (!s.pump && s.depth > SHED) return this.emit('deny', { id: p.id, text: 'The sea holds the cabin drain shut down here: surface first' }); this.emit('bell'); return this.openDrain(!s.pump); }
        if (!Object.hasOwn(ORDERS, m.k)) return;
        if (m.k === 'way' && !this.waypoint) return this.emit('deny', { id: p.id, text: 'Mark a route on the nav chart first' });
        this.conn.drop(); this.crew.cmd = m.k; this.crew.t = 0; this.crew.rest = null; this.emit('bell'); return this.log(`${p.name}: ${ORDERS[m.k]}`, 'good');
      }
      case 'conn': return this.conn.input(p, m);
      case 'swap': return swap(this, p, m.color);
      case 'battle':
        if (this.phase !== 'play' || p.down > 0 || this.battleT > this.time) return;
        this.battleT = this.time + 1.5; return this.battle(!s.battle, p);
      case 'climb': return this.climb(p, m.to, m);
      case 'dock': return this.harbour?.act(p, m.a);
      case 'air': return airWork(this, p, m);
      case 'door': {
        const i = m.i | 0;
        if (i < 0 || i >= DOORS.length || p.top || Math.abs(p.z - DOORS[i]) > 2.4) return;
        s.doors[i] = !s.doors[i];
        return this.emit('door', { i, open: s.doors[i] });
      }
      case 'coffee':
        if (p.top || !this.near(p, SPOTS.coffee, 2.4)) return;
        p.boost = 45; p.hp = Math.min(100, p.hp + 40); return this.emit('coffee', { id });
      case 'work': return void (p.work = typeof m.k === 'string' ? m.k.slice(0, 24) : null);
      case 'keys': {        // held axes from a station, each -1..1
        p.input = { x: clamp(finite(m.x), -1, 1), y: clamp(finite(m.y), -1, 1), z: clamp(finite(m.z), -1, 1), u: clamp(finite(m.u), -1, 1), w: clamp(finite(m.w), -1, 1) };      // u, w: side thrusters and tilt of the Mystic, for a pilot who is alone
        return;
      }
      case 'act': return this.stationAction(p, m);
      case 'chat': {
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (text) this.emit('chat', { name: p.name, color: p.color, text });
        return;
      }
      case 'boat': return this.pickBoat(p, m.k);
      case 'warp': return setWarp(this, p, m.n | 0, p.station === 'helm');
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
    if (!q || p.down > 0 || (q.shore ? !p.deck || p.swim || p.lad : p.top) || p.station || p.seat || !this.near(p, q, 2.2)) return;
    this.relieve(p, key);
    const on = this.sitting(key) || this.at(key); if (on) return this.emit('deny', { id: p.id, text: `${on.name} is sitting there` });
    Object.assign(p, { seat: key, x: q.x, y: q.y || 0, z: q.z, move: 0, work: null });
  }
  /** The computer's sailors give their place to a player. */
  relieve(p, key) { const on = this.at(key) || this.sitting(key); if (on?.ai && !p.ai) { this.crew.yield(on); this.crew.left[key] = this.time; } }
  stand(p) { const q = SEATS[p.seat]; p.seat = null; p.sleep = false; p.x = q.out[0]; p.z = q.out[1]; }

  climb(p, to, m) {
    const s = this.sub, h = this.harbour; let lad, high;
    if (p.down > 0 || p.station || p.seat || (p.deck && !p.lad && footed(h?.k, p) === 'quay')) return;
    if (p.lad) return to === 'off' ? this.stepOff(p) : undefined;
    if (p.deck) {
      const moored = h?.k === 'moored', steps = ['quay0', 'quay1', 'hullL', 'hullR'].find((k) => { const [x, , z] = endOf(k, !p.swim); return (moored || k[0] === 'h') && Math.hypot(p.x - x, p.z - z) < (p.swim ? 2.4 : 1.6); });
      if (to === 'swim') { if (p.swim || !overEdge(finite(m?.x, p.x), finite(m?.z, p.z), p.x, moored)) return; h?.drop(p); Object.assign(p, { swim: true, work: null }); return this.emit('overboard', { id: p.id }); }
      if (to === 'steps') { if (!steps || (p.swim && p.y < SEA - FLOAT - 1.6)) return; lad = steps; high = !p.swim; } else if (p.swim) return;
      else if (to === 'hatch' && h?.open && h.hatch > 0.9 && this.near(p, HATCH, 2.6)) { if (h.below) return this.emit('deny', { id: p.id, text: 'A torpedo is coming down there' }); lad = 'hatch'; high = true; } else if (to === 'bridge' && this.near(p, SIDE, 3)) { lad = 'side'; high = false; } else return;
    } else if (p.top && to === 'deck') {
      if (Math.abs(s.speed) > 4.5 && h?.k !== 'in') return this.emit('deny', { id: p.id, text: 'Too fast to walk on deck: slow down first' });
      lad = 'side'; high = true;
    } else if (!p.top && to === 'hatch') {
      if (!h?.open || h.hatch < 0.9 || !this.near(p, { x: 0.5, z: -12.5 }, 2)) return;
      if (h.below) return this.emit('deny', { id: p.id, text: 'A torpedo is coming down there' });
      lad = 'hatch'; high = false;
    } else if (!p.top && to === 'mystic') {
      if (!this.near(p, { x: TRUNK.x, z: 22.3 }, 2.2)) return; if (!this.mystic.on) return this.emit('deny', { id: p.id, text: 'There is nothing on top of this hatch' }); if (this.mystic.out) return this.emit('deny', { id: p.id, text: 'The Mystic is out' });
      lad = 'mystic'; high = false;
    } else if (p.top) {
      if (!this.near(p, SPOTS.ladderTop, 3)) return;
      if (s.hk < 1) return this.emit('deny', { id: p.id, text: 'The hatch is shut: turn the wheel first' });
      lad = 'main'; high = true;
    } else {
      if (!this.near(p, SPOTS.ladderIn, 2)) return;
      lad = 'main'; high = false;
    }
    h?.drop(p); const L = LADDERS[lad], [x, y, z] = endOf(lad, high); Object.assign(p, { lad, lt: high === (L.up > 0) ? L.T : 0, x, y, z, work: null, move: 0 });
  }
  /** At the end of the ladder: stand up there, or down here. */
  stepOff(p) {
    const L = LADDERS[p.lad], far = p.lt > L.T - 0.06; if (!far && p.lt > 0.06) return; const high = far === (L.up > 0), [x, y, z] = endOf(p.lad, high); Object.assign(p, { swim: false, ...(high ? L.high : L.low), lad: null, lt: 0, work: null, x, y, z }); if (L === LADDERS.mystic && high) { this.mystic.enter(p); return this.emit('climb', { id: p.id, top: false, deck: false }); } this.emit('climb', { id: p.id, top: p.top, deck: p.deck });
  }
  /** Off the ladder or the deck in a hurry: everybody ends up at the foot of the ladder in the control room. */
  slide(p) { this.harbour?.drop(p); Object.assign(p, { top: false, deck: false, swim: false, lad: null, lt: 0, station: null, work: null, x: LADDER.x - 0.55, y: 0, z: LADDER.z }); this.emit('climb', { id: p.id, top: false, deck: false, way: 'slide' }); }
  /** The bridge hatch: somebody under it, or beside it on the bridge, turns the wheel. It shuts by itself when the boat goes down. */
  stepHatch(dt) {
    const s = this.sub; if (s.hk > 0 && (s.want > 1.5 || s.depth > 1)) { s.hk = Math.max(0, s.hk - dt / 1.4); s.hto = 0; if (!s.hk) this.emit('hatch2', { open: false }); }
    for (const p of this.players.values()) {
      if (p.work !== 'hatch') { p.wheel = false; continue; }
      if (!(p.lad === 'main' ? Math.abs(p.lt - HATCH_STOP) < 0.5 : p.top && !p.deck && !p.lad)) continue;
      if (s.want > 1.5 || s.depth > 1) { if (!(p.denyT > this.time)) { p.denyT = this.time + 3; this.emit('deny', { id: p.id, text: 'The sea is over the hatch: surface first' }); } continue; }
      if (s.hk === 1 && [...this.players.values()].some((q) => q !== p && q.lad === 'main' && q.lt > HATCH_STOP + 0.05)) continue;
      if (!p.wheel) { p.wheel = true; if (s.hk === s.hto) s.hto = 1 - s.hto; }
      const was = s.hk; s.hk = clamp(s.hk + (s.hto ? dt : -dt) / HATCH_TIME, 0, 1); if (s.hk === s.hto && was !== s.hk) { p.work = null; this.emit('hatch2', { open: s.hto === 1 }); } break;
    }
  }

  stationAction(p, m) {
    const s = this.sub, a = m.a;
    if (this.phase !== 'play') return;
    if (a === 'decoy' && ['helm', 'ballast', 'sonar', 'weapons', 'missile'].includes(p.station)) return this.launchDecoy(p);
    if ((a === 'esm' || a === 'radar') && ['periscope', 'nav', 'sonar'].includes(p.station)) return Masts.raise(this, p, a);
    switch (p.station) {
      case 'pilot': case 'mate': return this.mystic.act(p, a);
      case 'helm':
        if (a === 'up') s.throttle = Math.min(5, s.throttle + 1);
        if (a === 'down') s.throttle = Math.max(0, s.throttle - 1);
        if (a === 'silent') { s.silent = !s.silent; this.log(s.silent ? 'Silent running' : 'Normal running'); }
        if (a === 'up' || a === 'down') this.emit('bell');
        break;
      case 'ballast':
        if (a === 'preset') { s.want = [0, PERISCOPE_DEPTH, 40, 80][clamp(m.v | 0, 0, 3)]; this.emit('order', { depth: s.want }); }
        if (a === 'depth') { s.want = clamp(finite(m.v), 0, hull.crush + 30); this.emit('order', { depth: Math.round(s.want) }); }
        if (a === 'snort') snorkel(this, p);
        if (a === 'pump') {
          if (!s.pump && s.depth > SHED) { this.emit('deny', { id: p.id, text: 'The sea holds the cabin drain shut down here: surface first' }); break; }
          this.openDrain(!s.pump);
        }
        if (a === 'blow') {
          if (s.air < 60) { this.emit('deny', { id: p.id, text: 'Not enough compressed air: surface to refill' }); break; }
          s.air -= 60; s.want = 0; s.vy = Math.max(s.vy, 2.5); s.blow = 9; s.pump = false;
          this.emit('blow'); this.log('Emergency blow!', 'warn');
        }
        break;
      case 'sonar': if (a === 'ping') this.ping(p); if (a === 'class') this.classify(p, String(m.v)); break;
      case 'periscope': if (a === 'mark') this.mark(p, finite(m.b), clamp(finite(m.tol, 0.03), 0.005, 0.06)); break;
      case 'lookout': if (a === 'mark') this.mark(p, finite(m.b), clamp(finite(m.tol, 0.03), 0.005, 0.06)); break;
      case 'weapons': if (a === 'kind') this.swapTorpedo(p, m.tube | 0, m.v); if (a === 'solve') this.askSolution(p, m.target | 0); if (a === 'ready') this.readyTube(p, m.tube | 0);
        if (a === 'wire') this.guide(m.tube | 0, Number.isFinite(m.off) ? clamp(m.off, -0.8, 0.8) : null, m.target, m.deep); if (a === 'fire') this.fire(p, m.tube | 0, m.target | 0, clamp(finite(m.off), -0.5, 0.5)); break;
      case 'missile': if (a === 'solve') this.askSolution(p, m.target | 0); if (a === 'code') this.strike?.type(p, m.n | 0); if (a === 'lid') this.openCell(p, clamp(m.i | 0, 0, 3)); if (a === 'missile') this.launchMissile(p, m.target | 0, clamp(m.i | 0, 0, 3)); break;
      case 'nav':
        if (a === 'way') { if (this.route.length >= ROUTE_MAX) return this.emit('deny', { id: p.id, text: `The route is full: ${ROUTE_MAX} points` }); this.route.push({ x: clamp(finite(m.x), -WORLD_R, WORLD_R), z: clamp(finite(m.z), -WORLD_R, WORLD_R), d: this.wayDepth(m.d), t: clamp(Math.round(finite(m.v, 3)), 2, 5) }); }
        if (a === 'wayset') { const w = this.route[m.i | 0]; if (w) { w.d = this.wayDepth(m.d ?? w.d); w.t = clamp(Math.round(finite(m.v, w.t)), 2, 5); } }
        if (a === 'waydel') this.route.splice(m.i | 0, 1);
        if (a === 'clear') this.route = [];
        if ((a === 'waydel' || a === 'clear') && !this.route.length && this.crew?.cmd === 'way') this.crew.cmd = 'auto';
        break;
    }
  }

  // ---------- finding things ----------
  track(ship, src, q, jitter = 0) {
    const old = this.contacts.get(ship.id);
    const f = fwd(ship.h);
    const c = {
      id: ship.id, type: src !== 'visual' && !(old && old.seen) && !ship.known && !ship.rough ? null : ship.type, cls: ship.known || (old && old.cls) || src === 'visual' ? ship.cls : undefined, seen: (old && old.seen) || src === 'visual',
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
    this.emit('ping', { own: true, x: s.x, z: s.z }); this.mines.ping();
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

  /** The operator says what he hears. Right: the contact gets its name everywhere. Wrong: he has to listen again. */
  classify(p, k) {
    const no = (text) => this.emit('deny', { id: p.id, text }), id = this.listen?.id, sh = id && (this.ships.find((q) => q.id === id) || this.whales.find((q) => q.id === id)); if (!SOUND[k]) return;
    if (!sh) return no('Hold the yellow line on a beam first'); if (sh.known) return no('We already know what that is');
    if ((sh.ear || 0) < EAR) return no('Listen a little longer'); if (this.unsure > this.time) return no('Listen again before you decide');
    const C = sh.kind ? null : classOf(sh); if (C && k !== C.k && CLASS[k]?.type === C.type) { this.unsure = this.time + 5; sh.rough = true; if (!this.contacts.has(id)) this.track(sh, 'sonar', 0.62, 32); this.contacts.get(id).type = sh.type; this.emit('classed', { id, k, ok: false, near: true, by: p.id }); return; }
    if (k !== (sh.kind || C.k)) { this.unsure = this.time + 5; this.emit('classed', { id, k, ok: false, by: p.id }); return; }
    sh.known = true; if (!this.contacts.has(id)) this.track(sh, 'sonar', 0.62, 32); Object.assign(this.contacts.get(id), { type: sh.type, cls: sh.cls }); this.emit('classed', { id, k, ok: true, by: p.id }); this.log(`Sonar: ${C ? title(C) : SOUND[k].name}`, 'good');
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
      const allow = tol + Math.atan2(classOf(sh).len * 0.5, d);
      if (off < allow && d < bd) { best = sh; bd = d; }
    }
    if (!best) return this.emit('deny', { id: p.id, text: 'No ship under the crosshair' });
    this.contacts.delete(best.id); best.known = true;
    this.track(best, 'visual', 1);
    this.emit('mark', { id: best.id, by: 'eye' }); Mission.photo(this, best, bd, p);
    this.log(`Marked: ${title(classOf(best))}, ${Math.round(bd / 10) * 10} m`, 'good');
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
    if (T.shot) return; if (c0?.type === 'whale') return deny('That is a whale. Leave her alone');
    if (c0) { const q = fwd(s.h), sol = Game.solve(s.x + q.x * hull.bow, s.z + q.z * hull.bow, c0); if (sol && Math.abs(wrap(sol.h - s.h)) > 2.1) return deny('Target is behind us: turn the boat'); }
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
      if (T.step === 1 && T.wet <= 0 && T.water > 0) { const w = T.water; T.water = Math.max(0, w - dt * T.drain * (T.vent > 0.5 ? 1 : 0.1) * (0.3 + 1.3 * Math.sqrt(w)) / DRAIN_TIME); if (!T.water) this.emit('drained', { tube: i }); }
      if (T.shot && T.wet >= 1) { const q = T.shot; T.shot = null; if (s.tubes[i] && s.depth <= FIRE_LIMIT) this.shoot(i, q.target, q.off); }
    });
  }
  /** The torpedo leaves from its own tube: odd numbers to port, even numbers to starboard. */
  shoot(tube, targetId, off) {
    const s = this.sub, T = s.tb[tube];
    let h = s.h + off; const err = this.rand(-1, 1) * 0.16;
    const f = fwd(s.h), side = Math.sign(TUBES[tube].x) * 2.1, ox = s.x + f.x * (hull.bow - 7) - f.z * side, oz = s.z + f.z * (hull.bow - 7) + f.x * side;
    const c = this.contacts.get(targetId);
    if (c) {
      const sol = Game.solve(ox, oz, c);
      if (sol) {
        h = sol.h + off + (1 - this.sure(c)) * err;
      }
    }
    s.tubes[tube] = 0; Object.assign(T, { step: 1, k: 0, run: false, open: false, water: 1, vent: 0, drain: 0 });
    this.stats.fired++; if (!T.from) for (const q of this.torps) if (q.wire && q.tube === tube) this.cutWire(q);
    this.torps.push({ kind: T.from, tube, wire: !T.from, strain: 0, off, err, tgt: targetId, id: this.nextId++, x: ox, z: oz, y: Math.min(-2.6, s.y + (TUBES[tube].y > 1.2 ? 0.5 : -0.5)), h: s.h, want: h, run: 0, deep: this.ships.some((q) => q.id === targetId && q.type === 'hunter') ? targetId : 0 });
    this.emit('launch', { tube, target: targetId });
    this.log(`Tube ${tube + 1} fired`, 'good');
    for (const sh of this.ships) {
      if (sh.type === 'destroyer' && Math.hypot(sh.x - s.x, sh.z - s.z) < 420) this.alertShip(sh, 0.35, 70);
    }
  }

  /** Steering a torpedo over its wire: a bit to port or starboard (off), up or down (deep: metres under water), or to another target, which gives the depth back to the torpedo */
  guide(tube, off, target, deep) { const q = this.torps.find((o) => o.wire && o.tube === tube); if (!q) return; if (Number.isFinite(deep)) q.dep = clamp(deep, 2.6, TORP_DEEP); else if (target !== undefined) q.dep = undefined; off ??= q.off; if (target !== undefined && target !== q.tgt && this.contacts.has(target)) { q.tgt = target; q.deep = this.ships.some((o) => o.id === target && o.type === 'hunter') ? target : 0; } if (this.contacts.has(q.tgt)) q.free = undefined; else { q.free ??= q.want - q.off; q.want = q.free + off; } q.off = off; }
  cutWire(q) { q.wire = false; this.emit('wirecut', { tube: q.tube, id: q.id }); this.log(`The wire to torpedo ${q.tube + 1} broke: it runs straight on`, 'warn'); }
  /** A hard turn or a steep dive pulls at the wire. It stands a few seconds of that. */
  pullWire(q, dt) {
    const s = this.sub, load = Math.max(Math.abs(s.turn) / 0.07, Math.abs(s.vy) / 2.1); q.strain = clamp(q.strain + (load > 1 ? Math.min(load - 1, 1.2) * 0.42 : -0.16) * dt, 0, 1);
    if (q.strain >= 1) return this.cutWire(q); if (q.strain > 0.35 && !(this.wireT > this.time)) { this.wireT = this.time + 8; this.emit('strain', { tube: q.tube }); this.log(Math.abs(s.turn) / 0.07 > Math.abs(s.vy) / 2.1 ? 'Easy on the rudder: the wire is tight' : 'Change depth slowly: the wire is tight', 'warn'); }
  }
  /** Where a torpedo on the wire should go: the plot tells it, again and again */
  onWire(q) { const c = this.contacts.get(q.tgt); if (!c) return; const e = Math.hypot(c.x - q.x, c.z - q.z); if (e < 42) { q.over = true; return; } if (q.over && e < 130) return; q.over = false; const sol = Game.solve(q.x, q.z, c); if (sol) q.want = sol.h + q.off + (1 - this.sure(c)) * q.err; }
  /** A torpedo of its own mind listens ahead: the nearest ship, or the noise maker she threw out */
  seek(q, dt) {
    q.blind = Math.max(0, (q.blind || 0) - dt); q.lock = 0; if (q.run < 110 || q.blind) return; const ahead = (x, z) => Math.abs(wrap(bearingTo(q.x, q.z, x, z) - q.h)) < (q.seen ? 1.2 : 0.8); let best = 0;
    for (const o of this.ships) { if (o.sink || q.lost || (o.type === 'hunter') !== !!q.deep) continue; const f = fwd(o.h), L = classOf(o).len * 0.42, a = clamp((q.x - o.x) * f.x + (q.z - o.z) * f.z, -L, L), x = o.x + f.x * a * 0.5, z = o.z + f.z * a * 0.5, e = Math.hypot(x - q.x, z - q.z); if (e > 260 || !ahead(x, z)) continue; const v = (1.1 - e / 260) * (o.id === q.tgt ? 1.25 : 1); if (v > best) { best = v; q.lock = 1; q.want = bearingTo(q.x, q.z, x + f.x * o.speed * e / TORP_SPEED, z + f.z * o.speed * e / TORP_SPEED); } }
    for (const c of this.lures) { const e = Math.hypot(c.x - q.x, c.z - q.z); if (e > 260 || q.fooled?.has(c.id) || !ahead(c.x, c.z)) continue; const v = (1.15 - e / 260) * 2.1 * power(c); if (v > best) { best = v; q.lock = 2; q.want = bearingTo(q.x, q.z, c.x, c.z); if (e < 9) { (q.fooled ??= new Set()).add(c.id); q.blind = 4; if (this.rng() < 0.6) { q.lost = true; q.run = Math.max(q.run, TORP_RANGE - 190); } } } }
    if (q.lock) { if (!q.seen) { q.seen = true; this.emit('active', { tube: q.tube, id: q.id, decoy: q.lock === 2 }); } } else if (q.seen) q.want = q.h + 0.9;      // lost it: circle and search
  }
  /** A warship that hears a homing torpedo throws out a noise maker. Nobody can do that against a wire. */
  lure(q) {
    for (const o of this.ships) { if (o.sink || !['destroyer', 'hunter'].includes(o.type) || (o.type === 'hunter') !== !!q.deep) continue; const d = Math.hypot(o.x - q.x, o.z - q.z); if (d > (o.type === 'hunter' ? 150 : 190) || (q.met ??= new Set()).has(o.id)) continue; q.met.add(o.id); o.lures ??= classOf(o).hp >= 150 ? 3 : 2; if (!o.lures || this.rng() > (o.type === 'hunter' ? 0.35 : o.mode === 'hunt' ? 0.65 : 0.4)) continue;
      o.lures--; const f = fwd(o.h), L = classOf(o).len / 2 + 14, k = this.rng() < 0.5 ? -1 : 1; this.lures.push({ id: this.nextId++, x: o.x - f.x * L - f.z * k * 16, y: o.type === 'hunter' ? o.y : -4, z: o.z - f.z * L + f.x * k * 16, life: 45 }); this.emit('edecoy', { x: o.x, y: o.y ?? -4, z: o.z }); this.log('She dropped a decoy', 'warn'); }
  }

  /** Lid of an upright tube: open it, or shut it again */
  openCell(p, i) {
    const s = this.sub, deny = (text) => this.emit('deny', { id: p.id, text }); if (this.harbour?.over(i)) return deny(`The crane is lowering a missile into tube ${i + 1}`); if (s.lidTo[i]) { s.lidTo[i] = 0; return this.emit('lid', { i, open: false }); } if (this.mystic.on && covers(i)) return deny('The Mystic lies on top of this lid');
    if (!s.cell[i]) return deny(`Tube ${i + 1} is empty`); if (s.depth > MISSILE_DEPTH) return deny(`Too deep to open a tube: come up to ${MISSILE_DEPTH} m`); if (s.acc[i] > 0) return deny(`The access door of tube ${i + 1} is open: shut it first`); s.lidTo[i] = 1; this.emit('lid', { i, open: true });
  }
  /** The missiles aboard are spread over the four tubes. The sea shuts the lids when she goes too deep. */
  stepCells(dt) {
    const s = this.sub, sum = () => s.cell.reduce((a, b) => a + b, 0); while (sum() < s.missiles) s.cell[s.cell.indexOf(Math.min(...s.cell))]++; while (sum() > Math.max(0, s.missiles)) s.cell[s.cell.lastIndexOf(Math.max(...s.cell))]--;
    for (let i = 0; i < 4; i++) { if (s.lidTo[i] && s.depth > MISSILE_DEPTH + 3) { s.lidTo[i] = 0; this.emit('lid', { i, open: false }); this.log(`Tube ${i + 1} shuts: too deep for a missile`, 'warn'); } s.lid[i] = clamp(s.lid[i] + (s.lidTo[i] ? dt : -dt) / CELL_TIME, 0, 1); }
    if (s.battle) for (let i = 0; i < 4; i++) if (s.acc[i] > 0 && ![...this.players.values()].some((p) => p.work === 'acc' + i)) { s.acc[i] = Math.max(0, s.acc[i] - dt / 3.4); if (!s.acc[i]) this.emit('access', { i, open: 0, end: 1 }); }
    if (this.lidT && this.time > this.lidT[1]) { const i = this.lidT[0]; this.lidT = null; if (s.lidTo[i]) { s.lidTo[i] = 0; this.emit('lid', { i, open: false }); } }
  }
  /** Anti-ship missile: gas throws it out of the tube, it breaks the surface, lights its engine and skims the waves. Strong, rare and very visible. */
  launchMissile(p, targetId, i = 0) {
    const s = this.sub, deny = (text) => this.emit('deny', { id: p.id, text });
    const c = this.contacts.get(targetId), sh = this.ships.find((q) => q.id === targetId && !q.sink);
    if (s.missiles <= 0) return deny('No missiles left: pick up supplies');
    if (s.depth > MISSILE_DEPTH) return deny(`Too deep to launch: come up to ${MISSILE_DEPTH} m`);
    if (!s.cell[i]) return deny(`Tube ${i + 1} is empty`);
    if (!c || !sh) return deny('A missile needs a target on the chart');
    if (sh.type === 'hunter') return deny('A missile cannot reach a submarine under water');
    if (Math.hypot(c.x - s.x, c.z - s.z) > MISSILE_RANGE) return deny('Target is out of range');
    if (this.missiles.length) return deny('Wait for the missile in the air');
    if (s.lid[i] < 1) return deny(s.lidTo[i] ? 'The lid is still opening' : `Open tube ${i + 1} first`);
    s.missiles--; s.cell[i]--; this.stats.fired++; this.lidT = [i, this.time + 2.5];
    const f = fwd(s.h), c0 = cellAt(i), y = s.y + 3;
    this.missiles.push({ id: this.nextId++, target: sh.id, x: s.x - f.z * c0.x - f.x * c0.z, z: s.z + f.x * c0.x - f.z * c0.z, y, h: s.h, p: 1.5, run: 0, air: 0 });
    this.emit('launch', { tube: -1, cell: i, target: sh.id }); this.log('Missile away', 'good');
    for (const q of this.ships) if (q.type === 'destroyer' && Math.hypot(q.x - s.x, q.z - s.z) < 1100) this.alertShip(q, 0.8, 60);
  }
  stepMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const q = this.missiles[i], f = fwd(q.h), sh = this.ships.find((o) => o.id === q.target && !o.sink);
      if (!q.air) { q.y += 15 * dt; q.x += f.x * 1.5 * dt; q.z += f.z * 1.5 * dt; if (q.y >= 4) { q.air = 0.001; this.emit('ignite2', { x: q.x, z: q.z }); } continue; }
      q.air += dt; const v = Math.min(MISSILE_SPEED, 18 + q.air * 30), want = q.air < 1.2 ? 1.1 : clamp((9 - q.y) * 0.05, -0.5, 0.3);
      q.p += clamp(want - q.p, -dt * 1.6, dt * 1.6); q.y = Math.max(3, q.y + Math.sin(q.p) * v * dt);
      if (sh && q.air > 0.8) q.h = turnToward(q.h, bearingTo(q.x, q.z, sh.x, sh.z), dt * 1.5);
      q.x += f.x * Math.cos(q.p) * v * dt; q.z += f.z * Math.cos(q.p) * v * dt; q.run += v * dt;
      let gone = q.run > MISSILE_RANGE * 1.5 || groundHeight(q.x, q.z) > q.y;
      // close-in guns: every warship that has them, sees it and can reach it fires until it is past or falls
      if (!gone) for (const d of this.ships) {
        const g = classOf(d).guns, e = g && !d.sink ? Math.hypot(d.x - q.x, d.z - q.z) : 999; if (e > (d.mode === 'hunt' || d.alert > 0.3 ? 250 : 130)) continue; q.seen ??= {};
        if (q.seen[d.id] === undefined) { q.seen[d.id] = this.rng() < g[0] ? this.time + 0.7 + this.rng() * 1.7 : Infinity; this.emit('ciws', { id: d.id, x: d.x, z: d.z }); this.log(`${classOf(d).name} opens fire at the missile`, 'warn'); }
        d.gunT = this.time + 0.12; d.gunAt = q.id; if (this.time < q.seen[d.id]) continue;
        this.emit('boom', { kind: 'air', x: q.x, y: q.y, z: q.z }); this.log('Missile shot down', 'bad'); this.emit('shot', { id: q.id }); gone = true; break;
      }
      if (!gone) for (const o of this.ships) {
        if (o.sink > 0 || o.type === 'hunter') continue;
        const T = classOf(o), g = fwd(o.h), dx = q.x - o.x, dz = q.z - o.z;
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
    const T = classOf(sh);
    this.tons += T.tons; this.sunk++; { const M = this.mission, k = M?.k; if (M?.flat ? T.rare : k === 'hunter' ? sh.type === 'hunter' : k === 'convoy' || !k) this.killed++; }
    this.emit('sunk', { type: sh.type, cls: T.k, x: Math.round(sh.x), z: Math.round(sh.z), tons: T.tons });
    this.log(`${title(T)} sunk! +${T.tons.toLocaleString('en-US')} tons`, 'good');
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
    dmg *= hull.hurt; s.hull = Math.max(0, s.hull - dmg);
    this.emit('hit', { dmg });
    if (!this.calm) {
      const leaks = Math.floor(dmg / 9 + this.rng() * 0.9); z = clamp(z, -16, 16);
      for (let i = 0; i < Math.min(leaks, 3); i++) { const q = this.slotNear('leak', z); if (q !== undefined) this.addHazard('leak', q); }
      if (this.rng() < dmg / 42) { const q = this.slotNear('fire', z); if (q !== undefined) this.addHazard('fire', q); }
      if (this.rng() < dmg / 32) this.addHazard('broken');
    }
    if (s.hull <= 0) this.lose(why);
  }
  /** Something went off in the water near us, without hitting. Close, or one after the other, it still opens a seam or breaks a cable. */
  rattle(x, y, z, reach = 75) {
    const s = this.sub; if (this.phase !== 'play') return; const f = fwd(s.h), along = clamp((x - s.x) * f.x + (z - s.z) * f.z, 4 - hull.stern, hull.bow - 4), v = clamp(1.1 - Math.hypot(x - s.x - f.x * along, y - s.y, z - s.z - f.z * along) / reach, 0, 1); if (v <= 0.02) return;
    const at = clamp(-along, -16, 16); this.worn = Math.min(2.4, (this.worn || 0) + v * 0.8); this.emit('near', { v: Math.round(v * 100) / 100, z: Math.round(at * 10) / 10 }); if (this.calm) return;
    if (v > 0.72 || this.worn > 1.3) { const i = this.slotNear('leak', at); if (i !== undefined) this.addHazard('leak', i); this.worn = Math.max(0, this.worn - 0.9); this.emit('creak'); if (v > 0.5 && this.rng() < 0.35) this.addHazard('broken'); }
  }
  lose(reason) {
    if (this.phase !== 'play') return;
    this.phase = 'lost'; this.reason = reason;
    for (const p of this.players.values()) p.station = null;
    this.emit('lost', { reason });
  }

  // ---------- patrols ----------
  /** How sharp the enemy is: patrol 1 is for learning, full strength from patrol 4. */
  get skill() { return this.patrol > PATROLS ? Math.min(1, 0.7 + (this.patrol - PATROLS) * 0.03) : Math.min(0.7, 0.5 + this.patrol * 0.05); }
  /** What the patrol asks for, and the weather it brings */
  get mission() { return mission(this.patrol, this.salt); }
  get mood() { const wx = (this.mission?.wx ?? Math.max(1, this.patrol) - 1) % WEATHER.length; return wx === 2 || this.train ? wx : Watch.light(Watch.hour(this)); }
  get weather() { return weather(this.mood, this.sky); }
  /** Clouds, rain and storms come and go */
  skies(dt) { if (this.calm || this.train) return; const rough = this.mood === 2; if (rough !== !!this.rough) { this.rough = rough; this.sky.set(rough ? 'storm' : 'clear'); } const k = this.sky.step(dt, rough); if (k) { this.emit('sky', { k }); if (!rough) this.log(TURN[k], 'info'); } }

  nextPatrol() {
    this.patrol++; this.strike = null; { const q = this.mission.big ? BIG[this.side] : this.own; if (q !== this.boat) this.setBoat(q); }
    this.killed = 0;
    this.calmT = this.patrol === 1 ? 6 : 14;
    this.ships = this.ships.filter((s) => s.sink > 0);
    this.contacts.clear();
    const crew = Math.max(1, this.humans.length), n = this.patrol, M = this.mission; if (!(this.harbour?.k === 'moored')) { const to = (M.k === 'mystic' || this.mystic.keep) && !M.big; if (to !== this.mystic.on) this.mystic.fit(to); }
    this.goal = M.goal; this.rafts = []; this.shots = []; this.unsure = 0; this.mystic.wreck = null; this.mystic.said = false; this.mystic.pause = undefined;
    if (M.k !== 'convoy') Mission.begin(this); else this.spawnConvoy(M.flat ? 1 : this.goal + 1, M.escorts ?? clamp((n > 2 ? 1 : 0) + (crew > 2 ? 1 : 0) + (M.guard ? 1 : 0), 1, 3));
    Mission.mines(this);
    if (M.guard) Mission.hunter(this, { x: this.anchor.x + fwd(this.convoy.h).x * 120, z: this.anchor.z + fwd(this.convoy.h).z * 120 });
    { const paper = this.harbour?.k === 'moored'; if (paper) this.harbour.file = 1; this.emit('patrol', { ...this.orders(), paper: paper ? 1 : undefined }); }
    if (!this.noWhales) Whales.fill(this);
    for (let i = 0; i < 2; i++) {
      const a = this.rng() * 6.28, d = this.rand(220, 480);
      this.addCrate(this.sub.x + Math.sin(a) * d, this.sub.z + Math.cos(a) * d);
    }
  }

  /** Where she is to go next */
  get waypoint() { return this.route[0] ?? null; }
  wayDepth(d) { const v = WAY_DEPTHS.filter((q) => q < hull.crush - 5), want = finite(d, 40); return v.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)); }
  clearWater(x, z, r = 60) {
    for (let a = 0; a < 6.28; a += 0.785) if (groundHeight(x + Math.sin(a) * r, z + Math.cos(a) * r) > -14) return false;
    return groundHeight(x, z) < -14 && openSea(x, z);
  }

  /** A convoy sees a coast ahead long before it gets there, and bends its course around it. */
  keepClear(dt) {
    const c = this.convoy, A = this.anchor; if ((c.look = (c.look ?? 0) - dt) <= 0) { c.look = 0.7; const free = (h) => { const f = fwd(h); for (let d = 60; d < 640; d += 45) if (shoreAt(A.x + f.x * d, A.z + f.z * d) > -105) return d; return 640; }; c.turn = 0; if (free(c.h) < 640) { let best = 0; for (let o = 0.2; o < 3; o += 0.2) for (const k of [1, -1]) { const d = free(c.h + o * k); if (d > best + 30) { best = d; c.turn = k; } } } }
    if (c.turn) c.h = wrap360(c.h + c.turn * 0.045 * dt);
  }
  spawnConvoy(merchants, escorts) {
    // From the harbour she has to sail out first: the convoy passes a place far out at sea, and takes its time until she is near
    let s = this.sub; const out = Mission.offPort(this, s.x, s.z) < 900, meet = () => { for (let i = 0; i < 900; i++) { const a = this.rng() * 6.283, d = this.rand(1, 1.25) * Mission.FAR, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (Math.hypot(x, z) < WORLD_R * 0.85 && this.clearWater(x, z, 260)) { s = { x, z }; break; } } };
    let sx = 0, sz = 0, course = 0, best = null;
    for (let tries = 0; tries < 2400; tries++) { if (out && tries % 100 === 0) meet();
      const b = this.rng() * 6.28; let d = this.rand(620, 820) + (tries % 300) * 0.3;
      if (out) d -= 250; sx = s.x + Math.sin(b) * d; sz = s.z - Math.cos(b) * d;
      // pass the boat at a few hundred metres instead of running straight over it
      const side = this.rng() < 0.5 ? -1 : 1;
      course = b + Math.PI + side * Math.asin(clamp((this.patrol === 1 ? this.rand(370, 450) : this.rand(180, 320)) / d, -1, 1));
      let ok = Math.hypot(sx, sz) < WORLD_R;
      const f = fwd(course);
      for (let k = -330; ok && k < 1250; k += 50) ok = this.clearWater(sx + f.x * k, sz + f.z * k, 150);
      if (!ok) continue; let far = 1e9; for (let k = 0; k < 1250; k += 50) far = Math.min(far, Mission.offPort(this, sx + f.x * k, sz + f.z * k));   // and her road stays away from the harbour
      if (!best || far > best.far) best = { far, sx, sz, course }; if (far > Mission.FAR * 0.74) break;
    }
    if (best) ({ sx, sz, course } = best);
    const f = fwd(course), rx = -f.z, rz = f.x;
    this.convoy = { h: course, v: 3.8, waits: out };
    this.report = { x: Math.round(sx + this.rand(-90, 90)), z: Math.round(sz + this.rand(-90, 90)), h: course };   // what headquarters radios in
    const add = (type, ahead, side) => {
      const id = this.nextId++, cls = this.mission.flat && type === 'tanker' ? flatTop(this.patrol + this.salt, this.foe) : pickClass(type, this.patrol, id, this.salt, this.foe), T = CLASS[cls];
      const ship = {
        id, type, cls, x: sx + f.x * ahead + rx * side, z: sz + f.z * ahead + rz * side, h: course, speed: T.speed,
        hp: T.hp, sink: 0, alert: 0, lx: 0, lz: 0, panic: 0, gunT: 4, dropT: 0, pingT: 2, mode: 'escort', zig: this.rng() * 6,
        ahead, side, list: 0, trim: 0,
      };
      this.ships.push(ship);
    };
    if (this.mission.flat) add('tanker', 0, 0); else for (let i = 0; i < merchants; i++) add(i % 3 === 1 ? 'tanker' : 'cargo', -Math.floor(i / 2) * 190, i % 2 ? 70 : -70);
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
    this.time += dt; this.use();
    this.crew?.step(dt); if (!this.train && this.phase === 'play') Watch.step(this, dt); this.skies(dt);
    for (const p of this.players.values()) this.stepPlayer(p, dt);
    if (this.phase === 'play') this.harbour?.step(dt);
    if (this.phase === 'play') {
      this.stepSub(dt);
      this.stepTubes(dt);
      this.stepHazards(dt);
      this.stepBattle(dt); this.stepHatch(dt);
      this.stepContacts(dt); this.stepSolution(dt); this.mystic.step(dt);
    } else if (this.phase === 'lost') {
      const s = this.sub, floor = groundHeight(s.x, s.z) + 3.2;
      s.y = Math.max(floor, s.y - 3 * dt); s.depth = SUB_REST - s.y; s.speed *= 1 - dt * 0.5;
      s.pitch = lerp(s.pitch, s.y > floor ? 0.18 : 0.06, dt);
      s.water = s.water.map((w) => Math.min(0.75, w + dt * 0.03));
    }
    this.stepShips(dt);
    this.worn = Math.max(0, (this.worn || 0) - dt * 0.03); this.stepTorps(dt);
    this.stepShells(dt);
    this.stepCells(dt); this.stepMissiles(dt);
    this.stepCharges(dt);
    this.stepEnemyTorps(dt); if (this.phase === 'play') this.mines.step(dt);
    if (this.phase === 'play') this.stepPatrol(dt);
  }

  stepPlayer(p, dt) {
    const s = this.sub;
    p.boost = Math.max(0, p.boost - dt);
    if (p.dead) return;
    if (p.down > 0) {
      if (lieThere(this, p, dt)) { p.down = Math.max(p.down, 1.5); return; }
      p.down -= dt;
      if (p.down <= 0) { const c = p.color; this.spawnPlayer(p); p.z = 6.3; p.x = -0.5 + (c % 3) * 0.4; this.emit('respawn', { id: p.id, x: p.x, z: p.z }); }
      return;
    }
    if (p.swim && !p.lad) { const k = this.harbour?.k; if (s.depth > 1.6 || Math.max(Math.abs(p.x), Math.abs(p.z)) > SWIM_FAR - 1 || k === 'off' || k === 'out') { this.slide(p); this.emit('deny', { id: p.id, text: 'Your mates pulled you out of the water' }); } }
    else if (p.deck && p.x < ASHORE && Math.abs(s.speed) > 5.2 && this.harbour?.k !== 'in') { this.slide(p); this.emit('deny', { id: p.id, text: 'Waves wash over the deck: you went below' }); }
    if (!(p.deck && !p.lad && p.x > ASHORE) && (p.top && (p.lad !== 'main' || p.lt > HATCH_STOP) || (p.lad && p.lad !== 'hatch' && pose(p.lad, p.lt).out)) && s.depth > 1.6) {
      this.slide(p); this.emit('deny', { id: p.id, text: 'You slid down the hatch just in time' });
    }
    let harm = 0;
    if (!p.top) {
      for (const h of this.hazards) if (h.type === 'fire' && Math.hypot(p.x - h.x, p.z - h.z) < 0.55 + h.size * 0.35) harm += 11 * h.size;
      if (s.water[roomAt(p.z)] > 0.78) harm += 14;
    }
    harm += breathe(this, p, dt); if (p.station === 'pilot' || p.station === 'mate') harm = 0;      // the Mystic has her own air
    if (p.sleep) { const was = p.slept; p.slept += dt; if (s.battle || harm) { p.sleep = false; this.emit('wake', { id: p.id, why: 1 }); } else if (was < SLEEP && p.slept >= SLEEP) { p.boost = Math.max(p.boost, 120); this.emit('wake', { id: p.id }); } }
    p.hp = clamp(p.hp + (harm ? -harm : p.sleep ? 9 : 3) * dt, 0, 100);
    if (p.hp <= 0) {
      p.down = 7; if (p.seat) this.stand(p); if (p.lad) { const low = endOf(p.lad, false); Object.assign(p, { ...LADDERS[p.lad].low, lad: null, lt: 0, x: low[0], y: low[1], z: low[2] }); } p.station = null;
      this.log(`${p.name} passed out`, 'bad'); this.emit('down', { id: p.id });
    }
  }

  stepSub(dt) {
    const s = this.sub;
    const deep = s.depth > 2.5;
    const powered = s.battery > 0;
    const helm = this.at('helm'), ballast = this.at('ballast');

    // helm
    this.conn.step(dt); const order = this.conn.steer(helm) ?? helm?.input.x ?? this.auto?.x ?? 0;
    s.rudder += clamp(order - s.rudder, -dt * 0.9, dt * 0.9);
    let want = TELEGRAPH[s.throttle] * (deep ? 1 : 0.75) * hull.speed;   // a modern hull is faster under water
    if (s.silent) want = clamp(want, -1.5, 2.5);
    if (this.broken('engine')) want *= 0.3;
    if (!powered) want *= 0.25; if (this.mystic.on && !this.mystic.out) want *= 0.93;
    const flood = s.water.reduce((a, b) => a + b, 0) / ROOMS.length;
    want *= 1 - flood * 0.6; const dock = this.harbour?.k === 'sea' && s.depth < 1.5 ? 1 - slow(Math.hypot(...toPort(s.x, s.z))) : 0; if (dock) want *= 1 - 0.62 * dock;   // dead slow beside the quay
    s.speed += clamp(want - s.speed, -dt * 0.9 * Math.min(1, hull.turn + 0.2), dt * 0.75 * Math.min(1, hull.turn + 0.1));
    const grip = clamp(Math.abs(s.speed) / 3, 0, 1) * Math.sign(s.speed || 1);
    let rate = s.rudder * (this.broken('rudder') ? 0.25 : 1) * 0.13 * hull.turn * (grip * 0.85 + 0.15);
    if (dock) { const q = clamp(1.6 - Math.abs(s.speed) * 0.4, 0, 1) * dock; rate += s.rudder * 0.05 * q; s.slide = (s.slide || 0) + clamp((helm && !helm.ai ? -helm.input.y : 0) * 0.85 * q - (s.slide || 0), -dt * 0.35, dt * 0.35); } else s.slide = 0;   // the small motor under her stern pushes her sideways
    s.turn += clamp(rate - s.turn, -dt * 0.12, dt * 0.12);
    s.h = wrap360(s.h + s.turn * dt);

    // depth
    if (ballast && ballast.input.y) s.want = clamp(s.want - ballast.input.y * 9 * dt, 0, hull.crush + 30);
    s.blow = Math.max(0, (s.blow ?? 0) - dt);
    // The main tanks hold her up. Vents open: they fill and she can dive. At the surface a blower pushes the water out again.
    const venting = s.want > 1.5 && !s.blow;
    if (venting && !s.venting && s.depth < 2) this.emit('vent');
    s.venting = venting;
    s.mbt = clamp(s.mbt + (venting ? dt / 4.5 : s.blow ? -dt / 2 : s.depth < 4 ? -dt / 6 : 0), 0, 1);
    // The pilot's planes need speed to bite. Let go and she holds that depth.
    const plane = dock > 0.05 ? 0 : helm?.input.y ?? 0;
    if (plane) {
      if (s.mbt > 0.9) { const go = (0.35 + Math.abs(s.speed) * 0.3) * plane; s.want = clamp(s.depth - go * 2.6, plane > 0 ? 0 : 2, hull.crush + 30); } else if (plane < 0 && !(this.ventT > this.time)) { this.ventT = this.time + 5; this.emit('deny', { id: helm.id, text: 'The tanks are full of air: the ballast panel has to dive the boat first' }); }
    }
    s.planes = clamp(plane || (s.depth - s.want) * 0.1, -1, 1);
    const rateMax = s.blow > 0 ? 5 : 1.5 + Math.abs(s.speed) * 0.22;
    let vy = clamp((s.depth - Math.min(s.want, s.mbt > 0.95 ? 999 : s.mbt * 4)) * 0.35, -rateMax, rateMax);   // + is up
    const heavy = flood - (s.mbt < 0.2 ? 0.5 : 0.18); if (heavy > 0 && !s.blow) vy -= heavy * 9;   // water inside drags her down
    s.vy += clamp(vy - s.vy, -dt * 0.9, dt * 0.9);
    const f = fwd(s.h);
    const held = !!this.harbour && this.harbour.k !== 'sea', nx = held ? s.x : s.x + (f.x * s.speed - f.z * (s.slide || 0)) * dt, nz = held ? s.z : s.z + (f.z * s.speed + f.x * (s.slide || 0)) * dt;
    let depth = s.depth - s.vy * dt;
    if (depth < 0) { depth = 0; s.vy = Math.min(0, s.vy); }

    // land and sea floor
    let floor = -1e9;
    for (const k of [0, hull.bow - 2, 4 - hull.stern]) floor = Math.max(floor, bottomAt(nx + f.x * k, nz + f.z * k));
    const maxDepth = SUB_REST - (floor + hull.deep + 0.8);
    if (maxDepth < 0 && !held) {
      if (Math.abs(s.speed) > 1) { this.damageSub(5 + Math.abs(s.speed) * 2, 'The boat was wrecked on the rocks'); this.log('We ran aground!', 'bad'); }
      s.speed *= -0.45; s.throttle = 1;
      // nudge back toward open water
      let bx = 0, bz = 0;
      for (let a = 0; a < 6.28; a += 0.5) { const g = bottomAt(s.x + Math.sin(a) * 45, s.z + Math.cos(a) * 45); bx -= Math.sin(a) * (g + 60); bz -= Math.cos(a) * (g + 60); }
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
    s.depth = depth; this.harbour?.quay(dt);
    const bob = clamp(1 - depth / 9, 0, 1), amp = this.weather.amp * (held ? 0.08 : this.harbour ? calmAt(this.harbour.far) : 1), t = this.time;
    const wv = (k, side = 0) => waveHeight(s.x + f.x * k - f.z * side, s.z + f.z * k + f.x * side, t, amp);
    s.y = SUB_REST - depth + wv(0) * 0.55 * bob;
    s.pitch = lerp(s.pitch, clamp(s.vy * 0.055, -0.22, 0.22) + Math.atan2(wv(20) - wv(-30), 50) * 0.6 * bob, Math.min(1, dt * 2));
    s.roll = lerp(s.roll, -s.turn * s.speed * 0.09 + Math.atan2(wv(0, 4) - wv(0, -4), 8) * 0.4 * bob, Math.min(1, dt * 2));

    // supplies
    const load = Math.abs(s.speed) / 9;   // the reactor runs hot at speed and cools when slow
    s.battery = clamp(s.battery + dt * ((this.broken('engine') ? 0.3 : depth < 1.5 ? 2.2 : 1.1) - load * load * 2.6), 0, 100);
    stepAir(this, dt);
    for (const [k, label] of [['battery', 'Reactor is running hot: slow down to cool it']]) {
      const low = s[k] < 20, key = `${k}Low`;
      if (low && !this[key]) this.log(label, 'bad');
      this[key] = s[k] < 25 && (low || this[key]);
    }

    // pressure
    if (depth > hull.crush) {
      s.hull = Math.max(0, s.hull - dt * (depth - hull.crush) * 0.07 * hull.hurt);
      if (!this.calm && this.rng() < dt * (0.05 + (depth - hull.crush) * 0.012)) { this.addHazard('leak'); this.emit('creak'); }
      if (s.hull <= 0) this.lose('Crushed by the deep');
    } else if (depth > hull.crush * 0.6 && this.rng() < dt * 0.1) this.emit('creak');
    if (depth > hull.crush + 50) this.lose('Crushed by the deep');

    s.ping = Math.max(0, s.ping - dt);
    // periscope: a hoist you run up and down. What counts is how far the head stands out of the water
    const eye = this.at('periscope'), run = clamp(eye?.input.y ?? 0, -1, 1);
    if (run && !this.broken('periscope')) { if (run > 0 && depth > 24) { if (!(this.hoistT > this.time)) { this.hoistT = this.time + 4; this.emit('deny', { id: eye.id, text: 'Too deep to raise the periscope' }); } } else s.scope = clamp(s.scope + run * dt / 3.2, 0, 1); }
    if (depth > 26 && s.scope > 0) { if (s.scope === 1) this.log('Periscope coming down: too deep', 'warn'); s.scope = Math.max(0, s.scope - dt / 2); }
    s.head = s.y + SAIL_TOP + 0.4 + s.scope * MAST; s.scopeUp = s.scope > 0.15 && s.head > 0.25 && !this.broken('periscope');
    if (s.scope > 0.3 && Math.abs(s.speed) > 7) { this.strain = (this.strain || 0) + dt; if (this.strain > 1 && !(this.strainT > this.time)) { this.strainT = this.time + 6; this.log('Too fast with the periscope up: it will bend', 'warn'); } if (this.strain > 9) { this.strain = 0; this.addHazard('broken', 'periscope'); } } else this.strain = Math.max(0, (this.strain || 0) - dt);
    Masts.stepMasts(this, dt);
    // the screw boils the water when it turns too fast for the depth, and that is loud
    s.cav = !s.silent && Math.abs(s.speed) > 4.6 + depth * 0.09;
    s.noise = (s.silent ? 40 + Math.abs(s.speed) * 12 : 65 + Math.abs(s.speed) * 38) * hull.noise * (s.cav ? 1.3 : 1) + (s.pump ? 40 : 0) + (s.snort ? 45 : 0) + (s.battle && !s.silent ? 25 : 0);
    // a hard turn at speed leaves a whirl of bubbles that can fool a torpedo
    if (Math.abs(s.turn) > 0.105 * hull.turn && Math.abs(s.speed) > 7 && !(this.knuckleT > this.time)) { this.knuckleT = this.time + 9; this.decoys.push({ id: this.nextId++, x: s.x - f.x * 42, y: s.y, z: s.z - f.z * 42, life: 8, knuckle: true }); this.emit('knuckle', { x: s.x - f.x * 42, y: s.y, z: s.z - f.z * 42 }); }

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      if (depth < 2 && Math.hypot(c.x - s.x, c.z - s.z) < 48) {
        this.crates.splice(i, 1);
        for (let n = 0; n < 3; n++) { const q = s.rack[0] <= s.rack[1] ? 0 : 1; if (s.rack[q] < RACK) s.rack[q]++; }
        s.cm = Math.min(DECOYS, s.cm + 3); s.missiles = Math.min(hull.missiles, s.missiles + 1); s.hull = Math.min(100, s.hull + 15);
        this.emit('crate'); this.log('Supplies hauled aboard: +3 torpedoes, +1 missile, hull patched', 'good');
      }
    }
  }

  stepHazards(dt) {
    const s = this.sub;
    // who is working on what
    let hand = false;
    const work = new Map(), loading = new Map();
    for (const p of this.players.values()) {
      if (!p.work || p.down > 0 || p.top || p.station || p.seat) continue;
      if (p.work === 'pump' && this.near(p, SPOTS.pump, 2)) { this.turnDrain(p, dt); hand = true; continue; }
      if (p.work.startsWith('tube')) {
        const i = +p.work.slice(4);
        if (TUBES[i] && this.near(p, TUBES[i], 2.6) && !s.tubes[i]) loading.set(i, p);
        continue;
      }
      const V = /^(vent|drain)([0-3])$/.exec(p.work); if (V) { if (this.near(p, VALVES[V[2]][V[1]], 2.6)) this.turnValve(p, +V[2], V[1], dt); continue; }
      if (/^acc[0-3]$/.test(p.work)) { const i = +p.work[3], c = CELLS[i]; if (this.near(p, { x: c.x * 0.6, z: c.z }, 2)) this.turnAccess(p, i, dt); continue; }
      const id = +p.work;
      const h = this.hazards.find((q) => q.id === id);
      if (h && this.near(p, h, 2.7)) work.set(id, (work.get(id) || 0) + (p.ai ? 0.7 : p.boost > 0 ? 1.5 : 1) * Watch.pace(p));
    }
    // Loading. Hands work the doors and the cable, machines move the torpedo once the lever is pulled.
    const rush = s.battle ? 1.35 : 1;
    for (let i = 0; i < 4; i++) {
      const T = s.tb[i], p = loading.get(i), L = LOAD_STEPS[T.step]; if (!L || s.tubes[i]) continue; if (T.out) { this.takeOut(T, i, dt * rush); continue; }
      if (p && !p.ready && !T.run) { p.ready = true; this.emit('lever', { tube: i }); }
      const wait = this.loadBlock(i);
      if (wait) { if (p && !p.ai && !(p.denyT > this.time)) { p.denyT = this.time + 3; this.emit('deny', { id: p.id, text: wait }); } continue; }
      if (L.machine) { if (p && !T.run) { T.run = true; if (T.step === 2) { T.from = this.rackFor(i); s.rack[T.from]--; } this.emit('machine', { tube: i, step: T.step }); } if (T.run) T.k += dt * rush / L.time; } else if (T.step === 6) T.k = 1; else T.k = p ? T.k + dt * rush * (p.boost > 0 ? 1.5 : 1) / L.time : Math.max(0, T.k - dt * 0.4);
      if (T.k < 1) continue;
      this.emit('clunk', { step: T.step, tube: i }); T.k = 0; T.run = false; T.step = T.step === 6 || (T.step === 5 && T.vent < 0.05 && T.drain < 0.05) ? 0 : T.step + 1;
      if (!T.step) { s.tubes[i] = 1; if (p) p.work = null; this.emit('loaded', { tube: i }); this.log(`Tube ${i + 1} loaded`, 'good'); }
    }
    for (const p of this.players.values()) { if (!p.work) p.ready = false; if (p.vk && p.vk !== p.work) p.vk = null; }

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
    for (let i = 0; i < DOORS.length; i++) {
      if (!s.doors[i]) continue;
      const flow = doorFlow(s.water, i, s.pitch) * dt;
      s.water[i] -= flow; s.water[i + 1] += flow;
    }
    const wet = s.water.filter((w) => w > 0).length;
    // Water in the rooms stays there. It only leaves on the surface, through the cabin drain: a valve with compressed air behind it, and somebody has to open it.
    if (!hand) s.dv = clamp(s.dv + (s.pump ? dt : -dt) / 2.4, 0, 1); const up = s.depth <= SHED;
    if (wet && up && s.dv > 0) s.water = s.water.map((w) => Math.max(0, w - dt * 0.022 * s.dv * (ROOMS.length / wet) * 0.6));
    if (s.pump && (!wet || !up)) { s.pump = false; this.emit('cabin', { open: false }); this.log(wet ? 'Too deep: the cabin drain shuts itself' : 'The boat is dry', wet ? 'warn' : 'good'); }
    s.pumping = up && wet && s.dv > 0.1 ? 1 : 0;
    const flood = s.water.reduce((a, b) => a + b, 0) / ROOMS.length;
    if (flood > 0.72) this.lose('The boat flooded');
  }
  /** One of the two hand wheels of a tube. Hold on to turn it all the way; take hold again to turn it back. */
  /** The cabin drain: a button at Ballast and on the captain's screen, or the wheel in the engine room */
  openDrain(open) { const s = this.sub; if (s.pump === open) return; s.pump = open; this.emit('cabin', { open }); this.log(open ? 'Cabin drain open: blowing the water out' : 'Cabin drain shut', open ? 'good' : 'info'); }
  turnDrain(p, dt) {
    const s = this.sub; if (p.vk !== 'pump') { p.vk = 'pump'; p.vto = s.dv < 0.5 ? 1 : 0; }
    if (p.vto && s.depth > SHED) return p.denyT > this.time ? undefined : (p.denyT = this.time + 3, this.emit('deny', { id: p.id, text: 'The sea holds the cabin drain shut down here: surface first' }));
    s.dv = clamp(s.dv + (p.vto ? dt : -dt) / 1.8, 0, 1); if (s.dv === p.vto) this.openDrain(!!p.vto);
  }
  /** The door in the side of a missile tube: first its wheel, then it swings. Never while the lid above is open at sea */
  turnAccess(p, i, dt) {
    const s = this.sub, no = (text) => (p.denyT > this.time ? undefined : (p.denyT = this.time + 3, this.emit('deny', { id: p.id, text })));
    if (p.vk !== p.work) { p.vk = p.work; p.vto = s.acc[i] < 0.5 ? 1 : 0; if (!p.vto || !(s.lid[i] > 0 || s.lidTo[i])) this.emit('access', { i, open: p.vto }); }
    if (p.vto && (s.lid[i] > 0 || s.lidTo[i])) { p.vk = null; return no(`The lid of tube ${i + 1} is open: behind this door stands the sea`); }
    const was = s.acc[i]; s.acc[i] = clamp(was + (p.vto ? dt : -dt) * (p.boost > 0 ? 1.2 : 1) / 3.4, 0, 1); if (was !== s.acc[i] && s.acc[i] === p.vto) this.emit('access', { i, open: p.vto, end: 1 });
  }
  turnValve(p, i, k, dt) {
    const T = this.sub.tb[i]; if (!T.step) return p.denyT > this.time || p.ai ? undefined : (p.denyT = this.time + 3, this.emit('deny', { id: p.id, text: 'There is a torpedo in this tube: the valves stay shut' }));
    if (p.vk !== p.work) { p.vk = p.work; p.vto = T[k] < 0.5 ? 1 : 0; this.emit('valve', { tube: i, k, open: p.vto }); }
    T[k] = clamp(T[k] + (p.vto ? dt : -dt) * (this.sub.battle ? 1.35 : 1) / VALVE_TIME, 0, 1);
  }
  /** What a sailor of the computer has to do next at this tube */
  loadKey(i) { const T = this.sub.tb[i], full = T.step === 1 && T.water > 0.02; return (full ? T.vent < 1 : T.step === 6 && T.drain <= 0) ? 'vent' + i : (full ? T.drain < 1 : T.step === 6) ? 'drain' + i : 'tube' + i; }
  /** Why the next loading step cannot start, or null. The doors can never be open at both ends. */
  loadBlock(i) {
    const s = this.sub, T = s.tb[i], o = s.tb[i ^ 2], busy = (o.step === 2 && o.run) || o.step === 3;
    if (T.step === 1 && T.wet > 0) return 'The outer door is still closing';
    if (T.step === 1 && T.water > 0.02) return T.vent < 0.5 ? 'The tube is full of water: open the vent valve first' : T.drain < 0.5 ? 'Now open the drain valve' : 'Wait until the water is out of the tube';
    if (T.step === 6 && (T.vent > 0.05 || T.drain > 0.05)) return 'Shut the vent valve and the drain valve';
    if (T.step === 2 && !T.run && busy) return 'The tray is in use for the other tube on this side';
    if (T.step === 2 && !T.run && !this.reserve) return 'No torpedoes left: pick up supplies';
    if (T.step === 2 && !T.run) { if (this.trayBusy(this.rackFor(i))) return 'The tray is busy with another torpedo'; }
    return null;
  }
  /** How many torpedoes of this kind (0 wire, 1 homing) lie free in their rack */
  spare(a) { return this.sub.rack[a] - (this.harbour?.haul?.a === a ? 1 : 0); }
  /** Which rack feeds this tube: the kind somebody asked for, else the one on its own side, else whatever is left */
  rackFor(i) { const a = this.sub.tb[i].wish ?? i % 2; return this.spare(a) > 0 ? a : 1 - a; }
  /** From Weapons: another kind of torpedo for this tube. One that lies in there already goes back to its rack first. */
  swapTorpedo(p, i, v) {
    const s = this.sub, T = s.tb[i], no = (text) => this.emit('deny', { id: p.id, text }), NAME = ['wire guided', 'homing']; if (!T) return; const now = T.step >= 3 || s.tubes[i] || (T.step === 2 && T.run) ? T.from : T.wish ?? i % 2, to = v === 0 || v === 1 ? v : 1 - now;
    if (T.shot) return no('This tube is about to fire'); if (T.out) return no('The machine is changing that torpedo already'); if (this.spare(to) < 1 && !(s.tubes[i] && T.from === to)) return no(`No ${NAME[to]} torpedo left in the racks`);
    if (!s.tubes[i] && (T.step > 2 || (T.step === 2 && T.run))) return no('A torpedo is on its way into this tube: wait until it is loaded');
    if (s.tubes[i] && T.from !== to) { if (T.open || T.wet > 0) return no('This tube is flooded: shut its outer door first'); if (s.rack[T.from] >= RACK) return no('That rack is full'); s.tubes[i] = 0; Object.assign(T, { step: 5, k: 1, run: false, out: true }); this.emit('bell'); }
    T.wish = to; this.emit('wish', { tube: i, v: to }); this.log(`Tube ${i + 1}: ${NAME[to]} torpedo`, 'good');
  }
  /** Loading backwards: breech open, cable off, the ram pulls it onto the tray, and the tray brings it home. Then the other kind comes. */
  takeOut(T, i, dt) {
    const s = this.sub, o = s.tb[i ^ 2]; if (T.step === 4 && T.k <= 0) { if (this.trayBusy(T.from) || (o.step === 2 && o.run) || o.step === 3) return; T.step = 3; T.k = 1; T.run = true; this.emit('machine', { tube: i, step: 3 }); }
    T.k = Math.max(0, T.k - dt / LOAD_STEPS[T.step].time); if (T.k > 0) return; if (T.step === 4) return; this.emit('clunk', { step: T.step, tube: i });
    if (T.step === 5) { T.step = 4; T.k = 1; return; } if (T.step === 3) { T.step = 2; T.k = 1; this.emit('machine', { tube: i, step: 2 }); return; }
    s.rack[T.from]++; Object.assign(T, { out: false, run: false, k: 0 }); if (!this.loadBlock(i)) { T.from = this.rackFor(i); s.rack[T.from]--; T.run = true; this.emit('machine', { tube: i, step: 2 }); }
  }
  /** Is the tray of this side (0 port, 1 starboard) carrying something? */
  trayBusy(a) { return this.harbour?.haul?.a === a || this.sub.tb.some((q) => ((q.step === 2 && q.run) || q.step === 3) && q.from === a); }

  /** How well we know where a contact is and where it goes: what sonar and the scope gave us, and the solution on top */
  sure(c) { const F = this.fc; return F.id === c.id ? c.q + Math.max(0, 0.97 - c.q) * F.k : c.q; }
  /** Somebody at the weapons or the missile console wants a torpedo solution on this contact */
  askSolution(p, id) {
    const c = this.contacts.get(id), F = this.fc, man = this.at('missile'), no = (text) => this.emit('deny', { id: p.id, text }); if (p.captain && man && !man.ai) return;
    if (!c) return no('No target for a solution: sonar or the periscope has to find one'); if (c.type === 'whale') return no('That is a whale. Leave her alone');
    if (F.id !== id) { this.fc = { id, k: 0, asked: true }; this.emit('solve', { id, by: p.id }); } else F.asked = true;
  }
  /** The torpedo solution. Fire control works on it at the missile console; the weapons man can do it himself, slower. */
  stepSolution(dt) {
    const F = this.fc, ok = (p) => p && !(p.down > 0), man = this.at('missile'), gun = this.at('weapons'), who = ok(man) ? man : ok(gun) && F.asked ? gun : null, c = this.contacts.get(F.id);
    if (!c) { if (F.id) this.fc = { id: 0, k: 0, asked: false }; if (who?.ai && who === man && this.contacts.size) { const s = this.sub, plan = this.contacts.get(this.crew?.plan.target), far = (q) => Math.hypot(q.x - s.x, q.z - s.z), q = plan || [...this.contacts.values()].filter((o) => o.type !== 'whale' && !this.ships.some((h) => h.id === o.id && h.prize)).sort((a, b) => far(a) - far(b))[0]; if (q) { this.fc = { id: q.id, k: 0, asked: false }; this.emit('solve', { id: q.id, by: who.id }); } } return; }
    if (who === man && who?.ai && !F.asked) { const t = this.crew?.plan.target; if (t && t !== F.id && this.contacts.has(t)) { this.fc = { id: t, k: 0, asked: false }; return; } }
    const was = F.k; F.k = clamp(F.k + (who ? dt / (who === man ? 11 : 20) * (c.q > 0.25 ? 1 : 0.5) * (who.boost > 0 ? 1.2 : 1) : -dt / 40), 0, 1);
    if (was < 1 && F.k >= 1 && !F.told) { F.told = true; this.emit('solved', { id: F.id, x: c.x, z: c.z }); this.log(`Fire control: solution ready on ${c.type ? title(classOf(c.cls ? c : { type: c.type })) : 'the contact'}`, 'good'); } if (F.k < 0.6) F.told = false;
    const sh = F.k > 0 && this.ships.find((q) => q.id === F.id); if (sh) { const e = Math.min(1, dt * 0.3 * F.k), f = fwd(sh.h); c.x += (sh.x - c.x) * e; c.z += (sh.z - c.z) * e; c.vx += (f.x * sh.speed - c.vx) * e; c.vz += (f.z * sh.speed - c.vz) * e; }
  }

  stepContacts(dt) {
    const s = this.sub;
    for (const [id, c] of this.contacts) {
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.q -= dt * (c.src === 'visual' ? 0.011 : 0.02);
      if (c.q <= 0 || !(this.ships.some((q) => q.id === id && !q.sink) || this.whales.some((q) => q.id === id))) this.contacts.delete(id);
    }
    const op = this.at('sonar');
    this.heard = [];
    const deaf = this.broken('sonar') ? 0 : clamp(1.25 - Math.abs(s.speed) * 0.1, 0.35, 1.2);
    for (const sh of this.ships) {
      if (sh.sink > 0) continue;
      const d = Math.hypot(sh.x - s.x, sh.z - s.z), T = classOf(sh);
      const range = T.noise * (0.7 + 0.5 * (Math.abs(sh.speed) / T.speed)) * 2.1 * deaf;
      if (d < range) this.heard.push({ id: sh.id, b: bearingTo(s.x, s.z, sh.x, sh.z), v: clamp(1.15 - d / range, 0.08, 1), type: sh.type, k: T.k, sp: clamp(Math.abs(sh.speed) / T.speed, 0.1, 1.3), of: sh });
    }
    for (const w of this.whales) { const d = Math.hypot(w.x - s.x, w.z - s.z), range = 950 * deaf; if (d < range) this.heard.push({ id: w.id, b: bearingTo(s.x, s.z, w.x, w.z), v: clamp(1.1 - d / range, 0.08, 1) * 0.85, type: 'whale', k: w.kind, sp: 1, of: w }); }
    if (op) {
      this.hydro = wrap360((this.hydro ?? 0) + (op.input.x || 0) * dt * 0.9);
      let hit = null, bd = 0.13;
      for (const h of this.heard) { const o = Math.abs(wrap(h.b - this.hydro)); if (o < bd) { bd = o; hit = h; } }
      if (hit) hit.of.ear = Math.min(EAR * 2, (hit.of.ear || 0) + dt);
      if (hit && this.listen?.id === hit.id) this.listen.t += dt / 2.4; else this.listen = hit ? { id: hit.id, t: 0 } : null;
      if (this.listen && this.listen.t >= 1) {
        this.listen.t = 0;
        const sh = hit.of;
        const fresh = !this.contacts.has(sh.id);
        this.track(sh, 'sonar', 0.62, 32);
        this.emit('mark', { id: sh.id });
        if (fresh) { this.log('New sonar contact on the chart', 'good'); this.emit('contact', { id: sh.id }); }
      }
    } else this.listen = null;
  }

  stepShips(dt) {
    Whales.step(this, dt);
    const s = this.sub, play = this.phase === 'play';
    this.hunted = 0;
    if (this.convoy?.waits !== undefined) { if (this.convoy.waits && Math.hypot(this.anchor.x - s.x, this.anchor.z - s.z) < 950) this.convoy.waits = false; this.convoy.v += clamp((this.convoy.waits ? 0.4 : 3.8) - this.convoy.v, -dt * 0.3, dt * 0.3); }
    if (this.convoy?.v > 1) this.keepClear(dt);
    if (this.convoy) { const f = fwd(this.convoy.h); this.anchor.x += f.x * this.convoy.v * dt; this.anchor.z += f.z * this.convoy.v * dt; }
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const sh = this.ships[i], T = classOf(sh);
      if (sh.sink > 0) { sh.sink += dt / 30; sh.speed *= 1 - dt * 0.35; const f = fwd(sh.h); sh.x += f.x * sh.speed * dt; sh.z += f.z * sh.speed * dt; if (sh.sink > 1) this.ships.splice(i, 1); continue; }
      const d = Math.hypot(sh.x - s.x, sh.z - s.z);
      if (sh.type === 'hunter') { Mission.stepHunter(this, sh, d, dt); if (play && Math.abs(s.y - sh.y) < 8 && d < 30 && !(sh.bumpT > this.time)) { sh.bumpT = this.time + 8; this.damageSub(18, 'Collided with a submarine'); this.hurtShip(sh, 40); this.log('Collision!', 'bad'); } continue; }
      let want = sh.h, speed = T.speed, turn = 0.05;
      if (sh.type !== 'destroyer') {
        sh.panic = Math.max(0, sh.panic - dt); sh.zig += dt;
        want = sh.v === 0 ? sh.h : this.convoy.h + (sh.panic ? (sh.zig % 52 < 26 ? 0.38 : -0.38) : 0);
        speed = (sh.v ?? (this.convoy.waits && !sh.panic ? 0.4 : T.speed)) * (sh.panic ? 1.3 : 1);
      } else {
        turn = 0.24;
        if (play) this.detect(sh, d, dt);
        if (sh.mode === 'hunt' && play) {
          this.hunted = Math.max(this.hunted, sh.alert);
          const dl = Math.hypot(sh.lx - sh.x, sh.lz - sh.z);
          if (s.depth < 3 && sh.sees) {
            // surfaced: circle at gun range
            const b = bearingTo(sh.x, sh.z, s.x, s.z);
            want = b + 1.9 * nearness(d, 380, 170); speed = 9.5;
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
          // she keeps her place by speed and small corrections, as real escorts do; only when she is far off does she head straight back
          const ch = sh.ring ? sh.ring.a + Math.PI / 2 : this.convoy.h, c = fwd(ch), dx = px - sh.x, dz = pz - sh.z, along = dx * c.x + dz * c.z, across = dz * c.x - dx * c.z, go = sh.ring ? 5 : this.convoy.waits ? 0.4 : 3.8;
          sh.back = along < (sh.back ? -50 : -180); want = sh.back ? bearingTo(sh.x, sh.z, px, pz) : ch + Math.atan2(across, Math.max(90, along));
          speed = sh.back ? 7 : clamp(go + along * 0.05, go * 0.35, 10);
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
      swing(sh, want, turn, dt, sh.type === 'destroyer' ? 2.4 : 5);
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
    gain += Masts.given(s, d, sight);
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
    for (let i = this.lures.length; i--;) if ((this.lures[i].life -= dt) <= 0) this.lures.splice(i, 1);
    for (let i = this.torps.length - 1; i >= 0; i--) {
      const q = this.torps[i];
      q.run += TORP_SPEED * dt;
      if (q.wire) { this.pullWire(q, dt); if (q.wire && q.run > 20) this.onWire(q); } else if (q.kind) { this.lure(q); this.seek(q, dt); }
      if (q.run > 20) q.h = turnToward(q.h, q.want, dt * 0.75);
      const prey = q.deep && (q.kind || q.wire) && this.ships.find((o) => o.id === q.deep && !o.sink);      // against a submarine it goes down to her depth
      if (prey && q.wire) { const e = Math.hypot(prey.x - q.x, prey.z - q.z); if (e < 240 && q.run > 20) q.want = bearingTo(q.x, q.z, prey.x, prey.z) + q.off; }
      const own = q.wire && q.dep !== undefined, bed = own ? Math.max(groundHeight(q.x, q.z), groundHeight(q.x + Math.sin(q.h) * 14, q.z - Math.cos(q.h) * 14)) + 3 : 0; q.y += clamp((own ? Math.min(-2.6, Math.max(-q.dep, bed)) : prey ? prey.y : q.deep ? q.y : -2.6) - q.y, -dt * 6, dt * 6);      // the hand on the wire decides, and keeps her off the sea bed
      const f = fwd(q.h); q.x += f.x * TORP_SPEED * dt; q.z += f.z * TORP_SPEED * dt;
      let boom = false;
      if (q.run > 55) for (const sh of this.ships) {
        if (sh.sink > 0 || (sh.type === 'hunter' && Math.abs(q.y - sh.y) > 7)) continue;
        const T = classOf(sh); if (sh.type !== 'hunter' && q.y < (T.len > 180 ? -12 : -8)) continue; const g = fwd(sh.h), dx = q.x - sh.x, dz = q.z - sh.z;
        if (Math.abs(dx * g.x + dz * g.z) < T.len / 2 + 1 && Math.abs(dx * -g.z + dz * g.x) < T.beam / 2 + 1.2) {
          boom = true; this.stats.hits++;
          this.emit('boom', { kind: 'torpedo', x: q.x, y: sh.type === 'hunter' ? q.y : 0, z: q.z }); this.rattle(q.x, q.y, q.z, 95);
          this.log('Torpedo hit!', 'good'); this.hurtShip(sh, 100); break;
        }
      }
      if (!boom && q.run > 20 && this.mines.hit(q.x, q.y, q.z)) { this.log('The torpedo ran into a mine', 'warn'); this.torps.splice(i, 1); continue; }
      if (boom || q.run > TORP_RANGE || groundHeight(q.x, q.z) > q.y) {
        if (!boom) { if (q.run <= TORP_RANGE && q.run > 55) { this.emit('boom', { kind: 'torpedo', x: q.x, y: q.y, z: q.z }); this.rattle(q.x, q.y, q.z, 95); } this.log('Torpedo missed', 'warn'); this.emit('miss'); }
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
          const a = dx * g.x + dz * g.z; if (a > 4 - hull.stern && a < hull.bow - 4 && Math.abs(dx * -g.z + dz * g.x) < hull.half + 0.3) { gone = true; this.emit('boom', { kind: 'shell', x: q.x, y: 2, z: q.z }); this.damageSub(this.rand(6, 10) * (0.4 + this.skill * 0.6), 'Sunk by gunfire', -a); }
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
      const f = fwd(s.h), along = clamp((c.x - s.x) * f.x + (c.z - s.z) * f.z, 4 - hull.stern, hull.bow - 4);
      const d = Math.hypot(c.x - s.x - f.x * along, c.y - s.y, c.z - s.z - f.z * along);
      if (d < 30) this.damageSub(d < 7 ? 20 : 15 * (1 - (d - 7) / 23) + 1, 'Sunk by depth charges', -along); else this.rattle(c.x, c.y, c.z, 70);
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
    this.decoys.push({ id: this.nextId++, x: s.x - f.x * 6 - f.z * side * 7, y: s.y + 1, z: s.z - f.z * 6 + f.x * side * 7, life: DECOY_LIFE, vx: -f.z * side * 9, vz: f.x * side * 9 });
    this.emit('decoy', { side }); this.log('Countermeasure launched', 'good');
  }
  /** They run to where we were heard, then listen ahead and go for the loudest thing: us, a decoy or a knuckle. */
  stepEnemyTorps(dt) {
    const s = this.sub, fs = fwd(s.h);
    for (let i = this.decoys.length - 1; i >= 0; i--) { const q = this.decoys[i]; q.life -= dt; if (!q.knuckle) { q.y += clamp(-s.depth - 4 - q.y, -0.3, 0.3) * dt; q.x += (q.vx || 0) * dt; q.z += (q.vz || 0) * dt; q.vx = (q.vx || 0) * Math.exp(-dt * 1.3); q.vz = (q.vz || 0) * Math.exp(-dt * 1.3); } if (q.life <= 0) this.decoys.splice(i, 1); }
    for (let i = this.etorps.length - 1; i >= 0; i--) {
      const q = this.etorps[i]; q.life -= dt; q.run += ETORP_SPEED * dt; q.blind = Math.max(0, q.blind - dt);
      const along = clamp((q.x - s.x) * fs.x + (q.z - s.z) * fs.z, -hull.stern + 4, hull.bow - 3), hx = s.x + fs.x * along, hz = s.z + fs.z * along, d = Math.hypot(q.x - hx, q.y - s.y, q.z - hz);
      const ahead = (x, z) => Math.abs(wrap(bearingTo(q.x, q.z, x, z) - q.h)) < 0.95; let want = q.h, dive = -12, best = 0; q.lock = null;
      if (Math.hypot(q.tx - q.x, q.tz - q.z) > 60 && !q.seen) want = bearingTo(q.x, q.z, q.tx, q.tz); else q.seen = true;
      if (q.run > 60 && !q.blind) {
        const reach = 130 + clamp(s.noise ?? 100, 0, 420) * 0.35; if (d < reach && ahead(hx, hz)) { best = (1.1 - d / reach) * (0.45 + clamp(s.noise ?? 100, 0, 420) / 900); q.lock = 'sub'; want = bearingTo(q.x, q.z, hx, hz); dive = s.y; q.seen = true; }
        for (const c of this.decoys) { if (q.fooled.has(c.id)) continue; const e = Math.hypot(c.x - q.x, c.z - q.z); if (e > 260 || !ahead(c.x, c.z)) continue; const v = (1.15 - e / 260) * (c.knuckle ? 0.7 : 2 * power(c)); if (v > best) { best = v; q.lock = 'decoy'; want = bearingTo(q.x, q.z, c.x, c.z); dive = c.y; q.seen = true; if (e < 9) { q.fooled.add(c.id); q.blind = 3.5; } } }
      }
      if (!q.lock && q.seen) want = q.h + 0.9;                                 // nothing there: circle and search
      q.h = turnToward(q.h, want, dt * 0.42); q.y += clamp(dive - q.y, -dt * 5, dt * 5); const f = fwd(q.h); q.x += f.x * ETORP_SPEED * dt; q.z += f.z * ETORP_SPEED * dt;
      if (this.phase === 'play' && d < hull.half + 1.6) { this.emit('boom', { kind: 'etorp', x: q.x, y: q.y, z: q.z }); this.log('We are hit by a torpedo!', 'bad'); this.damageSub(24 + 12 * this.skill, 'Sunk by a torpedo', -along); this.etorps.splice(i, 1); continue; }
      if (this.mines.hit(q.x, q.y, q.z)) { this.etorps.splice(i, 1); this.log('The torpedo ran into a mine', 'good'); this.emit('dodged'); continue; }
      if (q.life <= 0 || groundHeight(q.x, q.z) > q.y) { if (q.life > 0) { this.emit('boom', { kind: 'etorp', x: q.x, y: q.y, z: q.z }); this.rattle(q.x, q.y, q.z, 85); } this.etorps.splice(i, 1); if (!this.etorps.length) { this.log('The torpedo lost us', 'good'); this.emit('dodged'); } }
    }
  }

  stepPatrol(dt) {
    if (this.train) return this.train.step(dt);
    const M = this.mission, convoy = M.k === 'convoy'; if (!convoy) Mission.step(this, dt);
    const merchants = !convoy ? [] : this.ships.filter((q) => (q.type === 'cargo' || q.type === 'tanker') && !q.sink);
    for (const q of merchants) if (Math.hypot(q.x - this.sub.x, q.z - this.sub.z) > 4200 || Math.hypot(q.x, q.z) > WORLD_R + 700) { q.gone = true; }
    if (merchants.some((q) => q.gone)) this.ships = this.ships.filter((q) => !q.gone);
    const left = merchants.filter((q) => !q.gone).length;
    if (convoy && this.killed < this.goal && left < this.goal - this.killed) {
      // not enough targets left: send another convoy, keep the score
      this.log('The convoy got away. Another one is reported', 'warn');
      this.ships = this.ships.filter((q) => q.sink > 0 || q.mode === 'hunt' || q.type === 'hunter');
      this.spawnConvoy(M.flat ? 1 : this.goal - this.killed + 1, M.escorts ?? clamp(Math.floor((this.patrol + 1) / 2), 1, 3));
      this.emit('patrol', { n: this.patrol, k: 'convoy', goal: this.goal, again: true, weather: this.weather.name });
    }
    if (this.killed >= this.goal) {
      // the patrol ends once the hunters are shaken off
      if (this.hunted > 0) { if (!this.slipT) { this.slipT = 1; this.log('All done. Now lose the destroyers!', 'warn'); } return; }
      this.calmT -= dt;
      if (this.calmT > 0) return;
      this.slipT = 0;
      if (this.patrol === PATROLS && !this.told) { this.told = true; this.emit('campaign'); this.log('Eight patrols done. The war goes on: new orders every time', 'good'); }
      if (this.harbour) {     // home to the nearest harbour: the next papers wait there
        const h = this.harbour; if (h.call) return; if (h.k === 'moored') return this.nextPatrol(); if (h.k !== 'sea') return;
        const next = mission(this.patrol + 1, this.salt).big ? BIG[this.side] : this.own, swap = next !== this.boat; this.goPort(nearPort(this.side, this.sub.x, this.sub.z).id); h.call = 1e9; h.at = null;
        this.emit('homeward', { port: PORT.name, big: swap }); this.log(`Well done. The nearest harbour is ${PORT.name}: new orders wait there`, 'good'); if (swap) this.log(`The ${BOATS[next].name} waits there for us too`, 'info'); return;
      }
      this.sub.hull = Math.min(100, this.sub.hull + 20);
      this.nextPatrol();
    }
  }

  // ---------- what clients see ----------
  snapshot() { this.use();
    const r = (v, k = 100) => Math.round(v * k) / k, s = this.sub;
    return {
      t: 's', time: r(this.time, 1000), phase: this.phase, reason: this.reason,
      patrol: this.patrol, job: this.patrol > PATROLS ? (({ k, name, task, brief, flat }) => ({ k, name, task, brief, flat }))(this.mission) : undefined, mood: this.mood, sky: this.sky.snap(), goal: this.goal, killed: this.killed, tons: this.tons, sunk: this.sunk, stats: this.stats, hunted: r(this.hunted),
      sub: {
        x: r(s.x), z: r(s.z), y: r(s.y, 1000), h: r(s.h, 10000), pitch: r(s.pitch, 10000), roll: r(s.roll, 10000), speed: r(s.speed), depth: r(s.depth), vy: r(s.vy),
        throttle: s.throttle, rudder: r(s.rudder), want: r(s.want), silent: s.silent, battle: s.battle, hull: r(s.hull, 10), battery: r(s.battery, 10), oxygen: r(s.oxygen, 10), air: r(s.air, 10), flow: r(s.flow, 1000), snort: s.snort ? 1 : 0, burn: r(s.burn, 10), candles: s.candles,
        tubes: s.tubes, load: s.tb.map((q) => (q.step ? r(Math.min(0.97, (q.step - 1 + q.k) / 5)) : 0)), tb: s.tb.map((q) => [q.step, r(q.k), q.run ? 1 : 0, r(q.wet), q.shot ? 1 : 0, q.from, r(q.vent), r(q.drain), r(q.water), q.out ? 1 : 0, q.wish ?? -1]), rack: s.rack, reserve: this.reserve, missiles: s.missiles, cell: s.cell, lid: s.lid.map((v) => r(v)), acc: s.acc.map((v) => r(v)), fc: [this.fc.id, r(this.fc.k), this.at('missile') ? 2 : this.at('weapons') && this.fc.asked ? 1 : 0], cm: s.cm, water: s.water.map((w) => r(w, 1000)),
        doors: s.doors, ping: r(s.ping), scopeUp: s.scopeUp, scope: r(s.scope, 1000), esm: r(s.esm), rad: r(s.rad), esmTo: s.esmTo ? 1 : 0, radTo: s.radTo ? 1 : 0, swept: r(s.swept), heard: s.heard.map((q) => [r(q.b, 1000), r(q.v), q.war ? 1 : 0]), hk: r(s.hk, 1000), hto: s.hto, mbt: r(s.mbt), blow: s.blow > 0, pump: s.pump, dv: r(s.dv), planes: r(s.planes || 0), cav: !!s.cav, noise: Math.round(s.noise || 0), pumping: s.pumping || 0,
      },
      mys: this.mystic.view(), clock: r(this.clock, 1000),
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), pitch: r(p.pitch), top: p.top, deck: p.deck ? 1 : 0, swim: p.swim ? 1 : 0, low: p.low ? 1 : 0, box: p.box || 0, lad: p.lad || 0, lt: r(p.lt || 0, 1000), st: p.station, seat: p.seat, ai: p.ai ? 1 : 0,
        hp: Math.round(p.hp), down: r(Math.max(0, p.down), 10), dead: p.dead ? 1 : 0, mask: p.mask ? 1 : 0, work: p.work, mv: p.move, boost: p.boost > 0, rs: Math.round(p.rest ?? 100), sl: p.sleep ? r(Math.min(1, 0.01 + p.slept / SLEEP)) : 0,
      })),
      ships: this.ships.map((q) => ({ id: q.id, type: q.type, cls: classOf(q).k, x: r(q.x), z: r(q.z), y: q.y === undefined ? 0 : r(q.y), h: r(q.h, 10000), w: r(q.yaw ?? 0, 1000), sp: r(q.speed), hp: Math.max(0, q.hp), sink: r(q.sink, 1000), list: r(q.list), trim: r(q.trim), hunt: q.mode === 'hunt', ...(q.gunT > this.time ? { gun: q.gunAt } : {}) })),
      torps: this.torps.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), k: q.kind ? 1 : 0, t: q.tube, w: q.wire ? 1 : 0, s: r(q.strain), on: q.lock || 0, o: r(q.off, 1000), tg: q.tgt, d: q.wire && q.dep !== undefined ? r(q.dep) : undefined })),
      etorps: this.etorps.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), on: q.lock === 'sub' ? 1 : 0 })),
      decoys: [...this.decoys.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), k: q.knuckle ? 1 : 0, v: r(power(q)) })), ...this.lures.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), k: 2, v: r(power(q)) }))],
      charges: this.charges.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z) })),
      shells: this.shells.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z) })),
      missiles: this.missiles.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), p: r(q.p, 1000) })),
      mines: this.mines.list.length ? this.mines.snap() : undefined, rafts: this.rafts.map((q) => ({ id: q.id, x: r(q.x), z: r(q.z), k: r(q.k), fast: q.fast ? 1 : 0 })), train: this.train && this.train.i >= 0 ? { i: this.train.i, h: r(this.train.h, 1000) } : null,
      crates: this.crates.map((c) => ({ id: c.id, x: r(c.x), z: r(c.z) })),
      hazards: this.hazards.map((h) => ({ id: h.id, type: h.type, x: h.x, y: h.y, z: h.z, room: h.room, sys: h.sys, name: h.name, fix: r(h.fix), size: r(h.size || 1) })),
      contacts: [...this.contacts.values()].map((c) => ({ id: c.id, type: c.type, cls: c.cls, x: r(c.x, 1), z: r(c.z, 1), vx: r(c.vx), vz: r(c.vz), q: r(this.sure(c)), src: c.src })),
      sonar: { b: r(this.hydro ?? 0, 1000), lock: this.listen ? r(this.listen.t) : -1, heard: (this.heard || []).map((h) => [r(h.b, 1000), r(h.v), SOUND[h.k].i, r(h.sp), h.id, r(Math.min(1, (h.of.ear || 0) / EAR)), h.of.known ? 1 : 0]), on: this.listen?.id ?? 0 },
      whales: this.whales.map((q) => ({ id: q.id, k: q.kind, x: r(q.x), y: r(q.y), z: r(q.z), h: r(q.h, 1000), p: r(q.pitch, 1000), sp: r(q.speed) })),
      boat: this.boat, side: this.side, conn: this.conn.view(), tasks: this.conn.orders(), big: this.strike?.view() ?? null, port: this.harbour?.view() ?? null, way: this.waypoint, route: this.route.map((w) => [r(w.x, 1), r(w.z, 1), w.d, w.t]), report: this.report, plan: this.crew ? { k: this.crew.plan.k, h: r(wrap360(this.crew.plan.h), 1000), depth: this.crew.plan.depth, thr: this.crew.plan.thr, cmd: this.crew.cmd, hold: this.crew.hold } : null,
    };
  }
  drain() { const e = this.events; this.events = []; return e; }
}
