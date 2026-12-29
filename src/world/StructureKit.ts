import * as THREE from 'three';
import { BASE_VEHICLES } from './BasePlan';
import { createModelInstance } from './ModelLibrary';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { StructureType } from '../types/sim';
import { createGroundShadow } from '../shaders/SimShaders';

/**
 * Buildings of air bases and industry, put together from parts. Ground level is y = 0 and one unit is a metre.
 * Every part of one material becomes a single mesh, so a whole hangar costs a handful of draw calls.
 */

type Finish = 'steel' | 'wall' | 'concrete' | 'tarmac' | 'dark' | 'white' | 'red' | 'glass' | 'earth' | 'pipe' | 'olive' | 'lamp' | 'yellow' | 'gravel';

/** Metres covered by one repeat of the texture, or 0 for plain paint. */
const TILE_M: Record<Finish, number> = { steel: 6, wall: 8, concrete: 10, tarmac: 14, dark: 0, white: 0, red: 0, glass: 5, earth: 18, pipe: 0, olive: 6, lamp: 0, yellow: 0, gravel: 9 };

let seed = 5;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Draws a brightness picture and turns the same picture into a relief map. */
function texturePair(draw: (g: CanvasRenderingContext2D, n: number) => void, relief: number): { map: THREE.Texture; normalMap: THREE.Texture } | null {
  if (typeof document === 'undefined') return null;
  const n = 512;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  draw(g, n);
  const src = g.getImageData(0, 0, n, n).data;
  const out = new Uint8Array(n * n * 4);
  const at = (x: number, y: number): number => src[(((y + n) % n) * n + ((x + n) % n)) * 4 + 1] / 255;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * relief;
      const dy = (at(x, y - 1) - at(x, y + 1)) * relief;
      const inv = 127.5 / Math.hypot(dx, dy, 1);
      out.set([dx * inv + 127.5, -dy * inv + 127.5, inv + 127.5, 255], (y * n + x) * 4);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.DataTexture(out, n, n);
  normalMap.minFilter = THREE.LinearMipMapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.flipY = true;
  for (const t of [map, normalMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
  }
  return { map, normalMap };
}

const speckle = (g: CanvasRenderingContext2D, n: number, count: number, lo: number, hi: number, alpha: number, size = 2): void => {
  for (let i = 0; i < count; i++) {
    const v = lo + rnd() * (hi - lo);
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * size, 1 + rnd() * size);
  }
};
/** Rain streaks running down from a joint. */
const streaks = (g: CanvasRenderingContext2D, n: number, count: number, tone: string): void => {
  for (let i = 0; i < count; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const l = 40 + rnd() * 190;
    const grad = g.createLinearGradient(0, y, 0, y + l);
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x, y, 1.5 + rnd() * 7, l);
  }
};

const DRAW: Partial<Record<Finish, [(g: CanvasRenderingContext2D, n: number) => void, number]>> = {
  steel: [(g, n) => {
    for (let x = 0; x < n; x++) {
      const v = 196 + Math.sin((x / n) * Math.PI * 2 * 20) * 26;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, 0, 1, n);
    }
    streaks(g, n, 46, 'rgba(92,72,52,0.32)');
    speckle(g, n, 2600, 120, 230, 0.12);
    g.fillStyle = 'rgba(60,60,60,0.5)';
    for (const y of [0, n / 2]) g.fillRect(0, y, n, 2);
  }, 2.2],
  wall: [(g, n) => {
    g.fillStyle = '#d2cec4';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 6000, 150, 235, 0.16);
    streaks(g, n, 34, 'rgba(70,66,58,0.26)');
    g.fillStyle = 'rgba(80,78,72,0.8)';
    for (const y of [0, n / 2]) g.fillRect(0, y, n, 3);
  }, 1.2],
  concrete: [(g, n) => {
    g.fillStyle = '#bdbab2';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 60; i++) {
      const v = 130 + rnd() * 80;
      g.fillStyle = `rgba(${v},${v},${v * 0.97},0.09)`;
      g.beginPath();
      g.ellipse(rnd() * n, rnd() * n, 20 + rnd() * 90, 14 + rnd() * 60, rnd() * 3, 0, 7);
      g.fill();
    }
    speckle(g, n, 9000, 95, 235, 0.16);
    streaks(g, n, 22, 'rgba(48,46,42,0.3)');
    g.strokeStyle = 'rgba(52,50,46,0.75)';
    g.lineWidth = 3;
    for (const p of [0, n / 2]) {
      g.beginPath();
      g.moveTo(0, p);
      g.lineTo(n, p);
      g.moveTo(p, 0);
      g.lineTo(p, n);
      g.stroke();
    }
  }, 1.4],
  tarmac: [(g, n) => {
    g.fillStyle = '#b4b4b2';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 16000, 80, 220, 0.2);
    for (let i = 0; i < 16; i++) {
      g.strokeStyle = 'rgba(30,30,30,0.35)';
      g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath();
      let x = rnd() * n;
      let y = rnd() * n;
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) g.lineTo((x += (rnd() - 0.5) * 90), (y += (rnd() - 0.5) * 90));
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      g.fillStyle = `rgba(20,20,20,${0.05 + rnd() * 0.12})`;
      g.beginPath();
      g.ellipse(rnd() * n, rnd() * n, 8 + rnd() * 30, 8 + rnd() * 22, rnd() * 3, 0, 7);
      g.fill();
    }
  }, 0.8],
  glass: [(g, n) => {
    g.fillStyle = '#7d8b96';
    g.fillRect(0, 0, n, n);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 60 + rnd() * 70;
      g.fillStyle = `rgb(${v * 0.8},${v},${v * 1.15})`;
      g.fillRect(x * 128 + 7, y * 128 + 7, 114, 114);
    }
  }, 0.6],
  earth: [(g, n) => {
    g.fillStyle = '#a9a794';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 16000; i++) {
      const v = 80 + rnd() * 130;
      g.fillStyle = `rgba(${v * 0.92},${v},${v * 0.7},0.3)`;
      g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 2 + rnd() * 6);
    }
  }, 2.6],
};
DRAW.olive = DRAW.steel;
DRAW.gravel = DRAW.earth;

