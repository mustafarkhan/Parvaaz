import * as THREE from 'three';
import { AircraftId } from '../../src/types/sim';
import { attack, chase, Hand, Pilot, Row, steer, steerAndPull, thumb } from './attack';

const at = (yaw: number, pitch: number, far: number, alt: number): THREE.Vector3 => { const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180; return new THREE.Vector3(Math.sin(y) * Math.cos(p) * far, alt + Math.sin(p) * far, -Math.cos(y) * Math.cos(p) * far); };
const settle = (r: Row[], f: (q: Row) => boolean): string => { const i = r.findLastIndex((q) => !f(q)); return i >= r.length - 2 ? 'never' : (r[i + 1].t).toFixed(1); };
const F = (v: number, n = 1): string => v.toFixed(n);
const RUNS: Array<[string, Hand, Pilot, number, number, number, number, number, number]> = [
  // name, hand, pilot, yaw, pitch, distance, height, speed, seconds
  ['mouse 30 right', 'mouse', chase, 30, 0, 9000, 1500, 250, 9], ['mouse 60 right', 'mouse', chase, 60, 0, 12000, 1500, 250, 12], ['mouse 60 fast', 'mouse', chase, 60, 0, 16000, 1500, 330, 12], ['mouse 8 right', 'mouse', chase, 8, 0, 9000, 1500, 250, 7],
  ['mouse dive 15', 'mouse', chase, 0, -15, 7000, 2000, 260, 8], ['mouse dive 30', 'mouse', chase, 0, -30, 6000, 3200, 260, 8], ['mouse dive 45', 'mouse', chase, 0, -45, 6000, 4500, 260, 9], ['mouse dive 30 +20', 'mouse', chase, 20, -30, 6000, 3200, 260, 8],
  ['keys D only 30', 'keys', steer, 30, 0, 9000, 1500, 250, 10], ['keys D only 60', 'keys', steer, 60, 0, 12000, 1500, 250, 14], ['keys D+S 60', 'keys', steerAndPull, 60, 0, 12000, 1500, 250, 12], ['pad 60', 'pad', thumb, 60, 0, 12000, 1500, 250, 12],
  ['keys dive 15', 'keys', chase, 0, -15, 7000, 2000, 260, 8], ['keys dive 30', 'keys', chase, 0, -30, 6000, 3200, 260, 8], ['keys dive 30 +20', 'keys', chase, 20, -30, 6000, 3200, 260, 10], ['pad dive 30', 'pad', thumb, 0, -30, 6000, 3200, 260, 8], ['pad dive 30 +20', 'pad', thumb, 20, -30, 6000, 3200, 260, 10],
];
const ids = (process.argv[2] ?? 'jf17,su30,f22').split(',') as AircraftId[];
if (process.argv[3]) attackTrace(ids[0], process.argv[3]);
else for (const id of ids) {
  console.log(`\n${id.padEnd(20)} nose<2 at  path<2 at | most past nose/path | height lost | bank max, at end | g`);
  for (const [name, hand, pilot, yaw, pitch, far, alt, speed, sec] of RUNS) {
    const r = attack(id, hand, pilot, at(yaw, pitch, far, alt), { sec, alt, speed });
    const past = (k: 'side' | 'pathSide'): number => (yaw ? Math.max(0, ...r.map((q) => -q[k])) : Math.max(...r.map((q) => Math.abs(q[k]))));
    const e = r.at(-1)!;
    console.log(name.padEnd(20), settle(r, (q) => Math.hypot(q.side, q.up) < 2).padEnd(10), settle(r, (q) => Math.hypot(q.pathSide, q.pathUp) < 2).padEnd(10), `${F(past('side'))} / ${F(past('pathSide'))}`.padEnd(18), F(alt - Math.min(...r.map((q) => q.alt)), 0).padEnd(8), `${F(Math.max(...r.map((q) => Math.abs(q.bank))), 0)}, ${F(e.bank, 0)}`.padEnd(12), `${F(Math.max(...r.map((q) => q.g)))} ${F(Math.min(...r.map((q) => q.g)))}`, ` end side ${F(e.pathSide)} up ${F(e.pathUp)}`);
  }
}
function attackTrace(id: AircraftId, name: string): void {
  const [, hand, pilot, yaw, pitch, far, alt, speed, sec] = RUNS.find((q) => q[0] === name)!;
  attack(id, hand, pilot, at(yaw, pitch, far, alt), { sec, alt, speed }).forEach((q, i) => i % 15 === 0 && console.log(Object.entries(q).map(([k, v]) => `${k} ${F(v)}`).join('  ')));
}
