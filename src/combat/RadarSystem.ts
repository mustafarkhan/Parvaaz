import * as THREE from 'three';
import type { GroundRadar, RadarFit } from '../data/radars';
import { EwMode, FlightState, VectorEntity } from '../types/sim';

/** RWS: search, TWS: search with tracks, STT: single target, ACM: dogfight auto-lock, GMTI: ground, SEA: ships. */
export type RadarMode = 'RWS' | 'TWS' | 'STT' | 'ACM' | 'GMTI' | 'SEA';
export const RADAR_MODES: RadarMode[] = ['TWS', 'RWS', 'STT', 'ACM', 'GMTI', 'SEA'];

export type TrackSource = 'radar' | 'datalink' | 'esm' | 'space' | 'sonar';

export interface RadarTrack {
  id: string;
  /** Last measured position; it is extrapolated from there, not read from the live entity. */
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  source: TrackSource;
  /** 0..1, builds with repeated hits and decays when the target is lost. */
  quality: number;
  ageSec: number;
  /** ESM gives a bearing but no usable range. */
  bearingOnly: boolean;
}

export interface RadarEnvironment {
  ewMode: EwMode;
  /** Radar performance multiplier from the airframe (1 = reference fighter AESA). */
  power: number;
  jammers: Array<{ position: THREE.Vector3; radiusM: number }>;
  awacsOnline: boolean;
  jtac: VectorEntity | null;
  sampleTerrain: (x: number, z: number) => number;
  waterLevelM: number;
}

/** Detection range in metres against a 1 m² target, head-on and unjammed, scaled to the game's arena. */
const REFERENCE_RANGE_M = 27000;
const NOTCH_MPS = 38;
const TRACK_MEMORY_SEC = 7;

interface ScanVolume {
  azHalfDeg: number;
  elHalfDeg: number;
  rangeScale: number;
  hitsPerSec: number;
}

const VOLUMES: Record<RadarMode, ScanVolume> = {
  RWS: { azHalfDeg: 60, elHalfDeg: 30, rangeScale: 1.1, hitsPerSec: 0.9 },
  TWS: { azHalfDeg: 60, elHalfDeg: 25, rangeScale: 1.0, hitsPerSec: 1.6 },
  STT: { azHalfDeg: 65, elHalfDeg: 60, rangeScale: 1.25, hitsPerSec: 6 },
  ACM: { azHalfDeg: 20, elHalfDeg: 30, rangeScale: 0.55, hitsPerSec: 8 },
  GMTI: { azHalfDeg: 50, elHalfDeg: 60, rangeScale: 0.95, hitsPerSec: 1.4 },
  SEA: { azHalfDeg: 60, elHalfDeg: 60, rangeScale: 1.5, hitsPerSec: 1.4 },
};

/** What an unnamed fighter radar does. */
const STANDARD: RadarFit = { type: 'pesa', reach: 1, sideDeg: 60, refresh: 1, jam: 1, whileLocked: 0 };
/** Height of a ground radar's antenna above the ground it stands on. */
const MAST_M = 30;
const GROUND_LOOK_SEC = 0.5;

export class RadarSystem {
  public mode: RadarMode = 'TWS';
  public tracks = new Map<string, RadarTrack>();
  /** Current beam azimuth in degrees off the nose, for display. */
  public sweepAzDeg = 0;

  /** Radars on the ground that send their picture to the jet, and where they stand. */
  public ground: GroundRadar[] = [];
  public readonly groundAt = new THREE.Vector3();
  /** The long-range battery still stands, and its radar with it. */
  public batteryUp = true;

  private fitted: RadarFit = STANDARD;
  private seenFromGround = new Set<string>();
  private groundTimer = 0;
  private readonly volumes = new Map<RadarMode, ScanVolume>();
  private sweepPhase = 0;
  private readonly rel = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();

  public cycleMode(): RadarMode {
    this.mode = RADAR_MODES[(RADAR_MODES.indexOf(this.mode) + 1) % RADAR_MODES.length];
    return this.mode;
  }

  /** Puts another jet's radar in. */
  public fit(radar: RadarFit = STANDARD): void {
    this.fitted = radar;
    this.volumes.clear();
  }

