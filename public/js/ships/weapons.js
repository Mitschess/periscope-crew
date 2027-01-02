// Torpedoes, countermeasures. Nose toward -Z, centred on the origin.
import * as THREE from 'three';
import { PI, TAU, revolve, wing, Yard } from './parts.js';

/** Heavyweight torpedo after the Mk 48: rubber nose, green body in joined sections, dark afterbody, ducted propulsor. */
/** kind 0: runs on a wire, green with a yellow ring. kind 1: finds its own way, dark red with a white ring and a flat listening nose. */
export function torpedoKit(k, x = 0, y = 0, z = 0, len = 4.2, r = 0.2, kind = 0) {
  const body = kind ? '#6e2f25' : '#33493a', mark = kind ? '#d9dcd6' : '#c9a62c';
  const P = (list, mat, c, seg = 28) => k.add(revolve(list.map(([a, b]) => [a * len - len / 2, b * r]), seg, 0.8, 0, TAU, 2), mat, c, x, y, z), ring = (a, c = '#aeb3b2', w = 0.006) => P([[a, 1.0], [a + w * 0.15, 1.014], [a + w * 0.85, 1.014], [a + w, 1.0]], 'metal', c);
  P([[0, 0.001], [0.0005, 0.42], [0.004, 0.56], [0.012, 0.7], [0.026, 0.84], [0.044, 0.945], [0.066, 1]], 'paint', '#17191b'); P([[0.066, 1], [0.118, 1]], 'paint', '#1d2022'); ring(0.118); P([[0.124, 1], [0.34, 1]], 'paint', body); P([[0.15, 1.004], [0.172, 1.004]], 'paint', mark); ring(0.34); P([[0.346, 1], [0.69, 1]], 'paint', body); ring(0.69); P([[0.696, 1], [0.79, 1]], 'paint', '#2a2e30'); ring(0.79, '#8d9292', 0.004); P([[0.794, 1], [0.845, 0.965], [0.89, 0.83], [0.93, 0.62], [0.956, 0.5]], 'paint', '#26292b');
  P([[0.935, 0.78], [0.937, 0.86], [0.945, 0.905], [0.97, 0.9], [0.996, 0.82], [0.998, 0.79], [0.97, 0.82], [0.935, 0.78]], 'metal', '#83796a'); P([[0.95, 0.5], [0.985, 0.34], [1, 0.16], [1.0005, 0.001]], 'metal', '#8b6f45', 18);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.add(wing(len * 0.055, len * 0.034, r * 0.62, r * 0.07, len * 0.018, { n: 10 }), 'metal', '#6f7476', x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, z + len * 0.388, [0, 0, a]); k.add(wing(len * 0.02, len * 0.02, r * 0.36, r * 0.06, 0, { n: 6, tip: false }), 'metal', '#77706a', x + Math.cos(a + PI / 4) * r * 0.5, y + Math.sin(a + PI / 4) * r * 0.5, z + len * 0.445, [0, 0, a + PI / 4]); }
  for (const [a, n] of [[0.121, 12], [0.343, 12], [0.693, 12]]) for (let i = 0; i < n; i++) { const q = i / n * TAU; k.add(new THREE.BoxGeometry(r * 0.05, r * 0.03, r * 0.05), 'metal', '#5f6566', x + Math.sin(q) * r * 1.014, y + Math.cos(q) * r * 1.014, z + (a - 0.5) * len, [0, 0, -q]); }
  k.add(new THREE.CylinderGeometry(r * 0.15, r * 0.15, r * 0.02, 14), 'metal', '#7c8284', x, y + r * 0.998, z - len * 0.06); k.add(new THREE.CylinderGeometry(r * 0.1, r * 0.1, r * 0.02, 12), 'metal', '#7c8284', x, y + r * 0.998, z + len * 0.12); k.add(new THREE.BoxGeometry(r * 0.5, 0.004, len * 0.03), 'paint', '#cdb83a', x, y + r, z - len * 0.13); k.add(new THREE.BoxGeometry(r * 0.16, r * 0.09, len * 0.2), 'paint', '#26292b', x, y - r * 1.0, z + len * 0.2); // guidance wire fairing
  return k;
}
export const buildTorpedo = (kind = 0) => torpedoKit(new Yard(), 0, 0, 0, 6.2, 0.3, kind).build();

