import {
  Box3, BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3,
  type PerspectiveCamera,
} from 'three';
import type { createPlayer } from './player';
import { createTimedTraining } from './timed-training';
import { batchStationFrame } from './station-geometry';

type Player = ReturnType<typeof createPlayer>;

const REPS = 6;
const PICKUP = 0.9;
const REP_TIME = 1.65;
const REPS_END = PICKUP + REPS * REP_TIME;
const FINISH = REPS_END + 0.75;
export function createDumbbellCurl(panel: HTMLElement, invalidateShadows: () => void) {
  const timing = createTimedTraining(panel, {
    muscle: 'Бицепс', storageKey: 'kachalka.biceps', reps: REPS, target: [0.39, 0.61],
  });

  const model = new Group();
  model.position.set(2.42, 0, -1.87);
  const { x, z } = model.position;
  const bounds = new Box3(new Vector3(x - 0.61, 0, z - 0.25), new Vector3(x + 0.61, 0.9, z + 0.25));
  const rack = new MeshStandardMaterial({ color: '#49655b', metalness: 0.24, roughness: 0.68 });
  const mat = new MeshStandardMaterial({ color: '#3a302a' });
  const steel = new MeshStandardMaterial({ color: '#a29c94', metalness: 0.48, roughness: 0.44 });

  function piece(width: number, height: number, depth: number, px: number, py: number, pz: number,
    material: MeshStandardMaterial) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
  }

  piece(1.22, 0.08, 0.5, 0, 0.73, 0, rack);
  piece(1.16, 0.028, 0.44, 0, 0.784, 0, mat);
  piece(1.12, 0.08, 0.12, 0, 0.39, -0.15, rack);
  for (const side of [-1, 1]) {
    piece(0.09, 0.69, 0.1, side * 0.48, 0.365, -0.02, rack);
    piece(0.16, 0.055, 0.46, side * 0.48, 0.028, 0, rack);
  }

  batchStationFrame(model);
  const grips = [new Vector3(), new Vector3()];
  const rest = [new Vector3(0.3, 0.88, 0), new Vector3(-0.3, 0.88, 0)];
  const weights = rest.map(position => {
    const prop = new Group();
    prop.position.copy(position);
    for (const [px, radius, length, material] of [
      [0, 0.018, 0.32, steel], [-0.12, 0.079, 0.055, mat], [0.12, 0.079, 0.055, mat],
    ] as const) {
      const part = new Mesh(new CylinderGeometry(radius, radius, length, 8), material);
      part.rotation.z = Math.PI / 2;
      part.position.x = px;
      part.castShadow = true;
      prop.add(part);
    }
    model.add(prop);
    return prop;
  });

  void import('./barbell-model')
    .then(({ loadDumbbell }) => loadDumbbell(0.32))
    .then(dumbbell => {
      for (const prop of weights) {
        prop.clear();
        prop.add(dumbbell.clone());
      }
      invalidateShadows();
    })
    .catch(error => console.warn('Не удалось загрузить модель гантели', error));

  const entry = new Vector3();
  const standing = new Vector3(x, 0, z + 0.67);
  const viewPosition = new Vector3(x - 1.9, 1.75, z + 2.98);
  const target = new Vector3(x, 0.98, standing.z - 0.08);
  const cameraTarget = new Vector3();
  const held = new Vector3();
  let elapsed: number | null = null;
  let resultTime = 0;
  let entryYaw = 0;
  let turn = 0;

  function near(player: Player) {
    return bounds.distanceToPoint(player.model.position) <= 0.87;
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
      if (nearby && resultTime === 0) timing.message(canTrain ? 'E — начать подъём гантелей' : 'Отдохни перед следующим подходом');
      return;
    }

    elapsed += seconds;
    const time = elapsed;
    const pickup = MathUtils.smoothstep(time, 0, PICKUP);
    const carry = pickup * (1 - MathUtils.smoothstep(time, REPS_END, FINISH));
    player.model.rotation.y = entryYaw + turn * pickup;
    player.model.position.lerpVectors(entry, standing, pickup);

    const lifting = time >= PICKUP && time < REPS_END;
    const rep = (time - PICKUP) / REP_TIME;
    const attempt = Math.floor(rep);
    const phase = rep - attempt;
    player.poseCurl(lifting ? Math.sin(Math.PI * phase) ** 2 : 0, grips);
    for (const [index, prop] of weights.entries()) {
      held.copy(grips[index]).sub(model.position);
      prop.position.lerpVectors(rest[index], held, carry);
      prop.rotation.y = carry * Math.PI;
    }

    if (time >= FINISH) {
      player.setMuscleLevel('biceps', timing.complete(bonusExperience));
      player.pose(0);
      resultTime = 3.5;
      elapsed = null;
    } else if (lifting) {
      timing.repetition(attempt, phase);
    } else {
      timing.message(time < PICKUP ? 'Приготовься' : 'Возвращаем гантели на стойку');
    }
  }

  return {
    model, bounds, start, score: timing.score, update, level: timing.level, stats: timing.stats,
    get active() { return elapsed !== null; },
    get visible() { return !panel.hidden; },
    frameCamera(camera: PerspectiveCamera, followTarget: Vector3) {
      if (elapsed === null) return;
      const weight = MathUtils.smoothstep(elapsed, 0, PICKUP)
        * (1 - MathUtils.smoothstep(elapsed, REPS_END, FINISH));
      camera.position.lerp(viewPosition, weight);
      camera.lookAt(cameraTarget.lerpVectors(followTarget, target, weight));
    },
  };
}
