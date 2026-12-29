import * as THREE from 'three';
import { createModelInstance } from '../world/ModelLibrary';

const CHUTE_AT_SEC = 1.5;

/** The pilot's way out of a lost jet: the seat fires clear, and a parachute opens over it. */
export class Ejection {
  private seat: THREE.Group | null = null;
  private chute: THREE.Group | null = null;
  private readonly velocity = new THREE.Vector3();
  private age = 0;

  constructor(private readonly group: THREE.Group) {}

  /** Puts the camera beside the pilot once the parachute is opening. Returns false before that. */
  public film(camera: THREE.PerspectiveCamera, floor: (x: number, z: number) => number): boolean {
    if (!this.seat || this.age < CHUTE_AT_SEC + 0.5) return false;
    const p = this.seat.position;
    const a = 2.2 + this.age * 0.07;
    // The loss view zooms in, so stand far enough back to see seat and canopy whole.
    const d = 9.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(p.x + Math.cos(a) * d, p.y + d * 0.08, p.z + Math.sin(a) * d);
    camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z) + 2);
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x, p.y + 1.5, p.z);
    return true;
  }

  public clear(): void {
    this.seat?.removeFromParent();
    this.seat = this.chute = null;
  }

  public fire(from: THREE.Vector3, turn: THREE.Quaternion, velocity: THREE.Vector3): void {
    this.clear();
    if (typeof window === 'undefined') return;
    this.seat = createModelInstance('units/seat');
    this.seat.position.set(0, 1.2, -4).applyQuaternion(turn).add(from);
    this.seat.quaternion.copy(turn);
    this.velocity.set(0, 34, 7).applyQuaternion(turn).addScaledVector(velocity, 0.82);
    this.chute = parachute();
    this.chute.visible = false;
    this.seat.add(this.chute);
    this.group.add(this.seat);
    this.age = 0;
  }

  public update(dt: number, floor: (x: number, z: number) => number, trail: (at: THREE.Vector3) => void): void {
    const s = this.seat;
    if (!s) return;
    this.age += dt;
    const open = THREE.MathUtils.smoothstep(this.age, CHUTE_AT_SEC, CHUTE_AT_SEC + 1.4);
    if (this.age < 0.5) trail(s.position);
    this.velocity.y -= 9.81 * dt;
    this.velocity.multiplyScalar(Math.exp(-(0.35 + open * 1.25) * dt));
    s.position.addScaledVector(this.velocity, dt);
    // Tumbles until the parachute pulls it upright, then swings under it.
    if (open <= 0) s.rotateX(dt * 1.6);
    else {
      const swing = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(this.age * 1.3) * 0.12, 0.6, Math.cos(this.age * 1.1) * 0.1));
      s.quaternion.slerp(swing, 1 - Math.exp(-3 * dt));
    }
    if (this.chute) {
      this.chute.visible = open > 0;
      this.chute.scale.set(0.15 + open * 0.85, 0.6 + open * 0.4, 0.15 + open * 0.85);
    }
    const ground = floor(s.position.x, s.position.z);
    if (s.position.y <= ground) {
      s.position.y = ground;
      this.velocity.set(0, 0, 0);
      if (this.chute) this.chute.visible = false;
    }
    if (this.age > 90) this.clear();
  }
}

/** Canopy of twelve orange and white gores with its lines, 9 m above the seat. */
function parachute(): THREE.Group {
  const g = new THREE.Group();
  const dome = new THREE.SphereGeometry(4.2, 48, 10, 0, Math.PI * 2, 0, 1.25).toNonIndexed();
  const p = dome.attributes.position;
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2));
    const c = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12 - 1e-6) % 2 ? [0.72, 0.2, 0.05] : [0.7, 0.68, 0.62];
    for (let k = 0; k < 3; k++) color.set(c, (i + k) * 3);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const canopy = new THREE.Mesh(dome, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  canopy.position.y = 7;
  g.add(canopy);
  const points: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    points.push(0, 1.4, 0, Math.cos(a) * 3.98, 8.33, Math.sin(a) * 3.98);
  }
  const lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x0c0c0b })));
  return g;
}
