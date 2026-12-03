import { clamp } from '../core/math.js';

/**
 * Pure crop growth rules. This module owns no scene objects and no plot state;
 * it only interprets a crop configuration and advances a crop record.
 */
export class CropGrowthSystem {
  constructor(config) {
    this.config = config;
    this.duration = config.growthDurationSeconds;
  }

  createCrop() {
    return {
      cropId: this.config.id,
      growthSeconds: 0,
    };
  }

  getProgress(crop) {
    if (!crop || this.duration <= 0) {
      return 0;
    }

    return clamp(crop.growthSeconds / this.duration, 0, 1);
  }

  isReady(crop) {
    return Boolean(crop) && this.getProgress(crop) >= this.config.harvestReadyProgress;
  }

  getStageIndex(crop) {
    const progress = this.getProgress(crop);
    let index = 0;

    for (let i = 0; i < this.config.stages.length; i += 1) {
      if (progress >= this.config.stages[i].minProgress) {
        index = i;
      }
    }

    return index;
  }

  getStage(crop) {
    return this.config.stages[this.getStageIndex(crop)];
  }

  getGrowthRate(moisture) {
    const water = this.config.water;

    if (moisture <= water.dryThreshold) {
      return 0;
    }

    if (moisture < water.slowThreshold) {
      return water.slowGrowthMultiplier;
    }

    return 1;
  }

  /** Mutates the crop record and returns the growth rate that was used. */
  advance(crop, deltaSeconds, moisture) {
    const rate = this.getGrowthRate(moisture);
    const dt = Math.max(0, Number(deltaSeconds) || 0);

    if (rate > 0 && dt > 0) {
      crop.growthSeconds = Math.min(
        this.duration,
        crop.growthSeconds + dt * rate,
      );
    }

    return rate;
  }
}
