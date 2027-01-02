// Sky, sun, sea, islands and the underwater world.
// The sky with its clouds is rendered into a cube map when the weather changes; the sea and every metal surface reflect that map.
import * as THREE from 'three';
import { BASE, PORTS, baseAt, groundHeight, waveHeight } from '/shared/world.js';
import { EDGE, coldAt, shoreMap } from '/shared/coast.js';
import { Land } from './land.js';
const _mid = new THREE.Vector3(), _dir = new THREE.Vector3(), _ax = new THREE.Vector3(), _ay = new THREE.Vector3();
import { rnd, noise, fbm, surface, mergeGeometries } from './kit.js';
import { SEA, seaUniforms, seaCore, seaFrag, glslWaves, glslSlope } from './sea/water.js';
import { Waves, TILE, CAUSTIC } from './sea/waves.js';
import { Shafts } from './sea/shafts.js';
import { SeaLife } from './sea/life.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), W3 = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// One per patrol, in the same order as WEATHER in shared/world.js. Colours are light levels, so they can exceed 1.
// wet: glow of the water just under the surface. day: daylight lost per metre of depth. see: sight lost per metre of distance. ray: shafts of sunlight. dim: how bright the picture is kept under water.
const MOODS = [
  { zen: C('#2b63a8', 0.95), hor: C('#a9c6dc', 1.15), sun: C('#fff1de'), sunI: 4.6, el: 0.72, az: -0.75, cover: 0.40, lit: C('#ffffff', 1.5), shade: C('#7d93a8', 0.95), water: C('#0a3a4c', 0.62), scat: C('#1f8a86', 0.5), fog: 0.00032, exposure: 0.95, glow: 1, night: 0, wet: W3(0.026, 0.235, 0.325), day: W3(0.115, 0.0285, 0.0200), see: W3(0.060, 0.0165, 0.0135), ray: 1, dim: 1 },
  { zen: C('#3b66a0', 0.7), hor: C('#f0b98a', 1.0), sun: C('#ffb36b'), sunI: 4.2, el: 0.2, az: 0.5, cover: 0.5, lit: C('#ffcf9c', 1.35), shade: C('#7a6f86', 0.7), water: C('#0c3342', 0.5), scat: C('#3f8a78', 0.42), fog: 0.0005, exposure: 0.95, glow: 1.5, night: 0, wet: W3(0.060, 0.205, 0.220), day: W3(0.105, 0.0290, 0.0240), see: W3(0.056, 0.0175, 0.0160), ray: 1.15, dim: 1 },
  { zen: C('#67737b', 0.8), hor: C('#98a3a9', 0.9), sun: C('#d5dde2'), sunI: 1.5, el: 0.95, az: 1.1, cover: 0.9, lit: C('#b4bcc0', 1.15), shade: C('#5a656c', 0.85), water: C('#12323a', 0.5), scat: C('#3a6f6c', 0.32), fog: 0.0011, exposure: 1.25, glow: 0.15, night: 0, wet: W3(0.034, 0.125, 0.130), day: W3(0.100, 0.0275, 0.0262), see: W3(0.064, 0.0225, 0.0220), ray: 0.3, dim: 0.85 },
  { zen: C('#2a3a68', 0.5), hor: C('#d98263', 0.72), sun: C('#ff8b55'), sunI: 2.4, el: 0.07, az: 0.35, cover: 0.55, lit: C('#ff9c78', 0.95), shade: C('#4b4560', 0.5), water: C('#0a2433', 0.42), scat: C('#39606a', 0.25), fog: 0.0007, exposure: 1.15, glow: 1.3, night: 0, wet: W3(0.030, 0.064, 0.098), day: W3(0.110, 0.032, 0.0235), see: W3(0.060, 0.0205, 0.0165), ray: 0.8, dim: 0.72 },
  { zen: C('#0b1a33', 0.28), hor: C('#22385a', 0.3), sun: C('#bcd0f2'), sunI: 0.75, el: 0.55, az: -0.6, cover: 0.36, lit: C('#8ba3c8', 0.34), shade: C('#141d30', 0.4), water: C('#061420', 0.35), scat: C('#1c4250', 0.08), fog: 0.0006, exposure: 1.9, glow: 0.35, night: 1, wet: W3(0.0040, 0.0200, 0.0390), day: W3(0.105, 0.028, 0.020), see: W3(0.060, 0.0190, 0.0155), ray: 0.5, dim: 0.5 },
];
/** The same light under a grey sky. The sun goes, the colours turn to lead, and far things fade */
const lum = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11, overcast = (M, g) => {
  if (!g || M.fog > 0.001) return M; const T = { ...M }, lead = (k, to) => { const l = lum(M[k]) * to; T[k] = M[k].clone().lerp(W3(l * 0.95, l * 1.005, l * 1.06), g * 0.9); };
  lead('hor', 0.8); lead('zen', M.night ? 0.8 : 1.5); lead('lit', M.night ? 0.8 : 0.72); lead('shade', 0.8); lead('sun', 1); lead('water', 0.85); lead('scat', 0.6);
  return Object.assign(T, { cover: M.cover + (0.93 - M.cover) * g, sunI: M.sunI * (1 - (M.night ? 0.5 : 0.8) * g), glow: M.glow * (1 - 0.85 * g), fog: M.fog + 0.00045 * g, exposure: M.exposure * (1 + (M.night ? 0.35 : 0.25) * g), ray: M.ray * (1 - 0.72 * g) });
};
const MAX_HULLS = 12;
/** Distance to the shore for the water: breakers and the pale shelf */
function coastTexture() { const { data, n } = shoreMap, h = new Uint16Array(data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(data[i]); const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

const skyGen = /* glsl */`
uniform vec3 uZen,uHor,uSun,uSunDir,uLit,uShade,uWater; uniform float uCover,uGlow; varying vec3 vD;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*43.7); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p,int n){ float a=.5,s=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<8;i++){ if(i>=n) break; s+=a*vn(p); p=m*p*2.03+7.3; a*=.5; } return s; }
float dens(vec2 p){ vec2 w=vec2(fb(p*.7+3.,4),fb(p*.7+11.,4)); float b=fb(p*.42+5.,3); float d=fb(p+w*1.1,8); return smoothstep(.0,.34,d-(1.-uCover)*.8+(b-.45)*.55); }
void main(){ vec3 d=normalize(vD); float y=d.y, u=max(y,0.), mu=dot(d,uSunDir), m=max(mu,0.);
  vec3 c=mix(uHor,uZen,1.-exp(-u*3.4)); c*=1.-.12*u;
  vec3 halo=uSun*uGlow*(.13*pow(m,7.)*exp(-u*1.3)+.3*pow(m,48.)+1.4*pow(m,420.)); c+=halo;
  if(y>.004){
    vec2 p=d.xz/(y+.075)*1.05; float k=smoothstep(.0,.13,y);
    vec2 cq=vec2(p.x*.35+p.y*.22,p.y*1.5-p.x*.5)+2.; float ci=smoothstep(.42,.85,fb(cq,8))*smoothstep(.35,.7,fb(cq*.3+9.,3))*(1.-uCover*.7); c=mix(c,uLit*.8+halo,clamp(ci*.9,0.,.6)*k);
    float a=dens(p); if(a>.002){ vec2 L=uSunDir.xz*.16; float q=dens(p+L)*.55+dens(p+L*2.2)*.3+dens(p+L*3.6)*.2; float lit=exp(-q*2.3)*(1.-exp(-(a+.25)*4.)); vec3 col=mix(uShade,uLit,clamp(lit*1.5,0.,1.)); col+=uSun*uGlow*pow(m,10.)*(1.-a)*1.2; col=mix(col,c,exp(-y*9.)*.75); c=mix(c,col,clamp(a*1.25,0.,1.)*smoothstep(.004,.07,y)); }
  } else c=mix(c,uWater*.6+uHor*.12,smoothstep(-.012,-.16,y));
  gl_FragColor=vec4(c,1.); }`;

const skyFrag = /* glsl */`
${seaCore}${seaFrag} uniform samplerCube uSky; uniform vec3 uSun,uSunDir; uniform float uNight,uTime,uSunI,uCover; varying vec3 vD;
float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
void main(){ vec3 d=normalize(vD); float u=seaUnder(d); if(u>.5){ if(d.y>.03&&uSea[0].z<.5){ gl_FragColor=vec4(uSea[3].rgb,1.); return; } gl_FragColor=vec4(seaWet(vec3(0.),seaCam+d*900.,d,900.),1.); ${OUT} return; }
  vec3 c=textureCube(uSky,d).rgb; float s=dot(d,uSunDir), lum=dot(c,vec3(.3,.6,.1));
  float veil=1.-smoothstep(.75,.97,uCover);
  if(uNight<.5) c+=uSun*uSunI*4.*smoothstep(.99988,.99993,s)*veil;
  else { float r=length(cross(d,uSunDir)); if(s>0.&&r<.02){ vec3 q=d*90.; float cr=.8+.2*sin(q.x*7.+sin(q.y*9.))*sin(q.z*8.); c+=vec3(.95,.97,1.)*1.3*cr*smoothstep(.0165,.0155,r); }
    vec3 g=d*230.,i=floor(g); float q=h(i); vec2 w=fract(g.xy)-.5; float z=fract(g.z)-.5; c+=vec3(.8,.9,1.)*step(.9972,q)*smoothstep(.16,.0,length(vec3(w,z)))*(.35+.9*fract(q*777.))*smoothstep(.03,.3,d.y)*smoothstep(.055,.02,lum); }
  float rim=max(seaCam.y,0.)/4300.; c=mix(c,uSea[8].rgb,smoothstep(-.001,-.004,d.y+rim)); gl_FragColor=vec4(c,1.); ${OUT} }`;

const turn = 'mat2(.8,.6,-.6,.8)';
const oceanVert = /* glsl */`
uniform float uTime,uAmp; uniform vec3 uCam; uniform sampler2D uBig; uniform vec4 uHull[${MAX_HULLS}]; uniform vec4 uDim[${MAX_HULLS}]; varying vec3 vW; varying float vH; ${seaCore}
void main(){ vec2 p=position.xz+uCam.xz; float l=length(position.xz), far=1.-smoothstep(600.,1900.,l); vH=seaWaves(p)/max(uSea[5].w,.01);
  float gap=.5+l*.022, s=(textureLod(uBig,p/${TILE[0]}.,log2(max(gap*3.1,1.))).b+textureLod(uBig,${turn}*p/197.+.37,log2(max(gap*1.3,1.))).b*1.5)*(1.-smoothstep(90.,260.,l))*smoothstep(.3,4.,l);
  // the long hull of our own boat flattens the water it lies in
  vec2 hd=p-uHull[0].xy, hf=vec2(sin(uHull[0].z),-cos(uHull[0].z)); float hq=length(vec2(dot(hd,vec2(-hf.y,hf.x))/(uDim[0].y*.5+1.),dot(hd,hf)/(uDim[0].x*.5+3.))), calm=uDim[0].x>0.?1.-.62*min(uDim[0].w,1.)*(1.-smoothstep(1.,2.6,hq)):1.;
  vW=vec3(p.x,(vH*uAmp+s*(.35+.65*uAmp))*far*calm,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const oceanFrag = /* glsl */`
${seaCore}${seaFrag} uniform float uTime,uAmp,uFog,uNight,uSunI; uniform vec3 uCam,uWater,uScat,uHor,uSun,uSunDir; uniform samplerCube uSky; uniform sampler2D uWav,uBig,uSmall;
uniform sampler2D uCoast; uniform vec4 uHull[${MAX_HULLS}]; uniform vec4 uDim[${MAX_HULLS}]; uniform int uHulls;
varying vec3 vW; varying float vH;
vec2 slope(vec2 p){ vec2 g=vec2(0.); float c; ${glslSlope} return g; }
void main(){
  vec3 toC=uCam-vW; float dist=length(toC); vec3 V=toC/dist; vec2 p=vW.xz; const mat2 T1=${turn};
  float wind=.55+.45*uAmp, pix=sqrt(length(dFdx(p))*length(dFdy(p))), n1=1./(1.+pix*pix*.25), n2=1./(1.+pix*pix*9.), n3=1./(1.+pix*pix*90.);
  vec2 drift=uTime*vec2(.021,.012); vec4 lazy=texture2D(uWav,p/610.+drift*.12); float gust=.55+.75*smoothstep(-1.1,1.3,lazy.b+texture2D(uWav,p.yx/233.-drift*.2).b*.6);   // wind comes in patches
  vec4 a=texture2D(uBig,p/${TILE[0]}.), a2=texture2D(uBig,T1*p/197.+.37), b=texture2D(uSmall,p/${TILE[1]}), b2=texture2D(uSmall,T1*p/4.3+.21), b3=texture2D(uSmall,p.yx/1.45+.6);
  vec2 rip=(b.rg+b2.rg*T1*.75+b3.gr*.5)*gust; vec2 g=slope(p)*uAmp+(a.rg*1.05+a2.rg*T1*.62+rip)*wind;
  float var=(.0012+.007*(1.-n1)+.013*gust*gust*(1.-n2)+.005*(1.-n3))*wind;      // roughness of ripples too small to see
  vec3 n=normalize(vec3(-g.x,1.,-g.y));
  float pat=texture2D(uWav,p/19.+g*.15+uTime*vec2(.006,-.004)).a*.45+texture2D(uWav,p.yx/6.1+g*.1).a*.4, crest=vH*.5+.5;
  float cap=smoothstep(.62,1.35,crest+a.b*.30+(uAmp-1.)*.3)*min(1.,uAmp*.75), streak=max(a.a,a2.a*.8);
  bool below=seaUnder(-toC)>.5; if(uSea[0].z>.5&&below==gl_FrontFacing) discard;      // the lens is already on the other side of the surface here
  if(below||!gl_FrontFacing){                                 // from below: the whole sky squeezed into a bright window, and a mirror around it
    vec3 d=-V, m=-n; float sg=sqrt(var); vec3 T=refract(d,m,1.333), R=reflect(d,m); R.y=-abs(R.y)-.02; R=normalize(R); float c1=max(-dot(d,m),0.), c2=1.-1.777*(1.-c1*c1), soft=.02+sg*.55, F=mix(1.,.02+.98*pow(1.-sqrt(max(c2,0.)),5.),smoothstep(-soft,soft,c2)); if(c2<=.0) T=normalize(vec3(d.x,.02,d.z));
    vec3 glow=uSea[3].rgb*max(1.3+1.35*R.y,.34)*seaPhase(R,4.)*(1.+.45*clamp(a.b*2.,-.8,.8)), col=glow;
    if(F<1.){ T.y=max(T.y,.03); vec3 sky=textureLod(uSky,T,2.+sg*18.).rgb*(1.3-.75*uSea[1].w); float e=max(dot(T,uSunDir),0.), w=.0011+var*.55; sky+=uSun*uSunI*(1.-uSea[1].w*.8)*(min(.022/w,9.)*exp((e-1.)/w)+.35*pow(e,40.)); col=mix(sky,glow,F); }
    float cov=clamp(cap*streak*1.6,0.,1.), lace=smoothstep(.95-cov*.8,1.35-cov*.6,pat+.15)*smoothstep(0.,.1,cov); col=mix(col,uSea[3].rgb*1.7+uSun*uSunI*.03*(1.-uSea[1].w),lace*.75);
    gl_FragColor=vec4(seaWet(col,vec3(p.x,0.,p.y),d,dist),1.); ${OUT} return; }
  float nv=max(dot(n,V),.02), sg=sqrt(var), F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
  vec3 R=reflect(-V,n); float ry=R.y; R.y=.5*(ry+sqrt(ry*ry+.03))+sg*.55; R=normalize(R); float lod=max(1.6+sg*26.+R.y*2.6,log2(length(fwidth(R))*700.+1e-4)); vec3 sky=textureLod(uSky,R,clamp(lod,0.,7.)).rgb*mix(.45,1.,smoothstep(-.4,.12,ry));   // rays that dip below the horizon meet the next wave
  vec2 sh=normalize(uSunDir.xz+1e-4); float thick=smoothstep(.3,1.15,crest+a.b*.45), back=pow(max(dot(-V.xz,sh),0.),2.)*(1.-abs(V.y));
  vec3 body=uSea[8].rgb*(.62+.38*nv)+uScat*((.07+.5*back+.16*max(0.,dot(n,uSunDir)))*(.25+1.05*thick)+.55*back*max(0.,dot(g,-sh))*thick);      // light shines through the tops of the waves
  float shore=0.,shelf=0.;
  { float sd=-texture2D(uCoast,((p+${EDGE}.)/${shoreMap.cell}.+.5)/${shoreMap.n}.).r; if(sd<100.){ shelf=1.-smoothstep(2.4,66.,sd); float w=sd*.075-uTime*.16+lazy.b*.12; shore=(1.-smoothstep(2.4,26.,sd))*pow(.5+.5*sin(w*6.283),3.); } }   // metres off the shore
  ${Object.values(PORTS).map((P) => `{ vec2 hq=p-vec2(${P.x.toFixed(2)},${P.z.toFixed(2)}); if(dot(hq,hq)<180000.){ float hx=hq.x*(${P.c.toFixed(5)})+hq.y*(${P.n.toFixed(5)}), hz=abs(-hq.x*(${P.n.toFixed(5)})+hq.y*(${P.c.toFixed(5)})-${BASE.mid}.), hb=smoothstep(${BASE.x0}.,-205.,hx)*(1.-smoothstep(276.,${BASE.half}.,hz)); shore*=1.-hb; shelf*=1.-hb; } }`).join(' ')}
  body=mix(body,uScat*.9+uSea[8].rgb*.8,shelf*.45);
  float clear=(1.-F)*max(exp(-dist*.006),shelf*.5); vec3 col=body*(1.-F-clear)+sky*F;      // what lies below shows through the rest
  float fine=texture2D(uWav,p/2.3+g*.3).a, froth=texture2D(uWav,p.yx/.83+g*.5).a; pat=mix(pat*1.15+.02,pat*.5+fine*.38+froth*.18-.02,n3);   // broken, lacy foam pattern
  float cov=cap*(.25+.95*streak)*smoothstep(.0,.35,streak+cap*.25)*.74+shore*.75;
  for(int i=0;i<${MAX_HULLS};i++){ if(i>=uHulls) break; vec4 H=uHull[i]; vec2 d=p-H.xy; if(dot(d,d)>360000.) continue;
    vec2 f=vec2(sin(H.z),-cos(H.z)); float al=dot(d,f), sd=dot(d,vec2(-f.y,f.x)), s=abs(sd), L=uDim[i].x*.5, B=uDim[i].y*.5, sp=uDim[i].z, k=uDim[i].w;
    float q=length(vec2(s/(B+1.6),al/(L+2.5))), ring=smoothstep(1.2,.96,q), back=-(al+L*.86), mean=(a.r*9.+lazy.b)*min(back*.02,1.)*1.2, w=B*.7+sqrt(max(back,0.))*.62, ss=abs(sd+mean);
    float trail=step(0.,back)*exp(-back*.0048/max(sp,.15))*smoothstep(w*1.2,w*.25,ss)*(.72+.28*smoothstep(w*.2,w*.9,ss)), bk=-(al-L*.95), arm=step(0.,bk)*exp(-bk*.011)*smoothstep(3.+bk*.025,0.,abs(s-(B*.3+bk*.23))), curl=smoothstep(1.25,1.,q)*smoothstep(L*.35,L*.95,al);
    cov+=k*(ring*(.10+.42*sp)+curl*sp*.55+trail*sp*.92+arm*sp*.55); }
  cov=clamp(cov,0.,1.); float foam=smoothstep(.98-cov*.9,1.5-cov*.85,pat+.12)*smoothstep(0.,.12,cov), fa=smoothstep(.12,.7,foam);
  vec3 foamCol=(uHor*.55+uSun*uSunI*(.17*max(.15,uSunDir.y)+.06*max(0.,dot(n,uSunDir))))*(1.-uNight*.3); foamCol*=mix(.94,.5+.45*fine+.35*froth,n3); vec3 milk=uSea[8].rgb*1.5+uScat*.35+foamCol*.10;
  col=mix(col,mix(mix(col,milk,.6),foamCol,smoothstep(.2,.8,foam)),fa); clear*=1.-fa;
  // sun glitter from the spread of wave slopes
  vec3 Hf=normalize(V+uSunDir); vec2 z=Hf.xz/Hf.y+g; float pd=exp(-.5*dot(z,z)/(var+.0009))/(6.283*(var+.0009)), Fs=.02+.98*pow(1.-max(dot(V,Hf),0.),5.), hy=Hf.y*Hf.y;
  col+=uSun*uSunI*min(pd*Fs/(4.*hy*hy*max(nv,.12)),14.)*smoothstep(-.02,.05,uSunDir.y)*(1.-foam)*.8;
  float air=1.-exp(-pow(dist*uFog,1.6)*1.5); vec3 far=textureLod(uSky,normalize(vec3(-V.x,.018,-V.z)),3.).rgb; col=mix(col,far,air); clear*=1.-air;
  gl_FragColor=vec4(col,1.-clear); ${OUT}
}`;

/** Tileable patch of sea: slopes in RG, height in B, foam pattern in A. */
function waveTexture() {
  const N = 512, r = rnd(77), H = new Float32Array(N * N), X = new Float32Array(N * N), Y = new Float32Array(N * N);
  for (let w = 0; w < 110; w++) {
    const k = 2 * Math.pow(32, r()), dir = (r() - 0.5) * 2.4 + 0.5, kx = Math.round(k * Math.cos(dir)), ky = Math.round(k * Math.sin(dir)), K = Math.hypot(kx, ky) || 1, amp = Math.pow(K, -1.75), ph = r() * 6.283, cx = [], sx = [];
    if (!kx && !ky) continue; for (let x = 0; x < N; x++) { const a = kx * x / N * 6.28318 + ph; cx.push(Math.cos(a)); sx.push(Math.sin(a)); }
    for (let y = 0; y < N; y++) { const a = ky * y / N * 6.28318, c = Math.cos(a), s = Math.sin(a), o = y * N; for (let x = 0; x < N; x++) { const si = sx[x] * c + cx[x] * s, co = cx[x] * c - sx[x] * s; H[o + x] += amp * si; X[o + x] += amp * kx * co; Y[o + x] += amp * ky * co; } }
  }
  const rms = (A) => { let s = 0; for (const v of A) s += v * v; return Math.sqrt(s / A.length); }, hs = 1 / rms(H), gs = 1 / Math.max(rms(X), rms(Y)), d = new Uint16Array(N * N * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const u = x / N, v = y / N, wx = fbm(u, v, 6, 3, 300) * 0.16, wy = fbm(u, v, 6, 3, 310) * 0.16, a = 1 - Math.abs(fbm(u + wx, v + wy, 9, 5, 320) * 2 - 1) * 2.3, b = fbm(u + wy, v + wx, 22, 4, 330), k = i * 4;
    d[k] = hf(X[i] * gs); d[k + 1] = hf(Y[i] * gs); d[k + 2] = hf(H[i] * hs); d[k + 3] = hf(Math.min(1, Math.max(0, a * 0.62 + b * 0.5)));
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Soft round or smoky sprite texture */
export function puffTexture(smoky) { const n = 128, d = new Uint8Array(n * n * 4); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const l = Math.hypot(x - 63.5, y - 63.5) / 64, f = smoky ? fbm(x / n, y / n, 4, 5, 500) : 0.5, a = Math.max(0, Math.min(1, (1 - l) * (smoky ? 2.1 : 1.6) - (smoky ? (f - 0.28) * 1.7 : 0))); d[i] = d[i + 1] = d[i + 2] = smoky ? 175 + f * 80 : 255; d[i + 3] = a * a * (3 - 2 * a) * 255; } const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.target = 0; this.under = 0; this.sunDir = new THREE.Vector3(0.4, 0.8, -0.5); this.exposure = 1;
    const m = this.mood = {}; for (const [k, v] of Object.entries(MOODS[0])) m[k] = v.isColor ? v.clone() : v;
    this.cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cubeCam = new THREE.CubeCamera(0.1, 10, this.cube); this.pmrem = new THREE.PMREMGenerator(renderer);
    const G = this.G = { uZen: { value: m.zen }, uHor: { value: m.hor }, uSun: { value: m.sun }, uSunDir: { value: this.sunDir }, uLit: { value: m.lit }, uShade: { value: m.shade }, uWater: { value: m.water }, uCover: { value: 0.4 }, uGlow: { value: 1 } };
    this.skyScene = new THREE.Scene(); this.skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), new THREE.ShaderMaterial({ uniforms: G, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: skyGen })));
    const U = this.U = { ...G, uTime: { value: 0 }, uAmp: { value: 1 }, ...seaUniforms, uCam: { value: new THREE.Vector3() }, uFog: { value: 0.0004 }, uNight: { value: 0 }, uUnder: { value: 0 }, uSunI: { value: 4 }, uScat: { value: m.scat }, uFogCol: { value: new THREE.Color() }, uSky: { value: this.cube.texture }, uWav: { value: waveTexture() },
      uCoast: { value: coastTexture() }, uHull: { value: Array.from({ length: MAX_HULLS }, () => new THREE.Vector4()) }, uDim: { value: Array.from({ length: MAX_HULLS }, () => new THREE.Vector4()) }, uHulls: { value: 0 } };
    this.waves = new Waves(renderer); U.uBig = this.waves.uBig; U.uSmall = this.waves.uSmall; SEA[42] = CAUSTIC; this.shafts = new Shafts(renderer, scene, this.waves.net.texture); this.raw = []; this.bent = new THREE.Vector3(0, 1, 0);
    // polar grid: fine near the camera, coarse at the horizon
    const rings = 290, segs = 250, pos = [0, 0, 0], idx = []; for (let r = 1; r <= rings; r++) { const d = 0.5 * r + Math.pow(r / rings, 4.2) * 4600; for (let s = 0; s < segs; s++) { const a = (s / segs) * Math.PI * 2; pos.push(Math.cos(a) * d, 0, Math.sin(a) * d); } }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s); for (let r = 0; r < rings - 1; r++) for (let s = 0; s < segs; s++) { const a = 1 + r * segs + s, b = 1 + r * segs + ((s + 1) % segs), c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.ocean = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: oceanVert, fragmentShader: oceanFrag, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true })); this.ocean.frustumCulled = false; this.ocean.renderOrder = 2; scene.add(this.ocean);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4600, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fragmentShader: skyFrag, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }' })); this.sky.frustumCulled = false; this.sky.renderOrder = 1; scene.add(this.sky);
    const lip = new THREE.PlaneGeometry(2, 2); this.lip = new THREE.Mesh(lip, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ gl_Position=vec4(position.xy,0.,1.); vec4 q=inverse(projectionMatrix)*vec4(position.xy,1.,1.); vD=(q.xyz/q.w)*mat3(viewMatrix); }',
      fragmentShader: `${seaCore} uniform vec3 uHor; varying vec3 vD; void main(){ vec3 l=seaCam+normalize(vD)*.45; float e=l.y-seaWaves(l.xz)+.004*sin(l.x*31.+seaT*3.)*sin(l.z*27.-seaT*2.), dark=smoothstep(-.05,-.004,e)*smoothstep(.006,.0,e), lit=smoothstep(-.004,.004,e)*smoothstep(.022,.006,e); gl_FragColor=vec4(mix(uSea[8].rgb*.5,uHor,lit/(lit+dark+1e-4)),max(dark*.55,lit*.4)); ${OUT} }` })); this.lip.frustumCulled = false; this.lip.renderOrder = 9; this.lip.visible = false; scene.add(this.lip);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.radius = 1.6; const sc = this.sun.shadow.camera; sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.far = 320; this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.09;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 0); scene.add(this.sun, this.sun.target, this.hemi); scene.fog = new THREE.FogExp2(0xffffff, 0.0005);
    this.buildLand(); this.buildDeep(); this.apply(1); this.bake(true);
  }

  buildLand() {
    const rock = surface(512, 9, (u, v) => { const a = fbm(u, v, 5, 7, 700), b = 1 - Math.abs(fbm(u, v, 9, 5, 710) * 2 - 1); return [0.55 + a * 0.35 + b * 0.18, a * 0.7 + b * 0.5, 0.86 + a * 0.12]; });
    const mat = new THREE.MeshStandardMaterial({ ...rock, vertexColors: true, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1) }); mat.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(uSea[8].w>.5&&vSeaW.y<-.75&&max(abs(vSeaW.x-uSea[10].x),abs(vSeaW.z-uSea[10].y))<uSea[9].w) discard;'); };   // near the camera the detailed sea floor takes over
    const pal = { rock: C('#6f6a62'), rock2: C('#4c4843'), sand: C('#a39478'), wet: C('#4d4a40'), snow: C('#dbe4ea', 1.15), ice: C('#a9c3d2'), heath: C('#5b5636'), grass: C('#4d5a2c'), grass2: C('#2f3f20'), bed: C('#4b4a3c'), bed2: C('#2b3432') }, c = new THREE.Color(), rough = (x, z) => fbm(x / 300 + 50, z / 300 + 50, 24, 5, 720) - 0.5;
    const shape = (x, z) => { const y = groundHeight(x, z), q = baseAt(x, z); if (q && q[1] > 4 && q[1] < 142 && Math.abs(q[2] - BASE.mid) < 264) return y; return y > -3 ? y + rough(x, z) * Math.min(1, (y + 3) / 7) * 9 : y; };
    this.shape = shape; const tint = (x, y, z, ny) => { const n = noise(x / 9 + 900, z / 9 + 900, 4096, 3), m = noise(x / 34 + 900, z / 34 + 900, 4096, 4); if (y > 1.6) { const cold = coldAt(x, z), k = Math.min(1, Math.max(0, (0.87 - ny) * 5 + (m - 0.6) * 1.6)); c.copy(pal.grass).lerp(pal.grass2, n).lerp(pal.heath, Math.min(1, cold * 1.6 + Math.max(0, y - 45) / 60)); c.lerp(n > 0.5 ? pal.rock : pal.rock2, k); if (y < 4.2) c.lerp(pal.sand, (4.2 - y) / 2.6 * (ny > 0.8 ? 0.9 : 0.15) * (1 - cold * 0.7)); const line = 105 - cold * 112, w = Math.min(1, Math.max(0, (y - line + (m - 0.5) * 34) / 14)) * Math.min(1, Math.max(0.1, (ny - 0.56) * 6)); c.lerp(cold > 0.8 && n > 0.72 ? pal.ice : pal.snow, w); const thin = Math.min(1, Math.max(0, (cold - 0.4) * 4)) * Math.min(1, Math.max(0, (m * 0.7 + n * 0.3 - 0.36) * 9)) * Math.min(1, Math.max(0, (ny - 0.68) * 6)); if (thin > w) c.lerp(pal.snow, thin - w); } else if (y > -1) c.copy(pal.wet).lerp(pal.rock2, n); else c.copy(pal.bed).lerp(pal.bed2, n * 0.6 + m * 0.4); return c.multiplyScalar(1.15 + (m - 0.5) * 0.3); }; tint.c = c;
    const patch = (x0, z0, size, seg, drop = 0) => {
      const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).translate(x0, 0, z0), p = g.attributes.position, col = new Float32Array(p.count * 3), uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, shape(x, z) - drop); uv.setXY(i, x / 17, z / 17); } g.computeVertexNormals(); for (let i = 0; i < p.count; i++) tint(p.getX(i), p.getY(i), p.getZ(i), g.attributes.normal.getY(i)).toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; this.scene.add(mesh); return mesh; };
    this.bed = patch(0, 0, EDGE * 2, 300, 2.5);
    // spruce trees: three crossed cards with a painted silhouette
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const q = cv.getContext('2d'), r = rnd(5); q.strokeStyle = '#3a2d20'; q.lineWidth = 7; q.beginPath(); q.moveTo(128, 512); q.lineTo(128, 30); q.stroke();
    for (let y = 26; y < 486; y += 2.6) { const w = (y - 14) * 0.235 * (0.72 + 0.28 * Math.sin(y * 0.27)); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const l = w * (0.5 + r() * 0.55), v = 26 + r() * 46 + (s > 0 ? 12 : 0); q.strokeStyle = `rgb(${v * 0.72},${v},${v * 0.56})`; q.lineWidth = 2 + r() * 2.6; q.beginPath(); q.moveTo(128 + s * r() * l * 0.3, y); q.quadraticCurveTo(128 + s * l * 0.6, y + 5, 128 + s * l, y + 9 + r() * 11); q.stroke(); } }
    const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace; const cards = [0, 1, 2, 3, 4, 5].map((i) => new THREE.PlaneGeometry(4.6, 9.4).translate(0, 4.4, 0).rotateY(i * Math.PI / 3)), tree = mergeGeometries(cards), nn = tree.attributes.normal, pp = tree.attributes.position; for (let i = 0; i < nn.count; i++) { const v = new THREE.Vector3(pp.getX(i), 3.4, pp.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
    const wood = new THREE.MeshStandardMaterial({ map: tt, alphaTest: 0.38, color: new THREE.Color(1.25, 1.3, 1.1), roughness: 1 });
    const sg = new THREE.IcosahedronGeometry(1, 3), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), k = 0.72 + 0.55 * noise(x * 1.7 + y + 40, z * 1.7 - y + 40, 4096, 6); sp.setXYZ(i, x * k, y * k, z * k); } sg.computeVertexNormals(); const rm = new THREE.MeshStandardMaterial({ ...rock, color: '#77726a' });
    this.land = new Land({ scene: this.scene, ground: mat, shape, tint, tree: [tree, wood], stone: [sg, rm] });
  }

  buildDeep() { this.life = new SeaLife(this.scene, this.U.uWav.value, this.shape); }

  /** Change the weather. With `now` it changes at once (nobody is outside to see it). */
  setMood(i, now, sky) { this.hidden = !!now; i %= MOODS.length; this.rain = sky?.rain || 0; const grey = Math.round((sky?.grey || 0) * 4) / 4; if (i !== this.target || grey !== this.grey) { this.target = i; this.grey = grey; this.goal = overcast(MOODS[i], grey); if (this.booted && !now) this.blend = 0; this.bakeT = 0; if (this.booted && now) { this.apply(1); this.bake(true); this.blend = null; } } else if (now && this.blend != null) { this.apply(1); this.bake(true); this.blend = null; } }
  /** rake: the part of her length by which the stem hangs out over the water, so that the foam begins where the water does */
  setHulls(list) { this.raw = list; const n = Math.min(list.length, MAX_HULLS); this.U.uHulls.value = n; for (let i = 0; i < n; i++) { const h = list[i], lean = (h.rake || 0) * h.len; this.U.uHull.value[i].set(h.x - Math.sin(h.h) * lean / 2, h.z + Math.cos(h.h) * lean / 2, h.h, 0); this.U.uDim.value[i].set(h.len - lean, h.beam, Math.min(1, Math.abs(h.sp) / 9), h.k ?? 1); } }
  apply(k) {
    const m = this.mood, T = this.goal ?? MOODS[this.target], U = this.U; for (const q of Object.keys(T)) if (T[q].isColor) m[q].lerp(T[q], k); else m[q] += (T[q] - m[q]) * k;
    this.sunDir.set(Math.sin(m.az) * Math.cos(m.el), Math.sin(m.el), -Math.cos(m.az) * Math.cos(m.el)).normalize(); U.uCover.value = m.cover; U.uGlow.value = m.glow; U.uSunI.value = m.sunI; U.uNight.value = m.night; U.uFog.value = m.fog;
  }
  bake(light) { this.cubeCam.update(this.r, this.skyScene); if (!light) return; const old = this.envRT; this.envRT = this.pmrem.fromCubemap(this.cube.texture); this.scene.environment = this.envRT.texture; old?.dispose(); }

  /** cam: the eye. focus: middle of the shadows, with y = height of our hull when it is deep. */
  update(dt, time, amp, cam, focus, submerged, depth) {
    this.land.update(cam.x, cam.z, this.landed !== 1); this.landed = 1; const m = this.mood, U = this.U;
    if (!this.booted) { this.booted = true; this.apply(1); this.bake(true); this.blend = null; U.uAmp.value = amp; }
    if (this.blend != null) { this.blend += dt; this.bakeT -= dt; if (this.bakeT <= 0) { this.bakeT = 0.3; const end = this.blend > 4; this.apply(end ? 1 : 0.28); this.bake(true); if (end) this.blend = null; } }
    U.uTime.value = time; U.uAmp.value += (amp - U.uAmp.value) * Math.min(1, dt * 0.5); this.amp = U.uAmp.value; U.uCam.value.copy(cam); U.uUnder.value = submerged ? 1 : 0;
    this.under += ((submerged ? 1 : 0) - this.under) * Math.min(1, dt * 5); const k = this.under, z = Math.max(0, depth), own = this.raw[0], L = this.bent;
    // the surface bends sunlight towards the vertical
    const s = 1 / 1.333; L.set(this.sunDir.x * s, 0, this.sunDir.z * s); L.y = Math.sqrt(1 - L.x * L.x - L.z * L.z); const sea = this.height(cam.x, cam.z, time), dim = (1 - m.night) + 0.35 * m.night, body = this.body || (this.body = new THREE.Color()); body.copy(m.wet).multiplyScalar(0.36).lerp(m.water, 0.35);
    const put = (i, a, b, c, d) => { const o = i * 4; SEA[o] = a; SEA[o + 1] = b; SEA[o + 2] = c; if (d !== undefined) SEA[o + 3] = d; };
    put(0, cam.y, time, Math.abs(cam.y - sea) < 1.1 ? 1 : 0, submerged ? 1 : 0); put(1, m.day.r, m.day.g, m.day.b, m.night); put(2, m.see.r, m.see.g, m.see.b, m.ray * 2.6); put(3, m.wet.r, m.wet.g, m.wet.b, Math.min(1, m.ray * 1.1)); put(4, L.x, L.y, L.z, Math.min(1.4, m.ray * 1.1));
    put(5, m.wet.r * 0.75 + m.sun.r * 0.03 * dim, m.wet.g * 1.05 + m.sun.g * 0.03 * dim, m.wet.b * 0.95 + m.sun.b * 0.03 * dim, this.amp); put(8, body.r, body.g, body.b); put(9, cam.x, cam.y, cam.z); SEA[43] = 1.5;
    if (own) { const y = own.y ?? (submerged ? Math.min(-1.9, focus.y || -1.9 - depth) : -1.9); this.hullY = own.y ?? y; put(6, own.x, own.z, Math.sin(own.h), -Math.cos(own.h)); put(7, own.len / 2 - 2, own.beam / 2, y, this.hidden ? 0 : 0.85); }
    const glow = 0.35 * m.wet.g * Math.exp(-m.day.g * z) + 0.65 * m.wet.b * Math.exp(-m.day.b * z); this.exposure = m.exposure * (1 - k) + k * Math.min(14, 0.41 * m.dim * Math.exp(-z / 100) / glow);   // the eye adapts, but deep water stays darker
    U.uFogCol.value.setRGB(m.wet.r * Math.exp(-m.day.r * z), m.wet.g * Math.exp(-m.day.g * z), m.wet.b * Math.exp(-m.day.b * z));
    const fog = this.scene.fog; fog.color.copy(m.hor).multiplyScalar(0.92); fog.density = U.uFog.value = m.fog + 0.0008 * (this.rain || 0); this.scene.background = submerged ? U.uFogCol.value : fog.color; this.lip.visible = SEA[2] > 0.5 || !this.lived;
    // Loss of light with depth is worked out per pixel (sea/water.js), so the lamps here keep their strength of just under the surface
    this.sun.color.copy(m.sun); this.sun.intensity = m.sunI * (1 + 0.5 * k); this.scene.environmentIntensity = 0.95 - 0.8 * k; this.hemi.color.copy(m.wet); this.hemi.groundColor.copy(m.wet); this.hemi.groundColor.multiplyScalar(0.4); this.hemi.intensity = 7.5 * k;
    // The shadow picture moves in whole dots, so that edges stand still while you walk. On foot in the harbour it covers less, in finer dots.
    { const n = this.close, C = this.sun.shadow.camera, half = n ? 55 : 75, c = _mid.copy(focus), d = _dir.copy(this.sunDir).multiplyScalar(1 - k).addScaledVector(L, k).normalize(); if (C.right !== half) { C.left = C.bottom = -half; C.right = C.top = half; C.updateProjectionMatrix(); } if (n) c.set(n.x - Math.sin(n.yaw) * 32, n.y, n.z - Math.cos(n.yaw) * 32); const px = 2 * half / this.sun.shadow.mapSize.x, a = _ax.set(0, 1, 0).cross(d).normalize(), b = _ay.crossVectors(d, a), u = a.dot(c), v = b.dot(c); c.addScaledVector(a, Math.round(u / px) * px - u).addScaledVector(b, Math.round(v / px) * px - v); this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(d, 160); this.sun.shadow.normalBias = n ? 0.035 : 0.06; }
    this.shafts.on = !this.hidden && (submerged || SEA[2] > 0.5 || !this.lived); if (this.hidden) { this.life.group.visible = false; return; } this.life.group.visible = true; this.waves.update(Math.min(dt, 0.1), time, this.amp); this.life.update(dt, time, cam, focus, submerged, this.lived !== true, this.sun, this.r.domElement.height * 0.9); this.lived = true;
  }
  height(x, z, t) { return waveHeight(x, z, t, this.amp ?? 1); }
}
