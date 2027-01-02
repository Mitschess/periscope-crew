"""Records the crew. Needs: pip install edge-tts, and ffmpeg. Run from the project folder: python tools/make-voices.py
Every line becomes a short clip; all clips go into public/sound/voice.bin, with voice.json saying where each one starts."""
import asyncio, json, os, re, subprocess, sys, tempfile, hashlib
import edge_tts

# Everybody has the deep, dry sonar voice. Small steps in pitch and speed make eleven men out of it.
E = 'en-US-EricNeural'
CAST = {  # role: voice, speed, pitch
    'co': (E, '+6%', '-6Hz'), 'sonar': (E, '+13%', '+0Hz'), 'weps': (E, '+14%', '-3Hz'),      # lower than this the voice starts to creak
    'pilot': (E, '+9%', '-5Hz'), 'xo': (E, '+12%', '-2Hz'), 'torp': (E, '+10%', '-7Hz'),
    'eng': (E, '+8%', '-4Hz'), 'hand': (E, '+15%', '+2Hz'), 'hand2': (E, '+12%', '-6Hz'), 'hand3': (E, '+16%', '+5Hz'), 'hand4': (E, '+10%', '-1Hz'),
}
D = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner']
say = lambda n, w=3: ' '.join(D[int(c)] for c in str(n).zfill(w))
L = {}
def add(role, **lines):
    for k, t in lines.items(): L[f'{role}/{k}'] = t

for b in range(0, 360, 5):
    L[f'sonar/b{b}'] = f'Bearing, {say(b)}.'; L[f'xo/b{b}'] = f'Bearing, {say(b)}.'
for h in range(2, 16):
    t = (f'{D[h].capitalize()} hundred' if h < 10 else 'One thousand' + ('' if h == 10 else f', {D[h - 10]} hundred')).replace('niner', 'nine').replace('Niner', 'Nine')
    L[f'xo/r{h}'] = f'Range, {t} meters.'
for n in range(1, 13): L[f'sonar/s{n}'] = f'Designate, Sierra {["one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"][n-1]}.'
for n in range(1, 5):
    w = ['one', 'two', 'three', 'four'][n - 1]
    L[f'weps/fired{n}'] = f'Tube {w}, fired electrically!'; L[f'torp/loaded{n}'] = f'Conn, torpedo room. Tube {w} loaded, and ready in all respects.'; L[f'co/shoot{n}'] = f'Shoot, tube {w}!'
for n, w in zip((30, 20, 10), ('Thirty', 'Twenty', 'Ten')): L[f'weps/t{n}'] = f'{w} seconds to impact!'
for n, w in zip(range(1, 6), ('One!', 'Two!', 'Three!', 'Four!', 'Impact in five!')): L[f'weps/t{n}'] = w

