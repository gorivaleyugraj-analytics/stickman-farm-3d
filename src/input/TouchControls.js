import { getJoystickVector } from './joystickMath.js';

const DEAD_ZONE = 0.14;
const KNOB_TRAVEL_RATIO = 0.26;

/** Touch joystick with pointer capture, cancellation and multi-touch safety. */
export class TouchControls {
  constructor(element) {
    this.element = element;
    this.knob = element?.querySelector('.joystick__knob') ?? null;
    this.input = { x: 0, y: 0 };
    this.activePointerId = null;
    this.centerX = 0;
    this.centerY = 0;
    this.maxRadius = 0;

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onBlur = this.onBlur.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);

    if (element) {
      element.addEventListener('pointerdown', this.onPointerDown);
      element.addEventListener('pointermove', this.onPointerMove);
      element.addEventListener('pointerup', this.onPointerUp);
      element.addEventListener('pointercancel', this.onPointerUp);
      element.addEventListener('lostpointercapture', this.onLostPointerCapture);
    }

    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  onPointerDown(event) {
    if (this.activePointerId !== null) {
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.element.setPointerCapture?.(event.pointerId);

    const rect = this.element.getBoundingClientRect();
    this.centerX = rect.left + rect.width / 2;
    this.centerY = rect.top + rect.height / 2;
    this.maxRadius = rect.width * KNOB_TRAVEL_RATIO;
    this.element.classList.add('is-active');
    this.updateFromPointer(event);
  }

  onPointerMove(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }

    event.preventDefault();
    this.updateFromPointer(event);
  }

  onPointerUp(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }

    this.reset();
  }

  onLostPointerCapture(event) {
    if (event.pointerId === this.activePointerId) {
      this.reset();
    }
  }

  updateFromPointer(event) {
    const vector = getJoystickVector(
      event.clientX - this.centerX,
      event.clientY - this.centerY,
      this.maxRadius,
      DEAD_ZONE,
    );

    this.input.x = vector.x;
    this.input.y = vector.y;

    if (this.knob) {
      this.knob.style.transform =
        `translate(-50%, -50%) translate3d(${vector.knobX}px, ${vector.knobY}px, 0)`;
    }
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
    if (
      this.activePointerId !== null &&
      this.element?.hasPointerCapture?.(this.activePointerId)
    ) {
      this.element.releasePointerCapture(this.activePointerId);
    }

    this.activePointerId = null;
    this.input.x = 0;
    this.input.y = 0;
    this.element?.classList.remove('is-active');

    if (this.knob) {
      this.knob.style.transform = 'translate(-50%, -50%)';
    }
  }

  getMoveInput() {
    return this.input;
  }

  dispose() {
    if (this.element) {
      this.element.removeEventListener('pointerdown', this.onPointerDown);
      this.element.removeEventListener('pointermove', this.onPointerMove);
      this.element.removeEventListener('pointerup', this.onPointerUp);
      this.element.removeEventListener('pointercancel', this.onPointerUp);
      this.element.removeEventListener('lostpointercapture', this.onLostPointerCapture);
    }

    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reset();
  }
}
