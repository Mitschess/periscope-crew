// Everything outside the rooms: the boat and ships live in ./ships/, here are the small props and the sewn name tapes. All shapes are built in code.
import * as THREE from 'three';
import { Kit, sign, materials, toCreasedNormals } from './kit.js';
import { revolve, wing } from './ships/parts.js';
import { buildCrew } from './people.js';
export { buildSub } from './ships/sub.js';
export { buildShip, shipFor, tidyShips } from './ships/index.js';
export { torpedoKit, buildTorpedo, buildEnemyTorpedo, buildDecoy } from './ships/weapons.js';

const PI = Math.PI;

// ---------- weapons and supplies ----------
export const buildCharge = () => new Kit(0.03).cyl('paint', '#4e5558', 0.42, 0.42, 1.5, 0, 0, 0, [0, 0, 1.2], 24).cyl('metal', '#9da2a2', 0.435, 0.435, 0.08, -0.35, 0.136, 0, [0, 0, 1.2], 24).cyl('paint', '#a33a24', 0.43, 0.43, 0.12, 0.42, -0.163, 0, [0, 0, 1.2], 24).build();
export function buildMissile() {
  // after the Tomahawk: a long round body in sections, blunt nose, two thin straight wings, an air scoop under the tail, four fins
  const k = new Kit(), L = 5.5, r = 0.26, P = (list, c, mat = 'paint') => k.add(revolve(list.map(([a, b]) => [a * L - L / 2, b * r]), 32, 1, 0, PI * 2, 2), mat, c), ring = (a, c = '#8b9192') => P([[a, 1], [a + 0.0006, 1.012], [a + 0.0034, 1.012], [a + 0.004, 1]], c, 'metal');
  P([[0, 0.001], [0.0015, 0.2], [0.008, 0.43], [0.022, 0.66], [0.044, 0.85], [0.07, 0.96], [0.095, 1]], '#3a3f42'); ring(0.095); P([[0.099, 1], [0.3, 1]], '#c9cdcb'); P([[0.125, 1.004], [0.135, 1.004]], '#b7812c'); P([[0.262, 1.004], [0.27, 1.004]], '#8f2f22'); ring(0.3); P([[0.304, 1], [0.56, 1]], '#bfc4c2'); ring(0.56); P([[0.564, 1], [0.79, 1]], '#c9cdcb'); ring(0.79); P([[0.794, 1], [0.86, 0.985], [0.91, 0.9], [0.95, 0.78]], '#aab0af'); P([[0.95, 0.8], [0.952, 0.86], [0.998, 0.86], [1, 0.74], [0.985, 0.7], [0.96, 0.001]], '#3c3a37', 'metal');
  for (const a of [0, PI]) k.add(wing(0.46, 0.32, 1.12, 0.045, 0.06, { n: 14 }), 'paint', '#a9afae', Math.cos(a) * r * 0.9, 0, -0.12, [0, 0, a]); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.add(wing(0.42, 0.26, 0.34, 0.035, 0.14, { n: 12 }), 'paint', '#9aa1a0', Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, L * 0.5 - 0.66, [0, 0, a]); }
  k.add(new THREE.BoxGeometry(0.2, 0.15, 0.62), 'paint', '#b4bab8', 0, -r - 0.045, 0.95); k.add(new THREE.BoxGeometry(0.15, 0.1, 0.03), 'void', '#050606', 0, -r - 0.05, 0.63); for (const z of [-1.55, -0.55, 0.42]) k.add(new THREE.BoxGeometry(0.1, 0.006, 0.2), 'metal', '#80878a', 0, r + 0.002, z); k.add(new THREE.BoxGeometry(0.006, 0.05, 0.7), 'paint', '#4a5154', r, 0.02, -0.62); k.add(new THREE.BoxGeometry(0.006, 0.05, 0.7), 'paint', '#4a5154', -r, 0.02, -0.62);
  const g = k.build(), f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.4, 14, 1, true).rotateX(PI / 2).translate(0, 0, L / 2 + 1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(f); g.userData.flame = f; return g;
}
export function buildCrate() { // inflatable supply raft
  const k = new Kit(0.05), c = '#c2541c'; for (const s of [-1, 1]) k.add(new THREE.CapsuleGeometry(0.48, 3.6, 8, 18), 'cloth', c, s * 1.45, 0.1, 0, [PI / 2, 0, 0]); for (const s of [-1, 1]) k.add(new THREE.CapsuleGeometry(0.46, 2.2, 8, 18), 'cloth', c, 0, 0.1, s * 2.1, [0, 0, PI / 2]); k.box('cloth', '#23282a', 2.6, 0.12, 4, 0, -0.05, 0);
  for (const [x, z, w, h, d, t] of [[-0.55, -0.7, 1.05, 0.7, 1.5, '#4b5440'], [0.6, -0.5, 1.0, 0.9, 1.1, '#34393b'], [0.1, 0.95, 1.9, 0.6, 1.0, '#4b5440']]) { k.box('paint', t, w, h, d, x, h / 2 + 0.03, z); for (const q of [-0.3, 0.3]) k.box('metal', '#9ea3a3', 0.05, h + 0.02, d + 0.02, x + q * w, h / 2 + 0.03, z); } k.rod('metal', '#c4c8c8', 0.03, [1.2, 0.3, 1.6], [1.2, 3.8, 1.6], 8); k.box('cloth', '#d8dbd6', 0.9, 0.55, 0.02, 0.74, 3.4, 1.6); k.box('cloth', '#1f6d3a', 0.5, 0.14, 0.03, 0.74, 3.4, 1.6); k.box('cloth', '#1f6d3a', 0.14, 0.4, 0.03, 0.74, 3.4, 1.6); k.ball('glow', '#fff3c0', 0.09, 1.2, 3.9, 1.6, null, 10); return k.build();
}

