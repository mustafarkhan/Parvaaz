import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';
import { daylight, sunward } from '../world/Conditions';

/** Hull that the burner flame is drawn in, in nozzle radii. */
const PLUME_LENGTH = 17;
const PLUME_WIDTH = 1.3;

const PLUME_VERT = /* glsl */ `
  varying vec3 vAt;
  varying vec3 vEye;
  void main() {
    vAt = position;
    vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Adds up the light along the line of sight, so the flame holds together from every side, straight behind included.
export const PLUME_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vAt;
  varying vec3 vEye;
  uniform float uAfterburner;
  uniform float uTime;

  float plumeHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    if (uAfterburner < 0.03) discard;
    const float WIDE = ${PLUME_WIDTH.toFixed(2)}, LONG = ${PLUME_LENGTH.toFixed(1)};
    vec3 dir = normalize(vAt - vEye);
    float a = max(dot(dir.xy, dir.xy), 1e-5), b = dot(vAt.xy, dir.xy), c = dot(vAt.xy, vAt.xy) - WIDE * WIDE;
    float far = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
    float cap = abs(dir.z) < 1e-4 ? 1e4 : ((dir.z > 0.0 ? LONG : 0.0) - vAt.z) / dir.z;
    far = min(far, cap);
    float len = LONG * mix(0.35, 1.0, uAfterburner) * (0.96 + 0.04 * sin(uTime * 61.0));
    const int STEPS = 20;
    float dt = far / float(STEPS);
    float t = dt * plumeHash(gl_FragCoord.xy + fract(uTime) * 61.0);
    vec3 light = vec3(0.0);
    for (int i = 0; i < STEPS; i++, t += dt) {
      vec3 p = vAt + dir * t;
      float k = clamp(p.z / len, 0.0, 1.0);
      float r2 = dot(p.xy, p.xy);
      float wide = mix(0.86, 0.62, smoothstep(0.0, 0.35, k)) + 0.3 * k;
      float body = exp(-2.6 * r2 / (wide * wide)) * pow(1.0 - k, 1.7);
      float ripple = 0.88 + 0.12 * sin(p.z * 5.0 - uTime * 90.0 + p.x * 4.0);
      // Shock diamonds: evenly spaced bright knots that weaken downstream.
      float phase = fract(p.z / 2.1 + 0.12) - 0.5;
      float knot = exp(-r2 * 9.0 / (1.0 - 1.2 * abs(phase))) * exp(-phase * phase * 34.0) * exp(-p.z * 0.17) * smoothstep(0.2, 1.0, p.z);
      vec3 tint = mix(vec3(1.0, 0.46, 0.17), vec3(0.3, 0.36, 1.0), smoothstep(0.02, 0.38, k));
      tint = mix(tint, vec3(0.75, 0.38, 0.55), smoothstep(0.45, 1.0, k) * 0.6);
      light += (tint * body * ripple * 1.0 + vec3(1.0, 0.7, 0.46) * knot * 1.7 * smoothstep(0.2, 0.8, uAfterburner)) * dt;
    }
    gl_FragColor = vec4(light * 0.3 * uAfterburner, 1.0);
  }
`;

export function createPlumeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    uniforms: { uAfterburner: { value: 0 }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** One burner flame. It starts at the origin and points along +z. */
export function createPlume(material: THREE.ShaderMaterial, radiusM: number): THREE.Mesh {
  const hull = new THREE.CylinderGeometry(PLUME_WIDTH, PLUME_WIDTH, PLUME_LENGTH, 20, 1);
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0, PLUME_LENGTH / 2);
  const mesh = new THREE.Mesh(hull, material);
  mesh.scale.setScalar(radiusM);
  drawAfterSky(mesh, 0.08);
  return mesh;
}

/**
 * Canopy glass: a thin tint with the sky, the ground and the sun mirrored in it, stronger at a glancing angle.
 * It is drawn after the sky, so the reflection also shows where only sky is behind the glass.
 */
