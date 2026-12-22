import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';

import type { Muscle } from './character-model';

const HIP_HEIGHT = 0.79;
const ARM_LENGTH = 0.265;
type CharacterModel = Awaited<ReturnType<typeof import('./character-model').loadCharacter>>;

export function createPlayer(onModelLoaded: () => void) {
  const model = new Group();
  const hips = new Group();
  hips.position.y = HIP_HEIGHT;
  model.add(hips);
  const body = new Group();
  body.position.y = -HIP_HEIGHT;
  hips.add(body);
  const placeholder = new Group();
  body.add(placeholder);
  let character: CharacterModel | undefined;
  const muscleLevels = { biceps: 1, chest: 1, legs: 1, back: 1 };
  let enduranceLevel = 1;

  const shirt = new MeshStandardMaterial({ color: '#bd783b' });
  const pants = new MeshStandardMaterial({ color: '#333b43' });
  const skin = new MeshStandardMaterial({ color: '#bd8463' });
  const hair = new MeshStandardMaterial({ color: '#322720' });
  const shoes = new MeshStandardMaterial({ color: '#24262a' });
  const sole = new MeshStandardMaterial({ color: '#a19c89' });

  function piece(
    parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial,
    x: number, y: number, z: number,
  ) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  piece(placeholder, new BoxGeometry(0.35, 0.2, 0.23), pants, 0, 0.83, 0);
  const torso = piece(placeholder, new CylinderGeometry(0.26, 0.19, 0.48, 10), shirt, 0, 1.15, 0);
  torso.scale.z = 0.63;
  piece(placeholder, new CylinderGeometry(0.066, 0.074, 0.14, 8), skin, 0, 1.41, 0);
  const head = piece(placeholder, new SphereGeometry(0.145, 12, 10), skin, 0, 1.57, -0.02);
  head.scale.y = 1.18;
  const haircut = piece(placeholder, new SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.51),
    hair, 0, 1.62, -0.011);
  haircut.scale.y = 0.86;
  piece(placeholder, new BoxGeometry(0.048, 0.053, 0.045), skin, 0, 1.56, -0.155);

  const legGeometry = new CapsuleGeometry(0.083, 0.23, 4, 8);
  const armGeometry = new CapsuleGeometry(0.052, 0.161, 4, 8);
  const kneeGeometry = new SphereGeometry(0.073, 8, 6);
  const elbowGeometry = new SphereGeometry(0.044, 8, 6);
  const limbs = [-1, 1].map(side => {
    const leg = new Group();
    leg.position.set(side * 0.105, HIP_HEIGHT, 0);
    const thigh = piece(leg, legGeometry, pants, 0, -0.18, 0);
    const shin = new Group();
    shin.position.y = -0.37;
    piece(shin, kneeGeometry, pants, 0, 0, 0);
    piece(shin, legGeometry, pants, 0, -0.17, 0);
    piece(shin, new BoxGeometry(0.167, 0.105, 0.28), shoes, 0, -0.35, -0.067);
    piece(shin, new BoxGeometry(0.168, 0.022, 0.28), sole, 0, -0.409, -0.067);
    leg.add(shin);
    placeholder.add(leg);

    const arm = new Group();
    arm.position.set(side * 0.24, 1.31, 0);
    piece(arm, armGeometry, skin, 0, -ARM_LENGTH / 2, 0);
    piece(arm, new CylinderGeometry(0.087, 0.077, 0.15, 8), shirt, 0, -0.03, 0);
    const forearm = new Group();
    piece(forearm, elbowGeometry, skin, 0, 0, 0);
    piece(forearm, armGeometry, skin, 0, -ARM_LENGTH / 2, 0);
    placeholder.add(arm, forearm);
    return { leg, thigh, shin, arm, forearm, side };
  });

  const down = new Vector3(0, -1, 0);
  const wrist = new Vector3();
  const direction = new Vector3();
  const bend = new Vector3();
  const elbow = new Vector3();

  function pose(stride: number) {
    hips.position.y = HIP_HEIGHT;
    hips.position.z = 0;
    hips.rotation.x = 0;
    if (character) {
      character.pose(stride);
      return;
    }
    for (const { leg, shin, arm, forearm, side } of limbs) {
      leg.rotation.x = side * stride;
      shin.rotation.x = 0;
      arm.rotation.set(-side * stride * 0.72, 0, side * 0.12);
      forearm.position.copy(down).multiplyScalar(ARM_LENGTH).applyQuaternion(arm.quaternion).add(arm.position);
      forearm.quaternion.copy(arm.quaternion);
    }
  }

  function poseBench(recline: number, padHeight: number, bar: Vector3, reach: number) {
    hips.position.y = MathUtils.lerp(HIP_HEIGHT, padHeight + 0.13, recline);
    hips.position.z = 0;
    hips.rotation.x = recline * Math.PI / 2;
    if (character) {
      character.pose(0, recline, bar, reach);
      return;
    }

    for (const { leg, shin } of limbs) {
      leg.rotation.x = -0.78 * recline;
      shin.rotation.x = -0.79 * recline;
    }
    poseGrip(bar, reach, 0.34);
  }

  function poseGrip(bar: Vector3, reach: number, gripWidth: number | Vector3) {
    for (const { arm, forearm, side } of limbs) {
      // Equal-length arm segments meet at an elbow bent outward from the grip.
      wrist.copy(bar);
      if (typeof gripWidth === 'number') wrist.x -= side * gripWidth;
      else wrist.addScaledVector(gripWidth, -side);
      body.worldToLocal(wrist);
      wrist.x -= arm.position.x;
      wrist.y -= arm.position.y;
      wrist.z -= arm.position.z;
      wrist.multiplyScalar(reach).addScaledVector(bend.set(side * 0.067, -0.505, -0.04), 1 - reach);
      const length = Math.min(wrist.length(), 2 * ARM_LENGTH - 0.001);
      direction.copy(wrist).normalize();
      bend.set(side, 0, 0.65);
      bend.addScaledVector(direction, -bend.dot(direction)).normalize();
      elbow.copy(direction).multiplyScalar(length / 2)
        .addScaledVector(bend, Math.sqrt(ARM_LENGTH ** 2 - (length / 2) ** 2));
      arm.quaternion.setFromUnitVectors(down, bend.copy(elbow).normalize());
      forearm.position.copy(arm.position).add(elbow);
      forearm.quaternion.setFromUnitVectors(down, direction.multiplyScalar(length).sub(elbow).normalize());
    }
  }

  function updateShape() {
    if (character) {
      character.setMuscleLevels(muscleLevels, enduranceLevel);
      return;
    }
    const thighs = 0.78 + Math.min((muscleLevels.legs - 1) * 0.17, 0.68);
    const back = Math.min((muscleLevels.back - 1) * 0.08, 0.32);
    torso.scale.set(0.72 + (enduranceLevel - 1) * 0.1 + back, 1, 0.51 + back);
    for (const { thigh } of limbs) thigh.scale.set(thighs, 1, thighs);
  }

  function setMuscleLevel(muscle: Muscle, level: number) {
    if (muscleLevels[muscle] === level) return;
    muscleLevels[muscle] = level;
    updateShape();
  }

  function setEnduranceLevel(level: number) {
    if (enduranceLevel === level) return;
    enduranceLevel = level;
    updateShape();
  }

  function poseCurl(lift: number, grips: readonly Vector3[]) {
    hips.position.y = HIP_HEIGHT;
    hips.position.z = 0;
    hips.rotation.x = 0;
    if (character) {
      character.poseCurl(lift, grips);
      return;
    }
    pose(0);
    for (const [index, { forearm }] of limbs.entries()) {
      forearm.rotation.x = MathUtils.lerp(0.13, 2.45, lift);
      grips[index].copy(down).multiplyScalar(ARM_LENGTH).applyQuaternion(forearm.quaternion)
        .add(forearm.position);
      body.localToWorld(grips[index]);
    }
  }

  const squatBar = new Vector3();
  function poseSquat(depth: number, rack: Vector3, carry: number, reach: number) {
    hips.position.y = HIP_HEIGHT - 0.33 * depth;
    hips.position.z = 0.2 * depth;
    hips.rotation.x = -0.33 * depth;
    body.localToWorld(squatBar.set(0, 1.44, 0.15));
    squatBar.lerp(rack, 1 - carry);
    if (character) {
      character.poseSquat(model, squatBar, reach);
    } else {
      for (const { leg, shin } of limbs) {
        leg.rotation.x = 1.39 * depth;
        shin.rotation.x = -1.65 * depth;
      }
      poseGrip(squatBar, reach, 0.43);
    }
    return squatBar;
  }

  pose(0);
  updateShape();
  void import('./character-model')
    .then(({ loadCharacter }) => loadCharacter(body, HIP_HEIGHT))
    .then(loaded => {
      character = loaded;
      updateShape();
      placeholder.removeFromParent();
      onModelLoaded();
    })
    .catch(error => console.warn('Не удалось загрузить модель персонажа', error));
  function posePullUp(bar: Vector3, gripOffset: Vector3, reach: number) {
    hips.position.y = HIP_HEIGHT;
    hips.position.z = 0;
    hips.rotation.x = 0;
    if (character) {
      character.posePullUp(bar, gripOffset, reach);
    } else {
      for (const { leg, shin } of limbs) {
        leg.rotation.x = -0.22 * reach;
        shin.rotation.x = 0.82 * reach;
      }
      poseGrip(bar, reach, gripOffset);
    }
  }

  return { model, pose, poseBench, poseCurl, poseSquat, posePullUp, setMuscleLevel, setEnduranceLevel };
}
