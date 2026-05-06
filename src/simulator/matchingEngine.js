import { config } from '../config.js';
import { log } from '../logger.js';

/**
 * Matching Engine
 *
 * Simulates an exchange-side order book.
 * The market maker places limit orders here.
 * Each tick, we check if any orders got crossed by the market price.
 *
 * Fill model:
 *  - Buy order fills when market price DROPS to/below the order price
 *  - Sell order fills when market price RISES to/above the order price
 *  - Partial fills are supported (a large order may fill over multiple ticks)
 *  - Maker fee applied on each fill
 */
export class MatchingEngine {
  constructor() {
    this.orders    = new Map();  // id → Order
    this.fills     = [];         // Fill history
    this.idSeq     = 1;

    // Balances — the engine is the source of truth for funds
    this.balanceQuote = config.balanceQuote;
    this.balanceBase  = config.balanceBase;

    this.makerFeeRate = config.makerFeePct / 100;

    const [base, quote] = config.symbol.split('/');
    this.base  = base;
    this.quote = quote;
  }

  // ── Order Placement ──────────────────────────────────────────────

  /** Place a resting limit order. Returns order or null if insufficient funds. */
  placeOrder(side, price, amount) {
    if (!this._checkFunds(side, price, amount)) return null;

    const id = `ORD-${String(this.idSeq++).padStart(4, '0')}`;
    this._reserveFunds(side, price, amount);

    const order = {
      id, side, price, amount,
      filled: 0, remaining: amount,
      status: 'open',
      ts: Date.now(),
    };

    this.orders.set(id, order);
    return { ...order };
  }

  /** Cancel an open order. Releases reserved funds. */
  cancelOrder(id) {
    const order = this.orders.get(id);
    if (!order || order.status !== 'open') return false;
    this._releaseFunds(order.side, order.price, order.remaining);
    order.status = 'canceled';
    this.orders.delete(id);
    return true;
  }

  /** Cancel all open orders. */
  cancelAll() {
    let count = 0;
    for (const id of [...this.orders.keys()]) {
      if (this.cancelOrder(id)) count++;
    }
    return count;
  }

  // ── Fill Simulation ──────────────────────────────────────────────

  /**
   * Match open orders against the current market price.
   * Called every price tick by the simulator.
   *
   * Returns array of fills that happened this tick.
   */
  matchOrders(marketPrice) {
    const newFills = [];

    for (const [id, order] of this.orders) {
      if (order.status !== 'open') continue;

      const shouldFill =
        (order.side === 'buy'  && marketPrice <= order.price) ||
        (order.side === 'sell' && marketPrice >= order.price);

      if (!shouldFill) continue;

      // Simulate partial fills: randomly fill 50-100% of remaining
      // (mimics real books where multiple taker orders consume you)
      const fillFraction = 0.5 + Math.random() * 0.5;
      const fillAmount   = Math.min(order.remaining, order.remaining * fillFraction);
      const fillPrice    = order.price;  // maker fills at their own price
      const fee          = fillAmount * fillPrice * this.makerFeeRate;

      // Update funds
      if (order.side === 'buy') {
        // Reserved quote was already deducted; receive base
        this.balanceBase += fillAmount;
        this.balanceQuote -= fee; // fee comes from quote
      } else {
        // Reserved base was already deducted; receive quote minus fee
        this.balanceQuote += fillAmount * fillPrice * (1 - this.makerFeeRate);
      }

      order.filled    += fillAmount;
      order.remaining -= fillAmount;

      const fill = {
        orderId: id,
        side:    order.side,
        price:   fillPrice,
        amount:  fillAmount,
        fee,
        ts: Date.now(),
      };

      this.fills.push(fill);
      newFills.push(fill);

      log.trade(
        `${order.side === 'buy' ? '🟢 BUY ' : '🔴 SELL'} ` +
        `${fillAmount.toFixed(6)} ${this.base} @ ${fillPrice.toFixed(2)} USDT` +
        `  fee: ${fee.toFixed(4)} USDT` +
        `  [${id}]`
      );

      // Close order if fully filled
      if (order.remaining < order.amount * 0.001) {
        order.status = 'closed';
        order.remaining = 0;
        this.orders.delete(id);
      }
    }

    return newFills;
  }

  // ── Queries ───────────────────────────────────────────────────────

  getOpenOrders() {
    return [...this.orders.values()].filter((o) => o.status === 'open');
  }

  getBalance() {
    return { base: this.balanceBase, quote: this.balanceQuote };
  }

  getFills() { return this.fills; }

  // ── Fund Management ───────────────────────────────────────────────

  _checkFunds(side, price, amount) {
    if (side === 'buy') {
      const cost = price * amount;
      if (cost > this.balanceQuote) {
        log.warn(`Insufficient ${this.quote}: need ${cost.toFixed(2)}, have ${this.balanceQuote.toFixed(2)}`);
        return false;
      }
    } else {
      if (amount > this.balanceBase) {
        log.warn(`Insufficient ${this.base}: need ${amount.toFixed(6)}, have ${this.balanceBase.toFixed(6)}`);
        return false;
      }
    }
    return true;
  }

  _reserveFunds(side, price, amount) {
    if (side === 'buy')  this.balanceQuote -= price * amount;
    else                 this.balanceBase  -= amount;
  }

  _releaseFunds(side, price, remaining) {
    if (side === 'buy')  this.balanceQuote += price * remaining;
    else                 this.balanceBase  += remaining;
  }
}
