import { describe, expect, it } from 'vitest';

import { EconomySystem } from '../src/economy/EconomySystem.js';
import { InventorySystem } from '../src/economy/InventorySystem.js';
import { ShopSystem } from '../src/economy/ShopSystem.js';
import { createInventoryView } from '../src/economy/inventoryView.js';
import {
  WHEAT_PRODUCE_ID,
  WHEAT_SEED_ID,
  getItem,
} from '../src/economy/items.js';
import { ECONOMY_CONFIG } from '../src/economy/prices.js';
import { FarmSystem } from '../src/farming/FarmSystem.js';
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

function createSystems({ coins = 100, seeds = 6, wheat = 0 } = {}) {
  const inventory = new InventorySystem({
    initial: {
      [WHEAT_SEED_ID]: seeds,
      [WHEAT_PRODUCE_ID]: wheat,
    },
  });
  const economy = new EconomySystem({ startingCoins: coins });
  const shop = new ShopSystem({ inventory, economy });

  return { inventory, economy, shop };
}

function createFarm(inventory) {
  return new FarmSystem({ inventory, cropConfig: TEST_CROP });
}

function prepareReadyPlot(farm) {
  const plot = farm.getPlot('plot-1-1');
  farm.performAction(plot, 'PLOUGH');
  farm.performAction(plot, 'PLANT');
  farm.performAction(plot, 'WATER');
  farm.update(1);
  return plot;
}

describe('InventorySystem', () => {
  it('adds and removes items without ever going negative', () => {
    const inventory = new InventorySystem({
      initial: { [WHEAT_SEED_ID]: 2 },
    });

    const added = inventory.add(WHEAT_SEED_ID, 3);
    expect(added.ok).toBe(true);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(5);

    const removed = inventory.remove(WHEAT_SEED_ID, 4);
    expect(removed.ok).toBe(true);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);

    const tooMany = inventory.remove(WHEAT_SEED_ID, 2);
    expect(tooMany.ok).toBe(false);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);
  });

  it('rejects unknown items and invalid quantities', () => {
    const inventory = new InventorySystem();

    expect(inventory.add('unknown', 1).ok).toBe(false);
    expect(inventory.add(WHEAT_SEED_ID, 0).ok).toBe(false);
    expect(inventory.add(WHEAT_SEED_ID, -2).ok).toBe(false);
    expect(inventory.add(WHEAT_SEED_ID, 1.5).ok).toBe(false);
    expect(inventory.remove(WHEAT_SEED_ID, Number.NaN).ok).toBe(false);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(0);
  });

  it('removes several stacks atomically', () => {
    const inventory = new InventorySystem({
      initial: {
        [WHEAT_SEED_ID]: 4,
        [WHEAT_PRODUCE_ID]: 1,
      },
    });

    const result = inventory.removeMany([
      { itemId: WHEAT_SEED_ID, quantity: 2 },
      { itemId: WHEAT_PRODUCE_ID, quantity: 3 },
    ]);

    expect(result.ok).toBe(false);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(4);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
  });

  it('adds several stacks and aggregates duplicates', () => {
    const inventory = new InventorySystem();

    const result = inventory.addMany([
      { itemId: WHEAT_SEED_ID, quantity: 2 },
      { itemId: WHEAT_SEED_ID, quantity: 3 },
      { itemId: WHEAT_PRODUCE_ID, quantity: 1 },
    ]);

    expect(result.ok).toBe(true);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(5);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
    expect(inventory.getSnapshot()).toHaveLength(2);
  });

  it('validates starting configuration', () => {
    expect(() => new InventorySystem({ initial: { wheatSeed: -1 } })).toThrow();
    expect(() => new InventorySystem({ initial: { missing: 1 } })).toThrow();
  });
});

describe('EconomySystem', () => {
  it('spends and earns whole coins', () => {
    const economy = new EconomySystem({ startingCoins: 100 });

    expect(economy.spend(30).ok).toBe(true);
    expect(economy.getBalance()).toBe(70);
    expect(economy.earn(8).ok).toBe(true);
    expect(economy.getBalance()).toBe(78);
  });

  it('rejects insufficient funds without changing the balance', () => {
    const economy = new EconomySystem({ startingCoins: 5 });

    const result = economy.spend(10);

    expect(result.ok).toBe(false);
    expect(result.message).toContain('Not enough coins');
    expect(economy.getBalance()).toBe(5);
  });

  it('rejects invalid amounts and starting balances', () => {
    const economy = new EconomySystem({ startingCoins: 10 });

    expect(economy.spend(0).ok).toBe(false);
    expect(economy.spend(-5).ok).toBe(false);
    expect(economy.spend(1.5).ok).toBe(false);
    expect(economy.earn(0).ok).toBe(false);
    expect(economy.getBalance()).toBe(10);
    expect(() => new EconomySystem({ startingCoins: -1 })).toThrow();
  });
});

