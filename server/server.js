// Serves the game and runs the rooms. Start with: npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import dgram from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Game } from './sim.js';
import { tick } from './warp.js';
import { FleetGame } from './fleet.js';
import { isWarship } from '../shared/fleet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let PORT = Number(process.env.PORT) || 3000;
const APP = globalThis.PC_APP;   // set by app.js when this runs as the Windows game file
const FIND_PORT = 30303;         // boats answer here when somebody types their code
const TICK = 30, SEND_EVERY = 2, MAX_CREW = 6, MAX_ROOMS = 50;

// Only these folders are reachable from a browser.
const MOUNTS = [
  ['/shared/', 'shared'],
  ['/lib/three/addons/', 'node_modules/three/examples/jsm'],
  ['/lib/three/', 'node_modules/three/build'],
  ['/lib/peerjs/', 'node_modules/peerjs/dist'],
  ['/fonts/', 'node_modules/@fontsource'],
  ['/', 'public'],
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.bin': 'application/octet-stream', '.gz': 'application/octet-stream' };

function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, url: `http://${a.address}:${PORT}` });
  }
  return out;
}

const server = http.createServer(async (req, res) => {
  try {
    let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/info') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(addresses())); }
    if (url === '/find') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(await findBoat(new URL(req.url, 'http://x').searchParams.get('code')))); }
    if (url === '/quit' && APP && req.method === 'POST' && req.headers['x-periscope'] && /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress)) { res.end('bye'); return APP.quit(); }
    if (url === '/') url = '/index.html';
    const [prefix, dir] = MOUNTS.find(([p]) => url.startsWith(p));
    const base = path.join(ROOT, dir), file = path.resolve(base, url.slice(prefix.length));
    const type = TYPES[path.extname(file)];
    if (!file.startsWith(base + path.sep) || !type) throw new Error('not served');
    const body = APP ? await APP.file(path.relative(ROOT, file).replaceAll('\\', '/')) : await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': prefix.startsWith('/lib') || prefix === '/fonts/' ? 'max-age=86400' : 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});

const rooms = new Map();

