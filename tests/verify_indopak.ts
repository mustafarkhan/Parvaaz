/** India v Pakistan: four real fronts from both ends, both orders of battle, every mission, the cyber cell and the running war. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { FOREIGN_MARKS } from '../src/aircraft/Markings';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { BLOC_IDS, BLOCS, rivalOf, WAR_SIDES } from '../src/combat/Blocs';
import { CYBER_OPS, CyberOps, RELAY_M } from '../src/combat/CyberOps';
import { INDO_PAK_MISSIONS } from '../src/combat/IndoPakMissions';
import { DOMAINS, FINALE_ID, IndoPakWar, openBattle } from '../src/combat/IndoPakWar';
import { MISSION_SCENARIOS } from '../src/combat/Missions';
import { STRIKES } from '../src/combat/StrikeCommand';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { AIR_BASES, FRONT_LINE } from '../src/data/southAsia';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { VectorEntity, WarSide, WarTheaterId } from '../src/types/sim';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';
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
/** Width and height of a PNG or JPEG. */
const imageSize = (b: Buffer): string => {
  if (b[0] === 0x89) return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  for (let i = 2; i < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
  return '';
};
const DT = 1 / 20;
const FRONTS = ['poonch', 'sialkot', 'thar', 'sircreek'] as const;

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
    if (w.layout.sites.length !== 6) bad.push(`${side}: ${w.layout.sites.length} sites`);
    for (const s of [w.layout.homeBase, w.layout.enemyBase, ...w.layout.sites]) if (w.ground(s.x, s.z) <= water + 2) bad.push(`${side}: wet ground`);
  }
  check(!bad.length, `${id}: bases far apart, six targets, all on dry land`, bad.join('; ') || `${(india.layout.distanceM / 1000).toFixed(0)} km`);
  if (id !== 'sircreek') {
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
check(worlds.sircreek.india.layout.carrier !== null && worlds.sircreek.pakistan.layout.carrier === null, 'Only India sails a carrier', 'as in reality');

console.log('Two sides');
for (const side of WAR_SIDES) {
  const b = BLOCS[side];
  const models = [...Object.values(b.ships).flat(), ...b.war.missileBoat, ...b.war.seaDrone].flatMap((t) => (t.model ? [`units/${t.model}`] : [])).concat(b.parked.map((n) => `units/${n}`), b.deckJet);
  const missing = models.filter((n) => !existsSync(`public/models/${n}.glb`));
  check(rivalOf(side) !== side && WAR_SIDES.includes(rivalOf(side) as WarSide) && b.roster.length > 3 && b.roster.every((a) => a in PLAYABLE_AIRCRAFT) && !missing.length, `${side}: has jets to fly and a model for everything`, missing.join(', ') || b.roster.join(', '));
}
check(!BLOC_IDS.some((id) => WAR_SIDES.includes(id as WarSide)), 'The world war keeps its four sides', BLOC_IDS.join(', '));
check(AIR_BASES.filter((b) => b.side === 'india').length > 8 && AIR_BASES.filter((b) => b.side === 'pakistan').length > 8, 'The war room knows both air forces\' bases', AIR_BASES.length);

const battle = (id: string, side: WarSide) => {
  const m = MISSION_SCENARIOS.find((x) => x.id === id)!;
  const w = worlds[m.theater as WarTheaterId][side];
  const d = new TacticalDirector(new THREE.Scene());
  d.side = side;
  d.enemy = rivalOf(side);
  d.applyAircraftLoadout(BLOCS[side].roster[0]);
  const f = new F22FlightModel();
  f.applyAircraftSpec('f15');
  f.resetSortie(new THREE.Vector3(w.layout.home.x, 9000, w.layout.home.z), w.layout.axisDeg, 240);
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

console.log('Markings');
for (const [key, { file, marks }] of Object.entries(FOREIGN_MARKS)) {
  const [name, size, vertices] = key.split(' ');
  // Every model is searched, so no other jet can pick up Indian markings by mistake.
  const wearing = readdirSync('public/models').filter((f) => f.endsWith('.glb')).filter((f) => {
    const b = readFileSync(`public/models/${f}`);
    const at = 20 + b.readUInt32LE(12);
    const g = JSON.parse(b.subarray(20, at).toString());
    const i = (g.materials ?? []).findIndex((m: { name?: string }) => m.name === name);
    const tex = g.textures?.[g.materials?.[i]?.pbrMetallicRoughness?.baseColorTexture?.index];
    if (!tex) return false;
    const view = g.bufferViews[g.images[tex.source ?? tex.extensions?.EXT_texture_webp?.source]?.bufferView];
    if (!view) return false;
    const img = b.subarray(at + 8 + (view.byteOffset ?? 0), at + 8 + (view.byteOffset ?? 0) + view.byteLength);
    const count = g.meshes.flatMap((m: { primitives: Array<{ material: number; attributes: { POSITION: number } }> }) => m.primitives).some((p: { material: number; attributes: { POSITION: number } }) => p.material === i && (!vertices || g.accessors[p.attributes.POSITION].count === Number(vertices)));
    return count && imageSize(img) === size;
  });
  const [w, h] = size.split('x').map(Number);
  check(wearing.join() === `${file}.glb` && marks.every(([x, y, rx, ry = rx]) => x > rx * 0.8 && y > ry * 0.8 && x < w && y < h), `${file}, ${name}: found by its skin, and only there`, wearing.join(', '));
}

console.log('Missions');
check(DOMAINS.every((k) => INDO_PAK_MISSIONS.some((m) => m.domain === k)) && FRONTS.every((t) => INDO_PAK_MISSIONS.some((m) => m.theater === t)), 'Every domain and every front has a mission', INDO_PAK_MISSIONS.length);
check(INDO_PAK_MISSIONS.every((m) => !(m.strikes?.tactical || m.strikes?.strategic || m.strikes?.sealaunch || m.enemyStrikes?.some((e) => STRIKES[e.kind].nuclear)) || m.tag.startsWith('NUCLEAR')), 'Only the missions marked so have nuclear weapons', INDO_PAK_MISSIONS.filter((m) => m.tag.startsWith('NUCLEAR')).length);
for (const m of INDO_PAK_MISSIONS) {
  const bad: string[] = [];
  for (const side of WAR_SIDES) {
    const { d, run, p, w } = battle(m.id, side);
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
      }
      for (const s of d.space.satellites) if (s.side === 'hostile' && stages[i].targets.includes('satellite')) s.deniedSec = Infinity;
      for (const v of d.vectors.filter((q) => q.objective && q.alive)) d.damageVector(v, 1e6, p.position, 'TEST GBU-57', true);
      run(9);
    }
    if (!d.missionWon) bad.push(`${side}: not won${d.missionLost ? `, ${d.lossCause}` : ''}`);
  }
  check(!bad.length, `${m.id}: can be won from both sides`, [...new Set(bad)].slice(0, 4).join('; ') || `${1 + (m.goal!.stages?.length ?? 0)} phases`);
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
  for (const m of INDO_PAK_MISSIONS) if (m.id !== FINALE_ID) war.record('india', m.id, true);
  const rich = war.adjusted('india', plain);
  check(war.frontsHeld('india') === 5 && war.isOpen('india', FINALE_ID) && war.next('india') === FINALE_ID, 'Holding the fronts opens it', war.frontsHeld('india'));
  check(rich.forces!.alliedShips === plain.forces!.alliedShips! + 1 && rich.strikes!.antiship === plain.strikes!.antiship! + 1 && rich.forces!.friendlyArmor === 2, 'What was won on every front fights along', JSON.stringify(rich.strikes));
  check(war.frontsHeld('pakistan') === 0, 'The other country has a war of its own', war.frontsHeld('pakistan'));
  const again = new IndoPakWar(store);
  check(again.frontsHeld('india') === 5 && again.of('india').sorties === war.of('india').sorties, 'It is still there after closing the game', `${again.of('india').sorties} sorties`);
  check(new IndoPakWar({ getItem: () => '{"india":{"won":["x",7,"ip_sead"],"setbacks":"a"}}', setItem: () => {} }).of('india').won.join() === 'ip_sead' && new IndoPakWar({ getItem: () => 'broken', setItem: () => {} }).frontsHeld('india') === 0, 'A damaged save does no harm', 'cleaned');

  war.deploy('india', FINALE_ID);
  const { d, run } = battle(FINALE_ID, 'india');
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
