import { atMonument, MONUMENTS } from '../data/monuments';
import * as THREE from 'three';
import { SHADE_FILL_GLSL } from '../shaders/SimShaders';
import { TheaterId } from '../types/sim';
import { BASE_PAD, BattleLayout } from './BattleLayout';
import { CityPlan, followPlans, loadPlans, PLAN_GLSL, planUniforms, showPlans } from './CityPlan';
import { daylight, land, LAND_GLSL } from './Conditions';
import { ROAD_CELL_M, ROAD_CELLS } from './RoadShader';
import { REAL_TERRAIN_SIZE_M } from './TerrainGrid';

/** Real houses, roads and railways from OpenStreetMap, packed by tools/bake/bake_towns.py. */
export interface TownMap {
  count: number;
  /** x, z, width, length in metres, heading in radians, storeys. */
  houses: Float32Array;
  roads: Array<{ halfM: number; pts: Float32Array }>;
  /** For the maps with a city: how much of each 250 m square lies under roofs, row by row from the north-west. */
  roofs?: Uint8Array;
  /** With them, the list holds every house of those cities, in each cell the bulkiest first. */
  plans?: CityPlan[];
}

const F = 6;
const ROOF_CELLS = 256;
const HALF = REAL_TERRAIN_SIZE_M / 2;
/** Houses are drawn this far, and never more than this many at once. */
const REACH_M = 8500;
const MOST = 48000;
const CELL_M = 500;
const CELLS = REAL_TERRAIN_SIZE_M / CELL_M;
/**
 * In a city with a plan a house of so many cubic metres is drawn up to DETAIL * sqrt(bulk + 200) metres away. The plan shows the
 * roofs of the others. In a dense quarter the detail falls until about MOST_IN_CITY houses are left around the camera.
 */
const DETAIL = 92;
const MOST_IN_CITY = 10000;
/** The list of houses is made anew after this many metres. */
const STEP_M = 350;
/** Chimneys, water tanks and stair rooms are only drawn on this many houses, the nearest ones. */
const MOST_EXTRAS = 4000;
/** The shadows of the houses are drawn over this much ground around the camera. */
const SHADE_SPAN_M = 3600;
const SHADE_PX = 3072;

/** How many houses of a cell are bulky enough to be seen m metres away. The bulkiest come first in it. */
function enough(sizes: Float32Array, cell: { from: number; to: number }, m: number, detail: number): number {
  const least = (Math.max(0, m) / detail) ** 2 - 200;
  let low = 0;
  let high = cell.to - cell.from;
  while (least > 0 && low < high) {
    const at = (low + high) >> 1;
    const i = (cell.from + at) * 4;
    if (sizes[i] * sizes[i + 1] * sizes[i + 2] >= least) low = at + 1;
    else high = at;
  }
  return high;
}

export function decodeTowns(raw: ArrayBuffer): TownMap {
  const v = new DataView(raw);
  const count = v.getUint32(0, true);
  const words = v.getUint32(4, true);
  const end = 8 + count * 8 + words * 2;
  if (raw.byteLength !== end && raw.byteLength !== end + ROOF_CELLS ** 2) throw new Error('Town file is damaged');
  const metres = (at: number): number => (v.getUint16(at, true) / 65535) * REAL_TERRAIN_SIZE_M - HALF;
  const houses = new Float32Array(count * F);
  for (let i = 0; i < count; i++) {
    const at = 8 + i * 8;
    // The file has the heading of the short side, the game uses that of the long one
    houses.set([metres(at), metres(at + 2), v.getUint8(at + 4) / 2, v.getUint8(at + 5) / 2, (v.getUint8(at + 6) / 256 + 0.5) * Math.PI, v.getUint8(at + 7)], i * F);
  }
  const roads: TownMap['roads'] = [];
  let at = 8 + count * 8;
  while (at < end) {
    const halfM = v.getUint16(at, true) / 10;
    const n = v.getUint16(at + 2, true);
    const pts = new Float32Array(n * 2);
    for (let k = 0; k < n * 2; k++) pts[k] = metres(at + 4 + k * 2);
    roads.push({ halfM, pts });
    at += 4 + n * 4;
  }
  return { count, houses, roads, roofs: raw.byteLength > end ? new Uint8Array(raw, end) : undefined };
}

const maps = new Map<TheaterId, TownMap>();
export const getTowns = (id: TheaterId): TownMap | undefined => maps.get(id);

export async function loadTowns(id: TheaterId): Promise<void> {
  if (maps.has(id)) return;
  const res = await fetch(`/towns/${id}.bin`);
  if (!res.ok) throw new Error(`/towns/${id}.bin: HTTP ${res.status}`);
  const [map, plans] = await Promise.all([res.arrayBuffer().then(decodeTowns), loadPlans(id)]);
  maps.set(id, { ...map, plans });
}


/** What the grid says about how built-up a place is goes up to here less a little. This and more is a park. */
const PARK = 255;
/** Where nobody waters a lawn. */
const DRY: TheaterId[] = ['thar', 'kargil', 'sircreek'];

/**
 * Each cell of the grid remembers the straight line of the nearest road: its direction, how far it passes from the
 * middle of the cell, and its width. The ground shader draws the road from that with a sharp edge at any distance,
 * which a picture of the same size could not. The last channel says how built-up the place is.
 */
