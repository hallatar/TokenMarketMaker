import chalk from 'chalk';

const ts = () => chalk.gray(new Date().toTimeString().slice(0, 8));

export const log = {
  info:    (...a) => console.log(`${ts()} ${chalk.cyan('INFO ')}`, ...a),
  success: (...a) => console.log(`${ts()} ${chalk.green('OK   ')}`, ...a),
  warn:    (...a) => console.log(`${ts()} ${chalk.yellow('WARN ')}`, ...a),
  error:   (...a) => console.log(`${ts()} ${chalk.red('ERR  ')}`, ...a),
  trade:   (...a) => console.log(`${ts()} ${chalk.magenta('FILL ')}`, ...a),
  quote:   (...a) => console.log(`${ts()} ${chalk.blue('QUOTE')}`, ...a),
  risk:    (...a) => console.log(`${ts()} ${chalk.redBright('RISK ')}`, ...a),
  price:   (...a) => console.log(`${ts()} ${chalk.gray('PRICE')}`, ...a),

  banner(text) {
    const line = '─'.repeat(58);
    console.log(chalk.cyan(`\n${line}\n  ${text}\n${line}\n`));
  },

  table(rows) {
    for (const [label, value] of rows) {
      console.log(`  ${chalk.gray(label.padEnd(28))} ${chalk.white(value)}`);
    }
    console.log();
  },

  statsLine(stats) {
    const pnl = stats.unrealizedPnl;
    const pnlStr = pnl >= 0 ? chalk.green(`+${pnl.toFixed(2)}`) : chalk.red(pnl.toFixed(2));
    console.log(
      `${ts()} ${chalk.yellowBright('STATS')}` +
      `  PnL: ${pnlStr} USDT` +
      `  Fills: ${chalk.white(stats.fillCount)}` +
      `  Spread capture: ${chalk.white(stats.spreadCapture.toFixed(4))} USDT` +
      `  Fees: ${chalk.gray(stats.totalFees.toFixed(4))} USDT`
    );
  },
};
