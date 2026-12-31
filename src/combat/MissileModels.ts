import * as THREE from 'three';
import { MunitionCode } from '../types/sim';
import { createModelInstance } from '../world/ModelLibrary';

/** Airframe shapes available for rounds in flight. Real missiles map to the closest one. */
export type MissileShape = 'short' | 'medium' | 'long' | 'strake' | 'cruise' | 'aim120' | 'grom' | 'kh555' | 'fab3000' | 'b28' | 'fateh110' | 'kheibar' | 'fattah' | 'fp7' | 'prsm' | 'satan' | 'stinger' | 'fab250' | 'igla' | 'agm158' | 'jdam' | 'mop' | 'brahmos' | 'tomahawk';

const SHAPES: Partial<Record<MunitionCode, MissileShape>> = {
  'AIM-9X': 'short',
  'PL-10': 'short',
  'IRIS-T': 'strake',
  'MICA-IR': 'strake',
  'MICA-EM': 'strake',
  'R-74M2': 'short',
  'R-37M': 'long',
  'AIM-54A': 'long',
  'PL-17': 'long',
  'AGM-65G': 'long',
  'AGM-88G': 'medium',
  'CM-400AKG': 'cruise',
  'AIM-120D': 'aim120',
  'AIM-120C-5': 'aim120',
  'AIM-9M': 'short',
  'R-73E': 'short',
  'PL-5E': 'short',
  'H-4': 'jdam',
  'KH-38MLE': 'grom',
  'FAB-3000': 'fab3000',
  'FAB-250': 'fab250',
  'GBU-31': 'jdam',
  'KH-555': 'kh555',
  B28FI: 'b28',
  'KH-31PD': 'long',
  'YJ-91': 'long',
  'AGM-158C': 'agm158',
  'YJ-83K': 'cruise',
  'C-802AK': 'cruise',
  'EXOCET-AM39': 'cruise',
  'KH-35U': 'cruise',
  'BRAHMOS-A': 'brahmos',
  'MARTE-ER': 'cruise',
};

export function missileModelFor(code: MunitionCode): MissileShape {
  return SHAPES[code] ?? 'medium';
}

const standInGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.7, 8).rotateX(Math.PI / 2);
const standInMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });

/** Ballistic missiles in flight, by a word in the launcher's label, and how much they are drawn over real size. */
const BALLISTIC_SHAPES: Array<[string, MissileShape, number]> = [
  ['ATACMS', 'prsm', 2],
  ['SAPSAN', 'fp7', 1.5],
  ['ZOLFAGHAR', 'fateh110', 1.3],
  ['KHEIBAR', 'kheibar', 1.2],
  ['FATTAH', 'fattah', 1.3],
  ['R-36M', 'satan', 0.9],
  ['SHAHEEN', 'fattah', 1.5],
  ['GHAURI', 'fattah', 1.5],
  ['GHAZNAVI', 'fateh110', 1.3],
  ['FATAH', 'fateh110', 1.3],
  ['ABDALI', 'fateh110', 1.1],
  ['NASR', 'prsm', 1.6],
  ['ABABEEL', 'kheibar', 1.6],
  ['PRITHVI', 'fp7', 1.4],
  ['PRALAY', 'fateh110', 1.4],
  ['SHAURYA', 'fateh110', 1.6],
  ['AGNI', 'kheibar', 1.5],
];

export function createBallisticModel(launcher: string): THREE.Group {
  const [, shape, scale] = BALLISTIC_SHAPES.find(([name]) => launcher.includes(name)) ?? ['', 'long' as const, 2];
  const mesh = createMissileModel(shape);
  mesh.scale.setScalar(scale);
  return mesh;
}

export function createMissileModel(shape: MissileShape): THREE.Group {
  return createModelInstance(`weapons/${shape}`, new THREE.Mesh(standInGeo, standInMat));
}
