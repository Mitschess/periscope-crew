// The weapon view: with G you ride along with your torpedo or missile, over the whole screen. The eye is tied to the weapon,
// the mouse turns it round, the wheel brings it nearer. It stays for the hit and then gives you your own eyes back.
import * as THREE from 'three';
import { K } from './keys.js';
import { fwd, wrap, groundHeight, clamp } from '/shared/world.js';
const NAME = { torp: 'Torpedo', mis: 'Missile', big: 'Ballistic missile' }, FAR = { torp: 9.5, mis: 15, big: 36 }, AFTER = { torp: 62, mis: 100, big: 520 }, _l = new THREE.Vector3(), put = (el, t) => { if (el.textContent !== t) el.textContent = t; };

export class Chase {
  /** chip: the small sign that a weapon can be watched, hud: the lines on the picture */
  constructor(env, chip, hud, help) { Object.assign(this, { env, chip, hud, help, on: false, yaw: 0, pitch: 0, zoom: 1, at: null, p: new THREE.Vector3(), far: 9, base: 0, lift: 0, pos: new THREE.Vector3(), shake: 0 }); }
  list(s) { return [...s.torps.map((q) => ({ k: 'torp', id: q.id, q })), ...(s.missiles || []).map((q) => ({ k: 'mis', id: q.id, q })), ...(s.big?.q ? [{ k: 'big', id: 'big', q: s.big.q }] : [])]; }
  take(o, s) { const f = fwd(o.q.h), side = (o.q.x - s.sub.x) * -f.z + (o.q.z - s.sub.z) * f.x < 0 ? -1 : 1, old = this.seen?.get(o.k + o.id); this.at = { ...o, side, age: old?.age ?? 0, run: old?.run ?? 0, end: 0 }; this.base = o.q.h; this.p.set(o.q.x, o.q.y, o.q.z); this.far = FAR[o.k]; this.lift = 0; this.wet = undefined; }
  /** In or out. Returns whether there is something to see */
  toggle(s) { if (this.on) { this.leave(); return true; } const o = this.list(s).at(-1); if (!o) return false; this.on = true; this.yaw = 0; this.pitch = 0.2; this.zoom = 1; this.take(o, s); return true; }
  leave() { this.on = false; this.at = null; this.hud.hidden = true; document.body.classList.remove('cam2'); this.left?.(); }
  /** The next weapon of ours that is on its way */
  next(s) { const L = this.list(s), i = L.findIndex((o) => o.id === this.at?.id && o.k === this.at?.k); if (L.length && (L.length > 1 || i < 0)) this.take(L[(i + 1) % L.length], s); }
  look(dx, dy) { this.yaw = wrap(this.yaw + dx); this.pitch = clamp(this.pitch + dy, -1.35, 1.4); }
  wheel(d) { this.zoom = clamp(this.zoom * Math.exp(d * 0.16), 0.45, 5); }
  event(e) {
    const A = this.at; if (!A) return; const near = (d) => Math.hypot(e.x - A.q.x, e.z - A.q.z) < d;
    if (e.e === 'nuke' && A.k === 'big') this.hit(e.x, 20, e.z, 24, 'Impact'); else if (e.e === 'boom' && A.k === 'torp' && e.kind === 'torpedo' && near(70)) this.hit(e.x, e.y, e.z, 6, 'Hit'); else if (e.e === 'boom' && A.k === 'mis' && e.kind === 'missile' && near(110)) this.hit(e.x, e.y, e.z, 6.5, 'Hit'); else if (e.e === 'boom' && A.k === 'mis' && e.kind === 'air' && near(110)) this.hit(e.x, e.y, e.z, 5, 'Shot down');
    else if (e.e === 'miss' && A.end && A.k === 'torp') { A.say = 'Missed'; A.hold = Math.min(A.hold ?? 3, 3); }
  }
  hit(x, y, z, hold, say) { const A = this.at; if (A.to) return; Object.assign(A, { to: new THREE.Vector3(x, y, z), hold, say, deep: A.k === 'torp' && y < -6 }); A.end ||= 0.001; this.shake = A.k === 'big' ? 0 : 1; }
  /** Every frame. Returns true when this is what the player sees */
  update(s, dt, may) {
    const live = this.list(s); this.seen ??= new Map(); for (const o of live) { const k = o.k + o.id, q = this.seen.get(k); if (!q) this.seen.set(k, { age: 0, run: 0, x: o.q.x, y: o.q.y, z: o.q.z }); else { q.age += dt; q.run += Math.hypot(o.q.x - q.x, o.q.y - q.y, o.q.z - q.z); Object.assign(q, { x: o.q.x, y: o.q.y, z: o.q.z }); } } for (const k of this.seen.keys()) if (!live.some((o) => o.k + o.id === k)) this.seen.delete(k);
    const chip = may && !this.on && live.length > 0 && !document.body.classList.contains('console'); this.chip.hidden = !chip; if (chip) put(this.chip.lastElementChild, `Watch the ${NAME[live.at(-1).k].toLowerCase()}`);
    if (!this.on) return false; if (!may) { this.leave(); return false; }
    let A = this.at; const now = live.find((o) => o.id === A.id && o.k === A.k);
    if (now) { A.q = now.q; Object.assign(A, { age: this.seen.get(A.k + A.id).age, run: this.seen.get(A.k + A.id).run }); } else A.end ||= 0.001;
    if (A.end && !now) { A.end += dt; if (A.end > (A.hold ?? 2.6)) { if (live.length) { this.take(live.at(-1), s); A = this.at; } else { this.leave(); return false; } } }
    const q = A.q, e = (v) => 1 - Math.exp(-dt * v), to = A.to && !now ? A.to : null; if (to) this.p.lerp(to, e(7)); else this.p.set(q.x, q.y, q.z);
    if (!to) this.base += wrap(q.h - this.base) * e(3.2); const want = to ? (A.deep ? 40 : AFTER[A.k]) : FAR[A.k]; this.far += (want - this.far) * e(to ? 2.2 : 4); this.lift += ((to && !A.deep ? 1 : 0) - this.lift) * e(2.5); this.shake = Math.max(0, this.shake - dt * 0.8);
    document.body.classList.add('cam2'); const H = this.hud; H.hidden = false; put(H.children[0], NAME[A.k] + (A.k === 'torp' ? ` ${q.t + 1}` : '')); put(H.children[1], A.say && !now ? A.say : A.end ? 'Lost' : `${Math.round(A.run / 10) * 10} m`);
    const tg = s.contacts.find((c) => c.id === q.tg); put(H.children[2], A.end || A.k !== 'torp' ? (A.k === 'mis' && !A.end ? (q.y < 2 ? 'Coming up from the tube' : s.ships.some((o) => o.gun === q.id) ? 'They are shooting at it' : `Height ${Math.round(q.y)} m`) : '') : q.on === 2 ? 'It goes for a decoy' : q.k ? (q.on ? 'Homing by itself' : 'Listening ahead') : q.w ? (q.s > 0.35 ? 'The wire is tight' : `${tg ? 'On the wire' : 'On the wire, no target'}, depth ${Math.round(-q.y)} m`) : 'The wire broke'); const keys = K.say(this.help(q)); if (this.keys !== keys) H.children[3].innerHTML = this.keys = keys; H.dataset.bad = (q.on === 2 || (A.k === 'torp' && !q.k && (!q.w || q.s > 0.35)) || (A.k === 'mis' && s.ships.some((o) => o.gun === q.id))) && !A.end ? 1 : 0; return true;
  }
  /** Puts the camera where it belongs */
  pose(C, time) {
    const A = this.at, off = A.end ? 0 : A.side * 1.15 * Math.pow(clamp(1 - (A.age - 1.2) / 2.6, 0, 1), 2), yaw = this.base + this.yaw + off, pitch = clamp(this.pitch + this.lift * 0.02, -1.4, 1.42), f = fwd(yaw), d = this.far * this.zoom, c = Math.cos(pitch), P = this.p, O = C.position;
    O.set(P.x - f.x * c * d, P.y + Math.sin(pitch) * d, P.z - f.z * c * d); O.y = Math.max(O.y, groundHeight(O.x, O.z) + 1.5); if (this.lift > 0.05) O.y = Math.max(O.y, 9 * this.lift - 3);
    const sea = this.env.height(O.x, O.z, time), h = O.y - sea; if (this.wet === undefined || Math.abs(h) > 0.7) this.wet = h < 0; O.y = this.wet ? Math.min(O.y, sea - 0.7) : Math.max(O.y, sea + 0.7);      // never half in the water
    const k = this.shake * this.shake * 0.5, R = () => (Math.random() - 0.5) * k; _l.set(P.x + R(), P.y + (A.k === 'big' ? 0 : d * 0.07) + this.lift * 5 + R(), P.z + R()); C.up.set(0, 1, 0); C.lookAt(_l); return this.wet;
  }
}
