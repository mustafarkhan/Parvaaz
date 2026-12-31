import * as THREE from 'three';
import { TheaterId } from '../types/sim';

/**
 * The ground plan of a real city, drawn by tools/bake/bake_city_plan.py from mapped streets and outlines: a square of
 * texels with four values each: street, roof, tree crowns, and ground (0 bare, half grass, full water).
 */
export interface CityPlan {
  x: number;
  z: number;
  spanM: number;
  texels: number;
  data: Uint16Array<ArrayBuffer>;
}

/** The maps whose city has a plan of its own. */
export const PLANNED: TheaterId[] = ['islamabad', 'lahore', 'delhi', 'mumbai', 'karachi'];

export function decodePlan(raw: ArrayBuffer): CityPlan {
  const [x, z, spanM, texels] = new Int32Array(raw, 0, 4);
  if (raw.byteLength !== 16 + texels * texels * 2) throw new Error('City plan is damaged');
  return { x, z, spanM, texels, data: new Uint16Array(raw, 16) };
}

export async function loadPlan(id: TheaterId): Promise<CityPlan | undefined> {
  if (!PLANNED.includes(id)) return undefined;
  const res = await fetch(`/towns/${id}.plan`);
  if (!res.ok || !res.body) throw new Error(`/towns/${id}.plan: HTTP ${res.status}`);
  return decodePlan(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/**
 * Shared by the ground, the trees and the houses. z of uPlan is the width of the plan, 0 where there is none.
 * A house of so many cubic metres is drawn up to uDetail * sqrt(bulk + 200) metres away.
 */
export const planUniforms = { tPlan: { value: null as THREE.Texture | null }, uPlan: { value: new THREE.Vector3() }, uDetail: { value: 1e6 } };

/** Squares of this many metres, the same as those of the forest. */
const TREE_CELL_M = 10;

/** Where in the city a tree can stand, so that the graphics card need not look at the other places. */
export class TreeCells {
  /** The first square, counted from the middle of the map, and how many there are in a row. */
  public readonly x0: number;
  public readonly z0: number;
  public readonly side: number;
  /** 0: the plan has no crown there. 1: it may have one. 2: too near the edge of the plan to tell. */
  public readonly cells: Uint8Array;

  constructor({ x, z, spanM, texels, data }: CityPlan) {
    const [west, north, texelM] = [x - spanM / 2, z - spanM / 2, spanM / texels];
    this.x0 = Math.floor(west / TREE_CELL_M);
    this.z0 = Math.floor(north / TREE_CELL_M);
    this.side = Math.ceil(spanM / TREE_CELL_M) + 1;
    this.cells = new Uint8Array(this.side * this.side);
    // A texel reaches half its width into its neighbours, where the graphics card blends them.
    const cell = (texel: number, from: number, first: number): number => Math.min(this.side - 1, Math.max(0, Math.floor((from + texel * texelM) / TREE_CELL_M) - first));
    const columns = Array.from({ length: texels }, (_, i) => [cell(i - 0.5, west, this.x0), cell(i + 1.5, west, this.x0)]);
    for (let j = 0; j < texels; j++) {
      const [k0, k1] = [cell(j - 0.5, north, this.z0), cell(j + 1.5, north, this.z0)];
      for (let i = 0; i < texels; i++) {
        if (!(data[j * texels + i] & 0xf0)) continue;
        const [i0, i1] = columns[i];
        this.cells[k0 * this.side + i0] = this.cells[k0 * this.side + i1] = this.cells[k1 * this.side + i0] = this.cells[k1 * this.side + i1] = 1;
      }
    }
    // Towards its edge the plan gives way to the photo of the land.
    const edge = Math.ceil((spanM * 0.02) / TREE_CELL_M) + 1;
    for (let k = 0; k < this.side; k++) for (let i = 0; i < this.side; i++) if (Math.min(i, k, this.side - 1 - i, this.side - 1 - k) < edge) this.cells[k * this.side + i] = 2;
  }

  /** At so many metres east and south of the middle of the map. */
  public at(x: number, z: number): number {
    const [i, k] = [Math.floor(x / TREE_CELL_M) - this.x0, Math.floor(z / TREE_CELL_M) - this.z0];
    return i < 0 || k < 0 || i >= this.side || k >= this.side ? 2 : this.cells[k * this.side + i];
  }
}

/** Those of the city that is shown. */
export const planTrees = { value: null as TreeCells | null };

export function showPlan(plan: CityPlan | undefined): void {
  const { tPlan, uPlan } = planUniforms;
  tPlan.value?.dispose();
  tPlan.value = null;
  uPlan.value.set(plan?.x ?? 0, plan?.z ?? 0, plan?.spanM ?? 0);
  planTrees.value = plan ? new TreeCells(plan) : null;
  if (!plan) return;
  // 4 bits a value: a quarter of what the photo of the land takes on the graphics card
  const t = new THREE.DataTexture(plan.data, plan.texels, plan.texels, THREE.RGBAFormat, THREE.UnsignedShort4444Type);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  tPlan.value = t;
}

/** cityShare: 1 inside the plan, falling to 0 at its edge. */
export const PLAN_GLSL = /* glsl */ `
  uniform sampler2D tPlan;
  uniform vec3 uPlan;
  uniform float uDetail;
  vec2 planUv(vec2 p) { return uPlan.z > 0.0 ? (p - uPlan.xy) / uPlan.z + 0.5 : vec2(0.0); }
  float cityShare(vec2 uv) {
    vec2 q = abs(uv - 0.5);
    return uPlan.z > 0.0 ? 1.0 - smoothstep(0.47, 0.499, max(q.x, q.y)) : 0.0;
  }
`;
