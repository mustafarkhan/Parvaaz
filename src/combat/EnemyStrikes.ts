import * as THREE from 'three';
import { EnemyStrikePlan, StrikeId, VectorEntity } from '../types/sim';
import { isWarSide } from './Blocs';
import type { SatelliteRole } from './SpaceLayer';
import type { StrikeCommand, StrikeTarget } from './StrikeCommand';
import type { TacticalDirector } from './TacticalDirector';

interface Running {
  plan: EnemyStrikePlan;
  inSec: number;
  left: number;
  /** Something that can fire it has stood on the field, so its loss means the end of the strikes. */
  seen: boolean;
  warned: boolean;
}

/** Seconds between the player's nuclear strike and the answer leaving the ground. */
export const ANSWER_SEC = 45;
const MOST_ANSWERS = 3;
const LONGEST_WAIT_SEC = 45;
/** What the enemy goes for in orbit, most painful loss first, and what each one costs. */
const EYES: Array<[SatelliteRole, string]> = [
  ['GNSS', 'Satellite-guided bombs will miss by 70 metres'],
  ['SATCOM', 'Far from the radar plane you lose its picture'],
  ['ISR', 'No more target photographs'],
  ['SBIRS', 'We will see their launches late'],
];

/** The strikes the enemy calls in: on the mission's own timetable, and as an answer to a nuclear weapon. */
export class EnemyStrikes {
  private running: Running[] = [];
  private stage = 0;
  private turn = 0;
  private answers = 0;

  constructor(private readonly d: TacticalDirector, private readonly s: StrikeCommand) {}

  public reset(): void {
    this.running = [];
    this.stage = 0;
    this.turn = 0;
    this.answers = 0;
  }

  /** Called when a mission starts. */
  public plan(): void {
    this.reset();
    this.enter(0);
  }

  private enter(stage: number): void {
    this.stage = stage;
    for (const plan of this.d.activeScenario.enemyStrikes ?? []) if ((plan.stage ?? 0) === stage) this.add(plan);
  }

  private add(plan: EnemyStrikePlan): void {
    this.running.push({ plan, inSec: plan.atSec, left: plan.count ?? 1, seen: false, warned: false });
  }

  /** Strikes still to come, for the briefing line on the HUD. */
  public get coming(): Array<{ kind: StrikeId; inSec: number }> {
    return this.running.map((r) => ({ kind: r.plan.kind, inSec: r.inSec })).sort((a, b) => a.inSec - b.inSec);
  }

  public step(dt: number): void {
    if (this.d.goalStage > this.stage) this.enter(this.stage + 1);
    if (this.d.missionWon) this.running = [];
    for (const r of this.running) {
      const { plan } = r;
      const from = plan.stop ? this.launchers(plan.stop) : [];
      if (from.length) r.seen = true;
      else if (plan.stop && (r.seen || this.isDown(plan.stop))) {
        r.left = 0;
        this.d.pushRadio('STRIKE COMMAND', `<< They have nothing left to fire ${this.s.nameOf(plan.kind, true)} with. >>`, 'kill', 'STRIKE');
        continue;
      }
      r.inSec -= dt;
      if (!r.warned && r.inSec < 20 && this.d.space.isActive('SBIRS', 'friendly')) {
        r.warned = true;
        this.d.pushRadio('SPACE CMD', `<< Heat at a launch site. They are getting ${this.s.nameOf(plan.kind, true)} ready. >>`, 'warn', 'ORBITAL');
      }
      if (r.inSec > 0) continue;
      // While the camera shows another strike, or soon will, it waits a little, so that both are seen.
      const taken = this.s.showing || this.s.rounds.some((q) => !q.dead && (q.age < 12 || q.totalSec - q.age < 32));
      if (taken && !this.s.isNuclear(plan.kind) && r.inSec > -LONGEST_WAIT_SEC) continue;
      this.launch(plan.kind, from[this.turn % Math.max(1, from.length)] ?? null);
      r.left--;
      r.warned = false;
      r.inSec = (plan.everySec ?? 90) * Math.max(0.8, this.d.difficulty.enemyPause);
    }
    this.running = this.running.filter((r) => r.left > 0);
  }

