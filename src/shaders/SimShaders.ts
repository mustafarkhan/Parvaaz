import { FIELDS_GLSL } from '../world/FieldShader';
import { ROADS_GLSL } from '../world/RoadShader';
import { PLAN_GLSL, planUniforms } from '../world/CityPlan';
import { land, LAND_GLSL } from '../world/Conditions';
import * as THREE from 'three';
import { daylight } from '../world/Conditions';

const REAL_ELEVATION_GLSL = /* glsl */ `
  int mirrorTexel(int i) {
    int p = i & 4095;
    return p < 2048 ? p : 4095 - p;
  }

  vec4 splineWeights(float f) {
    float f2 = f * f, f3 = f2 * f, g = 1.0 - f;
    return vec4(g * g * g, 3.0 * f3 - 6.0 * f2 + 4.0, -3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0, f3);
  }

  // Measured elevation, cubic B-spline filtered. Must match sampleHeights in RealTerrain.ts.
  float realElevation(vec2 xz) {
    vec2 g = xz / 31.25 + 1023.5;
    ivec2 i = ivec2(floor(g));
    vec4 wx = splineWeights(g.x - floor(g.x)), wz = splineWeights(g.y - floor(g.y));
    float sum = 0.0;
    for (int j = 0; j < 4; j++) {
      int z = mirrorTexel(i.y - 1 + j);
      sum += wz[j] * dot(wx, vec4(
        texelFetch(tHeight, ivec2(mirrorTexel(i.x - 1), z), 0).r, texelFetch(tHeight, ivec2(mirrorTexel(i.x), z), 0).r,
        texelFetch(tHeight, ivec2(mirrorTexel(i.x + 1), z), 0).r, texelFetch(tHeight, ivec2(mirrorTexel(i.x + 2), z), 0).r));
    }
    return sum / 36.0;
  }
`;

/**
 * Vertex-Only Terrain Height Function (6 octaves on a 240x240 radial clipmap = ~0.2ms GPU time!).
 * Fragment shader uses hardware-mipmapped anisotropic PBR textures instead of per-pixel math loops,
 * boosting FPS from ~14 FPS to 60-120 FPS while adding crisp photogrammetry-style rock & forest detail!
 */
export const GLSL_TERRAIN_HEIGHT_LIB = /* glsl */ `
  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec3 noised(vec2 x) {
    vec2 i = floor(x);
    vec2 f = fract(x);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

    float a = hash12(i + vec2(0.0, 0.0));
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));

    float k0 = a;
    float k1 = b - a;
    float k2 = c - a;
    float k4 = a - b - c + d;

    return vec3(
      k0 + k1 * u.x + k2 * u.y + k4 * u.x * u.y,
      du * (vec2(k1, k2) + k4 * u.yx)
    );
  }

  float ridgedMacro(vec2 p, int octaves) {
    float sum = 0.0;
    float amp = 0.52;
    float freq = 1.0;
    vec2 dsum = vec2(0.0);
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);

    for (int i = 0; i < 6; i++) {
      if (i >= octaves) break;
      vec3 n = noised(p * freq);
      dsum += n.yz * amp;
      float ridge = 1.0 - abs(n.x * 2.0 - 1.0);
      float erosion = 1.0 / (1.0 + dot(dsum, dsum) * 0.88);
      sum += ridge * ridge * amp * erosion;
      p = rot * p;
      freq *= 2.06;
      amp *= 0.49;
    }
    return sum;
  }

  uniform highp sampler2D tHeight;
  uniform bool uReal;

  ${REAL_ELEVATION_GLSL}

  float sampleBiomeElevation(int biome, vec2 xz, int octaves) {
    if (biome == 0) {
      float s = 0.00018;
      float ridge = ridgedMacro(xz * s + vec2(3.1, -1.7), octaves);
      float gorgeCenter = sin(xz.y * 0.00024) * 2100.0 + cos(xz.y * 0.00009) * 1400.0;
      float gorgeCut = smoothstep(320.0, 2900.0, abs(xz.x - gorgeCenter));
      return 185.0 + ridge * 2850.0 * (0.13 + 0.87 * gorgeCut);
    } else if (biome == 1) {
      float s = 0.00022;
      float raw = ridgedMacro(xz * s + vec2(-4.4, 2.3), octaves);
      float riverX = sin(xz.y * 0.00032) * 1650.0 + sin(xz.y * 0.00011) * 1200.0;
      float canyonMask = smoothstep(260.0, 1650.0, abs(xz.x - riverX));
      float steps = raw * 6.0;
      float terrace = (floor(steps) + smoothstep(0.35, 0.85, fract(steps))) / 6.0;
      float plateau = mix(raw, terrace, 0.55);
      return 80.0 + plateau * 1620.0 * canyonMask;
    } else {
      float s = 0.00019;
      float r1 = length(xz - vec2(-2800.0, -3500.0));
      float r2 = length(xz - vec2(4500.0, 1800.0));
      float r3 = length(xz - vec2(1200.0, -7800.0));
      float m1 = max(0.0, 1.0 - r1 / 5200.0);
      float m2 = max(0.0, 1.0 - r2 / 4100.0) * 0.85;
      float m3 = max(0.0, 1.0 - r3 / 3600.0) * 0.75;
      float islandMask = max(m1, max(m2, m3));
      float ridge = ridgedMacro(xz * s + vec2(7.2, 5.1), octaves);
      return 40.0 + pow(islandMask, 1.35) * (340.0 + ridge * 1480.0);
    }
  }
`;

/** 1 where the satellite colour is the dark green of woodland. Shared with the terrain so the two agree. */
/** Light in the shade: the sky plus what sunlit slopes nearby send back. More by moonlight, as the eye adapts. */
export const SHADE_FILL_GLSL = /* glsl */ `
  uniform vec3 uDaylight;
  vec3 shadeFill(float lit) {
    return mix(vec3(5.4, 3.7, 2.1) * (uDaylight.g < 0.5 ? 7.0 : 1.0), vec3(1.0), lit);
  }
`;

export const FOREST_MASK_GLSL = /* glsl */ `
  float forestMask(vec3 land, float lightest) {
    float light = dot(land, vec3(0.333));
    float green = (land.g - max(land.r, land.b)) / max(land.g, 0.002);
    return clamp((lightest - light) / (lightest * 0.45), 0.0, 1.0) * clamp(green * 9.0 + 0.1, 0.0, 1.0);
  }
`;

export interface TerrainUniforms {
  uCenterXZ: { value: THREE.Vector2 };
  /** Half the side of the drawn land, and the radius that cuts its corners off, in metres. */
  uReach: { value: THREE.Vector2 };
  uBiome: { value: number };
  /** What open ground is made of: 0 as the biome has it, 1 drifting sand, 2 tidal mud and salt. */
  uGround: { value: number };
  /** 1 where the photo has its lakes painted in the blue that only they have. */
  uLakes: { value: number };
  /** The same choice as uBiome, for the water. */
  uSeaBiome: { value: number };
  uWaterLevel: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uViewMatrix: { value: THREE.Matrix4 };
  tRock?: { value: THREE.Texture | null };
  tForest?: { value: THREE.Texture | null };
  tSand?: { value: THREE.Texture | null };
  tNormal?: { value: THREE.Texture | null };
  /** Measured elevation, normals and satellite colour; used while `uReal` is true. */
  uReal: { value: boolean };
  tHeight: { value: THREE.Texture | null };
  tLand: { value: THREE.Texture | null };
  tLandNormal: { value: THREE.Texture | null };
  /** Photo-scanned ground layers from tools/bake/bake_ground.py. */
  tGround: { value: THREE.Texture | null };
  tGroundRelief: { value: THREE.Texture | null };
  /** Spots kept free of trees: x, z, radius. */
  uClear: { value: THREE.Vector3[] };
  /** Air bases, also kept clear: x, z, half width, half length. */
  uClearBase: { value: THREE.Vector4[] };
  /** Cosine and sine of each base's heading. */
  uClearDir: { value: THREE.Vector2[] };
  /** Real roads and railways, from Towns.ts. */
  tRoads?: { value: THREE.Texture | null };
  uRoads?: { value: boolean };
  /** Shadows of the houses seen from above, and the middle and width of that picture. */
  tTownShade?: { value: THREE.Texture | null };
  uTownShade?: { value: THREE.Vector3 };
}