const COLOR: Record<Finish, number> = {
  steel: 0x949ea3, wall: 0xb4b1a6, concrete: 0x878b8e, tarmac: 0x4a4f54, dark: 0x24272a, white: 0xd5d7d4, red: 0x9c2119, glass: 0x5d707c,
  earth: 0x5f6340, pipe: 0x8d9396, olive: 0x5d644c, lamp: 0xffe3b0, yellow: 0xc79a1f, gravel: 0x6d6a55,
};
const materials = new Map<Finish, THREE.Material>();

function material(f: Finish): THREE.Material {
  let m = materials.get(f);
  if (!m) {
    if (f === 'lamp') {
      // Unlit colours are shown at exposure 10, so this is a bright lamp.
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.24, 0.15) });
    } else {
      const draw = DRAW[f];
      const pair = draw ? texturePair(...draw) : null;
      m = new THREE.MeshStandardMaterial({
        color: COLOR[f],
        roughness: f === 'glass' ? 0.12 : f === 'pipe' || f === 'steel' ? 0.52 : f === 'white' || f === 'red' ? 0.6 : 0.92,
        metalness: f === 'glass' ? 0.55 : f === 'pipe' ? 0.6 : f === 'steel' ? 0.35 : 0.03,
        side: f === 'steel' || f === 'olive' ? THREE.DoubleSide : THREE.FrontSide,
        ...(pair ?? {}),
      });
    }
    materials.set(f, m);
  }
  return m;
}

/** Collects parts, then hands them over as one group. */
class Kit {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();
  private readonly extras: THREE.Object3D[] = [];
  private readonly shades: THREE.Box3[] = [];

  public add(f: Finish, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const tile = TILE_M[f];
    if (tile > 0) {
      // Textures are laid on in metres from whichever side a face looks at.
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i += 3) {
        const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2));
        const ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2));
        const az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
        for (let k = i; k < i + 3; k++) {
          uv[k * 2] = (ay > ax && ay > az ? p.getX(k) : ax > az ? p.getZ(k) : p.getX(k)) / tile;
          uv[k * 2 + 1] = (ay > ax && ay > az ? p.getZ(k) : p.getY(k)) / tile;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    } else if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(f);
    if (list) list.push(g);
    else this.parts.set(f, [g]);
    return this;
  }

  /** A box standing on `y`. */
  public box(f: Finish, w: number, h: number, l: number, x: number, y: number, z: number, ry = 0): this {
    return this.add(f, new THREE.BoxGeometry(w, h, l), x, y + h / 2, z, ry);
  }

  /** Paving level with the runway, with a bank of gravel running down to the grass around it. */
  public slab(f: Finish, w: number, l: number, x: number, z: number, top = -0.05): this {
    const run = 3.5;
    const bank = new THREE.Shape([new THREE.Vector2(-w / 2 - run, -0.8), new THREE.Vector2(w / 2 + run, -0.8), new THREE.Vector2(w / 2 + 0.5, top - 0.06), new THREE.Vector2(-w / 2 - 0.5, top - 0.06)]);
    this.add('gravel', new THREE.ExtrudeGeometry(bank, { depth: l + 1, bevelEnabled: false }), x, 0, z - l / 2 - 0.5);
    return this.box(f, w, 0.3, l, x, top - 0.3, z);
  }

  /** An upright cylinder standing on `y`. */
  public post(f: Finish, r: number, h: number, x: number, y: number, z: number, top = r, sides = 20): this {
    return this.add(f, new THREE.CylinderGeometry(top, r, h, sides), x, y + h / 2, z);
  }

  /** A straight pipe or beam between two points. */
  public beam(f: Finish, r: number, a: [number, number, number], b: [number, number, number], sides = 6): this {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return this.add(f, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }

  /** A half-round vault along z, open at both ends, with some thickness. */
  public vault(f: Finish, w: number, h: number, l: number, x: number, y: number, z: number, thick = 0.5): this {
    const shape = new THREE.Shape();
    const n = 28;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI;
      const px = (Math.cos(a) * w) / 2;
      const py = Math.sin(a) ** 0.8 * h;
      if (i) shape.lineTo(px, py);
      else shape.moveTo(px, py);
    }
    for (let i = n; i >= 0; i--) {
      const a = Math.PI - (i / n) * Math.PI;
      shape.lineTo(Math.cos(a) * (w / 2 - thick), Math.sin(a) ** 0.8 * (h - thick));
    }
    return this.add(f, new THREE.ExtrudeGeometry(shape, { depth: l, bevelEnabled: false }), x, y, z - l / 2);
  }

  /** The filled half-round end wall of a vault. */
  public gable(f: Finish, w: number, h: number, thick: number, x: number, y: number, z: number): this {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 28; i++) {
      const a = Math.PI - (i / 28) * Math.PI;
      const px = (Math.cos(a) * w) / 2;
      const py = Math.sin(a) ** 0.8 * h;
      if (i) shape.lineTo(px, py);
      else shape.moveTo(px, py);
    }
    return this.add(f, new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }), x, y, z - thick / 2);
  }

  /** Four legs with cross bracing. */
  public lattice(f: Finish, base: number, top: number, h: number, x: number, y: number, z: number, bays = 5, r = 0.14): this {
    const at = (k: number, i: number): [number, number, number] => {
      const s = (base + ((top - base) * k) / bays) / 2;
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4];
      return [x + c[0] * s, y + (h * k) / bays, z + c[1] * s];
    };
    for (let k = 0; k < bays; k++) for (let i = 0; i < 4; i++) {
      this.beam(f, r, at(k, i), at(k + 1, i), 5);
      this.beam(f, r * 0.6, at(k, i), at(k + 1, i + 1), 4);
      this.beam(f, r * 0.6, at(k + 1, i), at(k + 1, i + 1), 4);
    }
    return this;
  }

  /** Railing around a rectangle. */
  public rail(w: number, l: number, x: number, y: number, z: number): this {
    for (const h of [0.55, 1.1]) for (const s of [-1, 1]) {
      this.box('dark', w, 0.06, 0.06, x, y + h, z + (s * l) / 2);
      this.box('dark', 0.06, 0.06, l, x + (s * w) / 2, y + h, z);
    }
    return this;
  }

  /** Posts and wires of a security fence along a closed loop, with gaps left where `gate` says. */
  public fence(points: Array<[number, number]>, gate?: (x: number, z: number) => boolean): this {
    for (let i = 0; i < points.length; i++) {
      const [ax, az] = points[i];
      const [bx, bz] = points[(i + 1) % points.length];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / 9));
      const ry = Math.atan2(-(bz - az), bx - ax);
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / n;
        const z = az + ((bz - az) * (k + 0.5)) / n;
        if (gate?.(x, z)) continue;
        this.box('concrete', 0.18, 2.9, 0.18, ax + ((bx - ax) * k) / n, 0, az + ((bz - az) * k) / n);
        for (const y of [0.35, 0.9, 1.45, 2, 2.5, 2.8]) this.box('pipe', len / n, 0.035, 0.035, x, y, z, ry);
      }
    }
    return this;
  }

  /** A mast with four lamps. */
  public floodlight(x: number, z: number, h = 18): this {
    this.post('pipe', 0.24, h, x, 0, z, 0.13, 8).box('dark', 3, 0.3, 0.6, x, h, z);
    for (const k of [-1.1, -0.37, 0.37, 1.1]) this.box('lamp', 0.5, 0.36, 0.5, x + k, h - 0.36, z);
    return this;
  }

  /** Takes over the parts of another kit, turned and moved. */
  public merge(other: Kit, x: number, y: number, z: number, ry: number): this {
    for (const [f, list] of other.parts) {
      for (const g of list) {
        g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
        const mine = this.parts.get(f);
        if (mine) mine.push(g);
        else this.parts.set(f, [g]);
      }
    }
    return this;
  }

  public extra(o: THREE.Object3D): this {
    this.extras.push(o);
    return this;
  }

  /** Gives this box a shadow on the ground. */
  public shade(x: number, z: number, w: number, h: number, l: number): this {
    this.shades.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - l / 2), new THREE.Vector3(x + w / 2, h, z + l / 2)));
    return this;
  }

  public build(sun: { value: THREE.Vector3 } | null): THREE.Group {
    const g = new THREE.Group();
    for (const [f, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material(f));
      mesh.castShadow = mesh.receiveShadow = f !== 'lamp';
      g.add(mesh);
    }
    for (const o of this.extras) g.add(o);
    if (sun) for (const b of this.shades) g.add(createGroundShadow(b, sun));
    return g;
  }
}

