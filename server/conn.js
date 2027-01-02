// The captain has the conn: from his own screen he steers the boat himself. Every button goes the same way as at the consoles, so the same rules count.
import { hull } from '../shared/boats.js';
import { clamp, wrap, wrap360, bearingTo, PERISCOPE_DEPTH, PERISCOPE_LIMIT } from '../shared/world.js';
import { CREW_INFO } from '../shared/crew.js';
import { CLASS } from '../shared/ships.js';
import { ASHORE } from '../shared/harbour.js';
export const CAPTAIN = 0;
/** Whose work each post is, when a player has taken that sailor */
const HOLDS = { helm: 1, ballast: 2, sonar: 3, weapons: 4, missile: 7 }, HEAD = { helm: 'Helm', ballast: 'Ballast', sonar: 'Sonar', weapons: 'Weapons', missile: 'Missile control' }, LAST = 60;
const num = (v, d = 0) => (Number.isFinite(v) ? v : d), deg = (h) => String(Math.round(wrap360(h) * 180 / Math.PI) % 360).padStart(3, '0');
/** On which posts the captain may press which buttons */
const AT = { class: 'sonar', silent: 'helm', blow: 'ballast', snort: 'ballast', pump: 'ballast', ping: 'sonar', ready: 'weapons', wire: 'weapons', fire: 'weapons', lid: 'missile', missile: 'missile', code: 'missile', way: 'nav', wayset: 'nav', waydel: 'nav', clear: 'nav', decoy: 'weapons', kind: 'weapons', solve: 'missile', esm: 'nav', radar: 'nav' };

