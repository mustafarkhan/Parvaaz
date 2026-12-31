import * as THREE from 'three';
import type { AirframeDamage } from '../physics/AirframeDamage';
import type { ShipClass } from '../combat/ShipModels';

export type FccMode = 'FBW' | 'PSM';
export type MouseControlMode = 'director' | 'stick' | 'off';
export type CameraMode = 'chase' | 'wing' | 'cockpit' | 'hood' | 'flyby' | 'missile' | 'hangar' | 'strike';
export type TheaterId = 'alpine' | 'canyon' | 'pacific' | WarTheaterId;
/** The fronts of the India v Pakistan war, each a real 64 km square: their border, their coast and their great cities. */
export type WarTheaterId = 'poonch' | 'sialkot' | 'thar' | 'sircreek' | 'kashmir' | 'kargil' | 'lahore' | 'islamabad' | 'delhi' | 'mumbai' | 'karachi' | 'jhelum' | 'sutlej';
/** Chapters of that war, each a run of missions in one part of the map. */
export type CampaignId = 'corps' | 'kashmir' | 'punjab' | 'desert' | 'sea' | 'capitals' | 'endgame';

export type AircraftId =
  | 'f22'
  | 'f35'
  | 'j20'
  | 'j35'
  | 'j10c'
  | 'jf17'
  | 'rafale'
  | 'eurofighter'
  | 'su57'
  | 'su35'
  | 'f15'
  | 'f16'
  | 'a10'
  | 'su30'
  | 'su27'
  | 'su34'
  | 'su25'
  | 'mig29'
  | 'mig31'
  | 'tu22m'
  | 'fa18'
  | 'tu148'
  | 'tu95'
  | 'gripen'
  | 'mirage2000'
  | 'mirage4'
  | 'mirage5'
  | 'ldmf'
  | 'j15'
  | 'b1b'
  | 'su30mkm'
  | 'j16'
  | 'f16a'
  | 'f16i'
  | 'tu160'
  | 'b2'
  | 'f14'
  | 'kf21'
  | 'b52'
  | 'h6k'
  | 'mig21'
  | 'tejas'
  | 'h20';

export type CoalitionId = 'us_nato' | 'eastern_dragon' | 'euro_canard' | 'russian_vks';
/** The two countries of the war of their own. */
export type WarSide = 'india' | 'pakistan';
/** The four sides of the world war, and those two. */
export type BlocId = 'china_pak' | 'nato' | 'russia' | 'world' | WarSide;
export type WarDomain = 'army' | 'air' | 'navy' | 'space' | 'cyber';
export type StartId = 'air' | 'base';
export type TimeId = 'dawn' | 'day' | 'golden' | 'dusk' | 'night';
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherId = 'clear' | 'fair' | 'overcast' | 'storm' | 'fog';
/** Strikes called in from the rest of the forces. */
export type StrikeId = 'cruise' | 'ballistic' | 'buster' | 'antiship' | 'longsam' | 'asat' | 'tactical' | 'strategic' | 'subcruise' | 'torpedo' | 'sealaunch' | 'satlaunch';

/** Nuclear weapons a player takes into a mission, on top of what its briefing releases. */
export type NuclearLevel = 'briefed' | 'tactical' | 'strategic' | 'massive';

export type GoalTarget = VectorKind | StructureType | 'satellite' | 'raider' | 'submarine' | 'missile_boat' | 'sea_drone' | 'uuv' | 'recon';
export type CockpitStyle = 'panoramic_5gen' | 'canard_3mfd' | 'russian_3mfd' | 'us_4gen_3mfd';

export type QualityTier = 'fast' | 'balanced' | 'ultra';
export type WeaponType = 'AIM120' | 'AIM9X' | 'AGM88' | 'AGM65' | 'GUN';
export type MasterMode = 'BVR' | 'WVR' | 'STRIKE' | 'SEAD' | 'ACM';
export type EwMode = 'STBY' | 'ECM_JAM' | 'ECCM_BURN';

