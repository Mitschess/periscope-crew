// Finds names that are used but never declared: node --expose-internals tools/check-names.cjs
// A forgotten const in a module only breaks when that line runs, and node --check does not see it.
const fs=require('fs'),path=require('path'),acorn=require('internal/deps/acorn/acorn/dist/acorn');
const OK=new Set([...Object.getOwnPropertyNames(globalThis),...'window document location navigator localStorage sessionStorage requestAnimationFrame cancelAnimationFrame addEventListener removeEventListener Image Audio AudioContext OfflineAudioContext HTMLElement HTMLCanvasElement Element Node Event KeyboardEvent PointerEvent ResizeObserver MutationObserver FontFace matchMedia devicePixelRatio innerWidth innerHeight history Path2D ImageData OffscreenCanvas createImageBitmap RTCPeerConnection MediaStream getComputedStyle self screen AudioWorkletNode CustomEvent alert confirm close open speechSynthesis DecompressionStream require module AudioWorkletProcessor registerProcessor sampleRate exports __dirname __filename arguments undefined NaN Infinity process Buffer'.split(' ')]);
const pat=(p,f)=>{if(!p)return;switch(p.type){case'Identifier':f(p.name);break;case'ObjectPattern':p.properties.forEach(q=>pat(q.type==='RestElement'?q.argument:q.value,f));break;case'ArrayPattern':p.elements.forEach(q=>pat(q,f));break;case'AssignmentPattern':pat(p.left,f);break;case'RestElement':pat(p.argument,f)}};
const isF=n=>/Function/.test(n.type);
function decl(n,S,fn,top){ if(!n||typeof n.type!=='string')return; if(n.type==='VariableDeclaration'&&(n.kind==='var'?fn:top))n.declarations.forEach(d=>pat(d.id,x=>S.add(x))); if((n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')&&top&&n.id)S.add(n.id.name); if(/^Import/.test(n.type)&&n.specifiers)n.specifiers.forEach(s=>S.add(s.local.name)); if(/^Export/.test(n.type)&&n.declaration)decl(n.declaration,S,fn,top); if(fn&&!isF(n)&&!/Class/.test(n.type))for(const k in n){const v=n[k];if(k==='declaration')continue;if(Array.isArray(v))v.forEach(c=>c&&decl(c,S,true,false));else if(v&&typeof v.type==='string')decl(v,S,true,false)} }
function scan(src,name){const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});const out=[];
 const go=(n,sc)=>{if(!n||typeof n.type!=='string')return;const has=x=>OK.has(x)||sc.some(s=>s.has(x));
  if(n.type==='Identifier'){if(!has(n.name))out.push(`${name}:${n.loc.start.line} ${n.name}`);return}
  if(n.type==='MemberExpression'){go(n.object,sc);if(n.computed)go(n.property,sc);return}
  if(n.type==='Property'||n.type==='MethodDefinition'||n.type==='PropertyDefinition'){if(n.computed)go(n.key,sc);go(n.value,sc);return}
  if(/^(Import|ExportSpec|ExportAll|Label|Break|Continue|MetaProperty)/.test(n.type)&&n.type!=='ImportExpression'&&n.type!=='LabeledStatement')return; if(n.type==='LabeledStatement')return go(n.body,sc);
  if(n.type==='ExportNamedDeclaration'&&!n.declaration)return;
  if(isF(n)){const S=new Set();if(n.id)S.add(n.id.name);n.params.forEach(p=>pat(p,x=>S.add(x)));if(n.body.type==='BlockStatement')n.body.body.forEach(b=>decl(b,S,true,true));const s2=[...sc,S];n.params.forEach(p=>go(p,s2));if(n.body.type==='BlockStatement')n.body.body.forEach(b=>go(b,s2));else go(n.body,s2);return}
  if(/^Class/.test(n.type)){const S=new Set();if(n.id)S.add(n.id.name);const s2=[...sc,S];go(n.superClass,s2);n.body.body.forEach(b=>go(b,s2));return}
  let s2=sc;if(n.type==='Program'||n.type==='BlockStatement'||n.type==='StaticBlock'){const S=new Set();n.body.forEach(b=>decl(b,S,n.type==='Program',true));s2=[...sc,S]}
  else if(/^For/.test(n.type)){const S=new Set();decl(n.init||n.left,S,true,true);s2=[...sc,S]}
  else if(n.type==='SwitchStatement'){const S=new Set();n.cases.forEach(c=>c.consequent.forEach(b=>decl(b,S,false,true)));s2=[...sc,S]}
  else if(n.type==='CatchClause'){const S=new Set();pat(n.param,x=>S.add(x));s2=[...sc,S]}
  for(const k in n){if(k==='loc')continue;const v=n[k];if(Array.isArray(v))v.forEach(c=>c&&go(c,s2));else if(v&&typeof v.type==='string')go(v,s2)}};
 go(ast,[]);return out}
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):/\.(js|mjs)$/.test(e.name)?[path.join(d,e.name)]:[]);
let n=0;for(const f of ['public/js','server','shared','tools'].flatMap(walk)){if(/build|three/.test(f))continue;n++;try{scan(fs.readFileSync(f,'utf8'),f).forEach(x=>console.log(x))}catch(e){console.log(f,e.message)}}console.error(n+' files');
