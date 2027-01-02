// Rain: falling drops around the eye and the small splashes they make on the sea. Everything moves on the graphics card, the processor only sets a few numbers.
import * as THREE from 'three';
import { seaCore, seaUniforms } from './water.js';
const BOX = [24, 16, 24], N = 9000, S = 900, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const quads = (n, seeds) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4)); g.instanceCount = 0; return g; };
export class Rain {
  constructor(scene) {
    const U = this.U = { ...seaUniforms, eye: { value: new THREE.Vector3() }, fall: { value: new THREE.Vector3() }, went: { value: new THREE.Vector3() }, near: { value: 0.5 }, k: { value: 0 }, px: { value: 0.001 }, tint: { value: new THREE.Color() }, time: { value: 0 } }, mesh = (g, vs, fs) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: fs + OUT + '}' })); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); return m; };
    this.drops = mesh(quads(N), `uniform vec3 eye,fall,went; uniform float near,px; attribute vec4 a; varying vec2 v; varying float o;
      void main(){ vec3 B=vec3(${BOX.map((q) => q.toFixed(1))}), c=mod(a.xyz*B+went*(.88+.24*a.w)-eye,B)-.5*B, p=eye+c; float d=length(c); vec3 dir=normalize(fall); vec3 side=normalize(cross(dir,normalize(c)+1e-4)); float w=max(.0016+.0014*a.w,d*px), L=length(fall)*(.022+.016*a.w);
        v=vec2(position.x,position.y); o=smoothstep(near,near+1.2,d)*(1.-smoothstep(7.5,12.,d))*min(1.,(.0016+.0014*a.w)/(d*px)+.25); gl_Position=projectionMatrix*viewMatrix*vec4(p+side*position.x*w+dir*(position.y-.5)*L,1.); }`,
    `uniform vec3 tint; uniform float k; varying vec2 v; varying float o; void main(){ float e=(1.-v.x*v.x)*smoothstep(0.,.35,v.y)*smoothstep(1.,.75,v.y); gl_FragColor=vec4(tint,e*o*(.42+.25*k));`);
    this.rings = mesh(quads(S), `${seaCore} uniform vec3 eye; uniform float time; attribute vec4 a; varying vec2 v; varying float o;
      float h(float n){ return fract(sin(n)*43758.5453); }
      void main(){ float q=time*(2.1+a.w)+a.z*7., i=floor(q), f=fract(q); vec2 B=vec2(44.), c=mod(vec2(h(i*1.7+a.x*91.),h(i*2.3+a.y*57.))*B-eye.xz,B)-.5*B, p=eye.xz+c; float y=seaWaves(p), d=length(vec3(c.x,y-eye.y,c.y)), s=.035+.05*a.w; vec3 r=normalize(vec3(c.y,0.,-c.x)+1e-4);
        v=vec2(position.x,position.y); o=(1.-f)*(1.-smoothstep(12.,21.,d))*smoothstep(.6,2.,d); gl_Position=projectionMatrix*viewMatrix*vec4(vec3(p.x,y-.01,p.y)+r*position.x*s*(.5+f)+vec3(0.,position.y*s*(1.2+2.4*f*(1.-f)*2.),0.),1.); }`,
    `uniform vec3 tint; varying vec2 v; varying float o; void main(){ float x=abs(v.x), e=(1.-smoothstep(.0,.16,abs(x-.25-.55*v.y)))*(1.-v.y)+(1.-smoothstep(.0,.3,length(vec2(x*1.6,v.y*1.3))))*.7; gl_FragColor=vec4(tint*1.15,e*o*.6);`);
  }
  /** near: nothing closer than this (the eye may be in a room), 0: no rain where we are */
  update(dt, t, env, cam, near) {
    const k = env.rain || 0, on = near > 0 && k > 0.02 && cam.position.y > -0.5, U = this.U; this.drops.visible = this.rings.visible = on; if (!on) return;
    const gust = 1 + 0.35 * Math.sin(t * 0.37) * Math.sin(t * 0.11); U.fall.value.set(-2.6 * (0.4 + k) * gust, -8.6, -1.5 * (0.4 + k) * gust); U.went.value.addScaledVector(U.fall.value, dt); for (const [i, c] of ['x', 'y', 'z'].entries()) if (Math.abs(U.went.value[c]) > 1e4) U.went.value[c] %= BOX[i];
    U.eye.value.copy(cam.position); U.near.value = near; U.k.value = k; U.time.value = t % 3600; U.px.value = Math.tan(cam.fov * Math.PI / 360) / env.r.domElement.height * 1.15; U.tint.value.copy(env.mood.hor).multiplyScalar(1.12); this.drops.geometry.instanceCount = Math.round(N * Math.min(1, 0.12 + k)); this.rings.geometry.instanceCount = cam.position.y < 9 ? Math.round(S * Math.min(1, k * 1.1)) : 0;
  }
}
