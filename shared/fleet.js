// The warships you can sail yourself: what each one carries, where things stand on her, the rooms inside, and her jobs.
// Places outside are in the ship's own frame (x to starboard, y over the sea, z aft); places inside are in the frame of the rooms.
import { CLASS } from './ships.js';
const W = (size, max, o) => ({ size, max, ...o });
/** gun: [barrels' places], rate in seconds and how hard a shell hits. ssm against ships, sam against aircraft and missiles, asw: rockets that carry a torpedo, torp: torpedoes in the side tubes, helo: helicopters, turn: degrees a second */
/** Launch places (vls: against aircraft, sea: against ships, rock: against submarines): [x, y, z, kind, direction off the bow, how far it is lifted]. Kinds: none = a cell that shoots straight up,
 * 'tube' = fixed canisters, 'arm' = launcher with rails, 'ram' = box on a turning foot, 'rbu' = rocket thrower. The last three turn to the target first. */
const SPEC = {
  burke: W('M', 14.5, { line: 'Good at everything, best at shooting down missiles', gun: [[0, 6.6, -34.6]], vls: [[0, 7.2, -27.6]], ciws: [[0, 12.7, 30.4]], sea: [[0, 10.6, 11.8, 'tube', 1.57, 0.55], [0, 10.6, 10, 'tube', -1.57, 0.55]], ssm: 8, sam: 40, asw: 8, torp: 6, helo: 2, bridge: [15.05, -19.2, 4.9], pad: [5.45, 43.5], door: -14.5, shell: 9, rate: 1.9 }),
  tico: W('L', 14, { line: 'The most missiles of all American ships, and two guns', gun: [[0, 7.5, -40.3], [0, 5.7, 53]], vls: [[0, 7.4, -31.7], [0, 6, 44.9]], ciws: [[4.6, 10.6, -3], [-4.6, 10.6, -3]], sea: [[3.3, 7.4, 58, 'tube', -2.3, 0.55], [-3.3, 7.4, 58, 'tube', 2.3, 0.55]], ssm: 8, sam: 56, asw: 8, torp: 6, helo: 2, bridge: [17.5, -22.45, 4.99], pad: [5.65, 37.3], door: -8.5, shell: 9, rate: 1.9 }),
  zumwalt: W('L', 14, { line: 'Hard to see on radar, two big guns behind shutters', gun: [[0, 5.5, -34], [0, 5.5, -21.6]], vls: [[5, 5.5, -13.7], [-5, 5.5, -13.7], [5.6, 5.5, 47], [-5.6, 5.5, 47]], ciws: [], sea: [[5, 5.5, -13.7], [-5, 5.5, -13.7]], ssm: 12, sam: 32, asw: 8, torp: 0, helo: 2, bridge: [14.2, -9.5, 3.6], pad: [5.45, 46.5], door: 30, shell: 15, rate: 3.2, quiet: 0.55 }),
  spruance: W('M', 14, { line: 'Quiet, with a fine sonar: the submarine hunter', gun: [[0, 7.5, -41.7], [0, 3.7, 52.6]], vls: [[0, 7.2, -33.3], [0, 5.4, 46.6, 'ram', 3.14]], ciws: [[3.4, 13, -9.7], [-3.4, 12, 16.7]], sea: [[2.6, 10.4, 6, 'tube', -1.57, 0.45], [-2.6, 10.4, 6, 'tube', 1.57, 0.45]], ssm: 8, sam: 20, asw: 12, torp: 6, helo: 2, bridge: [13.5, -24.47, 4.8], pad: [9.05, 36.3], door: -12.1, shell: 8, rate: 1.9, sonar: 1.3 }),
  perry: W('M', 13, { line: 'A small frigate with two helicopters. Cheap and brave', gun: [[0, 12, 5.3]], vls: [[0, 8.6, -31.5, 'arm', 0]], ciws: [[0, 11.8, 26.7]], sea: [[0, 8.6, -31.5, 'arm', 0]], ssm: 4, sam: 24, asw: 0, torp: 12, helo: 2, bridge: [11.95, -22.07, 4.34], pad: [5.05, 38.1], door: -9.7, shell: 6, rate: 0.9 }),
  freedom: W('S', 20, { line: 'The fastest American ship. Few weapons, very quick turns', gun: [[0, 6.5, -24.3]], vls: [[0, 14.1, 10.4, 'ram', 3.14]], ciws: [], sea: [[0, 8.3, -19.2, 'tube', -1.57, 0.35], [0, 8.3, -17.8, 'tube', 1.57, 0.35]], ssm: 8, sam: 21, asw: 0, torp: 0, helo: 2, bridge: [12.5, -12.63, 4.2], pad: [5.65, 25.9], door: -6.5, shell: 5, rate: 0.55 }),
  independence: W('S', 19, { line: 'Three hulls and the largest flight deck of the small ones', gun: [[0, 6.3, -24]], vls: [[0, 16.5, 12, 'ram', 3.14]], ciws: [], sea: [[0, 7.9, -17.7, 'tube', -1.57, 0.35], [0, 7.9, -16.3, 'tube', 1.57, 0.35]], ssm: 8, sam: 21, asw: 0, torp: 0, helo: 2, bridge: [12.9, -3.42, 4.64], pad: [9.05, 30.3], door: 8.9, shell: 5, rate: 0.55 }),
  kirov: W('L', 14, { line: 'A nuclear battlecruiser. Huge, strong, and everybody shoots at her', gun: [[0, 9.3, 51.6]], vls: [[0, 9, -56], [0, 8.9, -42.4], [0, 10, -66.7]], ciws: [[5.4, 11, -51.1], [-5.4, 11, -51.1], [5.6, 12.5, 26.7], [-5.6, 12.5, 26.7]], sea: [[2, 9, -42], [-2, 9, -42]], ssm: 20, sam: 64, rock: [[0, 11.6, -73.9, 'rbu', 0], [6.2, 8.6, 49, 'rbu', 3.14], [-6.2, 8.6, 49, 'rbu', 3.14]], asw: 10, torp: 10, helo: 3, bridge: [21, -29.39, 5.68], pad: [4.85, 73.9], door: -12.5, shell: 11, rate: 1.4 }),
  slava: W('L', 14, { line: 'Sixteen heavy missiles along her sides', gun: [[0, 8.2, -45.8]], vls: [[0, 6.2, 33.4]], ciws: [[3.6, 10.6, 4.6], [-3.6, 10.6, 4.6]], sea: [[5.6, 7.9, -25.9, 'tube', 0, 0.2], [-5.6, 7.9, -25.9, 'tube', 0, 0.2], [5.6, 7.6, -18.3, 'tube', 0, 0.2], [-5.6, 7.6, -18.3, 'tube', 0, 0.2], [5.6, 7.3, -10.7, 'tube', 0, 0.2], [-5.6, 7.3, -10.7, 'tube', 0, 0.2], [5.6, 7.1, -3.1, 'tube', 0, 0.2], [-5.6, 7.1, -3.1, 'tube', 0, 0.2]], ssm: 16, sam: 48, rock: [[2.4, 13, -31.7, 'rbu', 0], [-2.4, 13, -31.7, 'rbu', 0]], asw: 8, torp: 10, helo: 1, bridge: [15.1, -27.75, 4.13], pad: [3.85, 57.6], door: -10, shell: 11, rate: 1.4 }),
  sovremenny: W('M', 14, { line: 'Made to sink ships: eight very fast missiles, two double guns', gun: [[0, 7.3, -36.8], [0, 3.8, 45.3]], vls: [[0, 10.4, -29.1, 'arm', 0], [0, 9.3, 36.5, 'arm', 3.14]], ciws: [[4.2, 10, -8.2], [-4.2, 10, -8.2], [4.3, 9.8, 17], [-4.3, 9.8, 17]], sea: [[4.9, 7.8, -19.8, 'tube', 0, 0.2], [-4.9, 7.8, -19.8, 'tube', 0, 0.2]], ssm: 8, sam: 36, rock: [[3.9, 7.8, -27.5, 'rbu', 0], [-3.9, 7.8, -27.5, 'rbu', 0]], asw: 6, torp: 4, helo: 1, bridge: [14.1, -21.16, 3.87], pad: [5.2, 29.5], door: -3.3, shell: 11, rate: 1.2 }),
  udaloy: W('M', 13.5, { line: 'The Russian submarine hunter, with two helicopters', gun: [[0, 7.6, -39.3], [0, 9, -32.5]], vls: [[0, 8.2, -45], [0, 8.4, 26.4]], ciws: [[4.6, 9.7, 11.4], [-4.6, 9.7, 11.4], [4.6, 9.7, 14.2], [-4.6, 9.7, 14.2]], sea: [[5, 8, -26, 'tube', 0, 0.16], [-5, 8, -26, 'tube', 0, 0.16]], ssm: 4, sam: 48, rock: [[4.1, 9.6, 24.6, 'rbu', 3.14], [-4.1, 9.6, 24.6, 'rbu', 3.14]], asw: 12, torp: 8, helo: 2, bridge: [13.5, -24.76, 3.87], pad: [3.65, 47.3], door: -9.1, shell: 8, rate: 1.1, sonar: 1.3 }),
  gorshkov: W('M', 14, { line: 'New and modern: fast missiles from cells under the deck', gun: [[0, 7.1, -32.9]], vls: [[0, 7, -27], [0, 8.4, -22.4]], ciws: [[3.3, 11.2, 20.7], [-3.3, 11.2, 20.7]], sea: [[0, 8.4, -22.4]], ssm: 12, sam: 32, asw: 8, torp: 8, helo: 1, bridge: [12.9, -18.58, 3.99], pad: [5.05, 36.2], door: 0, shell: 9, rate: 1.3, quiet: 0.8 }),
  krivak: W('M', 13.5, { line: 'Old guard ship, still dangerous to submarines', gun: [[0, 6.9, 22.8], [0, 4.8, 30.8]], vls: [[0, 6.5, -22.8]], ciws: [], sea: [[0, 8.2, -28.8, 'tube', 0, 0.22]], ssm: 4, sam: 20, rock: [[2.4, 10.6, -17, 'rbu', 0], [-2.4, 10.6, -17, 'rbu', 0]], asw: 8, torp: 8, helo: 0, bridge: [12.7, -13.81, 3.58], pad: null, door: -4.3, shell: 8, rate: 1.1, sonar: 1.2 }),
  stereg: W('S', 15, { line: 'Small, modern, and good at hiding between the waves', gun: [[0, 6.7, -25.5]], vls: [[0, 8.8, -20.1, 'ram', 0]], ciws: [[2.6, 9.9, 16.3], [-2.6, 9.9, 16.3], [0, 8.8, -20.1]], sea: [[0, 9.8, 6.8, 'tube', -1.57, 0.35], [0, 9.8, 8.8, 'tube', 1.57, 0.35]], ssm: 8, sam: 16, asw: 0, torp: 8, helo: 1, bridge: [11.2, -14.27, 3.34], pad: [4.65, 28.5], door: 0, shell: 8, rate: 1.1, quiet: 0.8 }),
  tarantul: W('S', 21, { line: 'A missile boat: tiny, wild, four heavy missiles', gun: [[0, 4.5, -12.4]], vls: [[0, 6, 9]], ciws: [[2, 4.8, 12], [-2, 4.8, 12]], sea: [[2.9, 5, -1, 'tube', 0, 0.22], [-2.9, 5, -1, 'tube', 0, 0.22]], ssm: 4, sam: 12, asw: 0, torp: 0, helo: 0, bridge: [7.6, -7.94, 2.24], pad: null, door: 3.2, shell: 6, rate: 0.7 }),
};
/** What a hit does to a ship of this size, turning in degrees a second, and how slow she answers */
const SIZE = { L: { hurt: 0.62, turn: 5.2, slow: 15 }, M: { hurt: 0.85, turn: 6.6, slow: 11 }, S: { hurt: 1.2, turn: 10, slow: 7 } };
export const WARSHIPS = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => { const c = CLASS[k]; return [k, { k, nation: c.nation, name: c.name, role: c.role, len: c.len, beam: c.beam, ...SIZE[s.size], ...s }]; }));
export const WARSHIP_ORDER = { US: ['burke', 'tico', 'zumwalt', 'spruance', 'perry', 'freedom', 'independence'], RU: ['gorshkov', 'udaloy', 'sovremenny', 'slava', 'kirov', 'krivak', 'stereg', 'tarantul'] };
export const isWarship = (k) => Object.hasOwn(WARSHIPS, k);

