import { damageReport } from '../physics/AirframeDamage';
import * as THREE from 'three';
import { PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import { realRange, realWeapon } from '../data/realWeapons';
import { TacticalDirector } from '../combat/TacticalDirector';
import { FlightState, VectorEntity } from '../types/sim';

export type MfdPageId = 'TSD' | 'RDR' | 'TGP' | 'EW' | 'SMS' | 'ENG' | 'SPC';
export const MFD_PAGES: MfdPageId[] = ['TSD', 'RDR', 'TGP', 'EW', 'SMS', 'ENG', 'SPC'];
export const MFD_TILE_PX = 512;

export interface MfdContext {
  state: FlightState;
  combat: TacticalDirector;
  spec: PlayableAircraftSpec;
  timeSec: number;
  user: string;
}

const GREEN = '#3dff9b';
const CYAN = '#58ebff';
const AMBER = '#ffbe3d';
const RED = '#ff4b5e';
const MAGENTA = '#e458ff';
const WHITE = '#e8f4ff';
const DIM = 'rgba(120, 190, 215, 0.35)';
const S = MFD_TILE_PX;

type Ctx = CanvasRenderingContext2D;

function text(ctx: Ctx, s: string, x: number, y: number, col = WHITE, px = 20, align: CanvasTextAlign = 'left'): void {
  ctx.fillStyle = col;
  ctx.font = `600 ${px}px "Saira Semi Condensed", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function bar(ctx: Ctx, x: number, y: number, w: number, frac: number, col: string): void {
  ctx.strokeStyle = DIM;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, 16);
  ctx.fillStyle = col;
  ctx.fillRect(x + 2, y + 2, (w - 4) * THREE.MathUtils.clamp(frac, 0, 1), 12);
}

function relativeBearing(state: FlightState, p: THREE.Vector3): number {
  const brg = THREE.MathUtils.radToDeg(Math.atan2(p.x - state.position.x, -(p.z - state.position.z)));
  return ((brg - state.headingDeg + 540) % 360) - 180;
}

/** Hostile air is a chevron, ground a square, ships a hull, passive bearings a hollow diamond. */
function symbol(ctx: Ctx, x: number, y: number, v: VectorEntity, col: string, hollow: boolean): void {
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (hollow) {
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 8, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 8, y);
  } else if (v.isNaval) {
    ctx.moveTo(x - 11, y - 3);
    ctx.lineTo(x + 11, y - 3);
    ctx.lineTo(x + 6, y + 6);
    ctx.lineTo(x - 6, y + 6);
  } else if (v.isGround) {
    ctx.rect(x - 6, y - 6, 12, 12);
  } else {
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x + 8, y + 7);
    ctx.lineTo(x - 8, y + 7);
  }
  ctx.closePath();
  if (hollow) ctx.stroke();
  else ctx.fill();
}

function drawTsd(ctx: Ctx, c: MfdContext): void {
  const { state, combat } = c;
  const cx = S / 2;
  const cy = S * 0.6;
  const r = 210;
  const range = 36000;
  const hdg = THREE.MathUtils.degToRad(state.headingDeg);
  ctx.save();
  ctx.beginPath();
  ctx.rect(4, 44, S - 8, S - 84);
  ctx.clip();
  ctx.strokeStyle = DIM;
  ctx.lineWidth = 1.5;
  for (const f of [1 / 3, 2 / 3, 1]) circle(ctx, cx, cy, r * f);
  for (const [l, d] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
    const a = THREE.MathUtils.degToRad(d) - hdg;
    text(ctx, l, cx + Math.sin(a) * (r + 14), cy - Math.cos(a) * (r + 14) + 6, CYAN, 18, 'center');
  }
  const at = (p: THREE.Vector3): [number, number] => {
    const a = THREE.MathUtils.degToRad(relativeBearing(state, p));
    const d = (Math.hypot(p.x - state.position.x, p.z - state.position.z) / range) * r;
    return [cx + Math.sin(a) * d, cy - Math.cos(a) * d];
  };
  for (const v of combat.vectors) {
    if (!v.alive) continue;
    const track = v.faction === 'hostile' ? combat.getTrackFor(v) : null;
    if (v.faction === 'hostile' && !track) continue;
    const [x, y] = at(track ? track.position : v.position);
    if ((v.kind === 'sam' || v.isNaval) && !track?.bearingOnly) {
      ctx.strokeStyle = v.faction === 'hostile' ? 'rgba(255,75,94,0.55)' : 'rgba(88,235,255,0.35)';
      ctx.lineWidth = 2;
      circle(ctx, x, y, (combat.getEffectiveAdsRangeM(v) / range) * r);
    }
    const col = v.faction === 'friendly' ? CYAN : v.ewJammingActive ? MAGENTA : v.isGround || v.isNaval ? AMBER : RED;
    symbol(ctx, x, y, v, col, Boolean(track?.bearingOnly));
    if (v.id === combat.lockedTargetId) {
      ctx.strokeStyle = WHITE;
      circle(ctx, x, y, 15);
    }
  }
  symbol(ctx, cx, cy, { isGround: false } as VectorEntity, GREEN, false);
  ctx.restore();
  text(ctx, `HDG ${String(Math.round(state.headingDeg) % 360).padStart(3, '0')}`, 16, S - 16, GREEN);
  text(ctx, `${range / 1000} KM`, S - 16, S - 16, GREEN, 20, 'right');
}

function drawRadar(ctx: Ctx, c: MfdContext): void {
  const { state, combat } = c;
  const x0 = 44;
  const y0 = 56;
  const w = S - 88;
  const h = S - 150;
  const range = combat.radar.mode === 'ACM' ? 12000 : 36000;
  const toX = (az: number) => x0 + w / 2 + (az / 65) * (w / 2);
  ctx.strokeStyle = DIM;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, y0, w, h);
  for (let i = 1; i < 4; i++) {
    line(ctx, x0, y0 + (h * i) / 4, x0 + w, y0 + (h * i) / 4);
    line(ctx, x0 + (w * i) / 4, y0, x0 + (w * i) / 4, y0 + h);
  }
  const half = combat.radar.volume.azHalfDeg;
  ctx.fillStyle = 'rgba(61,255,155,0.06)';
  ctx.fillRect(toX(-half), y0, toX(half) - toX(-half), h);
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 3;
  line(ctx, toX(combat.radar.sweepAzDeg), y0, toX(combat.radar.sweepAzDeg), y0 + h);

  for (const brg of combat.activeJammerBearingsDeg) {
    const az = ((brg - state.headingDeg + 540) % 360) - 180;
    if (Math.abs(az) > 65) continue;
    ctx.fillStyle = `rgba(228,88,255,${0.12 + combat.playerRadarJammedLevel * 0.35})`;
    ctx.fillRect(toX(az) - 13, y0, 26, h * (1 - Math.min(1, combat.burnThroughRangeM / range)));
  }

  const locked = combat.getLockedTarget();
  for (const v of combat.vectors) {
    const t = v.alive && v.faction === 'hostile' ? combat.getTrackFor(v) : null;
    if (!t || t.bearingOnly) continue;
    const az = relativeBearing(state, t.position);
    const d = t.position.distanceTo(state.position);
    if (Math.abs(az) > 65 || d > range) continue;
    const x = toX(az);
    const y = y0 + h - (d / range) * h;
    ctx.globalAlpha = 0.3 + 0.7 * t.quality;
    // Our own radar draws bricks; tracks supplied by others are hollow.
    ctx.strokeStyle = ctx.fillStyle = v === locked ? WHITE : t.source === 'radar' ? GREEN : CYAN;
    ctx.lineWidth = 2.5;
    if (t.source === 'radar') ctx.fillRect(x - 8, y - 5, 16, 10);
    else ctx.strokeRect(x - 8, y - 5, 16, 10);
    ctx.globalAlpha = 1;
    if (v === locked) circle(ctx, x, y, 17);
  }
  if (locked) {
    const d = locked.position.distanceTo(state.position);
    const los = locked.position.clone().sub(state.position).normalize();
    const closure = state.velocity.clone().sub(locked.velocity).dot(los);
    text(ctx, locked.typeLabel.slice(0, 22), x0, S - 62, WHITE, 19);
    text(
      ctx,
      `${(d / 1000).toFixed(1)}KM  ALT ${Math.round(locked.position.y)}M  VC ${Math.round(closure)}`,
      x0,
      S - 36,
      WHITE,
      19
    );
  } else {
    text(ctx, 'NO TARGET DESIGNATED', x0, S - 48, DIM, 19);
  }
  text(ctx, `${combat.radar.mode} [I]`, 16, S - 10, GREEN, 18);
  const jam = combat.playerRadarJammedLevel > 0.25;
  text(ctx, jam ? 'JAMMED' : `${range / 1000} KM`, S - 16, S - 10, jam ? MAGENTA : GREEN, 18, 'right');
}

/** Symbology only: the camera image is composited behind it by the display shader. */
function drawPod(ctx: Ctx, c: MfdContext): void {
  const t = c.combat.getLockedTarget();
  const m = S / 2;
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.5;
  line(ctx, m - 90, m, m - 20, m);
  line(ctx, m + 20, m, m + 90, m);
  line(ctx, m, m - 90, m, m - 20);
  line(ctx, m, m + 20, m, m + 90);
  if (t) {
    ctx.strokeRect(m - 40, m - 40, 80, 80);
    text(ctx, t.typeLabel.slice(0, 24), 16, S - 42, GREEN, 19);
    text(ctx, `RNG ${(t.position.distanceTo(c.state.position) / 1000).toFixed(1)} KM`, 16, S - 16, GREEN, 19);
    text(ctx, t.laserDesignated ? 'LASE' : t.terrainMaskedFromPlayer ? 'MASKED' : 'TRACK', S - 16, S - 16, t.laserDesignated ? AMBER : GREEN, 19, 'right');
  } else {
    text(ctx, 'BORESIGHT', 16, S - 16, GREEN, 19);
  }
}

function drawEw(ctx: Ctx, c: MfdContext): void {
  const { state, combat, timeSec } = c;
  const cx = S / 2;
  const cy = 222;
  ctx.strokeStyle = DIM;
  ctx.lineWidth = 1.5;
  for (const r of [55, 110, 160]) circle(ctx, cx, cy, r);
  for (const v of combat.vectors) {
    if (!v.alive || v.faction !== 'hostile' || (!v.radarEmitting && !v.ewJammingActive) || v.terrainMaskedFromPlayer) continue;
    const a = THREE.MathUtils.degToRad(relativeBearing(state, v.position));
    const r = v.lockingPlayer ? 60 : v.position.distanceTo(state.position) < 16000 ? 110 : 155;
    const x = cx + Math.sin(a) * r;
    const y = cy - Math.cos(a) * r;
    const col = v.lockingPlayer ? RED : v.ewJammingActive ? MAGENTA : AMBER;
    text(ctx, v.rwrCode, x, y + 7, col, 21, 'center');
    if (v.lockingPlayer) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 2.5;
      circle(ctx, x, y, 19);
    }
  }
  const flash = Math.floor(timeSec * 6) % 2 === 0;
  for (const m of combat.getIncomingMissilesOnPlayer()) {
    const a = THREE.MathUtils.degToRad(relativeBearing(state, m.position));
    text(ctx, 'M', cx + Math.sin(a) * 30, cy - Math.cos(a) * 30 + 7, flash ? RED : WHITE, 24, 'center');
  }
  const col = combat.ewMode === 'ECM_JAM' ? MAGENTA : combat.ewMode === 'ECCM_BURN' ? GREEN : CYAN;
  text(ctx, `[J] ${combat.ewMode}`, 16, 424, col);
  bar(ctx, 250, 410, S - 270, combat.ewCapacitor / 100, col);
  text(ctx, 'JAM IN', 16, 456, combat.playerRadarJammedLevel > 0.25 ? MAGENTA : WHITE);
  bar(ctx, 250, 442, S - 270, combat.playerRadarJammedLevel, MAGENTA);
  text(ctx, `CM ${combat.flareCount} [X]`, 16, S - 16, AMBER);
  text(ctx, `DECOY ${combat.decoyCount} [O]`, S - 16, S - 16, AMBER, 20, 'right');
}

function drawStores(ctx: Ctx, c: MfdContext): void {
  const { combat, spec } = c;
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.5;
  ctx.fillStyle = 'rgba(61,255,155,0.10)';
  ctx.beginPath();
  spec.hudPlanform.forEach(([x, y], i) => {
    const px = S / 2 + x * 95;
    const py = 155 + y * 95;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const rows = [
    [1, 'AIM120', combat.aim120Count],
    [2, 'AIM9X', combat.aim9xCount],
    [3, 'AGM65', combat.agm65Count],
    [4, 'AGM88', combat.agm88Count],
  ] as const;
  rows.forEach(([slot, type, count], i) => {
    const y = 302 + i * 40;
    const on = combat.selectedWeapon === type;
    if (on) {
      ctx.fillStyle = 'rgba(61,255,155,0.2)';
      ctx.fillRect(12, y - 25, S - 24, 35);
    }
    const col = count === 0 ? RED : on ? GREEN : WHITE;
    text(ctx, `${slot}  ${realWeapon(combat.getActiveSlotMunitionSpec(slot).code, c.user).name}`, 24, y, col, 23);
    text(ctx, `x${count}`, S - 24, y, col, 23, 'right');
  });
  text(ctx, `GUN ${combat.vulcanAmmo}`, 24, S - 20, AMBER);
  const real = realWeapon(combat.getActiveSlotMunitionSpec().code, c.user);
  text(ctx, `REAL RANGE ${realRange(real).toUpperCase()}`, S - 24, S - 20, WHITE, 18, 'right');
}

function drawEngine(ctx: Ctx, c: MfdContext): void {
  const { state } = c;
  const rows: Array<[string, number, string, string]> = [
    ['RPM', state.engineRpm, `${Math.round(state.engineRpm * 100)}%`, GREEN],
    ['THROTTLE', state.throttle, `${Math.round(state.throttle * 100)}%`, GREEN],
    ['AFTERBURNER', state.afterburner, `${Math.round(state.afterburner * 100)}%`, AMBER],
    ['FUEL', state.fuelKg / 8200, `${Math.round(state.fuelKg)} KG`, state.fuelKg < 1200 ? RED : CYAN],
    ['AIRFRAME', state.hp / state.maxHp, `${Math.round((state.hp / state.maxHp) * 100)}%`, state.hp < state.maxHp * 0.4 ? RED : GREEN],
  ];
  rows.forEach(([label, frac, value, col], i) => {
    const y = 88 + i * 64;
    text(ctx, label, 24, y);
    text(ctx, value, S - 24, y, col, 20, 'right');
    bar(ctx, 24, y + 12, S - 48, frac, col);
  });
  const broken = damageReport(state.damage).slice(0, 2);
  broken.forEach((r, i) => text(ctx, r.label, 24, 432 + i * 38, r.level < 0.35 ? RED : AMBER, 23));
  if (broken.length > 0) return;
  text(ctx, `MACH ${state.mach.toFixed(2)}   G ${state.gLoad.toFixed(1)}`, 24, 432, WHITE, 23);
  text(ctx, `ALT ${Math.round(state.altitudeM)} M   FCS ${state.fccMode}`, 24, 470, WHITE, 23);
}

function drawSpace(ctx: Ctx, c: MfdContext): void {
  const { space } = c.combat;
  space.satellites.forEach((s, i) => {
    const y = 92 + i * 62;
    const hostile = s.side === 'hostile';
    const denied = s.deniedSec > 0;
    text(ctx, s.name, 24, y, hostile ? RED : CYAN, 22);
    text(ctx, s.role, 270, y, WHITE, 20);
    const status = denied
      ? Number.isFinite(s.deniedSec) ? `DENIED ${Math.ceil(s.deniedSec)}S` : 'DESTROYED'
      : space.isOverhead(s)
        ? 'ACTIVE'
        : `PASS ${Math.ceil(space.secondsToPass(s))}S`;
    text(ctx, status, S - 24, y, denied ? MAGENTA : WHITE, 20, 'right');
  });
  const cd = space.counterspaceCooldown;
  text(ctx, cd > 0 ? `DAZZLER ${Math.ceil(cd)}S` : 'DAZZLER READY [P]', 24, 432, cd > 0 ? AMBER : GREEN, 22);
  if (c.combat.playerExposedSec > 0) text(ctx, 'POSITION EXPOSED', 24, 470, RED, 22);
}

const DRAW: Record<MfdPageId, (ctx: Ctx, c: MfdContext) => void> = {
  TSD: drawTsd,
  RDR: drawRadar,
  TGP: drawPod,
  EW: drawEw,
  SMS: drawStores,
  ENG: drawEngine,
  SPC: drawSpace,
};

const TITLES: Record<MfdPageId, string> = {
  TSD: 'SITUATION',
  RDR: 'RADAR',
  TGP: 'TARGET POD',
  EW: 'THREATS / EW',
  SMS: 'STORES',
  ENG: 'ENGINE',
  SPC: 'SPACE',
};

const KEYS = ['[', ']', '\\'];

/** Draws one display into its 512 px tile. */
export function drawMfdPage(ctx: Ctx, tile: number, page: MfdPageId, c: MfdContext): void {
  ctx.save();
  ctx.translate(tile * S, 0);
  ctx.beginPath();
  ctx.rect(0, 0, S, S);
  ctx.clip();
  ctx.fillStyle = page === 'TGP' ? '#000000' : '#030b12';
  ctx.fillRect(0, 0, S, S);
  DRAW[page](ctx, c);
  text(ctx, TITLES[page], 16, 32, CYAN, 22);
  text(ctx, KEYS[tile], S - 16, 32, DIM, 22, 'right');
  ctx.restore();
}
