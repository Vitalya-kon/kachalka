import { Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Decoded offline from arc-ceiling-acoustic.glb to avoid loading a Draco worker.
const url = `${import.meta.env.BASE_URL}models/celling/arc-ceiling-acoustic-runtime.glb`;

export async function loadCeiling(width: number, depth: number, height: number) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());

  scene.position.x -= center.x;
  scene.position.y -= bounds.max.y;
  scene.position.z -= center.z;

  const ceiling = new Group();
  ceiling.position.y = height - 0.002;
  ceiling.scale.set(width / size.x, 1, depth / size.z);
  ceiling.add(scene);
  return ceiling;
}
