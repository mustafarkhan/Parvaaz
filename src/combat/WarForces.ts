import * as THREE from 'three';
import type { TacticalDirector } from './TacticalDirector';
import { FlightState, MunitionEntity, VectorEntity, WarForceCounts, WarSide, WarTheaterId } from '../types/sim';
import { atMonument } from '../data/monuments';
import { isWarTheater, safelyOn } from '../world/BattleLayout';
import { BLOCS, isWarSide, shipOf } from './Blocs';
import { unitLooks } from './UnitLooks';
import { createBallisticModel, createMissileModel } from './MissileModels';
import { createSonobuoy, createTorpedoModel } from './UnitModels';

type Ground = (x: number, z: number) => number;

const G = 9.81;
const UP = new THREE.Vector3(0, 1, 0);
/** Vehicle models hang 2.5 m below their group origin. */
const RIDE_M = 2.5;
const DEEP_M = 32;
const PERISCOPE_M = 5;
export const BUOYS_CARRIED = 12;
export const TORPEDOES_CARRIED = 3;
const BUOY_LIFE_SEC = 420;
const BUOY_REACH_M = 3400;
const TORPEDO_REACH_M = 2600;
const TORPEDO_MPS = 46;

/** The friendly plane that jams or listens. */
export const EW_CALLSIGN = 'SILENT EYE';
const JAM_REACH_M = 45000;
/** What is left of the reach of a battery whose radar is being jammed. */
const JAMMED_REACH = 0.8;

/** A submerged boat that no sensor holds at the moment. */
export function hiddenUnderwater(v: VectorEntity): boolean {
  return Boolean(v.submerged) && (v.contactSec ?? 0) <= 0;
}

interface Buoy {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  floating: boolean;
  age: number;
  holding: boolean;
}

/** A shell on its way: what happens when it arrives. */
interface Shell {
  at: THREE.Vector3;
  inSec: number;
  radius: number;
  damage: number;
  owner: VectorEntity;
  /** Unit hit, or null for a miss or a flak burst. */
  targetId: string | null;
  flak: boolean;
}

/**
 * Ground, sea, undersea and drone units: rocket artillery, ballistic missiles, shoulder-launched missiles, flak,
 * convoys, tank battles, helicopters, missile boats, sea drones, submarines that dive, and the sonar and torpedoes that hunt them.
 */
export class WarForces {
  public buoysLeft = BUOYS_CARRIED;
  public torpedoesLeft = TORPEDOES_CARRIED;
  /** Set once a mission has something under water, so the display shows buoys and torpedoes. */
  public hunting = false;
  public buoys: Buoy[] = [];
  private shells: Shell[] = [];
  /** Units whose place has been checked against the border. */
  private settled = new WeakSet<VectorEntity>();
  /** Batteries under the noise of the friendly jamming plane, and their full reach. */
  private jammed = new Map<VectorEntity, number>();
  private sonarTimer = 0;
  private ground: Ground = () => 0;
  private water = -Infinity;
  private reportCooldown = 0;

  constructor(private readonly d: TacticalDirector) {}

  public reset(): void {
    for (const b of this.buoys) this.d.group.remove(b.mesh);
    this.buoys = [];
    this.shells = [];
    this.jammed.clear();
    this.hunting = false;
    this.reportCooldown = 0;
    this.rearm();
  }

  public rearm(): void {
    this.buoysLeft = BUOYS_CARRIED;
    this.torpedoesLeft = TORPEDOES_CARRIED;
  }

  // ---------------------------------------------------------------- spawning

