import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';

const std = (color: number, metalness: number, roughness: number, emissive = 0): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive });

const mats = {
  carbon: std(0x17181b, 0.2, 0.62),
  tip: std(0x3a3d42, 0.7, 0.35),
  foil: std(0xd09a3c, 0.95, 0.34),
  silver: std(0xc9ced4, 0.95, 0.28),
  white: std(0xe6e8ea, 0.05, 0.55),
  dark: std(0x08090b, 0.3, 0.4),
};

function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Everything that flies has its nose along -z. */
const cone = (r: number, l: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh[] => [
  part(new THREE.ConeGeometry(r, l, 28), m, x, y, z, -Math.PI / 2),
  part(new THREE.SphereGeometry(r * 0.12, 12, 8), mats.tip, x, y, z - l * 0.47),
];

/** The stage that carries the warheads through space: three cones on a ring with small thrusters. */
export function createWarheadBus(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(1.05, 1.15, 0.9, 32), mats.silver, 0, 0, 1.6, Math.PI / 2));
  g.add(part(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 32), mats.foil, 0, 0, 2.25, Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    g.add(...cone(0.42, 2.3, mats.carbon, Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.05));
    g.add(part(new THREE.CylinderGeometry(0.05, 0.12, 0.3, 12), mats.dark, Math.cos(a + 1) * 0.6, Math.sin(a + 1) * 0.6, 2.6, -Math.PI / 2));
  }
  g.scale.setScalar(1.6);
  return g;
}

/** A small telescope with rocket thrusters that hits a satellite head-on. */
export function createKillVehicle(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 24), mats.foil, 0, 0, 0.1, Math.PI / 2));
  g.add(part(new THREE.CylinderGeometry(0.2, 0.24, 0.8, 24), mats.dark, 0, 0, -0.7, Math.PI / 2));
  g.add(part(new THREE.TorusGeometry(0.21, 0.03, 8, 24), mats.silver, 0, 0, -1.1));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.add(part(new THREE.SphereGeometry(0.17, 16, 12), mats.silver, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.25));
    g.add(part(new THREE.CylinderGeometry(0.05, 0.13, 0.26, 12), mats.dark, Math.cos(a + 0.78) * 0.46, Math.sin(a + 0.78) * 0.46, 0, 0, 0, a + 0.78 - Math.PI / 2));
  }
  g.scale.setScalar(2.4);
  return g;
}

let cells: THREE.MeshStandardMaterial | null = null;
/** Solar cells: dark blue squares with silver lines between them. */
function solarCells(): THREE.MeshStandardMaterial {
  if (cells) return cells;
  cells = std(0x1a2c5c, 0.6, 0.25);
  if (typeof document === 'undefined') return cells;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9aa4b4';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++)
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = `hsl(${222 + ((i * 7 + k * 3) % 5) * 2}, 62%, ${13 + ((i * 3 + k * 5) % 4)}%)`;
      ctx.fillRect(i * 32 + 1, k * 32 + 1, 30, 30);
      ctx.fillStyle = 'rgba(190, 200, 215, 0.35)';
      for (let n = 1; n < 4; n++) ctx.fillRect(i * 32 + 1, k * 32 + n * 8, 30, 0.7);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cells.map = t;
  cells.color.set(0xffffff);
  return cells;
}

