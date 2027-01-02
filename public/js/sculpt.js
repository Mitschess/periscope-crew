// Sculpted models (made by tools/sculpt) and the worn surfaces they are painted with.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const [INDEX, DATA] = await Promise.all([fetch('/models/sculpt.json').then((r) => r.json()), fetch('/models/sculpt.bin.gz').then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);

// Smooth noise kept in a small block of random values. Reading it costs the graphics card a fraction of working it out for every dot on the screen.
const NZ = (() => { const d = new Uint8Array(32768); let s = 7; for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; } const t = new THREE.Data3DTexture(d, 32, 32, 32); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; })();
/** Every shader that uses NOISE needs this in its onBeforeCompile. */
export const useNoise = (s) => { s.uniforms.nz = NZ; };
export const NOISE = `uniform highp sampler3D nz; float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return texture(nz,(i+f+.5)/32.).r; }
float f3(vec3 p){ return n3(p)*.55+n3(p*2.1+4.7)*.29+n3(p*4.3+9.1)*.16; }
`;
// Each look gives: bump(p) = height in metres, and a colour block that may change c (colour), R (roughness), M (metal). p is in millimetres; ao, edge and hole come from the sculpt.
const LOOK = {
  paint: { rough: 0.5, metal: 0, bump: 'n3(p*.42)*.13+n3(p*.95)*.08', body: `
    float a=f3(p*.05), b=f3(p*.21+3.), d=f3(p*.9+9.); c*=.72+.5*a; c=mix(c,c*vec3(.55,.42,.38),smoothstep(.5,.75,b)*.6);
    float chip=edge*1.3+(b-.5)*.95+(d-.5)*.55; float rim=smoothstep(.42,.5,chip), bare=smoothstep(.56,.62,chip);
    float spot=smoothstep(.73,.76,f3(p*.33+21.)+(d-.5)*.25); rim=max(rim,spot); c=mix(c,vec3(.13,.052,.024)*(.6+d),rim); R=mix(R,.92,rim);
    c=mix(c,vec3(.34,.33,.32)*(.55+.7*d),bare); M=mix(M,.9,bare); R=mix(R,.36+.3*b,bare);
    float dirt=clamp((1.-ao)*1.5+hole*.9-.25+(b-.5)*.9,0.,1.); c=mix(c,vec3(.03,.022,.017),dirt*.86); R=mix(R,.88,dirt); M*=1.-dirt; R+= (a-.5)*.25;` },
  steel: { rough: 0.43, metal: 1, bump: 'n3(p*vec3(.5,.12,.5))*.1+n3(p*1.1)*.05', body: `
    float a=f3(p*.07), b=f3(p*.3+5.), d=f3(p*1.1+2.), s=n3(vec3(p.x*.25,p.y*2.6,p.z*.3)); c*=.62+.5*a+.16*s; c=mix(c,vec3(.62,.61,.59),edge*.5*smoothstep(.3,.6,b)); R+=(a-.5)*.4+s*.08-edge*.1;
    float rust=smoothstep(.55,.78,b*.5+a*.3+hole*.4+(1.-ao)*.5-edge*.2); c=mix(c,mix(vec3(.19,.07,.03),vec3(.36,.15,.055),d)*.8,rust*.9); M=mix(M,.15,rust); R=mix(R,.9,rust);
    float dirt=clamp((1.-ao)*1.55+hole*.8-.32+(d-.5)*.6,0.,1.); c=mix(c,vec3(.02,.018,.016),dirt*.9); M=mix(M,.2,dirt); R=mix(R,.8,dirt);` },
  skin: { rough: 0.52, metal: 0, bump: 'n3(p*1.3)*.07+n3(p*3.1)*.035+n3(p*vec3(.9,.35,.9))*.05', body: `
    float a=f3(p*.06), b=f3(p*.35+4.); c*=.93+.14*a; c=mix(c,c*vec3(1.12,.74,.66),clamp(tint*.8+(b-.5)*.35,0.,1.)); c=mix(c*vec3(.66,.4,.32),c,smoothstep(.02,.66,ao)); c=mix(c,c*vec3(.6,.42,.36),hole*.55);
    float soot=smoothstep(.56,.74,f3(p*.045+31.)+(b-.5)*.3); c=mix(c,c*vec3(.5,.44,.4),soot*.2); R+=(b-.5)*.2+soot*.2;` },
  nail: { rough: 0.34, metal: 0, bump: 'n3(p*vec3(.9,.15,.9))*.03', body: `c*=.88+.2*n3(p*.3); c=mix(c*vec3(.3,.2,.16),c,smoothstep(.2,.85,ao));` },
  leather: { rough: 0.72, metal: 0, bump: 'n3(p*.55)*.22+n3(p*1.25)*.13+abs(n3(p*vec3(.2,.34,.2))-.5)*.3', body: `
    float a=f3(p*.05), b=f3(p*.24+8.), d=f3(p*.8); c*=.72+.5*a; c=mix(c,c*1.28+.02,edge*.7); c=mix(c,c*vec3(.34,.27,.22),clamp((1.-ao)*1.25+hole*.9-.2,0.,1.)*.9); float s=smoothstep(.52,.72,f3(p*.055+17.)+(d-.5)*.3+tint*.35); c=mix(c,c*vec3(.3,.25,.22),s*.72); R+=(b-.5)*.25-s*.12;` },
  cloth: { rough: 0.9, metal: 0, bump: '(sin(p.x*5.2+p.z*5.2)*sin(p.y*5.2))*.018+n3(p*.35)*.16', body: `
    float a=f3(p*.03), b=f3(p*.2+8.); c*=.8+.38*a; c=mix(c,c*1.22+.008,edge*.8); c*=mix(.34,1.,smoothstep(.05,.9,ao)); c*=1.-hole*.42; c=mix(c,alt*(.75+.4*a)*mix(.4,1.,ao),tint); float s=smoothstep(.57,.72,f3(p*.018+17.)+(b-.5)*.28); c=mix(c,c*vec3(.42,.38,.34),s*.62);` },
  hair: { rough: 0.5, metal: 0, bump: 'n3(p*vec3(1.1,.16,1.1))*.3', body: `float a=n3(p*vec3(.9,.1,.9)),b=f3(p*.1); c*=.6+.75*a*b+.35*edge; c*=mix(.25,1.,smoothstep(.05,.85,ao)); c*=1.-hole*.5;` },
};
// green camouflage: small square spots in four tones, and the striped shirt of Russian sailors
LOOK.camo = { ...LOOK.cloth, body: `{ vec3 q=floor(p/9.)*9.; float m=n3(q*.017+3.)*.62+n3(q*.05+11.)*.38, l=n3(q*.021+27.)*.6+n3(q*.07+5.)*.4; if(m>.57) c*=vec3(.52,.58,.5); else if(m<.41) c*=vec3(1.62,1.42,1.3); if(l>.66) c=vec3(.028,.03,.024); }` + LOOK.cloth.body };
LOOK.tel = { ...LOOK.cloth, body: 'c=mix(c,vec3(.018,.05,.16),smoothstep(.46,.5,abs(fract(p.y/17.)-.5)*2.));' + LOOK.cloth.body };
LOOK.glass = { rough: 0.06, metal: 0.1, bump: '0.', body: 'c*=mix(.4,1.,ao);' };
LOOK.iron = { rough: 0.62, metal: 0.55, bump: 'n3(p*.3)*.5+n3(p*.8)*.25', body: `
    float a=f3(p*.02), b=f3(p*.07+5.), d=f3(p*.28+2.); c*=.55+.8*a; float fleck=smoothstep(.58,.74,f3(p*.11+12.)); c=mix(c,vec3(.3,.31,.32),fleck*.22); c=mix(c,vec3(.42,.42,.41),edge*smoothstep(.42,.6,b)*.75);
    float rust=smoothstep(.64,.82,b*.62+a*.3+(1.-ao)*.3+hole*.25-.06)*.75; c=mix(c,mix(vec3(.115,.04,.018),vec3(.33,.125,.04),d*d*1.6),rust*.92); M=mix(M,.05,rust); R=mix(R,.93,rust)-fleck*.15*(1.-rust); c=mix(c,vec3(.018,.014,.012),clamp((1.-ao)*1.3-.25,0.,1.)*.8);` };