type Sun = { value: THREE.Vector3 } | null;

/** Two maintenance hangars side by side, doors open towards -x. */
function hangar(k: Kit): void {
  for (const z of [-29, 29]) {
    const w = 48;
    const d = 46;
    // The vault runs along x: build it along z, then turn it.
    const t = new Kit();
    t.vault('steel', w, 16, d, 0, 2.4, 0, 0.45).gable('steel', w - 1, 15.6, 0.4, 0, 2.4, d / 2 - 0.6);
    for (const s of [-1, 1]) t.box('concrete', 0.9, 2.6, d, (s * (w - 0.6)) / 2, 0, 0);
    t.box('concrete', w, 2.6, 0.6, 0, 0, d / 2 - 0.6);
    // Ribs outside, and a lintel over the doors.
    for (let i = 0; i <= 6; i++) t.vault('pipe', w + 0.7, 16.4, 0.5, 0, 2.4, -d / 2 + 0.3 + (i * (d - 0.6)) / 6, 0.6);
    t.gable('steel', w - 1, 15.6, 0.4, 0, 2.4, -d / 2 + 0.6);
    // The door opening is painted as a dark hall, with the sliding leaves pushed to the sides.
    t.box('dark', 31, 9.4, 0.3, 0, 0, -d / 2 + 0.25);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) t.box('steel', 7.6, 9.6, 0.35, s * (17.4 + i * 1.7), 0, -d / 2 - 0.2 - i * 0.45);
    t.box('yellow', 46, 0.5, 0.5, 0, 9.6, -d / 2 - 0.5);
    for (const s of [-12, 0, 12]) t.box('lamp', 1.4, 0.35, 0.3, s, 10.6, -d / 2 - 0.1);
    // Roof vents and a lean-to workshop.
    for (const v of [-14, 0, 14]) t.post('pipe', 0.9, 1.5, 0, 18.1, v, 0.9, 12);
    t.box('wall', 9, 5, 30, -(w / 2 + 4.4), 0, 4).box('glass', 0.2, 1.4, 24, -(w / 2 + 9), 2.4, 4);
    k.merge(t, 0, 0, z, Math.PI / 2);
    k.shade(0, z, d, 16, w);
  }
  k.box('concrete', 56, 0.35, 118, 0, 0, 0);
}

/** Hardened shelters: a wide one for several jets, which is a model, and a low concrete arch for one. */
function shelters(k: Kit): void {
  for (const z of [36]) {
    const t = new Kit();
    t.vault('concrete', 22, 8.4, 34, 0, 0, 0, 1.4);
    t.gable('concrete', 20, 7.6, 0.8, 0, 0, 15.5);
    t.box('dark', 17, 6, 0.3, 0, 0, -10);
    for (const s of [-1, 1]) t.box('concrete', 1.2, 8.8, 8, s * 11.4, 0, -20.5);
    t.box('olive', 9, 6.4, 0.5, -13.5, 0, -17.5).box('olive', 9, 6.4, 0.5, 13.5, 0, -17.5);
    t.box('concrete', 4, 3.6, 5, 8, 0, 18.5);
    k.merge(t, 0, 0, z, Math.PI / 2);
    k.shade(0, z, 34, 8, 22);
  }
  k.shade(0, -18, 32, 9, 56);
}

