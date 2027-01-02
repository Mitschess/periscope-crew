// What keeps people breathing: mask boxes and oxygen candles on the walls, the mask on a face, and what bad air does to our own eyes and lungs.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { AIR, CANDLE, MASKS, clamp } from '/shared/world.js';
const PI = Math.PI;

/** The mask itself, seen from outside: rubber frame, pane, regulator and hose. Middle of the face at 0, looking along -z. */
function mask(k, x, y, z, s = 1, out = false) {
  const q = (o) => o * s; k.ball('paint', '#15181a', q(0.1), x, y, z, [0.86, 1.06, 0.62], 22); k.ball('metal', '#56717b', q(0.085), x, y + q(0.022), z - q(0.024), [0.84, 0.74, 0.6], 22);
  k.cyl('paint', '#23282b', q(0.03), q(0.034), q(0.04), x, y - q(0.062), z - q(0.06), [PI / 2, 0, 0], 16); k.cyl('paint', '#c9a227', q(0.018), q(0.018), q(0.012), x, y - q(0.062), z - q(0.084), [PI / 2, 0, 0], 14);
  if (out) k.pipe('paint', '#1b1f21', q(0.012), [[x + q(0.02), y - q(0.07), z - q(0.05)], [x + q(0.09), y - q(0.2), z - q(0.04)], [x + q(0.14), y - q(0.42), z + q(0.02)], [x + q(0.17), y - q(0.56), z + q(0.08)]], 8);
}
let proto = null;
/** Put on or taken off the head of a sailor */
export function wear(fig, on) { if (!fig?.head || !!fig.mask === !!on) return; if (!on) { fig.mask.removeFromParent(); fig.mask = null; return; } if (!proto) { const k = new Kit(0.004); mask(k, 0, 0.163, -0.082, 1, true); proto = k.build(); } fig.mask = proto.clone(); fig.head.add(fig.mask); }

