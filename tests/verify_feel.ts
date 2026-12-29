/** The jet must move smoothly under the mouse and the keys, and the view must not rock with it. */
import { fly, PLANS, swings } from '../tools/flight/feel';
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
console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
process.exit(failed ? 1 : 0);
