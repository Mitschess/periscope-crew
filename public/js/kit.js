// Art kit: physically based surfaces generated in code (colour, bumps, shine), and a builder that merges parts into few draw calls.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, useNoise } from './sculpt.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// One stray pixel with a huge highlight would bloom into a glowing ball, so every surface has a brightest value.
THREE.ShaderChunk.opaque_fragment = 'outgoingLight = (dot(outgoingLight, vec3(1.)) < 1e6) ? min(outgoingLight, vec3(3.5)) : vec3(0.);\n' + THREE.ShaderChunk.opaque_fragment;

export const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

// ---------- tileable noise ----------
const LUT = new Float32Array(65536); { const r = rnd(1234567); for (let i = 0; i < 65536; i++) LUT[i] = r(); }
const at = (x, y, s) => LUT[(x * 374 + y * 6689 + s * 911) & 65535];
/** Value noise that repeats every `per` cells. */
export function noise(x, y, per, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const w = (n) => ((n % per) + per) % per, a = w(xi), b = w(xi + 1), c = w(yi), d = w(yi + 1);
  const p = at(a, c, s), q = at(b, c, s), r = at(a, d, s), t = at(b, d, s); return p + (q - p) * u + (r - p + (p - q - r + t) * u) * v;
}
export function fbm(u, v, per, oct = 4, s = 0) { let a = 0.5, h = 0, n = 0; for (let i = 0; i < oct; i++) { h += a * noise(u * per, v * per, per, s + i); n += a; a *= 0.5; per *= 2; } return h / n; }

/** Build colour, normal and roughness maps from fn(u, v) -> [shade 0..1 or [r,g,b], height, roughness] */
export function surface(size, strength, fn) {
  const n = size * size, H = new Float32Array(n), A = new Uint8ClampedArray(n * 4), N = new Uint8ClampedArray(n * 4), R = new Uint8ClampedArray(n * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const [c, h, r] = fn(x / size, y / size), k = i * 4; H[i] = h;
    if (c.length) { A[k] = c[0] * 255; A[k + 1] = c[1] * 255; A[k + 2] = c[2] * 255; } else A[k] = A[k + 1] = A[k + 2] = c * 255;
    A[k + 3] = 255; R[k] = 255; R[k + 1] = r * 255; R[k + 2] = 255; R[k + 3] = 255;
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (H[y * size + (x + 1) % size] - H[y * size + (x + size - 1) % size]) * strength, dy = (H[((y + 1) % size) * size + x] - H[((y + size - 1) % size) * size + x]) * strength, l = 1 / Math.hypot(dx, dy, 1), k = i * 4;
    N[k] = (-dx * l * 0.5 + 0.5) * 255; N[k + 1] = (-dy * l * 0.5 + 0.5) * 255; N[k + 2] = (l * 0.5 + 0.5) * 255; N[k + 3] = 255;
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(A, true), normalMap: tex(N), roughnessMap: tex(R) };
}
const groove = (t, n, w) => { const f = t * n, d = Math.abs(f - Math.round(f)) / n; return 1 - sm(0, w, d); };   // 1 in the gap