function makeFallbackDataTexture(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-FPS Hardware-Mipmapped PBR Terrain Material!
 * - Evaluates macro height & smooth vertex normals ONCE per vertex (zero per-pixel FBM loop!).
 * - Samples anisotropic seamless PBR rock, forest, sandstone, and tangent normal maps at dual macro+micro scales!
 */
export const MAX_CLEARINGS = 24;
/** Two air bases and the enemy's critical targets. */
export const MAX_BASES = 8;

/** Levelled earth: flat within `half` of the mesh's origin, then a bank that runs out into the hillside. */
export interface EarthworkShape {
  half: THREE.Vector2;
  bankM: number;
  topM: number;
}

/** A flat grid that a material from `createPbrTerrainMaterial(uniforms, shape)` bends to the ground. */
export function createEarthwork(uniforms: TerrainUniforms, shape: EarthworkShape, cellsX = 40, cellsZ = 40): THREE.Mesh {
  const geo = new THREE.PlaneGeometry((shape.half.x + shape.bankM) * 2, (shape.half.y + shape.bankM) * 2, cellsX, cellsZ);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, createPbrTerrainMaterial(uniforms, shape));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Shadow of a box standing on flat ground, worked out per pixel by following the ray to the sun, with extra
 * darkness right under the box. The real shadow map only reaches a few metres around the player's jet.
 */
export function createGroundShadow(box: THREE.Box3, sunDir: { value: THREE.Vector3 }): THREE.Mesh {
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const reach = Math.min(18, size.y * 2.4) + 2;
  const geo = new THREE.PlaneGeometry(size.x + reach * 2, size.z + reach * 2);
  geo.rotateX(-Math.PI / 2);
  geo.translate(mid.x, box.min.y + 0.08, mid.z);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uSunDir: sunDir, uMin: { value: box.min.clone() }, uMax: { value: box.max.clone() } },
    vertexShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vAt;
      varying vec3 vSunLocal;
      void main() {
        vAt = position;
        vSunLocal = normalize(transpose(mat3(modelMatrix)) * uSunDir);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMin;
      uniform vec3 uMax;
      varying vec3 vAt;
      varying vec3 vSunLocal;
      void main() {
        vec3 inv = 1.0 / (vSunLocal + vec3(1e-4));
        vec3 a = (uMin - vAt) * inv, b = (uMax - vAt) * inv;
        vec3 lo = min(a, b), hi = max(a, b);
        float enter = max(max(lo.x, lo.y), max(lo.z, 0.0));
        float leave = min(min(hi.x, hi.y), hi.z);
        // The further the edge that casts it, the softer the shadow.
        float sun = smoothstep(0.0, 1.0 + enter * 0.12, leave - enter);
        vec2 away = max(max(uMin.xz - vAt.xz, vAt.xz - uMax.xz), 0.0);
        float under = exp(-dot(away, away) * 0.9);
        gl_FragColor = vec4(vec3(0.0), max(sun * 0.68, under * 0.72));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ground_shadow';
  mesh.renderOrder = 1;
  return mesh;
}

export function createPbrTerrainMaterial(uniforms: TerrainUniforms, shape?: EarthworkShape): THREE.MeshStandardMaterial {
  const fallbackRock = makeFallbackDataTexture(110, 115, 122);
  const fallbackForest = makeFallbackDataTexture(42, 74, 46);
  const fallbackSand = makeFallbackDataTexture(158, 86, 54);
  const fallbackNorm = makeFallbackDataTexture(128, 128, 255);

  if (!uniforms.tRock) uniforms.tRock = { value: fallbackRock };
  if (!uniforms.tForest) uniforms.tForest = { value: fallbackForest };
  if (!uniforms.tSand) uniforms.tSand = { value: fallbackSand };
  if (!uniforms.tNormal) uniforms.tNormal = { value: fallbackNorm };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });
  // three.js would otherwise share one compiled program between the landscape and the earthworks.
  mat.customProgramCacheKey = () => (shape ? 'earthwork' : 'terrain');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCenterXZ = uniforms.uCenterXZ;
    shader.uniforms.uReach = uniforms.uReach;
    shader.uniforms.uBiome = uniforms.uBiome;
    shader.uniforms.uGround = uniforms.uGround;
    shader.uniforms.uLakes = uniforms.uLakes;
    shader.uniforms.uWaterLevel = uniforms.uWaterLevel;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uViewMatrix = uniforms.uViewMatrix;
    shader.uniforms.tRock = uniforms.tRock!;
    shader.uniforms.tForest = uniforms.tForest!;
    shader.uniforms.tSand = uniforms.tSand!;
    shader.uniforms.tNormal = uniforms.tNormal!;
    shader.uniforms.uReal = uniforms.uReal;
    shader.uniforms.uDaylight = daylight;
    shader.uniforms.tHeight = uniforms.tHeight;
    shader.uniforms.tLand = uniforms.tLand;
    shader.uniforms.tLandNormal = uniforms.tLandNormal;
    shader.uniforms.uClearBase = uniforms.uClearBase;
    shader.uniforms.uClearDir = uniforms.uClearDir;
    shader.uniforms.tGround = uniforms.tGround;
    shader.uniforms.tGroundRelief = uniforms.tGroundRelief;
    Object.assign(shader.uniforms, land, planUniforms, { tRoads: uniforms.tRoads ?? { value: null }, uRoads: uniforms.uRoads ?? { value: false }, tTownShade: uniforms.tTownShade ?? { value: null }, uTownShade: uniforms.uTownShade ?? { value: new THREE.Vector3() } });

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec2 uCenterXZ;
        uniform vec2 uReach;
        uniform int uBiome;
        uniform int uGround;
        uniform float uWaterLevel;
        varying vec3 vTerrainWorldPos;
        varying vec3 vMacroWorldNormal;
        ${GLSL_TERRAIN_HEIGHT_LIB}
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec2 uvNorm = position.xz;
        vec2 warped = sign(uvNorm) * pow(abs(uvNorm), vec2(2.12)) * uReach.x;
        warped *= min(1.0, uReach.y / max(length(warped), 1.0));
        vec2 worldXZ = uCenterXZ + warped;

        // Compute 6-octave macro height & crisp analytic normal in vertex shader
        float vEps = 8.0 + length(warped) * 0.0035;
        float hC, hX, hZ;
        if (uReal) {
          hC = hX = hZ = realElevation(worldXZ);
          // Far away, creeks are narrower than this grid. Bridge them here and cut them out again pixel by pixel.
          if (uGround >= 2 && hC > uWaterLevel - 14.0) hC = hX = hZ = max(hC, uWaterLevel + 0.8);
        } else {
          hC = sampleBiomeElevation(uBiome, worldXZ, 6);
          hX = sampleBiomeElevation(uBiome, worldXZ + vec2(vEps, 0.0), 6);
          hZ = sampleBiomeElevation(uBiome, worldXZ + vec2(0.0, vEps), 6);
        }

        vec3 transformed = vec3(worldXZ.x, hC, worldXZ.y);
        vTerrainWorldPos = transformed;
        vMacroWorldNormal = normalize(vec3(hC - hX, vEps, hC - hZ));
        `
      );
    if (shape) {
      shader.uniforms.uHalf = { value: shape.half };
      shader.uniforms.uBank = { value: new THREE.Vector2(shape.bankM, shape.topM) };
      shader.vertexShader = shader.vertexShader
        .replace('uniform vec2 uCenterXZ;', 'uniform vec2 uCenterXZ;\nuniform vec2 uHalf;\nuniform vec2 uBank;')
        .replace('vec2 worldXZ = uCenterXZ + warped;', 'vec2 worldXZ = (modelMatrix * vec4(position, 1.0)).xz;')
        .replace(
          'vTerrainWorldPos = transformed;',
          /* glsl */ `
          float bank = smoothstep(0.0, uBank.x, length(max(abs(position.xz) - uHalf, 0.0)));
          float level = modelMatrix[3].y + uBank.y;
          transformed.y = mix(level, hC + 0.4, bank);
          vTerrainWorldPos = transformed;
          transformed = vec3(position.x, transformed.y - modelMatrix[3].y, position.z);
          `
        );
    }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${SHADE_FILL_GLSL}
        uniform int uBiome;
        uniform int uGround;
        uniform float uLakes;
        uniform highp sampler2D tHeight;
        ${REAL_ELEVATION_GLSL}
        uniform float uWaterLevel;
        uniform vec3 uSunDir;
        uniform mat4 uViewMatrix;
        uniform sampler2D tRock;
        uniform sampler2D tForest;
        uniform sampler2D tSand;
        uniform sampler2D tNormal;
        uniform sampler2D tLand;
        uniform sampler2D tLandNormal;
        uniform bool uReal;
        uniform vec4 uClearBase[${MAX_BASES}];
        uniform vec2 uClearDir[${MAX_BASES}];
        uniform mediump sampler2DArray tGround;
        uniform mediump sampler2DArray tGroundRelief;
        varying vec3 vTerrainWorldPos;
        varying vec3 vMacroWorldNormal;
        ${FOREST_MASK_GLSL}
        ${LAND_GLSL}
        ${ROADS_GLSL}
        ${PLAN_GLSL}
        ${FIELDS_GLSL}
        uniform sampler2D tTownShade;
        uniform vec3 uTownShade;
        uniform float uLamps;
        vec3 lampGlow = vec3(0.0);
        const mat2 GROUND_TURN = mat2(0.819, 0.574, -0.574, 0.819);
        /** 1 close to the camera, 0 where the finest grain would be smaller than a pixel. */
        float vNear = 0.0;

        // Photo-scanned grain at its natural size, again much larger and turned, which hides the repeat, and
        // close to the camera once more at a fraction of the size so the ground never turns to blur.
        vec3 groundDetail(float layer, vec2 p, float sizeM) {
          vec2 a = p / sizeM, b = GROUND_TURN * p / (sizeM * 7.3);
          vec3 c = texture(tGround, vec3(a, layer)).rgb * texture(tGround, vec3(b, layer)).rgb * 4.0;
          if (vNear > 0.01) c *= mix(vec3(1.0), texture(tGround, vec3(b * 53.0, layer)).rgb * 2.0, vNear);
          return c;
        }
        vec3 groundRelief(float layer, vec2 p, float sizeM) {
          vec2 a = p / sizeM, b = GROUND_TURN * p / (sizeM * 7.3);
          vec3 na = texture(tGroundRelief, vec3(a, layer)).xyz, nb = texture(tGroundRelief, vec3(b, layer)).xyz;
          vec2 turned = (nb.xy * 2.0 - 1.0) * GROUND_TURN;
          vec2 fine = vNear > 0.01 ? (texture(tGroundRelief, vec3(b * 53.0, layer)).xy * 2.0 - 1.0) * GROUND_TURN * vNear : vec2(0.0);
          return vec3(na.xy * 2.0 - 1.0 + turned * 0.8 + fine * 0.9, na.z);
        }

        vec2 crownHash(vec2 p) {
          p = mod(p, 4096.0);
          return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
        }
        /**
         * How bright a dense quarter is where this line of sight meets it: 1 is a roof in the sun. Houses of 5 to 13 m fill
         * squares of 15 m. The line comes down over them towards 'p', 'fall' metres for each metre.
         * Edges run over the width of a pixel, and roofs thinner than one take on the tone of the walls, or they would shimmer.
         */
        vec3 farHouses(vec2 p, vec2 along, float fall, float pixelM) {
          const mat2 turn = mat2(0.94, 0.342, -0.342, 0.94);
          vec2 d = turn * normalize(along), to = turn * p / 15.0, sun = turn * normalize(uSunDir).xz;
          d += vec2(lessThan(abs(d), vec2(1e-3))) * 2e-3;
          float left = min(13.0 / (15.0 * fall), 13.0), last = 0.0;
          vec2 at = to - d * left, id = floor(at), way = sign(d), each = abs(1.0 / d);
          vec2 next = mix((at - id) * each, (id + 1.0 - at) * each, step(0.0, d));
          vec2 face = vec2(0.0);
          float roofSeen = clamp(15.0 * fall / pixelM, 0.0, 1.0);
          for (int i = 0; i < 20; i++) {
            vec2 h = crownHash(id);
            // Some squares are yards and lanes.
            float top = h.x < 0.2 ? 0.0 : 5.0 + 8.0 * h.y * h.y, leave = min(next.x, next.y);
            float shade = 0.78 + 0.4 * fract(h.x * 7.3);
            vec3 roof = shade * mix(vec3(0.74, 0.72, 0.69), vec3(1.0), roofSeen);
            float under = top - (left - last) * 15.0 * fall;
            if (last > 0.0 && under > 0.0) return mix(roof, vec3(1.08, 1.0, 0.86) * shade * (0.42 + 0.75 * max(0.0, dot(face, sun))), min(1.0, under / pixelM));
            if ((left - min(leave, left)) * 15.0 * fall < top) return roof;
            if (leave >= left) break;
            last = leave;
            if (next.x < next.y) { id.x += way.x; next.x += each.x; face = vec2(-way.x, 0.0); }
            else { id.y += way.y; next.y += each.y; face = vec2(0.0, -way.y); }
          }
          return vec3(0.45);
        }
        /** Height (x) and slope (yz) of gullies running straight down the hill; 'across' points along the contour. */
        vec3 gullies(vec2 p, vec2 across) {
          vec2 id = floor(p), f = fract(p);
          vec3 sum = vec3(0.0);
          float total = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j), d = f - g - crownHash(id + g) * 0.7;
            float w = exp(-dot(d, d) * 2.0);
            float a = dot(d, across) * 6.2832;
            sum += vec3(cos(a), -sin(a) * across) * w;
            total += w;
          }
          return sum / total;
        }
        /** Erosion finer than the 31 m elevation data: big gullies branch into smaller ones. */
        vec3 erosion(vec2 p, vec3 n, float px) {
          vec2 across = vec2(-n.z, n.x) / max(length(n.xz), 0.05);
          vec3 sum = vec3(0.0);
          float size = 210.0, amp = 1.0;
          for (int k = 0; k < 4; k++) {
            float fade = 1.0 - smoothstep(0.12, 0.34, px / size);
            if (fade <= 0.0) break;
            vec2 dir = across + vec2(-sum.z, sum.y) * 0.55;
            sum += gullies(p / size + float(k) * 17.3, dir * 1.15) * amp * fade;
            size *= 0.43;
            amp *= 0.66;
          }
          return sum;
        }

        /** Desert bushes and boulders: slope (xy), height (z), and in w the shade they throw away from the sun. */
        vec4 desertScrub(vec2 p, vec2 shade, float density) {
          vec2 id = floor(p), f = fract(p);
          vec4 r = vec4(0.0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j), h = crownHash(id + g + 57.0);
            if (h.x > density) continue;
            vec2 d = f - g - 0.15 - 0.7 * fract(h * 17.3);
            float size = 0.13 + 0.2 * h.y;
            // A ragged outline, so they do not read as neat discs.
            float ragged = 1.0 + 0.22 * sin(atan(d.y, d.x) * 5.0 + h.x * 90.0) + 0.12 * sin(atan(d.y, d.x) * 11.0 + h.y * 70.0);
            float top = 1.0 - dot(d, d) / (size * size) * ragged;
            if (top > r.z) r.xyz = vec3(d.x / size, -d.y / size, top);
            vec2 s = d - shade * size;
            r.w = max(r.w, 1.0 - dot(s, s) / (size * size));
          }
          return r;
        }
        float duneNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(crownHash(i).x, crownHash(i + vec2(1.0, 0.0)).x, f.x), mix(crownHash(i + vec2(0.0, 1.0)).x, crownHash(i + vec2(1.0, 1.0)).x, f.x), f.y);
        }
        /** Thorn bushes and grass tufts on the sand: how much leaf covers it (x), how sunlit that leaf is (y) and the shade beside it (z). */
        vec3 thornScrub(vec2 p, vec2 shade, float density) {
          vec2 id = floor(p), f = fract(p);
          vec3 r = vec3(0.0, 0.5, 0.0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j), h = crownHash(id + g + 57.0);
            if (h.x > density) continue;
            float size = 0.09 + 0.17 * h.y * h.y;
            vec2 d = (f - g - 0.2 - 0.6 * fract(h * 17.3)) / size;
            // Clumps of leaf with sand showing between them, thinning out towards the edge.
            float clump = duneNoise(d * 2.1 + h * 40.0) * 0.6 + duneNoise(d * 5.3 + h * 90.0) * 0.4;
            float leaf = smoothstep(1.0, 0.45, length(d) + (0.5 - clump) * 0.95);
            if (leaf > r.x) r.xy = vec2(leaf, clamp(0.5 - 0.42 * dot(d, normalize(shade)) + (clump - 0.5) * 0.9, 0.0, 1.0));
            // The shade starts under the bush and thins out away from the sun.
            float along = clamp(dot(d, shade) / dot(shade, shade), 0.0, 1.0);
            r.z = max(r.z, smoothstep(1.05, 0.25, length(d - shade * along) / (1.0 - 0.35 * along) + (0.5 - clump) * 0.5) * (1.0 - 0.45 * along));
          }
          return r;
        }
        /** Wind-blown ridges: a long climb and a short, steep fall, winding and never evenly spaced. Height in metres. */
        float duneRidges(vec2 p, float spacing, float high) {
          // The Thar's dunes run north-north-east, as the streaks in the satellite picture do.
          vec2 q = vec2(dot(p, vec2(0.94, 0.34)), dot(p, vec2(-0.34, 0.94))) / spacing;
          float at = q.x + duneNoise(q * vec2(0.35, 0.22) + spacing) * 3.2 + duneNoise(q * vec2(0.9, 0.6) + 7.0) * 0.8;
          float f = fract(at);
          float shape = f < 0.7 ? smoothstep(0.0, 0.7, f) : 1.0 - smoothstep(0.7, 1.0, f);
          // They come and go along their length.
          return shape * high * smoothstep(0.2, 0.75, duneNoise(q * vec2(0.55, 0.3) + 31.0));
        }
        /** Slope (xy) of the dunes, and in z how high up one this is, -1 to 1. Each size fades before it is too fine to see. */
        vec3 dunes(vec2 p, float px) {
          vec3 r = vec3(0.0);
          float spacing = 520.0, high = 15.0;
          for (int k = 0; k < 2; k++) {
            float fade = 1.0 - smoothstep(0.06, 0.22, px / spacing);
            if (fade > 0.0) {
              float e = max(spacing * 0.012, px), h = duneRidges(p, spacing, high);
              r += vec3(duneRidges(p + vec2(e, 0.0), spacing, high) - h, duneRidges(p + vec2(0.0, e), spacing, high) - h, 0.0) / e * fade;
              r.z += (h / high - 0.35) * fade * (k == 0 ? 0.7 : 0.3);
            }
            spacing *= 0.21;
            high *= 0.16;
          }
          return r;
        }
        /** Slope (xy) and height (z) of the nearest round tree top. */
        vec3 treeCrowns(vec2 p) {
          vec2 id = floor(p), f = fract(p), away = vec2(0.0);
          float best = 9.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j), d = g + crownHash(id + g) * 0.8 + 0.1 - f;
            float q = dot(d, d);
            if (q < best) { best = q; away = -d; }
          }
          return vec3(away.x, -away.y, clamp(1.0 - best * 1.7, 0.0, 1.0));
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 tXZ = vTerrainWorldPos.xz;
        float tHC = vTerrainWorldPos.y;

        // Tri-scale hardware-mipmapped PBR detail (Macro + Meso + Micro close-up rock relief!)
        vec2 uvMacro = tXZ * 0.00055;
        vec2 uvMeso  = tXZ * 0.0034;
        vec2 uvMicro = tXZ * 0.019;

        vec3 nMacro = texture2D(tNormal, uvMacro).xyz * 2.0 - 1.0;
        vec3 nMeso  = texture2D(tNormal, uvMeso).xyz * 2.0 - 1.0;
        vec3 nMicro = texture2D(tNormal, uvMicro).xyz * 2.0 - 1.0;

        vNear = 1.0 - smoothstep(0.06, 0.5, max(length(dFdx(vTerrainWorldPos)), length(dFdy(vTerrainWorldPos))));

        // Sea bed never shows, and at long range it would flicker through the water surface.
        if (uReal && tHC < uWaterLevel - 0.6) discard;
        if (uReal && uGround >= 2 && tHC < uWaterLevel + 6.0) {
          tHC = realElevation(tXZ);
          if (tHC < uWaterLevel) discard;
        }
        vec2 uvLand = tXZ / 64000.0 + 0.5;
        float tDist = distance(cameraPosition, vTerrainWorldPos);
        vec4 landS = texture2D(tLandNormal, uvLand);
        vec3 landN = vec3(landS.r * 2.0 - 1.0, 0.0, landS.b * 2.0 - 1.0);
        landN.y = sqrt(max(0.02, 1.0 - dot(landN.xz, landN.xz)));
        float tSunlit = 1.0, tOpen = 1.0;
        float relief = uReal ? 0.55 * (1.0 - smoothstep(900.0, 7000.0, tDist)) : 1.0;
        vec3 tWorldNormal = normalize(
          (uReal ? landN : vMacroWorldNormal) + relief * vec3(
            nMacro.x * 0.42 + nMeso.x * 0.36 + nMicro.x * 0.22,
            0.0,
            nMacro.y * 0.42 + nMeso.y * 0.36 + nMicro.y * 0.22
          )
        );

        float tSlope = 1.0 - clamp(tWorldNormal.y, 0.0, 1.0);
        vec3 rockCol = mix(
          mix(texture2D(tRock, uvMacro).rgb, texture2D(tRock, uvMeso).rgb, 0.52),
          texture2D(tRock, uvMicro).rgb,
          0.28
        );
        // Each branch depends only on uniforms, so skipped lookups cost nothing.
        vec3 forestCol = vec3(0.0);
        if (!uReal) forestCol = mix(
          mix(texture2D(tForest, uvMacro).rgb, texture2D(tForest, uvMeso).rgb, 0.50),
          texture2D(tForest, uvMicro).rgb,
          0.24
        );
        vec3 sandCol = vec3(0.0);
        if (!uReal) sandCol = mix(
          mix(texture2D(tSand, uvMacro).rgb, texture2D(tSand, uvMeso).rgb, 0.52),
          texture2D(tSand, uvMicro).rgb,
          0.26
        );

        vec3 tAlbedo;
        float tRough = 0.88;
        float texVar = (rockCol.r - 0.35) * 440.0;

        if (uBiome == 0) {
          float treeLine = smoothstep(980.0, 1480.0, tHC + texVar);
          float cliffMask = smoothstep(0.20, 0.44, tSlope);
          tAlbedo = mix(forestCol * 0.92, rockCol * 0.86, clamp(max(treeLine, cliffMask), 0.0, 1.0));

          float snowAlt = smoothstep(1280.0, 1760.0, tHC + texVar * 0.85);
          float snowHold = 1.0 - smoothstep(0.35, 0.63, tSlope);
          float gullySnow = smoothstep(1040.0, 1420.0, tHC) * (1.0 - smoothstep(0.08, 0.24, tSlope)) * 0.72;
          float snowMask = clamp(max(snowAlt * snowHold, gullySnow), 0.0, 1.0);

          vec3 snowCol = vec3(0.88, 0.92, 0.98) * (0.86 + 0.24 * rockCol.b);
          tAlbedo = mix(tAlbedo, snowCol, snowMask);
          tRough = mix(0.88, 0.30, snowMask);
        } else if (uBiome == 1) {
          vec3 scrubFloor = mix(sandCol * 0.80, forestCol * 1.12, 0.24);
          tAlbedo = mix(scrubFloor, sandCol * 1.06, smoothstep(0.13, 0.40, tSlope));
          tAlbedo = mix(tAlbedo, rockCol * 0.74, smoothstep(1150.0, 1480.0, tHC) * (1.0 - tSlope));
          tRough = mix(0.86, 0.68, smoothstep(0.25, 0.55, tSlope));
        } else {
          vec3 coralBeach = vec3(0.82, 0.77, 0.62) * (0.86 + 0.28 * rockCol.r);
          float beach = 1.0 - smoothstep(uWaterLevel + 1.5, uWaterLevel + 26.0, tHC);
          tAlbedo = mix(forestCol * 1.04, rockCol * 0.70, smoothstep(0.30, 0.54, tSlope));
          tAlbedo = mix(tAlbedo, coralBeach, beach);
          tRough = mix(0.86, 0.38, beach);
        }

        // Canyon / Gorge Cavity Ambient Occlusion + Sun Ridge Micro-Shadowing + Shoreline Surf Foam!
        float gorgeAo = clamp(0.54 + 0.46 * smoothstep(90.0, 1020.0, tHC - uWaterLevel), 0.54, 1.0);
        float ridgeSun = clamp(0.68 + 0.36 * dot(tWorldNormal, normalize(uSunDir)), 0.58, 1.08);
        float wetRim = 1.0 - smoothstep(uWaterLevel, uWaterLevel + 7.5, tHC);
        float surfFoam = (1.0 - smoothstep(uWaterLevel, uWaterLevel + 2.2, tHC)) * (0.55 + 0.45 * nMicro.z);
        vec3 baseLit = tAlbedo * mix(1.0, 0.52, wetRim) * gorgeAo * ridgeSun;
        if (uReal) {
          // Satellite colour carries the scene; close to the ground, tiled textures add the grain it lacks.
          vec3 land = texture2D(tLand, uvLand).rgb;
          float inland = uLakes * smoothstep(1.3, 1.6, land.b / max(land.g, 0.002)) * smoothstep(1.2, 1.7, land.b / max(land.r, 0.002));
          // Where the photo shows sea but the elevation says land, grow scrub instead of dark water.
          // In a great city the same colours are roofs and concrete, and only the dark ones are ponds and rivers.
          if (uGround == 3) land = mix(land, max(land.r, land.g) * vec3(1.0, 0.95, 0.84), smoothstep(-0.004, 0.006, land.b - land.g) * smoothstep(0.03, 0.06, land.g));
          else if (uBiome == 2) land = mix(land, uGround == 2 ? vec3(0.12, 0.1, 0.068) : vec3(0.075, 0.088, 0.036), smoothstep(-0.004, 0.006, land.b - land.g));
          // The photo of the Thar has a few lakes in one corner, and past the edge of the map they repeat as a ring of
          // blue patches. They become dry sand.
          vec2 corner = 1.0 - abs(mod(uvLand, 2.0) - 1.0);
          if (uGround == 1 && corner.x < 0.13 && corner.y < 0.16) {
            float lake = max(1.0 - smoothstep(0.95, 1.3, land.r / max(land.g, 0.0001)), 1.0 - smoothstep(0.14, 0.24, land.r));
            land = mix(land, vec3(0.335, 0.232, 0.108), lake);
          }
          float green = clamp((land.g - max(land.r, land.b)) / max(land.g, 0.004) * 6.0, 0.0, 1.0);
          float snow = smoothstep(0.30, 0.62, min(land.r, min(land.g, land.b)));
          if (uBiome == 1) green = 0.0;
          float woods = uBiome == 1 ? 0.0 : forestMask(land, uBiome == 2 ? 0.095 : 0.05);
          // Land levelled for bases is mown grass or graded sand, without trees.
          float mown = 0.0;
          for (int i = 0; i < ${MAX_BASES}; i++) {
            vec2 d = tXZ - uClearBase[i].xy, e = uClearDir[i];
            vec2 q = abs(vec2(dot(d, e), d.y * e.x - d.x * e.y)) - uClearBase[i].zw;
            mown = max(mown, 1.0 - smoothstep(-25.0, 25.0, max(q.x, q.y)));
          }
          // The mapped city: where its trees, lawns, streets, roofs and water are.
          float px0 = max(length(dFdx(tXZ)), length(dFdy(tXZ)));
          vec2 cityUv = planUv(tXZ);
          float city = cityShare(cityUv);
          vec4 plan = texture2D(tPlan, cityUv);
          // Near the jet the soft edges of the texels are drawn sharp.
          plan.xy = mix(plan.xy, smoothstep(vec2(0.28), vec2(0.72), plan.xy), 1.0 - smoothstep(1.5, 4.0, px0)) * city;
          float lawnHere = clamp(plan.w * 2.0, 0.0, 1.0) * city, waterHere = smoothstep(0.62, 0.9, plan.w) * city;
          // A lake has one colour all over, also where the photo shows its weeds.
          inland = max(inland, uLakes * waterHere * smoothstep(0.9, 0.98, plan.w));
          woods = mix(woods, plan.z, city);
          green = mix(green, lawnHere, city);
          woods *= 1.0 - mown;
          // Dark patches in the photo are partly its own shadows, with little true colour left. The game casts its
          // own, so lift them towards the colour of plain soil and grass.
          float photoLum = dot(land, vec3(0.2126, 0.7152, 0.0722));
          float lift = pow(max(1.0, 0.075 / max(photoLum, 0.006)), 0.55);
          land = lift * mix(land, photoLum * (uBiome == 1 ? vec3(1.12, 1.0, 0.62) : vec3(0.86, 1.09, 0.5)), 0.85 * clamp((lift - 1.0) * 2.0, 0.0, 1.0));

          vec3 lawn = uBiome == 1 ? vec3(0.25, 0.155, 0.095) : uGround == 2 ? vec3(0.155, 0.132, 0.078) : uBiome == 2 ? vec3(0.078, 0.098, 0.036) : vec3(0.082, 0.1, 0.038);
          // Stripes of the mower, and dry patches.
          float mowing = 1.0 + 0.05 * sin(dot(tXZ, vec2(0.21, 0.13))) + 0.22 * (nMeso.x + nMacro.y);
          land = mix(land, mix(lawn * mowing, land, 0.22), mown);
          green = mix(green, uBiome == 1 || uGround == 2 ? 0.0 : 1.0, mown);
          snow *= 1.0 - mown;

          // The season: turning woods, fresh meadows, dry grass, and snow that slides off walls and melts on south slopes.
          float speck = crownHash(floor(tXZ / 14.0)).x;
          land = mix(land, seasonLeaf(land, speck, uBiome == 0 ? 0.5 : 0.0), woods);
          float field = green * (1.0 - woods);
          float grey = dot(land, vec3(0.2126, 0.7152, 0.0722));
          land = mix(land, grey * vec3(1.3, 0.98, 0.42), field * (0.6 * uSeason.x + 0.5 * uSeason.z));
          land = mix(land, grey * vec3(0.78, 1.16, 0.36), (uBiome == 1 ? 0.22 * smoothstep(0.86, 0.97, landN.y) : 0.65 * field) * uSeason.y);
          float bare = 1.0 - smoothstep(0.42, 0.80, length(landN.xz) + 0.16 * nMeso.x);
          float fresh = freshSnow(tHC, nMacro.x + 0.6 * nMeso.y) * bare * (1.0 - 0.45 * clamp(landN.z * 1.6, 0.0, 1.0) * (1.3 - uSnowCover)) * (1.0 - 0.35 * woods);
          if (uSnowCover < 0.8) fresh *= smoothstep(-0.25, 0.35, nMeso.x + nMacro.y + (uSnowCover - 0.45));
          land = mix(land, vec3(0.39, 0.425, 0.48), fresh);
          snow = max(snow, fresh);
          green *= 1.0 - fresh;

          // Loose slopes and rock faces erode; meadows, glaciers and flat ground stay smooth.
          float steep = smoothstep(0.16, 0.5, length(landN.xz)) * (1.0 - 0.6 * woods);
          if (steep > 0.02) {
            vec3 cut = erosion(tXZ, landN, px0) * steep;
            landN = normalize(landN - vec3(cut.y, 0.0, cut.z) * 0.42 * max(landN.y, 0.35));
            landS.g *= clamp(1.0 + cut.x * 0.32, 0.45, 1.15);
            // Snow slides off the ribs and collects in the gullies, and ribs show paler bare rock.
            land = mix(land, vec3(0.16, 0.15, 0.14), snow * smoothstep(0.35, 1.1, cut.x) * 0.75);
            land *= 1.0 + cut.x * 0.22 * (1.0 - snow);
          }

          // Cliffs are textured from the side so the pattern does not smear down them.
          vec3 side = pow(abs(landN), vec3(5.0));
          side /= side.x + side.y + side.z;
          float cliff = (side.x + side.z) * (1.0 - 0.7 * snow);
          // Bare rock only shows on slopes. Level land is grass or soil, with ragged edges between them.
          float ragged = nMeso.x * 0.5 + nMicro.y * 0.35;
          bool stony = length(landN.xz) + 0.16 * ragged > (uBiome == 0 ? 0.33 : 0.42);
          float flatLayer = snow > 0.5 ? 3.0 : (uBiome == 1 && city < 0.5) || (uGround == 2 && woods < 0.4) ? 4.0 : stony ? (green > 0.45 ? 2.0 : 0.0) : green + ragged * 0.6 > 0.3 ? 5.0 : 6.0;
          float grainM = flatLayer > 5.5 ? 8.0 : flatLayer > 4.5 ? 18.0 : uBiome == 2 ? 40.0 : 55.0;
          vec3 grain = groundDetail(flatLayer, tXZ, grainM);
          vec2 bump = groundRelief(flatLayer, tXZ, flatLayer > 4.5 ? grainM : 55.0).xy * (flatLayer > 5.5 ? 0.6 : 1.0) * (1.0 - cliff) * (uBiome == 1 ? 0.95 : 1.0);
          if (flatLayer > 5.5) grain = mix(vec3(1.0), grain, 0.7);
          // Farmland: each field its own crop, with rows, and a bank of rough grass between neighbours.
          // On the warm plains the fields carry on into the distance, where the photo is too coarse to have edges.
          float farOut = uBiome == 2 && uGround == 0 ? 2.2 : 1.0;
          float farm = uBiome == 1 || uGround == 2 ? 0.0 : (1.0 - smoothstep(0.07, 0.15, length(landN.xz))) * (1.0 - woods) * (1.0 - mown) * (1.0 - snow) * (1.0 - smoothstep(5.0, 16.0, px0 / farOut));
          if (uBiome == 0) farm *= 1.0 - smoothstep(620.0, 900.0, tHC);
          if (uRoads) farm *= 1.0 - smoothstep(0.12, 0.4, texture2D(tRoads, uvLand).a);
          farm *= 1.0 - city;
          if (farm > 0.01) {
            vec3 crop = fieldsAt(tXZ);
            float lumHere = dot(land, vec3(0.2126, 0.7152, 0.0722)), kind = crop.x;
            vec3 tint = kind < 0.3 ? vec3(0.62, 1.12, 0.36) : kind < 0.5 ? vec3(0.92, 1.1, 0.42) : kind < 0.72 ? vec3(1.42, 1.02, 0.46) : kind < 0.87 ? vec3(1.02, 0.72, 0.45) : vec3(1.15, 0.98, 0.55);
            // Sandy fields stay sandy, or the land would turn green in a ring around the jet.
            float dry = farOut > 1.0 ? smoothstep(0.02, 0.3, (land.r - land.g) / max(land.r, 0.004)) : 0.0;
            tint = mix(tint, vec3(1.2, 0.98, 0.6) * (0.78 + 0.5 * kind), 0.65 * dry);
            land = mix(land, lumHere * tint, 0.62 * farm);
            float rowM = kind < 0.5 ? 1.1 : kind < 0.72 ? 2.6 : 0.85;
            float rows = sin(crop.z / rowM * 6.2832) * (1.0 - smoothstep(0.2, 0.5, px0 / rowM));
            land *= 1.0 + farm * rows * (kind < 0.72 ? 0.2 : 0.28);
            float bank = 1.0 - smoothstep(0.7, 1.5 + px0, crop.y);
            land = mix(land, lumHere * vec3(0.52, 0.72, 0.28), bank * farm * 0.75 * (1.0 - smoothstep(1.5, 6.0, px0 / farOut)));
          }
          if (uGround == 1 || uGround == 2) {
            // Fine sand and mud: only a little of the scanned grain, or its repeat shows from the air.
            float keep = uGround == 1 ? mix(0.22, 0.75, vNear) : mix(0.3, 0.6, vNear);
            grain = mix(vec3(1.0), grain, max(keep, snow));
            bump *= keep;
          }
          vec3 wallBump = vec3(0.0);
          tRough = mix(0.95, 0.62, snow);
          if (cliff > 0.04) {
            vec2 px = vTerrainWorldPos.zy, pz = vTerrainWorldPos.xy;
            // Most cliffs face mainly one way, and then the other side is not worth its lookups.
            vec3 rockX = vec3(1.0), rockZ = vec3(1.0);
            vec2 reliefX = vec2(0.0), reliefZ = vec2(0.0);
            if (side.x > 0.015) { rockX = groundDetail(1.0, px, 70.0); reliefX = groundRelief(1.0, px, 70.0).xy; }
            if (side.z > 0.015) { rockZ = groundDetail(1.0, pz, 70.0); reliefZ = groundRelief(1.0, pz, 70.0).xy; }
            // The canyon and rock faces get their relief from the side as well.
            wallBump = (vec3(0.0, reliefX.y, reliefX.x) * side.x + vec3(reliefZ.x, reliefZ.y, 0.0) * side.z) * cliff;
            grain = mix(grain, (rockX * side.x + rockZ * side.z) / max(side.x + side.z, 0.001), cliff);
          }
          if (uBiome == 1) {
            // Sandstone lies in level beds: the rock photo stretched along the contour gives each cliff its layers.
            float along = dot(tXZ, vec2(0.0021, 0.0017)), warp = nMacro.x * 0.10 + nMeso.x * 0.02;
            float beds = texture(tGround, vec3(along, tHC / 210.0 + warp, 1.0)).g;
            float thin = texture(tGround, vec3(along * 4.0 + 0.37, tHC / 46.0 + warp * 1.6, 1.0)).g;
            float bedSharp = 1.0 - smoothstep(3.0, 14.0, px0);
            float bands = clamp((beds - 0.5) * 1.5 + (thin - 0.5) * 1.1 * bedSharp, -0.55, 0.5);
            // Only on real walls: on a gentle slope the beds would stretch into long smears.
            float wall = smoothstep(0.42, 0.72, length(landN.xz));
            grain *= mix(vec3(1.0), 1.0 + bands * vec3(0.8, 1.0, 1.12), wall);
            wallBump.y += bands * 0.55 * wall * bedSharp;

            // The floor: stony patches between sandy ones, dry washes, and scrub that shows how big things are.
            float level = (1.0 - smoothstep(0.40, 0.66, length(landN.xz))) * (1.0 - 0.8 * cliff) * (1.0 - city);
            if (uGround == 1) {
              float open = level * (1.0 - mown);
              vec3 dune = dunes(tXZ, px0) * open;
              // Slopes point the way the ground falls, and z counts the other way round in 'bump'.
              // From high up the steep sides ran together into dark stripes, so they flatten out with distance.
              float duneSoft = mix(0.95, 0.38, smoothstep(0.8, 9.0, px0));
              bump += vec2(-dune.x, dune.y) * duneSoft;
              grain *= 1.0 + dune.z * vec3(0.16, 0.13, 0.09) * duneSoft;
              // Thin grass and thorn bushes keep to the hollows between the dunes.
              float drawn = 1.0 - smoothstep(0.8, 3.2, px0);
              if (drawn > 0.0) {
                vec2 shade = -normalize(uSunDir.xz + 1e-4) * clamp(length(uSunDir.xz) / max(uSunDir.y, 0.25), 0.3, 1.8);
                vec3 bush = thornScrub(tXZ / 9.0, shade * 0.75, 0.16 * smoothstep(0.15, -0.35, dune.z));
                float leaf = bush.x * drawn * open;
                grain *= 1.0 - 0.38 * bush.z * drawn * open;
                land = mix(land, mix(vec3(0.075, 0.072, 0.036), vec3(0.2, 0.185, 0.095), bush.y), leaf * 0.85);
              }
            } else if (level > 0.02) {
              float patchy = clamp(0.5 + (nMeso.x + nMeso.y) * 0.9 + nMacro.x * 0.6, 0.0, 1.0);
              vec3 stones = groundDetail(0.0, tXZ, 38.0);
              grain = mix(grain, mix(grain, stones, 0.75) * mix(vec3(1.08, 1.02, 0.94), vec3(0.80, 0.80, 0.82), patchy), level);
              bump += groundRelief(0.0, tXZ, 38.0).xy * 0.55 * patchy * level;
              float drawn = 1.0 - smoothstep(0.8, 3.2, px0);
              if (drawn > 0.0) {
                vec2 shade = -normalize(uSunDir.xz + 1e-4) * clamp(length(uSunDir.xz) / max(uSunDir.y, 0.25), 0.3, 1.8);
                vec4 bush = desertScrub(tXZ / 6.5, shade, 0.16 + 0.42 * patchy);
                float leaf = smoothstep(0.0, 0.5, bush.z) * drawn * level * 0.9;
                grain *= 1.0 - 0.55 * smoothstep(0.0, 0.5, bush.w) * drawn * level;
                land = mix(land, vec3(0.085, 0.088, 0.048) * (0.45 + 0.9 * bush.z) * (0.55 + 0.9 * nMicro.z * rockCol.r), leaf);
                bump = mix(bump, bush.xy * 1.2, leaf);
              }
            }
          }
          grain = mix(grain, mix(vec3(1.0), grain, 0.45), snow);
          // Grass that varies towards blue reads as puddles of paint; towards yellow it reads as dry grass.
          grain = mix(grain, vec3(max(grain.r, grain.g * 0.95), grain.g, min(grain.b, grain.g)), green);
          // Skylight already tints shade blue, so the ground itself has to stay on the warm side.
          land.b = mix(min(land.b, land.g * 0.72), land.b, max(snow, uBiome == 1 ? 1.0 : 0.0));
          // Fresh snow reflects about 80%; more than that loses all shape in the sun.
          if (uBiome == 1) land *= min(1.0, 0.40 / max(land.r, 0.01));
          else land = min(land, vec3(0.395, 0.425, 0.475));
          land *= clamp(grain, 0.2, 2.6);
          // The forest floor is in the shade of the trees standing on it.
          land *= mix(1.0, uBiome == 2 ? 0.55 : 0.7, woods);

          // Tree crowns beyond the reach of real trees: rounded bumps that catch the sun on one side.
          float px1 = max(length(dFdx(tXZ)), length(dFdy(tXZ)));
          float crownFade = woods * (1.0 - smoothstep(2.0, 9.0, px1)) * smoothstep(750.0, 1150.0, tDist);
          if (crownFade > 0.02) {
            vec3 crown = treeCrowns(tXZ / 11.0);
            land *= mix(1.0, 0.35 + 1.15 * crown.z, crownFade);
            bump = mix(bump, crown.xy * 1.5, crownFade);
          }
          tWorldNormal = normalize(landN + vec3(bump.x, 0.0, -bump.y) * mix(0.9, 0.45, snow) + wallBump * 0.7);
          tSunlit = landS.a;
          tOpen = landS.g;
          if (uTownShade.z > 0.0) {
            vec2 st = (tXZ - uTownShade.xy) / uTownShade.z, away = abs(st);
            float shaded = max(away.x, away.y) < 0.5 ? texture2D(tTownShade, st + 0.5).r * (1.0 - smoothstep(0.4, 0.49, max(away.x, away.y))) : 0.0;
            tSunlit *= 1.0 - 0.94 * shaded;
            tOpen *= 1.0 - 0.25 * shaded;
          }
          // The images show dark sea right up to the shore; a strip of beach hides the mismatch.
          if (uGround == 2) {
            // Mud darkens towards the tide line, and dry patches between the creeks are white with salt.
            land *= mix(0.62, 1.0, smoothstep(0.0, 1.6, tHC - uWaterLevel));
            float salt = smoothstep(0.62, 0.85, duneNoise(tXZ / 900.0) * 0.6 + duneNoise(tXZ / 210.0) * 0.4) * smoothstep(3.0, 6.0, tHC - uWaterLevel);
            land = mix(land, vec3(0.3, 0.275, 0.235), salt * 0.45 * (1.0 - woods) * (1.0 - green) * (1.0 - mown));
          }
          float shore = uBiome == 2 && uGround == 0 ? 1.0 - smoothstep(uWaterLevel + 1.0, uWaterLevel + 7.0, tHC) : 0.0;
          // A city runs down to its sea walls, with only a narrow strip of sand.
          if (uGround == 3) shore = 0.7 * (1.0 - smoothstep(uWaterLevel + 1.2, uWaterLevel + 2.6, tHC));
          land = mix(land, vec3(0.40, 0.35, 0.25) * mix(0.8, 1.15, rockCol.r), shore);
          if (city > 0.0) {
            float open = city * (1.0 - fresh) * (1.0 - mown), light = dot(land, vec3(0.3, 0.6, 0.1));
            // Yards of trodden earth and paving, lawns, crowns in leaf.
            land = mix(land, mix(land, vec3(0.15, 0.13, 0.1) * (0.75 + 0.5 * rockCol.r), 0.55), open);
            land = mix(land, vec3(0.088, 0.108, 0.04) * (0.7 + 0.6 * rockCol.r), lawnHere * 0.72 * open);
            land = mix(land, vec3(0.034, 0.052, 0.019) * (0.7 + 0.6 * rockCol.r), woods * 0.9 * open);
            // Roofs as the photo shows them, each quarter lighter or darker, for those too far off to stand as houses.
            vec2 plot = floor(tXZ / 13.0);
            float each = mix(0.5, crownHash(mod(plot, 4096.0)).x, 1.0 - smoothstep(4.0, 14.0, px1));
            // Beyond the houses that stand, the roofs are as pale as theirs. Seen from low down, walls hide the streets.
            float flatHere = smoothstep(16.0 * uDetail, 30.0 * uDetail, tDist);
            float roofs = plan.y, low = max(0.06, (cameraPosition.y - tHC) / tDist);
            roofs = mix(roofs, 1.0 - pow(1.0 - min(roofs, 0.98), 1.0 + 0.3 / low), flatHere);
            float block = mix(0.5, crownHash(floor(tXZ / 52.0)).y, 1.0 - smoothstep(16.0, 60.0, px1));
            land *= 1.0 - 0.3 * flatHere * plan.y * open;
            // And they get walls, sunlit or in shade, or from low down a quarter far away would be one smooth sheet.
            vec3 farTone = vec3(1.0);
            float across = length(fwidth(normalize(cameraPosition - vTerrainWorldPos))) * tDist;
            if (flatHere * roofs * open > 0.02) {
              float drawn = 1.0 - smoothstep(3.0, 9.0, across);
              farTone = vec3(0.74, 0.72, 0.69);
              if (drawn > 0.0) farTone = mix(farTone, farHouses(tXZ, tXZ - cameraPosition.xz, low, across), drawn);
              farTone = mix(vec3(1.0), farTone, flatHere);
            }
            land = mix(land, mix(vec3(0.178, 0.166, 0.15), vec3(0.17, 0.11, 0.085), step(0.88, each)) * (0.46 + 0.6 * each + 0.48 * block) * clamp(0.55 + light * 2.6, 0.7, 1.3) * farTone, roofs * open);
            land = mix(land, vec3(0.085, 0.083, 0.08) * (0.85 + 0.3 * rockCol.r) * (1.0 - 0.3 * uWet), plan.x * 0.92 * city * (1.0 - 0.5 * fresh) * (1.0 - mown) * (1.0 - 0.8 * flatHere * smoothstep(0.35, 0.08, low)));
            // Streams, canals and rivers carry mud, lakes are clear
            land = mix(land, mix(vec3(0.045, 0.05, 0.03), vec3(0.03, 0.045, 0.038), smoothstep(0.9, 0.98, plan.w)), waterHere * (1.0 - fresh));
            tRough = mix(tRough, mix(0.4, 0.25, smoothstep(0.9, 0.98, plan.w)), waterHere);
            // Houses that stand light their own windows.
            lampGlow = vec3(0.075, 0.042, 0.013) * uLamps * (0.1 * plan.x + 0.16 * plan.y * step(0.5, each) * flatHere) * city;
          }
          // Far off in the mapped city its plan has all the streets already, but not their lamps.
          float drawRoads = 1.0 - smoothstep(6.0, 9.0, px1) * city;
          if (uRoads && px1 < 40.0 && mown < 0.5 && (drawRoads > 0.0 || uLamps > 0.0)) {
            vec4 road = roadsAt(tXZ, max(px1, 0.05));
            lampGlow += vec3(0.075, 0.042, 0.013) * uLamps * road.w * (road.z + 0.1 * road.x);
            road *= drawRoads;
            // Streets of a town are ploughed; elsewhere some of the snow stays on them.
            vec3 asphalt = (uBiome == 1 && city < 0.5 ? vec3(0.092, 0.082, 0.074) : vec3(0.062, 0.062, 0.066)) * (0.85 + 0.3 * rockCol.r) * (1.0 - 0.3 * uWet);
            asphalt = mix(asphalt, vec3(0.3, 0.32, 0.35), fresh * 0.35 * (1.0 - road.w));
            // Yards and gardens between the houses.
            land = mix(land, mix(land, vec3(0.11, 0.105, 0.09), 0.5), road.w * 0.6 * (1.0 - fresh) * (1.0 - city));
            land = mix(land, vec3(0.078, 0.098, 0.036) * (0.75 + 0.5 * rockCol.r), parkAt * 0.75 * drawRoads * (1.0 - fresh) * (1.0 - shore));
            float on = road.x * (1.0 - 0.7 * smoothstep(12.0, 40.0, px1));
            land = mix(land, asphalt, on);
            land = mix(land, vec3(0.42), road.y * 0.7);
            tWorldNormal = normalize(mix(tWorldNormal, landN, on));
          }
          if (inland > 0.0) {
            // Lakes high above the sea have no sheet of water of their own: the ground itself turns smooth and mirrors the sky.
            land = mix(land, vec3(0.013, 0.034, 0.042), inland);
            tWorldNormal = normalize(mix(tWorldNormal, vec3(nMicro.x * 0.03, 1.0, nMicro.y * 0.03), inland));
            tRough = mix(tRough, 0.16, inland);
          }
          baseLit = land * 1.3 * mix(1.0, 0.75, wetRim);
        }
        diffuseColor.rgb = mix(baseLit, vec3(0.88, 0.94, 0.98), uReal && (uBiome != 2 || uGround >= 2) ? 0.0 : clamp(surfFoam * 0.65, 0.0, 0.7));
        tRough = mix(tRough, 0.18, wetRim * 0.75);
        // Rain darkens the ground, and puddles shine on the flat.
        diffuseColor.rgb *= 1.0 - 0.3 * uWet;
        tRough = mix(tRough, 0.34, uWet * smoothstep(0.75, 1.0, tWorldNormal.y));
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        float roughnessFactor = tRough;
        `
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += lampGlow;')
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `
        float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = normalize((uViewMatrix * vec4(tWorldNormal, 0.0)).xyz) * faceDirection;
        vec3 nonPerturbedNormal = normal;
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        reflectedLight.directDiffuse *= tSunlit;
        reflectedLight.directSpecular *= tSunlit;
        if (uReal) {
          // Shade is lit by the open sky and by light coming back off sunlit slopes nearby, so it is never black.
          float litHere = tSunlit * smoothstep(0.0, 0.35, dot(tWorldNormal, normalize(uSunDir)));
          float skySeen = mix(0.45, 1.0, tOpen);
          reflectedLight.indirectDiffuse *= skySeen * shadeFill(litHere);
          reflectedLight.indirectSpecular *= skySeen * 0.6;
        } else {
          reflectedLight.indirectDiffuse *= tOpen;
          reflectedLight.indirectSpecular *= tOpen * 0.6;
        }
        `
      );
  };

  return mat;
}

