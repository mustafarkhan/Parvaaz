import * as THREE from 'three';
import { ControlInputs, FlightState } from '../types/sim';
import { Runway } from '../world/Runway';

const G = 9.80665;
const CAT_LENGTH_M = 95;
const CAT_ACCEL = 37;
/** The hook hangs this far behind the middle of the jet. */
const HOOK_AFT_M = 7;

export interface TouchdownReport {
  runway: Runway;
  sinkMps: number;
}

/** Wheels on a runway or a deck: rolling, braking, steering, catapult shots and arrestor wires. */
export class GroundRoll {
  public runways: Runway[] = [];
  /** Height of the jet's middle above the ground when it stands on its wheels. */
  public gearM = 2.6;
  /** Brakes or holdback on, until the engines are at power. */
  public held = false;
  public current: Runway | null = null;
  /** Height of the runway or deck right below, or null. */
  public surfaceY: number | null = null;
  public onTouchdown?: (r: TouchdownReport) => void;
  public onTrap?: (wire: number) => void;
  public onBolter?: () => void;
  public onCatapult?: () => void;

  private shot: { dir: THREE.Vector3; done: number; speed: number } | null = null;
  private trapDecel = 0;
  private lastHook: number | null = null;
  private bolted = false;
  /** Down from a flight, not rolling for take-off: only then is the hook out. */
  private landed = false;
  /** Nose angle above the ground on the take-off run. */
  private nose = 0;
  /** Seconds of climb-out help left after lifting off. */
  private climbOutSec = 0;
  private readonly euler = new THREE.Euler();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  public reset(): void {
    this.held = false;
    this.nose = 0;
    this.landed = false;
    this.climbOutSec = 0;
    this.current = null;
    this.shot = null;
    this.trapDecel = 0;
    this.lastHook = null;
    this.bolted = false;
  }

  public get launching(): boolean {
    return this.shot !== null;
  }

  public get trapped(): boolean {
    return this.trapDecel > 0;
  }

