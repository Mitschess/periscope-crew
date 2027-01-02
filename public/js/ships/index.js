// Every ship and enemy submarine. Each class is modelled once, when it is first needed, and then shared.
import * as THREE from 'three';
import { CLASS, CLASSES, FIRST, classOf } from '/shared/ships.js';
import { near2far } from './parts.js';
import { destroyer } from './destroyer.js';
import { cargo, tanker } from './merchant.js';
import { bulk, roro, coaster, lng } from './merchant2.js';
import { enemySub } from './subs.js';
import * as War from './warships.js';

// maker and how many different ones there are
const KIND = { container: [cargo, 4], oiler: [tanker, 3], burke: [destroyer, 1], bulk: [bulk, 3], roro: [roro, 2], coaster: [coaster, 3], lng: [lng, 2], ...Object.fromEntries(['zumwalt', 'tico', 'perry', 'udaloy', 'sovremenny', 'slava', 'kirov', 'gorshkov', 'krivak', 'stereg', 'tarantul'].map((k) => [k, [War[k], 1]])), ...Object.fromEntries(CLASSES.filter((c) => c.type === 'hunter').map((c) => [c.k, [() => enemySub(c.k), 1]])) };
const store = new Map(), painted = new Map(), mod = (a, n) => ((a % n) + n) % n;
const twin = (o) => { const c = new (o.isMesh ? THREE.Mesh : THREE.Group)(...(o.isMesh ? [o.geometry, o.material] : [])); c.name = o.name; c.position.copy(o.position); c.rotation.copy(o.rotation); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; for (const q of o.children) c.add(twin(q)); return c; };
const model = (k, seed) => { const [make, n] = KIND[k], v = mod(seed, n), key = k + v; let s = store.get(key); if (!s) store.set(key, s = make(v)); s.key = key; return s; };
function fill(g, k, seed) {
  const s = model(k, seed), pk = k + s.paintKey(seed); let m = painted.get(pk); if (!m) painted.set(pk, m = s.marks(seed));
  const fine = twin(s.fine); g.add(twin(s.base), twin(m), near2far(fine, 420)); g.userData.funnels = s.funnels; g.userData.key = s.key; g.userData.paint = pk;
  for (const e of s.extra || []) { const c = twin(e); g.add(c); if (c.name === 'gun') { g.userData.gun = c; g.userData.barrel = c.getObjectByName('barrel'); } else if (c.name.startsWith('tubes')) (g.userData.mounts ??= []).push(c); }
  return g;
}
/** k: a class from shared/ships.js, or one of the four types. userData: funnels [[x, y, z]], gun, barrel, mounts (torpedo tubes, port and starboard). */
export const buildShip = (k, seed = 0) => fill(new THREE.Group(), CLASS[k] ? k : FIRST[k], seed);
// A ship far away may appear a moment later: modelling takes a few tenths of a second, so it is done one at a time.
const queue = []; let busy = false; const next = () => { const q = queue.shift(); if (!q) { busy = false; return; } if (!q.gone) fill(q.g, q.k, q.seed); setTimeout(next, 120); };
/** The ship of a snapshot entry, filled in soon */
export function shipFor(o) { const k = classOf(o).k, g = new THREE.Group(); g.userData.funnels = []; if (store.has(k + mod(o.id, KIND[k][1]))) return fill(g, k, o.id); queue.push({ g, k, seed: o.id }); if (!busy) { busy = true; setTimeout(next, 30); } return g; }
/** Let go of models that no ship in the scene uses any more */
export function tidyShips(scene) { const used = new Set(); for (const g of scene.children) { used.add(g.userData.key); used.add(g.userData.paint); } const drop = (o) => o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); for (const [k, s] of store) if (!used.has(k)) { for (const o of [s.base, s.fine, ...(s.extra || [])]) drop(o); store.delete(k); } for (const [k, m] of painted) if (!used.has(k)) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); painted.delete(k); } }