/** Aircraft carriers and who sails with them. at: places around the carrier, [metres to starboard, metres ahead] */
export const CARRIERS = {
  ford: { k: 'ford', nation: 'US', name: 'Gerald R. Ford', len: 235, beam: 55, hp: 900, speed: 7, jets: 'hornet' },
  nimitz: { k: 'nimitz', nation: 'US', name: 'Nimitz', len: 233, beam: 54, hp: 850, speed: 7, jets: 'hornet' },
  kuznetsov: { k: 'kuznetsov', nation: 'RU', name: 'Admiral Kuznetsov', len: 214, beam: 51, hp: 800, speed: 6.4, jets: 'flanker' },
};
export const GROUP = {
  US: { carriers: ['ford', 'nimitz'], ring: [['tico', 260, 180], ['burke', -280, 150], ['burke', 20, 420], ['supply', -40, -360]], sub: ['virginia', 120, 560] },
  RU: { carriers: ['kuznetsov'], ring: [['kirov', 260, 170], ['udaloy', -280, 150], ['sovremenny', 20, 420], ['supply', -40, -360]], sub: ['akula', 120, 560] },
};
export const MY_PLACE = [-250, -120];      // your own place in the group: port side, a little behind

// ---------- the rooms: three ships' insides ----------
/** w: half width of the bridge, c: half width of the operations room, e: half width of the engine room, m: where the cabins begin and end, n: engine room, h: hangar */
const PLAN = { L: { w: 4.9, c: 5.4, e: 5.2, m: [8, 17], n: [18.4, 31], h: [32.4, 45], hw: 4.8 }, M: { w: 4.1, c: 4.4, e: 4.4, m: [8, 14.6], n: [16, 26], h: [27.4, 38], hw: 4.2 }, S: { w: 3.1, c: 3.5, e: 3.5, m: null, n: [8, 16.6], h: [18, 27], hw: 3.5 } };
export const DECK_UP = 3;                  // the bridge floor above the deck of the operations room
export const plans = (size) => { const P = PLAN[size], zones = [[-P.w + 0.35, P.w - 0.35, -3.95, 1.2, DECK_UP], [1.15, 1.95, 1, 2.5, DECK_UP], [-P.c + 0.35, P.c - 0.35, -6.7, 1.15, 0], [-0.42, 0.42, 1, 2.2, 0], [-2.3, 2.3, 5.45, 6.25, 0], [-2.3, 0.85, 1.85, 6.25, 0], [-0.55, 0.55, 6, P.n[0] + 0.5, 0], [-P.e + 0.35, P.e - 0.35, P.n[0] + 0.35, P.n[1] - 0.35, 0], [-0.42, 0.42, P.n[1] - 0.5, P.h[0] + 0.5, 0], [-P.hw + 0.35, P.hw - 0.35, P.h[0] + 0.35, P.h[1] - 0.1, 0]];
  if (P.m) for (const s of [-1, 1]) zones.push([Math.min(s * 1.3, s * (P.c - 0.35)), Math.max(s * 1.3, s * (P.c - 0.35)), P.m[0] + 0.35, P.m[1] - 0.35, 0], [s < 0 ? -1.5 : 0.3, s < 0 ? -0.3 : 1.5, P.m[0] + 1.6, P.m[0] + 2.4, 0]);
  return { ...P, zones, stair: [1.15, 1.95, 2.3, 5.6], doors: [[-2.62, 4.6], [2.62, 5.9]] }; };
