import { Bone, Box3, Group, MathUtils, Mesh, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = `${import.meta.env.BASE_URL}models/character2/uk_male01rigged_psx_style.glb`;
const down = new Vector3(0, -1, 0);

export type Muscle = 'biceps' | 'chest' | 'legs' | 'back';

export async function loadCharacter(body: Group, hipHeight: number) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const bounds = new Box3().setFromObject(scene, true);
  const scale = 1.74 / (bounds.max.y - bounds.min.y);
  const wrapper = new Group();
  const hip = new Vector3();
  const bones = new Map<string, Bone>();
  scene.traverse(node => {
    // The exported rig appends a numeric node ID to each bone name.
    if (node instanceof Bone) bones.set(node.name.replace(/_\d+$/, ''), node);
  });

  function bone(name: string) {
    const node = bones.get(name);
    if (!node) throw new Error(`Отсутствует кость ${name}`);
    return node;
  }

  bone('spine').getWorldPosition(hip);
  const chestCenter = bone('spine003').getWorldPosition(new Vector3());
  const chestBottom = bone('spine002').getWorldPosition(new Vector3()).y;
  const chestTop = bone('spine004').getWorldPosition(new Vector3()).y;
  const chestBones = new Set(['spine003', 'breastL', 'breastR'].map(bone));
  const backBones = new Set(['spine001', 'spine002', 'spine003', 'shoulderL', 'shoulderR'].map(bone));
  wrapper.rotation.y = Math.PI;
  wrapper.scale.setScalar(scale);
  const floorOffset = -bounds.min.y * scale;
  wrapper.position.set(hip.x * scale, floorOffset, hip.z * scale);

  const localDirection = new Vector3();
  const originalDirection = new Vector3();
  const inverseParent = new Quaternion();
  const correction = new Quaternion();

  function joint(name: string, childName: string) {
    const node = bone(name);
    const child = bone(childName);
    const rest = node.quaternion.clone();
    const axis = child.position.clone().normalize();
    const length = node.getWorldPosition(new Vector3()).distanceTo(child.getWorldPosition(new Vector3())) * scale;
    return {
      node, child, length,
      aim(worldDirection: Vector3) {
        node.parent!.getWorldQuaternion(inverseParent).invert();
        localDirection.copy(worldDirection).applyQuaternion(inverseParent).normalize();
        originalDirection.copy(axis).applyQuaternion(rest);
        node.quaternion.copy(rest).premultiply(correction.setFromUnitVectors(originalDirection, localDirection));
      },
    };
  }

  const limbs = ['L', 'R'].map((suffix, index) => {
    const side = index === 0 ? -1 : 1;
    return {
      side,
      upper: joint(`upper_arm${suffix}`, `forearm${suffix}`),
      lower: joint(`forearm${suffix}`, `hand${suffix}`),
      thigh: joint(`thigh${suffix}`, `shin${suffix}`),
      shin: joint(`shin${suffix}`, `foot${suffix}`),
      foot: joint(`foot${suffix}`, `toe${suffix}`),
    };
  });

  wrapper.add(scene);
  body.add(wrapper);
  scene.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = true;
      node.frustumCulled = false;
    }
  });

  const bodyRotation = new Quaternion();
  const legRotation = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  const direction = new Vector3();
  const shoulder = new Vector3();
  const hand = new Vector3();
  const elbow = new Vector3();
  const bend = new Vector3();

  const muscleBones = new Map<Bone, { length: number; muscle: 'biceps' | 'legs' }>(
    limbs.flatMap(({ upper, thigh }) => [
      [upper.node, { length: upper.child.position.length(), muscle: 'biceps' }],
      [thigh.node, { length: thigh.child.position.length(), muscle: 'legs' }],
    ]),
  );
  const plantedAnkles = limbs.map(({ thigh, shin }) => {
    const ankle = body.worldToLocal(thigh.node.getWorldPosition(new Vector3()));
    ankle.y -= thigh.length + shin.length;
    return ankle;
  });
  const muscleMeshes: Array<{
    mesh: SkinnedMesh; base: Float32Array; offsets: Record<Muscle | 'frame', Float32Array>;
  }> = [];
  scene.traverse(node => {
    if (!(node instanceof SkinnedMesh)) return;
    const segments = node.skeleton.bones.flatMap((bone, index) => {
      const segment = muscleBones.get(bone);
      if (!segment) return [];
      const toBone = node.skeleton.boneInverses[index].clone().multiply(node.bindMatrix);
      return [{ index, ...segment, toBone, toMesh: toBone.clone().invert() }];
    });
    const geometry = node.geometry.clone();
    const position = geometry.getAttribute('position');
    const indices = geometry.getAttribute('skinIndex');
    const weights = geometry.getAttribute('skinWeight');
    const base = Float32Array.from(position.array);
    const offsets = {
      biceps: new Float32Array(base.length), chest: new Float32Array(base.length),
      legs: new Float32Array(base.length), back: new Float32Array(base.length), frame: new Float32Array(base.length),
    };
    const vertex = new Vector3();
    const local = new Vector3();
    const fromBind = node.bindMatrix.clone().invert();

    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      let chestWeight = 0;
      let backWeight = 0;
      let torsoWeight = 0;
      for (let influence = 0; influence < 4; influence++) {
        const weight = weights.getComponent(i, influence);
        if (weight <= 0) continue;
        const index = indices.getComponent(i, influence);
        if (chestBones.has(node.skeleton.bones[index])) chestWeight += weight;
        if (backBones.has(node.skeleton.bones[index])) backWeight += weight;
        if (chestBones.has(node.skeleton.bones[index]) || backBones.has(node.skeleton.bones[index])) {
          torsoWeight += weight;
        }
        const segment = segments.find(candidate => candidate.index === index);
        if (!segment) continue;
        local.copy(vertex).applyMatrix4(segment.toBone);
        const bulge = 1 + weight * Math.sin(Math.PI * MathUtils.clamp(local.y / segment.length, 0, 1));
        local.x *= bulge;
        local.z *= bulge;
        local.applyMatrix4(segment.toMesh).sub(vertex);
        offsets[segment.muscle][i * 3] += local.x;
        offsets[segment.muscle][i * 3 + 1] += local.y;
        offsets[segment.muscle][i * 3 + 2] += local.z;
      }

      // Grow the front of the upper chest in bind pose so it follows the rig.
      local.copy(vertex).applyMatrix4(node.bindMatrix);
      const vertical = MathUtils.smoothstep(local.y, chestBottom, chestCenter.y)
        * (1 - MathUtils.smoothstep(local.y, chestCenter.y + 0.25, chestTop));
      const front = MathUtils.smoothstep(local.z, chestCenter.z, chestCenter.z + 0.55);
      const chestBulge = chestWeight * vertical * front;
      local.x += (local.x - chestCenter.x) * chestBulge * 0.11;
      local.z += chestBulge * 0.61;
      local.applyMatrix4(fromBind).sub(vertex);
      offsets.chest[i * 3] = local.x;
      offsets.chest[i * 3 + 1] = local.y;
      offsets.chest[i * 3 + 2] = local.z;

      // Broaden the lats and add depth on the posterior side of the upper torso.
      local.copy(vertex).applyMatrix4(node.bindMatrix);
      const backHeight = MathUtils.smoothstep(local.y, chestBottom - 0.30, chestCenter.y - 0.1)
        * (1 - MathUtils.smoothstep(local.y, chestCenter.y + 0.18, chestTop + 0.15));
      const rear = 1 - MathUtils.smoothstep(local.z, chestCenter.z - 0.26, chestCenter.z + 0.08);
      const backBulge = backWeight * backHeight * rear;
      local.x += (local.x - chestCenter.x) * backBulge * 0.85;
      local.z -= backBulge * 0.40;
      local.applyMatrix4(fromBind).sub(vertex);
      offsets.back[i * 3] = local.x;
      offsets.back[i * 3 + 1] = local.y;
      offsets.back[i * 3 + 2] = local.z;

      local.copy(vertex).applyMatrix4(node.bindMatrix);
      local.x += (local.x - chestCenter.x) * torsoWeight;
      local.applyMatrix4(fromBind).sub(vertex);
      offsets.frame[i * 3] = local.x;
      offsets.frame[i * 3 + 1] = local.y;
      offsets.frame[i * 3 + 2] = local.z;
    }

    node.geometry = geometry;
    muscleMeshes.push({ mesh: node, base, offsets });
  });

  function setMuscleLevels(levels: Record<Muscle, number>, enduranceLevel: number) {
    const bicepsGrowth = Math.min((levels.biceps - 1) * 0.18 - 0.26, 0.55);
    const chestGrowth = Math.min((levels.chest - 1) * 0.30 - 0.24, 0.96);
    const legGrowth = Math.min((levels.legs - 1) * 0.22 - 0.22, 0.68);
    const backGrowth = Math.min((levels.back - 1) * 0.32 - 0.24, 1);
    const frameGrowth = -0.28 + (enduranceLevel - 1) * 0.10;
    for (const { mesh, base, offsets } of muscleMeshes) {
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < base.length; i++) {
        position.array[i] = base[i] + offsets.biceps[i] * bicepsGrowth
          + offsets.chest[i] * chestGrowth + offsets.legs[i] * legGrowth + offsets.back[i] * backGrowth
          + offsets.frame[i] * frameGrowth;
      }
      position.needsUpdate = true;
    }
  }

  function aimPair(upper: ReturnType<typeof joint>, lower: ReturnType<typeof joint>, target: Vector3) {
    direction.copy(target).sub(upper.node.getWorldPosition(shoulder));
    const length = MathUtils.clamp(direction.length(),
      Math.abs(upper.length - lower.length) + 0.001, upper.length + lower.length - 0.001);
    direction.normalize();
    const along = (upper.length ** 2 - lower.length ** 2 + length ** 2) / (2 * length);
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    elbow.copy(direction).multiplyScalar(along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, upper.length ** 2 - along ** 2)));
    upper.aim(elbow);
    lower.aim(direction.multiplyScalar(length).sub(elbow));
  }

  function pose(stride: number, recline = 0, bar?: Vector3, reach = 0) {
    wrapper.position.y = MathUtils.lerp(floorOffset, hipHeight - hip.y * scale, recline);
    body.getWorldQuaternion(bodyRotation);

    for (const { side, upper, lower, thigh, shin, foot } of limbs) {
      const kneeAngle = MathUtils.lerp(side * stride, -0.65, recline);
      legRotation.setFromAxisAngle(axis, kneeAngle);
      thigh.aim(direction.copy(down).applyQuaternion(legRotation).applyQuaternion(bodyRotation));
      legRotation.setFromAxisAngle(axis, kneeAngle - 0.92 * recline);
      shin.aim(direction.copy(down).applyQuaternion(legRotation).applyQuaternion(bodyRotation));
      legRotation.setFromAxisAngle(axis, -Math.PI / 2 * recline);
      foot.aim(direction.set(0, -0.47, -0.88).applyQuaternion(legRotation).applyQuaternion(bodyRotation));

      upper.node.getWorldPosition(shoulder);
      legRotation.setFromAxisAngle(axis, -side * stride * 0.72);
      hand.set(side * 0.076, -(upper.length + lower.length) * 0.985, -0.025)
        .applyQuaternion(legRotation).applyQuaternion(bodyRotation).add(shoulder);
      if (bar) hand.lerp(direction.copy(bar).add(bend.set(-side * 0.34, 0, 0)), reach);

      bend.set(side, 0, 0.65).applyQuaternion(bodyRotation);
      aimPair(upper, lower, hand);
    }
  }

  function poseCurl(lift: number, grips: readonly Vector3[]) {
    pose(0);
    for (const [index, { side, upper, lower }] of limbs.entries()) {
      upper.aim(direction.set(side * 0.18, -1, -0.07).applyQuaternion(bodyRotation));
      legRotation.setFromAxisAngle(axis, MathUtils.lerp(0.13, 2.45, lift));
      direction.copy(down).applyQuaternion(legRotation).applyQuaternion(bodyRotation);
      lower.aim(direction);
      lower.child.getWorldPosition(grips[index]).addScaledVector(direction, 0.045);
    }
  }

  const stanceRotation = new Quaternion();
  const ankle = new Vector3();
  function poseSquat(stance: Group, bar: Vector3, reach: number) {
    wrapper.position.y = floorOffset;
    body.getWorldQuaternion(bodyRotation);
    stance.getWorldQuaternion(stanceRotation);
    for (const [index, { side, upper, lower, thigh, shin, foot }] of limbs.entries()) {
      // The hips move while the ankles stay fixed in the standing frame.
      stance.localToWorld(ankle.copy(plantedAnkles[index]));
      bend.set(side * 0.16, 0, -1).applyQuaternion(stanceRotation);
      aimPair(thigh, shin, ankle);
      foot.aim(direction.set(0, -0.47, -0.88).applyQuaternion(stanceRotation));

      upper.node.getWorldPosition(shoulder);
      hand.set(side * 0.07, -(upper.length + lower.length) * 0.97, -0.025)
        .applyQuaternion(bodyRotation).add(shoulder);
      hand.lerp(direction.copy(bar).add(bend.set(-side * 0.43, 0, 0)), reach);
      bend.set(side * 0.6, -1, 0.37).applyQuaternion(bodyRotation);
      aimPair(upper, lower, hand);
    }
  }

  function posePullUp(bar: Vector3, gripOffset: Vector3, reach: number) {
    wrapper.position.y = floorOffset;
    body.getWorldQuaternion(bodyRotation);
    for (const { side, upper, lower, thigh, shin, foot } of limbs) {
      thigh.aim(direction.set(0, -1, -0.22 * reach).applyQuaternion(bodyRotation));
      shin.aim(direction.set(0, -1, 0.68 * reach).applyQuaternion(bodyRotation));
      foot.aim(direction.set(0, -0.57, -0.81).applyQuaternion(bodyRotation));

      upper.node.getWorldPosition(shoulder);
      hand.set(side * 0.076, -(upper.length + lower.length) * 0.985, -0.025)
        .applyQuaternion(bodyRotation).add(shoulder);
      hand.lerp(direction.copy(bar).addScaledVector(gripOffset, -side), reach);
      bend.set(side * 0.6, -0.7, 0.4).applyQuaternion(bodyRotation);
      aimPair(upper, lower, hand);
    }
  }

  return { pose, poseCurl, poseSquat, posePullUp, setMuscleLevels };
}
