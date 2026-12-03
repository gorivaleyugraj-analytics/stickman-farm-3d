/** Clamp a number to the inclusive [min, max] range. */
export function clamp(value, min, max) {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(Math.max(value, min), max);
}

/** Smooth Hermite interpolation between two edges. */
export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Keep the renderer resolution sharp without overloading mobile GPUs. */
export function getPixelRatio(devicePixelRatio, maxRatio) {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;

  return clamp(ratio, 1, maxRatio);
}
