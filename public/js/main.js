// Periscope Crew client: connects, moves the player, draws the world.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Environment, puffTexture } from './ocean.js';
import { Interior } from './interior.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';
import { Callouts } from './callouts.js';
import { Voice } from './voice.js';
import { sculpt, lightShadows } from './sculpt.js';
import { ContactShadow } from './ao.js';
import { CREW, PEOPLE, buildSub, buildShip, buildTorpedo, buildMissile, buildCharge, buildCrate, buildRaft, buildPointer, buildCrew, animateCrew, buildDecoy, buildEnemyTorpedo, readyShips } from './models.js';
import { CREW_INFO } from '/shared/crew.js';
import { Kit } from './kit.js';
import { paintScreen, paintScope } from './screens.js';
import { painted, introReady } from './intro.js';
import { Menu } from './menu.js';
import * as G from '/shared/world.js';
import { MISSIONS, TRAINING } from '/shared/missions.js';
import { HarbourView, buildStore } from './harbour.js';
import * as HB from '/shared/harbour.js';
const { clamp, lerp, wrap, STATIONS, TUBES, SPOTS, DOORS, FLOOR_Y, SHIP_TYPES } = G;
const $ = (id) => document.getElementById(id), EYE = 1.6, store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

await painted;      // the studio card has played: now the heavy work may stop the picture

// ---------- drawing setup ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; lightShadows(renderer); renderer.toneMapping = THREE.ACESFilmicToneMapping;
const world = new THREE.Scene(), inside = new THREE.Scene(), wcam = new THREE.PerspectiveCamera(70, 1, 0.15, 5200), icam = new THREE.PerspectiveCamera(70, 1, 0.04, 60);
inside.add(icam); wcam.rotation.order = icam.rotation.order = 'YXZ';
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }));
const wPass = new RenderPass(world, wcam), iPass = new RenderPass(inside, icam), corners = new ContactShadow(icam); // only one of the two is drawn at a time
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.55, 2); [wPass, iPass, corners, bloom, new OutputPass()].forEach((p) => composer.addPass(p));
await Promise.all(['64px "Saira Stencil One"', '600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"'].map((f) => document.fonts.load(f).catch(() => {})));
const env = new Environment(world, renderer), room = new Interior(inside, renderer), fx = new FX(world), ifx = new FX(inside), sound = new Sound(), talk = new Callouts(sound), sub = buildSub(); sub.group.rotation.order = 'YXZ'; world.add(sub.group);
const deck = new THREE.Group(); deck.position.y = FLOOR_Y; sub.group.add(deck); // crew walking outside
const harbour = new HarbourView(world, inside); world.add(wcam);
const flare = new THREE.PointLight('#ffb060', 0, 260, 1.3); world.add(flare);
{ const size = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => size(w / 2, h / 2); }   // the glow is a blur: half the dots look the same
/** What the player chose: most dots on the screen, smoothing of edges, soft corners, and how often lamps redraw their shadow. */
const LOOKS = { light: { dots: 1.1e6, smooth: 2, corners: false, lamps: 6 }, normal: { dots: 2.1e6, smooth: 4, corners: true, lamps: 3 }, high: { dots: 5e6, smooth: 4, corners: true, lamps: 1 } };
let lookName = LOOKS[store.get('pc-look')] ? store.get('pc-look') : 'normal', limit = [30, 60, 0].includes(Number(store.get('pc-fps') ?? 60)) ? Number(store.get('pc-fps') ?? 60) : 60, nextAt = 0;
function setLook(k) { lookName = k; store.set('pc-look', k); quality = 1; settled = performance.now(); for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== LOOKS[k].smooth) { t.samples = LOOKS[k].smooth; t.dispose(); } room.lampRest = LOOKS[k].lamps; resize(); }
let quality = 1, settled = 0; function resize() { const W = innerWidth, H = innerHeight, r = Math.min(devicePixelRatio, 1.5, Math.sqrt(LOOKS[lookName].dots / (W * H))) * quality; renderer.setPixelRatio(r); renderer.setSize(W, H); composer.setPixelRatio(r); composer.setSize(W, H); wcam.aspect = icam.aspect = W / H; icam.updateProjectionMatrix(); const s = $('scope'); s.width = W; s.height = H; } addEventListener('resize', resize); setLook(lookName);

// what you hold in first person
const hands = new THREE.Group(); icam.add(hands); const hand = {};
function buildHands(color) {
  hands.clear(); const P = PEOPLE[color % 6], kind = P.glove ? 'Glove' : 'Bare', C = { leather: P.glove, 'leather:cuff': P.cuff, skin: P.skin, nail: P.nail, cloth: P.suit }, arm = (pose, mirror) => sculpt(pose + kind, C, { cast: false, mirror }), group = (...m) => { const g = new THREE.Group(); g.add(...m); return g; };
  const tool = sculpt('wrench', {}, { cast: false }), hold = arm('grip'); tool.position.y = 0.215; hold.position.x = -0.007; const w = group(tool, hold); w.position.set(0.2, -0.235, -0.44); w.rotation.set(-0.16, 0.42, 0.13); w.userData.p = w.position.clone();
  const e = new Kit(0.004); e.cyl('paint', '#a32a1c', 0.075, 0.075, 0.38, 0, -0.27, 0, null, 36); e.ball('paint', '#a32a1c', 0.075, 0, -0.08, 0, [1, 0.6, 1], 28); e.cyl('paint', '#e2e4de', 0.0758, 0.0758, 0.1, 0, -0.24, 0, null, 36); e.cyl('metal', '#9da2a4', 0.016, 0.018, 0.17, 0, 0.02, 0, null, 18); e.box('metal', '#2a2e30', 0.026, 0.014, 0.15, 0, 0.1, 0.03, [0.2, 0, 0]); e.pipe('paint', '#15181a', 0.013, [[0, 0.085, -0.02], [-0.08, 0.1, -0.08], [-0.13, 0.05, -0.16]], 12); e.cyl('paint', '#15181a', 0.036, 0.015, 0.13, -0.142, 0.045, -0.22, [-Math.PI / 2, 0, 0], 22); const x = group(e.build({ cast: false }), arm('grip')); x.position.set(0.25, -0.15, -0.58);
  for (const [k, m] of Object.entries({ wrench: w, ext: x })) { hand[k] = m; m.visible = false; m.userData.r = m.rotation.clone(); hands.add(m); }
  hand.valve?.removeFromParent(); hand.valve = group(arm('grip')); hand.valve.visible = false; inside.add(hand.valve);
  hand.foam = []; const soft = puffTexture(false); for (let i = 0; i < 18; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#e6ebec', transparent: true, depthWrite: false })); hand.ext.add(m); hand.foam.push(m); }
}

// ---------- state ----------
let ws, myId = 0, code = '', offset = null, buf = [], snap = null, ended = false, leaving = false, joinedName = '';
const me = { x: 0.2, y: 0, z: 0.3, vy: 0, yaw: 0, pitch: 0, top: false, deck: false, box: 0, st: null, seat: null, eye: EYE, slide: [0, 0], turn: null, mv: 0, step: 0 }, keys = new Set();
const ui = { target: 0, tube: 0, off: 0, sol: null, zoom: 0.42, cur: [512, 384], navOn: false, scopeZoom: 1.5, sYaw: 0, sPitch: 0, ext: false, eYaw: 0.6, ePitch: 0.22 };
const pointer = buildPointer(), rafts = new Map(); inside.add(pointer);
/** The enemy submarine is a sister of ours in another paint. */
function buildHunter() { const g = new THREE.Group(), skin = new Map(), paint = (m) => { if (!skin.has(m)) { const c = m.clone(); c.color?.multiply(new THREE.Color('#8f7f6c')); skin.set(m, c); } return skin.get(m); }; for (const c of sub.group.children) if (c.isMesh || c.children.some((q) => q.isMesh)) g.add(c.clone()); g.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(paint) : paint(m.material); }); g.userData.funnels = []; return g; }
const crew = new Map(), ships = new Map(), torps = new Map(), charges = new Map(), etorps = new Map(), decoys = new Map(), missiles = new Map(), shells = new Map(), crates = new Map(); let shake = 0, flareT = 0, shownBreak = 0;
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const voice = new Voice({ sound, send: (b) => { if (ws?.readyState === 1 && ws.bufferedAmount < 32000) ws.send(b); }, say: (t, k) => feed(t, k), changed: () => talkSigns(), place: whereIs });
// A browser only hands out the microphone on this computer's own page. So when that is where we are, we stay and only the game line goes to the friend's computer.
let far = ''; const atHome = ['localhost', '127.0.0.1'].includes(location.hostname);