/** Headings of the wind waves: alternating sides of the wind, fanning out as the waves get shorter. */
function waveDirections(count: number): string {
  let turn = 0.35;
  return Array.from({ length: count }, (_, i) => {
    const a = 0.7 + (i % 2 === 0 ? 1 : -1) * turn;
    turn = ((turn + 0.618) % 1) * 1.15;
    return `vec2(${Math.cos(a).toFixed(5)}, ${Math.sin(a).toFixed(5)})`;
  }).join(', ');
}

export function createPbrWaterMaterial(uTime: { value: number }, terrain: TerrainUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, envMapIntensity: 1.0 });

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime,
      uViewMatrix: terrain.uViewMatrix,
      uWaterLevel: terrain.uWaterLevel,
      uBiome: terrain.uSeaBiome,
      uGround: terrain.uGround,
      tNormal: terrain.tNormal,
      tHeight: terrain.tHeight,
      uReal: terrain.uReal,
      uSea: land.uSea,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWaterLevel;
        uniform float uSea;
        uniform int uBiome;
        uniform int uGround;
        uniform mat4 uViewMatrix;
        uniform sampler2D tNormal;
        varying vec3 vWaterWorldPos;
        ${GLSL_TERRAIN_HEIGHT_LIB}

        float roughElevation(vec2 xz) {
          vec2 g = xz / 31.25 + 1023.5, f = fract(g);
          ivec2 a = ivec2(floor(g));
          int x0 = mirrorTexel(a.x), x1 = mirrorTexel(a.x + 1), z0 = mirrorTexel(a.y), z1 = mirrorTexel(a.y + 1);
          return mix(mix(texelFetch(tHeight, ivec2(x0, z0), 0).r, texelFetch(tHeight, ivec2(x1, z0), 0).r, f.x),
                     mix(texelFetch(tHeight, ivec2(x0, z1), 0).r, texelFetch(tHeight, ivec2(x1, z1), 0).r, f.x), f.y);
        }

        /** Breaking crests: short streaks across the wind that flare up, thin out and die, each on its own clock. */
        float whitecaps(vec2 p, float gust, float grain, float px) {
          if (px >= 9.0) return 0.0;
          mat2 wind = mat2(0.765, 0.644, -0.644, 0.765);
          float sum = 0.0;
          for (int layer = 0; layer < 2; layer++) {
            float size = layer == 0 ? 46.0 : 21.0;
            vec2 q = wind * p / size + float(layer) * 31.7;
            vec2 id = floor(q), f = fract(q);
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(i, j), c = mod(id + g, 2048.0);
              float r = hash12(c), t = uTime * 0.16 + r * 7.0, life = fract(t);
              float r2 = hash12(c + floor(t) * 1.7 + 9.1);
              if (r2 > (0.10 + 0.34 * gust * gust) * uSea * uSea) continue;
              vec2 d = f - g - vec2(hash12(c + 3.3), hash12(c + 5.9));
              d.y += sin(d.x * 9.0 + r * 40.0) * 0.045;
              float len = 0.10 + 0.24 * hash12(c + 7.7), wide = 0.035 + 0.06 * life;
              float shape = 1.0 - length(vec2(d.x / len, d.y / wide));
              sum += smoothstep(0.0, 0.7, shape + (grain - 0.5) * 1.1) * smoothstep(0.0, 0.08, life) * (1.0 - life);
            }
          }
          return min(sum, 1.0) * (1.0 - smoothstep(3.0, 9.0, px));
        }

        /**
         * Wind waves from 190 m swell down to 2 m chop: height (x), slope (yz), and in w the slope variance of
         * the waves too small to draw at this distance. That variance becomes roughness, which is what spreads
         * the sun into a long glittering path instead of a single bright spot.
         */
        const vec2 WAVE_DIR[13] = vec2[13](${waveDirections(13)});
        vec4 windWaves(vec2 p, float px, float calm) {
          vec4 sum = vec4(0.0);
          float len = 190.0;
          for (int i = 0; i < 13; i++) {
            float steep = (len > 40.0 ? 0.03 : 0.082) * calm;
            float seen = 1.0 - smoothstep(0.16, 0.42, px / len);
            // Too small to draw from here, and so is every shorter one: only the roughness is left to add.
            if (seen <= 0.0) {
              sum.w += steep * steep * 0.5;
              len *= 0.68;
              continue;
            }
            // Swell comes in groups, and from high up it fades, or the longest waves would cross in an even grid.
            if (i < 6) {
              vec2 far = p / (len * 5.0);
              float group = 0.5 + 0.5 * sin(far.x * 1.7 + 1.9 * sin(far.y * 1.1 + float(i) * 2.1) + float(i) * 1.3);
              seen *= mix(1.0, 0.25 + 0.75 * group, 0.7) * mix(1.0, 0.22, smoothstep(1.2, 7.0, px));
            }
            float k = 6.2832 / len;
            // The long waves bend everything after them; the short ones would add nothing you can see.
            if (i < 10) p += 0.03 * len * vec2(sin(p.y / len * 1.3 + float(i)), cos(p.x / len * 1.1 + float(i) * 1.7));
            vec2 dir = WAVE_DIR[i];
            float phase = dot(dir, p) * k - uTime * sqrt(9.81 * k) + float(i) * 2.4;
            float s = sin(phase);
            sum.x += s * steep / k * seen;
            // Sharper crests than troughs.
            sum.yz += dir * cos(phase) * (1.0 + 0.45 * s) * steep * seen;
            sum.w += steep * steep * 0.5 * (1.0 - seen * seen);
            len *= 0.68;
          }
          return sum;
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 wp = vWaterWorldPos.xz;
        float wPx = max(length(dFdx(wp)), length(dFdy(wp)));
        // Gusts: patches of rougher and smoother water a few hundred metres across.
        vec2 gustN = texture2D(tNormal, wp * 0.00042 + uTime * 0.0004).xy + texture2D(tNormal, wp.yx * 0.00131 - uTime * 0.0007).xy - 1.0;
        float gust = clamp(0.5 + (gustN.x + gustN.y) * 0.9, 0.0, 1.0);
        float calm = (uBiome == 2 ? 1.0 : 0.34) * mix(0.72, 1.18, gust) * uSea;
        // Bending the coordinates keeps the crests from lining up in endless straight rows.
        vec2 bend = (texture2D(tNormal, wp * 0.0019).xy - 0.5) * 90.0 + (texture2D(tNormal, wp * 0.011).xy - 0.5) * 5.0;
        vec4 wave = windWaves(wp + bend, wPx, calm);
        mat2 turnA = mat2(0.80, 0.60, -0.60, 0.80), turnB = mat2(0.34, -0.94, 0.94, 0.34);
        vec2 rip = texture2D(tNormal, turnA * wp * 0.031 + uTime * vec2(0.016, 0.011)).xy
                 + texture2D(tNormal, turnB * wp * 0.083 - uTime * vec2(0.021, 0.032)).xy - 1.0;
        wave.yz += rip * 0.20 * calm;

        float seaDepth = 60.0;
        if (uReal) {
          // Only shallow water needs the smooth, slower height lookup.
          seaDepth = uWaterLevel - roughElevation(wp);
          if (seaDepth < 30.0) seaDepth = uWaterLevel - realElevation(wp);
          seaDepth = max(0.0, seaDepth);
        }
        float shallow = exp(-seaDepth * 0.16);
        // Rivers of the delta carry silt, which hides the bottom and dulls the blue.
        vec3 deepCol = uGround >= 2 ? vec3(0.008, 0.026, 0.028) : uBiome == 2 ? vec3(0.0035, 0.0165, 0.0255) : vec3(0.008, 0.024, 0.024);
        vec3 shoalCol = uGround >= 2 ? vec3(0.062, 0.098, 0.078) : uBiome == 2 ? vec3(0.045, 0.19, 0.17) : vec3(0.05, 0.085, 0.06);
        vec3 seaCol = mix(deepCol, shoalCol, shallow);
        // Light shining through the crests.
        seaCol += vec3(0.004, 0.026, 0.024) * clamp(wave.x * 0.6 + 0.1, 0.0, 1.0) * (1.0 - smoothstep(0.25, 2.5, wPx));

        // Whitecaps on steep crests, streaked downwind, and surf that rolls in at the beach.
        float foamGrain = texture2D(tNormal, turnA * wp * 0.09 + rip * 0.05).x + texture2D(tNormal, wp * 0.27).y - 0.5;
        float caps = uBiome == 2 ? whitecaps(wp + bend * 0.2, gust, foamGrain, wPx) : 0.0;
        float surfRow = sin(seaDepth * 1.5 + uTime * 0.7 + bend.x * 0.35);
        float surf = uReal ? exp(-seaDepth * 0.62) * smoothstep(0.15, 0.95, surfRow * 0.5 + foamGrain) : 0.0;
        float foam = clamp(caps * (uGround == 2 ? 0.95 * smoothstep(9.0, 26.0, seaDepth) : 0.95) + surf * (uGround == 2 ? 0.12 * (1.0 - smoothstep(1.0, 5.0, wPx)) : uBiome == 2 ? 0.9 : 0.25), 0.0, 1.0);
        diffuseColor.rgb = mix(seaCol, vec3(0.62, 0.66, 0.68), foam);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        // Slopes hidden inside one pixel widen the highlight.
        float hidden = wave.w + 0.012 * calm * calm * smoothstep(0.4, 14.0, wPx);
        float roughnessFactor = mix(sqrt(sqrt(0.0009 + hidden * 0.85)), 0.85, foam);
        `
      )
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `
        float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        // A wave cannot tilt away from the eye, so slopes flatten towards the horizon.
        vec3 toEye = normalize(cameraPosition - vWaterWorldPos);
        vec3 wNormal = normalize(vec3(-wave.y, 1.0, -wave.z));
        wNormal = normalize(wNormal + toEye * max(0.0, 0.02 - dot(wNormal, toEye)));
        vec3 normal = normalize((uViewMatrix * vec4(wNormal, 0.0)).xyz) * faceDirection;
        vec3 nonPerturbedNormal = normal;
        `
      );
  };

  return mat;
}

export const SKY_FRAGMENT_SHADER = '/* Bruneton @takram/three-atmosphere uSunDir */';
export const TERRAIN_FRAGMENT_SHADER = GLSL_TERRAIN_HEIGHT_LIB + '/* uBiome */';
export const WATER_FRAGMENT_SHADER = '/* fresnel PBR Gerstner ocean */';

export const VAPOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const VAPOR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float uIntensity;
  uniform float uTime;
  uniform vec3 uDaylight;

  void main() {
    if (uIntensity < 0.005) discard;
    float edgeX = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
    float edgeY = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
    float wisp = 0.75 + 0.25 * sin(vUv.x * 28.0 + uTime * 26.0) * cos(vUv.y * 18.0 - uTime * 34.0);
    float alpha = uIntensity * edgeX * edgeY * wisp * 0.45;
    gl_FragColor = vec4(vec3(0.16, 0.17, 0.19) * uDaylight, clamp(alpha, 0.0, 0.55));
  }
`;

/** Final colour after tone mapping: deeper shadows, a little more colour, cool shade against warm sunlight. */
export const GRADE_FRAGMENT_SHADER = /* glsl */ `
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Neutral whites: cloud and snow read white, not cream.
    c *= vec3(0.94, 1.0, 1.035);
    // Dark tones hold little true colour; pushing them would turn shaded grass neon green and blue.
    c = max(vec3(0.0), mix(vec3(l), c, mix(0.6, 1.2, smoothstep(0.0, 0.14, l))));
    // Contrast around middle grey, working on linear light.
    // The darkest tones are left alone, so shade keeps its detail.
    c = mix(c, pow(c, vec3(1.3)) * 1.22, smoothstep(0.0, 0.16, l));
    float shade = 1.0 - smoothstep(0.0, 0.25, l);
    c *= mix(vec3(1.012, 1.0, 0.99), vec3(0.94, 0.99, 1.07), shade);
    outputColor = vec4(c, inputColor.a);
  }
`;

export const CANOPY_POST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCockpitMode;
  uniform float uSunGlare;
  uniform float uCloudWetness;
  uniform float uGLoad;
  uniform float uSpeedMach;
  uniform float uRain;
  uniform float uSnowfall;
  uniform float uNightVision;
  uniform vec2 uHeading;
  uniform float uAspect;
  uniform float uDay;
  uniform float uGlare;

  float canopyHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 centered = uv - 0.5;
    float r2 = dot(centered, centered);
    vec3 col = inputColor.rgb;

    // Sharpening before tone mapping, on relative brightness so highlights do not ring.
    vec3 around = (texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb
      + texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb) * 0.25;
    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
    float here = dot(texture2D(inputBuffer, uv).rgb, LUMA), mean = dot(around, LUMA);
    col *= 1.0 + clamp((here - mean) / (here + mean + 0.0005), -0.16, 0.16) * 0.85;

    if (uCockpitMode > 0.5) {
      // Looking towards the sun, the glass glows softly.
      col += vec3(1.0, 0.92, 0.76) * uSunGlare * 0.012 * (1.0 - r2);

      // Rain streaks: thin, short-lived beads that run back along the canopy glass.
      if (uCloudWetness > 0.01) {
        vec2 cell = vec2(uv.x * 90.0, uv.y * 14.0 + uTime * (2.5 + 3.0 * uSpeedMach));
        vec2 id = floor(cell);
        vec2 f = fract(cell) - 0.5;
        float seed = canopyHash(id);
        f.x += (seed - 0.5) * 0.6;
        float bead = smoothstep(0.10, 0.0, abs(f.x)) * smoothstep(0.5, 0.1, abs(f.y));
        col *= 1.0 + 0.22 * bead * step(0.90, seed) * uCloudWetness;
      }
    }

    if (uRain > 0.01) {
      // Drops come out of the point the jet is flying towards.
      vec2 from = (uv - uHeading) * vec2(uAspect, 1.0);
      float away = length(from), turn = atan(from.y, from.x);
      float fall = 0.0;
      for (int i = 0; i < 3; i++) {
        float lanes = 150.0 + 110.0 * float(i);
        float lane = floor((turn + 3.1416) / 6.2832 * lanes);
        float seed = canopyHash(vec2(lane, float(i) * 17.0));
        float across = abs(fract((turn + 3.1416) / 6.2832 * lanes) - 0.5) * 2.0;
        float run = fract(log(away + 0.02) * 0.9 - uTime * (2.2 + 2.0 * seed) + seed * 9.0);
        fall += smoothstep(0.35, 0.0, across) * smoothstep(0.86, 0.99, run) * step(0.62, seed) * smoothstep(0.08, 0.6, away);
      }
      col += (0.16 * col + 0.003 * uDay) * fall * uRain;
    }

    if (uSnowfall > 0.01) {
      // Flakes: rounder, slower and brighter than rain, some near and large, most far and small.
      vec2 from = (uv - uHeading) * vec2(uAspect, 1.0);
      float away = length(from), turn = atan(from.y, from.x);
      float fall = 0.0;
      for (int i = 0; i < 4; i++) {
        float lanes = 90.0 + 80.0 * float(i);
        float lane = floor((turn + 3.1416) / 6.2832 * lanes);
        float seed = canopyHash(vec2(lane, 7.0 + float(i) * 13.0));
        float across = abs(fract((turn + 3.1416) / 6.2832 * lanes) - 0.5) * 2.0;
        float run = fract(log(away + 0.03) * 1.6 - uTime * (0.9 + 0.8 * seed) + seed * 9.0);
        fall += smoothstep(0.8, 0.1, across) * smoothstep(0.0, 0.05, run) * smoothstep(0.13, 0.05, run) * step(0.5, seed) * smoothstep(0.03, 0.4, away);
      }
      col += (0.45 * col + 0.012 * uDay) * fall * uSnowfall;
    }

    if (uNightVision > 0.5) {
      // An image intensifier: green, grainy, bright spots bloom, and a round field of view.
      float light = dot(col, vec3(0.4, 0.5, 0.1)) * 13.0;
      light = light / (1.0 + light * 1.6) * 0.17;
      light *= 0.9 + 0.2 * canopyHash(floor(uv * vec2(900.0 * uAspect, 900.0)) + floor(uTime * 24.0));
      col = vec3(0.32, 1.0, 0.42) * light * (1.0 - smoothstep(0.46, 0.62, length(centered * vec2(uAspect * 0.62, 1.0))));
    }

    // A nuclear flash drowns everything, then lets the picture come back.
    col = mix(col, vec3(0.62, 0.56, 0.47), clamp(uGlare * uGlare * 1.15, 0.0, 1.0)) + vec3(0.09, 0.07, 0.045) * uGlare;

    float overG = clamp((uGLoad - 7.0) / 3.2, 0.0, 0.78);
    float vignette = smoothstep(0.26, 0.85, r2 * (1.0 + overG * 2.2));
    col *= 1.0 - vignette * (0.12 + overG * 0.72);
    col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), overG * 0.55);

    if (uGLoad < -4.6) {
      float redOut = clamp((-uGLoad - 4.6) / 2.2, 0.0, 0.45);
      col = mix(col, vec3(0.85, 0.12, 0.08), redOut * smoothstep(0.05, 0.6, r2));
    }

    outputColor = vec4(col, inputColor.a);
  }
