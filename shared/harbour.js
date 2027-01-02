// The home harbour: where everything stands, and where you can walk once the boat lies alongside.
// All places are in the boat's own frame (crew metres, bow toward -Z, quay on the right), which is also the frame of the quay while she is moored.
import { PORT, SUB_REST, FLOOR_Y, DECK_Y, SEATS, clamp, lerp } from './world.js';
import { load, cellAt, hull, sailPt, topAt, walkAt } from './boats.js';
import { inYard } from './yard.js';

export const QUAY_Y = 2.6 - (SUB_REST + FLOOR_Y);          // top of the quay, 2.6 m over the sea
export const HATCH = { x: 0, z: -13.78, x0: -0.66, x1: 0.66, z0: -15.0, z1: -12.55, lid: -1.1 };   // weapons loading hatch on deck
export const HOLD = { x: 0, y: DECK_Y, get z() { return hull.hold; } };           // round hatch behind the sail: crates go down here
export const SIDE = { get x() { return 1.72 + hull.dx; }, z: -3.8 };   // foot of the rungs on the right side of the sail
/** The quay as it is drawn, in its own frame. The widest boat needs room, so its edge lies OFF metres further out than the numbers here; floating pontoons fill the gap beside a slim one. */
export const OFF = 2.4;
export const LOCAL = { CRANE: { x: 12, z: -14, r: 12, y: 15 }, LEVERS: { x: 9.2, y: QUAY_Y + 1.1, z: -9.5 }, STACK: { x: 10.8, y: QUAY_Y + 0.7, z: 15.5 }, LORRY: { x: 12.4, z: -26 }, MAST: { x: 8.4, z: 21.7 }, MLEVERS: { x: 8.6, y: QUAY_Y + 1.1, z: 19.6 }, RACK: { x: 8.15, z: 28.6 }, SHED: [25, 45, -30, 32], QUAY: [6.3, 24.6, -44, 60], OFFICER: { x: 8.9, z: 5.5 } };
/** The barracks: a room in the shed, between its two big doors. door and win: from z, to z, then heights over the quay. */
export const ROOM = { x0: 25.25, x1: 32.5, z0: -10.6, z1: -1.6, high: 2.95, door: [-4.6, -3.4, 2.15], win: [-9.9, -7.9, 1.0, 2.2], beds: [-10.3, -7.55, -4.8], lie: [0.55, 1.45], desk: [26.5, 28.9, -10.5, -9.75], table: [27.5, 29.1, -6.5, -5.7], stools: [[27.9, -5.3], [28.7, -5.3], [27.9, -6.9], [28.7, -6.9]], lockers: [28.6, 31.1], stove: [26.1, -2.25], lamps: [[28.3, -6.1], [27.7, -9.3], [28.4, -3.1]] };
const off = (o) => (Array.isArray(o) ? [o[0] + OFF, o[1] + OFF, o[2], o[3]] : { ...o, x: o.x + OFF });
/** The bridge from her deck to the quay: it reaches to where her deck is flat */
export const GANGWAY = { get x0() { return hull.walk - 0.52; }, x1: 6.5 + OFF, z0: 6.5, z1: 7.9 };
export const CRANE = off(LOCAL.CRANE), LEVERS = off(LOCAL.LEVERS), STACK = off(LOCAL.STACK), LORRY = off(LOCAL.LORRY), MAST = off(LOCAL.MAST), MLEVERS = off(LOCAL.MLEVERS), CANS = off(LOCAL.RACK), OFFICER = off(LOCAL.OFFICER), SHED = off(LOCAL.SHED), QUAY = off(LOCAL.QUAY);   // the jib turns around CRANE
export const QUAY_SOLIDS = [[10.4, 13.6, -15.6, -12.4], [8.8, 9.6, -9.9, -9.1], [10.9, 14, -32, -20.4], [9.3, 12.3, 13.7, 17.3], [7.85, 8.15, -36.15, -35.85], [7.85, 8.15, 0.35, 0.65], [7.85, 8.15, 35.85, 36.15],
  [14.65, 17.35, 27.65, 38.45], [16.9, 23.3, 41.75, 47.45], [17.3, 23.5, 49.25, 51.75], [22.9, 24.1, 28.4, 30.2], [22.6, 24, 38.7, 39.9], [22.1, 23.7, -21.8, -20.6], [8.4, 9.4, 3.3, 4.7], [8.65, 9.15, 5.25, 5.75], [8.85, 9.15, 9.45, 9.75], [21.8, 24, -27.3, -23.7], [23.05, 24.15, -34.3, -32.9], [16.1, 20.2, -39.5, -37.6], [22.1, 23.4, 18.75, 19.85], [22.1, 23.4, 22.75, 23.85], [14.5, 15.5, -41.5, -40.5], [14.5, 15.5, 51.5, 52.5], [23.9, 24.6, -7.8, -6.1],
  [7.45, 9.35, 20.75, 22.65], [8.25, 8.95, 19.3, 19.9], [7.5, 8.8, 26.3, 30.9], [7.2, 9.2, 49.8, 51.8], [6.5, 17.6, 54.3, 56.9]].map(off);   // missile crane, its levers, the rack with the canisters
