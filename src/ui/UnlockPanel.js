import { getPlotLabel } from '../farming/FarmSystem.js';
import { ModalPanel } from './ModalPanel.js';

/**
 * Confirmation dialog for buying a locked plot. Pricing, affordability and the
 * actual purchase stay in PlotExpansionSystem; this class only presents the
 * quote and forwards the confirmation.
 */
export class UnlockPanel extends ModalPanel {
  constructor({
    root,
    expansion,
    toasts = null,
    onChange = null,
    onOpenChange = null,
  } = {}) {
    super(root, { onOpenChange });

    this.expansion = expansion;
    this.toasts = toasts;
    this.onChange = onChange;
    this.plot = null;
    this.quote = null;

    this.plotElement = root?.querySelector('[data-unlock-plot]') ?? null;
    this.priceElement = root?.querySelector('[data-unlock-price]') ?? null;
    this.balanceElement = root?.querySelector('[data-unlock-balance]') ?? null;
    this.messageElement = root?.querySelector('[data-unlock-message]') ?? null;
    this.confirmButton = root?.querySelector('[data-unlock-confirm]') ?? null;

    this.onConfirmClick = this.onConfirmClick.bind(this);
    this.confirmButton?.addEventListener('click', this.onConfirmClick);
  }

  openFor(plot, quote = null) {
    this.plot = plot ?? null;
    this.quote = quote ?? this.expansion.quote(plot);
    this.render();
    super.open();
    this.focusPrimary();
  }

  focusPrimary() {
    if (this.confirmButton && !this.confirmButton.disabled) {
      this.confirmButton.focus({ preventScroll: true });
      return;
    }

    this.closeButton?.focus({ preventScroll: true });
  }

  setMessage(message, tone = 'info') {
    if (!this.messageElement) {
      return;
    }

    this.messageElement.textContent = message;
    this.messageElement.dataset.tone = tone;
  }

  render() {
    const quote = this.quote;

    if (!quote) {
      return;
    }

    if (this.plotElement) {
      this.plotElement.textContent = quote.plot
        ? `Plot ${getPlotLabel(quote.plot)}`
        : 'Locked plot';
    }

    if (this.priceElement) {
      this.priceElement.textContent = `${quote.price} coins`;
    }

    if (this.balanceElement) {
      this.balanceElement.textContent = `${quote.balance} coins`;
    }

    const blocked = !quote.ok || !quote.affordable;

    if (this.confirmButton) {
      this.confirmButton.disabled = blocked;
      this.confirmButton.textContent = blocked
        ? quote.ok
          ? `Need ${Math.max(0, quote.price - quote.balance)} more coins`
          : 'Unavailable'
        : `Unlock for ${quote.price} coins`;
    }

    this.setMessage(quote.message, blocked ? 'warning' : 'info');
  }

  onConfirmClick() {
    this.confirm();
  }

  confirm() {
    if (!this.plot) {
      return;
    }

    const result = this.expansion.unlock(this.plot);
    this.quote = result;
    this.render();

    if (result.ok) {
      this.setMessage(result.message, 'success');
      this.toasts?.showToast(result.message, 'success');
      this.onChange?.(result);
      this.close();
      return;
    }

    this.setMessage(result.message, 'warning');
    this.toasts?.showToast(result.message, 'warning');
    this.focusPrimary();
  }

  dispose() {
    super.dispose();
    this.confirmButton?.removeEventListener('click', this.onConfirmClick);
  }
}
