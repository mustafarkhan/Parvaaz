import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeHeights, sampleHeights } from '../src/world/RealTerrain';
import * as THREE from 'three';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { AircraftId, FlightState, MunitionCode, VectorKind } from '../src/types/sim';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { sampleTheaterTerrainHeight, THEATERS } from '../src/world/TheaterWorld';

let failed = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail: string) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};

// Repeatable runs: hit rates below are statistics, not luck.
let seed = 7;
Math.random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const DT = 1 / 60;
const flat = () => 0;

function setup(jet: AircraftId, alt = 6000): { c: TacticalDirector; p: FlightState } {
  const c = new TacticalDirector(new THREE.Scene());
  c.applyAircraftLoadout(jet);
  c.activeScenario = { ...c.activeScenario, id: 'free_mach_run', respawnWaves: false };
  const fm = new F22FlightModel();
  fm.applyAircraftSpec(jet);
  fm.resetSortie(new THREE.Vector3(0, alt, 0), 0, 280);
  fm.state.altitudeAglM = alt;
  return { c, p: fm.state };
}

function run(c: TacticalDirector, p: FlightState, sec: number, opts: { fire?: number; until?: () => boolean } = {}): void {
  const fireStep = opts.fire === undefined ? -1 : Math.round(opts.fire / DT);
  for (let i = 0; i < sec / DT; i++) {
    p.position.addScaledVector(p.velocity, DT);
    c.step(DT, p, false, i === fireStep, false, false, () => {}, flat, 0);
    if (opts.until?.()) return;
  }
}

function target(c: TacticalDirector, kind: VectorKind, pos: [number, number, number], glb?: AircraftId, faction: 'hostile' | 'friendly' = 'hostile') {
  return c.spawnVector({
    callsign: 'T',
    typeLabel: kind,
    faction,
    kind,
    aircraftGlbKey: glb,
    position: new THREE.Vector3(...pos),
    headingDeg: 180,
    speedMps: kind === 'fighter' ? 250 : 0,
  });
}

console.log('\n=== 5. RADAR, MISSILES, SHIPS AND SPACE ===');

{
  const { c, p } = setup('f15');
  const r = (rcs: number, jam: number) => c.radar.detectionRangeM(rcs, jam, { power: 1, ewMode: 'STBY' });
  check(r(7, 0) > 2.5 * r(0.045, 0), 'Radar sees a large fighter much farther than a stealth fighter', `${(r(7, 0) / 1000).toFixed(0)} vs ${(r(0.045, 0) / 1000).toFixed(0)} km`);
  check(r(2, 0.8) < 0.5 * r(2, 0), 'Jamming cuts detection range', `${(r(2, 0) / 1000).toFixed(0)} to ${(r(2, 0.8) / 1000).toFixed(0)} km`);
  const v = target(c, 'fighter', [0, 3000, -9000], 'su35');
  v.velocity.set(250, 0, 0);
  const beam = c.radar.isNotched(p, v);
  v.velocity.set(0, 0, 250);
  check(beam && !c.radar.isNotched(p, v), 'A beaming target below hides in ground return, a closing one does not', 'notch');
}

const rate = (n: number, trial: () => boolean) => {
  let k = 0;
  for (let i = 0; i < n; i++) if (trial()) k++;
  return k / n;
};

{
  // The target runs straight away, so range has to be paid for in missile energy.
  const shot = (dist: number) =>
    rate(12, () => {
      const { c, p } = setup('f15');
      const v = target(c, 'fighter', [0, 6000, -dist], 'su35');
      c.setMasterModeSlot(1);
      let t = 0;
      run(c, p, 70, {
        fire: 1.5,
        until: () => {
          t += DT;
          v.position.set(0, 6000, -dist - 300 * t);
          v.velocity.set(0, 0, -300);
          v.quaternion.identity();
          return !v.alive;
        },
      });
      return !v.alive;
    });
  const near = shot(6000);
  const far = shot(24000);
  check(near >= 0.5, 'Radar missile runs down a fleeing jet at close range', `${Math.round(near * 100)}% at 6 km`);
  check(far < near - 0.3, 'The same shot from far away runs out of energy', `${Math.round(far * 100)}% at 24 km`);
}

{
  const ground = (code: MunitionCode) =>
    rate(6, () => {
      const { c, p } = setup('f15');
      c.setWeaponForSlot(3, code);
      const v = target(c, 'tank', [0, 2, -11000]);
      run(c, p, 1);
      c.setMasterModeSlot(3);
      run(c, p, 70, { fire: 1, until: () => !v.alive });
      return !v.alive;
    });
  for (const code of ['GBU-39', 'AGM-65G'] as MunitionCode[]) {
    const k = ground(code);
    check(k >= 0.8, `${code} destroys a tank at 11 km`, `${Math.round(k * 100)}%`);
  }
}

