import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';
import { daylight } from '../world/Conditions';

const MAX_PARTICLES = 3600;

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
}

const VERT = /* glsl */ `
  attribute vec4 aPosSize;
  attribute vec4 aColor;
  attribute vec2 aSmokeRot;
  varying vec2 vUv2;
  varying vec4 vColor;
  varying float vSmoke;
  varying float vSeed;
  void main() {
    vUv2 = position.xy * 2.0;
    vColor = aColor;
    vSmoke = aSmokeRot.x;
    vSeed = aSmokeRot.y;
    float c = cos(aSmokeRot.y);
    float s = sin(aSmokeRot.y);
    vec2 q = mat2(c, s, -s, c) * position.xy * aPosSize.w;
    vec4 mv = viewMatrix * vec4(aPosSize.xyz, 1.0);
    mv.xy += q;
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
  uniform vec3 uDaylight;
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
    float lit = mix(1.0, 0.62 + 0.55 * puff + 0.22 * vUv2.y, vSmoke);
    float a = body * vColor.a;
    gl_FragColor = vec4(vColor.rgb * mix(vec3(1.0), uDaylight, step(0.5, vSmoke)) * lit * a, a * vSmoke);
  }
`;

/** Every explosion, smoke trail and flare glow in one instanced draw call. */
export class EffectsSystem {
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
      uniforms: { uDaylight: daylight },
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
    drawAfterSky(this.mesh, 3);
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
        r: 0.34 + 0.4 * heat,
        g: 0.09 + 0.2 * heat * heat,
        b: 0.012 + 0.04 * heat,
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

  /** The one huge weapon: a flash, a fireball that climbs, a ring of dust along the ground and a mushroom cloud that stays. */
  public mushroomCloud(pos: THREE.Vector3): void {
    const at = (x: number, y: number, z: number) => pos.clone().add(new THREE.Vector3(x, y, z));
    this.add({ pos: at(0, 200, 0), life: 0.9, size0: 4200, size1: 2600, r: 1.8, g: 1.6, b: 1.3, alpha: 1, smoke: 0 });
    const ring = (count: number, each: (a: number, u: number) => void) => {
      for (let i = 0; i < count; i++) each(((i + Math.random()) / count) * Math.PI * 2, Math.random());
    };
    // Dust driven outwards along the ground.
    ring(34, (a, u) => {
      const t = 0.1 + u * 0.05;
      this.add({ pos: at(Math.cos(a) * 160, 40, Math.sin(a) * 160), vel: new THREE.Vector3(Math.cos(a), 0.03, Math.sin(a)).multiplyScalar(520 + u * 160), life: 11 + u * 6, size0: 170, size1: 560, r: t, g: t * 0.86, b: t * 0.7, alpha: 0.6, drag: 0.55, rise: 4 });
    });
    // Stem, slower towards the bottom.
    for (let i = 0; i < 30; i++) {
      const h = i / 30;
      const t = 0.07 + Math.random() * 0.04;
      this.add({ pos: at((Math.random() - 0.5) * 130, h * 160, (Math.random() - 0.5) * 130), vel: new THREE.Vector3(0, 40 + h * 300, 0), life: 21 + Math.random() * 7, size0: 190, size1: 400, r: t * 1.1, g: t * 0.9, b: t * 0.76, alpha: 0.8, drag: 0.25, rise: 3 });
    }
    // Cap: a cloud that rolls outwards as it climbs, with the fire inside it.
    ring(40, (a, u) => {
      const t = 0.1 + u * 0.07;
      const out = 0.35 + u * 0.65;
      this.add({ pos: at(Math.cos(a) * 120, 260 + u * 120, Math.sin(a) * 120), vel: new THREE.Vector3(Math.cos(a) * 130 * out, 330 + (1 - out) * 90, Math.sin(a) * 130 * out), life: 23 + u * 7, size0: 300, size1: 820, r: t, g: t * 0.86, b: t * 0.76, alpha: 0.85, drag: 0.25, rise: 4 });
    });
    ring(30, (a, u) => {
      this.add({ pos: at(Math.cos(a) * 150 * u, 230 + u * 100, Math.sin(a) * 150 * u), vel: new THREE.Vector3(Math.cos(a) * 95 * u, 345, Math.sin(a) * 95 * u), life: 3.5 + u * 4, size0: 380, size1: 620, r: 1.7, g: 0.55 + u * 0.3, b: 0.14, alpha: 0.9, smoke: 0.2, drag: 0.25 });
    });
  }

  public explosion(pos: THREE.Vector3, radius: number): void {
    this.add({ pos: pos.clone(), life: 0.13, size0: radius * 2.1, r: 1.5, g: 1.0, b: 0.5, alpha: 0.9, smoke: 0 });
    const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5);
    for (let i = 0; i < 12; i++) {
      this.add({
        pos: pos.clone().addScaledVector(rnd(), radius * 0.4),
        vel: rnd().multiplyScalar(radius * 2.4),
        life: 0.45 + Math.random() * 0.4,
        size0: radius * 0.6,
        size1: radius * 1.35,
        r: 1.5,
        g: 0.5,
        b: 0.1,
        alpha: 0.85,
        smoke: 0.15,
        drag: 3,
      });
    }
    for (let i = 0; i < 12; i++) {
      const tone = 0.014 + Math.random() * 0.02;
      this.add({
        pos: pos.clone().addScaledVector(rnd(), radius * 0.5),
        vel: rnd().multiplyScalar(radius * 1.5),
        life: 2.6 + Math.random() * 2.4,
        size0: radius * 0.5,
        size1: radius * 2.3,
        r: tone,
        g: tone,
        b: tone * 1.05,
        alpha: 0.72,
        drag: 2,
        rise: radius * 0.16,
      });
    }
    for (let i = 0; i < 10; i++) {
      this.add({
        pos: pos.clone(),
        vel: rnd().multiplyScalar(radius * 7),
        life: 0.5 + Math.random() * 0.6,
        size0: Math.max(0.8, radius * 0.07),
        size1: 0.3,
        r: 1.8,
        g: 0.9,
        b: 0.3,
        alpha: 1,
        smoke: 0,
        drag: 0.9,
        rise: -20,
      });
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
      this.color[i * 4] = p.r;
      this.color[i * 4 + 1] = p.g;
      this.color[i * 4 + 2] = p.b;
      this.color[i * 4 + 3] = p.alpha * (1 - t) * (p.life > 1 ? Math.min(1, p.age * 12) : 1);
      this.smokeRot[i * 2] = p.smoke;
      this.smokeRot[i * 2 + 1] = p.spin;
    }
    this.geo.instanceCount = w;
    for (const k of ['aPosSize', 'aColor', 'aSmokeRot']) {
      (this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }
}
