import * as THREE from 'three';
import { createModelInstance } from '../world/ModelLibrary';

export type ShipClass = 'destroyer' | 'frigate' | 'landing' | 'carrier';

interface HullSpec {
  length: number;
  beam: number;
  freeboard: number;
}

export const SHIP_HULLS: Record<ShipClass, HullSpec> = {
  destroyer: { length: 157, beam: 17, freeboard: 8 },
  frigate: { length: 134, beam: 16, freeboard: 7 },
  landing: { length: 210, beam: 28, freeboard: 13 },
  carrier: { length: 304, beam: 38, freeboard: 17 },
};

/** Flared hull lofted from cross-sections: a raked bow that narrows to the waterline and a flat transom. */
function buildHull(h: HullSpec): THREE.BufferGeometry {
  const stations = 24;
  const ring = [
    [-1, 1],
    [-0.86, 0.35],
    [-0.62, 0],
    [0.62, 0],
    [0.86, 0.35],
    [1, 1],
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  const draft = 5;
  for (let s = 0; s <= stations; s++) {
    const t = s / stations; // 0 bow, 1 stern
    const deck = Math.min(1, Math.pow(t / 0.34, 0.62)) * (t > 0.9 ? 1 - (t - 0.9) * 0.9 : 1);
    const keel = Math.min(1, Math.pow(t / 0.42, 1.1));
    const sheer = h.freeboard * (1 + 0.55 * Math.pow(Math.max(0, 1 - t / 0.35), 2));
    for (const [x, y] of ring) {
      const width = THREE.MathUtils.lerp(keel * 0.92, deck, y) * h.beam * 0.5;
      const rake = (1 - t) * (1 - y) * 9;
      pos.push(x * width, -draft + y * (sheer + draft), -h.length / 2 + t * h.length + rake);
    }
  }
  const n = ring.length;
  for (let s = 0; s < stations; s++) {
    for (let k = 0; k < n; k++) {
      const a = s * n + k;
      const b = s * n + ((k + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const last = stations * n;
  for (let k = 1; k < n - 1; k++) idx.push(last, last + k, last + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** Superstructure block with sides sloped inwards, as radar-shaping requires. */
function slopedBlock(w: number, h: number, l: number, inset: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * inset);
      p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * inset);
    }
  }
  g.computeVertexNormals();
  return g;
}

const NOISE = /* glsl */ `
  float sh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float sn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Naval paint: welded plates, salt and rust streaks, doors, and the black and red bands at the waterline. */
function paintedSteel(color: number, roughness: number, hull: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15, side: hull ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShip;\nvarying vec3 vShipN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShip = position;\nvShipN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vShip;\nvarying vec3 vShipN;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec3 an = abs(vShipN);
          vec2 q = an.y > 0.6 ? vShip.xz : an.x > an.z ? vShip.zy : vShip.xy;
          float px = max(fwidth(q.x), fwidth(q.y));
          float near = 1.0 - smoothstep(0.12, 0.6, px);
          vec2 plate = vec2(5.2, 2.4);
          vec2 cell = floor(q / plate);
          vec2 e = min(fract(q / plate), 1.0 - fract(q / plate)) * plate;
          float seam = 1.0 - smoothstep(0.03, 0.09 + px, min(e.x, e.y));
          diffuseColor.rgb *= 0.97 + 0.05 * sh(cell);
          diffuseColor.rgb *= 1.0 - 0.12 * seam * near;
          float wall = 1.0 - smoothstep(0.4, 0.7, an.y);
          float streak = smoothstep(0.7, 1.0, sn(vec2(q.x * 1.7, q.y * 0.13))) * wall;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.085, 0.045), streak * 0.16);
          diffuseColor.rgb *= 0.86 + 0.24 * sn(q * 0.33);
          #ifdef SHIP_HULL
            float foam = 0.35 * sn(vec2(q.x * 0.3, 2.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018), 1.0 - smoothstep(1.5, 1.62, vShip.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.018, 0.012), 1.0 - smoothstep(0.55 + foam, 0.7 + foam, vShip.y));
          #else
            // Watertight doors along the deck line.
            vec2 d = vec2(mod(q.x + 3.0, 8.5) - 4.0, q.y - SHIP_DECK - 1.25);
            float door = step(abs(d.x), 0.45) * step(abs(d.y), 1.0) * wall * step(0.35, sh(vec2(floor((q.x + 3.0) / 8.5), 3.0)));
            diffuseColor.rgb *= 1.0 - 0.55 * door;
          #endif
        }`
      );
  };
  mat.customProgramCacheKey = () => `ship-${hull}`;
  return mat;
}

