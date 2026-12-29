import * as THREE from 'three';
import { readsSceneDepth } from '../shaders/GlowPass';
import { daylight, sunward } from '../world/Conditions';

const N = 48;
let noise: THREE.Data3DTexture | null = null;

/** Billowy noise that repeats in all three directions: rounded cells over soft waves. */
function noiseTexture(): THREE.Data3DTexture {
  if (noise) return noise;
  const data = new Uint8Array(N * N * N);
  const hash = (x: number, y: number, z: number, s: number): number => {
    const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453;
    return v - Math.floor(v);
  };
  const cells = [4, 8, 16].map((c) => {
    const pts = new Float32Array(c * c * c * 3);
    for (let z = 0; z < c; z++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) for (let k = 0; k < 3; k++) pts[(z * c * c + y * c + x) * 3 + k] = hash(x, y, z, c + k);
    return { c, pts };
  });
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let sum = 0;
        for (let o = 0; o < 3; o++) {
          const { c, pts } = cells[o];
          const px = (x / N) * c, py = (y / N) * c, pz = (z / N) * c;
          const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
          let best = 9;
          for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
            const at = (((iz + k + c) % c) * c * c + ((iy + j + c) % c) * c + ((ix + i + c) % c)) * 3;
            const dx = ix + i + pts[at] - px, dy = iy + j + pts[at + 1] - py, dz = iz + k + pts[at + 2] - pz;
            best = Math.min(best, dx * dx + dy * dy + dz * dz);
          }
          sum += (1 - Math.min(1, Math.sqrt(best))) * [0.58, 0.28, 0.14][o];
        }
        data[(z * N + y) * N + x] = Math.min(255, sum * 330);
      }
  noise = new THREE.Data3DTexture(data, N, N, N);
  noise.format = THREE.RedFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.unpackAlignment = 1;
  noise.needsUpdate = true;
  return noise;
}

