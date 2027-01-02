// Every effect is synthesised when the game starts. Only the crew's voices are recordings (sound/voice.bin, made by tools/make-voices.py).
const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- building blocks for baked sounds ----------
class Lp { constructor(f, sr) { this.y = 0; this.set(f, sr); } set(f, sr) { this.k = 1 - Math.exp(-TAU * f / sr); } run(x) { return this.y += (x - this.y) * this.k; } }
class Bp { constructor(f, q, sr) { this.a = this.b = 0; this.set(f, q, sr); } set(f, q, sr) { this.f = 2 * Math.sin(Math.PI * Math.min(f, sr / 6) / sr); this.q = 1 / q; } run(x) { this.a += this.f * this.b; const h = x - this.a - this.q * this.b; this.b += this.f * h; return this.b; } }
const W = () => Math.random() * 2 - 1, env = (t, a, d) => (t < 0 ? 0 : Math.min(1, t / a) * Math.exp(-Math.max(0, t - a) / d));
const ring = (t, modes) => { let v = 0; for (const [f, d, g] of modes) v += Math.sin(TAU * f * t) * Math.exp(-t / d) * g; return v; };
/** Several gentle filters in a row take the hiss off without a hard edge. One chain for each ear */
const soft = (sr, n) => [0, 1].map(() => { const q = Array.from({ length: n }, () => new Lp(200, sr)); return { set(f) { for (const o of q) o.set(f, sr); }, run(x) { for (const o of q) x = o.run(x); return x; } }; });
/** A heavy thump: falls from f + df down to f hertz, k: how fast; a: rise, d: fade */
const deepHit = (t, f, df, k, a, d) => (t < 0 ? 0 : Math.sin(TAU * (f * t + df * (1 - Math.exp(-t * k)) / k)) * Math.min(1, t / a) ** 1.5 * Math.exp(-Math.max(0, t - a) / d));
const HULL = [[61, 0.9, 1], [94, 0.7, 0.8], [151, 0.5, 0.5], [233, 0.42, 0.34], [347, 0.3, 0.22], [521, 0.22, 0.13], [803, 0.16, 0.08], [1190, 0.1, 0.05]];

