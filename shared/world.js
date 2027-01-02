// Rules and layout shared by the server and every client.
// Axes: -Z is north / the bow at heading 0, +X is east, +Y is up. Sea level is y = 0.
// Headings are radians, clockwise from north.

import { ISLES, shoreAt, highAt } from './coast.js';
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
export const wrap360 = (a) => ((a % TAU) + TAU) % TAU;
export const bearingTo = (ax, az, bx, bz) => Math.atan2(bx - ax, -(bz - az));
export const fwd = (h) => ({ x: Math.sin(h), z: -Math.cos(h) });
export const turnToward = (h, want, step) => h + clamp(wrap(want - h), -step, step);
/** Turns something heavy: she needs `lag` seconds to start the turn and eases out of it, and a slow ship answers her rudder badly. q.yaw is how fast she turns now. */
export const swing = (q, want, rate, dt, lag = 3) => {
  const now = q.yaw || 0, e0 = wrap(want - q.h), e = Math.abs(e0) > 2.6 && now * e0 < 0 ? e0 + Math.sign(now) * Math.PI * 2 : e0, top = rate * clamp(Math.abs(q.speed ?? 5) / 5, 0.4, 1), acc = rate / lag * dt;
  q.yaw = now + clamp(clamp(e / lag * 0.85, -top, top) - now, -acc, acc); q.h = wrap360(q.h + q.yaw * dt);
};
/** 0 far away, 1 close by, and everything between: so nobody flips from one course to another at a line in the water */
export const nearness = (d, far, close) => { const k = clamp((far - d) / (far - close), 0, 1); return k * k * (3 - 2 * k); };

// ---------- world ----------
export const WORLD_R = 4200;
// The captain's route: what can be ordered for each leg
export const WAY_DEPTHS = [0, 18, 30, 40, 50, 60, 70, 80, 90], ROUTE_MAX = 12, WAY_SPEEDS = ['', '', 'SLOW', 'HALF', 'FULL', 'FLANK'];
export const SUB_REST = -1.9;        // y of the hull centre line when surfaced: most of a modern boat stays under
export const HULL = { bow: 28, stern: 48, r: 4.3, len: 76, mid: 10 };   // metres ahead of / behind the origin; the sail is over the origin
export const PERISCOPE_DEPTH = 9;         // the top of the sail is two metres under, the masts stand clear of the water
export const PERISCOPE_LIMIT = 14;
export const FIRE_LIMIT = 30;
export const CRUSH_DEPTH = 100;
export const MAX_DEPTH = 130;
export const PATROLS = 8;

export const ISLANDS = ISLES;

