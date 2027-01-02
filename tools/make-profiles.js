// Makes public/img/profiles.webp and the table in public/js/profiles.js: every ship, submarine and whale from the side, nose to the right.
// The pictures are taken from the game's own models. Run it in the console of the running game: copy(JSON.stringify(await (await import('/tools/make-profiles.js')).make(__pc.renderer)))
import * as THREE from 'three';
import { CLASSES } from '/shared/ships.js';
import { buildShip, tidyShips } from '/js/ships/index.js';
import { buildWhale } from '/js/whale.js';
import { portrait } from '/js/portraits.js';

const W = 520, GAP = 2;
/** Only ink: the shape is solid, what shines on the model lets a little of the paper through */
function ink(c, cut) {
  const h = Math.max(1, Math.min(c.height, cut)), g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; d[i + 3] *= 1 - 0.42 * Math.min(1, Math.max(0, l - 0.25) * 1.5); d[i] = d[i + 1] = d[i + 2] = 0; }
  const o = document.createElement('canvas'); o.width = c.width; o.height = h; o.getContext('2d').putImageData(im, 0, 0); return o;
}
export async function make(r) {
  const list = []; for (const k of [...CLASSES.map((c) => c.k), 'humpback', 'sperm', 'blue']) {
    const whale = !CLASSES.some((c) => c.k === k), m = whale ? buildWhale(k) : buildShip(k, 0), g = new THREE.Group(); g.add(m); g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), tall = b.max.y - b.min.y, type = CLASSES.find((c) => c.k === k)?.type, pic = portrait(r, g, W), line = pic.height * (b.max.y + tall * 0.02 + 0.25) / (tall * 1.04);
    list.push([k, ink(pic, whale || type === 'hunter' ? 1e9 : Math.round(line))]); tidyShips({ children: [] }); await new Promise((q) => setTimeout(q, 0));
  }
  const all = document.createElement('canvas'); all.width = W; all.height = list.reduce((a, [, c]) => a + c.height + GAP, 0); const g = all.getContext('2d'), at = {}; let y = 0; for (const [k, c] of list) { g.drawImage(c, 0, y); at[k] = [y, c.height]; y += c.height + GAP; } return { at, url: all.toDataURL('image/webp', 0.86) };
}
