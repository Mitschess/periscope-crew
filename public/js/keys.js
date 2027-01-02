// Which key does what. The game itself only knows the standard keys ("KeyE" = use). What the player really presses is turned into
// those here, so everything else stays the same. Names of keys on the screen come from here too.
const STORE = 'pc-keys', MOUSE = 'pc-mouse';
/** [standard key, what it does], in the order of the settings page */
export const GROUPS = [
  ['Moving', [['KeyW', 'Forward, climb up'], ['KeyS', 'Back, climb down'], ['KeyA', 'Left'], ['KeyD', 'Right'], ['ShiftLeft', 'Run'], ['Space', 'Jump, swim up'], ['KeyC', 'Crouch, dive. Helm: outside view. Weapons: wire or homing'], ['KeyE', 'Use, sit down, stand up']]],
  ['Crew', [['KeyV', 'Talk'], ['Enter', 'Chat'], ['KeyO', 'Orders'], ['KeyP', 'Change sailor'], ['KeyQ', 'Captain: use the panels'], ['KeyH', 'Captain: outside view'], ['KeyL', 'Captain: large chart'], ['KeyJ', 'Captain: show or hide course, depth, speed'], ['KeyK', 'Captain: show or hide all panels'], ['KeyB', 'Battle stations'], ['KeyG', 'Bridge: outside ladder. Else: ride along with a torpedo or missile'], ['KeyT', 'Time runs faster: 2, 4, 8 times']]],
  ['At a post', [['KeyR', 'Engine faster, radar mast at the periscope'], ['KeyF', 'Engine slower, cabin drain, flood tube, name a sound, ESM mast at the periscope'], ['KeyZ', 'Silent running, snorkel'], ['KeyU', 'Harbour: call the tugs, or cast off without them'], ['KeyX', 'Countermeasure, wipers at the helm of a warship'], ['Digit1', 'Tube 1, surface'], ['Digit2', 'Tube 2, periscope depth'], ['Digit3', 'Tube 3, 40 m'], ['Digit4', 'Tube 4, 80 m']]],
  ['Game', [['Tab', 'How to play'], ['KeyM', 'Sound on or off'], ['KeyN', 'Crew voices on or off']]],
];
export const ALL = GROUPS.flatMap(([, l]) => l.map(([c]) => c));
const MAY = /^(Key[A-Z]|Digit\d|Numpad\w+|Arrow\w+|Space|Enter|Tab|Shift(Left|Right)|Backspace|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Backquote|Backslash|Intl\w+|Comma|Period|Slash|Insert|Delete|Home|End|Page(Up|Down))$/;
const NAMES = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Backspace: 'Backspace', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', IntlBackslash: '\\', Comma: ',', Period: '.', Slash: '/', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page up', PageDown: 'Page down', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadEnter: 'Num enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .' };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not kept */ } };
const nameOf = (code) => NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class Keys {
  constructor() {
    this.map = Object.fromEntries(ALL.map((c) => [c, c])); const was = read(STORE); for (const c of ALL) if (MAY.test(was[c] ?? '')) this.map[c] = was[c];
    if (new Set(Object.values(this.map)).size < ALL.length) this.map = Object.fromEntries(ALL.map((c) => [c, c]));      // two jobs on one key: somebody changed the file
    this.mouse = { speed: 100, flip: false, ...read(MOUSE) }; this.mouse.speed = Math.min(300, Math.max(20, Number(this.mouse.speed) || 100)); this.changed = null; this.turn();
  }
  turn() { this.back = new Map(Object.entries(this.map).map(([c, p]) => [p, c])); this.short = new Map(ALL.map((c) => [nameOf(c), c])); }
  /** The standard key for what was pressed. Keys that lost their job give ''. */
  of(code) { const c = this.back.get(code); if (c) return c; if (ALL.includes(code)) return ''; if (code === 'ShiftRight') return this.map.ShiftLeft === 'ShiftLeft' ? code : ''; return code; }
  label(c) { return nameOf(this.map[c] ?? c); }
  /** Why a key cannot be used, or '' when it can */
  refuse(code) { return MAY.test(code) ? '' : code === 'Escape' ? 'Esc always opens the settings' : 'That key belongs to Windows. Take another one'; }
  /** Gives a job another key. If that key already has a job, the two change places; the other job is returned. */
  set(c, code) { if (this.refuse(code) || !this.map[c]) return null; const other = this.back.get(code); if (other === c) return null; if (other) this.map[other] = this.map[c]; this.map[c] = code; this.save(); return other ?? null; }
  reset() { for (const c of ALL) this.map[c] = c; this.mouse = { speed: 100, flip: false }; this.save(); this.saveMouse(); }
  save() { this.turn(); write(STORE, Object.fromEntries(ALL.filter((c) => this.map[c] !== c).map((c) => [c, this.map[c]]))); this.changed?.(); }
  saveMouse() { write(MOUSE, this.mouse); }
  get plain() { return ALL.every((c) => this.map[c] === c); }
  /** Puts the player's own keys into a text written with the standard ones: <kbd>E</kbd>, <b>E</b>, "press F", "hold W" */
  say(t) {
    if (this.plain) return t; const own = (k) => { const c = this.short.get(k); return c ? this.label(c) : k; };
    return t.replace(/<(kbd|b)>([^<]{1,6})<\/\1>/g, (m, tag, k) => `<${tag}>${esc(own(k))}</${tag}>`).replace(/\b(press|hold) ([A-Z]|Space)\b/gi, (m, w, k) => (this.short.has(k) ? `${w} ${esc(own(k))}` : m));
  }
  /** Key names that stand fixed in the page */
  mark(root) { for (const k of root.querySelectorAll('kbd')) { const c = this.short.get(k.textContent); if (c) k.dataset.k = c; } this.paint(root); }
  paint(root = document) { for (const k of root.querySelectorAll('kbd[data-k]')) { const t = this.label(k.dataset.k); if (k.textContent !== t) k.textContent = t; } }
}
export const K = new Keys();
