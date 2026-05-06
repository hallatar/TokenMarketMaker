import { config } from '../config.js';

export class QuotingEngine {
  constructor() {
    this.halfSpread = config.spreadPct / 2 / 100;
    this.step       = config.layerStepPct / 100;
    this.layers     = config.orderLayers;
  }

  /**
   * Generate bid/ask quote layers around the mid price.
   *
   * @param {number} mid         - Current mid price
   * @param {number} inventory   - Current base asset holdings (e.g. BTC)
   * @returns {{ bids, asks, skew, inventoryRatio }}
   */
  generate(mid, inventory) {
    // Inventory ratio: +1 = max long, -1 = max short
    const inventoryRatio = Math.max(-1, Math.min(1,
      inventory / config.maxInventoryBase
    ));
    // Skew: if long → push both levels down to encourage selling
    const skew = inventoryRatio * config.skewFactor * this.halfSpread;

    const bids = [], asks = [];

    for (let i = 0; i < this.layers; i++) {
      const extra = i * this.step;

      // Skew shifts both sides: positive inventory = quotes shift down
      const bidPrice = round2(mid * (1 - this.halfSpread - extra + skew));
      const askPrice = round2(mid * (1 + this.halfSpread + extra + skew));

      // Outer layers are slightly larger (attract more volume at worse prices)
      const sizeQuote = config.orderSizeQuote * (1 + i * 0.25);
      const bidAmt = round6(sizeQuote / bidPrice);
      const askAmt = round6(sizeQuote / askPrice);

      bids.push({ side: 'buy',  price: bidPrice, amount: bidAmt, layer: i + 1 });
      asks.push({ side: 'sell', price: askPrice, amount: askAmt, layer: i + 1 });
    }

    return { bids, asks, skew, inventoryRatio };
  }
}

const round2 = (v) => Math.round(v * 100) / 100;
const round6 = (v) => Math.round(v * 1e6) / 1e6;
