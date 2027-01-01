// How light travels through sea water. One small GLSL library and one block of numbers, shared by every material of the outside world.
// The standard three.js fog is replaced: under water each colour channel fades on its own (red first), the water itself glows towards the sun,
// shafts of light and the shadow of our hull hang in it, and sunlight arrives as a moving net of caustics.
import * as THREE from 'three';
import { WAVES } from '/shared/world.js';

/** 0 cam.y, time, lens may cut the surface, camera under · 1 loss of daylight per metre, night · 2 loss of sight per metre, shafts · 3 glow of the water, caustics
 *  4 towards the sun (bent by the surface), sun glow · 5 colour of the shafts, wave height · 6 hull x z sin cos · 7 hull half length, half beam, y, shadow
 *  8 colour of the sea from above, near floor on · 9 camera, near floor half size · 10 near floor x z, size of the caustic tile, clarity from above · 11 one pixel, reach of the shafts, shafts on */
export const SEA = new Float32Array(48);
export const seaMap = { length: 2, 0: null, 1: null };      // caustics, shafts; array-like on purpose: three.js copies real arrays of textures for every material
export const seaUniforms = { uSea: { value: SEA }, uSeaC: { value: seaMap } };
const n3 = (v) => v.toFixed(5);
export const glslWaves = WAVES.map(([x, z, f, a, s]) => `h += sin((p.x*${n3(x)}+p.y*${n3(z)})*${n3(f)}+seaT*${n3(s)})*${n3(a)};`).join('\n');
export const glslSlope = WAVES.map(([x, z, f, a, s]) => `c = cos((p.x*${n3(x)}+p.y*${n3(z)})*${n3(f)}+seaT*${n3(s)})*${n3(a * f)}; g += vec2(${n3(x)},${n3(z)})*c;`).join('\n');

