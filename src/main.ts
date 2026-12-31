import * as THREE from 'three';
import { atMonument } from './data/monuments';
import { GlowPass } from './shaders/GlowPass';
import { DIFFICULTIES, DifficultyId } from './combat/Difficulty';
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import { DitheringEffect, LensFlareEffect } from '@takram/three-geospatial-effects';

import { F22Model } from './aircraft/F22Model';
import { JetSoundEngine } from './audio/JetSoundEngine';
import { StrikeCamera } from './camera/StrikeCamera';
import { SHOW_MODES, ShowMode, StrikeShow } from './camera/StrikeShow';
import { throughSpace, toOrbit } from './combat/FlightProfile';
import type { Round } from './combat/StrikeCommand';
import { SpaceView } from './world/SpaceView';
import { FlightCameraRig } from './camera/FlightCameraRig';
import { MISSION_SCENARIOS, TacticalDirector } from './combat/TacticalDirector';
import { InputController } from './controls/InputController';
import { F22FlightModel } from './physics/F22FlightModel';
import { CANOPY_POST_FRAGMENT_SHADER, GRADE_FRAGMENT_SHADER, SANITIZE_FRAGMENT_SHADER } from './shaders/SimShaders';
import { DistantDetail } from './world/DistantDetail';
import { AircraftId, BlocId, CameraMode, CustomLoadoutSelection, MouseControlMode, QualityTier, SeasonId, TheaterId, TimeId, WeatherId, StartId, WarDomain } from './types/sim';
import { BaseOps } from './combat/BaseOps';
import { BLOCS, equipFor, isWarSide, rivalOf } from './combat/Blocs';
import { AutoReload } from './combat/Reload';
import { fitOf, radarOf } from './data/radars';
import { pickArms } from './data/nationalArms';
import { LiveryTracker } from './aircraft/Livery';
import { flownBy, NationId } from './aircraft/Nations';
import { CyberOps } from './combat/CyberOps';
import { DOMAIN_INFO, FINALE_ID, IndoPakWar, openBattle } from './combat/IndoPakWar';
import { CyberPanel } from './ui/CyberPanel';
import { WarRoom } from './ui/WarRoom';
import { isWarTheater } from './world/BattleLayout';
import { daylight, sunward } from './world/Conditions';
import { TheatreMap } from './ui/TheatreMap';
import { HudRenderer } from './ui/HudRenderer';
import { bindNuclearChoice, bindShowChoice } from './ui/Briefing';
import { PictureQuality } from './PictureQuality';
import { TacticalMapModal } from './ui/TacticalMapModal';
import { hurryModels, modelsReady, setModelRenderer } from './world/ModelPipeline';
import { TheaterWorld, THEATERS } from './world/TheaterWorld';

class CanopyPostEffect extends Effect {
  constructor() {
    super('CanopyPostEffect', CANOPY_POST_FRAGMENT_SHADER, {
      uniforms: new Map<string, THREE.Uniform<number | THREE.Vector2>>([
        ['uRain', new THREE.Uniform(0)],
        ['uSnowfall', new THREE.Uniform(0)],
        ['uDay', new THREE.Uniform(1)],
        ['uGlare', new THREE.Uniform(0)],
        ['uNightVision', new THREE.Uniform(0)],
        ['uHeading', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
        ['uAspect', new THREE.Uniform(1.6)],
        ['uTime', new THREE.Uniform(0)],
        ['uCockpitMode', new THREE.Uniform(0)],
        ['uSunGlare', new THREE.Uniform(0)],
        ['uCloudWetness', new THREE.Uniform(0)],
        ['uGLoad', new THREE.Uniform(1)],
        ['uSpeedMach', new THREE.Uniform(0.7)],
      ]),
    });
  }
}

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', GRADE_FRAGMENT_SHADER);
  }
}

class SanitizeEffect extends Effect {
  constructor() {
    // SRC replaces the input outright. The default blend mixes with it, and NaN * 0 is still NaN,
    // which bloom then smears over the whole screen.
    super('SanitizeEffect', SANITIZE_FRAGMENT_SHADER, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
    });
  }
}

/** The screen over everything while the player can only wait. Without words it goes away. */
function showLoading(what: string | null, share = 1): void {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.toggle('done', what === null);
  if (what !== null) document.getElementById('loading-what')!.textContent = what;
  document.getElementById('loading-share')!.style.width = `${share * 100}%`;
}

/** Time between pictures while the briefing is open. */
const BRIEFING_FRAME_MS = 60;
/** The same while models are being unpacked, which needs the graphics card too. */
const LOADING_FRAME_MS = 300;
/** The flight may begin after this long. What is still missing then appears on the way. */
const LOAD_LIMIT_MS = 5000;
/** So many pictures in a row have to fail before the player is told. */
const FAILED_FRAMES_TO_WARN = 60;

function showError(text: string): void {
  const banner = document.createElement('pre');
  banner.setAttribute('role', 'alert');
  banner.style.cssText =
    'position:fixed;top:60px;left:20px;right:20px;z-index:9999;background:rgba(40,6,10,0.95);color:#ff8090;border:1px solid #ff3b52;padding:14px;font:12px monospace;white-space:pre-wrap;';
  banner.textContent = text;
  document.body.appendChild(banner);
}

/** The picture quality that was smooth last time. A new player starts in the middle. */
function savedPictureLevel(): number {
  const kept = browserStore()?.getItem('parvaaz.picture');
  return kept === null || kept === undefined ? 2 : Number(kept);
}

/** Private browsing may refuse to keep anything. */
function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

class AlpineRaptorEngine {
  private readonly simCanvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;

  private readonly composer: EffectComposer;
  private readonly distantDetail = new DistantDetail();
  private readonly bloomPass: EffectPass;
  private readonly smaaPass: EffectPass;
  private readonly lensPass: EffectPass;
  private readonly canopyEffect: CanopyPostEffect;

  private readonly world: TheaterWorld;
  private readonly flight: F22FlightModel;
  private readonly aircraftMesh: F22Model;
  private readonly cameraRig: FlightCameraRig;
  private readonly strikeCam: StrikeCamera;
  private readonly show = new StrikeShow();
  /** The pilot has seen enough of a lost mission. */
  private skipEnding = false;
  private readonly spaceView = new SpaceView();
  private readonly inputs: InputController;
  private readonly sound: JetSoundEngine;
  private readonly combat: TacticalDirector;
  private readonly hud: HudRenderer;
  private readonly tacticalModal: TacticalMapModal;
  private readonly war: IndoPakWar;
  private readonly warRoom: WarRoom;
  /** The formation that was committed when the war room was opened. */
  private sentAlong?: string;
  private readonly cyber: CyberOps;
  private readonly cyberPanel = new CyberPanel();

  private activeAircraftId: AircraftId = 'f22';
  /** The country the player flies for: the last one picked that has the jet, otherwise the usual one. */
  private nation: NationId = 'usa';
  private pickedNation: NationId | null = null;
  private readonly liveries = new LiveryTracker();
  private nightVision = false;
  /** Sharpest picture that the chosen quality allows, in pixels of the screen for each pixel of the page. */
  private maxDpr = 1.45;
  private sharpness = 1;
  private readonly picture = new PictureQuality(savedPictureLevel(), (level, index) => {
    this.sharpness = level.sharpness;
    this.world.applyCloudLevel(level);
    this.onResize();
    try {
      localStorage.setItem('parvaaz.picture', String(index));
    } catch {
      // Private browsing.
    }
  });
  private lastFrameMs = performance.now();
  private elapsedSec = 0;
  /** Invalidates a pending respawn when a new sortie starts first. */
  /** Fast-forward: how many steps of the world each frame takes. */
  private warp = 1;
  private sortieSeq = 0;
  /** The first mission stands, and pictures are being drawn. */
  private running = false;
  /** The mission is set up and its models are here. The film tool waits for this. */
  private ready = false;
  /** The pilot has taken over, so new weapons and jets follow the same rules as rearming. */
  private underway = false;
  private failedFrames = 0;
  private readonly seenErrors = new Set<string>();

