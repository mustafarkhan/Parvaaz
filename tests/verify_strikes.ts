/** Strikes called in by the pilot: every weapon reaches the right domain, nuclear release, shock waves, countdowns and the new missions. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { WORLD_MISSIONS as MISSION_SCENARIOS } from '../src/combat/Missions';
import { STRIKE_IDS, STRIKES } from '../src/combat/StrikeCommand';
import { fromBelow } from '../src/combat/FlightProfile';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { BLOC_IDS, BLOCS } from '../src/combat/Blocs';
import { BlocId, NuclearLevel, StrikeId, TheaterId, VectorEntity } from '../src/types/sim';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';

let seed = 11;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const DT = 1 / 20;
const world = (id: TheaterId, water: number) => {
  const { heights, layout } = prepareHeights(id, new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`))), water);
  return { layout, water, ground: (x: number, z: number) => sampleHeights(heights, x, z) };
};
const alps = world('alpine', 220);
const sea = world('pacific', 120);
const desert = world('canyon', 95);
const make = (w: typeof alps, mission: string, side: BlocId = 'nato', enemy: BlocId = 'russia') => {
  const d = new TacticalDirector(new THREE.Scene());
  d.side = side;
  d.enemy = enemy;
  d.applyAircraftLoadout(BLOCS[side].roster[0]);
  const f = new F22FlightModel();
  f.applyAircraftSpec('f15');
  // High over home, away from the fighting.
  const at = new THREE.Vector3(w.layout.home.x, 9000, w.layout.home.z);
  f.resetSortie(at, w.layout.axisDeg, 240);
  d.startScenario(mission, f.state.position, w.layout.axisDeg, w.ground, w.water, w.layout);
  const run = (sec: number, until?: () => boolean): number => {
    let t = 0;
    for (; t < sec && !until?.(); t += DT) d.step(DT, f.state, false, false, false, false, () => {}, w.ground, w.water);
    return t;
  };
  return { d, p: f.state, run };
};
const order = (d: TacticalDirector, k: StrikeId): string => {
  d.strikes.selected = k;
  const first = d.strikes.launch();
  return first === 'confirm' ? d.strikes.launch() : first;
};

console.log('Every weapon');
{
  const { d, run } = make(alps, 'free_mach_run');
  check(STRIKE_IDS.every((k) => d.strikes.stock[k] > 0 || fromBelow(k)), 'Free flight has every strike to try', STRIKE_IDS.length);
  for (const [k, type] of [['cruise', 'command'], ['ballistic', 'power'], ['buster', 'underground']] as const) {
    const goal = d.vectors.find((v) => v.structure === type)!;
    const hp = goal.hp;
    d.strikes.selected = k;
    const p = d.strikes.pickNear(goal.position.x, goal.position.z, 500);
    check(p?.id === goal.id, `${k}: the map finds the ${type}`, p?.label ?? 'none');
    order(d, k);
    const t = run(220, () => goal.hp < hp);
    check(goal.hp < hp, `${k}: hits the ${type}`, `after ${t.toFixed(0)} s, ${hp.toFixed(0)} to ${goal.hp.toFixed(0)}`);
  }
  const satellite = d.space.satellites.find((s) => s.side === 'hostile')!;
  const ship = d.vectors.find((v) => v.alive && v.faction === 'friendly' && v.isNaval) ?? d.spawnVector({ callsign: 'WARSHIP', typeLabel: 'ARLEIGH BURKE DESTROYER', faction: 'friendly', kind: 'ship', position: new THREE.Vector3(3000, 0, 3000), headingDeg: 0, speedMps: 0 });
  order(d, 'asat');
  const from = d.strikes.rounds.at(-1)!.from;
  check(Math.hypot(from.x - ship.position.x, from.z - ship.position.z) < 5, 'asat: NATO fires it from a warship when there is one', ship.typeLabel);
  run(40);
  check(satellite.deniedSec === Infinity, 'asat: the spy satellite is gone for good', satellite.name);
}
{
  const { d, run } = make(sea, 'blue_spear_maritime');
  const ships = d.vectors.filter((v) => v.kind === 'ship' && v.faction === 'hostile');
  const total = () => ships.reduce((a, s) => a + Math.max(0, s.hp), 0);
  const before = total();
  d.strikes.stock.antiship = 6;
  for (let i = 0; i < 6; i++) order(d, 'antiship');
  run(170, () => d.strikes.rounds.length === 0);
  check(total() < before, 'antiship: salvos get through to the fleet', `${before.toFixed(0)} to ${total().toFixed(0)}`);
}
{
  const { d, run } = make(alps, 'hawkeye_down');
  const plane = d.vectors.find((v) => v.kind === 'awacs' && v.faction === 'hostile')!;
  const hp = plane.hp;
  d.strikes.stock.longsam = 4;
  d.strikes.selected = 'longsam';
  d.strikes.pickNear(plane.position.x, plane.position.z, 500);
  for (let i = 0; i < 4; i++) d.strikes.launch();
  run(80, () => d.strikes.rounds.length === 0);
  check(plane.hp < hp || !plane.alive, 'longsam: reaches the radar plane', `${hp} to ${plane.hp.toFixed(0)}`);
}

console.log('Nuclear weapons');
{
  const ordinary = MISSION_SCENARIOS.filter((m) => {
    if (m.strikes?.tactical || m.strikes?.strategic || m.id === 'free_mach_run') return false;
    const { d } = make(m.theater === 'pacific' ? sea : alps, m.id);
    return d.strikes.stock.tactical + d.strikes.stock.strategic > 0;
  });
  check(ordinary.length === 0, 'Only missions that release them have them', ordinary.map((m) => m.id).join(', ') || 'none elsewhere');
  const { d, p, run } = make(alps, 'broken_arrow');
  d.strikes.selected = 'tactical';
  check(d.strikes.launch() === 'confirm' && d.strikes.rounds.length === 0, 'The first press only asks', d.strikes.confirmSec);
  run(7);
  check(d.strikes.launch() === 'confirm', 'The question expires after six seconds', d.strikes.confirmSec);
  check(d.strikes.launch() === 'launched' && d.strikes.stock.tactical === 0, 'The second press launches the only warhead', d.strikes.rounds.length);
  const alive = d.objectivesLeft;
  const aim = d.strikes.rounds[0].to.clone();
  if (process.env.SHOW) for (const v of d.vectors.filter((q) => q.objective)) console.log(v.typeLabel, (v.position.distanceTo(aim) / 1000).toFixed(2), Math.round(v.position.x), Math.round(v.position.z));
  run(150, () => d.strikes.clouds.length > 0);
  check(d.strikes.clouds.length === 1 && d.strikes.flash > 0, 'It explodes with a flash and a cloud', d.strikes.flash.toFixed(2));
  run(12);
  check(d.objectivesLeft < alive - 3, 'It breaks the spearhead', `${alive} to ${d.objectivesLeft} targets`);
  check(p.hp > 0 && !d.playerDown, 'A jet over home survives', `${(p.position.distanceTo(aim) / 1000).toFixed(0)} km away`);
}
{
  const { d, p, run } = make(alps, 'free_mach_run');
  const goal = d.vectors.find((v) => v.structure === 'power')!;
  d.strikes.detonate(goal.position.clone(), STRIKES.strategic.blastM, STRIKES.strategic.damage, 'TEST', false);
  p.position.copy(goal.position).add(new THREE.Vector3(3000, 1500, 0));
  const fallen = () => ['power', 'hangar', 'tower', 'command'].filter((t) => d.structures.isLost(t as 'power')).length;
  const at1 = (run(1), fallen());
  run(3);
  check(!d.playerDown, 'The shock wave needs time to arrive', `${at1} kinds of building down after 1 s`);
  run(8);
  check(d.playerDown || p.hp <= 0, 'A jet 3 km from a thermonuclear blast is destroyed', p.hp);
}

console.log('Countdown and space');
{
  const { d, run } = make(alps, 'silo_countdown');
  let lost = 0;
  d.onMissionFailed = () => lost++;
  run(30);
  check(d.countdownSec !== null && d.countdownSec < 392 && !d.missionLost, 'The countdown runs', d.countdownSec!.toFixed(0));
  d.countdownSec = 1;
  run(20, () => d.missionLost);
  check(d.missionLost && lost === 1, 'Nobody stopped it, so the mission is lost', d.lossCause ?? '');
}
{
  const { d, run } = make(alps, 'silo_countdown');
  const silo = d.vectors.find((v) => v.structure === 'silo')!;
  d.strikes.detonate(silo.position.clone(), 1800, 2600, 'TEST', false);
  run(6);
  check(d.countdownSec === null && d.missionWon, 'Destroying the silo stops the countdown and wins', String(d.missionWon));
}
{
  const { d, run } = make(alps, 'high_ground');
  check(d.objectiveTotal === 1 && d.objectivesLeft === 1 && d.strikes.selected === 'asat', 'The satellite is the first target', d.goalText);
  d.strikes.launch();
  run(45, () => d.goalText.includes('radar plane'));
  check(d.goalText.includes('radar plane'), 'Then the radar plane', d.goalText);
}

console.log('Missions');
for (const m of MISSION_SCENARIOS.filter((x) => x.briefing)) {
  const w = m.theater === 'pacific' ? sea : alps;
  const { d, p, run } = make(w, m.id);
  const stages = [m.goal!, ...(m.goal!.stages ?? [])];
  let ok = d.objectivesLeft > 0;
  // Every phase brings something to destroy, and the last one wins.
  for (let i = 0; i < stages.length; i++) {
    run(2);
    if (d.objectivesLeft === 0) ok = false;
    for (const s of d.space.satellites) if (s.side === 'hostile' && stages[i].targets.includes('satellite')) s.deniedSec = Infinity;
    for (const v of d.vectors.filter((q) => q.objective && q.alive)) d.damageVector(v, 1e6, p.position, 'TEST GBU-57', true);
    run(9);
  }
  check(ok && d.missionWon, `${m.id}: ${stages.length} phase${stages.length > 1 ? 's' : ''}, can be won`, `${m.briefing!.steps.length} steps in the briefing`);
}
// Every side against every other, everywhere: something to destroy, something to guard, and the forces the briefing lists.
for (const m of MISSION_SCENARIOS.filter((x) => x.briefing)) {
  const bad: string[] = [];
  for (const side of BLOC_IDS) for (const enemy of BLOC_IDS) {
    if (side === enemy) continue;
    for (const w of m.theater === 'pacific' ? [sea] : [alps, desert, sea]) {
      const { d } = make(w, m.id, side, enemy);
      const where = `${side} v ${enemy} ${w.layout.homeName}`;
      const count = (is: (v: VectorEntity) => boolean) => d.vectors.filter(is).length;
      if (d.objectiveTotal === 0) bad.push(`${where}: no goal`);
      if (m.goal!.protect && !d.guardedId) bad.push(`${where}: nothing to guard`);
      if (count((v) => v.kind === 'aaa') !== (m.forces?.flakGuns ?? 0)) bad.push(`${where}: flak`);
      if (count((v) => v.role === 'loyal') !== (m.forces?.loyalWingmen ?? 0)) bad.push(`${where}: wingmen`);
      if (d.vectors.some((v) => v.isGround && w.ground(v.position.x, v.position.z) < w.water)) bad.push(`${where}: in the water`);
      if (d.vectors.some((v) => !Number.isFinite(v.position.lengthSq()))) bad.push(`${where}: lost unit`);
    }
  }
  check(bad.length === 0, `${m.id}: set up for every side and place`, bad.slice(0, 3).join('; ') || 'all');
}
{
  console.log('Nuclear release chosen by the player');
  const seen: string[] = [];
  const start = (level: NuclearLevel, side: BlocId, enemy: BlocId, mission = 'alpine_cap') => {
    const m = make(alps, mission, side, enemy);
    m.d.strikes.nuclear = level;
    m.d.strikes.supply();
    return m;
  };
  let ok = true;
  for (const side of BLOC_IDS) {
    const enemy = BLOC_IDS.find((b) => b !== side)!;
    const stock = (['briefed', 'tactical', 'strategic', 'massive'] as const).map((l) => start(l, side, enemy).d.strikes.stock);
    ok &&= stock[0].tactical + stock[0].strategic === 0 && stock[1].tactical === 3 && stock[1].strategic === 0 && stock[2].strategic === 2 && stock[3].strategic === 4;
    seen.push(side);
  }
  check(ok, 'Every side can choose from none to massive', seen.join(', '));
  check(start('tactical', 'nato', 'russia', 'broken_arrow').d.strikes.stock.tactical === 3, 'The choice adds to what the briefing gives', 'broken_arrow');
  const { d, run } = start('massive', 'china_pak', 'nato');
  order(d, 'strategic');
  const aims = d.strikes.rounds.map((r) => r.to.clone());
  check(aims.length > 1 && aims.every((a, i) => aims.every((b, k) => i === k || a.distanceTo(b) > 4000)), 'A massive strike goes for several places at once', `${aims.length} missiles, one order`);
  const before = d.vectors.filter((q) => q.alive && q.faction === 'hostile' && q.isGround).length;
  run(100, () => d.strikes.clouds.length >= aims.length);
  run(12);
  const after = d.vectors.filter((q) => q.alive && q.faction === 'hostile' && q.isGround).length;
  check(d.strikes.stock.strategic === 3 && after < before / 2, 'It leaves little standing', `${before} to ${after} ground targets`);
}
console.log(`STRIKES: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
