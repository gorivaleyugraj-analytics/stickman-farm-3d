/**
 * Context-sensitive touch action button. It sits apart from the joystick and
 * queues a single action per tap so the game loop can consume it.
 */
export class ActionButton {
  constructor(element) {
    this.element = element ?? null;
    this.labelElement = this.element?.querySelector('[data-action-label]') ?? null;
    this.hintElement = this.element?.querySelector('[data-action-hint]') ?? null;
    this.signature = null;
    this.queued = false;
    this.pressedTimer = null;
    this.finePointer =
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;

    this.onClick = this.onClick.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);

    this.element?.addEventListener('click', this.onClick);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.queued = false;
    }
  }

  onClick(event) {
    event.preventDefault();
    this.queued = true;
    this.element?.classList.add('is-pressed');

    if (this.pressedTimer) {
      clearTimeout(this.pressedTimer);
    }

    this.pressedTimer = setTimeout(() => {
      this.element?.classList.remove('is-pressed');
      this.pressedTimer = null;
    }, 140);
  }

  getHint(action) {
    if (action?.id === 'UNLOCK') {
      if (action.tone === 'warning') {
        return 'Need more coins';
      }

      return this.finePointer ? 'E / Space' : 'Tap to unlock';
    }

    if (action?.id) {
      return this.finePointer ? 'E / Space' : 'Tap to farm';
    }

    if (action?.tone === 'locked') {
      return 'Locked plot';
    }

    if (action?.label === 'MOVE') {
      return 'Walk closer';
    }

    if (action?.tone === 'warning') {
      return 'Unavailable';
    }

    return 'Not ready';
  }

  /** Updates the visible label only when the action actually changes. */
  setAction(action) {
    if (!this.element) {
      return;
    }

    const label = action?.label ?? 'WAIT';
    const signature = `${label}|${action?.tone ?? 'wait'}|${action?.id ?? ''}`;

    if (signature === this.signature) {
      return;
    }

    this.signature = signature;

    if (this.labelElement) {
      this.labelElement.textContent = label;
    }

    if (this.hintElement) {
      this.hintElement.textContent = this.getHint(action);
    }

    this.element.dataset.tone = action?.tone ?? 'wait';
    this.element.setAttribute(
      'aria-label',
      action?.id ? `${label}: ${action.message}` : action?.message ?? label,
    );
  }

  consume() {
    if (!this.queued) {
      return false;
    }

    this.queued = false;
    return true;
  }

  dispose() {
    if (this.pressedTimer) {
      clearTimeout(this.pressedTimer);
      this.pressedTimer = null;
    }

    this.element?.removeEventListener('click', this.onClick);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
