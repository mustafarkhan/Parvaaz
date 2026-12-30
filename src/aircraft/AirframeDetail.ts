import * as THREE from 'three';

/**
 * Panel lines, fasteners and worn paint for airframes whose source files carry colour only.
 * Worked out from the position on the airframe in metres (nose towards +x), so it needs no texture
 * coordinates and no download. Lines fade out before they get thinner than a pixel.
 */
const DETAIL_GLSL = /* glsl */ `
  varying vec3 vAirPos;
  varying vec3 vAirNormal;

  float airHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float airNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(airHash(i), airHash(i + vec2(1, 0)), f.x), mix(airHash(i + vec2(0, 1)), airHash(i + vec2(1, 1)), f.x), f.y);
  }

  /** x, y: groove slope along the surface. z: groove depth. w: random value of the panel. */
  vec4 airPanels(vec2 p, float px, out float rivet) {
    const vec2 SIZE = vec2(1.45, 0.82);
    float row = floor(p.y / SIZE.y);
    p.x += airHash(vec2(row, 7.0)) * SIZE.x;
    vec2 cell = vec2(floor(p.x / SIZE.x), row);
    // Some panels are split in two, so the pattern does not read as bricks.
    vec2 size = SIZE, at = p - cell * SIZE;
    float pick = airHash(cell);
    if (pick > 0.62) {
      size.x *= 0.5;
      cell.x += 0.5 * step(size.x, at.x);
      at.x = mod(at.x, size.x);
    }
    vec2 d = min(at, size - at);
    vec2 side = sign(at - size * 0.5);
    float w = 0.007 + px * 0.6;
    float strength = clamp(0.014 / w, 0.0, 1.0);
    vec2 line = (1.0 - smoothstep(vec2(0.0), vec2(w * 1.6), d)) * strength;
    // Fasteners every 7 cm, 3 cm in from the edge.
    vec2 along = abs(fract(at / 0.07) - 0.5) * 0.07;
    float near = min(length(vec2(d.x - 0.03, along.y)), length(vec2(d.y - 0.03, along.x)));
    rivet = (1.0 - smoothstep(0.004, 0.007 + px * 0.5, near)) * (1.0 - smoothstep(0.004, 0.014, px));
    return vec4(side * line, max(line.x, line.y), airHash(cell + 3.7));
  }
`;

export interface PaintTone {
  /** 1 keeps the colours of the source file, 0 makes them grey. */
  colour: number;
  tint: [number, number, number];
}

export function addAirframeDetail(root: THREE.Object3D, tone: PaintTone = { colour: 1, tint: [1, 1, 1] }): void {
  // Copies keep this, so the livery finds the model inside them.
  root.userData.airframe = true;
  const skins = new Set<THREE.MeshStandardMaterial>();
  let hasOwnDetail = false;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = m as THREE.MeshStandardMaterial;
      if (std.normalMap) hasOwnDetail = true;
      if (std.isMeshStandardMaterial && std.name.startsWith('skin_') && !std.transparent) skins.add(std);
    }
  });
  if (hasOwnDetail) return;

  for (const mat of skins) {
    mat.customProgramCacheKey = () => 'airframe-detail';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTone = { value: new THREE.Vector4(...tone.tint, tone.colour) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAirPos;\nvarying vec3 vAirNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAirPos = position;\nvAirNormal = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform mat3 normalMatrix;\nuniform vec4 uTone;\n${DETAIL_GLSL}`)
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          vec3 airN = abs(vAirNormal);
          bool airTop = airN.y > airN.z && airN.y > airN.x;
          bool airSide = !airTop && airN.z > airN.x;
          vec2 airUv = airTop ? vAirPos.xz : airSide ? vAirPos.xy : vAirPos.zy;
          float airPx = max(length(dFdx(vAirPos)), length(dFdy(vAirPos)));
          // Seen from the pilot's seat the cockpit frame should stay clean.
          float airFade = smoothstep(2.0, 4.0, length(vViewPosition));
          float airRivet;
          vec4 airPanel = airPanels(airUv, airPx, airRivet) * airFade;
          airRivet *= airFade;
          // Dirt drags back along the airflow; paint fades in soft patches.
          float airStreak = airNoise(vec2(airUv.x * 0.7, airUv.y * 9.0)) * 0.6 + airNoise(vec2(airUv.x * 2.3, airUv.y * 31.0)) * 0.4;
          float airPatch = airNoise(airUv * 0.9) * 0.6 + airNoise(airUv * 3.7) * 0.4;
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, uTone.w) * uTone.rgb;
          // Even light grey paint reflects under half the light; brighter source colours burn out in the sun.
          diffuseColor.rgb /= 1.0 + 1.3 * dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb *= 1.0 + airFade * ((airPanel.w - 0.5) * 0.1 + (airStreak - 0.5) * 0.2 + (airPatch - 0.5) * 0.24);
          diffuseColor.rgb *= 1.0 - airPanel.z * 0.34 - airRivet * 0.22;
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + 0.08 + airFade * ((airPatch - 0.5) * 0.3 + (airPanel.w - 0.5) * 0.12) + airPanel.z * 0.25, 0.2, 1.0);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          #include <normal_fragment_maps>
          vec2 airTilt = airPanel.xy * 0.3;
          vec3 airBend = airTop ? vec3(airTilt.x, 0.0, airTilt.y) : airSide ? vec3(airTilt, 0.0) : vec3(0.0, airTilt.y, airTilt.x);
          normal = normalize(normal + normalMatrix * airBend);
          `
        );
    };
    mat.needsUpdate = true;
  }
}