/** The offices at the foot of the control tower, which is a model. */
function tower(k: Kit): void {
  k.box('wall', 26, 8, 18, 9, 0, 0).box('concrete', 27, 0.7, 19, 9, 8, 0);
  for (const y of [1.6, 5]) k.box('glass', 22, 1.5, 0.2, 9, y, -9.05).box('glass', 22, 1.5, 0.2, 9, y, 9.05).box('glass', 0.2, 1.5, 14, 22.05, y, 0);
  for (const [x, z] of [[4, -4], [13, 4], [18, -2]]) k.box('pipe', 3, 1.4, 2, x, 8.7, z);
  k.shade(9, 0, 26, 8, 18).shade(-11, 0, 10, 46, 10);
}

/** Long-range radar: a building, and a turning array on top of a braced tower. */
function radar(k: Kit): void {
  k.box('concrete', 34, 0.4, 30, 0, 0, 0);
  k.box('wall', 14, 5, 9, 9, 0.4, 8).box('concrete', 15, 0.5, 10, 9, 5.4, 8).box('glass', 9, 1.2, 0.2, 9, 2.6, 3.45);
  k.lattice('pipe', 9, 6.4, 15, -3, 0.4, -2, 4, 0.22).box('concrete', 9, 0.7, 9, -3, 15.4, -2).rail(9, 9, -3, 16.1, -2);
  k.box('olive', 4.4, 2.4, 3, 12, 0.4, -9).box('olive', 4.4, 2.4, 3, 12, 0.4, -4.6);
  const t = new Kit();
  t.post('pipe', 1, 2.6, 0, 0, 0, 0.8).box('dark', 2.6, 1.6, 2.2, 0, 2.2, 0.4);
  // The array: a tilted panel of slotted rows on a truss.
  t.add('olive', new THREE.BoxGeometry(15, 6.6, 0.5), 0, 6.4, -0.6, 0, -0.14);
  for (let i = 0; i < 9; i++) t.add('white', new THREE.BoxGeometry(14.6, 0.34, 0.2), 0, 3.7 + i * 0.68, -0.98 + i * 0.095, 0, -0.14);
  for (const x of [-5.5, 0, 5.5]) t.beam('pipe', 0.12, [x, 8.8, -0.1], [x * 0.3, 3, 2]).beam('pipe', 0.12, [x, 4, -0.2], [x * 0.3, 3, 2]);
  t.box('dark', 9, 0.6, 0.5, 0, 10, -0.2);
  const turning = t.build(null);
  turning.name = 'rotating_radar';
  turning.position.set(-3, 16.1, -2);
  k.extra(turning);
  k.fence([[-17, -15], [17, -15], [17, 15], [-17, 15]]);
  k.shade(9, 8, 14, 5.4, 9).shade(-3, -2, 9, 16, 9);
}

/** The hut and fence of the approach radar, whose tower is a model. */
function radome(k: Kit): void {
  k.box('concrete', 30, 0.35, 18, 3, 0, 0).box('wall', 9, 4, 7, 11, 0.35, 0).box('concrete', 9.6, 0.4, 7.6, 11, 4.35, 0);
  k.fence([[-12, -9], [18, -9], [18, 9], [-12, 9]], (x, z) => z > 8 && Math.abs(x) < 4);
  k.shade(0, 0, 9, 21, 9).shade(11, 0, 9, 4, 7);
}

function tank(k: Kit, x: number, z: number, r: number, h: number, f: Finish = 'white'): void {
  k.post(f, r, h, x, 0, z, r, 40).add(f, new THREE.CylinderGeometry(r * 0.12, r, r * 0.16, 40), x, h + r * 0.08, z);
  for (const y of [0.33, 0.66, 1]) k.add('pipe', new THREE.TorusGeometry(r + 0.05, 0.14, 5, 40), x, h * y, z, 0, Math.PI / 2);
  // A stair that winds round the wall.
  for (let i = 0; i < 22; i++) {
    const a = 0.6 + i * 0.075;
    k.box('dark', 1.1, 0.12, 0.5, x + Math.cos(a) * (r + 0.6), (h * (i + 1)) / 22, z + Math.sin(a) * (r + 0.6), -a);
  }
  k.shade(x, z, r * 1.75, h, r * 1.75);
}

function fuel(k: Kit): void {
  k.box('concrete', 66, 0.3, 66, 0, 0, 0);
  for (const s of [-1, 1]) k.box('concrete', 66, 1.8, 0.7, 0, 0, s * 33).box('concrete', 0.7, 1.8, 66, s * 33, 0, 0);
  for (const [x, z] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) tank(k, x, z, 11.5, 11);
  for (const z of [-1.4, 0, 1.4]) k.beam('pipe', 0.3, [-32, 1, z], [40, 1, z], 8);
  for (const x of [-16, 16]) k.beam('pipe', 0.28, [x, 1, -5], [x, 1, 5], 8);
  k.box('wall', 9, 4.4, 12, 43, 0, 0).box('red', 1.6, 1.4, 1.6, 36, 0, 5).box('red', 1.6, 1.4, 1.6, 36, 0, -5);
}

const AMMO_ROWS = [-48, -16, 16, 48];

/** The road along a row of earth-covered ammunition stores, which are models. */
function ammo(k: Kit): void {
  for (const z of AMMO_ROWS) k.shade(4, z, 26, 6, 18);
  k.box('tarmac', 9, 0.25, 130, -19, 0, 0);
}

/** A hardened headquarters: stepped concrete, blast walls and aerials. */
function command(k: Kit): void {
  k.box('concrete', 78, 0.4, 62, 0, 0, 0);
  k.add('concrete', new THREE.CylinderGeometry(20, 27, 9, 4).rotateY(Math.PI / 4), 0, 4.9, 0);
  k.add('concrete', new THREE.CylinderGeometry(9, 13, 5, 4).rotateY(Math.PI / 4), 0, 11.8, 0);
  for (const s of [-1, 1]) {
    k.box('concrete', 7, 5, 9, s * 19, 0, 0).box('dark', 0.4, 3.4, 4, s * 22.6, 0, 0).box('concrete', 1.4, 5.6, 14, s * 28, 0, 0);
    k.box('dark', 7, 0.5, 0.4, 0, 10.6, s * 9.2);
  }
  k.lattice('pipe', 3.4, 0.9, 30, -25, 0.4, -20, 8, 0.13).box('lamp', 0.5, 0.5, 0.5, -25, 30.5, -20);
  for (const [x, z, r] of [[22, -21, 3.4], [30, -18, 2.4]]) dish(k, x, z, r, 0.4);
  k.box('olive', 7, 3, 3, 24, 0.4, 20).box('olive', 7, 3, 3, 24, 0.4, 25).box('wall', 14, 4.4, 9, -24, 0.4, 20).box('glass', 10, 1.2, 0.2, -24, 2.4, 15.4);
  k.fence([[-39, -31], [39, -31], [39, 31], [-39, 31]], (x, z) => z > 30 && Math.abs(x) < 6);
  k.shade(0, 0, 34, 13, 34).shade(-24, 20, 14, 5, 9);
}

