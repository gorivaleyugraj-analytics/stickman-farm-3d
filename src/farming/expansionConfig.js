/**
 * Configurable farm-expansion pricing. The first purchase costs
 * `initialPrice`; each later purchase adds `priceStep`, capped at `maxPrice`.
 * With the defaults the twelve locked plots cost 50, 75, 100 … 325 coins.
 */
export const PLOT_EXPANSION_CONFIG = Object.freeze({
  initialUnlockedPlots: 4,
  initialPrice: 50,
  priceStep: 25,
  maxPrice: 400,
});

/** Price of the next expansion, where index 0 is the first purchase. */
export function getExpansionPrice(
  expansionIndex,
  config = PLOT_EXPANSION_CONFIG,
) {
  const index = Math.max(0, Math.floor(Number(expansionIndex) || 0));
  const price = config.initialPrice + config.priceStep * index;

  return Math.min(config.maxPrice, price);
}
