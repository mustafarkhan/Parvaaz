import * as THREE from 'three';
import { ControlInputs, MouseControlMode } from '../types/sim';

export class InputController {
  public mouseMode: MouseControlMode = 'director';
  public isPointerLocked = false;
  public isModalOpen = true;

  public aimYawRad = 0;
  public aimPitchRad = 0.03;

  private virtualStickX = 0;
  private virtualStickY = 0;

  private freeLookYaw = 0;
  private freeLookPitch = 0;

  private keys = new Set<string>();
  private lmbDown = false;
  private rmbQueued = false;
  private launchQueued = false;
  private flareQueued = false;
  private cycleTargetQueued = false;

  // Action callbacks for UI/Engine toggles
  public onToggleCamera?: () => void;
  public onToggleMissileCam?: () => void;
  public onToggleRadarZoom?: () => void;
  public onToggleBattlespaceMap?: () => void;
  public onToggleNightVision?: () => void;
  public onCycleEwMode?: () => void;
  public onCycleRadarMode?: () => void;
  public onLaunchDecoy?: () => void;
  public onDropSonobuoy?: () => void;
  public onDropTorpedo?: () => void;
  public onCounterspace?: () => void;
  public onCycleStrike?: () => void;
  public onCycleStrikeTarget?: () => void;
  public onLaunchStrike?: () => void;
  public onFastForward?: () => void;
  /** While the theatre map is up the mouse belongs to it. */
  public isMapOpen = false;
  public onMapClick?: (x: number, y: number) => void;
  public onToggleStrikeCam?: () => void;
  public onToggleNetwork?: () => void;
  public onCameraWheel?: (steps: number) => void;
  public onMapWheel?: (steps: number) => void;
  public onCycleMfd?: (tile: 0 | 1 | 2) => void;
  public onAwacsCommand?: (cmd?: 'bogey_dope' | 'wingman_engage' | 'ew_sead_fix' | 'sitrep') => void;
  public onToggleFcc?: () => void;
  public onToggleMap?: () => void;
  public onToggleAudio?: () => void;
  public onToggleHelp?: () => void;
  public onSelectWeapon?: (slot: 1 | 2 | 3 | 4) => void;
  public onResetSortie?: () => void;
  public onUserGestureAudio?: () => void;

  private readonly canvas: HTMLCanvasElement;
  private readonly _aimDir = new THREE.Vector3(0, 0, -1);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  public syncAimToHeading(headingDeg: number, pitchDeg = 2): void {
    this.aimYawRad = THREE.MathUtils.degToRad(-headingDeg);
    this.aimPitchRad = THREE.MathUtils.degToRad(pitchDeg);
    this.virtualStickX = 0;
    this.virtualStickY = 0;
  }

  public requestFlightLock(): void {
    this.onUserGestureAudio?.();
    if (!this.isModalOpen && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
    }
  }

  public releaseFlightLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (
        e.repeat &&
        [
          'KeyC',
          'KeyK',
          'KeyZ',
          'KeyV',
          'KeyM',
          'KeyN',
          'KeyU',
          'KeyH',
          'KeyY',
          'KeyT',
          'Tab',
          'KeyF',
          'KeyX',
          'KeyI',
          'KeyO',
          'KeyP',
          'BracketLeft',
          'BracketRight',
          'Backslash',
          'Digit8',
          'Digit9',
          'Digit0',
          'Period',
          'KeyL',
        ].includes(e.code)
      ) {
        return;
      }
      this.onUserGestureAudio?.();
      this.keys.add(e.code);

      if (e.code === 'KeyM') {
        e.preventDefault();
        this.onToggleMap?.();
        return;
      }
      if (this.isModalOpen) return;

      // Alt + 1..4 direct AWACS radio tasking shortcuts!
      if (e.altKey) {
        if (e.code === 'Digit1') {
          this.onAwacsCommand?.('bogey_dope');
          return;
        }
        if (e.code === 'Digit2') {
          this.onAwacsCommand?.('wingman_engage');
          return;
        }
        if (e.code === 'Digit3') {
          this.onAwacsCommand?.('ew_sead_fix');
          return;
        }
        if (e.code === 'Digit4') {
          this.onAwacsCommand?.('sitrep');
          return;
        }
      }

