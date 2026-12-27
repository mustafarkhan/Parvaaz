import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT, PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { CameraMode, FlightState, MunitionEntity, VectorEntity } from '../types/sim';

export class FlightCameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'chase';
  private prevNonMissileMode: 'chase' | 'cockpit' | 'hood' = 'chase';

  private smoothedPos = new THREE.Vector3();
  private smoothedQuat = new THREE.Quaternion();
  private initialized = false;
  private gHeadOffset = new THREE.Vector3();
  private lagAngles = new THREE.Vector2();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.055, 120000);
  }

  public cycleMode(): CameraMode {
    if (this.mode === 'missile' || this.mode === 'hangar') {
      this.mode = 'chase';
    } else {
      this.mode = this.mode === 'chase' ? 'cockpit' : this.mode === 'cockpit' ? 'hood' : 'chase';
    }
    this.prevNonMissileMode = this.mode;
    this.initialized = false;
    return this.mode;
  }

  public toggleMissileCam(): CameraMode {
    if (this.mode === 'missile') {
      this.mode = this.prevNonMissileMode;
    } else {
      if (this.mode !== 'hangar') this.prevNonMissileMode = this.mode;
      this.mode = 'missile';
    }
    this.initialized = false;
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode !== 'missile' && mode !== 'hangar') this.prevNonMissileMode = mode;
    this.initialized = false;
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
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
    inHangarBriefing = false
  ): void {
    // Ace Combat 7 Style 3D Interactive Hangar / High-Altitude Orbit Showcase Camera!
    if (inHangarBriefing) {
      const orbitAngle = timeSec * 0.28 + 0.65;
      const radius = spec.chaseDistanceM * 0.92;
      const localOrbit = new THREE.Vector3(
        Math.sin(orbitAngle) * radius,
        2.6 + Math.sin(timeSec * 0.45) * 0.85,
        Math.cos(orbitAngle) * radius
      ).applyQuaternion(state.quaternion);

      this.camera.position.copy(state.position).add(localOrbit);
      // Frame aircraft slightly offset to right-center so left Hangar UI panels never cover the jet!
      const lookOffset = new THREE.Vector3(-2.4, 0.2, -0.5).applyQuaternion(state.quaternion);
      this.camera.lookAt(state.position.clone().add(lookOffset));
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.initialized = false;
      return;
    }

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
      THREE.MathUtils.clamp(Math.max((alphaDeg - 16) / 22, (state.gLoad - 6.0) / 4.0), 0, 1) * 0.028 +
      state.afterburner * 0.009;
    const shakeX = Math.sin(timeSec * 59.3) * buffetAmp;
    const shakeY = Math.cos(timeSec * 71.7) * buffetAmp;

    if (this.mode === 'chase' || this.mode === 'missile') {
      const targetLagX = THREE.MathUtils.clamp(state.angularVelocity.z * 0.45, -0.55, 0.55);
      const targetLagY = THREE.MathUtils.clamp(state.angularVelocity.x * 0.65, -0.65, 0.85);
      this.lagAngles.x += (targetLagX - this.lagAngles.x) * Math.min(1, 7 * dt);
      this.lagAngles.y += (targetLagY - this.lagAngles.y) * Math.min(1, 7 * dt);

      const distBack =
        spec.chaseDistanceM +
        state.afterburner * 2.0 +
        THREE.MathUtils.clamp(state.mach - 0.85, 0, 1.2) * 1.3;
      const localOffset = new THREE.Vector3(
        -state.gLateral * 0.42 + this.lagAngles.x * 1.5 + shakeX,
        2.95 - this.lagAngles.y * 1.35 + shakeY,
        distBack
      );

      localOffset.applyQuaternion(freeLookQuat);
      const desiredWorldPos = state.position
        .clone()
        .add(localOffset.applyQuaternion(state.quaternion));

      if (!this.initialized) {
        this.smoothedPos.copy(desiredWorldPos);
        this.smoothedQuat.copy(state.quaternion);
        this.initialized = true;
      } else {
        this.smoothedPos.lerp(desiredWorldPos, 1 - Math.exp(-16 * dt));
        this.smoothedQuat.slerp(state.quaternion, 1 - Math.exp(-11 * dt));
      }

      this.camera.position.copy(this.smoothedPos);
      const heroTilt = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0),
        THREE.MathUtils.degToRad(-4.2)
      );
      this.camera.quaternion.copy(this.smoothedQuat).multiply(freeLookQuat).multiply(heroTilt);

      const targetFov =
        56 + state.afterburner * 7.2 + THREE.MathUtils.clamp((state.mach - 0.75) * 6, 0, 8);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 6 * dt);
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
