// The inside of the Russian boats. The rooms are the same; paint, leather and linoleum change colour in the shader (see russian in kit.js) and these things are added:
// panels full of round dials, orange scopes, big depth gauges, yellow pipes with hand wheels, red tube doors, wood, a samovar and Russian plates.
import * as THREE from 'three';
import { Kit, rnd, russian } from './kit.js';
import { HALF_W as W, DOORS, ROOMS, STATIONS, TUBES } from '/shared/world.js';

const PI = Math.PI, CREAM = '#d9cfa4', GREEN = '#8f9c74', BRASS = '#b8924a', YELLOW = '#c9a94e', BLACK = '#17191a';
const NAMES = ['ТОРПЕДНЫЙ ОТСЕК', 'ЦЕНТРАЛЬНЫЙ ПОСТ', 'КАЮТ-КОМПАНИЯ', 'ТУРБИННЫЙ ОТСЕК', 'РАКЕТНЫЙ ПОСТ'], FONT = (s) => `700 ${s}px "Arial Narrow", "Bahnschrift Condensed", Arial, sans-serif`;
const texture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Black dial with white figures, like the big depth gauges over the planesman. */
const dial = (max, name, unit) => texture(512, 512, (g, w) => {
  g.fillStyle = '#0c0e0f'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = '#ece8d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= 50; i++) { const a = -2.4 + i / 50 * 4.8, big = i % 5 === 0, s = Math.sin(a), c = -Math.cos(a); g.lineWidth = big ? 7 : 3; g.beginPath(); g.moveTo(s * 236, c * 236); g.lineTo(s * (big ? 204 : 218), c * (big ? 204 : 218)); g.stroke(); if (big) { g.font = FONT(38); g.fillText(Math.round(i / 50 * max), s * 168, c * 168); } }
  g.font = FONT(34); g.fillText(name, 0, 62); g.font = FONT(26); g.fillStyle = '#b9b39c'; g.fillText(unit, 0, 98);
});

