/** Prints how smooth the flying is. npm run feel, or npm run feel -- trace f22 'aim 60 right' */
import { AircraftId } from '../../src/types/sim';
import { fly, PLANS, swings } from './feel';

const DT = 1 / 60;
if (process.argv[2] === 'trace') {
  const [, , , id, name] = process.argv;
  fly(id as AircraftId, PLANS.find((q) => q.name === name)!).forEach((q, i) => i % 12 === 0 && console.log(Object.entries(q).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  ')));
} else {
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
