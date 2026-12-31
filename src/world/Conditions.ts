import * as THREE from 'three';
import { SeasonId, TheaterId, TimeId, WeatherId } from '../types/sim';

export interface TimeProfile {
  label: string;
  /** Height of the sun, or of the moon at night. Undefined takes the height it has at that hour of that season. */
  elevationDeg?: number;
  /** Before noon the sun stands in the east, after noon in the west. Undefined is up to the theatre. */
  half?: 'morning' | 'evening';
  night?: boolean;
  /** Thin mist in the valleys, lost per metre. */
  mist?: number;
}

export const TIMES: Record<TimeId, TimeProfile> = {
  dawn: { label: 'DAWN', elevationDeg: 5, half: 'morning', mist: 0.00011 },
  day: { label: 'DAY' },
  golden: { label: 'GOLDEN', elevationDeg: 10, half: 'evening' },
  dusk: { label: 'DUSK', elevationDeg: 2.8, half: 'evening', mist: 0.00004 },
  night: { label: 'NIGHT', elevationDeg: 34, half: 'morning', night: true },
};

export const SEASONS: Record<SeasonId, { label: string; sunTiltDeg: number }> = {
  spring: { label: 'SPRING', sunTiltDeg: 8 },
  summer: { label: 'SUMMER', sunTiltDeg: 21 },
  autumn: { label: 'AUTUMN', sunTiltDeg: -6 },
  winter: { label: 'WINTER', sunTiltDeg: -22 },
};

/** How the land looks, shared by the ground, the trees and the sea. */
export const land = {
  /** Fresh snow lies above this height, and how much of the ground it covers. */
  uSnowLine: { value: 9000 },
  uSnowCover: { value: 0 },
  /** Shares of autumn colours, of fresh green, and of dry grass. */
  uSeason: { value: new THREE.Vector3() },
  uWet: { value: 0 },
  /** Height of the waves against an ordinary day. */
  uSea: { value: 1 },
  /** Street lamps and lit windows, 0 by day. */
  uLamps: { value: 0 },
};
export const LAND_GLSL = /* glsl */ `
  uniform float uSnowLine;
  uniform float uSnowCover;
  uniform vec3 uSeason;
  uniform float uWet;
  /** Share of fresh snow at a height; the noise frays its lower edge. */
  float freshSnow(float heightM, float noise) {
    return uSnowCover * smoothstep(uSnowLine - 220.0, uSnowLine + 240.0, heightM + noise * 330.0);
  }
  /** Leaves by season. r is a random number for the tree, and only some kinds of tree turn. */
  vec3 seasonLeaf(vec3 leaf, float r, float turning) {
    vec3 gold = mix(vec3(0.19, 0.122, 0.02), vec3(0.135, 0.052, 0.018), fract(r * 7.3)) * (0.65 + 0.7 * fract(r * 13.7));
    leaf = mix(leaf, gold, uSeason.x * step(fract(r * 3.1), turning));
    leaf = mix(leaf, vec3(0.062, 0.108, 0.022) * (0.7 + 0.6 * r), uSeason.y * 0.6);
    return mix(leaf, vec3(0.092, 0.088, 0.034) * (0.6 + 0.7 * r), uSeason.z * 0.45);
  }
`;

