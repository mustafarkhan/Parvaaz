/** India v Pakistan: thirteen real fronts from both ends, both orders of battle, every mission, the cyber cell and the running war. */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { nationOf } from '../src/aircraft/Nations';
import { BLOC_IDS, BLOCS, equipFor, rivalOf, WAR_SIDES } from '../src/combat/Blocs';
import { CYBER_OPS, CyberOps, RELAY_M } from '../src/combat/CyberOps';
import { INDO_PAK_MISSIONS } from '../src/combat/IndoPakMissions';
import { CAMPAIGNS, DOMAINS, FINALE_ID, IndoPakWar, openBattle, REFIT_SORTIES, WINS_TO_HOLD } from '../src/combat/IndoPakWar';
import { MISSION_SCENARIOS } from '../src/combat/Missions';
import { STRIKES } from '../src/combat/StrikeCommand';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { unitLooks } from '../src/combat/UnitLooks';
import { EW_CALLSIGN } from '../src/combat/WarForces';
import { FORMATION_KINDS, FORMATIONS, formationsOn } from '../src/data/formations';
import { FRONT_LINE } from '../src/data/frontLine';
import { AIR_BASES } from '../src/data/southAsia';
import { atMonument, MONUMENTS } from '../src/data/monuments';
import { WAR_PLACES } from '../src/data/warPlaces';
import { WAR_TOWNS } from '../src/data/warTowns';
import { unitName, unitOf } from '../src/data/units';
import { formationLine } from '../src/ui/Briefing';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { VectorEntity, WarSide, WarTheaterId } from '../src/types/sim';
import { isSeaTheater, landOf, WAR_THEATERS } from '../src/world/BattleLayout';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';
import { decodePlan, PLANNED, SECOND_CITY } from '../src/world/CityPlan';
import { decodeTowns } from '../src/world/Towns';
import { THEATERS } from '../src/world/TheaterWorld';

let seed = 5;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const DT = 1 / 20;
const FRONTS = WAR_THEATERS;
/** Fronts with the border or the Line of Control between the two bases. */
const ON_THE_LINE: WarTheaterId[] = ['poonch', 'sialkot', 'thar', 'kashmir', 'kargil', 'lahore', 'jhelum', 'sutlej'];

type World = { layout: ReturnType<typeof prepareHeights>['layout']; ground: (x: number, z: number) => number; water: number };
const worlds = {} as Record<WarTheaterId, Record<WarSide, World>>;
/** How often the way between two points crosses the border. */
const crossings = (id: WarTheaterId, a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const turn = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number): boolean => (qx - px) * (rz - pz) > (qz - pz) * (rx - px);
  let n = 0;
  for (const l of FRONT_LINE[id]) for (let i = 0; i + 3 < l.length; i += 2) {
    const [px, pz, qx, qz] = l.slice(i, i + 4);
    if (turn(a.x, a.z, b.x, b.z, px, pz) !== turn(a.x, a.z, b.x, b.z, qx, qz) && turn(px, pz, qx, qz, a.x, a.z) !== turn(px, pz, qx, qz, b.x, b.z)) n++;
  }
  return n;
};

