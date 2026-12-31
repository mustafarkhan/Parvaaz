import type { AircraftId, CustomLoadoutSelection, MunitionCode } from '../types/sim';

type Arms = Record<keyof CustomLoadoutSelection, MunitionCode[]>;
interface Armed {
  id: AircraftId;
  compatibleWeapons: Arms;
  defaultWeapons: CustomLoadoutSelection;
}

/**
 * What a country really hangs on a jet, where it differs from the jet's usual list. The first of each row is the default.
 * Sources are in ATTRIBUTION.md. Every jet in the game has four kinds of weapon, so some rows are stand-ins: no
 * long-range missile is known on Pakistan's Mirages, and no anti-radar missile on them, its F-16s or India's Tejas.
 * The PL-17 on Pakistan's J-35AE and LDMF is a possible future fit, for use against radar planes.
 */
const ARMS: Partial<Record<AircraftId, Record<string, Partial<Arms>>>> = {
  su30: { india: { slot1: ['ASTRA', 'R-77'], slot2: ['R-73E'], slot3: ['SAAW', 'BRAHMOS-A', 'FAB-250'], slot4: ['RUDRAM-1', 'KH-31PD'] } },
  tejas: { india: { slot1: ['ASTRA'], slot2: ['R-73E'], slot3: ['AASM-HAMMER', 'FAB-250'], slot4: ['RUDRAM-1'] } },
  mig29: { india: { slot1: ['R-77'], slot2: ['R-73E'], slot3: ['FAB-250', 'KH-35U'] } },
  mig21: { india: { slot1: ['R-77'], slot2: ['R-73E'], slot3: ['FAB-250'] } },
  jf17: { pakistan: { slot3: ['CM-400AKG', 'LS-6', 'H-4', 'C-802AK'] } },
  f16: { pakistan: { slot1: ['AIM-120C-5'], slot2: ['AIM-9M'], slot3: ['AGM-65G', 'GBU-31'] } },
  f16a: { pakistan: { slot1: ['AIM-120C-5'], slot2: ['AIM-9M'], slot3: ['AGM-65G', 'GBU-31'] } },
  j35: { pakistan: { slot1: ['PL-15', 'PL-17'] } },
  ldmf: { pakistan: { slot1: ['PL-15', 'PL-17'] } },
  mirage5: { pakistan: { slot1: ['SD-10'], slot2: ['AIM-9M'], slot3: ['H-4', 'EXOCET-AM39'], slot4: ['LD-10'] } },
};

/** The jet with the weapons that this country gives it. */
export function armsIn<T extends Armed>(spec: T, nation: string): T {
  const arms = ARMS[spec.id]?.[nation];
  if (!arms) return spec;
  const compatibleWeapons = { ...spec.compatibleWeapons, ...arms };
  const first = Object.fromEntries(Object.entries(arms).map(([slot, row]) => [slot, row[0]]));
  return { ...spec, compatibleWeapons, defaultWeapons: { ...spec.defaultWeapons, ...first } };
}

/** A full loadout for the jet: what was asked for where it fits, else the usual weapon, else the first of the row. */
export function pickArms(jet: Pick<Armed, 'compatibleWeapons' | 'defaultWeapons'>, wanted: Partial<CustomLoadoutSelection> = {}): CustomLoadoutSelection {
  const pick = (slot: keyof CustomLoadoutSelection): MunitionCode => {
    const row = jet.compatibleWeapons[slot];
    const ask = wanted[slot];
    if (ask && row.includes(ask)) return ask;
    return row.includes(jet.defaultWeapons[slot]) ? jet.defaultWeapons[slot] : row[0];
  };
  return { slot1: pick('slot1'), slot2: pick('slot2'), slot3: pick('slot3'), slot4: pick('slot4') };
}