export type MunitionCode =
  // Slot 1: BVR Air-to-Air
  | 'AIM-120D'
  | 'AIM-260'
  | 'PL-15'
  | 'PL-17'
  | 'METEOR'
  | 'MICA-EM'
  | 'R-77M'
  | 'R-37M'
  | 'AIM-54A'
  | 'AIM-120C-5'
  | 'R-77'
  | 'ASTRA'
  | 'SD-10'
  // Slot 2: WVR Dogfight HOBS
  | 'AIM-9X'
  | 'PL-10'
  | 'IRIS-T'
  | 'MICA-IR'
  | 'R-74M2'
  | 'AIM-9M'
  | 'R-73E'
  | 'PL-5E'
  // Slot 3: Air-to-Ground Precision / Standoff Strike
  | 'AGM-65G'
  | 'GBU-53'
  | 'GBU-31'
  | 'AASM-HAMMER'
  | 'BRIMSTONE-3'
  | 'CM-400AKG'
  | 'LS-6'
  | 'KH-38MLE'
  | 'FAB-3000'
  | 'FAB-250'
  | 'KH-555'
  | 'B28FI'
  | 'H-4'
  | 'SAAW'
  // Slot 3: Anti-Ship
  | 'AGM-158C'
  | 'YJ-83K'
  | 'C-802AK'
  | 'EXOCET-AM39'
  | 'KH-35U'
  | 'BRAHMOS-A'
  | 'MARTE-ER'
  // Slot 4: SEAD / Anti-Radiation / Home-On-Jam
  | 'AGM-88G'
  | 'LD-10'
  | 'YJ-91'
  | 'SPEAR-EW'
  | 'KH-31PD'
  | 'RUDRAM-1';

export interface CustomLoadoutSelection {
  slot1: MunitionCode;
  slot2: MunitionCode;
  slot3: MunitionCode;
  slot4: MunitionCode;
}

export interface ControlInputs {
  pitch: number;
  roll: number;
  yaw: number;
  throttleDelta: number;
  throttleDirect: number | null;
  airbrake: boolean;
  fireGun: boolean;
  launchMissilePressed: boolean;
  deployCountermeasurePressed: boolean;
  cycleTargetPressed: boolean;
  mouseAimWorldDir: THREE.Vector3 | null;
  mouseActive: boolean;
  /** Keys and stick turn, climb and level the jet. Without it they move the control surfaces directly. */
  assisted?: boolean;
  /** Where the assisted keys or stick are flying to, for the marker on screen. */
  stickAim?: THREE.Vector3 | null;
  freeLookYaw: number;
  freeLookPitch: number;
}

export interface ControlSurfaces {
  leftStabilator: number;
  rightStabilator: number;
  leftFlaperon: number;
  rightFlaperon: number;
  rudder: number;
  nozzlePitch: number;
  airbrakeDeploy: number;
  bayDoorsOpen: number;
}

export interface FlightState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion: THREE.Quaternion;
  angularVelocity: THREE.Vector3;
  throttle: number;
  engineRpm: number;
  afterburner: number;
  speedTas: number;
  speedIas: number;
  accelMps2: number;
  mach: number;
  altitudeM: number;
  altitudeAglM: number;
  alphaRad: number;
  betaRad: number;
  gLoad: number;
  gLateral: number;
  dynamicPressure: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  verticalSpeedMps: number;
  fccMode: FccMode;
  stallWarning: boolean;
  overGWarning: boolean;
  pullUpWarning: boolean;
  sonicBoomPulse: number;
  hp: number;
  maxHp: number;
  fuelKg: number;
  damage: AirframeDamage;
  /** Set when the jet has hit the ground, the sea or something solid. */
  crashed: boolean;
  /** Why it crashed, when that is more than flying into the ground. */
  crashCause: string;
  gearDown: boolean;
  /** Wheels on a runway or a deck. */
  onGround: boolean;
  /** Ground collision avoidance is flying the jet. */
  autoPullUp: boolean;
  surfaces: ControlSurfaces;
}

