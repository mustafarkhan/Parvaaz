import * as THREE from 'three';
import { StrikeId } from '../types/sim';

/** A value over time: [second, value], in order. Smooth, and never overshoots between two points. */
type Keys = Array<[t: number, v: number]>;

function along(keys: Keys, t: number): number {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const slope = (k: number): number => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
  const at = (k: number): number => {
    if (k === 0) return 0;
    if (k === n - 1) return slope(n - 2);
    const a = slope(k - 1);
    const b = slope(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = keys[i + 1][0] - keys[i][0];
  const u = (t - keys[i][0]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return keys[i][1] * (2 * u3 - 3 * u2 + 1) + h * at(i) * (u3 - 2 * u2 + u) + keys[i + 1][1] * (3 * u2 - 2 * u3) + h * at(i + 1) * (u3 - u2);
}

/** Missiles that leave the ground straight up and follow a fixed path. */
export type ArcKind = 'ballistic' | 'tactical' | 'strategic' | 'asat' | 'sealaunch' | 'satlaunch';
export const isArc = (k: StrikeId): k is ArcKind => k === 'ballistic' || k === 'tactical' || toOrbit(k) || throughSpace(k);
/** Ends in orbit: at a satellite, or as one. */
export const toOrbit = (k: StrikeId): k is 'asat' | 'satlaunch' => k === 'asat' || k === 'satlaunch';
/** A warhead that leaves the air and comes back. */
export const throughSpace = (k: StrikeId): k is 'strategic' | 'sealaunch' => k === 'strategic' || k === 'sealaunch';
/** Flies low over land and sea on wings. */
export const fliesLow = (k: StrikeId): k is 'cruise' | 'antiship' | 'subcruise' => k === 'cruise' || k === 'antiship' || k === 'subcruise';
/** Starts from a submarine. */
export const fromBelow = (k: StrikeId): k is 'subcruise' | 'torpedo' | 'sealaunch' => k === 'subcruise' || k === 'torpedo' || k === 'sealaunch';

/** Seconds until the rocket motor burns out, and until the last stage falls away in space. */
export const BURN_SEC: Record<ArcKind, number> = { ballistic: 12, tactical: 12, strategic: 20, asat: 15, sealaunch: 20, satlaunch: 15 };
/** Where the satellites are. */
export const ORBIT_M = 250000;
export const STRATEGIC_SEC = 62;
export const ASAT_SEC = 34;
/** The last leg of a warhead from space: it glows, and the pilot can see it come down. */
const REENTRY_SEC = 16;
const BACK_M = 105000 / STRATEGIC_SEC;
const DOWN_M = 175000 / STRATEGIC_SEC;

export function apexM(kind: ArcKind, flatM: number): number {
  return toOrbit(kind) ? ORBIT_M : throughSpace(kind) ? 330000 : Math.min(26000, Math.max(9000, flatM * 0.4));
}

/** Position on the way from the launcher to the target, `t` seconds after launch. */
export function arcPoint(kind: ArcKind, from: THREE.Vector3, to: THREE.Vector3, sec: number, t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const flat = Math.max(1, Math.hypot(dx, dz));
  let gone: number;
  let up: number;
  if (kind === 'ballistic' || kind === 'tactical') {
    // Slow off the launcher, then a parabola. Both halves meet at the same speed.
    const a = BURN_SEC[kind];
    const burnt = 1 / (1 + (2.5 * (sec - a)) / a);
    const u = THREE.MathUtils.clamp(t / a, 0, 1);
    const w = t < a ? burnt * u ** 2.5 : Math.min(1, burnt + ((1 - burnt) * (t - a)) / (sec - a));
    // It leaves straight up and tips over towards the target.
    gone = w * (1 - (1 - u) ** 2) * flat;
    up = 4 * apexM(kind, flat) * w * (1 - w) + from.y * (1 - w) + to.y * w;
  } else if (toOrbit(kind)) {
    gone = along([[0, 0], [6, 60], [12, 2200], [18, 10000], [sec, flat]], t);
    up = from.y + along([[0, 0], [2, 60], [6, 1500], [12, 13000], [18, 60000], [26, 165000], [sec, to.y - from.y]], t);
  } else {
    const dive = sec - REENTRY_SEC;
    const high = REENTRY_SEC * DOWN_M;
    if (t >= dive) {
      gone = flat - (sec - t) * BACK_M;
      up = to.y + (sec - t) * DOWN_M;
    } else {
      gone = along([[0, 0], [8, 120], [14, 2600], [20, 9000], [dive, flat - REENTRY_SEC * BACK_M]], t);
      up = from.y + along([[0, 0], [3, 90], [8, 1500], [14, 11000], [20, 46000], [33, 330000], [dive, high + to.y - from.y]], t);
    }
  }
  return out.set(from.x + (dx / flat) * gone, up, from.z + (dz / flat) * gone);
}

/** What the missile is doing now, in the words of the flight controller. */
export function phaseName(kind: StrikeId, t: number, sec: number): string {
  const left = sec - t;
  if (t < 0) return 'READY';
  switch (kind) {
    case 'ballistic':
    case 'tactical':
      return t < 4 ? 'LAUNCH' : t < BURN_SEC[kind] ? 'BOOST' : left > 12 ? 'MIDCOURSE' : 'TERMINAL DIVE';
    case 'strategic':
      return t < 6 ? 'LAUNCH' : t < 20 ? 'BOOST' : t < 26 ? 'STAGE SEPARATION' : left > REENTRY_SEC ? 'MIDCOURSE, IN SPACE' : 'RE-ENTRY';
    case 'sealaunch':
      return t < 2 ? 'LEAVING THE WATER' : t < 6 ? 'LAUNCH' : t < 20 ? 'BOOST' : t < 26 ? 'STAGE SEPARATION' : left > REENTRY_SEC ? 'MIDCOURSE, IN SPACE' : 'RE-ENTRY';
    case 'satlaunch':
      return t < 5 ? 'LAUNCH' : t < BURN_SEC.satlaunch ? 'BOOST' : left > 5 ? 'COASTING TO ORBIT' : 'ENTERING ORBIT';
    case 'torpedo':
      return t < 5 ? 'TORPEDO AWAY' : left > 8 ? 'RUNNING IN' : 'FINAL RUN';
    case 'subcruise':
      return t < 2 ? 'LEAVING THE WATER' : t < 6 ? 'BOOST' : left > 6 ? 'LOW CRUISE' : 'TERMINAL';
    case 'asat':
      return t < 5 ? 'LAUNCH' : t < BURN_SEC.asat ? 'BOOST' : left > 7 ? 'KILL VEHICLE COASTING' : 'INTERCEPT';
    case 'buster':
      return left > 24 ? 'BOMBER INBOUND' : 'BOMB FALLING';
    case 'longsam':
      return t < 1.5 ? 'LAUNCH' : left > 3 ? 'CLIMBING TO TARGET' : 'INTERCEPT';
    default:
      return t < 5 ? 'LAUNCH' : left > 6 ? 'LOW CRUISE' : 'TERMINAL';
  }
}
