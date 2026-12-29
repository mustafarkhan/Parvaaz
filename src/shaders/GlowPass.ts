import * as THREE from 'three';
import { Pass } from 'postprocessing';

/** Objects on this layer are skipped by the main pass and drawn after the sky and clouds. */
const GLOW_LAYER = 2;

const shared = {
  uGlowOn: { value: 0 },
  uGlowDepth: { value: null as THREE.Texture | null },
  uGlowClouds: { value: null as THREE.Texture | null },
  uGlowCloudDistance: { value: null as THREE.Texture | null },
  uGlowSize: { value: new THREE.Vector2(1, 1) },
  uGlowNearFar: { value: new THREE.Vector2(1, 1000) },
};

const SEEN = /* glsl */ `
  uniform float uGlowOn;
  uniform sampler2D uGlowDepth;
  uniform sampler2D uGlowClouds;
  uniform sampler2D uGlowCloudDistance;
  uniform vec2 uGlowSize;
  uniform vec2 uGlowNearFar;
  float glowDistance(float d) {
    return uGlowNearFar.x * uGlowNearFar.y / (uGlowNearFar.y - d * (uGlowNearFar.y - uGlowNearFar.x));
  }
  /** Loss to clouds in front and to the air on the way. lit is the share of the cloud that the light gets through. */
  float glowAir(float mine, float lit) {
    if (mine <= 90.0) return 1.0;
    vec2 at = gl_FragCoord.xy / uGlowSize;
    float cloud = texture2D(uGlowClouds, at).a;
    float front = texture2D(uGlowCloudDistance, at).r;
    return (1.0 - (1.0 - lit) * cloud * smoothstep(0.85, 1.15, mine / max(front, 1.0))) * exp(-mine / 45000.0);
  }
  /**
   * For puffs of any size. A large one is a ball and not a sheet of paper, so the ground cuts into it gradually.
   * Pure light also shines over the ground around it, so only what stands up in front of it can hide it.
   * mid is its middle and here this pixel of it, both as the camera sees them.
   */
  float glowSeenBall(float size, float light, vec3 mid, vec3 here) {
    if (uGlowOn < 0.5) return 1.0;
    float mine = -mid.z;
    float d = texture2D(uGlowDepth, gl_FragCoord.xy / uGlowSize).r;
    float scene = d >= 1.0 ? 1e7 : glowDistance(d);
    float large = smoothstep(15.0, 60.0, size);
    float seen = smoothstep(-mix(0.06, 0.35 * size, large), mix(3.0, 0.15 * size, large), scene - mine + mine * 0.0004);
    vec3 up = viewMatrix[1].xyz;
    float above = dot(here * (scene / mine) - mid, up);
    float open = light * smoothstep(40.0, 90.0, size) * (1.0 - smoothstep(0.03 * size, 0.2 * size, above)) * smoothstep(-2.5 * size, -1.2 * size, above);
    // A flash as large as its distance lights up the overcast in front of it.
    float lit = light * smoothstep(40.0, 90.0, size) * (1.0 - smoothstep(2.5, 5.0, mine / size));
    return max(seen, open) * glowAir(mine, lit);
  }
  float glowSeen(float soft) {
    if (uGlowOn < 0.5) return 1.0;
    vec2 at = gl_FragCoord.xy / uGlowSize;
    float mine = glowDistance(gl_FragCoord.z);
    float d = texture2D(uGlowDepth, at).r;
    float seen = d >= 1.0 ? 1.0 : smoothstep(-0.02 * soft, soft, glowDistance(d) - mine + mine * 0.0004);
    return seen * glowAir(mine, 0.0);
  }
`;

/**
 * The sky and clouds are painted over every pixel that has no depth, which erased smoke, flames and trails seen
 * against them. This moves an object to a pass that runs afterwards and hides it behind solid things by hand.
 * `soft` is the distance in metres over which it fades where it meets a surface, or shader code that says how much of it shows.
 */
export function drawAfterSky(object: THREE.Object3D, soft: number | string): void {
  object.layers.set(GLOW_LAYER);
  const mat = (object as THREE.Mesh).material as THREE.Material;
  if (mat.userData.afterSky) return;
  mat.userData.afterSky = true;
  const premultiplied = mat.blending === THREE.CustomBlending;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    const f = sh.fragmentShader;
    const start = f.indexOf('void main()');
    const end = f.lastIndexOf('}');
    const fade = `gl_FragColor${premultiplied ? '' : '.a'} *= ${typeof soft === 'number' ? `glowSeen(${soft.toFixed(3)})` : soft};\n`;
    sh.fragmentShader = f.slice(0, start) + SEEN + f.slice(start, end) + fade + f.slice(end);
  };
  mat.customProgramCacheKey = () => `after-sky-${soft}-${premultiplied}`;
}