// Shades sit near white so that each part can be tinted with its own colour.
const SURF = {
  paint: () => surface(256, 2.2, (u, v) => { const g = fbm(u, v, 5, 4, 3), f = fbm(u, v, 40, 2, 9); return [0.97 - sm(0.55, 0.85, g) * 0.1 - f * 0.03, f * 0.35, 0.42 + g * 0.2]; }),
  panel: () => surface(512, 5, (u, v) => {
    const seam = Math.max(groove(u, 1, 0.0035), groove(v, 1, 0.0035)), g = fbm(u, v, 4, 5, 21), f = fbm(u, v, 60, 2, 5); let screw = 0;
    for (const a of [0.03, 0.5, 0.97]) for (const b of [0.03, 0.97]) for (const [p, q] of [[a, b], [b, a]]) screw = Math.max(screw, 1 - sm(0.0045, 0.008, Math.hypot(u - p, v - q)));
    const dirt = sm(0.5, 0.95, g) * 0.13 + sm(0.02, 0, Math.min(u, v, 1 - u, 1 - v)) * 0.12;
    return [clamp(0.97 - dirt - seam * 0.5 - screw * 0.22), f * 0.1 - seam * 0.9 + screw * 0.5, 0.45 + g * 0.22 + seam * 0.2];
  }),
  metal: () => surface(512, 1.2, (u, v) => { const s = fbm(u, v * 0.999, 3, 3, 40), b = noise(u * 6, v * 256, 256, 7) * 0.6 + noise(u * 14, v * 128, 128, 8) * 0.4; return [0.9 - s * 0.12 - b * 0.08, b * 0.35, 0.3 + s * 0.28 + b * 0.1]; }),
  plate: () => surface(512, 5, (u, v) => { const n = 8, a = u * n % 1 - 0.5, b = v * n % 1 - 0.5, d = Math.hypot(a, b), stud = 1 - sm(0.26, 0.33, d), g = fbm(u, v, 6, 5, 60), wear = sm(0.45, 0.8, g); return [0.8 + stud * (0.06 + wear * 0.12) - g * 0.16, stud * 0.55 + g * 0.05, 0.72 - stud * wear * 0.28]; }),
  wood: () => surface(512, 1.5, (u, v) => { const w = fbm(u, v, 3, 3, 80), g = noise(u * 5 + w * 2, v * 128, 128, 81) * 0.6 + noise(u * 9, v * 256, 256, 82) * 0.4; return [0.95 - g * 0.22 - w * 0.1, g * 0.15, 0.38 + g * 0.16]; }),
  // rubber sound-absorbing tiles: staggered rows, each tile a slightly different black
  tile: () => surface(1024, 7, (u, v) => {
    const rows = 4, cols = 3, r = Math.floor(v * rows), s = (u + (r % 2) * 0.5 / cols) % 1, c = Math.floor(s * cols), seam = Math.max(groove(s, cols, 0.0022), groove(v, rows, 0.0022)), tone = at(c, r, 200), g = fbm(u, v, 5, 6, 90), f = fbm(u, v, 90, 2, 95), run = noise(u * 64, v * 3, 64, 97);
    return [clamp(0.74 + tone * 0.14 + sm(0.45, 0.9, g) * 0.13 + run * 0.06 - seam * 0.42), tone * 0.16 + f * 0.1 - seam * 0.6, 0.62 + tone * 0.1 + g * 0.16 + seam * 0.1];
  }),
  // welded ship plating with weather streaks (v runs up)
  hull: () => surface(1024, 4, (u, v) => {
    const seam = Math.max(groove(u, 3, 0.0011), groove(v, 4, 0.0011)), g = fbm(u, v, 4, 6, 120), dent = fbm(u, v, 7, 2, 130), st = noise(u * 90, v * 2, 90, 131) * noise(u * 31, v * 3, 31, 132), rust = sm(0.72, 0.88, fbm(u, v, 9, 5, 140)) * sm(0.3, 0.7, st * 1.6) * 0.6, base = 0.95 - g * 0.12 - st * 0.16 - seam * 0.16;
    return [[clamp(base * (1 - rust * 0.45)), clamp(base * (1 - rust * 0.68)), clamp(base * (1 - rust * 0.82))], dent * 0.9 + seam * 0.25, 0.5 + g * 0.18 + rust * 0.3];
  }),
};
SURF.corr = () => surface(256, 5, (u, v) => { const a = (u * 9) % 1, h = sm(0.1, 0.25, a) - sm(0.6, 0.75, a), g = fbm(u, v, 4, 5, 200), rust = sm(0.66, 0.85, fbm(u, v, 11, 4, 210)) * 0.6, b = 0.92 - g * 0.16 - (1 - h) * 0.08; return [[b, b * (1 - rust * 0.3), b * (1 - rust * 0.5)], h * 0.9, 0.55 + g * 0.2]; });
SURF.cloth = () => surface(256, 3, (u, v) => { const w = (Math.sin(u * 6.28318 * 64) * Math.sin(v * 6.28318 * 64)) * 0.5 + 0.5, f = fbm(u, v, 4, 4, 230); return [0.82 + w * 0.08 + f * 0.1, w * 0.05 + f * 1.5, 0.9]; });
SURF.skin = () => surface(256, 1.4, (u, v) => { const f = fbm(u, v, 30, 3, 250), g = fbm(u, v, 5, 3, 260); return [[0.97 - g * 0.04, 0.95 - g * 0.1, 0.94 - g * 0.12], f * 0.5, 0.5 + f * 0.12]; });
// speckled floor tiles, scuffed and polished by boots
SURF.vinyl = () => surface(512, 3, (u, v) => { const n = 4, seam = Math.max(groove(u, n, 0.0022), groove(v, n, 0.0022)), t = at(Math.floor(u * n), Math.floor(v * n), 400), f = noise(u * 190, v * 190, 190, 410), g = fbm(u, v, 5, 5, 420), s = sm(0.72, 0.9, f) * 0.16 - sm(0.2, 0.06, f) * 0.2, scuff = sm(0.62, 0.8, noise(u * 7, v * 60, 60, 430)) * 0.05; return [clamp(0.86 + t * 0.07 + s - g * 0.14 - seam * 0.38 - scuff), -seam * 0.5 + f * 0.03, 0.34 + g * 0.3 + seam * 0.3]; });
const PER = { vinyl: 1.2, corr: 2.5, cloth: 0.42, skin: 0.16, paint: 0.9, panel: 1.2, metal: 0.7, plate: 0.34, wood: 1.1, tile: 4.6, hull: 14, glow: 1, dark: 1 };   // metres covered by one texture repeat

