// What you see around the boat under water: drifting plankton, a real sea floor with ripples, rocks and plants, and shoals of fish.
import * as THREE from 'three';
import { BASE, PORTS, groundHeight } from '/shared/world.js';
import { rnd, noise, mergeGeometries } from '../kit.js';
import { SEA, seaUniforms, seaCore, seaFrag } from './water.js';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', G = 128, CELL = 2.4, HALF = G * CELL / 2 - 4;
const wrapTo = 'vec2 wrapTo(vec2 p,vec2 c,float s){ return p+floor((c-p)/s+.5)*s; }';
const ground = `uniform highp sampler2D uGH; uniform vec2 uOrg; float gh(ivec2 i){ return texelFetch(uGH,ivec2(mod(vec2(i),${G}.)),0).r; }
  float floorAt(vec2 p){ vec2 q=clamp(p/${CELL},uOrg,uOrg+${G - 2}.),f=fract(q); ivec2 i=ivec2(floor(q)); return mix(mix(gh(i),gh(i+ivec2(1,0)),f.x),mix(gh(i+ivec2(0,1)),gh(i+ivec2(1,1)),f.x),f.y); }
  float wild(vec2 p){ float w=1.; ${Object.values(PORTS).map((P) => `{ vec2 q=p-vec2(${P.x.toFixed(2)},${P.z.toFixed(2)}); if(dot(q,q)<180000.){ float x=q.x*(${P.c.toFixed(5)})+q.y*(${P.n.toFixed(5)}), z=abs(-q.x*(${P.n.toFixed(5)})+q.y*(${P.c.toFixed(5)})-${BASE.mid}.); w*=1.-smoothstep(${BASE.x0}.,-215.,x)*(1.-smoothstep(292.,${BASE.half}.,z)); } }`).join(' ')} return w; }`;
const shade = `uniform vec3 uSunC; uniform sampler2D uWav; vec3 lightAt(vec3 W,vec3 n){ vec3 L=uSea[4].xyz; return uSunC*max(dot(n,L),0.)*seaSun(W)*seaShade(W,.06)*.318+uSea[3].rgb*(1.1+.9*n.y)*(.35+.65*seaShade(W,.5)); }`;

