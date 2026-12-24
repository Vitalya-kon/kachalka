export const products = {
  protein: { name: 'Протеин', price: 5, effect: '+1 подход к запасу сил' },
  bar: { name: 'Энергетический батончик', price: 3, effect: 'Восстановление подхода за 8 с вместо 12 с' },
  creatine: { name: 'Креатин', price: 2, effect: '+1 опыт за каждый завершённый подход' },
};

export type Product = keyof typeof products;
export const productIds = Object.keys(products) as Product[];

interface Wallet {
  readonly balance: number;
  owns: (id: Product) => boolean;
  buy: (id: Product) => boolean;
}

export function mountShop(container: HTMLElement, canvas: HTMLCanvasElement, wallet: Wallet) {
  const dialog = container.querySelector<HTMLDialogElement>('#shop')!;
  const balance = dialog.querySelector<HTMLElement>('#shop-balance')!;
  const status = dialog.querySelector<HTMLElement>('#shop-status')!;
  const list = dialog.querySelector<HTMLElement>('#shop-products')!;
  const close = dialog.querySelector<HTMLButtonElement>('#shop-close')!;
  const rows = productIds.map(id => {
    const product = products[id];
    const row = document.createElement('li');
    const details = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = product.name;
    const effect = document.createElement('div');
    effect.textContent = product.effect;
    details.append(name, effect);
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (!wallet.buy(id)) return;
      draw();
      status.textContent = `${product.name} · улучшение действует`;
      close.focus({ preventScroll: true });
    });
    row.append(details, button);
    list.append(row);
    return { id, button };
  });

  function draw() {
    balance.textContent = `$${wallet.balance}`;
    for (const { id, button } of rows) {
      const { name, price } = products[id];
      const owned = wallet.owns(id);
      button.disabled = owned || price > wallet.balance;
      button.textContent = owned ? 'Куплено' : `Купить · $${price}`;
      button.setAttribute('aria-label', `${name} · ${button.textContent}`);
    }
  }

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => canvas.focus({ preventScroll: true }));
  dialog.addEventListener('keydown', event => {
    if (event.code === 'KeyE' && !event.repeat) dialog.close();
  });

  function open() {
    if (dialog.open) return;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    draw();
    status.textContent = 'Каждое улучшение покупается один раз и действует постоянно.';
    dialog.showModal();
  }

  return { open, get visible() { return dialog.open; } };
}
