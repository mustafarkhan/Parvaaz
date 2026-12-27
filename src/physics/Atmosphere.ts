export interface AtmosphereSample {
  temperatureK: number;
  pressurePa: number;
  densityKgM3: number;
  speedOfSoundMps: number;
}

const T0 = 288.15; // Sea level standard temperature (K)
const P0 = 101325.0; // Sea level standard pressure (Pa)
const RHO0 = 1.225; // Sea level density (kg/m^3)
const G0 = 9.80665;
const R_GAS = 287.05287;
const GAMMA = 1.4;
const LAPSE_RATE = 0.0065; // K/m up to 11km tropopause

export function sampleAtmosphere(altitudeM: number): AtmosphereSample {
  const h = Math.max(0, Math.min(30000, altitudeM));
  let temperatureK: number;
  let pressurePa: number;

  if (h <= 11000) {
    temperatureK = T0 - LAPSE_RATE * h;
    pressurePa = P0 * Math.pow(temperatureK / T0, G0 / (R_GAS * LAPSE_RATE));
  } else {
    temperatureK = 216.65;
    const p11 = P0 * Math.pow(216.65 / T0, G0 / (R_GAS * LAPSE_RATE));
    pressurePa = p11 * Math.exp((-G0 * (h - 11000)) / (R_GAS * temperatureK));
  }

  const densityKgM3 = pressurePa / (R_GAS * temperatureK);
  const speedOfSoundMps = Math.sqrt(GAMMA * R_GAS * temperatureK);

  return {
    temperatureK,
    pressurePa,
    densityKgM3,
    speedOfSoundMps,
  };
}

export function tasToIasKnots(tasMps: number, densityKgM3: number): number {
  const easMps = tasMps * Math.sqrt(Math.max(0.01, densityKgM3 / RHO0));
  return easMps * 1.943844;
}