      switch (e.code) {
        case 'KeyC':
          this.onToggleCamera?.();
          break;
        case 'KeyB':
          if (this.isMapOpen) this.onToggleNetwork?.();
          break;
        case 'KeyL':
          this.onToggleStrikeCam?.();
          break;
        case 'KeyK':
          this.onToggleMissileCam?.();
          break;
        case 'KeyZ':
          this.onToggleRadarZoom?.();
          break;
        case 'KeyN':
          this.onToggleBattlespaceMap?.();
          break;
        case 'KeyY':
          // [Y] (or [J]) cycles Electronic Warfare Suite (since Q/E are rudder yaw!)
          this.onCycleEwMode?.();
          break;
        case 'KeyJ':
          this.onCycleEwMode?.();
          break;
        case 'KeyI':
          this.onCycleRadarMode?.();
          break;
        case 'KeyO':
          this.onLaunchDecoy?.();
          break;
        case 'KeyP':
          this.onCounterspace?.();
          break;
        case 'BracketLeft':
          this.onCycleMfd?.(0);
          break;
        case 'BracketRight':
          this.onCycleMfd?.(1);
          break;
        case 'Backslash':
          this.onCycleMfd?.(2);
          break;
        case 'KeyT':
          this.onAwacsCommand?.();
          break;
        case 'KeyV':
          this.onToggleFcc?.();
          break;
        case 'KeyU':
          this.onToggleAudio?.();
          break;
        case 'KeyH':
          this.onToggleHelp?.();
          break;
        case 'Digit1':
          this.onSelectWeapon?.(1);
          break;
        case 'Digit2':
          this.onSelectWeapon?.(2);
          break;
        case 'Digit3':
          this.onSelectWeapon?.(3);
          break;
        case 'Digit4':
          this.onSelectWeapon?.(4);
          break;
        case 'Digit5':
          this.onToggleNightVision?.();
          break;
        case 'Digit6':
          this.onDropSonobuoy?.();
          break;
        case 'Digit7':
          this.onDropTorpedo?.();
          break;
        case 'Digit8':
          this.onCycleStrike?.();
          break;
        case 'Digit9':
          this.onCycleStrikeTarget?.();
          break;
        case 'Digit0':
          this.onLaunchStrike?.();
          break;
        case 'Period':
          this.onFastForward?.();
          break;
        case 'Tab':
          e.preventDefault();
          this.cycleTargetQueued = true;
          break;
        case 'KeyF':
        case 'Enter':
          this.launchQueued = true;
          break;
        case 'KeyX':
          this.flareQueued = true;
          break;
        case 'KeyR':
          this.onResetSortie?.();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.lmbDown = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      const hint = document.getElementById('flight-hint');
      if (hint) {
        hint.classList.toggle('hidden', this.isPointerLocked || this.isModalOpen || this.isMapOpen);
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.onUserGestureAudio?.();
      if (this.isModalOpen) return;
      if (this.isMapOpen) {
        if (e.button === 0) this.onMapClick?.(e.clientX, e.clientY);
        return;
      }

      if (!this.isPointerLocked && this.mouseMode !== 'off') {
        this.canvas.requestPointerLock?.();
        return;
      }

      if (e.button === 0) {
        this.lmbDown = true;
      } else if (e.button === 2) {
        this.rmbQueued = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmbDown = false;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.isModalOpen || !e.deltaY) return;
        e.preventDefault();
        if (this.isMapOpen) this.onMapWheel?.(Math.sign(e.deltaY));
        else this.onCameraWheel?.(Math.sign(e.deltaY));
      },
      { passive: false }
    );

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked || this.isModalOpen) return;

      const sens = 0.0018;
      if (this.keys.has('AltLeft') || this.keys.has('AltRight')) {
        this.freeLookYaw = THREE.MathUtils.clamp(this.freeLookYaw - e.movementX * 0.0028, -2.2, 2.2);
        this.freeLookPitch = THREE.MathUtils.clamp(this.freeLookPitch - e.movementY * 0.0028, -1.1, 1.2);
        return;
      }

      if (this.mouseMode === 'director') {
        this.aimYawRad -= e.movementX * sens;
        this.aimPitchRad = THREE.MathUtils.clamp(
          this.aimPitchRad - e.movementY * sens,
          -Math.PI * 0.48,
          Math.PI * 0.48
        );
      } else if (this.mouseMode === 'stick') {
        this.virtualStickX = THREE.MathUtils.clamp(this.virtualStickX + e.movementX * 0.0032, -1, 1);
        this.virtualStickY = THREE.MathUtils.clamp(this.virtualStickY + e.movementY * 0.0032, -1, 1);
      }
    });
  }

  public poll(dt: number, aircraftForward: THREE.Vector3): ControlInputs {
    if (!this.keys.has('AltLeft') && !this.keys.has('AltRight')) {
      this.freeLookYaw *= Math.exp(-8 * dt);
      this.freeLookPitch *= Math.exp(-8 * dt);
    }

    let pitch = 0;
    let roll = 0;
    let yaw = 0;
    let throttleDelta = 0;
    let throttleDirect: number | null = null;
    let airbrake = this.keys.has('KeyB') && !this.isMapOpen;
    let fireGun = this.lmbDown || this.keys.has('Space');

    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) roll += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) roll -= 1;
    if (this.keys.has('KeyE')) yaw += 1;
    if (this.keys.has('KeyQ')) yaw -= 1;

    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) throttleDelta += 1;
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) throttleDelta -= 1;

    if (this.isPointerLocked && this.mouseMode === 'stick' && pitch === 0 && roll === 0) {
      roll = this.virtualStickX;
      pitch = this.virtualStickY;
      this.virtualStickX *= Math.exp(-0.4 * dt);
      this.virtualStickY *= Math.exp(-0.4 * dt);
    }

    if (Math.abs(pitch) > 0.1 || Math.abs(roll) > 0.1) {
      this.aimYawRad = Math.atan2(-aircraftForward.x, -aircraftForward.z);
      this.aimPitchRad = Math.asin(THREE.MathUtils.clamp(aircraftForward.y, -0.95, 0.95));
    }

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const deadzone = (v: number) => (Math.abs(v) < 0.11 ? 0 : (v - Math.sign(v) * 0.11) / 0.89);
      const gx = deadzone(pad.axes[0] ?? 0);
      const gy = deadzone(pad.axes[1] ?? 0);
      const grx = deadzone(pad.axes[2] ?? 0);
      if (Math.abs(gx) > 0) roll = THREE.MathUtils.clamp(roll + gx, -1, 1);
      if (Math.abs(gy) > 0) pitch = THREE.MathUtils.clamp(pitch + gy, -1, 1);
      if (Math.abs(grx) > 0 && pad.axes.length >= 4) yaw = THREE.MathUtils.clamp(yaw + grx, -1, 1);

      if (pad.buttons[7]?.pressed) throttleDelta = Math.max(throttleDelta, pad.buttons[7].value);
      if (pad.buttons[6]?.pressed) throttleDelta = Math.min(throttleDelta, -pad.buttons[6].value);
      if (pad.buttons[0]?.pressed) fireGun = true;
      if (pad.buttons[1]?.pressed && !this.launchQueued) this.launchQueued = true;
      break;
    }

    const cosP = Math.cos(this.aimPitchRad);
    this._aimDir
      .set(-Math.sin(this.aimYawRad) * cosP, Math.sin(this.aimPitchRad), -Math.cos(this.aimYawRad) * cosP)
      .normalize();

    const launchMissilePressed = this.launchQueued || this.rmbQueued;
    const deployCountermeasurePressed = this.flareQueued;
    const cycleTargetPressed = this.cycleTargetQueued;

    this.launchQueued = false;
    this.rmbQueued = false;
    this.flareQueued = false;
    this.cycleTargetPressedReset();

    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      throttleDirect,
      airbrake,
      fireGun,
      launchMissilePressed,
      deployCountermeasurePressed,
      cycleTargetPressed,
      mouseAimWorldDir: this._aimDir,
      mouseActive: this.isPointerLocked && this.mouseMode === 'director',
      freeLookYaw: this.freeLookYaw,
      freeLookPitch: this.freeLookPitch,
    };
  }

  private cycleTargetPressedReset(): void {
    this.cycleTargetQueued = false;
  }
}
