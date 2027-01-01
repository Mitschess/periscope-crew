// The crew: six stylised sailors with big hands and strong faces. The shapes are made by tools/sculpt; this file puts them together and moves them.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { nameTag, torpedoKit } from './models.js';
import { eyeball, sculpt } from './sculpt.js';
const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const PEOPLE = [
  { kind: 'overall', suit: '#2f4ea8', trim: '#1d3691', shirt: '#77804f', glove: '#dba12c', cuff: '#c9571f', skin: '#dba582', hair: '#35231a', style: 'quiff', beard: ['moustache', 'soul'], stubble: 0.5, eye: '#4a86b8', jaw: 1, nose: 1.15, wide: 1 },
  { kind: 'sailor', suit: '#e9ecef', trim: '#22315e', line: '#f2f4f5', scarf: '#15181d', skin: '#cf9570', hair: '#7a3a1a', style: 'short', beard: ['moustache', 'full'], eye: '#5b7f54', jaw: 0.8, nose: 1.3, wide: 1.03, hat: 'cap' },
  { kind: 'overall', suit: '#b4472c', trim: '#8e3018', shirt: '#e6e0d2', glove: '#737a80', cuff: '#32383c', skin: '#b67a55', hair: '#1d1412', style: 'bun', eye: '#6a4327', jaw: 0.25, nose: 0.78, wide: 0.9, lady: 1, hat: 'band', band: '#2f9c94' },
  { kind: 'overall', suit: '#4a704b', trim: '#2f5533', shirt: '#dccfa8', glove: '#dba12c', cuff: '#8a5226', skin: '#85553a', hair: '#2b2725', style: 'none', beard: ['moustache', 'long'], eye: '#4f3320', jaw: 1, nose: 1.35, wide: 1.08, hat: 'beanie', band: '#d8702a' },
  { kind: 'sailor', suit: '#2b3d78', trim: '#e9ecef', line: '#2b3d78', scarf: '#8a5fd0', skin: '#e6b594', hair: '#9a5426', style: 'bob', eye: '#4b8f86', jaw: 0.2, nose: 0.72, wide: 0.89, lady: 1, hat: 'cap' },
  { kind: 'overall', suit: '#c48a30', trim: '#a0661a', shirt: '#2f3e5c', glove: '#3d6079', cuff: '#b23a26', skin: '#96623f', hair: '#1a1311', style: 'curly', beard: ['goatee'], stubble: 0.25, eye: '#5a3a22', jaw: 0.6, nose: 1.05, wide: 0.97, hat: 'goggles' },
];

