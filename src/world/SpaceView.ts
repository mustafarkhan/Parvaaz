import * as THREE from 'three';
import { createSatellite } from '../combat/SpaceModels';
import { createModelInstance } from './ModelLibrary';
import { THEATERS } from './TheaterWorld';
import { TheaterId } from '../types/sim';
import { daylight, sunward } from './Conditions';

/** Above this the flat land gives way to the round Earth. */
export const SPACE_M = 40000;

const VERT = /* glsl */ `
  varying vec3 vRay;
  void main() {
    vRay = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** The Earth is not modelled: each pixel works out where its line of sight meets the real globe, in kilometres. */
const FRAG = /* glsl */ `
  varying vec3 vRay;
  uniform sampler2D tEarth;
  uniform float uHigh;
  uniform vec2 uHere;
  uniform float uLat;
  uniform vec3 uSun;
  uniform vec3 uDaylight;
  uniform float uCover;
  uniform float uDrift;
  const float R = 6371.0;
  float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float n(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 7; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.52; }
    return s;
  }
  float clouds(vec2 km) {
    vec2 p = km / 420.0 + 40.0;
    // Weather systems wind the clouds into bands and curls.
    vec2 w = vec2(fbm(p * 0.8 + uDrift), fbm(p * 0.8 + 7.3)) - 0.5;
    float big = fbm(p + w * 2.6);
    float fine = fbm(km / 38.0 + w * 9.0);
    return smoothstep(0.6 - uCover * 0.24, 0.8 - uCover * 0.24, big * 0.78 + fine * 0.34);
  }
  void main() {
    vec3 d = normalize(vRay);
    float c = uHigh * (2.0 * R + uHigh);
    float b = -(R + uHigh) * d.y;
    float disc = b * b - c;
    if (b <= 0.0 || disc <= 0.0) discard;
    float t = c / (b + sqrt(disc));
    vec3 up = normalize(vec3(d.x * t, R + uHigh + d.y * t, d.z * t));
    // Angles north and east of the point below the camera, then of the middle of the picture.
    float away = acos(clamp(up.y, -1.0, 1.0));
    vec2 dir = length(up.xz) > 1e-6 ? up.xz / length(up.xz) : vec2(0.0);
    vec2 km = dir * away * R + uHere;
    vec2 deg = km / 111.2;
    float lat = uLat - deg.y;
    vec2 uv = vec2(0.5 + deg.x / cos(radians(clamp(lat, -75.0, 75.0))) * cos(radians(uLat)) / 40.0, 0.5 - deg.y / 40.0);
    vec3 land = texture2D(tEarth, uv).rgb;
    float sea = smoothstep(0.0, 0.03, land.b - land.r - 0.012);
    float sun = max(0.0, dot(up, uSun));
    vec3 col = land * mix(vec3(1.25, 1.18, 1.05), vec3(0.8, 0.95, 1.1), sea) * (0.06 + sun);
    // Sunlight mirrored in the sea.
    vec3 r = reflect(d, up);
    col += sea * vec3(1.0, 0.86, 0.66) * (pow(max(0.0, dot(r, uSun)), 60.0) * 0.55 + pow(max(0.0, dot(r, uSun)), 9.0) * 0.05);
    vec2 toSun = uSun.xz / max(0.25, uSun.y);
    float shade = clouds(km + toSun * 9.0);
    col *= 1.0 - 0.45 * shade;
    float cl = clouds(km);
    float relief = clamp(0.8 + (cl - clouds(km + toSun * 5.0)) * 1.5, 0.45, 1.25);
    col = mix(col, vec3(0.86, 0.88, 0.92) * (0.05 + sun) * relief, cl * 0.94);
    // Air: thin and blue below, thick and bright towards the edge of the world.
    float slant = 1.0 / max(0.035, -dot(d, up));
    vec3 air = 1.0 - exp(-vec3(0.02, 0.05, 0.125) * slant);
    col = mix(col, vec3(0.36, 0.56, 0.98) * (0.05 + sun) * 1.05, air * 0.9);
    gl_FragColor = vec4(col * 0.115 * uDaylight, 1.0);
  }