const LAND: Record<TheaterId, Record<SeasonId, { snowLineM: number; snow: number; look: [autumn: number, spring: number, dry: number] }>> = {
  alpine: {
    spring: { snowLineM: 1950, snow: 0.95, look: [0, 1, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0, 0] },
    autumn: { snowLineM: 2450, snow: 0.9, look: [1, 0, 0.35] },
    winter: { snowLineM: 60, snow: 1, look: [0, 0, 0] },
  },
  canyon: {
    spring: { snowLineM: 2700, snow: 0.5, look: [0, 1, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0, 0.6] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0, 0] },
    winter: { snowLineM: 560, snow: 0.8, look: [0, 0, 0] },
  },
  // Near the equator the year has a wet and a dry half.
  pacific: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0, 1] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.35, 0] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0.6, 0] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0, 0.5] },
  },
  // The Pir Panjal range: snow on the heights from autumn, down to the villages in winter.
  poonch: {
    spring: { snowLineM: 2500, snow: 0.9, look: [0, 1, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.5, 0] },
    autumn: { snowLineM: 2900, snow: 0.7, look: [0.7, 0, 0.4] },
    winter: { snowLineM: 1300, snow: 0.95, look: [0, 0, 0.3] },
  },
  // Wheat is green in spring and winter, and the fields are bare before the monsoon.
  sialkot: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.8, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0.3] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.2, 0, 0.5] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0] },
  },
  thar: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0, 0.6] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0, 0.8] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0, 0] },
  },
  sircreek: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0, 1] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0.3, 0] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0, 0.7] },
  },
  // The valley floor lies at 1200 m here. Chinar trees turn red in autumn.
  kashmir: {
    spring: { snowLineM: 2500, snow: 0.9, look: [0, 1, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.5, 0] },
    autumn: { snowLineM: 3000, snow: 0.7, look: [0.9, 0, 0.4] },
    winter: { snowLineM: 1000, snow: 0.95, look: [0, 0, 0.3] },
  },
  // High desert: passes under snow for half the year.
  kargil: {
    spring: { snowLineM: 1900, snow: 0.9, look: [0, 1, 0] },
    summer: { snowLineM: 3200, snow: 0.6, look: [0, 0.5, 0] },
    autumn: { snowLineM: 2700, snow: 0.8, look: [0.2, 0, 0.4] },
    winter: { snowLineM: 60, snow: 1, look: [0, 0, 0.3] },
  },
  // The same wheat country as Sialkot, and dustier towards Delhi.
  lahore: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.8, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0.3] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.2, 0, 0.5] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0] },
  },
  jhelum: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.9, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.5, 0.1] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.3, 0, 0.4] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0.2] },
  },
  sutlej: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.5, 0.2] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.1, 0.5] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.1, 0, 0.5] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0] },
  },
  islamabad: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.9, 0] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.5, 0] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.4, 0, 0.3] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0.2] },
  },
  delhi: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0.3] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.3, 0.3] },
    autumn: { snowLineM: 9000, snow: 0, look: [0.1, 0, 0.5] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0.4, 0] },
  },
  // On the coast the rains decide: green after the monsoon, brown before it.
  mumbai: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0, 0.7] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.9, 0] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0.6, 0] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0, 0.4] },
  },
  karachi: {
    spring: { snowLineM: 9000, snow: 0, look: [0, 0, 0.6] },
    summer: { snowLineM: 9000, snow: 0, look: [0, 0.2, 0] },
    autumn: { snowLineM: 9000, snow: 0, look: [0, 0.1, 0] },
    winter: { snowLineM: 9000, snow: 0, look: [0, 0, 0.3] },
  },
};

export function setLand(id: TheaterId, season: SeasonId, w: WeatherProfile): void {
  const l = LAND[id][season];
  land.uSnowLine.value = l.snowLineM;
  land.uSnowCover.value = l.snow;
  land.uSeason.value.set(...l.look);
  land.uWet.value = w.rain * (1 - l.snow);
  land.uSea.value = w.sea ?? 1;
}

/** Hours before or after noon at which "day" is set in each theatre, as the turn of the Earth in degrees. */
const DAY_TURN: Record<TheaterId, number> = { alpine: -46, canyon: 58, pacific: -58, poonch: -44, sialkot: 46, thar: 52, sircreek: -50, kashmir: 48, kargil: -46, lahore: -48, islamabad: 50, delhi: 46, mumbai: 52, karachi: -52, jhelum: -47, sutlej: -50 };

/** Where the sun stands: compass direction and height, for a latitude, season and time of day. */
export function sunPosition(id: TheaterId, latitudeDeg: number, season: SeasonId, time: TimeId): { azimuthDeg: number; elevationDeg: number } {
  const D = Math.PI / 180;
  const lat = latitudeDeg * D;
  const tilt = SEASONS[season].sunTiltDeg * D;
  const t = TIMES[time];
  const turn = DAY_TURN[id];
  const el = t.elevationDeg !== undefined ? t.elevationDeg * D : Math.max(14 * D, Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn * D)));
  const cos = (Math.sin(tilt) - Math.sin(lat) * Math.sin(el)) / (Math.cos(lat) * Math.cos(el));
  const fromNorth = Math.acos(THREE.MathUtils.clamp(cos, -1, 1)) / D;
  const morning = t.half ? t.half === 'morning' : turn < 0;
  return { azimuthDeg: morning ? fromNorth : 360 - fromNorth, elevationDeg: el / D };
}

