import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const library = new Map<string, Promise<THREE.Group>>();

/** `prepare` runs once per file, before the first copy is made, `finish` on this copy. Returns at once with an empty group (or `standIn`) that turns into public/models/<name>.glb when it arrives. */
export function createModelInstance(name: string, standIn?: THREE.Object3D, prepare?: (scene: THREE.Object3D) => void, finish?: (copy: THREE.Object3D) => void): THREE.Group {
  const holder = new THREE.Group();
  if (standIn) holder.add(standIn);
  if (typeof window === 'undefined') return holder;
  let model = library.get(name);
  if (!model) {
    model = new GLTFLoader().loadAsync(`/models/${name}.glb`).then((gltf) => {
      prepare?.(gltf.scene);
      return gltf.scene;
    });
    library.set(name, model);
  }
  model.then(
    (scene) => {
      if (standIn) holder.remove(standIn);
      const copy = scene.clone(true);
      finish?.(copy);
      holder.add(copy);
    },
    (err) => console.error(`Model ${name} failed to load.`, err)
  );
  return holder;
}
