import { createInventoryView } from '../economy/inventoryView.js';
import { ModalPanel } from './ModalPanel.js';

/**
 * Inventory panel plus the compact HUD counters. Quantities are read from the
 * authoritative inventory and economy systems; the panel keeps no state of
 * its own.
 */
export class InventoryPanel extends ModalPanel {
  constructor({
    root,
    inventory,
    economy,
    toggleButton = null,
    seedCounter = null,
    coinCounter = null,
    onShopRequested = null,
    onSaveRequested = null,
    onNewGameRequested = null,
    onOpenChange = null,
  } = {}) {
    super(root, { toggleButton, onOpenChange });

    this.inventory = inventory;
    this.economy = economy;
    this.seedCounter = seedCounter;
    this.coinCounter = coinCounter;
    this.seedValue = root?.querySelector('[data-inventory-seeds]') ?? null;
    this.wheatValue = root?.querySelector('[data-inventory-wheat]') ?? null;
    this.coinValue = root?.querySelector('[data-inventory-coins]') ?? null;
    this.shopButton = root?.querySelector('[data-inventory-shop]') ?? null;
    this.saveButton = root?.querySelector('[data-save-now]') ?? null;
    this.newGameButton = root?.querySelector('[data-new-game]') ?? null;
    this.saveStatusValue = root?.querySelector('[data-save-panel-status]') ?? null;
    this.signature = null;

    this.onShopClick = () => onShopRequested?.();
    this.onSaveClick = () => onSaveRequested?.();
    this.onNewGameClick = () => onNewGameRequested?.();

    this.shopButton?.addEventListener('click', this.onShopClick);
    this.saveButton?.addEventListener('click', this.onSaveClick);
    this.newGameButton?.addEventListener('click', this.onNewGameClick);

    if (this.seedCounter) {
      this.seedCounter.title = 'Wheat seeds';
    }

    if (this.coinCounter) {
      this.coinCounter.title = 'Coins';
    }
  }

  update(force = false) {
    const view = createInventoryView(this.inventory, this.economy);
    const signature = `${view.seeds}|${view.wheat}|${view.coins}`;

    if (!force && signature === this.signature) {
      return view;
    }

    this.signature = signature;

    if (this.seedValue) {
      this.seedValue.textContent = String(view.seeds);
    }

    if (this.wheatValue) {
      this.wheatValue.textContent = String(view.wheat);
    }

    if (this.coinValue) {
      this.coinValue.textContent = String(view.coins);
    }

    if (this.seedCounter) {
      this.seedCounter.textContent = `🌾 ${view.seeds}`;
      this.seedCounter.dataset.empty = view.seeds === 0 ? 'true' : 'false';
    }

    if (this.coinCounter) {
      this.coinCounter.textContent = `🪙 ${view.coins}`;
    }

    return view;
  }

  /** Mirrors the HUD save state inside the Bag panel. */
  setSaveStatus(status) {
    if (!this.saveStatusValue) {
      return;
    }

    const messages = {
      idle: 'Progress saves automatically.',
      saving: 'Saving your farm…',
      saved: 'All progress saved.',
      failed: 'Save failed. Check that browser storage is available and not full.',
      unavailable: 'Browser storage is unavailable, so progress cannot be saved.',
    };

    this.saveStatusValue.textContent = messages[status] ?? messages.idle;
    this.saveStatusValue.dataset.state = status;
  }

  open() {
    this.update(true);
    super.open();
  }

  dispose() {
    super.dispose();
    this.shopButton?.removeEventListener('click', this.onShopClick);
    this.saveButton?.removeEventListener('click', this.onSaveClick);
    this.newGameButton?.removeEventListener('click', this.onNewGameClick);
  }
}