  /** Stands the jet at a runway's launch point with the brakes on. */
  public park(s: FlightState, runway: Runway): void {
    const { x, z, headingDeg } = runway.spec.launch;
    this.reset();
    this.held = true;
    this.current = runway;
    s.position.copy(runway.worldPoint(x, z));
    s.position.y += this.gearM;
    s.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(-headingDeg));
    s.velocity.set(0, 0, 0);
    s.angularVelocity.set(0, 0, 0);
    s.onGround = true;
    s.gearDown = true;
    s.throttle = 0;
    s.engineRpm = 0.62;
    s.afterburner = 0;
    s.speedTas = 0;
    s.speedIas = 0;
    s.altitudeAglM = this.gearM;
    s.altitudeM = s.position.y;
    s.headingDeg = headingDeg;
    s.pitchDeg = 0;
    s.rollDeg = 0;
    s.alphaRad = 0;
    s.gLoad = 1;
  }

  /** Keeps a parked jet on its wheels when its model, and so its height, changes. */
  public settle(s: FlightState): void {
    if (this.held && this.current) s.position.y = this.current.worldPoint(this.current.spec.launch.x, this.current.spec.launch.z).y + this.gearM;
  }

  /**
   * Runs after the jet has moved. Returns why it was wrecked, or null.
   * `groundY` is lifted to the runway so that height above ground reads from the deck.
   */
  public step(dt: number, s: FlightState, inputs: ControlInputs, forgiving: boolean): string | null {
    if (!s.onGround) this.climbOut(dt, s, inputs);
    let runway: Runway | null = null;
    let at: ReturnType<Runway['surface']> = null;
    for (const r of this.runways) {
      if (s.position.distanceToSquared(r.spec.origin) > 1600 * 1600) continue;
      if (r.hits(s.position)) return r.spec.kind === 'carrier' ? "HIT THE CARRIER'S ISLAND" : 'HIT A BUILDING';
      const found = r.surface(s.position.x, s.position.z);
      if (found) {
        runway = r;
        at = found;
      }
    }
    this.surfaceY = at?.y ?? null;
    if (!runway || !at) {
      if (s.onGround) this.liftOff(s);
      s.onGround = false;
      this.current = null;
      this.lastHook = null;
      this.shot = null;
      return null;
    }

    const rest = at.y + this.gearM;
    if (!s.onGround && s.position.y < at.y - 3.5) return runway.spec.kind === 'carrier' ? 'FLEW INTO THE CARRIER' : 'FLEW INTO THE GROUND';

    this.fwd.set(0, 0, -1).applyQuaternion(s.quaternion).setY(0).normalize();
    this.right.set(-this.fwd.z, 0, this.fwd.x);
    // The slope is measured towards the bow, so rolling the other way goes downhill.
    const slope = -at.slope * this.fwd.z;
    const climb = s.velocity.dot(this.fwd) * slope;
    // Vertical speed is reset on every step on the ground, so any gain means that lift beats weight.
    const lift = !s.onGround ? 0 : s.throttle > 0.5 && this.trapDecel === 0 ? 0.5 * dt : 0.4;
    if (s.position.y > rest + 0.04 || (!this.held && s.position.y >= rest - 0.3 && s.velocity.y > climb + lift)) {
      if (s.onGround) this.liftOff(s);
      s.onGround = false;
      return null;
    }

    if (!s.onGround) {
      const sink = climb - s.velocity.y;
      if (!s.gearDown && forgiving) {
        s.position.y = rest;
        s.velocity.y = Math.abs(s.velocity.y) * 0.25 + 12;
        return null;
      }
      if (!s.gearDown) return 'LANDED WITH THE WHEELS UP';
      if (sink > (forgiving ? 13 : runway.spec.kind === 'carrier' ? 8.5 : 6)) return 'HIT THE DECK TOO HARD';
      if (Math.abs(s.rollDeg) > (forgiving ? 40 : 18)) return 'A WING HIT THE GROUND';
      if (s.pitchDeg < (forgiving ? -14 : -5)) return 'LANDED ON THE NOSE';
      s.onGround = true;
      if (this.climbOutSec <= 0) {
        this.nose = 0;
        this.landed = true;
      }
      this.bolted = false;
      this.onTouchdown?.({ runway, sinkMps: sink });
    }
    this.current = runway;
    s.position.y = rest;
    s.gLoad = 1;
    s.stallWarning = false;

    // Attitude: wings level, nose no lower than the ground and no higher than the tail allows.
    this.euler.setFromQuaternion(s.quaternion, 'YXZ');
    const slopeRad = Math.atan(slope);
    this.euler.z *= Math.exp(-9 * dt);
    let pitch = this.euler.x;
    const speed = s.velocity.dot(this.fwd);
    if (speed < 45) pitch += (slopeRad - pitch) * Math.min(1, 2.4 * dt);
    if (s.throttle > 0.5 && speed > 60) {
      // On the take-off run the nose stays where the pilot put it, and a fast jet lifts it by itself.
      if (inputs.pitch >= -0.05) pitch = Math.max(pitch, slopeRad + this.nose);
      if (speed > 92 && inputs.pitch >= -0.05) pitch = Math.max(pitch, Math.min(slopeRad + 0.14, slopeRad + this.nose + 0.06 * dt));
      this.nose = THREE.MathUtils.clamp(pitch - slopeRad, 0, 0.17);
    } else this.nose = 0;
    pitch = THREE.MathUtils.clamp(pitch, slopeRad, slopeRad + 0.23);
    if (pitch <= slopeRad) s.angularVelocity.x = Math.max(0, s.angularVelocity.x);
    s.angularVelocity.z = 0;
    s.angularVelocity.y = 0;

    if (this.held) {
      this.hold(s, runway);
      return null;
    }
    if (this.shot) {
      this.fire(dt, s);
      return null;
    }

    // Nose wheel at low speed, rudder at high speed.
    const steer = THREE.MathUtils.clamp(inputs.yaw + inputs.roll + this.aimSteer(inputs), -1, 1);
    this.euler.y -= ((steer * 0.7 * Math.min(1, Math.abs(speed) / 6)) / (1 + Math.abs(speed) / 14)) * dt;
    this.euler.x = pitch;
    s.quaternion.setFromEuler(this.euler);

    let along = s.velocity.dot(this.fwd);
    const across = s.velocity.dot(this.right) * Math.exp(-7 * dt);
    let drag = at.paved ? 0.018 * G : 0.14 * G;
    if (inputs.airbrake) drag += (at.paved ? 0.5 : 0.25) * G;
    if (runway.spec.wires) this.catchWire(s, runway, along);
    if (this.trapDecel > 0) drag += this.trapDecel;
    along = Math.sign(along) * Math.max(0, Math.abs(along) - drag * dt);
    if (this.trapDecel > 0 && along < 0.5) {
      this.trapDecel = 0;
      along = 0;
      s.throttle = 0;
    }
    // Standing still with idle engines: the parking brake.
    if (s.throttle < 0.08 && Math.abs(along) < 0.6) along = 0;
    this.fwd.set(0, 0, -1).applyEuler(new THREE.Euler(0, this.euler.y, 0));
    this.right.set(-this.fwd.z, 0, this.fwd.x);
    s.velocity.copy(this.fwd).multiplyScalar(along).addScaledVector(this.right, across);
    s.velocity.y = along * slope;
    return null;
  }

  private liftOff(s: FlightState): void {
    if (s.throttle > 0.5 && this.climbOutSec <= 0) this.climbOutSec = 6;
  }

  /** Flight control computers hold the nose up for the first seconds of flight, unless the pilot pushes. */
  private climbOut(dt: number, s: FlightState, inputs: ControlInputs): void {
    if (this.climbOutSec <= 0) return;
    this.climbOutSec -= dt;
    if (inputs.pitch < -0.05 || s.throttle < 0.5) {
      this.climbOutSec = 0;
      return;
    }
    this.euler.setFromQuaternion(s.quaternion, 'YXZ');
    this.nose = Math.min(0.17, Math.max(this.nose, this.euler.x) + 0.1 * dt);
    if (this.euler.x >= this.nose) return;
    this.euler.x += (this.nose - this.euler.x) * Math.min(1, 6 * dt);
    s.quaternion.setFromEuler(this.euler);
    s.angularVelocity.x = Math.max(0, s.angularVelocity.x);
  }

  private aimSteer(inputs: ControlInputs): number {
    if (!inputs.mouseActive || !inputs.mouseAimWorldDir) return 0;
    const a = inputs.mouseAimWorldDir;
    return THREE.MathUtils.clamp((a.x * this.right.x + a.z * this.right.z) * 2.2, -1, 1);
  }

  private hold(s: FlightState, runway: Runway): void {
    s.velocity.set(0, 0, 0);
    s.angularVelocity.set(0, 0, 0);
    const { kind, headingDeg } = runway.spec.launch;
    if (kind === 'runway' ? s.throttle > 0.25 : s.throttle > 0.95 && s.engineRpm > 0.98) {
      this.held = false;
      if (kind === 'catapult') {
        const h = THREE.MathUtils.degToRad(headingDeg);
        this.shot = { dir: new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), done: 0, speed: 0 };
        this.onCatapult?.();
      }
    }
  }

  private fire(dt: number, s: FlightState): void {
    const c = this.shot!;
    c.speed += CAT_ACCEL * dt;
    c.done += c.speed * dt;
    s.velocity.copy(c.dir).multiplyScalar(c.speed);
    s.angularVelocity.set(0, 0, 0);
    if (c.done >= CAT_LENGTH_M) this.shot = null;
  }

  private catchWire(s: FlightState, runway: Runway, speed: number): void {
    if (this.trapDecel > 0 || !this.landed) return;
    const line = runway.spec.landings[0];
    const { along, right } = runway.along(line, s.position);
    const hook = along - HOOK_AFT_M;
    const before = this.lastHook ?? hook - speed / 60;
    this.lastHook = hook;
    const turn = Math.abs(((s.headingDeg - line.headingDeg + 540) % 360) - 180);
    if (speed < 25 || turn > 25 || Math.abs(right) > 15) return;
    const wires = runway.spec.wires!;
    const caught = wires.findIndex((w) => before < w && hook >= w);
    if (caught >= 0) {
      this.trapDecel = (speed * speed) / (2 * 92);
      this.onTrap?.(caught + 1);
    } else if (!this.bolted && hook > wires[wires.length - 1] + 3 && speed > 40) {
      this.bolted = true;
      this.onBolter?.();
    }
  }
}
