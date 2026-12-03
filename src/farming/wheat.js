/**
 * Configuration-driven wheat crop. All timings are in seconds of accumulated
 * game time. The visual stages are ordered by their minimum progress.
 */
export const WHEAT = Object.freeze({
  id: 'wheat',
  name: 'Wheat',
  growthDurationSeconds: 60,
  harvestReadyProgress: 1,
  startingSeeds: 6,
  yieldSeeds: 1,
  yieldProduce: 1,
  ploughMoisture: 0.3,
  water: Object.freeze({
    amount: 0.75,
    actionThreshold: 0.6,
    slowThreshold: 0.55,
    dryThreshold: 0.16,
    slowGrowthMultiplier: 0.5,
    drainPerSecond: 0.014,
  }),
  stages: Object.freeze([
    Object.freeze({ id: 'seed', name: 'Seed', minProgress: 0, scale: 1 }),
    Object.freeze({ id: 'sprout', name: 'Sprout', minProgress: 0.2, scale: 1 }),
    Object.freeze({ id: 'growing', name: 'Growing', minProgress: 0.55, scale: 1.05 }),
    Object.freeze({ id: 'mature', name: 'Mature', minProgress: 0.9, scale: 1.12 }),
  ]),
});
