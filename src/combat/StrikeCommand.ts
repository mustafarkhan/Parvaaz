import * as THREE from 'three';
import { AircraftId, BlocId, FlightState, NuclearLevel, StrikeId, VectorEntity } from '../types/sim';
import { createModelInstance } from '../world/ModelLibrary';
import { createStructure } from '../world/StructureKit';
import { ASAT_SEC, arcPoint, BURN_SEC, isArc, ORBIT_M, STRATEGIC_SEC } from './FlightProfile';
import { createBallisticModel, createMissileModel, MissileShape } from './MissileModels';
import { createKillVehicle, createPlume, createWarheadBus, setPlume } from './SpaceModels';
import { NuclearCloud } from './NuclearCloud';
import type { TacticalDirector } from './TacticalDirector';

type Aim = 'ground' | 'sea' | 'air' | 'space';

interface StrikeKind {
  /** What it is, for menus. The weapon's own name depends on the side. */
  what: string;
  /** Which domain it goes from and to. */
  route: string;
  aim: Aim;
  /** Rounds given for an ordinary mission. */
  stock: number;
  rounds: number;
  damage: number;
  blastM: number;
  /** Chance that one enemy battery in reach shoots a round down. */
  intercept: number;
  nuclear?: boolean;
}

export const STRIKES: Record<StrikeId, StrikeKind> = {
  cruise: { what: 'Cruise missiles', route: 'SEA / LAND TO GROUND', aim: 'ground', stock: 2, rounds: 2, damage: 330, blastM: 55, intercept: 0.22 },
  ballistic: { what: 'Ballistic missile', route: 'GROUND TO GROUND', aim: 'ground', stock: 1, rounds: 1, damage: 620, blastM: 95, intercept: 0.12 },
  buster: { what: 'Bunker buster bomber', route: 'AIR TO UNDERGROUND', aim: 'ground', stock: 1, rounds: 1, damage: 1600, blastM: 55, intercept: 0.2 },
  antiship: { what: 'Anti-ship missiles', route: 'SEA / LAND TO SEA', aim: 'sea', stock: 2, rounds: 2, damage: 300, blastM: 30, intercept: 0.25 },
  longsam: { what: 'Long-range air defence', route: 'GROUND / SEA TO AIR', aim: 'air', stock: 2, rounds: 2, damage: 240, blastM: 0, intercept: 0 },
  asat: { what: 'Anti-satellite missile', route: 'GROUND TO SPACE', aim: 'space', stock: 1, rounds: 1, damage: 0, blastM: 0, intercept: 0 },
  tactical: { what: 'Tactical nuclear missile', route: 'GROUND TO GROUND', aim: 'ground', stock: 0, rounds: 1, damage: 2600, blastM: 1800, intercept: 0.1, nuclear: true },
  strategic: { what: 'Thermonuclear missile', route: 'THROUGH SPACE TO GROUND', aim: 'ground', stock: 0, rounds: 1, damage: 9000, blastM: 6500, intercept: 0, nuclear: true },
};
/** Warheads each choice releases. */
export const NUCLEAR_LEVELS: Record<NuclearLevel, { label: string; summary: string; tactical: number; strategic: number }> = {
  briefed: { label: 'AS BRIEFED', summary: 'Only what the mission itself releases.', tactical: 0, strategic: 0 },
  tactical: { label: 'TACTICAL', summary: 'Three short-range warheads for the battlefield.', tactical: 3, strategic: 0 },
  strategic: { label: 'STRATEGIC', summary: 'Four battlefield warheads and two thermonuclear missiles through space.', tactical: 4, strategic: 2 },
  massive: { label: 'MASSIVE', summary: 'Eight battlefield warheads and four thermonuclear orders. Each order sends missiles at up to three places at once.', tactical: 8, strategic: 4 },
};
export const STRIKE_IDS = Object.keys(STRIKES) as StrikeId[];

const NAMES: Record<BlocId, Record<StrikeId, string>> = {
  nato: { cruise: 'TOMAHAWK', ballistic: 'ATACMS', buster: 'B-2 WITH GBU-57', antiship: 'NAVAL STRIKE MISSILE', longsam: 'SM-6', asat: 'SM-3', tactical: 'PLUTON', strategic: 'MINUTEMAN III' },
  china_pak: { cruise: 'BABUR', ballistic: 'FATAH-II', buster: 'H-20 WITH LS-6', antiship: 'YJ-18', longsam: 'HQ-9B', asat: 'DN-3', tactical: 'NASR', strategic: 'DF-41' },
  russia: { cruise: 'KALIBR', ballistic: 'ISKANDER-M', buster: 'TU-160 WITH FAB-3000', antiship: 'P-800 ONIKS', longsam: '40N6', asat: 'NUDOL', tactical: 'ISKANDER-M NUCLEAR', strategic: 'RS-28 SARMAT' },
  world: { cruise: 'HYUNMOO-3', ballistic: 'HYUNMOO-5', buster: 'F-15K WITH GBU-28', antiship: 'NEPTUNE', longsam: 'PATRIOT GEM-T', asat: 'ARROW-3', tactical: 'ALLIED NUCLEAR MISSILE', strategic: 'ALLIED THERMONUCLEAR MISSILE' },
  india: { cruise: 'BRAHMOS', ballistic: 'PRALAY', buster: 'SU-30MKI WITH RAMPAGE', antiship: 'BRAHMOS', longsam: 'S-400 40N6', asat: 'SHAKTI PDV MK II', tactical: 'PRITHVI-II NUCLEAR', strategic: 'AGNI-V' },
  // Pakistan has shown no weapon against satellites. The game gives it one, so that both sides can fight in space.
  pakistan: { cruise: 'BABUR', ballistic: 'FATAH-II', buster: 'JF-17 WITH REK', antiship: 'HARBAH', longsam: 'HQ-9BE', asat: 'SPACE INTERCEPTOR', tactical: 'NASR', strategic: 'SHAHEEN-III' },
};
const BOMBERS: Record<BlocId, AircraftId> = { nato: 'b2', china_pak: 'h20', russia: 'tu160', world: 'f15', india: 'su30', pakistan: 'jf17' };
/** The bodies used for ballistic missiles in flight, by a word their model list knows. */
const BODY: Record<BlocId, string> = { nato: 'ATACMS', china_pak: 'ZOLFAGHAR', russia: 'ZOLFAGHAR', world: 'SAPSAN', india: 'SAPSAN', pakistan: 'ZOLFAGHAR' };

