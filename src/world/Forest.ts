import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOREST_MASK_GLSL, GLSL_TERRAIN_HEIGHT_LIB, MAX_BASES, MAX_CLEARINGS, SHADE_FILL_GLSL, TerrainUniforms } from '../shaders/SimShaders';
import { PLAN_GLSL, planTrees, planUniforms } from './CityPlan';
import { daylight, land, LAND_GLSL } from './Conditions';
import { FIELDS_GLSL } from './FieldShader';
import { ROADS_GLSL } from './RoadShader';

const CELLS = 240;
const CELL_M = 10;
/** Trees this close (in cells) are drawn by a second, finer model with real branches. */
const NEAR_CELLS = 74;
/** Bushes and stones on open ground, only around the camera. */
const SCRUB_CELLS = 84;
const SCRUB_M = 5;
type Kind = 'far' | 'near' | 'scrub';

/** Cells are left out in squares of this many when none of them can be on the screen. */
const BLOCK = 8;
/** Lowest and highest a tree can stand around the player, relative to the ground below, in metres. */
const RELIEF_M = 1400;

/** The cells of a square grid that may be on the screen. The graphics card is only handed these. */
class SeenCells {
  public readonly cells: THREE.InstancedBufferAttribute;
  public count = 0;
  private readonly box = new THREE.Box3();

  /** leastInCity: which places of a mapped city are worth a look, see TreeCells. */
  constructor(private readonly side: number, private readonly cellM: number, private readonly leastInCity: number) {
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(side * side * 2), 2);
    this.cells.setUsage(THREE.DynamicDrawUsage);
  }

  public update(view: THREE.Frustum, center: THREE.Vector2, groundM: number, cityOnly: boolean): void {
    const { side, cellM, box } = this;
    const out = this.cells.array as Float32Array;
    const low = -side / 2;
    const city = planTrees.value;
    // In the desert trees grow only where the plan of the city has them.
    const grows = (place: number): boolean => (cityOnly ? place === 1 : place >= this.leastInCity);
    let n = 0;
    for (let bz = 0; bz < side; bz += BLOCK) {
      const nz = Math.min(BLOCK, side - bz);
      for (let bx = 0; bx < side; bx += BLOCK) {
        const nx = Math.min(BLOCK, side - bx);
        const x = low + bx;
        const z = low + bz;
        // Every cell of a square beyond the round edge of the forest stays empty.
        const dx = Math.max(x, -(x + nx), 0);
        const dz = Math.max(z, -(z + nz), 0);
        if (dx * dx + dz * dz > low * low) continue;
        box.min.set((center.x + x) * cellM - 6, groundM - RELIEF_M, (center.y + z) * cellM - 6);
        box.max.set((center.x + x + nx) * cellM + 6, groundM + RELIEF_M, (center.y + z + nz) * cellM + 6);
        if (!view.intersectsBox(box)) continue;
        for (let j = 0; j < nz; j++) {
          for (let i = 0; i < nx; i++) {
            if (city && !grows(city.at((center.x + x + i + 0.5) * cellM, (center.y + z + j + 0.5) * cellM))) continue;
            out[n++] = x + i;
            out[n++] = z + j;
          }
        }
      }
    }
    this.count = n / 2;
    this.cells.clearUpdateRanges();
    this.cells.addUpdateRange(0, n);
    this.cells.needsUpdate = true;
  }
}

