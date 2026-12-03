const CONTROL_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
]);

const ACTION_CODES = new Set(['KeyE', 'Space']);

function isEditableTarget(target) {
  const tagName = target?.tagName;
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
}

/** WASD/arrow movement plus an edge-triggered E/Space farm action. */
export class KeyboardInput {
  constructor(target = window) {
    this.target = target;
    this.pressed = new Set();
    this.move = { x: 0, y: 0 };
    this.actionQueued = false;

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onBlur = this.onBlur.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);

    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  onKeyDown(event) {
    if (isEditableTarget(event.target)) {
      return;
    }

    if (ACTION_CODES.has(event.code)) {
      event.preventDefault();

      if (!event.repeat) {
        this.actionQueued = true;
      }

      return;
    }

    if (!CONTROL_CODES.has(event.code)) {
      return;
    }

    event.preventDefault();
    this.pressed.add(event.code);
  }

  onKeyUp(event) {
    if (ACTION_CODES.has(event.code)) {
      event.preventDefault();
      return;
    }

    if (!CONTROL_CODES.has(event.code)) {
      return;
    }

    event.preventDefault();
    this.pressed.delete(event.code);
  }

  onBlur() {
    this.reset();
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.reset();
    }
  }

  reset() {
    this.pressed.clear();
    this.actionQueued = false;
  }

  /** Consumes one queued action so holding the key cannot repeat it. */
  consumeAction() {
    if (!this.actionQueued) {
      return false;
    }

    this.actionQueued = false;
    return true;
  }

  getMoveInput() {
    const left = this.pressed.has('KeyA') || this.pressed.has('ArrowLeft');
    const right = this.pressed.has('KeyD') || this.pressed.has('ArrowRight');
    const forward = this.pressed.has('KeyW') || this.pressed.has('ArrowUp');
    const backward = this.pressed.has('KeyS') || this.pressed.has('ArrowDown');

    this.move.x = (right ? 1 : 0) - (left ? 1 : 0);
    this.move.y = (forward ? 1 : 0) - (backward ? 1 : 0);

    return this.move;
  }

  dispose() {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reset();
  }
}
