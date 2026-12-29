import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';
import { daylight, sunward } from '../world/Conditions';

const MAX_PARTICLES = 5200;

/** Blend 0 = pure additive light (fire, sparks), 1 = opaque smoke. */
interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size0: number;
  size1: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  smoke: number;
  drag: number;
  rise: number;
  spin: number;
  /** Share of its life after which burning gas has turned to soot. Left out, it keeps its colour. */
  soot?: number;
}

const VERT = /* glsl */ `
  attribute vec4 aPosSize;
  attribute vec4 aColor;
  attribute vec2 aSmokeRot;
  varying vec2 vUv2;
  varying vec4 vColor;
  varying float vSmoke;
  varying float vSeed;
  varying vec4 vMid;
  varying vec3 vHere;
  void main() {
    vUv2 = position.xy * 2.0;
    vColor = aColor;
    vSmoke = aSmokeRot.x;
    vSeed = aSmokeRot.y;
    float c = cos(aSmokeRot.y);
    float s = sin(aSmokeRot.y);
    vec2 q = mat2(c, s, -s, c) * position.xy * aPosSize.w;
    vec4 mv = viewMatrix * vec4(aPosSize.xyz, 1.0);
    vMid = vec4(mv.xyz, aPosSize.w);
    mv.xy += q;
    vHere = mv.xyz;
    // A puff right in front of the lens would fill the screen, so it thins out instead.
    vColor.a *= smoothstep(0.5, 1.8, length(mv.xyz) / max(aPosSize.w, 0.01));
    gl_Position = projectionMatrix * mv;
  }
`;

// Billows come from two octaves of value noise in the particle's own space, lit from above so smoke has form.
const FRAG = /* glsl */ `
  varying vec2 vUv2;
  varying vec4 vColor;
  varying float vSmoke;
  varying float vSeed;
  varying vec4 vMid;
  varying vec3 vHere;
  uniform vec3 uDaylight;
  uniform vec3 uSunView;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float n(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float d = length(vUv2);
    if (d > 1.0) discard;
    float puff = n(vUv2 * 2.6 + vSeed * 7.0) * 0.65 + n(vUv2 * 6.1 - vSeed * 3.0) * 0.35;
    float body = smoothstep(1.0, 0.15, d + (puff - 0.5) * mix(0.75, 1.9, step(0.01, vSmoke) * step(vSmoke, 0.3)) * step(0.01, vSmoke)) * smoothstep(1.0, 0.72, d);
    // Pure light has a bright centre and no edge.
    if (vSmoke < 0.01) body = pow(max(0.0, 1.0 - d), 1.8) * 1.6;
    // Every puff is shaded as a lumpy ball, with the sun on one side and its own shadow on the other.
    float c = cos(vSeed), s = sin(vSeed);
    float e = 0.09;
    vec2 bump = vec2(n((vUv2 + vec2(e, 0.0)) * 2.6 + vSeed * 7.0), n((vUv2 + vec2(0.0, e)) * 2.6 + vSeed * 7.0)) - n(vUv2 * 2.6 + vSeed * 7.0);
    vec2 side = vUv2 * 0.85 - bump * 3.4;
    side = mat2(c, s, -s, c) * side;
    vec3 face = normalize(vec3(side, sqrt(max(0.05, 1.0 - d * d))));
    float sunlit = clamp(dot(face, uSunView) * 0.62 + 0.38, 0.0, 1.0);
    float lit = mix(1.0, (0.42 + 1.05 * sunlit) * (0.72 + 0.5 * puff), smoothstep(0.3, 0.9, vSmoke));
    float a = body * vColor.a;
    // A great fire outshines what is behind it. Merely added, it would vanish against a bright sky and stop dead at the horizon.
    float light = 1.0 - step(0.01, vSmoke);
    float solid = max(vSmoke, light * 0.8 * smoothstep(60.0, 200.0, vMid.w));
    gl_FragColor = vec4(vColor.rgb * mix(vec3(1.0), uDaylight, step(0.5, vSmoke)) * lit * a, min(1.0, a) * solid);
  }
`;

/** Every explosion, smoke trail and flare glow in one instanced draw call. */
export class EffectsSystem {
  /** Told about everything that goes off on land, to leave a mark there. */
  public onGroundBurst: ((pos: THREE.Vector3, radius: number) => void) | null = null;

