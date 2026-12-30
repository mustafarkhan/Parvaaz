import * as THREE from 'three';
import { StructureType, VectorEntity } from '../types/sim';
import { BattleLayout } from '../world/BattleLayout';
import { enemyStructures } from '../world/BasePlan';
import { createStructure, ruin } from '../world/StructureKit';
import type { TacticalDirector } from './TacticalDirector';

interface Kind {
  label: string;
  callsign: string;
  hp: number;
  /** How far from the middle a hit still counts, and how high the middle is. */
  radiusM: number;
  midM: number;
  /** Share of the damage that ordinary weapons do. Bunker busters and nuclear weapons always do all of it. */
  soft: number;
  /** What its loss costs the enemy, said on the radio. */
  loss: string;
  points: number;
}

export const STRUCTURES: Record<StructureType, Kind> = {
  radar: { label: 'EARLY WARNING RADAR', callsign: 'TALL EYE', hp: 130, radiusM: 14, midM: 9, soft: 1, loss: 'They can no longer see you coming.', points: 1100 },
  tower: { label: 'CONTROL TOWER', callsign: 'TOWER', hp: 130, radiusM: 14, midM: 10, soft: 1, loss: 'Their take-offs are in chaos.', points: 700 },
  hangar: { label: 'HANGARS', callsign: 'HANGAR', hp: 260, radiusM: 42, midM: 6, soft: 1, loss: 'Fewer fighters will come up.', points: 900 },
  fuel: { label: 'FUEL DEPOT', callsign: 'FUEL FARM', hp: 150, radiusM: 30, midM: 6, soft: 1, loss: 'Their jets are running dry.', points: 900 },
  ammo: { label: 'AMMUNITION STORE', callsign: 'ARSENAL', hp: 280, radiusM: 48, midM: 4, soft: 0.8, loss: 'Their batteries have half their missiles left.', points: 1200 },
  command: { label: 'COMMAND CENTRE', callsign: 'CITADEL', hp: 520, radiusM: 27, midM: 6, soft: 0.6, loss: 'Every battery is fighting on its own now.', points: 1800 },
  power: { label: 'POWER STATION', callsign: 'BRIGHTLIGHT', hp: 520, radiusM: 62, midM: 16, soft: 1, loss: 'The lights are out, and their radars are on weak generators.', points: 1800 },
  refinery: { label: 'OIL REFINERY', callsign: 'BLACK GOLD', hp: 520, radiusM: 70, midM: 12, soft: 1, loss: 'The fuel for their air force is burning.', points: 1800 },
  uplink: { label: 'SATELLITE STATION', callsign: 'SKYLINK', hp: 240, radiusM: 38, midM: 7, soft: 1, loss: 'Their satellites are blind.', points: 1500 },
  silo: { label: 'BALLISTIC MISSILE SILO', callsign: 'THUNDERHEAD', hp: 760, radiusM: 16, midM: 2, soft: 0.45, loss: 'That missile will never fly.', points: 2600 },
  underground: { label: 'UNDERGROUND COMPLEX', callsign: 'DEEP ROCK', hp: 1500, radiusM: 46, midM: 10, soft: 0.05, loss: 'The mountain has fallen in on them.', points: 3500 },
};

/** Weapons that dig before they go off, or need not. */
const PENETRATES = /FAB-3000|B28|PENETRATOR|NUCLEAR|WARHEAD/;
/** Beyond this the buildings are smaller than a pixel or two. */
const SHOW_M = 42000;

/** The enemy's buildings: what they are for, what breaks them, and what is left. */
export class Structures {
  private ruins: THREE.Object3D[] = [];
  private readonly lost = new Set<StructureType>();
  /** Seconds left for what a cyber attack has switched off. The building itself still stands. */
  private readonly cut = new Map<StructureType, number>();
  private hinted = false;

  constructor(private readonly d: TacticalDirector) {}

  public reset(): void {
    for (const r of this.ruins) r.removeFromParent();
    this.ruins = [];
    this.lost.clear();
    this.cut.clear();
    this.hinted = false;
  }

  public spawn(layout: BattleLayout): void {
    const seen = new Map<StructureType, number>();
    const towns = new Map(layout.sites.flatMap((s) => (s.town ? [[s.type, s.town] as const] : [])));
    for (const s of enemyStructures(layout)) {
      const k = STRUCTURES[s.type];
      const n = (seen.get(s.type) ?? 0) + 1;
      seen.set(s.type, n);
      const building = createStructure(s.model, this.d.terrain?.uSunDir ?? null);
      building.position.y = -k.midM;
      const mesh = new THREE.Group().add(building);
      const v = this.d.spawnVector({
        callsign: n > 1 ? `${k.callsign} ${n}` : k.callsign,
        typeLabel: s.model === 'shelters' ? 'JET SHELTERS' : towns.has(s.type) ? `${towns.get(s.type)} ${k.label}` : k.label,
        rwrCode: s.type === 'radar' ? 'EW' : 'BD',
        faction: 'hostile',
        kind: 'structure',
        structure: s.type,
        mesh,
        position: new THREE.Vector3(s.x, s.y + k.midM, s.z),
        headingDeg: s.headingDeg,
        speedMps: 0,
      });
      if (s.type === 'radar' || s.type === 'command') v.radarEmitting = true;
    }
  }

