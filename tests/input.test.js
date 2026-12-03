import { afterEach, describe, expect, it } from 'vitest';

import { KeyboardInput } from '../src/input/KeyboardInput.js';

function createFakeTarget() {
  const handlers = new Map();

  return {
    handlers,
    addEventListener(type, handler) {
      handlers.set(type, handler);
    },
    removeEventListener() {},
  };
}

function keyEvent(code, repeat = false) {
  return {
    code,
    repeat,
    target: { tagName: 'BODY' },
    preventDefault() {},
  };
}

describe('KeyboardInput action edge trigger', () => {
  const originalDocument = globalThis.document;

  afterEach(() => {
    globalThis.document = originalDocument;
  });

  it('queues one action per E or Space press, not while held', () => {
    globalThis.document = {
      addEventListener() {},
      removeEventListener() {},
      hidden: false,
    };

    const target = createFakeTarget();
    const input = new KeyboardInput(target);
    const keydown = target.handlers.get('keydown');

    keydown(keyEvent('KeyE'));
    expect(input.consumeAction()).toBe(true);
    expect(input.consumeAction()).toBe(false);

    keydown(keyEvent('Space'));
    expect(input.consumeAction()).toBe(true);

    keydown(keyEvent('KeyE', true));
    keydown(keyEvent('Space', true));
    expect(input.consumeAction()).toBe(false);

    keydown(keyEvent('KeyW'));
    expect(input.consumeAction()).toBe(false);
    expect(input.getMoveInput().y).toBe(1);

    input.dispose();
  });
});