  public get volume(): ScanVolume {
    let v = this.volumes.get(this.mode);
    if (!v) {
      const base = VOLUMES[this.mode];
      const { sideDeg, reach, refresh } = this.fitted;
      // A radar that turns its antenna looks further aside in every mode but the dogfight one.
      const azHalfDeg = this.mode === 'ACM' ? base.azHalfDeg : Math.max(base.azHalfDeg, sideDeg);
      v = { ...base, azHalfDeg, rangeScale: base.rangeScale * reach, hitsPerSec: base.hitsPerSec * refresh };
      this.volumes.set(this.mode, v);
    }
    return v;
  }

  public reset(): void {
    this.tracks.clear();
    this.ground = [];
    this.seenFromGround.clear();
    this.batteryUp = true;
  }

  /** The radars on the ground that work right now. */
  public get groundOnline(): GroundRadar[] {
    return this.ground.filter((g) => !g.battery || this.batteryUp);
  }

  /** Whether a ground radar has this aircraft on its screen: near enough for its echo, and not behind a hill. */
  private groundDetects(v: VectorEntity, env: RadarEnvironment): boolean {
    if (!v.alive || v.isGround || v.isNaval || v.submerged) return false;
    const from = this.groundAt;
    const dist = from.distanceTo(v.position);
    const online = this.groundOnline;
    if (!online.some((g) => dist < g.reachM * Math.max(v.rcs, 1e-4) ** g.echo)) return false;
    for (let i = 1; i < 16; i++) {
      this.rel.lerpVectors(from, v.position, i / 16);
      if (this.rel.y < Math.max(env.waterLevelM, env.sampleTerrain(this.rel.x, this.rel.z))) return false;
    }
    return true;
  }

  private lookFromGround(dt: number, vectors: VectorEntity[], env: RadarEnvironment): void {
    if (!this.ground.length) return;
    this.groundTimer -= dt;
    if (this.groundTimer > 0) return;
    this.groundTimer = GROUND_LOOK_SEC;
    this.groundAt.y = Math.max(env.waterLevelM, env.sampleTerrain(this.groundAt.x, this.groundAt.z)) + MAST_M;
    this.batteryUp = vectors.some((v) => v.alive && v.faction === 'friendly' && v.ncwNodeRole === 'friendly_sam');
    this.seenFromGround = new Set(vectors.filter((v) => v.faction === 'hostile' && this.groundDetects(v, env)).map((v) => v.id));
  }

  public getTrack(id: string | null): RadarTrack | null {
    return id ? this.tracks.get(id) ?? null : null;
  }

  /**
   * Radar-equation detection range: R ∝ RCS^(1/4), reduced by jamming.
   * Exposed so tests and the displays use the same number as the sensor.
   */
  public detectionRangeM(rcs: number, jamLevel: number, env: Pick<RadarEnvironment, 'power' | 'ewMode'>): number {
    const eccm = env.ewMode === 'ECCM_BURN' ? 0.35 : 1;
    const clean = REFERENCE_RANGE_M * env.power * this.volume.rangeScale * Math.pow(Math.max(rcs, 1e-4), 0.25);
    return clean * (1 - 0.72 * THREE.MathUtils.clamp(jamLevel * eccm * this.fitted.jam, 0, 1));
  }

  /** Noise jamming enters through the antenna pattern, so it is strongest when the target lies near the jammer. */
  public jamLevelToward(player: FlightState, targetPos: THREE.Vector3, env: RadarEnvironment): number {
    let level = 0;
    const toTarget = targetPos.clone().sub(player.position).normalize();
    for (const j of env.jammers) {
      const toJam = j.position.clone().sub(player.position);
      const d = toJam.length();
      if (d > j.radiusM || d < 1) continue;
      const strength = THREE.MathUtils.clamp(1.15 - d / j.radiusM, 0, 1);
      const offAxis = Math.acos(THREE.MathUtils.clamp(toJam.divideScalar(d).dot(toTarget), -1, 1));
      const sidelobe = offAxis < 0.14 ? 1 : 0.3 * Math.exp(-(offAxis - 0.14) * 1.6);
      level = Math.max(level, strength * sidelobe);
    }
    return level;
  }

  /** True when the target's closing speed disappears into the ground return behind it. */
  public isNotched(player: FlightState, v: VectorEntity): boolean {
    if (v.isGround || v.isNaval) return false;
    const los = v.position.clone().sub(player.position);
    const lookingDown = los.y < -120;
    if (!lookingDown) return false;
    const radial = Math.abs(v.velocity.dot(los.normalize()));
    return radial < NOTCH_MPS;
  }

