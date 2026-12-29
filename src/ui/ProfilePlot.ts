import * as THREE from 'three';
import { arcPoint, BURN_SEC, fliesLow, isArc, phaseName, throughSpace, toOrbit } from '../combat/FlightProfile';
import type { Round } from '../combat/StrikeCommand';
import { STRIKES } from '../combat/StrikeCommand';
import type { TacticalDirector } from '../combat/TacticalDirector';

const FONT = '"Saira Semi Condensed", "Inter", -apple-system, sans-serif';
const N = 72;

interface Plan {
  flatM: number;
  /** Ground and planned height at even steps from the launcher to the target. */
  land: number[];
  path: Array<[gone: number, up: number]>;
  topM: number;
}

export const kmText = (m: number): string => (m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000).toString());

/** Speed as a real weapon of this class would show it: the game runs long flights faster than life. */
export function speedMps(r: Round): number {
  const real = throughSpace(r.kind) ? 7000 : toOrbit(r.kind) ? 4500 : r.kind === 'torpedo' ? 26 : r.kind === 'ballistic' || r.kind === 'tactical' ? 2100 : r.kind === 'longsam' ? 1500 : 900;
  return Math.min(real, r.speed);
}

const overTime = (r: Round): boolean => throughSpace(r.kind) || toOrbit(r.kind);

/** The side view of a strike: ground, planned path, how far it has come, and where enemy batteries can reach it. */
export class ProfilePlot {
  private readonly plans = new WeakMap<Round, Plan>();

  private plan(r: Round, ground: (x: number, z: number) => number): Plan {
    const old = this.plans.get(r);
    if (old) return old;
    const flatM = Math.max(1, Math.hypot(r.to.x - r.from.x, r.to.z - r.from.z));
    const at = (u: number): number => ground(THREE.MathUtils.lerp(r.from.x, r.to.x, u), THREE.MathUtils.lerp(r.from.z, r.to.z, u));
    const land = Array.from({ length: N + 1 }, (_, i) => at(i / N));
    const p = new THREE.Vector3();
    const path: Plan['path'] = [];
    for (let i = 0; i <= N * 2; i++) {
      const u = i / (N * 2);
      if (isArc(r.kind)) {
        arcPoint(r.kind, r.from, r.to, r.totalSec, u * r.totalSec, p);
        // Flights through space are drawn over time, or the long middle part would be squeezed into a spike.
        path.push([overTime(r) ? u * flatM : Math.hypot(p.x - r.from.x, p.z - r.from.z), p.y]);
      } else if (r.kind === 'buster') {
        const fall = 24 / r.totalSec;
        const k = Math.max(0, (u - 1 + fall) / fall);
        path.push([u * flatM, r.from.y + (r.to.y - r.from.y) * k * k]);
      } else if (r.kind === 'longsam') path.push([u * flatM, THREE.MathUtils.lerp(r.from.y, r.to.y, u)]);
      else if (r.kind === 'torpedo') path.push([u * flatM, r.to.y - 4]);
      else path.push([u * flatM, u < 0.02 ? THREE.MathUtils.lerp(r.from.y, r.from.y + 260, u / 0.02) : Math.max(...[0, 0.03, 0.06].map((a) => (u + a > 1 ? r.to.y : at(u + a)))) + 75 * (1 - Math.max(0, (u - 0.97) / 0.03))]);
    }
    const made = { flatM, land, path, topM: Math.max(...path.map((q) => q[1])) };
    this.plans.set(r, made);
    return made;
  }

