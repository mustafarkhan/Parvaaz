import * as THREE from 'three';

/**
 * Swaps the meshes of far-away vehicles, ships and aircraft for simplified copies.
 *
 * Corners are merged on a grid whose cells are about one screen pixel at the distance where the swap happens, so the
 * change cannot be seen. A missile battery three kilometres away is a few pixels wide but has 200,000 triangles.
 */

/** Meshes below this gain nothing. */
const MIN_TRIANGLES = 600;
/** Grid cell as a fraction of the mesh size, kept between these limits in metres. */
const CELL_LIMITS_M: [number, number] = [0.25, 1.2];
const CELL_FRACTION = 1 / 60;
/** How many screen pixels one grid cell may cover. */
const MAX_CELL_PX = 1.1;
/** A part that covers less of the screen than this is not drawn at all. */
const MIN_PX = 1.3;
/** Simplifying is spread over frames. */
const BUDGET_MS = 4;

interface Simplified {
  geometry: THREE.BufferGeometry;
  cell: number;
}

export function simplifyOnGrid(source: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const pos = source.attributes.position as THREE.BufferAttribute;
  const normal = source.attributes.normal as THREE.BufferAttribute | undefined;
  const index = source.index;
  const corner = new Int32Array(pos.count).fill(-1);
  const byCell = new Map<number, number>();
  const kept: number[] = [];
  const low = source.boundingBox ?? (source.computeBoundingBox(), source.boundingBox!);
  const nx = Math.ceil((low.max.x - low.min.x) / cell) + 2;
  const ny = Math.ceil((low.max.y - low.min.y) / cell) + 2;

  const merged = (v: number): number => {
    if (corner[v] >= 0) return corner[v];
    const x = Math.round((pos.getX(v) - low.min.x) / cell);
    const y = Math.round((pos.getY(v) - low.min.y) / cell);
    const z = Math.round((pos.getZ(v) - low.min.z) / cell);
    // Faces that look different ways keep their own corners, or the shading would smear around edges.
    const side = normal ? (normal.getX(v) > 0 ? 1 : 0) + (normal.getY(v) > 0 ? 2 : 0) + (normal.getZ(v) > 0 ? 4 : 0) : 0;
    const key = ((z * ny + y) * nx + x) * 8 + side;
    let k = byCell.get(key);
    if (k === undefined) {
      k = kept.length;
      kept.push(v);
      byCell.set(key, k);
    }
    corner[v] = k;
    return k;
  };

  const cellOf = (k: number, axis: 'getX' | 'getY' | 'getZ'): number => Math.round(pos[axis](kept[k]) / cell);
  const sameCell = (a: number, b: number): boolean =>
    a === b || (cellOf(a, 'getX') === cellOf(b, 'getX') && cellOf(a, 'getY') === cellOf(b, 'getY') && cellOf(a, 'getZ') === cellOf(b, 'getZ'));

  const groups: Array<{ start: number; count: number; materialIndex?: number }> = [];
  const out: number[] = [];
  const total = index ? index.count : pos.count;
  const ranges = source.groups.length ? source.groups : [{ start: 0, count: total, materialIndex: undefined }];
  for (const range of ranges) {
    const start = out.length;
    const end = Math.min(total, range.start + range.count);
    for (let i = range.start; i + 2 < end; i += 3) {
      const a = merged(index ? index.getX(i) : i);
      const b = merged(index ? index.getX(i + 1) : i + 1);
      const c = merged(index ? index.getX(i + 2) : i + 2);
      if (!sameCell(a, b) && !sameCell(b, c) && !sameCell(a, c)) out.push(a, b, c);
    }
    if (source.groups.length) groups.push({ start, count: out.length - start, materialIndex: range.materialIndex });
  }

  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const size = attribute.itemSize;
    const data = new Float32Array(kept.length * size);
    for (let k = 0; k < kept.length; k++) for (let c = 0; c < size; c++) data[k * size + c] = attribute.getComponent(kept[k], c);
    result.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  result.setIndex(out);
  for (const g of groups) result.addGroup(g.start, g.count, g.materialIndex);
  result.boundingBox = low.clone();
  result.boundingSphere = (source.boundingSphere ?? (source.computeBoundingSphere(), source.boundingSphere!)).clone();
  return result;
}

