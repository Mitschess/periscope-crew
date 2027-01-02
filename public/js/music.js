// The music of the main menu, played live by the code: low strings in D minor, a soft pulse, a lonely horn, and far behind it the sea, the hull and a sonar.
// It is written a few seconds ahead all the time and fades when the boat leaves.
const BPM = 58, BEAT = 60 / BPM, BAR = BEAT * 4, PI2 = Math.PI * 2, hz = (n) => 440 * Math.pow(2, (n - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
// each bar: bass note, chord. Eight bars make one verse
const VERSE = [[38, [50, 57, 62, 65]], [38, [50, 57, 62, 64]], [34, [50, 53, 58, 65]], [34, [50, 53, 58, 62]], [43, [50, 55, 58, 62]], [43, [50, 55, 58, 64]], [33, [52, 57, 62, 64]], [33, [49, 52, 57, 64]]];
// the horn: [beat in the verse, note, beats]
const SONG = [
  [],
  [[0, 62, 3], [3, 65, 1], [4, 64, 3.5], [8, 62, 2], [10, 60, 2], [12, 58, 3.5], [16, 55, 2], [18, 58, 2], [20, 62, 3.5], [24, 64, 3], [27, 62, 1], [28, 61, 3.5]],
  [[2, 69, 2], [4, 67, 1], [5, 65, 1], [6, 64, 2], [8, 65, 4], [12, 70, 2], [14, 69, 2], [16, 67, 3], [19, 65, 1], [20, 64, 1.5], [22, 62, 2], [24, 69, 4], [28, 69, 1.5], [30, 73, 1.8]],
  [[1, 74, 3], [4, 72, 1.5], [6, 69, 2], [8, 70, 3], [11, 69, 1], [12, 65, 3.5], [16, 67, 2], [18, 70, 2], [20, 69, 1], [21, 67, 1], [22, 64, 2], [24, 62, 3.5], [28, 61, 1.5], [30, 57, 2]],
];
export class Music {
  /** sound: the game's own sounds, they share one audio context. want: should it play now? */
  constructor(sound, want, vol = 70) { this.s = sound; this.want = want; this.vol = vol; this.on = false; if (sound) setInterval(() => this.look(), 180); }
  look() {
    const c = this.s.c, go = !!this.want() && this.vol > 0 && !this.s.muted && !document.hidden; if (!c || c.state !== 'running') return; if (go && !this.out) this.build(c); if (!this.out) return;
    if (go !== this.on) { this.on = go; const t = c.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(go ? this.vol / 100 : 0, t, go ? 1.4 : this.want() ? 0.15 : 1.1); if (go && (!this.next || this.next < t)) { this.next = t + 0.25; this.bar = 0; } } if (this.on) { this.plan(c.currentTime + 2.5); this.level(); }
  }
  level() { const v = this.vol / 100; if (v !== this.was) { this.was = v; this.out.gain.setTargetAtTime(v, this.out.context.currentTime, 0.3); } }
  build(c) {
    const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }; this.c = c; this.out = G(0); const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 4; lim.attack.value = 0.01; lim.release.value = 0.3; this.out.connect(lim); lim.connect(c.destination); this.dry = G(0.62, this.out);
    const n = Math.floor(c.sampleRate * 5.5), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, a = 1 - Math.exp(-PI2 * (4200 * Math.exp(-t * 1.1) + 260) / c.sampleRate); y += ((Math.random() * 2 - 1) - y) * a; d[i] = y * Math.exp(-t * 1.25) * Math.min(1, t / 0.02); } } this.hall = c.createConvolver(); this.hall.buffer = b; this.hall.connect(G(0.85, this.out));
    const N = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = N.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = N;
    // the sea and the machines: always there, slowly swelling
    const bed = (f, type, q, v, wob, rate) => { const s = c.createBufferSource(), F = c.createBiquadFilter(), g = G(v, this.dry), o = c.createOscillator(), k = G(v * wob); s.buffer = N; s.loop = true; F.type = type; F.frequency.value = f; F.Q.value = q; o.frequency.value = rate; o.connect(k).connect(g.gain); s.connect(F).connect(g); s.start(); o.start(); }; bed(120, 'lowpass', 0.5, 0.34, 0.5, 0.07); bed(420, 'bandpass', 0.4, 0.05, 0.7, 0.043);
    for (const [f, v, lp] of [[36.71, 0.2, 110], [36.9, 0.2, 110], [73.42, 0.09, 240], [110.2, 0.03, 300]]) { const o = c.createOscillator(), F = c.createBiquadFilter(), g = G(v, this.dry); o.type = 'sawtooth'; o.frequency.value = f; F.frequency.value = lp; o.connect(F).connect(g); o.start(); }
  }
  note(t, f, len, v, { type = 'sawtooth', lp = 800, lp2 = lp, a = 0.05, r = 0.4, wet = 0.5, det = 0, pan = 0, vib = 0, q = 0.3 } = {}) {
    const c = this.c, o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), w = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; F.frequency.setValueAtTime(lp, t); F.frequency.linearRampToValueAtTime(lp2, t + len); F.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + len)); g.gain.setTargetAtTime(0, Math.max(t + a, t + len), r / 3); p.pan.value = pan; w.gain.value = wet;
    if (vib) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = 4.8; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(vib, t + Math.min(len, 1.6)); l.connect(k).connect(o.detune); l.start(t); l.stop(t + len + r * 2); } o.connect(F).connect(g).connect(p); p.connect(this.dry); p.connect(w).connect(this.hall); o.start(t); o.stop(t + Math.max(a, len) + r * 2);
  }
  drum(t, v) { const c = this.c, o = c.createOscillator(), g = c.createGain(), w = c.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95); w.gain.value = 0.35; o.connect(g); g.connect(this.dry); g.connect(w).connect(this.hall); o.start(t); o.stop(t + 1); }
  tick(t, v, pan) { const c = this.c, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise; F.type = 'bandpass'; F.frequency.value = 5200; F.Q.value = 1.4; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); p.pan.value = pan; s.connect(F).connect(g).connect(p); p.connect(this.dry); p.connect(this.hall); s.start(t, Math.random() * 3); s.stop(t + 0.08); }
  sonar(t, v) { this.note(t, 1244.5, 0.05, v, { type: 'sine', lp: 6000, a: 0.004, r: 1.2, wet: 2.4, pan: -0.25 }); this.note(t + 1.55, 1241, 0.05, v * 0.24, { type: 'sine', lp: 3000, a: 0.004, r: 1.2, wet: 2.4, pan: 0.5 }); }
  creak(t) { const f = rnd(72, 120); this.note(t, f, 1.1, 0.05, { lp: 420, lp2: 190, a: 0.3, r: 0.9, wet: 1.6, pan: rnd(-0.7, 0.7), vib: 70, q: 5 }); this.note(t + 0.5, f * 1.52, 0.7, 0.022, { lp: 900, lp2: 300, a: 0.2, r: 0.8, wet: 1.6, pan: rnd(-0.7, 0.7), vib: 90, q: 6 }); }
  /** Writes whole bars until the time t is covered */
  plan(until) {
    while (this.next < until) {
      const t = this.next, n = this.bar++, i = n % 8, verse = Math.floor(n / 8) % 5, [bass, chord] = VERSE[i], rise = Math.min(1, n / 10), full = verse > 0 && verse < 4;
      chord.forEach((k, j) => { for (const s of [-1, 1]) this.note(t, hz(k), BAR * 0.96, 0.021 * (0.5 + rise * 0.5), { lp: 320, lp2: 620 + 260 * rise, a: 1.5, r: 2.2, wet: 0.7, det: s * 7, pan: s * (0.25 + j * 0.15) }); });
      if (i % 2 === 0) for (const s of [-5, 5]) this.note(t, hz(bass), BAR * 2 - 0.4, 0.075, { lp: 190, lp2: 260, a: 0.7, r: 1.4, wet: 0.3, det: s });
      if (n > 1) for (let b = 0; b < 8; b++) { const v = (0.045 + 0.03 * (b % 4 === 0)) * (0.45 + 0.55 * rise) * (full ? 1 : 0.7); this.note(t + b * BEAT / 2, hz(bass + 12 + (b % 8 === 6 && i % 2 ? 3 : b % 4 === 3 ? 7 : 0)), 0.09, v, { lp: 420 + 380 * rise * (0.5 + 0.5 * Math.sin(n * 0.7)), lp2: 180, a: 0.008, r: 0.28, wet: 0.35, pan: b % 2 ? 0.18 : -0.18, q: 2.2 }); if (full && b % 2) this.tick(t + b * BEAT / 2, 0.03 + 0.02 * (b === 7), b % 4 === 1 ? 0.4 : -0.4); }
      if (n > 1) { this.drum(t, 0.5); this.drum(t + BEAT * 0.45, 0.2); if (full) this.drum(t + BEAT * 2.5, 0.28); }
      const song = SONG[Math.min(verse, 3) * (verse < 4 ? 1 : 0)]; for (const [b, k, l] of song) if (Math.floor(b / 4) === i) { const at = t + (b % 4) * BEAT, high = verse === 3 ? 0.9 : 1; for (const s of [-4, 4]) this.note(at, hz(k), l * BEAT * 0.92, 0.05 * high, { lp: 420, lp2: 980, a: 0.16, r: 0.7, wet: 1, det: s, vib: 9, pan: 0.08 }); this.note(at, hz(k - 12), l * BEAT * 0.92, 0.035, { type: 'triangle', lp: 700, a: 0.2, r: 0.7, wet: 0.8, pan: -0.1 }); }
      if (i === 0 || i === 4) this.sonar(t + BEAT * 1, 0.05); if (Math.random() < 0.28) this.creak(t + rnd(0, BAR)); this.next += BAR;
    }
  }
}
