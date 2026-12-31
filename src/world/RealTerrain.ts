import * as THREE from 'three';
import { BlocId, TheaterId } from '../types/sim';
import { battleLayout, BattleLayout, isWarTheater, levelGround } from './BattleLayout';
import { REAL_TERRAIN_SAMPLES, REAL_TERRAIN_SIZE_M } from './TerrainGrid';

/**
 * Measured elevation and satellite imagery for a theatre, covering a 64 km square centred on the origin.
 * Built by tools/bake/bake_terrain.py. Past the edge the data repeats mirrored, so the ground never ends in a wall.
 */
export { REAL_TERRAIN_SIZE_M, REAL_TERRAIN_SAMPLES };

export interface RealTerrain {
  layout: BattleLayout;
  heights: Float32Array;
  heightTexture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  landTexture: THREE.Texture;
}

type Key = TheaterId | `${TheaterId}:swapped`;
const loaded = new Map<Key, RealTerrain>();
const pending = new Map<Key, Promise<void>>();

/** Which country the player flies for decides which end of a border theatre is home, and which buildings stand where. */
let swapped = false;
export function flyFrom(side: BlocId): void {
  swapped = side === 'pakistan';
}
const keyOf = (id: TheaterId): Key => (swapped && isWarTheater(id) ? `${id}:swapped` : id);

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

/**
 * Brings back the hard ridges that 31 m data and spline lookup round off. First it turns heights into spline
 * weights, so the surface passes through every measured height. Then steep ground gets crags that run downhill.
 * `layered` rock also steps back in ledges, like the sandstone walls of Zion. Lakes, valleys and beaches are left exactly as measured.
 */
export function sharpenHeights(h: Float32Array, layered = false): void {
  const fine = splineWeightsFor(h);
  const noise = new Float32Array(256 * 256);
  let seed = 7;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed / 4294967296;
  }
  const value = (x: number, z: number): number => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    let f = x - ix;
    let t = z - iz;
    f = f * f * (3 - 2 * f);
    t = t * t * (3 - 2 * t);
    const x0 = ix & 255;
    const x1 = (ix + 1) & 255;
    const r0 = (iz & 255) * 256;
    const r1 = ((iz + 1) & 255) * 256;
    const a = noise[r0 + x0] + (noise[r0 + x1] - noise[r0 + x0]) * f;
    const b = noise[r1 + x0] + (noise[r1 + x1] - noise[r1 + x0]) * f;
    return a + (b - a) * t;
  };
  const src = h.slice();
  for (let z = 2; z < N - 2; z++) {
    for (let x = 2; x < N - 2; x++) {
      const i = z * N + x;
      const dx = (src[i + 2] - src[i - 2]) / (4 * STEP);
      const dz = (src[i + 2 * N] - src[i - 2 * N]) / (4 * STEP);
      const slope = Math.hypot(dx, dz);
      if (slope < 0.25) continue;
      let steep = Math.min(1, (slope - 0.25) / 0.65);
      steep *= steep * (3 - 2 * steep);
      // Bending the pattern keeps the ribs from looking like a repeating stamp.
      const bend = value(x * 0.09, z * 0.09) * 2.4;
      const big = 1 - Math.abs(value(x * 0.17 + bend, z * 0.17 - bend) * 2 - 1);
      const small = 1 - Math.abs(value(x * 0.39 - bend, z * 0.39 + 31) * 2 - 1);
      h[i] += (fine[i] - src[i]) * Math.min(1, steep * 3) + steep * ((big - 0.5) * 62 + (small - 0.5) * 32);
      if (layered) {
        const bed = h[i] / 74 + bend * 0.25;
        const f = bed - Math.floor(bed);
        const step = Math.min(1, Math.max(0, (f - 0.45) / 0.4));
        h[i] += (step * step * (3 - 2 * step) - f) * 74 * 0.75 * steep;
      }
    }
  }
}