export interface TheaterConfig {
  id: TheaterId;
  name: string;
  subtitle: string;
  tag: string;
  description: string;
  latitudeDeg: number;
  longitudeDeg: number;
  worldSizeM: number;
  waterLevelM: number;
  cloudAltitudeM: number;
  cloudCoverage: number;
  fogDensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  skyZenith: [number, number, number];
  skyHorizon: [number, number, number];
  hazeColor: [number, number, number];
  spawnPos: [number, number, number];
  spawnHeadingDeg: number;
  spawnSpeedMps: number;
}

export type VectorFaction = 'player' | 'friendly' | 'hostile';
export type VectorKind =
  | 'fighter'
  | 'drone'
  | 'awacs'
  | 'uav'
  | 'helo'
  | 'carrier'
  | 'c2_radar'
  | 'ew_jammer'
  | 'sam'
  | 'shorad'
  | 'tank'
  | 'bunker'
  | 'ship'
  | 'decoy'
  /** Rocket artillery. */
  | 'artillery'
  /** Launcher of ballistic missiles. */
  | 'ballistic'
  /** Soldiers with shoulder-launched missiles. */
  | 'manpad'
  /** Anti-aircraft guns aimed by eye. */
  | 'aaa'
  | 'truck'
  | 'ifv'
  /** A building worth a strike. `structure` says which. */
  | 'structure';

export type StructureType = 'radar' | 'tower' | 'hangar' | 'fuel' | 'ammo' | 'command' | 'power' | 'refinery' | 'uplink' | 'silo' | 'underground';

export interface VectorEntity {
  id: string;
  callsign: string;
  typeLabel: string;
  rwrCode: string;
  faction: VectorFaction;
  kind: VectorKind;
  isGround: boolean;
  /** Surface combatant: found by the SEA radar mode and defended by its own SAMs and CIWS. */
  isNaval?: boolean;
  shipClass?: ShipClass;
  /** Below periscope depth: no radar, camera or missile reaches it, only sonar and torpedoes. */
  submerged?: boolean;
  /** Keel depth of a boat that can dive. Undefined for ships and boats that stay up. */
  depthM?: number;
  /** Seconds for which sonar or a launch plume still gives the position away. */
  contactSec?: number;
  /** How far off that position is. */
  contactOffset?: THREE.Vector3;
  /** Seconds until a submarine goes deep or comes back up. */
  phaseSec?: number;
  /** `loyal`: unmanned wingman. `recon`: enemy drone that watches and reports. `transport`: helicopter that lands troops. */
  role?: 'loyal' | 'recon' | 'transport';
  /** Place in the formation. */
  slot?: number;
  /** Rockets of the current salvo still to fire. */
  salvoLeft?: number;
  /** Course over the ground in radians, and the one it is turning to. */
  courseRad?: number;
  steerRad?: number;
  /** Attitude of a helicopter. */
  pitchRad?: number;
  rollRad?: number;
  /** Missiles left on the rails or in the cells. Undefined means the unit carries none. */
  roundsLeft?: number;
  /** Decoy programmes left (fighters). */
  flaresLeft?: number;
  /** Emission control: seconds the radar stays switched off to survive an anti-radiation missile. */
  radarSilentSec?: number;
  /** Seconds until this unit can engage another inbound weapon. */
  pointDefenceCooldown?: number;
  /** Seconds left of flying off-axis after a launch while the missile is supported. */
  crankSec?: number;
  /** Position within the current missile salvo. */
  salvoShot?: number;
  /** Attack drone: the friendly unit it flies into. */
  raidTargetId?: string;
  /** Counts towards the mission goal. */
  objective?: boolean;
  /** Seconds until a warship fires at the allied destroyer. */
  strikeTimer?: number;
  ncwNodeRole?: 'awacs' | 'jtac' | 'iads_c2' | 'ew_node' | 'friendly_sam' | 'surface_force';
  aircraftGlbKey?: AircraftId;
  adsBaseRangeM?: number;
  /** Set on friendly batteries that shoot down missiles instead of aircraft. */
  missileShield?: 'low' | 'high';
  ewJammingActive?: boolean;
  ewJamRadiusM?: number;
  jammedByPlayer?: boolean;
  awacsPriorityTarget?: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion: THREE.Quaternion;
  angularVelocity: THREE.Vector3;
  speedMps: number;
  throttle: number;
  afterburner: number;
  hp: number;
  maxHp: number;
  rcs: number;
  irSignature: number;
  radarEmitting: boolean;
  terrainMaskedFromPlayer: boolean;
  datalinkVisible: boolean;
  laserDesignated: boolean;
  lockingPlayer: boolean;
  alive: boolean;
  /** Which building this is, and how far from its middle a hit still counts. */
  structure?: StructureType;
  hitRadiusM?: number;
  /** Under rock and concrete: only bunker busters and nuclear weapons get through. */
  buried?: boolean;
  /** A fighter on its way to the player's base. */
  ingress?: boolean;
  aiPhase: 'patrol' | 'ingress' | 'intercept' | 'evade' | 'sam_track' | 'ground_advance';
  aiTimer: number;
  fireCooldown: number;
  waypointOrigin: THREE.Vector3;
  orbitRadiusM: number;
  mesh?: THREE.Group;
}

