// An order from the captain on the screen of the friend who has to carry it out: what to do, where, with which key, and how far he is.
import { wrap } from '/shared/world.js';
import { STATIONS } from '/shared/world.js';
import { K } from './keys.js';
import { deg } from './panels.js';
const BELLS = ['astern', 'all stop', 'ahead slow', 'ahead half', 'ahead full', 'ahead flank'], k = (...l) => l.map((c) => `<kbd>${K.label(c)}</kbd>`).join('');
/** [what to do with the hands, how it stands now] */
const HOW = {
  course: (q, b) => { const d = wrap(q.v - b.h), g = Math.round(Math.abs(d) * 180 / Math.PI); return [`${d < 0 ? k('KeyA') : k('KeyD')} Turn ${d < 0 ? 'left' : 'right'}`, `${g}° to go, now ${deg(b.h)}°`]; },
  rudder: (q) => (q.v ? [`${q.v < 0 ? k('KeyA') : k('KeyD')} Hold the wheel over`, 'Until the next order'] : ['Let the wheel go', '']),
  speed: (q, b) => [`${q.v > b.throttle ? k('KeyR') + ' Faster' : k('KeyF') + ' Slower'}`, `Now ${BELLS[b.throttle]}`],
  depth: (q, b) => { const n = { 0: 'Digit1', 9: 'Digit2', 40: 'Digit3', 80: 'Digit4' }[q.v]; return [n ? k(n) + ' Set it' : `${q.v < b.want ? k('KeyW') + ' Trim up' : k('KeyS') + ' Trim down'}`, `Set to ${Math.round(b.want)} m, boat at ${Math.round(b.depth)} m`]; },
  silent: () => [k('KeyZ') + ' Silent switch', ''], pump: () => [k('KeyF') + ' Cabin drain', 'Or the blue wheel in the engine room'], blow: () => [k('Space') + ' Blow the tanks', ''], ping: () => [k('Space') + ' Ping', ''],
  ready: (q) => [`${k('Digit' + (q.i + 1))} then ${k('KeyF')}`, ''], fire: (q, b) => [`${k('Digit' + (q.i + 1))} then ${k('Space')}`, b.depth > 30 ? 'Too deep to fire: wait for 30 m' : 'Pick the target first'], wire: (q) => [`${k('Digit' + (q.i + 1))} then ${k('KeyW', 'KeyS')}`, 'The torpedo is on the wire'],
  lid: (q) => [`${k('Digit' + (q.n + 1))} then ${k('KeyF')}`, ''], missile: (q) => [`${k('Digit' + (q.n + 1))} then ${k('Space')}`, 'Open the lid first'],
};
let shown = '', from = new Set();
/** box: the element. st: the post he sits at. Returns true when an order has just arrived. */
export function taskSlip(box, s, id, st, hide) {
  const L = (s.tasks?.list || []).filter((q) => q.to === id && q.age > 0.4), on = L.length > 0 && !hide; box.hidden = !on; if (!on) { shown = ''; if (!L.length) from.clear(); return false; }
  const html = '<h3>From the captain</h3>' + L.slice(-3).reverse().map((q) => { const at = STATIONS[q.post], there = st === q.post, [how, now] = HOW[q.a]?.(q, s.sub) ?? ['', '']; return `<div><b>${q.text}</b><p>${there ? how : `Go to <em>${at?.name ?? q.post}</em>`}</p>${there && now ? `<small>${now}</small>` : ''}</div>`; }).join(''); if (html !== shown) { shown = html; box.innerHTML = html; }
  const fresh = L.some((q) => !from.has(q.id)); for (const q of L) from.add(q.id); if (fresh) { box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); } return fresh;
}