// ---------- crew ----------
/** A round life raft with a tent roof and two sailors who wave at you. */
export function buildRaft(seed = 0) {
  const k = new Kit(0.05), c = '#d2541a'; for (const [y, r] of [[0.16, 1.62], [0.5, 1.56]]) k.add(new THREE.TorusGeometry(r, 0.21, 14, 40).rotateX(PI / 2), 'cloth', c, 0, y, 0); k.cyl('cloth', '#23282a', 1.5, 1.5, 0.1, 0, 0.12, 0, null, 32);
  k.add(new THREE.SphereGeometry(1.58, 28, 12, PI * 0.875, PI * 1.25, 0, PI / 2), 'cloth', '#e0691f', 0, 0.58, 0, null, [1, 0.92, 1]); k.add(new THREE.SphereGeometry(1.55, 28, 12, PI * 0.875, PI * 1.25, 0, PI / 2).scale(-1, 0.92, 1), 'cloth', '#a8481a', 0, 0.58, 0); for (const a of [PI * 0.875, PI * 2.125]) k.add(new THREE.TorusGeometry(1.57, 0.06, 8, 20, PI / 2).rotateY(PI + a), 'cloth', '#b9431a', 0, 0.58, 0, null, [1, 0.94, 1]);
  for (let i = 0; i < 10; i++) { const a = i * PI / 5; k.box('cloth', '#e6e3d6', 0.34, 0.1, 0.02, Math.cos(a) * 1.768, 0.5, -Math.sin(a) * 1.768, [0, a + PI / 2, 0]); } k.ball('glow', '#fff3c0', 0.07, 0, 2.1, 0, null, 10); const g = k.build(); g.userData.men = [];
  for (const [x, z, r] of [[-0.45, 0.8, 0.3], [0.5, 0.72, -0.25]]) { const m = buildCrew('.', (seed + g.userData.men.length * 2 + 1) % 6); m.tag.visible = false; m.group.position.set(x, 0.16, z); m.group.rotation.y = PI + r; g.add(m.group); g.userData.men.push(m); } return g;
}
/** A big arrow that hangs over the next thing to learn. */
export function buildPointer() { const s = new THREE.Shape(); for (const [i, [x, y]] of [[0, 0], [0.16, 0.19], [0.06, 0.19], [0.06, 0.4], [-0.06, 0.4], [-0.06, 0.19], [-0.16, 0.19]].entries()) i ? s.lineTo(x, y) : s.moveTo(x, y); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, opacity: 0.92, depthTest: false, fog: false, toneMapped: false })); m.renderOrder = 20; m.visible = false; return m; }
export function nameTag(text, color) {
  // a sewn-on uniform name tape: woven cloth in the sailor's colour, stitched round the edge
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '700 46px "Barlow Condensed"'; g.letterSpacing = '4px'; const label = text.toUpperCase(), w = Math.min(490, g.measureText(label).width + 58), x = 256 - w / 2, q = new THREE.Color(color), dark = q.r * 0.3 + q.g * 0.6 + q.b * 0.1 > 0.3, ink = dark ? '#1a1c1e' : '#f6f3e8';
  g.beginPath(); for (let i = 0; i <= w; i += 5) g.lineTo(x + i, 15 + (i / 5 % 2) * 2.5); for (let i = 0; i <= 66; i += 5) g.lineTo(x + w - (i / 5 % 2) * 2.5, 15 + i); for (let i = w; i >= 0; i -= 5) g.lineTo(x + i, 81 - (i / 5 % 2 > 1 ? 2.5 : 0)); for (let i = 66; i >= 0; i -= 5) g.lineTo(x + (i / 5 % 2) * 2.5, 15 + i); g.closePath(); g.fillStyle = color; g.fill(); g.save(); g.clip();
  for (let Y = 14; Y < 84; Y += 3) for (let X = x; X < x + w; X += 6) { g.fillStyle = (Y / 3 + X / 6) % 2 < 1 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.07)'; g.fillRect(X, Y, 4, 2); } g.restore(); g.strokeStyle = ink; g.globalAlpha = 0.75; g.lineWidth = 2.5; g.setLineDash([9, 5]); g.strokeRect(x + 7.5, 22.5, w - 15, 51); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(label, 258, 50, 440);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false, toneMapped: false })); s.scale.set(0.95, 0.178, 1); s.position.y = 1.98; return s;
}
export { buildCrew, animateCrew, PEOPLE, CREWC as CREW } from './people.js';
export { sign, materials, toCreasedNormals };
