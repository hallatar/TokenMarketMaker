import { config } from '../config.js';
import { log } from '../logger.js';

/**
 * Live Price Feed — MEXC Public REST API
 *
 * Uses MEXC's completely free, unauthenticated endpoints:
 *   GET /api/v3/ticker/bookTicker   → best bid + ask
 *   GET /api/v3/depth               → order book depth
 *   GET /api/v3/trades              → recent trades
 *
 * No API key. No account. No login. Just an internet connection.
 *
 * Falls back to GBM simulation if network is unavailable.
 */

const BASE_URL = 'https://api.mexc.com';
const TIMEOUT_MS = 5000;

// Convert "BTC/USDT" → "BTCUSDT" (MEXC format)
function toMexcSymbol(pair) {
  return pair.replace('/', '');
}

async function fetchJSON(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${BASE_URL}${path}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export class LivePriceFeed {
  constructor() {
    this.symbol   = toMexcSymbol(config.symbol);
    this.history  = [];
    this.current  = null;
    this.mode     = 'live';        // 'live' | 'fallback'

    // GBM fallback parameters (used if network fails)
    this._gbmPrice = config.startPrice;
    const msPerYear = 365.25 * 24 * 3600 * 1000;
    this._dt = config.tickIntervalMs / msPerYear;

    this._running  = false;
    this._interval = null;
  }

  // ── Public API ──────────────────────────────────────────────────

  async start() {
    // Try live first
    try {
      const data = await this._fetchTicker();
      this._applyTicker(data);
      this.mode = 'live';
      log.success(`Live price feed connected → MEXC ${this.symbol} | $${this.current.mid.toFixed(2)}`);
    } catch (err) {
      this.mode = 'fallback';
      this._gbmPrice = config.startPrice;
      this._applyFallback();
      log.warn(`MEXC unreachable (${err.message}) — falling back to GBM simulation`);
    }

    this._running  = true;
    this._interval = setInterval(() => this._tick(), config.tickIntervalMs);
  }

  stop() {
    this._running = false;
    clearInterval(this._interval);
  }

  /** Returns { mid, bid, ask, last } */
  getTicker() {
    if (!this.current) throw new Error('Price feed not started');
    return { ...this.current };
  }

  /** Price history for volatility detection */
  getHistory(windowMs = 60_000) {
    const cutoff = Date.now() - windowMs;
    return this.history.filter((h) => h.ts >= cutoff);
  }

  get currentPrice() { return this.current?.mid ?? config.startPrice; }
  get isLive() { return this.mode === 'live'; }

  // ── Fetch methods ───────────────────────────────────────────────

  /**
   * Best bid/ask — the tightest quote on the exchange right now.
   * Used as the reference mid price.
   */
  async _fetchTicker() {
    return fetchJSON(`/api/v3/ticker/bookTicker?symbol=${this.symbol}`);
  }

  /**
   * Top N levels of the order book.
   * Useful for understanding market depth (optional, logged as info).
   */
  async fetchOrderBook(depth = 5) {
    return fetchJSON(`/api/v3/depth?symbol=${this.symbol}&limit=${depth}`);
  }

  /**
   * Last N trades on the exchange.
   * Shows real price discovery and volume direction.
   */
  async fetchRecentTrades(limit = 10) {
    return fetchJSON(`/api/v3/trades?symbol=${this.symbol}&limit=${limit}`);
  }

  // ── Tick loop ───────────────────────────────────────────────────

  async _tick() {
    if (!this._running) return;

    if (this.mode === 'live') {
      try {
        const data = await this._fetchTicker();
        this._applyTicker(data);
      } catch {
        // Single failure: use last known price, don't switch modes
        if (this.current) {
          this.history.push({ price: this.current.mid, ts: Date.now() });
        }
      }
    } else {
      this._applyFallback();
    }

    // Prune history (keep 5 minutes)
    const cutoff = Date.now() - 5 * 60_000;
    if (this.history.length > 2000) {
      this.history = this.history.filter((h) => h.ts >= cutoff);
    }
  }

  _applyTicker(data) {
    const bid = parseFloat(data.bidPrice);
    const ask = parseFloat(data.askPrice);
    const mid = (bid + ask) / 2;

    this.current = { mid, bid, ask, last: mid };
    this.history.push({ price: mid, ts: Date.now() });
  }

  // GBM fallback — same model as before
  _applyFallback() {
    const sigma = config.annualVol;
    const mu    = config.annualDrift;
    const Z     = this._randn();
    this._gbmPrice *= Math.exp((mu - 0.5 * sigma ** 2) * this._dt + sigma * Math.sqrt(this._dt) * Z);
    this._gbmPrice  = Math.max(1, this._gbmPrice);

    const half = this._gbmPrice * 0.0001;
    this.current = {
      mid:  this._gbmPrice,
      bid:  this._gbmPrice - half,
      ask:  this._gbmPrice + half,
      last: this._gbmPrice,
    };
    this.history.push({ price: this._gbmPrice, ts: Date.now() });
  }

  _randn() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
}
