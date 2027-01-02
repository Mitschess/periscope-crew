// The home harbour in 3D: quay, crane, lorry, stores, shed, tugs and the people who work there. Built in the boat's own frame, so 0,0,0 is where the boat lies.
import * as THREE from 'three';
import { hull, topAt, halfAt } from '/shared/boats.js';
import { Kit, sign, surface, fbm, noise, materials } from './kit.js';
import { buildTorpedo, torpedoKit, buildCrew, animateCrew } from './models.js';
import { PORT, SUB_REST, FLOOR_Y, DECK_Y, lerp, wrap } from '/shared/world.js';
import { QUAY_Y as Q, HATCH, HOLD, GANGWAY, LOCAL, OFF, fromPort, toPort, craneAt, footing, wayY } from '/shared/harbour.js';
import { FENDERS } from '/shared/swim.js';
import { buildLorry, container, pallet, dressShed, dressQuay, shorePower } from './quay.js';
import { Docks } from './docks.js';
import { soldier } from './uniform.js';
import { Officer } from './officer.js';
import { QUAY_LADDERS, QUAY_RUNG } from '/shared/ladders.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), PI = Math.PI, SEA = -(SUB_REST + FLOOR_Y), GREY = '#8f8f88', STEEL = '#596166', { CRANE, LEVERS, STACK, LORRY, SHED } = LOCAL, YEL = '#b98a35', DARK = '#23282a', WHITE = '#c9cbc4';

function concrete() {
  const M = materials(); if (M.concrete) return;
  const t = surface(512, 3, (u, v) => { const a = fbm(u, v, 6, 6, 31), b = noise(u * 60, v * 60, 60, 4), c = fbm(u, v, 3, 3, 77); return [0.5 + a * 0.16 + b * 0.05, 0.62 + a * 0.3 + c * 0.22 - b * 0.08, 0.9 - c * 0.12]; });
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (t[k]) { t[k].wrapS = t[k].wrapT = THREE.RepeatWrapping; t[k].repeat.set(0.16, 0.16); t[k].anisotropy = 8; }
  M.pane = new THREE.MeshStandardMaterial({ color: '#0d161b', roughness: 0.22, metalness: 0, envMapIntensity: 0.55 });
  M.concrete = new THREE.MeshStandardMaterial({ ...t, vertexColors: true, metalness: 0 });
}
const box = (k, c, x0, x1, y0, y1, z0, z1, m = 'paint') => k.box(m, c, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/** Square lattice girder between two points on one axis */
function truss(k, c, a, b, w, n, r = 0.07) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), s = d.clone().cross(up).multiplyScalar(w / 2), u = up.clone().multiplyScalar(w / 2), P = (t, i, j) => A.clone().lerp(B, t).addScaledVector(s, i).addScaledVector(u, j).toArray(), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const q of C) k.rod('paint', c, r, P(0, ...q), P(1, ...q), 8);
  for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) { const p = C[e], q = C[(e + 1) % 4]; k.rod('paint', c, r * 0.55, P(i / n, ...(i % 2 ? p : q)), P((i + 1) / n, ...(i % 2 ? q : p)), 5); if (i) k.rod('paint', c, r * 0.5, P(i / n, ...p), P(i / n, ...q), 5); }
}
function board(text, w, h, o = {}) { const t = sign(text, { w: 1024, h: Math.round(1024 * h / w), font: `700 ${Math.round(620 * h / w)}px "Barlow Condensed"`, ...o }), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 })); return m; }

/** One load from the stack: what it is shows in its shape. */
export function buildStore(kind) {
  const k = new Kit(0.02), band = (c, x, w = 0.05) => k.box('metal', c, w, 0.56, 0.58, x, 0.27, 0);
  if (kind === 'food') { k.box('paint', '#8b6f47', 0.78, 0.5, 0.54, 0, 0.26, 0); for (const y of [0.1, 0.27, 0.44]) for (const z of [-0.275, 0.275]) k.box('paint', '#a5885a', 0.8, 0.13, 0.02, 0, y, z); for (const x of [-0.36, 0.36]) k.box('paint', '#75592f', 0.06, 0.54, 0.6, x, 0.27, 0); for (let i = 0; i < 5; i++) k.ball('cloth', ['#7d8f3c', '#a5452c', '#c29a3b'][i % 3], 0.085, -0.26 + i * 0.13, 0.53, (i % 2 - 0.5) * 0.2, [1, 0.8, 1], 12); }
  else if (kind === 'cm') { k.box('paint', '#5d6b70', 0.8, 0.5, 0.54, 0, 0.26, 0); band('#33393b', -0.27); band('#33393b', 0.27); for (const x of [-0.27, 0.27]) k.box('metal', '#a9adab', 0.07, 0.07, 0.03, x, 0.4, 0.3); k.pipe('rod', '#1d2022', 0.014, [[-0.41, 0.3, -0.1], [-0.46, 0.3, -0.1], [-0.46, 0.3, 0.1], [-0.41, 0.3, 0.1]], 8); k.pipe('rod', '#1d2022', 0.014, [[0.41, 0.3, -0.1], [0.46, 0.3, -0.1], [0.46, 0.3, 0.1], [0.41, 0.3, 0.1]], 8); }
  else { k.box('paint', '#7c3a22', 0.76, 0.46, 0.5, 0, 0.24, 0); k.box('paint', '#8a4429', 0.8, 0.06, 0.54, 0, 0.47, 0); k.pipe('metal', '#9da2a4', 0.016, [[-0.2, 0.5, 0], [-0.2, 0.6, 0], [0.2, 0.6, 0], [0.2, 0.5, 0]], 8); for (const x of [-0.25, 0.25]) k.box('metal', '#b5b9b6', 0.06, 0.1, 0.03, x, 0.42, 0.27); }
  const g = k.build(), text = { food: 'GALLEY', cm: 'DECOYS', parts: 'SPARES' }[kind], m = board(text, 0.42, 0.13, { bg: kind === 'food' ? '#8b6f47' : '#d8d6ca', fg: kind === 'food' ? '#2c2115' : '#23282a', border: false }); m.position.set(0, 0.24, kind === 'missile' ? 0.256 : 0.29); g.add(m); return g;
}

