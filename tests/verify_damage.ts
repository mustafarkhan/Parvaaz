/** Crashes, damage to systems, difficulty levels and allied losses. */
import * as THREE from 'three';
import { DIFFICULTIES, DifficultyId } from '../src/combat/Difficulty';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { hitAirframe } from '../src/physics/AirframeDamage';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { AircraftId, ControlInputs } from '../src/types/sim';
import { sampleTheaterTerrainHeight, THEATERS } from '../src/world/TheaterWorld';

let seed = 5;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};

const DT = 1 / 60;
const flat = () => 0;
const stick = (o: Partial<ControlInputs> = {}): ControlInputs =>
  ({ pitch: 0, roll: 0, yaw: 0, throttleDirect: 0.8, throttleDelta: 0, airbrake: false, mouseActive: false, mouseAimWorldDir: null, ...o }) as unknown as ControlInputs;

function jet(id: AircraftId, level: DifficultyId, alt: number, speed = 240): F22FlightModel {
  const f = new F22FlightModel();
  f.applyAircraftSpec(id);
  f.resetSortie(new THREE.Vector3(0, alt, 0), 0, speed);
  f.rules = DIFFICULTIES[level];
  return f;
}
function fly(f: F22FlightModel, sec: number, input = stick(), each?: () => void): void {
  for (let i = 0; i < sec / DT && !f.state.crashed; i++) {
    f.step(DT, input, flat, 0);
    each?.();
  }
}
/** Tips the flight path down by the given angle. */
function dive(f: F22FlightModel, deg: number): void {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-deg));
  f.state.quaternion.multiply(q);
  f.state.velocity.applyQuaternion(q);
}

