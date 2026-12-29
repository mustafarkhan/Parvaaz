import * as THREE from 'three';
import { TimeId, WeatherId } from '../types/sim';

export interface TimeProfile {
  label: string;
  /** Height of the sun, or of the moon at night. Undefined keeps the theatre's own daytime sun. */
  elevationDeg?: number;
  night?: boolean;
}

export const TIMES: Record<TimeId, TimeProfile> = {
  dawn: { label: 'DAWN', elevationDeg: 6 },
  day: { label: 'DAY' },
  golden: { label: 'GOLDEN', elevationDeg: 11 },
  dusk: { label: 'DUSK', elevationDeg: 3 },
  night: { label: 'NIGHT', elevationDeg: 34, night: true },
};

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