export const FULL = 10;                                    // torpedoes in the racks when she leaves
export const STORES = { cm: 'Countermeasures', food: 'Food and coffee', parts: 'Spare parts' };

/** Everybody further out than this stands on the quay, and stays there when the boat leaves. */
export const ASHORE = QUAY[0] - 0.3;
export const DESK = { x: (ROOM.desk[0] + ROOM.desk[1]) / 2 + OFF, y: QUAY_Y + 1.35, z: ROOM.desk[3] + 0.1 };   // here you ask for another boat
const FLOOR = QUAY_Y + 0.05, R = off([ROOM.x0 + 0.06, ROOM.x1, ROOM.z0, ROOM.z1]), DOORWAY = off([24.3, 25.7, ROOM.door[0], ROOM.door[1]]);
const ROOM_SOLIDS = [...ROOM.beds.map((z) => [ROOM.x1 - 1.05, ROOM.x1, z - 0.03, z + 2.09]), ROOM.desk, ROOM.table, ...ROOM.stools.map(([x, z]) => [x - 0.1, x + 0.1, z - 0.1, z + 0.1]), [...ROOM.lockers, ROOM.z1 - 0.53, ROOM.z1], [ROOM.stove[0] - 0.22, ROOM.stove[0] + 0.22, ROOM.stove[1] - 0.22, ROOM.stove[1] + 0.22], [ROOM.x0, ROOM.x0 + 0.1, ROOM.win[1] + 0.4, ROOM.door[0] - 0.4]].map(off);
/** Bunks in the barracks. They work like the ones aboard, only the sailor is out on the quay. */
Object.assign(SEATS, Object.fromEntries(ROOM.beds.flatMap((z, i) => ROOM.lie.map((lie, n) => [`cot${i * 2 + n + 1}`, { name: 'Bunk', shore: true, x: ROOM.x1 - 0.54 + OFF, y: FLOOR, z: z + 0.32, yaw: Math.PI, out: [ROOM.x1 - 1.45 + OFF, z + 1.1], lie }]))));
/** What counts for a sailor's feet: true while she lies alongside, 'quay' for somebody ashore while she is away */
export const footed = (k, p) => (k === 'moored' ? true : p.x > ASHORE && !!p.deck ? 'quay' : false);

