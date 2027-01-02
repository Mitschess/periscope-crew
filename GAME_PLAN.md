# PERISCOPE CREW: game plan

*A 1–6 player co-op submarine game for Windows and the browser. Version 3: detailed rooms, talking crew, new people, Windows game file.*

**To play:** double-click `PeriscopeCrew.exe`, type a name and press *Start a boat*. Friends on the same Wi-Fi or Radmin VPN type your 4-letter code in their own copy, or open your link in a browser.
**After changing any code:** run `node tools/build-exe.mjs` to make the game file again (needs Bun).

## 1. The idea in one paragraph

You and your friends are the crew of one modern attack submarine, modelled on the Seawolf class. Nobody can run it alone comfortably:
one person steers, one listens, one looks through the periscope, one loads torpedoes.
You hunt convoys, sink container ships and tankers, then survive the destroyers that come looking for you,
while pipes burst, fires start and the water rises around your boots.

## 2. What we take from each reference

| Reference | What we borrow | What we do not copy |
|---|---|---|
| **UBOAT** | Hunt loop, periscope depth, torpedo solutions, air and power pressure | Crew morale management, historical setting and insignia |
| **S.O.N.A.R.** | First-person crew, one labelled console per job, leaks and fires, comic panic, blue/red interior light | Characters, logos, models |
| **Raft** | Islands and floating supplies to collect | Models, textures, crafting, the cartoon look |
| **Seawolf class** | Smooth rubber-tiled hull, tall sail with a small wedge at its foot, six tail fins, modern control room | Exact plans and real crew procedures; 4 tubes instead of 8, so loading stays fun |

All models, textures and sound effects are original and generated in code. The crew voices were recorded with Microsoft's online voices (`tools/make-voices.py`): fine for playing with friends, but check their terms before selling the game.

## 3. Game loop

1. **Patrol starts.** A convoy is reported somewhere on the chart.
2. **Find it.** Sonar listens for a bearing; Nav reads the chart; Helm steers.
3. **Stalk it.** Dive to periscope depth (9 m), mark the target through the periscope.
4. **Attack.** Weapons picks the target and a loaded tube, then fires a torpedo. Or launch one of four sea-skimming missiles: strong, but everyone sees where it came from.
5. **Survive.** Destroyers hunt the noise and drop depth charges. Go deep, go silent, fix the boat.
6. **Recover.** Surface to refill air and let the reactor catch up. Pick up floating supplies.
7. **Next patrol** is harder. Finish **5 patrols** to win.

**You lose if** the hull reaches 0, the boat floods, or it sinks past crush depth.

## 4. The submarine

```
 BOW                                                              STERN
 ┌──────────────┬───────────────────────┬──────────────┬──────────────┐
 │ TORPEDO ROOM │ CONTROL ROOM          │ CREW MESS    │ ENGINE ROOM  │
 │ 4 tubes      │ Helm       Ballast    │ Bunks        │ Turbines     │
 │ Torpedo rack │ Sonar      Weapons    │ Coffee       │ Reactor panel│
 │              │    Periscope          │              │ Bilge pump   │
 │              │ Nav chart  Ladder ↑   │              │              │
 └──────────────┴───────────────────────┴──────────────┴──────────────┘
                              ↑ ladder to the BRIDGE on top of the sail (surfaced only)
```

Watertight doors between rooms can be shut to stop water spreading.

## 5. Crew jobs

| Station | Job | Needs help from |
|---|---|---|
| **Helm** | Speed and steering, silent running | Nav / Periscope for a course |
| **Ballast** | Depth, emergency blow | Everyone, before diving |
| **Sonar** | Find and track ships by sound; active ping (loud!) | – |
| **Periscope** | See and mark targets, raise and lower it; works at periscope depth | Ballast |
| **Weapons** | Pick target and tube, fire. Maximum 30 m deep | Periscope / Sonar for the solution, Loader |
| **Nav chart** | Shared map of contacts, set a waypoint | Sonar |
| **Loader** | Work the loading machine: breech, tray, ram, cable, breech shut | – |
| **Damage control** | Wrench for leaks and broken machines, extinguisher for fires, pump | – |
| **Bridge binoculars** | See far and mark targets, surfaced only | Ballast |

**Two players:** one takes Helm + Ballast + Nav; the other Sonar/Periscope + Weapons. Both repair.
Incident rate and escort numbers scale with crew size, so it is playable with 1 and busy with 6.

## 6. Controls