export class Russia {
  constructor(I) {
    this.on = false; const G = this.group = new THREE.Group(), k = new Kit(0.005), r = rnd(1941); G.visible = false; I.scene.add(G); this.room = I; this.t = 0;
    const plate = (text, x, y, z, ry, w, bg = '#7d1f18', fg = '#f1e7c8') => { const two = Array.isArray(text), h = two ? 140 : 96, t = texture(640, h, (g, a, b) => { g.fillStyle = bg; g.fillRect(0, 0, a, b); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(7, 7, a - 14, b - 14); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; if (two) { g.font = FONT(56); g.fillText(text[0], a / 2, 50, a - 50); g.font = FONT(40); g.fillText(text[1], a / 2, 103, a - 50); } else { g.font = FONT(58); g.fillText(text, a / 2, b / 2 + 4, a - 50); } }), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * h / 640), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 })); m.position.set(x, y, z); m.rotation.y = ry; G.add(m); };
    const small = (x, y, z, ry, R) => { const s = Math.sin(ry), c = Math.cos(ry), at = (o) => [x + s * o, y, z + c * o]; k.add(new THREE.CylinderGeometry(R, R * 1.06, 0.03, 26).rotateX(PI / 2), 'metal', BRASS, ...at(0), [0, ry, 0]); k.add(new THREE.CircleGeometry(R * 0.85, 26).translate(0, 0, 0.0158), 'paint', r() < 0.7 ? '#0f1112' : '#e9e5d3', ...at(0), [0, ry, 0]); const a = -2.2 + r() * 4.4; k.add(new THREE.PlaneGeometry(R * 0.07, R * 0.7).translate(0, R * 0.28, 0).rotateZ(a).translate(0, 0, 0.018), 'paint', '#d8582a', ...at(0), [0, ry, 0]); for (let i = 0; i < 9; i++) k.add(new THREE.PlaneGeometry(R * 0.05, R * 0.16).translate(0, R * 0.7, 0).rotateZ(-2.2 + i * 0.55).translate(0, 0, 0.0172), 'paint', '#9aa08c', ...at(0), [0, ry, 0]); };

    // names over the doors, under the plates that are there already
    DOORS.forEach((z, i) => { for (const s of [-1, 1]) plate(NAMES[s < 0 ? i : i + 1], 0, 2.245, z - s * 0.088, s > 0 ? PI : 0, 0.98); });

    // the side panels of the fighting consoles become dials and round orange scopes
    this.scopes = [];
    for (const [key, sides] of [['sonar', [-0.88, 0.88]], ['weapons', [-0.88, 0.88]]]) {
      const st = STATIONS[key], [lx, , lz] = st.look, ry = lx < st.seat[0] ? PI / 2 : -PI / 2, c = Math.cos(ry), s = Math.sin(ry), P = (x, y, z) => [lx + x * c + z * s, y, lz - x * s + z * c];
      sides.forEach((q, n) => {
        k.box('paint', n ? '#16181a' : CREAM, 0.56, 0.84, 0.03, ...P(q, 1.4, -0.16), [0, ry, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('metal', BRASS, 0.009, 0.009, 0.008, ...P(q + a * 0.262, 1.4 + b * 0.402, -0.142), [PI / 2, 0, ry], 6);
        if (!n) { for (let b = 0; b < 4; b++) for (let a = 0; a < 3; a++) small(...P(q + (a - 1) * 0.168, 1.68 - b * 0.178, -0.135), ry, 0.071); for (let a = 0; a < 7; a++) k.cyl('metal', '#c9c3ac', 0.006, 0.008, 0.035, ...P(q - 0.21 + a * 0.07, 1.035, -0.13), [PI / 2, 0, ry], 8); return; }
        const big = key === 'weapons' ? [[0, 1.56, 0.2]] : [[0, 1.56, 0.2]];
        for (const [x, y, R] of big) { k.add(new THREE.TorusGeometry(R, 0.022, 12, 48), 'metal', BRASS, ...P(q + x, y, -0.138), [0, ry, 0]); const m = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial({ map: this.scopeMap(key), color: '#ffffff' })), h = new THREE.Mesh(new THREE.PlaneGeometry(0.006, R * 0.96).translate(0, R * 0.48, 0), new THREE.MeshBasicMaterial({ color: '#ffb36a' })); m.position.set(...P(q + x, y, -0.143)); h.position.set(...P(q + x, y, -0.139)); m.rotation.y = h.rotation.y = ry; h.rotation.order = 'YXZ'; G.add(m, h); this.scopes.push(h); }
        for (let b = 0; b < 3; b++) for (let a = 0; a < 7; a++) { const at = P(q - 0.21 + a * 0.07, 1.25 - b * 0.062, -0.14); k.cyl('metal', '#8d8c80', 0.015, 0.016, 0.012, ...at, [PI / 2, 0, ry], 12); k.ball('lamp', ['#ff8a2a', '#ff4a22', '#ffc04a', '#7fe08a'][Math.floor(r() * 4)], 0.011, ...P(q - 0.21 + a * 0.07, 1.25 - b * 0.062, -0.13)); }
      });
    }

    // two big dials at the back of the control room, they show the real depth and speed
    this.needles = []; for (const [x, max, name, unit] of [[-1.5, 500, 'ГЛУБИНА', 'МЕТРЫ'], [1.5, 50, 'СКОРОСТЬ', 'УЗЛЫ']]) {
      const y = 1.66, z = DOORS[1] - 0.1, R = 0.25; k.box('paint', '#1b1e1e', 0.66, 0.74, 0.03, x, y - 0.06, z + 0.006); k.add(new THREE.LatheGeometry([[R, 0], [R, 0.05], [R + 0.018, 0.06], [R + 0.04, 0.05], [R + 0.045, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 56).rotateX(-PI / 2), 'metal', BRASS, x, y, z - 0.008);
      const f = new THREE.Mesh(new THREE.CircleGeometry(R, 56), new THREE.MeshStandardMaterial({ map: dial(max, name, unit), roughness: 0.35 })); f.position.set(x, y, z - 0.02); f.rotation.y = PI; const n = new Kit(0); n.add(new THREE.ConeGeometry(0.011, R * 0.84, 3).translate(0, R * 0.34, 0), 'paint', '#e8652b'); n.cyl('metal', BRASS, 0.02, 0.02, 0.012, 0, 0, 0, [PI / 2, 0, 0], 18); const h = n.build({ cast: false }); h.position.set(x, y, z - 0.032); h.rotation.order = 'YXZ'; h.rotation.y = PI; G.add(f, h); this.needles.push({ h, max }); for (let a = 0; a < 4; a++) k.cyl('metal', '#b9b39c', 0.02, 0.023, 0.03, x - 0.2 + a * 0.133, y - 0.37, z - 0.024, [PI / 2, 0, 0], 14);
    }

    // torpedo room: red inside of the tube doors, brass rims, thick yellow pipes with hand wheels
    TUBES.forEach((t, i) => { k.add(new THREE.TorusGeometry(0.368, 0.021, 12, 56), 'metal', BRASS, t.x, t.y, -16.478); const L = t.x < 0 ? 1 : -1, d = I.tubeDoors[i], q = new Kit(0), cx = L * 0.33; q.cyl('paint', '#a8221a', 0.276, 0.262, 0.026, cx, 0, -0.05, [PI / 2, 0, 0], 48); q.add(new THREE.TorusGeometry(0.2, 0.01, 8, 44), 'paint', '#7e1712', cx, 0, -0.064); q.cyl('metal', BRASS, 0.05, 0.05, 0.012, cx, 0, -0.068, [PI / 2, 0, 0], 26); for (let b = 0; b < 8; b++) q.cyl('metal', '#c9b57c', 0.011, 0.011, 0.01, cx + Math.cos(b * PI / 4 + 0.2) * 0.237, Math.sin(b * PI / 4 + 0.2) * 0.237, -0.066, [PI / 2, 0, 0], 6); const m = q.build(); m.visible = false; d.add(m); (this.extra ??= []).push(m); });
    for (const s of [-1, 1]) { const x = s * 1.83, y = 2.12; k.cyl('paint', YELLOW, 0.064, 0.064, 7.1, x, y, -12.7, [PI / 2, 0, 0], 28); for (const z of [-15.9, -14.1, -12.3, -10.5]) { for (const o of [-0.025, 0.025]) k.cyl('paint', '#a98a38', 0.098, 0.098, 0.022, x, y, z + o, [PI / 2, 0, 0], 28); for (let b = 0; b < 8; b++) k.cyl('metal', '#8a8672', 0.008, 0.008, 0.085, x + Math.cos(b * PI / 4) * 0.083, y + Math.sin(b * PI / 4) * 0.083, z, [PI / 2, 0, 0], 6); k.rod('paint', '#8b8360', 0.016, [x, y + 0.02, z + 0.3], [s * 2.0, 2.3, z + 0.3], 8); }
      for (const [z, c] of [[-15, '#a8281a'], [-13.2, '#2b5b8c'], [-11.4, '#a8281a']]) { k.ball('paint', YELLOW, 0.088, x, y, z, [1, 1, 1.25]); k.rod('metal', '#b9a76e', 0.014, [x, y, z], [x - s * 0.17, y - 0.1, z], 10); const rot = [0, s * PI / 2, -s * 0.53]; k.add(new THREE.TorusGeometry(0.075, 0.01, 8, 28).rotateY(PI / 2), 'paint', c, x - s * 0.17, y - 0.1, z, [0, 0, s * 0.53]); for (let b = 0; b < 2; b++) k.add(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6).rotateX(b * PI / 2), 'paint', c, x - s * 0.17, y - 0.1, z, [0, 0, s * 0.53]); } }
    // which torpedoes lie in which rack, in both languages on one plate
    for (const [s, a, b, bg, fg] of [[-1, 'ТЕЛЕУПРАВЛЯЕМЫЕ', 'WIRE GUIDED', '#8a6a1c', '#14110a'], [1, 'САМОНАВОДЯЩИЕСЯ', 'FIRE AND FORGET', '#6e2f25', '#f3efe2']]) plate([a, b], s * 1.172, 0.33, -12.85, -s * PI / 2, 0.8, bg, fg);

    // mess: samovar with its tray, a red runner on the floor
    { const x = 1.62, z = 6.62, y = 0.925, rim = (pts, seg = 36) => k.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), 'metal', '#c79a45', x, y, z); k.cyl('paint', '#7d1f18', 0.17, 0.15, 0.014, x, y + 0.008, z, null, 36); rim([[0.085, 0.014], [0.088, 0.03], [0.05, 0.045], [0.045, 0.075], [0.085, 0.1], [0.108, 0.16], [0.112, 0.24], [0.1, 0.3], [0.108, 0.305], [0.108, 0.315], [0.07, 0.345], [0.045, 0.35], [0.045, 0.375], [0.062, 0.38], [0.062, 0.39], [0.001, 0.392]]); for (const s of [-1, 1]) { k.add(new THREE.TorusGeometry(0.03, 0.007, 8, 18), 'paint', '#2b1a10', x, y + 0.24, z + s * 0.135, [0, PI / 2, 0]); k.rod('metal', '#c79a45', 0.006, [x, y + 0.27, z + s * 0.1], [x, y + 0.27, z + s * 0.135], 6); } k.rod('metal', '#c79a45', 0.011, [x - 0.1, y + 0.12, z], [x - 0.155, y + 0.115, z], 10); k.rod('metal', '#c79a45', 0.008, [x - 0.15, y + 0.12, z], [x - 0.15, y + 0.075, z], 8); k.rod('paint', '#2b1a10', 0.006, [x - 0.13, y + 0.12, z], [x - 0.13, y + 0.16, z], 6); k.ball('metal', '#e3e1d4', 0.045, x, y + 0.42, z, [1, 0.75, 1]); }
    k.box('cloth', '#4f1411', 0.84, 0.008, 5.2, 0, 0.005, 5.5); for (const s of [-1, 1]) k.box('cloth', '#c19a4c', 0.03, 0.009, 5.2, s * 0.37, 0.0055, 5.5);

    // varnished wood along the walls of the control room and the mess
    for (const i of [1, 2]) { const { z0, z1 } = ROOMS[i]; for (const s of [-1, 1]) k.box('wood', '#7a4a26', 0.03, 0.075, z1 - z0 - 0.2, s * (W - 0.018), 0.975, (z0 + z1) / 2); }
    G.add(k.build({ cast: false }));
  }
  scopeMap(kind) {
    return (this.maps ??= {})[kind] ??= texture(512, 512, (g, w) => { const m = w / 2, q = g.createRadialGradient(m, m, 20, m, m, m); q.addColorStop(0, '#d2551a'); q.addColorStop(0.7, '#8e2d0c'); q.addColorStop(1, '#3a0f05'); g.fillStyle = q; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(255,190,120,.55)'; g.lineWidth = 2; for (const a of [60, 120, 180, 236]) { g.beginPath(); g.arc(m, m, a, 0, 7); g.stroke(); } for (let i = 0; i < 36; i++) { const a = i * PI / 18, l = i % 3 ? 224 : 206; g.beginPath(); g.moveTo(m + Math.cos(a) * 240, m + Math.sin(a) * 240); g.lineTo(m + Math.cos(a) * l, m + Math.sin(a) * l); g.stroke(); } g.beginPath(); g.moveTo(m, 16); g.lineTo(m, w - 16); g.moveTo(16, m); g.lineTo(w - 16, m); g.stroke(); });
  }
  /** Swap the whole inside of the boat over. */
  set(on) {
    if (this.on === on) return; this.on = on; russian.value = on ? 1 : 0; const I = this.room; for (const g of [this.group, ...this.extra]) g.visible = on; for (const g of I.kinds) g.visible = !on;
    for (const l of I.lamps) l.col.copy(l.own ??= l.col.clone()).lerp(new THREE.Color('#ffd9a0'), on ? 0.45 : 0); I.fabric?.color.set(on ? '#54261c' : '#31465e');
    for (const u of Object.values(I.uppers)) u.mesh.material.color?.set(on ? '#ffd2a0' : '#ffffff');
    const a = new THREE.Color(), green = new THREE.Color('#1b3428'); for (const t of I.racks) t.traverse((m) => { const c = m.geometry?.attributes.color; if (!c || m.material.metalness > 0.5) return; const old = m.userData.own ??= c.array.slice(); for (let i = 0; i < old.length; i += 3) { a.setRGB(old[i], old[i + 1], old[i + 2]); if (on && a.r < 0.09 && a.g < 0.09) a.copy(green); c.array.set([a.r, a.g, a.b], i); } c.needsUpdate = true; });
  }
  update(dt, b) {
    if (!this.on) return; this.t += dt; this.scopes.forEach((h, i) => { h.rotation.z = -this.t * (i ? 1.1 : 0.5); });
    this.needles.forEach(({ h, max }, i) => { const v = Math.max(0, Math.min(1, (i ? Math.abs(b.speed) * 1.944 : Math.max(0, b.depth)) / max)); h.rotation.z = 2.4 - v * 4.8; });
  }
}