/** A satellite dish pointing up and to the south. */
function dish(k: Kit, x: number, z: number, r: number, y = 0): void {
  k.post('concrete', r * 0.5, 0.8, x, y, z).post('white', r * 0.16, r * 0.9, x, y + 0.8, z, r * 0.12, 12);
  const t = new Kit();
  t.add('white', new THREE.SphereGeometry(r * 1.6, 32, 10, 0, Math.PI * 2, 0, 0.68).rotateX(Math.PI).translate(0, r * 1.6, 0));
  t.add('pipe', new THREE.SphereGeometry(r * 1.63, 32, 10, 0, Math.PI * 2, 0, 0.67).rotateX(Math.PI).translate(0, r * 1.62, 0).scale(1, 0.98, 1));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    t.beam('dark', r * 0.02, [Math.cos(a) * r * 0.9, r * 0.3, Math.sin(a) * r * 0.9], [0, r * 1.05, 0]);
  }
  t.post('dark', r * 0.07, r * 0.16, 0, r * 0.98, 0);
  const g = t.build(null);
  (g.children[0] as THREE.Mesh).material = innerDish();
  g.position.set(x, y + 0.8 + r * 0.95, z);
  g.rotation.set(0.75, 0.25, 0);
  k.extra(g);
}
let dishMat: THREE.Material | null = null;
const innerDish = (): THREE.Material => (dishMat ??= new THREE.MeshStandardMaterial({ color: COLOR.white, roughness: 0.55, side: THREE.DoubleSide }));

/** Satellite ground station. */
function uplink(k: Kit): void {
  k.box('concrete', 96, 0.4, 70, 0, 0, 0);
  dish(k, -30, -12, 10, 0.4);
  dish(k, 0, -14, 8, 0.4);
  dish(k, 25, -14, 6, 0.4);
  k.box('wall', 40, 7, 14, 6, 0.4, 18).box('concrete', 41, 0.6, 15, 6, 7.4, 18);
  for (const y of [1.6, 4.6]) k.box('glass', 34, 1.4, 0.2, 6, y, 10.95);
  k.lattice('pipe', 4, 1, 34, 38, 0.4, 14, 8, 0.14).box('lamp', 0.5, 0.5, 0.5, 38, 34.6, 14);
  k.box('olive', 6, 2.8, 3, -26, 0.4, 20).box('olive', 6, 2.8, 3, -34, 0.4, 20);
  k.fence([[-48, -35], [48, -35], [48, 35], [-48, 35]], (x, z) => z > 34 && Math.abs(x) < 6);
  k.shade(6, 18, 40, 7.6, 14).shade(-30, -12, 14, 16, 14).shade(0, -14, 11, 13, 11).shade(25, -14, 8, 10, 8);
}

/** Nuclear power station: two cooling towers and the switchyard, around a model of the reactor block. */
function power(k: Kit): void {
  k.box('concrete', 230, 0.35, 170, 0, 0, 0);
  const curve: THREE.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const y = i / 22;
    curve.push(new THREE.Vector2(19 * Math.sqrt(1 + ((y - 0.74) / 0.52) ** 2), 4 + y * 84));
  }
  for (const [x, z] of [[-78, -49], [-6, -49]]) {
    const shell = new THREE.LatheGeometry(curve, 48);
    k.add('concrete', shell, x, 0, z);
    k.add('dark', new THREE.CircleGeometry(21, 40).rotateX(-Math.PI / 2), x, 85.4, z);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      k.beam('concrete', 0.5, [x + Math.cos(a) * 34, 0, z + Math.sin(a) * 34], [x + Math.cos(a + 0.13) * 33, 4.6, z + Math.sin(a + 0.13) * 33]);
    }
    k.shade(x, z, 50, 86, 50);
  }
  // Switchyard: transformers under portal frames.
  for (let i = 0; i < 4; i++) {
    const x = 48 + i * 17;
    k.box('olive', 7, 5, 5, x, 0.35, 0).post('pipe', 1, 6, x - 5, 0.35, 0, 1, 12);
    for (const s of [-2, 0, 2]) k.post('red', 0.3, 2.6, x + s, 5.3, 0, 0.18, 8);
    k.lattice('pipe', 1.8, 1, 17, x, 0.35, -18, 5, 0.1).lattice('pipe', 1.8, 1, 17, x, 0.35, 20, 5, 0.1);
    for (const s of [-1.6, 0, 1.6]) k.beam('dark', 0.06, [x + s, 16, -18], [x + s, 16, 20], 4);
  }
  for (const z of [-18, 20]) k.beam('pipe', 0.35, [46, 17, z], [101, 17, z]);
  for (const x of [70, 105]) k.lattice('pipe', 7, 1.6, 42, x, 0.35, -56, 8, 0.2).beam('pipe', 0.22, [x - 9, 34, -56], [x + 9, 34, -56]).beam('pipe', 0.22, [x - 7, 39, -56], [x + 7, 39, -56]);
  k.fence([[-115, -85], [115, -85], [115, 85], [-115, 85]], (x, z) => z > 84 && Math.abs(x) < 7);
  k.shade(-36, 40, 120, 40, 60).shade(-36, 36, 8, 108, 8);
}

