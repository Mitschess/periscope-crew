// Missile control: four upright tubes with their lamps, the guidance rack, and the small things around the launch console.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { HALF_W as W, CEIL, CELLS, AFT } from '/shared/world.js';
const PI = Math.PI, C = Math.cos, N = Math.sin, OFF = '#1c2422';

/** Called while the details are built: k, L (labels), S (shade), rack and screw come from there */
export function missileRoom(I, { k, L, S, rack, screw, r }) {
  const R = 0.56, lamps = []; I.cells = { lamps, g: [] };
  CELLS.forEach((c, i) => {
    const s = Math.sign(c.x), body = '#b9ae97', x = c.x, z = c.z, K = new Kit(0.01);
    K.cyl('paint', body, R, R, CEIL - 0.1, x, CEIL / 2, z, null, 56); for (const [y, h, d] of [[0.05, 0.1, 0.05], [0.62, 0.05, 0.022], [1.98, 0.05, 0.022], [CEIL - 0.07, 0.14, 0.05]]) K.cyl('paint', '#8b8371', R + d, R + d, h, x, y, z, null, 56);
    for (const y of [0.108, CEIL - 0.145]) for (let b = 0; b < 26; b++) { const a = b / 26 * PI * 2; if (C(a) * s > 0.75) continue; K.cyl('metal', '#6d7577', 0.013, 0.013, 0.02, x + C(a) * (R + 0.024), y, z + N(a) * (R + 0.024), null, 6); }
    // the access door looks at the aisle: oval plate on a frame, four dogs and a wheel
    const fx = x - s * (R + 0.004), ry = -s * PI / 2, oval = (a, b) => { const q = new THREE.Shape(); q.absellipse(0, 0, a, b, 0, PI * 2); return q; }, slab = (a, b, d) => new THREE.ExtrudeGeometry(oval(a, b), { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 30 });
    K.add(slab(0.215, 0.3, 0.05), 'paint', '#8b8371', fx + s * 0.03, 1.28, z, [0, ry, 0]); K.add(slab(0.17, 0.25, 0.03), 'metal', '#a9aeab', fx - s * 0.025, 1.28, z, [0, ry, 0]); K.wheel('#8f2a1e', 0.1, fx - s * 0.13, 1.28, z, [0, PI / 2, 0]); K.cyl('metal', '#7f8789', 0.018, 0.022, 0.08, fx - s * 0.09, 1.28, z, [0, 0, PI / 2], 14); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.box('metal', '#6a7274', 0.03, 0.045, 0.06, fx - s * 0.055, 1.28 + b * 0.17, z + a * 0.13, [a * b * 0.7, 0, 0]);
    // lamp box: loaded, lid open, pressure
    K.box('paint', '#23282b', 0.05, 0.27, 0.2, fx - s * 0.02, 1.79, z); const set = ['#2fd07a', '#ffb02e', '#ff4a2a'].map((c2, n) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 18).rotateZ(PI / 2), new THREE.MeshBasicMaterial({ color: OFF })); m.position.set(fx - s * 0.05, 1.87 - n * 0.075, z - s * 0.062); m.userData.on = new THREE.Color(c2).multiplyScalar(1.7); I.scene.add(m); return m; }); lamps.push(set);
    for (const [n, t] of ['LOADED', 'LID OPEN', 'GAS'].entries()) L.text(t, 'dark', 0.001, 0, -3, 0, [0, 0, 0]), L.text(t, 'stencil', 0.1, fx - s * 0.046, 1.87 - n * 0.075, z + s * 0.022, [0, ry, 0]);
    L.text(`TUBE ${i + 1}`, 'brass', 0.26, fx - s * 0.012, 2.2, z, [0, ry, 0]); L.text('GAS PRESSURE|KEEP CLEAR', 'danger', 0.24, fx - s * 0.012, 0.8, z, [0, ry, 0]);
    // gas bottle line and a cable run into the top of the tube
    for (const q of [-1, 1]) K.pipe('metal', q < 0 ? '#8a5a33' : '#9aa1a1', 0.019, [[x - s * 0.42, 0.14, z + q * 0.44], [x - s * 0.47, 0.5, z + q * 0.47], [x - s * 0.47, 2.1, z + q * 0.47], [x - s * 0.3, 2.3, z + q * 0.5], [x, 2.34, z + q * 0.55]], 9);
    I.scene.add(K.build({ room: true })); S.strip([s * 0.9, 0.006, z - 0.56], [s * 0.9, 0.006, z + 0.56], [s * 0.45, 0.006, z + 0.56], [s * 0.45, 0.006, z - 0.56], 0.6);
  });
  // walkway between the tubes: rubber mat, yellow edges, hand rails
  k.box('vinyl', '#2b3033', 1.02, 0.012, 3.1, 0, 0.006, 21.65); for (const s of [-1, 1]) { k.box('paint', '#c79a1e', 0.035, 0.016, 3.1, s * 0.52, 0.008, 21.65); for (const y of [0.56, 1.02]) { k.rod('metal', '#d3d8d7', 0.016, [s * 1.02, y, 21.12], [s * 1.02, y, 22.18], 10); for (const q of [21.14, 22.16]) k.cyl('metal', '#7f8789', 0.03, 0.03, 0.02, s * 1.02, y, q, [PI / 2, 0, 0], 14); } }
  // the last bulkhead: power panel, gauges, escape suits
  const zb = AFT - 0.08; k.box('paint', '#7c878a', 1.2, 1.5, 0.2, 0, 1.2, zb - 0.1); for (const q of [-0.3, 0.3]) { k.box('paint', '#8d979a', 0.56, 1.42, 0.02, q, 1.2, zb - 0.205); k.box('metal', '#c2c7c7', 0.02, 0.16, 0.03, q + Math.sign(q) * -0.22, 1.1, zb - 0.225); } for (let i = 0; i < 6; i++) I.gauge(k, 0.062, -0.46 + i * 0.184, 1.72, zb - 0.216, [0, PI, 0], 0.3 + r() * 0.4); for (let a = 0; a < 3; a++) for (let b = 0; b < 10; b++) { if (b === 4 || b === 5) continue; k.box('paint', '#23282b', 0.045, 0.06, 0.02, -0.46 + b * 0.102, 1.5 - a * 0.1, zb - 0.218); k.box(r() < 0.5 ? 'lamp' : 'paint', ['#2c9457', '#b57c20', '#3b4649'][Math.floor(r() * 3)], 0.03, 0.02, 0.026, -0.46 + b * 0.102, 1.515 - a * 0.1, zb - 0.218); }
  L.text('GAS GENERATOR POWER', 'plate', 0.36, 0, 1.87, zb - 0.217, [0, PI, 0]); L.text('HIGH VOLTAGE|TWO MEN ONLY', 'danger', 0.3, 0, 0.78, zb - 0.217, [0, PI, 0]);
  rack(-1, 17.73, 0.98, 0.34, [[0.2, 'keys'], [0.18, 'dials'], [0.28, 'drawer'], [0.16, 'knobs'], [0.3, 'phone'], [0.32, 'vent'], [0.3, 'drawer']], 'GUIDANCE');
  // over the lock: the picture of the sea, and a short rule on paper
  I.monitor('hangmissile', 0.98, 0.405, 736, 304, [-W + 0.215, 1.95, 19.3], [0.12, PI / 2], { draw: 'plot' }); I.monitor('ledaft', 0.74, 0.139, 512, 96, [0, 2.24, 17.11], [0.1, 0], { frame: '#23282b', draw: 'led' });
  I.paper(0.3, 0.4, -W + 0.008, 1.4, 19.62, PI / 2, (g, w, h) => { g.fillStyle = '#e9e7dd'; g.fillRect(0, 0, w, h); g.fillStyle = '#7c1f16'; g.fillRect(0, 0, w, 62); g.fillStyle = '#fff'; g.font = '600 34px "Barlow Condensed"'; g.textAlign = 'center'; g.fillText('LAUNCH RULES', w / 2, 43); g.textAlign = 'left'; g.fillStyle = '#222'; g.font = '400 26px "Barlow Condensed"'; ['1. Never deeper than 45 m', '2. Pick the target', '3. Open the tube', '4. Aisle clear', '5. Launch. Lid shuts itself', '6. Move away: they saw it'].forEach((l, i) => g.fillText(l, 28, 112 + i * 52)); });
  for (const s of [-1, 1]) S.strip([s * 1.72, 0.006, 17.3], [s * 1.72, 0.006, 19.8], [s * 1.28, 0.006, 19.8], [s * 1.28, 0.006, 17.3], s > 0 ? 0.75 : 0);
}
/** Lamps of the tubes */
export function cellLamps(I, b, t) { if (!I.cells || !b.cell) return; I.cells.lamps.forEach((set, i) => { const on = [b.cell[i] > 0, b.lid[i] >= 1 || (b.lid[i] > 0 && Math.sin(t * 9) > 0), b.lid[i] > 0]; set.forEach((m, n) => { if (m.userData.is === on[n]) return; m.userData.is = on[n]; on[n] ? m.material.color.copy(m.userData.on) : m.material.color.set(OFF); }); }); }
