import * as THREE from 'three';
import { TheaterId } from '../types/sim';

/**
 * Measured elevation and satellite imagery for a theatre, covering a 64 km square centred on the origin.
 * Built by tools/bake/bake_terrain.py. Past the edge the data repeats mirrored, so the ground never ends in a wall.
 */
export const REAL_TERRAIN_SIZE_M = 64000;
export const REAL_TERRAIN_SAMPLES = 2048;

export interface RealTerrain {
  heights: Float32Array;
  heightTexture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  landTexture: THREE.Texture;
}

const loaded = new Map<TheaterId, RealTerrain>();
const pending = new Map<TheaterId, Promise<void>>();

const N = REAL_TERRAIN_SAMPLES;
const STEP = REAL_TERRAIN_SIZE_M / N;

function mirror(i: number): number {
  const p = ((i % (2 * N)) + 2 * N) % (2 * N);
  return p < N ? p : 2 * N - 1 - p;
}

/** Undoes the bake's packing: low bytes, then high bytes, of row-delta uint16 tenths of a metre. */
export function decodeHeights(bytes: Uint8Array): Float32Array {
  const count = N * N;
  if (bytes.length !== count * 2) throw new Error(`Height data must hold ${count * 2} bytes, got ${bytes.length}`);
  const out = new Float32Array(count);
  for (let z = 0; z < N; z++) {
    let v = 0;
    for (let i = z * N; i < (z + 1) * N; i++) {
      v = (v + bytes[i] + (bytes[count + i] << 8)) & 0xffff;
      out[i] = v * 0.1;
    }
  }
  return out;
}

/** Cubic B-spline lookup. Must match `realElevation` in SimShaders.ts so jets collide with what is drawn. */
export function sampleHeights(h: Float32Array, x: number, z: number): number {
  const gx = x / STEP + N / 2 - 0.5;
  const gz = z / STEP + N / 2 - 0.5;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const f = gx - ix;
  const t = gz - iz;
  const fx = [(1 - f) ** 3, 3 * f ** 3 - 6 * f * f + 4, -3 * f ** 3 + 3 * f * f + 3 * f + 1, f ** 3];
  const fz = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
  let sum = 0;
  for (let j = 0; j < 4; j++) {
    const row = mirror(iz - 1 + j) * N;
    let r = 0;
    for (let i = 0; i < 4; i++) r += h[row + mirror(ix - 1 + i)] * fx[i];
    sum += r * fz[j];
  }
  return sum / 36;
}

function buildNormals(h: Float32Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(N * N * 4);
  for (let z = 0; z < N; z++) {
    const up = Math.max(0, z - 1) * N;
    const down = Math.min(N - 1, z + 1) * N;
    for (let x = 0; x < N; x++) {
      const dx = h[z * N + Math.max(0, x - 1)] - h[z * N + Math.min(N - 1, x + 1)];
      const dz = h[up + x] - h[down + x];
      const inv = 127.5 / Math.hypot(dx, 2 * STEP, dz);
      const i = (z * N + x) * 4;
      out[i] = dx * inv + 127.5;
      out[i + 1] = 2 * STEP * inv + 127.5;
      out[i + 2] = dz * inv + 127.5;
      out[i + 3] = 255;
    }
  }
  return out;
}

export function getRealTerrain(id: TheaterId): RealTerrain | undefined {
  return loaded.get(id);
}

export function loadRealTerrain(id: TheaterId): Promise<void> {
  const running = pending.get(id);
  if (running) return running;
  const job = (async () => {
    const [res, landTexture] = await Promise.all([
      fetch(`/terrain/${id}.height`),
      new THREE.TextureLoader().loadAsync(`/terrain/${id}.jpg`),
    ]);
    if (!res.ok || !res.body) throw new Error(`/terrain/${id}.height: HTTP ${res.status}`);
    const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const heights = decodeHeights(new Uint8Array(raw));

    const heightTexture = new THREE.DataTexture(heights as Float32Array<ArrayBuffer>, N, N, THREE.RedFormat, THREE.FloatType);
    heightTexture.needsUpdate = true;

    const normalTexture = new THREE.DataTexture(buildNormals(heights), N, N);
    landTexture.colorSpace = THREE.SRGBColorSpace;
    landTexture.flipY = false;
    for (const tex of [normalTexture, landTexture]) {
      tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
    }
    loaded.set(id, { heights, heightTexture, normalTexture, landTexture });
  })();
  pending.set(id, job);
  // A failed download may be tried again; the generated landscape stands in meanwhile.
  job.catch(() => pending.delete(id));
  return job;
}
