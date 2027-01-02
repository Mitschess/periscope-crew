// The weapon handling gear in the torpedo room. On each side a lift with a tray: its forks fetch a torpedo out of the rack (or put one in), then it lines up with a tube and a ram pushes the weapon home.
// Overhead, two hoists take a torpedo that comes down through the loading hatch, swing it level and lay it on a tray.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { torpedoKit } from './models.js';
import { TUBES, LOAD_STEPS, VALVES, HALF_W } from '/shared/world.js';
import { board } from './manual.js';
import { craneAt, QUAY_Y, HAUL } from '/shared/harbour.js';
const PI = Math.PI, ease = (k) => k * k * (3 - 2 * k), seg = (k, a, b) => ease(Math.min(1, Math.max(0, (k - a) / (b - a)))), mix = (a, b, k) => a + (b - a) * k, V3 = THREE.Vector3;
const PARK = [0.935, 0.42, -12.6], Z_LOAD = -13.9, IN = -18.85, LIFT = 0.06, TIER = [0.57, 1.14, 1.71], POSTS = [-14.7, -13.3, -11.9, -10.5], BEAM = 1.1;   // IN: middle of the torpedo when it is home in the tube
/** Place of torpedo n in a rack: even ones against the hull, odd ones in front of them, so that the last one in is always free to come out */
export const slot = (n) => [n % 2 ? 1.47 : 1.9, TIER[n >> 1]];
const C0 = craneAt(0.7649), HUNG = [C0.x, QUAY_Y + C0.y + 0.7, -12.96 + (QUAY_Y + C0.y - 1.8) * 0.715], BELOW = [0, 1.34, -14.2], LEVEL = [0, 1.35, -12.6];
const span = (m, a, b) => { m.position.copy(a); m.scale.y = Math.max(0.001, a.distanceTo(b)); m.quaternion.setFromUnitVectors(_up, _d.subVectors(b, a).normalize()); }, _up = new V3(0, 1, 0), _d = new V3(), _a = new V3(), _b = new V3();

/** Breech door of tube T: [how far its bolts are out, how far it stands open]. The wheel first, then the door; shutting it goes the other way round. */
const latch = ([step, k]) => (step === 1 ? [1 - Math.min(1, k / 0.62), seg(k, 0.64, 1)] : step === 5 ? [Math.min(1, Math.max(0, (k - 0.38) / 0.62)), 1 - seg(k, 0, 0.36)] : step === 0 || step === 6 ? [1, 0] : [0, 1]);

