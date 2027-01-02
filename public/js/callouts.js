// The crew talks. Watches the battle and decides who reports what, when.
import { bearingTo, fwd, HULL, wrap360 } from '/shared/world.js';
import { classOf } from '/shared/ships.js';
const pick = (l) => l[Math.floor(Math.random() * l.length)], SPEED = 21;

/** Seconds until this torpedo reaches a hull if nobody turns. null: it will miss. */
export function impactTime(q, ships) {
  const f = fwd(q.h); let best = null;
  for (const o of ships) {
    if (o.sink > 0) continue; const T = classOf(o), g = fwd(o.h), vx = f.x * SPEED - g.x * o.sp, vz = f.z * SPEED - g.z * o.sp, dx = q.x - o.x, dz = q.z - o.z;
    // in the ship's own frame: along the keel and across it
    const p = [dx * g.x + dz * g.z, -dx * g.z + dz * g.x], v = [vx * g.x + vz * g.z, -vx * g.z + vz * g.x], half = [T.len / 2 + 1, T.beam / 2 + 1.2]; let t0 = 0, t1 = 90;
    for (let i = 0; i < 2; i++) { if (Math.abs(v[i]) < 1e-6) { if (Math.abs(p[i]) > half[i]) t1 = -1; continue; } const a = (-half[i] - p[i]) / v[i], b = (half[i] - p[i]) / v[i]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t0 <= t1 && (!best || t0 < best.t)) best = { t: t0, id: o.id, type: o.type, cls: o.cls };
  }
  return best;
}

export class Callouts {
  constructor(sound) { this.s = sound; this.names = new Map(); this.runs = new Map(); this.prev = null; this.chatT = 3; this.heat = 0; this.next = {}; this.t = 0; }
  /** true at most once every `gap` seconds */
  every(key, gap) { if ((this.next[key] ?? -1) > this.t) return false; this.next[key] = this.t + gap; return true; }
  bearing(who, x, z, b) { return `${who}/b${Math.round(wrap360(bearingTo(b.x, b.z, x, z)) * 180 / Math.PI / 5) % 72 * 5}`; }
  sierra(id) { if (!this.names.has(id)) this.names.set(id, this.names.size % 12 + 1); return `sonar/s${this.names.get(id)}`; }