const MID = -FLOOR_Y, top = (x, z) => MID + topAt(x, z);
// How wide the sail is where your shins are, in steps of 10 cm, widened by the size of a body
const BODY = 0.27, walls = {}, wallOf = () => (walls[hull.k] ??= (() => { const edge = Array.from({ length: 800 }, (_, i) => sailPt(0.27, i / 1600)), SZ0 = edge[0][1] - BODY, SZ1 = edge.at(-1)[1] + BODY; return { SZ0, WALL: Array.from({ length: Math.ceil((SZ1 - SZ0) / 0.1) + 1 }, (_, i) => { const z = SZ0 + i * 0.1; let w = 0; for (const [x, q] of edge) { const d = BODY * BODY - (q - z) ** 2; if (d > 0) w = Math.max(w, x + Math.sqrt(d)); } return w; }) }; })());
/** How far from the middle line the sail keeps you at z. 0: it is not there. */
export function sailWall(z, x = 0) { const { SZ0, WALL } = wallOf(), i = (z - SZ0) / 0.1; if (i < 0 || i >= WALL.length - 1) return 0; const k = Math.floor(i), w = lerp(WALL[k], WALL[k + 1], i - k); return x > 0 && Math.abs(z - SIDE.z) < 0.9 ? Math.max(w, 1.4 + hull.dx - Math.max(0, Math.abs(z - SIDE.z) - 0.35) * 0.6) : w; }   // the rungs stick out
export const PLUG = { get x() { return 1.48 + hull.px; }, z: 5.25, w: 0.5, d: 0.62 };   // box on deck for the power from the quay
/** You pass that box on its inner side: the furthest out you can be at z */
const inner = (z) => PLUG.x - PLUG.w / 2 - BODY + Math.max(0, Math.abs(z - PLUG.z) - PLUG.d / 2) * 1.1;
/** Height of whatever you can stand on at x, z outside the boat, or null. */
export function footing(x, z, moored, hatch, r = 0.27) {
  const hit = (b) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r;
  if (moored !== 'quay' && Math.abs(x) <= walkAt(z) && z > hull.walk0 && z < hull.walk1 && !(load.on && Math.abs(x) < 0.9 + r && Math.abs(z - load.z) < 5.3 + r) && Math.abs(x) >= sailWall(z, x) && !(moored && x > inner(z)) && !(hatch > 0.1 && hit([HATCH.lid, HATCH.x1, HATCH.z0, HATCH.z1]))) return top(x, z);
  if (!moored) return null;
  if (moored !== 'quay' && x > GANGWAY.x0 && x < GANGWAY.x1 && z > GANGWAY.z0 + 0.2 && z < GANGWAY.z1 - 0.2) return wayY(x);
  if (x > QUAY[0] && x < QUAY[1] && z > QUAY[2] && z < QUAY[3] && !QUAY_SOLIDS.some(hit)) return QUAY_Y;
  if (inYard(x, z, r)) return QUAY_Y;
  if (x > DOORWAY[0] && x < DOORWAY[1] && z > DOORWAY[2] + r + 0.02 && z < DOORWAY[3] - r - 0.02) return FLOOR;
  if (x > R[0] + r && x < R[1] - r && z > R[2] + r && z < R[3] - r && !ROOM_SOLIDS.some(hit)) return FLOOR;
  return null;
}
/** Height of the gangway at x */
export const wayY = (x) => { const a = GANGWAY.x0 + 0.5; return lerp(top(a, 7.2), QUAY_Y, clamp((x - a) / (GANGWAY.x1 - 0.5 - a), 0, 1)) + 0.1; };
/** Walk from px, pz toward x, z; slides along edges. Returns x, z, height. */
export function collideDeck(x, z, px, pz, moored, hatch) {
  // along the sail: slide around its curve instead of stopping
  const list = [[x, z], [x, pz], [px, z], [px, pz]], step = Math.hypot(x - px, z - pz); for (const k of [1, 0.6, 0.3]) { const q = pz + (z - pz) * k, s = Math.sign(px) || Math.sign(x) || 1, w = sailWall(q, s), I = moored ? inner(q) : 99, edge = hull.walk + 0.08; if (x > I && px < edge && px > 0 && px - I < step * 1.6 + 0.02) { list.splice(1, 0, [I - 0.001, q]); break; } if (w && Math.abs(x) < w && Math.abs(px) < edge && w - Math.abs(px) < step * 1.6 + 0.02) { list.splice(1, 0, [s * Math.max(w + 0.001, Math.abs(px) - step), q]); break; } }
  { const w = z > hull.walk0 && z < hull.walk1 ? walkAt(z) : 99; if (w < hull.walk && Math.abs(x) > w && Math.abs(px) < hull.walk + 0.08 && Math.abs(px) - w < step + 0.02) list.splice(1, 0, [Math.sign(x) * (w - 0.001), z]); }
  for (const [a, b] of list) { const y = footing(a, b, moored, hatch); if (y !== null) return [a, b, y]; }
  return moored === 'quay' ? [px, pz, footing(px, pz, moored, 0, 0) ?? QUAY_Y] : [SIDE.x, SIDE.z, top(SIDE.x, SIDE.z)];
}
/** From the sea to the boat's frame at the berth, and back. */
export const toPort = (x, z) => { const a = x - PORT.x, b = z - PORT.z; return [a * PORT.c + b * PORT.n, -a * PORT.n + b * PORT.c]; };
export const fromPort = (x, z) => ({ x: PORT.x + x * PORT.c - z * PORT.n, z: PORT.z + x * PORT.n + z * PORT.c });
export const ROADS = { get x() { return PORT.x - 60 * PORT.c; }, get z() { return PORT.z - 60 * PORT.n; } };                     // where the tugs wait
export const TUG_RANGE = 120, SAFE_RANGE = 340, TUG_SPEED = 6.2;