{
  const f = jet('f15', 'real', 900);
  dive(f, 40);
  fly(f, 12);
  check(f.state.crashed && f.state.hp === 0, 'Diving into the ground destroys the jet', `crashed ${f.state.crashed}`);
  const g = jet('f15', 'amateur', 900);
  dive(g, 40);
  fly(g, 12);
  check(!g.state.crashed, 'Amateur pulls up automatically', `hp ${Math.round(g.state.hp)}, height ${Math.round(g.state.position.y)} m`);
  const h = jet('f16', 'real', 900);
  dive(h, 40);
  fly(h, 12);
  check(!h.state.crashed, 'On Real, a jet that carries ground avoidance still pulls up', `F-16 height ${Math.round(h.state.position.y)} m`);
  const k = jet('f16', 'battlespace', 900);
  dive(k, 40);
  fly(k, 12);
  check(k.state.crashed, 'On Battlespace, nothing pulls up for the pilot', `crashed ${k.state.crashed}`);
  const l = jet('f16', 'amateur', 60);
  let nuisance = false;
  fly(l, 3, stick(), () => (nuisance ||= l.state.autoPullUp));
  check(!nuisance, 'Level flight at 60 m does not trigger the automatic pull-up', `height ${Math.round(l.state.position.y)} m`);
  const m = jet('f15', 'real', 900);
  m.groundRule = 'off';
  dive(m, 40);
  fly(m, 12);
  check(!m.state.crashed, 'The jet behind the briefing screen cannot crash', `crashed ${m.state.crashed}`);
}
{
  const peak = (id: AircraftId) => {
    const f = jet(id, 'real', 3000, 300);
    let g = 0;
    fly(f, 8, stick({ pitch: 1, throttleDirect: 1 }), () => (g = Math.max(g, f.state.gLoad)));
    return { g, hp: f.state.hp / f.state.maxHp };
  };
  const runs = (['f22', 'f15', 'f16', 'su57', 'a10'] as AircraftId[]).map(peak);
  check(runs.every((r) => r.hp > 0.95), 'A full pull in a healthy jet stays inside the structural limit', runs.map((r) => `${r.g.toFixed(1)} g`).join(', '));
  const f = jet('f15', 'real', 3000, 300);
  f.state.damage.leftWing = 0.4;
  fly(f, 6, stick({ pitch: 1, throttleDirect: 1 }));
  check(f.state.hp < f.state.maxHp * 0.9 || f.state.hp === 0, 'The same pull with a damaged wing tears it further', `airframe ${Math.round((f.state.hp / f.state.maxHp) * 100)}%, wing ${Math.round(f.state.damage.leftWing * 100)}%`);
}
{
  // Pointing with the mouse: the jet rolls into the turn, arrives, and stays there with its wings level.
  const aimAt = (right: number, up: number, id: AircraftId) => {
    const f = jet(id, 'real', 5000);
    const a = THREE.MathUtils.degToRad(right);
    const e = THREE.MathUtils.degToRad(up);
    const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(f.state.quaternion);
    aim.applyAxisAngle(new THREE.Vector3(0, 1, 0), -a).multiplyScalar(Math.cos(e)).setY(Math.sin(e)).normalize();
    let slip = 0;
    fly(f, 7, stick({ mouseActive: true, mouseAimWorldDir: aim }), () => (slip = Math.max(slip, Math.abs(f.state.betaRad))));
    const off = THREE.MathUtils.radToDeg(new THREE.Vector3(0, 0, -1).applyQuaternion(f.state.quaternion).angleTo(aim));
    return { off, slip: THREE.MathUtils.radToDeg(slip), roll: Math.abs(f.state.rollDeg) };
  };
  const all = (['f22', 'jf17', 'j10c'] as AircraftId[]).flatMap((id) => [aimAt(30, 0, id), aimAt(-40, 20, id), aimAt(0, 30, id)]);
  check(all.every((r) => r.off < 1.5), 'The nose settles on the point the mouse shows', `worst ${Math.max(...all.map((r) => r.off)).toFixed(1)} degrees off`);
  check(all.every((r) => r.slip < 9), 'It turns without skidding sideways', `worst ${Math.max(...all.map((r) => r.slip)).toFixed(1)} degrees`);
  check(all.every((r) => r.roll < 4), 'The wings are level again after the turn', `worst ${Math.max(...all.map((r) => r.roll)).toFixed(1)} degrees`);
  const f = jet('jf17', 'real', 4000);
  const was = f.state.position.y;
  fly(f, 0.35, stick({ roll: 1 }));
  fly(f, 10);
  check(Math.abs(f.state.rollDeg) > 25 && Math.abs(f.state.position.y - was) < 150, 'Let go in a turn, it holds its height', `${Math.round(f.state.rollDeg)} degrees of bank, ${Math.round(f.state.position.y - was)} m`);
}
{
  const speedAfter = (engine: number) => {
    const f = jet('f16', 'real', 4000);
    f.state.damage.engine = engine;
    fly(f, 20, stick({ throttleDirect: 1 }));
    return f.state.speedTas;
  };
  check(speedAfter(0.4) < speedAfter(1) - 60, 'A damaged engine costs speed', `${Math.round(speedAfter(1))} to ${Math.round(speedAfter(0.4))} m/s`);
  const f = jet('f15', 'real', 4000);
  f.state.damage.leftWing = 0.3;
  fly(f, 2);
  check(f.state.rollDeg < -4, 'A damaged left wing makes the jet roll left', `${Math.round(f.state.rollDeg)} degrees in 2 s`);
  const e = jet('f15', 'real', 3000);
  e.state.fuelKg = 0;
  fly(e, 15, stick({ throttleDirect: 1 }));
  check(e.state.speedTas < 235 || e.state.position.y < 2700, 'No fuel means no thrust', `${Math.round(e.state.speedTas)} m/s at ${Math.round(e.state.position.y)} m`);
  const d = jet('f15', 'real', 1500);
  d.state.hp = 0;
  fly(d, 60);
  check(d.state.crashed, 'A shot-down jet falls and hits the ground', `crashed ${d.state.crashed}`);
}
{
  const worst = (from: [number, number, number]) => {
    const total = { engine: 0, controls: 0, leftWing: 0, rightWing: 0, radar: 0 };
    for (let i = 0; i < 200; i++) {
      const f = jet('f15', 'real', 4000);
      hitAirframe(f.state, 'f15', f.state.position.clone().add(new THREE.Vector3(...from)), 50, 1);
      for (const k of Object.keys(total) as Array<keyof typeof total>) total[k] += 1 - f.state.damage[k];
    }
    return Object.entries(total).sort((a, b) => b[1] - a[1])[0][0];
  };
  const got = [worst([0, 0, 10]), worst([-10, 0, 0]), worst([10, 0, 0]), worst([0, 0, -10])];
  check(got.join() === 'engine,leftWing,rightWing,radar', 'Damage lands on the side the missile came from', got.join(', '));
  const f = jet('f15', 'real', 4000);
  f.state.damage.fireSec = 14;
  let burned = 0;
  fly(f, 14, stick({ throttleDirect: 0.2 }), () => (burned += f.state.damage.fireSec > 0 ? DT : 0));
  check(burned < 6 && f.state.hp > f.state.maxHp * 0.85, 'Throttling back puts an engine fire out', `${burned.toFixed(1)} s`);
}