/** Standard recursive filter that inverts the cubic B-spline's smoothing, first along rows, then along columns. */
function splineWeightsFor(h: Float32Array): Float32Array {
  const pole = Math.sqrt(3) - 2;
  const c = Float32Array.from(h, (v) => v * 36);
  const pass = (start: number, step: number): void => {
    let v = c[start] / (1 - pole);
    c[start] = v;
    for (let k = 1; k < N; k++) c[start + k * step] = v = c[start + k * step] + pole * v;
    v = (-pole / (1 - pole)) * c[start + (N - 1) * step];
    c[start + (N - 1) * step] = v;
    for (let k = N - 2; k >= 0; k--) c[start + k * step] = v = pole * (v - c[start + k * step]);
  };
  for (let z = 0; z < N; z++) pass(z * N, 1);
  for (let x = 0; x < N; x++) pass(x, N);
  return c;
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
  return loaded.get(keyOf(id));
}

/** Turns the packed file into the ground the game uses: sharp ridges, and level land under both sides' bases. */
export function prepareHeights(id: TheaterId, bytes: Uint8Array, waterLevelM: number, otherSide = false): { heights: Float32Array; layout: BattleLayout } {
  const heights = decodeHeights(bytes);
  sharpenHeights(heights, id === 'canyon');
  const layout = battleLayout(id, (x, z) => sampleHeights(heights, x, z), waterLevelM, otherSide);
  levelGround(heights, layout, (x, z) => sampleHeights(heights, x, z), waterLevelM);
  return { heights, layout };
}

export interface GroundRequest {
  id: TheaterId;
  waterLevelM: number;
  otherSide: boolean;
}

interface Ground {
  heights: Float32Array;
  normals: Uint8Array<ArrayBuffer>;
  layout: BattleLayout;
}

export async function fetchGround({ id, waterLevelM, otherSide }: GroundRequest): Promise<Ground> {
  const res = await fetch(`/terrain/${id}.height`);
  if (!res.ok || !res.body) throw new Error(`/terrain/${id}.height: HTTP ${res.status}`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { heights, layout } = prepareHeights(id, new Uint8Array(raw), waterLevelM, otherSide);
  return { heights, normals: buildNormals(heights), layout };
}

/** The same in a second thread, so that the game does not stand still meanwhile. */
function groundAside(request: GroundRequest): Promise<Ground> {
  return new Promise<Ground>((resolve, reject) => {
    const worker = new Worker(new URL('./TerrainWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ ground?: Ground; error?: string }>): void => {
      worker.terminate();
      if (e.data.ground) resolve(e.data.ground);
      else reject(new Error(e.data.error));
    };
    worker.onerror = (e): void => {
      worker.terminate();
      reject(new Error(e.message));
    };
    worker.postMessage(request);
  }).catch((err) => {
    console.warn('The ground is prepared without a second thread.', err);
    return fetchGround(request);
  });
}

export function loadRealTerrain(id: TheaterId, waterLevelM: number): Promise<void> {
  const key = keyOf(id);
  const otherSide = key !== id;
  const running = pending.get(key);
  if (running) return running;
  const job = (async () => {
    const [{ heights, normals, layout }, landTexture] = await Promise.all([
      groundAside({ id, waterLevelM, otherSide }),
      new THREE.TextureLoader().loadAsync(`/terrain/${id}.jpg`),
    ]);
    const heightTexture = new THREE.DataTexture(heights as Float32Array<ArrayBuffer>, N, N, THREE.RedFormat, THREE.FloatType);
    heightTexture.needsUpdate = true;

    const normalTexture = new THREE.DataTexture(normals, N, N);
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
    loaded.set(key, { layout, heights, heightTexture, normalTexture, landTexture });
  })();
  pending.set(key, job);
  // A failed download may be tried again; the generated landscape stands in meanwhile.
  job.catch(() => pending.delete(key));
  return job;
}