// ---------- network ----------
/** The rooms below need their own shaders. They are made while the menu loads, and drawn once unseen: otherwise the first step aboard freezes the picture for many seconds. */
function warmRooms(rt) {
  buildHands(0); const people = [1, 2, 3, 4, 5].map((i) => buildCrew('.', i).group); inside.add(...people); renderer.setRenderTarget(rt); const done = renderer.compileAsync(inside, icam); renderer.setRenderTarget(null);
  return { done, draw() { iPass.enabled = true; wPass.enabled = false; composer.render(0.001); iPass.enabled = false; wPass.enabled = true; people.forEach((g) => g.removeFromParent()); } };
}
let menu, aboard = null, myColor = 0, myKey;   // aboard: tells the menu how going aboard ended
const line = (host) => new WebSocket(host ? `ws://${host}/ws` : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
/** Who is on that boat? Asks this computer first, then the local network. */
function look4(room2, host) {
  return new Promise((done) => { const w = line(host), t = setTimeout(() => { done({ ok: false, error: 'Nobody answered. Is your friend still playing?' }); w.close(); }, 5000), end = (r) => { clearTimeout(t); done(r); w.close(); };
    w.onopen = () => w.send(JSON.stringify({ t: 'look', room: room2 })); w.onerror = () => end({ ok: false, error: host ? 'Could not reach that boat. Is your friend still playing?' : 'Could not reach the game server.' });
    w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'crew') end({ ok: true, room: m.room, host: host || '', taken: m.taken }); if (m.t === 'error') end({ ok: false, none: /^No boat/.test(m.text), error: m.text + '.' }); }; });
}
async function peek(room2, host = '') {
  if (host && !atHome) { location.href = `http://${host}/?room=${room2}#${encodeURIComponent(store.get('pc-name') || '')}`; return new Promise(() => {}); }
  const r = await look4(room2, host); if (r.ok || !r.none || host) return r; const f = await fetch(`/find?code=${room2}`).then((q) => q.json()).catch(() => null);
  if (f?.url) return peek(room2, new URL(f.url).host); return { ok: false, error: `No boat with the code ${room2}. Check the letters with your friend, or paste the link.` };
}
function connect(name, room2, again, train) {
  ws = line(far); ws.binaryType = 'arraybuffer';
  ws.onopen = () => send({ t: 'join', name, room: room2, color: myColor, key: again ? myKey : undefined, train });
  ws.onerror = () => { if (!myId) aboard?.({ ok: false, error: far ? 'Could not reach that boat. Is your friend still playing?' : 'Could not reach the game server.' }); };
  ws.onclose = () => { if (!myId || leaving) return; $('drop').hidden = false; document.exitPointerLock?.(); setTimeout(() => connect(joinedName, code, true), 1500); };
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') return voice.hear(e.data);
    const m = JSON.parse(e.data);
    if (m.t === 'error') { if (again) { leaving = true; location.href = '/'; } else aboard?.({ ok: false, error: m.text + '.' }); ws.close(); return; }
    if (m.t === 'welcome') {
      myId = m.id; myKey = m.key; myColor = m.color; code = m.room; joinedName = name; buf = []; offset = null; Object.assign(me, { x: m.x, z: m.z, y: 0, top: false, st: null, seat: null }); $('drop').hidden = true; document.body.classList.remove('menu'); aboard?.({ ok: true }); menu.close(); wcam.clearViewOffset(); history.replaceState(null, '', `?room=${code}${inApp ? '&app=1' : ''}`); document.activeElement?.blur?.(); if (voice.open) voice.start(); $('h-code').textContent = code;
      $('h-links').textContent = m.links?.length ? 'Friends can open: ' + m.links.map((a) => `${a}/?room=${code}`).join('   or   ') : '';
      if (!again && !train) { const seen = store.get('pc-help'); if (!seen) { $('help').hidden = false; store.set('pc-help', '1'); } }
      return;
    }
    if (m.t !== 's') return;
    const o = m.time - performance.now() / 1000; offset = offset === null || Math.abs(o - offset) > 1 ? o : o > offset ? o : offset + (o - offset) * 0.02;
    buf.push(m); if (buf.length > 30) buf.shift(); const mine = m.players.find((p) => p.id === myId);
    if (mine) { if (!crew.has('me')) { crew.set('me', 1); buildHands(mine.color); } if ((mine.seat ?? null) !== me.seat) sitDown(mine.seat ?? null, mine.st); if (mine.st !== me.st) seat(mine.st); me.hp = mine.hp; me.down = mine.down; me.boost = mine.boost; if (mine.box !== me.box) holdBox(mine.box); if (mine.top !== me.top || !!mine.deck !== me.deck) Object.assign(me, { top: mine.top, deck: !!mine.deck, x: mine.x, y: mine.y, z: mine.z, vy: 0 }); }
    for (const e2 of m.ev || []) { event(e2, m); talk.event(e2, m); }
    voice.crew(m.players, myId); hud(m);
  };
}
const SEATED = new Set(['helm', 'ballast', 'sonar', 'weapons']);
/** Down into a chair, or up again (k = null). The camera glides instead of jumping. */
function sitDown(k, st) {
  const q = G.SEATS[k || me.seat], ox = me.x, oz = me.z; keys.clear(); if (k) { me.x = q.x; me.z = q.z; me.y = 0; me.turn = { to: q.yaw, t: 0.6 }; } else if (!st) { me.x = q.out[0]; me.z = q.out[1]; me.turn = null; }
  me.seat = k; me.slide = [me.slide[0] + ox - me.x, me.slide[1] + oz - me.z]; if (!st) { $('keys').innerHTML = k ? `<span><kbd>${STATIONS[k] ? 'Space' : 'E'}</kbd>Stand up</span>` : ''; sound.noise(k ? 380 : 620, 120, 0.22, 0.16); }
}
const glass = (st) => st === 'periscope' || st === 'lookout';
function seat(st) {
  const old = me.st; me.st = st; keys.clear(); document.body.classList.toggle('console', !!st && !glass(st)); document.body.classList.toggle('post', !!st); ui.navOn = st === 'nav'; ui.ext = false;
  if (old && !st) { const s = STATIONS[old]; me.x = s.seat[0]; me.z = s.seat[2]; me.yaw = old === 'lookout' ? -ui.sYaw : Math.atan2(-(s.look[0] - s.seat[0]), -(s.look[2] - s.seat[2])); me.pitch = -0.1; }
  if (glass(st)) { ui.sYaw = st === 'lookout' ? -me.yaw : 0; ui.sPitch = 0; ui.scopeZoom = st === 'lookout' ? 3 : 1.5; } if (st === 'nav') ui.cur = [512, 384]; if (st) sound.clunk(0.6);
  $('keys').innerHTML = ({
    helm: '<span><kbd>A</kbd><kbd>D</kbd>Rudder</span><span><kbd>W</kbd><kbd>S</kbd>Planes: nose down, up</span><span><kbd>R</kbd><kbd>F</kbd>Engine faster, slower</span><span><kbd>Z</kbd>Silent running</span><span><kbd>X</kbd>Countermeasure</span><span><kbd>C</kbd>Outside view</span>', ballast: '<span><kbd>1</kbd>Surface</span><span><kbd>2</kbd>Periscope depth</span><span><kbd>3</kbd>40 m</span><span><kbd>4</kbd>80 m</span><span><kbd>W</kbd><kbd>S</kbd>Trim up, down</span><span><kbd>F</kbd>Drain pump</span><span><kbd>Space</kbd>Emergency blow</span><span><kbd>X</kbd>Countermeasure</span><span><kbd>C</kbd>Outside view</span>',
    sonar: '<span><kbd>A</kbd><kbd>D</kbd>Turn the yellow line onto a green beam and hold it there</span><span><kbd>Space</kbd>Ping (loud)</span><span><kbd>X</kbd>Countermeasure</span>', periscope: '<span><kbd>W</kbd><kbd>S</kbd>Raise, lower</span><span><kbd>Mouse</kbd>Look</span><span><kbd>Wheel</kbd>Zoom</span><span><kbd>Click</kbd>Mark ship</span>', weapons: '<span><kbd>A</kbd><kbd>D</kbd>Target</span><span><kbd>1</kbd><kbd>3</kbd>Left tubes</span><span><kbd>2</kbd><kbd>4</kbd>Right tubes</span><span><kbd>W</kbd><kbd>S</kbd>Aim offset</span><span><kbd>F</kbd>Flood tube</span><span><kbd>Space</kbd>Fire</span><span><kbd>Q</kbd>Missile</span><span><kbd>X</kbd>Countermeasure</span>',
    nav: '<span><kbd>Mouse</kbd>Move</span><span><kbd>Click</kbd>Set waypoint</span><span><kbd>Wheel</kbd>Zoom</span>', lookout: '<span><kbd>Mouse</kbd>Look</span><span><kbd>Wheel</kbd>Zoom</span><span><kbd>Click</kbd>Mark ship</span>',
  }[st] ?? '') + (st ? '<span><kbd>E</kbd>Leave</span>' : '');
}
function event(e, s) {
  const near = (x, y, z) => clamp(1.15 - Math.hypot(x - s.sub.x, (y || 0) - s.sub.y, z - s.sub.z) / 750, 0.06, 1), local = (x, z) => clamp(1.2 - Math.hypot(x - me.x, z - me.z) / 11, 0.1, 1);
  switch (e.e) {
    case 'log': feed(e.text, e.kind); break; case 'chat': chatLog(e); if (e.name !== joinedName) sound.blip(740); feed(e.text, 'info', { name: e.name, color: CREW[e.color % 6], ink: [1, 5].includes(e.color % 6) ? '#1b1d1f' : '#fff' }); sound.blip(880); break;
    case 'deny': if (e.id === myId) { feed(e.text, 'warn'); sound.deny(); } break; case 'door': sound.hatch(local(0, DOORS[e.i])); break; case 'clunk': sound.clunk(0.6 * local(0, -14)); break; case 'lever': sound.clunk(0.5 * local(0, -16)); break; case 'machine': sound.hydraulic?.(3, local(0, -14)); break; case 'flood': sound.noise(900, 260, 2.4, 0.22 * local(0, -16)); break;
    case 'vent': fx.vent?.(s.sub.x, s.sub.y + 4, s.sub.z); sound.hiss(); break; case 'knuckle': fx.knuckle?.(e.x, e.y, e.z); break; case 'decoy': sound.clunk(0.7); sound.hiss(); break; case 'etorp': sound.alarm(); break; case 'dodged': sound.good(); break; case 'bell': sound.bell(); break; case 'order': sound.bell(); break;
    case 'ping': { const n = e.own ? 1 : near(e.x, 0, e.z); sound.ping(n); break; } case 'launch': sound.launch(); shake = Math.max(shake, 0.42); { const q = TUBES[e.tube] || TUBES[2]; setTimeout(() => { ifx.mist(q.x, q.y, q.z + 0.25, 44); ifx.dust(-13, 14); }, 180); } break; case 'loaded': sound.hatch(0.8); sound.good(); break; case 'coffee': if (e.id === myId) sound.good(); break; case 'mark': sound.blip(980); break;
    case 'gun': fx.muzzle(e.x, e.y, e.z); sound.gun(); break; case 'ignite2': fx.splash(e.x, e.z, 0.8); fx.ring(e.x, e.z, 0.35); fx.blast(e.x, 2, e.z, 0.6); flare.position.set(e.x, 8, e.z); flareT = 0.7; sound.rocket(me.top || glass(me.st) ? 1 : 0.7); shake = Math.max(shake, 0.3); break; case 'splash': fx.splash(e.x, e.z); sound.noise(900, 200, 0.7, 0.25 * near(e.x, 0, e.z)); break; case 'drop': fx.splash(e.x, e.z, 0.2); sound.noise(500, 120, 0.4, 0.3 * near(e.x, 0, e.z)); break;
    case 'boom': { const n = near(e.x, e.y, e.z); if (e.kind === 'charge') { fx.deep(e.x, e.y, e.z); setTimeout(() => fx.column(e.x, e.z, 0.7), 350); } else if (e.kind === 'missile') fx.missileHit(e.x, e.y, e.z); else if (e.kind === 'torpedo' && e.y < -6) { fx.deep(e.x, e.y, e.z); setTimeout(() => fx.column(e.x, e.z, 1), 400); } else if (e.kind === 'torpedo') fx.torpedoHit(e.x, e.z); else if (e.kind === 'etorp') { fx.hullHit(e.x, e.y, e.z); } else fx.blast(e.x, e.y, e.z, 0.5); flare.position.set(e.x, Math.max(6, e.y + 5), e.z); flareT = e.kind === 'shell' ? 0.3 : 1; if (e.kind === 'charge') { const c = clamp(1.15 - Math.hypot(e.x - s.sub.x, e.y - s.sub.y, e.z - s.sub.z) / 110, 0.05, 1); sound.charge(c, Math.sin(G.bearingTo(s.sub.x, s.sub.z, e.x, e.z) - s.sub.h - me.yaw)); shake = Math.max(shake, c * 0.95); if (c > 0.35) { ifx.dust(me.z, 60 * c); if (!me.top) room.shock = Math.max(room.shock || 0, c * 0.6); } } else { sound.boom(n * (e.kind === 'shell' ? 0.5 : 1)); shake = Math.max(shake, n * n * 0.5); if (e.kind !== 'shell' && n > 0.5) setTimeout(() => ifx.dust(me.z, 16), 200); } break; }
    case 'hit': shake = Math.max(shake, clamp(e.dmg / 14, 0.35, 1.5)); room.shock = 1; sound.hitHull(clamp(e.dmg / 16, 0.4, 1)); sound.creak(); ifx.dust(me.z, 90); ifx.sparks(me.x + (Math.random() - 0.5) * 2, 2.3, me.z - 1.5 + Math.random() * 3, 50); $('flash').animate([{ opacity: 0.32 }, { opacity: 0 }], 450); break; case 'alarm': sound.alarm(); break; case 'battle': room.pressAlarm(); if (!e.auto) { if (e.on) sound.alarm(); else sound.bell(); } if (e.on) $('flash').animate([{ opacity: 0.3 }, { opacity: 0 }, { opacity: 0.22 }, { opacity: 0 }], 900); break; case 'creak': sound.creak(); break; case 'blow': sound.hiss(); break; case 'burst': sound.noise(3000, 700, 0.8, 0.4 * local(e.x, e.z), 'bandpass'); sound.clunk(local(e.x, e.z)); break; case 'ignite': sound.noise(700, 200, 0.7, 0.4 * local(e.x, e.z)); break; case 'spark': sound.noise(5000, 2500, 0.3, 0.3 * local(e.x, e.z), 'highpass'); ifx.sparks(e.x, e.y, e.z, 70); break; case 'fixed': sound.good(); break;
    case 'climb': if (e.id === myId) sound.clunk(0.5); break; case 'respawn': if (e.id === myId) Object.assign(me, { x: e.x, z: e.z, y: 0, top: false, deck: false, yaw: Math.PI / 2 }); break;
    case 'moored': sound.clunk(0.9); sound.bell(); if (!e.first) banner('Alongside', 'Repairs and stores are on their way'); break; case 'castoff': sound.clunk(0.8); sound.bell(); banner('Casting off', 'The tugs pull us clear'); break; case 'tugs': sound.bell(); banner('Tugs alongside', 'They bring us in'); break; case 'clear': sound.good(); break; case 'ready': sound.good(); banner('Ready for sea', 'Ring up Slow or more at the helm to cast off'); break; case 'homeward': sound.good(); banner(e.last ? 'Sail home' : 'Low on stores', 'Surface off the harbour and go slowly'); break;
    case 'hatch': sound.hatch(0.9); sound.hydraulic?.(2.4, me.top || me.z < -6 ? 0.8 : 0.3); break; case 'craned': sound.clunk(me.top || me.z < -6 ? 0.9 : 0.4); break; case 'stow': sound.clunk(0.5); break; case 'grab': if (e.id === myId) sound.clunk(0.3); break; case 'sunk': banner(SHIP_TYPES[e.type].name + ' destroyed', `${e.tons.toLocaleString('en-US')} tons` + (MISSIONS[s.patrol]?.k === 'convoy' ? `. ${Math.max(0, s.goal - s.killed)} to go` : '')); setTimeout(() => sound.breakup(0.75), 2600); break; case 'crate': case 'raft': sound.good(); break; case 'photo': sound.good(); $('flash').animate([{ opacity: 0.5 }, { opacity: 0 }], 260); banner('Picture taken', e.left ? 'One more, from another side' : 'That is all we need'); break; case 'lesson': if (e.i) sound.good(); break; case 'edecoy': fx.decoy?.(e.x, e.y, e.z); break; case 'patrol': if (!e.again) { feed(`Patrol ${e.n}, ${e.weather.toLowerCase()}: ${MISSIONS[e.n].brief}`, 'good'); banner(MISSIONS[e.n].name, MISSIONS[e.n].brief); sound.bell(); } break;
  }
}