export function roadGrid(map: TownMap): Uint8Array<ArrayBuffer> {
  const n = ROAD_CELLS;
  const out = new Uint8Array(n * n * 4);
  const best = new Float32Array(n * n).fill(44);
  const cell = (m: number): number => (m + HALF) / ROAD_CELL_M - 0.5;
  for (const { halfM, pts } of map.roads) {
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const [ax, az, bx, bz] = [pts[k], pts[k + 1], pts[k + 2], pts[k + 3]];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      let turn = Math.atan2(dz, dx);
      if (turn < 0) turn += Math.PI;
      if (turn >= Math.PI) turn -= Math.PI;
      const nx = -Math.sin(turn);
      const nz = Math.cos(turn);
      const reach = 44 / ROAD_CELL_M;
      const [x0, x1] = [Math.max(0, Math.ceil(cell(Math.min(ax, bx)) - reach)), Math.min(n - 1, Math.floor(cell(Math.max(ax, bx)) + reach))];
      const [z0, z1] = [Math.max(0, Math.ceil(cell(Math.min(az, bz)) - reach)), Math.min(n - 1, Math.floor(cell(Math.max(az, bz)) + reach))];
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const px = (x + 0.5) * ROAD_CELL_M - HALF;
          const pz = (z + 0.5) * ROAD_CELL_M - HALF;
          const u = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (len * len)));
          const d = Math.hypot(px - ax - dx * u, pz - az - dz * u) - halfM;
          const i = z * n + x;
          if (d >= best[i]) continue;
          const off = (ax - px) * nx + (az - pz) * nz;
          if (Math.abs(off) > 47.5) continue;
          best[i] = d;
          out[i * 4] = Math.min(255, Math.round((turn / Math.PI) * 255));
          out[i * 4 + 1] = Math.round((off / 96 + 0.5) * 255);
          out[i * 4 + 2] = Math.round(halfM * 10);
        }
    }
  }
  // Built-up area: houses counted in blocks of 125 m, then smoothed.
  const b = n / 4;
  let dense = new Float32Array(b * b);
  for (let i = 0; i < map.count; i++) {
    const x = Math.floor(((map.houses[i * F] + HALF) / REAL_TERRAIN_SIZE_M) * b);
    const z = Math.floor(((map.houses[i * F + 1] + HALF) / REAL_TERRAIN_SIZE_M) * b);
    if (x >= 0 && z >= 0 && x < b && z < b) dense[z * b + x] += 1 / 9;
  }
  for (let pass = 0; pass < 2; pass++) {
    const soft = new Float32Array(b * b);
    for (let z = 1; z < b - 1; z++) for (let x = 1; x < b - 1; x++) for (const s of [-b - 1, -b, -b + 1, -1, 0, 1, b - 1, b, b + 1]) soft[z * b + x] += dense[z * b + x + s] / 9;
    dense = soft;
  }
  // Small houses are missing from the list, but not from the city.
  const roofs = map.roofs;
  if (roofs) {
    const roof = (x: number, z: number): number => roofs[Math.min(ROOF_CELLS - 1, Math.max(0, z)) * ROOF_CELLS + Math.min(ROOF_CELLS - 1, Math.max(0, x))] / 255;
    for (let z = 0; z < b; z++) for (let x = 0; x < b; x++) {
      const [u, v] = [((x + 0.5) * ROOF_CELLS) / b - 0.5, ((z + 0.5) * ROOF_CELLS) / b - 0.5];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [p, q] = [u - i, v - j];
      dense[z * b + x] = Math.max(dense[z * b + x], (roof(i, j) * (1 - p) + roof(i + 1, j) * p) * (1 - q) + (roof(i, j + 1) * (1 - p) + roof(i + 1, j + 1) * p) * q);
    }
  }
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) out[(z * n + x) * 4 + 3] = Math.min(PARK - 15, dense[(z >> 2) * b + (x >> 2)] * 255);
  return out;
}

/** One house: walls that reach below the ground, and a roof with a ridge along the long side. Part 0 is wall, 1 is roof. */
function houseGeometry(): THREE.InstancedBufferGeometry {
  const p: number[] = [];
  const part: number[] = [];
  // Height: -1 is the foundation, 0 the eaves, 1 the ridge. Triangles run clockwise, because the shader mirrors the house
  // where it turns it: only the outside is drawn.
  const face = (kind: number, side: number, ...v: number[][]): void => {
    for (const q of v.length === 4 ? [v[0], v[1], v[2], v[2], v[1], v[3]] : v) {
      p.push(...q);
      part.push(kind, side);
    }
  };
  const h = 0.5;
  for (const s of [-1, 1]) {
    const a = [s * h, -1, -s * h];
    const b = [s * h, 0, -s * h];
    const c = [s * h, -1, s * h];
    const d = [s * h, 0, s * h];
    face(0, 1, a, c, b, d);
    face(0, 0, [-s * h, -1, s * h], [-s * h, 0, s * h], [s * h, -1, s * h], [s * h, 0, s * h]);
    face(0, 0, [-s * h, 0, s * h], [0, 1, s * h], [s * h, 0, s * h]);
    const o = 0.56;
    face(1, 1, [s * o, 0, -s * o], [s * o, 0, s * o], [0, 1, -s * o], [0, 1, s * o]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2));
  return g;
}

/** What stands on and beside a house, as boxes: 2 is a chimney or stair room, 3 a water tank, 4 the roof over the door. */
function extrasGeometry(): THREE.InstancedBufferGeometry {
  const p: number[] = [];
  const part: number[] = [];
  for (const kind of [2, 3, 4]) {
    const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const at = box.attributes.position;
    const n = box.attributes.normal;
    for (let k = 0; k < at.count; k++) {
      const i = k - (k % 3) + [0, 2, 1][k % 3];
      // The underside is only worth drawing on the roof over the door.
      if (kind !== 4 && n.getY(i) < -0.5) continue;
      p.push(at.getX(i), at.getY(i) + 0.5, at.getZ(i));
      part.push(kind, Math.abs(n.getX(i)) > 0.5 ? 1 : Math.abs(n.getY(i)) > 0.5 ? 2 : 0);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2));
  return g;
}