let M;
export function materials() {
  if (M) return M;
  const std = (k, metal, bump, rough = 1) => new THREE.MeshStandardMaterial({ ...SURF[k](), metalness: metal, roughness: rough, vertexColors: true, normalScale: new THREE.Vector2(bump, bump) });
  M = { paint: std('paint', 0, 0.22), panel: std('panel', 0.05, 0.55), metal: std('metal', 0.85, 0.2), plate: std('plate', 0, 0.9), wood: std('wood', 0, 0.5), tile: std('tile', 0, 0.9), hull: std('hull', 0.1, 0.9), corr: std('corr', 0.05, 1), cloth: std('cloth', 0, 0.8), skin: std('skin', 0, 0.5), vinyl: std('vinyl', 0, 0.5), glow: new THREE.MeshBasicMaterial({ vertexColors: true }), lamp: blinker(), dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1 }) };
  return M;
}

/** The same surfaces after years at sea: grime in the corners, streaks running down, chipped paint, rust and puddles. Works in metres, with the floor at y = 0. */
const AGE = {
  paint: 'float scuff=smoothstep(.72,.8,b*.6+a*.36+low*.08+(d-.5)*.3); c=mix(c,c*.72,scuff); R=mix(R,1.25,scuff); grime=((a-.46)*.9+(st-.5)*.45+low*.45+(b-.5)*.35)*.7;',
  panel: 'float seam=1.-smoothstep(.5,.86,sampledDiffuseColor.r), chip=b*.55+a*.4+low*.12+seam*.16+(d-.5)*.3; rust=smoothstep(.845,.875,chip); rim=smoothstep(.815,.845,chip)-rust; grime=((a-.44)*1.+(st-.5)*.7+low*.6+seam*.35+(b-.5)*.35)*.72; float run=smoothstep(.56,.8,n3(vec3(q.x*21.,q.y*.9,q.z*21.)))*smoothstep(.47,.66,f3(q*vec3(3.,.8,3.)+7.)); c=mix(c,c*vec3(.7,.6,.5),run*.3);',
  metal: 'rust=smoothstep(.66,.76,b*.6+a*.4+low*.06+(d-.5)*.22)*.85*(1.-smoothstep(.1,.24,dot(c,vec3(.33)))); c*=.58+.55*a; grime=(a-.45)+(b-.5)*.9+low*.4; M*=1.-rust; c=mix(c,c*1.25,smoothstep(.6,.8,d)*.3);',
  cloth: '',
  floor: 'float side=smoothstep(1.2,2.25,abs(q.x)); grime=(a-.42)*1.2+side*.6+(b-.5)*.6; float wet=smoothstep(.66,.78,f3(q*vec3(1.1,1.,.8)+40.)+(b-.5)*.08); c*=1.-.25*wet; R=mix(R,.07,wet); rust*=1.-wet*.5;',
};
/** The hole in the ceiling over the ladder: panels and frames are not drawn inside it. */
const WELL = (top) => `if(vQ.y>2.27&&vQ.y<${top}&&length(vQ.xz-vec2(1.42,.95))<.45) discard;`;
/** 1 inside a Russian boat: grey paint turns cream and yellow-green, floors brown or yellow, dark cloth becomes brown leather. Only the rooms use it. */
export const russian = { value: 0 };
const REPAINT = {
  panel: 'if(vQ.z>2.5&&vQ.z<8.5&&l<.36) k=vec3(.22,.095,.035)*(.75+.5*n3(vec3(vQ.x*3.,vQ.y*34.,vQ.z*2.2))); else if(s<.14) k=l>.36?vec3(.72,.62,.38):vec3(.37,.4,.2);',
  paint: 'if(s<.075&&l>.085) k=vec3(1.07,1.,.62)*pow(l,.62)*.84; else if(k.b-k.r>.03&&k.b-k.r<.16&&l<.25) k=vec3(.21,.27,.16);',
  metal: 'if(vQ.y>2.02&&l>.05&&s<.16&&length(vQ.xz-vec2(0.,-2.4))>.42){ k=vec3(.66,.56,.33)*(.55+l); rM=.12; }',
  cloth: 'if(l>.006&&l<.06){ k=vec3(.095,.037,.016)*(.8+l*12.); }',
  floor: 'if(vQ.z<-8.5) k=vec3(.46,.31,.07); else if(vQ.z<8.5) k=vec3(.27,.135,.075); else k=vec3(.3,.29,.2);',
};
function aged(m, kind) {
  const w = m.clone(); w.customProgramCacheKey = () => 'aged' + kind; w.onBeforeCompile = (s) => {
    useNoise(s); s.uniforms.uRu = russian; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vQ; uniform float uRu; ${NOISE} float aR, aM;`).replace('#include <color_fragment>', `#include <color_fragment>
      float rM=1.; if(uRu>.5){ vec3 k=vColor.rgb; float l=dot(k,vec3(.3,.5,.2)), s=max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b)); ${REPAINT[kind]} diffuseColor.rgb*=k/max(vColor.rgb,vec3(.002)); }
      ${kind === 'panel' ? WELL('2.75') : kind === 'paint' ? WELL('2.6') : ''}
      { vec3 q=vQ, c=diffuseColor.rgb; float a=f3(q*1.7+2.), b=f3(q*8.5+5.), d=n3(q*46.), st=n3(vec3(q.x*15.,q.y*1.25,q.z*15.)), low=1.-smoothstep(0.,.55,q.y), rust=0., rim=0., grime=0., R=1., M=1.; ${AGE[kind]}
      c=mix(c,c*vec3(.34,.29,.245),clamp(grime,0.,1.)*.72); c=mix(c,c*.35,clamp(rim,0.,1.)); c=mix(c,mix(vec3(.085,.03,.014),vec3(.3,.115,.036),d*.7+b*.35),rust*.93); diffuseColor.rgb=c; aR=mix(R,1.6,rust)+clamp(grime,0.,1.)*.25; if(R<.9) aR=R; aM=M*rM; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=aR<.9?mix(aR,roughnessFactor,clamp((aR-.3)*1.6,0.,1.)):clamp(roughnessFactor*aR,.05,1.);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=aM;');
  }; return w;
}
let MR; const roomMaterials = () => { if (MR) return MR; const M0 = materials(); return MR = { ...M0, paint: aged(M0.paint, 'paint'), panel: aged(M0.panel, 'panel'), metal: aged(M0.metal, 'metal'), plate: aged(M0.plate, 'floor'), vinyl: aged(M0.vinyl, 'floor'), cloth: aged(M0.cloth, 'cloth') }; };