const memo = {}; export const plan = (size) => (memo[size] ??= plans(size));
/** Furniture you cannot walk through: [x0, x1, z0, z1, floor] */
export function solids(size) {
  const P = plan(size), n = (P.n[0] + P.n[1]) / 2, l = (P.n[1] - P.n[0]) / 2 - 2.1, L = [[-0.8, 0.8, -4, -2.95, DECK_UP], [P.w - 2.15, P.w - 0.9, -4, -3.05, DECK_UP], [-P.w, -P.w + 1.9, -4, -3.2, DECK_UP], [-2.55, 2.55, -7, -5.35, 0], [-P.c, -P.c + 1.05, -4.4, -2.6, 0], [P.c - 1.05, P.c, -4.4, -2.6, 0], [-0.75, 0.75, -2.5, -1.1, 0], [1.0, 1.1, 1.6, 5.3, 0], [-2.75, -1.05, P.n[0], P.n[0] + 0.95, 0], [1.05, 2.65, P.n[0], P.n[0] + 0.45, 0]];
  for (const s of [-1, 1]) L.push([Math.min(s * 1.15, s * (P.e - 0.9)), Math.max(s * 1.15, s * (P.e - 0.9)), n - l + 0.9, n + l + 1.1, 0]); if (P.m) { const c = (P.m[0] + P.m[1]) / 2; L.push([-P.c, -P.c + 1.2, c - 1.2, P.m[1], 0], [-P.c + 1.2, -2.2, P.m[1] - 1.5, P.m[1], 0], [P.c - 1.1, P.c, P.m[0], P.m[1], 0]); }
  return L;
}
/** The posts. look: which way you face (0: forward). view: glass = you look through a camera of the ship */
export function posts(size) { const P = plan(size); return {
  helm: { name: 'Helm', who: 'Pilot', color: 1, at: [0, DECK_UP, -2.45], yaw: 0 },
  captain: { name: 'Captain', who: 'Captain', color: 0, at: [P.w - 1.5, DECK_UP, -2.55], yaw: 0 },
  missile: { name: 'Missiles', who: 'Weapons officer', color: 4, at: [-1.7, 0, -4.85], yaw: 0 },
  radar: { name: 'Air defence', who: 'Chief', color: 2, at: [0, 0, -4.85], yaw: 0 },
  gun: { name: 'Gun', who: 'Gunner', color: 4, at: [1.7, 0, -4.85], yaw: 0 },
  sonar: { name: 'Sonar', who: 'Sonar operator', color: 3, at: [-P.c + 1.55, 0, -3.5], yaw: Math.PI / 2 },
  helo: { name: 'Helicopter', who: 'Pilot', color: 1, at: [P.c - 1.55, 0, -3.5], yaw: -Math.PI / 2 },
  engine: { name: 'Damage control', who: 'Engineer', color: 5, at: [-1.9, 0, P.n[0] + 1.5], yaw: 0 },
}; }
export const POSTS = ['helm', 'captain', 'missile', 'radar', 'gun', 'sonar', 'helo', 'engine'];
/** Where a fire can break out */
export const burnSpots = (size) => { const P = plan(size), n = P.n; return [['Operations room', -P.c + 1.2, 0, 0.4], ['Operations room', P.c - 1.2, 0, 0.5], ['Passage', -1.6, 0, 5.8], ['Engine room', -P.e + 0.7, 0, n[0] + 1.9], ['Engine room', P.e - 0.7, 0, n[1] - 0.9], ['Hangar', -P.hw + 0.9, 0, P.h[0] + 1.2], ['Hangar', P.hw - 0.9, 0, P.h[0] + 3]]; };
/** What can break, and which post suffers */
export const SYSTEMS = { engine: 'Engines', steering: 'Rudder', radar: 'Radar', sonar: 'Sonar', gun: 'Gun', missile: 'Missile cells' };
export const TELE = [-4, 0, 0.25, 0.5, 0.75, 1], TELE_NAMES = ['Astern', 'Stop', 'Slow', 'Half', 'Full', 'Flank'];
export const RANGE = { radar: 2900, air: 3400, skim: 1500, ssm: 2400, sam: 1700, asw: 1300, torp: 620, gun: 1100, ciws: 360, sonar: 640 };
/** Seconds between the order and the missile leaving: a cell opens its lid, a launcher turns first */
export const WAIT = { arm: 1.1, ram: 0.8, rbu: 1.5, tube: 0.5 }, LID = 0.7;
export const SHELL = 300, FALL = 9.8;
/** Height and bearing to hit something that moves. from, to: {x, y, z}; v: its speed. Returns null when it is out of reach */
export function aim(from, to, v = { x: 0, y: 0, z: 0 }) {
  let t = Math.hypot(to.x - from.x, to.z - from.z) / SHELL, el = 0, x = to.x, z = to.z; for (let i = 0; i < 5; i++) { x = to.x + v.x * t; z = to.z + v.z * t; const y = to.y + (v.y || 0) * t - from.y, d = Math.hypot(x - from.x, z - from.z), k = SHELL * SHELL, q = k * k - FALL * (FALL * d * d + 2 * y * k); if (q < 0) return null; el = Math.atan((k - Math.sqrt(q)) / (FALL * d || 1e-6)); t = d / (SHELL * Math.cos(el)); }
  return { h: Math.atan2(x - from.x, -(z - from.z)), el, t, x, z };
}

