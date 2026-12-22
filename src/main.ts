import { mountBasement } from './basement';
import './style.css';

const container = document.querySelector<HTMLElement>('#basement')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const error = document.querySelector<HTMLElement>('#scene-error')!;
const benchStatus = document.querySelector<HTMLElement>('#bench-status')!;
const fpsMeter = document.querySelector<HTMLElement>('#fps-meter')!;
const curlPanel = document.querySelector<HTMLElement>('#curl-panel')!;
const squatPanel = document.querySelector<HTMLElement>('#squat-panel')!;
const pullUpPanel = document.querySelector<HTMLElement>('#pull-up-panel')!;
const fullscreenToggle = document.querySelector<HTMLButtonElement>('#fullscreen-toggle')!;
const fullscreenMessage = document.querySelector<HTMLElement>('#fullscreen-message')!;
const canvas = mountBasement(container, benchStatus, fpsMeter, curlPanel, squatPanel, pullUpPanel);

if (canvas) {
  controls.hidden = false;
  if (document.fullscreenEnabled && typeof container.requestFullscreen === 'function') {
    fullscreenToggle.hidden = false;
    container.addEventListener('fullscreenchange', () => {
      fullscreenToggle.textContent = document.fullscreenElement === container
        ? 'Выйти из полноэкранного режима'
        : 'На весь экран';
      fullscreenMessage.textContent = '';
      canvas.focus({ preventScroll: true });
    });

    fullscreenToggle.addEventListener('click', async () => {
      fullscreenToggle.disabled = true;
      fullscreenMessage.textContent = '';
      try {
        if (document.fullscreenElement === container) {
          await document.exitFullscreen();
        } else {
          await container.requestFullscreen();
        }
      } catch {
        fullscreenMessage.textContent = 'Браузер не смог переключить полноэкранный режим.';
      } finally {
        fullscreenToggle.disabled = false;
      }
    });
  }
} else {
  container.hidden = true;
  error.textContent = 'Для просмотра подвала нужен браузер с поддержкой WebGL 2.';
  error.hidden = false;
}
