import { BattleNetwork } from './Network';
import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';
import { hitAirframe, newAirframe } from '../physics/AirframeDamage';
import { DIFFICULTIES, DifficultyId, DifficultyProfile } from './Difficulty';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addAirframeDetail } from '../aircraft/AirframeDetail';
import { PLAYABLE_AIRCRAFT, PlayableAircraftSpec } from '../aircraft/AircraftRegistry';
import {
  AircraftId,
  CustomLoadoutSelection,
  EwMode,
  FlightState,
  MasterMode,
  MissionScenario,
  MunitionCode,
  MunitionEntity,
  BlocId,
  ForcePlan,
  GoalTarget,
  MissionStage,
  RadioCommsMessage,
  VectorEntity,
  VectorFaction,
  StructureType,
  VectorKind,
  WeaponType,
} from '../types/sim';
import { getMunitionBehavior, MUNITION_REGISTRY, MunitionSpec } from '../weapons/WeaponRegistry';
import { createEarthwork, createGroundShadow, TerrainUniforms } from '../shaders/SimShaders';
import { BattleLayout } from '../world/BattleLayout';
import { Craters } from './Craters';
import { EffectsSystem } from './EffectsSystem';
import { Ejection } from './Ejection';
import {
  beamFactor,
  computeImpactPoint,
  integrateMissile,
  proNav,
  shapeAimPoint,
} from './MissileKinematics';
import { RadarEnvironment, RadarMode, RadarSystem, RadarTrack } from './RadarSystem';
import { createShipModel, ShipClass, ShipModelId } from './ShipModels';
import { createMissileModel, missileModelFor } from './MissileModels';
import { SpaceLayer } from './SpaceLayer';
import { StrikeCommand } from './StrikeCommand';
import { STRUCTURES, Structures } from './Structures';
import { BLOCS, shipOf, rivalOf } from './Blocs';
import { MISSION_SCENARIOS } from './Missions';
import { WarForces } from './WarForces';
import { unitLooks } from './UnitLooks';
import { spinRotors, createLoyalWingman, createMissileSilo, createMissileTeam, createRocketPack } from './UnitModels';

export { MISSION_SCENARIOS };

/** A friendly missile flying at an enemy missile. */
interface Interceptor {
  mesh: THREE.Object3D;
  velocity: THREE.Vector3;
  targetId: string;
  shield: (typeof MISSILE_SHIELDS)[keyof typeof MISSILE_SHIELDS];
  age: number;
  trailFrom: THREE.Vector3;
  battery: string;
}

/** Iron Dome covers low altitude nearby; THAAD reaches further but only up high. */
const MISSILE_SHIELDS = {
  low: { reachM: 8500, minAltM: 0, maxAltM: 7000, rounds: 20, reloadSec: 5, pk: 0.7, accel: 420, topSpeed: 1500 },
  high: { reachM: 17000, minAltM: 1500, maxAltM: 40000, rounds: 8, reloadSec: 13, pk: 0.65, accel: 700, topSpeed: 2300 },
} as const;

/** What each layer fires at. The low one takes cruise missiles and whatever ballistic missile the high one let through. */
const LOW_SHIELD_STOPS = new Set(['SAM', 'AIM120', 'AIM9X', 'ROCKET', 'AGM65', 'AGM88', 'BALLISTIC']);
const HIGH_SHIELD_STOPS = new Set(['SAM', 'AIM120', 'AIM9X', 'BALLISTIC']);

/** Radar cross-section in m², compressed so stealth matters without making fights invisible. */
const FIGHTER_RCS: Partial<Record<AircraftId, number>> = {
  f22: 0.045,
  f35: 0.06,
  j20: 0.08,
  j35: 0.08,
  ldmf: 0.08,
  su57: 0.3,
  rafale: 1.0,
  eurofighter: 1.0,
  j10c: 1.6,
  jf17: 2.0,
  f16: 2.0,
  su35: 4.5,
  f15: 7,
  a10: 9,
  b2: 0.05,
  gripen: 0.9,
  mirage2000: 2.2,
  mig29: 4,
  su34: 5.5,
  su25: 7,
  su30: 7,
  su27: 8,
  mig31: 12,
  tu22m: 22,
  fa18: 1.8,
  tu148: 14,
  tu95: 40,
  j15: 7,
  b1b: 9,
  mirage4: 14,
  su30mkm: 7,
  j16: 7,
  f16a: 2.6,
  f16i: 2.6,
  tu160: 15,
  f14: 9,
  mig21: 3,
  tejas: 1.1,
  h20: 0.06,
  kf21: 0.7,
  b52: 42,
  h6k: 28,
};

/** Longer names first: the first one found in the label wins. */
const TANK_MODELS: Array<[string, string]> = [['K2 BLACK', 'k2'], ['LEOPARD 2A6M', 'leo2a6m'], ['LEOPARD 2A4M', 'leo2a4m'], ['LEOPARD 2A4', 'leo2a4'], ['LEOPARD 2 REV', 'leo2rev'], ['M1A1', 'tank_m1a1'], ['M1A2 SEP', 'm1a2sep'], ['M1A2', 'tank_m1'], ['AL-KHALID', 'alkhalid'], ['OPLOT', 'oplot'], ['T-84', 't84'], ['T-72B3', 't72b3'], ['ZTZ-99A2', 'ztz99a2'], ['ZTZ-99A', 'ztz99a'], ['CHALLENGER 2', 'chall2'], ['CHALLENGER 3', 'chall3'], ['ALTAY', 'altay'], ['MERKAVA MK.1', 'merkava1b'], ['MERKAVA MK.2', 'merkava2d'], ['T-80BVM', 't80bvm'], ['T-90A', 't90a'], ['LECLERC', 'leclerc']];
/** The troop carrier flies without missiles, so it comes before the armed Mi-35M. */
const HELO_MODELS: Array<[string, string]> = [['AH-64', 'ah64e'], ['TIGER', 'tiger'], ['SILENT HAWK', 'mhx'], ['SEAHAWK', 'seahawk'], ['OSPREY', 'v22'], ['Z-8', 'z8'], ['Z-10ME', 'z10me'], ['Z-10', 'z10'], ['MI-28NM', 'mi28nm'], ['MI-28N', 'mi28n'], ['TROOP CARRIER', 'mi35d'], ['MI-35', 'mi35'], ['MI-8MTV', 'mi8mtv'], ['MI-', 'mi8']];
const DRONE_MODELS: Array<[string, string]> = [['GERAN-5', 'geran5'], ['FLAMINGO', 'flamingo'], ['FPV', 'fpv'], ['HAROP', 'harop'], ['SHAHED-107', 'shahed107'], ['SHAHED', 'shahed136'], ['LUCAS', 'shahed136'], ['ASN-301', 'shahed136'], ['SUPERCAM', 'supercam'], ['MQ-1', 'mq1'], ['WING LOONG', 'wingloong'], ['MOHAJER', 'mohajer6'], ['SPOTTER', 'tb2'], ['OKHOTNIK', 'okhotnik'], ['KIZILELMA', 'kizilelma']];
/** Without a model here, a gun and missile turret is built on a wheeled carrier. */
const SHORAD_MODELS: Array<[string, string]> = [['GEPARD', 'gepard'], ['TOR', 'tor'], ['PANTSIR', 'pantsir'], ['HQ-17', 'hq17'], ['FK-2000', 'fk2000'], ['CROTALE', 'crotale']];
/** These have no guns. They send one radar-guided missile at a time. */
const MISSILE_ONLY_SHORAD = /TOR|HQ-17|CROTALE/;
/** Without a model here, rocket tubes are built on a truck. */
const ARTILLERY_MODELS: Array<[string, string]> = [['HIMARS ROCKET LAUNCHER (UKRAINE)', 'himars_ua'], ['HIMARS', 'himars'], ['PLZ-05', 'plz05'], ['M109', 'm109'], ['SH-15', 'sh15'], ['ZEMLEDELIYE', 'zemledeliye'], ['GRAD', 'grad']];
const BALLISTIC_MODELS: Array<[string, string]> = [['ATACMS', 'himars'], ['ISKANDER-E', 'iskander_cn'], ['ISKANDER', 'iskander'], ['SAPSAN', 'sapsan'], ['R-36M', 'satan_silo'], ['KHEIBAR', 'zolfaghar'], ['FATTAH', 'zolfaghar'], ['HWASONG', 'hwasong'], ['ZOLFAGHAR', 'zolfaghar'], ['FATAH', 'fatah'], ['NASR', 'fatah'], ['SHAHEEN-III', 'hwasong'], ['ABABEEL', 'hwasong']];
const IFV_MODELS: Array<[string, string]> = [['M2A3', 'm2a3'], ['M2 BRADLEY', 'm2'], ['BMP-3', 'bmp3'], ['BMP', 'bmp2'], ['ZBD', 'bmp2'], ['BTR-70', 'btr70'], ['BTR-3', 'btr3'], ['M1128', 'm1128'], ['M728', 'm728'], ['ZLT-11', 'zlt11'], ['GRIFFON', 'griffon']];
const TRUCK_MODELS: Array<[string, string]> = [['HUMVEE SUPPLY CAR (UKRAINE)', 'humvee_ua'], ['HUMVEE', 'humvee'], ['MAXXPRO', 'maxxpro'], ['KOZAK', 'kozak'], ['TITAN', 'titan'], ['ARMOURED', 'mrap']];
const modelIn = (table: Array<[string, string]>, label: string): string | undefined => table.find(([name]) => label.includes(name))?.[1];
/** Models that are never near the ground in one piece, so they need no painted shadow. */
const AIRBORNE_MODELS = /awacs|e3a|e767|kj2000|reaper|burke|carrier|tb2|ah64e|z10|mi28|mi35|mi8|shahed|supercam|mq1|wingloong|orion|geran|flamingo|fpv|a50|mhx|tiger|z8|mohajer|harop|seahawk|v22|okhotnik|kizilelma/;

const PROXIMITY_FUZE_M = 18;
const PLAYER_RCS_STEALTH = 88;

export class TacticalDirector {
  public readonly group = new THREE.Group();
  /** Who shares data with whom, and who is jamming whom. Drawn on the theatre map. */
  public links: Array<{ a: THREE.Vector3; b: THREE.Vector3; kind: 'own' | 'foe' | 'jam' }> = [];
  public showFullBattlespaceMap = false;
  public voiceRadioEnabled = false;

  public vectors: VectorEntity[] = [];
  public munitions: MunitionEntity[] = [];
  public commsFeed: RadioCommsMessage[] = [];

  public activeScenario: MissionScenario = MISSION_SCENARIOS[0];
  public side: BlocId = 'nato';
  public enemy: BlocId = 'russia';
  /** What the weather does to sensors. Set by the game; tests fly in fair weather. */
  public conditions = { heatRange: 1, opticalRange: 1, gunScatter: 1 };
  public missionWon = false;
  /** Back on the ground at home with every target dealt with. */
  public playerLanded = false;
  /** Seconds the result stays on screen. */
  public resultSec = 0;
  public objectiveTotal = 0;
  private guardedId: string | null = null;
  /** Phase of a mission with several. 0 is the opening one. */
  public goalStage = 0;
  public readonly war = new WarForces(this);
  public playerSpec: PlayableAircraftSpec = PLAYABLE_AIRCRAFT.f22;
  public customLoadout: CustomLoadoutSelection = { ...PLAYABLE_AIRCRAFT.f22.defaultWeapons };

  public masterMode: MasterMode = 'BVR';
  public selectedWeapon: WeaponType = 'AIM120';
  public lockedTargetId: string | null = null;
  public radarLockProgress = 0;

  // Electronic Warfare (EW / ECM / ECCM) State
  public ewMode: EwMode = 'STBY';
  public ewCapacitor = 100; // 0..100% thermal/power duty cycle
  public playerRadarJammedLevel = 0; // 0..1 degradation from hostile Krasukha-4 / airborne EW pods
  public activeJammerBearingsDeg: number[] = []; // World bearings from player to hostile jammers (for radar strobe spokes!)
  public burnThroughRangeM = 8200;

  // NCW Kill-Web Status Flags
  public friendlyAwacsOnline = true;
  public friendlyJtacOnline = true;
  public friendlyPatriotOnline = true;
  public hostileIadsLinked = false;
  public readonly network = new BattleNetwork(this);
  public hostileEwActive = false;
  public awacsAssignedTargetId: string | null = null;

  // Dynamic Loadout Counts
  public aim120Count = 6;
  public aim9xCount = 2;
  public agm88Count = 2;
  public agm65Count = 4;
  public vulcanAmmo = 480;
  public flareCount = 40;
  public chaffCount = 40;
  public kills = 0;
  public score = 0;
  public waveNumber = 1;

  /** Air-launched decoys that imitate the player's radar signature. */
  public decoyCount = 2;
  public readonly radar = new RadarSystem();
  public readonly space = new SpaceLayer();
  /** Unguided bomb impact point for the HUD, while a bomb is selected without a target. */
  public ccipPoint: THREE.Vector3 | null = null;
  /** Seconds for which hostile forces have a satellite fix on the player. */
  public playerExposedSec = 0;
  public playerDown = false;
  /** What brought the player down, for the message on screen. */
  public lossCause = '';
  public difficulty: DifficultyProfile = DIFFICULTIES.real;
  public sparesLeft = DIFFICULTIES.real.spares;
  public missionLost = false;
  private crashShown = false;
  private fires: Array<{ pos: THREE.Vector3; scale: number; age: number; next: number; burnSec: number }> = [];
  private radarHealth = 1;
  /** Harm from the player's own big warheads, dealt at the end of the step. */
  private blastOnPlayer = 0;

  public blastPlayer(harm: number): void {
    if (!this.playerDown) this.blastOnPlayer = Math.max(this.blastOnPlayer, harm);
  }

  /** Where the two sides live, or null for free flight and tests that put the enemy around the player. */
  public layout: BattleLayout | null = null;
  public readonly homePos = new THREE.Vector3();
  public readonly frontPos = new THREE.Vector3();
  private frontHeadingDeg = 0;
  /** The nearest enemy in the air, for the warning line on the HUD. */
  public threat: { unit: VectorEntity; distM: number; bearingDeg: number; etaSec: number | null } | null = null;
  private threatTimer = 0;
  public readonly structures = new Structures(this);
  /** Strikes from ships, launchers, bombers and silos. */
  public readonly strikes = new StrikeCommand(this);
  /** Seconds until the enemy fires, in missions with a countdown. Below zero the missile is on its way. */
  public countdownSec: number | null = null;
  public shotDownCount = 0;

  public onPlayerDestroyed?: () => void;
  public onMissionWon?: () => void;
  public onMissionFailed?: () => void;
  public onMissileLaunched?: () => void;
  public onFlareDeployed?: () => void;
  public onExplosion?: (distanceM: number) => void;

  private gunCooldown = 0;
  private missileCooldown = 0;
  private smokeAccum = 0;
  private awacsDirectiveTimer = 9.0;
  private awacsCommandCycleIdx = 0;
  private nextEntitySeq = 1;
  private nextMsgId = 1;

  public readonly effects = new EffectsSystem();
  private readonly craters: Craters;
  public readonly ejection: Ejection;
  public wrecks: Array<{ mesh: THREE.Object3D; age: number; naval: boolean; velocity?: THREE.Vector3; spin?: number }> = [];
  private hostileCounterspaceTimer = 70;
  private hostileCounterspaceIdx = 0;
  private ccipTimer = 0;
  private pendingJets = new Set<AircraftId>();
  private glbCache = new Map<AircraftId, THREE.Group>();
  private unitGlbCache = new Map<string, THREE.Group>();
  private readonly unitLoader = new GLTFLoader();
  private requestedUnits = new Set<string>();
  private interceptors: Interceptor[] = [];
  private unitTintMats = new Map<string, THREE.MeshStandardMaterial>();
  private static readonly UNIT_GLB_KEYS = [
    'awacs',
    'reaper',
    'sam_radar',
    'truck',
    'shorad',
    'tank_m1',
    'tank_t90',
  ];


  private readonly bulletGeo = new THREE.BoxGeometry(0.16, 0.16, 6.5);
  private readonly flareGeo = new THREE.SphereGeometry(0.45, 8, 8);

