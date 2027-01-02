// The main menu is a periscope: every choice is something you can see out at sea. Turn the scope onto it and choose.
// Screens: the scope, join (4 letters), crew (pick a sailor), help, settings. main.js calls frame() every frame.
import * as THREE from 'three';
import { KINDS, SHIPS, navyOf, jobsOf, fleetPage, jobDial } from './boatpick.js';
import { Kit } from './kit.js';
import { CREW, buildCrew, animateCrew, buildShip } from './models.js';
import { ISLANDS, SUB_REST, SHIP_TYPES, clamp, groundHeight, wrap } from '/shared/world.js';
import { CREW_INFO } from '/shared/crew.js';

const DEG = Math.PI / 180, TURN = 116.6 * DEG;                 // the menu's 000 is turned so that the low sun stands at 272
const HOLM = ISLANDS[2];      // the menu looks at the Faroe Islands: open water all around
const FAR = 235, EYE = new THREE.Vector3(HOLM.x - Math.sin(120 * DEG + TURN) * FAR, 3.3, HOLM.z + Math.cos(120 * DEG + TURN) * FAR), HALF = 22;   // where our periscope sticks out of the sea, with the lighthouse island at 120; half the view, in degrees
const INK = [1, 5].includes.bind([1, 5]);                      // these crew colours need dark letters
const CHOICES = [
  { id: 'start', at: 0, name: 'Set sail', line: 'Take your own boat out' },
  { id: 'join', at: 60, name: 'Join a crew', line: 'Go aboard a friend’s boat' },
  { id: 'help', at: 120, name: 'How to play', line: 'Jobs, dangers and keys' },
  { id: 'train', at: 180, name: 'Training', line: 'Learn the boat, step by step' },
  { id: 'settings', at: 300, name: 'Settings', line: 'Picture, sound and your own keys' },
  { id: 'quit', at: 240, name: 'Exit game', line: 'Close the hatch and go home', app: true },
];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const keep = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const at = (deg, d, y = 0) => { const a = deg * DEG + TURN; return new THREE.Vector3(EYE.x + Math.sin(a) * d, y, EYE.z - Math.cos(a) * d); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (k, t = '') => { const s = el('span', '', el('kbd', '', k)); if (t) s.append(t); return s; };

export class Menu {
  constructor(o) {
    this.o = o; this.list = CHOICES.filter((c) => !c.app || o.isApp); this.on = false; this.screen = ''; this.yaw = -0.5; this.v = 0; this.goal = 0; this.sel = 0; this.locked = -1;
    this.idle = 9; this.dip = 1; this.dipTo = 0; this.iris = 0; this.irisTo = 1; this.zoom = 0; this.room = ''; this.host = ''; this.taken = []; this.color = clamp(Number(keep.get('pc-color') ?? 0) || 0, 0, CREW_INFO.length - 1); this.drops = []; this.push = 0; this.busy = false;
    this.build(); addEventListener('resize', () => this.on && this.fit()); addEventListener('keydown', (e) => this.on && this.keys(e));
  }

  // ---------- the page ----------
  build() {
    const R = this.root = document.getElementById('pm'); R.replaceChildren(); const logo = Object.assign(el('img', 'pm-logo'), { src: '/img/logo.svg', alt: 'Periscope Crew' });
    this.glass = el('div', 'pm-glass'); this.reticle = el('canvas'); this.shut = el('div', 'pm-shut load', 'Raising the periscope'); this.tags = this.list.map((c) => el('div', 'pm-tag', c.name)); this.big = el('div', 'pm-big'); this.glass.append(el('div', 'pm-lens'), this.reticle, ...this.tags, this.big, this.shut); this.glass.setAttribute('aria-hidden', 'true');
    this.dial = el('canvas', 'pm-dial'); this.scope = el('div', 'pm-scope', this.glass, Object.assign(el('img', 'pm-house'), { src: '/img/scope.webp', alt: '' }), this.dial); this.back = el('div', 'pm-room');
    this.rows = this.list.map((c, i) => { const b = el('button', 'pm-row', el('i'), el('b', '', c.name), el('small', '', String(c.at).padStart(3, '0'))); b.type = 'button'; b.dataset.id = c.id; b.onpointerenter = (e) => { if (e.pointerType === 'mouse') this.aim(i); }; b.onfocus = () => this.aim(i); b.onclick = () => this.choose(i); return b; });
    this.side = el('div', 'pm-side', el('h1', '', logo), el('p', 'pm-say', 'Ten submarines, fifteen warships, two navies. Play alone or with friends.'), el('nav', 'pm-rows', ...this.rows), el('p', 'pm-keys', el('span', '', el('kbd', '', 'A'), el('kbd', '', 'D'), 'Turn'), key('Enter', 'Choose')));
    this.panel = el('section', 'pm-panel'); this.panel.hidden = true; R.append(this.back, this.scope, this.side, this.panel);
    let down = null; const g = this.glass;
    g.onpointerdown = (e) => { down = { x: e.clientX, yaw: this.yaw, moved: 0 }; if (e.pointerType !== 'mouse') g.setPointerCapture(e.pointerId); };
    g.onpointermove = (e) => { if (this.screen !== 'scope' || this.busy) return; const r = this.r, dx = (e.clientX - this.cx) / r; if (e.pointerType === 'mouse') { if (Math.abs(e.movementX) < 200) this.nudge(e.movementX / r * 24 * DEG); this.push = Math.abs(dx) > 0.74 ? Math.sign(dx) : 0; } else if (down) { down.moved += Math.abs(e.movementX); this.goal = null; this.yaw = down.yaw - (e.clientX - down.x) / r * HALF * DEG; this.idle = 0; } };
    g.onpointerleave = () => { this.push = 0; };
    g.onpointerup = (e) => { const d = down; down = null; if (!d || d.moved > 14 || this.screen !== 'scope') return; const b = this.yaw / DEG + (e.clientX - this.cx) / this.r * HALF; let best = -1, far = 24; this.list.forEach((c, i) => { const q = Math.abs(wrap((c.at - b) * DEG)) / DEG; if (q < far) { far = q; best = i; } }); if (this.locked >= 0 && Math.abs(e.clientX - this.cx) < this.r * 0.55) best = this.locked; if (best >= 0) this.choose(best); };
  }

  /** Where the eyepiece goes: beside the list on a wide window, above it on a phone. */
  fit() {
    const W = innerWidth, H = innerHeight, tall = W / H < 1.12, r = this.r = Math.round(tall ? Math.min(W * 0.4, H * 0.215) : Math.min(H * 0.375, W * 0.215)), u = tall ? clamp(W / 420, 0.85, 1.5) : clamp(r / 405, 0.66, 2);
    this.cx = Math.round(tall ? W / 2 : W - r * 1.5 - Math.max(12, W * 0.016)); this.cy = Math.round(tall ? 97 * u + r * 1.27 : H / 2); const S = this.root.style; this.root.classList.toggle('tall', tall);
    for (const [k, v] of Object.entries({ cx: this.cx + 'px', cy: this.cy + 'px', r: r + 'px', u })) S.setProperty('--' + k, v);
    const q = Math.min(devicePixelRatio || 1, 2); this.q = q; this.reticle.width = this.reticle.height = Math.round(r * 2 * q); this.paintDial(q);
  }

  /** The engraved ring: degrees, and the name of every choice at its own bearing. It turns with the periscope. */
  paintDial(q) {
    const r = this.r * q, n = Math.round(r * 2.44), c = this.dial; c.width = c.height = n; const g = c.getContext('2d'); g.translate(n / 2, n / 2); g.textAlign = 'center'; g.textBaseline = 'middle';
    const cut = (f) => { g.fillStyle = 'rgba(255,240,200,.55)'; g.save(); g.translate(q * 0.8, q * 0.9); f(); g.restore(); g.fillStyle = '#2a1d08'; f(); };
    cut(() => { for (let d = 0; d < 360; d++) { g.save(); g.rotate(d * DEG); const big = d % 10 === 0, mid = d % 5 === 0; g.fillRect(-(big ? 1.1 : 0.6) * q * this.r / 400 - 0.2, -r * (big ? 1.108 : mid ? 1.098 : 1.086), (big ? 2.2 : 1.2) * q * this.r / 400 + 0.4, r * (big ? 0.044 : mid ? 0.034 : 0.022)); g.restore(); } });
    const busy = []; g.font = `${Math.round(r * 0.062)}px "Saira Stencil One"`;
    for (const o of this.list) { const text = o.name.toUpperCase(), ws = [...text].map((t) => g.measureText(t).width + r * 0.006), all = ws.reduce((a, b) => a + b, 0), R = r * 1.152; busy.push([o.at, all / R / DEG / 2 + 2.4]); let a = -all / 2; [...text].forEach((t, i) => { a += ws[i] / 2; g.save(); g.rotate(o.at * DEG + a / R); g.translate(0, -R); g.fillStyle = 'rgba(255,240,200,.6)'; g.fillText(t, q * 0.7, q * 0.8); g.fillStyle = '#8c1d0e'; g.fillText(t, 0, 0); g.restore(); a += ws[i] / 2; }); }
    g.font = `600 ${Math.round(r * 0.05)}px "Barlow Condensed"`; cut(() => { for (let d = 0; d < 360; d += 10) { if (busy.some(([b, w]) => Math.abs(wrap((b - d) * DEG)) / DEG < w + 2)) continue; g.save(); g.rotate(d * DEG); g.fillText(String(d).padStart(3, '0'), 0, -r * 1.152); g.restore(); } });
  }

  // ---------- turning the scope ----------
  nudge(a) { if (!a) return; this.goal = null; this.idle = 0; this.v += a * 7; }
  aim(i) { if (this.screen !== 'scope' || this.busy) return; this.sel = i; this.goal = this.list[i].at * DEG; }
  step(d) { const here = this.goal ?? this.yaw; let best = -1, far = 9; this.list.forEach((c, i) => { let q = wrap(c.at * DEG - here) * d; if (q < 0.03) q += Math.PI * 2; if (q < far) { far = q; best = i; } }); this.rows[best].focus({ preventScroll: true }); this.aim(best); }
  keys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; this.o.sound?.start?.(); const c = e.code;
    if (this.screen === 'scope') {
      if (this.busy) return; if (c === 'ArrowLeft' || c === 'KeyA') this.step(-1); else if (c === 'ArrowRight' || c === 'KeyD') this.step(1);
      else if (c === 'ArrowDown' || c === 'ArrowUp') { const n = this.rows.length, i = this.rows.indexOf(document.activeElement); this.rows[i < 0 ? 0 : (i + (c === 'ArrowDown' ? 1 : n - 1)) % n].focus({ preventScroll: true }); }
      else if ((c === 'Enter' || c === 'NumpadEnter' || c === 'Space') ) { if (e.repeat) return; const i = this.rows.indexOf(document.activeElement); this.choose(i >= 0 ? i : Math.max(0, this.locked)); } else return; e.preventDefault(); return;
    }
    if (c === 'Escape' && !this.busy) { e.preventDefault(); this.show(this.screen === 'crew' && !this.direct ? (this.room ? 'join' : 'fleet') : 'scope'); }
  }

  /** Swing onto it, lower the periscope, open the page. */
  async choose(i) {
    if (this.busy || this.screen !== 'scope') return; const c = this.list[i], S = this.o.sound; S?.start?.(); this.aim(i); this.busy = true; this.root.classList.add('chosen');
    const t0 = performance.now(); while (Math.abs(wrap(c.at * DEG - this.yaw)) > 0.1 && performance.now() - t0 < 900) await wait(20);
    S?.ping?.(0.55); await wait(calm() ? 60 : 130); if (c.id === 'quit') { this.irisTo = 0; await wait(420); this.busy = false; this.root.classList.remove('chosen'); this.o.quit?.(); setTimeout(() => { this.irisTo = 1; }, 1500); return; }
    this.room = ''; this.host = ''; this.taken = []; this.direct = false; this.busy = false; this.train = c.id === 'train'; await this.show(c.id === 'start' || c.id === 'train' ? 'fleet' : c.id);
  }

  async show(name) {
    if (this.busy || name === this.screen) return; const S = this.o.sound, from = this.screen; this.busy = true; if (from === 'settings') this.o.leaveSettings?.();
    if (name === 'scope') {
      this.panel.classList.remove('in'); await wait(calm() ? 0 : 180); this.panel.hidden = true; this.panel.replaceChildren(); this.screen = 'scope'; this.root.dataset.screen = 'scope'; this.idle = 9; this.iris = 0; this.irisTo = 0; this.dip = 1; this.dipTo = 1; S?.clunk?.(0.5); await wait(calm() ? 30 : 420); this.irisTo = 1; this.dipTo = 0; this.wet(); this.busy = false; this.rows[this.sel]?.focus({ preventScroll: true }); return;
    }
    if (from === 'scope') { this.dipTo = 1; if (!calm()) { await wait(430); } this.irisTo = 0; await wait(calm() ? 60 : 200); S?.clunk?.(0.7); this.screen = name; this.root.dataset.screen = name; await wait(calm() ? 0 : 230); } else { this.panel.classList.remove('in'); await wait(calm() || !from ? 0 : 160); this.screen = name; this.root.dataset.screen = name; }
    this.root.classList.remove('chosen'); this.panel.replaceChildren(); this.panel.hidden = false; this.panel.className = `pm-panel pm-${name}`; this.panel.scrollTop = 0; this[name + 'Page'](); void this.panel.offsetWidth; this.panel.classList.add('in'); this.busy = false;
  }

  // ---------- the pages ----------
  head(title, text, back = 'scope') { const b = el('button', 'pm-back', el('kbd', '', 'Esc'), 'Back'); b.type = 'button'; b.onclick = () => this.show(back); const p = el('p', '', text || ''); this.sub = p; this.panel.append(el('header', 'pm-head', b, el('div', '', el('h2', '', title), p))); }
  errLine() { const e = this.err = el('p', 'pm-err'); e.setAttribute('role', 'alert'); return e; }

  joinPage() {
    this.head('Join a crew', ''); const word = ['', '', '', ''], input = Object.assign(el('input'), { type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 200, id: 'pm-code' }), cells = word.map(() => el('span', 'pm-drum', el('b'))), go = el('button', 'pm-go', 'Call the boat'); input.setAttribute('aria-label', 'The boat’s four letters, or a pasted link'); input.setAttribute('autocapitalize', 'characters'); go.type = 'submit'; go.disabled = true;
    const paint = () => { const t = input.value; cells.forEach((c, i) => { const q = t[i] || ''; if (c.firstChild.textContent !== q) { c.firstChild.textContent = q; if (q) { c.classList.remove('roll'); void c.offsetWidth; c.classList.add('roll'); } } c.classList.toggle('next', document.activeElement === input && i === Math.min(3, t.length) && !this.busy); }); go.disabled = t.length !== 4 || this.busy; };
    let asked = ''; const call = async (code, host = '') => {
      if (this.busy) return; asked = code; this.busy = true; form.classList.add('calling'); this.say(''); go.textContent = 'Calling the boat'; paint(); this.o.sound?.ping?.(0.6); let r; try { r = await this.o.peek(code, host); } catch { r = null; } this.busy = false; if (this.screen !== 'join' || !this.on) return; form.classList.remove('calling'); go.textContent = 'Call the boat'; paint();
      if (!r?.ok) { this.o.sound?.deny?.(); this.say(r?.error || 'Nobody answered. Is your friend still playing?'); input.focus(); return; } this.room = r.room || code; this.posts = r.n; this.navy = r.side; this.host = r.host || host; this.taken = r.taken || []; this.direct = false; this.show('crew');
    };
    input.oninput = () => { const t = input.value, link = /^\s*(?:https?:\/\/)?([\w.-]+(?::\d{2,5})?)\/?\?(?:.*&)?room=([a-z]{4})\b/i.exec(t), host = /^\s*(?:https?:\/\/)?([\w.-]+:\d{2,5})\/?\s*$/i.exec(t); this.say(''); if (link) { input.value = link[2].toUpperCase(); paint(); return call(input.value, link[1] === location.host ? '' : link[1]); } if (host) { input.value = ''; paint(); return this.say('That link has no boat code in it. Ask your friend for the four letters too.'); } input.value = t.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); paint(); if (input.value.length === 4 && input.value !== asked) call(input.value); if (input.value.length < 4) asked = ''; };
    input.onfocus = input.onblur = paint; input.onkeydown = (e) => { if (e.code === 'Enter' && input.value.length < 4) { e.preventDefault(); this.say('The code has four letters.'); } };
    const drums = el('label', 'pm-drums', input, ...cells), form = el('form', 'pm-radio', el('p', 'pm-ask', 'Type the four letters of your friend’s boat.'), drums, this.errLine(), go, el('p', 'pm-note', 'Your friend finds the letters with P or Tab. It works over the internet and on the same Wi-Fi. You can also paste a link here.')); form.onsubmit = (e) => { e.preventDefault(); if (input.value.length === 4) call(input.value); }; this.panel.append(form); if (this.late) { this.say(this.late); this.late = ''; } if (this.room) input.value = asked = this.room; setTimeout(() => { input.focus(); paint(); }, 60);
  }

  /** Which navy, and which of her boats. Only for whoever starts a game: friends sail with what the captain chose. */
  /** The boat of last time, if she fits: training is for submarines only */
  pickBoat() { const all = this.train ? KINDS : [...KINDS, ...SHIPS]; this.boat = [this.boat, keep.get('pc-boat'), KINDS[0]].find((k) => all.includes(k)); }
  fleetPage() {
    this.head(this.train ? 'Training: pick your navy' : 'Pick your navy', 'The whole crew sails for one side, with her own boats and her own harbour. The other side is out there.', 'scope'); this.pickBoat();
    const P = fleetPage({ side: navyOf(this.boat), subs: !!this.train, boat: this.boat, set: (_, b) => { this.boat = b; keep.set('pc-boat', b); }, blip: () => this.o.sound?.blip?.(640), go: () => { this.o.sound?.clunk?.(0.4); this.show('crew'); } }); this.panel.append(P.box); setTimeout(() => P.focus(), 60);
  }
  crewPage() {
    this.head(this.train ? 'Training: pick your sailor' : 'Pick your sailor', this.room ? '' : this.train ? 'A calm trip that shows you every post, one step at a time. It takes about ten minutes, and your first patrol follows.' : 'The computer works everybody else. When a friend comes aboard, the friend takes one over.', this.direct ? 'scope' : this.room ? 'join' : 'fleet'); if (this.room) this.sub.append('Boat ', el('b', '', this.room), '. The computer works everybody who is not taken.');
    const row = el('div', 'pm-cards'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Sailors'); const name = Object.assign(el('input'), { type: 'text', id: 'pm-name', maxLength: 14, autocomplete: 'off', spellcheck: false, placeholder: 'Your name', value: this.name ?? keep.get('pc-name') ?? '' }), tape = el('label', 'pm-tape', el('span', '', 'Your name'), name), go = el('button', 'pm-go', 'Go aboard'); go.type = 'submit'; const about = el('p', 'pm-about'), form = el('form', 'pm-sign', about, tape, go, this.errLine());
    const N = this.room ? this.posts || CREW_INFO.length : SHIPS.includes(this.boat) && !this.train ? 6 : CREW_INFO.length; if (this.color >= N) this.color = 0; const free = (i) => !this.taken.some((t) => t.color === i), pick = (i, focus) => { this.color = i; cards.forEach((c, k) => { c.setAttribute('aria-checked', String(k === i)); c.tabIndex = k === i ? 0 : -1; }); if (focus) cards[i].focus(); about.textContent = `${CREW_INFO[i].job}. ${CREW_INFO[i].line}`; const t = tape.style; t.setProperty('--c', CREW[i]); t.setProperty('--ink', INK(i) ? '#1b1d1f' : '#fff'); };
    const cards = CREW_INFO.slice(0, N).map((p, i) => {
      const who = this.taken.find((t) => t.color === i), b = el('button', 'pm-card', el('span', 'pm-photo', Object.assign(el('img'), { src: `/img/crew-${((this.room && this.navy) || navyOf(this.train && SHIPS.includes(this.boat) ? 'seawolf' : this.boat)).toLowerCase()}-${i}.webp`, alt: '' })), el('b', '', p.name), el('em', '', p.job), el('span', 'pm-line', p.line), el('span', who?.name.length > 8 ? 'pm-stamp long' : 'pm-stamp', who ? el('small', '', 'Taken by') : '', who ? who.name : 'That’s me')); b.type = 'button'; b.setAttribute('role', 'radio'); b.style.setProperty('--c', CREW[i]); b.style.setProperty('--ink', INK(i) ? '#1b1d1f' : '#fff'); b.style.setProperty('--tilt', [-0.9, 0.7, -0.4, 1, -0.7, 0.5, -0.5, 0.8][i] + 'deg'); b.setAttribute('aria-label', `${p.name}, ${p.job}. ${who ? 'Taken by ' + who.name : p.line}`); if (who) b.disabled = true;
      b.onclick = () => { if (this.color !== i) this.o.sound?.blip?.(640); pick(i); }; b.ondblclick = () => form.requestSubmit(); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code]; if (e.code === 'Enter') { e.preventDefault(); return form.requestSubmit(); } if (!d) return; e.preventDefault(); for (let k = 1; k <= N; k++) { const n = (i + d * k + N * N) % N; if (free(n)) { pick(n, true); break; } } }; return b;
    }); row.append(...cards); row.style.setProperty('--n', N); row.style.setProperty('--h', N / 2); const first = free(this.color) ? this.color : CREW_INFO.findIndex((_, i) => i < N && free(i)); if (first >= 0) pick(first); else { go.disabled = true; }
    // whoever takes a new boat out chooses the first job; another boat can be had in the barracks on the quay
    if (!this.room) {
      this.pickBoat(); this.from = clamp(this.from ?? (Number(keep.get('pc-from')) || 1), 1, jobsOf(this.boat).length - 1);
      if (!this.train) tape.after(jobDial(() => this.from, (n) => { this.from = n; keep.set('pc-from', n); }, { boat: this.boat, blip: () => this.o.sound?.blip?.(640) }).box);
    }
    name.oninput = () => { this.name = name.value; }; form.onsubmit = async (e) => {
      e.preventDefault(); if (this.busy || go.disabled) return; const n = name.value.replace(/\s+/g, ' ').trim(); if (!n) { this.say('Write your name on the tape first.'); name.focus(); return; } this.name = n; keep.set('pc-name', n); keep.set('pc-color', this.color); this.say(''); this.busy = true; go.disabled = true; go.textContent = 'Going aboard'; this.o.sound?.start?.(); this.o.sound?.ping?.(0.6); let r; try { r = await this.o.start({ name: n, color: this.color, room: this.room, host: this.host, train: this.train && !this.room, boat: this.boat, from: this.from }); } catch { r = null; } this.busy = false; if (r?.ok || !this.on) return;
      const text = r?.error || 'Could not get aboard. Try again.'; if (this.room) { const q = await Promise.resolve(this.o.peek(this.room, this.host)).catch(() => null); if (q?.ok) { this.taken = q.taken; this.panel.replaceChildren(); this.crewPage(); } } go.disabled = false; go.textContent = 'Go aboard'; this.say(text); this.o.sound?.deny?.();
    };
    this.panel.append(row, form); if (this.late) { this.say(this.late); this.late = ''; } else if (first < 0) this.say(`That boat is full. ${N} sailors is the most.`); setTimeout(() => (name.value ? cards[this.color] : name).focus({ preventScroll: true }), 60);
  }
  helpPage() { this.head('How to play', ''); const p = el('div', 'pm-book'); this.panel.append(p); this.o.renderHelp?.(p); this.panel.querySelector('.pm-back').focus({ preventScroll: true }); }
  settingsPage() { this.head('Settings', ''); const p = el('div'); this.panel.append(p); this.o.renderSettings?.(p); this.panel.querySelector('.pm-back').focus({ preventScroll: true }); }
  say(t) { if (this.err) { this.err.textContent = t; this.err.classList.remove('new'); if (t) { void this.err.offsetWidth; this.err.classList.add('new'); } } }

  // ---------- for main.js ----------
  open() { if (this.on) return; this.on = true; this.root.hidden = false; this.fit(); if (!this.screen) { this.screen = 'scope'; this.root.dataset.screen = 'scope'; this.iris = 0; this.irisTo = 1; this.dip = calm() ? 0 : 1; this.dipTo = 0; this.goal = 0; this.wet(); if (!document.activeElement || document.activeElement === document.body) this.rows[0].focus({ preventScroll: true }); } }
  close() { if (this.screen === 'settings') this.o.leaveSettings?.(); this.on = false; this.root.hidden = true; this.panel.hidden = true; this.panel.replaceChildren(); this.screen = ''; this.cam?.clearViewOffset(); this.cam?.updateProjectionMatrix(); if (this.props) { this.props.removeFromParent(); for (const g of this.own) g.traverse((m) => m.geometry?.dispose()); this.props = null; } }
  error(text) { this.busy = false; if (this.screen === 'join' || this.screen === 'crew') return this.say(text); this.late = text; this.show('join'); }
  /** Opened from an invitation link: straight to the sailors of that boat. */
  async prefill({ room, host = '', name }) {
    if (name) this.name = name; this.on = true; this.root.hidden = false; this.fit(); this.screen = ''; this.room = room; this.host = host; this.root.dataset.screen = 'crew'; this.iris = this.irisTo = 0; this.dip = this.dipTo = 1; this.panel.hidden = false; this.panel.className = 'pm-panel in'; this.panel.replaceChildren(el('p', 'pm-wait', `Calling boat ${room}`));
    let r; try { r = await this.o.peek(room, host); } catch { r = null; } if (!this.on) return; if (r?.ok) { this.taken = r.taken || []; this.room = r.room || room; this.posts = r.n; this.navy = r.side; this.host = r.host || host; this.direct = true; return this.show('crew'); } this.late = r?.error || 'Nobody answered. Is your friend still playing?'; return this.show('join');
  }

  // ---------- the sea outside ----------
  /** Things to look at: a friend's boat with sailors on deck, a lighthouse, a buoy and a ship on its way home. */
  scenery(world, sub) {
    const P = this.props = new THREE.Group(); world.add(P); this.own = []; this.warm = 3; const white = '#dfe0d8', red = '#a5301f';
    { const k = new Kit(0.03); k.cyl('paint', red, 1.15, 1.3, 1.1, 0, 0.1, 0, null, 36); k.cyl('paint', '#8c2617', 1.32, 1.32, 0.16, 0, -0.1, 0, null, 36); k.cyl('metal', '#3b4043', 1.2, 1.15, 0.08, 0, 0.68, 0, null, 36); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78, c = Math.cos(a), s = Math.sin(a), b = a + Math.PI / 2; k.rod('paint', red, 0.055, [c, 0.7, s], [c * 0.36, 3.3, s * 0.36], 10); for (const [h, w] of [[1.5, 0.8], [2.4, 0.57]]) k.rod('paint', red, 0.035, [c * w, h, s * w], [Math.cos(b) * w, h, Math.sin(b) * w], 8); k.rod('paint', '#8c2617', 0.022, [c * 0.8, 1.5, s * 0.8], [Math.cos(b) * 0.57, 2.4, Math.sin(b) * 0.57], 6); }
      k.cyl('paint', red, 0.5, 0.5, 0.07, 0, 3.32, 0, null, 28); k.cyl('metal', '#b98a3c', 0.12, 0.3, 0.42, 0, 1.72, 0, null, 24); k.rod('metal', '#3b4043', 0.02, [0, 1.9, 0], [0, 2.4, 0]); k.cyl('metal', '#3b4043', 0.15, 0.15, 0.12, 0, 3.42, 0, null, 20); k.cyl('glow', '#ffcf6a', 0.1, 0.12, 0.22, 0, 3.58, 0, null, 16); k.cyl('metal', '#3b4043', 0.05, 0.15, 0.08, 0, 3.73, 0, null, 16); k.box('paint', white, 0.9, 0.5, 0.03, 0, 2.66, 0.44, [-0.24, 0, 0]); const g = this.buoy = k.build(); g.scale.setScalar(1.55); this.own.push(g); P.add(g); }
    { const I = HOLM, dx = EYE.x - I.x, dz = EYE.z - I.z, l = Math.hypot(dx, dz), p = new THREE.Vector3(I.x + dx / l * I.r * 0.5, 0, I.z + dz / l * I.r * 0.5); p.y = groundHeight(p.x, p.z) - 3; const k = new Kit(0.05); k.cyl('plate', '#8b8c86', 4.6, 6, 7, 0, 1.5, 0, null, 48); for (let i = 0; i < 5; i++) k.cyl('hull', i % 2 ? red : white, 2.75 - (i + 1) * 0.16, 2.75 - i * 0.16, 4.2, 0, 7.1 + i * 4.2, 0, null, 48); k.cyl('metal', '#2e3336', 3, 2.5, 0.5, 0, 26.2, 0, null, 48); for (let i = 0; i < 20; i++) { const a = i / 10 * Math.PI; k.rod('metal', '#2e3336', 0.05, [Math.cos(a) * 2.85, 26.4, Math.sin(a) * 2.85], [Math.cos(a) * 2.85, 27.5, Math.sin(a) * 2.85], 6); } k.add(new THREE.TorusGeometry(2.85, 0.07, 8, 48).rotateX(Math.PI / 2), 'metal', '#2e3336', 0, 27.5, 0); k.cyl('glow', '#ffdf9a', 1.1, 1.1, 2.1, 0, 27.6, 0, null, 24); for (let i = 0; i < 8; i++) { const a = i / 4 * Math.PI; k.rod('metal', '#2e3336', 0.07, [Math.cos(a) * 1.5, 26.4, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, 28.8, Math.sin(a) * 1.5], 6); } k.cyl('paint', red, 0.3, 1.9, 1.5, 0, 29.5, 0, null, 36); k.ball('metal', '#2e3336', 0.32, 0, 30.5, 0);
      k.box('hull', white, 9, 5, 6, 9.5, 5, 0.5); k.add(new THREE.CylinderGeometry(3.9, 3.9, 9.6, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 6 + Math.PI / 2), 'hull', '#7c3526', 9.5, 9, 0.5, null, [1, 0.72, 1]); for (const x of [6.8, 9.6, 12.2]) k.box('glow', '#f2b65a', 1, 1.3, 0.1, x, 5.4, 3.55);
      const g = k.build(); g.position.copy(p); g.rotation.y = Math.atan2(dx, dz); this.own.push(g); P.add(g); this.light = p.clone().setY(p.y + 27.6); const c = new THREE.ConeGeometry(7, 130, 24, 1, true).translate(0, -65, 0).rotateZ(Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float d; varying vec3 n,v; void main(){ d=length(position)/130.; n=normalMatrix*normal; v=(modelViewMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float d; varying vec3 n,v; void main(){ gl_FragColor=vec4(vec3(1.,.82,.5)*.3*pow(max(0.,1.-d),1.7)*pow(abs(dot(normalize(n),normalize(v))),1.6),1.); }' }); this.beam = new THREE.Group(); this.beam.add(new THREE.Mesh(c, m), new THREE.Mesh(c.clone().rotateY(Math.PI), m)); this.beam.position.copy(this.light); this.own.push(this.beam); P.add(this.beam); }
    { const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,240,205,1)'); q.addColorStop(0.18, 'rgba(255,205,120,.75)'); q.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; const spark = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); P.add(s); return s; }; this.flash = spark(); this.flash.position.copy(this.light); this.wink = spark(); this.signal = spark(); }
    { const g = this.friend = new THREE.Group(); for (const c of sub.group.children) if (c.isMesh || c.children.some((q) => q.isMesh)) g.add(c.clone()); g.rotation.order = 'YXZ'; P.add(g); this.hands = [[-17.5, 4, 0.5], [-15.6, 1, -0.5], [-13.8, 2, 0.45]].map(([z, i, x], n) => { const f = buildCrew(CREW_INFO[i].name, i); f.tag.visible = false; f.group.position.set(x, 4.27, z); f.group.rotation.y = [-0.35, -0.6, -0.2][n]; f.group.traverse((m) => { m.castShadow = false; }); g.add(f.group); return f; }); }
    { const k = new Kit(0.05), o = '#d8651c'; k.box('paint', '#4a4f50', 7.4, 0.9, 4.4, 0, 0.25, 0); k.box('paint', '#8a8f8c', 7, 0.1, 4, 0, 0.74, 0); for (const x of [-3.2, 3.2]) for (const z of [-1.7, 1.7]) k.cyl('metal', '#2e3336', 0.1, 0.1, 0.5, x, 0.95, z, null, 14); for (const x of [-2.4, 0, 2.4]) { k.rod('metal', '#5d6466', 0.07, [x, 0.7, -0.2], [x, 5.4, -0.2], 10); k.rod('metal', '#5d6466', 0.05, [x, 4.2, -0.2], [x, 0.75, -1.7], 8); } for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.box('paint', (i + j) % 2 ? '#e8e6dc' : o, 1.2, 1.2, 0.06, (i - 2) * 1.2, 2.4 + j * 1.2, 0); k.rod('metal', '#5d6466', 0.03, [2.9, 0.7, 1.5], [2.9, 3.2, 1.5], 8); k.box('cloth', '#b3261a', 0.9, 0.55, 0.03, 3.36, 2.9, 1.5); const g = this.target = k.build(); this.own.push(g); P.add(g); }
    { const g = this.ship = buildShip('cargo', 1); this.own.push(g); P.add(g); }
    const hide = []; P.traverse((m) => { if (m.frustumCulled) { m.frustumCulled = false; hide.push(m); } }); this.thaw = () => hide.forEach((m) => { m.frustumCulled = true; });   // draw everything once behind the closed shutter, so that turning never stutters
  }

  /** Build the scenery and let the graphics card prepare everything side by side, so that the page does not freeze. */
  prepare(env, camera, world, sub, t) {
    this.scenery(world, sub); this.ready = false; const R = env.r, old = R.getRenderTarget(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), go = () => { rt.dispose(); this.o.sound?.start?.(); this.ready = true; this.shut.classList.remove('load'); }   // the sound is made here too: it takes a moment;
    env.setMood(1); env.update(0.001, t, 0.9, camera.position.copy(EYE), new THREE.Vector3(EYE.x, 0, EYE.z), false, 0); for (const o of [env.snow, env.rays, env.fish]) if (o) o.visible = true; R.setRenderTarget(rt); const done = R.compileAsync ? R.compileAsync(world, camera) : Promise.resolve(); R.setRenderTarget(old); const rooms = this.o.warm?.(rt); Promise.allSettled([done, rooms?.done]).then(() => { rooms?.draw(); go(); });
  }

  /** Called every frame. Returns false while a page covers the glass, so that the sea need not be drawn. */
  frame(dt, { camera, env, sub, world, time: t }) {
    this.cam = camera; if (!this.on) return false; const k = (v) => 1 - Math.exp(-dt * v); this.iris += (this.irisTo - this.iris) * k(calm() ? 60 : 11); this.shut.style.setProperty('--open', this.iris.toFixed(3)); if (this.screen !== 'scope' && this.iris < 0.02) return false; if (!this.props) this.prepare(env, camera, world, sub, t); if (!this.ready) { this.iris = 0; return false; }
    let sink = false; if (this.warm) { this.iris = 0; sink = this.warm === 2; if (!--this.warm) this.thaw(); dt = 0.001; }
    // turn
    this.idle += dt; if (this.push && this.screen === 'scope') { this.goal = null; this.idle = 0; this.v += this.push * dt * 2.6; } if (this.goal === null && this.idle > 0.28) { let best = null, far = 20 * DEG; for (const c of this.list) { const q = Math.abs(wrap(c.at * DEG - this.yaw)); if (q < far) { far = q; best = c.at * DEG; } } if (best !== null) this.goal = best; }
    if (this.goal !== null) { const q = wrap(this.goal - this.yaw); if (calm()) { this.yaw = this.goal; this.v = 0; } else { this.v += (q * (this.busy ? 90 : 62) - this.v * (this.busy ? 17 : 14)) * Math.min(dt, 0.033); } } else this.v *= Math.exp(-dt * 5.5); this.v = clamp(this.v, -6, 6); this.yaw = wrap(this.yaw + this.v * dt); this.dip += (this.dipTo - this.dip) * k(calm() ? 60 : this.dipTo ? 6.5 : 3.4);
    let now = -1; this.list.forEach((c, i) => { if (Math.abs(wrap(c.at * DEG - this.yaw)) < 6 * DEG) now = i; }); if (now !== this.locked) { this.locked = now; if (now >= 0) { this.sel = now; this.o.sound?.blip?.(430); } this.label(); } this.zoom += ((now >= 0 ? 1 : 0) - this.zoom) * k(4);
    // the boats, the light and the buoy
    const f = (deg) => { const a = deg * DEG + TURN; return [a, Math.sin(a), -Math.cos(a)]; }, hulls = [], boat = (g, deg, d, h, seed) => { const p = at(deg, d), [a, fx, fz] = f(h); g.position.set(p.x, SUB_REST + env.height(p.x, p.z, t) * 0.3, p.z); g.rotation.set(Math.sin(t * 0.5 + seed) * 0.008, -a, Math.sin(t * 0.45 + seed) * 0.016); g.updateMatrixWorld(); hulls.push({ x: p.x - fx * 7, z: p.z - fz * 7, h: a, len: 68, beam: 7.7, sp: 4 }); };
    sub.group.visible = true; boat(sub.group, 3, 60, 214, 0); sub.screws[0].rotation.z -= dt * 6; boat(this.friend, 53, 48, 208, 2); this.hands.forEach((q, i) => { animateCrew(q, dt, { mv: 0, pitch: 0 }); const a = q.arms[1], w = i === 1 ? 0 : 1; if (w) { a.rotation.set(0, 0, 2.55 + Math.sin(t * 6 + i) * 0.28); a.elbow.rotation.set(0.25, 0, 0); } });
    const B = at(300, 21), s = env.height(B.x, B.z, t); this.buoy.position.set(B.x, s * 0.8 - 0.1, B.z); this.buoy.rotation.set(Math.sin(t * 0.9) * 0.09, 0.9, Math.cos(t * 0.73) * 0.11); const blink = (p, on) => (t % p < on ? 1 : 0.0); this.wink.position.set(0, 5.55, 0).applyEuler(this.buoy.rotation).add(this.buoy.position); this.wink.scale.setScalar(0.5 + 2.2 * blink(2.2, 0.5));
    this.signal.position.set(0.5, 9.1, -2.4); this.friend.localToWorld(this.signal.position); this.signal.scale.setScalar([1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0][Math.floor(t * 5) % 20] * 2.6 + 0.01);
    this.beam.rotation.y = t * 0.55; const toward = Math.abs(Math.cos(this.beam.rotation.y + Math.atan2(EYE.z - this.light.z, EYE.x - this.light.x))); this.flash.scale.setScalar(7 + 46 * Math.pow(toward, 26));
    if (this.target) { const q = at(180, 34), h = env.height(q.x, q.z, t); this.target.position.set(q.x, h * 0.6 - 0.05, q.z); this.target.rotation.set(Math.sin(t * 0.8) * 0.05, Math.atan2(EYE.x - q.x, EYE.z - q.z) + 0.22, Math.cos(t * 0.66) * 0.045); }
    if (this.ship) { const q = at(240 + t * 0.05 % 20, 330), [a] = f(268); this.ship.position.set(q.x, env.height(q.x, q.z, t) * 0.25, q.z); this.ship.rotation.y = -a; hulls.push({ x: q.x, z: q.z, h: a, len: SHIP_TYPES.cargo.len, beam: SHIP_TYPES.cargo.beam, sp: 5 }); }
    // the eye: a few metres over the waves, or dipping under them
    const sea = env.height(EYE.x, EYE.z, t), y = EYE.y + sea * 0.35 - this.dip * (EYE.y + 2.6) + (this.screen === 'scope' || this.dipTo ? 0 : 0); camera.position.set(EYE.x, y, EYE.z); camera.rotation.set(0.018 + Math.sin(t * 0.6) * 0.004, -(this.yaw + TURN), Math.sin(t * 0.43) * 0.007); const W = innerWidth, H = innerHeight, half = (HALF - this.zoom * 2.4) * DEG; camera.fov = 2 * Math.atan(Math.tan(half) * H / 2 / this.r) / DEG; camera.setViewOffset(W, H, W / 2 - this.cx, H / 2 - this.cy, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); this.half = half;
    const under = sink || y < sea - 0.05; if (this.under && !under) this.wet(); this.under = under; env.setMood(1); env.setHulls(hulls); const L = this.look ??= new THREE.Vector3(), near = this.yaw > -30 * DEG && this.yaw < 31 * DEG ? at(3, 60) : this.yaw > 0 && this.yaw < 92 * DEG ? at(53, 48) : this.yaw > 0 ? this.light : B; L.copy(near).y = near === this.light ? 6 : 0; env.update(dt, t, 0.9, camera.position, L, under, under ? 3 : 0); if (!under) { env.hemi.color.set('#ffdcb8'); env.hemi.groundColor.set('#8a7460'); env.hemi.intensity = 2.6; }   // some light on the near side of the dark hulls
    this.overlay(dt); return true;
  }

  label() { const c = this.list[this.locked]; this.rows.forEach((b, i) => b.classList.toggle('on', i === this.locked)); this.big.replaceChildren(); this.big.classList.toggle('in', !!c); if (c) this.big.append(el('b', '', c.name), el('span', '', c.line)); }
  wet() { if (calm()) return; this.drops = Array.from({ length: 26 }, () => ({ x: (Math.random() - 0.5) * 1.7, y: -0.9 + Math.random() * 1.6, r: 0.008 + Math.random() ** 2 * 0.032, v: 0.02 + Math.random() * 0.5, t: 1.5 + Math.random() * 5 })); }

  /** Cross hairs, height marks, brackets around each choice, and water on the glass. */
  overlay(dt) {
    const c = this.reticle, g = c.getContext('2d'), n = c.width, r = n / 2, q = this.q * this.r / 400; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.translate(r, r); this.dial.style.transform = `rotate(${(-this.yaw / DEG).toFixed(2)}deg)`;
    const line = (x0, y0, x1, y1) => { g.moveTo(x0, y0); g.lineTo(x1, y1); }; g.strokeStyle = 'rgba(12,18,20,.78)'; g.lineWidth = 1.5 * q; g.beginPath(); line(-r, 0, -r * 0.05, 0); line(r * 0.05, 0, r, 0); line(0, -r, 0, -r * 0.05); line(0, r * 0.05, 0, r * 0.42); for (let i = 1; i < 20; i++) for (const s of [-1, 1]) { const p = s * i * r / 20, l = (i % 5 ? 0.012 : 0.028) * r; line(p, -l, p, l); if (i < 9 || s < 0) line(-l, p, l, p); } g.stroke(); g.fillStyle = 'rgba(12,18,20,.8)'; g.font = `600 ${Math.round(r * 0.045)}px "Barlow Condensed"`; g.textBaseline = 'middle'; for (let i = 1; i < 4; i++) { g.fillText(String(i * 5), r * 0.04, -i * r / 4); g.textAlign = 'center'; for (const s of [-1, 1]) g.fillText(String(i * 5), s * i * r / 4, r * 0.06); g.textAlign = 'left'; }
    const size = { start: [0.5, 0.2, -0.06], join: [0.46, 0.2, -0.06], help: [0.3, 0.35, -0.22], train: [0.34, 0.3, -0.1], quit: [0.34, 0.12, -0.04], settings: [0.27, 0.36, 0.03] };
    this.list.forEach((o, i) => { const a = wrap(o.at * DEG - this.yaw), x = Math.tan(clamp(a, -1.2, 1.2)) / Math.tan(this.half), tag = this.tags[i], [w, h, y] = size[o.id], hit = i === this.locked, show = Math.abs(x) < 0.98; tag.style.opacity = show && !hit ? 1 : 0; if (show) tag.style.transform = `translate(${clamp(x, -0.72, 0.72) * this.r}px,${(y - h - 0.085) * this.r}px) translate(-50%,-50%)`; if (Math.abs(x) > 1.4) return; const X = x * r, Y = y * r, K = (hit ? 1 : 1.12), ww = w * r * K, hh = h * r * K, l = r * 0.065; g.beginPath(); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.moveTo(X + sx * ww, Y + sy * (hh - l)); g.lineTo(X + sx * ww, Y + sy * hh); g.lineTo(X + sx * (ww - l), Y + sy * hh); } g.lineJoin = 'miter'; g.strokeStyle = 'rgba(12,16,18,.55)'; g.lineWidth = (hit ? 6.5 : 4) * q; g.stroke(); g.strokeStyle = hit ? '#ffb52e' : 'rgba(240,242,238,.85)'; g.lineWidth = (hit ? 3.6 : 1.8) * q; g.stroke(); });
    for (const d of this.drops) { d.t -= dt; if (d.t < 1.2) d.r *= 1 - dt * 0.9; d.y += d.v * dt * (0.25 + d.r * 9) * (0.6 + 0.4 * Math.sin(d.y * 30)); if (d.t < 0 || d.y > 1) continue; const x = d.x * r, y = d.y * r, R = d.r * r, h = R * (1.15 + d.v * 0.5), G = g.createLinearGradient(0, y - h, 0, y + h); G.addColorStop(0, 'rgba(20,30,36,.5)'); G.addColorStop(0.55, 'rgba(190,180,165,.14)'); G.addColorStop(1, 'rgba(255,236,205,.62)'); g.fillStyle = G; g.beginPath(); g.ellipse(x, y, R, h, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(x - R * 0.3, y - h * 0.42, R * 0.17, R * 0.22, 0, 0, 7); g.fill(); } this.drops = this.drops.filter((d) => d.t > 0 && d.y < 1 && d.r > 0.003);
  }
}