/** Cruise and anti-ship bodies. The Oniks and the BrahMos are the same missile under two names. */
const FLYER: Record<BlocId, Partial<Record<StrikeId, MissileShape>>> = {
  nato: { cruise: 'tomahawk', antiship: 'agm158' },
  china_pak: {},
  russia: { antiship: 'brahmos' },
  world: { cruise: 'tomahawk' },
  india: { cruise: 'brahmos', antiship: 'brahmos' },
  pakistan: {},
};

/** Seconds until a cruise missile has its full speed. */
const LAUNCH_SEC = 7;

/** What each side fires from when no ship or battery of its own is at hand. */
const LAUNCHERS: Record<BlocId, Partial<Record<StrikeId, string>>> = {
  nato: { cruise: 'himars', antiship: 'himars', ballistic: 'himars', tactical: 'himars', asat: 'thaad', longsam: 'patriot' },
  china_pak: { cruise: 'fatah', antiship: 'fatah', ballistic: 'fatah', tactical: 'fatah', asat: 'hq19', longsam: 'hq9' },
  russia: { cruise: 'iskander', antiship: 'iskander', ballistic: 'iskander', tactical: 'iskander', asat: 's500', longsam: 's400_tel' },
  world: { cruise: 'sapsan', antiship: 'sapsan', ballistic: 'sapsan', tactical: 'sapsan', asat: 'arrow3', longsam: 'patriot' },
  india: { cruise: 'sapsan', antiship: 'sapsan', ballistic: 'sapsan', tactical: 'sapsan', asat: 's400_tel', longsam: 's400_tel' },
  pakistan: { cruise: 'fatah', antiship: 'fatah', ballistic: 'fatah', tactical: 'fatah', asat: 'hq9', longsam: 'hq9' },
};

export interface StrikeTarget {
  id: string;
  label: string;
  position: THREE.Vector3;
  unit?: VectorEntity;
}

export interface Round {
  kind: StrikeId;
  name: string;
  hostile: boolean;
  target: StrikeTarget;
  from: THREE.Vector3;
  to: THREE.Vector3;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  mesh: THREE.Object3D | null;
  age: number;
  totalSec: number;
  /** Batteries that have already tried to stop it. */
  tried: Set<string>;
  carrier?: { mesh: THREE.Object3D; pos: THREE.Vector3; dir: THREE.Vector3; released: boolean };
  dead: boolean;
  /** How it ended, for the camera that follows it. */
  outcome?: 'hit' | 'lost';
  plume: THREE.Object3D | null;
  /** The burnt-out stage, drifting away behind the warheads. */
  stage: THREE.Object3D | null;
  /** The way it has come, for the flight profile. */
  track: THREE.Vector3[];
  speed: number;
}

/** An enemy missile on its way up to a round. Whether it hits is decided at launch. */
interface Defender {
  from: THREE.Vector3;
  pos: THREE.Vector3;
  round: Round;
  age: number;
  sec: number;
  hits: boolean;
}

interface Shock {
  pos: THREE.Vector3;
  radius: number;
  reach: number;
  damage: number;
  label: string;
  hostile: boolean;
  met: Set<string>;
  metPlayer: boolean;
}

const CRUISE_MPS = 420;
const SHOCK_MPS = 520;
const CONFIRM_SEC = 6;
const BOMBER_MPS = 270;
const FALL_SEC = 24;
/** Worth a missile first: buildings, then radars and launchers, then the rest. */
const VALUE: Partial<Record<VectorEntity['kind'], number>> = { structure: 0, bunker: 1, c2_radar: 1, ballistic: 2, sam: 3, ew_jammer: 3, artillery: 4, shorad: 5, tank: 6, ifv: 7, truck: 7 };

/**
 * Strikes the pilot calls in from the rest of the forces: from ships, submarines, launchers, bombers and silos,
 * at targets on land, at sea, in the air, underground and in orbit.
 */
export class StrikeCommand {
  public selected: StrikeId = 'cruise';
  /** Chosen in the hangar. */
  public nuclear: NuclearLevel = 'briefed';
  public stock: Record<StrikeId, number> = Object.fromEntries(STRIKE_IDS.map((k) => [k, 0])) as Record<StrikeId, number>;
  public rounds: Round[] = [];
  /** Seconds left to press again and release a nuclear weapon. */
  public confirmSec = 0;
  /** Brightness of a nuclear flash as the player sees it, and the jolt when the shock wave passes. */
  public flash = 0;
  /** What stands on the ground around a nuclear blast is drawn elsewhere. */
  /** True where a town leaves no room for a launcher. */
  public builtUp?: (x: number, z: number) => boolean;
  public onNuclear?: (at: THREE.Vector3, reachM: number) => void;
  public jolt = 0;
  public readonly clouds: NuclearCloud[] = [];
  private targetId: string | null = null;
  private defenders: Defender[] = [];
  private shocks: Shock[] = [];
  private ground: (x: number, z: number) => number = () => 0;
  private water = 0;
  private playerPos = new THREE.Vector3();
  /** Launchers and silo doors standing at home. */
  private pads = new Map<string, THREE.Object3D>();
  /** Where the strike camera is, while the pilot looks through it. Flashes and noise belong there. */
  public eye: THREE.Vector3 | null = null;