/** Refinery: distillation columns, spheres, a tank farm, pipe racks and a flare stack. */
function refinery(k: Kit): void {
  k.box('concrete', 220, 0.35, 180, 0, 0, 0);
  for (const [x, z, r, h] of [[-80, -56, 18, 14], [-36, -56, 18, 14], [-80, -14, 14, 12], [-40, -14, 14, 12], [12, -58, 15, 13], [50, -58, 15, 13]]) tank(k, x, z, r, h, rnd() < 0.4 ? 'steel' : 'white');
  for (const [x, z, r, h] of [[24, 14, 3.4, 48], [36, 14, 2.4, 40], [48, 16, 4, 34], [62, 14, 2, 52], [74, 18, 3, 30]]) {
    k.post('pipe', r, h, x, 0, z, r, 24).add('pipe', new THREE.SphereGeometry(r, 20, 8, 0, 7, 0, Math.PI / 2), x, h, z);
    for (let y = 8; y < h; y += 8) k.add('dark', new THREE.CylinderGeometry(r + 1.3, r + 1.3, 0.25, 20), x, y, z).rail(r * 2 + 2.2, r * 2 + 2.2, x, y, z);
    k.beam('pipe', 0.35, [x + r + 0.5, 1, z], [x + r + 0.5, h - 2, z]);
    k.shade(x, z, r * 1.8, h, r * 1.8);
  }
  for (const x of [-78, -54, -30]) {
    k.add('white', new THREE.SphereGeometry(9, 32, 20), x, 13, 42);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.beam('pipe', 0.4, [x + Math.cos(a) * 8.6, 0, 42 + Math.sin(a) * 8.6], [x + Math.cos(a) * 8.6, 13, 42 + Math.sin(a) * 8.6]);
    }
    k.shade(x, 42, 14, 21, 14);
  }
  // Pipe racks tie it all together.
  for (let i = 0; i < 12; i++) k.box('dark', 0.5, 7, 0.5, -96 + i * 17, 0, 26).box('dark', 0.5, 7, 0.5, -96 + i * 17, 0, 32).box('dark', 0.5, 0.5, 6.5, -96 + i * 17, 6.6, 29);
  for (let i = 0; i < 7; i++) k.beam(i % 3 === 1 ? 'yellow' : 'pipe', 0.28, [-98, 7.4, 26.4 + i * 0.85], [94, 7.4, 26.4 + i * 0.85], 8);
  for (const x of [-60, 24, 48]) for (const s of [0, 1.1]) k.beam('pipe', 0.25, [x + s, 6, 26], [x + s, 6, -40], 8);
  k.box('wall', 30, 9, 14, 66, 0, 58).box('glass', 26, 1.6, 0.2, 66, 5.4, 50.9).box('steel', 26, 12, 18, 20, 0, 60);
  k.lattice('pipe', 5, 1.4, 66, 94, 0, -40, 12, 0.16).post('pipe', 0.6, 70, 94, 0, -40, 0.6, 10);
  k.fence([[-110, -90], [110, -90], [110, 90], [-110, 90]], (x, z) => z > 89 && Math.abs(x) < 7);
  k.shade(66, 58, 30, 9, 14).shade(20, 60, 26, 12, 18);
}

/** Missile silo: a hatch on rails in a guarded field, with its launch control building. */
function silo(k: Kit): void {
  k.box('tarmac', 90, 0.3, 90, 0, 0, 0).box('concrete', 26, 0.7, 34, 0, 0, 2);
  k.add('concrete', new THREE.CylinderGeometry(5.4, 6.4, 1.6, 40, 1, true), 0, 1.4, 0).add('concrete', new THREE.RingGeometry(3.6, 5.4, 40).rotateX(-Math.PI / 2), 0, 2.2, 0);
  k.add('dark', new THREE.CircleGeometry(3.6, 32).rotateX(-Math.PI / 2), 0, 1.2, 0);
  k.add('olive', new THREE.CylinderGeometry(4.6, 5, 1.8, 8), 0, 2.4, 11.5);
  for (const x of [-3.2, 3.2]) k.box('pipe', 0.5, 0.5, 24, x, 1.4, 6);
  k.box('concrete', 14, 5, 10, -28, 0, -22).add('earth', new THREE.SphereGeometry(1, 24, 10, 0, 7, 0, Math.PI / 2).scale(15, 6.6, 11), -30, 0, -26).box('olive', 3, 3, 0.3, -28, 0, -16.9);
  k.lattice('pipe', 3, 0.8, 28, 30, 0, -28, 8, 0.12).box('lamp', 0.5, 0.5, 0.5, 30, 28.2, -28);
  for (const [x, z] of [[-40, 40], [40, 40], [40, -40], [-40, -40]]) k.floodlight(x, z, 14);
  dish(k, 26, 26, 2.6);
  k.box('olive', 3, 3, 9, 22, 0, 6);
  k.fence([[-45, -45], [45, -45], [45, 45], [-45, 45]], (x, z) => z > 44 && Math.abs(x) < 6);
  k.shade(-28, -22, 14, 5, 10).shade(0, 11.5, 9, 3.4, 9);
}

/** A silo that has not fired: the same field with its hatch shut, which is a model. */
function silo_shut(k: Kit): void {
  k.box('tarmac', 90, 0.3, 90, 0, 0, 0);
  k.post('concrete', 29, 0.55, 0, 0, 0, 28.6, 48);
  k.box('concrete', 14, 5, 10, -30, 0, -26).add('earth', new THREE.SphereGeometry(1, 24, 10, 0, 7, 0, Math.PI / 2).scale(14, 6.6, 11), -31, 0, -31).box('olive', 3, 3, 0.3, -30, 0, -20.9);
  k.lattice('pipe', 3, 0.8, 28, 32, 0, -30, 8, 0.12).box('lamp', 0.5, 0.5, 0.5, 32, 28.2, -30);
  for (const [x, z] of [[-40, 40], [40, 40], [40, -40], [-40, -40]]) k.floodlight(x, z, 14);
  dish(k, 34, 32, 2.6);
  k.fence([[-45, -45], [45, -45], [45, 45], [-45, 45]], (x, z) => z > 44 && Math.abs(x) < 6);
  k.shade(-30, -26, 14, 5, 10);
}