/** Two skirts of branches around a trunk line, or one rounded crown for broadleaf trees. */
function crown(rings: Array<[r: number, y: number]>, sides: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const at = (k: number, i: number): [number, number, number] => {
    const [r, y] = rings[k];
    // Every other branch is shorter, which breaks up the outline.
    const rr = r * (i % 2 ? 0.72 : 1);
    const a = (i / sides) * Math.PI * 2;
    return [Math.cos(a) * rr, y, Math.sin(a) * rr];
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    if (rings[k + 1][1] < rings[k][1] && rings[k + 1][0] > rings[k][0]) {
      // Underside between two skirts is never seen from the air.
      continue;
    }
    for (let i = 0; i < sides; i++) {
      const a = at(k, i);
      const b = at(k, i + 1);
      const c = at(k + 1, i);
      const d = at(k + 1, i + 1);
      pos.push(...a, ...c, ...b);
      if (rings[k + 1][0] > 0) pos.push(...b, ...c, ...d);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Shared corners give soft shading and far fewer points to place.
  g = mergeVertices(g, 0.001);
  g.computeVertexNormals();
  return g;
}

/** Where bushes grow: in loose patches on open land, along the banks between fields, never on roads. */
const SCRUB_GROW = /* glsl */ `0.0;
          bool stone = false;
          vec2 off = cell - uForestCenter;
          float edge = 1.0 - smoothstep(0.7, 1.0, length(off) / ${SCRUB_CELLS / 2}.0);
          if (edge > 0.0 && r3 < 0.56 && woods < 0.3) {
            vec2 patchAt = at / 70.0;
            float some = 0.5 + 0.5 * sin(patchAt.x + 2.0 * sin(patchAt.y * 0.7)) * sin(patchAt.y * 1.3 + sin(patchAt.x * 0.6));
            float steep = length(ln.rb * 2.0 - 1.0);
            float farm = uBiome == 1 || uGround == 2 ? 0.0 : 1.0 - smoothstep(0.07, 0.15, steep);
            float dense = (uBiome == 1 || uGround == 2 ? 0.02 + 0.13 * some * some : 0.05 + 0.4 * some * some) * (1.0 - farm);
            if (farm > 0.0) dense += farm * (1.0 - smoothstep(1.0, 3.5, fieldsAt(at).y)) * 0.55;
            stone = fract(r3 * 91.0) < (uBiome == 1 ? 0.2 : 0.1 + 0.6 * smoothstep(0.2, 0.5, steep));
            if (r3 < dense && !(uRoads && roadsAt(at, 2.0).x > 0.01)) grow = edge;
          }`;

/** Cuts skirts into fronds and leaf lumps into leaves, and darkens the inside of the tree. Returns a colour factor. */
const BRANCHES_GLSL = /* glsl */ `
  varying vec3 vFrond;
  varying vec3 vAt;
  float leafHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float leafNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    return mix(mix(mix(leafHash(i), leafHash(i + o.yxx), f.x), mix(leafHash(i + o.xyx), leafHash(i + o.yyx), f.x), f.y),
      mix(mix(leafHash(i + o.xxy), leafHash(i + o.yxy), f.x), mix(leafHash(i + o.xyy), leafHash(i + o.yyy), f.x), f.y), f.z);
  }
  vec3 branches(vec3 leaf) {
    if (vFrond.z < 0.5) return vec3(0.075, 0.055, 0.04) / max(leaf, vec3(0.004));
    float size = fwidth(vAt.x) + fwidth(vAt.y) + fwidth(vAt.z);
    // Too small to see: keep the outline whole so far trees do not sparkle.
    float drawn = 1.0 - smoothstep(0.35, 1.1, size);
    if (vFrond.z < 1.5) {
      float a = vFrond.x, v = vFrond.y;
      float comb = abs(fract(a) - 0.5) * 2.0;
      float needles = abs(fract(a * 6.0 + v * 5.0) - 0.5) * 2.0;
      float edge = 0.12 + comb * comb * 0.62 + (needles - 0.5) * 0.3 + (leafNoise(vAt * 1.4) - 0.5) * 0.4;
      if (v < edge * drawn * 0.95) discard;
      float tip = 1.0 - smoothstep(0.0, 0.75, v - edge * drawn);
      return vec3(1.0, 1.0, 0.94) * mix(0.34, 1.6, tip) * mix(1.0, 0.72 + 0.56 * needles, drawn);
    }
    // Stones among the bushes.
    if (vFrond.z > 2.5) return vec3(0.2, 0.175, 0.145) / max(leaf, vec3(0.004)) * (0.6 + 0.7 * leafNoise(vAt * 3.0)) * mix(0.6, 1.1, vFrond.y);
    float n = leafNoise(vAt * 3.0) * 0.5 + leafNoise(vAt * 11.0) * 0.5;
    float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (n < (0.3 + rim * 0.34) * drawn) discard;
    return vec3(1.0, 1.0, 0.84) * mix(0.25, 1.75, smoothstep(0.28, 0.7, n)) * mix(0.5, 1.15, vFrond.y);
  }
`;

/** Fills in the pattern of branches: which frond, and how far up from the tip of the skirt. */
function withFronds(parts: Array<{ pos: number[]; frond: number[] }>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.pos), 3));
  g.setAttribute('aFrond', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.frond), 3));
  const merged = mergeVertices(g, 0.0005);
  merged.computeVertexNormals();
  return merged;
}

