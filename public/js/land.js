// The shore close by. The coasts are far too long to build at once: squares of detailed ground with trees and boulders
// are made when the camera comes near, a little at a time, and thrown away when it is far off.
import * as THREE from 'three';
import { BASE, baseAt } from '/shared/world.js';
import { shoreAt, coldAt, EDGE } from '/shared/coast.js';
import { rnd, noise } from './kit.js';

const SIZE = 300, SEG = 60, NEAR = 1000, DROP = 1500, TREES = 720, STONES = 160;
export class Land {
  /** o: { scene, ground, tint(x, y, z, ny), shape(x, z), tree: [geometry, material], stone: [geometry, material] } */
  constructor(o) { Object.assign(this, o); this.tiles = new Map(); this.queue = []; this.wait = 0; this.burnt = null; }
  key(i, j) { return i * 1000 + j; }
  /** Is there any coast in this square? */
  coast(x, z) { const s = shoreAt(x, z); return s > -250 && s < 400; }
  build(i, j) {
    const x0 = i * SIZE, z0 = j * SIZE, n = SEG + 1, h = SIZE / SEG, H = new Float32Array((n + 2) * (n + 2)), pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), c = new THREE.Color(), v = new THREE.Vector3();
    for (let b = -1; b <= n; b++) for (let a = -1; a <= n; a++) H[(b + 1) * (n + 2) + a + 1] = this.shape(x0 + a * h, z0 + b * h);
    const at = (a, b) => H[(b + 1) * (n + 2) + a + 1]; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = b * n + a, x = x0 + a * h, z = z0 + b * h, y = at(a, b); v.set(at(a - 1, b) - at(a + 1, b), 2 * h, at(a, b - 1) - at(a, b + 1)).normalize(); pos[q * 3] = x - x0; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z - z0; v.toArray(nor, q * 3); this.tint(x, y, z, v.y); this.tint.c.toArray(col, q * 3); uv[q * 2] = x / 17; uv[q * 2 + 1] = z / 17; }
    if (!this.index) { const I = []; for (let b = 0; b < SEG; b++) for (let a = 0; a < SEG; a++) { const q = b * n + a; I.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); } this.index = new THREE.BufferAttribute(new Uint16Array(I), 1); }
    const g = new THREE.BufferGeometry(); g.setIndex(this.index); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, s));
    const T = { x: x0 + SIZE / 2, z: z0 + SIZE / 2, group: new THREE.Group() }, m = new THREE.Mesh(g, this.ground); m.receiveShadow = true; T.group.position.set(x0, 0, z0); T.group.add(m); T.geo = g;
    const r = rnd(9 + Math.abs(i * 71 + j * 937)), trees = [], stones = [], height = (x, z) => { const a = Math.min(SEG - 0.001, (x - x0) / h), b = Math.min(SEG - 0.001, (z - z0) / h), p = a | 0, q = b | 0, u = a - p, w = b - q; return (at(p, q) * (1 - u) + at(p + 1, q) * u) * (1 - w) + (at(p, q + 1) * (1 - u) + at(p + 1, q + 1) * u) * w; };
    for (let k = 0; k < TREES; k++) { const x = x0 + r() * SIZE, z = z0 + r() * SIZE, y = height(x, z), q = baseAt(x, z); if (y > 4.5 && y < 75 - coldAt(x, z) * 90 && !(q && q[1] > -5 && q[1] < 160 && Math.abs(q[2] - BASE.mid) < 272) && noise(x / 26 + 900, z / 26 + 900, 4096, 9) > 0.47) trees.push([x - x0, y - 0.5, z - z0]); }
    for (let k = 0; k < STONES * 4 && stones.length < STONES; k++) { const x = x0 + r() * SIZE, z = z0 + r() * SIZE, y = height(x, z), q = baseAt(x, z); if (y > -5 && y < 7 && !(q && q[1] > -225 && q[1] < 165 && Math.abs(q[2] - BASE.mid) < 280)) stones.push([x - x0, y, z - z0]); }
    const o = new THREE.Object3D(), many = ([geo, mat], L, put) => { if (!L.length) return null; const q = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((s, k) => { o.position.set(...s); put(); o.updateMatrix(); q.setMatrixAt(k, o.matrix); }); q.computeBoundingSphere(); T.group.add(q); return q; };
    T.trees = many(this.tree, trees, () => { o.rotation.set(0, r() * 6, 0); const k = 0.55 + r() * 0.85; o.scale.set(k * (0.85 + r() * 0.3), k, k); }); T.stones = many(this.stone, stones, () => { o.rotation.set(r() * 3, r() * 3, r() * 3); o.scale.set(1 + r() * 4, 0.8 + r() * 2.6, 1 + r() * 4); });
    if (this.burnt && T.trees && Math.hypot(T.x - this.burnt.x, T.z - this.burnt.z) < 420) T.trees.visible = false, T.ash = true; this.scene.add(T.group); this.tiles.set(this.key(i, j), T);
  }
  /** now: build everything around at once (the first picture, a picture of somewhere else) */
  update(x, z, now) {
    if (Math.hypot(x - (this.x ?? x), z - (this.z ?? z)) > 400) now = true; this.x = x; this.z = z;      // jumped somewhere else
    if (!now && (this.wait = (this.wait + 1) % 3)) return; const R = now ? 620 : NEAR, a = Math.floor((x - R) / SIZE), b = Math.floor((x + R) / SIZE), c = Math.floor((z - R) / SIZE), d = Math.floor((z + R) / SIZE); let best = null, bd = R + 150;
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { if (this.tiles.has(this.key(i, j)) || Math.abs((i + 0.5) * SIZE) > EDGE - 100 || Math.abs((j + 0.5) * SIZE) > EDGE - 100) continue; const u = (i + 0.5) * SIZE, v = (j + 0.5) * SIZE, q = Math.hypot(u - x, v - z); if (q > R + 150 || !this.coast(u, v)) continue; if (now) this.build(i, j); else if (q < bd) { bd = q; best = [i, j]; } }
    if (best) this.build(...best); for (const [k, T] of this.tiles) { const q = Math.hypot(T.x - x, T.z - z); if (q > DROP) { this.scene.remove(T.group); T.geo.dispose(); T.trees?.dispose(); T.stones?.dispose(); this.tiles.delete(k); } else { if (T.trees) T.trees.visible = q < 800 && !T.ash; if (T.stones) T.stones.visible = q < 480; } }
  }
  /** The blast takes the woods around a place. null: they stand again. */
  burn(at) { this.burnt = at; for (const T of this.tiles.values()) T.ash = !!at && Math.hypot(T.x - at.x, T.z - at.z) < 420; }
}
