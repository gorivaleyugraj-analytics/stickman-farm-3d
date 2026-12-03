import { clamp } from '../core/math.js';

export const MIN_DISTANCE = 12;
export const MAX_DISTANCE = 34;
export const MIN_PITCH = 0.35;
export const MAX_PITCH = 1.32;

/** Portrait screens need a little more distance; the camera now follows the stickman. */
export function getDefaultDistance(aspect) {
  return aspect < 0.75 ? 20 : 16.5;
}

export function clampDistance(value) {
  return clamp(value, MIN_DISTANCE, MAX_DISTANCE);
}

export function clampPitch(value) {
  return clamp(value, MIN_PITCH, MAX_PITCH);
}
