// The speech packer: what comes out must still sound like what went in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, pack, unpack } from '../public/js/adpcm.js';
test('speech survives packing, and a lost packet does not spoil the next', () => {
  const sr = 16000, all = Int16Array.from({ length: sr }, (_, i) => 9000 * (Math.sin(i / sr * 6.283 * 180) + 0.5 * Math.sin(i / sr * 6.283 * 910) + 0.2 * Math.sin(i / sr * 6.283 * 2400)) * (0.6 + 0.4 * Math.sin(i / 1500))), s = fresh(); let noise = 0, loud = 0;
  for (let at = 0, n = 0; at + 640 <= all.length; at += 640, n++) { const part = all.slice(at, at + 640), b = pack(part, s); assert.equal(b.length, 323); if (n < 2 || n % 5 === 0) continue; unpack(b).forEach((v, i) => { const w = part[i] / 32768; noise += (v - w) ** 2; loud += w ** 2; }); }
  assert.ok(10 * Math.log10(loud / noise) > 20, `${(10 * Math.log10(loud / noise)).toFixed(1)} dB`);
});
