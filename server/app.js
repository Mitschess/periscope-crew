// The Windows game file starts here: runs the game server quietly and opens the game in its own window.
import { spawn, execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { FILES } from '../tools/build/files.js';

const env = process.env, home = path.join(env.LOCALAPPDATA || env.TEMP || '.', 'Periscope Crew');
const BROWSERS = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].flatMap((p) => [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, p)));
const message = (text) => execFile('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${text.replaceAll("'", "''")}', 'Periscope Crew')`], { windowsHide: true }, () => process.exit(1));

/** Opens the game without tabs or an address bar, on the fast graphics card. Resolves when the window is closed. */
function openWindow(url, profile) {
  const exe = BROWSERS.find(existsSync), dir = path.join(home, profile); if (!exe) { spawn('cmd', ['/c', 'start', '', url.replace('?app=1', '')], { windowsHide: true }); return null; }
  mkdirSync(dir, { recursive: true });
  return spawn(exe, [`--app=${url}`, `--user-data-dir=${dir}`, env.PC_WINDOWED ? '--window-size=1280,720' : '--start-fullscreen', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-mode', '--disable-sync', '--disable-extensions', '--disable-features=Translate,msEdgeSidebarV2', ...(env.PC_FLAGS ? env.PC_FLAGS.split(' ') : [])], { stdio: 'ignore' });
}

// A second copy on the same computer joins the first one's server, in its own window.
const first = Number(env.PORT) || 3000, running = await fetch(`http://127.0.0.1:${first}/info`, { signal: AbortSignal.timeout(700) }).then((r) => r.json()).then(Array.isArray).catch(() => false);
if (running) { const w = openWindow(`http://localhost:${first}/`, `window-${Date.now() % 4}`); if (w) w.on('exit', () => process.exit()); else process.exit(); }
else {
  let win = null, crew = () => 0, closing = false;
  const end = () => { closing = true; try { win?.kill(); } catch { /* gone */ } setTimeout(() => process.exit(), 300); };
  globalThis.PC_APP = {
    file: (name) => { const f = FILES[name]; if (!f) throw new Error('not packed: ' + name); return readFile(f); },
    quit: end,
    ready(port, count) {
      crew = count; win = openWindow(`http://localhost:${port}/?app=1`, 'window');
      // Every open game page holds a line to this server, so the lines tell when the last window is gone. The browser process does not:
      // Edge often hands the window to another process and ends at once (run as administrator, an update, a leftover Edge).
      let gone = false, seen = false, calm = 0; win?.on('exit', () => { gone = true; });
      setInterval(() => { if (crew()) { seen = true; calm = 0; } else calm++; if (!closing && calm > (seen && win && gone ? 10 : 180)) process.exit(); }, 1000);
    },
  };
  process.on('uncaughtException', (e) => message('The game had to stop: ' + e.message));
  await import('./server.js');
}