/** A spruce: seven drooping skirts of branches, cut into fronds by the shader, around a bare trunk. */
function spruce(): THREE.BufferGeometry {
  const parts: Array<{ pos: number[]; frond: number[] }> = [];
  const sides = 9;
  const skirt = (rim: number, low: number, top: number, high: number, turn: number, kind: number): void => {
    const pos: number[] = [];
    const frond: number[] = [];
    for (let i = 0; i < sides; i++) {
      const p = (k: number, r: number, y: number): void => {
        const a = ((i + k) / sides + turn) * Math.PI * 2;
        const rr = r * (1 + 0.13 * Math.sin((i + k) * 2.7 + turn * 40));
        pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
        frond.push((i + k) * 1.35 + turn * 9, r === rim ? 0 : 1, kind);
      };
      p(0, rim, low); p(0, top, high); p(1, rim, low);
      p(1, rim, low); p(0, top, high); p(1, top, high);
    }
    parts.push({ pos, frond });
  };
  for (let k = 0; k < 7; k++) {
    const u = k / 7;
    skirt(0.215 * (1 - u) ** 0.85 + 0.02, 0.1 + u * 0.8, 0.012, 0.31 + u * 0.7, k * 0.137, 1);
  }
  skirt(0.017, 0, 0.012, 0.3, 0, 0);
  return withFronds(parts);
}

/** A broadleaf tree: a few leafy lumps on a trunk. The shader eats holes into their edges. */
function leafy(): THREE.BufferGeometry {
  const parts: Array<{ pos: number[]; frond: number[] }> = [];
  const lumps: Array<[number, number, number, number]> = [[0, 0.68, 0, 0.3], [0.2, 0.52, 0.08, 0.22], [-0.17, 0.56, 0.14, 0.22], [0.02, 0.5, -0.21, 0.23], [-0.12, 0.8, -0.06, 0.18], [0.13, 0.78, -0.1, 0.17]];
  for (const [x, y, z, r] of lumps) {
    const s = new THREE.IcosahedronGeometry(1, 1).attributes.position;
    const pos: number[] = [];
    const frond: number[] = [];
    for (let i = 0; i < s.count; i++) {
      const wob = r * (1 + 0.24 * Math.sin(s.getX(i) * 9 + s.getZ(i) * 7 + x * 30));
      pos.push(x + s.getX(i) * wob, y + s.getY(i) * wob * 0.86, z + s.getZ(i) * wob);
      frond.push(x * 9 + s.getX(i) * 2.2, 0.5 + s.getY(i) * 0.5, 2);
    }
    parts.push({ pos, frond });
  }
  const pos: number[] = [];
  const frond: number[] = [];
  for (let i = 0; i < 5; i++) {
    const p = (k: number, r: number, y: number): void => {
      const a = ((i + k) / 5) * Math.PI * 2;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      frond.push(0, 0, 0);
    };
    p(0, 0.035, 0); p(0, 0.022, 0.55); p(1, 0.035, 0);
    p(1, 0.035, 0); p(0, 0.022, 0.55); p(1, 0.022, 0.55);
  }
  parts.push({ pos, frond });
  return withFronds(parts);
}

