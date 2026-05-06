import 'dotenv/config';

const n = (key, def) => parseFloat(process.env[key] ?? def);
const s = (key, def) => process.env[key] ?? def;

export const config = {
  symbol:          s('SYMBOL', 'BTC/USDT'),
  tickIntervalMs:  n('TICK_INTERVAL_MS', 500),

  // GBM fallback (used when MEXC is unreachable)
  startPrice:      n('START_PRICE', 65000),
  annualDrift:     n('ANNUAL_DRIFT', 0.10),
  annualVol:       n('ANNUAL_VOLATILITY', 0.80),

  // MM quoting
  spreadPct:       n('SPREAD_PCT', 0.3),
  orderLayers:     parseInt(s('ORDER_LAYERS', '3')),
  layerStepPct:    n('LAYER_STEP_PCT', 0.12),
  orderSizeQuote:  n('ORDER_SIZE_QUOTE', 25),

  // Inventory
  maxInventoryBase: n('MAX_INVENTORY_BASE', 0.05),
  skewFactor:       n('SKEW_FACTOR', 0.6),

  // Risk
  maxLossUsdt:      n('MAX_LOSS_USDT', 200),
  volatilityPct:    n('VOLATILITY_PAUSE_PCT', 3.0),

  // Balances
  balanceQuote:     n('BALANCE_QUOTE', 5000),
  balanceBase:      n('BALANCE_BASE', 0.05),

  // Timing
  loopIntervalMs:   n('LOOP_INTERVAL_MS', 2000),

  // Fees
  takerFeePct:      n('TAKER_FEE_PCT', 0.05),
  makerFeePct:      n('MAKER_FEE_PCT', 0.02),
};

// --fast flag: speed up loop for quick testing
if (process.argv.includes('--fast')) {
  config.loopIntervalMs = 500;
  config.tickIntervalMs = 100;
}

export const [BASE, QUOTE] = config.symbol.split('/');
