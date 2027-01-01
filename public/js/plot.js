/** The weapons plot must be calm: a sonar fix is up to 32 m off and changes every few seconds, so each ship keeps one place that glides, and the range moves in steps. */
const RANGES = [600, 900, 1500, 2400, 3600], calm = { time: 0, at: new Map(), far: 900 };
export function steady(s, target, M = calm) {
  const dt = s.time - M.time; M.time = s.time; if (dt < 0 || dt > 20) { M.at.clear(); M.far = 900; }
  for (const id of M.at.keys()) if (!s.contacts.some((c) => c.id === id)) M.at.delete(id);
  for (const c of s.contacts) { const m = M.at.get(c.id); if (!m || Math.hypot(c.x - m.x, c.z - m.z) > 220) { M.at.set(c.id, { x: c.x, z: c.z }); continue; } const k = 1 - Math.exp(-Math.max(0, dt) / (c.src === 'sonar' ? 6 : 1.5)); m.x += c.vx * dt; m.z += c.vz * dt; m.x += (c.x - m.x) * k; m.z += (c.z - m.z) * k; }
  const t = M.at.get(target); if (t) { const d = Math.hypot(t.x - s.sub.x, t.z - s.sub.z) * 1.1, fit = (v) => RANGES.find((r) => r >= v) ?? RANGES.at(-1); if (d > M.far) M.far = fit(d); else if (fit(d * 1.2) < M.far) M.far = fit(d * 1.2); }
  return M;
}