// The naval bases, each on the side of its headland that looks out to sea. h: the way the moored boat points; the quay is on her right. (dx, dz): from the headland to the sea
const port = (id, side, name, land, isle, dx, dz, r, l = Math.hypot(dx, dz), o = ISLANDS.find((q) => q.name === isle)) => ({ id, side, name, land, h: wrap360(Math.atan2(-dz, -dx)), x: o.x + dx / l * r, z: o.z + dz / l * r, c: -dx / l, n: -dz / l });
/** The first two are home: a game begins there, and their id is the name of the navy */
export const PORTS = Object.fromEntries([
  port('US', 'US', 'Holy Loch', 'Scotland', 'Scotland', -0.8074, 0.59, 134), port('RU', 'RU', 'Severomorsk', 'Kola', 'Kola', 0.1736, -0.9848, 146),
  port('keflavik', 'US', 'Keflavik', 'Iceland', 'Keflavik', -1, 0.01, 140), port('bergen', 'US', 'Haakonsvern', 'Norway', 'Bergen', -0.84, -0.54, 140), port('tromso', 'US', 'Olavsvern', 'Norway', 'Tromso', -0.77, -0.63, 140),
  port('belushya', 'RU', 'Belushya Guba', 'Novaya Zemlya', 'Belushya', -0.82, 0.57, 140), port('barentsburg', 'RU', 'Barentsburg', 'Spitsbergen', 'Barentsburg', -0.87, 0.49, 140), port('nagurskoye', 'RU', 'Nagurskoye', 'Franz Josef Land', 'Nagurskoye', -1, -0.09, 140),
].map((p) => [p.id, p]));
export const portsOf = (side) => Object.values(PORTS).filter((p) => p.side === side);
/** The harbour of the crew whose turn it is: like `hull`, call usePort first when there are several games */
export const PORT = { ...PORTS.US };
export const usePort = (id) => { if (PORT.id !== id) Object.assign(PORT, PORTS[id] ?? PORTS.US); return PORT; };
const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** How much room the base takes, in the frame of the moored boat: from the sea side, to the hills, half its length along the shore and the middle of that */
export const BASE = { x0: -240, x1: 200, half: 320, mid: 8 };
/** Long piers on both sides of the fairway: [from x, to x, from z, to z] */
export const PIERS = [[-172, 12, -146, -132], [-172, 12, -236, -222], [-172, 12, 148, 162], [-172, 12, 238, 252]];
/** In which base lies (x, z)? [port, x, z there] or null */
export function baseAt(x, z, more = 0) { for (const k in PORTS) { const P = PORTS[k], a = x - P.x, b = z - P.z; if (a * a + b * b > 180000 + more * 1600) continue; const lx = a * P.c + b * P.n, lz = -a * P.n + b * P.c; if (lx > BASE.x0 - more && lx < BASE.x1 && Math.abs(lz - BASE.mid) < BASE.half + more) return [P, lx, lz]; } return null; }
/** Dredged water in front of the quay, level ground behind it. */
function harbourGround(x, z, y) {
  const q = baseAt(x, z); if (!q) return y; const lx = q[1], lz = Math.abs(q[2] - BASE.mid);
  if (lx < 11) return lerp(y, Math.min(y, -17), ramp(BASE.x0, -205, lx) * (1 - ramp(276, BASE.half, lz)));
  return lerp(y, 1.9, (1 - ramp(140, BASE.x1, lx)) * (1 - ramp(262, 314, lz)));
}
/** Piers with ships on both sides, as if they were land: nobody may sail there. */
export const moored = (x, z, more = 0) => { const q = baseAt(x, z, more); return !!q && q[1] > (q[2] < -200 + more ? -236 : -196) - more && Math.abs(q[2] - BASE.mid) > 104 - more; };
/** What a keel can hit: the sea floor, or the piers of a base */
export const bottomAt = (x, z) => (moored(x, z) ? 3 : groundHeight(x, z));

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => {
  const xi = Math.floor(x), zi = Math.floor(z);
  let fx = x - xi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), fx), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), fx), fz);
};

/** Height of the sea floor / land. The coasts come from coast.js. */
export function groundHeight(x, z) {
  let y = -112 + noise(x / 170, z / 170) * 46 + noise(x / 48 + 9, z / 48) * 12; const s = shoreAt(x, z);
  if (s > -260) {
    // land behind the shore line, a shallow turquoise shelf just outside, then a steep drop
    const e = 1 - s / 120 + (noise(x / 30 + 41, z / 30) - 0.5) * 0.28; let t;
    if (e < 1) {
      t = 1.5 + 30 * Math.pow(Math.min(1, 1 - e), 1.5) * (0.75 + 0.5 * noise(x / 22, z / 22));
      if (s > 40) { const m = clamp((s - 40) / 300, 0, 1), r = noise(x / 105 + 3, z / 105) * 0.62 + noise(x / 43, z / 43 + 5) * 0.38; t += highAt(x, z) * Math.pow(m, 1.15) * (0.38 + 1.3 * r * r); }
    } else if (e < 1.3) t = lerp(1.5, -9, (e - 1) / 0.3);
    else t = lerp(-9, -125, clamp((e - 1.3) / 0.75, 0, 1));
    y = Math.max(y, t); if (s > -130) y = harbourGround(x, z, y);
  }
  return y;
}