console.log('Fronts');
for (const id of FRONTS) {
  const raw = new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`)));
  const water = THEATERS[id].waterLevelM;
  const make = (side: WarSide): World => {
    const { heights, layout } = prepareHeights(id, raw, water, side === 'pakistan');
    return { layout, water, ground: (x, z) => sampleHeights(heights, x, z) };
  };
  worlds[id] = { india: make('india'), pakistan: make('pakistan') };
  const { india, pakistan } = worlds[id];
  check(india.layout.homeName === pakistan.layout.enemyName && india.layout.enemyName === pakistan.layout.homeName, `${id}: each side starts from its own end`, `${india.layout.homeName} and ${pakistan.layout.homeName}`);
  const bad: string[] = [];
  for (const [side, w] of Object.entries(worlds[id])) {
    if (w.layout.distanceM < 42000) bad.push(`${side}: too close`);
    if (w.layout.sites.length !== (w.layout.enemyAfar ? 0 : 6)) bad.push(`${side}: ${w.layout.sites.length} sites`);
    for (const s of [...(w.layout.homeAfar ? [] : [w.layout.homeBase]), ...(w.layout.enemyAfar ? [] : [w.layout.enemyBase]), ...w.layout.sites]) if (w.ground(s.x, s.z) <= water + 2) bad.push(`${side}: wet ground`);
    // No airstrip on a cut-off ridge top: just outside the levelled ground the land must not fall away.
    const b = w.layout.homeBase;
    const [fx, fz] = [Math.sin((b.headingDeg * Math.PI) / 180), -Math.cos((b.headingDeg * Math.PI) / 180)];
    let drop = 0;
    if (!w.layout.homeAfar) for (let s = -1400; s <= 1400; s += 140) for (const o of [-560, 560]) drop = Math.max(drop, b.groundM - w.ground(b.x + fx * s - fz * o, b.z + fz * s + fx * o));
    if (drop > 320) bad.push(`${side}: ${Math.round(drop)} m drop beside the runway`);
  }
  // The measured heights do not know the rivers, but the plans of the cities do.
  for (const name of PLANNED.includes(id) ? [id, SECOND_CITY[id] ?? id] : []) {
    const plan = decodePlan(new Uint8Array(gunzipSync(readFileSync(`public/towns/${name}.plan`))).buffer);
    for (const s of [...india.layout.sites, ...pakistan.layout.sites]) {
      const [u, v] = [s.x - plan.x, s.z - plan.z].map((m) => Math.floor((m / plan.spanM + 0.5) * plan.texels));
      if (Math.min(u, v) >= 0 && Math.max(u, v) < plan.texels && (plan.data[v * plan.texels + u] & 15) >= 10) bad.push(`${s.type} stands in the water of ${name}`);
    }
  }
  check(!bad.length, `${id}: bases far apart, six targets, all on dry land`, bad.join('; ') || `${(india.layout.distanceM / 1000).toFixed(0)} km`);
  if (ON_THE_LINE.includes(id)) {
    const n = crossings(id, india.layout.homeBase, pakistan.layout.homeBase);
    check(n % 2 === 1 && india.layout.homeBase.x > pakistan.layout.homeBase.x, `${id}: the border runs between the two bases, with India's to the east`, `${n} crossing`);
  }
  const file = readFileSync(`public/towns/${id}.bin`);
  const towns = decodeTowns(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  check(towns.count > 1000 && towns.roads.length > 50 && existsSync(`public/terrain/${id}.jpg`), `${id}: has its towns, roads and satellite picture`, `${towns.count} buildings, ${towns.roads.length} roads`);
}
{
  // Loose puddles and broken creeks show as specks and dashes from the air.
  const { ground, water } = worlds.sircreek.india;
  const n = 1024;
  const wet = Uint8Array.from({ length: n * n }, (_, i) => Number(ground(((i % n) + 0.5) * 62.5 - 32000, (Math.floor(i / n) + 0.5) * 62.5 - 32000) < water));
  const pools: number[] = [];
  for (let i = 0; i < wet.length; i++) {
    if (wet[i] !== 1) continue;
    const todo = [i];
    wet[i] = 2;
    let size = 0;
    for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
      size++;
      const [x, z] = [at % n, Math.floor(at / n)];
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const next = (z + j) * n + x + k;
        if (x + k < 0 || x + k >= n || wet[next] !== 1) continue;
        wet[next] = 2;
        todo.push(next);
      }
    }
    pools.push(size);
  }
  const small = pools.filter((s) => s < 30).length;
  check(small < 25, 'sircreek: the creeks are joined up, with few loose puddles', `${pools.length} waters, ${small} small`);
}
check(FRONTS.every((id) => worlds[id].india.layout.sea === isSeaTheater(id) && (worlds[id].india.layout.carrier !== null) === isSeaTheater(id) && worlds[id].pakistan.layout.carrier === null), 'Only India sails a carrier', 'as in reality');

{
  // Bases, targets and launchers: none may stand in the other country.
  const bad: string[] = [];
  for (const id of FRONTS) for (const side of WAR_SIDES) {
    const { layout, ground, water } = worlds[id][side];
    const foe = rivalOf(side) as WarSide;
    const there = (what: string, own: WarSide, p: { x: number; z: number }): void => void (landOf(id, p.x, p.z) !== own && bad.push(`${id} ${side}: ${own}'s ${what}`));
    there(layout.homeName, side, layout.homeBase);
    there(layout.enemyName, foe, layout.enemyBase);
    for (const s of layout.sites) there(s.type, foe, s);
    // The same rule, worked out from the border line itself.
    if (ON_THE_LINE.includes(id)) for (const s of layout.sites) if (crossings(id, layout.homeBase, s) % 2 !== 1) bad.push(`${id} ${side}: ${s.type} this side of the line`);
    const d = new TacticalDirector(new THREE.Scene());
    d.side = side;
    d.enemy = foe;
    d.startScenario('ip_patrol', new THREE.Vector3(layout.home.x, 9000, layout.home.z), layout.axisDeg, ground, water, layout);
    d.step(DT, new F22FlightModel().state, false, false, false, false, () => {}, ground, water);
    for (const kind of ['strategic', 'ballistic', 'tactical', 'cruise', 'longsam', 'asat'] as const) for (const hostile of [true, false]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const from = (d.strikes as any).launchSite(kind, hostile, new THREE.Vector3());
      if (from) there(`${kind} launcher`, hostile ? foe : side, from.at);
    }
  }
  check(!bad.length, 'Every base, target, silo and launcher stands in its own country', bad.slice(0, 6).join('; ') || 'both sides of all fronts');
}

