import type { VectorKind } from '../types/sim';

/** One model of a unit: its file under models/units, and where it stands about the unit's middle. */
export interface UnitPart {
  key: string;
  pos: [number, number, number];
  rotY?: number;
}

/** A battery on its three pads: the radar in front, a launcher on either side. */
const site = (launcher: string, radar = 'sam_radar'): UnitPart[] => [
  { key: radar, pos: [0, -0.6, 4] },
  { key: launcher, pos: [-11, -0.6, -6], rotY: 0.35 },
  { key: launcher, pos: [11, -0.6, -6], rotY: -0.35 },
];
/** A vehicle that drives, or could. */
const vehicle = (key: string): UnitPart[] => [{ key, pos: [0, -2.5, 0] }];
const flying = (key: string): UnitPart[] => [{ key, pos: [0, 0, 0] }];

/**
 * Equipment of India and Pakistan that has a model of its own, by a word in its name. The first word found wins, so a
 * longer name stands before a shorter one that it contains. The models are built by tools/models/build.py.
 */
const LOOKS: Array<[kinds: VectorKind[], word: string, parts: UnitPart[]]> = [
  [['sam'], 'MRSAM', site('mrsam')],
  [['sam'], 'AKASH', site('akash')],
  [['sam'], 'HQ-16', site('hq16')],
  [['shorad'], 'TUNGUSKA', vehicle('tunguska')],
  [['shorad'], 'SPYDER', vehicle('spyder')],
  [['shorad', 'aaa'], 'OERLIKON', vehicle('gdf')],
  [['tank'], 'ARJUN', vehicle('arjun')],
  [['tank'], 'T-72M1', vehicle('t72m1')],
  [['tank'], 'HAIDER', vehicle('haider')],
  [['tank'], 'T-80UD', vehicle('t80ud')],
  [['ifv'], 'TALHA', vehicle('talha')],
  [['artillery'], 'PINAKA', vehicle('pinaka')],
  [['artillery'], 'SMERCH', vehicle('smerch')],
  [['artillery'], 'K9 VAJRA', vehicle('k9')],
  [['artillery'], 'A-100', vehicle('a100')],
  [['ballistic'], 'BRAHMOS', vehicle('brahmos_tel')],
  [['ballistic'], 'PRITHVI', vehicle('prithvi')],
  [['ballistic'], 'PRALAY', vehicle('pralay')],
  [['ballistic'], 'AGNI-P', vehicle('agni_p')],
  [['ballistic'], 'AGNI-I ', vehicle('agni_1')],
  [['ballistic'], 'SHAURYA', vehicle('shaurya')],
  [['ballistic'], 'NASR', vehicle('nasr')],
  [['ballistic'], 'ABDALI', vehicle('abdali')],
  [['ballistic'], 'GHAZNAVI', vehicle('ghaznavi')],
  [['ballistic'], 'SHAHEEN-I ', vehicle('shaheen1')],
  [['ballistic'], 'SHAHEEN-III', vehicle('shaheen3')],
  [['ballistic'], 'ABABEEL', vehicle('shaheen3')],
  [['ballistic'], 'FATAH-4', vehicle('fatah4')],
  [['ballistic'], 'BABUR', vehicle('babur_tel')],
  [['awacs'], 'ERIEYE', flying('erieye_awacs')],
  [['awacs'], 'NETRA', flying('netra_awacs')],
  [['awacs'], 'KJ-500', flying('kj500_awacs')],
  [['awacs'], 'HAVA SOJ', flying('hava_soj_awacs')],
  [['awacs'], 'FALCON DA-20', flying('falcon20_awacs')],
  [['awacs'], 'Y-8 ', flying('y8ew_awacs')],
  [['awacs'], 'GLOBAL 5000', flying('global_elint_awacs')],
  [['uav', 'drone'], 'SHAHPAR-III', flying('shahpar3_mq1')],
  [['uav', 'drone'], 'SHAHPAR-II ', flying('shahpar2_mq1')],
  [['uav', 'drone'], 'CH-4B', flying('ch4_mq1')],
  [['uav', 'drone'], 'SEAGUARDIAN', flying('mq9b_reaper')],
  [['uav', 'drone'], 'DRISHTI-10', flying('hermes900_mq1')],
  [['drone'], 'YIHA-III', flying('yiha3_harop')],
  [['uav', 'drone'], 'HERON', flying('heron_mq1')],
  [['uav', 'drone'], 'AKINCI', flying('akinci_reaper')],
  [['helo'], 'PRACHAND', flying('prachand_tiger')],
  [['helo'], 'COBRA', flying('cobra_tiger')],
  [['helo'], 'CHINOOK', flying('chinook_mi8')],
  [['helo'], 'DHRUV', flying('dhruv_mi8')],
];

/** The models of a unit that has some of its own, or null if the general lists have to choose. */
export function unitLooks(kind: VectorKind, typeLabel: string): UnitPart[] | null {
  return LOOKS.find(([kinds, word]) => kinds.includes(kind) && typeLabel.includes(word))?.[2] ?? null;
}

/** Every model file named above, for the tests. */
export const LOOK_KEYS = [...new Set(LOOKS.flatMap(([, , parts]) => parts.map((p) => p.key)))];