  constructor(private readonly d: TacticalDirector) {}

  public reset(): void {
    for (const r of this.rounds) {
      this.drop(r);
      if (r.carrier) this.d.group.remove(r.carrier.mesh);
    }
    for (const c of this.clouds) this.d.group.remove(c.group);
    for (const p of this.pads.values()) this.d.group.remove(p);
    this.pads.clear();
    this.clouds.length = 0;
    this.rounds = [];
    this.defenders = [];
    this.shocks = [];
    this.targetId = null;
    this.confirmSec = this.flash = this.jolt = 0;
  }

  /** Hands out the rounds for a mission. */
  public supply(): void {
    const m = this.d.activeScenario;
    const free = m.id === 'free_mach_run';
    for (const k of STRIKE_IDS) this.stock[k] = m.strikes?.[k] ?? (free ? (STRIKES[k].nuclear ? 2 : 9) : m.id === 'first_solo' ? 0 : STRIKES[k].stock);
    const release = NUCLEAR_LEVELS[this.nuclear];
    this.stock.tactical = Math.max(this.stock.tactical, release.tactical);
    this.stock.strategic = Math.max(this.stock.strategic, release.strategic);
    // What the mission is about comes up first.
    const own = m.strikes ? STRIKE_IDS.filter((k) => m.strikes![k]) : [];
    this.selected = m.goal?.targets.includes('satellite') ? 'asat' : own[0] ?? 'cruise';
  }

  public nameOf(k: StrikeId): string {
    return NAMES[this.d.side][k];
  }

  /** Weapons this mission has, or had. */
  public get available(): StrikeId[] {
    return STRIKE_IDS.filter((k) => this.stock[k] > 0 || k === this.selected);
  }

  public cycleWeapon(): StrikeId {
    const list = this.available;
    this.selected = list[(list.indexOf(this.selected) + 1) % list.length];
    this.confirmSec = 0;
    return this.selected;
  }

  /** Everything the chosen weapon could be sent at, best first. */
  public targets(kind: StrikeId = this.selected): StrikeTarget[] {
    const aim = STRIKES[kind].aim;
    if (aim === 'space') {
      return this.d.space.satellites.filter((s) => s.side === 'hostile' && Number.isFinite(s.deniedSec)).map((s) => ({ id: s.id, label: `${s.name} SPY SATELLITE`, position: this.overhead() }));
    }
    const units = this.d.vectors.filter((v) => {
      if (!v.alive || v.faction !== 'hostile' || v.kind === 'decoy' || v.submerged) return false;
      if (aim === 'sea') return v.isNaval;
      if (aim === 'air') return !v.isGround && !v.isNaval;
      return v.isGround && VALUE[v.kind] !== undefined;
    });
    const near = new Map(units.map((v) => [v.id, v.position.distanceTo(aim === 'air' ? this.playerPos : this.d.frontPos)]));
    // A nuclear weapon goes where most of them stand together.
    const crowd = (v: VectorEntity): number => (STRIKES[kind].nuclear ? units.reduce((n, u) => n + (u.position.distanceTo(v.position) < STRIKES[kind].blastM * 0.9 ? (u.objective ? 3 : 1) : 0), 0) : 0);
    const crowds = new Map(units.map((v) => [v.id, crowd(v)]));
    const rank = (v: VectorEntity): number =>
      crowds.get(v.id)! * -200 +
      (v.objective ? -100 : 0) + (aim === 'air' && v.id === this.d.lockedTargetId ? -200 : 0) + (kind === 'buster' && v.buried ? -50 : 0) + (aim === 'ground' ? VALUE[v.kind]! * 10 : 0) + Math.min(9, near.get(v.id)! / 10000);
    return units.sort((a, b) => rank(a) - rank(b)).slice(0, 24).map((v) => ({ id: v.id, label: v.typeLabel, position: v.position, unit: v }));
  }

  /** The point in orbit where a satellite is met: downrange from home, towards the enemy. */
  private overhead(): THREE.Vector3 {
    const l = this.d.layout;
    const a = l ? new THREE.Vector3(l.enemyBase.x - l.homeBase.x, 0, l.enemyBase.z - l.homeBase.z).normalize() : new THREE.Vector3(0, 0, -1);
    const h = l ? l.homeBase : this.d.homePos;
    return new THREE.Vector3(h.x, ORBIT_M, h.z).addScaledVector(a, 60000);
  }

  public get target(): StrikeTarget | null {
    const list = this.targets();
    return list.find((t) => t.id === this.targetId) ?? list[0] ?? null;
  }

  public cycleTarget(): StrikeTarget | null {
    const list = this.targets();
    if (!list.length) return null;
    const next = list[(list.findIndex((t) => t.id === this.target!.id) + 1) % list.length];
    this.targetId = next.id;
    this.confirmSec = 0;
    return next;
  }

  /** From close by, the round's own flame is drawn and the glow meant for distant viewers would hide it. */
  private watched(r: Round): boolean {
    return Boolean(this.eye) && (r.age < 9 || this.eye!.distanceTo(r.pos) < 900);
  }

