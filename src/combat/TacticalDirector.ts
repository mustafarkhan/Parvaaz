import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
  OpforPresetId,
  RadioCommsMessage,
  VectorEntity,
  VectorFaction,
  VectorKind,
  WeaponType,
} from '../types/sim';
import { MUNITION_REGISTRY, MunitionSpec } from '../weapons/WeaponRegistry';

export const MISSION_SCENARIOS: MissionScenario[] = [
  {
    id: 'alpine_cap',
    title: 'OP SKY SHIELD // COMBINED-ARMS NCW & EW OFFENSIVE',
    tag: 'AIR + IADS + EW JAMMERS',
    description:
      'Full Link-16 & Electronic Warfare battlespace: AWACS Sky Eye, Reaper JTAC, Friendly CAP Wingman & Patriot ADS vs Multi-Gen Fighters, S-400/HQ-9B ADS, Krasukha-4 EW Jammer & Armor.',
    initialHostileFighters: 2,
    initialDrones: 2,
    initialSamSites: 1,
    initialGroundArmor: 3,
    hasIadsC2: true,
    hasEwJammer: true,
    friendlyCapCount: 1,
    respawnWaves: true,
  },
  {
    id: 'iron_weasel_sead',
    title: 'OP IRON WEASEL // IADS DEAD, EW SUPPRESSION & CAS',
    tag: 'S-400 / HQ-9 + KRASUKHA-4',
    description:
      'Burn through Krasukha-4 DRFM jamming with ECCM [E], destroy the Big-Bird C2 & multi-layered S-400 / Buk-M3 / Pantsir ADS with ARMs, then smash the armor column.',
    initialHostileFighters: 2,
    initialDrones: 1,
    initialSamSites: 2,
    initialGroundArmor: 4,
    hasIadsC2: true,
    hasEwJammer: true,
    friendlyCapCount: 1,
    respawnWaves: true,
  },
  {
    id: 'red_flag_gauntlet',
    title: 'COALITION ACE FURBALL // MULTINATIONAL AIR DOMINANCE',
    tag: '4 ELITE FIGHTERS + ADS',
    description:
      'High-intensity BVR-to-WVR air superiority clash against J-20, Eurofighter, Rafale, Su-57 & Su-35 flights backed by mobile SAMs and airborne EW pods.',
    initialHostileFighters: 4,
    initialDrones: 2,
    initialSamSites: 1,
    initialGroundArmor: 2,
    hasIadsC2: false,
    hasEwJammer: true,
    friendlyCapCount: 1,
    respawnWaves: true,
  },
  {
    id: 'free_mach_run',
    title: 'FREE FLIGHT, COCKPIT AVIONICS & TARGET RANGE',
    tag: 'NON-HOSTILE SANDBOX',
    description:
      'Non-firing supersonic canyon runs, 3D cockpit MFD testing, EW radar trials, and live weapon practice against airborne drones.',
    initialHostileFighters: 0,
    initialDrones: 4,
    initialSamSites: 0,
    initialGroundArmor: 0,
    hasIadsC2: false,
    hasEwJammer: false,
    friendlyCapCount: 1,
    respawnWaves: true,
  },
];

interface OpforPackageConfig {
  id: OpforPresetId;
  label: string;
  fighters: Array<{ glb: AircraftId; label: string; rwr: string; hasEscortEw?: boolean }>;
  c2Label: string;
  ewLabel: string;
  longSamLabel: string;
  longSamRangeM: number;
  medSamLabel: string;
  medSamRangeM: number;
  shoradLabel: string;
  tankLabel: string;
}

