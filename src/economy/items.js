/**
 * Configurable item catalogue. Adding a new crop or item later means adding an
 * entry here and wiring its price in prices.js; inventory and shop code is
 * item-agnostic.
 */
export const ITEM_DEFINITIONS = Object.freeze({
  wheatSeed: Object.freeze({
    id: 'wheatSeed',
    name: 'wheat seed',
    plural: 'wheat seeds',
    icon: '🌾',
    kind: 'seed',
    description: 'Plant in ploughed soil to grow wheat.',
  }),
  wheat: Object.freeze({
    id: 'wheat',
    name: 'harvested wheat',
    plural: 'harvested wheat',
    icon: '🌾',
    kind: 'produce',
    description: 'Sell at the farm shop for coins.',
  }),
});

export const WHEAT_SEED_ID = 'wheatSeed';
export const WHEAT_PRODUCE_ID = 'wheat';

export function getItem(itemId) {
  return ITEM_DEFINITIONS[itemId] ?? null;
}

export function getItemLabel(item, quantity) {
  if (!item) {
    return 'item';
  }

  return quantity === 1 ? item.name : item.plural;
}
