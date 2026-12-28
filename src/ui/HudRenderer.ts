import * as THREE from 'three';
import { damageReport } from '../physics/AirframeDamage';
import { PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { TacticalDirector } from '../combat/TacticalDirector';
import { ControlInputs, FlightState, VectorEntity } from '../types/sim';
import { MUNITION_REGISTRY } from '../weapons/WeaponRegistry';

/**
 * ACE COMBAT 7 x DCS WORLD Diegetic Avionics, EW & Full C2 Battlespace HUD
 */
export class HudRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  private radarRangesM = [16000, 32000, 56000, 84000];
  private radarZoomIdx = 1;
  private fpsSmoothed = 60;

  private readonly _proj = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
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
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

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
    inHangarBriefing: boolean
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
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
    const acGreen = '#3dff9b';
    const acCyan = '#58ebff';
    const acAmber = '#ffbe3d';
    const acRed = '#ff3b52';
    const acMagenta = '#e458ff';

    const incoming = combat.getIncomingMissilesOnPlayer();

    if (incoming.length > 0) {
      this.drawMissileAlertOverlay(ctx, cx, cy, state, incoming[0].position, camera, acRed);
    }

    // A dark edge keeps the symbols readable over bright cloud.
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 3;
    ctx.strokeStyle = acGreen;
    ctx.fillStyle = acGreen;
    ctx.lineWidth = 1.25;

    if (cameraMode === 'missile') {
      this.drawMissileCamHud(ctx, cx, combat, acCyan, acRed);
      ctx.restore();
      return;
    }

    if (combat.playerDown) {
      this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);
      this.drawLossMessage(ctx, cx, this.height * 0.8, combat, acRed);
      ctx.restore();
      return;
    }

    // 1. Top-Left NCW Link-16, IADS & EW Spectrum Telemetry
    this.drawTopLeftScoreTelemetry(ctx, combat, spec, acCyan, acGreen, acAmber, acMagenta);

    // 2. Top-Center Ace Combat 7 Radio Transmission Banner (AWACS BRAA Orders & Comms)
    this.drawAceCombatRadioBanner(ctx, cx, combat, acCyan, acGreen, acAmber, acRed);

    // In 3D Cockpit mode, keep center collimated symbology constrained slightly tighter to fit inside the 3D HUD Combiner Glass!
    const hudCenterY = cameraMode === 'cockpit' ? cy - 22 : cy;

    // 3. Aircraft Boresight Waterline & Flight Path Marker
    const noseWorld = state.position
      .clone()
      .add(new THREE.Vector3(0, 0, -1500).applyQuaternion(state.quaternion));
    const bore = this.projectWorld(noseWorld, camera);
    if (bore.inFront) {
      this.drawWaterline(ctx, bore.x, bore.y, acGreen);
    }

    if (state.speedTas > 8) {
      const velWorld = state.position
        .clone()
        .addScaledVector(state.velocity.clone().normalize(), 1500);
      const fpm = this.projectWorld(velWorld, camera);
      if (fpm.inFront) {
        this.drawFpm(ctx, fpm.x, fpm.y, state, state.fccMode === 'PSM' ? acAmber : acGreen);
      }
    }

    // 4. Mouse Aim Flight Director / HOBS Reticle
    if (inputs.mouseActive && inputs.mouseAimWorldDir) {
      const aimWorld = state.position.clone().addScaledVector(inputs.mouseAimWorldDir, 1500);
      const aimPt = this.projectWorld(aimWorld, camera);
      if (aimPt.inFront) {
        ctx.save();
        const isHobs = combat.selectedWeapon === 'AIM9X';
        ctx.strokeStyle = isHobs ? acAmber : 'rgba(88, 235, 255, 0.82)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(aimPt.x, aimPt.y, isHobs ? 26 : 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Collimated Pitch Ladder + Scrolling Tapes
    this.drawPitchLadder(ctx, cx, hudCenterY, state, camera, cameraMode === 'cockpit');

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
    this.drawCenterTapes(ctx, cx, hudCenterY, state, cameraMode === 'cockpit', acGreen, acAmber, acRed);

    // 7. Bottom-Left Multi-Scale Link-16 Battlespace Radar with EW Jamming Strobes!
    this.drawAceCombatRadarScope(ctx, state, combat, acGreen, acCyan, acAmber, acRed, acMagenta);

    // 8. Bottom-Right Aircraft Planform, Custom Munition Stack & Electronic Warfare Suite Bar!
    this.drawAceCombatAircraftWidget(ctx, state, combat, spec, acGreen, acCyan, acAmber, acRed, acMagenta);

    this.drawDamageList(ctx, state, acAmber, acRed);
    if (state.autoPullUp || state.pullUpWarning) {
      ctx.fillStyle = acRed;
      ctx.textAlign = 'center';
      ctx.font = '800 22px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(state.autoPullUp ? 'AUTO PULL-UP' : 'PULL UP', cx, cy + 120);
    }

    // 9. [N] Full-Screen Translucent NATO Link-16 C2 Battlespace Tactical Display Overlay!
    if (combat.showFullBattlespaceMap) {
      this.drawFullBattlespaceC2Overlay(ctx, cx, cy, state, combat, spec, acGreen, acCyan, acAmber, acRed, acMagenta);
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
      Math.min(this.width, this.height) * 0.36,
      cx,
      cy,
      Math.max(this.width, this.height) * 0.72
    );
    grad.addColorStop(0, 'rgba(255, 30, 50, 0)');
    grad.addColorStop(1, `rgba(255, 25, 48, ${pulse * 0.42})`);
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
      ctx.font = '800 13px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('<< MISSILE ALERT // ECM [J] + CHAFF/FLARE [X] >>', cx, cy - 148);
    }
    ctx.restore();
  }

  private drawTopLeftScoreTelemetry(
    ctx: CanvasRenderingContext2D,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    cyan: string,
    green: string,
    amber: string,
    magenta: string
  ): void {
    ctx.save();
    ctx.shadowBlur = 0;
    const x = 16;
    const y = 42;
    ctx.font = '700 12px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = cyan;
    this.text(ctx, 
      `${spec.shortName} // SCORE ${combat.score.toString().padStart(6, '0')} // WAVE ${combat.waveNumber} // ${combat.difficulty.label} // ${Math.round(this.fpsSmoothed)} FPS`,
      x,
      y
    );

    const ncwText = `LINK-16: ${combat.friendlyAwacsOnline ? 'SKY EYE ONLINE' : 'OFFLINE'} // ENEMY IADS: ${
      combat.hostileIadsLinked ? 'C2 LINKED (FULL RNG)' : 'C2 SEVERED (-46% RNG)'
    }`;
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = combat.hostileIadsLinked ? amber : green;
    this.text(ctx, ncwText, x, y + 15);

    const jamAlert =
      combat.playerRadarJammedLevel > 0.28
        ? `RADAR JAMMED (${Math.round(combat.playerRadarJammedLevel * 100)}% DRFM) — PRESS [J] FOR ECCM BURN-THROUGH!`
        : `SPECTRUM: ${combat.ewMode} (BT ${(combat.burnThroughRangeM / 1000).toFixed(1)}KM) // [T] AWACS ORDER // [N] C2 MAP`;
    ctx.fillStyle = combat.playerRadarJammedLevel > 0.28 ? magenta : cyan;
    this.text(ctx, jamAlert, x, y + 30);
    ctx.restore();
  }

  /** Broken systems, listed above the aircraft panel only when something is broken. */
  private drawDamageList(ctx: CanvasRenderingContext2D, state: FlightState, amber: string, red: string): void {
    const rows = damageReport(state.damage);
    if (rows.length === 0 || state.hp <= 0) return;
    const h = 24 + rows.length * 15;
    const x = this.width - 270;
    const y = this.height - 176 - h;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(30, 6, 8, 0.72)';
    ctx.fillRect(x, y, 252, h);
    ctx.strokeStyle = red;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, 252, h);
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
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

  private drawLossMessage(ctx: CanvasRenderingContext2D, cx: number, cy: number, combat: TacticalDirector, red: string): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 4, 6, 0.55)';
    ctx.fillRect(0, cy - 62, this.width, 112);
    ctx.fillStyle = red;
    ctx.font = '800 34px "Inter", -apple-system, sans-serif';
    ctx.fillText(combat.missionLost ? 'MISSION LOST' : 'JET LOST', cx, cy - 14);
    ctx.fillStyle = '#e8f4ff';
    ctx.font = '600 15px "Inter", -apple-system, sans-serif';
    const spares = combat.sparesLeft;
    const next = combat.missionLost
      ? 'No jets left. The mission starts again.'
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
    ctx.font = '600 11px "Inter", -apple-system, sans-serif';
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
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(`[ ${latest.sender}${latest.roleTag ? ` // ${latest.roleTag}` : ''} ]`, cx, by + 15);

    ctx.fillStyle = '#eef8ff';
    ctx.font = '600 11px "Inter", -apple-system, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, cx, by + 34 + i * 14));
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

    ctx.strokeStyle = 'rgba(61, 255, 155, 0.65)';
    ctx.fillStyle = 'rgba(61, 255, 155, 0.8)';
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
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

  private drawCenterTapes(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    compactCockpit: boolean,
    green: string,
    amber: string,
    red: string
  ): void {
    const spread = compactCockpit ? 136 : 195;
    const lx = cx - spread;
    const rx = cx + spread;
    const halfH = compactCockpit ? 68 : 88;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lx - 60, cy - halfH, 68, halfH * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(61, 255, 155, 0.5)';
    ctx.beginPath();
    ctx.moveTo(lx, cy - halfH);
    ctx.lineTo(lx, cy + halfH);
    ctx.stroke();

    const ias = state.speedIas;
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'right';
    for (let k = Math.max(0, Math.floor((ias - 60) / 10) * 10); k <= ias + 60; k += 10) {
      const y = cy - (k - ias) * 1.5;
      const maj = k % 50 === 0;
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(lx - (maj ? 8 : 4), y);
      ctx.stroke();
      if (maj) this.text(ctx, k.toString(), lx - 11, y + 3);
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(2, 10, 12, 0.85)';
    ctx.fillRect(lx - 52, cy - 10, 48, 20);
    ctx.strokeRect(lx - 52, cy - 10, 48, 20);
    ctx.fillStyle = green;
    ctx.font = '700 12px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'right';
    this.text(ctx, Math.round(ias).toString(), lx - 8, cy + 4);

    ctx.textAlign = 'left';
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    this.text(ctx, `MACH ${state.mach.toFixed(2)}`, lx - 52, cy + halfH + 15);
    ctx.fillStyle = state.overGWarning ? red : green;
    this.text(ctx, `G    ${state.gLoad.toFixed(1)}`, lx - 52, cy + halfH + 28);
    const alphaDeg = THREE.MathUtils.radToDeg(state.alphaRad);
    ctx.fillStyle = Math.abs(alphaDeg) > 25 ? amber : green;
    this.text(ctx, `AOA  ${alphaDeg.toFixed(1)}°`, lx - 52, cy + halfH + 41);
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
    ctx.strokeStyle = 'rgba(61, 255, 155, 0.5)';
    ctx.beginPath();
    ctx.moveTo(rx, cy - halfH);
    ctx.lineTo(rx, cy + halfH);
    ctx.stroke();

    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    for (let f = Math.max(0, Math.floor((altFt - 700) / 100) * 100); f <= altFt + 700; f += 100) {
      const y = cy - (f - altFt) * 0.13;
      const maj = f % 500 === 0;
      ctx.beginPath();
      ctx.moveTo(rx, y);
      ctx.lineTo(rx + (maj ? 8 : 4), y);
      ctx.stroke();
      if (maj) this.text(ctx, (f / 1000).toFixed(1) + 'K', rx + 11, y + 3);
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(2, 10, 12, 0.85)';
    ctx.fillRect(rx + 4, cy - 10, 58, 20);
    ctx.strokeRect(rx + 4, cy - 10, 58, 20);
    ctx.fillStyle = green;
    ctx.font = '700 12px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    this.text(ctx, Math.round(altFt).toLocaleString(), rx + 8, cy + 4);

    const aglFt = Math.max(0, Math.round(state.altitudeAglM * 3.28084));
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = aglFt < 450 ? amber : green;
    this.text(ctx, `AGL ${aglFt} FT`, rx + 4, cy + halfH + 15);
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
      ctx.strokeStyle = 'rgba(61, 255, 155, 0.78)';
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

  /** Text with a thin dark outline, readable over cloud, sea and terrain alike. */
  private text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number): void {
    const blur = ctx.shadowBlur;
    const stroke = ctx.strokeStyle;
    const width = ctx.lineWidth;
    const dash = ctx.getLineDash();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 8, 12, 0.72)';
    ctx.strokeText(str, x, y);
    ctx.fillText(str, x, y);
    ctx.shadowBlur = blur;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
  }

  /** Screen areas the fixed instruments use, as [left, top, right, bottom]. */
  private instrumentZones(cx: number, cy: number, compact: boolean): Array<[number, number, number, number]> {
    const spread = compact ? 136 : 195;
    const halfH = compact ? 68 : 88;
    return [
      [cx - spread - 60, cy - halfH - 20, cx - spread + 26, cy + halfH + 45], // Speed
      [cx + spread - 8, cy - halfH - 20, cx + spread + 86, cy + halfH + 32], // Altitude
      [cx + 90, cy - 62, cx + 168, cy + 78], // Launch range scale
      [0, 0, 480, 80], // Telemetry and key hints
      [cx - 320, 0, cx + 320, 92], // Radio
      [12, this.height - 222, 220, this.height], // Radar scope
      [this.width - 280, this.height - 176, this.width, this.height], // Aircraft and weapons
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
    for (const v of visible) {
      const q = this.projectWorld((v.faction === 'hostile' && combat.getTrackFor(v)?.position) || v.position, camera);
      if (q.inFront) taken.push([q.x - 11, q.y - 11, q.x + 11, q.y + 11]);
    }
    for (const v of visible) {
      const track = v.faction === 'hostile' ? combat.getTrackFor(v) : null;
      const p = this.projectWorld(track ? track.position : v.position, camera);
      const distM = v.position.distanceTo(state.position);
      const distLabel = distM >= 1000 ? `${(distM / 1000).toFixed(1)}KM` : `${Math.round(distM)}M`;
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
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
        if (distM < 12000) label(p.x, p.y, 15, [v.callsign]);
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

        ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
        if (isLocked) {
          const s = 18 - combat.radarLockProgress * 5;
          ctx.strokeStyle = baseCol;
          ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
          ctx.fillStyle = baseCol;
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
          label(p.x, p.y, 17, [`TGT // ${v.typeLabel}`, `${distLabel}${ncwBadge}`], true);
        } else if (distM < 26000) {
          const shortTag = v.ewJammingActive
            ? 'EW JAM'
            : v.ncwNodeRole === 'iads_c2'
              ? 'IADS C2'
              : v.kind === 'sam'
                ? 'ADS'
                : v.awacsPriorityTarget
                  ? 'ORDER'
                  : v.isNaval
                    ? 'SHIP'
                    : v.isGround
                    ? 'GND'
                    : v.rwrCode;
          label(p.x, p.y, 16, [track?.bearingOnly ? shortTag : `${shortTag} ${distLabel}`]);
        }
      }
      ctx.restore();
    }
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
      ctx.font = '800 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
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

    ctx.fillStyle = 'rgba(3, 10, 18, 0.78)';
    ctx.strokeStyle = combat.playerRadarJammedLevel > 0.3 ? magenta : 'rgba(88, 235, 255, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();

    // Range rings + AESA forward 120° FOV cone
    ctx.strokeStyle = 'rgba(88, 235, 255, 0.14)';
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
      ctx.strokeStyle = combat.ewMode === 'ECCM_BURN' ? 'rgba(61, 255, 155, 0.5)' : 'rgba(228, 88, 255, 0.25)';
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
          const vp = toRadar(v.position.x, v.position.z);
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
      if (!v.alive) continue;
      const p = toRadar(v.position.x, v.position.z);

      if (v.kind === 'sam') {
        const effRange = combat.getEffectiveAdsRangeM(v);
        const samPx = (effRange / rangeM) * r;
        ctx.strokeStyle = v.faction === 'friendly' ? 'rgba(88, 235, 255, 0.28)' : 'rgba(255, 95, 50, 0.38)';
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
    ctx.font = '600 9px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(`LINK-16 ${(rangeM / 1000).toFixed(0)}KM [Z] // FULL C2 [N]`, sx - 76, sy + r + 14);
    ctx.restore();
  }

  /**
   * [N] Full-Screen Translucent NATO Link-16 C2 Battlespace Tactical Situation Display (Complete Battlespace Picture!)
   */
  private drawFullBattlespaceC2Overlay(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    state: FlightState,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    green: string,
    cyan: string,
    amber: string,
    red: string,
    magenta: string
  ): void {
    const panelW = Math.min(760, this.width - 80);
    const panelH = Math.min(540, this.height - 110);
    const px0 = cx - panelW * 0.5;
    const py0 = cy - panelH * 0.5;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(3, 10, 18, 0.88)';
    ctx.strokeStyle = 'rgba(88, 235, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(px0, py0, panelW, panelH);
    ctx.strokeRect(px0, py0, panelW, panelH);

    // Header Bar
    ctx.fillStyle = 'rgba(88, 235, 255, 0.14)';
    ctx.fillRect(px0, py0, panelW, 28);
    ctx.fillStyle = cyan;
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(
      `NATO LINK-16 / JTIDS C4ISR COMPLETE BATTLESPACE PICTURE (NORTH-UP 52KM) // PRESS [N] TO CLOSE`,
      px0 + 14,
      py0 + 18
    );

    const mapR = Math.min(panelH * 0.41, 210);
    const mcx = px0 + mapR + 36;
    const mcy = py0 + 36 + (panelH - 44) * 0.5;
    const maxSpanM = 26000; // 26 km radius = 52 km battlespace diameter

    // Compass rings
    ctx.strokeStyle = 'rgba(88, 235, 255, 0.22)';
    ctx.lineWidth = 1;
    for (const frac of [0.25, 0.5, 0.75, 1.0]) {
      ctx.beginPath();
      ctx.arc(mcx, mcy, mapR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(mcx - mapR, mcy);
    ctx.lineTo(mcx + mapR, mcy);
    ctx.moveTo(mcx, mcy - mapR);
    ctx.lineTo(mcx, mcy + mapR);
    ctx.stroke();

    ctx.fillStyle = cyan;
    ctx.font = '600 9px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('N 000°', mcx - 16, mcy - mapR - 6);
    ctx.fillText('E 090°', mcx + mapR + 5, mcy + 3);
    ctx.fillText('S 180°', mcx - 16, mcy + mapR + 13);

    const toNorthMap = (wx: number, wz: number) => ({
      x: mcx + THREE.MathUtils.clamp((wx - state.position.x) / maxSpanM, -1.04, 1.04) * mapR,
      y: mcy + THREE.MathUtils.clamp((wz - state.position.z) / maxSpanM, -1.04, 1.04) * mapR,
    });

    // Plot EW Jamming Cones & ADS Threat Envelopes
    for (const v of combat.vectors) {
      if (!v.alive) continue;
      const pt = toNorthMap(v.position.x, v.position.z);

      if (v.ewJammingActive) {
        const jr = ((v.ewJamRadiusM ?? 18000) / maxSpanM) * mapR;
        ctx.fillStyle = 'rgba(228, 88, 255, 0.08)';
        ctx.strokeStyle = 'rgba(228, 88, 255, 0.45)';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.min(mapR, jr), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (v.kind === 'sam' || v.kind === 'shorad') {
        const sr = (combat.getEffectiveAdsRangeM(v) / maxSpanM) * mapR;
        ctx.fillStyle =
          v.faction === 'friendly' ? 'rgba(88, 235, 255, 0.06)' : 'rgba(255, 59, 82, 0.08)';
        ctx.strokeStyle =
          v.faction === 'friendly' ? 'rgba(88, 235, 255, 0.4)' : 'rgba(255, 59, 82, 0.45)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.min(mapR, sr), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Plot NTDS Symbols + Velocity Leaders + Callsign/Altitude Blocks
    for (const v of combat.vectors) {
      if (!v.alive) continue;
      const pt = toNorthMap(v.position.x, v.position.z);
      const col =
        v.faction === 'friendly' ? cyan : v.ewJammingActive ? magenta : v.isGround ? amber : red;

      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1.4;

      if (v.faction === 'friendly') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.isGround) {
        ctx.strokeRect(pt.x - 5, pt.y - 5, 10, 10);
      } else {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - 6);
        ctx.lineTo(pt.x + 6, pt.y);
        ctx.lineTo(pt.x, pt.y + 6);
        ctx.lineTo(pt.x - 6, pt.y);
        ctx.closePath();
        ctx.stroke();
      }

      if (!v.isGround && v.speedMps > 5) {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + (v.velocity.x / 250) * 14, pt.y + (v.velocity.z / 250) * 14);
        ctx.stroke();
      }

      ctx.font = '600 8.5px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
      const altTag = v.isGround ? 'SFC' : `FL${Math.round((v.position.y * 3.28) / 100).toString().padStart(3, '0')}`;
      ctx.fillText(`${v.callsign} [${altTag}]`, pt.x + 8, pt.y - 2);
      ctx.fillStyle = 'rgba(205, 230, 245, 0.72)';
      ctx.fillText(v.typeLabel.slice(0, 18), pt.x + 8, pt.y + 8);
    }

    // Ownship Center Marker + Heading Ray
    ctx.fillStyle = green;
    ctx.strokeStyle = green;
    ctx.beginPath();
    ctx.arc(mcx, mcy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    const hRad = THREE.MathUtils.degToRad(state.headingDeg);
    ctx.beginPath();
    ctx.moveTo(mcx, mcy);
    ctx.lineTo(mcx + Math.sin(hRad) * 24, mcy - Math.cos(hRad) * 24);
    ctx.stroke();

    // Right-Side Battlespace Force & Electronic Warfare Order of Battle Ledger
    const lx = mcx + mapR + 32;
    let ly = py0 + 50;
    ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = cyan;
    ctx.fillText('C4ISR & EW ORDER OF BATTLE', lx, ly);
    ly += 20;

    const lines: Array<[string, string]> = [
      [`OWNSHIP: ${spec.name}`, green],
      [`RADAR:   ${spec.radarName}`, cyan],
      [`EW POD:  ${spec.ewSuiteName}`, cyan],
      [`EW MODE: ${combat.ewMode} (${Math.round(combat.ewCapacitor)}%) [J]`, combat.ewMode === 'ECM_JAM' ? magenta : green],
      [`BURN-THROUGH: ${(combat.burnThroughRangeM / 1000).toFixed(1)} KM`, green],
      [`ENEMY DRFM JAM: ${Math.round(combat.playerRadarJammedLevel * 100)}%`, combat.playerRadarJammedLevel > 0.25 ? magenta : green],
      [`ENEMY IADS C2: ${combat.hostileIadsLinked ? 'ONLINE (FULL ADS)' : 'SEVERED (-46% ADS)'}`, combat.hostileIadsLinked ? amber : green],
    ];
    ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    for (const [txt, c] of lines) {
      ctx.fillStyle = c;
      ctx.fillText(txt, lx, ly);
      ly += 17;
    }

    ly += 10;
    ctx.fillStyle = amber;
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('AWACS RADIO COMMANDS:', lx, ly);
    ly += 17;
    ctx.font = '600 9px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#cbe4f5';
    for (const cmdLine of [
      '[T] / [Alt+1] Priority BRAA Vector Order',
      '[Alt+2]       Order Wingman Fox-3 Engage',
      '[Alt+3]       ELINT Triangulate EW & SAMs',
      '[Alt+4]       Theater Force SitRep',
      '[J] or [Y]    Cycle STBY / ECM / ECCM HOJ',
    ]) {
      ctx.fillText(cmdLine, lx, ly);
      ly += 15;
    }

    ctx.restore();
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
    const wx = this.width - 270;
    const wy = this.height - 168;

    ctx.save();
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(3, 10, 18, 0.74)';
    ctx.strokeStyle = 'rgba(88, 235, 255, 0.30)';
    ctx.lineWidth = 1;
    ctx.fillRect(wx, wy, 252, 150);
    ctx.strokeRect(wx, wy, 252, 150);

    const hpPct = Math.round((state.hp / Math.max(1, state.maxHp)) * 100);
    const hullCol = hpPct > 65 ? green : hpPct > 35 ? amber : red;

    const jx = wx + 46;
    const jy = wy + 66;
    const jScale = 35;

    ctx.save();
    ctx.strokeStyle = hullCol;
    ctx.fillStyle =
      hpPct > 65
        ? 'rgba(61, 255, 155, 0.14)'
        : hpPct > 35
          ? 'rgba(255, 190, 61, 0.16)'
          : 'rgba(255, 59, 82, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    spec.hudPlanform.forEach(([px, py], idx) => {
      const sx = jx + px * jScale;
      const sy = jy + py * jScale;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = cyan;
    ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(spec.shortName, jx, wy + 16);
    ctx.fillStyle = hullCol;
    ctx.fillText(`DMG ${100 - hpPct}%`, jx, wy + 120);

    // 4-Slot Custom Airframe Weapon Stack!
    const sx = wx + 95;
    ctx.textAlign = 'left';
    ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = green;
    ctx.fillText(`GUN  ${combat.vulcanAmmo.toString().padStart(4, ' ')}`, sx, wy + 18);

    const slots: Array<{ key: string; wType: string; label: string; count: number }> = [
      { key: '1', wType: 'AIM120', label: `${MUNITION_REGISTRY[combat.customLoadout.slot1].shortHud} BVR`, count: combat.aim120Count },
      { key: '2', wType: 'AIM9X', label: `${MUNITION_REGISTRY[combat.customLoadout.slot2].shortHud} WVR`, count: combat.aim9xCount },
      { key: '3', wType: 'AGM65', label: `${MUNITION_REGISTRY[combat.customLoadout.slot3].shortHud} A2G`, count: combat.agm65Count },
      { key: '4', wType: 'AGM88', label: `${MUNITION_REGISTRY[combat.customLoadout.slot4].shortHud} ARM`, count: combat.agm88Count },
    ];

    slots.forEach((sl, idx) => {
      const y = wy + 37 + idx * 17;
      const active = combat.selectedWeapon === sl.wType;
      ctx.fillStyle = active ? cyan : 'rgba(160, 195, 215, 0.58)';
      if (active) {
        ctx.fillRect(sx - 6, y - 9, 2.5, 11);
      }
      ctx.fillText(`[${sl.key}] ${sl.label.slice(0, 13)}`, sx, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = sl.count === 0 ? red : active ? green : cyan;
      ctx.fillText(sl.count.toString(), wx + 242, y);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = amber;
    ctx.fillText(`[X] CM ${combat.flareCount}`, sx, wy + 114);
    ctx.fillStyle = cyan;
    ctx.fillText(`[T] AWACS`, sx + 78, wy + 114);

    // Electronic Warfare Mode & Capacitor Strip along bottom of widget!
    const ewCol = combat.ewMode === 'ECM_JAM' ? magenta : combat.ewMode === 'ECCM_BURN' ? green : cyan;
    ctx.fillStyle = ewCol;
    ctx.font = '700 9px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(`[J] EW: ${combat.ewMode} ${Math.round(combat.ewCapacitor)}%`, wx + 10, wy + 140);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(wx + 162, wy + 133, 80, 6);
    ctx.fillStyle = ewCol;
    ctx.fillRect(wx + 162, wy + 133, 80 * (combat.ewCapacitor / 100), 6);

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
    ctx.font = '700 12px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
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