/** Sculpted head, middle of the head at 0. The eyes are separate so that they can look around. */
export function sculptHead(P, i) {
  const g = sculpt('head' + i, { skin: P.skin, hair: P.hair, 'hair:brow': P.brow || P.hair, 'hair:beard': P.beardC || P.hair, 'hair:lash': '#1a1210', 'cloth:hat': P.band || '#e8ebee', 'cloth:band': P.band }), W = [1, 1.03, 0.97, 1.05, 0.97, 0.97][i], r = (P.lady ? 17.4 : 16.4) * 1.17e-3; g.userData.eyes = [];
  for (const s of [-1, 1]) { const e = eyeball(P.eye); e.scale.setScalar(r); e.position.set(s * 30.5 * W * 1.17e-3, 13 * 1.17e-3, -75.5 * 1.17e-3); g.add(e); g.userData.eyes.push(e); } return g;
}
// ---------- a whole sailor ----------
const part = (parent, x, y, z, ...models) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(...models); parent.add(p); return p; };
export function buildCrew(name, i, wear = null) {
  const P = { ...PEOPLE[i % 6], ...wear }, sailor = P.kind === 'sailor', K = P.kind, slim = P.lady ? 0.85 : P.wide, arm = P.lady ? 0.82 : 1, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const C = { cloth: P.suit, 'cloth:shirt': P.shirt, 'cloth:tee': '#eef0ee', 'cloth:flap': P.flap || P.trim, 'cloth:cuff': P.flap || P.trim, 'cloth:scarf': P.scarf, 'cloth:hips': P.suit, leather: P.glove || '#2b2523', 'leather:cuff': P.cuff, skin: P.skin, nail: P.nail, alt: P.line }, S = (n, s = 1, c = C) => sculpt(`${K}-${n}`, c, { mirror: s < 0 }), wide = (o, k = arm) => { o.scale.x *= k; o.scale.z *= k; return o; };
  body.scale.setScalar([1, 1, 0.95, 1.04, 0.96, 0.98][i % 6]);   // not everyone is the same height
  const torso = S('torso'); torso.scale.set(slim, 1, P.lady ? 0.94 : 1); body.add(torso);
  const head = new THREE.Group(); head.position.set(0, P.lady ? 1.405 : 1.415, 0.004); const skull = sculptHead(P, i % 6); skull.position.y = 0.186; head.add(skull); head.scale.setScalar(P.lady ? 1.06 : 1.1); body.add(head);
  const armOf = (s) => { const a = part(body, s * 0.205 * slim, 1.372, 0.012, wide(S('up', s))), rest = wide(S('fore', s)); a.elbow = part(a, s * 0.012, -0.28, 0, rest); a.rest = rest; a.fist = wide(S('grip', s)); a.fist.visible = false; a.elbow.add(a.fist); return a; };
  const legOf = (s) => { const a = part(body, s * 0.096 * slim, 0.88, 0.006, wide(S('thigh', s), P.lady ? 0.92 : 1)); a.knee = part(a, 0, -0.42, 0, wide(S('shin', s), P.lady ? 0.92 : 1)); return a; };
  const fig = { group: g, body, head, eyes: skull.userData.eyes, arms: [armOf(-1), armOf(1)], legs: [legOf(-1), legOf(1)], t: i * 1.7, tag: nameTag(name, CREWC[i % 6]) }; fig.tag.position.y = 2.1; g.add(fig.tag);
  const w = sculpt('wrenchFar'); w.position.set(-0.043 * arm, sailor ? -0.318 : -0.312, -0.2); w.rotation.set(-PI / 2, 0, 0); w.visible = false; fig.arms[1].elbow.add(w); fig.wrench = w;
  // a torpedo is moved on a loading trolley
  const c = torpedoKit(new Kit(0.01), 0, 0.72, -1.25, 2.5, 0.17); c.box('paint', '#b3862a', 0.34, 0.06, 1.5, 0, 0.5, -1.2); for (const z of [-1.75, -0.65]) for (const s of [-1, 1]) { c.rod('metal', '#6a7073', 0.02, [s * 0.14, 0.5, z], [s * 0.2, 0.1, z], 8); c.cyl('paint', '#17191a', 0.08, 0.08, 0.04, s * 0.2, 0.08, z, [0, 0, PI / 2], 16); } c.pipe('metal', '#9da2a4', 0.016, [[-0.2, 0.52, -0.5], [-0.29, 0.965, -0.43], [0.29, 0.965, -0.43], [0.2, 0.52, -0.5]], 8); const held = c.build(); held.visible = false; g.add(held); fig.held = held; return fig;
}
export const CREWC = ['#5b82ff', '#e6eaee', '#f0693f', '#62b866', '#a07be6', '#eda62f'];

