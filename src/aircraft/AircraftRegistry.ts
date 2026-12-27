import {
  AircraftId,
  CoalitionId,
  CockpitStyle,
  CustomLoadoutSelection,
  MunitionCode,
} from '../types/sim';

export interface NozzleOffset {
  x: number;
  y: number;
  z: number;
  radiusScale: number;
}

export interface LoadoutPreset {
  name: string;
  selection: CustomLoadoutSelection;
  countMult?: [number, number, number, number];
}

export interface PlayableAircraftSpec {
  id: AircraftId;
  name: string;
  shortName: string;
  originFlag: string;
  coalition: CoalitionId;
  cockpitStyle: CockpitStyle;
  radarName: string;
  ewSuiteName: string;
  ewPowerRating: number; // 0.6..1.35 ECM/ECCM strength
  roleTag: string;
  description: string;
  glbUrl: string;
  scale: number;
  isMeterNativeGlb?: boolean;
  zOffset: number;
  yOffset: number;
  wingspanHalfM: number;
  cockpitEye: [number, number, number];
  /** The airframe model's own cockpit is unusable from the pilot's seat, so the built one is shown alone. */
  builtCockpit?: boolean;
  chaseDistanceM: number;
  nozzles: NozzleOffset[];
  afterburnerEnabled: boolean;
  hasThrustVectoring: boolean;
  milThrustMult: number;
  abThrustMult: number;
  rollRateMult: number;
  pitchRateMult: number;
  maxHp: number;
  gunLabel: string;
  gunFreqHz: number;
  gunDamage: number;
  gunAmmo: number;
  loadout: {
    aim120: number;
    aim9x: number;
    agm88: number;
    agm65: number;
    flares: number;
  };
  defaultWeapons: CustomLoadoutSelection;
  compatibleWeapons: {
    slot1: MunitionCode[];
    slot2: MunitionCode[];
    slot3: MunitionCode[];
    slot4: MunitionCode[];
  };
  presets: LoadoutPreset[];
  stats: {
    speed: number;
    mobility: number;
    stealth: number;
    airToAir: number;
    airToGnd: number;
    ew: number;
  };
  hudPlanform: Array<[number, number]>;
}

