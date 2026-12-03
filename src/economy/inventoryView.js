import { WHEAT_PRODUCE_ID, WHEAT_SEED_ID } from './items.js';

/**
 * Pure display state shared by the HUD and the inventory panel. Tests can
 * verify the values without a DOM or Three.js.
 */
export function createInventoryView(inventory, economy) {
  return {
    seeds: inventory.getQuantity(WHEAT_SEED_ID),
    wheat: inventory.getQuantity(WHEAT_PRODUCE_ID),
    coins: economy.getBalance(),
  };
}
