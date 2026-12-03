import { describe, expect, it, vi } from 'vitest';

import {
  FALLBACK_RENDERER_OPTIONS,
  PREFERRED_RENDERER_OPTIONS,
  createRendererWithFallback,
  isWebGLContextError,
} from '../src/core/renderer.js';
import { formatStartupError } from '../src/core/startupError.js';

const CANVAS = Object.freeze({ kind: 'canvas' });

function contextError(
  message = 'THREE.WebGLRenderer: Error creating WebGL context.',
) {
  return new Error(message);
}

function attempt(fn) {
  try {
    return { result: fn(), error: null };
  } catch (error) {
    return { result: null, error };
  }
}

describe('renderer creation', () => {
  it('uses the preferred context attributes when they work', () => {
    const createRenderer = vi.fn(() => ({ created: true }));

    const renderer = createRendererWithFallback({
      canvas: CANVAS,
      createRenderer,
    });

    expect(renderer).toEqual({ created: true });
    expect(createRenderer).toHaveBeenCalledTimes(1);
    expect(createRenderer).toHaveBeenCalledWith({
      canvas: CANVAS,
      ...PREFERRED_RENDERER_OPTIONS,
    });
  });

  it('retries once on the same canvas after a context error', () => {
    const calls = [];
    const onFallback = vi.fn();
    const createRenderer = vi.fn((options) => {
      calls.push(options);

      if (calls.length === 1) {
        throw contextError(
          'THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.',
        );
      }

      return { created: true };
    });

    const renderer = createRendererWithFallback({
      canvas: CANVAS,
      createRenderer,
      onFallback,
    });

    expect(renderer).toEqual({ created: true });
    expect(createRenderer).toHaveBeenCalledTimes(2);
    expect(calls[0]).toEqual({
      canvas: CANVAS,
      ...PREFERRED_RENDERER_OPTIONS,
    });
    expect(calls[1]).toEqual({
      canvas: CANVAS,
      ...FALLBACK_RENDERER_OPTIONS,
    });
    expect(calls[0].canvas).toBe(calls[1].canvas);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it('does not retry or relabel unrelated startup exceptions', () => {
    const error = new Error('Farm save could not be applied.');
    const createRenderer = vi.fn(() => {
      throw error;
    });

    const { error: caught } = attempt(() =>
      createRendererWithFallback({ canvas: CANVAS, createRenderer }),
    );

    expect(caught).toBe(error);
    expect(createRenderer).toHaveBeenCalledTimes(1);
  });

  it('preserves the original error when the conservative retry also fails', () => {
    const original = contextError(
      'THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.',
    );
    const retry = contextError();
    const createRenderer = vi
      .fn()
      .mockImplementationOnce(() => {
        throw original;
      })
      .mockImplementationOnce(() => {
        throw retry;
      });

    const { error: caught } = attempt(() =>
      createRendererWithFallback({ canvas: CANVAS, createRenderer }),
    );

    expect(caught).toBe(original);
    expect(caught.fallbackError).toBe(retry);
    expect(createRenderer).toHaveBeenCalledTimes(2);
  });

  it('rejects a missing renderer factory', () => {
    expect(() =>
      createRendererWithFallback({ canvas: CANVAS }),
    ).toThrow(/createRenderer function/);
  });
});

describe('WebGL context error detection', () => {
  it('matches only the context-creation errors from Three.js', () => {
    expect(isWebGLContextError(contextError())).toBe(true);
    expect(
      isWebGLContextError(
        contextError(
          'THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.',
        ),
      ),
    ).toBe(true);

    expect(isWebGLContextError(new Error('Something else broke.'))).toBe(false);
    expect(isWebGLContextError(new Error('Error creating a texture.'))).toBe(
      false,
    );
    expect(isWebGLContextError(null)).toBe(false);
    expect(isWebGLContextError(undefined)).toBe(false);
    expect(isWebGLContextError('Error creating WebGL context.')).toBe(false);
  });
});

describe('startup error reporting', () => {
  it('reports unrelated exceptions with their own message', () => {
    const message = formatStartupError(new Error('Farm save could not be applied.'));

    expect(message).toBe(
      'The game failed to start. Farm save could not be applied.',
    );
    expect(message).not.toMatch(/WebGL/i);
  });

  it('labels real context failures as WebGL 2 problems', () => {
    const message = formatStartupError(contextError());

    expect(message).toBe(
      'WebGL 2 could not start. THREE.WebGLRenderer: Error creating WebGL context.',
    );
  });

  it('includes the retry failure when both attempts fail', () => {
    const error = contextError(
      'THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.',
    );
    error.fallbackError = contextError();

    const message = formatStartupError(error);

    expect(message).toContain('WebGL 2 could not start.');
    expect(message).toContain('selected attributes');
    expect(message).toContain('Retry with conservative settings');
    expect(message).toContain('Error creating WebGL context.');
  });

  it('handles non-Error values without losing the text', () => {
    expect(formatStartupError('plain failure')).toBe(
      'The game failed to start. plain failure',
    );
  });
});
