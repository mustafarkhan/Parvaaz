/** The jet must move smoothly under the mouse and the keys, and the view must not rock with it. */
import { fly, PLANS, swings } from '../tools/flight/feel';
import * as THREE from 'three';
import { attack, chase, Hand, Pilot, steer, thumb } from '../tools/flight/attack';
import { AircraftId } from '../src/types/sim';

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, detail = ''): void => {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label}${detail ? ` (${detail})` : ''}`);
};
const plan = (name: string) => PLANS.find((p) => p.name === name)!;
const most = (v: number[]): number => Math.max(...v.map(Math.abs));

for (const id of ['f22', 'rafale', 'j10c', 'a10', 'b52'] as AircraftId[]) {
  const small = fly(id, plan('aim 3 right'));
  check(most(small.map((r) => r.roll)) < 40, `${id}: a small mouse correction is a small bank`, `${most(small.map((r) => r.roll)).toFixed(0)}°`);
  const turn = fly(id, plan('aim 60 right'), id === 'a10' || id === 'b52' ? 185 : 250);
  const bank = turn.map((r) => r.roll);
  check(swings(bank, 3) <= 1 && Math.min(...bank) > -5, `${id}: a turn is one roll in and one roll out`, `${swings(bank, 3)} changes of direction`);
  check(Math.max(...turn.map((r) => r.head)) < 62 && Math.abs(turn.at(-1)!.head - 60) < 1.5, `${id}: it stops on the aim point without swinging past`, `ends at ${turn.at(-1)!.head.toFixed(1)}°`);
  check(most(turn.map((r) => r.camRoll)) < 22, `${id}: the horizon stays nearly level under the mouse`, `${most(turn.map((r) => r.camRoll)).toFixed(0)}°`);
  const wander = fly(id, plan('aim wander'));
  check(most(wander.map((r) => r.roll)) < 80, `${id}: a wandering hand never rolls it over`, `${most(wander.map((r) => r.roll)).toFixed(0)}°`);
  const pull = fly(id, plan('key pull 1 s'));
  const top = Math.max(...pull.map((r) => r.pitch));
  check(top - pull.at(-1)!.pitch < 1.2 && Math.min(...pull.slice(120).map((r) => r.g)) > 0.6, `${id}: after a pull the nose stays where it was let go`, `drops ${(top - pull.at(-1)!.pitch).toFixed(1)}°`);
  const tap = fly(id, plan('key tap roll'));
  check(most(tap.map((r) => r.roll)) < 14, `${id}: a tap on a roll key is a nudge`, `${most(tap.map((r) => r.roll)).toFixed(0)}°`);
}
for (const id of ['f22', 'b52'] as AircraftId[]) {
  const gust = fly(id, plan('gusts, hands still'));
  check(most(gust.map((r) => r.camRoll)) < 4, `${id}: gusts do not rock the view`, `${most(gust.map((r) => r.camRoll)).toFixed(1)}°`);
}

// Pointing at something and getting there, the way a player does it: late by a fifth of a second and never exact.
const at = (yaw: number, pitch: number, far: number, alt: number): THREE.Vector3 => {
  const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(y) * Math.cos(p) * far, alt + Math.sin(p) * far, -Math.cos(y) * Math.cos(p) * far);
};
const hands: Array<[Hand, Pilot]> = [['mouse', chase], ['keys', chase], ['pad', thumb]];
for (const id of ['jf17', 'f16', 'su30', 'rafale', 'f22', 'a10', 'b52'] as AircraftId[]) {
  const heavy = id === 'b52';
  for (const [hand, pilot] of hands) {
    for (const speed of heavy ? [230] : [200, 320]) {
      const turn = attack(id, hand, hand === 'keys' ? steer : pilot, at(60, 0, 15000, 1500), { sec: 10, alt: 1500, speed });
      const past = Math.max(...turn.map((r) => -r.pathSide)), off = Math.max(...turn.slice(-60).map((r) => Math.abs(r.pathSide)));
      check(past < 3 && off < 3, `${id}, ${hand}, ${speed} m/s: turns onto a target and stays there`, `${past.toFixed(1)}° past it, ${off.toFixed(1)}° off at the end`);
      check(Math.min(...turn.map((r) => r.alt)) > 1440 && Math.max(...turn.map((r) => r.alt)) < 1600, `${id}, ${hand}, ${speed} m/s: a turn keeps its height`, `${(Math.min(...turn.map((r) => r.alt)) - 1500).toFixed(0)} to ${(Math.max(...turn.map((r) => r.alt)) - 1500).toFixed(0)} m`);
      for (const [yaw, pitch] of [[0, -15], [0, -30], [20, -30], [40, -20]]) {
        const dive = attack(id, hand, pilot, at(yaw, pitch, 9000, 5000), { sec: heavy ? 13 : 10, alt: 5000, speed });
        const on = dive.findIndex((r) => Math.hypot(r.pathSide * Math.cos((r.climb * Math.PI) / 180), r.pathUp) < 4), end = Math.max(...dive.slice(-60).map((r) => Math.hypot(r.pathSide * Math.cos((r.climb * Math.PI) / 180), r.pathUp)));
        check(on > 0 && on / 60 < (heavy ? 11 : 8) && end < 4.5, `${id}, ${hand}, ${speed} m/s: dives at a target ${-pitch}° down and ${yaw}° to the side`, `on it after ${(on / 60).toFixed(1)} s, ${end.toFixed(1)}° off at the end`);
      }
    }
  }
  const out = attack(id, 'keys', (n) => ({ x: 0, y: n.t < 5 ? (n.climb > -28 ? -1 : 0) : n.climb < 3 ? 1 : 0 }), at(0, -30, 20000, 6000), { sec: 14, alt: 6000, speed: 240 });
  const level = out.findIndex((r) => r.t > 5 && r.climb > 0);
  check(level > 0 && out[level].t - 5 < 6.5, `${id}: pulls out of a 30° dive`, `${(out[level]?.t - 5).toFixed(1)} s, ${(out[300].alt - out[Math.max(0, level)].alt).toFixed(0)} m`);
  check(Math.max(...out.map((r) => Math.abs(r.bank))) < 3 && Math.max(...out.map((r) => Math.abs(r.heading))) < 1, `${id}: a dive and pull-out stays straight`);
}
console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
process.exit(failed ? 1 : 0);
