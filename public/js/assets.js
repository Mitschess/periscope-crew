// Model viewer: open /assets.html to look at every model on its own.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Environment } from './ocean.js';
import { buildSub, buildShip, buildTorpedo, buildMissile, buildCharge, buildCrate, buildCrew, animateCrew } from './models.js';
import { Interior } from './interior.js';
import { FX } from './fx.js';
import { roomEnv } from './kit.js';
import { PEOPLE, sculptHead } from './people.js';
import { sculpt } from './sculpt.js';
import { paintScreen } from './screens.js';
import { SUB_REST, SHIP_TYPES } from '/shared/world.js';
await Promise.all(['64px "Saira Stencil One"', '600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"'].map((f) => document.fonts.load(f)));
const canvas = document.getElementById('v'), r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 5200), ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true;
const world = new THREE.Scene(), env = new Environment(world, r), fx = new FX(world), inside = new THREE.Scene(), room = new Interior(inside, r), stage = new THREE.Scene();
stage.background = new THREE.Color('#2a2e31'); stage.environment = roomEnv(r); stage.environmentIntensity = 0.6; const key = new THREE.DirectionalLight('#fff4e4', 2.6); key.position.set(3, 6, -7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02; key.shadow.radius = 4; key.shadow.normalBias = 0.01; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); const rim = new THREE.DirectionalLight('#a9c8ee', 1.6); rim.position.set(-5, 4, 6); stage.add(key, rim);
const fl = new THREE.Mesh(new THREE.CircleGeometry(14, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b4044', roughness: 0.55 })); fl.receiveShadow = true; stage.add(fl); stage.fog = new THREE.Fog('#2a2e31', 9, 15);
const P = { cargo: [-60, -260, 2.2], tanker: [-260, -60, 0.9], destroyer: [190, -150, 0.5] }, sub = buildSub(), ships = Object.keys(P).map((t, i) => { const g = buildShip(t, i); world.add(g); return g; }); world.add(sub.group);
const crew = ['Ana', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hadi'].map((n, i) => { const f = buildCrew(n, i); f.group.position.set((i - 3.5) * -0.85, 0, i % 2 ? 0.35 : 0); f.group.rotation.y = (i - 3.5) * 0.07; return f; });
const torp = buildTorpedo(), mis = buildMissile(), chg = buildCharge(), crate = buildCrate(); torp.position.set(0, 0.95, 1.5); torp.rotation.y = 1.57; mis.position.set(0, 1.9, 2.3); mis.rotation.y = 1.57; mis.userData.flame.visible = false; chg.position.set(-2.2, 0.45, -0.9); crate.position.set(1.9, 0.5, -1); crate.scale.setScalar(0.75); const props = new THREE.Group(); props.add(torp, mis, chg, crate); const people = new THREE.Group(); crew.forEach((f) => people.add(f.group)); stage.add(props, people);
const desk = new THREE.Group(), tools = {}; desk.visible = false; stage.add(desk); { const w = tools.wrench = sculpt('wrench'); w.position.set(0, 1.2, 0); desk.add(w); const g = tools.glove = sculpt('gripGlove', { leather: '#c8921f', 'leather:cuff': '#a8481c', skin: '#dba582', cloth: '#2c4fc4' }), b = tools.bare = sculpt('gripBare', { skin: '#cf9570', cloth: '#e9ecef' }); for (const q of [g, b]) { q.position.set(-0.007, 1.02, 0); desk.add(q); } b.visible = false; }
const busts = new THREE.Group(); busts.visible = false; stage.add(busts); PEOPLE.forEach((P, i) => { const h = sculptHead(P, i); h.position.set((i - 3.5) * -0.34, 1.2, 0); busts.add(h); });
const fly = buildMissile(); world.add(fly);
const snap = { phase: 'play', hunted: 0, sub: { x: 0, z: 0, h: 0.4, pitch: 0, roll: 0.02, speed: 4, depth: 12, vy: 0, throttle: 3, rudder: 0.1, want: 12, silent: false, hull: 90, battery: 80, oxygen: 80, air: 100, tubes: [1, 1, 0, 1], load: [0, 0, 0, 0], reserve: 8, missiles: 4, water: [0, 0, 0, 0], doors: [true, true, true], ping: 0, scopeUp: true, noise: 220 }, players: [], hazards: [], contacts: [{ id: 1, type: 'cargo', x: 260, z: -420, vx: -3, vz: 1, q: 0.9 }, { id: 2, type: 'destroyer', x: 130, z: -560, vx: -4, vz: 1, q: 0.8 }], sonar: { b: 0.6, lock: 0.4, heard: [[0.55, 0.8], [0.23, 0.6]] }, torps: [], missiles: [], crates: [{ x: -200, z: 150 }], way: { x: 180, z: -300 }, report: null };
const ui = { target: 1, tube: 0, off: 0, sol: { x: 220, z: -400, t: 21, h: 0.5 }, zoom: 0.6, cur: [500, 300] };
const extra = [buildCrew('Ana', 0), buildCrew('Budi', 1)]; extra[0].group.position.set(-1.38, 0, -7.12); extra[1].group.position.set(1.0, 0, -4.6); extra[1].group.rotation.y = -1.57; extra.forEach((f) => inside.add(f.group));
const trouble = [{ id: 1, type: 'leak', x: 2.12, y: 1.6, z: 5.04, room: 2, fix: 0, size: 1, name: 'Pipe' }, { id: 2, type: 'fire', x: 0.5, y: 0, z: 6.6, room: 2, fix: 0, size: 0.8, name: 'Fire' }];
const V = { // name: [scene, camera, target, mood, field of view]
  'Submarine': [world, [-42, 10, -42], [0, 1.5, 8], 0, 46], 'Sail': [world, [-13, 9.5, -15], [0, 4.6, 0], 0, 46], 'Diving': [world, [-44, -17, -34], [0, -18, 6], 0, 52], 'Container ship': [world, [30, 13, -345], [-45, 9, -270], 1, 46], 'Tanker': [world, [-140, 22, -120], [-250, 7, -65], 0, 46], 'Destroyer': [world, [120, 9, -215], [186, 9, -150], 0, 46], 'Island': [world, [330, 22, -250], [520, 8, -380], 0, 46], 'Missile': [world, [-10, 7, -22], [6, 7, 4], 1, 50],
  'Crew': [stage, [0, 1.55, -5.4], [0, 0.98, 0], 0, 40], 'Face': [stage, [0.0, 1.66, -2.5], [0, 1.6, 0], 0, 34], 'Pipe wrench': [stage, [0.06, 1.16, 0.62], [0, 1.1, 0], 0, 50], 'Heads': [stage, [0, 1.25, -1.5], [0, 1.2, 0], 0, 40], 'Weapons and supplies': [stage, [0.6, 2.2, -6.6], [0, 0.9, 0.6], 0, 46],
  'Control room': [inside, [0.25, 1.75, 1.7], [-0.05, 1.3, -6]], 'Helm': [inside, [-0.45, 1.7, -5.9], [-1.1, 1.3, -8.1]], 'Torpedo room': [inside, [0, 1.65, -9.3], [0, 1.15, -17]], 'Crew mess': [inside, [0.3, 1.65, 2.9], [-0.1, 1.05, 8.5]], 'Fire and flooding': [inside, [0.3, 1.65, 2.9], [-0.1, 1.05, 8.5]], 'Engine room': [inside, [0, 1.65, 8.9], [0, 1.05, 16]],
};
let cur; const bar = document.getElementById('bar');
function show(n, mood) { cur = n; const [, c, t, m, f] = V[n]; cam.position.set(...c); ctl.target.set(...t); cam.fov = V[n][0] === inside ? 72 : f; cam.updateProjectionMatrix(); env.booted = false; env.setMood(mood ?? m ?? 0); document.getElementById('ttl').textContent = n; props.visible = n === 'Weapons and supplies'; desk.visible = n === 'Pipe wrench'; busts.visible = n === 'Heads'; people.visible = !props.visible && !desk.visible && !busts.visible; for (const b of bar.children) b.classList.toggle('on', b.textContent === n); crew.forEach((q) => { q.tag.visible = n !== 'Face'; }); const bad = n === 'Fire and flooding'; snap.hazards = bad ? trouble : []; snap.sub.water = [0, 0, bad ? 0.16 : 0, 0]; }
for (const n of Object.keys(V)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => show(n); bar.append(b); } show(V[decodeURIComponent(location.hash.slice(1))] ? decodeURIComponent(location.hash.slice(1)) : 'Submarine'); window.show = show; window.view = { cam, ctl, env, r, world, inside, stage, sub, room, THREE, desk, tools, crew, sculpt, busts };
let last = performance.now(), t = 0; const foc = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (performance.now() - last) / 1000); last = performance.now(); t += dt; const W = innerWidth, H = innerHeight; if (canvas.width !== Math.floor(W * r.getPixelRatio()) || canvas.height !== Math.floor(H * r.getPixelRatio())) { r.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); } ctl.update();
  const S = V[cur][0], deep = cur === 'Diving';
  if (S === world) {
    const y = deep ? -20 : SUB_REST + env.height(0, 0, t) * 0.35; sub.group.position.y = y; sub.scope.position.y = sub.scopeY + (deep ? 0 : 1.5); sub.screws[0].rotation.z -= dt * 5;
    ships.forEach((s, i) => { const [x, z, h] = Object.values(P)[i]; s.position.set(x, env.height(x, z, t) * 0.3, z); s.rotation.y = -h; if (Math.random() < dt * 9) for (const u of s.userData.funnels) fx.smoke(x + Math.cos(h) * u[0] - Math.sin(h) * u[2], s.position.y + u[1], z + Math.sin(h) * u[0] + Math.cos(h) * u[2], 1.2, '#a5a5a6', 0.1); });
    fly.visible = cur === 'Missile'; if (fly.visible) { const k = (t * 0.35) % 1; fly.position.set(-20 + k * 60, 4 + k * 6, -6 + k * 20); fly.rotation.set(0, -Math.PI * 0.6, 0.0); fly.userData.flame.scale.z = 0.8 + Math.random() * 0.5; fx.smoke(fly.position.x - 2.6, fly.position.y, fly.position.z - 0.9, 0.9, '#d9dad8', 0.5); }
    env.setHulls([{ x: 0, z: 7, h: 0, len: 68, beam: 7.7, sp: 5, k: deep ? 0 : 1 }, ...Object.entries(P).map(([k, [x, z, h]]) => ({ x, z, h, len: SHIP_TYPES[k].len, beam: SHIP_TYPES[k].beam, sp: 5 }))]);
    foc.copy(ctl.target); const sea = env.height(cam.position.x, cam.position.z, t); env.update(dt, t, 0.9, cam.position, foc, cam.position.y < sea, deep ? 15 : 0); fx.light(env); fx.update(dt, cam.position); r.toneMappingExposure = env.exposure;
  } else if (S === stage) { crew.forEach((f, i) => animateCrew(f, dt, { mv: i === 5 && cur !== 'Face' ? 1 : 0, work: i === 4, station: i === 2, carry: i === 1 && cur !== 'Face', pitch: 0 })); r.toneMappingExposure = 1; }
  else { extra.forEach((f) => animateCrew(f, dt, { mv: 0, station: true, sit: true, pitch: -0.1 })); room.update(dt, snap, 0, cam.position.z); for (const k of Object.keys(room.screens)) paintScreen(k, room.screens[k], snap, ui); r.toneMappingExposure = 0.95; }
  r.render(S, cam); window.ready = true; window.frames0 = (window.frames0 || 0) + 1;
}
frame();