add('co', first='All stations. Begin the patrol.', stand='Secure from battle stations.', firing='Firing point procedures.', match='Match bearings, and shoot!', shootm='Missile away! Shoot!', hit='Good hit! Good hit!', hit2="That's a kill. Well done, everybody.", aye='Conn, aye.', aye2='Very well.', battle='Man battle stations!', deep='Take us deep! Hard dive!', quiet='Rig for ultra quiet.', normal='Secure from ultra quiet.', brace='All hands, brace for impact!', reload='Torpedo room, conn. Reload!', damage='Damage report! All stations!', hunted='Destroyer is on to us. Battle stations!', lost="They've lost us. Steady as she goes.", track='Track that contact.', miss='Missed! Set up another shot.', home='We did it. Take us home.', again='New orders. Find me that convoy.', blow='Emergency blow! Blow all main ballast!', surf='Surface the ship.', down='Prepare to dive.', close='Left full rudder! Get us out of here!', sink="She's going down.", next='Next target. Stay sharp.')
add('sonar', new='Conn, sonar! New contact.', regain='Conn, sonar. Contact holds.', merch='Classified, merchant.', war='Classified, warship!', run='Conn, sonar. Own ship\'s unit, running hot, straight and normal.', boom='Conn, sonar! Loud explosion in the water!', breakup='Conn, sonar. Breaking up noises.', breakup2='Conn, sonar. Hull popping. She is going down.', ping='Conn, sonar! Active sonar!', ping2='She is pinging us!', charge='Splashes! Depth charges in the water!', charge2='Depth charges overhead!', speed='Conn, sonar! Destroyer increasing speed!', fade='Conn, sonar. Contact is fading.', away='Conn, sonar. Missile has cleared the water.', quiet='Conn, sonar. All quiet.', screws='High speed screws, closing!', own='Conn, sonar. Going active.', miss='Conn, sonar. No detonation. Unit has passed the target.', hitm='Conn, sonar! Explosion on the surface!')
add('weps', ready='Ship ready! Weapon ready! Solution ready!', set='Set!', standby='Stand by!', impact='Impact!', mready='Missile ready in all respects.', maway='Missile away! Missile away!', mrun='Good boost. Good flight.', mterm='Missile is terminal!', acquire='Weapon has acquired! Weapon has acquired!', home='Weapon is homing!', wire='Good wire. Weapon is running.', hit='Direct hit!', shot='They shot it down!', empty='All tubes expended.', search='Weapon is in search.', track='Solution is tracking.')
add('eng', doors='Watertight doors shut.')
# version 7: missions and the training trip
add('co', mrescue='Sailors are in life rafts out there. Find them, and bring them home.', mhunter='There is an enemy submarine in these waters. Keep quiet. Sonar, find her.', mphoto='Headquarters wants pictures of that ship, from two sides. Nobody must see us.', mlast='This is the last one. A submarine guards the convoy. Stay sharp.', raft='Survivors are aboard. On to the next raft.', raftall='That is everybody. Take us down.', photo='Good picture. Now, the other side.', photoall='We have what we need. Slip away, quietly.')
# two kinds of torpedo, and the gatling guns of warships
add('weps', wirecut='Lost the wire! Weapon is on its own!', strain='Easy! Easy! The wire is tight!', active='Weapon is active. It is homing by itself.', ciws='Their guns are shooting at it!')
add('sonar', sub='Submerged contact. That is a submarine!', edecoy='She dropped a decoy!')
add('xo', l0='Welcome aboard. Walk to the front, and take over the helm.', l1='Good. Give us some speed. Set the engine to half.', l2='Now turn the boat to the course on your screen.', l3='Well done. Take over the ballast panel, and dive to periscope depth.', l4='Go to the periscope, and raise it.', l5='There is a ship out there. Find it, and mark it.', l6='Now go to weapons, and sink that ship.', l7='Nice shot. Go forward, and load the empty tube.', l8='Pipe burst in the control room! Seal the leak!', l9='The leak is shut. Bring us to the surface, and pump the water out.', l10='Now hit the red button. Battle stations!', l11='Torpedo coming! Launch a countermeasure!', l12='That was everything, sailor. You are ready for your first patrol.')
add('xo', mark='Mark!', obs='Observation, number one scope.', merch='Merchant, in sight.', war='Warship! Warship in sight!', hit="She's hit! Look at that fire!", hit2='Direct hit amidships!', secure='All stations report ready.', range='Target is in range.', close='She is turning toward us!', hunted='Destroyer has detected us!')
# listening: the operator names a sound himself
add('sonar', whale='Biologics. That is a whale.', unsure='Negative. That does not match.')
# the home harbour
add('co', port='Welcome alongside. Take on stores, and fix what is broken.', castoff='Stations for leaving harbor. Let go all lines!', ready='The boat is loaded. Ready for sea.', home='That was the last patrol. Well done, all of you. Set course for home.', low='We are low on stores. Back to the harbor.')
add('pilot', tugs='Tugs alongside. They have our lines.', clear='Clear of the harbor. She answers the helm.')
add('torp', hatch='Loading hatch is open. Stand clear below!', down='Torpedo coming down. Easy. Easy.', next='Weapon stowed. Send the next one!', full='Racks are full. Shut the hatch.')
add('hand', stores='Stores aboard!')
add('hand2', stores='Got it. Pass it along.')
add('pilot', d0='Surface the ship. Pilot, aye.', d9='Periscope depth. Pilot, aye.', d40='Make my depth, four zero meters. Pilot, aye.', d80='Make my depth, eight zero meters. Pilot, aye.', onit='Conn, pilot. On ordered depth.', surfaced='Ship is on the surface.', shallow='Passing one five meters.', deep='Passing five zero meters. Ship is rigged for deep.', crush='Conn, pilot! We are below test depth!', blow='Emergency blow! Pilot, aye!', ground='Grounding! Grounding!', dive='Dive! Dive!')
add('eng', s0='All back two thirds. Maneuvering, aye.', s1='All stop. Maneuvering, aye.', s2='Ahead one third. Maneuvering, aye.', s3='Ahead two thirds. Maneuvering, aye.', s4='Ahead full. Maneuvering, aye.', s5='Ahead flank! Maneuvering, aye!', hot='Conn, maneuvering. Reactor is running hot!', pump='Bilge pump is running.', back='Conn, maneuvering. Turbine is back on line.', broke='Conn, maneuvering! We lost the turbine!')
add('torp', flood='Flooding! Flooding in the torpedo room!', reload='Torpedo room, aye! Moving weapons!', stow='Weapon secured.', clear='Tube is clear. Breech door shut.', launch='Conn, torpedo room. Unit away!')
# version 6: torpedoes coming at us, countermeasures, tubes, pumps and the captain's plans
add('sonar', torp='Torpedo in the water! Torpedo in the water!', torp2='Conn, sonar! Incoming torpedo!', homing='Torpedo is active! It has us!', dodged='Conn, sonar. Torpedo has lost us.', decoyed='Torpedo is chasing the decoy!', cav='Conn, sonar. We are cavitating.')
add('co', cm='Launch countermeasures!', evade='Hard over! Ahead flank!', up='Up scope.', dn='Down scope.', pump='Surface, and pump her dry.', search='Bring us to the convoy. Periscope depth.', attack='We have a target. Close the range.', well='Conn has the deck.')
add('pilot', cm='Countermeasure away!', vent='Opening main ballast tank vents.', d='Pilot, aye. Changing depth.')
add('xo', up='Up scope.', dn='Down scope.')
add('weps', hit='Torpedo hit on us!')
# The last job
add('co', order2='Launch order received. Weapons, type the code.', still='Take her to launch depth. Engine stop. Hold her still.', keys='Two sailors to the locks. Turn the keys, together.', after='Missile is clear. Now get us deep.', wave='Shock wave is coming. Hold on to something!', quietnow="It is done. Nobody lived there. Let us go home.")
add('weps', armed='Code accepted.', silo='Silo is open! Missile ready!', count='Both keys turned! Launching, in three, two, one!', bigshot='Missile away! Missile away!')
add('xo', flash='Flash on the horizon! Look away!')
add('pilot', shock='She holds! The boat holds!', conn='Captain has the conn.', course='Coming to the new course, aye.', bell='Answering bells, aye.', stop='All stop, aye.')
add('co', course='Helm, come to the new course.')
for n, w in enumerate(('one', 'two', 'three', 'four'), 1): L[f'weps/flood{n}'] = f'Flooding tube {w}. Opening outer door.'; L[f'torp/breech{n}'] = f'Tube {w} is drained. Breech door open.'
add('torp', tray='Weapon on the tray.', ram='Ramming! Stand clear!', cable='Weapon is home. Connect the cable.')
add('eng', drain='Drain pump is running.', dry='The boat is dry.')
for i, r in enumerate(('control room', 'crew mess', 'engine room'), 1): L[f'hand/flood{i}'] = f'Flooding! Flooding in the {r}!'
for i, r in enumerate(('torpedo room', 'control room', 'crew mess', 'engine room')): L[f'hand2/fire{i}'] = f'Fire! Fire in the {r}!'
add('hand', fixed='Flooding is stopped!', out='Fire is out!', power='Equipment is back on line.', broke='Equipment failure!')
CHEER = ['Yes!', 'Woo!', 'Yeah!', 'Got him!', 'Alright!', 'Woohoo!']
for r in ('hand', 'hand2', 'hand3', 'hand4', 'torp', 'eng', 'xo', 'pilot'):
    for i, t in enumerate(CHEER[:4] if r != 'xo' else ['Yes!', 'Yeah!', 'Nice!', 'We got her!']): L[f'{r}/cheer{i}'] = t
