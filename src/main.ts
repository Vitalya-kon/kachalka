import { mountBasement } from './basement';
import { mountFullscreen } from './fullscreen';
import './style.css';

const container = document.querySelector<HTMLElement>('#basement')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const error = document.querySelector<HTMLElement>('#scene-error')!;
const benchStatus = document.querySelector<HTMLElement>('#bench-status')!;
const fpsMeter = document.querySelector<HTMLElement>('#fps-meter')!;
const curlPanel = document.querySelector<HTMLElement>('#curl-panel')!;
const squatPanel = document.querySelector<HTMLElement>('#squat-panel')!;
const pullUpPanel = document.querySelector<HTMLElement>('#pull-up-panel')!;
const canvas = mountBasement(container, benchStatus, fpsMeter, curlPanel, squatPanel, pullUpPanel);

if (canvas) {
  controls.hidden = false;
  mountFullscreen(container, canvas);
} else {
  container.hidden = true;
  error.textContent = 'Для просмотра подвала нужен браузер с поддержкой WebGL 2.';
  error.hidden = false;
}
