import * as THREE from 'three';
import { SHADE_FILL_GLSL } from '../shaders/SimShaders';
import { TheaterId } from '../types/sim';
import { BASE_PAD, BattleLayout } from './BattleLayout';
import { daylight, land, LAND_GLSL } from './Conditions';
import { ROAD_CELL_M, ROAD_CELLS } from './RoadShader';
import { REAL_TERRAIN_SIZE_M } from './TerrainGrid';

/** Real houses, roads and railways from OpenStreetMap, packed by tools/bake/bake_towns.py. */
export interface TownMap {
  count: number;
  /** x, z, width, length in metres, heading in radians, storeys. */
  houses: Float32Array;
  roads: Array<{ halfM: number; pts: Float32Array }>;
}

const F = 6;
const HALF = REAL_TERRAIN_SIZE_M / 2;
/** Houses are drawn this far, and never more than this many at once. */
const REACH_M = 8500;
const MOST = 24000;
const CELL_M = 2000;

export function decodeTowns(raw: ArrayBuffer): TownMap {
  const v = new DataView(raw);
  const count = v.getUint32(0, true);
  const words = v.getUint32(4, true);
  if (raw.byteLength !== 8 + count * 8 + words * 2) throw new Error('Town file is damaged');
  const metres = (at: number): number => (v.getUint16(at, true) / 65535) * REAL_TERRAIN_SIZE_M - HALF;
  const houses = new Float32Array(count * F);
  for (let i = 0; i < count; i++) {
    const at = 8 + i * 8;
    houses.set([metres(at), metres(at + 2), v.getUint8(at + 4) / 2, v.getUint8(at + 5) / 2, (v.getUint8(at + 6) / 256) * Math.PI, v.getUint8(at + 7)], i * F);
  }
  const roads: TownMap['roads'] = [];
  let at = 8 + count * 8;
  while (at < raw.byteLength) {
    const halfM = v.getUint16(at, true) / 10;
    const n = v.getUint16(at + 2, true);
    const pts = new Float32Array(n * 2);
    for (let k = 0; k < n * 2; k++) pts[k] = metres(at + 4 + k * 2);
    roads.push({ halfM, pts });
    at += 4 + n * 4;
  }
  return { count, houses, roads };
}

const maps = new Map<TheaterId, TownMap>();
export const getTowns = (id: TheaterId): TownMap | undefined => maps.get(id);

export async function loadTowns(id: TheaterId): Promise<void> {
  if (maps.has(id)) return;
  const res = await fetch(`/towns/${id}.bin`);
  if (!res.ok) throw new Error(`/towns/${id}.bin: HTTP ${res.status}`);
  maps.set(id, decodeTowns(await res.arrayBuffer()));
}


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
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) out[(z * n + x) * 4 + 3] = Math.min(255, dense[(z >> 2) * b + (x >> 2)] * 255);
  return out;
}

