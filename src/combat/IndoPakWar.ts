import { CampaignId, GoalTarget, MissionScenario, WarDomain, WarForceCounts, WarSide } from '../types/sim';
import { AIR_DEFENCE } from '../data/radars';
import { Formation, formation, FORMATION_KINDS } from '../data/formations';
import { INDO_PAK_MISSIONS } from './IndoPakMissions';
import { MISSION_SCENARIOS } from './Missions';
import type { SatelliteRole } from './SpaceLayer';
import type { TacticalDirector } from './TacticalDirector';
import { isSeaTheater } from '../world/BattleLayout';

export const DOMAINS: WarDomain[] = ['army', 'air', 'navy', 'space', 'cyber'];

/** What holding each front is worth in the missions that follow. */
export const DOMAIN_INFO: Record<WarDomain, { name: string; reward: string }> = {
  army: { name: 'ARMY', reward: 'Two more tanks and a rocket battery fight for you, and one more ballistic missile' },
  air: { name: 'AIR FORCE', reward: 'The enemy sends one fighter fewer, and two more drone wingmen fly with you' },
  navy: { name: 'NAVY', reward: 'One more allied warship at sea, and one more salvo of cruise and anti-ship missiles' },
  space: { name: 'SPACE', reward: 'Their satellite starts each mission blind for two minutes, and you get a second anti-satellite missile' },
  cyber: { name: 'CYBER', reward: 'Your cyber cell starts with two more points, and their command network is down for the first minute' },
};

/** The war as a story, one part of the map after the other, and what winning a whole chapter brings to the others. */
export const CAMPAIGN_INFO: Record<CampaignId, { name: string; reward: string }> = {
  punjab: { name: 'PUNJAB', reward: 'Two more salvos of long-range interceptors in every mission' },
  kashmir: { name: 'KASHMIR AND THE LINE OF CONTROL', reward: 'Mountain troops clear the way: one missile team and one flak gun fewer in every phase' },
  corps: { name: 'THE STRIKE CORPS', reward: 'A formation you commit is ready again at once, even after a defeat' },
  desert: { name: 'THE DESERT', reward: 'Two more attack helicopters fly with you over land' },
  sea: { name: 'THE ARABIAN SEA', reward: 'One more salvo of torpedoes and submarine cruise missiles at sea' },
  capitals: { name: 'THE CAPITALS', reward: 'Your batteries are safe at home: the enemy has one missile battery fewer where there are several' },
  endgame: { name: 'THE LAST DAYS', reward: 'A ceasefire' },
};
export const CAMPAIGNS = Object.keys(CAMPAIGN_INFO) as CampaignId[];

/** Missions of one domain that have to be won to hold its front. */
export const WINS_TO_HOLD = 3;

/** Fronts that must be won before the last battle opens. */
export const FRONTS_FOR_FINALE = 3;
export const FINALE_ID = 'ip_final';

/** Sorties a formation has to rest after a defeat. */
export const REFIT_SORTIES = 2;

export interface WarRecord {
  /** Mission ids won so far. */
  won: string[];
  /** Sorties lost since the last victory. The enemy grows bolder, up to a point. */
  setbacks: number;
  sorties: number;
  /** The formation that comes along on the next sorties. */
  committed: string | null;
  /** Formations that rest, and the number of the sortie after which each is ready again. */
  refit: Record<string, number>;
}

const fresh = (): WarRecord => ({ won: [], setbacks: 0, sorties: 0, committed: null, refit: {} });
const STORE = 'parvaaz.indopak';

/** A mission as one of the two countries flies it. */
export const missionFor = (side: WarSide, m: MissionScenario): MissionScenario => (m.forSide?.[side] ? { ...m, ...m.forSide[side] } : m);