  public spawn(n: WarForceCounts, origin: THREE.Vector3, headingDeg: number, ground: Ground, water: number, beside: THREE.Vector3 = origin): void {
    this.ground = ground;
    this.water = water;
    const own = BLOCS[this.d.side].war;
    const foe = BLOCS[this.d.enemy].war;
    const hdg = THREE.MathUtils.degToRad(headingDeg);
    const wave = this.d.waveNumber;
    const at = (ahead: number, right: number): THREE.Vector3 =>
      new THREE.Vector3(origin.x + Math.sin(hdg) * ahead + Math.cos(hdg) * right, 0, origin.z - Math.cos(hdg) * ahead + Math.sin(hdg) * right);
    const land = (ahead: number, right: number, level: boolean): THREE.Vector3 => {
      const p = at(ahead, right);
      return this.d.findDryGroundSpot(p.x, p.z, level, ground, water).add(new THREE.Vector3(0, RIDE_M, 0));
    };
    const each = (count: number | undefined, make: (i: number) => void): void => {
      for (let i = 0; i < (count ?? 0); i++) make(i);
    };
    const back = (headingDeg + 180) % 360;
    /** Stations fan out left and right of the axis. */
    const fan = (i: number, step: number): number => (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * step + step * 0.3;

    each(n.flakGuns, (i) =>
      this.d.spawnVector({ callsign: `FLAK ${wave}-${i + 1}`, typeLabel: foe.flak, rwrCode: 'AA', faction: 'hostile', kind: 'aaa', position: land(7900 + (i % 3) * 700, fan(i, 1100), true), headingDeg: back, speedMps: 0 })
    );
    each(n.manpadTeams, (i) =>
      this.d.spawnVector({ callsign: `TEAM ${wave}-${i + 1}`, typeLabel: foe.manpad, rwrCode: 'MP', faction: 'hostile', kind: 'manpad', position: land(6900 + (i % 3) * 900, fan(i, 900) - 400, true), headingDeg: back, speedMps: 0 })
    );
    each(n.rocketLaunchers, (i) =>
      this.d.spawnVector({ callsign: `HAIL ${wave}-${i + 1}`, typeLabel: foe.rockets[(i + wave - 1) % foe.rockets.length], rwrCode: 'RA', faction: 'hostile', kind: 'artillery', position: land(10800 + i * 250, fan(i, 700), true), headingDeg: back, speedMps: 0 })
    );
    each(n.ballisticLaunchers, (i) =>
      this.d.spawnVector({ callsign: `ANVIL ${wave}-${i + 1}`, typeLabel: foe.ballistic[(i + wave - 1) % foe.ballistic.length], rwrCode: 'BM', faction: 'hostile', kind: 'ballistic', position: land(12500 + (i % 2) * 2200, fan(i, 2600), true), headingDeg: back, speedMps: 0 })
        .fireCooldown = ((this.d.layout ? 240 : 130) + i * 45) * Math.max(0.8, this.d.difficulty.enemyPause)
    );
    const column = (n.ifvs ?? 0) + (n.convoyTrucks ?? 0);
    const head = column > 0 ? land(9200, -1500, true) : null;
    const sent = { ifv: wave - 1, truck: wave - 1 };
    for (let i = 0; i < column && head; i++) {
      // Fighting vehicles spread evenly along the column.
      const armed = Math.ceil(((i + 1) * (n.ifvs ?? 0)) / column) > Math.ceil((i * (n.ifvs ?? 0)) / column);
      const kind = armed ? 'ifv' : 'truck';
      const p = head.clone().add(new THREE.Vector3(Math.sin(hdg) * i * 48, 0, -Math.cos(hdg) * i * 48));
      p.y = Math.max(ground(p.x, p.z), water + 2) + RIDE_M;
      this.d.spawnVector({ callsign: `CONVOY ${wave}-${i + 1}`, typeLabel: foe[kind][sent[kind]++ % foe[kind].length], rwrCode: armed ? 'IF' : 'TR', faction: 'hostile', kind, position: p, headingDeg: back, speedMps: 11 }).slot = i;
    }
    each(n.reconDrones, (i) => {
      const p = at(6200 + i * 1800, fan(i, 2200));
      p.y = Math.max(water, ground(p.x, p.z)) + 2100;
      this.d.spawnVector({ callsign: `WATCHER ${wave}-${i + 1}`, typeLabel: foe.recon[(i + wave - 1) % foe.recon.length], rwrCode: 'RD', faction: 'hostile', kind: 'drone', role: 'recon', position: p, headingDeg: 90, speedMps: 62, orbitRadiusM: 2300 });
    });

    const ears = (hostile: boolean, i: number): void => {
      const type = BLOCS[hostile ? this.d.enemy : this.d.side].ewPlane;
      if (!type || (!hostile && this.ewPlane())) return;
      const p = at(hostile ? 21000 + i * 3000 : -3000, hostile ? fan(i, 6000) - 5000 : 7000);
      p.y = Math.max(water, ground(p.x, p.z)) + (hostile ? 6200 : 5400);
      this.d.spawnVector({ callsign: hostile ? `WHISPER ${wave}-${i + 1}` : EW_CALLSIGN, typeLabel: type.label, rwrCode: type.jams ? 'EW' : 'EL', faction: hostile ? 'hostile' : 'friendly', kind: 'awacs', ewJammingActive: type.jams, ewJamRadiusM: type.jams ? 18000 : 0, position: p, headingDeg: 90, speedMps: 175, orbitRadiusM: 4200 })
        .radarEmitting = false;
      if (!hostile) this.d.pushRadio(EW_CALLSIGN, type.jams ? '<< On station. Their batteries will see you a fifth later while we are up here. >>' : '<< On station. We hear every radar they switch on, and we pass it to you. >>', 'info', 'EW');
    };
    each(n.jammingPlanes, (i) => ears(true, i));
    each(n.friendlyJammers, (i) => ears(false, i));

    const flight = (hostile: boolean, transport: boolean, i: number, ahead: number, right: number): void => {
      const p = at(ahead, right);
      p.y = Math.max(water, ground(p.x, p.z)) + 90;
      const names = transport ? foe.transportHelo : (hostile ? foe : own).attackHelo;
      this.d.spawnVector({
        callsign: hostile ? `${transport ? 'STORK' : 'HORNET'} ${wave}-${i + 1}` : `LONGBOW ${i + 1}`,
        typeLabel: names[(i + wave - 1) % names.length], rwrCode: hostile ? 'HE' : 'FH', faction: hostile ? 'hostile' : 'friendly', kind: 'helo',
        role: transport ? 'transport' : undefined, position: p, headingDeg: hostile ? back : headingDeg, speedMps: transport ? 62 : 70,
      }).slot = i;
    };
    each(n.attackHelos, (i) => flight(true, false, i, 9600 + i * 260, fan(i, 420) + 500));
    each(n.transportHelos, (i) => flight(true, true, i, 11800 + i * 320, fan(i, 380) - 400));
    each(n.friendlyHelos, (i) => flight(false, false, i, 900 - i * 200, fan(i, 260) - 700));

    each(n.friendlyArmor, (i) =>
      this.d.spawnVector({ callsign: `HAMMER 2-${i + 2}`, typeLabel: BLOCS[this.d.side].tanks[(i + 1) % BLOCS[this.d.side].tanks.length], rwrCode: 'FR', faction: 'friendly', kind: 'tank', position: land(3800 + (i % 2) * 120, fan(i, 160) - 600, false), headingDeg, speedMps: 9 })
    );
    each(n.friendlyRockets, (i) =>
      this.d.spawnVector({ callsign: `THUNDER ${i + 1}`, typeLabel: own.rockets[i % own.rockets.length], rwrCode: 'FA', faction: 'friendly', kind: 'artillery', position: land(1200, 2200 + i * 300, true), headingDeg, speedMps: 0 })
    );
    each(n.loyalWingmen, (i) =>
      this.d.spawnVector({ callsign: `GHOST WING ${i + 1}`, typeLabel: own.loyal, rwrCode: 'LW', faction: 'friendly', kind: 'fighter', role: 'loyal', position: at(-250 - i * 60, i % 2 ? -260 : 260).sub(origin).add(beside).setY(beside.y + 90), headingDeg, speedMps: 250 }).slot = i
    );

    if ((n.attackSubs ?? 0) + (n.underwaterDrones ?? 0) > 0) this.hunting = true;
    if ((n.alliedShips ?? 0) + (n.missileBoats ?? 0) + (n.seaDrones ?? 0) + (n.attackSubs ?? 0) + (n.underwaterDrones ?? 0) === 0) return;
    this.spawnAlliedShips(Math.max(1, n.alliedShips ?? 0), origin, headingDeg);
    const sea = (ahead: number, right: number): THREE.Vector3 | null => {
      const p = at(ahead, right);
      return this.openWater(p, 500);
    };
    each(n.missileBoats, (i) => {
      const p = sea(14500 + (i % 2) * 900, fan(i, 2100));
      const boat = foe.missileBoat[(i + wave - 1) % foe.missileBoat.length];
      if (p) this.d.spawnVector({ callsign: `VIPERFISH ${wave}-${i + 1}`, typeLabel: boat.label, rwrCode: 'MB', faction: 'hostile', kind: 'ship', shipClass: 'missile_boat', shipModel: boat.model, adsBaseRangeM: 0, position: p, headingDeg: back, speedMps: 19 });
    });
    each(n.seaDrones, (i) => {
      const p = sea(10500 + (i % 3) * 700, fan(i, 650));
      const boat = foe.seaDrone[(i + wave - 1) % foe.seaDrone.length];
      if (p) this.d.spawnVector({ callsign: `RAZOR ${wave}-${i + 1}`, typeLabel: boat.label, rwrCode: 'SD', faction: 'hostile', kind: 'ship', shipClass: 'sea_drone', shipModel: boat.model, adsBaseRangeM: 0, position: p, headingDeg: back, speedMps: 23 });
    });
    each(n.attackSubs, (i) => {
      const p = sea(9800 + (i % 2) * 2600, fan(i, 3800));
      if (!p) return;
      const boat = shipOf(this.d.enemy, 'attackSub', wave + i);
      const s = this.d.spawnVector({ callsign: `SHARK ${wave}-${i + 1}`, typeLabel: boat.label, rwrCode: 'SS', faction: 'hostile', kind: 'ship', shipClass: 'submarine', shipModel: boat.model, adsBaseRangeM: 0, depthM: DEEP_M, position: p, headingDeg: back, speedMps: 7 });
      s.phaseSec = 70 + i * 40;
      s.strikeTimer = (75 + i * 45) * this.d.difficulty.enemyPause;
    });
    each(n.underwaterDrones, (i) => {
      const p = sea(8200 + (i % 2) * 900, fan(i, 2400));
      if (p) this.d.spawnVector({ callsign: `EEL ${wave}-${i + 1}`, typeLabel: foe.uuv, rwrCode: 'UV', faction: 'hostile', kind: 'ship', shipClass: 'uuv', adsBaseRangeM: 0, depthM: 18, position: p, headingDeg: back, speedMps: 9 });
    });
  }

  private openWater(near: THREE.Vector3, clearM: number): THREE.Vector3 | null {
    const free = (x: number, z: number): boolean => {
      for (let k = 0; k < 8; k++) if (this.ground(x + Math.cos(k * 0.785) * clearM, z + Math.sin(k * 0.785) * clearM) > this.water - 8) return false;
      return this.ground(x, z) < this.water - 8;
    };
    for (let k = 0; k < 160; k++) {
      const r = 260 * Math.sqrt(k);
      const x = near.x + Math.cos(k * 2.4) * r;
      const z = near.z + Math.sin(k * 2.4) * r;
      if (free(x, z)) return new THREE.Vector3(x, this.water, z);
    }
    return null;
  }

  /** The ships the player protects: a destroyer, then frigates on her quarters. */
  private spawnAlliedShips(count: number, origin: THREE.Vector3, headingDeg: number): void {
    const have = this.d.vectors.filter((v) => v.alive && v.isNaval && v.faction === 'friendly').length;
    const hdg = THREE.MathUtils.degToRad(headingDeg);
    for (let i = have; i < count; i++) {
      const ahead = i === 0 ? 3500 : 2700;
      const right = i === 0 ? 0 : i % 2 ? 1300 : -1300;
      const spot = this.openWater(new THREE.Vector3(origin.x + Math.sin(hdg) * ahead + Math.cos(hdg) * right, 0, origin.z - Math.cos(hdg) * ahead + Math.sin(hdg) * right), 900);
      if (!spot) return;
      const type = shipOf(this.d.side, i === 0 ? 'destroyer' : 'frigate', i === 0 ? 0 : i - 1);
      this.d.spawnVector({
        callsign: ['RESOLUTE', 'VIGILANT', 'STEADFAST'][i] ?? `ESCORT ${i}`,
        typeLabel: type.label,
        rwrCode: 'AD', faction: 'friendly', kind: 'ship', shipClass: i === 0 ? 'destroyer' : 'frigate',
        shipModel: type.model, adsBaseRangeM: i === 0 ? 15000 : 9000, position: spot, headingDeg, speedMps: 8,
      });
    }
  }

  // ---------------------------------------------------------------- each step

  /** Puts ground units that have just appeared on their own country's side of the border, and off the grounds of monuments. */
  public keepToOwnSide(ground: Ground, water: number): void {
    const l = this.d.layout;
    if (!l || !isWarTheater(l.theater)) return;
    for (const v of this.d.vectors) {
      if (this.settled.has(v)) continue;
      this.settled.add(v);
      // The director shrinks one-way drones that it has no model for, but this one is its true size.
      if (v.raidTargetId && unitLooks(v.kind, v.typeLabel)) v.mesh?.scale.setScalar(1);
      if (!v.isGround || v.isNaval || v.structure) continue;
      const own = v.faction === 'hostile' ? this.d.enemy : this.d.side;
      const base = v.faction === 'hostile' ? l.enemyBase : l.homeBase;
      const beyond = (p: { x: number; z: number }): boolean => Math.max(Math.abs(p.x), Math.abs(p.z)) > 32000;
      if (!isWarSide(own) || (!(beyond(v.position) && !beyond(base)) && safelyOn(own, l.theater, v.position.x, v.position.z, 500) && !atMonument(l.theater, v.position.x, v.position.z, 150))) continue;
      const ride = v.position.y - Math.max(water, ground(v.position.x, v.position.z));
      const at = this.spotAtHome(own, l.theater, v, base, ground, water);
      const moved = new THREE.Vector3(at.x, Math.max(water, ground(at.x, at.z)) + ride, at.z).sub(v.position);
      v.position.add(moved);
      v.waypointOrigin.add(moved);
      v.mesh?.position.copy(v.position);
    }
  }

  /** The first level place back towards the unit's own base, clear of the others. */
  private spotAtHome(own: WarSide, id: WarTheaterId, v: VectorEntity, base: { x: number; z: number }, ground: Ground, water: number): { x: number; z: number } {
    const afar = Math.max(Math.abs(base.x), Math.abs(base.z)) > 32000;
    const [fx, fz] = afar ? [base.x, base.z] : [v.position.x, v.position.z];
    const away = Math.hypot(base.x - fx, base.z - fz);
    let best = { x: base.x, z: base.z };
    let least = Infinity;
    for (let k = 0; k < 420; k++) {
      // In steps towards the base, and in turns to all sides of that line.
      const on = afar ? 0 : Math.min(away, Math.floor(k / 6) * 400);
      const r = afar ? 1500 + 300 * Math.sqrt(k) : (k % 6) * 260;
      const a = k * 2.4;
      const x = fx + (away ? ((base.x - fx) / away) * on : 0) + Math.cos(a) * r;
      const z = fz + (away ? ((base.z - fz) / away) * on : 0) + Math.sin(a) * r;
      const y = ground(x, z);
      if (y < water + 6 || (!afar && Math.max(Math.abs(x), Math.abs(z)) > 31000) || !safelyOn(own, id, x, z, 500) || atMonument(id, x, z, 150)) continue;
      if (this.d.vectors.some((o) => o !== v && o.alive && o.isGround && Math.hypot(o.position.x - x, o.position.z - z) < (o.structure ? 300 : 110))) continue;
      let steep = 0;
      for (let i = 0; i < 6; i++) steep = Math.max(steep, Math.abs(ground(x + Math.cos(i * 1.05) * 20, z + Math.sin(i * 1.05) * 20) - y));
      const cost = steep + k * 0.03;
      if (cost < least) [best, least] = [{ x, z }, cost];
    }
    return best;
  }

  public step(dt: number, player: FlightState, ground: Ground, water: number): void {
    this.ground = ground;
    this.water = water;
    this.keepToOwnSide(ground, water);
    this.reportCooldown -= dt;
    for (const s of this.shells) {
      s.inSec -= dt;
      if (s.inSec <= 0) this.landShell(s, player);
    }
    this.shells = this.shells.filter((s) => s.inSec > 0);
    this.updateBuoys(dt);
    this.jamOrListen(dt);
  }

  private ewPlane(): VectorEntity | undefined {
    return this.d.vectors.find((v) => v.alive && v.callsign === EW_CALLSIGN);
  }

  /** The friendly plane shortens the reach of enemy batteries, or tells the player where radars are switched on. */
  private jamOrListen(dt: number): void {
    const plane = this.ewPlane();
    const near = (v: VectorEntity): boolean => plane !== undefined && v.position.distanceTo(plane.position) < JAM_REACH_M;
    for (const [v, full] of this.jammed) {
      if (plane?.ewJammingActive && near(v)) continue;
      v.adsBaseRangeM = full;
      this.jammed.delete(v);
    }
    if (!plane) return;
    for (const v of this.d.vectors) {
      if (!v.alive || v.faction !== 'hostile' || !near(v)) continue;
      if (plane.ewJammingActive) {
        if (v.kind !== 'sam' || v.isNaval || !v.adsBaseRangeM || this.jammed.has(v)) continue;
        this.jammed.set(v, v.adsBaseRangeM);
        v.adsBaseRangeM *= JAMMED_REACH;
      } else if (v.radarEmitting) {
        const known = this.d.radar.getTrack(v.id);
        if (!known || known.source === 'esm') this.d.radar.report(v, 'esm', dt * 0.7, true);
      }
    }
  }

  /** Moves and fights units this class owns. Returns false for those the director handles itself. */
  public updateVector(v: VectorEntity, dt: number, player: FlightState): boolean {
    if (v.role === 'recon') {
      this.watchPlayer(v, player);
      return false;
    }
    if (v.isNaval) {
      if (v.faction === 'friendly') {
        this.guardShip(v, dt, player);
        return false;
      }
      if (v.depthM !== undefined) this.runSubmarine(v, dt, player);
      else if (v.shipClass === 'missile_boat') this.runMissileBoat(v, dt, player);
      else if (v.shipClass === 'sea_drone') this.runSeaDrone(v, dt, player);
      else return false;
      return true;
    }
    switch (v.kind) {
      case 'helo':
        this.flyHelicopter(v, dt, player);
        return true;
      case 'aaa':
        this.settle(v);
        if (v.faction === 'hostile') this.fireFlak(v, player);
        return true;
      case 'manpad':
        this.settle(v);
        if (v.faction === 'hostile') this.fireShoulderMissile(v, player);
        return true;
      case 'artillery':
        this.settle(v);
        this.fireSalvo(v, dt);
        return true;
      case 'ballistic':
        this.settle(v);
        this.fireBallistic(v);
        return true;
      case 'truck':
      case 'ifv':
      case 'tank':
      case 'shorad':
        this.driveAndFight(v, dt);
        // Anti-aircraft vehicles still need the director for their guns and missiles.
        return v.kind !== 'shorad';
      default:
        return false;
    }
  }

  // ---------------------------------------------------------------- ground

  private nearest(v: VectorEntity, reachM: number, want: (o: VectorEntity) => boolean): VectorEntity | null {
    let best: VectorEntity | null = null;
    let bestD = reachM;
    for (const o of this.d.vectors) {
      if (!o.alive || o.faction === v.faction || !want(o)) continue;
      const dist = o.position.distanceTo(v.position);
      if (dist < bestD) {
        bestD = dist;
        best = o;
      }
    }
    return best;
  }

  /** Stands a vehicle on the slope under it. */
  private settle(v: VectorEntity): void {
    const { x, z } = v.position;
    const r = 3.5;
    const y = Math.max(this.water + 0.5, this.ground(x, z));
    const n = new THREE.Vector3(this.ground(x - r, z) - this.ground(x + r, z), 2 * r, this.ground(x, z - r) - this.ground(x, z + r)).normalize();
    const course = v.courseRad ?? 0;
    const back = new THREE.Vector3(-Math.sin(course), 0, Math.cos(course)).projectOnPlane(n).normalize();
    v.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(n, back), n, back));
    v.position.y = y + RIDE_M;
    if (!v.mesh) return;
    v.mesh.position.set(x, y, z).addScaledVector(n, RIDE_M);
    v.mesh.quaternion.copy(v.quaternion);
  }

  private driveAndFight(v: VectorEntity, dt: number): void {
    const armed = v.kind === 'tank' || v.kind === 'ifv';
    const foe = armed ? this.nearest(v, 9000, (o) => o.isGround && o.kind !== 'manpad') : null;
    const dist = foe ? foe.position.distanceTo(v.position) : Infinity;
    const canSee = foe !== null && dist < 2100 && this.d.hasLineOfSight(v.position, foe.position, this.ground, this.water);
    let goal: THREE.Vector3 | null = foe ? foe.position : null;
    if (!goal && v.faction === 'hostile') {
      goal = this.d.vectors.find((o) => o.alive && o.faction === 'friendly' && o.isGround)?.position ?? null;
    }
    const near = goal ? Math.hypot(goal.x - v.position.x, goal.z - v.position.z) : 0;
    const moving = v.speedMps > 0 && goal !== null && !canSee && near > (armed ? 500 : 900);
    v.courseRad ??= Math.atan2(v.velocity.x, -v.velocity.z);
    if (moving && goal) {
      if (v.steerRad === undefined || v.aiTimer % 0.8 < dt) v.steerRad = this.easiestCourse(v.position, Math.atan2(goal.x - v.position.x, v.position.z - goal.z));
      const turn = Math.atan2(Math.sin(v.steerRad - v.courseRad), Math.cos(v.steerRad - v.courseRad));
      v.courseRad += THREE.MathUtils.clamp(turn, -0.45 * dt, 0.45 * dt);
      v.velocity.set(Math.sin(v.courseRad) * v.speedMps, 0, -Math.cos(v.courseRad) * v.speedMps);
      v.position.addScaledVector(v.velocity, dt);
      if (v.aiTimer % 0.35 < dt) this.d.effects.dust(v.position.clone().add(new THREE.Vector3(0, -2, 0)), v.velocity);
    } else {
      v.velocity.set(0, 0, 0);
    }
    this.settle(v);
    if (!foe || !canSee || v.fireCooldown > 0) return;
    const heavy = v.kind === 'tank';
    v.fireCooldown = (heavy ? 6.5 : 3) + Math.random() * 3;
    const dir = foe.position.clone().sub(v.position).normalize();
    const muzzle = v.position.clone().addScaledVector(dir, 6);
    this.d.effects.explosion(muzzle, heavy ? 3.5 : 1.6);
    const hit = Math.random() < (heavy ? 0.42 : 0.35) * (1.25 - dist / 4200);
    const miss = new THREE.Vector3((Math.random() - 0.5) * 34, 0, (Math.random() - 0.5) * 34);
    const at = hit ? foe.position.clone() : foe.position.clone().add(miss);
    if (!hit) at.y = Math.max(this.water, this.ground(at.x, at.z)) + 0.5;
    this.shells.push({ at, inSec: dist / (heavy ? 1600 : 1000), radius: heavy ? 6 : 3, damage: heavy ? 48 : 16, owner: v, targetId: hit ? foe.id : null, flak: false });
  }

  /** Compares a few headings either side of the direct one and takes the gentlest dry slope. */
  private easiestCourse(p: THREE.Vector3, wanted: number): number {
    const y0 = this.ground(p.x, p.z);
    let best = wanted;
    let bestCost = Infinity;
    for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8]) {
      const a = wanted + off;
      let cost = Math.abs(off) * 0.5;
      for (const r of [35, 90]) {
        const h = this.ground(p.x + Math.sin(a) * r, p.z - Math.cos(a) * r);
        cost += h < this.water + 1.5 ? 20 : (Math.abs(h - y0) / r) * 2.4;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = a;
      }
    }
    return best;
  }

  private landShell(s: Shell, player: FlightState): void {
    const { effects } = this.d;
    if (s.flak) {
      effects.flakBurst(s.at);
      const dist = s.at.distanceTo(player.position);
      if (!this.d.playerDown && dist < s.radius) {
        this.d.hurtPlayer(player, { velocity: new THREE.Vector3(0, 300, 0), ownerId: s.owner.id } as MunitionEntity, s.damage * (1.2 - dist / s.radius));
      }
      return;
    }
    const target = this.d.vectors.find((o) => o.id === s.targetId && o.alive);
    effects.explosion(s.at, s.radius);
    if (target) this.d.damageVector(target, this.allyScaled(s.damage, s.owner), player.position, s.owner.typeLabel, false);
  }

  /** On the easiest setting enemy ground fire wears allies down more slowly. */
  private allyScaled(damage: number, from: Pick<VectorEntity, 'faction'>): number {
    return from.faction === 'hostile' && this.d.difficulty.attacksAllies === 'none' ? damage * 0.4 : damage;
  }

  private fireFlak(v: VectorEntity, player: FlightState): void {
    const dist = v.position.distanceTo(player.position);
    if (this.d.playerDown || v.terrainMaskedFromPlayer || dist > 4000 || player.position.y - v.position.y > 3600) return;
    v.lockingPlayer = false;
    if (v.mesh && !v.typeLabel.includes('PHALANX')) {
      const want = Math.atan2(player.position.x - v.position.x, v.position.z - player.position.z);
      v.courseRad = (v.courseRad ?? want) + THREE.MathUtils.clamp(Math.atan2(Math.sin(want - (v.courseRad ?? want)), Math.cos(want - (v.courseRad ?? want))), -0.02, 0.02);
    } else {
      v.courseRad = Math.atan2(player.position.x - v.position.x, v.position.z - player.position.z);
    }
    if (v.fireCooldown > 0) return;
    v.fireCooldown = 1.1 + Math.random() * 0.5;
    if (dist < 2300) this.d.fireShoradAaaBurst(v, player);
    else this.d.spawnTracerBurst(v, player.position.clone().addScaledVector(player.velocity, dist / 1050));
    // The crew leads the jet by eye, so a turning or climbing jet is missed by more.
    const tof = dist / 880;
    const scatter = (22 + dist * 0.018) * this.d.difficulty.gunScatter * this.d.conditions.gunScatter;
    for (let k = 0; k < 2; k++) {
      const at = player.position.clone().addScaledVector(player.velocity, tof);
      at.add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(scatter));
      this.shells.push({ at, inSec: tof + k * 0.25, radius: 38, damage: 9, owner: v, targetId: null, flak: true });
    }
  }

  private fireShoulderMissile(v: VectorEntity, player: FlightState): void {
    if (v.fireCooldown > 0 || (v.roundsLeft ?? 0) <= 0 || this.d.playerDown || v.terrainMaskedFromPlayer) return;
    const to = player.position.clone().sub(v.position);
    const dist = to.length();
    // Heat seekers see less far in cloud, and cannot be aimed at a jet right on the horizon.
    if (dist > 4500 * this.d.conditions.heatRange || dist < 400 || to.y > 3500 || to.y < dist * 0.05 || !this.d.mayEngagePlayer()) return;
    v.fireCooldown = 16 * this.d.difficulty.enemyPause;
    v.roundsLeft = (v.roundsLeft ?? 1) - 1;
    v.courseRad = Math.atan2(to.x, -to.z);
    const aim = v.quaternion.clone();
    v.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), to.normalize(), UP));
    this.d.launchHostileMissile(v, 'player', dist, true);
    v.quaternion.copy(aim);
  }

  private fireSalvo(v: VectorEntity, dt: number): void {
    if ((v.salvoLeft ?? 0) === 0) {
      if (v.fireCooldown > 0) return;
      const target = this.nearest(v, 16500, (o) => o.isGround && o.kind !== 'manpad');
      v.fireCooldown = target ? (42 + Math.random() * 22) * (v.faction === 'hostile' ? this.d.difficulty.enemyPause : 1) : 6;
      if (!target) return;
      v.salvoLeft = 6;
      v.strikeTimer = 0;
      if (this.reportCooldown <= 0) {
        this.reportCooldown = 25;
        if (v.faction === 'hostile') this.d.pushRadio('JTAC REAPER 4-1', `<< Rockets leaving ${v.callsign}, going for ${target.callsign}. Find that launcher! >>`, 'warn');
        else this.d.pushRadio(v.callsign, `<< Rockets away on ${target.typeLabel}. >>`, 'info', 'ARTILLERY');
      }
    }
    v.strikeTimer = (v.strikeTimer ?? 0) - dt;
    if (v.strikeTimer > 0) return;
    const target = this.nearest(v, 17500, (o) => o.isGround && o.kind !== 'manpad');
    v.strikeTimer = 0.55;
    v.salvoLeft = (v.salvoLeft ?? 1) - 1;
    if (!target) return;
    const spotted = v.faction === 'friendly' ? this.d.friendlyJtacOnline : this.d.vectors.some((o) => o.alive && o.role === 'recon');
    const scatter = spotted ? 45 : 95;
    const at = target.position.clone().add(new THREE.Vector3((Math.random() + Math.random() - 1) * scatter, -RIDE_M, (Math.random() + Math.random() - 1) * scatter));
    this.lob(v, at, 'ROCKET');
  }

  private fireBallistic(v: VectorEntity): void {
    if (v.faction !== 'hostile' || (v.roundsLeft ?? 0) <= 0) return;
    if (v.fireCooldown < 30 && !v.salvoShot) {
      v.salvoShot = 1;
      this.d.pushRadio('SPACE CMD', `<< ${v.callsign} is fuelling a ballistic missile. Launch in 30 seconds. Kill the launcher! >>`, 'alert', 'ORBITAL');
    }
    if (v.fireCooldown > 0) return;
    v.fireCooldown = 120 * this.d.difficulty.enemyPause;
    v.salvoShot = 0;
    const target = this.d.vectors.find((o) => o.alive && o.ncwNodeRole === 'friendly_sam') ?? this.nearest(v, 90000, (o) => o.isGround);
    if (!target) return;
    v.roundsLeft = (v.roundsLeft ?? 1) - 1;
    const at = target.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 110, -4, (Math.random() - 0.5) * 110));
    this.lob(v, at, 'BALLISTIC');
    this.d.pushRadio('SPACE CMD', `<< Ballistic missile launch! It is coming down on ${target.callsign}. >>`, 'alert', 'ORBITAL');
  }

  /** Unguided flight: the launch speed is solved so that the round comes down on the point aimed at. */
  private lob(from: VectorEntity, at: THREE.Vector3, kind: 'ROCKET' | 'BALLISTIC', fromAir = false): void {
    const big = kind === 'BALLISTIC';
    const start = from.position.clone().add(new THREE.Vector3(0, big ? 8 : fromAir ? -1.5 : 3, 0));
    const flat = Math.hypot(at.x - start.x, at.z - start.z);
    const T = big ? Math.max(58, flat / 520) : fromAir ? THREE.MathUtils.clamp(flat / 420, 1.5, 9) : THREE.MathUtils.clamp(flat / 430, 9, 30);
    const velocity = at.clone().sub(start).divideScalar(T);
    velocity.y += 0.5 * G * T;
    const mesh = big ? createBallisticModel(from.typeLabel) : createMissileModel('medium');
    mesh.position.copy(start);
    this.d.group.add(mesh);
    if (!fromAir) this.d.effects.launchBlast(start);
    this.d.munitions.push({
      id: this.d.newId('arty'), kind, ownerId: from.id, faction: from.faction, position: start, prevPosition: start.clone(), velocity,
      quaternion: new THREE.Quaternion(), targetId: null, pitbull: false, datalinkSupported: false, damage: big ? 170 : from.faction === 'hostile' ? 13 : 34,
      age: 0, maxLifetime: big ? 150 : 90, motorBurnTime: big ? 11 : fromAir ? 1.1 : 2.2, alive: true, mesh,
    });
  }

  // ---------------------------------------------------------------- helicopters

  /** Low over the ground to the fight. Gunships stop short and fire rockets; transports land soldiers and go back for more. */
  private flyHelicopter(v: VectorEntity, dt: number, player: FlightState): void {
    const p = v.position;
    const enemy = v.faction === 'hostile';
    v.courseRad ??= Math.atan2(v.velocity.x, -v.velocity.z);
    const threat = this.d.munitions.find((m) => m.alive && m.targetId === v.id && m.position.distanceTo(p) < 3500);
    if (threat && (v.flaresLeft ?? 0) > 0 && v.aiTimer % 0.8 < dt) {
      v.flaresLeft = (v.flaresLeft ?? 0) - 1;
      this.d.releaseCountermeasures(v.id, enemy ? 'hostile' : 'friendly', p, v.quaternion, v.velocity);
    }

    const carrier = v.role === 'transport';
    const foe = this.nearest(v, 30000, (o) => o.isGround && o.kind !== 'manpad');
    const landingZone = foe ? foe.position.clone().add(v.waypointOrigin.clone().sub(foe.position).setY(0).normalize().multiplyScalar(1500)) : v.waypointOrigin;
    // `salvoShot` counts the loads landed; an odd phase is the way back.
    const empty = carrier && (v.phaseSec ?? 0) < 0;
    const goal = empty ? v.waypointOrigin : carrier ? landingZone : (foe?.position ?? v.waypointOrigin);
    const dist = Math.hypot(goal.x - p.x, goal.z - p.z);
    const standOff = carrier ? 0 : foe ? 1900 : 300;
    const want = Math.atan2(goal.x - p.x, p.z - goal.z);
    const turn = Math.atan2(Math.sin(want - v.courseRad), Math.cos(want - v.courseRad));
    const turned = THREE.MathUtils.clamp(turn, -0.7 * dt, 0.7 * dt);
    v.courseRad += turned;

    // Slows for the last stretch, and breaks sideways while a missile is on its way.
    let speed = THREE.MathUtils.clamp((dist - standOff) * 0.09, 0, v.speedMps) * (Math.abs(turn) > 1 ? 0.35 : 1);
    const nose = new THREE.Vector3(Math.sin(v.courseRad), 0, -Math.cos(v.courseRad));
    const side = new THREE.Vector3(-nose.z, 0, nose.x);
    let slide = !carrier && foe && dist < standOff + 500 ? Math.sin(v.aiTimer * 0.22 + (v.slot ?? 0) * 2) * 13 : 0;
    if (threat) {
      slide = (v.slot ?? 0) % 2 ? 34 : -34;
      speed = Math.max(speed, 24);
    }
    let landed = false;
    let height = carrier ? 55 : dist < standOff + 700 ? 85 : 45;
    if (carrier && dist < 260) {
      // Down to the ground, wheels at 3 m below the middle.
      height = dist < 45 ? 3 : 3 + dist * 0.2;
      landed = !empty && dist < 45 && p.y - Math.max(this.water, this.ground(p.x, p.z)) < 6;
      if (dist < 45) speed = 0;
    }
    const wish = nose.clone().multiplyScalar(speed).addScaledVector(side, slide);
    const flat = new THREE.Vector3(v.velocity.x, 0, v.velocity.z);
    const push = wish.sub(flat).clampLength(0, 9 * dt);
    flat.add(push);
    let floor = Math.max(this.water, this.ground(p.x, p.z));
    const low = floor;
    for (const t of [2, 4, 7]) floor = Math.max(floor, this.ground(p.x + flat.x * t, p.z + flat.z * t));
    const climb = THREE.MathUtils.clamp((floor + height - p.y) * 0.7, -8, 16);
    const lift = v.velocity.y + THREE.MathUtils.clamp(climb - v.velocity.y, -10 * dt, 14 * dt);
    v.velocity.set(flat.x, lift, flat.z);
    p.addScaledVector(v.velocity, dt);
    p.y = Math.max(p.y, low + 2.9);

    const ahead = flat.dot(nose);
    v.pitchRad = (v.pitchRad ?? 0) + ((landed ? 0 : -0.0034 * ahead - (push.dot(nose) / dt) * 0.014) - (v.pitchRad ?? 0)) * Math.min(1, dt * 1.6);
    v.rollRad = (v.rollRad ?? 0) + ((landed ? 0 : -flat.dot(side) * 0.009 - (turned / dt) * ahead * 0.007) - (v.rollRad ?? 0)) * Math.min(1, dt * 1.8);
    v.quaternion.setFromEuler(new THREE.Euler(v.pitchRad, -v.courseRad, v.rollRad, 'YXZ'));
    v.mesh?.position.copy(p);
    v.mesh?.quaternion.copy(v.quaternion);
    if (p.y - low < 22 && low > this.water && v.aiTimer % 0.3 < dt) this.d.effects.dust(new THREE.Vector3(p.x, low + 1, p.z), side.clone().multiplyScalar(v.aiTimer % 0.6 < 0.3 ? 9 : -9));

    if (carrier) {
      if (empty) {
        if (dist < 300) v.phaseSec = 0;
        return;
      }
      v.phaseSec = landed ? (v.phaseSec ?? 0) + dt : 0;
      if (v.phaseSec < 9) return;
      v.phaseSec = -1;
      const load = v.salvoShot ?? 0;
      v.salvoShot = load + 1;
      if (load >= 2) return;
      const spot = p.clone().addScaledVector(side, 16);
      spot.y = this.ground(spot.x, spot.z) + RIDE_M;
      this.d.spawnVector({ callsign: `${v.callsign} TEAM ${load + 1}`, typeLabel: BLOCS[this.d.enemy].war.manpad, rwrCode: 'MP', faction: 'hostile', kind: 'manpad', position: spot, headingDeg: THREE.MathUtils.radToDeg(v.courseRad), speedMps: 0 });
      this.d.pushRadio('JTAC REAPER 4-1', `<< ${v.callsign} is down and unloading troops with missiles. Stop the next one before it lands! >>`, 'warn');
      return;
    }

    if (enemy) this.shootFromHelicopter(v, player, nose);
    v.strikeTimer = (v.strikeTimer ?? 6 + (v.slot ?? 0) * 3) - dt;
    if (!foe || v.strikeTimer > 0 || dist > 2700 || Math.abs(turn) > 0.25 || threat || !this.d.hasLineOfSight(p, foe.position, this.ground, this.water)) return;
    if ((v.salvoLeft ?? 0) <= 0) v.salvoLeft = 6;
    v.salvoLeft = (v.salvoLeft ?? 6) - 1;
    v.strikeTimer = v.salvoLeft > 0 ? 0.35 : (17 + Math.random() * 8) * (enemy ? this.d.difficulty.enemyPause : 1);
    const scatter = 34;
    this.lob(v, foe.position.clone().addScaledVector(foe.velocity, 5).add(new THREE.Vector3((Math.random() + Math.random() - 1) * scatter, -RIDE_M, (Math.random() + Math.random() - 1) * scatter)), 'ROCKET', true);
  }

  private shootFromHelicopter(v: VectorEntity, player: FlightState, nose: THREE.Vector3): void {
    v.lockingPlayer = false;
    if (v.fireCooldown > 0 || (v.roundsLeft ?? 0) <= 0 || this.d.playerDown || v.terrainMaskedFromPlayer) return;
    const to = player.position.clone().sub(v.position);
    const dist = to.length();
    if (dist > 3800 * this.d.conditions.heatRange || dist < 500 || to.normalize().dot(nose) < 0.6 || !this.d.mayEngagePlayer()) return;
    v.fireCooldown = 20 * this.d.difficulty.enemyPause;
    v.roundsLeft = (v.roundsLeft ?? 1) - 1;
    const aim = v.quaternion.clone();
    v.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), to, UP));
    this.d.launchHostileMissile(v, 'player', dist, true);
    v.quaternion.copy(aim);
  }

  // ---------------------------------------------------------------- munitions of this class

  public flyMunition(m: MunitionEntity, dt: number, player: FlightState, emitSmoke: boolean): void {
    if (m.kind === 'TORPEDO') {
      this.runTorpedo(m, dt, player);
      return;
    }
    // Averaging the speeds before and after gravity keeps the solved arc exact.
    m.position.addScaledVector(m.velocity, dt);
    m.position.y -= 0.5 * G * dt * dt;
    m.velocity.y -= G * dt;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), m.velocity.clone().normalize());
    m.mesh?.position.copy(m.position);
    m.mesh?.quaternion.copy(m.quaternion);
    if (emitSmoke) {
      this.d.effects.missileTrail(m.trailFrom ?? m.prevPosition.clone(), m.position, m.kind === 'BALLISTIC' ? 2.2 : 0.8, m.age < m.motorBurnTime);
      m.trailFrom = m.position.clone();
    }
    const ground = Math.max(this.water, this.ground(m.position.x, m.position.z));
    if (m.age < 1 || m.position.y > ground) return;
    m.position.y = ground;
    const radius = m.kind === 'BALLISTIC' ? 130 : 42;
    this.d.spawnExplosion(m.position, m.kind === 'BALLISTIC' ? 55 : 14, player.position);
    for (const v of this.d.vectors) {
      if (!v.alive || v.submerged || (!v.isGround && !v.isNaval) || (v.faction === 'hostile') === (m.faction === 'hostile')) continue;
      const dist = v.position.distanceTo(m.position);
      if (dist < radius) this.d.damageVector(v, this.allyScaled((m.damage ?? 20) * (1.15 - (0.85 * dist) / radius), m as never), player.position, m.kind === 'BALLISTIC' ? 'BALLISTIC MISSILE' : 'ROCKET FIRE', false);
    }
    const toPlayer = player.position.distanceTo(m.position);
    if (m.faction === 'hostile' && !this.d.playerDown && toPlayer < radius) this.d.hurtPlayer(player, m, (m.damage ?? 20) * 0.6);
    this.d.destroyMunition(m);
  }

  // ---------------------------------------------------------------- sea

  /** Turns towards a point while staying off the shallows. */
  private steer(v: VectorEntity, dt: number, goal: THREE.Vector3 | null, speed: number, turnRate: number, depthM = 0): void {
    v.courseRad ??= Math.atan2(v.velocity.x, -v.velocity.z);
    if (v.steerRad === undefined || v.aiTimer % 0.7 < dt) {
      const wanted = goal ? Math.atan2(goal.x - v.position.x, v.position.z - goal.z) : v.courseRad;
      v.steerRad = wanted;
      for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.6, -2.6]) {
        const a = wanted + off;
        if ([250, 700].every((r) => this.ground(v.position.x + Math.sin(a) * r, v.position.z - Math.cos(a) * r) < this.water - 6)) {
          v.steerRad = a;
          break;
        }
      }
    }
    const turn = Math.atan2(Math.sin(v.steerRad - v.courseRad), Math.cos(v.steerRad - v.courseRad));
    v.courseRad += THREE.MathUtils.clamp(turn, -turnRate * dt, turnRate * dt);
    v.velocity.set(Math.sin(v.courseRad) * speed, 0, -Math.cos(v.courseRad) * speed);
    v.position.addScaledVector(v.velocity, dt);
    v.position.y = this.water - depthM;
    v.quaternion.setFromAxisAngle(UP, -v.courseRad);
    if (!v.mesh) return;
    v.mesh.position.copy(v.position);
    const small = v.shipClass === 'sea_drone' ? 3.2 : 1;
    v.mesh.quaternion.copy(v.quaternion).multiply(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(depthM > 0 ? 0 : (0.012 + Math.sin(v.aiTimer * 1.9) * 0.014) * small, 0, Math.sin(v.aiTimer * 1.3) * 0.016 * small - turn * 0.06 * Math.min(1, speed / 15)))
    );
  }

  private friendlyShip(v: VectorEntity): VectorEntity | null {
    return this.nearest(v, 60000, (o) => Boolean(o.isNaval));
  }

  private strikePause(): number {
    return this.d.difficulty.enemyPause * (this.d.difficulty.attacksAllies === 'none' ? 2 : 1);
  }

  private runMissileBoat(v: VectorEntity, dt: number, player: FlightState): void {
    v.radarEmitting = v.hp > v.maxHp * 0.45;
    const ally = this.friendlyShip(v);
    const dist = ally ? ally.position.distanceTo(v.position) : Infinity;
    const empty = (v.roundsLeft ?? 0) <= 0;
    const goal = !ally ? null : empty ? v.position.clone().multiplyScalar(2).sub(ally.position) : dist > 7500 ? ally.position : v.position.clone().add(new THREE.Vector3(ally.position.z - v.position.z, 0, v.position.x - ally.position.x));
    this.steer(v, dt, goal, v.speedMps * (0.4 + 0.6 * (v.hp / v.maxHp)), 0.12);
    this.d.updatePointDefence(v, dt);
    v.strikeTimer = (v.strikeTimer ?? 60 + Math.random() * 45) - dt;
    if (ally && !empty && dist < 14000 && v.strikeTimer <= 0) {
      v.strikeTimer = 48 * this.strikePause();
      v.roundsLeft = (v.roundsLeft ?? 1) - 1;
      this.d.launchSeaSkimmer(v, ally, 110);
    }
    const toPlayer = v.position.distanceTo(player.position);
    if (!this.d.playerDown && !v.terrainMaskedFromPlayer && toPlayer < 2800 && v.fireCooldown <= 0) {
      v.fireCooldown = 1.7;
      v.lockingPlayer = true;
      this.d.fireShoradAaaBurst(v, player);
    }
  }

  private runSeaDrone(v: VectorEntity, dt: number, player: FlightState): void {
    const ally = this.friendlyShip(v);
    this.steer(v, dt, ally?.position ?? null, v.speedMps, 0.35);
    if (!ally || ally.position.distanceTo(v.position) > 60) return;
    this.expend(v);
    this.d.effects.waterSplash(v.position, 26);
    this.d.spawnExplosion(ally.position.clone().lerp(v.position, 0.4).setY(this.water + 5), 34, player.position);
    this.d.damageVector(ally, this.allyScaled(170, v), player.position, v.typeLabel, false);
    if (ally.alive) this.d.pushRadio(ally.callsign, '<< Sea drone hit us at the waterline! Keep them off! >>', 'alert', 'ALLIED SHIP');
  }

  /** A one-way weapon that has gone off. */
  private expend(v: VectorEntity): void {
    v.alive = false;
    if (v.mesh) this.d.group.remove(v.mesh);
    if (this.d.lockedTargetId === v.id) this.d.lockedTargetId = null;
  }

  private runSubmarine(v: VectorEntity, dt: number, player: FlightState): void {
    const drone = v.shipClass === 'uuv';
    v.radarEmitting = false;
    v.contactSec = Math.max(0, (v.contactSec ?? 0) - dt);
    const ally = this.friendlyShip(v);
    const dist = ally ? ally.position.distanceTo(v.position) : Infinity;
    const hunter = this.d.munitions.find((m) => m.alive && m.kind === 'TORPEDO' && m.faction !== 'hostile' && m.pitbull && m.position.distanceTo(v.position) < 2200);

    if (!drone) {
      v.phaseSec = (v.phaseSec ?? 60) - dt;
      const near = player.position.distanceTo(v.position) < 5000 && !this.d.playerDown;
      const attacked = hunter || this.d.munitions.some((m) => m.alive && m.targetId === v.id);
      if (attacked) v.phaseSec = Math.max(v.phaseSec, 60);
      if (v.phaseSec <= 0) {
        // Comes up for a look and to charge batteries, and dives again. An aircraft close by sends it down at once.
        const up = v.salvoShot !== 1 && !near;
        v.salvoShot = up ? 1 : 0;
        v.phaseSec = up ? 34 : 85 + Math.random() * 40;
      }
      if (v.salvoShot === 1 && (near || attacked)) {
        v.salvoShot = 0;
        v.phaseSec = 90;
      }
      const want = v.salvoShot === 1 ? PERISCOPE_M : DEEP_M;
      v.depthM = THREE.MathUtils.clamp(want, (v.depthM ?? DEEP_M) - 1.6 * dt, (v.depthM ?? DEEP_M) + 1.6 * dt);
    }
    v.submerged = (v.depthM ?? 0) > 9;
    // A periscope and a snorkel are a far smaller echo than a ship.
    v.rcs = 5;
    const wake = v.mesh?.getObjectByName('wake');
    if (wake) wake.visible = !v.submerged;

    let goal: THREE.Vector3 | null = ally ? ally.position : null;
    if (hunter) goal = v.position.clone().add(new THREE.Vector3(hunter.velocity.z, 0, -hunter.velocity.x).multiplyScalar(30));
    else if (ally && !drone && dist < 5200) goal = v.position.clone().add(new THREE.Vector3(ally.position.z - v.position.z, 0, v.position.x - ally.position.x));
    this.steer(v, dt, goal, v.speedMps * (hunter ? 1.5 : 1), 0.06, v.depthM);
    if (!ally) return;

    if (drone) {
      if (dist > 70) return;
      this.expend(v);
      this.d.effects.waterSplash(ally.position.clone().setY(this.water), 46);
      this.d.damageVector(ally, this.allyScaled(300, v), player.position, v.typeLabel, false);
      if (ally.alive) this.d.pushRadio(ally.callsign, '<< Hit below the waterline by an underwater drone! >>', 'alert', 'ALLIED SHIP');
      return;
    }
    v.strikeTimer = (v.strikeTimer ?? 90) - dt;
    if (v.strikeTimer > 0 || (v.roundsLeft ?? 0) <= 0 || dist > 26000) return;
    v.roundsLeft = (v.roundsLeft ?? 1) - 1;
    v.strikeTimer = (85 + Math.random() * 40) * this.strikePause();
    if (dist < 6800) {
      this.launchTorpedo(v, ally.id, v.position.clone(), v.velocity.clone().normalize().multiplyScalar(TORPEDO_MPS), 'hostile');
      this.reveal(v, 14, 350);
      this.d.pushRadio(ally.callsign, `<< Torpedo in the water, bearing ${bearing(ally.position, v.position)}! Drop on the submarine! >>`, 'alert', 'ALLIED SHIP');
    } else {
      this.d.launchSeaSkimmer(v, ally, 190);
      this.d.effects.waterSplash(v.position.clone().setY(this.water), 20);
      this.reveal(v, 24, 260);
      this.d.pushRadio('SPACE CMD', `<< Missile broke the surface at ${bearing(player.position, v.position)} degrees. The submarine is right there, drop buoys on it! >>`, 'warn', 'ORBITAL');
    }
  }

  private reveal(v: VectorEntity, sec: number, errorM: number): void {
    if ((v.contactSec ?? 0) <= 0 || !v.contactOffset) {
      const a = Math.random() * Math.PI * 2;
      v.contactOffset = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(errorM * Math.sqrt(Math.random()));
    } else {
      v.contactOffset.clampLength(0, errorM);
    }
    v.contactSec = Math.max(v.contactSec ?? 0, sec);
  }

  /** Allied ships listen for submarines, drop torpedoes on them and shoot at boats that come close. */
  private guardShip(v: VectorEntity, dt: number, player: FlightState): void {
    if (v.aiTimer % 1 >= dt) return;
    const sub = this.nearest(v, 3000, (o) => Boolean(o.submerged));
    if (sub) {
      this.reveal(sub, 5, 160);
      v.strikeTimer = (v.strikeTimer ?? 20) - 1;
      if (v.strikeTimer <= 0 && (sub.shipClass !== 'uuv' || Math.random() < 0.5)) {
        v.strikeTimer = 60;
        const dir = sub.position.clone().sub(v.position).setY(0).normalize();
        this.launchTorpedo(v, sub.id, v.position.clone().addScaledVector(dir, 90).setY(this.water - 12), dir.multiplyScalar(TORPEDO_MPS), 'friendly');
        this.d.pushRadio(v.callsign, '<< Sonar contact close aboard. Torpedo away. >>', 'info', 'ALLIED SHIP');
      }
    }
    const boat = this.nearest(v, 2000, (o) => o.shipClass === 'sea_drone' || o.shipClass === 'missile_boat');
    if (!boat || v.aiTimer % 3 >= 1) return;
    this.d.spawnTracerBurst(v, boat.position.clone().addScaledVector(boat.velocity, 1));
    if (Math.random() < 0.07) this.d.damageVector(boat, 40, player.position, `${v.callsign} GUNS`, false);
  }

  // ---------------------------------------------------------------- sonobuoys and torpedoes

  private overWater(player: FlightState): boolean {
    return this.ground(player.position.x, player.position.z) < this.water - 2;
  }

  public dropSonobuoy(player: FlightState): boolean {
    const no = this.d.playerDown ? '' : this.buoysLeft <= 0 ? 'No sonobuoys left. Press [R] to rearm' : !this.overWater(player) ? 'Sonobuoys only work over deep water' : player.position.y - this.water > 1500 ? 'Too high for a buoy. Get below 1500 m' : null;
    if (no !== null) {
      if (no) this.d.pushRadio('ACOUSTICS', `<< ${no}. >>`, 'warn', 'SONAR');
      return false;
    }
    this.buoysLeft--;
    this.hunting = true;
    const mesh = createSonobuoy();
    const pos = player.position.clone().add(new THREE.Vector3(0, -3, 0));
    mesh.position.copy(pos);
    this.d.group.add(mesh);
    this.buoys.push({ mesh, pos, vel: player.velocity.clone(), floating: false, age: 0, holding: false });
    this.d.pushRadio('ACOUSTICS', `<< Buoy away, ${this.buoysLeft} left. Two that hear the same boat fix its position. >>`, 'info', 'SONAR');
    return true;
  }

  public dropTorpedo(player: FlightState): boolean {
    const no = this.d.playerDown ? '' : this.torpedoesLeft <= 0 ? 'No torpedoes left. Press [R] to rearm' : !this.overWater(player) ? 'Torpedoes need deep water' : player.position.y - this.water > 1000 ? 'Too high for a torpedo. Get below 1000 m' : null;
    if (no !== null) {
      if (no) this.d.pushRadio('ACOUSTICS', `<< ${no}. >>`, 'warn', 'SONAR');
      return false;
    }
    this.torpedoesLeft--;
    this.hunting = true;
    this.launchTorpedo(null, null, player.position.clone().add(new THREE.Vector3(0, -3, 0)), player.velocity.clone(), 'player');
    this.d.pushRadio('ACOUSTICS', '<< Torpedo away. It circles and homes on the nearest boat within 2.6 km. >>', 'info', 'SONAR');
    return true;
  }

  private launchTorpedo(from: VectorEntity | null, targetId: string | null, position: THREE.Vector3, velocity: THREE.Vector3, faction: MunitionEntity['faction']): void {
    const mesh = createTorpedoModel();
    mesh.position.copy(position);
    this.d.group.add(mesh);
    this.d.munitions.push({
      id: this.d.newId('torp'), kind: 'TORPEDO', ownerId: from?.id ?? 'player', faction, position, prevPosition: position.clone(), velocity,
      quaternion: new THREE.Quaternion(), targetId, pitbull: from !== null, datalinkSupported: false, damage: 300, age: 0, maxLifetime: 190, motorBurnTime: 0, alive: true, mesh,
    });
  }

  /** `pitbull` is set once the torpedo is in the water with its motor running. */
  private runTorpedo(m: MunitionEntity, dt: number, player: FlightState): void {
    if (!m.pitbull) {
      const chute = m.age > 0.6;
      m.velocity.y -= G * dt;
      if (chute) m.velocity.multiplyScalar(Math.exp(-dt * 0.33));
      m.position.addScaledVector(m.velocity, dt);
      const surface = Math.max(this.water, this.ground(m.position.x, m.position.z));
      if (m.position.y <= surface) {
        m.mesh?.getObjectByName('chute')?.removeFromParent();
        if (surface > this.water) {
          this.d.pushRadio('ACOUSTICS', '<< The torpedo hit land. >>', 'warn', 'SONAR');
          this.d.destroyMunition(m);
          return;
        }
        this.d.effects.waterSplash(m.position, 9);
        m.pitbull = true;
        m.velocity.setY(0).normalize().multiplyScalar(TORPEDO_MPS);
        if (m.velocity.lengthSq() < 1) m.velocity.set(0, 0, -TORPEDO_MPS);
      }
    } else {
      const mine = m.faction !== 'hostile';
      const possible = this.d.vectors.filter((v) => v.alive && v.isNaval && (v.faction === 'hostile') === mine && flatDistance(v.position, m.position) < TORPEDO_REACH_M);
      possible.sort((a, b) => Number(b.submerged ?? false) - Number(a.submerged ?? false) || flatDistance(a.position, m.position) - flatDistance(b.position, m.position));
      // Fired from a boat or ship, it is steered over a wire until its own sonar reaches the target.
      const wired = m.ownerId === 'player' ? undefined : this.d.vectors.find((v) => v.alive && v.id === m.targetId);
      const target = (m.motorBurnTime ?? 0) > m.age ? null : (possible.find((v) => v.id === m.targetId) ?? wired ?? possible[0] ?? null);
      if (target && m.targetId !== target.id) {
        m.targetId = target.id;
        if (m.faction === 'player') this.d.pushRadio('ACOUSTICS', `<< Torpedo has ${target.callsign} and is running in. >>`, 'info', 'SONAR');
      }
      const course = Math.atan2(m.velocity.x, -m.velocity.z);
      let next = course + 0.2 * dt;
      if (target) {
        const lead = flatDistance(target.position, m.position) / TORPEDO_MPS;
        const p = target.position.clone().addScaledVector(target.velocity, lead * 0.8);
        const err = Math.atan2(p.x - m.position.x, m.position.z - p.z) - course;
        next = course + THREE.MathUtils.clamp(Math.atan2(Math.sin(err), Math.cos(err)), -0.4 * dt, 0.4 * dt);
        m.position.y += THREE.MathUtils.clamp((target.submerged ? target.position.y : this.water - 5) - m.position.y, -5 * dt, 5 * dt);
        if (target.depthM !== undefined) this.reveal(target, 4, 60);
      } else {
        m.position.y += THREE.MathUtils.clamp(this.water - 20 - m.position.y, -5 * dt, 5 * dt);
      }
      m.velocity.set(Math.sin(next) * TORPEDO_MPS, 0, -Math.cos(next) * TORPEDO_MPS);
      m.position.addScaledVector(m.velocity, dt);
      if (m.age % 0.5 < dt) this.d.effects.bubbles(new THREE.Vector3(m.position.x, this.water + 0.4, m.position.z));
      if (target) {
        const dist = flatDistance(target.position, m.position);
        // Noisemakers: one chance to lose the torpedo for a while.
        m.judgedDecoys ??= new Set();
        if (dist < 650 && mine && target.shipClass === 'submarine' && !m.judgedDecoys.has(target.id)) {
          m.judgedDecoys.add(target.id);
          if (Math.random() < 0.18 * this.d.difficulty.enemyDecoys) {
            m.motorBurnTime = m.age + 14;
            if (m.faction === 'player') this.d.pushRadio('ACOUSTICS', '<< It fired a noisemaker. The torpedo is circling back. >>', 'warn', 'SONAR');
            return;
          }
        }
        // A warship tows a noisemaker of its own.
        if (dist < 700 && !mine && target.kind === 'ship' && !m.judgedDecoys.has(target.id)) {
          m.judgedDecoys.add(target.id);
          if (Math.random() < 0.45) {
            this.d.effects.waterSplash(m.position.clone().setY(this.water), 30);
            this.d.pushRadio(target.callsign, '<< Our towed decoy took the torpedo. >>', 'info', 'ALLIED SHIP');
            this.d.destroyMunition(m);
            return;
          }
        }
        if (dist < (target.submerged ? 24 : 34)) {
          const at = target.position.clone().setY(this.water);
          this.d.effects.waterSplash(at, 48);
          this.d.effects.waterSplash(at, 26);
          this.d.onExplosion?.(at.distanceTo(player.position));
          this.d.damageVector(target, this.allyScaled(m.damage ?? 300, m as never), player.position, 'TORPEDO', m.faction === 'player');
          this.d.destroyMunition(m);
          return;
        }
      }
      if (this.ground(m.position.x, m.position.z) > this.water - 3) this.d.destroyMunition(m);
    }
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), m.velocity.clone().normalize());
    m.mesh?.position.copy(m.position);
    m.mesh?.quaternion.copy(m.quaternion);
  }

  private updateBuoys(dt: number): void {
    for (const b of this.buoys) {
      b.age += dt;
      if (!b.floating) {
        b.vel.y -= G * dt;
        b.vel.multiplyScalar(Math.exp(-dt * 0.33));
        b.pos.addScaledVector(b.vel, dt);
        const surface = Math.max(this.water, this.ground(b.pos.x, b.pos.z));
        if (b.pos.y <= surface) {
          b.pos.y = surface;
          b.floating = true;
          if (surface > this.water) b.age = Infinity;
          else this.d.effects.waterSplash(b.pos, 4);
        }
      }
      b.mesh.position.copy(b.pos);
      if (b.floating) b.mesh.rotation.set(Math.sin(b.age * 1.4) * 0.12, 0, Math.cos(b.age * 1.1) * 0.12);
    }
    this.buoys = this.buoys.filter((b) => {
      if (b.age < BUOY_LIFE_SEC) return true;
      this.d.group.remove(b.mesh);
      return false;
    });
    this.sonarTimer -= dt;
    if (this.sonarTimer > 0) return;
    this.sonarTimer = 0.5;
    for (const b of this.buoys) b.holding = false;
    for (const v of this.d.vectors) {
      if (!v.alive || !v.submerged || v.faction !== 'hostile') continue;
      const reach = v.shipClass === 'uuv' ? BUOY_REACH_M * 0.55 : BUOY_REACH_M;
      const hearing = this.buoys.filter((b) => b.floating && flatDistance(b.pos, v.position) < reach);
      if (hearing.length === 0) continue;
      const fresh = (v.contactSec ?? 0) <= 0;
      for (const b of hearing) b.holding = true;
      this.reveal(v, 4, hearing.length > 1 ? 50 : 480);
      if (fresh) this.d.pushRadio('ACOUSTICS', `<< Contact! ${v.typeLabel}, ${hearing.length > 1 ? 'position fixed. Drop a torpedo [7]' : 'rough position only. Drop another buoy [6]'}. >>`, 'warn', 'SONAR');
    }
  }

  // ---------------------------------------------------------------- drones

  /** While a spotter drone sees the player, every battery and fighter knows where the player is. */
  private watchPlayer(v: VectorEntity, player: FlightState): void {
    if (this.d.playerDown || v.terrainMaskedFromPlayer || v.position.distanceTo(player.position) > 8500 * this.d.conditions.opticalRange) return;
    if (this.d.playerExposedSec <= 0) this.d.pushRadio('AWACS SKY EYE', `<< ${v.typeLabel} is watching you and passing your position on. Shoot it down. >>`, 'warn');
    this.d.playerExposedSec = Math.max(this.d.playerExposedSec, 2.5);
  }
}

function flatDistance(a: THREE.Vector3, b: THREE.Vector3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function bearing(from: THREE.Vector3, to: THREE.Vector3): string {
  const deg = (THREE.MathUtils.radToDeg(Math.atan2(to.x - from.x, from.z - to.z)) + 360) % 360;
  return String(Math.round(deg) % 360).padStart(3, '0');
}
