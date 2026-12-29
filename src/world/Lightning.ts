import * as THREE from 'three';

const MAX = 90;

/** A bolt is a string of flat ribbons that always face the viewer: a white-hot core in a wide blue glow. */
export function createBolt(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 4 * 3), 3));
  g.setAttribute('aOther', new THREE.BufferAttribute(new Float32Array(MAX * 4 * 3), 3));
  g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(MAX * 4 * 3), 3));
  g.setIndex(Array.from({ length: MAX }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
  return new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uGlow: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aOther;
        attribute vec3 aEdge;
        varying vec3 vEdge;
        void main() {
          vEdge = aEdge;
          vec4 here = modelViewMatrix * vec4(position, 1.0);
          vec4 there = modelViewMatrix * vec4(aOther, 1.0);
          vec3 along = normalize((there.xyz - here.xyz) * aEdge.y);
          vec3 side = normalize(cross(along, normalize(here.xyz)));
          // Never thinner than a few pixels, however far away it strikes.
          float wide = max(34.0, -here.z * 0.0075) * aEdge.z;
          here.xyz += side * aEdge.x * wide - along * aEdge.y * wide * 0.12;
          gl_Position = projectionMatrix * here;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vEdge;
        uniform float uGlow;
        void main() {
          float d = abs(vEdge.x);
          float core = smoothstep(0.13, 0.03, d);
          float halo = pow(1.0 - d, 3.0);
          vec3 col = vec3(1.0, 1.0, 1.0) * core * 2.2 + vec3(0.13, 0.17, 0.42) * halo;
          gl_FragColor = vec4(col * uGlow, clamp(core + halo * 0.5, 0.0, 1.0) * uGlow);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
}

export function layBolt(g: THREE.BufferGeometry, path: Array<[from: THREE.Vector3, to: THREE.Vector3, width: number]>): void {
  const [pos, other, edge] = ['position', 'aOther', 'aEdge'].map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const n = Math.min(MAX, path.length);
  for (let i = 0; i < n; i++) {
    const [a, b, w] = path[i];
    for (let k = 0; k < 4; k++) {
      const [p, q] = k < 2 ? [a, b] : [b, a];
      pos.setXYZ(i * 4 + k, p.x, p.y, p.z);
      other.setXYZ(i * 4 + k, q.x, q.y, q.z);
      // Side of the ribbon, which end, and how wide.
      edge.setXYZ(i * 4 + k, k % 2 ? 1 : -1, k < 2 ? 1 : -1, w);
    }
  }
  for (const at of [pos, other, edge]) at.needsUpdate = true;
  g.setDrawRange(0, n * 6);
}
