import * as THREE from 'three';

/** x, y and radii of one marking, in pixels of the skin. */
type Mark = [x: number, y: number, rx: number, ry?: number];

type Outline = Array<[x: number, y: number]>;
/** A place to paint over: its outline in the main colour, and the part of it inside `camo` in the second one. */
interface Repaint { over: Outline; colour: string; camo: Outline; second: string }

/**
 * The jets India flies come from models painted for France and Russia. These are the skins with a foreign marking:
 * the material's name, the picture's size and the vertices that wear it, then where the markings are.
 */
/** The Mirage's fin, left and right: the badge of its squadron and the lettering of the French air force. */
const FIN_A: Outline = [[260, 1416], [283, 1421], [310, 1427], [343, 1438], [380, 1453], [413, 1461], [440, 1470], [440, 1530], [260, 1530]];
const FIN_B: Outline = [[1564, 1813], [1564, 1830], [1571, 1852], [1587, 1877], [1605, 1902], [1616, 1923], [1622, 1950], [1623, 1977], [1520, 1977], [1520, 1813]];
const MIRAGE_FIN: Repaint[] = [
  { over: [[324, 1357], [330, 1357], [367, 1416], [425, 1514], [417, 1512], [361, 1463], [348, 1487], [342, 1487], [342, 1460], [323, 1462], [303, 1461], [317, 1423], [324, 1418]], colour: '#99a2aa', camo: FIN_A, second: '#6e828b' },
  { over: [[266, 1291], [289, 1291], [289, 1484], [266, 1484]], colour: '#97a0a8', camo: FIN_A, second: '#6d828a' },
  { over: [[1529, 1820], [1533, 1821], [1610, 1867], [1653, 1895], [1684, 1918], [1625, 1921], [1620, 1927], [1603, 1928], [1585, 1941], [1582, 1937], [1587, 1916], [1594, 1901], [1560, 1902], [1559, 1896], [1587, 1891], [1584, 1883]], colour: '#959da5', camo: FIN_B, second: '#687b83' },
  { over: [[1561, 1951], [1753, 1951], [1753, 1975], [1561, 1975]], colour: '#949ca3', camo: FIN_B, second: '#667a81' },
];

export const FOREIGN_MARKS: Record<string, { file: string; marks: Mark[]; /** Lettering painted over with the paint `up` pixels above it: x, y, width, height, up. */ words?: Array<[number, number, number, number, number]>; repaint?: Repaint[] }> = {
  'Rafale-airframe 1024x1024': { file: 'rafale', marks: [[44.5, 285.5, 13.5], [535.5, 285.5, 13.5], [346.5, 906, 11], [862.5, 906, 11], [479.5, 633, 6], [475.5, 662.5, 6]] },
  'skin_3 2048x2048 109906': { file: 'mirage-2000', marks: [[1013, 324, 31], [1615, 344, 31], [1615, 1036, 31], [1043, 1065, 31], [1633, 1508, 31], [1052, 1886, 31], [154, 887, 11], [482, 887, 11]], repaint: MIRAGE_FIN },
  'skin_0 2048x2048 15199': { file: 'su-30', marks: [[490, 901, 38], [1720, 1172, 29], [1676, 1548, 38], [1893, 1830, 29], [490, 1886, 38]], words: [[1720, 1290, 130, 36, 40], [1766, 1954, 130, 36, 40]] },
  'skin_11 1024x512 446': { file: 'mig-29', marks: [[887, 373, 38, 47], [135, 383, 38, 47]] },
  'skin_12 1024x512 446': { file: 'mig-29', marks: [[136, 131, 38, 47], [883, 136, 38, 47]] },
  'skin_15 1024x256 570': { file: 'mig-29', marks: [[936, 160, 34, 35]] },
  'skin_16 1024x256 514': { file: 'mig-29', marks: [[86, 153, 34, 35]] },
};

interface Skin {
  texture: THREE.Texture;
  own: CanvasImageSource;
  indian?: HTMLCanvasElement;
  key: string;
}
const skins: Skin[] = [];
let indian = false;

function paint(skin: Skin): HTMLCanvasElement {
  const { width, height } = skin.own as ImageBitmap;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(skin.own, 0, 0);
  const { marks, words, repaint } = FOREIGN_MARKS[skin.key];
  for (const [x, y, w, h, up] of words ?? []) ctx.drawImage(skin.own, x, y - up, w, h, x, y, w, h);
  const trace = (outline: Outline): void => {
    ctx.beginPath();
    for (const [x, y] of outline) ctx.lineTo(x, y);
    ctx.closePath();
  };
  for (const { over, colour, camo, second } of repaint ?? []) {
    ctx.save();
    trace(over);
    ctx.clip();
    for (const [shape, fill] of [[over, colour], [camo, second]] as const) {
      trace(shape);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.restore();
  }
  for (const [x, y, rx, ry = rx] of marks) {
    // Saffron, white and green, toned down like the paint around them.
    for (const [size, colour] of [[1.08, '#d9812f'], [0.72, '#d8d8d2'], [0.38, '#1f6b34']] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x, y, rx * size, ry * size, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

function dress(skin: Skin): void {
  skin.texture.image = indian ? (skin.indian ??= paint(skin)) : skin.own;
  skin.texture.needsUpdate = true;
}

/** Remembers the skins of a model that carry a foreign marking, so that `wearIndianMarkings` can change them. */
export function findMarkings(root: THREE.Object3D): void {
  if (typeof document === 'undefined') return;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const own = mat.map?.image as ImageBitmap | undefined;
    if (!own) return;
    const plain = `${mat.name} ${own.width}x${own.height}`;
    const key = [plain, `${plain} ${mesh.geometry.getAttribute('position').count}`].find((k) => k in FOREIGN_MARKS);
    if (!key || skins.some((s) => s.texture === mat.map)) return;
    const skin: Skin = { texture: mat.map!, own, key };
    skins.push(skin);
    if (indian) dress(skin);
  });
}

/** In the war between India and Pakistan these jets are all India's. Elsewhere they keep the paint they came with. */
export function wearIndianMarkings(on: boolean): void {
  if (on === indian) return;
  indian = on;
  skins.forEach(dress);
}