// ---------- HUD ----------
function banner(a, b2) { const d = $('kill'); d.innerHTML = '<b></b><span></span>'; d.firstChild.textContent = a; d.lastChild.textContent = b2; d.classList.remove('on'); void d.offsetWidth; d.classList.add('on'); }
const WHO = { co: 'Captain', sonar: 'Sonar', weps: 'Weapons', pilot: 'Pilot', xo: 'Periscope', torp: 'Torpedo room', eng: 'Maneuvering', hand: 'Damage control', hand2: 'Damage control' };
sound.onSay = (role, text) => { if (!WHO[role]) return; const d = document.createElement('div'), b = document.createElement('b'); b.textContent = WHO[role]; d.append(b, text); const f = $('subs'); f.append(d); while (f.children.length > 2) f.firstChild.remove(); setTimeout(() => d.remove(), 1800 + text.length * 62); };
/** News comes out of the boat's label maker as strips of embossed tape. Chat is a torn slip of paper with the name on tape. */
let strips = 0; function feed(text, kind = 'info', who) {
  const f = $('feed'), last = f.lastElementChild; if (!who && last?.dataset.text === text && !last.classList.contains('old')) { last.dataset.n = +(last.dataset.n || 1) + 1; return; }
  const d = document.createElement('div'); d.dataset.text = text; d.className = who ? 'note' : 'tape ' + kind; d.style.setProperty('--tilt', ((strips * 37) % 5 - 2) * 0.28 + 'deg'); d.style.setProperty('--in', ((strips++ * 23) % 4) * 4 + 'px'); d.style.setProperty('--chars', Math.min(40, text.length));
  if (who) { const b = document.createElement('b'); b.textContent = who.name; b.style.background = who.color; b.style.color = who.ink; d.append(b, text); } else d.textContent = text;
  f.append(d); while (f.children.length > 6) f.firstChild.remove(); const stay = who ? 14000 : 7500; setTimeout(() => d.classList.add('old'), stay); setTimeout(() => d.remove(), stay + 700);
}
/** Everything said so far, kept for when you open the chat. */
function chatLog(e) { const d = document.createElement('p'), b = document.createElement('b'), l = $('log'); b.textContent = e.name; b.style.background = CREW[e.color % 6]; b.style.color = inkOn(CREW[e.color % 6]); d.append(b, e.text); l.append(d); while (l.children.length > 60) l.firstChild.remove(); l.scrollTop = 1e6; }
const inkOn = (c) => { const q = new THREE.Color(c); return q.r * 0.3 + q.g * 0.6 + q.b * 0.1 > 0.3 ? '#1a1c1e' : '#f6f3e8'; };

