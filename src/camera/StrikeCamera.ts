import * as THREE from 'three';
import { fliesLow, fromBelow, throughSpace, toOrbit } from '../combat/FlightProfile';
import type { Round } from '../combat/StrikeCommand';
import { STRIKES } from '../combat/StrikeCommand';

type Shot = 'pad' | 'boost' | 'apart' | 'coast' | 'run' | 'bomber' | 'dive' | 'impact' | 'meet' | 'wake';

const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Matrix4();

/** Which picture tells the story best at this moment of the flight. */
function shotFor(r: Round): Shot {
  const t = r.age;
  const left = r.totalSec - t;
  switch (r.kind) {
    case 'ballistic':
    case 'tactical':
      return t < 6.5 ? 'pad' : t < 17 ? 'boost' : left > 9 ? 'coast' : left > (r.kind === 'tactical' ? 4 : 2.6) ? 'dive' : 'impact';
    case 'strategic':
    case 'sealaunch':
      return t < 7.5 ? 'pad' : t < 20 ? 'boost' : t < 29 ? 'apart' : left > 15 ? 'coast' : left > 5 ? 'dive' : 'impact';
    case 'asat':
      return t < 6.5 ? 'pad' : t < 15 ? 'boost' : left > 7 ? 'apart' : 'meet';
    case 'satlaunch':
      // The satellite is followed all the way. The view of it in orbit starts when it is there.
      return t < 6.5 ? 'pad' : t < 15 ? 'boost' : 'apart';
    case 'torpedo':
      return t < 5 ? 'pad' : left > 5 ? 'wake' : 'impact';
    case 'buster':
      return left > 23 ? 'bomber' : left > 3.4 ? 'dive' : 'impact';
    case 'longsam':
      return t < 3.5 ? 'pad' : 'run';
    default:
      return t < 5 ? 'pad' : left > 6 ? 'run' : left > 2.8 ? 'dive' : 'impact';
  }
}

/**
 * Follows one strike from the launcher to the target, cutting between the pad, the missile, space and the point of impact.
 * The pilot's jet flies itself meanwhile.
 */
export class StrikeCamera {
  public round: Round | null = null;
  public shot: Shot = 'pad';
  /** Seconds since the strike ended. */
  public afterSec = 0;
  public readonly eye = new THREE.Vector3();
  private shotSec = 0;
  private readonly spot = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly way = new THREE.Vector3(0, 1, 0);
  /** Length and half width of what flies, and how far its middle lies ahead of its position. */
  private readonly size = { long: 8, wide: 2, ahead: 0 };

  constructor(private readonly ground: (x: number, z: number) => number) {}

  public watch(r: Round): void {
    this.round = r;
    this.afterSec = 0;
    this.cut(shotFor(r));
  }

  public stop(): void {
    this.round = null;
  }

  private cut(shot: Shot): void {
    const r = this.round!;
    this.shot = shot;
    this.shotSec = 0;
    this.look.copy(r.pos);
    if (shot === 'pad') this.standOff(r.from, r.kind === 'strategic' ? 210 : r.kind === 'sealaunch' ? 170 : toOrbit(r.kind) ? 130 : r.kind === 'torpedo' ? 120 : 95, r.kind === 'strategic' ? 38 : r.kind === 'torpedo' ? 22 : fromBelow(r.kind) ? 7 : 2.5, r.to);
    if (shot === 'impact') {
      const spec = STRIKES[r.kind];
      if (spec.nuclear) this.standOff(r.to, spec.blastM * 1.8, spec.blastM * 0.3, r.from);
      else this.standOff(r.to, r.kind === 'ballistic' || r.kind === 'buster' ? 420 : 300, 70, r.from);
      this.look.copy(r.to);
    }
    if (shot === 'meet') this.spot.copy(r.to).add(r.kind === 'satlaunch' ? v1.set(26, 11, 35) : v1.set(17, 7, 23));
  }