export function createCanopyGlass(tint: THREE.Color): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTint: { value: tint }, uInside: { value: 0 }, uDay: daylight, uSun: sunward },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = w.xyz;
        vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vN;
      varying vec3 vP;
      uniform vec3 uTint;
      uniform float uInside;
      uniform vec3 uDay;
      uniform vec3 uSun;
      void main() {
        vec3 v = normalize(vP - cameraPosition);
        vec3 n = normalize(vN);
        n = dot(n, v) > 0.0 ? -n : n;
        vec3 r = reflect(v, n);
        float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(-dot(n, v), 0.0, 1.0), 4.0);
        vec3 sun = normalize(uSun);
        float low = pow(1.0 - clamp(sun.y, 0.0, 1.0), 4.0);
        vec3 horizon = mix(vec3(0.052, 0.062, 0.074), vec3(0.085, 0.05, 0.03), low);
        vec3 zenith = mix(vec3(0.012, 0.026, 0.056), vec3(0.012, 0.015, 0.03), low);
        vec3 ground = vec3(0.016, 0.017, 0.016);
        vec3 seen = r.y > 0.0 ? mix(horizon, zenith, pow(r.y, 0.5)) : mix(horizon, ground, smoothstep(0.0, 0.12, -r.y));
        float glint = pow(max(dot(r, sun), 0.0), 900.0) * 5.0 + pow(max(dot(r, sun), 0.0), 60.0) * 0.05;
        // The metal film that keeps radar out also mirrors a little of its own colour.
        vec3 mirror = seen * (fresnel + uTint * 0.5) + vec3(1.0, 0.93, 0.82) * glint * fresnel * 2.0;
        float cover = clamp(0.3 + fresnel * 0.7, 0.0, 0.95);
        gl_FragColor = vec4(mirror * uDay, cover) * mix(1.0, 0.07, uInside);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  return m;
}

/** Ribbon of vapour that a wing tip leaves behind. It faces the camera, widens and fades with age. */
export class WingTrail {
  public readonly mesh: THREE.Mesh;
  private readonly points: THREE.Vector3[] = [];
  private readonly at: THREE.BufferAttribute;
  private readonly along: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;

  constructor(private readonly max: number) {
    const g = new THREE.BufferGeometry();
    this.at = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.along = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.look = new THREE.BufferAttribute(new Float32Array(max * 4), 2);
    g.setAttribute('position', this.at);
    g.setAttribute('along', this.along);
    g.setAttribute('look', this.look);
    const index: number[] = [];
    for (let i = 0; i < max - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uDay: daylight },
        vertexShader: /* glsl */ `
          attribute vec3 along;
          attribute vec2 look;
          varying vec2 vLook;
          void main() {
            vLook = look;
            vec3 side = normalize(cross(along, position - cameraPosition) + vec3(1e-5));
            float wide = mix(0.05, 0.42, sqrt(look.y));
            gl_Position = projectionMatrix * viewMatrix * vec4(position + side * look.x * wide, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vLook;
          uniform vec3 uDay;
          void main() {
            float edge = 1.0 - vLook.x * vLook.x;
            float alpha = edge * edge * smoothstep(0.0, 0.03, vLook.y) * pow(1.0 - vLook.y, 1.4) * 0.5;
            gl_FragColor = vec4(vec3(0.085, 0.09, 0.098) * uDay, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    drawAfterSky(this.mesh, 0.3);
  }

  /** Adds the wing tip's position while there is vapour, otherwise lets the ribbon run out. */
  public update(tip: THREE.Vector3 | null): void {
    if (tip) this.points.push(tip);
    if (!tip || this.points.length > this.max) this.points.shift();
    const n = this.points.length;
    this.mesh.visible = n > 2;
    if (n < 3) return;
    for (let i = 0; i < n; i++) {
      const p = this.points[i];
      const a = this.points[Math.max(0, i - 1)];
      const b = this.points[Math.min(n - 1, i + 1)];
      const age = (n - 1 - i) / (this.max - 1) + (1 - n / this.max) * (1 - i / n);
      for (const s of [0, 1]) {
        this.at.setXYZ(i * 2 + s, p.x, p.y, p.z);
        this.along.setXYZ(i * 2 + s, b.x - a.x, b.y - a.y, b.z - a.z);
        this.look.setXY(i * 2 + s, s * 2 - 1, Math.min(1, age));
      }
    }
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
    this.at.needsUpdate = this.along.needsUpdate = this.look.needsUpdate = true;
  }

  public clear(): void {
    this.points.length = 0;
    this.mesh.visible = false;
  }
}