export class Loader {
  constructor(room) {
    this.room = room; const scene = room.scene, made = (q, o = {}) => { const g = q.build({ room: true, ...o }); scene.add(g); return g; }; const weapon = [0, 1].map((n) => torpedoKit(new Kit(0.004), 0, 0, 0, 4.5, 0.2, n).build({ room: true })), copy = (n) => { const m = weapon[n].clone(); m.visible = false; scene.add(m); return m; };
    this.sides = [-1, 1].map((s) => {
      // fixed: two toothed posts and the hydraulic pipes that feed them
      const f = new Kit(0.008); for (const z of [-15.1, -10.05]) { f.box('paint', '#59636a', 0.09, 2.2, 0.16, s * 1.18, 1.1, z); f.box('metal', '#b9bfc0', 0.02, 2.1, 0.06, s * 1.126, 1.1, z); for (let y = 0.2; y < 2.1; y += 0.11) f.box('metal', '#6d7577', 0.014, 0.03, 0.1, s * 1.133, y, z); f.cyl('paint', '#8f2a1e', 0.03, 0.03, 0.05, s * 1.13, 2.14, z, null, 12); f.pipe('metal', '#9aa1a1', 0.012, [[s * 1.18, 2.2, z], [s * 1.18, 2.4, z], [s * 1.12, 2.44, z + (z < -12 ? 0.2 : -0.2)], [s * 1.12, 2.44, -12.6]], 8); }
      for (const z of POSTS) f.box('metal', '#3a4043', 0.16, 0.02, 0.18, s * 1.19, 0.01, z); room.put(f);
      // the gate that holds the torpedoes in: four posts that sink into the deck
      const p = new Kit(0.006); for (const z of POSTS) { p.box('paint', '#6f787a', 0.08, 1.9, 0.1, s * 1.19, 0.95, z); p.box('metal', '#b9bfc0', 0.012, 1.8, 0.03, s * 1.145, 0.93, z); p.box('paint', '#c0921f', 0.084, 0.07, 0.104, s * 1.19, 1.84, z); for (const y of TIER) p.cyl('dark', '#17191b', 0.03, 0.03, 0.09, s * 1.235, y, z, [PI / 2, 0, 0], 14); } const gate = made(p);
      // the lift beam between the posts, with its carriages
      const b = new Kit(0.005); b.box('paint', '#4c5960', 0.06, 0.08, 4.9, s * BEAM, -0.3, -12.575); for (const z of [-15.1, -10.05]) { b.box('paint', '#c0921f', 0.1, 0.24, 0.24, s * 1.105, -0.3, z); b.cyl('metal', '#c6cbca', 0.03, 0.03, 0.12, s * 1.07, -0.22, z + 0.13, [0, 0, PI / 2], 14); } b.box('metal', '#b9bfc0', 0.066, 0.016, 4.7, s * BEAM, -0.262, -12.575); const beam = made(b);
      // the arms that reach out from the beam to the tray
      const arms = [-1.0, 1.9].map((z) => { const q = new Kit(0.002); q.box('metal', '#9da4a4', 1, 0.05, 0.09, -s * 0.5, 0, 0); const m = made(q); m.userData.z = z; return m; });
      // moving: cradle, rollers, ram housing
      const t = new Kit(0.006); for (const q of [-1, 1]) { t.box('paint', '#c0921f', 0.035, 0.09, 4.5, q * 0.135, -0.19, 0, [0, 0, q * 0.5]); t.box('metal', '#9da4a4', 0.02, 0.03, 4.5, q * 0.17, -0.13, 0, [0, 0, q * 0.5]); }
      for (let z = -2.1; z <= 2.11; z += 0.6) { t.box('paint', '#7b6420', 0.3, 0.05, 0.07, 0, -0.245, z); for (const q of [-1, 1]) t.cyl('metal', '#c6cbca', 0.022, 0.022, 0.09, q * 0.108, -0.2, z, [PI / 2, 0, q * 0.6], 12); } for (const z of [-1.25, 1.25]) t.box('paint', '#59636a', 0.3, 0.05, 0.16, 0, -0.255, z); for (const z of [-1.0, 1.9]) t.box('paint', '#59636a', 0.3, 0.06, 0.14, 0, -0.29, z);
      t.cyl('paint', '#4c6173', 0.085, 0.085, 0.7, 0, 0.0, 2.75, [PI / 2, 0, 0], 26); t.cyl('metal', '#8b9394', 0.1, 0.1, 0.05, 0, 0, 2.41, [PI / 2, 0, 0], 26); t.box('paint', '#59636a', 0.2, 0.16, 0.5, 0, -0.16, 2.72); t.pipe('paint', '#15181a', 0.014, [[0.05, 0.08, 2.95], [-s * 0.14, 0.14, 2.85], [-s * 0.18, 0.0, 2.5], [-s * 0.12, -0.24, 2.15]], 10);
      const tray = made(t), forks = [-1.25, 1.25].map((z) => { const q = new Kit(0.002); q.box('metal', '#c6cbca', 1, 0.028, 0.1, s * 0.5, 0, 0); const m = q.build({ room: true }); m.position.set(-s * 0.15, -0.222, z); tray.add(m); return m; });
      const r = new Kit(0.004); r.cyl('metal', '#d3d8d8', 0.038, 0.038, 1, 0, 0, -0.5, [PI / 2, 0, 0], 18); const rod = r.build({ room: true }); rod.position.z = 2.4; tray.add(rod); const h = new Kit(0.004); h.cyl('metal', '#8b9394', 0.11, 0.11, 0.04, 0, 0, 0, [PI / 2, 0, 0], 24); h.cyl('dark', '#17191b', 0.095, 0.095, 0.025, 0, 0, -0.03, [PI / 2, 0, 0], 24); const head = h.build({ room: true }); tray.add(head);
      // the guidance cable, a loop from the tube to the tail of the weapon
      const c = new Kit(0.003); c.pipe('paint', '#15181a', 0.011, [[s * 0.36, 0.3, 0.02], [s * 0.3, 0.1, 0.34], [s * 0.1, -0.08, 0.36], [0, 0, 0.0]], 26); c.cyl('metal', '#c79a1e', 0.03, 0.026, 0.07, 0, 0, 0.0, [PI / 2, 0, 0], 16); const cable = made(c); cable.visible = false;
      // the lever on the panel between the tubes
      const l = new Kit(0.003); l.cyl('metal', '#c8cdcc', 0.011, 0.014, 0.24, 0, 0.12, 0, null, 14); l.ball('paint', s < 0 ? '#8f2a1e' : '#1f5a37', 0.03, 0, 0.255, 0); const lever = made(l); lever.position.set(s * 0.1, 0.84, -16.34); lever.rotation.x = 0.5;
      return { s, tray, rod, head, torp: copy(s < 0 ? 0 : 1), cable, lever, gate, beam, arms, forks, at: [s * PARK[0], PARK[1], PARK[2]], gk: 0, k: 0, step: 0, tube: -1 };
    });
    this.home = [0, 1].map((n) => TUBES.map((t) => { const m = copy(n); m.position.set(t.x, t.y, IN); return m; }));
    // straps round the torpedoes in the racks
    { const q = new Kit(0.003); q.add(new THREE.TorusGeometry(0.204, 0.008, 6, 26, PI * 1.1), 'cloth', '#c79a1e', 0, 0, 0, [0, 0, -0.16]); q.box('metal', '#8b9394', 0.05, 0.03, 0.05, 0, 0.214, 0); this.straps = q.build({ room: true }).children.map((m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, 36); i.frustumCulled = false; i.receiveShadow = true; scene.add(i); return i; }); this.key = ''; }
    // two hoists on a pair of rails under the deckhead
    this.hoists = [-15.6, -10.4].map((z) => { const q = new Kit(0.005); q.box('paint', '#59636a', 2.24, 0.1, 0.09, 0, 2.18, 0); for (const x of [-0.62, 0.62]) { q.box('metal', '#3a4043', 0.14, 0.1, 0.16, x, 2.22, 0); for (const d of [-0.05, 0.05]) q.cyl('metal', '#8b9394', 0.03, 0.03, 0.12, x, 2.3, d, [0, 0, PI / 2], 14); } const bridge = made(q); const w = new Kit(0.005); w.box('paint', '#b3862a', 0.24, 0.13, 0.2, 0, 2.08, 0); w.cyl('paint', '#26292b', 0.06, 0.06, 0.16, 0.16, 2.09, 0, [0, 0, PI / 2], 18); w.cyl('metal', '#9aa1a1', 0.035, 0.035, 0.05, 0, 2.0, 0, [0, 0, PI / 2], 14); const car = made(w); const c = new Kit(0); c.cyl('metal', '#8b9394', 0.009, 0.009, 1, 0, 0.5, 0, null, 6); const chain = made(c); const k = new Kit(0.002); k.add(new THREE.TorusGeometry(0.035, 0.009, 8, 16, 4.6), 'metal', '#c6cbca', 0, -0.035, 0); k.ball('paint', '#8f2a1e', 0.028, 0, 0.02, 0); const hook = made(k); const n = new Kit(0.002); n.add(new THREE.TorusGeometry(0.208, 0.016, 8, 34), 'cloth', '#b5632a', 0, 0, 0); n.rod('cloth', '#b5632a', 0.014, [-0.13, 0.17, 0], [0, 0.34, 0], 8); n.rod('cloth', '#b5632a', 0.014, [0.13, 0.17, 0], [0, 0.34, 0], 8); const sling = made(n); sling.visible = false; return { bridge, car, chain, hook, sling, rest: z, x: 0, z, y: 1.86 }; });
    { const c = new Kit(0); c.cyl('metal', '#70787a', 0.008, 0.008, 1, 0, 0.5, 0, null, 6); this.line = made(c); this.line.visible = false; }
    const k = new Kit(0.004); for (const s of [-1, 1]) { k.box('metal', '#70787a', 0.1, 0.14, 0.06, s * 0.1, 0.84, -16.37); k.cyl('metal', '#3a4043', 0.026, 0.026, 0.11, s * 0.1, 0.84, -16.34, [0, 0, PI / 2], 16); } this.wheels(room, k, made); room.put(k); room.plate('TRAY  AND  RAM', 0, 0.71, -16.385, 0, 0.3); this.say = room.plate('PORT          STBD', 0, 0.965, -16.385, 0, 0.3); this.ht = 0;
  }

  /** Vent and drain of every tube: body, pipes, a hand wheel that turns, and a glass that shows the water in the tube. */
  wheels(room, k, made) {
    this.valves = {}; TUBES.forEach((t, i) => { const d = room.tubeDoors[i]; this.valves['tube' + i] = { door: d, g: d.userData.wheel, r: 0.133, v: 1, u: 0, on: 0, a: 0, lift: 0, n: 0 }; }); this.glass = []; const water = new THREE.MeshStandardMaterial({ color: '#2f86a8', emissive: '#0d3a4c', roughness: 0.15, transparent: true, opacity: 0.85 }), pane = new THREE.MeshStandardMaterial({ color: '#dfeef2', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
    VALVES.forEach((v, i) => {
      const s = Math.sign(v.vent.x), gx = v.vent.x - s * 0.135, y0 = v.drain.y - 0.03, y1 = v.vent.y + 0.03, z = -16.4;
      for (const [n, p] of Object.entries(v)) {
        const up = n === 'vent' ? 1 : -1, c = up > 0 ? '#3f6f8a' : '#7a4a2a'; k.ball('paint', c, 0.046, p.x, p.y, -16.45, [1, 1, 0.9], 20); k.cyl('metal', '#8b9394', 0.03, 0.036, 0.05, p.x, p.y, -16.41, [PI / 2, 0, 0], 18); for (const d of [-1, 1]) k.cyl('metal', '#6d7577', 0.04, 0.04, 0.014, p.x, p.y + d * 0.052, -16.45, null, 18); for (let b = 0; b < 6; b++) { const a = b * PI / 3; k.cyl('metal', '#4a5053', 0.005, 0.005, 0.02, p.x + Math.cos(a) * 0.031, p.y + up * 0.052, -16.45 + Math.sin(a) * 0.031, null, 6); }
        k.pipe('metal', '#8f9697', 0.018, [[p.x, p.y + up * 0.05, -16.45], [p.x, p.y + up * 0.1, -16.45], [p.x, p.y + up * 0.1, -16.6], [p.x, p.y + up * 0.1, -16.94]], 10); k.pipe('metal', '#8f9697', 0.014, [[p.x, p.y - up * 0.05, -16.45], [p.x, p.y - up * 0.075, -16.47], [p.x - s * 0.1, p.y - up * 0.075, -16.56], [p.x - s * 0.42, p.y - up * 0.075, -16.6]], 10);
        const q = new Kit(0.003), g = new THREE.Group(); q.add(new THREE.TorusGeometry(0.078, 0.0105, 12, 40), 'paint', up > 0 ? '#2b6f9a' : '#b5742a', 0, 0, 0); for (let a = 0; a < 5; a++) { const t = a * PI * 0.4; q.rod('paint', up > 0 ? '#2b6f9a' : '#b5742a', 0.0065, [0, 0, -0.008], [Math.cos(t) * 0.076, Math.sin(t) * 0.076, 0], 8); } q.cyl('metal', '#c6cbca', 0.016, 0.018, 0.03, 0, 0, -0.008, [PI / 2, 0, 0], 16); q.cyl('metal', '#9aa1a1', 0.009, 0.009, 0.08, 0, 0, -0.045, [PI / 2, 0, 0], 12); g.add(q.build({ room: true })); g.position.set(p.x, p.y, p.z); room.scene.add(g); this.valves[n + i] = { g, v: 0, u: 0, on: 0, a: 0, lift: 0 };
        room.plate(up > 0 ? 'VENT' : 'DRAIN', p.x + s * 0.01, p.y + up * 0.125, -16.37, 0, 0.1);
      }
      for (const y of [y0, y1]) { k.cyl('metal', '#9aa1a1', 0.018, 0.018, 0.03, gx, y, z, null, 16); k.rod('metal', '#9aa1a1', 0.008, [gx, y, z], [gx, y, -16.6], 8); } for (const d of [-1, 1]) k.rod('metal', '#b9bfc0', 0.003, [gx + d * 0.016, y0, z + 0.008], [gx + d * 0.016, y1, z + 0.008], 6); k.box('paint', '#e9eae4', 0.03, y1 - y0 - 0.02, 0.003, gx, (y0 + y1) / 2, z - 0.016); for (let t = 1; t < 8; t++) k.box('paint', '#1b2126', t % 2 ? 0.01 : 0.018, 0.003, 0.002, gx - s * 0.018, y0 + (y1 - y0) * t / 8, z + 0.004);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 1, 16).translate(0, 0.5, 0), water), o = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, y1 - y0, 18), pane); w.position.set(gx, y0, z); o.position.set(gx, (y0 + y1) / 2, z); room.scene.add(w, o); this.glass.push({ w, h: y1 - y0 - 0.02, v: 0 });
    });
    this.board = room.paper(0.5, 0.7, 0.035 - HALF_W, 1.36, -15.3, PI / 2, board, 660);
  }
  /** Turns the wheels and lets the water fall. mine: the wheel in our own hands. Returns what our hand has to do. */
  turn(dt, tb, mine, cabin = 0, acc = null) {
    this.valves.pump ??= { g: this.room.cabin, v: cabin, u: 0, a: 0, lift: 0, on: 0, dir: 1, r: 0.13, ry: -PI / 2 }; if (acc) this.room.cells.doors.forEach((d, i) => { this.valves['acc' + i] ??= { g: d.wheel, far: d, v: 0, u: 0, on: 0, a: 0, lift: 0, r: 0.1 }; }); let hand = null; for (const [key, o] of Object.entries(this.valves)) {
      const i = +key.at(-1), v = key === 'pump' ? cabin : o.far ? Math.min(1, (acc?.[i] ?? 0) * 2) : o.door ? latch(tb[i])[0] : tb[i][key[0] === 'v' ? 6 : 7], dv = v - o.v; if (o.door) { const b = tb[i][1], go = (tb[i][0] === 1 || tb[i][0] === 5) && Math.abs(b - (o.b ?? b)) > 0.001; o.b = b; o.move = go ? 0 : (o.move ?? 9) + dt; } if (o.far) { const b = acc?.[i] ?? 0; o.move = b > 0.5 && Math.abs(b - (o.b ?? b)) > 0.0005 ? 0 : (o.move ?? 9) + dt; o.b = b; } o.v = v; if (Math.abs(dv) > 0.001) { o.dir = dv > 0 ? 1 : -1; o.still = 0; } else o.still = (o.still ?? 9) + dt; const run = o.still < 0.2 && dt > 0;
      o.on += ((run || (mine === key && (o.still < 0.5 || o.move < 0.3)) ? 1 : 0) - o.on) * Math.min(1, dt * 8); if (run) { const S = 0.66, e = (q) => q * q * (3 - 2 * q), was = o.u; o.u += dt * 1.7; if (o.u >= 1) { o.u -= 1; o.n = (o.n || 0) + 1; } const pull = e(Math.min(1, o.u / S)), back = o.u > S ? (o.u - S) / (1 - S) : 0; if (o.u < S) o.g.rotation.z += o.dir * 1.9 * (pull - (was < o.u ? e(Math.min(1, was / S)) : 0)); o.a = -0.95 * o.dir + o.dir * 1.9 * (back ? 1 - e(back) : pull) + PI / 2; o.lift = Math.sin(back * PI); }
      if ((o.door || o.far) && o.still >= 0.2) { o.lift = 0; o.u = 0; }
      if (mine === key && o.on > 0.03) { const p = o.door || o.far ? o.g.getWorldPosition(_a) : o.g.position; hand = { x: p.x, y: p.y, z: p.z, a: o.a, lift: o.lift, on: o.on, r: o.r || 0.072, ry: o.far ? o.far.D.rotation.y : o.ry ?? (o.door?.rotation.y || 0), n: key + (o.n || 0) }; }
    }
    this.glass.forEach((q, i) => { const to = tb[i][0] === 1 ? Math.max(tb[i][8], tb[i][3]) : tb[i][3]; q.v += (to - q.v) * Math.min(1, dt * 9); q.w.scale.y = Math.max(0.001, q.v * q.h); q.w.visible = q.v > 0.01; }); return hand;
  }
  /** haul: [side, place in the rack, seconds] while a torpedo is on its way from the hatch to the rack */
  update(dt, s, haul) {
    const tb = s.tb; if (!tb) return; const S = this.room; if (haul) { this.ht += dt; if (Math.abs(this.ht - haul[2]) > 0.25) this.ht = haul[2]; } const h = haul ? this.ht : 0, full = (a) => s.rack[a] - (haul?.[0] === a && h < 4.5 ? 1 : 0);
    S.racks.forEach((m, i) => { m.visible = i >> 1 < full(i % 2); }); this.strap(full(0), full(1)); let hung = null;
    this.sides.forEach((o, a) => {
      const X = o.s, i = tb.findIndex((q, n) => ((q[0] === 2 && q[2]) || q[0] === 3) && (q[5] ?? n % 2) === a), list = [a, a + 2]; let to = [X * PARK[0], PARK[1], PARK[2]], push = 0, gate = 0, fork = 0, lift = 0, off = 0, show = false, free = null, tip = 0;
      if (i >= 0) {
        const [step, k] = tb[i], T = TUBES[i], [rx, ry] = slot(s.rack[a]), D = rx - PARK[0]; if (o.step !== step || o.tube !== i) { o.step = step; o.tube = i; o.k = k; } else if (tb[i][9]) o.k = Math.max(0, Math.min(o.k + (k - o.k) * Math.min(1, dt * 9), o.k - dt / LOAD_STEPS[step].time * 0.6)); else if (tb[i][2]) o.k = Math.min(1, Math.max(o.k + (k - o.k) * Math.min(1, dt * 9), o.k + dt / LOAD_STEPS[step].time * 0.6)); const q = o.k; show = true;
        if (step === 2) { const go = seg(q, 0.64, 1); to = [mix(X * PARK[0], T.x, go), mix(mix(PARK[1], ry, seg(q, 0, 0.14)), T.y, go), mix(PARK[2], Z_LOAD, go)]; gate = seg(q, 0.04, 0.16) - seg(q, 0.62, 0.74); fork = D * (seg(q, 0.16, 0.32) - seg(q, 0.37, 0.6)); lift = LIFT * (seg(q, 0.32, 0.37) - seg(q, 0.6, 0.64)); off = D * (1 - seg(q, 0.37, 0.6)); if (q < 0.34) free = [X * rx, ry + lift, PARK[2]]; }
        else { to = [T.x, T.y, Z_LOAD]; push = seg(q, 0, 0.84) * (1 - seg(q, 0.86, 1) * 0.999); free = [T.x, T.y, mix(Z_LOAD, IN, seg(q, 0, 0.84))]; }
      } else if (haul?.[0] === a) {
        const [rx, ry] = slot(haul[1]), D = rx - PARK[0]; o.step = 0; to[1] = mix(PARK[1], ry, seg(h, 1.2, 2.4)); gate = seg(h, 3, 3.5) - seg(h, 4.55, 5.05); show = h < 4.5; fork = D * (seg(h, 3.72, 4.35) - seg(h, 4.5, 4.95)); lift = LIFT * (seg(h, 3.58, 3.72) - seg(h, 4.35, 4.5)); off = fork;
        if (h < 3.58) { const u = seg(h, 0, 1.1), v = seg(h, 1.1, 2.1), w = seg(h, 2.1, 3.2); free = [0, 1, 2].map((n) => mix(mix(HUNG[n], BELOW[n], u), LEVEL[n], v)); free[0] = X * PARK[0] * w; free[1] = mix(free[1], ry + LIFT, seg(h, 2.1, 2.9)) - LIFT * seg(h, 3.25, 3.55); tip = mix(mix(C0.tip, 0.5, u), 0, v); hung = { p: free, tip }; }
      } else o.step = 0;
      const q = Math.min(1, dt * (i >= 0 || haul?.[0] === a ? 14 : 1.6)); for (let n = 0; n < 3; n++) o.at[n] += (to[n] - o.at[n]) * q; const [x, y, z] = o.at; o.tray.position.set(x, y, z); o.beam.position.y = y; for (const m of o.arms) { m.position.set(X * BEAM, y - 0.3, z + m.userData.z); m.scale.x = Math.max(0.05, X * (X * BEAM - x) - 0.1); }
      o.gk += Math.min(dt * 3, Math.max(-dt * 3, gate - o.gk)); o.gate.position.y = -1.93 * o.gk; for (const m of o.forks) { m.scale.x = 0.3 + fork; m.position.y = -0.222 + lift; }
      const ext = push * (Z_LOAD - IN) + 0.12; o.rod.scale.z = ext; o.head.position.z = 2.4 - ext; o.torp.visible = show; if (show) { if (free) o.torp.position.set(...free); else o.torp.position.set(x + X * off, y + lift, z); o.torp.rotation.x = -tip; }
      const c = list.find((n) => tb[n][0] === 5 || (tb[n][0] === 4 && tb[n][1] > 0.15)); o.cable.visible = c !== undefined; if (c !== undefined) { const t = TUBES[c], k = tb[c][0] === 4 ? seg(tb[c][1], 0.15, 0.9) : 1; o.cable.position.set(t.x, t.y, -16.58 + (1 - k) * 0.4); o.cable.rotation.x = (1 - k) * 0.5; }
      const pull = list.some((n) => tb[n][2]) ? -0.5 : 0.5; o.lever.rotation.x += (pull - o.lever.rotation.x) * Math.min(1, dt * 9);
    });
    this.home.forEach((l, n) => l.forEach((m, i) => { m.visible = tb[i][0] >= 4 && (tb[i][5] ?? i % 2) === n; })); this.carry(dt, hung, h);
    // breech doors follow the work, lamps tell the state of each tube
    S.tubeDoors.forEach((d, i) => { const [step, k, , wet] = tb[i], [lock, open] = latch(tb[i]), w = open * (TUBES[i].x < 0 ? -1.9 : 1.9); d.rotation.y += (w - d.rotation.y) * Math.min(1, dt * 12); for (const m of d.userData.bolts) m.position.x += ((lock - 1) * 0.055 - m.position.x) * Math.min(1, dt * 12); S.tubeLamps[i].material.color.set(wet > 0.02 ? (wet < 1 && Math.sin(S.t * 12) > 0 ? '#123042' : '#58b6ec') : step === 0 ? '#35d07a' : step > 1 || k > 0 ? '#ffb02e' : '#e0452a'); });
  }
  /** The hoists follow the torpedo that hangs from them; otherwise they wait at the ends of their rails. */
  carry(dt, hung, h) {
    this.hoists.forEach((o, i) => {
      const held = hung && h > (i ? 1.25 : 0.4) && h < 3.45, e = i ? 1.35 : -1.35; let x = 0, z = o.rest; if (hung) { const c = Math.cos(hung.tip), n = Math.sin(hung.tip); _b.set(hung.p[0], hung.p[1] + e * n, hung.p[2] + e * c); x = hung.p[0]; z = i ? Math.max(_b.z, -11.9) : Math.min(_b.z, -13.95); o.sling.visible = h < 3.5 && (held || i === 0 || h > 0.9); o.sling.position.copy(_b); o.sling.rotation.x = -hung.tip; _b.y += 0.34 * c; _b.z -= 0.34 * n * -1; } else o.sling.visible = false;
      const q = Math.min(1, dt * (hung ? 9 : 2)); o.x += (x - o.x) * q; o.z += (z - o.z) * q; o.bridge.position.z = o.z; o.car.position.set(o.x, 0, o.z); _a.set(o.x, 2.0, o.z); if (!held) { o.y += (1.8 - o.y) * Math.min(1, dt * 4); _b.set(o.x, o.y, o.z); } else o.y = _b.y; span(o.chain, _a, _b); o.hook.position.copy(_b);
    });
    this.line.visible = !!hung && h < 1.5; if (this.line.visible) { _a.set(hung.p[0], hung.p[1] + 2.2 * Math.sin(hung.tip), hung.p[2] + 2.2 * Math.cos(hung.tip)); span(this.line, _a, _b.set(0, 5.2, -10.9)); }
  }
  strap(...n) { const key = n.join(); if (key === this.key) return; this.key = key; let c = 0; n.forEach((m, a) => { for (let i = 0; i < m; i++) for (const z of [-14, -12.6, -11.2]) { const [x, y] = slot(i); _m.makeTranslation(x * (a ? 1 : -1), y, z); for (const q of this.straps) q.setMatrixAt(c, _m); c++; } }); for (const q of this.straps) { q.count = c; q.instanceMatrix.needsUpdate = true; } }
}
const _m = new THREE.Matrix4();