// Sum of sines: [dirX, dirZ, frequency, amplitude share, speed]. The ocean shader uses this same table.
export const WAVES = [
  [0.86, 0.51, 0.045, 0.50, 0.85],
  [-0.42, 0.91, 0.071, 0.26, 1.12],
  [0.97, -0.24, 0.118, 0.15, 1.45],
  [-0.71, -0.70, 0.191, 0.09, 1.9],
];
export function waveHeight(x, z, t, amp) {
  let h = 0;
  for (const w of WAVES) h += Math.sin((x * w[0] + z * w[1]) * w[2] + t * w[4]) * w[3];
  return h * amp;
}

export const WEATHER = [
  { name: 'Clear day', amp: 0.9, sight: 1150 },
  { name: 'Golden hour', amp: 1.0, sight: 1050 },
  { name: 'Storm', amp: 2.3, sight: 700 },
  { name: 'Dusk', amp: 1.1, sight: 850 },
  { name: 'Night', amp: 0.9, sight: 650 },
];

// ---------- ships ----------
export const SHIP_TYPES = {
  cargo: { name: 'Container ship', hp: 100, len: 128, beam: 18, speed: 4.2, tons: 32000, noise: 420 },
  tanker: { name: 'Tanker', hp: 170, len: 140, beam: 21, speed: 3.8, tons: 60000, noise: 480 },
  destroyer: { name: 'Destroyer', hp: 130, len: 108, beam: 13, speed: 12.5, tons: 9000, noise: 560 },
  hunter: { name: 'Enemy submarine', hp: 100, len: 74, beam: 8, speed: 3.6, tons: 7500, noise: 250 },
};

// ---------- submarine interior (local metres, floor at y = 0, bow toward -Z) ----------
export const FLOOR_Y = -1.25;         // interior floor relative to hull centre
export const HALF_W = 2.25;
export const CEIL = 2.55;
export const ROOMS = [
  { id: 'torpedo', name: 'Torpedo room', z0: -17, z1: -8.5 },
  { id: 'control', name: 'Control room', z0: -8.5, z1: 2.5 },
  { id: 'quarters', name: 'Crew mess', z0: 2.5, z1: 8.5 },
  { id: 'engine', name: 'Engine room', z0: 8.5, z1: 17 },
  { id: 'missile', name: 'Missile control', z0: 17, z1: 23.5 },
];
export const AFT = 23.5;                     // the last bulkhead
export const DOORS = [-8.5, 2.5, 8.5, 17];
export const DOOR_HALF = 0.56;
export const roomAt = (z) => (z < DOORS[0] ? 0 : z < DOORS[1] ? 1 : z < DOORS[2] ? 2 : z < DOORS[3] ? 3 : 4);

// Outside walkways (same local frame)
export const DECK_Y = HULL.r - FLOOR_Y;    // top of the hull
export const SAIL_TOP = 8.9;              // above the hull centre line
export const BRIDGE_Y = SAIL_TOP - 1.1 - FLOOR_Y;   // floor of the open bridge in the top of the sail
export const MAST = 9;                     // how far the periscope runs up
export const SAIL = { z0: -6.2, z1: 4.2, w: 1.25 };
/** Outline of the sail, seen from above. u = 0 at the front edge; t = 0 at the foot .. 1 at the top; a runs once around it. Gives [x, z]. */
const sailHalf = (u) => 0.99 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.62)), 0.62) * (1 - 0.16 * u);
export const sailAt = (t, a, inset = 0) => { const s = a < 0.5 ? 1 : -1, q = a < 0.5 ? a * 2 : 2 - a * 2, u = q * q * (3 - 2 * q) * 0.55 + q * 0.45, foot = Math.pow(clamp(1 - t * 2.1, 0, 1), 2.6), lead = SAIL.z0 - 3.4 * foot + inset, tail = SAIL.z1 + 0.5 * foot - inset; return [s * Math.max(0.012, sailHalf(u) * (1 + foot * 0.28) - inset * (u > 0.015 && u < 0.985 ? 1 : 0.2)), lerp(lead, tail, u)]; };
export const BRIDGE = { z0: -4.35, z1: -2.3, w: 0.48, hole: -2.64 };   // hole: middle of the hatch in its floor
export const LADDER = { x: 1.72, z: 0.95 };

