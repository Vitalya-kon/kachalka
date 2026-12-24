export function mountTouchControls(
  container: HTMLElement,
  move: (side: number, forward: number) => void,
  act: () => void,
) {
  const stick = container.querySelector<HTMLElement>('#touch-stick')!;
  const thumb = stick.querySelector<HTMLElement>('.touch-thumb')!;
  const action = container.querySelector<HTMLButtonElement>('#touch-action')!;
  let pointer: number | null = null;
  let centerX = 0;
  let centerY = 0;
  let radius = 1;

  function update(event: PointerEvent) {
    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;
    const rotated = container.classList.contains('landscape-rotated');
    const x = rotated ? dy : dx;
    const y = rotated ? -dx : dy;
    const distance = Math.hypot(x, y);
    const visual = Math.max(radius, distance);
    thumb.style.transform = `translate(${x / visual * radius}px, ${y / visual * radius}px)`;
    const strength = Math.max(0, Math.min(1, (distance / radius - 0.15) / 0.85));
    const direction = distance > 0 ? strength / distance : 0;
    move(x * direction, -y * direction);
  }

  function reset() {
    const captured = pointer;
    pointer = null;
    if (captured !== null && stick.hasPointerCapture(captured)) stick.releasePointerCapture(captured);
    thumb.style.transform = '';
    move(0, 0);
  }

  stick.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer !== null) return;
    event.preventDefault();
    const bounds = stick.getBoundingClientRect();
    centerX = bounds.left + bounds.width / 2;
    centerY = bounds.top + bounds.height / 2;
    radius = bounds.width * 0.33;
    pointer = event.pointerId;
    stick.setPointerCapture(pointer);
    update(event);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) update(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, event => {
      if ((event as PointerEvent).pointerId === pointer) reset();
    });
  }
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  container.addEventListener('playmodechange', reset);
  action.addEventListener('click', act);

  let previousAction = 'Старт';
  return (training: boolean, nearShop: boolean) => {
    const label = training ? 'Повтор' : nearShop ? 'Магазин' : 'Старт';
    if (previousAction === label) return;
    previousAction = label;
    reset();
    stick.hidden = training;
    action.textContent = label;
  };
}
