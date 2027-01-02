// The naval base around the berth: where everything stands, in the frame of the moored boat (quay on the right, metres). Both bases use the same plan.
import { PIERS, BASE } from './world.js';
export const EDGE_X = 8.7, BACK = 140, Z0 = -284, Z1 = 300;
/** Concrete: [from x, to x, from z, to z] */
export const SLABS = [[EDGE_X, BACK, Z0, -43.6], [48.4, BACK, -43.6, 64.4], [EDGE_X, BACK, 64.4, Z1]];
/** Buildings: kind and [from x, to x, from z, to z], height */
export const HOUSES = [
  ['hall', 56, 112, 84, 142, 21], ['store', 40, 66, -150, -72, 9], ['store', 40, 66, -266, -182, 9], ['office', 62, 76, -42, 6, 14], ['tower', 62, 70, 26, 34, 24], ['block', 94, 106, -64, -14, 11], ['block', 94, 106, 8, 58, 11],
  ['plant', 92, 122, 172, 206, 14], ['garage', 40, 54, 206, 246, 6], ['hut', 21, 25, -129, -125, 3], ['hut', 21, 25, 165, 169, 3],
];
export const TANKS = [[98, -112, 9.5, 11], [122, -112, 9.5, 11], [98, -138, 9.5, 11], [122, -138, 9.5, 11], [128, 74, 4, 27]];   // x, z, radius, height. The last one stands on legs
export const BUNKERS = [-262, -232, -202].map((z) => [92, 118, z - 9, z + 9]);
export const CRANES = [[18, -96], [18, 104], [18, 196]];   // on rails at x 12.5 and 23.5
export const PADS = [[84, 258], [112, 258]];               // helicopters
export const DOCK = { x0: -152, x1: -16, z: 200, w: 18 };  // the floating dock: half its width
export const MASTS = []; for (let z = -270; z <= 290; z += 28) if (z < -50 || z > 70) MASTS.push([31, z]); for (const p of PIERS) for (let x = -160; x < 0; x += 40) MASTS.push([x, (p[2] + p[3]) / 2]);
const box = (x, z, r) => [x - r, x + r, z - r, z + r];
/** What you cannot walk through */
export const SOLID = [...HOUSES.map((h) => h.slice(1, 5)), ...TANKS.map(([x, z, r]) => box(x, z, r)), ...BUNKERS, ...CRANES.flatMap(([x, z]) => [-1, 1].flatMap((a) => [-1, 1].map((b) => box(x + a * 5.5, z + b * 5, 0.9)))), ...MASTS.map(([x, z]) => box(x, z, 0.5)), ...PADS.map(([x, z]) => [x - 1.6, x + 1.6, z - 8, z + 6])];
/** Where you can walk, apart from the old quay */
export const WALK = [[EDGE_X + 0.25, BACK - 1, Z0 + 1, -43.8], [49, BACK - 1, -45, 66], [EDGE_X + 0.25, BACK - 1, 59.8, Z1 - 1], ...PIERS.map(([a, , c, d]) => [a + 0.6, 10, c + 0.5, d - 0.5])];
export const inYard = (x, z, r = 0.27) => WALK.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]) && !SOLID.some((b) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r);
/** Who lies at the piers: [class, pier, side (-1 toward smaller z), middle x]. The first ones are always there, the rest with better graphics. */
export const FLEET = {
  US: [['burke', 1, -1, -92], ['losangeles', 0, -1, -118], ['tico', 2, 1, -92], ['perry', 0, 1, -44], ['virginia', 2, -1, -46], ['independence', 3, 1, -128], ['spruance', 1, 1, -96], ['losangeles', 0, -1, -34], ['zumwalt', 3, -1, -98], ['ohio', 0, 1, -134], ['freedom', 3, 1, -34]],
  RU: [['udaloy', 1, 1, -92], ['akula', 0, -1, -118], ['slava', 2, 1, -94], ['krivak', 0, 1, -44], ['victor', 2, -1, -46], ['typhoon', 3, 1, -96], ['sovremenny', 1, -1, -92], ['kilo', 0, -1, -34], ['gorshkov', 3, -1, -98], ['oscar', 0, 1, -134], ['tarantul', 2, -1, -116]],
};
export const INDOCK = { US: 'losangeles', RU: 'akula' };
export { PIERS, BASE };