/** Works in vertex and fragment shaders. */
export const seaCore = /* glsl */`
uniform vec4 uSea[12];
#define seaT uSea[0].y
#define seaCam uSea[9].xyz
float seaWaves(vec2 p){ float h=0.; ${glslWaves} return h*uSea[5].w; }
vec3 seaDay(float depth){ return exp(-uSea[1].rgb*max(depth,0.)); }
// light scattered towards the eye along a ray of length s that starts at depth z
vec3 seaIn(vec3 d,float s,float z){ vec3 K=uSea[1].rgb,c=uSea[2].rgb,k=c-K*d.y; if(d.y>1e-3) s=min(s,z/d.y); k=mix(k,vec3(1e-4),lessThan(abs(k),vec3(1e-4))); return uSea[3].rgb*c*exp(-K*z)*(1.-exp(-k*s))/k; }
float seaPhase(vec3 d,float z){ float m=max(dot(d,uSea[4].xyz),0.), g=uSea[4].w; return .66+.3*d.y+g*(.75*m*m*m*exp(-z*.012)+1.5*pow(m,22.)*exp(-z*.03)); }
// slow patches of stronger and weaker light, about 50 m across
float seaPatch(vec2 p){ return .5+.28*sin(p.x*.061+1.9*sin(p.y*.047+seaT*.07)+seaT*.05)+.22*sin(p.y*.083+1.6*sin(p.x*.038-seaT*.06)+2.); }
// 0 in the shadow our own hull throws down through the water
float seaShade(vec3 P,float soft){ float k=uSea[7].w, up=uSea[7].z-P.y; if(k<.01||up<0.) return 1.; vec3 L=uSea[4].xyz; vec2 q=P.xz+L.xz/L.y*up-uSea[6].xy, f=uSea[6].zw; float e=length(vec2(dot(q,vec2(-f.y,f.x))/(uSea[7].y+up*soft),dot(q,f)/(uSea[7].x+up*soft))); return 1.-k*(1.-smoothstep(.72,1.12+up*.012,e))*exp(-up*.022); }
`;
/** Fragment shaders only. */
export const seaFrag = /* glsl */`
uniform sampler2D uSeaC[2];
float seaUnder(vec3 r){ if(uSea[0].z<.5) return uSea[0].w; vec3 l=seaCam+normalize(r)*.45; return smoothstep(.008,-.008,l.y-seaWaves(l.xz)); }
// sunlight at a point: 1 in air, a moving net under water
vec3 seaSun(vec3 W){ float y=-W.y; if(y<-3.) return vec3(1.); y+=seaWaves(W.xz); if(y<0.) return vec3(1.); vec3 L=uSea[4].xyz; vec2 q=(W.xz+L.xz/L.y*y)/uSea[10].z; float d=length(W-seaCam);
  float c=textureLod(uSeaC[0],q,log2(1.+y*.12+d*.012)).r; return vec3(mix(1.,c*(.6+.8*seaPatch(W.xz)),uSea[3].w*exp(-y*.03)*smoothstep(0.,1.2,y))); }
// light of the shafts between the eye and a point, from the small picture made in shafts.js
vec3 seaRays(float s,float z){ if(uSea[11].w<.5) return vec3(0.); vec4 v=texture2D(uSeaC[1],gl_FragCoord.xy*uSea[11].xy); float t=s/uSea[11].z, g=t<.15?v.x*t/.15:t<.35?mix(v.x,v.y,(t-.15)/.2):t<.63?mix(v.y,v.z,(t-.35)/.28):mix(v.z,v.w,min((t-.63)/.37,1.)); return g*uSea[5].rgb*uSea[2].w*exp((uSea[1].g-uSea[1].rgb)*z); }
vec3 seaWet(vec3 col,vec3 W,vec3 d,float s){ float z=max(-seaCam.y,0.); vec3 g=seaIn(d,s,z)*seaPhase(d,z); return col*exp(-uSea[1].rgb*max(-W.y,0.)-uSea[2].rgb*s)+max(g+seaRays(s,z),g*.28); }
// something under water seen from the air
vec3 seaThrough(vec3 col,vec3 W,vec3 d,vec3 air,float airK){ float y=W.y>3.?-1.:seaWaves(W.xz)-W.y; if(y<=0.) return mix(col,air,airK); float s=y/sqrt(1.-(1.-d.y*d.y)*.565); vec3 T=exp(-(uSea[2].rgb*s+uSea[1].rgb*y)*uSea[10].w); return mix(uSea[8].rgb,col,T); }
vec3 seaFog(vec3 col,vec3 W,vec3 air,float airK){ vec3 r=W-seaCam; float s=length(r),u=seaUnder(r); vec3 d=r/s,a=col; if(u<1.) a=seaThrough(col,W,d,air,airK); if(u>0.) a=mix(a,seaWet(col,W,d,s),u); return a; }
`;

// three.js fog, rewritten. Scenes without exponential fog (inside the boat) are not touched.
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex += '\n#if defined(USE_FOG)&&defined(FOG_EXP2)\nvarying vec3 vSeaW;\n#endif\n';
SC.fog_vertex += '\n#if defined(USE_FOG)&&defined(FOG_EXP2)\nvSeaW=cameraPosition+mvPosition.xyz*mat3(viewMatrix);\n#endif\n';
SC.fog_pars_fragment += `\n#if defined(USE_FOG)&&defined(FOG_EXP2)\nvarying vec3 vSeaW;\n${seaCore}${seaFrag}\n#endif\n`;
SC.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    gl_FragColor.rgb=seaFog(gl_FragColor.rgb,vSeaW,fogColor,1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth));
  #else
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(fogNear,fogFar,vFogDepth));
  #endif
#endif
`;
SC.lights_fragment_begin = SC.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if defined(USE_FOG)&&defined(FOG_EXP2)\ndirectLight.color*=seaSun(vSeaW);\n#endif');
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms?.fogColor) Object.assign(THREE.ShaderLib[k].uniforms, seaUniforms);
