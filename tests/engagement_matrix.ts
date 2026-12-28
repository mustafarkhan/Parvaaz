/**
 * Prints how every kind of fight turns out at each difficulty level:
 * air to air, air to ground, air to sea, ground to air and sea to air.
 * Run with `npm run engagements`.
 */
import * as THREE from 'three';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { AircraftId, FlightState, MunitionCode, VectorEntity, VectorKind } from '../src/types/sim';

let seed = 11;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const DT = 1 / 40;
const RUNS = Number(process.argv[2] ?? 14);
const LEVELS = (process.argv[3]?.split(',') ?? ['amateur', 'real', 'battlespace']) as string[];
const flat = () => 0;

interface Bout {
  c: TacticalDirector;
  p: FlightState;
}

function setup(level: string, jet: AircraftId, alt: number): Bout {
  const c = new TacticalDirector(new THREE.Scene());
  c.applyAircraftLoadout(jet);
  (c as unknown as { setDifficulty?: (id: string) => void }).setDifficulty?.(level);
  c.activeScenario = { ...c.activeScenario, id: 'free_mach_run', respawnWaves: false };
  const fm = new F22FlightModel();
  fm.applyAircraftSpec(jet);
  fm.resetSortie(new THREE.Vector3(0, alt, 0), 0, 270);
  fm.state.altitudeAglM = alt;
  return { c, p: fm.state };
}

function spawn(c: TacticalDirector, kind: VectorKind, pos: [number, number, number], glb?: AircraftId, headingDeg = 180): VectorEntity {
  return c.spawnVector({
    callsign: 'T', typeLabel: kind, faction: 'hostile', kind, aircraftGlbKey: glb,
    position: new THREE.Vector3(...pos), headingDeg, speedMps: kind === 'fighter' ? 250 : 0,
  });
}

function turnToward(p: FlightState, dir: THREE.Vector3, g: number): void {
  const speed = p.velocity.length();
  const f = p.velocity.clone().normalize();
  const angle = f.angleTo(dir);
  if (angle > 1e-3) f.applyAxisAngle(new THREE.Vector3().crossVectors(f, dir).normalize(), Math.min(angle, ((g * 9.81) / speed) * DT));
  p.velocity.copy(f.multiplyScalar(speed));
  p.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), f, new THREE.Vector3(0, 1, 0)));
}

/** Beams the nearest missile, drops countermeasures in time, and dives a little. */
function defend({ c, p }: Bout, step: number): boolean {
  const inbound = c.getIncomingMissilesOnPlayer().sort((a, b) => a.position.distanceTo(p.position) - b.position.distanceTo(p.position))[0];
  if (!inbound) return false;
  const to = inbound.position.clone().sub(p.position).setY(0).normalize();
  const side = new THREE.Vector3(-to.z, -0.12, to.x).normalize();
  if (side.dot(p.velocity) < 0) side.set(to.z, -0.12, -to.x).normalize();
  turnToward(p, side, 7);
  return inbound.position.distanceTo(p.position) < 3500 && step % 14 === 0;
}

const pct = (n: number) => `${Math.round((n / RUNS) * 100)}%`;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function attack(level: string, slot: 1 | 2 | 3 | 4, shots: number, jet: AircraftId, alt: number, make: (c: TacticalDirector) => VectorEntity, code?: MunitionCode): string {
  let kills = 0;
  let damage = 0;
  const times: number[] = [];
  for (let r = 0; r < RUNS; r++) {
    const b = setup(level, jet, alt);
    if (code) b.c.setWeaponForSlot(slot as 3, code);
    const v = make(b.c);
    if (v.kind !== 'fighter') v.fireCooldown = 999;
    b.c.setMasterModeSlot(slot);
    let fired = 0;
    let next = 1.5;
    for (let i = 0; i < 110 / DT && v.alive; i++) {
      const t = i * DT;
      if (fired < shots) {
        b.c.lockedTargetId = v.id;
        b.c.radarLockProgress = 1;
      }
      const shoot = fired < shots && t >= next;
      const had = b.c.munitions.length;
      // After the last shot the jet turns away, as a pilot would.
      if (fired >= shots && v.kind !== 'fighter') turnToward(b.p, new THREE.Vector3(1, 0, 0.4).normalize(), 5);
      b.p.hp = b.p.maxHp;
      b.p.position.addScaledVector(b.p.velocity, DT);
      b.c.step(DT, b.p, false, shoot, false, false, () => {}, flat, 0);
      if (shoot && b.c.munitions.length > had) {
        fired++;
        next = t + (v.kind === 'fighter' ? 4 : 0.6);
      }
      if (fired >= shots && !b.c.munitions.some((m) => m.ownerId === 'player')) break;
    }
    damage += 1 - Math.max(0, v.hp) / v.maxHp;
    if (!v.alive) {
      kills++;
      times.push(v.aiTimer);
    }
  }
  return `kill ${pct(kills).padStart(4)}  damage ${pct(damage).padStart(4)}`;
}

