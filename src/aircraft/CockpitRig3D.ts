import * as THREE from 'three';
import { PlayableAircraftSpec } from './AircraftRegistry';
import { TacticalDirector } from '../combat/TacticalDirector';
import { CockpitStyle, ControlInputs, FlightState } from '../types/sim';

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
  private readonly cockpitFillLight: THREE.PointLight;
  private stickPivot = new THREE.Group();
  private throttleGrip = new THREE.Group();
  private masterCautionMat: THREE.MeshBasicMaterial;
  private ewWarnMat: THREE.MeshBasicMaterial;
  private samWarnMat: THREE.MeshBasicMaterial;

  private mfdCanvas: HTMLCanvasElement | null = null;
  private mfdCtx: CanvasRenderingContext2D | null = null;
  private mfdTexture: THREE.Texture;
  private mfdScreenMat: THREE.MeshBasicMaterial;
  private mfdGlassMat: THREE.MeshPhysicalMaterial;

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
      this.mfdCanvas.width = 1024;
      this.mfdCanvas.height = 342;
      this.mfdCtx = this.mfdCanvas.getContext('2d');
      const cTex = new THREE.CanvasTexture(this.mfdCanvas);
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.anisotropy = 16;
      this.mfdTexture = cTex;
    } else {
      this.mfdTexture = new THREE.DataTexture(new Uint8Array([8, 24, 32, 255]), 1, 1);
    }

    this.mfdScreenMat = new THREE.MeshBasicMaterial({
      map: this.mfdTexture,
      toneMapped: false,
    });

    this.mfdGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.07,
      roughness: 0.04,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    });

    this.group.add(this.structureGroup);
    this.applyAircraftSpec({
      cockpitStyle: 'panoramic_5gen',
      cockpitEye: [0, 0.91, -5.62],
    } as PlayableAircraftSpec);
  }

  public applyAircraftSpec(spec: PlayableAircraftSpec): void {
    this.group.position.set(spec.cockpitEye[0], spec.cockpitEye[1], spec.cockpitEye[2]);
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
    const hudGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x42ffa8),
      transparent: true,
      opacity: 0.10,
      roughness: 0.03,
      metalness: 0.1,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Sleek Sculpted Anti-Glare Coaming Brow (frames top of instrument panel without hiding GLB cockpit consoles!)
    const browArch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.34, 0.24, 24, 1, false, -Math.PI * 0.46, Math.PI * 0.92),
      coamingMat
    );
    browArch.rotation.z = Math.PI / 2;
    browArch.rotation.y = Math.PI / 2;
    browArch.scale.set(1.12, 0.36, 1.0);
    browArch.position.set(0, -0.235, -0.58);
    this.structureGroup.add(browArch);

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
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mfdScreenMat);
      scr.position.z = 0.009;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mfdGlassMat);
      glass.position.z = 0.010;
      pcdGroup.add(frame, scr, glass);
      addBezelButtons(pcdGroup, w, h, 8);

      // Backup Standby EFD mini bezel above center PCD
      const ufc = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.036, 0.018), alloyMat);
      ufc.position.set(0, 0.114, 0.01);
      pcdGroup.add(ufc);

      this.structureGroup.add(pcdGroup);
    } else {
      const makeMfd = (x: number, y: number, z: number, rotY: number, u0: number, u1: number, w = 0.162, h = 0.146) => {
        const mfdGroup = new THREE.Group();
        mfdGroup.position.set(x, y, z);
        mfdGroup.rotation.set(-0.20, rotY, 0);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.022, h + 0.022, 0.016), bezelMat);
        const geo = new THREE.PlaneGeometry(w, h);
        const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uvAttr.count; i++) {
          const u = uvAttr.getX(i);
          uvAttr.setX(i, u0 + u * (u1 - u0));
        }
        uvAttr.needsUpdate = true;

        const scr = new THREE.Mesh(geo, this.mfdScreenMat);
        scr.position.z = 0.009;
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mfdGlassMat);
        glass.position.z = 0.010;

        mfdGroup.add(frame, scr, glass);
        addBezelButtons(mfdGroup, w, h, 5);
        this.structureGroup.add(mfdGroup);
      };

      makeMfd(-0.185, -0.242, -0.568, 0.16, 0.0, 0.3333);
      makeMfd(0.0, -0.288, -0.580, 0.0, 0.3333, 0.6666, 0.152, 0.136);
      makeMfd(0.185, -0.242, -0.568, -0.16, 0.6666, 1.0);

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
    const caution = state.stallWarning || state.overGWarning || state.pullUpWarning || state.hp < state.maxHp * 0.55;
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

    // Redraw High-DPI 1024x342 Live Avionics CanvasTexture at 20 Hz!
    this.redrawAccum += dt;
    if (this.redrawAccum >= 0.05 && this.mfdCtx) {
      this.redrawAccum = 0;
      this.renderLiveMfds(this.mfdCtx, state, combat, spec, timeSec);
      this.mfdTexture.needsUpdate = true;
    }
  }

  private renderLiveMfds(
    ctx: CanvasRenderingContext2D,
    state: FlightState,
    combat: TacticalDirector,
    spec: PlayableAircraftSpec,
    timeSec: number
  ): void {
    const W = 1024;
    const H = 342;
    const PW = W / 3; // 341.33 px per MFD page

    // Deep anti-reflective OLED avionics background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#04101a');
    bgGrad.addColorStop(1, '#02070c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const green = '#3dff9b';
    const cyan = '#58ebff';
    const amber = '#ffbe3d';
    const red = '#ff3b52';
    const magenta = '#e458ff';

    ctx.strokeStyle = 'rgba(88, 235, 255, 0.36)';
    ctx.lineWidth = 2;
    for (let p = 0; p < 3; p++) {
      ctx.strokeRect(p * PW + 4, 4, PW - 8, H - 8);
    }

    // ==================== LEFT MFD: LINK-16 BATTLESPACE TSD ====================
    ctx.save();
    ctx.beginPath();
    ctx.rect(6, 6, PW - 12, H - 12);
    ctx.clip();

    ctx.fillStyle = cyan;
    ctx.font = 'bold 14px monospace';
    ctx.fillText('TSD // LINK-16 C4ISR 36KM', 16, 24);

    const tcx = PW * 0.5;
    const tcy = 186;
    const tr = 128;
    const rangeM = 36000;

    ctx.strokeStyle = 'rgba(88, 235, 255, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(tcx, tcy, tr, 0, Math.PI * 2);
    ctx.arc(tcx, tcy, tr * 0.66, 0, Math.PI * 2);
    ctx.arc(tcx, tcy, tr * 0.33, 0, Math.PI * 2);
    ctx.stroke();

    // Compass Cardinal Ticks on TSD Rose
    const hdgRad = THREE.MathUtils.degToRad(state.headingDeg);
    ctx.fillStyle = 'rgba(158, 214, 240, 0.75)';
    ctx.font = 'bold 11px monospace';
    for (const [lbl, deg] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
      const a = THREE.MathUtils.degToRad(deg) - hdgRad;
      ctx.fillText(lbl, tcx + Math.sin(a) * (tr + 10) - 4, tcy - Math.cos(a) * (tr + 10) + 4);
    }

    const btPx = Math.min(tr, (combat.burnThroughRangeM / rangeM) * tr);
    ctx.strokeStyle = combat.ewMode === 'ECCM_BURN' ? 'rgba(61, 255, 155, 0.55)' : 'rgba(88, 235, 255, 0.18)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(tcx, tcy, btPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const cosH = Math.cos(hdgRad);
    const sinH = Math.sin(hdgRad);
    const toTsd = (wx: number, wz: number) => {
      const dx = wx - state.position.x;
      const dz = wz - state.position.z;
      return {
        x: tcx + ((dx * cosH + dz * sinH) / rangeM) * tr,
        y: tcy + ((-dx * sinH + dz * cosH) / rangeM) * tr,
      };
    };

    for (const brgDeg of combat.activeJammerBearingsDeg) {
      const relRad = THREE.MathUtils.degToRad(brgDeg - state.headingDeg);
      ctx.strokeStyle = 'rgba(228, 88, 255, 0.45)';
      ctx.lineWidth = 1.8;
      for (const dAng of [-0.06, 0, 0.06]) {
        const a = relRad + dAng;
        ctx.beginPath();
        ctx.moveTo(tcx + Math.sin(a) * btPx, tcy - Math.cos(a) * btPx);
        ctx.lineTo(tcx + Math.sin(a) * tr, tcy - Math.cos(a) * tr);
        ctx.stroke();
      }
    }

    for (const v of combat.vectors) {
      if (!v.alive) continue;
      const pt = toTsd(v.position.x, v.position.z);
      if (v.kind === 'sam') {
        const sr = (combat.getEffectiveAdsRangeM(v) / rangeM) * tr;
        ctx.strokeStyle = v.faction === 'friendly' ? 'rgba(88, 235, 255, 0.28)' : 'rgba(255, 59, 82, 0.38)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, sr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle =
        v.faction === 'friendly' ? cyan : v.kind === 'ew_jammer' ? magenta : v.isGround ? amber : red;
      ctx.fillRect(pt.x - 4, pt.y - 4, 8, 8);
      if (v.awacsPriorityTarget) {
        ctx.strokeStyle = amber;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(pt.x - 8, pt.y - 8, 16, 16);
      }
    }

    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(tcx, tcy - 8);
    ctx.lineTo(tcx + 6, tcy + 6);
    ctx.lineTo(tcx - 6, tcy + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = green;
    ctx.font = '12px monospace';
    ctx.fillText(`HDG ${String(Math.round(state.headingDeg)).padStart(3, '0')}°  M ${state.mach.toFixed(2)}  G ${state.gLoad.toFixed(1)}`, 16, H - 14);
    ctx.restore();

    // ==================== CENTER MFD: SMS ARMORY & EW RF WATERFALL ====================
    const ox = PW;
    ctx.fillStyle = cyan;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`SMS // ${spec.shortName} & EW SUITE`, ox + 16, 24);

    const jx = ox + 84;
    const jy = 114;
    ctx.save();
    ctx.strokeStyle = green;
    ctx.fillStyle = 'rgba(61, 255, 155, 0.16)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    spec.hudPlanform.forEach(([px, py], i) => {
      const sx = jx + px * 50;
      const sy = jy + py * 50;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.font = 'bold 14px monospace';
    const wRows: Array<[string, number, boolean]> = [
      [combat.customLoadout.slot1, combat.aim120Count, combat.selectedWeapon === 'AIM120'],
      [combat.customLoadout.slot2, combat.aim9xCount, combat.selectedWeapon === 'AIM9X'],
      [combat.customLoadout.slot3, combat.agm65Count, combat.selectedWeapon === 'AGM65'],
      [combat.customLoadout.slot4, combat.agm88Count, combat.selectedWeapon === 'AGM88'],
    ];
    wRows.forEach(([lbl, cnt, act], idx) => {
      const ry = 62 + idx * 29;
      if (act) {
        ctx.fillStyle = 'rgba(61, 255, 155, 0.16)';
        ctx.fillRect(ox + 148, ry - 15, 174, 21);
      }
      ctx.fillStyle = act ? green : '#a6cde2';
      ctx.fillText(`${act ? '>' : ' '} ${lbl.slice(0, 10).padEnd(10, ' ')} x${cnt}`, ox + 152, ry);
    });

    ctx.fillStyle = combat.ewMode === 'ECM_JAM' ? magenta : combat.ewMode === 'ECCM_BURN' ? green : cyan;
    ctx.fillText(`EW [J]: ${combat.ewMode} (${Math.round(combat.ewCapacitor)}%)`, ox + 16, 206);

    ctx.strokeStyle = 'rgba(88, 235, 255, 0.28)';
    ctx.strokeRect(ox + 16, 218, PW - 32, 66);
    for (let b = 0; b < 32; b++) {
      const bx = ox + 21 + b * 9.4;
      const jamPeak = combat.playerRadarJammedLevel * Math.abs(Math.sin(timeSec * 9 + b * 0.7));
      const ecmPeak = combat.ewMode === 'ECM_JAM' ? 0.58 * Math.abs(Math.cos(timeSec * 12 + b)) : 0.14;
      const hBar = Math.min(58, 6 + (jamPeak * 38 + ecmPeak * 30));
      ctx.fillStyle = jamPeak > 0.3 ? magenta : combat.ewMode === 'ECM_JAM' ? cyan : green;
      ctx.fillRect(bx, 281 - hBar, 6, hBar);
    }

    ctx.fillStyle = amber;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `RPM ${Math.round(state.engineRpm * 100)}%  A/B ${Math.round(state.afterburner * 100)}%  FUEL ${Math.round(state.fuelKg)}KG`,
      ox + 16,
      H - 14
    );

    // ==================== RIGHT MFD: AESA RADAR B-SCOPE + ADI HORIZON ====================
    const rx = PW * 2;
    ctx.fillStyle = green;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`${spec.radarName.slice(0, 24)}`, rx + 16, 24);

    const bx0 = rx + 24;
    const by0 = 40;
    const bw = PW - 48;
    const bh = 258;
    ctx.strokeStyle = 'rgba(61, 255, 155, 0.35)';
    ctx.strokeRect(bx0, by0, bw, bh);

    ctx.strokeStyle = 'rgba(61, 255, 155, 0.14)';
    for (let g = 1; g < 4; g++) {
      ctx.beginPath();
      ctx.moveTo(bx0, by0 + (bh * g) / 4);
      ctx.lineTo(bx0 + bw, by0 + (bh * g) / 4);
      ctx.moveTo(bx0 + (bw * g) / 4, by0);
      ctx.lineTo(bx0 + (bw * g) / 4, by0 + bh);
      ctx.stroke();
    }

    // Artificial Horizon Pitch/Roll Reference Bar overlaid lightly in B-Scope center
    const bcx = bx0 + bw * 0.5;
    const bcy = by0 + bh * 0.5 + THREE.MathUtils.clamp(state.pitchDeg * 1.4, -70, 70);
    ctx.save();
    ctx.translate(bcx, bcy);
    ctx.rotate(THREE.MathUtils.degToRad(-state.rollDeg));
    ctx.strokeStyle = 'rgba(88, 235, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.lineTo(-16, 0);
    ctx.moveTo(16, 0);
    ctx.lineTo(58, 0);
    ctx.stroke();
    ctx.restore();

    const sweepX = bx0 + (Math.sin(timeSec * 3.4) * 0.5 + 0.5) * bw;
    ctx.strokeStyle = 'rgba(61, 255, 155, 0.50)';
    ctx.beginPath();
    ctx.moveTo(sweepX, by0);
    ctx.lineTo(sweepX, by0 + bh);
    ctx.stroke();

    for (const brgDeg of combat.activeJammerBearingsDeg) {
      const relAz = ((brgDeg - state.headingDeg + 540) % 360) - 180;
      if (Math.abs(relAz) <= 65) {
        const jColX = bx0 + ((relAz + 65) / 130) * bw;
        ctx.fillStyle = 'rgba(228, 88, 255, 0.25)';
        const btY = by0 + bh - Math.min(bh, (combat.burnThroughRangeM / 36000) * bh);
        ctx.fillRect(jColX - 10, by0, 20, Math.max(0, btY - by0));
      }
    }

    for (const v of combat.vectors) {
      if (!v.alive || v.faction === 'friendly') continue;
      const dx = v.position.x - state.position.x;
      const dz = v.position.z - state.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 36000) continue;
      const brg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const relAz = ((brg - state.headingDeg + 540) % 360) - 180;
      if (Math.abs(relAz) > 65) continue;

      const px = bx0 + ((relAz + 65) / 130) * bw;
      const py = by0 + bh - (dist / 36000) * bh;
      const isLocked = combat.lockedTargetId === v.id;

      ctx.fillStyle = isLocked ? '#ffffff' : v.kind === 'ew_jammer' ? magenta : v.isGround ? amber : green;
      ctx.fillRect(px - 5, py - 4, 10, 8);
      if (isLocked) {
        ctx.strokeStyle = red;
        ctx.lineWidth = 2;
        ctx.strokeRect(px - 10, py - 9, 20, 18);
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${Math.round((v.position.y * 3.28) / 1000)}K`, px + 12, py + 4);
      }
    }

    ctx.fillStyle = combat.playerRadarJammedLevel > 0.3 ? magenta : green;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      combat.playerRadarJammedLevel > 0.3
        ? `DRFM JAMMED // BT ${(combat.burnThroughRangeM / 1000).toFixed(1)}KM`
        : `AESA CLEAN // BT ${(combat.burnThroughRangeM / 1000).toFixed(1)}KM`,
      bx0,
      H - 14
    );
  }
}