// Solid furniture: [x0, x1, z0, z1, height]
export const SOLIDS = [
  [-2.3, -0.72, -8.5, -7.55, 1.3], [0.72, 2.3, -8.5, -7.55, 1.3],     // helm, ballast
  [-2.3, -1.45, -5.9, -3.3, 1.3], [1.45, 2.3, -5.9, -3.3, 1.3],       // sonar, weapons
  [-0.2, 0.2, -2.6, -2.2, 2.6],                                       // periscope column
  [-2.3, -0.75, -1.05, 1.15, 0.95],                                   // chart table
  [-2.3, -1.05, 3.0, 7.9, 0.75], [1.35, 2.3, 3.0, 5.2, 0.75],         // bunks
  [1.25, 2.3, 5.9, 7.9, 0.95],                                        // galley
  [-2.3, -0.8, 9.9, 14.6, 1.35], [0.8, 2.3, 10.9, 14.6, 1.35],        // diesels
  [-2.3, -1.0, 14.6, 16.2, 1.2], [1.0, 2.3, 14.6, 16.2, 1.2],         // gears and shafts
  [-2.3, -1.88, -3.1, -1.25, 1.9], [1.88, 2.3, -3.1, -1.9, 1.9], [-2.3, -1.92, -9.85, -8.85, 1.9],   // equipment racks
  [-1.56, -1.2, -7.24, -6.94, 1.1], [1.2, 1.56, -7.24, -6.94, 1.1], [-1.1, -0.84, -4.78, -4.42, 1.1], [0.84, 1.1, -4.78, -4.42, 1.1],   // chairs
  [-2.3, -0.64, 16.2, 17, 2.5], [0.64, 2.3, 16.2, 17, 2.5],           // maneuvering panel, with the way aft through its middle
  [1.45, 2.3, 17.25, 19.85, 1.3], [0.84, 1.1, 18.37, 18.73, 1.1], [-2.3, -1.88, 17.2, 18.25, 1.9],   // missile console, chair, guidance rack
  [-2.3, -0.9, 20.2, 23.1, 2.5], [0.9, 2.3, 20.2, 23.1, 2.5],         // the four launch tubes
  [-2.3, -0.86, -15.3, -10.0, 1.5], [0.86, 2.3, -15.3, -10.0, 1.5],   // torpedo racks and loading trays
  [-2.3, 2.3, -17, -16.45, 2.5],                                      // tubes
];

// Stations: where you stand (seat), where you look, and how close you must be to use it.
export const STATIONS = {
  helm: { name: 'Helm', x: -1.38, y: 1.15, z: -7.9, seat: [-1.38, 1.62, -7.12], look: [-1.38, 1.27, -8.0] },
  ballast: { name: 'Ballast', x: 1.38, y: 1.15, z: -7.9, seat: [1.38, 1.62, -7.12], look: [1.38, 1.27, -8.0] },
  sonar: { name: 'Sonar', x: -1.8, y: 1.2, z: -4.6, seat: [-0.98, 1.62, -4.6], look: [-1.9, 1.27, -4.6] },
  weapons: { name: 'Weapons', x: 1.8, y: 1.2, z: -4.6, seat: [0.98, 1.62, -4.6], look: [1.9, 1.27, -4.6] },
  missile: { name: 'Missile control', x: 1.8, y: 1.2, z: 18.55, seat: [0.98, 1.62, 18.55], look: [1.9, 1.27, 18.55] },
  periscope: { name: 'Periscope', x: 0, y: 1.5, z: -2.3, seat: [0, 1.62, -1.75], look: [0, 1.58, -2.4] },
  nav: { name: 'Nav chart', x: -1.4, y: 1.0, z: 0.05, seat: [-0.62, 1.95, 0.05], look: [-1.42, 0.95, 0.05] },
  lookout: { name: 'Binoculars', x: 0, y: BRIDGE_Y + 1.25, z: -4.25, seat: [0, BRIDGE_Y + 1.66, -3.85], look: [0, BRIDGE_Y + 1.6, -9], top: true },
};