function buildQuay() {
  const k = new Kit(0.05), f = new Kit(0.02), x0 = 6.25;
  box(k, GREY, x0, 46, -9, Q, -46, 62, 'concrete'); box(k, '#a3a29a', x0 - 0.06, x0 + 0.7, Q - 0.5, Q + 0.012, -46.05, 62.05, 'concrete');
  for (let z = -46; z < 62; z += 9) box(f, '#5c5c57', x0 + 0.7, 46, Q, Q + 0.006, z - 0.02, z + 0.02); for (const x of [15, 24.8]) box(f, '#5c5c57', x - 0.02, x + 0.02, Q, Q + 0.006, -46, 62);   // joints
  box(f, '#b3a04e', x0 + 0.78, x0 + 0.92, Q, Q + 0.01, -46, GANGWAY.z0 - 0.3); box(f, '#b3a04e', x0 + 0.78, x0 + 0.92, Q, Q + 0.01, GANGWAY.z1 + 0.3, 62);
  for (let z = -42; z < 62; z += 6.5) { k.box('paint', '#191b1c', 0.34, 2.6, 0.5, x0 - 0.16, Q - 2, z); k.box('metal', '#4c5254', 0.1, 2.8, 0.7, x0 - 0.02, Q - 2, z); }   // rubber on the wall
  for (const z of [-36, 0.5, 36]) { f.cyl('paint', '#2c3032', 0.34, 0.4, 0.06, 8, Q + 0.03, z, null, 24); f.cyl('paint', '#2c3032', 0.17, 0.22, 0.5, 8, Q + 0.3, z, null, 22); f.add(new THREE.SphereGeometry(0.27, 22, 12), 'paint', '#33383a', 8.03, Q + 0.58, z, null, [1.1, 0.55, 1]); for (let i = 0; i < 6; i++) f.cyl('metal', '#6e7476', 0.025, 0.025, 0.05, 8 + Math.cos(i * PI / 3) * 0.32, Q + 0.07, z + Math.sin(i * PI / 3) * 0.32, null, 6); }
  for (const z of QUAY_LADDERS) { const L = QUAY_RUNG, x = L.x - OFF; for (const s of [-0.24, 0.24]) { f.pipe('paint', '#d8ab2c', 0.028, [[x, L.y0 - 0.3, z + s], [x, Q + 0.95, z + s], [x + 0.85, Q + 0.95, z + s], [x + 0.85, Q, z + s]], 10); f.cyl('metal', '#6e7476', 0.07, 0.07, 0.02, x + 0.85, Q + 0.01, z + s, null, 16); for (const y of [0.5, 1.9, 3.3]) f.box('paint', '#b98a22', 0.2, 0.05, 0.05, x0 - 0.08, Q - y, z + s); } for (let i = 0; i < L.n; i++) f.rod('paint', '#d8ab2c', 0.02, [x, L.y0 + i * L.s, z - 0.24], [x, L.y0 + i * L.s, z + 0.24], 8); box(f, '#d8ab2c', x0 + 0.06, x0 + 0.66, Q + 0.012, Q + 0.018, z - 0.55, z - 0.45); box(f, '#d8ab2c', x0 + 0.06, x0 + 0.66, Q + 0.012, Q + 0.018, z + 0.45, z + 0.55); }   // ladders to the water
  for (const z of [-41, 52]) { k.box('concrete', '#7f7f78', 1, 0.5, 1, 15, Q + 0.25, z); k.cyl('metal', '#7b8284', 0.1, 0.17, 11, 15, Q + 6, z, null, 14); k.box('metal', '#454b4e', 0.3, 0.2, 2.4, 15, Q + 11.5, z); for (const q of [-0.9, -0.3, 0.3, 0.9]) { k.box('paint', DARK, 0.5, 0.34, 0.42, 14.8, Q + 11.4, z + q, [0, 0, 0.6]); f.box('glow', '#fff0cf', 0.03, 0.26, 0.34, 14.58, Q + 11.26, z + q, [0, 0, 0.6]); } }
  // cable reel, empty pallets, drums and sea containers
  for (const s of [-1, 1]) { f.cyl('wood', '#8a6f48', 0.85, 0.85, 0.07, 23.5 + s * 0.48, Q + 0.85, 29.3, [0, 0, PI / 2], 34); f.cyl('metal', '#4a5053', 0.14, 0.14, 0.02, 23.5 + s * 0.52, Q + 0.85, 29.3, [0, 0, PI / 2], 16); for (let i = 0; i < 6; i++) f.cyl('metal', '#6e7476', 0.02, 0.02, 0.02, 23.5 + s * 0.52, Q + 0.85 + Math.cos(i * PI / 3) * 0.55, 29.3 + Math.sin(i * PI / 3) * 0.55, [0, 0, PI / 2], 8); } for (let i = 0; i < 9; i++) for (const r of [0.62]) f.add(new THREE.TorusGeometry(r + (i % 2) * 0.012, 0.055, 7, 34).rotateY(PI / 2), 'paint', '#1a1c1d', 23.5 - 0.4 + i * 0.1, Q + 0.85, 29.3);
  for (let j = 0; j < 7; j++) pallet(f, 23.3 + Math.sin(j * 3) * 0.03, Q + j * 0.146, 39.3, 0.03 * Math.sin(j * 5)); for (let j = 0; j < 4; j++) pallet(f, 22.9, Q + j * 0.146, -21.2, 0.2 + 0.03 * Math.sin(j * 5));
  for (const [z, c, y, x] of [[43, '#41606b', 0, 20], [46.2, '#7a3b26', 0, 20.2], [44.5, '#8b8f8c', 2.6, 20.1], [50.5, '#4d6a52', 0, 20.4], [38, '#a5672a', 0, 29.5], [41, '#41606b', 0, 29.5], [39.5, '#7a3b26', 2.6, 29.6], [38, '#55625a', 0, 36.2]]) container(k, f, x, Q + y, z, c);
  dressQuay(k, f);
  return [k, f];
}
function buildShed(k, f) {
  const [x0, x1, z0, z1] = SHED, H = 8.5, wall = '#7e8a88', roof = '#565d5d', mid = (x0 + x1) / 2, doors = [[-21, -11], [4, 14]], top = 5.6;
  let z = z0; for (const [a, b] of [...doors, [z1, z1]]) { if (a === 4) front(z, a, 0, H, (y0, y1, za, zb) => box(k, wall, x0, x0 + 0.25, y0, y1, za, zb)); else box(k, wall, x0, x0 + 0.25, Q, Q + H, z, a); if (b > a) { box(k, wall, x0, x0 + 0.25, Q + top, Q + H, a, b); for (const e of [a, b]) box(k, '#c2a24c', x0 - 0.06, x0 + 0.3, Q, Q + top + 0.1, e - 0.09, e + 0.09); box(k, '#4c5555', x0 - 0.16, x0 - 0.04, Q + top, Q + top + 0.25, a - 5.3, b + 0.4); box(k, '#5f6f70', x0 - 0.14, x0 - 0.05, Q + 0.08, Q + top, a - 5.1, a - 0.15);  } z = b; }
  for (const e of [z0, z1]) { const s = new THREE.Shape(); s.moveTo(x0, 0); s.lineTo(x1, 0); s.lineTo(x1, H); s.lineTo(mid, H + 3); s.lineTo(x0, H); s.closePath(); k.add(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }), 'paint', wall, 0, Q, e === z0 ? e : e - 0.25); } box(k, wall, x1 - 0.25, x1, Q, Q + H, z0, z1);
  const L = Math.hypot(mid - x0, 3) + 0.7, a = Math.atan2(3, mid - x0); for (const s of [-1, 1]) { k.box('paint', roof, L, 0.16, z1 - z0 + 1.2, mid + s * (mid - x0 + 0.5) / 2, Q + H + 1.45, (z0 + z1) / 2, [0, 0, -s * a]); for (let q = z0; q < z1; q += 1.1) f.box('paint', '#4b5252', L, 0.06, 0.07, mid + s * (mid - x0 + 0.5) / 2, Q + H + 1.55, q, [0, 0, -s * a]); }
  box(k, '#6f706b', x0, x1, Q, Q + 0.03, z0, z1, 'concrete'); for (const [u, v] of doors) { const m = (u + v) / 2; f.box('glow', '#f4d9a2', 0.3, 0.06, 2.4, mid - 4, Q + 7.6, m); f.box('glow', '#f4d9a2', 0.3, 0.06, 2.4, mid + 3, Q + 7.6, m); if (u < 0) { for (let i = 0; i < 3; i++) k.cyl('paint', '#33493a', 0.27, 0.27, 6, 30.5, Q + 0.55 + i * 0.68, v - 0.15, [0, 0, PI / 2], 24); for (let i = 0; i < 4; i++) k.box('metal', '#6c7476', 0.08, 2.4, 0.08, 28 + i * 1.7, Q + 1.2, v + 0.25); } }
  for (const q of [-25, -5, 21]) { f.pipe('metal', '#3d4446', 0.035, [[x0, Q + 7, q], [x0 - 0.9, Q + 7.2, q], [x0 - 0.9, Q + 6.9, q]], 8); f.cyl('paint', '#39524f', 0.1, 0.34, 0.2, x0 - 0.9, Q + 6.8, q, null, 22); f.ball('glow', '#ffe3ae', 0.13, x0 - 0.9, Q + 6.68, q); }
  for (let i = 0; i < 5; i++) { f.box('pane', '#fff', 0.06, 1.1, 1.7, x0 - 0.065, Q + 6.9, 17.5 + i * 2.6); f.box('paint', '#aeb2aa', 0.1, 0.08, 1.9, x0 - 0.04, Q + 6.3, 17.5 + i * 2.6); }
}
function buildCraneBase(k, f) {
  const { x, z } = CRANE; box(k, '#85857e', x - 1.6, x + 1.6, Q, Q + 0.5, z - 1.6, z + 1.6, 'concrete'); truss(k, YEL, [x, Q + 0.4, z], [x, Q + 9.4, z], 1.5, 7, 0.09); k.cyl('metal', '#41484b', 1.15, 1.15, 0.5, x, Q + 9.6, z, null, 40); for (let i = 0; i < 26; i++) f.rod('metal', '#9ba09f', 0.018, [x - 0.2, Q + 0.6 + i * 0.34, z - 0.62], [x + 0.2, Q + 0.6 + i * 0.34, z - 0.62], 6); for (const s of [-0.2, 0.2]) f.rod('metal', '#9ba09f', 0.022, [x + s, Q + 0.5, z - 0.62], [x + s, Q + 9.5, z - 0.62], 6);
  const L = LEVERS; k.box('paint', '#4f5a5c', 0.5, 0.85, 0.7, L.x, Q + 0.43, L.z); k.box('paint', '#39423f', 0.56, 0.06, 0.76, L.x, Q + 0.9, L.z, [0, 0, 0.18]); for (const q of [-0.17, 0.17]) { f.rod('metal', '#b5b9b6', 0.014, [L.x - 0.05, Q + 0.92, L.z + q], [L.x - 0.1, Q + 1.16, L.z + q], 8); f.ball('paint', '#1a1c1d', 0.035, L.x - 0.1, Q + 1.18, L.z + q); } f.cyl('glow', '#c23a22', 0.025, 0.025, 0.02, L.x + 0.1, Q + 0.96, L.z - 0.26); f.cyl('glow', '#3aa05a', 0.025, 0.025, 0.02, L.x + 0.1, Q + 0.96, L.z + 0.26); f.pipe('paint', '#17191a', 0.03, [[L.x + 0.2, Q + 0.1, L.z - 0.2], [L.x + 0.9, Q + 0.04, L.z - 0.6], [x - 1.5, Q + 0.04, z + 1.5]], 8);
}
/** The turning part: jib toward +Z, trolley and hook are separate */
function buildJib() {
  const k = new Kit(0.03), f = new Kit(0.01), top = Q + CRANE.y - 3.2, g = new THREE.Group(); k.cyl('paint', '#5a6265', 1.0, 1.1, 0.5, 0, top - 2, 0, null, 36); truss(k, YEL, [0, top - 1.8, 0], [0, top + 3.6, 0], 1.3, 5, 0.08); truss(k, YEL, [0, top, 0.6], [0, top, 16.5], 1.0, 14, 0.065); truss(k, YEL, [0, top, -0.6], [0, top, -6.2], 1.0, 5, 0.065);
  for (const x of [-0.5, 0.5]) { k.rod('metal', '#33393b', 0.035, [x * 0.9, top + 3.6, 0], [x, top + 0.5, 12.5], 6); k.rod('metal', '#33393b', 0.035, [x * 0.9, top + 3.6, 0], [x, top + 0.5, -5.8], 6); } k.box('concrete', '#85857e', 1.5, 1.9, 1.3, 0, top - 0.5, -5.9); k.box('paint', '#5a6265', 1.0, 0.8, 1.4, 0, top + 0.9, -3.6); k.cyl('metal', '#2e3336', 0.3, 0.3, 0.9, 0, top + 0.9, -2.4, [0, 0, PI / 2], 24);
  k.box('paint', WHITE, 1.15, 1.6, 1.3, 1.35, top - 1.0, 0.5); for (const [w, x, z, r] of [[1.0, 1.35, 1.16, 0], [1.1, 1.935, 0.5, PI / 2]]) f.box('pane', '#fff', w, 0.85, 0.03, x, top - 0.75, z, [0, r, 0]); f.ball('glow', '#d0432a', 0.1, 0, top + 3.75, 0); const text = board('SWL 4 T', 1.6, 0.42, { bg: '#b98a35', fg: '#23282a', border: false }); for (const s of [-1, 1]) { const m = text.clone(); m.position.set(s * 0.6, top, 4); m.rotation.y = s * PI / 2; g.add(m); }
  g.add(k.build(), f.build({ cast: false })); g.userData.top = top; return g;
}
/** The lorry that brings the torpedoes */
function torpedoLorry() { const g = buildLorry('#4c5a46', 'PC 11 82'), load = []; g.position.set(LORRY.x, Q, LORRY.z); for (let i = 0; i < 4; i++) { const t = buildTorpedo(i % 2); t.position.set([0, -0.74, 0.74, 0][i], i === 3 ? 2.08 : 1.58, 1.4); t.visible = false; g.add(t); load.push(t); } g.userData.load = load; return g; }
function buildGangway() {
  const k = new Kit(0.02), z = (GANGWAY.z0 + GANGWAY.z1) / 2, x0 = GANGWAY.x0, a = [x0 + 0.05, wayY(x0) - 0.04], b = [6.6 + OFF, Q + 0.08], n = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (u, h, q) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + h, z + q]; k.box('plate', '#7d8587', L, 0.06, 1.1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, [0, 0, n]);
  for (const s of [-0.56, 0.56]) { k.box('metal', '#9aa09f', L, 0.16, 0.06, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z + s, [0, 0, n]); for (const h of [0.55, 1.05]) k.rod('metal', '#b9bdba', 0.022, P(0.02, h, s), P(0.98, h, s), 8); for (let i = 0; i < 6; i++) k.rod('metal', '#b9bdba', 0.02, P(0.02 + i * 0.192, 0, s), P(0.02 + i * 0.192, 1.05, s), 8); } for (let i = 1; i < 11; i++) k.box('metal', '#5c6365', 0.04, 0.03, 1.0, ...P(i / 11, 0.045, 0), [0, 0, n]);
  for (const s of [-0.4, 0.4]) k.cyl('paint', '#17191a', 0.1, 0.1, 0.08, 6.6 + OFF, Q + 0.1, z + s, [PI / 2, 0, 0], 18); return k.build();
}
/** Mooring lines sag between bollard and cleat */
function buildLines() {
  const k = new Kit(0), X = 8 + OFF, at = (z, x = hull.walk - 0.45) => [x, topAt(x, z) - FLOOR_Y + 0.08, z], [m0, m1] = hull.moor ?? (hull.half > 6 ? [-38, 28] : [-18.6, 24.4]), M = [m0, -10.2, 2.3, m1]; for (const [a, b] of [[[X, Q + 0.45, -36], at(M[0], hull.half > 6 ? 4 : 0.9)], [[X, Q + 0.45, 0.5], at(M[1])], [[X, Q + 0.45, 0.5], at(M[2])], [[X, Q + 0.45, 36], at(M[3], hull.half > 6 ? 3.2 : 1)]]) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), E = A.clone().lerp(B, 1.88 / (X - b[0])).setY(Q + 0.06), M = E.clone().lerp(B, 0.5); M.y -= 0.25 + E.distanceTo(B) * 0.035; for (const c of [new THREE.LineCurve3(A, E), new THREE.QuadraticBezierCurve3(E, M, B)]) k.add(new THREE.TubeGeometry(c, 20, 0.045, 7), 'cloth', '#b9ad8c'); for (const [p, r] of [[A, 0.25], [B, 0.07]]) for (const q of [0, 0.07]) k.add(new THREE.TorusGeometry(r, 0.04, 6, 20).rotateX(PI / 2), 'cloth', '#b9ad8c', p.x + (r > 0.1 ? 0 : 0), p.y - 0.05 + q, p.z); } return k.build();
}
/** Pontoons between a slim boat and the wall, with a rubber fender at the side of the boat. A wide one only gets thin fenders. */
function buildPads() {
  const k = new Kit(0.04), wall = 6.05 + OFF, wl = (z) => halfAt(SEA + FLOOR_Y, z); if (hull.half > 6) { for (const z of [-44, -28, -9, 8, 24, 42]) { const x = wl(Math.min(z, 30)), r = clamp((wall - x) / 2, 0.3, 0.6), c = wall - r; k.add(new THREE.CapsuleGeometry(r, 2.2, 8, 22).rotateX(PI / 2), 'paint', '#1b1d1e', c, SEA + 0.2, z); for (const d of [-0.8, 0, 0.8]) k.add(new THREE.TorusGeometry(r + 0.01, 0.06, 6, 26), 'paint', '#0f1011', c, SEA + 0.2, z + d); } return k.build(); }
  for (const z of FENDERS) {
    const h = Math.max(wl(z - 1.6), wl(z + 1.6)), r = 0.42, x0 = h + r * 2 - 0.03, w = wall - x0, c = (wall + x0) / 2, y = SEA + 0.12; k.box('paint', '#4a5153', w, 1.25, 4.0, c, y, z); k.box('plate', '#6e7572', w - 0.16, 0.05, 3.84, c, y + 0.64, z); for (const q of [-1, 1]) { k.box('paint', '#b98a22', w, 0.12, 0.07, c, y + 0.6, z + q * 2.0); k.box('wood', '#5d4a31', w, 0.3, 0.12, c, y + 0.2, z + q * 2.05); for (const e of [x0 + 0.35, wall - 0.35]) { k.cyl('paint', '#23282a', 0.09, 0.11, 0.34, e, y + 0.82, z + q * 1.6, null, 16); k.cyl('paint', '#23282a', 0.14, 0.14, 0.05, e, y + 1.0, z + q * 1.6, null, 16); k.pipe('cloth', '#b9ad8c', 0.03, [[e, y + 0.85, z + q * 1.6], [Math.min(wall - 0.05, e + 0.9), y + 1.05, z + q * 1.75], [wall + 0.02, y + 1.6, z + q * 1.9]], 10); } }
    k.add(new THREE.CapsuleGeometry(r, 3.2, 8, 22).rotateX(PI / 2), 'paint', '#1b1d1e', h + r - 0.02, y + 0.1, z); for (const d of [-1.3, -0.45, 0.45, 1.3]) k.add(new THREE.TorusGeometry(r + 0.01, 0.05, 6, 24), 'paint', '#0f1011', h + r - 0.02, y + 0.1, z + d); for (const q of [-0.9, 0.9]) k.pipe('metal', '#7b8284', 0.02, [[h + r, y + 0.5, z + q], [x0 + 0.05, y + 0.72, z + q]], 8);
  } return k.build();
}
// the way of the dock hands from the pallet to the round hatch, in the frame of the quay
let WALK, LEN, SUM; function pave() { const x = GANGWAY.x0 + 0.3, z = HOLD.z; WALK = [[STACK.x - 2.1, STACK.z], [7.3, 11.5], [7.1, 7.2], [x - OFF, 7.2], ...(z > 12 ? [[3.2 - OFF, z - 2]] : []), [1.1 - OFF, z - 0.7]]; LEN = WALK.slice(1).map((p, i) => Math.hypot(p[0] - WALK[i][0], p[1] - WALK[i][1])); SUM = LEN.reduce((a, b) => a + b); }
const along = (u) => { let d = clamp(u) * SUM, i = 0; while (i < LEN.length - 1 && d > LEN[i]) d -= LEN[i++]; const t = d / LEN[i]; return [lerp(WALK[i][0], WALK[i + 1][0], t), lerp(WALK[i][1], WALK[i + 1][1], t)]; };

