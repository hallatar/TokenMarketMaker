import { log } from '../logger.js';

export class OrderManager {
  constructor(exchange) {
    this.exchange = exchange;
  }

  async cancelAll() {
    const count = await this.exchange.cancelAllOrders();
    if (count > 0) log.info(`Cancelled ${count} open orders`);
  }

  async refreshQuotes(quotes) {
    await this.cancelAll();

    const orders = [...quotes.bids, ...quotes.asks];
    const placed = [];

    for (const q of orders) {
      try {
        const order = await this.exchange.createLimitOrder(q.side, q.price, q.amount);
        if (order) placed.push(order);
      } catch (err) {
        log.warn(`Order failed: ${q.side} ${q.amount} @ ${q.price} — ${err.message}`);
      }
    }

    return placed;
  }
}