export class SeaLife {
  constructor(scene, wav, shape) { this.shape = shape;
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); const U = this.U = { ...seaUniforms, uGH: { value: null }, uOrg: { value: new THREE.Vector2(1e9, 0) }, uSunC: { value: new THREE.Color() }, uWav: { value: wav }, uPx: { value: 900 } };
    this.h = new Float32Array(G * G); const t = U.uGH.value = new THREE.DataTexture(this.h, G, G, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; this.top = -999; this.check = 0;
    this.plankton(); this.floor(); this.plants(); this.fish();
  }
  mesh(g, u, vs, fs, o = {}) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, ...o })); m.frustumCulled = false; this.group.add(m); return m; }

  // Specks stay where they are in the water and wrap around the camera, so the speed of the boat shows. Three layers: dust close by, flakes, and far haze.
  plankton() {
    const n = 5200, r = rnd(9), a = new Float32Array(n * 3), b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r(); a[i * 3 + 1] = r(); a[i * 3 + 2] = r(); const k = i < 1700 ? 0 : i < 3900 ? 1 : 2; b[i * 3] = [13, 42, 96][k]; b[i * 3 + 1] = [0.006, 0.016, 0.03][k] * (0.5 + 1.6 * r() ** 3); b[i * 3 + 2] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('k', new THREE.BufferAttribute(b, 3));
    const m = this.snow = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false, vertexShader: `${seaCore} uniform float uPx; attribute vec3 k; varying vec4 c; varying float w; void main(){ float S=k.x; vec3 p=position*S; p+=vec3(sin(seaT*.21+k.z*40.)+seaT*.14,-seaT*(.05+.07*k.z)+.5*sin(seaT*.3+k.z*19.),cos(seaT*.17+k.z*70.)-seaT*.05)*min(1.,S*.05); p+=floor((seaCam-p)/S+.5)*S;
      vec3 r=p-seaCam; float s=length(r); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; float px=k.y*uPx/max(-q.z,.05), blur=px>7.?min(1.,40./(px*px)):1.; gl_PointSize=clamp(px,1.3,16.); float a=min(1.,px*px/1.7)*blur*smoothstep(.25,.9,s)*smoothstep(S*.5,S*.3,s); if(p.y>-.15) a=0.; vec3 d=r/s;
      c=vec4(uSea[3].rgb*seaDay(-p.y)*(2.6+2.5*max(dot(d,uSea[4].xyz),0.))+uSea[3].g*seaDay(-p.y).g*.5,a*(.3+.5*k.z)*exp(-uSea[2].g*s*1.5)); w=k.z; }`,
      fragmentShader: `varying vec4 c; varying float w; void main(){ vec2 p=gl_PointCoord-.5; float a=w*6.28; p=mat2(cos(a),sin(a),-sin(a),cos(a))*p; p.y*=1.+w*.9; float e=smoothstep(.5,.12,length(p)); gl_FragColor=vec4(c.rgb,c.a*e); ${OUT} }` })); m.frustumCulled = false; m.renderOrder = 3; this.group.add(m);
  }

  floor() {
    const pos = [], idx = []; for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) pos.push(i, 0, j); for (let j = 0; j < G - 2; j++) for (let i = 0; i < G - 2; i++) { const a = j * (G - 1) + i; idx.push(a, a + G - 1, a + 1, a + 1, a + G - 1, a + G); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.bed = this.mesh(g, this.U, `${ground} varying vec3 W; varying vec3 N; void main(){ ivec2 i=ivec2(uOrg)+ivec2(position.xz); float h=gh(i); ivec2 lo=max(ivec2(uOrg),i-1), hi=min(ivec2(uOrg)+${G - 1},i+1); N=vec3((gh(ivec2(lo.x,i.y))-gh(ivec2(hi.x,i.y)))/float(hi.x-lo.x),${CELL},(gh(ivec2(i.x,lo.y))-gh(ivec2(i.x,hi.y)))/float(hi.y-lo.y)); W=vec3(float(i.x)*${CELL},h,float(i.y)*${CELL}); gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }`,
      `${seaCore}${seaFrag}${shade} varying vec3 W; varying vec3 N; void main(){ if(W.y>-.6) discard; vec3 n=normalize(N), r=W-seaCam; float s=length(r); vec2 p=W.xz;
        vec4 w1=texture2D(uWav,p/47.), w2=texture2D(uWav,p/9.1), w3=texture2D(uWav,p/2.3); float steep=smoothstep(.93,.7,n.y+(w1.a-.4)*.12); if(steep>.02){ vec2 w=vec2((W.x+W.z)*.7,W.y*1.25); w1=mix(w1,texture2D(uWav,w/31.),steep); w2=mix(w2,texture2D(uWav,w/7.3),steep); w3=mix(w3,texture2D(uWav,w/1.9),steep); } float fine=exp(-s*.03), mid=exp(-s*.012), wet=smoothstep(-4.,-1.,W.y);
        // sand ripples: crooked crests, a few hand widths apart, broken up by patches of gravel
        vec2 rd=normalize(vec2(.8,.6)+w1.rg*.14); float ph=dot(p,rd)*5.2+w1.b*3.4+w2.b*1.1, patchy=smoothstep(.25,.6,w1.a+w2.a*.25)*(1.-steep)*smoothstep(1.6,.5,fwidth(ph)), cr=sin(ph), rip=pow(.5+.5*cr,1.6);
        n.xz-=rd*cos(ph)*.34*patchy*fine; n.xz-=(w2.rg*.13+w3.rg*.17*fine)*(1.+steep*2.2); n=normalize(n);
        vec3 sand=vec3(.19,.165,.12), mud=vec3(.09,.085,.065), rock=vec3(.115,.11,.10); vec3 a=mix(sand,mud,smoothstep(.35,.75,w1.a*.6+w2.a*.5)); a*=mix(1.,.62+.6*rip,patchy*fine); a=mix(a,a*(.55+.9*w3.a),.6*mid); a=mix(a,vec3(.36,.34,.29),step(.86,w3.a)*fine*.5*(1.-steep)); a=mix(a,rock*(.6+.9*w2.a),max(steep,wet*smoothstep(.3,.6,w1.a)));
        float weed=smoothstep(.45,.7,w1.a*.55+w2.a*.55)*smoothstep(-30.,-12.,W.y)*.75; a=mix(a,vec3(.045,.075,.03),weed);
        gl_FragColor=vec4(seaFog(a*lightAt(W,n),W,vec3(0.),0.),1.); ${OUT} }`); this.bed.visible = false;
    // rocks, sitting on the same height picture
    const r = rnd(31), rg = new THREE.IcosahedronGeometry(1, 4), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 0.6 + 0.62 * noise(x * 1.5 + y + 40, z * 1.5 - y + 40, 4096, 6) + 0.22 * noise(x * 5 + 40, z * 5 + y * 4 + 40, 4096, 7); rp.setXYZ(i, x * k, y * k * 0.72, z * k); } rg.computeVertexNormals();
    const ig = new THREE.InstancedBufferGeometry(); ig.index = rg.index; ig.setAttribute('position', rp); ig.setAttribute('normal', rg.attributes.normal); const n = 420, a = new Float32Array(n * 4); let cx = 0, cz = 0; for (let i = 0; i < n; i++) { if (i % 6 === 0) { cx = r(); cz = r(); } const big = i % 6 === 0; a.set([cx + (r() - 0.5) * 0.06, cz + (r() - 0.5) * 0.06, r() * 6.28, big ? 1 + r() * r() * 3.4 : 0.18 + r() * 0.7], i * 4); } ig.setAttribute('k', new THREE.InstancedBufferAttribute(a, 4)); ig.instanceCount = n;
    this.rocks = this.mesh(ig, this.U, `${ground}${wrapTo} uniform vec4 uSea[12]; attribute vec4 k; varying vec3 W,N; void main(){ float c=cos(k.z),s=sin(k.z); mat2 m=mat2(c,s,-s,c); vec2 o=wrapTo(k.xy*250.,uSea[9].xz,250.); float h=floorAt(o); vec3 p=position*k.w; p.xz=m*p.xz*vec2(1.,1.3); N=normal; N.xz=m*N.xz; W=vec3(o.x+p.x,h-k.w*.16+p.y,o.y+p.z); gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); if(h>-4.) gl_Position=vec4(0.,0.,-2.,1.); }`,
      `${seaCore}${seaFrag}${shade} varying vec3 W,N; void main(){ vec4 w1=texture2D(uWav,W.xz/3.1+W.y*.13), w2=texture2D(uWav,W.zy/1.3); vec3 n=normalize(normalize(N)+vec3(w1.r,w2.r*.5,w1.g)*.22); float top=smoothstep(.1,.8,n.y); vec3 a=mix(vec3(.075,.072,.066),vec3(.14,.13,.105),w1.a)*(.55+.8*w2.a); a=mix(a,mix(vec3(.05,.075,.032),vec3(.16,.07,.08),step(.62,w2.a)),top*.55*smoothstep(-34.,-10.,W.y)); a=mix(a,vec3(.2,.18,.14),top*.35); gl_FragColor=vec4(seaFog(a*lightAt(W,n),W,vec3(0.),0.),1.); ${OUT} }`); this.rocks.visible = false;
  }

  // Kelp reaches for the light in water up to 30 m deep, seagrass grows in the shallows. Both lean with the swell.
  plants() {
    const r = rnd(17), make = (n, size, w, hgt, seg, blades, lo, hi, tall) => {
      const pos = [], idx = []; for (let b = 0; b < blades; b++) for (let i = 0; i <= seg; i++) for (const s of [-1, 1]) { pos.push(s, i / seg, b); if (i < seg && s < 0) { const q = pos.length / 3 - 1; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r(), r(), r(), 0.55 + r() * 0.45], i * 4); g.setAttribute('k', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      const m = this.mesh(g, this.U, `${ground}${wrapTo}${seaCore} uniform sampler2D uWav; attribute vec4 k; varying vec3 W; varying vec3 v; void main(){ vec2 o=wrapTo(k.xy*${size}.,seaCam.xz,${size}.); float h=floorAt(o), grow=smoothstep(.3,.55,textureLod(uWav,o/53.,2.).a+.15*k.z)*smoothstep(${hi}.,${hi}.-3.,h)*smoothstep(${lo}.,${lo}.+6.,h)*smoothstep(${size / 2}.,${(size * 0.36).toFixed(1)},length(o-seaCam.xz))*wild(o)*smoothstep(${w > 0.1 ? '3.5,9.' : '.5,2.'},distance(vec3(o.x,min(seaCam.y,h+${hgt.toFixed(1)}),o.y),seaCam)), b=position.z, y=position.y, H=min(${hgt.toFixed(2)}*k.w,-h*${tall})*grow*(.72+.28*sin(b*7.+k.z*30.)), a=b*2.39996+k.z*6.28;
          vec2 f=vec2(cos(a),sin(a)), root=o+f*${(w * 1.3).toFixed(3)}, sway=vec2(.86,.51)*(sin(seaT*.62+dot(o,vec2(.045,.03))-y*1.7)*.10+.05)+f*(.05+.03*sin(seaT*1.1+b*3.+k.z*50.+y*3.)); vec2 q=root+sway*H*y*(.4+y); float wv=sin(y*${(hgt * 1.5).toFixed(1)}+b*2.+seaT*.7)*.4;
          vec2 ac=vec2(-f.y,f.x); ac=normalize(ac+f*wv); float wid=${w}*(.35+.65*sin(min(y*3.,1.)*1.57))*smoothstep(1.02,.8,y); q+=ac*position.x*wid; W=vec3(q.x,h+H*y*(1.-.06*dot(sway,sway)*20.),q.y); v=vec3(position.x,y,k.z); gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); if(grow<.05) gl_Position=vec4(0.,0.,-2.,1.); }`,
        `${seaCore}${seaFrag}${shade} varying vec3 W; varying vec3 v; void main(){ vec3 a=mix(vec3(.022,.026,.008),${tall === 0.8 ? 'vec3(.105,.078,.018)' : 'vec3(.042,.075,.02)'},v.y*.8+.2*v.z); a*=.75+.5*abs(v.x)-.3*smoothstep(.15,.0,abs(v.x)); gl_FragColor=vec4(seaFog(a*lightAt(W,vec3(.3,.9,.2))*(.35+.75*v.y)*1.5,W,vec3(0.),0.),1.); ${OUT} }`, { side: THREE.DoubleSide }); m.visible = false; return m; };
    this.kelp = make(900, 150, 0.15, 12, 20, 5, -32, -6, 0.8); this.grass = make(9000, 76, 0.02, 1.15, 4, 7, -18, -4, 0.3);
  }

  // Fish follow their leader along one curved path, each at its own place in the shoal, so the whole shoal bends through a turn. They keep clear of the hull.
  fish() {
    const body = new THREE.SphereGeometry(1, 14, 12).toNonIndexed(), p = body.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = (z + 1) / 2, prof = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.8) * 0.94 + 0.06; p.setXYZ(i, p.getX(i) / Math.max(0.08, Math.sqrt(1 - z * z)) * 0.085 * prof, p.getY(i) / Math.max(0.08, Math.sqrt(1 - z * z)) * 0.17 * prof, z * 0.5); } body.deleteAttribute('uv'); body.computeVertexNormals();
    const fin = new THREE.BufferGeometry(), T = [0, 0.02, 0.44, 0, 0.2, 0.68, 0, 0.03, 0.56, 0, -0.02, 0.44, 0, -0.03, 0.56, 0, -0.2, 0.68, 0, 0.02, 0.44, 0, 0.03, 0.56, 0, -0.02, 0.44, 0, 0.13, -0.16, 0, 0.25, 0.0, 0, 0.1, 0.2, 0, -0.12, 0.08, 0, -0.2, 0.2, 0, -0.07, 0.28]; fin.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); fin.setAttribute('normal', new THREE.Float32BufferAttribute(Array(T.length / 3).fill([1, 0, 0]).flat(), 3));
    const f = mergeGeometries([body, fin]), fc = [], fp = f.attributes.position; for (let i = 0; i < fp.count; i++) { const y = fp.getY(i), k = Math.min(1, Math.max(0, y * 9 + 0.35)), s = Math.abs(y - 0.02) < 0.02 ? 0.75 : 1; fc.push((0.5 - k * 0.43) * s, (0.56 - k * 0.45) * s, (0.58 - k * 0.43) * s); } f.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.34, side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { s.uniforms.fT = this.fishT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float fT;').replace('#include <begin_vertex>', 'vec3 transformed=position; float sw=(position.z+.25); transformed.x+=sin(fT*9.+float(gl_InstanceID)*1.7-position.z*5.)*.11*sw*sw;'); }; this.fishT = { value: 0 }; mat.customProgramCacheKey = () => 'fish';
    const r = rnd(5), g = () => (r() + r() + r() - 1.5) / 1.5; this.shoals = [[190, 0.42, 1.5, [4.2, 2.2, 8]], [120, 0.3, 1.2, [3, 1.8, 5]], [34, 0.95, 1.9, [5, 2.4, 9]], [7, 1.9, 1.5, [7, 2.5, 8]]].map(([n, size, v, e]) => ({ n, size, v, rx: 13 + r() * 12, rz: 11 + r() * 10, ph: r() * 6, c: null, one: Array.from({ length: n }, () => [g() * e[0], g() * e[1], g() * e[2], size * (0.8 + r() * 0.4), r() * 6.28, 0.6 + r() * 0.8]) }));
    this.fishes = new THREE.InstancedMesh(f, mat, this.shoals.reduce((s, q) => s + q.n, 0)); this.fishes.frustumCulled = false; this.group.add(this.fishes); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ';
  }
  swim(time, cam, focus, now) {
    this.fishT.value = time; const o = this.o, hy = SEA[30], hx = SEA[24], hz = SEA[25], fx = SEA[26], fz = SEA[27], half = SEA[28], hull = half > 0; let i = 0;
    const at = (q, t, w) => { const a = t * q.v / 17 + q.ph; w[0] = q.c[0] + Math.cos(a) * q.rx + Math.cos(a * 2.3 + 1) * 5; w[1] = q.c[1] + Math.sin(a * 1.7) * 2.2; w[2] = q.c[2] + Math.sin(a) * q.rz + Math.sin(a * 1.9) * 4; return w; }, A = [0, 0, 0], B = [0, 0, 0];
    this.shoals.forEach((q, s) => { const far = q.c ? Math.hypot(q.c[0] - cam.x, q.c[2] - cam.z) : 1e9;
      if (far > 125) { const a = s * 2.4 + (this.turn = (this.turn || 0) + 1.3), d = now || far > 400 ? 24 + s * 9 : 105; q.c = [(now || far > 400 ? focus.x : cam.x) + Math.cos(a) * d, 0, (now || far > 400 ? focus.z : cam.z) + Math.sin(a) * d]; q.y = [5, -6, 9, -9][s]; }
      const want = Math.max(groundHeight(q.c[0], q.c[2]) + 5, Math.min(-6, Math.min(focus.y, -4) + q.y)); q.c[1] = q.c[1] ? q.c[1] + (want - q.c[1]) * 0.01 : want;
      for (const [ox, oy, oz, sz, ph, wob] of q.one) { const t = time - oz / q.v; at(q, t, A); at(q, t + 0.4, B); let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const mx = ox + Math.sin(time * 0.5 * wob + ph) * 0.55, my = oy + Math.sin(time * 0.37 * wob + ph * 2) * 0.4; let x = A[0] - dz * mx, y = A[1] + my, z = A[2] + dx * mx;
        if (hull) { const rx = x - hx, rz = z - hz, al = Math.max(-half, Math.min(half, rx * fx + rz * fz)), ex = rx - fx * al, ey = y - hy, ez = rz - fz * al, d = Math.hypot(ex, ey, ez) || 1; if (d < 9) { const k = (9 - d) * 0.9 / d; x += ex * k; y += ey * k; z += ez * k; } }
        o.position.set(x, Math.min(y, -1.5), z); o.rotation.set(Math.max(-0.4, Math.min(0.4, dy / l)), Math.atan2(-dx, -dz) + Math.sin(time * 0.9 * wob + ph) * 0.13, 0); o.scale.setScalar(sz); o.updateMatrix(); this.fishes.setMatrixAt(i++, o.matrix); } }); this.fishes.instanceMatrix.needsUpdate = true;
  }

  update(dt, time, cam, focus, under, now, sun, px) {
    const U = this.U; U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); U.uPx.value = px; const warm = !this.warm; this.warm = true; this.snow.visible = this.fishes.visible = under || warm;   // the first frame draws everything once, so that nothing has to be compiled during the first dive
   
    if ((this.check -= dt) <= 0 || now) { this.check = 0.4; this.top = -999; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) this.top = Math.max(this.top, groundHeight(cam.x + i * 55, cam.z + j * 55)); }
    const show = warm || this.top > (under ? cam.y - 105 : -30); this.bed.visible = this.rocks.visible = show; this.kelp.visible = this.grass.visible = show && (warm || this.top > -32); SEA[35] = show ? 1 : 0;
    if (show) this.scan(cam); if (under || warm) this.swim(time, cam, focus, now);
  }
  /** Keep the height picture centred on the camera; only the new rows are worked out. */
  scan(cam) {
    const o = this.U.uOrg.value, ox = Math.round(cam.x / CELL) - G / 2, oz = Math.round(cam.z / CELL) - G / 2; SEA[39] = HALF; SEA[40] = (ox + G / 2) * CELL; SEA[41] = (oz + G / 2) * CELL; if (o.x === ox && o.y === oz) return; const px = o.x, pz = o.y; o.set(ox, oz);
    for (let j = oz; j < oz + G; j++) { const row = j >= pz && j < pz + G, b = ((j % G) + G) % G * G; for (let i = ox; i < ox + G; i++) { if (row && i >= px && i < px + G) continue; this.h[b + ((i % G) + G) % G] = this.shape(i * CELL, j * CELL); } } this.U.uGH.value.needsUpdate = true;
  }
}