/** name: [seconds, maker(sampleRate) -> sample(t, channel), loudest point if it has to be fitted to one] */
const BAKE = {
  // a warhead going off far away, heard through the water and the hull
  blast: [6.5, (sr) => { const A = soft(sr, 2), B = soft(sr, 3), slow = new Lp(3.5, sr), thuds = Array.from({ length: 7 }, () => [0.7 + Math.random() * 2.6, rand(0.06, 0.16), rand(46, 78)]); let roll = 1; return (t, ch) => { const n = W(); if (!ch) roll = 1 + slow.run(W()) * 22; A[ch].set(180 + 2600 * Math.exp(-t * 16), sr); B[ch].set(120 + 760 * Math.exp(-t * 2.6), sr); let v = A[ch].run(n) * 2.9 * env(t, 0.004, 0.13) + deepHit(t, 30, 44, 7, 0.006, 0.6) * 0.8 + deepHit(t, 62, 70, 9, 0.005, 0.34) * 0.5 + B[ch].run(n) * 6.5 * env(t, 0.02, 0.85) * roll;
    v += deepHit(t - 0.62, 27, 16, 5, 0.09, 0.42) * 0.42 + deepHit(t - 1.12, 25, 9, 5, 0.1, 0.34) * 0.2;      // the gas bubble shrinks and bursts out again, twice
    for (const [at, g, f] of thuds) v += deepHit(t - at, f, 20, 20, 0.008, 0.09) * g; return v; }; }, 0.86],
  // a depth charge close by: click, slam, ringing steel, rushing water
  charge: [5, (sr) => { const A = soft(sr, 2), B = soft(sr, 3), w = [new Bp(620, 0.7, sr), new Bp(540, 0.7, sr)], slow = new Lp(4, sr); let roll = 1; return (t, ch) => { const n = W(), u = t - 0.06; if (!ch) roll = 1 + slow.run(W()) * 18; A[ch].set(260 + 3200 * Math.exp(-Math.max(0, u) * 20), sr); B[ch].set(130 + 800 * Math.exp(-Math.max(0, u) * 3.4), sr); let v = t < 0.03 ? w[ch].run(n) * 0.35 * Math.sin(Math.PI * t / 0.03) : w[ch].run(n) * 0.16 * env(u - 0.2, 0.3, 0.8); if (u > 0) v += A[ch].run(n) * 2.6 * env(u, 0.003, 0.09) + deepHit(u, 34, 52, 9, 0.005, 0.42) * 0.9 + deepHit(u, 70, 80, 10, 0.005, 0.26) * 0.5 + ring(u * (ch ? 1.004 : 1), HULL) * 0.16 * Math.min(1, u * 200) + B[ch].run(n) * 5 * env(u, 0.02, 0.6) * roll + deepHit(u - 0.5, 29, 14, 6, 0.08, 0.3) * 0.3; return v; }; }, 0.86],
  // a ship tearing itself apart on the way down
  breakup: [9, (sr) => { const ev = Array.from({ length: 13 }, (_, i) => ({ at: i * 0.55 + Math.random() * 0.8, f: rand(55, 190), d: rand(0.7, 1.9), k: rand(-0.5, 0.25), g: rand(0.2, 0.55), p: rand(0.2, 0.8), ph: 0 })), pop = Array.from({ length: 30 }, () => [Math.random() * 8, rand(0.1, 0.6), Math.random()]), b = [new Lp(110, sr), new Lp(110, sr)], q = [new Bp(330, 3, sr), new Bp(330, 3, sr)]; return (t, ch) => { let v = b[ch].run(W()) * 2.4 * Math.min(1, t) * Math.exp(-t / 5), g = 0; for (const e of ev) { const u = t - e.at; if (u < 0 || u > e.d) continue; const f = e.f * (1 + e.k * u + 0.05 * Math.sin(u * 23)); if (!ch) e.ph += f / sr; const s = ((e.ph % 1) * 2 - 1) * Math.sin(Math.PI * u / e.d); g += s * e.g * (0.7 + 0.3 * Math.sin(u * 61 + e.at)) * (ch ? e.p : 1 - e.p) * 2; } v += q[ch].run(g) * 0.9 + g * 0.1; for (const [at, a, p] of pop) { const u = t - at; if (u > 0 && u < 0.2) v += (W() * Math.exp(-u * 45) * 0.5 + Math.sin(TAU * 120 * u) * Math.exp(-u * 30)) * a * (ch ? p : 1 - p); } return Math.tanh(v) * 0.7; }; }],
  // water slug, tube jolt, then the weapon's motor fading away
  tube: [4.6, (sr) => { const a = [new Bp(420, 0.9, sr), new Bp(380, 0.9, sr)], b = [new Lp(120, sr), new Lp(120, sr)], c = [new Lp(3200, sr), new Lp(3200, sr)]; let ph = 0; return (t, ch) => { const n = W(), clunk = ring(t, [[210, 0.05, 0.7], [470, 0.04, 0.4], [1310, 0.03, 0.2]]) * (t < 0.3 ? 1 : 0), u = t - 0.16; a[ch].set(300 + 900 * Math.exp(-Math.max(0, u) * 4), 0.9, sr); const whoosh = a[ch].run(n) * env(u, 0.03, 0.42) * 1.5 + c[ch].run(n) * 0.3 * env(u, 0.01, 0.16), slam = Math.sin(TAU * 38 * Math.max(0, u)) * env(u, 0.01, 0.3) * 1.1 + b[ch].run(n) * 4 * env(u, 0.04, 0.7), m = t - 0.9; if (!ch) ph += (250 + 180 * (1 - Math.exp(-Math.max(0, m) * 2))) / sr; const mot = m > 0 ? (Math.sin(TAU * ph) + 0.5 * Math.sin(TAU * ph * 2.01) + 0.3 * Math.sin(TAU * ph * 3.02)) * Math.min(1, m * 3) * Math.exp(-m / 1.2) * 0.13 : 0; return Math.tanh(clunk + whoosh + slam + mot) * 0.8; }; }],
  // booster ignition above the surface, then the roar running away
  rocket: [7, (sr) => { const a = [new Lp(1800, sr), new Lp(1800, sr)], b = [new Lp(160, sr), new Lp(160, sr)], m = new Lp(13, sr); let am = 0; return (t, ch) => { const n = W(); if (!ch) am = 1 + m.run(W()) * 9; const far = 1 / (1 + t * t * 0.22); a[ch].set(260 + 2600 * far, sr); return Math.tanh((a[ch].run(n) * 1.9 * am * env(t, 0.06, 2.6) + b[ch].run(n) * 5.5 * env(t, 0.05, 2.1) + n * 0.5 * env(t, 0.002, 0.05) + Math.sin(TAU * 44 * t) * env(t, 0.01, 0.35) * 0.8) * (0.35 + far)) * 0.75; }; }],
  // the diving klaxon
  klaxon: [2.9, (sr) => { const q = [new Bp(760, 1.3, sr), new Bp(760, 1.3, sr)]; let ph = 0; return (t, ch) => { const u = t % 1.45, on = u < 1.05 ? Math.min(1, u * 30) * Math.min(1, (1.05 - u) * 14) : 0, f = u < 0.2 ? 210 + u * 1100 : u < 0.82 ? 425 : 425 - (u - 0.82) * 950; if (!ch) ph += f / sr; const s = Math.sign(Math.sin(TAU * ph)) * 0.5 + ((ph * 2 % 1) * 2 - 1) * 0.5; return (q[ch].run(s * on) * 1.1 + s * on * 0.12) * 0.5; }; }],
  // general alarm: the fast electronic gong of a modern warship
  battle: [4.2, () => (t) => { const u = t % 0.3, n = Math.floor(t / 0.3); return n > 12 ? 0 : (Math.sin(TAU * 590 * u) + 0.55 * Math.sin(TAU * 1182 * u) + 0.35 * Math.sin(TAU * 1631 * u) + 0.15 * Math.sin(TAU * 2790 * u)) * Math.min(1, u * 300) * Math.exp(-u * 8) * 0.32; }],
  hatch: [1.3, (sr) => { const a = [new Lp(1900, sr), new Lp(1900, sr)]; return (t, ch) => { let v = 0; for (const [at, g, k] of [[0, 0.5, 1.5], [0.13, 0.35, 1.9], [0.34, 1, 1]]) { const u = t - at; if (u > 0) v += g * (ring(u, [[128 * k, 0.12, 0.7], [302 * k, 0.1, 0.45], [641 * k, 0.07, 0.3], [1377 * k, 0.05, 0.16]]) + a[ch].run(W()) * Math.exp(-u * 45) * 0.6); } return Math.tanh(v) * 0.7; }; }],
  groan: [3.2, (sr) => { const f0 = 62, q = [new Bp(210, 4, sr), new Bp(240, 4, sr)]; let ph = 0, j = 0; const s = new Lp(9, sr); return (t, ch) => { if (!ch) { j = s.run(W()) * 7; ph += f0 * (1 + 0.5 * Math.sin(t * 1.9) + j * 0.35) / sr; } const stick = (ph % 1) < 0.16 ? 1 : -0.2; return (q[ch].run(stick) * 1.5 + stick * 0.06) * Math.sin(Math.PI * t / 3.2) ** 1.4 * (0.75 + j) * 0.6; }; }],
};
// hull reverb: short, metallic. Sea reverb: long and dark.
function impulse(c, sec, lp, modes) { const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), f = new Lp(lp, c.sampleRate); for (let i = 0; i < n; i++) { const t = i / c.sampleRate; f.set(lp * Math.exp(-t / sec * 2.2) + 120, c.sampleRate); d[i] = f.run(W()) * Math.exp(-t / sec * 5.5); } for (const [t, g] of modes) { const i = Math.floor((t + ch * 0.0013) * c.sampleRate); if (i < n) d[i] += g; } } return b; }

