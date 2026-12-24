import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createThirdPerson } from './third-person';
import { createBenchPress } from './bench-press';
import { createDumbbellCurl } from './dumbbell-curl';
import { createBarbellSquat } from './barbell-squat';
import { createPullUps } from './pull-ups';
import { createEndurance } from './endurance';
import { mountShop } from './shop';
import { mountBackgroundMusic } from './background-music';
import { mountTouchControls } from './touch-controls';

function createRoom() {
  const room = new Group();
  const width = 9.6;
  const depth = 7.2;
  const wallHeight = 3.2;
  const wallThickness = 0.3;
  const back = -depth / 2 + wallThickness / 2;
  const left = -width / 2 + wallThickness / 2;
  const interior = new Box3(
    new Vector3(-width / 2 + wallThickness, 0, -depth / 2 + wallThickness),
    new Vector3(width / 2 - wallThickness, wallHeight, depth / 2 - wallThickness),
  );

  const concrete = new MeshStandardMaterial({ color: '#55504a' });
  const wallBacking = new MeshStandardMaterial({ color: '#694d43' });
  const metal = new MeshStandardMaterial({ color: '#434646', roughness: 0.65, metalness: 0.35 });
  const lightPanel = new MeshStandardMaterial({ color: '#ffe5ae', emissive: '#ffd087', emissiveIntensity: 2 });

  function box(
    x: number, y: number, z: number,
    sizeX: number, sizeY: number, sizeZ: number,
    material: MeshStandardMaterial,
  ) {
    const mesh = new Mesh(new BoxGeometry(sizeX, sizeY, sizeZ), material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    room.add(mesh);
    return mesh;
  }

  function pipe(from: Vector3, to: Vector3, radius: number) {
    const direction = to.clone().sub(from);
    const mesh = new Mesh(new CylinderGeometry(radius, radius, direction.length(), 12), metal);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
    room.add(mesh);
  }

  const baseHeight = 0.38;
  const sideWallDepth = depth - 2 * wallThickness;

  const slab = box(0, -baseHeight / 2, 0, width, baseHeight, depth, concrete);
  // Let the detailed surfaces fill depth first so the backing only shades exposed pixels.
  slab.renderOrder = 1;
  void import('./floor-model')
    .then(({ loadFloor }) => loadFloor(width, depth))
    .then(floor => {
      slab.position.y -= 0.003;
      room.add(floor);
    })
    .catch(error => console.warn('Не удалось загрузить модель пола', error));
  box(0, wallHeight + 0.1, 0, width, 0.2, depth, concrete).renderOrder = 1;
  void import('./ceiling-model')
    .then(({ loadCeiling }) => loadCeiling(width, depth, wallHeight))
    .then(ceiling => room.add(ceiling))
    .catch(error => console.warn('Не удалось загрузить модель потолка', error));

  for (const z of [back, -back]) {
    box(0, wallHeight / 2, z, width, wallHeight, wallThickness, wallBacking).renderOrder = 1;
  }
  for (const x of [left, -left]) {
    box(x, wallHeight / 2, 0, wallThickness, wallHeight, sideWallDepth, wallBacking).renderOrder = 1;
  }
  void import('./wall-model')
    .then(({ loadWallSections }) => loadWallSections(interior))
    .then(walls => room.add(walls))
    .catch(error => console.warn('Не удалось загрузить модель стены', error));

  const lampX = -1.65;
  const conduitZ = back + 0.23;
  const conduitY = 2.85;
  pipe(new Vector3(-3.85, 0.22, conduitZ), new Vector3(-3.85, conduitY, conduitZ), 0.045);
  pipe(new Vector3(-3.85, conduitY, conduitZ), new Vector3(3.65, conduitY, conduitZ), 0.045);
  for (const x of [-3.35, -0.75, 1.65, 3.45]) {
    box(x, conduitY, conduitZ - 0.03, 0.1, 0.14, 0.12, metal);
  }

  const lampZ = back + 0.56;
  box(lampX, conduitY, conduitZ + 0.12, 0.2, 0.15, 0.33, metal);
  box(lampX, 2.72, lampZ, 1.32, 0.21, 0.4, metal);
  box(lampX, 2.58, lampZ, 1.25, 0.07, 0.35, lightPanel);

  return { room, interior, lampX, lampZ };
}

export function mountBasement(
  container: HTMLElement, benchStatus: HTMLElement, fpsMeter: HTMLElement, curlPanel: HTMLElement,
  squatPanel: HTMLElement, pullUpPanel: HTMLElement,
) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  function invalidateShadows() {
    renderer.shadowMap.needsUpdate = true;
  }
  invalidateShadows();
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextrestored', invalidateShadows);
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Управление персонажем в подвале');
  canvas.setAttribute('aria-describedby', 'controls');
  container.prepend(canvas);
  mountBackgroundMusic(container, canvas);

  const scene = new Scene();
  const { room, interior, lampX, lampZ } = createRoom();
  scene.add(room);
  scene.add(new HemisphereLight('#dadce9', '#504238', 1.55));

  const fill = new DirectionalLight('#e5e9ff', 1);
  fill.position.set(6, 8, 4);
  fill.castShadow = true;
  fill.shadow.camera.left = fill.shadow.camera.bottom = -6;
  fill.shadow.camera.right = fill.shadow.camera.top = 6;
  fill.shadow.mapSize.set(1024, 1024);
  fill.shadow.normalBias = 0.025;
  scene.add(fill);

  const lamp = new SpotLight('#ffc178', 55, 10, Math.PI / 3, 0.72);
  lamp.position.set(lampX, 2.54, lampZ);
  lamp.target.position.set(-1.4, 0, -1.75);
  scene.add(lamp, lamp.target);

  const camera = new PerspectiveCamera(55, 1, 0.05, 35);
  const bench = createBenchPress(benchStatus, invalidateShadows);
  const curls = createDumbbellCurl(curlPanel, invalidateShadows);
  const doorCenterX = curls.model.position.x;
  const lockerBack = interior.max.x - 0.071;
  const lockerZ = interior.max.z - 1.15;
  const locker = new Box3(
    new Vector3(lockerBack - 0.423, interior.min.y, lockerZ - 0.19),
    new Vector3(lockerBack, interior.min.y + 1.8, lockerZ + 0.19),
  );
  void import('./door-model').then(({ loadDoor, loadElectricalBox, loadLocker }) => {
    void loadLocker(locker)
      .then(model => {
        room.add(model);
        invalidateShadows();
      })
      .catch(error => console.warn('Не удалось загрузить модель шкафчика', error));
    void loadDoor(interior, doorCenterX)
      .then(door => room.add(door))
      .catch(error => console.warn('Не удалось загрузить модель двери', error));
    void loadElectricalBox(interior, doorCenterX)
      .then(panel => room.add(panel))
      .catch(error => console.warn('Не удалось загрузить модель электрощита', error));
  });
  const squats = createBarbellSquat(squatPanel, invalidateShadows);
  const pullUps = createPullUps(pullUpPanel, interior.min.x + 0.035, invalidateShadows);
  const stations = [squats, curls, pullUps, bench];
  const activeStation = () => stations.find(station => station.active);
  const statsPanel = container.querySelector<HTMLElement>('#rpg-stats')!;
  const endurance = createEndurance(statsPanel);
  const muscleStats = [
    { name: 'biceps', station: curls }, { name: 'chest', station: bench },
    { name: 'legs', station: squats }, { name: 'back', station: pullUps },
  ].map(({ name, station }) => {
    const bar = statsPanel.querySelector<HTMLProgressElement>(`#rpg-${name}`)!;
    const text = bar.parentElement!.querySelector('span')!;
    return { station, bar, text };
  });

  function drawMuscles() {
    for (const { station, bar, text } of muscleStats) {
      const { level, progress, goal } = station.stats();
      text.textContent = `Ур. ${level}`;
      bar.max = goal;
      bar.value = progress;
    }
  }
  drawMuscles();
  statsPanel.hidden = false;
  const workoutAudio = new Audio(`${import.meta.env.BASE_URL}audio/workout.m4a`);
  workoutAudio.preload = 'auto';
  workoutAudio.volume = 0.65;

  function playWorkoutAudio() {
    void workoutAudio.play().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) workoutAudio.pause();
    else if (activeStation()) playWorkoutAudio();
  });

  const obstacles = [squats.bounds, curls.bounds, bench.bounds, locker];
  const player = createThirdPerson(canvas, camera, interior, obstacles, invalidateShadows);
  player.setEnduranceLevel(endurance.level());
  player.setMuscleLevel('biceps', curls.level());
  player.setMuscleLevel('chest', bench.level());
  player.setMuscleLevel('legs', squats.level());
  player.setMuscleLevel('back', pullUps.level());
  scene.add(player.model, ...stations.map(station => station.model));

  const shop = mountShop(container, canvas, endurance);
  const shopHint = container.querySelector<HTMLElement>('#shop-hint')!;
  const nearShop = () => locker.distanceToPoint(player.model.position) <= 0.85;
  let wasNearShop = false;

  function interact() {
    if (shop.visible) return;
    if (nearShop()) {
      shop.open();
      return;
    }
    endurance.update(Date.now());
    if (endurance.available && stations.some(station => station.start(player))) {
      endurance.start();
      playWorkoutAudio();
    }
  }

  const setTouchTraining = mountTouchControls(container, player.setTouchMovement, () => {
    const training = activeStation();
    if (training) training.score();
    else interact();
  });

  canvas.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const training = activeStation();
    if (event.code === 'Space' && training) {
      event.preventDefault();
      if (!event.repeat) training.score();
    } else if (event.code === 'KeyE' && !event.repeat && !training) {
      interact();
    }
  });

  function fullscreen() {
    return document.fullscreenElement === container || container.classList.contains('fullscreen-fallback');
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (width === 0 || height === 0) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const pixelRatio = fullscreen() ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
  }

  resize();
  new ResizeObserver(resize).observe(container);

  let fpsSampleStart: number | undefined;
  let fpsFrames = 0;
  function resetFps() {
    fpsSampleStart = undefined;
    fpsFrames = 0;
    fpsMeter.textContent = '— FPS';
  }

  container.addEventListener('playmodechange', () => {
    resize();
    resetFps();
  });
  document.addEventListener('visibilitychange', resetFps);

  let previousTime = performance.now();
  renderer.setAnimationLoop(time => {
    const seconds = MathUtils.clamp((time - previousTime) / 1000, 0, 0.05);
    previousTime = time;
    const training = activeStation();
    if (training) {
      training.update(seconds, player, true, endurance.bonusExperience);
      if (!training.active) {
        endurance.complete();
        player.setEnduranceLevel(endurance.level());
        drawMuscles();
        workoutAudio.pause();
        workoutAudio.currentTime = 0;
      }
      invalidateShadows();
    }
    player.update(seconds, !training && !shop.visible);
    const nearby = !training && nearShop();
    if (nearby && !wasNearShop) shop.open();
    wasNearShop = nearby;
    shopHint.hidden = !nearby || shop.visible;
    if (!training) {
      endurance.update(Date.now());
      for (const station of stations) station.update(seconds, player, endurance.available);
    }
    const displayed = training ?? [squats, curls, pullUps].find(station => station.visible) ?? bench;
    squatPanel.hidden = displayed !== squats;
    curlPanel.hidden = displayed !== curls;
    pullUpPanel.hidden = displayed !== pullUps;
    benchStatus.hidden = displayed !== bench || nearby;
    setTouchTraining(activeStation() !== undefined, nearby);
    training?.frameCamera(camera, player.viewTarget);
    renderer.render(scene, camera);

    if (fullscreen() && !document.hidden) {
      if (fpsSampleStart === undefined) {
        fpsSampleStart = time;
      } else {
        fpsFrames++;
        const elapsed = time - fpsSampleStart;
        if (elapsed >= 500) {
          fpsMeter.textContent = `${Math.round(fpsFrames * 1000 / elapsed)} FPS`;
          fpsSampleStart = time;
          fpsFrames = 0;
        }
      }
    }
  });
  return canvas;
}
