import * as THREE from 'three';

/** Wheels and legs for aircraft whose model was made for flight only, reaching from its belly to the ground. */
export function createLandingGear(airframe: THREE.Object3D, spanHalfM: number): { gear: THREE.Group; heightM: number } {
  airframe.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(airframe);
  const length = box.max.z - box.min.z;
  const ray = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0);
  const belly = (x: number, z: number): number | null => {
    ray.set(new THREE.Vector3(x, box.min.y - 5, z), up);
    return ray.intersectObject(airframe, true)[0]?.point.y ?? null;
  };
  const big = length > 27;
  const heightM = Math.max(big ? 3.4 : 2.3, -box.min.y + 0.55);
  const r = big ? 0.62 : 0.38;
  const gear = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bdbf, roughness: 0.45, metalness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
  const hub = new THREE.MeshStandardMaterial({ color: 0xd8dad8, roughness: 0.5, metalness: 0.3 });

  const leg = (x: number, z: number, wheels: number): void => {
    // Move in towards the body until there is something overhead to hang from.
    let top: number | null = null;
    for (let k = 0; k < 6 && top === null; k++) {
      top = belly(x, z);
      if (top === null) x *= 0.75;
    }
    const y0 = Math.max(top ?? -0.5, -heightM + r + 0.4) + 0.35;
    const y1 = -heightM + r;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.075, y0 - y1, 10), steel);
    strut.position.set(x, (y0 + y1) / 2, z);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, Math.hypot(y0 - y1, 0.9) * 0.8, 8), steel);
    brace.position.set(x, y0 - (y0 - y1) * 0.36, z + 0.36);
    brace.rotation.x = Math.atan2(0.9, y0 - y1);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, Math.min(0.75, (y0 - y1) * 0.5), 1), steel);
    door.position.set(x + (x < 0 ? -0.42 : 0.42), y0 - 0.55, z);
    gear.add(strut, brace, door);
    for (let k = 0; k < wheels; k++) {
      const wx = x + (k - (wheels - 1) / 2) * 0.44 + (wheels === 1 ? (x < 0 ? -0.2 : 0.2) : 0);
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.26, 20).rotateZ(Math.PI / 2), rubber);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.28, 14).rotateZ(Math.PI / 2), hub);
      tyre.position.set(wx, y1, z);
      rim.position.copy(tyre.position);
      gear.add(tyre, rim);
    }
  };
  leg(0, box.min.z + length * 0.27, 2);
  const out = THREE.MathUtils.clamp(spanHalfM * 0.24, 1.25, 5);
  for (const s of [-1, 1]) leg(s * out, box.min.z + length * 0.57, big ? 2 : 1);
  gear.traverse((o) => {
    o.castShadow = true;
  });
  return { gear, heightM };
}
