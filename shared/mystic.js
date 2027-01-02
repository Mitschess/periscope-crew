// The Mystic: a small rescue submarine that rides on the deck behind the sail. Two people drive her: the pilot flies, the mate works the side thrusters, the tilt and the skirt under her belly.
import { CELLS, clamp } from './world.js';
import { hull, topAt } from './boats.js';

/** len, r: her size. skirt: how far the ring under her belly reaches below the round body. cap: how many men fit in, men: how many wait in the wreck */
export const MYSTIC = { len: 11, r: 1.25, skirt: 0.62, cap: 8, men: 16, v: 2.7, side: 0.9, up: 1.15, turn: 0.5, air: 900, pump: 7, lid: 1.5, step: 1.05, tilt: 0.09, near: 0.5 };
/** The ladder in missile control that leads up into her, and where the two sit (in her own frame: bow toward -z, middle of the round body at 0) */
export const TRUNK = { x: 0, z: 22.85 }, CHAIRS = { pilot: [-0.5, 0.52, -3.25], mate: [0.5, 0.52, -3.25] }, MINI = { pilot: 'Mystic, pilot', mate: 'Mystic, mate' };
/** Where she lies on deck. On the short boats she covers the lids of the missile tubes */
export const cradle = (B = hull) => { const z = Math.min(29, B.walk1 - 5.9); let y = -9; for (const a of [-3.4, -1, 0, 1, 3.4]) y = Math.max(y, topAt(0, z + a, B)); return { x: 0, y: y + MYSTIC.skirt + MYSTIC.r + 0.02, z }; };
export const covers = (i, B = hull) => Math.abs(CELLS[i].z + (B.cz || 0) - cradle(B).z) < 6.2;
/** A mate of the lost boat lies on the sea bed. Escape hatch on her deck: z along the hull, y over her middle line; r: how high her middle line lies over the mud */
export const LOST = { US: { k: 'losangeles', name: 'USS Halibut', y: 3.6, z: 12, r: 2.9 }, RU: { k: 'victor', name: 'K-219', y: 3.8, z: 12, r: 3.0 } };
/** Place of a point (x right, y up, z aft) of something that lies at q {x, y, z, h, tilt} */
export function spot(q, x, y, z) { const c = Math.cos(q.h), s = Math.sin(q.h), t = q.tilt || 0, X = x * Math.cos(t) + y * Math.sin(t), Y = y * Math.cos(t) - x * Math.sin(t); return { x: q.x + X * c - z * s, y: q.y + Y, z: q.z + X * s + z * c }; }
/** The same backwards: where is (x, y, z) as seen from q? */
export function seenFrom(q, x, y, z) { const a = x - q.x, b = z - q.z, c = Math.cos(q.h), s = Math.sin(q.h); return { x: a * c + b * s, y: y - q.y, z: -a * s + b * c }; }
export const hatchOf = (w) => { const L = LOST[w.side]; return spot(w, 0, L.y, L.z); };

/** The tower crane that puts her aboard, in the frame of the boat at the quay. CART: where she waits ashore, bow toward the water. high: how far the load hangs over the quay on its way */
export const TOWER = { x: 10.6, z: 50.8, high: 7 }, CART = { x: 14.4, z: 55.6, y: 2.45, yaw: Math.PI / 2 }, PANEL = { x: 9.5, z: 49.1 };
/** c = 0: on her cart, 1: on deck. a, r: where the jib points and how far out the trolley hangs; x, z: the load, yaw: which way she looks, k: 0 on the cart .. 1 at the height of the deck, up: 0..1 lifted */
export function swing(c, B = hull) {
  const sm = (a, b) => { const t = clamp((c - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, D = cradle(B), go = sm(0.2, 0.8), a0 = Math.atan2(CART.x - TOWER.x, CART.z - TOWER.z), a1 = Math.atan2(-TOWER.x, D.z - TOWER.z), a = a0 + (a1 - a0 > 0 ? a1 - a0 - Math.PI * 2 : a1 - a0) * go, r0 = Math.hypot(CART.x - TOWER.x, CART.z - TOWER.z), r = r0 + (Math.hypot(TOWER.x, D.z - TOWER.z) - r0) * go;
  return { D, a, r, x: TOWER.x + Math.sin(a) * r, z: TOWER.z + Math.cos(a) * r, yaw: CART.yaw * (1 - go), up: sm(0, 0.2) - sm(0.8, 1), go };
}
