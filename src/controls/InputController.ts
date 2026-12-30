import * as THREE from 'three';
import { ControlInputs, MouseControlMode } from '../types/sim';

/** Small movements are finer than large ones, so a tap on a key is a nudge. */
export const shape = (v: number): number => v * (0.35 + 0.65 * Math.abs(v));

export const ease = (now: number, want: number, dt: number): number => {
  const rate = (Math.abs(want) < Math.abs(now) || want * now < 0 ? 6.5 : 3.2) * dt;
  return now + THREE.MathUtils.clamp(want - now, -rate, rate);
};

export class InputController {
  public mouseMode: MouseControlMode = 'director';
  public isPointerLocked = false;
  public isModalOpen = true;

  public aimYawRad = 0;
  public aimPitchRad = 0.03;

  /** The keys or a gamepad fly until the mouse is moved on purpose, so letting go of a turn keeps the bank. */
  private handFlown = false;
  private mouseTravel = 0;
  private keyPitch = 0;
  private keyRoll = 0;
  private keyYaw = 0;
  private padDown = new Set<number>();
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
  /** Next attack of the cyber cell, and start it or throw an intruder out. */
  public onCyberChoose?: () => void;
  public onCyberAct?: () => void;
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
    this.handFlown = false;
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
          'Minus',
          'Equal',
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
        case 'Minus':
          this.onCyberChoose?.();
          break;
        case 'Equal':
          this.onCyberAct?.();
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
        this.mouseTravel += Math.hypot(e.movementX, e.movementY);
        if (this.handFlown && this.mouseTravel < 14) return;
        this.handFlown = false;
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

  public poll(dt: number, aircraftForward: THREE.Vector3, stickAim: THREE.Vector3 | null = null): ControlInputs {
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

    // A key is all or nothing, so the stick behind it moves at a hand's pace: quickly in, faster back to the middle.
    pitch = shape((this.keyPitch = ease(this.keyPitch, pitch, dt)));
    roll = shape((this.keyRoll = ease(this.keyRoll, roll, dt)));
    yaw = shape((this.keyYaw = ease(this.keyYaw, yaw, dt)));

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      // Fine near the middle, full at the edge.
      const deadzone = (v: number) => {
        const u = Math.abs(v) < 0.11 ? 0 : (v - Math.sign(v) * 0.11) / 0.89;
        return u * (0.45 + 0.55 * u * u);
      };
      const gx = deadzone(pad.axes[0] ?? 0);
      const gy = deadzone(pad.axes[1] ?? 0);
      const grx = deadzone(pad.axes[2] ?? 0);
      if (Math.abs(gx) > 0) roll = THREE.MathUtils.clamp(roll + gx, -1, 1);
      if (Math.abs(gy) > 0) pitch = THREE.MathUtils.clamp(pitch + gy, -1, 1);
      if (Math.abs(grx) > 0 && pad.axes.length >= 4) yaw = THREE.MathUtils.clamp(yaw + grx, -1, 1);

      if (pad.buttons[7]?.pressed) throttleDelta = Math.max(throttleDelta, pad.buttons[7].value);
      if (pad.buttons[6]?.pressed) throttleDelta = Math.min(throttleDelta, -pad.buttons[6].value);
      if (pad.buttons[0]?.pressed) fireGun = true;
      // Buttons that act once per press: B fires, X drops flares, Y next target, the cross picks weapons.
      const once = (i: number, act: () => void) => {
        const down = Boolean(pad.buttons[i]?.pressed);
        if (down && !this.padDown.has(i)) act();
        if (down) this.padDown.add(i);
        else this.padDown.delete(i);
      };
      once(1, () => (this.launchQueued = true));
      once(2, () => (this.flareQueued = true));
      once(3, () => (this.cycleTargetQueued = true));
      once(12, () => this.onSelectWeapon?.(1));
      once(15, () => this.onSelectWeapon?.(2));
      once(13, () => this.onSelectWeapon?.(3));
      once(14, () => this.onSelectWeapon?.(4));
      if (pad.buttons[4]?.pressed) yaw = -1;
      if (pad.buttons[5]?.pressed) yaw = 1;
      break;
    }

    if (Math.abs(pitch) > 0.02 || Math.abs(roll) > 0.02 || Math.abs(yaw) > 0.02) {
      this.handFlown = true;
      this.mouseTravel = 0;
    } else this.mouseTravel *= Math.exp(-3 * dt);
    if (this.handFlown) {
      // Whoever takes the stick also takes the aim point along, or the jet would swing back afterwards.
      const at = stickAim ?? aircraftForward;
      this.aimYawRad = Math.atan2(-at.x, -at.z);
      this.aimPitchRad = Math.asin(THREE.MathUtils.clamp(at.y, -0.95, 0.95));
    } else if (Math.abs(aircraftForward.y) < 0.8) {
      // The aim point stays where the pilot can see it, and never goes so far round that the turn flips over.
      const nose = Math.atan2(-aircraftForward.x, -aircraftForward.z);
      const off = Math.atan2(Math.sin(this.aimYawRad - nose), Math.cos(this.aimYawRad - nose));
      this.aimYawRad = nose + THREE.MathUtils.clamp(off, -2, 2);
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
      mouseActive: this.isPointerLocked && this.mouseMode === 'director' && !this.handFlown,
      assisted: this.mouseMode !== 'stick',
      stickAim,
      freeLookYaw: this.freeLookYaw,
      freeLookPitch: this.freeLookPitch,
    };
  }

  private cycleTargetPressedReset(): void {
    this.cycleTargetQueued = false;
  }
}
