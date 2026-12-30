import * as THREE from 'three';
import { NATIONS, NationId } from './Nations';

/** Where each marking lies on a nation's sheet, as x, y, width and height of 1024 pixels. */
export const SHEET = {
  roundel: [0, 0, 512, 512],
  flash: [512, 0, 512, 512],
  words: [0, 512, 1024, 128],
  number: [0, 640, 512, 128],
  serial: [512, 640, 512, 128],
} as const;

/** Insignia with bars are wider than their disc or star: width of the whole over the width of the middle. */
export const SPAN: Partial<Record<NationId, number>> = { usa: 1.95, china: 2.3, skorea: 1.95, vietnam: 1.9 };

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const RED = '#c4262e', WHITE = '#ecece6', BLUE = '#1f3f8a', GREEN = '#12613a', YELLOW = '#edc52c', BLACK = '#16181a';

function disc(g: G, r: number, fill: string, x = 0, y = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
const rings = (g: G, ...list: Array<[number, string]>): void => list.forEach(([r, c]) => disc(g, r, c));

function star(g: G, r: number, fill: string, points = 5, inner = 0.382, x = 0, y = 0, turn = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points;
    const l = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  g.closePath();
  g.fill();
}
function box(g: G, x: number, y: number, w: number, h: number, fill: string): void {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}
/** Crescent and star, opening towards the angle `turn`. `on` is the colour behind it. */
function crescent(g: G, r: number, fill: string, on: string, turn = 0, x = 0, y = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  disc(g, r, fill);
  disc(g, r * 0.82, on, r * 0.3, 0);
  star(g, r * 0.36, fill, 5, 0.382, r * 0.62, 0, Math.PI / 2);
  g.restore();
}
/** Bars on both sides of the middle, as on the American star. */
function bars(g: G, h: number, edge: string, fill: string, stripe?: string): void {
  box(g, -1.95, -h, 3.9, h * 2, edge);
  box(g, -1.86, -h + 0.09, 3.72, h * 2 - 0.18, fill);
  if (stripe) box(g, -1.86, -h * 0.28, 3.72, h * 0.56, stripe);
}

/** Drawn around the middle; the disc or star itself reaches to 1. */
const ROUNDELS: Record<NationId, (g: G) => void> = {
  usa: (g) => { bars(g, 0.5, BLUE, WHITE, RED); disc(g, 1, BLUE); star(g, 0.97, WHITE); },
  uk: (g) => rings(g, [1, BLUE], [0.66, WHITE], [0.36, RED]),
  france: (g) => rings(g, [1, RED], [0.7, WHITE], [0.38, BLUE]),
  germany: (g) => {
    const cross = (grow: number, fill: string): void => {
      g.fillStyle = fill;
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate((i * Math.PI) / 2);
        g.beginPath();
        g.moveTo(-0.16 - grow, 0);
        g.quadraticCurveTo(-0.17 - grow, -0.55, -0.36 - grow, -0.94);
        g.lineTo(0.36 + grow, -0.94);
        g.quadraticCurveTo(0.17 + grow, -0.55, 0.16 + grow, 0);
        g.fill();
        g.restore();
      }
    };
    cross(0.09, WHITE);
    cross(0, BLACK);
  },
  italy: (g) => rings(g, [1, RED], [0.66, WHITE], [0.34, '#1f8a4a']),
  spain: (g) => rings(g, [1, RED], [0.6, YELLOW], [0.22, RED]),
  turkey: (g) => rings(g, [1, RED], [0.66, WHITE], [0.34, RED]),
  sweden: (g) => {
    rings(g, [1, YELLOW], [0.84, '#215a96']);
    for (const [x, y] of [[-0.34, -0.2], [0.34, -0.2], [0, 0.38]]) {
      g.fillStyle = YELLOW;
      g.beginPath();
      for (const [px, py] of [[-0.24, -0.2], [-0.12, -0.04], [0, -0.24], [0.12, -0.04], [0.24, -0.2], [0.18, 0.18], [-0.18, 0.18]]) g.lineTo(x + px, y + py);
      g.fill();
    }
  },
  greece: (g) => rings(g, [1, '#2560a8'], [0.66, WHITE], [0.34, '#2560a8']),
  poland: (g) => {
    box(g, -0.95, -0.95, 1.9, 1.9, WHITE);
    for (const [x, y, c] of [[-0.85, -0.85, WHITE], [0, -0.85, RED], [-0.85, 0, RED], [0, 0, WHITE]] as const) {
      box(g, x, y, 0.85, 0.85, c === WHITE ? RED : WHITE);
      box(g, x + 0.1, y + 0.1, 0.65, 0.65, c);
    }
  },
  russia: (g) => { star(g, 1, RED); star(g, 0.86, WHITE); star(g, 0.74, BLUE); star(g, 0.6, RED); },
  india: (g) => rings(g, [1, '#e07b28'], [0.68, WHITE], [0.34, GREEN]),
  iran: (g) => rings(g, [1, '#1f8a4a'], [0.68, WHITE], [0.36, RED]),
  nkorea: (g) => { rings(g, [1, '#23509a'], [0.9, WHITE], [0.84, RED], [0.76, WHITE]); star(g, 0.76, RED); },
  china: (g) => {
    box(g, -2.3, -0.36, 4.6, 0.72, YELLOW);
    box(g, -2.22, -0.28, 4.44, 0.56, RED);
    box(g, -2.22, -0.06, 4.44, 0.12, YELLOW);
    star(g, 1, YELLOW);
    star(g, 0.82, RED);
  },
  // The crescent is on the fin; the disc is green around white.
  pakistan: (g) => rings(g, [1, GREEN], [0.6, WHITE]),
  japan: (g) => rings(g, [1, WHITE], [0.9, '#b8202c']),
  skorea: (g) => {
    bars(g, 0.5, BLUE, WHITE, RED);
    rings(g, [1, WHITE], [0.86, '#24499a']);
    g.save();
    g.rotate(0.5);
    g.fillStyle = RED;
    g.beginPath();
    g.arc(0, 0, 0.86, Math.PI, TAU);
    g.arc(0.43, 0, 0.43, 0, Math.PI);
    g.arc(-0.43, 0, 0.43, 0, Math.PI, true);
    g.fill();
    g.restore();
  },
  australia: (g) => {
    rings(g, [1, BLUE], [0.72, WHITE]);
    // A leaping kangaroo.
    g.fillStyle = RED;
    g.beginPath();
    g.moveTo(-0.6, 0.02);
    for (const [cx, cy, x, y] of [
      [-0.3, 0.22, -0.12, 0.06], [-0.1, -0.2, 0.2, -0.22], [0.3, -0.24, 0.36, -0.4], [0.4, -0.52, 0.44, -0.4], [0.58, -0.34, 0.58, -0.26],
      [0.48, -0.24, 0.42, -0.2], [0.38, -0.08, 0.32, 0], [0.42, 0.1, 0.42, 0.2], [0.32, 0.16, 0.24, 0.08], [0.14, 0.18, 0.1, 0.22],
      [0.2, 0.34, 0.3, 0.42], [0.2, 0.48, 0.06, 0.4], [-0.06, 0.28, -0.12, 0.24], [-0.36, 0.3, -0.6, 0.02],
    ]) g.quadraticCurveTo(cx, cy, x, y);
    g.fill();
  },
  israel: (g) => { disc(g, 1, WHITE); star(g, 0.76, '#1c4fa0', 6, 0.577); },
  saudi: (g) => {
    rings(g, [1, GREEN], [0.8, WHITE], [0.7, GREEN]);
    g.strokeStyle = WHITE;
    g.lineWidth = 0.08;
    g.beginPath();
    g.moveTo(-0.38, 0.38); g.quadraticCurveTo(0.1, 0.34, 0.4, 0.05);
    g.moveTo(0.38, 0.38); g.quadraticCurveTo(-0.1, 0.34, -0.4, 0.05);
    g.moveTo(0, 0.24); g.lineTo(0, -0.24);
    for (const a of [-2.7, -2.1, -1.57, -1.04, -0.44]) { g.moveTo(0, -0.2); g.lineTo(Math.cos(a) * 0.3, -0.2 + Math.sin(a) * 0.3); }
    g.stroke();
  },
  uae: (g) => {
    rings(g, [1, '#177a42'], [0.7, WHITE]);
    g.fillStyle = RED;
    g.beginPath();
    g.moveTo(0, 0.4);
    g.arc(0, 0, 1, -Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4);
    g.fill();
    disc(g, 0.4, BLACK);
  },
  egypt: (g) => rings(g, [1, RED], [0.68, WHITE], [0.36, BLACK]),
  brazil: (g) => {
    star(g, 1, YELLOW, 5, 0.5);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 5;
      const b = a + Math.PI / 5;
      g.fillStyle = '#1c7f43';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * 0.94, Math.sin(a) * 0.94);
      g.lineTo(Math.cos(b) * 0.47, Math.sin(b) * 0.47);
      g.fill();
    }
    rings(g, [0.4, WHITE], [0.33, BLUE]);
  },
  ukraine: (g) => rings(g, [1, YELLOW], [0.5, '#2465b0']),
  malaysia: (g) => { disc(g, 1, '#20408c'); star(g, 0.86, YELLOW, 14, 0.6); },
  taiwan: (g) => { disc(g, 1, '#1d3f94'); star(g, 0.86, WHITE, 12, 0.6); disc(g, 0.5, '#1d3f94'); disc(g, 0.42, WHITE); },
  vietnam: (g) => { bars(g, 0.42, YELLOW, RED); rings(g, [1, YELLOW], [0.9, RED]); star(g, 0.8, YELLOW); },
};

