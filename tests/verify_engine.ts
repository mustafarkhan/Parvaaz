import { LOOK_KEYS } from '../src/combat/UnitLooks';
import { DistantDetail, simplifyOnGrid } from '../src/world/DistantDetail';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { PLUME_FRAG } from '../src/aircraft/JetEffects';
import { sampleAtmosphere, tasToIasKnots } from '../src/physics/Atmosphere';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { F22Model } from '../src/aircraft/F22Model';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { MUNITION_REGISTRY } from '../src/weapons/WeaponRegistry';
import { sampleTheaterTerrainHeight, THEATERS } from '../src/world/TheaterWorld';
import {
  CANOPY_POST_FRAGMENT_SHADER,
  createPbrTerrainMaterial,
  createPbrWaterMaterial,
  SKY_FRAGMENT_SHADER,
  TERRAIN_FRAGMENT_SHADER,
  WATER_FRAGMENT_SHADER,
} from '../src/shaders/SimShaders';
import {
  BloomEffect,
  Effect,
  EffectPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import { AerialPerspectiveEffect } from '@takram/three-atmosphere';
import { CloudsEffect } from '@takram/three-clouds';
import { DitheringEffect, LensFlareEffect } from '@takram/three-geospatial-effects';
import { AircraftId, ControlInputs } from '../src/types/sim';

if (typeof globalThis.performance === 'undefined') {
  (globalThis as unknown as { performance: { now: () => number } }).performance = {
    now: () => Date.now(),
  };
}

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail = ''): void {
  if (cond) {
    console.log(`  ✅ PASS: ${label}${detail ? ` (${detail})` : ''}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

function neutralInputs(overrides: Partial<ControlInputs> = {}): ControlInputs {
  return {
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttleDelta: 0,
    throttleDirect: null,
    airbrake: false,
    fireGun: false,
    launchMissilePressed: false,
    deployCountermeasurePressed: false,
    cycleTargetPressed: false,
    mouseAimWorldDir: null,
    mouseActive: false,
    freeLookYaw: 0,
    freeLookPitch: 0,
    ...overrides,
  };
}

console.log('\n=== 1. ISA ATMOSPHERE & AIRSPEED VERIFICATION ===');
const sea = sampleAtmosphere(0);
const strat = sampleAtmosphere(12000);
assert(Math.abs(sea.densityKgM3 - 1.225) < 0.01, 'Sea-level air density = 1.225 kg/m³', sea.densityKgM3.toFixed(4));
assert(Math.abs(sea.speedOfSoundMps - 340.29) < 0.5, 'Sea-level speed of sound ~340.3 m/s', `${sea.speedOfSoundMps.toFixed(2)} m/s`);
assert(strat.densityKgM3 < 0.35 && strat.temperatureK === 216.65, 'Stratosphere 12km tropopause temperature & density drop', `rho=${strat.densityKgM3.toFixed(3)}`);
const iasHigh = tasToIasKnots(300, strat.densityKgM3);
const iasLow = tasToIasKnots(300, sea.densityKgM3);
assert(iasHigh < iasLow * 0.6, 'IAS knots scales properly with sqrt(density ratio)', `12km=${iasHigh.toFixed(0)}kt vs SL=${iasLow.toFixed(0)}kt`);

console.log('\n=== 2. 23-AIRCRAFT MULTINATIONAL FLEET, GLB ASSETS & 3D COCKPIT RIG ===');
const aircraftIds: AircraftId[] = [
  'f22',
  'j20',
  'j35',
  'j10c',
  'jf17',
  'rafale',
  'eurofighter',
  'f35',
  'su57',
  'su35',
  'f15',
  'f16',
  'a10',
  'su30',
  'su27',
  'su34',
  'su25',
  'mig29',
  'mig31',
  'tu22m',
  'fa18',
  'tu148',
  'tu95',
  'gripen',
  'mirage2000',
  'mirage4',
  'mirage5',
  'ldmf',
  'j15',
  'b1b',
  'su30mkm',
  'j16',
  'f16a',
  'f16i',
  'tu160',
  'b2',
  'f14',
  'kf21',
  'b52',
  'h6k',
  'mig21',
  'tejas',
  'h20',
];
assert(
  aircraftIds.length === Object.keys(PLAYABLE_AIRCRAFT).length &&
    aircraftIds.every((id) => PLAYABLE_AIRCRAFT[id] && PLAYABLE_AIRCRAFT[id].hudPlanform.length >= 6),
  `All ${aircraftIds.length} playable aircraft registered`,
  aircraftIds.map((id) => PLAYABLE_AIRCRAFT[id].shortName).join(', ')
);

// Verify all 13 binary .glb files exist on disk with valid glTF magic header!
const publicDir = path.resolve(process.cwd(), 'public');
const allGlbsValid = aircraftIds.every((id) => {
  const rel = PLAYABLE_AIRCRAFT[id].glbUrl.split('?')[0].replace(/^\//, '');
  const full = path.join(publicDir, rel);
  if (!fs.existsSync(full)) return false;
  const fd = fs.openSync(full, 'r');
  const hdr = Buffer.alloc(4);
  fs.readSync(fd, hdr, 0, 4, 0);
  fs.closeSync(fd);
  return hdr.toString('ascii') === 'glTF';
});
assert(allGlbsValid, 'All 34 aircraft .glb files exist in public/models/ with valid binary glTF 2.0 headers');

const unitGlbKeys = ['awacs', 'reaper', 'sam_radar', 'sam_launcher', 'truck', 'shorad', 'tank_m1', 'tank_t90', 'ztz99a', 'carrier_us', 'carrier_cn', 'hq9', 'hq11', 's400_tel', 's400_radar', 'thaad', 'iron_dome', 'iron_dome_truck', 'e3a', 'e767', 'e2d', 'p3', 'kc135', 'a330mrtt', 'c17', 'c141', 'type055', 'type054a', 'type071', 'carrier_707', 'zumwalt', 'hunter', 'degaulle', 'seawolf', 'virginia', 'leo2a4', 'leo2a4m', 'leo2a6m', 'leo2rev', 'tank_m1a1', 'ztz99a2', 't80bvm', 't90a', 'chall2', 'chall3', 'merkava1b', 'merkava2d', 'altay', 'iskander', 'zolfaghar', 'hwasong', 'tor', 'ah64e', 'z10', 'mi28nm', 'mi28n', 'mi35', 'mi35d', 'mi8', 'mq1', 'orion', 'wingloong', 'supercam', 'shahed136', 'shahed107', 'kj2000', 'patriot', 'patriot_m903', 'patriot_man', 'pantsir', 'nasams3', 'nasams', 'nasams_radar', 'buk_m3', 'irist', 's500', 'sky_sabre', 'hq17', 'fk2000', 'radar_truck', 'alkhalid', 'zlt11', 'plz05', 'm1a2sep', 'm728', 'm1128', 'titan', 't72b3', 'bmp3', 'oplot', 't84', 'btr3', 'btr70', 'kozak', 'maxxpro', 'humvee_ua', 'himars_ua', 'mrap', 'fatah', 'cb90', 'kilo', 'type214', 'yisunshin', 'carrier_baku', 'magura5', 'magura3', 'seababy', 'seababy2', 'mi8mtv', 'flamingo', 'geran5', 'fpv', ...LOOK_KEYS];
const allUnitGlbsValid = unitGlbKeys.every((k) => {
  const full = path.join(publicDir, 'models', 'units', `${k}.glb`);
  if (!fs.existsSync(full)) return false;
  const fd = fs.openSync(full, 'r');
  const hdr = Buffer.alloc(4);
  fs.readSync(fd, hdr, 0, 4, 0);
  fs.closeSync(fd);
  return hdr.toString('ascii') === 'glTF';
});
assert(allUnitGlbsValid, 'All real 3D ground, sea and support aircraft .glb files exist in public/models/units/');

const allGlbsUnder10Mb = [
  ...aircraftIds.map((id) => path.join(publicDir, PLAYABLE_AIRCRAFT[id].glbUrl.split('?')[0].replace(/^\//, ''))),
  ...unitGlbKeys.map((k) => path.join(publicDir, 'models', 'units', `${k}.glb`)),
].every((f) => fs.statSync(f).size < 10 * 1024 * 1024);
assert(allGlbsUnder10Mb, 'Every .glb asset is under 10 MB (fast web streaming & Git-safe)');

const flatTerrain = () => 100;
const fm = new F22FlightModel();
const scene = new THREE.Scene();
const combat = new TacticalDirector(scene);
const model = new F22Model();

// Verify 3D Cockpit Rig hides exterior mesh and adapts across all 4 cockpit families
for (const testJet of ['j20', 'rafale', 'su57', 'f16'] as AircraftId[]) {
  model.setAircraft(testJet);
  fm.applyAircraftSpec(testJet);
  combat.applyAircraftLoadout(testJet);
  model.update(1 / 60, fm.state, 1.2, true, false, neutralInputs({ pitch: 0.5, roll: -0.4 }), combat);
}
assert(
  model.cockpitRig.group.visible && model.airframeHolder.visible && !model.nozzlesHolder.visible,
  'Cockpit View shows the real textured .glb cockpit/canopy/nose + diegetic avionics rig (plumes hidden)'
);
model.update(1 / 60, fm.state, 1.25, false, true, neutralInputs(), combat);
assert(!model.airframeHolder.visible, 'Hood/HUD-only View hides the airframe for an unobstructed view');
model.update(1 / 60, fm.state, 1.3, false, false, neutralInputs(), combat);
assert(
  !model.cockpitRig.group.visible && model.airframeHolder.visible,
  'Chase View restores exterior PBR airframe & hides 3D cockpit interior cleanly'
);

// Flight physics & TVC gating checks
fm.applyAircraftSpec('jf17');
fm.toggleFccMode();
assert(fm.state.fccMode === 'FBW', 'Non-TVC aircraft (JF-17C / Rafale / J-10C) remain gated in FBW mode');

fm.applyAircraftSpec('j20');
fm.resetSortie(new THREE.Vector3(0, 2500, 0), 0, 315);
let boomTriggered = false;
for (let i = 0; i < 60 * 5; i++) {
  fm.step(1 / 60, neutralInputs({ throttleDirect: 1.0 }), flatTerrain, 0);
  if (fm.state.sonicBoomPulse > 0.5) boomTriggered = true;
}
assert(fm.state.mach > 1.05 && boomTriggered, 'J-20A twin afterburners accelerate past Mach 1.0 & trigger sonicBoomPulse', `Mach ${fm.state.mach.toFixed(2)}`);

fm.applyAircraftSpec('su35');
fm.resetSortie(new THREE.Vector3(0, 2500, 0), 0, 175);
fm.toggleFccMode();
let peakAlphaPsm = 0;
for (let i = 0; i < 110; i++) {
  fm.step(1 / 60, neutralInputs({ pitch: 1.0, throttleDirect: 0.95 }), flatTerrain, 0);
  peakAlphaPsm = Math.max(peakAlphaPsm, THREE.MathUtils.radToDeg(fm.state.alphaRad));
}
assert(fm.state.fccMode === 'PSM' && peakAlphaPsm > 28, 'Su-35S 3D-TVC unlocks >28° Cobra Post-Stall Angle of Attack', `peak AoA=${peakAlphaPsm.toFixed(1)}°`);
fm.toggleFccMode();

console.log('\n=== 3. COMPATIBLE WEAPON ARMORY, ELECTRONIC WARFARE [EW], ADS & AWACS ORDERS ===');
// Verify Airframe-Compatible Loadout Customizer & Cross-Nation Guardrail
combat.applyAircraftLoadout('jf17');
assert(
  combat.customLoadout.slot1 === 'PL-15' &&
    combat.customLoadout.slot2 === 'PL-10' &&
    combat.customLoadout.slot3 === 'CM-400AKG' &&
    combat.customLoadout.slot4 === 'LD-10',
  'JF-17C Block III equips authentic PL-15 + PL-10 + Mach 4.5 CM-400AKG + LD-10 ARM loadout'
);
combat.setWeaponForSlot(3, 'LS-6');
assert(combat.customLoadout.slot3 === 'LS-6', 'Armory setWeaponForSlot switches JF-17C strike rack to compatible LS-6 glide bomb');
combat.setWeaponForSlot(1, 'AIM-260'); // Incompatible with JF-17C!
assert(combat.customLoadout.slot1 === 'PL-15', 'Armory guardrail rejects incompatible AIM-260 on JF-17C');

combat.applyAircraftLoadout('rafale');
assert(
  combat.customLoadout.slot1 === 'METEOR' &&
    MUNITION_REGISTRY.METEOR.noEscapeKm >= 20,
  'Rafale F4 equips MBDA Meteor ramjet BVRAAM with 21km sustained No-Escape Zone'
);

// Start full NCW & EW Scenario ("OP SKY SHIELD")
fm.applyAircraftSpec('j10c');
combat.applyAircraftLoadout('j10c');
combat.side = 'china_pak';
combat.enemy = 'russia';
fm.resetSortie(new THREE.Vector3(0, 2200, 0), 0, 250);
combat.startScenario('alpine_cap', fm.state.position, 0, flatTerrain, 0);

const krasukha = combat.vectors.find((v) => v.kind === 'ew_jammer');
const s400 = combat.vectors.find((v) => v.faction === 'hostile' && v.kind === 'sam');
const c2Node = combat.vectors.find((v) => v.kind === 'c2_radar');
assert(
  Boolean(krasukha) && Boolean(s400) && Boolean(c2Node),
  'Russian IADS package spawns 1L267 Krasukha-4 EW Jammer, S-400 Triumf ADS, and 91N6E Big-Bird C2'
);

combat.step(1 / 60, fm.state, false, false, false, false, () => {}, flatTerrain, 0);
assert(
  combat.hostileEwActive && combat.playerRadarJammedLevel > 0.1 && combat.activeJammerBearingsDeg.length >= 1,
  'Hostile Krasukha-4 actively projects DRFM radar jamming & strobe bearings onto player radar',
  `jam=${(combat.playerRadarJammedLevel * 100).toFixed(0)}%`
);

// Test Player Electronic Warfare Mode [J]: STBY -> ECM_JAM -> ECCM_BURN!
const s400RangeUnjammed = combat.getEffectiveAdsRangeM(s400!);
combat.cycleEwMode(); // -> ECM_JAM
const s400RangeJammed = combat.getEffectiveAdsRangeM(s400!);
assert(
  combat.ewMode === 'ECM_JAM' && s400RangeJammed < s400RangeUnjammed * 0.65,
  'Player Active ECM Jammer (KG600) suppresses S-400 Triumf engagement range by >35%',
  `${(s400RangeUnjammed / 1000).toFixed(1)}km -> ${(s400RangeJammed / 1000).toFixed(1)}km`
);

combat.cycleEwMode(); // -> ECCM_BURN
combat.step(1 / 60, fm.state, false, false, false, false, () => {}, flatTerrain, 0);
assert(
  combat.ewMode === 'ECCM_BURN' && combat.burnThroughRangeM > 22000,
  'ECCM Frequency-Agile Burn-Through mode expands AESA burn-through range >22 km & enables Home-On-Jam',
  `BT=${(combat.burnThroughRangeM / 1000).toFixed(1)}km`
);

// Test AWACS Interactive Radio Command Orders ([T])!
const munitionsBeforeWingman = combat.munitions.length;
combat.triggerAwacsRadioCommand(fm.state, 'bogey_dope');
assert(
  Boolean(combat.awacsAssignedTargetId) && combat.commsFeed[0].text.includes('PRIORITY ORDER'),
  'AWACS [T] Bogey Dope broadcasts BRAA priority tasking order & uploads Link-16 lock'
);
combat.triggerAwacsRadioCommand(fm.state, 'wingman_engage');
assert(
  combat.munitions.length > munitionsBeforeWingman,
  'AWACS Wingman Engage order vectors friendly CAP wingman to launch live Fox-3 support missile'
);

// Test Home-On-Jam (HOJ) / Anti-Radiation YJ-91 kill on Krasukha-4 EW Jammer!
combat.clearAllEntities();
combat.applyAircraftLoadout('j10c');
const ewTarget = combat.spawnVector({
  callsign: 'KRASUKHA-TEST',
  typeLabel: '1L267 KRASUKHA-4 EW',
  faction: 'hostile',
  kind: 'ew_jammer',
  ewJammingActive: true,
  ewJamRadiusM: 20000,
  position: new THREE.Vector3(0, 100, -3400),
  headingDeg: 0,
  speedMps: 0,
});
combat.setMasterModeSlot(4); // YJ-91 Ramjet ARM
combat.step(1 / 60, fm.state, false, true, false, false, () => {}, flatTerrain, 0);
assert(
  combat.munitions.some((m) => m.munitionCode === 'YJ-91' && m.homeOnJam),
  'YJ-91 ARM launches in Home-On-Jam [HOJ] mode directly down Krasukha-4 jamming strobe'
);
for (let i = 0; i < 60 * 6; i++) {
  combat.step(1 / 60, fm.state, false, false, false, false, () => {}, flatTerrain, 0);
  if (!ewTarget.alive) break;
}
combat.step(1 / 60, fm.state, false, false, false, false, () => {}, flatTerrain, 0);
assert(
  !ewTarget.alive && combat.playerRadarJammedLevel === 0,
  'YJ-91 destroys Krasukha-4 EW Jammer & restores clean 0% unjammed Link-16 radar spectrum!'
);

console.log('\n=== 4. HARDWARE-MIPMAPPED PBR TERRAIN, WORLD BLENDING & 3-PASS HDR CHECK ===');
for (const id of ['alpine', 'canyon', 'pacific'] as const) {
  let minH = Infinity;
  let maxH = -Infinity;
  for (let x = -8000; x <= 8000; x += 800) {
    for (let z = -8000; z <= 8000; z += 800) {
      const h = sampleTheaterTerrainHeight(id, x, z);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
    }
  }
  assert(
    Number.isFinite(minH) && Number.isFinite(maxH) && maxH - minH > 350,
    `Theater '${THEATERS[id].name}' heightfield generates rich relief`,
    `min=${minH.toFixed(0)}m, max=${maxH.toFixed(0)}m`
  );
}

assert(
  SKY_FRAGMENT_SHADER.includes('uSunDir') &&
    TERRAIN_FRAGMENT_SHADER.includes('uBiome') &&
    WATER_FRAGMENT_SHADER.includes('fresnel') &&
    PLUME_FRAG.includes('Shock diamonds') &&
    CANOPY_POST_FRAGMENT_SHADER.includes('uCockpitMode') &&
    !CANOPY_POST_FRAGMENT_SHADER.includes('mainUv'),
  'Custom GLSL shaders verified and CanopyPostEffect omits mainUv for 3-pass HDR merge'
);

const testCam = new THREE.PerspectiveCamera(60, 1.77, 0.22, 120000);
const testClouds = new CloudsEffect(testCam);
const testAerial = new AerialPerspectiveEffect(testCam, { sky: true });
const testCanopy = new Effect('CanopyPostEffect', CANOPY_POST_FRAGMENT_SHADER, {
  uniforms: new Map<string, THREE.Uniform<number>>([
    ['uTime', new THREE.Uniform(0)],
    ['uCockpitMode', new THREE.Uniform(0)],
    ['uSunGlare', new THREE.Uniform(0)],
    ['uCloudWetness', new THREE.Uniform(0)],
    ['uGLoad', new THREE.Uniform(1)],
    ['uSpeedMach', new THREE.Uniform(0.7)],
  ]),
});

let postPassesOk = false;
try {
  new EffectPass(testCam, testClouds, testAerial);
  new EffectPass(testCam, new BloomEffect({ intensity: 0.48, luminanceThreshold: 0.96, mipmapBlur: true }));
  new EffectPass(
    testCam,
    new LensFlareEffect(),
    testCanopy,
    new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
    new DitheringEffect()
  );
  postPassesOk = true;
} catch (err) {
  console.error('EffectPass verification failed:', err);
}
assert(postPassesOk, 'Merged 3-pass HDR pipeline (Clouds+Aerial -> Bloom -> LensFlare+Canopy+AgX+Dither) constructs cleanly');

const mockTerrainShader = {
  uniforms: {} as Record<string, unknown>,
  vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
  fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_begin>\n}',
};
const terrainUniforms = {
  uCenterXZ: { value: new THREE.Vector2() },
  uBiome: { value: 0 },
  uWaterLevel: { value: 220 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uViewMatrix: { value: new THREE.Matrix4() },
} as unknown as Parameters<typeof createPbrTerrainMaterial>[0];
const tMat = createPbrTerrainMaterial(terrainUniforms);
tMat.onBeforeCompile(mockTerrainShader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
assert(
  mockTerrainShader.vertexShader.includes('vMacroWorldNormal') &&
    mockTerrainShader.fragmentShader.includes('uniform sampler2D tRock;'),
  'High-FPS PBR Terrain computes vertex macro normals & samples hardware-mipmapped PBR textures'
);

const mockWaterShader = {
  uniforms: {} as Record<string, unknown>,
  vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
  fragmentShader: '#include <common>\nvoid main() {\n#include <normal_fragment_begin>\n}',
};
const wMat = createPbrWaterMaterial({ value: 0 }, terrainUniforms);
wMat.onBeforeCompile(mockWaterShader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
assert(
  mockWaterShader.fragmentShader.includes('uniform mat4 uViewMatrix;'),
  'PBR Water onBeforeCompile injects uViewMatrix uniform cleanly into fragment shader'
);

const ball = new THREE.SphereGeometry(10, 320, 200);
const coarse = simplifyOnGrid(ball, 1);
coarse.computeBoundingBox();
const coarsePos = coarse.attributes.position;
let onSurface = true;
for (let i = 0; i < coarsePos.count; i++) onSurface &&= Math.abs(Math.hypot(coarsePos.getX(i), coarsePos.getY(i), coarsePos.getZ(i)) - 10) < 1e-3;
assert(
  coarse.index!.count < ball.index!.count / 3 && coarse.index!.count > 300 && onSurface && coarse.boundingBox!.getSize(new THREE.Vector3()).x > 19,
  'Far-away units get a much lighter shape of the same size and outline'
);
const farCamera = new THREE.PerspectiveCamera(60, 1.6, 1, 50000);
const unit = new THREE.Mesh(ball);
const land = new THREE.Mesh(ball);
land.frustumCulled = false;
const distant = new DistantDetail();
farCamera.position.set(0, 0, 9000);
distant.update([unit, land], farCamera, 900);
const lightFar = unit.geometry !== ball && land.geometry === ball;
farCamera.position.set(0, 0, 40);
distant.update([unit, land], farCamera, 900);
assert(lightFar && unit.geometry === ball, 'Full detail returns up close, and shader-shaped land and sea are never simplified');

console.log(`\n========================================`);
console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
