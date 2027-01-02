// The weather over the sea. It changes by itself: clouds come up, it rains, a storm passes, the sky clears again.
import { WEATHER } from './world.js';
/** grey: how overcast, rain: how hard it falls, amp: extra height of the waves */
export const SKIES = {
  clear: { grey: 0, rain: 0, amp: 0 }, cloud: { grey: 0.6, rain: 0, amp: 0.12, name: 'Overcast' },
  rain: { grey: 0.85, rain: 0.6, amp: 0.45, name: 'Rain' }, storm: { grey: 1, rain: 1, amp: 1.25, name: 'Storm' },
};
const NEXT = { clear: [['cloud', 0.6], ['rain', 0.4]], cloud: [['rain', 0.5], ['clear', 0.38], ['storm', 0.12]], rain: [['cloud', 0.45], ['clear', 0.3], ['storm', 0.25]], storm: [['rain', 0.65], ['cloud', 0.35]] };
const LAST = { clear: [150, 320], cloud: [80, 190], rain: [110, 240], storm: [90, 170] }, SLOW = 35;
/** What the weather means: its name, the height of the waves and how far you see. The storm of a patrol already has its waves */
export function weather(mood, sky) {
  const W = WEATHER[mood % WEATHER.length]; if (!sky) return W; const own = W.name === 'Storm', k = SKIES[sky.k] ?? SKIES.clear;
  return { name: own || !k.name ? W.name : mood === 4 ? `${k.name} at night` : k.name, amp: W.amp + (own ? 0 : sky.amp), sight: Math.round(W.sight * (own ? 1 : 1 - 0.05 * sky.grey - 0.3 * sky.rain)) };
}
/** The sky of one game. It has its own dice, so that it never disturbs those of the battle */
export class Sky {
  constructor(seed = Math.floor(Math.random() * 1e9)) { this.s = seed >>> 0; this.set('clear'); }
  dice() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  /** This weather, at once */
  set(k) { const q = SKIES[k]; Object.assign(this, { k, grey: q.grey, rain: q.rain, amp: q.amp }); this.wait(); }
  wait() { const [a, b] = LAST[this.k]; this.t = a + (b - a) * this.dice(); }
  /** rough: a patrol in a storm, where it only rains more or less. Returns the new weather when it turns */
  step(dt, rough = false) {
    let turned = ''; if ((this.t -= dt) <= 0) { const was = this.k; if (rough) this.k = this.k === 'storm' ? 'rain' : 'storm'; else { let r = this.dice(); for (const [k, p] of NEXT[was]) { this.k = k; if ((r -= p) <= 0) break; } } this.wait(); turned = this.k; }
    const q = SKIES[this.k], e = dt / SLOW; for (const k of ['grey', 'rain', 'amp']) this[k] += Math.max(-e, Math.min(e, q[k] - this[k])); return turned;
  }
  snap() { const r = (v) => Math.round(v * 100) / 100; return { k: this.k, grey: r(this.grey), rain: r(this.rain), amp: r(this.amp) }; }
}
export const TURN = { clear: 'The sky clears', cloud: 'Clouds are coming up', rain: 'It starts to rain', storm: 'A storm is coming up' };
