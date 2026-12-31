import type { AircraftId, WarSide } from '../types/sim';

/**
 * mech: a dish or plate that is turned. pesa: one transmitter, beam steered electronically. aesa: many small
 * transmitters, so the beam jumps at once, is hard to jam and can watch several things together.
 */
export type RadarType = 'mech' | 'pesa' | 'aesa' | 'none';

export interface AircraftRadar {
  /** Where the name in the aircraft list is not the right one for this user. */
  name?: string;
  type: RadarType;
  /** Published range in km against a target of the given size in square metres. Left out where none is published. */
  km?: number;
  m2?: number;
  /** How far to each side it sees, if more than the usual 60 degrees. */
  sideDeg?: number;
  note?: string;
}

const UNKNOWN = 'AESA, TYPE NOT PUBLISHED';

const RADARS: Record<AircraftId, AircraftRadar> = {
  f22: { type: 'aesa' },
  j20: { type: 'aesa' },
  j35: { type: 'aesa', name: UNKNOWN },
  j10c: { type: 'aesa', name: UNKNOWN },
  jf17: { type: 'aesa', km: 170, m2: 5, note: 'About 1,000 transmitters' },
  ldmf: { type: 'aesa', name: UNKNOWN },
  j15: { type: 'mech' },
  j16: { type: 'aesa' },
  h20: { type: 'aesa' },
  h6k: { type: 'mech' },
  rafale: { type: 'aesa' },
  eurofighter: { type: 'aesa', sideDeg: 100, note: 'Turns its antenna to look far to the side' },
  gripen: { type: 'mech', km: 120, m2: 5 },
  mirage2000: { type: 'mech' },
  mirage5: { type: 'mech' },
  mirage4: { type: 'mech', note: 'Maps the ground' },
  f35: { type: 'aesa' },
  f15: { type: 'aesa' },
  f16: { type: 'aesa' },
  f16a: { type: 'mech' },
  f16i: { type: 'aesa' },
  fa18: { type: 'aesa' },
  f14: { type: 'mech', km: 210, m2: 5, sideDeg: 65 },
  a10: { type: 'none', note: 'No radar. It sees with its targeting pod, and through the data link' },
  b2: { type: 'aesa' },
  b1b: { type: 'pesa' },
  b52: { type: 'aesa' },
  kf21: { type: 'aesa' },
  su57: { type: 'aesa', sideDeg: 120, note: 'Extra arrays in the cheeks look to the side' },
  su35: { type: 'pesa', km: 400, m2: 3, sideDeg: 120, note: 'Range in a narrow search ahead. The antenna turns to look aside' },
  su30: { type: 'pesa', km: 140, m2: 5, sideDeg: 70 },
  su30mkm: { type: 'pesa', km: 140, m2: 5, sideDeg: 70 },
  su27: { type: 'mech', km: 100, m2: 3 },
  su34: { type: 'pesa' },
  su25: { type: 'none', note: 'No radar. It sees with its camera and laser, and through the data link' },
  mig29: { type: 'mech', km: 70, m2: 3 },
  mig21: { type: 'mech', km: 57, m2: 5 },
  mig31: { type: 'pesa', km: 400, m2: 20, sideDeg: 70 },
  tejas: { type: 'mech' },
  tu22m: { type: 'mech' },
  tu148: { type: 'mech' },
  tu95: { type: 'mech' },
  tu160: { type: 'mech' },
};

/** The same jet with the radar that a country has put in it. */
const FITTED: Partial<Record<AircraftId, Record<string, AircraftRadar>>> = {
  f16: { pakistan: { name: 'AN/APG-68(V)9', type: 'mech' } },
  tejas: { india: { name: 'EL/M-2052 AESA', type: 'aesa', note: 'Israeli. The Indian Uttam is to follow' } },
  mig29: { india: { name: 'ZHUK-M2E', type: 'mech', km: 120, m2: 5 } },
};

export const radarOf = (id: AircraftId, nation = ''): AircraftRadar => FITTED[id]?.[nation] ?? RADARS[id];

