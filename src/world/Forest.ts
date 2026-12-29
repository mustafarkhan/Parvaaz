import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOREST_MASK_GLSL, GLSL_TERRAIN_HEIGHT_LIB, MAX_CLEARINGS, SHADE_FILL_GLSL, TerrainUniforms } from '../shaders/SimShaders';
import { daylight } from './Conditions';

const CELLS = 240;
const CELL_M = 10;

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

/**
 * Trees around the jet, placed entirely on the graphics card: each instance finds its own spot on a world-fixed
 * grid, reads the ground height and only grows where the satellite picture shows forest.
 */
export class Forest {
  public readonly mesh: THREE.Mesh;
  private readonly conifer: THREE.InstancedBufferGeometry;
  private readonly broadleaf: THREE.InstancedBufferGeometry;
  private readonly center = { value: new THREE.Vector2() };

  constructor(terrain: TerrainUniforms) {
    const instanced = (g: THREE.BufferGeometry): THREE.InstancedBufferGeometry => {
      const out = new THREE.InstancedBufferGeometry();
      out.setIndex(g.index);
      out.setAttribute('position', g.attributes.position);
      out.setAttribute('normal', g.attributes.normal);
      out.instanceCount = CELLS * CELLS;
      return out;
    };
    this.conifer = instanced(crown([[0.24, 0.06], [0.1, 0.5], [0.17, 0.4], [0.06, 0.76], [0.11, 0.68], [0, 1]], 6));
    this.broadleaf = instanced(crown([[0.12, 0.15], [0.42, 0.45], [0.3, 0.85], [0, 1]], 6));

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uForestCenter: this.center,
        uBiome: terrain.uBiome,
        uReal: terrain.uReal,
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
          uniform int uBiome;
          uniform sampler2D tLand;
          uniform sampler2D tLandNormal;
          uniform vec3 uClear[${MAX_CLEARINGS}];
          uniform vec4 uClearBase;
          uniform vec2 uClearDir;
          varying vec3 vLeaf;
          varying float vSun;
          ${GLSL_TERRAIN_HEIGHT_LIB}
          ${FOREST_MASK_GLSL}
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec2 cell = vec2(gl_InstanceID % ${CELLS}, gl_InstanceID / ${CELLS}) - ${CELLS / 2}.0 + uForestCenter;
          float r1 = hash12(mod(cell, 4096.0)), r2 = hash12(mod(cell, 4096.0) + 17.3), r3 = hash12(mod(cell, 4096.0) + 41.7);
          vec2 at = (cell + vec2(r1, r2)) * ${CELL_M}.0;
          vec2 landUv = at / 64000.0 + 0.5;
          vec3 land = textureLod(tLand, landUv, 0.0).rgb;
          vec4 ln = textureLod(tLandNormal, landUv, 0.0);
          float reach = length(cell - uForestCenter) / ${CELLS / 2}.0;
          float woods = forestMask(land, uBiome == 2 ? 0.095 : 0.05);
          float grow = step(0.12, woods) * step(r3, woods * 0.95) * (1.0 - smoothstep(0.72, 1.0, reach + r1 * 0.12));
          for (int i = 0; i < ${MAX_CLEARINGS}; i++) if (distance(at, uClear[i].xy) < uClear[i].z) grow = 0.0;
          vec2 fromBase = at - uClearBase.xy;
          fromBase = vec2(dot(fromBase, uClearDir), fromBase.y * uClearDir.x - fromBase.x * uClearDir.y);
          if (all(lessThan(abs(fromBase), uClearBase.zw))) grow = 0.0;
          // Skip trees well outside the view before the costly height lookup.
          vec2 look = -vec2(viewMatrix[0][2], viewMatrix[2][2]);
          vec2 toTree = at - cameraPosition.xz;
          if (length(look) > 0.75 && dot(toTree, look) < 0.5 * length(toTree) * length(look) - 60.0) grow = 0.0;
          vec3 transformed = vec3(0.0, -9000.0, 0.0);
          if (grow > 0.02) {
            float tall = mix(uBiome == 0 ? 13.0 : 8.0, uBiome == 0 ? 25.0 : 15.0, r2) * grow;
            float ca = cos(r3 * 40.0), sa = sin(r3 * 40.0);
            vec3 p = position * tall;
            p.xz = mat2(ca, sa, -sa, ca) * p.xz;
            transformed = p + vec3(at.x, realElevation(at) - 1.5, at.y);
          }
          vLeaf = mix(land * 1.2, uBiome == 0 ? vec3(0.034, 0.058, 0.022) : vec3(0.044, 0.074, 0.020), 0.65)
            * mix(0.7, 1.35, r1) * mix(0.5, 1.2, position.y);
          vSun = ln.a;
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLeaf;\nvarying float vSun;\n${SHADE_FILL_GLSL}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLeaf;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun;\nreflectedLight.indirectDiffuse *= shadeFill(vSun);');
    };
    this.mesh = new THREE.Mesh(this.conifer, mat);
    this.mesh.frustumCulled = false;
  }

  public update(camera: THREE.Camera, player: THREE.Vector3, groundM: number, biome: number, real: boolean): void {
    // Canyon country has no forest, and from high up single trees are smaller than a pixel.
    this.mesh.visible = real && biome !== 1 && player.y - groundM < 3000;
    this.mesh.geometry = biome === 0 ? this.conifer : this.broadleaf;
    // Most of the grid goes in front of the camera, where it can be seen.
    const e = camera.matrixWorld.elements;
    const flat = Math.hypot(e[8], e[10]) || 1;
    const ahead = CELLS * CELL_M * 0.33;
    this.center.value.set(
      Math.round((player.x - (e[8] / flat) * ahead) / CELL_M),
      Math.round((player.z - (e[10] / flat) * ahead) / CELL_M)
    );
  }
}