// ---------- talking ----------
/** How a crewmate should sound from here: in the same space from their side, otherwise over the intercom. */
function whereIs(id) {
  const p = snap?.players.find((q) => q.id === id); if (!p) return { near: false, pan: 0, vol: 1 };
  const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz), a = G.roomAt(me.z), b2 = G.roomAt(p.z), near = p.top === me.top && (p.top || a === b2 || (Math.abs(a - b2) === 1 && d < 5 && snap.sub.doors[Math.min(a, b2)]));
  return { near, pan: d > 0.3 ? clamp((dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / d, -1, 1) * 0.65 : 0, vol: clamp(1.15 - d / 16, 0.45, 1) };
}
function talkSigns() {
  const m = $('mic'), on = voice.on; m.className = !voice.mic ? '' : voice.open && voice.muted ? 'off' : on ? 'on' : 'ready'; m.style.setProperty('--lvl', clamp(voice.level * 9, 0, 1).toFixed(2)); setText(m.querySelector('span'), voice.opening ? 'Waiting for the microphone' : voice.open && voice.mic ? (voice.muted ? 'Microphone off' : 'Microphone on') : on ? 'Talking' : 'Hold to talk');
  for (const r of $('crew').querySelectorAll('[data-id]')) r.classList.toggle('talking', +r.dataset.id === myId ? on : voice.talking(+r.dataset.id));
}
/** Sound waves above the head of whoever is talking. */
let waves = null; function speaking(c, on, level = 0, dt) {
  if (!c.waves) { if (!on) return; if (!waves) { const q = document.createElement('canvas'); q.width = 128; q.height = 64; const g = q.getContext('2d'); g.lineCap = 'round'; g.lineWidth = 8; for (const col of ['rgba(0,0,0,.55)', '#f4efe0']) { g.strokeStyle = col; for (let i = 0; i < 7; i++) { const h = [7, 15, 23, 12, 25, 16, 8][i]; g.beginPath(); g.moveTo(16 + i * 16, 32 - h); g.lineTo(16 + i * 16, 32 + h); g.stroke(); } g.lineWidth = 5; } waves = new THREE.CanvasTexture(q); waves.colorSpace = THREE.SRGBColorSpace; } c.waves = new THREE.Sprite(new THREE.SpriteMaterial({ map: waves, depthWrite: false, fog: false, toneMapped: false })); c.group.add(c.waves); }
  c.waves.visible = on; if (!on) return; c.say = (c.say || 0) + (clamp(level * 7, 0.15, 1) - (c.say || 0)) * Math.min(1, dt * 14); c.waves.position.y = c.tag.position.y + 0.17; c.waves.scale.set(0.3, 0.05 + c.say * 0.15, 1); c.head.rotation.x += Math.sin(performance.now() / 90) * 0.035 * c.say;
}
/** The voice part of the help page. */
async function voicePage() {
  const box = $('voice'), el = (t, o = {}, ...k) => { const e = Object.assign(document.createElement(t), o); e.append(...k); return e; }, redo = () => voicePage();
  const mode = el('div', { className: 'pick' }, ...[['hold', 'Hold V to talk'], ['open', 'Always on']].map(([k, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(voice.opt.mode === k), onclick: () => { voice.setMode(k); redo(); } })));
  const mics = await voice.list(), mic = voice.mic ? el('label', {}, 'Microphone', el('select', { onchange: (e) => voice.pick(e.target.value).then(redo) }, el('option', { value: '', textContent: 'Windows default' }), ...mics.map((l) => el('option', { value: l, textContent: l, selected: l === voice.opt.mic })))) : el('button', { type: 'button', className: 'plain', textContent: 'Turn on the microphone', onclick: () => voice.start().then(redo) });
  const slide = (name, v, set) => { const o = el('output', { textContent: v + '%' }); return el('label', {}, name, el('input', { type: 'range', min: 0, max: 200, step: 10, value: v, oninput: (e) => { o.textContent = e.target.value + '%'; set(+e.target.value); } }), o); };
  const pick = (list, now, set) => el('div', { className: 'pick' }, ...list.map(([k, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(now === k), onclick: () => { set(k); redo(); } })));
  const picture = el('div', {}, el('h3', { textContent: 'Picture' }), pick([['light', 'Light'], ['normal', 'Normal'], ['high', 'High']], lookName, setLook), pick([[30, '30 fps'], [60, '60 fps'], [0, 'No limit']], limit, (v) => { limit = v; store.set('pc-fps', v); nextAt = 0; }));
  box.replaceChildren(el('div', {}, el('h3', { textContent: 'Voice' }), mode, mic), el('div', {}, slide('All voices', voice.opt.vol, (v) => { voice.opt.vol = v; voice.save(); }), ...[...voice.friends.values()].map((f) => slide(f.name, voice.volume(f), (v) => voice.volume(f, v)))), picture);
}
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
let crewHtml = '';
function tip(s) {
  const H0 = s.port, N = H0 && Math.hypot(HB.ROADS.x - s.sub.x, HB.ROADS.z - s.sub.z);
  if (H0 && H0.k === 'moored') return H0.ready ? 'Loaded and ready for sea. Ring up <b>Slow</b> or more at the <b>Helm</b> to cast off.' : me.deck ? (me.box ? 'Carry it over the gangway to the <b>round hatch</b> behind the sail.' : H0.need ? 'Work the <b>crane</b> on the quay to lower the torpedoes, or carry a <b>crate</b> aboard.' : 'Carry a <b>crate</b> from the pallet aboard, or wait for the dock hands.') : `In harbour: ${HB.FULL - H0.need} of ${HB.FULL} torpedoes aboard${H0.boxes.length ? `, ${H0.boxes.length} crates to load` : ''}. Climb the ladder to the bridge and down on <b>deck</b> to lend a hand, or sail now.`;
  if (H0 && H0.k !== 'sea') return H0.k === 'in' ? 'The tugs have our lines. They bring us in.' : 'The tugs pull us clear of the quay.';
  if (s.train) { const q = TRAINING[s.train.i]; return q.text.replace('{h}', String(Math.round(s.train.h * 180 / Math.PI) % 360).padStart(3, '0') + '°'); }
  if (s.etorps?.length) return s.sub.cm ? 'Torpedo coming at us! Press <b>X</b> at any console to launch a countermeasure, then turn hard and change depth.' : 'Torpedo coming at us! Turn hard, flank speed, change depth.';
  const b = s.sub, merch = s.contacts.filter((c) => c.type !== 'destroyer'), dist = merch.length ? Math.min(...merch.map((c) => Math.hypot(c.x - b.x, c.z - b.z))) : 1e9, has = (st) => s.players.some((p) => p.st === st);
  if (s.hazards.length > 1 || b.water.some((w) => w > 0.25)) return 'The boat is in trouble. Hold <b>E</b> on leaks and fires, and shut doors to hold the water back.' + (b.depth > 3 ? ' Water can only be pumped out near the surface.' : ' Start the drain pump at <b>Ballast</b>.');
  if (b.water.some((w) => w > 0.03) && !(s.hunted > 0)) return b.depth > 3 ? 'There is water in the boat. Surface at <b>Ballast</b> so the pumps can push it out.' : b.pump ? 'Pumping the water out. Somebody on the <b>bilge pump</b> in the engine room makes it faster.' : 'On the surface: press F at <b>Ballast</b> to pump the water out.';
  if (b.oxygen < 22 || b.battery < 15) return b.battery < 15 ? 'The reactor is too hot. Slow down at the <b>Helm</b> and let it cool.' : 'The air is foul. Put out fires, or surface at <b>Ballast</b> to let fresh air in.';
  if (s.hunted > 0) return b.depth < 35 ? 'Dive! Set 40 m or 80 m at <b>Ballast</b>, then slow down or go silent at the <b>Helm</b>.' : 'Stay deep, turn away and run slow or silent until they lose us.';
  if (H0 && (H0.home || H0.call)) return (H0.home ? 'The last patrol is done. ' : 'Low on stores. ') + (N > 400 ? `Steer for the <b>harbour</b> on the Nav chart, ${Math.round(N / 10) * 10} m away.` : b.depth > 1.5 ? 'Close to the harbour. Surface at <b>Ballast</b>.' : N > HB.TUG_RANGE ? `Steer for the anchor mark off the quay, ${Math.round(N / 10) * 10} m away.` : 'Slow down. The tugs take us from here.');
  if (s.killed >= s.goal) return 'All done. Hold on while the next orders come in.';
  const M = MISSIONS[s.patrol]?.k;
  if (M === 'rescue' && s.rafts.length) {
    const q = [...s.rafts].sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z))[0], d = Math.hypot(q.x - b.x, q.z - b.z);
    return q.fast ? 'Too fast to pick anybody up. Slow down at the <b>Helm</b>.' : q.k > 0 ? `Taking survivors aboard: ${Math.round(q.k * 100)}%. Hold still.` : d > 150 ? `Steer for the life rafts on the <b>Nav chart</b>. The nearest is ${Math.round(d / 10) * 10} m away. Stay out of sight of the destroyer.` : b.depth > 2 ? 'Close to a raft. Surface at <b>Ballast</b> when the destroyer is far off.' : 'Stop the boat within 45 m of the raft.';
  }
  if (M === 'photo') return s.killed ? 'One picture done. Sail around to <b>another side</b> of the ship and click on it again in the <b>Periscope</b>.' : dist > 380 ? 'Creep up to the big ship on the <b>Nav chart</b>, slow and at periscope depth. Do not sink it. Pictures need 380 m or less' + (merch.length ? `, now ${Math.round(dist / 10) * 10} m.` : '.') : 'Close enough. Raise the <b>Periscope</b>, put the cross on the big ship and click.';
  if (M === 'hunter' && !merch.length) return 'She hides under water, so the periscope is no use. Go slow and listen at <b>Sonar</b>. A ping finds her at once, but tells her where we are.';
  if (!b.tubes.some(Boolean) && !(b.missiles && merch.length)) return b.reserve ? 'All tubes are empty. The engineer is loading. Go to the <b>torpedo room</b> and work the other side.' : 'No torpedoes left. Find the green supply marks on the <b>Nav chart</b> and surface beside one.';
  if (s.missiles?.length) return 'Missile in the air. Expect company: they can see where it came from.'; if (s.torps.length) return 'Torpedo running. Wait for it…';
  if (!merch.length) return b.depth > 14 || !(has('periscope') || has('lookout')) ? 'Steer for the convoy circled in red on the <b>Nav chart</b>. Use <b>Sonar</b>, the <b>Periscope</b> or the binoculars up on the bridge to find the ships.' : 'Sweep the horizon and click a ship to mark it.';
  if (dist > 650) return `The nearest target is ${Math.round(dist / 10) * 10} m away. Close to 600 m for a torpedo` + (b.missiles ? ', or press Q at <b>Weapons</b> to spend a missile.' : '.');
  if (b.depth > G.FIRE_LIMIT) return 'Too deep to fire. Come up to periscope depth at <b>Ballast</b>.';
  return 'In range. Pick the target at <b>Weapons</b> and press Space to fire.';
}
function hud(s) {
  const b = s.sub; const M = MISSIONS[s.patrol]; setText($('g-title'), s.train ? 'Training' : `Patrol ${s.patrol} of ${G.PATROLS}: ${M?.name}`); setText($('g-task'), s.train ? `Step ${s.train.i + 1} of ${TRAINING.length}` : s.killed >= s.goal && s.hunted > 0 ? 'Shake off the destroyers' : `${M?.task}: ${s.killed} of ${s.goal}`); const t = s.phase === 'play' ? tip(s) : ''; if ($('g-tip').dataset.t !== t) { $('g-tip').innerHTML = t; $('g-tip').dataset.t = t; }
  for (const k of ['hull', 'oxygen', 'battery']) { const e = $('b-' + k), v = b[k]; e.querySelector('u').style.width = v + '%'; setText(e.querySelector('span'), String(Math.ceil(v))); e.classList.toggle('low', v < 25); }
  const n = `<small>Depth</small>${Math.round(b.depth)} m &nbsp; <small>Speed</small>${Math.abs(b.speed * 1.94).toFixed(0)} kn`; if ($('b-nums').dataset.t !== n) { $('b-nums').innerHTML = n; $('b-nums').dataset.t = n; }
  const key = s.players.map((p) => [p.id, p.name, p.st, p.top, p.deck && (p.x > 6.3 ? 2 : 1), p.ai, p.ai && p.work ? 1 : 0, p.down > 0, p.top || G.roomAt(p.z)].join()).join('|') + code;
  if (key !== crewHtml) { crewHtml = key; const c = $('crew'); c.replaceChildren(...s.players.map((p) => { const d = document.createElement('div'), e = document.createElement('em'), i = document.createElement('i'); d.dataset.id = p.id; d.className = p.ai ? 'auto' : 'real'; d.title = p.ai ? 'Worked by the computer' : 'Player'; e.textContent = p.down > 0 ? 'Passed out' : p.st ? STATIONS[p.st].name : p.ai && p.work ? (p.work === 'pump' ? 'Pumping' : p.work.startsWith('tube') ? 'Loading' : 'Repairing') : p.deck ? (p.x > 6.3 ? 'On the quay' : 'On deck') : p.top ? 'On the bridge' : G.ROOMS[G.roomAt(p.z)].name; i.style.background = CREW[p.color % 6]; d.append(e, p.name, i); return d; })); const q = document.createElement('div'); q.className = 'code'; q.innerHTML = `Boat code <b>${code}</b>`; c.append(q); }
  $('battle').classList.toggle('on', s.sub.battle); setText($('alarm'), s.etorps?.length ? 'Torpedo coming at us' : 'Destroyer hunting us'); $('alarm').classList.toggle('on', (s.hunted > 0 || s.etorps?.length > 0) && s.phase === 'play');
  const over = s.phase !== 'play'; if (over !== ended) { ended = over; $('end').hidden = !over; if (over) { document.exitPointerLock?.(); const won = s.phase === 'won'; $('e-title').textContent = won ? 'Home in triumph' : 'Lost with all hands'; $('e-why').textContent = won ? 'Six patrols done and everybody is home.' : s.reason + '.'; $('e-stats').innerHTML = [['Patrol reached', s.patrol], ['Ships sunk', s.sunk], ['Tonnage', s.tons.toLocaleString('en-US')], ['Torpedoes fired', s.stats.fired], ['Torpedo hits', s.stats.hits], ['Repairs', s.stats.repairs]].map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join(''); } }
}