/** Roof shape of a house, shared by the houses and their shadows. */
const HOUSE_SHAPE_GLSL = /* glsl */ `
  bool flatRoof(vec4 size) { return size.x > 19.0 || uBiome == 2 || (uBiome == 1 && fract(abs(size.w) * 5.7) > 0.6); }
  float roofRise(vec4 size) { return flatRoof(size) ? 0.0 : size.x * (uBiome == 0 ? 0.36 : 0.2); }
`;

/** Pictures the shadows of the houses from above, so the ground can darken under them whatever its slope. */
class TownShade {
  public readonly uniforms = { tTownShade: { value: null as THREE.Texture | null }, uTownShade: { value: new THREE.Vector3(0, 0, 0) } };
  private readonly target = new THREE.WebGLRenderTarget(SHADE_PX, SHADE_PX, {
    format: THREE.RedFormat,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly sun = { value: new THREE.Vector3() };

  constructor(place: THREE.InstancedBufferAttribute, size: THREE.InstancedBufferAttribute, uBiome: { value: number }) {
    // The outline of a box and its shadow has six corners. x and y pick the corner, z says if it moves with the shadow.
    const ring = [[-1, -1, 0], [1, -1, 0], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, 1, 0]];
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5].flatMap((i) => ring[i]), 3));
    this.geometry.setAttribute('aPlace', place);
    this.geometry.setAttribute('aSize', size);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAt: this.uniforms.uTownShade, uSun: this.sun, uBiome, uDetail: planUniforms.uDetail },
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace;
        attribute vec4 aSize;
        uniform vec3 uAt;
        uniform vec3 uSun;
        uniform float uDetail;
        uniform int uBiome;
        ${HOUSE_SHAPE_GLSL}
        void main() {
          float ca = cos(aPlace.w), sa = sin(aPlace.w);
          vec2 fall = -uSun.xz / max(uSun.y, 0.02) * (aSize.z + 0.6 * roofRise(aSize));
          fall *= min(1.0, 70.0 / max(length(fall), 0.01));
          vec2 d = vec2(-sa * fall.x + ca * fall.y, ca * fall.x + sa * fall.y);
          vec2 away = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
          vec2 q = position.xy * away * (aSize.xy * 0.5 + 0.4) + d * position.z;
          vec2 at = aPlace.xz + vec2(-sa * q.x + ca * q.y, ca * q.x + sa * q.y);
          // A house too far away to be drawn has no shadow either
          float lastM = uDetail * sqrt(aSize.x * aSize.y * aSize.z + 200.0);
          at = mix(at, aPlace.xz, smoothstep(0.86 * lastM, lastM, distance(aPlace.xz, uAt.xy)));
          gl_Position = vec4((at - uAt.xy) / uAt.z * 2.0, 0.0, 1.0);
        }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    });
    const mesh = new THREE.Mesh(this.geometry, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.uniforms.tTownShade.value = this.target.texture;
  }

  public draw(renderer: THREE.WebGLRenderer, x: number, z: number, count: number, sun: THREE.Vector3): void {
    // A sun on the horizon throws no shadow worth drawing.
    const span = sun.y > 0.03 ? SHADE_SPAN_M : 0;
    this.uniforms.uTownShade.value.set(x, z, span);
    if (!span) return;
    this.sun.value.copy(sun);
    this.geometry.instanceCount = count;
    const before = renderer.getRenderTarget();
    const colour = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(colour, alpha);
    renderer.shadowMap.autoUpdate = auto;
  }
}

/** The houses of the towns around the jet. */
export class Towns {
  public readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly extras: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly shade: TownShade;
  private readonly shadeSun = new THREE.Vector3();
  public readonly roads = { tRoads: { value: null as THREE.DataTexture | null }, uRoads: { value: false } };
  private place = new Float32Array(0);
  private size = new Float32Array(0);
  private cells: Array<{ x: number; z: number; from: number; to: number }> = [];
  private readonly nearPlace: THREE.InstancedBufferAttribute;
  private readonly nearSize: THREE.InstancedBufferAttribute;
  /** The part of the houses around the camera that may be on the screen, in the same order. Only these are drawn. */
  private readonly seenPlace: THREE.InstancedBufferAttribute;
  private readonly seenSize: THREE.InstancedBufferAttribute;
  /** Where the houses of each cell stand in the list of near ones. */
  private near: Array<{ from: number; to: number; x: number; z: number; box: THREE.Box3 }> = [];
  private readonly view = new THREE.Frustum();
  private readonly viewMatrix = new THREE.Matrix4();
  /** The town as it stood before the war, and the map it came from. */
  private whole = new Float32Array(0);
  private from: TownMap | undefined;
  private readonly last = new THREE.Vector2(Infinity, Infinity);
  /** What the houses are like: 0 of the hills with pitched roofs, 1 of the desert, 2 of the plains and great cities. */
  public readonly biome = { value: 0 };
  private readonly eye = { value: new THREE.Vector2() };
  /** What DETAIL is here and now, and where it is heading. */
  private readonly detail = planUniforms.uDetail;
  private detailNext = 1e6;

