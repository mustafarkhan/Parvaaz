import * as THREE from 'three';
import { drawAfterSky } from '../shaders/GlowPass';

let material: THREE.MeshBasicMaterial | null = null;

/** Eight-metre-wide blur of two four-bladed propellers turning against each other. */
function propellerMaterial(): THREE.MeshBasicMaterial {
  if (material) return material;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const blade = Math.pow(Math.abs(Math.cos(Math.atan2(dy, dx) * 2)), 10);
      const inside = r > 0.12 && r < 0.98 ? 1 : 0;
      const tip = r > 0.9 && r < 0.98;
      const i = (y * size + x) * 4;
      img.data[i] = tip ? 150 : 34;
      img.data[i + 1] = tip ? 126 : 35;
      img.data[i + 2] = tip ? 50 : 38;
      img.data[i + 3] = inside * (tip ? 60 : 26 + blade * 72 * (1 - r * 0.45));
    }
  }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  material = new THREE.MeshBasicMaterial({ map, color: 0x1c1c1c, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  return material;
}

export function createPropellerDiscs(x: number, y: number, z: number, radius = 2.9): THREE.Group {
  const hub = new THREE.Group();
  hub.position.set(x, y, z);
  for (const dir of [1, -1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), propellerMaterial());
    disc.position.z = dir * 0.45;
    disc.onBeforeRender = () => {
      disc.rotation.z = dir * performance.now() * 0.011;
    };
    drawAfterSky(disc, 0.1);
    hub.add(disc);
  }
  return hub;
}