  /** Points a weapon at one target. */
  public aimAt(kind: StrikeId, id: string): StrikeTarget | null {
    const t = this.targets(kind).find((q) => q.id === id) ?? null;
    if (!t) return null;
    this.selected = kind;
    this.targetId = id;
    this.confirmSec = 0;
    return t;
  }

  /** Chooses the target nearest to a point on the map, if one is close enough. */
  public pickNear(x: number, z: number, withinM: number): StrikeTarget | null {
    let best: StrikeTarget | null = null;
    let bestM = withinM;
    for (const t of this.targets()) {
      const m = Math.hypot(t.position.x - x, t.position.z - z);
      if (m < bestM) {
        bestM = m;
        best = t;
      }
    }
    if (best) this.targetId = best.id;
    this.confirmSec = 0;
    return best;
  }

  /** Orders the strike. Nuclear weapons have to be ordered twice. */
  public launch(): 'launched' | 'confirm' | 'empty' | 'no target' {
    const kind = this.selected;
    const spec = STRIKES[kind];
    const name = this.nameOf(kind);
    if (this.stock[kind] <= 0) {
      this.d.pushRadio('STRIKE COMMAND', spec.nuclear ? '<< Negative. We have no nuclear release for this mission. >>' : `<< No ${name} left. Pick another weapon with [8]. >>`, 'warn', 'STRIKE');
      return 'empty';
    }
    const target = this.target;
    if (!target) {
      this.d.pushRadio('STRIKE COMMAND', `<< Nothing for ${name} to hit. >>`, 'warn', 'STRIKE');
      return 'no target';
    }
    if (spec.nuclear && this.confirmSec <= 0) {
      this.confirmSec = CONFIRM_SEC;
      this.d.pushRadio('NATIONAL COMMAND', `<< ${kind === 'strategic' ? 'Thermonuclear' : 'Nuclear'} strike on ${target.label}. Release codes are valid. Press [0] again to confirm. >>`, 'alert', 'NUCLEAR');
      return 'confirm';
    }
    this.confirmSec = 0;
    this.stock[kind]--;
    const from = this.launchSite(kind);
    for (let i = 0; i < spec.rounds; i++) this.fire(kind, target, from.at, i, false);
    if (kind === 'strategic' && this.nuclear === 'massive') this.alsoAt(target, 2).forEach((t, i) => this.fire(kind, t, from.at, (i + 1) * 2, false));
    const eta = Math.round(this.rounds.at(-1)!.totalSec);
    this.d.pushRadio(
      from.who,
      spec.nuclear ? `<< ${name} is flying. ${eta} seconds. Turn away, do not look at it, and get out of there! >>` : kind === 'buster' ? `<< ${name} is inbound to ${target.label}. Bombs on target in ${eta} seconds. Keep their batteries busy. >>` : `<< ${name} away on ${target.label}. ${eta} seconds. >>`,
      spec.nuclear ? 'alert' : 'info',
      'STRIKE'
    );
    this.d.onMissileLaunched?.();
    // On to a weapon that is still there.
    if (this.stock[kind] === 0) this.selected = STRIKE_IDS.find((k) => this.stock[k] > 0) ?? kind;
    return 'launched';
  }

  /** Further targets for a massive strike, each outside the blast of the others. */
  private alsoAt(first: StrikeTarget, most: number): StrikeTarget[] {
    const chosen = [first];
    for (const t of this.targets('strategic')) {
      if (chosen.length > most) break;
      if (chosen.every((c) => c.position.distanceTo(t.position) > STRIKES.strategic.blastM * 0.7)) chosen.push(t);
    }
    return chosen.slice(1);
  }

  /** The enemy's own missile leaves its silo. The mission decides what that means. */
  public hostileLaunch(silo: THREE.Vector3, at: THREE.Vector3): void {
    this.fire('strategic', { id: 'home', label: 'HOME', position: at }, silo.clone(), 0, true);
    this.d.effects.launchBlast(silo);
  }

  /** Seconds until the next round of the player's side arrives. */
  public etaOf(r: Round): number {
    return Math.max(0, r.totalSec - r.age);
  }

  /** Ground or water height, for the camera and the flight profile. */
  public readonly heightAt = (x: number, z: number): number => Math.max(this.water, this.ground(x, z));

  private launchSite(kind: StrikeId): { at: THREE.Vector3; who: string } {
    const l = this.d.layout;
    const base = l ? new THREE.Vector3(l.homeBase.x, l.homeBase.groundM + 4, l.homeBase.z) : this.d.homePos.clone().setY(this.ground(this.d.homePos.x, this.d.homePos.z) + 4);
    const ship = this.d.vectors.find((v) => v.alive && v.faction === 'friendly' && v.isNaval);
    // The SM-3 is a ship's missile, so NATO reaches orbit from the sea.
    if (ship && (kind === 'cruise' || kind === 'antiship' || kind === 'longsam' || (kind === 'asat' && this.d.side === 'nato'))) return { at: ship.position.clone().add(new THREE.Vector3(0, 14, 0)), who: ship.callsign };
    if (kind === 'longsam') {
      const battery = this.d.vectors.find((v) => v.alive && v.ncwNodeRole === 'friendly_sam');
      if (battery) return { at: battery.position.clone().add(new THREE.Vector3(0, 6, 0)), who: battery.callsign };
    }
    if (kind !== 'buster') {
      const spot = this.flatSpot(base.x, base.z, kind);
      base.x = spot.x;
      base.z = spot.z;
    }
    base.y = Math.max(this.water, this.ground(base.x, base.z)) + (kind === 'strategic' ? -6 : 3.5);
    this.placePad(kind, base);
    return { at: base, who: kind === 'buster' ? 'BOMBER FORCE' : kind === 'asat' ? 'SPACE COMMAND' : kind === 'strategic' ? 'STRATEGIC FORCE' : 'STRIKE COMMAND' };
  }

