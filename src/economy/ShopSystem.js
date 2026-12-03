import { getItem, getItemLabel } from './items.js';
import { ECONOMY_CONFIG } from './prices.js';

function invalidQuote(mode, itemId, quantity, message) {
  return {
    ok: false,
    mode,
    itemId,
    item: getItem(itemId),
    quantity,
    unitPrice: 0,
    total: 0,
    affordable: false,
    available: false,
    balance: 0,
    owned: 0,
    message,
  };
}

function isValidQuantity(value) {
  return Number.isInteger(value) && value > 0;
}

/**
 * Deterministic trading rules on top of the inventory and economy systems.
 * Prices come from configuration; every transaction validates both sides
 * before mutating either balance or stock.
 */
export class ShopSystem {
  constructor({ inventory, economy, config = ECONOMY_CONFIG } = {}) {
    if (!inventory || !economy) {
      throw new Error('ShopSystem requires an inventory and an economy.');
    }

    this.inventory = inventory;
    this.economy = economy;
    this.config = config;

    this.validatePrices(config.buyPrices, 'buy');
    this.validatePrices(config.sellPrices, 'sell');
  }

  validatePrices(prices, kind) {
    for (const [itemId, price] of Object.entries(prices)) {
      if (!getItem(itemId)) {
        throw new Error(`Unknown ${kind} price item: ${itemId}`);
      }

      if (!Number.isInteger(price) || price <= 0) {
        throw new Error(`Invalid ${kind} price for ${itemId}: ${price}`);
      }
    }
  }

  getBuyPrice(itemId) {
    return this.config.buyPrices[itemId] ?? null;
  }

  getSellPrice(itemId) {
    return this.config.sellPrices[itemId] ?? null;
  }

  getMaxBuyQuantity(itemId) {
    const price = this.getBuyPrice(itemId);

    if (!price) {
      return 0;
    }

    return Math.floor(this.economy.getBalance() / price);
  }

  getBuyOptions() {
    return Object.entries(this.config.buyPrices).map(([itemId, unitPrice]) => ({
      item: getItem(itemId),
      unitPrice,
    }));
  }

  getSellOptions() {
    return Object.entries(this.config.sellPrices).map(([itemId, unitPrice]) => ({
      item: getItem(itemId),
      unitPrice,
      owned: this.inventory.getQuantity(itemId),
    }));
  }

  quoteBuy(itemId, quantity) {
    const item = getItem(itemId);
    const unitPrice = this.getBuyPrice(itemId);

    if (!item || !unitPrice) {
      return invalidQuote('buy', itemId, quantity, 'This item is not for sale.');
    }

    if (!isValidQuantity(quantity)) {
      return invalidQuote(
        'buy',
        itemId,
        quantity,
        'Choose a whole quantity above zero.',
      );
    }

    const total = unitPrice * quantity;
    const balance = this.economy.getBalance();
    const affordable = balance >= total;

    return {
      ok: true,
      mode: 'buy',
      itemId,
      item,
      quantity,
      unitPrice,
      total,
      affordable,
      available: true,
      balance,
      owned: this.inventory.getQuantity(itemId),
      message: affordable
        ? `Buy ${quantity} ${getItemLabel(item, quantity)} for ${total} coins.`
        : `Not enough coins. You need ${total - balance} more.`,
    };
  }

  quoteSell(itemId, quantity) {
    const item = getItem(itemId);
    const unitPrice = this.getSellPrice(itemId);

    if (!item || !unitPrice) {
      return invalidQuote(
        'sell',
        itemId,
        quantity,
        'This item cannot be sold here.',
      );
    }

    if (!isValidQuantity(quantity)) {
      return invalidQuote(
        'sell',
        itemId,
        quantity,
        'Choose a whole quantity above zero.',
      );
    }

    const owned = this.inventory.getQuantity(itemId);
    const available = owned >= quantity;
    const total = unitPrice * quantity;

    return {
      ok: true,
      mode: 'sell',
      itemId,
      item,
      quantity,
      unitPrice,
      total,
      affordable: true,
      available,
      balance: this.economy.getBalance(),
      owned,
      message: available
        ? `Sell ${quantity} ${getItemLabel(item, quantity)} for ${total} coins.`
        : `You only have ${owned} ${getItemLabel(item, owned)}.`,
    };
  }

  buy(itemId, quantity) {
    const quote = this.quoteBuy(itemId, quantity);

    if (!quote.ok) {
      return quote;
    }

    if (!quote.affordable) {
      return { ...quote, ok: false };
    }

    const spent = this.economy.spend(quote.total);

    if (!spent.ok) {
      return { ...quote, ok: false, message: spent.message };
    }

    const added = this.inventory.add(itemId, quantity);

    if (!added.ok) {
      this.economy.earn(quote.total);
      return {
        ...quote,
        ok: false,
        message: 'Purchase failed and your coins were refunded.',
      };
    }

    return {
      ...quote,
      ok: true,
      balance: this.economy.getBalance(),
      owned: this.inventory.getQuantity(itemId),
      message: `Bought ${quantity} ${getItemLabel(quote.item, quantity)} for ${quote.total} coins.`,
    };
  }

  sell(itemId, quantity) {
    const quote = this.quoteSell(itemId, quantity);

    if (!quote.ok) {
      return quote;
    }

    if (!quote.available) {
      return { ...quote, ok: false };
    }

    const removed = this.inventory.remove(itemId, quantity);

    if (!removed.ok) {
      return { ...quote, ok: false, message: removed.message };
    }

    const earned = this.economy.earn(quote.total);

    if (!earned.ok) {
      this.inventory.add(itemId, quantity);
      return {
        ...quote,
        ok: false,
        message: 'Sale failed and your wheat was returned.',
      };
    }

    return {
      ...quote,
      ok: true,
      balance: this.economy.getBalance(),
      owned: this.inventory.getQuantity(itemId),
      message: `Sold ${quantity} ${getItemLabel(quote.item, quantity)} for ${quote.total} coins.`,
    };
  }
}