`;

interface Piece {
  part: THREE.Object3D;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
}

/** What the strike camera sees above the air: the round Earth, stars, and the satellite that is about to be hit. */
export class SpaceView {
  public readonly group = new THREE.Group();
  /** Share of the stars that show, for the sky shader. */
  public readonly stars = { value: 0 };
  private readonly earth: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly pictures = new Map<string, THREE.Texture>();
  /** The whole satellite, and from the hit on the built one that comes apart in pieces. */
  private satellite: THREE.Group | null = null;
  private pieces: Piece[] = [];
  private shards: THREE.InstancedMesh | null = null;
  private shardWay: THREE.Vector3[] = [];
  private hitSec = -1;
  private readonly flash: THREE.Sprite;

  constructor() {
    this.earth = new THREE.Mesh(
      new THREE.SphereGeometry(5000, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          tEarth: { value: null }, uHigh: { value: 300 }, uHere: { value: new THREE.Vector2() }, uLat: { value: 0 }, uSun: sunward, uDaylight: daylight, uCover: { value: 0.5 }, uDrift: { value: 0 },
        },
      })
    );
    this.earth.frustumCulled = false;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: new THREE.Color(1, 0.92, 0.8), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.flash.visible = false;
    this.group.add(this.earth, this.flash);
    this.group.visible = false;
  }

  /** Puts a satellite in orbit for the camera to find. */
  public place(at: THREE.Vector3): void {
    this.clear();
    this.satellite = createModelInstance('units/satellite', createSatellite());
    this.satellite.position.copy(at);
    this.satellite.rotation.set(0.25, 0.7, 0.18);
    this.group.add(this.satellite);
  }

  public clear(): void {
    if (this.satellite) this.group.remove(this.satellite);
    if (this.shards) this.group.remove(this.shards);
    this.satellite = this.shards = null;
    this.pieces = [];
    this.hitSec = -1;
    this.flash.visible = false;
  }

  /** A hit at many kilometres a second: the satellite turns into a cloud of debris. */
  public breakUp(way: THREE.Vector3): void {
    const whole = this.satellite;
    if (!whole || this.hitSec >= 0) return;
    // The flash hides the change from the one-piece model to loose parts of the same size.
    const s = createSatellite();
    s.scale.setScalar(0.78);
    s.position.copy(whole.position);
    s.quaternion.copy(whole.quaternion);
    this.group.remove(whole);
    this.group.add(s);
    s.updateWorldMatrix(true, true);
    this.satellite = s;
    this.hitSec = 0;
    const rnd = (): number => Math.random() - 0.5;
    const loose: THREE.Object3D[] = [];
    for (const g of [...s.children]) for (const c of [...g.children]) loose.push(c);
    for (const part of loose) {
      s.attach(part);
      const out = part.position.clone().add(new THREE.Vector3(rnd(), rnd(), rnd()));
      this.pieces.push({ part, vel: out.multiplyScalar(0.55 + Math.random() * 0.9).addScaledVector(way, 5 + Math.random() * 9), spin: new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(5) });
    }
    const n = 420;
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16), new THREE.MeshStandardMaterial({ color: 0xd8c08a, metalness: 0.9, roughness: 0.3 }), n);
    this.shards.position.copy(s.position);
    this.shards.frustumCulled = false;
    this.shardWay = Array.from({ length: n }, () => new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(4 + Math.random() ** 2 * 60).addScaledVector(way, Math.random() * 26));
    this.group.add(this.shards);
    this.flash.position.copy(s.position);
    this.flash.visible = true;
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, theater: TheaterId, winter: boolean, cover: number, timeSec: number): void {
    const eye = camera.position;
    const on = eye.y > SPACE_M;
    this.group.visible = on;
    this.stars.value = THREE.MathUtils.smoothstep(eye.y, SPACE_M, 90000);
    if (!on) return;
    this.earth.position.copy(eye);
    const u = this.earth.material.uniforms;
    u.tEarth.value = this.picture(`${theater}_${winter ? 'winter' : 'summer'}`);
    u.uHigh.value = eye.y / 1000;
    u.uHere.value.set(eye.x / 1000, eye.z / 1000);
    u.uLat.value = THEATERS[theater].latitudeDeg;
    u.uCover.value = cover;
    u.uDrift.value = timeSec * 0.0004;
    if (this.satellite && this.hitSec < 0) this.satellite.rotation.y += dt * 0.02;
    if (this.hitSec < 0) return;
    this.hitSec += dt;
    for (const p of this.pieces) {
      p.part.position.addScaledVector(p.vel, dt);
      p.part.rotation.x += p.spin.x * dt;
      p.part.rotation.y += p.spin.y * dt;
      p.part.rotation.z += p.spin.z * dt;
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    this.shardWay.forEach((w, i) => {
      q.setFromEuler(e.set(this.hitSec * (3 + (i % 7)), this.hitSec * (2 + (i % 5)), i));
      this.shards!.setMatrixAt(i, m.compose(w.clone().multiplyScalar(this.hitSec), q, one.setScalar(0.5 + (i % 9) * 0.22)));
    });
    this.shards!.instanceMatrix.needsUpdate = true;
    const f = Math.exp(-this.hitSec * 2.6);
    this.flash.scale.setScalar(26 + 60 * f);
    this.flash.material.opacity = Math.min(1, f * 1.3);
    this.flash.visible = f > 0.01;
  }

  private picture(name: string): THREE.Texture {
    let t = this.pictures.get(name);
    if (!t) {
      t = new THREE.TextureLoader().load(`/earth/${name}.jpg`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      t.anisotropy = 8;
      this.pictures.set(name, t);
    }
    return t;
  }

  /** Fetched when a strike into space is ordered, so it is there when the camera arrives. */
  public prepare(theater: TheaterId, winter: boolean): void {
    this.picture(`${theater}_${winter ? 'winter' : 'summer'}`);
  }
}

function glow(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,240,215,0.75)');
  g.addColorStop(0.5, 'rgba(255,190,120,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
