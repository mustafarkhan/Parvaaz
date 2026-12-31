import { NetworkView } from './NetworkView';
import type { NetNode } from '../combat/Network';
import type { StrikeCamera } from '../camera/StrikeCamera';
import { kmText, ProfilePlot, speedMps } from './ProfilePlot';
import { hiddenUnderwater } from '../combat/WarForces';
import { STRIKE_IDS, STRIKES } from '../combat/StrikeCommand';
import { realRange, realWeapon, rowName } from '../data/realWeapons';
import { reloadHint, roundsLeft } from '../combat/Reload';
import { unitName } from '../data/units';
import { isWarTheater, type BattleLayout } from '../world/BattleLayout';
import { MONUMENTS } from '../data/monuments';
import { sampleTheaterTerrainHeight, THEATERS } from '../world/TheaterWorld';
import { WAR_TOWNS } from '../data/warTowns';
import { MapView, TheatreMap } from './TheatreMap';
import { BaseOps } from '../combat/BaseOps';
import * as THREE from 'three';
import { damageReport } from '../physics/AirframeDamage';
import { PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { TacticalDirector } from '../combat/TacticalDirector';
import { ControlInputs, FlightState, StrikeId, TheaterId, VectorEntity } from '../types/sim';
import { MUNITION_REGISTRY } from '../weapons/WeaponRegistry';

const FONT = '"Saira Semi Condensed", "Inter", -apple-system, sans-serif';

/**
 * ACE COMBAT 7 x DCS WORLD Diegetic Avionics, EW & Full C2 Battlespace HUD
 */
export class HudRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  /** Everything is laid out for a 760-line window and grows with larger ones. */
  private ui = 1;

  private radarRangesM = [16000, 32000, 56000, 84000];
  private radarZoomIdx = 1;
  private fpsSmoothed = 60;
  public strikeCam: StrikeCamera | null = null;
  private readonly profile = new ProfilePlot();
  private readonly net = new NetworkView();
  /** The command map shows the networks instead of the ground. */
  public showNetwork = false;
  /** Where the battle is, for the theatre map. Set by the game. */
  public theatre: { id: TheaterId; layout: BattleLayout } | null = null;
  /** How many times faster than life the game is running. */
  public warp = 1;
  /** The country whose jet this is, as its weapons may be other versions. */
  public user = '';
  /** Empty rails are filled again without a key press. */
  public autoReload = false;
  private mapView: MapView | null = null;
  private mapZoom = 1;
  private mapButtons: Array<{ x: number; y: number; w: number; h: number; id: StrikeId | 'launch' | 'map' | 'network' }> = [];

  private readonly _proj = new THREE.Vector3();
  private readonly eyeAt = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private readonly map: TheatreMap) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D HUD canvas unsupported');
    this.ctx = ctx;
    this.resize();
  }

  public cycleRadarZoom(): number {
    this.radarZoomIdx = (this.radarZoomIdx + 1) % this.radarRangesM.length;
    return this.radarRangesM[this.radarZoomIdx] / 1000;
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.ui = THREE.MathUtils.clamp(Math.min(window.innerHeight / 760, window.innerWidth / 1180), 0.85, 2.2);
    this.width = window.innerWidth / this.ui;
    this.height = window.innerHeight / this.ui;
    this.canvas.width = Math.floor(window.innerWidth * this.dpr);
    this.canvas.height = Math.floor(window.innerHeight * this.dpr);
  }

  private readonly sight = new THREE.Vector3();

  private projectWorld(
    worldPt: THREE.Vector3,
    camera: THREE.PerspectiveCamera
  ): { x: number; y: number; inFront: boolean } {
    this._proj.copy(worldPt).project(camera);
    const inFront = this._proj.z < 1.0 && this._proj.z > -1.0;
    return {
      x: (this._proj.x * 0.5 + 0.5) * this.width,
      y: (-this._proj.y * 0.5 + 0.5) * this.height,
      inFront,
    };
  }

  public render(
    dt: number,
    state: FlightState,
    inputs: ControlInputs,
    combat: TacticalDirector,
    camera: THREE.PerspectiveCamera,
    cameraMode: string,
    spec: PlayableAircraftSpec,
    inHangarBriefing: boolean,
    baseOps?: BaseOps
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr * this.ui, this.dpr * this.ui);
    ctx.clearRect(0, 0, this.width, this.height);

    if (inHangarBriefing) {
      ctx.restore();
      return;
    }

    if (dt > 0.001) {
      this.fpsSmoothed += (1 / dt - this.fpsSmoothed) * 0.08;
    }

    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    this.eyeAt.copy(state.position);
    const acGreen = '#b9ffd8';
    const acCyan = '#8fd8ff';
    const acAmber = '#ffc65c';
    const acRed = '#ff5a63';
    const acMagenta = '#dca4ff';

    const incoming = combat.getIncomingMissilesOnPlayer();

    if (incoming.length > 0) {
      this.drawMissileAlertOverlay(ctx, cx, cy, state, incoming[0].position, camera, acRed);
    }

    // A dark edge keeps the symbols readable over bright cloud.
    ctx.shadowColor = 'rgba(0, 10, 20, 0.6)';
    ctx.shadowBlur = 4;
    ctx.strokeStyle = acGreen;
    ctx.fillStyle = acGreen;
    ctx.lineWidth = 1.25;

    if (cameraMode === 'strike' && this.strikeCam?.round) {
      this.drawStrikeView(ctx, cx, combat, acCyan, acAmber, acRed);
      this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);
      ctx.restore();
      return;
    }

    if (cameraMode === 'missile') {
      this.drawMissileCamHud(ctx, cx, combat, acCyan, acRed);
      ctx.restore();
      return;
    }

    if (combat.playerDown || combat.missionLost) {
      this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);
      this.drawLossMessage(ctx, cx, this.height * 0.8, combat, acRed);
      ctx.restore();
      return;
    }

    if (combat.showFullBattlespaceMap) {
      // The map is read on its own, with only the radio above it.
      this.drawTheatreMap(ctx, state, combat, acGreen, acCyan, acAmber, acRed);
      this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);
      ctx.restore();
      return;
    }

    // 1. Top-Left NCW Link-16, IADS & EW Spectrum Telemetry
    this.drawTopLeftScoreTelemetry(ctx, combat, spec, acCyan, acAmber, acMagenta);

    this.drawStrikes(ctx, combat, acCyan, acAmber, acRed);

    // 2. Top-Center Ace Combat 7 Radio Transmission Banner (AWACS BRAA Orders & Comms)
    this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);

    // Seen from the side, a symbol for the nose or a pitch ladder would point nowhere.
    const outside = cameraMode === 'wing' || cameraMode === 'flyby';

    // In 3D Cockpit mode, keep center collimated symbology constrained slightly tighter to fit inside the 3D HUD Combiner Glass!
    const hudCenterY = cameraMode === 'cockpit' ? cy - 22 : cy;

    // 3. Aircraft Boresight Waterline & Flight Path Marker
    const noseWorld = state.position
      .clone()
      .add(new THREE.Vector3(0, 0, -1500).applyQuaternion(state.quaternion));
    const bore = this.projectWorld(noseWorld, camera);
    if (bore.inFront && !outside) {
      this.drawWaterline(ctx, bore.x, bore.y, acGreen);
    }

    if (state.speedTas > 8) {
      const velWorld = state.position
        .clone()
        .addScaledVector(state.velocity.clone().normalize(), 1500);
      const fpm = this.projectWorld(velWorld, camera);
      if (fpm.inFront && !outside) {
        this.drawFpm(ctx, fpm.x, fpm.y, state, state.fccMode === 'PSM' ? acAmber : acGreen);
      }
    }

    // 4. Mouse Aim Flight Director / HOBS Reticle
    const steerDir = inputs.mouseActive ? inputs.mouseAimWorldDir : inputs.stickAim;
    if (steerDir) {
      const aimWorld = state.position.clone().addScaledVector(steerDir, 1500);
      const aimPt = this.projectWorld(aimWorld, camera);
      if (aimPt.inFront) {
        ctx.save();
        const isHobs = combat.selectedWeapon === 'AIM9X';
        ctx.strokeStyle = isHobs ? acAmber : 'rgba(143, 216, 255, 0.82)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(aimPt.x, aimPt.y, isHobs ? 26 : 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Collimated Pitch Ladder + Scrolling Tapes
    if (!outside) this.drawPitchLadder(ctx, cx, hudCenterY, state, camera, cameraMode === 'cockpit');

    // 6. 3D Target Reticles (Air, Ground ADS, EW Jammers, AWACS Tasking, Dynamic DLZ & EEGS Gun Funnel)
    const locked = combat.getLockedTarget();
    if (locked && locked.position.distanceTo(state.position) < 2300 && !locked.isGround) {
      this.drawDynamicEegsGunFunnel(ctx, state, locked, camera, acAmber);
    }
    this.drawTargetsAndDlz(
      ctx,
      cx,
      hudCenterY,
      state,
      combat,
      camera,
      acGreen,
      acAmber,
      acRed,
      acCyan,
      acMagenta,
      cameraMode === 'cockpit'
    );
    // Drawn after the targets so a symbol never hides a flight number.
    if (outside) this.drawFlightLine(ctx, cx, state, acGreen, acRed);
    else this.drawCenterTapes(ctx, cx, hudCenterY, state, cameraMode === 'cockpit', acGreen, acAmber, acRed, cameraMode === 'chase');

    const inCockpit = cameraMode === 'cockpit';
    // The cockpit displays carry the radar and stores pages themselves.
    // 7. Bottom-Left Multi-Scale Link-16 Battlespace Radar with EW Jamming Strobes!
    if (!inCockpit) this.drawAceCombatRadarScope(ctx, state, combat, acGreen, acCyan, acAmber, acRed, acMagenta);

    // 8. Bottom-Right Aircraft Planform, Custom Munition Stack & Electronic Warfare Suite Bar!
    if (!inCockpit) this.drawAceCombatAircraftWidget(ctx, state, combat, spec, acGreen, acCyan, acAmber, acRed, acMagenta);

    this.drawDamageList(ctx, state, acAmber, acRed);
    if (baseOps && combat.resultSec <= 0) this.drawBaseOps(ctx, cx, cy, baseOps, state, cameraMode === 'cockpit' ? this.height * 0.17 : this.height * 0.8, acGreen, acAmber, acRed);
    if (combat.missionWon && combat.resultSec > 0) this.drawWinMessage(ctx, cx, this.height * 0.8, combat, acGreen);
    if (state.autoPullUp || state.pullUpWarning) {
      ctx.fillStyle = acRed;
      ctx.textAlign = 'center';
      ctx.font = '600 24.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
      ctx.fillText(state.autoPullUp ? 'AUTO PULL-UP' : 'PULL UP', cx, cy + 120);
    }

    ctx.restore();
  }

  private drawMissileAlertOverlay(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    threatPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    red: string
  ): void {
    const pulse = 0.35 + 0.35 * Math.sin(performance.now() * 0.018);
    ctx.save();
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(this.width, this.height) * 0.62,
      cx,
      cy,
      Math.max(this.width, this.height) * 0.72
    );
    grad.addColorStop(0, 'rgba(255, 30, 50, 0)');
    grad.addColorStop(1, `rgba(255, 25, 48, ${pulse * 0.2})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    const localDir = threatPos
      .clone()
      .sub(state.position)
      .applyQuaternion(camera.quaternion.clone().invert());
    const ang = Math.atan2(-localDir.y, localDir.x);
    ctx.strokeStyle = red;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 132, ang - 0.38, ang + 0.38);
    ctx.stroke();

    if (Math.floor(performance.now() / 190) % 2 === 0) {
      ctx.fillStyle = red;
      ctx.font = '600 14.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MISSILE   X flares   J jam', cx, cy - 148);
    }
    ctx.restore();
  }

  private drawTopLeftScoreTelemetry(
    ctx: CanvasRenderingContext2D,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    cyan: string,
    amber: string,
    magenta: string
  ): void {
    ctx.save();
    ctx.shadowBlur = 0;
    const x = 24;
    const y = 58;
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 22px ${FONT}`;
    this.text(ctx, combat.score.toString().padStart(6, '0'), x, y);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#eaf3f8';
    const level = combat.difficulty.label.charAt(0) + combat.difficulty.label.slice(1).toLowerCase();
    this.text(ctx, `${spec.shortName}   Wave ${combat.waveNumber}   ${level}   ${Math.round(this.fpsSmoothed)} fps`, x, y + 17);

    // Only what matters right now, one short line each.
    const notes: Array<[string, string]> = [];
    const goal = combat.activeScenario.goal;
    if (goal) {
      const done = combat.objectiveTotal - combat.objectivesLeft;
      const count = combat.objectiveTotal > 1 ? `   ${done} of ${combat.objectiveTotal}` : '';
      notes.push(combat.missionWon ? ['Mission complete', '#b9ffd8'] : [goal.land && combat.objectiveTotal > 0 && combat.objectivesLeft === 0 ? 'Targets down. Go home and land' : `${combat.goalText}${count}`, '#ffffff']);
    }
    const count = combat.countdownSec;
    if (count !== null && count > 0) notes.push([`Enemy missile launch in ${Math.floor(count / 60)}:${String(Math.floor(count % 60)).padStart(2, '0')}`, count < 60 ? '#ff5a63' : amber]);
    const t = combat.threat;
    if (t) {
      const eta = t.etaSec === null || t.etaSec > 900 ? 'not closing' : t.etaSec > 90 ? `meets you in ${Math.floor(t.etaSec / 60)} min ${Math.round(t.etaSec % 60)} s` : `meets you in ${Math.round(t.etaSec)} s`;
      notes.push([`Nearest enemy ${(t.distM / 1000).toFixed(t.distM < 10000 ? 1 : 0)} km, bearing ${String(Math.round(t.bearingDeg) % 360).padStart(3, '0')}, ${eta}`, t.distM < 15000 ? amber : '#d7e6ee']);
    }
    if (this.warp > 1) notes.push([`Time ×${this.warp}   [.] for normal`, '#ffd873']);
    if (combat.war.hunting) notes.push([`Sonobuoys ${combat.war.buoysLeft}  [6]     Torpedoes ${combat.war.torpedoesLeft}  [7]`, cyan]);
    if (combat.playerRadarJammedLevel > 0.28) notes.push([`Radar jammed ${Math.round(combat.playerRadarJammedLevel * 100)}%   J to burn through`, magenta]);
    if (combat.hostileIadsLinked) notes.push(['Enemy air defences linked', amber]);
    if (!combat.friendlyAwacsOnline) notes.push(['AWACS offline', cyan]);
    notes.forEach(([line, col], i) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y + 27 + i * 17, 2.5, 11);
      this.text(ctx, line, x + 9, y + 37 + i * 17);
    });
    ctx.restore();
  }

  /** Broken systems, listed above the aircraft panel only when something is broken. */
  private drawDamageList(ctx: CanvasRenderingContext2D, state: FlightState, amber: string, red: string): void {
    const rows = damageReport(state.damage);
    if (rows.length === 0 || state.hp <= 0) return;
    const h = 24 + rows.length * 15;
    const x = this.width - 270;
    const y = this.height - 190 - h;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(30, 6, 8, 0.72)';
    ctx.fillRect(x, y, 252, h);
    ctx.strokeStyle = red;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, 252, h);
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillStyle = red;
    ctx.textAlign = 'left';
    ctx.fillText('DAMAGE', x + 10, y + 14);
    rows.forEach((r, i) => {
      const ry = y + 30 + i * 15;
      ctx.fillStyle = r.level < 0.35 ? red : amber;
      ctx.fillText(r.label, x + 10, ry);
      if (/LEAK|FIRE/.test(r.label)) return;
      ctx.fillRect(x + 110, ry - 7, 90 * r.level, 6);
      ctx.textAlign = 'right';
      ctx.fillText(r.level <= 0.2 ? 'OUT' : `${Math.round(r.level * 100)}%`, x + 242, ry);
      ctx.textAlign = 'left';
    });
    ctx.restore();
  }

  /** Take-off and landing help: one line of advice, and on approach the needles, the ball and the numbers. */
  private drawBaseOps(ctx: CanvasRenderingContext2D, cx: number, cy: number, ops: BaseOps, state: FlightState, y: number, green: string, amber: string, red: string): void {
    const g = ops.guide;
    if (!ops.hint && !g) return;
    ctx.save();
    ctx.textAlign = 'center';
    if (ops.hint) {
      ctx.font = `600 17px ${FONT}`;
      const w = ctx.measureText(ops.hint).width + 36;
      ctx.fillStyle = 'rgba(4, 12, 16, 0.55)';
      ctx.fillRect(cx - w / 2, y - 20, w, 30);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ops.hint, cx, y + 1);
    }
    if (g && g.alongM > 0) {
      // Deviation needles: fly towards them.
      const r = 62;
      const dx = THREE.MathUtils.clamp(-g.offDeg / 4, -1, 1) * r;
      const dy = THREE.MathUtils.clamp(g.highDeg / 1.6, -1, 1) * r;
      const near = Math.abs(g.offDeg) < 0.8 && Math.abs(g.highDeg) < 0.5;
      ctx.strokeStyle = ctx.fillStyle = near ? green : amber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - r);
      ctx.lineTo(cx + dx, cy + r);
      ctx.moveTo(cx - r, cy + dy);
      ctx.lineTo(cx + r, cy + dy);
      ctx.stroke();
      for (const k of [-1, -0.5, 0.5, 1]) {
        ctx.fillRect(cx + k * r - 1.5, cy - 1.5, 3, 3);
        ctx.fillRect(cx - 1.5, cy + k * r - 1.5, 3, 3);
      }
      // The ball: level with the green bar on the right path, red when dangerously low.
      const bx = cx + 330;
      ctx.fillStyle = '#7dffb0';
      ctx.fillRect(bx - 30, cy - 1.5, 20, 3);
      ctx.fillRect(bx + 10, cy - 1.5, 20, 3);
      const ball = THREE.MathUtils.clamp(-g.highDeg / 1.2, -1, 1) * 44;
      ctx.fillStyle = g.highDeg < -0.9 ? red : amber;
      ctx.beginPath();
      ctx.arc(bx, cy + ball, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `500 13px ${FONT}`;
      ctx.fillStyle = green;
      const dist = g.alongM > 1800 ? `${(g.alongM / 1000).toFixed(1)} km` : `${Math.round(g.alongM / 10) * 10} m`;
      ctx.fillText(`${g.runway.spec.name}   ${dist}   heading ${String(Math.round(g.line.headingDeg) || 360).padStart(3, '0')}   ${Math.round(-state.velocity.y * 10) / 10} m/s down`, cx, y + 26);
    }
    ctx.restore();
  }

  private drawWinMessage(ctx: CanvasRenderingContext2D, cx: number, cy: number, combat: TacticalDirector, green: string): void {
    ctx.save();
    ctx.globalAlpha = Math.min(1, combat.resultSec);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4, 10, 8, 0.55)';
    ctx.fillRect(0, cy - 62, this.width, 112);
    ctx.fillStyle = green;
    ctx.font = '600 38px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillText('MISSION COMPLETE', cx, cy - 14);
    ctx.fillStyle = '#e8f4ff';
    ctx.font = '600 15px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillText(`${combat.activeScenario.title.split(' // ')[0]}   ${combat.kills} ${combat.kills === 1 ? 'kill' : 'kills'}   ${combat.score} points`, cx, cy + 12);
    ctx.fillText('Press M for the next mission, or keep flying.', cx, cy + 34);
    ctx.restore();
  }

  private drawLossMessage(ctx: CanvasRenderingContext2D, cx: number, cy: number, combat: TacticalDirector, red: string): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 4, 6, 0.55)';
    ctx.fillRect(0, cy - 62, this.width, 112);
    ctx.fillStyle = red;
    ctx.font = '600 38px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillText(combat.missionLost ? 'MISSION LOST' : 'JET LOST', cx, cy - 14);
    ctx.fillStyle = '#e8f4ff';
    ctx.font = '600 15px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    const spares = combat.sparesLeft;
    const next = combat.missionLost
      ? `${combat.playerDown ? 'No jets left. ' : ''}The mission starts again.`
      : Number.isFinite(spares)
        ? `Taking a spare jet. ${spares} left after this one.`
        : 'Taking a spare jet.';
    ctx.fillText(combat.lossCause, cx, cy + 12);
    ctx.fillText(next, cx, cy + 34);
    ctx.restore();
  }

  private drawAceCombatRadioBanner(
    ctx: CanvasRenderingContext2D,
    cx: number,
    combat: TacticalDirector,
    cyan: string,
    green: string,
    amber: string,
    red: string
  ): void {
    const latest = combat.commsFeed[0];
    if (!latest) return;
    const ageSec = (performance.now() - latest.timestamp) / 1000;
    if (ageSec > 8.5) return;

    const alpha = THREE.MathUtils.clamp(1.25 - ageSec / 8.0, 0, 0.96);
    const col =
      latest.level === 'alert' ? red : latest.level === 'kill' ? green : latest.level === 'warn' ? amber : cyan;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowBlur = 0;

    // Kept clear of the key hints above and the telemetry block on the left.
    const boxW = THREE.MathUtils.clamp(this.width - 2 * 470, 380, 640);
    const bx = cx - boxW / 2;
    const by = 30;
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    const lines: string[] = [''];
    for (const word of latest.text.split(' ')) {
      const joined = `${lines[lines.length - 1]} ${word}`.trim();
      if (ctx.measureText(joined).width <= boxW - 70) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    const boxH = 30 + lines.length * 14;

    const bg = ctx.createLinearGradient(bx, 0, bx + boxW, 0);
    bg.addColorStop(0, 'rgba(4, 12, 22, 0)');
    bg.addColorStop(0.12, 'rgba(4, 12, 22, 0.85)');
    bg.addColorStop(0.88, 'rgba(4, 12, 22, 0.85)');
    bg.addColorStop(1, 'rgba(4, 12, 22, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(bx, by, boxW, boxH);

    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 44, by);
    ctx.lineTo(bx + boxW - 44, by);
    ctx.moveTo(bx + 44, by + boxH);
    ctx.lineTo(bx + boxW - 44, by + boxH);
    ctx.stroke();

    ctx.fillStyle = col;
    const t = performance.now() * 0.015;
    for (let i = 0; i < 6; i++) {
      const bh = 4 + Math.abs(Math.sin(t + i * 1.3)) * 11;
      ctx.fillRect(cx - 170 + i * 4, by + 13 - bh * 0.5, 2.2, bh);
    }

    ctx.textAlign = 'center';
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillText(latest.sender, cx, by + 15);

    ctx.fillStyle = '#eef8ff';
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line.replace(/<<\s*|\s*>>/g, ''), cx, by + 34 + i * 14));
    ctx.restore();
  }

  private drawWaterline(ctx: CanvasRenderingContext2D, x: number, y: number, col: string): void {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x - 5, y);
    ctx.lineTo(x - 2.5, y + 3.5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 2.5, y + 3.5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + 13, y);
    ctx.stroke();
    ctx.restore();
  }

  private drawFpm(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    state: FlightState,
    col: string
  ): void {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.moveTo(x - 14, y);
    ctx.lineTo(x - 5, y);
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 14, y);
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y - 11);
    ctx.stroke();

    const dy = THREE.MathUtils.clamp(-state.accelMps2 * 1.4, -16, 16);
    ctx.beginPath();
    ctx.moveTo(x - 20, y + dy - 3.5);
    ctx.lineTo(x - 15.5, y + dy);
    ctx.lineTo(x - 20, y + dy + 3.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawPitchLadder(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    camera: THREE.PerspectiveCamera,
    compactCockpit: boolean
  ): void {
    const pxPerDeg =
      ((this.height * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) * (Math.PI / 180);

    const boxW = compactCockpit ? 230 : 320;
    const boxH = compactCockpit ? 210 : 300;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(THREE.MathUtils.degToRad(-state.rollDeg));

    ctx.strokeStyle = 'rgba(185, 255, 216, 0.65)';
    ctx.fillStyle = 'rgba(185, 255, 216, 0.8)';
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.lineWidth = 1.1;

    for (let deg = -80; deg <= 80; deg += 10) {
      const dy = (state.pitchDeg - deg) * pxPerDeg;
      if (Math.abs(dy) > 190) continue;

      if (deg === 0) {
        ctx.beginPath();
        ctx.moveTo(-95, dy);
        ctx.lineTo(-26, dy);
        ctx.moveTo(26, dy);
        ctx.lineTo(95, dy);
        ctx.stroke();
      } else {
        ctx.save();
        if (deg < 0) ctx.setLineDash([4, 3]);
        const tick = deg > 0 ? 5 : -5;
        ctx.beginPath();
        ctx.moveTo(-48, dy + tick);
        ctx.lineTo(-48, dy);
        ctx.lineTo(-20, dy);
        ctx.moveTo(20, dy);
        ctx.lineTo(48, dy);
        ctx.lineTo(48, dy + tick);
        ctx.stroke();
        ctx.restore();

        const lbl = Math.abs(deg).toString();
        this.text(ctx, lbl, -65, dy + 3);
        this.text(ctx, lbl, 52, dy + 3);
      }
    }
    ctx.restore();
  }

  /** Speed, height and heading in one line, for the views from outside. */
  private drawFlightLine(ctx: CanvasRenderingContext2D, cx: number, state: FlightState, green: string, red: string): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = state.overGWarning ? red : green;
    const heading = String(Math.round(state.headingDeg) % 360).padStart(3, '0');
    this.text(ctx, `${Math.round(state.speedIas)} kt    M ${state.mach.toFixed(2)}    ${Math.round(state.altitudeM * 3.28084).toLocaleString('en-US')} ft    ${state.gLoad.toFixed(1)} G    HDG ${heading}`, cx, this.height - 38);
    ctx.restore();
  }

  private drawCenterTapes(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    compactCockpit: boolean,
    green: string,
    amber: string,
    red: string,
    wide = false
  ): void {
    // Behind the jet the scales stand clear of its wings.
    const spread = compactCockpit ? 136 : wide ? Math.max(230, this.width * 0.27) : 195;
    const lx = cx - spread;
    const rx = cx + spread;
    const halfH = compactCockpit ? 68 : 88;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lx - 60, cy - halfH, 68, halfH * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(185, 255, 216, 0.5)';
    ctx.beginPath();
    ctx.moveTo(lx, cy - halfH);
    ctx.lineTo(lx, cy + halfH);
    ctx.stroke();

    const ias = state.speedIas;
    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (let k = Math.max(0, Math.floor((ias - 60) / 10) * 10); k <= ias + 60; k += 10) {
      const y = cy - (k - ias) * 1.5;
      const maj = k % 50 === 0;
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(lx - (maj ? 8 : 4), y);
      ctx.stroke();
      if (maj && Math.abs(y - cy) > 20) this.text(ctx, k.toString(), lx - 12, y + 4);
    }
    ctx.restore();

    ctx.fillStyle = green;
    ctx.font = `600 ${compactCockpit ? 18 : 23}px ${FONT}`;
    ctx.textAlign = 'right';
    this.text(ctx, Math.round(ias).toString(), lx - 14, cy + 8);

    ctx.textAlign = 'left';
    ctx.font = '600 12.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    this.text(ctx, `M ${state.mach.toFixed(2)}`, lx - 46, cy + halfH + 16);
    ctx.fillStyle = state.overGWarning ? red : green;
    this.text(ctx, `${state.gLoad.toFixed(1)} G`, lx - 46, cy + halfH + 31);
    const alphaDeg = THREE.MathUtils.radToDeg(state.alphaRad);
    ctx.fillStyle = Math.abs(alphaDeg) > 25 ? amber : green;
    this.text(ctx, `α ${alphaDeg.toFixed(1)}°`, lx - 46, cy + halfH + 46);
    ctx.fillStyle = state.throttle > 0.82 ? amber : green;
    this.text(ctx, 
      state.throttle > 0.82
        ? `A/B ${Math.round(state.afterburner * 100)}%`
        : `THR ${Math.round((state.throttle / 0.82) * 100)}%`,
      lx - 52,
      cy - halfH - 8
    );

    const altFt = state.altitudeM * 3.28084;
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx - 8, cy - halfH, 76, halfH * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(185, 255, 216, 0.5)';
    ctx.beginPath();
    ctx.moveTo(rx, cy - halfH);
    ctx.lineTo(rx, cy + halfH);
    ctx.stroke();

    ctx.font = '600 11px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    for (let f = Math.max(0, Math.floor((altFt - 700) / 100) * 100); f <= altFt + 700; f += 100) {
      const y = cy - (f - altFt) * 0.13;
      const maj = f % 500 === 0;
      ctx.beginPath();
      ctx.moveTo(rx, y);
      ctx.lineTo(rx + (maj ? 8 : 4), y);
      ctx.stroke();
      if (maj && Math.abs(y - cy) > 20) this.text(ctx, (f / 1000).toFixed(1), rx + 12, y + 4);
    }
    ctx.restore();

    ctx.fillStyle = green;
    ctx.font = `600 ${compactCockpit ? 18 : 23}px ${FONT}`;
    this.text(ctx, Math.round(altFt).toLocaleString('en-US'), rx + 14, cy + 8);

    const aglFt = Math.max(0, Math.round(state.altitudeAglM * 3.28084));
    ctx.font = '600 12.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.fillStyle = aglFt < 450 ? amber : green;
    this.text(ctx, `${aglFt.toLocaleString('en-US')} above ground`, rx + 4, cy + halfH + 15);
    ctx.fillStyle = green;
    this.text(ctx, `HDG ${Math.round(state.headingDeg).toString().padStart(3, '0')}°`, rx + 4, cy - halfH - 8);
    if (state.fccMode === 'PSM') {
      ctx.fillStyle = amber;
      this.text(ctx, 'PSM COBRA', rx + 4, cy + halfH + 28);
    }
  }

  private drawDynamicEegsGunFunnel(
    ctx: CanvasRenderingContext2D,
    player: FlightState,
    lockedTarget: VectorEntity,
    camera: THREE.PerspectiveCamera,
    amber: string
  ): void {
    const leftPts: Array<{ x: number; y: number }> = [];
    const rightPts: Array<{ x: number; y: number }> = [];
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(player.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(player.quaternion);

    for (let tof = 0.22; tof <= 1.25; tof += 0.14) {
      const centerWorld = player.position
        .clone()
        .addScaledVector(player.velocity, tof)
        .addScaledVector(fwd, 1040 * tof)
        .addScaledVector(up, -player.angularVelocity.x * tof * tof * 360)
        .addScaledVector(right, player.angularVelocity.y * tof * tof * 360);
      centerWorld.y -= 0.5 * 9.81 * tof * tof;

      const pL = this.projectWorld(centerWorld.clone().addScaledVector(right, -6.8), camera);
      const pR = this.projectWorld(centerWorld.clone().addScaledVector(right, 6.8), camera);
      if (pL.inFront && pR.inFront) {
        leftPts.push(pL);
        rightPts.push(pR);
      }
    }

    if (leftPts.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(185, 255, 216, 0.78)';
      ctx.beginPath();
      leftPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.beginPath();
      rightPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();
    }

    const dist = lockedTarget.position.distanceTo(player.position);
    const tof = dist / 1040;
    const leadWorld = lockedTarget.position
      .clone()
      .addScaledVector(lockedTarget.velocity, tof)
      .addScaledVector(player.velocity, -tof * 0.12);
    leadWorld.y += 0.5 * 9.81 * tof * tof;

    const lScreen = this.projectWorld(leadWorld, camera);
    if (lScreen.inFront) {
      ctx.save();
      ctx.strokeStyle = amber;
      ctx.beginPath();
      ctx.arc(lScreen.x, lScreen.y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lScreen.x, lScreen.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = amber;
      ctx.fill();
      ctx.restore();
    }
  }

  /** Text over a soft dark halo, readable over cloud, sea and terrain alike. */
  private text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number): void {
    const blur = ctx.shadowBlur;
    const colour = ctx.shadowColor;
    ctx.shadowColor = 'rgba(0, 12, 24, 0.9)';
    ctx.shadowBlur = 5 * this.dpr;
    ctx.fillText(str, x, y);
    ctx.fillText(str, x, y);
    ctx.shadowBlur = blur;
    ctx.shadowColor = colour;
  }

  /** Screen areas the fixed instruments use, as [left, top, right, bottom]. */
  private instrumentZones(cx: number, cy: number, compact: boolean): Array<[number, number, number, number]> {
    const spread = compact ? 136 : 195;
    const halfH = compact ? 68 : 88;
    return [
      [cx - spread - 68, cy - halfH - 22, cx - spread + 26, cy + halfH + 50], // Speed
      [cx + spread - 8, cy - halfH - 20, cx + spread + 110, cy + halfH + 34], // Altitude
      [cx + 90, cy - 62, cx + 168, cy + 78], // Launch range scale
      [0, 0, 340, 132], // Telemetry and key hints
      [cx - 320, 0, cx + 320, 92], // Radio
      [12, this.height - 222, 220, this.height], // Radar scope
      [this.width - 330, this.height - 172, this.width, this.height], // Aircraft and weapons
    ];
  }

  private drawTargetsAndDlz(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    combat: TacticalDirector,
    camera: THREE.PerspectiveCamera,
    green: string,
    amber: string,
    red: string,
    cyan: string,
    magenta: string,
    compact: boolean
  ): void {
    const locked = combat.getLockedTarget();

    if (locked && combat.radarLockProgress >= 0.65) {
      this.drawDlzStaple(ctx, cx + 114, cy - 58, 116, state, locked, combat, green, amber, red, magenta);
    }

    // Labels go nearest-first into free space beside their symbol, never over an instrument or another label.
    const taken = this.instrumentZones(cx, cy, compact);
    const label = (x: number, y: number, gap: number, lines: string[], always = false): void => {
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const h = lines.length * 13;
      const spots: Array<[number, number]> = [
        [x + gap, y - h / 2],
        [x - gap - w, y - h / 2],
        [x - w / 2, y + gap],
        [x - w / 2, y - gap - h],
        [x + gap, y + gap],
        [x - gap - w, y + gap],
        [x + gap, y - gap - h],
        [x - gap - w, y - gap - h],
      ];
      const free = ([l, t]: [number, number]) =>
        l > 4 && l + w < this.width - 4 && !taken.some((r) => l < r[2] + 3 && l + w > r[0] - 3 && t < r[3] + 1 && t + h > r[1] - 1);
      const spot = spots.find(free) ?? (always ? spots[0] : null);
      if (!spot) return;
      taken.push([spot[0], spot[1], spot[0] + w, spot[1] + h]);
      ctx.textAlign = 'left';
      lines.forEach((line, i) => this.text(ctx, line, spot[0], spot[1] + 10 + i * 13));
    };
    const ordered = [...combat.vectors].sort(
      (a, b) =>
        Number(b.id === locked?.id) - Number(a.id === locked?.id) ||
        a.position.distanceToSquared(state.position) - b.position.distanceToSquared(state.position)
    );
    const visible = ordered.filter((v) => {
      if (!v.alive) return false;
      // A hostile needs a sensor track, or to be close enough to see.
      if (v.faction !== 'hostile' || combat.getTrackFor(v)) return true;
      return !v.terrainMaskedFromPlayer && v.position.distanceTo(state.position) <= 3000;
    });
    // Far targets of one sort that fall on the same spot share a symbol with a count, instead of a pile of symbols.
    const groups = new Map<string, number>();
    const hidden = new Set<string>();
    const shown: Array<{ id: string; sort: string; x: number; y: number }> = [];
    for (const v of visible) {
      const q = this.projectWorld((v.faction === 'hostile' && combat.getTrackFor(v)?.position) || v.position, camera);
      if (!q.inFront) continue;
      const alone = v.id === locked?.id || v.awacsPriorityTarget || v.position.distanceTo(state.position) < 4000;
      const sort = `${v.faction} ${v.ewJammingActive ? 'jam' : v.isNaval ? 'sea' : v.isGround ? 'land' : 'air'}`;
      const lead = alone ? null : shown.find((s) => s.sort === sort && Math.hypot(s.x - q.x, s.y - q.y) < 26);
      if (lead) {
        groups.set(lead.id, (groups.get(lead.id) ?? 1) + 1);
        hidden.add(v.id);
        continue;
      }
      if (!alone) shown.push({ id: v.id, sort, x: q.x, y: q.y });
      taken.push([q.x - 11, q.y - 11, q.x + 11, q.y + 11]);
    }
    for (const v of visible) {
      if (hidden.has(v.id)) continue;
      const count = groups.has(v.id) ? ` ×${groups.get(v.id)}` : '';
      const track = v.faction === 'hostile' ? combat.getTrackFor(v) : null;
      const p = this.projectWorld(track ? track.position : v.position, camera);
      const distM = v.position.distanceTo(state.position);
      const distLabel = distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${Math.round(distM)} m`;
      const isLocked = locked?.id === v.id;

      if (!p.inFront || p.x < 24 || p.x > this.width - 24 || p.y < 24 || p.y > this.height - 24) {
        if (isLocked || v.awacsPriorityTarget) {
          const localDir = v.position
            .clone()
            .sub(state.position)
            .applyQuaternion(camera.quaternion.clone().invert());
          const ang = Math.atan2(-localDir.y, localDir.x);
          const rx = cx + Math.cos(ang) * 155;
          const ry = cy + Math.sin(ang) * 155;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ang);
          ctx.fillStyle = isLocked ? red : amber;
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-6, -5);
          ctx.lineTo(-6, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        continue;
      }

      ctx.save();
      if (v.faction === 'friendly') {
        ctx.strokeStyle = cyan;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = cyan;
        ctx.font = '600 12.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
        if (distM < 12000) label(p.x, p.y, 15, [`${v.callsign}${count}`]);
      } else {
        const solidLock = isLocked && combat.radarLockProgress >= 0.65;
        const baseCol = solidLock ? red : v.ewJammingActive ? magenta : v.isGround ? amber : green;
        ctx.strokeStyle = baseCol;
        ctx.fillStyle = baseCol;
        ctx.lineWidth = isLocked ? 1.7 : 1.15;

        if (v.kind === 'ew_jammer' || v.ewJammingActive) {
          // Pulsing Electronic Warfare Hexagon Reticle!
          const rHex = 11;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const hx = p.x + Math.cos(a) * rHex;
            const hy = p.y + Math.sin(a) * rHex;
            if (k === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        } else if (v.isGround) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 10);
          ctx.lineTo(p.x + 10, p.y);
          ctx.lineTo(p.x, p.y + 10);
          ctx.lineTo(p.x - 10, p.y);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.strokeRect(p.x - 10, p.y - 10, 20, 20);
        }

        // AWACS Priority Tasking Outer Command Brackets!
        if (v.awacsPriorityTarget) {
          ctx.strokeStyle = amber;
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(p.x - 15, p.y - 15, 30, 30);
          ctx.setLineDash([]);
        }

        if (v.hp < v.maxHp) {
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(p.x - 12, p.y - 18, 24, 3);
          ctx.fillStyle = red;
          ctx.fillRect(p.x - 12, p.y - 18, 24 * Math.max(0, v.hp / v.maxHp), 3);
        }

        ctx.font = '600 12.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
        if (isLocked) {
          const s = 18 - combat.radarLockProgress * 5;
          ctx.strokeStyle = baseCol;
          ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
          ctx.fillStyle = baseCol;
          const unit = unitName(v.faction === 'hostile' ? combat.enemy : combat.side, this.theatre?.id, v.typeLabel, v.id);
          const ncwBadge = v.ewJammingActive
            ? ' [EW JAM // HOJ]'
            : v.jammedByPlayer
              ? ' [ECM SUPPRESSED]'
              : v.laserDesignated
                ? ' [JTAC LASE]'
                : v.ncwNodeRole === 'iads_c2'
                  ? ' [IADS C2]'
                  : v.awacsPriorityTarget
                    ? ' [AWACS ORDER]'
                    : '';
          label(p.x, p.y, 17, unit ? [v.typeLabel, unit, `${distLabel}${ncwBadge}`] : [v.typeLabel, `${distLabel}${ncwBadge}`], true);
        } else if (distM < 26000) {
          const shortTag = v.ewJammingActive
            ? 'EW JAM'
            : v.ncwNodeRole === 'iads_c2'
              ? 'IADS C2'
              : v.kind === 'sam'
                ? 'ADS'
                : v.awacsPriorityTarget
                  ? 'ORDER'
                  : v.submerged
                    ? 'SUB?'
                  : v.shipClass === 'sea_drone' || v.shipClass === 'missile_boat'
                    ? 'BOAT'
                  : v.isNaval
                    ? 'SHIP'
                    : v.isGround
                    ? 'GND'
                    : v.rwrCode;
          label(p.x, p.y, 16, [track?.bearingOnly ? `${shortTag}${count}` : `${shortTag}${count} ${distLabel}`]);
        }
      }
      ctx.restore();
    }
    this.nameSights(ctx, state, camera, label);
  }

  /** Writes the names of the nearest monuments and cities over the land, where the battle leaves room for them. */
  private nameSights(ctx: CanvasRenderingContext2D, state: FlightState, camera: THREE.PerspectiveCamera, label: (x: number, y: number, gap: number, lines: string[]) => void): void {
    const here = this.theatre;
    if (!here || !isWarTheater(here.id)) return;
    const write = (all: Array<{ name: string; x: number; z: number; up: number }>, nearM: number, farM: number, most: number, col: string): void => {
      const seen = all.map((o) => ({ o, d: Math.hypot(o.x - state.position.x, o.z - state.position.z) })).filter((q) => q.d > nearM && q.d < farM).sort((a, b) => a.d - b.d);
      ctx.fillStyle = col;
      ctx.font = `600 11.5px ${FONT}`;
      for (const { o, d } of seen.slice(0, most)) {
        const p = this.projectWorld(this.sight.set(o.x, Math.max(THEATERS[here.id].waterLevelM, sampleTheaterTerrainHeight(here.id, o.x, o.z)) + o.up, o.z), camera);
        if (p.inFront && p.x > 30 && p.x < this.width - 30 && p.y > 30 && p.y < this.height - 30) label(p.x, p.y, 6, [`${o.name}  ${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`]);
      }
    };
    ctx.save();
    write((MONUMENTS[here.id] ?? []).map((m) => ({ ...m, up: m.topM + 15 })), 0, 12000, 4, 'rgba(255, 233, 176, 0.9)');
    write(WAR_TOWNS[here.id].filter((t) => t[3] >= 4).map(([name, x, z]) => ({ name, x, z, up: 250 })), 4000, 40000, 3, 'rgba(236, 240, 232, 0.8)');
    ctx.restore();
  }

  private drawDlzStaple(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    h: number,
    player: FlightState,
    target: VectorEntity,
    combat: TacticalDirector,
    green: string,
    amber: string,
    red: string,
    magenta: string
  ): void {
    const mSpec = combat.getActiveSlotMunitionSpec();
    const rMaxKm = mSpec.maxRangeKm;
    const rNeKm = mSpec.noEscapeKm;
    const maxScaleKm = Math.max(14, rMaxKm * 1.18);
    const distKm = target.position.distanceTo(player.position) / 1000;
    const kmToY = (km: number) => y + h - THREE.MathUtils.clamp(km / maxScaleKm, 0, 1) * h;

    ctx.save();
    ctx.strokeStyle = green;
    const yMax = kmToY(rMaxKm);
    const yNe = kmToY(rNeKm);
    const yMin = kmToY(0.6);

    ctx.beginPath();
    ctx.moveTo(x, yMax);
    ctx.lineTo(x + 8, yMax);
    ctx.moveTo(x, yMax);
    ctx.lineTo(x, yMin);
    ctx.lineTo(x + 8, yMin);
    ctx.stroke();
    ctx.strokeRect(x, yNe, 5, yMin - yNe);

    const yCur = kmToY(distKm);
    const inRange = distKm <= rMaxKm;
    const isHoj = Boolean(target.ewJammingActive && mSpec.hojCapable);
    ctx.fillStyle = isHoj ? magenta : distKm <= rNeKm ? red : inRange ? amber : green;
    ctx.beginPath();
    ctx.moveTo(x - 2, yCur);
    ctx.lineTo(x - 8, yCur - 4);
    ctx.lineTo(x - 8, yCur + 4);
    ctx.closePath();
    ctx.fill();

    if (inRange) {
      ctx.font = '600 12.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
      this.text(ctx, isHoj ? 'SHOOT HOJ' : distKm <= rNeKm ? 'SHOOT NEZ' : 'SHOOT', x - 22, y + h + 15);
    }
    ctx.restore();
  }

  /**
   * Bottom-Left Multi-Scale Link-16 Battlespace Radar Scope with EW Jamming Strobes & ADS Domes!
   */
  private drawAceCombatRadarScope(
    ctx: CanvasRenderingContext2D,
    state: FlightState,
    combat: TacticalDirector,
    green: string,
    cyan: string,
    amber: string,
    red: string,
    magenta: string
  ): void {
    const r = 92;
    const sx = 20 + r;
    const sy = this.height - 22 - r;
    const rangeM = this.radarRangesM[this.radarZoomIdx];

    ctx.save();
    ctx.shadowBlur = 0;

    const glass = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r);
    glass.addColorStop(0, 'rgba(10, 22, 34, 0.34)');
    glass.addColorStop(1, 'rgba(6, 16, 26, 0.62)');
    ctx.fillStyle = glass;
    ctx.strokeStyle = combat.playerRadarJammedLevel > 0.3 ? magenta : 'rgba(143, 216, 255, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();

    // Range rings + AESA forward 120° FOV cone
    ctx.strokeStyle = 'rgba(143, 216, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.5, 0, Math.PI * 2);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - Math.sin(1.04) * r, sy - Math.cos(1.04) * r);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.sin(1.04) * r, sy - Math.cos(1.04) * r);
    ctx.stroke();

    // ECCM Burn-Through Ring!
    const btPx = Math.min(r, (combat.burnThroughRangeM / rangeM) * r);
    if (combat.hostileEwActive || combat.ewMode === 'ECCM_BURN') {
      ctx.strokeStyle = combat.ewMode === 'ECCM_BURN' ? 'rgba(185, 255, 216, 0.5)' : 'rgba(228, 88, 255, 0.25)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.arc(sx, sy, btPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Hostile Electronic Warfare Jamming Radial Noise Strobes outside Burn-Through Radius!
    const tNow = performance.now() * 0.008;
    for (const brgDeg of combat.activeJammerBearingsDeg) {
      const relRad = THREE.MathUtils.degToRad(brgDeg - state.headingDeg);
      ctx.strokeStyle = 'rgba(228, 88, 255, 0.45)';
      ctx.lineWidth = 1.3;
      for (let k = -2; k <= 2; k++) {
        const jitter = Math.sin(tNow + k * 2.1) * 0.025;
        const a = relRad + k * 0.055 + jitter;
        ctx.beginPath();
        ctx.moveTo(sx + Math.sin(a) * btPx, sy - Math.cos(a) * btPx);
        ctx.lineTo(sx + Math.sin(a) * r, sy - Math.cos(a) * r);
        ctx.stroke();
      }
    }

    const hdgRad = THREE.MathUtils.degToRad(state.headingDeg);
    const cosH = Math.cos(hdgRad);
    const sinH = Math.sin(hdgRad);

    const toRadar = (wx: number, wz: number) => {
      const dx = wx - state.position.x;
      const dz = wz - state.position.z;
      return {
        x: sx + ((dx * cosH + dz * sinH) / rangeM) * r,
        y: sy + ((-dx * sinH + dz * cosH) / rangeM) * r,
      };
    };

    // NCW Kill-Web Datalink Lines
    const enemyC2 = combat.vectors.find((v) => v.alive && v.ncwNodeRole === 'iads_c2');
    if (enemyC2) {
      const c2Pt = toRadar(enemyC2.position.x, enemyC2.position.z);
      ctx.strokeStyle = 'rgba(255, 59, 82, 0.30)';
      ctx.setLineDash([2, 3]);
      for (const v of combat.vectors) {
        if (v.alive && v.faction === 'hostile' && v.id !== enemyC2.id && (v.kind === 'sam' || v.kind === 'shorad' || v.kind === 'ew_jammer')) {
          const vp = toRadar(v.position.x + (v.submerged ? v.contactOffset?.x ?? 0 : 0), v.position.z + (v.submerged ? v.contactOffset?.z ?? 0 : 0));
          ctx.beginPath();
          ctx.moveTo(c2Pt.x, c2Pt.y);
          ctx.lineTo(vp.x, vp.y);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // AWACS Assigned Priority Vector Line
    const priTgt = combat.vectors.find((v) => v.alive && v.awacsPriorityTarget);
    if (priTgt) {
      const pp = toRadar(priTgt.position.x, priTgt.position.z);
      ctx.strokeStyle = 'rgba(255, 190, 61, 0.55)';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pp.x, pp.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Plot Entities & Tiered ADS Threat Domes
    for (const v of combat.vectors) {
      if (!v.alive || hiddenUnderwater(v)) continue;
      const p = toRadar(v.position.x + (v.submerged ? v.contactOffset?.x ?? 0 : 0), v.position.z + (v.submerged ? v.contactOffset?.z ?? 0 : 0));

      if (v.kind === 'sam') {
        const effRange = combat.getEffectiveAdsRangeM(v);
        const samPx = (effRange / rangeM) * r;
        ctx.strokeStyle = v.faction === 'friendly' ? 'rgba(143, 216, 255, 0.28)' : 'rgba(255, 95, 50, 0.38)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, samPx, 0, Math.PI * 2);
        ctx.stroke();
      }

      const isLocked = combat.lockedTargetId === v.id;
      const col =
        v.faction === 'friendly'
          ? cyan
          : isLocked
            ? '#ffffff'
            : v.ewJammingActive
              ? magenta
              : v.isGround
                ? amber
                : red;
      ctx.fillStyle = col;
      ctx.strokeStyle = col;

      if (v.isGround) {
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (v.awacsPriorityTarget) {
        ctx.strokeStyle = amber;
        ctx.strokeRect(p.x - 5.5, p.y - 5.5, 11, 11);
      }
    }

    // Sonobuoys, filled while they hear something
    for (const b of combat.war.buoys) {
      const p = toRadar(b.pos.x, b.pos.z);
      ctx.strokeStyle = ctx.fillStyle = b.holding ? '#ffffff' : cyan;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      if (b.holding) ctx.fill();
      else ctx.stroke();
    }

    // Active Missiles
    for (const m of combat.munitions) {
      if (!m.alive || m.kind === 'BULLET' || m.kind === 'AAA' || m.kind === 'FLARE') continue;
      const p = toRadar(m.position.x, m.position.z);
      ctx.fillStyle = m.faction === 'hostile' ? red : '#ffffff';
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }

    // Ownship Center Delta
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5);
    ctx.lineTo(sx + 4, sy + 4);
    ctx.lineTo(sx - 4, sy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = cyan;
    ctx.font = '600 9px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${(rangeM / 1000).toFixed(0)} km`, sx, sy + r + 15);
    ctx.restore();
  }

  /** The strike that is ready to call in, and those on their way. */
  private drawStrikes(ctx: CanvasRenderingContext2D, combat: TacticalDirector, cyan: string, amber: string, red: string): void {
    const s = combat.strikes;
    const flying = s.rounds.filter((r) => !r.dead && !r.hostile);
    const coming = s.rounds.filter((r) => !r.dead && r.hostile && r.age >= 0);
    if (combat.missionWon || (STRIKE_IDS.every((k) => s.stock[k] <= 0) && !flying.length && !coming.length)) return;
    const x = this.width - 24;
    let y = 58;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.textAlign = 'right';
    const spec = STRIKES[s.selected];
    const left = s.stock[s.selected];
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = left <= 0 ? red : spec.nuclear ? '#ffb04a' : '#ffffff';
    this.text(ctx, `${s.nameOf(s.selected)}   ${left}`, x, y);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#eaf3f8';
    const target = left > 0 ? s.target : null;
    const km = target && spec.aim !== 'space' && spec.aim !== 'orbit' ? `   ${Math.round(target.position.distanceTo(this.eyeAt) / 1000)} km` : '';
    this.text(ctx, target ? `${target.label}${km}` : left > 0 ? 'No target' : 'None left', x, (y += 17));
    ctx.fillStyle = s.confirmSec > 0 ? red : cyan;
    this.text(ctx, s.confirmSec > 0 ? `Press 0 again to confirm   ${Math.ceil(s.confirmSec)}` : flying.length ? '8 strike   9 target   0 order   L watch' : '8 strike   9 target   0 order', x, (y += 16));
    ctx.fillStyle = amber;
    for (const r of flying.slice(0, 5)) this.text(ctx, `${r.name} on ${r.target.label.slice(0, 24)}   ${Math.ceil(s.etaOf(r))} s`, x, (y += 16));
    ctx.fillStyle = red;
    for (const r of coming.slice(0, 3)) this.text(ctx, `INCOMING ${r.name} at ${r.target.label.slice(0, 22)}   ${Math.ceil(s.etaOf(r))} s`, x, (y += 16));
    // The newest one with its way from the side.
    if (flying.length) this.profile.draw(ctx, x - 230, y + 10, 230, 74, flying[flying.length - 1], combat, false);
    ctx.restore();
  }

  /** The picture from the strike camera: black bars, what is flying, and its flight profile. */
  private drawStrikeView(ctx: CanvasRenderingContext2D, cx: number, combat: TacticalDirector, cyan: string, amber: string, red: string): void {
    const r = this.strikeCam!.round!;
    const w = this.width;
    const h = this.height;
    const foot = 176;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#04080c';
    ctx.fillRect(0, 0, w, 44);
    ctx.fillRect(0, h - foot, w, foot);
    const phase = this.profile.phase(r);
    const lost = r.outcome === 'lost';
    ctx.textAlign = 'left';
    ctx.fillStyle = r.hostile || lost ? red : STRIKES[r.kind].nuclear ? '#ffb04a' : '#ffffff';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(r.name, 28, h - foot + 42);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = 'rgba(234, 243, 248, 0.8)';
    ctx.fillText(`${STRIKES[r.kind].what} on ${r.target.label.toLowerCase()}`, 28, h - foot + 62, 300);
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = lost ? red : r.dead ? amber : cyan;
    ctx.fillText(phase, 28, h - foot + 94, 300);
    const eta = combat.strikes.etaOf(r);
    const kmh = Math.round((speedMps(r) * 3.6) / 100) * 100;
    const up = Math.max(0, r.pos.y - combat.strikes.heightAt(r.pos.x, r.pos.z));
    const cells: Array<[string, string]> = [
      ['ALTITUDE', up < 1000 ? `${Math.round(up / 10) * 10} m` : `${kmText(up)} km`],
      ['SPEED', `${kmh.toLocaleString('en-US')} km/h`],
      [r.dead ? 'RESULT' : r.kind === 'satlaunch' ? 'IN ORBIT IN' : 'IMPACT IN', r.dead ? (lost ? 'LOST' : r.kind === 'satlaunch' ? 'IN ORBIT' : 'HIT') : `${Math.ceil(eta)} s`],
    ];
    cells.forEach(([name, value], i) => {
      const x = 28 + i * 104;
      ctx.font = `500 10.5px ${FONT}`;
      ctx.fillStyle = 'rgba(234, 243, 248, 0.6)';
      ctx.fillText(name, x, h - foot + 122);
      ctx.font = `600 17px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(value, x, h - foot + 142, 98);
    });
    this.profile.draw(ctx, 356, h - foot + 16, w - 384, foot - 32, r, combat, true);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(234, 243, 248, 0.75)';
    ctx.textAlign = 'right';
    ctx.fillText('L  back to your jet, which flies itself      .  faster', w - 28, 27);
    ctx.textAlign = 'left';
    ctx.fillText(r.replay ? 'STRIKE CAMERA  ·  REPLAY OF THE IMPACT' : 'STRIKE CAMERA', 28, 27);
    ctx.restore();
  }


  /** The theatre map. The jet holds its course while it is up, and the mouse picks targets. */
  private drawTheatreMap(ctx: CanvasRenderingContext2D, state: FlightState, combat: TacticalDirector, green: string, cyan: string, amber: string, red: string): void {
    if (!this.theatre) return;
    const w = Math.min(1240, this.width - 48);
    const h = this.height - 122;
    const x = (this.width - w) / 2;
    const y = 94;
    const side = 262;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 11, 18, 0.94)';
    ctx.fillRect(x, y, w, h);
    const { id, layout } = this.theatre;
    const v = this.map.fit(layout, x, y, w - side, h);
    if (this.mapZoom > 1) {
      v.spanM /= this.mapZoom;
      v.cx = state.position.x;
      v.cz = state.position.z;
    }
    this.mapView = v;
    const net = this.showNetwork ? combat.network.picture() : null;
    if (net) this.net.draw(ctx, x, y + 34, w - side, h - 34, net, combat, performance.now() / 1000);
    else this.map.draw(ctx, v, id, layout, combat, state, { text: 11 });
    ctx.strokeStyle = 'rgba(143, 216, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);

    this.mapButtons = [];
    // The two sides of the command map.
    const tabs: Array<['map' | 'network', string]> = [['map', 'MAP'], ['network', 'NETWORK']];
    tabs.forEach(([tab, name], i) => {
      const on = (tab === 'network') === this.showNetwork;
      const bx = x + 10 + i * 104;
      ctx.fillStyle = on ? 'rgba(143, 216, 255, 0.92)' : 'rgba(4, 11, 18, 0.82)';
      ctx.fillRect(bx, y + 8, 98, 25);
      ctx.fillStyle = on ? '#04121c' : '#dce9f0';
      ctx.font = `700 12.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(on ? name : `${name}  [B]`, bx + 49, y + 25);
      this.mapButtons.push({ x: bx, y: y + 8, w: 98, h: 25, id: tab });
    });
    const lx = x + w - side + 18;
    const wide = side - 34;
    let ly = y + 28;
    const line = (text: string, col = '#dce9f0', px = 12, weight = 500, gap = px + 6): void => {
      ctx.fillStyle = col;
      ctx.font = `${weight} ${px}px ${FONT}`;
      ctx.fillText(text, lx, ly, wide);
      ly += gap;
    };
    ctx.textAlign = 'left';
    line(`${layout.homeName} against ${layout.enemyName}`, '#ffffff', 14, 700);
    if (combat.getIncomingMissilesOnPlayer().length) line('MISSILE COMING. Press [N] and fly!', red, 14, 700);
    else line(`${Math.round(layout.distanceM / 1000)} km apart. Autopilot is flying.`);
    const goal = combat.goalText;
    if (goal) line(goal, '#ffd873', 12, 600);
    const t = combat.threat;
    if (t) line(`Nearest enemy ${Math.round(t.distM / 1000)} km, bearing ${String(Math.round(t.bearingDeg) % 360).padStart(3, '0')}`, t.distM < 20000 ? amber : '#dce9f0');
    line(combat.hostileIadsLinked ? 'Enemy air defences share one picture' : 'Enemy batteries fight alone', combat.hostileIadsLinked ? amber : green);
    const eye = combat.space.satellites.find((s) => s.side === 'hostile');
    if (eye) line(Number.isFinite(eye.deniedSec) ? (combat.space.isOverhead(eye) ? `${eye.name} is watching you from orbit` : `${eye.name} is back in ${Math.round(combat.space.secondsToPass(eye))} s`) : 'Their spy satellite is destroyed', Number.isFinite(eye.deniedSec) && combat.space.isOverhead(eye) ? amber : green);

    ly += 12;
    const s = combat.strikes;
    if (net) {
      const n = net.nodes.find((q) => q.id === this.net.chosen);
      const say = (text: string, col: string): void => {
        ctx.font = `500 12px ${FONT}`;
        ctx.fillStyle = col;
        let row = '';
        for (const word of text.split(' ')) {
          if (row && ctx.measureText(`${row} ${word}`).width > wide) {
            ctx.fillText(row, lx, ly);
            ly += 16;
            row = word;
          } else row = row ? `${row} ${word}` : word;
        }
        ctx.fillText(row, lx, ly);
        ly += 21;
      };
      if (n) {
        line(n.name, '#ffffff', 14, 700);
        say(n.does, '#dce9f0');
        if (n.loss) say(n.state === 'down' ? n.loss : `${n.side === 'foe' ? 'If you destroy it' : 'If you lose it'}: ${n.loss[0].toLowerCase()}${n.loss.slice(1)}`, n.side === 'foe' ? green : amber);
        const k = combat.network.weaponFor(n);
        if (n.side === 'foe' && n.state !== 'down') say(k ? `Best strike: ${s.nameOf(k)}.` : 'No strike left that can hit it. Use your own weapons.', k ? '#fff2b0' : '#9fb0b8');
      } else say('Click a part of the network to see what it does and what breaks without it. An enemy part becomes the target of your strike.', '#dce9f0');
      ly += 4;
    }
    line('STRIKES', cyan, 12, 700);
    // A long list leaves out the second line of each.
    const tight = net !== null || s.available.length > 8;
    for (const k of STRIKE_IDS) {
      const n = s.stock[k];
      if (n <= 0 && k !== s.selected) continue;
      const on = k === s.selected;
      const spec = STRIKES[k];
      ctx.fillStyle = on ? 'rgba(143, 216, 255, 0.2)' : 'rgba(255, 255, 255, 0.045)';
      ctx.fillRect(lx - 6, ly - 13, wide + 12, tight ? 21 : 32);
      if (on) {
        ctx.fillStyle = spec.nuclear ? '#ffb04a' : cyan;
        ctx.fillRect(lx - 6, ly - 13, 2.5, tight ? 21 : 32);
      }
      this.mapButtons.push({ x: lx - 6, y: ly - 13, w: wide + 12, h: tight ? 21 : 32, id: k });
      ctx.fillStyle = n <= 0 ? red : spec.nuclear ? '#ffcf8f' : '#ffffff';
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(`${n}  ${s.nameOf(k)}`, lx + 2, ly, wide);
      ctx.fillStyle = 'rgba(220, 233, 240, 0.78)';
      ctx.font = `500 10.5px ${FONT}`;
      if (!tight) ctx.fillText(spec.what, lx + 2, ly + 13, wide);
      ly += tight ? 25 : 36;
    }
    const target = s.stock[s.selected] > 0 ? s.target : null;
    ly += 6;
    line(target ? target.label : 'No target for this strike', target ? '#fff2b0' : '#9fb0b8', 13, 600);
    if (target) {
      ctx.fillStyle = s.confirmSec > 0 ? '#b3262e' : STRIKES[s.selected].nuclear ? '#7a4a12' : '#1c5a78';
      ctx.fillRect(lx - 6, ly - 8, wide + 12, 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(s.confirmSec > 0 ? `CONFIRM   ${Math.ceil(s.confirmSec)}` : 'ORDER THE STRIKE   [0]', lx + wide / 2, ly + 12);
      ctx.textAlign = 'left';
      this.mapButtons.push({ x: lx - 6, y: ly - 8, w: wide + 12, h: 30, id: 'launch' });
    }
    ly = y + h - 44;
    line(net ? 'White dots are messages. A cross is a cut line.' : 'Click a target. Wheel to zoom.', 'rgba(220, 233, 240, 0.78)', 11);
    line('[N] back to flying   [.] faster', 'rgba(220, 233, 240, 0.78)', 11);
    ctx.restore();
  }

  /** What a click on the theatre map means. */
  public mapClick(clientX: number, clientY: number): { button: StrikeId | 'launch' | 'map' | 'network' } | { node: NetNode } | { x: number; z: number; withinM: number } | null {
    const x = clientX / this.ui;
    const y = clientY / this.ui;
    const b = this.mapButtons.find((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h);
    if (b) return { button: b.id };
    if (this.showNetwork) {
      const node = this.net.hit(x, y);
      this.net.chosen = node?.id ?? null;
      return node ? { node } : null;
    }
    const v = this.mapView;
    if (!v || x < v.x || x > v.x + v.w || y < v.y || y > v.y + v.h) return null;
    return { ...this.map.toWorld(v, x, y), withinM: (v.spanM / v.w) * 26 };
  }

  public zoomMap(steps: number): void {
    this.mapZoom = THREE.MathUtils.clamp(this.mapZoom * (steps < 0 ? 1.35 : 1 / 1.35), 1, 8);
    if (this.mapZoom < 1.05) this.mapZoom = 1;
  }

  /**
   * Bottom-Right Ace Combat Aircraft Wireframe, Custom Munition Stack & Electronic Warfare Bar
   */
  private drawAceCombatAircraftWidget(
    ctx: CanvasRenderingContext2D,
    state: FlightState,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    green: string,
    cyan: string,
    amber: string,
    red: string,
    magenta: string
  ): void {
    const right = this.width - 26;
    const base = this.height - 30;
    ctx.save();
    ctx.shadowBlur = 0;
    // No box: the picture just darkens softly towards the corner.
    const shade = ctx.createRadialGradient(right, base, 20, right, base, 330);
    shade.addColorStop(0, 'rgba(4, 12, 20, 0.62)');
    shade.addColorStop(0.55, 'rgba(4, 12, 20, 0.22)');
    shade.addColorStop(1, 'rgba(4, 12, 20, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(right - 330, base - 330, 400, 400);

    const hpPct = Math.round((state.hp / Math.max(1, state.maxHp)) * 100);
    const hull = hpPct > 65 ? 'rgba(255, 255, 255, 0.92)' : hpPct > 35 ? amber : red;
    const slots: Array<{ key: string; wType: string; name: string; count: number }> = [
      { key: '1', wType: 'AIM120', name: realWeapon(combat.customLoadout.slot1, this.user).name, count: combat.aim120Count },
      { key: '2', wType: 'AIM9X', name: realWeapon(combat.customLoadout.slot2, this.user).name, count: combat.aim9xCount },
      { key: '3', wType: 'AGM65', name: realWeapon(combat.customLoadout.slot3, this.user).name, count: combat.agm65Count },
      { key: '4', wType: 'AGM88', name: realWeapon(combat.customLoadout.slot4, this.user).name, count: combat.agm88Count },
    ];
    const chosen = slots.find((s) => s.wType === combat.selectedWeapon) ?? slots[0];

    // The chosen weapon, large.
    ctx.textAlign = 'right';
    ctx.fillStyle = chosen.count === 0 ? red : '#ffffff';
    ctx.font = `600 44px ${FONT}`;
    this.text(ctx, chosen.count.toString(), right, base - 88);
    const numW = ctx.measureText(chosen.count.toString()).width;
    ctx.font = `600 19px ${FONT}`;
    this.text(ctx, chosen.name, right - numW - 12, base - 102);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#eaf3f8';
    this.text(ctx, `Gun ${combat.vulcanAmmo}   Flares ${combat.flareCount}`, right - numW - 12, base - 86);
    // How far it goes on these maps, and how far the real one is said to go.
    const mSpec = combat.getActiveSlotMunitionSpec();
    const real = realWeapon(mSpec.code, this.user);
    this.text(ctx, `Range ${mSpec.maxRangeKm} km here   Real ${realRange(real)}`, right, base - 128);
    if (roundsLeft(combat) === 0) {
      ctx.fillStyle = amber;
      ctx.font = `600 14px ${FONT}`;
      this.text(ctx, `${this.autoReload ? 'Reloading by itself, or ' : ''}${reloadHint(combat)}`, right, base - 146);
    }

    // All four, one row, the chosen one underlined.
    const cell = 58;
    slots.forEach((s, i) => {
      const x = right - (3 - i) * cell;
      const on = s === chosen;
      ctx.fillStyle = s.count === 0 ? red : on ? '#ffffff' : 'rgba(232, 242, 248, 0.86)';
      ctx.font = `600 15px ${FONT}`;
      this.text(ctx, s.count.toString(), x, base - 50);
      ctx.font = `500 10.5px ${FONT}`;
      const label = `${s.key}  ${rowName(s.name)}`;
      const over = ctx.measureText(label).width / (cell - 6);
      if (over > 1) ctx.font = `500 ${(10.5 / over).toFixed(1)}px ${FONT}`;
      this.text(ctx, label, x, base - 36);
      ctx.fillStyle = on ? cyan : 'rgba(220, 235, 245, 0.22)';
      ctx.fillRect(x - cell + 10, base - 29, cell - 10, on ? 2.5 : 1);
    });

    // Airframe condition and jammer charge.
    const jx = right - 4 * cell - 26;
    ctx.beginPath();
    spec.hudPlanform.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(jx + px * 30, base - 66 + py * 30) : ctx.lineTo(jx + px * 30, base - 66 + py * 30)));
    ctx.closePath();
    ctx.fillStyle = hpPct > 65 ? 'rgba(255, 255, 255, 0.16)' : hpPct > 35 ? 'rgba(255, 198, 92, 0.25)' : 'rgba(255, 90, 99, 0.32)';
    ctx.fill();
    ctx.strokeStyle = hull;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = hull;
    ctx.font = `600 12px ${FONT}`;
    this.text(ctx, `${hpPct}%`, jx, base - 18);

    const jamCol = combat.ewMode === 'ECM_JAM' ? magenta : combat.ewMode === 'ECCM_BURN' ? green : 'rgba(232, 242, 248, 0.86)';
    const jamName = combat.ewMode === 'ECM_JAM' ? 'Jamming' : combat.ewMode === 'ECCM_BURN' ? 'Burn-through' : 'Jammer ready';
    ctx.textAlign = 'right';
    ctx.fillStyle = jamCol;
    ctx.font = `500 11px ${FONT}`;
    this.text(ctx, jamName, right, base - 8);
    ctx.fillStyle = 'rgba(220, 235, 245, 0.18)';
    ctx.fillRect(right - 3 * cell - 48, base - 14, 128, 3);
    ctx.fillStyle = jamCol;
    ctx.fillRect(right - 3 * cell - 48, base - 14, 128 * (combat.ewCapacitor / 100), 3);
    ctx.restore();
  }

  private drawMissileCamHud(
    ctx: CanvasRenderingContext2D,
    cx: number,
    combat: TacticalDirector,
    cyan: string,
    red: string
  ): void {
    const m = combat.getActivePlayerMissile();
    ctx.fillStyle = cyan;
    ctx.font = '600 13.5px "Saira Semi Condensed", "Inter", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    if (m) {
      const mach = (m.velocity.length() / 320).toFixed(2);
      ctx.fillText(
        `<< WEAPON SEEKER CAM // ${m.munitionCode ?? m.kind} // MACH ${mach} // ${
          m.homeOnJam ? 'HOME-ON-JAM [HOJ]' : m.pitbull ? 'ACTIVE SEEKER' : 'LINK-16 MIDCOURSE'
        } >>`,
        cx,
        74
      );
    } else {
      ctx.fillStyle = red;
      ctx.fillText('<< TARGET PADLOCK CAM // PRESS [K] OR [C] TO RETURN >>', cx, 74);
    }
    ctx.textAlign = 'left';
  }
}
