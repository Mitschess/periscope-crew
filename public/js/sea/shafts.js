// Shafts of sunlight and the shadow our hull throws into the water, worked out once per frame in a small picture (an eighth of the screen each way).
// Its four channels hold the light gathered up to four distances, so every material can look up the amount that lies in front of it.
import * as THREE from 'three';
import { SEA, seaMap, seaUniforms, seaCore } from './water.js';
import { CAUSTIC } from './waves.js';
export class Shafts {
  constructor(renderer, scene, net) {
    this.r = renderer; this.rt = new THREE.WebGLRenderTarget(240, 135, { type: THREE.HalfFloatType, depthBuffer: false }); this.on = false; this.cam = new THREE.Camera(); this.u = { uSea: seaUniforms.uSea, net: { value: net }, inv: { value: new THREE.Matrix4() }, rot: { value: new THREE.Matrix4() } };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(v,0.,1.); }', fragmentShader: `${seaCore} uniform sampler2D net; uniform mat4 inv,rot; varying vec2 v;
      // every shaft runs parallel to the sun, so a view ray becomes a line across the caustic picture and the anisotropic filter integrates along it
      void main(){ vec4 h=inv*vec4(v,1.,1.); vec3 d=normalize(mat3(rot)*(h.xyz/h.w)), L=uSea[4].xyz; float z=max(-seaCam.y,0.), K=uSea[1].g, c=uSea[2].g, sum=0., t0=0., S=${CAUSTIC}.; vec2 bend=L.xz/L.y, q0=seaCam.xz+bend*z, dq=d.xz-bend*d.y; float ld=length(dq); vec2 side=vec2(-dq.y,dq.x)/max(ld,1e-3); vec4 o;
        for(int j=0;j<4;j++){ float t1=uSea[11].z*(j==0?.15:j==1?.35:j==2?.63:1.), dt=(t1-t0)/4.; for(int i=0;i<4;i++){ float t=t0+dt*(float(i)+.5), y=z-d.y*t; if(y<0.) continue; vec2 q=(q0+dq*t)/S; float wd=max(.8+t*.014+y*.018,ld*dt*.14);
            float s=textureGrad(net,q,dq*dt/S,side*wd/S).r*(.35+1.3*seaPatch(q*S)); sum+=((s-1.)*exp(-y*.022)*min(1.,y*.25)-(1.-seaShade(seaCam+d*t,.05))*1.1)*exp(-c*t-K*y)*dt; } o[j]=sum; t0=t1; }
        float m=max(dot(d,L),0.); gl_FragColor=o*c*(.45+1.3*m*m); }` })); this.quad.frustumCulled = false; seaMap[1] = this.rt.texture; SEA[46] = 92;
    scene.onBeforeRender = (r, s, cam, target) => this.draw(cam, target);
  }
  draw(cam, target) {
    const r = this.r, w = target ? target.width : r.domElement.width, h = target ? target.height : r.domElement.height; SEA[44] = 1 / w; SEA[45] = 1 / h; if (!this.on || SEA[11] < 0.002) { SEA[47] = 0; return; } SEA[47] = 1;
    const a = Math.ceil(w / 6), b = Math.ceil(h / 6); if (this.rt.width !== a || this.rt.height !== b) this.rt.setSize(a, b); this.u.inv.value.copy(cam.projectionMatrixInverse); this.u.rot.value.copy(cam.matrixWorld); r.setRenderTarget(this.rt); r.render(this.quad, this.cam); r.setRenderTarget(target);
  }
}
