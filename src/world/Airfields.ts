import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BASE_PLAN } from './BasePlan';
import { Runway, RunwaySpec } from './Runway';

/** Half the runway's length and width in metres. */
export const BASE_RUNWAY = { halfX: 29, halfZ: 975 };

/** The flight deck of the American carrier, measured from its model. The bow points north. */
const US_DECK: Array<[number, number]> = [
  [-15.3, -165], [16.5, -165], [20.3, -90], [38.5, -66.5], [38.5, 150], [22.6, 152], [21.7, 165],
  [-14.5, 165], [-16, 142], [-36, 137], [-37, -12], [-41, -23], [-41.4, -57], [-19.7, -87],
];
/** The Liaoning's deck. The bow curves up into a ski-jump. */
const CN_DECK: Array<[number, number]> = [
  [-11, -151], [13.9, -151], [19.7, -58], [28.9, -55], [31, -29], [31, 108], [20.3, 116], [20.3, 146],
  [-15.9, 150], [-23.2, 108], [-33.9, 99], [-33.9, -46], [-15, -55.6],
];

/**
 * `headingDeg` is the take-off direction. `aheadDeg` and `behindDeg` say how steeply the land rises off either end:
 * the approach paths stay above it, and an end behind a mountain is not used for landing at all.
 */
export function baseRunway(origin: THREE.Vector3, headingDeg: number, aheadDeg = 0, behindDeg = 0, name = 'HOME BASE'): Runway {
  const { halfX: w, halfZ: l } = BASE_RUNWAY;
  const touch = l - 300;
  const back = (headingDeg + 180) % 360;
  const landings = [
    { x: 0, z: -touch, headingDeg: back, glideDeg: Math.max(3, aheadDeg + 0.7) },
    { x: 0, z: touch, headingDeg, glideDeg: Math.max(3, behindDeg + 0.7) },
  ];
  return new Runway({
    name,
    kind: 'base',
    origin,
    yawDeg: headingDeg,
    // The taxiway runs beside the whole runway, and widens into the apron.
    outline: [[-w, -l], [115, -l], [115, -420], [160, -420], [160, 260], [115, 260], [115, l], [-w, l], [-w, 372], [-94, 372], [-94, 2], [-w, 2]],
    verge: { halfX: 240, halfZ: 1060, drop: 0.7 },
    obstacles: [
      ...BASE_PLAN.map(({ x, z, half, h }) => ({ x0: x - half[0], x1: x + half[0], z0: z - half[1], z1: z + half[1], h })),
      ...[-240, -80, 80].map((z) => ({ x0: 60, x1: 72, z0: z - 6, z1: z + 6, h: 5 })),
      ...[-160, 0, 160].map((z) => ({ x0: 54, x1: 78, z0: z - 1, z1: z + 1, h: 4 })),
    ],
    landings: landings.filter((d, i) => i === 0 || d.glideDeg <= 5.5),
    launch: { x: 0, z: l - 60, headingDeg, kind: 'runway' },
  });
}

export function carrierRunway(american: boolean, ship: THREE.Vector3): Runway {
  const spec: Omit<RunwaySpec, 'origin' | 'name' | 'kind'> = american
    ? {
        outline: US_DECK,
        obstacles: [{ x0: 20, x1: 40, z0: 80, z1: 107, h: 45 }, { x0: 24, x1: 34, z0: -36, z1: 40, h: 5 }],
        landings: [{ x: -4, z: 92, headingDeg: 351, glideDeg: 3.5 }],
        launch: { x: -5, z: -62, headingDeg: 0, kind: 'catapult' },
        wires: [-18, -6, 6, 18],
      }
    : {
        outline: CN_DECK,
        rise: (z) => 0.00114 * Math.max(0, -70 - z) ** 2,
        obstacles: [{ x0: 19, x1: 34, z0: -2, z1: 66, h: 40 }],
        landings: [{ x: -5.5, z: 100, headingDeg: 353, glideDeg: 3.5 }],
        launch: { x: -18.8, z: 58, headingDeg: 5.6, kind: 'ramp' },
        wires: [-18, -6, 6, 18],
      };
  return new Runway({ ...spec, name: 'CARRIER', kind: 'carrier', origin: ship.clone().setY(ship.y + (american ? 22.8 : 17.3)) });
}