const VERT = /* glsl */ `
  varying vec3 vAt;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vAt = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Lengths inside are in units of the cloud's own size, with the ground at zero. */
const FRAG = /* glsl */ `
  varying vec3 vAt;
  uniform vec3 uBase;
  uniform float uSize;
  uniform float uAge;
  uniform float uLife;
  uniform vec3 uSun;
  uniform vec3 uDaylight;
  uniform sampler3D uNoise;

  float gHeight, gRing, gTube, gStem, gSurge, gHot;

  float density(vec3 p, bool fine, out float hot) {
    float r = length(p.xz);
    vec2 q = vec2(r - gRing, (p.y - gHeight) * 1.18);
    float ring = 1.0 - length(q) / gTube;
    float dome = 1.0 - length(vec2(r / (gRing + gTube * 0.75), (p.y - gHeight - gTube * 0.18) / (gTube * 0.98)));
    float neck = gStem * (1.0 + 1.5 * exp(-max(p.y, 0.0) / (gHeight * 0.13)) + 1.1 * smoothstep(gHeight * 0.62, gHeight, p.y));
    float stem = min(1.0 - r / neck, min((gHeight - p.y) / gStem, 1.0));
    float skirt = 1.0 - length(vec2((r - gRing * 0.72) / (gTube * 0.75), (p.y - gHeight * 0.66) / (gTube * 0.16)));
    float surge = 1.0 - length(vec2(max(0.0, r - gSurge * 0.72) / (gSurge * 0.28), p.y / (0.035 + gSurge * 0.09)));
    float shape = max(max(max(ring, dome * 1.1), stem), max(surge * 0.8, skirt * 0.45 - 2.0 * (1.0 - smoothstep(9.0, 20.0, uAge))));
    hot = max(ring, dome);
    if (shape < -0.5) return 0.0;
    // The head rolls: up through the middle, out over the top and back in underneath.
    float turn = uAge * 0.42 / (1.0 + uAge * 0.03);
    float a = atan(q.y, q.x) + turn;
    float bearing = atan(p.z, p.x);
    float inHead = smoothstep(-0.5, 0.1, max(ring, dome));
    vec3 rolled = vec3(cos(bearing) * gRing, 0.0, sin(bearing) * gRing) * 1.6 + vec3(cos(a), sin(a), 0.0) * length(q);
    vec3 risen = p - vec3(0.0, uAge * 0.035, 0.0);
    vec3 s = mix(risen, rolled, inHead);
    float n = texture(uNoise, s * 1.15).r * 0.62;
    n += fine ? texture(uNoise, s * 3.1 + 0.37).r * 0.27 + texture(uNoise, s * 8.0 + 0.71).r * 0.11 : 0.19;
    return smoothstep(0.0, 0.2, shape + (n - 0.56) * 1.15) ;
  }

  void main() {
    vec3 eye = (cameraPosition - uBase) / uSize;
    vec3 dir = normalize(vAt - cameraPosition);
    // The box that holds the cloud.
    vec3 lo = vec3(-1.15, -0.12, -1.15), hi = vec3(1.15, 2.1, 1.15);
    vec3 t0 = (lo - eye) / dir, t1 = (hi - eye) / dir;
    vec3 a = min(t0, t1), b = max(t0, t1);
    float from = max(max(max(a.x, a.y), a.z), 0.0);
    float to = min(min(b.x, b.y), b.z);
    float along = dot(dir, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
    to = min(to, sceneDistance() / max(along, 0.05) / uSize);
    if (to <= from) discard;

    float grow = 1.0 - exp(-uAge / 15.0);
    gHeight = 0.12 + 1.28 * grow;
    gRing = 0.05 + 0.4 * (1.0 - exp(-uAge / 19.0));
    gTube = 0.11 + 0.23 * (1.0 - exp(-uAge / 12.0));
    gStem = 0.075 + 0.035 * grow;
    gSurge = 0.12 + 0.85 * (1.0 - exp(-uAge / 11.0));
    gHot = exp(-uAge / 8.0);

    const int STEPS = 46;
    float len = (to - from) / float(STEPS);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = from + len * jitter;
    vec3 light = vec3(0.0);
    float clear = 1.0;
    vec3 toSun = normalize(uSun);
    float facing = dot(dir, toSun);
    float halo = 0.75 + 0.6 * pow(max(facing, 0.0), 6.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = eye + dir * t;
      float hot;
      float d = density(p, true, hot);
      if (d > 0.01) {
        float thick = 0.0, h2;
        thick += density(p + toSun * 0.05, false, h2) * 0.05;
        thick += density(p + toSun * 0.14, false, h2) * 0.1;
        thick += density(p + toSun * 0.32, false, h2) * 0.2;
        float lit = exp(-thick * 17.0) * 0.86 + exp(-thick * 3.2) * 0.14;
        vec3 dust = mix(vec3(0.62, 0.50, 0.38), vec3(0.80, 0.76, 0.71), smoothstep(0.25, 1.1, p.y));
        vec3 c = dust * uDaylight * (vec3(0.28, 0.25, 0.205) * lit * halo + vec3(0.021, 0.028, 0.039) * (0.45 + 0.55 * clamp(p.y, 0.0, 1.0)));
        // The fire inside shows through the gaps while it lasts.
        float core = smoothstep(0.05, 0.75, hot) * gHot;
        float n = texture(uNoise, p * 2.3 - vec3(0.0, uAge * 0.06, 0.0)).r;
        c += vec3(2.6, 0.72, 0.13) * core * (0.25 + 1.6 * n * n) + vec3(5.0, 3.6, 2.2) * exp(-uAge / 1.5) * smoothstep(-0.1, 0.5, hot);
        float seen = 1.0 - exp(-d * len * 20.0);
        light += clear * c * seen;
        clear *= 1.0 - seen;
        if (clear < 0.015) break;
      }
      t += len;
    }
    float gone = 1.0 - smoothstep(uLife * 0.65, uLife, uAge);
    // The blast tears the overcast open. Only from far away do the clouds in between hide it.
    float covered = cloudInFront((from + 0.4) * uSize) * smoothstep(3.0, 7.0, length(eye));
    float haze = exp(-(from + 0.3) * uSize / 70000.0) * (1.0 - covered);
    gl_FragColor = vec4(light, 1.0 - clear) * gone * haze;
  }
`;

const RING_FRAG = /* glsl */ `
  varying vec3 vAt;
  uniform vec3 uBase;
  uniform float uFade;
  uniform vec3 uDaylight;
  void main() {
    vec3 out1 = normalize(vAt - uBase);
    float edge = 1.0 - abs(dot(out1, normalize(cameraPosition - vAt)));
    float a = pow(edge, 5.0) * 0.55 * uFade * smoothstep(0.0, 0.12, out1.y + 0.02);
    float mine = glowDistance(gl_FragCoord.z);
    a *= step(mine, sceneDistance());
    gl_FragColor = vec4(vec3(0.16, 0.165, 0.175) * uDaylight * a, a * 0.7);
  }
`;

/** The cloud of one nuclear explosion, computed as a volume so it can be flown around, and its shock front. */
export class NuclearCloud {
  public readonly group = new THREE.Group();
  private readonly mat: THREE.ShaderMaterial;
  private readonly ring: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private age = 0;
  private readonly lifeSec: number;

  /** Builds the noise before it is needed, so the flash does not stutter. */
  public static prepare(): void {
    noiseTexture();
  }

  constructor(public readonly at: THREE.Vector3, private readonly reachM: number) {
    const size = reachM * 0.95;
    this.lifeSec = 110 + reachM / 60;
    const blend = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } as const;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uBase: { value: at.clone() }, uSize: { value: size }, uAge: { value: 0 }, uLife: { value: this.lifeSec }, uSun: sunward, uDaylight: daylight, uNoise: { value: noiseTexture() } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      ...blend,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.3 * size, 2.22 * size, 2.3 * size), this.mat);
    box.position.copy(at).y += 0.99 * size;
    const ringMat = new THREE.ShaderMaterial({ uniforms: { uBase: { value: at.clone() }, uFade: { value: 1 }, uDaylight: daylight }, vertexShader: VERT, fragmentShader: RING_FRAG, side: THREE.DoubleSide, ...blend });
    this.ring = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), ringMat);
    this.ring.position.copy(at);
    this.ring.renderOrder = 7;
    box.renderOrder = 6;
    for (const m of [box, this.ring]) {
      m.frustumCulled = false;
      readsSceneDepth(m);
    }
    this.group.add(box, this.ring);
  }

  public get over(): boolean {
    return this.age > this.lifeSec;
  }

  public update(dt: number): void {
    this.age += dt;
    this.mat.uniforms.uAge.value = this.age;
    const radius = 60 + this.age * 520;
    this.ring.scale.setScalar(radius);
    const fade = 1 - radius / (this.reachM * 2.4);
    this.ring.visible = fade > 0;
    this.ring.material.uniforms.uFade.value = Math.max(0, fade) * 0.85;
  }
}
