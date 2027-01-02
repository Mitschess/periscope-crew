// Soft shade in every corner of a ship. The ship is put into a grid of small cells, the grid is blurred, and the paint asks it how much stands close by:
// under platforms, behind launchers, where a house meets the deck. Made once for each class; on the screen it costs two looks into a small table.
import * as THREE from 'three';
const SKIP = new Set(['rod', 'void', 'glow', 'lamp']);
/** roots: groups in the ship's own frame. Returns { tex, min, size } */
export function occlusion(roots) {
  const box = new THREE.Box3(), list = []; for (const r of roots) { r.updateMatrixWorld(true); r.traverse((m) => { if (!m.isMesh || SKIP.has(m.name)) return; m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); list.push(m.geometry); }); }
  box.min.y = Math.max(box.min.y, -1.5); const L = box.max.z - box.min.z, s = Math.max(0.5, L / 250), pad = s * 3, min = box.min.clone().subScalar(pad), size = box.max.clone().addScalar(pad).sub(min), nx = Math.ceil(size.x / s), ny = Math.ceil(size.y / s), nz = Math.ceil(size.z / s), N = nx * ny * nz; size.set(nx * s, ny * s, nz * s);
  let a = new Float32Array(N), b = new Float32Array(N); const st = s * 0.8, put = (x, y, z) => { const i = (x - min.x) / s | 0, j = (y - min.y) / s | 0, k = (z - min.z) / s | 0; if (y >= min.y && i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) a[i + nx * (j + ny * k)] = 1; };
  for (const g of list) { const P = g.attributes.position.array; for (let t = 0; t < P.length; t += 9) { const ax = P[t], ay = P[t + 1], az = P[t + 2], ux = P[t + 3] - ax, uy = P[t + 4] - ay, uz = P[t + 5] - az, vx = P[t + 6] - ax, vy = P[t + 7] - ay, vz = P[t + 8] - az, n = Math.max(1, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2)) / st)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const p = i / n, q = j / n; put(ax + ux * p + vx * q, ay + uy * p + vy * q, az + uz * p + vz * q); } } }
  // running sums: one pass along each axis, whatever the width
  const pass = (r, d, n, m1, d1, m2, d2) => { const w = 1 / (2 * r + 1); for (let p = 0; p < m1; p++) for (let q = 0; q < m2; q++) { const o = p * d1 + q * d2; let sum = 0; for (let i = 0; i < r; i++) sum += a[o + i * d]; for (let i = 0; i < n; i++) { if (i + r < n) sum += a[o + (i + r) * d]; if (i - r - 1 >= 0) sum -= a[o + (i - r - 1) * d]; b[o + i * d] = sum * w; } } [a, b] = [b, a]; };
  const blur = (r) => { pass(r, 1, nx, ny, nx, nz, nx * ny); pass(r, nx, ny, nx, 1, nz, nx * ny); pass(r, nx * ny, nz, nx, 1, ny, nx); };
  const out = new Uint8Array(N * 2); blur(1); blur(1); for (let i = 0; i < N; i++) out[i * 2] = Math.min(255, a[i] * 255); blur(3); blur(3); for (let i = 0; i < N; i++) out[i * 2 + 1] = Math.min(255, a[i] * 510);
  const tex = new THREE.Data3DTexture(out, nx, ny, nz); tex.format = THREE.RGFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; return { tex, min, size, cell: s };
}
/** The same paint, but it knows its corners */
export function shaded(mat, o) {
  const m = mat.clone(), was = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat); m.polygonOffset = mat.polygonOffset; m.polygonOffsetFactor = mat.polygonOffsetFactor; m.polygonOffsetUnits = mat.polygonOffsetUnits;
  m.customProgramCacheKey = () => (key ? key() : '') + 'occ'; m.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, { tO: { value: o.tex }, oMin: { value: o.min }, oSize: { value: o.size }, oCell: { value: o.cell } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOq, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOq=position; vOn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOq, vOn; uniform highp sampler3D tO; uniform vec3 oMin,oSize; uniform float oCell;').replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { vec3 n=normalize(vOn); float a=texture(tO,(vOq+n*oCell*1.05-oMin)/oSize).r, b=texture(tO,(vOq+n*oCell*3.6-oMin)/oSize).g, k=clamp(1.-max(a-.26,0.)*1.5,.25,1.)*clamp(1.-max(b-.16,0.)*1.3,.45,1.);
        reflectedLight.indirectDiffuse*=k; reflectedLight.indirectSpecular*=k*k; reflectedLight.directDiffuse*=mix(1.,k,.5); reflectedLight.directSpecular*=k; }`); };
  return m;
}
/** Give a finished model its corners: swaps the paints of every part below the roots */
export function occlude(roots) { const o = occlusion(roots), done = new Map(); for (const r of roots) r.traverse((m) => { if (!m.isMesh || m.name === 'glow' || m.name === 'void' || m.name === 'glass') return; if (!done.has(m.material)) done.set(m.material, shaded(m.material, o)); m.material = done.get(m.material); }); return { tex: o.tex, mats: [...done.values()] }; }
