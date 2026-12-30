/**
 * Flies at targets the way a player does and measures where the jet really goes: turning onto a target,
 * diving at one on the ground and pulling out. npm run attack, or npm run attack -- su30,jf17
 */
import * as THREE from 'three';
import { F22FlightModel } from '../../src/physics/F22FlightModel';
import { ease, shape } from '../../src/controls/InputController';
import { AircraftId, ControlInputs } from '../../src/types/sim';

const DT = 1 / 60;
const deg = THREE.MathUtils.radToDeg;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface Row { t: number; /** Degrees the target lies to the right of the nose, and of the flight path. */ side: number; pathSide: number; up: number; pathUp: number; bank: number; alt: number; g: number; speed: number; heading: number; climb: number }
/** Whether the player holds keys, pushes a stick or moves the mouse. */
export type Hand = 'mouse' | 'keys' | 'pad';
/** What the player wants with what they see. Keys and stick are +1 right and +1 nose up. */
export type Pilot = (now: Row, before: Row, mem: Record<string, number>) => { x: number; y: number; aim?: THREE.Vector3 };

export function attack(id: AircraftId, hand: Hand, pilot: Pilot, target: THREE.Vector3, o: { sec: number; alt: number; speed: number; gust?: number; climb?: number }): Row[] {
  const f = new F22FlightModel();
  f.applyAircraftSpec(id);
  f.resetSortie(new THREE.Vector3(0, o.alt, 0), 0, o.speed);
  f.gustMps = o.gust ?? 0;
  const c: ControlInputs = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleDirect: null, airbrake: false, fireGun: false, launchMissilePressed: false, deployCountermeasurePressed: false, cycleTargetPressed: false, mouseAimWorldDir: new THREE.Vector3(0, 0, -1), mouseActive: hand === 'mouse', assisted: hand !== 'mouse', freeLookYaw: 0, freeLookPitch: 0 };
  const rows: Row[] = [];
  const mem: Record<string, number> = {};
  let kx = 0, ky = 0;
  const see = (t: number): Row => {
    const s = f.state, to = target.clone().sub(s.position), n = new THREE.Vector3(0, 0, -1).applyQuaternion(s.quaternion), v = s.velocity.clone().normalize();
    const az = (d: THREE.Vector3): number => Math.atan2(d.x, -d.z), el = (d: THREE.Vector3): number => Math.atan2(d.y, Math.hypot(d.x, d.z));
    return { t, side: deg(wrap(az(to) - az(n))), pathSide: deg(wrap(az(to) - az(v))), up: deg(el(to) - el(n)), pathUp: deg(el(to) - el(v)), bank: s.rollDeg, alt: s.position.y, g: s.gLoad, speed: s.speedTas, heading: deg(az(v)), climb: deg(el(v)) };
  };
  for (let i = 0; i < o.sec / DT; i++) {
    const t = i * DT;
    rows.push(see(t));
    // People act on what they saw a fifth of a second ago.
    const w = pilot(rows[Math.max(0, i - 12)], rows[Math.max(0, i - 24)], mem);
    if (hand === 'mouse') c.mouseAimWorldDir!.copy(w.aim ?? target.clone().sub(f.state.position).normalize());
    else if (hand === 'keys') { c.roll = shape((kx = ease(kx, w.x, DT))); c.pitch = shape((ky = ease(ky, w.y, DT))); }
    else { kx += THREE.MathUtils.clamp(w.x - kx, -6 * DT, 6 * DT); ky += THREE.MathUtils.clamp(w.y - ky, -6 * DT, 6 * DT); const e = (u: number): number => u * (0.45 + 0.55 * u * u); c.roll = e(kx); c.pitch = e(ky); }
    f.step(DT, c, () => 0, -1e5);
  }
  return rows;
}

/** Players see the target coming and let go a moment before it arrives. */
const soon = (n: Row, b: Row, k: 'side' | 'up'): number => n[k] + (n.t > b.t ? ((n[k] - b[k]) / (n.t - b.t)) * 0.45 : 0);
const press = (v: number, still: number): number => (Math.abs(v) > still ? Math.sign(v) : 0);
/** Turns with the turn keys alone, and lets go when the nose is about to arrive. */
export const steer: Pilot = (n, b) => ({ x: press(soon(n, b, 'side'), 2), y: 0 });
/** The same with the stick pulled while the target is far round. */
export const steerAndPull: Pilot = (n, b) => ({ x: press(soon(n, b, 'side'), 2), y: Math.abs(n.side) > 15 ? 1 : 0 });
/** Both keys towards a target anywhere ahead. */
export const chase: Pilot = (n, b) => ({ x: press(soon(n, b, 'side'), 2), y: press(soon(n, b, 'up'), 1.5) });
/** The stick is pushed as far as the target is off, as a thumb does. */
export const thumb: Pilot = (n, b) => ({ x: THREE.MathUtils.clamp(soon(n, b, 'side') / 10, -1, 1), y: THREE.MathUtils.clamp(soon(n, b, 'up') / 9, -1, 1) });
