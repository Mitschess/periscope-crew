// Photographs of the game's own models for the captain's panels: seen from the side, nose to the right, on a clear ground. Without fog the sea leaves them alone.
import * as THREE from 'three';
import { buildDecoy, buildMissile, buildTorpedo } from './models.js';

let studio;
/** A dark photo studio with a long lamp above and a faint one below: metal needs something to mirror. */
function rig(r) {
  if (studio) return studio; const room = new THREE.Scene(), lamp = (c, k, w, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: '#3a444b', side: THREE.BackSide }))); lamp('#ffffff', 9, 4, 14, 5, 8, 0); lamp('#9fc4dd', 2.5, 5, 14, 3, -8, 0);
  const p = new THREE.PMREMGenerator(r), env = p.fromScene(room, 0.02).texture; p.dispose(); const scene = new THREE.Scene(); scene.environment = env;
  const key = new THREE.DirectionalLight('#fff6e6', 2.5), low = new THREE.DirectionalLight('#8fb8d6', 0.9); key.position.set(4, 9, -3); low.position.set(4, -6, 5); scene.add(key, low); return studio = scene;
}
/** Photograph one model. w: width of the picture in pixels; the height follows from the model. */
export function portrait(r, model, w = 560) {
  const scene = rig(r); model.visible = true; scene.add(model); model.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(model), mid = box.getCenter(new THREE.Vector3()), len = (box.max.z - box.min.z) * 1.01, tall = (box.max.y - box.min.y) * 1.04, h = Math.max(4, Math.round(w * tall / len)), W = w * 2, H = h * 2;
  const cam = new THREE.OrthographicCamera(-len / 2, len / 2, tall / 2, -tall / 2, 0.1, 400); cam.position.set(mid.x + 150, mid.y, mid.z); cam.up.set(0, 1, 0); cam.lookAt(mid);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), px = new Float32Array(W * H * 4), auto = r.shadowMap.autoUpdate;
  r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(old); r.setClearColor(col, al); r.shadowMap.autoUpdate = auto; rt.dispose(); scene.remove(model);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), film = (v) => { v = Math.max(0, v); v = v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055); };
  // four samples a dot, and the picture stands on its head in the buffer
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let R = 0, G = 0, B = 0, A = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = ((H - 1 - y * 2 - j) * W + x * 2 + i) * 4, a = Math.min(1, px[q + 3]); R += px[q] * a; G += px[q + 1] * a; B += px[q + 2] * a; A += a; } const o = (y * w + x) * 4; if (A) { im.data[o] = film(R / A); im.data[o + 1] = film(G / A); im.data[o + 2] = film(B / A); im.data[o + 3] = A / 4 * 255; } }
  g.putImageData(im, 0, 0); return c;
}
/** All the weapons on the panel */
const flat = (m) => { if (m.userData.flame) m.userData.flame.removeFromParent(); return m; };
/** The missile alone, large, for the screen of the missile console */
export const missilePortrait = (r) => portrait(r, flat(buildMissile()), 760);
export function weaponPortraits(r) {
  const out = { wire: portrait(r, buildTorpedo(0)), homing: portrait(r, buildTorpedo(1)), missile: portrait(r, flat(buildMissile())), decoy: portrait(r, buildDecoy()) }; return out;
}