export interface MunitionEntity {
  id: string;
  kind: 'AIM120' | 'AIM9X' | 'AGM88' | 'AGM65' | 'SAM' | 'BULLET' | 'AAA' | 'FLARE' | 'ROCKET' | 'BALLISTIC' | 'TORPEDO';
  munitionCode?: MunitionCode;
  ownerId: string;
  faction: VectorFaction;
  position: THREE.Vector3;
  prevPosition: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion: THREE.Quaternion;
  targetId: string | null;
  homeOnJam?: boolean;
  pitbull: boolean;
  datalinkSupported: boolean;
  /** Position the weapon steers to when its seeker has no target (datalink, INS or last known). */
  aimPoint?: THREE.Vector3;
  /** Guidance error in metres added to the aim point (satellite jamming, emitter switched off). */
  aimError?: THREE.Vector3;
  /** Decoys this seeker has already looked at, so each one is judged once. */
  judgedDecoys?: Set<string>;
  closestM?: number;
  /** Set once the seeker has lost the target for good; the weapon then flies out ballistically. */
  missed?: boolean;
  trailFrom?: THREE.Vector3;
  maxSpeedMps?: number;
  maxGLoad?: number;
  damage?: number;
  age: number;
  maxLifetime: number;
  motorBurnTime: number;
  alive: boolean;
  mesh?: THREE.Object3D;
}

/** Ground, sea, undersea and drone units beyond the basic wave. Counts are per wave or stage. */
export interface WarForceCounts {
  flakGuns?: number;
  manpadTeams?: number;
  rocketLaunchers?: number;
  ballisticLaunchers?: number;
  convoyTrucks?: number;
  ifvs?: number;
  reconDrones?: number;
  attackHelos?: number;
  transportHelos?: number;
  missileBoats?: number;
  seaDrones?: number;
  attackSubs?: number;
  underwaterDrones?: number;
  /** Planes that jam the player's radar, or listen to it. */
  jammingPlanes?: number;
  /** The player's side. */
  friendlyJammers?: number;
  loyalWingmen?: number;
  friendlyArmor?: number;
  friendlyRockets?: number;
  friendlyHelos?: number;
  alliedShips?: number;
}

