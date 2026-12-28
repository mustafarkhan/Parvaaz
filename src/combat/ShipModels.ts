import * as THREE from 'three';
import { createModelInstance } from '../world/ModelLibrary';

export type ShipClass = 'destroyer' | 'frigate' | 'landing' | 'carrier';

interface HullSpec {
  length: number;
  beam: number;
  freeboard: number;
}

export const SHIP_HULLS: Record<ShipClass, HullSpec> = {
  destroyer: { length: 157, beam: 17, freeboard: 8 },
  frigate: { length: 134, beam: 16, freeboard: 7 },
  landing: { length: 210, beam: 28, freeboard: 13 },
  carrier: { length: 304, beam: 38, freeboard: 17 },
};

/** Flared hull lofted from cross-sections: a raked bow that narrows to the waterline and a flat transom. */
function buildHull(h: HullSpec): THREE.BufferGeometry {
  const stations = 24;
  const ring = [
    [-1, 1],
    [-0.86, 0.35],
    [-0.62, 0],
    [0.62, 0],
    [0.86, 0.35],
    [1, 1],
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  const draft = 5;
  for (let s = 0; s <= stations; s++) {
    const t = s / stations; // 0 bow, 1 stern
    const deck = Math.min(1, Math.pow(t / 0.34, 0.62)) * (t > 0.9 ? 1 - (t - 0.9) * 0.9 : 1);
    const keel = Math.min(1, Math.pow(t / 0.42, 1.1));
    const sheer = h.freeboard * (1 + 0.55 * Math.pow(Math.max(0, 1 - t / 0.35), 2));
    for (const [x, y] of ring) {
      const width = THREE.MathUtils.lerp(keel * 0.92, deck, y) * h.beam * 0.5;
      const rake = (1 - t) * (1 - y) * 9;
      pos.push(x * width, -draft + y * (sheer + draft), -h.length / 2 + t * h.length + rake);
    }
  }
  const n = ring.length;
  for (let s = 0; s < stations; s++) {
    for (let k = 0; k < n; k++) {
      const a = s * n + k;
      const b = s * n + ((k + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const last = stations * n;
  for (let k = 1; k < n - 1; k++) idx.push(last, last + k, last + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** Superstructure block with sides sloped inwards, as radar-shaping requires. */
function slopedBlock(w: number, h: number, l: number, inset: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * inset);
      p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * inset);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Modern surface combatant in metres, bow towards -Z, origin at the waterline. */
export function createShipModel(cls: ShipClass): THREE.Group {
  const h = SHIP_HULLS[cls];
  const g = new THREE.Group();
  if (cls === 'carrier') {
    const hull = createModelInstance('units/carrier_cn');
    hull.position.y = -9; // The model's keel is at y = 0.
    g.add(hull);
    return g;
  }
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x7d868c,
    roughness: 0.62,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x8b9399, roughness: 0.58, metalness: 0.22 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x3f474b, roughness: 0.92, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.6, metalness: 0.4 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  add(buildHull(h), hullMat, 0, 0, 0);
  const L = h.length;
  const fb = h.freeboard;

  if (cls === 'landing') {
    add(new THREE.BoxGeometry(h.beam * 0.98, 0.8, L * 0.86), deckMat, 0, fb + 0.3, L * 0.04);
    add(slopedBlock(9, 17, 52, 1.2), topMat, h.beam * 0.36, fb + 9, 0);
    add(slopedBlock(5, 13, 6, 0.9), topMat, h.beam * 0.36, fb + 23, -8);
    const dish = add(new THREE.BoxGeometry(7, 4, 0.7), darkMat, h.beam * 0.36, fb + 31, -8);
    dish.name = 'rotating_radar';
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(4.2, 4.2, 0.1, 24), hullMat, -4, fb + 0.76, -60 + i * 26);
    return g;
  }

  add(new THREE.BoxGeometry(h.beam * 0.9, 0.35, L * 0.62), deckMat, 0, fb + 0.1, L * 0.13);

  // Main gun
  add(slopedBlock(4.4, 2.8, 6, 0.9), topMat, 0, fb + 2.6, -L * 0.33);
  const barrel = add(new THREE.CylinderGeometry(0.16, 0.22, 7.5, 10), darkMat, 0, fb + 3.2, -L * 0.33 - 6);
  barrel.rotation.x = Math.PI / 2 - 0.05;

  // Forward vertical launch cells
  const cell = new THREE.BoxGeometry(0.9, 0.16, 0.9);
  const cols = 6;
  const rows = cls === 'destroyer' ? 6 : 4;
  const cells = new THREE.InstancedMesh(cell, darkMat, cols * rows * 2);
  const m4 = new THREE.Matrix4();
  let c = 0;
  for (const z0 of [-L * 0.235, L * 0.14]) {
    const y = z0 < 0 ? fb + 1.35 : fb + 7.1;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        cells.setMatrixAt(c++, m4.makeTranslation((q - (cols - 1) / 2) * 1.25, y, z0 + r * 1.25));
      }
    }
  }
  g.add(cells);
  add(new THREE.BoxGeometry(9.5, 1.3, rows * 1.25 + 2), topMat, 0, fb + 0.65, -L * 0.235 + rows * 0.6);

  // Bridge, fixed radar faces, mast
  add(slopedBlock(h.beam * 0.92, 9, L * 0.16, 1.3), topMat, 0, fb + 4.5, -L * 0.1);
  add(slopedBlock(h.beam * 0.66, 6, L * 0.1, 1.1), topMat, 0, fb + 12, -L * 0.1);
  add(new THREE.BoxGeometry(h.beam * 0.6, 1.1, 0.3), darkMat, 0, fb + 12.6, -L * 0.1 - L * 0.05 + 0.45);
  for (const sx of [-1, 1]) {
    const face = add(new THREE.BoxGeometry(0.25, 4, 4), darkMat, sx * (h.beam * 0.46 - 0.7), fb + 5, -L * 0.1 - 6);
    face.rotation.z = sx * 0.14;
  }
  add(new THREE.CylinderGeometry(0.7, 2.1, 15, 6), topMat, 0, fb + 22, -L * 0.07);
  const yard = add(new THREE.BoxGeometry(9, 0.35, 0.35), darkMat, 0, fb + 24, -L * 0.07);
  yard.castShadow = false;
  const dish = add(new THREE.BoxGeometry(5.4, 2.6, 0.5), darkMat, 0, fb + 30.4, -L * 0.07);
  dish.name = 'rotating_radar';

  // Funnel and aft block with hangar
  add(slopedBlock(7, 7, 11, 1), topMat, 0, fb + 6, L * 0.05);
  add(new THREE.BoxGeometry(4.2, 0.8, 7), darkMat, 0, fb + 9.7, L * 0.05);
  add(slopedBlock(h.beam * 0.86, 6.6, L * 0.17, 0.9), topMat, 0, fb + 3.5, L * 0.2);
  add(new THREE.BoxGeometry(h.beam * 0.52, 4.6, 0.3), darkMat, 0, fb + 2.7, L * 0.2 + L * 0.085 - 0.1);

  // Close-in weapon mount on the hangar roof and anti-ship canisters amidships
  add(new THREE.CylinderGeometry(1.2, 1.4, 1.6, 12), topMat, 0, fb + 7.6, L * 0.255);
  add(new THREE.SphereGeometry(1.15, 14, 10), topMat, 0, fb + 9.2, L * 0.255);
  const gat = add(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 8), darkMat, 0, fb + 8.4, L * 0.255 + 2);
  gat.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const can = add(new THREE.CylinderGeometry(0.42, 0.42, 6, 10), darkMat, sx * 2.6, fb + 2.4 + i, L * 0.105);
      can.rotation.z = (Math.PI / 2) * 0.82 * sx;
    }
  }

  // Flight deck marking
  const ringMark = add(new THREE.RingGeometry(4.6, 5, 32), hullMat, 0, fb + 0.32, L * 0.38);
  ringMark.rotation.x = -Math.PI / 2;
  return g;
}