// Places to sit down and rest. The console chairs belong to their station, so one person at a time has both.
// yaw is the way you face, out is where you stand when you get up, low drops the sailor onto a lower seat.
const chair = (k, out) => { const { seat, look, name } = STATIONS[k]; return { name: `${name} chair`, x: seat[0], z: seat[2], yaw: Math.atan2(seat[0] - look[0], seat[2] - look[2]), out }; };
export const SEATS = {
  helm: chair('helm', [-0.9, -7.09]), ballast: chair('ballast', [0.9, -7.09]), sonar: chair('sonar', [-0.55, -4.6]), weapons: chair('weapons', [0.55, -4.6]), missile: chair('missile', [0.5, 18.55]),
  benchF: { name: 'Mess bench', x: 1.7, z: 3.36, yaw: Math.PI, out: [1.05, 3.36], low: 0.05 },
  benchA: { name: 'Mess bench', x: 1.7, z: 4.84, yaw: 0, out: [1.05, 4.84], low: 0.05 },
  // Bunks. lie: height of the mattress. x, z is where your head is, and you look toward your feet.
  ...Object.fromEntries([[0.49, 3.42], [1.19, 3.42], [0.49, 5.87], [1.19, 5.87]].map(([lie, z], i) => ['bunk' + (i + 1), { name: 'Bunk', x: -1.66, z, yaw: Math.PI, out: [-0.78, z + 0.8], lie }])),
};
export const SIT_EYE = 1.34, LIE_EYE = 0.3, SLEEP = 14;   // SLEEP: seconds of sleep until you are rested

export const TUBES = [
  { x: -0.62, y: 1.72 }, { x: 0.62, y: 1.72 }, { x: -0.62, y: 0.78 }, { x: 0.62, y: 0.78 },
].map((t) => ({ ...t, z: -16.35 }));

// What it takes to load a tube. Index = step. machine: pull the lever once and it runs by itself.
export const RACK = 6;                     // torpedoes each side can hold
export const LOAD_STEPS = [null,
  { name: 'Turn the wheel, open the breech door', time: 2.6 }, { name: 'Pull the lever: torpedo onto the tray', time: 4.2, machine: true }, { name: 'Pull the lever: ram it into the tube', time: 3.6, machine: true },
  { name: 'Connect the guidance cable', time: 1.3 }, { name: 'Shut the breech door, turn the wheel until it locks', time: 2.6 }, { name: 'Shut the vent and the drain valve', time: 0.1 },
];
// Each tube has two hand wheels: the vent on top lets air in, the drain below lets the sea water run out into the tank.
export const VALVES = TUBES.map((t) => { const x = Math.sign(t.x) * 1.43; return { vent: { x, y: t.y + 0.2, z: -16.33 }, drain: { x, y: t.y - 0.2, z: -16.33 } }; }), VALVE_TIME = 1.25, DRAIN_TIME = 3.6;

// The four upright tubes of the cruise missiles. x, z: middle of the tube, and of its lid on the deck above.
export const CELLS = [[-1.5, 20.85], [1.5, 20.85], [-1.5, 22.45], [1.5, 22.45]].map(([x, z]) => ({ x, z }));
export const MISSILE_DEPTH = 45, CELL_TIME = 3.2;   // deepest launch in metres, and how long a lid takes to open

