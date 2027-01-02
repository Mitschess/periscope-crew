// Soft contact shadows from the depth picture: dark corners behind pipes, under benches, between fingers. Half size, then smoothed along surfaces.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const COMMON = `varying vec2 v; uniform sampler2D tD; uniform mat4 pi; uniform vec2 nf,px; float raw(vec2 u){ return texture2D(tD,u).x; }
  float lin(float d){ return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); } vec3 pos(vec2 u){ u=(floor(u/px+.25)+.5)*px; float d=raw(u);   /* the middle of the dot, or flat walls get stripes */ vec4 q=pi*vec4(vec3(u,d)*2.-1.,1.); return q.xyz/q.w; }`;
export class ContactShadow extends Pass {
  constructor(camera, radius = 0.34, power = 1.35) {
    super(); this.camera = camera; this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); const shared = this.u = { tD: { value: null }, pi: { value: camera.projectionMatrixInverse }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, rad: { value: radius }, scale: { value: 1 } };
    this.a = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: shared, vertexShader: VS, fragmentShader: `${COMMON} uniform float rad,scale;
      void main(){ float d0=raw(v); if(d0>=1.){ gl_FragColor=vec4(1.); return; } vec3 P=pos(v), r=pos(v+vec2(px.x,0.))-P, l=P-pos(v-vec2(px.x,0.)), u=pos(v+vec2(0.,px.y))-P, d=P-pos(v-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
        float R=min(rad*scale/-P.z,.16), an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, o=0.; vec2 asp=vec2(px.x/px.y,1.);
        for(int i=0;i<14;i++){ float k=(float(i)+.5)/14., a=an+float(i)*2.39996; vec3 q=pos(v+vec2(cos(a),sin(a))*asp*R*k*k)-P; float len=length(q); o+=max(dot(q/max(len,1e-4),n)-.09,0.)*smoothstep(1.,.25,len/rad); }
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.7,0.,1.)),1.); }` }));
    this.b = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, tC: { value: null }, tA: { value: this.rt.texture }, power: { value: power } }, vertexShader: VS, fragmentShader: `${COMMON} uniform sampler2D tC,tA; uniform float power;
      void main(){ vec4 c=texture2D(tC,v); float z=lin(raw(v)), s=0., w=0.; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 u=v+(vec2(x,y)+.5)*px*2.; float k=max(1e-3,1.-abs(lin(raw(u))-z)/(.02+z*.02)); s+=texture2D(tA,u).x*k; w+=k; }
        float o=pow(s/w,power), lum=dot(c.rgb,vec3(.3,.6,.1)); o=mix(o,1.,smoothstep(.55,1.4,lum)); gl_FragColor=vec4(c.rgb*mix(vec3(o*1.04,o,o*.97)*o,vec3(1.),o),c.a); }` }));
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.u.px.value.set(1 / w, 1 / h); }
  render(renderer, out, src) {
    const c = this.camera, u = this.u; u.tD.value = src.depthTexture; u.nf.value.set(c.near, c.far); u.pi.value = c.projectionMatrixInverse; u.scale.value = 0.5 * c.projectionMatrix.elements[5];
    renderer.setRenderTarget(this.rt); this.a.render(renderer); this.b.material.uniforms.tC.value = src.texture; renderer.setRenderTarget(this.renderToScreen ? null : out); this.b.render(renderer);
  }
}
