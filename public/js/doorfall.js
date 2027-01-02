// Water pouring through an open door, from the fuller room into the other one.
import * as THREE from 'three';
import { DOOR_HALF } from '/shared/world.js';
import { SILL } from '/shared/flood.js';
const VS = `varying vec2 v; varying vec3 n,e; uniform float t,y0,y1,dr,rc; void main(){ v=uv; float u=uv.y, e0=abs(uv.x*2.-1.); float run=u*rc, y=mix(y0,y1,u*u);
  y+=(sin(uv.x*17.+t*9.-u*14.)*.5+sin(uv.x*41.-t*15.+u*9.)*.3)*.018*(.3+u)-e0*e0*.05*(1.-u); vec3 p=vec3(position.x*(1.+.16*u),y,dr*(run-.05)); vec4 m=modelViewMatrix*vec4(p,1.); e=-normalize(m.xyz); n=normalize(normalMatrix*normalize(vec3(0.,rc,dr*2.*u*max(.05,y0-y1)))); gl_Position=projectionMatrix*m; }`;
const FS = `varying vec2 v; varying vec3 n,e; uniform float t,a0,sd; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ float s=sqrt(v.y)*2.6-t*2.9+sd; float m=vn(vec2(v.x*9.,s*1.1))*.45+vn(vec2(v.x*21.,s*2.3+7.))*.33+vn(vec2(v.x*47.,s*5.+3.))*.22; float foam=smoothstep(.62-.34*v.y,.84-.3*v.y,m); float r=pow(1.-abs(dot(normalize(n),normalize(e))),2.);
  vec3 c=mix(vec3(.02,.075,.085),vec3(.1,.24,.26),smoothstep(.3,.7,m)); c=mix(c,vec3(.55,.66,.67),clamp(foam*.9+r*.35,0.,1.)); float side=smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x); gl_FragColor=vec4(c,a0*side*(.82+.18*foam)*smoothstep(1.,.9,v.y+(m-.5)*.25)); #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`.replace(' #include <tone', '\n  #include <tone');
export class DoorFall {
  constructor(scene, z, t, soft) {
    this.g = new THREE.Group(); this.g.position.z = z; this.g.visible = false; scene.add(this.g); this.q = 0; this.t = 0; const U = this.u = { t, y0: { value: 0 }, y1: { value: 0 }, dr: { value: 1 }, rc: { value: 0.3 }, a0: { value: 0 } };
    for (const sd of [0, 4.7]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_HALF * 1.92, 1, 20, 18), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, sd: { value: sd } }, vertexShader: VS, fragmentShader: FS })); m.frustumCulled = false; m.renderOrder = 3; if (sd) m.position.y = -0.025; this.g.add(m); }
    this.mist = Array.from({ length: 9 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#c3d4d6', transparent: true, opacity: 0, depthWrite: false, rotation: i * 1.7 })); this.g.add(s); return s; });
  }
  /** a, b: water height forward and aft of the door. Gives how hard it runs, 0..1. */
  update(dt, open, a, b) {
    const d = Math.abs(a - b), top = Math.max(a, b), want = open && top > SILL + 0.005 ? Math.min(1, Math.max(0, d - 0.02) * 2.2) : 0; this.q += (want - this.q) * Math.min(1, dt * (want > this.q ? 5 : 8)); const q = this.q; this.g.visible = q > 0.02; if (!this.g.visible) return 0; this.t += dt;
    const U = this.u, low = Math.min(a, b), crest = SILL + (top - SILL) * 0.72, drop = Math.max(0.02, crest - low), dir = a > b ? 1 : -1, rc = Math.min(1.7, 0.12 + Math.sqrt(2 * 9.8 * Math.max(0.01, d)) * 0.55 * Math.sqrt(2 * drop / 9.8)); U.y0.value = crest; U.y1.value = Math.max(0.005, low); U.dr.value = dir; U.rc.value = rc; U.a0.value = Math.min(1, q * 3);
    this.mist.forEach((m, i) => { const u = (this.t * 1.1 + i / 9) % 1, x = Math.sin(i * 2.4) * DOOR_HALF; m.position.set(x * (1 + u * 0.5), low + 0.04 + Math.sin(u * 3) * 0.22 * q, dir * (rc * 0.92 + u * 0.55)); m.scale.setScalar(0.14 + u * 0.5); m.material.opacity = 0.34 * q * (1 - u) * Math.min(1, u * 6); });
    return q;
  }
}
