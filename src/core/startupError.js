import { isWebGLContextError } from './renderer.js';

/**
 * Builds an accurate boot-overlay message from a startup exception. Only real
 * WebGL context-creation failures are described as WebGL problems; every other
 * exception is reported as a general startup failure with its own message.
 */
export function formatStartupError(error) {
  const message =
    typeof error?.message === 'string' && error.message.length > 0
      ? error.message
      : String(error);

  const retryMessage =
    typeof error?.fallbackError?.message === 'string' &&
    error.fallbackError.message.length > 0
      ? error.fallbackError.message
      : null;

  const detail =
    retryMessage && retryMessage !== message
      ? `${message} Retry with conservative settings: ${retryMessage}`
      : message;

  return isWebGLContextError(error)
    ? `WebGL 2 could not start. ${detail}`
    : `The game failed to start. ${detail}`;
}
