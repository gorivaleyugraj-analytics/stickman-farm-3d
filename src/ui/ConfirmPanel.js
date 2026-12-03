import { ModalPanel } from './ModalPanel.js';

/**
 * Small reusable confirmation dialog. Used for destructive actions such as
 * resetting progress and for recovering from an unreadable save.
 */
export class ConfirmPanel extends ModalPanel {
  constructor({ root, onOpenChange = null } = {}) {
    super(root, { onOpenChange });

    this.titleElement = root?.querySelector('[data-confirm-title]') ?? null;
    this.messageElement = root?.querySelector('[data-confirm-message]') ?? null;
    this.confirmButton = root?.querySelector('[data-confirm-accept]') ?? null;
    this.cancelButton = root?.querySelector('[data-confirm-cancel]') ?? null;
    this.action = null;

    this.onConfirmClick = this.onConfirmClick.bind(this);
    this.confirmButton?.addEventListener('click', this.onConfirmClick);
  }

  open({
    title = 'Confirm',
    message = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'warning',
    onConfirm = null,
  } = {}) {
    this.action = onConfirm;

    if (this.titleElement) {
      this.titleElement.textContent = title;
    }

    if (this.messageElement) {
      this.messageElement.textContent = message;
    }

    if (this.confirmButton) {
      this.confirmButton.textContent = confirmLabel;
    }

    if (this.cancelButton) {
      this.cancelButton.textContent = cancelLabel;
    }

    if (this.root) {
      this.root.dataset.tone = tone;
    }

    super.open();
  }

  focusPrimary() {
    this.cancelButton?.focus({ preventScroll: true });
  }

  onConfirmClick(event) {
    event.preventDefault();
    const action = this.action;

    this.close();
    action?.();
  }

  close() {
    this.action = null;
    super.close();
  }

  dispose() {
    super.dispose();
    this.confirmButton?.removeEventListener('click', this.onConfirmClick);
    this.action = null;
  }
}