console.log('Two sides');
for (const side of WAR_SIDES) {
  const b = BLOCS[side];
  const models = [...Object.values(b.ships).flat(), ...b.war.missileBoat, ...b.war.seaDrone].flatMap((t) => (t.model ? [`units/${t.model}`] : [])).concat(b.parked.map((n) => `units/${n}`), b.deckJet);
  const missing = models.filter((n) => !existsSync(`public/models/${n}.glb`));
  check(rivalOf(side) !== side && WAR_SIDES.includes(rivalOf(side) as WarSide) && b.roster.length > 3 && b.roster.every((a) => a in PLAYABLE_AIRCRAFT) && !missing.length, `${side}: has jets to fly and a model for everything`, missing.join(', ') || b.roster.join(', '));
}
check(!BLOC_IDS.some((id) => WAR_SIDES.includes(id as WarSide)), 'The world war keeps its four sides', BLOC_IDS.join(', '));
check(AIR_BASES.filter((b) => b.side === 'india').length > 8 && AIR_BASES.filter((b) => b.side === 'pakistan').length > 8, 'The war room knows both air forces\' bases', AIR_BASES.length);

console.log('Monuments');
{
  const bad: string[] = [];
  let far = 0;
  for (const id of FRONTS) for (const m of MONUMENTS[id] ?? []) {
    if (!existsSync(`public/models/monuments/${m.model}.glb`)) bad.push(`${m.name}: no model`);
    if (Math.max(Math.abs(m.x), Math.abs(m.z)) > 32000) bad.push(`${m.name}: off the map`);
    if (m.side !== 'both' && landOf(id, m.x, m.z) !== m.side) bad.push(`${m.name}: in the wrong country`);
    for (const side of WAR_SIDES) {
      const { layout, ground, water } = worlds[id][side];
      // These three stand in the sea for real, on a base that is part of the model.
      if (!['sea_link', 'gateway_of_india', 'haji_ali'].includes(m.model) && ground(m.x, m.z) < water) bad.push(`${m.name}: in the water`);
      for (const s of layout.sites) if (atMonument(id, s.x, s.z, 600)) bad.push(`${m.name}: next to a ${s.type}`);
      for (const b of [layout.homeBase, layout.enemyBase]) if (atMonument(id, b.x, b.z, 1200)) bad.push(`${m.name}: on a runway`);
      // Its grounds are level, except on the waterfront and on a hilltop.
      const a = (m.facesDeg * Math.PI) / 180;
      const corner = (px: number, pz: number): number => ground(m.x + px * Math.cos(a) - pz * Math.sin(a), m.z + px * Math.sin(a) + pz * Math.cos(a));
      const ys = [corner(m.plot[0], m.plot[2]), corner(m.plot[1], m.plot[2]), corner(m.plot[0], m.plot[3]), corner(m.plot[1], m.plot[3])];
      const off = Math.max(...ys.map((y) => Math.abs(y - ground(m.x, m.z))));
      if (id !== 'mumbai' && !m.hilltop && m.model !== 'koteshwar_temple') far = Math.max(far, off);
      if (id !== 'mumbai' && !m.hilltop && m.model !== 'koteshwar_temple' && off > 6) bad.push(`${m.name}: ${off.toFixed(0)} m out of level`);
    }
  }
  const all = Object.values(MONUMENTS).flat();
  check(!bad.length && all.length > 30, 'Every monument stands in its own country, on level ground, away from bases and targets', [...new Set(bad)].slice(0, 6).join('; ') || `${all.length} monuments, ${far.toFixed(1)} m at most`);
}

