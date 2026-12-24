import { Group, MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { createPlayer } from './player';
import { createTimedTraining } from './timed-training';

type Player = ReturnType<typeof createPlayer>;

const REPS = 5;
const APPROACH = 0.45;
const MOUNT = 0.95;
const REP_TIME = 1.55;
const REPS_END = MOUNT + REPS * REP_TIME;
const FINISH = REPS_END + 0.72;
const GRIP_WIDTH = 0.31;
const HANG_HEIGHT = 0.28;
const WALL_ROTATION = -Math.PI / 2;
const FACING_WALL = Math.PI + WALL_ROTATION;

export function createPullUps(panel: HTMLElement, wallX: number, invalidateShadows: () => void) {
  const timing = createTimedTraining(panel, {
    muscle: 'Спина', storageKey: 'kachalka.back', reps: REPS, target: [0.39, 0.61],
  });
  const model = new Group();
  model.position.set(wallX, 0, 1.15);
  model.rotation.y = WALL_ROTATION;
  const grip = new Vector3(0, 2.10, 0);
  const wristCenter = new Vector3();
  const gripOffset = new Vector3(0, 0, GRIP_WIDTH);
  const standing = new Vector3();
  const entry = new Vector3();
  const viewPosition = new Vector3();
  const viewTarget = new Vector3();
  const blendedTarget = new Vector3();
  let ready = false;
  let elapsed: number | null = null;
  let resultTime = 0;
  let entryYaw = 0;
  let turn = 0;

  void import('./pull-up-model')
    .then(({ loadPullUpBar }) => loadPullUpBar(0, grip))
    .then(bar => {
      model.add(bar);
      model.localToWorld(standing.set(grip.x, 0, grip.z - 0.16));
      model.localToWorld(viewPosition.set(grip.x - 2.35, 1.83, grip.z - 1.95));
      model.localToWorld(viewTarget.set(grip.x, 1.27, grip.z - 0.1));
      model.localToWorld(wristCenter.copy(grip).add(new Vector3(0, -0.035, -0.036)));
      ready = true;
      invalidateShadows();
    })
    .catch(error => console.warn('Не удалось загрузить модель турника', error));

  function near(player: Player) {
    return ready && standing.distanceToSquared(player.model.position) <= 0.85 ** 2;
  }

  function start(player: Player) {
    if (elapsed !== null || !near(player)) return false;
    elapsed = 0;
    resultTime = 0;
    entry.copy(player.model.position);
    entryYaw = player.model.rotation.y;
    turn = Math.atan2(Math.sin(FACING_WALL - entryYaw), Math.cos(FACING_WALL - entryYaw));
    timing.start();
    return true;
  }

  function update(seconds: number, player: Player, canTrain = true, bonusExperience = 0) {
    if (elapsed === null) {
      const nearby = near(player);
      panel.hidden = !nearby;
      resultTime = nearby ? Math.max(0, resultTime - seconds) : 0;
      if (nearby && resultTime === 0) timing.message(canTrain ? 'E — начать подтягивания' : 'Отдохни перед следующим подходом');
      return;
    }

    elapsed += seconds;
    if (elapsed >= FINISH) {
      player.model.position.copy(standing);
      player.pose(0);
      player.setMuscleLevel('back', timing.complete(bonusExperience));
      resultTime = 3.5;
      elapsed = null;
      return;
    }

    const approach = MathUtils.smoothstep(elapsed, 0, APPROACH);
    const release = MathUtils.smoothstep(elapsed, REPS_END, FINISH);
    const hang = MathUtils.smoothstep(elapsed, APPROACH, MOUNT) * (1 - release);
    let lift = 0;
    if (elapsed >= MOUNT && elapsed < REPS_END) {
      const rep = (elapsed - MOUNT) / REP_TIME;
      const index = Math.floor(rep);
      const phase = rep - index;
      lift = Math.sin(Math.PI * phase) ** 2;
      timing.repetition(index, phase);
    } else if (elapsed >= REPS_END) {
      timing.message('Опускаемся на пол');
    }
    player.model.rotation.y = entryYaw + turn * approach;
    player.model.position.lerpVectors(entry, standing, approach);
    player.model.position.y += HANG_HEIGHT * hang + 0.38 * lift;
    player.posePullUp(wristCenter, gripOffset, hang);
  }

  function frameCamera(camera: PerspectiveCamera, followTarget: Vector3) {
    if (elapsed === null) return;
    const blend = MathUtils.smoothstep(elapsed, 0, MOUNT)
      * (1 - MathUtils.smoothstep(elapsed, REPS_END, FINISH));
    camera.position.lerp(viewPosition, blend);
    camera.lookAt(blendedTarget.lerpVectors(followTarget, viewTarget, blend));
  }

  return {
    model, start, update, frameCamera, score: timing.score, level: timing.level, stats: timing.stats,
    get active() { return elapsed !== null; },
    get visible() { return !panel.hidden; },
  };
}
