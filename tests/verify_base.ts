import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { BaseOps } from '../src/combat/BaseOps';
import { MISSION_SCENARIOS } from '../src/combat/Missions';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { AircraftId, ControlInputs } from '../src/types/sim';
import { baseRunway, carrierRunway } from '../src/world/Airfields';
import { findBaseSite } from '../src/world/BaseSite';
import { LandingLine, Runway } from '../src/world/Runway';

let failed = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail: string) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const DT = 1 / 60;
const WATER = 120;
const flat = () => 0;
const idle: ControlInputs = {
  pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleDirect: null, airbrake: false, fireGun: false, launchMissilePressed: false,
  deployCountermeasurePressed: false, cycleTargetPressed: false, freeLookYaw: 0, freeLookPitch: 0, mouseAimWorldDir: null, mouseActive: false,
} as unknown as ControlInputs;
const clamp = THREE.MathUtils.clamp;

const us = () => carrierRunway(true, new THREE.Vector3(450, WATER, 1200));
const cn = () => carrierRunway(false, new THREE.Vector3(450, WATER, 1200));
const base = () => baseRunway(new THREE.Vector3(0, 200, 0), 0);

function rig(runway: Runway, id: AircraftId = 'f22') {
  const fm = new F22FlightModel();
  fm.applyAircraftSpec(id);
  fm.ground.runways = [runway];
  const combat = new TacticalDirector(new THREE.Scene());
  combat.applyAircraftLoadout(id);
  const ops = new BaseOps(fm, combat);
  const step = (c: Partial<ControlInputs>) => {
    fm.step(DT, { ...idle, ...c }, flat, WATER);
    ops.update(DT, [runway]);
  };
  return { fm, combat, ops, step, s: fm.state };
}

/** Holds a climb angle and a heading with stick only, as a pilot would. */
function fly(s: F22FlightModel['state'], pathDeg: number, headingDeg: number): Partial<ControlInputs> {
  const path = THREE.MathUtils.radToDeg(Math.atan2(s.velocity.y, Math.hypot(s.velocity.x, s.velocity.z)));
  const err = ((headingDeg - s.headingDeg + 540) % 360) - 180;
  const bank = clamp(err * 2, -35, 35);
  return { pitch: clamp((pathDeg - path) * 0.09 - s.angularVelocity.x * 0.8, -0.6, 0.8), roll: clamp((bank - s.rollDeg) * 0.03, -0.6, 0.6) };
}

function takeOff(runway: Runway, id: AircraftId): { ok: boolean; low: number; sec: number; why: string } {
  const r = rig(runway, id);
  if (!r.ops.park(runway)) return { ok: false, low: 0, sec: 0, why: 'does not fit' };
  let low = Infinity;
  let left = 0;
  for (let t = 0; t < 45; t += DT) {
    const rotate = r.s.speedTas > 64 && !r.fm.ground.launching;
    r.step({ throttleDirect: 1, ...(r.s.onGround ? { pitch: rotate ? 0.45 : 0 } : fly(r.s, 7, runway.spec.launch.headingDeg)) });
    if (r.s.crashed) return { ok: false, low, sec: t, why: r.s.crashCause || 'hit the ground' };
    if (!r.s.onGround) {
      left ||= t;
      low = Math.min(low, r.s.position.y - (runway.spec.origin.y - (runway.spec.kind === 'carrier' ? 17 : 0)));
      if (t - left > 12) break;
    }
  }
  const climbed = r.s.position.y - runway.spec.origin.y;
  return { ok: left > 0 && climbed > 40, low, sec: left, why: `${Math.round(climbed)} m up` };
}

function approach(runway: Runway, line: LandingLine, opts: { id?: AircraftId; offM?: number; aimM?: number; gear?: boolean; sinkDeg?: number; brake?: boolean; power?: boolean } = {}) {
  const r = rig(runway, opts.id ?? 'f22');
  const h = THREE.MathUtils.degToRad(line.headingDeg);
  const dir = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
  const touch = runway.worldPoint(line.x, line.z).addScaledVector(dir, opts.aimM ?? 0);
  const glide = opts.sinkDeg ?? line.glideDeg;
  const start = touch.clone().addScaledVector(dir, -3000);
  start.y += 2.6 + 3000 * Math.tan(THREE.MathUtils.degToRad(glide));
  start.addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), opts.offM ?? 0);
  r.fm.resetSortie(start, line.headingDeg, 78);
  r.fm.ground.runways = [runway];
  r.s.gearDown = opts.gear ?? true;
  r.ops.reset(true);
  const log = { wire: 0, bolter: false, touched: false, sink: 0 };
  const g = r.fm.ground;
  const [td, tr, bo] = [g.onTouchdown, g.onTrap, g.onBolter];
  g.onTouchdown = (e) => { if (!log.touched) { log.touched = true; log.sink = e.sinkMps; } td?.(e); };
  g.onTrap = (w) => { log.wire = w; tr?.(w); };
  g.onBolter = () => { log.bolter = true; bo?.(); };
  for (let t = 0; t < 110; t += DT) {
    const { along, right } = runway.along(line, r.s.position);
    const togo = (opts.aimM ?? 0) - along;
    const seen = THREE.MathUtils.radToDeg(Math.atan2(r.s.position.y - touch.y - 2.6, Math.max(60, togo)));
    const path = clamp(-glide - (seen - glide) * 2.2, -glide - 3, 1);
    const drive = r.s.onGround
      ? { pitch: 0, roll: 0, throttleDirect: log.bolter ? 1 : 0, airbrake: !log.bolter && (opts.brake ?? true) }
      : log.bolter
        ? { ...fly(r.s, 6, line.headingDeg), throttleDirect: 1 }
        : { ...fly(r.s, path, line.headingDeg - clamp((right - (opts.offM ?? 0)) * 0.12, -12, 12)), throttleDirect: clamp(0.45 + (74 - r.s.speedTas) * 0.06, 0, 1) };
    r.step(drive);
    if (r.s.crashed) break;
    if (log.touched && r.fm.ground.held) break;
    if (log.bolter && r.s.position.y > touch.y + 60) break;
  }
  return { ...r, log };
}