import { buildBarracks, front } from './barracks.js';
import { buildTug } from './tug.js';
import { MissileCrane } from './mast.js';
import { PUSH, REST, steer } from '/shared/tugs.js';
export class HarbourView {
  constructor(world, inside) {
    concrete(); const g = this.group = new THREE.Group(); this.place(); g.visible = false; world.add(g);
    const [k, f] = buildQuay(); this.side = new THREE.Group(); this.side.position.x = -OFF; g.add(this.side); buildShed(k, f); dressShed(k, f); buildCraneBase(k, f); g.add(k.build()); this.fine = new THREE.Group(); this.fine.add(f.build({ cast: false })); g.add(this.fine);
    this.jib = buildJib(); this.jib.position.set(CRANE.x, 0, CRANE.z); g.add(this.jib);
    { const t = new Kit(0.02); t.box('paint', '#3e4547', 1.3, 0.3, 0.9, 0, 0, 0); for (const x of [-0.5, 0.5]) for (const z of [-0.3, 0.3]) t.cyl('metal', '#8b9192', 0.1, 0.1, 0.08, x, 0.2, z, [0, 0, PI / 2], 14); this.trolley = t.build(); this.jib.add(this.trolley); }
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).translate(0, -0.5, 0), materials().rod); g.add(this.rope);
    { const h = new Kit(0.01); h.box('paint', YEL, 0.3, 0.45, 0.24, 0, 0.9, 0); h.cyl('metal', '#3e4547', 0.14, 0.14, 0.26, 0, 0.95, 0, [0, 0, PI / 2], 20); h.add(new THREE.TorusGeometry(0.1, 0.03, 8, 20, PI * 1.5), 'metal', '#6c7476', 0, 0.58, 0); this.hook = h.build(); g.add(this.hook); }
    { const s = new Kit(0.005); for (const q of [-1.1, 1.1]) { s.add(new THREE.TorusGeometry(0.325, 0.03, 6, 26), 'cloth', '#b5632a', 0, 0, q); } this.slings = s.build(); this.load = new THREE.Group(); this.cargo = [buildTorpedo(0), buildTorpedo(1)]; this.load.add(...this.cargo, this.slings); g.add(this.load); this.legs = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5).translate(0, 0.5, 0), materials().rod); g.add(m); return m; }); }
    this.barracks = buildBarracks(); g.add(this.barracks); this.docks = new Docks(g); this.mast = new MissileCrane(g); this.lorry = torpedoLorry(); g.add(this.lorry); this.berth();
    { const p = new Kit(0.02); for (let i = 0; i < 9; i++) p.box('paint', i % 2 ? '#8d744d' : '#9a8159', 2.6, 0.03, 0.28, STACK.x, Q + 0.13, STACK.z - 1.35 + i * 0.335); for (const x of [-1.1, 0, 1.1]) p.box('paint', '#7b643f', 0.12, 0.11, 3, STACK.x + x, Q + 0.06, STACK.z); g.add(p.build()); } this.stack = new THREE.Group(); g.add(this.stack); this.key = '';
    const name = board('PERISCOPE CREW  ·  NORTH PIER', 13, 1.1, { bg: '#2b3b3d', fg: '#e3e2d6', border: false }); name.position.set(SHED[0] - 0.1, Q + 7.2, 9); name.rotation.y = -PI / 2; g.add(name); for (const [i, z] of [[1, -16], [2, 9]]) { const n = board(String(i), 1.5, 1.5, { bg: '#7e8a88', fg: '#e3e2d6', font: '700 900px "Barlow Condensed"', border: false }); n.position.set(SHED[0] - 0.1, Q + 6.9, z - (i === 2 ? 11 : 9)); n.rotation.y = -PI / 2; if (i === 1) g.add(n); }
    this.tugs = ['HILDE', 'BRUNO'].map((n, i) => { const t = buildTug(n); t.userData.at = REST[i].slice(); t.rotation.order = 'YXZ'; this.side.add(t, t.userData.line); t.userData.men = [[0.62, -4.75, 0.25, 4], [-0.35, -1.3, 0, 1]].map(([x, z, yaw, c], n) => { const m = buildCrew('.', (c + i) % 6, { suit: '#33424c', trim: '#c8571f', flap: '#c8571f', line: '#e6e2b8', shirt: '#4b5356', scarf: '#c8571f' }); m.tag.visible = false; m.group.position.set(x, n ? 3.3 : 1.55, z); m.group.rotation.y = yaw; t.add(m.group); return m; }); return t; });
    this.turn = 0; this.was = 0; this.hire();
    this.c = 0; this.lid = 0; if (inside) this.buildBelow(inside);
  }
  /** The four who handle lines and cargo, in the clothes of their navy */
  hire() {
    if (this.crewOf === PORT.side) return; this.crewOf = PORT.side; for (const m of this.men ?? []) m.group.removeFromParent(); this.officer?.group.removeFromParent(); const g = this.group; this.officer = new Officer(PORT.side); this.officer.group.position.set(LOCAL.OFFICER.x, Q, LOCAL.OFFICER.z); this.officer.yaw = PI / 2; g.add(this.officer.group); this.men = [[1, '#c8641f'], [3, '#c8641f'], [5, '#d8b02c'], [2, '#d8b02c']].map(([i, c], n) => { const m = soldier(PORT.side, 'deck', i, c); m.at = [[8.6, 14.5], [8.4, 17.2], [LEVERS.x - 0.95, LEVERS.z], [7.6, -7.5]][n].slice(); m.yaw = [1.5, 1.2, -1.57, 1.57][n]; g.add(m.group); return m; });
    this.men.slice(0, 2).forEach((m) => { m.boxes = {}; for (const q of ['food', 'cm', 'parts']) { const b = buildStore(q); b.position.set(0, 0.86, -0.5); b.visible = false; m.group.add(b); m.boxes[q] = b; } });
  }
  /** Each navy has its own harbour: the same berth on another coast */
  place() { if (this.at === PORT.id) return; this.at = PORT.id; const o = fromPort(OFF, 0); this.group.position.set(o.x, SUB_REST + FLOOR_Y, o.z); this.group.rotation.y = -PORT.h; }
  /** What lies between the quay and the boat depends on how wide she is: pontoons, gangway, lines and the power cable */
  berth() {
    if (this.kind === hull.k) return; this.kind = hull.k; for (const m of [this.way, this.lines, this.power, this.pads]) { m?.removeFromParent(); m?.traverse((q) => q.geometry?.dispose()); } this.way = buildGangway(); this.lines = buildLines(); this.power = shorePower(); this.pads = buildPads(); this.side.add(this.way, this.lines, this.power, this.pads); pave();
  }
  /** The loading hatch seen from the torpedo room: a frame and a lid that are always there, daylight behind the lid, a ladder that slides down when it is open, and the torpedo that comes through */
  buildBelow(inside) {
    const g = this.below = new THREE.Group(), k = new Kit(0.01), y = 2.5, w = HATCH.x1 - 0.14, z0 = -13.72, z1 = -12.2, m = (z0 + z1) / 2; for (const s of [-1, 1]) k.box('paint', '#8f958e', 0.07, 0.16, z1 - z0 + 0.14, s * (w + 0.03), y, m); for (const z of [z0 - 0.03, z1 + 0.03]) k.box('paint', '#8f958e', w * 2 + 0.12, 0.16, 0.07, 0, y, z); const q = new Kit(0.004); for (const s of [-1, 1]) q.rod('metal', '#b9bebe', 0.018, [w + 0.12, 0, z1 - 0.3 + s * 0.2], [w - 0.02, y, z1 - 0.3 + s * 0.2], 10); for (let i = 1; i < 8; i++) q.rod('metal', '#b9bebe', 0.015, [w + 0.12 - i * 0.0175, i * 0.31, z1 - 0.5], [w + 0.12 - i * 0.0175, i * 0.31, z1 - 0.1], 8); g.add(k.build({ room: true })); this.steps = q.build({ room: true }); this.steps.userData.k = 1; this.steps.visible = false; g.add(this.steps);
    // the lid from below: ribs, a hand wheel with its rods, four dogs. Its hinge is on the port side, and seen from below an opening lid only gets narrower
    { const d = new Kit(0.004), L = w * 2, n = z1 - z0; d.box('paint', '#9aa099', L, 0.03, n, w, 0, 0); for (const z of [-0.5, 0, 0.5]) d.box('paint', '#8f958e', L - 0.08, 0.035, 0.05, w, -0.03, z); for (const x of [0.1, L - 0.1]) d.box('paint', '#8f958e', 0.045, 0.035, n - 0.1, x, -0.03, 0); d.cyl('metal', '#8a9092', 0.035, 0.035, 0.07, w, -0.06, 0.25, null, 20); d.add(new THREE.TorusGeometry(0.13, 0.012, 10, 40).rotateX(PI / 2), 'paint', '#b3261a', w, -0.1, 0.25); for (let i = 0; i < 3; i++) d.add(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 8).rotateZ(PI / 2).rotateY(i * PI / 3), 'paint', '#b3261a', w, -0.1, 0.25); for (const s of [-1, 1]) { d.rod('metal', '#a4aaaa', 0.011, [w, -0.055, 0.25 + s * 0.04], [w, -0.055, s * (n / 2 - 0.05)], 8); d.box('metal', '#a4aaaa', 0.09, 0.03, 0.06, w, -0.055, s * (n / 2 - 0.05)); }
      this.flap = d.build({ room: true }); this.flap.position.set(-w, y - 0.005, m); g.add(this.flap); }
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, z1 - z0).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#b8cbd6' })); this.sky.position.set(0, y + 0.02, m); g.add(this.sky); this.drop = new THREE.Group(); this.down = [0, 1].map((n) => torpedoKit(new Kit(0.004), 0, 0, 0, 4.5, 0.2, n).build({ room: true })); this.drop.add(...this.down); g.add(this.drop); this.drop.visible = this.sky.visible = false; inside.add(g);
  }
  /** Is the ladder under the loading hatch down on the floor? */
  get ladder() { return this.lid > 0.9 && this.steps?.userData.k < 0.05; }
  /** p: what the server says about the harbour. eye: the camera in the world. env: for the height of the sea. */
  update(dt, t, p, s, eye, env, sub, outside) {
    this.place(); this.berth(); this.hire(); const k = p?.k ?? 'sea', moored = k === 'moored', g = this.group, far = Math.hypot(eye.x - PORT.x, eye.z - PORT.z); this.lid += clamp((p?.hatch ?? 0) - this.lid, -dt, dt); sub.lid?.userData.open(this.lid);
    let d = (p?.crane ?? 0) - this.c; if (d < -0.5) d += 1; if (Math.abs(d) > 0.3) this.c = p.crane; else this.c = (this.c + d * Math.min(1, dt * 8) + 1) % 1; const C0 = craneAt(this.c), C = { ...C0, x: C0.x - OFF }, busy = moored && (p.need > 0 || p.crane > 0), on = busy && C.full;
    { const R = s?.sub?.rack, n = p?.haul ? p.haul[0] : R && R[0] > R[1] ? 1 : 0; for (const l of [this.cargo, this.down]) l?.forEach((m, i) => { m.visible = i === n; }); }
    if (this.below) { const open = this.lid > 0.02, a = this.lid * this.lid * (3 - 2 * this.lid) * PI / 2; this.flap.visible = this.lid < 0.99; this.flap.scale.x = Math.max(0.01, Math.cos(a)); this.sky.visible = open; if (!open) { this.drop.visible = this.steps.visible = false; this.steps.userData.k = 1; } else { this.sky.material.color.copy(env.skyTint ?? _sky).multiplyScalar(0.25 + 0.9 * this.lid); const dy = Q + C.y + 0.7; this.drop.visible = on && C.y < 0.6 && !(p.haul?.[2] < 3); const u = this.steps.userData, up = !moored || !p.open || this.lid < 0.9 || (on && p.crane > 0.46) || p.haul?.[2] < 3.5 ? 1 : 0, was = u.k; u.k += clamp(up - u.k, -dt * 0.7, dt * 1.1); const e = u.k * u.k * (3 - 2 * u.k) * 2.5; this.steps.position.set(-0.056 * e, e, 0); this.steps.visible = u.k < 1; if (was > 0 && !u.k) this.landed = true; this.drop.position.set(C0.x, dy, -12.96 + (dy - 2.5) * 0.715); this.drop.rotation.x = -C.tip; } }
    g.visible = outside && far < 2200; if (!g.visible) return; this.fine.visible = far < 420; this.barracks.visible = far < 420; this.barracks.userData.update(hull.k, far < 90);
    const top = this.jib.userData.top - 0.75; this.jib.rotation.y = C.a; this.trolley.position.set(0, top, C.r); const y = Q + C.y, hy = y + 1.15; this.rope.position.set(C.x, top, C.z); this.rope.scale.y = Math.max(0.1, top - hy - 0.95); this.hook.position.set(C.x, hy, C.z); this.load.visible = on; this.load.position.set(C.x, y, C.z); this.load.rotation.x = -C.tip; this.legs.forEach((m, i) => { m.visible = on; if (!on) return; const q = i ? 1.1 : -1.1, a = _a.set(C.x, y + Math.sin(C.tip) * q + 0.3, C.z + Math.cos(C.tip) * q), b = _b.set(C.x, hy + 0.5, C.z); m.position.copy(a); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(_u, b.sub(a).normalize()); });
    const left = Math.max(0, (p?.need ?? 4) - (on ? 1 : 0)); this.lorry.userData.load.forEach((m, i) => { m.visible = i < left && !(i === 0 && on && C.y < 2.2); });
    this.way.visible = this.power.visible = moored; this.lines.visible = moored || (k === 'off' && p.t < 1.2) || (k === 'lines' && p.t > 5.5);
    const all = moored ? p.boxes : ['food', 'cm', 'parts'], run = moored && all.length > 0 && p.carry > 0, key = (run ? all.slice(1) : all).join(); if (key !== this.key) { this.key = key; this.stack.clear(); key.split(',').filter(Boolean).forEach((b, i) => { const m = buildStore(b); m.position.set(STACK.x + [-0.55, 0.55, -0.5, 0.5][i % 4], Q + 0.15 + (i > 3 ? 0.55 : 0), STACK.z + (i % 4 < 2 ? -0.5 : 0.55)); m.rotation.y = -PI / 2 + [0.06, -0.1, 0.12, -0.04][i % 4]; this.stack.add(m); }); }
    this.eye = eye; if (far < 400) this.docks.update(dt, t, s, _a.set(eye.x - PORT.x, 0, eye.z - PORT.z).applyAxisAngle(_u, PORT.h).add(_o), far); if (far < 260) this.people(dt, p, s, run, C, on);
    this.mast.update(dt, p, s, sub, eye, far); this.pull(dt, t, p, s, env, k, moored, far);
  }
  /** Tugs wait at the other side of the basin, push her in with their soft noses and pull her out on a line. Whatever they do, they stay clear of her hull. */
  pull(dt, t, p, s, env, k, moored, far) {
    const [lx, lz] = toPort(s.sub.x, s.sub.z), c = Math.cos(PORT.h), n = Math.sin(PORT.h), h = wrap(s.sub.h - PORT.h), C = Math.cos(h), N = Math.sin(h), d = Math.hypot(lx, lz), up = s.sub.depth < 1.5, out = k === 'out', work = up && ((k === 'in' && d < 190) || (out && d < 60) || k === 'off' || (moored && p.t < 6));
    this.tugs.forEach((m, i) => {
      const u = m.userData, q = u.at; u.go = steer(u, i, { x: lx, z: lz, h, up }, work, out ? 2.2 : 0, dt);
      const w = env.height(PORT.x + q[0] * c - q[1] * n, PORT.z + q[0] * n + q[1] * c, t), still = (u.still = clamp((u.still ?? 0) + (u.on ? dt : -dt))); m.position.set(q[0], SEA + w * (0.6 - 0.35 * still), q[1]); m.rotation.set(Math.sin(t * 0.9 + i) * 0.012 * (1 - still * 0.8), -q[2], Math.sin(t * 0.8 + i * 2) * 0.02 * (1 - still * 0.6)); u.scan.rotation.y = -t * 2.2;
      const L = u.line; L.visible = u.on && (out || k === 'off'); if (L.visible) { m.updateMatrix(); const A = _a.set(0, 2.1, -5.6).applyMatrix4(m.matrix), ax = -Math.min(hull.walk, 1.9), az = PUSH()[i] + (i ? -2.5 : 2.5), B = _b.set(lx + ax * C - az * N, topAt(ax, az) - FLOOR_Y + 0.12, lz + ax * N + az * C); L.position.copy(A); L.scale.y = A.distanceTo(B); L.quaternion.setFromUnitVectors(_u, B.sub(A).normalize()); }
      if (far < 260) u.men.forEach((a, j) => animateCrew(a, dt, { mv: 0, station: !!j, pitch: 0 }));
    });
  }
  /** A swimmer cannot go through the hull of a tug. Tugs in motion push him aside. */
  keepOff(x, z) {
    for (const t of this.tugs) { const [a, b, h] = t.userData.at, dx = x - a, dz = z - b, c = Math.cos(h), n = Math.sin(h), u = dx * c + dz * n, v = -dx * n + dz * c, q = Math.hypot(u / 3.1, v / 8.8); if (q < 1 && q > 0.01) { const U = u / q, V = v / q; x = a + U * c - V * n; z = b + U * n + V * c; } } return [x, z];
  }
  people(dt, p, s, run, C, on) {
    { const o = this.officer, near = s.players.filter((q) => q.deck).map((q) => ({ x: q.x - OFF, z: q.z })).sort((a, b) => Math.hypot(a.x - o.group.position.x, a.z - o.group.position.z) - Math.hypot(b.x - o.group.position.x, b.z - o.group.position.z))[0]; o.update(dt, p?.file, near, PI / 2); }
    if (p && p.carry < this.was - 0.3) this.turn ^= 1; this.was = p?.carry ?? 0; const held = s.players.some((q) => q.deck && Math.hypot(q.x - OFF - LEVERS.x, q.z - LEVERS.z) < 2);
    this.men.forEach((m, i) => { let to, face, box = null; if (i < 2) { const a = i === this.turn, tie = p?.k === 'lines' || p?.hand && Math.hypot(s.sub.x - PORT.x, s.sub.z - PORT.z) < 60; if (tie) { to = [7.6, [-8.5, 9.5][i]]; face = 1.57; } else if (run) { to = along(a ? p.carry : 1 - p.carry); if (a) box = p.boxes[0]; } else { to = [[8.6, 14.5], [8.4, 17.2]][i]; face = [1.5, 1.2][i]; } } else if (i === 2) { to = held ? [LEVERS.x + 1.3, LEVERS.z + 2.2] : [LEVERS.x - 0.95, LEVERS.z]; face = held ? -2.3 : -1.57; } else { to = [7.6, -9.5]; face = on ? Math.atan2(-(C.x - 7.6), -(C.z + 9.5)) : 1.57; }
      const dx = to[0] - m.at[0], dz = to[1] - m.at[1], d = Math.hypot(dx, dz), v = Math.min(d, dt * (d > 3 ? 5 : 2.4)); if (d > 0.001) { m.at[0] += dx / d * v; m.at[1] += dz / d * v; } const go = v / Math.max(dt, 1e-3), yaw = go > 0.25 ? Math.atan2(-dx, -dz) : face ?? m.yaw; m.yaw += wrap(yaw - m.yaw) * Math.min(1, dt * 7); m.group.position.set(m.at[0], footing(m.at[0] + OFF, m.at[1], true, 0, 0) ?? Q, m.at[1]); m.group.rotation.y = m.yaw; _a.copy(m.group.position).setY(Q + 1.5); this.group.localToWorld(_a); m.group.visible = _a.distanceTo(this.eye) > 0.95; if (m.boxes) for (const [q, b] of Object.entries(m.boxes)) b.visible = q === box;
      animateCrew(m, dt, { mv: Math.min(1.4, go / 1.7), carry: !!box, box: true, station: i === 2 && !held, work: i < 2 && p?.k === 'lines', pitch: i > 1 && on ? 0.25 : 0 }); if (i === 3 && on) { const q = m.arms[1]; q.rotation.x = 2.6 + Math.sin(m.t * 1.6) * 0.16; q.rotation.z = 0.25; q.elbow.rotation.x = 0.35; } });
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _o = new THREE.Vector3(-OFF, 0, 0), _sky = new THREE.Color('#b8cbd6');