/** A spy satellite: a telescope the size of a bus between two solar wings. The parts can fly apart. */
export function createSatellite(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.add(part(new THREE.CylinderGeometry(1.75, 1.75, 6.4, 40), mats.foil, 0, 0.4, 0));
  body.add(part(new THREE.CylinderGeometry(1.9, 1.9, 0.35, 40), mats.silver, 0, 3.4, 0));
  body.add(part(new THREE.BoxGeometry(3.7, 2.4, 3.7), mats.white, 0, 3.9, 0));
  for (let i = 0; i < 8; i++) body.add(part(new THREE.BoxGeometry(0.12, 6, 0.12), mats.silver, Math.cos(i * 0.785) * 1.8, 0.4, Math.sin(i * 0.785) * 1.8));
  const tube = new THREE.Group();
  tube.add(part(new THREE.CylinderGeometry(1.6, 1.6, 4.2, 40, 1, true), std(0x1c1d20, 0.4, 0.5), 0, -4.6, 0));
  (tube.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.side = THREE.DoubleSide;
  tube.add(part(new THREE.TorusGeometry(1.6, 0.09, 10, 40), mats.silver, 0, -6.7, 0, Math.PI / 2));
  tube.add(part(new THREE.CircleGeometry(1.65, 32), std(0x1c2a48, 1, 0.08), 0, -3.4, 0, Math.PI / 2));
  tube.add(part(new THREE.CylinderGeometry(1.7, 1.7, 0.12, 32), mats.silver, 0, -7.9, 2.1, 1.75));
  const wing = (s: number): THREE.Group => {
    const w = new THREE.Group();
    w.add(part(new THREE.CylinderGeometry(0.11, 0.11, 2.4, 12), mats.silver, s * 2.9, 1.4, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 4; i++) {
      const x = s * (5.4 + i * 3.35);
      w.add(part(new THREE.BoxGeometry(3.2, 0.07, 5.4), solarCells(), x, 1.4, 0));
      w.add(part(new THREE.BoxGeometry(3.24, 0.05, 0.16), mats.silver, x, 1.47, 0));
      w.add(part(new THREE.CylinderGeometry(0.06, 0.06, 5.4, 8), mats.silver, s * (3.75 + i * 3.35), 1.4, 0, Math.PI / 2));
    }
    return w;
  };
  const dish = new THREE.Group();
  const bowl = part(new THREE.SphereGeometry(1.7, 32, 12, 0, Math.PI * 2, 0, 0.75), mats.white.clone(), 0, 4.8, 3.2, 2.3);
  (bowl.material as THREE.Material).side = THREE.DoubleSide;
  dish.add(bowl, part(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), mats.silver, 0, 5, 2.9, 0.75));
  for (const x of [-1.2, 1.2]) dish.add(part(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), mats.silver, x, 6.3, 0));
  g.add(body, tube, wing(-1), wing(1), dish);
  return g;
}

const PLUME_VERT = /* glsl */ `
  varying float vDown;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vDown = uv.y;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const PLUME_FRAG = /* glsl */ `
  varying float vDown;
  varying vec3 vN;
  varying vec3 vV;
  uniform float uTime;
  uniform float uThin;
  void main() {
    float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float down = 1.0 - vDown;
    float flicker = 0.86 + 0.14 * sin(uTime * 71.0 + down * 30.0) * sin(uTime * 43.0 - down * 17.0);
    vec3 fire = mix(vec3(0.95, 0.72, 0.42), vec3(0.62, 0.2, 0.045), smoothstep(0.0, 0.55, down));
    vec3 col = mix(fire, vec3(0.09, 0.11, 0.17), uThin);
    float a = rim * pow(max(0.0, 1.0 - down), 1.7) * flicker;
    gl_FragColor = vec4(col * a, a);
  }
`;

/** The exhaust flame of a rocket. In thin air it swells into a wide pale fan. */
export function createPlume(scale: number): THREE.Mesh {
  // The narrow end sits at the nozzle, the wide end trails behind.
  const geo = new THREE.CylinderGeometry(0.34, 0.95, 1, 24, 12, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uThin: { value: 0 } }, vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  mesh.userData.size = scale;
  drawAfterSky(mesh, 0.5);
  return mesh;
}

const box = new THREE.Box3();
const size = new THREE.Vector3();
const tail = new THREE.Vector3();

export function setPlume(plume: THREE.Object3D, body: THREE.Object3D | null, on: boolean, t: number, altitudeM: number): void {
  plume.visible = on && Boolean(body);
  if (!plume.visible || !body) return;
  // The model arrives a moment after launch; until then a guess will do.
  if (!body.userData.tailM && t > 0.4) {
    const q = body.quaternion.clone();
    body.quaternion.identity();
    body.updateMatrixWorld(true);
    box.setFromObject(body).getSize(size);
    if (size.z > 1) body.userData.tailM = Math.max(0.5, box.max.z - body.position.z);
    body.quaternion.copy(q);
  }
  const s = plume.userData.size as number;
  const thin = THREE.MathUtils.smoothstep(altitudeM, 14000, 45000);
  plume.quaternion.copy(body.quaternion);
  plume.position.copy(body.position).add(tail.set(0, 0, (body.userData.tailM as number) ?? 3 * s).applyQuaternion(body.quaternion));
  plume.scale.set(s * (1 + thin * 9), s * (1 + thin * 9), s * (9 + thin * 26));
  const u = ((plume as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
  u.uTime.value = t;
  u.uThin.value = thin;
}