/** The mouth of a complex dug into a hill: two blast doors in a concrete face, air shafts on top. */
function underground(k: Kit): void {
  const hill = new THREE.SphereGeometry(1, 60, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = hill.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const bump = 1 + 0.09 * Math.sin(x * 7 + z * 3) * Math.cos(z * 6 - x * 2) + 0.05 * Math.sin(x * 17 + z * 13);
    p.setXYZ(i, x * 92 * (1 + (bump - 1) * 0.5), Math.max(0, y * 36 * bump), z * 64);
  }
  hill.computeVertexNormals();
  k.add('earth', hill, 0, 0, 46);
  k.box('concrete', 74, 17, 9, 0, 0, -22);
  for (const s of [-1, 1]) {
    k.box('dark', 13, 9.6, 0.6, s * 17, 0, -26.6).box('olive', 6.4, 9.4, 0.9, s * 17 - 3.3, 0, -27).box('olive', 6.4, 9.4, 0.9, s * 17 + 3.3, 0, -27.3);
    k.box('yellow', 15, 0.7, 0.8, s * 17, 9.8, -26.9);
    for (const e of [-1, 1]) k.box('concrete', 2.2, 12, 20, s * 17 + e * 9.4, 0, -33);
    k.add('concrete', new THREE.BoxGeometry(24, 9, 2), s * 48, 4, -26, s * 0.5);
    k.box('lamp', 1.6, 0.4, 0.4, s * 17, 11.4, -26.6);
    k.post('concrete', 2.6, 6, s * 30, 28, 34, 2.6, 16).add('dark', new THREE.CylinderGeometry(3.2, 3.2, 1, 16), s * 30, 34.4, 34);
    // Watchtowers by the gate.
    k.lattice('pipe', 3, 2.4, 9, s * 52, 0, -72, 3, 0.12).box('olive', 3.6, 2.6, 3.6, s * 52, 9, -72).box('dark', 4.4, 0.3, 4.4, s * 52, 11.6, -72);
  }
  k.box('tarmac', 60, 0.3, 62, 0, 0, -58).box('tarmac', 9, 0.3, 50, 0, 0, -110);
  k.lattice('pipe', 3, 0.8, 22, 0, 34, 40, 6, 0.12);
  k.box('olive', 3, 3, 9, -20, 0.3, -52, 0.3).box('olive', 3, 3, 9, 24, 0.3, -60, -0.2).box('wall', 12, 4, 7, 40, 0, -52);
  k.fence([[-58, -86], [58, -86], [66, -20], [-66, -20]], (x, z) => (z < -84 && Math.abs(x) < 7) || z > -22);
  k.shade(0, -22, 74, 17, 9);
}

/** Fire station, crew rooms and offices. */
function offices(k: Kit): void {
  k.box('wall', 44, 9, 15, 0, 0, -24).box('concrete', 45, 0.6, 16, 0, 9, -24);
  for (const y of [1.8, 5.6]) for (const s of [-1, 1]) k.box('glass', 38, 1.7, 0.2, 0, y, -24 + s * 7.6);
  k.box('red', 34, 7, 14, 0, 0, 10).box('concrete', 35, 0.6, 15, 0, 7, 10);
  for (const x of [-11, 0, 11]) k.box('white', 8, 5.2, 0.3, x, 0, 2.9);
  k.box('steel', 30, 6, 12, 0, 0, 40).box('concrete', 60, 0.3, 90, 0, 0, 4);
  for (const [x, z] of [[-14, -24], [2, -26], [13, -22]]) k.box('pipe', 3, 1.3, 2.2, x, 9.6, z);
  k.shade(0, -24, 44, 9, 15).shade(0, 10, 34, 7, 14).shade(0, 40, 30, 6, 12);
}

const BUILD: Record<StructureType | 'shelters' | 'radome' | 'offices' | 'silo_shut', (k: Kit) => void> = {
  hangar, tower, radar, fuel, ammo, command, power, refinery, uplink, silo, underground, shelters, radome, offices, silo_shut,
};
export type BuildingType = keyof typeof BUILD | 'workshop';

/** Models that stand among the parts built here: name, x, y, z, turn in degrees and scale. */
const MODELS: Partial<Record<keyof typeof BUILD, Array<[name: string, x: number, y: number, z: number, turnDeg: number, scale?: number]>>> = {
  shelters: [['shelter', 0, 0, -18, 90]],
  tower: [['control_tower', -11, 0, 0, 0]],
  radome: [['radar_tower', 0, 0.35, 0, 0]],
  ammo: AMMO_ROWS.map((z) => ['ammo_store', 3, 0, z, 90]),
  power: [['reactor', -36, 0.35, 35, 180, 0.75], ['substation', 62, 0.35, 48, 0], ['substation', 88, 0.35, 48, 0], ['guardhouse', 74, 0.35, 70, 180]],
  silo_shut: [['silo_field', -2.7, 0, -6.3, 0]],
  underground: [['tent', -34, 0.3, -66, 90], ['tent', -34, 0.3, -74, 90], ['guardhouse', 42, 0, -66, 90]],
};
/** What a model turns into when it is hit, where someone has made that too. */
const RUINS: Record<string, string> = { ammo_store: 'ammo_store_ruin' };

/** Models share their geometry, so a second copy costs next to nothing to make. */
const made = new Map<keyof typeof BUILD, THREE.Group>();

export function createStructure(type: BuildingType, sun: Sun): THREE.Group {
  if (type === 'workshop') return createModelInstance('units/workshop');
  let g = made.get(type);
  if (!g) {
    const k = new Kit();
    BUILD[type](k);
    g = k.build(sun);
    // The shaders of the painted shadows need the sun, which tests do not have.
    if (sun) made.set(type, g);
  }
  const copy = g.clone(true);
  // Added to each copy, because a copy made while a model still loads would never get it.
  for (const [name, x, y, z, turnDeg, scale] of MODELS[type] ?? []) {
    const m = createModelInstance(`units/${name}`);
    m.position.set(x, y, z);
    m.rotation.y = THREE.MathUtils.degToRad(turnDeg);
    m.scale.setScalar(scale ?? 1);
    m.userData.ruin = RUINS[name];
    copy.add(m);
  }
  return copy;
}