  private launchers(what: NonNullable<EnemyStrikePlan['stop']>): VectorEntity[] {
    return this.d.vectors.filter((v) => v.alive && v.faction === 'hostile' && (v.structure === what || v.shipClass === what || v.kind === what));
  }

  private isDown(what: NonNullable<EnemyStrikePlan['stop']>): boolean {
    return what !== 'ballistic' && what !== 'submarine' && what !== 'ship' && this.d.structures.isLost(what);
  }

  private launch(kind: StrikeId, from: VectorEntity | null): void {
    const target = this.targetFor(kind);
    if (!target) return;
    this.turn++;
    this.s.enemyFires(kind, target, from);
  }

  /** The base, the units around it and the battery that guards it, in turn. */
  private targetFor(kind: StrikeId): StrikeTarget | null {
    const { d } = this;
    const aim = this.s.aimOf(kind);
    const unit = (v: VectorEntity): StrikeTarget => ({ id: v.id, label: v.typeLabel, position: v.position, unit: v });
    if (aim === 'space') {
      for (const [role] of EYES) {
        const sat = d.space.satellites.find((q) => q.side === 'friendly' && q.role === role && Number.isFinite(q.deniedSec) && !this.s.rounds.some((r) => r.hostile && !r.dead && r.target.id === q.id));
        if (sat) return { id: sat.id, label: `OUR ${sat.name}`, position: this.s.overhead(true) };
      }
      return null;
    }
    if (aim === 'air' || aim === 'orbit') return null;
    const own = d.vectors.filter((v) => v.alive && v.faction === 'friendly' && (aim === 'sea' ? v.isNaval : v.isGround));
    if (aim === 'sea') return own.length ? unit(own[this.turn % own.length]) : null;
    const guard = own.find((v) => v.ncwNodeRole === 'friendly_sam');
    const rest = own.filter((v) => v !== guard);
    const base = this.home();
    const pick = [base, rest.length ? unit(rest[this.turn % rest.length]) : base, guard ? unit(guard) : base];
    return this.s.isNuclear(kind) ? base : pick[this.turn % 3];
  }

  private home(): StrikeTarget {
    const l = this.d.layout;
    return { id: 'home', label: l ? l.homeName : 'OUR BASE', position: l ? new THREE.Vector3(l.homeBase.x, l.homeBase.groundM, l.homeBase.z) : this.d.homePos.clone() };
  }

  /** What was lost with one of our satellites. */
  public costOf(role: SatelliteRole): string {
    return EYES.find(([r]) => r === role)?.[1] ?? '';
  }

  /** Between India and Pakistan a nuclear weapon is answered, as long as something is left to answer with. */
  public provoked(): void {
    if (!isWarSide(this.d.side) || this.answers >= MOST_ANSWERS) return;
    this.answers++;
    const silo = this.launchers('silo').length > 0;
    if (!silo && !this.launchers('ballistic').length) {
      this.d.pushRadio('NATIONAL COMMAND', '<< They have no launcher left to answer with. >>', 'info', 'NUCLEAR');
      return;
    }
    this.add({ kind: silo ? 'strategic' : 'tactical', atSec: ANSWER_SEC, stop: silo ? 'silo' : 'ballistic' });
    this.d.pushRadio('NATIONAL COMMAND', `<< They will answer. A nuclear missile leaves their ${silo ? 'silo' : 'launchers'} in ${ANSWER_SEC} seconds, aimed at our base. Destroy ${silo ? 'the silo' : 'the launchers'}, or be far away. >>`, 'alert', 'NUCLEAR');
  }
}