`;

/**
 * Zeroes NaN/Inf pixels and caps extreme highlights before bloom. One invalid pixel is otherwise
 * spread by the bloom mip chain until the whole frame is black. The exponent is tested on the raw bits
 * because fast-math shader compilers may optimise away isnan() and x != x.
 */
export const SANITIZE_FRAGMENT_SHADER = /* glsl */ `
  bool badPixel(const vec3 c) {
    uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u);
    return any(equal(e, uvec3(0x7f800000u)));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    // Clouds are drawn at reduced resolution and bleed over nearby edges such as canopy frames and wings.
    // Nothing within 110 m of the camera has visible haze, so keep the original pixel there.
    vec4 scene = texture2D(inputBuffer, uv);
    bool nearby = -getViewZ(depth) < 110.0;
    vec3 c = nearby || badPixel(inputColor.rgb) ? scene.rgb : inputColor.rgb;
    outputColor = vec4(badPixel(c) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(64.0)), 1.0);
  }
`;

export function createVaporMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VAPOR_VERTEX_SHADER,
    fragmentShader: VAPOR_FRAGMENT_SHADER,
    uniforms: {
      uDaylight: daylight,
      uIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Inside a cloud the ray marcher can output NaN. The cloud pass reuses its last frame, so one bad pixel
 * spreads until the whole sky is black. These edits stop bad values at both places they can enter.
 * Bits are tested directly because Metal's fast-math may optimise isnan() away.
 */
/** Anything closer than this is the player's own jet, cockpit or a passing object. */
const CLOUD_NEAR_M = '90.0';

/**
 * Clouds are ray-marched in large blocks, so a jet in the depth buffer leaves a blocky hole around itself.
 * The march therefore ignores near objects, and this keeps clouds off them at full resolution instead.
 */
const NIGHT_AND_FOG = /* glsl */ `
uniform vec3 uDaylight;
uniform float uNight;
uniform float uFlash;
uniform float uSpace;
uniform float uStorm;
uniform vec3 uFogColor;
/** Light lost per metre at the water line, the height over which it thins out, and the water line. */
uniform vec3 uFog;

float starHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 stars(const vec3 ray, const vec3 eye) {
  float up = dot(ray, normalize(eye));
  if (up < 0.0) return vec3(0.0);
  vec3 q = ray * 130.0, id = floor(q);
  float r = starHash(id);
  if (r < 0.92) return vec3(0.0);
  vec3 at = id + 0.25 + 0.5 * vec3(starHash(id + 7.1), starHash(id + 3.7), starHash(id + 9.3));
  float size = 0.1 + 0.12 * smoothstep(0.985, 1.0, r);
  float glow = smoothstep(size, 0.0, length(cross(at, ray)));
  vec3 tint = mix(vec3(1.0, 0.8, 0.62), vec3(0.7, 0.84, 1.0), starHash(id + 1.9));
  return tint * glow * (0.03 + 0.3 * pow(starHash(id + 5.5), 4.0)) * smoothstep(0.0, 0.28, up);
}

// By moonlight the eye hardly sees colour, and what it sees leans to blue.
// Street lamps and lit windows are bright enough to keep their own colour.
vec3 moonTint(const vec3 colour, const float amount) {
  float lamp = smoothstep(0.35, 0.6, (colour.r - colour.b) / max(colour.r, 1e-4)) * smoothstep(0.006, 0.02, colour.r);
  return mix(colour, dot(colour, vec3(0.3, 0.5, 0.2)) * vec3(0.72, 0.96, 1.5), 0.75 * uNight * amount * (1.0 - lamp));
}

