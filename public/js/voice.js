// Live voice between the crew. The microphone is packed small and passed on by the host's server, over the same line as the game.
// Somebody close by is heard from where they stand. Somebody in another room comes over the intercom.
import { fresh, pack, unpack } from './adpcm.js';
import { K } from './keys.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), KEY = 'pc-voice';
const WHY = { NotAllowedError: 'The microphone is not allowed. Check Windows Settings, Privacy, Microphone', NotFoundError: 'No microphone found. Plug in a headset or microphone', NotReadableError: 'Another program is using the microphone' };
const ask = (id) => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...(id && { deviceId: { exact: id } }) } });

export class Voice {
  /** h: { sound, send(bytes), say(text, kind), changed(), place(id) -> { near, pan, vol } } */
  constructor(h) {
    this.h = h; this.friends = new Map(); this.mic = null; this.opening = null; this.held = false; this.on = false; this.muted = false; this.level = 0; this.floor = 0.004; this.until = 0; this.state = fresh(); this.half = null; this.late = [];
    this.opt = { mode: 'hold', mic: '', vol: 100, people: {} }; try { Object.assign(this.opt, JSON.parse(localStorage.getItem(KEY))); } catch { /* first time, or storage is off */ }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.opt)); } catch { /* not kept */ } }
  get open() { return this.opt.mode === 'open'; }

  // ---------- speaking ----------
  start() {
    if (this.mic) return Promise.resolve(true); if (this.opening) return this.opening;
    const go = this.opening = (async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) { this.h.say('This browser page may not use the microphone. Open the game file to talk. You can still listen and type', 'warn'); return false; }
      try {
        const p = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null); if (p?.state === 'prompt') { this.h.free?.(); this.h.say('Click Allow so your crew can hear you'); }
        this.h.sound.start(); let s = null; if (this.opt.mic) { const d = (await navigator.mediaDevices.enumerateDevices()).find((q) => q.kind === 'audioinput' && q.label === this.opt.mic); if (d) s = await ask(d.deviceId).catch(() => null); }
        s ??= await ask(); const c = this.h.sound.c; await c.audioWorklet.addModule('/js/mic.js');
        const src = c.createMediaStreamSource(s), lp = c.createBiquadFilter(), node = new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); lp.type = 'lowpass'; lp.frequency.value = 7000; src.connect(lp).connect(node);
        this.mic = { s, src, node }; node.port.onmessage = (e) => this.piece(e.data); s.getAudioTracks()[0].onended = () => { if (this.mic?.s === s) { this.stop(); this.h.say('The microphone was unplugged', 'warn'); } }; return true;
      } catch (e) { this.h.say(WHY[e.name] || 'The microphone could not be opened', 'warn'); return false; }
    })();
    go.finally(() => { this.opening = null; this.h.changed(); }); this.h.changed(); return go;
  }
  stop() { const m = this.mic; this.mic = null; this.held = false; this.talk(false); this.level = 0; if (!m) return; m.node.port.onmessage = null; m.src.disconnect(); for (const t of m.s.getTracks()) t.stop(); this.h.changed(); }
  async pick(label) { this.opt.mic = label; this.save(); if (!this.mic) return; this.stop(); await this.start(); }
  async list() { return this.mic ? (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId)).map((d) => d.label) : []; }
  setMode(m) { this.opt.mode = m; this.held = this.muted = false; this.save(); if (this.open) this.start(); this.h.changed(); }
  /** The talk key went down or up. The first press only asks for the microphone. */
  async key(down) {
    if (!down) { this.held = false; return; }
    if (!this.mic) { const first = !this.opening; if (await this.start() && first) this.h.say(this.open ? 'Microphone on. Your crew can hear you' : `Microphone ready. Hold ${K.label('KeyV')} and talk`, 'good'); return; }
    if (this.open) { this.muted = !this.muted; this.h.say(this.muted ? 'Your microphone is off' : 'Your microphone is on', this.muted ? 'info' : 'good'); this.h.changed(); } else this.held = true;
  }
  talk(on) {
    if (on === this.on) return; this.on = on; if (on) { this.state = fresh(); this.half = null; } else if (this.half) { const p = new Int16Array(640); p.set(this.half); this.half = null; this.h.send(pack(p, this.state)); } this.h.changed();
  }
  piece({ r, p }) {
    const t = performance.now(); this.level = Math.max(r, this.level * 0.86); this.floor += (r - this.floor) * (r < this.floor ? 0.2 : 0.0015);      // learns how loud the room is when nobody talks
    if (this.open) { if (r > Math.max(0.007, this.floor * 3)) this.until = t + 450; } else if (this.held) this.until = t + 160; this.talk(!this.muted && t < this.until);
    this.late.push(p); if (this.late.length <= (this.open ? 3 : 0)) return; while (this.late.length > 4) this.late.shift(); p = this.late.shift(); if (!this.on) return;       // always on: a little delay, so the start of a word is not cut off
    if (!this.half) { this.half = p; return; } const q = new Int16Array(640); q.set(this.half); q.set(p, 320); this.half = null; this.h.send(pack(q, this.state));
  }

  // ---------- listening ----------
  crew(players, me) { const live = new Set(); for (const p of players) if (p.id !== me) { live.add(p.id); const f = this.friends.get(p.id); if (f) { f.name = p.name; f.ai = !!p.ai; } else this.friends.set(p.id, { id: p.id, name: p.name, ai: !!p.ai, next: 0, gap: 0.1, rest: 0, heard: -9, got: 0, level: 0 }); } for (const [id, f] of this.friends) if (!live.has(id)) { f.tone?.disconnect(); f.near?.disconnect(); f.far?.disconnect(); this.friends.delete(id); } }
  volume(f, v) { if (v === undefined) return this.opt.people[f.name] ?? 100; this.opt.people[f.name] = v; this.save(); }
  talking(id) { const f = this.friends.get(id); return !!f && performance.now() / 1000 - f.heard < 0.22 && this.volume(f) > 0; }
  hear(buf) {
    if (buf.byteLength < 8) return; const f = this.friends.get(new DataView(buf).getUint32(0, true)), c = this.h.sound.c; if (!f) return; const x = unpack(new Uint8Array(buf, 4)); f.got++; let sum = 0; for (const v of x) sum += v * v; f.level = Math.sqrt(sum / x.length);
    const now = performance.now() / 1000, began = now - f.heard > 0.6; f.heard = now; if (!c || c.state !== 'running' || !this.volume(f)) return;
    if (!f.tone) { f.tone = c.createBiquadFilter(); f.tone.type = 'lowpass'; f.tone.frequency.value = 7200; f.near = c.createGain(); f.far = c.createGain(); f.near.gain.value = f.far.gain.value = 0; f.pan = c.createStereoPanner(); const echo = c.createGain(); echo.gain.value = 0.16; f.tone.connect(f.near).connect(f.pan).connect(this.h.sound.crew); f.pan.connect(echo).connect(this.h.sound.room); f.tone.connect(f.far).connect(this.h.sound.radio); this.place(f, 0.001); }
    if (began && !f.close) this.h.sound.noise(2400, 1800, 0.045, 0.08, 'bandpass');
    const l = 16000 / c.sampleRate, n = Math.round(x.length / l), b = c.createBuffer(1, n, c.sampleRate), o = b.getChannelData(0), t = c.currentTime;
    for (let i = 0; i < n; i++) { const p = (i + 1) * l - 1, k = Math.floor(p), a = k < 0 ? f.rest : x[k], q = x[Math.min(x.length - 1, k + 1)]; o[i] = a + (q - a) * (p - k); } f.rest = x[x.length - 1];
    // pieces play back to back with a little in reserve; the reserve grows when the network stutters
    if (f.next < t + 0.005) { f.gap = t - f.next < 0.5 ? Math.min(0.32, f.gap + 0.05) : Math.max(0.09, f.gap - 0.015); f.next = t + f.gap; } else if (f.next > t + f.gap + 0.3) return;
    // behind after a hiccup: play slightly faster until it has caught up
    const s = c.createBufferSource(); s.buffer = b; s.connect(f.tone); const fast = f.next > t + f.gap + 0.06 ? 1.08 : 1; s.playbackRate.value = fast; f.next = Math.round(f.next * c.sampleRate) / c.sampleRate; s.start(f.next); f.next += n / c.sampleRate / fast;
  }
  place(f, k = 0.08) { const q = this.h.place(f.id), v = this.volume(f) / 100 * this.opt.vol / 100, t = this.h.sound.c.currentTime; f.close = q.near; f.near.gain.setTargetAtTime(q.near ? v * q.vol : 0, t, k); f.far.gain.setTargetAtTime(q.near ? 0 : v * 0.9, t, k); f.pan.pan.setTargetAtTime(q.pan, t, k); }
  /** Called a few times a second. The crew's recorded chatter keeps quiet while a real person talks. */
  update() { let any = false; for (const f of this.friends.values()) { if (f.tone) this.place(f); if (this.talking(f.id)) any = true; } this.h.sound.human = any || this.on; }
  quiet() { this.stop(); this.crew([], 0); this.h.sound.human = false; }
}