/** Flat painted shapes, gathered into one mesh. */
class Paint {
  private readonly parts: THREE.BufferGeometry[] = [];

  public rect(x: number, z: number, w: number, l: number, headingDeg = 0, about: [number, number] = [0, 0]): this {
    const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x, 0, z);
    g.rotateY(THREE.MathUtils.degToRad(-headingDeg)).translate(about[0], 0, about[1]);
    this.parts.push(g);
    return this;
  }

  public mesh(color: number, y: number): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const m = new THREE.Mesh(mergeGeometries(this.parts), mat);
    m.position.y = y;
    m.receiveShadow = true;
    return m;
  }
}

const DIGITS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcfgd',
};

/** Seven strokes make a runway number that reads the right way up for a jet flying `headingDeg`. */
function paintNumber(p: Paint, text: string, z: number, headingDeg: number): void {
  [...text].forEach((ch, i) => {
    const x = (i - (text.length - 1) / 2) * 9;
    const seg: Record<string, [number, number, number, number]> = {
      a: [x, -7, 6, 1.6], g: [x, 0, 6, 1.6], d: [x, 7, 6, 1.6],
      f: [x - 2.4, -3.5, 1.2, 8.6], b: [x + 2.4, -3.5, 1.2, 8.6], e: [x - 2.4, 3.5, 1.2, 8.6], c: [x + 2.4, 3.5, 1.2, 8.6],
    };
    for (const s of DIGITS[ch]) p.rect(...seg[s], headingDeg, [0, z]);
  });
}

