# Parvaaz — WebGL2 Multinational Air, EW & Network-Centric Combat Simulator

**[Watch the full demo, just under three minutes](docs/video/parvaaz-showcase.mp4)**, the [74-second trailer](docs/video/parvaaz-trailer.mp4) or the [longer look at how combat works](docs/video/parvaaz-demo.mp4). All are filmed inside the game by `tools/video`, with original scores.

A browser flight-combat sim on **Three.js / WebGL2**: a custom 6-DoF flight model, custom GLSL shaders,
live-synthesised WebAudio jet sound, and a network-centric battlespace (AWACS, Link-16, IADS, electronic warfare).

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173, on this computer only
npm run c2         # optional Node tactical C2 server on :8787
npm run build      # type-check + production bundle in dist/, with the models packed to a third of their size (2 minutes the first time)
npm test           # engine, combat and damage checks
npm run engagements # how each kind of fight turns out at every difficulty level
```

On Windows, use Command Prompt: PowerShell can block `npm`. To play, `npm run build` and then `npm run preview` is smoother than `npm run dev`. The first build takes a few minutes, because it packs every model.

## Features

- **30 playable aircraft**: F-22A, F-35A, F-15EX, F-16V, F/A-18F, A-10C, B-1B, B-2A, J-20A, J-35, J-15, J-10C, JF-17C Block III,
  Rafale F4, Eurofighter Typhoon T4, Gripen, Mirage 2000-5F, Mirage IV, Mirage 5, AVIC LDMF (a concept, shown for Pakistan as a possible future jet), Su-57, Su-35S, Su-30SM, Su-27SM3, Su-34, Su-25SM3, MiG-29S,
  MiG-31BM, Tu-22M3, Tu-95M, Tu-148. Each has its own flight tuning, radar/EW suite and gun.
- **Artist-modelled PBR `.glb` airframes** with real 3D cockpits. Cockpit view (`C`) puts you inside the textured
  cockpit with live 3D MFDs (Link-16 TSD, SMS/EW spectrum, AESA B-scope), a HUD combiner, warning lights and an
  animated HOTAS.
- **Armory**: 25 munitions with per-airframe compatibility (PL-15/17, Meteor, MICA, IRIS-T, AIM-120D/260, R-77M/R-37M,
  CM-400AKG, YJ-91, LD-10, AGM-88G, SPEAR-EW, Brimstone 3, AASM Hammer and more).
- **Electronic warfare**: `J` cycles STBY / ECM jamming / ECCM burn-through, with home-on-jam against Krasukha-4,
  JN-1101 and Scorpius-G jammers.
- **IADS & ground forces**: S-400, HQ-9B, Patriot PAC-3, Buk-M3 and Pantsir/SHORAD sites, C2 radars, EW trucks and
  armour, all rendered from real 3D unit meshes.
- **AWACS "SKY EYE"**: BRAA tasking and radio orders (`T`, `Alt+1..4`), plus a north-up Link-16 battlespace display (`N`).
- **Theatres**: the Jungfrau region of the Swiss Alps, Zion canyon country, and Saipan and Tinian, each 64 km square,
  built from measured elevation and Sentinel-2 imagery (`tools/bake/bake_terrain.py`). PBR materials, physically based atmosphere and
  volumetric clouds, SMAA, bloom.

### Sides, conditions and missions

Pick your side and your enemy in the hangar. Each side brings its own jets, missile batteries, tanks, ships, submarine and drones (`src/combat/Blocs.ts`):

- China, Pakistan and allies
- NATO
- Russia, India, Iran, North Korea and allies
- The rest of the world

Time of day (dawn, day, golden hour, dusk, night) and weather (clear, fair, overcast, storm, fog) can be set for any mission. Cloud and rain shorten the reach of heat seekers and cameras, storms shake the jet, and **5** switches night vision on. Missions are in `src/combat/Missions.ts`; most have a goal that wins them, and the drone attack can be lost.

### India v Pakistan

A war of its own, chosen in the hangar and playable from either country. It is fiction; the ground is real.

- **Thirteen fronts**, 64 km across, from open data: the Line of Control at Poonch, Kashmir Valley, Kargil, Islamabad, the Jhelum at Mangla, Sialkot, Lahore and Amritsar, the Sutlej at Sri Ganganagar, Delhi, the Thar desert, Karachi, Sir Creek and Mumbai. Towns carry their real names, airports their real codes, and the border runs where it runs today. Each side's bases, launchers and units stay on its own soil. Around the capitals and the coast the attacker comes from beyond the map.
- **66 real monuments** at their real places, from the Badshahi Mosque, the Faisal Mosque and the Mazar-e-Quaid to India Gate, the Red Fort and the Golden Temple. None of them is ever a target.
- **Formations:** the strike, armoured, holding, mountain and missile forces of both armies, as encyclopedias describe them. One of them can be committed to each sortie, and rests after a defeat.
- **Real places, made-up targets:** landmarks and garrison towns are rounded to about 10 km. The sites that missions attack, with their plans and guards, are invented. Dams and nuclear plants are never targets.
- **35 missions** in seven campaigns across army, air force, navy, space and cyber, two of them with nuclear weapons. The war room shows them on a map of the subcontinent. Winning a domain helps in every later mission, a defeat brings one more enemy fighter, and three domains open the last battle. Each country's war is saved in the browser.
- **Cyber cell:** `-` chooses an attack and `=` starts it, or throws out an intruder. It can cut the command network, blind radars, jam a satellite or wreck a building from within 22 km. Every attack raises the trace, and at 100 the cell is locked out for a while.

- **Forces of both sides:** ballistic missile launchers (Prithvi, Pralay, Agni-P, Shaurya; Fatah, Ghaznavi, Nasr, Shaheen, Ababeel), layered air defence, armour, submarines and satellites. The names come from open sources; numbers, ranges and speeds are made up for the game. Two weapons are pure fiction, so that both sides can fight everywhere: Pakistan's anti-satellite missile and its submarine-launched ballistic missile.
- **Nuclear weapons are answered.** 45 seconds after yours, theirs leaves the silo or a launcher, unless you destroyed it first.

The missions are in `src/combat/IndoPakMissions.ts`, the running war in `src/combat/IndoPakWar.ts` and the cyber cell in `src/combat/CyberOps.ts`. Borders come from Natural Earth and show who runs a place today; they take no side in any claim.

### Strikes, and watching them

`8` chooses a strike, `9` its target and `0` orders it: cruise, ballistic and anti-ship missiles, bombers, long-range interceptors, anti-satellite missiles and replacement satellites, and from submarines torpedoes, cruise missiles and nuclear missiles. Nuclear strikes ask twice.

The enemy calls in strikes too. Your batteries and ships try to stop them, and an incoming missile is the first target of your interceptors. The strike camera shows the launch and the impact of every strike, on both sides, whenever your jet is safe; the stick or `L` brings you back. **STRIKE CAMERA** in the hangar limits it to your own strikes or switches it off. See `src/combat/StrikeCommand.ts`, `src/combat/EnemyStrikes.ts` and `src/camera/StrikeShow.ts`.

### War on land, at sea and under it

- **Ground:** tanks fight tanks, convoys drive to the front, rocket artillery and ballistic missile launchers fire at your bases. Flak bursts at your height up to 3.6 km, and soldiers with shoulder-launched missiles fire without any radar warning.
- **Sea:** missile boats, explosive sea drones and allied destroyers and frigates that defend themselves.
- **Under water:** submarines and underwater drones are on no radar. Fly low, drop sonobuoys with **6** until two hear the same boat, then drop a homing torpedo with **7**. They also give themselves away when they fire.
- **Drones:** spotter drones pass your position on until you shoot them down, and unmanned wingmen fly and fight beside you.

Iron Valley, Tidebreaker and Grand Operation run in phases: finish one and the next begins. The units are in `src/combat/WarForces.ts`.

### Take-off, landing and carriers

Choose **START: RUNWAY** or **CARRIER** in the hangar, or fly a mission that begins there: First Solo, Scramble, Flight Deck.

- **Take off:** hold **Shift** for full power. On the American carrier the catapult fires by itself; on the Liaoning the brakes let go and the ski-jump throws you up. Pull up gently with **S**, then wheels up with **G**.
- **Land:** below 320 knots press **G**. Follow the needles and the amber ball to the runway, at about 145 knots. On a carrier put the wheels down before the wires; miss them all and you go round again. Hold **B** for the wheel brakes.
- **Stop** on the ground and the crew repairs, refuels and rearms the jet, then moves it back to the start.

The wheels, wires and catapult are in `src/physics/GroundRoll.ts`, runways and decks in `src/world/Airfields.ts`. Bombers are too big for the carriers.

### Difficulty levels

Choose the level at the top of the hangar. Changing it restarts the mission.

| | Amateur | Real | Battlespace |
|---|---|---|---|
| Hits and system damage | About half | Full | A little above full |
| Touching the ground | A shallow scrape is survivable | Fatal | Fatal |
| Automatic pull-up | Every jet | F-16, F-22 and F-35 | None |
| Jets per mission | Unlimited | Three | One |
| Rearm and repair [R] | Anywhere | Clear of enemy fighters | Near the start point |
| Missiles in the air against you | One | Up to three | Up to six, in pairs |
| Enemy attacks on allies | None | Wingman, warship | Also the AWACS and the drone |
| Extra forces | None | None | Two fighters, one battery, radars held silent for ambush |

Hits break what is nearest the burst: engine, hydraulics, either wing, radar or fuel tanks. Damage costs thrust, control, lift, detection range and fuel. Throttle back to put out an engine fire.

## Controls (summary)

| Key | Action | Key | Action |
|---|---|---|---|
| Mouse / W S A D Q E | Stick / pitch, roll, yaw | Shift / Ctrl | Throttle & afterburner |
| C | Cockpit / chase camera | V | Post-stall TVC mode |
| Tab | Cycle radar lock | 1–4 | Weapon slot / master mode |
| Space / LMB | Gun | F / Enter / RMB | Launch selected weapon |
| X | Flares / chaff | J (or Y) | EW mode |
| T, Alt+1..4 | AWACS commands | N / M | Battlespace display / tactical map |
| L | 3D Link-16 lines | Z / K | Radar zoom / missile camera |
| B | Airbrake | G | Gear |
| R | Reset sortie | H / U | Help overlay / audio |

### Sensors, countermeasures and cockpit displays

| Key | Action |
|---|---|
| `I` | Radar mode: TWS, RWS, STT, ACM, GMTI (ground), SEA (ships) |
| `O` | Launch a decoy (two per loadout) |
| `5` | Night vision |
| `6` | Drop a sonobuoy (12) |
| `7` | Drop a homing torpedo (3) |
| `-` `=` | Choose a cyber attack, and start it or throw out an intruder (India v Pakistan) |
| `P` | Dazzle the hostile reconnaissance satellite |
| `[` `]` `\` | Change the left, centre and right cockpit display |

Display pages: situation, radar, live targeting camera, threats/EW, stores, engine and space.

## Project layout

- `src/physics/` — ISA atmosphere and 6-DoF flight model (FBW / PSM flight-control modes, thrust vectoring)
- `src/aircraft/` — aircraft registry, `.glb` model loader, 3D cockpit avionics rig
- `src/combat/TacticalDirector.ts` — entities, missions, IADS, EW, AWACS, missile guidance
- `src/weapons/WeaponRegistry.ts` — munition specs and compatibility
- `src/shaders/`, `src/world/` — terrain, water, afterburner and post-processing shaders
- `src/audio/` — real-time jet / weapon / RWR sound synthesis
- `server/` — optional Node tactical C2 server
- `tools/` — asset download, packing and QA scripts
- `public/models/` — aircraft and unit `.glb` assets (see [ATTRIBUTION.md](public/models/ATTRIBUTION.md))

## Asset licensing

Some 3D models are third-party works, including CC BY-NC-SA 4.0 (non-commercial) assets and community models
with no stated license. See [public/models/ATTRIBUTION.md](public/models/ATTRIBUTION.md) before redistributing
or using this project commercially.
