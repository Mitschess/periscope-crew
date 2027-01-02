// Shipyard: shapes, plating and markings shared by every vessel. All in metres, bow toward -Z, sea level (or the hull centre line) at y = 0.
import * as THREE from 'three';
import { Kit, surface, fbm, noise, materials, mergeGeometries, rnd, toCreasedNormals } from '../kit.js';
import { NOISE, useNoise } from '../sculpt.js';

export const PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export { rnd };
const geo = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) { g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.userData.keepUV = true; } if (idx) g.setIndex(idx); g.computeVertexNormals(); return g; };
export { geo };

/** Grid of points fn(i, j) -> [x, y, z]; skip(i, j) leaves a hole. The seam of a closed ring is smoothed. */
export function sheet(ni, nj, fn, { uv = null, skip = null, flip = false, closed = false } = {}) {
  const pos = [], tx = [], idx = [], W = nj + 1; for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) { const p = fn(i, j); pos.push(p[0], p[1], p[2]); if (uv) tx.push(...uv(i, j, p)); }
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { if (skip?.(i, j)) continue; const a = i * W + j, b = a + 1, c = a + W, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = geo(pos, uv ? tx : null, idx); if (closed) { const n = g.attributes.normal; for (let i = 0; i <= ni; i++) { const a = i * W, b = a + nj, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } } return g;
}
/** Surface of revolution around z. pts = [[z, r], ...] bow to stern; texture wraps evenly. */
export function revolve(pts, seg, per, a0 = 0, a1 = TAU, around = 8) { return sheet(pts.length - 1, seg, (i, j) => { const a = mix(a0, a1, j / seg); return [Math.sin(a) * pts[i][1], Math.cos(a) * pts[i][1], pts[i][0]]; }, { uv: (i, j) => [pts[i][0] / per, mix(a0, a1, j / seg) / TAU * around], closed: Math.abs(a1 - a0 - TAU) < 1e-6 }); }
/** Flat-sided block between two outlines with the same number of corners: [[x, z], ...] counter-clockwise seen from above. */
export function prism(bot, top, y0, y1, cap = true) {
  const v = [], n = bot.length; const yb = (i) => Array.isArray(y0) ? y0[i] : y0, yt = (i) => Array.isArray(y1) ? y1[i] : y1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [bot[i][0], yb(i), bot[i][1]], B = [bot[j][0], yb(j), bot[j][1]], C = [top[j][0], yt(j), top[j][1]], D = [top[i][0], yt(i), top[i][1]]; v.push(...A, ...B, ...C, ...A, ...C, ...D); }
  if (cap) { const t = THREE.ShapeUtils.triangulateShape(top.map(([x, z]) => new THREE.Vector2(x, -z)), []); for (const [a, b, c] of t) for (const i of [a, b, c]) v.push(top[i][0], yt(i), top[i][1]); }
  return geo(v);
}
/** Rectangle outline with cut corners, as used by prism. w and d are full sizes. */
export const plan = (w, d, z = 0, cf = 0, ca = 0) => { const x = w / 2, a = z - d / 2, b = z + d / 2; const o = []; if (ca) o.push([x - ca, b], [x, b - ca]); else o.push([x, b]); if (cf) o.push([x, a + cf], [x - cf, a], [-x + cf, a], [-x, a + cf]); else o.push([x, a], [-x, a]); if (ca) o.push([-x, b - ca], [-x + ca, b]); else o.push([-x, b]); return o; };
/** Box with a smaller (or larger) top */
export const frustum = (w0, d0, w1, d1, h, lean = 0) => prism(plan(w0, d0), plan(w1, d1, lean / 2), 0, h);
/** Wing section: root at the origin, span along +x, leading edge toward -z. from/to cut a slice of the chord (for a hinged flap). */
export function wing(c0, c1, span, thick, sweep, { from = 0, to = 1, n = 24, tip = true } = {}) {
  const half = (u, c) => c * (thick / c0) * 1.1 * (1.48 * Math.sqrt(u) - 0.63 * u - 1.758 * u * u + 1.4215 * u ** 3 - 0.48 * u ** 4) + 0.006, S = [0, 0.35, 0.7, 0.94, 1];
  const ring = []; for (let i = 0; i <= n; i++) { const q = i / n * 2, s = q <= 1 ? 1 : -1, w = q <= 1 ? q : 2 - q; ring.push([s, mix(from, to, from > 0 ? w : w * w * (3 - 2 * w) * 0.5 + w * 0.5)]); }
  if (from > 0) ring.push(ring[0]); const at = (k, [s, u], fat = 1) => { const c = mix(c0, c1, k), e = k > 0.999 ? 0.55 : 1; return [k * span, s * half(clamp(u, 0.0001), c) * e * fat, u * c + sweep * k]; };
  let g = sheet(S.length - 1, ring.length - 1, (i, j) => at(S[i], ring[j]), { closed: from === 0, flip: true }); if (from > 0 || to < 1) g = toCreasedNormals(g, 0.9); const L = [g]; const end = (k, f) => { const v = []; for (let j = 0; j < n / 2; j++) { const a = at(k, ring[j]), b = at(k, ring[j + 1]), c = at(k, ring[n - j]), d = at(k, ring[n - j - 1]); f ? v.push(...a, ...b, ...c, ...b, ...d, ...c) : v.push(...a, ...c, ...b, ...b, ...c, ...d); } return geo(v); };
  if (tip) L.push(end(1, true)); if (from > 0 || to < 1) L.push(end(0, false)); return mergeGeometries(L.map((q) => { const m = q.index ? q.toNonIndexed() : q; m.deleteAttribute('uv'); return m; }));
}
/** Swap front and back (after mirroring). */
export function flip(g) { const q = g.index ? g.toNonIndexed() : g; for (const a of Object.values(q.attributes)) { const n = a.itemSize, v = a.array; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const t = v[(i + 1) * n + k]; v[(i + 1) * n + k] = v[(i + 2) * n + k]; v[(i + 2) * n + k] = t; } } return q; }
export const mirrorX = (g) => { const q = flip(g.clone()); const p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } q.userData = { ...g.userData }; return q; };

