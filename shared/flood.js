// Water inside the boat: how it lies in a room that leans, and how fast it runs through an open door. The server uses it for how much is in each room, the picture for where it lies.
import { ROOMS, DOORS, clamp } from './world.js';
export const FULL_H = 2.15, SILL = 0.06;          // metres of water in a room at level 1; the door frames stand this high over the deck
export const MID = ROOMS.map((r) => (r.z0 + r.z1) / 2), LEN = ROOMS.map((r) => r.z1 - r.z0);
/** A surface stays level while the boat leans, so in the room it stands higher at the low end, and a little water lies there alone. Height in the middle of a room with this much water (it can be below the deck). slope: rise in metres for each metre aft. */
export function settle(level, len, slope) {
  const H = FULL_H, want = clamp(level, 0, 1) * H, half = Math.abs(slope) * len / 2; if (half < 1e-4) return want;
  let a = -half, b = H + half; for (let n = 0; n < 16; n++) { const c = (a + b) / 2, lo = clamp(c - half, 0, H), hi = clamp(c + half, 0, H), dry = (lo - (c - half)) / (2 * half), full = ((c + half) - hi) / (2 * half), mean = clamp(1 - dry - full, 0, 1) * (lo + hi) / 2 + clamp(full, 0, 1) * H; if (mean < want) a = c; else b = c; }
  return (a + b) / 2;
}
/** Bow up (pitch > 0) sends the water aft. */
export const slopeOf = (pitch) => Math.tan(pitch);
export const heightAt = (level, i, z, slope) => (level <= 0 ? 0 : clamp(settle(level, LEN[i], slope) + slope * (z - MID[i]), 0, FULL_H));
/** Share of a room that runs through open door i in one second, + is aft. Water under its own weight: the higher it stands the faster it goes. */
export function doorFlow(w, i, pitch) {
  const k = slopeOf(pitch), a = heightAt(w[i], i, DOORS[i], k), b = heightAt(w[i + 1], i + 1, DOORS[i], k), d = a - b, top = Math.max(a, b) - SILL; if (top <= 0 || !d) return 0;
  return Math.sign(d) * Math.min(0.062 * Math.sqrt(Math.min(Math.abs(d), top)) * Math.min(1, top / 0.25), Math.abs(d) * 0.35, (d > 0 ? w[i] : w[i + 1]) * 0.5);
}
