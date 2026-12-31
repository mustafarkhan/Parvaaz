import * as THREE from 'three';
import type { CloudBuffers } from '../shaders/GlowPass';
import {
  AerialPerspectiveEffect,
  PrecomputedTexturesGenerator,
  SkyLightProbe,
  SkyMaterial,
  SunDirectionalLight,
} from '@takram/three-atmosphere';
import {
  CLOUD_SHAPE_DETAIL_TEXTURE_SIZE,
  CLOUD_SHAPE_TEXTURE_SIZE,
  CloudsEffect,
  type CloudsEffectChangeEvent,
} from '@takram/three-clouds';
import {
  Ellipsoid,
  Geodetic,
  radians,
  STBN_TEXTURE_DEPTH,
  STBN_TEXTURE_HEIGHT,
  STBN_TEXTURE_WIDTH,
} from '@takram/three-geospatial';
import { BlocId, QualityTier, SeasonId, TheaterConfig, TheaterId, TimeId, WeatherId } from '../types/sim';
import { castTerrainShadows, flyFrom, getRealTerrain, loadRealTerrain, sampleHeights } from './RealTerrain';
import { Forest } from './Forest';
import { baseRunway, carrierRunway, createRunwaySurface, createUsDeckPaint, createWires, RunwayLights } from './Airfields';
import { Runway } from './Runway';
import { BASE_PAD, battleLayout, BattleLayout, isSeaTheater, isWarTheater } from './BattleLayout';
import { BASE_PLAN, BASE_VEHICLES, isSceneryAtEnemyBase } from './BasePlan';
import { createBaseGrounds, createStructure } from './StructureKit';
import { BaseSite } from './BaseSite';
import { daylight, floodlight, land, setDaylight, setLand, sunPosition, TIMES, weatherFor, WeatherProfile } from './Conditions';
import { PLANNED } from './CityPlan';
import { getTowns, loadTowns, Towns } from './Towns';
import { createBolt, layBolt } from './Lightning';
import { drawAfterSky } from '../shaders/GlowPass';
import { BLOCS, shipOf } from '../combat/Blocs';
import { createShipModel } from '../combat/ShipModels';
import type { PictureLevel } from '../PictureQuality';
import { createLandMesh } from './LandMesh';
import { createModelInstance } from './ModelLibrary';
import { MONUMENTS } from '../data/monuments';
import { parkedLivery } from '../aircraft/Livery';
import {
  MAX_BASES,
  MAX_CLEARINGS,
  createEarthwork,
  createPbrTerrainMaterial,
  guardCloudShader,
  keepCloudsOffNearObjects,
  createPbrWaterMaterial,
  TerrainUniforms,
} from '../shaders/SimShaders';

/** How far the land is drawn to each side while the camera is low. */
export const LAND_REACH_M = 54000;

/** Where flat ground seen from this height lines up with the horizon of the round Earth. */
export function horizonReachM(heightM: number): number {
  return Math.sqrt(Math.max(0, heightM) * 6371000 * 0.5) * 1.03;
}

/** A round sheet of water one metre in radius, with more corners near the middle. */
function seaDisc(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(2, 2, 40, 40);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)].map((v) => Math.sign(v) * Math.abs(v) ** 2);
    const k = 1 / Math.max(1, Math.hypot(x, z));
    p.setXYZ(i, x * k, 0, z * k);
  }
  return g;
}

