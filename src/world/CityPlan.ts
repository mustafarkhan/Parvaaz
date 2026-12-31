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
export const PLANNED: TheaterId[] = ['islamabad', 'lahore', 'delhi', 'mumbai', 'karachi', 'sialkot', 'kashmir'];

/** A second city on the same map, by the name of its plan. */
export const SECOND_CITY: Partial<Record<TheaterId, string>> = { sialkot: 'jammu', lahore: 'amritsar' };

export function decodePlan(raw: ArrayBuffer): CityPlan {
  const [x, z, spanM, texels] = new Int32Array(raw, 0, 4);
  if (raw.byteLength !== 16 + texels * texels * 2) throw new Error('City plan is damaged');
  return { x, z, spanM, texels, data: new Uint16Array(raw, 16) };
}

/** The plans of the cities on this map, the greatest first. */
export async function loadPlans(id: TheaterId): Promise<CityPlan[]> {
  if (!PLANNED.includes(id)) return [];
  const second = SECOND_CITY[id];
  return Promise.all([id, ...(second ? [second] : [])].map(loadPlan));
}

async function loadPlan(name: string): Promise<CityPlan> {
  const res = await fetch(`/towns/${name}.plan`);
  if (!res.ok || !res.body) throw new Error(`/towns/${name}.plan: HTTP ${res.status}`);
  return decodePlan(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/**
 * Shared by the ground, the trees and the houses. z of uPlan is the width of the plan, 0 where there is none.
 * A house of so many cubic metres is drawn up to uDetail * sqrt(bulk + 200) metres away.
 */
export const planUniforms = { tPlan: { value: null as THREE.Texture | null }, uPlan: { value: new THREE.Vector3() }, uDetail: { value: 1e6 }, uPlanShown: { value: 1 } };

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

interface ShownPlan {
  plan: CityPlan;
  picture: THREE.DataTexture;
  trees: TreeCells;
  sent: boolean;
}
let shown: ShownPlan[] = [];
let current: ShownPlan | undefined;

function use(next: ShownPlan | undefined): void {
  current = next;
  planUniforms.tPlan.value = next?.picture ?? null;
  planUniforms.uPlan.value.set(next?.plan.x ?? 0, next?.plan.z ?? 0, next?.plan.spanM ?? 0);
  planTrees.value = next?.trees ?? null;
}

/** Makes these the plans of the map. */
export function showPlans(plans: CityPlan[]): void {
  for (const s of shown) s.picture.dispose();
  shown = plans.map((plan) => {
    // 4 bits a value: a quarter of what the photo of the land takes on the graphics card
    const t = new THREE.DataTexture(plan.data, plan.texels, plan.texels, THREE.RGBAFormat, THREE.UnsignedShort4444Type);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return { plan, picture: t, trees: new TreeCells(plan), sent: false };
  });
  use(shown[0]);
  planUniforms.uPlanShown.value = 1;
}

/** Two cities of one map lie far apart. The ground, the trees and the houses use the plan of the nearer one. */
export function followPlans(x: number, z: number, renderer: THREE.WebGLRenderer | null): void {
  if (shown.length < 2) return;
  // Both pictures go to the graphics card at the start, or the flight would halt for a moment half way.
  if (renderer) for (const s of shown) if (!s.sent) {
    renderer.initTexture(s.picture);
    s.sent = true;
  }
  const away = (s: ShownPlan): number => Math.hypot(s.plan.x - x, s.plan.z - z);
  const nearest = shown.reduce((a, b) => (away(b) < away(a) ? b : a));
  const change = nearest !== current && (!current || away(nearest) < away(current) - 1000);
  // Seen from high up both cities are in view, so the one gives way to the other bit by bit. A sortie that starts close to one has it at once.
  const v = planUniforms.uPlanShown;
  const step = renderer && away(nearest) > nearest.plan.spanM ? 1 / 90 : 1;
  v.value = Math.min(1, Math.max(0, v.value + (change ? -step : step)));
  if (change && v.value === 0) {
    use(nearest);
    if (step === 1) v.value = 1;
  }
}

/** cityShare: 1 inside the plan, falling to 0 at its edge. */
export const PLAN_GLSL = /* glsl */ `
  uniform sampler2D tPlan;
  uniform vec3 uPlan;
  uniform float uDetail;
  uniform float uPlanShown;
  vec2 planUv(vec2 p) { return uPlan.z > 0.0 ? (p - uPlan.xy) / uPlan.z + 0.5 : vec2(0.0); }
  float cityShare(vec2 uv) {
    vec2 q = abs(uv - 0.5);
    return uPlan.z > 0.0 ? uPlanShown * (1.0 - smoothstep(0.47, 0.499, max(q.x, q.y))) : 0.0;
  }
`;