/** Foam along the hull and a spreading wake astern. */
function createWake(length: number, beam: number): THREE.Mesh {
  const reach = length * 3.4;
  const geo = new THREE.PlaneGeometry(beam * 5, reach, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.5, reach / 2 - length * 0.53);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: new THREE.Vector3(length, beam, reach) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      uniform float uTime;
      uniform vec3 uSize;
      ${NOISE}
      void main() {
        float s = vP.z + uSize.x * 0.5;
        float along = s / uSize.x;
        float x = abs(vP.x);
        float halfHull = uSize.y * 0.5 * min(1.0, pow(max(along, 0.0) / 0.4, 0.8));
        vec2 flow = vec2(vP.x, vP.z - uTime * 8.0);
        float n = sn(flow * 0.32) * 0.55 + sn(flow * 1.1 + 7.0) * 0.45;
        float bow = smoothstep(halfHull + 3.2 + along * 9.0, halfHull, x) * step(0.0, s) * exp(-along * 1.3);
        float arm = exp(-pow((x - uSize.y * 0.42 - max(s, 0.0) * 0.12) / (1.3 + along * 1.8), 2.0)) * exp(-along * 0.85) * step(0.0, s);
        float churn = smoothstep(uSize.y * (0.42 + 0.12 * along), 0.0, x) * smoothstep(0.96, 1.04, along) * exp(-(along - 1.0) * 1.1);
        float a = clamp(bow * 1.3 + arm * 0.7 + churn, 0.0, 1.0) * smoothstep(0.28, 0.72, n + 0.18 * churn);
        a *= 1.0 - smoothstep(2.6, 3.3, along);
        gl_FragColor = vec4(vec3(0.075, 0.082, 0.088), a * 0.85);
      }`,
  });
  const wake = new THREE.Mesh(geo, mat);
  wake.name = 'wake';
  wake.renderOrder = 2;
  wake.onBeforeRender = () => {
    mat.uniforms.uTime.value = performance.now() / 1000;
  };
  return wake;
}

/** Modern surface combatant in metres, bow towards -Z, origin at the waterline. */
export function createShipModel(cls: ShipClass): THREE.Group {
  const h = SHIP_HULLS[cls];
  const g = new THREE.Group();
  if (cls === 'carrier') {
    const hull = createModelInstance('units/carrier_cn');
    hull.position.y = -9; // The model's keel is at y = 0.
    g.add(hull, createWake(h.length, h.beam));
    return g;
  }
  const hullMat = paintedSteel(0x4a5a68, 0.6, true);
  hullMat.defines = { ...hullMat.defines, SHIP_HULL: 1 };
  const topMat = paintedSteel(0x536472, 0.58, false);
  topMat.defines = { ...topMat.defines, SHIP_DECK: h.freeboard.toFixed(1) };
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x3f474b, roughness: 0.92, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.6, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.12, metalness: 0.6 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0x9aa2a6, roughness: 0.5, metalness: 0.02 });
  const boatMat = new THREE.MeshStandardMaterial({ color: 0x7a2f14, roughness: 0.6, metalness: 0.05 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    // Painted parts keep ship coordinates in their vertices so plates and streaks line up between blocks.
    if (mat === topMat) geo.translate(x, y, z);
    else m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  add(buildHull(h), hullMat, 0, 0, 0);
  g.add(createWake(h.length, h.beam));
  const L = h.length;
  const fb = h.freeboard;

  if (cls === 'landing') {
    add(new THREE.BoxGeometry(h.beam * 0.98, 0.8, L * 0.86), deckMat, 0, fb + 0.3, L * 0.04);
    add(slopedBlock(9, 17, 52, 1.2), topMat, h.beam * 0.36, fb + 9, 0);
    add(slopedBlock(5, 13, 6, 0.9), topMat, h.beam * 0.36, fb + 23, -8);
    const dish = add(new THREE.BoxGeometry(7, 4, 0.7), darkMat, h.beam * 0.36, fb + 31, -8);
    dish.name = 'rotating_radar';
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(4.2, 4.2, 0.1, 24), hullMat, -4, fb + 0.76, -60 + i * 26);
    return g;
  }

  add(new THREE.BoxGeometry(h.beam * 0.9, 0.35, L * 0.62), deckMat, 0, fb + 0.1, L * 0.13);

  // Main gun
  add(slopedBlock(4.4, 2.8, 6, 0.9), topMat, 0, fb + 2.6, -L * 0.33);
  const barrel = add(new THREE.CylinderGeometry(0.16, 0.22, 7.5, 10), darkMat, 0, fb + 3.2, -L * 0.33 - 6);
  barrel.rotation.x = Math.PI / 2 - 0.05;

  // Forward vertical launch cells
  const cell = new THREE.BoxGeometry(0.9, 0.16, 0.9);
  const cols = 6;
  const rows = cls === 'destroyer' ? 6 : 4;
  const cells = new THREE.InstancedMesh(cell, darkMat, cols * rows * 2);
  const m4 = new THREE.Matrix4();
  let c = 0;
  for (const z0 of [-L * 0.235, L * 0.14]) {
    const y = z0 < 0 ? fb + 1.35 : fb + 7.1;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        cells.setMatrixAt(c++, m4.makeTranslation((q - (cols - 1) / 2) * 1.25, y, z0 + r * 1.25));
      }
    }
  }
  g.add(cells);
  add(new THREE.BoxGeometry(9.5, 1.3, rows * 1.25 + 2), topMat, 0, fb + 0.65, -L * 0.235 + rows * 0.6);

  // Bridge, fixed radar faces, mast
  add(slopedBlock(h.beam * 0.92, 9, L * 0.16, 1.3), topMat, 0, fb + 4.5, -L * 0.1);
  add(slopedBlock(h.beam * 0.66, 6, L * 0.1, 1.1), topMat, 0, fb + 12, -L * 0.1);
  add(new THREE.BoxGeometry(h.beam * 0.6, 1.1, 0.3), darkMat, 0, fb + 12.6, -L * 0.1 - L * 0.05 + 0.45);
  for (const sx of [-1, 1]) {
    const face = add(new THREE.BoxGeometry(0.25, 4, 4), darkMat, sx * (h.beam * 0.46 - 0.7), fb + 5, -L * 0.1 - 6);
    face.rotation.z = sx * 0.14;
  }
  add(new THREE.CylinderGeometry(0.7, 2.1, 15, 6), topMat, 0, fb + 22, -L * 0.07);
  const yard = add(new THREE.BoxGeometry(9, 0.35, 0.35), darkMat, 0, fb + 24, -L * 0.07);
  yard.castShadow = false;
  const dish = add(new THREE.BoxGeometry(5.4, 2.6, 0.5), darkMat, 0, fb + 30.4, -L * 0.07);
  dish.name = 'rotating_radar';

  // Funnel and aft block with hangar
  add(slopedBlock(7, 7, 11, 1), topMat, 0, fb + 6, L * 0.05);
  add(new THREE.BoxGeometry(4.2, 0.8, 7), darkMat, 0, fb + 9.7, L * 0.05);
  add(slopedBlock(h.beam * 0.86, 6.6, L * 0.17, 0.9), topMat, 0, fb + 3.5, L * 0.2);
  add(new THREE.BoxGeometry(h.beam * 0.52, 4.6, 0.3), darkMat, 0, fb + 2.7, L * 0.2 + L * 0.085 - 0.1);

  // Close-in weapon mount on the hangar roof and anti-ship canisters amidships
  add(new THREE.CylinderGeometry(1.2, 1.4, 1.6, 12), topMat, 0, fb + 7.6, L * 0.255);
  add(new THREE.SphereGeometry(1.15, 14, 10), topMat, 0, fb + 9.2, L * 0.255);
  const gat = add(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 8), darkMat, 0, fb + 8.4, L * 0.255 + 2);
  gat.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const can = add(new THREE.CylinderGeometry(0.42, 0.42, 6, 10), darkMat, sx * 2.6, fb + 2.4 + i, L * 0.105);
      can.rotation.z = (Math.PI / 2) * 0.82 * sx;
    }
  }

  // Bridge windows, upper decks, satellite domes, boats, whip aerials and guard rails
  const bridgeZ = -L * 0.1 - L * 0.05;
  for (let i = -4; i <= 4; i++) add(new THREE.BoxGeometry(0.82, 0.95, 0.12), glassMat, i * 1.02, fb + 13.6, bridgeZ + 0.75);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.12, 0.8, 1), glassMat, sx * (h.beam * 0.33 - 0.72), fb + 13.5, bridgeZ + 2.6 + i * 1.5);
    add(slopedBlock(2.2, 1.2, 5, 0.2), topMat, sx * h.beam * 0.38, fb + 9.6, -L * 0.1 + 2);
    add(new THREE.SphereGeometry(1.25, 18, 12), domeMat, sx * 4.1, fb + 16.3, -L * 0.055);
    add(new THREE.SphereGeometry(0.85, 16, 10), domeMat, sx * 3.6, fb + 10.4, L * 0.17);
    const boat = add(new THREE.CapsuleGeometry(1.05, 4.6, 6, 12), boatMat, sx * (h.beam * 0.5 - 1.2), fb + 2.7, L * 0.035);
    boat.rotation.x = Math.PI / 2;
    for (const [z, y] of [[-L * 0.06, 15], [L * 0.02, 6], [L * 0.24, 7]] as const) {
      const whip = add(new THREE.CylinderGeometry(0.03, 0.08, 9, 5), darkMat, sx * h.beam * 0.3, fb + y + 4, z);
      whip.rotation.z = -sx * 0.14;
    }
    // Four fixed radar faces would be flush panels; these stand a little proud so they catch the light.
    add(new THREE.BoxGeometry(0.2, 3.2, 3.2), darkMat, sx * (h.beam * 0.33 - 0.55), fb + 11.6, -L * 0.075);
  }
  add(slopedBlock(5.6, 3.2, 6, 0.7), topMat, 0, fb + 16.6, -L * 0.085);
  add(slopedBlock(3.4, 2.2, 3.4, 0.5), topMat, 0, fb + 19.2, -L * 0.075);
  add(new THREE.SphereGeometry(1.6, 20, 14), domeMat, 0, fb + 17, -L * 0.13);
  for (const [y, w] of [[26, 6], [28, 3.6]] as const) add(new THREE.BoxGeometry(w, 0.22, 0.22), darkMat, 0, fb + y, -L * 0.07);
  const railGeo = new THREE.BoxGeometry(0.05, 1.05, 0.05);
  const posts = new THREE.InstancedMesh(railGeo, darkMat, 120);
  let k = 0;
  for (let i = 0; i < 60; i++) {
    const s = 0.1 + (i / 59) * 0.86;
    const half = Math.min(1, Math.pow(s / 0.34, 0.62)) * (s > 0.9 ? 1 - (s - 0.9) * 0.9 : 1) * h.beam * 0.5 - 0.15;
    const y = fb * (1 + 0.55 * Math.pow(Math.max(0, 1 - s / 0.35), 2)) + 0.5;
    for (const sx of [-1, 1]) posts.setMatrixAt(k++, m4.makeTranslation(sx * half, y, -L / 2 + s * L));
  }
  g.add(posts);

  // Flight deck marking
  const ringMark = add(new THREE.RingGeometry(4.6, 5, 32), hullMat, 0, fb + 0.32, L * 0.38);
  ringMark.rotation.x = -Math.PI / 2;
  return g;
}