export const THEATERS: Record<TheaterId, TheaterConfig> = {
  alpine: {
    id: 'alpine',
    name: 'ALPINE VIPER // SWISS HIGH ALPS',
    subtitle: 'Jungfrau, Eiger & the Aletsch Glacier from measured elevation',
    tag: 'BVR + CANYON MASKING',
    description:
      'High-relief eroded Alpine crests, deep radar-masking river gorge, SAM defense battery, and multi-layer volumetric cumulus clouds.',
    latitudeDeg: 46.58,
    longitudeDeg: 8.0,
    worldSizeM: 64000,
    waterLevelM: 220,
    cloudAltitudeM: 3700,
    cloudCoverage: 0.42,
    fogDensity: 0.000028,
    sunElevationDeg: 24,
    sunAzimuthDeg: 132,
    skyZenith: [0.06, 0.21, 0.52],
    skyHorizon: [0.54, 0.72, 0.90],
    hazeColor: [0.62, 0.76, 0.90],
    spawnPos: [0, 3300, 4600],
    spawnHeadingDeg: 0,
    spawnSpeedMps: 260,
  },
  canyon: {
    id: 'canyon',
    name: 'ZION RED ROCK // MACH CANYON',
    subtitle: 'Zion canyon country: Navajo sandstone trenches & SAM range',
    tag: 'SEAD & LOW-LEVEL MACH',
    description:
      'Carved desert gorges and terraced sandstone mesas built for terrain-masked SEAD strikes against SA-10 radars and WVR merge dogfights.',
    latitudeDeg: 37.25,
    longitudeDeg: -112.97,
    worldSizeM: 64000,
    waterLevelM: 95,
    cloudAltitudeM: 3100,
    cloudCoverage: 0.28,
    fogDensity: 0.000025,
    sunElevationDeg: 15,
    sunAzimuthDeg: 242,
    skyZenith: [0.11, 0.27, 0.55],
    skyHorizon: [0.85, 0.64, 0.45],
    hazeColor: [0.82, 0.65, 0.50],
    spawnPos: [0, 1900, 5200],
    spawnHeadingDeg: 0,
    spawnSpeedMps: 275,
  },
  pacific: {
    id: 'pacific',
    name: 'MARIANA STRIKE // CARRIER GROUP',
    subtitle: 'Saipan, Tinian & CVN-78 Carrier Battle Group',
    tag: 'MARITIME FLEET DEF',
    description:
      'PBR Gerstner ocean swells, volcanic island chain with hostile coastal SAM battery, and friendly CVN-78 Carrier Strike Group.',
    latitudeDeg: 15.15,
    longitudeDeg: 145.816,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 1750,
    cloudCoverage: 0.48,
    fogDensity: 0.000022,
    sunElevationDeg: 29,
    sunAzimuthDeg: 112,
    skyZenith: [0.05, 0.25, 0.60],
    skyHorizon: [0.52, 0.77, 0.92],
    hazeColor: [0.58, 0.79, 0.92],
    spawnPos: [600, 1180, 5800],
    spawnHeadingDeg: 350,
    spawnSpeedMps: 250,
  },
  poonch: {
    id: 'poonch',
    name: 'LINE OF CONTROL // PIR PANJAL',
    subtitle: 'Rajouri, Poonch and Rawalakot from measured elevation',
    tag: 'MOUNTAIN WAR',
    description: 'Steep valleys either side of the Line of Control, with the Pir Panjal range above them.',
    latitudeDeg: 33.62,
    longitudeDeg: 74.05,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 4600,
    cloudCoverage: 0.4,
    fogDensity: 2.8e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.07, 0.23, 0.54],
    skyHorizon: [0.60, 0.72, 0.86],
    hazeColor: [0.66, 0.75, 0.86],
    spawnPos: [0, 3600, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  sialkot: {
    id: 'sialkot',
    name: 'SIALKOT PLAIN // CHENAB AND TAWI',
    subtitle: 'Jammu and Sialkot, the great tank country of 1965 and 1971',
    tag: 'ARMOUR COUNTRY',
    description: 'Flat farmland, canals and villages between two rivers, with the first hills to the north.',
    latitudeDeg: 32.612,
    longitudeDeg: 74.6,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 2300,
    cloudCoverage: 0.36,
    fogDensity: 3.2e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.09, 0.25, 0.54],
    skyHorizon: [0.70, 0.74, 0.78],
    hazeColor: [0.74, 0.76, 0.76],
    spawnPos: [0, 1700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  jhelum: {
    id: 'jhelum',
    name: 'JHELUM // MANGLA AND THE LINE OF CONTROL',
    subtitle: 'Mangla lake, Mirpur, Bhimber and Naushera from measured elevation',
    tag: 'RIVER AND FOOTHILLS',
    description: 'A great reservoir in the west, the Jhelum winding out of it, and long ridges that rise towards the Line of Control.',
    latitudeDeg: 33.02,
    longitudeDeg: 73.97,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 3000,
    cloudCoverage: 0.36,
    fogDensity: 3.2e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.09, 0.25, 0.54],
    skyHorizon: [0.70, 0.74, 0.78],
    hazeColor: [0.74, 0.76, 0.76],
    spawnPos: [0, 1700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  sutlej: {
    id: 'sutlej',
    name: 'SUTLEJ // BAHAWALNAGAR AND SRI GANGANAGAR',
    subtitle: 'Canal country between the Sutlej and the desert',
    tag: 'CANAL AND DESERT EDGE',
    description: 'Green fields on one side of the border, sandy fields and canals on the other, and no hill anywhere to hide behind.',
    latitudeDeg: 29.93,
    longitudeDeg: 73.58,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 2500,
    cloudCoverage: 0.36,
    fogDensity: 3.2e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.09, 0.25, 0.54],
    skyHorizon: [0.70, 0.74, 0.78],
    hazeColor: [0.74, 0.76, 0.76],
    spawnPos: [0, 1700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  thar: {
    id: 'thar',
    name: 'THAR DESERT // LONGEWALA',
    subtitle: 'Sand ridges around Longewala, on the Rajasthan and Sindh border',
    tag: 'DESERT WAR',
    description: 'Long dunes, few roads and nowhere to hide. Every column shows for miles.',
    latitudeDeg: 27.45,
    longitudeDeg: 70.17,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 3300,
    cloudCoverage: 0.14,
    fogDensity: 2.6e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.11, 0.27, 0.55],
    skyHorizon: [0.86, 0.72, 0.52],
    hazeColor: [0.84, 0.72, 0.55],
    spawnPos: [0, 1700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  sircreek: {
    id: 'sircreek',
    name: 'ARABIAN SEA // SIR CREEK',
    subtitle: 'The Indus delta, Sir Creek and the coast of Kutch',
    tag: 'SEA, COAST AND CREEKS',
    description: 'Mudflats and tidal creeks open into the Arabian Sea, with the fleets off shore.',
    latitudeDeg: 23.52,
    longitudeDeg: 68.32,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 1900,
    cloudCoverage: 0.4,
    fogDensity: 2.6e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.06, 0.25, 0.58],
    skyHorizon: [0.62, 0.77, 0.88],
    hazeColor: [0.66, 0.78, 0.88],
    spawnPos: [600, 1400, 5800],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  kashmir: {
    id: 'kashmir',
    name: 'KASHMIR VALLEY // SRINAGAR AND THE LINE OF CONTROL',
    subtitle: 'Srinagar, Baramulla, Gulmarg and Haveli from measured elevation',
    tag: 'MOUNTAIN VALLEY',
    description: 'Rice fields and orchards on the valley floor, walled in by the Pir Panjal, with the Line of Control behind its western ridge.',
    latitudeDeg: 33.98,
    longitudeDeg: 74.535,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 4900,
    cloudCoverage: 0.38,
    fogDensity: 2.8e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.07, 0.23, 0.54],
    skyHorizon: [0.60, 0.72, 0.86],
    hazeColor: [0.66, 0.75, 0.86],
    spawnPos: [0, 3900, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  kargil: {
    id: 'kargil',
    name: 'KARGIL HEIGHTS // DRASS AND TIGER HILL',
    subtitle: 'Kargil, Drass, Tololing and Tiger Hill from measured elevation',
    tag: 'HIGH-ALTITUDE WAR',
    description: 'Bare rock peaks more than five thousand metres high look down on the road from Srinagar to Leh.',
    latitudeDeg: 34.56,
    longitudeDeg: 75.95,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 4700,
    cloudCoverage: 0.26,
    fogDensity: 2.2e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.05, 0.19, 0.50],
    skyHorizon: [0.58, 0.72, 0.88],
    hazeColor: [0.64, 0.76, 0.90],
    spawnPos: [0, 4200, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  lahore: {
    id: 'lahore',
    name: 'LAHORE FRONT // LAHORE AND AMRITSAR',
    subtitle: 'Two great cities 50 km apart, with the Ravi, the canals and the border between them',
    tag: 'CITY AND CANALS',
    description: 'Flat fields, canals and villages between Lahore and Amritsar. Both cities have their airfield within minutes of the border.',
    latitudeDeg: 31.6,
    longitudeDeg: 74.6,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 2300,
    cloudCoverage: 0.34,
    fogDensity: 3.4e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.09, 0.25, 0.54],
    skyHorizon: [0.70, 0.74, 0.78],
    hazeColor: [0.74, 0.76, 0.76],
    spawnPos: [0, 1700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  islamabad: {
    id: 'islamabad',
    name: 'ISLAMABAD // MARGALLA HILLS',
    subtitle: 'Islamabad, Rawalpindi, the Margalla Hills and the road to Murree',
    tag: 'CAPITAL DEFENCE',
    description: 'The capital lies on its grid of streets at the foot of the Margalla Hills, with Rawalpindi and Nur Khan air base beside it.',
    latitudeDeg: 33.68,
    longitudeDeg: 73.18,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 3400,
    cloudCoverage: 0.38,
    fogDensity: 2.9e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.08, 0.24, 0.54],
    skyHorizon: [0.64, 0.73, 0.83],
    hazeColor: [0.69, 0.75, 0.82],
    spawnPos: [0, 2700, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  delhi: {
    id: 'delhi',
    name: 'DELHI // THE YAMUNA PLAIN',
    subtitle: 'New Delhi, Hindon air base, the Yamuna and Gurugram',
    tag: 'CAPITAL DEFENCE',
    description: 'One of the largest cities on Earth on a flat plain, with an air base on either side of the river.',
    latitudeDeg: 28.62,
    longitudeDeg: 77.15,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 2400,
    cloudCoverage: 0.3,
    fogDensity: 4.0e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.10, 0.25, 0.52],
    skyHorizon: [0.73, 0.73, 0.73],
    hazeColor: [0.76, 0.75, 0.72],
    spawnPos: [0, 1800, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  mumbai: {
    id: 'mumbai',
    name: 'MUMBAI // THE WESTERN FLEET',
    subtitle: 'Mumbai, its naval dockyard, the great harbour and the Arabian Sea',
    tag: 'FLEET AND HARBOUR',
    description: 'A city on a peninsula between the open sea and the harbour, home of the Indian Navy\'s Western Fleet.',
    latitudeDeg: 18.95,
    longitudeDeg: 72.8,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 1900,
    cloudCoverage: 0.42,
    fogDensity: 2.6e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.06, 0.25, 0.58],
    skyHorizon: [0.62, 0.77, 0.88],
    hazeColor: [0.66, 0.78, 0.88],
    spawnPos: [0, 1400, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
  karachi: {
    id: 'karachi',
    name: 'KARACHI // THE PAKISTAN FLEET',
    subtitle: 'Karachi, its naval dockyard, Masroor and Faisal air bases and the creeks',
    tag: 'FLEET AND HARBOUR',
    description: 'Pakistan\'s largest city and home port of its navy, between dry hills, mangrove creeks and the Arabian Sea.',
    latitudeDeg: 24.8,
    longitudeDeg: 67.1,
    worldSizeM: 64000,
    waterLevelM: 120,
    cloudAltitudeM: 2000,
    cloudCoverage: 0.28,
    fogDensity: 2.6e-05,
    sunElevationDeg: 26,
    sunAzimuthDeg: 140,
    skyZenith: [0.08, 0.26, 0.57],
    skyHorizon: [0.70, 0.76, 0.82],
    hazeColor: [0.72, 0.76, 0.80],
    spawnPos: [0, 1500, 4600],
    spawnHeadingDeg: 315,
    spawnSpeedMps: 260,
  },
};

/** Which set of ground, houses and sea a theatre is drawn with: 0 mountain, 1 desert, 2 warm coast and plain. */
const BIOME: Record<TheaterId, 0 | 1 | 2> = { alpine: 0, canyon: 1, pacific: 2, poonch: 0, sialkot: 2, jhelum: 2, sutlej: 2, thar: 1, sircreek: 2, kashmir: 0, kargil: 0, lahore: 2, islamabad: 2, delhi: 2, mumbai: 2, karachi: 1 };
/** Theatres whose photo has its lakes painted blue by `lakes` in tools/bake/bake_south_asia.py. */
const LAKES: TheaterId[] = ['jhelum', 'islamabad', 'kashmir'];
/** Ground that needs its own drawing: 1 the dunes of the Thar, 2 the mudflats of Sir Creek, 3 a great city. */
const GROUND: Partial<Record<TheaterId, 1 | 2 | 3>> = { thar: 1, sircreek: 2, lahore: 3, islamabad: 3, delhi: 3, mumbai: 3, karachi: 3 };

// CPU Height Matcher (Identical to GLSL quintic noised + Swiss ridgedMacro)
function hash12(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noised2D(x: number, z: number): [number, number, number] {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1);
  const duz = 30 * fz * fz * (fz * (fz - 2) + 1);

  const a = hash12(ix, iz);
  const b = hash12(ix + 1, iz);
  const c = hash12(ix, iz + 1);
  const d = hash12(ix + 1, iz + 1);

  const k0 = a;
  const k1 = b - a;
  const k2 = c - a;
  const k4 = a - b - c + d;

  return [
    k0 + k1 * ux + k2 * uz + k4 * ux * uz,
    dux * (k1 + k4 * uz),
    duz * (k2 + k4 * ux),
  ];
}

function ridgedMacroCpu(px: number, pz: number, octaves: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1.0;
  let dx = 0;
  let dz = 0;

  for (let i = 0; i < octaves; i++) {
    const [val, gx, gz] = noised2D(px * freq, pz * freq);
    dx += gx * amp;
    dz += gz * amp;
    const ridge = 1.0 - Math.abs(val * 2.0 - 1.0);
    const erosion = 1.0 / (1.0 + (dx * dx + dz * dz) * 0.88);
    sum += ridge * ridge * amp * erosion;

    const rx = 0.8 * px - 0.6 * pz;
    const rz = 0.6 * px + 0.8 * pz;
    px = rx;
    pz = rz;
    freq *= 2.06;
    amp *= 0.49;
  }
  return sum;
}

export function sampleTheaterTerrainHeight(theaterId: TheaterId, x: number, z: number): number {
  const real = getRealTerrain(theaterId);
  if (real) return sampleHeights(real.heights, x, z);
  const biome = BIOME[theaterId];
  if (biome === 0) {
    const s = 0.00018;
    const ridge = ridgedMacroCpu(x * s + 3.1, z * s - 1.7, 5);
    const gorgeCenter = Math.sin(z * 0.00024) * 2100 + Math.cos(z * 0.00009) * 1400;
    const gorgeCut = THREE.MathUtils.smoothstep(Math.abs(x - gorgeCenter), 320, 2900);
    return 185 + ridge * 2850 * (0.13 + 0.87 * gorgeCut);
  }

  if (biome === 1) {
    const s = 0.00022;
    const raw = ridgedMacroCpu(x * s - 4.4, z * s + 2.3, 5);
    const riverX = Math.sin(z * 0.00032) * 1650 + Math.sin(z * 0.00011) * 1200;
    const canyonMask = THREE.MathUtils.smoothstep(Math.abs(x - riverX), 260, 1650);
    const steps = raw * 6.0;
    const fract = steps - Math.floor(steps);
    const terrace = (Math.floor(steps) + THREE.MathUtils.smoothstep(fract, 0.35, 0.85)) / 6.0;
    const plateau = raw * 0.45 + terrace * 0.55;
    return 80 + plateau * 1620 * canyonMask;
  }

  const s = 0.00019;
  const r1 = Math.hypot(x + 2800, z + 3500);
  const r2 = Math.hypot(x - 4500, z - 1800);
  const r3 = Math.hypot(x - 1200, z + 7800);
  const islandMask = Math.max(
    0,
    1.0 - r1 / 5200,
    (1.0 - r2 / 4100) * 0.85,
    (1.0 - r3 / 3600) * 0.75
  );
  const ridge = ridgedMacroCpu(x * s + 7.2, z * s + 5.1, 5);
  return 40 + Math.pow(islandMask, 1.35) * (340 + ridge * 1480);
}

function configureTiled3D(tex: THREE.Data3DTexture, filter: THREE.MagnificationTextureFilter): THREE.Data3DTexture {
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = filter;
  tex.magFilter = filter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Spatiotemporal jitter volume for ray marching. The shaders address it with fixed 128x128x64
 * dimensions, so any other size shows up on screen as blocky, crawling dither.
 * Each slice offsets one blue-noise rank map by the golden ratio, which keeps samples evenly spread over time.
 */
export function createStbnTexture(blueNoise: Uint8Array): THREE.Data3DTexture {
  const sliceSize = STBN_TEXTURE_WIDTH * STBN_TEXTURE_HEIGHT;
  if (blueNoise.length !== sliceSize) {
    throw new Error(`Blue noise must hold ${sliceSize} bytes, got ${blueNoise.length}`);
  }
  const data = new Uint8Array(sliceSize * STBN_TEXTURE_DEPTH);
  for (let z = 0; z < STBN_TEXTURE_DEPTH; z++) {
    const offset = ((z * 0.61803398875) % 1) * 256;
    for (let i = 0; i < sliceSize; i++) data[z * sliceSize + i] = (blueNoise[i] + offset) & 255;
  }
  return configureTiled3D(
    new THREE.Data3DTexture(data, STBN_TEXTURE_WIDTH, STBN_TEXTURE_HEIGHT, STBN_TEXTURE_DEPTH),
    THREE.NearestFilter
  );
}

async function fetchBytes(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const GROUND_LAYERS = 7;

function makeGroundArray(size: number, data: Uint8Array<ArrayBuffer>): THREE.DataArrayTexture {
  const tex = new THREE.DataArrayTexture(data, size, size, GROUND_LAYERS);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipMapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Turns a vertical strip of square tiles into a texture array. */
async function loadGroundArray(url: string): Promise<THREE.DataArrayTexture> {
  const img = await new THREE.ImageLoader().loadAsync(url);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, img.width, img.height).data;
  return makeGroundArray(img.width, new Uint8Array(pixels.buffer));
}

// The sky probe already lights surfaces from all sides. The reflected sky adds only the mirror part,
// otherwise shade would be lit twice and everything would look flat.
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  ''
);

const RAIN = new THREE.Color(0.6, 0.6, 0.58);
const DUST = new THREE.Color(1.42, 0.92, 0.52);
const MORNING_MIST = new THREE.Color(1.25, 1.02, 0.95);

export class TheaterWorld {
  public currentTheater: TheaterConfig = THEATERS.alpine;
  public readonly group = new THREE.Group();
  public sunDirection = new THREE.Vector3(0.4, 0.42, -0.75).normalize();
  public sunElevationDeg = 24;
  public cloudCoverage = 0.42;
  public time: TimeId = 'day';
  public weather: WeatherId = 'fair';
  public season: SeasonId = 'summer';
  /** Whose ships lie at anchor off the home coast. */
  public side: BlocId = 'nato';
  public enemy: BlocId = 'russia';
  /** Where both sides' bases and the enemy's critical targets are. */
  public layout!: BattleLayout;
  /** Called with the distance in metres when lightning strikes. */
  public onLightning?: (distanceM: number) => void;
  private readonly sky = {
    uDaylight: daylight as THREE.Uniform<THREE.Color>,
    uNight: new THREE.Uniform(0),
    uFlash: new THREE.Uniform(0),
    uStorm: new THREE.Uniform(0),
    uSpace: new THREE.Uniform(0),
    uFogColor: new THREE.Uniform(new THREE.Color()),
    uFog: new THREE.Uniform(new THREE.Vector3(0, 400, 0)),
  };
  /** Share of the stars that show although it is day, for a camera above the air. */
  public set starsInSpace(v: number) {
    this.sky.uSpace.value = v;
  }
  public readonly bolt: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly nightScratch = new THREE.Vector3();
  private nextStrikeSec = 6;
  private lastUpdateSec = 0;

  // Takram Geospatial Bruneton Atmosphere & Volumetric Cloud Effects
  public readonly sunLight: SunDirectionalLight;
  public readonly skyLight: SkyLightProbe;
  public readonly aerialPerspective: AerialPerspectiveEffect;
  public readonly cloudsEffect: CloudsEffect;
  public readonly worldToECEFMatrix = new THREE.Matrix4();
  public readonly sunDirectionECEF = new THREE.Vector3();

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer | null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private envSkyMat: SkyMaterial;

  public readonly terrainUniforms: TerrainUniforms;
  private readonly uWaterTime = { value: 0 };
  private readonly forest: Forest;
  public readonly towns: Towns;
  private terrainMesh: THREE.Group;
  private waterMesh: THREE.Mesh;
  private landmarksGroup = new THREE.Group();
  /** Everywhere the player can land. The first is home. */
  public runways: Runway[] = [];
  private runwayLights: RunwayLights[] = [];
  /** Turning radar aerials of the scenery. */
  private dishes: THREE.Object3D[] = [];

  /** The finished cloud picture and how far away the clouds in it are. */
  public cloudBuffers(): CloudBuffers {
    const march = this.cloudsEffect.cloudsPass as unknown as { currentRenderTarget?: { depthVelocity?: THREE.Texture } };
    const distance = march.currentRenderTarget?.depthVelocity ?? null;
    return { colour: distance ? (this.cloudsEffect.atmosphereOverlay?.map ?? null) : null, distance };
  }

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer | null = null
  ) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;

    // 1. Takram Bruneton SunDirectionalLight + SkyLightProbe
    this.sunLight = new SunDirectionalLight({ distance: 160 });
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 320;
    const sb = 32;
    this.sunLight.shadow.camera.left = -sb;
    this.sunLight.shadow.camera.right = sb;
    this.sunLight.shadow.camera.top = sb;
    this.sunLight.shadow.camera.bottom = -sb;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;

    this.skyLight = new SkyLightProbe();
    scene.add(this.sunLight, this.sunLight.target, this.skyLight);

    // 2. Takram AerialPerspectiveEffect (renders physical Bruneton sky + solar disc + Rayleigh/Mie terrain scatter!)
    this.aerialPerspective = new AerialPerspectiveEffect(camera, {
      sky: true,
      sun: true,
      moon: false,
    });
    const aerial = this.aerialPerspective as unknown as { getFragmentShader(): string; setFragmentShader(s: string): void };
    aerial.setFragmentShader(keepCloudsOffNearObjects(aerial.getFragmentShader()));
    for (const [name, uniform] of Object.entries(this.sky)) this.aerialPerspective.uniforms.set(name, uniform as THREE.Uniform);

    this.bolt = createBolt();
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    drawAfterSky(this.bolt, 20);
    this.group.add(this.bolt);

    // 3. Takram Volumetric CloudsEffect (default 'medium' temporal-upscaled = 60-95+ FPS on MacBooks!)
    this.cloudsEffect = new CloudsEffect(camera);
    this.cloudsEffect.qualityPreset = 'medium';
    this.cloudsEffect.resolutionScale = 0.66;
    this.cloudsEffect.coverage = this.cloudCoverage;
    this.cloudsEffect.lightShafts = false;
    const { currentMaterial, resolveMaterial } = this.cloudsEffect.cloudsPass;
    currentMaterial.fragmentShader = guardCloudShader(currentMaterial.fragmentShader, 'march');
    resolveMaterial.fragmentShader = guardCloudShader(resolveMaterial.fragmentShader, 'resolve');
    this.cloudsEffect.localWeatherVelocity.set(0.00035, 0.00018);

    if (typeof window !== 'undefined') void this.loadCloudAssets();

    this.cloudsEffect.events.addEventListener('change', (event: CloudsEffectChangeEvent) => {
      switch (event.property) {
        case 'atmosphereOverlay':
          this.aerialPerspective.overlay = this.cloudsEffect.atmosphereOverlay;
          break;
        case 'atmosphereShadow':
          this.aerialPerspective.shadow = this.cloudsEffect.atmosphereShadow;
          break;
        case 'atmosphereShadowLength':
          this.aerialPerspective.shadowLength = this.cloudsEffect.atmosphereShadowLength;
          break;
      }
    });

    this.envSkyMat = new SkyMaterial();

    // Generate Precomputed Bruneton Atmospheric Scattering LUTs on WebGL2 GPU!
    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileCubemapShader();

      const lutGen = new PrecomputedTexturesGenerator(renderer);
      // Bind pre-allocated render-target textures synchronously before Frame 1 (per Takram Atmosphere-Vanilla)
      const { textures } = lutGen;
      Object.assign(this.aerialPerspective, textures);
      Object.assign(this.cloudsEffect, textures);
      Object.assign(this.envSkyMat, textures);
      this.sunLight.transmittanceTexture = textures.transmittanceTexture;
      this.skyLight.irradianceTexture = textures.irradianceTexture;

      lutGen
        .update()
        .then(() => {
          Object.assign(this.aerialPerspective, lutGen.textures);
          Object.assign(this.cloudsEffect, lutGen.textures);
          this.sunLight.transmittanceTexture = lutGen.textures.transmittanceTexture;
          this.skyLight.irradianceTexture = lutGen.textures.irradianceTexture;
          this.bakeHdrBrunetonEnvironment();
        })
        .catch((err) => console.error('Bruneton LUT error:', err));
    }

    // 4. Seamless Radial-Warped Hardware-Texture-Mapped PBR GPU Terrain (220x220 = 96,800 tris, 60-120 FPS!)
    this.terrainUniforms = {
      uCenterXZ: { value: new THREE.Vector2(0, 0) },
      uReach: { value: new THREE.Vector2(LAND_REACH_M, LAND_REACH_M * Math.SQRT2) },
      uBiome: { value: 0 },
      uGround: { value: 0 },
      uLakes: { value: 0 },
      uSeaBiome: { value: 0 },
      uWaterLevel: { value: this.currentTheater.waterLevelM },
      uSunDir: { value: this.sunDirection.clone() },
      uViewMatrix: { value: camera.matrixWorldInverse.clone() },
      uReal: { value: false },
      tHeight: { value: null },
      tLand: { value: null },
      tLandNormal: { value: null },
      uClear: { value: Array.from({ length: MAX_CLEARINGS }, () => new THREE.Vector3()) },
      uClearBase: { value: Array.from({ length: MAX_BASES }, () => new THREE.Vector4()) },
      uClearDir: { value: Array.from({ length: MAX_BASES }, () => new THREE.Vector2(1, 0)) },
      tGround: { value: makeGroundArray(1, new Uint8Array(4 * GROUND_LAYERS).fill(128)) },
      tGroundRelief: { value: makeGroundArray(1, new Uint8Array(4 * GROUND_LAYERS).fill(128)) },
    };

    this.towns = new Towns(this.terrainUniforms);
    Object.assign(this.terrainUniforms, this.towns.roads);
    const terrainMat = createPbrTerrainMaterial(this.terrainUniforms);
    if (typeof window !== 'undefined') {
      const tLoader = new THREE.TextureLoader();
      const loadTiled = (url: string, srgb: boolean, slot: 'tRock' | 'tForest' | 'tSand' | 'tNormal') => {
        tLoader.load(url, (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = 4;
          if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          this.terrainUniforms[slot]!.value = tex;
        });
      };
      void loadGroundArray('/ground/detail.jpg').then((t) => (this.terrainUniforms.tGround.value = t));
      void loadGroundArray('/ground/relief.jpg').then((t) => (this.terrainUniforms.tGroundRelief.value = t));
      loadTiled('/textures/terrain_rock.png', true, 'tRock');
      loadTiled('/textures/terrain_forest.png', true, 'tForest');
      loadTiled('/textures/terrain_sandstone.png', true, 'tSand');
      loadTiled('/textures/terrain_normal.png', false, 'tNormal');
    }

    this.terrainMesh = createLandMesh(terrainMat, this.terrainUniforms.uCenterXZ, LAND_REACH_M, 560);
    this.group.add(this.terrainMesh);

    this.forest = new Forest(this.terrainUniforms);
    this.group.add(this.towns.mesh);
    this.group.add(this.forest.mesh);

    // 5. PBR Gerstner Ocean / Glacial Lake Surface
    const waterMat = createPbrWaterMaterial(this.uWaterTime, this.terrainUniforms);
    const waterGeo = seaDisc();
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.frustumCulled = false;
    this.group.add(this.waterMesh);

    this.group.add(this.landmarksGroup);
    // In the browser the first mission does this, once its ground has arrived.
    if (typeof window === 'undefined') this.applyTheater('alpine');
    scene.add(this.group);
  }

  /** Loads the authored cloud volumes that ship with @takram/three-clouds (MIT), served from public/clouds. */
  private async loadCloudAssets(): Promise<void> {
    try {
      const loader = new THREE.TextureLoader();
      const [shape, detail, blueNoise, weather, turbulence] = await Promise.all([
        fetchBytes('/clouds/shape.bin'),
        fetchBytes('/clouds/shape_detail.bin'),
        fetchBytes('/clouds/blue_noise_128.bin'),
        loader.loadAsync('/clouds/local_weather.png'),
        loader.loadAsync('/clouds/turbulence.png'),
      ]);
      for (const tex of [weather, turbulence]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.NoColorSpace;
        tex.needsUpdate = true;
      }
      const cube = (data: Uint8Array<ArrayBuffer>, n: number) =>
        configureTiled3D(new THREE.Data3DTexture(data, n, n, n), THREE.LinearFilter);

      const stbn = createStbnTexture(blueNoise);
      this.aerialPerspective.stbnTexture = stbn;
      this.cloudsEffect.stbnTexture = stbn;
      this.cloudsEffect.localWeatherTexture = weather;
      this.cloudsEffect.turbulenceTexture = turbulence;
      this.cloudsEffect.shapeDetailTexture = cube(detail, CLOUD_SHAPE_DETAIL_TEXTURE_SIZE);
      this.cloudsEffect.shapeTexture = cube(shape, CLOUD_SHAPE_TEXTURE_SIZE);
    } catch (err) {
      console.error('Cloud assets failed to load; flying with a clear sky.', err);
    }
  }

  public sampleHeight = (x: number, z: number): number => {
    return sampleTheaterTerrainHeight(this.currentTheater.id, x, z);
  };

  /** Resolves true when measured terrain arrived that was not there before, so the sortie should be set up again. */
  /** Is the measured ground of this place here already? */
  public hasGround(id: TheaterId): boolean {
    flyFrom(this.side);
    return typeof window === 'undefined' || getRealTerrain(id) !== undefined;
  }

  public async prepareTheater(id: TheaterId): Promise<boolean> {
    flyFrom(this.side);
    if (typeof window === 'undefined' || getRealTerrain(id)) return false;
    try {
      // Without its towns the land is still worth flying over.
      await Promise.all([loadRealTerrain(id, THEATERS[id].waterLevelM), loadTowns(id).catch((err) => console.error('Towns failed to load.', err))]);
      return true;
    } catch (err) {
      console.error('Measured terrain failed to load; using the generated landscape.', err);
      return false;
    }
  }

  private updateGeospatialFrameAndSun(): void {
    const cfg = this.currentTheater;

    // Anchor WGS84 ellipsoid right below local (0, 0, 0) sea-level origin!
    // Map Three.js (X = East, Y = Up, Z = South = -North) into WGS84 ECEF (right-handed, det=+1)
    const geodetic = new Geodetic(radians(cfg.longitudeDeg), radians(cfg.latitudeDeg), 0);
    const ecefOrigin = geodetic.toECEF(new THREE.Vector3());
    const enu = Ellipsoid.WGS84.getEastNorthUpFrame(ecefOrigin, new THREE.Matrix4());
    const east = new THREE.Vector3();
    const north = new THREE.Vector3();
    const up = new THREE.Vector3();
    enu.extractBasis(east, north, up);
    const south = north.clone().negate();

    this.worldToECEFMatrix.makeBasis(east, up, south);
    this.worldToECEFMatrix.setPosition(ecefOrigin);

    // Local sun direction -> ECEF sun direction
    const el = THREE.MathUtils.degToRad(this.sunElevationDeg);
    const az = THREE.MathUtils.degToRad(sunPosition(cfg.id, cfg.latitudeDeg, this.season, this.time).azimuthDeg);
    this.sunDirection
      .set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az))
      .normalize();

    const rot3 = new THREE.Matrix3().setFromMatrix4(this.worldToECEFMatrix);
    this.sunDirectionECEF.copy(this.sunDirection).applyMatrix3(rot3).normalize();

    this.terrainUniforms.uSunDir.value.copy(this.sunDirection);
    const real = getRealTerrain(cfg.id);
    if (real) castTerrainShadows(real, this.sunDirection);

    // Push matrices & sun directions into all Takram Bruneton passes
    this.aerialPerspective.worldToECEFMatrix.copy(this.worldToECEFMatrix);
    this.aerialPerspective.sunDirection.copy(this.sunDirectionECEF);

    this.cloudsEffect.worldToECEFMatrix.copy(this.worldToECEFMatrix);
    this.cloudsEffect.sunDirection.copy(this.sunDirectionECEF);

    this.sunLight.worldToECEFMatrix.copy(this.worldToECEFMatrix);
    this.sunLight.sunDirection.copy(this.sunDirectionECEF);

    this.skyLight.worldToECEFMatrix.copy(this.worldToECEFMatrix);
    this.skyLight.sunDirection.copy(this.sunDirectionECEF);
  }

  private bakeHdrBrunetonEnvironment(): void {
    if (!this.pmremGenerator || !this.renderer) return;
    // Build a clean physical gradient sky dome matching current sun elevation for metallic PBR reflections
    const sunY = THREE.MathUtils.clamp(this.sunDirection.y, 0.02, 1.0);
    const golden = Math.pow(1.0 - sunY, 3.0);
    const zenith = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.06, 0.14, golden),
      THREE.MathUtils.lerp(0.22, 0.14, golden),
      THREE.MathUtils.lerp(0.56, 0.34, golden)
    );
    const horizon = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.58, 1.25, golden),
      THREE.MathUtils.lerp(0.74, 0.62, golden),
      THREE.MathUtils.lerp(0.92, 0.32, golden)
    );

    const envScene = new THREE.Scene();
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: zenith },
        uHorizon: { value: horizon },
        uSun: { value: this.sunDirection.clone() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSun;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = pow(1.0 - clamp(abs(d.y), 0.0, 1.0), 2.5);
          vec3 groundBounce = mix(vec3(0.18, 0.22, 0.26), uHorizon * 0.45, 0.5);
          vec3 col = mix(d.y >= 0.0 ? uZenith * 1.45 : groundBounce, uHorizon, h);
          // Broken cloud, so paint and water reflect something with shape.
          if (d.y > 0.02) {
            vec2 q = d.xz / (d.y + 0.12) * 1.7;
            float n = 0.0, amp = 0.5;
            for (int i = 0; i < 5; i++) { n += amp * noise(q); q = q * 2.1 + 3.7; amp *= 0.5; }
            float cloud = smoothstep(0.46, 0.68, n) * smoothstep(0.02, 0.2, d.y);
            col = mix(col, uHorizon * (1.5 - 0.7 * smoothstep(0.6, 0.85, n)), cloud * 0.8);
          }
          float sc = max(dot(d, normalize(uSun)), 0.0);
          col += vec3(1.4, 1.1, 0.8) * pow(sc, 28.0) * 0.75;
          // Same brightness as the real sky, which is shown at exposure 10.
          gl_FragColor = vec4(col * 0.062, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 32), domeMat);
    envScene.add(dome);

    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.currentEnvRT = this.pmremGenerator.fromScene(envScene, 0.01);
    this.scene.environment = this.currentEnvRT.texture;

    dome.geometry.dispose();
    domeMat.dispose();
  }

  /** Inside a cockpit the shadows only have to cover a few metres, which makes them crisp. */
  public setCockpitShadows(on: boolean): void {
    const cam = this.sunLight.shadow.camera;
    const half = on ? 2.4 : 32;
    if (cam.right === half) return;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.updateProjectionMatrix();
    this.sunLight.shadow.bias = on ? -0.00004 : -0.0008;
    this.sunLight.shadow.normalBias = on ? 0.002 : 0.025;
  }

  public applyQualityTier(tier: QualityTier): void {
    if (tier === 'fast') {
      this.cloudsEffect.qualityPreset = 'low';
      this.cloudsEffect.resolutionScale = 0.5;
      this.cloudsEffect.lightShafts = false;
      this.sunLight.castShadow = false;
    } else if (tier === 'balanced') {
      this.cloudsEffect.qualityPreset = 'medium';
      this.cloudsEffect.resolutionScale = 0.66;
      this.cloudsEffect.lightShafts = false;
      this.sunLight.castShadow = true;
    } else {
      this.cloudsEffect.qualityPreset = 'high';
      this.cloudsEffect.resolutionScale = 1;
      this.cloudsEffect.lightShafts = true;
      this.sunLight.castShadow = true;
    }
    this.cloudScale = this.cloudsEffect.resolutionScale;
    this.cloudSteps = this.cloudsEffect.clouds.maxIterationCount;
    this.cloudSunSteps = this.cloudsEffect.clouds.maxIterationCountToSun;
  }
  private cloudScale = 0.66;
  private cloudSteps = 500;
  private cloudSunSteps = 2;

  /** Cheaper or finer clouds within the chosen quality. Only plain numbers change, so nothing has to be compiled again. */
  public applyCloudLevel(level: PictureLevel): void {
    const c = this.cloudsEffect;
    c.resolutionScale = this.cloudScale * level.clouds;
    c.clouds.maxIterationCount = Math.min(this.cloudSteps, level.cloudSteps);
    c.clouds.maxIterationCountToSun = Math.min(this.cloudSunSteps, level.cloudSunSteps);
  }

  public get weatherProfile(): WeatherProfile {
    return weatherFor(this.weather, this.currentTheater.id, this.season);
  }

  public get isNight(): boolean {
    return Boolean(TIMES[this.time].night);
  }

  public get cloudBaseM(): number {
    return this.currentTheater.cloudAltitudeM - 300 - this.weatherProfile.cloudDropM;
  }

  public setConditions(time: TimeId, weather: WeatherId, season: SeasonId = this.season): void {
    this.season = season;
    this.time = time;
    this.weather = weather;
    this.applyConditions();
  }

  /** Exact sun height and cloud cover for the film tool, until the next change of conditions. */
  public setSky(elevationDeg: number, coverage = this.cloudCoverage): void {
    this.sunElevationDeg = elevationDeg;
    this.cloudCoverage = this.cloudsEffect.coverage = coverage;
    this.updateGeospatialFrameAndSun();
    this.bakeHdrBrunetonEnvironment();
  }

  private applyConditions(): void {
    // Before the first mission there is no place yet for the weather to be in.
    if (!this.layout) return;
    const cfg = this.currentTheater;
    const w = this.weatherProfile;
    this.sunElevationDeg = sunPosition(cfg.id, cfg.latitudeDeg, this.season, this.time).elevationDeg;
    setLand(cfg.id, this.season, w);
    land.uLamps.value = this.isNight ? 1 : this.sunElevationDeg < 7 ? 1.3 : w.sun < 0.25 ? 0.7 : 0;
    setDaylight(this.isNight);
    this.sky.uNight.value = this.isNight ? 1 : 0;

    this.cloudCoverage = w.coverage ?? cfg.cloudCoverage;
    this.cloudsEffect.coverage = this.cloudCoverage;
    this.cloudsEffect.cloudLayers[0].altitude = this.cloudBaseM;
    this.cloudsEffect.cloudLayers[1].altitude = cfg.cloudAltitudeM + 900 - w.cloudDropM;

    // Light from the blue sky and off the ground fills the undersides of the clouds; under a storm they stay dark.
    const heavy = w.lightning || (w.rain ?? 0) > 0.5;
    this.cloudsEffect.skyLightScale = heavy ? 0.6 : 1.7;
    this.cloudsEffect.groundBounceScale = heavy ? 1 : this.season === 'winter' && BIOME[cfg.id] === 0 ? 6 : 4.5;

    // Mist is lit by the whole sky: grey by day, warmer and darker with a low sun, blue under the moon.
    const high = THREE.MathUtils.smoothstep(this.sunElevationDeg, 1, 22);
    this.sky.uFogColor.value
      .setRGB(THREE.MathUtils.lerp(0.022, 0.052, high), THREE.MathUtils.lerp(0.018, 0.053, high), THREE.MathUtils.lerp(0.02, 0.056, high))
      .multiplyScalar(0.45 + 0.55 * w.sky * (0.5 + 0.5 * w.sun))
      .multiply(daylight.value)
      .multiplyScalar(this.isNight ? 2.4 : 1);
    this.sky.uStorm.value = heavy && !w.dust && !this.isNight ? 1 : 0;
    if (w.dust) this.sky.uFogColor.value.multiply(DUST);
    else if (heavy) this.sky.uFogColor.value.multiply(RAIN);
    else if (w.snow) this.sky.uFogColor.value.multiplyScalar(1.35);
    else if (this.time === 'dawn') this.sky.uFogColor.value.multiply(MORNING_MIST);
    const mist = w.fogPerM > 0 ? 0 : (TIMES[this.time].mist ?? 0);
    this.sky.uFog.value.set(w.fogPerM + mist, mist ? 210 : w.fogHeightM, this.valleyFloorM());

    this.sunLight.intensity = this.isNight ? Math.max(0.5, w.sun) : w.sun;
    this.skyLight.intensity = this.skyShare;
    this.scene.environmentIntensity = this.reflections;
    this.updateGeospatialFrameAndSun();
    this.bakeHdrBrunetonEnvironment();
  }

  /** Scattered light that gets through. Under a storm at night eyes adapt, so it never goes fully black. */
  public get reflections(): number {
    return daylight.value.g * this.skyShare;
  }

  private get skyShare(): number {
    const { sky } = this.weatherProfile;
    return this.isNight ? Math.max(1.5, sky) : sky;
  }

  /** Height of the lower ground around the start point, where mist collects. */
  private valleyFloorM(): number {
    const { waterLevelM } = this.currentTheater;
    const { home } = this.layout;
    const h: number[] = [];
    for (let i = -6; i <= 6; i++) for (let k = -6; k <= 6; k++) h.push(this.sampleHeight(home.x + i * 1800, home.z + k * 1800));
    h.sort((a, b) => a - b);
    return Math.max(waterLevelM, h[Math.floor(h.length * 0.2)]);
  }

  /** A flash that lights the clouds, with a forked bolt from the cloud base to the ground. */
  private strike(around: THREE.Vector3): void {
    const a = Math.random() * Math.PI * 2;
    const dist = 2500 + Math.random() * 7000;
    const p = new THREE.Vector3(around.x + Math.cos(a) * dist, this.cloudBaseM + 150, around.z + Math.sin(a) * dist);
    const ground = Math.max(this.currentTheater.waterLevelM, this.sampleHeight(p.x, p.z));
    const step = (p.y - ground) / 44;
    const path: Array<[THREE.Vector3, THREE.Vector3, number]> = [];
    let wide = 1;
    const line = (from: THREE.Vector3, to: THREE.Vector3): void => void path.push([from, to, wide]);
    for (let i = 0; i < 44; i++) {
      const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * step * 1.7, -step, (Math.random() - 0.5) * step * 1.7));
      line(p.clone(), q);
      if (i % 11 === 5) {
        let b = q.clone();
        wide = 0.45;
        const lean = (Math.random() - 0.5) * 2.4;
        for (let k = 0; k < 8; k++) {
          const c = b.clone().add(new THREE.Vector3((lean + Math.random() - 0.5) * step, -step * 0.7, (Math.random() - 0.5) * step * 1.4));
          line(b, c);
          b = c;
        }
        wide = 1;
      }
      p.copy(q);
    }
    layBolt(this.bolt.geometry, path);
    this.sky.uFlash.value = this.isNight ? 14 : 2.2;
    this.onLightning?.(dist);
  }

  /** Light of a nuclear fireball on the land, 0 to 1. */
  public glare = 0;

  private updateLightning(dt: number, around: THREE.Vector3): void {
    const flash = this.sky.uFlash;
    flash.value = flash.value < 0.02 ? 0 : flash.value * Math.exp(-dt * 7) * (Math.random() < 0.25 ? 0.7 : 1);
    this.bolt.material.uniforms.uGlow.value = Math.min(1, flash.value / (this.isNight ? 9 : 1.4));
    this.bolt.visible = flash.value > (this.isNight ? 1.2 : 0.25);
    this.skyLight.intensity = this.skyShare * (1 + 0.5 * flash.value + (this.isNight ? 60 : 5) * this.glare);
    if (!this.weatherProfile.lightning) return;
    this.nextStrikeSec -= dt;
    if (this.nextStrikeSec > 0) return;
    this.nextStrikeSec = 4 + Math.random() * 11;
    this.strike(around);
  }

  public applyTheater(id: TheaterId): TheaterConfig {
    flyFrom(this.side);
    this.currentTheater = THEATERS[id];
    const cfg = this.currentTheater;

    // Configure Takram Volumetric Cloud Layers to match theater altitude!
    this.cloudsEffect.cloudLayers[0].height = 950;
    this.cloudsEffect.cloudLayers[1].height = 1400;

    this.terrainUniforms.uBiome.value = BIOME[id];
    // Karachi lies in the desert, but its houses are like those of the other great cities.
    this.towns.biome.value = BIOME[id] === 1 && PLANNED.includes(id) ? 2 : BIOME[id];
    this.terrainUniforms.uGround.value = GROUND[id] ?? 0;
    this.terrainUniforms.uLakes.value = Number(LAKES.includes(id));
    // Karachi stands on desert, but its sea is as warm and open as the others.
    this.terrainUniforms.uSeaBiome.value = isSeaTheater(id) ? 2 : BIOME[id];
    // Mudflats and city shores lie only a metre or two above the tide. From high up the depth buffer cannot tell the two
    // apart, so there the water is counted as a few steps farther away and the land always wins.
    const water = this.waterMesh.material as THREE.Material;
    water.polygonOffset = isSeaTheater(id) && isWarTheater(id);
    water.polygonOffsetFactor = 0;
    water.polygonOffsetUnits = 4;
    const real = getRealTerrain(id);
    // Where all land lies above the water level there is no water to draw. From high up it would only show through the ground.
    this.waterMesh.visible = !real || real.heights.some((h) => h < cfg.waterLevelM + 2);
    this.seeFar(false, 0);
    this.terrainUniforms.uReal.value = Boolean(real);
    this.terrainUniforms.tHeight.value = real?.heightTexture ?? null;
    this.terrainUniforms.tLand.value = real?.landTexture ?? null;
    this.terrainUniforms.tLandNormal.value = real?.normalTexture ?? null;
    this.terrainUniforms.uWaterLevel.value = cfg.waterLevelM;
    this.waterMesh.position.y = cfg.waterLevelM;
    this.layout = real?.layout ?? battleLayout(id, this.sampleHeight, cfg.waterLevelM, this.side === 'pakistan' && isWarTheater(id));

    this.towns.setTheater(real ? getTowns(id) : undefined, this.layout, this.sampleHeight, cfg.waterLevelM);
    this.applyConditions();
    this.buildTheaterLandmarks(id);
    this.updateTerrainFollow(new THREE.Vector3(this.layout.home.x, 0, this.layout.home.z));

    return cfg;
  }

  private buildTheaterLandmarks(id: TheaterId): void {
    this.landmarksGroup.clear();
    this.runways = [];
    this.runwayLights = [];
    this.dishes = [];
    const wl = this.currentTheater.waterLevelM;
    const { carrier: sea, homeBase, homeName, enemyBase, enemyName } = this.layout;

    if (sea) {
      const own = BLOCS[this.side];
      const american = this.side === 'nato' || this.side === 'world';
      const carrier = american ? createModelInstance('units/carrier_us') : createShipModel('carrier');
      carrier.position.set(sea.x, wl, sea.z);
      if (american) for (const [x, z, deg] of [[27, -30, 150], [28, -14, 150], [28, 2, 150], [28, 18, 150], [28, 34, 150]]) {
        const jet = createModelInstance(own.deckJet, undefined, undefined, parkedLivery(own.deckJet, this.side));
        jet.position.set(x, 24.75, z);
        jet.rotation.y = THREE.MathUtils.degToRad(deg);
        carrier.add(jet);
      }
      if (american) {
        const hawkeye = createModelInstance('units/e2d');
        hawkeye.position.set(23, 22.1, 66);
        hawkeye.rotation.y = THREE.MathUtils.degToRad(60);
        carrier.add(hawkeye);
        for (const [model, x, y, z, deg] of [['seahawk', 26, 25, 148, 90], ['v22', 26, 25.9, 122, 90]] as const) {
          const craft = createModelInstance(`units/${model}`, undefined, undefined, parkedLivery(model, this.side));
          craft.position.set(x, y, z);
          craft.rotation.y = THREE.MathUtils.degToRad(deg);
          carrier.add(craft);
        }
      }
      const deck = carrierRunway(american, carrier.position);
      const fittings = new THREE.Group();
      fittings.position.copy(deck.spec.origin);
      if (american) fittings.add(createUsDeckPaint());
      fittings.add(createWires(deck));
      this.landmarksGroup.add(carrier, fittings);
      this.addRunway(deck);
      for (const [x, z] of [[450, 850], [-800, 1100]]) {
        const sub = createShipModel('submarine', own.submarine.model);
        sub.position.set(sea.x + x, wl, sea.z + z);
        sub.name = 'home_submarine';
        this.landmarksGroup.add(sub);
      }

      for (const [i, [ox, oz]] of [
        [-1400, -800],
        [1200, -850],
      ].entries()) {
        const ddg = createShipModel('destroyer', shipOf(this.side, 'destroyer', i).model);
        ddg.position.set(sea.x + ox, wl, sea.z + oz);
        this.landmarksGroup.add(ddg);
      }
      // A third ship further out: a landing ship, an allied carrier or a frigate, whichever has a real model.
      const third = [shipOf(this.side, 'landing'), shipOf(this.side, 'carrier', 1), shipOf(this.side, 'frigate')].find((t) => t.model && t.model !== 'carrier_us');
      if (third) {
        const ship = createShipModel('landing', third.model);
        ship.position.set(sea.x - 2750, wl, sea.z + 300);
        this.landmarksGroup.add(ship);
      }
      this.addSeaTraffic(sea);
    }
    this.buildMonuments(id);
    const { uClearBase, uClearDir } = this.terrainUniforms;
    for (let i = 2; i < MAX_BASES; i++) {
      const s = this.layout.sites[i - 2];
      uClearBase.value[i].set(s?.x ?? 0, s?.z ?? 0, s ? 140 : -100, s ? 140 : -100);
      uClearDir.value[i].set(1, 0);
    }
    for (const [slot, base, name, afar] of [[0, homeBase, homeName, this.layout.homeAfar], [1, enemyBase, enemyName, this.layout.enemyAfar]] as const) {
      if (afar) uClearBase.value[slot].set(0, 0, -100, -100);
      else this.landmarksGroup.add(this.createAirBase(base, name, slot === 0, slot));
    }
  }

  /** The famous sights of the real cities. */
  private buildMonuments(id: TheaterId): void {
    const all = MONUMENTS[id] ?? [];
    for (const m of all) {
      const thing = createModelInstance(`monuments/${m.model}`, undefined, (scene) => scene.traverse((o) => {
        o.userData.keepDetail = true;
        // Their lawns lie just above the ground, and have to win against it from far away.
        const skin = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!skin) return;
        Object.assign(skin, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
        floodlight(skin, m.hilltop);
      }));
      thing.position.set(m.x, Math.max(this.currentTheater.waterLevelM, this.sampleHeight(m.x, m.z)), m.z);
      thing.rotation.y = -THREE.MathUtils.degToRad(m.facesDeg);
      this.landmarksGroup.add(thing);
    }
    this.forest.keepClear((PLANNED.includes(id) ? [] : all).map((m) => {
      const [x0, x1, z0, z1] = m.plot;
      const a = THREE.MathUtils.degToRad(m.facesDeg);
      const px = (x0 + x1) / 2;
      const pz = (z0 + z1) / 2;
      return { x: m.x + px * Math.cos(a) - pz * Math.sin(a), z: m.z + px * Math.sin(a) + pz * Math.cos(a), r: 20 + Math.hypot(x1 - x0, z1 - z0) / 2 };
    }));
  }

  /** An oil rig and two merchant ships on the open sea around the fleet, well clear of land. */
  private addSeaTraffic(sea: { x: number; z: number }): void {
    const wl = this.currentTheater.waterLevelM;
    const open = (x: number, z: number): boolean => {
      for (let k = 0; k < 16; k++) if (this.sampleHeight(x + Math.cos(k * 0.785) * (k < 8 ? 350 : 900), z + Math.sin(k * 0.785) * (k < 8 ? 350 : 900)) > wl - 6) return false;
      return true;
    };
    for (const [what, bearingDeg, away] of [['rig', 62, 4200], ['container_ship', 125, 3400], ['tanker', 285, 5200]] as const) {
      for (let k = 0; k < 24; k++) {
        const a = THREE.MathUtils.degToRad(bearingDeg + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 15);
        const x = sea.x + Math.sin(a) * away;
        const z = sea.z - Math.cos(a) * away;
        if (!open(x, z)) continue;
        const thing = what === 'rig' ? createModelInstance('units/oil_rig') : createShipModel('landing', what);
        thing.position.set(x, wl, z);
        thing.rotation.y = a + 1.1;
        this.landmarksGroup.add(thing);
        break;
      }
    }
  }

  /** Lights every runway, but only friendly ones can be landed on. */
  private addRunway(runway: Runway, own = true): void {
    const lights = new RunwayLights(runway);
    lights.points.position.copy(runway.spec.origin);
    lights.points.rotation.y = -THREE.MathUtils.degToRad(runway.spec.yawDeg ?? 0);
    this.landmarksGroup.add(lights.points);
    if (own) this.runways.push(runway);
    this.runwayLights.push(lights);
  }

  /**
   * A whole air base: runway, taxiways, apron with parked jets, and its buildings. Of the enemy's base only the
   * ground and the scenery are made here, because its hangars, radar and fuel are targets that belong to the battle.
   */
  private createAirBase(site: BaseSite, name: string, own: boolean, slot: number): THREE.Group {
    const g = new THREE.Group();
    const real = getRealTerrain(this.currentTheater.id);
    const yaw = THREE.MathUtils.degToRad(site.headingDeg);
    // Measured land has been levelled already. The generated landscape gets an earth bank instead.
    const ground = real ? site.groundM : Math.max(this.currentTheater.waterLevelM + 14, site.groundM + 2);
    g.position.set(site.x, ground, site.z);
    g.rotation.y = -yaw;
    this.terrainUniforms.uClearBase.value[slot].set(site.x, site.z, BASE_PAD.halfX + 30, 1500);
    this.terrainUniforms.uClearDir.value[slot].set(Math.cos(yaw), Math.sin(yaw));
    if (!real) g.add(createEarthwork(this.terrainUniforms, { half: new THREE.Vector2(BASE_PAD.halfX, 1060), bankM: 300, topM: 0 }, 60, 120));

    const holder = own ? this.side : this.enemy;
    const bloc = BLOCS[holder];
    const surface = createRunwaySurface(site.headingDeg);
    const grounds = createBaseGrounds(this.terrainUniforms.uSunDir);
    surface.position.y = grounds.position.y = 0.7;
    g.add(surface, grounds);
    for (const p of BASE_PLAN) {
      if (!own && !isSceneryAtEnemyBase(p.type)) continue;
      const building = createStructure(p.type, this.terrainUniforms.uSunDir);
      building.position.set(p.x, 0, p.z);
      building.rotation.y = -THREE.MathUtils.degToRad(p.turnDeg);
      const dish = building.getObjectByName('rotating_radar');
      if (dish) this.dishes.push(dish);
      g.add(building);
    }
    const stands: Array<[number, number, number]> = [[66, -240, 180], [66, -80, 180], [66, 80, 180], [142, -330, -90], [142, -260, -90], [142, -130, -90], [142, -60, -90], [142, 40, -90]];
    for (const [x, z, deg] of stands) {
      const jet = createModelInstance(bloc.deckJet, undefined, undefined, parkedLivery(bloc.deckJet, holder));
      jet.position.set(x, 2.65, z);
      jet.rotation.y = THREE.MathUtils.degToRad(deg);
      g.add(jet);
    }
    for (const [model, x, z, turn] of BASE_VEHICLES) {
      const truck = createModelInstance(`units/${model}`);
      truck.position.set(x, 0.7, z);
      truck.rotation.y = turn;
      g.add(truck);
    }
    bloc.parked.forEach((model, i) => {
      const plane = createModelInstance(`units/${model}`, undefined, undefined, parkedLivery(model, holder));
      plane.position.set(-66, 0.7, 60 + i * 85);
      plane.rotation.y = THREE.MathUtils.degToRad(-90);
      g.add(plane);
    });
    this.addRunway(baseRunway(new THREE.Vector3(site.x, ground + 0.7, site.z), site.headingDeg, site.aheadDeg, site.behindDeg, name), own);
    return g;
  }

  /** The surfaced boats of the home fleet stay in port when the mission is to find an enemy one. */
  public showHomeSubmarines(show: boolean): void {
    for (const o of this.landmarksGroup.children) if (o.name === 'home_submarine') o.visible = show;
  }

  /**
   * The land is flat but the sky belongs to a round planet, whose horizon sinks as the camera climbs. For the strike
   * camera, which goes far higher than a jet, the land reaches out until its edge meets that horizon.
   */
  public seeFar(on: boolean, eyeY: number): void {
    const far = on ? horizonReachM(eyeY - this.currentTheater.waterLevelM) : 0;
    const side = Math.max(LAND_REACH_M, far);
    this.terrainUniforms.uReach.value.set(side, Math.max(LAND_REACH_M * Math.SQRT2, far));
    this.waterMesh.scale.setScalar(Math.max(LAND_REACH_M * Math.SQRT2, far));
  }

  public updateTerrainFollow(focusPos: THREE.Vector3): void {
    const snap = 16.0;
    this.terrainUniforms.uCenterXZ.value.set(
      Math.round(focusPos.x / snap) * snap,
      Math.round(focusPos.z / snap) * snap
    );
  }

  public update(cameraPos: THREE.Vector3, playerPos: THREE.Vector3, timeSec: number): void {
    this.camera.updateMatrixWorld();
    this.terrainUniforms.uViewMatrix.value.copy(this.camera.matrixWorldInverse);
    this.waterMesh.position.x = cameraPos.x;
    this.waterMesh.position.z = cameraPos.z;
    this.uWaterTime.value = timeSec;

    // Update Takram Bruneton SunDirectionalLight & SkyLightProbe around player aircraft
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.update();
    this.sunLight.color.multiply(daylight.value);
    this.skyLight.position.copy(playerPos);
    this.skyLight.update();
    if (this.isNight) for (const c of this.skyLight.sh.coefficients) c.multiply(this.nightScratch.set(daylight.value.r, daylight.value.g, daylight.value.b));
    this.updateLightning(THREE.MathUtils.clamp(timeSec - this.lastUpdateSec, 0, 0.1), playerPos);
    this.lastUpdateSec = timeSec;

    this.updateTerrainFollow(playerPos);
    for (const d of this.dishes) d.rotation.y = timeSec * 1.1;
    for (const l of this.runwayLights) l.update(playerPos, this.isNight, this.weatherProfile.sun < 0.5 || this.sunElevationDeg < 8);
    this.towns.update(this.camera, this.sampleHeight(this.camera.position.x, this.camera.position.z), this.renderer, this.sunDirection);
    this.forest.update(
      this.camera,
      playerPos,
      this.sampleHeight(playerPos.x, playerPos.z),
      this.terrainUniforms.uBiome.value,
      this.terrainUniforms.uReal.value
    );
  }

  /** Only the trees and houses that this camera sees are handed to the graphics card. Call it before each camera draws. */
  public lookThrough(camera: THREE.PerspectiveCamera): void {
    this.towns.show(camera);
    this.forest.show(camera);
  }
}
