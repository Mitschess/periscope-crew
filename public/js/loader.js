// The weapon handling gear in the torpedo room: on each side a tray that takes a torpedo from the rack, lines it up with a tube, and a ram that pushes it in.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { torpedoKit } from './models.js';
import { TUBES } from '/shared/world.js';
const PI = Math.PI, ease = (k) => k * k * (3 - 2 * k), seg = (k, a, b) => ease(Math.min(1, Math.max(0, (k - a) / (b - a)))), mix = (a, b, k) => a + (b - a) * k;
const PARK = [0.98, 0.2, -12.9], Z_LOAD = -13.9, HALF = 2.25, IN = -18.85;   // IN: middle of the torpedo when it is home in the tube
const slot = (n) => [1.48 + (n % 2) * 0.46, [0.57, 1.21, 1.63][Math.floor(n / 2)]];

export class Loader {
  constructor(room) {
    this.room = room; const scene = room.scene; this.sides = [-1, 1].map((s) => {
      // fixed: two posts the tray climbs on, and the hydraulic pipes that feed them
      const f = new Kit(0.008); for (const z of [-15.1, -11.3]) { f.box('paint', '#59636a', 0.09, 2.2, 0.16, s * 1.11, 1.1, z); f.box('metal', '#b9bfc0', 0.02, 2.1, 0.06, s * 1.056, 1.1, z); for (let y = 0.2; y < 2.1; y += 0.11) f.box('metal', '#6d7577', 0.014, 0.03, 0.1, s * 1.063, y, z); f.cyl('paint', '#8f2a1e', 0.03, 0.03, 0.05, s * 1.06, 2.14, z, null, 12); f.pipe('metal', '#9aa1a1', 0.012, [[s * 1.11, 2.2, z], [s * 1.11, 2.4, z], [s * 1.0, 2.44, z + 0.2], [s * 1.0, 2.44, -13.2]], 8); } room.put(f);
      // moving: cradle, arms, rollers, ram housing
      const t = new Kit(0.006); for (const q of [-1, 1]) { t.box('paint', '#c0921f', 0.035, 0.09, 4.5, q * 0.135, -0.19, 0, [0, 0, q * 0.5]); t.box('metal', '#9da4a4', 0.02, 0.03, 4.5, q * 0.17, -0.13, 0, [0, 0, q * 0.5]); }
      for (let z = -2.1; z <= 2.11; z += 0.6) { t.box('paint', '#7b6420', 0.3, 0.05, 0.07, 0, -0.245, z); for (const q of [-1, 1]) t.cyl('metal', '#c6cbca', 0.022, 0.022, 0.09, q * 0.105, -0.185, z, [PI / 2, 0, q * 0.6], 12); }
      for (const z of [-1.2, 2.1]) { t.box('paint', '#59636a', 0.34, 0.07, 0.12, s * 0.27, -0.27, z); t.cyl('metal', '#c6cbca', 0.028, 0.028, 0.3, s * 0.3, -0.27, z + 0.1, [0, 0, PI / 2], 14); }
      t.cyl('paint', '#4c6173', 0.085, 0.085, 0.7, 0, 0.0, 2.75, [PI / 2, 0, 0], 26); t.cyl('metal', '#8b9394', 0.1, 0.1, 0.05, 0, 0, 2.41, [PI / 2, 0, 0], 26); t.box('paint', '#59636a', 0.2, 0.16, 0.5, 0, -0.16, 2.72); t.pipe('paint', '#15181a', 0.014, [[0.05, 0.08, 2.95], [s * 0.18, 0.18, 2.85], [s * 0.3, 0.0, 2.5], [s * 0.34, -0.24, 2.15]], 10);
      const tray = t.build({ room: true }); scene.add(tray);
      const r = new Kit(0.004); r.cyl('metal', '#d3d8d8', 0.038, 0.038, 1, 0, 0, -0.5, [PI / 2, 0, 0], 18); const rod = r.build({ room: true }); rod.position.z = 2.4; tray.add(rod); const h = new Kit(0.004); h.cyl('metal', '#8b9394', 0.11, 0.11, 0.04, 0, 0, 0, [PI / 2, 0, 0], 24); h.cyl('dark', '#17191b', 0.095, 0.095, 0.025, 0, 0, -0.03, [PI / 2, 0, 0], 24); const head = h.build({ room: true }); tray.add(head);
      const torp = torpedoKit(new Kit(0.004), 0, 0, 0, 4.5, 0.2).build({ room: true }); torp.visible = false; scene.add(torp);
      // the guidance cable, a loop from the tube to the tail of the weapon
      const c = new Kit(0.003); c.pipe('paint', '#15181a', 0.011, [[s * 0.36, 0.3, 0.02], [s * 0.3, 0.1, 0.34], [s * 0.1, -0.08, 0.36], [0, 0, 0.1]], 26); c.cyl('metal', '#c79a1e', 0.03, 0.026, 0.07, 0, 0, 0.1, [PI / 2, 0, 0], 16); const cable = c.build({ room: true }); cable.visible = false; scene.add(cable);
      // the lever on the panel between the tubes
      const l = new Kit(0.003); l.cyl('metal', '#c8cdcc', 0.011, 0.014, 0.24, 0, 0.12, 0, null, 14); l.ball('paint', s < 0 ? '#8f2a1e' : '#1f5a37', 0.03, 0, 0.255, 0); const lever = l.build({ room: true }); lever.position.set(s * 0.1, 0.84, -16.34); lever.rotation.x = 0.5; scene.add(lever);
      return { s, tray, rod, head, torp, cable, lever, at: [...PARK], y: 0.2 };
    });
    const k = new Kit(0.004); for (const s of [-1, 1]) { k.box('metal', '#70787a', 0.1, 0.14, 0.06, s * 0.1, 0.84, -16.37); k.cyl('metal', '#3a4043', 0.026, 0.026, 0.11, s * 0.1, 0.84, -16.34, [0, 0, PI / 2], 16); } room.put(k); room.plate('TRAY  AND  RAM', 0, 0.71, -16.385, 0, 0.3); this.say = room.plate('PORT          STBD', 0, 0.965, -16.385, 0, 0.3);
  }