describe('ShopSystem', () => {
  it('uses the configured integer prices', () => {
    const { shop } = createSystems();

    expect(shop.getBuyPrice(WHEAT_SEED_ID)).toBe(10);
    expect(shop.getSellPrice(WHEAT_PRODUCE_ID)).toBe(8);
    expect(Number.isInteger(shop.getBuyPrice(WHEAT_SEED_ID))).toBe(true);
    expect(getItem(WHEAT_SEED_ID).name).toBe('wheat seed');
  });

  it('buys seeds and updates coins and stock immediately', () => {
    const { inventory, economy, shop } = createSystems();

    const result = shop.buy(WHEAT_SEED_ID, 3);

    expect(result.ok).toBe(true);
    expect(result.total).toBe(30);
    expect(economy.getBalance()).toBe(70);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(9);
  });

  it('rejects purchases without enough coins and leaves both sides unchanged', () => {
    const { inventory, economy, shop } = createSystems({ coins: 5, seeds: 1 });

    const result = shop.buy(WHEAT_SEED_ID, 1);

    expect(result.ok).toBe(false);
    expect(result.message).toContain('Not enough coins');
    expect(economy.getBalance()).toBe(5);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);
  });

  it('rejects invalid purchase quantities', () => {
    const { inventory, economy, shop } = createSystems();

    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      const result = shop.buy(WHEAT_SEED_ID, quantity);

      expect(result.ok).toBe(false);
    }

    expect(economy.getBalance()).toBe(100);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(6);
  });

  it('sells wheat and removes only the quantity sold', () => {
    const { inventory, economy, shop } = createSystems({ wheat: 3 });

    const result = shop.sell(WHEAT_PRODUCE_ID, 2);

    expect(result.ok).toBe(true);
    expect(result.total).toBe(16);
    expect(economy.getBalance()).toBe(116);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
  });

  it('prevents selling more than the available produce', () => {
    const { inventory, economy, shop } = createSystems({ wheat: 2 });

    const result = shop.sell(WHEAT_PRODUCE_ID, 3);

    expect(result.ok).toBe(false);
    expect(result.message).toContain('only have 2');
    expect(economy.getBalance()).toBe(100);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(2);
  });

  it('quotes totals before confirmation', () => {
    const { shop } = createSystems({ coins: 25, wheat: 4 });

    const buyQuote = shop.quoteBuy(WHEAT_SEED_ID, 3);
    expect(buyQuote.total).toBe(30);
    expect(buyQuote.affordable).toBe(false);

    const sellQuote = shop.quoteSell(WHEAT_PRODUCE_ID, 4);
    expect(sellQuote.total).toBe(32);
    expect(sellQuote.available).toBe(true);
  });
});

describe('Farm inventory integration', () => {
  it('shares one seed count between the farm and the inventory', () => {
    const { inventory } = createSystems({ seeds: 2 });
    const farm = createFarm(inventory);

    expect(farm.getSeedCount()).toBe(2);

    inventory.add(WHEAT_SEED_ID, 3);
    expect(farm.getSeedCount()).toBe(5);

    const plot = farm.getPlot('plot-1-1');
    farm.performAction(plot, 'PLOUGH');
    farm.performAction(plot, 'PLANT');

    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(4);
    expect(farm.getSeedCount()).toBe(4);
  });

  it('refuses to plant without seeds and leaves the plot prepared', () => {
    const { inventory } = createSystems({ seeds: 0 });
    const farm = createFarm(inventory);
    const plot = farm.getPlot('plot-1-1');

    farm.performAction(plot, 'PLOUGH');
    const action = farm.getActionForPlot(plot);
    const result = farm.performAction(plot, 'PLANT');

    expect(action.id).toBeNull();
    expect(action.message).toContain('Buy more at the shop');
    expect(result.ok).toBe(false);
    expect(plot.state).toBe('ploughed');
    expect(plot.crop).toBeNull();
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(0);
  });

  it('adds harvested wheat and the seed reward to the inventory', () => {
    const { inventory } = createSystems({ seeds: 2, wheat: 0 });
    const farm = createFarm(inventory);
    const plot = prepareReadyPlot(farm);

    expect(plot.state).toBe('ready');

    const result = farm.performAction(plot, 'HARVEST');

    expect(result.ok).toBe(true);
    expect(result.message).toContain('+1 wheat');
    expect(result.message).toContain('+1 seed');
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(2);
    expect(plot.state).toBe('ploughed');
    expect(plot.crop).toBeNull();
  });

  it('does not touch inventory when harvesting an immature crop', () => {
    const { inventory } = createSystems({ seeds: 2, wheat: 0 });
    const farm = createFarm(inventory);
    const plot = farm.getPlot('plot-1-1');

    farm.performAction(plot, 'PLOUGH');
    farm.performAction(plot, 'PLANT');

    const result = farm.performAction(plot, 'HARVEST');

    expect(result.ok).toBe(false);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(0);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);
  });

  it('exposes one display state for the HUD and inventory panel', () => {
    const { inventory, economy, shop } = createSystems({ coins: 100, seeds: 6 });

    expect(createInventoryView(inventory, economy)).toEqual({
      seeds: 6,
      wheat: 0,
      coins: 100,
    });

    shop.buy(WHEAT_SEED_ID, 2);
    inventory.add(WHEAT_PRODUCE_ID, 3);

    expect(createInventoryView(inventory, economy)).toEqual({
      seeds: 8,
      wheat: 3,
      coins: 80,
    });
  });

  it('completes the buy, plant, harvest and sell loop', () => {
    const { inventory, economy, shop } = createSystems({
      coins: 10,
      seeds: 0,
    });
    const farm = createFarm(inventory);

    const bought = shop.buy(WHEAT_SEED_ID, 1);
    expect(bought.ok).toBe(true);
    expect(economy.getBalance()).toBe(0);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);

    const plot = prepareReadyPlot(farm);
    const harvested = farm.performAction(plot, 'HARVEST');

    expect(harvested.ok).toBe(true);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(1);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);

    const sold = shop.sell(WHEAT_PRODUCE_ID, 1);

    expect(sold.ok).toBe(true);
    expect(economy.getBalance()).toBe(8);
    expect(inventory.getQuantity(WHEAT_PRODUCE_ID)).toBe(0);
    expect(inventory.getQuantity(WHEAT_SEED_ID)).toBe(1);
  });
});