/** Texture coordinates in metres, projected along each triangle's main axis, so nothing stretches. */
function boxUV(g, per, off) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z), ax = x > y && x > z ? 0 : y > z ? 1 : 2;
    for (let k = i; k < i + 3; k++) { const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k); uv[k * 2] = (ax === 0 ? Z : X) / per + off; uv[k * 2 + 1] = (ax === 1 ? Z : Y) / per + off * 0.7; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Small lamps and lit buttons: each one has its own habit. Some stay on, some blink, some go on and off now and then, tiny ones flicker with the data. Set lampTime every frame. */
export const lampTime = { value: 0 };
function blinker() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.onBeforeCompile = (s) => { s.uniforms.uLamp = lampTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 blink; uniform float uLamp; varying float vLit; float hs(float n){ return fract(sin(n*91.7)*4375.85); }').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float s=blink.x, t=uLamp; if(blink.y>.5) vLit=s<.2?1.:mix(.14,1.,step(hs(floor(t*(2.+s*7.))+s*900.),.3+.5*hs(s*33.))); else if(s<.36) vLit=1.; else if(s<.6) vLit=step(fract(t/(1.+s*2.2)+s*7.),.56); else vLit=step(hs(floor(t/(2.+s*4.)+s*13.)+s*77.),.52); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <color_fragment>', '#include <color_fragment>\nif(vLit<.05) discard; diffuseColor.rgb*=vLit;'); }; return m;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), O = new THREE.Vector3(1, 1, 1), _s = new THREE.Vector3();
export class Kit {
  /** bevel: edge rounding in metres, 0 for big things seen from far away */
  constructor(bevel = 0) { this.parts = {}; this.bevel = bevel; this.n = 0; }
  add(geo, mat, color, x = 0, y = 0, z = 0, rot = null, scale = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); const keep = geo.userData.keepUV, own = geo.userData.keepColor;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k) && !(own && k === 'color')) g.deleteAttribute(k);
    if (scale) { _m.makeScale(...scale); g.applyMatrix4(_m); }
    if (!keep || !g.attributes.uv) boxUV(g, PER[mat] || 1, (this.n++ * 0.37) % 1);
    _q.setFromEuler(rot ? _e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0) : _e.set(0, 0, 0)); _m.compose(_s.set(x, y, z), _q, O); g.applyMatrix4(_m);
    if (own) { (this.parts[mat] ??= []).push(g); return this; }
    const n = g.attributes.position.count; _c.set(color); const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    if (mat === 'lamp') { g.computeBoundingBox(); const b = g.boundingBox, v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + b.min.x * 53 + b.min.z * 91) * 43758.5453, q = new Float32Array(n * 2); for (let i = 0; i < n; i++) { q[i * 2] = v - Math.floor(v); q[i * 2 + 1] = b.max.y - b.min.y < 0.02 ? 1 : 0; } g.setAttribute('blink', new THREE.BufferAttribute(q, 2)); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (this.parts[mat] ??= []).push(g); return this;
  }
  box(mat, color, w, h, d, x, y, z, rot) { const m = Math.min(w, h, d), r = Math.min(this.bevel, m * 0.3); return this.add(r > 0.002 && mat !== 'glow' ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), mat, color, x, y, z, rot); }
  cyl(mat, color, r0, r1, h, x, y, z, rot, seg = 20) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), mat, color, x, y, z, rot); }
  ball(mat, color, r, x, y, z, scale, seg = 16) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), mat, color, x, y, z, null, scale); }
  /** Cylinder between two points */
  rod(mat, color, r, a, b, seg = 10) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); _e.setFromQuaternion(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const c = A.add(B).multiplyScalar(0.5);
    return this.add(new THREE.CylinderGeometry(r, r, l, seg), mat, color, c.x, c.y, c.z, [_e.x, _e.y, _e.z]);
  }
  /** Bent pipe with rounded corners */
  pipe(mat, color, r, pts, seg = 10) {
    const P = pts.map((p) => new THREE.Vector3(...p)), path = new THREE.CurvePath(); let from = P[0];
    for (let i = 1; i < P.length; i++) { if (i === P.length - 1) { path.add(new THREE.LineCurve3(from, P[i])); break; } const a = P[i].clone().sub(P[i - 1]), b = P[i + 1].clone().sub(P[i]), c = Math.min(r * 3, a.length() * 0.45, b.length() * 0.45), p0 = P[i].clone().addScaledVector(a.normalize(), -c), p1 = P[i].clone().addScaledVector(b.normalize(), c); path.add(new THREE.LineCurve3(from, p0)); path.add(new THREE.QuadraticBezierCurve3(p0, P[i], p1)); from = p1; }
    return this.add(new THREE.TubeGeometry(path, P.length * 9, r, seg), mat, color);
  }
  /** Hand wheel on a valve; axis is the wheel's rotation */
  wheel(color, r, x, y, z, rot) { this.add(new THREE.TorusGeometry(r, r * 0.12, 8, 22), 'paint', color, x, y, z, rot); for (let i = 0; i < 3; i++) { const g = new THREE.CylinderGeometry(r * 0.08, r * 0.08, r * 2, 6).rotateZ(i * Math.PI / 3); this.add(g, 'paint', color, x, y, z, rot); } return this; }
  build({ cast = true, receive = true, room = false } = {}) {
    const out = new THREE.Group(), mats = room ? roomMaterials() : materials();
    for (const [k, list] of Object.entries(this.parts)) { const m = new THREE.Mesh(mergeGeometries(list), mats[k]); m.castShadow = cast && k !== 'glow'; m.receiveShadow = receive && k !== 'glow'; out.add(m); }
    return out;
  }
}

