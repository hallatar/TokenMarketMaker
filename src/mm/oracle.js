import { config } from '../config.js';
import { log } from '../logger.js';

export class Oracle {
  constructor(exchange) {
    this.exchange   = exchange;
    this.mid        = null;
    this.bid        = null;
    this.ask        = null;
    this.isVolatile = false;
  }

  async update() {
    const { mid, bid, ask, last } = await this.exchange.fetchTicker();
    this.mid = mid;
    this.bid = bid;
    this.ask = ask;

    // Volatility check using price engine history
    this._checkVolatility();

    return { mid, bid, ask, last };
  }

  _checkVolatility() {
    const history = this.exchange.getPriceHistory(60_000);
    if (history.length < 2) return;

    const prices  = history.map((h) => h.price);
    const oldest  = prices[0];
    const maxMove = Math.max(...prices.map((p) => Math.abs((p - oldest) / oldest) * 100));

    const prev = this.isVolatile;
    this.isVolatile = maxMove >= config.volatilityPct;

    if (this.isVolatile && !prev) {
      log.risk(`⚠️  Volatility: ${maxMove.toFixed(2)}% in 60s → pausing quotes`);
    } else if (!this.isVolatile && prev) {
      log.info('Volatility settled → resuming');
    }
  }
}
