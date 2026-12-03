import { ITEM_DEFINITIONS, getItem, getItemLabel } from './items.js';

function isValidTransactionQuantity(value) {
  return Number.isInteger(value) && value > 0;
}

function isValidInitialQuantity(value) {
  return Number.isInteger(value) && value >= 0;
}

function failure(itemId, quantity, message, total = 0) {
  return {
    ok: false,
    itemId,
    quantity,
    total,
    message,
  };
}

/** Aggregates duplicate entries and validates item ids and quantities. */
function normaliseEntries(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { error: 'No inventory entries were provided.' };
  }

  const totals = new Map();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const item = getItem(entry?.itemId);

    if (!item) {
      return { error: `Unknown item "${entry?.itemId}".` };
    }

    if (!isValidTransactionQuantity(entry.quantity)) {
      return { error: 'Quantity must be a whole number above zero.' };
    }

    totals.set(item.id, (totals.get(item.id) ?? 0) + entry.quantity);
  }

  return {
    entries: [...totals.entries()].map(([itemId, quantity]) => ({
      itemId,
      item: getItem(itemId),
      quantity,
    })),
  };
}

/**
 * Authoritative item quantities. Every mutation is validated, quantities can
 * never go negative, and multi-entry operations are atomic.
 */
export class InventorySystem {
  constructor({ initial = {} } = {}) {
    this.quantities = new Map();
    this.reset(initial);
  }

  /** Replaces every quantity after validating the whole initial payload. */
  reset(initial = {}) {
    const entries = [];

    for (const [itemId, quantity] of Object.entries(initial ?? {})) {
      const item = getItem(itemId);

      if (!item) {
        throw new Error(`Unknown inventory item: ${itemId}`);
      }

      if (!isValidInitialQuantity(quantity)) {
        throw new Error(
          `Invalid starting quantity for ${itemId}: ${quantity}`,
        );
      }

      entries.push([itemId, quantity]);
    }

    this.quantities.clear();

    for (const [itemId, quantity] of entries) {
      this.quantities.set(itemId, quantity);
    }
  }

  getQuantity(itemId) {
    return this.quantities.get(itemId) ?? 0;
  }

  /** Plain item-id → quantity map for compact save data. */
  getQuantities() {
    const quantities = {};

    for (const itemId of Object.keys(ITEM_DEFINITIONS)) {
      quantities[itemId] = this.getQuantity(itemId);
    }

    return quantities;
  }

  has(itemId, quantity) {
    return (
      Boolean(getItem(itemId)) &&
      isValidTransactionQuantity(quantity) &&
      this.getQuantity(itemId) >= quantity
    );
  }

  getSnapshot() {
    return Object.values(ITEM_DEFINITIONS).map((item) => ({
      item,
      quantity: this.getQuantity(item.id),
    }));
  }

  add(itemId, quantity) {
    const item = getItem(itemId);

    if (!item) {
      return failure(itemId, quantity, `Unknown item "${itemId}".`);
    }

    if (!isValidTransactionQuantity(quantity)) {
      return failure(
        itemId,
        quantity,
        'Quantity must be a whole number above zero.',
      );
    }

    const total = this.getQuantity(itemId) + quantity;
    this.quantities.set(itemId, total);

    return {
      ok: true,
      itemId,
      item,
      quantity,
      total,
      message: `Added ${quantity} ${getItemLabel(item, quantity)} (${total} total).`,
    };
  }

  remove(itemId, quantity) {
    const item = getItem(itemId);

    if (!item) {
      return failure(itemId, quantity, `Unknown item "${itemId}".`);
    }

    if (!isValidTransactionQuantity(quantity)) {
      return failure(
        itemId,
        quantity,
        'Quantity must be a whole number above zero.',
      );
    }

    const current = this.getQuantity(itemId);

    if (current < quantity) {
      return failure(
        itemId,
        quantity,
        `Not enough ${getItemLabel(item, current)} (have ${current}, need ${quantity}).`,
        current,
      );
    }

    const total = current - quantity;
    this.quantities.set(itemId, total);

    return {
      ok: true,
      itemId,
      item,
      quantity,
      total,
      message: `Removed ${quantity} ${getItemLabel(item, quantity)} (${total} left).`,
    };
  }

  /** Adds several item stacks only if every entry is valid. */
  addMany(entries) {
    const normalised = normaliseEntries(entries);

    if (normalised.error) {
      return { ok: false, entries: [], message: normalised.error };
    }

    for (const entry of normalised.entries) {
      this.quantities.set(
        entry.itemId,
        this.getQuantity(entry.itemId) + entry.quantity,
      );
    }

    return {
      ok: true,
      entries: normalised.entries,
      message: 'Inventory updated.',
    };
  }

  /** Removes several item stacks only if every stack has enough stock. */
  removeMany(entries) {
    const normalised = normaliseEntries(entries);

    if (normalised.error) {
      return { ok: false, entries: [], message: normalised.error };
    }

    for (const entry of normalised.entries) {
      if (this.getQuantity(entry.itemId) < entry.quantity) {
        return {
          ok: false,
          entries: [],
          message: `Not enough ${getItemLabel(entry.item, entry.quantity)} (have ${this.getQuantity(entry.itemId)}, need ${entry.quantity}).`,
        };
      }
    }

    for (const entry of normalised.entries) {
      this.quantities.set(
        entry.itemId,
        this.getQuantity(entry.itemId) - entry.quantity,
      );
    }

    return {
      ok: true,
      entries: normalised.entries,
      message: 'Inventory updated.',
    };
  }
}
