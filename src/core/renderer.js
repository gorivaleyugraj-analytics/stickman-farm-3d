/**
 * Renderer construction with a single conservative retry.
 *
 * Three.js creates a WebGL 2 context only. Some Android GPU drivers reject the
 * preferred context attributes (`antialias` / `powerPreference`) even though a
 * WebGL 2 context with default attributes is available. In that case the first
 * construction throws and a second attempt with conservative attributes can
 * succeed.
 *
 * The same canvas is reused for the retry, so the page only ever owns one
 * canvas element and at most one live WebGL context.
 */

export const PREFERRED_RENDERER_OPTIONS = Object.freeze({
  antialias: true,
  powerPreference: 'high-performance',
});

export const FALLBACK_RENDERER_OPTIONS = Object.freeze({
  antialias: false,
  powerPreference: 'default',
});

const CONTEXT_ERROR_MARKER = 'Error creating WebGL context';

/** True only for the two context-creation errors thrown by Three.js. */
export function isWebGLContextError(error) {
  return Boolean(
    error &&
      typeof error.message === 'string' &&
      error.message.includes(CONTEXT_ERROR_MARKER),
  );
}

/**
 * Calls `createRenderer(options)` with the preferred options. If (and only if)
 * context creation fails, retries once with conservative options on the same
 * canvas. Any other exception is rethrown untouched so unrelated startup bugs
 * are never disguised as WebGL failures.
 */
export function createRendererWithFallback({
  canvas,
  createRenderer,
  preferredOptions = PREFERRED_RENDERER_OPTIONS,
  fallbackOptions = FALLBACK_RENDERER_OPTIONS,
  onFallback = null,
} = {}) {
  if (typeof createRenderer !== 'function') {
    throw new Error(
      'createRendererWithFallback requires a createRenderer function.',
    );
  }

  try {
    return createRenderer({ canvas, ...preferredOptions });
  } catch (error) {
    if (!isWebGLContextError(error)) {
      throw error;
    }

    onFallback?.(error);

    try {
      return createRenderer({ canvas, ...fallbackOptions });
    } catch (fallbackError) {
      // Keep the original failure as the primary error and preserve the retry
      // failure for the startup diagnostics.
      error.fallbackError = fallbackError;
      throw error;
    }
  }
}