CHAT = ['Tracking party, update the plot.', 'Bearing drift is left.', 'Copy, bearing drift left.', 'Trim is good.', 'Depth is steady.', 'Check your gain.', 'Recorders are running.', 'Plot holds course and speed.', 'Keep an eye on that one.', 'Gyro checks.', 'Ventilation is lined up.', 'Pressure is normal.', 'Phone talkers, stand by.', 'Hydraulics look good.', 'Logging it now.', 'Watch section two, relieve the watch.', 'Narrow band is clean.', 'Is there any coffee left?', 'Say again?', 'Aye, aye.']
FIGHT = ['Solution is good! Solution is good!', 'Update the track! Update the track!', 'Bearing is matching!', 'Range is closing!', 'Get me a range! Now!', 'Tube pressure is equalized!', 'Outer door is open!', 'Fire control has it!', 'Keep tracking! Keep tracking!', 'Aye! On it!', 'Stay on that bearing!', 'Hold your depth!', 'Seconds, people! Move!', 'Gyros are matched!', 'Ready on the left! Ready on the right!', 'Phones, clear the line!', 'Plot is updated!', 'Watch the angle!', 'Backup solution is set!', 'Talk to me! What do we have?']
HURT = ['Hang on!', 'Get that valve shut!', 'Lights are out!', 'Medic! We need a medic!', 'Move! Move! Move!', 'Shore it up!', 'Hold on to something!', "That was close!"]
VO = ['hand', 'hand2', 'hand3', 'hand4', 'xo', 'eng', 'pilot', 'torp']
for name, lines in (('calm', CHAT), ('fight', FIGHT), ('hurt', HURT)):
    for i, t in enumerate(lines): L[f'{name}/{i}'] = (VO[(i * 3 + len(name)) % len(VO)], t)