  constructor(shared: { tLand: { value: THREE.Texture | null }; tLandNormal: { value: THREE.Texture | null } }) {
    const g = houseGeometry();
    const more = extrasGeometry();
    this.nearPlace = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.nearSize = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.seenPlace = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.seenSize = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    for (const q of [g, more]) {
      q.setAttribute('aPlace', this.seenPlace);
      q.setAttribute('aSize', this.seenSize);
      q.instanceCount = 0;
    }
    this.shade = new TownShade(this.nearPlace, this.nearSize, this.biome);
    Object.assign(this.roads, this.shade.uniforms);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true, envMapIntensity: 0.6 });
    mat.customProgramCacheKey = () => 'town-houses';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, land, planUniforms, { uDaylight: daylight, uBiome: this.biome, tLandNormal: shared.tLandNormal, tLand: shared.tLand, uEyeXZ: this.eye });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', /* glsl */ `
          #include <common>
          attribute vec2 aPart;
          attribute vec4 aPlace;
          attribute vec4 aSize;
          uniform vec2 uEyeXZ;
          uniform sampler2D tLandNormal;
          varying vec4 vWall;
          varying vec3 vKind;
          varying float vSun;
          varying vec3 vHigh;
          varying vec4 vTone;
          uniform sampler2D tLand;
          ${PLAN_GLSL}
        `)
        .replace('#include <begin_vertex>', /* glsl */ `
          float seen = 1.0 - smoothstep(${(REACH_M * 0.86).toFixed(1)}, ${REACH_M.toFixed(1)}, distance(aPlace.xz, uEyeXZ));
          float lastM = uDetail * sqrt(aSize.x * aSize.y * aSize.z + 200.0);
          seen *= 1.0 - smoothstep(0.86 * lastM, lastM, distance(aPlace.xz, uEyeXZ));
          bool flatTop = flatRoof(aSize);
          float seed = fract(abs(aSize.w)), wallH = aSize.z * seen, rise = roofRise(aSize) * seen;
          vec3 q;
          if (aPart.x < 1.5) {
            q = vec3(position.x * aSize.x, position.y < -0.5 ? -7.0 : wallH + position.y * rise, position.z * aSize.y);
            // A flat roof lies a little below the top of the walls, which leaves a parapet around it.
            if (flatTop && aPart.x > 0.5) q = vec3(q.x * 0.888, wallH - 0.75, q.z * 0.888);
          } else {
            // Only whole houses with room for it have something on the roof.
            float pick = fract(seed * 61.7), has = step(0.0, aSize.w) * step(4.5, min(aSize.x, aSize.y)) * step(0.99, seen);
            vec3 box, at;
            if (aPart.x < 2.5) {
              box = flatTop ? vec3(2.7, 2.3, 3.4) : vec3(0.7, 1.5, 0.9);
              at = flatTop ? vec3(sign(pick - 0.5) * (aSize.x * 0.44 - 1.6), wallH - 0.75, (fract(seed * 17.3) - 0.5) * (aSize.y - 5.0)) : vec3(aSize.x * 0.12, wallH + rise * 0.72, (fract(seed * 17.3) - 0.5) * aSize.y * 0.7);
              has *= flatTop ? step(pick, 0.7) * step(6.5, min(aSize.x, aSize.y)) : step(pick, uBiome == 0 ? 0.75 : 0.2);
            } else if (aPart.x < 3.5) {
              box = vec3(1.3, 1.5, 1.3);
              at = vec3((fract(seed * 23.9) - 0.5) * (aSize.x * 0.8 - 1.5), wallH - 0.75, (fract(seed * 37.1) - 0.5) * (aSize.y * 0.8 - 1.5));
              has *= flatTop && uBiome != 0 ? step(0.3, pick) : 0.0;
            } else {
              // Over the door, which stands in the middle of a long wall.
              box = vec3(1.3, 0.16, 2.6);
              at = vec3(aSize.x * 0.5 + 0.6, 2.75, 1.45);
              has *= step(0.35, fract(seed * 7.9)) * step(3.0, wallH);
            }
            q = at + position * box * has;
          }
          float ca = cos(aPlace.w), sa = sin(aPlace.w);
          // The length runs along the heading of the outline's longer wall.
          vec3 transformed = aPlace.xyz + vec3(-sa * q.x + ca * q.z, q.y, ca * q.x + sa * q.z);
          vWall = vec4(q, aPart.y);
          vKind = vec3(aPart.x, aSize.w, flatTop ? 1.0 : 0.0);
          vHigh = vec3(wallH, aSize.xy * 0.5);
          vTone = vec4(textureLod(tLand, aPlace.xz / ${REAL_TERRAIN_SIZE_M}.0 + 0.5, 0.0).rgb, cityShare(planUv(aPlace.xz)));
          vSun = textureLod(tLandNormal, aPlace.xz / ${REAL_TERRAIN_SIZE_M}.0 + 0.5, 0.0).a;
        `)
        .replace('uniform vec2 uEyeXZ;', `uniform vec2 uEyeXZ;\nuniform int uBiome;\n${HOUSE_SHAPE_GLSL}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', /* glsl */ `
          #include <common>
          varying vec4 vWall;
          varying vec3 vKind;
          varying float vSun;
          varying vec3 vHigh;
          varying vec4 vTone;
          uniform int uBiome;
          uniform float uLamps;
          ${LAND_GLSL}
          ${SHADE_FILL_GLSL}
          float houseHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float houseNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(houseHash(vec3(i, 1.0)), houseHash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(houseHash(vec3(i + vec2(0.0, 1.0), 1.0)), houseHash(vec3(i + vec2(1.0, 1.0), 1.0)), f.x), f.y);
          }
          vec3 houseGlow = vec3(0.0);
        `)
        .replace('#include <color_fragment>', /* glsl */ `
          #include <color_fragment>
          float s = fract(abs(vKind.y));
          bool burnt = vKind.y < 0.0, flatTop = vKind.z > 0.5;
          vec3 paint;
          float px = max(fwidth(vWall.x), max(fwidth(vWall.y), fwidth(vWall.z)));
          // Dirt and weather, and bigger patches that still show from far away.
          bool upright = vWall.w < 1.5 && !(vKind.x > 0.5 && vKind.x < 1.5);
          vec2 skin = upright ? vec2(vWall.x + vWall.z, vWall.y) : vWall.xz;
          float blotch = houseNoise(skin * 0.35 + s * 90.0), fine = px > 0.8 ? 0.5 : mix(0.5, houseNoise(skin * 2.1 + s * 50.0), 1.0 - smoothstep(0.25, 0.8, px));
          if (vKind.x > 0.5 && vKind.x < 1.5) {
            if (flatTop) {
              // Bare or whitewashed concrete, with puddle stains and the shade of the parapet.
              paint = s < mix(0.25, 0.05, vTone.w) && uBiome == 2 ? vec3(0.2, 0.085, 0.055) : mix(vec3(0.2, 0.185, 0.165), vec3(0.34, 0.33, 0.31), fract(s * 5.3));
              // In a mapped city the satellite photo says how light the roofs of the quarter are.
              float seenLight = dot(vTone.rgb, vec3(0.3, 0.6, 0.1));
              paint = mix(paint, paint * mix(vec3(1.0), vTone.rgb / max(seenLight, 0.01), 0.25) * clamp(0.55 + seenLight * 2.6, 0.7, 1.35), vTone.w);
              paint *= (0.72 + 0.5 * blotch) * (0.82 + 0.36 * fine);
              vec2 edge = vHigh.yz * 0.98 - abs(vWall.xz);
              paint *= mix(0.55, 1.0, smoothstep(0.0, 1.1, min(edge.x, edge.y)));
            } else {
              vec3 tile = uBiome == 0 ? mix(vec3(0.125, 0.06, 0.038), vec3(0.07, 0.07, 0.075), step(0.45, s)) : mix(vec3(0.15, 0.085, 0.055), vec3(0.17, 0.165, 0.155), step(0.5, s));
              // Srinagar has roofs of tin: bare, or painted red and green.
              float tin = fract(s * 23.7);
              if (uBiome == 0 && vTone.w > 0.5) tile = tin < 0.5 ? vec3(0.2, 0.2, 0.195) : tin < 0.62 ? vec3(0.09, 0.09, 0.095) : tin < 0.86 ? vec3(0.17, 0.075, 0.055) : vec3(0.065, 0.12, 0.085);
              paint = tile * (0.75 + 0.6 * fract(s * 9.7)) * (0.7 + 0.6 * blotch) * (0.8 + 0.4 * fine);
              // Rows of tiles across the slope, and a pale ridge.
              float row = fract(vWall.x / 0.36), tileAt = fract(vWall.z / 0.3 + floor(vWall.x / 0.36) * 0.5);
              paint *= mix(1.0, (0.78 + 0.36 * row) * (0.86 + 0.28 * abs(tileAt - 0.5) * 2.0), 1.0 - smoothstep(0.06, 0.2, px));
              paint *= 1.0 + 0.45 * (1.0 - smoothstep(0.12, 0.2 + px, abs(vWall.x)));
            }
            paint = mix(paint, vec3(0.4, 0.43, 0.48), uSnowCover * step(uSnowLine, 900.0) * 0.92);
            paint *= 1.0 - 0.3 * uWet;
          } else if (vKind.x > 2.5) {
            // Water tanks are black, blue or white plastic; the roof over the door is concrete.
            float c = fract(s * 41.3);
            paint = vKind.x > 3.5 ? vec3(0.26, 0.25, 0.23) : c < 0.45 ? vec3(0.018) : c < 0.75 ? vec3(0.03, 0.09, 0.2) : vec3(0.36);
            paint *= vWall.w > 1.5 ? 1.0 : 0.8;
          } else {
            float c = fract(s * 7.7);
            if (uBiome == 0) paint = s > 0.62 ? vec3(0.17, 0.088, 0.056) : c < 0.5 ? vec3(0.37, 0.35, 0.3) : c < 0.72 ? vec3(0.34, 0.26, 0.15) : c < 0.86 ? vec3(0.23, 0.12, 0.09) : vec3(0.24, 0.27, 0.27);
            else if (uBiome == 1) paint = c < 0.5 ? vec3(0.29, 0.2, 0.135) : c < 0.8 ? vec3(0.34, 0.3, 0.25) : vec3(0.36, 0.34, 0.31);
            else paint = c < 0.3 ? vec3(0.38, 0.365, 0.33) : c < 0.48 ? vec3(0.2, 0.095, 0.06) : c < 0.63 ? vec3(0.36, 0.29, 0.18) : c < 0.75 ? vec3(0.34, 0.22, 0.18) : c < 0.87 ? vec3(0.22, 0.29, 0.31) : vec3(0.25, 0.3, 0.22);
            // Plaster and whitewash, with only a few walls of bare brick or bright paint
            if (vTone.w > 0.5 && c > 0.34 && fract(s * 71.0) > 0.22) paint = mix(vec3(0.42, 0.41, 0.385), vec3(0.36, 0.33, 0.28), fract(s * 17.0));
            paint *= (0.78 + 0.3 * fract(s * 13.1)) * (0.84 + 0.32 * blotch);
            bool front = vWall.w > 0.5;
            vec2 w = vec2(front ? vWall.z : vWall.x, vWall.y);
            // Rain leaves streaks below the roof, and the foot of the wall is splashed with earth.
            float streak = houseNoise(vec2(w.x * 1.3 + s * 70.0, w.y * 0.12));
            paint *= mix(0.78, 1.06, streak) * (0.88 + 0.24 * fine);
            paint = mix(paint, vec3(0.13, 0.105, 0.08), (1.0 - smoothstep(0.1, 1.1 + streak, w.y)) * 0.6);
            if (vKind.x < 0.5) {
              // Shade under the eaves, or a coping along the parapet.
              paint *= flatTop ? 1.0 + 0.2 * step(vHigh.x - 0.22, w.y) : mix(0.55, 1.0, smoothstep(0.0, 0.9, vHigh.x - w.y));
              float line = fract(w.y / 2.9) * 2.9;
              if (flatTop) paint *= 1.0 - 0.22 * (1.0 - smoothstep(0.1, 0.16 + px, line)) * (1.0 - smoothstep(0.1, 0.5, px)) * step(1.0, w.y);
              // Windows, one row per storey, spread evenly over the wall and never cut by a corner.
              float half0 = front ? vHigh.z : vHigh.y;
              float count = max(1.0, floor(half0 * 2.0 / mix(2.7, 3.7, fract(s * 19.1)))), pitch = half0 * 2.0 / count;
              vec2 cell = vec2((w.x + half0) / pitch, w.y / 2.9), id = floor(cell);
              vec2 q = (fract(cell) - vec2(0.5, 0.56)) * vec2(pitch, 2.9);
              float each = houseHash(vec3(id, floor(s * 977.0) + vWall.w * 3.0));
              float inWall = step(0.0, w.y) * step(w.y, (floor(vHigh.x / 2.9)) * 2.9);
              vec2 wide = vec2(mix(0.45, 0.8, fract(s * 29.3)), mix(0.58, 0.75, fract(s * 43.1)));
              float side = front ? sign(vWall.x) : 0.0;
              // One door in the middle of the front, and shops with roller shutters on some streets.
              bool ground = id.y < 0.5;
              bool door = ground && side > 0.0 && abs(w.x - 1.45) < pitch * 0.5 && vHigh.x > 2.5;
              bool shop = ground && front && uBiome != 0 && fract(s * 53.0) > 0.66;
              // Office towers: bands of glass between pale parapets
              bool tower = vTone.w > 0.5 && vHigh.x > 27.0;
              if (tower && !ground) { q = vec2(q.x, q.y); wide = vec2(pitch * 0.47, fract(s * 47.0) > 0.5 ? 1.2 : 0.8); }
              if (door) { q = vec2(w.x - 1.45, w.y - 1.05); wide = vec2(0.6, 1.08); }
              if (shop) { q = vec2(q.x, w.y - 1.25); wide = vec2(pitch * 0.4, 1.25); }
              vec2 e = abs(q) - wide;
              float drawn = 1.0 - smoothstep(0.9, 2.2, px), soft = max(px, 0.03);
              float pane = (1.0 - smoothstep(-0.5 * soft, 0.5 * soft, max(e.x, e.y))) * inWall;
              float frame = (1.0 - smoothstep(0.0, soft, max(e.x, e.y) - 0.13)) * inWall * (1.0 - smoothstep(0.12, 0.5, px));
              // Some walls have fewer windows, end walls especially.
              float open = shop || door ? 1.0 : step(front ? 0.08 : 0.35, each);
              pane *= open;
              frame *= open;
              paint = mix(paint, s > 0.3 ? min(paint * 1.5, vec3(0.42)) : paint * 0.55, frame);
              // Glass is dark inside and picks up some sky; curtains and shutters close some of it.
              float bars = 1.0 - smoothstep(0.03, 0.03 + soft, min(abs(q.x), abs(q.y - 0.2)));
              vec3 glass = mix(vec3(0.02, 0.024, 0.03), vec3(0.085, 0.105, 0.13), clamp(0.5 + q.y * 0.5, 0.0, 1.0) * (0.35 + 0.65 * fract(each * 7.0)));
              if (fract(each * 13.0) > 0.72) glass = vec3(0.2, 0.185, 0.16) * (0.6 + 0.4 * fract(each * 31.0));
              glass = mix(glass, paint * 1.1, bars * 0.7 * (1.0 - smoothstep(0.05, 0.2, px)));
              // The wall is thicker than the glass, so its top edge shades it.
              glass *= mix(0.35, 1.0, smoothstep(0.0, 0.3, wide.y - q.y));
              if (door) glass = mix(vec3(0.09, 0.05, 0.03), vec3(0.05, 0.085, 0.075), step(0.5, fract(s * 67.0)));
              if (shop) glass = mix(vec3(0.2, 0.2, 0.19), fract(each * 5.0) < 0.4 ? vec3(0.05, 0.12, 0.17) : vec3(0.13, 0.06, 0.04), 0.7) * mix(1.0, 0.7 + 0.6 * fract(w.y / 0.16), 1.0 - smoothstep(0.03, 0.1, px));
              pane = mix((ground ? 0.2 : 0.17) * inWall, pane, drawn);
              if (tower && !ground) {
                glass = mix(glass, mix(vec3(0.035, 0.06, 0.085), vec3(0.05, 0.075, 0.075), step(0.5, fract(s * 83.0))) * (0.8 + 0.5 * fract(each * 7.0)), 0.8);
                pane = mix(0.5 * inWall, pane, drawn);
              }
              paint = mix(paint, glass, pane * 0.95);
              // Too far off to draw windows, lit and dark ones are seen in groups of a pixel or two. One even glow over the
              // whole wall looks like a lamp.
              float lit = step(0.6, houseHash(vec3(id, floor(s * 977.0) + vWall.w)));
              if (drawn < 1.0 && uLamps > 0.0) {
                float far = log2(max(px * 0.7, 1.0)), step0 = exp2(floor(far));
                vec3 wall = vec3(0.0, 0.0, floor(s * 977.0) + vWall.w + 0.5);
                float group = mix(houseHash(wall + vec3(floor(id / step0), 0.0)), houseHash(wall + vec3(floor(id / (step0 * 2.0)), 0.0)), fract(far));
                lit = mix(0.8 * group * group, lit, drawn);
              }
              float home = door || shop ? 0.0 : lit;
              houseGlow = mix(vec3(0.115, 0.066, 0.024), vec3(0.09, 0.085, 0.066), step(0.75, fract(s * 31.0))) * pane * home * uLamps;
            } else if (vWall.w > 1.5) paint = vec3(0.2, 0.19, 0.17);
          }
          if (burnt) { paint = vec3(0.022, 0.02, 0.018); houseGlow = vec3(0.0); }
          diffuseColor.rgb = paint;
        `)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += houseGlow;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun;\nreflectedLight.directSpecular *= vSun;\n#if NUM_DIR_LIGHTS > 0\nfloat facing = smoothstep(0.0, 0.35, dot(normal, directionalLights[0].direction));\n#else\nfloat facing = 1.0;\n#endif\nreflectedLight.indirectDiffuse *= shadeFill(vSun * facing);');
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.extras = new THREE.Mesh(more, mat);
    this.extras.frustumCulled = false;
    this.mesh.add(this.extras);
  }

  /** Puts the houses of a theatre on its ground, except where the bases and targets stand. */
  public setTheater(map: TownMap | undefined, layout: BattleLayout, ground: (x: number, z: number) => number, waterM: number): void {
    this.last.set(Infinity, Infinity);
    if (map && map === this.from) {
      this.size.set(this.whole);
      return;
    }
    this.from = map;
    this.cells = [];
    this.mesh.visible = false;
    this.roads.uRoads.value = Boolean(map);
    this.shade.uniforms.uTownShade.value.z = 0;
    this.roads.tRoads.value?.dispose();
    this.roads.tRoads.value = null;
    const plans = map?.plans ?? [];
    showPlans(plans);
    if (!map) return;
    const grid = roadGrid(map);
    // Lawns and not ploughed fields around the monuments. A city with a plan has its own.
    for (const m of plans.length ? [] : MONUMENTS[layout.theater] ?? []) {
      const [i, j, k] = [Math.round((m.x + HALF) / ROAD_CELL_M), Math.round((m.z + HALF) / ROAD_CELL_M), Math.round(700 / ROAD_CELL_M)];
      for (let z = Math.max(0, j - k); z < Math.min(ROAD_CELLS, j + k); z++) for (let x = Math.max(0, i - k); x < Math.min(ROAD_CELLS, i + k); x++) {
        const at = (z * ROAD_CELLS + x) * 4 + 3;
        const near = 2 * (1 - Math.hypot(x - i, z - j) / k);
        grid[at] = near >= 1 && !DRY.includes(layout.theater) ? PARK : Math.max(grid[at], Math.min(PARK - 15, 255 * near));
      }
    }
    const tex = new THREE.DataTexture(grid, ROAD_CELLS, ROAD_CELLS);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.roads.tRoads.value = tex;

    const taken = (x: number, z: number): boolean =>
      [layout.homeBase, layout.enemyBase].some((b) => {
        const c = Math.cos((b.headingDeg * Math.PI) / 180);
        const s = Math.sin((b.headingDeg * Math.PI) / 180);
        const [dx, dz] = [x - b.x, z - b.z];
        return Math.abs(dx * c + dz * s) < BASE_PAD.halfX + 60 && Math.abs(dz * c - dx * s) < 1900;
      }) || atMonument(layout.theater, x, z, plans.length ? 4 : 35, true) || layout.sites.some((t) => Math.hypot(t.x - x, t.z - z) < 230);
    const groups = new Map<number, number[]>();
    for (let i = 0; i < map.count; i++) {
      const x = map.houses[i * F];
      const z = map.houses[i * F + 1];
      if (taken(x, z)) continue;
      const key = Math.floor((x + HALF) / CELL_M) * CELLS + Math.floor((z + HALF) / CELL_M);
      const list = groups.get(key);
      if (list) list.push(i);
      else groups.set(key, [i]);
    }
    this.place = new Float32Array(map.count * 4);
    this.size = new Float32Array(map.count * 4);
    let n = 0;
    for (const [key, list] of groups) {
      const from = n;
      for (const i of list) {
        const [x, z, w, l, turn, storeys] = map.houses.subarray(i * F, i * F + F);
        const y = ground(x, z);
        if (y < waterM + 0.5) continue;
        this.place.set([x, y, z, turn], n * 4);
        // A number of its own for each house picks its colours.
        this.size.set([w, l, storeys * 2.9 + 0.4, 0.001 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.998], n * 4);
        n++;
      }
      this.cells.push({ x: (Math.floor(key / CELLS) + 0.5) * CELL_M - HALF, z: ((key % CELLS) + 0.5) * CELL_M - HALF, from, to: n });
    }
    this.whole = this.size.slice();
  }

  /** Hands the graphics card the houses that may be on the screen. */
  public show(camera: THREE.PerspectiveCamera): void {
    if (!this.mesh.visible) return;
    this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.detail.value += (this.detailNext - this.detail.value) * 0.04;
    const detail = this.detail.value;
    const eye = camera.position;
    const [place, size, seenPlace, seenSize] = [this.nearPlace, this.nearSize, this.seenPlace, this.seenSize].map((q) => q.array as Float32Array);
    let n = 0;
    let extras = 0;
    for (const c of this.near) {
      if (!this.view.intersectsBox(c.box)) continue;
      const [dx, dz] = [c.x - eye.x, c.z - eye.z];
      const k = enough(size, c, Math.hypot(dx, dz) - CELL_M * 0.7, detail);
      if (detail > 1e5) {
        seenPlace.set(place.subarray(c.from * 4, c.to * 4), n * 4);
        seenSize.set(size.subarray(c.from * 4, c.to * 4), n * 4);
        n += k;
      } else {
        for (let i = c.from * 4; i < (c.from + k) * 4; i += 4) {
          const m2 = (place[i] - eye.x) ** 2 + (place[i + 2] - eye.z) ** 2;
          if (m2 > detail * detail * (size[i] * size[i + 1] * size[i + 2] + 200)) continue;
          const to = n * 4;
          for (let q = 0; q < 4; q++) {
            seenPlace[to + q] = place[i + q];
            seenSize[to + q] = size[i + q];
          }
          n++;
        }
      }
      if (c.from < MOST_EXTRAS) extras = n;
    }
    this.mesh.geometry.instanceCount = n;
    this.extras.geometry.instanceCount = extras;
    for (const a of [this.seenPlace, this.seenSize]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }

  public update(camera: THREE.PerspectiveCamera, groundM: number, renderer: THREE.WebGLRenderer | null, sun: THREE.Vector3): void {
    const eye = camera.position;
    this.mesh.visible = this.cells.length > 0 && eye.y - groundM < 9000;
    if (!this.mesh.visible) return;
    this.eye.value.set(eye.x, eye.z);
    followPlans(eye.x, eye.z, renderer);
    if (this.last.distanceTo(this.eye.value) < STEP_M && this.shadeSun.distanceToSquared(sun) < 1e-5) return;
    this.shadeSun.copy(sun);
    const jumped = !(this.last.distanceTo(this.eye.value) < 3 * STEP_M);
    this.last.copy(this.eye.value);
    const around = this.cells.map((c) => ({ c, m: Math.hypot(c.x - eye.x, c.z - eye.z) })).filter((q) => q.m < REACH_M + CELL_M * 0.7).sort((a, b) => a.m - b.m);
    this.detailNext = 1e6;
    if (this.from?.plans?.length) {
      let [low, high] = [20, DETAIL];
      for (let k = 0; k < 7; k++) {
        this.detailNext = k ? (low + high) / 2 : DETAIL;
        let sum = 0;
        for (const { c, m } of around) sum += enough(this.whole, c, m, this.detailNext);
        if (sum > MOST_IN_CITY) high = this.detailNext;
        else if (!k) break;
        else low = this.detailNext;
      }
    }
    if (jumped) this.detail.value = this.detailNext;
    const detail = Math.max(this.detail.value, this.detailNext);
    let n = 0;
    // Only the nearest cells throw shadows inside the picture of them, and only that one needs the list on the graphics card
    let shaded = 0;
    this.near = [];
    for (const { c, m } of around) {
      // Those that come into sight before the next list are in this one, and grow out of the ground as they come near
      const k = Math.min(MOST - n, enough(this.whole, c, m - CELL_M * 0.7 - STEP_M, detail));
      (this.nearPlace.array as Float32Array).set(this.place.subarray(c.from * 4, (c.from + k) * 4), n * 4);
      (this.nearSize.array as Float32Array).set(this.size.subarray(c.from * 4, (c.from + k) * 4), n * 4);
      let low = Infinity;
      let high = -Infinity;
      for (let i = c.from; i < c.from + k; i++) {
        low = Math.min(low, this.place[i * 4 + 1]);
        high = Math.max(high, this.place[i * 4 + 1] + this.size[i * 4 + 2]);
      }
      // A house reaches a little beyond the cell that its middle stands in, and its foundation below the ground.
      const half = CELL_M / 2 + 60;
      if (k > 0) this.near.push({ from: n, to: n + k, x: c.x, z: c.z, box: new THREE.Box3(new THREE.Vector3(c.x - half, low - 8, c.z - half), new THREE.Vector3(c.x + half, high + 12, c.z + half)) });
      n += k;
      if (m < SHADE_SPAN_M * 0.71 + CELL_M * 0.71 + 100) shaded = n;
    }
    for (const a of [this.nearPlace, this.nearSize]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, shaded * 4);
      a.needsUpdate = true;
    }
    if (renderer) this.shade.draw(renderer, eye.x, eye.z, shaded, sun);
  }

  /** Is there a house within this many metres? */
  public hasHouse(x: number, z: number, m: number): boolean {
    for (const c of this.cells) {
      if (Math.abs(c.x - x) > CELL_M / 2 + m || Math.abs(c.z - z) > CELL_M / 2 + m) continue;
      for (let i = c.from; i < c.to; i++) if (Math.hypot(this.place[i * 4] - x, this.place[i * 4 + 2] - z) < m) return true;
    }
    return false;
  }

  /** What a nuclear weapon leaves of the houses around it. */
  public flatten(at: THREE.Vector3, radiusM: number): void {
    const n = this.cells.at(-1)?.to ?? 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(this.place[i * 4] - at.x, this.place[i * 4 + 2] - at.z) / radiusM;
      if (d > 1 || this.size[i * 4 + 3] < 0) continue;
      this.size[i * 4 + 2] *= 0.12 + 0.6 * d * d;
      this.size[i * 4 + 3] *= -1;
    }
    this.last.set(Infinity, Infinity);
  }

  /** How many houses stand around the camera. */
  public get shown(): number {
    return this.mesh.visible ? (this.near.at(-1)?.to ?? 0) : 0;
  }
}