/** A thorny bush: two sheaves of twigs spreading up from the ground. The same grid also carries stones, so both shapes are in here. */
function bush(): THREE.BufferGeometry {
  const parts: Array<{ pos: number[]; frond: number[] }> = [];
  const sides = 7;
  for (const [low, rim, high, turn] of [[0.12, 0.62, 0.62, 0], [0.05, 0.36, 1, 0.4]]) {
    const pos: number[] = [];
    const frond: number[] = [];
    for (let i = 0; i < sides; i++) {
      const p = (k: number, r: number, y: number): void => {
        const a = ((i + k) / sides + turn) * Math.PI * 2;
        const lean = r === rim ? 1 + 0.25 * Math.sin((i + k) * 2.4 + turn * 9) : 1;
        pos.push(Math.cos(a) * r * lean, y * lean, Math.sin(a) * r * lean);
        frond.push(((i + k) % sides) * 1.9 + turn * 9, r === rim ? 0 : 1, 1);
      };
      p(0, low, 0); p(0, rim, high); p(1, low, 0);
      p(1, low, 0); p(0, rim, high); p(1, rim, high);
    }
    parts.push({ pos, frond });
  }
  const s = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const pos: number[] = [];
  const frond: number[] = [];
  for (let i = 0; i < s.count; i++) {
    const wob = 0.5 * (1 + 0.24 * Math.sin(s.getX(i) * 9 + s.getZ(i) * 7));
    pos.push(s.getX(i) * wob, 0.2 + s.getY(i) * wob * 0.7, s.getZ(i) * wob);
    frond.push(0, 0.5 + s.getY(i) * 0.5, 3);
  }
  parts.push({ pos, frond });
  return withFronds(parts);
}

/**
 * Trees around the jet, placed entirely on the graphics card: each instance finds its own spot on a world-fixed
 * grid, reads the ground height and only grows where the satellite picture shows forest.
 */
const MOST_PARKS = 8;

export class Forest {
  public readonly mesh = new THREE.Group();
  private readonly far: THREE.Mesh;
  private readonly near: THREE.Mesh;
  private readonly scrub: THREE.Mesh;
  /** Grounds of the monuments, as circles without trees. */
  private readonly parks = { value: Array.from({ length: MOST_PARKS }, () => new THREE.Vector3()) };
  private readonly scrubCenter = { value: new THREE.Vector2() };
  private readonly shapes: Record<'conifer' | 'broadleaf', [far: THREE.InstancedBufferGeometry, near: THREE.InstancedBufferGeometry]>;
  private readonly center = { value: new THREE.Vector2() };
  private readonly nearCenter = { value: new THREE.Vector2() };

  private readonly seen: Record<Kind, SeenCells> = {
    far: new SeenCells(CELLS, CELL_M, 1),
    near: new SeenCells(NEAR_CELLS, CELL_M, 1),
    scrub: new SeenCells(SCRUB_CELLS, SCRUB_M, 2),
  };
  private groundM = 0;
  private desert = false;
  private readonly view = new THREE.Frustum();
  private readonly viewMatrix = new THREE.Matrix4();