// ---------- finding a friend's boat by its code, on the same Wi-Fi or Radmin VPN network ----------
const radio = dgram.createSocket({ type: 'udp4', reuseAddr: true });
radio.on('error', () => {});   // somebody else has the port: links still work
radio.on('message', (d, from) => { const m = /^PERISCOPE\? ([A-Z]{4})$/.exec(String(d)); if (m && rooms.has(m[1])) radio.send(`PERISCOPE! ${m[1]} ${PORT}`, from.port, from.address, () => {}); });
radio.bind(FIND_PORT);
function findBoat(code) {
  if (!/^[A-Z]{4}$/.test(code || '')) return Promise.resolve(null); if (rooms.has(code)) return Promise.resolve({ here: true });
  return new Promise((done) => {
    const s = dgram.createSocket('udp4'), end = (r) => { clearTimeout(t); try { s.close(); } catch { /* closed already */ } done(r); }, t = setTimeout(() => end(null), 1800); s.on('error', () => end(null));
    s.on('message', (d, from) => { const m = /^PERISCOPE! ([A-Z]{4}) (\d{2,5})$/.exec(String(d)); if (m && m[1] === code) end({ url: `http://${from.address}:${Number(m[2])}` }); });
    s.bind(0, () => { s.setBroadcast(true); const to = new Set(['127.0.0.1', '255.255.255.255']); for (const l of Object.values(networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) { const ip = a.address.split('.').map(Number), nm = a.netmask.split('.').map(Number); to.add(ip.map((v, i) => (v & nm[i]) | (~nm[i] & 255)).join('.')); }
      for (const wait of [0, 500]) setTimeout(() => { for (const ip of to) try { s.send(`PERISCOPE? ${code}`, FIND_PORT, ip, () => {}); } catch { /* closed already */ } }, wait); });
  });
}
const newCode = () => {
  for (;;) {
    const c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');
    if (!rooms.has(c)) return c;
  }
};

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
let nextPlayer = 1;
wss.on('connection', (ws) => {
  let room = null, id = 0, budget = 120;
  const refill = setInterval(() => { budget = 120; }, 1000);
  const say = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  ws.on('error', () => {});
  ws.on('message', (raw, voice) => {
    if (--budget < 0) return;
    if (voice) {           // somebody is talking: pass it on to the rest of this boat, with the speaker's number in front
      if (!room || raw.length < 5 || raw.length > 700) return;
      const out = Buffer.allocUnsafe(4 + raw.length); out.writeUInt32LE(id, 0); raw.copy(out, 4);
      for (const [k, c] of room.clients) if (k !== id && c.readyState === 1 && c.bufferedAmount < 48000) c.send(out);
      return;
    }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'look') {        // who is aboard, before choosing a sailor
      const r = rooms.get(String(m.room ?? '').toUpperCase().slice(0, 4));
      return say(r ? { t: 'crew', room: r.code, n: r.game.fleet ? 6 : 8, side: r.game.side, taken: r.game.humans.map((p) => ({ color: p.color, name: p.name })) } : { t: 'error', text: `No boat with code ${String(m.room ?? '').slice(0, 4)}` });
    }
    if (m.t === 'join') {
      if (room) return;
      const name = String(m.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Sailor';
      let code = String(m.room ?? '').toUpperCase().slice(0, 4);
      if (!code) {
        if (rooms.size >= MAX_ROOMS) return say({ t: 'error', text: 'The server is full' });
        code = newCode(); const boat = String(m.boat ?? ''), from = m.train === true ? 1 : m.from | 0; rooms.set(code, { code, game: isWarship(boat) ? new FleetGame({ boat, from }) : new Game({ crew: true, train: m.train === true, home: true, boat, from }), clients: new Map(), tick: 0, empty: 0 });
      }
      const r = rooms.get(code);
      if (!r) return say({ t: 'error', text: `No boat with code ${code}` });
      // somebody whose line broke comes back: drop the old line first, it may still look alive here
      if (typeof m.key === 'string') for (const [k, c] of r.clients) if (c.key === m.key) { r.clients.delete(k); r.game.removePlayer(k); c.terminate(); }
      const holder = !m.key && Number.isInteger(m.color) && r.game.humans.find((p) => p.color === m.color); if (holder) return say({ t: 'error', text: `${holder.name} took that sailor a moment ago. Pick another one` });
      if (r.clients.size >= MAX_CREW) return say({ t: 'error', text: 'That boat is full (6 crew)' });
      room = r; id = nextPlayer++; ws.key = randomUUID();
      r.clients.set(id, ws);
      const p = r.game.addPlayer(id, name, m.color);
      say({ t: 'welcome', id, key: ws.key, color: p.color, room: code, x: p.x, z: p.z, links: addresses().map((a) => a.url) });
      return;
    }
    if (m.t === 'clock') return say({ t: 'clock', c: m.c });
    room?.game.input(id, m);
  });
  ws.on('close', () => { clearInterval(refill); if (room) { room.clients.delete(id); room.game.removePlayer(id); } });
});

let last = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(0.25, acc + (now - last) / 1000); last = now;
  while (acc >= 1 / TICK) {
    acc -= 1 / TICK;
    for (const r of rooms.values()) {
      if (!r.clients.size) { r.empty += 1 / TICK; if (r.empty > 90) rooms.delete(r.code); continue; }   // kept a while so a dropped crew can return
      r.empty = 0;
      try { tick(r.game, 1 / TICK); } catch (e) { console.error(`Room ${r.code}:`, e); }
      if (++r.tick % SEND_EVERY) continue;
      const snap = r.game.snapshot(); snap.now = Math.round(r.game.now * 1000) / 1000; snap.warp = r.game.warp > 1 ? r.game.warp : undefined; snap.ev = r.game.drain();
      const text = JSON.stringify(snap);
      for (const ws of r.clients.values()) if (ws.readyState === 1 && ws.bufferedAmount < 262144) ws.send(text);
    }
  }
}, 1000 / TICK / 2);

server.on('error', (e) => {
  if (APP && e.code === 'EADDRINUSE' && PORT < 3020) return server.listen(++PORT, '0.0.0.0');
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Close the other copy of the game, or set PORT to another number.` : e);
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  PERISCOPE CREW is running\n\n  You:      http://localhost:${PORT}`);
  for (const a of addresses()) console.log(`  Friends:  ${a.url}   (${a.name})`);
  APP?.ready(PORT, () => wss.clients.size);
  console.log('\n  Leave this window open while you play. Ctrl+C to stop.\n');
});
