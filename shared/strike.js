// The last job: one big missile, two keys. The island has been cleared: nobody lives there.
import { ISLANDS } from './world.js';
export const TARGET = ISLANDS[1];                       // Jan Mayen, alone between Greenland and Norway
export const AREA_R = 200;                              // the launch area on the chart
export const WINDOW = [15, 35], SLOW = 1.6;             // depth and speed for an open silo (m, m/s)
export const RADIO = 14;                                // the order only comes in up here
export const KEY_TIME = 0.9;                            // seconds to turn a key
/** The two locks: the captain’s in the control room, the other one in missile control. Too far apart for one pair of hands. yaw: which way the box looks */
export const LOCKS = { keyA: { x: 2.06, y: 1.44, z: 0.14, yaw: -Math.PI / 2, name: 'Captain’s key' }, keyB: { x: -2.06, y: 1.44, z: 18.8, yaw: Math.PI / 2, name: 'Weapons key' } };
/** Where somebody stands to turn one */
export const STAND = { keyA: { x: 1.45, z: 0.1 }, keyB: { x: -1.35, z: 18.85 } };
export const WAVE = 210;                                // how fast the shock runs out from the island, m/s