/** mv: walk speed 0..2, station, carry, work, down, sit: booleans */
export function animateCrew(f, dt, s) {
  f.t += dt * (2.2 + s.mv * 3.2); const mv = Math.min(1, s.mv), ph = f.t * 1.7, sw = Math.sin(ph) * mv, k = Math.min(1, dt * 11), L = (o, a, v) => { o.rotation[a] += (v - o.rotation[a]) * k; }, w = Math.sin(f.t * 3);
  for (const [i, d] of [[0, 1], [1, -1]]) {
    if (s.sit) { L(f.legs[i], 'x', 1.42); L(f.legs[i], 'y', -d * 0.1); L(f.legs[i].knee, 'x', -1.5 + d * 0.06); } else { L(f.legs[i], 'y', 0); L(f.legs[i], 'z', (i ? 1 : -1) * 0.035); L(f.legs[i], 'x', sw * d * 0.55); L(f.legs[i].knee, 'x', -Math.max(0, Math.sin(ph + (d > 0 ? -1.2 : PI - 1.2))) * 0.85 * mv - 0.04); }
    const busy = s.station || s.work || s.carry || s.rest, a = s.rest ? 0.34 + Math.sin(f.t * 0.5 + i * 2) * 0.03 : s.sit ? 0.62 + Math.sin(f.t * 0.9 + i * 2) * 0.07 : s.carry ? 0.42 : s.work ? (i ? 1.05 + w * 0.22 : 0.85) : s.station ? 0.42 + Math.sin(f.t * 0.9 + i * 2) * 0.05 : -sw * d * 0.5 + 0.03, e = s.rest ? 1.02 + Math.sin(f.t * 0.7 + i) * 0.03 : s.sit ? 0.78 + Math.sin(f.t * 1.3 + i) * 0.08 : s.carry ? 0.72 : s.work ? (i ? 0.75 - w * 0.3 : 0.9) : s.station ? 1.15 + Math.sin(f.t * 1.3 + i) * 0.06 : 0.28 + mv * 0.45;
    const c = i && s.crank?.on > 0.3 ? s.crank : null;   // the right hand goes round with the valve
    if (c) { reachFor(f, f.arms[1], c, Math.min(1, dt * 14)); continue; }
    L(f.arms[i], 'x', a); L(f.arms[i].elbow, 'x', e); L(f.arms[i], 'z', (i ? 1 : -1) * (s.work && i ? 0.56 : busy ? 0.06 : 0.15)); L(f.arms[i], 'y', busy ? (i ? 1 : -1) * 0.18 : 0);
  }
  f.body.position.y = Math.abs(Math.sin(ph)) * 0.022 * mv - 0.008 * mv + Math.sin(f.t * 0.5) * 0.003; f.body.rotation.y = -sw * 0.07;
  f.body.rotation.x += ((s.down ? -1.5 : s.crank?.on > 0.3 ? -0.2 : s.mv > 0.1 ? -0.05 : 0) - f.body.rotation.x) * k; if (s.down) f.body.position.y = 0.2; f.drop = (f.drop || 0) + ((s.sit ? 1 : 0) - (f.drop || 0)) * k; f.body.position.y -= f.drop * 0.235; f.body.position.z = f.drop * 0.07; f.tag.position.y = 2.1 - f.drop * 0.235;
  f.head.rotation.x = clamp(s.pitch * 0.6, -0.5, 0.5); f.head.rotation.y += ((s.turn ?? 0) + busyLook(f.t) * (mv > 0.1 || s.turn ? 0.3 : 1) - f.head.rotation.y) * Math.min(1, dt * 4); f.held.visible = !!s.carry && !s.box; if (f.wrench) { f.wrench.visible = !!s.work; f.arms.forEach((h, i) => { h.fist.visible = s.carry || (i > 0 && (!!s.work || s.crank?.on > 0.3)); h.rest.visible = !h.fist.visible; h.fist.rotation.y = s.carry ? (i ? -1 : 1) * PI / 2 : 0; }); } for (const e of f.eyes) { e.rotation.y = Math.sin(f.t * 0.61) * 0.16 + Math.sin(f.t * 1.7) * 0.05; e.rotation.x = Math.sin(f.t * 0.43 + 1) * 0.05; }
}
/** Bends shoulder and elbow so that the fist is where the hand on the valve has to be. */
const _T = new THREE.Vector3(), _H = new THREE.Vector3(), _Q = new THREE.Quaternion(), UP = 0.28, FORE = 0.33;
function reachFor(f, arm, c, k) {
  const r = 0.1 + c.lift * 0.05; _T.set(c.x + Math.cos(c.a) * r, c.y + Math.sin(c.a) * r, c.z + 0.02 + c.lift * 0.06); f.body.updateWorldMatrix(true, false); f.body.worldToLocal(_T).sub(arm.position);
  const d = clamp(_T.length(), 0.2, UP + FORE - 0.004), b = PI - Math.acos(clamp((UP * UP + FORE * FORE - d * d) / (2 * UP * FORE), -1, 1)); _H.set(0, -UP - FORE * Math.cos(b), -FORE * Math.sin(b)).normalize();
  arm.quaternion.slerp(_Q.setFromUnitVectors(_H, _T.normalize()), k); arm.elbow.rotation.x += (b - arm.elbow.rotation.x) * k;
}
const busyLook = (t) => (Math.sin(t * 0.23) + Math.sin(t * 0.37 + 2)) * 0.16;
