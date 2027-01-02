// Choosing a boat at the desk in the barracks (a folder with a photograph of each), and the first job in the menu.
import { BOATS } from '/shared/boats.js';
import { MISSIONS } from '/shared/missions.js';
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
export const KINDS = Object.keys(BOATS);

/** A window with an arrow on either side. list: the values, show(v) -> nodes for the window */
function dial(label, list, show, get, set, o = {}) {
  const win = el('output', 'bp-win'), turn = (d) => () => { if (box.classList.contains('fixed')) return; set(list[(list.indexOf(get()) + d + list.length) % list.length]); o.blip?.(); draw(); }, arrow = (d, t) => { const b = el('button', 'bp-go', d < 0 ? '‹' : '›'); b.type = 'button'; b.setAttribute('aria-label', t); b.onclick = turn(d); return b; }, box = el('div', 'bp ' + (o.cls || ''), el('span', 'bp-t', label), el('div', 'bp-row', arrow(-1, `${label}: previous`), win, arrow(1, `${label}: next`)));
  const draw = () => { win.replaceChildren(...show(get())); o.after?.(); }; draw(); return { box, draw };
}
const meter = (name, v, text) => { const u = el('u'); u.style.width = Math.round(Math.min(1, v) * 100) + '%'; return el('span', 'bk-m', el('b', '', name), el('i', '', u), el('em', '', text)); };
/** The folder on the desk. o: now (the boat alongside), fixed (why it cannot be changed), pick(k), close(), blip() */
export function boatBook(root, o) {
  let k = o.now; const photo = Object.assign(el('img'), { alt: '' }), stamp = el('span', 'bk-stamp', 'Alongside'), name = el('h3'), line = el('p'), facts = el('div', 'bk-ms'), why = el('p', 'bk-why'), go = el('button', 'bk-go'), no = el('button', 'bk-no', 'Close the folder'), tabs = KINDS.map((q) => { const b = el('button', '', BOATS[q].name); b.type = 'button'; b.setAttribute('role', 'tab'); b.onclick = () => { if (k === q) return; k = q; o.blip?.(); draw(); }; return b; }); go.type = no.type = 'button';
  const draw = () => { const B = BOATS[k]; photo.src = `/img/boats/${k}.jpg`; photo.alt = `The ${B.name} on the surface`; stamp.hidden = k !== o.now; name.textContent = B.name; line.textContent = B.line; facts.replaceChildren(el('span', 'bk-size', `${B.size[0]} m long, ${B.size[1]} m wide`), meter('Speed', B.speed / 1.2, ''), meter('Quiet', 0.55 / B.noise, ''), meter('Strong', 0.5 / B.hurt, ''), meter('Depth', B.crush / 130, `${B.crush} m`)); why.textContent = o.fixed || (k === o.now ? 'This one lies at the quay now.' : 'Everybody goes ashore, she sails, and the tugs bring this one in. Sleep in a bunk to make the wait short.'); go.textContent = `Ask for the ${B.name}`; go.disabled = !!o.fixed || k === o.now; tabs.forEach((t, i) => { const on = KINDS[i] === k; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; }); };
  go.onclick = () => o.pick(k); no.onclick = () => o.close(); root.replaceChildren(el('div', 'bk', Object.assign(el('div', 'bk-tabs', ...tabs), { role: 'tablist' }), el('div', 'bk-page', el('figure', '', photo, stamp), el('div', 'bk-text', name, line, facts, why, el('div', 'bk-row', no, go))))); draw();
  return { turn(d) { tabs[(KINDS.indexOf(k) + d + KINDS.length) % KINDS.length].click(); tabs[KINDS.indexOf(k)].focus({ preventScroll: true }); }, focus() { tabs[KINDS.indexOf(k)].focus({ preventScroll: true }); } };
}
/** Where to begin: one of the jobs */
export function jobDial(get, set, o) { return dial('Start with', MISSIONS.map((m, i) => (m ? i : 0)).filter(Boolean), (n) => [el('small', '', `Patrol ${n}`), el('b', '', MISSIONS[n].name), el('small', 'bp-l', MISSIONS[n].brief)], get, set, { ...o, cls: 'bp-job' }); }
