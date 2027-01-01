// Speech at 16 kHz packed into 4 bits a sample (IMA ADPCM). Every packet carries its own starting state, so a lost one never spoils the next.
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const GROW = [-1, -1, -1, -1, 2, 4, 6, 8], clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const next = (s, k) => { const l = STEP[s.i]; let d = l >> 3; if (k & 4) d += l; if (k & 2) d += l >> 1; if (k & 1) d += l >> 2; s.p = clamp(k & 8 ? s.p - d : s.p + d, -32768, 32767); s.i = clamp(s.i + GROW[k & 7], 0, 88); return s.p; };
export const fresh = () => ({ p: 0, i: 0 });
/** pcm: Int16Array with an even length. Result: 3 bytes of state, then two samples in every byte. */
export function pack(pcm, s) {
  const o = new Uint8Array(3 + (pcm.length >> 1)); new DataView(o.buffer).setInt16(0, s.p, true); o[2] = s.i;
  for (let n = 0; n < pcm.length; n++) {
    let d = pcm[n] - s.p, k = 0, l = STEP[s.i]; if (d < 0) { k = 8; d = -d; }
    if (d >= l) { k |= 4; d -= l; } l >>= 1; if (d >= l) { k |= 2; d -= l; } l >>= 1; if (d >= l) k |= 1;
    next(s, k); o[3 + (n >> 1)] |= n & 1 ? k << 4 : k;
  }
  return o;
}
export function unpack(b) {
  const s = { p: b[0] | b[1] << 8, i: Math.min(88, b[2]) }, o = new Float32Array((b.length - 3) * 2); if (s.p > 32767) s.p -= 65536;
  for (let n = 0; n < o.length; n++) o[n] = next(s, n & 1 ? b[3 + (n >> 1)] >> 4 : b[3 + (n >> 1)] & 15) / 32768;
  return o;
}