  private readonly bulletMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.9, 0.25) });
  private readonly aaaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.6, 0.55) });
  private readonly flareMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.35, 0.55) });
  /** Set by the game so sites are dug into the drawn landscape. Tests run without it. */
  public terrain: TerrainUniforms | null = null;

  constructor(scene: THREE.Scene) {

    this.group.add(this.effects.mesh);
    this.craters = new Craters(this.group);
    this.ejection = new Ejection(this.group);
    this.effects.onGroundBurst = (at, radius) => this.craters.add(at, radius * 0.42);
    this.space.onIsrPass = (sat) => this.handleIsrPass(sat.side === 'friendly', sat.name);

    scene.add(this.group);
    this.preloadUnitGlbs();
  }

  public applyAircraftLoadout(id: AircraftId, custom?: Partial<CustomLoadoutSelection>): void {
    this.playerSpec = PLAYABLE_AIRCRAFT[id];
    const compat = this.playerSpec.compatibleWeapons;
    const def = this.playerSpec.defaultWeapons;

    const pickValid = (val: MunitionCode | undefined, list: MunitionCode[], fallback: MunitionCode): MunitionCode =>
      val && list.includes(val) ? val : list.includes(fallback) ? fallback : list[0];

    this.customLoadout = {
      slot1: pickValid(custom?.slot1, compat.slot1, def.slot1),
      slot2: pickValid(custom?.slot2, compat.slot2, def.slot2),
      slot3: pickValid(custom?.slot3, compat.slot3, def.slot3),
      slot4: pickValid(custom?.slot4, compat.slot4, def.slot4),
    };

    this.rearmPlayer();
    if (this.aim120Count === 0 && this.selectedWeapon === 'AIM120') {
      this.setMasterModeSlot(3);
    }
  }

  public setWeaponForSlot(slot: 1 | 2 | 3 | 4, code: MunitionCode): void {
    const key = `slot${slot}` as keyof CustomLoadoutSelection;
    if (this.playerSpec.compatibleWeapons[key].includes(code)) {
      this.customLoadout[key] = code;
      this.rearmPlayer();
    }
  }

  public getActiveSlotMunitionSpec(slot?: 1 | 2 | 3 | 4): MunitionSpec {
    const s =
      slot ??
      (this.selectedWeapon === 'AIM120'
        ? 1
        : this.selectedWeapon === 'AIM9X'
          ? 2
          : this.selectedWeapon === 'AGM65'
            ? 3
            : 4);
    const code =
      s === 1
        ? this.customLoadout.slot1
        : s === 2
          ? this.customLoadout.slot2
          : s === 3
            ? this.customLoadout.slot3
            : this.customLoadout.slot4;
    return MUNITION_REGISTRY[code];
  }

  public cycleEwMode(): EwMode {
    this.ewMode =
      this.ewMode === 'STBY' ? 'ECM_JAM' : this.ewMode === 'ECM_JAM' ? 'ECCM_BURN' : 'STBY';
    const msg =
      this.ewMode === 'ECM_JAM'
        ? `<< ${this.playerSpec.ewSuiteName}: ACTIVE DRFM ECM JAMMING ON — Suppressing enemy missile batteries and fighter radar locks! >>`
        : this.ewMode === 'ECCM_BURN'
          ? `<< ${this.playerSpec.radarName}: FREQUENCY-AGILE ECCM BURN-THROUGH & HOME-ON-JAM [HOJ] ENGAGED! >>`
          : `<< ${this.playerSpec.ewSuiteName}: LPI PASSIVE ESM STANDBY — Low-observable signature & capacitor recharge. >>`;
    this.pushRadio('EW SUITE', msg, this.ewMode === 'STBY' ? 'info' : 'warn');
    return this.ewMode;
  }

  public toggleFullBattlespaceMap(): boolean {
    this.showFullBattlespaceMap = !this.showFullBattlespaceMap;
    return this.showFullBattlespaceMap;
  }

  /** Keeps trees off the ground units nearest to the player: wide around sites, a gap in the woods for vehicles. */
  private clearTrees(player: THREE.Vector3): void {
    if (!this.terrain) return;
    // While a strike is on screen, the woods matter where its camera is.
    const eye = this.strikes.eye ?? player;
    const near = this.vectors
      .filter((v) => v.isGround && v.mesh)
      .map((v) => ({ at: v.position, r: v.hitRadiusM ? v.hitRadiusM + 90 : v.speedMps > 0 ? 24 : 44 }))
      .concat(this.strikes.padSpots.map((at) => ({ at, r: 115 })))
      .sort((p, q) => p.at.distanceToSquared(eye) - q.at.distanceToSquared(eye));
    this.terrain.uClear.value.forEach((c, i) => {
      const n = near[i];
      if (n) c.set(n.at.x, n.at.z, n.r);
      else c.set(0, 0, 0);
    });
  }

  public newId(prefix: string): string {
    return `${prefix}_${this.nextEntitySeq++}`;
  }

  private canEngage(weapon: WeaponType, v: VectorEntity): boolean {
    if (v.submerged) return false; // Only torpedoes reach below the surface.
    const surface = v.isGround || Boolean(v.isNaval);
    if (weapon === 'AIM120' || weapon === 'AIM9X') return !surface;
    return weapon === 'AGM65' ? surface : true;
  }

  public setMasterModeSlot(slot: 1 | 2 | 3 | 4): void {
    if (slot === 1) {
      this.masterMode = 'BVR';
      this.selectedWeapon = this.aim120Count > 0 ? 'AIM120' : 'AIM9X';
      this.radar.mode = 'TWS';
    } else if (slot === 2) {
      this.masterMode = 'WVR';
      this.selectedWeapon = 'AIM9X';
      this.radar.mode = 'ACM';
    } else if (slot === 3) {
      this.masterMode = 'STRIKE';
      this.selectedWeapon = 'AGM65';
      const antiShip = getMunitionBehavior(this.customLoadout.slot3).antiShip;
      const known = this.vectors.filter(
        (v) =>
          v.alive &&
          v.faction === 'hostile' &&
          (v.isGround || v.isNaval) &&
          (this.radar.getTrack(v.id) !== null || v.laserDesignated || v.datalinkVisible)
      );
      const target = (antiShip ? known.find((v) => v.isNaval) : undefined) ?? known[0];
      this.radar.mode = target?.isNaval || (antiShip && !target) ? 'SEA' : 'GMTI';
      if (target) {
        this.lockedTargetId = target.id;
        this.radarLockProgress = 0.7;
      }
    } else {
      this.masterMode = 'SEAD';
      this.selectedWeapon = 'AGM88';
      this.radar.mode = 'TWS';
      // Passive receivers hear any emitter, so no radar track is needed.
      const emitter = this.vectors
        .filter((v) => v.alive && v.faction === 'hostile' && (v.radarEmitting || v.ewJammingActive))
        .sort((a, b) => Number(a.kind === 'fighter') - Number(b.kind === 'fighter'))[0];
      if (emitter) {
        this.lockedTargetId = emitter.id;
        this.radarLockProgress = 1.0;
      }
    }
    const held = this.getLockedTarget();
    if (held && !this.canEngage(this.selectedWeapon, held)) {
      this.lockedTargetId = null;
      this.radarLockProgress = 0;
    }
  }

  private preloadUnitGlbs(): void {
    if (typeof window === 'undefined') return;
    for (const key of TacticalDirector.UNIT_GLB_KEYS) this.requestUnitGlb(key);
  }

  /** Air defence batteries are fetched when one first appears in a mission. */
  private requestUnitGlb(key: string): void {
    if (typeof window === 'undefined' || this.requestedUnits.has(key)) return;
    this.requestedUnits.add(key);
    this.unitLoader.load(
        `/models/units/${key}.glb`,
        (gltf) => {
          gltf.scene.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              const mesh = o as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              const std = mesh.material as THREE.MeshStandardMaterial;
              if (std && std.isMeshStandardMaterial) std.envMapIntensity = 1.6;
            }
          });
          this.unitGlbCache.set(key, gltf.scene);
        },
        undefined,
        () => this.requestedUnits.delete(key)
      );
  }

  /** Jets are fetched when one first appears in a mission, not all at startup. */
  private requestJetGlb(id: AircraftId): void {
    if (typeof window === 'undefined' || this.glbCache.has(id) || this.pendingJets.has(id)) return;
    this.pendingJets.add(id);
    const spec = PLAYABLE_AIRCRAFT[id];
    new GLTFLoader().load(
        spec.glbUrl,
        (gltf) => {
          const wrap = new THREE.Group();
          const m = gltf.scene;
          m.scale.setScalar(spec.scale);
          addAirframeDetail(m);
          m.rotation.y = Math.PI / 2;
          m.position.set(0, spec.yOffset, spec.zOffset);
          m.traverse((o) => {
            const nm = (o.name || '').toLowerCase();
            if (nm.includes('landingon')) o.visible = false;
            if ((o as THREE.Mesh).isMesh) {
              const mesh = o as THREE.Mesh;
              const fullNm = `${nm} ${(mesh.parent?.name || '').toLowerCase()}`;
              const std = mesh.material as THREE.MeshStandardMaterial;
              if (fullNm.includes('canopy')) {
                mesh.material = new THREE.MeshPhysicalMaterial({
                  color: 0x9ec5e8,
                  metalness: 0.2,
                  roughness: 0.06,
                  transparent: true,
                  opacity: 0.32,
                  envMapIntensity: 2.2,
                  depthWrite: false,
                });
              } else if (std && std.isMeshStandardMaterial) {
                std.envMapIntensity = 2.0;
                if (!/^(skin|glass)_/.test(std.name || '')) std.side = THREE.FrontSide;
              }
            }
          });
          wrap.add(m);
          this.glbCache.set(id, wrap);
        },
        undefined,
        () => this.pendingJets.delete(id)
      );
  }

  /** A jet that is only looked at, such as a bomber on its way to a strike. */
  public jetMesh(id: AircraftId): THREE.Group {
    return this.createVectorMesh('friendly', 'fighter', '', id);
  }

  public clearAllEntities(): void {
    for (const v of this.vectors) {
      if (v.mesh) this.group.remove(v.mesh);
    }
    for (const m of this.munitions) {
      if (m.mesh) this.group.remove(m.mesh);
    }
    for (const i of this.interceptors) this.group.remove(i.mesh);
    this.interceptors = [];
    for (const w of this.wrecks) this.group.remove(w.mesh);
    this.wrecks = [];
    this.vectors = [];
    this.munitions = [];
    this.radar.reset();
    this.space.reset();
    this.war.reset();
    this.structures.reset();
    this.network.reset();
    this.strikes.reset();
    this.effects.clear();
    this.craters.clear();
    this.ejection.clear();
    this.ccipPoint = null;
    this.threat = null;
    this.playerExposedSec = 0;
    this.playerDown = false;
    this.lockedTargetId = null;
    this.awacsAssignedTargetId = null;
    this.radarLockProgress = 0;
  }

  public setDifficulty(id: DifficultyId): void {
    this.difficulty = DIFFICULTIES[id];
    this.sparesLeft = this.difficulty.spares;
  }

  /** Rearming and repairs in flight follow the difficulty level's rules. */
  public requestRearm(player: FlightState): boolean {
    if (this.playerDown) return false;
    const rule = this.difficulty.rearm;
    if (rule !== 'anywhere' && this.activeScenario.id !== 'free_mach_run') {
      if (rule === 'home') {
        const away = Math.hypot(player.position.x - this.homePos.x, player.position.z - this.homePos.z);
        if (away > 7000) {
          const brg = ((Math.atan2(this.homePos.x - player.position.x, player.position.z - this.homePos.z) * 180) / Math.PI + 360) % 360;
          this.pushRadio('AWACS SKY EYE', `<< Rearm at the start point: heading ${Math.round(brg).toString().padStart(3, '0')}, ${(away / 1000).toFixed(0)} km. >>`, 'warn');
          return false;
        }
      }
      const close = this.vectors.some(
        (v) => v.alive && v.faction === 'hostile' && v.kind === 'fighter' && v.position.distanceTo(player.position) < 10000
      );
      if (close || this.getIncomingMissilesOnPlayer().length > 0) {
        this.pushRadio('AWACS SKY EYE', '<< Cannot rearm under attack. Get clear of the enemy first. >>', 'warn');
        return false;
      }
    }
    this.refit(player);
    this.pushRadio('AWACS SKY EYE', '<< Rearmed, refuelled and repaired. >>', 'info');
    return true;
  }

  private refit(player: FlightState): void {
    this.rearmPlayer();
    player.hp = player.maxHp;
    player.fuelKg = 8200;
    player.damage = newAirframe();
  }

  /** The ground crew's work once the jet has landed and stopped. Allowed on every difficulty. */
  public serviceAtBase(player: FlightState): void {
    this.refit(player);
    this.pushRadio('GROUND CREW', '<< Welcome back. Rearmed, refuelled and repaired. >>', 'info');
    if (this.objectivesLeft === 0) this.playerLanded = true;
  }

  public rearmPlayer(): void {
    for (const v of this.vectors) if (v.alive && v.faction === 'friendly' && v.kind === 'fighter' && !v.role) v.roundsLeft = 2;
    const ld = this.playerSpec.loadout;
    this.aim120Count = ld.aim120;
    this.aim9xCount = ld.aim9x;
    this.agm88Count = ld.agm88;
    this.agm65Count = ld.agm65;
    this.vulcanAmmo = this.playerSpec.gunAmmo;
    this.flareCount = ld.flares;
    this.chaffCount = ld.flares;
    this.decoyCount = 2;
    this.ewCapacitor = 100;
    this.war.rearm();
  }

  public hasLineOfSight(
    a: THREE.Vector3,
    b: THREE.Vector3,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): boolean {
    const steps = 18;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      const terr = Math.max(waterLevelM, sampleTerrain(x, z));
      if (y < terr - 12) return false;
    }
    return true;
  }

  public startScenario(
    scenarioId: string,
    playerPos: THREE.Vector3,
    playerHeadingDeg: number,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number,
    layout: BattleLayout | null = null
  ): void {
    this.activeScenario = MISSION_SCENARIOS.find((s) => s.id === scenarioId) ?? MISSION_SCENARIOS[0];
    this.clearAllEntities();
    this.rearmPlayer();
    // Friendly units stand around home. The enemy's are measured from the front, most of the way to their own base.
    this.layout = scenarioId === 'free_mach_run' ? null : layout;
    this.homePos.copy(playerPos);
    this.frontPos.copy(playerPos);
    this.frontHeadingDeg = playerHeadingDeg;
    if (this.layout) {
      const l = this.layout;
      this.homePos.set(l.home.x, playerPos.y, l.home.z);
      this.frontPos.copy(this.towardsEnemy((this.activeScenario.frontKm ?? l.frontM / 1000) * 1000));
      this.frontHeadingDeg = l.axisDeg;
    }
    this.goalStage = 0;
    this.sparesLeft = this.difficulty.spares;
    this.missionLost = false;
    this.fires = [];
    this.lossCause = '';
    this.playerDown = false;
    this.crashShown = false;
    this.waveNumber = 1;
    this.kills = 0;
    this.score = 0;
    this.missionWon = false;
    this.playerLanded = false;
    this.resultSec = 0;
    this.objectiveTotal = 0;
    this.guardedId = null;
    if (this.enemy === this.side) this.enemy = rivalOf(this.side);
    const own = BLOCS[this.side];
    const home = this.homePos;
    const front = this.frontPos;
    const axis = THREE.MathUtils.degToRad(this.frontHeadingDeg);
    /** A point measured along the line to the enemy. */
    const from = (o: THREE.Vector3, ahead: number, right: number, y = 0) =>
      new THREE.Vector3(o.x + Math.sin(axis) * ahead + Math.cos(axis) * right, y, o.z - Math.cos(axis) * ahead + Math.sin(axis) * right);

    // 1. Friendly Link-16 AWACS "SKY EYE"
    this.spawnVector({
      callsign: 'SKY EYE',
      typeLabel: own.awacsLabel,
      rwrCode: 'AW',
      faction: 'friendly',
      kind: 'awacs',
      ncwNodeRole: 'awacs',
      position: from(home, this.layout ? 1500 : -6500, -9500, Math.max(4400, playerPos.y + 1800)),
      headingDeg: 90,
      speedMps: 185,
      orbitRadiusM: 6800,
    });

    // 2. Friendly MQ-9 Reaper JTAC Laser-Designation ISR UAV
    this.spawnVector({
      callsign: 'REAPER 4-1',
      typeLabel: own.uavLabel,
      rwrCode: 'JT',
      faction: 'friendly',
      kind: 'uav',
      ncwNodeRole: 'jtac',
      position: from(front, 5600, 1600, Math.max(2500, playerPos.y + 200)),
      headingDeg: 0,
      speedMps: 118,
      orbitRadiusM: 3200,
    });

    // 3. Friendly forward air-defence battery, missile shields and armour
    const samAt = from(home, -2200, -1800);
    const friendlySamSpot = this.findDryGroundSpot(
      samAt.x,
      samAt.z,
      true,
      sampleTerrain,
      waterLevelM
    );
    const battery = this.spawnVector({
      callsign: 'GUARDIAN',
      typeLabel: own.longSamLabel,
      rwrCode: 'PT',
      faction: 'friendly',
      kind: 'sam',
      ncwNodeRole: 'friendly_sam',
      adsBaseRangeM: 18500,
      position: friendlySamSpot.add(new THREE.Vector3(0, 4, 0)),
      headingDeg: playerHeadingDeg,
      speedMps: 0,
    });

    const sites: Array<{ callsign: string; typeLabel: string; rwrCode: string; shield: keyof typeof MISSILE_SHIELDS; ahead: number; right: number }> = [
      { callsign: 'SHIELD', typeLabel: own.lowShieldLabel, rwrCode: 'PD', shield: 'low', ahead: 2600, right: 1000 },
      { callsign: 'SENTINEL', typeLabel: own.highShieldLabel, rwrCode: 'HA', shield: 'high', ahead: -1200, right: 1900 },
      ...(own.outerShieldLabel ? [{ callsign: 'BASTION', typeLabel: own.outerShieldLabel, rwrCode: 'HA', shield: 'high' as const, ahead: 600, right: -2100 }] : []),
    ];
    for (const site of sites) {
      const at = from(home, site.ahead, site.right);
      const spot = this.findDryGroundSpot(
        at.x,
        at.z,
        true,
        sampleTerrain,
        waterLevelM
      );
      this.spawnVector({
        callsign: site.callsign,
        typeLabel: site.typeLabel,
        rwrCode: site.rwrCode,
        faction: 'friendly',
        kind: 'sam',
        missileShield: site.shield,
        adsBaseRangeM: MISSILE_SHIELDS[site.shield].reachM,
        position: spot.add(new THREE.Vector3(0, 4, 0)),
        headingDeg: playerHeadingDeg,
        speedMps: 0,
      });
    }

    // The missile force waits behind the base. Its missiles fly when a strike is ordered.
    own.missileForce.forEach((typeLabel, i) => {
      const at = from(home, -1900 - (i % 2) * 260, -500 + i * 420);
      const spot = this.findDryGroundSpot(at.x, at.z, true, sampleTerrain, waterLevelM);
      this.spawnVector({ callsign: `ROCKET FORCE ${i + 1}`, typeLabel, rwrCode: 'BM', faction: 'friendly', kind: 'ballistic', position: spot.add(new THREE.Vector3(0, 2.5, 0)), headingDeg: playerHeadingDeg, speedMps: 0 });
    });

    const armorAt = from(front, 3900, -750);
    const friendlyArmorPos = this.findDryGroundSpot(
      armorAt.x,
      armorAt.z,
      false,
      sampleTerrain,
      waterLevelM
    );
    this.spawnVector({
      callsign: 'HAMMER 2-1',
      typeLabel: own.tanks[0],
      rwrCode: 'FR',
      faction: 'friendly',
      kind: 'tank',
      ncwNodeRole: 'surface_force',
      position: friendlyArmorPos.add(new THREE.Vector3(0, 2.5, 0)),
      headingDeg: playerHeadingDeg,
      speedMps: 9,
    });

    // 4. Friendly CAP Wingman Flight ("VIPER 1-2" flying player's coalition aircraft!)
    if ((this.activeScenario.friendlyCapCount ?? 0) > 0 && this.activeScenario.id !== 'free_mach_run') {
      this.spawnVector({
        callsign: `${this.playerSpec.shortName} 1-2`,
        typeLabel: `${this.playerSpec.shortName} WINGMAN`,
        rwrCode: 'WG',
        faction: 'friendly',
        kind: 'fighter',
        aircraftGlbKey: this.playerSpec.id,
        position: new THREE.Vector3(playerPos.x + 420, playerPos.y + 80, playerPos.z + 360),
        headingDeg: playerHeadingDeg,
        speedMps: 248,
        orbitRadiusM: 4500,
      });
    }

    if (this.layout ?? layout) this.structures.spawn((this.layout ?? layout)!);

    // 5. Spawn OpFor Wave (Air + IADS C2 + Krasukha-4 EW Jammer + Multi-Tier ADS + Armor)
    this.spawnMissionWave(
      this.activeScenario.initialHostileFighters,
      this.activeScenario.initialDrones,
      this.activeScenario.initialSamSites ?? 0,
      this.activeScenario.initialGroundArmor ?? 0,
      this.activeScenario.hasIadsC2,
      Boolean(this.activeScenario.hasEwJammer),
      front,
      this.frontHeadingDeg,
      sampleTerrain,
      waterLevelM
    );
    this.spawnSurfaceGroup(front, this.frontHeadingDeg, sampleTerrain, waterLevelM);
    if (this.activeScenario.forces) this.war.spawn(this.activeScenario.forces, front, this.frontHeadingDeg, sampleTerrain, waterLevelM, playerPos);
    this.spawnSpecials(front, this.frontHeadingDeg);

    if (this.goalTargets.includes('satellite')) this.objectiveTotal++;
    this.countdownSec = this.activeScenario.countdown?.sec ?? null;
    this.strikes.supply();
    const goal = this.activeScenario.goal;
    if (goal?.protect === 'friendly_sam') this.guardedId = battery.id;
    if (goal?.protect === 'friendly_ship') this.guardedId = this.vectors.find((v) => v.faction === 'friendly' && v.isNaval)?.id ?? null;
    this.assignAwacsPriorityTarget(playerPos, true);
    if (goal) this.pushRadio('COMMAND', `<< Your mission: ${this.goalText}. >>`, 'info');
    this.updateThreat(playerPos, new THREE.Vector3());
    this.warnOfRaid();
  }

  /** A point on the line from home to the enemy base. */
  private towardsEnemy(ahead: number, right = 0): THREE.Vector3 {
    const a = THREE.MathUtils.degToRad(this.layout?.axisDeg ?? this.frontHeadingDeg);
    return new THREE.Vector3(this.homePos.x + Math.sin(a) * ahead + Math.cos(a) * right, this.homePos.y, this.homePos.z - Math.cos(a) * ahead + Math.sin(a) * right);
  }

  /** The nearest enemy that flies or could reach the player soon, and how long until the two meet. */
  private updateThreat(at: THREE.Vector3, velocity: THREE.Vector3): void {
    this.threat = null;
    for (const v of this.vectors) {
      if (!v.alive || v.faction !== 'hostile' || v.isGround || v.isNaval || v.kind === 'decoy' || v.kind === 'awacs' || v.kind === 'uav') continue;
      const to = v.position.clone().sub(at);
      const distM = to.length();
      if (this.threat && distM >= this.threat.distM) continue;
      const closing = velocity.clone().sub(v.velocity).dot(to.normalize());
      this.threat = { unit: v, distM, bearingDeg: ((Math.atan2(to.x, -to.z) * 180) / Math.PI + 360) % 360, etaSec: closing > 40 ? distM / closing : null };
    }
  }

  /** Early warning: who has taken off, from where, and how long there is to meet them. */
  private warnOfRaid(): void {
    const t = this.threat;
    if (!this.layout || !t || t.distM < 20000) return;
    const n = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.kind === 'fighter').length;
    const what = t.unit.raidTargetId ? 'Attack drones are on the way' : n > 1 ? `${n} fighters have taken off from ${this.layout.enemyName}` : `A fighter has taken off from ${this.layout.enemyName}`;
    this.pushRadio('EARLY WARNING', `<< ${what}. Bearing ${String(Math.round(t.bearingDeg) % 360).padStart(3, '0')}, ${Math.round(t.distM / 1000)} km. You have time to climb and meet them. >>`, 'warn', 'GROUND RADAR');
  }

  public get objectivesLeft(): number {
    return this.vectors.filter((v) => v.objective && v.alive).length + (this.goalTargets.includes('satellite') && this.enemyEyeUp ? 1 : 0);
  }

  /** The enemy's spy satellite has not been destroyed, nor its ground station. */
  private get enemyEyeUp(): boolean {
    return this.space.satellites.some((s) => s.side === 'hostile' && Number.isFinite(s.deniedSec));
  }

  /** Targets of the current phase. */
  private get goalTargets(): GoalTarget[] {
    const goal = this.activeScenario.goal;
    return (this.goalStage > 0 ? goal?.stages?.[this.goalStage - 1].targets : goal?.targets) ?? [];
  }

  /** The current task in words, with its phase when there are several. */
  public get goalText(): string {
    const goal = this.activeScenario.goal;
    if (!goal) return '';
    const text = this.goalStage > 0 ? goal.stages![this.goalStage - 1].text : goal.text;
    return goal.stages ? `Phase ${this.goalStage + 1} of ${goal.stages.length + 1}: ${text}` : text;
  }

  private static goalKindOf(v: Pick<VectorEntity, 'kind' | 'raidTargetId' | 'shipClass' | 'role' | 'structure'>): GoalTarget {
    if (v.structure) return v.structure;
    if (v.raidTargetId) return 'raider';
    if (v.role === 'recon') return 'recon';
    const c = v.shipClass;
    return c === 'submarine' || c === 'missile_boat' || c === 'sea_drone' || c === 'uuv' ? c : v.kind;
  }

  private startStage(stage: MissionStage, player: FlightState, sampleTerrain: (x: number, z: number) => number, waterLevelM: number): void {
    this.goalStage++;
    this.objectiveTotal = 0;
    this.waveNumber++;
    // Survivors of the last phase count when this one is about them too.
    for (const v of this.vectors) {
      v.objective = v.alive && v.faction === 'hostile' && stage.targets.includes(TacticalDirector.goalKindOf(v));
      if (v.objective) this.objectiveTotal++;
    }
    // Without a real layout aircraft arrive where the player is; everything else belongs at the front.
    const air = this.airWaveFrom(player);
    this.spawnMissionWave(stage.initialHostileFighters ?? 0, stage.initialDrones ?? 0, 0, 0, false, false, air.at, air.headingDeg, sampleTerrain, waterLevelM);
    this.spawnMissionWave(0, 0, stage.initialSamSites ?? 0, stage.initialGroundArmor ?? 0, Boolean(stage.hasIadsC2), Boolean(stage.hasEwJammer), this.frontPos, this.frontHeadingDeg, sampleTerrain, waterLevelM);
    this.spawnSurfaceGroup(this.frontPos, this.frontHeadingDeg, sampleTerrain, waterLevelM, stage);
    if (stage.forces) this.war.spawn(stage.forces, this.frontPos, this.frontHeadingDeg, sampleTerrain, waterLevelM, player.position);
    this.spawnSpecials(this.frontPos, this.frontHeadingDeg, stage);
    // A building of this phase may have fallen already.
    if (this.objectiveTotal === 0 && stage.targets.some((t) => this.structures.isLost(t as StructureType))) this.objectiveTotal = 1;
    if (stage.targets.includes('satellite')) this.objectiveTotal++;
    this.score += 1500;
    this.pushRadio('COMMAND', `<< Good work. ${this.goalText}. Rearm with [R] when you are clear. >>`, 'kill');
    this.assignAwacsPriorityTarget(player.position, true);
  }

  private airWaveFrom(player: FlightState): { at: THREE.Vector3; headingDeg: number } {
    return this.layout ? { at: this.frontPos, headingDeg: this.frontHeadingDeg } : { at: player.position, headingDeg: player.headingDeg };
  }

  /** An enemy missile that has to be stopped before it leaves the ground. */
  private runCountdown(dt: number): void {
    const plan = this.activeScenario.countdown;
    if (!plan || this.countdownSec === null) return;
    if (this.countdownSec > 0 && this.structures.isLost(plan.stop)) {
      this.countdownSec = null;
      this.pushRadio('COMMAND', '<< The countdown has stopped. That missile will never fly. >>', 'kill');
      return;
    }
    const was = this.countdownSec;
    this.countdownSec -= dt;
    for (const mark of [180, 120, 60, 30, 10]) {
      if (was > mark && this.countdownSec <= mark) this.pushRadio('SPACE COMMAND', `<< ${plan.text} in ${mark} seconds. Stop it! >>`, 'alert', 'ORBITAL');
    }
    if (was > 0 && this.countdownSec <= 0) {
      const silo = this.vectors.find((v) => v.structure === plan.stop);
      if (silo) this.strikes.hostileLaunch(silo.position, this.homePos);
      this.pushRadio('SPACE COMMAND', '<< Launch! Launch! They have fired. We could not stop it. >>', 'alert', 'ORBITAL');
    }
    if (this.countdownSec < -16) {
      this.countdownSec = null;
      this.missionLost = true;
      this.lossCause = 'THE ENEMY MISSILE WAS LAUNCHED';
      this.onMissionFailed?.();
    }
  }

  private judgeMission(dt: number, player: FlightState, sampleTerrain: (x: number, z: number) => number, waterLevelM: number): void {
    this.resultSec = Math.max(0, this.resultSec - dt);
    const goal = this.activeScenario.goal;
    if (!goal || this.missionWon || this.missionLost || this.playerDown) return;
    this.runCountdown(dt);
    // The runaway missile decides the mission, whatever else falls now.
    if (this.missionLost || (this.countdownSec ?? 0) < 0) return;
    if (this.guardedId && !this.vectors.some((v) => v.id === this.guardedId && v.alive)) {
      this.missionLost = true;
      this.lossCause = 'THE UNIT YOU WERE DEFENDING IS GONE';
      this.pushRadio('COMMAND', `<< We lost the ${goal.protect === 'friendly_ship' ? 'ship' : 'battery'}. Mission failed. >>`, 'alert');
      this.onMissionFailed?.();
    } else if (this.objectiveTotal > 0 && this.objectivesLeft === 0 && goal.stages && this.goalStage < goal.stages.length) {
      this.startStage(goal.stages[this.goalStage], player, sampleTerrain, waterLevelM);
    } else if ((this.objectiveTotal > 0 || goal.land) && this.objectivesLeft === 0 && (!goal.land || this.playerLanded)) {
      this.missionWon = true;
      this.resultSec = 12;
      this.score += 3000;
      this.sparesLeft = Infinity;
      this.pushRadio('COMMAND', '<< Mission complete! Well flown. Pick the next one in the hangar [M]. >>', 'kill');
      this.onMissionWon?.();
    }
  }

  public spawnVector(opts: {
    callsign: string;
    typeLabel: string;
    rwrCode?: string;
    faction: VectorFaction;
    kind: VectorKind;
    ncwNodeRole?: VectorEntity['ncwNodeRole'];
    aircraftGlbKey?: AircraftId;
    adsBaseRangeM?: number;
    missileShield?: VectorEntity['missileShield'];
    ewJammingActive?: boolean;
    ewJamRadiusM?: number;
    position: THREE.Vector3;
    headingDeg: number;
    speedMps: number;
    orbitRadiusM?: number;
    shipClass?: ShipClass;
    shipModel?: ShipModelId;
    raidTargetId?: string;
    role?: VectorEntity['role'];
    depthM?: number;
    structure?: VectorEntity['structure'];
    mesh?: THREE.Group;
  }): VectorEntity {
    const id = `vec_${this.nextEntitySeq++}`;
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      THREE.MathUtils.degToRad(-opts.headingDeg)
    );
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const vel = fwd.multiplyScalar(opts.speedMps);

    const isGround = ['c2_radar', 'ew_jammer', 'sam', 'shorad', 'tank', 'bunker', 'artillery', 'ballistic', 'manpad', 'aaa', 'truck', 'ifv', 'structure'].includes(opts.kind);
    const shipHp: Partial<Record<ShipClass, number>> = { carrier: 1300, frigate: 420, submarine: opts.depthM === undefined ? 360 : 240, missile_boat: 160, sea_drone: 14, uuv: 40 };
    const hpMap: Record<VectorKind, number> = {
      fighter: opts.role === 'loyal' ? 50 : 105,
      drone: opts.raidTargetId ? 24 : 60,
      awacs: 280,
      uav: 90,
      helo: opts.role === 'transport' ? 95 : 85,
      carrier: 800,
      c2_radar: 145,
      ew_jammer: 120,
      sam: 125,
      shorad: 95,
      tank: 135,
      bunker: 230,
      ship: shipHp[opts.shipClass ?? 'destroyer'] ?? 720,
      decoy: 12,
      artillery: 80,
      ballistic: 90,
      manpad: 18,
      aaa: 60,
      truck: 34,
      ifv: 80,
      structure: opts.structure ? STRUCTURES[opts.structure].hp : 200,
    };
    const isNaval = opts.kind === 'ship';

    const mesh = opts.mesh ? opts.mesh : isNaval
      ? createShipModel(opts.shipClass ?? 'destroyer', opts.shipModel)
      : opts.kind === 'decoy'
        ? createMissileModel('strake')
        : opts.role === 'loyal'
          ? createLoyalWingman(opts.typeLabel)
          : opts.kind === 'manpad'
            ? createMissileTeam(opts.typeLabel)
            : this.createVectorMesh(opts.faction, opts.kind, opts.typeLabel, opts.aircraftGlbKey, opts.role);
    // Drones without a model of their own borrow a jet's.
    if (opts.raidTargetId && !modelIn(DRONE_MODELS, opts.typeLabel)) mesh.scale.setScalar(0.3);
    mesh.position.copy(opts.position);
    mesh.quaternion.copy(q);
    this.group.add(mesh);

    const entity: VectorEntity = {
      id,
      callsign: opts.callsign,
      typeLabel: opts.typeLabel,
      rwrCode:
        opts.rwrCode ??
        (opts.kind === 'ew_jammer'
          ? 'EW'
          : opts.kind === 'c2_radar'
            ? 'C2'
            : opts.kind === 'sam'
              ? 'S4'
              : opts.kind === 'shorad'
                ? 'SH'
                : '29'),
      faction: opts.faction,
      kind: opts.kind,
      isGround,
      isNaval,
      roundsLeft:
        opts.missileShield ? MISSILE_SHIELDS[opts.missileShield].rounds : opts.shipClass === 'missile_boat' ? 4 : opts.depthM !== undefined ? 6 : opts.kind === 'ship' ? 24 : opts.kind === 'sam' ? 8 : opts.kind === 'shorad' ? 60 : opts.role === 'loyal' || (opts.kind === 'fighter' && opts.faction === 'friendly') ? 2 : opts.kind === 'fighter' || opts.kind === 'manpad' ? 4 : opts.kind === 'ballistic' || (opts.kind === 'helo' && opts.role !== 'transport') ? 2 : undefined,
      shipClass: opts.shipClass,
      depthM: opts.depthM,
      submerged: (opts.depthM ?? 0) > 9,
      role: opts.role,
      courseRad: THREE.MathUtils.degToRad(opts.headingDeg),
      flaresLeft: opts.role === 'loyal' ? 4 : opts.kind === 'fighter' ? 14 : opts.kind === 'helo' ? 6 : 0,
      radarSilentSec: 0,
      pointDefenceCooldown: 0,
      crankSec: 0,
      ncwNodeRole: opts.ncwNodeRole,
      aircraftGlbKey: opts.aircraftGlbKey,
      adsBaseRangeM: opts.adsBaseRangeM ?? (opts.kind === 'ship' ? 15500 : opts.kind === 'sam' ? 19500 : opts.kind === 'shorad' ? 4600 : 0),
      missileShield: opts.missileShield,
      ewJammingActive: opts.ewJammingActive ?? opts.kind === 'ew_jammer',
      ewJamRadiusM: opts.ewJamRadiusM ?? (opts.kind === 'ew_jammer' ? 20500 : opts.ewJammingActive ? 11500 : 0),
      jammedByPlayer: false,
      awacsPriorityTarget: false,
      position: opts.position.clone(),
      velocity: vel,
      quaternion: q,
      angularVelocity: new THREE.Vector3(),
      speedMps: opts.speedMps,
      throttle: 0.78,
      afterburner: 0,
      hp: hpMap[opts.kind],
      maxHp: hpMap[opts.kind],
      rcs: isNaval
        ? opts.shipClass === 'missile_boat' ? 60 : opts.shipClass === 'sea_drone' ? 1.5 : 900
        : isGround
          ? opts.kind === 'manpad' ? 0.004 : opts.kind === 'structure' ? 400 : 8.0
          : opts.kind === 'fighter'
            ? (opts.aircraftGlbKey && FIGHTER_RCS[opts.aircraftGlbKey]) || 2.2
            : opts.kind === 'awacs'
              ? 40
              : opts.kind === 'helo' ? 9 : opts.role === 'recon' ? 0.8 : 0.4,
      irSignature: opts.kind === 'fighter' ? 1.2 : 0.7,
      radarEmitting: ['fighter', 'sam', 'c2_radar', 'ew_jammer', 'shorad', 'awacs', 'ship'].includes(opts.kind) && opts.role !== 'loyal' && opts.shipClass !== 'sea_drone' && opts.depthM === undefined,
      terrainMaskedFromPlayer: false,
      datalinkVisible: true,
      laserDesignated: false,
      lockingPlayer: false,
      alive: true,
      aiPhase: isGround ? (opts.kind === 'tank' ? 'ground_advance' : 'sam_track') : 'patrol',
      aiTimer: Math.random() * 6,
      fireCooldown: opts.kind === 'shorad' ? 2.2 : opts.kind === 'fighter' || opts.kind === 'sam' || isNaval ? 16 + Math.random() * 6 : 7 + Math.random() * 5,
      waypointOrigin: opts.position.clone(),
      orbitRadiusM: opts.orbitRadiusM ?? 3800,
      mesh,
    };

    entity.raidTargetId = opts.raidTargetId;
    entity.structure = opts.structure;
    if (opts.structure) entity.hitRadiusM = STRUCTURES[opts.structure].radiusM;
    if (opts.faction === 'hostile' && this.goalTargets.includes(TacticalDirector.goalKindOf(entity))) {
      entity.objective = true;
      this.objectiveTotal++;
    }
    this.vectors.push(entity);
    return entity;
  }

  /** The enemy radar plane, well behind its fighters, and one-way drones aimed at a friendly unit. */
  private spawnSpecials(playerPos: THREE.Vector3, headingDeg: number, plan: ForcePlan = this.activeScenario): void {
    const pkg = BLOCS[this.enemy];
    const base = THREE.MathUtils.degToRad(headingDeg);
    const ahead = (dist: number, az: number, y: number) =>
      new THREE.Vector3(playerPos.x + Math.sin(base + az) * dist, y, playerPos.z - Math.cos(base + az) * dist);
    if (plan.hostileAwacs) {
      this.spawnVector({
        callsign: 'RED EYE',
        typeLabel: pkg.awacsLabel,
        rwrCode: 'AW',
        faction: 'hostile',
        kind: 'awacs',
        position: ahead(29000, 0.12, Math.max(5200, playerPos.y + 2600)),
        headingDeg: 90,
        speedMps: 180,
        orbitRadiusM: 5200,
      });
    }
    const victim =
      this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.isNaval) ??
      this.vectors.find((v) => v.alive && v.ncwNodeRole === 'friendly_sam');
    const raiders = plan.raiderDrones ?? 0;
    for (let i = 0; i < raiders && victim; i++) {
      const pos = ahead(11500 + (i % 5) * 900, (i / Math.max(1, raiders - 1) - 0.5) * 0.7, 0);
      if (this.layout) {
        // Far enough out that a jet still on the runway can meet them.
        const inbound = Math.atan2(this.layout.enemyBase.x - victim.position.x, victim.position.z - this.layout.enemyBase.z) + (i / Math.max(1, raiders - 1) - 0.5) * 0.5;
        const out = 27000 + (i % 5) * 1500;
        pos.set(victim.position.x + Math.sin(inbound) * out, 0, victim.position.z - Math.cos(inbound) * out);
      }
      pos.y = victim.position.y + 420 + (i % 3) * 130;
      this.spawnVector({
        callsign: `LANCE ${this.waveNumber}-${i + 1}`,
        typeLabel: pkg.raiderDroneLabels[i % pkg.raiderDroneLabels.length],
        rwrCode: 'DR',
        faction: 'hostile',
        kind: 'drone',
        aircraftGlbKey: 'b2',
        raidTargetId: victim.id,
        position: pos,
        headingDeg: (headingDeg + 180) % 360,
        speedMps: this.layout ? 105 : 72,
      });
    }
  }

  /** Destroyer in the van, frigates screening, carrier or landing ship protected in the middle. */
  private spawnSurfaceGroup(
    playerPos: THREE.Vector3,
    headingDeg: number,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number,
    plan: ForcePlan = this.activeScenario
  ): void {
    const count = plan.initialShips ?? 0;
    if (count === 0) return;
    const pkg = BLOCS[this.enemy];
    const isOpenWater = (x: number, z: number) => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (sampleTerrain(x + Math.cos(a) * 1900, z + Math.sin(a) * 1900) > waterLevelM - 8) return false;
      }
      return sampleTerrain(x, z) < waterLevelM - 8;
    };
    const base = THREE.MathUtils.degToRad(headingDeg);
    let centre: THREE.Vector3 | null = null;
    for (let k = 0; k < 90 && !centre; k++) {
      const dist = 15000 + (k % 6) * 1400;
      const az = base + (k % 2 === 0 ? 1 : -1) * Math.floor(k / 6) * 0.2;
      const x = playerPos.x + Math.sin(az) * dist;
      const z = playerPos.z - Math.cos(az) * dist;
      if (isOpenWater(x, z)) centre = new THREE.Vector3(x, waterLevelM, z);
    }
    if (!centre) return;
    const slots: Array<{ cls: 'destroyer' | 'frigate' | 'landing' | 'carrier'; x: number; z: number }> = [
      { cls: 'destroyer', x: 0, z: -1300 },
      { cls: 'frigate', x: -1150, z: 200 },
      { cls: 'frigate', x: 1150, z: 200 },
      { cls: pkg.ships.carrier ? 'carrier' : 'landing', x: 0, z: 500 },
    ];
    // Every other fleet escorts a landing ship where the navy has a real one, and the carriers take turns.
    if (this.waveNumber % 2 === 0 && shipOf(this.enemy, 'landing').model) slots[3].cls = 'landing';
    slots.slice(0, count).forEach((slot, i) => {
      const type = shipOf(this.enemy, slot.cls, slot.cls === 'destroyer' ? this.waveNumber + 1 : slot.cls === 'carrier' ? this.waveNumber >> 1 : i);
      this.spawnVector({
        callsign: `SURFACE ${this.waveNumber}-${i + 1}`,
        typeLabel: type.label,
        rwrCode: slot.cls === 'carrier' ? 'CV' : slot.cls === 'landing' ? 'LS' : 'DD',
        faction: 'hostile',
        kind: 'ship',
        shipClass: slot.cls,
        shipModel: type.model,
        adsBaseRangeM: slot.cls === 'destroyer' ? 17500 : slot.cls === 'frigate' ? 12000 : 5000,
        position: centre!.clone().add(new THREE.Vector3(slot.x, 0, slot.z)),
        headingDeg: 0,
        speedMps: 8,
      });
    });
    if (count > 1) {
      this.spawnVector({
        callsign: `SURFACE ${this.waveNumber}-S`,
        typeLabel: pkg.submarine.label,
        rwrCode: 'SS',
        faction: 'hostile',
        kind: 'ship',
        shipClass: 'submarine',
        shipModel: pkg.submarine.model,
        adsBaseRangeM: 0,
        position: centre.clone().add(new THREE.Vector3(-420, 0, 900)),
        headingDeg: 0,
        speedMps: 7,
      });
    }
    if (this.vectors.some((v) => v.alive && v.isNaval && v.faction === 'friendly')) return;
    // An allied destroyer on the near side: it shoots at enemy aircraft and has to survive the fleet's own missiles.
    for (let k = 0; k < 40; k++) {
      const az = Math.atan2(centre.x - playerPos.x, playerPos.z - centre.z) + (k % 2 === 0 ? 1 : -1) * (0.1 + k * 0.02);
      const x = playerPos.x + Math.sin(az) * 3500;
      const z = playerPos.z - Math.cos(az) * 3500;
      if (!isOpenWater(x, z)) continue;
      this.spawnVector({
        callsign: 'RESOLUTE',
        typeLabel: shipOf(this.side, 'destroyer').label,
        rwrCode: 'AD',
        faction: 'friendly',
        kind: 'ship',
        shipClass: 'destroyer',
        shipModel: shipOf(this.side, 'destroyer').model,
        adsBaseRangeM: 15000,
        position: new THREE.Vector3(x, waterLevelM, z),
        headingDeg,
        speedMps: 8,
      });
      break;
    }
  }

  public findDryGroundSpot(
    baseX: number,
    baseZ: number,
    preferRidge: boolean,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): THREE.Vector3 {
    let bestX = baseX;
    let bestZ = baseZ;
    let bestY = sampleTerrain(baseX, baseZ);

    for (let k = 0; k < 14; k++) {
      const r = 400 + k * 240;
      const tx = baseX + Math.cos(k * 1.3) * r;
      const tz = baseZ + Math.sin(k * 1.3) * r;
      const ty = sampleTerrain(tx, tz);
      if (preferRidge) {
        if (ty > bestY && ty > waterLevelM + 25) {
          bestX = tx;
          bestZ = tz;
          bestY = ty;
        }
      } else if (ty > waterLevelM + 10 && (bestY <= waterLevelM + 10 || ty < bestY)) {
        bestX = tx;
        bestZ = tz;
        bestY = ty;
      }
    }
    // Batteries need level ground, or the hillside swallows half the launchers.
    if (preferRidge && bestY > waterLevelM + 10) {
      const relief = (x: number, z: number, y: number): number => {
        let worst = 0;
        for (let a = 0; a < 6; a++) worst = Math.max(worst, Math.abs(sampleTerrain(x + Math.cos(a * 1.05) * 20, z + Math.sin(a * 1.05) * 20) - y));
        return worst;
      };
      const cx = bestX;
      const cz = bestZ;
      let flattest = relief(cx, cz, bestY);
      for (let k = 1; k < 160 && flattest > 2; k++) {
        const r = 28 * Math.sqrt(k) * 2.2;
        const tx = cx + Math.cos(k * 2.4) * r;
        const tz = cz + Math.sin(k * 2.4) * r;
        const ty = sampleTerrain(tx, tz);
        if (ty <= waterLevelM + 10) continue;
        const rel = relief(tx, tz, ty);
        if (rel < flattest) {
          flattest = rel;
          bestX = tx;
          bestZ = tz;
          bestY = ty;
        }
      }
    }
    // Out at sea: look further for the nearest island rather than parking vehicles on the water.
    if (bestY <= waterLevelM + 10) {
      for (let k = 0; k < 900; k++) {
        const r = 3800 + k * 45;
        const tx = baseX + Math.cos(k * 2.4) * r;
        const tz = baseZ + Math.sin(k * 2.4) * r;
        const ty = sampleTerrain(tx, tz);
        if (ty > waterLevelM + 12) return new THREE.Vector3(tx, ty, tz);
      }
    }
    return new THREE.Vector3(bestX, Math.max(bestY, waterLevelM + 6), bestZ);
  }

  private spawnMissionWave(
    numFighters: number,
    numDrones: number,
    numSams: number,
    numArmor: number,
    spawnC2: boolean,
    spawnEw: boolean,
    playerPos: THREE.Vector3,
    playerHeadingDeg: number,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    if (numFighters > 0) numFighters += this.difficulty.extraFighters;
    if (numSams > 0) numSams += this.difficulty.extraSams;
    const pkg = BLOCS[this.enemy];
    const fwdRad = THREE.MathUtils.degToRad(playerHeadingDeg);
    const fwdX = Math.sin(fwdRad);
    const fwdZ = -Math.cos(fwdRad);
    // Start anywhere in the roster so every type turns up over a few sorties.
    const rosterStart = Math.floor(Math.random() * pkg.fighters.length);

    for (let i = 0; i < numFighters; i++) {
      // Far enough out that the pilot can find, sort and shoot first before anyone is in range.
      const dist = 19000 + i * 1800;
      const spreadAngle = fwdRad + (i % 2 === 0 ? -0.28 : 0.30);
      // With a real layout they have just taken off from their own base.
      const field = this.layout ? this.towardsEnemy(this.layout.distanceM + (i >> 1) * 1500, (i % 2 === 0 ? -1 : 1) * (2600 + i * 500)) : null;
      const sx = field ? field.x : playerPos.x + Math.sin(spreadAngle) * dist;
      const sz = field ? field.z : playerPos.z - Math.cos(spreadAngle) * dist;
      const ground = Math.max(waterLevelM, sampleTerrain(sx, sz));
      const sy = Math.max(ground + 950, playerPos.y + (i % 2 === 0 ? 380 : -140));
      const ft = pkg.fighters[(i + rosterStart) % pkg.fighters.length];

      const bandit = this.spawnVector({
        callsign: `CRIMSON ${this.waveNumber}-${i + 1}`,
        typeLabel: ft.label,
        rwrCode: ft.rwr,
        faction: 'hostile',
        kind: 'fighter',
        aircraftGlbKey: ft.glb,
        ewJammingActive: Boolean(ft.hasEscortEw && i === 0),
        ewJamRadiusM: ft.hasEscortEw ? 11500 : 0,
        position: new THREE.Vector3(sx, sy, sz),
        headingDeg: (playerHeadingDeg + 180 + (i - 0.5) * 20) % 360,
        speedMps: 248,
        orbitRadiusM: 4300,
      });
      // Some come for the player's base, the others stay to guard their own.
      const goal = this.activeScenario.goal;
      bandit.ingress = Boolean(this.layout) && (!goal || Boolean(goal.protect) || i % 2 === 0);
      bandit.fireCooldown += i * 7; // Staggered shots: one missile to defend against at a time, at first.
    }

    for (let i = 0; i < numDrones; i++) {
      const dist = 4800 + i * 1900;
      const spread = (i - (numDrones - 1) / 2) * 1500;
      const sx = playerPos.x + fwdX * dist - fwdZ * spread;
      const sz = playerPos.z + fwdZ * dist + fwdX * spread;
      const ground = Math.max(waterLevelM, sampleTerrain(sx, sz));
      const sy = Math.max(ground + 520, 1420 + (i % 2) * 360);

      this.spawnVector({
        callsign: `GHOST ${i + 1}`,
        typeLabel: pkg.strikeDroneLabel,
        rwrCode: 'UC',
        faction: 'hostile',
        kind: 'drone',
        aircraftGlbKey: 'b2',
        position: new THREE.Vector3(sx, sy, sz),
        headingDeg: (playerHeadingDeg + 85 * (i + 1)) % 360,
        speedMps: 192,
        orbitRadiusM: 2900,
      });
    }

    // Hostile IADS Strategic C2 Radar Node (Big-Bird / JY-27A / MPQ-65)
    if (spawnC2) {
      const c2Spot = this.findDryGroundSpot(
        playerPos.x + fwdX * 13200 - fwdZ * 1900,
        playerPos.z + fwdZ * 13200 + fwdX * 1900,
        true,
        sampleTerrain,
        waterLevelM
      );
      this.spawnVector({
        callsign: 'OVERLORD-RED C2',
        typeLabel: pkg.c2Label,
        rwrCode: 'C2',
        faction: 'hostile',
        kind: 'c2_radar',
        ncwNodeRole: 'iads_c2',
        position: c2Spot.add(new THREE.Vector3(0, 4, 0)),
        headingDeg: 0,
        speedMps: 0,
      });
    }

    // Hostile Mobile Broadband Electronic Warfare Jammer (1L267 Krasukha-4 / JN-1101 / Scorpius-G)
    if (spawnEw) {
      const ewSpot = this.findDryGroundSpot(
        playerPos.x + fwdX * 11400 + fwdZ * 2400,
        playerPos.z + fwdZ * 11400 - fwdX * 2400,
        true,
        sampleTerrain,
        waterLevelM
      );
      this.spawnVector({
        callsign: 'ECLIPSE-EW 1',
        typeLabel: pkg.ewLabel,
        rwrCode: 'EW',
        faction: 'hostile',
        kind: 'ew_jammer',
        ncwNodeRole: 'ew_node',
        ewJammingActive: true,
        ewJamRadiusM: 20500,
        position: ewSpot.add(new THREE.Vector3(0, 4, 0)),
        headingDeg: 0,
        speedMps: 0,
      });
    }

    // Tiered Long-Range & Medium-Range ADS Batteries (S-400 / HQ-9B / Patriot PAC-3 / Buk-M3)
    for (let i = 0; i < numSams; i++) {
      const isLongRange = i === 0;
      const dist = 10800 + i * 3600;
      const az = fwdRad + (i % 2 === 0 ? 0.22 : -0.34);
      const samSpot = this.findDryGroundSpot(
        playerPos.x + Math.sin(az) * dist,
        playerPos.z - Math.cos(az) * dist,
        true,
        sampleTerrain,
        waterLevelM
      );
      this.spawnVector({
        callsign: isLongRange ? `ADS-LR ${i + 1}` : `ADS-MR ${i + 1}`,
        typeLabel: isLongRange ? pkg.longSamLabel : pkg.medSamLabels[(i + this.waveNumber - 2) % pkg.medSamLabels.length],
        rwrCode: isLongRange ? 'S4' : '17',
        faction: 'hostile',
        kind: 'sam',
        adsBaseRangeM: isLongRange ? pkg.longSamRangeM : pkg.medSamRangeM,
        position: samSpot.add(new THREE.Vector3(0, 4, 0)),
        headingDeg: 0,
        speedMps: 0,
      });
    }

    // Combined-Arms SHORAD (Pantsir-S1 / Tor-M2 / Skyranger) + Armor + C4I Bunker
    for (let i = 0; i < numArmor; i++) {
      const dist = 7800 + i * 540;
      const offset = (i - numArmor / 2) * 290;
      const spot = this.findDryGroundSpot(
        playerPos.x + fwdX * dist - fwdZ * offset,
        playerPos.z + fwdZ * dist + fwdX * offset,
        false,
        sampleTerrain,
        waterLevelM
      );

      if (i === 0) {
        this.spawnVector({
          callsign: 'SHORAD-1',
          typeLabel: pkg.shoradLabels[(this.waveNumber - 1) % pkg.shoradLabels.length],
          rwrCode: 'SH',
          faction: 'hostile',
          kind: 'shorad',
          adsBaseRangeM: 4800,
          position: spot.add(new THREE.Vector3(0, 3, 0)),
          headingDeg: (playerHeadingDeg + 180) % 360,
          speedMps: 8,
        });
      } else if (i === numArmor - 1 && numArmor >= 3) {
        this.spawnVector({
          callsign: 'SECTOR C4I HQ',
          typeLabel: 'HARDENED C4I BUNKER',
          rwrCode: 'HQ',
          faction: 'hostile',
          kind: 'bunker',
          position: spot.add(new THREE.Vector3(0, 4, 0)),
          headingDeg: 0,
          speedMps: 0,
        });
      } else {
        this.spawnVector({
          callsign: `SPEARHEAD ${i}`,
          typeLabel: pkg.tanks[i % pkg.tanks.length],
          rwrCode: 'TK',
          faction: 'hostile',
          kind: 'tank',
          position: spot.add(new THREE.Vector3(0, 2.5, 0)),
          headingDeg: (playerHeadingDeg + 180) % 360,
          speedMps: 10,
        });
      }
    }
  }

  private createRevetmentPad(radius: number, colorHex = 0x3b3a32): THREE.Mesh {
    if (this.terrain) {
      const earth = createEarthwork(this.terrain, { half: new THREE.Vector2(radius * 0.6, radius * 0.6), bankM: radius * 1.6, topM: -0.6 });
      earth.name = 'earth_pad';
      earth.userData.keepWithGlb = true;
      return earth;
    }
    const pad = new THREE.Mesh(
      // A wide, gentle skirt so the pad reads as an earth bank on sloping ground.
      new THREE.CylinderGeometry(radius * 0.95, radius * 2, 7, 40),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.92, metalness: 0.04 })
    );
    pad.position.y = -4.1;
    pad.receiveShadow = true;
    pad.userData.keepWithGlb = true;
    return pad;
  }

  /**
   * Returns the authentic 3D military .glb part layout for ground ADS / EW / C2 / armor complexes and
   * airborne support assets (AWACS, MQ-9 Reaper). Static sites sit on revetment pads (pad top at y = -0.6),
   * mobile armor rides at group y = terrain + 2.5 (so tracks sit at y = -2.5).
   */
  private getUnitGlbParts(
    faction: VectorFaction,
    kind: VectorKind,
    typeLabel: string
  ): Array<{ key: string; pos: [number, number, number]; rotY?: number; scale?: number; tint?: number; hide?: string }> | null {
    const own = unitLooks(kind, typeLabel);
    if (own) return own;
    const oliveTint = 0x5b6347;
    const friendly = faction === 'friendly';
    const sandTint = 0x8a7f5e;
    switch (kind) {
      case 'sam': {
        const has = (name: string): boolean => typeLabel.includes(name);
        const site = (radar: string, left: string, right = left, tint?: number) => [
          { key: radar, pos: [0, -0.6, 4] as [number, number, number], tint },
          { key: left, pos: [-11, -0.6, -6] as [number, number, number], rotY: 0.35, tint },
          { key: right, pos: [11, -0.6, -6] as [number, number, number], rotY: -0.35, tint },
        ];
        if (has('IRON DOME')) return site('iron_dome_truck', 'iron_dome');
        if (has('PANTSIR')) return site('sam_radar', 'pantsir');
        if (has('S-500')) return site('s400_radar', 's500');
        if (has('MIM-104')) return site('sam_radar', 'patriot_man');
        if (has('PATRIOT')) return site('radar_truck', 'patriot_m903', 'patriot');
        if (has('IRIS-T')) return site('sam_radar', 'irist');
        if (has('SKY SABRE')) return site('radar_truck', 'sky_sabre');
        if (has('HQ-19')) return site('sam_radar', 'hq19');
        // No model of the HQ-26 exists, so launchers of the HQ-9 stand in.
        if (has('HQ-26')) return site('sam_radar', 'hq9');
        if (has('THAAD')) return site('sam_radar', 'thaad', 'thaad', undefined).map((p) => (p.key === 'sam_radar' ? { ...p, tint: sandTint } : p));
        if (has('ARROW-3')) return site('sam_radar', 'arrow3').map((p) => (p.key === 'sam_radar' ? { ...p, tint: sandTint } : p));
        if (has('S-400')) return site('s400_radar', 's400_tel', has('HQ-9') ? 'hq9' : 's400_tel');
        // The HQ-19 reaches higher and stands beside the HQ-9 it protects.
        if (has('HQ-9')) return site('sam_radar', 'hq9', 'hq19');
        // One HQ-11 vehicle carries its own radar and missiles.
        if (has('HQ-11')) return [{ key: 'hq11', pos: [0, -0.6, 0] }];
        if (has('BAVAR')) return site('sam_radar', 'bavar373');
        if (has('SAMP/T')) return site('radar_truck', 'sampt');
        if (has('HQ-2 ')) return site('sam_radar', 'hq2_truck');
        if (has('BUK')) return site('sam_radar', 'buk_m3');
        if (has('NASAMS')) return site('nasams_radar', has('NASAMS-3') ? 'nasams3' : 'nasams');
        return site('sam_radar', 'iron_dome_truck', 'iron_dome_truck', sandTint);
      }
      case 'c2_radar':
        return [
          typeLabel.includes('91N6') ? { key: 's400_radar', pos: [0, -0.6, 2] } : { key: 'sam_radar', pos: [0, -0.6, 2], scale: 1.5 },
          { key: 'truck', pos: [13, -0.6, -4], rotY: 0.5 },
        ];
      case 'ew_jammer':
        return [{ key: 'truck', pos: [0, -0.6, 0], scale: 1.1 }];
      case 'shorad':
        return modelIn(SHORAD_MODELS, typeLabel)
          ? [{ key: modelIn(SHORAD_MODELS, typeLabel)!, pos: [0, -2.5, 0] }]
          : [{ key: 'shorad', pos: [0, -2.5, 0], tint: friendly ? sandTint : undefined }];
      case 'tank':
        return [{ key: modelIn(TANK_MODELS, typeLabel) ?? 'tank_t90', pos: [0, -2.5, 0] }];
      case 'awacs':
        return [{ key: typeLabel.includes('E-3') ? 'e3a' : typeLabel.includes('E-767') ? 'e767' : typeLabel.includes('KJ-2000') ? 'kj2000' : typeLabel.includes('A-50') ? 'a50' : 'awacs', pos: [0, 0, 0] }];
      case 'uav':
        return [{ key: /ORION/.test(typeLabel) ? 'orion' : /WING LOONG/.test(typeLabel) ? 'wingloong' : /PREDATOR/.test(typeLabel) ? 'mq1' : 'reaper', pos: [0, 0, 0] }];
      case 'helo':
        // The Osprey is taller than the helicopters, whose wheels are 3 m below the middle.
        return [{ key: modelIn(HELO_MODELS, typeLabel) ?? 'mi8', pos: [0, typeLabel.includes('OSPREY') ? 0.8 : 0, 0] }];
      case 'artillery':
        return modelIn(ARTILLERY_MODELS, typeLabel) ? [{ key: modelIn(ARTILLERY_MODELS, typeLabel)!, pos: [0, -2.5, 0] }] : [{ key: 'truck', pos: [0, -2.5, 0], tint: oliveTint, hide: 'skin_4' }];
      case 'ballistic':
        return [{ key: modelIn(BALLISTIC_MODELS, typeLabel) ?? 'scud', pos: [0, -2.5, 0] }];
      case 'aaa':
        return [{ key: typeLabel.includes('PHALANX') ? 'phalanx' : 'bofors', pos: [0, -2.5, 0] }];
      case 'ifv':
        return [{ key: modelIn(IFV_MODELS, typeLabel) ?? 'boxer', pos: [0, -2.5, 0] }];
      case 'truck':
        return [{ key: modelIn(TRUCK_MODELS, typeLabel) ?? 'truck', pos: [0, -2.5, 0] }];
      case 'drone': {
        const key = modelIn(DRONE_MODELS, typeLabel);
        return key ? [{ key, pos: [0, 0, 0] }] : null;
      }
      default:
        return null;
    }
  }

  /** Twin 30 mm guns, two six-tube missile packs and a search radar, sized to sit on the wheeled carrier model. */
  private createGunMissileTurret(armor: THREE.Material, dark: THREE.Material): THREE.Group {
    const t = new THREE.Group();
    t.userData.keepWithGlb = true;
    t.position.set(0, -0.55, 0.9);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      t.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(0.95, 1.05, 0.3, 20), dark, 0, 0.1, 0);
    add(new THREE.BoxGeometry(1.3, 1.15, 1.9), armor, 0, 0.8, 0);
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 20), dark, 0, 0.95, -1.0).rotation.x = Math.PI / 2;
    const tilt = 0.22;
    for (const side of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8), dark, side * 0.8, 0.95, -1.5).rotation.x = Math.PI / 2 - tilt;
      for (let i = 0; i < 6; i++) {
        const tube = add(
          new THREE.CylinderGeometry(0.11, 0.11, 2.7, 10),
          armor,
          side * (1.0 + (i % 2) * 0.25),
          1.0 + Math.floor(i / 2) * 0.25,
          -0.1
        );
        tube.rotation.x = Math.PI / 2 - tilt;
      }
    }
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), dark, 0, 1.7, 0.6);
    add(new THREE.BoxGeometry(1.5, 0.75, 0.14), armor, 0, 2.3, 0.6).name = 'rotating_radar';
    return t;
  }

  private getUnitTintMaterial(src: THREE.Material, tint: number): THREE.MeshStandardMaterial {
    const key = `${src.uuid}:${tint}`;
    let m = this.unitTintMats.get(key);
    if (!m) {
      m = (src as THREE.MeshStandardMaterial).clone();
      m.color.setHex(tint);
      if (m.map) m.color.multiplyScalar(2.4); // The skin already darkens the paint.
      this.unitTintMats.set(key, m);
    }
    return m;
  }

  private attachUnitGlbs(
    g: THREE.Group,
    fallback: THREE.Object3D,
    parts: Array<{ key: string; pos: [number, number, number]; rotY?: number; scale?: number; tint?: number; hide?: string }>
  ): void {
    for (const p of parts) this.requestUnitGlb(p.key);
    const ready = () => parts.every((p) => this.unitGlbCache.has(p.key));
    const build = () => {
      for (const p of parts) {
        const clone = this.unitGlbCache.get(p.key)!.clone(true);
        clone.name = `unit_glb_${p.key}`;
        clone.position.set(p.pos[0], p.pos[1], p.pos[2]);
        clone.rotation.y = p.rotY ?? 0;
        clone.scale.setScalar(p.scale ?? 1);
        // Parts by material name, such as the canvas cover of a truck that carries something else.
        if (p.hide) clone.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).name === p.hide ? (o.visible = false) : undefined));
        if (p.tint !== undefined) {
          clone.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) mesh.material = this.getUnitTintMaterial(mesh.material as THREE.Material, p.tint!);
          });
        }
        if (this.terrain && !AIRBORNE_MODELS.test(p.key)) {
          clone.updateMatrixWorld(true);
          const model = this.unitGlbCache.get(p.key)!;
          model.updateMatrixWorld(true);
          clone.add(createGroundShadow(new THREE.Box3().setFromObject(model), this.terrain.uSunDir));
        }
        spinRotors(clone);
        g.add(clone);
      }
      fallback.visible = false;
    };

    if (ready()) {
      build();
      return;
    }
    if (typeof window === 'undefined') return;
    const timer = setInterval(() => {
      if (ready()) {
        clearInterval(timer);
        build();
      }
    }, 300);
    setTimeout(() => clearInterval(timer), 60000);
  }

  private createVectorMesh(
    faction: VectorFaction,
    kind: VectorKind,
    typeLabel = '',
    aircraftGlbKey?: AircraftId,
    role?: VectorEntity['role']
  ): THREE.Group {
    // A plain box stands in until the model has loaded. Helicopters and drones have nothing, as a jet in their place looks wrong.
    const proc = role === 'recon' || kind === 'helo' || (kind === 'drone' && modelIn(DRONE_MODELS, typeLabel)) ? new THREE.Group() : this.createProceduralVectorMesh(faction, kind, typeLabel, aircraftGlbKey);
    const parts = this.getUnitGlbParts(faction, kind, typeLabel);
    if (!parts) return proc;

    // Real 3D .glb military units replace the procedural primitives; keep revetment pads & EW dish arrays.
    const g = new THREE.Group();
    const fallback = new THREE.Group();
    fallback.name = 'proc_fallback';
    for (const ch of [...proc.children]) {
      if (ch.userData.keepWithGlb) g.add(ch);
      else fallback.add(ch);
    }
    g.add(fallback);
    this.attachUnitGlbs(g, fallback, parts);
    return g;
  }

  private createProceduralVectorMesh(
    faction: VectorFaction,
    kind: VectorKind,
    typeLabel = '',
    aircraftGlbKey?: AircraftId
  ): THREE.Group {
    const g = new THREE.Group();

    if (kind === 'ew_jammer') {
      // 1L267 Krasukha-4 / Broadband Mobile Electronic Warfare Jammer System!
      const truckMat = new THREE.MeshStandardMaterial({ color: 0x354234, roughness: 0.62, metalness: 0.35 });
      const dishMat = new THREE.MeshStandardMaterial({ color: 0x8a948c, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });
      const pulseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 1.8) });

      g.add(this.createRevetmentPad(18, 0x3c3d35));
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 18.5), truckMat);
      const shelter = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.8, 12.0), truckMat);
      shelter.position.set(0, 1.2, 1.5);

      const turret = new THREE.Group();
      turret.name = 'rotating_radar';
      turret.userData.keepWithGlb = true;
      // Sits on the truck's canvas-covered bed.
      turret.position.set(0, 4.4, 1.1);
      turret.scale.setScalar(0.55);
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 3.6, 10), dishMat);
      const dishL = new THREE.Mesh(new THREE.SphereGeometry(5.2, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.2), dishMat);
      dishL.rotation.x = Math.PI / 2; // Shallow reflector, hollow side forward.
      dishL.position.set(-3.2, 1.6, -5.2);
      const dishR = dishL.clone();
      dishR.position.x = 3.2;
      const emitterBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 10), pulseMat);
      emitterBeacon.position.set(0, 3.8, 0);
      turret.add(yoke, dishL, dishR, emitterBeacon);

      g.add(chassis, shelter, turret);
      return g;
    }

    if (kind === 'c2_radar') {
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x384234, roughness: 0.65, metalness: 0.35 });
      const arrayMat = new THREE.MeshStandardMaterial({ color: 0x828c84, roughness: 0.35, metalness: 0.65 });
      const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.2, 0.2) });

      g.add(this.createRevetmentPad(22, 0x3d3e37));
      const trailer = new THREE.Mesh(new THREE.BoxGeometry(10, 5.2, 21), baseMat);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.0, 16, 10), arrayMat);
      tower.position.y = 10;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(14, 9.0, 1.8), arrayMat);
      sail.position.y = 19.2;
      sail.name = 'rotating_radar';
      const satDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), arrayMat);
      satDome.position.set(13, 3.5, -6);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), glow);
      beacon.position.y = 24.8;

      g.add(trailer, tower, sail, satDome, beacon);
      return g;
    }

    if (kind === 'sam') {
      const isFriendly = faction === 'friendly';
      const isPatriot = typeLabel.includes('PATRIOT') || typeLabel.includes('NASAMS');
      const oliveMat = new THREE.MeshStandardMaterial({
        color: isFriendly ? 0x6f6a52 : 0x3b4634,
        roughness: 0.66,
        metalness: 0.30,
      });
      const radarMat = new THREE.MeshStandardMaterial({ color: 0x6e786c, roughness: 0.38, metalness: 0.62 });
      const beaconMat = new THREE.MeshBasicMaterial({
        color: isFriendly ? new THREE.Color(0.2, 1.3, 1.6) : new THREE.Color(1.6, 0.3, 0.12),
      });

      g.add(this.createRevetmentPad(20, isFriendly ? 0x4b473a : 0x393c33));
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 17), oliveMat);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 10.5, 8), radarMat);
      mast.position.y = 6.8;
      const dish = new THREE.Mesh(new THREE.BoxGeometry(7.6, 5.4, 1.5), radarMat);
      dish.position.y = 13.0;
      dish.name = 'rotating_radar';
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), beaconMat);
      beacon.position.y = 16.4;

      if (isPatriot) {
        // MIM-104 Patriot PAC-3 38° inclined quad-box missile canister launcher!
        for (const [cx, cz] of [[-9.5, -3], [9.5, -3]]) {
          const launcher = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 10.5), oliveMat);
          launcher.rotation.x = THREE.MathUtils.degToRad(38);
          launcher.position.set(cx, 5.2, cz);
          g.add(launcher);
        }
      } else {
        // S-400 Triumf / HQ-9B Vertical Quadruple Cold-Launch Cylindrical TEL Tubes!
        for (const [cx, cz] of [[-9.5, -4], [9.5, -4]]) {
          const telGroup = new THREE.Group();
          telGroup.position.set(cx, 0, cz);
          for (const [tx, tz] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 12.2, 10), oliveMat);
            tube.position.set(tx, 6.2, tz);
            telGroup.add(tube);
          }
          g.add(telGroup);
        }
      }

      g.add(chassis, mast, dish, beacon);
      return g;
    }

    if (kind === 'tank' || kind === 'shorad') {
      const col = faction === 'friendly' ? 0x8b7d5b : kind === 'shorad' ? 0x45523e : 0x3b4836;
      const armorMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65, metalness: 0.35 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e221e, roughness: 0.8 });

      const hull = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.7, 13.4), armorMat);
      const tracksL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 14.0), darkMat);
      tracksL.position.set(-3.3, -0.4, 0);
      const tracksR = tracksL.clone();
      tracksR.position.x = 3.3;

      const turret = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, kind === 'shorad' ? 3.5 : 2.1, 6.0),
        armorMat
      );
      turret.position.set(0, 2.3, -0.4);

      g.add(hull, tracksL, tracksR, turret);
      if (kind === 'shorad' && !modelIn(SHORAD_MODELS, typeLabel) && !unitLooks(kind, typeLabel)) g.add(this.createGunMissileTurret(armorMat, darkMat));
      if (kind === 'shorad') {
        // Pantsir-S1 / Skyranger twin autocannons + 12 SAM tubes + spinning tracking radar
        for (const sx of [-1.8, 1.8]) {
          const pod = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 4.2), darkMat);
          pod.position.set(sx, 2.8, -0.6);
          const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6.2, 8), darkMat);
          gun.rotation.x = Math.PI / 2;
          gun.position.set(sx * 0.75, 2.5, -5.0);
          g.add(pod, gun);
        }
        const miniDish = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.6), darkMat);
        miniDish.position.set(0, 4.9, 0.6);
        miniDish.name = 'rotating_radar';
        g.add(miniDish);
      } else {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 8.5, 8), darkMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 2.4, -6.2);
        g.add(barrel);
      }
      return g;
    }

    if (kind === 'artillery' || kind === 'ballistic' || kind === 'aaa' || kind === 'truck' || kind === 'ifv') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 7), new THREE.MeshStandardMaterial({ color: 0x4a5240, roughness: 0.8 }));
      box.position.y = -1.3;
      g.add(box);
      if (kind === 'artillery' && !modelIn(ARTILLERY_MODELS, typeLabel) && !unitLooks(kind, typeLabel)) {
        const pack = createRocketPack();
        pack.position.set(0, -1.15, 1.5);
        pack.userData.keepWithGlb = true;
        g.add(pack);
      }
      if (typeLabel.includes('SILO')) {
        const silo = createMissileSilo();
        silo.userData.keepWithGlb = true;
        g.add(silo);
      }
      return g;
    }

    if (kind === 'bunker') {
      const concMat = new THREE.MeshStandardMaterial({ color: 0x5c6266, roughness: 0.88, metalness: 0.10 });
      g.add(this.createRevetmentPad(26, 0x434642));
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(11, 15, 9, 8), concMat);
      const annex = new THREE.Mesh(new THREE.BoxGeometry(22, 6, 14), concMat);
      annex.position.set(14, -1.5, 0);
      g.add(dome, annex);
      return g;
    }

    const key = aircraftGlbKey ?? this.inferGlbKeyFromLabel(kind, typeLabel);
    if (key && this.glbCache.has(key)) {
      const clone = this.glbCache.get(key)!.clone(true);
      if (kind === 'drone' || kind === 'uav') clone.scale.setScalar(key === 'b2' ? 0.36 : 0.68);
      g.add(clone);
      return g;
    }

    if (key) this.requestJetGlb(key);
    // Attach the model once its download finishes.
    if (key && typeof window !== 'undefined') {
      const checkTimer = setInterval(() => {
        if (this.glbCache.has(key)) {
          clearInterval(checkTimer);
          g.clear();
          const clone = this.glbCache.get(key)!.clone(true);
          if (kind === 'drone' || kind === 'uav') clone.scale.setScalar(key === 'b2' ? 0.36 : 0.68);
          g.add(clone);
        }
      }, 250);
      setTimeout(() => clearInterval(checkTimer), 60000);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: faction === 'friendly' ? 0x869cb0 : 0x5c6470,
      metalness: 0.48,
      roughness: 0.42,
    });
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 28, 12), mat);
    fuse.rotation.x = Math.PI / 2;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 4), mat);
    g.add(fuse, wings);
    if (kind === 'awacs') {
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.95, 20), mat);
      dome.position.set(0, 3.2, 3.5);
      dome.name = 'rotating_radar';
      g.add(dome);
    }
    return g;
  }

  private inferGlbKeyFromLabel(kind: VectorKind, typeLabel: string): AircraftId | null {
    if (kind === 'awacs' || kind === 'uav') return null;
    const t = typeLabel.toUpperCase();
    if (t.includes('J-20')) return 'j20';
    if (t.includes('UCAV')) return 'b2';
    if (t.includes('J-35')) return 'j35';
    if (t.includes('J-15')) return 'j15';
    if (t.includes('J-10')) return 'j10c';
    if (t.includes('JF-17')) return 'jf17';
    if (t.includes('RAFALE')) return 'rafale';
    if (t.includes('TYPHOON') || t.includes('EUROFIGHTER')) return 'eurofighter';
    if (t.includes('57')) return 'su57';
    if (t.includes('SU-30')) return 'su30';
    if (t.includes('35S') || t.includes('FLANKER')) return 'su35';
    if (t.includes('35')) return 'f35';
    if (t.includes('22')) return 'f22';
    if (t.includes('15')) return 'f15';
    return 'f16';
  }

  /**
   * AWACS SKY EYE & MAGIC GCI Tactical Command & BRAA Radio Vectoring System!
   * Cycles or executes direct AWACS commands when player presses [T].
   */
  public triggerAwacsRadioCommand(
    player: FlightState,
    explicitCmd?: 'bogey_dope' | 'wingman_engage' | 'ew_sead_fix' | 'sitrep'
  ): void {
    const cmds: Array<'bogey_dope' | 'wingman_engage' | 'ew_sead_fix' | 'sitrep'> = [
      'bogey_dope',
      'wingman_engage',
      'ew_sead_fix',
      'sitrep',
    ];
    const cmd = explicitCmd ?? cmds[this.awacsCommandCycleIdx++ % cmds.length];

    if (cmd === 'bogey_dope') {
      const tgt = this.assignAwacsPriorityTarget(player.position, false);
      if (!tgt) {
        this.pushRadio('AWACS SKY EYE', '<< Picture clean! No active hostile tracks in sector. >>', 'info', 'C2 BRAA');
        return;
      }
      this.lockedTargetId = tgt.id;
      this.radarLockProgress = Math.max(this.radarLockProgress, 0.82);
      const braa = this.formatBraa(player.position, tgt);
      this.pushRadio(
        'AWACS SKY EYE',
        `<< PRIORITY ORDER: Prosecute ${tgt.callsign} (${tgt.typeLabel}) — ${braa}! Target uploaded to Link-16. >>`,
        'warn',
        'C2 ORDER'
      );
    } else if (cmd === 'wingman_engage') {
      const wingman = this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.kind === 'fighter');
      const tgt =
        this.getLockedTarget() ??
        this.vectors.find((v) => v.alive && v.faction === 'hostile' && !v.isGround) ??
        this.vectors.find((v) => v.alive && v.faction === 'hostile');
      if (wingman && tgt) {
        wingman.aiPhase = 'intercept';
        this.launchFriendlySupportMissile(wingman, tgt);
        this.pushRadio(
          wingman.callsign,
          `<< Copy Lead! Engaging ${tgt.callsign} (${tgt.typeLabel}) — Fox 3 support missile away! >>`,
          'info',
          'WINGMAN'
        );
      } else {
        this.pushRadio('AWACS SKY EYE', '<< Allied CAP flight re-positioning — stand by for support. >>', 'info');
      }
    } else if (cmd === 'ew_sead_fix') {
      let emitterCount = 0;
      let priorityEmitter: VectorEntity | null = null;
      for (const v of this.vectors) {
        if (v.alive && v.faction === 'hostile' && (v.kind === 'ew_jammer' || v.kind === 'c2_radar' || v.kind === 'sam')) {
          v.datalinkVisible = true;
          v.laserDesignated = true;
          emitterCount++;
          if (!priorityEmitter || v.kind === 'ew_jammer') priorityEmitter = v;
        }
      }
      if (priorityEmitter) {
        this.setMasterModeSlot(4);
        this.lockedTargetId = priorityEmitter.id;
        this.radarLockProgress = 1.0;
        const braa = this.formatBraa(player.position, priorityEmitter);
        this.pushRadio(
          'AWACS ELINT',
          `<< ELINT TRIANGULATION: ${emitterCount} IADS/EW emitters unmasked! Priority jammer/radar ${priorityEmitter.typeLabel} ${braa} — Magnum cleared! >>`,
          'alert',
          'EW ELINT'
        );
      } else {
        this.pushRadio('AWACS ELINT', '<< All enemy SAM & Krasukha EW emitters neutralized! >>', 'kill');
      }
    } else {
      const airHostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && !v.isGround).length;
      const adsHostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && (v.kind === 'sam' || v.kind === 'shorad' || v.kind === 'c2_radar')).length;
      const ewHostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.ewJammingActive).length;
      this.pushRadio(
        'AWACS SKY EYE',
        `<< SITREP: ${airHostiles} Air Bandits | ${adsHostiles} ADS Nodes (${this.hostileIadsLinked ? 'C2 LINKED' : 'C2 SEVERED'}) | ${ewHostiles} EW Jammers (${this.ewMode}). >>`,
        'info',
        'SITREP'
      );
    }
  }

  private formatBraa(fromPos: THREE.Vector3, tgt: VectorEntity): string {
    const dx = tgt.position.x - fromPos.x;
    const dz = tgt.position.z - fromPos.z;
    const brg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360)
      .toString()
      .padStart(3, '0');
    const rngKm = (tgt.position.distanceTo(fromPos) / 1000).toFixed(1);
    if (tgt.isGround || tgt.isNaval) return `BRG ${brg}° / ${rngKm}KM / SURFACE`;
    const altKft = Math.round((tgt.position.y * 3.28084) / 1000);
    const toPlayer = fromPos.clone().sub(tgt.position).normalize();
    const tgtFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(tgt.quaternion);
    const dot = tgtFwd.dot(toPlayer);
    const aspect = dot > 0.65 ? 'HOT' : dot < -0.35 ? 'COLD' : 'FLANK';
    return `BRAA ${brg}°/${rngKm}KM/${altKft}KFT ${aspect}`;
  }

  private assignAwacsPriorityTarget(playerPos: THREE.Vector3, announce: boolean): VectorEntity | null {
    for (const v of this.vectors) v.awacsPriorityTarget = false;

    const candidates = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && !v.submerged && (v.kind !== 'structure' || v.objective));
    if (candidates.length === 0) {
      this.awacsAssignedTargetId = null;
      return null;
    }

    // Prioritize: 1) Active EW Jammer blocking radar, 2) Big-Bird IADS C2, 3) Nearest Fighter, 4) Long-Range SAM
    candidates.sort((a, b) => {
      const scoreOf = (v: VectorEntity) => {
        const d = v.position.distanceTo(playerPos);
        const roleWeight =
          v.objective ? -30000 : v.kind === 'ew_jammer' ? -14000 : v.kind === 'c2_radar' ? -11000 : v.kind === 'fighter' ? -8000 : v.kind === 'sam' ? -5000 : 0;
        return d + roleWeight;
      };
      return scoreOf(a) - scoreOf(b);
    });

    const chosen = candidates[0];
    chosen.awacsPriorityTarget = true;
    this.awacsAssignedTargetId = chosen.id;

    if (announce && this.friendlyAwacsOnline) {
      const braa = this.formatBraa(playerPos, chosen);
      const hint =
        chosen.kind === 'ew_jammer'
          ? 'Switch EW [J] to ECCM & prosecute with ARM [4]!'
          : chosen.kind === 'c2_radar'
            ? 'Sever enemy IADS C2 link with ARM [4]!'
            : 'Cleared to engage! [T] for AWACS orders.';
      this.pushRadio(
        'AWACS SKY EYE',
        `<< TASKING ORDER: ${chosen.callsign} (${chosen.typeLabel}) ${braa} — ${hint} >>`,
        chosen.kind === 'ew_jammer' ? 'warn' : 'info',
        'C2 ORDER'
      );
    }
    return chosen;
  }

  public cycleTarget(playerState: FlightState): void {
    // Only contacts some sensor is actually holding can be designated.
    const hostiles = this.vectors.filter(
      (v) => v.alive && v.faction === 'hostile' && !v.submerged && this.radar.getTrack(v.id) !== null
    );
    if (hostiles.length === 0) {
      this.lockedTargetId = null;
      return;
    }
    hostiles.sort(
      (a, b) =>
        a.position.distanceToSquared(playerState.position) -
        b.position.distanceToSquared(playerState.position)
    );
    const idx = hostiles.findIndex((h) => h.id === this.lockedTargetId);
    const next = hostiles[(idx + 1) % hostiles.length];
    this.lockedTargetId = next.id;
    this.radarLockProgress = 0.78;
  }

  public getLockedTarget(): VectorEntity | null {
    if (!this.lockedTargetId) return null;
    return this.vectors.find((v) => v.id === this.lockedTargetId && v.alive) ?? null;
  }

  public getActivePlayerMissile(): MunitionEntity | null {
    for (let i = this.munitions.length - 1; i >= 0; i--) {
      const m = this.munitions[i];
      if (
        m.alive &&
        m.faction === 'player' &&
        (m.kind === 'AIM120' || m.kind === 'AIM9X' || m.kind === 'AGM88' || m.kind === 'AGM65')
      ) {
        return m;
      }
    }
    return null;
  }

  public getIncomingMissilesOnPlayer(): MunitionEntity[] {
    return this.munitions.filter(
      (m) =>
        m.alive &&
        m.faction === 'hostile' &&
        m.targetId === 'player' &&
        (m.kind === 'AIM120' || m.kind === 'AIM9X' || m.kind === 'SAM')
    );
  }

  public pushRadio(
    sender: string,
    text: string,
    level: RadioCommsMessage['level'] = 'info',
    roleTag = 'LINK-16'
  ): void {
    this.commsFeed.unshift({
      id: this.nextMsgId++,
      sender,
      roleTag,
      text,
      level,
      timestamp: performance.now(),
    });
    if (this.commsFeed.length > 6) this.commsFeed.pop();

    if (
      this.voiceRadioEnabled &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (sender.includes('AWACS') || sender.includes('ELINT') || level === 'alert')
    ) {
      try {
        window.speechSynthesis.cancel();
        const clean = text.replace(/<<|>>/g, '').replace(/\[.*?\]/g, '');
        const utt = new SpeechSynthesisUtterance(clean);
        utt.rate = 1.16;
        utt.pitch = 0.92;
        utt.volume = 0.55;
        window.speechSynthesis.speak(utt);
      } catch {
        // Ignore speech synth restrictions
      }
    }
  }

  public step(
    dt: number,
    player: FlightState,
    fireGun: boolean,
    launchMissile: boolean,
    deployFlare: boolean,
    cycleTarget: boolean,
    onOpenBayDoors: () => void,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    this.gunCooldown = Math.max(0, this.gunCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.smokeAccum += dt;
    const emitSmokeThisTick = this.smokeAccum >= 0.05;
    if (emitSmokeThisTick) this.smokeAccum = 0;

    if (cycleTarget) {
      this.cycleTarget(player);
    }

    // 1. Electronic Warfare Capacitor & Burn-Through Physics!
    if (this.ewMode === 'ECM_JAM') {
      this.ewCapacitor = Math.max(0, this.ewCapacitor - dt * 8.5);
      if (this.ewCapacitor <= 0.5) {
        this.ewMode = 'ECCM_BURN';
        this.pushRadio('EW SUITE', '<< ECM thermal limit reached — auto-switching to ECCM BURN-THROUGH while cooling! >>', 'warn');
      }
    } else if (this.ewMode === 'ECCM_BURN') {
      this.ewCapacitor = Math.min(100, this.ewCapacitor + dt * 7.5);
    } else {
      this.ewCapacitor = Math.min(100, this.ewCapacitor + dt * 16.0);
    }

    this.burnThroughRangeM =
      (this.ewMode === 'ECCM_BURN' ? 19500 : 7600) * this.playerSpec.ewPowerRating;

    // 2. Evaluate Network-Centric Warfare (NCW) & Hostile EW Jamming Nodes!
    const awacs = this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.ncwNodeRole === 'awacs');
    const jtac = this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.ncwNodeRole === 'jtac');
    const patriot = this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.ncwNodeRole === 'friendly_sam');
    const enemyC2 = this.vectors.find((v) => v.alive && v.faction === 'hostile' && v.ncwNodeRole === 'iads_c2');

    this.space.update(dt);
    this.updateHostileCounterspace(dt, Boolean(enemyC2));
    this.updateInterceptors(dt);
    this.playerExposedSec = Math.max(0, this.playerExposedSec - dt);
    // Beyond line of sight the AWACS picture arrives over the satellite relay.
    const awacsInSight = Boolean(awacs) && awacs!.position.distanceTo(player.position) < 18000;
    this.friendlyAwacsOnline = Boolean(awacs) && (awacsInSight || this.space.isActive('SATCOM', 'friendly'));
    this.friendlyJtacOnline = Boolean(jtac);
    this.friendlyPatriotOnline = Boolean(patriot);
    this.hostileIadsLinked = Boolean(enemyC2) && !this.structures.isLost('command');

    // Compute hostile EW jamming strobes & player radar degradation
    this.activeJammerBearingsDeg = [];
    let maxJam = 0;
    const hostileJammers = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && v.ewJammingActive);
    this.hostileEwActive = hostileJammers.length > 0;

    for (const jam of hostileJammers) {
      const dist = jam.position.distanceTo(player.position);
      const jamRad = jam.ewJamRadiusM ?? 18000;
      const dx = jam.position.x - player.position.x;
      const dz = jam.position.z - player.position.z;
      const brg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      if (dist < jamRad * 1.35) {
        this.activeJammerBearingsDeg.push(brg);
      }
      if (dist < jamRad && dist > this.burnThroughRangeM * 0.65) {
        const rawJam = THREE.MathUtils.clamp(1.0 - dist / jamRad, 0.18, 0.95);
        const eccmMitigation = this.ewMode === 'ECCM_BURN' ? 0.28 : 1.0;
        maxJam = Math.max(maxJam, rawJam * eccmMitigation);
      }
    }
    this.playerRadarJammedLevel = maxJam;

    for (const v of this.vectors) {
      if (!v.alive) continue;
      v.terrainMaskedFromPlayer = !this.hasLineOfSight(
        player.position,
        v.position,
        sampleTerrain,
        waterLevelM
      );
      v.jammedByPlayer =
        v.faction === 'hostile' &&
        this.ewMode === 'ECM_JAM' &&
        v.position.distanceTo(player.position) < 22000 * this.playerSpec.ewPowerRating;

      v.datalinkVisible =
        !v.terrainMaskedFromPlayer ||
        (!v.isGround && this.friendlyAwacsOnline) ||
        (v.isGround && this.friendlyJtacOnline && jtac!.position.distanceTo(v.position) < 18000);
      const ownPod =
        v.id === this.lockedTargetId &&
        this.selectedWeapon === 'AGM65' &&
        !v.terrainMaskedFromPlayer &&
        v.position.distanceTo(player.position) < 18000;
      v.laserDesignated =
        v.faction === 'hostile' &&
        ((v.isGround && this.friendlyJtacOnline && jtac!.position.distanceTo(v.position) < 15000) ||
          ((v.isGround || Boolean(v.isNaval)) && ownPod));
    }

    this.radarHealth = player.damage.radar;
    this.radar.update(dt, player, this.vectors, this.lockedTargetId, this.radarEnvironment(sampleTerrain, waterLevelM));

    this.ccipTimer -= dt;
    if (this.ccipTimer <= 0) {
      this.ccipTimer = 0.1;
      const wantsCcip = this.selectedWeapon === 'AGM65' && getMunitionBehavior(this.customLoadout.slot3).isBomb;
      this.ccipPoint =
        wantsCcip && !this.getLockedTarget()
          ? computeImpactPoint(player.position, player.velocity, (x, z) => Math.max(waterLevelM, sampleTerrain(x, z)))
          : null;
    }

    // Periodic Proactive AWACS Tactical Orders!
    this.awacsDirectiveTimer -= dt;
    if (this.awacsDirectiveTimer <= 0 && this.friendlyAwacsOnline && this.activeScenario.id !== 'free_mach_run') {
      this.awacsDirectiveTimer = 24.0;
      const curPri = this.vectors.find((v) => v.id === this.awacsAssignedTargetId && v.alive);
      if (!curPri) {
        this.assignAwacsPriorityTarget(player.position, true);
      } else {
        const braa = this.formatBraa(player.position, curPri);
        this.pushRadio(
          'AWACS SKY EYE',
          `<< VECTOR UPDATE: Priority ${curPri.callsign} (${curPri.typeLabel}) ${braa}${this.playerRadarJammedLevel > 0.35 ? ' — Heavy DRFM Jamming, engage ECCM [J]!' : ''} >>`,
          this.playerRadarJammedLevel > 0.35 ? 'warn' : 'info',
          'C2 BRAA'
        );
      }
    }

    this.updateLinks(player, awacs ?? null, jtac ?? null, enemyC2 ?? null, hostileJammers);
    this.updateRadarLock(dt, player);

    const gunTrigger = fireGun || (launchMissile && this.selectedWeapon === 'GUN');
    if (gunTrigger && !this.playerDown && this.gunCooldown <= 0 && this.vulcanAmmo > 0) {
      this.firePlayerVulcan(player);
      this.gunCooldown = this.playerSpec.id === 'a10' ? 0.042 : 0.032;
    }

    if (launchMissile && !this.playerDown && this.selectedWeapon !== 'GUN' && this.missileCooldown <= 0) {
      this.launchPlayerMissile(player, onOpenBayDoors);
    }

    if (deployFlare && (this.flareCount > 0 || this.chaffCount > 0)) {
      this.deployPlayerFlares(player);
    }

    this.clearTrees(player.position);
    this.structures.update(this.strikes.eye ?? player.position);
    this.strikes.step(dt, player, sampleTerrain, waterLevelM);
    this.war.step(dt, player, sampleTerrain, waterLevelM);
    this.updateVectors(dt, player, sampleTerrain, waterLevelM);
    this.updateMunitions(dt, player, emitSmokeThisTick, sampleTerrain, waterLevelM);
    this.updateWrecks(dt, emitSmokeThisTick, waterLevelM, sampleTerrain);
    this.updatePlayerAirframe(player, emitSmokeThisTick, waterLevelM);
    this.effects.update(dt);
    this.craters.ground = sampleTerrain;
    this.ejection.update(dt, (x, z) => Math.max(waterLevelM, sampleTerrain(x, z)), (at) => this.effects.fire(at, new THREE.Vector3(0, -12, 0), 0.7));
    if (player.hp <= 0 && !this.playerDown) {
      this.playerDown = true;
      this.shotDownCount++;
      this.score = Math.max(0, this.score - 1500);
      if (!player.crashed) {
        this.spawnExplosion(player.position, 16, player.position);
        this.ejection.fire(player.position, player.quaternion, player.velocity);
      }
      if (!this.lossCause) this.lossCause = player.crashed ? player.crashCause || 'FLEW INTO THE GROUND' : 'LOST TO DAMAGE';
      this.missionLost = this.sparesLeft <= 0;
      if (!this.missionLost) this.sparesLeft--;
      const next = this.missionLost
        ? 'No jets left. Mission lost.'
        : Number.isFinite(this.sparesLeft)
          ? `Launching a spare, ${this.sparesLeft} left after it.`
          : 'Launching a spare.';
      this.pushRadio('AWACS SKY EYE', `<< ${this.playerSpec.shortName} is down! ${next} >>`, 'alert');
      this.onPlayerDestroyed?.();
    }

    this.threatTimer -= dt;
    if (this.threatTimer <= 0) {
      this.threatTimer = 0.4;
      this.updateThreat(player.position, player.velocity);
    }
    this.judgeMission(dt, player, sampleTerrain, waterLevelM);
    // Boats hiding below do not hold up the next wave.
    const aliveHostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile' && !v.submerged && v.kind !== 'structure').length;
    if (aliveHostiles === 0 && this.activeScenario.respawnWaves) {
      this.waveNumber++;
      const nf =
        this.activeScenario.id === 'free_mach_run'
          ? 0
          : Math.max(1, this.activeScenario.initialHostileFighters + Math.min(3, Math.floor(this.waveNumber / 2)) - this.structures.groundedFighters);
      const nd = Math.max(1, this.activeScenario.initialDrones);
      const ns = this.activeScenario.initialSamSites ?? 0;
      const na = this.activeScenario.initialGroundArmor ?? 0;
      this.rearmPlayer();
      const next = this.airWaveFrom(player);
      this.spawnMissionWave(
        nf,
        nd,
        ns,
        na,
        this.activeScenario.hasIadsC2,
        Boolean(this.activeScenario.hasEwJammer),
        next.at,
        next.headingDeg,
        sampleTerrain,
        waterLevelM
      );
      this.spawnSurfaceGroup(next.at, next.headingDeg, sampleTerrain, waterLevelM);
      if (this.activeScenario.forces) {
        // Allies who survived are not doubled.
        const { loyalWingmen, friendlyArmor, friendlyRockets, friendlyHelos, ...foes } = this.activeScenario.forces;
        const lost = (want = 0, is: (v: VectorEntity) => boolean) => Math.max(0, want - this.vectors.filter((v) => v.alive && v.faction === 'friendly' && is(v)).length);
        const again = { ...foes, loyalWingmen: lost(loyalWingmen, (v) => v.role === 'loyal'), friendlyArmor: lost(friendlyArmor, (v) => v.kind === 'tank'), friendlyRockets: lost(friendlyRockets, (v) => v.kind === 'artillery'), friendlyHelos: lost(friendlyHelos, (v) => v.kind === 'helo') };
        this.war.spawn(again, next.at, next.headingDeg, sampleTerrain, waterLevelM, player.position);
      }
      this.spawnSpecials(next.at, next.headingDeg);
      this.assignAwacsPriorityTarget(player.position, false);
      this.pushRadio(
        'AWACS SKY EYE',
        `<< Sector clear. You are rearmed. Wave ${this.waveNumber} is ${this.layout ? 'leaving the enemy base' : 'on its way'}. >>`,
        'info'
      );
      this.updateThreat(player.position, player.velocity);
      this.warnOfRaid();
    }
  }

  private updateLinks(
    player: FlightState,
    awacs: VectorEntity | null,
    jtac: VectorEntity | null,
    enemyC2: VectorEntity | null,
    hostileJammers: VectorEntity[]
  ): void {
    const links: typeof this.links = [];
    const own = (a: THREE.Vector3, b: THREE.Vector3): number => links.push({ a, b, kind: 'own' });
    if (awacs) {
      own(awacs.position, player.position);
      if (jtac) own(awacs.position, jtac.position);
    }
    if (jtac) {
      own(player.position, jtac.position);
      for (const v of this.vectors) if (v.alive && v.laserDesignated) own(jtac.position, v.position);
    }
    if (enemyC2) {
      for (const v of this.vectors) {
        if (v.alive && v.faction === 'hostile' && v.id !== enemyC2.id && ['sam', 'shorad', 'fighter', 'ew_jammer'].includes(v.kind)) links.push({ a: enemyC2.position, b: v.position, kind: 'foe' });
      }
    }
    for (const jam of hostileJammers) if (jam.position.distanceTo(player.position) < (jam.ewJamRadiusM ?? 20000)) links.push({ a: jam.position, b: player.position, kind: 'jam' });
    const locked = this.ewMode === 'ECM_JAM' ? this.getLockedTarget() : null;
    if (locked) links.push({ a: player.position, b: locked.position, kind: 'jam' });
    this.links = links;
  }

  /** Heat seekers and cameras see less far in cloud and rain. Radar and satellite guidance are not affected. */
  private seekerWeather(): number {
    if (this.selectedWeapon === 'AIM9X') return this.conditions.heatRange;
    return this.selectedWeapon === 'AGM65' ? this.conditions.opticalRange : 1;
  }

  private updateRadarLock(dt: number, player: FlightState): void {
    const playerFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
    const wepSpec = this.getActiveSlotMunitionSpec();
    let current = this.getLockedTarget();

    if (!current) {
      let bestScore = Infinity;
      for (const v of this.vectors) {
        if (!v.alive || v.faction !== 'hostile') continue;
        if (this.selectedWeapon === 'AGM88' && !v.radarEmitting && !v.ewJammingActive) continue;
        if ((this.selectedWeapon === 'AIM120' || this.selectedWeapon === 'AIM9X') && (v.isGround || v.isNaval)) continue;
        if (this.selectedWeapon === 'AGM65' && !v.isGround && !v.isNaval) continue;
        if (!this.isLockable(v)) continue;

        const toV = v.position.clone().sub(player.position);
        const dist = toV.length();
        if (dist > wepSpec.maxRangeKm * 1000 * 1.18 * this.seekerWeather()) continue;
        const angle = Math.acos(THREE.MathUtils.clamp(toV.divideScalar(dist).dot(playerFwd), -1, 1));
        if (angle < THREE.MathUtils.degToRad(66)) {
          let roleBonus = 0;
          if (this.selectedWeapon === 'AGM88' && (v.kind === 'ew_jammer' || v.kind === 'c2_radar' || v.kind === 'sam'))
            roleBonus = -20000;
          if (this.selectedWeapon === 'AGM65' && (v.isGround || v.isNaval)) roleBonus = -16000;
          if (v.awacsPriorityTarget) roleBonus -= 5000;
          const score = angle * 4000 + dist * 0.25 + roleBonus;
          if (score < bestScore) {
            bestScore = score;
            current = v;
          }
        }
      }
      if (current) {
        this.lockedTargetId = current.id;
        this.radarLockProgress = 0.35;
      }
    }

    if (!current) {
      this.radarLockProgress = 0;
      return;
    }

    if (!this.isLockable(current)) {
      this.radarLockProgress = Math.max(0, this.radarLockProgress - dt * 1.4);
      if (this.radarLockProgress <= 0) this.lockedTargetId = null;
      return;
    }

    const toTarget = current.position.clone().sub(player.position);
    const dist = toTarget.length();
    const angleDeg = THREE.MathUtils.radToDeg(
      Math.acos(THREE.MathUtils.clamp(toTarget.normalize().dot(playerFwd), -1, 1))
    );

    const maxCone = this.selectedWeapon === 'AIM9X' ? 75 : 65;
    const maxRange = Math.max(11000, wepSpec.maxRangeKm * 1000 * 1.15) * this.seekerWeather();

    // Home-On-Jam (HOJ) locks INSTANTLY onto active EW jammers when using ARMs or ECCM!
    const isHojLock =
      Boolean(current.ewJammingActive) &&
      (this.selectedWeapon === 'AGM88' || (wepSpec.hojCapable && this.ewMode === 'ECCM_BURN'));

    // Hostile EW jamming slows conventional radar lock beyond burn-through range unless ECCM or IR seeker is used!
    const jamSlowdown =
      isHojLock || this.selectedWeapon === 'AIM9X' || dist <= this.burnThroughRangeM
        ? 1.0
        : Math.max(0.28, 1.0 - this.playerRadarJammedLevel * 0.78);

    if (angleDeg <= maxCone && dist <= maxRange) {
      const lockRate = isHojLock ? 2.6 : 1.85 * jamSlowdown;
      this.radarLockProgress = Math.min(1, this.radarLockProgress + dt * lockRate);
    } else {
      this.radarLockProgress = Math.max(0, this.radarLockProgress - dt * 0.9);
      if (this.radarLockProgress <= 0 && angleDeg > 85) {
        this.lockedTargetId = null;
      }
    }
  }

  private firePlayerVulcan(player: FlightState): void {
    this.vulcanAmmo = Math.max(0, this.vulcanAmmo - 3);
    const isA10 = this.playerSpec.id === 'a10';
    const muzzleLocal = isA10
      ? new THREE.Vector3(0, -0.38, -8.2)
      : new THREE.Vector3(1.35, 0.18, -2.5);
    const spawnPos = player.position.clone().add(muzzleLocal.applyQuaternion(player.quaternion));

    const spread = isA10 ? 0.0075 : 0.0055;
    const gunDir = new THREE.Vector3(
      (Math.random() - 0.5) * spread,
      (Math.random() - 0.5) * spread,
      -1
    )
      .normalize()
      .applyQuaternion(player.quaternion);

    const bulletVel = player.velocity.clone().addScaledVector(gunDir, 1040);
    const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    if (isA10) mesh.scale.set(1.6, 1.6, 1.35);
    mesh.position.copy(spawnPos);
    mesh.quaternion.copy(player.quaternion);
    this.group.add(mesh);

    this.munitions.push({
      id: `bul_${this.nextEntitySeq++}`,
      kind: 'BULLET',
      ownerId: 'player',
      faction: 'player',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: bulletVel,
      quaternion: player.quaternion.clone(),
      targetId: null,
      pitbull: false,
      datalinkSupported: false,
      age: 0,
      maxLifetime: 2.5,
      motorBurnTime: 0,
      alive: true,
      mesh,
    });
  }

  private launchPlayerMissile(player: FlightState, onOpenBayDoors: () => void): void {
    let kind: 'AIM120' | 'AIM9X' | 'AGM88' | 'AGM65' =
      this.selectedWeapon === 'AGM88'
        ? 'AGM88'
        : this.selectedWeapon === 'AGM65'
          ? 'AGM65'
          : this.selectedWeapon === 'AIM9X'
            ? 'AIM9X'
            : 'AIM120';

    if (kind === 'AIM120' && this.aim120Count <= 0) {
      if (this.aim9xCount > 0) kind = 'AIM9X';
      else {
        this.pushRadio('WEAPONS', `<< ${this.customLoadout.slot1} depleted! Press [R] to rearm via Link-16. >>`, 'warn');
        return;
      }
    } else if (kind === 'AIM9X' && this.aim9xCount <= 0) {
      this.pushRadio('WEAPONS', `<< ${this.customLoadout.slot2} rails empty! Press [R] to rearm. >>`, 'warn');
      return;
    } else if (kind === 'AGM88' && this.agm88Count <= 0) {
      this.pushRadio('WEAPONS', `<< ${this.customLoadout.slot4} depleted! Press [R] to rearm. >>`, 'warn');
      return;
    } else if (kind === 'AGM65' && this.agm65Count <= 0) {
      this.pushRadio('WEAPONS', `<< ${this.customLoadout.slot3} depleted! Press [R] to rearm. >>`, 'warn');
      return;
    }

    const slotNum = kind === 'AIM120' ? 1 : kind === 'AIM9X' ? 2 : kind === 'AGM65' ? 3 : 4;
    const mSpec = this.getActiveSlotMunitionSpec(slotNum);

    const designated = this.radarLockProgress >= 0.65 ? this.getLockedTarget() : null;
    if (designated && !this.canEngage(kind, designated)) {
      this.missileCooldown = 0.4;
      this.pushRadio('WEAPONS', `<< ${mSpec.shortHud} cannot engage ${designated.typeLabel}. Change weapon or press [Tab]. >>`, 'warn');
      return;
    }

    if (kind === 'AIM120') {
      this.aim120Count--;
      onOpenBayDoors();
    } else if (kind === 'AGM88') {
      this.agm88Count--;
      onOpenBayDoors();
    } else if (kind === 'AGM65') {
      this.agm65Count--;
      onOpenBayDoors();
    } else {
      this.aim9xCount--;
    }

    this.missileCooldown = 0.48;
    const locked = this.radarLockProgress >= 0.65 ? this.getLockedTarget() : null;

    const bayOffset =
      kind === 'AIM9X'
        ? new THREE.Vector3(this.aim9xCount % 2 === 0 ? -1.6 : 1.6, -0.2, -1.4)
        : new THREE.Vector3(this.nextEntitySeq % 2 === 0 ? -0.6 : 0.6, -0.85, -0.8);

    const spawnPos = player.position.clone().add(bayOffset.applyQuaternion(player.quaternion));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
    const dist = locked ? locked.position.distanceTo(player.position) : 0;
    const behavior = getMunitionBehavior(mSpec.code);
    const loftUp = behavior.profile === 'loft' && dist > 10000 ? 22 : -7;
    const track = this.radar.getTrack(this.lockedTargetId);
    // A jammed or absent satellite signal shows up as a fixed offset, unless a laser takes over the last stretch.
    const gnssError =
      behavior.guidance === 'gnss' && locked && !locked.laserDesignated
        ? this.space.gnssErrorM(locked.position, this.hostileJammerList())
        : 0;
    const errorDir = Math.random() * Math.PI * 2;
    const eject = new THREE.Vector3(0, loftUp, 0).applyQuaternion(player.quaternion);
    const initVel = player.velocity.clone().add(eject).addScaledVector(fwd, behavior.isBomb ? 0 : 64);

    const mesh = createMissileModel(missileModelFor(mSpec.code));
    mesh.position.copy(spawnPos);
    mesh.quaternion.copy(player.quaternion);
    this.group.add(mesh);

    const isHoj = Boolean(locked?.ewJammingActive && mSpec.hojCapable);

    this.munitions.push({
      id: `msl_${this.nextEntitySeq++}`,
      kind,
      munitionCode: mSpec.code,
      ownerId: 'player',
      faction: 'player',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: initVel,
      quaternion: player.quaternion.clone(),
      targetId: locked ? locked.id : null,
      aimPoint: locked ? (track?.position ?? locked.position).clone() : undefined,
      aimError: new THREE.Vector3(Math.cos(errorDir) * gnssError, 0, Math.sin(errorDir) * gnssError),
      homeOnJam: isHoj,
      pitbull: kind !== 'AIM120' || dist < 9500 || isHoj,
      datalinkSupported: this.friendlyAwacsOnline || this.friendlyJtacOnline,
      maxSpeedMps: mSpec.maxSpeedMps,
      maxGLoad: mSpec.maxG,
      damage: mSpec.damage,
      age: 0,
      maxLifetime: Math.max(18, (mSpec.maxRangeKm * 1000 * 1.3) / Math.min(620, mSpec.maxSpeedMps)),
      motorBurnTime: mSpec.motorBurnSec,
      alive: true,
      mesh,
    });

    this.onMissileLaunched?.();
    const tag = isHoj ? ' [HOME-ON-JAM]' : locked?.laserDesignated ? ' [JTAC LASE]' : '';
    this.pushRadio(
      this.playerSpec.shortName,
      `<< ${mSpec.brevityCall} away${locked ? ` on ${locked.callsign}` : ''}${tag}! >>`,
      'info'
    );
  }

  private launchFriendlySupportMissile(shooter: VectorEntity, target: VectorEntity): void {
    const spawnPos = shooter.position.clone().add(new THREE.Vector3(0, -1.0, 0));
    const fwd = target.position.clone().sub(shooter.position).normalize();
    const mesh = createMissileModel(missileModelFor(this.customLoadout.slot1));
    mesh.position.copy(spawnPos);
    this.group.add(mesh);

    this.munitions.push({
      id: `fmsl_${this.nextEntitySeq++}`,
      kind: 'AIM120',
      munitionCode: this.customLoadout.slot1,
      ownerId: shooter.id,
      faction: 'friendly',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: shooter.velocity.clone().addScaledVector(fwd, 95),
      quaternion: shooter.quaternion.clone(),
      targetId: target.id,
      pitbull: true,
      datalinkSupported: true,
      maxSpeedMps: 1280,
      maxGLoad: 40,
      damage: 185,
      age: 0,
      maxLifetime: 26,
      motorBurnTime: 9.5,
      alive: true,
      mesh,
    });
  }

  private deployPlayerFlares(player: FlightState): void {
    this.flareCount = Math.max(0, this.flareCount - 2);
    this.chaffCount = Math.max(0, this.chaffCount - 2);
    this.releaseCountermeasures('player', 'player', player.position, player.quaternion, player.velocity);
    this.onFlareDeployed?.();
  }

  /** One flare and one chaff bundle to each side. Each inbound seeker judges them in updateMunitions. */
  public releaseCountermeasures(
    ownerId: string,
    faction: VectorFaction,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
    velocity: THREE.Vector3
  ): void {
    for (const side of [-1, 1]) {
      const pos = position.clone().add(new THREE.Vector3(side * 1.1, -0.5, 4.2).applyQuaternion(quaternion));
      const vel = velocity.clone().add(new THREE.Vector3(side * 24, -18, 15).applyQuaternion(quaternion));
      const mesh = new THREE.Mesh(this.flareGeo, this.flareMat);
      mesh.position.copy(pos);
      this.group.add(mesh);
      this.munitions.push({
        id: `flr_${this.nextEntitySeq++}`,
        kind: 'FLARE',
        ownerId,
        faction,
        position: pos,
        prevPosition: pos.clone(),
        velocity: vel,
        quaternion: new THREE.Quaternion(),
        targetId: null,
        pitbull: false,
        datalinkSupported: false,
        age: 0,
        maxLifetime: 3.6,
        motorBurnTime: 3.6,
        alive: true,
        mesh,
      });
    }
  }

  /** Launches a decoy that flies ahead and looks like the player's jet to every radar. */
  public launchDecoy(player: FlightState): boolean {
    if (this.decoyCount <= 0 || this.playerDown) {
      this.pushRadio('EW SUITE', '<< No decoys left. Press [R] to rearm. >>', 'warn');
      return false;
    }
    this.decoyCount--;
    this.spawnVector({
      callsign: `DECOY ${2 - this.decoyCount}`,
      typeLabel: 'ADM-160 STYLE DECOY',
      rwrCode: 'DC',
      faction: 'friendly',
      kind: 'decoy',
      position: player.position.clone().add(new THREE.Vector3(0, -3, 0)),
      headingDeg: player.headingDeg,
      speedMps: 290,
    });
    this.pushRadio('EW SUITE', '<< Decoy away. Enemy radars now see two of you. >>', 'info');
    return true;
  }

  public triggerCounterspace(): boolean {
    if (this.space.triggerCounterspace() === 'cooldown') {
      this.pushRadio('SPACE CMD', `<< Counterspace recharging: ${Math.ceil(this.space.counterspaceCooldown)} s. >>`, 'warn', 'ORBITAL');
      return false;
    }
    this.playerExposedSec = 0;
    this.pushRadio('SPACE CMD', '<< Hostile reconnaissance satellite dazzled for 45 seconds. >>', 'info', 'ORBITAL');
    return true;
  }

  public cycleRadarMode(): RadarMode {
    const mode = this.radar.cycleMode();
    this.pushRadio('RADAR', `<< ${this.playerSpec.radarName}: ${mode} >>`, 'info', 'SENSOR');
    return mode;
  }

  public getTrackFor(v: VectorEntity): RadarTrack | null {
    return this.radar.getTrack(v.id);
  }

  private hostileJammerList(): Array<{ position: THREE.Vector3; radiusM: number }> {
    return this.vectors
      .filter((v) => v.alive && v.faction === 'hostile' && v.ewJammingActive)
      .map((v) => ({ position: v.position, radiusM: v.ewJamRadiusM ?? 18000 }));
  }

  private radarEnvironment(sampleTerrain: (x: number, z: number) => number, waterLevelM: number): RadarEnvironment {
    return {
      ewMode: this.ewMode,
      power: (0.85 + 0.25 * (this.playerSpec.stats.airToAir / 100)) * Math.max(0.12, this.radarHealth ** 2),
      jammers: this.hostileJammerList(),
      awacsOnline: this.friendlyAwacsOnline,
      jtac:
        this.vectors.find((v) => v.alive && v.faction === 'friendly' && v.ncwNodeRole === 'jtac') ?? null,
      sampleTerrain,
      waterLevelM,
    };
  }

  /** Whether the selected weapon has any sensor data on this contact. */
  private isLockable(v: VectorEntity): boolean {
    if (v.submerged) return false;
    const track = this.radar.getTrack(v.id);
    if (this.selectedWeapon === 'AGM88') return Boolean(v.radarEmitting || v.ewJammingActive || track);
    // Infrared seekers and the targeting pod only need to see the target.
    if (this.selectedWeapon === 'AIM9X') return !v.terrainMaskedFromPlayer || track !== null;
    if (this.selectedWeapon === 'AGM65') return v.laserDesignated || (track !== null && !track.bearingOnly);
    return track !== null && (!track.bearingOnly || Boolean(v.ewJammingActive && this.ewMode === 'ECCM_BURN'));
  }

  private handleIsrPass(friendly: boolean, name: string): void {
    if (friendly) {
      let n = 0;
      for (const v of this.vectors) {
        if (!v.alive || v.submerged || v.faction !== 'hostile' || (!v.isGround && !v.isNaval)) continue;
        this.radar.report(v, 'space', 1, false);
        n++;
      }
      if (n > 0) this.pushRadio('SPACE CMD', `<< ${name} pass complete: ${n} surface targets fixed. >>`, 'info', 'ORBITAL');
    } else {
      this.playerExposedSec = 22;
      this.pushRadio('SPACE CMD', `<< ${name} is overhead and passing your position to enemy air defence. Dazzle it with [P]. >>`, 'warn', 'ORBITAL');
    }
  }

  /** While its command node lives, the enemy takes turns jamming satellite navigation and communications. */
  private updateHostileCounterspace(dt: number, c2Alive: boolean): void {
    if (!c2Alive || this.structures.isLost('uplink')) return;
    this.hostileCounterspaceTimer -= dt;
    if (this.hostileCounterspaceTimer > 0) return;
    this.hostileCounterspaceTimer = 95;
    const role = this.hostileCounterspaceIdx++ % 2 === 0 ? 'GNSS' : 'SATCOM';
    this.space.deny(role, 20);
    this.pushRadio(
      'SPACE CMD',
      role === 'GNSS'
        ? '<< Satellite navigation jammed for 20 s. Lase targets or hold satellite-guided weapons. >>'
        : '<< Satellite datalink jammed for 20 s. Distant AWACS picture is lost. >>',
      'warn',
      'ORBITAL'
    );
  }

  /** The nearest thing that looks like the player: the player, or a decoy. */
  private pickHostileAim(from: VectorEntity, player: FlightState, rangeM: number): string | null {
    let best: string | null = null;
    let bestD = rangeM;
    const allies = this.difficulty.attacksAllies;
    if (allies !== 'none') {
      const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(from.quaternion);
      for (const v of this.vectors) {
        if (!v.alive || v.faction !== 'friendly') continue;
        if (v.kind !== 'fighter' && (allies !== 'everything' || (v.kind !== 'awacs' && v.kind !== 'uav' && v.kind !== 'helo'))) continue;
        const to = v.position.clone().sub(from.position);
        // The player stays the main threat: allies are chosen only when clearly nearer.
        const d = to.length() * 1.5;
        if (d >= bestD || (from.kind === 'fighter' && to.normalize().dot(nose) < 0.8)) continue;
        best = v.id;
        bestD = d;
      }
    }
    if (!this.playerDown && !from.terrainMaskedFromPlayer) {
      const d = from.position.distanceTo(player.position);
      if (d < bestD) {
        best = 'player';
        bestD = d;
      }
    }
    for (const v of this.vectors) {
      if (!v.alive || v.kind !== 'decoy') continue;
      const d = v.position.distanceTo(from.position);
      if (d < Math.min(bestD, (from.adsBaseRangeM ?? 15000) || 15000)) {
        best = v.id;
        bestD = d;
      }
    }
    return best;
  }

  public mayEngagePlayer(): boolean {
    return this.getIncomingMissilesOnPlayer().length < this.difficulty.maxInbound;
  }

  /** Salvo shooters follow the first missile with another two seconds later. */
  private nextShotIn(v: VectorEntity, pause: number): number {
    v.salvoShot = ((v.salvoShot ?? 0) + 1) % this.difficulty.salvo;
    return v.salvoShot === 0 ? pause * this.difficulty.enemyPause : 2;
  }

  /** Guns and short-range missiles shoot down incoming weapons one at a time, so a salvo can overwhelm them. */
  public updatePointDefence(v: VectorEntity, dt: number): void {
    v.pointDefenceCooldown = Math.max(0, (v.pointDefenceCooldown ?? 0) - dt);
    if (v.pointDefenceCooldown > 0) return;
    const reach = v.isNaval ? 6500 : 4800;
    const inbound = this.munitions.find(
      (m) =>
        m.alive &&
        (m.faction === 'hostile') !== (v.faction === 'hostile') &&
        (m.kind === 'AGM65' || m.kind === 'AGM88') &&
        m.age > 1 &&
        // Ships cover their neighbours with guns only; otherwise a formation stops every salvo.
        m.position.distanceTo(v.position) < (v.isNaval && m.targetId !== v.id ? 1200 : reach)
    );
    if (!inbound) return;
    v.pointDefenceCooldown = 2.3;
    let pk = (v.isNaval ? 0.26 : 0.3) * (v.faction === 'hostile' ? this.difficulty.enemyShield : 1);
    if (inbound.velocity.length() > 750) pk *= 0.6;
    if (inbound.position.y - v.position.y < 45) pk *= 0.65;
    if (inbound.munitionCode === 'AGM-158C') pk *= 0.65;
    if (this.ewMode === 'ECM_JAM' && v.faction === 'hostile') pk *= 0.7;
    if (v.isNaval && inbound.targetId !== v.id) pk *= 0.5;
    this.spawnTracerBurst(v, inbound.position.clone().addScaledVector(inbound.velocity, 0.4));
    if (Math.random() < pk) {
      this.effects.explosion(inbound.position, 9);
      this.destroyMunition(inbound);
      if (v.faction === 'friendly') this.pushRadio(v.callsign, '<< Guns stopped an incoming missile. >>', 'info', 'ALLIED SHIP');
      else this.pushRadio('AWACS SKY EYE', `<< ${v.callsign} shot down your ${inbound.munitionCode ?? 'weapon'}. Fire a salvo. >>`, 'warn');
    }
  }

  /** Iron Dome and THAAD fire at enemy missiles aimed at the player or allies, one interceptor each. */
  private updateMissileShield(v: VectorEntity, dt: number): void {
    v.pointDefenceCooldown = Math.max(0, (v.pointDefenceCooldown ?? 0) - dt);
    if (v.pointDefenceCooldown > 0 || !v.missileShield || (v.roundsLeft ?? 0) <= 0) return;
    const s = MISSILE_SHIELDS[v.missileShield];
    const inbound = this.munitions.find((m) => {
      if (!m.alive || m.faction !== 'hostile' || m.age < 1.5) return false;
      const covers = v.missileShield === 'low' ? LOW_SHIELD_STOPS : HIGH_SHIELD_STOPS;
      if (!covers.has(m.kind)) return false;
      const alt = m.position.y - v.position.y;
      return (
        alt >= s.minAltM &&
        alt <= s.maxAltM &&
        m.position.distanceTo(v.position) < s.reachM &&
        !this.interceptors.some((i) => i.targetId === m.id)
      );
    });
    if (!inbound) return;
    v.pointDefenceCooldown = s.reloadSec;
    v.roundsLeft = (v.roundsLeft ?? 1) - 1;
    const mesh = createMissileModel(v.missileShield === 'high' ? 'long' : 'medium');
    mesh.position.copy(v.position).add(new THREE.Vector3(0, 6, 0));
    this.group.add(mesh);
    this.effects.launchBlast(mesh.position);
    this.interceptors.push({
      mesh,
      velocity: inbound.position.clone().sub(mesh.position).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize().multiplyScalar(160),
      targetId: inbound.id,
      shield: s,
      age: 0,
      trailFrom: mesh.position.clone(),
      battery: v.callsign,
    });
    if (inbound.kind !== 'ROCKET') this.pushRadio(v.callsign, inbound.kind === 'BALLISTIC' ? '<< Interceptor away on the ballistic missile. >>' : '<< Interceptor away on the missile inbound to you. >>', 'info', 'ALLIED ADS');
  }

  private updateInterceptors(dt: number): void {
    this.interceptors = this.interceptors.filter((i) => {
      i.age += dt;
      const m = this.munitions.find((x) => x.id === i.targetId && x.alive);
      const pos = i.mesh.position;
      if (!m || i.age > 22) {
        this.group.remove(i.mesh);
        return false;
      }
      const speed = Math.min(i.shield.topSpeed, i.velocity.length() + i.shield.accel * dt);
      const range = pos.distanceTo(m.position);
      const closing = i.velocity.clone().sub(m.velocity).dot(m.position.clone().sub(pos)) / Math.max(1, range);
      const lead = Math.min(6, range / Math.max(300, closing));
      const want = m.position.clone().addScaledVector(m.velocity, lead).sub(pos).normalize();
      i.velocity.normalize().lerp(want, Math.min(1, dt * 3.5)).normalize().multiplyScalar(speed);
      const prev = pos.clone();
      pos.addScaledVector(i.velocity, dt);
      i.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), i.velocity.clone().normalize());
      this.effects.missileTrail(i.trailFrom, pos, 1, i.age < 7);
      i.trailFrom.copy(pos);
      if (this.distanceSegmentToPoint(prev, pos, m.position) > 45) return true;
      // Reached the missile: one try.
      this.group.remove(i.mesh);
      this.effects.explosion(pos, 9);
      if (Math.random() < i.shield.pk) {
        this.destroyMunition(m);
        if (m.kind !== 'ROCKET') this.pushRadio(i.battery, m.kind === 'BALLISTIC' ? '<< Ballistic missile destroyed! >>' : '<< Inbound missile destroyed. >>', 'kill', 'ALLIED ADS');
      } else if (m.kind !== 'ROCKET') {
        this.pushRadio(i.battery, m.kind === 'BALLISTIC' ? '<< Interceptor missed the ballistic missile! >>' : '<< Interceptor missed. Defend yourself! >>', 'warn', 'ALLIED ADS');
      }
      return false;
    });
  }

  /** Emission control. Batteries cued by a command radar stay dark until needed and duck incoming ARMs. */
  private updateEmissions(v: VectorEntity, dt: number, dist: number, effRange: number): void {
    v.radarSilentSec = Math.max(0, (v.radarSilentSec ?? 0) - dt);
    if (v.radarSilentSec > 0) {
      v.radarEmitting = false;
      return;
    }
    for (const m of this.munitions) {
      if (!m.alive || m.kind !== 'AGM88' || m.targetId !== v.id) continue;
      if (m.position.distanceTo(v.position) > 9000) continue;
      m.judgedDecoys ??= new Set();
      if (m.judgedDecoys.has(v.id)) continue;
      m.judgedDecoys.add(v.id);
      if (Math.random() < (this.hostileIadsLinked ? 0.65 : 0.3) * this.difficulty.enemyShield) {
        v.radarSilentSec = 11;
        v.radarEmitting = false;
        this.pushRadio('AWACS ELINT', `<< ${v.callsign} shut its radar down. ARM is flying on memory. >>`, 'info', 'EW ELINT');
        return;
      }
    }
    v.radarEmitting = v.isNaval || !this.hostileIadsLinked || dist < effRange * this.difficulty.radarOnAt || this.playerExposedSec > 0;
  }

  public getEffectiveAdsRangeM(sam: VectorEntity): number {
    const base = sam.adsBaseRangeM ?? 18500;
    if (sam.faction === 'friendly') return base;
    const iadsMult = (this.hostileIadsLinked || sam.isNaval ? 1.0 : 0.54) * (sam.isNaval ? 1 : this.structures.radarPower);
    const cueMult = this.playerExposedSec > 0 ? 1.15 : 1.0;
    // Active player ECM jamming or LPI stealth shrinks enemy SAM radar lock envelope!
    const stealthMult =
      this.ewMode === 'STBY' && this.playerSpec.stats.stealth >= 88
        ? 0.62
        : this.playerSpec.stats.stealth >= 88
          ? 0.78
          : 1.0;
    const ecmMult = this.ewMode === 'ECM_JAM' ? Math.max(0.42, 0.58 / this.playerSpec.ewPowerRating) : 1.0;
    return base * iadsMult * cueMult * Math.min(stealthMult, ecmMult);
  }

  private updateVectors(
    dt: number,
    player: FlightState,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    const hostileEyes = this.vectors.some((v) => v.alive && v.faction === 'hostile' && v.kind === 'awacs');
    for (const v of this.vectors) {
      if (!v.alive) continue;
      v.aiTimer += dt;
      v.fireCooldown -= dt;
      v.lockingPlayer = false;

      const dish = v.mesh?.getObjectByName('rotating_radar');
      if (dish) dish.rotation.y = v.aiTimer * 1.9;

      if (v.kind === 'decoy') {
        const ground = Math.max(waterLevelM, sampleTerrain(v.position.x, v.position.z));
        v.position.addScaledVector(v.velocity, dt);
        v.position.y = Math.max(v.position.y, ground + 260);
        v.mesh?.position.copy(v.position);
        if (v.aiTimer > 60) {
          v.alive = false;
          if (v.mesh) this.group.remove(v.mesh);
        }
        continue;
      }

      if (v.raidTargetId) {
        this.flyRaider(v, dt, player, sampleTerrain, waterLevelM);
        continue;
      }

      if (this.war.updateVector(v, dt, player)) continue;

      if (v.isGround || v.isNaval) {
        if (v.isNaval) {
          this.steerShip(v, dt, sampleTerrain, waterLevelM);
        }

        if (v.faction === 'hostile') {
          const dist = v.position.distanceTo(player.position);
          const effRange = this.getEffectiveAdsRangeM(v);
          if (v.kind === 'sam' || v.kind === 'c2_radar' || v.isNaval) this.updateEmissions(v, dt, dist, effRange);
          if (v.kind === 'shorad' || v.isNaval) this.updatePointDefence(v, dt);

          // A battery or ship that has lost half its strength has lost its fire-control radar.
          const blinded = v.hp < v.maxHp * 0.45;
          if (blinded) v.radarEmitting = false;
          if (v.isNaval && !blinded) this.strikeAlliedShip(v, dt);

          if ((v.kind === 'sam' || v.isNaval) && v.radarEmitting && (v.roundsLeft ?? 0) > 0) {
            const aim = this.pickHostileAim(v, player, effRange);
            const tooLow = aim === 'player' && player.altitudeAglM <= 45;
            if (aim && !tooLow) {
              v.lockingPlayer = aim === 'player';
              if (v.fireCooldown <= 0 && (aim !== 'player' || this.mayEngagePlayer())) {
                v.fireCooldown = this.nextShotIn(v, (this.hostileIadsLinked || v.isNaval ? 11 : 17) + Math.random() * 5);
                v.roundsLeft = (v.roundsLeft ?? 1) - 1;
                this.launchSam(v, aim);
              }
            }
          }
          if (
            (v.kind === 'shorad' || v.isNaval) &&
            dist < (v.isNaval ? 3200 : 4200) &&
            !v.terrainMaskedFromPlayer &&
            !this.playerDown &&
            (v.roundsLeft ?? 0) > 0
          ) {
            v.lockingPlayer = true;
            if (MISSILE_ONLY_SHORAD.test(v.typeLabel)) {
              if (v.fireCooldown <= 0 && this.mayEngagePlayer()) {
                v.fireCooldown = 13 * this.difficulty.enemyPause;
                v.roundsLeft = (v.roundsLeft ?? 1) - 4;
                this.launchSam(v, 'player');
              }
            } else if (v.isNaval ? v.aiTimer % 1.8 < dt : v.fireCooldown <= 0) {
              if (!v.isNaval) {
                v.fireCooldown = 1.65;
                v.roundsLeft = (v.roundsLeft ?? 1) - 1;
              }
              this.fireShoradAaaBurst(v, player);
            }
          }
        } else if (v.missileShield) {
          this.updateMissileShield(v, dt);
        } else if (v.isNaval) this.updatePointDefence(v, dt);
        if (v.faction === 'friendly' && !v.missileShield && (v.kind === 'sam' || v.isNaval) && v.fireCooldown <= 0) {
          const intruder = this.vectors.find(
            (h) =>
              h.alive &&
              h.faction === 'hostile' &&
              !h.isGround &&
              !h.isNaval &&
              h.position.distanceTo(v.position) < Math.min(h.kind === 'helo' ? 4200 : Infinity, v.adsBaseRangeM ?? 18500) &&
              // Helicopters come in behind the hills.
              (h.kind !== 'helo' || this.hasLineOfSight(v.position, h.position, sampleTerrain, waterLevelM))
          );
          if (intruder) {
            v.fireCooldown = 16;
            this.launchFriendlySupportMissile(v, intruder);
            this.pushRadio(v.callsign, `<< ${v.typeLabel} engaging ${intruder.callsign}! >>`, 'info', 'ALLIED ADS');
          }
        }
        continue;
      }

      const desiredDir = new THREE.Vector3();

      if (v.kind === 'awacs' || v.kind === 'uav' || v.kind === 'drone') {
        const angle = v.aiTimer * (v.speedMps / v.orbitRadiusM);
        const targetPt = new THREE.Vector3(
          v.waypointOrigin.x + Math.cos(angle) * v.orbitRadiusM,
          v.waypointOrigin.y + Math.sin(v.aiTimer * 0.25) * 110,
          v.waypointOrigin.z + Math.sin(angle) * v.orbitRadiusM
        );
        desiredDir.copy(targetPt).sub(v.position).normalize();
      } else if (v.faction === 'friendly' && v.kind === 'fighter') {
        // Friendly CAP Wingman patrols near player & prosecutes bandits!
        const danger = this.munitions.find((m) => m.alive && m.faction === 'hostile' && m.targetId === v.id && m.position.distanceTo(v.position) < 4500);
        if (danger && (v.flaresLeft ?? 0) > 0 && v.aiTimer % 0.7 < dt) {
          v.flaresLeft = (v.flaresLeft ?? 0) - 1;
          this.releaseCountermeasures(v.id, 'friendly', v.position, v.quaternion, v.velocity);
        }
        const bandit =
          this.getLockedTarget() ??
          this.vectors.find((h) => h.alive && h.faction === 'hostile' && !h.isGround && !h.isNaval && h.position.distanceTo(v.position) < 18000);
        if (danger) {
          v.aiPhase = 'evade';
          desiredDir.crossVectors(danger.position.clone().sub(v.position).normalize(), new THREE.Vector3(0, 1, 0)).setY(-0.15).normalize();
        } else if (bandit && !bandit.isGround && !bandit.isNaval) {
          v.aiPhase = 'intercept';
          desiredDir.copy(bandit.position).sub(v.position).normalize();
          const distB = v.position.distanceTo(bandit.position);
          if (distB < 13500 && distB > 1800 && v.fireCooldown <= 0) {
            v.fireCooldown = 18;
            // Two shots of their own, so the fight stays the player's. Orders always count.
            if ((v.roundsLeft ?? 0) > 0) this.launchFriendlySupportMissile(v, bandit);
            v.roundsLeft = Math.max(0, (v.roundsLeft ?? 0) - 1);
          }
        } else {
          v.aiPhase = 'patrol';
          this.flyFormation(v, player, desiredDir);
        }
      } else if (v.faction === 'hostile' && v.kind === 'fighter') {
        const toPlayer = player.position.clone().sub(v.position);
        const dist = toPlayer.length();
        // Same radar equation the player's own set uses, against the player's signature.
        const playerRcs =
          this.playerSpec.stats.stealth >= PLAYER_RCS_STEALTH ? (this.ewMode === 'STBY' ? 0.07 : 0.4) : 2.5;
        const detectRange =
          22000 * Math.pow(playerRcs, 0.25) * (this.ewMode === 'ECM_JAM' ? 0.6 : 1) * (this.playerExposedSec > 0 ? 1.4 : 1) *
          (hostileEyes ? 1.25 : 1);
        v.crankSec = Math.max(0, (v.crankSec ?? 0) - dt);

        const threatened = this.munitions.some(
          (m) =>
            (m.faction === 'player' || m.faction === 'friendly') &&
            m.alive &&
            m.targetId === v.id &&
            m.position.distanceTo(v.position) < this.difficulty.enemyEvadeAtM
        );

        if (threatened) {
          v.aiPhase = 'evade';
          const rightNotch = new THREE.Vector3()
            .crossVectors(toPlayer.normalize(), new THREE.Vector3(0, 1, 0))
            .normalize();
          desiredDir.copy(rightNotch).add(new THREE.Vector3(0, -0.18, 0)).normalize();
          const close = this.munitions.some(
            (m) => m.alive && m.targetId === v.id && m.position.distanceTo(v.position) < 2600
          );
          if (close && (v.flaresLeft ?? 0) > 0 && v.fireCooldown < 100 && v.aiTimer % 0.7 < dt) {
            v.flaresLeft = (v.flaresLeft ?? 0) - 1;
            this.releaseCountermeasures(v.id, 'hostile', v.position, v.quaternion, v.velocity);
          }
        } else if (!this.playerDown && dist < detectRange && (!v.terrainMaskedFromPlayer || this.hostileIadsLinked)) {
          v.aiPhase = 'intercept';
          const lockRange = Math.min(16500, detectRange * 0.75);
          v.lockingPlayer = dist < lockRange && !v.terrainMaskedFromPlayer;
          const leadPos = player.position
            .clone()
            .addScaledVector(player.velocity, Math.min(3.5, dist / 650));
          desiredDir.copy(leadPos).sub(v.position).normalize();
          // Crank after a launch: turn away as far as the radar allows to slow the closure.
          if ((v.crankSec ?? 0) > 0) desiredDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), v.aiTimer % 2 < 1 ? 0.8 : 0.75);

          const vFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
          const alignCos = vFwd.dot(toPlayer.clone().normalize());
          const aim = v.fireCooldown <= 0 ? this.pickHostileAim(v, player, lockRange) : null;
          if (alignCos > 0.94 && dist > 1400 && dist < lockRange && !v.terrainMaskedFromPlayer && v.fireCooldown <= 0 && (v.roundsLeft ?? 0) > 0 && aim && (aim !== 'player' || this.mayEngagePlayer())) {
            v.fireCooldown = this.nextShotIn(v, 14 + Math.random() * 8);
            v.roundsLeft = (v.roundsLeft ?? 1) - 1;
            v.crankSec = dist > 6000 && v.fireCooldown > 3 ? 6 : 0;
            this.launchHostileMissile(v, aim, dist);
          } else if (alignCos > 0.985 && dist < 1100 && !v.terrainMaskedFromPlayer && v.aiTimer % 0.5 < dt) {
            this.fireShoradAaaBurst(v, player);
          }
        } else if (v.ingress) {
          // On the way in. Its own radar plane or command radar points it at the player, otherwise it goes for the base.
          v.aiPhase = 'ingress';
          const told = !this.playerDown && (hostileEyes || this.hostileIadsLinked || (dist < 45000 && !this.structures.isLost('radar')));
          const goal = told ? player.position : this.homePos;
          const flat = Math.hypot(goal.x - v.position.x, goal.z - v.position.z);
          if (!told && flat < 5000) {
            v.ingress = false;
            v.waypointOrigin.set(this.homePos.x, v.position.y, this.homePos.z);
          }
          desiredDir.set(goal.x - v.position.x, THREE.MathUtils.clamp(v.waypointOrigin.y - v.position.y, -900, 900), goal.z - v.position.z).normalize();
        } else {
          v.aiPhase = 'patrol';
          const angle = v.aiTimer * 0.06;
          const pt = new THREE.Vector3(
            v.waypointOrigin.x + Math.cos(angle) * v.orbitRadiusM,
            v.waypointOrigin.y,
            v.waypointOrigin.z + Math.sin(angle) * v.orbitRadiusM
          );
          desiredDir.copy(pt).sub(v.position).normalize();
        }
      }

      const lookAhead = v.position.clone().addScaledVector(v.velocity, 2.5);
      const groundAhead = Math.max(
        waterLevelM,
        sampleTerrain(v.position.x, v.position.z),
        sampleTerrain(lookAhead.x, lookAhead.z)
      );
      if (v.position.y < groundAhead + 320) {
        desiredDir.y = Math.max(desiredDir.y, 0.55);
        desiredDir.normalize();
      }

      const vFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
      // A badly hit fighter can neither turn nor run as before.
      const hurt = v.kind === 'fighter' && v.hp < v.maxHp * 0.55 ? 0.6 : 1;
      const skill = v.faction === 'hostile' ? this.difficulty.enemyTurn * hurt : hurt;
      const turnRate = v.kind === 'fighter' ? (v.aiPhase === 'evade' ? 1.35 : 0.85) * skill : 0.45;
      const newFwd = vFwd.lerp(desiredDir, Math.min(1, turnRate * dt)).normalize();

      const crossTurn = new THREE.Vector3().crossVectors(vFwd, desiredDir);
      const bankAngle = THREE.MathUtils.clamp(-crossTurn.y * 16, -1.15, 1.15);
      const lookMat = new THREE.Matrix4().lookAt(new THREE.Vector3(), newFwd, new THREE.Vector3(0, 1, 0));
      const targetQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bankAngle);
      targetQuat.multiply(rollQuat);

      v.quaternion.slerp(targetQuat, Math.min(1, 3.5 * dt));
      const actualFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
      const targetSpeed = (v.aiPhase === 'evade' ? 278 : v.speedMps) * (hurt < 1 ? 0.8 : 1);
      v.velocity.copy(actualFwd).multiplyScalar(targetSpeed);
      v.position.addScaledVector(v.velocity, dt);

      if (v.position.y < groundAhead + 45) v.position.y = groundAhead + 45;
      if (v.mesh) {
        v.mesh.position.copy(v.position);
        v.mesh.quaternion.copy(v.quaternion);
      }
    }
  }

  /** Keeps a place beside the player: the wingman to the right, unmanned ones further out on both sides. */
  private flyFormation(v: VectorEntity, player: FlightState, desiredDir: THREE.Vector3): void {
    const h = THREE.MathUtils.degToRad(player.headingDeg);
    const i = v.slot ?? 0;
    const right = v.role === 'loyal' ? (i % 2 ? -1 : 1) * (75 + Math.floor(i / 2) * 60) : 190;
    const behind = v.role === 'loyal' ? 45 + Math.floor(i / 2) * 50 : 110;
    const slot = player.position.clone().add(new THREE.Vector3(Math.cos(h) * right - Math.sin(h) * behind, 14, Math.sin(h) * right + Math.cos(h) * behind));
    const off = slot.sub(v.position);
    const along = off.dot(new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)));
    // Close in, steer for a point well ahead of the slot and hold it with the throttle; far out, fly straight to it.
    v.speedMps = THREE.MathUtils.clamp(player.velocity.length() + along * 0.14, 130, 460);
    desiredDir.copy(off).addScaledVector(player.velocity.lengthSq() > 900 ? player.velocity : v.velocity, 3.2).normalize();
  }

  /** Follows the ground towards its target, then dives into it. */
  private flyRaider(v: VectorEntity, dt: number, player: FlightState, sampleTerrain: (x: number, z: number) => number, waterLevelM: number): void {
    const target = this.vectors.find((t) => t.id === v.raidTargetId && t.alive) ?? this.vectors.find((t) => t.alive && t.faction === 'friendly' && (t.isGround || t.isNaval));
    const dir = target ? target.position.clone().sub(v.position) : v.velocity.clone();
    const flat = Math.hypot(dir.x, dir.z);
    if (target && dir.length() < 30) {
      v.alive = false;
      if (v.mesh) this.group.remove(v.mesh);
      if (this.lockedTargetId === v.id) this.lockedTargetId = null;
      this.spawnExplosion(v.position, 20, player.position);
      this.damageVector(target, 48, player.position, v.typeLabel, false);
      if (target.alive) this.pushRadio('AWACS SKY EYE', `<< A drone got through and hit ${target.callsign}! >>`, 'alert');
      return;
    }
    if (flat > 900) {
      const ahead = v.position.clone().addScaledVector(v.velocity, 4);
      const ground = Math.max(waterLevelM, sampleTerrain(v.position.x, v.position.z), sampleTerrain(ahead.x, ahead.z));
      dir.y = THREE.MathUtils.clamp((ground + 230 - v.position.y) / 250, -0.35, 0.8) * flat;
    }
    const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.normalize(), new THREE.Vector3(0, 1, 0)));
    v.quaternion.slerp(want, Math.min(1, 1.6 * dt));
    v.velocity.set(0, 0, -v.speedMps).applyQuaternion(v.quaternion);
    v.position.addScaledVector(v.velocity, dt);
    v.position.y = Math.max(v.position.y, Math.max(waterLevelM, sampleTerrain(v.position.x, v.position.z)) + 6);
    v.mesh?.position.copy(v.position);
    v.mesh?.quaternion.copy(v.quaternion);
  }

  public spawnTracerBurst(from: VectorEntity, at: THREE.Vector3): void {
    const muzzle = from.position.clone().add(new THREE.Vector3(0, from.isNaval ? 16 : 4, 0));
    for (let k = 0; k < 4; k++) {
      const dir = at.clone().sub(muzzle).normalize();
      const mesh = new THREE.Mesh(this.bulletGeo, this.aaaMat);
      mesh.position.copy(muzzle).addScaledVector(dir, k * 30);
      mesh.lookAt(at);
      this.group.add(mesh);
      this.munitions.push({
        id: `pd_${this.nextEntitySeq++}`,
        kind: 'AAA',
        ownerId: from.id,
        faction: from.faction,
        position: mesh.position.clone(),
        prevPosition: mesh.position.clone(),
        velocity: dir.multiplyScalar(1050),
        quaternion: mesh.quaternion.clone(),
        targetId: null,
        pitbull: false,
        datalinkSupported: false,
        age: 0,
        maxLifetime: 2.2,
        motorBurnTime: 0,
        alive: true,
        mesh,
      });
    }
  }

  /** Ships hold formation speed, turn away from shoals and stay at the waterline with a slight roll. */
  private steerShip(
    v: VectorEntity,
    dt: number,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
    const ahead = v.position.clone().addScaledVector(fwd, 1300);
    const shoal = sampleTerrain(ahead.x, ahead.z) > waterLevelM - 6;
    const evading = this.munitions.some((m) => m.alive && m.targetId === v.id && m.age > 2);
    const turn = shoal ? 0.05 : evading ? 0.025 : 0;
    if (turn > 0) v.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn * dt));
    v.velocity.copy(fwd).multiplyScalar(v.speedMps * (0.35 + 0.65 * (v.hp / v.maxHp)));
    v.position.addScaledVector(v.velocity, dt);
    v.position.y = waterLevelM;
    if (v.mesh) {
      v.mesh.position.copy(v.position);
      const roll = Math.sin(v.aiTimer * 0.55) * 0.018;
      v.mesh.quaternion
        .copy(v.quaternion)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    }
  }

  public fireShoradAaaBurst(shorad: VectorEntity, player: FlightState): void {
    const dist = shorad.position.distanceTo(player.position);
    const tof = dist / 920;
    const lead = player.position.clone().addScaledVector(player.velocity, tof);
    const scatter = 0.04 * this.difficulty.gunScatter * this.conditions.gunScatter;
    for (let k = 0; k < 3; k++) {
      const dir = lead
        .clone()
        .sub(shorad.position)
        .normalize()
        .add(new THREE.Vector3((Math.random() - 0.5) * scatter, (Math.random() - 0.5) * scatter, (Math.random() - 0.5) * scatter))
        .normalize();
      const spawnPos = shorad.position.clone().add(new THREE.Vector3(0, 4, 0)).addScaledVector(dir, k * 28);
      const mesh = new THREE.Mesh(this.bulletGeo, this.aaaMat);
      mesh.position.copy(spawnPos);
      mesh.lookAt(spawnPos.clone().add(dir));
      this.group.add(mesh);

      this.munitions.push({
        id: `aaa_${this.nextEntitySeq++}`,
        kind: 'AAA',
        ownerId: shorad.id,
        faction: 'hostile',
        position: spawnPos,
        prevPosition: spawnPos.clone(),
        velocity: dir.multiplyScalar(920),
        quaternion: mesh.quaternion.clone(),
        targetId: null,
        pitbull: false,
        datalinkSupported: false,
        age: 0,
        maxLifetime: 4.0,
        motorBurnTime: 0,
        alive: true,
        mesh,
      });
    }
  }

  private launchSam(sam: VectorEntity, targetId: string): void {
    const spawnPos = sam.position.clone().add(new THREE.Vector3(0, 14, 0));
    this.effects.launchBlast(spawnPos);
    const mesh = createMissileModel('long');
    mesh.scale.setScalar(1.4);
    mesh.position.copy(spawnPos);
    this.group.add(mesh);

    this.munitions.push({
      id: `sam_${this.nextEntitySeq++}`,
      kind: 'SAM',
      ownerId: sam.id,
      faction: 'hostile',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: new THREE.Vector3(0, 125, 0),
      quaternion: new THREE.Quaternion(),
      targetId,
      pitbull: true,
      datalinkSupported: this.hostileIadsLinked || Boolean(sam.isNaval),
      damage: 72,
      maxSpeedMps: 1180,
      maxGLoad: 30 * this.difficulty.enemyMissileG,
      age: 0,
      maxLifetime: 34,
      motorBurnTime: 9.2,
      alive: true,
      mesh,
    });

    if (targetId !== 'player') return;
    // Infrared satellites see the launch flash even behind a ridge. Without them only a visible launch is called.
    const fromSpace = this.space.isActive('SBIRS', 'friendly');
    if (!fromSpace && sam.terrainMaskedFromPlayer) return;
    this.pushRadio(
      fromSpace ? 'SPACE CMD' : 'AWACS SKY EYE',
      `<< SAM LAUNCH! ${sam.typeLabel} (${sam.callsign}) inbound — Activate ECM [J], dive behind ridge, or pop Chaff [X]! >>`,
      'alert'
    );
  }

  /** Enemy warships trade sea-skimming missiles with the allied destroyer. */
  private strikeAlliedShip(v: VectorEntity, dt: number): void {
    if (this.difficulty.attacksAllies === 'none') return;
    v.strikeTimer = (v.strikeTimer ?? 25 + Math.random() * 30) - dt;
    if (v.strikeTimer > 0) return;
    const ally = this.vectors.find((a) => a.alive && a.isNaval && a.faction === 'friendly' && a.position.distanceTo(v.position) < 24000);
    if (!ally) return;
    v.strikeTimer = (75 + Math.random() * 40) * this.difficulty.enemyPause;
    this.launchSeaSkimmer(v, ally, 260);
    this.pushRadio('AWACS SKY EYE', `<< ${v.typeLabel} fired a sea skimmer at ${ally.callsign}. >>`, 'warn');
  }

  public launchSeaSkimmer(v: VectorEntity, ally: VectorEntity, damage: number): void {
    const up = new THREE.Vector3(0, 1, 0);
    const to = ally.position.clone().sub(v.position).setY(0).normalize();
    const pos = v.position.clone().add(new THREE.Vector3(0, 24, 0));
    const mesh = createMissileModel(missileModelFor(this.enemy === 'nato' ? 'AGM-158C' : 'YJ-83K'));
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.munitions.push({
      id: `hasm_${this.nextEntitySeq++}`,
      kind: 'AGM65',
      munitionCode: 'AGM-158C',
      ownerId: v.id,
      faction: 'hostile',
      position: pos,
      prevPosition: pos.clone(),
      velocity: to.clone().multiplyScalar(70).addScaledVector(up, 60),
      quaternion: new THREE.Quaternion(),
      targetId: ally.id,
      pitbull: true,
      datalinkSupported: true,
      maxSpeedMps: 300,
      maxGLoad: 18,
      damage,
      age: 0,
      maxLifetime: 110,
      motorBurnTime: 105,
      alive: true,
      mesh,
    });
  }

  /** `fromShoulder` is the light heat seeker of a soldier: slower, short-lived, and no warning receiver hears it. */
  public launchHostileMissile(shooter: VectorEntity, targetId: string, distM: number, fromShoulder = false): void {
    const bvr = distM > 6500;
    const spawnPos = shooter.position.clone().add(new THREE.Vector3(0, -1.2, 0));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(shooter.quaternion);
    const mesh = createMissileModel(fromShoulder ? (shooter.typeLabel.includes('IGLA') ? 'igla' : 'stinger') : bvr ? 'medium' : 'short');
    mesh.position.copy(spawnPos);
    mesh.quaternion.copy(shooter.quaternion);
    this.group.add(mesh);

    this.munitions.push({
      id: `hmsl_${this.nextEntitySeq++}`,
      kind: bvr ? 'AIM120' : 'AIM9X',
      ownerId: shooter.id,
      faction: 'hostile',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: shooter.velocity.clone().addScaledVector(fwd, 64),
      quaternion: shooter.quaternion.clone(),
      targetId,
      pitbull: true,
      datalinkSupported: false,
      age: 0,
      maxLifetime: bvr ? 30 : fromShoulder ? 10 : 13,
      motorBurnTime: bvr ? 8 : fromShoulder ? 5 : 4.2,
      maxSpeedMps: bvr ? 1180 : fromShoulder ? 680 : 900,
      maxGLoad: (bvr ? 32 : 42) * this.difficulty.enemyMissileG,
      damage: bvr ? 68 : fromShoulder ? 38 : 52,
      alive: true,
      mesh,
    });

    if (targetId !== 'player') return;
    if (fromShoulder) {
      this.pushRadio('WINGMAN', `<< Smoke in the air! ${shooter.typeLabel} below you. Flares [X] and climb! >>`, 'alert');
      return;
    }
    this.pushRadio('RWR ALERT', `<< Missile Launch! ${shooter.callsign} (${shooter.typeLabel}) — ${bvr ? 'Radar missile: beam it, chaff [X]' : 'Heat seeker: flares [X]'}! >>`, 'alert');
  }

  private updateMunitions(
    dt: number,
    player: FlightState,
    emitSmoke: boolean,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    for (const m of this.munitions) {
      if (!m.alive) continue;
      m.age += dt;
      m.prevPosition.copy(m.position);

      if (m.age >= m.maxLifetime) {
        this.destroyMunition(m);
        continue;
      }
      if (m.kind === 'ROCKET' || m.kind === 'BALLISTIC' || m.kind === 'TORPEDO') {
        this.war.flyMunition(m, dt, player, emitSmoke);
        continue;
      }

      if (m.kind === 'BULLET' || m.kind === 'AAA') {
        m.velocity.y -= 9.81 * dt;
        m.position.addScaledVector(m.velocity, dt);
        if (m.mesh) m.mesh.position.copy(m.position);

        if (m.kind === 'AAA') {
          if (m.faction === 'hostile' && !this.playerDown && this.distanceSegmentToPoint(m.prevPosition, m.position, player.position) <= 14) {
            this.hurtPlayer(player, m, 7);
            this.spawnExplosion(m.position, 8, player.position);
            this.destroyMunition(m);
            continue;
          }
        } else {
          for (const v of this.vectors) {
            if (!v.alive || v.submerged || v.faction === 'friendly') continue;
            const small = v.shipClass === 'sea_drone' || v.shipClass === 'missile_boat';
            const hitRadius = v.hitRadiusM ? Math.min(30, v.hitRadiusM) : small ? 18 : v.isNaval ? 45 : v.isGround ? 20 : v.kind === 'fighter' ? 16 : 12;
            if (this.distanceSegmentToPoint(m.prevPosition, m.position, v.position) <= hitRadius) {
              this.damageVector(v, this.playerSpec.gunDamage, player.position, this.playerSpec.gunLabel, true);
              this.destroyMunition(m);
              break;
            }
          }
        }
      } else if (m.kind === 'FLARE') {
        m.velocity.multiplyScalar(Math.exp(-0.95 * dt));
        m.velocity.y -= 12 * dt;
        m.position.addScaledVector(m.velocity, dt);
        if (m.mesh) m.mesh.position.copy(m.position);
        if (emitSmoke) this.effects.flareGlow(m.position);
      } else {
        this.flyGuidedMunition(m, dt, player, emitSmoke, sampleTerrain, waterLevelM);
      }

      if (m.alive) {
        const gy = Math.max(waterLevelM, sampleTerrain(m.position.x, m.position.z));
        if (m.position.y <= gy) {
          if (m.kind !== 'BULLET' && m.kind !== 'AAA' && m.kind !== 'FLARE') {
            this.detonateOnSurface(m, player.position, gy <= waterLevelM + 0.5);
          }
          this.destroyMunition(m);
        }
      }
    }

    this.munitions = this.munitions.filter((m) => m.alive);
  }

  private flyGuidedMunition(
    m: MunitionEntity,
    dt: number,
    player: FlightState,
    emitSmoke: boolean,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    const behavior = m.munitionCode ? getMunitionBehavior(m.munitionCode) : null;
    const target = this.resolveSeeker(m, dt, player, sampleTerrain, waterLevelM);
    const accel = new THREE.Vector3();
    let surface = Math.max(waterLevelM, sampleTerrain(m.position.x, m.position.z));
    if (behavior?.antiShip) {
      // It sees the next few seconds of its path, so it climbs over an island instead of flying into it.
      for (let s = 1; s <= 5; s++) surface = Math.max(surface, sampleTerrain(m.position.x + m.velocity.x * s, m.position.z + m.velocity.z * s));
      if (surface > waterLevelM + 2) surface += 50;
    }

    if (target && m.age > 0.16) {
      const aim = shapeAimPoint(m.position, target.pos, behavior?.profile ?? 'direct', surface, new THREE.Vector3(), m.velocity.length());
      const nav = m.kind === 'AIM9X' ? 4.9 : 4.2;
      const shaped = aim.distanceToSquared(target.pos) > 1;
      accel.copy(proNav(m.position, m.velocity, aim, shaped ? new THREE.Vector3() : target.vel, nav));
      if (shaped) {
        // Pro-nav alone nulls line-of-sight rate, so steer directly at a shaped (loft, glide, skim) aim point.
        const want = aim.clone().sub(m.position).normalize().multiplyScalar(m.velocity.length());
        accel.copy(want.sub(m.velocity).multiplyScalar(behavior?.profile === 'seaskim' ? 1.6 : 0.9));
        accel.y += 9.81;
      }
    } else if (behavior?.antiShip) {
      accel.y = 9.81 + (surface + 60 - m.position.y) * 0.05 - m.velocity.y * 0.4;
    }

    const motorOn = m.age < m.motorBurnTime;
    integrateMissile(
      m.velocity,
      m.position.y,
      accel,
      {
        maxSpeedMps: m.maxSpeedMps ?? 1000,
        maxG: m.maxGLoad ?? 40,
        motorOn,
        cruise: Boolean(behavior?.antiShip) && motorOn,
        isBomb: Boolean(behavior?.isBomb),
        boostMps2: m.kind === 'AIM9X' ? 340 : 310,
      },
      dt
    );
    m.position.addScaledVector(m.velocity, dt);

    if (emitSmoke) {
      const tail = m.position.clone().addScaledVector(m.velocity, -4 / Math.max(1, m.velocity.length()));
      const cruise = Boolean(behavior?.antiShip);
      this.effects.missileTrail(m.trailFrom ?? tail, tail, m.kind === 'SAM' ? 1.5 : 1, motorOn && (!cruise || m.age < 2.5));
      m.trailFrom = tail;
    }

    const lookMat = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      m.velocity.clone().normalize(),
      new THREE.Vector3(0, 1, 0)
    );
    m.quaternion.setFromRotationMatrix(lookMat);
    m.mesh?.position.copy(m.position);
    m.mesh?.quaternion.copy(m.quaternion);

    this.checkProximityFuze(m, dt, player);
  }

  /** What the weapon believes about its target right now, or null when it is flying blind. */
  private resolveSeeker(
    m: MunitionEntity,
    dt: number,
    player: FlightState,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): { pos: THREE.Vector3; vel: THREE.Vector3 } | null {
    if (m.missed) return null;
    const none = new THREE.Vector3();
    const radarSeeker = m.kind === 'SAM' || m.kind === 'AIM120';

    if (!m.targetId) {
      this.tryAutonomousAcquisition(m);
      if (!m.targetId) return null;
    }

    let truePos: THREE.Vector3;
    let trueVel: THREE.Vector3;
    let entity: VectorEntity | null = null;
    if (m.targetId === 'player') {
      if (this.playerDown) {
        m.missed = true;
        return null;
      }
      truePos = player.position;
      trueVel = player.velocity;
    } else {
      entity = this.vectors.find((v) => v.id === m.targetId && v.alive) ?? null;
      if (!entity) {
        m.targetId = null;
        return null;
      }
      truePos = entity.position;
      trueVel = entity.velocity;
    }

    const toT = truePos.clone().sub(m.position);
    const dist = toT.length();
    const offAxis = toT.divideScalar(Math.max(1, dist)).dot(m.velocity) / Math.max(1, m.velocity.length());
    if (m.age > 2.5 && dist < 4000 && offAxis < 0.05) {
      m.missed = true;
      return null;
    }

    if (this.judgeDecoys(m, truePos, trueVel, dist)) return null;

    if (m.targetId === 'player') {
      const beam = beamFactor(m.position, truePos, trueVel);
      const networked = m.kind === 'SAM' && m.datalinkSupported && dist > this.difficulty.networkGuidanceM;
      const notched =
        radarSeeker && !networked && beam > this.difficulty.notchNeeded && dist > 1500 && m.position.y > truePos.y + 150;
      const masked = !this.hasLineOfSight(m.position, truePos, sampleTerrain, waterLevelM);
      if ((radarSeeker && masked) || notched) {
        // Fly to the last known point; the lock comes back only if the seeker sees the target again.
        if (m.aimPoint && m.position.distanceTo(m.aimPoint) < 900) {
          m.missed = true;
          this.pushRadio('EW SUITE', masked ? '<< Radar lock broken by terrain! >>' : '<< Radar missile notched! >>', 'info');
          return null;
        }
        return m.aimPoint ? { pos: m.aimPoint, vel: none } : null;
      }
      const seen = truePos.clone();
      if (radarSeeker && this.ewMode === 'ECM_JAM') {
        // Deception pulls the missile off early and wastes its energy, but up close the skin return wins.
        const wobble = 420 * this.playerSpec.ewPowerRating * THREE.MathUtils.clamp((dist - 1800) / 7000, 0, 1);
        seen.x += Math.sin(m.age * 1.9) * wobble;
        seen.y += Math.cos(m.age * 1.4) * wobble * 0.5;
      }
      m.aimPoint = seen.clone();
      return { pos: seen, vel: trueVel };
    }

    if (!entity) return null;

    if (radarSeeker && entity.kind === 'fighter' && m.faction !== 'hostile' && dist > 1200 && dist < 6000 && this.difficulty.enemyNotch > 0) {
      const beaming = beamFactor(m.position, truePos, trueVel) > 0.9;
      // Burn-through mode keeps a grip on targets that hide in the ground return.
      const chance = this.difficulty.enemyNotch * (m.faction === 'player' && this.ewMode === 'ECCM_BURN' ? 0.5 : 1) * dt;
      if (beaming && Math.random() < chance) {
        m.missed = true;
        if (m.faction === 'player') this.pushRadio('AWACS SKY EYE', `<< ${entity.callsign} notched the missile. Shoot again. >>`, 'info');
        return null;
      }
    }

    if (m.kind === 'AIM120' && !m.pitbull) {
      const track = m.datalinkSupported ? this.radar.getTrack(entity.id) : null;
      if (track && !track.bearingOnly) m.aimPoint = track.position.clone();
      const aim = m.aimPoint ?? truePos;
      if (m.position.distanceTo(aim) < 10000) {
        if (dist < 12000 && offAxis > 0.8) {
          m.pitbull = true;
          this.pushRadio('AWACS SKY EYE', `<< Pitbull! ${m.munitionCode ?? 'Missile'} active on ${entity.callsign}! >>`, 'info');
        } else if (m.position.distanceTo(aim) < 1500) {
          m.missed = true;
          return null;
        }
      }
      if (!m.pitbull) return { pos: aim, vel: track?.velocity ?? none };
    }

    const guidance = m.munitionCode ? getMunitionBehavior(m.munitionCode).guidance : 'arh';
    if (guidance === 'arm' && !entity.radarEmitting && !entity.ewJammingActive) {
      if (!m.aimError || m.aimError.lengthSq() < 1) {
        const a = Math.random() * Math.PI * 2;
        const drift = 12 + Math.min(40, dist / 180);
        m.aimError = new THREE.Vector3(Math.cos(a) * drift, 0, Math.sin(a) * drift);
      }
      return { pos: (m.aimPoint ?? truePos).clone().add(m.aimError), vel: none };
    }
    m.aimPoint = truePos.clone();
    if (guidance === 'gnss' && m.aimError && !entity.laserDesignated) {
      return { pos: truePos.clone().add(m.aimError), vel: trueVel };
    }
    if (entity.isNaval) return { pos: truePos.clone().add(new THREE.Vector3(0, 7, 0)), vel: trueVel };
    return { pos: truePos, vel: trueVel };
  }

  /** Seekers launched without a lock take the first valid target in a narrow cone ahead. */
  private tryAutonomousAcquisition(m: MunitionEntity): void {
    if (m.faction !== 'player' || m.age < 0.35 || !m.munitionCode) return;
    const b = getMunitionBehavior(m.munitionCode);
    if (b.isBomb) return;
    const reach = b.guidance === 'arm' ? 15000 : b.guidance === 'asm' ? 9000 : b.guidance === 'arh' ? 9000 : 6000;
    const cone = b.guidance === 'arm' ? 0.74 : 0.88;
    const dir = m.velocity.clone().normalize();
    for (const v of this.vectors) {
      if (!v.alive || v.faction !== 'hostile') continue;
      if (b.guidance === 'arm' && !v.radarEmitting && !v.ewJammingActive) continue;
      if (b.guidance === 'asm' && !v.isNaval) continue;
      if ((b.guidance === 'eo' || b.guidance === 'gnss') && !v.isGround && !v.isNaval) continue;
      if ((b.guidance === 'arh' || b.guidance === 'ir') && (v.isGround || v.isNaval)) continue;
      const toV = v.position.clone().sub(m.position);
      const d = toV.length();
      if (d < reach && toV.divideScalar(d).dot(dir) > cone) {
        m.targetId = v.id;
        m.pitbull = true;
        return;
      }
    }
  }

  /** Each decoy gets one chance to pull each seeker away. Chaff works in the beam, flares against heat seekers. */
  private judgeDecoys(m: MunitionEntity, targetPos: THREE.Vector3, targetVel: THREE.Vector3, dist: number): boolean {
    if (dist > 5000 || dist < 120) return false;
    const heat = m.kind === 'AIM9X';
    if (!heat && m.kind !== 'AIM120' && m.kind !== 'SAM') return false;
    const beam = beamFactor(m.position, targetPos, targetVel);
    for (const f of this.munitions) {
      if (f.kind !== 'FLARE' || !f.alive || f.ownerId !== m.targetId) continue;
      m.judgedDecoys ??= new Set();
      if (m.judgedDecoys.has(f.id)) continue;
      m.judgedDecoys.add(f.id);
      let p = heat ? 0.17 + 0.1 * beam : 0.04 + 0.34 * beam * beam;
      if (m.targetId === 'player') {
        if (this.playerSpec.stats.stealth >= PLAYER_RCS_STEALTH) p += 0.05;
        if (!heat && this.ewMode === 'ECM_JAM') p += 0.1 * this.playerSpec.ewPowerRating;
        p *= this.difficulty.playerDecoys;
      } else if (m.faction !== 'hostile') p *= this.difficulty.enemyDecoys;
      if (Math.random() < p) {
        if (m.targetId === 'player') {
          this.pushRadio('EW / CM', heat ? '<< Flares pulled the missile off! >>' : '<< Chaff broke the radar lock! >>', 'info');
        }
        m.missed = true;
        m.targetId = null;
        return true;
      }
    }
    return false;
  }

  /** Detonates at closest approach, with damage falling off over the lethal radius. */
  private checkProximityFuze(m: MunitionEntity, dt: number, player: FlightState): void {
    if (m.age < 0.3) return;
    let nearest: VectorEntity | 'player' | null = null;
    let nearestD = Infinity;
    const consider = (pos: THREE.Vector3, vel: THREE.Vector3, radius: number, who: VectorEntity | 'player') => {
      // Compare paths in the target's frame, otherwise fast crossing targets are measured one step late.
      const start = m.prevPosition.clone().addScaledVector(vel, dt);
      const d = Math.max(0, this.distanceSegmentToPoint(start, m.position, pos) - radius);
      if (d < nearestD) {
        nearestD = d;
        nearest = who;
      }
    };
    if (m.faction === 'hostile') {
      if (!this.playerDown) consider(player.position, player.velocity, 0, 'player');
      for (const v of this.vectors) {
        if (v.alive && v.faction === 'friendly' && (v.kind === 'decoy' || v.id === m.targetId)) consider(v.position, v.velocity, v.isNaval ? 42 : 0, v);
      }
    } else {
      for (const v of this.vectors) {
        if (v.alive && !v.submerged && v.faction === 'hostile') consider(v.position, v.velocity, v.shipClass === 'sea_drone' ? 4 : v.shipClass === 'missile_boat' ? 20 : v.isNaval ? 42 : v.isGround ? Math.min(26, v.hitRadiusM ?? 8) : 0, v);
      }
    }
    if (!nearest || nearestD > PROXIMITY_FUZE_M) return;
    const target = nearest as VectorEntity | 'player';
    const tp = target === 'player' ? player.position : target.position;
    const tv = target === 'player' ? player.velocity : target.velocity;
    const closing = tp.clone().sub(m.position).dot(m.velocity.clone().sub(tv)) > 0;
    if (closing && nearestD > 5) return;

    const falloff = nearestD <= 7 ? 1 : THREE.MathUtils.lerp(1, 0.35, (nearestD - 7) / (PROXIMITY_FUZE_M - 7));
    if (target !== 'player' && this.blast(m, player.position)) {
      this.destroyMunition(m);
      return;
    }
    if (target === 'player') {
      this.hurtPlayer(player, m, (m.damage ?? 60) * falloff);
      this.spawnExplosion(m.position, 16, player.position);
      if (player.hp > 0) this.pushRadio('FCS ALERT', `<< Hit! Airframe at ${Math.round((player.hp / player.maxHp) * 100)}%. >>`, 'alert');
    } else {
      this.damageVector(target, (m.damage ?? 185) * falloff, player.position, m.munitionCode ?? m.kind, m.faction === 'player');
      if (target.isNaval) this.effects.explosion(m.position, 22);
    }
    this.destroyMunition(m);
  }

  /** Big warheads hurt everything around them, on both sides. Returns false for ordinary ones. */
  private blast(m: MunitionEntity, playerPos: THREE.Vector3): boolean {
    const reach = m.munitionCode && MUNITION_REGISTRY[m.munitionCode].blastM;
    if (!reach) return false;
    if (reach > 1000) {
      this.strikes.detonate(m.position, reach, m.damage ?? 400, m.munitionCode!, m.faction !== 'player');
      return true;
    }
    this.spawnExplosion(m.position, Math.min(reach * 0.45, 120), playerPos);
    for (const v of [...this.vectors]) {
      if (!v.alive || v.submerged || v.kind === 'decoy') continue;
      const d = Math.max(0, v.position.distanceTo(m.position) - (v.hitRadiusM ?? 0));
      if (d < reach) this.damageVector(v, (m.damage ?? 400) * (1 - 0.8 * (d / reach)), playerPos, m.munitionCode!, m.faction === 'player' && v.faction === 'hostile');
    }
    const near = playerPos.distanceTo(m.position);
    if (near < reach * 1.2 && !this.playerDown) this.blastOnPlayer = Math.max(this.blastOnPlayer, 160 * (1 - near / (reach * 1.2)));
    return true;
  }

  private detonateOnSurface(m: MunitionEntity, playerPos: THREE.Vector3, onWater: boolean): void {
    if (this.blast(m, playerPos)) return;
    if (onWater) this.effects.waterSplash(m.position, 14);
    else this.effects.groundBurst(m.position, 16);
    this.spawnExplosion(m.position, onWater ? 8 : 20, playerPos);
    if (m.faction === 'hostile' || (m.kind !== 'AGM65' && m.kind !== 'AGM88')) return;
    const lethal = m.kind === 'AGM65' ? 48 : 34;
    for (const v of this.vectors) {
      if (!v.alive || v.submerged || v.faction !== 'hostile' || (!v.isGround && !v.isNaval)) continue;
      const d = Math.max(0, v.position.distanceTo(m.position) - (v.hitRadiusM ?? 0));
      if (d < lethal) this.damageVector(v, (m.damage ?? 200) * (1 - 0.7 * (d / lethal)), playerPos, m.munitionCode ?? m.kind, m.faction === 'player');
    }
  }

  /** Smoke, warnings and the impact of the player's own jet. */
  private updatePlayerAirframe(player: FlightState, emitSmoke: boolean, waterLevelM: number): void {
    const d = player.damage;
    for (const e of d.events.splice(0)) this.pushRadio('CAUTION', `<< ${e}. >>`, e.startsWith('Fire is') ? 'info' : 'alert');

    if (this.blastOnPlayer > 0) {
      hitAirframe(player, this.playerSpec.id, player.position.clone().add(new THREE.Vector3(0, -10, 0)), this.blastOnPlayer, this.difficulty.systemsDamage);
      if (player.hp <= 0) this.lossCause = 'CAUGHT IN YOUR OWN BLAST';
      else this.pushRadio('CAUTION', '<< Shock wave! That was too close. >>', 'alert');
      this.blastOnPlayer = 0;
    }
    if (!player.crashed && !this.playerDown && player.hp > 0) {
      for (const v of this.vectors) {
        if (!v.alive || v.isGround || v.submerged || v.kind === 'decoy') continue;
        const rel = player.position.clone().sub(v.position);
        const boat = v.shipClass === 'sea_drone' || v.shipClass === 'missile_boat';
        const touch = v.isNaval ? Math.hypot(rel.x, rel.z) < (boat ? 14 : 45) && rel.y < (boat ? 9 : 26) : rel.lengthSq() < 15 * 15;
        if (!touch) continue;
        this.lossCause = `COLLIDED WITH ${v.typeLabel}`;
        player.hp = 0;
        if (v.isNaval) player.crashed = true;
        this.damageVector(v, v.isNaval ? 220 : 500, player.position, 'COLLISION', v.faction === 'hostile');
        break;
      }
    }
    if (player.crashed && !this.crashShown) {
      this.crashShown = true;
      if (player.position.y <= waterLevelM + 2) this.effects.waterSplash(player.position, 34);
      else this.startFire(player.position, 2.4);
      this.spawnExplosion(player.position, 42, player.position);
    }
    if (!player.crashed) this.crashShown = false;
    if (!emitSmoke || player.crashed) return;
    const tail = player.position.clone().add(new THREE.Vector3(0, 0, 6).applyQuaternion(player.quaternion));
    if (d.fireSec > 0 || player.hp <= 0) this.effects.fire(tail, player.velocity.clone().multiplyScalar(0.8), player.hp <= 0 ? 2.2 : 1.1);
    if (player.hp < player.maxHp * 0.55 || d.fireSec > 0) this.effects.damageSmoke(tail, player.hp <= 0 ? 1.1 : 0.55);
  }

  public hurtPlayer(player: FlightState, m: MunitionEntity, damage: number): void {
    const from = player.position.clone().sub(m.velocity.clone().sub(player.velocity).normalize().multiplyScalar(10));
    hitAirframe(player, this.playerSpec.id, from, damage * this.difficulty.damageTaken, this.difficulty.systemsDamage);
    if (player.hp <= 0 && !this.playerDown) {
      const by = this.vectors.find((v) => v.id === m.ownerId);
      this.lossCause = `SHOT DOWN BY ${by ? by.typeLabel : 'ENEMY FIRE'}`;
    }
  }

  /** Wreckage on land burns for a while under a column of smoke. */
  public startFire(pos: THREE.Vector3, scale: number, burnSec = 45): void {
    this.fires.push({ pos: pos.clone(), scale, age: 0, next: 0, burnSec });
    if (this.fires.length > 16) this.fires.shift();
  }

  private updateWrecks(dt: number, emitSmoke: boolean, waterLevelM: number, sampleTerrain: (x: number, z: number) => number): void {
    for (const f of this.fires) {
      f.age += dt;
      if (f.age < f.next) continue;
      // Fires that burn for minutes send up fewer, larger puffs.
      f.next = f.age + (f.burnSec > 60 ? 0.4 : 0.16);
      this.effects.fire(f.pos, new THREE.Vector3(0, 7, 0), f.scale * 2.4 * (1 - f.age / (f.burnSec + 5)));
      if (f.burnSec > 60) {
        if (Math.floor(f.age / 0.8) !== Math.floor((f.age - 0.4) / 0.8)) this.effects.smokeColumn(f.pos.clone().add(new THREE.Vector3(0, 6, 0)), f.scale);
      } else this.effects.damageSmoke(f.pos.clone().add(new THREE.Vector3(0, 5, 0)), f.scale);
    }
    this.fires = this.fires.filter((f) => f.age < f.burnSec);
    for (const v of this.vectors) {
      if (emitSmoke && v.alive && v.hp < v.maxHp * 0.6 && (v.isNaval || v.kind === 'fighter')) {
        this.effects.damageSmoke(v.position.clone().add(new THREE.Vector3(0, v.isNaval ? 16 : 0, 0)), v.isNaval ? 1.6 : 0.5);
      }
    }
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i];
      w.age += dt;
      if (emitSmoke && w.naval && w.age % 0.4 < 0.06 && w.age < 28) {
        this.effects.damageSmoke(w.mesh.position.clone().setY(Math.max(waterLevelM, w.mesh.position.y) + 6), 1.5);
      }
      if (w.velocity) {
        // A shot-down aircraft falls burning and hits the ground.
        w.velocity.y -= 9.81 * dt;
        w.velocity.multiplyScalar(Math.exp(-0.09 * dt));
        w.mesh.position.addScaledVector(w.velocity, dt);
        w.mesh.rotateZ((w.spin ?? 1) * dt);
        w.mesh.rotateX(-0.25 * dt);
        if (emitSmoke) {
          this.effects.fire(w.mesh.position, w.velocity.clone().multiplyScalar(0.85), 2.6);
          this.effects.damageSmoke(w.mesh.position, 1.1);
        }
        const { x, y, z } = w.mesh.position;
        const ground = sampleTerrain(x, z);
        if (y <= Math.max(ground, waterLevelM)) {
          if (ground < waterLevelM) this.effects.waterSplash(w.mesh.position, 22);
          this.effects.explosion(w.mesh.position, 26);
          if (ground >= waterLevelM) this.startFire(w.mesh.position, 2);
          this.group.remove(w.mesh);
          this.wrecks.splice(i, 1);
          continue;
        }
      }
      if (w.naval) {
        w.mesh.position.y -= dt * (0.15 + w.age * 0.03);
        w.mesh.rotateZ(dt * 0.014);
        w.mesh.rotateX(dt * 0.006);
      }
      if (w.age > (w.velocity ? 90 : 40)) {
        this.group.remove(w.mesh);
        this.wrecks.splice(i, 1);
      }
    }
  }

  public damageVector(
    target: VectorEntity,
    dmg: number,
    playerPos: THREE.Vector3,
    weaponLabel: string,
    byPlayer: boolean
  ): void {
    if (target.structure) dmg = this.structures.damageAfterArmour(target, dmg, weaponLabel);
    target.hp -= dmg;
    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      if (target.faction === 'friendly') {
        this.loseFriendly(target, playerPos);
        return;
      }
      if (byPlayer) this.kills++;
      const pts = target.structure
        ? STRUCTURES[target.structure].points
        : target.shipClass === 'sea_drone' || target.shipClass === 'uuv'
          ? 700
          : target.isNaval
          ? 2200
          : target.kind === 'ew_jammer'
          ? 1350
          : target.kind === 'c2_radar'
            ? 1200
            : target.kind === 'fighter'
              ? 900
              : target.kind === 'sam'
                ? 800
                : target.kind === 'bunker'
                  ? 950
                  : 450;
      if (byPlayer) this.score += pts;
      const award = byPlayer ? ` (+${pts} PTS)` : '';

      if (target.mesh) {
        target.mesh.getObjectByName('wake')?.removeFromParent();
        if (target.isNaval) this.wrecks.push({ mesh: target.mesh, age: 0, naval: true });
        else if (!target.isGround && target.kind !== 'decoy')
          this.wrecks.push({
            mesh: target.mesh,
            age: 0,
            naval: false,
            velocity: target.velocity.clone(),
            spin: (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.6),
          });
        else if (!target.structure) this.group.remove(target.mesh);
      }
      if (this.lockedTargetId === target.id) {
        this.lockedTargetId = null;
        this.radarLockProgress = 0;
      }
      if (!target.submerged) this.spawnExplosion(target.position, target.shipClass === 'sea_drone' ? 26 : target.isNaval ? 60 : target.kind === 'manpad' ? 10 : target.structure ? Math.max(40, target.hitRadiusM! * 1.3) : target.isGround ? 34 : 22, playerPos);
      if (target.isGround && target.kind !== 'manpad' && !target.structure) this.startFire(target.position, target.kind === 'bunker' || target.kind === 'sam' ? 2.6 : 1.8);

      if (target.structure) this.structures.onDestroyed(target, award);
      else if (target.kind === 'ew_jammer') {
        this.pushRadio(
          'AWACS ELINT',
          `<< SHACK! Hostile ${target.typeLabel} jammer destroyed${award}! Clean Link-16 radar spectrum restored! >>`,
          'kill'
        );
      } else if (target.ncwNodeRole === 'iads_c2') {
        this.pushRadio(
          'AWACS SKY EYE',
          `<< Enemy ${target.typeLabel} severed${award}! Their missile batteries are on their own now! >>`,
          'kill'
        );
      } else if (target.isNaval) {
        this.pushRadio('AWACS SKY EYE', `<< ${target.typeLabel} is sinking!${award} >>`, 'kill');
      } else if (target.isGround) {
        this.pushRadio(
          'JTAC REAPER 4-1',
          `<< Direct hit! ${target.typeLabel} (${target.callsign}) neutralized via ${weaponLabel}${award}! >>`,
          'kill'
        );
      } else {
        this.pushRadio(
          'AWACS SKY EYE',
          `<< Splash one ${target.typeLabel} (${target.callsign}) via ${weaponLabel}!${award} >>`,
          'kill'
        );
      }

      if (this.awacsAssignedTargetId === target.id) {
        this.assignAwacsPriorityTarget(playerPos, false);
      }
    } else if (!target.submerged) {
      this.spawnExplosion(target.position, 10, playerPos);
    }
  }

  /** Allied losses cost points, and losing the AWACS or the drone also costs what it was seeing. */
  private loseFriendly(v: VectorEntity, playerPos: THREE.Vector3): void {
    if (v.mesh) {
      v.mesh.getObjectByName('wake')?.removeFromParent();
      if (v.isNaval) this.wrecks.push({ mesh: v.mesh, age: 0, naval: true });
      else if (!v.isGround && v.kind !== 'decoy') this.wrecks.push({ mesh: v.mesh, age: 0, naval: false, velocity: v.velocity.clone(), spin: 1.8 });
      else this.group.remove(v.mesh);
    }
    this.spawnExplosion(v.position, v.kind === 'decoy' ? 8 : v.isNaval ? 60 : 24, playerPos);
    if (v.kind === 'decoy') return;
    this.score = Math.max(0, this.score - 700);
    const cost =
      v.ncwNodeRole === 'awacs' ? ' Its radar picture is gone.' : v.ncwNodeRole === 'jtac' ? ' No more laser marking.' : '';
    this.pushRadio(v.ncwNodeRole === 'awacs' ? 'COMMAND' : 'AWACS SKY EYE', `<< We lost ${v.callsign} (${v.typeLabel}).${cost} >>`, 'alert');
  }

  public spawnExplosion(pos: THREE.Vector3, radius: number, playerPos: THREE.Vector3): void {
    this.effects.explosion(pos, radius);
    this.onExplosion?.(pos.distanceTo(playerPos));
  }

  public destroyMunition(m: MunitionEntity): void {
    m.alive = false;
    if (m.mesh) this.group.remove(m.mesh);
  }

  private distanceSegmentToPoint(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3): number {
    const ab = b.clone().sub(a);
    const lenSq = ab.lengthSq();
    if (lenSq < 1e-6) return a.distanceTo(p);
    const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / lenSq, 0, 1);
    return a.clone().addScaledVector(ab, t).distanceTo(p);
  }
}