  constructor(terrain: TerrainUniforms) {
    const instanced = (g: THREE.BufferGeometry, kind: Kind): THREE.InstancedBufferGeometry => {
      const out = new THREE.InstancedBufferGeometry();
      out.setIndex(g.index);
      out.setAttribute('position', g.attributes.position);
      out.setAttribute('normal', g.attributes.normal);
      if (g.attributes.aFrond) out.setAttribute('aFrond', g.attributes.aFrond);
      out.setAttribute('aCell', this.seen[kind].cells);
      out.instanceCount = 0;
      return out;
    };
    this.shapes = {
      conifer: [instanced(crown([[0.21, 0.06], [0.09, 0.44], [0.16, 0.36], [0.055, 0.74], [0.1, 0.66], [0, 1]], 6), 'far'), instanced(spruce(), 'near')],
      broadleaf: [instanced(crown([[0.12, 0.15], [0.42, 0.45], [0.3, 0.85], [0, 1]], 6), 'far'), instanced(leafy(), 'near')],
    };
    this.far = new THREE.Mesh(this.shapes.conifer[0], this.material(terrain, 'far'));
    this.near = new THREE.Mesh(this.shapes.conifer[1], this.material(terrain, 'near'));
    this.scrub = new THREE.Mesh(instanced(bush(), 'scrub'), this.material(terrain, 'scrub'));
    this.far.frustumCulled = this.near.frustumCulled = this.scrub.frustumCulled = false;
    this.mesh.add(this.far, this.near, this.scrub);
  }

  /** Circles without trees, for as long as this map lasts. */
  public keepClear(parks: Array<{ x: number; z: number; r: number }>): void {
    this.parks.value.forEach((v, i) => (parks[i] ? v.set(parks[i].x, parks[i].z, parks[i].r) : v.set(0, 0, 0)));
  }

