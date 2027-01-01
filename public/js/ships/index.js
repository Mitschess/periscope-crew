// Every surface ship. Each kind is modelled once and then shared, so a new ship on the horizon costs almost nothing.
import * as THREE from 'three';
import { near2far } from './parts.js';
import { destroyer } from './destroyer.js';
import { cargo, tanker } from './merchant.js';

const KIND = { cargo: [cargo, 4], tanker: [tanker, 3], destroyer: [destroyer, 1] }, FINE = { cargo: 420, tanker: 420, destroyer: 420 }, store = new Map(), painted = new Map();
const twin = (o) => { const c = new (o.isMesh ? THREE.Mesh : THREE.Group)(...(o.isMesh ? [o.geometry, o.material] : [])); c.name = o.name; c.position.copy(o.position); c.rotation.copy(o.rotation); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; for (const q of o.children) c.add(twin(q)); return c; };
/** type: cargo, tanker or destroyer. userData: funnels [[x, y, z]], and for the destroyer gun, barrel, mounts (triple torpedo tubes, port and starboard). */
export function buildShip(type, seed = 0) {
  const [make, n] = KIND[type], v = ((seed % n) + n) % n, key = type + v; let s = store.get(key); if (!s) store.set(key, s = make(v)); const pk = type + s.paintKey(seed); let m = painted.get(pk); if (!m) painted.set(pk, m = s.marks(seed));
  const g = new THREE.Group(), fine = twin(s.fine); g.add(twin(s.base), twin(m), near2far(fine, FINE[type])); g.userData.funnels = s.funnels;
  for (const e of s.extra || []) { const c = twin(e); g.add(c); if (c.name === 'gun') { g.userData.gun = c; g.userData.barrel = c.getObjectByName('barrel'); } else (g.userData.mounts ??= []).push(c); }
  return g;
}
/** Model all kinds ahead of time, one per pause (about 0.2 s each, eight in all), so the first sighting does not stutter. Call it once while the menu is up. */
export async function readyShips() { for (const [t, [, n]] of Object.entries(KIND)) for (let i = 0; i < n; i++) { buildShip(t, i); await new Promise((r) => setTimeout(r, 60)); } }
