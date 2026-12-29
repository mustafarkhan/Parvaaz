import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOREST_MASK_GLSL, GLSL_TERRAIN_HEIGHT_LIB, MAX_BASES, MAX_CLEARINGS, SHADE_FILL_GLSL, TerrainUniforms } from '../shaders/SimShaders';
import { daylight, land, LAND_GLSL } from './Conditions';

const CELLS = 240;
const CELL_M = 10;
/** Trees this close (in cells) are drawn by a second, finer model with real branches. */
const NEAR_CELLS = 84;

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
    float n = leafNoise(vAt * 2.3) * 0.6 + leafNoise(vAt * 6.0) * 0.4;
    float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (n < (0.18 + rim * 0.5) * drawn) discard;
    return vec3(1.05, 1.0, 0.8) * mix(0.42, 1.65, smoothstep(0.2, 0.8, n)) * mix(0.55, 1.15, vFrond.y);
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
      const wob = r * (1 + 0.14 * Math.sin(s.getX(i) * 9 + s.getZ(i) * 7 + x * 30));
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

/**
 * Trees around the jet, placed entirely on the graphics card: each instance finds its own spot on a world-fixed
 * grid, reads the ground height and only grows where the satellite picture shows forest.
 */
export class Forest {
  public readonly mesh = new THREE.Group();
  private readonly far: THREE.Mesh;
  private readonly near: THREE.Mesh;
  private readonly shapes: Record<'conifer' | 'broadleaf', [far: THREE.InstancedBufferGeometry, near: THREE.InstancedBufferGeometry]>;
  private readonly center = { value: new THREE.Vector2() };
  private readonly nearCenter = { value: new THREE.Vector2() };

  constructor(terrain: TerrainUniforms) {
    const instanced = (g: THREE.BufferGeometry, cells = CELLS): THREE.InstancedBufferGeometry => {
      const out = new THREE.InstancedBufferGeometry();
      out.setIndex(g.index);
      out.setAttribute('position', g.attributes.position);
      out.setAttribute('normal', g.attributes.normal);
      if (g.attributes.aFrond) out.setAttribute('aFrond', g.attributes.aFrond);
      out.instanceCount = cells * cells;
      return out;
    };
    this.shapes = {
      conifer: [instanced(crown([[0.21, 0.06], [0.09, 0.44], [0.16, 0.36], [0.055, 0.74], [0.1, 0.66], [0, 1]], 6)), instanced(spruce(), NEAR_CELLS)],
      broadleaf: [instanced(crown([[0.12, 0.15], [0.42, 0.45], [0.3, 0.85], [0, 1]], 6)), instanced(leafy(), NEAR_CELLS)],
    };
    this.far = new THREE.Mesh(this.shapes.conifer[0], this.material(terrain, false));
    this.near = new THREE.Mesh(this.shapes.conifer[1], this.material(terrain, true));
    this.far.frustumCulled = this.near.frustumCulled = false;
    this.mesh.add(this.far, this.near);
  }