/** The war between India and Pakistan as it stands, kept apart for each side the player may lead. */
export class IndoPakWar {
  private records: Record<WarSide, WarRecord> = { india: fresh(), pakistan: fresh() };

  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    try {
      const saved = JSON.parse(store?.getItem(STORE) ?? '{}') as Partial<Record<WarSide, Partial<WarRecord>>>;
      for (const side of ['india', 'pakistan'] as const) {
        const r = saved?.[side];
        if (!r || !Array.isArray(r.won)) continue;
        this.records[side] = {
          won: INDO_PAK_MISSIONS.map((m) => m.id).filter((id) => r.won!.includes(id)),
          setbacks: Math.min(2, Math.max(0, Number(r.setbacks) || 0)),
          sorties: Math.max(0, Number(r.sorties) || 0),
          committed: null,
          refit: {},
        };
        const now = this.records[side];
        for (const [id, until] of Object.entries(r.refit ?? {})) if (formation(id)?.side === side && Number(until) > now.sorties) now.refit[id] = Math.min(Number(until), now.sorties + REFIT_SORTIES);
        this.commit(side, r.committed ?? null);
      }
    } catch {
      // A damaged or blocked store starts a new war.
    }
  }

  public of(side: WarSide): Readonly<WarRecord> {
    return this.records[side];
  }

  public restart(side: WarSide): void {
    this.records[side] = fresh();
    this.save();
  }

  /** The formation that fights along, if there is one. */
  public committed(side: WarSide): Formation | undefined {
    return formation(this.records[side].committed);
  }

  /** Sorties until a formation is ready again. */
  public restsFor(side: WarSide, id: string): number {
    return Math.max(0, (this.records[side].refit[id] ?? 0) - this.records[side].sorties);
  }

  /** Commits a formation of this side, one at a time. Null sends it home. */
  public commit(side: WarSide, id: string | null): boolean {
    if (id !== null && (formation(id)?.side !== side || this.restsFor(side, id) > 0)) return false;
    this.records[side].committed = id;
    this.save();
    return true;
  }

  public record(side: WarSide, missionId: string, won: boolean): void {
    if (!INDO_PAK_MISSIONS.some((m) => m.id === missionId)) return;
    const r = this.records[side];
    r.sorties++;
    if (won) {
      r.setbacks = 0;
      if (!r.won.includes(missionId)) r.won.push(missionId);
    } else {
      r.setbacks = Math.min(2, r.setbacks + 1);
      if (r.committed && !this.hasWon(side, 'corps')) {
        r.refit[r.committed] = r.sorties + REFIT_SORTIES;
        r.committed = null;
      }
    }
    this.save();
  }

  /** Victories on a front so far, and how many hold it. */
  public progress(side: WarSide, domain: WarDomain): { won: number; needed: number } {
    const all = INDO_PAK_MISSIONS.filter((m) => m.domain === domain);
    return { won: all.filter((m) => this.records[side].won.includes(m.id)).length, needed: Math.min(WINS_TO_HOLD, all.length) };
  }

  public holds(side: WarSide, domain: WarDomain): boolean {
    const p = this.progress(side, domain);
    return p.won >= p.needed;
  }

  public hasWon(side: WarSide, campaign: CampaignId): boolean {
    return INDO_PAK_MISSIONS.every((m) => m.campaign !== campaign || this.records[side].won.includes(m.id));
  }

  public frontsHeld(side: WarSide): number {
    return DOMAINS.filter((d) => this.holds(side, d)).length;
  }

  public isOpen(side: WarSide, missionId: string): boolean {
    return missionId !== FINALE_ID || this.frontsHeld(side) >= FRONTS_FOR_FINALE;
  }

  public isOver(side: WarSide): boolean {
    return this.records[side].won.includes(FINALE_ID);
  }

  /** The first open mission that has not been won yet. */
  public next(side: WarSide): string {
    return INDO_PAK_MISSIONS.find((m) => this.isOpen(side, m.id) && !this.records[side].won.includes(m.id))?.id ?? INDO_PAK_MISSIONS[0].id;
  }

  /** Points the cyber cell brings from earlier victories. */
  public cyberBonus(side: WarSide): number {
    return this.holds(side, 'cyber') ? 2 : 0;
  }

  /** The mission as the war so far has made it. What is won on one front counts on all the others. */
  public adjusted(side: WarSide, m: MissionScenario): MissionScenario {
    const has = (d: WarDomain): boolean => this.holds(side, d);
    const fighters = m.initialHostileFighters - (has('air') ? 1 : 0) + this.records[side].setbacks;
    const forces = { ...m.forces };
    const strikes = { ...m.strikes };
    // Left out, a strike keeps its usual number, so more than usual has to be said in full.
    const give = (kind: 'cruise' | 'antiship' | 'ballistic' | 'asat', usual: number): void => {
      strikes[kind] = (strikes[kind] ?? usual) + 1;
    };
    if (has('army')) {
      forces.friendlyArmor = (forces.friendlyArmor ?? 0) + 2;
      forces.friendlyRockets = (forces.friendlyRockets ?? 0) + 1;
      give('ballistic', 1);
    }
    if (has('air')) forces.loyalWingmen = (forces.loyalWingmen ?? 0) + 2;
    if (has('navy')) {
      // Ships only help where there is a sea.
      if (m.theater && isSeaTheater(m.theater)) forces.alliedShips = (forces.alliedShips ?? 0) + 1;
      give('cruise', 2);
      give('antiship', 2);
    }
    if (has('space')) give('asat', 1);
    const done = (c: CampaignId): boolean => m.campaign !== c && this.hasWon(side, c);
    const sea = Boolean(m.theater && isSeaTheater(m.theater));
    if (done('punjab')) strikes.longsam = (strikes.longsam ?? 2) + 2;
    if (done('desert') && !sea) forces.friendlyHelos = (forces.friendlyHelos ?? 0) + 2;
    if (done('sea') && sea) {
      strikes.torpedo = (strikes.torpedo ?? 1) + 1;
      strikes.subcruise = (strikes.subcruise ?? 1) + 1;
    }
    const extra = this.committed(side);
    // An army corps is no use at sea.
    const kind = extra && (!sea || !FORMATION_KINDS[extra.kind].land) ? extra.kind : null;
    if (kind === 'strike' || kind === 'armour') forces.friendlyArmor = (forces.friendlyArmor ?? 0) + 3;
    if (kind === 'strike') forces.friendlyHelos = (forces.friendlyHelos ?? 0) + 1;
    if (kind === 'holding') forces.friendlyArmor = (forces.friendlyArmor ?? 0) + 1;
    if (kind === 'holding' || kind === 'artillery') forces.friendlyRockets = (forces.friendlyRockets ?? 0) + (kind === 'artillery' ? 2 : 1);
    if (kind === 'missile') {
      give('ballistic', 1);
      give('ballistic', 1);
      give('cruise', 2);
    }
    if (kind === 'airdefence') strikes.longsam = (strikes.longsam ?? 2) + 2;
    const cleared = (done('kashmir') ? 1 : 0) + (kind === 'mountain' ? 1 : 0);
    // What a phase is about always stays.
    const thin = (f: WarForceCounts, targets: GoalTarget[] = []): WarForceCounts =>
      cleared
        ? {
            ...f,
            ...(f.manpadTeams && !targets.includes('manpad') ? { manpadTeams: Math.max(0, f.manpadTeams - cleared) } : {}),
            ...(f.flakGuns && !targets.includes('aaa') ? { flakGuns: Math.max(0, f.flakGuns - cleared) } : {}),
          }
        : f;
    const fewer = (n: number | undefined): number | undefined => (n && n > 1 ? Math.max(1, n - (done('capitals') ? 1 : 0) - (kind === 'commando' ? 1 : 0)) : n);
    const goal = m.goal && { ...m.goal, stages: m.goal.stages?.map((s) => ({ ...s, forces: s.forces && thin(s.forces, s.targets), initialSamSites: fewer(s.initialSamSites) })) };
    // Where fighters are the target, there have to be some.
    const least = m.goal?.targets.includes('fighter') ? 1 : 0;
    return { ...m, goal, initialSamSites: fewer(m.initialSamSites), initialHostileFighters: Math.max(least, fighters), forces: thin(forces, m.goal?.targets), strikes: Object.keys(strikes).length ? strikes : undefined };
  }

  /** Puts every mission as this country flies it where lists and battles look them up. */
  public deployAll(side: WarSide): void {
    for (const m of INDO_PAK_MISSIONS) this.deploy(side, m.id);
  }

  /** Puts the adjusted mission where the battle looks missions up. */
  public deploy(side: WarSide, missionId: string): void {
    const written = INDO_PAK_MISSIONS.find((m) => m.id === missionId);
    const at = MISSION_SCENARIOS.findIndex((m) => m.id === missionId);
    if (written && at >= 0) MISSION_SCENARIOS[at] = this.adjusted(side, missionFor(side, written));
  }

  private save(): void {
    try {
      this.store?.setItem(STORE, JSON.stringify(this.records));
    } catch {
      // Private browsing: the war lasts for this visit only.
    }
  }
}