const mission = (id: string, level: DifficultyId, theater: 'alpine' | 'pacific') => {
  const cfg = THEATERS[theater];
  const sample = (x: number, z: number) => sampleTheaterTerrainHeight(theater, x, z);
  const c = new TacticalDirector(new THREE.Scene());
  c.applyAircraftLoadout('f15');
  c.setDifficulty(level);
  const f = jet('f15', level, 0);
  f.resetSortie(new THREE.Vector3(...cfg.spawnPos), cfg.spawnHeadingDeg, cfg.spawnSpeedMps);
  c.startScenario(id, f.state.position, cfg.spawnHeadingDeg, sample, cfg.waterLevelM);
  const step = (sec: number, until?: () => boolean) => {
    for (let i = 0; i < sec / DT; i++) {
      f.state.position.addScaledVector(f.state.velocity, DT);
      c.step(DT, f.state, false, false, false, false, () => {}, sample, cfg.waterLevelM);
      if (until?.()) return;
    }
  };
  return { c, p: f.state, step };
};
{
  const count = (l: DifficultyId, k: string) => mission('iron_weasel_sead', l, 'alpine').c.vectors.filter((v) => v.faction === 'hostile' && v.kind === k).length;
  check(count('battlespace', 'fighter') > count('real', 'fighter') && count('battlespace', 'sam') > count('real', 'sam'), 'Battlespace sends more fighters and batteries', `fighters ${count('real', 'fighter')} to ${count('battlespace', 'fighter')}, batteries ${count('real', 'sam')} to ${count('battlespace', 'sam')}`);
}
{
  const { c, p, step } = mission('alpine_cap', 'real', 'alpine');
  let calls = 0;
  c.onPlayerDestroyed = () => calls++;
  for (let life = 0; life < 3; life++) {
    p.hp = 0;
    step(0.1);
    if (life < 2) {
      check(!c.missionLost, `Jet ${life + 1} lost, a spare is available`, `${c.sparesLeft} left`);
      c.playerDown = false;
      p.hp = p.maxHp;
    }
  }
  check(c.missionLost && calls === 3, 'The mission is lost after the last spare', `lost ${c.missionLost}`);
}
{
  const { c, p, step } = mission('alpine_cap', 'battlespace', 'alpine');
  p.hp = 40;
  p.position.x += 15000;
  step(0.05);
  const refused = !c.requestRearm(p) && p.hp === 40;
  const a = mission('alpine_cap', 'amateur', 'alpine');
  a.p.hp = 40;
  check(refused && a.c.requestRearm(a.p) && a.p.hp === a.p.maxHp, 'Rearming anywhere is only for Amateur', `battlespace refused ${refused}`);
}
{
  const { c, step } = mission('blue_spear_maritime', 'battlespace', 'pacific');
  const ally = c.vectors.find((v) => v.isNaval && v.faction === 'friendly');
  let fired = false;
  step(70, () => (fired = c.munitions.some((m) => m.faction === 'hostile' && m.kind === 'AGM65' && m.targetId === ally?.id)));
  check(Boolean(ally) && fired, 'Enemy warships fire at the allied destroyer', `${ally?.typeLabel}`);
}
{
  const { c, p, step } = mission('alpine_cap', 'real', 'alpine');
  const awacs = c.vectors.find((v) => v.kind === 'awacs')!;
  const kills = c.kills;
  awacs.hp = 1;
  c.munitions.push({
    id: 'x', kind: 'AIM120', ownerId: 'e', faction: 'hostile', position: awacs.position.clone().add(new THREE.Vector3(0, 0, -2500)), prevPosition: awacs.position.clone(),
    velocity: new THREE.Vector3(0, 0, 900), quaternion: new THREE.Quaternion(), targetId: awacs.id, pitbull: true, datalinkSupported: false, age: 1, maxLifetime: 10, motorBurnTime: 5, maxSpeedMps: 1100, maxGLoad: 40, damage: 70, alive: true,
  } as never);
  step(5);
  check(!awacs.alive && !c.friendlyAwacsOnline && c.kills === kills, 'Losing the AWACS removes its radar picture and is not a kill for the player', `online ${c.friendlyAwacsOnline}`);
  const bandit = c.vectors.find((v) => v.kind === 'fighter' && v.faction === 'hostile')!;
  p.position.copy(bandit.position);
  step(0.05);
  check(p.hp === 0 && !bandit.alive && c.lossCause.startsWith('COLLIDED'), 'A mid-air collision destroys both aircraft', c.lossCause);
}
console.log(`\nDAMAGE SUMMARY: ${passed} PASSED, ${failed} FAILED\n`);
process.exit(failed > 0 ? 1 : 0);
