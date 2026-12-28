import * as THREE from 'three';
import { alsoSeesGlow } from '../shaders/GlowPass';
import { PlayableAircraftSpec } from './AircraftRegistry';
import { TacticalDirector } from '../combat/TacticalDirector';
import { CockpitStyle, ControlInputs, FlightState } from '../types/sim';
import { drawMfdPage, MFD_PAGES, MFD_TILE_PX, MfdPageId } from '../ui/MfdPages';

const SCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The frame is exposed for daylight, so screens emit a small radiance instead of raw 0..1 colour.
const SCREEN_FRAG = /* glsl */ `
  uniform sampler2D uCanvas;
  uniform sampler2D uPod;
  uniform float uTile;
  uniform float uPodOn;
  uniform float uBrightness;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uCanvas, vec2((vUv.x + uTile) / 3.0, vUv.y)).rgb;
    if (uPodOn > 0.5) {
      float lum = dot(texture2D(uPod, vUv).rgb, vec3(0.3, 0.59, 0.11));
      c += vec3(0.8, 1.0, 0.86) * (1.0 - exp(-lum * 9.0)) * 0.6;
    }
    gl_FragColor = vec4(c * uBrightness, 1.0);
  }
`;

/**
 * First-Person 3D Diegetic Fighter Cockpit Avionics & HOTAS Rig (DCS World x Ace Combat)
 * - Integrates seamlessly INSIDE each fighter's real artist-modeled, UV-textured 3D .glb cockpit
 *   (no bulky BoxGeometry walls blocking the real ejection seat, side consoles, canopy arch, or nose!)
 * - Adds warm interior cockpit instrument illumination (`PointLight`) so UV-textured switches/consoles stay crisp
 * - Mounts High-DPI (1024x384) glass-bezel live Multi-Function Displays (PCD / 3-MFD) with physical OSB buttons:
 *     * Left Display:   Link-16 C4ISR Battlespace TSD + Burn-Through Ring + Jammer Strobes + SAM Rings
 *     * Center Display: Aircraft Silhouette SMS Armory + Live RF EW Spectrum Waterfall + Engine/Fuel Gauges
 *     * Right Display:  AESA Radar B-Scope (Azimuth x Range) + Sweep Bar + DRFM Noise Columns + Target Lock
 * - Includes dual-strut collimated holographic HUD combiner glass, illuminated MASTER CAUTION / EW JAM / SAM LAUNCH
 *   eyebrow annunciators, rearview canopy mirrors, and sculpted multi-part animated HOTAS stick & split throttle!
 */
export class CockpitRig3D {
  public readonly group = new THREE.Group();

  private readonly structureGroup = new THREE.Group();
  private readonly tubGroup = this.buildTub();
  private readonly cockpitFillLight: THREE.PointLight;
  private stickPivot = new THREE.Group();
  private throttleGrip = new THREE.Group();
  private masterCautionMat: THREE.MeshBasicMaterial;
  private ewWarnMat: THREE.MeshBasicMaterial;
  private samWarnMat: THREE.MeshBasicMaterial;

  private mfdCanvas: HTMLCanvasElement | null = null;
  private mfdCtx: CanvasRenderingContext2D | null = null;
  private mfdTexture: THREE.Texture;
  private readonly screenMats: THREE.ShaderMaterial[] = [];
  /** Page shown on the left, centre and right display. */
  public readonly pages: MfdPageId[] = ['TSD', 'SMS', 'RDR'];
  private readonly podTarget = new THREE.WebGLRenderTarget(384, 384, { type: THREE.HalfFloatType });
  private readonly podCamera = new THREE.PerspectiveCamera(4, 1, 4, 60000);
  private podAccum = 0;

  private currentStyle: CockpitStyle | null = null;
  private redrawAccum = 0;