/** The sea is quiet inside the harbour: share of the waves at this distance from the roads. */
export const calmAt = (d) => lerp(0.15, 1, clamp((d - 120) / 380, 0, 1));

/** The load for crane position c (0..1): jib angle a, trolley distance r, height y over the quay, tip (nose down), full = a torpedo hangs on it. It slides into the hatch along its own length. */
export const HAUL = 5.1;   // seconds from the foot of the hatch into the rack
export function craneAt(c) {
  const sm = (a, b) => { const t = clamp((c - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lorry = Math.atan2(LORRY.x - CRANE.x, LORRY.z - CRANE.z), hole = Math.atan2(HATCH.x - CRANE.x, HATCH.z - CRANE.z), turn = ((hole - lorry + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const far = Math.hypot(HATCH.x - CRANE.x, HATCH.z - CRANE.z), tip = 0.95 * (sm(0.42, 0.55) - sm(0.86, 0.94)), y = 1.5 + 4.3 * sm(0, 0.16) - 9.4 * sm(0.52, 0.76) + 9.4 * sm(0.77, 0.86) - 4.3 * sm(0.95, 1), go = sm(0.16, 0.44) - sm(0.84, 1), a = lorry + turn * go, R = lerp(CRANE.r, far, go), x = CRANE.x + Math.sin(a) * R, z = CRANE.z + Math.cos(a) * R + tip / 0.95 * y * 0.715;
  return { a: Math.atan2(x - CRANE.x, z - CRANE.z), r: Math.hypot(x - CRANE.x, z - CRANE.z), x, z, y, tip, full: c < 0.765 };
}

/** Mouth of upright tube i on deck, in the crew's metres */
export const mouth = (i) => { const { x, z } = cellAt(i); return { x, y: top(x, z), z }; };
export const CAN = 4.3, slotAt = (n) => CANS.z - 1.65 + (n % 4) * 1.1;   // length of a canister; where the rack holds them
/** The missile crane at c (0..1): takes canister n out of the rack, upright, swings it over the boat and lowers it into tube i. y: height of its foot over the quay. */
export function mastAt(c, i, n) {
  const sm = (a, b) => { const t = clamp((c - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, M = mouth(i), ax = CANS.x - MAST.x, az = slotAt(n) - MAST.z, bx = M.x - MAST.x, bz = M.z - MAST.z, a0 = Math.atan2(ax, az), a1 = Math.atan2(bx, bz), go = sm(0.16, 0.46) - sm(0.84, 1), a = a0 + Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * go, r = lerp(Math.hypot(ax, az), Math.hypot(bx, bz), go), low = M.y - QUAY_Y - CAN - 0.2;
  return { a, r, x: MAST.x + Math.sin(a) * r, z: MAST.z + Math.cos(a) * r, y: 0.45 + 4.6 * sm(0, 0.16) + (low - 5.05) * sm(0.52, 0.76) + (5.05 - low) * sm(0.775, 0.85) - 4.6 * sm(0.95, 1), full: c < 0.765 };
}
