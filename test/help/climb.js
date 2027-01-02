// Climbs a ladder in small steps, the way the game does, and turns the wheel of the bridge hatch when it is shut.
import { LADDERS, HATCH_STOP } from '../../shared/ladders.js';
export function ride(g, id, up) {
  const p = g.players.get(id), L = LADDERS[p.lad], d = (up ? 1 : -1) * L.up, name = p.lad; let t = p.lt, stuck = 0;
  for (let i = 0; i < 400 && p.lad; i++) {
    const was = p.lt; t = Math.min(L.T, Math.max(0, p.lt + d * 0.06)); g.input(id, { t: 'move', yaw: 0, pitch: 0, k: t }); g.step(0.05); if (t <= 0 || t >= L.T) g.input(id, { t: 'climb', to: 'off' });
    if (p.lad === 'main' && up && p.lt === was && was >= HATCH_STOP - 0.01 && ++stuck > 3) return 'hatch';
  }
  return p.lad ? 'stuck' : name;
}
export function wheel(g, id) { const from = g.sub.hk; g.input(id, { t: 'work', k: 'hatch' }); for (let i = 0; i < 120; i++) g.step(0.05); g.input(id, { t: 'work', k: null }); return g.sub.hk !== from; }
/** From the control room to the bridge, hatch and all */
export function toBridge(g, id) { g.input(id, { t: 'climb' }); if (ride(g, id, true) === 'hatch') { wheel(g, id); ride(g, id, true); } return g.players.get(id).top; }
