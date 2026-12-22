import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each material on a fixed frame can be submitted once, including in the shadow pass.
export function batchStationFrame(model: Group) {
  const boxes = new Map<MeshStandardMaterial, Mesh<BoxGeometry, MeshStandardMaterial>[]>();
  for (const child of model.children) {
    if (!(child instanceof Mesh) || !(child.geometry instanceof BoxGeometry)) continue;
    const material = child.material;
    if (!(material instanceof MeshStandardMaterial)) continue;
    const batch = boxes.get(material);
    if (batch) batch.push(child);
    else boxes.set(material, [child]);
  }

  for (const [material, batch] of boxes) {
    if (batch.length < 2) continue;
    const geometry = mergeGeometries(batch.map(box => {
      box.updateMatrix();
      return box.geometry.clone().applyMatrix4(box.matrix);
    }));
    if (!geometry) continue;
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.remove(...batch);
    model.add(mesh);
  }
}