  public draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: Round, combat: TacticalDirector, big: boolean): void {
    const ground = combat.strikes.heightAt;
    const plan = this.plan(r, ground);
    const low = Math.min(...plan.land) - 150;
    const span = Math.max(1500, plan.topM - low) * 1.12;
    const px = (gone: number): number => x + 6 + (gone / plan.flatM) * (w - 12);
    const py = (up: number): number => y + h - 4 - ((up - low) / span) * (h - 8);
    const hot = STRIKES[r.kind].nuclear ? '#ffb04a' : '#fff2b0';
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 11, 18, 0.62)';
    ctx.fillRect(x, y, w, h);
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Where enemy batteries can reach the path.
    if (STRIKES[r.kind].intercept > 0 && !r.hostile) {
      const lowFlier = fliesLow(r.kind);
      ctx.fillStyle = 'rgba(255, 90, 99, 0.16)';
      for (let i = 0; i < plan.path.length; i += 2) {
        const [gone, up] = plan.path[i];
        const u = gone / plan.flatM;
        const wx = THREE.MathUtils.lerp(r.from.x, r.to.x, u);
        const wz = THREE.MathUtils.lerp(r.from.z, r.to.z, u);
        const seen = combat.vectors.some((v) => v.alive && v.faction === 'hostile' && (v.kind === 'sam' || v.kind === 'shorad') && Math.hypot(v.position.x - wx, v.position.z - wz, v.position.y - up) < Math.min(combat.getEffectiveAdsRangeM(v), lowFlier ? 7500 : 13000));
        if (seen) ctx.fillRect(px(gone) - 1, y, (w / plan.path.length) * 2 + 1, h);
      }
    }

    ctx.beginPath();
    ctx.moveTo(px(0), y + h);
    plan.land.forEach((g, i) => ctx.lineTo(px((i / N) * plan.flatM), py(g)));
    ctx.lineTo(px(plan.flatM), y + h);
    ctx.fillStyle = 'rgba(148, 176, 168, 0.4)';
    ctx.fill();

    const line = (pts: Plan['path']): void => {
      ctx.beginPath();
      pts.forEach(([g, up], i) => (i ? ctx.lineTo(px(g), py(up)) : ctx.moveTo(px(g), py(up))));
      ctx.stroke();
    };
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(234, 243, 248, 0.55)';
    ctx.lineWidth = 1.2;
    line(plan.path);
    ctx.setLineDash([]);
    ctx.strokeStyle = hot;
    ctx.lineWidth = 2;
    const now: [number, number] = [overTime(r) ? Math.min(1, r.age / r.totalSec) * plan.flatM : Math.hypot(r.pos.x - r.from.x, r.pos.z - r.from.z), r.pos.y];
    line([...(overTime(r) ? plan.path.filter((q) => q[0] < now[0]) : r.track.map((p): [number, number] => [Math.hypot(p.x - r.from.x, p.z - r.from.z), p.y])), now]);
    ctx.fillStyle = hot;
    ctx.beginPath();
    ctx.arc(px(now[0]), py(now[1]), big ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();

    if (big) {
      ctx.font = `600 11px ${FONT}`;
      ctx.fillStyle = 'rgba(234, 243, 248, 0.85)';
      const mark = (t: number, text: string): void => {
        if (!isArc(r.kind)) return;
        const p = arcPoint(r.kind, r.from, r.to, r.totalSec, t);
        const mx = px(overTime(r) ? (t / r.totalSec) * plan.flatM : Math.hypot(p.x - r.from.x, p.z - r.from.z));
        const my = py(p.y);
        ctx.fillRect(mx - 2, my - 2, 4, 4);
        const right = mx < x + w * 0.62;
        ctx.textAlign = right ? 'left' : 'right';
        ctx.fillText(text, mx + (right ? 8 : -8), Math.max(y + 13, my + 4));
      };
      if (isArc(r.kind)) mark(BURN_SEC[r.kind], overTime(r) ? 'STAGE SEPARATION' : 'BURN-OUT');
      if (throughSpace(r.kind)) {
        mark(33, `HIGHEST POINT ${kmText(plan.topM)} KM`);
        mark(47, 'RE-ENTRY');
      } else if (r.kind === 'ballistic' || r.kind === 'tactical') mark(r.totalSec * 0.565, `HIGHEST POINT ${kmText(plan.topM)} KM`);
      else if (toOrbit(r.kind)) mark(r.totalSec, `ORBIT ${kmText(plan.topM)} KM`);
      // Space begins at 100 km.
      if (plan.topM > 110000) {
        ctx.strokeStyle = 'rgba(143, 216, 255, 0.4)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, py(100000));
        ctx.lineTo(x + w, py(100000));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(143, 216, 255, 0.8)';
        ctx.fillText('SPACE, 100 KM', x + w - 8, py(100000) - 5);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(234, 243, 248, 0.7)';
      ctx.fillText('LAUNCH', x + 8, y + h - 7);
      ctx.textAlign = 'right';
      ctx.fillText(`${r.target.label.slice(0, 26)}, ${kmText(plan.flatM)} KM`, x + w - 8, y + h - 7);
    }
    ctx.restore();
  }

  public phase(r: Round): string {
    if (r.dead) return r.outcome === 'lost' ? 'SHOT DOWN' : STRIKES[r.kind].nuclear ? 'DETONATION' : r.kind === 'asat' ? 'SATELLITE DESTROYED' : r.kind === 'satlaunch' ? 'IN ORBIT' : 'IMPACT';
    return phaseName(r.kind, r.age, r.totalSec);
  }
}
