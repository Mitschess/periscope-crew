// Draws tools/icon.ico from the logo with a hidden Edge or Chrome. Run again after changing the logo: node tools/make-icon.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => readFileSync(path.join(ROOT, 'public/img', f), 'utf8'), SIZES = [16, 24, 32, 48, 64, 128, 256];
const small = read('icon.svg'), mark = read('mark.svg').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');   // small sizes leave out the waves
const large = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="9" fill="#12181c"/><g transform="translate(6.4 6.2) scale(.8)">${mark}</g></svg>`;
const env = process.env, exe = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].flatMap((p) => [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, p))).find(existsSync); if (!exe) throw new Error('Edge or Chrome is needed');
const dir = mkdtempSync(path.join(tmpdir(), 'pc-icon-')), port = 9800 + Math.floor(Math.random() * 150), browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' }), rest = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page; for (let i = 0; i < 60 && !page; i++) { await rest(200); page = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])).find((t) => t.type === 'page'); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.on('open', r));
  const code = `(async()=>{const out=[];for(const [n,svg] of ${JSON.stringify(SIZES.map((n) => [n, n < 48 ? small : large]))}){const i=new Image();i.src='data:image/svg+xml,'+encodeURIComponent(svg.replace('<svg','<svg width="'+n+'" height="'+n+'"'));await i.decode();const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').drawImage(i,0,0,n,n);out.push(c.toDataURL('image/png').split(',')[1])}return out})()`;
  const pngs = await new Promise((done) => { ws.on('message', (d) => { const m = JSON.parse(d); if (m.id === 1) done(m.result.result.value.map((b) => Buffer.from(b, 'base64'))); }); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true } })); });
  const head = Buffer.alloc(6 + 16 * pngs.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4); let at = head.length;
  pngs.forEach((p, i) => { const o = 6 + i * 16, n = SIZES[i] % 256; head[o] = head[o + 1] = n; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(p.length, o + 8); head.writeUInt32LE(at, o + 12); at += p.length; });
  writeFileSync(path.join(ROOT, 'tools/icon.ico'), Buffer.concat([head, ...pngs])); console.log('tools/icon.ico', SIZES.join(' '), at, 'bytes'); ws.send(JSON.stringify({ id: 2, method: 'Browser.close' })); await rest(500);
} finally { browser.kill(); await rest(300); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Windows still holds a file: it is only a temporary folder */ } }
