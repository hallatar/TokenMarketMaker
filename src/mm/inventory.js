import { config } from '../config.js';

export class Inventory {
  constructor() {
    this.startBase  = config.balanceBase;
    this.startQuote = config.balanceQuote;
  }

  snapshot(base, quote, midPrice) {
    const baseValueUsdt  = base * midPrice;
    const totalUsdt      = quote + baseValueUsdt;
    const startUsdt      = this.startQuote + this.startBase * midPrice;
    const unrealizedPnl  = totalUsdt - startUsdt;
    const inventoryRatio = base / config.maxInventoryBase;

    return {
      base, quote,
      baseValueUsdt,
      totalUsdt,
      unrealizedPnl,
      inventoryRatio,
      startUsdt,
    };
  }
}
