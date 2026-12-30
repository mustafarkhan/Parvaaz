import * as THREE from 'three';
import { DIFFICULTIES, DifficultyProfile } from '../combat/Difficulty';
import { newAirframe, stepAirframe } from './AirframeDamage';
import { PLAYABLE_AIRCRAFT, PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { AircraftId, ControlInputs, FccMode, FlightState } from '../types/sim';
import { GroundRoll } from './GroundRoll';
import { sampleAtmosphere, tasToIasKnots } from './Atmosphere';

// F-22A Raptor Reference Physical Constants
const MASS_KG = 24600; // Combat loaded weight (~54,200 lbs)
const WING_AREA_M2 = 78.04; // 840 sq ft trapezoidal delta wing
const WING_SPAN_M = 13.56;
const MEAN_CHORD_M = 5.75;

// Principal Moments of Inertia (kg * m^2)
const I_XX = 112000; // Roll inertia (around Z body)
const I_YY = 195000; // Pitch inertia (around X body)
const I_ZZ = 275000; // Yaw inertia (around Y body)

// Twin Pratt & Whitney F119-PW-100 Turbofans
const MIL_THRUST_N = 232000; // 2 x 116 kN dry supercruise capability!
const AB_THRUST_N = 312000;  // 2 x 156 kN (35,000 lbf class each) full afterburner
const MAX_TVC_RAD = THREE.MathUtils.degToRad(20); // +/- 20 deg 2D pitch vectoring

const GRAVITY = 9.80665;
/** The damping in the control loop eats part of every pitch rate asked for. */
const RATE_LOSS = 1.33;
/** How far ahead of the nose a full key or stick asks for, in radians. */
const STICK_TURN = 0.45;
const STICK_CLIMB = 0.32;
const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The most the computer pushes the nose down with, in g. */
const PUSH_G = 4.2;

/** Jets that carry an automatic ground collision avoidance system in service. */
const GCAS_FITTED = new Set<AircraftId>(['f16', 'f22', 'f35']);

export class F22FlightModel {
  /** 'off' keeps the briefing screen's autopilot jet from crashing. */
  public groundRule: 'solid' | 'off' = 'solid';
  public rules: Pick<DifficultyProfile, 'forgivingGround' | 'overstress' | 'groundAvoidance'> = DIFFICULTIES.real;
  /** Wheels, runways, catapult and arrestor wires. */
  public readonly ground = new GroundRoll();
  /** Strength of the wind gusts in metres per second. */
  public gustMps = 0;
  private gustClock = 0;
  private readonly gust = new THREE.Vector3();
  private gcasSec = 0;
  private scrapeSec = 0;
  public state: FlightState;
  public spec: PlayableAircraftSpec = PLAYABLE_AIRCRAFT.f22;

  private prevMach = 0.7;
  private bayDoorTimer = 0;
  /** Climb angle the computer holds while the stick is centred. */
  private heldClimbRad: number | null = null;
  /** The roll rate asked for, built up over a moment so the wings start and stop moving gently. */
  private rollAsk = 0;
  /** Where the keys or the stick send the jet: compass direction, climb angle and the same as a direction. */
  private readonly stick = { yaw: 0, climb: 0, side: 0, rise: 0, looping: false };
  /** Direction the assisted keys or stick are flying to, or null while something else flies. */
  public stickAim: THREE.Vector3 | null = null;
  private readonly _stickDir = new THREE.Vector3();

  // Scratch vectors to avoid GC churn at 120Hz
  private readonly _invQuat = new THREE.Quaternion();
  private readonly _vBody = new THREE.Vector3();
  private readonly _forceBody = new THREE.Vector3();
  private readonly _forceWorld = new THREE.Vector3();
  private readonly _torqueBody = new THREE.Vector3();
  private readonly _forwardWorld = new THREE.Vector3();
  private readonly _upWorld = new THREE.Vector3();
  private readonly _rightWorld = new THREE.Vector3();
  private readonly _desiredDir = new THREE.Vector3();
  private readonly _localTarget = new THREE.Vector3();
  private readonly _dQuat = new THREE.Quaternion();

  constructor() {
    this.state = {
      position: new THREE.Vector3(0, 2200, 0),
      velocity: new THREE.Vector3(0, 0, -240),
      quaternion: new THREE.Quaternion(),
      angularVelocity: new THREE.Vector3(),
      throttle: 0.76,
      engineRpm: 0.88,
      afterburner: 0,
      speedTas: 240,
      speedIas: 410,
      accelMps2: 0,
      mach: 0.72,
      altitudeM: 2200,
      altitudeAglM: 1800,
      alphaRad: 0.03,
      betaRad: 0,
      gLoad: 1.0,
      gLateral: 0,
      dynamicPressure: 30000,
      headingDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      verticalSpeedMps: 0,
      fccMode: 'FBW',
      stallWarning: false,
      overGWarning: false,
      pullUpWarning: false,
      sonicBoomPulse: 0,
      hp: 110,
      maxHp: 110,
      fuelKg: 8200,
      damage: newAirframe(),
      crashed: false,
      crashCause: '',
      gearDown: false,
      onGround: false,
      autoPullUp: false,
      surfaces: {
        leftStabilator: 0,
        rightStabilator: 0,
        leftFlaperon: 0,
        rightFlaperon: 0,
        rudder: 0,
        nozzlePitch: 0,
        airbrakeDeploy: 0,
        bayDoorsOpen: 0,
      },
    };
  }

  public applyAircraftSpec(id: AircraftId): void {
    this.spec = PLAYABLE_AIRCRAFT[id];
    this.state.maxHp = this.spec.maxHp;
    this.state.hp = this.spec.maxHp;
    if (!this.spec.hasThrustVectoring && this.state.fccMode === 'PSM') {
      this.state.fccMode = 'FBW';
    }
  }

  public resetSortie(pos: THREE.Vector3, headingDeg: number, speedMps: number): void {
    this.state.position.copy(pos);
    const yawRad = THREE.MathUtils.degToRad(-headingDeg);
    this.state.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
    const startSpd = this.spec.id === 'a10' ? Math.min(speedMps, 185) : speedMps;
    this.state.velocity
      .set(0, 0, -startSpd)
      .applyQuaternion(this.state.quaternion);
    this.state.angularVelocity.set(0, 0, 0);
    this.state.throttle = 0.78;
    this.state.engineRpm = 0.89;
    this.state.afterburner = 0;
    this.state.hp = this.spec.maxHp;
    this.state.maxHp = this.spec.maxHp;
    this.state.fuelKg = 8200;
    this.state.damage = newAirframe();
    this.state.crashed = false;
    this.state.crashCause = '';
    this.state.gearDown = false;
    this.state.onGround = false;
    this.ground.reset();
    this.gcasSec = 0;
    this.heldClimbRad = null;
    this.rollAsk = 0;
    this.stickAim = null;
    this.state.accelMps2 = 0;
    this.state.sonicBoomPulse = 0;
    this.prevMach = startSpd / 330;
  }

  public toggleFccMode(): FccMode {
    if (!this.spec.hasThrustVectoring) {
      this.state.fccMode = 'FBW';
      return this.state.fccMode;
    }
    this.state.fccMode = this.state.fccMode === 'FBW' ? 'PSM' : 'FBW';
    return this.state.fccMode;
  }

  private hasGroundAvoidance(): boolean {
    const g = this.rules.groundAvoidance;
    // With the wheels down the pilot means to meet the ground.
    return this.groundRule === 'solid' && !this.state.gearDown && (g === 'all' || (g === 'fitted' && GCAS_FITTED.has(this.spec.id)));
  }

  /**
   * Turns the keys or the stick into a direction to fly to. Held over, the direction runs ahead of the nose and the
   * jet turns after it. Let go, it stays where the nose is about to be, so the jet levels out on that course.
   */
  private flyStick(inputs: ControlInputs, dt: number): THREE.Vector3 {
    const s = this.state;
    const k = this.stick;
    const nose = this._forwardWorld.set(0, 0, -1).applyQuaternion(s.quaternion);
    const right = this._rightWorld.set(1, 0, 0).applyQuaternion(s.quaternion);
    const top = this._upWorld.set(0, 1, 0).applyQuaternion(s.quaternion);
    const yaw = Math.atan2(nose.x, -nose.z);
    const climb = Math.asin(THREE.MathUtils.clamp(nose.y, -1, 1));
    if (!this.stickAim) {
      k.yaw = yaw;
      k.climb = climb;
      k.side = k.rise = 0;
      k.looping = false;
      this.stickAim = this._stickDir;
    }
    // Speed of the nose over the horizon.
    const w = s.angularVelocity;
    const swingUp = w.x * Math.cos(THREE.MathUtils.degToRad(s.rollDeg)) - w.y * Math.sin(THREE.MathUtils.degToRad(s.rollDeg));
    const swingRight = (w.x * Math.sin(THREE.MathUtils.degToRad(s.rollDeg)) - w.y * Math.cos(THREE.MathUtils.degToRad(s.rollDeg))) / Math.max(0.3, Math.cos(climb));
    const turning = Math.abs(inputs.roll) > 0.02 || Math.abs(inputs.yaw) > 0.02;
    const climbing = Math.abs(inputs.pitch) > 0.02;

    // Pulled past the vertical it goes over the top, and it rolls upright when the pull ends.
    if (climbing && inputs.pitch > 0.3 && Math.abs(inputs.roll) < 0.3 && climb > 1.05) k.looping = true;
    if (k.looping && inputs.pitch < 0.1) {
      k.looping = false;
      k.yaw = yaw;
      k.climb = climb;
    }
    if (k.looping) {
      k.side = k.rise = 0;
      return this._stickDir.copy(nose).addScaledVector(top, 0.55).addScaledVector(right, inputs.roll * 0.12).normalize();
    }

    // The lead builds up while the key is held, so a tap is a nudge and a long press is a hard turn.
    const build = (now: number, want: number, start: number): number => {
      const from = want * now < 0 ? 0 : now;
      const step = (start + 3.5 * Math.abs(from)) * dt;
      return Math.abs(want) < Math.abs(from) ? want : from + THREE.MathUtils.clamp(want - from, -step, step);
    };
    const side = build(k.side, turning ? inputs.roll * STICK_TURN + inputs.yaw * 0.09 : 0, 0.13);
    // Pulling in a turn is there to tighten it, so it climbs only a little.
    const rise = build(k.rise, climbing ? inputs.pitch * STICK_CLIMB * (inputs.pitch > 0 ? 1 - 0.85 * Math.abs(inputs.roll) : 1) : 0, 0.1);
    // On letting go the aim stays put just ahead of the nose instead of falling back to it.
    const letGo = (ahead: number, lead: number, was: number, swing: number, coast: number): number => {
      const way = Math.sign(was);
      return ahead * way <= 0 ? ahead : way * Math.min(ahead * way, Math.max(lead * way, swing * way * coast));
    };
    const easing = (lead: number, was: number): boolean => Math.abs(lead) < Math.abs(was) && lead * was >= 0;
    if (easing(side, k.side)) k.yaw = yaw + letGo(wrapAngle(k.yaw - yaw), side, k.side, swingRight, 0.42);
    else if (turning) k.yaw = yaw + side;
    if (easing(rise, k.rise)) k.climb = climb + letGo(k.climb - climb, rise, k.rise, swingUp, 0.22);
    else if (climbing) k.climb = climb + rise;
    k.climb = THREE.MathUtils.clamp(k.climb, -1.35, 1.45);
    k.side = side;
    k.rise = rise;
    const flat = Math.cos(k.climb);
    return this._stickDir.set(Math.sin(k.yaw) * flat, Math.sin(k.climb), -Math.cos(k.yaw) * flat);
  }

  /** Out of control: no thrust, a slow roll and the nose dropping. */
  private deadStick(inputs: ControlInputs): ControlInputs {
    return { ...inputs, pitch: -0.12, roll: 0.55, yaw: 0.1, mouseActive: false, assisted: false, throttleDirect: 0 };
  }

  /** Rolls upright and pulls when the flight path meets the terrain in under two seconds. */
  private avoidGround(
    dt: number,
    inputs: ControlInputs,
    sample: (x: number, z: number) => number,
    waterLevelM: number
  ): ControlInputs {
    const s = this.state;
    this.gcasSec = Math.max(0, this.gcasSec - dt);
    for (const t of [0.7, 1.3, 2]) {
      const x = s.position.x + s.velocity.x * t;
      const z = s.position.z + s.velocity.z * t;
      if (s.position.y + s.velocity.y * t < Math.max(waterLevelM, sample(x, z)) + 12) {
        this.gcasSec = 0.5;
        break;
      }
    }
    if (this.gcasSec <= 0) return inputs;
    s.autoPullUp = true;
    const upright = Math.abs(s.rollDeg) < 70;
    return {
      ...inputs,
      mouseActive: false,
      assisted: false,
      roll: THREE.MathUtils.clamp(-s.rollDeg / 35, -1, 1),
      pitch: upright ? 1 : 0.15,
      yaw: 0,
    };
  }

  /** Returns true when the jet is destroyed. Only a gentle, wings-level touch can be survived. */
  private strikeGround(groundY: number, sample: (x: number, z: number) => number, waterLevelM: number): boolean {
    const s = this.state;
    const h = (x: number, z: number) => Math.max(waterLevelM, sample(x, z));
    const { x, z } = s.position;
    const normal = new THREE.Vector3(h(x - 12, z) - h(x + 12, z), 24, h(x, z - 12) - h(x, z + 12)).normalize();
    const closing = -s.velocity.dot(normal);
    const survivable = this.rules.forgivingGround ? 45 : 5;
    if (s.hp > 0 && closing < survivable && Math.abs(s.rollDeg) < 60) {
      if (this.scrapeSec <= 0) {
        this.scrapeSec = 1;
        s.hp = Math.max(0, s.hp - s.maxHp * (this.rules.forgivingGround ? 0.15 : 0.35));
        s.damage.events.push('Ground contact! Climb');
      }
      if (s.hp > 0) return false;
    }
    this.wreck(groundY);
    return true;
  }

  private wreck(groundY: number): void {
    const s = this.state;
    s.hp = 0;
    s.crashed = true;
    s.position.y = groundY + 1;
    s.velocity.set(0, 0, 0);
    s.angularVelocity.set(0, 0, 0);
    s.speedTas = 0;
    s.altitudeAglM = 0;
  }

  public pulseWeaponBayDoors(): void {
    this.bayDoorTimer = 1.35;
  }

  public step(
    dt: number,
    inputs: ControlInputs,
    sampleTerrainHeight: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    const s = this.state;
    if (s.crashed) return;
    const clampedDt = Math.min(dt, 0.05);
    if (this.groundRule !== 'off') stepAirframe(s, clampedDt, this.rules.overstress);
    s.autoPullUp = false;
    if (s.hp <= 0) inputs = this.deadStick(inputs);
    else if (this.hasGroundAvoidance()) inputs = this.avoidGround(clampedDt, inputs, sampleTerrainHeight, waterLevelM);
    const subSteps = 3;
    const h = clampedDt / subSteps;

    this.scrapeSec = Math.max(0, this.scrapeSec - clampedDt);
    for (let i = 0; i < subSteps && !s.crashed; i++) {
      this.integrateSubStep(h, inputs, sampleTerrainHeight, waterLevelM);
    }
  }

  private integrateSubStep(
    dt: number,
    inputs: ControlInputs,
    sampleTerrainHeight: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    const s = this.state;

    // 1. Throttle & F119 Spool Dynamics
    if (inputs.throttleDirect !== null) {
      s.throttle = THREE.MathUtils.clamp(inputs.throttleDirect, 0, 1);
    } else if (inputs.throttleDelta !== 0) {
      s.throttle = THREE.MathUtils.clamp(s.throttle + inputs.throttleDelta * dt * 0.55, 0, 1);
    }

    const targetRpm = s.fuelKg <= 0 || s.hp <= 0 || s.damage.engine <= 0.05 ? 0.18 : 0.62 + s.throttle * 0.41 * (0.4 + 0.6 * s.damage.engine);
    const spoolRate = targetRpm > s.engineRpm ? 1.85 : 1.35;
    s.engineRpm += (targetRpm - s.engineRpm) * Math.min(1, spoolRate * dt);

    const engine = s.fuelKg <= 0 || s.hp <= 0 ? 0 : s.damage.engine;
    const targetAb = s.throttle > 0.82 && engine > 0.55 ? (s.throttle - 0.82) / 0.18 : 0;
    s.afterburner += (targetAb - s.afterburner) * Math.min(1, 5.5 * dt);

    const targetBrake = inputs.airbrake ? 1 : 0;
    s.surfaces.airbrakeDeploy +=
      (targetBrake - s.surfaces.airbrakeDeploy) * Math.min(1, 4.2 * dt);

    if (this.bayDoorTimer > 0) {
      this.bayDoorTimer = Math.max(0, this.bayDoorTimer - dt);
      s.surfaces.bayDoorsOpen += (1 - s.surfaces.bayDoorsOpen) * Math.min(1, 11 * dt);
    } else {
      s.surfaces.bayDoorsOpen += (0 - s.surfaces.bayDoorsOpen) * Math.min(1, 7 * dt);
    }

    // 2. Atmosphere & Body-Frame Airspeed
    const atm = sampleAtmosphere(s.position.y);
    this._invQuat.copy(s.quaternion).invert();
    this._vBody.copy(s.velocity);
    if (this.gustMps > 0 && this.groundRule === 'solid') {
      // Layered swells of moving air: slow heaves with sharp bumps on top.
      const t = (this.gustClock += dt);
      const heave = Math.sin(t * 0.9) * 0.4 + Math.sin(t * 2.7 + 1.3) * 0.35 + Math.sin(t * 7.1 + 0.4) * 0.3 + Math.sin(t * 12.7) * 0.18;
      const side = Math.sin(t * 1.3 + 2.1) * 0.5 + Math.sin(t * 4.3) * 0.35 + Math.sin(t * 9.7 + 1.1) * 0.2;
      this._vBody.sub(this.gust.set(side, heave, side * 0.4).multiplyScalar(this.gustMps));
    }
    this._vBody.applyQuaternion(this._invQuat);

    const speedSq = this._vBody.lengthSq();
    const prevTas = s.speedTas;
    const speed = Math.sqrt(speedSq);
    s.speedTas = speed;
    s.accelMps2 += (((speed - prevTas) / Math.max(dt, 1e-4)) - s.accelMps2) * Math.min(1, 6 * dt);
    s.fuelKg = Math.max(0, s.fuelKg - (0.85 + s.throttle * 2.2 + s.afterburner * 9.5) * dt);
    s.speedIas = tasToIasKnots(speed, atm.densityKgM3);
    s.mach = speed / atm.speedOfSoundMps;

    // Transonic Mach 1 crossing sonic boom pulse
    if ((this.prevMach < 1.0 && s.mach >= 1.0) || (this.prevMach >= 1.0 && s.mach < 0.99)) {
      if (s.mach >= 1.0) s.sonicBoomPulse = 1.0;
    }
    this.prevMach = s.mach;
    s.sonicBoomPulse = Math.max(0, s.sonicBoomPulse - dt * 1.4);

    // Body axes: Forward = -Z, Up = +Y, Right = +X
    const uForward = Math.max(1.0, -this._vBody.z);
    const alpha = speed > 5 ? Math.atan2(-this._vBody.y, uForward) : 0;
    const beta = speed > 5 ? Math.asin(THREE.MathUtils.clamp(this._vBody.x / speed, -1, 1)) : 0;
    s.alphaRad = alpha;
    s.betaRad = beta;

    const qBar = 0.5 * atm.densityKgM3 * speedSq;
    s.dynamicPressure = qBar;

    // 3. Flight Control Computer (Pointer-Aim Director + HOTAS Stick Blending)
    let cmdPitch = inputs.pitch;
    let cmdRoll = inputs.roll;
    let cmdYaw = inputs.yaw;
    const currentRoll = -s.angularVelocity.z;
    let trimPitchRate = 0;
    let steered = false;

    const manualStickOverride =
      Math.abs(inputs.pitch) > 0.08 ||
      Math.abs(inputs.roll) > 0.08 ||
      Math.abs(inputs.yaw) > 0.08;

    const mouse = inputs.mouseActive && inputs.mouseAimWorldDir !== null && !manualStickOverride;
    const assisted = !mouse && Boolean(inputs.assisted) && !s.onGround && s.fccMode === 'FBW' && speed > 70 && s.hp > 0;
    if (!assisted) this.stickAim = null;
    if (mouse || assisted) {
      steered = true;
      this._desiredDir.copy(assisted ? this.flyStick(inputs, dt) : inputs.mouseAimWorldDir!).normalize();
      this._localTarget.copy(this._desiredDir).applyQuaternion(this._invQuat);

      // Desired target in body coordinates (Forward = -Z, Right = +X, Up = +Y)
      const x = this._localTarget.x;
      const y = this._localTarget.y;
      const err = Math.acos(THREE.MathUtils.clamp(-this._localTarget.z, -1, 1));
      const flat = Math.hypot(x, y);
      const errRight = flat > 1e-6 ? (err * x) / flat : 0;
      const errUp = flat > 1e-6 ? (err * y) / flat : 0;

      // The wing can only pull one way, so the jet first rolls that way towards the turn it needs.
      // Gravity is part of the sum: a small correction gives a small bank, and none at all rolls it level.
      this._upWorld.set(0, 1, 0).applyQuaternion(this._invQuat);
      // How far off the aim is sideways and upwards as the horizon sees it, whatever the bank is now.
      const level = Math.max(1e-4, Math.hypot(this._upWorld.x, this._upWorld.y));
      const ux = this._upWorld.x / level;
      const uy = this._upWorld.y / level;
      // The bank steers the flight path and the pull steers the nose. The path trails the nose in a hard turn, so the
      // wings come level as the path arrives, and the nose does not swing back.
      const pathRight = errRight - beta * 0.5;
      const pathUp = errUp + THREE.MathUtils.clamp(alpha, -0.1, 0.35) * 0.8;
      const side = pathRight * uy - pathUp * ux;
      const rise = pathRight * ux + pathUp * uy;
      // Eager for a real turn, unhurried for a small correction.
      const pull = (Math.max(speed, 90) * (0.6 + 1.1 * THREE.MathUtils.smoothstep(err, 0.05, 0.4))) / GRAVITY;
      const lift = pull * rise + level;
      const turn = pull * side;
      // Downwards it pushes with the wings level. Only a target well to the side is worth rolling past the vertical for,
      // and the last few degrees sideways are left to the rudder until the nose is down.
      const aside = THREE.MathUtils.smoothstep(Math.abs(side), Math.abs(rise) * 0.3, Math.abs(rise) * 0.55 + 0.01);
      const far = THREE.MathUtils.smoothstep(err, 0.2, 0.32);
      const lean = Math.max(aside, THREE.MathUtils.smoothstep(lift, 0, level * 0.9));
      const hold = lift > level * 0.9 ? lift : THREE.MathUtils.lerp(level * 0.9, Math.max(lift, (0.25 - 3.45 * far) * Math.abs(turn)), aside);
      const bankWant = Math.atan2(turn * lean, hold);
      const rollErr = Math.atan2(Math.sin(bankWant) * uy + Math.cos(bankWant) * ux, Math.cos(bankWant) * uy - Math.sin(bankWant) * ux);
      cmdRoll = THREE.MathUtils.clamp((rollErr * 2.7 - currentRoll * 0.2) / (3.2 * this.spec.rollRateMult), -1, 1);

      const aligned = THREE.MathUtils.clamp(Math.cos(rollErr), 0, 1);
      cmdPitch = THREE.MathUtils.clamp(errUp * (assisted ? 2.4 : 3.6), -1, 1) * (errUp > 0 ? 0.1 + 0.9 * aligned * aligned : 1 - 0.8 * aside * (1 - aligned));
      // Rudder takes out the last few degrees, and all of the sideways error while the wings are level in a push.
      cmdYaw = THREE.MathUtils.clamp(errRight * 3, -0.6, 0.6) * Math.max(THREE.MathUtils.clamp(1.4 - err * 5, 0, 1), rise < 0 ? 1 - aside : 0);
      // In a bank it pulls just enough to carry the turn, or the nose would sink towards the inside.
      const bank = THREE.MathUtils.clamp(Math.atan2(-ux, uy), -1.1, 1.1);
      if (s.fccMode === 'FBW' && uy > 0) trimPitchRate = (GRAVITY / Math.max(speed, 90)) * Math.tan(bank) * Math.sin(bank) * level;
      this.heldClimbRad = null;
    } else if (!s.onGround && s.fccMode === 'FBW' && speed > 70 && s.hp > 0) {
      // Hands on the stick: the computer trims. Let go and the jet keeps its climb angle, level or in a turn.
      this._upWorld.set(0, 1, 0).applyQuaternion(this._invQuat);
      const bank = Math.atan2(-this._upWorld.x, this._upWorld.y);
      const upright = Math.abs(bank) < 1.25 && Math.abs(this._upWorld.z) < 0.85;
      const climb = Math.asin(THREE.MathUtils.clamp(s.velocity.y / Math.max(1, speed), -1, 1));
      if (upright) {
        const steady = (GRAVITY / speed) * Math.tan(bank) * Math.sin(bank);
        let hold = 0;
        if (Math.abs(inputs.pitch) < 0.05) {
          // After a pull the nose stays where it was let go, and the flight path catches up with it first.
          const settled = Math.abs(s.gLoad - Math.cos(climb) / Math.max(0.35, Math.cos(bank))) < 0.12;
          if (this.heldClimbRad === null && settled && Math.abs(s.angularVelocity.x - steady) < 0.05) this.heldClimbRad = climb;
          if (this.heldClimbRad !== null) hold = THREE.MathUtils.clamp((this.heldClimbRad - climb) * 1.4, -0.25, 0.25) / Math.max(0.35, Math.cos(bank));
        } else this.heldClimbRad = null;
        trimPitchRate = steady + hold;
        // A torn wing drops faster than the trim can catch it.
        const even = Math.abs(s.damage.leftWing - s.damage.rightWing) < 0.1;
        if (even && Math.abs(inputs.roll) < 0.05 && Math.abs(bank) < 0.14) cmdRoll = -bank * 1.6;
      } else this.heldClimbRad = null;
    } else this.heldClimbRad = null;

    // 4. Aerodynamic Coefficients (Nonlinear Trapezoidal Delta + Chines + Post-Stall Lift)
    const alphaDeg = THREE.MathUtils.radToDeg(alpha);
    const absAlphaDeg = Math.abs(alphaDeg);

    // F-22 vortex lift from chined forebody + clipped delta peaks around 34-38 deg AoA!
    let cL: number;
    if (absAlphaDeg <= 26) {
      cL = 0.08 + 4.35 * alpha;
    } else if (absAlphaDeg <= 45) {
      const sign = Math.sign(alpha);
      const peak = 0.08 + 4.35 * THREE.MathUtils.degToRad(26);
      const postFrac = (absAlphaDeg - 26) / 19;
      cL = sign * (peak + 0.16 * Math.sin(postFrac * Math.PI) - 0.22 * postFrac);
    } else {
      cL = 1.35 * Math.sin(2 * alpha);
    }

    // Compressibility (Prandtl-Glauert / supersonic lift slope adjustment)
    const machFactor =
      s.mach < 0.85
        ? 1 / Math.sqrt(Math.max(0.35, 1 - s.mach * s.mach * 0.65))
        : s.mach < 1.25
          ? 1.28
          : 1.28 / Math.sqrt(Math.max(1.0, s.mach * s.mach - 0.55));
    const wings = (s.damage.leftWing + s.damage.rightWing) / 2;
    cL *= THREE.MathUtils.clamp(machFactor, 0.72, 1.32) * (0.55 + 0.45 * wings);
    // Flaps come down with the wheels.
    const flaps = s.gearDown ? 1 - THREE.MathUtils.smoothstep(speed, 110, 150) : 0;
    cL += 0.38 * flaps * THREE.MathUtils.clamp(1 - (absAlphaDeg - 16) / 14, 0, 1);

    // Transonic wave drag bump around Mach 0.95 - 1.22 (F-22 supercruise low wave drag!)
    const transonicBump = 0.016 * Math.exp(-Math.pow((s.mach - 1.06) / 0.16, 2));
    const inducedDrag = (cL * cL) / (Math.PI * (WING_SPAN_M * WING_SPAN_M / WING_AREA_M2) * 0.82);
    const highAlphaPlateDrag = absAlphaDeg > 22 ? 1.45 * Math.pow(Math.sin(alpha), 2) : 0;
    const brakeDrag = s.surfaces.airbrakeDeploy * 0.085 + s.surfaces.bayDoorsOpen * 0.012;
    const cD = 0.0155 + inducedDrag + transonicBump + highAlphaPlateDrag + brakeDrag + (1 - wings) * 0.03 + (s.gearDown ? 0.03 + 0.035 * flaps : 0);

    // Steered, the body and fins carry the jet sideways too, so the path follows the nose instead of sliding past it.
    const cY = -(steered ? 3.2 : 0.82) * beta;

    // Lift & Drag reside in Wind/Stability axes, rotate by alpha/beta into Body frame
    const liftN = qBar * WING_AREA_M2 * cL;
    const dragN = qBar * WING_AREA_M2 * cD;
    const sideN = qBar * WING_AREA_M2 * cY;

    const cosA = Math.cos(alpha);
    const sinA = Math.sin(alpha);

    // Wind -> Body: Drag opposes airflow (-uForward along -Z => +Z drag when alpha=0)
    // Lift is perpendicular to airflow (+Y when alpha=0)
    const aeroFx = sideN - dragN * Math.sin(beta);
    const aeroFy = liftN * cosA + dragN * sinA;
    const aeroFz = dragN * cosA - liftN * sinA;

    // 5. Aircraft-Specific Propulsion & Thrust Vectoring
    const altDensityRatio = Math.pow(atm.densityKgM3 / 1.225, 0.58);
    const ramFactor = 1.0 + 0.24 * Math.min(2.2, s.mach * s.mach * 0.45);
    const dryFrac = THREE.MathUtils.clamp(s.throttle / 0.82, 0, 1);
    const milN = MIL_THRUST_N * this.spec.milThrustMult;
    const abExtraN = this.spec.afterburnerEnabled
      ? (AB_THRUST_N - MIL_THRUST_N) * this.spec.abThrustMult
      : milN * 0.12;
    const rawThrust = (dryFrac * milN + s.afterburner * abExtraN) * altDensityRatio * ramFactor * engine;

    const currentPitchRate = s.angularVelocity.x;
    const currentYawRate = s.angularVelocity.y;
    const currentRollRate = -s.angularVelocity.z;

    let maxPitchRateCmd = (s.fccMode === 'PSM' ? 1.55 : 0.98) * this.spec.pitchRateMult;
    if (s.fccMode === 'FBW') {
      if (alphaDeg > 24 && cmdPitch > 0) {
        cmdPitch *= THREE.MathUtils.clamp(1 - (alphaDeg - 24) / 6, -0.35, 1);
      }
      if (alphaDeg < -12 && cmdPitch < 0) {
        cmdPitch *= THREE.MathUtils.clamp(1 - (-12 - alphaDeg) / 5, -0.35, 1);
      }
      if (s.gLoad > 9.0 && cmdPitch > 0) {
        cmdPitch *= THREE.MathUtils.clamp(1 - (s.gLoad - 9.0) / 1.4, 0, 1);
      }
    } else {
      if (alphaDeg > 68 && cmdPitch > 0) {
        cmdPitch *= THREE.MathUtils.clamp(1 - (alphaDeg - 68) / 15, 0, 1);
      }
    }

    const grip = 0.3 + 0.7 * s.damage.controls;
    let targetPitchRate = cmdPitch * maxPitchRateCmd * grip;
    if (s.fccMode === 'FBW') {
      // Never asks for more than the airframe may take, so a full pull is always safe to hold.
      const most = ((7.6 * GRAVITY) / Math.max(speed, 60)) * RATE_LOSS + THREE.MathUtils.clamp(8.7 - s.gLoad, 0, 4) * 0.05;
      const least = steered
        ? -((PUSH_G * GRAVITY) / Math.max(speed, 60)) * RATE_LOSS - THREE.MathUtils.clamp(s.gLoad + PUSH_G - 1, -2, 2) * 0.06
        : ((-2.6 * GRAVITY) / Math.max(speed, 60)) * RATE_LOSS;
      targetPitchRate = THREE.MathUtils.clamp(targetPitchRate + trimPitchRate * RATE_LOSS, least, most);
    }
    this.rollAsk += (cmdRoll * (s.fccMode === 'PSM' ? 3.2 : 3.8) * this.spec.rollRateMult * grip - this.rollAsk) * Math.min(1, 10 * dt);
    const targetRollRate = this.rollAsk;
    const targetYawRate = -cmdYaw * (s.fccMode === 'PSM' ? 0.95 : 0.62);

    const aeroAuthority = THREE.MathUtils.clamp(qBar / 14500, 0.08, 1.35);

    const pitchError = targetPitchRate - currentPitchRate;
    const rollError = targetRollRate - currentRollRate;
    const yawError = targetYawRate - currentYawRate;

    const tvcGain = !this.spec.hasThrustVectoring ? 0 : s.fccMode === 'PSM' ? 1.0 : 0.62;
    const desiredNozzle =
      THREE.MathUtils.clamp(pitchError * 1.4 + cmdPitch * 0.45, -1, 1) *
      MAX_TVC_RAD *
      tvcGain;
    s.surfaces.nozzlePitch +=
      (desiredNozzle - s.surfaces.nozzlePitch) * Math.min(1, 16 * dt);

    // Thrust vector force in body frame (Forward = -Z, pitching nozzle up pushes tail down / nose up!)
    // Nozzle angled UP (+nozzlePitch): exhaust points aft (+Z) and slightly UP (+Y) -> reaction force on tail is DOWN (-Y),
    // wait: aft of CG (z = +6.8m), to pitch nose UP (+X torque = r_y*F_z - r_z*F_y = -6.8 * F_y > 0), F_y at tail must be NEGATIVE (-Y)!
    // Wait: in an actual F-22 pitch-up, the tail goes DOWN so the nose rotates UP, which means the nozzle deflects UPWARD so exhaust shoots UP-AFT, pushing tail DOWN (-Y), while main forward thrust is -Z.
    // Let's check torque: r_nozzle = (0, 0, +6.8). r x F = (0, 0, 6.8) x (0, F_tvc_y, -T_cos) -> x-component = 0*(-T_cos) - 6.8*(F_tvc_y) = -6.8 * F_tvc_y!
    // So when nozzlePitch > 0 (pitch nose UP command), F_tvc_y = -rawThrust * sin(nozzlePitch), giving torque_x = +6.8 * rawThrust * sin(nozzlePitch) > 0 (Nose UP)!
    const thrustFz = -rawThrust * Math.cos(s.surfaces.nozzlePitch);
    const thrustFy = -rawThrust * Math.sin(s.surfaces.nozzlePitch) * 0.42; // scaled so net lift loss is realistic while moment arm gives huge torque

    // Sum Body Forces
    this._forceBody.set(aeroFx, aeroFy + thrustFy, aeroFz + thrustFz);

    // Compute G-load felt by pilot (non-gravitational specific force along +Y body / G)
    s.gLoad = this._forceBody.y / (MASS_KG * GRAVITY);
    s.gLateral = this._forceBody.x / (MASS_KG * GRAVITY);

    // Transform aero+thrust forces to World and add Gravity
    this._forceWorld.copy(this._forceBody).applyQuaternion(s.quaternion);
    this._forceWorld.y -= MASS_KG * GRAVITY;

    // Linear velocity update
    s.velocity.addScaledVector(this._forceWorld, dt / MASS_KG);
    s.position.addScaledVector(s.velocity, dt);

    // 6. Moments / Torques in Body Frame (Pitch = X, Yaw = Y, Roll = Z)
    const staticPitchStiffness =
      s.fccMode === 'PSM'
        ? -qBar * WING_AREA_M2 * MEAN_CHORD_M * 0.08 * Math.sin(alpha)
        : // The computer holds the nose against the wing's own wish to drop it, up to high angles.
          // With the wheels down it lets the nose follow the speed, which keeps a landing gentle.
          -qBar * WING_AREA_M2 * MEAN_CHORD_M * 0.24 * (Math.sin(alpha) - Math.sin(THREE.MathUtils.clamp(alpha, -0.2, 0.3)) * (s.gearDown ? 0 : grip));
    const weathercockYawStiffness = -qBar * WING_AREA_M2 * WING_SPAN_M * (steered ? 0.07 : 0.16) * beta;

    const aeroPitchTorque =
      pitchError * 1180000 * aeroAuthority - currentPitchRate * 390000 * aeroAuthority;
    const tvcPitchTorque = 6.8 * rawThrust * Math.sin(s.surfaces.nozzlePitch);

    // Roll: +rollError means roll RIGHT => negative Z angular acceleration!
    const aeroRollTorque =
      -(rollError * 1350000 * aeroAuthority - currentRollRate * 420000 * aeroAuthority) -
      (s.fccMode === 'PSM' ? rollError * rawThrust * 0.55 : 0) +
      // The wing that lost skin drops.
      (s.damage.rightWing - s.damage.leftWing) * 700000 * aeroAuthority; // differential TVC/reaction feel at post-stall

    const aeroYawTorque =
      yawError * 860000 * aeroAuthority -
      currentYawRate * 460000 * aeroAuthority +
      weathercockYawStiffness;

    this._torqueBody.set(
      aeroPitchTorque + tvcPitchTorque + staticPitchStiffness,
      aeroYawTorque,
      aeroRollTorque
    );

    // Euler's Rigid-Body Rotational Equations: I * dw/dt = Torque - w x (I * w)
    const wx = s.angularVelocity.x;
    const wy = s.angularVelocity.y;
    const wz = s.angularVelocity.z;

    const gyroX = (I_YY - I_ZZ) * wy * wz; // note: principal axes (X: I_YY, Y: I_ZZ, Z: I_XX)
    const gyroY = (I_ZZ - I_XX) * wz * wx;
    const gyroZ = (I_XX - I_YY) * wx * wy;

    s.angularVelocity.x += ((this._torqueBody.x - gyroX) / I_YY) * dt;
    s.angularVelocity.y += ((this._torqueBody.y - gyroY) / I_ZZ) * dt;
    s.angularVelocity.z += ((this._torqueBody.z - gyroZ) / I_XX) * dt;

    // Integrate Quaternion Orientation: dq/dt = 0.5 * q * omega_body
    const omegaMag = s.angularVelocity.length();
    if (omegaMag > 1e-7) {
      const halfAngle = 0.5 * omegaMag * dt;
      const sinHalf = Math.sin(halfAngle) / omegaMag;
      this._dQuat.set(
        s.angularVelocity.x * sinHalf,
        s.angularVelocity.y * sinHalf,
        s.angularVelocity.z * sinHalf,
        Math.cos(halfAngle)
      );
      s.quaternion.multiply(this._dQuat).normalize();
    }

    // 7. Visual Control Surface Deflections
    const stabPitch = THREE.MathUtils.clamp(cmdPitch * 0.45 + pitchError * 0.25, -0.5, 0.5);
    const stabRoll = THREE.MathUtils.clamp(cmdRoll * 0.25, -0.28, 0.28);
    s.surfaces.leftStabilator +=
      (stabPitch + stabRoll - s.surfaces.leftStabilator) * Math.min(1, 18 * dt);
    s.surfaces.rightStabilator +=
      (stabPitch - stabRoll - s.surfaces.rightStabilator) * Math.min(1, 18 * dt);

    const flapRoll = THREE.MathUtils.clamp(cmdRoll * 0.48, -0.5, 0.5);
    s.surfaces.leftFlaperon += (flapRoll - s.surfaces.leftFlaperon) * Math.min(1, 20 * dt);
    s.surfaces.rightFlaperon += (-flapRoll - s.surfaces.rightFlaperon) * Math.min(1, 20 * dt);
    s.surfaces.rudder +=
      (THREE.MathUtils.clamp(cmdYaw * 0.45, -0.45, 0.45) - s.surfaces.rudder) *
      Math.min(1, 16 * dt);

    // 8. Terrain Floor & Safety Bounce / Crash Protection
    let groundY = Math.max(waterLevelM, sampleTerrainHeight(s.position.x, s.position.z));
    if (this.groundRule === 'solid') {
      const cause = this.ground.step(dt, s, inputs, this.rules.forgivingGround);
      if (cause) {
        s.crashCause = cause;
        this.wreck(Math.max(groundY, s.position.y - 1));
        return;
      }
    }
    const deckY = this.groundRule === 'solid' ? this.ground.surfaceY : null;
    // The wheels decide what happens on a runway, not the floor below it.
    if (deckY !== null) groundY = Math.min(deckY, s.position.y - 5);
    s.altitudeM = s.position.y;
    s.altitudeAglM = s.position.y - (deckY ?? groundY);

    if (s.position.y < groundY + 4.5 && this.groundRule === 'solid' && this.strikeGround(groundY, sampleTerrainHeight, waterLevelM)) return;
    if (s.position.y < groundY + 4.5) {
      s.position.y = groundY + 4.5;
      if (s.velocity.y < 0) {
        s.velocity.y = Math.abs(s.velocity.y) * 0.25 + 12;
      }
      // Level pitch gently so player recovers from grazing canyon floor
      this._forwardWorld.set(0, 0, -1).applyQuaternion(s.quaternion);
      if (this._forwardWorld.y < 0.05) {
        s.angularVelocity.x = Math.max(s.angularVelocity.x, 0.65);
      }
    }

    // 9. Avionics Telemetry (Heading, Pitch, Roll, Warnings)
    this._forwardWorld.set(0, 0, -1).applyQuaternion(s.quaternion);
    this._upWorld.set(0, 1, 0).applyQuaternion(s.quaternion);
    this._rightWorld.set(1, 0, 0).applyQuaternion(s.quaternion);

    // North = -Z (0 deg), East = +X (90 deg)
    const hdgRad = Math.atan2(this._forwardWorld.x, -this._forwardWorld.z);
    s.headingDeg = ((THREE.MathUtils.radToDeg(hdgRad) % 360) + 360) % 360;
    s.pitchDeg = THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(this._forwardWorld.y, -1, 1))
    );

    // Horizon bank angle
    const worldUp = new THREE.Vector3(0, 1, 0);
    const levelRight = new THREE.Vector3().crossVectors(this._forwardWorld, worldUp);
    if (levelRight.lengthSq() > 1e-5) {
      levelRight.normalize();
      const levelUp = new THREE.Vector3().crossVectors(levelRight, this._forwardWorld).normalize();
      s.rollDeg = THREE.MathUtils.radToDeg(
        Math.atan2(-this._rightWorld.dot(levelUp), this._rightWorld.dot(levelRight))
      );
    }

    s.verticalSpeedMps = s.velocity.y;
    s.stallWarning = !s.onGround && ((s.speedIas < 135 && absAlphaDeg > 20) || absAlphaDeg > 32);
    s.overGWarning = s.gLoad > 8.8 || s.gLoad < -4.8;
    s.pullUpWarning =
      !s.gearDown && s.altitudeAglM < 240 && s.verticalSpeedMps < -22 && s.altitudeAglM / -s.verticalSpeedMps < 4.2;
  }
}