LOOK.enamel = { ...LOOK.paint, rough: 0.55, bump: 'n3(p*.16)*.3+n3(p*1.2)*.03', body: LOOK.paint.body.replace('c=mix(c,c*vec3(.55,.42,.38),smoothstep(.5,.75,b)*.6);', 'c=mix(c,c*vec3(.72,.62,.5),smoothstep(.5,.75,b)*.5);') };
LOOK.plastic = { rough: 0.4, metal: 0, bump: '0.', body: 'c*=mix(.5,1.,ao)*(.9+.16*f3(p*.03)); R+=.2*f3(p*.06)-.1;' };
// paint on big machines: seen from metres away, so the stains are bigger and there are only a few chips on the edges
LOOK.coat = { rough: 0.46, metal: 0, bump: 'n3(p*.02)*.5', body: `
    float a=f3(p*.0035), b=f3(p*.017+3.), d=f3(p*.075+9.); c*=.84+.28*a; c=mix(c,c*vec3(.74,.66,.57),smoothstep(.52,.8,b)*.4); float chip=smoothstep(.62,.7,edge*.9+(b-.5)*.7+(d-.5)*.5); c=mix(c,vec3(.2,.19,.18)*(.6+d*.6),chip*.8); R=mix(R,.75,chip);
    float dirt=clamp((1.-ao)*1.25+hole*.5-.3+(b-.5)*.7,0.,1.); c=mix(c,vec3(.045,.037,.03),dirt*.72); R=mix(R,.9,dirt)+(a-.5)*.2;` };
