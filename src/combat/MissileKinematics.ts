import * as THREE from 'three';
import { FlightProfile } from '../weapons/WeaponRegistry';

const G = 9.81;
const UP = new THREE.Vector3(0, 1, 0);

/** Air density relative to sea level (exponential fit, good to a few percent below 15 km). */
export function densityRatio(altM: number): number {
  return Math.exp(-Math.max(0, altM) / 9200);
}

export interface KinematicParams {
  maxSpeedMps: number;
  maxG: number;
  motorOn: boolean;
  /** Cruise weapons hold speed with a turbojet instead of boosting and coasting. */
  cruise: boolean;
  isBomb: boolean;
  boostMps2: number;
}

/**
 * Advances speed and direction for one step. Speed is what makes a missile dangerous, so it is spent
 * realistically: parasitic drag scales with air density and v², and every commanded g costs energy.
 */
export function integrateMissile(
  velocity: THREE.Vector3,
  altM: number,
  accelCmd: THREE.Vector3,
  p: KinematicParams,
  dt: number
): void {
  const speed = Math.max(1, velocity.length());
  const dir = velocity.clone().divideScalar(speed);
  const rho = densityRatio(altM);

  // Fins and body lift lose authority as dynamic pressure falls.
  const authority = Math.min(1, (rho * speed * speed) / (p.isBomb ? 26000 : 90000));
  const maxA = p.maxG * G * authority;
  const lateral = accelCmd.clone().addScaledVector(dir, -accelCmd.dot(dir));
  if (lateral.length() > maxA) lateral.setLength(maxA);

  velocity.addScaledVector(lateral, dt);
  velocity.y -= G * dt;

  let speedNow = velocity.length();
  const newDir = velocity.clone().divideScalar(Math.max(1, speedNow));
  if (p.cruise) {
    speedNow += THREE.MathUtils.clamp(p.maxSpeedMps - speedNow, -40 * dt, 45 * dt);
  } else {
    if (p.motorOn) speedNow += p.boostMps2 * dt;
    const parasitic = (p.isBomb ? 1.6e-5 : 5.2e-5) * rho * speedNow * speedNow;
    const induced = lateral.length() * (p.isBomb ? 0.1 : 0.16);
    speedNow = Math.max(40, speedNow - (parasitic + induced) * dt);
    if (p.motorOn) speedNow = Math.min(speedNow, p.maxSpeedMps);
  }
  velocity.copy(newDir).multiplyScalar(speedNow);
}

/** Proportional navigation with gravity compensation. Returns the commanded acceleration. */
export function proNav(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  aim: THREE.Vector3,
  aimVel: THREE.Vector3,
  navConstant: number
): THREE.Vector3 {
  const r = aim.clone().sub(pos);
  const vRel = aimVel.clone().sub(vel);
  const omega = new THREE.Vector3().crossVectors(r, vRel).divideScalar(Math.max(1, r.lengthSq()));
  return new THREE.Vector3().crossVectors(omega, vel).multiplyScalar(navConstant).addScaledVector(UP, G);
}

/**
 * Shapes the trajectory by moving the aim point:
 * loft trades early height for thin air, glide stretches a bomb, seaskim hides under the radar horizon.
 */
export function shapeAimPoint(
  pos: THREE.Vector3,
  target: THREE.Vector3,
  profile: FlightProfile,
  surfaceBelowM: number,
  out: THREE.Vector3,
  speedMps = 300
): THREE.Vector3 {
  out.copy(target);
  const ground = Math.hypot(target.x - pos.x, target.z - pos.z);
  if (profile === 'loft' && ground > 9000) {
    out.y += Math.min(9000, (ground - 9000) * 0.42);
  } else if (profile === 'glide' && ground > 1400) {
    // Hold a shallow path, then steepen for the last stretch.
    out.y = Math.max(target.y, Math.min(pos.y, target.y + (ground - 1400) * 0.16));
  } else if (profile === 'seaskim' && ground > 1600) {
    const skim = Math.max(target.y, surfaceBelowM + 14);
    // A fast missile let go from high up has to come down gently, or it cannot pull out above the waves.
    // Going up over land it pulls harder.
    const lookahead = Math.min(ground, Math.max(900, speedMps * (pos.y < skim ? 1.1 : 3), (pos.y - skim) * 2.2));
    const inv = lookahead / Math.max(1, ground);
    out.set(pos.x + (target.x - pos.x) * inv, skim, pos.z + (target.z - pos.z) * inv);
  }
  return out;
}

/** Where an unguided bomb released now would land (continuously computed impact point). */
export function computeImpactPoint(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  surfaceAt: (x: number, z: number) => number
): THREE.Vector3 | null {
  const p = pos.clone();
  const v = vel.clone();
  const none = new THREE.Vector3();
  const params: KinematicParams = {
    maxSpeedMps: 700,
    maxG: 0,
    motorOn: false,
    cruise: false,
    isBomb: true,
    boostMps2: 0,
  };
  const dt = 0.2;
  for (let i = 0; i < 300; i++) {
    integrateMissile(v, p.y, none, params, dt);
    p.addScaledVector(v, dt);
    const s = surfaceAt(p.x, p.z);
    if (p.y <= s) {
      p.y = s;
      return p;
    }
  }
  return null;
}

/** 0 when the target flies straight at or away from the seeker, 1 when it is exactly beam-on. */
export function beamFactor(seekerPos: THREE.Vector3, targetPos: THREE.Vector3, targetVel: THREE.Vector3): number {
  const los = targetPos.clone().sub(seekerPos).normalize();
  const speed = targetVel.length();
  if (speed < 1) return 0;
  return 1 - Math.abs(targetVel.dot(los) / speed);
}