/** One house: walls that reach below the ground, and a roof with a ridge along the long side. Part 0 is wall, 1 is roof. */
function houseGeometry(): THREE.InstancedBufferGeometry {
  const p: number[] = [];
  const part: number[] = [];
  // Height: -1 is the foundation, 0 the eaves, 1 the ridge.
  const face = (kind: number, ...v: number[][]): void => {
    for (const q of v.length === 4 ? [v[0], v[1], v[2], v[2], v[1], v[3]] : v) {
      p.push(...q);
      part.push(kind);
    }
  };
  const h = 0.5;
  for (const s of [-1, 1]) {
    const a = [s * h, -1, -s * h];
    const b = [s * h, 0, -s * h];
    const c = [s * h, -1, s * h];
    const d = [s * h, 0, s * h];
    face(0, a, b, c, d);
    face(0, [-s * h, -1, s * h], [-s * h, 0, s * h], [s * h, -1, s * h], [s * h, 0, s * h]);
    face(0, [-s * h, 0, s * h], [0, 1, s * h], [s * h, 0, s * h]);
    const o = 0.56;
    face(1, [s * o, 0, -s * o], [0, 1, -s * o], [s * o, 0, s * o], [0, 1, s * o]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  return g;
}

/** The houses of the towns around the jet. */
export class Towns {
  public readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  public readonly roads = { tRoads: { value: null as THREE.DataTexture | null }, uRoads: { value: false } };
  private place = new Float32Array(0);
  private size = new Float32Array(0);
  private cells: Array<{ x: number; z: number; from: number; to: number }> = [];
  private readonly nearPlace: THREE.InstancedBufferAttribute;
  private readonly nearSize: THREE.InstancedBufferAttribute;
  /** The town as it stood before the war, and the map it came from. */
  private whole = new Float32Array(0);
  private from: TownMap | undefined;
  private readonly last = new THREE.Vector2(Infinity, Infinity);
  private readonly biome: { value: number };
  private readonly eye = { value: new THREE.Vector2() };

  constructor(shared: { uBiome: { value: number }; tLandNormal: { value: THREE.Texture | null } }) {
    this.biome = shared.uBiome;
    const g = houseGeometry();
    this.nearPlace = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.nearSize = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    g.setAttribute('aPlace', this.nearPlace);
    g.setAttribute('aSize', this.nearSize);
    g.instanceCount = 0;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    mat.customProgramCacheKey = () => 'town-houses';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, land, { uDaylight: daylight, uBiome: shared.uBiome, tLandNormal: shared.tLandNormal, uEyeXZ: this.eye });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', /* glsl */ `
          #include <common>
          attribute float aPart;
          attribute vec4 aPlace;
          attribute vec4 aSize;
          uniform vec2 uEyeXZ;
          uniform sampler2D tLandNormal;
          varying vec4 vWall;
          varying vec2 vKind;
          varying float vSun;
          varying float vHigh;
        `)
        .replace('#include <begin_vertex>', /* glsl */ `
          float seen = 1.0 - smoothstep(${(REACH_M * 0.86).toFixed(1)}, ${REACH_M.toFixed(1)}, distance(aPlace.xz, uEyeXZ));
          bool flatTop = aSize.x > 19.0 || uBiome == 2 || (uBiome == 1 && fract(abs(aSize.w) * 5.7) > 0.6);
          float wallH = aSize.z * seen, rise = flatTop ? 0.25 : aSize.x * (uBiome == 0 ? 0.36 : 0.2) * seen;
          vec3 q = vec3(position.x * aSize.x, position.y < -0.5 ? -7.0 : wallH + position.y * rise, position.z * aSize.y);
          if (flatTop && aPart > 0.5) q.xz *= 0.9;
          float ca = cos(aPlace.w), sa = sin(aPlace.w);
          // The length runs along the heading of the outline's longer wall.
          vec3 transformed = aPlace.xyz + vec3(-sa * q.x + ca * q.z, q.y, ca * q.x + sa * q.z);
          vWall = vec4(q, abs(position.x) > abs(position.z) - 0.001 ? 1.0 : 0.0);
          vKind = vec2(aPart, aSize.w);
          vHigh = wallH;
          vSun = textureLod(tLandNormal, aPlace.xz / ${REAL_TERRAIN_SIZE_M}.0 + 0.5, 0.0).a;
        `)
        .replace('uniform vec2 uEyeXZ;', 'uniform vec2 uEyeXZ;\nuniform int uBiome;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', /* glsl */ `
          #include <common>
          varying vec4 vWall;
          varying vec2 vKind;
          varying float vSun;
          varying float vHigh;
          uniform int uBiome;
          uniform float uLamps;
          ${LAND_GLSL}
          ${SHADE_FILL_GLSL}
          float houseHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          vec3 houseGlow = vec3(0.0);
        `)
        .replace('#include <color_fragment>', /* glsl */ `
          #include <color_fragment>
          float s = fract(abs(vKind.y));
          bool burnt = vKind.y < 0.0;
          vec3 paint;
          if (vKind.x > 0.5) {
            paint = uBiome == 0 ? mix(vec3(0.115, 0.062, 0.042), vec3(0.075, 0.075, 0.08), step(0.45, s)) * (0.75 + 0.6 * fract(s * 9.7))
              : uBiome == 1 ? mix(vec3(0.17, 0.115, 0.085), vec3(0.2, 0.19, 0.175), step(0.5, s)) * (0.8 + 0.5 * fract(s * 9.7))
              : mix(vec3(0.33, 0.33, 0.32), s < 0.3 ? vec3(0.12, 0.2, 0.17) : vec3(0.24, 0.12, 0.09), step(0.6, fract(s * 5.3)) * 0.8) * (0.7 + 0.5 * fract(s * 9.7));
            paint = mix(paint, vec3(0.4, 0.43, 0.48), uSnowCover * step(uSnowLine, 900.0) * 0.92);
            paint *= 1.0 - 0.3 * uWet;
          } else {
            paint = uBiome == 0 ? mix(vec3(0.36, 0.335, 0.285), vec3(0.16, 0.09, 0.05), step(0.62, s)) : uBiome == 1 ? mix(vec3(0.3, 0.22, 0.155), vec3(0.34, 0.31, 0.27), step(0.5, s)) : mix(vec3(0.42, 0.41, 0.38), vec3(0.36, 0.33, 0.25), s);
            paint *= 0.72 + 0.4 * fract(s * 13.1);
            // Windows, one row per storey.
            vec2 w = vec2(vWall.w > 0.5 ? vWall.z : vWall.x, vWall.y);
            vec2 id = floor(vec2(w.x / 2.9, w.y / 2.9)), q = abs(fract(vec2(w.x / 2.9, w.y / 2.9)) - vec2(0.5, 0.56));
            float px = max(fwidth(w.x), fwidth(w.y));
            float inWall = step(0.0, w.y) * step(w.y, vHigh - 0.4);
            float pane = (1.0 - smoothstep(0.19 - px * 0.2, 0.19 + px * 0.2, q.x)) * (1.0 - smoothstep(0.24 - px * 0.2, 0.24 + px * 0.2, q.y)) * inWall;
            float drawn = 1.0 - smoothstep(0.9, 2.2, px);
            pane = mix(0.18 * inWall, pane, drawn);
            paint = mix(paint, vec3(0.028, 0.034, 0.042), pane * 0.92);
            float home = mix(0.4, step(0.6, houseHash(vec3(id, floor(s * 977.0) + vWall.w))), drawn);
            houseGlow = mix(vec3(0.115, 0.066, 0.024), vec3(0.09, 0.085, 0.066), step(0.75, fract(s * 31.0))) * pane * home * uLamps;
          }
          if (burnt) { paint = vec3(0.022, 0.02, 0.018); houseGlow = vec3(0.0); }
          diffuseColor.rgb = paint;
        `)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += houseGlow;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun;\nreflectedLight.directSpecular *= vSun;\nreflectedLight.indirectDiffuse *= shadeFill(vSun);');
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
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
    this.roads.tRoads.value?.dispose();
    this.roads.tRoads.value = null;
    if (!map) return;
    const tex = new THREE.DataTexture(roadGrid(map), ROAD_CELLS, ROAD_CELLS);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.roads.tRoads.value = tex;

    const taken = (x: number, z: number): boolean =>
      [layout.homeBase, layout.enemyBase].some((b) => {
        const c = Math.cos((b.headingDeg * Math.PI) / 180);
        const s = Math.sin((b.headingDeg * Math.PI) / 180);
        const [dx, dz] = [x - b.x, z - b.z];
        return Math.abs(dx * c + dz * s) < BASE_PAD.halfX + 60 && Math.abs(dz * c - dx * s) < 1900;
      }) || layout.sites.some((t) => Math.hypot(t.x - x, t.z - z) < 230);
    const groups = new Map<number, number[]>();
    for (let i = 0; i < map.count; i++) {
      const x = map.houses[i * F];
      const z = map.houses[i * F + 1];
      if (taken(x, z)) continue;
      const key = Math.floor((x + HALF) / CELL_M) * 100 + Math.floor((z + HALF) / CELL_M);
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
      this.cells.push({ x: (Math.floor(key / 100) + 0.5) * CELL_M - HALF, z: ((key % 100) + 0.5) * CELL_M - HALF, from, to: n });
    }
    this.whole = this.size.slice();
  }

  public update(eye: THREE.Vector3, groundM: number): void {
    this.mesh.visible = this.cells.length > 0 && eye.y - groundM < 9000;
    if (!this.mesh.visible) return;
    this.eye.value.set(eye.x, eye.z);
    if (this.last.distanceTo(this.eye.value) < 350) return;
    this.last.copy(this.eye.value);
    const far = (c: { x: number; z: number }): number => Math.hypot(c.x - eye.x, c.z - eye.z);
    let n = 0;
    for (const c of this.cells.filter((q) => far(q) < REACH_M + CELL_M * 0.7).sort((a, b) => far(a) - far(b))) {
      const k = Math.min(MOST - n, c.to - c.from);
      (this.nearPlace.array as Float32Array).set(this.place.subarray(c.from * 4, (c.from + k) * 4), n * 4);
      (this.nearSize.array as Float32Array).set(this.size.subarray(c.from * 4, (c.from + k) * 4), n * 4);
      n += k;
    }
    this.mesh.geometry.instanceCount = n;
    this.nearPlace.needsUpdate = this.nearSize.needsUpdate = true;
  }

  /** Is there a house within this many metres? */
  public near(x: number, z: number, m: number): boolean {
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

  public get shown(): number {
    return this.mesh.visible ? this.mesh.geometry.instanceCount : 0;
  }
}
