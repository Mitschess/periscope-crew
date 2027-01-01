// Small waves. A real wave spectrum is turned into two tiles of moving sea every frame (inverse FFT on the graphics card), then light is sent through it for the caustics.
// The long swell stays the sum of sines in shared/world.js, which the server also knows; these tiles only add what is shorter than about 25 m.
import * as THREE from 'three';
import { rnd } from '../kit.js';
import { seaMap } from './water.js';
export const TILE = [83, 11.3], CAUSTIC = 83; const N = 256;
const VS = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera(); quad.frustumCulled = false;
const K = `const float TAU=6.2831853; ivec2 P=ivec2(gl_FragCoord.xy); int tile=P.x/${N}; vec2 n=vec2(P.x%${N},P.y); n-=step(${N / 2}.,n)*${N}.; vec2 k=TAU*n/(tile==0?${TILE[0]}.:${TILE[1]});`;

export class Waves {
  constructor(renderer) {
    this.r = renderer; renderer.getContext().getExtension('EXT_color_buffer_float'); const r = rnd(4711), g = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.28318 * r()), h0 = new Float32Array(N * 2 * N * 4);
    for (let t = 0; t < 2; t++) { // random waves, each running mostly with the wind; slope is shared evenly between wave lengths
      const L = TILE[t], A = new Float32Array(N * N * 2), lo = 6.283 / [26, 1.9][t], hi = 6.283 / [1.3, 0.11][t]; let sum = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = 6.28318 * (i < N / 2 ? i : i - N) / L, y = 6.28318 * (j < N / 2 ? j : j - N) / L, k = Math.hypot(x, y); if (k < 1e-4) continue; const c = -(x * 0.86 + y * 0.51) / k, d = (c > 0 ? 0.14 + c * c : 0.14), q = Math.pow(k, -2) * Math.sqrt(d) * Math.min(1, (k / lo) ** 3) * Math.exp(-((k / hi) ** 4)), o = (j * N + i) * 2; A[o] = g() * q; A[o + 1] = g() * q; sum += k * k * q * q * 4; }
      const s = [0.115, 0.1][t] / Math.sqrt(sum / 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 2, m = (((N - j) % N) * N + ((N - i) % N)) * 2, d = (j * N * 2 + i + t * N) * 4; h0[d] = A[o] * s; h0[d + 1] = A[o + 1] * s; h0[d + 2] = A[m] * s; h0[d + 3] = -A[m + 1] * s; }
    }
    const tex = new THREE.DataTexture(h0, N * 2, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    const rt = () => new THREE.WebGLRenderTarget(N * 2, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.a = rt(); this.b = rt();
    const out = (n, o) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, ...o });
    this.big = [out(N, { anisotropy: 8 }), out(N, { anisotropy: 8 })]; this.small = out(N, { anisotropy: 8 }); this.net = out(1024, { anisotropy: 8, format: THREE.RedFormat }); this.flip = 0; this.uBig = { value: this.big[0].texture }; this.uSmall = { value: this.small.texture }; seaMap[0] = this.net.texture;
    const pass = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'precision highp float; precision highp sampler2D;' + f, depthTest: false, depthWrite: false });
    this.start = pass({ h: { value: tex }, t: { value: 0 } }, `uniform sampler2D h; uniform float t; vec2 mul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
      void main(){ ${K} float q=length(k); if(q<1e-4){ gl_FragColor=vec4(0.); return; } vec4 s=texelFetch(h,P,0); float w=mod(sqrt(9.81*q*(1.+q*q*7.4e-5))*t,TAU); vec2 e=vec2(cos(w),-sin(w)), H=mul(s.xy,e)+mul(s.zw,vec2(e.x,-e.y)); gl_FragColor=vec4(vec2(-H.y,H.x)*k.x-H*k.y, H+vec2(-H.y,H.x)*q); }`);
    this.step = pass({ s: { value: null }, n: { value: 2 }, v: { value: 0 } }, `uniform sampler2D s; uniform int n,v;
      void main(){ ivec2 P=ivec2(gl_FragCoord.xy); int o=v==0?(P.x/${N})*${N}:0, i=v==0?P.x%${N}:P.y, e=(i/n)*(n/2)+i%(n/2), f=e+${N / 2}; vec4 a=texelFetch(s,v==0?ivec2(o+e,P.y):ivec2(P.x,e),0), b=texelFetch(s,v==0?ivec2(o+f,P.y):ivec2(P.x,f),0); float w=6.2831853*float(i%n)/float(n); vec2 t=vec2(cos(w),sin(w)); gl_FragColor=a+vec4(b.x*t.x-b.y*t.y,b.x*t.y+b.y*t.x,b.z*t.x-b.w*t.y,b.z*t.y+b.w*t.x); }`);
    // slope, height and foam. Foam is born where the water piles up and then melts away slowly, so it is left behind by the crest
    this.end = pass({ s: { value: null }, o: { value: 0 }, old: { value: null }, dt: { value: 0 }, amp: { value: 1 } }, `uniform sampler2D s,old; uniform int o; uniform float dt,amp;
      void main(){ ivec2 P=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(s,P+ivec2(o*${N},0),0); float f=0.; if(o==0) f=max(texelFetch(old,P,0).a*exp(-dt*.55),smoothstep(1.9,3.6,a.w/.115+(amp-1.)*.75)); gl_FragColor=vec4(a.xyz,f); }`);
    const G = 300, pos = [], idx = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i / G * 1.08 - 0.04, j / G * 1.08 - 0.04, 0); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i; idx.push(a, a + 1, a + G + 1, a + 1, a + G + 2, a + G + 1); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setIndex(idx);
    // every patch of surface throws its light onto the water below: where patches crowd together it gets bright
    this.lens = new THREE.Mesh(g2, new THREE.ShaderMaterial({ uniforms: { a: this.uBig, k: { value: 1 } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true,
      vertexShader: `uniform sampler2D a; uniform float k; varying vec2 o; void main(){ vec2 u=position.xy; o=u; vec2 s=textureLod(a,u,0.).xy+textureLod(a,u*2.+.3,1.).xy*.3; gl_Position=vec4((u+s*k)*2.-1.,0.,1.); }`,
      fragmentShader: 'varying vec2 o; void main(){ vec2 x=dFdx(o),y=dFdy(o); gl_FragColor=vec4(min(abs(x.x*y.y-x.y*y.x)*1048576.,14.),0.,0.,1.); }' })); this.lens.frustumCulled = false;
  }
  draw(m, to) { quad.material = m; this.r.setRenderTarget(to); this.r.render(quad, cam); }
  update(dt, time, amp) {
    const r = this.r, old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; let a = this.a, b = this.b; this.start.uniforms.t.value = time; this.draw(this.start, a);
    const u = this.step.uniforms; for (let v = 0; v < 2; v++) for (let n = 2; n <= N; n *= 2) { u.s.value = a.texture; u.n.value = n; u.v.value = v; this.draw(this.step, b); [a, b] = [b, a]; }
    const e = this.end.uniforms, was = this.big[this.flip]; this.flip ^= 1; e.s.value = a.texture; e.old.value = was.texture; e.dt.value = dt; e.amp.value = amp; e.o.value = 0; this.draw(this.end, this.big[this.flip]); e.o.value = 1; this.draw(this.end, this.small); this.uBig.value = this.big[this.flip].texture;
    this.lens.material.uniforms.k.value = 0.25 * 11 / CAUSTIC * (0.7 + 0.3 * amp); r.autoClear = true; const c = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.net); r.render(this.lens, cam); r.setClearColor(c, al); r.autoClear = auto; r.setRenderTarget(old);
  }
}
