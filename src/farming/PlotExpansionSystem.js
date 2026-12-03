import { getPlotLabel } from './FarmSystem.js';
import {
  PLOT_EXPANSION_CONFIG,
  getExpansionPrice,
} from './expansionConfig.js';

function validateConfig(config) {
  const fields = ['initialUnlockedPlots', 'initialPrice', 'priceStep', 'maxPrice'];

  for (const field of fields) {
    const value = config[field];

    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`Invalid plot expansion config "${field}": ${value}`);
    }
  }

  if (config.initialPrice <= 0 || config.priceStep < 0 || config.maxPrice <= 0) {
    throw new Error('Plot expansion prices must be positive whole numbers.');
  }
}

function failedQuote(plot, price, balance, message, reason) {
  return {
    ok: false,
    reason,
    plot,
    price,
    balance,
    affordable: false,
    message,
  };
}

/**
 * Coin-based plot unlocking. FarmSystem remains the only owner of plot state;
 * this system quotes prices, validates purchases and delegates the actual
 * unlock to `farm.unlockPlot`. Coins and plot state are updated as one
 * transaction: a failed unlock refunds the spent coins.
 */
export class PlotExpansionSystem {
  constructor({ farm, economy, config = PLOT_EXPANSION_CONFIG } = {}) {
    if (!farm || !economy) {
      throw new Error('PlotExpansionSystem requires a farm and an economy.');
    }

    validateConfig(config);

    this.farm = farm;
    this.economy = economy;
    this.config = config;
  }

  getUnlockedCount() {
    let count = 0;

    for (const plot of this.farm.getPlots()) {
      if (plot.unlocked) {
        count += 1;
      }
    }

    return count;
  }

  getExpansionIndex() {
    return Math.max(
      0,
      this.getUnlockedCount() - this.config.initialUnlockedPlots,
    );
  }

  getPrice() {
    return getExpansionPrice(this.getExpansionIndex(), this.config);
  }

  getLockedPlots() {
    return this.farm.getPlots().filter((plot) => !plot.unlocked);
  }

  /** Resolves a plot id or object to the farm's authoritative plot record. */
  resolvePlot(plot) {
    if (!plot) {
      return null;
    }

    const id = typeof plot === 'string' ? plot : plot.id;

    return id ? this.farm.getPlot(id) : null;
  }

  /** Returns the price, balance and affordability for a plot. */
  quote(plot) {
    const price = this.getPrice();
    const balance = this.economy.getBalance();
    const target = this.resolvePlot(plot);

    if (!target) {
      return failedQuote(
        null,
        price,
        balance,
        'Walk closer to a locked plot.',
        'missing',
      );
    }

    if (target.unlocked) {
      return failedQuote(
        target,
        0,
        balance,
        `Plot ${getPlotLabel(target)} is already unlocked.`,
        'unlocked',
      );
    }

    const affordable = this.economy.canAfford(price);

    return {
      ok: true,
      reason: null,
      plot: target,
      price,
      balance,
      affordable,
      message: affordable
        ? `Unlock plot ${getPlotLabel(target)} for ${price} coins.`
        : `Not enough coins. You need ${price - balance} more.`,
    };
  }

  /** Context action used by the shared prompt and action button. */
  getActionForPlot(plot) {
    const target = this.resolvePlot(plot);

    if (!target || target.unlocked) {
      return null;
    }

    const quote = this.quote(target);

    return {
      id: 'UNLOCK',
      label: 'UNLOCK',
      message: quote.affordable
        ? `Unlock for ${quote.price} coins · You have ${quote.balance}.`
        : `Unlock for ${quote.price} coins · Need ${quote.price - quote.balance} more.`,
      tone: quote.affordable ? 'ready' : 'warning',
      price: quote.price,
    };
  }

  unlock(plot) {
    const quote = this.quote(plot);

    if (!quote.ok) {
      return quote;
    }

    if (!quote.affordable) {
      return { ...quote, ok: false };
    }

    const spent = this.economy.spend(quote.price);

    if (!spent.ok) {
      return { ...quote, ok: false, message: spent.message };
    }

    const unlocked = this.farm.unlockPlot(quote.plot);

    if (!unlocked.ok) {
      this.economy.earn(quote.price);
      return { ...quote, ok: false, message: unlocked.message };
    }

    return {
      ok: true,
      reason: null,
      plot: quote.plot,
      price: quote.price,
      balance: this.economy.getBalance(),
      affordable: true,
      message: `Unlocked plot ${getPlotLabel(quote.plot)} for ${quote.price} coins.`,
    };
  }
}
