/** Draws a jet from above, below and both sides, to check its paint. Open /tools/livery/sheet.html in the dev server. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PLAYABLE_AIRCRAFT } from '../../src/aircraft/AircraftRegistry';
import { addAirframeDetail } from '../../src/aircraft/AirframeDetail';
import { dress } from '../../src/aircraft/Livery';
import type { NationId } from '../../src/aircraft/Nations';
import type { AircraftId } from '../../src/types/sim';

const W = 640, H = 480;
const renderer = new THREE.WebGLRenderer({ antialias: !location.search.includes('shape'), preserveDrawingBuffer: true });
renderer.setSize(W * 2, H * 2);
renderer.setClearColor(0x8fa3b5);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.autoClear = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
scene.add(sun);

async function load(id: AircraftId, nation?: NationId): Promise<THREE.Group> {
  // Anything that is not a fighter: units_c17 stands for public/models/units/c17.glb.
  if (id.startsWith('units_')) {
    const unit = (await new GLTFLoader().loadAsync(`/models/units/${id.slice(6)}.glb`)).scene as unknown as THREE.Group;
    if (nation) dress(unit, id.slice(6), nation);
    return unit;
  }
  const spec = PLAYABLE_AIRCRAFT[id];
  const gltf = await new GLTFLoader().loadAsync(spec.glbUrl);
  const m = gltf.scene;
  m.scale.setScalar(spec.scale);
  m.rotation.y = Math.PI / 2;
  m.position.set(0, spec.yOffset, spec.zOffset);
  addAirframeDetail(m, spec.paint);
  m.traverse((o) => {
    if (o.name.toLowerCase().includes('landingon')) o.visible = false;
  });
  if (nation) dress(m, id, nation);
  const g = new THREE.Group();
  g.add(m);
  return g;
}

let shown: THREE.Group | null = null;
/** Red: how squarely the surface faces the view. Green and blue: depth in steps of 1/65536 of 60 m. */
const shape = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: 'varying vec3 n; varying float d; void main() { n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); d = (-p.z - 70.0) / 60.0; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 n; varying float d; void main() { float v = clamp(d, 0.0, 0.999) * 255.0; gl_FragColor = vec4(abs(normalize(n).z), floor(v) / 255.0, fract(v), 1.0); }',
  toneMapped: false,
});

async function sheet(id: AircraftId, nation?: NationId, geometry = false): Promise<number[]> {
  if (shown) scene.remove(shown);
  shown = await load(id, nation);
  scene.add(shown);
  scene.overrideMaterial = geometry ? shape : null;
  renderer.setClearColor(geometry ? 0 : 0x8fa3b5);
  shown.updateMatrixWorld(true);
  const box = new THREE.Box3();
  shown.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) box.expandByObject(o);
  });
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3());
  renderer.setScissorTest(false);
  renderer.clear();
  const views: Array<[THREE.Vector3, THREE.Vector3, number]> = [
    [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), s.x],
    [new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), s.x],
    [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), s.y],
    [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), s.y],
  ];
  views.forEach(([dir, up, tall], i) => {
    const half = Math.max(s.z / 2, (tall / 2) * (W / H)) * 1.04;
    const cam = new THREE.OrthographicCamera(-half, half, (half * H) / W, (-half * H) / W, 0.1, 300);
    cam.up.copy(up);
    cam.position.copy(c).addScaledVector(dir, 100);
    cam.lookAt(c);
    sun.position.copy(dir).multiplyScalar(10).add(new THREE.Vector3(2, 4, -3));
    const x = (i % 2) * W, y = i < 2 ? H : 0;
    renderer.setViewport(x, y, W, H);
    renderer.setScissor(x, y, W, H);
    renderer.setScissorTest(true);
    renderer.render(scene, cam);
  });
  return [...box.min.toArray(), ...box.max.toArray()].map((v) => +v.toFixed(2));
}
Object.assign(window, { sheet, ready: true });

/** The jet that `sheet` drew last, seen from one point in metres. */
function view(x: number, y: number, z: number, at: [number, number, number] = [0, 0, 0], fov = 40): void {
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 300);
  cam.position.set(x, y, z);
  cam.lookAt(...at);
  sun.position.set(x * 0.4 - 3, 9, z * 0.5);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W * 2, H * 2);
  renderer.clear();
  renderer.render(scene, cam);
}
Object.assign(window, { view });