{
  const strike = (shots: number) => {
    let damage = 0;
    let low = Infinity;
    for (let i = 0; i < 10; i++) {
      const { c, p } = setup('f15', 1500);
      c.setWeaponForSlot(3, 'AGM-158C');
      const v = target(c, 'ship', [0, 0, -16000]);
      v.fireCooldown = 999;
      run(c, p, 1);
      c.setMasterModeSlot(3);
      for (let s = 0; s < shots; s++) run(c, p, 0.6, { fire: 0.1 });
      p.velocity.set(0, 0, 0);
      for (let t = 0; t < 80 && v.alive; t++) {
        run(c, p, 1);
        for (const m of c.munitions) if (m.kind === 'AGM65' && m.age > 20) low = Math.min(low, m.position.y);
      }
      damage += 1 - Math.max(0, v.hp) / v.maxHp;
    }
    return { damage: damage / 10, low };
  };
  const one = strike(1);
  const four = strike(4);
  check(one.low < 30, 'Anti-ship missile skims the sea', `${one.low.toFixed(0)} m`);
  check(four.damage > one.damage + 0.2, 'A salvo beats ship point defence better than one missile', `${Math.round(one.damage * 100)}% vs ${Math.round(four.damage * 100)}% damage`);
}

{
  const { c, p } = setup('f15');
  const v = target(c, 'tank', [0, 2, -9000]);
  c.setMasterModeSlot(1);
  c.lockedTargetId = v.id;
  c.radarLockProgress = 1;
  const before = c.aim120Count;
  c.step(DT, p, false, true, false, false, () => {}, flat, 0);
  check(c.aim120Count === before, 'Air-to-air missiles refuse a ground target', `${c.aim120Count} left`);
}

{
  const threat = (jam: boolean) =>
    rate(10, () => {
      const { c, p } = setup('f16', 4000);
      const v = target(c, 'sam', [0, 4, -11000]);
      v.fireCooldown = 0.1;
      if (jam) c.ewMode = 'ECM_JAM';
      run(c, p, 30, { until: () => p.hp < p.maxHp });
      return p.hp < p.maxHp;
    });
  const clean = threat(false);
  check(clean > 0.6, 'A SAM hits a jet that flies straight and does nothing', `${Math.round(clean * 100)}%`);
  const { c, p } = setup('f16');
  p.hp = 0;
  let down = false;
  c.onPlayerDestroyed = () => (down = true);
  run(c, p, 0.1);
  check(down && c.playerDown, 'The player can be shot down', 'respawn callback fired');
}

{
  const shield = (role: 'low' | 'high' | null, alt: number) =>
    rate(16, () => {
      const { c, p } = setup('f16', alt);
      if (role)
        c.spawnVector({ callsign: 'S', typeLabel: role === 'low' ? 'IRON DOME' : 'THAAD', faction: 'friendly', kind: 'sam', missileShield: role, position: new THREE.Vector3(900, 4, -2500), headingDeg: 0, speedMps: 0 });
      const v = target(c, 'sam', [0, 4, -11000]);
      v.fireCooldown = 0.1;
      v.roundsLeft = 1;
      run(c, p, 30, { until: () => p.hp < p.maxHp });
      return p.hp < p.maxHp;
    });
  const bare = shield(null, 3500);
  const dome = shield('low', 3500);
  const bareHigh = shield(null, 6000);
  const thaad = shield('high', 6000);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  check(dome < bare * 0.6, 'Iron Dome shoots down missiles aimed at a jet overhead', `hits ${pct(bare)} to ${pct(dome)}`);
  check(thaad < bareHigh * 0.65, 'THAAD shoots down missiles aimed at a high-flying jet', `hits ${pct(bareHigh)} to ${pct(thaad)}`);
}

{
  const { c, p } = setup('f16', 4000);
  const v = target(c, 'sam', [0, 4, -11000]);
  v.fireCooldown = 5;
  c.launchDecoy(p);
  c.vectors[1].position.z -= 4000;
  run(c, p, 8, { until: () => c.munitions.some((m) => m.kind === 'SAM') });
  const sam = c.munitions.find((m) => m.kind === 'SAM');
  check(sam?.targetId === c.vectors[1].id, 'A SAM battery shoots at the decoy ahead of the jet', `target ${sam?.targetId}`);
}

{
  const { c, p } = setup('f16');
  const at = new THREE.Vector3(0, 0, -5000);
  const jammers = [{ position: at, radiusM: 20000 }];
  check(c.space.gnssErrorM(at, jammers) > 5 * c.space.gnssErrorM(at, []), 'Satellite-guided bombs lose accuracy near a jammer', `${c.space.gnssErrorM(at, []).toFixed(0)} to ${c.space.gnssErrorM(at, jammers).toFixed(0)} m`);
  run(c, p, 66);
  const exposed = c.playerExposedSec > 0;
  c.triggerCounterspace();
  check(exposed, 'A hostile reconnaissance pass exposes the player', `exposed ${exposed}`);
  check(c.playerExposedSec === 0 && !c.space.isActive('ISR', 'hostile'), 'Dazzling clears the satellite fix on the player', 'fix cleared');
}

