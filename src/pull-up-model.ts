import { Box3, Group, Mesh, Vector3, type BufferGeometry, type Material } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const url = `${import.meta.env.BASE_URL}models/horizontal%20bar/4541acba23fb4e82a8969f999545d54e.glb`;

export async function loadPullUpBar(wallZ: number, grip: Vector3) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.rotation.y = -Math.PI / 2;
  const bounds = new Box3().setFromObject(scene, true);
  // Object_32 is the straight section of the upper bar in the supplied export.
  const crossbar = scene.getObjectByName('Object_32');
  if (!crossbar) throw new Error('В модели не найдена верхняя перекладина');
  const center = crossbar.getWorldPosition(new Vector3());
  const scale = 1.28 / (bounds.max.x - bounds.min.x);
  const offset = new Vector3(grip.x - center.x * scale, grip.y - center.y * scale, wallZ - bounds.max.z * scale);
  grip.z = center.z * scale + offset.z;

  const model = new Group();
  const parts = new Map<Material, BufferGeometry[]>();
  scene.traverse(node => {
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return;
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld).scale(scale, scale, scale)
      .translate(offset.x, offset.y, offset.z);
    const index = geometry.getIndex();
    if (index && node.matrixWorld.determinant() < 0) {
      for (let i = 0; i < index.count; i += 3) {
        const second = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, second);
      }
    }
    const batch = parts.get(node.material);
    if (batch) batch.push(geometry);
    else parts.set(node.material, [geometry]);
  });
  for (const [material, geometries] of parts) {
    const merged = geometries.length > 1 ? mergeGeometries(geometries) : geometries[0];
    for (const geometry of merged ? [merged] : geometries) {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      model.add(mesh);
    }
  }
  return model;
}