/** Loft a skin through cross sections. prof(t, a) -> [x, y] with t 0..1 along z and a 0..1 around. Smooth except at edges sharper than `crease`. */
export function loft(z0, z1, secs, ring, prof, { crease = 0.7, ease = null } = {}) {
  const pos = [], idx = [], W = ring + 1;
  for (let i = 0; i <= secs; i++) { const t = ease ? ease(i / secs) : i / secs, z = z0 + (z1 - z0) * t; for (let k = 0; k <= ring; k++) { const [x, y, dz = 0] = prof(t, (k % ring) / ring); pos.push(x, y, z + dz); } }
  for (let i = 0; i < secs; i++) for (let k = 0; k < ring; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = mergeVertices(g, 1e-4); return toCreasedNormals(g, crease);
}
export { mergeGeometries, toCreasedNormals };

/** Text sign texture. */
export function sign(text, { w = 512, h = 112, bg = '#1c2226', fg = '#e9ecea', font = '600 62px "Barlow Condensed"', border = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = fg; g.globalAlpha = 0.35; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1; }
  g.fillStyle = fg; g.font = font; g.letterSpacing = '4px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Soft reflections for the rooms: a grey box with ceiling lights, filtered once. */
export function roomEnv(renderer) {
  const s = new THREE.Scene(), add = (c, w, h, d, x, y, z, i = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  add('#a3abae', 9, 5, 14, 0, 0, 0); for (const z of [-4.5, -1.5, 1.5, 4.5]) add('#eef4ff', 0.9, 0.05, 1.9, 0, 2.4, z, 9); add('#6d7477', 9, 0.1, 14, 0, -2.4, 0); for (const x of [-4.3, 4.3]) add('#9ec4d8', 0.1, 0.7, 6, x, 0.4, -2, 1.6);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}