export const PLAYABLE_AIRCRAFT: Record<AircraftId, PlayableAircraftSpec> = {
  f22: {
    id: 'f22',
    name: 'F-22A RAPTOR',
    shortName: 'F-22A',
    originFlag: 'USA',
    coalition: 'us_nato',
    cockpitStyle: 'panoramic_5gen',
    radarName: 'AN/APG-77(V)1 AESA',
    ewSuiteName: 'AN/ALR-94 ESM/DECM',
    ewPowerRating: 1.22,
    roleTag: '5TH-GEN STEALTH AIR DOMINANCE',
    description:
      'Supercruising 5th-gen air-dominance fighter with ±20° 2D thrust-vectoring F119 engines, LPI AN/APG-77 AESA, and internal AIM-260 / AIM-120D bays.',
    glbUrl: '/models/f-22.glb',
    scale: 0.104,
    zOffset: 4.15,
    yOffset: -0.25,
    wingspanHalfM: 6.95,
    cockpitEye: [0, 0.91, -5.62],
    chaseDistanceM: 14.2,
    nozzles: [
      { x: -0.71, y: 0.12, z: 7.92, radiusScale: 1.0 },
      { x: 0.71, y: 0.12, z: 7.92, radiusScale: 1.0 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: true,
    milThrustMult: 1.08,
    abThrustMult: 1.06,
    rollRateMult: 1.06,
    pitchRateMult: 1.12,
    maxHp: 115,
    gunLabel: 'M61A2 20MM',
    gunFreqHz: 102,
    gunDamage: 30,
    gunAmmo: 480,
    loadout: { aim120: 6, aim9x: 2, agm88: 2, agm65: 4, flares: 40 },
    defaultWeapons: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' },
    compatibleWeapons: {
      slot1: ['AIM-120D', 'AIM-260'],
      slot2: ['AIM-9X'],
      slot3: ['GBU-39', 'AGM-65G'],
      slot4: ['AGM-88G'],
    },
    presets: [
      { name: 'STEALTH CAP', selection: { slot1: 'AIM-260', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' }, countMult: [1.34, 1, 1, 1] },
      { name: 'MULTIROLE', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' } },
      { name: 'DEAD/SEAD', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' }, countMult: [1, 1, 1, 2] },
    ],
    stats: { speed: 96, mobility: 98, stealth: 99, airToAir: 100, airToGnd: 76, ew: 94 },
    hudPlanform: [
      [0, -1.0], [0.16, -0.55], [0.22, -0.25], [0.88, 0.28], [0.88, 0.45],
      [0.24, 0.56], [0.46, 0.84], [0.44, 0.95], [0.15, 0.92], [0.08, 0.82],
      [-0.08, 0.82], [-0.15, 0.92], [-0.44, 0.95], [-0.46, 0.84], [-0.24, 0.56],
      [-0.88, 0.45], [-0.88, 0.28], [-0.22, -0.25], [-0.16, -0.55],
    ],
  },

  j20: {
    id: 'j20',
    name: 'CHENGDU J-20A MIGHTY DRAGON',
    shortName: 'J-20A',
    originFlag: 'CHN',
    coalition: 'eastern_dragon',
    cockpitStyle: 'panoramic_5gen',
    radarName: 'TYPE 1475 KLJ-5 AESA',
    ewSuiteName: 'EORD-31 + INTEGRATED GaN EW',
    ewPowerRating: 1.25,
    roleTag: '5TH-GEN STEALTH BVR & C4ISR HUNTER',
    description:
      'Long-range 5th-gen canard-delta stealth interceptor equipped with Type 1475 GaN AESA, dual-pulse PL-15 / PL-17 missiles, and EOTS/DAS sensor fusion.',
    glbUrl: '/models/j-20.glb?v=3',
    scale: 1.0,
    isMeterNativeGlb: true,
    zOffset: 0,
    yOffset: 0,
    wingspanHalfM: 6.5,
    builtCockpit: true,
    cockpitEye: [0, 1.04, -6.05],
    chaseDistanceM: 15.0,
    nozzles: [
      { x: -0.66, y: 0.04, z: 10.30, radiusScale: 1.02 },
      { x: 0.66, y: 0.04, z: 10.30, radiusScale: 1.02 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: true,
    milThrustMult: 1.07,
    abThrustMult: 1.08,
    rollRateMult: 1.05,
    pitchRateMult: 1.10,
    maxHp: 120,
    gunLabel: 'TYPE 23-3 23MM',
    gunFreqHz: 94,
    gunDamage: 32,
    gunAmmo: 420,
    loadout: { aim120: 6, aim9x: 2, agm88: 4, agm65: 4, flares: 42 },
    defaultWeapons: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'YJ-91' },
    compatibleWeapons: {
      slot1: ['PL-15', 'PL-17'],
      slot2: ['PL-10'],
      slot3: ['LS-6', 'CM-400AKG'],
      slot4: ['YJ-91', 'LD-10'],
    },
    presets: [
      { name: 'DRAGON BVR', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'YJ-91' }, countMult: [1.34, 1, 1, 1] },
      { name: 'AWACS/IADS KILLER', selection: { slot1: 'PL-17', slot2: 'PL-10', slot3: 'CM-400AKG', slot4: 'YJ-91' } },
      { name: 'SEAD SWEEP', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'LD-10' }, countMult: [1, 1, 1, 1.5] },
    ],
    stats: { speed: 97, mobility: 94, stealth: 96, airToAir: 100, airToGnd: 84, ew: 96 },
    hudPlanform: [
      [0, -1.0], [0.14, -0.58], [0.42, -0.28], [0.42, -0.18], [0.18, -0.16],
      [0.86, 0.42], [0.86, 0.58], [0.26, 0.64], [0.38, 0.90], [0.28, 0.98],
      [0.10, 0.88], [-0.10, 0.88], [-0.28, 0.98], [-0.38, 0.90], [-0.26, 0.64],
      [-0.86, 0.58], [-0.86, 0.42], [-0.18, -0.16], [-0.42, -0.18], [-0.42, -0.28], [-0.14, -0.58],
    ],
  },

  j35: {
    id: 'j35',
    name: 'SHENYANG J-35A GYRFALCON',
    shortName: 'J-35A',
    originFlag: 'CHN',
    coalition: 'eastern_dragon',
    cockpitStyle: 'panoramic_5gen',
    radarName: 'KLJ-7A+ GaN AESA',
    ewSuiteName: 'DIEWS-35 INTEGRATED EW',
    ewPowerRating: 1.24,
    roleTag: '5TH-GEN TWIN-ENGINE STEALTH MULTIROLE',
    description:
      'Sleek twin-WS-19 5th-gen stealth strike & air-superiority fighter with ultra-low frontal RCS, panoramic glass avionics, and PL-15 / LD-10 internal bays.',
    glbUrl: '/models/j-35.glb?v=3',
    scale: 0.103,
    isMeterNativeGlb: false,
    zOffset: 2.20,
    yOffset: -0.15,
    wingspanHalfM: 5.75,
    cockpitEye: [0, 0.74, -5.45],
    chaseDistanceM: 13.6,
    nozzles: [
      { x: -0.58, y: -0.02, z: 8.45, radiusScale: 0.95 },
      { x: 0.58, y: -0.02, z: 8.45, radiusScale: 0.95 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 1.02,
    abThrustMult: 1.03,
    rollRateMult: 1.12,
    pitchRateMult: 1.04,
    maxHp: 112,
    gunLabel: 'GSh-23L 23MM',
    gunFreqHz: 94,
    gunDamage: 31,
    gunAmmo: 400,
    loadout: { aim120: 6, aim9x: 2, agm88: 4, agm65: 4, flares: 40 },
    defaultWeapons: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'LD-10' },
    compatibleWeapons: {
      slot1: ['PL-15'],
      slot2: ['PL-10'],
      slot3: ['LS-6', 'CM-400AKG', 'YJ-83K'],
      slot4: ['LD-10', 'YJ-91'],
    },
    presets: [
      { name: 'STEALTH MULTI', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'LD-10' } },
      { name: 'MARITIME/IADS', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'CM-400AKG', slot4: 'YJ-91' } },
      { name: 'MARITIME STRIKE', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'YJ-83K', slot4: 'LD-10' } },
    ],
    stats: { speed: 91, mobility: 91, stealth: 97, airToAir: 94, airToGnd: 92, ew: 95 },
    hudPlanform: [
      [0, -0.96], [0.16, -0.50], [0.84, 0.20], [0.84, 0.40], [0.24, 0.50],
      [0.52, 0.82], [0.46, 0.96], [0.14, 0.86], [-0.14, 0.86], [-0.46, 0.96],
      [-0.52, 0.82], [-0.24, 0.50], [-0.84, 0.40], [-0.84, 0.20], [-0.16, -0.50],
    ],
  },

  j10c: {
    id: 'j10c',
    name: 'CHENGDU J-10C VIGOROUS DRAGON',
    shortName: 'J-10C',
    originFlag: 'CHN/PAK',
    coalition: 'eastern_dragon',
    cockpitStyle: 'canard_3mfd',
    radarName: 'CANTED GaN AESA RADAR',
    ewSuiteName: 'KG600 ACTIVE DRFM JAMMER POD',
    ewPowerRating: 1.26,
    roleTag: '4.5-GEN DSI CANARD-DELTA & EW HUNTER',
    description:
      'Razor-agile DSI canard-delta fighter armed with PL-15 BVR, PL-10 HOBS dogfight missiles, YJ-91 supersonic ARMs, and the potent KG600 DRFM jamming pod.',
    glbUrl: '/models/j-10c.glb?v=3',
    scale: 1.0,
    isMeterNativeGlb: true,
    zOffset: 0,
    yOffset: 0,
    wingspanHalfM: 4.9,
    builtCockpit: true,
    cockpitEye: [0, 0.85, -3.35],
    chaseDistanceM: 13.0,
    nozzles: [{ x: 0, y: 0.10, z: 7.15, radiusScale: 1.14 }],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 0.98,
    abThrustMult: 1.01,
    rollRateMult: 1.25,
    pitchRateMult: 1.18,
    maxHp: 102,
    gunLabel: 'GSh-23L 23MM',
    gunFreqHz: 94,
    gunDamage: 30,
    gunAmmo: 440,
    loadout: { aim120: 4, aim9x: 2, agm88: 4, agm65: 4, flares: 42 },
    defaultWeapons: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'YJ-91' },
    compatibleWeapons: {
      slot1: ['PL-15'],
      slot2: ['PL-10'],
      slot3: ['LS-6', 'CM-400AKG', 'YJ-83K'],
      slot4: ['YJ-91', 'LD-10'],
    },
    presets: [
      { name: 'AIR SUPERIORITY', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'LD-10' }, countMult: [1.5, 2, 0.5, 1] },
      { name: 'KG600 SEAD HUNTER', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'CM-400AKG', slot4: 'YJ-91' }, countMult: [1, 1, 1, 1.5] },
      { name: 'MARITIME STRIKE', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'YJ-83K', slot4: 'YJ-91' } },
    ],
    stats: { speed: 90, mobility: 97, stealth: 64, airToAir: 93, airToGnd: 86, ew: 95 },
    hudPlanform: [
      [0, -0.98], [0.12, -0.52], [0.38, -0.25], [0.38, -0.15], [0.14, -0.12],
      [0.82, 0.52], [0.82, 0.68], [0.14, 0.72], [0.12, 0.94], [-0.12, 0.94],
      [-0.14, 0.72], [-0.82, 0.68], [-0.82, 0.52], [-0.14, -0.12], [-0.38, -0.15], [-0.38, -0.25], [-0.12, -0.52],
    ],
  },

  jf17: {
    id: 'jf17',
    name: 'PAC/CAC JF-17C BLOCK III THUNDER',
    shortName: 'JF-17C',
    originFlag: 'PAK/CHN',
    coalition: 'eastern_dragon',
    cockpitStyle: 'canard_3mfd',
    radarName: 'KLJ-7A AIR-COOLED AESA',
    ewSuiteName: 'KG600 / BLOCK-III FIN-TOP DASS',
    ewPowerRating: 1.16,
    roleTag: '4.5-GEN AESA MULTIROLE & STANDOFF STRIKE',
    description:
      'Combat-proven lightweight 4.5-gen AESA fighter integrating PL-15E BVR, HMD-sighted PL-10E, LD-10 anti-radiation missiles, and Mach 4.5 CM-400AKG standoff wreckers.',
    glbUrl: '/models/jf-17.glb?v=3',
    scale: 1.0,
    isMeterNativeGlb: true,
    zOffset: 0,
    yOffset: 0,
    wingspanHalfM: 4.75,
    builtCockpit: true,
    cockpitEye: [0, 0.86, -4.15],
    chaseDistanceM: 12.5,
    nozzles: [{ x: 0, y: 0.08, z: 6.62, radiusScale: 1.06 }],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 0.91,
    abThrustMult: 0.95,
    rollRateMult: 1.22,
    pitchRateMult: 1.08,
    maxHp: 98,
    gunLabel: 'GSh-23-2 23MM',
    gunFreqHz: 94,
    gunDamage: 30,
    gunAmmo: 400,
    loadout: { aim120: 4, aim9x: 2, agm88: 4, agm65: 4, flares: 38 },
    defaultWeapons: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'CM-400AKG', slot4: 'LD-10' },
    compatibleWeapons: {
      slot1: ['PL-15'],
      slot2: ['PL-10'],
      slot3: ['CM-400AKG', 'LS-6', 'C-802AK'],
      slot4: ['LD-10'],
    },
    presets: [
      { name: 'THUNDER S-400 BUSTER', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'CM-400AKG', slot4: 'LD-10' } },
      { name: 'BLOCK III CAP', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'LS-6', slot4: 'LD-10' }, countMult: [1.5, 1, 1, 1] },
      { name: 'MARITIME STRIKE', selection: { slot1: 'PL-15', slot2: 'PL-10', slot3: 'C-802AK', slot4: 'LD-10' } },
    ],
    stats: { speed: 85, mobility: 91, stealth: 58, airToAir: 90, airToGnd: 93, ew: 89 },
    hudPlanform: [
      [0, -0.96], [0.13, -0.46], [0.22, -0.22], [0.84, 0.16], [0.84, 0.34],
      [0.18, 0.40], [0.46, 0.80], [0.42, 0.94], [0.10, 0.88], [-0.10, 0.88],
      [-0.42, 0.94], [-0.46, 0.80], [-0.18, 0.40], [-0.84, 0.34], [-0.84, 0.16], [-0.22, -0.22], [-0.13, -0.46],
    ],
  },

  rafale: {
    id: 'rafale',
    name: 'DASSAULT RAFALE F4 OMNIROLE',
    shortName: 'RAFALE F4',
    originFlag: 'FRA',
    coalition: 'euro_canard',
    cockpitStyle: 'canard_3mfd',
    radarName: 'THALES RBE2-AA AESA + OSF',
    ewSuiteName: 'THALES SPECTRA ACTIVE CANCELLATION',
    ewPowerRating: 1.34, // Legendary SPECTRA EW suite!
    roleTag: '4.5-GEN OMNIROLE, METEOR & SPECTRA EW',
    description:
      'French twin-M88 close-coupled canard-delta omnirole fighter featuring the elite SPECTRA active-cancellation EW suite, ramjet MBDA Meteor, MICA-NG, and AASM Hammer.',
    glbUrl: '/models/rafale.glb?v=3',
    scale: 0.102,
    isMeterNativeGlb: false,
    zOffset: 2.80,
    yOffset: -0.20,
    wingspanHalfM: 5.45,
    cockpitEye: [0, 0.82, -3.85],
    chaseDistanceM: 13.0,
    nozzles: [
      { x: -0.42, y: -0.06, z: 7.82, radiusScale: 0.90 },
      { x: 0.42, y: -0.06, z: 7.82, radiusScale: 0.90 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 1.02,
    abThrustMult: 1.03,
    rollRateMult: 1.26,
    pitchRateMult: 1.18,
    maxHp: 110,
    gunLabel: 'GIAT 30M791 30MM',
    gunFreqHz: 86,
    gunDamage: 40,
    gunAmmo: 380,
    loadout: { aim120: 6, aim9x: 4, agm88: 4, agm65: 6, flares: 48 },
    defaultWeapons: { slot1: 'METEOR', slot2: 'MICA-IR', slot3: 'AASM-HAMMER', slot4: 'SPEAR-EW' },
    compatibleWeapons: {
      slot1: ['METEOR', 'MICA-EM'],
      slot2: ['MICA-IR'],
      slot3: ['AASM-HAMMER', 'BRIMSTONE-3', 'EXOCET-AM39'],
      slot4: ['SPEAR-EW'],
    },
    presets: [
      { name: 'OMNIROLE F4', selection: { slot1: 'METEOR', slot2: 'MICA-IR', slot3: 'AASM-HAMMER', slot4: 'SPEAR-EW' } },
      { name: 'METEOR CAP', selection: { slot1: 'METEOR', slot2: 'MICA-IR', slot3: 'AASM-HAMMER', slot4: 'SPEAR-EW' }, countMult: [1.34, 1.5, 0.5, 1] },
      { name: 'MARITIME STRIKE', selection: { slot1: 'METEOR', slot2: 'MICA-IR', slot3: 'EXOCET-AM39', slot4: 'SPEAR-EW' } },
    ],
    stats: { speed: 90, mobility: 97, stealth: 74, airToAir: 97, airToGnd: 96, ew: 100 },
    hudPlanform: [
      [0, -0.96], [0.14, -0.50], [0.38, -0.24], [0.38, -0.14], [0.18, -0.10],
      [0.86, 0.48], [0.86, 0.66], [0.18, 0.72], [0.12, 0.92], [-0.12, 0.92],
      [-0.18, 0.72], [-0.86, 0.66], [-0.86, 0.48], [-0.18, -0.10], [-0.38, -0.14], [-0.38, -0.24], [-0.14, -0.50],
    ],
  },

  eurofighter: {
    id: 'eurofighter',
    name: 'EUROFIGHTER TYPHOON TRANCHE 4',
    shortName: 'TYPHOON T4',
    originFlag: 'EUR',
    coalition: 'euro_canard',
    cockpitStyle: 'canard_3mfd',
    radarName: 'ECRS MK2 CAPTOR-E GaN AESA',
    ewSuiteName: 'PRAETORIAN DASS + ELECTRONIC ATTACK',
    ewPowerRating: 1.30,
    roleTag: 'HIGH-ALTITUDE MACH 2.3 METEOR INTERCEPTOR',
    description:
      'High-thrust twin-EJ200 delta-canard air-superiority fighter with swashplate Captor-E electronic-attack AESA, Praetorian wingtip ECM pods, MBDA Meteor, IRIS-T, and Brimstone 3.',
    glbUrl: '/models/eurofighter.glb?v=3',
    scale: 0.102,
    isMeterNativeGlb: false,
    zOffset: 2.80,
    yOffset: -0.20,
    wingspanHalfM: 5.48,
    cockpitEye: [0, 0.94, -4.05],
    chaseDistanceM: 13.4,
    nozzles: [
      { x: -0.46, y: -0.05, z: 8.15, radiusScale: 0.94 },
      { x: 0.46, y: -0.05, z: 8.15, radiusScale: 0.94 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 1.08,
    abThrustMult: 1.12,
    rollRateMult: 1.24,
    pitchRateMult: 1.16,
    maxHp: 112,
    gunLabel: 'MAUSER BK-27 27MM',
    gunFreqHz: 82,
    gunDamage: 38,
    gunAmmo: 360,
    loadout: { aim120: 6, aim9x: 2, agm88: 4, agm65: 6, flares: 46 },
    defaultWeapons: { slot1: 'METEOR', slot2: 'IRIS-T', slot3: 'BRIMSTONE-3', slot4: 'SPEAR-EW' },
    compatibleWeapons: {
      slot1: ['METEOR', 'AIM-120D'],
      slot2: ['IRIS-T', 'AIM-9X'],
      slot3: ['BRIMSTONE-3', 'AASM-HAMMER', 'MARTE-ER'],
      slot4: ['SPEAR-EW', 'AGM-88G'],
    },
    presets: [
      { name: 'METEOR QRA', selection: { slot1: 'METEOR', slot2: 'IRIS-T', slot3: 'BRIMSTONE-3', slot4: 'SPEAR-EW' } },
      { name: 'ECR SEAD', selection: { slot1: 'METEOR', slot2: 'IRIS-T', slot3: 'BRIMSTONE-3', slot4: 'AGM-88G' }, countMult: [1, 1, 1, 1.5] },
      { name: 'MARITIME STRIKE', selection: { slot1: 'METEOR', slot2: 'IRIS-T', slot3: 'MARTE-ER', slot4: 'SPEAR-EW' } },
    ],
    stats: { speed: 97, mobility: 96, stealth: 65, airToAir: 98, airToGnd: 91, ew: 97 },
    hudPlanform: [
      [0, -0.98], [0.28, -0.70], [0.28, -0.62], [0.12, -0.58], [0.14, -0.18],
      [0.88, 0.56], [0.88, 0.72], [0.16, 0.74], [0.14, 0.94], [-0.14, 0.94],
      [-0.16, 0.74], [-0.88, 0.72], [-0.88, 0.56], [-0.14, -0.18], [-0.12, -0.58], [-0.28, -0.62], [-0.28, -0.70],
    ],
  },

  f35: {
    id: 'f35',
    name: 'F-35A LIGHTNING II BLOCK 4',
    shortName: 'F-35A',
    originFlag: 'USA',
    coalition: 'us_nato',
    cockpitStyle: 'panoramic_5gen',
    radarName: 'AN/APG-85 GaN AESA',
    ewSuiteName: 'AN/ASQ-239 BARRACUDA EW',
    ewPowerRating: 1.32,
    roleTag: '5TH-GEN NCW SENSOR-FUSION & DEAD/SEAD',
    description:
      'Network-centric stealth strike quarterback with AN/ASQ-239 Barracuda electronic attack, EOTS/DAS targeting, AIM-120D/260, and internal AGM-88G AARGM-ER bays.',
    glbUrl: '/models/f-35.glb',
    scale: 0.103,
    zOffset: 2.2,
    yOffset: -0.15,
    wingspanHalfM: 6.65,
    builtCockpit: true,
    cockpitEye: [0, 0.74, -5.05],
    chaseDistanceM: 13.4,
    nozzles: [{ x: 0, y: -0.02, z: 7.15, radiusScale: 1.28 }],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 0.96,
    abThrustMult: 0.98,
    rollRateMult: 0.98,
    pitchRateMult: 0.97,
    maxHp: 115,
    gunLabel: 'GAU-22/A 25MM',
    gunFreqHz: 88,
    gunDamage: 36,
    gunAmmo: 360,
    loadout: { aim120: 4, aim9x: 2, agm88: 4, agm65: 6, flares: 42 },
    defaultWeapons: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' },
    compatibleWeapons: {
      slot1: ['AIM-120D', 'AIM-260', 'METEOR'],
      slot2: ['AIM-9X'],
      slot3: ['GBU-39', 'AGM-65G', 'AGM-158C'],
      slot4: ['AGM-88G', 'SPEAR-EW'],
    },
    presets: [
      { name: 'BLOCK 4 DEAD', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' } },
      { name: 'BEAST MODE', selection: { slot1: 'AIM-260', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' }, countMult: [1.5, 1, 1.34, 1.5] },
      { name: 'MARITIME STRIKE', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-158C', slot4: 'AGM-88G' } },
    ],
    stats: { speed: 84, mobility: 85, stealth: 98, airToAir: 91, airToGnd: 98, ew: 99 },
    hudPlanform: [
      [0, -0.95], [0.18, -0.48], [0.85, 0.22], [0.85, 0.42], [0.24, 0.52],
      [0.48, 0.84], [0.44, 0.96], [0.14, 0.88], [0, 0.82], [-0.14, 0.88],
      [-0.44, 0.96], [-0.48, 0.84], [-0.24, 0.52], [-0.85, 0.42], [-0.85, 0.22], [-0.18, -0.48],
    ],
  },

  su57: {
    id: 'su57',
    name: 'SUKHOI SU-57 FELON',
    shortName: 'SU-57',
    originFlag: 'RUS',
    coalition: 'russian_vks',
    cockpitStyle: 'russian_3mfd',
    radarName: 'N036 BYELKA 5-ARRAY AESA',
    ewSuiteName: 'L402 HIMALAYAS + DIRCM',
    ewPowerRating: 1.24,
    roleTag: '5TH-GEN 3D-TVC SUPER-MANEUVERABLE',
    description:
      'Russian 5th-gen fighter with 3D thrust-vectoring AL-41F1 engines, cheek-mounted X/L-band N036 radars, L402 Himalayas EW, R-77M/R-37M, and Kh-31PD.',
    glbUrl: '/models/su-57.glb',
    scale: 0.103,
    zOffset: 1.45,
    yOffset: -0.15,
    wingspanHalfM: 7.2,
    cockpitEye: [0, 0.93, -5.35],
    chaseDistanceM: 14.5,
    nozzles: [
      { x: -1.42, y: 0.04, z: 8.65, radiusScale: 1.05 },
      { x: 1.42, y: 0.04, z: 8.65, radiusScale: 1.05 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: true,
    milThrustMult: 1.06,
    abThrustMult: 1.08,
    rollRateMult: 1.08,
    pitchRateMult: 1.16,
    maxHp: 118,
    gunLabel: 'GSh-30-1 30MM',
    gunFreqHz: 78,
    gunDamage: 42,
    gunAmmo: 360,
    loadout: { aim120: 6, aim9x: 2, agm88: 4, agm65: 4, flares: 44 },
    defaultWeapons: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' },
    compatibleWeapons: {
      slot1: ['R-77M', 'R-37M'],
      slot2: ['R-74M2'],
      slot3: ['KH-38MLE', 'KH-35U'],
      slot4: ['KH-31PD'],
    },
    presets: [
      { name: 'FELON MULTI', selection: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' } },
      { name: 'AXEHEAD BVR', selection: { slot1: 'R-37M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' } },
      { name: 'MARITIME STRIKE', selection: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-35U', slot4: 'KH-31PD' } },
    ],
    stats: { speed: 95, mobility: 100, stealth: 88, airToAir: 96, airToGnd: 86, ew: 93 },
    hudPlanform: [
      [0, -1.0], [0.16, -0.52], [0.32, -0.22], [0.88, 0.26], [0.88, 0.44],
      [0.28, 0.52], [0.48, 0.84], [0.42, 0.96], [0.16, 0.92], [-0.16, 0.92],
      [-0.42, 0.96], [-0.48, 0.84], [-0.28, 0.52], [-0.88, 0.44], [-0.88, 0.26],
      [-0.32, -0.22], [-0.16, -0.52],
    ],
  },

  su35: {
    id: 'su35',
    name: 'SUKHOI SU-35S FLANKER-E',
    shortName: 'SU-35S',
    originFlag: 'RUS',
    coalition: 'russian_vks',
    cockpitStyle: 'russian_3mfd',
    radarName: 'N035 IRBIS-E 20KW PESA',
    ewSuiteName: 'L175M KHIBINY-M WINGTIP ECM',
    ewPowerRating: 1.18,
    roleTag: '4++ GEN 3D-TVC COBRA DOGFIGHTER',
    description:
      'Extreme post-stall maneuverability air-superiority fighter with 3D TVC AL-41F1S engines, high-power Irbis-E radar, Khibiny-M wingtip jammers, and 12 hardpoints.',
    glbUrl: '/models/su-35.glb',
    scale: 0.102,
    zOffset: 3.0,
    yOffset: -0.18,
    wingspanHalfM: 7.35,
    cockpitEye: [0, 1.40, -5.62],
    chaseDistanceM: 15.0,
    nozzles: [
      { x: -0.74, y: 0.02, z: 9.2, radiusScale: 1.04 },
      { x: 0.74, y: 0.02, z: 9.2, radiusScale: 1.04 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: true,
    milThrustMult: 1.05,
    abThrustMult: 1.09,
    rollRateMult: 1.06,
    pitchRateMult: 1.20,
    maxHp: 124,
    gunLabel: 'GSh-30-1 30MM',
    gunFreqHz: 78,
    gunDamage: 42,
    gunAmmo: 400,
    loadout: { aim120: 8, aim9x: 4, agm88: 4, agm65: 4, flares: 54 },
    defaultWeapons: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' },
    compatibleWeapons: {
      slot1: ['R-77M', 'R-37M'],
      slot2: ['R-74M2'],
      slot3: ['KH-38MLE', 'KH-35U'],
      slot4: ['KH-31PD'],
    },
    presets: [
      { name: 'FLANKER CAP', selection: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' } },
      { name: 'LONG-RANGE R-37M', selection: { slot1: 'R-37M', slot2: 'R-74M2', slot3: 'KH-38MLE', slot4: 'KH-31PD' } },
      { name: 'MARITIME STRIKE', selection: { slot1: 'R-77M', slot2: 'R-74M2', slot3: 'KH-35U', slot4: 'KH-31PD' } },
    ],
    stats: { speed: 94, mobility: 100, stealth: 48, airToAir: 94, airToGnd: 84, ew: 90 },
    hudPlanform: [
      [0, -1.0], [0.14, -0.52], [0.24, -0.24], [0.86, 0.28], [0.86, 0.44],
      [0.24, 0.50], [0.46, 0.86], [0.40, 0.98], [0.12, 0.92], [-0.12, 0.92],
      [-0.40, 0.98], [-0.46, 0.86], [-0.24, 0.50], [-0.86, 0.44], [-0.86, 0.28],
      [-0.24, -0.24], [-0.14, -0.52],
    ],
  },

  f15: {
    id: 'f15',
    name: 'F-15EX EAGLE II',
    shortName: 'F-15EX',
    originFlag: 'USA',
    coalition: 'us_nato',
    cockpitStyle: 'us_4gen_3mfd',
    radarName: 'AN/APG-82(V)1 AESA',
    ewSuiteName: 'AN/ALQ-250 EPAWSS ACTIVE EW',
    ewPowerRating: 1.28,
    roleTag: 'MACH 2.5 MISSILE TRUCK & EPAWSS EW',
    description:
      'Mach 2.5 heavy air-superiority & deep-strike truck equipped with AN/ALQ-250 EPAWSS electronic warfare and massive 22-station AIM-120D/260 & AARGM-ER capacity.',
    glbUrl: '/models/f-15.glb',
    scale: 0.102,
    zOffset: 4.45,
    yOffset: -0.25,
    wingspanHalfM: 6.6,
    cockpitEye: [0, 0.96, -5.20],
    chaseDistanceM: 14.8,
    nozzles: [
      { x: -0.62, y: 0.04, z: 8.85, radiusScale: 0.96 },
      { x: 0.62, y: 0.04, z: 8.85, radiusScale: 0.96 },
    ],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 1.1,
    abThrustMult: 1.16,
    rollRateMult: 0.96,
    pitchRateMult: 0.95,
    maxHp: 132,
    gunLabel: 'M61A1 20MM',
    gunFreqHz: 102,
    gunDamage: 30,
    gunAmmo: 940,
    loadout: { aim120: 10, aim9x: 4, agm88: 4, agm65: 6, flares: 54 },
    defaultWeapons: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' },
    compatibleWeapons: {
      slot1: ['AIM-120D', 'AIM-260'],
      slot2: ['AIM-9X'],
      slot3: ['GBU-39', 'AGM-65G', 'AGM-158C'],
      slot4: ['AGM-88G'],
    },
    presets: [
      { name: 'AMBER RACK 14x AAM', selection: { slot1: 'AIM-260', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' }, countMult: [1.4, 1, 0.5, 1] },
      { name: 'STRIKE EAGLE II', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' } },
      { name: 'MARITIME STRIKE', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-158C', slot4: 'AGM-88G' } },
    ],
    stats: { speed: 100, mobility: 86, stealth: 42, airToAir: 97, airToGnd: 94, ew: 96 },
    hudPlanform: [
      [0, -1.0], [0.14, -0.52], [0.24, -0.28], [0.84, 0.24], [0.84, 0.44],
      [0.24, 0.48], [0.46, 0.85], [0.42, 0.98], [0.14, 0.9], [-0.14, 0.9],
      [-0.42, 0.98], [-0.46, 0.85], [-0.24, 0.48], [-0.84, 0.44], [-0.84, 0.24],
      [-0.24, -0.28], [-0.14, -0.52],
    ],
  },

  f16: {
    id: 'f16',
    name: 'F-16V VIPER BLOCK 70',
    shortName: 'F-16V',
    originFlag: 'USA',
    coalition: 'us_nato',
    cockpitStyle: 'us_4gen_3mfd',
    radarName: 'AN/APG-83 SABR AESA',
    ewSuiteName: 'VIPER SHIELD AN/ALQ-254 EW',
    ewPowerRating: 1.16,
    roleTag: '9G DOGFIGHTER & WILD WEASEL SEAD',
    description:
      'Block 70 Wild Weasel hunter upgraded with AN/APG-83 AESA, Viper Shield digital DRFM EW suite, frameless bubble canopy, and AGM-88G SEAD lethality.',
    glbUrl: '/models/f-16.glb',
    scale: 0.105,
    zOffset: 2.75,
    yOffset: -0.18,
    wingspanHalfM: 4.95,
    cockpitEye: [0, 0.75, -3.30],
    chaseDistanceM: 12.6,
    nozzles: [{ x: 0, y: 0.02, z: 7.45, radiusScale: 1.15 }],
    afterburnerEnabled: true,
    hasThrustVectoring: false,
    milThrustMult: 0.93,
    abThrustMult: 0.97,
    rollRateMult: 1.25,
    pitchRateMult: 1.09,
    maxHp: 98,
    gunLabel: 'M61A1 20MM',
    gunFreqHz: 102,
    gunDamage: 30,
    gunAmmo: 510,
    loadout: { aim120: 4, aim9x: 2, agm88: 4, agm65: 4, flares: 40 },
    defaultWeapons: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' },
    compatibleWeapons: {
      slot1: ['AIM-120D'],
      slot2: ['AIM-9X', 'IRIS-T'],
      slot3: ['AGM-65G', 'GBU-39', 'AGM-158C'],
      slot4: ['AGM-88G'],
    },
    presets: [
      { name: 'WILD WEASEL SEAD', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' }, countMult: [1, 1, 1, 1.5] },
      { name: 'VIPER MULTIROLE', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' } },
      { name: 'MARITIME STRIKE', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-158C', slot4: 'AGM-88G' } },
    ],
    stats: { speed: 88, mobility: 95, stealth: 54, airToAir: 88, airToGnd: 88, ew: 89 },
    hudPlanform: [
      [0, -0.98], [0.13, -0.45], [0.82, 0.18], [0.82, 0.36], [0.18, 0.42],
      [0.42, 0.84], [0.38, 0.96], [0.09, 0.9], [-0.09, 0.9], [-0.38, 0.96],
      [-0.42, 0.84], [-0.18, 0.42], [-0.82, 0.36], [-0.82, 0.18], [-0.13, -0.45],
    ],
  },

  a10: {
    id: 'a10',
    name: 'A-10C THUNDERBOLT II',
    shortName: 'A-10C',
    originFlag: 'USA',
    coalition: 'us_nato',
    cockpitStyle: 'us_4gen_3mfd',
    radarName: 'LITENING AT TGP + HMCS',
    ewSuiteName: 'AN/ALQ-184(V)11 ECM POD',
    ewPowerRating: 0.95,
    roleTag: 'CLOSE AIR SUPPORT & ARMOR BUSTER',
    description:
      'Titanium-armored CAS gunship built around the 30mm GAU-8/A Avenger rotary cannon, 10× AGM-65G Maverick missiles, and AN/ALQ-184 self-protection jammer.',
    glbUrl: '/models/a-10.glb',
    scale: 0.102,
    zOffset: 0.85,
    yOffset: -0.2,
    wingspanHalfM: 8.9,
    builtCockpit: true,
    cockpitEye: [0, 1.30, -5.15],
    chaseDistanceM: 15.2,
    nozzles: [
      { x: -1.35, y: 1.02, z: 4.35, radiusScale: 0.85 },
      { x: 1.35, y: 1.02, z: 4.35, radiusScale: 0.85 },
    ],
    afterburnerEnabled: false,
    hasThrustVectoring: false,
    milThrustMult: 0.74,
    abThrustMult: 0.56,
    rollRateMult: 0.78,
    pitchRateMult: 0.86,
    maxHp: 185,
    gunLabel: 'GAU-8/A 30MM AVENGER',
    gunFreqHz: 66,
    gunDamage: 68,
    gunAmmo: 1150,
    loadout: { aim120: 0, aim9x: 2, agm88: 2, agm65: 10, flares: 64 },
    defaultWeapons: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' },
    compatibleWeapons: {
      slot1: ['AIM-120D'],
      slot2: ['AIM-9X'],
      slot3: ['AGM-65G', 'GBU-39'],
      slot4: ['AGM-88G'],
    },
    presets: [
      { name: 'WARTHOG TANK BUSTER', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'AGM-65G', slot4: 'AGM-88G' } },
      { name: 'STORMBREAKER CAS', selection: { slot1: 'AIM-120D', slot2: 'AIM-9X', slot3: 'GBU-39', slot4: 'AGM-88G' } },
    ],
    stats: { speed: 52, mobility: 68, stealth: 25, airToAir: 45, airToGnd: 100, ew: 76 },
    hudPlanform: [
      [0, -0.92], [0.12, -0.55], [0.14, -0.15], [0.96, -0.05], [0.96, 0.18],
      [0.16, 0.22], [0.24, 0.45], [0.16, 0.76], [0.46, 0.78], [0.46, 0.94],
      [-0.46, 0.94], [-0.46, 0.78], [-0.16, 0.76], [-0.24, 0.45], [-0.16, 0.22],
      [-0.96, 0.18], [-0.96, -0.05], [-0.14, -0.15], [-0.12, -0.55],
    ],
  },
};
