import { MarketMakerBot } from './src/bot.js';
import { log } from './src/logger.js';

const bot = new MarketMakerBot();

bot.start().catch((err) => {
  log.error('Fatal:', err.message);
  process.exit(1);
});