  /** Out of action: destroyed, or switched off for now. */
  public isLost(type: StructureType): boolean {
    return this.lost.has(type) || this.cut.has(type);
  }

  public isDestroyed(type: StructureType): boolean {
    return this.lost.has(type);
  }

  /** A cyber attack: what the building does for the enemy stops for a while. */
  public cutOff(type: StructureType, seconds: number): void {
    this.cut.set(type, Math.max(seconds, this.cut.get(type) ?? 0));
  }

  public cutSecondsLeft(type: StructureType): number {
    return this.cut.get(type) ?? 0;
  }

  public tickCuts(dt: number): void {
    for (const [type, left] of this.cut) {
      if (left > dt) this.cut.set(type, left - dt);
      else this.cut.delete(type);
    }
  }

  /** What is left of a weapon's punch after concrete and rock. */
  public damageAfterArmour(v: VectorEntity, dmg: number, weapon: string): number {
    const k = STRUCTURES[v.structure!];
    if (k.soft >= 1 || PENETRATES.test(weapon)) return dmg;
    if (k.soft < 0.1 && !this.hinted) {
      this.hinted = true;
      this.d.pushRadio('INTELLIGENCE', '<< No effect. It is too deep for that weapon. Call a bunker buster with [8] and [0]. >>', 'warn');
    }
    return dmg * k.soft;
  }

  /** Leaves a burning ruin, and takes away what the building did for the enemy. */
  public onDestroyed(v: VectorEntity, award: string): void {
    const type = v.structure!;
    const k = STRUCTURES[type];
    const building = v.mesh?.children[0];
    if (building) {
      ruin(building, k.radiusM, v.position.y - k.midM, k.midM * 2);
      this.ruins.push(v.mesh!);
    }
    const base = v.position.clone().setY(v.position.y - k.midM);
    const oil = type === 'fuel' || type === 'refinery' || type === 'ammo';
    for (let i = 0; i < (oil ? 5 : 2); i++) {
      const a = i * 2.4;
      const at = base.clone().add(new THREE.Vector3(Math.cos(a) * k.radiusM * 0.5, 2, Math.sin(a) * k.radiusM * 0.5));
      this.d.startFire(at, oil ? 5 : 3, 260);
    }
    this.d.effects.explosion(base.clone().setY(base.y + k.midM), oil ? k.radiusM * 0.95 : k.radiusM * 0.6);
    this.d.effects.groundBurst(base, k.radiusM * 0.7);
    const first = !this.lost.has(type);
    this.lost.add(type);
    if (type === 'ammo') {
      for (const u of this.d.vectors) if (u.alive && u.faction === 'hostile' && (u.kind === 'sam' || u.kind === 'shorad')) u.roundsLeft = Math.ceil((u.roundsLeft ?? 0) / 2);
    }
    if (type === 'uplink') for (const s of this.d.space.satellites) if (s.side === 'hostile') s.deniedSec = Infinity;
    this.d.pushRadio('INTELLIGENCE', `<< ${v.typeLabel} destroyed${award}! ${first ? k.loss : ''} >>`, 'kill');
  }

  /** Fighters the enemy can still send with each wave. */
  public get groundedFighters(): number {
    return Number(this.lost.has('fuel')) + Number(this.lost.has('refinery')) + Number(this.lost.has('hangar')) + Number(this.lost.has('tower'));
  }

  /** How well enemy radars work: a dead power station leaves them on generators. */
  public get radarPower(): number {
    return this.isLost('power') ? 0.72 : 1;
  }

  /** Far-off buildings are not drawn, and their soft shadows disappear earlier still. */
  public update(eye: THREE.Vector3): void {
    for (const v of this.d.vectors) if (v.kind === 'structure' && v.mesh) this.show(v.mesh, v.mesh.position.distanceTo(eye));
    for (const r of this.ruins) this.show(r, r.position.distanceTo(eye));
  }

  private show(mesh: THREE.Object3D, dist: number): void {
    mesh.visible = dist < SHOW_M;
    if (!mesh.visible) return;
    for (const c of mesh.children[0].children) if (c.name === 'ground_shadow' && !c.userData.gone) c.visible = dist < 9000;
  }
}
