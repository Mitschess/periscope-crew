// The home harbour: where everything stands, and where you can walk once the boat lies alongside.
// All places are in the boat's own frame (crew metres, bow toward -Z, quay on the right), which is also the frame of the quay while she is moored.
import { PORT, HULL, SUB_REST, FLOOR_Y, DECK_Y, SAIL, clamp, lerp } from './world.js';

export const QUAY_Y = 2.6 - (SUB_REST + FLOOR_Y);          // top of the quay, 2.6 m over the sea
export const HATCH = { x: 0, z: -13.78, x0: -0.66, x1: 0.66, z0: -15.0, z1: -12.55, lid: -1.1 };   // weapons loading hatch on deck
export const HOLD = { x: 0, y: DECK_Y, z: 9.6 };           // round hatch behind the sail: crates go down here
export const SIDE = { x: 1.72, z: -3.0 };                  // foot of the rungs on the right side of the sail
export const GANGWAY = { x0: 1.5, x1: 6.5, z0: 6.5, z1: 7.9 };
export const CRANE = { x: 12, z: -14, r: 12, y: 15 };      // the jib turns around this point
export const LEVERS = { x: 9.2, y: QUAY_Y + 1.1, z: -9.5 };
export const STACK = { x: 10.8, y: QUAY_Y + 0.7, z: 15.5 };
export const LORRY = { x: 12.4, z: -26 };
export const SHED = [25, 45, -30, 32];
export const QUAY = [6.3, 24.6, -44, 60];
export const QUAY_SOLIDS = [[10.4, 13.6, -15.6, -12.4], [8.8, 9.6, -9.9, -9.1], [10.9, 14, -32, -20.4], [9.3, 12.3, 13.7, 17.3], [7.85, 8.15, -36.15, -35.85], [7.85, 8.15, 0.35, 0.65], [7.85, 8.15, 35.85, 36.15]];
export const FULL = 10;                                    // torpedoes in the racks when she leaves
export const STORES = { missile: 'Missiles', cm: 'Countermeasures', food: 'Food and coffee', parts: 'Spare parts' };

const top = (x) => DECK_Y - HULL.r + Math.sqrt(HULL.r * HULL.r - x * x);
/** Height of whatever you can stand on at x, z outside the boat, or null. */
export function footing(x, z, moored, hatch, r = 0.27) {
  const hit = (b) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r;
  if (Math.abs(x) <= 2.02 && z > -17.5 && z < 20 && !hit([-SAIL.w - 0.02, SAIL.w + 0.02, SAIL.z0, SAIL.z1]) && !(hatch > 0.1 && hit([HATCH.lid, HATCH.x1, HATCH.z0, HATCH.z1]))) return top(x);
  if (!moored) return null;
  if (x > GANGWAY.x0 && x < GANGWAY.x1 && z > GANGWAY.z0 + 0.2 && z < GANGWAY.z1 - 0.2) return lerp(top(2), QUAY_Y, clamp((x - 2) / 4, 0, 1)) + 0.1;
  if (x > QUAY[0] && x < QUAY[1] && z > QUAY[2] && z < QUAY[3] && !QUAY_SOLIDS.some(hit)) return QUAY_Y;
  return null;
}
/** Walk from px, pz toward x, z; slides along edges. Returns x, z, height. */
export function collideDeck(x, z, px, pz, moored, hatch) {
  for (const [a, b] of [[x, z], [x, pz], [px, z], [px, pz]]) { const y = footing(a, b, moored, hatch); if (y !== null) return [a, b, y]; }
  return [SIDE.x, SIDE.z, top(SIDE.x)];
}
/** From the sea to the boat's frame at the berth, and back. */
const C = Math.cos(PORT.h), N = Math.sin(PORT.h);
export const toPort = (x, z) => { const a = x - PORT.x, b = z - PORT.z; return [a * C + b * N, -a * N + b * C]; };
export const fromPort = (x, z) => ({ x: PORT.x + x * C - z * N, z: PORT.z + x * N + z * C });
export const ROADS = fromPort(-60, 0);                     // where the tugs wait
export const TUG_RANGE = 120, SAFE_RANGE = 340, TUG_SPEED = 6.2;

/** The sea is quiet inside the harbour: share of the waves at this distance from the roads. */
export const calmAt = (d) => lerp(0.15, 1, clamp((d - 120) / 380, 0, 1));

/** The load for crane position c (0..1): jib angle a, trolley distance r, height y over the quay, tip (nose down), full = a torpedo hangs on it. It slides into the hatch along its own length. */
export function craneAt(c) {
  const sm = (a, b) => { const t = clamp((c - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lorry = Math.atan2(LORRY.x - CRANE.x, LORRY.z - CRANE.z), hole = Math.atan2(HATCH.x - CRANE.x, HATCH.z - CRANE.z), turn = ((hole - lorry + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const tip = 0.95 * (sm(0.42, 0.55) - sm(0.86, 0.94)), y = 1.5 + 4.3 * sm(0, 0.16) - 9.4 * sm(0.52, 0.76) + 9.4 * sm(0.77, 0.86) - 4.3 * sm(0.95, 1), a = lorry + turn * (sm(0.16, 0.44) - sm(0.84, 1)), x = CRANE.x + Math.sin(a) * CRANE.r, z = CRANE.z + Math.cos(a) * CRANE.r + tip / 0.95 * y * 0.715;
  return { a: Math.atan2(x - CRANE.x, z - CRANE.z), r: Math.hypot(x - CRANE.x, z - CRANE.z), x, z, y, tip, full: c < 0.765 };
}
