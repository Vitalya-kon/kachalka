type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

export function mountFullscreen(container: HTMLElement, canvas: HTMLCanvasElement) {
  const toggle = container.querySelector<HTMLButtonElement>('#fullscreen-toggle')!;
  const message = container.querySelector<HTMLElement>('#fullscreen-message')!;
  const touch = matchMedia('(any-pointer: coarse)');
  const portrait = matchMedia('(orientation: portrait)');
  const orientation: LockableOrientation | undefined = screen.orientation;
  const nativeAvailable = document.fullscreenEnabled && typeof container.requestFullscreen === 'function';
  let fallback = false;
  let locked = false;

  function sync() {
    const active = fallback || document.fullscreenElement === container;
    container.classList.toggle('fullscreen-fallback', fallback);
    container.classList.toggle('landscape-rotated', fallback && portrait.matches);
    document.body.classList.toggle('game-expanded', fallback);
    toggle.hidden = !nativeAvailable && !touch.matches;
    toggle.textContent = active ? 'Выйти из полноэкранного режима' : 'На весь экран';
    toggle.setAttribute('aria-pressed', String(active));
    container.dispatchEvent(new Event('playmodechange'));
  }

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement !== container && locked) {
      orientation?.unlock();
      locked = false;
    }
    sync();
  });
  portrait.addEventListener('change', sync);
  touch.addEventListener('change', sync);
  document.addEventListener('keydown', event => {
    if (event.code === 'Escape' && fallback) {
      fallback = false;
      sync();
      toggle.focus({ preventScroll: true });
    }
  });

  toggle.addEventListener('click', async () => {
    toggle.disabled = true;
    message.textContent = '';
    try {
      if (fallback) {
        fallback = false;
      } else if (document.fullscreenElement === container) {
        await document.exitFullscreen();
      } else if (nativeAvailable && (!touch.matches || orientation?.lock || !portrait.matches)) {
        await container.requestFullscreen();
        if (touch.matches && orientation?.lock) {
          try {
            await orientation.lock('landscape');
            locked = document.fullscreenElement === container;
            if (!locked) orientation.unlock();
          } catch {
            if (portrait.matches && document.fullscreenElement === container) {
              await document.exitFullscreen();
              fallback = true;
            }
          }
        }
      } else if (touch.matches) {
        fallback = true;
      }
    } catch {
      if (touch.matches && document.fullscreenElement !== container) fallback = true;
      else message.textContent = 'Браузер не смог переключить полноэкранный режим.';
    } finally {
      toggle.disabled = false;
      sync();
      if (fallback || document.fullscreenElement === container) canvas.focus({ preventScroll: true });
      else toggle.focus({ preventScroll: true });
    }
  });
  sync();
}