  private material(terrain: TerrainUniforms, near: boolean): THREE.MeshLambertMaterial {
    const cells = near ? NEAR_CELLS : CELLS;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.customProgramCacheKey = () => (near ? 'near-trees' : 'far-trees');
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, land, {
        uForestCenter: near ? this.nearCenter : this.center,
        uNearCenter: this.nearCenter,
        uBiome: terrain.uBiome,
        uReal: terrain.uReal,
        uWaterLevel: terrain.uWaterLevel,
        uDaylight: daylight,
        tHeight: terrain.tHeight,
        tLand: terrain.tLand,
        tLandNormal: terrain.tLandNormal,
        uClear: terrain.uClear,
        uClearBase: terrain.uClearBase,
        uClearDir: terrain.uClearDir,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform vec2 uForestCenter;
          uniform vec2 uNearCenter;
          uniform float uWaterLevel;
          ${near ? 'attribute vec3 aFrond;\nvarying vec3 vFrond;\nvarying vec3 vAt;' : ''}
          uniform int uBiome;
          uniform sampler2D tLand;
          uniform sampler2D tLandNormal;
          uniform vec3 uClear[${MAX_CLEARINGS}];
          uniform vec4 uClearBase[${MAX_BASES}];
          uniform vec2 uClearDir[${MAX_BASES}];
          varying vec3 vLeaf;
          varying float vSun;
          ${GLSL_TERRAIN_HEIGHT_LIB}
          ${FOREST_MASK_GLSL}
          ${LAND_GLSL}
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec2 cell = vec2(gl_InstanceID % ${cells}, gl_InstanceID / ${cells}) - ${cells / 2}.0 + uForestCenter;
          float r1 = hash12(mod(cell, 4096.0)), r2 = hash12(mod(cell, 4096.0) + 17.3), r3 = hash12(mod(cell, 4096.0) + 41.7);
          vec2 at = (cell + vec2(r1, r2)) * ${CELL_M}.0;
          vec2 landUv = at / 64000.0 + 0.5;
          vec3 land = textureLod(tLand, landUv, 0.0).rgb;
          vec4 ln = textureLod(tLandNormal, landUv, 0.0);
          float reach = length(cell - uForestCenter) / ${cells / 2}.0;
          float woods = forestMask(land, uBiome == 2 ? 0.095 : 0.05);
          float grow = step(0.12, woods) * step(r3, woods * 0.95) * ${near ? 'step(reach, 0.98)' : '(1.0 - smoothstep(0.72, 1.0, reach + r1 * 0.12)) * step(' + ((NEAR_CELLS / 2) * 0.98).toFixed(2) + ', length(cell - uNearCenter))'};
          for (int i = 0; i < ${MAX_CLEARINGS}; i++) if (distance(at, uClear[i].xy) < uClear[i].z) grow = 0.0;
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
            vec3 p = position * tall;
            ${near ? 'p.xz *= mix(0.8, 1.3, fract(r1 * 7.0)); vFrond = aFrond + vec3(r1 * 20.0, 0.0, 0.0); vAt = position * 14.0 + r2 * 40.0;' : ''}
            p.xz = mat2(ca, sa, -sa, ca) * p.xz;
            float foot = realElevation(at);
            // Nothing grows in the lakes.
            if (foot > uWaterLevel + 0.8) transformed = p + vec3(at.x, foot - 1.5, at.y);
          }
          vLeaf = seasonLeaf(mix(land * 1.1, uBiome == 0 ? vec3(0.026, 0.046, 0.02) : vec3(0.04, 0.066, 0.02), uBiome == 0 ? 0.88 : 0.7), r2, uBiome == 0 ? 0.05 : 0.0)
            * mix(0.7, 1.35, r1) * mix(${near ? '0.72, 1.25' : '0.5, 1.2'}, position.y);
          // Snow lies on the upper side of the branches.
          if (uSnowCover > 0.0 && grow > 0.02) vLeaf = mix(vLeaf, vec3(0.42, 0.45, 0.49), freshSnow(transformed.y, r3 - 0.5) * mix(0.12, 0.62, position.y) * mix(0.6, 1.0, r1));
          vSun = ln.a;
          // A crown is lit as one soft, round thing. The true slope of each cardboard-thin branch made hard light and dark facets.
          vec3 round = normalize(vec3(position.x, 0.0, position.z) * 3.2 + vec3(0.0, 0.25 + position.y * 0.55, 0.0));
          vec3 soft = normalize(mix(normal, round, 0.75));
          soft.xz = mat2(cos(r3 * 40.0), sin(r3 * 40.0), -sin(r3 * 40.0), cos(r3 * 40.0)) * soft.xz;
          vNormal = normalize(normalMatrix * soft);
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLeaf;\nvarying float vSun;\n${SHADE_FILL_GLSL}`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${near ? BRANCHES_GLSL : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = vLeaf;\n${near ? 'diffuseColor.rgb *= branches(diffuseColor.rgb);' : ''}`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun;\nreflectedLight.indirectDiffuse *= shadeFill(vSun);');
    };
    return mat;
  }

  public update(camera: THREE.Camera, player: THREE.Vector3, groundM: number, biome: number, real: boolean): void {
    // Canyon country has no forest, and from high up single trees are smaller than a pixel.
    this.mesh.visible = real && biome !== 1 && player.y - groundM < 3000;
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
    this.nearCenter.value.set(Math.round((eye[12] - (e[8] / flat) * lead) / CELL_M), Math.round((eye[14] - (e[10] / flat) * lead) / CELL_M));
  }
}