export const OPFOR_PACKAGES: Record<OpforPresetId, OpforPackageConfig> = {
  russian_iads: {
    id: 'russian_iads',
    label: 'VKS & S-400 TRIUMF IADS',
    fighters: [
      { glb: 'su57', label: 'SU-57 FELON', rwr: '57', hasEscortEw: true },
      { glb: 'su35', label: 'SU-35S FLANKER-E', rwr: '35', hasEscortEw: true },
    ],
    c2Label: '91N6E BIG-BIRD C2',
    ewLabel: '1L267 KRASUKHA-4 EW',
    longSamLabel: 'S-400 TRIUMF (SA-21)',
    longSamRangeM: 21500,
    medSamLabel: 'BUK-M3 (SA-17)',
    medSamRangeM: 14200,
    shoradLabel: 'PANTSIR-S1 (SA-22)',
    tankLabel: 'T-90M PRORYV MBT',
  },
  eastern_a2ad: {
    id: 'eastern_a2ad',
    label: 'DRAGON A2/AD & HQ-9B NET',
    fighters: [
      { glb: 'j20', label: 'J-20A MIGHTY DRAGON', rwr: '20', hasEscortEw: true },
      { glb: 'j35', label: 'J-35A GYRFALCON', rwr: 'J5' },
      { glb: 'j10c', label: 'J-10C VIGOROUS DRAGON', rwr: '10', hasEscortEw: true },
      { glb: 'jf17', label: 'JF-17C BLOCK III', rwr: 'JF' },
    ],
    c2Label: 'JY-27A VHF ANTI-STEALTH C2',
    ewLabel: 'JN-1101 BROADBAND EW',
    longSamLabel: 'HQ-9B LONG-RANGE ADS',
    longSamRangeM: 20500,
    medSamLabel: 'HQ-16FE MEDIUM SAM',
    medSamRangeM: 13800,
    shoradLabel: 'PGZ-09 / HQ-17A SHORAD',
    tankLabel: 'ZTZ-99A MAIN BATTLE TANK',
  },
  euro_nato: {
    id: 'euro_nato',
    label: 'EURO-NATO TYPHOON/RAFALE & PATRIOT',
    fighters: [
      { glb: 'eurofighter', label: 'TYPHOON TRANCHE 4', rwr: 'EF', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE F4 SPECTRA', rwr: 'RF', hasEscortEw: true },
      { glb: 'f35', label: 'F-35A BLOCK 4', rwr: '35' },
      { glb: 'f16', label: 'F-16V BLOCK 70', rwr: '16' },
    ],
    c2Label: 'AN/MPQ-65 PATRIOT C2',
    ewLabel: 'SCORPIUS-G DRFM EW',
    longSamLabel: 'MIM-104F PATRIOT PAC-3',
    longSamRangeM: 21000,
    medSamLabel: 'IRIS-T SLM / NASAMS-3',
    medSamRangeM: 14000,
    shoradLabel: 'SKYRANGER 30 SHORAD',
    tankLabel: 'LEOPARD 2A8 MBT',
  },
  red_flag_mixed: {
    id: 'red_flag_mixed',
    label: 'GLOBAL COALITION RED-FLAG MIX',
    fighters: [
      { glb: 'j20', label: 'J-20A MIGHTY DRAGON', rwr: '20', hasEscortEw: true },
      { glb: 'eurofighter', label: 'EUROFIGHTER TYPHOON', rwr: 'EF', hasEscortEw: true },
      { glb: 'su57', label: 'SU-57 FELON', rwr: '57', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE F4 OMNIROLE', rwr: 'RF', hasEscortEw: true },
      { glb: 'su35', label: 'SU-35S FLANKER-E', rwr: '35' },
    ],
    c2Label: '91N6E / JY-27 JOINT C2',
    ewLabel: 'KRASUKHA-4 STRATEGIC EW',
    longSamLabel: 'S-400 / HQ-9B COMPOSITE ADS',
    longSamRangeM: 21500,
    medSamLabel: 'PATRIOT / BUK-M3 ADS',
    medSamRangeM: 14500,
    shoradLabel: 'PANTSIR-S1 / TOR-M2',
    tankLabel: 'T-90M / ZTZ-99A ARMOR',
  },
};

interface ExplosionFx {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

export class TacticalDirector {
  public readonly group = new THREE.Group();
  public readonly ncwLinksGroup = new THREE.Group();
  public show3dNcwLinks = true;
  public showFullBattlespaceMap = false;
  public voiceRadioEnabled = false;

  public vectors: VectorEntity[] = [];
  public munitions: MunitionEntity[] = [];
  public commsFeed: RadioCommsMessage[] = [];

  public activeScenario: MissionScenario = MISSION_SCENARIOS[0];
  public opforPreset: OpforPresetId = 'red_flag_mixed';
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

  private explosions: ExplosionFx[] = [];
  private smokePuffs: SmokePuff[] = [];
  private glbCache = new Map<AircraftId, THREE.Group>();
  private unitGlbCache = new Map<string, THREE.Group>();
  private unitTintMats = new Map<number, THREE.MeshStandardMaterial>();
  private static readonly UNIT_GLB_KEYS = [
    'awacs',
    'reaper',
    'sam_radar',
    'sam_launcher',
    'tel_truck',
    'shorad',
    'tank_m1',
    'tank_t90',
  ];

  private friendlyLinkLines: THREE.LineSegments;
  private hostileLinkLines: THREE.LineSegments;
  private ewJamLines: THREE.LineSegments;
  private readonly friendlyLinkBuf = new Float32Array(256 * 3);
  private readonly hostileLinkBuf = new Float32Array(256 * 3);
  private readonly ewJamLinkBuf = new Float32Array(128 * 3);

  private readonly missileGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.7, 8);
  private readonly bulletGeo = new THREE.BoxGeometry(0.16, 0.16, 6.5);
  private readonly flareGeo = new THREE.SphereGeometry(0.45, 8, 8);
  private readonly smokeGeo = new THREE.IcosahedronGeometry(1.0, 0);

  private readonly missileMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });
  private readonly bulletMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.9, 0.25) });
  private readonly aaaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.6, 0.55) });
  private readonly flareMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.35, 0.55) });
  private readonly smokeMat = new THREE.MeshBasicMaterial({
    color: 0x3a4048,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  constructor(scene: THREE.Scene) {
    this.missileGeo.rotateX(Math.PI / 2);

    const makeSegs = (buf: Float32Array, color: number, opacity: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(buf, 3));
      geo.setDrawRange(0, 0);
      const seg = new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      seg.frustumCulled = false;
      return seg;
    };

    this.friendlyLinkLines = makeSegs(this.friendlyLinkBuf, 0x38e8ff, 0.26);
    this.hostileLinkLines = makeSegs(this.hostileLinkBuf, 0xff3b52, 0.28);
    this.ewJamLines = makeSegs(this.ewJamLinkBuf, 0xe056ff, 0.34);

    this.ncwLinksGroup.add(this.friendlyLinkLines, this.hostileLinkLines, this.ewJamLines);
    this.group.add(this.ncwLinksGroup);

    scene.add(this.group);
    this.preloadAllFleetGlbs();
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
        ? `<< ${this.playerSpec.ewSuiteName}: ACTIVE DRFM ECM JAMMING ON — Suppressing enemy S-400/HQ-9 & fighter radar locks! >>`
        : this.ewMode === 'ECCM_BURN'
          ? `<< ${this.playerSpec.radarName}: FREQUENCY-AGILE ECCM BURN-THROUGH & HOME-ON-JAM [HOJ] ENGAGED! >>`
          : `<< ${this.playerSpec.ewSuiteName}: LPI PASSIVE ESM STANDBY — Low-observable signature & capacitor recharge. >>`;
    this.pushRadio('EW SUITE', msg, this.ewMode === 'STBY' ? 'info' : 'warn');
    return this.ewMode;
  }

  public toggle3dNcwLinks(): boolean {
    this.show3dNcwLinks = !this.show3dNcwLinks;
    this.ncwLinksGroup.visible = this.show3dNcwLinks;
    return this.show3dNcwLinks;
  }

  public toggleFullBattlespaceMap(): boolean {
    this.showFullBattlespaceMap = !this.showFullBattlespaceMap;
    return this.showFullBattlespaceMap;
  }

  public setMasterModeSlot(slot: 1 | 2 | 3 | 4): void {
    if (slot === 1) {
      this.masterMode = 'BVR';
      this.selectedWeapon = this.aim120Count > 0 ? 'AIM120' : 'AIM9X';
    } else if (slot === 2) {
      this.masterMode = 'WVR';
      this.selectedWeapon = 'AIM9X';
    } else if (slot === 3) {
      this.masterMode = 'STRIKE';
      this.selectedWeapon = 'AGM65';
      const gnd = this.vectors.find((v) => v.alive && v.faction === 'hostile' && v.isGround);
      if (gnd) {
        this.lockedTargetId = gnd.id;
        this.radarLockProgress = 1.0;
      }
    } else {
      this.masterMode = 'SEAD';
      this.selectedWeapon = 'AGM88';
      const emitter = this.vectors.find(
        (v) =>
          v.alive &&
          v.faction === 'hostile' &&
          (v.kind === 'ew_jammer' || v.kind === 'c2_radar' || v.kind === 'sam' || v.kind === 'shorad' || v.ewJammingActive)
      );
      if (emitter) {
        this.lockedTargetId = emitter.id;
        this.radarLockProgress = 1.0;
      }
    }
  }

  private preloadAllFleetGlbs(): void {
    if (typeof window === 'undefined') return;
    const loader = new GLTFLoader();
    for (const key of TacticalDirector.UNIT_GLB_KEYS) {
      loader.load(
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
        () => {}
      );
    }
    for (const id of Object.keys(PLAYABLE_AIRCRAFT) as AircraftId[]) {
      const spec = PLAYABLE_AIRCRAFT[id];
      loader.load(
        spec.glbUrl,
        (gltf) => {
          const wrap = new THREE.Group();
          const m = gltf.scene;
          m.scale.setScalar(spec.scale);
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
                std.side = THREE.FrontSide;
              }
            }
          });
          wrap.add(m);
          this.glbCache.set(id, wrap);
        },
        undefined,
        () => {}
      );
    }
  }

  public clearAllEntities(): void {
    for (const v of this.vectors) {
      if (v.mesh) this.group.remove(v.mesh);
    }
    for (const m of this.munitions) {
      if (m.mesh) this.group.remove(m.mesh);
    }
    this.vectors = [];
    this.munitions = [];
    this.lockedTargetId = null;
    this.awacsAssignedTargetId = null;
    this.radarLockProgress = 0;
  }

  public rearmPlayer(): void {
    const ld = this.playerSpec.loadout;
    this.aim120Count = ld.aim120;
    this.aim9xCount = ld.aim9x;
    this.agm88Count = ld.agm88;
    this.agm65Count = ld.agm65;
    this.vulcanAmmo = this.playerSpec.gunAmmo;
    this.flareCount = ld.flares;
    this.chaffCount = ld.flares;
    this.ewCapacitor = 100;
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
    waterLevelM: number
  ): void {
    this.activeScenario = MISSION_SCENARIOS.find((s) => s.id === scenarioId) ?? MISSION_SCENARIOS[0];
    this.clearAllEntities();
    this.rearmPlayer();
    this.waveNumber = 1;
    this.kills = 0;
    this.score = 0;

    // 1. Friendly Link-16 AWACS "SKY EYE"
    this.spawnVector({
      callsign: 'SKY EYE',
      typeLabel: 'E-3G SENTRY AWACS',
      rwrCode: 'AW',
      faction: 'friendly',
      kind: 'awacs',
      ncwNodeRole: 'awacs',
      position: new THREE.Vector3(playerPos.x - 9500, Math.max(4400, playerPos.y + 1800), playerPos.z + 6500),
      headingDeg: 90,
      speedMps: 185,
      orbitRadiusM: 6800,
    });

    // 2. Friendly MQ-9 Reaper JTAC Laser-Designation ISR UAV
    this.spawnVector({
      callsign: 'REAPER 4-1',
      typeLabel: 'MQ-9B JTAC ISR',
      rwrCode: 'JT',
      faction: 'friendly',
      kind: 'uav',
      ncwNodeRole: 'jtac',
      position: new THREE.Vector3(playerPos.x + 1600, Math.max(2500, playerPos.y + 200), playerPos.z - 5600),
      headingDeg: 0,
      speedMps: 118,
      orbitRadiusM: 3200,
    });

    // 3. Friendly Patriot PAC-3 / HQ-9 Allied Forward Air Defense Battery + M1A2 Armor Spearhead!
    const friendlySamSpot = this.findDryGroundSpot(
      playerPos.x - 1800,
      playerPos.z + 2200,
      true,
      sampleTerrain,
      waterLevelM
    );
    this.spawnVector({
      callsign: 'GUARDIAN PAC-3',
      typeLabel: 'ALLIED PATRIOT ADS',
      rwrCode: 'PT',
      faction: 'friendly',
      kind: 'sam',
      ncwNodeRole: 'friendly_sam',
      adsBaseRangeM: 18500,
      position: friendlySamSpot.add(new THREE.Vector3(0, 4, 0)),
      headingDeg: playerHeadingDeg,
      speedMps: 0,
    });

    const friendlyArmorPos = this.findDryGroundSpot(
      playerPos.x - 750,
      playerPos.z - 3900,
      false,
      sampleTerrain,
      waterLevelM
    );
    this.spawnVector({
      callsign: 'HAMMER 2-1',
      typeLabel: 'M1A2 SEPv3 ARMOR',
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

    // 5. Spawn OpFor Wave (Air + IADS C2 + Krasukha-4 EW Jammer + Multi-Tier ADS + Armor)
    this.spawnMissionWave(
      this.activeScenario.initialHostileFighters,
      this.activeScenario.initialDrones,
      this.activeScenario.initialSamSites ?? 0,
      this.activeScenario.initialGroundArmor ?? 0,
      this.activeScenario.hasIadsC2,
      Boolean(this.activeScenario.hasEwJammer),
      playerPos,
      playerHeadingDeg,
      sampleTerrain,
      waterLevelM
    );

    this.assignAwacsPriorityTarget(playerPos, true);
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
    ewJammingActive?: boolean;
    ewJamRadiusM?: number;
    position: THREE.Vector3;
    headingDeg: number;
    speedMps: number;
    orbitRadiusM?: number;
  }): VectorEntity {
    const id = `vec_${this.nextEntitySeq++}`;
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      THREE.MathUtils.degToRad(-opts.headingDeg)
    );
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const vel = fwd.multiplyScalar(opts.speedMps);

    const isGround = ['c2_radar', 'ew_jammer', 'sam', 'shorad', 'tank', 'bunker'].includes(opts.kind);
    const hpMap: Record<VectorKind, number> = {
      fighter: 105,
      drone: 60,
      awacs: 280,
      uav: 90,
      carrier: 800,
      c2_radar: 145,
      ew_jammer: 120,
      sam: 125,
      shorad: 95,
      tank: 135,
      bunker: 230,
    };

    const mesh = this.createVectorMesh(opts.faction, opts.kind, opts.typeLabel, opts.aircraftGlbKey);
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
      ncwNodeRole: opts.ncwNodeRole,
      aircraftGlbKey: opts.aircraftGlbKey,
      adsBaseRangeM: opts.adsBaseRangeM ?? (opts.kind === 'sam' ? 19500 : opts.kind === 'shorad' ? 4600 : 0),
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
      rcs: isGround ? 8.0 : opts.kind === 'fighter' ? 2.2 : 0.8,
      irSignature: opts.kind === 'fighter' ? 1.2 : 0.7,
      radarEmitting: ['fighter', 'sam', 'c2_radar', 'ew_jammer', 'shorad', 'awacs'].includes(opts.kind),
      terrainMaskedFromPlayer: false,
      datalinkVisible: true,
      laserDesignated: false,
      lockingPlayer: false,
      alive: true,
      aiPhase: isGround ? (opts.kind === 'tank' ? 'ground_advance' : 'sam_track') : 'patrol',
      aiTimer: Math.random() * 6,
      fireCooldown: opts.kind === 'shorad' ? 2.2 : 7 + Math.random() * 5,
      waypointOrigin: opts.position.clone(),
      orbitRadiusM: opts.orbitRadiusM ?? 3800,
      mesh,
    };

    this.vectors.push(entity);
    return entity;
  }

  private findDryGroundSpot(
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
    const pkg = OPFOR_PACKAGES[this.opforPreset];
    const fwdRad = THREE.MathUtils.degToRad(playerHeadingDeg);
    const fwdX = Math.sin(fwdRad);
    const fwdZ = -Math.cos(fwdRad);

    for (let i = 0; i < numFighters; i++) {
      const dist = 9200 + i * 2400;
      const spreadAngle = fwdRad + (i % 2 === 0 ? -0.28 : 0.30);
      const sx = playerPos.x + Math.sin(spreadAngle) * dist;
      const sz = playerPos.z - Math.cos(spreadAngle) * dist;
      const ground = Math.max(waterLevelM, sampleTerrain(sx, sz));
      const sy = Math.max(ground + 950, playerPos.y + (i % 2 === 0 ? 380 : -140));
      const ft = pkg.fighters[i % pkg.fighters.length];

      this.spawnVector({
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
    }

    for (let i = 0; i < numDrones; i++) {
      const dist = 4800 + i * 1900;
      const spread = (i - (numDrones - 1) / 2) * 1500;
      const sx = playerPos.x + fwdX * dist - fwdZ * spread;
      const sz = playerPos.z + fwdZ * dist + fwdX * spread;
      const ground = Math.max(waterLevelM, sampleTerrain(sx, sz));
      const sy = Math.max(ground + 520, 1420 + (i % 2) * 360);

      this.spawnVector({
        callsign: `OKHOTNIK-UAV ${i + 1}`,
        typeLabel: 'S-70 / GJ-11 UCAV',
        rwrCode: 'UC',
        faction: 'hostile',
        kind: 'drone',
        aircraftGlbKey: 'j35',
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
        typeLabel: isLongRange ? pkg.longSamLabel : pkg.medSamLabel,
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
          typeLabel: pkg.shoradLabel,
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
          typeLabel: pkg.tankLabel,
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
    // Earthen / concrete revetment pad blending ground vehicles smoothly into terrain!
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.86, radius * 1.15, 3.2, 16),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.92, metalness: 0.04 })
    );
    pad.position.y = -2.2;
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
  ): Array<{ key: string; pos: [number, number, number]; rotY?: number; scale?: number; tint?: number }> | null {
    const friendly = faction === 'friendly';
    const sandTint = 0x8a7f5e;
    switch (kind) {
      case 'sam': {
        const tint = friendly || typeLabel.includes('PATRIOT') || typeLabel.includes('NASAMS') ? sandTint : undefined;
        return [
          { key: 'sam_radar', pos: [0, -0.6, 4], tint },
          { key: 'sam_launcher', pos: [-11, -0.6, -6], rotY: 0.35, tint },
          { key: 'sam_launcher', pos: [11, -0.6, -6], rotY: -0.35, tint },
        ];
      }
      case 'c2_radar':
        return [
          { key: 'sam_radar', pos: [0, -0.6, 2], scale: 1.25 },
          { key: 'tel_truck', pos: [13, -0.6, -4], rotY: 0.5 },
        ];
      case 'ew_jammer':
        return [{ key: 'tel_truck', pos: [0, -0.6, 0], scale: 1.1 }];
      case 'shorad':
        return [{ key: 'shorad', pos: [0, -2.5, 0], scale: 1.15, tint: friendly ? sandTint : undefined }];
      case 'tank':
        return friendly
          ? [{ key: 'tank_m1', pos: [0, -2.5, 0] }]
          : [{ key: 'tank_t90', pos: [0, -2.5, 0] }];
      case 'awacs':
        return [{ key: 'awacs', pos: [0, -3.0, 0] }];
      case 'uav':
        return [{ key: 'reaper', pos: [0, 0, 0] }];
      default:
        return null;
    }
  }

  private getUnitTintMaterial(src: THREE.Material, tint: number): THREE.MeshStandardMaterial {
    let m = this.unitTintMats.get(tint);
    if (!m) {
      m = (src as THREE.MeshStandardMaterial).clone();
      m.color.setHex(tint);
      this.unitTintMats.set(tint, m);
    }
    return m;
  }

  private attachUnitGlbs(
    g: THREE.Group,
    fallback: THREE.Object3D,
    parts: Array<{ key: string; pos: [number, number, number]; rotY?: number; scale?: number; tint?: number }>
  ): void {
    const ready = () => parts.every((p) => this.unitGlbCache.has(p.key));
    const build = () => {
      for (const p of parts) {
        const clone = this.unitGlbCache.get(p.key)!.clone(true);
        clone.name = `unit_glb_${p.key}`;
        clone.position.set(p.pos[0], p.pos[1], p.pos[2]);
        clone.rotation.y = p.rotY ?? 0;
        clone.scale.setScalar(p.scale ?? 1);
        if (p.tint !== undefined) {
          clone.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) mesh.material = this.getUnitTintMaterial(mesh.material as THREE.Material, p.tint!);
          });
        }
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
    setTimeout(() => clearInterval(timer), 15000);
  }

  private createVectorMesh(
    faction: VectorFaction,
    kind: VectorKind,
    typeLabel = '',
    aircraftGlbKey?: AircraftId
  ): THREE.Group {
    const proc = this.createProceduralVectorMesh(faction, kind, typeLabel, aircraftGlbKey);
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
      const dishMat = new THREE.MeshStandardMaterial({ color: 0x7b8682, roughness: 0.34, metalness: 0.72 });
      const pulseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 1.8) });

      g.add(this.createRevetmentPad(18, 0x3c3d35));
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 18.5), truckMat);
      const shelter = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.8, 12.0), truckMat);
      shelter.position.set(0, 4.2, 1.5);

      const turret = new THREE.Group();
      turret.name = 'rotating_radar';
      turret.userData.keepWithGlb = true;
      turret.position.set(0, 8.6, 1.5);
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 3.6, 10), dishMat);
      const dishL = new THREE.Mesh(new THREE.SphereGeometry(3.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), dishMat);
      dishL.rotation.x = -Math.PI / 2;
      dishL.position.set(-3.4, 1.4, -1.2);
      const dishR = dishL.clone();
      dishR.position.x = 3.4;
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
      const isPatriot = isFriendly || typeLabel.includes('PATRIOT') || typeLabel.includes('NASAMS');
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
      if (kind === 'drone' || kind === 'uav') clone.scale.setScalar(0.68);
      g.add(clone);
      return g;
    }

    // Async attach GLB once loaded if spawned before cache finishes!
    if (key && typeof window !== 'undefined') {
      const checkTimer = setInterval(() => {
        if (this.glbCache.has(key)) {
          clearInterval(checkTimer);
          g.clear();
          const clone = this.glbCache.get(key)!.clone(true);
          if (kind === 'drone' || kind === 'uav') clone.scale.setScalar(0.68);
          g.add(clone);
        }
      }, 250);
      setTimeout(() => clearInterval(checkTimer), 8000);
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
    if (t.includes('J-35') || t.includes('UCAV')) return 'j35';
    if (t.includes('J-10')) return 'j10c';
    if (t.includes('JF-17')) return 'jf17';
    if (t.includes('RAFALE')) return 'rafale';
    if (t.includes('TYPHOON') || t.includes('EUROFIGHTER')) return 'eurofighter';
    if (t.includes('57')) return 'su57';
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
    if (tgt.isGround) return `BRG ${brg}° / ${rngKm}KM / SURFACE`;
    const altKft = Math.round((tgt.position.y * 3.28084) / 1000);
    const toPlayer = fromPos.clone().sub(tgt.position).normalize();
    const tgtFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(tgt.quaternion);
    const dot = tgtFwd.dot(toPlayer);
    const aspect = dot > 0.65 ? 'HOT' : dot < -0.35 ? 'COLD' : 'FLANK';
    return `BRAA ${brg}°/${rngKm}KM/${altKft}KFT ${aspect}`;
  }

  private assignAwacsPriorityTarget(playerPos: THREE.Vector3, announce: boolean): VectorEntity | null {
    for (const v of this.vectors) v.awacsPriorityTarget = false;

    const candidates = this.vectors.filter((v) => v.alive && v.faction === 'hostile');
    if (candidates.length === 0) {
      this.awacsAssignedTargetId = null;
      return null;
    }

    // Prioritize: 1) Active EW Jammer blocking radar, 2) Big-Bird IADS C2, 3) Nearest Fighter, 4) Long-Range SAM
    candidates.sort((a, b) => {
      const scoreOf = (v: VectorEntity) => {
        const d = v.position.distanceTo(playerPos);
        const roleWeight =
          v.kind === 'ew_jammer' ? -14000 : v.kind === 'c2_radar' ? -11000 : v.kind === 'fighter' ? -8000 : v.kind === 'sam' ? -5000 : 0;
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
          ? 'Switch EW [E] to ECCM & prosecute with ARM [4]!'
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
    const hostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile');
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
    const emitSmokeThisTick = this.smokeAccum >= 0.034;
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

    this.friendlyAwacsOnline = Boolean(awacs);
    this.friendlyJtacOnline = Boolean(jtac);
    this.friendlyPatriotOnline = Boolean(patriot);
    this.hostileIadsLinked = Boolean(enemyC2);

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
      v.laserDesignated =
        v.faction === 'hostile' &&
        v.isGround &&
        (v.laserDesignated ||
          (this.friendlyJtacOnline && jtac!.position.distanceTo(v.position) < 15000));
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
          `<< VECTOR UPDATE: Priority ${curPri.callsign} (${curPri.typeLabel}) ${braa}${this.playerRadarJammedLevel > 0.35 ? ' — Heavy DRFM Jamming, engage ECCM [E]!' : ''} >>`,
          this.playerRadarJammedLevel > 0.35 ? 'warn' : 'info',
          'C2 BRAA'
        );
      }
    }

    this.update3dNcwLinkLines(player, awacs ?? null, jtac ?? null, enemyC2 ?? null, hostileJammers);
    this.updateRadarLock(dt, player);

    const gunTrigger = fireGun || (launchMissile && this.selectedWeapon === 'GUN');
    if (gunTrigger && this.gunCooldown <= 0 && this.vulcanAmmo > 0) {
      this.firePlayerVulcan(player);
      this.gunCooldown = this.playerSpec.id === 'a10' ? 0.042 : 0.032;
    }

    if (launchMissile && this.selectedWeapon !== 'GUN' && this.missileCooldown <= 0) {
      this.launchPlayerMissile(player, onOpenBayDoors);
    }

    if (deployFlare && (this.flareCount > 0 || this.chaffCount > 0)) {
      this.deployPlayerFlares(player);
    }

    this.updateVectors(dt, player, sampleTerrain, waterLevelM);
    this.updateMunitions(dt, player, emitSmokeThisTick, sampleTerrain, waterLevelM);
    this.updateFx(dt);

    const aliveHostiles = this.vectors.filter((v) => v.alive && v.faction === 'hostile').length;
    if (aliveHostiles === 0 && this.activeScenario.respawnWaves) {
      this.waveNumber++;
      const nf =
        this.activeScenario.id === 'free_mach_run'
          ? 0
          : this.activeScenario.initialHostileFighters + Math.min(3, Math.floor(this.waveNumber / 2));
      const nd = Math.max(1, this.activeScenario.initialDrones);
      const ns = this.activeScenario.initialSamSites ?? 0;
      const na = this.activeScenario.initialGroundArmor ?? 0;
      this.rearmPlayer();
      this.spawnMissionWave(
        nf,
        nd,
        ns,
        na,
        this.activeScenario.hasIadsC2,
        Boolean(this.activeScenario.hasEwJammer),
        player.position,
        player.headingDeg,
        sampleTerrain,
        waterLevelM
      );
      this.assignAwacsPriorityTarget(player.position, false);
      this.pushRadio(
        'AWACS SKY EYE',
        `<< Sector cleared! Rearmed via Link-16 logistics. Wave ${this.waveNumber} entering battlespace! >>`,
        'info'
      );
    }
  }

  private update3dNcwLinkLines(
    player: FlightState,
    awacs: VectorEntity | null,
    jtac: VectorEntity | null,
    enemyC2: VectorEntity | null,
    hostileJammers: VectorEntity[]
  ): void {
    if (!this.show3dNcwLinks) return;

    const pushSeg = (buf: Float32Array, maxVerts: number, idx: number, a: THREE.Vector3, b: THREE.Vector3): number => {
      if (idx + 2 > maxVerts) return idx;
      const o = idx * 3;
      buf[o] = a.x;
      buf[o + 1] = a.y;
      buf[o + 2] = a.z;
      buf[o + 3] = b.x;
      buf[o + 4] = b.y;
      buf[o + 5] = b.z;
      return idx + 2;
    };

    let fCount = 0;
    if (awacs) {
      fCount = pushSeg(this.friendlyLinkBuf, 256, fCount, awacs.position, player.position);
      if (jtac) fCount = pushSeg(this.friendlyLinkBuf, 256, fCount, awacs.position, jtac.position);
    }
    if (jtac) {
      fCount = pushSeg(this.friendlyLinkBuf, 256, fCount, player.position, jtac.position);
      for (const v of this.vectors) {
        if (v.alive && v.laserDesignated) {
          fCount = pushSeg(this.friendlyLinkBuf, 256, fCount, jtac.position, v.position);
        }
      }
    }
    this.friendlyLinkLines.geometry.setDrawRange(0, fCount);
    (this.friendlyLinkLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    let hCount = 0;
    if (enemyC2) {
      for (const v of this.vectors) {
        if (
          v.alive &&
          v.faction === 'hostile' &&
          v.id !== enemyC2.id &&
          (v.kind === 'sam' || v.kind === 'shorad' || v.kind === 'fighter' || v.kind === 'ew_jammer')
        ) {
          hCount = pushSeg(this.hostileLinkBuf, 256, hCount, enemyC2.position, v.position);
        }
      }
    }
    this.hostileLinkLines.geometry.setDrawRange(0, hCount);
    (this.hostileLinkLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // 3D Magenta EW Jamming Beams!
    let eCount = 0;
    for (const jam of hostileJammers) {
      if (jam.position.distanceTo(player.position) < (jam.ewJamRadiusM ?? 20000)) {
        eCount = pushSeg(this.ewJamLinkBuf, 128, eCount, jam.position, player.position);
      }
    }
    if (this.ewMode === 'ECM_JAM') {
      const locked = this.getLockedTarget();
      if (locked) {
        eCount = pushSeg(this.ewJamLinkBuf, 128, eCount, player.position, locked.position);
      }
    }
    this.ewJamLines.geometry.setDrawRange(0, eCount);
    (this.ewJamLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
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
        if ((this.selectedWeapon === 'AIM120' || this.selectedWeapon === 'AIM9X') && v.isGround) continue;
        if (!v.datalinkVisible && this.selectedWeapon !== 'AGM88') continue;

        const toV = v.position.clone().sub(player.position);
        const dist = toV.length();
        if (dist > wepSpec.maxRangeKm * 1000 * 1.18) continue;
        const angle = Math.acos(THREE.MathUtils.clamp(toV.divideScalar(dist).dot(playerFwd), -1, 1));
        if (angle < THREE.MathUtils.degToRad(66)) {
          let roleBonus = 0;
          if (this.selectedWeapon === 'AGM88' && (v.kind === 'ew_jammer' || v.kind === 'c2_radar' || v.kind === 'sam'))
            roleBonus = -20000;
          if (this.selectedWeapon === 'AGM65' && v.isGround) roleBonus = -16000;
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

    if (current.terrainMaskedFromPlayer && !current.datalinkVisible && this.selectedWeapon !== 'AGM88') {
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
    const maxRange = Math.max(11000, wepSpec.maxRangeKm * 1000 * 1.15);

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
    const loftUp = (kind === 'AIM120' || mSpec.code === 'CM-400AKG') && dist > 10000 ? 22 : -7;
    const eject = new THREE.Vector3(0, loftUp, 0).applyQuaternion(player.quaternion);
    const initVel = player.velocity.clone().add(eject).addScaledVector(fwd, 64);

    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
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
      homeOnJam: isHoj,
      pitbull: kind !== 'AIM120' || dist < 9500 || isHoj,
      datalinkSupported: this.friendlyAwacsOnline || this.friendlyJtacOnline,
      maxSpeedMps: mSpec.maxSpeedMps,
      maxGLoad: mSpec.maxG,
      damage: mSpec.damage,
      age: 0,
      maxLifetime: Math.max(14, mSpec.maxRangeKm * 1.05),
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
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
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
    for (const side of [-1, 1]) {
      const pos = player.position
        .clone()
        .add(new THREE.Vector3(side * 1.1, -0.5, 4.2).applyQuaternion(player.quaternion));
      const eject = new THREE.Vector3(side * 24, -18, 15).applyQuaternion(player.quaternion);
      const vel = player.velocity.clone().add(eject);
      const mesh = new THREE.Mesh(this.flareGeo, this.flareMat);
      mesh.position.copy(pos);
      this.group.add(mesh);

      this.munitions.push({
        id: `flr_${this.nextEntitySeq++}`,
        kind: 'FLARE',
        ownerId: 'player',
        faction: 'player',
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

    for (const m of this.munitions) {
      if (m.alive && m.faction === 'hostile' && m.targetId === 'player') {
        const mDir = m.velocity.clone().normalize();
        const pDir = player.velocity.clone().normalize();
        const beamFactor = 1.0 - Math.abs(mDir.dot(pDir));
        const stealthBonus = this.playerSpec.stats.stealth > 88 ? 0.18 : 0;
        const ecmBonus = this.ewMode === 'ECM_JAM' ? 0.25 * this.playerSpec.ewPowerRating : 0;
        const chance = m.kind === 'AIM9X' ? 0.80 : 0.30 + beamFactor * 0.55 + stealthBonus + ecmBonus;
        if (Math.random() < chance) {
          m.targetId = null;
          this.pushRadio('EW / CM', '<< Threat defeated! Chaff/Flares + EW deception broke missile track! >>', 'info');
        }
      }
    }

    this.onFlareDeployed?.();
  }

  public getEffectiveAdsRangeM(sam: VectorEntity): number {
    const base = sam.adsBaseRangeM ?? 18500;
    if (sam.faction === 'friendly') return base;
    const iadsMult = this.hostileIadsLinked ? 1.0 : 0.54;
    // Active player ECM jamming or LPI stealth shrinks enemy SAM radar lock envelope!
    const stealthMult =
      this.ewMode === 'STBY' && this.playerSpec.stats.stealth >= 88
        ? 0.62
        : this.playerSpec.stats.stealth >= 88
          ? 0.78
          : 1.0;
    const ecmMult = this.ewMode === 'ECM_JAM' ? Math.max(0.42, 0.58 / this.playerSpec.ewPowerRating) : 1.0;
    return base * iadsMult * Math.min(stealthMult, ecmMult);
  }

  private updateVectors(
    dt: number,
    player: FlightState,
    sampleTerrain: (x: number, z: number) => number,
    waterLevelM: number
  ): void {
    for (const v of this.vectors) {
      if (!v.alive) continue;
      v.aiTimer += dt;
      v.fireCooldown -= dt;
      v.lockingPlayer = false;

      const dish = v.mesh?.getObjectByName('rotating_radar');
      if (dish) dish.rotation.y = v.aiTimer * 1.9;

      if (v.isGround) {
        if (v.speedMps > 0) {
          v.position.addScaledVector(v.velocity, dt);
          const gy = Math.max(waterLevelM + 2, sampleTerrain(v.position.x, v.position.z));
          v.position.y = gy + 2.5;
          if (v.mesh) v.mesh.position.copy(v.position);
        }

        if (v.faction === 'hostile') {
          const dist = v.position.distanceTo(player.position);
          const effRange = this.getEffectiveAdsRangeM(v);
          if (v.kind === 'sam' && dist < effRange && !v.terrainMaskedFromPlayer && player.altitudeAglM > 45) {
            v.lockingPlayer = true;
            if (v.fireCooldown <= 0) {
              v.fireCooldown = (this.hostileIadsLinked ? 11 : 17) + Math.random() * 5;
              this.launchSamAtPlayer(v);
            }
          } else if (v.kind === 'shorad' && dist < 4200 && !v.terrainMaskedFromPlayer) {
            v.lockingPlayer = true;
            if (v.fireCooldown <= 0) {
              v.fireCooldown = 1.65;
              this.fireShoradAaaBurst(v, player);
            }
          }
        } else if (v.faction === 'friendly' && v.kind === 'sam' && v.fireCooldown <= 0) {
          // Friendly Patriot PAC-3 battery engages intruding hostile aircraft within 18.5 km!
          const intruder = this.vectors.find(
            (h) =>
              h.alive &&
              h.faction === 'hostile' &&
              !h.isGround &&
              h.position.distanceTo(v.position) < (v.adsBaseRangeM ?? 18500)
          );
          if (intruder) {
            v.fireCooldown = 16;
            this.launchFriendlySupportMissile(v, intruder);
            this.pushRadio(v.callsign, `<< Allied Patriot PAC-3 engaging ${intruder.callsign}! >>`, 'info', 'ALLIED ADS');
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
        const bandit =
          this.getLockedTarget() ??
          this.vectors.find((h) => h.alive && h.faction === 'hostile' && !h.isGround && h.position.distanceTo(v.position) < 18000);
        if (bandit && !bandit.isGround) {
          v.aiPhase = 'intercept';
          desiredDir.copy(bandit.position).sub(v.position).normalize();
          const distB = v.position.distanceTo(bandit.position);
          if (distB < 13500 && distB > 1800 && v.fireCooldown <= 0) {
            v.fireCooldown = 18;
            this.launchFriendlySupportMissile(v, bandit);
          }
        } else {
          v.aiPhase = 'patrol';
          const wingPos = player.position.clone().add(new THREE.Vector3(650, 120, 480));
          desiredDir.copy(wingPos).sub(v.position).normalize();
        }
      } else if (v.faction === 'hostile' && v.kind === 'fighter') {
        const toPlayer = player.position.clone().sub(v.position);
        const dist = toPlayer.length();
        const detectRange =
          (this.ewMode === 'ECM_JAM' ? 12500 : this.playerSpec.stats.stealth >= 88 && this.ewMode === 'STBY' ? 13500 : 21000);

        const threatened = this.munitions.some(
          (m) =>
            (m.faction === 'player' || m.faction === 'friendly') &&
            m.alive &&
            m.targetId === v.id &&
            m.position.distanceTo(v.position) < 4400
        );

        if (threatened) {
          v.aiPhase = 'evade';
          const rightNotch = new THREE.Vector3()
            .crossVectors(toPlayer.normalize(), new THREE.Vector3(0, 1, 0))
            .normalize();
          desiredDir.copy(rightNotch).add(new THREE.Vector3(0, -0.18, 0)).normalize();
        } else if (dist < detectRange && (!v.terrainMaskedFromPlayer || this.hostileIadsLinked)) {
          v.aiPhase = 'intercept';
          const lockRange = this.ewMode === 'ECM_JAM' ? 8800 : 14500;
          v.lockingPlayer = dist < lockRange && !v.terrainMaskedFromPlayer;
          const leadPos = player.position
            .clone()
            .addScaledVector(player.velocity, Math.min(3.5, dist / 650));
          desiredDir.copy(leadPos).sub(v.position).normalize();

          const vFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
          const alignCos = vFwd.dot(toPlayer.clone().normalize());
          if (alignCos > 0.94 && dist > 1400 && dist < lockRange && !v.terrainMaskedFromPlayer && v.fireCooldown <= 0) {
            v.fireCooldown = 14 + Math.random() * 8;
            this.launchHostileMissile(v);
          }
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
      const turnRate = v.kind === 'fighter' ? (v.aiPhase === 'evade' ? 1.35 : 0.85) : 0.45;
      const newFwd = vFwd.lerp(desiredDir, Math.min(1, turnRate * dt)).normalize();

      const crossTurn = new THREE.Vector3().crossVectors(vFwd, desiredDir);
      const bankAngle = THREE.MathUtils.clamp(-crossTurn.y * 16, -1.15, 1.15);
      const lookMat = new THREE.Matrix4().lookAt(new THREE.Vector3(), newFwd, new THREE.Vector3(0, 1, 0));
      const targetQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bankAngle);
      targetQuat.multiply(rollQuat);

      v.quaternion.slerp(targetQuat, Math.min(1, 3.5 * dt));
      const actualFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion);
      const targetSpeed = v.aiPhase === 'evade' ? 278 : v.speedMps;
      v.velocity.copy(actualFwd).multiplyScalar(targetSpeed);
      v.position.addScaledVector(v.velocity, dt);

      if (v.position.y < groundAhead + 45) v.position.y = groundAhead + 45;
      if (v.mesh) {
        v.mesh.position.copy(v.position);
        v.mesh.quaternion.copy(v.quaternion);
      }
    }
  }

  private fireShoradAaaBurst(shorad: VectorEntity, player: FlightState): void {
    const dist = shorad.position.distanceTo(player.position);
    const tof = dist / 920;
    const lead = player.position.clone().addScaledVector(player.velocity, tof);
    for (let k = 0; k < 3; k++) {
      const dir = lead
        .clone()
        .sub(shorad.position)
        .normalize()
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04))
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

  private launchSamAtPlayer(sam: VectorEntity): void {
    const spawnPos = sam.position.clone().add(new THREE.Vector3(0, 14, 0));
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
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
      targetId: 'player',
      pitbull: true,
      datalinkSupported: this.hostileIadsLinked,
      maxSpeedMps: 1180,
      maxGLoad: 30,
      age: 0,
      maxLifetime: 22,
      motorBurnTime: 9.2,
      alive: true,
      mesh,
    });

    this.pushRadio(
      'AWACS SKY EYE',
      `<< SAM LAUNCH! ${sam.typeLabel} (${sam.callsign}) inbound — Activate ECM [E], dive behind ridge, or pop Chaff [X]! >>`,
      'alert'
    );
  }

  private launchHostileMissile(shooter: VectorEntity): void {
    const spawnPos = shooter.position.clone().add(new THREE.Vector3(0, -1.2, 0));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(shooter.quaternion);
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
    mesh.position.copy(spawnPos);
    mesh.quaternion.copy(shooter.quaternion);
    this.group.add(mesh);

    this.munitions.push({
      id: `hmsl_${this.nextEntitySeq++}`,
      kind: 'AIM9X',
      ownerId: shooter.id,
      faction: 'hostile',
      position: spawnPos,
      prevPosition: spawnPos.clone(),
      velocity: shooter.velocity.clone().addScaledVector(fwd, 64),
      quaternion: shooter.quaternion.clone(),
      targetId: 'player',
      pitbull: true,
      datalinkSupported: false,
      age: 0,
      maxLifetime: 11.5,
      motorBurnTime: 4.2,
      alive: true,
      mesh,
    });

    this.pushRadio('RWR ALERT', `<< Missile Launch! ${shooter.callsign} (${shooter.typeLabel}) — Evade & Flare [X]! >>`, 'alert');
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

      if (m.kind === 'BULLET' || m.kind === 'AAA') {
        m.velocity.y -= 9.81 * dt;
        m.position.addScaledVector(m.velocity, dt);
        if (m.mesh) m.mesh.position.copy(m.position);

        if (m.kind === 'AAA') {
          if (this.distanceSegmentToPoint(m.prevPosition, m.position, player.position) <= 14) {
            player.hp = Math.max(10, player.hp - 8);
            this.spawnExplosion(m.position, 8, player.position);
            this.destroyMunition(m);
            continue;
          }
        } else {
          for (const v of this.vectors) {
            if (!v.alive || v.faction === 'friendly') continue;
            const hitRadius = v.isGround ? 20 : v.kind === 'fighter' ? 16 : 12;
            if (this.distanceSegmentToPoint(m.prevPosition, m.position, v.position) <= hitRadius) {
              this.damageVector(v, this.playerSpec.gunDamage, player.position, this.playerSpec.gunLabel);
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
        if (emitSmoke) this.spawnSmokePuff(m.position, 1.4, 0.7);
      } else {
        const speed = m.velocity.length();
        const dir = m.velocity.clone().divideScalar(Math.max(1, speed));

        const maxSpeed =
          m.maxSpeedMps ??
          (m.kind === 'AGM88' ? 1220 : m.kind === 'AIM120' ? 1220 : m.kind === 'SAM' ? 1100 : m.kind === 'AGM65' ? 780 : 910);
        if (m.age < m.motorBurnTime) {
          const boost = m.kind === 'AIM9X' ? 310 : 275;
          m.velocity.copy(dir).multiplyScalar(Math.min(maxSpeed, speed + boost * dt));
          if (emitSmoke) this.spawnSmokePuff(m.position, m.kind === 'SAM' ? 2.6 : 1.6, 1.25);
        } else {
          m.velocity.multiplyScalar(Math.exp(-0.048 * dt));
        }

        let targetPos: THREE.Vector3 | null = null;
        let targetVel: THREE.Vector3 | null = null;

        if (m.targetId === 'player') {
          const los = this.hasLineOfSight(m.position, player.position, sampleTerrain, waterLevelM);
          if (m.kind === 'SAM' && !los) {
            m.targetId = null;
            this.pushRadio('EW SUITE', '<< SAM radar lock broken by terrain masking! >>', 'info');
          } else {
            // Active ECM Jamming injects DRFM range-gate / angular deception error on incoming radar SAMs!
            if (m.kind === 'SAM' && this.ewMode === 'ECM_JAM') {
              const wobble = 145 * this.playerSpec.ewPowerRating;
              targetPos = player.position
                .clone()
                .add(new THREE.Vector3(Math.sin(m.age * 7.3) * wobble, Math.cos(m.age * 5.9) * wobble * 0.6, 0));
            } else {
              targetPos = player.position;
            }
            targetVel = player.velocity;
          }
        } else if (m.targetId) {
          const targetEntity = this.vectors.find((v) => v.id === m.targetId && v.alive) ?? null;
          if (targetEntity) {
            targetPos = targetEntity.position;
            targetVel = targetEntity.velocity;
            if (m.kind === 'AIM120' && !m.pitbull && m.position.distanceTo(targetPos) < 10000) {
              m.pitbull = true;
              this.pushRadio('AWACS SKY EYE', `<< Pitbull! ${m.munitionCode ?? 'BVR'} active on ${targetEntity.callsign}! >>`, 'info');
            }
          }
        } else if (m.faction === 'player' && m.age > 0.35) {
          for (const v of this.vectors) {
            if (!v.alive || v.faction !== 'hostile') continue;
            if (m.kind === 'AGM88' && !v.radarEmitting && !v.ewJammingActive) continue;
            if (m.kind === 'AGM65' && !v.isGround) continue;
            if (m.kind === 'AIM120' && v.isGround) continue;
            const toV = v.position.clone().sub(m.position);
            const d = toV.length();
            if (d < 15000 && toV.divideScalar(d).dot(dir) > 0.74) {
              m.targetId = v.id;
              m.pitbull = true;
              targetPos = v.position;
              targetVel = v.velocity;
              break;
            }
          }
        }

        if (targetPos && targetVel && m.age > 0.16) {
          const rVec = targetPos.clone().sub(m.position);
          const rSq = Math.max(1, rVec.lengthSq());
          const vRel = targetVel.clone().sub(m.velocity);
          const omega = new THREE.Vector3().crossVectors(rVec, vRel).divideScalar(rSq);
          const navConstant = m.kind === 'AIM9X' ? 4.9 : 4.4;
          const accelCmd = new THREE.Vector3().crossVectors(omega, m.velocity).multiplyScalar(navConstant);
          const gCap = m.maxGLoad ?? (m.kind === 'AIM9X' ? 52 : m.kind === 'SAM' ? 28 : 40);
          const maxG = gCap * 9.81;
          if (accelCmd.length() > maxG) accelCmd.setLength(maxG);
          m.velocity.addScaledVector(accelCmd, dt);
        }

        m.position.addScaledVector(m.velocity, dt);

        const lookDir = m.velocity.clone().normalize();
        const lookMat = new THREE.Matrix4().lookAt(new THREE.Vector3(), lookDir, new THREE.Vector3(0, 1, 0));
        m.quaternion.setFromRotationMatrix(lookMat);
        if (m.mesh) {
          m.mesh.position.copy(m.position);
          m.mesh.quaternion.copy(m.quaternion);
        }

        const proxRadius = 27;
        if (m.targetId === 'player') {
          if (this.distanceSegmentToPoint(m.prevPosition, m.position, player.position) <= proxRadius) {
            player.hp = Math.max(15, player.hp - 26);
            this.spawnExplosion(m.position, 26, player.position);
            this.pushRadio('FCS ALERT', '<< Missile proximity detonation! Check airframe systems! >>', 'alert');
            this.destroyMunition(m);
            continue;
          }
        } else {
          for (const v of this.vectors) {
            if (!v.alive || (m.faction === 'player' && v.faction !== 'hostile') || (m.faction === 'friendly' && v.faction !== 'hostile'))
              continue;
            if (this.distanceSegmentToPoint(m.prevPosition, m.position, v.position) <= proxRadius) {
              this.damageVector(v, m.damage ?? 185, player.position, m.munitionCode ?? m.kind);
              this.destroyMunition(m);
              break;
            }
          }
        }
      }

      if (m.alive) {
        const gy = Math.max(waterLevelM, sampleTerrain(m.position.x, m.position.z));
        if (m.position.y <= gy) {
          if (m.kind !== 'BULLET' && m.kind !== 'AAA' && m.kind !== 'FLARE') {
            this.spawnExplosion(m.position, 18, player.position);
          }
          this.destroyMunition(m);
        }
      }
    }

    this.munitions = this.munitions.filter((m) => m.alive);
  }

  private damageVector(
    target: VectorEntity,
    dmg: number,
    playerPos: THREE.Vector3,
    weaponLabel: string
  ): void {
    target.hp -= dmg;
    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      this.kills++;
      const pts =
        target.kind === 'ew_jammer'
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
      this.score += pts;

      if (target.mesh) this.group.remove(target.mesh);
      if (this.lockedTargetId === target.id) {
        this.lockedTargetId = null;
        this.radarLockProgress = 0;
      }
      this.spawnExplosion(target.position, target.isGround ? 48 : 35, playerPos);

      if (target.kind === 'ew_jammer') {
        this.pushRadio(
          'AWACS ELINT',
          `<< SHACK! Hostile ${target.typeLabel} jammer destroyed (+${pts} PTS)! Clean Link-16 radar spectrum restored! >>`,
          'kill'
        );
      } else if (target.ncwNodeRole === 'iads_c2') {
        this.pushRadio(
          'AWACS SKY EYE',
          `<< Enemy ${target.typeLabel} severed (+${pts} PTS)! Hostile S-400/HQ-9 SAM network degraded to autonomous range! >>`,
          'kill'
        );
      } else if (target.isGround) {
        this.pushRadio(
          'JTAC REAPER 4-1',
          `<< Direct hit! ${target.typeLabel} (${target.callsign}) neutralized via ${weaponLabel} (+${pts} PTS)! >>`,
          'kill'
        );
      } else {
        this.pushRadio(
          'AWACS SKY EYE',
          `<< Splash one ${target.typeLabel} (${target.callsign}) via ${weaponLabel}! [+${pts} PTS] >>`,
          'kill'
        );
      }

      if (this.awacsAssignedTargetId === target.id) {
        this.assignAwacsPriorityTarget(playerPos, false);
      }
    } else {
      this.spawnExplosion(target.position, 10, playerPos);
    }
  }

  private spawnExplosion(pos: THREE.Vector3, maxRadius: number, playerPos: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 0.65, 0.16),
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat);
    mesh.position.copy(pos);
    mesh.userData.maxRadius = maxRadius;
    this.group.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.78 });
    this.onExplosion?.(pos.distanceTo(playerPos));
  }

  private spawnSmokePuff(pos: THREE.Vector3, scale: number, maxAge: number): void {
    if (this.smokePuffs.length > 240) {
      const oldest = this.smokePuffs.shift()!;
      this.group.remove(oldest.mesh);
    }
    const mesh = new THREE.Mesh(this.smokeGeo, this.smokeMat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    mesh.userData.baseScale = scale;
    this.group.add(mesh);
    this.smokePuffs.push({ mesh, age: 0, maxAge });
  }

  private updateFx(dt: number): void {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.age += dt;
      const t = e.age / e.maxAge;
      if (t >= 1) {
        this.group.remove(e.mesh);
        (e.mesh.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
        continue;
      }
      const r = (e.mesh.userData.maxRadius as number) * Math.pow(t, 0.45);
      e.mesh.scale.setScalar(r);
      const mat = e.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - t) * 0.92;
      mat.color.setRGB(1.35 * (1 - t * 0.3), 0.72 - t * 0.55, 0.22 * (1 - t));
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.age += dt;
      const t = s.age / s.maxAge;
      if (t >= 1) {
        this.group.remove(s.mesh);
        this.smokePuffs.splice(i, 1);
        continue;
      }
      const base = s.mesh.userData.baseScale as number;
      s.mesh.scale.setScalar(base * (1 + t * 3.4));
    }
  }

  private destroyMunition(m: MunitionEntity): void {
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
