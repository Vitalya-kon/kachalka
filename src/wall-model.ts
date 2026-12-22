import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = `${import.meta.env.BASE_URL}models/wall/british_red_brick_wall_low_poly.glb`;

export async function loadWallSections(interior: Box3) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const roomSize = interior.getSize(new Vector3());
  const roomCenter = interior.getCenter(new Vector3());
  const walls = new Group();

  scene.traverse(node => {
    if (node instanceof Mesh) node.receiveShadow = true;
  });

  function section(x: number, z: number, width: number, rotation: number) {
    const placement = new Group();
    placement.position.set(x, interior.min.y, z);
    placement.rotation.y = rotation;
    const panel = new Group();
    panel.scale.set(width / size.x, roomSize.y / size.y, 0.065 / size.z);
    const copy = scene.clone();
    copy.position.set(-center.x, -bounds.min.y, -bounds.min.z);
    panel.add(copy);
    placement.add(panel);
    walls.add(placement);
  }

  // The scanned surface faces local +Z, so each section faces into the room.
  const inset = 0.006;
  const halfWidth = roomSize.x / 2;
  for (const x of [roomCenter.x - halfWidth / 2, roomCenter.x + halfWidth / 2]) {
    section(x, interior.min.z + inset, halfWidth, 0);
    section(x, interior.max.z - inset, halfWidth, Math.PI);
  }
  section(interior.min.x + inset, roomCenter.z, roomSize.z, Math.PI / 2);
  section(interior.max.x - inset, roomCenter.z, roomSize.z, -Math.PI / 2);

  return walls;
}