const stripes = (vertical: boolean, ...colours: string[]) => (g: G): void => {
  const n = colours.length;
  colours.forEach((c, i) => (vertical ? box(g, -1 + (i * 2) / n, -0.66, 2 / n + 0.01, 1.32, c) : box(g, -1, -0.66 + (i * 1.32) / n, 2, 1.32 / n + 0.01, c)));
};
const own = (id: NationId) => (g: G): void => {
  g.scale(0.7, 0.7);
  ROUNDELS[id](g);
};

/** Drawn 2 wide and 1.32 high. The left edge points to the nose on both sides of the fin. */
const FLASHES: Record<NationId, (g: G) => void> = {
  usa: (g) => { stripes(false, ...Array.from({ length: 13 }, (_, i) => (i % 2 ? WHITE : RED)))(g); box(g, -1, -0.66, 0.8, 0.71, BLUE); for (let i = 0; i < 12; i++) star(g, 0.06, WHITE, 5, 0.4, -0.88 + (i % 4) * 0.19, -0.53 + Math.floor(i / 4) * 0.22); },
  uk: stripes(true, RED, WHITE, BLUE),
  france: stripes(true, BLUE, WHITE, RED),
  germany: stripes(false, BLACK, RED, YELLOW),
  italy: stripes(true, '#1f8a4a', WHITE, RED),
  spain: (g) => { g.lineWidth = 0.26; g.strokeStyle = WHITE; g.strokeRect(-0.62, -0.62, 1.24, 1.24); g.lineWidth = 0.16; g.strokeStyle = BLACK; g.beginPath(); g.moveTo(-0.6, -0.6); g.lineTo(0.6, 0.6); g.moveTo(0.6, -0.6); g.lineTo(-0.6, 0.6); g.stroke(); },
  turkey: (g) => { box(g, -1, -0.66, 2, 1.32, RED); crescent(g, 0.4, WHITE, RED, 0, -0.25); },
  sweden: (g) => { box(g, -1, -0.66, 2, 1.32, '#215a96'); box(g, -0.42, -0.66, 0.28, 1.32, YELLOW); box(g, -1, -0.14, 2, 0.28, YELLOW); },
  greece: stripes(true, '#2560a8', WHITE, '#2560a8'),
  poland: own('poland'),
  russia: own('russia'),
  india: stripes(true, '#e07b28', WHITE, GREEN),
  iran: (g) => { stripes(false, '#1f8a4a', WHITE, RED)(g); star(g, 0.17, RED, 4, 0.5); },
  nkorea: own('nkorea'),
  china: (g) => { g.scale(0.44, 0.44); ROUNDELS.china(g); },
  pakistan: (g) => { box(g, -0.84, -0.66, 1.5, 1.32, WHITE); box(g, -0.5, -0.66, 1.34, 1.32, GREEN); crescent(g, 0.44, WHITE, GREEN, -Math.PI / 4, 0.12, 0.02); },
  japan: (g) => { box(g, -1, -0.66, 2, 1.32, WHITE); disc(g, 0.4, '#b8202c'); },
  skorea: (g) => { box(g, -1, -0.66, 2, 1.32, WHITE); g.scale(0.36, 0.36); g.save(); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.clip(); ROUNDELS.skorea(g); g.restore(); g.strokeStyle = BLACK; g.lineWidth = 0.34; g.beginPath(); for (const [x, y] of [[-1.9, -1.1], [1.9, 1.1], [1.9, -1.1], [-1.9, 1.1]]) { const s = Math.sign(x * y); g.moveTo(x - 0.25, y + 0.4 * s); g.lineTo(x + 0.25, y - 0.4 * s); } g.stroke(); },
  australia: stripes(true, RED, WHITE, BLUE),
  israel: (g) => { box(g, -1, -0.66, 2, 1.32, WHITE); box(g, -1, -0.5, 2, 0.2, '#1c4fa0'); box(g, -1, 0.3, 2, 0.2, '#1c4fa0'); star(g, 0.26, '#1c4fa0', 6, 0.577); },
  saudi: (g) => { box(g, -1, -0.66, 2, 1.32, GREEN); box(g, -0.7, -0.24, 1.4, 0.2, WHITE); box(g, -0.55, 0.18, 1.1, 0.08, WHITE); },
  uae: (g) => { stripes(false, '#177a42', WHITE, BLACK)(g); box(g, -1, -0.66, 0.5, 1.32, RED); },
  egypt: (g) => { stripes(false, RED, WHITE, BLACK)(g); star(g, 0.17, '#c79a2a', 4, 0.6); },
  brazil: stripes(true, '#1c7f43', YELLOW),
  ukraine: stripes(false, '#2465b0', YELLOW),
  malaysia: stripes(true, BLUE, YELLOW),
  taiwan: (g) => { stripes(false, BLUE, WHITE, BLUE, WHITE, BLUE, WHITE)(g); box(g, -1, -0.66, 0.7, 1.32, RED); },
  vietnam: (g) => { box(g, -1, -0.66, 2, 1.32, RED); star(g, 0.46, YELLOW); },
};