export class AirGear {
  constructor(scene) {
    const k = new Kit(0.01), sign = (t, sub, w, x, y, z, s) => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#e9e4d2'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#20282c'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 86); g.fillStyle = '#20282c'; g.textAlign = 'center'; g.font = `700 ${t.length > 8 ? 36 : 44}px "Barlow Condensed"`; g.fillText(t, 128, 50); g.font = '600 24px "Barlow Condensed"'; g.fillText(sub, 128, 78); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 256), new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), roughness: 0.7 })); m.position.set(x, y, z); m.rotation.y = -s * PI / 2; scene.add(m); };
    for (const q of MASKS) { const s = Math.sign(q.x), x = s * 2.2; k.box('paint', '#b9922a', 0.13, 0.3, 0.46, x - s * 0.02, q.y, q.z); k.box('paint', '#16191b', 0.02, 0.24, 0.4, x - s * 0.085, q.y, q.z); for (const v of [-0.1, 0.1]) { k.ball('paint', '#101315', 0.075, x - s * 0.1, q.y - 0.01, q.z + v, [0.6, 1.05, 0.9], 18); k.ball('metal', '#56717b', 0.062, x - s * 0.122, q.y + 0.01, q.z + v, [0.5, 0.72, 0.86], 18); k.cyl('paint', '#c9a227', 0.014, 0.014, 0.02, x - s * 0.15, q.y - 0.055, q.z + v, [0, 0, PI / 2], 12); } k.pipe('metal', '#7f898c', 0.014, [[x, q.y + 0.15, q.z + 0.18], [x, 2.25, q.z + 0.18]], 8); k.rod('metal', '#aab1b1', 0.008, [x - s * 0.13, q.y - 0.14, q.z - 0.2], [x - s * 0.13, q.y - 0.14, q.z + 0.2], 8); sign('MASKS', 'PUT ON IN FOUL AIR', 0.3, x - s * 0.06, q.y + 0.23, q.z, s); }
    { const s = Math.sign(CANDLE.x), x = s * 2.2; this.at = [x - s * 0.12, CANDLE.y, CANDLE.z]; k.box('paint', '#566064', 0.03, 0.44, 0.52, x - s * 0.015, CANDLE.y, CANDLE.z); for (const v of [-0.14, 0.14]) k.box('metal', '#9aa3a4', 0.15, 0.022, 0.5, x - s * 0.09, CANDLE.y + v, CANDLE.z); sign('OXYGEN CANDLE', 'BURNS 45 SECONDS', 0.34, x - s * 0.035, CANDLE.y + 0.3, CANDLE.z, s); }
    scene.add(k.build()); this.sticks = [0, 1, 2].map((i) => { const c = new Kit(0.006); c.cyl('paint', '#d6d2c3', 0.055, 0.055, 0.36, 0, 0, 0, null, 24); c.cyl('metal', '#8d9698', 0.058, 0.058, 0.03, 0, 0.18, 0, null, 24); c.cyl('metal', '#8d9698', 0.058, 0.058, 0.03, 0, -0.18, 0, null, 24); c.cyl('paint', '#a8431f', 0.0562, 0.0562, 0.07, 0, 0.06, 0, null, 24); const m = c.build(); m.position.set(this.at[0] + Math.sign(CANDLE.x) * 0.03, this.at[1], this.at[2] + (i - 1) * 0.16); scene.add(m); return m; });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffb35a' })); this.glow.visible = false; scene.add(this.glow); this.puff = 0;
    this.pane = Object.assign(document.createElement('div'), { id: 'mask' }); this.dark = Object.assign(document.createElement('div'), { id: 'faint' }); document.getElementById('health').before(this.dark, this.pane); this.breath = 0; this.cough = 9; this.fade = 0;
  }
  /** s: what the server says, me: our own sailor as the server sees him */
  update(s, me, dt, sound, fx, inside) {
    const b = s.sub, lit = b.burn > 0, n = b.candles ?? 0; this.sticks.forEach((m, i) => { m.visible = i < n || (lit && i === n); }); this.glow.visible = lit; if (lit) { const i = Math.min(2, n); this.glow.position.set(this.sticks[i].position.x, this.at[1] + 0.2, this.sticks[i].position.z); this.glow.scale.setScalar(0.8 + Math.random() * 0.35); if ((this.puff -= dt) < 0) { this.puff = 0.09; fx.lit.add({ x: this.glow.position.x, y: this.at[1] + 0.26, z: this.glow.position.z, vy: 0.35, s: 0.05, grow: 0.22, life: 1.6, a: 0.16, c: '#e8ecec' }); } }
    const foul = me && !me.top && !me.deck && !me.mask && !me.dead ? clamp((26 - b.oxygen) / 17, 0, 1) : 0, want = me?.dead ? 1 : me?.down > 0 && b.oxygen < AIR.faint + 4 ? 0.97 : foul * 0.72; this.fade += (want - this.fade) * Math.min(1, dt * (want > this.fade ? 0.7 : 2.2)); this.dark.style.opacity = this.fade.toFixed(3); this.pane.classList.toggle('on', !!me?.mask && !me.top && !me.deck);
    if (!me || me.dead || !sound.c) return; if (me.mask) { if ((this.breath -= dt) < 0) { this.breath = 3.4; sound.noise(900, 1900, 1.1, 0.07, 'bandpass'); sound.noise(1500, 420, 1.3, 0.05, 'bandpass', 1.5); sound.tone(70, 52, 0.12, 0.05, 'triangle', 1.42); } } else if (foul > 0.02) { if ((this.breath -= dt) < 0) { this.breath = 3.1 - foul * 1.5; sound.noise(700, 1300, 0.7, 0.035 + foul * 0.05, 'bandpass'); sound.noise(1000, 320, 0.9, 0.03 + foul * 0.05, 'bandpass', 0.85); } }
    if (foul > 0.02 && (this.cough -= dt) < 0) { this.cough = 5 + Math.random() * 9 * (1.4 - foul); cough(sound, 0.35 + Math.random() * 0.5); }
  }
}
/** One or two barks: a hard burst of air through a throat */
export function cough(sound, v = 0.6) { for (let i = 0, n = 1 + Math.round(Math.random() * 1.6), at = 0; i < n; i++, at += 0.3 + Math.random() * 0.12) { sound.noise(1700, 380, 0.17, 0.3 * v, 'bandpass', at); sound.noise(620, 210, 0.22, 0.34 * v, 'lowpass', at); sound.tone(210 + Math.random() * 40, 95, 0.15, 0.13 * v, 'sawtooth', at + 0.01); } }