console.log('Places and formations');
{
  const rough = (n: number): boolean => Math.abs(n * 10 - Math.round(n * 10)) < 1e-6;
  const seats = FORMATIONS.flatMap((f) => (f.seat ? [f.seat] : []));
  check([...WAR_PLACES, ...seats].every((p) => rough(p.lat) && rough(p.lon)), 'Landmarks and garrison towns are rounded to about 10 km', `${WAR_PLACES.length} places, ${seats.length} garrisons`);
  check(!INDO_PAK_MISSIONS.some((m) => JSON.stringify(m.goal).match(/\bdam\b|nuclear plant|reactor/i)) && !WAR_PLACES.some((p) => /nuclear|atomic/i.test(p.note)), 'No dam and no nuclear plant is a target', 'none');
  check(WAR_SIDES.every((s) => ['strike', 'armour', 'holding', 'mountain', 'missile', 'airdefence', 'commando'].every((k) => FORMATIONS.some((f) => f.side === s && f.kind === k))) && new Set(FORMATIONS.map((f) => f.id)).size === FORMATIONS.length, 'Both armies have every kind of formation', FORMATIONS.length);
  const empty = FRONTS.flatMap((id) => WAR_SIDES.filter((s) => !formationsOn(s, id).length && !(['delhi', 'mumbai', 'karachi', 'islamabad', 'sircreek'] as string[]).includes(id)).map((s) => `${id} ${s}`));
  check(!empty.length, 'Both armies stand on every land front', empty.join(', ') || 'all');
  const bare = FRONTS.flatMap((id) => WAR_SIDES.flatMap((s) => worlds[id][s].layout.sites.filter((q) => !q.town || !WAR_TOWNS[id].some(([n]) => n === q.town)).map((q) => `${id} ${q.type}`)));
  check(bare.length < 20 && FRONTS.every((id) => WAR_TOWNS[id].length > 7), 'Targets are named after a real town nearby', `${bare.length} without a town: ${[...new Set(bare.map((b) => b.split(' ')[0]))].join(', ')}`);
  const uncovered = FRONTS.flatMap((id) => WAR_SIDES.flatMap((s) => BLOCS[s].tanks.filter((t) => !unitOf(s, id, t, 0)).map((t) => `${id} ${t}`)));
  check(!uncovered.length, 'Every tank belongs to a regiment on every front', uncovered.join(', ') || 'all');
  // The newest jets have no squadron: they are only planned, or only offered.
  const alone = WAR_SIDES.flatMap((s) => BLOCS[s].fighters.filter((f) => !unitOf(s, 'thar', f.label, 0)).map((f) => f.label));
  check(alone.join() === 'SU-57E (INDIA),J-35AE (PAKISTAN),LDMF (PAKISTAN)', 'Every jet in service belongs to a squadron', alone.join(', '));
  check(unitName('russia', 'alpine', 'T-90M TANK', 'vec_1') === '' && unitName('pakistan', 'poonch', 'HAIDER (VT-4) TANK', 'vec_1') !== '', 'The world war names no units', unitName('pakistan', 'poonch', 'HAIDER (VT-4) TANK', 'vec_1'));
  const m = INDO_PAK_MISSIONS.find((q) => q.id === 'ip_corps')!;
  const line = formationLine(m, { side: 'india', enemy: 'pakistan' }, FORMATIONS.find((f) => f.id === 'in_2'));
  check(line.includes('II CORPS (1st Armoured') && line.includes('KHARGA is committed'), 'The briefing names who stands on both sides', line.slice(0, 80));
}

const battle = (id: string, side: WarSide, war = new IndoPakWar()) => {
  war.deploy(side, id);
  const m = MISSION_SCENARIOS.find((x) => x.id === id)!;
  const w = worlds[m.theater as WarTheaterId][side];
  const d = new TacticalDirector(new THREE.Scene());
  d.side = side;
  d.enemy = rivalOf(side);
  d.applyAircraftLoadout(BLOCS[side].roster[0]);
  const f = new F22FlightModel();
  f.applyAircraftSpec('f15');
  f.resetSortie(new THREE.Vector3(w.layout.home.x, 9000, w.layout.home.z), w.layout.axisDeg, 240);
  equipFor(m.theater!);
  d.startScenario(id, f.state.position, w.layout.axisDeg, w.ground, w.water, w.layout);
  const cyber = new CyberOps(d);
  cyber.reset();
  const run = (sec: number, until?: () => boolean): void => {
    for (let t = 0; t < sec && !until?.(); t += DT) {
      f.state.hp = f.state.maxHp;
      d.step(DT, f.state, false, false, false, false, () => {}, w.ground, w.water);
      cyber.step(DT, f.state);
    }
  };
  return { d, cyber, run, p: f.state, w, m };
};