  /** Models differ from three metres to thirty, and all of it should be in the picture. */
  private measure(mesh: THREE.Object3D | null): void {
    if (!mesh) return;
    mesh.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const box = new THREE.Box3();
    const one = new THREE.Box3();
    mesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
      box.union(one.copy(m.geometry.boundingBox!).applyMatrix4(v4.multiplyMatrices(inv, m.matrixWorld)));
    });
    if (box.isEmpty()) return;
    // The nose points along -z.
    this.size.long = (box.max.z - box.min.z) * mesh.scale.z;
    this.size.wide = Math.max(box.max.x, -box.min.x, box.max.y, -box.min.y) * mesh.scale.x;
    this.size.ahead = -((box.max.z + box.min.z) / 2) * mesh.scale.z;
  }

  /** A place to stand at some distance with a free view, on the side the round does not come from if possible. */
  private standOff(at: THREE.Vector3, dist: number, above: number, other: THREE.Vector3): void {
    const base = Math.atan2(other.z - at.z, other.x - at.x);
    let best = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = base + 1.1 + (i / 16) * Math.PI * 2;
      const x = at.x + Math.cos(a) * dist;
      const z = at.z + Math.sin(a) * dist;
      const y = this.ground(x, z) + above;
      let clear = Infinity;
      for (let k = 1; k < 14; k++) {
        const u = k / 14;
        clear = Math.min(clear, THREE.MathUtils.lerp(at.y + 4, y, u) - this.ground(THREE.MathUtils.lerp(at.x, x, u), THREE.MathUtils.lerp(at.z, z, u)));
      }
      // Not down in a hole and not on a distant summit either.
      const score = Math.min(clear, above * 0.8) - Math.abs(y - at.y - above) * 0.12 - i * 0.02 * above;
      if (score > best) {
        best = score;
        this.spot.set(x, y + Math.max(0, 6 - clear), z);
      }
    }
  }

  /** Moves the camera. False when the show is over. */
  public update(dt: number, camera: THREE.PerspectiveCamera, timeSec: number): boolean {
    const r = this.round;
    if (!r) return false;
    this.shotSec += dt;
    if (r.dead) {
      if (this.afterSec === 0 && r.kind === 'satlaunch' && r.outcome === 'hit') this.cut('meet');
      this.afterSec += dt;
      const nuclear = STRIKES[r.kind].nuclear && r.outcome === 'hit';
      if (this.afterSec > (r.outcome === 'lost' ? 3 : nuclear ? 16 : toOrbit(r.kind) ? 7 : 6)) return false;
    } else {
      const want = shotFor(r);
      if (want !== this.shot) this.cut(want);
      if (r.pos.distanceToSquared(r.prev) > 1e-3) this.way.copy(r.pos).sub(r.prev).normalize();
      this.last.copy(r.pos);
    }
    const at = r.dead && r.kind !== 'buster' ? this.last : v3.copy(r.pos);
    // Under water there is nothing to see but the surface above it.
    if (fromBelow(r.kind)) at.y = Math.max(at.y, this.ground(at.x, at.z) + 1);
    // First the submarine itself, then what left it.
    if (r.kind === 'torpedo' && this.shot === 'pad' && r.age < 3) at.set(r.from.x, this.ground(r.from.x, r.from.z) + 2, r.from.z);
    const side = v1.crossVectors(this.way, UP);
    if (side.lengthSq() < 0.02) side.set(1, 0, 0);
    side.normalize();
    const over = v2.crossVectors(side, this.way).normalize();
    const cam = camera.position;
    let fov = 46;
    const big = r.kind === 'strategic' ? 2.3 : r.kind === 'sealaunch' ? 1.4 : fliesLow(r.kind) || r.kind === 'longsam' ? 0.75 : 1;
    const drift = this.shotSec;
    if (this.shot === 'boost' || this.shot === 'apart') this.measure(r.mesh);

    if (r.dead && r.outcome === 'lost') {
      // Shot down: the camera falls back and watches the pieces.
      cam.copy(this.spot.lerp(v1.copy(at).addScaledVector(this.way, -90).addScaledVector(UP, 26), 1));
      this.look.copy(at);
    } else if (this.shot === 'pad') {
      cam.copy(this.spot);
      this.look.lerp(at, 1 - Math.exp(-16 * dt));
      fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(((r.kind === 'torpedo' ? 60 : 34) * big) / Math.max(20, cam.distanceTo(at)))), 5, 58);
      // However fast it climbs, it stays in the picture.
      const most = cam.distanceTo(at) * Math.tan(THREE.MathUtils.degToRad(fov * 0.26));
      const off = this.look.distanceTo(at);
      if (off > most) this.look.lerp(at, 1 - most / off);
      // The ground trembles.
      const shake = Math.max(0, 1 - Math.abs(r.age - 1.2) / 3.5) * 0.35;
      cam.x += Math.sin(timeSec * 61) * shake * 0.4;
      cam.y += Math.sin(timeSec * 53) * shake * 0.4;
    } else if (this.shot === 'boost') {
      // From just ahead of the nose, looking back down the flame to the shrinking ground.
      const s = Math.max(6, this.size.long);
      const mid = at.addScaledVector(this.way, this.size.ahead);
      cam.copy(mid).addScaledVector(this.way, s * 0.95).addScaledVector(side, s * (0.8 + drift * 0.04)).addScaledVector(over, s * 0.45);
      this.look.copy(mid).addScaledVector(this.way, s * 0.12);
      fov = 55;
    } else if (this.shot === 'apart') {
      const a = 0.5 + drift * 0.07;
      const s = Math.max(1, Math.max(this.size.wide, this.size.long / 2) / 4.2);
      cam.copy(at).addScaledVector(this.way, 9 * s * Math.cos(a)).addScaledVector(side, 13 * s * Math.sin(a)).addScaledVector(over, 4.5 * s);
      this.look.copy(at).addScaledVector(this.way, -3.5);
      fov = 50;
    } else if (this.shot === 'coast') {
      // Beside it, with the curve of the world behind.
      const flat = v2.copy(r.to).sub(r.from).setY(0).normalize();
      const off = new THREE.Vector3(-flat.z, 0, flat.x);
      const a = 0.35 + drift * 0.045;
      const s = 19;
      cam.copy(at).addScaledVector(flat, -s * Math.cos(a)).addScaledVector(off, s * Math.sin(a)).addScaledVector(UP, s * 0.36);
      this.look.copy(at).addScaledVector(flat, 3).addScaledVector(UP, 2.5);
      fov = 48;
    } else if (this.shot === 'run') {
      const s = r.kind === 'longsam' ? 11 : 12;
      cam.copy(at).addScaledVector(this.way, -s).addScaledVector(side, s * (0.55 * Math.sin(0.6 + drift * 0.16))).addScaledVector(UP, s * 0.3);
      this.look.copy(at).addScaledVector(this.way, 4);
      fov = 58;
    } else if (this.shot === 'wake') {
      // Low over the sea behind the line of bubbles, with the target ahead.
      cam.copy(at).addScaledVector(v2.copy(r.to).sub(r.from).setY(0).normalize(), -62).addScaledVector(side, 16 * Math.sin(0.5 + drift * 0.1)).addScaledVector(UP, 17);
      this.look.copy(at).addScaledVector(v2, 60);
      fov = 48;
    } else if (this.shot === 'bomber') {
      const c = r.carrier;
      const p = c ? c.pos : at;
      const dir = c ? c.dir : this.way;
      const off = new THREE.Vector3(-dir.z, 0, dir.x);
      const a = 0.7 + drift * 0.05;
      cam.copy(p).addScaledVector(dir, 58 * Math.cos(a)).addScaledVector(off, 58 * Math.sin(a)).addScaledVector(UP, 11);
      this.look.copy(p);
      fov = 44;
    } else if (this.shot === 'dive') {
      const s = throughSpace(r.kind) ? 20 : 13;
      cam.copy(at).addScaledVector(this.way, -s).addScaledVector(over, s * 0.3).addScaledVector(side, s * 0.16);
      this.look.copy(at).addScaledVector(this.way, s * 0.5);
      fov = 54;
    } else if (this.shot === 'meet') {
      cam.copy(this.spot).addScaledVector(v1.set(-0.4, 0.05, 0.35), drift);
      this.look.copy(r.to).add(v1.set(0, -1.5, 0));
      fov = 46;
    } else {
      cam.copy(this.spot);
      const nuclear = STRIKES[r.kind].nuclear;
      // First the sky it comes from, then the place it hits.
      const aim = v1.copy(r.to);
      if (!r.dead) aim.lerp(at, 0.35);
      else if (nuclear) aim.y += STRIKES[r.kind].blastM * 0.42 * Math.min(1, this.afterSec / 7);
      else aim.y += r.kind === 'torpedo' ? 45 : 25;
      this.look.lerp(aim, 1 - Math.exp(-4 * dt));
      fov = nuclear ? 56 : 46;
    }
    // Never under the ground.
    if (cam.y < 60000) cam.y = Math.max(cam.y, this.ground(cam.x, cam.z) + (this.shot === 'run' || this.shot === 'boost' ? 34 : 2.2));
    camera.up.copy(UP);
    if (Math.abs(v1.copy(this.look).sub(cam).normalize().y) > 0.985) camera.up.copy(side.lengthSq() ? side : new THREE.Vector3(1, 0, 0));
    camera.lookAt(this.look);
    camera.up.copy(UP);
    // The panel at the bottom covers part of the picture, so its middle sits a little higher.
    camera.rotateX(-THREE.MathUtils.degToRad(fov * 0.08));
    camera.fov = fov;
    camera.updateProjectionMatrix();
    this.eye.copy(cam);
    return true;
  }
}
