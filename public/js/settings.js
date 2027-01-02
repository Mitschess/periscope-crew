// The settings: one book with four tabs. The main menu shows it on its own page, in the game Esc opens it over the boat.
import { GROUPS, K } from './keys.js';
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }, button = (text, go, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = go; return b; };
const TABS = [['picture', 'Picture'], ['sound', 'Sound'], ['mic', 'Friends'], ['keys', 'Controls']];

export class Settings {
  /** o: { look, fps, volume, voices, intro: { get, set }, sound, voice, leave() -> { text, go: [[label, fn]] } } */
  constructor(o) {
    this.o = o; this.tab = 'picture'; this.box = null; this.wait = null;
    addEventListener('keydown', (e) => {      // a new key for one of the jobs: nobody else hears this press
      if (!this.wait) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; const { c, cap } = this.wait;
      if (e.code === 'Escape') return this.drop(); const no = K.refuse(e.code); if (no) { this.note(no, true); cap.classList.remove('no'); void cap.offsetWidth; cap.classList.add('no'); return; }
      this.wait = null; const other = K.set(c, e.code); this.page(); const job = (q) => GROUPS.flatMap((g) => g[1]).find((r) => r[0] === q)[1].split(',')[0]; this.note(other ? `${job(c)} is now ${K.label(c)}. ${job(other)} moved to ${K.label(other)}` : `${job(c)} is now ${K.label(c)}`); this.o.sound.blip?.(880); this.box.querySelector(`[data-job=${c}]`)?.focus({ preventScroll: true });
    }, true);
    addEventListener('pointerdown', (e) => { if (this.wait && !this.wait.cap.contains(e.target)) this.drop(); }, true);
  }
  /** Builds the book in a box. foot: buttons at the bottom */
  open(box, foot = null) {
    this.box = box; box.classList.add('st'); this.tabs = el('div', 'st-tabs'); this.tabs.setAttribute('role', 'tablist'); this.body = el('div', 'st-page'); this.body.setAttribute('role', 'tabpanel'); this.say = el('p', 'st-note'); this.say.setAttribute('role', 'status');
    this.tabs.append(...TABS.map(([id, name]) => { const b = button(name, () => this.pick(id)); b.setAttribute('role', 'tab'); b.dataset.id = id; b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.code]; if (!d) return; e.preventDefault(); e.stopPropagation(); this.pick(TABS[(TABS.findIndex((t) => t[0] === id) + d + 4) % 4][0]); this.tabs.querySelector('[aria-selected=true]').focus(); }; return b; }));
    box.replaceChildren(this.tabs, el('div', 'st-paper', this.body, el('div', 'st-foot', this.say, ...(foot ? [foot] : [])))); this.page();
  }
  close() { this.wait = null; this.box?.replaceChildren(); this.box = null; }
  pick(id) { if (this.tab === id) return; this.tab = id; this.o.sound.blip?.(640); this.page(); this.body.scrollTop = 0; }
  note(t, bad = false) { this.say.textContent = t; this.say.classList.toggle('bad', bad); }
  drop() { this.wait = null; this.note(''); this.page(); }
  async page() {
    if (!this.box) return; for (const b of this.tabs.children) { const on = b.dataset.id === this.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; } this.note(''); const t = this.tab, rows = await this[t](); if (!this.box || this.tab !== t) return; const at = this.body.scrollTop; this.body.className = 'st-page st-' + t; this.body.replaceChildren(...rows); this.body.scrollTop = at;
  }
  // ---------- the parts of a page ----------
  row(name, hint, control) { return el('div', 'st-row', el('div', '', el('b', '', name), ...(hint ? [el('small', '', hint)] : [])), control); }
  choice(name, list, q) { const g = el('div', 'st-pick'), show = () => { for (const b of g.children) b.setAttribute('aria-pressed', String(b.v === q.get())); }; g.setAttribute('role', 'group'); g.setAttribute('aria-label', name); g.append(...list.map(([v, t]) => { const b = button(t, () => { q.set(v); show(); this.o.sound.blip?.(760); }); b.v = v; return b; })); show(); return g; }
  onoff(name, q) { return this.choice(name, [[true, 'On'], [false, 'Off']], q); }
  slide(name, [min, max, step], q) { const o = el('output', '', q.get() + '%'), i = Object.assign(el('input'), { type: 'range', min, max, step, value: q.get() }); i.setAttribute('aria-label', name); i.oninput = () => { o.textContent = i.value + '%'; q.set(+i.value); }; return el('div', 'st-slide', i, o); }
  // ---------- the pages ----------
  picture() { const o = this.o; return [this.row('Graphics', 'Light is the quickest and keeps a laptop cool.', this.choice('Graphics', [['light', 'Light'], ['normal', 'Normal'], ['high', 'High']], o.look)), this.row('Frame limit', 'Fewer pictures a second means less heat and less fan noise.', this.choice('Frame limit', [[30, '30'], [60, '60'], [0, 'No limit']], o.fps)), this.row('Opening film', 'The film when the game starts.', this.onoff('Opening film', o.intro)), this.row('Full screen', 'On or off at any time.', el('kbd', '', 'F11'))]; }
  sound() { const o = this.o; return [this.row('Game sound', 'Everything except your friends.', this.slide('Game sound', [0, 100, 5], o.volume)), this.row('Music', 'Plays in the main menu. All the way left: off.', this.slide('Music', [0, 100, 5], o.music)), this.row('Crew voices', 'The sailors of the computer call out what they see and do.', this.onoff('Crew voices', o.voices))]; }
  async mic() {
    const v = this.o.voice, again = () => this.page(), mics = await v.list(), out = [this.row('Join over the internet', 'On: a friend anywhere can come aboard with your boat code. PeerJS and Google introduce the two computers and see your internet address.', this.onoff('Join over the internet', this.o.net)), this.row('Talking', v.open ? 'Your crew hears you whenever you speak.' : `Hold ${K.label('KeyV')} while you speak.`, this.choice('Talking', [['hold', 'Hold a key'], ['open', 'Always on']], { get: () => v.opt.mode, set: (m) => { v.setMode(m); setTimeout(again, 0); } }))];
    if (v.mic) { const s = el('select', '', Object.assign(el('option', '', 'Windows default'), { value: '' }), ...mics.map((l) => Object.assign(el('option', '', l), { value: l, selected: l === v.opt.mic }))); s.setAttribute('aria-label', 'Microphone'); s.onchange = () => v.pick(s.value).then(again); out.push(this.row('Microphone', '', s)); } else out.push(this.row('Microphone', 'Off now. It also turns on the first time you talk.', button('Turn on', () => v.start().then(again), 'st-plain')));
    out.push(this.row('All friends', 'How loud the other players are.', this.slide('All friends', [0, 200, 10], { get: () => v.opt.vol, set: (n) => { v.opt.vol = n; v.save(); } })), ...[...v.friends.values()].filter((f) => !f.ai).map((f) => this.row(f.name, '', this.slide(f.name, [0, 200, 10], { get: () => v.volume(f), set: (n) => v.volume(f, n) })))); return out;
  }
  keys() {
    const cap = (c, name) => { const b = button(K.label(c), () => { if (this.wait) this.drop(); const live = this.box.querySelector(`[data-job=${c}]`); this.wait = { c, cap: live }; live.textContent = 'Press a key'; live.classList.add('wait'); this.note('Press the new key, or Esc to keep the old one'); }, 'st-key'); b.dataset.job = c; b.setAttribute('aria-label', `${name}: ${K.label(c)}. Change`); if (K.map[c] !== c) b.classList.add('own'); return b; };
    return [el('p', 'st-tip', 'Click a key to change it. The moving keys also work the rudder, the planes and the periscope.'), el('div', 'st-cols', ...GROUPS.map(([title, list]) => el('section', '', el('h3', '', title), ...list.map(([c, name]) => this.row(name, '', cap(c, name))))),
      el('section', '', el('h3', '', 'Mouse'), this.row('Speed', '', this.slide('Mouse speed', [20, 300, 10], { get: () => K.mouse.speed, set: (n) => { K.mouse.speed = n; K.saveMouse(); } })), this.row('Up is down', '', this.onoff('Up is down', { get: () => K.mouse.flip, set: (v) => { K.mouse.flip = v; K.saveMouse(); } })))), el('div', 'st-reset', button('Back to the standard keys', () => { K.reset(); this.page().then(() => this.note('All keys are standard again')); }, 'st-plain'))];
  }
}
