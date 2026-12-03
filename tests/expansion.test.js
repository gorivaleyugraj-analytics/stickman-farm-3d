import { describe, expect, it } from 'vitest';

import { EconomySystem } from '../src/economy/EconomySystem.js';
import { InventorySystem } from '../src/economy/InventorySystem.js';
import {
  WHEAT_PRODUCE_ID,
  WHEAT_SEED_ID,
} from '../src/economy/items.js';
import { FarmSystem } from '../src/farming/FarmSystem.js';
import { PlotExpansionSystem } from '../src/farming/PlotExpansionSystem.js';
import {
  PLOT_EXPANSION_CONFIG,
  getExpansionPrice,
} from '../src/farming/expansionConfig.js';
import { WHEAT } from '../src/farming/wheat.js';

const TEST_CROP = {
  ...WHEAT,
  growthDurationSeconds: 1,
  yieldSeeds: 1,
  yieldProduce: 1,
  water: {
    ...WHEAT.water,
    drainPerSecond: 0,
  },
};

function createSystems({
  coins = 100,
  seeds = 6,
  config = PLOT_EXPANSION_CONFIG,
} = {}) {
  const inventory = new InventorySystem({
    initial: { [WHEAT_SEED_ID]: seeds },
  });
  const economy = new EconomySystem({ startingCoins: coins });
  const farm = new FarmSystem({ inventory, cropConfig: TEST_CROP });
  const expansion = new PlotExpansionSystem({ farm, economy, config });

  return { inventory, economy, farm, expansion };
}

describe('plot expansion prices', () => {
  it('starts at 50 coins and rises by 25 for each later unlock', () => {
    expect(getExpansionPrice(0)).toBe(50);
    expect(getExpansionPrice(1)).toBe(75);
    expect(getExpansionPrice(2)).toBe(100);
    expect(getExpansionPrice(3)).toBe(125);
  });

  it('supports a custom price curve and a maximum price', () => {
    const config = {
      initialUnlockedPlots: 4,
      initialPrice: 10,
      priceStep: 5,
      maxPrice: 22,
    };

    expect(getExpansionPrice(0, config)).toBe(10);
    expect(getExpansionPrice(1, config)).toBe(15);
    expect(getExpansionPrice(2, config)).toBe(20);
    expect(getExpansionPrice(3, config)).toBe(22);
    expect(getExpansionPrice(20, config)).toBe(22);
  });
});

describe('PlotExpansionSystem', () => {
  it('starts with four unlocked plots and quotes the first expansion', () => {
    const { economy, expansion } = createSystems();

    expect(expansion.getUnlockedCount()).toBe(4);
    expect(expansion.getLockedPlots()).toHaveLength(12);
    expect(expansion.getPrice()).toBe(50);

    const quote = expansion.quote({ id: 'plot-0-0', unlocked: false });

    expect(quote.ok).toBe(true);
    expect(quote.price).toBe(50);
    expect(quote.balance).toBe(100);
    expect(quote.affordable).toBe(true);
    expect(economy.getBalance()).toBe(100);
  });

  it('unlocks a plot, deducts coins once and makes it farmable', () => {
    const { economy, farm, expansion } = createSystems();
    const plot = farm.getPlot('plot-0-0');

    expect(plot.unlocked).toBe(false);
    expect(plot.state).toBe('locked');

    const result = expansion.unlock(plot);

    expect(result.ok).toBe(true);
    expect(result.price).toBe(50);
    expect(result.balance).toBe(50);
    expect(economy.getBalance()).toBe(50);
    expect(plot.unlocked).toBe(true);
    expect(plot.state).toBe('grass');
    expect(plot.crop).toBeNull();
    expect(expansion.getUnlockedCount()).toBe(5);
    expect(expansion.getPrice()).toBe(75);
  });

  it('rejects an already unlocked plot without charging coins', () => {
    const { economy, farm, expansion } = createSystems();
    const plot = farm.getPlot('plot-1-1');

    const result = expansion.unlock(plot);

    expect(result.ok).toBe(false);
    expect(result.message).toContain('already unlocked');
    expect(economy.getBalance()).toBe(100);
    expect(plot.unlocked).toBe(true);
  });

  it('rejects insufficient coins and leaves the plot locked', () => {
    const { economy, farm, expansion } = createSystems({ coins: 40 });
    const plot = farm.getPlot('plot-0-0');

    const quote = expansion.quote(plot);
    const result = expansion.unlock(plot);

    expect(quote.affordable).toBe(false);
    expect(quote.message).toContain('Not enough coins');
    expect(result.ok).toBe(false);
    expect(economy.getBalance()).toBe(40);
    expect(plot.unlocked).toBe(false);
    expect(plot.state).toBe('locked');
    expect(expansion.getUnlockedCount()).toBe(4);
  });

  it('charges 50, 75 and 100 for the first three expansions', () => {
    const { economy, farm, expansion } = createSystems({ coins: 1000 });
    const ids = ['plot-0-0', 'plot-0-1', 'plot-0-2'];
    const prices = [];

    for (const id of ids) {
      const result = expansion.unlock(farm.getPlot(id));
      expect(result.ok).toBe(true);
      prices.push(result.price);
    }

    expect(prices).toEqual([50, 75, 100]);
    expect(economy.getBalance()).toBe(775);
    expect(expansion.getUnlockedCount()).toBe(7);
    expect(expansion.getPrice()).toBe(125);
  });

  it('exposes a context unlock action with price and balance', () => {
    const { farm, expansion } = createSystems({ coins: 30 });
    const plot = farm.getPlot('plot-0-0');

    const action = expansion.getActionForPlot(plot);

    expect(action.id).toBe('UNLOCK');
    expect(action.label).toBe('UNLOCK');
    expect(action.price).toBe(50);
    expect(action.message).toContain('50');
    expect(action.message).toContain('Need 20 more');
    expect(action.tone).toBe('warning');
    expect(expansion.getActionForPlot(farm.getPlot('plot-1-1'))).toBeNull();
  });

  it('supports the complete farming lifecycle on a newly unlocked plot', () => {
    const { inventory, farm, expansion } = createSystems({
      coins: 100,
      seeds: 1,
    });
    const plot = farm.getPlot('plot-0-0');

    expect(farm.performAction(plot, 'PLOUGH').ok).toBe(false);
    expect(expansion.unlock(plot).ok).toBe(true);
    expect(farm.performAction(plot, 'PLOUGH').ok).toBe(true);
    expect(farm.performAction(plot, 'PLANT').ok).toBe(true);
    expect(farm.performAction(plot, 'WATER').ok).toBe(true);

    farm.update(1);

    expect(plot.state).toBe('ready');
    expect(farm.performAction(plot, 'HARVEST').ok).toBe(true);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);
    expect(plot.state).toBe('ploughed');
  });

  it('rejects missing plots and invalid starting configuration', () => {
    const { expansion } = createSystems();

    expect(expansion.unlock(null).ok).toBe(false);
    expect(expansion.quote(null).ok).toBe(false);

    expect(
      () =>
        new PlotExpansionSystem({
          farm: null,
          economy: new EconomySystem(),
        }),
    ).toThrow();

    const { farm, economy } = createSystems();

    expect(
      () =>
        new PlotExpansionSystem({
          farm,
          economy,
          config: {
            initialUnlockedPlots: 4,
            initialPrice: 0,
            priceStep: 25,
            maxPrice: 400,
          },
        }),
    ).toThrow();
  });
});
