/**
 * Flies set manoeuvres without a picture and measures how smooth they are: the jet itself and what the pilot sees of it.
 * npm run feel
 */
import * as THREE from 'three';
import { FlightCameraRig } from '../../src/camera/FlightCameraRig';
import { PLAYABLE_AIRCRAFT } from '../../src/aircraft/AircraftRegistry';
import { F22FlightModel } from '../../src/physics/F22FlightModel';
import { ease, shape } from '../../src/controls/InputController';
import { AircraftId, ControlInputs } from '../../src/types/sim';

const DT = 1 / 60;
const none = (): ControlInputs => ({ pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleDirect: null, airbrake: false, fireGun: false, launchMissilePressed: false, deployCountermeasurePressed: false, cycleTargetPressed: false, mouseAimWorldDir: new THREE.Vector3(0, 0, -1), mouseActive: false, freeLookYaw: 0, freeLookPitch: 0 }) as ControlInputs;
const dir = (yaw: number, pitch: number): THREE.Vector3 => {
  const y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
  return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
};

interface Plan { name: string; sec: number; gust?: number; /** Yaw and pitch of the aim point in degrees. */ aim?: (t: number) => [number, number]; keys?: (t: number) => [pitch: number, roll: number, yaw?: number] }
export const PLANS: Plan[] = [
  { name: 'aim 3 right', sec: 8, aim: (t) => [t > 1 ? 3 : 0, 0] },
  { name: 'aim 15 right', sec: 8, aim: (t) => [t > 1 ? 15 : 0, 0] },
  { name: 'aim 60 right', sec: 12, aim: (t) => [t > 1 ? 60 : 0, 0] },
  { name: 'aim sweep 90 in 6 s', sec: 12, aim: (t) => [Math.min(90, Math.max(0, t - 1) * 15), 0] },
  { name: 'aim 10 up', sec: 8, aim: (t) => [0, t > 1 ? 10 : 0] },
  { name: 'aim 10 down', sec: 8, aim: (t) => [0, t > 1 ? -10 : 0] },
  { name: 'aim wander', sec: 14, aim: (t) => [6 * Math.sin(t * 0.9), 3 * Math.sin(t * 1.3)] },
  { name: 'gusts, hands still', sec: 14, gust: 3, aim: () => [0, 0] },
  { name: 'key tap roll', sec: 6, keys: (t) => [0, t > 1 && t < 1.2 ? 1 : 0] },
  { name: 'key roll 0.5 s', sec: 6, keys: (t) => [0, t > 1 && t < 1.5 ? 1 : 0] },
  { name: 'key turn', sec: 9, keys: (t) => [t > 1.7 && t < 5 ? 1 : 0, t > 1 && t < 1.45 ? 1 : t > 5.3 && t < 5.75 ? -1 : 0] },
  { name: 'key pull 1 s', sec: 7, keys: (t) => [t > 1 && t < 2 ? 1 : 0, 0] },
];

export function fly(id: AircraftId, plan: Plan, speed = 250) {
  const f = new F22FlightModel();
  f.applyAircraftSpec(id);
  f.resetSortie(new THREE.Vector3(0, 2500, 0), 0, speed);
  f.gustMps = plan.gust ?? 0;
  const rig = new FlightCameraRig(16 / 9);
  const c = none();
  const rows: Array<{ t: number; roll: number; rate: number; pitchRate: number; yawRate: number; g: number; head: number; pitch: number; alpha: number; camRoll: number; x: number; y: number; size: number; aimX: number; aimY: number }> = [];
  let p = 0, r = 0, y = 0;
  for (let i = 0; i < plan.sec / DT; i++) {
    const t = i * DT;
    if (plan.aim) { c.mouseActive = true; c.mouseAimWorldDir!.copy(dir(...plan.aim(t))); }
    if (plan.keys) { const k = plan.keys(t); c.pitch = shape((p = ease(p, k[0], DT))); c.roll = shape((r = ease(r, k[1], DT))); c.yaw = shape((y = ease(y, k[2] ?? 0, DT))); }
    f.step(DT, c, () => 0, -100);
    const s = f.state;
    rig.update(DT, s, 0, 0, t, null, null, PLAYABLE_AIRCRAFT[id], false, c.mouseActive ? c.mouseAimWorldDir : null);
    rig.camera.updateMatrixWorld();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.camera.quaternion);
    const at = s.position.clone().project(rig.camera);
    const aim = s.position.clone().addScaledVector(c.mouseAimWorldDir!, 1500).project(rig.camera);
    rows.push({ t, roll: s.rollDeg, rate: THREE.MathUtils.radToDeg(-s.angularVelocity.z), pitchRate: THREE.MathUtils.radToDeg(s.angularVelocity.x), yawRate: THREE.MathUtils.radToDeg(s.angularVelocity.y), g: s.gLoad, head: s.headingDeg > 180 ? s.headingDeg - 360 : s.headingDeg, pitch: s.pitchDeg, alpha: THREE.MathUtils.radToDeg(s.alphaRad), camRoll: -THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(right.y, -1, 1))), x: at.x, y: at.y, size: rig.camera.position.distanceTo(s.position), aimX: aim.x, aimY: aim.y });
  }
  return rows;
}
/** How often a line goes back on itself by more than `least`. */
export function swings(v: number[], least: number): number {
  let n = 0, way = 0, hi = v[0], lo = v[0];
  for (const q of v) {
    hi = Math.max(hi, q); lo = Math.min(lo, q);
    if (way >= 0 && q < hi - least) { if (way) n++; way = -1; lo = q; } else if (way <= 0 && q > lo + least) { if (way) n++; way = 1; hi = q; }
  }
  return n;
}
if (process.argv[2] === 'trace') {
  const [, , , id, name] = process.argv;
  fly(id as AircraftId, PLANS.find((q) => q.name === name)!).forEach((q, i) => i % 12 === 0 && console.log(Object.entries(q).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  ')));
} else if (process.argv[2] !== 'quiet') {
  for (const id of ((process.argv[2] ?? 'f22,rafale,su30') as string).split(',') as AircraftId[]) {
    console.log(`\n${id}`.padEnd(24), 'bank max/swings  overshoot  settle s | g max/min/swings | view roll max/rate/swings | jet on screen dx dy');
    for (const plan of PLANS) {
      const q = fly(id, plan), of = (k: keyof (typeof q)[0]) => q.map((w) => w[k]);
      const end = plan.aim?.(plan.sec)[0] ?? q.at(-1)!.head;
      const late = q.findLastIndex((w) => Math.abs(w.roll - q.at(-1)!.roll) > 3 || Math.abs(w.head - q.at(-1)!.head) > 1);
      const cr = of('camRoll'), rate = Math.max(...cr.slice(1).map((w, i) => Math.abs(w - cr[i]) / DT));
      const span = (v: number[]) => Math.max(...v) - Math.min(...v);
      console.log(plan.name.padEnd(23), `${Math.max(...of('roll').map(Math.abs)).toFixed(0)}/${swings(of('roll'), 1.5)}`.padEnd(16), (Math.max(...of('head')) - end).toFixed(1).padEnd(10), (late * DT).toFixed(1).padEnd(8), `${Math.max(...of('g')).toFixed(1)}/${Math.min(...of('g')).toFixed(1)}/${swings(of('g'), 0.3)}`.padEnd(17), `${Math.max(...cr.map(Math.abs)).toFixed(0)}/${rate.toFixed(0)}/${swings(cr, 1.5)}`.padEnd(27), span(of('x')).toFixed(2), span(of('y')).toFixed(2));
    }
  }
}
