function isValidAmount(value) {
  return Number.isInteger(value) && value > 0;
}

/** Authoritative coin balance. Coins are whole numbers and can never go negative. */
export class EconomySystem {
  constructor({ startingCoins = 100 } = {}) {
    this.coins = 0;
    this.reset(startingCoins);
  }

  /** Restores the configured starting balance. */
  reset(startingCoins = 100) {
    if (!Number.isInteger(startingCoins) || startingCoins < 0) {
      throw new Error(`Invalid starting coin balance: ${startingCoins}`);
    }

    this.coins = startingCoins;
  }

  getBalance() {
    return this.coins;
  }

  canAfford(amount) {
    return isValidAmount(amount) && this.coins >= amount;
  }

  spend(amount) {
    if (!isValidAmount(amount)) {
      return {
        ok: false,
        amount,
        balance: this.coins,
        message: 'Coin amount must be a whole number above zero.',
      };
    }

    if (amount > this.coins) {
      return {
        ok: false,
        amount,
        balance: this.coins,
        message: `Not enough coins. You need ${amount - this.coins} more.`,
      };
    }

    this.coins -= amount;

    return {
      ok: true,
      amount,
      balance: this.coins,
      message: `Spent ${amount} coins.`,
    };
  }

  earn(amount) {
    if (!isValidAmount(amount)) {
      return {
        ok: false,
        amount,
        balance: this.coins,
        message: 'Coin amount must be a whole number above zero.',
      };
    }

    this.coins += amount;

    return {
      ok: true,
      amount,
      balance: this.coins,
      message: `Earned ${amount} coins.`,
    };
  }
}
