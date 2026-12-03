import { BARN_OBSTACLE } from '../entities/characterConfig.js';

export const INTERACTION_RANGE = 2.15;

/** Segment/AABB overlap in the XZ plane, used to stop interaction through walls. */
export function segmentIntersectsBox(x1, z1, x2, z2, box) {
  let tMin = 0;
  let tMax = 1;

  const dx = x2 - x1;

  if (Math.abs(dx) < 1e-9) {
    if (x1 < box.minX || x1 > box.maxX) {
      return false;
    }
  } else {
    let near = (box.minX - x1) / dx;
    let far = (box.maxX - x1) / dx;

    if (near > far) {
      const swap = near;
      near = far;
      far = swap;
    }

    tMin = Math.max(tMin, near);
    tMax = Math.min(tMax, far);

    if (tMin > tMax) {
      return false;
    }
  }

  const dz = z2 - z1;

  if (Math.abs(dz) < 1e-9) {
    if (z1 < box.minZ || z1 > box.maxZ) {
      return false;
    }
  } else {
    let near = (box.minZ - z1) / dz;
    let far = (box.maxZ - z1) / dz;

    if (near > far) {
      const swap = near;
      near = far;
      far = swap;
    }

    tMin = Math.max(tMin, near);
    tMax = Math.min(tMax, far);

    if (tMin > tMax) {
      return false;
    }
  }

  return true;
}

/**
 * Selects the nearest plot within reach, rejecting plots hidden behind solid
 * obstacles. Locked plots are still returned so the UI can explain why they
 * cannot be farmed.
 */
export class PlotInteractionSystem {
  constructor({
    farm,
    range = INTERACTION_RANGE,
    obstacles = [BARN_OBSTACLE],
  } = {}) {
    this.farm = farm;
    this.range = range;
    this.obstacles = obstacles;
    this.target = null;
  }

  update(playerX, playerZ) {
    const plots = this.farm.getPlots();
    const rangeSquared = this.range * this.range;
    let best = null;
    let bestDistance = Infinity;

    for (let i = 0; i < plots.length; i += 1) {
      const plot = plots[i];
      const dx = plot.x - playerX;
      const dz = plot.z - playerZ;
      const distance = dx * dx + dz * dz;

      if (distance > rangeSquared || distance >= bestDistance) {
        continue;
      }

      if (this.isBlocked(playerX, playerZ, plot.x, plot.z)) {
        continue;
      }

      best = plot;
      bestDistance = distance;
    }

    this.target = best;
    return best;
  }

  isBlocked(x1, z1, x2, z2) {
    for (let i = 0; i < this.obstacles.length; i += 1) {
      if (segmentIntersectsBox(x1, z1, x2, z2, this.obstacles[i])) {
        return true;
      }
    }

    return false;
  }
}
