import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = `${import.meta.env.BASE_URL}models/barbell/barbell_dumbell.glb`;
const dumbbellParts = ['Cylinder006_Silver_scratched_metal_0', 'Sekizgen002_Stained_black_metal_0'];
let equipment: Promise<Group> | undefined;

async function copyEquipment() {
  equipment ??= new GLTFLoader().loadAsync(url).then(({ scene }) => scene);
  return (await equipment).clone();
}

export async function loadBarbell(width: number) {
  const scene = await copyEquipment();
  const shaft = scene.getObjectByName('Cylinder002_Silver_scratched_metal_0');
  if (!(shaft instanceof Mesh)) throw new Error('В модели не найден гриф штанги');

  for (const name of dumbbellParts) {
    scene.getObjectByName(name)?.removeFromParent();
  }

  const shaftBounds = new Box3().setFromObject(shaft, true);
  const center = shaftBounds.getCenter(new Vector3());
  scene.position.sub(center);
  scene.traverse(node => {
    if (node instanceof Mesh) node.castShadow = true;
  });

  const barbell = new Group();
  barbell.scale.setScalar(width / (shaftBounds.max.x - shaftBounds.min.x));
  barbell.add(scene);
  return barbell;
}

export async function loadDumbbell(width: number) {
  const scene = await copyEquipment();
  const shaft = scene.getObjectByName(dumbbellParts[0]);
  const plates = scene.getObjectByName(dumbbellParts[1]);
  if (!(shaft instanceof Mesh) || !(plates instanceof Mesh)) {
    throw new Error('В модели не найдены гриф или блины гантели');
  }

  const center = new Box3().setFromObject(shaft, true).getCenter(new Vector3());
  const parts = new Group();
  parts.attach(shaft);
  parts.attach(plates);
  const bounds = new Box3().setFromObject(parts, true);
  parts.position.sub(center);
  shaft.castShadow = plates.castShadow = true;

  const dumbbell = new Group();
  dumbbell.scale.setScalar(width / (bounds.max.x - bounds.min.x));
  dumbbell.add(parts);
  return dumbbell;
}