  constructor() {
    this.group.visible = false;

    // Dedicated interior avionics fill light so the .glb's UV-textured 3D cockpit tub is always richly lit!
    this.cockpitFillLight = new THREE.PointLight(0xd4f0ff, 1.45, 2.8, 1.2);
    this.cockpitFillLight.position.set(0, 0.08, -0.22);
    this.group.add(this.cockpitFillLight);

    this.masterCautionMat = new THREE.MeshBasicMaterial({ color: 0x2a1f08 });
    this.ewWarnMat = new THREE.MeshBasicMaterial({ color: 0x280d30 });
    this.samWarnMat = new THREE.MeshBasicMaterial({ color: 0x300a0e });

    if (typeof document !== 'undefined') {
      this.mfdCanvas = document.createElement('canvas');
      this.mfdCanvas.width = MFD_TILE_PX * 3;
      this.mfdCanvas.height = MFD_TILE_PX;
      this.mfdCtx = this.mfdCanvas.getContext('2d');
      const cTex = new THREE.CanvasTexture(this.mfdCanvas);
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.anisotropy = 16;
      this.mfdTexture = cTex;
    } else {
      this.mfdTexture = new THREE.DataTexture(new Uint8Array([8, 24, 32, 255]), 1, 1);
    }

    for (let tile = 0; tile < 3; tile++) {
      this.screenMats.push(
        new THREE.ShaderMaterial({
          vertexShader: SCREEN_VERT,
          fragmentShader: SCREEN_FRAG,
          uniforms: {
            uCanvas: { value: this.mfdTexture },
            uPod: { value: this.podTarget.texture },
            uTile: { value: tile },
            uPodOn: { value: 0 },
            uBrightness: { value: 0.13 },
          },
        })
      );
    }


    this.group.add(this.structureGroup, this.tubGroup);
    this.applyAircraftSpec({
      cockpitStyle: 'panoramic_5gen',
      cockpitEye: [0, 0.91, -5.62],
    } as PlayableAircraftSpec);
  }

  public applyAircraftSpec(spec: PlayableAircraftSpec): void {
    this.group.position.set(spec.cockpitEye[0], spec.cockpitEye[1], spec.cockpitEye[2]);
    this.tubGroup.visible = Boolean(spec.builtCockpit);
    if (this.currentStyle === spec.cockpitStyle) return;
    this.currentStyle = spec.cockpitStyle;
    this.rebuildCockpitGeometry(spec.cockpitStyle);
  }