const sheets = new Map<NationId, THREE.Texture>();

/** All markings of a country on one picture, drawn when its first aircraft appears. */
export function insigniaSheet(id: NationId): THREE.Texture {
  let tex = sheets.get(id);
  if (tex) return tex;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d')!;
  const at = (cell: readonly [number, number, number, number], scale: number, draw: (g: G) => void): void => {
    g.save();
    g.beginPath();
    g.rect(...cell);
    g.clip();
    g.translate(cell[0] + cell[2] / 2, cell[1] + cell[3] / 2);
    g.scale(scale, scale);
    draw(g);
    g.restore();
  };
  at(SHEET.roundel, 240 / (SPAN[id] ?? 1), ROUNDELS[id]);
  at(SHEET.flash, 240, FLASHES[id]);
  const nation = NATIONS[id];
  g.fillStyle = nation.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 96px "Arial Narrow", "Helvetica Neue", Arial, "Noto Sans", sans-serif';
  for (const [cell, text] of [[SHEET.words, nation.force], [SHEET.number, nation.number], [SHEET.serial, nation.serial]] as const) {
    g.fillText(text, cell[0] + cell[2] / 2, cell[1] + cell[3] / 2 + 4, cell[2] - 24);
  }
  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.premultiplyAlpha = true;
  tex.anisotropy = 8;
  sheets.set(id, tex);
  return tex;
}