LOOK.dark = { ...LOOK.steel, rough: 0.42 };
const cache = new Map();
/** A worn material. unit = how many millimetres one unit of the model is */
export function worn(look, color, unit = 1, alt = '#ffffff') {
  const key = look + color + unit + alt; if (cache.has(key)) return cache.get(key); const L = LOOK[look], m = new THREE.MeshStandardMaterial({ color, roughness: L.rough, metalness: L.metal });
  m.defines = { ...m.defines, UNIT: unit.toFixed(3) }; m.customProgramCacheKey = () => 'worn' + look + unit;
  m.onBeforeCompile = (s) => {
    useNoise(s); s.uniforms.alt = { value: new THREE.Color(alt) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 wear; attribute vec3 tone; varying vec4 vW; varying vec3 vP, vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=wear; vP=position*UNIT; vT=tone;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vW; varying vec3 vP, vT; uniform vec3 alt; ${NOISE} float bumpH(vec3 p){ return ${L.bump}; }`)
      .replace('#include <map_fragment>', `vec3 p=vP, c=diffuseColor.rgb*vT; float ao=vW.x, edge=vW.y, hole=vW.z, tint=vW.w, R=roughness, M=metalness; { ${L.body} } diffuseColor.rgb=max(c,0.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(M,0.,1.);')
      .replace('#include <normal_fragment_maps>', `{ vec3 sx=dFdx(vViewPosition), sy=dFdy(vViewPosition), px=dFdx(vP), py=dFdy(vP); float w=length(px)+length(py), far=1.-smoothstep(.5,2.2,w); if(far>0.){ float h0=bumpH(vP); vec2 dh=vec2(bumpH(vP+px)-h0,bumpH(vP+py)-h0)*.001*far; vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); det*=float(gl_FrontFacing)*2.-1.; vec3 gr=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(abs(det)*normal+gr); } }`)
      .replace('#include <aomap_fragment>', 'float aoK=mix(.35,1.,vW.x); reflectedLight.indirectDiffuse*=aoK*aoK; reflectedLight.indirectSpecular*=aoK*aoK*aoK; reflectedLight.directSpecular*=aoK; reflectedLight.directDiffuse*=mix(.6,1.,vW.x);');
  };
  cache.set(key, m); return m;
}
const geos = new Map(), undelta = (a, k) => { for (let i = k; i < a.length; i++) a[i] += a[i - k]; return a; };   // stored as steps from the one before, which packs far smaller
function geometry(name) {
  if (geos.has(name)) return geos.get(name); const e = INDEX[name]; if (!e) throw new Error('no model ' + name);
  const list = e.parts.map((p) => { const at = e.at, n = p.n, q = undelta(new Uint16Array(DATA, at + p.pos, n * 3), 3), pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = (p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3])) / 1000;
    const g = new THREE.BufferGeometry(), nor = new Int8Array(DATA, at + p.nor, n * 3), nn = new Int8Array(n * 4), tone = new Uint8Array(n * 4).fill(255), col = p.col >= 0 ? new Uint8Array(DATA, at + p.col, n * 3) : null; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { nn[i * 4 + k] = nor[i * 3 + k]; if (col) tone[i * 4 + k] = col[i * 3 + k]; }
    const four = (a) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, true); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', four(nn)); g.setAttribute('tone', four(tone)); g.setAttribute('wear', new THREE.BufferAttribute(new Uint8Array(DATA, at + p.wear, n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(undelta(n < 65536 ? new Uint16Array(DATA, at + p.idx, p.tri * 3) : new Uint32Array(DATA, at + p.idx, p.tri * 3), 1), 1)); return [p.mat, g]; });
  geos.set(name, list); return list;
}
/** Put a sculpted model together. colors = { part: colour }; part names may be 'look' or 'look:name' */
export function sculpt(name, colors = {}, { cast = true, mirror = false, far = name.startsWith('head') ? 3.2 : 2.4 } = {}) {
  if (far > 0 && INDEX[name + '~']) { const l = new THREE.LOD(), o = { cast, mirror: false, far: -1 }; l.addLevel(sculpt(name, colors, o), 0); l.addLevel(sculpt(name + '~', colors, o), far, 0.05); l.addLevel(sculpt(name + '^', colors, o), far * 2.6, 0.05); if (mirror) l.scale.x = -1; return l; }
  const out = new THREE.Group(); for (const [mat, g] of geometry(name)) { const m = new THREE.Mesh(g, worn(colors.looks?.[mat] ?? colors.looks?.[mat.split(':')[0] === 'cloth' && !mat.includes(':') ? 'cloth' : ''] ?? mat.split(':')[0], colors[mat] || TINTS[mat] || colors[mat.split(':')[0]] || TINTS[mat.split(':')[0]] || '#ffffff', 1000, colors.alt)); m.castShadow = false; m.receiveShadow = true; m.name = mat; out.add(m); } if (cast) { const m = out.children[0]; m.castShadow = true; m.userData.shade = shade(name.replace(/[~^]$/, '')); } if (mirror) out.scale.x = -1; return out;
}
/** The same model in many places, in one go. name with ~ or ^ for a lighter version. matrices: where they stand */
export function many(name, colors, matrices) {
  const out = new THREE.Group(); geometry(name).forEach(([mat, g], i) => { const m = new THREE.InstancedMesh(g, worn(mat.split(':')[0], colors[mat] || TINTS[mat] || colors[mat.split(':')[0]] || TINTS[mat.split(':')[0]] || '#ffffff', 1000, colors.alt), matrices.length); matrices.forEach((q, j) => m.setMatrixAt(j, q)); m.receiveShadow = true; m.name = mat; if (!i) { m.castShadow = true; m.userData.shade = shade(name.replace(/[~^]$/, '')); } out.add(m); }); return out;
}
/** One light shape for the whole model: nobody can tell from its shadow. */
const shades = new Map();
function shade(name) { if (!shades.has(name)) shades.set(name, mergeGeometries(geometry(name + '^').map(([, g]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1)); return q; }))); return shades.get(name); }
/** Shadows are drawn with those light shapes instead of the ones you see. */
export function lightShadows(renderer) { const sm = renderer.shadowMap, draw = sm.render; sm.render = (lights, scene, camera) => { if (!lights.some((l) => l.shadow.autoUpdate || l.shadow.needsUpdate)) return draw.call(sm, lights, scene, camera); const list = []; scene.traverseVisible((m) => { const g = m.userData.shade; if (g) { list.push(m, m.geometry); m.geometry = g; } }); draw.call(sm, lights, scene, camera); for (let i = 0; i < list.length; i += 2) list[i].geometry = list[i + 1]; }; }
export const TINTS = { paint: '#b23a18', steel: '#666c70', dark: '#5a5f63', nail: '#d79a84', 'leather:boot': '#2b2523', 'leather:sole': '#15130f', 'leather:belt': '#4a3222', 'cloth:laces': '#16140f', 'steel:buckle': '#b39a63', 'steel:zip': '#b9b4a4', 'cloth:patch': '#d9d4c4', 'leather:strap': '#4a3526', 'steel:brass': '#c79a4b', 'glass:lens': '#123f3c', iron: '#57524d', 'leather:gasket': '#1a1513', 'leather:cable': '#17181a', 'steel:bolt': '#6d6863', enamel: '#a9b0ae', 'enamel:plate': '#d9a520', 'glass:lamp': '#a8120a' };
/** Simple shapes (pipes) with a worn look; `shade` darkens them like dirt in a corner. */
export function plain(geo, look, color, shade = 1) { const n = geo.attributes.position.count, w = new Uint8Array(n * 4), t = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) w[i * 4] = 255 * shade; geo.setAttribute('wear', new THREE.BufferAttribute(w, 4, true)); geo.setAttribute('tone', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(t, 4), 3, 0, true)); const m = new THREE.Mesh(geo, worn(look, color, 1000)); m.castShadow = m.receiveShadow = true; return m; }
export const hasModel = (n) => !!INDEX[n];