  event(e, s) {
    const A = this.s, b = s.sub, at = (id) => s.ships.find((o) => o.id === id);
    const num = (k) => k + (e.tube + 1);
    switch (e.e) {
      case 'contact': { const o = at(e.id); if (o) { A.say(['sonar/new', this.bearing('sonar', o.x, o.z, b), this.sierra(o.id)], 1); A.say('co/aye', 1); this.heat = Math.max(this.heat, 0.4); } break; }
      case 'mark': { const o = e.by === 'eye' && at(e.id); if (o && this.every('mark' + e.id, 6)) { const r = Math.round(Math.hypot(o.x - b.x, o.z - b.z) / 100); A.say(['xo/mark', o.type === 'destroyer' ? 'xo/war' : 'xo/merch', this.bearing('xo', o.x, o.z, b), `xo/r${Math.min(15, Math.max(2, r))}`], 1); if (r <= 7 && b.tubes.some(Boolean) && this.every('fp', 25)) { A.say('co/firing', 1); A.say('weps/ready', 1); } this.heat = Math.max(this.heat, 0.6); } break; }
      case 'classed': if (e.ok) { const o = at(e.id) || s.whales.find((w) => w.id === e.id); if (o) { A.say([this.bearing('sonar', o.x, o.z, b), o.type === 'hunter' ? 'sonar/sub' : o.type === 'destroyer' ? 'sonar/war' : o.type ? 'sonar/merch' : 'sonar/whale'], 1); if (o.type === 'hunter' || o.type === 'destroyer') A.say('co/track', 1); } } else A.say('sonar/unsure', 1, { wait: 4 }); break;
      case 'launch': this.heat = 1.3; if (e.tube < 0) { A.shout('co/shootm', { hold: 1.4 }); A.say('weps/maway', 2); A.say('sonar/away', 2, { wait: 9 }); this.burst(9); } else { A.shout(`weps/fired${e.tube + 1}`, { at: 0.5, hold: 1.8 }); A.say('torp/launch', 2); A.say('sonar/run', 2, { wait: 9 }); if (s.sub.tb?.[e.tube]?.[5] === 0) A.say('weps/wire', 1, { wait: 9 }); this.burst(6); } break;
      case 'ignite2': A.say('weps/mrun', 2); this.burst(5); break;
      case 'boom': if (e.kind === 'etorp') { A.murmur('hurt', 1); A.murmur('hurt', 0.9); } if (e.kind === 'torpedo' || e.kind === 'missile') { const hit = s.ev?.some((q) => q.e === 'log' && /hit!/.test(q.text)); if (!hit) break; this.heat = 1.4; A.shout('weps/impact', { at: 0.05, hold: 1.5 }); setTimeout(() => A.cheer(10), 700); setTimeout(() => { A.say([e.kind === 'missile' ? 'sonar/hitm' : 'sonar/boom', this.bearing('sonar', e.x, e.z, b)], 3, { wait: 11 }); if (b.scopeUp) A.say(pick(['xo/hit', 'xo/hit2']), 2, { wait: 10 }); }, 1500); } else if (e.kind === 'charge' && this.every('hurt', 2)) A.murmur('hurt', 0.9); break;
      case 'sunk': setTimeout(() => { A.say(pick(['sonar/breakup', 'sonar/breakup2']), 2, { wait: 14 }); A.say(pick(['co/hit', 'co/hit2']), 2, { wait: 16 }); A.cheer(7); if (s.killed < s.goal) A.say('co/next', 1, { wait: 20 }); }, 4200); break;
      case 'order2': A.say('co/order2', 3); break; case 'armed': A.say('weps/armed', 2); A.say('co/still', 2, { wait: 9 }); break; case 'silo2': A.say('weps/silo', 3); A.say('co/keys', 3, { wait: 8 }); break; case 'count': A.shout('weps/count', { hold: 3.2 }); break; case 'bigshot': this.heat = 1.4; A.shout('weps/bigshot', { at: 0.6, hold: 2 }); A.say('co/after', 2, { wait: 9 }); break;
      case 'nuke': A.shout('xo/flash', { hold: 2 }); A.say('co/wave', 3, { wait: 9 }); break; case 'shock': A.murmur('hurt', 1); setTimeout(() => A.say('pilot/shock', 3, { wait: 9 }), 2600); setTimeout(() => A.say('co/quietnow', 2, { wait: 14 }), 7000); break;
      case 'miss': A.say('sonar/miss', 2); A.say('co/miss', 2, { wait: 9 }); break; case 'shot': A.say('weps/shot', 2); break; case 'ciws': if (this.every('ciws', 6)) A.shout('weps/ciws', { hold: 1.2 }); break; case 'wirecut': A.say('weps/wirecut', 3, { wait: 5 }); break; case 'strain': A.say('weps/strain', 3, { wait: 3 }); break; case 'active': if (!e.decoy) A.say('weps/active', 2, { wait: 5 }); break;
      case 'etorp': this.heat = 1.4; A.shout('sonar/torp', { hold: 2 }); A.say(['sonar/torp2', this.bearing('sonar', e.x, e.z, b)], 3, { wait: 8 }); A.say('co/evade', 3, { wait: 9 }); if (b.cm) A.say('co/cm', 3, { wait: 10 }); this.burst(6); break; case 'decoy': A.say('pilot/cm', 3, { wait: 6 }); this.chased = 0; break; case 'dodged': this.heat = 0.6; A.say('sonar/dodged', 2); A.say('co/aye2', 1, { wait: 9 }); break;
      case 'flood': A.say(num('weps/flood'), 2); break; case 'vent': A.say('pilot/vent', 1); break;
      case 'machine': A.say(e.step === 2 ? 'torp/reload' : 'torp/ram', 1, { wait: 5 }); break; case 'clunk': if (e.step === 1) A.say(num('torp/breech'), 1, { wait: 5 }); if (e.step === 2) A.say('torp/tray', 0, { wait: 4 }); if (e.step === 3) A.say('torp/cable', 1, { wait: 5 }); break;
      case 'plan': if (s.phase === 'play' && this.every('plan' + e.k, 40)) A.say({ search: 'co/search', attack: 'co/attack', pump: 'co/pump' }[e.k] ?? null, 1, { wait: 12 }); break;
      case 'alarm': this.heat = 1.4; A.say('sonar/speed', 3); A.say('co/hunted', 3, { wait: 9 }); if (b.depth < 35) A.say('co/deep', 2, { wait: 12 }); this.burst(8); break; case 'slipped': if (!s.hunted) { this.heat = 0.2; A.say('sonar/fade', 2); A.say('co/lost', 2, { wait: 9 }); } break;
      case 'ping': if (e.own) A.say('sonar/own', 1); else if (this.every('pinged', 24)) { const o = s.ships.find((q) => q.type === 'destroyer' && Math.hypot(q.x - e.x, q.z - e.z) < 30) || e; A.say([pick(['sonar/ping', 'sonar/ping2']), this.bearing('sonar', o.x, o.z, b)], 2); } break;
      case 'drop': if (this.every('drop', 9)) { A.say(pick(['sonar/charge', 'sonar/charge2']), 3); A.say('co/brace', 3); this.heat = 1.4; } break;
      case 'near': if (e.v > 0.4 && this.every('dmg', 8)) { A.murmur('hurt', 0.6 + e.v * 0.4); if (e.v > 0.7) setTimeout(() => A.murmur('hurt', 0.8), 450); } break;
      case 'hit': if (this.every('dmg', 9)) { A.murmur('hurt', 1); setTimeout(() => A.murmur('hurt', 0.9), 500); A.say('co/damage', 2, { wait: 9 }); } break;
      case 'burst': if (this.every('flood' + e.room, 7)) A.say(e.room ? `hand/flood${e.room}` : 'torp/flood', 3); break; case 'ignite': if (this.every('fire' + e.room, 7)) A.say(`hand2/fire${e.room}`, 3); break; case 'spark': A.say(e.sys === 'engine' ? 'eng/broke' : 'hand/broke', 2); break;
      case 'fixed': A.say(e.type === 'leak' ? 'hand/fixed' : e.type === 'fire' ? 'hand/out' : e.sys === 'engine' ? 'eng/back' : 'hand/power', 1); break; case 'loaded': A.say(`torp/loaded${e.tube + 1}`, 1); break;
      case 'conn': if (e.on) A.say('pilot/conn', 1); break; case 'captain': if (e.k === 'course') { A.say('co/course', 1); A.say('pilot/course', 1); } else A.say(e.v === 1 ? 'pilot/stop' : 'pilot/bell', 1); break;
      case 'order': { const k = e.depth; A.say(k === 0 ? 'co/surf' : k > 30 && b.depth < 15 ? 'co/down' : null, 1); A.say([0, 9, 40, 80].includes(k) ? `pilot/d${k}` : 'pilot/d', 1); if (k > b.depth + 8 && b.depth < 4) { A.klaxon(); A.say('pilot/dive', 1); } this.going = k; break; }
      case 'battle': if (e.on) { this.heat = Math.max(this.heat, 1); if (!e.auto) { A.shout('co/battle', { at: 0.9, hold: 1.5 }); this.burst(7); } A.say('eng/doors', 1, { wait: 9 }); A.say('xo/secure', 1, { wait: 12 }); } else { this.heat = 0.2; A.say('co/stand', 2); } break;
      case 'raft': A.say(e.left ? 'co/raft' : 'co/raftall', 2); break; case 'photo': A.say(e.left ? 'co/photo' : 'co/photoall', 2); break; case 'lesson': setTimeout(() => A.say('xo/l' + e.i, 2, { wait: 9 }), e.i ? 900 : 2500); break; case 'edecoy': this.every('edecoy', 9) && A.say('sonar/edecoy', 2); break;
      case 'moored': if (!e.first) A.say('co/port', 2); break; case 'castoff': A.say('co/castoff', 3); break; case 'tugs': A.say('pilot/tugs', 2); break; case 'clear': A.say('pilot/clear', 2); break; case 'ready': A.say('co/ready', 2, { wait: 12 }); break; case 'homeward': if (e.port) { A.cheer(9); A.say('co/home', 3); } else if (!e.big) A.say('co/low', 2, { wait: 12 }); break;
      case 'hatch': if (e.open) { A.say('torp/hatch', 1); } break; case 'craned': A.say(e.left ? pick(['torp/down', 'torp/next']) : 'torp/full', 1, { wait: 6 }); break; case 'stow': A.say(pick(['hand/stores', 'hand2/stores']), 1, { wait: 6 }); break;
      case 'blow': A.say('co/blow', 3); A.say('pilot/blow', 3); this.going = 0; A.klaxon(); break; case 'papers': case 'patrol': if (e.e === 'patrol') this.names.clear(); this.heat = 0.5; if (e.paper) break; setTimeout(() => A.say(['co/first', { rescue: 'co/mrescue', hunter: 'co/mhunter', photo: 'co/mphoto' }[e.k] ?? (e.again ? 'co/again' : e.n === 6 ? 'co/mlast' : null)].slice(e.again ? 1 : 0).filter(Boolean), 1), 1500); this.heat = 0.5; break; case 'won': A.cheer(18); A.say('co/home', 3); break;
    }
  }
  burst(n) { for (let i = 0; i < n; i++) setTimeout(() => this.s.murmur('fight', 0.85), 250 + i * 480 + Math.random() * 300); }