| Where | Keys |
|---|---|
| Walking | `WASD` move, mouse look, `Shift` run, `Space` jump, `E` use / leave station / sit down, hold `E` repair |
| In a chair | Mouse look, `E` use the console in front of you, `Space` or walking stands up |
| Helm | `W/S` engine order, `A/D` rudder, `Z` silent running, `C` outside camera |
| Ballast | `W/S` target depth, `1` surface `2` periscope `3` 40 m `4` 80 m, `Space` emergency blow |
| Sonar | `A/D` or mouse turn hydrophone, `Space` active ping |
| Periscope | Mouse aim, wheel zoom, left click mark target |
| Weapons | `A/D` target, `1–4` tube, `W/S` aim offset, `Space` torpedo, `Q` missile |
| Nav | Click to set a waypoint, wheel zoom |
| Binoculars | Mouse look, wheel zoom, left click mark target |
| Anywhere | hold `V` to talk, `Enter` or `T` chat, `Tab` help, `M` sound, `N` crew voices, `F11` full screen |

## 7. Rules that create teamwork

- **Noise:** faster means louder. Destroyers hear you. Silent running is slow but quiet.
- **Sight:** a raised periscope or surfaced hull can be seen.
- **Solution quality:** a fresh periscope mark hits; an old mark or a sonar-only track misses more.
- **Reactor** runs hot at high speed: slow down and it recovers. **Air** stays fresh until something burns; the surface refills it.
- **Depth** hides you, but below 100 m the hull starts leaking.
- **Water** makes the boat heavy. Too much and Ballast cannot hold depth.

## 8. Graphics

- **Goal:** realistic, but light enough for a normal gaming laptop.
- **Sea and sky:** real wave shapes, reflections of the actual sky, sun glitter, broken foam, layered clouds.
- **Submarine:** black rubber-tiled hull, clean sail, masts and six tail fins.
- **Interior:** painted steel, pipes, cable trays, modern screens, soft shadows. Red light when a destroyer hunts you.
- **Ships:** container ship, tanker and a modern destroyer, with rust, rails, windows and lights.
- **Underwater:** dark teal water, light shafts, drifting particles, fish.
- **Light changes per patrol:** day → golden hour → storm → dusk → night.
- **Crew:** six stylised sailors with strong faces: coloured coveralls with rolled sleeves and gloves, or sailor uniforms. Names overhead.
- **Sound:** the crew reports bearings, launches, damage and orders, counts down to impact, cheers on a hit, and talks over each other in battle.

## 9. Technology

- **Client:** Three.js in the browser, or in its own window through the Windows game file. Nothing for friends to install.
- **Server:** Node.js + WebSocket. It owns the world so every player sees the same battle.
- **Rooms:** 4-letter code; join mid-game at any time. The game looks for the code on your local network by itself.
- **Network:** same Wi-Fi, or a virtual LAN such as Radmin VPN.

## 10. Build order

1. Server, rooms and simulation (with automated tests)
2. Ocean, islands, ships, submarine exterior
3. Interior, movement, crew avatars, stations
4. Damage, fire, flooding, HUD, sound
5. Two-player test, then polish

## 11. Later ideas (not in this version)

Submarine vs submarine, aircraft, upgrades between patrols, saved campaigns.

## Version 4: new look

- People, hands, pipe wrench, bolted pipe joints and electrical boxes are sculpted in code (`tools/sculpt`). Rebuild with `node tools/sculpt/build.mjs`, or give name prefixes (`head`, `wrench`) for only those parts. Result: `public/models/`.
- Rooms stay mostly clean. Rust belongs on tools and old iron pipes.
- On-screen design: torn paper orders, label-tape news, riveted plates, stitched name tapes. No coloured bars on the left of boxes.
- Leak streams stop at the first table, bench or machine below them (`mapTops` in `public/js/interior.js`).

## Version 5: sitting and talking

- **Seats:** the four console chairs and the two mess benches (`SEATS` in `shared/world.js`). One person each. A console and its chair belong together.
- **Text chat:** `Enter` opens the notebook with everything said so far.
- **Voice chat:** same idea as Gudang Ricuh. The microphone is packed small (`public/js/adpcm.js`) and passed on by the host's server over the game connection. People in the same room are heard from where they stand, people in other rooms over the intercom. Settings are on the help page (`Tab`): hold V or always on, which microphone, volume per person.
- **Microphone rule:** browsers only allow it on a page from this computer. So the game file keeps its own page when you join a friend and connects only the game line to the friend's computer. Friends who open the plain link in a browser can listen and type, but not speak.

## Version 6: a working boat

**The crew works by itself.** Six sailors (Marlow, Finn, Rosa, Otis, Greta, Milo) man every post nobody plays.
A friend who joins picks a sailor and takes over that person. Walk up to a post and press E to take it. Leave, and a sailor comes back.
Press **O** to give orders: attack, periscope depth, go deep, surface, waypoint, all stop, hold fire.

**Nothing breaks without a cause.** Leaks, fires and broken machines come from torpedoes, depth charges, shells, collisions and deep water.
A leak near the hit floods that room. Water stays. The drain pump works at the surface, weakly down to 14 m, not below.

**Torpedoes against us.** A hunting destroyer fires homing torpedoes. Answers: countermeasure (X, six on board), a hard turn at speed that leaves a whirl, change of depth.
To get away: under 60 m, slow and silent, its pings often find nothing.