console.log('1. TAKING OFF');
const ids = Object.keys(PLAYABLE_AIRCRAFT) as AircraftId[];
for (const [name, make] of [['the runway', base], ['the American catapult', us], ['the Chinese ski-jump', cn]] as const) {
  const bad: string[] = [];
  let slowest = 0;
  let lowest = Infinity;
  let n = 0;
  for (const id of ids) {
    if (!rig(make(), id).ops.fits(make())) continue;
    n++;
    const t = takeOff(make(), id);
    slowest = Math.max(slowest, t.sec);
    lowest = Math.min(lowest, t.low);
    if (!t.ok) bad.push(`${id}: ${t.why}`);
  }
  check(bad.length === 0 && n > 15, `Every jet that fits gets airborne from ${name}`, bad.join(', ') || `${n} jets, slowest ${slowest.toFixed(0)} s, lowest ${lowest.toFixed(0)} m above the ${name === 'the runway' ? 'runway' : 'sea'}`);
}
{
  const stuck: string[] = [];
  for (const id of ids) {
    const r = rig(base(), id);
    r.ops.park(base());
    // One short pull, then hands off.
    let pull = 0;
    for (let t = 0; t < 40 && (r.s.onGround || r.s.altitudeAglM < 20) && !r.s.crashed; t += DT) {
      if (r.s.speedTas > 66) pull += DT;
      r.step({ throttleDirect: 1, pitch: pull > 0 && pull < 0.7 ? 1 : 0 });
    }
    if (r.s.crashed || r.s.altitudeAglM < 20 || Math.abs(r.s.position.z) > 975) stuck.push(`${id} ${Math.round(r.s.speedTas)} m/s`);
  }
  check(stuck.length === 0, 'One short pull is enough to leave the runway before it ends', stuck.join(', ') || `${ids.length} jets`);
  const sunk: string[] = [];
  for (const make of [us, cn]) for (const id of ids) {
    const r = rig(make(), id);
    if (!r.ops.park(make())) continue;
    let hooked = false;
    r.fm.ground.onTrap = r.fm.ground.onBolter = () => { hooked = true; };
    for (let t = 0; t < 16 && !r.s.crashed; t += DT) r.step({ throttleDirect: 1 });
    if (hooked || r.s.crashed || r.s.position.y < WATER + 25) sunk.push(id);
  }
  check(sunk.length === 0, 'A launch from either carrier needs nothing but full power', sunk.join(', ') || 'hands off for 16 seconds');
  const r = rig(us());
  r.ops.park(us());
  for (let t = 0; t < 5; t += DT) r.step({});
  check(r.s.speedTas < 0.1 && r.s.onGround && r.ops.hint.includes('Shift'), 'A parked jet waits for the pilot', r.ops.hint);
  const big = rig(us(), 'b2');
  check(!big.ops.park(us()) && big.ops.park(base()), 'A bomber is kept off the carrier but not off the runway', 'B-2');
}

