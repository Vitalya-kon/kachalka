import { products, productIds, type Product } from './shop';

const STORAGE_KEY = 'kachalka.endurance';
const BASE_REST_MS = 12_000;
const BAR_REST_MS = 8_000;
const LEVEL_THRESHOLDS = [0, 3, 7, 12, 18, 25];

export function createEndurance(panel: HTMLElement) {
  const balanceText = panel.querySelector<HTMLElement>('#rpg-balance')!;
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
  let balance = 10;
  const owned = new Set<Product>();
  const level = () => LEVEL_THRESHOLDS.filter(threshold => completed >= threshold).length;
  const capacity = () => level() + 1 + Number(owned.has('protein'));
  const restMs = () => owned.has('bar') ? BAR_REST_MS : BASE_REST_MS;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.version === 1 && Array.isArray(saved.owned)) {
      for (const id of productIds) {
        if (saved.owned.includes(id)) owned.add(id);
      }
      if (Number.isSafeInteger(saved.balance) && saved.balance >= 0) balance = saved.balance;
    }
    if (Number.isSafeInteger(saved?.completed) && saved.completed >= 0) completed = saved.completed;
    if (Number.isInteger(saved?.energy)) energy = Math.max(0, Math.min(capacity(), saved.energy));
    if (Number.isFinite(saved?.recoverAt)) recoverAt = saved.recoverAt;
  } catch {
    // Keep progress in memory when storage is unavailable.
  }
  if (energy < capacity() && recoverAt <= 0) recoverAt = Date.now() + restMs();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1, completed, energy, recoverAt, balance, owned: [...owned],
      }));
    } catch {
      // The current session can still continue.
    }
  }

  function drawProgress() {
    balanceText.textContent = `$${balance}`;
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
      const restored = 1 + Math.floor((now - recoverAt) / restMs());
      energy = Math.min(capacity(), energy + restored);
      recoverAt = energy < capacity() ? recoverAt + restored * restMs() : 0;
      drawProgress();
      save();
    }
    const seconds = Math.ceil(Math.max(0, recoverAt - now) / 1000);
    const message = energy === 0 ? `Усталость · отдых ${seconds} с`
      : energy < capacity() ? `+1 подход через ${seconds} с` : 'Силы восстановлены';
    if (restText.textContent !== message) restText.textContent = message;
  }

  function buy(id: Product) {
    const price = products[id].price;
    if (training || owned.has(id) || balance < price) return false;
    const now = Date.now();
    nextUpdate = 0;
    update(now);
    owned.add(id);
    balance -= price;
    if (id === 'protein') energy++;
    if (id === 'bar' && energy < capacity()) recoverAt -= BASE_REST_MS - BAR_REST_MS;
    nextUpdate = 0;
    update(now);
    drawProgress();
    save();
    return true;
  }

  function start() {
    training = true;
    energy--;
    recoverAt = Date.now() + restMs();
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
    recoverAt = energy < capacity() ? Date.now() + restMs() : 0;
    drawProgress();
    save();
    update(Date.now());
  }

  drawProgress();
  update(Date.now());
  return {
    start, complete, update, level, buy,
    owns: (id: Product) => owned.has(id),
    get balance() { return balance; },
    get available() { return energy > 0; },
    get bonusExperience() { return Number(owned.has('creatine')); },
  };
}
