// What each patrol asks for. goal is counted in `killed`, whatever that means for the mission.
export const MISSIONS = [null,
  { k: 'convoy', name: 'Convoy', goal: 2, task: 'Ships sunk', brief: 'Sink 2 cargo ships' },
  { k: 'rescue', name: 'Rescue', goal: 3, task: 'Rafts picked up', brief: 'Pick up 3 life rafts' },
  { k: 'convoy', name: 'Storm convoy', goal: 3, task: 'Ships sunk', brief: 'Sink 3 cargo ships in the storm' },
  { k: 'hunter', name: 'Submarine hunt', goal: 1, task: 'Submarines sunk', brief: 'Find and sink the enemy submarine' },
  { k: 'photo', name: 'Spy mission', goal: 2, task: 'Pictures taken', brief: 'Photograph the ship from 2 sides, unseen' },
  { k: 'convoy', name: 'The last convoy', goal: 3, task: 'Ships sunk', brief: 'Sink 3 cargo ships. A submarine guards them', guard: true },
  { k: 'strike', name: 'Two keys', goal: 1, task: 'Missiles launched', brief: 'Take the Typhoon out and launch her big missile', boat: 'typhoon' },
];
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
  { id: 'decoy', at: [-1.7, 1.9, -4.6], text: 'A torpedo is coming! Sit down at any console and press <b>X</b> to launch a countermeasure.' },
  { id: 'end', text: 'That was everything. Your first patrol starts in a moment. Press <b>O</b> any time to give the crew orders.' },
];