const triangles = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;

export class DistantDetail {
  /** One simplified copy for each source geometry, or null when it is not worth having. */
  private readonly simplified = new WeakMap<THREE.BufferGeometry, Simplified | null>();
  private readonly full = new WeakMap<THREE.Mesh, THREE.BufferGeometry>();
  private readonly centre = new THREE.Vector3();
  private spentMs = 0;
  /** Parts too small to see, with the layers they were on. */
  private readonly hidden = new Map<THREE.Mesh, number>();

  /** Brings back every part, for a camera with a longer lens. */
  public showAll(): void {
    for (const [mesh, mask] of this.hidden) mesh.layers.mask = mask;
    this.hidden.clear();
  }

  /** `keepFull` is drawn in full detail at any distance, because the targeting pod looks at it through a long lens. */
  public update(roots: Iterable<THREE.Object3D | null | undefined>, camera: THREE.PerspectiveCamera, screenHeightPx: number, keepFull?: THREE.Object3D | null): void {
    const pixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / camera.zoom / screenHeightPx;
    this.spentMs = 0;
    this.showAll();
    for (const root of roots) {
      if (!root) continue;
      root.traverseVisible((o) => {
        const mesh = o as THREE.Mesh;
        // Land, sea and trees are shaped by their shaders, so their stored corners mean nothing here. They are never culled.
        if (mesh.isMesh && mesh.frustumCulled && !(mesh as THREE.InstancedMesh).isInstancedMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) this.pick(mesh, camera, pixel, root === keepFull);
      });
    }
  }

  private pick(mesh: THREE.Mesh, camera: THREE.PerspectiveCamera, pixel: number, keepFull: boolean): void {
    const source = this.full.get(mesh) ?? mesh.geometry;
    if (!source.boundingSphere) source.computeBoundingSphere();
    const sphere = source.boundingSphere!;
    const scale = mesh.matrixWorld.getMaxScaleOnAxis();
    const radius = sphere.radius * scale;
    const distance = this.centre.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(camera.position) - radius;
    if (!keepFull && radius * 2 < distance * pixel * MIN_PX && mesh.layers.mask === 1) {
      this.hidden.set(mesh, mesh.layers.mask);
      mesh.layers.mask = 0;
      return;
    }
    // Monuments are light, and large enough that merged corners would show as smeared colours.
    if (mesh.userData.keepDetail || this.simplified.get(source) === null) return;

    let simple = this.simplified.get(source);
    const cellM = simple ? simple.cell * scale : THREE.MathUtils.clamp(radius * 2 * CELL_FRACTION, ...CELL_LIMITS_M);
    const isSimple = mesh.geometry !== source;
    // The margin stops a mesh right at the limit from switching back and forth.
    const far = !keepFull && cellM < distance * pixel * MAX_CELL_PX * (isSimple ? 1.12 : 1);
    if (far === isSimple) return;
    if (!far) {
      mesh.geometry = source;
      return;
    }
    if (!simple) {
      if (triangles(source) < MIN_TRIANGLES || source.morphAttributes.position) {
        this.simplified.set(source, null);
        return;
      }
      if (this.spentMs > BUDGET_MS) return;
      const t = performance.now();
      const geometry = simplifyOnGrid(source, cellM / scale);
      this.spentMs += performance.now() - t;
      simple = triangles(geometry) < triangles(source) * 0.7 ? { geometry, cell: cellM / scale } : null;
      this.simplified.set(source, simple);
      if (!simple) return;
    }
    this.full.set(mesh, source);
    mesh.geometry = simple.geometry;
  }
}
