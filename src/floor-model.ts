import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = `${import.meta.env.BASE_URL}models/floor/wood_floor_texture.glb`;

export async function loadFloor(width: number, depth: number) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  scene.position.sub(center);

  scene.traverse(node => {
    if (!(node instanceof Mesh)) return;
    node.receiveShadow = true;
    const uv = node.geometry.getAttribute('uv');
    // Keep the GLB's four repeats on the long side and the same tile scale in depth.
    for (let vertex = 0; vertex < uv.count; vertex++) {
      uv.setY(vertex, 0.5 + (uv.getY(vertex) - 0.5) * (depth / width));
    }
  });

  const floor = new Group();
  floor.scale.set(width / size.x, 1, depth / size.z);
  floor.add(scene);
  return floor;
}
