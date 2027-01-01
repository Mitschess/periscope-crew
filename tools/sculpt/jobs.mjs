// What to sculpt, and how fine (step in millimetres).
import { PARTS, wrench } from './wrench.mjs';
import { handJobs } from './hand.mjs';
import { FACES, headJobs } from './head.mjs';
import { FIT } from './fittings.mjs';
import { bodyJobs } from './body.mjs';
const tool = (k) => PARTS.map(([mat, f, lo, hi]) => ({ mat, f, lo, hi, step: mat === 'paint' ? k * 1.15 : k, all: wrench, aoR: 16 }));
export const JOBS = { ...FIT, wrench: tool(1.05), wrenchFar: tool(2.3), gripBare: handJobs('grip', false, 1.5, { arm: 560 }), gripGlove: handJobs('grip', true, 1.5, { arm: 560 }), pushBare: handJobs('push', false, 1.9), pushGlove: handJobs('push', true, 1.9), ...Object.fromEntries(FACES.map((f) => ['head' + f.id, headJobs(f)])),
  ...Object.fromEntries(['overall', 'sailor'].flatMap((k) => Object.entries(bodyJobs(k)).map(([p, j]) => [`${k}-${p}`, j]))) };
// Crew seen from across a room use coarser copies, named with a ~
for (const n of Object.keys(JOBS)) if (/^(head|overall|sailor|joint|ebox)/.test(n)) JOBS[n + '~'] = JOBS[n].map((j) => n.endsWith('torso') || n.includes('fore') ? { ...j, step: j.step * 1.4, f: (x, y, z) => j.f(x, y, z) - 1.1 } : { ...j, step: j.step * (n.startsWith('head') ? 1.8 : 2) });   // thin cloth must not fall apart
