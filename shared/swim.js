// The water around the boat: where a swimmer can be, and where you get out again. Places are in the boat's own frame, like everything in harbour.js.
import { SUB_REST, FLOOR_Y } from './world.js';
import { QUAY, GANGWAY } from './harbour.js';
import { hull, halfAt, walkAt } from './boats.js';

export const SEA = -(SUB_REST + FLOOR_Y);      // the calm surface, seen from a boat that lies on top
export const FLOAT = 1.42;                     // a swimmer at the surface: feet this far under it, eyes just above
export const SWIM_FAR = 90;                    // further out your mates come for you
const MID = -FLOOR_Y, WIDE = 0.35, near = (z) => FENDERS.find((f) => Math.abs(z - f) < 2.4);
/** Pontoons that hold a slim boat off the quay */
export const FENDERS = [-20, -7, 20];
/** How far from the middle line a body with its feet at y is kept by the hull at z */
export function hullAt(y, z) { if (z <= -hull.bow || z >= hull.stern) return 0; const w = halfAt(Math.min(y + 1.6, Math.max(y + 0.3, MID)) - MID, z); return w ? w + WIDE : 0; }
/** Half the width of the bare hull at height y: for the steps up its side */
export const hullSide = (y, z) => halfAt(y - MID, z);

/** Keeps a swimmer with feet at y out of the hull, the quay wall and its fenders. */
export function swimAt(x, z, y, moored) {
  const wall = QUAY[0] - 0.4;
  if (moored && y < 5 && z > -46.3 && z < 62.3) x = Math.min(x, wall);
  const w = hullAt(y, z); if (w && Math.abs(x) < w) x = x < 0 ? -w : w;
  const f = near(z); if (moored && f !== undefined && x > 0 && x >= w - 0.01 && y > SEA - FLOAT - 1.3 && y < 5 && hull.half < 6) z = f + (z < f ? -2.4 : 2.4); if (moored && y < 5 && x > wall && z > -46.3 && z < 62.3) x = wall;
  return [Math.max(-SWIM_FAR, Math.min(SWIM_FAR, x)), Math.max(-SWIM_FAR, Math.min(SWIM_FAR, z))];
}
/** Is x, z past the edge of the deck or the quay, with water under it? px, pz: where you stand now. */
export function overEdge(x, z, px, moored) {
  if (moored && z > GANGWAY.z0 - 0.3 && z < GANGWAY.z1 + 0.3 && x > 1.4) return false;
  if (px > (hull.walk + QUAY[0]) / 2) return moored && x < QUAY[0] + 0.27;
  const w = z > hull.walk0 && z < hull.walk1 ? walkAt(z) : 99; return Math.abs(x) > w && (w > hull.walk - 0.01 || Math.abs(x) - Math.abs(px) > 0.01);
}