  /** The most level ground near home that is clear of the runway and of the other launchers. */
  private flatSpot(hx: number, hz: number, kind: StrikeId): { x: number; z: number } {
    const pad = this.pads.get(kind);
    if (pad) return { x: pad.position.x, z: pad.position.z };
    const reach = kind === 'strategic' ? 75 : 28;
    let best = { x: hx + 1200, z: hz };
    let least = Infinity;
    for (let ring = 0; ring < 9; ring++)
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + ring * 0.11;
        const d = 1100 + ring * 330;
        const x = hx + Math.cos(a) * d;
        const z = hz + Math.sin(a) * d;
        const y = this.ground(x, z);
        if (y < this.water + 2) continue;
        if (this.builtUp?.(x, z)) continue;
        if ([...this.pads.values()].some((p) => Math.hypot(p.position.x - x, p.position.z - z) < 230)) continue;
        let step = 0;
        for (let k = 0; k < 8; k++) step = Math.max(step, Math.abs(this.ground(x + Math.cos(k * 0.785) * reach, z + Math.sin(k * 0.785) * reach) - y));
        const cost = step + ring * 0.25;
        if (cost < least) {
          least = cost;
          best = { x, z };
        }
      }
    return best;
  }

  /** Trees are cleared around the launchers. */
  public get padSpots(): THREE.Vector3[] {
    return [...this.pads.values()].map((p) => p.position);
  }

  private placePad(kind: StrikeId, at: THREE.Vector3): void {
    if (kind === 'buster' || this.pads.has(kind)) return;
    const y = Math.max(this.water, this.ground(at.x, at.z));
    const name = LAUNCHERS[this.d.side][kind];
    const pad = kind === 'strategic' ? createStructure('silo', this.d.terrain?.uSunDir ?? null) : name ? createModelInstance(`units/${name}`) : null;
    if (!pad) return;
    pad.position.set(at.x, y, at.z);
    this.d.group.add(pad);
    this.pads.set(kind, pad);
  }

  private fire(kind: StrikeId, target: StrikeTarget, at: THREE.Vector3, i: number, hostile: boolean): void {
    const from = at.clone();
    const to = target.position.clone();
    if (STRIKES[kind].aim === 'ground') to.y = Math.max(this.water, this.ground(to.x, to.z)) + (target.unit?.kind === 'structure' ? 6 : 2);
    if (i > 0 && kind !== 'longsam') to.add(new THREE.Vector3((i % 2 ? 1 : -1) * 18, 0, 14));
    const flat = Math.hypot(to.x - from.x, to.z - from.z);
    const r: Round = {
      kind, hostile, target, from, to,
      name: hostile ? 'ENEMY MISSILE' : this.nameOf(kind),
      pos: from.clone(), prev: from.clone(), mesh: null, age: -i * 2.2, tried: new Set(), dead: false, plume: null, stage: null, track: [], speed: 0,
      totalSec: 30,
    };
    if (kind === 'cruise') r.totalSec = Math.max(25, flat / CRUISE_MPS);
    else if (kind === 'antiship') r.totalSec = Math.max(22, flat / (CRUISE_MPS * 1.15));
    else if (kind === 'ballistic' || kind === 'tactical') r.totalSec = Math.max(40, flat / 760);
    else if (kind === 'strategic') r.totalSec = STRATEGIC_SEC;
    else if (kind === 'asat') r.totalSec = ASAT_SEC;
    else if (kind === 'longsam') r.totalSec = Math.max(6, from.distanceTo(to) / 1150);
    else if (kind === 'buster') {
      // The bomber is already on patrol behind the front when the call comes.
      const dir = to.clone().sub(from).setY(0).normalize();
      const start = to.clone().addScaledVector(dir, -Math.min(25000, Math.max(16000, flat * 0.55)));
      let top = this.water;
      for (let s = 0; s <= 1; s += 0.05) top = Math.max(top, this.ground(THREE.MathUtils.lerp(start.x, to.x, s), THREE.MathUtils.lerp(start.z, to.z, s)));
      start.y = top + 4200;
      const mesh = this.d.jetMesh(BOMBERS[this.d.side]);
      mesh.userData.jet = BOMBERS[this.d.side];
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
      this.d.group.add(mesh);
      r.carrier = { mesh, pos: start.clone(), dir, released: false };
      r.pos.copy(start);
      r.prev.copy(start);
      r.from.copy(start);
      r.totalSec = Math.hypot(to.x - start.x, to.z - start.z) / BOMBER_MPS;
    }
    if (!r.carrier) {
      r.mesh = kind === 'cruise' || kind === 'antiship' ? createMissileModel(FLYER[hostile ? this.d.enemy : this.d.side][kind] ?? 'cruise') : kind === 'longsam' ? createMissileModel('long') : createBallisticModel(kind === 'strategic' ? 'R-36M' : BODY[hostile ? this.d.enemy : this.d.side]);
      if (kind === 'cruise' || kind === 'antiship') r.mesh.scale.multiplyScalar(1.6);
      r.mesh.visible = false;
      r.mesh.position.copy(from);
      // Stands on its tail until it moves.
      if (isArc(kind)) r.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
      r.plume = createPlume(kind === 'strategic' ? 2.6 : isArc(kind) ? 1.1 : 0.55);
      r.plume.visible = false;
      this.d.group.add(r.mesh, r.plume);
    }
    if (kind === 'tactical' || kind === 'strategic') NuclearCloud.prepare();
    this.rounds.push(r);
  }

  public step(dt: number, player: FlightState, ground: (x: number, z: number) => number, water: number): void {
    this.ground = ground;
    this.water = water;
    this.playerPos.copy(player.position);
    this.confirmSec = Math.max(0, this.confirmSec - dt);
    this.flash = this.flash < 0.004 ? 0 : this.flash * Math.exp(-dt * (this.flash > 0.5 ? 0.75 : 1.5));
    this.jolt = Math.max(0, this.jolt - dt * 0.55);
    for (const r of this.rounds) {
      this.fly(r, dt);
      if (!r.dead && dt > 0) r.speed = r.pos.distanceTo(r.prev) / dt;
    }
    this.rounds = this.rounds.filter((r) => !r.dead || r.carrier);
    this.defend(dt);
    this.spreadShocks(dt, player);
    for (const c of this.clouds) c.update(dt);
    const old = this.clouds.findIndex((c) => c.over);
    if (old >= 0) this.d.group.remove(this.clouds.splice(old, 1)[0].group);
  }

  private fly(r: Round, dt: number): void {
    r.age += dt;
    if (r.carrier) this.flyBomber(r, dt);
    if (r.dead || r.age < 0) return;
    if (r.age <= dt && !r.carrier) this.d.effects.launchBlast(r.from);
    if (r.mesh) r.mesh.visible = true;
    r.prev.copy(r.pos);
    const u = Math.min(1, r.age / r.totalSec);
    // A moving target is followed until the last moment.
    if (r.target.unit?.alive && r.target.unit.speedMps > 1) r.to.copy(r.target.unit.position);
    let burning = true;
    if (r.kind === 'cruise' || r.kind === 'antiship') {
      // Off the launcher on a booster: it gathers speed for a few seconds, then cruises.
      const a = LAUNCH_SEC;
      const gone = r.age < a ? r.age ** 2 / (2 * a) : r.age - a / 2;
      this.flyLow(r, Math.min(1, gone / (r.totalSec - a / 2)), dt);
    }
    else if (isArc(r.kind)) {
      arcPoint(r.kind, r.from, r.to, r.totalSec, r.age, r.pos);
      burning = r.age < BURN_SEC[r.kind];
      const big = r.kind === 'strategic';
      if (r.pos.y < 34000 && burning) {
        this.d.effects.boosterSmoke(r.prev, r.pos, big ? 2.2 : 1);
      }
      if (big && this.etaOf(r) < 13) this.d.effects.reentry(r.prev, r.pos, this.eye && this.eye.distanceTo(r.pos) < 4000 ? 0.035 : 1);
      else if (!big && r.kind !== 'asat' && this.etaOf(r) < 4) this.d.effects.missileTrail(r.prev, r.pos, 1.6, !this.watched(r));
      if (!r.stage && r.age > BURN_SEC[r.kind] && (big || r.kind === 'asat')) this.separate(r);
    } else if (r.kind === 'longsam') {
      if (!r.target.unit?.alive) return this.end(r, true);
      const to = r.target.unit.position.clone().sub(r.pos);
      const step = Math.min(1150, 250 + r.age * 330) * dt;
      // Up first, then over.
      if (r.age < 1.2) r.pos.y += 260 * dt;
      else if (to.length() <= step + 14) return this.arrive(r);
      else r.pos.addScaledVector(to.normalize(), step);
      this.d.effects.missileTrail(r.prev, r.pos, 1.8, r.age < 9 && !this.watched(r));
      this.point(r);
      if (r.plume) setPlume(r.plume, r.mesh, r.age < 9, r.age, r.pos.y);
      if (r.track.length < 400 && r.age > r.track.length * 0.15) r.track.push(r.pos.clone());
      if (r.age > r.totalSec * 2 + 20) this.end(r, true);
      return;
    } else if (r.kind === 'buster') {
      const fall = r.totalSec - r.age;
      if (fall > FALL_SEC) {
        r.pos.copy(r.carrier!.pos);
        return;
      }
      if (!r.carrier!.released) {
        r.carrier!.released = true;
        r.from.copy(r.carrier!.pos).add(new THREE.Vector3(0, -4, 0));
        r.mesh = createMissileModel(this.d.side === 'nato' ? 'mop' : this.d.side === 'russia' ? 'fab3000' : 'jdam');
        r.mesh.scale.multiplyScalar(1.3);
        this.d.group.add(r.mesh);
        this.d.pushRadio('BOMBER FORCE', '<< Bomb away. >>', 'warn', 'STRIKE');
      }
      const k = 1 - fall / FALL_SEC;
      r.pos.lerpVectors(r.from, r.to, k);
      r.pos.y = r.from.y + (r.to.y - r.from.y) * k * k;
    }
    this.point(r);
    if (r.plume) setPlume(r.plume, r.mesh, burning, r.age, r.pos.y);
    if (r.stage) {
      // The empty stage tumbles away slowly.
      const back = r.pos.clone().sub(r.prev).normalize();
      const since = r.age - BURN_SEC[r.kind as 'asat'];
      r.stage.position.copy(r.pos).addScaledVector(back, -6 - since * 9 - since * since * 0.8);
      r.stage.rotateX(dt * 0.11);
      r.stage.visible = since < 14;
    }
    if (r.track.length < 400 && (r.track.length === 0 || r.age > r.track.length * (r.totalSec / 200))) r.track.push(r.pos.clone());
    if (u >= 1) this.arrive(r);
  }

  /** Burn-out: the rocket falls away and only the warheads, or the kill vehicle, fly on. */
  private separate(r: Round): void {
    r.stage = r.mesh;
    r.mesh = r.kind === 'asat' ? createKillVehicle() : createWarheadBus();
    this.d.group.add(r.mesh);
    this.d.pushRadio(r.kind === 'asat' ? 'SPACE COMMAND' : 'STRATEGIC FORCE', r.hostile ? '<< Their missile is in space. >>' : `<< ${r.name}: burn-out. It is in space${r.kind === 'asat' ? ', kill vehicle is searching' : ', warheads are free'}. >>`, 'info', 'STRIKE');
  }

  private flyLow(r: Round, u: number, dt: number): void {
    const dir = r.to.clone().sub(r.from).setY(0);
    const flat = dir.length();
    dir.divideScalar(Math.max(1, flat));
    r.pos.x = THREE.MathUtils.lerp(r.from.x, r.to.x, u);
    r.pos.z = THREE.MathUtils.lerp(r.from.z, r.to.z, u);
    const left = flat * (1 - u);
    let want = this.water + 25;
    for (const s of [0, 350, 800, 1400, 2200, 3200]) {
      if (s < left) want = Math.max(want, this.ground(r.pos.x + dir.x * s, r.pos.z + dir.z * s) + (r.kind === 'antiship' ? 18 : 75));
    }
    if (r.age < 5) want = Math.max(r.from.y, want) + 200;
    const climb = Math.min(190, 14 + r.age * 34);
    if (left < 1100) want = r.to.y + left * 0.32;
    r.pos.y += THREE.MathUtils.clamp(want - r.pos.y, -190 * dt, climb * dt);
    r.pos.y = Math.max(r.pos.y, Math.min(want, this.ground(r.pos.x, r.pos.z) + (r.age < LAUNCH_SEC ? 12 + r.age * 6 : 54)));
    if (left < 1100) r.pos.y = Math.min(r.pos.y, want + 40);
    this.d.effects.missileTrail(r.prev, r.pos, r.age < 5 ? 2.4 : 0.8, !this.watched(r));
  }

  private flyBomber(r: Round, dt: number): void {
    const c = r.carrier!;
    c.pos.addScaledVector(c.dir, BOMBER_MPS * dt);
    // Home again once the bomb has gone.
    if (c.released && r.age > r.totalSec - FALL_SEC + 5) c.dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.09);
    c.mesh.position.copy(c.pos);
    c.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), c.dir);
    if (r.age > r.totalSec + 45) {
      this.d.group.remove(c.mesh);
      r.carrier = undefined;
      r.dead = true;
    }
  }

  private point(r: Round): void {
    if (!r.mesh) return;
    r.mesh.position.copy(r.pos);
    const way = r.pos.clone().sub(r.prev);
    if (r.stage && r.pos.y > 60000) {
      // Without air it holds its attitude: level, or up towards the satellite.
      way.copy(r.to).sub(r.from).setY(0).normalize().setY(r.kind === 'asat' ? 1.1 : 0.12);
    }
    if (way.lengthSq() > 1e-4) r.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), way.normalize());
  }

  private arrive(r: Round): void {
    const spec = STRIKES[r.kind];
    const unit = r.target.unit;
    r.outcome = 'hit';
    this.end(r, false);
    if (r.hostile) return;
    if (r.kind === 'asat') {
      const sat = this.d.space.satellites.find((s) => s.id === r.target.id);
      if (sat) sat.deniedSec = Infinity;
      this.d.effects.skyFlash(r.pos);
      this.d.score += 1200;
      this.d.pushRadio('SPACE COMMAND', `<< Direct hit in orbit. ${r.target.label} is debris. They have lost their eye in the sky. (+1200 PTS) >>`, 'kill', 'ORBITAL');
      return;
    }
    if (r.kind === 'longsam') {
      if (unit?.alive && Math.random() < 0.74) this.d.damageVector(unit, spec.damage, this.playerPos, r.name, true);
      else if (unit?.alive) this.d.pushRadio('AWACS SKY EYE', `<< ${r.name} missed ${unit.callsign}. >>`, 'info');
      this.d.spawnExplosion(r.pos, 14, this.eye ?? this.playerPos);
      return;
    }
    const label = spec.nuclear ? `${r.name} NUCLEAR WARHEAD` : r.kind === 'buster' ? `${r.name} PENETRATOR` : r.name;
    if (spec.nuclear) {
      this.detonate(r.pos, spec.blastM, spec.damage, label, false);
      return;
    }
    this.d.spawnExplosion(r.pos, r.kind === 'buster' ? 90 : r.kind === 'ballistic' ? 70 : 42, this.eye ?? this.playerPos);
    if (r.pos.y <= this.water + 3) this.d.effects.waterSplash(r.pos, 24);
    else {
      this.d.effects.groundBurst(r.pos, r.kind === 'buster' ? 75 : r.kind === 'ballistic' ? 56 : 34);
      this.d.startFire(r.pos, r.kind === 'cruise' ? 1.6 : 2.4);
    }
    for (const v of [...this.d.vectors]) {
      if (!v.alive || v.submerged || v.kind === 'decoy' || !(v.isGround || v.isNaval)) continue;
      const m = v === unit ? 0 : Math.max(0, v.position.distanceTo(r.pos) - (v.hitRadiusM ?? 0));
      if (m < spec.blastM) this.d.damageVector(v, spec.damage * (1 - 0.75 * (m / spec.blastM)), this.playerPos, label, v.faction === 'hostile');
    }
    if (unit?.alive) this.d.pushRadio('STRIKE COMMAND', `<< ${r.name} hit ${unit.typeLabel}. It is still standing, ${Math.max(1, Math.round((unit.hp / unit.maxHp) * 100))} percent. >>`, 'info', 'STRIKE');
  }

  /** Light first, then the blast wave at its own pace, and a cloud that stands over the land for minutes. */
  public detonate(at: THREE.Vector3, reach: number, damage: number, label: string, hostile: boolean): void {
    const pos = at.clone();
    const cloud = new NuclearCloud(pos, reach);
    this.clouds.push(cloud);
    this.d.group.add(cloud.group);
    this.shocks.push({ pos, radius: 0, reach, damage, label, hostile, met: new Set(), metPlayer: false });
    const m = pos.distanceTo(this.eye ?? this.playerPos);
    this.flash = Math.max(this.flash, THREE.MathUtils.clamp((reach * 14) / Math.max(m, reach), 0.35, 1));
    this.d.effects.groundZero(pos, reach);
    this.onNuclear?.(pos, reach);
    this.d.onExplosion?.(m * 0.12);
    this.d.pushRadio('NATIONAL COMMAND', `<< Detonation confirmed. ${reach > 3000 ? 'Thermonuclear' : 'Nuclear'} strike on target. The blast wave is still moving. >>`, 'alert', 'NUCLEAR');
  }

  private spreadShocks(dt: number, player: FlightState): void {
    for (const s of this.shocks) {
      s.radius += SHOCK_MPS * dt;
      const share = (m: number): number => 1 - 0.78 * Math.min(1, m / s.reach) ** 1.4;
      for (const v of [...this.d.vectors]) {
        if (!v.alive || v.submerged || s.met.has(v.id)) continue;
        const m = Math.max(0, v.position.distanceTo(s.pos) - (v.hitRadiusM ?? 0));
        // Everything inside the fireball is gone at once.
        if (m > s.radius && m > s.reach * 0.22) continue;
        s.met.add(v.id);
        if (m < s.reach) this.d.damageVector(v, s.damage * share(m), this.playerPos, s.label, !s.hostile && v.faction === 'hostile');
      }
      const m = player.position.distanceTo(s.pos);
      if (!s.metPlayer && m <= s.radius) {
        s.metPlayer = true;
        const force = THREE.MathUtils.clamp(1.25 - m / (s.reach * 3.2), 0, 1);
        this.jolt = Math.max(this.jolt, force);
        if (force > 0.05) player.velocity.addScaledVector(player.position.clone().sub(s.pos).normalize(), 26 * force);
        // Nothing that flies survives inside the ring. Outside it the wave still breaks things.
        if (m < s.reach * 1.5) this.d.blastPlayer(m < s.reach ? 900 : 180 * (1 - (m - s.reach) / (s.reach * 0.5)));
        this.d.onExplosion?.(m * 0.05);
      }
    }
    this.shocks = this.shocks.filter((s) => s.radius < s.reach * 4.2);
  }

  /** Enemy batteries fire at what comes near them. Knocking them out first is what gets a strike through. */
  private defend(dt: number): void {
    for (const r of this.rounds) {
      const spec = STRIKES[r.kind];
      if (r.dead || r.hostile || r.age < 0 || spec.intercept <= 0 || (r.carrier?.released && !r.mesh)) continue;
      for (const v of this.d.vectors) {
        if (!v.alive || v.faction !== 'hostile' || (v.kind !== 'sam' && v.kind !== 'shorad') || r.tried.has(v.id)) continue;
        const m = v.position.distanceTo(r.pos);
        const low = r.kind === 'cruise' || r.kind === 'antiship';
        if (m > Math.min(this.d.getEffectiveAdsRangeM(v), low ? 7500 : 13000)) continue;
        r.tried.add(v.id);
        if (Math.random() > 0.8) continue;
        const sec = Math.min(this.etaOf(r) - 0.3, 1 + m / 1100);
        if (sec < 0.6) continue;
        this.defenders.push({ from: v.position.clone(), pos: v.position.clone(), round: r, age: 0, sec, hits: Math.random() < spec.intercept / 0.8 });
        this.d.effects.launchBlast(v.position);
      }
    }
    for (const i of this.defenders) {
      i.age += dt;
      const was = i.pos.clone();
      i.pos.lerpVectors(i.from, i.round.pos, Math.min(1, (i.age / i.sec) ** 1.3));
      this.d.effects.missileTrail(was, i.pos, 1.5, true);
      if (i.age < i.sec || i.round.dead) continue;
      this.d.spawnExplosion(i.pos, i.hits ? 24 : 10, this.playerPos);
      if (!i.hits) continue;
      const lost = i.round;
      const bomber = lost.carrier && !lost.carrier.released;
      this.d.pushRadio('STRIKE COMMAND', bomber ? '<< They hit our bomber! It is going down. Destroy those batteries before you call the next one. >>' : `<< ${lost.name} was shot down on the way to ${lost.target.label}. >>`, 'alert', 'STRIKE');
      if (bomber) {
        this.d.startFire(new THREE.Vector3(lost.pos.x, this.ground(lost.pos.x, lost.pos.z), lost.pos.z), 2.4);
        this.d.group.remove(lost.carrier!.mesh);
        lost.carrier = undefined;
      }
      this.end(lost, true);
    }
    this.defenders = this.defenders.filter((i) => i.age < i.sec && !i.round.dead);
  }

  private end(r: Round, silent: boolean): void {
    r.dead = true;
    r.outcome ??= 'lost';
    this.drop(r);
    r.mesh = r.plume = r.stage = null;
    if (silent && r.kind === 'longsam') this.d.effects.flakBurst(r.pos);
  }

  private drop(r: Round): void {
    for (const o of [r.mesh, r.plume, r.stage]) if (o) this.d.group.remove(o);
    // A bomber flies home after its bomb has gone.
    if (r.carrier && !(r.dead && r.carrier.released)) this.d.group.remove(r.carrier.mesh);
  }
}