/** What a wave or a stage of a mission sends against the player. */
export interface ForcePlan {
  initialHostileFighters?: number;
  initialDrones?: number;
  initialSamSites?: number;
  initialGroundArmor?: number;
  hasIadsC2?: boolean;
  hasEwJammer?: boolean;
  initialShips?: number;
  raiderDrones?: number;
  hostileAwacs?: boolean;
  forces?: WarForceCounts;
}

export interface MissionStage extends ForcePlan {
  text: string;
  targets: GoalTarget[];
}

/** A strike the enemy calls in at a set time. */
export interface EnemyStrikePlan {
  kind: StrikeId;
  /** Seconds after the phase begins, then the pause between further ones. */
  atSec: number;
  everySec?: number;
  count?: number;
  /** Phase of the mission it belongs to. 0 is the opening one. */
  stage?: number;
  /** With every one of these destroyed it does not come. */
  stop?: StructureType | 'ballistic' | 'submarine' | 'ship';
}

export interface MissionBriefing {
  situation: string;
  /** What to do, in order. */
  steps: string[];
  threats: string;
  /** What helps, and which strikes go with it. */
  support: string;
}

export interface MissionScenario {
  /** What differs when that country flies it. A capital is only ever attacked by the other side. */
  forSide?: Partial<Record<WarSide, Partial<Omit<MissionScenario, 'id' | 'forSide'>>>>;
  id: string;
  title: string;
  tag: string;
  description: string;
  initialHostileFighters: number;
  initialDrones: number;
  initialSamSites?: number;
  initialGroundArmor?: number;
  hasIadsC2: boolean;
  hasEwJammer?: boolean;
  friendlyCapCount?: number;
  respawnWaves: boolean;
  /** Mission only makes sense in this theatre, so selecting it switches there. */
  theater?: TheaterId;
  /** Hostile surface combatants. */
  initialShips?: number;
  /** Slow one-way drones that fly into a friendly unit. */
  raiderDrones?: number;
  hostileAwacs?: boolean;
  forces?: WarForceCounts;
  /** Conditions the mission is written for. The player can change them afterwards. */
  time?: TimeId;
  weather?: WeatherId;
  season?: SeasonId;
  /** Without a goal the mission is an endless series of waves. */
  goal?: {
    text: string;
    targets: GoalTarget[];
    /** Losing this friendly unit loses the mission. */
    protect?: 'friendly_sam' | 'friendly_ship';
    /** Later phases, each with its own targets and forces. The mission is won after the last one. */
    stages?: MissionStage[];
    /** Won by taking off, landing at the home base and stopping. */
    land?: boolean;
  };
  /** Where the enemy's land and sea forces are measured from, in km from home. Left out, they stand around their own base. */
  frontKm?: number;
  /** Begin parked on the runway or the catapult instead of in the air. */
  start?: StartId;
  /** Strikes the player may call in. Kinds left out keep their usual number; nuclear ones are only given here. */
  strikes?: Partial<Record<StrikeId, number>>;
  enemyStrikes?: EnemyStrikePlan[];
  /** The enemy fires this many seconds in, unless the building named here has fallen. That loses the mission. */
  countdown?: { sec: number; stop: StructureType; text: string };
  /** Belongs to the India v Pakistan war, and is offered only there. */
  war?: 'indopak';
  /** The front of that war the mission is fought on. The last battle is on all of them. */
  domain?: WarDomain | 'all';
  campaign?: CampaignId;
  /** The cyber cell takes part. `sabotage` lets it wreck the buildings named, while the jet carries its signal. */
  cyber?: { points?: number; sabotage?: StructureType[] };
  /** The written briefing in the hangar. */
  briefing?: MissionBriefing;
}

export interface RadioCommsMessage {
  id: number;
  sender: string;
  roleTag?: string;
  text: string;
  level: 'info' | 'warn' | 'alert' | 'kill';
  timestamp: number;
}
