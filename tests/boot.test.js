import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BOOT_RETRY_HINT,
  BOOT_TIMEOUT_MESSAGE,
  BOOT_WATCHDOG_MS,
  createBootController,
} from '../src/core/boot.js';

function createHarness(overrides = {}) {
  const bootStatus = { classList: { add: vi.fn() } };
  const bootText = { textContent: '' };
  const onReady = vi.fn();
  const loadGame = overrides.loadGame ?? vi.fn();

  const controller = createBootController({
    sceneRoot: { id: 'scene-root' },
    bootStatus,
    bootText,
    loadGame,
    onReady,
    ...overrides,
  });

  return { controller, bootStatus, bootText, onReady, loadGame };
}

function successfulGame() {
  return {
    Game: class {
      start(callback) {
        callback();
      }
    },
  };
}

describe('boot controller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clears the watchdog after the first successful frame', async () => {
    const loadGame = vi.fn().mockResolvedValue(successfulGame());
    const { controller, bootStatus, bootText, onReady } = createHarness({
      loadGame,
    });

    await controller.start();

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(controller.getState()).toBe('ready');
    expect(vi.getTimerCount()).toBe(0);

    vi.advanceTimersByTime(BOOT_WATCHDOG_MS * 2);

    expect(bootStatus.classList.add).not.toHaveBeenCalled();
    expect(bootText.textContent).toBe('');
  });

  it('shows an error when both dynamic import attempts fail', async () => {
    const error = new Error('Failed to fetch dynamically imported module');
    const loadGame = vi.fn().mockRejectedValue(error);
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await expect(controller.start()).resolves.toBeUndefined();

    expect(loadGame).toHaveBeenCalledTimes(2);
    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootStatus.classList.add).toHaveBeenCalledWith('boot--error');
    expect(bootText.textContent).toContain('The game failed to start.');
    expect(bootText.textContent).toContain(
      'Failed to fetch dynamically imported module',
    );
    expect(bootText.textContent).toContain(BOOT_RETRY_HINT);
    expect(controller.getState()).toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('retries the dynamic import once and starts when the retry succeeds', async () => {
    const loadGame = vi
      .fn()
      .mockRejectedValueOnce(new Error('Transient network failure'))
      .mockResolvedValueOnce(successfulGame());
    const { controller, bootStatus, bootText, onReady } = createHarness({
      loadGame,
    });

    await controller.start();

    expect(loadGame).toHaveBeenCalledTimes(2);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(controller.getState()).toBe('ready');
    expect(vi.getTimerCount()).toBe(0);

    vi.advanceTimersByTime(BOOT_WATCHDOG_MS * 2);

    expect(bootStatus.classList.add).not.toHaveBeenCalled();
    expect(bootText.textContent).toBe('');
  });

  it('keeps the original import error when the retry also fails', async () => {
    const firstError = new Error('First import failed');
    const retryError = new Error('Retry import failed');
    const loadGame = vi
      .fn()
      .mockRejectedValueOnce(firstError)
      .mockRejectedValueOnce(retryError);
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await controller.start();

    expect(loadGame).toHaveBeenCalledTimes(2);
    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootText.textContent).toContain('First import failed');
    expect(bootText.textContent).toContain('Retry import failed');
    expect(bootText.textContent).toContain('Original error:');
    expect(bootText.textContent).toContain('Retry error:');
    expect(controller.getState()).toBe('failed');
  });

  it('shows a visible error when the first frame never arrives', async () => {
    const loadGame = vi.fn().mockResolvedValue({
      Game: class {
        start() {}
      },
    });
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await controller.start();

    expect(bootStatus.classList.add).not.toHaveBeenCalled();

    vi.advanceTimersByTime(BOOT_WATCHDOG_MS - 1);
    expect(bootStatus.classList.add).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);

    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootStatus.classList.add).toHaveBeenCalledWith('boot--error');
    expect(bootText.textContent).toContain(BOOT_TIMEOUT_MESSAGE);
    expect(bootText.textContent).toContain(BOOT_RETRY_HINT);
    expect(controller.getState()).toBe('failed');
  });

  it('does not overwrite a successful game with a late timeout', async () => {
    const loadGame = vi.fn().mockResolvedValue(successfulGame());
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await controller.start();
    vi.advanceTimersByTime(BOOT_WATCHDOG_MS * 3);

    expect(bootStatus.classList.add).not.toHaveBeenCalled();
    expect(bootText.textContent).toBe('');
    expect(controller.getState()).toBe('ready');
  });

  it('does not retry after the watchdog has already failed startup', async () => {
    let rejectLoad;
    const loadGame = vi.fn(
      () =>
        new Promise((_, reject) => {
          rejectLoad = reject;
        }),
    );
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    const startPromise = controller.start();

    vi.advanceTimersByTime(BOOT_WATCHDOG_MS);
    rejectLoad(new Error('Late import failure'));
    await startPromise;

    expect(loadGame).toHaveBeenCalledTimes(1);
    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootText.textContent).toContain(BOOT_TIMEOUT_MESSAGE);
    expect(controller.getState()).toBe('failed');
  });

  it('does not create duplicate error overlays for repeated failures', async () => {
    let rejectLoad;
    const loadGame = vi.fn(
      () =>
        new Promise((_, reject) => {
          rejectLoad = reject;
        }),
    );
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    const startPromise = controller.start();

    vi.advanceTimersByTime(BOOT_WATCHDOG_MS);
    const timeoutText = bootText.textContent;

    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(timeoutText).toContain(BOOT_TIMEOUT_MESSAGE);

    rejectLoad(new Error('Late import failure'));
    await startPromise;

    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootText.textContent).toBe(timeoutText);
  });

  it('shows an error when Game construction fails', async () => {
    const loadGame = vi.fn().mockResolvedValue({
      Game: class {
        constructor() {
          throw new Error('Renderer construction failed.');
        }
      },
    });
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await controller.start();

    expect(loadGame).toHaveBeenCalledTimes(1);
    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootText.textContent).toContain('The game failed to start.');
    expect(bootText.textContent).toContain('Renderer construction failed.');
    expect(bootText.textContent).toContain(BOOT_RETRY_HINT);
  });

  it('shows an error when Game.start throws synchronously', async () => {
    const loadGame = vi.fn().mockResolvedValue({
      Game: class {
        start() {
          throw new Error('First render setup failed.');
        }
      },
    });
    const { controller, bootStatus, bootText } = createHarness({ loadGame });

    await controller.start();

    expect(loadGame).toHaveBeenCalledTimes(1);
    expect(bootStatus.classList.add).toHaveBeenCalledTimes(1);
    expect(bootText.textContent).toContain('First render setup failed.');
    expect(bootText.textContent).toContain(BOOT_RETRY_HINT);
  });
});
