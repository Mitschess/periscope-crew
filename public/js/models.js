// Everything outside the rooms: the boat and ships live in ./ships/, here are the small props and the sewn name tapes. All shapes are built in code.
import * as THREE from 'three';
import { Kit, sign, materials, toCreasedNormals } from './kit.js';
import { revolve, wing } from './ships/parts.js';
import { buildCrew } from './people.js';
export { buildSub } from './ships/sub.js';
export { buildShip, readyShips } from './ships/index.js';
export { torpedoKit, buildTorpedo, buildEnemyTorpedo, buildDecoy } from './ships/weapons.js';

const PI = Math.PI;

// ---------- weapons and supplies ----------
export const buildCharge = () => new Kit(0.03).cyl('paint', '#4e5558', 0.42, 0.42, 1.5, 0, 0, 0, [0, 0, 1.2], 24).cyl('metal', '#9da2a2', 0.435, 0.435, 0.08, -0.35, 0.136, 0, [0, 0, 1.2], 24).cyl('paint', '#a33a24', 0.43, 0.43, 0.12, 0.42, -0.163, 0, [0, 0, 1.2], 24).build();
export function buildMissile() {
  const k = new Kit(), L = 5.2, r = 0.23; k.add(revolve([[-L / 2, 0.001], [-L / 2 + 0.05, r * 0.35], [-L / 2 + 0.35, r * 0.85], [-L / 2 + 0.7, r], [L / 2 - 0.3, r], [L / 2, r * 0.8], [L / 2, 0.001]], 24, 1, 0, PI * 2, 2), 'paint', '#cfd3d2'); k.add(revolve([[-0.6, r * 1.01], [-0.5, r * 1.01]], 24, 1), 'paint', '#b7812c');
  for (const [z, s, c] of [[0.1, 0.62, 0.8], [L / 2 - 0.35, 0.34, 0.35]]) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.add(wing(c, c * 0.5, s, 0.02, c * 0.4), 'paint', '#a9aeae', Math.cos(a) * r, Math.sin(a) * r, z, [0, 0, a]); }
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
