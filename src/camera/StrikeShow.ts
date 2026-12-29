import * as THREE from 'three';
import { fromBelow, throughSpace } from '../combat/FlightProfile';
import type { Round } from '../combat/StrikeCommand';
import type { MunitionEntity, StrikeId, VectorEntity } from '../types/sim';

export type ShowMode = 'all' | 'mine' | 'off';
export const SHOW_MODES: Record<ShowMode, { label: string; summary: string }> = {
  all: { label: 'EVERY STRIKE', summary: 'The camera shows the launch and the impact of every strike, yours and theirs, whenever your jet is safe.' },
  mine: { label: 'ONLY MINE', summary: 'The camera shows the strikes you order. Watch the others with [L].' },
  off: { label: 'ONLY WITH [L]', summary: 'You stay in your jet. Press [L] to watch a strike.' },
};

/** Seconds of the launch that are always shown, and how long before the impact the camera is there. */
export const LAUNCH_VIEW_SEC = 11;
export const IMPACT_VIEW_SEC = 7;
/** Pause between two views of the smaller missiles that units on the field fire by themselves. */
const REST_SEC = 45;
const G = 9.81;

interface Shown {
  launch: boolean;
  impact: boolean;
}

export type Cue = { watch: Round } | 'leave' | null;

/** Decides which strike the camera shows. It wants the launch and the impact of each, and skips the long way between. */
export class StrikeShow {
  public mode: ShowMode = 'all';
  /** Ballistic missiles, sea skimmers and torpedoes that units fired, in the form the camera follows. */
  public readonly shadows: Round[] = [];
  private readonly shown = new Map<string, Shown>();
  private restSec = 0;
  /** The pilot took back the controls and wants to be left alone for a moment. */
  private handsOnSec = 0;

  public reset(): void {
    this.shadows.length = 0;
    this.shown.clear();
    this.restSec = 0;
    this.handsOnSec = 0;
  }

  /** The pilot moved the stick. */
  public touch(): void {
    this.handsOnSec = 4;
  }

  /** Follows the missiles that units fire outside of strike command. */
  public track(munitions: MunitionEntity[], units: VectorEntity[], heightAt: (x: number, z: number) => number, dt: number): void {
    this.restSec = Math.max(0, this.restSec - dt);
    this.handsOnSec = Math.max(0, this.handsOnSec - dt);
    for (const m of munitions) {
      const kind = shadowKind(m);
      if (!kind || this.shadows.some((r) => r.id === m.id)) continue;
      const from = units.find((v) => v.id === m.ownerId);
      const at = units.find((v) => v.id === m.targetId);
      const what = kind === 'torpedo' ? 'TORPEDO' : kind === 'antiship' ? 'SEA SKIMMER' : 'BALLISTIC MISSILE';
      const r: Round = {
        id: m.id, kind, hostile: m.faction === 'hostile', name: kind === 'ballistic' && from ? from.typeLabel.replace(/ (MISSILE )?(LAUNCHER|SILO)/, '') : what,
        target: { id: at?.id ?? 'ground', label: at?.typeLabel ?? 'OUR POSITIONS', position: at?.position ?? m.position.clone(), unit: at },
        from: m.position.clone(), to: at?.position.clone() ?? m.position.clone(), pos: m.position.clone(), prev: m.position.clone(),
        mesh: null, age: m.age, totalSec: 60, tried: new Set(), dead: false, plume: null, stage: null, track: [], speed: 0,
      };
      if (kind === 'ballistic') {
        // Where and when it comes down follows from its launch alone.
        const p = m.position.clone();
        let t = 0;
        while (t < 200 && (t < 2 || p.y > heightAt(p.x, p.z))) {
          t += 0.1;
          p.copy(m.position).addScaledVector(m.velocity, t).setY(m.position.y + m.velocity.y * t - 0.5 * G * t * t);
        }
        r.to.copy(p);
        r.totalSec = m.age + t;
      }
      this.shadows.push(r);
    }
    for (const r of this.shadows) {
      if (r.dead) continue;
      const m = munitions.find((q) => q.id === r.id && q.alive);
      if (!m) {
        r.dead = true;
        r.outcome = Math.hypot(r.pos.x - r.to.x, r.pos.z - r.to.z) < 260 && r.pos.y - r.to.y < 400 ? 'hit' : 'lost';
        continue;
      }
      r.prev.copy(r.pos);
      r.pos.copy(m.position);
      r.age = m.age;
      r.speed = m.velocity.length();
      if (r.track.length < 400 && r.age > r.track.length * 0.3) r.track.push(r.pos.clone());
      if (r.kind === 'ballistic') continue;
      if (r.target.unit?.alive) r.to.copy(r.target.unit.position);
      r.totalSec = r.age + r.pos.distanceTo(r.to) / Math.max(r.kind === 'torpedo' ? 20 : 150, r.speed);
    }
  }