// ---------- input ----------
const canvas = $('view'), locked = () => document.pointerLockElement === canvas; let drag = false;
const playing = () => myId && !ended && $('help').hidden && $('chat').hidden;
canvas.addEventListener('mousedown', (e) => { if (!myId) return; sound.start(); drag = true; if (!locked()) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* drag to look still works */ } if (!me.st) return; } if (playing() && e.button === 0) click(); });
addEventListener('mouseup', () => { drag = false; });
addEventListener('mousemove', (e) => { if (playing() && (locked() || drag)) look(clamp(e.movementX, -150, 150), clamp(e.movementY, -150, 150)); });
function look(dx, dy) {
  const k = 0.0022;
  if (glass(me.st)) { const q = k / ui.scopeZoom; ui.sYaw = wrap(ui.sYaw + dx * q); ui.sPitch = clamp(ui.sPitch - dy * q, me.st === 'lookout' ? -0.6 : -1.15, 0.6); }
  else if (me.st === 'nav') { ui.cur[0] = clamp(ui.cur[0] + dx * 1.3, 0, 1024); ui.cur[1] = clamp(ui.cur[1] + dy * 1.3, 0, 768); } else if (ui.ext) { ui.eYaw -= dx * k; ui.ePitch = clamp(ui.ePitch + dy * k, -0.35, 1.2); } else if (me.st === 'sonar') sonarNudge = clamp(sonarNudge + dx * 0.02, -1, 1); else if (!me.st) { me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k, -1.5, 1.5); }
}
let sonarNudge = 0;
function click() {
  if (glass(me.st)) send({ t: 'act', a: 'mark', b: snap.sub.h + ui.sYaw, tol: 0.03 / ui.scopeZoom + 0.006 });
  else if (me.st === 'nav' && snap) { send({ t: 'act', a: 'way', x: snap.sub.x + (ui.cur[0] - 512) / ui.zoom, z: snap.sub.z + (ui.cur[1] - 384) / ui.zoom }); sound.blip(); }
}
addEventListener('wheel', (e) => { if (!playing()) return; const k = Math.exp(-Math.sign(e.deltaY) * 0.16); if (glass(me.st)) ui.scopeZoom = clamp(ui.scopeZoom * k, me.st === 'lookout' ? 2 : 1, me.st === 'lookout' ? 7 : 9); if (me.st === 'nav') ui.zoom = clamp(ui.zoom * k, 0.16, 1.8); });
function toggleHelp() { const h = $('help'); h.hidden = !h.hidden; keys.clear(); if (!h.hidden) { document.exitPointerLock?.(); voicePage(); } else canvas.requestPointerLock()?.catch?.(() => {}); }
addEventListener('keydown', (e) => {
  if (!myId) return; const c = e.code;
  if (!$('chat').hidden) { if (c === 'Enter') { if ($('chat').value.trim()) send({ t: 'chat', text: $('chat').value }); closeChat(); } if (c === 'Escape') closeChat(); return; }
  if (c === 'KeyV' && !e.ctrlKey && !e.metaKey) { if (!e.repeat) voice.key(true); return; }
  if (c === 'Tab') { e.preventDefault(); if (!e.repeat) toggleHelp(); return; }
  if (!$('orders').hidden) { const k = ORDERS[+c.slice(-1) - 1]?.[0]; if (/^Digit[1-9]$/.test(c) && k) { send({ t: 'order', k }); $('orders').hidden = true; } if (c === 'Escape' || (c === 'KeyO' && !e.repeat)) $('orders').hidden = true; if (/^Digit|^Escape$|^KeyO$/.test(c)) return; } else if (c === 'KeyO' && !e.repeat && !ended && $('help').hidden) { orderSheet(); return; } if (ended) { if (c === 'KeyR') restart(); return; } if (!$('help').hidden) { if (c === 'Escape') toggleHelp(); return; }
  if ((c === 'Enter' || c === 'KeyT') && !e.ctrlKey) { e.preventDefault(); keys.clear(); voice.key(false); document.body.classList.add('typing'); $('chat').hidden = $('log').hidden = false; $('log').scrollTop = 1e6; $('chat').focus(); return; } if (c === 'KeyB' && !e.repeat && !ended && $('help').hidden) { send({ t: 'battle' }); return; } if (c === 'KeyM' && !e.repeat) { sound.mute(!sound.muted); feed(sound.muted ? 'Sound off' : 'Sound on'); return; } if (c === 'KeyN' && !e.repeat) { sound.voices = !sound.voices; feed(sound.voices ? 'Crew voices on' : 'Crew voices off'); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault(); if (e.ctrlKey || e.metaKey) return; if (e.repeat) return; keys.add(c); press(c);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyV') voice.key(false); }); addEventListener('blur', () => { keys.clear(); voice.key(false); });
function closeChat() { $('chat').value = ''; $('chat').hidden = $('log').hidden = true; $('chat').blur(); document.body.classList.remove('typing'); } function restart() { send({ t: 'restart' }); } $('again').onclick = restart;
function press(c) {
  const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[c], act = (a, o) => send({ t: 'act', a, ...o });
  if (me.st) {
    if (c === 'KeyE') { send({ t: 'leave' }); return; }
    if (me.st === 'helm') { if (c === 'KeyR') act('up'); if (c === 'KeyF') act('down'); if (c === 'KeyZ') act('silent'); }
    if ((me.st === 'helm' || me.st === 'ballast') && c === 'KeyC') ui.ext = !ui.ext; if (c === 'KeyX' && SEATED.has(me.st)) act('decoy');
    if (me.st === 'ballast') { if (n !== undefined) act('preset', { v: n }); if (c === 'Space') act('blow'); if (c === 'KeyF') act('pump'); }
    if (me.st === 'sonar' && c === 'Space') act('ping');
    if (me.st === 'weapons' && snap) { if (n !== undefined) { ui.tube = n; sound.blip(); } const l = targets(); if ((c === 'KeyA' || c === 'KeyD') && l.length) { const i = l.findIndex((q) => q.id === ui.target); ui.target = l[(i + (c === 'KeyD' ? 1 : -1) + l.length) % l.length].id; ui.off = 0; sound.blip(); } if (c === 'KeyW') ui.off = clamp(ui.off - 0.0175, -0.5, 0.5); if (c === 'KeyS') ui.off = clamp(ui.off + 0.0175, -0.5, 0.5); if (c === 'KeyQ') act('missile', { target: ui.target }); if (c === 'KeyF') act('ready', { tube: ui.tube }); if (c === 'Space') act('fire', { tube: ui.tube, target: ui.target, off: ui.off }); }   // the tube you picked stays picked
    return;
  }
  if (me.seat && /^(Key[WASD]|Arrow\w+|Space)$|^KeyE$/.test(c)) { if (c === 'KeyE' && focus && !focus.busy) focus.go(); else send({ t: 'leave' }); return; }
  if (c === 'KeyE' && focus && !focus.hold) focus.go(); if (c === 'Space' && me.y <= floorY() + 0.01) me.vy = 3.1;
}
const targets = () => [...snap.contacts].sort((a, b) => (a.type === 'destroyer') - (b.type === 'destroyer') || (b.type === 'hunter') - (a.type === 'hunter') || Math.hypot(a.x - snap.sub.x, a.z - snap.sub.z) - Math.hypot(b.x - snap.sub.x, b.z - snap.sub.z));
const floorY = () => (me.deck ? HB.footing(me.x, me.z, snap?.port?.k === 'moored', snap?.port?.hatch ?? 0, 0) ?? 0 : me.top ? G.BRIDGE_Y : 0);
/** A crate in your hands, out on deck. */
let held = null; function holdBox(k) { me.box = k; held?.removeFromParent(); held = null; if (!k) return; held = buildStore(k); held.position.set(0, -0.98, -0.95); held.rotation.x = 0.2; held.traverse((m) => { m.castShadow = false; }); wcam.add(held); }

// ---------- what can I use? ----------
let focus = null, working = null, reach = 0; const _v = new THREE.Vector3(), _d = new THREE.Vector3();
function findFocus() {
  const s = snap, out = [], add = (p, label, o) => out.push({ p, label, ...o });
  if (me.seat) { const st = STATIONS[me.seat]; if (st) add({ x: st.look[0], y: st.look[1] + 0.1, z: st.look[2] }, `Use ${st.name}`, { go: () => send({ t: 'use', s: me.seat }) }); }
  else if (me.deck) {
    const P = s.port, in2 = P?.k === 'moored', dock = (a) => () => send({ t: 'dock', a }); add({ x: 1.15, y: me.y + 1.5, z: HB.SIDE.z }, 'Climb up to the bridge', { go: () => send({ t: 'climb', to: 'bridge' }), r: 1.7 }); add({ x: HB.HATCH.x0 - 0.1, y: G.DECK_Y + 0.2, z: HB.HATCH.z }, P?.open ? 'Shut the loading hatch' : 'Open the loading hatch', { go: dock('hatch'), busy: !in2, r: 2.6 });
    if (in2) { if (P.open && P.hatch > 0.9) add({ x: 0, y: G.DECK_Y - 0.5, z: HB.HATCH.z1 - 0.2 }, 'Climb down to the torpedo room', { go: () => send({ t: 'climb', to: 'hatch' }), r: 1.9, pri: 0.1 }); if (P.need || P.crane) add(HB.LEVERS, 'Work the crane', { hold: 'crane', prog: P.crane, tool: null, r: 2.1 }); if (!me.box && P.boxes.length) add(HB.STACK, `Pick up: ${HB.STORES[P.boxes.at(-1)].toLowerCase()}`, { go: dock('grab'), r: 3 }); if (me.box) add({ x: HB.HOLD.x, y: HB.HOLD.y, z: HB.HOLD.z }, `Lower it below: ${HB.STORES[me.box].toLowerCase()}`, { go: dock('stow'), r: 2, pri: 0.3 }); }
  } else if (me.top) { add({ x: 0.5, y: G.BRIDGE_Y + 0.5, z: HB.SIDE.z + 0.1 }, 'Climb down to the deck', { go: () => send({ t: 'climb', to: 'deck' }), r: 1.6 }); add({ x: 0, y: G.BRIDGE_Y + 0.35, z: G.BRIDGE.z1 - 0.1 }, 'Go below', { go: () => send({ t: 'climb' }), r: 2.6 }); const u = s.players.find((p) => p.st === 'lookout'); add(STATIONS.lookout, u ? `${u.name} has the binoculars` : 'Use the binoculars', { go: () => send({ t: 'use', s: 'lookout' }), busy: !!u, r: 2 }); }
  else {
    for (const h of s.hazards) add(h.type === 'fire' ? { x: h.x, y: 0.5, z: h.z } : h, h.type === 'leak' ? 'Seal the leak' : h.type === 'fire' ? 'Put out the fire' : `Repair the ${h.name.toLowerCase()}`, { hold: String(h.id), prog: h.fix, tool: h.type === 'fire' ? 'ext' : 'wrench', r: 2.4, pri: 0.35 });
    TUBES.forEach((t, i) => { const [step, k, run] = s.sub.tb[i], L = G.LOAD_STEPS[step]; if (L) add(t, `Tube ${i + 1}, ${t.x < 0 ? 'left' : 'right'}: ${run ? 'the machine is working' : L.name.toLowerCase().replace(': t', ', t').replace(': r', ', r')}`, { hold: 'tube' + i, prog: k, r: 2.5, pri: 0.2, busy: !!run }); }); for (const [k, st] of Object.entries(STATIONS)) if (!st.top) { const u = s.players.find((p) => p.st === k); add({ x: st.look[0], y: st.look[1] + 0.1, z: st.look[2] }, u && !u.ai ? `${u.name} is at the ${st.name.toLowerCase()}` : u ? `Take over ${st.name} from ${u.name}` : `Use ${st.name}`, { go: () => send({ t: 'use', s: k }), busy: !!u && !u.ai, r: 2 }); }
    for (const [k, q] of Object.entries(G.SEATS)) { const u = s.players.find((p) => p.seat === k || p.st === k); if (!u || u.seat) add({ x: q.x, y: 0.55, z: q.z }, u ? `${u.name} is sitting here` : 'Sit down', { go: () => send({ t: 'sit', s: k }), busy: !!u, r: 1.7, pri: -0.04 }); }
    DOORS.forEach((z, i) => add({ x: s.sub.doors[i] ? -0.62 : 0, y: 1.1, z }, s.sub.doors[i] ? 'Shut the door' : 'Open the door', { go: () => send({ t: 'door', i }), r: 1.9, pri: -0.1 }));
    add(SPOTS.alarm, s.sub.battle ? 'Secure from battle stations' : 'Sound battle stations', { go: () => send({ t: 'battle' }), r: 2, pri: 0.05 });
    if (s.port?.k === 'moored' && s.port.open && s.port.hatch > 0.9) add({ x: 0.6, y: 1.6, z: -12.5 }, 'Climb out on deck', { go: () => send({ t: 'climb', to: 'hatch' }), r: 1.5 });
    add(SPOTS.coffee, 'Drink coffee (faster work)', { go: () => send({ t: 'coffee' }) }); add(SPOTS.pump, s.sub.depth > G.PERISCOPE_LIMIT ? 'Too deep to pump: surface first' : 'Help the bilge pump', { hold: s.sub.depth > G.PERISCOPE_LIMIT ? null : 'pump', go: () => {}, busy: s.sub.depth > G.PERISCOPE_LIMIT, tool: null, prog: -1 }); add(SPOTS.ladderIn, s.sub.depth > 1.2 ? 'Hatch locked: surface first' : 'Climb to the bridge', { go: () => send({ t: 'climb' }), busy: s.sub.depth > 1.2 });
  }
  const ey = me.y + me.eye; _d.set(0, 0, -1).applyEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')); let best = null, bs = -1;
  for (const o of out) { _v.set(o.p.x - me.x, o.p.y - ey, o.p.z - me.z); const d = _v.length(); if (Math.hypot(_v.x, _v.z) > (o.r ?? 2)) continue; if (!me.top && G.roomAt(me.z) !== G.roomAt(o.p.z) && Math.abs(o.p.z - me.z) > 0.9) continue; const a = _v.normalize().dot(_d), near = d < 0.9 ? 0.25 : 0, sc = a + near + (o.pri ?? 0) - d * 0.06; if (a + near < 0.8) continue; if (sc > bs) { bs = sc; best = o; } }
  return best;
}

// ---------- interpolation ----------
const mixAngle = (a, b, k) => a + wrap(b - a) * k;
function sample() {
  const t = performance.now() / 1000 + offset - 0.11; let i = buf.length - 1; while (i > 0 && buf[i - 1].time > t) i--; const b = buf[i], a = buf[Math.max(0, i - 1)], k = a === b ? 1 : clamp((t - a.time) / (b.time - a.time), 0, 1.15);
  const mix = (A, B, f) => { const r = { ...B }; for (const q of f) r[q] = lerp(A[q], B[q], k); return r; }, list = (n, f, ang) => b[n].map((B) => { const A = a[n].find((q) => q.id === B.id); if (!A) return B; const r = mix(A, B, f); if (ang) r[ang] = mixAngle(A[ang], B[ang], k); return r; });
  const s = mix(a.sub, b.sub, ['x', 'y', 'z', 'pitch', 'roll', 'speed', 'depth', 'scope']); s.h = mixAngle(a.sub.h, b.sub.h, k);
  return { ...b, time: lerp(a.time, b.time, k), sub: s, ships: list('ships', ['x', 'z', 'sink'], 'h'), torps: list('torps', ['x', 'y', 'z'], 'h'), etorps: list('etorps', ['x', 'y', 'z'], 'h'), decoys: list('decoys', ['x', 'y', 'z']), charges: list('charges', ['x', 'y', 'z']), shells: list('shells', ['x', 'y', 'z']), missiles: b.missiles ? list('missiles', ['x', 'y', 'z', 'p'], 'h') : [], players: b.players.map((B) => { const A = a.players.find((q) => q.id === B.id); if (!A || A.top !== B.top || A.deck !== B.deck || Math.abs(A.z - B.z) > 3) return B; const r = mix(A, B, ['x', 'y', 'z', 'pitch']); r.yaw = mixAngle(A.yaw, B.yaw, k); return r; }) };
}
function sync(map, list, make, upd, scene = world) { const live = new Set(); for (const o of list) { live.add(o.id); let m = map.get(o.id); if (!m) { m = make(o); map.set(o.id, m); scene.add(m.group || m); } upd(m, o); } for (const [id, m] of map) if (id !== 'me' && !live.has(id)) { (m.group || m).removeFromParent(); map.delete(id); } }

// ---------- frame ----------
let last = performance.now(), sendT = 0, voiceT = 0, lastKeys = '', scrT = 0, emit = 0, slow = 0, menuT = 0, camS = { p: new THREE.Vector3(), q: new THREE.Quaternion(), on: 0 }; const M = new THREE.Matrix4(), O = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
function walk(dt) {
  let fx2 = 0, fz = 0; if (playing() && !me.st && !me.seat && !(me.down > 0)) { if (keys.has('KeyW') || keys.has('ArrowUp')) fz--; if (keys.has('KeyS') || keys.has('ArrowDown')) fz++; if (keys.has('KeyA') || keys.has('ArrowLeft')) fx2--; if (keys.has('KeyD') || keys.has('ArrowRight')) fx2++; }
  const l = Math.hypot(fx2, fz) || 1, wet = me.top ? 0 : snap.sub.water[G.roomAt(me.z)], sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.6 : 3) * (me.boost ? 1.2 : 1) * (1 - clamp(wet, 0, 0.8) * 0.6) * (focus && working ? 0.3 : 1), c = Math.cos(me.yaw), s = Math.sin(me.yaw), mx = (fx2 * c + fz * s) / l, mz = (-fx2 * s + fz * c) / l;
  me.mv += ((fx2 || fz ? sp / 3 : 0) - me.mv) * Math.min(1, dt * 12); const nx = me.x + mx * sp * dt * (fx2 || fz ? 1 : 0), nz = me.z + mz * sp * dt * (fx2 || fz ? 1 : 0);
  if (me.seat) return;
  if (me.top) { const [x, z, y] = me.deck ? HB.collideDeck(nx, nz, me.x, me.z, snap.port?.k === 'moored', snap.port?.hatch ?? 0) : G.collideTop(nx, nz); me.x = x; me.z = z; me.vy -= 9 * dt; me.y = Math.max(y, me.y + me.vy * dt); if (me.y <= y) me.vy = 0; } else { [me.x, me.z] = G.collideInside(nx, nz, snap.sub.doors); me.vy -= 9 * dt; me.y = clamp(me.y + me.vy * dt, 0, 0.5); if (me.y <= 0) me.vy = 0; }
  me.step += me.mv * dt * 2.1; if (me.step > 1 && me.y <= floorY() + 0.02) { me.step = 0; sound.step(wet > 0.03); }
}
function frame() {
  requestAnimationFrame(frame); const now = performance.now(), most = document.hasFocus() ? limit : Math.min(limit || 30, 30); if (most) { if (now < nextAt - 2) return; nextAt = Math.max(nextAt + 1000 / most, now - 4); } const raw = (now - last) / 1000, dt = Math.min(0.06, raw); last = now;
  if (!document.hidden && raw < 0.5) { slow = slow * 0.98 + Math.min(raw, 0.06) * 0.02; if (!playing()) settled = now; if (slow > Math.max(0.026, 1.5 / (most || 60)) && quality > 0.56 && now > settled + 9000) { quality *= 0.85; slow = 0.016; resize(); } }
  if (!myId || !buf.length) return menuFrame(dt);
  snap = sample(); const s = snap, b = s.sub, t = s.time; walk(dt); me.eye += ((me.seat ? G.SIT_EYE : EYE) - me.eye) * Math.min(1, dt * 8); me.slide = me.slide.map((v) => v * Math.exp(-dt * 8)); if (me.turn) { me.yaw += wrap(me.turn.to - me.yaw) * Math.min(1, dt * 8); me.pitch += (-0.06 - me.pitch) * Math.min(1, dt * 8); if ((me.turn.t -= dt) < 0) me.turn = null; }
  voiceT -= dt; if (voiceT <= 0) { voiceT = 0.1; voice.update(); talkSigns(); }
  focus = playing() && !me.st && !(me.down > 0) ? findFocus() : null; const w = focus?.hold && keys.has('KeyE') ? focus.hold : null; if (w !== working) { working = w; send({ t: 'work', k: w }); }
  const pr = $('prompt'); pr.classList.toggle('on', !!focus); if (focus) { setText(pr.querySelector('span'), (focus.hold ? 'Hold: ' : '') + focus.label); pr.querySelector('kbd').style.display = focus.busy ? 'none' : ''; pr.classList.toggle('hold', !!focus.hold && focus.prog > 0.01); pr.querySelector('u').style.width = focus.prog * 100 + '%'; }
  // stations: held keys and solution
  const H = (a, c) => (keys.has(a) ? 1 : 0) - (keys.has(c) ? 1 : 0); let kx = 0, ky = 0; if (me.st === 'helm' || me.st === 'sonar') kx = H('KeyD', 'KeyA'); if (me.st === 'ballast' || me.st === 'periscope') ky = H('KeyW', 'KeyS'); if (me.st === 'helm') ky = H('KeyS', 'KeyW'); if (me.st === 'sonar' && !kx) { kx = Math.round(clamp(sonarNudge, -1, 1) * 10) / 10; sonarNudge *= Math.exp(-dt * 8); } const ks = me.st ? `${kx},${ky}` : ''; if (ks !== lastKeys) { lastKeys = ks; if (me.st) send({ t: 'keys', x: kx, y: ky }); }
  const wl = targets(); if (!wl.some((c) => c.id === ui.target)) ui.target = wl[0]?.id ?? 0; const tg = wl.find((c) => c.id === ui.target); ui.sol = tg ? solve(b, tg) : null;
  sendT -= dt; if (sendT <= 0) { sendT = 1 / 16; send({ t: 'move', x: me.x, y: me.y, z: me.z, yaw: glass(me.st) ? -ui.sYaw : me.yaw, pitch: glass(me.st) ? ui.sPitch : me.pitch, mv: me.st ? 0 : Math.round(me.mv * 10) / 10 }); }

  // the boat
  sub.group.position.set(b.x, b.y, b.z); sub.group.rotation.set(b.pitch, -b.h, b.roll); sub.screws.forEach((m, i) => { m.rotation.z += dt * b.speed * (i ? 2 : -2); }); sub.scope.position.y = sub.scopeY + b.scope * G.MAST; fittings(s, dt);
  sub.group.updateMatrixWorld();

  // camera, in boat space first
  const scope = me.st === 'periscope' && b.scope > 0.004, binoc = me.st === 'lookout', ext = ui.ext && (me.st === 'helm' || me.st === 'ballast'), outside = me.top || scope || ext;
  const P = camS, tp = new THREE.Vector3(), tq = new THREE.Quaternion();
  if (binoc) { tp.set(...STATIONS.lookout.seat); tq.setFromEuler(e1.set(ui.sPitch, -ui.sYaw, 0)); } else if (me.st) { const st = STATIONS[me.st]; tp.set(...st.seat); M.lookAt(tp, _v.set(...st.look), _d.set(0, 1, 0)); tq.setFromRotationMatrix(M); } else { const bobY = Math.sin(me.step * Math.PI * 2) * 0.022 * me.mv; tp.set(me.x + me.slide[0], me.y + me.eye + bobY - (me.down > 0 ? 1.25 : 0), me.z + me.slide[1]); tq.setFromEuler(e1.set(me.pitch, me.yaw, me.down > 0 ? 1.1 : 0)); }
  const goal = me.st && !binoc ? 1 : 0; P.on += (goal - P.on) * Math.min(1, dt * 9); if (goal || P.on > 0.03) { const k = Math.min(1, dt * 11); P.p.lerp(tp, k); P.q.slerp(tq, k); } else { P.p.copy(tp); P.q.copy(tq); }
  shake = Math.max(0, shake - dt * 0.9); const sh = shake * shake * 0.09, R = () => (Math.random() - 0.5) * 2 * sh; icam.position.copy(P.p).add(_v.set(R(), R(), R())); icam.quaternion.copy(P.q); if (!outside) icam.quaternion.multiply(q1.setFromEuler(e1.set(R() * 0.5, 0, -b.roll * 0.4 * Math.cos(me.yaw) + R() * 0.7))); icam.fov = me.st ? 56 : 70; icam.updateProjectionMatrix();
  // then into the world
  M.compose(icam.position, icam.quaternion, one); O.makeTranslation(0, FLOOR_Y + (outside ? 0 : 0.7 * clamp(1 - b.depth / 4, 0, 1)), 0); M.premultiply(O).premultiply(me.deck && me.x > 6.3 ? harbour.group.matrixWorld : sub.group.matrixWorld); if (me.deck && me.x > 6.3) { M.compose(icam.position, icam.quaternion, one).premultiply(harbour.group.matrixWorld); } M.decompose(wcam.position, wcam.quaternion, _v); let fov = icam.fov; const f = G.fwd(b.h);
  if (scope) { wcam.position.set(0, sub.scope.position.y + 0.37, -1.05); wcam.position.applyMatrix4(sub.group.matrixWorld); wcam.quaternion.setFromEuler(e1.set(ui.sPitch, -(b.h + ui.sYaw), 0)); fov = 52 / ui.scopeZoom; } if (binoc) fov = 52 / ui.scopeZoom;
  const mx = b.x - f.x * G.HULL.mid, mz = b.z - f.z * G.HULL.mid; if (ext) { const a = -b.h + ui.eYaw, dk = clamp((b.depth - 2.5) / 6, 0, 1), dive = dk * dk * (3 - 2 * dk), d = lerp(70, 52, dive), y = Math.sin(ui.ePitch) * d; wcam.position.set(mx + Math.sin(a) * Math.cos(ui.ePitch) * d, b.y + 3 + y, mz + Math.cos(a) * Math.cos(ui.ePitch) * d); const sea = env.height(wcam.position.x, wcam.position.z, t); wcam.position.y = lerp(Math.max(wcam.position.y, sea + 1.5), Math.min(wcam.position.y, sea - 1), dive); wcam.position.y = Math.max(wcam.position.y, G.groundHeight(wcam.position.x, wcam.position.z) + 2); wcam.lookAt(mx, b.y + 2.5, mz); }
  if (Math.abs(wcam.fov - fov) > 0.01) wcam.fov = fov; wcam.updateProjectionMatrix(); const under = outside ? wcam.position.y < env.height(wcam.position.x, wcam.position.z, t) : b.depth > 2; iPass.enabled = !(wPass.enabled = outside); sub.group.visible = outside; sub.scope.visible = !scope;

  // crew
  const others = s.players.filter((p) => p.id !== myId); sync(crew, others, (p) => buildCrew(p.name, p.color), (c, p) => { const par = p.deck && p.x > 6.3 ? harbour.group : p.top ? deck : inside; if ((p.box || 0) !== (c.box || 0)) { c.load?.removeFromParent(); c.load = null; c.box = p.box; if (p.box) { c.load = buildStore(p.box); c.load.position.set(0, 0.86, -0.5); c.group.add(c.load); } } if (c.group.parent !== par) par.add(c.group); const st = p.st && STATIONS[p.st]; let yaw = p.yaw; if (p.st === 'lookout') c.group.position.set(st.seat[0], G.BRIDGE_Y, st.seat[2]); else if (st && p.st === 'periscope') { c.group.position.set(Math.sin(p.yaw) * 0.55, 0, -2.4 + Math.cos(p.yaw) * 0.55); } else if (p.seat) { const q = G.SEATS[p.seat]; c.group.position.set(q.x, -(q.low || 0), q.z); yaw = q.yaw; } else if (st) { c.group.position.set(st.seat[0], 0, st.seat[2]); yaw = Math.atan2(-(st.look[0] - st.seat[0]), -(st.look[2] - st.seat[2])); } else c.group.position.set(p.x, p.y, p.z); c.group.rotation.y = yaw; animateCrew(c, dt, { crank: p.st === 'ballast' ? room.crank : null, mv: p.mv, station: !!st, sit: SEATED.has(p.st) || !!p.seat, rest: !!p.seat, turn: p.seat ? clamp(wrap(p.yaw - yaw), -1.1, 1.1) : 0, work: !!p.work, carry: !!p.box, box: true, down: p.down > 0, pitch: p.pitch }); speaking(c, voice.talking(p.id), voice.friends.get(p.id)?.level, dt); }, inside);
  harbour.update(dt, t, s.port, s, wcam.position, env, sub, outside);
  // ships and everything in the water
  emit += dt; const puff = emit > 0.11; if (puff) emit = 0;
  sync(ships, s.ships, (o) => (o.type === 'hunter' ? buildHunter() : buildShip(o.type, o.id)), (m, o) => { const T = SHIP_TYPES[o.type], g = G.fwd(o.h), sk = o.sink, k = sk * sk; if (o.type === 'hunter') { m.position.set(o.x, o.y - k * 60, o.z); m.rotation.order = 'YXZ'; m.rotation.set(-sk * 0.5, -o.h, sk * 0.6); if (puff && Math.hypot(o.x - b.x, o.z - b.z) < 400) fx.bubble(o.x - g.x * 40, o.y - k * 60, o.z - g.z * 40, sk ? 2.5 : 0.35); return; } m.position.set(o.x, env.height(o.x, o.z, t) * 0.3 - k * 30 - sk * 1.5, o.z); m.rotation.order = 'YXZ'; m.rotation.set(Math.sin(t * 0.7 + o.id) * 0.012 + o.trim * sk * 0.75, -o.h, Math.sin(t * 0.9 + o.id) * 0.02 + o.list * sk * 0.7); if (puff && Math.hypot(o.x - b.x, o.z - b.z) < 1300) { for (const u of m.userData.funnels) if (!sk) fx.smoke(o.x - g.z * u[0] - g.x * u[2], m.position.y + u[1], o.z + g.x * u[0] - g.z * u[2], 1.2, '#a5a5a6', 0.1); const hurt = 1 - o.hp / T.hp; if (hurt > 0.25 && sk < 0.55) { const a = (Math.random() - 0.5) * T.len * 0.5; fx.flame(o.x + g.x * a, 9 - k * 26, o.z + g.z * a, 2); fx.smoke(o.x + g.x * a, 12 - k * 26, o.z + g.z * a, 3.2, '#131314', 0.8); } if (sk > 0.2) for (let i = 0; i < 3; i++) fx.lit.add({ x: o.x + (Math.random() - 0.5) * T.len * 0.7, y: 0, z: o.z + (Math.random() - 0.5) * T.len * 0.5, vy: 2 + Math.random() * 4, g: 6, s: 1.4, grow: 2, life: 1.6, a: 0.5, c: '#f3f7f8' }); } });
  sync(torps, s.torps, buildTorpedo, (m, o) => { m.position.set(o.x, o.y, o.z); m.rotation.y = -o.h; const g = G.fwd(o.h); fx.bubble(o.x - g.x * 3.3, o.y, o.z - g.z * 3.3, 0.5); if (puff) fx.foam(o.x - g.x * 4, o.z - g.z * 4, 0.9); });
  sync(etorps, s.etorps, buildEnemyTorpedo ?? buildTorpedo, (m, o) => { m.position.set(o.x, o.y, o.z); m.rotation.y = -o.h; const g = G.fwd(o.h); fx.bubble(o.x - g.x * 2, o.y, o.z - g.z * 2, 0.5); if (puff) fx.foam(o.x - g.x * 3, o.z - g.z * 3, 0.9); });
  sync(decoys, s.decoys, (o) => (o.k ? new THREE.Group() : buildDecoy?.() ?? new THREE.Group()), (m, o) => { m.position.set(o.x, o.y, o.z); if (puff && !o.k) (fx.decoy ? fx.decoy(o.x, o.y, o.z) : fx.bubble(o.x, o.y, o.z, 1.2)); });
  sync(charges, s.charges, buildCharge, (m, o) => { m.position.set(o.x, o.y, o.z); m.rotation.x += dt * 2; if (o.y < 0 && puff) fx.bubble(o.x, o.y + 1, o.z, 0.35); }); sync(shells, s.shells, () => new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb860').multiplyScalar(5) })), (m, o) => m.position.set(o.x, o.y, o.z)); sync(crates, s.crates, buildCrate, (m, o) => { m.position.set(o.x, env.height(o.x, o.z, t), o.z); m.rotation.set(Math.sin(t + o.id) * 0.1, o.id, Math.cos(t * 0.8 + o.id) * 0.1); });
  sync(rafts, s.rafts, (o) => buildRaft(o.id), (m, o) => { m.position.set(o.x, Math.max(env.height(o.x, o.z, t), env.height(o.x + 1.3, o.z, t), env.height(o.x - 1.3, o.z, t), env.height(o.x, o.z + 1.3, t), env.height(o.x, o.z - 1.3, t)) - 0.16, o.z); m.rotation.set(Math.sin(t * 1.1 + o.id) * 0.08, G.bearingTo(o.x, o.z, b.x, b.z) * -1 + Math.PI, Math.cos(t * 0.9 + o.id) * 0.08); m.userData.men.forEach((q, i) => { animateCrew(q, dt, { mv: 0, pitch: 0 }); const a = q.arms[1 - i]; a.rotation.set(0, 0, (i ? -1 : 1) * (2.5 + Math.sin(t * 7 + i * 2 + o.id) * 0.3)); a.elbow.rotation.set(0.2, 0, 0); }); if (puff) fx.smoke(o.x + 1.4, m.position.y + 0.8, o.z, 0.55, '#e0742a', 0.35); });
  { const q = s.train && TRAINING[s.train.i], l = q?.id === 'leak' && s.hazards.find((h) => h.type === 'leak'), a = l ? [l.x * 0.92, l.y + 0.3, l.z] : q?.at; pointer.visible = !!a && !me.st && !me.top; if (pointer.visible) { pointer.position.set(a[0], a[1] + 0.08 + Math.sin(t * 4) * 0.07, a[2]); pointer.rotation.y = Math.atan2(me.x - a[0], me.z - a[2]); } }
  sync(missiles, s.missiles, buildMissile, (m, o) => { m.position.set(o.x, o.y, o.z); m.rotation.order = 'YXZ'; m.rotation.set(o.p, -o.h, 0); const air = o.y > 0, c = Math.cos(o.p), g = G.fwd(o.h), tx = o.x - g.x * 3 * c, ty = o.y - Math.sin(o.p) * 3, tz = o.z - g.z * 3 * c; m.userData.flame.visible = air; m.userData.flame.scale.z = 0.8 + Math.random() * 0.5; if (!air) return fx.bubble(tx, ty, tz, 1.4); fx.smoke(tx, ty, tz, 0.9, '#d9dad8', 0.5); fx.smoke(tx - g.x * 1.1, ty, tz - g.z * 1.1, 0.9, '#d9dad8', 0.5); });
  flareT = Math.max(0, flareT - dt * 1.6); flare.intensity = flareT * 9000;

  // sea, rooms, instruments
  const wx = Math.max(0, s.patrol - 1) % 5; env.setMood(wx, !outside); env.setHulls([{ x: b.x - f.x * 7, y: b.y, z: b.z - f.z * 7, h: b.h, len: 68, beam: 7.7, sp: b.speed, k: clamp(1.2 - b.depth / 4, b.scopeUp ? 0.05 : 0, 1), scope: b.scopeUp }, ...s.ships.filter((o) => o.type !== 'hunter').map((o) => ({ x: o.x, z: o.z, h: o.h, len: SHIP_TYPES[o.type].len, beam: SHIP_TYPES[o.type].beam, sp: o.sp, k: clamp(1 - o.sink * 1.4, 0, 1) }))]);
  env.update(dt, t, G.WEATHER[wx].amp * HB.calmAt(Math.hypot(b.x - HB.ROADS.x, b.z - HB.ROADS.z)), wcam.position, lit(s, scope || binoc, mx, mz), under, Math.max(b.depth * (under ? 1 : 0), -wcam.position.y)); fx.light(env); fx.update(dt, wcam.position); renderer.toneMappingExposure = outside ? env.exposure : 0.95; bloom.threshold = outside ? 3 : 1.6; if (!outside) { room.update(dt, s, myId, icam.position.z); ifx.lit.u.light.value.setRGB(1, 1 - room.alert * 0.7, 1 - room.alert * 0.75).multiplyScalar(0.75); } ifx.update(dt, icam.position);
  scrT += dt; if (scrT > 0.09 && !outside) { scrT = 0; const all = Object.keys(room.screens); shownBreak = (shownBreak + 1) % all.length; for (const k of me.st ? [me.st] : [all[shownBreak], all[(shownBreak + 3) % all.length]]) if (room.screens[k]) paintScreen(k, room.screens[k], s, ui); }
  const tool = working && focus ? focus.tool : null;
  if (hand.wrench) { // the jaws go to the thing being repaired and turn it
    const w = hand.wrench; reach += ((tool === 'wrench' ? 1 : 0) - reach) * Math.min(1, dt * 9); w.position.copy(w.userData.p);
    if (tool === 'wrench') { icam.updateMatrixWorld(); _v.set(focus.p.x, focus.p.y, focus.p.z); icam.worldToLocal(_v); const d = _v.length(); _v.multiplyScalar(clamp(d - 0.1, 0.5, 0.86) / d); _d.set(0.025, 0.31, 0).applyEuler(w.rotation).add(w.position); w.position.addScaledVector(_v.sub(_d), reach); }
  }
  hand.wrench && (hand.wrench.visible = tool === 'wrench', hand.ext.visible = tool === 'ext', turnHand(), hand.wrench.rotation.z = hand.wrench.userData.r.z + reach * 0.72 + Math.sin(now / 190) * 0.13, hand.wrench.rotation.y = hand.wrench.userData.r.y + Math.sin(now / 150 + 0.6) * 0.05, hands.position.set(Math.sin(me.step * 6.28) * 0.012, -Math.abs(Math.cos(me.step * 6.28)) * 0.012 * me.mv, 0), hand.foam.forEach((m, i) => { const u = (now / 420 + i / 16) % 1; m.position.set(-0.142 - u * 0.1 + Math.sin(i * 5) * u * 0.14, 0.045 + Math.cos(i * 7) * u * 0.12, -0.3 - u * 1.4); m.scale.setScalar(0.07 + u * 0.75); m.material.opacity = 0.85 * (1 - u); }));
  // overlays
  const glassOn = me.st === 'periscope' || binoc; $('scope').hidden = !glassOn; if (glassOn) drawScope(s, binoc); $('dot').className = me.st || ended ? 'off' : ''; $('lock').classList.toggle('on', playing() && !locked() && !drag && (!me.st || glass(me.st) || me.st === 'nav' || ui.ext)); $('health').style.opacity = clamp(1 - (me.hp ?? 100) / 70, 0, 1);
  let leak = 0, fire = 0; if (!me.top) for (const h of s.hazards) { const v = clamp(1 - Math.hypot(h.x - me.x, h.z - me.z) / 9, 0, 1); if (h.type === 'leak') leak = Math.max(leak, v); if (h.type === 'fire') fire = Math.max(fire, v); } let screw = 0, blade = 4; for (const o of s.ships) if (o.type === 'destroyer' && !o.sink) { const v = clamp(1 - Math.hypot(o.x - b.x, o.z - b.z) / 420, 0, 1) ** 2; if (v > screw) { screw = v; blade = o.sp; } }
  for (const q of s.etorps) { const v = clamp(1.05 - Math.hypot(q.x - b.x, q.z - b.z) / 500, 0, 1); if (v > screw) { screw = v; blade = 26; } }
  sound.update({ speed: b.speed, inside: !me.top && !ext, deep: b.depth > 3, silent: b.silent, leak, fire, z: me.z, screw: screw * (me.top ? 0.2 : 1), blade, dead: b.battery <= 0 });
  const eta = talk.update(s, dt, !me.top && !ext), E2 = $('eta'); E2.hidden = !eta; if (eta) { const n = Math.max(0, eta.t); setText(E2.firstElementChild, `${eta.air ? 'Missile' : 'Torpedo'} to ${eta.name.toLowerCase()}`); setText(E2.lastElementChild, n.toFixed(1)); E2.classList.toggle('hot', n < 5.05); }
  corners.enabled = !outside && quality > 0.7 && LOOKS[lookName].corners; composer.render(dt);
}
/** Our own hand on the ballast valve, and the sound of the air. */
let stroke = 0;
function turnHand() {
  const c = room.crank, h = hand.valve, v = room.valve.position, r = 0.1 + c.lift * 0.05, away = 1 - c.on; h.visible = me.st === 'ballast' && !ui.ext && c.on > 0.03; h.position.set(v.x + Math.cos(c.a) * r, v.y + Math.sin(c.a) * r - away * 0.3, v.z + c.lift * 0.06 + away * 0.3); h.rotation.set(0.12, -0.2, c.a * 0.8);
  if (c.stroke !== stroke) { stroke = c.stroke; const q = me.top ? 0 : clamp(1.1 - Math.hypot(v.x - me.x, v.z - me.z) / 9, 0, 1); if (!q) return; sound.noise(c.dir > 0 ? 3400 : 900, c.dir > 0 ? 1900 : 320, 0.55, 0.13 * q, c.dir > 0 ? 'bandpass' : 'lowpass'); sound.tone(270, 240, 0.16, 0.02 * q, 'triangle'); }
}
/** Masts, tube doors and the like on the outside of our own boat. */
function fittings(s, dt) {
  const b = s.sub; sub.masts?.forEach((m) => { const up = m.name === 'esm' ? b.depth < 12 && b.scope > 0.5 : m.name === 'radio' ? b.depth < 5 : b.depth < 1.5, y = up ? m.up : m.down; m.mesh.position.y += clamp(y - m.mesh.position.y, -dt * 1.6, dt * 1.6); });
  sub.doors?.forEach((d, i) => { const k = b.tb[i][3], q = (d.userData.k ??= 0) + (k - d.userData.k) * Math.min(1, dt * 8); d.userData.k = q; d.userData.open?.(q); });
}
/** Orders to the sailors worked by the computer. */
const ORDERS = [['auto', 'Carry on, decide yourself'], ['attack', 'Close in and attack'], ['scope', 'Periscope depth'], ['deep', 'Go deep and quiet'], ['surface', 'Surface'], ['way', 'Steer for the waypoint'], ['stop', 'All stop'], ['fire', 'Hold fire'], ['home', 'Head for the harbour']];
function orderSheet() { const p = snap?.plan, o = $('orders'); if (!p) return; o.replaceChildren(Object.assign(document.createElement('h3'), { textContent: 'Orders to the crew' }), ...ORDERS.filter(([k]) => k !== 'home' || snap.port).map(([k, t], i) => { const b = document.createElement('button'), n = document.createElement('kbd'); n.textContent = i + 1; b.type = 'button'; b.append(n, k === 'fire' && p.hold ? 'Weapons free' : t); if (k === p.cmd) b.className = 'now'; b.onclick = () => { send({ t: 'order', k }); o.hidden = true; }; return b; })); o.hidden = false; }
/** Shadows follow our own boat, or the ship you are looking at through the glass. */
const _f = new THREE.Vector3(); function lit(s, glassOn, x, z) { _f.set(x, 0, z); if (glassOn) { let best = 0.35; for (const o of s.ships) { const a = Math.abs(wrap(G.bearingTo(s.sub.x, s.sub.z, o.x, o.z) - s.sub.h - ui.sYaw)); if (a < best) { best = a; _f.set(o.x, 0, o.z); } } } else if (s.sub.depth > 5) _f.y = s.sub.y; return _f; }
function solve(b, c) { const f = G.fwd(b.h), sx = b.x + f.x * G.HULL.bow, sz = b.z + f.z * G.HULL.bow, v = 21, dx = c.x - sx, dz = c.z - sz, A = c.vx ** 2 + c.vz ** 2 - v * v, B = 2 * (dx * c.vx + dz * c.vz), K = dx * dx + dz * dz, D = B * B - 4 * A * K; if (D < 0) return null; const t = (-B - Math.sqrt(D)) / (2 * A); return { t, x: c.x + c.vx * t, z: c.z + c.vz * t, h: G.bearingTo(sx, sz, c.x + c.vx * t, c.z + c.vz * t) }; }
function drawScope(s, binoc) {
  const W = $('scope').width, H = $('scope').height, b = s.sub; wcam.updateMatrixWorld(); const marks = []; if (binoc || b.scope > 0.004) for (const c of s.contacts) { const o = s.ships.find((q) => q.id === c.id); if (!o || c.src === 'sonar' || o.type === 'hunter') continue; const d = Math.hypot(o.x - b.x, o.z - b.z); _v.set(o.x, 9, o.z).project(wcam); if (_v.z > 1 || Math.abs(_v.x) > 1) continue; marks.push({ x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, size: SHIP_TYPES[o.type].len * 0.55 / d / Math.tan(wcam.fov * Math.PI / 360) * H / 2, name: SHIP_TYPES[o.type].name, range: Math.round(d / 10) * 10, hostile: o.type === 'destroyer' }); }
  paintScope($('scope').getContext('2d'), W, H, { bearing: b.h + ui.sYaw, zoom: ui.scopeZoom, marks, binoc, dead: binoc ? null : s.hazards.some((h) => h.sys === 'periscope') ? 'PERISCOPE BROKEN: REPAIR IT' : b.scope <= 0.004 ? (b.depth > 24 ? `TOO DEEP: ${Math.round(b.depth)} m. COME UP TO ${G.PERISCOPE_DEPTH} m` : 'PERISCOPE IS DOWN. HOLD W TO RAISE IT') : null, mast: binoc ? null : b.scope });
}
function menuFrame(dt) {
  menuT += dt; iPass.enabled = false; wPass.enabled = true; if (!menu?.frame(dt, { camera: wcam, env, sub, world, time: menuT + 40 })) return;
  renderer.toneMappingExposure = env.exposure; bloom.threshold = 3; fx.light(env); fx.update(dt, wcam.position); composer.render(dt);
}

// ---------- menu ----------
const inApp = new URLSearchParams(location.search).has('app'), quit = () => { leaving = true; fetch('/quit', { method: 'POST', headers: { 'x-periscope': '1' } }).catch(() => {}); setTimeout(() => window.close(), 700); }; for (const b of document.querySelectorAll('.quit')) { b.hidden = !inApp; b.onclick = quit; }
menu = new Menu({ warm: warmRooms, isApp: inApp, peek, sound, quit,
  start: ({ name, color, room: room2, host, train }) => new Promise((done) => { aboard = (r) => { aboard = null; done(r); }; far = host || ''; myColor = color; store.set('pc-name', name); sound.start(); connect(name, room2, false, train || undefined); }),
  renderHelp: (box) => { const c = document.querySelector('#help .cols').cloneNode(true); c.querySelector('#voice')?.remove(); box.append(c); },
  renderSettings: (box) => { const tick = (text, get, set) => { const b = document.createElement('button'), show = () => { b.textContent = `${text}: ${get() ? 'on' : 'off'}`; b.setAttribute('aria-pressed', String(get())); }; b.type = 'button'; b.onclick = () => { set(!get()); show(); }; show(); return b; }, h = document.createElement('h3'), row = document.createElement('div'); h.textContent = 'Sound and intro'; row.className = 'pick'; row.append(tick('Game sound', () => !sound.muted, (v) => sound.mute(!v)), tick('Crew voices', () => sound.voices, (v) => { sound.voices = v; }), tick('Intro', () => store.get('pc-intro') !== '0', (v) => store.set('pc-intro', v ? '1' : '0'))); box.append(h, row, $('voice')); voicePage(); },
  leaveSettings: () => document.querySelector('#help .cols').append($('voice')),
});
await readyShips();   // all ship types are built now, so that none of them stops the picture when it comes into sight
{ const u = new URLSearchParams(location.search).get('room'), n = decodeURIComponent(location.hash.slice(1)).slice(0, 14); if (/^[a-z]{4}$/i.test(u || '')) menu.prefill({ room: u.toUpperCase(), name: n }); else menu.open(); introReady(); }
$('help').addEventListener('click', (e) => { if (!e.target.closest('#voice') && e.target.isConnected) toggleHelp(); });
window.__pc = { menu, composer, iPass, wPass, inside, world, buildCrew, buildHands, sound, voice, talk, crew, me, ui, send, look, press, click, get snap() { return snap; }, get focus() { return focus; }, keys, renderer, env, room, fx, wcam, icam, THREE,  get fps() { return 1 / slow; } };   // for testing from the console
frame();
