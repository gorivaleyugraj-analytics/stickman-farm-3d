import { WHEAT_PRODUCE_ID, WHEAT_SEED_ID } from './items.js';

/**
 * Central economy configuration. All coin values are positive integers.
 * buyPrices are what the player pays; sellPrices are what the player receives.
 */
export const ECONOMY_CONFIG = Object.freeze({
  startingCoins: 100,
  buyPrices: Object.freeze({
    [WHEAT_SEED_ID]: 10,
  }),
  sellPrices: Object.freeze({
    [WHEAT_PRODUCE_ID]: 8,
  }),
});