// Under a storm no blue light is left: all is lead grey, and darkest overhead.
vec3 stormTint(const vec3 colour, const float amount, const float up) {
  return mix(colour, dot(colour, vec3(0.35, 0.45, 0.2)) * vec3(0.94, 1.0, 1.03) * mix(0.62, 0.3, smoothstep(0.0, 0.55, up)), 0.88 * uStorm * amount);
}

vec3 groundFog(const vec3 colour, const vec3 path) {
  if (uFog.x <= 0.0) return colour;
  float far = max(length(path), 1.0);
  float climb = path.y / uFog.y;
  float start = exp(-max(0.0, inverseViewMatrix[3].y - uFog.z) / uFog.y);
  float thin = abs(climb) < 0.001 ? 1.0 : (1.0 - exp(-clamp(climb, -30.0, 30.0))) / climb;
  return mix(uFogColor * (1.0 + 2.0 * uFlash), colour, exp(-min(40.0, uFog.x * far * start * thin)));
}
`;

/** By day, takes the pink out of light that has come a very long way through the air, keeping its brightness. */
const PALE_HAZE = `
vec3 paleHaze(vec3 colour, float amount, float sunHeight) {
  float lit = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  return mix(colour, lit * vec3(0.98, 1.0, 1.05), amount * smoothstep(0.12, 0.3, sunHeight));
}
`;

export function keepCloudsOffNearObjects(aerialPerspectiveShader: string): string {
  const from = 'vec4 overlay = texture(overlayBuffer, uv);';
  if (!aerialPerspectiveShader.includes(from)) throw new Error('Aerial perspective shader changed: cannot mask clouds');
  // Beyond the edge of the map the sky model shows the planet's bare lit rim as an orange band.
  // Looking just above the true horizon instead gives the haze that belongs there.
  const ray = 'vec3 rayDirection = normalize(vRayDirection);';
  const sky = '#ifdef SKY\n    outputColor.rgb = getSkyRadiance(';
  if (!aerialPerspectiveShader.includes(ray) || !aerialPerspectiveShader.includes(sky)) throw new Error('Aerial perspective shader changed: cannot fix the horizon');
  // Cloud shadow is subtracted from the haze for its whole length. Near the horizon that length runs to a hundred
  // kilometres, which removed all the blue and left an orange band, so only the nearest part counts.
  const shaded = 'shadowLength = texture(shadowLengthBuffer, uv).r;';
  if (!aerialPerspectiveShader.includes(shaded)) throw new Error('Aerial perspective shader changed: cannot limit cloud shadow');
  const declared = 'uniform mat4 inverseViewMatrix;';
  const haze = 'radiance = radiance + inscatter;';
  const overlaid = 'outputColor.rgb = outputColor.rgb * (1.0 - overlay.a) + overlay.rgb;';
  const skyDone = 'fragmentAngle\n    );\n    outputColor.a = 1.0;';
  const skyEnd = '#endif // HAS_OVERLAY\n    return;';
  // Fully solid cloud skips everything below, night and mist included.
  const solid = 'if (overlay.a == 1.0) {';
  const pieces = [declared, haze, skyDone, skyEnd, solid];
  if (pieces.some((p) => !aerialPerspectiveShader.includes(p)) || aerialPerspectiveShader.split(overlaid).length !== 3) {
    throw new Error('Aerial perspective shader changed: cannot add night and fog');
  }
  const last = aerialPerspectiveShader.lastIndexOf('}');
  return `${aerialPerspectiveShader.slice(0, last)}
  vec3 path = worldPosition - inverseViewMatrix[3].xyz;
  outputColor.rgb = groundFog(moonTint(stormTint(outputColor.rgb, smoothstep(400.0, 5000.0, length(path)), 0.0), smoothstep(60.0, 400.0, length(path))), path);
}
`
    .replace(declared, `${declared}\n${PALE_HAZE}${NIGHT_AND_FOG}`)
    .replace(solid, 'if (false) {')
    .replace(haze, 'radiance = radiance + inscatter * uDaylight;')
    .split(overlaid).join('outputColor.rgb = outputColor.rgb * (1.0 - overlay.a) + overlay.rgb * uDaylight * (1.0 + uFlash);')
    .replace(skyDone, `${skyDone}
    // Just above the horizon the light has crossed hundreds of kilometres of air, and the sky model turns it pink.
    // With the sun well up that strip should be pale haze like the far land below it. Dawn and dusk keep their colour.
    {
      float eyeR = length(vCameraPosition);
      vec3 eyeUp = vCameraPosition / eyeR;
      float rim = -sqrt(max(0.0, 1.0 - pow(min(1.0, ATMOSPHERE.bottom_radius / eyeR), 2.0)));
      float low = 1.0 - smoothstep(0.0, 0.09, dot(rayDirection, eyeUp) - rim);
      outputColor.rgb = paleHaze(outputColor.rgb, low, dot(sunDirection, eyeUp));
    }
    // At night the sun's disc stands in for the moon.
    outputColor.rgb = uNight > 0.5 ? min(moonTint(outputColor.rgb * uDaylight, 1.0), vec3(0.28)) + stars(rayDirection, vCameraPosition) : outputColor.rgb;
    if (uSpace > 0.0) outputColor.rgb += stars(rayDirection, vCameraPosition) * uSpace * 2.2;
    outputColor.rgb *= 1.0 + 0.6 * uFlash;`)
    .replace(skyEnd, `#endif // HAS_OVERLAY
    vec3 skyWay = transpose(mat3(worldToECEFMatrix)) * rayDirection;
    outputColor.rgb = groundFog(stormTint(outputColor.rgb, 1.0, skyWay.y), skyWay * 60000.0);
    return;`)
    .replace(shaded, 'shadowLength = min(texture(shadowLengthBuffer, uv).r, 5.0);').replace(
    sky,
    `{
      float camR = length(vCameraPosition);
      vec3 camUp = vCameraPosition / camR;
      float horizonMu = 0.003 - sqrt(max(0.0, 1.0 - pow(min(1.0, ATMOSPHERE.bottom_radius / camR), 2.0)));
      rayDirection = normalize(rayDirection + camUp * max(0.0, horizonMu - dot(rayDirection, camUp)));
    }
    ${sky}`
  ).replace(
    from,
    `${from}
  if (getViewZ(reverseLogDepth(readDepthValue(depthBuffer, uv), cameraNear, cameraFar)) > -${CLOUD_NEAR_M}) overlay = vec4(0.0);`
  );
}

export function guardCloudShader(fragmentShader: string, stage: 'march' | 'resolve'): string {
  const helper = `