  private modeSees(v: VectorEntity): boolean {
    if (this.mode === 'GMTI') return v.isGround;
    if (this.mode === 'SEA') return Boolean(v.isNaval);
    return !v.isGround && !v.isNaval;
  }

  public canDetect(player: FlightState, v: VectorEntity, env: RadarEnvironment): boolean {
    if (!v.alive || v.terrainMaskedFromPlayer || !this.modeSees(v)) return false;
    this.rel.copy(v.position).sub(player.position);
    const dist = this.rel.length();
    this.inv.copy(player.quaternion).invert();
    this.rel.applyQuaternion(this.inv);
    const az = THREE.MathUtils.radToDeg(Math.atan2(this.rel.x, -this.rel.z));
    const el = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(this.rel.y / Math.max(dist, 1), -1, 1)));
    if (Math.abs(az) > this.volume.azHalfDeg || Math.abs(el) > this.volume.elHalfDeg) return false;
    if (this.isNotched(player, v)) return false;
    return dist < this.detectionRangeM(v.rcs, this.jamLevelToward(player, v.position, env), env);
  }

  public update(
    dt: number,
    player: FlightState,
    vectors: VectorEntity[],
    lockedId: string | null,
    env: RadarEnvironment
  ): void {
    this.sweepPhase += dt * (this.mode === 'ACM' ? 5 : 1.7);
    this.sweepAzDeg = Math.sin(this.sweepPhase) * this.volume.azHalfDeg;

    for (const t of this.tracks.values()) {
      t.ageSec += dt;
      t.position.addScaledVector(t.velocity, dt);
      t.quality = Math.max(0, t.quality - dt / TRACK_MEMORY_SEC);
    }

    this.lookFromGround(dt, vectors, env);
    for (const v of vectors) {
      if (!v.alive || v.faction !== 'hostile') {
        this.tracks.delete(v.id);
        continue;
      }
      if (v.submerged) {
        // Below the surface only sonar holds it, and only roughly.
        if ((v.contactSec ?? 0) > 0) {
          this.report(v, 'sonar', dt * 2, false);
          if (v.contactOffset) this.tracks.get(v.id)!.position.add(v.contactOffset);
        } else this.tracks.delete(v.id);
        continue;
      }
      // STT puts all energy on one target. Only an array with many transmitters has some left for the others.
      const share = this.mode !== 'STT' || !lockedId || v.id === lockedId ? 1 : this.fitted.whileLocked;
      if (share > 0 && this.canDetect(player, v, env)) {
        this.report(v, 'radar', dt * this.volume.hitsPerSec * share, false);
        continue;
      }
      const viaAwacs = env.awacsOnline && !v.isGround && v.datalinkVisible;
      const viaJtac = v.isGround && env.jtac !== null && env.jtac.position.distanceTo(v.position) < 15000;
      if (viaAwacs || viaJtac || this.seenFromGround.has(v.id)) {
        this.report(v, 'datalink', dt * 0.8, false);
      } else if ((v.radarEmitting || v.ewJammingActive) && !v.terrainMaskedFromPlayer) {
        // Passive receivers hear an emitter well beyond the range at which the radar could see it.
        const existing = this.tracks.get(v.id);
        if (!existing || existing.source === 'esm' || existing.quality < 0.15) this.report(v, 'esm', dt * 0.7, true);
      }
    }

    const live = new Set(vectors.filter((v) => v.alive).map((v) => v.id));
    for (const [id, t] of this.tracks) {
      if (t.quality <= 0 || !live.has(id)) this.tracks.delete(id);
    }
  }

  /** Records a measurement. Also used by the space layer to drop reconnaissance fixes into the picture. */
  public report(v: VectorEntity, source: TrackSource, gain: number, bearingOnly: boolean): void {
    const t = this.tracks.get(v.id);
    if (!t) {
      this.tracks.set(v.id, {
        id: v.id,
        position: v.position.clone(),
        velocity: v.velocity.clone(),
        source,
        quality: Math.min(1, 0.12 + gain),
        ageSec: 0,
        bearingOnly,
      });
      return;
    }
    t.position.copy(v.position);
    t.velocity.copy(v.velocity);
    t.source = source;
    t.bearingOnly = bearingOnly;
    t.ageSec = 0;
    t.quality = Math.min(1, t.quality + gain + 0.02);
  }
}
