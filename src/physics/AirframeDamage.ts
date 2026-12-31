import * as THREE from 'three';
import { AircraftId, FlightState } from '../types/sim';

/** Health of each system, 1 is new and 0 is gone. */
export interface AirframeDamage {
  engine: number;
  controls: number;
  leftWing: number;
  rightWing: number;
  radar: number;
  /** Fuel lost through holes, kg per second. */
  leakKgS: number;
  /** Seconds of fire left. Idling the engine starves it sooner. */
  fireSec: number;
  /** Messages for the pilot, collected by the combat director. */
  events: string[];
}

export const newAirframe = (): AirframeDamage => ({
  engine: 1,
  controls: 1,
  leftWing: 1,
  rightWing: 1,
  radar: 1,
  leakKgS: 0,
  fireSec: 0,
  events: [],
});

const SINGLE_ENGINE = new Set<AircraftId>(['f16', 'f35', 'j10c', 'jf17', 'gripen', 'mirage2000', 'mirage5', 'ldmf']);

type System = 'engine' | 'controls' | 'leftWing' | 'rightWing' | 'radar';
const NAMES: Record<System, string> = {
  engine: 'Engine',
  controls: 'Hydraulics',
  leftWing: 'Left wing',
  rightWing: 'Right wing',
  radar: 'Radar',
};

/**
 * Takes hit points and breaks what is nearest the burst: engines and tail controls from behind,
 * the wing on that side, the radar from ahead.
 */
export function hitAirframe(s: FlightState, jet: AircraftId, from: THREE.Vector3, damage: number, systems: number): void {
  s.hp = Math.max(0, s.hp - damage);
  const d = s.damage;
  const local = from.clone().sub(s.position).applyQuaternion(s.quaternion.clone().invert()).normalize();
  const weight: Record<System, number> = {
    engine: 0.25 + Math.max(0, local.z) * 1.3,
    controls: 0.2 + Math.max(0, local.z) * 0.7,
    leftWing: 0.2 + Math.max(0, -local.x) * 1.3,
    rightWing: 0.2 + Math.max(0, local.x) * 1.3,
    radar: 0.1 + Math.max(0, -local.z) * 1.1,
  };
  const severity = (damage / s.maxHp) * systems;
  const order = (Object.keys(weight) as System[])
    .map((k) => ({ k, w: weight[k] * (0.35 + Math.random()) }))
    .sort((a, b) => b.w - a.w);
  const hurt = (k: System, amount: number) => {
    const before = d[k];
    // One burst rarely takes both engines of a twin.
    const cap = k === 'engine' && !SINGLE_ENGINE.has(jet) ? 0.5 : 1;
    d[k] = Math.max(0, d[k] - Math.min(cap, amount));
    if (before > 0.75 && d[k] <= 0.75) d.events.push(`${NAMES[k]} damaged`);
    if (before > 0.2 && d[k] <= 0.2) d.events.push(`${NAMES[k]} failed`);
  };
  hurt(order[0].k, severity * (0.7 + Math.random() * 0.6));
  hurt(order[1].k, severity * 0.45);
  if (severity > 0.12 && Math.random() < severity * 0.8) {
    if (d.leakKgS === 0) d.events.push('Fuel leak');
    d.leakKgS = Math.min(30, d.leakKgS + 25 * severity);
  }
  if (severity > 0.2 && Math.random() < severity * (order[0].k === 'engine' ? 1 : 0.35)) {
    if (d.fireSec <= 0) d.events.push('Engine fire! Throttle back to put it out');
    d.fireSec = 14;
  }
}

/** Fire, fuel loss and structural overload between hits. */
export function stepAirframe(s: FlightState, dt: number, overstress: boolean): void {
  const d = s.damage;
  if (d.leakKgS > 0) s.fuelKg = Math.max(0, s.fuelKg - d.leakKgS * dt);
  if (d.fireSec > 0 && s.hp > 0) {
    d.fireSec -= dt * (s.throttle < 0.4 ? 3.5 : 1);
    s.hp = Math.max(0, s.hp - s.maxHp * 0.016 * dt);
    d.engine = Math.max(0, d.engine - 0.02 * dt);
    if (d.fireSec <= 0) d.events.push('Fire is out');
  }
  if (!overstress) return;
  const limit = 4.5 + 5.7 * Math.min(d.leftWing, d.rightWing);
  const excess = s.gLoad - limit;
  if (excess > 0) {
    const side = d.leftWing <= d.rightWing ? 'leftWing' : 'rightWing';
    const before = d[side];
    d[side] = Math.max(0, d[side] - excess * 0.09 * dt);
    s.hp = Math.max(0, s.hp - excess * 4 * dt);
    if (before > 0.75 && d[side] <= 0.75) d.events.push('Airframe overstressed. Ease the turn');
  }
}

/** Broken systems, worst first, for the head-up display and the cockpit. */
export function damageReport(d: AirframeDamage): Array<{ label: string; level: number }> {
  const rows = [
    { label: 'ENGINE', level: d.engine },
    { label: 'HYDRAULICS', level: d.controls },
    { label: 'LEFT WING', level: d.leftWing },
    { label: 'RIGHT WING', level: d.rightWing },
    { label: 'RADAR', level: d.radar },
  ].filter((r) => r.level < 0.9);
  if (d.leakKgS > 0) rows.push({ label: 'FUEL LEAK', level: 0.4 });
  if (d.fireSec > 0) rows.push({ label: 'FIRE: THROTTLE BACK', level: 0 });
  return rows.sort((a, b) => a.level - b.level);
}