export interface WeatherProfile {
  label: string;
  summary: string;
  /** Undefined keeps the theatre's own fair-weather cloud. */
  coverage?: number;
  /** How far the cloud base drops. */
  cloudDropM: number;
  /** Share of direct and of scattered light that comes through. */
  sun: number;
  sky: number;
  /** Haze: share of light lost per metre at the water line, and the height over which it thins out. */
  fogPerM: number;
  fogHeightM: number;
  rain: number;
  /** Falling snow, and flying sand. */
  snow?: number;
  dust?: number;
  /** Height of the waves against an ordinary day. */
  sea?: number;
  lightning: boolean;
  /** Strength of the gusts, in metres per second. */
  gustMps: number;
  /** Heat seekers, and cameras and lasers, see less far through cloud and rain. Radar does not care. */
  heatRange: number;
  opticalRange: number;
}

export const WEATHER: Record<WeatherId, WeatherProfile> = {
  clear: {
    label: 'CLEAR', summary: 'Hardly a cloud. Everyone sees far.',
    coverage: 0.12, cloudDropM: 0, sun: 1, sky: 1, fogPerM: 0, fogHeightM: 400, rain: 0, lightning: false, gustMps: 0, heatRange: 1.1, opticalRange: 1,
  },
  fair: {
    label: 'FAIR', summary: 'Broken cloud to hide in.',
    cloudDropM: 0, sun: 1, sky: 1, fogPerM: 0, fogHeightM: 400, rain: 0, lightning: false, gustMps: 0, heatRange: 1, opticalRange: 1,
  },
  overcast: {
    label: 'OVERCAST', summary: 'A closed grey deck. Heat seekers and cameras reach less far.',
    coverage: 0.78, cloudDropM: 350, sun: 0.3, sky: 0.95, fogPerM: 0.00003, fogHeightM: 900, rain: 0, lightning: false, gustMps: 1.2, heatRange: 0.75, opticalRange: 0.75,
  },
  storm: {
    label: 'STORM', summary: 'Rain, lightning and hard gusts. Heat seekers and cameras are half blind.',
    coverage: 0.9, cloudDropM: 500, sun: 0.12, sky: 0.45, fogPerM: 0.000055, fogHeightM: 1000, rain: 1, lightning: true, gustMps: 5, heatRange: 0.5, opticalRange: 0.5,
  },
  fog: {
    label: 'FOG', summary: 'Valleys and sea under thick mist, clear above. Cameras and lasers barely work.',
    coverage: 0.25, cloudDropM: 0, sun: 0.75, sky: 1, fogPerM: 0.0006, fogHeightM: 260, rain: 0, lightning: false, gustMps: 0, heatRange: 0.8, opticalRange: 0.4,
  },
};