export class Sound {
  constructor() { this.buf = {}; this.clips = new Map(); this.queue = []; this.talking = null; this.hold = 0; this.voices = true; this.loud = 100; this.onSay = null; this.nextChat = 0; }
  start() {
    if (this.c) return this.c.resume();
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.c = new A(), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.out = G(this.muted ? 0 : 0.8 * this.loud / 100); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22; // the compressor lifts everything afterwards, so it is taken back, and whatever is still too loud is rounded off gently instead of being cut flat
    const back = G(1), lim = c.createDynamicsCompressor(), edge = c.createWaveShaper(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.16; edge.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); }); const half = G(0.5); this.out.connect(comp); comp.connect(back).connect(lim).connect(half).connect(edge).connect(c.destination);
    this.fx = G(1, this.out); this.talk = G(1.35, this.out); this.crew = G(1.5, this.out); this.back = G(0.5, this.out);
    const R = (sec, lp, m, g) => { const v = c.createConvolver(); v.buffer = impulse(c, sec, lp, m); v.connect(G(g, this.out)); return v; };
    this.room = R(0.75, 5200, [[0.007, 0.5], [0.013, 0.36], [0.021, 0.3], [0.034, 0.2]], 0.55); this.deep = R(4.5, 900, [[0.31, 0.2], [0.7, 0.12]], 0.9);
    // intercom: a narrower band through a good speaker, without overdrive: that made the men sound hoarse
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), pk = c.createBiquadFilter(), ws = c.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 230; lp.type = 'lowpass'; lp.frequency.value = 4300; pk.type = 'peaking'; pk.frequency.value = 1500; pk.gain.value = 2.5; ws.oversample = '4x'; ws.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1; return Math.tanh(x * 0.9) * 0.95; }); hp.connect(ws); ws.connect(pk); pk.connect(lp); lp.connect(this.talk); lp.connect(G(0.22, this.room)); this.radio = hp;
    const n = this.noiseBuf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = W();
    this.engine = this.loop(150, 'lowpass', 1.5); this.sea = this.loop(420, 'lowpass', 0.4); this.leak = this.loop(2600, 'bandpass', 0.7); this.fire = this.loop(900, 'bandpass', 0.6); this.vent = this.loop(640, 'bandpass', 0.5); this.steam = this.loop(5200, 'bandpass', 0.8); this.rain = this.loop(3400, 'bandpass', 0.35); this.patter = this.loop(900, 'lowpass', 0.5);
    // destroyer propellers: noise chopped by the blades
    this.screw = this.loop(210, 'bandpass', 0.9); const am = G(0, this.out); this.screw.g.disconnect(); this.screw.g.connect(am); this.blade = c.createOscillator(); this.blade.type = 'sine'; this.blade.frequency.value = 5; const k = G(0.5); this.blade.connect(k).connect(am.gain); am.gain.value = 0.5; this.blade.start();
    const osc = (type, f, lpF) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const l = c.createBiquadFilter(); l.frequency.value = lpF; const g = G(0, this.fx); o.connect(l).connect(g); o.start(); return { f: o.frequency, g }; };
    this.motor = osc('sawtooth', 42, 130); this.whine = osc('triangle', 820, 2400); this.hum = osc('sawtooth', 60, 190);
    // bake big sounds one per pause, so starting the game never stutters
    const names = Object.keys(BAKE), step = () => { const k2 = names.shift(); if (!k2) return; this.bake(k2); setTimeout(step, 30); }; setTimeout(step, 60);
    this.pack = Promise.all([fetch('/sound/voice.json').then((r) => r.json()), fetch('/sound/voice.bin').then((r) => r.arrayBuffer())]).then(([index, bin]) => { this.index = index; this.bin = bin; }).catch(() => { this.index = null; });
  }
  bake(k) { if (this.buf[k] || !this.c) return this.buf[k]; const c = this.c, sr = c.sampleRate, [sec, make, top] = BAKE[k], n = Math.floor(sec * sr), b = c.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1), f = make(sr); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, (n - i) / (sr * 0.2)); L[i] = f(t, 0) * e; R[i] = f(t, 1) * e; } if (top) { let m = 0; for (const d of [L, R]) for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (const d of [L, R]) for (let i = 0; i < n; i++) d[i] *= top / m; } return this.buf[k] = b; }
  /** Play a baked sound. wet: how much of it echoes through the hull or the sea */
  play(k, vol = 1, { rate = 1, pan = 0, lp = 0, room = 0.25, deep = 0, at = 0 } = {}) {
    const c = this.c; if (!c) return; const b = this.bake(k), s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; let n = s; if (lp) { const f = c.createBiquadFilter(); f.frequency.value = lp; n.connect(f); n = f; } if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; } n.connect(g); g.connect(this.fx); const send = (to, v) => { const q = c.createGain(); q.gain.value = v; g.connect(q).connect(to); }; if (room) send(this.room, room); if (deep) send(this.deep, deep); s.start(c.currentTime + at);
  }
  /** 0..1: asleep, everything far away */
  hush(v) { if (this.c && !this.muted) this.out.gain.setTargetAtTime(0.8 * (this.loud || 100) / 100 * (1 - 0.72 * v), this.c.currentTime, 0.1); }
  mute(v) { this.muted = v; if (this.c) this.out.gain.setTargetAtTime(v ? 0 : 0.8 * (this.loud || 100) / 100, this.c.currentTime, 0.05); }
  loop(f, type, q) { const c = this.c, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(0, Math.random() * 2); return { b, g }; }
  noise(f0, f1, dur, vol, type = 'lowpass', at = 0, to = null) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noiseBuf; const b = c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(to || this.fx); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
  tone(f0, f1, dur, vol, type = 'sine', at = 0, to = null, a = 0.01) { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.fx); if (to) g.connect(to); o.start(t); o.stop(t + dur + 0.05); }

  // ---------- effects ----------
  ping(v = 1, own = true) { if (!this.c) return; const f = own ? 1180 : 3150; this.tone(f, f * 0.96, own ? 1.1 : 0.5, 0.17 * v, 'sine', 0, this.deep, 0.004); this.tone(f * 1.007, f * 0.97, own ? 0.8 : 0.35, 0.08 * v, 'triangle', 0, this.deep, 0.004); if (own) this.tone(f * 0.985, f * 0.95, 0.7, 0.035 * v, 'sine', 0.9, this.deep, 0.05); }
  seeker(v, f = 2100) { this.tone(f, f * 1.02, 0.055, 0.1 * v, 'sine', 0, this.deep, 0.003); }
  boom(v = 1) { if (this.again('blast')) v *= 0.45; this.play('blast', clamp(0.25 + v * 1.05, 0.3, 1.3), { deep: 0.3, room: 0.14, rate: rand(0.94, 1.05), lp: v > 0.75 ? 0 : 400 + v * 3600 }); }
  /** The same big sound twice within a moment only piles up */
  again(k) { const t = this.c?.currentTime ?? 0, l = (this.lastBig ??= {}), q = t - (l[k] ?? -9) < 0.18; l[k] = t; return q; }
  charge(v = 1, pan = 0) { if (this.again('charge')) v *= 0.5; this.play('charge', clamp(0.25 + v * 1.05, 0.3, 1.3), { pan, deep: 0.28, room: 0.2, rate: rand(0.9, 1.1), lp: v > 0.7 ? 0 : 400 + v * 4200 }); if (v > 0.55) { this.play('groan', 0.35, { at: 0.5, rate: rand(0.9, 1.5) }); for (let i = 0; i < 5; i++) this.noise(2600, 900, 0.05, 0.08, 'bandpass', 0.3 + Math.random() * 1.6, this.room); } }
  hitHull(v = 1) { this.play('charge', Math.min(1, v) * (this.again('charge') ? 0.5 : 0.9), { room: 0.3, rate: 0.85 }); }
  gun() { this.noise(2600, 90, 0.5, 0.5); this.tone(130, 40, 0.3, 0.5); this.noise(500, 60, 1.6, 0.25, 'lowpass', 0.05); }
  launch() { this.play('tube', 1, { room: 0.5, deep: 0.15 }); }
  rocket(v = 1) { this.play('rocket', v, { room: 0.25, lp: v < 0.9 ? 1400 : 0 }); }
  breakup(v = 0.6) { this.play('breakup', v, { deep: 0.6, room: 0.15, lp: 2200 }); }
  creak() { this.play('groan', 0.42, { rate: rand(0.75, 1.7), pan: rand(-0.8, 0.8), room: 0.7 }); }
  /** A short circuit: dry crackle, no bang */
  zap(v = 1) { for (let i = 0; i < 4; i++) this.noise(5200 + Math.random() * 2200, 2600, 0.03 + Math.random() * 0.04, 0.5 * v, 'bandpass', i * 0.045 + Math.random() * 0.03); this.tone(100, 96, 0.14, 0.05 * v, 'triangle', 0, this.room); }
  /** A boot and a hand on a steel rung */
  rung(v = 1) { const f = rand(0.9, 1.12); this.noise(1500, 260, 0.06, 0.16 * v, 'bandpass', 0, this.room); this.tone(233 * f, 214 * f, 0.16, 0.07 * v, 'triangle', 0, this.room); this.tone(702 * f, 690 * f, 0.1, 0.022 * v, 'sine', 0.004, this.room); this.noise(420, 130, 0.09, 0.14 * v, 'lowpass', 0.11, this.fx); }
  clunk(v = 1) { this.noise(900, 120, 0.13, 0.35 * v, 'lowpass', 0, this.fx); this.tone(190, 85, 0.14, 0.26 * v, 'triangle', 0, this.room); this.tone(612, 590, 0.09, 0.06 * v, 'triangle', 0, this.room); }
  hatch(v = 1) { this.play('hatch', 0.75 * v, { room: 0.7 }); }
  klaxon() { this.play('klaxon', 0.5, { room: 0.6, lp: 3600 }); }
  bell() { this.tone(1560, 1540, 0.5, 0.1, 'sine', 0, this.room); this.tone(2350, 2320, 0.3, 0.05, 'sine', 0, this.room); }
  blip(f = 720) { this.tone(f, f * 1.02, 0.05, 0.07, 'triangle'); }
  deny() { this.tone(210, 150, 0.2, 0.1, 'square'); }
  good() { [880, 1174].forEach((f, i) => this.tone(f, f, 0.14, 0.06, 'sine', i * 0.09)); }
  alarm() { this.play('battle', 0.75, { room: 0.7 }); }
  step(wet) { if (wet) return this.noise(1500, 300, 0.16, 0.12, 'bandpass'); this.noise(rand(420, 620), 110, 0.07, 0.15, 'lowpass', 0, this.fx); this.tone(rand(150, 190), 90, 0.06, 0.05, 'triangle', 0, this.room); if (Math.random() < 0.25) this.noise(3200, 2400, 0.03, 0.03, 'bandpass', 0.03); }
  /** A hydraulic motor: whine that runs up, holds and stops with a knock */
  hydraulic(dur = 3, v = 1) { this.noise(420, 620, dur, 0.16 * v, 'bandpass', 0, this.fx); this.tone(96, 142, dur, 0.09 * v, 'sawtooth', 0, this.room); this.tone(388, 566, dur, 0.03 * v, 'triangle', 0, this.room); setTimeout(() => this.clunk(0.6 * v), dur * 1000); }
  hiss() { this.noise(3800, 500, 2.6, 0.35, 'bandpass'); this.noise(900, 200, 3.4, 0.25, 'lowpass', 0.1); }

  // ---------- voices ----------
  /** One line at a time. pri 0 small talk, 1 reports, 2 combat, 3 emergencies (clears lesser lines). */
  say(keys, pri = 1, { radio, wait = 7 } = {}) {
    if (!this.index || !this.c || !this.voices) return; keys = (Array.isArray(keys) ? keys : [keys]).filter((k) => this.index[k]); if (!keys.length) return;
    const now = this.c.currentTime; if (this.hold > now && pri < 3 && wait < 3) return; if (pri >= 2) this.queue = this.queue.filter((q) => q.pri >= pri); if (this.queue.length > 3) { if (pri === 0) return; const i = this.queue.findIndex((q) => q.pri < pri); if (i < 0) return; this.queue.splice(i, 1); }
    this.queue.push({ keys, pri, radio: radio ?? /^(sonar|torp|eng|hand)/.test(keys[0]), till: now + wait }); if (pri >= 3 && this.talking && this.talking.pri < 2) { this.talking.stop(); this.talking = null; } this.pump();
  }
  /** A word that must land on time: countdown, "Impact!", cheers. */
  shout(key, { vol = 1, radio = false, pan = 0, at = 0, caption = true, hold = 0 } = {}) { if (!this.index?.[key] || !this.voices) return; if (hold) { this.hold = this.c.currentTime + hold; this.queue = this.queue.filter((q) => q.pri >= 3); if (this.talking && this.talking.pri < 3) { this.talking.stop(); this.talking = null; } } if (caption) this.onSay?.(key.split('/')[0], this.index[key][2]); this.clip(key).then((b) => b && this.voice(b, { vol, radio, pan, at })); }
  async clip(key) { let p = this.clips.get(key); if (!p) { const [o, n] = this.index[key]; p = this.c.decodeAudioData(this.bin.slice(o, o + n)).catch(() => null); this.clips.set(key, p); } return p; }
  voice(b, { vol = 1, radio = false, pan = 0, at = 0, bus = null, lp = 0, rate = 1 } = {}) { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; let n = s; if (lp) { const f = c.createBiquadFilter(); f.frequency.value = lp; n.connect(f); n = f; } if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; } n.connect(g); if (radio) g.connect(this.radio); else { g.connect(bus || this.talk); const r = c.createGain(); r.gain.value = bus ? 0.5 : 0.3; g.connect(r).connect(this.room); } s.start(c.currentTime + at); return s; }
  async pump() {
    if (this.talking || !this.queue.length) return; const c = this.c, held = this.hold - c.currentTime; if (this.human && this.queue[0].pri < 2) { clearTimeout(this.later); this.later = setTimeout(() => this.pump(), 350); return; } if (held > 0 && this.queue[0].pri < 3) { clearTimeout(this.later); this.later = setTimeout(() => this.pump(), held * 1000 + 30); return; } const q = this.queue.shift(); if (c.currentTime > q.till) return this.pump(); let dead = false, cur = null; this.talking = { pri: q.pri, stop: () => { dead = true; try { cur?.stop(); } catch { /* already over */ } } }; const me = this.talking;
    this.back.gain.setTargetAtTime(0.3, c.currentTime, 0.08); if (q.radio) this.noise(2400, 1800, 0.045, 0.09, 'bandpass');
    this.onSay?.(q.keys[0].split('/')[0], q.keys.map((k) => this.index[k][2]).join(' '));
    for (const k of q.keys) { const b = await this.clip(k); if (dead) break; if (!b) continue; cur = this.voice(b, { radio: q.radio }); await new Promise((r) => setTimeout(r, b.duration * 1000 + 40)); if (dead) break; }
    if (this.talking === me) { this.talking = null; if (q.radio) this.noise(1900, 1500, 0.05, 0.06, 'bandpass'); this.back.gain.setTargetAtTime(0.5, c.currentTime, 0.3); setTimeout(() => this.pump(), q.pri >= 2 ? 60 : 220); }
  }
  /** The rest of the crew talking over each other around you. */
  murmur(kind, vol = 0.5) { if (!this.index || !this.voices || this.human) return; const list = (this.kinds ??= {})[kind] ??= Object.keys(this.index).filter((k) => k.startsWith(kind + '/')); let k = list[Math.floor(Math.random() * list.length)]; if (k === this.lastChat) k = list[(list.indexOf(k) + 1) % list.length]; this.lastChat = k; this.clip(k).then((b) => b && this.voice(b, { vol: vol * rand(0.55, 1), pan: rand(-0.9, 0.9), bus: this.back, lp: rand(1500, 4200), rate: rand(0.95, 1.05), radio: Math.random() < 0.2 })); }
  cheer(n = 9) { if (!this.index || !this.voices) return; const list = (this.kinds ??= {}).cheer ??= Object.keys(this.index).filter((k) => k.includes('cheer')); for (let i = 0; i < n; i++) { const k = list[Math.floor(Math.random() * list.length)]; this.clip(k).then((b) => b && this.voice(b, { vol: rand(0.3, 0.75), pan: rand(-0.9, 0.9), at: Math.random() ** 1.5 * 1.1, bus: this.talk, lp: rand(2500, 7000), rate: rand(0.93, 1.07) })); } for (let i = 0; i < 16; i++) this.noise(1500, 900, 0.05, rand(0.04, 0.12), 'bandpass', 0.4 + i * 0.13 + Math.random() * 0.1, this.room); }

  // ---------- every frame ----------
  update(o) { if (!this.c) return; const t = this.c.currentTime, set = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k), sp = Math.abs(o.speed), I = o.inside, aft = I ? clamp(1 - Math.abs(o.z - 12.5) / 7, 0, 1) : 0, ctl = I ? clamp(1 - Math.abs(o.z + 4) / 7, 0, 1) : 0, q = o.silent ? 0.35 : 1, p = o.dead ? 0.1 : 1;
    set(this.engine.g.gain, I ? (0.045 + sp * 0.02 + aft * 0.12) * (o.silent ? 0.5 : 1) : 0.02); set(this.motor.g.gain, I ? (o.silent ? 0.01 : 0.03 + sp * 0.012) : 0.01); set(this.motor.f, 30 + sp * 6); set(this.whine.g.gain, aft * (0.006 + sp * 0.0022) * q); set(this.whine.f, 620 + sp * 75); set(this.hum.g.gain, I ? (0.014 + ctl * 0.01) * p : 0); set(this.vent.g.gain, I ? (0.03 + ctl * 0.016) * q * p : 0); set(this.steam.g.gain, aft * 0.022 * q);
    { const r = o.deep ? 0 : o.rain || 0; set(this.rain.g.gain, r * 0.075, 0.5); set(this.patter.g.gain, r * 0.05, 0.5); }
    set(this.sea.g.gain, I ? (o.deep ? 0.045 : 0.035) : 0.15); set(this.sea.b.frequency, I ? 190 : 620); set(this.leak.g.gain, o.leak * 0.16); set(this.fire.g.gain, o.fire * 0.3);
    set(this.screw.g.gain, o.screw * 1.5); set(this.blade.frequency, 2.5 + o.blade * 0.45); this.fx.gain.setTargetAtTime(this.human ? 0.6 : this.talking ? 0.82 : 1, t, 0.1);
    if (ctl > 0.3 && Math.random() < 0.012 * ctl * p) this.tone([1900, 2400, 1250, 2900][Math.floor(Math.random() * 4)], 1900, rand(0.03, 0.09), rand(0.006, 0.016), 'sine', 0, this.room); }
}