console.log('Radar planes, jammers, drones and submarines');
{
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const front of FRONTS) {
    equipFor(front);
    for (const s of WAR_SIDES) {
      const b = BLOCS[s];
      for (const [kind, label] of [['awacs', b.awacsLabel], ['awacs', b.ewPlane!.label], ['uav', b.uavLabel], ...b.war.recon.map((l) => ['drone', l]), ...b.raiderDroneLabels.map((l) => ['drone', l])] as Array<['awacs' | 'uav' | 'drone', string]>) {
        seen.add(label);
        const parts = unitLooks(kind, label);
        if (!parts && !/PHALCON|WING LOONG|TB2|HAROP/.test(label)) bad.push(`${label}: no model of its own`);
        for (const q of parts ?? []) if (!existsSync(`public/models/units/${q.key}.glb`)) bad.push(`${q.key}: no file`);
        if (nationOf(label, s) !== s) bad.push(`${label}: flies for ${nationOf(label, s)}`);
      }
    }
  }
  check(!bad.length && BLOCS.india.ewPlane!.jams === false && BLOCS.pakistan.ewPlane!.jams, 'Every radar plane, jammer and drone has its model and its country, and only Pakistan has a jamming plane', bad.join('; ') || `${seen.size} types`);
  check([...seen].filter((l) => /, (ON ORDER|PROTOTYPE|CONVERTING)$/.test(l) && l.length <= 22).length === 3, 'What has not been delivered says so', [...seen].filter((l) => l.includes(',')).join(', '));

  const props = { y8ew_awacs: 4, kj500_awacs: 4, erieye_awacs: 2, akinci_reaper: 2, heron_mq1: 1, shahpar2_mq1: 1, shahpar3_mq1: 1, ch4_mq1: 1, mq9b_reaper: 1, hermes900_mq1: 1, yiha3_harop: 1 };
  const still = Object.entries(props).filter(([k, n]) => new Set(readFileSync(`public/models/units/${k}.glb`).toString('latin1').match(/rotor_prop\d+/g)).size !== n).map(([k]) => k);
  check(!still.length, 'Every propeller is a part that can turn', still.join(', ') || `${Object.keys(props).length} models`);

  // Pakistan's plane shortens the reach of the batteries for as long as it lives.
  const pk = battle('ip_chain', 'pakistan');
  pk.run(1);
  const sams = pk.d.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.kind === 'sam');
  const under = sams.map((v) => v.adsBaseRangeM!);
  const plane = pk.d.vectors.find((v) => v.callsign === EW_CALLSIGN)!;
  pk.d.damageVector(plane, 9999, pk.p.position, 'TEST', false);
  pk.run(0.2);
  check(sams.length > 0 && sams.every((v, i) => Math.abs(under[i] / v.adsBaseRangeM! - 0.8) < 0.01), 'The jamming plane takes a fifth off the reach of their batteries, until it is lost', `${sams.length} batteries`);

  // India's plane jams nothing but hears radars.
  const inn = battle('ip_chain', 'india');
  inn.run(6);
  const heard = inn.d.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.isGround && v.radarEmitting && inn.d.radar.getTrack(v.id));
  const ears = inn.d.vectors.find((v) => v.callsign === EW_CALLSIGN)!;
  check(!ears.ewJammingActive && heard.length > 0, 'The listening plane jams nothing and hears radars on the ground', heard.length);

  const foe = battle('ip_sead', 'india');
  foe.run(1);
  const noise = foe.d.vectors.find((v) => v.callsign.startsWith('WHISPER'))!;
  check(noise.ewJammingActive === true && foe.d.vectors.filter((v) => v.objective).every((v) => v !== noise) && unitName('pakistan', 'lahore', 'FALCON DA-20 JAMMER', 'vec_1') === 'NO. 24 BLINDERS', 'The enemy sends its own, which is no target of the mission', noise.typeLabel);

  const eyes = ['ip_stealth', 'ip_delhi', FINALE_ID].map((id) => {
    const b = battle(id, 'pakistan');
    b.run(1);
    return b.d.vectors.find((v) => v.alive && v.faction === 'hostile' && v.kind === 'awacs' && !v.callsign.startsWith('WHISPER'))?.typeLabel;
  });
  check(eyes.join() === 'NETRA MK1 AWACS,A-50EI PHALCON AWACS,A-50EI PHALCON AWACS', "Pakistan's pilots meet India's radar planes in three missions", eyes.join(', '));

  const raid = battle('ip_patrol', 'india');
  for (const v of raid.d.vectors.filter((q) => q.objective)) raid.d.damageVector(v, 9999, raid.p.position, 'TEST', true);
  raid.run(1);
  const drones = raid.d.vectors.filter((v) => v.alive && v.raidTargetId);
  check(drones.length > 0 && drones.every((v) => v.mesh!.scale.x === 1), 'Attack drones have their true size', drones[0]?.typeLabel ?? 'none');
}

