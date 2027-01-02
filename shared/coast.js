// The real coasts of the North Atlantic, the Norwegian Sea and the Barents Sea, drawn by hand from longitudes and latitudes and
// shrunk so that a patrol lasts minutes instead of weeks: one kilometre of the real sea is two metres here. North is up (-Z).
const RAD = Math.PI / 180, MID = [66, 5], S0 = Math.sin(MID[0] * RAD), C0 = Math.cos(MID[0] * RAD);
export const SCALE = 2, EDGE = 4600;
/** Longitude, latitude to metres in the game (azimuthal: true distances from the middle of the chart) */
export function project(lon, lat) {
  const a = lat * RAD, l = (lon - MID[1]) * RAD, s = Math.sin(a), c = Math.cos(a), q = Math.acos(Math.min(1, S0 * s + C0 * c * Math.cos(l))), k = q < 1e-9 ? 1 : q / Math.sin(q), R = 6371 * SCALE;
  return [R * k * c * Math.sin(l), -R * k * (C0 * s - S0 * c * Math.cos(l))];
}
/** And back: [longitude, latitude] */
export function unproject(x, z) {
  const R = 6371 * SCALE, X = x / R, Y = -z / R, q = Math.hypot(X, Y); if (q < 1e-9) return [MID[1], MID[0]];
  const s = Math.sin(q), c = Math.cos(q); return [MID[1] + Math.atan2(X * s, q * C0 * c - Y * S0 * s) / RAD, Math.asin(c * S0 + Y * s * C0 / q) / RAD];
}

