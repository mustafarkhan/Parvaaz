import * as THREE from 'three';
import { FlightState, StructureType, VectorEntity } from '../types/sim';
import type { TacticalDirector } from './TacticalDirector';

export type CyberOpId = 'command' | 'radar' | 'space' | 'sabotage';

interface CyberOp {
  label: string;
  what: string;
  cost: number;
  /** Seconds until the way in is open. */
  breachSec: number;
  /** Seconds the effect lasts. */
  lastsSec: number;
  /** Noise it makes on the enemy's network, out of 100. */
  noise: number;
}

/** A board-game model of cyber war: points, time, noise and effects. Nothing here resembles a real technique. */
export const CYBER_OPS: Record<CyberOpId, CyberOp> = {
  command: { label: 'CUT COMMAND NETWORK', what: 'Every battery fights alone', cost: 2, breachSec: 12, lastsSec: 45, noise: 32 },
  radar: { label: 'BLIND THE RADARS', what: 'Ground radars go dark', cost: 3, breachSec: 14, lastsSec: 18, noise: 45 },
  space: { label: 'JAM THE SATELLITE LINK', what: 'Their satellite sees nothing', cost: 1, breachSec: 8, lastsSec: 75, noise: 20 },
  sabotage: { label: 'SABOTAGE', what: 'Wrecks a building for good', cost: 3, breachSec: 34, lastsSec: 0, noise: 55 },
};

export const RELAY_M = 22000;
const MOST_POINTS = 6;
const POINT_EVERY_SEC = 38;
const LOCKED_OUT_SEC = 45;
const WARNING_SEC = 12;
const DENIED_SEC = 25;
const INTRUSIONS = [
  { role: 'SATCOM', name: 'your data link', loss: 'The radar plane can no longer share its picture beyond the horizon.' },
  { role: 'GNSS', name: 'your satellite navigation', loss: 'Satellite-guided weapons will miss.' },
  { role: 'SBIRS', name: 'your launch warning', loss: 'You will not be told of missile launches early.' },
] as const;

/**
 * The cyber cell. It earns points over time and spends them on attacks that switch parts of the enemy off for a while.
 * Attacks make noise; too much and the enemy finds the cell. The enemy attacks back, and has to be answered in time.
 */
export class CyberOps {
  public active = false;
  public points = 0;
  /** How close the enemy is to finding the cell, 0 to 100. */
  public trace = 0;
  public selected: CyberOpId = 'command';
  public running: { id: CyberOpId; leftSec: number; target: VectorEntity | null } | null = null;
  public lockedOutSec = 0;
  /** The enemy is inside: answer before the time runs out. */
  public intrusion: { index: number; leftSec: number } | null = null;
  /** The jet is too far from the building it carries the signal to. */
  public outOfReach = false;
  public onBeep?: (good: boolean) => void;
  private nextPointSec = POINT_EVERY_SEC;
  private nextIntrusionSec = 80;
  private intrusions = 0;
  private sabotage: StructureType[] = [];

  constructor(private readonly d: TacticalDirector) {}

  /** `bonus` is what earlier victories on the cyber front are worth. */
  public reset(bonus = 0): void {
    const m = this.d.activeScenario;
    this.active = m.war === 'indopak';
    this.points = Math.min(MOST_POINTS, (m.cyber?.points ?? 2) + bonus);
    this.sabotage = m.cyber?.sabotage ?? [];
    this.selected = this.sabotage.length ? 'sabotage' : 'command';
    this.trace = this.lockedOutSec = this.intrusions = 0;
    this.running = this.intrusion = null;
    this.outOfReach = false;
    this.nextPointSec = POINT_EVERY_SEC;
    this.nextIntrusionSec = 80;
  }

  public get available(): CyberOpId[] {
    return (Object.keys(CYBER_OPS) as CyberOpId[]).filter((id) => id !== 'sabotage' || this.nextTarget() !== null);
  }

  public cycle(): void {
    if (!this.active) return;
    const list = this.available;
    this.selected = list[(list.indexOf(this.selected) + 1) % list.length];
    this.onBeep?.(true);
  }

  /** One key does the urgent thing: it throws an intruder out, and otherwise starts the chosen attack. */
  public act(): 'defended' | 'started' | 'refused' {
    if (!this.active) return 'refused';
    if (this.intrusion) {
      const { name } = INTRUSIONS[this.intrusion.index];
      this.intrusion = null;
      this.points = Math.min(MOST_POINTS, this.points + 1);
      this.say(`Intruder thrown out of ${name}. We learned something from it.`, 'info');
      this.onBeep?.(true);
      return 'defended';
    }
    const op = CYBER_OPS[this.selected];
    const target = this.selected === 'sabotage' ? this.nextTarget() : null;
    const why =
      this.lockedOutSec > 0 ? `We are locked out for ${Math.ceil(this.lockedOutSec)} seconds.`
      : this.running ? 'One attack at a time.'
      : this.selected === 'sabotage' && !target ? 'There is nothing left to sabotage.'
      : this.points < op.cost ? `That takes ${op.cost} points and we have ${this.points}.`
      : '';
    if (why) {
      this.say(why, 'warn');
      this.onBeep?.(false);
      return 'refused';
    }
    this.points -= op.cost;
    this.running = { id: this.selected, leftSec: op.breachSec, target };
    this.say(target ? `Going in at the ${target.typeLabel.toLowerCase()}. Stay within ${RELAY_M / 1000} km of it.` : `${op.label}: ${op.breachSec} seconds.`, 'info');
    this.onBeep?.(true);
    return 'started';
  }