console.log('Missions');
check(DOMAINS.every((k) => INDO_PAK_MISSIONS.some((m) => m.domain === k)) && FRONTS.every((t) => INDO_PAK_MISSIONS.some((m) => m.theater === t)), 'Every domain and every front has a mission', INDO_PAK_MISSIONS.length);
check(INDO_PAK_MISSIONS.every((m) => !(m.strikes?.tactical || m.strikes?.strategic || m.strikes?.sealaunch || m.enemyStrikes?.some((e) => STRIKES[e.kind].nuclear)) || m.tag.startsWith('NUCLEAR')), 'Only the missions marked so have nuclear weapons', INDO_PAK_MISSIONS.filter((m) => m.tag.startsWith('NUCLEAR')).length);
check(CAMPAIGNS.every((c) => INDO_PAK_MISSIONS.filter((m) => m.campaign === c).length >= 3) && INDO_PAK_MISSIONS.every((m) => m.campaign && m.briefing), 'Every mission belongs to a campaign and has its briefing', `${CAMPAIGNS.length} campaigns`);
for (const written of INDO_PAK_MISSIONS) {
  const bad: string[] = [];
  for (const side of WAR_SIDES) {
    const { d, run, p, w, m } = battle(written.id, side);
    const at = m.theater as WarTheaterId;
    const foe = rivalOf(side) as WarSide;
    const stages = [m.goal!, ...(m.goal!.stages ?? [])];
    if (m.goal!.protect && !d.guardedId) bad.push(`${side}: nothing to guard`);
    for (let i = 0; i < stages.length; i++) {
      run(2);
      if (d.objectivesLeft === 0) bad.push(`${side}: nothing to do in phase ${i + 1}`);
      for (const v of d.vectors) {
        const wet = w.ground(v.position.x, v.position.z) < w.water;
        if (!Number.isFinite(v.position.lengthSq())) bad.push(`${side}: lost ${v.typeLabel}`);
        if (v.isGround && wet) bad.push(`${side}: ${v.typeLabel} in the water`);
        if (v.isNaval && !wet) bad.push(`${side}: ${v.typeLabel} on land`);
        const own = v.faction === 'hostile' ? foe : side;
        if (v.isGround && !v.isNaval && landOf(at, v.position.x, v.position.z) !== own) bad.push(`${side}: ${own}'s ${v.typeLabel} on foreign soil`);
        if (v.isGround && !v.structure && atMonument(at, v.position.x, v.position.z)) bad.push(`${side}: ${v.typeLabel} on a monument`);
        if (v.objective && v.alive && v.faction === 'hostile' && (v.isGround || v.isNaval) && Math.max(Math.abs(v.position.x), Math.abs(v.position.z)) > 32000) bad.push(`${side}: ${v.typeLabel} is off the map`);
      }
      for (const s of d.space.satellites) if (s.side === 'hostile' && stages[i].targets.includes('satellite')) s.deniedSec = Infinity;
      for (const v of d.vectors.filter((q) => q.objective && q.alive)) d.damageVector(v, 1e6, p.position, 'TEST GBU-57', true);
      run(9);
    }
    if (!d.missionWon) bad.push(`${side}: not won${d.missionLost ? `, ${d.lossCause}` : ''}`);
  }
  check(!bad.length, `${written.id}: can be won from both sides, with everything on its own soil`, [...new Set(bad)].slice(0, 4).join('; ') || `${1 + (written.goal!.stages?.length ?? 0)} phases`);
}

