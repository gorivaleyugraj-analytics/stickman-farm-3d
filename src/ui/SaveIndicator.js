const LABELS = Object.freeze({
  idle: 'Not saved',
  saving: 'Saving…',
  saved: 'Saved',
  failed: 'Save failed',
  unavailable: 'Save unavailable',
});

const TITLES = Object.freeze({
  idle: 'Progress saves automatically.',
  saving: 'Saving your farm…',
  saved: 'Your farm is saved in this browser.',
  failed: 'Saving failed. Check that browser storage is available and not full.',
  unavailable: 'Browser storage is unavailable, so progress cannot be saved.',
});

/** Compact HUD save-state chip. Only touches the DOM when the state changes. */
export class SaveIndicator {
  constructor(root) {
    this.root = root ?? null;
    this.label = root?.querySelector('[data-save-label]') ?? null;
    this.status = null;

    if (this.root) {
      this.root.setAttribute('role', 'status');
      this.root.setAttribute('aria-live', 'polite');
    }

    this.setStatus('idle');
  }

  setStatus(status) {
    const state = Object.prototype.hasOwnProperty.call(LABELS, status)
      ? status
      : 'idle';

    if (this.status === state) {
      return;
    }

    this.status = state;

    if (!this.root) {
      return;
    }

    this.root.dataset.state = state;
    this.root.title = TITLES[state];
    this.root.setAttribute('aria-label', `Save status: ${LABELS[state]}`);

    if (this.label) {
      this.label.textContent = LABELS[state];
    }
  }

  dispose() {
    this.root = null;
    this.label = null;
  }
}
