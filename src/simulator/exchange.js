import { LivePriceFeed }  from './livePriceFeed.js';
import { MatchingEngine } from './matchingEngine.js';
import { config }         from '../config.js';
import { log } from '../logger.js';

/**
 * Simulated Exchange
 *
 * Exposes the same interface the rest of the system would use against a real exchange.
 * The MM bot never knows it's talking to a simulation.
 *
 * Internally runs:
 *   - LivePriceFeed  → real MEXC prices OR GBM fallback (no API key needed)
 *   - MatchingEngine → hosts the order book, processes simulated fills
 */
export class SimulatedExchange {
  constructor() {
    this.price   = new LivePriceFeed();
    this.book    = new MatchingEngine();
    this._hookRunning = false;
  }

  /** Start the price feed. Call this before the bot loop. */
  async start() {
    await this.price.start();

    // Wire price ticks → order matching
    this._hookRunning = true;
    this._matchInterval = setInterval(() => {
      const { mid } = this.price.getTicker();
      this.book.matchOrders(mid);
    }, config.tickIntervalMs);

    const modeStr = this.price.isLive ? '🌐 Live MEXC prices' : '📊 GBM simulation';
    log.success(`Simulated exchange online | Price: ${modeStr} | Orders: simulated`);
  }

  stop() {
    this.price.stop();
    clearInterval(this._matchInterval);
    this._hookRunning = false;
  }

  // ── Exchange-like API (mirrors ccxt interface) ───────────────────

  async fetchTicker() {
    return this.price.getTicker();
  }

  async createLimitOrder(side, price, amount) {
    const order = this.book.placeOrder(side, price, amount);
    if (!order) throw new Error('Order rejected — insufficient funds');
    return order;
  }

  async cancelOrder(id) {
    return this.book.cancelOrder(id);
  }

  async cancelAllOrders() {
    return this.book.cancelAll();
  }

  async fetchOpenOrders() {
    return this.book.getOpenOrders();
  }

  async fetchBalance() {
    return this.book.getBalance();
  }

  // ── Extra sim-only methods ────────────────────────────────────────

  getPriceHistory(windowMs) {
    return this.price.getHistory(windowMs);
  }

  getAllFills() {
    return this.book.getFills();
  }

  getCurrentPrice() {
    return this.price.currentPrice;
  }
}
