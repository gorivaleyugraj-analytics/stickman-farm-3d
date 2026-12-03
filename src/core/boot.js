import { formatStartupError } from './startupError.js';

/** Generous upper bound for engine download, scene construction and first frame. */
export const BOOT_WATCHDOG_MS = 20000;

export const BOOT_RETRY_HINT = 'Reload the page to try again.';

export const BOOT_TIMEOUT_MESSAGE =
  'The farm did not finish loading in time. Check your connection.';

function appendNestedError(lines, label, error) {
  if (!error) {
    return;
  }

  lines.push(
    '',
    `${label}: ${error.name ?? 'Error'}: ${error.message ?? String(error)}`,
  );

  if (typeof error.stack === 'string' && error.stack.length > 0) {
    lines.push(error.stack);
  }
}

function formatErrorDetails(error) {
  const name = error?.name ?? 'Error';
  const message = error?.message ?? String(error);
  const lines = [`Name: ${name}`, `Message: ${message}`];

  if (typeof error?.stack === 'string' && error.stack.length > 0) {
    lines.push('', 'Stack:', error.stack);
  }

  appendNestedError(lines, 'Retry', error?.fallbackError);
  appendNestedError(lines, 'Original import', error?.originalError);
  appendNestedError(lines, 'Retry import', error?.retryError);

  return lines.join('\n');
}

function describeError(error) {
  return `${error?.name ?? 'Error'}: ${error?.message ?? String(error)}`;
}

function createImportError(firstError, retryError) {
  const error = new Error(
    `The game engine failed to load after a retry. ` +
      `Original error: ${describeError(firstError)} ` +
      `Retry error: ${describeError(retryError)}`,
  );

  error.name = 'GameImportError';
  error.originalError = firstError;
  error.retryError = retryError;

  return error;
}

function bindToGlobal(fn) {
  return typeof fn === 'function' ? fn.bind(globalThis) : null;
}

/**
 * Owns the boot overlay lifecycle: a single watchdog, one error panel and one
 * ready transition. Dynamic import, Game construction and first-frame failures
 * all funnel through the same path, and a late watchdog can never replace a
 * game that has already reached its first frame.
 */
export function createBootController({
  sceneRoot = null,
  bootStatus = null,
  bootText = null,
  loadGame,
  watchdogMs = BOOT_WATCHDOG_MS,
  setTimeoutFn = globalThis.setTimeout,
  clearTimeoutFn = globalThis.clearTimeout,
  onReady = null,
} = {}) {
  if (typeof loadGame !== 'function') {
    throw new Error('createBootController requires a loadGame function.');
  }

  const setTimer = bindToGlobal(setTimeoutFn);
  const clearTimer = bindToGlobal(clearTimeoutFn);

  let state = 'idle';
  let watchdog = null;
  let errorShown = false;

  function clearWatchdog() {
    if (watchdog === null) {
      return;
    }

    clearTimer?.(watchdog);
    watchdog = null;
  }

  function showError(message, error = null) {
    if (errorShown || state === 'ready') {
      return;
    }

    errorShown = true;
    state = 'failed';
    clearWatchdog();

    if (!bootStatus || !bootText) {
      return;
    }

    const details = error ? `\n\n${formatErrorDetails(error)}` : '';
    const retry = message.includes(BOOT_RETRY_HINT)
      ? ''
      : `\n\n${BOOT_RETRY_HINT}`;

    bootStatus.classList.add('boot--error');
    bootText.textContent = `${message}${details}${retry}`;
  }

  function handleFirstFrame() {
    if (state !== 'loading') {
      return;
    }

    clearWatchdog();

    try {
      onReady?.();
    } catch (error) {
      console.error(
        'Stickman Farm 3D reached its first frame but the ready handler failed.',
        error,
      );
      showError(formatStartupError(error), error);
      return;
    }

    state = 'ready';
  }

  function fail(error) {
    console.error('Failed to start Stickman Farm 3D.', error);
    showError(formatStartupError(error), error);
  }

  /**
   * Retries only the module import, once. Construction and startup failures
   * are outside this helper and therefore never retried. A retry is not
   * started after the watchdog has already failed startup.
   */
  async function importGame() {
    try {
      return await loadGame();
    } catch (firstError) {
      if (state !== 'loading') {
        throw firstError;
      }

      try {
        return await loadGame();
      } catch (retryError) {
        throw createImportError(firstError, retryError);
      }
    }
  }

  async function loadAndStart() {
    const gameModule = await importGame();

    // A late import must not construct a game behind a failed boot overlay.
    if (state !== 'loading') {
      return;
    }

    const { Game } = gameModule;
    const game = new Game(sceneRoot);
    game.start(handleFirstFrame);
  }

  function start() {
    if (state !== 'idle') {
      return Promise.resolve();
    }

    state = 'loading';

    if (!sceneRoot) {
      showError('The game container is missing from the page.');
      return Promise.resolve();
    }

    if (setTimer) {
      watchdog = setTimer(() => {
        watchdog = null;
        showError(BOOT_TIMEOUT_MESSAGE);
      }, watchdogMs);
    }

    return loadAndStart().catch(fail);
  }

  return {
    start,
    getState: () => state,
  };
}