  public readonly mesh: THREE.Mesh;
  private readonly particles: Particle[] = [];
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly posSize = new Float32Array(MAX_PARTICLES * 4);
  private readonly color = new Float32Array(MAX_PARTICLES * 4);
  private readonly smokeRot = new Float32Array(MAX_PARTICLES * 2);

  constructor() {
    this.geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.setIndex(quad.getIndex());
    this.geo.setAttribute('position', quad.getAttribute('position'));
    const dyn = (arr: Float32Array, n: number) => {
      const a = new THREE.InstancedBufferAttribute(arr, n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.geo.setAttribute('aPosSize', dyn(this.posSize, 4));
    this.geo.setAttribute('aColor', dyn(this.color, 4));
    this.geo.setAttribute('aSmokeRot', dyn(this.smokeRot, 2));
    this.geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uDaylight: daylight, uSunView: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    drawAfterSky(this.mesh, 'glowSeenBall(vMid.w, 1.0 - step(0.01, vSmoke), vMid.xyz, vHere)');
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      mat.uniforms.uSunView.value.copy(sunward.value).transformDirection(camera.matrixWorldInverse);
    };
  }

  public get count(): number {
    return this.particles.length;
  }

  public clear(): void {
    this.particles.length = 0;
    this.geo.instanceCount = 0;
  }

  private add(p: Partial<Particle> & { pos: THREE.Vector3; life: number; size0: number }): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      vel: new THREE.Vector3(),
      age: 0,
      size1: p.size0,
      r: 0.05,
      g: 0.05,
      b: 0.05,
      alpha: 0.5,
      smoke: 1,
      drag: 1.2,
      rise: 0,
      spin: Math.random() * 6.28,
      ...p,
    });
  }

  /** Bright, short-lived exhaust core followed by a long white trail that spreads and thins. */
  public missileTrail(from: THREE.Vector3, to: THREE.Vector3, scale: number, motorOn: boolean): void {
    if (!motorOn) return;
    const len = from.distanceTo(to);
    const n = Math.min(5, Math.max(1, Math.ceil(len / (8 * scale))));
    for (let i = 0; i < n; i++) {
      const pos = from.clone().lerp(to, (i + Math.random()) / n);
      this.add({ pos, life: 4.6, size0: 2.8 * scale, size1: 15 * scale, r: 0.13, g: 0.132, b: 0.138, alpha: 0.55 });
    }
    this.add({ pos: to.clone(), life: 0.07, size0: 5 * scale, r: 1.1, g: 0.62, b: 0.25, alpha: 0.9, smoke: 0 });
  }

  /** The tall white column a big rocket leaves standing over its launcher. */
  public boosterSmoke(from: THREE.Vector3, to: THREE.Vector3, scale: number): void {
    const len = from.distanceTo(to);
    const n = Math.min(4, Math.max(1, Math.ceil(len / (26 * scale))));
    for (let i = 0; i < n; i++) {
      const t = 0.15 + Math.random() * 0.03;
      this.add({ pos: from.clone().lerp(to, (i + Math.random()) / n), vel: new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 7), life: 15 + Math.random() * 6, size0: 8 * scale, size1: (52 + Math.random() * 26) * scale + len * 0.4, r: t, g: t, b: t * 1.02, alpha: 0.6, drag: 0.5 });
    }
  }

  public flareGlow(pos: THREE.Vector3): void {
    this.add({ pos: pos.clone(), life: 0.09, size0: 2.2, r: 2.2, g: 1.7, b: 1.0, alpha: 1, smoke: 0 });
    this.add({ pos: pos.clone(), life: 0.09, size0: 7, r: 0.5, g: 0.26, b: 0.09, alpha: 0.5, smoke: 0 });
    this.add({ pos: pos.clone(), life: 2.4, size0: 1.4, size1: 7, r: 0.08, g: 0.08, b: 0.085, alpha: 0.3 });
  }

  /** Flash and a rolling bank of exhaust smoke where a missile leaves its launcher. */
  public launchBlast(pos: THREE.Vector3): void {
    this.add({ pos: pos.clone(), life: 0.2, size0: 26, r: 1.3, g: 0.75, b: 0.3, alpha: 1, smoke: 0.2 });
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.28;
      const out = 6 + Math.random() * 17;
      this.add({
        pos: pos.clone().add(new THREE.Vector3(0, -4 + Math.random() * 9, 0)),
        vel: new THREE.Vector3(Math.cos(a) * out, 1 + Math.random() * 7, Math.sin(a) * out),
        life: 3.4 + Math.random() * 3,
        size0: 5,
        size1: 20 + Math.random() * 14,
        r: 0.085,
        g: 0.08,
        b: 0.075,
        alpha: 0.5,
        drag: 1.1,
        rise: 1.5,
      });
    }
  }

  /** Flames streaming off a burning aircraft or wreck. */
  public fire(pos: THREE.Vector3, vel: THREE.Vector3, scale: number): void {
    for (let i = 0; i < 5; i++) {
      const jitter = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(scale * 1.3);
      const heat = Math.random();
      this.add({
        pos: pos.clone().add(jitter),
        vel: vel.clone().addScaledVector(jitter, 2),
        life: 0.18 + Math.random() * 0.28,
        size0: scale * (0.9 + heat),
        size1: scale * 2.3,
        r: 0.2 + 0.26 * heat,
        g: 0.038 + 0.12 * heat * heat,
        b: 0.003 + 0.014 * heat,
        alpha: 0.6,
        smoke: 0.2,
        drag: 0.6,
        rise: 5,
      });
    }
  }

  public damageSmoke(pos: THREE.Vector3, scale: number): void {
    this.add({
      pos: pos.clone(),
      life: 5,
      size0: 4 * scale,
      size1: 26 * scale,
      r: 0.012,
      g: 0.012,
      b: 0.013,
      alpha: 0.5,
      rise: 5,
    });
  }

  /** One puff of the thick black column over burning fuel. It climbs for hundreds of metres and leans with the wind. */
  public smokeColumn(pos: THREE.Vector3, scale: number): void {
    const tone = 0.009 + Math.random() * 0.012;
    this.add({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3 * scale, 0, (Math.random() - 0.5) * 3 * scale)),
      vel: new THREE.Vector3(3 + Math.random() * 2, 11 + Math.random() * 5, 1.5 + Math.random() * 2),
      life: 17 + Math.random() * 6,
      size0: 5 * scale,
      size1: (22 + Math.random() * 12) * scale,
      r: tone,
      g: tone,
      b: tone * 1.05,
      alpha: 0.82,
      drag: 0.02,
      rise: 0.35,
    });
  }

  /** Black puff of a time-fuzed anti-aircraft shell. */
  public flakBurst(pos: THREE.Vector3): void {
    this.add({ pos: pos.clone(), life: 0.09, size0: 15, r: 1.4, g: 0.7, b: 0.25, alpha: 0.9, smoke: 0 });
    for (let i = 0; i < 5; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      this.add({ pos: pos.clone().addScaledVector(v, 5), vel: v.multiplyScalar(26), life: 3.5 + Math.random() * 2, size0: 4, size1: 13, r: 0.014, g: 0.013, b: 0.013, alpha: 0.75, drag: 3 });
    }
  }

  /** Dust thrown up behind a vehicle. */
  public dust(pos: THREE.Vector3, vel: THREE.Vector3): void {
    this.add({ pos: pos.clone().addScaledVector(vel, -0.35), vel: vel.clone().multiplyScalar(0.25), life: 3, size0: 2.2, size1: 11, r: 0.075, g: 0.063, b: 0.048, alpha: 0.24, rise: 0.8 });
  }

  /** Line of foam over a running torpedo. */
  public bubbles(pos: THREE.Vector3): void {
    this.add({ pos: pos.clone(), life: 7, size0: 2.5, size1: 7, r: 0.1, g: 0.11, b: 0.115, alpha: 0.4, drag: 3 });
  }

  public waterSplash(pos: THREE.Vector3, radius: number): void {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.28;
      const out = Math.random() * radius * 0.5;
      this.add({
        pos: pos.clone(),
        vel: new THREE.Vector3(Math.cos(a) * out, radius * (0.9 + Math.random()), Math.sin(a) * out),
        life: 1.9,
        size0: radius * 0.35,
        size1: radius,
        r: 0.1,
        g: 0.11,
        b: 0.12,
        alpha: 0.5,
        drag: 1.1,
        rise: -radius * 0.6,
      });
    }
  }

  /** A warhead coming back from space, wrapped in glowing air. */
  public reentry(from: THREE.Vector3, to: THREE.Vector3, scale = 1): void {
    for (let i = 0; i < 4; i++) {
      const pos = from.clone().lerp(to, (i + Math.random()) / 4);
      this.add({ pos, life: 1.6 * Math.max(0.12, scale), size0: 120 * scale, size1: 34 * scale, r: scale < 1 ? 0.6 : 2.2, g: scale < 1 ? 0.22 : 1.1, b: scale < 1 ? 0.06 : 0.42, alpha: 0.9, smoke: 0 });
      this.add({ pos: pos.clone(), life: 7, size0: 60, size1: 190, r: 0.12, g: 0.115, b: 0.11, alpha: 0.4 });
    }
    this.add({ pos: to.clone(), life: 0.1, size0: scale < 1 ? 9 : 420, r: scale < 1 ? 0.9 : 3, g: scale < 1 ? 0.5 : 2.4, b: scale < 1 ? 0.24 : 1.7, alpha: 1, smoke: 0 });
  }

  /** A hit in orbit, seen from the ground as a new star that fades. */
  public skyFlash(pos: THREE.Vector3): void {
    const at = pos.clone().setY(Math.min(pos.y, 30000));
    this.add({ pos: at, life: 5, size0: 2600, size1: 300, r: 6, g: 5.4, b: 4.6, alpha: 1, smoke: 0 });
    this.add({ pos: at.clone(), life: 9, size0: 500, size1: 9000, r: 0.5, g: 0.55, b: 0.8, alpha: 0.5, smoke: 0 });
  }

  /** Fireball light and the dust driven outwards along the ground, scaled to the weapon. */
  public groundZero(pos: THREE.Vector3, reach: number): void {
    const s = reach / 1800;
    const up = pos.clone().add(new THREE.Vector3(0, reach * 0.12, 0));
    this.add({ pos: up, life: 1.5, size0: reach * 3.4, size1: reach * 1.8, r: 5, g: 4.4, b: 3.6, alpha: 1, smoke: 0 });
    this.add({ pos: up.clone(), life: 7, size0: reach * 1.5, size1: reach * 0.8, r: 1.6, g: 0.7, b: 0.24, alpha: 0.8, smoke: 0 });
    for (let i = 0; i < 56; i++) {
      const a = (i + Math.random()) * 0.1122;
      const u = Math.random();
      const t = 0.09 + u * 0.05;
      this.add({ pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * reach * 0.1, 30 * s, Math.sin(a) * reach * 0.1)), vel: new THREE.Vector3(Math.cos(a), 0.02, Math.sin(a)).multiplyScalar((470 + u * 210) * Math.sqrt(s)), life: 14 + u * 9, size0: 170 * s, size1: 620 * s, r: t, g: t * 0.86, b: t * 0.7, alpha: 0.5, drag: 0.4 / Math.sqrt(s), rise: 5 });
    }
  }

  /** A ball of burning gas that rolls upwards, turns to soot from the outside in, and throws glowing pieces. */
  public explosion(pos: THREE.Vector3, radius: number): void {
    const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5);
    this.add({ pos: pos.clone(), life: 0.14, size0: radius * 1.7, size1: radius * 2.4, r: 1.6, g: 1.2, b: 0.75, alpha: 0.9, smoke: 0 });
    this.add({ pos: pos.clone(), life: 0.6, size0: radius * 4.4, size1: radius * 2.6, r: 0.16, g: 0.06, b: 0.015, alpha: 0.7, smoke: 0 });
    for (let i = 0; i < 20; i++) {
      const heat = Math.random();
      this.add({
        pos: pos.clone().addScaledVector(rnd(), radius * 0.45),
        vel: rnd().multiplyScalar(radius * 2.6),
        life: 1.5 + Math.random() * 1.7,
        size0: radius * (0.35 + heat * 0.25),
        size1: radius * (1.25 + heat * 0.6),
        r: 0.34 + heat * 0.46,
        g: 0.075 + heat * 0.2,
        b: 0.006 + heat * 0.035,
        alpha: 0.95,
        smoke: 0.12,
        soot: 0.2 + heat * 0.22,
        drag: 2.6,
        rise: radius * 0.2,
      });
    }
    for (let i = 0; i < 12; i++) {
      const tone = 0.016 + Math.random() * 0.026;
      this.add({
        pos: pos.clone().addScaledVector(rnd(), radius * 0.5),
        vel: rnd().multiplyScalar(radius * 1.5),
        life: 3.4 + Math.random() * 3.6,
        size0: radius * 0.5,
        size1: radius * 2.5,
        r: tone,
        g: tone * 0.97,
        b: tone * 0.94,
        alpha: 0.62,
        drag: 2,
        rise: radius * 0.15,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.add({ pos: pos.clone(), vel: rnd().multiplyScalar(radius * (5 + Math.random() * 5)), life: 0.5 + Math.random() * 1.1, size0: Math.max(0.7, radius * 0.06), size1: 0.3, r: 2.2, g: 1.0, b: 0.3, alpha: 1, smoke: 0, drag: 0.7, rise: -22 });
    }
  }

  /** Earth thrown up in spikes and a ring of dust running out along the ground. Goes with an explosion on land. */
  public groundBurst(pos: THREE.Vector3, radius: number): void {
    this.onGroundBurst?.(pos, radius);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.283;
      const lean = 0.12 + Math.random() * 0.42;
      const v = radius * (1.6 + Math.random() * 1.9);
      const tone = 0.032 + Math.random() * 0.03;
      this.add({ pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * radius * 0.2, 0, Math.sin(a) * radius * 0.2)), vel: new THREE.Vector3(Math.cos(a) * lean * v, v, Math.sin(a) * lean * v), life: 1.8 + Math.random() * 1.6, size0: radius * 0.16, size1: radius * 0.85, r: tone, g: tone * 0.83, b: tone * 0.64, alpha: 0.85, drag: 0.75, rise: -radius * 0.55 });
    }
    for (let i = 0; i < 26; i++) {
      const a = (i + Math.random()) * 0.2417;
      const v = radius * (2.6 + Math.random() * 0.9);
      const tone = 0.075 + Math.random() * 0.035;
      this.add({ pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * radius * 0.3, radius * 0.08, Math.sin(a) * radius * 0.3)), vel: new THREE.Vector3(Math.cos(a) * v, radius * 0.05, Math.sin(a) * v), life: 3.6 + Math.random() * 3.4, size0: radius * 0.3, size1: radius * 1.5, r: tone, g: tone * 0.88, b: tone * 0.72, alpha: 0.42, drag: 1.5, rise: radius * 0.012 });
    }
  }

  public update(dt: number): void {
    let w = 0;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.vel.y += p.rise * dt;
      p.pos.addScaledVector(p.vel, dt);
      this.particles[w++] = p;
    }
    this.particles.length = w;

    for (let i = 0; i < w; i++) {
      const p = this.particles[i];
      const t = p.age / p.life;
      const ease = 1 - (1 - t) * (1 - t);
      this.posSize[i * 4] = p.pos.x;
      this.posSize[i * 4 + 1] = p.pos.y;
      this.posSize[i * 4 + 2] = p.pos.z;
      this.posSize[i * 4 + 3] = p.size0 + (p.size1 - p.size0) * ease;
      const cold = p.soot === undefined ? 0 : THREE.MathUtils.smoothstep(t, 0, p.soot);
      // Fades from orange to a deep red and then to black, never through pink.
      const heat = (1 - cold) * (1 - cold);
      this.color[i * 4] = p.r * heat + 0.02 * cold;
      this.color[i * 4 + 1] = p.g * heat * (1 - 0.45 * cold) + 0.018 * cold;
      this.color[i * 4 + 2] = p.b * heat * (1 - 0.7 * cold) + 0.017 * cold;
      this.color[i * 4 + 3] = p.alpha * (p.soot === undefined && p.life < 8 ? 1 - t : 1 - t * t * t) * (p.life > 1 ? Math.min(1, p.age * 12) : 1);
      this.smokeRot[i * 2] = p.smoke + (1 - p.smoke) * cold;
      this.smokeRot[i * 2 + 1] = p.spin;
    }
    this.geo.instanceCount = w;
    for (const k of ['aPosSize', 'aColor', 'aSmokeRot']) {
      (this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }
}