  /** Returns what the countdown on screen should show: {t, name, n} or null */
  update(s, dt, inside) {
    this.t += dt; const A = this.s, b = s.sub, p = this.prev; let lead = null;
    for (const q of s.torps) { let r = this.runs.get(q.id); if (!r) this.runs.set(q.id, r = { last: 99, age: 0, ping: 0 }); r.age += dt; const hit = r.age > 2.2 ? impactTime(q, s.ships) : null; r.hit = hit; if (hit && (!lead || hit.t < lead.hit.t)) lead = { hit, r }; }
    for (const q of s.missiles) { let r = this.runs.get(q.id); if (!r) this.runs.set(q.id, r = { last: 99, age: 0, ping: 0, air: true }); r.age += dt; if (q.y < 2) continue; const f = fwd(q.h); let best = null; for (const o of s.ships) { if (o.sink > 0) continue; const dx = o.x - q.x, dz = o.z - q.z, a = dx * f.x + dz * f.z, c = Math.abs(dx * f.z - dz * f.x); if (a > 0 && c < 60 && (!best || a < best.a)) best = { a, o }; } if (best && r.age > 3) { const hit = { t: Math.max(0, best.a - 8) / 75, type: best.o.type, cls: best.o.cls, id: best.o.id }; if (!lead || hit.t < lead.hit.t) lead = { hit, r }; } }
    if (lead) { const { hit: { t }, r } = lead, c = t + 0.12; // voice starts a touch early so the word lands on the second
      for (const n of [30, 20, 10, 5, 4, 3, 2, 1]) if (c <= n && r.last > n) { if (c > n - 0.7) { if (n === 5 && !r.air && Math.random() < 0.01) A.say('weps/home', 2); A.shout(`weps/t${n}`, { radio: false, hold: n <= 10 ? (n === 10 ? 1.6 : 1.1) : 0 }); } break; } r.last = c;
      if (!r.air) { r.ping -= dt; if (r.ping <= 0) { r.ping = Math.min(1.4, Math.max(0.09, t * 0.075)); A.seeker(inside ? 0.5 : 0.8, 1900 + Math.max(0, 12 - t) * 45); } if (t < 14 && !r.acq) { r.acq = 1; if (t > 11.5) A.say('weps/acquire', 2, { wait: 1.5 }); } } else if (t < 7 && !r.acq) { r.acq = 1; if (t > 5.6) A.shout('weps/mterm'); } this.heat = Math.max(this.heat, 1); }
    for (const id of this.runs.keys()) if (!s.torps.some((q) => q.id === id) && !s.missiles.some((q) => q.id === id)) this.runs.delete(id);
    if (p && s.phase === 'play') {
      if (b.throttle !== p.throttle) this.bellT = 0.7; if (this.bellT > 0 && (this.bellT -= dt) <= 0) A.say(`eng/s${b.throttle}`, 1); if (b.silent !== p.silent) A.say(b.silent ? 'co/quiet' : 'co/normal', 1);
      if (this.going !== undefined && Math.abs(b.depth - this.going) < (this.going ? 1.2 : 1)) { A.say(this.going ? 'pilot/onit' : 'pilot/surfaced', 1); this.going = undefined; }
      if (b.depth > 100 && p.depth <= 100 && this.every('crush', 20)) A.say('pilot/crush', 3); if (b.depth > 50 && p.depth <= 50 && this.every('deep', 30)) A.say('pilot/deep', 0); if (b.battery < 20 && p.battery >= 20) A.say('eng/hot', 2); if (b.pump !== p.pump) A.say(b.pump ? 'eng/drain' : b.water.every((w) => w < 0.005) ? 'eng/dry' : null, 1);
      if (b.scope > p.scope && p.scope < 0.02 && this.every('up', 12)) A.say('co/up', 1, { wait: 5 }); if (b.scope < p.scope && p.scope > 0.98 && this.every('dn', 12)) A.say('co/dn', 1, { wait: 5 }); if (b.cav && !p.cav && this.every('cav', 60)) A.say('sonar/cav', 1);
      if (s.etorps.some((q) => q.on) && this.every('homing', 14)) A.say('sonar/homing', 3, { wait: 5 });
      if (p.tubes.some(Boolean) && !b.tubes.some(Boolean)) { A.say('weps/empty', 1, { wait: 12 }); A.say('co/reload', 1, { wait: 14 }); A.say('torp/reload', 1, { wait: 16 }); }
    }
    this.prev = { throttle: b.throttle, silent: b.silent, depth: b.depth, battery: b.battery, pump: b.pump, scope: b.scope, cav: b.cav, tubes: [...b.tubes] };
    this.heat = Math.max(s.hunted > 0 ? 0.9 : s.contacts.length ? 0.35 : 0.1, this.heat - dt * 0.07);
    if (inside && s.phase === 'play' && (this.chatT -= dt) <= 0) { const hot = this.heat > 0.75, hush = b.silent ? 0.35 : 1; this.chatT = (hot ? 0.7 + Math.random() * 1.3 : 4.5 + Math.random() * 7) / (b.silent ? 0.4 : 1); A.murmur(hot ? 'fight' : 'calm', (hot ? 0.75 : 0.5) * hush); }
    return lead ? { t: lead.hit.t, name: ((c) => (c.role ? c.name : c.name.toLowerCase()))(classOf(lead.hit)), air: !!lead.r.air } : null;
  }
}