{
  // A pilot who only flies straight still gets time to read the picture before the first missile.
  const cfg = THEATERS.pacific;
  const sample = (x: number, z: number) => sampleTheaterTerrainHeight('pacific', x, z);
  let soonest = Infinity;
  for (let k = 0; k < 4; k++) {
    const { c, p } = setup('f15', cfg.spawnPos[1]);
    p.position.set(...cfg.spawnPos);
    c.startScenario('red_flag_gauntlet', p.position, cfg.spawnHeadingDeg, sample, cfg.waterLevelM);
    let t = 0;
    run(c, p, 30, { until: () => ((t += DT), c.munitions.some((m) => m.faction === 'hostile' && m.targetId === 'player')) });
    soonest = Math.min(soonest, t);
  }
  check(soonest > 14, 'Missions open with time to act before the first enemy launch', `${soonest.toFixed(0)} s`);
}

{
  const cfg = THEATERS.pacific;
  const sample = (x: number, z: number) => sampleTheaterTerrainHeight('pacific', x, z);
  const { c } = setup('f15');
  c.startScenario('blue_spear_maritime', new THREE.Vector3(...cfg.spawnPos), cfg.spawnHeadingDeg, sample, cfg.waterLevelM);
  const ships = c.vectors.filter((v) => v.isNaval && v.faction === 'hostile');
  const afloat = c.vectors.filter((v) => v.isNaval).every((v) => sample(v.position.x, v.position.z) < cfg.waterLevelM);
  const submarines = ships.filter((v) => v.typeLabel.includes('SUBMARINE')).length;
  check(
    ships.length - submarines === 4 && submarines === 1 && afloat,
    'Maritime mission puts four enemy warships and a submarine on open water',
    `${ships.length - submarines} ships, ${submarines} submarine`
  );
  check(ships.some((v) => v.typeLabel.includes('CARRIER')), 'The enemy fleet sails with an aircraft carrier', ships.map((v) => v.typeLabel).join(', '));
}

{
  // The whole formation defends, as in the maritime mission.
  // Missiles strike whichever hull they meet first, so damage counts across all four ships.
  const strike = (shots: number) => {
    let damage = 0;
    for (let i = 0; i < 8; i++) {
      const { c, p } = setup('tu22m', 900);
      const lead = target(c, 'ship', [0, 0, -9000]);
      for (const [x, z] of [[-1150, -7500], [1150, -7500], [0, -7200]]) target(c, 'ship', [x, 0, z]);
      const ships = [...c.vectors];
      for (const v of ships) v.fireCooldown = 999;
      c.setMasterModeSlot(3);
      let fired = 0;
      for (let t = 0; t < 45; t += DT) {
        if (fired < shots) {
          c.lockedTargetId = lead.id;
          c.radarLockProgress = 1;
        }
        const before = c.munitions.length;
        c.step(DT, p, false, fired < shots, false, false, () => {}, flat, 0);
        if (c.munitions.length > before) fired++;
      }
      damage += ships.reduce((sum, v) => sum + v.maxHp - Math.max(0, v.hp), 0) / lead.maxHp;
    }
    return damage / 8;
  };
  const one = strike(1);
  const six = strike(6);
  check(one < 0.6 && six > 1, 'A six-missile salvo gets through a four-ship formation', `damage in ships' worth: one missile ${one.toFixed(2)}, six ${six.toFixed(2)}`);
}

for (const id of ['alpine', 'canyon', 'pacific'] as const) {
  const packed = new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`)));
  const h = decodeHeights(packed);
  const { spawnPos, waterLevelM } = THEATERS[id];
  let lo = Infinity, hi = -Infinity, step = 0;
  for (let x = -34000; x <= 34000; x += 400) {
    for (let z = -34000; z <= 34000; z += 400) {
      const y = sampleHeights(h, x, z);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      step = Math.max(step, Math.abs(sampleHeights(h, x + 1, z) - y));
    }
  }
  const ok = hi - lo > 500 && hi < 4200 && step < 8 && sampleHeights(h, spawnPos[0], spawnPos[2]) < spawnPos[1] + 680;
  check(ok, `Measured terrain for ${id} decodes and is continuous`, `${lo.toFixed(0)} to ${hi.toFixed(0)} m, water ${waterLevelM} m, steepest ${step.toFixed(1)} m per m`);
}

{
  const c = new TacticalDirector(new THREE.Scene());
  const seen = (glb: AircraftId): number =>
    c.spawnVector({ callsign: 'R', typeLabel: glb, faction: 'hostile', kind: 'fighter', aircraftGlbKey: glb, position: new THREE.Vector3(0, 5000, -20000), headingDeg: 0, speedMps: 250 }).rcs;
  check(seen('ldmf') === seen('j35') && seen('ldmf') < seen('jf17') / 10, 'The LDMF is as hard to see on radar as the J-35', `${seen('ldmf')} m² against ${seen('jf17')} m² for the JF-17`);
}

console.log(`\nCOMBAT SUMMARY: ${passed} PASSED, ${failed} FAILED\n`);
if (failed > 0) process.exit(1);
process.exit(0);
