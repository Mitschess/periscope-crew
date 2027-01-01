// Starts the real server and connects real clients to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
const PORT = 3977, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, ms = 8000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timed out: ${what}`); await wait(25); } };
function client(name, room) { const c = { ws: new WebSocket(`ws://127.0.0.1:${PORT}/ws`), ev: [] }; c.send = (m) => c.ws.send(JSON.stringify(m)); c.ws.on('open', () => c.send({ t: 'join', name, room })); c.ws.on('message', (d, bin) => { if (bin) return; const m = JSON.parse(d); if (m.t === 'welcome') c.hi = m; else if (m.t === 'error') c.err = m.text; else if (m.t === 's') { c.s = m; c.ev.push(...m.ev); } }); return c; }
const real = (c) => c.s?.players.filter((p) => !p.ai) ?? [];
let srv; test.before(async () => { srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT } }); await new Promise((r) => srv.stdout.once('data', r)); }); test.after(() => srv.kill());

test('two players share one boat', async () => {
  const a = client('Ana'); await until(() => a.hi, 'host joins'); const b = client('Budi', a.hi.room.toLowerCase()); await until(() => b.hi && real(b).length === 2, 'friend joins'); assert.equal(a.hi.room, b.hi.room);
  a.send({ t: 'move', x: -1.38, y: 0, z: -7.1, yaw: 0, pitch: 0, mv: 0 }); b.send({ t: 'move', x: 1.38, y: 0, z: -7.1, yaw: 0, pitch: 0, mv: 0 }); a.send({ t: 'use', s: 'helm' }); b.send({ t: 'use', s: 'ballast' });
  await until(() => b.s.players.find((p) => p.name === 'Ana').st === 'helm' && a.s.players.find((p) => p.name === 'Budi').st === 'ballast', 'each sees the other at a station');
  a.send({ t: 'act', a: 'up' }); b.send({ t: 'act', a: 'preset', v: 1 }); await until(() => a.ev.some((e) => e.e === 'order') && b.s.port.k !== 'moored' && b.ev.some((e) => e.e === 'castoff'), 'both controls work the same boat'); assert.ok(Math.abs(a.s.sub.x - b.s.sub.x) < 5);
  a.send({ t: 'chat', text: 'dive dive' }); await until(() => b.ev.some((e) => e.e === 'chat' && e.text === 'dive dive'), 'chat arrives');
  b.ws.close(); await until(() => real(a).length === 1 && a.s.players.length === 6, 'leaving is noticed and a sailor takes the post'); a.ws.close();
});
test('a wrong code, a full boat and junk are handled', async () => {
  const x = client('Lost', 'ZZZZ'); await until(() => x.err, 'wrong code'); const h = client('Host'); await until(() => h.hi, 'host'); const more = []; for (let i = 0; i < 5; i++) { const c = client('C' + i, h.hi.room); await until(() => c.hi, 'crew'); more.push(c); }
  const seventh = client('Seven', h.hi.room); assert.match(await until(() => seventh.err, 'full'), /full/); h.ws.send('not json'); h.ws.send('[1,2'); h.ws.send('null'); const t = h.s.time; await until(() => h.s.time > t + 0.3, 'server still runs'); [x, h, seventh, ...more].forEach((c) => c.ws.close());
});
test('a friend looks at the crew and picks a sailor', async () => {
  const a = client('Ana'); await until(() => a.s, 'host'); const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); let crew; w.on('message', (d, bin) => { if (bin) return; const m = JSON.parse(d); if (m.t === 'crew') crew = m; }); await new Promise((r) => w.once('open', r)); w.send(JSON.stringify({ t: 'look', room: a.hi.room })); await until(() => crew, 'crew list'); assert.equal(crew.taken.length, 1); assert.equal(crew.taken[0].name, 'Ana');
  const like = a.s.players.find((p) => p.ai).color; w.on('message', () => {}); w.send(JSON.stringify({ t: 'join', name: 'Budi', room: a.hi.room, color: like })); await until(() => real(a).length === 2, 'friend joins'); const budi = real(a).find((p) => p.name === 'Budi'); assert.equal(budi.color, like); assert.equal(a.s.players.filter((p) => p.color === like).length, 1); assert.equal(a.s.players.length, 6); w.close(); a.ws.close();
});
test('a broken line comes back as the same sailor, a taken sailor is refused', async () => {
  const a = client('Ana'); await until(() => a.s, 'host'); const b = client('Budi', a.hi.room); await until(() => b.hi && real(a).length === 2, 'friend'); const old = real(a).find((p) => p.name === 'Budi');
  const join = (m) => { const c = { ws: new WebSocket(`ws://127.0.0.1:${PORT}/ws`) }; c.ws.on('open', () => c.ws.send(JSON.stringify({ t: 'join', room: a.hi.room, ...m }))); c.ws.on('message', (d, bin) => { if (bin) return; const q = JSON.parse(d); if (q.t === 'welcome') c.hi = q; if (q.t === 'error') c.err = q.text; }); return c; };
  const thief = join({ name: 'Citra', color: old.color }); assert.match(await until(() => thief.err, 'refused'), /Budi took that sailor/);
  const again = join({ name: 'Budi', color: old.color, key: b.hi.key }); await until(() => again.hi, 'back aboard'); assert.equal(again.hi.color, old.color); await until(() => real(a).length === 2 && real(a).every((p) => p.id !== b.hi.id), 'no ghost is left'); [a, b, thief, again].forEach((c) => c.ws.close());
});
test('only game files are served', async () => {
  for (const p of ['/package.json', '/server/server.js', '/..%2fpackage.json', '/shared/..%2fpackage.json', '/js/%2e%2e%2f%2e%2e%2fserver/sim.js']) assert.equal((await fetch(`http://127.0.0.1:${PORT}${p}`)).status, 404, p);
  for (const p of ['/', '/js/main.js', '/shared/world.js', '/lib/three/three.module.js', '/lib/three/three.core.js', '/info']) assert.equal((await fetch(`http://127.0.0.1:${PORT}${p}`)).status, 200, p);
});
test('voice goes to the rest of the boat and nowhere else', async () => {
  const a = client('Ana'); await until(() => a.hi, 'host'); const b = client('Budi', a.hi.room); await until(() => b.hi, 'friend'); const c = client('Citra'); await until(() => c.hi, 'another boat'); const got = { a: [], b: [], c: [] };
  for (const [k, q] of Object.entries({ a, b, c })) q.ws.on('message', (d, bin) => { if (bin) got[k].push(Buffer.from(d)); });
  const piece = Buffer.alloc(323, 7); a.ws.send(piece); await until(() => got.b.length === 1, 'friend hears it'); assert.equal(got.b[0].readUInt32LE(0), a.hi.id); assert.deepEqual(got.b[0].subarray(4), piece);
  a.ws.send(Buffer.alloc(2)); a.ws.send(Buffer.alloc(3000)); await wait(200); assert.deepEqual([got.a.length, got.b.length, got.c.length], [0, 1, 0]); [a, b, c].forEach((q) => q.ws.close());
});
