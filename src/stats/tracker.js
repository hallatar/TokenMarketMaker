import { config, BASE, QUOTE } from '../config.js';

/**
 * Stats Tracker
 *
 * Aggregates metrics from fills to show how the MM is performing.
 *
 * Key metric: Spread Capture
 *   When a buy fills at P_bid and a sell fills at P_ask,
 *   the MM captures (P_ask - P_bid) per unit — that's the spread income.
 *   We track this by pairing fills over time.
 */
export class Tracker {
  constructor() {
    this.fillCount    = 0;
    this.totalFees    = 0;
    this.spreadCapture = 0;
    this.lastBuyFill  = null;
    this.lastSellFill = null;
    this.snapshots    = [];  // For charting later
    this.startTime    = Date.now();
  }

  recordFills(fills) {
    for (const fill of fills) {
      this.fillCount++;
      this.totalFees += fill.fee;

      // Spread capture: each matched buy/sell pair earns the spread
      if (fill.side === 'buy') {
        this.lastBuyFill = fill;
      } else {
        this.lastSellFill = fill;
      }

      if (this.lastBuyFill && this.lastSellFill) {
        const pairAmt = Math.min(this.lastBuyFill.amount, this.lastSellFill.amount);
        const spread  = this.lastSellFill.price - this.lastBuyFill.price;
        if (spread > 0) {
          this.spreadCapture += spread * pairAmt;
        }
        this.lastBuyFill  = null;
        this.lastSellFill = null;
      }
    }
  }

  snapshot(inv, midPrice, quotes) {
    const uptimeMs  = Date.now() - this.startTime;
    const uptimeSec = uptimeMs / 1000;
    const fillRate  = this.fillCount / (uptimeSec / 60); // fills per minute

    const snap = {
      ts:           Date.now(),
      price:        midPrice,
      unrealizedPnl: inv.unrealizedPnl,
      fillCount:    this.fillCount,
      fillRate,
      spreadCapture: this.spreadCapture,
      totalFees:    this.totalFees,
      netPnl:       this.spreadCapture - this.totalFees,
      balanceBase:  inv.base,
      balanceQuote: inv.quote,
      totalUsdt:    inv.totalUsdt,
    };

    this.snapshots.push(snap);

    // Keep last 500 snapshots
    if (this.snapshots.length > 500) this.snapshots.shift();

    return snap;
  }

  summary(inv) {
    const uptimeSec = (Date.now() - this.startTime) / 1000;
    return {
      uptime:        `${Math.floor(uptimeSec / 60)}m ${Math.floor(uptimeSec % 60)}s`,
      fillCount:     this.fillCount,
      spreadCapture: this.spreadCapture,
      totalFees:     this.totalFees,
      netSpreadPnl:  this.spreadCapture - this.totalFees,
      unrealizedPnl: inv?.unrealizedPnl ?? 0,
      totalUsdt:     inv?.totalUsdt ?? 0,
    };
  }
}
