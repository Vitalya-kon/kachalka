interface TrainingOptions {
  muscle: string;
  storageKey: string;
  reps: number;
  target: readonly [number, number];
}

export function createTimedTraining(panel: HTMLElement, { muscle, storageKey, reps, target }: TrainingOptions) {
  const hint = panel.querySelector<HTMLElement>('.training-hint')!;
  const progress = panel.querySelector<HTMLElement>('.training-progress')!;
  const timing = panel.querySelector<HTMLElement>('.training-timing')!;
  const marker = panel.querySelector<HTMLElement>('.training-marker')!;
  const [targetMin, targetMax] = target;
  const touch = matchMedia('(any-pointer: coarse)').matches;
  timing.style.setProperty('--target-start', `${targetMin * 100}%`);
  timing.style.setProperty('--target-width', `${(targetMax - targetMin) * 100}%`);

  let points = 0;
  try {
    const saved = Number(localStorage.getItem(storageKey));
    if (Number.isSafeInteger(saved) && saved >= 0) points = saved;
  } catch {
    // Training remains available when storage is blocked.
  }

  let attempt = -1;
  let phase = 0;
  let lastScored = -1;
  let lastHit = false;
  let successes = 0;
  const level = () => 1 + Math.floor(points / reps);
  const stats = () => ({ level: level(), progress: points % reps, goal: reps });

  function showProgress() {
    progress.textContent = `${muscle} · ур. ${level()} · ${points % reps}/${reps} опыта`;
  }

  function showText(text: string) {
    if (touch) text = text.replace('E — ', 'Старт — ').replace('нажми E', 'нажми «Старт»');
    if (hint.textContent !== text) hint.textContent = text;
  }

  function message(text: string, showLevel = true) {
    attempt = -1;
    timing.hidden = true;
    progress.hidden = !showLevel;
    showText(text);
  }

  function start() {
    successes = 0;
    lastScored = -1;
    message('Приготовься');
  }

  function repetition(index: number, position: number) {
    attempt = index;
    phase = position;
    timing.hidden = false;
    marker.style.left = `${phase * 100}%`;
    const feedback = lastScored === attempt ? (lastHit ? 'Точно!' : 'Мимо')
      : touch ? 'Нажми «Повтор» в золотой зоне' : 'Пробел в золотой зоне';
    showText(`${attempt + 1} / ${reps} · ${feedback}`);
  }

  function score() {
    if (attempt < 0 || lastScored === attempt) return;
    lastScored = attempt;
    lastHit = phase >= targetMin && phase <= targetMax;
    if (lastHit) successes++;
  }

  function complete(bonusExperience: number) {
    const earned = 1 + successes + bonusExperience;
    points = Math.min(points + earned, Number.MAX_SAFE_INTEGER);
    let persisted = true;
    try {
      localStorage.setItem(storageKey, String(points));
    } catch {
      persisted = false;
    }
    showProgress();
    message(`Точных повторений: ${successes}/${reps} · +${earned} опыта${persisted ? '' : ' · до перезагрузки'}`);
    return level();
  }

  showProgress();
  return { start, message, repetition, score, complete, level, stats };
}