export const RADAR_TYPES: Record<RadarType, { label: string; does: string }> = {
  mech: { label: 'Turning antenna', does: 'Slower to look around, easier to jam, and follows one target at a time once locked.' },
  pesa: { label: 'Electronic scan', does: 'Quick beam from one strong transmitter.' },
  aesa: { label: 'Active array (AESA)', does: 'Fastest look, hard to jam, and keeps watching the others while locked on one.' },
  none: { label: 'No radar', does: 'Relies on the data link and its own cameras.' },
};

/** What the radar can do in the game. 1 is the reference for all factors. */
export interface RadarFit {
  type: RadarType;
  reach: number;
  sideDeg: number;
  /** How often it looks at each target. */
  refresh: number;
  /** Share of jamming that gets through. */
  jam: number;
  /** Share of its looks that go to other targets while it is locked on one. */
  whileLocked: number;
}

const BY_TYPE: Record<RadarType, Omit<RadarFit, 'type' | 'sideDeg'>> = {
  mech: { reach: 0.88, refresh: 0.8, jam: 1.1, whileLocked: 0 },
  pesa: { reach: 1, refresh: 1.1, jam: 1, whileLocked: 0.15 },
  aesa: { reach: 1.08, refresh: 1.35, jam: 0.75, whileLocked: 0.45 },
  none: { reach: 0.35, refresh: 0.7, jam: 1, whileLocked: 0 },
};

/** Published ranges are compared for the same target, and pulled together so that no jet is hopeless. */
export function fitOf(r: AircraftRadar): RadarFit {
  const base = BY_TYPE[r.type];
  const same = r.km ? r.km * (3 / (r.m2 ?? 5)) ** 0.25 : 0;
  const reach = same ? Math.min(1.2, Math.max(0.75, (same / 145) ** 0.4)) : base.reach;
  return { ...base, type: r.type, reach, sideDeg: r.sideDeg ?? 60 };
}

/** "170 km against a fighter-sized target", or a word that there is no figure. */
export const radarRange = (r: AircraftRadar): string =>
  r.type === 'none' ? '' : r.km ? `${r.km} km against a target of ${r.m2 ?? 5} m²` : 'range not published';

/** A radar on the ground that shares its picture with the pilots of its side. */
export interface GroundRadar {
  name: string;
  what: string;
  /** Published range in km. */
  km: number;
  /** Range in the game, in metres, for a target of 1 m². */
  reachM: number;
  /**
   * How much a small echo shortens the range. A quarter is the radar equation. Metre and decimetre waves are bigger
   * than the shapes that hide a stealth jet, so for them it is less.
   */
  echo: number;
  /** It belongs to the long-range battery and is lost with it. */
  battery?: boolean;
}

export interface AirDefenceNet {
  link: string;
  /** For the briefing and the network view. */
  about: string;
  radars: GroundRadar[];
}

/**
 * Both countries join their radars into one picture. Pakistan's are mostly Chinese, as are its batteries and newest
 * fighters; India joins its own radars and Russian batteries through the IACCS. Where they stand is the game's choice.
 */
export const AIR_DEFENCE: Record<WarSide, AirDefenceNet> = {
  pakistan: {
    link: 'LINK-17',
    about: 'Chinese-made radars, batteries and fighters share one picture.',
    radars: [
      { name: 'YLC-8E', what: 'Chinese UHF radar, made to see stealth jets', km: 500, reachM: 42000, echo: 0.12 },
      { name: 'HQ-9BE RADAR', what: 'Chinese radar of the long-range battery', km: 260, reachM: 28000, echo: 0.25, battery: true },
    ],
  },
  india: {
    link: 'IACCS',
    about: 'Indian radars and Russian batteries share one picture.',
    radars: [
      { name: 'ARUDHRA', what: 'Indian S-band radar', km: 400, reachM: 38000, echo: 0.25 },
      { name: 'SURYA', what: 'Indian VHF radar, made to see stealth jets', km: 360, reachM: 30000, echo: 0.12 },
      { name: 'S-400 RADAR', what: 'Russian radar of the long-range battery', km: 600, reachM: 34000, echo: 0.25, battery: true },
    ],
  },
};
