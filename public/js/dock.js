// The little plan that helps to park her by hand: quay, berth and boat seen from above, the gap at both ends, and the next thing to do.
import { PIERS } from '/shared/world.js';
import { QUAY } from '/shared/harbour.js';
import { SLOT, WALL, lie } from '/shared/docking.js';
import { hull } from '/shared/boats.js';
import { K } from './keys.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), W = 300, H = 330, KN = 1.94;
export class DockPlan {
  constructor() { this.box = Object.assign(document.createElement('section'), { id: 'dock', hidden: true }); this.cv = document.createElement('canvas'); this.keys = document.createElement('p'); this.box.append(this.cv, this.keys); document.getElementById('hud').append(this.box); this.zoom = 1; }
  /** may: does this player steer her? */
  update(s, may, seat, dt) { this.box.classList.toggle('cap', !seat);
    const P = s.port, moored = P?.k === 'moored' && !P.next, on = !!P && may && (!!P.hand || P.k === 'lines' || (moored && seat)); this.box.hidden = !on; if (!on) return; const k = (c, t) => `<span><kbd>${K.label(c)}</kbd>${t}</span>`;
    const t = moored ? k('KeyR', 'Leave with the tugs') + k('KeyU', 'Cast off, no tugs') : P.k === 'lines' ? '' : P.tow ? 'The tugs are coming' : (seat ? k('KeyW', 'Push to the quay') + k('KeyS', 'Push off') + k('KeyA', 'Turn') + k('KeyD', 'Turn') : '') + k('KeyU', 'Call the tugs'); if (this.was !== t) this.keys.innerHTML = this.was = t; this.cv.hidden = moored; if (moored) return;
    const d = Math.min(2, devicePixelRatio || 1); if (this.cv.width !== W * d || this.cv.height !== H * d) { this.cv.width = W * d; this.cv.height = H * d; } const g = this.cv.getContext('2d'), q = lie(s.sub); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const want = clamp(250 / Math.max(52, Math.abs(q.z) + hull.bow + 12, Math.abs(q.x) + 40), 1.2, 4.2); this.zoom += (want - this.zoom) * Math.min(1, dt * 2); const u = this.zoom, X = (x) => W - 46 + (x - WALL) * u, Y = (z) => 142 + z * u, text = (t, x, y, px, c, al = 'left', w = 600) => { g.font = `${w} ${px}px "Barlow Condensed"`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y); };
    g.save(); g.beginPath(); g.rect(0, 0, W, 268); g.clip(); g.fillStyle = '#0c2833'; g.fillRect(0, 0, W, 268); g.fillStyle = '#6f7a7b'; g.fillRect(X(QUAY[0]), -10, 400, 300); g.fillStyle = '#a7b0ae'; g.fillRect(X(QUAY[0]), -10, 3, 300); for (const [a, b, c, e] of PIERS) { g.fillStyle = '#6f7a7b'; g.fillRect(X(a), Y(c), (b - a) * u, (e - c) * u); }
    const ok = !P.hint; g.strokeStyle = ok ? '#5fe3a1' : '#e9b44c'; g.lineWidth = 2; g.setLineDash([7, 6]); this.boat(g, X(0), Y(0), 0, u); g.stroke(); g.setLineDash([]); for (const z of [-hull.bow * 0.6, hull.stern * 0.6]) { g.fillStyle = '#20282a'; g.fillRect(X(QUAY[0]) + 5, Y(z) - 3, 7, 6); }
    this.boat(g, X(q.x), Y(q.z), q.a, u); g.fillStyle = '#d7e2e2'; g.fill(); g.save(); g.translate(X(q.x), Y(q.z)); g.rotate(q.a); g.fillStyle = '#39494f'; g.fillRect(-1.3 * u, -6 * u, 2.6 * u, 11 * u); g.restore();
    if (q.x > -60 && Math.abs(q.a) < 0.8) for (const [v, z] of [[q.bow, q.z - hull.bow * 0.72], [q.aft, q.z + hull.stern * 0.72]]) { const x = X(WALL - v), y = clamp(Y(z), 14, 254), c = v < 0.3 ? '#5fe3a1' : v < 5 ? '#ffd36b' : '#d7e2e2'; g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(X(WALL), y); g.stroke(); text(`${v.toFixed(v < 10 ? 1 : 0)} m`, W - 38, y, 17, '#101617', 'left', 700); }
    g.restore(); const v = Math.abs(s.sub.speed), fast = v > 2.2 && q.d < 45; text('SPEED', 4, 284, 15, '#93a6ab'); text(`${(v * KN).toFixed(1)} kn`, 46, 284, 21, fast ? '#ff7a62' : '#eef4f3', 'left', 700); text('ANGLE', 168, 284, 15, '#93a6ab'); text(`${Math.round(Math.abs(q.a) * 57.3)}°`, 212, 284, 21, Math.abs(q.a) < SLOT.a ? '#5fe3a1' : '#eef4f3', 'left', 700);
    text(P.k === 'lines' ? 'The dock hands make her fast' : fast ? 'Slower!' : P.hint || 'Hold her there', 4, 313, 23, P.k === 'lines' || ok ? '#5fe3a1' : fast ? '#ff7a62' : '#ffd36b', 'left', 700);
  }
  boat(g, x, y, a, u) { const c = Math.cos(a), n = Math.sin(a), L = [[0, -hull.bow], [0.72, -hull.bow + 3], [1, -hull.bow + 9], [1, hull.stern * 0.5], [0.45, hull.stern * 0.85], [0.1, hull.stern]], all = [...L, ...L.slice(1).reverse().map(([p, q]) => [-p, q])]; g.beginPath(); all.forEach(([p, q], i) => { const X = p * hull.half * u, Y = q * u; g[i ? 'lineTo' : 'moveTo'](x + X * c - Y * n, y + X * n + Y * c); }); g.closePath(); }
}