const ball = new THREE.SphereGeometry(1, 40, 30);
/** An eye that looks along -z: wet white, coloured iris with fibres, dark ring and pupil */
export function eyeball(color) {
  const key = 'eye' + color; let m = cache.get(key); if (!m) { m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }); m.customProgramCacheKey = () => 'eyeball'; m.onBeforeCompile = (s) => { useNoise(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vE; ${NOISE}`).replace('#include <map_fragment>', `{ vec3 e=normalize(vE); float r=acos(clamp(-e.z,-1.,1.)), a=atan(e.y,e.x), I=.5; vec3 w=mix(vec3(.8,.77,.73),vec3(.62,.4,.35),smoothstep(.75,1.35,r)); float f=n3(vec3(cos(a)*9.,sin(a)*9.,r*3.))*.6+n3(vec3(cos(a)*22.,sin(a)*22.,r*5.))*.4; vec3 i=diffuseColor.rgb*(.45+1.3*f)*(1.1-.5*smoothstep(.2,.48,r))+vec3(.12,.07,.02)*smoothstep(.34,.2,r); i*=1.-.75*smoothstep(.41,.49,r); i=mix(vec3(.006),i,smoothstep(.185,.215,r)); vec3 c=mix(i,w,smoothstep(.475,.515,r)); c*=mix(.45,1.,smoothstep(.34,.02,e.y)); diffuseColor.rgb=c; }`); }; cache.set(key, m); } const o = new THREE.Mesh(ball, m); return o;
}
