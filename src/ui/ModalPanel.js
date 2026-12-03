/**
 * Shared modal behaviour for the inventory and shop panels: hidden by default,
 * open/close from a toggle button, backdrop or close button, and focus return.
 */
export class ModalPanel {
  constructor(root, { toggleButton = null, onOpenChange = null } = {}) {
    this.root = root ?? null;
    this.toggleButton = toggleButton ?? null;
    this.onOpenChange = onOpenChange;
    this.isOpen = false;
    this.previousFocus = null;
    this.closeControls = this.root
      ? [...this.root.querySelectorAll('[data-panel-close]')]
      : [];
    this.closeButton = this.root?.querySelector('.modal__close') ?? null;

    this.onCloseClick = this.onCloseClick.bind(this);
    this.onToggleClick = this.onToggleClick.bind(this);

    for (const control of this.closeControls) {
      control.addEventListener('click', this.onCloseClick);
    }

    this.toggleButton?.addEventListener('click', this.onToggleClick);

    if (this.root) {
      this.root.hidden = true;
    }
  }

  onCloseClick(event) {
    event.preventDefault();
    this.close();
  }

  onToggleClick(event) {
    event.preventDefault();
    this.toggle();
  }

  open() {
    if (!this.root || this.isOpen) {
      return;
    }

    this.isOpen = true;
    this.previousFocus = document.activeElement;
    this.root.hidden = false;
    this.root.classList.add('is-open');
    this.onOpen?.();
    this.closeButton?.focus({ preventScroll: true });
    this.onOpenChange?.(true, this);
  }

  close() {
    if (!this.root || !this.isOpen) {
      return;
    }

    this.isOpen = false;
    this.root.classList.remove('is-open');
    this.root.hidden = true;
    this.onClose?.();
    this.onOpenChange?.(false, this);

    if (this.previousFocus?.focus) {
      this.previousFocus.focus({ preventScroll: true });
    }

    this.previousFocus = null;
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  dispose() {
    for (const control of this.closeControls) {
      control.removeEventListener('click', this.onCloseClick);
    }

    this.toggleButton?.removeEventListener('click', this.onToggleClick);
  }
}