function guns(level: string): string {
  let kills = 0;
  const rounds: number[] = [];
  for (let r = 0; r < RUNS; r++) {
    const b = setup(level, 'f15', 4000);
    const v = spawn(b.c, 'fighter', [60, 4000, -750], 'su35', 0);
    const start = b.c.vulcanAmmo;
    for (let i = 0; i < 14 / DT && v.alive; i++) {
      const range = v.position.distanceTo(b.p.position);
      const aim = v.position.clone().addScaledVector(v.velocity.clone().sub(b.p.velocity), range / 1050).sub(b.p.position);
      aim.y += 4.9 * (range / 1050) ** 2;
      turnToward(b.p, aim.normalize(), 8);
      b.p.hp = b.p.maxHp;
      b.p.position.addScaledVector(b.p.velocity, DT);
      b.c.step(DT, b.p, range < 1000, false, false, false, () => {}, flat, 0);
    }
    if (!v.alive) kills++;
    rounds.push(start - b.c.vulcanAmmo);
  }
  return `kill ${pct(kills).padStart(4)}  rounds ${Math.round(mean(rounds))}`;
}

function threat(level: string, kind: VectorKind, range: number, alt: number, glb?: AircraftId): string {
  const out: string[] = [];
  for (const mode of ['straight', 'defending'] as const) {
    let hit = 0;
    let lost = 0;
    const left: number[] = [];
    for (let r = 0; r < RUNS; r++) {
      const b = setup(level, 'f16', alt);
      const v = spawn(b.c, kind, [600, kind === 'fighter' ? alt : 4, -range], glb);
      v.fireCooldown = 0.5;
      for (let i = 0; i < 45 / DT && b.p.hp > 0; i++) {
        const flare = mode === 'defending' && defend(b, i);
        b.p.position.addScaledVector(b.p.velocity, DT);
        b.p.position.y = Math.max(b.p.position.y, 400);
        b.p.altitudeAglM = b.p.position.y;
        b.c.step(DT, b.p, false, false, flare, false, () => {}, flat, 0);
      }
      if (b.p.hp < b.p.maxHp) hit++;
      if (b.p.hp <= 0) lost++;
      left.push(b.p.hp / b.p.maxHp);
    }
    out.push(`${mode}: hit ${pct(hit).padStart(4)} lost ${pct(lost).padStart(4)}`);
  }
  return out.join('   ');
}

const ROWS: Array<[string, (level: string) => string]> = [
  ['Air to air, radar missile, 15 km, 2 shots', (l) => attack(l, 1, 2, 'f15', 6000, (c) => spawn(c, 'fighter', [0, 6000, -15000], 'su35'))],
  ['Air to air, heat seeker, 4 km, 2 shots', (l) => attack(l, 2, 2, 'f15', 5000, (c) => spawn(c, 'fighter', [300, 5000, -4000], 'su35'))],
  ['Air to air, guns from behind', guns],
  ['Air to ground, tank, 9 km, 1 shot', (l) => attack(l, 3, 1, 'f16', 4500, (c) => spawn(c, 'tank', [0, 2, -9000]))],
  ['Air to ground, radar site, 15 km, 2 shots', (l) => attack(l, 4, 2, 'f16', 6000, (c) => spawn(c, 'sam', [0, 4, -15000]))],
  ['Air to sea, destroyer, 18 km, 1 missile', (l) => attack(l, 3, 1, 'f15', 1200, (c) => spawn(c, 'ship', [0, 0, -18000]), 'AGM-158C')],
  ['Air to sea, destroyer, 18 km, 4 missiles', (l) => attack(l, 3, 4, 'f15', 1200, (c) => spawn(c, 'ship', [0, 0, -18000]), 'AGM-158C')],
  ['Enemy fighter, 12 km', (l) => threat(l, 'fighter', 12000, 6000, 'su35')],
  ['Enemy fighter, 4 km', (l) => threat(l, 'fighter', 4000, 5000, 'su35')],
  ['Ground to air, long-range battery, 11 km', (l) => threat(l, 'sam', 11000, 4500)],
  ['Ground to air, gun vehicle, 3 km', (l) => threat(l, 'shorad', 3000, 900)],
  ['Sea to air, destroyer, 10 km', (l) => threat(l, 'ship', 10000, 3000)],
];

const only = process.argv[4] ? Number(process.argv[4]) : -1;
ROWS.forEach(([name, fn], i) => {
  if (only >= 0 && i % 4 !== only) return;
  console.log([`${name}`, ...LEVELS.map((l) => `   ${l.padEnd(12)} ${fn(l)}`)].join('\n'));
});