RAW = os.path.join(tempfile.gettempdir(), 'periscope-voices'); os.makedirs(RAW, exist_ok=True)
FILTER = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=75,equalizer=f=3300:t=q:w=1.1:g=-2.5,acompressor=threshold=-20dB:ratio=2:attack=18:release=220:knee=6:makeup=1'      # slow and gentle: a fast compressor makes a deep voice hoarse
async def level(base):
    """One fixed gain for the whole line, so that loud and soft words keep their shape"""
    p = await asyncio.create_subprocess_exec('ffmpeg', '-hide_banner', '-i', base + '.mp3', '-af', FILTER + ',volumedetect', '-f', 'null', '-', stderr=asyncio.subprocess.PIPE); e = (await p.communicate())[1].decode(errors='ignore')
    m = re.search(r'mean_volume: (-?[\d.]+)', e); return round(max(-12, min(18, -19 - float(m[1]))), 1) if m else 0
async def one(sem, key, val):
    role, text = val if isinstance(val, tuple) else (key.split('/')[0], val)
    voice, rate, pitch = CAST[role]
    if key.startswith(('fight', 'hurt')) or 'cheer' in key or text.endswith('!'): rate = f'+{int(rate[1:-1]) + 8}%'; pitch = f'{int(pitch[:-2]) + 5:+d}Hz'
    base = os.path.join(RAW, hashlib.md5(f'{voice}{rate}{pitch}{text}'.encode()).hexdigest()); out = base + '.soft.mp3'
    async with sem:
        for a in range(6):
            if os.path.exists(out) and os.path.getsize(out) > 300: break
            try:
                await asyncio.wait_for(edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume='+0%').save(base + '.mp3'), 25)
                p = await asyncio.create_subprocess_exec('ffmpeg', '-y', '-loglevel', 'error', '-i', base + '.mp3', '-af', f'{FILTER},volume={await level(base)}dB,alimiter=limit=0.8:attack=8:release=120:level=false', '-ac', '1', '-ar', '24000', '-b:a', '64k', '-write_xing', '0', '-map_metadata', '-1', out); await p.wait()
            except Exception as e:
                if a == 5: print('FAILED', key, type(e).__name__, e)
                await asyncio.sleep(1 + a * 2)
    return key, text, out
async def main():
    sem = asyncio.Semaphore(6); res = await asyncio.gather(*(one(sem, k, v) for k, v in L.items()))
    index, blob = {}, bytearray()
    for key, text, out in res:
        if not os.path.exists(out): sys.exit(f'missing {key}')
        d = open(out, 'rb').read(); index[key] = [len(blob), len(d), text]; blob += d
    os.makedirs('public/sound', exist_ok=True); open('public/sound/voice.bin', 'wb').write(blob); json.dump(index, open('public/sound/voice.json', 'w'), separators=(',', ':'))
    print(len(index), 'lines', len(blob) // 1024, 'KB')
asyncio.run(main())