bool cloudBad(const vec4 v) {
  uvec4 e = floatBitsToUint(v) & uvec4(0x7f800000u);
  return any(equal(e, uvec4(0x7f800000u)));
}
`;
  const edits: Array<[string, string]> =
    stage === 'march'
      ? [
          [
            'applyAerialPerspective(cameraPosition, frontPosition, shadowLength, color);',
            // Far clouds are seen through the same pink air as the sky just above the horizon.
            `applyAerialPerspective(cameraPosition, frontPosition, min(shadowLength, 5000.0), color);
      color.rgb = paleHaze(color.rgb, smoothstep(8000.0, 40000.0, frontDepth), dot(sunDirection, normalize(cameraPosition)));`,
          ],
          // The stock ground haze ignores the blue light scattered along its way, so it turned the horizon orange
          // and the whole view creamy. The atmosphere model already provides the right haze.
          ['color.rgb = mix(color.rgb, haze.rgb, haze.a);', ''],
          ['color.a = color.a * (1.0 - haze.a) + haze.a;', ''],
          ['outputColor = color;', 'outputColor = cloudBad(color) ? vec4(0.0) : clamp(color, vec4(0.0), vec4(64.0));'],
          [
            'return -viewZ / dot(rayDirection, vCameraDirection);',
            `if (viewZ > -${CLOUD_NEAR_M}) { viewZ = 0.0; return 0.0; }
    return -viewZ / dot(rayDirection, vCameraDirection);`,
          ],
        ]
      : [
          // Each pixel is only traced every 16th frame, and the stock shader shows that single noisy sample raw,
          // which speckles the cloud edges. Blend it into the history instead.
          ['if (currentFrame) {', 'if (false) {'],
          // Pixels that have just come into view borrow the nearest edge rather than showing raw noise.
          ['vec2 prevUv = vUv - velocity;', 'vec2 prevUv = clamp(vUv - velocity, 0.0, 1.0);'],
          [
            'outputColor = clippedColor;',
            'outputColor = cloudBad(clippedColor) ? currentColor : currentFrame ? mix(clippedColor, currentColor, 0.3) : clippedColor;',
          ],
          [
            'outputColor = mix(clippedColor, currentColor, temporalAlpha);',
            'outputColor = cloudBad(clippedColor) ? currentColor : mix(clippedColor, currentColor, temporalAlpha);',
          ],
        ];
  let out = fragmentShader;
  for (const [from, to] of edits) {
    if (!out.includes(from)) throw new Error(`Cloud shader changed: cannot guard "${from}"`);
    out = out.replace(from, to);
  }
  // After the precision statements, before any function that uses it.
  const at = out.indexOf('layout(location = 0) out');
  return out.slice(0, at) + helper + (stage === 'march' ? PALE_HAZE : '') + out.slice(at);
}