**Loading a tube** (hold E): drain it and open the breech, tray machine lifts a torpedo from the rack of that side, ram pushes it in, connect the cable, shut the breech.
Tubes 1 and 3 are on the left, 2 and 4 on the right, and the torpedo leaves from that side. Before a shot the tube floods for about 3 seconds.

**Driving.** Helm: A/D rudder, W/S planes (W = nose down), R/F engine. Ballast: main tanks must flood before she dives; W/S trims the depth.
The ballast valve is turned by hand: to the left the air goes in and she rises, to the right the tanks vent and she dives.
**Periscope:** W/S raises and lowers the mast, and the view is from the head of the mast. Too fast with the mast up bends it. A high mast is easier to see.

Sources: torpedo tubes (Wikipedia, Naval Undersea Museum, US patent 5208422), ship control trainer (DVIDS, PBS NewsHour), countermeasures (The War Zone).

## Version 7: battle stations and missions

**Battle stations.** A red button under a guard in the control room, or the B key. The lights turn red, the three watertight doors shut, the crew runs, and tubes load a third faster. The price is noise. It also sounds by itself when a hunt starts, and ends when the sea is quiet again.

**Six patrols, four kinds of work.** Convoys (1, 3, 6), rescue (2: surface and stop beside three life rafts), submarine hunt (4) and a spy mission (5: two pictures of a ship, from two sides, within 380 m, unseen). Each kind is described in `shared/missions.js` and runs in `server/missions.js`.

**The enemy submarine.** She changes depth, listens, fires torpedoes, turns away from ours and sometimes drops a decoy. Only sonar finds her. A torpedo aimed at her dives to her depth and homes in.

**The home harbour.** The boat starts alongside the quay of the first island with 6 of 10 torpedoes in the racks. The crane needs 10 seconds for each torpedo, 5.5 with a player at the levers; dock hands bring one crate every 10 seconds, players can carry them too. Alongside, the hull is repaired and the air and reactor recover. Ringing up the engine lets go the lines: everybody outside goes below, the loading hatch shuts and two tugs pull her clear. Coming back: surface within 120 m of the anchor mark at less than 6 m/s. Between two patrols the crew is called home when fewer than 5 torpedoes are left or the hull is under 50. The last patrol ends in the harbour. Places and walking: `shared/harbour.js`; rules: `server/harbour.js`; models: `public/js/harbour.js`.

**Lighter graphics.** Sculpted parts have three levels of detail, noise comes from one small texture, shadows are drawn with simple shapes, and Settings has Light, Normal and High and a limit for frames per second.

**Training.** Thirteen lessons, each with a text, a spoken order and an arrow over the next thing to use. The computer crew stays passive, nothing can sink the boat, and the first patrol follows.

**Difficulty.** Checked with computer crews alone, twelve runs each: nearly every run of patrols 1, 2, 4 and 5 is finished, about six in ten of patrol 3, and one in three of patrol 6.

## Version 7.2: the real sea and the captain's panels

**The map.** North Atlantic and Norwegian Sea around 66 N 5 E, 1 km of the real world is 2 m here. The coasts are drawn by hand from longitudes and latitudes (`shared/coast.js`). `server/seaway.js` finds the way by sea around the land for the computer crew and the convoys.

**The captain's panels** lie over the normal view (`public/js/captain.js`). Each can be folded into an icon. A post that a friend has taken gets an order on his screen instead (`server/conn.js`).

**Recognition cards.** `public/js/profiles.js` draws a silhouette and facts for every class. The pictures come from the game's own models by `tools/make-profiles.js`.

**At a post** the head turns 30 degrees to every side.

**Boats.** Seawolf, Kilo, Akula and Typhoon, chosen in the barracks. Patrol 7 needs the Typhoon.

## Version 8: two navies

**Sides.** First the navy, American or Russian, then the boat: ten submarines and fifteen warships. Bases, uniforms, flags and enemies follow the side.

**Warships.** `server/fleet.js` runs them, `public/js/fleet` draws them. They guard convoys and a carrier group. Guns, launchers, close-in guns and launcher lids move when they work, funnels smoke, and doors lead out on deck.

**Orders.** One mission, then harbour: an officer hands over the next folder. After the eighth patrol new ones keep coming. Time can run 2, 4 or 8 times faster while nobody is near.

**The Mystic.** A rescue submarine for two, lined up by hand.

**Weather.** `shared/sky.js` turns clear, cloud, rain and storm by itself. Rain shortens the view, a storm raises the sea. A storm patrol stays rough, a training trip stays calm.

**Mines and masts.** Mined waters show on the chart once we are close. Radar and ESM masts come up only at periscope depth.

**Over the internet.** `public/js/online.js`: PeerJS introduces the two computers, then they talk directly. The host's page passes the lines on to its own server, which only lets a guest onto the boat with that code. It can be switched off in the settings.