// ---------- the jobs ----------
export const JOBS = [null,
  { k: 'convoy', name: 'Bring them home', goal: 2, task: 'Merchants safe', brief: 'Escort three merchants through dangerous water. At least two must arrive', level: 0.8 },
  { k: 'hunt', name: 'Below the waves', goal: 2, task: 'Submarines sunk', brief: 'Two enemy submarines are in these waters. Find them and sink them' },
  { k: 'air', name: 'Vampire, vampire', goal: 3, task: 'Attacks beaten', brief: 'Aircraft come in three waves and fire missiles at you. Survive' },
  { k: 'rescue', name: 'Pilots in the water', goal: 3, task: 'Pilots picked up', brief: 'Three pilots drift in the cold sea. Fetch them by ship or by helicopter' },
  { k: 'surface', name: 'Line of battle', goal: 3, task: 'Warships sunk', brief: 'An enemy squadron comes towards the coast. Sink three warships' },
  { k: 'swarm', name: 'Wasps', goal: 6, task: 'Missile boats sunk', brief: 'Six fast missile boats attack a tanker. Keep her afloat' },
  { k: 'carrier', name: 'Carrier screen', goal: 1, task: 'Carrier through', brief: 'Take your place beside the carrier. Submarines and aircraft look for her', level: 1 },
  { k: 'carrier', name: 'Strike group', goal: 1, task: 'Carrier through', brief: 'Submarines, warships, missile boats and aircraft, all at once. The carrier must get through', level: 1.5 },
];
/** After the last job the war goes on: every patrol another job, another sea, and more enemies. */
const AFTER = ['carrier', 'hunt', 'surface', 'air', 'convoy', 'swarm', 'rescue'], TITLES = { carrier: ['Carrier at sea', 'Long way round', 'Strike group'], hunt: ['Silent water', 'Wolf pack', 'Deep hunters'], surface: ['Smoke on the horizon', 'Enemy squadron', 'Guns at dawn'], air: ['Red sky', 'Under fire', 'Storm of steel'], convoy: ['Thin line', 'Slow convoy', 'Last mile'], swarm: ['Fast and many', 'Wasps again', 'Knives in the dark'], rescue: ['Men overboard', 'Cold water', 'No one stays behind'] };
export function job(n, seed = 0) {
  if (JOBS[n]) return { level: 1, ...JOBS[n], n }; const e = n - JOBS.length + 1, r = (a) => Math.abs(Math.sin((n * 12.9898 + seed * 78.233 + a * 37.719)) * 43758.5453) % 1, k = AFTER[(Math.floor(r(1) * 3) + e * 3) % AFTER.length], base = JOBS.find((j) => j?.k === k), level = 1.2 + e * 0.28, goal = { hunt: Math.min(6, 2 + (e >> 1)), air: Math.min(7, 3 + (e >> 1)), surface: Math.min(8, 3 + (e >> 1)), swarm: Math.min(14, 6 + e) }[k] ?? base.goal;
  return { ...base, n, k, level, goal, endless: e, name: TITLES[k][Math.floor(r(2) * 3)], brief: { hunt: `${goal} enemy submarines are in these waters. Find them and sink them`, air: `Aircraft come in ${goal} waves and fire missiles at you. Survive`, surface: `An enemy squadron is out. Sink ${goal} warships`, swarm: `${goal} fast missile boats attack a tanker. Keep her afloat` }[k] ?? base.brief };
}