  /** What the camera should do now. `safe` says whether the jet can be left alone. */
  public cue(rounds: Round[], now: Round | null, safe: boolean): Cue {
    const left = (r: Round): number => Math.min(r.totalSec, r.endsAt ?? Infinity) - r.age;
    // What the camera sees has been shown, however it got there.
    if (now) {
      const s = this.note(now);
      if (now.age < LAUNCH_VIEW_SEC) s.launch = true;
      if (now.dead || left(now) < IMPACT_VIEW_SEC) s.impact = true;
      if (this.isShadow(now)) this.restSec = REST_SEC;
    }
    for (let i = this.shadows.length - 1; i >= 0; i--) if (this.shadows[i].dead && this.shadows[i] !== now) this.shadows.splice(i, 1);
    if (this.mode === 'off') return null;
    const ending = now && (now.dead || left(now) < IMPACT_VIEW_SEC + 4);
    if (ending || (now && now.age < 6) || (!now && (!safe || this.handsOnSec > 0))) return null;
    const all = [...rounds, ...this.shadows].filter((r) => !r.dead && !r.wing && r !== now && (this.mode === 'all' || !r.hostile) && (!this.isShadow(r) || this.mode === 'all'));
    // An impact cannot wait. Of two, the bigger weapon goes first.
    const falling = all.filter((r) => left(r) < IMPACT_VIEW_SEC && left(r) > 0.4 && !this.note(r).impact && (!this.isShadow(r) || this.note(r).launch)).sort((a, b) => weight(b) - weight(a))[0];
    if (falling) return { watch: falling };
    if (now && now.age < LAUNCH_VIEW_SEC) return null;
    const rising = all.filter((r) => r.age >= 0 && r.age < 6 && !this.note(r).launch && (!this.isShadow(r) || this.restSec <= 0)).sort((a, b) => weight(b) - weight(a))[0];
    if (rising) return { watch: rising };
    // Their missiles are followed off the pad. Then the pilot has the jet back until the impact.
    if (now?.hostile && left(now) > IMPACT_VIEW_SEC + 5) return 'leave';
    return null;
  }

  private note(r: Round): Shown {
    let s = this.shown.get(r.id);
    if (!s) this.shown.set(r.id, (s = { launch: false, impact: false }));
    return s;
  }

  private isShadow(r: Round): boolean {
    return this.shadows.includes(r);
  }
}

function shadowKind(m: MunitionEntity): Extract<StrikeId, 'ballistic' | 'antiship' | 'torpedo'> | null {
  if (!m.alive) return null;
  if (m.kind === 'BALLISTIC') return 'ballistic';
  if (m.kind === 'AGM65' && m.id.startsWith('hasm_')) return 'antiship';
  return m.kind === 'TORPEDO' && m.ownerId !== 'player' && m.targetId ? 'torpedo' : null;
}

const weight = (r: Round): number => (throughSpace(r.kind) ? 4 : r.kind === 'tactical' ? 3 : r.kind === 'asat' ? 2 : 1) + (fromBelow(r.kind) ? 0.3 : 0) + (r.hostile ? 0 : 0.5);
