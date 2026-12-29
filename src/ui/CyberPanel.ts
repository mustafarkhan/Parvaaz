import { CYBER_OPS, CyberOps, RELAY_M } from '../combat/CyberOps';
import type { FlightState } from '../types/sim';

/** The cyber cell's corner of the display: what it can do, what it is doing, and who is trying to get in. */
export class CyberPanel {
  private readonly root = document.getElementById('cyber-panel')!;
  private shown = '';

  public update(cyber: CyberOps, player: FlightState, visible: boolean): void {
    const on = visible && cyber.active;
    this.root.classList.toggle('hidden', !on);
    if (!on) return;
    const op = CYBER_OPS[cyber.selected];
    const run = cyber.running;
    const far = cyber.reachTo(player.position);
    const reach = far === null ? '' : ` ${(far / 1000).toFixed(0)} km away, reach ${RELAY_M / 1000} km.`;
    const target = cyber.selected === 'sabotage' ? cyber.nextTarget() : null;
    const line = cyber.intrusion
      ? `INTRUDER. PRESS = WITHIN ${Math.ceil(cyber.intrusion.leftSec)} S`
      : cyber.lockedOutSec > 0
        ? `LOCKED OUT FOR ${Math.ceil(cyber.lockedOutSec)} S`
        : run
          ? cyber.outOfReach
            ? `SIGNAL LOST.${reach}`
            : `${CYBER_OPS[run.id].label}: ${Math.ceil(run.leftSec)} S`
          : target
            ? `SABOTAGE ${target.typeLabel}`
            : op.label;
    const note = run || cyber.intrusion || cyber.lockedOutSec > 0 ? '' : `${op.what}. Costs ${op.cost}.${reach}`;
    const state = cyber.intrusion || cyber.outOfReach || cyber.lockedOutSec > 0 ? 'alarm' : run ? 'busy' : '';
    const key = [line, note, state, cyber.points, Math.round(cyber.trace)].join('|');
    if (key === this.shown) return;
    this.shown = key;
    const add = (cls: string, text: string): HTMLElement => {
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      return d;
    };
    const trace = add('cyber-trace', '');
    const fill = document.createElement('i');
    fill.style.width = `${Math.min(100, cyber.trace)}%`;
    trace.append(fill);
    this.root.className = `cyber-panel ${state}`;
    this.root.replaceChildren(
      add('cyber-head', `CYBER CELL   ${'●'.repeat(cyber.points)}${'○'.repeat(Math.max(0, 6 - cyber.points))}`),
      add('cyber-line', line),
      ...(note ? [add('cyber-note', note)] : []),
      add('cyber-note', `TRACE ${Math.round(cyber.trace)}`),
      trace,
      add('cyber-keys', '[-] CHOOSE   [=] START')
    );
  }
}
