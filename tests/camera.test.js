import { describe, expect, it, vi } from 'vitest';

import { FarmCamera } from '../src/camera/FarmCamera.js';

function createElement() {
  const listeners = new Map();
  const classes = new Set();
  const captured = new Set();

  return {
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    addEventListener: vi.fn((type, listener) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }

      listeners.get(type).add(listener);
    }),
    removeEventListener: vi.fn((type, listener) => {
      listeners.get(type)?.delete(listener);
    }),
    setPointerCapture: vi.fn((pointerId) => captured.add(pointerId)),
    hasPointerCapture: vi.fn((pointerId) => captured.has(pointerId)),
    releasePointerCapture: vi.fn((pointerId) => captured.delete(pointerId)),
    dispatch(type, event) {
      for (const listener of listeners.get(type) ?? []) {
        listener(event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
    hasClass: (name) => classes.has(name),
  };
}

function createCamera() {
  return {
    aspect: 1,
    position: { set: vi.fn() },
    lookAt: vi.fn(),
  };
}

function createRig() {
  const element = createElement();
  const camera = createCamera();
  const rig = new FarmCamera(camera, element);

  return { element, camera, rig };
}

function pointerEvent(overrides = {}) {
  return {
    pointerId: 1,
    pointerType: 'touch',
    button: 0,
    clientX: 0,
    clientY: 0,
    ...overrides,
  };
}

describe('FarmCamera pointer lifecycle', () => {
  it('tracks a pointer and marks the element as dragging', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent({ clientX: 10, clientY: 12 }));

    expect(element.setPointerCapture).toHaveBeenCalledWith(1);
    expect(element.hasClass('is-dragging')).toBe(true);
    expect(rig.pointers.get(1)).toEqual({ x: 10, y: 12 });
  });

  it('drops pointer state when capture is lost', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent({ clientX: 10, clientY: 12 }));
    const yawBefore = rig.desiredYaw;

    element.dispatch('lostpointercapture', pointerEvent({ pointerId: 1 }));

    expect(rig.pointers.size).toBe(0);
    expect(rig.previousPinchDistance).toBe(0);
    expect(element.hasClass('is-dragging')).toBe(false);

    element.dispatch(
      'pointermove',
      pointerEvent({ pointerId: 1, clientX: 80, clientY: 90 }),
    );

    expect(rig.desiredYaw).toBe(yawBefore);
  });

  it('releases capture on pointer up', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent());
    element.dispatch('pointerup', pointerEvent());

    expect(rig.pointers.size).toBe(0);
    expect(element.releasePointerCapture).toHaveBeenCalledWith(1);
    expect(element.hasClass('is-dragging')).toBe(false);
  });

  it('clears pointer state on pointer cancel', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent());
    element.dispatch('pointercancel', pointerEvent());

    expect(rig.pointers.size).toBe(0);
    expect(element.hasClass('is-dragging')).toBe(false);
  });

  it('resets pinch state when one of two captured pointers is lost', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent({ pointerId: 1, clientX: 0 }));
    element.dispatch('pointerdown', pointerEvent({ pointerId: 2, clientX: 20 }));
    element.dispatch(
      'pointermove',
      pointerEvent({ pointerId: 2, clientX: 40 }),
    );

    expect(rig.previousPinchDistance).toBeGreaterThan(0);

    element.dispatch('lostpointercapture', pointerEvent({ pointerId: 2 }));

    expect(rig.pointers.size).toBe(1);
    expect(rig.previousPinchDistance).toBe(0);
    expect(element.hasClass('is-dragging')).toBe(true);
  });

  it('ignores non-primary mouse buttons', () => {
    const { element, rig } = createRig();

    element.dispatch(
      'pointerdown',
      pointerEvent({ pointerType: 'mouse', button: 2 }),
    );

    expect(rig.pointers.size).toBe(0);
    expect(element.setPointerCapture).not.toHaveBeenCalled();
  });

  it('removes the capture-loss listener and clears pointers on dispose', () => {
    const { element, rig } = createRig();

    element.dispatch('pointerdown', pointerEvent());

    expect(element.listenerCount('lostpointercapture')).toBe(1);

    rig.dispose();

    expect(element.listenerCount('lostpointercapture')).toBe(0);
    expect(rig.pointers.size).toBe(0);
    expect(element.hasClass('is-dragging')).toBe(false);
  });
});