/** Width, height and length of what stands about a base, for its painted shadow. */
const SHADOW_SIZE: Record<string, [number, number, number]> = { fuel_truck: [2.5, 3, 14.8], tug: [2.1, 1.2, 4.6], tent: [4.2, 2.6, 7.2], guardhouse: [21, 6, 10], substation: [11, 4, 6.6], ammo_stack: [20, 1.8, 15] };

/** Lamp masts, taxiways, roads and the fence of an air base, in the base's own frame. */
export function createBaseGrounds(sun: Sun): THREE.Group {
  const k = new Kit();
  // Taxiway along the whole runway, with links at both ends and in the middle.
  k.slab('tarmac', 22, 1900, 104, 0);
  for (const z of [-938, -520, 330, 640, 938]) k.slab('tarmac', 70, 24, 60, z);
  k.slab('concrete', 100, 690, 165, -80, -0.06);
  k.box('yellow', 0.4, 0.05, 1880, 104, -0.04, 0);
  for (const z of [-938, -520, 330, 640, 938]) k.box('yellow', 76, 0.05, 0.4, 66, -0.04, z);
  for (const z of [-352, -222, -92, 30]) k.box('yellow', 56, 0.05, 0.4, 132, -0.04, z);
  for (let z = -920; z <= 920; z += 60) for (const x of [92.4, 115.6]) k.box('dark', 0.3, 0.4, 0.3, x, 0, z);
  // Service road on the far side.
  k.slab('tarmac', 9, 900, -140, -20, -0.4).slab('tarmac', 46, 9, -117, 100, -0.42);
  // The trucks themselves are models, but their shadows are painted with the rest.
  for (const [model, x, z, turn] of BASE_VEHICLES) {
    const [wide, high, long] = SHADOW_SIZE[model] ?? [2.5, 3, 8.4];
    const across = Math.abs(Math.sin(turn)) > 0.7;
    k.shade(x, z, across ? long : wide, high, across ? wide : long);
  }
  for (const z of [-390, -230, -70, 90, 240]) k.floodlight(124, z, 22);
  for (const z of [30, 200, 340]) k.floodlight(-100, z, 22);
  for (const [x, z] of [[200, 330], [200, -470], [-228, 420], [-228, -620]]) k.floodlight(x, z, 14);
  // Blast walls between parked jets.
  for (const z of [-160, 0, 160]) for (let i = 0; i < 6; i++) k.box('concrete', 3.6, 3, 1, 56 + i * 4, 0, z);
  // Windsock.
  k.post('pipe', 0.14, 9, -52, 0, -600, 0.1, 8).add('red', new THREE.CylinderGeometry(0.3, 0.7, 4, 14, 1, true).rotateZ(Math.PI / 2), -49.8, 8.6, -600);
  k.fence([[-238, -700], [-60, -1050], [150, -1050], [238, -700], [238, 700], [150, 1050], [-60, 1050], [-238, 700]], (x, z) => Math.abs(z) > 1040 && Math.abs(x) < 60);
  return k.build(sun);
}

const NOISE_GLSL = /* glsl */ `
  float rh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float rn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Burnt concrete and steel, torn off along a ragged line above the ground. */
function charredMaterial(groundM: number, heightM: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTorn = { value: new THREE.Vector2(groundM, heightM) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTorn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 tornAt = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ntornAt = instanceMatrix * tornAt;\n#endif\nvTorn = (modelMatrix * tornAt).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTorn;\nuniform vec2 uTorn;\n${NOISE_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float up = vTorn.y - uTorn.x;
        float big = rn(vTorn.xz * 0.055);
        float teeth = rn(vTorn.xz * 0.8 + vTorn.y * 0.35) * 0.6 + rn(vTorn.xz * 2.7) * 0.4;
        if (up > 0.8 + uTorn.y * (big * big * 1.05) + (teeth - 0.5) * 3.4) discard;
        float soot = smoothstep(0.25, 0.75, rn(vTorn.xz * 0.11 + 7.0) * 0.6 + rn(vTorn.xz * 0.45 + vTorn.y * 0.3) * 0.4);
        diffuseColor.rgb = mix(vec3(0.075, 0.067, 0.058), vec3(0.012, 0.011, 0.010), soot) * (0.7 + 0.6 * teeth);`
      );
  };
  m.customProgramCacheKey = () => 'charred';
  return m;
}

/** What is left of a building after the strike: walls broken off at different heights, all of it burnt, and rubble around them. */
export function ruin(building: THREE.Object3D, radiusM: number, groundM: number, heightM: number): void {
  const charred = charredMaterial(groundM, heightM);
  for (const part of [...building.children]) {
    if (!part.userData.ruin) continue;
    part.clear();
    const left = createModelInstance(`units/${part.userData.ruin}`);
    left.position.copy(part.position);
    left.quaternion.copy(part.quaternion);
    building.parent?.add(left);
    left.position.add(building.position);
  }
  building.traverse((o) => {
    if (o.name === 'rotating_radar') o.visible = false;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name !== 'ground_shadow') m.material = charred;
    if (m.name === 'ground_shadow') {
      m.visible = false;
      m.userData = { gone: true };
    }
  });
  const count = Math.round(110 + radiusM * 3);
  const rocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), count);
  const at = new THREE.Matrix4();
  const tone = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * radiusM * 1.05;
    // A few slabs, many lumps.
    const s = rnd() < 0.15 ? 4 + rnd() * 5 : 0.7 + rnd() * 2.6;
    at.compose(new THREE.Vector3(Math.cos(a) * r, s * 0.16, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.1, rnd() * 6, (rnd() - 0.5) * 1.1)), new THREE.Vector3(s, s * 0.35, s * (0.5 + rnd() * 0.7)));
    rocks.setMatrixAt(i, at);
    rocks.setColorAt(i, tone.setScalar(0.02 + rnd() * rnd() * 0.2));
  }
  rocks.position.copy(building.position);
  building.parent?.add(rocks);
}