// Things you use by standing near them
// Air: below `faint` nobody stays awake, after `die` seconds on the floor he is dead. pipe: how deep the snorkel still reaches. keep: compressed air the masks may not touch, for an emergency blow
export const AIR = { faint: 9, die: 55, pipe: PERISCOPE_DEPTH + 1.5, candle: 24, burn: 45, candles: 3, keep: 12 };
/** Boxes with breathing masks on the walls, and the rack with the oxygen candles */
export const MASKS = [{ x: 2.1, y: 1.7, z: -9.43 }, { x: -2.1, y: 1.4, z: 2.72 }, { x: 2.1, y: 1.66, z: 8.84 }], CANDLE = { x: -2.1, y: 1.5, z: -10.34 };
export const SPOTS = {
  coffee: { x: 1.3, y: 1.15, z: 6.9 },
  pump: { x: 1.55, y: 0.9, z: 9.6 },
  alarm: { x: 2.05, y: 1.45, z: -1.2 },     // the red battle stations box, by the periscope
  ladderIn: { x: LADDER.x, y: 1.3, z: LADDER.z },
  ladderTop: { x: 0, y: BRIDGE_Y + 0.1, z: -2.3 },
};

// Where pipes can burst, fires can start and machines can break.
export const LEAK_SLOTS = [
  [-2.12, 1.75, -15.8], [2.12, 1.8, -9.8], [-2.12, 1.7, -8.71], [2.12, 1.6, -6.9], [-2.12, 1.55, -6.7],
  [2.12, 1.7, -1.6], [-2.12, 1.8, 1.8], [-2.12, 1.7, 8.2], [2.12, 1.6, 5.04], [2.12, 1.65, 2.74],
  [-2.12, 1.7, 9.72], [2.12, 1.75, 10.3], [-2.12, 1.85, 15.4], [2.12, 1.8, 15.5], [-2.12, 1.7, 20.02],
].map(([x, y, z]) => ({ x, y, z }));
export const FIRE_SLOTS = [
  [0.6, 0, -9.6], [-0.6, 0, -15.6], [0.9, 0, -6.3], [-0.6, 0, 1.8], [0.5, 0, 6.3], [-0.3, 0, 3.4],
  [0, 0, 11.6], [0.1, 0, 15.3], [0.2, 0, 9.4], [0.1, 0, 19.6],
].map(([x, y, z]) => ({ x, y, z }));
export const SYSTEMS = {
  engine: { name: 'Turbine', x: -0.75, y: 1.1, z: 12.3 },
  sonar: { name: 'Sonar set', x: -1.5, y: 0.7, z: -3.5 },
  rudder: { name: 'Rudder motor', x: 1.24, y: 1.1, z: 16.1 },
  periscope: { name: 'Periscope', x: 0, y: 2.1, z: -2.4 },
};

/** Keep a walking player inside the boat. Returns corrected x, z. */
export function collideInside(x, z, doors, r = 0.27) {
  x = clamp(x, -HALF_W + r, HALF_W - r);
  z = clamp(z, -17 + r, AFT - r);
  for (const [x0, x1, z0, z1] of SOLIDS) {
    const px = clamp(x, x0, x1), pz = clamp(z, z0, z1);
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-5) { x = px + (dx / d) * r; z = pz + (dz / d) * r; continue; }
    const pen = [x - x0 + r, x1 - x + r, z - z0 + r, z1 - z + r];
    const m = Math.min(...pen), k = pen.indexOf(m);
    if (k === 0) x = x0 - r; else if (k === 1) x = x1 + r; else if (k === 2) z = z0 - r; else z = z1 + r;
  }
  DOORS.forEach((dz, i) => {
    const thick = 0.14, d = z - dz;
    if (Math.abs(d) >= thick + r * 0.6) return;
    if (!doors[i] || Math.abs(x) > DOOR_HALF + 0.3) z = dz + (d < 0 ? -1 : 1) * (thick + r * 0.6);
    else x = clamp(x, -DOOR_HALF + r * 0.7, DOOR_HALF - r * 0.7);
  });
  return [x, z];
}

/** Keep a lookout inside the open bridge at the top of the sail. */
export function collideTop(x, z) { return [clamp(x, -BRIDGE.w + 0.2, BRIDGE.w - 0.2), clamp(z, BRIDGE.z0 + 0.25, BRIDGE.z1 - 0.1), BRIDGE_Y]; }
/** Distance along the hull (positive ahead) clamped to where there is hull. */
export const onHull = (a) => clamp(a, -HULL.stern + 4, HULL.bow - 4);
