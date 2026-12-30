import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Every 3D model of the game comes through here. Models are fetched a few at a time, and their pictures are handed to the
 * graphics card one by one before the model appears, because a whole model at once would stop the game for a moment.
 */
const AT_ONCE = 5;

interface Job {
  first: boolean;
  run: () => Promise<void>;
}

let renderer: THREE.WebGLRenderer | null = null;
let build: ((root: THREE.Object3D) => Promise<unknown>) | null = null;
let hurried = true;
const waiting: Job[] = [];
let running = 0;
let asked = 0;
let done = 0;
const listeners = new Set<() => void>();

function next(): void {
  while (running < AT_ONCE && waiting.length) {
    const at = waiting.findIndex((j) => j.first);
    const [job] = waiting.splice(Math.max(0, at), 1);
    running++;
    void job.run().finally(() => {
      running--;
      done++;
      next();
      for (const l of [...listeners]) l();
    });
  }
}

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function picturesOf(root: THREE.Object3D): Set<THREE.Texture> {
  const found = new Set<THREE.Texture>();
  root.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture && (v as THREE.Texture).image) found.add(v as THREE.Texture);
    }
  });
  return found;
}

/** Pixels handed over in one go during a flight. */
const STRIP_PX = 256 * 1024;

/** Hands a picture to the graphics card in strips, with the game going on in between. */
async function uploadInStrips(gl: THREE.WebGLRenderer, t: THREE.Texture): Promise<void> {
  const { width, height } = t.image as { width: number; height: number };
  const rows = Math.max(16, Math.floor(STRIP_PX / width));
  const sizes = t.generateMipmaps;
  t.source.dataReady = false;
  gl.initTexture(t);
  t.source.dataReady = true;
  for (let y = 0; y < height; y += rows) {
    const to = Math.min(height, y + rows);
    // The smaller sizes of the picture are made from the finished one.
    t.generateMipmaps = sizes && to === height;
    gl.copyTextureToTexture(t, t, new THREE.Box2(new THREE.Vector2(0, y), new THREE.Vector2(width, to)), new THREE.Vector2(0, y));
    t.generateMipmaps = sizes;
    await pause(16);
  }
}

async function upload(root: THREE.Object3D): Promise<void> {
  if (!renderer) return;
  for (const t of picturesOf(root)) {
    const { width = 0, height = 0 } = t.image as { width?: number; height?: number };
    if (hurried || !(t.image instanceof ImageBitmap) || t.flipY || width * height <= STRIP_PX) {
      renderer.initTexture(t);
      await pause(hurried ? 0 : 16);
    } else await uploadInStrips(renderer, t);
  }
  // Without this the game would stand still when a new kind of material is drawn for the first time.
  if (build) await Promise.race([build(root), pause(3000)]).catch(() => undefined);
}

const loadNow = GLTFLoader.prototype.load;
GLTFLoader.prototype.load = function (this: GLTFLoader, url, onLoad, onProgress, onError): void {
  this.setMeshoptDecoder(MeshoptDecoder);
  asked++;
  waiting.push({
    // Jets are what the player looks at first. They are the models outside the folders of units and weapons.
    first: !/\/(units|weapons)\//.test(url),
    run: () =>
      new Promise<void>((finish) => {
        loadNow.call(
          this,
          url,
          (gltf) => {
            void upload(gltf.scene)
              .then(() => onLoad(gltf))
              .catch((err) => (onError ? onError(err) : console.error(url, err)))
              .finally(finish);
          },
          onProgress,
          (err) => {
            onError?.(err);
            finish();
          }
        );
      }),
  });
  next();
};

/** `buildMaterials` prepares the materials of a model in the background for the picture they are drawn into. */
export function setModelRenderer(r: THREE.WebGLRenderer, buildMaterials: (root: THREE.Object3D) => Promise<unknown>): void {
  renderer = r;
  build = buildMaterials;
}

/** In flight a smooth picture matters more than a model that appears a moment sooner. */
export function hurryModels(on: boolean): void {
  hurried = on;
}

/** Resolves when every model asked for so far is ready, or after the given time. `progress` gets 0 to 1. */
export async function modelsReady(limitMs: number, progress: (share: number) => void): Promise<void> {
  const from = done;
  const until = performance.now() + limitMs;
  // The mission that was just set up has asked for its models by now, and those can ask for more.
  while (asked > done && performance.now() < until) {
    progress((done - from) / Math.max(1, asked - from));
    await new Promise<void>((r) => {
      const l = (): void => {
        listeners.delete(l);
        r();
      };
      listeners.add(l);
      setTimeout(l, 500);
    });
  }
  progress(1);
}
