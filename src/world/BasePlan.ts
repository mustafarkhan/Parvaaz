import { StructureType } from '../types/sim';
import { BattleLayout } from './BattleLayout';
import type { BuildingType } from './StructureKit';

/** One building of an air base, in the base's own frame: x to the right of the runway, z back from the take-off direction. */
export interface PlannedBuilding {
  type: BuildingType;
  x: number;
  z: number;
  turnDeg: number;
  /** Half the size of its footprint and its height, for collisions. */
  half: [number, number];
  h: number;
}

/** Both sides build alike: hangars and shelters behind the apron, fuel, ammunition and radar on the quiet side. */
export const BASE_PLAN: PlannedBuilding[] = [
  { type: 'hangar', x: 188, z: -352, turnDeg: 0, half: [26, 56], h: 20 },
  { type: 'hangar', x: 188, z: -222, turnDeg: 0, half: [26, 56], h: 20 },
  { type: 'shelters', x: 186, z: -92, turnDeg: 0, half: [20, 54], h: 9 },
  { type: 'shelters', x: 186, z: 30, turnDeg: 0, half: [20, 54], h: 9 },
  { type: 'tower', x: 178, z: 124, turnDeg: 0, half: [22, 10], h: 50 },
  { type: 'offices', x: 186, z: 208, turnDeg: 90, half: [48, 32], h: 10 },
  { type: 'radome', x: 206, z: 300, turnDeg: 0, half: [18, 10], h: 22 },
  { type: 'fuel', x: -188, z: 190, turnDeg: 0, half: [34, 34], h: 13 },
  { type: 'radar', x: -190, z: -60, turnDeg: 0, half: [17, 15], h: 26 },
  { type: 'workshop', x: -186, z: 60, turnDeg: 90, half: [27, 15], h: 10 },
  { type: 'workshop', x: -186, z: -170, turnDeg: 90, half: [27, 15], h: 10 },
  { type: 'ammo', x: -192, z: -420, turnDeg: 180, half: [18, 62], h: 8 },
];

/** Lorries, tugs, tents and small huts standing about the base: model, x, z and turn in radians. */
export const BASE_VEHICLES: Array<[model: string, x: number, z: number, turn: number]> = [
  ['truck', 128, -300, 0.2], ['fuel_truck', 126, -180, 1.5], ['truck', 129, -40, 0.1], ['fuel_truck', 127, 90, 1.4], ['fuel_truck', -104, 120, 0], ['truck', -137, -10, 0], ['truck', -142, 210, 0],
  ['tug', 127, -262, 1.57], ['tug', 127, -128, 1.57], ['tug', 78, -58, 0.3], ['tug', -80, 90, 0.4],
  ['tent', -176, 268, 1.57], ['tent', -176, 279, 1.57], ['tent', -176, 290, 1.57], ['tent', -176, 301, 1.57], ['tent', -196, 268, 1.57], ['tent', -196, 279, 1.57], ['tent', -196, 290, 1.57], ['tent', -196, 301, 1.57],
  ['guardhouse', -186, 330, 0], ['substation', -186, 122, 0], ['ammo_stack', -190, -288, 0], ['ammo_stack', -190, -318, 0],
];

/** Buildings of the enemy base that count as targets. The rest is scenery. */
const TARGETS: Partial<Record<BuildingType, StructureType>> = { hangar: 'hangar', tower: 'tower', fuel: 'fuel', radar: 'radar', ammo: 'ammo', shelters: 'hangar' };

export interface PlacedStructure {
  type: StructureType;
  model: BuildingType;
  x: number;
  y: number;
  z: number;
  headingDeg: number;
}

/** World position of a spot in the frame of a base. */
export function onBase(base: { x: number; z: number; headingDeg: number }, x: number, z: number): { x: number; z: number } {
  const a = (base.headingDeg * Math.PI) / 180;
  return { x: base.x + Math.cos(a) * x - Math.sin(a) * z, z: base.z + Math.sin(a) * x + Math.cos(a) * z };
}

/** Everything of the enemy's that can be struck: the buildings of the air base, and the targets around it. */
export function enemyStructures(layout: BattleLayout): PlacedStructure[] {
  const b = layout.enemyBase;
  const placed: PlacedStructure[] = [];
  for (const p of layout.enemyAfar ? [] : BASE_PLAN) {
    const type = TARGETS[p.type];
    if (type) placed.push({ type, model: p.type, ...onBase(b, p.x, p.z), y: b.groundM, headingDeg: b.headingDeg + p.turnDeg });
  }
  for (const s of layout.sites) placed.push({ type: s.type, model: s.type === 'silo' ? 'silo_shut' : s.type, x: s.x, y: s.groundM, z: s.z, headingDeg: s.headingDeg });
  return placed;
}

export const isSceneryAtEnemyBase = (type: BuildingType): boolean => !TARGETS[type];