const SCENE = /* glsl */ `
  uniform float uGlowOn;
  uniform sampler2D uGlowDepth;
  uniform sampler2D uGlowClouds;
  uniform sampler2D uGlowCloudDistance;
  uniform vec2 uGlowSize;
  uniform vec2 uGlowNearFar;
  float glowDistance(float d) {
    return uGlowNearFar.x * uGlowNearFar.y / (uGlowNearFar.y - d * (uGlowNearFar.y - uGlowNearFar.x));
  }
  /** Metres to the solid thing behind this pixel, measured straight ahead. */
  float sceneDistance() {
    if (uGlowOn < 0.5) return 1e7;
    float d = texture2D(uGlowDepth, gl_FragCoord.xy / uGlowSize).r;
    return d >= 1.0 ? 1e7 : glowDistance(d);
  }
  float cloudInFront(float mine) {
    if (uGlowOn < 0.5) return 0.0;
    vec2 at = gl_FragCoord.xy / uGlowSize;
    return texture2D(uGlowClouds, at).a * smoothstep(0.85, 1.15, mine / max(texture2D(uGlowCloudDistance, at).r, 1.0));
  }
`;

/** Like drawAfterSky, for volumes that work out for themselves where the ground cuts them off. */
export function readsSceneDepth(object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>): void {
  object.layers.set(GLOW_LAYER);
  Object.assign(object.material.uniforms, shared);
  object.material.fragmentShader = SCENE + object.material.fragmentShader;
}

export interface CloudBuffers {
  colour: THREE.Texture | null;
  distance: THREE.Texture | null;
}

export class GlowPass extends Pass {
  private readonly view = new THREE.Scene();
  private readonly nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);

  constructor(
    private readonly objects: THREE.Object3D[],
    private readonly eye: THREE.PerspectiveCamera,
    private readonly clouds: () => CloudBuffers
  ) {
    super('GlowPass');
    this.needsSwap = false;
    this.needsDepthTexture = true;
    this.view.matrixWorldAutoUpdate = false;
    this.nothing.needsUpdate = true;
  }

  public override setDepthTexture(texture: THREE.Texture): void {
    shared.uGlowDepth.value = texture;
  }

  public override setSize(width: number, height: number): void {
    shared.uGlowSize.value.set(width, height);
  }

  public override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void {
    // Borrow the objects without taking them away from their real parents.
    this.view.children = this.objects.flatMap((o) => this.visibleGlow(o));
    if (!this.view.children.length) return;
    const { colour, distance } = this.clouds();
    shared.uGlowClouds.value = colour ?? this.nothing;
    shared.uGlowCloudDistance.value = distance ?? this.nothing;
    shared.uGlowNearFar.value.set(this.eye.near, this.eye.far);
    shared.uGlowOn.value = 1;
    const mask = this.eye.layers.mask;
    const shadows = renderer.shadowMap.autoUpdate;
    this.eye.layers.set(GLOW_LAYER);
    renderer.shadowMap.autoUpdate = false;
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(inputBuffer);
    renderer.clearDepth();
    renderer.render(this.view, this.eye);
    renderer.autoClear = clears;
    this.eye.layers.mask = mask;
    renderer.shadowMap.autoUpdate = shadows;
    shared.uGlowOn.value = 0;
    this.view.children = [];
  }

  private visibleGlow(root: THREE.Object3D): THREE.Object3D[] {
    for (let o: THREE.Object3D | null = root; o; o = o.parent) if (!o.visible) return [];
    const found: THREE.Object3D[] = [];
    root.traverseVisible((o) => {
      // Children are listed one by one, so only leaves may be borrowed.
      if (o.layers.mask === 1 << GLOW_LAYER && !o.children.length) found.push(o);
    });
    return found;
  }
}

/** For cameras other than the player's, which have no sky pass to wait for. */
export function alsoSeesGlow(camera: THREE.Camera): void {
  camera.layers.enable(GLOW_LAYER);
}
