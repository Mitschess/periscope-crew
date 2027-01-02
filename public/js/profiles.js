// Recognition drawings: every ship, submarine and whale from the side, nose to the right, and a few facts about her.
// The pictures are made from the game's own models by tools/make-profiles.js.
import { CLASS } from '/shared/ships.js';
/** Where each one is in the picture: [top, height] */
const AT = {container: [0, 138], bulk: [140, 123], roro: [265, 122], coaster: [389, 159], oiler: [550, 113], lng: [665, 125], burke: [792, 160], zumwalt: [954, 103], tico: [1059, 124], perry: [1185, 134], udaloy: [1321, 130], sovremenny: [1453, 133], slava: [1588, 136], kirov: [1726, 120], gorshkov: [1848, 165], krivak: [2015, 142], stereg: [2159, 173], tarantul: [2334, 206], losangeles: [2542, 114], virginia: [2658, 106], ohio: [2766, 85], kilo: [2853, 149], victor: [3004, 109], akula: [3115, 112], alfa: [3229, 119], oscar: [3350, 88], typhoon: [3440, 93], humpback: [3535, 159], sperm: [3696, 106], blue: [3804, 86]}, W = 520;
const ARMS = { burke: 'Mk 46, ASROC, Tomahawk', zumwalt: 'ASROC, Tomahawk, 155 mm guns', tico: 'Mk 46, ASROC, Harpoon', spruance: 'Mk 46, ASROC, Tomahawk', freedom: 'RAM, 57 mm gun, helicopters', independence: 'RAM, 57 mm gun, helicopters', ford: '75 aircraft, Sea Sparrow', nimitz: '75 aircraft, Sea Sparrow', kuznetsov: '40 aircraft, 8 Kashtan', perry: 'Mk 46, Harpoon, helicopters', udaloy: 'SS-N-14, RBU-6000, torpedoes', sovremenny: 'SS-N-22, RBU-1000, 130 mm guns', slava: 'SS-N-12, RBU-6000, torpedoes', kirov: 'SS-N-19, RBU-1000, torpedoes', gorshkov: 'SS-N-26, small torpedoes', krivak: 'SS-N-14, RBU-6000, torpedoes', stereg: 'SS-N-25, small torpedoes', tarantul: 'SS-N-22, 76 mm gun',
  losangeles: 'Mk 48, Harpoon, Tomahawk', virginia: 'Mk 48, Tomahawk', ohio: 'Mk 48, 24 Trident missiles', kilo: '6 tubes, Type 53', victor: 'Type 53 and 65, SS-N-15', akula: 'Type 53 and 65, SS-N-21', alfa: '6 tubes, SET-65, SS-N-15', oscar: '24 SS-N-19, Type 53 and 65', typhoon: '20 SS-N-20, Type 53' };
const ANIMAL = { humpback: ['Humpback whale', 30, 15, 'Harmless. Sings'], sperm: ['Sperm whale', 45, 16, 'Harmless. Clicks'], blue: ['Blue whale', 120, 25, 'Harmless. Very deep voice'] };
/** What the book says: name, role, weight, size (the real one) and weapons */
export function facts(k) {
  const a = ANIMAL[k]; if (a) return { name: a[0], role: '', tons: `${a[1]} t`, size: `${a[2]} m`, arms: a[3] };
  const c = CLASS[k], m = (v) => Math.round(v / 0.7); return { name: c.name, role: c.role || '', tons: `${c.tons.toLocaleString('en-US')} t`, size: `${m(c.len)} x ${m(c.beam)} m`, arms: ARMS[k] || 'Not armed' };
}
const sheet = new Image(); sheet.src = '/img/profiles.webp'; const inked = new Map();
/** Draw one into a box, as large as it fits, standing on the bottom or in the middle */
export function profile(g, k, x, y, w, h, col, low = false) {
  const a = AT[k]; if (!a || !sheet.complete || !sheet.naturalWidth) return; const key = k + col; let c = inked.get(key);
  if (!c) { c = Object.assign(document.createElement('canvas'), { width: W, height: a[1] }); const q = c.getContext('2d'); q.drawImage(sheet, 0, a[0], W, a[1], 0, 0, W, a[1]); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, W, a[1]); inked.set(key, c); }
  const s = Math.min(w / W, h / a[1]), X = W * s, Y = a[1] * s; g.imageSmoothingQuality = 'high'; g.drawImage(c, x + (w - X) / 2, y + (low ? h - Y : (h - Y) / 2), X, Y);
}
