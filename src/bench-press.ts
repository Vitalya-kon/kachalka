import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import type { createPlayer } from './player';
import { createTimedTraining } from './timed-training';
import { batchStationFrame } from './station-geometry';

type Player = ReturnType<typeof createPlayer>;

const REP_COUNT = 5;
const BAR_WIDTH = 1.78;
const BAR_BOTTOM = 0.91;
const MOUNT_END = 0.9;
const LIFT_END = MOUNT_END + 0.65;
const REP_DURATION = 1.5;
const REPS_END = LIFT_END + REP_COUNT * REP_DURATION;
const RACK_END = REPS_END + 0.65;
const STAND_END = RACK_END + 0.9;

export function createBenchPress(hud: HTMLElement, invalidateShadows: () => void) {
  const timing = createTimedTraining(hud, {
    muscle: 'Грудь', storageKey: 'kachalka.chest', reps: REP_COUNT, target: [0.67, 0.89],
  });
  const model = new Group();
  model.position.set(-0.74, 0, -1.32);
  const { x, z } = model.position;
  const padHeight = 0.60;
  const lyingPosition = new Vector3(x, 0, z + 0.35);
  const rackPosition = new Vector3(x, 1.15, z - 0.40);
  const topPosition = new Vector3(x, 1.24, z - 0.18);
  const bottomPosition = new Vector3(x, BAR_BOTTOM, z - 0.10);
  const bounds = new Box3(new Vector3(x - 0.64, 0, z - 0.67), new Vector3(x + 0.64, 1.36, z + 0.53));

  const frame = new MeshStandardMaterial({ color: '#49655b', roughness: 0.72, metalness: 0.25 });
  const rubber = new MeshStandardMaterial({ color: '#242322' });
  const vinyl = new MeshStandardMaterial({ color: '#653633', roughness: 0.65 });
  const steel = new MeshStandardMaterial({ color: '#b5ada4', roughness: 0.35, metalness: 0.58 });
  const weights = new MeshStandardMaterial({ color: '#474440', roughness: 0.8, metalness: 0.35 });

  function box(material: MeshStandardMaterial, px: number, py: number, pz: number,
    width: number, height: number, depth: number) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(px, py, pz);
    model.add(mesh);
  }

  box(frame, 0, 0.31, -0.10, 0.13, 0.1, 0.99);
  box(frame, 0, padHeight - 0.13, -0.16, 0.36, 0.1, 1.18);
  box(vinyl, 0, padHeight - 0.05, -0.16, 0.47, 0.1, 1.22);

  for (const pz of [-0.52, 0.39]) {
    box(frame, 0, 0.25, pz, 0.11, 0.5, 0.11);
    box(frame, 0, 0.052, pz, 0.78, 0.075, 0.14);
    for (const side of [-1, 1]) box(rubber, 0.39 * side, 0.046, pz, 0.11, 0.084, 0.16);
  }

  const bar = new Group();
  const fallbackBar = new Group();
  bar.add(fallbackBar);
  model.add(bar);
  function barPart(material: MeshStandardMaterial, px: number, radius: number, width: number) {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, width, 16), material);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.x = px;
    mesh.castShadow = true;
    fallbackBar.add(mesh);
  }

  barPart(steel, 0, 0.022, BAR_WIDTH);
  for (const side of [-1, 1]) {
    const upright = 0.55 * side;
    box(frame, upright, 0.55, -0.53, 0.095, 1.1, 0.11);
    box(frame, upright, 0.055, -0.52, 0.12, 0.1, 0.31);
    box(steel, upright, 1.11, -0.44, 0.10, 0.04, 0.19);
    box(steel, upright, 1.145, -0.51, 0.10, 0.07, 0.04);
    barPart(steel, side * 0.65, 0.043, 0.07);
    barPart(weights, side * 0.735, 0.19, 0.098);
    barPart(weights, side * 0.806, 0.15, 0.045);
    barPart(steel, side * 0.848, 0.039, 0.037);
  }
  batchStationFrame(model);
  void import('./barbell-model')
    .then(({ loadBarbell }) => loadBarbell(BAR_WIDTH))
    .then(mesh => {
      bar.add(mesh);
      fallbackBar.removeFromParent();
      invalidateShadows();
    })
    .catch(error => console.warn('Не удалось загрузить модель штанги', error));

  const barWorld = rackPosition.clone();
  const entry = new Vector3();
  const exit = new Vector3();
  const viewPosition = new Vector3();
  const viewTarget = new Vector3(x, 0.79, z - 0.05);
  const blendedTarget = new Vector3();
  let elapsed: number | null = null;
  let finishMessageTime = 0;
  let entryYaw = 0;
  let turn = 0;
  let exitYaw = 0;

  function setBar(position: Vector3) {
    barWorld.copy(position);
    bar.position.copy(position).sub(model.position);
  }
  setBar(rackPosition);

  function nearBench(position: Vector3) {
    return bounds.distanceToPoint(position) <= 0.82;
  }

  function start(player: Player) {
    if (elapsed !== null || !nearBench(player.model.position)) return false;
    elapsed = 0;
    finishMessageTime = 0;
    bottomPosition.y = BAR_BOTTOM + Math.min(timing.level() - 1, 4) * 0.014;
    entry.copy(player.model.position);
    entryYaw = player.model.rotation.y;
    turn = Math.atan2(Math.sin(Math.PI - entryYaw), Math.cos(Math.PI - entryYaw));

    const side = entry.x >= x ? 1 : -1;
    exit.set(x + side * 1.02, 0, z + 0.47);
    exitYaw = entryYaw + turn - side * Math.PI / 2;
    viewPosition.set(x + side * 2.55, 1.84, z + 1.22);
    timing.start();
    return true;
  }

  const heightPosition = new Vector3();

  function update(seconds: number, player: Player, canTrain = true, bonusExperience = 0) {
    if (elapsed === null) {
      finishMessageTime = Math.max(0, finishMessageTime - seconds);
      if (finishMessageTime > 0) return;
      const nearby = nearBench(player.model.position);
      if (nearby) timing.message(canTrain ? 'E — начать жим' : 'Отдохни перед следующим подходом');
      else timing.message('Подойди к тренажёру и нажми E', false);
      return;
    }

    elapsed += seconds;
    const time = elapsed;
    let recline = 1;
    let reach = 1;
    if (time < MOUNT_END) {
      recline = MathUtils.smoothstep(time, 0, MOUNT_END);
      reach = 0;
      player.model.position.lerpVectors(entry, lyingPosition, recline);
    } else if (time < LIFT_END) {
      reach = MathUtils.smoothstep(time, MOUNT_END, MOUNT_END + 0.32);
      setBar(heightPosition.lerpVectors(rackPosition, topPosition,
        MathUtils.smoothstep(time, MOUNT_END + 0.32, LIFT_END)));
      player.model.position.copy(lyingPosition);
    } else if (time < REPS_END) {
      const rep = (time - LIFT_END) / REP_DURATION;
      const attempt = Math.floor(rep);
      const phase = rep - attempt;
      const lowering = (1 - Math.cos(rep * 2 * Math.PI)) / 2;
      setBar(heightPosition.lerpVectors(topPosition, bottomPosition, lowering));
      timing.repetition(attempt, phase);
    } else if (time < RACK_END) {
      timing.message('Возвращаем штангу на стойки');
      setBar(heightPosition.lerpVectors(topPosition, rackPosition,
        MathUtils.smoothstep(time, REPS_END, REPS_END + 0.36)));
      reach = 1 - MathUtils.smoothstep(time, REPS_END + 0.36, RACK_END);
    } else if (time < STAND_END) {
      recline = 1 - MathUtils.smoothstep(time, RACK_END, STAND_END);
      reach = 0;
      player.model.position.lerpVectors(exit, lyingPosition, recline);
    } else {
      player.model.position.copy(exit);
      player.model.rotation.y = exitYaw;
      player.setMuscleLevel('chest', timing.complete(bonusExperience));
      player.pose(0);
      setBar(rackPosition);
      finishMessageTime = 2.8;
      elapsed = null;
      return;
    }

    const benchYaw = entryYaw + turn * MathUtils.smoothstep(time, 0, MOUNT_END * 0.55);
    player.model.rotation.y = MathUtils.lerp(benchYaw, exitYaw,
      MathUtils.smoothstep(time, RACK_END + 0.35, STAND_END));
    player.poseBench(recline, padHeight, barWorld, reach);
  }

  function frameCamera(camera: PerspectiveCamera, followTarget: Vector3) {
    if (elapsed === null) return;
    const blend = MathUtils.smoothstep(elapsed, 0, MOUNT_END)
      * (1 - MathUtils.smoothstep(elapsed, RACK_END, STAND_END));
    camera.position.lerp(viewPosition, blend);
    camera.lookAt(blendedTarget.lerpVectors(followTarget, viewTarget, blend));
  }

  return {
    model, bounds, start, update, frameCamera, score: timing.score, level: timing.level, stats: timing.stats,
    get active() { return elapsed !== null; },
  };
}
