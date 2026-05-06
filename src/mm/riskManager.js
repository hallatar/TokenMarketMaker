import { config } from '../config.js';
import { log } from '../logger.js';

export class RiskManager {
  constructor() {
    this.baseline = null;
    this.halted   = false;
    this.reason   = null;
  }

  init(totalUsdt) {
    this.baseline = totalUsdt;
    log.info(`Risk baseline: ${totalUsdt.toFixed(2)} USDT`);
  }

  check({ totalUsdt, isVolatile }) {
    if (this.halted) return { ok: false, reason: this.reason };

    // Max loss check
    if (this.baseline !== null) {
      const loss = this.baseline - totalUsdt;
      if (loss >= config.maxLossUsdt) {
        this.reason = `Max loss reached: ${loss.toFixed(2)} USDT`;
        this.halted = true;
        log.risk(`🛑 HALT — ${this.reason}`);
        return { ok: false, reason: this.reason };
      }
    }

    // Volatility pause
    if (isVolatile) return { ok: false, reason: 'Volatility pause' };

    return { ok: true };
  }
}
