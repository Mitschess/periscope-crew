// Makes the sculpted models light enough for a game: flat and gently curved places get few large triangles, folds and edges keep theirs.
// Reads the full sculpts from tools/sculpt/cache and writes public/models. Run: node tools/sculpt/light.mjs
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, 'cache'), out = path.join(here, '../../public/models');

/** Removes vertices (they slide onto a neighbour, so baked shading stays exact) while the surface moves less than `max` millimetres. */
export function simplify({ pos, nor, wear, col, idx }, max) {
  const n = pos.length / 3, Q = new Float64Array(n * 11), to = new Int32Array(n).map((_, i) => i), lock = new Uint8Array(n); let tri = Uint32Array.from(idx);
  const P = (i, k) => pos[i * 3 + k], face = (a, b, c) => { const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2); return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  for (let t = 0; t < tri.length; t += 3) {
    const [x, y, z] = face(tri[t], tri[t + 1], tri[t + 2]), l = Math.hypot(x, y, z); if (!l) continue; const a = x / l, b = y / l, c = z / l, d = -(a * P(tri[t], 0) + b * P(tri[t], 1) + c * P(tri[t], 2)), w = l / 2, q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d, 1];
    for (let k = 0; k < 3; k++) for (let m = 0; m < 11; m++) Q[tri[t + k] * 11 + m] += q[m] * w;
  }
  { const seen = new Map(); for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3], key = a < b ? a * n + b : b * n + a; seen.set(key, (seen.get(key) || 0) + 1); } for (const [key, c] of seen) if (c !== 2) { lock[Math.floor(key / n)] = 1; lock[key % n] = 1; } }   // open rims stay where they are
  const err = (u, v) => {
    const o = u * 11, r = v * 11, x = P(v, 0), y = P(v, 1), z = P(v, 2), q = (m) => Q[o + m] + Q[r + m], e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9), len = Math.hypot(P(u, 0) - x, P(u, 1) - y, P(u, 2) - z);
    let s = 0; for (let k = 0; k < 4; k++) s = Math.max(s, Math.abs(wear[u * 4 + k] - wear[v * 4 + k]) * (k ? 0.6 : 1)); if (col) for (let k = 0; k < 3; k++) s = Math.max(s, Math.abs(col[u * 3 + k] - col[v * 3 + k]) * 1.4); const bend = 1 - (nor[u * 3] * nor[v * 3] + nor[u * 3 + 1] * nor[v * 3 + 1] + nor[u * 3 + 2] * nor[v * 3 + 2]) / 16129;
    return Math.sqrt(Math.max(0, e) / (q(10) || 1)) * 1.6 + s / 255 * len * 0.07 + bend * len * 0.1;
  };
  for (let pass = 0; pass < 60; pass++) {
    const start = new Uint32Array(n + 1); for (const v of tri) start[v + 1]++; for (let i = 0; i < n; i++) start[i + 1] += start[i]; const fill = start.slice(), at = new Uint32Array(tri.length); for (let t = 0; t < tri.length; t++) at[fill[tri[t]]++] = Math.floor(t / 3);
    const cu = [], cv = [], ce = []; for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3]; if (a > b && !lock[a] && !lock[b]) continue; const ab = lock[a] ? 1e9 : err(a, b), ba = lock[b] ? 1e9 : err(b, a), e = Math.min(ab, ba); if (e < max) { cu.push(ab <= ba ? a : b); cv.push(ab <= ba ? b : a); ce.push(e); } }
    if (!cu.length) break; const order = Uint32Array.from(ce.keys()).sort((a, b) => ce[a] - ce[b]), busy = new Uint8Array(n); let done = 0;
    for (const i of order) {
      const u = cu[i], v = cv[i]; if (busy[u] || busy[v]) continue; let ok = true, shared = 0; const ring = new Set(); for (let q = start[v]; q < start[v + 1]; q++) for (let k = 0; k < 3; k++) ring.add(tri[at[q] * 3 + k]); const both = new Set();
      for (let q = start[u]; q < start[u + 1] && ok; q++) {
        const t = at[q] * 3, a = tri[t], b = tri[t + 1], c = tri[t + 2]; for (const w of [a, b, c]) if (w !== u && w !== v && ring.has(w)) both.add(w); if (a === v || b === v || c === v) { shared++; continue; }
        const f = face(a, b, c), g = face(a === u ? v : a, b === u ? v : b, c === u ? v : c), lf = Math.hypot(...f), lg = Math.hypot(...g); if (lg < 1e-9 || (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) < 0.35 * lf * lg) ok = false;
        else { const e1 = Math.hypot(P(b, 0) - P(c, 0), P(b, 1) - P(c, 1), P(b, 2) - P(c, 2)); if (e1 > 0 && lg < 0.02 * e1 * e1 && lg < lf) ok = false; }
      }
      if (!ok || both.size > shared) continue; to[u] = v; done++; for (let m = 0; m < 11; m++) Q[v * 11 + m] += Q[u * 11 + m]; for (const w of [u, v]) for (let q = start[w]; q < start[w + 1]; q++) for (let k = 0; k < 3; k++) busy[tri[at[q] * 3 + k]] = 1;
    }
    if (!done) break; const next = []; for (let t = 0; t < tri.length; t += 3) { const a = to[tri[t]], b = to[tri[t + 1]], c = to[tri[t + 2]]; if (a !== b && b !== c && a !== c) next.push(a, b, c); } const small = done < n * 0.002; tri = Uint32Array.from(next); if (small && pass > 12) break;
  }
  const map = new Int32Array(n).fill(-1), keep = [], ix = new Uint32Array(tri.length); tri.forEach((v, i) => { if (map[v] < 0) { map[v] = keep.length; keep.push(v); } ix[i] = map[v]; }); const pick = (a, k, T) => { const r = new T(keep.length * k); keep.forEach((v, i) => { for (let j = 0; j < k; j++) r[i * k + j] = a[v * k + j]; }); return r; };
  return { pos: pick(pos, 3, Float32Array), nor: pick(nor, 3, Int8Array), wear: pick(wear, 4, Uint8Array), col: col ? pick(col, 3, Uint8Array) : null, idx: ix };
}
const load = (name) => { const b = new Uint8Array(fs.readFileSync(path.join(cache, name + '.bin'))).buffer; return JSON.parse(fs.readFileSync(path.join(cache, name + '.json'))).map((p) => { const q = new Uint16Array(b, p.pos, p.n * 3); return { mat: p.mat, pos: Float32Array.from(q, (v, i) => p.lo[i % 3] + v / 65535 * (p.hi[i % 3] - p.lo[i % 3])), nor: new Int8Array(b, p.nor, p.n * 3), wear: new Uint8Array(b, p.wear, p.n * 4), col: p.col >= 0 ? new Uint8Array(b, p.col, p.n * 3) : null, idx: new (p.n < 65536 ? Uint16Array : Uint32Array)(b, p.idx, p.tri * 3) }; }); };
/** 16 bit positions, 8 bit normals and shading, everything stored as steps from the one before */
function pack(list) {
  const bufs = [], parts = []; let at = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const o = at; at += b.length + pad; return o; }, delta = (a, k) => { for (let i = a.length - 1; i >= k; i--) a[i] -= a[i - k]; return a; };
  for (const m of list) { if (!m.idx.length) continue; const c = m.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.pos.forEach((v, i) => { const k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }); const q = Uint16Array.from(m.pos, (v, i) => Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3] || 1) * 65535)); parts.push({ mat: m.mat, n: c, tri: m.idx.length / 3, lo, hi, pos: put(delta(q, 3)), nor: put(m.nor), wear: put(m.wear), col: m.col ? put(m.col) : -1, idx: put(delta(c < 65536 ? Uint16Array.from(m.idx) : m.idx, 1)) }); }
  return { parts, data: Buffer.concat(bufs) };
}
/** name: seen close by, name~: from across a room, name^: far away and for shadows (millimetres the surface may move) */
export const LEVELS = { '': 0.34, '~': 1.1, '^': 3 };
/** hands that only the player sees need no lighter versions */
const levelsOf = (n) => (/^(loose|open)/.test(n) ? { '': 0.5 } : /^q-(cab|fork|tug|wheel|sacks|tarp|coil)/.test(n) ? { '': 2, '~': 5, '^': 14 } : /^q-/.test(n) ? { '': 1, '~': 2.5, '^': 7 } : LEVELS);
if (!isMainThread) { const r = {}; for (const [k, e] of Object.entries(levelsOf(workerData))) r[k] = pack(load(workerData).map((m) => ({ mat: m.mat, ...simplify(m, e) }))); parentPort.postMessage(r); }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = fs.readdirSync(cache).filter((f) => f.endsWith('.json') && !f.includes('~')).map((f) => f.slice(0, -5)), todo = [...names], got = {}, t0 = Date.now(); let size = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) { const n = todo.shift(); got[n] = await new Promise((r, x) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: n }); w.on('message', r); w.on('error', x); }); } }));
  const index = {}, all = []; let at = 0; for (const n of names) { const was = JSON.parse(fs.readFileSync(path.join(cache, n + '.json'))).reduce((a, p) => a + p.tri, 0), now = []; for (const k of Object.keys(levelsOf(n))) { const { parts, data } = got[n][k], b = Buffer.from(data); index[n + k] = { at, size: b.length, parts }; all.push(b); at += b.length; now.push(parts.reduce((a, p) => a + p.tri, 0)); } console.log(n.padEnd(16), was, '->', now.join(' / ')); }
  const z = gzipSync(Buffer.concat(all), { level: 9 }); size = z.length; fs.writeFileSync(path.join(out, 'sculpt.bin.gz'), z); fs.writeFileSync(path.join(out, 'sculpt.json'), JSON.stringify(index)); console.log('total', Math.round(size / 1024), 'KB in', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