  update(dt, s) {
    const tb = s.tb; if (!tb) return; const S = this.room;
    S.racks.forEach((m, i) => { m.visible = Math.floor(i / 2) < s.rack[i % 2]; });
    this.sides.forEach((o, a) => {
      const X = o.s, list = [a, a + 2], i = list.find((q) => (tb[q][0] === 2 && tb[q][2]) || tb[q][0] === 3) ?? -1; let to = PARK, push = 0, show = false, mid = null;
      if (i >= 0) {
        const [step, k, , , , from] = tb[i], ty = TUBES[i].y, [rx, ry] = slot(s.rack[from]), fx = (from ? 1 : -1) * rx; show = true;
        if (step === 2) { const up = seg(k, 0, 0.28), slide = seg(k, 0.28, 0.52), go = seg(k, 0.55, 1), over = 2.16; to = [mix(PARK[0], 0.62, go), mix(mix(PARK[1], over, up), ty, go), mix(PARK[2], Z_LOAD, seg(k, 0.52, 1))]; mid = slide < 1 ? [mix(fx, X * PARK[0], slide), mix(ry, over, up), mix(-12.6, PARK[2], slide)] : null; }   // up, over the posts of the rack, and down to the tube
        else { to = [0.62, ty, Z_LOAD]; push = seg(k, 0, 0.84) * (1 - seg(k, 0.86, 1) * 0.999); mid = [X * 0.62, ty, mix(Z_LOAD, IN, seg(k, 0, 0.84))]; }
      }
      const q = Math.min(1, dt * (i >= 0 ? 14 : 1.6)); for (let n = 0; n < 3; n++) o.at[n] += (to[n] - o.at[n]) * q; o.tray.position.set(X * o.at[0], o.at[1], o.at[2]);
      const ext = push * (Z_LOAD - IN) + 0.12; o.rod.scale.z = ext; o.head.position.z = 2.4 - ext; o.torp.visible = show; if (show) { if (mid) o.torp.position.set(...mid); else o.torp.position.copy(o.tray.position); }
      const c = list.find((n) => tb[n][0] === 5 || (tb[n][0] === 4 && tb[n][1] > 0.15)); o.cable.visible = c !== undefined; if (c !== undefined) { const t = TUBES[c], k = tb[c][0] === 4 ? seg(tb[c][1], 0.15, 0.9) : 1; o.cable.position.set(t.x, t.y, -16.48 + (1 - k) * 0.3); o.cable.rotation.x = (1 - k) * 0.5; }
      const pull = list.some((n) => tb[n][2]) ? -0.5 : 0.5; o.lever.rotation.x += (pull - o.lever.rotation.x) * Math.min(1, dt * 9);
    });
    // breech doors follow the work, lamps tell the state of each tube
    S.tubeDoors.forEach((d, i) => { const [step, k, , wet] = tb[i], open = step === 0 ? 0 : step === 1 ? seg(k, 0.35, 1) : step === 5 ? 1 - seg(k, 0.1, 0.85) : 1, w = open * (TUBES[i].x < 0 ? -1.9 : 1.9); d.rotation.y += (w - d.rotation.y) * Math.min(1, dt * 12); S.tubeLamps[i].material.color.set(wet > 0.02 ? (wet < 1 && Math.sin(S.t * 12) > 0 ? '#123042' : '#58b6ec') : step === 0 ? '#35d07a' : step > 1 || k > 0 ? '#ffb02e' : '#e0452a'); });
  }
}
