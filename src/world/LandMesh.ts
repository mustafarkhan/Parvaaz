import * as THREE from 'three';

/** The land is cut like a cake around its middle, and only the slices in view are drawn. */
const SLICES = 64;
/** The middle is always drawn. The camera may stand this far from it before the slices no longer fit. */
const INNER_M = 700;
const CAMERA_OFF_M = 120;
const MARGIN = Math.asin(CAMERA_OFF_M / INNER_M);

/** Azimuths that a camera sees, as start and length in radians, or null when it looks almost straight up or down. */
export function azimuthsSeen(camera: THREE.PerspectiveCamera): { from: number; span: number } | null {
  const e = camera.projectionMatrix.elements;
  const [tx, ty] = [1 / e[0], 1 / e[5]];
  const m = camera.matrixWorld.elements;
  // The vertical in the space of the camera.
  const [ux, uy, uz] = [m[1], m[5], m[9]];
  if (Math.abs(ux) < Math.abs(uz) * tx * 1.1 && Math.abs(uy) < Math.abs(uz) * ty * 1.1) return null;
  let first = 0;
  let low = 0;
  let high = 0;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
    const [x, y] = [sx * tx, sy * ty];
    const a = Math.atan2(m[0] * x + m[4] * y - m[8], m[2] * x + m[6] * y - m[10]);
    if (i === 0) {
      first = a;
      return;
    }
    let d = a - first;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    low = Math.min(low, d);
    high = Math.max(high, d);
  });
  return { from: first + low, span: high - low };
}

/** Two meshes that share the corners of one fine grid: the middle, and everything around it in slices. */
export function createLandMesh(material: THREE.Material, center: { value: THREE.Vector2 }, reachM: number, cells: number): THREE.Group {
  const grid = new THREE.PlaneGeometry(2, 2, cells, cells);
  grid.rotateX(-Math.PI / 2);
  const pos = grid.getAttribute('position');
  const src = grid.index!.array;
  const innerAt = (INNER_M / reachM) ** (1 / 2.12) + 2 / cells;
  const inner: number[] = [];
  const slices: number[][] = Array.from({ length: SLICES }, () => []);
  const warp = (v: number): number => Math.sign(v) * Math.abs(v) ** 2.12;
  for (let i = 0; i < src.length; i += 3) {
    const [a, b, c] = [src[i], src[i + 1], src[i + 2]];
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    if (Math.max(Math.abs(x), Math.abs(z)) < innerAt) {
      inner.push(a, b, c);
      continue;
    }
    const turn = Math.atan2(warp(x), warp(z)) / (Math.PI * 2);
    slices[Math.floor((turn - Math.floor(turn)) * SLICES) % SLICES].push(a, b, c);
  }
  // The round is stored twice, so that any run of slices lies in one piece.
  const round = slices.reduce((n, s) => n + s.length, 0);
  const index = new Uint32Array(round * 2);
  const starts: number[] = [];
  let n = 0;
  for (const s of [...slices, ...slices]) {
    starts.push(n);
    index.set(s, n);
    n += s.length;
  }
  starts.push(n);

  const part = (idx: THREE.BufferAttribute): THREE.Mesh<THREE.BufferGeometry> => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(grid.attributes)) g.setAttribute(name, a);
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  };
  const outer = part(new THREE.BufferAttribute(index, 1));
  outer.onBeforeRender = (_r, _s, camera): void => {
    const cam = camera as THREE.PerspectiveCamera;
    const e = cam.matrixWorld.elements;
    const near = Math.hypot(e[12] - center.value.x, e[14] - center.value.y) < CAMERA_OFF_M;
    const seen = near && cam.isPerspectiveCamera ? azimuthsSeen(cam) : null;
    if (!seen) {
      outer.geometry.setDrawRange(0, round);
      return;
    }
    // One slice more on each side, because a triangle belongs to the slice of its middle.
    const step = (Math.PI * 2) / SLICES;
    const from = Math.floor((seen.from - MARGIN) / step) - 1;
    const to = Math.ceil((seen.from + seen.span + MARGIN) / step) + 1;
    const a = ((from % SLICES) + SLICES) % SLICES;
    const b = a + Math.min(SLICES, to - from);
    outer.geometry.setDrawRange(starts[a], starts[b] - starts[a]);
  };
  const land = new THREE.Group();
  land.add(part(new THREE.BufferAttribute(new Uint32Array(inner), 1)), outer);
  return land;
}
