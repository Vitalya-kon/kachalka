import { Box3, MathUtils, PerspectiveCamera, Ray, Vector3 } from 'three';
import { createPlayer } from './player';
import { createFootsteps } from './footsteps';

const WALK_SPEED = 2.65;
const PLAYER_RADIUS = 0.36;
const BOOM_LENGTH = 2.95;
const MOUSE_SENSITIVITY = 0.003;
const TOUCH_SENSITIVITY = 0.00975;
const walkKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);

export function createThirdPerson(
  
  canvas: HTMLCanvasElement, camera: PerspectiveCamera, interior: Box3, obstacles: Box3[],
  invalidateShadows: () => void,
) {
  let lastStride: number | undefined;
  const player = createPlayer(() => {
    lastStride = undefined;
    invalidateShadows();
  });
  const { model, pose } = player;
  model.position.set(0.55, 0, 0.35);

  const keys = new Set<string>();
  const footsteps = createFootsteps();
  let touchSide = 0;
  let touchForward = 0;
  let yaw = 0.16;
  let pitch = 0.29;
  let dragPointer: number | null = null;
  let dragged = false;
  let dragX = 0;
  let dragY = 0;

  canvas.addEventListener('keydown', event => {
    if (event.code === 'Escape' && document.pointerLockElement === canvas) {
      document.exitPointerLock();
      return;
    }
    if (!walkKeys.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat) footsteps.unlock();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => keys.clear());
  canvas.addEventListener('blur', () => {
    keys.clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  });

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || dragPointer !== null || document.pointerLockElement === canvas) return;
    canvas.focus({ preventScroll: true });
    dragPointer = event.pointerId;
    dragged = false;
    dragX = event.clientX;
    dragY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('click', event => {
    if (event.pointerType === 'mouse' && !dragged && document.pointerLockElement !== canvas) {
      // Dragging remains available if the browser blocks pointer lock.
      void canvas.requestPointerLock?.()?.catch(() => {});
    }
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (dragPointer === event.pointerId) dragPointer = null;
  });
  canvas.closest('.basement')?.addEventListener('pointerup', event => {
    if ((event as PointerEvent).pointerType === 'touch') footsteps.unlock();
  });
  canvas.closest('.basement')?.addEventListener('click', event => {
    if ((event as PointerEvent).pointerType === 'touch') footsteps.unlock();
  });
  document.addEventListener('pointerlockchange', () => {
    dragPointer = null;
    keys.clear();
  });
  document.addEventListener('pointermove', event => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && dragPointer !== event.pointerId) return;

    const dx = locked ? event.movementX : event.clientX - dragX;
    const dy = locked ? event.movementY : event.clientY - dragY;
    if (!locked && (dx !== 0 || dy !== 0)) dragged = true;
    dragX = event.clientX;
    dragY = event.clientY;
    const rotated = canvas.parentElement?.classList.contains('landscape-rotated');
    const sensitivity = event.pointerType === 'touch' ? TOUCH_SENSITIVITY : MOUSE_SENSITIVITY;
    yaw -= (rotated ? dy : dx) * sensitivity;
    pitch = MathUtils.clamp(pitch + (rotated ? -dx : dy) * sensitivity, -0.1, 0.42);
  });

  const steps = new Vector3();
  const pivot = new Vector3();
  const boom = new Vector3();
  const ray = new Ray(pivot, boom);
  const wallHit = new Vector3();
  const cameraBounds = interior.clone().expandByScalar(-0.15);
  let distance = BOOM_LENGTH;
  let walkPhase = 0;
  let walkBlend = 0;

  const walkBounds = interior.clone().expandByScalar(-PLAYER_RADIUS);
  const obstacleBounds = obstacles.map(box => box.clone().expandByScalar(PLAYER_RADIUS));

  function blocked(x: number, z: number) {
    return obstacleBounds.some(box => x > box.min.x && x < box.max.x
      && z > box.min.z && z < box.max.z);
  }

  function walk(seconds: number, sinYaw: number, cosYaw: number) {
    const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touchSide;
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + touchForward;
    steps.set(side * cosYaw - forward * sinYaw, 0, -side * sinYaw - forward * cosYaw)
      .clampLength(0, 1).multiplyScalar(WALK_SPEED * seconds);

    const { position } = model;
    let x = MathUtils.clamp(position.x + steps.x, walkBounds.min.x, walkBounds.max.x);
    if (blocked(x, position.z)) x = position.x;
    let z = MathUtils.clamp(position.z + steps.z, walkBounds.min.z, walkBounds.max.z);
    if (blocked(x, z)) z = position.z;
    const moved = Math.hypot(x - position.x, z - position.z);
    if (moved > 0) {
      const facing = Math.atan2(position.x - x, position.z - z);
      const turn = facing - model.rotation.y;
      model.rotation.y = MathUtils.damp(model.rotation.y,
        model.rotation.y + Math.atan2(Math.sin(turn), Math.cos(turn)), 20, seconds);
      position.set(x, 0, z);
    }

    const previousPhase = walkPhase;
    walkPhase += moved * 5.2;
    if (moved > 0 && Math.floor((walkPhase + Math.PI / 2) / Math.PI)
      !== Math.floor((previousPhase + Math.PI / 2) / Math.PI)) footsteps.play();
    walkBlend = MathUtils.damp(walkBlend, Number(moved > 0), 16, seconds);
    if (walkBlend < 0.00001) walkBlend = 0;
    const stride = Math.sin(walkPhase) * walkBlend * 0.52;
    if (moved > 0 || stride !== lastStride) {
      pose(stride);
      lastStride = stride;
      invalidateShadows();
    }
  }

  function update(seconds: number, canWalk: boolean) {
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    if (canWalk) {
      walk(seconds, sinYaw, cosYaw);
    } else {
      keys.clear();
      walkBlend = 0;
      lastStride = undefined;
    }

    pivot.copy(model.position);
    pivot.y = 1.2;
    const cosPitch = Math.cos(pitch);
    boom.set(sinYaw * cosPitch, Math.sin(pitch), cosYaw * cosPitch);
    const hit = ray.intersectBox(cameraBounds, wallHit);
    const limit = hit ? Math.min(BOOM_LENGTH, hit.distanceTo(pivot)) : BOOM_LENGTH;

    // Pull in immediately at a wall, then ease back out as space opens up.
    distance = Math.min(limit, MathUtils.damp(distance, limit, 10, seconds));
    camera.position.copy(pivot).addScaledVector(boom, distance);
    camera.position.y += (1 - MathUtils.smoothstep(distance, 0.2, 1.5)) * 0.75;
    camera.lookAt(pivot);
  }

  function setTouchMovement(side: number, forward: number) {
    touchSide = side;
    touchForward = forward;
  }

  return { ...player, update, viewTarget: pivot, setTouchMovement };
}
