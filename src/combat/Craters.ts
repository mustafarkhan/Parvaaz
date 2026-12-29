import * as THREE from 'three';

const KEEP = 28;
const RINGS = 7;
const SPOKES = 28;

/** Burnt pits that stay behind where something went off on land. Each lies on the slope it was blown into. */
export class Craters {
  private readonly mats: THREE.MeshLambertMaterial[] = [];
  private readonly pits: THREE.Mesh[] = [];
  public ground: ((x: number, z: number) => number) | null = null;

  constructor(private readonly group: THREE.Group) {}

  public clear(): void {
    for (const p of this.pits.splice(0)) this.drop(p);
  }

  public add(at: THREE.Vector3, radiusM: number): void {
    if (!this.ground || typeof window === 'undefined') return;
    // Paving lies a little above the measured ground.
    const lift = THREE.MathUtils.clamp(at.y - this.ground(at.x, at.z), 0, 1.2) + 0.12;
    const turn = Math.random() * Math.PI * 2;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r <= RINGS; r++) {
      for (let s = 0; s <= SPOKES; s++) {
        const a = (s / SPOKES) * Math.PI * 2;
        const k = r / RINGS;
        const x = Math.cos(a) * k;
        const z = Math.sin(a) * k;
        // Earth thrown up into a ring around the hole.
        const rim = Math.exp(-(((k - 0.42) / 0.15) ** 2)) * radiusM * 0.09 * (0.7 + 0.3 * Math.sin(a * 3 + turn) + 0.2 * Math.sin(a * 7));
        pos.push(x * radiusM, this.ground(at.x + x * radiusM, at.z + z * radiusM) + lift + rim - at.y, z * radiusM);
        uv.push(0.5 + Math.cos(a + turn) * k * 0.5, 0.5 + Math.sin(a + turn) * k * 0.5);
        if (r === RINGS || s === SPOKES) continue;
        const i = r * (SPOKES + 1) + s;
        const j = i + SPOKES + 1;
        idx.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const pit = new THREE.Mesh(geo, this.material(this.pits.length % 2));
    pit.position.copy(at);
    pit.renderOrder = 1;
    pit.receiveShadow = true;
    this.group.add(pit);
    this.pits.push(pit);
    if (this.pits.length > KEEP) this.drop(this.pits.shift()!);
  }

  private drop(pit: THREE.Mesh): void {
    pit.removeFromParent();
    pit.geometry.dispose();
  }

  private material(i: number): THREE.MeshLambertMaterial {
    if (!this.mats[i]) {
      const map = new THREE.TextureLoader().load(`/textures/crater_${i ? 'b' : 'a'}.webp`);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      // Bare burnt earth has no sheen. The standard material gives it one, and it looks like fog.
      this.mats[i] = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, color: 0xb8aa9c, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    }
    return this.mats[i];
  }
}
