/** Two real bases tens of kilometres apart, on the measured landscapes: distances, warning time, ground, water and critical targets. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { WORLD_MISSIONS as MISSION_SCENARIOS } from '../src/combat/Missions';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { TheaterId, VectorEntity } from '../src/types/sim';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';

let seed = 7;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const WATER: Partial<Record<TheaterId, number>> = { alpine: 220, canyon: 95, pacific: 120 };
const DT = 1 / 20;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

for (const id of ['alpine', 'canyon', 'pacific'] as const) {
  const water = WATER[id]!;
  const { heights, layout } = prepareHeights(id, new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`))), water);
  const ground = (x: number, z: number) => sampleHeights(heights, x, z);
  console.log(`${id}: ${layout.homeName} to ${layout.enemyName}, ${(layout.distanceM / 1000).toFixed(1)} km`);
  check(layout.distanceM > 42000, 'The two sides are far apart', `${(layout.distanceM / 1000).toFixed(1)} km`);
  const dry = [layout.homeBase, layout.enemyBase, ...layout.sites].every((s) => ground(s.x, s.z) > water + 2);
  check(dry && layout.sites.length === 6, 'Both bases and all six critical targets stand on dry land', layout.sites.length);
  const rough = Math.max(...layout.sites.map((s) => Math.max(...[[-90, -90], [90, -90], [-90, 90], [90, 90]].map(([x, z]) => Math.abs(ground(s.x + x, s.z + z) - s.groundM)))));
  check(rough < 1.2, 'The ground under every target is level', `${rough.toFixed(2)} m`);

  const make = (mission: string) => {
    const d = new TacticalDirector(new THREE.Scene());
    const f = new F22FlightModel();
    f.applyAircraftSpec('f15');
    const at = new THREE.Vector3(layout.home.x, Math.max(water, ground(layout.home.x, layout.home.z)) + 2500, layout.home.z);
    f.resetSortie(at, layout.axisDeg, 240);
    d.startScenario(mission, f.state.position, layout.axisDeg, ground, water, layout);
    return { d, p: f.state };
  };
  let nearest = Infinity;
  let who = '';
  const wrong: string[] = [];
  for (const m of MISSION_SCENARIOS) {
    if (m.id === 'free_mach_run' || (m.theater && m.theater !== id)) continue;
    const { d } = make(m.id);
    for (const v of d.vectors) {
      const wet = ground(v.position.x, v.position.z) < water;
      if (v.isNaval && !wet) wrong.push(`${m.id}: ${v.typeLabel} on land`);
      if (!v.isNaval && ['tank', 'sam', 'shorad', 'aaa', 'structure', 'bunker', 'c2_radar'].includes(v.kind) && wet) wrong.push(`${m.id}: ${v.typeLabel} in the water`);
      const far = flat(v.position, layout.home);
      if (v.faction === 'hostile' && (v.kind === 'fighter' || v.kind === 'awacs') && far < nearest) {
        nearest = far;
        who = `${m.id} ${v.typeLabel}`;
      }
    }
  }
  check(nearest > 30000, 'No enemy jet starts near home in any mission', `${(nearest / 1000).toFixed(1)} km, ${who}`);
  check(wrong.length === 0, 'Ships are in the water and vehicles on land', wrong.slice(0, 4).join('; ') || 'all');

  // How long until they are within fighting distance, waiting over home. Any closer, the base's own batteries may stop them.
  const { d, p } = make('red_flag_gauntlet');
  const firstSeen = d.threat;
  let met = 0;
  for (let t = 0; t < 420 && !met; t += DT) {
    d.step(DT, p, false, false, false, false, () => {}, ground, water);
    p.hp = p.maxHp;
    if (d.vectors.some((v: VectorEntity) => v.alive && v.faction === 'hostile' && v.kind === 'fighter' && v.position.distanceTo(p.position) < 20000)) met = t;
  }
  check(met > 60 && met < 400, 'Enemy fighters come, and take minutes to arrive', `${met.toFixed(0)} s`);
  check(firstSeen !== undefined && (d.threat?.distM ?? 0) > 0, 'Early warning gives the distance to the nearest of them', `${((d.threat?.distM ?? 0) / 1000).toFixed(1)} km`);

  // Critical targets.
  const g = make('iron_weasel_sead');
  const of = (t: string) => g.d.vectors.find((v) => v.structure === t && v.alive)!;
  const deep = of('underground');
  const before = deep.hp;
  g.d.damageVector(deep, 400, 'player', 'JDAM', true);
  const soft = before - deep.hp;
  g.d.damageVector(deep, 400, 'player', 'B28 PENETRATOR', true);
  check(soft < 120 && before - soft - deep.hp >= 399, 'Only a bunker buster really hurts the underground complex', `${soft.toFixed(0)} against ${(before - soft - deep.hp).toFixed(0)}`);
  g.d.damageVector(of('power'), 1e5, 'player', 'JDAM', true);
  check(g.d.structures.radarPower < 1, 'Without the power station the enemy radars are weaker', g.d.structures.radarPower);
  for (const v of g.d.vectors.filter((q) => q.structure === 'hangar')) g.d.damageVector(v, 1e5, 'player', 'JDAM', true);
  check(g.d.structures.groundedFighters > 0, 'Destroyed hangars keep fighters on the ground', g.d.structures.groundedFighters);
}
console.log(`LAYOUT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
