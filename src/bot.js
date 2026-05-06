import chalk from 'chalk';
import { config, BASE, QUOTE } from './config.js';
import { log } from './logger.js';
import { SimulatedExchange } from './simulator/exchange.js';
import { Oracle }            from './mm/oracle.js';
import { QuotingEngine }     from './mm/quoting.js';
import { Inventory }         from './mm/inventory.js';
import { OrderManager }      from './mm/orderManager.js';
import { RiskManager }       from './mm/riskManager.js';
import { Tracker }           from './stats/tracker.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MarketMakerBot {
  constructor() {
    this.exchange     = new SimulatedExchange();
    this.oracle       = new Oracle(this.exchange);
    this.quoting      = new QuotingEngine();
    this.inventory    = new Inventory();
    this.orders       = new OrderManager(this.exchange);
    this.risk         = new RiskManager();
    this.tracker      = new Tracker();
    this.running      = false;
    this.loopCount    = 0;
  }

  async start() {
    log.banner(`🤖 MM Simulator | ${config.symbol} | 100% offline — no keys needed`);

    log.table([
      ['Mode',              '🌐 Live MEXC prices + simulated orders'],
      ['Symbol',            config.symbol],
      ['Starting price',    `$${config.startPrice.toLocaleString()}`],
      ['Starting balance',  `${config.balanceQuote} ${QUOTE} + ${config.balanceBase} ${BASE}`],
      ['Spread',            `${config.spreadPct}%`],
      ['Layers',            `${config.orderLayers} per side`],
      ['Layer step',        `${config.layerStepPct}%`],
      ['Order size',        `${config.orderSizeQuote} ${QUOTE}/layer`],
      ['Max inventory',     `${config.maxInventoryBase} ${BASE}`],
      ['Volatility halt',   `${config.volatilityPct}% / 60s`],
      ['Max loss',          `${config.maxLossUsdt} ${QUOTE}`],
      ['Price model',       `GBM (μ=${config.annualDrift}, σ=${config.annualVol})`],
      ['Loop interval',     `${config.loopIntervalMs}ms`],
    ]);

    // Start price feed (live MEXC or GBM fallback — auto-detected)
    await this.exchange.start();

    // Wait one tick for price to initialise
    await sleep(config.tickIntervalMs + 50);

    // Bootstrap
    const { mid } = await this.oracle.update();
    const bal = await this.exchange.fetchBalance();
    const inv = this.inventory.snapshot(bal.base, bal.quote, mid);
    this.risk.init(inv.totalUsdt);

    this.running = true;
    process.on('SIGINT',  () => this.stop());
    process.on('SIGTERM', () => this.stop());

    log.success(`Bot running — press Ctrl+C to stop\n`);
    await this._loop();
  }

  async _loop() {
    while (this.running) {
      const t0 = Date.now();
      try {
        await this._tick();
      } catch (err) {
        log.error(`Tick error: ${err.message}`);
      }
      const elapsed = Date.now() - t0;
      await sleep(Math.max(0, config.loopIntervalMs - elapsed));
    }
  }

  async _tick() {
    this.loopCount++;

    // 1. Price + balance
    const { mid }  = await this.oracle.update();
    const bal      = await this.exchange.fetchBalance();
    const inv      = this.inventory.snapshot(bal.base, bal.quote, mid);

    // 2. Collect fresh fills from matching engine
    const allFills = this.exchange.getAllFills();
    const newFills = allFills.slice(this.tracker.fillCount);
    this.tracker.recordFills(newFills);

    // 3. Stats snapshot
    const snap = this.tracker.snapshot(inv, mid, null);

    // 4. Risk check
    const risk = this.risk.check({ totalUsdt: inv.totalUsdt, isVolatile: this.oracle.isVolatile });

    if (!risk.ok) {
      log.warn(`Skipping quotes — ${risk.reason}`);
      await this.orders.cancelAll();

      if (this.risk.halted) {
        this._printFinalReport(inv, snap);
        this.running = false;
        return;
      }
      return;
    }

    // 5. Generate + place quotes
    const quotes = this.quoting.generate(mid, bal.base);
    await this.orders.refreshQuotes(quotes);

    // 6. Log this tick
    this._logTick(mid, bal, inv, quotes, snap);
  }

  _logTick(mid, bal, inv, quotes, snap) {
    const spread = ((quotes.asks[0].price - quotes.bids[0].price) / mid * 100).toFixed(4);
    const skewPct = (quotes.skew * 100).toFixed(3);
    const invRat  = (quotes.inventoryRatio * 100).toFixed(0);

    log.quote(
      `$${mid.toFixed(2).padStart(10)}  ` +
      `bid ${chalk.green(quotes.bids[0].price.toFixed(2))}  ` +
      `ask ${chalk.red(quotes.asks[0].price.toFixed(2))}  ` +
      `spread ${spread}%  ` +
      `skew ${skewPct}%  ` +
      `inv ${invRat}%`
    );

    log.statsLine(snap);
  }

  async stop() {
    this.running = false;
    log.warn('\nShutting down...');

    await this.orders.cancelAll();
    this.exchange.stop();

    const { mid } = this.exchange.price.getTicker();
    const bal     = this.exchange.book.getBalance();
    const inv     = this.inventory.snapshot(bal.base, bal.quote, mid);
    const snap    = this.tracker.summary(inv);

    this._printFinalReport(inv, snap);
    process.exit(0);
  }

  _printFinalReport(inv, snap) {
    log.banner('📊 Simulation Report');
    log.table([
      ['Uptime',             snap.uptime ?? '—'],
      ['Total fills',        snap.fillCount],
      ['Spread capture',     `+${(snap.spreadCapture ?? 0).toFixed(4)} ${QUOTE}`],
      ['Fees paid',          `-${(snap.totalFees ?? 0).toFixed(4)} ${QUOTE}`],
      ['Net spread PnL',     `${(snap.netSpreadPnl ?? 0).toFixed(4)} ${QUOTE}`],
      ['Price PnL (unreal)', `${(inv.unrealizedPnl).toFixed(4)} ${QUOTE}`],
      ['Final balance',      `${inv.quote.toFixed(2)} ${QUOTE} + ${inv.base.toFixed(6)} ${BASE}`],
      ['Portfolio value',    `${inv.totalUsdt.toFixed(2)} ${QUOTE}`],
    ]);
  }
}