  public step(dt: number, player: Pick<FlightState, 'position'>): void {
    if (!this.active || this.d.missionWon || this.d.missionLost) return;
    this.d.structures.tickCuts(dt);
    this.trace = Math.max(0, this.trace - dt * 0.55);
    this.lockedOutSec = Math.max(0, this.lockedOutSec - dt);
    this.nextPointSec -= dt;
    if (this.nextPointSec <= 0) {
      this.nextPointSec = POINT_EVERY_SEC;
      this.points = Math.min(MOST_POINTS, this.points + 1);
    }
    // Another weapon may have finished the last building.
    if (!this.available.includes(this.selected)) this.selected = 'command';
    this.advance(dt, player.position);
    this.defend(dt);
  }

  /** Metres from the jet to the building of the attack that is running or chosen. */
  public reachTo(at: THREE.Vector3): number | null {
    const t = this.running?.target ?? (this.selected === 'sabotage' ? this.nextTarget() : null);
    return t ? Math.hypot(t.position.x - at.x, t.position.z - at.z) : null;
  }

  /** The building this phase is about comes first. */
  public nextTarget(): VectorEntity | null {
    const standing = this.d.vectors.filter((v) => v.alive && v.structure && this.sabotage.includes(v.structure));
    return standing.find((v) => v.objective) ?? standing[0] ?? null;
  }

  private advance(dt: number, at: THREE.Vector3): void {
    const r = this.running;
    this.outOfReach = false;
    if (!r) return;
    if (r.target && !r.target.alive) {
      this.running = null;
      return;
    }
    if (r.target && (this.reachTo(at) ?? 0) > RELAY_M) {
      this.outOfReach = true;
      return;
    }
    r.leftSec -= dt;
    if (r.leftSec > 0) return;
    this.running = null;
    this.succeed(r.id, r.target, at);
    this.trace += CYBER_OPS[r.id].noise;
    if (this.trace >= 100) {
      this.trace = 40;
      this.points = Math.max(0, this.points - 2);
      this.lockedOutSec = LOCKED_OUT_SEC;
      this.say('They have traced us. We are off the network until we find another way in.', 'alert');
      this.onBeep?.(false);
    }
  }

  private succeed(id: CyberOpId, target: VectorEntity | null, at: THREE.Vector3): void {
    const { lastsSec } = CYBER_OPS[id];
    if (id === 'command') {
      this.d.structures.cutOff('command', lastsSec);
      this.say(`Their command network is down for ${lastsSec} seconds. Every battery is on its own.`, 'kill');
    } else if (id === 'radar') {
      let n = 0;
      for (const v of this.d.vectors) {
        if (!v.alive || v.faction !== 'hostile' || v.isNaval || (v.kind !== 'sam' && v.kind !== 'shorad')) continue;
        v.radarSilentSec = Math.max(v.radarSilentSec ?? 0, lastsSec);
        n++;
      }
      this.d.structures.cutOff('radar', lastsSec);
      this.say(n ? `${n} batteries are dark for ${lastsSec} seconds. Go now.` : 'Their warning radar is dark. There is no battery to blind.', 'kill');
    } else if (id === 'space') {
      for (const s of this.d.space.satellites) if (s.side === 'hostile') s.deniedSec = Math.max(s.deniedSec, lastsSec);
      this.d.structures.cutOff('uplink', lastsSec);
      this.say(`Their satellite link is jammed for ${lastsSec} seconds.`, 'kill');
    } else if (target) {
      this.say(`We are in. The ${target.typeLabel.toLowerCase()} is tearing itself apart.`, 'kill');
      this.d.damageVector(target, 1e6, at, 'CYBER ATTACK', true);
    }
    this.onBeep?.(true);
  }

  private defend(dt: number): void {
    if (this.intrusion) {
      this.intrusion.leftSec -= dt;
      if (this.intrusion.leftSec > 0) return;
      const { role, name, loss } = INTRUSIONS[this.intrusion.index];
      this.intrusion = null;
      this.d.space.deny(role, DENIED_SEC);
      this.say(`We have lost ${name} for ${DENIED_SEC} seconds. ${loss}`, 'alert');
      this.onBeep?.(false);
      return;
    }
    // Their attacks are run from the command centre.
    if (this.d.structures.isLost('command')) return;
    this.nextIntrusionSec -= dt;
    if (this.nextIntrusionSec > 0) return;
    this.nextIntrusionSec = 95 + (this.intrusions % 3) * 20;
    this.intrusion = { index: this.intrusions++ % INTRUSIONS.length, leftSec: WARNING_SEC };
    this.say(`Intruder in ${INTRUSIONS[this.intrusion.index].name}! Press [=] within ${WARNING_SEC} seconds.`, 'alert');
    this.onBeep?.(false);
  }

  private say(text: string, level: 'info' | 'warn' | 'alert' | 'kill'): void {
    this.d.pushRadio('CYBER CELL', `<< ${text} >>`, level, 'CYBER');
  }
}
