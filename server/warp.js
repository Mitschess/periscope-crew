// Time runs faster on a long way: two, four or eight steps instead of one. Both games use it. As soon as something happens it runs normally again.
export const WARPS = [1, 2, 4, 8];
/** One beat of the server's clock. g.busy() says why time must not run faster now, or '' */
export function tick(g, dt) {
  g.now = (g.now ?? 0) + dt; const n = g.warp ?? 1;
  for (let i = 0; i < n; i++) { if (g.warp > 1) { const why = g.busy(); if (why) { g.warp = 1; g.emit('warp', { n: 1, why }); g.log(`${why}. Time runs normally`, 'info'); g.step(dt); return; } } g.step(dt); if ((g.warp ?? 1) !== n) return; }
}
/** Somebody asks for it. The captain and the helmsman may, and so may a player who is alone */
export function setWarp(g, p, n, helm) {
  if (!WARPS.includes(n) || n === (g.warp ?? 1)) return; const no = (text) => g.emit('deny', { id: p.id, text });
  if (!helm && p.color !== 0 && g.humans.length > 1) return no('The captain or the helmsman decides how time runs'); const why = n > 1 && g.busy(); if (why) return no(`${why}: time runs normally`);
  g.warp = n; g.emit('warp', { n, by: p.name });
}
