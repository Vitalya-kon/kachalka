const STORAGE_KEY = 'kachalka.endurance';
const REST_MS = 12_000;
const LEVEL_THRESHOLDS = [0, 3, 7, 12, 18, 25];

export function createEndurance(panel: HTMLElement) {
  const energyText = panel.querySelector<HTMLElement>('#rpg-energy-text')!;
  const energyBar = panel.querySelector<HTMLProgressElement>('#rpg-energy')!;
  const levelText = panel.querySelector<HTMLElement>('#rpg-endurance-text')!;
  const levelBar = panel.querySelector<HTMLProgressElement>('#rpg-endurance')!;
  const restText = panel.querySelector<HTMLElement>('#rpg-rest')!;
  let completed = 0;
  let energy = 2;
  let recoverAt = 0;
  let training = false;
  let nextUpdate = 0;
  const level = () => LEVEL_THRESHOLDS.filter(threshold => completed >= threshold).length;
  const capacity = () => level() + 1;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Number.isSafeInteger(saved?.completed) && saved.completed >= 0) completed = saved.completed;
    if (Number.isInteger(saved?.energy)) energy = Math.max(0, Math.min(capacity(), saved.energy));
    if (Number.isFinite(saved?.recoverAt)) recoverAt = saved.recoverAt;
  } catch {
    // Keep progress in memory when storage is unavailable.
  }
  if (energy < capacity() && recoverAt <= 0) recoverAt = Date.now() + REST_MS;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ completed, energy, recoverAt }));
    } catch {
      // The current session can still continue.
    }
  }

  function drawProgress() {
    const currentLevel = level();
    const max = capacity();
    energyBar.max = max;
    energyBar.value = energy;
    energyText.textContent = `${energy} / ${max}`;
    levelText.textContent = `Ур. ${currentLevel}`;
    const previous = LEVEL_THRESHOLDS[currentLevel - 1];
    const next = LEVEL_THRESHOLDS[currentLevel];
    levelBar.max = next === undefined ? 1 : next - previous;
    levelBar.value = next === undefined ? 1 : completed - previous;
  }

  function update(now: number) {
    if (training || now < nextUpdate) return;
    nextUpdate = now + 100;
    if (energy < capacity() && now >= recoverAt) {
      const restored = 1 + Math.floor((now - recoverAt) / REST_MS);
      energy = Math.min(capacity(), energy + restored);
      recoverAt = energy < capacity() ? recoverAt + restored * REST_MS : 0;
      drawProgress();
      save();
    }
    const seconds = Math.ceil(Math.max(0, recoverAt - now) / 1000);
    const message = energy === 0 ? `Усталость · отдых ${seconds} с`
      : energy < capacity() ? `+1 подход через ${seconds} с` : 'Силы восстановлены';
    if (restText.textContent !== message) restText.textContent = message;
  }

  function start() {
    training = true;
    energy--;
    recoverAt = Date.now() + REST_MS;
    restText.textContent = 'Идёт подход';
    drawProgress();
    save();
  }

  function complete() {
    const previous = capacity();
    completed = Math.min(Number.MAX_SAFE_INTEGER, completed + 1);
    energy += capacity() - previous;
    training = false;
    nextUpdate = 0;
    recoverAt = energy < capacity() ? Date.now() + REST_MS : 0;
    drawProgress();
    save();
    update(Date.now());
  }

  drawProgress();
  update(Date.now());
  return { start, complete, update, level, get available() { return energy > 0; } };
}
