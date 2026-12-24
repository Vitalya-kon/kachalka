import { Box3, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const wallInset = 0.071;

export async function loadLocker(bounds: Box3) {
  const url = `${import.meta.env.BASE_URL}models/locker/locker.glb`;
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.rotation.y = Math.PI;
  scene.position.set(bounds.min.x, bounds.min.y, bounds.getCenter(new Vector3()).z);
  scene.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return scene;
}

export async function loadDoor(interior: Box3, centerX: number) {
  const url = `${import.meta.env.BASE_URL}models/door/door.glb`;
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.name = 'Door';
  scene.rotation.y = -Math.PI / 2;
  const bounds = new Box3().setFromObject(scene, true);
  const scale = 2.1 / bounds.getSize(new Vector3()).y;
  scene.scale.setScalar(scale);

  // Align the bottom edge with the floor and the back face with the brick surface.
  scene.position.set(
    centerX - bounds.getCenter(new Vector3()).x * scale,
    interior.min.y - bounds.min.y * scale,
    interior.max.z - wallInset - bounds.max.z * scale,
  );
  scene.traverse(node => {
    if (node instanceof Mesh) node.receiveShadow = true;
  });
  return scene;
}

export async function loadElectricalBox(interior: Box3, doorCenterX: number) {
  const url = `${import.meta.env.BASE_URL}models/electric-box/electrical-box.glb`;
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.scale.setScalar(0.32);
  const depth = new Box3().setFromObject(scene).max.z;
  scene.position.set(doorCenterX + 1.12, interior.min.y + 1.45, interior.max.z - wallInset - depth);
  scene.traverse(node => {
    if (node instanceof Mesh) node.receiveShadow = true;
  });
  return scene;
}
