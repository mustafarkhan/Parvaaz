export type DifficultyId = 'amateur' | 'real' | 'battlespace';

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  summary: string;
  /** Share of a warhead's damage that reaches the player's airframe. */
  damageTaken: number;
  /** How much of each hit goes into engines, wings, controls and radar. */
  systemsDamage: number;
  /** Whether touching the ground at a shallow angle can be survived. */
  forgivingGround: boolean;
  overstress: boolean;
  /** Automatic ground collision avoidance: every jet, only jets that carry it in service, or none. */
  groundAvoidance: 'all' | 'fitted' | 'none';
  /** Spare jets before the mission is lost. */
  spares: number;
  rearm: 'anywhere' | 'clear' | 'home';
  /** Multiplies the pause between enemy shots. */
  enemyPause: number;
  enemyTurn: number;
  /** Distance at which an enemy pilot starts defending against a missile. */
  enemyEvadeAtM: number;
  /** Chance per second that a beaming enemy slips out of a radar missile's view. */
  enemyNotch: number;
  /** Multiplies the kill chance of ship and vehicle guns against incoming weapons, and radar shutdowns against anti-radiation missiles. */
  enemyShield: number;
  /** Scatter of anti-aircraft gunfire. Lower is more accurate. */
  gunScatter: number;
  /** Chance multiplier for enemy flares and chaff against the player's missiles. */
  enemyDecoys: number;
  /** Chance multiplier for the player's own flares and chaff. */
  playerDecoys: number;
  enemyMissileG: number;
  /** How exactly the player must fly across a radar missile's path to disappear from it. 1 is perfect. */
  notchNeeded: number;
  /** Networked batteries steer their missiles past the notch until this close. */
  networkGuidanceM: number;
  /** Missiles per engagement. */
  salvo: number;
  /** Most missiles that may be in the air against the player at once. */
  maxInbound: number;
  extraFighters: number;
  extraSams: number;
  /** Share of its range at which a battery switches its radar on. Lower means an ambush. */
  radarOnAt: number;
  /** Enemy units that also shoot at the wingman, the AWACS, the drone and friendly ships. */
  attacksAllies: 'none' | 'fighters' | 'everything';
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyProfile> = {
  amateur: {
    id: 'amateur',
    label: 'AMATEUR',
    summary: 'Semi-real. Hits hurt less, one missile at a time, automatic pull-up, unlimited jets. Weapons reload anywhere, by themselves.',
    damageTaken: 0.5,
    systemsDamage: 0.45,
    forgivingGround: true,
    overstress: false,
    groundAvoidance: 'all',
    spares: Infinity,
    rearm: 'anywhere',
    enemyPause: 1.6,
    enemyTurn: 0.75,
    enemyEvadeAtM: 3200,
    enemyNotch: 0,
    enemyShield: 0.6,
    gunScatter: 1.8,
    enemyDecoys: 0.5,
    playerDecoys: 1.7,
    enemyMissileG: 0.75,
    notchNeeded: 0.9,
    networkGuidanceM: Infinity,
    salvo: 1,
    maxInbound: 1,
    extraFighters: 0,
    extraSams: 0,
    radarOnAt: 1.2,
    attacksAllies: 'none',
  },
  real: {
    id: 'real',
    label: 'REAL',
    summary: 'Full damage and fatal crashes. Two spare jets. Reload anywhere with [R].',
    damageTaken: 1,
    systemsDamage: 1,
    forgivingGround: false,
    overstress: true,
    groundAvoidance: 'fitted',
    spares: 2,
    rearm: 'anywhere',
    enemyPause: 1,
    enemyTurn: 1.1,
    enemyEvadeAtM: 6000,
    enemyNotch: 0.16,
    enemyShield: 1,
    gunScatter: 1,
    enemyDecoys: 1.5,
    playerDecoys: 0.75,
    enemyMissileG: 1.05,
    notchNeeded: 0.98,
    networkGuidanceM: 7000,
    salvo: 1,
    maxInbound: 3,
    extraFighters: 0,
    extraSams: 0,
    radarOnAt: 1.2,
    attacksAllies: 'fighters',
  },
  battlespace: {
    id: 'battlespace',
    label: 'BATTLESPACE',
    summary: 'Joined-up air, land, sea, space and jamming. Salvos, radar ambushes, one jet, rearm at home.',
    damageTaken: 1.15,
    systemsDamage: 1.25,
    forgivingGround: false,
    overstress: true,
    groundAvoidance: 'none',
    spares: 0,
    rearm: 'home',
    enemyPause: 0.7,
    enemyTurn: 1.35,
    enemyEvadeAtM: 8500,
    enemyNotch: 0.3,
    enemyShield: 1.35,
    gunScatter: 0.6,
    enemyDecoys: 2.1,
    playerDecoys: 0.5,
    enemyMissileG: 1.25,
    notchNeeded: 0.992,
    networkGuidanceM: 4500,
    salvo: 2,
    maxInbound: 6,
    extraFighters: 2,
    extraSams: 1,
    radarOnAt: 0.85,
    attacksAllies: 'everything',
  },
};
