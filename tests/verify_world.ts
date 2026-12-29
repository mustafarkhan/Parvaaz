import * as THREE from 'three';
import { BLOC_IDS, BLOCS, rivalOf } from '../src/combat/Blocs';
import { WORLD_MISSIONS as MISSION_SCENARIOS } from '../src/combat/Missions';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { BlocId, FlightState, TheaterId } from '../src/types/sim';
import { TIMES, WEATHER } from '../src/world/Conditions';
import { sampleTheaterTerrainHeight, THEATERS } from '../src/world/TheaterWorld';

let failed = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail: string) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
let seed = 11;
Math.random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const DT = 1 / 60;

function begin(id: string, side: BlocId = 'nato', enemy: BlocId = 'russia', place: TheaterId = 'alpine') {
  const m = MISSION_SCENARIOS.find((s) => s.id === id)!;
  const theater = m.theater ?? place;
  const cfg = THEATERS[theater];
  const terrain = (x: number, z: number) => sampleTheaterTerrainHeight(theater, x, z);
  const c = new TacticalDirector(new THREE.Scene());
  c.side = side;
  c.enemy = enemy;
  c.applyAircraftLoadout(BLOCS[side].roster[0]);
  const fm = new F22FlightModel();
  fm.applyAircraftSpec(BLOCS[side].roster[0]);
  const spawn = new THREE.Vector3(...cfg.spawnPos);
  spawn.y = Math.max(spawn.y, terrain(spawn.x, spawn.z) + 680);
  fm.resetSortie(spawn, cfg.spawnHeadingDeg, cfg.spawnSpeedMps);
  c.startScenario(id, fm.state.position, cfg.spawnHeadingDeg, terrain, cfg.waterLevelM);
  const p: FlightState = fm.state;
  const step = (sec: number, until?: () => boolean) => {
    for (let i = 0; i < sec / DT && !until?.(); i++) c.step(DT, p, false, false, false, false, () => {}, terrain, cfg.waterLevelM);
  };
  return { c, p, step, terrain, water: cfg.waterLevelM };
}

console.log('\n--- SIDES ---');
check(BLOC_IDS.every((id) => rivalOf(id) !== id), 'No side can be its own enemy', BLOC_IDS.map((id) => `${id} v ${rivalOf(id)}`).join(', '));
check(BLOC_IDS.every((id) => BLOCS[id].roster.length > 2 && BLOCS[id].roster.every((a) => a in PLAYABLE_AIRCRAFT)), 'Every side has jets to fly', BLOC_IDS.map((id) => BLOCS[id].roster.length).join(', '));
const flown = new Set(BLOC_IDS.flatMap((id) => BLOCS[id].roster));
const missing = Object.keys(PLAYABLE_AIRCRAFT).filter((a) => !flown.has(a as never));
check(missing.length === 0, 'Every aircraft can be flown by some side', missing.join(', ') || 'none left out');
check(/India/.test(BLOCS.russia.members) && /Iran/.test(BLOCS.russia.members) && /North Korea/.test(BLOCS.russia.members), 'Russia fights beside India, Iran and North Korea', BLOCS.russia.members);

console.log('\n--- MISSIONS ---');
// Missions against the enemy's own base need the real layout; verify_strikes flies those for every side and place.
for (const m of MISSION_SCENARIOS.filter((s) => !s.briefing)) {
  const bad: string[] = [];
  let count = 0;
  for (const side of BLOC_IDS) for (const enemy of BLOC_IDS) {
    if (side === enemy) continue;
    for (const place of m.theater ? [m.theater] : (['alpine', 'canyon', 'pacific'] as const)) {
      const { c, terrain, water } = begin(m.id, side, enemy, place);
      const foes = c.vectors.filter((v) => v.faction === 'hostile');
      count = foes.length;
      const where = `${side} v ${enemy} ${place}`;
      // A flying lesson has no enemy to beat.
      const lesson = Boolean(m.goal?.land && !m.goal.targets.length);
      if ((!foes.length && !lesson) || !c.vectors.some((v) => v.faction === 'friendly')) bad.push(`${where}: empty`);
      if (m.goal && !lesson && c.objectiveTotal === 0) bad.push(`${where}: no goal`);
      if (m.goal?.protect && !c.guardedId) bad.push(`${where}: nothing to guard`);
      if (c.vectors.some((v) => !Number.isFinite(v.position.lengthSq()))) bad.push(`${where}: lost unit`);
      if (c.vectors.some((v) => v.isGround && terrain(v.position.x, v.position.z) < water)) bad.push(`${where}: tank in the sea`);
    }
  }
  check(bad.length === 0, m.title, bad.slice(0, 3).join('; ') || `${count} enemies, all sides and places`);
}

