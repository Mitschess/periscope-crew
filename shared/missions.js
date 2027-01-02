// What each patrol asks for. goal is counted in `killed`, whatever that means for the mission.
export const MISSIONS = [null,
  { k: 'convoy', name: 'Convoy', goal: 2, task: 'Ships sunk', brief: 'Sink 2 cargo ships' },
  { k: 'rescue', name: 'Rescue', goal: 3, task: 'Rafts picked up', brief: 'Pick up 3 life rafts' },
  { k: 'convoy', name: 'Storm convoy', goal: 3, task: 'Ships sunk', brief: 'Sink 3 cargo ships in the storm' },
  { k: 'hunter', name: 'Submarine hunt', goal: 1, task: 'Submarines sunk', brief: 'Find and sink the enemy submarine' },
  { k: 'photo', name: 'Spy mission', goal: 2, task: 'Pictures taken', brief: 'Photograph the ship from 2 sides, unseen' },
  { k: 'convoy', name: 'The last convoy', goal: 3, task: 'Ships sunk', brief: 'Sink 3 cargo ships. A submarine guards them', guard: true },
  { k: 'strike', name: 'Two keys', goal: 1, task: 'Missiles launched', brief: 'Take the missile submarine out and launch one big missile', big: true },
  { k: 'mystic', name: 'Lost in the deep', goal: 16, task: 'Men saved', brief: 'A submarine lies on the sea bed. Save her 16 men with the Mystic', wx: 0 },
];
const TITLES = {
  convoy: ['Supply line', 'Night convoy', 'Wolf hunt', 'Long road north'], rescue: ['Men in the water', 'Cold hours', 'Lost crew'], hunter: ['Silent duel', 'Deep hunters', 'Cat and mouse'], photo: ['Quiet eyes', 'Close look', 'Secret cargo'], mystic: ['Knocking in the dark', 'Sixteen men', 'The long silence'], carrier: ['The big one', 'Floating airfield'],
};
const pick = (L, u) => L[Math.floor(u * L.length) % L.length], dice = (a) => { let t = (a * 1103515245 + 12345) >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
/** Patrol n. The first eight are fixed; after them the war goes on with new orders, other weather and more guards every time. seed: differs from game to game */
export function mission(n, seed = 0) {
  if (MISSIONS[n] || n < 1) return MISSIONS[n]; const at = (i) => { const r = dice(i * 7919 + seed * 104729); return [r, pick(['convoy', 'hunter', 'carrier', 'convoy', 'rescue', 'photo', 'hunter', 'convoy', 'mystic'], r())]; };
  let last = 'mystic', k = last, r = null; for (let i = 9; i <= n; i++) { [r, k] = at(i); if (k === last) k = { convoy: 'hunter', hunter: 'convoy', carrier: 'convoy', rescue: 'carrier', photo: 'hunter', mystic: 'convoy' }[k]; last = k; }
  const lv = n - 8, name = pick(TITLES[k], r()), more = Math.min(2, Math.floor(lv / 6)), wx = Math.floor(r() * 64), guard = k === 'carrier' ? lv > 9 : k === 'convoy' && r() < lv * 0.05, g = { convoy: 3 + more, rescue: 3 + more, hunter: 1 + Math.min(2, Math.floor((lv + 1) / 3)), photo: 2, carrier: 1, mystic: 16 }[k];
  return { k: k === 'carrier' ? 'convoy' : k, name, goal: g, wx, lv, guard, escorts: k === 'carrier' ? Math.min(3, 1 + Math.floor(lv / 9)) : Math.min(4, 2 + Math.floor(lv / 5)), flat: k === 'carrier', task: { convoy: 'Ships sunk', rescue: 'Rafts picked up', hunter: 'Submarines sunk', photo: 'Pictures taken', carrier: 'Carrier sunk', mystic: 'Men saved' }[k],
    brief: { convoy: `Sink ${g} cargo ships${guard ? '. A submarine guards them' : ''}`, rescue: `Pick up ${g} life rafts`, hunter: g > 1 ? `Find and sink ${g} enemy submarines` : 'Find and sink the enemy submarine', photo: 'Photograph the ship from 2 sides, unseen', mystic: 'A submarine lies on the sea bed. Save her 16 men with the Mystic', carrier: 'Sink the enemy aircraft carrier. Warships guard her' + (guard ? ', and a submarine' : '') }[k] };
}
/** The job of a snapshot: after the eighth patrol the server tells what it is */
export const jobOf = (s) => MISSIONS[s.patrol] ?? s.job;
export const PHOTO_RANGE = 380, RAFT_RANGE = 48, RAFT_SPEED = 3;

// The training trip. at: where the arrow points inside the boat. {h} is filled in with the course to steer.
export const TRAINING = [
  { id: 'helm', at: [-1.38, 1.9, -7.6], text: 'Walk with <b>W A S D</b> and look with the mouse. Go to the <b>Helm</b> at the front and press <b>E</b> to take over.' },
  { id: 'engine', at: [-1.38, 1.9, -7.6], text: 'You steer now. Press <b>R</b> until the engine stands on <b>Half</b>. <b>F</b> makes it slower.' },
  { id: 'course', at: [-1.38, 1.9, -7.6], text: 'Turn with <b>A</b> and <b>D</b> until the compass shows <b>{h}</b>.' },
  { id: 'dive', at: [1.38, 1.9, -7.6], text: 'Press <b>E</b> to get up. Take over <b>Ballast</b> on the right and press <b>2</b> to dive to periscope depth.' },
  { id: 'scope', at: [0, 2.2, -2.0], text: 'Go to the <b>Periscope</b> behind you, press <b>E</b>, then hold <b>W</b> to raise it.' },
  { id: 'mark', at: [0, 2.2, -2.0], text: 'Turn with the mouse until you see the ship. The wheel zooms. Put the cross on it and <b>click</b> to mark it.' },
  { id: 'shoot', at: [1.7, 1.9, -4.6], text: 'Go to <b>Weapons</b>. <b>A</b> and <b>D</b> pick the target, <b>1</b> to <b>4</b> pick the tube, <b>Space</b> fires. Sink that ship.' },
  { id: 'load', at: [0, 2.1, -16], text: 'Go forward to the <b>torpedo room</b>. The list on the right tells you which valve, lever or door comes next. Hold <b>E</b> on each.' },
  { id: 'leak', at: [1.9, 2.0, -1.6], text: 'A pipe burst in the control room! Go there and hold <b>E</b> on the leak.' },
  { id: 'dry', at: [1.38, 1.9, -7.6], text: 'The water stays in. At <b>Ballast</b> press <b>1</b> to surface, then <b>F</b> to open the cabin drain.' },
  { id: 'battle', at: [1.9, 1.9, -1.2], text: 'Hit the red button by the periscope, or press <b>B</b>: <b>battle stations</b>. Doors shut and everybody works faster.' },
  { id: 'decoy', at: [1.7, 1.9, -4.6], text: 'A torpedo is coming! Sit down at the weapons console and press <b>X</b> to launch a noise maker.' },
  { id: 'end', text: 'That was everything. Your first patrol starts in a moment. Press <b>O</b> any time to give the crew orders.' },
];
