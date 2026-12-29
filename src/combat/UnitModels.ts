import * as THREE from 'three';
import { createModelInstance } from '../world/ModelLibrary';

const paint = (color: number, roughness = 0.8, metalness = 0.08): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function part(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}

/** Two soldiers in a sandbag ring, one with a launch tube on the shoulder. Ground is 2.5 m below the origin. */
export function createMissileTeam(friendly: boolean, russian = false): THREE.Group {
  const g = new THREE.Group();
  const cloth = paint(friendly ? 0x7d7252 : 0x4a5138, 0.95, 0);
  const vest = paint(friendly ? 0x5d5540 : 0x30362a, 0.95, 0);
  const skin = paint(0x8a6248, 0.8, 0);
  const dark = paint(0x1d211c, 0.6, 0.2);
  const bag = paint(0x857a5c, 1, 0);
  const soldier = (x: number, z: number, kneel: boolean): number => {
    const hip = -2.5 + (kneel ? 0.55 : 0.9);
    for (const s of [-1, 1]) {
      if (kneel) {
        part(g, new THREE.CapsuleGeometry(0.1, 0.38, 4, 10), cloth, x + s * 0.13, hip - 0.12, z - 0.2, Math.PI / 2);
        part(g, new THREE.CapsuleGeometry(0.085, 0.36, 4, 10), cloth, x + s * 0.13, hip - 0.33, z - (s > 0 ? 0.4 : -0.05), s > 0 ? 0 : 1.2);
      } else {
        part(g, new THREE.CapsuleGeometry(0.1, 0.66, 4, 10), cloth, x + s * 0.13, hip - 0.42, z + s * 0.1, s * -0.12);
      }
      part(g, new THREE.CapsuleGeometry(0.065, 0.42, 4, 8), cloth, x + s * 0.27, hip + 0.42, z - 0.2, 1.1);
    }
    part(g, new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), vest, x, hip + 0.32, z);
    part(g, new THREE.BoxGeometry(0.34, 0.42, 0.18), vest, x, hip + 0.34, z + 0.24);
    part(g, new THREE.SphereGeometry(0.115, 16, 12), skin, x, hip + 0.76, z - 0.02);
    part(g, new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), vest, x, hip + 0.79, z);
    return hip;
  };
  let hip = -1.66;
  if (russian) {
    for (const [name, x, z, turn] of [['spetsnaz', 0, 0, 0], ['spetsnaz_b', 1.1, 0.7, -0.5]] as const) {
      const man = createModelInstance(`units/${name}`);
      man.position.set(x, -2.5, z);
      man.rotation.y = turn;
      g.add(man);
    }
  } else {
    hip = soldier(0, 0, false);
    soldier(1.1, 0.5, true);
  }
  const tube = new THREE.Group();
  tube.position.set(russian ? 0.17 : 0.2, hip + 0.68, russian ? -0.05 : -0.2);
  tube.rotation.x = russian ? 0.32 : 0.55;
  part(tube, new THREE.CylinderGeometry(0.06, 0.06, 1.6, 16), dark, 0, 0, 0, Math.PI / 2);
  part(tube, new THREE.CylinderGeometry(0.085, 0.085, 0.12, 16), dark, 0, 0, -0.8, Math.PI / 2);
  part(tube, new THREE.BoxGeometry(0.07, 0.24, 0.12), dark, 0, -0.13, -0.32);
  g.add(tube);
  const sack = new THREE.CapsuleGeometry(0.17, 0.42, 4, 10);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 15; i++) {
      const a = (i + row * 0.5) * 0.36 + 0.5;
      part(g, sack, bag, 0.5 + Math.cos(a) * 2, -2.38 + row * 0.27, 0.2 + Math.sin(a) * 2, Math.PI / 2, 0, a);
    }
  }
  return g;
}

/** Concrete ring and slid-back hatch of a missile silo, 8 m across. */
export function createMissileSilo(): THREE.Group {
  const g = new THREE.Group();
  const concrete = paint(0x77756c, 0.95, 0);
  const steel = paint(0x4b5044, 0.7, 0.3);
  part(g, new THREE.CylinderGeometry(4.6, 6.2, 1.4, 32, 1, true), concrete, 0, -2.1, 0);
  part(g, new THREE.RingGeometry(2.7, 4.6, 40), concrete, 0, -1.4, 0, -Math.PI / 2);
  part(g, new THREE.CircleGeometry(2.7, 32), paint(0x070807, 1, 0), 0, -1.75, 0, -Math.PI / 2);
  part(g, new THREE.CylinderGeometry(3.1, 3.3, 1.1, 32), steel, 0, -1, 7.6);
  for (const x of [-2.2, 2.2]) part(g, new THREE.BoxGeometry(0.3, 0.3, 7), steel, x, -1.5, 6.8);
  return g;
}

