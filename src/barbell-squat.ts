import {
  Box3, BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3,
  type PerspectiveCamera,
} from 'three';
import type { createPlayer } from './player';
import { createTimedTraining } from './timed-training';
import { batchStationFrame } from './station-geometry';

type Player = ReturnType<typeof createPlayer>;

const REPS = 5;
const SETUP = 0.8;
const STEP_OUT = SETUP + 0.65;
const REP_DURATION = 1.75;
const REPS_END = STEP_OUT + REPS * REP_DURATION;
const RE_RACK = REPS_END + 0.65;
const FINISH = RE_RACK + 0.72;
const BAR_WIDTH = 1.78;
const RACK_HEIGHT = 1.44;

export function createBarbellSquat(panel: HTMLElement, invalidateShadows: () => void) {
  const timing = createTimedTraining(panel, {
    muscle: 'Ноги', storageKey: 'kachalka.legs', reps: REPS, target: [0.63, 0.85],
  });

  const model = new Group();
  model.position.set(-3.05, 0, -2.22);
  const { x, z } = model.position;
  const bounds = new Box3(new Vector3(x - 0.77, 0, z - 0.41), new Vector3(x + 0.77, 2.03, z + 0.41));
  const rackPosition = new Vector3(x, RACK_HEIGHT, z);
  const underBar = new Vector3(x, 0, z + 0.15);
  const standing = new Vector3(x, 0, z + 0.93);
  const frame = new MeshStandardMaterial({ color: '#663f34', roughness: 0.73, metalness: 0.24 });
  const steel = new MeshStandardMaterial({ color: '#b7afa4', roughness: 0.43, metalness: 0.54 });
  const rubber = new MeshStandardMaterial({ color: '#292724' });

  function piece(width: number, height: number, depth: number, px: number, py: number, pz: number,
    material: MeshStandardMaterial) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
  }

  piece(1.39, 0.095, 0.1, 0, 1.94, -0.21, frame);
  piece(1.39, 0.075, 0.11, 0, 0.09, -0.21, frame);
  for (const side of [-1, 1]) {
    const upright = side * 0.61;
    piece(0.10, 1.98, 0.12, upright, 0.99, -0.21, frame);
    piece(0.17, 0.075, 0.82, upright, 0.04, 0, frame);
    for (const end of [-1, 1]) piece(0.18, 0.08, 0.07, upright, 0.041, end * 0.38, rubber);
    piece(0.11, 0.047, 0.29, upright, RACK_HEIGHT - 0.044, -0.105, steel);
    piece(0.11, 0.059, 0.045, upright, RACK_HEIGHT - 0.01, 0.032, steel);
  }

  batchStationFrame(model);
  const bar = new Group();
  model.add(bar);
  bar.position.y = RACK_HEIGHT;
  for (const [px, radius, length, material] of [
    [0, 0.022, BAR_WIDTH, steel], [-0.8, 0.19, 0.12, rubber], [0.8, 0.19, 0.12, rubber],
  ] as const) {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 12), material);
    mesh.position.x = px;
    mesh.rotation.z = Math.PI / 2;
    mesh.castShadow = true;
    bar.add(mesh);
  }
  void import('./barbell-model')
    .then(({ loadBarbell }) => loadBarbell(BAR_WIDTH))
    .then(mesh => {
      bar.clear();
      bar.add(mesh);
      invalidateShadows();
    })
    .catch(error => console.warn('Не удалось загрузить штангу для приседаний', error));

  const entry = new Vector3();
  const viewPosition = new Vector3(x + 2.1, 1.63, standing.z + 2.0);
  const viewTarget = new Vector3(x, 0.9, standing.z - 0.26);
  const blendedTarget = new Vector3();
  let elapsed: number | null = null;
  let resultTime = 0;
  let entryYaw = 0;
  let turn = 0;

  function near(player: Player) {
    return bounds.distanceToPoint(player.model.position) <= 0.75;
  }

  function start(player: Player) {
    if (elapsed !== null || !near(player)) return false;
    elapsed = 0;
    resultTime = 0;
    entry.copy(player.model.position);
    entryYaw = player.model.rotation.y;
    turn = Math.atan2(Math.sin(Math.PI - entryYaw), Math.cos(Math.PI - entryYaw));
    panel.hidden = false;
    timing.start();
    return true;
  }

  function update(seconds: number, player: Player, canTrain = true, bonusExperience = 0) {
    if (elapsed === null) {
      const nearby = near(player);
      panel.hidden = !nearby;
      resultTime = nearby ? Math.max(0, resultTime - seconds) : 0;
      if (nearby && resultTime === 0) timing.message(canTrain ? 'E — начать приседания' : 'Отдохни перед следующим подходом');
      return;
    }

    elapsed += seconds;
    const time = elapsed;
    let depth = 0;
    let carry = 1;
    let reach = 1;
    player.model.rotation.y = entryYaw + turn * MathUtils.smoothstep(time, 0, SETUP);
    if (time < SETUP) {
      player.model.position.lerpVectors(entry, underBar, MathUtils.smoothstep(time, 0, SETUP));
      carry = 0;
      reach = MathUtils.smoothstep(time, SETUP * 0.45, SETUP);
    } else if (time < STEP_OUT) {
      const step = MathUtils.smoothstep(time, SETUP, STEP_OUT);
      player.model.position.lerpVectors(underBar, standing, step);
      carry = step;
      timing.message('Штанга на плечах');
    } else if (time < REPS_END) {
      player.model.position.copy(standing);
      const rep = (time - STEP_OUT) / REP_DURATION;
      const attempt = Math.floor(rep);
      const phase = rep - attempt;
      depth = Math.sin(Math.PI * phase) ** 2;
      timing.repetition(attempt, phase);
    } else if (time < RE_RACK) {
      const step = MathUtils.smoothstep(time, REPS_END, RE_RACK);
      player.model.position.lerpVectors(standing, underBar, step);
      carry = 1 - step;
      timing.message('Возвращаем штангу на стойки');
    } else if (time < FINISH) {
      const step = MathUtils.smoothstep(time, RE_RACK, FINISH);
      player.model.position.lerpVectors(underBar, standing, step);
      carry = 0;
      reach = 1 - step;
    } else {
      player.model.position.copy(standing);
      player.setMuscleLevel('legs', timing.complete(bonusExperience));
      player.pose(0);
      bar.position.copy(rackPosition).sub(model.position);
      resultTime = 3.5;
      elapsed = null;
      return;
    }

    bar.position.copy(player.poseSquat(depth, rackPosition, carry, reach)).sub(model.position);
  }

  function frameCamera(camera: PerspectiveCamera, followTarget: Vector3) {
    if (elapsed === null) return;
    const weight = MathUtils.smoothstep(elapsed, 0, STEP_OUT)
      * (1 - MathUtils.smoothstep(elapsed, REPS_END, FINISH));
    camera.position.lerp(viewPosition, weight);
    camera.lookAt(blendedTarget.lerpVectors(followTarget, viewTarget, weight));
  }

  return {
    model, bounds, start, update, frameCamera, score: timing.score, level: timing.level, stats: timing.stats,
    get active() { return elapsed !== null; },
    get visible() { return !panel.hidden; },
  };
}
