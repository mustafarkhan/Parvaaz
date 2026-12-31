import type { TacticalDirector } from './TacticalDirector';

const WAIT_SEC = 2.5;
const RETRY_SEC = 6;

/** Rounds left of the chosen weapon, or null if this jet carries none of that kind at all. */
export function roundsLeft(d: TacticalDirector): number | null {
  const carried = d.playerSpec.loadout;
  const [full, left] = {
    AIM120: [carried.aim120, d.aim120Count],
    AIM9X: [carried.aim9x, d.aim9xCount],
    AGM88: [carried.agm88, d.agm88Count],
    AGM65: [carried.agm65, d.agm65Count],
    GUN: [d.playerSpec.gunAmmo, d.vulcanAmmo],
  }[d.selectedWeapon];
  return full > 0 ? left : null;
}

/** What the reload key does at this difficulty. */
export function reloadHint(d: TacticalDirector): string {
  const rule = d.activeScenario.id === 'free_mach_run' ? 'anywhere' : d.difficulty.rearm;
  if (rule === 'anywhere') return '[R] Reload';
  return rule === 'clear' ? '[R] Reload, away from the enemy' : '[R] Reload, at your start point';
}

/** Reloads by itself, shortly after the chosen weapon has run out. Only for beginners: it also repairs and refuels. */
export class AutoReload {
  public on = true;
  private emptySec = 0;

  public allowed(d: TacticalDirector): boolean {
    return d.difficulty.id === 'amateur';
  }

  /** True when it is time to press the reload key for the pilot. */
  public due(dt: number, d: TacticalDirector): boolean {
    if (!this.on || !this.allowed(d) || d.playerDown || d.missionLost || roundsLeft(d) !== 0) {
      this.emptySec = 0;
      return false;
    }
    this.emptySec += dt;
    if (this.emptySec < WAIT_SEC) return false;
    this.emptySec = WAIT_SEC - RETRY_SEC;
    return true;
  }
}