/** Forty launch tubes in a raised pack, for the back of a truck. */
export function createRocketPack(): THREE.Group {
  const g = new THREE.Group();
  const steel = paint(0x424a36, 0.75, 0.2);
  const dark = paint(0x11130f, 0.9, 0.1);
  const pack = new THREE.Group();
  pack.position.set(0, 1.1, 0.4);
  pack.rotation.x = 0.5;
  const tube = new THREE.CylinderGeometry(0.085, 0.085, 3, 12);
  const bore = new THREE.CylinderGeometry(0.066, 0.066, 0.02, 12);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 10; c++) {
      const x = (c - 4.5) * 0.2;
      const y = (r - 1.5) * 0.2;
      part(pack, tube, steel, x, y, 0, Math.PI / 2);
      part(pack, bore, dark, x, y, -1.51, Math.PI / 2);
    }
  }
  for (const z of [-1, 0, 1]) part(pack, new THREE.BoxGeometry(2.14, 0.94, 0.1), steel, 0, 0, z);
  g.add(pack);
  part(g, new THREE.BoxGeometry(1.5, 0.7, 1.4), steel, 0, 0.35, 0.6);
  return g;
}

/** Flat tapered wing or fin from its outline: root chord, tip chord, span and sweep, in metres. */
function foil(root: number, tip: number, span: number, sweep: number, thick: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(span, sweep);
  s.lineTo(span, sweep + tip);
  s.lineTo(0, root);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.5, bevelSize: thick * 0.8, bevelSegments: 2 });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Unmanned wingman, 9 m long: chined body, top intake, swept wing and V tail. Nose towards -Z. */
export function createLoyalWingman(): THREE.Group {
  const g = new THREE.Group();
  const skin = paint(0x6f7a82, 0.5, 0.25);
  const dark = paint(0x15191c, 0.5, 0.3);
  // Cross-sections along the body: z, half-width, height above and below the chine.
  const rings = [
    [-4.7, 0.02, 0.02, 0.02], [-4.2, 0.22, 0.13, 0.1], [-3.2, 0.5, 0.3, 0.24], [-1.8, 0.72, 0.46, 0.36],
    [0, 0.8, 0.52, 0.4], [2, 0.74, 0.46, 0.36], [3.6, 0.52, 0.32, 0.27], [4.2, 0.42, 0.26, 0.23],
  ];
  const n = 24;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [z, w, up, down] of rings) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // The power keeps a sharp chine at the sides.
      pos.push(Math.sign(c) * Math.abs(c) ** 0.85 * w, Math.sign(s) * Math.abs(s) ** 1.25 * (s > 0 ? up : down), z);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < n; k++) {
      const a = r * n + k;
      const b = r * n + ((k + 1) % n);
      idx.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  const twoSided = skin.clone();
  twoSided.side = THREE.DoubleSide;
  part(g, body, twoSided, 0, 0, 0);
  for (const side of [1, -1]) {
    const wing = part(g, foil(2.3, 0.75, 3.5, 1.9, 0.09), twoSided, side * 0.55, 0, -0.6);
    wing.scale.x = side;
    const tail = part(g, foil(1.3, 0.55, 1.5, 0.9, 0.06), twoSided, side * 0.35, 0.2, 2.7, 0, 0, side * 0.85);
    tail.scale.x = side;
  }
  part(g, new THREE.CapsuleGeometry(0.34, 1.7, 6, 18), skin, 0, 0.46, 0.4, Math.PI / 2);
  part(g, new THREE.CylinderGeometry(0.3, 0.33, 0.08, 20), dark, 0, 0.48, -0.78, Math.PI / 2 - 0.5);
  part(g, new THREE.CylinderGeometry(0.21, 0.25, 0.5, 20), dark, 0, 0.02, 4.3, Math.PI / 2);
  part(g, new THREE.SphereGeometry(0.17, 18, 12), dark, 0, -0.26, -3.1);
  return g;
}

/** Floating sonar buoy with an aerial. */
export function createSonobuoy(): THREE.Group {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(0.35, 0.35, 1.3, 14), paint(0x8a2c06, 0.75), 0, 0, 0);
  part(g, new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), paint(0x222222), 0, 1.4, 0);
  return g;
}

/** Lightweight torpedo with its drag parachute, which is removed on entry into the water. */
export function createTorpedoModel(): THREE.Group {
  const g = new THREE.Group();
  part(g, new THREE.CapsuleGeometry(0.17, 2.5, 8, 18), paint(0x7b8a3a, 0.5, 0.2), 0, 0, 0, Math.PI / 2);
  for (const turn of [0, Math.PI / 2]) part(g, new THREE.BoxGeometry(0.7, 0.03, 0.3), paint(0x2a2d24), 0, 0, 1.35, 0, 0, turn);
  const chute = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xb9b6a6, roughness: 1, side: THREE.DoubleSide })
  );
  chute.name = 'chute';
  chute.position.z = 3.6;
  chute.rotation.x = Math.PI / 2;
  // Lines from the rim of the canopy to the tail.
  const rim: THREE.Vector3[] = [];
  for (let k = 0; k < 10; k++) rim.push(new THREE.Vector3(Math.cos(k * 0.628) * 0.9, 0, Math.sin(k * 0.628) * 0.9), new THREE.Vector3(0, -2.2, 0));
  chute.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rim), new THREE.LineBasicMaterial({ color: 0x12110f })));
  g.add(chute);
  return g;
}

/** Keeps the rotors of a helicopter model turning. The bake tool stores them as parts named after their hub. */
export function spinRotors(model: THREE.Object3D): void {
  model.traverse((o) => {
    if (!o.name.startsWith('rotor_')) return;
    const tail = o.name.startsWith('rotor_tail');
    const phase = Math.random() * 6;
    o.onBeforeRender = () => {
      const a = phase + performance.now() * (tail ? 0.031 : 0.023);
      if (tail) o.rotation.x = a;
      else o.rotation.y = a;
    };
  });
}
