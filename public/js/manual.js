// How a torpedo gets into its tube: the board on the bulkhead, and the list at the edge of the screen that follows your work.
import { LOAD_STEPS } from '/shared/world.js';
export const STEPS = [
  ['Open the vent valve', 'Upper wheel. Air can come in from above'], ['Open the drain valve', 'Lower wheel. The sea water runs out into the tank'], ['Wait until the glass is empty', 'Water behind the door means nobody opens it'], ['Open the breech door', 'Turn its wheel until the bolts let go, then pull'],
  ['Lever: torpedo onto the tray', 'The machine fetches it from the rack'], ['Lever: ram it into the tube', 'The ram pushes it all the way in'], ['Connect the guidance cable', 'Through it you set the course'], ['Shut and lock the breech door', 'Push it shut, then turn the wheel until it locks'], ['Shut both valves', 'Open valves would let the sea into the boat'],
];
/** Which step of the list tube T is at, 0..8; 9 = loaded. T as the server sends it */
export function stage(T) { const [step, , , wet, , , vent, drain, water] = T; if (!step) return 9; if (step === 1) return wet > 0 || water > 0.02 ? (vent < 0.95 ? 0 : drain < 0.95 ? 1 : 2) : 3; return step === 6 ? 8 : step + 2; }
/** The work at one tube as HTML */
export function sheet(i, T) {
  const at = stage(T), t = T[3] > 0 ? 'The outer door is closing' : at === 2 ? `Water in the tube: ${Math.round(T[8] * 100)} %` : at === 9 ? 'Ready to fire' : LOAD_STEPS[T[0]] && T[2] ? 'The machine is working' : '';
  return `<h3>Tube ${i + 1}</h3><ol>${STEPS.map(([a, b], n) => `<li class="${n < at ? 'ok' : n === at ? 'now' : ''}">${a}${n === at ? `<small>${b}</small>` : ''}</li>`).join('')}</ol>${t ? `<p>${t}</p>` : ''}`;
}
/** The enamel board by the tubes: a cut through the tube with everything named, then the steps */
export function board(g, w, h) {
  const F = (s, k = 600) => { g.font = `${k} ${s}px "Barlow Condensed"`; }, T = (t, x, y, s, c = '#1b2126', a = 'left', k = 600) => { F(s, k); g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); }, L = (a, b, c, d, col = '#1b2126', q = 3) => { g.strokeStyle = col; g.lineWidth = q; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  g.fillStyle = '#e4e2d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d3a4d'; g.fillRect(0, 0, w, 74); T('LOADING A TORPEDO TUBE', w / 2, 39, 48, '#f3f1e6', 'center', 700);
  // the cut: sea on the left, torpedo room on the right
  const y = 196, x0 = 130, x1 = w - 170; g.fillStyle = '#7fb0c4'; g.fillRect(16, 96, x0 - 16, 206); g.fillStyle = '#c9c7ba'; g.fillRect(x0, 96, 22, 206); g.fillRect(x1 - 12, 96, 22, 206); g.fillStyle = '#a9cbd8'; g.fillRect(x0, y - 40, x1 - x0, 80); g.fillStyle = '#5d6a70'; g.fillRect(x0 - 8, y - 50, x1 - x0 + 16, 10); g.fillRect(x0 - 8, y + 40, x1 - x0 + 16, 10);
  g.fillStyle = '#3c5a3f'; g.beginPath(); g.moveTo(x0 + 78, y - 22); g.lineTo(x1 - 120, y - 22); g.lineTo(x1 - 70, y - 9); g.lineTo(x1 - 70, y + 9); g.lineTo(x1 - 120, y + 22); g.lineTo(x0 + 78, y + 22); g.quadraticCurveTo(x0 + 44, y, x0 + 78, y - 22); g.fill();
  g.fillStyle = '#a5301f'; g.fillRect(x0 - 14, y - 52, 14, 104); g.fillRect(x1 + 2, y - 52, 14, 104); L(x1 - 40, y - 50, x1 - 40, y - 92, '#1f5f86', 8); L(x1 - 40, y + 50, x1 - 40, y + 92, '#1f5f86', 8); for (const q of [-1, 1]) { g.fillStyle = '#d1a021'; g.beginPath(); g.arc(x1 - 40, y + q * 72, 14, 0, 7); g.fill(); g.strokeStyle = '#1b2126'; g.lineWidth = 3; g.stroke(); }
  T('SEA', 66, 118, 28, '#12303d', 'center', 700); T('OUTER', 66, 258, 24, '#a5301f', 'center', 700); T('DOOR', 66, 282, 24, '#a5301f', 'center', 700); T('BREECH', x1 + 88, y - 12, 26, '#a5301f', 'center', 700); T('DOOR', x1 + 88, y + 14, 26, '#a5301f', 'center', 700); T('VENT: AIR IN', x1 - 64, y - 76, 26, '#1f5f86', 'right', 700); T('DRAIN: WATER OUT', x1 - 64, y + 78, 26, '#1f5f86', 'right', 700);
  STEPS.forEach(([a, b], i) => { const Y = 340 + i * 58; g.fillStyle = '#1d3a4d'; g.beginPath(); g.arc(46, Y, 21, 0, 7); g.fill(); T(String(i + 1), 46, Y + 2, 29, '#fff', 'center', 700); T(a, 82, Y - 10, 31, '#14191d', 'left', 700); T(b, 82, Y + 16, 23, '#4a555b'); });
  g.fillStyle = '#a5301f'; g.fillRect(0, h - 96, w, 96); T('NEVER OPEN BOTH DOORS', w / 2, h - 66, 36, '#fff', 'center', 700); T('To fire: flood, even the pressure, outer door, shoot', w / 2, h - 28, 27, '#ffe9c9', 'center');
}
