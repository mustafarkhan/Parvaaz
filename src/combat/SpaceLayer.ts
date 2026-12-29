import * as THREE from 'three';

export type SatelliteRole = 'ISR' | 'SBIRS' | 'GNSS' | 'SATCOM';
export type SatelliteSide = 'friendly' | 'hostile';

export interface Satellite {
  id: string;
  name: string;
  side: SatelliteSide;
  role: SatelliteRole;
  /** Seconds for one revisit; game-compressed from the real orbit. 0 means always overhead. */
  periodSec: number;
  /** Fraction of the period during which the theatre is covered. */
  coverage: number;
  phaseSec: number;
  /** Seconds of remaining outage after being dazzled or jammed. */
  deniedSec: number;
}

const DENIAL_SEC = 45;
const COUNTERSPACE_COOLDOWN_SEC = 75;

/**
 * Orbital assets and what losing them costs:
 * - ISR passes fix ground and naval targets, for whichever side owns the satellite
 * - SBIRS sees missile launches and warns before a radar would
 * - GNSS sets satellite-guided weapon accuracy; near hostile ground jammers it degrades
 * - SATCOM carries the beyond-line-of-sight datalink
 */
export class SpaceLayer {
  public satellites: Satellite[] = [];
  public counterspaceCooldown = 0;
  private wasOverhead = new Map<string, boolean>();

  public onIsrPass?: (sat: Satellite) => void;

  constructor() {
    this.reset();
  }

  public reset(): void {
    const sat = (
      name: string,
      side: SatelliteSide,
      role: SatelliteRole,
      periodSec: number,
      coverage: number,
      phaseSec: number
    ): Satellite => ({ id: name.toLowerCase(), name, side, role, periodSec, coverage, phaseSec, deniedSec: 0 });
    this.satellites = [
      sat('ARGUS-3', 'friendly', 'ISR', 90, 0.22, 78),
      sat('SBIRS GEO-6', 'friendly', 'SBIRS', 0, 1, 0),
      sat('GPS IIIF', 'friendly', 'GNSS', 0, 1, 0),
      sat('MILSTAR-9', 'friendly', 'SATCOM', 0, 1, 0),
      sat('YAOGAN-41', 'hostile', 'ISR', 110, 0.24, 45),
    ];
    this.counterspaceCooldown = 0;
    this.wasOverhead.clear();
  }

  public isOverhead(s: Satellite): boolean {
    return s.periodSec === 0 || s.phaseSec / s.periodSec < s.coverage;
  }

  public isActive(role: SatelliteRole, side: SatelliteSide): boolean {
    return this.satellites.some((s) => s.role === role && s.side === side && s.deniedSec <= 0 && this.isOverhead(s));
  }

  public secondsToPass(s: Satellite): number {
    return this.isOverhead(s) ? 0 : s.periodSec - s.phaseSec;
  }

  /** Ground-based laser/RF denial of the hostile reconnaissance satellite. Temporary, and has to recharge. */
  public triggerCounterspace(): 'ok' | 'cooldown' {
    if (this.counterspaceCooldown > 0) return 'cooldown';
    for (const s of this.satellites) {
      // One that was destroyed stays destroyed.
      if (s.side === 'hostile') s.deniedSec = Math.max(s.deniedSec, DENIAL_SEC);
    }
    this.counterspaceCooldown = COUNTERSPACE_COOLDOWN_SEC;
    return 'ok';
  }

  /** Hostile side degrades a friendly service, for example when its C2 node is still alive. */
  public deny(role: SatelliteRole, seconds: number): void {
    for (const s of this.satellites) {
      if (s.side === 'friendly' && s.role === role) s.deniedSec = Math.max(s.deniedSec, seconds);
    }
  }

  /** Miss distance in metres for a satellite-guided weapon at the given point. */
  public gnssErrorM(at: THREE.Vector3, jammers: Array<{ position: THREE.Vector3; radiusM: number }>): number {
    if (!this.isActive('GNSS', 'friendly')) return 70;
    let err = 3;
    for (const j of jammers) {
      const d = at.distanceTo(j.position);
      const reach = j.radiusM * 0.45;
      if (d < reach) err = Math.max(err, 3 + 52 * (1 - d / reach));
    }
    return err;
  }

  public update(dt: number): void {
    this.counterspaceCooldown = Math.max(0, this.counterspaceCooldown - dt);
    for (const s of this.satellites) {
      s.deniedSec = Math.max(0, s.deniedSec - dt);
      if (s.periodSec > 0) s.phaseSec = (s.phaseSec + dt) % s.periodSec;
      const overhead = this.isOverhead(s) && s.deniedSec <= 0;
      if (s.role === 'ISR' && overhead && !this.wasOverhead.get(s.id)) this.onIsrPass?.(s);
      this.wasOverhead.set(s.id, overhead);
    }
  }
}