// high: how far the hills rise behind the shore. cold: 0 green, 1 ice
const LAND = [
  { name: 'Great Britain', high: 34, cold: 0, at: [-5.7, 50.1, -4.2, 50.3, -3.5, 50.3, -2.9, 50.7, -1.9, 50.6, 0.3, 50.8, 1.4, 51.2, 0.7, 51.5, 1.2, 51.8, 1.75, 52.5, 1.6, 52.85, 0.4, 52.9, 0.3, 53.5, -0.1, 53.7, -0.2, 54.1, -1.2, 54.6, -1.6, 55.2, -2, 55.8, -3.1, 56, -2.6, 56.3, -2.1, 57.1, -1.8, 57.6, -3.9, 57.6, -4, 57.9, -3.1, 58.4, -3.1, 58.65, -4.9, 58.6, -4.9, 58, -5, 57.3, -4.9, 56.7, -5, 56.1, -5.2, 55.5, -4.7, 55.4, -4.9, 54.8, -4.4, 54.7, -3.1, 54.9, -3.5, 54.4, -2.9, 54, -3.1, 53.4, -4.5, 53.3, -4.3, 52.8, -4.1, 52.4, -5.2, 51.9, -4.3, 51.6, -3, 51.5, -3.1, 51.2, -4.3, 51.1, -5, 50.4] },
  { name: 'Ireland', high: 26, cold: 0, at: [-6.2, 52.2, -6.1, 53.3, -5.7, 54.4, -6.2, 55.1, -7.3, 55.3, -8.4, 55, -8.5, 54.4, -10, 54.2, -9.9, 53.4, -9, 53.2, -9.8, 52.6, -10.3, 52.1, -10, 51.6, -8.6, 51.7, -7, 52.1] },
  { name: 'Iceland', high: 68, cold: 0.55, at: [-22.7, 63.8, -21, 63.8, -18.8, 63.4, -16.5, 63.9, -14.6, 64.4, -13.6, 65.1, -14.7, 65.8, -14.8, 66.35, -16.2, 66.5, -17.5, 66.1, -18.3, 66.15, -20.3, 66.1, -21.3, 65.4, -21.6, 66, -22.5, 66.45, -24.3, 65.6, -22.2, 65.4, -24, 64.85, -22.3, 64.6, -21.9, 64.3] },
  { name: 'Greenland', high: 120, cold: 1, at: [-43.9, 59.9, -42.8, 61, -42, 62.5, -40.8, 64.2, -39.5, 65.5, -37.5, 65.8, -34, 66.6, -32, 68, -27, 68.5, -22.5, 70, -25.5, 70.6, -22, 71.2, -24, 72.3, -20.5, 73.5, -19, 75, -19.5, 76.3, -18.5, 77.3, -21, 78.7, -17.5, 80.1, -12, 81.5, -22, 82.5, -32, 83.6, -50, 82.5, -62, 81.5, -73, 78.3, -68, 76, -58, 75.2, -54.5, 72, -51, 69.5, -53.5, 67, -52, 64.5, -49, 61.5, -46, 60.3] },
  { name: 'Europe', high: 24, cold: 0, at: [-1.5, 46, -2.5, 47.3, -4.7, 48, -4.7, 48.6, -1.6, 48.7, -1.9, 49.7, 0.1, 49.5, 1.6, 50.3, 1.7, 50.9, 3.5, 51.5, 4.7, 52.9, 7, 53.4, 8.5, 53.7, 8.8, 54.2, 8.2, 55.5, 8.2, 56.8, 9.9, 57.4, 10.6, 57.7, 10.3, 56.6, 10.9, 56.4, 9.8, 55.4, 10, 54.6, 11.2, 54.2, 12.5, 54.4, 14.2, 53.9, 16.5, 54.5, 18.5, 54.7, 19.7, 54.4, 21, 55.3, 21, 56.8, 22.6, 57.7, 23.5, 57, 24.4, 57.4, 23.6, 58.7, 24.5, 59.5, 28, 59.5, 29.8, 59.95, 28.2, 60.6, 25, 60.2, 22.9, 59.9, 21.4, 60.9, 21.3, 62.5, 22.6, 63.8, 25.2, 65, 24.2, 65.8, 22, 65.5, 21.3, 64.5, 18.5, 63, 17.3, 61.7, 17.3, 60.6, 18.9, 59.9, 17.5, 58.7, 16.6, 57.5, 16, 56.2, 14.3, 55.5, 12.9, 55.5, 12.5, 56.3, 11.4, 58.5, 10.6, 59.3, 9.6, 58.9, 8, 58.1, 6.6, 58.1, 5.5, 58.8, 6.2, 59.4, 5.2, 59.5, 5, 60.3, 6.4, 61.05, 5, 61.2, 5, 61.9, 6.5, 62.7, 8.3, 63.4, 10.6, 63.6, 9.8, 64.1, 11.3, 65, 12.4, 66.1, 13.2, 67, 14.9, 67.5, 16.4, 68.4, 13, 67.9, 14.5, 68.9, 16, 69.3, 18.2, 70, 20.5, 70.2, 23.3, 70.8, 25.8, 71.1, 25.6, 70.3, 28, 71, 31, 70.3, 29, 70, 32, 69.8, 33.5, 69.4, 36.5, 69.1, 40.5, 67.8, 41.2, 66.7, 38.5, 66.1, 34, 66.7, 32.7, 67.1, 34.8, 65.5, 34.8, 64.5, 37, 63.9, 38, 64.4, 37, 65.1, 39.8, 64.6, 40.5, 64.7, 40, 65.8, 42.2, 66.4, 44, 66.1, 44.2, 68, 43.3, 68.6, 46, 68, 46.2, 66.9, 48, 67.6, 53, 68.6, 54, 68.2, 60, 68.7, 61, 69.7, 66, 69, 75, 72, 80, 60, 60, 45, 20, 43, -1.5, 43] },
  { name: 'Novaya Zemlya', high: 52, cold: 0.9, at: [51.5, 71.5, 53.5, 70.8, 57.5, 70.6, 56, 71.8, 57.5, 73.3, 61.5, 75.3, 68.5, 76.5, 67, 77, 60, 76.2, 55.5, 75, 53.5, 73.4, 52, 72.2] },
  { name: 'Spitsbergen', high: 74, cold: 1, at: [16.6, 76.6, 14, 77.5, 15.8, 78.3, 12, 78.5, 10.8, 79.5, 14, 79.8, 18, 80.1, 22, 80.4, 27, 80.1, 24, 79.2, 19, 79, 21.5, 78.3, 18.5, 77.3] },
  { name: 'Franz Josef Land', high: 50, cold: 1, at: [47, 80.2, 55, 80, 62, 80.4, 58, 81.5, 48, 81] },
];
const round = (name, lon, lat, r, high, cold, more) => { const [x, z] = project(lon, lat); return { name, x: Math.round(x), z: Math.round(z), r, high, cold, ...more }; };
/** Small islands, drawn larger than they are. The first is the headland on the west coast of Scotland with the American harbour. */
export const ISLES = [
  round('Scotland', -5.75, 57.95, 120, 30, 0), round('Jan Mayen', -8.5, 71, 150, 60, 0.75), round('Faroe Islands', -6.9, 62.1, 84, 26, 0.05), round('Shetland', -1.3, 60.3, 58, 8, 0), round('Bear Island', 19, 74.45, 60, 20, 0.7), round('Kola', 33.9, 69.55, 130, 30, 0.95),   // the headland north of Murmansk with the Russian base
  // and the headlands of the other harbours
  round('Keflavik', -22.9, 63.9, 126, 24, 0.5), round('Bergen', 4.55, 60.5, 126, 40, 0.3), round('Tromso', 18, 70.1, 126, 46, 0.5), round('Belushya', 51.8, 71.5, 126, 28, 0.9), round('Barentsburg', 13, 77.8, 126, 44, 1), round('Nagurskoye', 46.5, 80.6, 126, 24, 1),
];
/** Names on the chart. k: sea, strait, land, minor (only close up), isle or town */
export const PLACES = [
  ['NORWEGIAN SEA', 1, 68, 'sea'], ['BARENTS SEA', 36, 73.4, 'sea'], ['GREENLAND SEA', -6, 76, 'sea'], ['NORTH ATLANTIC', -21, 58, 'sea'], ['NORTH SEA', 3.2, 56.4, 'sea'], ['DENMARK STRAIT', -27, 66.9, 'strait'], ['BALTIC', 19.2, 58, 'strait'],
  ['GREENLAND', -36, 73, 'land'], ['ICELAND', -18, 65.35, 'land'], ['GREAT BRITAIN', -1.6, 53, 'land'], ['IRELAND', -8, 53.2, 'minor'], ['NORWAY', 9, 61.3, 'land'], ['SWEDEN', 15, 63.4, 'minor'], ['FINLAND', 26.5, 63, 'minor'], ['SOVIET UNION', 36, 60.5, 'land'], ['DENMARK', 9.2, 56.1, 'minor'], ['GERMANY', 10.5, 52.3, 'land'], ['FRANCE', 1, 48.2, 'land'], ['POLAND', 19, 52.6, 'minor'],
  ['SPITSBERGEN', 17, 78.8, 'land'], ['NOVAYA ZEMLYA', 58, 74, 'land'], ['JAN MAYEN', -8.5, 71, 'isle'], ['FAROE ISLANDS', -6.9, 62.1, 'isle'], ['SHETLAND', -1.3, 60.3, 'isle'], ['BEAR ISLAND', 19, 74.45, 'isle'],
  ['Reykjavik', -21.9, 64.2, 'town'], ['Bergen', 5.4, 60.4, 'town'], ['Tromso', 19, 69.7, 'town'], ['Murmansk', 33.1, 69, 'town'], ['Arkhangelsk', 40.5, 64.6, 'town'], ['Narvik', 17.4, 68.4, 'town'], ['Trondheim', 10.4, 63.4, 'town'], ['Leningrad', 30.3, 59.9, 'town'],
].map(([name, lon, lat, k]) => { const [x, z] = project(lon, lat); return { name, x, z, k }; });
/** Land borders, as lines */
export const BORDERS = [[11.2, 59, 12.5, 60.5, 12.2, 62.5, 14.1, 64.2, 15.5, 66.2, 18, 68.4, 20.5, 69.05, 25.7, 69.5, 28.9, 69.1, 30.9, 69.7], [24.2, 65.8, 23.7, 67.5, 20.5, 69.05], [28.9, 69.1, 29, 66.9, 30, 64, 31.5, 62.9, 27.8, 60.55], [14.3, 53.9, 14.8, 51], [19.7, 54.4, 23, 54.2, 23.6, 51.5], [11, 54, 11, 50.5], [8.6, 54.9, 9.5, 54.8], [2.5, 51.1, 6, 50, 8, 49], [7.1, 53.3, 6, 51]].map((L) => { const o = []; for (let i = 0; i < L.length; i += 2) o.push(project(L[i], L[i + 1])); return o; });