console.log('Cyber cell');
{
  const { d, cyber, run, p } = battle('ip_dark', 'india');
  const quiet = (): void => void (cyber.intrusion = null);
  run(0.2);
  check(d.hostileIadsLinked, 'Their batteries start with one picture', String(d.hostileIadsLinked));
  cyber.selected = 'command';
  check(cyber.act() === 'started' && cyber.act() === 'refused', 'One attack at a time', cyber.points);
  run(CYBER_OPS.command.breachSec + 1);
  check(!d.hostileIadsLinked && !d.structures.isDestroyed('command'), 'The command network goes down, and the building still stands', String(d.hostileIadsLinked));
  run(CYBER_OPS.command.lastsSec + 1);
  check(d.hostileIadsLinked, 'It comes back after a while', String(d.hostileIadsLinked));
  cyber.points = 6;
  cyber.selected = 'radar';
  cyber.act();
  quiet();
  run(CYBER_OPS.radar.breachSec + 1);
  const sams = d.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.kind === 'sam');
  check(sams.length > 0 && sams.every((v) => !v.radarEmitting), 'Blinding the radars silences every battery', sams.length);
  cyber.points = 6;
  cyber.selected = 'sabotage';
  cyber.trace = 0;
  cyber.act();
  quiet();
  const power = cyber.running!.target!;
  run(3);
  check(cyber.outOfReach && power.structure === 'power' && Boolean(power.objective), 'Sabotage goes for the target of the phase, and needs the jet close by', `${((cyber.reachTo(p.position) ?? 0) / 1000).toFixed(0)} km, reach ${RELAY_M / 1000}`);
  p.position.set(power.position.x, 9000, power.position.z);
  run(CYBER_OPS.sabotage.breachSec + 2);
  check(!power.alive && d.structures.isDestroyed('power') && d.structures.radarPower < 1, 'Then the power station is wrecked for good', d.goalText);
}
{
  const { d, cyber, run } = battle('ip_orbit', 'pakistan');
  run(200, () => cyber.intrusion !== null);
  check(cyber.intrusion !== null, 'The enemy breaks in as well', cyber.intrusion ? 'intruder' : 'none');
  const before = cyber.points;
  check(cyber.act() === 'defended' && cyber.intrusion === null && cyber.points >= before, 'Answering in time throws them out', cyber.points);
  run(200, () => cyber.intrusion !== null);
  const down = (): number => d.space.satellites.filter((s) => s.side === 'friendly' && s.deniedSec > 5).length;
  run(13);
  check(down() > 0, 'Not answering costs a satellite service', down());
  cyber.trace = 90;
  cyber.points = 6;
  cyber.intrusion = null;
  cyber.selected = 'space';
  cyber.act();
  run(9);
  check(cyber.lockedOutSec > 0 && cyber.act() !== 'started', 'Too much noise gets the cell locked out', Math.round(cyber.lockedOutSec));
  const w = battle('ip_orbit', 'india');
  w.d.startScenario('free_mach_run', w.p.position, 0, w.w.ground, w.w.water, w.w.layout);
  w.cyber.reset();
  check(!w.cyber.active && w.cyber.act() === 'refused', 'Outside this war there is no cyber cell', String(w.cyber.active));
}

