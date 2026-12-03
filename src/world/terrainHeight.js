import { clamp } from '../core/math.js';

export const FLAT_RADIUS = 23;

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Shared terrain height so props sit correctly on the rolling edges. */
export function getTerrainHeight(x, z) {
  const radius = Math.hypot(x, z);
  const edge = smoothstep(FLAT_RADIUS, FLAT_RADIUS + 20, radius);
  const roll =
    Math.sin(x * 0.16) * Math.cos(z * 0.13) * 1.1 +
    Math.sin((x + z) * 0.06) * 1.6;

  return edge * (2.2 + roll * 0.6);
}