function gritTexture(repeatX: number, repeatZ: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c4c4c4';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 150 + Math.random() * 100;
    g.fillStyle = `rgba(${v},${v},${v},0.35)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
  }
  g.strokeStyle = 'rgba(40,40,40,0.55)';
  g.lineWidth = 1.2;
  g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatZ);
  t.anisotropy = 8;
  return t;
}

/** Asphalt, concrete apron, markings and tyre marks. The group's origin is the runway surface. */
export function createRunwaySurface(headingDeg: number): THREE.Group {
  const { halfX: w, halfZ: l } = BASE_RUNWAY;
  const g = new THREE.Group();
  const slab = (width: number, length: number, x: number, z: number, color: number): void => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(width, 1.4, length),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, map: gritTexture(width / 14, length / 14) })
    );
    m.position.set(x, -0.7, z);
    m.receiveShadow = true;
    // A gravel shoulder instead of a step down to the grass.
    const bank = new THREE.Shape([[-width / 2 - 4, -0.8], [width / 2 + 4, -0.8], [width / 2 + 0.5, -0.1], [-width / 2 - 0.5, -0.1]].map(([a, b]) => new THREE.Vector2(a, b)));
    const shoulder = new THREE.Mesh(new THREE.ExtrudeGeometry(bank, { depth: length + 1, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0x5a5a48, roughness: 1 }));
    shoulder.position.set(x, 0, z - length / 2 - 0.5);
    g.add(m, shoulder);
  };
  slab(w * 2, l * 2, 0, 0, 0x34393f);
  slab(92 - w, 640, (92 + w) / 2, -80, 0x656a6e);
  slab(94 - w, 370, -(94 + w) / 2, 187, 0x656a6e); // Room for transports and tankers.

  const tyre = new Paint();
  for (let i = 0; i < 90; i++) {
    const end = i % 2 ? 1 : -1;
    const x = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 2.6);
    tyre.rect(x, end * (l - 300 + (Math.random() - 0.5) * 260), 0.35 + Math.random() * 0.3, 40 + Math.random() * 110);
  }
  const white = new Paint();
  for (let z = -l + 130; z <= l - 130; z += 60) white.rect(0, z, 0.9, 34);
  for (const side of [-1, 1]) white.rect(side * (w - 1.6), 0, 0.9, l * 2 - 20);
  for (const end of [-1, 1]) {
    for (let k = 0; k < 6; k++) for (const side of [-1, 1]) white.rect(side * (4 + k * 3.6), end * (l - 28), 1.8, 36);
    for (const side of [-1, 1]) {
      white.rect(side * 9, end * (l - 300), 5, 46);
      for (const [back, n] of [[160, 3], [450, 2], [600, 1]]) for (let k = 0; k < n; k++) white.rect(side * (8 + k * 3), end * (l - back), 1.8, 24);
    }
  }
  const number = (deg: number): string => String(Math.round((((deg + 359) % 360) + 1) / 10) || 36).padStart(2, '0');
  paintNumber(white, number(headingDeg), l - 66, 0);
  paintNumber(white, number(headingDeg + 180), -l + 66, 180);
  const yellow = new Paint().rect(42, -80, 0.5, 600);
  for (const z of [-320, -160, 0, 160]) yellow.rect(53, z, 22, 0.5);
  g.add(tyre.mesh(0x1b1c1e, 0.02), white.mesh(0xd6d8d6, 0.05), yellow.mesh(0xc9971c, 0.05));
  return g;
}

/** Repaints the American flight deck, whose own paint is smeared in places. */
export function createUsDeckPaint(): THREE.Group {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.95, map: gritTexture(1 / 12, 1 / 12) });
  const shape = new THREE.Shape(US_DECK.map(([x, z]) => new THREE.Vector2(x, -z)));
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), grey);
  deck.position.y = 0.08;
  deck.receiveShadow = true;
  const at: [number, number] = [-4, 92];
  const dark = new Paint();
  for (let i = 0; i < 26; i++) dark.rect((Math.random() - 0.5) * 9, -10 - Math.random() * 60, 0.4, 30 + Math.random() * 40, -9, at);
  dark.rect(-5, -111, 1.1, 98).rect(9, -111, 1.1, 98);
  const white = new Paint();
  for (const side of [-1, 1]) white.rect(side * 12, -44, 0.7, 208, -9, at);
  for (let z = 50; z > -146; z -= 12) white.rect(0, z, 0.7, 7, -9, at);
  for (let k = -4; k <= 4; k++) white.rect(k * 2.6, 56, 1.3, 8, -9, at);
  for (const x of [-5, 9]) for (const side of [-1, 1]) white.rect(x + side * 0.95, -111, 0.2, 98);
  const yellow = new Paint();
  for (const side of [-1, 1]) yellow.rect(side * 13.6, -40, 0.35, 190, -9, at);
  // Lifts and the blast deflectors behind the catapults.
  const box = (x: number, z: number, bw: number, bl: number): void => {
    for (const s of [-1, 1]) yellow.rect(x + (s * bw) / 2, z, 0.3, bl).rect(x, z + (s * bl) / 2, bw, 0.3);
  };
  box(-5, -46, 11, 3.6);
  box(9, -46, 11, 3.6);
  box(30, 63, 15, 24);
  box(30, -52, 15, 22);
  g.add(deck, dark.mesh(0x1e2022, 0.11), yellow.mesh(0xc08a18, 0.13), white.mesh(0xd4d6d4, 0.14));
  return g;
}

/** Four steel cables across the landing area. */
export function createWires(runway: Runway): THREE.Group {
  const g = new THREE.Group();
  const line = runway.spec.landings[0];
  const mat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.5, metalness: 0.6 });
  for (const w of runway.spec.wires ?? []) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 26, 6).rotateZ(Math.PI / 2).translate(0, 0.2, -w), mat);
    cable.rotation.y = THREE.MathUtils.degToRad(-line.headingDeg);
    cable.position.set(line.x, 0, line.z);
    g.add(cable);
  }
  return g;
}

/** Lamps that stay visible from far off, and the four that turn from red to white with the glide angle. */
export class RunwayLights {
  public readonly points: THREE.Points;
  private readonly colors: THREE.BufferAttribute;
  private readonly tints: THREE.Color[] = [];
  private readonly slope: Array<{ index: number; line: number; deg: number }> = [];
  private strength = -1;

  constructor(private readonly runway: Runway) {
    const pos: number[] = [];
    const lamp = (x: number, z: number, color: THREE.Color, y = 0.35): void => {
      pos.push(x, y + (runway.spec.rise?.(z) ?? 0), z);
      this.tints.push(color);
    };
    const white = new THREE.Color(1, 0.86, 0.62);
    const green = new THREE.Color(0.1, 1, 0.35);
    const red = new THREE.Color(1, 0.06, 0.04);
    const blue = new THREE.Color(0.1, 0.25, 1);
    if (runway.spec.kind === 'base') {
      const { halfX: w, halfZ: l } = BASE_RUNWAY;
      for (let z = -l; z <= l; z += 65) for (const s of [-1, 1]) lamp(s * (w + 1), z, white);
      for (const end of [-1, 1]) {
        for (let x = -w; x <= w; x += 5.8) {
          lamp(x, end * (l + 1), green);
          lamp(x, end * (l - 2), red, 0.1);
        }
        for (let d = 6; d <= 30; d += 8) for (let x = -6; x <= 6; x += 3) lamp(x, end * (l + d), white, 0.2);
      }
      for (let z = -380; z <= 220; z += 40) lamp(44, z, blue);
    } else {
      const line = runway.spec.landings[0];
      const h = THREE.MathUtils.degToRad(line.headingDeg);
      const place = (along: number, right: number, c: THREE.Color): void =>
        lamp(line.x + Math.sin(h) * along + Math.cos(h) * right, line.z - Math.cos(h) * along + Math.sin(h) * right, c);
      for (let a = -52; a <= 140; a += 12) {
        place(a, 0, white);
        for (const s of [-1, 1]) place(a, s * 12, white);
      }
      for (let x = -10; x <= 10; x += 4) place(-56, x, green);
      runway.spec.outline.forEach(([x, z]) => lamp(x * 0.98, z * 0.99, blue));
    }
    runway.spec.landings.forEach((line, i) => {
      const h = THREE.MathUtils.degToRad(line.headingDeg - (runway.spec.yawDeg ?? 0));
      const base = runway.spec.kind === 'base';
      for (let k = 0; k < 4; k++) {
        this.slope.push({ index: this.tints.length, line: i, deg: line.glideDeg + (k - 1.5) * 0.35 });
        const right = base ? -(BASE_RUNWAY.halfX + 8 + k * 4) : -(15 + k * 1.2);
        lamp(line.x + Math.cos(h) * right, line.z + Math.sin(h) * right, red.clone(), 1);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.colors = new THREE.BufferAttribute(new Float32Array(pos.length), 3);
    geo.setAttribute('color', this.colors);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true }));
    this.points.name = 'runway-lights';
  }

  public update(player: THREE.Vector3, night: boolean, dim: boolean): void {
    const strength = night ? 0.16 : dim ? 0.12 : 0.05;
    const fresh = strength !== this.strength;
    if (fresh) {
      this.strength = strength;
      this.tints.forEach((c, i) => this.colors.setXYZ(i, c.r * strength, c.g * strength, c.b * strength));
    }
    for (const { index, line, deg } of this.slope) {
      const l = this.runway.spec.landings[line];
      const t = this.runway.worldPoint(l.x, l.z);
      const seen = THREE.MathUtils.radToDeg(Math.atan2(player.y - t.y, Math.hypot(player.x - t.x, player.z - t.z)));
      const s = strength * 1.6;
      if (seen > deg) this.colors.setXYZ(index, s, s, s);
      else this.colors.setXYZ(index, s, s * 0.04, s * 0.03);
    }
    this.colors.needsUpdate = true;
  }
}