// ---------- how far is the shore? ----------
const CELL = 20, N = EDGE * 2 / CELL + 1, FAR = 420;
const shore = new Float32Array(N * N).fill(-FAR), high = new Float32Array(N * N), cold = new Float32Array(N * N);
{
  const near = new Float32Array(N * N).fill(FAR), land = new Uint8Array(N * N), who = new Uint8Array(N * N).fill(255), G = (v) => (v + EDGE) / CELL;
  LAND.forEach((L, n) => {
    const P = []; for (let i = 0; i < L.at.length; i += 2) P.push(project(L.at[i], L.at[i + 1]));
    P.forEach((a, k) => {       // every piece of coast touches only the cells around it
      const b = P[(k + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, i0 = Math.max(0, Math.floor(G(Math.min(a[0], b[0]) - FAR))), i1 = Math.min(N - 1, Math.ceil(G(Math.max(a[0], b[0]) + FAR))), j0 = Math.max(0, Math.floor(G(Math.min(a[1], b[1]) - FAR))), j1 = Math.min(N - 1, Math.ceil(G(Math.max(a[1], b[1]) + FAR)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * CELL - EDGE - a[0], z = j * CELL - EDGE - a[1], t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2)), d = Math.hypot(x - dx * t, z - dz * t), q = j * N + i; if (d < near[q]) { near[q] = d; who[q] = n; } }
    });
    for (let j = 0; j < N; j++) {   // inside: count the crossings along a row
      const z = j * CELL - EDGE, X = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[1] > z) !== (b[1] > z)) X.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }); X.sort((p, q) => p - q);
      for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil(G(X[k]))); i <= Math.min(N - 1, Math.floor(G(X[k + 1]))); i++) { land[j * N + i] = 1; if (who[j * N + i] === 255) who[j * N + i] = n; }
    }
  });
  const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = j * N + i, L = LAND[who[q]], x = i * CELL - EDGE, z = j * CELL - EDGE; let s = land[q] ? near[q] : -near[q], h = L?.high ?? 0, c = L?.cold ?? 0;
    if (L?.name === 'Europe') { const [lon, lat] = unproject(x, z), nor = ramp(57.6, 59.5, lat) * (1 - ramp(15, 27, lon - (lat - 60) * 0.9)); h += nor * 84; c = Math.max(ramp(67.5, 71.5, lat) * 0.5, nor * 0.35, ramp(65, 67.5, lat) * ramp(24, 29, lon) * 0.64); }
    for (const o of ISLES) { const e = o.r - Math.hypot(x - o.x, z - o.z); if (e > s) { if (s < 0) { h = o.high; c = o.cold; } s = e; } }
    shore[q] = s; high[q] = h; cold[q] = c;
  }
}
const pick = (A, x, z) => { const u = Math.max(0, Math.min(N - 1.001, (x + EDGE) / CELL)), v = Math.max(0, Math.min(N - 1.001, (z + EDGE) / CELL)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * N + i; return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + N] * (1 - a) + A[q + N + 1] * a) * b; };
/** Metres to the nearest shore: plus on land, minus at sea (never more than 420) */
export const shoreAt = (x, z) => pick(shore, x, z);
export const highAt = (x, z) => pick(high, x, z), coldAt = (x, z) => pick(cold, x, z);
export const shoreMap = { data: shore, n: N, cell: CELL };