/** Lightweight torpedo as dropped by helicopters and fired from a destroyer's triple tubes. */
export function buildEnemyTorpedo() {
  const k = new Yard(), L = 3.2, r = 0.19, P = (list, mat, c, seg = 26) => k.add(revolve(list.map(([a, b]) => [a * L - L / 2, b * r]), seg, 0.8, 0, TAU, 2), mat, c);
  P([[0, 0.001], [0.001, 0.5], [0.008, 0.68], [0.03, 0.87], [0.06, 0.97], [0.085, 1]], 'paint', '#1a1c1e'); P([[0.085, 1], [0.36, 1]], 'paint', '#c8ccc9'); for (const a of [0.085, 0.36, 0.64]) P([[a, 1], [a + 0.002, 1.02], [a + 0.012, 1.02], [a + 0.014, 1]], 'metal', '#8f9596'); P([[0.37, 1], [0.64, 1]], 'paint', '#a8452a'); P([[0.65, 1], [0.84, 1], [0.9, 0.86], [0.955, 0.55], [0.985, 0.34], [1, 0.12], [1.0005, 0.001]], 'paint', '#9fa5a4');
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; k.add(wing(0.34, 0.2, r * 0.95, 0.03, 0.12, { n: 10 }), 'metal', '#6d7375', Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, L * 0.345, [0, 0, a]); } for (const [z, s, n] of [[0.445, 1, 5], [0.475, -1, 5]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + s * 0.3; k.add(wing(0.07, 0.09, r * 0.62, 0.012, 0, { n: 8 }).rotateX(0.7 * s), 'metal', '#a98a4c', Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, L * z, [0, 0, a]); }
  k.add(new THREE.BoxGeometry(0.06, 0.03, 0.5), 'metal', '#70777a', 0, r, 0); return k.build();
}
/** Noise maker ejected from the signal launcher. Long axis along Z like everything else; it hangs upright in the water, so turn it on its end when it floats. */
export function buildDecoy() {
  const k = new Yard(), L = 1.15, r = 0.085, P = (list, mat, c, seg = 24) => k.add(revolve(list.map(([a, b]) => [a * L - L / 2, b * r]), seg, 0.5, 0, TAU, 2), mat, c);
  P([[0, 0.001], [0.001, 0.72], [0.012, 0.9], [0.03, 1], [0.06, 1]], 'metal', '#9aa09f'); P([[0.06, 1], [0.3, 1]], 'paint', '#3c5142'); P([[0.3, 1.0], [0.303, 1.03], [0.335, 1.03], [0.338, 1]], 'paint', '#d2b530'); P([[0.338, 1], [0.56, 1]], 'paint', '#3c5142'); for (let i = 0; i < 4; i++) P([[0.56 + i * 0.055, 0.86], [0.565 + i * 0.055, 1], [0.6 + i * 0.055, 1], [0.605 + i * 0.055, 0.86]], 'metal', '#b3a078'); P([[0.56, 0.86], [0.78, 0.86]], 'paint', '#141617'); P([[0.78, 0.9], [0.785, 1], [0.965, 1], [0.985, 0.9], [0.99, 0.5], [0.9905, 0.001]], 'paint', '#d8dbd6');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const a = i / 8 * TAU + j * 0.39; k.add(new THREE.CylinderGeometry(0.011, 0.011, 0.004, 8), 'void', '#050505', Math.sin(a) * r, Math.cos(a) * r, L * (0.32 + j * 0.05), [0, 0, -a]); } k.add(new THREE.TorusGeometry(0.03, 0.006, 5, 14), 'metal', '#c9cdcc', 0, 0, L * 0.515, [0, PI / 2, 0]);
  // two little propellers at the foot, one against the other: they hold it at its depth, and make the noise
  const body = new THREE.Group(), props = []; body.add(k.build()); for (const [z, s] of [[-0.56, 1], [-0.64, -1]]) { const p = new Yard(); p.add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 14).rotateX(PI / 2), 'metal', '#8f7a45'); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; p.add(wing(0.16, 0.085, 0.085, 0.014, 0.01, { n: 8 }).rotateX(0.62 * s), 'metal', '#c0a05a', Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0, [0, 0, a]); } const m = p.build(); m.position.z = z; body.add(m); props.push(m); }
  const rod = new Yard(); rod.add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10).rotateX(PI / 2), 'metal', '#6d7375', 0, 0, -0.6); body.add(rod.build()); body.scale.setScalar(2.4); const g = new THREE.Group(); g.add(body); let t = Math.random() * 9, up = 0;
  /** v: how much power is left, 0..1. It comes out lying flat, stands up, turns about its own axis and sways. */
  g.userData.run = (dt, v) => { t += dt * v; up = Math.min(1, up + dt / 2.2); const e = up * up * (3 - 2 * up), w = 0.1 * e; body.rotation.order = 'YXZ'; body.rotation.set(-PI / 2 * e + Math.sin(t * 0.9) * w, Math.cos(t * 0.7) * w, t * 2.6); props[0].rotation.z = t * 24; props[1].rotation.z = -t * 29; }; return g;
}