export class Conn {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.on = false; this.h = null; this.rud = 0; this.say = new Map(); this.hand = 0; this.tasks = []; }
  /** Is this sailor the captain, and aboard? On the bridge and on deck he has a radio with him */
  may(p) { return p.color === CAPTAIN && !(p.deck && p.x > ASHORE) && !p.swim && !p.lad && !(p.down > 0); }
  take() { const g = this.g; if (this.on) return; this.on = true; this.h = wrap360(g.sub.h); this.rud = 0; g.emit('conn', { on: true }); }
  drop() { if (!this.on) return; this.reset(); this.g.emit('conn', { on: false }); }
  /** An order is read out once, when the captain has stopped turning the knob. */
  tell(k, text, data) { this.say.set(k, { t: 0.8, text, data }); }

  input(p, m) {
    const g = this.g, s = g.sub, no = (text) => g.emit('deny', { id: p.id, text }), a = m.a;
    if (g.phase !== 'play') return; if (p.color !== CAPTAIN) return no(`Only the captain can do that. Change to ${CREW_INFO[CAPTAIN].name} first`); if (!this.may(p)) return no('The captain can only do that aboard');
    if (a === 'course' || a === 'rudder' || a === 'speed' || a === 'depth') {
      if (g.harbour && !['sea', 'moored'].includes(g.harbour.k)) return no('The tugs have her now'); if (g.harbour?.k === 'moored' && a !== 'speed') return no('She is tied up. Ring for speed to cast off');
      this.take(); const man = this.holder(a === 'depth' ? 'ballast' : 'helm'); if (man) return this.ask(man, a, m);
      if (a === 'course') { this.h = wrap360(num(m.v, s.h)); this.rud = 0; this.tell('course', `Captain: course ${deg(this.h)}`, { k: 'course', v: this.h }); }
      if (a === 'rudder') { const v = clamp(num(m.v), -1, 1); if (!v && this.rud) this.h = wrap360(s.h + s.turn * 1.6); this.rud = v; }
      if (a === 'speed') { const v = clamp(Math.round(num(m.v, 1)), 0, 5); if (v !== s.throttle) { s.throttle = v; g.emit('bell'); this.tell('speed', `Captain: ${['astern', 'all stop', 'ahead slow', 'ahead half', 'ahead full', 'ahead flank'][v]}`, { k: 'speed', v }); } }
      if (a === 'depth') { s.want = Math.round(clamp(num(m.v), 0, hull.crush + 30)); this.tell('depth', s.want ? `Captain: depth ${s.want} m` : 'Captain: surface the boat', { k: 'depth', v: s.want }); }
      return;
    }
    if (!Object.hasOwn(AT, a)) return;
    if (a === 'blow' || a === 'silent') this.take(); const man = a === 'decoy' || a === 'solve' || a === 'esm' || a === 'radar' ? null : this.holder(AT[a]); if (man) return this.ask(man, a, m);
    g.stationAction({ id: p.id, name: p.name, station: AT[a], input: {}, captain: true }, m);      // as if he stood there himself
  }

  /** The player who does the work of this post, if there is one: then the captain gives him an order and does not do it himself. */
  holder(post) {
    if (this.g.at(post)?.ai) return null;      // he went away and a sailor of the computer sits there now
    const men = this.g.humans.filter((q) => q.color !== CAPTAIN && !(q.down > 0)); return men.find((q) => q.station === post || q.seat === post) || men.find((q) => q.color === HOLDS[post]) || null;
  }
  /** An order on the screen of that player. It goes away by itself when it is carried out. */
  ask(p, a, m) {
    const g = this.g, s = g.sub, post = a === 'depth' ? 'ballast' : AT[a] || 'helm', name = (id) => { const c = g.contacts.get(id); return c?.cls ? CLASS[c.cls].name : c ? `the contact at ${deg(bearingTo(s.x, s.z, c.x, c.z))}` : 'no target, straight ahead'; }, i = m.tube | 0, n = m.i | 0;
    if (a === 'rudder' && !m.v) { this.tasks = this.tasks.filter((q) => q.a !== 'rudder'); if (!this.mid) return; }
    this.mid = a === 'rudder' && !!m.v; const v = a === 'course' ? wrap360(num(m.v, s.h)) : a === 'speed' ? clamp(Math.round(num(m.v, 1)), 0, 5) : a === 'depth' ? Math.round(clamp(num(m.v), 0, hull.crush + 30)) : a === 'rudder' ? Math.sign(num(m.v)) : a === 'silent' ? !s.silent : a === 'pump' ? !s.pump : a === 'ready' ? !s.tb[clamp(i, 0, 3)].open : a === 'lid' ? !s.lidTo[clamp(n, 0, 3)] : a === 'wire' ? (Number.isFinite(m.deep) ? Math.round(m.deep) : num(m.off)) : null;
    if ((a === 'fire' || a === 'ready' || a === 'wire') && !s.tb[i]) return; if (a === 'fire' && !s.tubes[i]) return g.emit('deny', { id: this.capt()?.id, text: `Tube ${i + 1} is empty` }); if (a === 'code' || a === 'class') return g.emit('deny', { id: this.capt()?.id, text: `${p.name} does that` });
    const text = { course: () => `Come to course ${deg(v)}`, rudder: () => (v < 0 ? 'Left full rudder' : v > 0 ? 'Right full rudder' : 'Rudder amidships, steady as she goes'), speed: () => ['Back her down, astern', 'All stop', 'Ahead slow', 'Ahead half', 'Ahead full', 'Ahead flank'][v], depth: () => (v ? `Make your depth ${v} m` : 'Surface the boat'), silent: () => (v ? 'Rig for silent running' : 'Normal running again'), pump: () => (v ? 'Open the cabin drain' : 'Shut the cabin drain'), blow: () => 'Emergency blow!', ping: () => 'Send one ping', ready: () => (v ? `Flood tube ${i + 1}` : `Close tube ${i + 1}`), fire: () => `Fire tube ${i + 1} at ${name(m.target | 0)}`, wire: () => (m.target ? `Steer torpedo ${i + 1} onto ${name(m.target)}` : Number.isFinite(m.deep) ? `Torpedo ${i + 1}, depth ${v} m` : `Steer torpedo ${i + 1} to ${v < 0 ? 'the left' : 'the right'}`), lid: () => (v ? `Open missile tube ${n + 1}` : `Shut missile tube ${n + 1}`), missile: () => `Launch missile ${n + 1} at ${name(m.target | 0)}` }[a]?.(); if (!text) return;
    const key = a + (['fire', 'ready', 'wire'].includes(a) ? i : ['lid', 'missile'].includes(a) ? n : ''), old = this.tasks.find((q) => q.key === key); this.tasks = this.tasks.filter((q) => q.key !== key).slice(-4); const q = { m, id: old && g.time - old.at < 1.5 ? old.id : g.nextId++, to: p.id, post, a, key, v, i, n, target: m.target | 0, text, at: g.time, was: { ping: s.ping, missiles: s.missiles, off: g.torps.find((o) => o.wire && o.tube === i)?.off } }; this.tasks.push(q); q.told = false;
  }
  capt() { return this.g.humans.find((q) => q.color === CAPTAIN); }
  /** Is this order carried out? */
  met(q) {
    const g = this.g, s = g.sub, w = g.torps.find((o) => o.wire && o.tube === q.i); switch (q.a) {
      case 'course': return Math.abs(wrap(q.v - s.h)) < 0.07; case 'rudder': return q.v ? s.rudder * q.v > 0.6 : Math.abs(s.rudder) < 0.15; case 'speed': return s.throttle === q.v; case 'depth': return Math.abs(s.want - q.v) < 1.5; case 'silent': return s.silent === q.v; case 'pump': return s.pump === q.v; case 'blow': return s.blow > 0;
      case 'ping': return s.ping > q.was.ping; case 'ready': return !!s.tb[q.i].open === q.v; case 'fire': return !!s.tb[q.i].shot || !s.tubes[q.i]; case 'wire': return !w || (q.target ? w.tgt === q.target : Number.isFinite(q.m.deep) ? Math.abs((w.dep ?? -9) - q.m.deep) < 1 : (w.off - q.was.off) * Math.sign(q.v - q.was.off || q.v) > 0.02); case 'lid': return !!s.lidTo[q.n] === q.v; case 'missile': return s.missiles < q.was.missiles; } return true;
  }
  stepTasks() {
    const g = this.g, again = []; if (!this.tasks.length) return; this.tasks = this.tasks.filter((q) => {
      const p = g.players.get(q.to); if (!p || p.ai) return false; if (g.at(q.post)?.ai) { again.push(q.m); return false; } if (!q.told && g.time - q.at > 0.5) { q.told = true; g.emit('task', { id: q.to, post: q.post, a: q.a, text: q.text }); g.log(`Captain to ${HEAD[q.post].toLowerCase()}: ${q.text}`, 'info'); }
      if (this.met(q)) { if (q.told) g.log(`${HEAD[q.post]}: ${q.text}, aye`, 'good'); g.emit('done', { id: q.to, a: q.a }); return false; } if (g.time - q.at > LAST) { g.log(`${HEAD[q.post]} did not carry out: ${q.text}`, 'warn'); return false; } return true; });
    const c = this.capt(); if (c) for (const m of again) if (m.a !== 'rudder') this.input(c, m);
  }

  /** What the rudder should do, or null when somebody else steers. A player at the wheel can always take it by hand. */
  steer(helm) {
    const g = this.g, s = g.sub; if (!this.on) return null; if (this.holder('helm')) { this.h = wrap360(s.h); if (helm && !helm.ai) return null; return 0; }      // a friend has the helm: he turns the wheel, not the captain
    if (helm && !helm.ai && Math.abs(helm.input.x || 0) > 0.05) { this.h = wrap360(s.h + s.turn * 1.6); this.hand = g.time; return null; }
    return this.rud || clamp(wrap(this.h - s.h) * 2.2 - s.turn * 7, -1, 1);
  }
  step(dt) { this.stepTasks(); for (const [k, q] of this.say) if ((q.t -= dt) <= 0) { this.say.delete(k); this.g.log(q.text, 'good'); if (q.data.k === 'depth') this.g.emit('order', { depth: q.data.v }); else this.g.emit('captain', q.data); } }
  /** Orders that wait, and the posts a player holds */
  orders() { const posts = {}; for (const k of Object.keys(HOLDS)) { const p = this.holder(k); if (p) posts[k] = p.name; } return { posts, list: this.tasks.map((q) => ({ id: q.id, to: q.to, post: q.post, a: q.a, v: typeof q.v === 'number' ? Math.round(q.v * 1000) / 1000 : q.v, i: q.i, n: q.n, text: q.text, age: Math.round((this.g.time - q.at) * 10) / 10 })) }; }
  view() { return this.on ? { h: Math.round(wrap360(this.h) * 1000) / 1000, rud: this.rud } : null; }
}

