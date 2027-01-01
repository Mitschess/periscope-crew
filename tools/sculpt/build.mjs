// Sculpts the detailed models into tools/sculpt/cache. Run: node tools/sculpt/build.mjs [name ...], then node tools/sculpt/light.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { mesh } from './sdf.mjs'; import { JOBS } from './jobs.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, 'cache');
if (!isMainThread) { const [name, i] = workerData, { mat, f, lo, hi, step, ...o } = JOBS[name][i], m = mesh(f, lo, hi, step, o); parentPort.postMessage({ mat, ...m, pos: Float32Array.from(m.pos), idx: Uint32Array.from(m.idx) }); }
else {
  const want = process.argv.slice(2), names = Object.keys(JOBS).filter((n) => !want.length || want.some((w) => n.startsWith(w))), todo = names.flatMap((n) => JOBS[n].map((_, i) => [n, i])), got = {}; fs.mkdirSync(cache, { recursive: true }); const t0 = Date.now();
  await Promise.all(Array.from({ length: 12 }, async () => { while (todo.length) { const j = todo.shift(); (got[j[0]] ??= [])[j[1]] = await new Promise((r, x) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: j }); w.on('message', r); w.on('error', x); }); } }));
  for (const n of names) { // pack one model: 16 bit positions, 8 bit normals and shading
    const bufs = [], parts = []; let at = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const o = at; at += b.length + pad; return o; };
    for (const m of got[n]) { if (!m.idx.length) continue; const c = m.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.pos.forEach((v, i) => { const k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }); const q = Uint16Array.from(m.pos, (v, i) => Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535)); parts.push({ mat: m.mat, n: c, tri: m.idx.length / 3, lo, hi, pos: put(q), nor: put(m.nor), wear: put(m.wear), col: m.col ? put(m.col) : -1, idx: put(c < 65536 ? Uint16Array.from(m.idx) : m.idx) }); }
    fs.writeFileSync(path.join(cache, n + '.json'), JSON.stringify(parts)); fs.writeFileSync(path.join(cache, n + '.bin'), Buffer.concat(bufs)); console.log(n, parts.map((p) => `${p.mat} ${p.tri}`).join(', '), Math.round(at / 1024) + ' KB');
  }
  console.log('sculpted in', ((Date.now() - t0) / 1000).toFixed(1), 's. Now run: node tools/sculpt/light.mjs');
}
