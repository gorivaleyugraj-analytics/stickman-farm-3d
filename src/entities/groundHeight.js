import {
  GRID_SIZE,
  PLOT_PITCH,
  PLOT_SIZE,
} from '../world/layout.js';
import { getPathTopHeight } from '../world/paths.js';
import { getTerrainHeight } from '../world/terrainHeight.js';

export const PLOT_WALK_HEIGHT = 0.16;

/**
 * Ground height used by the character. Raised plot beds and dirt paths are
 * walkable, while the surrounding farm stays on the terrain height function.
 */
export function getWalkableHeight(x, z) {
  const offset = (GRID_SIZE - 1) / 2;
  const column = Math.round(x / PLOT_PITCH + offset);
  const row = Math.round(z / PLOT_PITCH + offset);

  if (column >= 0 && column < GRID_SIZE && row >= 0 && row < GRID_SIZE) {
    const centerX = (column - offset) * PLOT_PITCH;
    const centerZ = (row - offset) * PLOT_PITCH;
    const half = PLOT_SIZE / 2;

    if (Math.abs(x - centerX) <= half && Math.abs(z - centerZ) <= half) {
      return PLOT_WALK_HEIGHT;
    }
  }

  const pathHeight = getPathTopHeight(x, z);

  if (pathHeight > 0) {
    return pathHeight;
  }

  return getTerrainHeight(x, z);
}
