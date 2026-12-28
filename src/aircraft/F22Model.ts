import * as THREE from 'three';
import { daylight, makeHudGlass } from '../world/Conditions';
import { createPropellerDiscs } from './Propellers';
import { drawAfterSky } from '../shaders/GlowPass';
import { addAirframeDetail } from './AirframeDetail';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TacticalDirector } from '../combat/TacticalDirector';
import { createAfterburnerMaterial, createVaporMaterial } from '../shaders/SimShaders';
import { AircraftId, ControlInputs, FlightState } from '../types/sim';
import { PLAYABLE_AIRCRAFT, PlayableAircraftSpec } from './AircraftRegistry';
import { CockpitRig3D } from './CockpitRig3D';
import { createLandingGear } from './LandingGear';

interface LoadedJetEntry {
  group: THREE.Group;
  landingOn: THREE.Object3D[];
  landingOff: THREE.Object3D[];
  canopyMeshes: THREE.Mesh[];
  /** Height of the jet's middle when it stands on its wheels. */
  gearHeightM: number;
}

/** Looking up a jet pipe: dark liner, flame-holder rings and vanes, and a glowing turbine face. */
function turbineTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const c = size / 2;
  const glow = g.createRadialGradient(c, c, 4, c, c, c);
  glow.addColorStop(0, '#6a5a50');
  glow.addColorStop(0.2, '#d8c0a8');
  glow.addColorStop(0.55, '#8a6a55');
  glow.addColorStop(0.8, '#2c211c');
  glow.addColorStop(1, '#070606');
  g.fillStyle = glow;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = 'rgba(6, 5, 5, 0.75)';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * 26, c + Math.sin(a) * 26);
    g.lineTo(c + Math.cos(a) * 92, c + Math.sin(a) * 92);
    g.stroke();
  }
  for (const [r, w] of [[24, 7], [56, 4], [92, 6], [112, 5]]) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class F22Model {
  public readonly root = new THREE.Group();
  public readonly airframeHolder = new THREE.Group();
  public readonly nozzlesHolder = new THREE.Group();
  public readonly cockpitRig = new CockpitRig3D();
  public currentSpec: PlayableAircraftSpec = PLAYABLE_AIRCRAFT.f22;
  public gearDeployed = false;

  private nozzlePivots: THREE.Group[] = [];
  private jetCache = new Map<AircraftId, LoadedJetEntry>();
  private activeEntry: LoadedJetEntry | null = null;

  private abMaterial: THREE.ShaderMaterial;
  private machConeMaterial: THREE.ShaderMaterial;
  private wingVaporMaterial: THREE.ShaderMaterial;
  private engineCoreMat: THREE.MeshBasicMaterial;
  private abPointLight: THREE.PointLight;
  private strobeMat: THREE.MeshBasicMaterial;
  private redNavMesh!: THREE.Mesh;
  private greenNavMesh!: THREE.Mesh;

  public readonly vortexSceneGroup = new THREE.Group();
  private leftTrailPoints: THREE.Vector3[] = [];
  private rightTrailPoints: THREE.Vector3[] = [];
  private leftTrailLine: THREE.Line;
  private rightTrailLine: THREE.Line;
  private readonly maxTrailPts = 56;
  private readonly leftTrailBuf = new Float32Array(56 * 3);
  private readonly rightTrailBuf = new Float32Array(56 * 3);

  constructor() {
    this.abMaterial = createAfterburnerMaterial();
    this.machConeMaterial = createVaporMaterial();
    this.wingVaporMaterial = createVaporMaterial();
    this.engineCoreMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: turbineTexture() });
    this.strobeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.2, 0.15) });

    this.abPointLight = new THREE.PointLight(0xff8c30, 0, 28, 1.5);
    this.abPointLight.position.set(0, 0.2, 8.8);
    this.root.add(this.abPointLight);

    this.root.add(this.airframeHolder, this.nozzlesHolder, this.cockpitRig.group);
    this.buildSharedVaporAndLights();

    const trailMat = new THREE.LineBasicMaterial({
      color: 0xeef6ff,
      transparent: true,
      opacity: 0.44,
    });
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(this.leftTrailBuf, 3));
    lGeo.setDrawRange(0, 0);
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.rightTrailBuf, 3));
    rGeo.setDrawRange(0, 0);

    this.leftTrailLine = new THREE.Line(lGeo, trailMat);
    this.rightTrailLine = new THREE.Line(rGeo, trailMat);
    this.leftTrailLine.frustumCulled = false;
    this.rightTrailLine.frustumCulled = false;
    this.vortexSceneGroup.add(this.leftTrailLine, this.rightTrailLine);
    drawAfterSky(this.leftTrailLine, 0.5);
    drawAfterSky(this.rightTrailLine, 0.5);

    this.setAircraft('f22');
  }

  public setAircraft(id: AircraftId): PlayableAircraftSpec {
    const spec = PLAYABLE_AIRCRAFT[id];
    this.currentSpec = spec;
    this.cockpitRig.applyAircraftSpec(spec);
    this.clearTrails();
    this.rebuildNozzlePlumes(spec);

    this.redNavMesh.position.set(-spec.wingspanHalfM, -0.05, 2.4);
    this.greenNavMesh.position.set(spec.wingspanHalfM, -0.05, 2.4);

    if (this.jetCache.has(id)) {
      this.mountEntry(this.jetCache.get(id)!);
      return spec;
    }

    if (typeof window === 'undefined') return spec;

    const loader = new GLTFLoader();
    loader.load(
      spec.glbUrl,
      (gltf) => {
        const wrapper = new THREE.Group();
        const model = gltf.scene;
        model.scale.setScalar(spec.scale);
        model.rotation.y = Math.PI / 2;
        model.position.set(0, spec.yOffset, spec.zOffset);
        wrapper.add(model);

        addAirframeDetail(model);
        const landingOn: THREE.Object3D[] = [];
        const landingOff: THREE.Object3D[] = [];
        const canopyMeshes: THREE.Mesh[] = [];

        model.traverse((obj) => {
          const nm = (obj.name || '').toLowerCase();
          if (nm.includes('landingon')) {
            landingOn.push(obj);
            obj.visible = this.gearDeployed;
          }
          if (nm.includes('landingoff')) {
            landingOff.push(obj);
            obj.visible = !this.gearDeployed;
          }

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            const parentNm = (mesh.parent?.name || '').toLowerCase();
            const fullNm = `${nm} ${parentNm}`;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              const mName = (m.name || '').toLowerCase();
              const std = m as THREE.MeshStandardMaterial;

              if (fullNm.includes('canopy')) {
                // Only match actual cockpit canopy nodes (never instrGlass wingtip/sensor lenses!)
                const isGoldCanopy =
                  id === 'f22' || id === 'f35' || id === 'j35' || id === 'rafale' || id === 'f16';
                mesh.material = new THREE.MeshPhysicalMaterial({
                  color: new THREE.Color(isGoldCanopy ? 0xd4a048 : 0x9ec5e8),
                  metalness: 0.22,
                  roughness: 0.05,
                  transparent: true,
                  opacity: 0.32,
                  envMapIntensity: 2.6,
                  clearcoat: 1.0,
                  clearcoatRoughness: 0.04,
                  side: THREE.DoubleSide,
                  depthWrite: false,
                });
                mesh.castShadow = false;
                canopyMeshes.push(mesh);
              } else if (/^(skin|glass)_/.test(m.name || '')) {
                // Parts baked by tools/bake already carry their finish and need both faces drawn.
                std.envMapIntensity = 1.5;
                // Paint, not bare metal.
                std.metalness = Math.min(std.metalness, 0.4);
              } else if (mName.includes('glass') || fullNm.includes('instrglass')) {
                mesh.material = new THREE.MeshPhysicalMaterial({
                  color: 0xd8ecff,
                  metalness: 0.1,
                  roughness: 0.08,
                  transparent: true,
                  opacity: 0.42,
                  envMapIntensity: 2.0,
                  depthWrite: false,
                });
                mesh.castShadow = false;
              } else if (mName.includes('hud') || fullNm.includes('hud')) {
                mesh.material = makeHudGlass();
                mesh.castShadow = false;
              } else if (std && std.isMeshStandardMaterial) {
                for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
                  if (tex) {
                    tex.anisotropy = 16;
                    tex.needsUpdate = true;
                  }
                }
                const isCockpitTub = fullNm.includes('cockpit');
                if (isCockpitTub) {
                  // Prevent airframe self-shadowing from blacking out 1st-person UV-textured cockpit details!
                  mesh.castShadow = false;
                  std.envMapIntensity = 2.6;
                  std.roughness = Math.min(std.roughness ?? 0.52, 0.58);
                  std.side = THREE.DoubleSide;
                } else {
                  // Paint, not bare metal: a broad soft highlight.
                  std.envMapIntensity = 1.5;
                  std.metalness = Math.min(std.metalness ?? 0.3, 0.35);
                  std.roughness = Math.max(std.roughness ?? 0.6, 0.9);
                  std.side = THREE.FrontSide;
                }
                std.needsUpdate = true;
              }
            }
          }
        });

        // Some models have wheels of their own, and in some of those that part is empty.
        wrapper.updateMatrixWorld(true);
        const own = new THREE.Box3();
        for (const n of landingOn) n.traverse((o) => own.expandByObject(o));
        let gearHeightM = -own.min.y;
        if (own.isEmpty() || gearHeightM < 1.8) {
          const built = createLandingGear(wrapper, spec.wingspanHalfM);
          built.gear.visible = this.gearDeployed;
          wrapper.add(built.gear);
          landingOn.push(built.gear);
          gearHeightM = built.heightM;
        }

        const entry: LoadedJetEntry = {
          gearHeightM,
          group: wrapper,
          landingOn,
          landingOff,
          canopyMeshes,
        };
        this.jetCache.set(id, entry);
        if (this.currentSpec.id === id) {
          this.mountEntry(entry);
        }
      },
      undefined,
      () => {}
    );

    return spec;
  }

  private mountEntry(entry: LoadedJetEntry): void {
    this.airframeHolder.clear();
    this.airframeHolder.add(entry.group);
    this.activeEntry = entry;
    this.applyGearVisibility();
  }

  private rebuildNozzlePlumes(spec: PlayableAircraftSpec): void {
    this.nozzlesHolder.clear();
    this.nozzlePivots = [];

    for (const nz of spec.nozzles) {
      const pivot = new THREE.Group();
      pivot.position.set(nz.x, nz.y, nz.z);
      const r = nz.radiusScale;

      const coreDisc = new THREE.Mesh(new THREE.CircleGeometry(0.34 * r, 20), this.engineCoreMat);
      coreDisc.position.z = 0.04;
      pivot.add(coreDisc);

      if (spec.afterburnerEnabled) {
        const coneOuter = new THREE.CylinderGeometry(0.40 * r, 0.13 * r, 7.5 * r, 22, 14, true);
        coneOuter.translate(0, 3.75 * r, 0);
        coneOuter.rotateX(Math.PI / 2);
        pivot.add(new THREE.Mesh(coneOuter, this.abMaterial));

        const coneInner = new THREE.CylinderGeometry(0.24 * r, 0.05 * r, 5.2 * r, 18, 10, true);
        coneInner.translate(0, 2.6 * r, 0);
        coneInner.rotateX(Math.PI / 2);
        pivot.add(new THREE.Mesh(coneInner, this.abMaterial));

        for (const angle of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
          const ribGeo = new THREE.PlaneGeometry(0.82 * r, 7.2 * r, 1, 16);
          ribGeo.translate(0, 3.6 * r, 0);
          ribGeo.rotateX(Math.PI / 2);
          const rib = new THREE.Mesh(ribGeo, this.abMaterial);
          rib.rotation.z = angle;
          pivot.add(rib);
        }
      }

      for (const o of pivot.children) if ((o as THREE.Mesh).material === this.abMaterial) drawAfterSky(o, 0.08);
      this.nozzlesHolder.add(pivot);
      this.nozzlePivots.push(pivot);
    }
    for (const [x, y, z] of spec.propellers ?? []) this.nozzlesHolder.add(createPropellerDiscs(x, y, z));
  }

  public get gearHeightM(): number {
    return this.activeEntry?.gearHeightM ?? 2.6;
  }

  public setGear(down: boolean): void {
    if (down === this.gearDeployed) return;
    this.gearDeployed = down;
    this.applyGearVisibility();
  }

  private applyGearVisibility(): void {
    if (!this.activeEntry) return;
    for (const n of this.activeEntry.landingOn) n.visible = this.gearDeployed;
    for (const n of this.activeEntry.landingOff) n.visible = !this.gearDeployed;
  }

  private buildSharedVaporAndLights(): void {
    this.redNavMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.12, 0.12) })
    );
    this.greenNavMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 1.6, 0.35) })
    );
    const dorsalStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.strobeMat);
    dorsalStrobe.position.set(0, 0.9, 2.0);
    this.root.add(this.redNavMesh, this.greenNavMesh, dorsalStrobe);

    const machConeGeo = new THREE.ConeGeometry(6.0, 8.0, 36, 1, true);
    machConeGeo.rotateX(-Math.PI / 2);
    const machCone = new THREE.Mesh(machConeGeo, this.machConeMaterial);
    drawAfterSky(machCone, 0.3);
    machCone.position.set(0, 0.12, 2.0);
    this.root.add(machCone);

    for (const side of [-1, 1] as const) {
      const vapGeo = new THREE.PlaneGeometry(4.0, 4.8, 10, 10);
      vapGeo.rotateX(-Math.PI / 2);
      const vapMesh = new THREE.Mesh(vapGeo, this.wingVaporMaterial);
      drawAfterSky(vapMesh, 0.3);
      vapMesh.position.set(side * 3.1, 0.35, 1.3);
      vapMesh.rotation.y = -side * 0.42;
      this.root.add(vapMesh);
    }
  }

  public update(
    dt: number,
    state: FlightState,
    timeSec: number,
    cockpitView: boolean,
    hoodView: boolean,
    inputs?: ControlInputs,
    combat?: TacticalDirector
  ): void {
    this.root.position.copy(state.position);
    this.root.quaternion.copy(state.quaternion);

    // Keep real artist-textured GLB cockpit, canopy frame, nose cone, canards & wings visible in 1st-person Cockpit View!
    this.airframeHolder.visible = !hoodView && !(cockpitView && this.currentSpec.builtCockpit);
    this.nozzlesHolder.visible = !cockpitView && !hoodView;

    if (this.activeEntry) {
      // At night the instrument lamp would light the glass brighter than the world behind it.
      const targetCanopyOpacity = cockpitView ? 0.085 * daylight.value.g : 0.33;
      for (const cm of this.activeEntry.canopyMeshes) {
        const cMat = cm.material as THREE.MeshPhysicalMaterial;
        if (cMat && cMat.opacity !== targetCanopyOpacity) {
          cMat.opacity = targetCanopyOpacity;
        }
      }
    }

    if (inputs && combat) {
      this.cockpitRig.update(dt, cockpitView, state, inputs, combat, this.currentSpec, timeSec);
    } else {
      this.cockpitRig.group.visible = false;
    }

    const tvcAngle = this.currentSpec.hasThrustVectoring ? -state.surfaces.nozzlePitch : 0;
    for (const p of this.nozzlePivots) {
      p.rotation.x = tvcAngle;
    }

    const abLevel = this.currentSpec.afterburnerEnabled
      ? Math.max(state.afterburner, state.throttle > 0.76 ? (state.throttle - 0.76) * 0.24 : 0.02)
      : 0;
    this.abMaterial.uniforms.uAfterburner.value = abLevel;
    this.abMaterial.uniforms.uTime.value = timeSec;

    const coreHeat = 0.08 + state.throttle * 0.18 + abLevel * 0.55;
    this.engineCoreMat.color.setRGB(
      1.5 * coreHeat + abLevel * 0.85,
      0.62 * coreHeat + abLevel * 0.42,
      0.26 * coreHeat + abLevel * 0.18
    );
    // The scene is exposed for daylight, where raw 0..1 colour burns out to a flat white disc.
    this.engineCoreMat.color.multiplyScalar(0.03 + abLevel * 0.12);
    this.abPointLight.intensity = abLevel * 2.2;

    const strobeOn = (timeSec % 1.2) < 0.06;
    this.strobeMat.visible = strobeOn;
    this.strobeMat.color.setScalar(1.4);

    const transonicProximity = Math.exp(-Math.pow((state.mach - 1.01) / 0.055, 2));
    this.machConeMaterial.uniforms.uIntensity.value =
      state.speedIas > 260 && !cockpitView && !hoodView ? transonicProximity * 0.35 : 0;
    this.machConeMaterial.uniforms.uTime.value = timeSec;

    const alphaDeg = Math.abs(THREE.MathUtils.radToDeg(state.alphaRad));
    const vapeIntensity = THREE.MathUtils.clamp(
      Math.max((alphaDeg - 13) / 14, (state.gLoad - 5.0) / 3.8),
      0,
      1
    );
    this.wingVaporMaterial.uniforms.uIntensity.value =
      state.speedIas > 135 && !cockpitView && !hoodView ? vapeIntensity * 0.32 : 0;
    this.wingVaporMaterial.uniforms.uTime.value = timeSec;

    const showVortex = vapeIntensity > 0.12 && !cockpitView && !hoodView;
    const tipX = this.currentSpec.wingspanHalfM;
    if (showVortex) {
      const leftTip = new THREE.Vector3(-tipX, -0.05, 3.0).applyMatrix4(this.root.matrixWorld);
      const rightTip = new THREE.Vector3(tipX, -0.05, 3.0).applyMatrix4(this.root.matrixWorld);
      this.leftTrailPoints.push(leftTip);
      this.rightTrailPoints.push(rightTip);
      if (this.leftTrailPoints.length > this.maxTrailPts) this.leftTrailPoints.shift();
      if (this.rightTrailPoints.length > this.maxTrailPts) this.rightTrailPoints.shift();
    } else if (this.leftTrailPoints.length > 0) {
      this.leftTrailPoints.shift();
      this.rightTrailPoints.shift();
    }

    const nPts = this.leftTrailPoints.length;
    this.leftTrailLine.visible = nPts > 2;
    this.rightTrailLine.visible = nPts > 2;
    if (nPts > 2) {
      for (let i = 0; i < nPts; i++) {
        const lp = this.leftTrailPoints[i];
        const rp = this.rightTrailPoints[i];
        const o = i * 3;
        this.leftTrailBuf[o] = lp.x;
        this.leftTrailBuf[o + 1] = lp.y;
        this.leftTrailBuf[o + 2] = lp.z;
        this.rightTrailBuf[o] = rp.x;
        this.rightTrailBuf[o + 1] = rp.y;
        this.rightTrailBuf[o + 2] = rp.z;
      }
      this.leftTrailLine.geometry.setDrawRange(0, nPts);
      this.rightTrailLine.geometry.setDrawRange(0, nPts);
      (this.leftTrailLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.rightTrailLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public clearTrails(): void {
    this.leftTrailPoints = [];
    this.rightTrailPoints = [];
  }
}
