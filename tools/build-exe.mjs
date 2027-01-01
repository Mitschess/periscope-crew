// Packs the whole game into one Windows program. Needs Bun: node tools/build-exe.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync, statSync, existsSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); process.chdir(ROOT);
const files = new Set(), walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p); else files.add(p); } }; walk('public'); walk('shared');
// three.js: only the parts the game really loads
const todo = [...files].filter((f) => f.endsWith('.js')), T = 'node_modules/three/'; const need = (p) => { if (!files.has(p)) { files.add(p); todo.push(p); } };
while (todo.length) { const f = todo.pop(); for (const [, , s] of readFileSync(f, 'utf8').matchAll(/(from|import)\s*['"]([^'"]+)['"]/g)) { if (s === 'three') need(T + 'build/three.module.js'); else if (s.startsWith('three/addons/')) need(T + 'examples/jsm/' + s.slice(13)); else if (s.startsWith('./') || s.startsWith('../')) need(path.posix.join(path.posix.dirname(f), s)); } }
for (const [, u] of readFileSync('public/style.css', 'utf8').matchAll(/url\(\/fonts\/([^)]+)\)/g)) files.add('node_modules/@fontsource/' + u);
const list = [...files].filter((f) => { if (!existsSync(f)) throw new Error('missing ' + f); return true; }).sort();
mkdirSync('tools/build/web', { recursive: true }); list.forEach((f, i) => copyFileSync(f, `tools/build/web/${i}.dat`));   // copies, because some files are also part of the program itself
writeFileSync('tools/build/files.js', `// made by build-exe.mjs\n${list.map((f, i) => `import f${i} from './web/${i}.dat' with { type: 'file' };`).join('\n')}\nexport const FILES = {\n${list.map((f, i) => `  '${f}': f${i},`).join('\n')}\n};\n`);
console.log(list.length, 'files,', Math.round(list.reduce((a, f) => a + statSync(f).size, 0) / 1024), 'KB');
execFileSync('bun', ['build', 'server/app.js', '--compile', '--minify', '--target=bun-windows-x64', '--outfile', 'PeriscopeCrew.exe', '--windows-icon=tools/icon.ico', '--windows-hide-console', '--windows-title=Periscope Crew', '--windows-description=Periscope Crew', '--windows-version=6.0.0.0'], { stdio: 'inherit' });