  private material(terrain: TerrainUniforms, kind: Kind): THREE.MeshLambertMaterial {
    const near = kind !== 'far';
    const scrub = kind === 'scrub';
    const cells = scrub ? SCRUB_CELLS : near ? NEAR_CELLS : CELLS;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.customProgramCacheKey = () => `trees-${kind}`;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, land, planUniforms, {
        uForestCenter: scrub ? this.scrubCenter : near ? this.nearCenter : this.center,
        uGround: terrain.uGround,
        tRoads: terrain.tRoads ?? { value: null },
        uRoads: terrain.uRoads ?? { value: false },
        uNearCenter: this.nearCenter,
        uBiome: terrain.uBiome,
        uReal: terrain.uReal,
        uWaterLevel: terrain.uWaterLevel,
        uDaylight: daylight,
        tHeight: terrain.tHeight,
        tLand: terrain.tLand,
        tLandNormal: terrain.tLandNormal,
        uClear: terrain.uClear,
        uPark: this.parks,
        uClearBase: terrain.uClearBase,
        uClearDir: terrain.uClearDir,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          attribute vec2 aCell;
          uniform vec2 uForestCenter;
          uniform vec2 uNearCenter;
          uniform float uWaterLevel;
          ${near ? 'attribute vec3 aFrond;\nvarying vec3 vFrond;\nvarying vec3 vAt;' : ''}
          uniform int uBiome;
          uniform sampler2D tLand;
          uniform sampler2D tLandNormal;
          uniform vec3 uClear[${MAX_CLEARINGS}];
          uniform vec3 uPark[${MOST_PARKS}];
          uniform vec4 uClearBase[${MAX_BASES}];
          uniform vec2 uClearDir[${MAX_BASES}];
          varying vec3 vLeaf;
          varying float vSun;
          ${GLSL_TERRAIN_HEIGHT_LIB}
          ${FOREST_MASK_GLSL}
          ${LAND_GLSL}
          ${PLAN_GLSL}
          ${scrub ? `uniform int uGround;\n${FIELDS_GLSL}\n${ROADS_GLSL}` : ''}
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec2 cell = aCell + uForestCenter;
          float r1 = hash12(mod(cell, 4096.0)), r2 = hash12(mod(cell, 4096.0) + 17.3), r3 = hash12(mod(cell, 4096.0) + 41.7);
          vec2 at = (cell + vec2(r1, r2)) * ${scrub ? SCRUB_M : CELL_M}.0;
          vec2 landUv = at / 64000.0 + 0.5;
          vec3 land = textureLod(tLand, landUv, 0.0).rgb;
          vec4 ln = textureLod(tLandNormal, landUv, 0.0);
          float reach = length(cell - uForestCenter) / ${cells / 2}.0;
          float woods = uBiome == 1 ? 0.0 : forestMask(land, uBiome == 2 ? 0.095 : 0.05);
          vec2 cityUv = planUv(at);
          if (cityShare(cityUv) > 0.5) {
            vec4 plan = textureLod(tPlan, cityUv, 0.0);
            // Trees where the map of the canopy has them, never on a street, a roof or water.
            woods = ${scrub ? '1.0' : 'plan.x + plan.y > 0.45 || plan.w > 0.7 || plan.z < 0.06 ? 0.0 : clamp(plan.z * 1.15, 0.125, 1.0)'};
          }
          float grow = ${scrub ? SCRUB_GROW : `step(0.12, woods) * step(r3, woods * 0.95) * ${near ? 'step(reach, 0.98)' : '(1.0 - smoothstep(0.72, 1.0, reach + r1 * 0.12)) * step(' + ((NEAR_CELLS / 2) * 0.98).toFixed(2) + ', length(cell - uNearCenter))'}`};
          for (int i = 0; i < ${MAX_CLEARINGS}; i++) if (distance(at, uClear[i].xy) < uClear[i].z) grow = 0.0;
          for (int i = 0; i < ${MOST_PARKS}; i++) if (distance(at, uPark[i].xy) < uPark[i].z) grow = 0.0;
          for (int i = 0; i < ${MAX_BASES}; i++) {
            vec2 d = at - uClearBase[i].xy, e = uClearDir[i];
            if (all(lessThan(abs(vec2(dot(d, e), d.y * e.x - d.x * e.y)), uClearBase[i].zw))) grow = 0.0;
          }
          // Skip trees well outside the view before the costly height lookup.
          vec2 look = -vec2(viewMatrix[0][2], viewMatrix[2][2]);
          vec2 toTree = at - cameraPosition.xz;
          if (length(look) > 0.75 && dot(toTree, look) < 0.5 * length(toTree) * length(look) - 60.0) grow = 0.0;
          vec3 transformed = vec3(0.0, -9000.0, 0.0);
          if (grow > 0.02) {
            float tall = mix(uBiome == 0 ? 9.0 : 6.0, uBiome == 0 ? 27.0 : 16.0, sqrt(fract(r2 * 7.3 + r1))) * grow;
            float ca = cos(r3 * 40.0), sa = sin(r3 * 40.0);
            ${scrub ? 'tall = mix(0.7, 2.6, r1 * r1) * grow * (stone ? 0.6 : 1.0);' : ''}
            vec3 p = position * tall;
            ${near ? 'p.xz *= mix(0.8, 1.3, fract(r1 * 7.0)); vFrond = aFrond + vec3(r1 * 20.0, 0.0, 0.0); vAt = position * 14.0 + r2 * 40.0;' : ''}
            ${scrub ? 'if ((aFrond.z > 2.5) != stone) p = vec3(0.0); vAt = position * tall * 1.6 + r2 * 40.0;' : ''}
            p.xz = mat2(ca, sa, -sa, ca) * p.xz;
            float foot = realElevation(at);
            // Nothing grows in the lakes.
            if (foot > uWaterLevel + 0.8) transformed = p + vec3(at.x, foot - ${scrub ? '0.12' : '1.5'}, at.y);
          }
          vLeaf = seasonLeaf(mix(land * 1.1, uBiome == 0 ? vec3(0.026, 0.046, 0.02) : vec3(0.035, 0.06, 0.022), uBiome == 0 ? 0.88 : 0.7), r2, uBiome == 0 ? 0.05 : 0.0)
            * mix(0.7, 1.35, r1) * mix(${near ? '0.72, 1.25' : '0.5, 1.2'}, position.y);
          ${scrub ? 'vLeaf = mix(dot(land, vec3(0.3, 0.6, 0.1)) * vec3(0.75, 0.9, 0.42), uBiome == 1 || uGround == 2 ? vec3(0.085, 0.08, 0.042) : vec3(0.05, 0.068, 0.022), 0.75) * mix(0.7, 1.35, r2); vLeaf = seasonLeaf(vLeaf, r2, 0.0);' : ''}
          // Snow lies on the upper side of the branches.
          if (uSnowCover > 0.0 && grow > 0.02) vLeaf = mix(vLeaf, vec3(0.42, 0.45, 0.49), freshSnow(transformed.y, r3 - 0.5) * mix(0.12, 0.62, position.y) * mix(0.6, 1.0, r1));
          vSun = ln.a;
          // A crown is lit as one soft, round thing. The true slope of each cardboard-thin branch made hard light and dark facets.
          vec3 round = normalize(vec3(position.x, 0.0, position.z) * 3.2 + vec3(0.0, 0.25 + position.y * 0.55, 0.0));
          vec3 soft = normalize(mix(normal, ${scrub ? 'vec3(round.x * 0.4, 1.0, round.z * 0.4), aFrond.z > 2.5 ? 0.6 : 0.92' : 'round, 0.75'}));
          soft.xz = mat2(cos(r3 * 40.0), sin(r3 * 40.0), -sin(r3 * 40.0), cos(r3 * 40.0)) * soft.xz;
          vNormal = normalize(normalMatrix * soft);
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLeaf;\nvarying float vSun;\n${SHADE_FILL_GLSL}`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${near ? BRANCHES_GLSL : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = vLeaf;\n${near ? 'diffuseColor.rgb *= branches(diffuseColor.rgb);' : ''}`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun;\n#if NUM_DIR_LIGHTS > 0\nfloat facing = smoothstep(0.0, 0.35, dot(normal, directionalLights[0].direction));\n#else\nfloat facing = 1.0;\n#endif\nreflectedLight.indirectDiffuse *= shadeFill(vSun * facing);');
    };
    return mat;
  }

