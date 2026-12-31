import { MUNITION_REGISTRY } from '../weapons/WeaponRegistry';
import type { MunitionCode } from '../types/sim';

/**
 * The longest range that makers, air forces or encyclopedias give for the real weapon. The battles are fought on maps
 * some 40 km across, so the ranges in WeaponRegistry are scaled down; these are only shown next to them.
 * Real figures depend on height, speed and target, and a maximum range is reached only from high up.
 * Sources are listed in ATTRIBUTION.md.
 */
export interface RealWeapon {
  /** Name in the service that flies it, where it differs from the game's own. */
  name?: string;
  /** Kilometres, or null where nothing has been published or a range makes no sense. */
  km: number | null;
  note?: string;
  /** Not confirmed for this country, so the armoury marks it even while its details are folded away. */
  future?: true;
}

const REAL: Record<MunitionCode, RealWeapon> = {
  'AIM-120D': { km: 160 },
  'AIM-260': { km: null, note: 'Range not published. Meant to outreach the AIM-120D' },
  'PL-15': { km: 200, note: 'Estimates run from 200 to 300 km' },
  'PL-17': { km: 400, note: 'Claimed, for radar planes and tankers' },
  METEOR: { km: 200, note: 'Estimates run from 120 to 200 km' },
  'MICA-EM': { km: 80 },
  'R-77M': { km: 190 },
  'R-37M': { km: 300, note: 'Estimates run from 300 to 400 km' },
  'AIM-54A': { km: 135 },
  'AIM-120C-5': { km: 100, note: 'The version in Pakistani service' },
  'R-77': { km: 80 },
  ASTRA: { km: 110 },
  'SD-10': { km: 100, note: 'As the PL-12 that it comes from. Sources run from 70 to 100 km' },

  'AIM-9X': { km: 35, note: 'Estimate' },
  'PL-10': { km: 22, note: 'Estimate' },
  'IRIS-T': { km: 25 },
  'MICA-IR': { km: 80 },
  'R-74M2': { km: 40 },
  'AIM-9M': { km: 18, note: 'Estimate' },
  'R-73E': { km: 30 },
  'PL-5E': { km: 16, note: 'Estimate' },

  'AGM-65G': { km: 27 },
  'GBU-53': { km: 110, note: 'Against a target that stands still' },
  'GBU-31': { km: 28 },
  'AASM-HAMMER': { km: 70 },
  'BRIMSTONE-3': { km: 60 },
  'CM-400AKG': { km: 240, note: 'Up to 400 km has been claimed since 2025' },
  'LS-6': { km: 60 },
  'KH-38MLE': { km: 40, note: 'Export version' },
  'FAB-3000': { km: 50, note: 'Estimate, with the wing kit' },
  'FAB-250': { km: 60, note: 'Estimate, with the wing kit' },
  'KH-555': { km: 2500, note: 'Estimates run from 2,000 to 3,500 km' },
  'H-4': { km: 120 },
  SAAW: { km: 100 },
  B28FI: { km: null, note: 'Falls freely, so it has no range of its own' },

  'AGM-158C': { km: 370, note: 'The maker only says more than 370 km' },
  'YJ-83K': { km: 180 },
  'C-802AK': { km: 180 },
  'EXOCET-AM39': { km: 70 },
  'KH-35U': { km: 260 },
  'BRAHMOS-A': { km: 290, note: 'The maker\'s figure. Newer versions are said to reach 450 to 500 km' },
  'MARTE-ER': { km: 100 },

  'AGM-88G': { km: null, note: 'Range not published. Said to be about twice that of the AGM-88E' },
  'LD-10': { km: 100, note: 'Sources run from 70 to 100 km' },
  'YJ-91': { km: 110, note: 'As the Kh-31P that it comes from' },
  'SPEAR-EW': { km: 140, note: 'As the SPEAR 3 that it comes from' },
  'KH-31PD': { km: 250 },
  'RUDRAM-1': { km: 150, note: 'Sources run from 100 to 250 km' },
};

/** Weapons that a country has in another version, or on other terms, than the game's list. */
const EXPORTS: Record<string, Partial<Record<MunitionCode, RealWeapon>>> = {
  pakistan: {
    'PL-15': { km: 200, note: 'As China flies it. Published sources mostly name the export PL-15E, 145 km' },
    'PL-17': { km: 400, future: true, note: 'Possible future fit, under the wings: too long for the bays, and no sale to Pakistan announced. Claimed range, for radar planes and tankers' },
    'PL-10': { name: 'PL-10E', km: 22, note: 'Export version. Estimate' },
  },
};

/** The real weapon behind a code, as the given side has it. */
export function realWeapon(code: MunitionCode, user = ''): Required<Pick<RealWeapon, 'name' | 'km'>> & RealWeapon {
  const w = EXPORTS[user]?.[code] ?? REAL[code];
  return { ...w, name: w.name ?? MUNITION_REGISTRY[code].shortHud };
}

/** The first word of a name, for the narrow row in flight. The common Western and Chinese prefixes are left out. */
export const rowName = (name: string): string => name.replace(/^(AIM|AGM|GBU|KH|PL)-/, '').replace(/ .*/, '');

const km = (n: number): string => `${n.toLocaleString('en-US')} km`;

/** "145 km", or a word where there is no figure. */
export const realRange = (w: RealWeapon): string => (w.km === null ? 'no figure' : km(w.km));

/** One line for the armoury: what it is in reality, and how far it goes here. */
export function weaponFacts(code: MunitionCode, user = ''): string {
  const w = realWeapon(code, user);
  const here = `${km(MUNITION_REGISTRY[code].maxRangeKm)} on the game's smaller maps`;
  return [w.km === null ? null : `Real range ${km(w.km)}`, w.note, here].filter(Boolean).join('. ') + '.';
}
