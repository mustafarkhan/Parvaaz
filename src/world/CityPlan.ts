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
export const PLANNED: TheaterId[] = ['islamabad', 'lahore'];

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

export function showPlan(plan: CityPlan | undefined): void {
  const { tPlan, uPlan } = planUniforms;
  tPlan.value?.dispose();
  tPlan.value = null;
  uPlan.value.set(plan?.x ?? 0, plan?.z ?? 0, plan?.spanM ?? 0);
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
