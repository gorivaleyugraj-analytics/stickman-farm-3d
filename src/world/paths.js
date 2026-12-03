import { GRID_HALF } from './layout.js';

export const PATH_THICKNESS = 0.04;
const PATH_BASE_LIFT = 0.028;
const PATH_LIFT_STEP = 0.0015;

const laneLength = GRID_HALF * 2 + 1.2;
const laneOffset = GRID_HALF + 0.7;

/**
 * Dirt paths laid over the terrain. Rendering and the character's ground
 * alignment share this data, so feet and contact shadows rest on the path
 * surface instead of sinking into it.
 */
export const PATHS = Object.freeze([
  { width: 0.5, depth: laneLength, x: -3, z: 0, pale: false },
  { width: 0.5, depth: laneLength, x: 0, z: 0, pale: false },
  { width: 0.5, depth: laneLength, x: 3, z: 0, pale: false },
  { width: laneLength, depth: 0.5, x: 0, z: -3, pale: false },
  { width: laneLength, depth: 0.5, x: 0, z: 0, pale: false },
  { width: laneLength, depth: 0.5, x: 0, z: 3, pale: false },
  { width: 0.85, depth: laneLength + 1.2, x: -laneOffset, z: 0, pale: false },
  { width: 0.85, depth: laneLength + 1.2, x: laneOffset, z: 0, pale: false },
  { width: laneLength + 1.2, depth: 0.85, x: 0, z: -laneOffset, pale: false },
  { width: laneLength + 1.2, depth: 0.85, x: 0, z: laneOffset, pale: false },
  { width: 1.35, depth: 4.1, x: 0, z: 8.35, pale: true },
  { width: 2.6, depth: 2.5, x: 0, z: -6.9, pale: true },
  { width: 3.2, depth: 1.1, x: 0, z: -7.85, pale: false },
]);

export function getPathCenterY(index) {
  return PATH_BASE_LIFT + index * PATH_LIFT_STEP;
}

/** Highest path surface at a position, or 0 when there is no path. */
export function getPathTopHeight(x, z) {
  let top = 0;

  for (let index = 0; index < PATHS.length; index += 1) {
    const path = PATHS[index];

    if (
      Math.abs(x - path.x) <= path.width / 2 &&
      Math.abs(z - path.z) <= path.depth / 2
    ) {
      top = Math.max(top, getPathCenterY(index) + PATH_THICKNESS / 2);
    }
  }

  return top;
}
