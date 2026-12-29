import { F22FlightModel } from '../physics/F22FlightModel';
import { LandingGuide, Runway } from '../world/Runway';
import { TacticalDirector } from './TacticalDirector';

const KT = 1.94384;

/** Everything around take-off and landing: what to do next, the approach, and the ground crew. */
export class BaseOps {
  /** One line telling the pilot what to do now. */
  public hint = '';
  /** Set during an approach. */
  public guide: LandingGuide | null = null;
  private flown = true;
  /** Between lifting off and pulling the wheels up. */
  private departing = false;
  private stoppedSec = 0;
  private serviced = false;

  constructor(private readonly flight: F22FlightModel, private readonly combat: TacticalDirector) {
    const g = flight.ground;
    g.onTouchdown = ({ runway, sinkMps }) => {
      if (!this.flown) return;
      const soft = sinkMps < (runway.spec.kind === 'carrier' ? 4 : 1.8);
      this.say(soft ? 'Beautiful touchdown.' : sinkMps > 5 ? 'That was a hard one. Wheels still on.' : 'Good touchdown.');
    };
    g.onTrap = (wire) => this.say(`Trapped! Number ${wire} wire.${wire === 3 ? ' That is a perfect pass.' : ''}`);
    g.onBolter = () => {
      flight.state.throttle = 1;
      this.say('Bolter, bolter! Missed the wires. Full power and go round.', 'alert');
    };
  }

  /** Puts the jet on the launch point. Returns false when it is too big for the deck. */
  public park(runway: Runway): boolean {
    if (runway.spec.kind === 'carrier' && !this.fits(runway)) return false;
    this.flight.ground.park(this.flight.state, runway);
    this.reset(false);
    return true;
  }

  public fits(runway: Runway): boolean {
    return runway.spec.kind === 'base' || this.flight.spec.wingspanHalfM < 9;
  }

  public reset(flown: boolean): void {
    this.flown = flown;
    this.departing = false;
    this.stoppedSec = 0;
    this.serviced = false;
    this.guide = null;
    this.hint = '';
  }

  public update(dt: number, runways: Runway[]): void {
    const { state: s, ground } = this.flight;
    this.hint = '';
    this.guide = null;
    if (this.combat.playerDown || s.crashed) return;
    const here = ground.current;

    if (s.onGround && here) {
      if (ground.held) {
        const kind = here.spec.launch.kind;
        this.hint =
          kind === 'catapult' ? 'Hold Shift for full power. The catapult fires by itself'
          : kind === 'ramp' ? 'Hold Shift for full power. The brakes let go by themselves'
          : 'Hold Shift for full power';
        return;
      }
      if (this.flown) this.land(dt, here);
      else if (ground.launching) this.hint = 'Launching';
      else if (s.speedTas > 62) this.hint = 'Pull up gently   S';
      else this.hint = `Keep it straight   ${Math.round(s.speedTas * KT)} kt`;
      return;
    }

    this.stoppedSec = 0;
    this.serviced = false;
    if (!this.flown) {
      if (s.altitudeAglM > 30 || s.speedTas > 100) this.flown = this.departing = true;
      if (s.gearDown && s.velocity.y < 6) this.hint = 'Pull up gently   S';
      return;
    }
    // The nearest runway this aircraft fits on.
    const home = runways.filter((r) => this.fits(r)).sort((a, z) => a.spec.origin.distanceToSquared(s.position) - z.spec.origin.distanceToSquared(s.position))[0];
    if (!s.gearDown) this.departing = false;
    if (!s.gearDown || !home) return;
    if (this.departing || (s.velocity.y > 2 && s.speedTas > 105)) {
      this.hint = 'Wheels up   G';
      return;
    }
    if (s.position.distanceTo(home.spec.origin) > 30000) return;
    const g = home.guide(s.position, s.headingDeg);
    this.guide = g;
    const turn = Math.abs(((s.headingDeg - g.line.headingDeg + 540) % 360) - 180);
    if (g.alongM < 0) this.hint = `Fly past, then turn back for heading ${this.deg(g.line.headingDeg)}`;
    else if (turn > 50) this.hint = `Turn to heading ${this.deg(g.line.headingDeg)}`;
    else if (s.speedTas > 98) this.hint = 'Too fast   hold B and ease off with Ctrl';
    else if (s.speedTas < 60) this.hint = 'Too slow   add power';
    else if (g.highDeg > 0.8) this.hint = 'High   ease down';
    else if (g.highDeg < -0.6) this.hint = 'Low   add power';
    else this.hint = 'On the glide path';
  }

  private land(dt: number, here: Runway): void {
    const { state: s, ground } = this.flight;
    if (s.velocity.length() > 2 || s.throttle > 0.5) {
      this.stoppedSec = 0;
      this.hint = ground.trapped ? 'Trapped' : `Brakes   hold B   ${Math.round(s.speedTas * KT)} kt`;
      if (this.serviced) this.hint = '';
      return;
    }
    this.stoppedSec += dt;
    this.hint = this.serviced ? 'Rearmed and refuelled. The crew is moving you to the start' : 'Ground crew at work';
    if (!this.serviced && this.stoppedSec > 2.5) {
      this.serviced = true;
      this.combat.serviceAtBase(s);
    }
    if (this.stoppedSec > 6) this.park(here);
  }

  private deg(h: number): string {
    return String(Math.round(h) || 360).padStart(3, '0');
  }

  private say(text: string, tone: 'info' | 'alert' = 'info'): void {
    this.combat.pushRadio('LANDING OFFICER', `<< ${text} >>`, tone);
  }
}
