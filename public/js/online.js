// Playing over the internet without a VPN. The two games talk to each other directly (WebRTC, by PeerJS).
// The free PeerJS server only introduces them: it sees the boat code and the internet addresses, never names, voice or chat.
// The host's page passes everything on to its own game server, so that server does not know the difference.
const NAME = 'periscope-crew-8-', MAX = 8, OFFER = { serialization: 'raw', reliable: true };
let lib; const load = () => lib ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/lib/peerjs/peerjs.min.js'; s.onload = () => ok(window.Peer ?? window.peerjs.Peer); s.onerror = () => { lib = null; s.remove(); no(new Error('no PeerJS')); }; document.head.append(s); });

/** What a friend may say to our server: short lines only, and never anything that opens another boat. */
export function guestLine(d, code) {
  if (typeof d !== 'string') { const n = d?.byteLength ?? 0; return n > 0 && n <= 700 ? d : null; } if (d.length > 4000) return null;
  let m; try { m = JSON.parse(d); } catch { return null; } if (!m || typeof m !== 'object') return null; if (m.t !== 'join' && m.t !== 'look') return d;
  return JSON.stringify({ t: m.t, name: m.name, color: m.color, key: m.key, room: code });
}
/** What our server tells a friend, without the addresses inside our own house. */
export const hostLine = (d) => typeof d === 'string' && d.startsWith('{"t":"welcome"') ? JSON.stringify({ ...JSON.parse(d), links: [] }) : d;

/** Keeps our boat reachable. open(): a new line to our own server. */
export class Beacon {
  constructor(open, changed) { this.open = open; this.changed = changed; this.code = ''; this.state = 'off'; this.guests = new Set(); this.tries = 0; }
  set(state) { if (state !== this.state) { this.state = state; this.changed?.(state); } }
  /** code = '' takes the boat off the internet. Friends who are aboard then lose their line too. */
  want(code) { if (code === this.code) return; this.code = code; this.tries = 0; this.drop(); if (code) this.dial(); else this.set('off'); }
  drop() { clearTimeout(this.again); const p = this.peer; this.peer = null; for (const g of [...this.guests]) g.close(); p?.destroy(); }
  /** The page shuts: tell the friends now, otherwise they stare at a frozen sea */
  bye() { for (const g of [...this.guests]) g.close(); this.peer?.destroy(); }
  later() { clearTimeout(this.again); this.again = setTimeout(() => { if (!this.code) return; const p = this.peer; if (p && !p.destroyed) { if (p.disconnected) p.reconnect(); } else this.dial(); }, Math.min(60, 3 * 2 ** this.tries++) * 1000); }
  async dial() {
    const code = this.code; this.set('busy'); let Peer; try { Peer = await load(); } catch { if (this.code === code) { this.set('off'); this.later(); } return; } if (this.code !== code || (this.peer && !this.peer.destroyed)) return;
    const p = this.peer = new Peer(NAME + code, { debug: 0 }), mine = () => this.peer === p;
    p.on('open', () => { if (mine()) { this.tries = 0; this.set('open'); } }); p.on('connection', (c) => { if (mine()) this.meet(c, code); else c.close(); });
    p.on('disconnected', () => { if (mine() && !p.destroyed) { this.set('off'); this.later(); } });   // the introducer is gone, friends aboard stay aboard
    p.on('error', (e) => { if (!mine() || ['peer-unavailable', 'webrtc'].includes(e.type)) return; this.set('off'); if (p.destroyed || !p.open) { if (!this.guests.size) { this.peer = null; p.destroy(); } this.later(); } });
  }
  meet(c, code) {
    if (this.guests.size >= MAX) { c.close(); return; } let sea = null; const wait = []; const g = { close: () => { if (!this.guests.delete(g)) return; clearTimeout(slow); sea?.close(); c.close(); } }, slow = setTimeout(() => { if (!sea) g.close(); }, 30000); this.guests.add(g);
    c.on('open', () => {
      if (sea || !this.guests.has(g)) return; clearTimeout(slow); sea = this.open(); sea.binaryType = 'arraybuffer'; sea.onopen = () => { for (const d of wait.splice(0)) sea.send(d); }; sea.onclose = g.close;
      sea.onmessage = (e) => { const ch = c.dataChannel; if (ch?.readyState === 'open' && ch.bufferedAmount < (typeof e.data === 'string' ? 262144 : 32000)) c.send(hostLine(e.data)); };
    });
    c.on('data', (d) => { const q = guestLine(d, code); if (q === null) return; if (sea?.readyState === 1) sea.send(q); else if (wait.length < 20) wait.push(q); }); c.on('close', g.close); c.on('error', g.close);
  }
}

/** A line to a friend's boat, used exactly like a WebSocket. why: 'none' (no such boat), 'server' (could not ask) or 'path' (found, but the two networks do not let each other through). */
export class FarLine {
  constructor(code) { this.readyState = 0; this.why = 'server'; this.limit = setTimeout(() => this.end(true), 20000); this.dial(code); }
  async dial(code) {
    let Peer; try { Peer = await load(); } catch { return this.end(true); } if (this.readyState) return; const p = this.peer = new Peer(NAME + 'guest-' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (v) => (v % 36).toString(36)).join(''), { debug: 0 });
    p.on('open', () => {
      if (this.conn || this.readyState) return; this.why = 'path'; const c = this.conn = p.connect(NAME + code, OFFER);
      c.on('open', () => { if (this.readyState) return; clearTimeout(this.limit); this.readyState = 1; p.disconnect(); this.onopen?.(); });   // we have met: the introducer is not needed any more
      c.on('data', (data) => { this.heard = performance.now(); if (typeof data === 'string' && data.startsWith('{"t":"welcome"') && !this.beat) this.beat = setInterval(() => { if (performance.now() - this.heard > 9000) this.end(); }, 1000); this.onmessage?.({ data }); }); c.on('close', () => this.end(!this.readyState)); c.on('error', () => this.end(!this.readyState));
    });
    p.on('error', (e) => { if (this.readyState) return; if (e.type === 'peer-unavailable') this.why = 'none'; else if (!this.conn) this.why = 'server'; this.end(true); });
  }
  get bufferedAmount() { return this.conn?.dataChannel?.bufferedAmount ?? 0; }
  send(d) { if (this.readyState === 1 && this.conn.dataChannel?.readyState === 'open') this.conn.send(d); }
  end(bad) { if (this.readyState === 3) return; this.readyState = 3; clearTimeout(this.limit); clearInterval(this.beat); this.conn?.close(); this.peer?.destroy(); if (bad) this.onerror?.(); this.onclose?.(); }
  close() { this.end(); }
}
