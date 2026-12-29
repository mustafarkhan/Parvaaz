import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT, PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { CameraMode, FlightState, MunitionEntity, VectorEntity } from '../types/sim';

type ViewMode = Exclude<CameraMode, 'missile' | 'hangar' | 'strike'>;
const VIEWS: ViewMode[] = ['chase', 'wing', 'cockpit', 'hood', 'flyby'];
const CHASE_FOV = 50;
/** Flown by hand the view leans with the jet, flown with the mouse the horizon stays nearly level and the jet banks in front of it. */
const KEY_BANK = 0.7;
const MOUSE_BANK = 0.22;

/** Fighters fill close to half the width of the picture, and the biggest bombers a little more. */
export function chaseDistance(spec: PlayableAircraftSpec): number {
  const span = spec.wingspanHalfM * 2;
  return Math.max(spec.chaseDistanceM * 1.08, span * 1.5 * (1 - 0.28 * THREE.MathUtils.smoothstep(span, 16, 52)));
}

export class FlightCameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'chase';
  private prevNonMissileMode: ViewMode = 'chase';

  /** Where the camera hangs, measured from the jet, so speed can never leave it behind. */
  private readonly offset = new THREE.Vector3();
  /** Set with the mouse wheel: below 1 is closer. */
  public zoom = 1;
  private flyby: THREE.Vector3 | null = null;
  private smoothedQuat = new THREE.Quaternion();
  /** Runs between the jet and the view, so the view speeds up and slows down instead of jerking after it. */
  private leadQuat = new THREE.Quaternion();
  /** How much of the jet's bank the view takes on. */
  private bankShare = KEY_BANK;
  private initialized = false;
  private lossView: { pos: THREE.Vector3; vel: THREE.Vector3 } | null = null;
  private gHeadOffset = new THREE.Vector3();
  private lagAngles = new THREE.Vector2();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.055, 120000);
  }

  public cycleMode(): CameraMode {
    this.mode = VIEWS[(VIEWS.indexOf(this.mode as ViewMode) + 1) % VIEWS.length];
    this.prevNonMissileMode = this.mode as ViewMode;
    this.initialized = false;
    return this.mode;
  }

  public toggleMissileCam(): CameraMode {
    if (this.mode === 'missile') {
      this.mode = this.prevNonMissileMode;
    } else {
      if (this.mode !== 'hangar' && this.mode !== 'strike') this.prevNonMissileMode = this.mode;
      this.mode = 'missile';
    }
    this.initialized = false;
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode !== 'missile' && mode !== 'hangar' && mode !== 'strike') this.prevNonMissileMode = mode;
    this.initialized = false;
  }

  /** Back to the view the pilot had before looking at a missile or a strike. */
  public resumeView(): void {
    this.setMode(this.prevNonMissileMode);
  }

  public zoomBy(steps: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom * (steps > 0 ? 1.1 : 1 / 1.1), 0.6, 3.2);
  }

  /** Ground or water height, to keep a waiting camera above it. */
  public groundAt?: (x: number, z: number) => number;

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Watches a lost jet fall, from a point that slows down behind it, and stays well back from the impact. */
  public watchLoss(dt: number, state: FlightState, ground: (x: number, z: number) => number, timeSec: number): void {
    if (!this.lossView) {
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(state.quaternion).setY(0).normalize();
      this.lossView = {
        pos: this.camera.position.clone().addScaledVector(side, 14).add(new THREE.Vector3(0, 8, 0)),
        vel: state.velocity.clone().multiplyScalar(0.94),
      };
    }
    const v = this.lossView;
    if (state.crashed) {
      const back = v.pos.clone().sub(state.position).setY(0);
      if (back.lengthSq() < 1) back.set(0, 0, 1);
      const spot = state.position.clone().addScaledVector(back.normalize(), 230).add(new THREE.Vector3(0, 85, 0));
      v.pos.lerp(spot, 1 - Math.exp(-2.4 * dt));
      v.vel.set(0, 0, 0);
    } else {
      v.vel.multiplyScalar(Math.exp(-0.12 * dt));
      v.pos.addScaledVector(v.vel, dt);
    }
    v.pos.y = Math.max(v.pos.y, ground(v.pos.x, v.pos.z) + 14);
    this.camera.position.copy(v.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(state.position);
    const far = this.camera.position.distanceTo(state.position);
    const fov = THREE.MathUtils.clamp(5200 / Math.max(90, far), 18, 58) + Math.sin(timeSec * 40) * 0.05;
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, 3 * dt);
    this.camera.updateProjectionMatrix();
    this.initialized = false;
  }

  /** Where an outside view wants to look: along the nose, or part of the way to the mouse aim point. */
  private outsideView(dt: number, state: FlightState, aim: THREE.Vector3 | null, rate: number): void {
    const jetUp = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quaternion);
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
    if (aim) {
      const to = new THREE.Quaternion().setFromUnitVectors(look, aim);
      // Far enough round to see where the turn goes, and still behind the jet.
      const off = look.angleTo(aim);
      if (off > 1e-4) look.applyQuaternion(new THREE.Quaternion().slerp(to, (0.46 * Math.tanh(off / 0.66)) / off));
    }
    this.bankShare += ((aim ? MOUSE_BANK : KEY_BANK) - this.bankShare) * (1 - Math.exp(-2.5 * dt));
    // Straight up or down there is no horizon to keep level, and the jet alone says which way is up.
    const flat = (v: THREE.Vector3): THREE.Vector3 => v.addScaledVector(look, -v.dot(look));
    const up = flat(new THREE.Vector3(0, 1, 0)).multiplyScalar(1 - this.bankShare).addScaledVector(flat(jetUp), this.bankShare);
    if (up.lengthSq() < 1e-4) up.copy(jetUp);
    const right = new THREE.Vector3().crossVectors(look, up).normalize();
    up.crossVectors(right, look);
    const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, look.clone().negate()));
    if (!this.initialized) {
      this.leadQuat.copy(want);
      this.smoothedQuat.copy(want);
    } else {
      this.leadQuat.slerp(want, 1 - Math.exp(-rate * dt));
      this.smoothedQuat.slerp(this.leadQuat, 1 - Math.exp(-rate * dt));
    }
  }

  public endLossView(): void {
    this.lossView = null;
  }

  public update(
    dt: number,
    state: FlightState,
    freeLookYaw: number,
    freeLookPitch: number,
    timeSec: number,
    activeMissile: MunitionEntity | null = null,
    lockedTarget: VectorEntity | null = null,
    spec: PlayableAircraftSpec = PLAYABLE_AIRCRAFT.f22,
    inHangarBriefing = false,
    /** The mouse aim direction while the mouse flies the jet. */
    aim: THREE.Vector3 | null = null
  ): void {
    // Ace Combat 7 Style 3D Interactive Hangar / High-Altitude Orbit Showcase Camera!
    if (inHangarBriefing) {
      const orbitAngle = timeSec * 0.28 + 0.65;
      // Far enough back that the whole aircraft fits between the two side panels.
      const radius = Math.max(spec.chaseDistanceM * 1.55, spec.wingspanHalfM * 3.6);
      const localOrbit = new THREE.Vector3(
        Math.sin(orbitAngle) * radius,
        radius * (0.24 + Math.sin(timeSec * 0.45) * 0.06),
        Math.cos(orbitAngle) * radius
      ).applyQuaternion(state.quaternion);

      this.camera.position.copy(state.position).add(localOrbit);
      // Aimed below the jet, so it stands in the free space above the briefing board.
      this.camera.lookAt(state.position.clone().add(new THREE.Vector3(0, -radius * 0.2, 0)));
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.initialized = false;
      return;
    }

    if (!this.initialized) this.bankShare = aim ? MOUSE_BANK : KEY_BANK;
    const freeLookQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(freeLookPitch, freeLookYaw, 0, 'YXZ')
    );

    if (this.mode === 'missile') {
      if (activeMissile && activeMissile.alive) {
        const mDir = activeMissile.velocity.clone().normalize();
        const camOffset = mDir.clone().multiplyScalar(-11.5).add(new THREE.Vector3(1.6, 2.2, 0));
        this.camera.position.copy(activeMissile.position).add(camOffset);
        this.camera.lookAt(activeMissile.position.clone().addScaledVector(mDir, 30));
        this.camera.fov = 62;
        this.camera.updateProjectionMatrix();
        return;
      } else if (lockedTarget && lockedTarget.alive) {
        const tFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(lockedTarget.quaternion);
        const camPos = lockedTarget.position
          .clone()
          .addScaledVector(tFwd, -22)
          .add(new THREE.Vector3(4, 6.5, 0));
        this.camera.position.copy(camPos);
        this.camera.lookAt(lockedTarget.position);
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
        return;
      }
    }

    const alphaDeg = Math.abs(THREE.MathUtils.radToDeg(state.alphaRad));
    const buffetAmp =
      THREE.MathUtils.clamp(Math.max((alphaDeg - 16) / 22, (state.gLoad - 6.0) / 4.0), 0, 1) * 0.028;
    const shakeX = Math.sin(timeSec * 59.3) * buffetAmp;
    const shakeY = Math.cos(timeSec * 71.7) * buffetAmp;

    if (this.mode === 'chase' || this.mode === 'missile' || this.mode === 'strike') {
      const targetLagX = THREE.MathUtils.clamp(state.angularVelocity.z * 0.12, -0.3, 0.3);
      const targetLagY = THREE.MathUtils.clamp(state.angularVelocity.x * 0.65, -0.65, 0.85);
      this.lagAngles.x += (targetLagX - this.lagAngles.x) * Math.min(1, 7 * dt);
      this.lagAngles.y += (targetLagY - this.lagAngles.y) * Math.min(1, 7 * dt);

      // A push into the seat: the jet pulls away a little under afterburner and closes up under the brakes.
      const surge = state.afterburner * 0.07 + THREE.MathUtils.clamp(state.mach - 0.85, 0, 1.2) * 0.05;
      const back = chaseDistance(spec) * this.zoom;
      const want = new THREE.Vector3(
        (-state.gLateral * 0.026 + this.lagAngles.x * 0.09) * back + shakeX,
        (0.165 - this.lagAngles.y * 0.08) * back + shakeY,
        back * (1 + surge)
      );
      // The view turns a moment after the jet, so a hard roll or pull shows its back and wings.
      this.outsideView(dt, state, aim, 13);
      if (!this.initialized) this.offset.copy(want);
      else this.offset.lerp(want, 1 - Math.exp(-5 * dt));
      this.initialized = true;
      this.camera.position.copy(this.offset).applyQuaternion(freeLookQuat).applyQuaternion(this.smoothedQuat).add(state.position);
      const heroTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-4.2));
      this.camera.quaternion.copy(this.smoothedQuat).multiply(freeLookQuat).multiply(heroTilt);

      const targetFov = CHASE_FOV + state.afterburner * 4 + THREE.MathUtils.clamp((state.mach - 0.75) * 4, 0, 5);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 6 * dt);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'wing') {
      // Low and close off the left wing, looking past the jet to where it is going.
      const back = chaseDistance(spec) * this.zoom;
      this.outsideView(dt, state, aim, 11);
      this.initialized = true;
      const at = new THREE.Vector3(-0.66 * back + shakeX, 0.17 * back + shakeY, 0.74 * back).applyQuaternion(freeLookQuat).applyQuaternion(this.smoothedQuat).add(state.position);
      const past = new THREE.Vector3(-0.09 * back, 0.02 * back, -0.3 * back).applyQuaternion(freeLookQuat).applyQuaternion(this.smoothedQuat).add(state.position);
      this.camera.position.copy(at);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.smoothedQuat);
      this.camera.lookAt(past);
      this.camera.up.set(0, 1, 0);
      this.camera.fov += (46 + state.afterburner * 3 - this.camera.fov) * Math.min(1, 6 * dt);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'flyby') {
      // Waits in the air ahead, turns as the jet thunders past, then moves on to the next spot.
      const speed = state.velocity.length();
      const way = this.flyby ? state.position.clone().sub(this.flyby) : null;
      if (!way || (way.dot(state.velocity) > 0 && way.length() > Math.max(260, speed * 1.7)) || way.length() > 3200) {
        const dir = speed > 5 ? state.velocity.clone().divideScalar(speed) : new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
        const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        const near = chaseDistance(spec) * (0.9 + Math.random() * 0.8) * this.zoom;
        this.flyby = state.position.clone().addScaledVector(dir, Math.max(70, speed * 1.1)).addScaledVector(side, near).add(new THREE.Vector3(0, near * (Math.random() * 0.9 - 0.45), 0));
        if (this.groundAt) this.flyby.y = Math.max(this.flyby.y, this.groundAt(this.flyby.x, this.flyby.z) + 3);
      }
      this.camera.position.copy(this.flyby!);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(state.position);
      const far = this.camera.position.distanceTo(state.position);
      this.camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan((chaseDistance(spec) * 0.62) / Math.max(12, far))), 13, 62);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'cockpit') {
      const targetHead = new THREE.Vector3(
        -state.gLateral * 0.03 + shakeX * 0.25,
        -THREE.MathUtils.clamp((state.gLoad - 1) * 0.014, -0.04, 0.08) + shakeY * 0.25,
        THREE.MathUtils.clamp((state.afterburner - 0.2) * 0.03, -0.02, 0.04)
      );
      this.gHeadOffset.lerp(targetHead, Math.min(1, 12 * dt));

      const eyeLocal = new THREE.Vector3(...spec.cockpitEye).add(this.gHeadOffset);
      this.camera.position.copy(state.position).add(eyeLocal.applyQuaternion(state.quaternion));
      this.camera.quaternion.copy(state.quaternion).multiply(freeLookQuat);

      const targetFov = 74 + state.afterburner * 2.8;
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 8 * dt);
      this.camera.updateProjectionMatrix();
    } else {
      const noseLocal = new THREE.Vector3(shakeX * 0.2, 0.55 + shakeY * 0.2, -10.2);
      this.camera.position.copy(state.position).add(noseLocal.applyQuaternion(state.quaternion));
      this.camera.quaternion.copy(state.quaternion).multiply(freeLookQuat);

      this.camera.fov += (64 - this.camera.fov) * Math.min(1, 10 * dt);
      this.camera.updateProjectionMatrix();
    }
  }
}