  private readonly baseOps: BaseOps;
  private startAt: StartId = 'air';
  private readonly autoReload = new AutoReload();

  constructor() {
    this.simCanvas = document.getElementById('sim-canvas') as HTMLCanvasElement;
    const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement;

    const dpr = this.pixelRatio();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.simCanvas,
      powerPreference: 'high-performance',
      depth: false,
      stencil: false,
      antialias: false,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 10;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // A link that fails still shows up on the dev server. Asking after each one makes the game wait for it.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    setModelRenderer(this.renderer, (root) => this.buildMaterials(root));
    this.scene = new THREE.Scene();
    this.cameraRig = new FlightCameraRig(window.innerWidth / window.innerHeight);

    this.world = new TheaterWorld(this.scene, this.cameraRig.camera, this.renderer);
    const height = (x: number, z: number): number => Math.max(this.world.currentTheater.waterLevelM, this.world.sampleHeight(x, z));
    this.cameraRig.groundAt = height;
    this.strikeCam = new StrikeCamera(height);
    this.scene.add(this.spaceView.group);
    this.flight = new F22FlightModel();
    this.aircraftMesh = new F22Model();
    this.scene.add(this.aircraftMesh.root, this.aircraftMesh.vortexSceneGroup);

    this.inputs = new InputController(this.simCanvas);
    this.sound = new JetSoundEngine();
    this.combat = new TacticalDirector(this.scene);
    this.combat.terrain = this.world.terrainUniforms;
    this.baseOps = new BaseOps(this.flight, this.combat);
    const map = new TheatreMap();
    this.hud = new HudRenderer(hudCanvas, map);
    this.tacticalModal = new TacticalMapModal(map);
    this.cyber = new CyberOps(this.combat);
    this.war = new IndoPakWar(browserStore());
    this.warRoom = new WarRoom(this.war);

    // Merged 3-Pass High-FPS HDR Pipeline
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    this.composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
    this.composer.addPass(
      new EffectPass(
        this.cameraRig.camera,
        this.world.cloudsEffect,
        this.world.aerialPerspective,
        new SanitizeEffect()
      )
    );

    this.composer.addPass(
      new GlowPass(
        [this.combat.group, this.aircraftMesh.root, this.aircraftMesh.vortexSceneGroup, this.world.bolt],
        this.cameraRig.camera,
        () => this.world.cloudBuffers()
      )
    );

    this.canopyEffect = new CanopyPostEffect();
    const bloom = new BloomEffect({
      intensity: 0.48,
      luminanceThreshold: 0.96,
      mipmapBlur: true,
    });
    this.bloomPass = new EffectPass(this.cameraRig.camera, bloom);
    this.composer.addPass(this.bloomPass);

    this.lensPass = new EffectPass(
      this.cameraRig.camera,
      new LensFlareEffect(),
      this.canopyEffect,
      new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
      new GradeEffect(),
      new DitheringEffect()
    );
    this.composer.addPass(this.lensPass);

    this.smaaPass = new EffectPass(
      this.cameraRig.camera,
      new SMAAEffect({ preset: SMAAPreset.HIGH })
    );
    this.composer.addPass(this.smaaPass);
    this.picture.go(this.picture.level, performance.now());

    this.wireCallbacksAndUi();
    // The tactical C2 server is a local developer tool: never probe the visitor's own machine in production.
    if (import.meta.env.DEV) this.connectOptionalNodeC2Backend();
    let level: string | null = null;
    try {
      level = localStorage.getItem('parvaaz.difficulty');
    } catch {
      // Private browsing.
    }
    if (level && level in DIFFICULTIES) this.setDifficulty(level as DifficultyId);
    this.tacticalModal.showDifficulty(this.combat.difficulty.id);
    try {
      if (localStorage.getItem('parvaaz.start') === 'base') this.startAt = 'base';
      this.pickedNation = localStorage.getItem('parvaaz.nation') as NationId | null;
    } catch {
      // Private browsing.
    }
    const [side, enemy] = this.savedSides();
    this.chooseSides(side, enemy);
    this.pickMission(isWarSide(side) ? this.war.next(side) : 'alpine_cap');

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyG' && !e.repeat && !this.tacticalModal.isOpen()) {
        const s = this.flight.state;
        if (s.onGround) return;
        if (!s.gearDown && s.speedTas > 165) {
          this.sound.playAvionicsBeep(300, 0.12);
          this.combat.pushRadio('HYDRAULICS', '<< Too fast for the wheels. Slow down below 320 knots first. >>', 'warn');
          return;
        }
        const down = (s.gearDown = !s.gearDown);
        this.sound.playAvionicsBeep(down ? 440 : 580, 0.1);
        this.combat.pushRadio(
          'HYDRAULICS',
          down ? '<< Landing gear extended. >>' : '<< Gear retracted and locked. >>',
          'info'
        );
      }
    });
  }

  private selectPlayableAircraft(id: AircraftId): void {
    this.activeAircraftId = id;
    this.paintJet();
    this.flight.applyAircraftSpec(id);
    this.applyLoadout();
    this.sound.setGunFrequency(this.aircraftMesh.currentSpec.gunFreqHz);
    this.listHangar();
  }

  /** Puts the jet in the colours of its country. Weapons, fuel and damage stay as they are. */
  private paintJet(): void {
    const flyers = flownBy(this.combat.side, this.activeAircraftId);
    this.nation = flyers.find((n) => n === this.pickedNation) ?? flyers[0];
    this.liveries.reset();
    this.tacticalModal.showNations(flyers, this.nation);
    this.combat.playerSpec = this.aircraftMesh.setAircraft(this.activeAircraftId, this.nation);
    this.combat.radar.fit(fitOf(radarOf(this.activeAircraftId, this.nation)));
    this.hud.user = this.nation;
    this.combat.customLoadout = pickArms(this.combat.playerSpec, this.combat.customLoadout);
  }

  /** Before launch the crew hangs up anything. After that, new weapons or a new jet count as rearming, with its rules. */
  private crewMayChange(): boolean {
    if (!this.underway) return true;
    const ok = this.combat.requestRearm(this.flight.state);
    const why = this.combat.playerDown ? 'Wait for your spare jet.' : this.combat.commsFeed[0]?.text.replace(/<<|>>/g, '').trim() ?? '';
    this.tacticalModal.showLoadoutNote(ok ? '' : `No change: ${why}`);
    if (!ok) this.listHangar();
    return ok;
  }

  private listHangar(): void {
    this.tacticalModal.buildHangarUi(
      this.activeAircraftId,
      this.world.currentTheater.id,
      this.combat.activeScenario.id,
      this.combat.customLoadout
    );
  }

  /** The jet flies under the name that it has in the country of the player, on the displays and for the wingman. */
  private applyLoadout(selection?: Partial<CustomLoadoutSelection>): void {
    this.combat.applyAircraftLoadout(this.activeAircraftId, selection);
    this.combat.playerSpec = this.aircraftMesh.currentSpec;
    this.combat.customLoadout = pickArms(this.combat.playerSpec, selection);
  }

  private savedSides(): [BlocId, BlocId] {
    try {
      const [a, b] = (localStorage.getItem('parvaaz.sides') ?? '').split(',');
      if (a in BLOCS && b in BLOCS) return [a as BlocId, b as BlocId];
    } catch {
      // Private browsing.
    }
    return ['nato', 'russia'];
  }

  private chooseSides(side: BlocId, enemy: BlocId): void {
    this.combat.side = side;
    this.combat.enemy = enemy === side ? rivalOf(side) : enemy;
    this.world.side = side;
    this.world.enemy = this.combat.enemy;
    this.tacticalModal.showSides(side, this.combat.enemy);
    this.warp = 1;
    const { roster } = BLOCS[side];
    this.selectPlayableAircraft(roster.includes(this.activeAircraftId) ? this.activeAircraftId : roster[0]);
    try {
      localStorage.setItem('parvaaz.sides', `${side},${this.combat.enemy}`);
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  }

  private setConditions(time: TimeId, weather: WeatherId, season: SeasonId = this.world.season): void {
    this.world.setConditions(time, weather, season);
    const w = this.world.weatherProfile;
    const dark = this.world.isNight || weather === 'fog' ? 1.4 : 1;
    this.combat.conditions = { heatRange: w.heatRange, opticalRange: w.opticalRange, gunScatter: dark };
    this.flight.gustMps = w.gustMps;
    this.tacticalModal.showConditions(time, weather, season, this.world.currentTheater.id);
  }

  private setDifficulty(id: DifficultyId): void {
    this.combat.setDifficulty(id);
    this.flight.rules = this.combat.difficulty;
    try {
      localStorage.setItem('parvaaz.difficulty', id);
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  }

  private applyGraphicsQuality(tier: QualityTier): void {
    this.world.applyQualityTier(tier);
    this.maxDpr = tier === 'fast' ? 1.0 : tier === 'balanced' ? 1.45 : 2.0;
    this.bloomPass.enabled = tier !== 'fast';
    this.smaaPass.enabled = tier !== 'fast';
    // The last pass that runs is the one that draws on the page.
    this.lensPass.renderToScreen = !this.smaaPass.enabled;
    this.picture.go(0, performance.now());
  }

  private connectOptionalNodeC2Backend(): void {
    try {
      fetch('http://127.0.0.1:8787/api/status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          const es = new EventSource('http://127.0.0.1:8787/api/stream');
          es.addEventListener('inject_vector', (ev) => {
            try {
              const v = JSON.parse((ev as MessageEvent).data);
              const rad = THREE.MathUtils.degToRad(v.bearingDeg || 0);
              const pos = new THREE.Vector3(
                this.flight.state.position.x + Math.sin(rad) * (v.rangeM || 8000),
                v.altitudeM || 2400,
                this.flight.state.position.z - Math.cos(rad) * (v.rangeM || 8000)
              );
              this.combat.spawnVector({
                callsign: v.callsign,
                typeLabel: v.typeLabel,
                faction: v.faction,
                kind: v.kind,
                position: pos,
                headingDeg: ((v.bearingDeg || 0) + 180) % 360,
                speedMps: 245,
              });
              this.combat.pushRadio('AWACS SKY EYE', `<< New C2 datalink contact: ${v.callsign}! >>`, 'alert');
            } catch {
              // ignore malformed event
            }
          });
        })
        .catch(() => {});
    } catch {
      // Standalone mode
    }
  }

  /** Goes over to the India v Pakistan war, or back to the world war. */
  private chooseWar(indoPak: boolean): void {
    if (isWarSide(this.combat.side) === indoPak) return;
    this.chooseSides(indoPak ? 'india' : 'nato', indoPak ? 'pakistan' : 'russia');
    if (indoPak) this.pickMission(this.war.next('india'));
    else this.pickMission('alpine_cap');
  }

  private pickMission(id: string): void {
    if (isWarSide(this.combat.side)) this.war.deployAll(this.combat.side);
    const m = MISSION_SCENARIOS.find((s) => s.id === id);
    const here = this.world.currentTheater.id;
    const fits = isWarTheater(here) === isWarSide(this.combat.side);
    const place = m?.theater ?? (fits ? here : isWarSide(this.combat.side) ? 'sialkot' : 'alpine');
    this.setConditions(m?.time ?? 'day', m?.weather ?? 'fair', m?.season ?? this.world.season);
    this.loadTheaterAndSortie(place, id);
  }

  private openWarRoom(): void {
    if (!isWarSide(this.combat.side)) return;
    this.sentAlong = this.war.committed(this.combat.side)?.id;
    this.warRoom.show(this.combat.side);
  }

  private loadTheaterAndSortie(theaterId: TheaterId, scenarioId: string): void {
    this.sortieSeq++;
    this.ready = false;
    this.underway = false;
    this.tacticalModal.showLoadoutNote('');
    const country = isWarSide(this.combat.side) ? this.combat.side : null;
    if (country) this.war.deployAll(country);
    const scenario = MISSION_SCENARIOS.find((m) => m.id === scenarioId);
    if (scenario?.theater) theaterId = scenario.theater;
    // Everything stands on the ground, so without it there is nothing to set up yet.
    if (!this.world.hasGround(theaterId)) {
      const mine = this.sortieSeq;
      showLoading(`Loading ${THEATERS[theaterId].name.split('//').pop()!.trim()}`, 0.35);
      // Opening the sound takes a second on some computers. Nothing else can happen now anyway.
      setTimeout(() => this.sound.prepare(), 50);
      void this.world.prepareTheater(theaterId).then(() => {
        if (mine !== this.sortieSeq) return;
        showLoading('Setting up the mission', 0.8);
        // Lets the page draw that before the work begins.
        setTimeout(() => {
          if (mine === this.sortieSeq) this.setUpSortie(theaterId, scenarioId);
        }, 30);
      });
      return;
    }
    this.setUpSortie(theaterId, scenarioId);
  }

  /** For the film tool: resolves when the models asked for so far have arrived. */
  protected modelsArrived(): Promise<void> {
    return modelsReady(20000, () => {});
  }

  private setUpSortie(theaterId: TheaterId, scenarioId: string): void {
    const country = isWarSide(this.combat.side) ? this.combat.side : null;
    const scenario = MISSION_SCENARIOS.find((m) => m.id === scenarioId);
    const cfg = this.world.applyTheater(theaterId);
    this.tacticalModal.showConditions(this.world.time, this.world.weather, this.world.season, theaterId);
    if (this.strikeCam.round) this.leaveStrike();
    this.show.reset();
    const { pos: spawnPos, headingDeg } = this.airStart();

    const forces = [scenario?.forces, ...(scenario?.goal?.stages ?? []).map((s) => s.forces)];
    this.world.showHomeSubmarines(!forces.some((f) => (f?.attackSubs ?? 0) > 0) && !scenario?.goal?.targets.includes('submarine'));
    this.flight.resetSortie(spawnPos, headingDeg, cfg.spawnSpeedMps);
    this.inputs.syncAimToHeading(headingDeg, 2);

    equipFor(theaterId);
    this.combat.startScenario(
      scenarioId,
      this.flight.state.position,
      headingDeg,
      this.world.sampleHeight,
      cfg.waterLevelM,
      this.world.layout
    );
    this.combat.war.keepToOwnSide(this.world.sampleHeight, cfg.waterLevelM);
    if (country) openBattle(this.combat, this.war, country);
    this.cyber.reset(country ? this.war.cyberBonus(country) : 0);
    this.parkIfWanted();
    this.warp = 1;
    this.hud.theatre = { id: theaterId, layout: this.world.layout };
    this.tacticalModal.brief(this.combat, this.world.layout);

    this.tacticalModal.buildHangarUi(
      this.activeAircraftId,
      theaterId,
      scenarioId,
      this.combat.customLoadout
    );
    void this.getReady(this.sortieSeq);
  }

  /** Materials are built for the kind of picture they are drawn into, so that one has to be set meanwhile. */
  private buildMaterials(root: THREE.Object3D): Promise<unknown> {
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    const built = this.renderer.compileAsync(root, this.cameraRig.camera, this.scene);
    this.renderer.setRenderTarget(before);
    return built;
  }

  /** Waits for the models of the mission and prepares their materials, so that the flight does not begin with a standstill. */
  private async getReady(seq: number): Promise<void> {
    const button = document.getElementById('btn-resume') as HTMLButtonElement | null;
    const text = document.getElementById('launch-text');
    if (button) button.disabled = true;
    this.ready = false;
    showLoading(null);
    if (!this.running) {
      this.running = true;
      requestAnimationFrame((t) => this.tick(t));
    }
    const say = (t: string): void => {
      if (text && seq === this.sortieSeq) text.textContent = t;
    };
    await modelsReady(LOAD_LIMIT_MS, (share) => say(`LOADING ${Math.round(share * 90)}%`));
    if (seq !== this.sortieSeq) return;
    try {
      say('LOADING 95%');
      await Promise.race([this.buildMaterials(this.scene), new Promise((r) => setTimeout(r, 8000))]);
    } catch (err) {
      console.warn('Materials are prepared in flight instead.', err);
    }
    this.ready = true;
    say('<< LAUNCH SORTIE >>');
    if (button && seq === this.sortieSeq) button.disabled = false;
  }

  /** In the air over the home base or the carrier, facing the enemy. */
  private airStart(): { pos: THREE.Vector3; headingDeg: number } {
    const cfg = this.world.currentTheater;
    const { home, axisDeg } = this.world.layout;
    const ground = Math.max(cfg.waterLevelM, this.world.sampleHeight(home.x, home.z));
    return { pos: new THREE.Vector3(home.x, Math.max(cfg.spawnPos[1], ground + 680), home.z), headingDeg: axisDeg };
  }

  /** Moves the jet from its place in the air to the runway or the carrier's deck, if the sortie begins there. */
  private parkIfWanted(): void {
    const forced = this.combat.activeScenario.start === 'base';
    // A bomber is too big for the carrier and uses the island's runway instead.
    const home = this.world.runways.find((r) => this.baseOps.fits(r));
    this.flight.ground.runways = this.world.runways;
    this.baseOps.reset(true);
    if (home && (forced || this.startAt === 'base') && this.baseOps.park(home)) this.inputs.syncAimToHeading(home.spec.launch.headingDeg, 4);
    this.aircraftMesh.setGear(this.flight.state.gearDown);
    this.aircraftMesh.clearTrails();
    this.tacticalModal.showStart(forced ? 'base' : this.startAt, home?.spec.kind === 'carrier', forced);
  }

  private respawnPlayer(): void {
    const { pos, headingDeg } = this.airStart();
    this.flight.resetSortie(pos, headingDeg, this.world.currentTheater.spawnSpeedMps);
    this.flight.state.hp = this.flight.state.maxHp;
    this.inputs.syncAimToHeading(headingDeg, 2);
    this.parkIfWanted();
    this.combat.rearmPlayer();
    this.combat.playerDown = false;
    this.combat.lossCause = '';
  }

  private wireCallbacksAndUi(): void {
    this.combat.onMissileLaunched = () => this.sound.triggerMissileLaunch();
    this.combat.onFlareDeployed = () => this.sound.triggerFlarePop();
    this.combat.strikes.builtUp = (x, z) => this.world.towns.hasHouse(x, z, 110) || atMonument(this.world.layout.theater, x, z, 150);
    this.combat.strikes.onNuclear = (at, reachM) => this.world.towns.flatten(at, reachM);
    this.combat.onExplosion = (distM) => this.sound.triggerExplosion(distM);

    this.flight.ground.onCatapult = () => this.sound.triggerMissileLaunch();

    this.inputs.onUserGestureAudio = () => this.sound.ensureStarted();

    this.inputs.onToggleStrikeCam = () => this.watchStrike();
    this.inputs.onToggleCamera = () => {
      if (this.strikeCam.round) return this.leaveStrike(true);
      const mode = this.cameraRig.cycleMode();
      const sel = document.getElementById('select-camera-mode') as HTMLSelectElement | null;
      if (sel) sel.value = mode;
    };

    this.inputs.onToggleMissileCam = () => {
      this.cameraRig.toggleMissileCam();
    };

    this.inputs.onToggleRadarZoom = () => {
      this.hud.cycleRadarZoom();
      this.sound.playAvionicsBeep(680, 0.04, 0.03);
    };

    this.inputs.onToggleBattlespaceMap = () => {
      const open = this.combat.toggleFullBattlespaceMap();
      this.inputs.isMapOpen = open;
      if (open) {
        this.inputs.releaseFlightLock();
        document.getElementById('flight-hint')?.classList.add('hidden');
      } else {
        this.inputs.syncAimToHeading(this.flight.state.headingDeg, this.flight.state.pitchDeg);
        if (this.inputs.mouseMode !== 'off') this.inputs.requestFlightLock();
      }
      this.sound.playAvionicsBeep(open ? 780 : 540, 0.06, 0.035);
    };

    this.inputs.onToggleNightVision = () => {
      this.nightVision = !this.nightVision;
      this.sound.playAvionicsBeep(this.nightVision ? 820 : 500, 0.05, 0.03);
    };
    this.combat.onMissionWon = () => {
      this.sound.playAvionicsBeep(880, 0.4, 0.05);
      const { side, activeScenario } = this.combat;
      if (!isWarSide(side) || !activeScenario.war) return;
      const before = this.war.frontsHeld(side);
      this.war.record(side, activeScenario.id, true);
      if (this.war.frontsHeld(side) > before) this.combat.pushRadio('COMMAND', `<< The ${DOMAIN_INFO[activeScenario.domain as WarDomain].name.toLowerCase()} front is ours. Open the war room in the hangar [M] to see what it brings. >>`, 'kill');
      else if (activeScenario.id === FINALE_ID) this.combat.pushRadio('COMMAND', '<< Cease fire, cease fire. Both sides have agreed to talk. Come home. >>', 'kill');
    };
    this.cyber.onBeep = (good) => this.sound.playAvionicsBeep(good ? 760 : 320, 0.1, 0.045);
    this.inputs.onCyberChoose = () => this.cyber.cycle();
    this.inputs.onCyberAct = () => void this.cyber.act();
    this.world.onLightning = (d) => setTimeout(() => this.sound.triggerExplosion(d), Math.min(6000, d / 0.34));

    this.inputs.onCycleEwMode = () => {
      const mode = this.combat.cycleEwMode();
      this.sound.playAvionicsBeep(mode === 'ECM_JAM' ? 860 : mode === 'ECCM_BURN' ? 720 : 480, 0.08, 0.045);
      const btn = document.getElementById('btn-ew-mode');
      if (btn) btn.textContent = `[J] EW: ${mode}`;
    };

    this.inputs.onCycleRadarMode = () => {
      this.combat.cycleRadarMode();
      this.sound.playAvionicsBeep(700, 0.05, 0.035);
    };
    this.inputs.onLaunchDecoy = () => {
      const ok = this.combat.launchDecoy(this.flight.state);
      this.sound.playAvionicsBeep(ok ? 620 : 300, 0.08, 0.04);
    };
    this.inputs.onDropSonobuoy = () => {
      const ok = this.combat.war.dropSonobuoy(this.flight.state);
      this.sound.playAvionicsBeep(ok ? 540 : 300, 0.08, 0.04);
    };
    this.inputs.onDropTorpedo = () => {
      const ok = this.combat.war.dropTorpedo(this.flight.state);
      this.sound.playAvionicsBeep(ok ? 440 : 300, 0.12, 0.05);
    };
    this.inputs.onCounterspace = () => {
      const ok = this.combat.triggerCounterspace();
      this.sound.playAvionicsBeep(ok ? 900 : 300, 0.1, 0.04);
    };
    this.inputs.onCycleStrike = () => {
      this.combat.strikes.cycleWeapon();
      this.sound.playAvionicsBeep(700, 0.05, 0.035);
    };
    this.inputs.onCycleStrikeTarget = () => {
      const t = this.combat.strikes.cycleTarget();
      this.sound.playAvionicsBeep(t ? 620 : 300, 0.05, 0.035);
    };
    this.inputs.onLaunchStrike = () => {
      const r = this.combat.strikes.launch();
      this.sound.playAvionicsBeep(r === 'launched' ? 920 : r === 'confirm' ? 760 : 300, r === 'confirm' ? 0.35 : 0.12, 0.05);
    };
    this.inputs.onCameraWheel = (steps) => this.cameraRig.zoomBy(steps);
    this.inputs.onToggleNetwork = () => {
      this.hud.showNetwork = !this.hud.showNetwork;
      this.sound.playAvionicsBeep(700, 0.05, 0.035);
    };
    this.inputs.onMapWheel = (steps) => this.hud.zoomMap(steps);
    this.inputs.onMapClick = (x, y) => {
      const hit = this.hud.mapClick(x, y);
      if (!hit) return;
      if ('button' in hit) {
        if (hit.button === 'launch') this.inputs.onLaunchStrike?.();
        else if (hit.button === 'map' || hit.button === 'network') this.hud.showNetwork = hit.button === 'network';
        else {
          this.combat.strikes.selected = hit.button;
          this.combat.strikes.confirmSec = 0;
          this.sound.playAvionicsBeep(700, 0.05, 0.035);
        }
      } else if ('node' in hit) {
        const kind = this.combat.network.weaponFor(hit.node);
        if (kind) this.combat.strikes.aimAt(kind, hit.node.aimId!);
        this.sound.playAvionicsBeep(kind ? 620 : 480, 0.05, 0.035);
      } else {
        const t = this.combat.strikes.pickNear(hit.x, hit.z, hit.withinM);
        this.sound.playAvionicsBeep(t ? 620 : 300, 0.05, 0.035);
      }
    };
    this.inputs.onFastForward = () => {
      const why = this.warp > 1 ? null : this.noFastForward();
      this.warp = this.warp > 1 || why ? 1 : 4;
      if (why) this.combat.pushRadio('FLIGHT', `<< No fast-forward now: ${why}. >>`, 'warn');
      this.sound.playAvionicsBeep(this.warp > 1 ? 840 : 420, 0.08, 0.04);
    };
    this.inputs.onCycleMfd = (tile) => {
      this.aircraftMesh.cockpitRig.cyclePage(tile);
      this.sound.playAvionicsBeep(660, 0.04, 0.03);
    };
    // Shot down: hold on the wreck for a moment, then take the spare jet from the start point.
    this.combat.onPlayerDestroyed = this.combat.onMissionFailed = () => {
      const sortie = ++this.sortieSeq;
      const { side, activeScenario, missionLost } = this.combat;
      if (missionLost && isWarSide(side)) this.war.record(side, activeScenario.id, false);
      this.skipEnding = false;
      const again = (): void => {
        if (sortie !== this.sortieSeq) return;
        // A lost countdown is shown to its end, unless the pilot has seen enough.
        if (this.combat.missionLost && !this.combat.playerDown && !this.skipEnding && (this.strikeCam.round || this.ending())) {
          setTimeout(again, 400);
          return;
        }
        if (this.combat.missionLost) this.loadTheaterAndSortie(this.world.currentTheater.id, this.combat.activeScenario.id);
        else this.respawnPlayer();
      };
      setTimeout(again, 6500);
    };

    this.inputs.onAwacsCommand = (cmd) => {
      this.combat.triggerAwacsRadioCommand(this.flight.state, cmd);
      this.sound.playAvionicsBeep(790, 0.07, 0.04);
    };

    this.inputs.onToggleFcc = () => {
      if (!this.aircraftMesh.currentSpec.hasThrustVectoring) {
        this.combat.pushRadio(
          'FCS',
          `<< ${this.aircraftMesh.currentSpec.shortName} is non-thrust-vectoring — standard FBW active. >>`,
          'warn'
        );
        return;
      }
      const mode = this.flight.toggleFccMode();
      this.sound.playAvionicsBeep(mode === 'PSM' ? 740 : 520, 0.12);
      this.combat.pushRadio(
        'FCS',
        mode === 'PSM'
          ? '<< Post-Stall Thrust Vectoring engaged! AoA limiter disengaged. >>'
          : '<< Fly-By-Wire G/AoA limiter restored. >>',
        mode === 'PSM' ? 'warn' : 'info'
      );
    };

    this.inputs.onToggleAudio = () => {
      const muted = this.sound.toggleMute();
      const btn = document.getElementById('btn-audio');
      if (btn) btn.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
    };

    this.inputs.onToggleHelp = () => {
      document.getElementById('controls-card')?.classList.toggle('collapsed');
    };

    this.inputs.onSelectWeapon = (slot) => {
      this.combat.setMasterModeSlot(slot);
      this.sound.playAvionicsBeep(540 + slot * 110, 0.06, 0.04);
    };

    this.inputs.onResetSortie = () => {
      this.combat.requestRearm(this.flight.state);
    };

    const toggleMapModal = () => {
      // From the war room the way leads back to the hangar, not into the battle behind it.
      if (this.warRoom.isOpen()) return this.warRoom.onLeave?.();
      const nextOpen = !this.tacticalModal.isOpen();
      // Nothing to fly yet: the launch button waits for the same.
      if (!nextOpen && !this.ready) return;
      this.tacticalModal.setOpen(nextOpen);
      this.inputs.isModalOpen = nextOpen;
      this.tacticalModal.showLoadoutNote('');
      const hint = document.getElementById('flight-hint');
      if (nextOpen) {
        this.inputs.releaseFlightLock();
        hint?.classList.add('hidden');
      } else {
        this.sound.ensureStarted();
        hint?.classList.toggle('hidden', this.inputs.isPointerLocked);
      }
    };

    this.inputs.onToggleMap = toggleMapModal;

    document.getElementById('btn-open-hangar')?.addEventListener('click', toggleMapModal);
    document.getElementById('btn-open-c2')?.addEventListener('click', () => this.inputs.onToggleBattlespaceMap?.());
    document.getElementById('btn-awacs-order')?.addEventListener('click', () => this.inputs.onAwacsCommand?.());
    document.getElementById('btn-ew-mode')?.addEventListener('click', () => this.inputs.onCycleEwMode?.());
    document.getElementById('btn-audio')?.addEventListener('click', () => this.inputs.onToggleAudio?.());
    document.getElementById('btn-toggle-help')?.addEventListener('click', () => this.inputs.onToggleHelp?.());

    this.tacticalModal.onSelectNation = (nation) => {
      this.pickedNation = nation;
      try {
        localStorage.setItem('parvaaz.nation', nation);
      } catch {
        // Private browsing.
      }
      this.paintJet();
      this.listHangar();
    };
    this.tacticalModal.onSelectAircraft = (id) => {
      if (id === this.activeAircraftId || !this.crewMayChange()) return;
      this.selectPlayableAircraft(id);
      // A jet of another size may fit the carrier where this one did not, or the other way round.
      if (this.startAt === 'base' || this.combat.activeScenario.start === 'base') this.loadTheaterAndSortie(this.world.currentTheater.id, this.combat.activeScenario.id);
      this.sound.playAvionicsBeep(660, 0.05, 0.03);
    };

    this.tacticalModal.onSelectLoadoutSlot = (slot, code) => {
      if (!this.crewMayChange()) return;
      this.combat.setWeaponForSlot(slot, code);
      this.sound.playAvionicsBeep(710, 0.05, 0.03);
    };

    this.tacticalModal.onApplyLoadoutPreset = (selection) => {
      if (!this.crewMayChange()) return;
      this.applyLoadout(selection);
      this.listHangar();
      this.sound.playAvionicsBeep(760, 0.06, 0.035);
    };

    this.tacticalModal.war = this.war;
    this.tacticalModal.onSelectWar = (indoPak) => {
      this.chooseWar(indoPak);
      if (indoPak) this.openWarRoom();
    };
    this.tacticalModal.onOpenWarRoom = () => this.openWarRoom();
    this.warRoom.onLeave = () => {
      this.warRoom.close();
      // A formation committed just now belongs to the mission that is already set up.
      const { side, activeScenario } = this.combat;
      if (isWarSide(side) && activeScenario.war && this.war.committed(side)?.id !== this.sentAlong) this.pickMission(activeScenario.id);
    };
    this.warRoom.onChooseSide = (side) => {
      if (side !== this.combat.side) {
        this.chooseSides(side, rivalOf(side));
        this.pickMission(this.war.next(side));
      }
      this.openWarRoom();
    };
    this.warRoom.onBrief = (id) => {
      this.warRoom.close();
      this.pickMission(id);
    };

    this.tacticalModal.onSelectSides = (side, enemy) => {
      this.chooseSides(side, enemy);
      const { id } = this.combat.activeScenario;
      // The other country has a war record of its own, and may not have opened this mission yet.
      if (isWarSide(side) && !this.war.isOpen(side, id)) this.pickMission(this.war.next(side));
      else this.loadTheaterAndSortie(this.world.currentTheater.id, id);
      this.sound.playAvionicsBeep(640, 0.05, 0.03);
    };

    const autoBox = document.getElementById('chk-auto-reload') as HTMLInputElement | null;
    try {
      this.autoReload.on = localStorage.getItem('parvaaz.autoReload') !== 'off';
    } catch {
      // Private browsing.
    }
    if (autoBox) autoBox.checked = this.autoReload.on;
    this.tacticalModal.onToggleAutoReload = (enabled) => {
      this.autoReload.on = enabled;
      try {
        localStorage.setItem('parvaaz.autoReload', enabled ? 'on' : 'off');
      } catch {
        // Private browsing: the choice lasts for this visit only.
      }
    };
    this.tacticalModal.onToggleVoiceRadio = (enabled) => {
      this.combat.voiceRadioEnabled = enabled;
    };

    this.tacticalModal.onSelectTheater = (id) => {
      // Each mission of the India v Pakistan war has its place, so choosing a place there means flying over it freely.
      this.loadTheaterAndSortie(id, isWarTheater(id) ? 'free_mach_run' : this.combat.activeScenario.id);
    };

    this.tacticalModal.onSelectScenario = (scenarioId) => {
      this.pickMission(scenarioId);
    };

    this.tacticalModal.onSelectStart = (start) => {
      this.startAt = start;
      try {
        localStorage.setItem('parvaaz.start', start);
      } catch {
        // Private browsing: the choice lasts for this visit only.
      }
      this.loadTheaterAndSortie(this.world.currentTheater.id, this.combat.activeScenario.id);
    };

    this.tacticalModal.onSelectConditions = (time, weather, season) => this.setConditions(time, weather, season);

    this.tacticalModal.onSelectDifficulty = (id) => {
      this.setDifficulty(id);
      this.loadTheaterAndSortie(this.world.currentTheater.id, this.combat.activeScenario.id);
      this.sound.playAvionicsBeep(640, 0.05, 0.03);
    };

    bindNuclearChoice((level) => {
      this.combat.strikes.nuclear = level;
      this.loadTheaterAndSortie(this.world.currentTheater.id, this.combat.activeScenario.id);
      this.sound.playAvionicsBeep(level === 'briefed' ? 640 : 420, 0.08, 0.03);
    });

    try {
      const kept = localStorage.getItem('parvaaz.strikeShow');
      if (kept && kept in SHOW_MODES) this.show.mode = kept as ShowMode;
    } catch {
      // Private browsing.
    }
    bindShowChoice((mode) => {
      this.show.mode = mode;
      try {
        localStorage.setItem('parvaaz.strikeShow', mode);
      } catch {
        // Private browsing: the choice lasts for this visit only.
      }
      this.sound.playAvionicsBeep(640, 0.05, 0.03);
    }, this.show.mode);

    this.tacticalModal.onSelectQuality = (tier) => {
      this.applyGraphicsQuality(tier);
    };

    this.tacticalModal.onResumeSortie = () => {
      this.tacticalModal.setOpen(false);
      this.inputs.isModalOpen = false;
      this.sound.ensureStarted();
      this.sound.setGunFrequency(this.aircraftMesh.currentSpec.gunFreqHz);
      if (this.inputs.mouseMode !== 'off') {
        this.simCanvas.requestPointerLock?.();
      }
      document.getElementById('flight-hint')?.classList.toggle('hidden', this.inputs.isPointerLocked);
    };

    document.getElementById('select-mouse-mode')?.addEventListener('change', (e) => {
      this.inputs.mouseMode = (e.target as HTMLSelectElement).value as MouseControlMode;
    });

    document.getElementById('select-camera-mode')?.addEventListener('change', (e) => {
      this.cameraRig.setMode((e.target as HTMLSelectElement).value as CameraMode);
    });
  }

  /** Why time may not run faster right now, or null if it may. */
  /** Looks through the strike camera at the newest strike in the air, or at the enemy's own missile. */
  private watchStrike(): void {
    if (this.strikeCam.round) return this.leaveStrike(true);
    const flying = [...this.show.shadows, ...this.combat.strikes.rounds].filter((r) => !r.dead);
    const r = [...flying].reverse().find((q) => !q.hostile && q.age >= 0) ?? flying.find((q) => !q.hostile) ?? flying.at(-1);
    if (!r) {
      this.combat.pushRadio('STRIKE COMMAND', '<< No strike in the air to watch. Order one with [0]. >>', 'info', 'STRIKE');
      return;
    }
    this.watchRound(r);
  }

  /** Their missile on its way to our base after a lost countdown. */
  private ending(): Round | undefined {
    return this.combat.strikes.rounds.find((r) => r.hostile && !r.dead && r.target.id === 'home' && throughSpace(r.kind));
  }

  private watchRound(r: Round): void {
    if (this.combat.showFullBattlespaceMap) this.inputs.onToggleBattlespaceMap?.();
    this.spaceView.clear();
    this.strikeCam.watch(r);
    if (r.kind === 'asat') this.spaceView.place(r.to);
    if (toOrbit(r.kind) || throughSpace(r.kind)) this.spaceView.prepare(this.world.currentTheater.id, this.world.season === 'winter');
    document.body.classList.add('watching');
    this.cameraRig.setMode('strike');
    this.inputs.releaseFlightLock();
    document.getElementById('flight-hint')?.classList.add('hidden');
  }

  private leaveStrike(byPilot = false): void {
    const was = this.strikeCam.round;
    if (byPilot) {
      if (was) this.show.declined(was);
      this.show.touch();
      this.skipEnding = true;
    }
    this.strikeCam.stop();
    document.body.classList.remove('watching');
    this.scene.environmentIntensity = this.world.reflections;
    this.spaceView.clear();
    this.spaceView.group.visible = false;
    this.world.starsInSpace = 0;
    this.combat.strikes.eye = null;
    this.combat.strikes.stopReplay();
    this.cameraRig.resumeView();
    this.inputs.syncAimToHeading(this.flight.state.headingDeg, this.flight.state.pitchDeg);
    if (this.inputs.mouseMode !== 'off' && !this.tacticalModal.isOpen()) this.inputs.requestFlightLock();
  }

  /** The camera jumps to a new strike by itself only while the jet can be left alone. */
  private safeToWatch(): boolean {
    const s = this.flight.state;
    if (this.combat.playerDown || this.combat.getIncomingMissilesOnPlayer().length) return false;
    if (s.onGround) return s.velocity.length() < 3;
    return s.altitudeAglM > 250 && (this.combat.threat?.distM ?? Infinity) > 10000;
  }

  private noFastForward(): string | null {
    const s = this.flight.state;
    if (s.onGround || this.combat.playerDown) return 'take off first';
    if (this.combat.getIncomingMissilesOnPlayer().length) return 'a missile is coming at you';
    if ((this.combat.threat?.distM ?? Infinity) < 25000) return 'the enemy is within 25 km';
    if (s.altitudeAglM < 350) return 'you are too low';
    if (s.gearDown) return 'your landing gear is down';
    return null;
  }

  private pixelRatio(): number {
    return Math.max(0.62, Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.sharpness);
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = this.pixelRatio();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.cameraRig.resize(w / h);
    this.hud.resize();
  }

  private lowerResolutionIfSlow(nowMs: number): void {
    // Behind the briefing the picture is drawn slowly on purpose.
    if (this.tacticalModal.isOpen()) return;
    this.picture.frame(nowMs);
  }

  /** One picture. The next one is asked for first, so that an error costs a single picture and not the game. */
  private tick(nowMs: number): void {
    requestAnimationFrame((t) => this.tick(t));
    try {
      this.frame(nowMs);
    } catch (err) {
      this.frameFailed(err);
    }
  }

  private frameFailed(err: unknown): void {
    const text = err instanceof Error ? err.message : String(err);
    // The same error can come back with every picture.
    if (!this.seenErrors.has(text)) {
      this.seenErrors.add(text);
      console.error('[FRAME ERROR]', err);
    }
    if (++this.failedFrames === FAILED_FRAMES_TO_WARN) showError(`The game has run into an error it cannot get past. Reload the page to start again.\n\n${text}`);
  }

  private frame(nowMs: number): void {
    // The briefing covers most of the picture behind it, and the computer has models to unpack meanwhile.
    if (this.tacticalModal.isOpen() && nowMs - this.lastFrameMs < (this.ready ? BRIEFING_FRAME_MS : LOADING_FRAME_MS) && nowMs > this.lastFrameMs) {
      return;
    }
    const dt = Math.max(0, Math.min((nowMs - this.lastFrameMs) / 1000, 0.05));
    this.lastFrameMs = nowMs;
    hurryModels(this.tacticalModal.isOpen());
    this.elapsedSec += dt;

    this.lowerResolutionIfSlow(nowMs);

    const inHangar = this.tacticalModal.isOpen();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.flight.state.quaternion);
    const ctrl = this.inputs.poll(dt, fwd, this.flight.stickAim);

    // The jet flies itself while the pilot reads the theatre map. Behind the briefing screen it holds still.
    const s = this.flight.state;
    if (this.strikeCam.round && !inHangar) {
      const danger = this.combat.playerDown || (!this.combat.missionLost && this.combat.getIncomingMissilesOnPlayer().length > 0);
      if (danger) this.combat.pushRadio('FLIGHT', '<< Back in your jet: you are under attack! >>', 'alert');
      const hands = Boolean(ctrl.pitch || ctrl.roll || ctrl.launchMissilePressed);
      if (danger || hands) this.leaveStrike(hands);
    } else if (ctrl.fireGun || ctrl.launchMissilePressed || Math.abs(s.gLoad) > 3.5) this.show.touch();
    const handsOff = !inHangar && (this.combat.showFullBattlespaceMap || this.strikeCam.round !== null) && !s.onGround && !ctrl.pitch && !ctrl.roll;
    const climb = s.altitudeAglM < 900 ? 9 : 0;
    const activeCtrl =
      inHangar || handsOff
        ? {
            ...ctrl,
            pitch: THREE.MathUtils.clamp((climb - s.pitchDeg) * 0.03, -0.25, handsOff ? 0.5 : 0.25),
            roll: THREE.MathUtils.clamp(-s.rollDeg * 0.015, -0.25, 0.25),
            yaw: 0,
            throttleDirect: ctrl.throttleDirect,
            fireGun: false,
            launchMissilePressed: false,
            deployCountermeasurePressed: inHangar ? false : ctrl.deployCountermeasurePressed,
            mouseActive: false,
            assisted: false,
            stickAim: null,
          }
        : ctrl;
    if (this.warp > 1) {
      const why = inHangar ? 'paused' : this.noFastForward();
      if (why) {
        this.warp = 1;
        if (!inHangar) this.combat.pushRadio('FLIGHT', `<< Back to normal time: ${why}. >>`, 'warn');
      }
    }
    this.hud.warp = this.warp;
    this.hud.strikeCam = this.strikeCam;

    this.flight.ground.gearM = this.aircraftMesh.gearHeightM;
    this.flight.ground.settle(this.flight.state);
    // Behind the briefing screen the jet waits where it is, as the battle does.
    if (!inHangar) this.flight.step(dt, activeCtrl, this.world.sampleHeight, this.world.currentTheater.waterLevelM);
    if (!inHangar) {
      this.underway = true;
      const { sampleHeight, currentTheater } = this.world;
      this.baseOps.update(dt, this.world.runways);
      for (let n = 0; n < this.warp; n++) {
        const first = n === 0;
        if (!first) this.flight.step(dt, activeCtrl, sampleHeight, currentTheater.waterLevelM);
        this.combat.step(
          dt,
          s,
          activeCtrl.fireGun,
          first && activeCtrl.launchMissilePressed,
          first && activeCtrl.deployCountermeasurePressed,
          first && activeCtrl.cycleTargetPressed,
          () => this.flight.pulseWeaponBayDoors(),
          sampleHeight,
          currentTheater.waterLevelM
        );
        this.cyber.step(dt, s);
      }
      if (this.autoReload.due(dt * this.warp, this.combat)) this.combat.requestRearm(s);
      this.hud.autoReload = this.autoReload.on && this.autoReload.allowed(this.combat);
      this.combat.strikes.showing = this.strikeCam.round !== null;
      this.show.track(this.combat.munitions, this.combat.vectors, this.combat.strikes.heightAt, dt * this.warp);
      const over = this.combat.missionLost && !this.combat.playerDown && !this.skipEnding && this.ending() !== undefined;
      const cue = this.show.cue(this.combat.strikes.rounds, this.strikeCam.round, over || (!this.combat.showFullBattlespaceMap && this.safeToWatch()), dt * this.warp);
      if (cue === 'leave' && !over) this.leaveStrike();
      else if (cue && cue !== 'leave' && 'again' in cue) {
        this.combat.pushRadio('STRIKE COMMAND', `<< You were busy when ${cue.again.name} hit. Here it is again. >>`, 'info', 'STRIKE');
        this.watchRound(this.combat.strikes.replay(cue.again));
      } else if (cue && cue !== 'leave') this.watchRound(cue.watch);
      else if (over && !this.strikeCam.round) this.watchRound(this.ending()!);
    }
    this.cyberPanel.update(this.cyber, s, !inHangar && !this.inputs.isMapOpen && !this.strikeCam.round);
    this.aircraftMesh.setGear(s.gearDown);
    this.liveries.update(dt, this.combat.vectors, this.combat.group, this.combat.side, this.combat.enemy, this.nation);

    const isCockpit = !inHangar && this.cameraRig.mode === 'cockpit';
    const isHood = !inHangar && this.cameraRig.mode === 'hood';
    this.aircraftMesh.update(
      dt,
      this.flight.state,
      this.elapsedSec,
      isCockpit,
      isHood,
      activeCtrl,
      this.combat
    );
    this.aircraftMesh.root.visible = !this.flight.state.crashed;
    if (this.combat.playerDown && this.cameraRig.mode !== 'chase') this.cameraRig.setMode('chase');
    if (this.combat.playerDown && !inHangar) {
      const floor = (x: number, z: number): number => Math.max(this.world.currentTheater.waterLevelM, this.world.sampleHeight(x, z));
      this.cameraRig.watchLoss(dt, this.flight.state, floor, this.elapsedSec);
      this.combat.ejection.film(this.cameraRig.camera, floor);
    } else {
      this.cameraRig.endLossView();
      if (this.strikeCam.round && !inHangar) {
        const r = this.strikeCam.round;
        if (this.strikeCam.update(dt * this.warp, this.cameraRig.camera, this.elapsedSec)) {
          this.combat.strikes.eye = this.strikeCam.eye;
          if (r.kind === 'satlaunch' && r.outcome === 'hit' && this.strikeCam.afterSec <= dt * this.warp) this.spaceView.place(r.to);
          if (r.kind === 'asat' && r.outcome === 'hit') this.spaceView.breakUp(r.pos.clone().sub(r.prev).normalize());
          this.spaceView.update(dt * this.warp, this.cameraRig.camera, this.world.currentTheater.id, this.world.season === 'winter', this.world.cloudCoverage, this.elapsedSec);
          this.world.starsInSpace = this.spaceView.stars.value;
          // Hard light and deep black: there is no bright sky to fill the shadows up there.
          this.scene.environmentIntensity = this.world.reflections * (1 - 0.72 * this.spaceView.stars.value);
        } else this.leaveStrike();
      }
      if (!this.strikeCam.round || inHangar) this.cameraRig.update(
      dt,
      this.flight.state,
      activeCtrl.freeLookYaw,
      activeCtrl.freeLookPitch,
      this.elapsedSec,
      this.combat.getActivePlayerMissile(),
      this.combat.getLockedTarget(),
      this.aircraftMesh.currentSpec,
      inHangar,
      activeCtrl.mouseActive ? activeCtrl.mouseAimWorldDir : this.flight.stickAim
      );
    }
    // The blast wave of a big explosion shakes the picture as it passes.
    const jolt = this.combat.strikes.jolt;
    if (jolt > 0 && !inHangar) {
      const k = jolt * jolt * 0.05;
      const cam = this.cameraRig.camera;
      cam.rotateX(Math.sin(this.elapsedSec * 47) * k);
      cam.rotateZ(Math.sin(this.elapsedSec * 39 + 1) * k * 1.4);
      cam.updateMatrixWorld();
    }
    sunward.value.copy(this.world.sunDirection);
    // Only the cockpit has parts right in front of the eye. Elsewhere a farther near plane gives the depth
    // buffer enough precision that the sea and distant ridges stop flickering at the horizon.
    const eye = this.cameraRig.camera.position;
    const watching = this.strikeCam.round !== null && !inHangar;
    this.world.seeFar(watching, eye.y);
    // High above the ground a strike is never closer than a few metres, and the land runs on to a far horizon.
    const near = this.cameraRig.mode === 'cockpit' ? 0.12 : watching && eye.y > 4000 ? 5 : 1.2;
    const far = watching && eye.y > 3500 ? 480000 : 120000;
    if (this.cameraRig.camera.near !== near || this.cameraRig.camera.far !== far) {
      this.cameraRig.camera.near = near;
      this.cameraRig.camera.far = far;
      this.cameraRig.camera.updateProjectionMatrix();
      this.composer.setMainCamera(this.cameraRig.camera);
    }

    const inPit = this.cameraRig.mode === 'cockpit';
    this.world.setCockpitShadows(inPit && Boolean(this.aircraftMesh.currentSpec.builtCockpit));
    this.world.update(
      this.cameraRig.camera.position,
      inPit || this.strikeCam.round ? this.cameraRig.camera.position : this.flight.state.position,
      this.elapsedSec
    );

    const firingGunNow = !inHangar && activeCtrl.fireGun && this.combat.vulcanAmmo > 0;
    const solidLock = this.combat.radarLockProgress >= 0.65 && this.combat.getLockedTarget() !== null;
    const incomingThreat = this.combat.getIncomingMissilesOnPlayer().length > 0;
    this.sound.update(
      dt,
      this.flight.state,
      isCockpit || isHood ? 'cockpit' : 'chase',
      firingGunNow,
      this.combat.selectedWeapon === 'AIM9X' ? 'AIM9X' : 'AIM120',
      solidLock,
      incomingThreat
    );

    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cameraRig.camera.quaternion);
    const sunDot = Math.max(0, camFwd.dot(this.world.sunDirection));
    const cloudAlt = this.world.cloudBaseM + 300;
    const cloudProximity =
      this.world.cloudCoverage > 0.08
        ? Math.exp(-Math.pow((this.cameraRig.camera.position.y - cloudAlt) / 420, 2))
        : 0;

    const w = this.world.weatherProfile;
    const u = this.canopyEffect.uniforms;
    u.get('uTime')!.value = this.elapsedSec;
    u.get('uCockpitMode')!.value = isCockpit ? 1.0 : 0.0;
    u.get('uSunGlare')!.value = Math.pow(sunDot, 3.2) * w.sun * daylight.value.g;
    const eyeM = this.cameraRig.camera.position.y;
    const raining = inHangar ? 0 : w.rain * (1 - THREE.MathUtils.smoothstep(eyeM, cloudAlt, cloudAlt + 700));
    u.get('uRain')!.value = raining;
    u.get('uSnowfall')!.value = inHangar ? 0 : (w.snow ?? 0) * (1 - THREE.MathUtils.smoothstep(eyeM, cloudAlt, cloudAlt + 700));
    u.get('uDay')!.value = daylight.value.g;
    u.get('uGlare')!.value = this.combat.strikes.flash;
    this.world.glare = this.combat.strikes.flash;
    u.get('uNightVision')!.value = this.nightVision && !inHangar ? 1 : 0;
    u.get('uAspect')!.value = this.cameraRig.camera.aspect;
    if (raining > 0) {
      const v = this.flight.state.velocity;
      const at = this.cameraRig.camera.position.clone().addScaledVector(v, 1000 / Math.max(1, v.length())).project(this.cameraRig.camera);
      if (at.z < 1) (u.get('uHeading')!.value as THREE.Vector2).set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
    }
    u.get('uCloudWetness')!.value = Math.max(cloudProximity, raining);
    u.get('uGLoad')!.value = this.flight.state.gLoad;
    u.get('uSpeedMach')!.value = this.flight.state.mach;

    this.aircraftMesh.cockpitRig.renderPod(
      dt,
      this.renderer,
      this.scene,
      this.aircraftMesh.root,
      this.flight.state,
      this.combat,
      (pod) => {
        this.distantDetail.showAll();
        this.world.lookThrough(pod);
      }
    );
    this.world.lookThrough(this.cameraRig.camera);
    this.distantDetail.update(
      [...this.combat.vectors.map((v) => v.mesh), ...this.combat.wrecks.map((w) => w.mesh), this.world.group],
      this.cameraRig.camera,
      this.renderer.domElement.height,
      this.combat.getLockedTarget()?.mesh
    );
    this.composer.render(dt);

    this.hud.render(
      dt,
      this.flight.state,
      activeCtrl,
      this.combat,
      this.cameraRig.camera,
      this.strikeCam.round ? 'strike' : this.cameraRig.mode,
      this.aircraftMesh.currentSpec,
      inHangar,
      this.baseOps
    );
    this.tacticalModal.render(this.world.currentTheater.id, this.world.layout, this.flight.state, this.combat);
    this.failedFrames = 0;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    const engine = new AlpineRaptorEngine();
    // Dev-only handle for automated visual checks; stripped from production builds.
    if (import.meta.env.DEV) (window as unknown as { __sim: unknown }).__sim = engine;
  } catch (err) {
    console.error('[ENGINE BOOT ERROR]', err);
    showLoading(null);
    showError(`ENGINE ERROR:\n${err instanceof Error ? err.stack || err.message : String(err)}`);
  }
});