console.log('2. LANDING');
for (const [name, make] of [['American', us], ['Chinese', cn]] as const) {
  const rw = make();
  const a = approach(rw, rw.spec.landings[0]);
  check(!a.s.crashed && a.log.wire > 0 && a.fm.ground.held, `A normal pass ends in the wires of the ${name} carrier and back at the start`, `wire ${a.log.wire}, ${a.log.sink.toFixed(1)} m/s down${a.s.crashCause}`);
  const long = approach(rw, rw.spec.landings[0], { aimM: 62 });
  check(!long.s.crashed && long.log.bolter && !long.s.onGround, `Landing past the wires is a bolter and the jet flies away again (${name})`, `bolter ${long.log.bolter}, ${Math.round(long.s.position.y - rw.spec.origin.y)} m${long.s.crashCause}`);
  const low = rig(rw);
  low.fm.resetSortie(rw.worldPoint(0, 260).add(new THREE.Vector3(0, -7, 0)), 0, 80);
  low.s.gearDown = true;
  for (let k = 0; k < 180 && !low.s.crashed; k++) low.step({});
  check(low.s.crashCause.includes('CARRIER'), `Coming in below the deck hits the stern (${name})`, low.s.crashCause);
}
for (const [rw, i] of [[base(), 0], [base(), 1], [baseRunway(new THREE.Vector3(-900, 240, 700), 225, 2, 4), 0], [baseRunway(new THREE.Vector3(-900, 240, 700), 225, 2, 4), 1]] as const) {
  const a = approach(rw, rw.spec.landings[i]);
  check(!a.s.crashed && a.log.touched && a.fm.ground.held, `Landing on the runway, heading ${rw.spec.landings[i].headingDeg}`, `${a.log.sink.toFixed(1)} m/s down${a.s.crashCause}`);
}
{
  const valley = baseRunway(new THREE.Vector3(0, 240, 0), 45, 2, 9);
  check(valley.spec.landings.length === 1 && valley.spec.landings[0].headingDeg === 225, 'An end of the runway behind a mountain is not used for landing', `${valley.spec.landings.length} way in`);
  const t = takeOff(valley, 'f16');
  check(t.ok, 'Take-off from a runway that points north-east', t.why);
  const flatIsland = (x: number, z: number) => (Math.hypot(x + 6000, z - 2000) < 4000 ? 300 : 300 + 90 * Math.sin(x / 300) * Math.sin(z / 300) + 900 * Math.min(1, (Math.hypot(x + 6000, z - 2000) - 4000) / 3000));
  const site = findBaseSite(flatIsland, 100);
  check(Math.hypot(site.x + 6000, site.z - 2000) < 3200 && site.groundM < 301, 'The base goes where the ground is flat', `${site.x}, ${site.z}`);
}
{
  const rw = base();
  const up = approach(rw, rw.spec.landings[0], { gear: false });
  check(up.s.crashCause.includes('WHEELS'), 'Landing with the wheels up is a crash', up.s.crashCause);
  const hard = approach(rw, rw.spec.landings[0], { sinkDeg: 11 });
  check(hard.s.crashed && hard.s.crashCause.includes('HARD'), 'Slamming into the runway is a crash', hard.s.crashCause);
  const tower = us();
  const t = rig(tower);
  t.fm.resetSortie(tower.worldPoint(30, 160).add(new THREE.Vector3(0, 15, 0)), 0, 90);
  for (let k = 0; k < 120 && !t.s.crashed; k++) t.step({});
  check(t.s.crashCause.includes('ISLAND'), 'The island is solid', t.s.crashCause);
}

console.log('3. GROUND CREW AND MISSIONS');
{
  const rw = us();
  const go = (id: string) => {
    const r = rig(rw);
    r.combat.startScenario(id, new THREE.Vector3(0, 900, 0), 0, flat, WATER);
    return r;
  };
  const r = go('first_solo');
  r.ops.park(rw);
  r.combat.step(DT, r.s, false, false, false, false, () => {}, flat, WATER);
  check(!r.combat.missionWon, 'Standing at the start does not count as landing', 'first solo');
  r.combat.vulcanAmmo = 0;
  r.s.fuelKg = 100;
  r.combat.serviceAtBase(r.s);
  r.combat.step(DT, r.s, false, false, false, false, () => {}, flat, WATER);
  check(r.combat.vulcanAmmo > 0 && r.s.fuelKg > 8000 && r.combat.missionWon, 'Landing refuels, rearms and wins the first solo', `${r.combat.vulcanAmmo} rounds`);
  const d = go('deck_strike');
  d.combat.serviceAtBase(d.s);
  d.combat.step(DT, d.s, false, false, false, false, () => {}, flat, WATER);
  const early = d.combat.missionWon;
  for (const v of d.combat.vectors) if (v.objective) v.alive = false;
  d.combat.step(DT, d.s, false, false, false, false, () => {}, flat, WATER);
  const before = d.combat.missionWon;
  d.combat.serviceAtBase(d.s);
  d.combat.step(DT, d.s, false, false, false, false, () => {}, flat, WATER);
  check(!early && !before && d.combat.missionWon, 'The deck strike needs both ships sunk and then a landing', `${d.combat.objectiveTotal} ships`);
  const hurt: string[] = [];
  for (const m of MISSION_SCENARIOS) {
    const p = go(m.id);
    p.ops.park(rw);
    for (let t = 0; t < 30; t += DT) p.combat.step(DT, p.s, false, false, false, false, () => {}, flat, WATER);
    if (p.s.hp < p.s.maxHp) hurt.push(`${m.id} ${Math.round(p.s.hp)}`);
  }
  check(hurt.length === 0, 'Nobody is hit while sitting on the deck for the first 30 seconds', hurt.join(', ') || `${MISSION_SCENARIOS.length} missions`);
}

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