console.log('The running war');
{
  let kept = '';
  const store = { getItem: () => kept || null, setItem: (_: string, v: string) => void (kept = v) };
  const war = new IndoPakWar(store);
  check(!war.isOpen('india', FINALE_ID) && war.next('india') === INDO_PAK_MISSIONS[0].id, 'The last battle is closed at first', war.frontsHeld('india'));
  const plain = INDO_PAK_MISSIONS.find((m) => m.id === 'ip_fleet')!;
  check(war.adjusted('india', plain).initialHostileFighters === plain.initialHostileFighters && war.adjusted('india', plain).strikes!.antiship === plain.strikes!.antiship, 'A new war changes nothing in a mission', plain.id);
  war.record('india', 'ip_patrol', false);
  check(war.adjusted('india', plain).initialHostileFighters === plain.initialHostileFighters + 1, 'A defeat brings one more fighter', war.of('india').setbacks);
  const land = INDO_PAK_MISSIONS.find((m) => m.id === 'ip_margalla')!;
  for (const m of INDO_PAK_MISSIONS.filter((q) => q.domain === 'army').slice(0, WINS_TO_HOLD)) war.record('india', m.id, true);
  check(war.holds('india', 'army') && !war.holds('india', 'air'), 'Three victories hold a front', war.progress('india', 'army').won);
  const before = war.adjusted('india', land);
  for (const m of INDO_PAK_MISSIONS) if (m.campaign === 'punjab' || m.campaign === 'kashmir') war.record('india', m.id, true);
  const after = war.adjusted('india', land);
  check(war.hasWon('india', 'kashmir') && !war.hasWon('india', 'sea') && after.strikes!.longsam === before.strikes!.longsam! + 2 && after.forces!.flakGuns === before.forces!.flakGuns! - 1, 'A campaign that is won helps in the others', JSON.stringify(after.strikes));
  for (const m of INDO_PAK_MISSIONS) if (m.id !== FINALE_ID) war.record('india', m.id, true);
  const rich = war.adjusted('india', plain);
  check(war.frontsHeld('india') === 5 && war.isOpen('india', FINALE_ID) && war.next('india') === FINALE_ID, 'Holding the fronts opens it', war.frontsHeld('india'));
  check(rich.forces!.alliedShips === plain.forces!.alliedShips! + 1 && rich.strikes!.antiship === plain.strikes!.antiship! + 1 && rich.forces!.friendlyArmor === 2, 'What was won on every front fights along', JSON.stringify(rich.strikes));
  check(war.frontsHeld('pakistan') === 0, 'The other country has a war of its own', war.frontsHeld('pakistan'));
  const again = new IndoPakWar(store);
  check(again.frontsHeld('india') === 5 && again.of('india').sorties === war.of('india').sorties, 'It is still there after closing the game', `${again.of('india').sorties} sorties`);
  check(new IndoPakWar({ getItem: () => '{"india":{"won":["x",7,"ip_sead"],"setbacks":"a"}}', setItem: () => {} }).of('india').won.join() === 'ip_sead' && new IndoPakWar({ getItem: () => 'broken', setItem: () => {} }).frontsHeld('india') === 0, 'A damaged save does no harm', 'cleaned');

  {
    let saved = '';
    const box = { getItem: () => saved || null, setItem: (_: string, v: string) => void (saved = v) };
    const w = new IndoPakWar(box);
    const tanks = INDO_PAK_MISSIONS.find((m) => m.id === 'ip_corps')!;
    check(!w.commit('india', 'pk_1') && w.commit('india', 'in_2') && w.committed('india')!.id === 'in_2', 'You can commit a formation of your own army only', 'in_2');
    const a = w.adjusted('india', tanks);
    check(a.forces!.friendlyArmor === tanks.forces!.friendlyArmor! + 3 && a.forces!.friendlyHelos === tanks.forces!.friendlyHelos! + 1, 'A strike corps brings its tanks and a helicopter', JSON.stringify(a.forces));
    check(!w.adjusted('india', plain).forces!.friendlyArmor, 'It is no use at sea', plain.id);
    w.commit('india', 'in_rocket');
    check(w.adjusted('india', plain).strikes!.ballistic === (plain.strikes!.ballistic ?? 1) + 2, 'A missile force is', JSON.stringify(w.adjusted('india', plain).strikes));
    const idle = FORMATIONS.filter((f) => {
      const v = new IndoPakWar();
      v.commit(f.side, f.id);
      return !INDO_PAK_MISSIONS.some((m) => JSON.stringify(v.adjusted(f.side, m)) !== JSON.stringify(new IndoPakWar().adjusted(f.side, m)));
    });
    check(!idle.length && Object.keys(FORMATION_KINDS).length > 6, 'Every formation changes something', idle.map((f) => f.id).join(', ') || 'all');
    w.record('india', 'ip_patrol', false);
    check(!w.committed('india') && w.restsFor('india', 'in_rocket') === REFIT_SORTIES && !w.commit('india', 'in_rocket'), 'After a defeat it has to rest', w.restsFor('india', 'in_rocket'));
    check(new IndoPakWar(box).restsFor('india', 'in_rocket') === REFIT_SORTIES, 'Also after closing the game', 'saved');
    w.record('india', 'ip_patrol', true);
    w.record('india', 'ip_patrol', true);
    check(w.commit('india', 'in_rocket') && new IndoPakWar(box).committed('india')?.id === 'in_rocket', 'Then it is ready again', w.of('india').sorties);
    for (const m of INDO_PAK_MISSIONS) if (m.campaign === 'corps') w.record('india', m.id, true);
    w.record('india', 'ip_patrol', false);
    check(w.committed('india')?.id === 'in_rocket', 'With the strike corps campaign won it needs no rest', 'in_rocket');
  }

  war.deploy('india', FINALE_ID);
  const { d, run } = battle(FINALE_ID, 'india', war);
  openBattle(d, war, 'india');
  run(1);
  const eye = d.space.satellites.find((s) => s.side === 'hostile')!;
  check(!d.hostileIadsLinked && eye.name === 'PRSC-EO2' && eye.deniedSec > 100, 'Space and cyber victories give a head start', `${eye.name}, ${Math.round(eye.deniedSec)} s`);
  check(d.vectors.filter((v: VectorEntity) => v.role === 'loyal').length === 4, 'And the air force sends two more wingmen', d.strikes.stock.asat);
  war.restart('india');
  war.deploy('india', FINALE_ID);
  const back = MISSION_SCENARIOS.find((m) => m.id === FINALE_ID)!;
  check(war.frontsHeld('india') === 0 && back.forces!.loyalWingmen === 2, 'Starting again takes it all back', back.forces!.loyalWingmen!);
}
console.log(`INDIA v PAKISTAN: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