  public update(camera: THREE.Camera, player: THREE.Vector3, groundM: number, biome: number, real: boolean): void {
    // Canyon country has no forest, only the trees of a mapped city, and from high up single trees are smaller than a pixel.
    this.mesh.visible = real && player.y - groundM < 3000;
    this.desert = biome === 1;
    this.far.visible = this.near.visible = !this.desert || Boolean(planTrees.value);
    [this.far.geometry, this.near.geometry] = this.shapes[biome === 0 ? 'conifer' : 'broadleaf'];
    // Most of the grid goes in front of the camera, where it can be seen.
    const e = camera.matrixWorld.elements;
    const flat = Math.hypot(e[8], e[10]) || 1;
    const ahead = CELLS * CELL_M * 0.33;
    this.center.value.set(
      Math.round((player.x - (e[8] / flat) * ahead) / CELL_M),
      Math.round((player.z - (e[10] / flat) * ahead) / CELL_M)
    );
    const eye = camera.matrixWorld.elements;
    const lead = NEAR_CELLS * CELL_M * 0.3;
    const wide = SCRUB_CELLS * SCRUB_M * 0.36;
    this.scrubCenter.value.set(Math.round((eye[12] - (e[8] / flat) * wide) / SCRUB_M), Math.round((eye[14] - (e[10] / flat) * wide) / SCRUB_M));
    this.scrub.visible = eye[13] - groundM < 350;
    this.nearCenter.value.set(Math.round((eye[12] - (e[8] / flat) * lead) / CELL_M), Math.round((eye[14] - (e[10] / flat) * lead) / CELL_M));
    this.groundM = groundM;
  }

  /** Hands the graphics card the trees that may be on the screen. */
  public show(camera: THREE.PerspectiveCamera): void {
    if (!this.mesh.visible) return;
    this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const lay = (mesh: THREE.Mesh, kind: Kind, center: THREE.Vector2): void => {
      if (!mesh.visible) return;
      this.seen[kind].update(this.view, center, this.groundM, this.desert && kind !== 'scrub');
      (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.seen[kind].count;
    };
    lay(this.far, 'far', this.center.value);
    lay(this.near, 'near', this.nearCenter.value);
    lay(this.scrub, 'scrub', this.scrubCenter.value);
  }
}
