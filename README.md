# 🤖 Market Maker Simulator

Fully self-contained market maker simulator.
**No API keys. No account. No real money.**

Real prices pulled from MEXC's free public API.
Orders, fills, balances, PnL — all simulated locally.

---

## How it works

```
MEXC Public API (free, no login)
        │
        │  GET /api/v3/ticker/bookTicker  ← real bid/ask every 500ms
        ▼
  LivePriceFeed
        │
        ▼
  MatchingEngine  ← your limit orders live here
        │
        ▼
  MarketMakerBot  ← quotes, skews, risk checks
        │
        ▼
  Terminal output  ← PnL, fills, spread capture
```

If MEXC is unreachable (no internet / VPN issue), the bot
automatically falls back to a GBM price simulation.

---

## Requirements

- Node.js v18 or higher
- npm
- Internet connection (only for live prices — optional)

Check your Node version:
```bash
node --version   # must be v18+
```

---

## Step-by-step setup

### 1. Download and enter the folder
```bash
cd mm-sim
```

### 2. Install dependencies (only chalk + dotenv — very fast)
```bash
npm install
```

### 3. (Optional) Edit settings
```bash
# Open .env in any text editor
nano .env          # Linux/Mac
notepad .env       # Windows
```

Key settings you might want to change:

| Setting | Default | What it does |
|---|---|---|
| `SYMBOL` | `BTC/USDT` | Trading pair (any MEXC spot pair) |
| `SPREAD_PCT` | `0.3` | Your spread (lower = more fills, less profit per fill) |
| `BALANCE_QUOTE` | `5000` | Starting virtual USDT |
| `BALANCE_BASE` | `0.05` | Starting virtual BTC |
| `ORDER_LAYERS` | `3` | How many price levels to quote |
| `MAX_LOSS_USDT` | `200` | Bot stops if portfolio drops this much |

### 4. Run the bot

**Normal speed** (2 second loop, good for observation):
```bash
node index.js
```

**Fast mode** (0.5 second loop, see fills sooner):
```bash
node index.js --fast
```

**Stop the bot:**
```
Ctrl + C
```
A final performance report prints automatically on exit.

---

## What you'll see

```
08:14:22 OK    Live price feed connected → MEXC BTCUSDT | $67,482.50
08:14:22 OK    Simulated exchange online | Price: 🌐 Live MEXC prices | Orders: simulated
08:14:22 INFO  Risk baseline: 8,880.23 USDT

08:14:24 QUOTE  $67,482.50  bid 67,381.33  ask 67,583.67  spread 0.3000%  skew 0.010%  inv 100%
08:14:24 STATS  PnL: +0.00 USDT  Fills: 0  Spread capture: 0.0000 USDT  Fees: 0.0000 USDT

08:14:33 FILL  🟢 BUY  0.000370 BTC @ 67,381.33 USDT  fee: 0.0025 USDT  [ORD-0001]
08:14:41 FILL  🔴 SELL 0.000370 BTC @ 67,583.67 USDT  fee: 0.0025 USDT  [ORD-0007]

08:14:41 STATS  PnL: +0.05 USDT  Fills: 2  Spread capture: 0.0748 USDT  Fees: 0.0050 USDT
```

### What each line means

**QUOTE line:**
- `$67,482.50` — current real market price from MEXC
- `bid / ask` — where your bot is quoting to buy/sell
- `spread` — distance between your bid and ask (your profit zone)
- `skew` — how much quotes are shifted to rebalance inventory
- `inv` — inventory as % of max (100% = you hold max BTC allowed)

**FILL line:**
- `BUY` — someone sold to your bid (you bought BTC cheaply)
- `SELL` — someone bought from your ask (you sold BTC expensively)
- When both sides fill → you earned the spread

**STATS line:**
- `PnL` — total portfolio change vs starting value
- `Spread capture` — gross income from the bid-ask spread
- `Fees` — simulated maker fees paid

---

## Final report (on Ctrl+C)

```
──────────────────────────────────────────────────────────
  📊 Simulation Report
──────────────────────────────────────────────────────────

  Uptime                       4m 32s
  Total fills                  18
  Spread capture               +0.8821 USDT
  Fees paid                    -0.0720 USDT
  Net spread PnL               +0.8101 USDT
  Price PnL (unrealized)       -2.3400 USDT   ← inventory moved against you
  Final balance                4,987.22 USDT + 0.0521 BTC
  Portfolio value              8,394.81 USDT
```

**Spread capture** is the real MM income — what you earned from the spread.
**Price PnL** is inventory risk — price moved and your holdings changed value.
A good MM keeps spread capture > |price PnL| over time.

---

## Changing the trading pair

Edit `SYMBOL` in `.env` to any MEXC spot pair:

```
SYMBOL=ETH/USDT
SYMBOL=SOL/USDT
SYMBOL=BNB/USDT
SYMBOL=XRP/USDT
SYMBOL=DOGE/USDT
```

The bot connects to the correct MEXC endpoint automatically.

---

## Tuning tips

| Goal | Change |
|---|---|
| More fills | Lower `SPREAD_PCT` (e.g. 0.1) |
| More profit per fill | Raise `SPREAD_PCT` (e.g. 0.5) |
| Safer inventory | Lower `MAX_INVENTORY_BASE` |
| Faster rebalancing | Raise `SKEW_FACTOR` (max 1.0) |
| More quote levels | Raise `ORDER_LAYERS` to 5 |

---

## Folder structure

```
mm-sim/
├── index.js                 ← Entry point — just run this
├── .env                     ← All your settings
├── package.json
└── src/
    ├── config.js            ← Loads .env
    ├── logger.js            ← Terminal output
    ├── bot.js               ← Main loop
    │
    ├── simulator/
    │   ├── livePriceFeed.js ← MEXC public API + GBM fallback
    │   ├── matchingEngine.js← Simulated order book + fills
    │   └── exchange.js      ← Unified exchange interface
    │
    ├── mm/
    │   ├── oracle.js        ← Price + volatility detection
    │   ├── quoting.js       ← Bid/ask layer generation + skew
    │   ├── inventory.js     ← Balance snapshots + PnL
    │   ├── orderManager.js  ← Cancel + replace quotes each loop
    │   └── riskManager.js   ← Max loss + volatility halt
    │
    └── stats/
        └── tracker.js       ← Fill tracking + spread capture
```

---

## Moving to live trading later

When you're satisfied with simulation results:

1. Get MEXC API keys (spot trading only — never enable withdrawals)
2. Replace the `SimulatedExchange` with the real `ccxt` MEXC adapter
3. The rest of the code (`mm/`, `stats/`) stays exactly the same

The architecture was designed for this swap — nothing in the MM logic touches the exchange directly.
