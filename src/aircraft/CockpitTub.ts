import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Ctx = CanvasRenderingContext2D;

/** Repeatable random numbers, so the cockpit looks the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A colour picture and the matching surface relief, drawn together. */
function paint(w: number, h: number, draw: (colour: Ctx, bump: Ctx, rnd: () => number) => void, seed = 7): { map: THREE.Texture | null; bumpMap: THREE.Texture | null } {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const make = (): [HTMLCanvasElement, Ctx] => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')!];
  };
  const [cc, colour] = make();
  const [bc, bump] = make();
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, w, h);
  draw(colour, bump, seeded(seed));
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bumpMap };
}

function speckle(g: Ctx, w: number, h: number, n: number, alpha: number, rnd: () => number): void {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${alpha * rnd()})` : `rgba(0,0,0,${alpha * 1.6 * rnd()})`;
    const s = 1 + rnd() * 2;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

const MODULES = [
  ['FUEL', 'WING', 'CTR', 'DUMP'], ['EXT LT', 'FORM', 'NAV', 'STROBE'], ['OXYGEN', 'FLOW', 'SUPPLY', 'TEST'], ['COMM 1', 'VOL', 'SQL', 'GUARD'],
  ['COMM 2', 'VOL', 'SQL', 'CRYPTO'], ['ECS', 'TEMP', 'DEFOG', 'RAM'], ['ELEC', 'GEN L', 'GEN R', 'BATT'], ['TRIM', 'PITCH', 'ROLL', 'RESET'],
  ['ANTI ICE', 'PITOT', 'ENG', 'AUTO'], ['CMDS', 'CHAFF', 'FLARE', 'JMR'],
];

/** One side console, 0.19 m wide and 1.1 m long, as a row of screwed-down control panels. */
function drawConsole(c: Ctx, b: Ctx, rnd: () => number, first: number): void {
  const W = c.canvas.width;
  const H = c.canvas.height;
  c.fillStyle = '#0c0d0f';
  c.fillRect(0, 0, W, H);
  b.fillStyle = '#404040';
  b.fillRect(0, 0, W, H);
  const rows = 6;
  const rh = H / rows;
  for (let r = 0; r < rows; r++) {
    const [title, ...labels] = MODULES[(first + r) % MODULES.length];
    const x = 8;
    const y = r * rh + 5;
    const w = W - 16;
    const h = rh - 10;
    const shade = 34 + Math.floor(rnd() * 9);
    c.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    c.beginPath();
    c.roundRect(x, y, w, h, 7);
    c.fill();
    b.fillStyle = '#b0b0b0';
    b.beginPath();
    b.roundRect(x, y, w, h, 7);
    b.fill();
    // Worn paint along the edges.
    c.strokeStyle = 'rgba(150,155,160,0.28)';
    c.lineWidth = 1.5;
    c.stroke(new Path2D(`M${x + 8} ${y + 1} H${x + w - 8} M${x + 1} ${y + 8} V${y + h - 8}`));
    for (const [sx, sy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) {
      c.fillStyle = '#6d7276';
      c.beginPath();
      c.arc(x + sx, y + sy, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#17181a';
      c.lineWidth = 1.6;
      const a = rnd() * 3;
      c.stroke(new Path2D(`M${x + sx - 4 * Math.cos(a)} ${y + sy - 4 * Math.sin(a)} L${x + sx + 4 * Math.cos(a)} ${y + sy + 4 * Math.sin(a)}`));
      b.fillStyle = '#d8d8d8';
      b.beginPath();
      b.arc(x + sx, y + sy, 5, 0, Math.PI * 2);
      b.fill();
    }
    c.textAlign = 'center';
    c.fillStyle = '#d9dedf';
    c.font = '700 17px "Saira Semi Condensed", Arial, sans-serif';
    c.fillText(title, x + w / 2, y + 22);
    c.strokeStyle = 'rgba(217,222,223,0.5)';
    c.lineWidth = 1.2;
    c.strokeRect(x + 26, y + 30, w - 52, h - 58);
    c.font = '600 12px "Saira Semi Condensed", Arial, sans-serif';
    labels.forEach((l, i) => c.fillText(l, x + w * (0.22 + i * 0.28), y + h - 32));
    // Rings printed around the knobs.
    labels.forEach((_, i) => {
      for (let k = -4; k <= 4; k++) {
        const a = -Math.PI / 2 + k * 0.5;
        const kx = x + w * (0.22 + i * 0.28);
        const ky = y + h * 0.5;
        c.stroke(new Path2D(`M${kx + Math.cos(a) * 17} ${ky + Math.sin(a) * 17} L${kx + Math.cos(a) * 21} ${ky + Math.sin(a) * 21}`));
      }
    });
  }
  speckle(c, W, H, 5000, 0.06, rnd);
}

/** Bare instrument board: stitched seams, rivets and handling wear. */
function drawBoard(c: Ctx, b: Ctx, rnd: () => number): void {
  const W = c.canvas.width;
  const H = c.canvas.height;
  c.fillStyle = '#25282c';
  c.fillRect(0, 0, W, H);
  const seam = (x0: number, y0: number, x1: number, y1: number): void => {
    c.strokeStyle = '#0a0b0c';
    c.lineWidth = 4;
    c.stroke(new Path2D(`M${x0} ${y0} L${x1} ${y1}`));
    b.strokeStyle = '#202020';
    b.lineWidth = 5;
    b.stroke(new Path2D(`M${x0} ${y0} L${x1} ${y1}`));
    const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 34);
    for (let i = 1; i < n; i++) {
      for (const o of [-13, 13]) {
        const px = x0 + ((x1 - x0) * i) / n + (y1 === y0 ? 0 : o);
        const py = y0 + ((y1 - y0) * i) / n + (y1 === y0 ? o : 0);
        c.fillStyle = '#4b5055';
        c.beginPath();
        c.arc(px, py, 3.4, 0, Math.PI * 2);
        c.fill();
        b.fillStyle = '#d0d0d0';
        b.beginPath();
        b.arc(px, py, 3.4, 0, Math.PI * 2);
        b.fill();
      }
    }
  };
  seam(0, H * 0.3, W, H * 0.3);
  seam(0, H * 0.78, W, H * 0.78);
  seam(W * 0.24, 0, W * 0.24, H);
  seam(W * 0.76, 0, W * 0.76, H);
  speckle(c, W, H, 9000, 0.07, rnd);
}

/** Grained anti-glare covering. */
function drawFabric(c: Ctx, b: Ctx, rnd: () => number): void {
  const W = c.canvas.width;
  const H = c.canvas.height;
  c.fillStyle = '#17181a';
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const v = 90 + rnd() * 90;
    b.fillStyle = `rgb(${v},${v},${v})`;
    b.beginPath();
    b.arc(x, y, 1 + rnd() * 2.4, 0, Math.PI * 2);
    b.fill();
  }
  speckle(c, W, H, 4000, 0.05, rnd);
}

export interface CockpitFinish {
  fabric: THREE.MeshStandardMaterial;
  board: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
}

let finish: CockpitFinish | null = null;

export function cockpitFinish(): CockpitFinish {
  if (finish) return finish;
  const fabric = paint(512, 512, drawFabric);
  fabric.map?.repeat.set(3, 3);
  fabric.bumpMap?.repeat.set(3, 3);
  finish = {
    fabric: new THREE.MeshStandardMaterial({ ...fabric, bumpScale: 0.6, roughness: 0.93, metalness: 0 }),
    board: new THREE.MeshStandardMaterial({ ...paint(1024, 512, drawBoard), bumpScale: 1.2, roughness: 0.62, metalness: 0.15 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.5, metalness: 0.35 }),
  };
  return finish;
}

/** Canopy frame, sills, side walls, consoles, board and pedestal for jets whose model has no usable interior. */
export function buildCockpitTub(): THREE.Group {
  const g = new THREE.Group();
  const { fabric, board, frame } = cockpitFinish();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // Windscreen arch: a flat, bevelled frame that leans back, with a rubber seal inside it.
  const arch = (outer: number, inner: number, depth: number, mat: THREE.Material, z: number): THREE.Mesh => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, outer, outer * 1.13, 0, Math.PI, false);
    s.absellipse(0, 0, inner, inner * 1.13, Math.PI, 0, true);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 64 });
    const m = add(geo, mat, 0, -0.21, z);
    m.rotation.x = -0.34;
    return m;
  };
  arch(0.535, 0.514, 0.034, frame, -0.8);
  arch(0.515, 0.509, 0.02, fabric, -0.795);

  const wall = new THREE.MeshStandardMaterial({ map: board.map, bumpMap: board.bumpMap, bumpScale: 1, color: 0xb8bcc0, roughness: 0.8, metalness: 0.05 });
  const knobMat = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.45, metalness: 0.1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9ea2, roughness: 0.3, metalness: 0.9 });
  const guard = new THREE.MeshStandardMaterial({ color: 0x7a1512, roughness: 0.5 });

  for (const side of [-1, 1]) {
    // Padded sill along the canopy rail.
    add(new RoundedBoxGeometry(0.07, 0.045, 1.7, 4, 0.018), fabric, side * 0.525, -0.215, -0.02);
    add(new RoundedBoxGeometry(0.022, 0.018, 1.7, 3, 0.006), frame, side * 0.505, -0.185, -0.02);
    const inner = add(new THREE.PlaneGeometry(1.7, 0.34), wall, side * 0.505, -0.4, -0.02);
    inner.rotation.y = -side * (Math.PI / 2);
    inner.rotation.z = 0;
    // Grab handle on the sill.
    const handle = add(new THREE.TorusGeometry(0.045, 0.006, 8, 20, Math.PI), frame, side * 0.482, -0.235, -0.5);
    handle.rotation.set(Math.PI / 2, 0, -side * (Math.PI / 2));

    const top = paint(256, 1024, (c, b, r) => drawConsole(c, b, r, side < 0 ? 0 : 5), side < 0 ? 11 : 23);
    const consoleMat = new THREE.MeshStandardMaterial({ ...top, bumpScale: 1.4, roughness: 0.6, metalness: 0.15 });
    add(new RoundedBoxGeometry(0.2, 0.16, 1.12, 3, 0.008), frame, side * 0.4, -0.545, -0.14);
    const face = add(new THREE.PlaneGeometry(0.19, 1.1), consoleMat, side * 0.4, -0.4635, -0.14);
    face.rotation.x = -Math.PI / 2;
    face.castShadow = false;

    const m4 = new THREE.Matrix4();
    const tilt = new THREE.Quaternion();
    const at = (i: number, r: number, y: number): [number, number, number] => [side * 0.4 + (0.22 + i * 0.28 - 0.5) * 0.178, y, -0.14 - 0.55 + ((r + 0.5) / 6) * 1.1];
    const rnd = seeded(side < 0 ? 31 : 47);
    const knobs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0085, 0.0105, 0.017, 18), knobMat, 9);
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.002, 0.002, 0.009), steel, 9);
    const toggles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0032, 0.0016, 0.022, 10), steel, 9);
    const nuts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 6), steel, 9);
    let k = 0;
    let t = 0;
    for (let r = 0; r < 6; r++) {
      for (let i = 0; i < 3; i++) {
        if (r % 2 === 0) {
          tilt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 3 - 1.5);
          knobs.setMatrixAt(k, m4.makeTranslation(...at(i, r, -0.455)));
          const [x, , z] = at(i, r, 0);
          caps.setMatrixAt(k++, m4.compose(new THREE.Vector3(x, -0.446, z), tilt, new THREE.Vector3(1, 1, 1)));
        } else {
          tilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rnd() > 0.5 ? 0.4 : -0.4);
          const [x, , z] = at(i, r, 0);
          toggles.setMatrixAt(t, m4.compose(new THREE.Vector3(x, -0.45, z), tilt, new THREE.Vector3(1, 1, 1)));
          nuts.setMatrixAt(t++, m4.makeTranslation(x, -0.461, z));
        }
      }
    }
    for (const im of [knobs, caps, toggles, nuts]) {
      im.castShadow = im.receiveShadow = true;
      g.add(im);
    }
    // Guarded switch near the front of each console.
    const cover = add(new RoundedBoxGeometry(0.014, 0.012, 0.026, 2, 0.003), guard, side * 0.335, -0.455, -0.655);
    cover.rotation.x = -0.3;
  }

  // Instrument board behind the displays, and the pedestal between the pilot's knees.
  const dash = add(new THREE.BoxGeometry(1.0, 0.36, 0.02), board, 0, -0.34, -0.665);
  dash.rotation.x = -0.12;
  const pedestal = add(new RoundedBoxGeometry(0.2, 0.3, 0.12, 3, 0.012), board, 0, -0.53, -0.585);
  pedestal.rotation.x = -0.18;
  add(new THREE.PlaneGeometry(1.1, 1.8), fabric, 0, -0.75, -0.1).rotation.x = -Math.PI / 2;
  for (const x of [-0.13, 0.13]) {
    const pedal = add(new RoundedBoxGeometry(0.09, 0.11, 0.012, 2, 0.004), frame, x, -0.63, -0.6);
    pedal.rotation.x = -0.5;
  }
  return g;
}
