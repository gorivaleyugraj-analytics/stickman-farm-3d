/** Combines keyboard, touch and action-button input. */
export class InputManager {
  constructor(keyboard, touch, actionButton = null) {
    this.keyboard = keyboard;
    this.touch = touch;
    this.actionButton = actionButton;
    this.move = { x: 0, y: 0 };
  }

  getMoveInput() {
    const keyboard = this.keyboard?.getMoveInput() ?? { x: 0, y: 0 };
    const touch = this.touch?.getMoveInput() ?? { x: 0, y: 0 };

    let x = keyboard.x + touch.x;
    let y = keyboard.y + touch.y;
    const magnitude = Math.hypot(x, y);

    if (magnitude > 1) {
      x /= magnitude;
      y /= magnitude;
    }

    this.move.x = x;
    this.move.y = y;
    return this.move;
  }

  /** Returns true once per E/Space press or action-button tap. */
  consumeAction() {
    const keyboard = this.keyboard?.consumeAction?.() ?? false;
    const button = this.actionButton?.consume?.() ?? false;

    return keyboard || button;
  }

  dispose() {
    this.keyboard?.dispose();
    this.touch?.dispose();
    this.actionButton?.dispose();
  }
}
