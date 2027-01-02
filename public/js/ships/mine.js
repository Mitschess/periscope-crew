// A moored mine: a round steel ball with horns, weed and a little rust on it, on a chain that goes down to its sinker.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
let SET = null;
function set() {
  if (SET) return SET; const R = 0.62, tint = (g, c, f) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, C = new Float32Array(p.count * 3), a = new THREE.Color(c), b = new THREE.Color('#54402f'), w = new THREE.Color('#3f4a33'), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 9 + y * 5) * Math.sin(z * 11 - y * 7) * 0.5 + Math.sin(x * 23 + z * 19 + y * 17) * 0.3; q.copy(a).lerp(b, f ? Math.max(0, n - 0.1) * 1.1 : 0).lerp(w, f ? Math.max(0, -n * 0.8 - y * 0.25) : 0); C.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); return g; }, L = [tint(new THREE.SphereGeometry(R, 40, 28), '#3a4042', 1), tint(new THREE.TorusGeometry(R + 0.005, 0.022, 6, 48).rotateX(Math.PI / 2), '#2c3133', 1), tint(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 20).translate(0, R + 0.01, 0), '#2c3133', 1), tint(new THREE.TorusGeometry(0.09, 0.022, 6, 18).translate(0, -R - 0.06, 0), '#555c5e')];
  for (let i = 0; i < 8; i++) L.push(tint(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 6).translate(Math.cos(i * 0.785) * 0.13, R + 0.06, Math.sin(i * 0.785) * 0.13), '#6b7173'));
  const horn = (a, e) => { const v = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v), put = (g, d, c, f) => { g.applyQuaternion(q).translate(v.x * d, v.y * d, v.z * d); L.push(tint(g, c, f)); }; put(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 14), R + 0.01, '#2c3133', 1); put(new THREE.CylinderGeometry(0.04, 0.045, 0.16, 12), R + 0.1, '#5a5148'); put(new THREE.SphereGeometry(0.04, 12, 8), R + 0.18, '#6a6156'); };
  for (let i = 0; i < 6; i++) { horn(i * Math.PI / 3, 0.32); if (i % 2) horn(i * Math.PI / 3, -0.5); else horn(i * Math.PI / 3 + 0.5, 1.0); }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.25 }), link = new THREE.TorusGeometry(0.07, 0.02, 6, 12).scale(0.75, 1.25, 1), chain = new THREE.MeshStandardMaterial({ color: '#3d3a35', roughness: 0.9, metalness: 0.3 });
  const sink = mergeGeometries([tint(new THREE.BoxGeometry(1.1, 0.7, 1.1), '#4a4f4c', 1), tint(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16).rotateZ(Math.PI / 2).translate(0, 0.45, 0), '#3a3d3a', 1)]);
  return SET = { ball: mergeGeometries(L), mat, link, chain, sink };
}
/** o: an entry of the snapshot { y, b: sea bed }. Close to the ball the chain has real links, further down it is a thin line */
export function buildMine(o) {
  const S = set(), g = new THREE.Group(), ball = new THREE.Mesh(S.ball, S.mat), loose = o.y > -1, len = loose ? 2.4 : Math.max(1, o.y - o.b - 0.7), n = Math.min(40, Math.floor(len / 0.15)); ball.castShadow = true; g.add(ball);
  const C = new THREE.InstancedMesh(S.link, S.chain, n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) C.setMatrixAt(i, m.makeRotationY(i % 2 ? Math.PI / 2 : 0).setPosition(0, -0.74 - i * 0.15, 0)); C.frustumCulled = false; g.add(C);
  if (!loose) { const rest = len - n * 0.15; if (rest > 0.1) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, rest, 6), S.chain); l.position.y = -0.74 - n * 0.15 - rest / 2; l.userData.own = true; g.add(l); } const s = new THREE.Mesh(S.sink, S.mat); s.position.y = o.b - o.y + 0.3; g.add(s); }
  g.userData.ball = ball; return g;
}
/** Sway with the current; a loose one rides on the waves (h: height of the sea there) */
export function moveMine(g, o, t, h) { const a = Math.sin(t * 0.5 + o.id), b = Math.cos(t * 0.37 + o.id * 1.7), loose = o.y > -1; g.position.set(o.x, loose ? h - 0.12 : o.y, o.z); g.rotation.set(a * (loose ? 0.16 : 0.03), o.id, b * (loose ? 0.16 : 0.03)); g.userData.ball.rotation.y = a * 0.2; }