console.log('\n--- WINNING AND LOSING ---');
{
  const { c, p, step } = begin('midnight_hammer');
  let won = 0;
  c.onMissionWon = () => won++;
  step(1);
  const early = c.missionWon;
  const bunker = c.vectors.find((v) => v.objective)!;
  c.damageVector(bunker, 1e6, p.position, 'TEST', true);
  step(1);
  check(!early && c.missionWon && won === 1 && c.objectivesLeft === 0, 'Destroying the bunker wins the mission once', `won ${won} time`);
}
{
  const { c, p, step } = begin('swarm_night');
  p.position.y += 9000;
  let lost = 0;
  c.onMissionFailed = () => lost++;
  const guard = c.vectors.find((v) => v.id === c.guardedId)!;
  const raider = c.vectors.find((v) => v.raidTargetId)!;
  const d0 = raider.position.distanceTo(guard.position);
  step(20);
  const d1 = raider.position.distanceTo(guard.position);
  check(d1 < d0 - 500, 'Attack drones close on the battery', `${(d0 / 1000).toFixed(1)} to ${(d1 / 1000).toFixed(1)} km in 20 s`);
  raider.position.copy(guard.position).add(new THREE.Vector3(20, 5, 0));
  const hp = guard.hp;
  step(0.5);
  check(!raider.alive && guard.hp < hp, 'A drone that arrives damages the battery', `${hp} to ${guard.hp.toFixed(0)}`);
  c.damageVector(guard, 1e6, p.position, 'TEST', false);
  step(1);
  check(c.missionLost && !c.missionWon && lost === 1, 'Losing the battery loses the mission', c.lossCause);
}

console.log('\n--- WEATHER ---');
{
  // The nearest edge at which a heat seeker still finds a fighter straight ahead.
  const reach = (heatRange: number): number => {
    let far = 0;
    for (let km = 1; km <= 20; km += 0.5) {
      const { c, p, step } = begin('free_mach_run');
      for (const v of c.vectors) v.alive = false;
      c.conditions = { ...c.conditions, heatRange };
      c.selectedWeapon = 'AIM9X';
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quaternion);
      p.position.y = 9000;
      const t = c.spawnVector({ callsign: 'T', typeLabel: 'T', faction: 'hostile', kind: 'fighter', aircraftGlbKey: 'su27', position: p.position.clone().addScaledVector(fwd, km * 1000), headingDeg: 180, speedMps: 0 });
      step(0.05);
      if (c.lockedTargetId === t.id) far = km;
    }
    return far;
  };
  const clear = reach(WEATHER.clear.heatRange);
  const storm = reach(WEATHER.storm.heatRange);
  check(storm > 0 && storm < clear * 0.7, 'Heat seekers see far less in a storm', `${clear} km clear, ${storm} km storm`);
}
{
  const shake = (gust: number): [number, boolean] => {
    const fm = new F22FlightModel();
    fm.resetSortie(new THREE.Vector3(0, 5000, 0), 0, 250);
    fm.gustMps = gust;
    let lo = Infinity, hi = -Infinity;
    const input = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleDirect: null, mouseAimWorldDir: null, mouseActive: false, freeLookYaw: 0, freeLookPitch: 0 } as never;
    for (let i = 0; i < 20 / DT; i++) {
      fm.step(DT, input, () => 0, 0);
      if (i > 120) { lo = Math.min(lo, fm.state.gLoad); hi = Math.max(hi, fm.state.gLoad); }
    }
    return [hi - lo, Number.isFinite(fm.state.position.lengthSq()) && fm.state.position.y > 2500];
  };
  const [calm] = shake(0);
  const [storm, flying] = shake(WEATHER.storm.gustMps);
  check(storm > calm + 0.3 && storm < 6 && flying, 'Storm gusts shake the jet but do not throw it out of the sky', `${calm.toFixed(2)} g swing calm, ${storm.toFixed(2)} g storm`);
}
check(TIMES.night.night === true && Object.values(WEATHER).every((w) => w.sun > 0 && w.sky > 0), 'No weather or hour is pitch black', Object.keys(TIMES).join(', '));

console.log(`\nWORLD SUMMARY: ${passed} PASSED, ${failed} FAILED\n`);
process.exit(failed > 0 ? 1 : 0);