// ---------- plating ----------
const near = (t, n) => { const f = t * n; return Math.abs(f - Math.round(f)) / n; }, line = (t, n, w) => 1 - smooth(0, w, near(t, n));
const SURF = {
  // welded plates on frames: the skin sags a little between the ribs, as on every real ship
  steel: () => surface(1024, 3.2, (u, v) => {
    const seam = Math.max(line(u, 2, 0.0016), line(v + Math.floor(u * 2) * 0.125, 4, 0.0016)), g = fbm(u, v, 4, 6, 320), f = fbm(u, v, 70, 2, 330), sag = Math.pow(Math.abs(Math.sin(u * PI * 16)), 0.6) * Math.pow(Math.abs(Math.sin(v * PI * 12)), 0.6), dent = fbm(u, v, 9, 2, 340), run = noise(u * 84, v * 2, 84, 331);
    return [clamp(0.985 - g * 0.09 - run * 0.045 - f * 0.02 - seam * 0.09), -sag * (0.35 + dent * 0.9) + seam * 0.22 + f * 0.03, 0.55 + g * 0.2 - f * 0.05];
  }),
  // sound-absorbing rubber tiles
  skin: () => surface(1024, 6, (u, v) => {
    const r = Math.floor(v * 4), s = (u + (r % 2) * 0.5 / 3) % 1, c = Math.floor(s * 3), seam = Math.max(line(s, 3, 0.0024), line(v, 4, 0.0024)), tone = noise(c * 5.3 + 0.5, r * 3.7 + 0.5, 64, 350), g = fbm(u, v, 5, 6, 360), f = fbm(u, v, 90, 2, 365), run = noise(u * 64, v * 3, 64, 367);
    return [clamp(0.84 + tone * 0.06 + smooth(0.45, 0.9, g) * 0.1 + run * 0.04 - seam * 0.4), tone * 0.1 + f * 0.1 - seam * 0.7 + g * 0.3, 0.6 + tone * 0.06 + g * 0.16 + seam * 0.1];
  }),
};
const PER = { steel: 12, skin: 3.4, navy: 12 };
const AGE = {
  // q: metres in the ship's own frame, N: which way the plate faces
  steel: `float up=smoothstep(.75,.95,N.y), wall=1.-up, big=f3(q*.16+3.), fine=f3(q*1.9+9.), run=n3(vec3(q.x*1.9,q.y*.16,q.z*1.9))*n3(vec3(q.x*5.3+4.,q.y*.3,q.z*5.3)), low=1.-smoothstep(.9,2.6,q.y), wet=1.-smoothstep(.35,.95,q.y+(big-.5)*.5);
    c*=mix(1.,.86+.24*big,.8); c=mix(c,c*vec3(.66,.62,.57),wall*smoothstep(.2,.6,run)*(.16+.22*RUSTY)); float salt=low*(1.-wet)*smoothstep(.35,.7,n3(vec3(q.x*.8,q.y*1.6,q.z*.8))); c=mix(c,vec3(.5,.52,.5),salt*.16*wall);
    float thin=n3(vec3(q.x*7.,q.y*.22,q.z*7.))*n3(vec3(q.x*2.3+9.,q.y*.1,q.z*2.3)), rust=smoothstep(.34,.72,thin*(.75+.5*fine)+low*.05)*wall*.8*RUSTY+smoothstep(.66,.74,fine*.75+f3(q*6.)*.28)*up*.4*RUSTY; c=mix(c,mix(vec3(.13,.055,.025),vec3(.3,.13,.05),fine),rust); c=mix(c,c*vec3(.5,.56,.42),smoothstep(.55,-.4,q.y)*wall*(.25+.5*big)); c=mix(c,c*.72,up*smoothstep(.45,.75,fine)*.5); aR=mix(1.,1.35,rust)*mix(1.,.55,wet*wall);`,
  // warships: haze grey over long welded strakes. The plates differ by a breath, rollers left patches of fresher paint, rain and salt ran down from the deck edge.
  navy: `float up=smoothstep(.75,.95,N.y), wall=1.-up, big=f3(q*vec3(.11,.16,.07)+3.), fine=f3(q*1.9+9.), run1=abs(N.x)>abs(N.z)?q.z:q.x; vec3 hz=vec3(dot(c,vec3(.33)));
    vec2 pc=vec2(run1/9.6+floor(q.y/2.35)*.37,q.y/2.35), pf=fract(pc), pe=min(pf,1.-pf)*vec2(9.6,2.35); float tone=h31(vec3(floor(pc),1.)), w=max(fwidth(run1),fwidth(q.y)), sm=(1.-smoothstep(.008,.022+w,min(pe.x,pe.y)))*clamp(.03/max(w,.0001),0.,1.);
    c*=1.+wall*((tone-.5)*.045+(big-.5)*.2); c*=1.-sm*wall*.11;
    vec2 tc=vec2(run1/3.7+5.,q.y/1.9), tf=fract(tc); float th=h31(vec3(floor(tc),4.)), patch1=step(.83,th)*smoothstep(0.,.1,tf.x-.1*th)*smoothstep(0.,.1,.92-tf.x)*smoothstep(0.,.12,tf.y-.12)*smoothstep(0.,.12,.8-tf.y+.1*fine); c=mix(c,c*mix(.93,1.085,step(.915,th)),patch1*wall*.8);
    float streak=n3(vec3(q.x*6.5,q.y*.13,q.z*6.5))*n3(vec3(q.x*2.1+7.,q.y*.07,q.z*2.1)); c=mix(c,mix(c,hz*vec3(1.16,1.17,1.15),.7),smoothstep(.34,.62,streak)*wall*.42); float drip=n3(vec3(q.x*11.,q.y*.2,q.z*11.))*n3(vec3(q.x*3.1+2.,q.y*.33,q.z*3.1)); c*=1.-smoothstep(.3,.62,drip)*wall*.2; c=mix(c,c*vec3(.86,.72,.58),smoothstep(.52,.72,drip*(.7+.6*fine))*wall*RUSTY*2.2);
    float low=1.-smoothstep(.8,2.9+big*1.2,q.y), wet=1.-smoothstep(.45,1.25,q.y+(big-.5)*.9+(fine-.5)*.35), salt=low*smoothstep(.3,.75,n3(vec3(q.x*.7,q.y*2.2,q.z*.7))*.6+fine*.5); c=mix(c,vec3(.43,.45,.44),salt*.2*wall*(1.-wet)); c*=mix(1.,.66,wet*wall); c=mix(c,c*vec3(.62,.72,.5),smoothstep(.75,.1,q.y)*wall*(.3+.5*big));
    float walk=smoothstep(.42,.72,f3(q*vec3(.5,1.,.22)+5.)), grit=f3(q*7.); c=mix(c,c*(.82+.3*grit),up); c=mix(c,c*.76,up*walk*.6); c=mix(c,hz*1.25,up*smoothstep(.62,.8,fine)*.14); float pool=up*smoothstep(.56,.66,f3(q*vec3(.33,1.,.2)+31.)); c*=1.-pool*.22;
    aR=mix(1.+(tone-.5)*.16+(big-.5)*.5+patch1*.18,1.12-pool*.62,up)*mix(1.,.42,wet*wall)*(1.-.16*smoothstep(.34,.62,streak)*wall); nK=wall*(.35+1.9*smoothstep(.3,.75,big))+up*.25;`,
  // v is the distance around the girth in tiles, so each tile can have its own tone; a few are missing, as on the real boats
  skin: `vec2 tu=vMapUv; float r=floor(tu.y*4.), cx=tu.x*3.+mod(r,2.)*.5, h=h31(vec3(r,floor(cx),sign(q.x)*3.+7.)), big=f3(q*.22+3.), fine=f3(q*2.3+9.), run=n3(vec3(q.x*4.,q.y*.5,q.z*4.)), side=1.-smoothstep(.55,.95,N.y), red=1.-smoothstep(-1.72,-1.7,q.y);
    c*=.86+.26*h*h+.16*(big-.5); c=mix(c,vec3(dot(c,vec3(.34)))*vec3(1.25,1.28,1.24)+.006,smoothstep(.5,.85,big*.6+fine*.45)*.55); float gone=step(.9875,h31(vec3(floor(cx)*1.7,r,sign(q.x)+2.)))*(1.-red)*step(-24.,q.z), ex=min(fract(cx),1.-fract(cx))*1.13, ey=min(fract(tu.y*4.),1.-fract(tu.y*4.))*.85; gone*=smoothstep(.012,.03,min(ex,ey)); c=mix(c,vec3(.062,.06,.054)*(.7+.6*fine),gone*.5);
    c=mix(c,c*vec3(.5,.24,.19)*2.6+vec3(.012,0.,0.),red); float line=1.9+(f3(vec3(q.z*.35,q.y*.2,sign(q.x)*4.))-.5)*.9, band=smoothstep(line-1.5,line-.1,q.y)*(1.-smoothstep(line-.1,line+.35,q.y))*side*step(length(q.xy),6.); c=mix(c,vec3(.085,.088,.072)*(.55+.9*fine),band*.34*smoothstep(.3,.75,fine)); c=mix(c,vec3(.13,.135,.13),smoothstep(.10,.0,abs(q.y-line-.02-(fine-.5)*.5))*side*step(length(q.xy),6.)*.14*smoothstep(.35,.65,run));
    float fall=smoothstep(.55,.8,run)*side; c=mix(c,c*1.5+.006,fall*.28); aR=mix(1.,.5,(1.-smoothstep(line,line+.9,q.y))*.8)*mix(1.,.8,gone); aR*=mix(1.,.82,smoothstep(.6,.8,big));`,
};
const weather = (kind, base, rusty = 1) => { base.customProgramCacheKey = () => 'ship' + kind + rusty; base.onBeforeCompile = (s) => {
  useNoise(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ, vQN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position; vQN=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vQ, vQN; ${NOISE} float aR=1., nK=1.;`).replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 q=vQ, N=normalize(vQN), c=diffuseColor.rgb; ${AGE[kind].replaceAll('RUSTY', rusty.toFixed(2))} diffuseColor.rgb=c; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*aR,.08,1.);').replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*nK;')); }; return base; };
/** Bare bump of a warship's side: the skin is pulled in a little between frames and stringers, never twice the same */
const plates = () => surface(512, 2.6, (u, v) => { const fx = Math.abs(Math.sin(u * PI * 15)), fy = Math.abs(Math.sin(v * PI * 5 + 0.4)), sag = Math.pow(fx, 0.55) * Math.pow(fy, 0.6), dent = fbm(u, v, 15, 2, 410), where = clamp((fbm(u, v, 3, 2, 413) - 0.42) * 4), g = fbm(u, v, 4, 5, 411), f = fbm(u, v, 90, 2, 412); return [clamp(0.97 - f * 0.03), -sag * (0.03 + Math.max(0, dent - 0.35) * 1.5 * where) + g * 0.4 + f * 0.03, 0.5 + g * 0.18 + f * 0.05]; });
let MS; export function shipMaterials() {
  if (MS) return MS; const M0 = materials(), t = SURF.steel(), s = SURF.skin(), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  // things fixed to a wall are pulled a hair toward the eye, or they would flicker when a ship is seen from far away through the periscope
  const lift = (m, n) => { m.polygonOffset = true; m.polygonOffsetFactor = -0.5; m.polygonOffsetUnits = -n; return m; };
  return MS = { ...M0, paint: lift(M0.paint.clone(), 2), glow: lift(M0.glow.clone(), 8), steel: weather('steel', std({ ...t, metalness: 0.08, normalScale: new THREE.Vector2(0.3, 0.3) }), 0.55), navy: weather('navy', std({ ...plates(), metalness: 0.06, envMapIntensity: 1.3, normalScale: new THREE.Vector2(0.24, 0.24) }), 0.12), skin: weather('skin', std({ ...s, normalScale: new THREE.Vector2(0.75, 0.75) })),
    gloss: lift(std({ roughness: 0.38, metalness: 0.05 }), 3), void: lift(std({ roughness: 1, metalness: 0, envMapIntensity: 0.15 }), 4), rod: lift(std({ roughness: 0.55, metalness: 0.15 }), 5), glass: lift(std({ roughness: 0.07, metalness: 0.35, envMapIntensity: 1.3 }), 6) };
}
function project(g, per) { // metres on the plate, after the part is in its place, so seams run on across parts
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), q = (i) => [p.getX(i), p.getY(i), p.getZ(i)];
  for (let i = 0; i < p.count; i += 3) { const a = q(i), b = q(i + 1), c = q(i + 2), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = Math.abs(e[1] * f[2] - e[2] * f[1]), y = Math.abs(e[2] * f[0] - e[0] * f[2]), z = Math.abs(e[0] * f[1] - e[1] * f[0]), ax = x > y && x > z ? 0 : y > z ? 1 : 2; for (let k = i; k < i + 3; k++) { const P = q(k); uv[k * 2] = (ax === 0 ? P[2] : P[0]) / per; uv[k * 2 + 1] = (ax === 1 ? P[2] : P[1]) / per; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.userData.keepUV = true;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _1 = new THREE.Vector3(1, 1, 1);
/** Kit for the outside: knows the ship plating, cheap rails and tidy memory use. */
export class Yard extends Kit {
  add(g, mat, color, x = 0, y = 0, z = 0, rot = null, scale = null) {
    if (PER[mat] && !g.userData.keepUV) { const own = g.userData.keepColor; g = g.index ? g.toNonIndexed() : g.clone(); if (scale) g.applyMatrix4(_m.makeScale(...scale)); _q.setFromEuler(rot ? _e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0) : _e.set(0, 0, 0)); g.applyMatrix4(_m.compose(_p.set(x, y, z), _q, _1)); project(g, PER[mat]); g.userData.keepColor = own; return super.add(g, mat, color); }
    return super.add(g, mat, color, x, y, z, rot, scale);
  }
  /** Thin square bar between two points: 8 triangles */
  bar(mat, color, r, a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, f = d.map((v) => v / l), u = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], m = Math.hypot(...s), S = s.map((v) => v / m * r), T = [S[1] * f[2] - S[2] * f[1], S[2] * f[0] - S[0] * f[2], S[0] * f[1] - S[1] * f[0]]; const pos = [], idx = []; for (const p of [a, b]) for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) pos.push(p[0] + S[0] * i + T[0] * j, p[1] + S[1] * i + T[1] * j, p[2] + S[2] * i + T[2] * j); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(i, j, i + 4, j, j + 4, i + 4); } return this.add(geo(pos, pos.slice(0, 16), idx), mat, color); }
  /** Guard rail along a line of points, with posts */
  rail(pts, { h = 1.05, wires = [0.38, 0.72, 1.05], step = 1.6, r = 0.022, c = '#c3c8c6', close = false } = {}) {
    const P = close ? [...pts, pts[0]] : pts; for (let e = 0; e < P.length - 1; e++) { const a = P[e], b = P[e + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(l / step)), at = (u, y) => [mix(a[0], b[0], u), mix(a[1], b[1], u) + y, mix(a[2], b[2], u)]; for (const w of wires) this.bar('rod', c, r * (w === h ? 1.15 : 0.7), at(0, w), at(1, w)); for (let i = e ? 1 : 0; i <= n; i++) this.bar('rod', c, r, at(i / n, 0), at(i / n, h)); } return this;
  }
  /** Rungs between two points, leaning any way; side is the direction across */
  ladder(a, b, w = 0.42, c = '#b9bebd', side = [1, 0, 0], step = 0.3) { const o = (p, s) => [p[0] + side[0] * s * w / 2, p[1] + side[1] * s * w / 2, p[2] + side[2] * s * w / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.floor(l / step); for (const s of [-1, 1]) this.bar('rod', c, 0.022, o(a, s), o(b, s)); for (let i = 1; i < n; i++) { const p = [0, 1, 2].map((k) => mix(a[k], b[k], i / n)); this.bar('rod', c, 0.014, o(p, -1), o(p, 1)); } return this; }
  build({ cast = true, receive = true } = {}) {
    const out = new THREE.Group(), mats = shipMaterials(); for (const [k, list] of Object.entries(this.parts)) { const g = pack(mergeGeometries(list)), m = new THREE.Mesh(g, mats[k]); m.name = k; m.castShadow = cast && k !== 'glow'; m.receiveShadow = receive && k !== 'glow'; out.add(m); } return out;
  }
}
/** Same look in two thirds of the memory: short numbers for normals and colours. */
export function pack(g) { const n = g.attributes.normal, c = g.attributes.color, N = new Int8Array(n.count * 4); for (let i = 0; i < n.count; i++) { N[i * 4] = Math.round(n.getX(i) * 127); N[i * 4 + 1] = Math.round(n.getY(i) * 127); N[i * 4 + 2] = Math.round(n.getZ(i) * 127); } g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); if (c) { const C = new Uint16Array(c.count * 4); for (let i = 0; i < c.count; i++) { C[i * 4] = c.getX(i) * 65535; C[i * 4 + 1] = c.getY(i) * 65535; C[i * 4 + 2] = c.getZ(i) * 65535; C[i * 4 + 3] = 65535; } g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); } g.computeBoundingSphere(); return g; }

/** Small parts switch off with distance. Looking through a zoomed periscope counts as being closer. */
export function near2far(fine, dist) {
  const l = new THREE.LOD(); l.addLevel(fine, 0); l.addLevel(new THREE.Object3D(), dist, 0.08); const a = new THREE.Vector3(), b = new THREE.Vector3();
  l.update = (cam) => { const d = a.setFromMatrixPosition(cam.matrixWorld).distanceTo(b.setFromMatrixPosition(l.matrixWorld)) * 1.43 / (cam.projectionMatrix.elements[5] || 1); fine.visible = d < (fine.visible ? dist * 1.05 : dist * 0.95); }; return l;
}

// ---------- painted markings: one picture and one draw call per ship ----------
export class Marks {
  constructor(w = 2048, h = 1024) { this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.g = this.c.getContext('2d'); this.x = this.y = this.row = 0; this.list = []; }
  /** Reserve a rectangle and paint in it: draw(ctx, w, h). Returns its place in the picture. */
  cell(w, h, draw) { const W = this.c.width; if (this.x + w + 8 > W) { this.x = 0; this.y += this.row + 8; this.row = 0; } const x = this.x, y = this.y; if (y + h > this.c.height) console.warn('marks: picture full'); this.x += w + 8; this.row = Math.max(this.row, h); const g = this.g; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); return [x / W, 1 - (y + h) / this.c.height, (x + w) / W, 1 - y / this.c.height]; }
  text(t, px, { color = '#dfe3e0', font = '700', fam = '"Barlow Condensed"', sp = 0, wear = 0.18, bg = null } = {}) { const g = this.g; const F = `${font} ${px}px ${fam}`; g.font = F; g.letterSpacing = sp + 'px'; const w = Math.ceil(g.measureText(t).width + px * 0.16), h = Math.ceil(px * 1.02); const r = this.cell(w, h, (q) => { if (bg) { q.fillStyle = bg; q.fillRect(0, 0, w, h); } q.font = F; q.letterSpacing = sp + 'px'; q.textBaseline = 'middle'; q.fillStyle = color; q.fillText(t, px * 0.08, h * 0.54); this.wear(q, w, h, wear); }); r.aspect = w / h; return r; }
  wear(q, w, h, k) { if (!k) return; q.globalCompositeOperation = 'destination-out'; const R = rnd(Math.round(w * 7 + h)); for (let i = 0; i < w * h * 0.004 * k * 5; i++) { q.globalAlpha = R() * 0.5 * k * 3; const s = 1 + R() * 4; q.fillRect(R() * w, R() * h, s * 0.6, s * (1 + R() * 5)); } q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; }
  /** Lay a picture on a surface: at(u, v) -> [x, y, z], u left to right as you read it, v upward */
  lay(r, at, nu = 1, nv = 1) { const uv = (i, j) => [mix(r[0], r[2], i / nu), mix(r[1], r[3], j / nv)]; this.list.push(sheet(nu, nv, (i, j) => at(i / nu, j / nv), { uv })); return this; }
  /** Flat picture: centre, direction you read along, direction up */
  flat(r, w, h, c, along, up) { return this.lay(r, (u, v) => [0, 1, 2].map((k) => c[k] + along[k] * (u - 0.5) * w + up[k] * (v - 0.5) * h)); }
  build() { const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(mergeGeometries(this.list.map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 })); m.name = 'marks'; m.receiveShadow = true; m.renderOrder = 1; return m; }
}

// ---------- surface ship hull ----------
/**
 * A real hull form: raked stem, flare, sheer, bilge, rising run and transom.
 * o: len, beam, top (deck height), draft, rake, foot, wl/dk (half width along the ship at the water / at the deck, 0..1), sheer(u), colours, boot [y0, y1]
 */
export function shipHull(K, o) {
  const { len, beam, top, draft, rake, foot = 3, wl, dk, sheer, boot = [0.3, 1.0], side, band = '#1d1f21', bottom = '#6b2a22', deck, mat = 'steel', flarePow = 1.7, run = 0.8, hollow = 0, secs = 72 } = o, B = beam / 2, L = len;
  const yt = (u) => top + sheer(u), y0 = yt(0), zs = (y) => -L / 2 + (o.stem ? o.stem(y) : y >= 0 ? rake * Math.pow(clamp(1 - y / y0), 1.15) : rake + foot * Math.pow(clamp(-y / draft), 1.6)), zt = (y) => L / 2 - 1.1 * clamp(1 - y / top, 0, 1.4), kl = (u) => draft * (u > run ? 1 - 0.9 * Math.pow((u - run) / (1 - run), 1.5) : 1);
  const half = (u, y) => { const w = wl(u), d = dk(u); let h; if (y >= 0) h = mix(w, d, Math.pow(clamp(y / yt(u)), flarePow)); else { const q = clamp(-y / kl(u)), p = mix(1.6, 6.5, smooth(0.3, 1, w)); h = w * Math.pow(Math.max(0, 1 - Math.pow(q, p)), 1 / p); } return Math.max(0.006, h) * B; };
  const P = (u, y, s = 1) => [s * half(u, y), y, mix(zs(y), zt(y), u)];
  const ys = []; const NA = 9, NB = 8; // heights from the deck edge down to the keel, with exact lines for the paint
  const lev = (u, j) => { const t = yt(u); if (j <= NA) return mix(t, boot[1], j / NA); if (j === NA + 1) return boot[0]; const k = (j - NA - 1) / NB; return mix(boot[0], -kl(u), Math.sin(k * PI / 2)); }, NJ = NA + 1 + NB, ease = (i) => { const k = i / secs; return k < 0.35 ? 0.35 * Math.pow(k / 0.35, 1.5) : k > 0.85 ? 1 - 0.15 * Math.pow((1 - k) / 0.15, 1.15) : k; };
  const C = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, cs = C(side), cb = C(band), ct = C(bottom);
  for (const s of [-1, 1]) { const g = sheet(secs, NJ, (i, j) => { const u = ease(i); return P(u, lev(u, j), s); }, { uv: (i, j, p) => [p[2] / 12, (p[1] + (p[1] < 0 ? Math.abs(p[0]) - half(ease(i), 0) : 0)) / 12], flip: s < 0 }).toNonIndexed(), n = g.attributes.position.count, col = new Float32Array(n * 3); g.userData.keepUV = true; for (let i = 0; i < n; i++) { const j = Math.floor((i % (NJ * 6)) / 6), q = j < NA ? cs : j === NA ? cb : ct; col.set(q, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.userData.keepColor = true; K.add(g, mat, side); }
  // transom, stem cap, deck
  const tr = []; for (let j = 0; j <= NJ; j++) tr.push(P(1, lev(1, j))); for (let j = 0; j < NJ; j++) { const [a, b] = [tr[j], tr[j + 1]], m = (p) => [-p[0], p[1], p[2]]; K.add(geo([...a, ...m(b), ...b, ...a, ...m(a), ...m(b)]), mat, j < NA ? side : j === NA ? band : bottom); }
  { const v = []; for (let j = 0; j < NJ; j++) { const a = P(0, lev(0, j)), b = P(0, lev(0, j + 1)), A = [0, a[1], a[2] - 0.05], D = [0, b[1], b[2] - 0.05], m = (p) => [-p[0], p[1], p[2]]; v.push(...a, ...b, ...A, ...A, ...b, ...D, ...m(a), ...A, ...m(b), ...A, ...D, ...m(b)); } K.add(geo(v), mat, side); }
  const E = []; for (let i = 0; i <= 48; i++) { const u = ease(i / 48 * secs); E.push([u, P(u, yt(u))]); }
  { const v = []; for (let i = 0; i < 48; i++) { const [, [a, h0, z0]] = E[i], [, [b, h1, z1]] = E[i + 1]; v.push(-a, h0, z0, -b, h1, z1, 0, h0 + 0.06, z0, 0, h0 + 0.06, z0, -b, h1, z1, 0, h1 + 0.06, z1, a, h0, z0, 0, h0 + 0.06, z0, b, h1, z1, 0, h0 + 0.06, z0, 0, h1 + 0.06, z1, b, h1, z1); } K.add(geo(v), mat, deck); }
  const uAt = (z, y) => clamp((z - zs(y)) / (zt(y) - zs(y)));
  const uDeck = (z) => { let u = uAt(z, top); for (let i = 0; i < 7; i++) u = mix(u, uAt(z, yt(u)), 0.8); return u; };
  const H = { P, yt, len, uAt, deckY: (z) => yt(uDeck(z)) + 0.05, at: (z) => { const u = uDeck(z); return half(u, yt(u)); }, x: (z, y) => half(uAt(z, y), y),
    /** Point on the plating with the way it faces; s = -1 port, 1 starboard */
    skin(z, y, s, out = 0) { const e = 0.25, x = H.x(z, y), nx = 1, nz = -(H.x(z + e, y) - H.x(z - e, y)) / (2 * e), ny = -(H.x(z, y + e) - H.x(z, y - e)) / (2 * e), l = Math.hypot(nx, ny, nz); return { p: [s * (x + nx / l * out), y + ny / l * out, z + nz / l * out], n: [s * nx / l, ny / l, nz / l] }; },
    /** Mark painted on the side: centre z, bottom y, size. Reads from left to right on both sides. */
    mark(M, r, z, y, w, h, s, out = 0.035) { return M.lay(r, (u, v) => H.skin(z + (u - 0.5) * w * -s, y + v * h, s, out).p, Math.max(2, Math.ceil(w / 1.2)), Math.max(1, Math.ceil(h / 1))); },
    edge: (u0, u1, n = 20, inset = 0.12, dy = 0.05) => [-1, 1].map((s) => Array.from({ length: n + 1 }, (_, i) => { const u = mix(u0, u1, i / n), p = P(u, yt(u)); return [s * Math.max(0.05, p[0] - inset), p[1] + dy, p[2]]; })) };
  return H;
}
/** Low wall around the bow; h(u) is its height */
export function bulwark(K, H, color, inner, u1, h, n = 26, mat = 'steel', stays = null) {
  { const a = H.P(0, H.yt(0)), b = H.P(0, H.yt(0) - 0.6), t = h(0), z = a[2] + (a[2] - b[2]) / 0.6 * t * 0.9, A = [-a[0] - 0.02, a[1] - 0.25, a[2] + 0.03], B = [a[0] + 0.02, a[1] - 0.25, a[2] + 0.03], C = [a[0] + 0.02, a[1] + t, z - 0.03], D = [-a[0] - 0.02, a[1] + t, z - 0.03], M = [0, a[1] - 0.25, a[2] - 0.08], N = [0, a[1] + t, z - 0.14]; K.add(geo([...B, ...M, ...N, ...B, ...N, ...C, ...M, ...A, ...D, ...M, ...D, ...N, ...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...N]), mat, color); }
  for (const s of [-1, 1]) { const O = [], I = []; for (let i = 0; i <= n; i++) { const u = u1 * Math.pow(i / n, 1.3), a = H.P(u, H.yt(u)), b = H.P(u, H.yt(u) - 0.6), t = h(u), f = (a[0] - b[0]) / 0.6, zf = (a[2] - b[2]) / 0.6; O.push([[s * a[0], a[1] - 0.02, a[2]], [s * (a[0] + f * t * 0.9), a[1] + t, a[2] + zf * t * 0.9]]); I.push([[s * Math.max(0, a[0] - 0.14), a[1], a[2] + 0.1], [s * Math.max(0, a[0] + f * t * 0.9 - 0.14), a[1] + t, a[2] + zf * t * 0.9 + 0.1]]); }
    K.add(sheet(n, 1, (i, j) => O[i][1 - j], { uv: (i, j, p) => [p[2] / 12, p[1] / 12], flip: s < 0 }), mat, color); K.add(sheet(n, 1, (i, j) => I[i][j], { uv: (i, j, p) => [p[2] / 12, p[1] / 12], flip: s < 0 }), mat, inner); K.add(sheet(n, 1, (i, j) => (j ? I : O)[i][1], { uv: (i, j, p) => [p[2] / 12, p[0] / 12], flip: s > 0 }), mat, color); if (stays) for (let i = 2; i < n; i++) { const a = I[i][0], b = I[i][1]; stays.bar('rod', inner, 0.05, [a[0] - s * 0.45, a[1], a[2]], [b[0] - s * 0.03, b[1] - 0.12, b[2]]); } }
}
/** Screw behind the hull: blades around z */
export function screw(K, r, n, x, y, z, color = '#9a7a45', twist = 0.75) { for (let i = 0; i < n; i++) { const a = i / n * TAU; K.add(wing(r * 0.55, r * 0.72, r * 0.86, r * 0.05, r * 0.06, { n: 12 }).translate(0, 0, -r * 0.3).rotateX(twist), 'metal', color, x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16, z, [0, 0, a]); } K.add(revolve([[-r * 0.3, 0.001], [-r * 0.28, r * 0.16], [r * 0.15, r * 0.19], [r * 0.45, 0.01]], 16, 1), 'metal', color, x, y, z); }

// ---------- fittings every ship carries ----------
/** Row of windows on a wall. o: normal yaw (0 = facing +z), count, size; framed, some lit. */
export function windows(K, F, x, y, z, ry, n, step, w, h, { lit = 0, seed = 1, frame = '#8f9694', lean = 0, deep = 0.05 } = {}) { const c = Math.cos(ry), s = Math.sin(ry), R = rnd(Math.round(seed * 977 + 13)); for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * step, X = x + d * c, Z = z - d * s, on = R() < lit; K.add(new THREE.BoxGeometry(w, h, deep), on ? 'glow' : 'glass', on ? ['#d9b67a', '#c9a468', '#e0c590'][i % 3] : '#10181d', X, y, Z, [lean, ry, 0]); if (F) { const o = 0.05; for (const [a, b, p, q] of [[w + o * 2, o, 0, h / 2 + o / 2], [w + o * 2, o, 0, -h / 2 - o / 2], [o, h, w / 2 + o / 2, 0], [o, h, -w / 2 - o / 2, 0]]) F.add(new THREE.BoxGeometry(a, b, deep + 0.05), 'paint', frame, X + p * c, y + q, Z - p * s, [lean, ry, 0]); } } }
/** Long wheelhouse window band with posts between the panes */
export function band(K, F, x, y, z, ry, w, h, n, { frame = '#9aa19f', lean = 0 } = {}) { const c = Math.cos(ry), s = Math.sin(ry), nx = s, nz = c; K.add(new THREE.BoxGeometry(w, h, 0.06), 'glass', '#0d1519', x, y, z, [lean, ry, 0]); for (let i = 0; i <= n; i++) { const d = (i / n - 0.5) * w; F.add(new THREE.BoxGeometry(0.09, h + 0.02, 0.1), 'paint', frame, x + d * c + nx * 0.01, y, z - d * s + nz * 0.01, [lean, ry, 0]); } for (const q of [-1, 1]) F.add(new THREE.BoxGeometry(w + 0.1, 0.08, 0.12), 'paint', frame, x + nx * 0.01 + Math.sin(ry) * Math.sin(lean) * 0, y + q * (h / 2 + 0.03), z + nz * 0.01 + nz * Math.sin(lean) * q * h / 2, [lean, ry, 0]); }
/** Watertight door on a wall facing (sin ry, cos ry) */
export function door(F, x, y, z, ry, c = '#8d9698', w = 0.75, h = 1.75) { const s = Math.sin(ry), k = Math.cos(ry), at = (d, o) => [x + d * k + s * o, z - d * s + k * o]; F.add(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), 'paint', c, x, y + h / 2 + 0.2, z, [0, ry, 0]); const [a, b] = at(0, 0.05); F.add(new THREE.BoxGeometry(w, h, 0.06), 'paint', c, a, y + h / 2 + 0.2, b, [0, ry, 0]); for (let i = 0; i < 3; i++) for (const q of [-1, 1]) { const [X, Z] = at(q * w * 0.5, 0.09); F.add(new THREE.BoxGeometry(0.16, 0.05, 0.05), 'rod', '#5d6567', X, y + 0.4 + i * (h - 0.35) / 2, Z, [0, ry, 0]); } const [X, Z] = at(0, 0.1); F.add(new THREE.BoxGeometry(0.05, 0.3, 0.04), 'rod', '#3f4648', X + k * w * 0.3, y + 1.1, Z - s * w * 0.3, [0, ry, 0.5]); }
export const bollard = (F, x, y, z, ry = 0, c = '#2a2e30', r = 0.17) => { for (const q of [-1, 1]) { const X = x + Math.sin(ry) * q * r * 2.2, Z = z + Math.cos(ry) * q * r * 2.2; F.cyl('paint', c, r, r, r * 3.4, X, y + r * 1.7, Z, null, 12); F.cyl('paint', c, r * 1.25, r * 1.25, r * 0.4, X, y + r * 3.4, Z, null, 12); } F.add(new THREE.BoxGeometry(r * 2.6, 0.06, r * 7.5), 'paint', c, x, y + 0.03, z, [0, ry, 0]); };
export const raft = (F, x, y, z, along = true, c = '#dfe2dd') => { F.add(new THREE.CapsuleGeometry(0.33, 0.85, 4, 12), 'gloss', c, x, y + 0.42, z, along ? [PI / 2, 0, 0] : [0, 0, PI / 2]); for (const q of [-0.3, 0.3]) F.add(new THREE.TorusGeometry(0.34, 0.02, 4, 12), 'rod', '#4b5254', x + (along ? 0 : q), y + 0.42, z + (along ? q : 0), along ? null : [0, PI / 2, 0]); F.add(new THREE.BoxGeometry(along ? 0.5 : 1.1, 0.14, along ? 1.1 : 0.5), 'rod', '#6d7577', x, y + 0.07, z); };
export const vent = (F, x, y, z, r = 0.22, h = 0.7, c = '#9aa29f') => { F.cyl('paint', c, r, r, h, x, y + h / 2, z, null, 12); F.add(new THREE.SphereGeometry(r * 1.55, 12, 5, 0, TAU, 0, PI / 2), 'paint', c, x, y + h * 0.94, z, null, [1, 0.6, 1]); F.cyl('void', '#0c0d0e', r * 1.5, r * 1.5, 0.02, x, y + h * 0.93, z, null, 12); };
export const whip = (F, x, y, z, h = 6, lx = 0, lz = 0, c = '#c9cdca') => { F.cyl('paint', '#767d7e', 0.09, 0.12, 0.5, x, y + 0.25, z, null, 8); F.bar('rod', c, 0.028, [x, y + 0.5, z], [x + lx, y + h, z + lz]); };
export const dome = (K, x, y, z, r, c = '#dfe2df', foot = 0.5) => { K.add(new THREE.SphereGeometry(r, 18, 14), 'gloss', c, x, y + foot + r * 0.85, z); K.cyl('paint', '#a9b0ae', r * 0.55, r * 0.7, foot + r * 0.3, x, y + (foot + r * 0.3) / 2, z, null, 14); };
export const louver = (F, x, y, z, ry, w, h, c = '#79828a') => { const s = Math.sin(ry), k = Math.cos(ry); F.add(new THREE.BoxGeometry(w, h, 0.07), 'void', '#15181a', x, y, z, [0, ry, 0]); const n = Math.max(3, Math.round(h / 0.16)); for (let i = 0; i < n; i++) F.add(new THREE.BoxGeometry(w, 0.03, 0.12).rotateX(0.6).rotateY(ry), 'paint', c, x + s * 0.04, y - h / 2 + (i + 0.5) * h / n, z + k * 0.04); for (const q of [-1, 1]) F.add(new THREE.BoxGeometry(0.07, h + 0.1, 0.13), 'paint', c, x + k * q * w / 2 + s * 0.03, y, z - s * q * w / 2 + k * 0.03, [0, ry, 0]); };
/** Inflatable boat with a hard bottom, pointing to -z */
export const rhib = (F, x, y, z, ry = 0, L = 6) => { const c = '#555b5e'; const tube = new THREE.CatmullRomCurve3([[-0.85, 0, L / 2], [-0.9, 0, 0], [-0.8, 0.05, -L * 0.28], [0, 0.22, -L / 2], [0.8, 0.05, -L * 0.28], [0.9, 0, 0], [0.85, 0, L / 2]].map((p) => new THREE.Vector3(...p))); F.add(new THREE.TubeGeometry(tube, 30, 0.25, 8).rotateY(ry), 'paint', c, x, y, z); F.add(prism(plan(0.5, L * 0.86, 0, 0.1), plan(1.6, L * 0.9, 0, 0.7), -0.55, 0).rotateY(ry), 'paint', '#8b9294', x, y, z); F.add(new THREE.BoxGeometry(0.7, 0.9, 0.8).translate(0, 0.45, L * 0.08).rotateY(ry), 'paint', '#9aa0a1', x, y, z); F.add(new THREE.BoxGeometry(0.6, 0.4, 0.05).translate(0, 1.05, -L * 0.02).rotateY(ry), 'glass', '#10181d', x, y, z); F.add(new THREE.BoxGeometry(0.5, 0.95, 0.55).translate(0, 0.35, L * 0.5).rotateY(ry), 'paint', '#202326', x, y, z); for (const q of [0.24, 0.36]) F.add(new THREE.BoxGeometry(0.6, 0.35, 0.3).translate(0, 0.3, L * q).rotateY(ry), 'paint', '#17191a', x, y, z); };
/** Anchor lying in its hawse pipe */
export function anchor(F, H, z, y, s, size = 1, c = '#2b2d2e') { const { p, n } = H.skin(z, y, s, 0.06), ry = Math.atan2(n[0], n[2]), t = Math.asin(-n[1]); const at = (g, m, col) => F.add(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(t, ry, 0, 'YXZ'))), m, col, ...p); at(new THREE.TorusGeometry(0.52 * size, 0.12 * size, 8, 20), 'paint', '#6f7779'); at(new THREE.CircleGeometry(0.5 * size, 20).translate(0, 0, 0.02), 'void', '#08090a'); at(new THREE.BoxGeometry(0.2, 1.5, 0.2).scale(size, size, size).translate(0, -0.35 * size, 0.16 * size), 'paint', c); at(new THREE.BoxGeometry(1.35, 0.34, 0.3).scale(size, size, size).translate(0, -1.1 * size, 0.16 * size), 'paint', c); for (const q of [-1, 1]) at(prism([[0.12, 0.1], [0.12, -0.1], [-0.12, -0.1], [-0.12, 0.1]], [[0.02, 0.04], [0.02, -0.04], [-0.1, -0.04], [-0.1, 0.04]], 0, 1).scale(size * q, size, size * q).translate(q * 0.56 * size, -1.05 * size, 0.2 * size), 'paint', c); }
/** Anchor windlass with its drums, chain running to the bow */
export function windlass(F, x, y, z, c = '#4c5456', k = 1) { F.add(new THREE.BoxGeometry(1.5 * k, 0.16, 1.7 * k), 'paint', c, x, y + 0.08, z); F.cyl('paint', c, 0.5 * k, 0.5 * k, 0.5 * k, x, y + 0.75 * k, z, [0, 0, PI / 2], 18); for (const q of [-1, 1]) { F.cyl('paint', c, 0.62 * k, 0.62 * k, 0.08, x + q * 0.29 * k, y + 0.75 * k, z, [0, 0, PI / 2], 20); F.add(new THREE.BoxGeometry(0.14, 1.1 * k, 0.7 * k), 'paint', c, x + q * 0.55 * k, y + 0.6 * k, z); } F.cyl('paint', '#6d7476', 0.3 * k, 0.3 * k, 0.6 * k, x + 0.95 * k, y + 0.75 * k, z, [0, 0, PI / 2], 14); F.add(new THREE.BoxGeometry(0.7 * k, 0.7 * k, 0.9 * k), 'paint', c, x - 1.0 * k, y + 0.5 * k, z + 0.3 * k); }
/** Triangles in an object, hidden parts too */
export const tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