  private rebuildCockpitGeometry(style: CockpitStyle): void {
    this.structureGroup.clear();

    const isRussian = style === 'russian_3mfd';
    const isPanoramic = style === 'panoramic_5gen';
    const isCanard = style === 'canard_3mfd';

    const coamingMat = new THREE.MeshStandardMaterial({
      color: isRussian ? 0x1e3f46 : 0x13171d,
      roughness: 0.82,
      metalness: 0.18,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: isRussian ? 0x264b53 : 0x1c232d,
      roughness: 0.44,
      metalness: 0.62,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x0c1016,
      roughness: 0.36,
      metalness: 0.68,
    });
    const buttonMat = new THREE.MeshStandardMaterial({
      color: 0x273240,
      emissive: new THREE.Color(0x16443a),
      emissiveIntensity: 0.65,
      roughness: 0.4,
      metalness: 0.5,
    });
    // Nearly clear: a real combiner only takes a hint of green.
    const hudGlassMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.012, 0.05, 0.032),
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Sleek Sculpted Anti-Glare Coaming Brow (frames top of instrument panel without hiding GLB cockpit consoles!)
    const shield = new THREE.Shape();
    shield.absellipse(0, 0, 0.335, 0.085, 0, Math.PI, false);
    shield.absellipse(0, 0, 0.322, 0.073, Math.PI, 0, true);
    const glareshield = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shield, { depth: 0.15, bevelEnabled: false, curveSegments: 40 }),
      coamingMat
    );
    // An open hood: the pilot looks under its lip at the screens, not at a solid end cap.
    glareshield.position.set(0, -0.19, -0.66);
    // Panoramic-display jets have their own coaming in the airframe model.
    if (!isPanoramic) this.structureGroup.add(glareshield);

    // Subtle recessed avionics sub-backplate behind the MFDs
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.23, 0.018), coamingMat);
    backplate.position.set(0, -0.255, -0.605);
    backplate.rotation.x = -0.22;
    this.structureGroup.add(backplate);

    // 2. Optical Collimated HUD Projector Lens & Combiner Frame
    const hudProjectorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.022, 20), alloyMat);
    hudProjectorRing.position.set(0, -0.128, -0.54);
    const hudLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x24c88a, metalness: 0.2, roughness: 0.05, clearcoat: 1.0 })
    );
    hudLens.rotation.x = -Math.PI / 2;
    hudLens.position.set(0, -0.116, -0.54);
    this.structureGroup.add(hudProjectorRing, hudLens);

    for (const sx of [-0.092, 0.092]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.175, 10), bezelMat);
      strut.position.set(sx, -0.032, -0.51);
      strut.rotation.x = 0.40;
      this.structureGroup.add(strut);
    }
    const topCrossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.186, 10), bezelMat);
    topCrossbar.rotation.z = Math.PI / 2;
    topCrossbar.position.set(0, 0.048, -0.474);

    const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.176, 0.152), hudGlassMat);
    hudGlass.position.set(0, -0.028, -0.508);
    hudGlass.rotation.x = 0.40;
    this.structureGroup.add(topCrossbar, hudGlass);

    if (isCanard) {
      // Wide-angle dual holographic combiner upper glass (Rafale F4 / Typhoon / J-10C)
      const hudGlassUpper = new THREE.Mesh(new THREE.PlaneGeometry(0.168, 0.052), hudGlassMat);
      hudGlassUpper.position.set(0, 0.034, -0.482);
      hudGlassUpper.rotation.x = 0.34;
      this.structureGroup.add(hudGlassUpper);
    }

    // 3. Illuminated Eyebrow Threat & Warning Annunciators (MASTER CAUTION | EW JAM | SAM LAUNCH)
    const addAnnunciator = (x: number, y: number, mat: THREE.MeshBasicMaterial) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.020, 0.018), bezelMat);
      housing.position.set(x, y, -0.555);
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.058, 0.014), mat);
      lamp.position.set(x, y, -0.545);
      this.structureGroup.add(housing, lamp);
    };
    addAnnunciator(-0.165, -0.135, this.masterCautionMat);
    addAnnunciator(0.155, -0.135, this.ewWarnMat);
    addAnnunciator(0.228, -0.145, this.samWarnMat);

    // Helper to add physical backlit OSB tactile buttons around an MFD bezel!
    const addBezelButtons = (parent: THREE.Object3D, w: number, h: number, countPerSide = 5) => {
      const btnGeo = new THREE.BoxGeometry(0.008, 0.008, 0.006);
      for (let i = 0; i < countPerSide; i++) {
        const t = (i / (countPerSide - 1) - 0.5) * 0.72;
        for (const sy of [-1, 1]) {
          const b = new THREE.Mesh(btnGeo, buttonMat);
          b.position.set(t * w, sy * (h * 0.5 + 0.007), 0.008);
          parent.add(b);
        }
        for (const sx of [-1, 1]) {
          const b = new THREE.Mesh(btnGeo, buttonMat);
          b.position.set(sx * (w * 0.5 + 0.007), t * h, 0.008);
          parent.add(b);
        }
      }
    };

    // 4. High-DPI Live 3D Multi-Function Displays (5th-Gen Panoramic PCD vs 4.5-Gen Angled Tri-MFD!)
    if (isPanoramic) {
      const pcdGroup = new THREE.Group();
      pcdGroup.position.set(0, -0.252, -0.578);
      pcdGroup.rotation.x = -0.22;

      const w = 0.485;
      const h = 0.175;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, h + 0.024, 0.016), bezelMat);
      for (let t = 0; t < 3; t++) {
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w / 3 - 0.002, h), this.screenMats[t]);
        scr.position.set((t - 1) * (w / 3), 0, 0.009);
        pcdGroup.add(scr);
      }
      pcdGroup.add(frame);
      addBezelButtons(pcdGroup, w, h, 8);

      // Backup Standby EFD mini bezel above center PCD
      const ufc = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.036, 0.018), alloyMat);
      ufc.position.set(0, 0.114, 0.01);
      pcdGroup.add(ufc);

      this.structureGroup.add(pcdGroup);
    } else {
      const makeMfd = (x: number, y: number, z: number, rotY: number, tile: number, w = 0.162, h = 0.146) => {
        const mfdGroup = new THREE.Group();
        mfdGroup.position.set(x, y, z);
        mfdGroup.rotation.set(-0.20, rotY, 0);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.022, h + 0.022, 0.016), bezelMat);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.screenMats[tile]);
        scr.position.z = 0.009;

        mfdGroup.add(frame, scr);
        addBezelButtons(mfdGroup, w, h, 5);
        this.structureGroup.add(mfdGroup);
      };

      makeMfd(-0.185, -0.242, -0.568, 0.16, 0);
      makeMfd(0.0, -0.288, -0.580, 0.0, 1, 0.152, 0.136);
      makeMfd(0.185, -0.242, -0.568, -0.16, 2);

      // Sculpted Up-Front Controller (UFC) Scratchpad + Tactile Keypad under HUD
      const ufc = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.062, 0.024), alloyMat);
      ufc.position.set(0, -0.182, -0.565);
      ufc.rotation.x = -0.15;
      this.structureGroup.add(ufc);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const key = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.010, 0.006), buttonMat);
          key.position.set(-0.036 + c * 0.024, -0.172 - r * 0.015, -0.551);
          this.structureGroup.add(key);
        }
      }

      // Canopy Bow Tactical Rearview Mirrors
      const mirrorRimMat = bezelMat;
      const mirrorFaceMat = new THREE.MeshStandardMaterial({
        color: 0x9ec4de,
        metalness: 0.96,
        roughness: 0.04,
        envMapIntensity: 2.5,
      });
      for (const sx of [-0.195, 0.195]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.036, 0.008), mirrorRimMat);
        rim.position.set(sx, 0.135, -0.44);
        rim.rotation.y = -sx * 0.65;
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.030), mirrorFaceMat);
        face.position.z = 0.005;
        rim.add(face);
        this.structureGroup.add(rim);
      }
    }

    // 5. Sculpted Multi-Part Ergonomic 3D HOTAS Flight Stick & Split Dual-Engine Throttle!
    this.stickPivot = new THREE.Group();
    const sideStick = isPanoramic;
    this.stickPivot.position.set(sideStick ? 0.30 : 0.0, -0.46, -0.39);

    const boot = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.045, 14), coamingMat);
    boot.position.y = 0.02;
    const lowerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.10, 12), alloyMat);
    lowerShaft.position.y = 0.07;
    const gripBody = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.105, 14), bezelMat);
    gripBody.position.set(0, 0.15, -0.008);
    gripBody.rotation.x = 0.18;
    const gripHead = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.032, 0.044), bezelMat);
    gripHead.position.set(0, 0.20, -0.016);
    gripHead.rotation.x = 0.12;
    const pickleBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10),
      new THREE.MeshStandardMaterial({ color: 0xd92b3a, roughness: 0.35 })
    );
    pickleBtn.position.set(-0.011, 0.214, -0.012);
    const trimHat = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.010, 8), alloyMat);
    trimHat.rotation.x = Math.PI;
    trimHat.position.set(0.009, 0.216, -0.010);

    this.stickPivot.add(boot, lowerShaft, gripBody, gripHead, pickleBtn, trimHat);
    this.structureGroup.add(this.stickPivot);

    this.throttleGrip = new THREE.Group();
    this.throttleGrip.position.set(-0.31, -0.36, -0.36);
    for (const lx of [-0.018, 0.018]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.055, 0.016), alloyMat);
      arm.rotation.x = 0.25;
      arm.position.set(lx, -0.02, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.034, 12), bezelMat);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(lx, 0.012, -0.006);
      this.throttleGrip.add(arm, handle);
    }
    this.structureGroup.add(this.throttleGrip);
  }

  public update(
    dt: number,
    visible: boolean,
    state: FlightState,
    inputs: ControlInputs,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    timeSec: number
  ): void {
    this.group.visible = visible;
    this.cockpitFillLight.visible = visible;
    if (!visible) return;

    this.applyAircraftSpec(spec);

    // Animate 3D HOTAS Stick & Dual-Throttle Quadrant!
    const targetPitch = THREE.MathUtils.clamp(state.surfaces.leftStabilator * 0.55 + inputs.pitch * 0.25, -0.34, 0.34);
    const targetRoll = THREE.MathUtils.clamp(-state.surfaces.leftFlaperon * 0.55 - inputs.roll * 0.25, -0.34, 0.34);
    this.stickPivot.rotation.x += (targetPitch - this.stickPivot.rotation.x) * Math.min(1, 18 * dt);
    this.stickPivot.rotation.z += (targetRoll - this.stickPivot.rotation.z) * Math.min(1, 18 * dt);
    this.throttleGrip.position.z = -0.31 - state.throttle * 0.14;

    // Blink Eyebrow Annunciator Warning Lights!
    const blink = Math.floor(timeSec * 6.5) % 2 === 0;
    const incoming = combat.getIncomingMissilesOnPlayer().length > 0;
    const caution = state.stallWarning || state.overGWarning || state.pullUpWarning || state.damage.fireSec > 0 || state.hp < state.maxHp * 0.55;
    this.masterCautionMat.color.setHex(caution && blink ? 0xffaa18 : 0x261c08);
    this.ewWarnMat.color.setHex(
      combat.playerRadarJammedLevel > 0.25
        ? blink
          ? 0xe848ff
          : 0x581466
        : combat.ewMode !== 'STBY'
          ? 0x28d8ff
          : 0x181224
    );
    this.samWarnMat.color.setHex(incoming && blink ? 0xff243c : 0x2b0a0e);

    for (const m of [this.masterCautionMat, this.ewWarnMat, this.samWarnMat]) m.color.multiplyScalar(0.12);

    // Redraw the displays at 20 Hz.
    this.redrawAccum += dt;
    if (this.redrawAccum >= 0.05 && this.mfdCtx) {
      this.redrawAccum = 0;
      this.pages.forEach((page, tile) => {
        drawMfdPage(this.mfdCtx!, tile, page, { state, combat, spec, timeSec });
        this.screenMats[tile].uniforms.uPodOn.value = page === 'TGP' ? 1 : 0;
      });
      this.mfdTexture.needsUpdate = true;
    }
  }

  /** Canopy bow, sills, side consoles and dash for jets whose model has no usable interior. */
  private buildTub(): THREE.Group {
    const g = new THREE.Group();
    const frame = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.6, metalness: 0.3 });
    const panel = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.85, metalness: 0.1 });
    const knob = new THREE.MeshStandardMaterial({ color: 0x58626b, roughness: 0.5, metalness: 0.4 });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const bow = add(new THREE.TorusGeometry(0.5, 0.014, 10, 48, Math.PI), frame, 0, -0.2, -0.78);
    bow.scale.set(1, 1.12, 1.6);
    bow.rotation.x = -0.28;
    add(new THREE.BoxGeometry(1.02, 0.34, 0.03), panel, 0, -0.4, -0.7);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.05, 0.05, 1.5), frame, side * 0.5, -0.2, -0.1);
      add(new THREE.BoxGeometry(0.02, 0.5, 1.5), panel, side * 0.52, -0.46, -0.1);
      add(new THREE.BoxGeometry(0.17, 0.04, 0.95), panel, side * 0.42, -0.47, -0.2);
      const knobs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.007, 0.008, 0.014, 8), knob, 30);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 30; i++) {
        knobs.setMatrixAt(i, m4.makeTranslation(side * 0.42 + ((i % 3) - 1) * 0.042, -0.444, -0.6 + Math.floor(i / 3) * 0.075));
      }
      g.add(knobs);
    }
    return g;
  }

  public cyclePage(tile: 0 | 1 | 2): MfdPageId {
    // Skip pages already on another display.
    let i = MFD_PAGES.indexOf(this.pages[tile]);
    do i = (i + 1) % MFD_PAGES.length;
    while (this.pages.includes(MFD_PAGES[i]));
    this.pages[tile] = MFD_PAGES[i];
    this.redrawAccum = 1;
    return this.pages[tile];
  }

  /** Renders the targeting pod image a few times a second, only while a display shows it. */
  public renderPod(
    dt: number,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    ownship: THREE.Object3D,
    state: FlightState,
    combat: TacticalDirector
  ): void {
    if (!this.group.visible || !this.pages.includes('TGP')) return;
    this.podAccum += dt;
    if (this.podAccum < 0.12) return;
    this.podAccum = 0;
    const cam = this.podCamera;
    alsoSeesGlow(cam);
    cam.position.set(0, -1.6, -3).applyQuaternion(state.quaternion).add(state.position);
    const target = combat.getLockedTarget();
    if (target) {
      cam.lookAt(target.position);
      const span = target.isNaval ? 260 : target.isGround ? 70 : 50;
      const dist = Math.max(200, target.position.distanceTo(cam.position));
      cam.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan(span / dist)), 0.3, 24);
    } else {
      cam.quaternion.copy(state.quaternion);
      cam.fov = 12;
    }
    cam.updateProjectionMatrix();
    const shadows = renderer.shadowMap.autoUpdate;
    const prev = renderer.getRenderTarget();
    const wasVisible = ownship.visible;
    ownship.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.podTarget);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = shadows;
    ownship.visible = wasVisible;
  }
}
