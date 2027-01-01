// One sprite holds a small cluster of round bubbles, so a few hundred sprites read as thousands of them.
import * as THREE from 'three';
import { rnd } from '../kit.js';
export function bubbleTexture() {
  const n = 256, d = new Uint8Array(n * n * 4), r = rnd(23), B = []; for (let i = 0; i < 400 && B.length < 34; i++) { const s = B.length < 3 ? 0.1 + r() * 0.05 : 0.018 + r() * r() * 0.07, a = r() * 6.28, q = Math.pow(r(), 0.6) * (0.9 - s), x = 0.5 + Math.cos(a) * q * 0.5, y = 0.5 + Math.sin(a) * q * 0.5; if (B.every((b) => Math.hypot(b[0] - x, b[1] - y) > (b[2] + s) * 0.55)) B.push([x, y, s, 0.55 + r() * 0.45]); }
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { let a = 0, l = 0.8; for (const [bx, by, s, o] of B) { const u = (x / n - bx) / s * 2, v = (y / n - by) / s * 2, q = Math.hypot(u, v); if (q > 1) continue; const edge = Math.min(1, (1 - q) * s * n * 0.5), rim = q ** 3, top = Math.max(0, 1 - Math.hypot(u + 0.3, v - 0.42) / 0.38), low = Math.max(0, 1 - Math.hypot(u - 0.25, v + 0.45) / 0.5) * 0.4, k = Math.min(1, 0.2 + rim * 0.62 + top * 0.9 + low) * o * edge; if (k > a) { a = k; l = Math.min(1, 0.7 + top * 0.6 + rim * 0.22 * (v > 0 ? 1 : 0.4)); } } d[i] = d[i + 1] = d[i + 2] = l * 255; d[i + 3] = a * 255; }
  const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
