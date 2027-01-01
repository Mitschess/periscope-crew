// Runs on the browser's audio thread: cuts the microphone into 20 ms pieces at 16 kHz and measures how loud each one is.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.k = 0; this.a = 0; this.out = new Int16Array(320); this.n = 0; this.sum = 0; }
  process([[x]]) {
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      while (this.k < 1) {                     // k: where the next sample falls between the old one and the new one
        const v = this.a + (x[i] - this.a) * this.k; this.sum += v * v; this.out[this.n++] = Math.max(-1, Math.min(1, v)) * 32767; this.k += this.ratio;
        if (this.n === 320) { this.port.postMessage({ r: Math.sqrt(this.sum / 320), p: this.out }, [this.out.buffer]); this.out = new Int16Array(320); this.n = 0; this.sum = 0; }
      }
      this.k--; this.a = x[i];
    }
    return true;
  }
}
registerProcessor('mic', Mic);
