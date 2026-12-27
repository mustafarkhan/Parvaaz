import * as THREE from 'three';
import { MunitionCode } from '../types/sim';
import { createModelInstance } from '../world/ModelLibrary';

/** Airframe shapes available for rounds in flight. Real missiles map to the closest one. */
export type MissileShape = 'short' | 'medium' | 'long' | 'strake' | 'cruise';

const SHAPES: Partial<Record<MunitionCode, MissileShape>> = {
  'AIM-9X': 'short',
  'PL-10': 'short',
  'IRIS-T': 'strake',
  'MICA-IR': 'strake',
  'MICA-EM': 'strake',
  'R-74M2': 'short',
  'R-37M': 'long',
  'PL-17': 'long',
  'AGM-65G': 'long',
  'AGM-88G': 'medium',
  'CM-400AKG': 'cruise',
  'KH-38MLE': 'cruise',
  'KH-31PD': 'long',
  'YJ-91': 'long',
  'AGM-158C': 'cruise',
  'YJ-83K': 'cruise',
  'C-802AK': 'cruise',
  'EXOCET-AM39': 'cruise',
  'KH-35U': 'cruise',
  'MARTE-ER': 'cruise',
};

export function missileModelFor(code: MunitionCode): MissileShape {
  return SHAPES[code] ?? 'medium';
}

const standInGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.7, 8).rotateX(Math.PI / 2);
const standInMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });

export function createMissileModel(shape: MissileShape): THREE.Group {
  return createModelInstance(`weapons/${shape}`, new THREE.Mesh(standInGeo, standInMat));
}
