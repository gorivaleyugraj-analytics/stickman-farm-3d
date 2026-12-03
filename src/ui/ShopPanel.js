import { WHEAT_PRODUCE_ID, WHEAT_SEED_ID } from '../economy/items.js';
import { ModalPanel } from './ModalPanel.js';

const MAX_QUANTITY = 99;

function capitalise(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * Buy/sell interface for the farm shop. All prices, stock checks and coin
 * changes are delegated to ShopSystem; this class only presents and validates
 * the current selection.
 */
export class ShopPanel extends ModalPanel {
  constructor({
    root,
    shop,
    inventory,
    economy,
    toggleButton = null,
    toasts = null,
    onChange = null,
    onOpenChange = null,
  } = {}) {
    super(root, { toggleButton, onOpenChange });

    this.shop = shop;
    this.inventory = inventory;
    this.economy = economy;
    this.toasts = toasts;
    this.onChange = onChange;
    this.mode = 'buy';
    this.quantity = 1;

    this.coinValue = root?.querySelector('[data-shop-coins]') ?? null;
    this.iconElement = root?.querySelector('[data-shop-icon]') ?? null;
    this.nameElement = root?.querySelector('[data-shop-name]') ?? null;
    this.priceElement = root?.querySelector('[data-shop-price]') ?? null;
    this.ownedElement = root?.querySelector('[data-shop-owned]') ?? null;
    this.totalElement = root?.querySelector('[data-shop-total]') ?? null;
    this.messageElement = root?.querySelector('[data-shop-message]') ?? null;
    this.qtyInput = root?.querySelector('[data-shop-qty]') ?? null;
    this.minusButton = root?.querySelector('[data-shop-minus]') ?? null;
    this.plusButton = root?.querySelector('[data-shop-plus]') ?? null;
    this.confirmButton = root?.querySelector('[data-shop-confirm]') ?? null;
    this.tabs = root ? [...root.querySelectorAll('[data-shop-mode]')] : [];

    this.onTabClick = this.onTabClick.bind(this);
    this.onMinusClick = this.onMinusClick.bind(this);
    this.onPlusClick = this.onPlusClick.bind(this);
    this.onQuantityInput = this.onQuantityInput.bind(this);
    this.onQuantityChange = this.onQuantityChange.bind(this);
    this.onQuantityKeyDown = this.onQuantityKeyDown.bind(this);
    this.onConfirmClick = this.onConfirmClick.bind(this);

    for (const tab of this.tabs) {
      tab.addEventListener('click', this.onTabClick);
    }

    this.minusButton?.addEventListener('click', this.onMinusClick);
    this.plusButton?.addEventListener('click', this.onPlusClick);
    this.qtyInput?.addEventListener('input', this.onQuantityInput);
    this.qtyInput?.addEventListener('change', this.onQuantityChange);
    this.qtyInput?.addEventListener('keydown', this.onQuantityKeyDown);
    this.confirmButton?.addEventListener('click', this.onConfirmClick);
  }

  get itemId() {
    return this.mode === 'buy' ? WHEAT_SEED_ID : WHEAT_PRODUCE_ID;
  }

  getMaxQuantity() {
    return MAX_QUANTITY;
  }

  open() {
    this.mode = 'buy';
    this.quantity = 1;
    this.refresh();
    super.open();
  }

  onTabClick(event) {
    const mode = event.currentTarget.dataset.shopMode;
    this.setMode(mode);
  }

  setMode(mode) {
    if (mode !== 'buy' && mode !== 'sell') {
      return;
    }

    this.mode = mode;
    this.quantity = 1;
    this.refresh();
  }

  setQuantity(value) {
    const parsed = Number.parseInt(value, 10);
    const max = this.getMaxQuantity();

    this.quantity = Number.isFinite(parsed)
      ? Math.max(1, Math.min(max, parsed))
      : 1;

    this.refresh();
  }

  changeQuantity(delta) {
    const max = this.getMaxQuantity();
    this.quantity = Math.max(1, Math.min(max, this.quantity + delta));

    if (this.qtyInput) {
      this.qtyInput.value = String(this.quantity);
    }

    this.refresh();
  }

  onMinusClick() {
    this.changeQuantity(-1);
  }

  onPlusClick() {
    this.changeQuantity(1);
  }

  onQuantityInput() {
    if (!this.qtyInput) {
      return;
    }

    const raw = this.qtyInput.value.trim();

    if (raw === '') {
      return;
    }

    const parsed = Number(raw);

    if (!Number.isInteger(parsed) || parsed < 1) {
      this.quantity = 1;
      this.refresh();
      return;
    }

    this.quantity = Math.min(this.getMaxQuantity(), parsed);
    this.refresh();
  }

  onQuantityChange() {
    if (this.qtyInput) {
      this.setQuantity(this.qtyInput.value);
    }
  }

  onQuantityKeyDown(event) {
    if (event.key === 'Enter' && !this.confirmButton?.disabled) {
      event.preventDefault();
      this.confirm();
    }
  }

  onConfirmClick() {
    this.confirm();
  }

  setMessage(message, tone = 'info') {
    if (!this.messageElement) {
      return;
    }

    this.messageElement.textContent = message;
    this.messageElement.dataset.tone = tone;
  }

  refresh() {
    const quote = this.mode === 'buy'
      ? this.shop.quoteBuy(this.itemId, this.quantity)
      : this.shop.quoteSell(this.itemId, this.quantity);
    const item = quote.item;
    const blocked = !quote.ok ||
      (this.mode === 'buy' ? !quote.affordable : !quote.available);

    if (this.coinValue) {
      this.coinValue.textContent = String(this.economy.getBalance());
    }

    if (this.iconElement) {
      this.iconElement.textContent = item?.icon ?? '❔';
    }

    if (this.nameElement) {
      this.nameElement.textContent = capitalise(item?.name ?? 'Unknown item');
    }

    if (this.priceElement) {
      this.priceElement.textContent = `${quote.unitPrice} coins each`;
    }

    if (this.ownedElement) {
      this.ownedElement.textContent = this.mode === 'buy'
        ? `Owned: ${quote.owned}`
        : `Available: ${quote.owned}`;
    }

    if (this.qtyInput && this.qtyInput.value !== String(this.quantity)) {
      this.qtyInput.value = String(this.quantity);
    }

    if (this.totalElement) {
      this.totalElement.textContent = `${quote.total} coins`;
    }

    if (this.confirmButton) {
      const noun = this.mode === 'buy'
        ? this.quantity === 1 ? 'seed' : 'seeds'
        : 'wheat';

      this.confirmButton.disabled = blocked;
      this.confirmButton.textContent = this.mode === 'buy'
        ? `Buy ${this.quantity} ${noun} · ${quote.total} coins`
        : `Sell ${this.quantity} ${noun} · ${quote.total} coins`;
    }

    for (const tab of this.tabs) {
      const active = tab.dataset.shopMode === this.mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    }

    const defaultMessage = this.mode === 'buy'
      ? `Seeds cost ${quote.unitPrice} coins each.`
      : `Wheat sells for ${quote.unitPrice} coins each.`;

    this.setMessage(
      blocked ? quote.message : defaultMessage,
      blocked ? 'warning' : 'info',
    );
  }

  confirm() {
    const result = this.mode === 'buy'
      ? this.shop.buy(this.itemId, this.quantity)
      : this.shop.sell(this.itemId, this.quantity);

    if (result.ok) {
      this.quantity = 1;
      this.refresh();
      this.setMessage(result.message, 'success');
      this.toasts?.showToast(result.message, 'success');
      this.onChange?.(result);
      return;
    }

    this.refresh();
    this.setMessage(result.message, 'warning');
    this.toasts?.showToast(result.message, 'warning');
  }

  dispose() {
    super.dispose();

    for (const tab of this.tabs) {
      tab.removeEventListener('click', this.onTabClick);
    }

    this.minusButton?.removeEventListener('click', this.onMinusClick);
    this.plusButton?.removeEventListener('click', this.onPlusClick);
    this.qtyInput?.removeEventListener('input', this.onQuantityInput);
    this.qtyInput?.removeEventListener('change', this.onQuantityChange);
    this.qtyInput?.removeEventListener('keydown', this.onQuantityKeyDown);
    this.confirmButton?.removeEventListener('click', this.onConfirmClick);
  }
}