/** The same button means something else in each land and season. */
export function weatherFor(weather: WeatherId, id: TheaterId, season: SeasonId): WeatherProfile {
  const w = WEATHER[weather];
  if (weather === 'overcast') {
    if (id === 'alpine' && season === 'winter') return { ...w, label: 'SNOWFALL', summary: 'A closed grey deck and light snow.', snow: 0.4, fogPerM: 0.00006, fogHeightM: 1600 };
    return { ...w, sea: 1.25 };
  }
  if (weather !== 'storm') return w;
  if (id === 'alpine' && season === 'winter') {
    return { ...w, label: 'BLIZZARD', summary: 'Driving snow and hard gusts. You see a few kilometres, and heat seekers hardly work.', rain: 0, snow: 1, lightning: false, sun: 0.2, sky: 0.8, fogPerM: 0.00021, fogHeightM: 2600, gustMps: 6.5, heatRange: 0.4, opticalRange: 0.3 };
  }
  if ((id === 'poonch' || id === 'kashmir' || id === 'kargil') && season === 'winter') return { ...w, label: 'SNOWSTORM', summary: 'Snow and hard gusts over the passes. Heat seekers hardly work.', rain: 0, snow: 0.9, lightning: false, sky: 0.75, fogPerM: 0.00016, fogHeightM: 2600, gustMps: 6, heatRange: 0.45, opticalRange: 0.35 };
  if (id === 'thar' && season !== 'winter') return { ...w, label: 'SANDSTORM', summary: 'The dunes are in the air. Radar works, cameras and heat seekers hardly do.', coverage: 0.4, cloudDropM: 100, rain: 0, dust: 1, lightning: false, sun: 0.42, sky: 0.8, fogPerM: 0.0002, fogHeightM: 900, gustMps: 6, heatRange: 0.45, opticalRange: 0.25 };
  if ((id === 'sircreek' || id === 'mumbai' || id === 'karachi') && (season === 'summer' || season === 'autumn')) return { ...w, label: 'CYCLONE', summary: 'Heavy seas, driving rain and violent gusts off the Arabian Sea.', coverage: 0.95, fogPerM: 0.00009, gustMps: 7.5, sea: 2.1, heatRange: 0.4, opticalRange: 0.4 };
  if ((id === 'delhi' || id === 'lahore' || id === 'sutlej') && season === 'spring') return { ...w, label: 'DUST STORM', summary: 'The hot wind before the rains carries the soil of the plain. Radar works, cameras hardly do.', coverage: 0.5, cloudDropM: 200, rain: 0, dust: 0.8, sun: 0.42, sky: 0.8, fogPerM: 0.00018, fogHeightM: 1100, gustMps: 6, heatRange: 0.5, opticalRange: 0.3 };
  if (id === 'canyon' && (season === 'spring' || season === 'summer')) {
    return { ...w, label: 'DUST STORM', summary: 'A wall of sand fills the canyons. Fly above it, or blind through it on radar.', coverage: 0.55, cloudDropM: 200, rain: 0, dust: 1, lightning: season === 'summer', sun: 0.42, sky: 0.8, fogPerM: 0.00019, fogHeightM: 900, gustMps: 6, heatRange: 0.45, opticalRange: 0.25 };
  }
  if (id === 'canyon' && season === 'winter') return { ...w, label: 'SNOWSTORM', summary: 'Snow over red rock, with hard gusts.', rain: 0, snow: 0.85, lightning: false, sky: 0.7, fogPerM: 0.00013, fogHeightM: 1800, heatRange: 0.45, opticalRange: 0.4 };
  if (id === 'pacific' && (season === 'summer' || season === 'autumn')) {
    return { ...w, label: 'TYPHOON', summary: 'Huge seas, driving rain and violent gusts. The deck will not hold still.', coverage: 0.95, fogPerM: 0.00009, gustMps: 8, sea: 2.3, heatRange: 0.4, opticalRange: 0.4 };
  }
  return { ...w, sea: 1.7 };
}

/** Moonlight against daylight. Far brighter than real, as the eye adapts and the screen does not. */
const MOONLIGHT = new THREE.Color(0.034, 0.043, 0.062);

/** Light level right now, shared by the sky and by everything that is painted without lights, such as smoke. */
export const daylight = { value: new THREE.Color(1, 1, 1) };
/** Direction to the sun or the moon, for smoke and clouds that light themselves. */
export const sunward = { value: new THREE.Vector3(0.4, 0.7, 0.3) };

/** Clear green-tinted display glass. It only passes on the light around it, so it dims at night. */
export function makeHudGlass(): THREE.MeshBasicMaterial {
  const tint = new THREE.Color(0.012, 0.05, 0.032);
  const m = new THREE.MeshBasicMaterial({ color: tint.clone(), transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  m.onBeforeRender = () => m.color.copy(tint).multiply(daylight.value);
  return m;
}

export function setDaylight(night: boolean): void {
  if (night) daylight.value.copy(MOONLIGHT);
  else daylight.value.setRGB(1, 1, 1);
}

/**
 * Lamps at the foot of a monument light it after dark. The light is worked out in its own paint, so it needs no lamp in
 * the scene and nothing more to draw. Walls catch it best, low ones more than high ones, and lawns hardly.
 * On a hill the walls run down the slope, far below the middle of the monument, and are lit all the way.
 */
export function floodlight(skin: THREE.Material, onHill = false): void {
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = land.uLamps;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 litSide = normalize(mat3(modelMatrix) * objectNormal);\nvLit = vec3(litSide.y, (modelMatrix * vec4(position, 1.0)).y - modelMatrix[3].y, litSide.x * 0.8 + litSide.z * 0.6);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLamps;\nvarying vec3 vLit;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float flood = mix(0.3, 1.0, exp(-max(vLit.y, 0.0) / 18.0)) ${onHill ? '' : '* smoothstep(0.3, 2.5, vLit.y) '}* mix(1.0, 0.05, smoothstep(0.35, 0.9, vLit.x)) * (0.72 + 0.28 * vLit.z);
        // Trees and lawns stay dark.
        flood *= mix(1.0, 0.2, smoothstep(1.0, 1.25, diffuseColor.g / max(diffuseColor.r, 1e-3)));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.17, 0.11, 0.052) * flood * uLamps;`);
  };
  skin.customProgramCacheKey = () => (onHill ? 'floodlit-hill' : 'floodlit');
}
