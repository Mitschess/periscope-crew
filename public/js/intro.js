// The opening card of the studio, MITSCHESS, as in Red Recon: blocks fall into a chess piece, a gong, the name spreads.
// The blocks fall first, then the game is built behind the card (see painted). Only transforms and opacity move, and sounds are planned ahead.
// It stays until the menu is ready, so there is no empty screen in between. Any key or click skips it. It is left out after a reload, when a link leads straight to a boat (?room), and with ?nointro. Settings can turn it off.
const PIECE = ['001111100', '001000100', '011101110', '010101010', '110111011', '101000101', '111111111'], NAME = 'MITSCHESS', START = 0.3, GLOW = 1.65, END = 4.2;
const q = new URLSearchParams(location.search), read = (s, k) => { try { return s.getItem(k); } catch { return null; } };
const plays = !q.has('room') && !q.has('nointro') && read(localStorage, 'pc-intro') !== '0' && !read(sessionStorage, 'pc-intro');
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };

// ---------- sound: a knock for each group of blocks, then the gong ----------
const SR = 32000, { sin, exp, min, max, PI, tanh, random } = Math, make = (s, f) => Float32Array.from({ length: Math.round(s * SR) }, (_, i) => f(i / SR));
const low = (x, f) => { const a = 1 - exp(-2 * PI * f / SR); let y = 0; return x.map((v) => (y += (v - y) * a)); }, mix = (...l) => { const o = new Float32Array(max(...l.map(([x]) => x.length))); for (const [x, g] of l) for (let i = 0; i < x.length; i++) o[i] += x[i] * g; return o; };
const level = (x, p, k) => { const m = x.reduce((a, v) => max(a, Math.abs(v)), 1e-6); return x.map((v) => tanh(v / m * k) / tanh(k) * p); }, hiss = (s, f) => make(s, (t) => (random() * 2 - 1) * exp(-t * f));
const knock = () => level(mix([make(0.5, (t) => sin(2 * PI * (62 * t + 3.2 * (1 - exp(-t * 30)))) * exp(-t * 11)), 1], [low(hiss(0.12, 70), 2600), 0.8], [make(0.09, (t) => sin(2 * PI * 310 * t) * min(1, t / 0.005) * exp(-t * 55)), 0.16]), 0.85, 1.8);
const gong = () => level(mix([make(3.6, (t) => sin(2 * PI * (41 * t + 1.8 * (1 - exp(-t * 14)))) * exp(-t * 1.1)), 1], ...[[98, 0.4, 0.9], [146.8, 0.26, 1.1], [233, 0.16, 1.5], [311, 0.13, 1.9], [466, 0.08, 2.6], [702, 0.05, 3.6]].map(([f, a, k]) => [make(3.4, (t) => (sin(2 * PI * f * t) + 0.6 * sin(2 * PI * f * 1.004 * t)) * min(1, t * 90) * exp(-t * k)), a]), [low(hiss(0.5, 12), 900), 1]), 0.9, 1.5);
function play() {
  let c; try { c = new AudioContext(); } catch { return () => {}; } const out = c.createGain(); out.gain.value = 0.55; out.connect(c.destination); let planned = false, began = 0;
  const sound = (x) => { const b = c.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); return b; }, K = sound(knock()), G = sound(gong());
  const plan = () => { if (planned || !began || c.state !== 'running') return; planned = true; const t0 = c.currentTime - (performance.now() - began) / 1000, at = (b, t, v) => { if (t0 + t < c.currentTime) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(out); s.start(t0 + t); }; for (let i = 0, t = START + 0.1; i < 11; i++) { at(K, t, 0.28 + i * 0.025); t += 0.115 - i * 0.002; } at(G, GLOW, 0.85); };
  c.onstatechange = plan; requestAnimationFrame((t) => { began = t; plan(); });      // a browser may refuse sound before the first key: then the card is silent
  return (fast) => { c.onstatechange = null; out.gain.setTargetAtTime(0, c.currentTime, fast ? 0.05 : 0.5); setTimeout(() => c.close().catch(() => {}), fast ? 400 : 2500); };
}

let ready, pass; const game = new Promise((r) => { ready = r; }); /** The menu is open: the card may go. */ export const introReady = () => ready();

function show() {
  try { sessionStorage.setItem('pc-intro', '1'); } catch { /* private window */ }
  const grid = el('div', 'in-piece'), name = el('b', 'in-name'), card = el('div', '', el('div', 'in-light'), grid, name, el('span', 'in-small', 'mempersembahkan'), el('p', 'in-wait', 'Raising the periscope')); card.id = 'intro'; card.setAttribute('role', 'img'); card.setAttribute('aria-label', 'MITSCHESS mempersembahkan');
  PIECE.forEach((row, y) => [...row].forEach((v) => { const b = el('i', v === '1' ? 'on' : ''); if (v === '1') b.style.setProperty('--d', (START + random() * 0.85 + (6 - y) * 0.045).toFixed(3) + 's'); grid.append(b); }));
  [...NAME].forEach((t, i) => { const s = el('span', '', t); s.style.setProperty('--n', i - (NAME.length - 1) / 2); name.append(s); });
  card.style.setProperty('--glow', GLOW + 's'); document.body.append(card);
  const hush = play(), types = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'wheel', 'contextmenu']; let over = false;
  const input = (e) => { if (e.code === 'F11') return; e.preventDefault(); e.stopImmediatePropagation(); if ((e.type === 'keydown' && !e.repeat) || e.type === 'pointerdown') skip(); };
  let skipped = false; const skip = () => { if (skipped) return; skipped = true; pass(); hush(true); card.classList.add('skip'); game.then(() => close(true)); };
  const close = (fast) => { if (over) return; over = true; if (!skipped) hush(fast); card.style.transitionDuration = fast ? '.15s' : '.6s'; card.classList.add('gone'); setTimeout(() => { card.remove(); for (const t of types) removeEventListener(t, input, { capture: true }); }, fast ? 300 : 620); };
  for (const t of types) addEventListener(t, input, { capture: true, passive: false }); setTimeout(() => game.then(() => close(false)), END * 1000); setTimeout(close, 60000, true);      // never in the way, even if loading fails
  return new Promise((r) => { setTimeout(r, (GLOW + 0.9) * 1000); game.then(r); pass = r; });
}
/** Done when the blocks have landed and the name is there. Building the game stops the picture for moments, so it begins only then, while the card stands still. */
export const painted = plays ? show() : Promise.resolve();