/** A player changes places with a sailor of the computer: the sailor takes over the old place, hands on the same work. */
export function swap(g, p, color) {
  const no = (text) => g.emit('deny', { id: p.id, text }), to = Number.isInteger(color) && CREW_INFO[color]; if (!to || !g.crew || g.phase !== 'play' || color === p.color) return;
  const man = [...g.players.values()].find((q) => q.color === color); if (!man) return; if (!man.ai) return no(`${man.name} plays ${to.name}. Ask them to change first`);
  if (man.dead) return no(`${to.name} is dead`); if (man.down > 0) return no(`${to.name} has passed out`); if (man.station === 'pilot' || man.station === 'mate') return g.mystic.swap(p, man); if (p.station === 'pilot' || p.station === 'mate') { if (g.mystic.out) return no('You are needed in the Mystic. Bring her back first'); g.mystic.leave(p); } if (p.lad || p.swim) return no(p.swim ? 'Get out of the water first' : 'Get off the ladder first'); if (p.swapT > g.time) return;
  g.harbour?.drop(p); const old = p.color, keep = (q) => ({ x: q.x, y: q.y, z: q.z, yaw: q.yaw, pitch: q.pitch, top: q.top, deck: q.deck, station: q.station, seat: q.seat, hp: q.hp, down: q.down, dead: q.dead, mask: q.mask, choke: q.choke, rest: q.rest }), mine = keep(p), his = keep(man);
  g.players.delete(man.id); g.spawnPlayer(p); Object.assign(p, his, { color, swapT: g.time + 0.8 });
  const q = { id: -1 - old, name: CREW_INFO[old].name, color: old, ai: true }; g.spawnPlayer(q); g.players.set(q.id, q);
  if ((mine.top || mine.deck) && !mine.dead) { g.players.delete(q.id); g.crew.add(old); } else Object.assign(q, mine, { deck: false, top: false });       // the computer's men stay inside the boat
  for (const h of g.players.values()) if (h.ai) h.job = null; g.crew.t = 0;
  g.emit('swap', { id: p.id, color, old }); g.log(`${p.name} is now ${to.name}, ${to.job.toLowerCase()}`, 'good');
}