/** Satellites each country can call on. Pakistan uses BeiDou for navigation, India its own NavIC. */
const SATELLITES: Record<WarSide, Record<SatelliteRole, string>> = {
  india: { ISR: 'CARTOSAT-3', SBIRS: 'LAUNCH WARNING', GNSS: 'NAVIC', SATCOM: 'GSAT-7A' },
  pakistan: { ISR: 'PRSC-EO2', SBIRS: 'LAUNCH WARNING', GNSS: 'BEIDOU', SATCOM: 'PAKSAT-MM1' },
};

/** A second pair of eyes: Chinese satellite pictures for Pakistan, as reported for May 2025, and India's own radar satellite. */
const PARTNER_EYES: Record<WarSide, string> = { pakistan: 'CHINESE IMAGING SAT', india: 'RISAT-2B' };

/** Just after a mission of this war has been set up: its own satellites, and the head start earlier victories give. */
export function openBattle(d: Pick<TacticalDirector, 'space' | 'structures' | 'pushRadio' | 'radar' | 'homePos'>, war: IndoPakWar, side: WarSide): void {
  const enemy: WarSide = side === 'india' ? 'pakistan' : 'india';
  for (const s of d.space.satellites) {
    s.name = SATELLITES[s.side === 'friendly' ? side : enemy][s.role];
    if (s.side === 'hostile' && war.holds(side, 'space')) s.deniedSec = Math.max(s.deniedSec, 120);
  }
  const partner = PARTNER_EYES[side];
  d.space.satellites.push({ id: partner.toLowerCase(), name: partner, side: 'friendly', role: 'ISR', periodSec: 90, coverage: 0.22, phaseSec: 33, deniedSec: 0 });
  d.radar.ground = AIR_DEFENCE[side].radars;
  d.radar.groundAt.copy(d.homePos);
  if (war.holds(side, 'cyber')) {
    d.structures.cutOff('command', 60);
    d.pushRadio('CYBER CELL', '<< We are still inside their network. Their command is down for the first minute. >>', 'info', 'CYBER');
  }
}
