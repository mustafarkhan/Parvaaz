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

/** Slope in red and blue, sky openness in green, and direct sun (written by `castTerrainShadows`) in alpha. */
function buildNormals(h: Float32Array): Uint8Array<ArrayBuffer> {
  const open = skyOpenness(h);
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
      out[i + 1] = open[z * N + x] * 255;
      out[i + 2] = dz * inv + 127.5;
      out[i + 3] = 255;
    }
  }
  return out;
}

/** How much sky a spot sees, from its height against the average around it at three scales. */
function skyOpenness(h: Float32Array): Float32Array {
  const out = new Float32Array(N * N).fill(1);
  // Running sums make each box average cost the same at any size.
  const sum = new Float64Array((N + 1) * (N + 1));
  for (let z = 0; z < N; z++) {
    let row = 0;
    for (let x = 0; x < N; x++) {
      row += h[z * N + x];
      sum[(z + 1) * (N + 1) + x + 1] = sum[z * (N + 1) + x + 1] + row;
    }
  }
  for (const r of [2, 8, 28]) {
    for (let z = 0; z < N; z++) {
      const z0 = Math.max(0, z - r);
      const z1 = Math.min(N, z + r + 1);
      for (let x = 0; x < N; x++) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(N, x + r + 1);
        const mean =
          (sum[z1 * (N + 1) + x1] - sum[z0 * (N + 1) + x1] - sum[z1 * (N + 1) + x0] + sum[z0 * (N + 1) + x0]) /
          ((z1 - z0) * (x1 - x0));
        const pit = (mean - h[z * N + x]) / (r * STEP);
        out[z * N + x] *= Math.min(1, Math.max(0.45, 1 - 1.6 * pit));
      }
    }
  }
  return out;
}

/**
 * Shadows that mountains throw across the landscape. The shadow's upper edge is carried away from the sun one
 * row at a time, falling with the sun's slope, so one sweep covers the whole map.
 */
export function castTerrainShadows(t: RealTerrain, sun: THREE.Vector3): void {
  const h = t.heights;
  const data = t.normalTexture.image.data as Uint8Array;
  const alongX = Math.abs(sun.x) > Math.abs(sun.z);
  const major = alongX ? sun.x : sun.z;
  const drift = (alongX ? sun.z : sun.x) / Math.abs(major);
  const drop = (sun.y / Math.abs(major)) * STEP;
  const first = major > 0 ? N - 1 : 0;
  const step = major > 0 ? -1 : 1;
  let edge = new Float32Array(N).fill(-1e6);
  let next = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const m = first + step * k;
    for (let c = 0; c < N; c++) {
      const from = Math.min(N - 1.001, Math.max(0, c + drift));
      const i0 = Math.floor(from);
      const f = from - i0;
      const shade = edge[i0] * (1 - f) + edge[i0 + 1] * f - drop;
      const i = alongX ? c * N + m : m * N + c;
      const lit = 1 - Math.min(1, Math.max(0, (shade - h[i] - 8) / 45));
      data[i * 4 + 3] = lit * 255;
      next[c] = Math.max(h[i], shade);
    }
    [edge, next] = [next, edge];
  }
  t.normalTexture.needsUpdate = true;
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
