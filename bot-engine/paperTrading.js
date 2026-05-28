/**
 * paperTrading.js
 *
 * Simulates the full trading loop using real Polymarket market data
 * but executes NO real orders. Safe to run with a real private key.
 *
 * Standalone:  node paperTrading.js [--verbose] [--duration 60]
 * Programmatic: required by src/routes/api.js and controlled via the dashboard
 */

'use strict';

require('./src/config/env');

const polymarketApi     = require('./src/core/polymarketApi');
const convergence       = require('./src/strategies/convergence');
const momentum          = require('./src/strategies/momentum');
const meanReversion     = require('./src/strategies/meanReversion');
const { getNextWindow } = require('./src/strategies/highProbability');
const logger            = require('./src/services/logger');
const { sleep }         = require('./src/utils/time');
const { clamp, mean }   = require('./src/utils/math');
const { roundTo }       = require('./src/utils/math');
const {
  POLL_INTERVAL_MS,
  MAX_EXPOSURE_PER_TRADE,
  DAILY_STOP_LOSS,
} = require('./src/config/env');

// ─── Constants ────────────────────────────────────────────────────────────────

const STARTING_BANKROLL    = 1000;          // Fixed $1,000 paper bankroll
const MAX_TOTAL_EXPOSURE   = 0.40;          // 40 % of bankroll max open
const MARKET_REFRESH_CYCLES = 50;
const FILL_SLIPPAGE         = 0.001;        // Simulated half-spread per side

// ─── Strategy registry ────────────────────────────────────────────────────────

const STRATEGIES = [
  { name: 'convergence',   module: convergence,   weight: 1.20 },
  { name: 'momentum',      module: momentum,       weight: 1.00 },
  { name: 'meanReversion', module: meanReversion,  weight: 0.90 },
];

// ─── PaperTrader ──────────────────────────────────────────────────────────────

class PaperTrader {
  constructor() {
    this._reset();
  }

  _reset() {
    this.bankroll       = STARTING_BANKROLL;
    this.openPositions  = new Map();
    this.closedTrades   = [];
    this.markets        = [];
    this.priceHistories = new Map();

    this.running        = false;
    this.startedAt      = null;
    this.cycleCount     = 0;
    this.nextTradeId    = 1;

    // Daily P&L
    this.dailyPnL       = 0;
    this.dailyReset     = this._todayKey();

    // Risk state
    this.losingStreak   = 0;
    this.cooldownUntil  = 0;
    this.openExposure   = 0;

    // Session stats
    this.signalsGenerated = 0;
    this.signalsRejected  = 0;
    this.peakBankroll     = STARTING_BANKROLL;
    this.maxDrawdown      = 0;
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  async start() {
    if (this.running) {
      return { success: false, message: 'Paper trading already running' };
    }

    this._reset();  // fresh session every time

    logger.info('══════════════════════════════════════════');
    logger.info('  PAPER TRADING  —  no real orders sent');
    logger.info(`  Bankroll : $${STARTING_BANKROLL.toLocaleString()}`);
    logger.info('══════════════════════════════════════════');

    try {
      await polymarketApi.initAuth();
    } catch {
      logger.info('[Paper] Public API mode (no auth)');
    }

    this.running   = true;
    this.startedAt = Date.now();

    // Run loop detached — does not block the caller
    this._loop().catch(err =>
      logger.error('[Paper] Loop crashed', { error: err.message })
    );

    return {
      success:  true,
      message:  'Paper trading started',
      bankroll: STARTING_BANKROLL,
    };
  }

  stop() {
    if (!this.running) {
      return { success: false, message: 'Paper trading is not running' };
    }
    this.running = false;
    this._printSummary();
    return {
      success:      true,
      message:      'Paper trading stopped',
      finalState:   this.getState(),
    };
  }

  // ── Main loop ─────────────────────────────────────────────────────────────────

  async _loop() {
    while (this.running) {
      try {
        await this._cycle();
      } catch (err) {
        logger.error('[Paper] Cycle error', { error: err.message });
      }
      if (this.running) await sleep(POLL_INTERVAL_MS);
    }
  }

  async _cycle() {
    this.cycleCount++;
    this._resetDailyIfNeeded();

    if (this.cycleCount % MARKET_REFRESH_CYCLES === 1) {
      await this._refreshMarkets();
    }

    if (!this.markets.length) return;

    for (const market of this.markets) {
      if (!this.running) break;

      const tokenId = market.tokens?.[0]?.token_id;
      if (!tokenId) continue;

      let orderBook, lastTrade;
      try {
        [orderBook, lastTrade] = await Promise.all([
          polymarketApi.getOrderBook(tokenId),
          polymarketApi.getLastTradePrice(tokenId),
        ]);
      } catch {
        continue;
      }

      // Rolling price history (last 100 ticks)
      if (lastTrade?.price) {
        const hist = this.priceHistories.get(tokenId) || [];
        hist.push(parseFloat(lastTrade.price));
        if (hist.length > 100) hist.shift();
        this.priceHistories.set(tokenId, hist);
      }

      const marketData = {
        market,
        orderBook,
        priceHistory:  this.priceHistories.get(tokenId) || [],
        currentPrice:  lastTrade?.price ? parseFloat(lastTrade.price) : null,
      };

      // Run all strategies
      for (const strat of STRATEGIES) {
        if (!this.running) break;

        let signal = null;
        try {
          signal = strat.module.analyze(marketData);
        } catch {
          continue;
        }
        if (!signal) continue;

        signal.confidence   = Math.min(0.99, signal.confidence * strat.weight);

        // Size the paper position
        const baseDollar    = this.bankroll * 0.05;
        const scaleFactor   = clamp(signal.confidence, 0.5, 1.5);
        const maxDollar     = this.bankroll * MAX_EXPOSURE_PER_TRADE;
        signal.price        = signal.price || 0.5;
        signal.cost         = Math.min(baseDollar * scaleFactor, maxDollar);
        signal.size         = signal.cost / signal.price;
        signal.conditionId  = market.conditionId;

        this.signalsGenerated++;

        if (this._approveTrade(signal)) {
          this._openPosition(signal, strat.name);
        } else {
          this.signalsRejected++;
        }
      }

      this._checkExits(marketData);
    }

    // Periodic status log every 12 cycles
    if (this.cycleCount % 12 === 0) {
      this._logStatus();
    }
  }

  // ── Risk gate ─────────────────────────────────────────────────────────────────

  _approveTrade(signal) {
    if (Date.now() < this.cooldownUntil)                                   return false;
    if (this.dailyPnL <= -(this.bankroll * DAILY_STOP_LOSS))               return false;
    if (this.openExposure + signal.cost > this.bankroll * MAX_TOTAL_EXPOSURE) return false;
    if (signal.confidence <= 0.50)                                         return false;
    return true;
  }

  // ── Position management ───────────────────────────────────────────────────────

  _openPosition(signal, strategyName) {
    const id        = `paper-${this.nextTradeId++}`;
    const slippage  = signal.side === 'BUY' ? FILL_SLIPPAGE : -FILL_SLIPPAGE;
    const fillPrice = signal.price + slippage;

    const pos = {
      id,
      marketId:    signal.marketId,
      tokenId:     signal.tokenId,
      conditionId: signal.conditionId,
      strategy:    strategyName,
      side:        signal.side,
      price:       fillPrice,
      size:        signal.size,
      cost:        fillPrice * signal.size,
      targetPrice: signal.targetPrice,
      stopPrice:   signal.stopPrice,
      confidence:  signal.confidence,
      openedAt:    Date.now(),
      reasoning:   signal.reasoning,
    };

    this.openPositions.set(id, pos);
    this.openExposure += pos.cost;

    logger.info(
      `[Paper] OPEN  ${pos.side.padEnd(4)} | ${strategyName.padEnd(14)}` +
      ` | price=$${roundTo(fillPrice, 4)} cost=$${roundTo(pos.cost, 2)} conf=${roundTo(signal.confidence, 3)}`
    );
  }

  _closePosition(id, closePrice, reason) {
    const pos = this.openPositions.get(id);
    if (!pos) return;

    const slippage  = pos.side === 'BUY' ? -FILL_SLIPPAGE : FILL_SLIPPAGE;
    const fillPrice = closePrice + slippage;

    const pnl = pos.side === 'BUY'
      ? (fillPrice - pos.price) * pos.size
      : (pos.price - fillPrice) * pos.size;

    const holdMin = Math.round((Date.now() - pos.openedAt) / 60000);

    this.closedTrades.push({
      ...pos,
      closePrice:   fillPrice,
      pnl,
      pnlPct:       (pnl / pos.cost) * 100,
      closedAt:     Date.now(),
      holdMinutes:  holdMin,
      closeReason:  reason,
      status:       'closed',
    });

    this.openPositions.delete(id);
    this.openExposure = Math.max(0, this.openExposure - pos.cost);

    // Update running totals
    this.dailyPnL += pnl;
    this.bankroll  += pnl;

    // Track peak / drawdown
    if (this.bankroll > this.peakBankroll) this.peakBankroll = this.bankroll;
    const dd = ((this.peakBankroll - this.bankroll) / this.peakBankroll) * 100;
    if (dd > this.maxDrawdown) this.maxDrawdown = dd;

    // Losing streak → cooldown
    if (pnl < 0) {
      this.losingStreak++;
      const threshold  = parseInt(process.env.LOSING_STREAK_COOLDOWN || '3', 10);
      const cooldownMs = parseInt(process.env.COOLDOWN_MINUTES || '30', 10) * 60_000;
      if (this.losingStreak >= threshold) {
        this.cooldownUntil = Date.now() + cooldownMs;
        logger.warn(`[Paper] Cooldown after ${this.losingStreak} losses`);
        this.losingStreak = 0;
      }
    } else {
      this.losingStreak = 0;
    }

    const sign   = pnl >= 0 ? '+' : '';
    const result = pnl >= 0 ? 'WIN ' : 'LOSS';
    logger.info(
      `[Paper] CLOSE ${result} | ${pos.strategy.padEnd(14)}` +
      ` | exit=$${roundTo(fillPrice, 4)} pnl=${sign}$${roundTo(pnl, 4)} held=${holdMin}m [${reason}]`
    );
  }

  _checkExits(marketData) {
    const { market, orderBook, currentPrice } = marketData;
    if (!market || !currentPrice || !orderBook) return;

    const bids = orderBook.bids || [];
    const asks = orderBook.asks || [];

    for (const pos of this.openPositions.values()) {
      if (pos.marketId !== market.conditionId) continue;

      const hitTarget = pos.side === 'BUY'
        ? currentPrice >= (pos.targetPrice ?? Infinity)
        : currentPrice <= (pos.targetPrice ?? -Infinity);

      const hitStop = pos.side === 'BUY'
        ? currentPrice <= (pos.stopPrice ?? -Infinity)
        : currentPrice >= (pos.stopPrice ?? Infinity);

      const expired = Date.now() - pos.openedAt > 24 * 60 * 60 * 1000;

      if (!hitTarget && !hitStop && !expired) continue;

      const closePrice = pos.side === 'BUY'
        ? parseFloat(bids[0]?.[0] || currentPrice)
        : parseFloat(asks[0]?.[0] || currentPrice);

      const reason = hitTarget ? 'target' : hitStop ? 'stop' : 'max-hold';
      this._closePosition(pos.id, closePrice, reason);
    }
  }

  // ── Market data ───────────────────────────────────────────────────────────────

  async _refreshMarkets() {
    try {
      const data = await polymarketApi.getMarkets({
        active:    true,
        limit:     50,
        order:     'volume24hr',
        ascending: false,
      });
      this.markets = Array.isArray(data) ? data : data.markets || data.data || [];
      logger.info(`[Paper] Markets: ${this.markets.length}`);
    } catch (err) {
      logger.error('[Paper] Market refresh failed', { error: err.message });
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  _todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  }

  _resetDailyIfNeeded() {
    const key = this._todayKey();
    if (key !== this.dailyReset) {
      this.dailyPnL   = 0;
      this.dailyReset = key;
    }
  }

  _logStatus() {
    const wins    = this.closedTrades.filter(t => t.pnl > 0).length;
    const total   = this.closedTrades.length;
    const wr      = total > 0 ? ((wins / total) * 100).toFixed(1) : '—';
    const roi     = ((this.bankroll - STARTING_BANKROLL) / STARTING_BANKROLL * 100).toFixed(2);
    const totalPnL = this.closedTrades.reduce((s, t) => s + t.pnl, 0);
    logger.info(
      `[Paper] cycle=${this.cycleCount} bankroll=$${this.bankroll.toFixed(2)}` +
      ` dailyPnL=${_sign(this.dailyPnL)} totalPnL=${_sign(totalPnL)} ROI=${roi}%` +
      ` WR=${wr}% open=${this.openPositions.size}`
    );
  }

  // ── Summary + export ──────────────────────────────────────────────────────────

  _printSummary() {
    const wins     = this.closedTrades.filter(t => t.pnl > 0).length;
    const losses   = this.closedTrades.filter(t => t.pnl < 0).length;
    const total    = wins + losses;
    const winRate  = total > 0 ? ((wins / total) * 100).toFixed(1) : '—';
    const totalPnL = this.closedTrades.reduce((s, t) => s + t.pnl, 0);
    const avgWin   = wins   > 0 ? mean(this.closedTrades.filter(t => t.pnl > 0).map(t => t.pnl)) : 0;
    const avgLoss  = losses > 0 ? mean(this.closedTrades.filter(t => t.pnl < 0).map(t => t.pnl)) : 0;
    const roi      = ((this.bankroll - STARTING_BANKROLL) / STARTING_BANKROLL * 100).toFixed(2);

    const byStrategy = {};
    for (const t of this.closedTrades) {
      if (!byStrategy[t.strategy]) byStrategy[t.strategy] = { wins: 0, losses: 0, pnl: 0 };
      t.pnl > 0 ? byStrategy[t.strategy].wins++ : byStrategy[t.strategy].losses++;
      byStrategy[t.strategy].pnl += t.pnl;
    }

    logger.info('══════════════════════════════════════════════');
    logger.info('  PAPER TRADING — SESSION SUMMARY');
    logger.info('══════════════════════════════════════════════');
    logger.info(`  Starting bankroll : $${STARTING_BANKROLL.toFixed(2)}`);
    logger.info(`  Final bankroll    : $${this.bankroll.toFixed(2)}`);
    logger.info(`  Total P&L         : ${_sign(totalPnL)}`);
    logger.info(`  ROI               : ${roi}%`);
    logger.info(`  Max drawdown      : ${this.maxDrawdown.toFixed(2)}%`);
    logger.info(`  Trades            : ${total}  (W:${wins} L:${losses})  WR:${winRate}%`);
    logger.info(`  Avg win           : ${avgWin  > 0 ? '$' + avgWin.toFixed(4)  : '—'}`);
    logger.info(`  Avg loss          : ${avgLoss < 0 ? '$' + avgLoss.toFixed(4) : '—'}`);
    logger.info('  Strategy breakdown:');
    for (const [name, s] of Object.entries(byStrategy)) {
      const wr = s.wins + s.losses > 0
        ? ((s.wins / (s.wins + s.losses)) * 100).toFixed(0) : '—';
      logger.info(`    ${name.padEnd(16)} W:${String(s.wins).padStart(3)}  L:${String(s.losses).padStart(3)}  WR:${String(wr).padStart(4)}%  P&L:${_sign(s.pnl)}`);
    }
    logger.info('══════════════════════════════════════════════');

    // Save JSON snapshot to logs/
    try {
      const fs   = require('fs');
      const path = require('path');
      const dir  = path.join(__dirname, 'logs');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `paper-${Date.now()}.json`);
      fs.writeFileSync(file, JSON.stringify(this.getState(), null, 2));
      logger.info(`  Session saved → ${file}`);
    } catch { /* non-fatal */ }
  }

  // ── Public executeSignal (called by botController in paper mode) ──────────────

  executeSignal(signal) {
    if (!this.running) return null;
    this.signalsGenerated++;
    if (this._approveTrade(signal)) {
      this._openPosition(signal, signal.strategy || 'unknown');
      return { success: true };
    }
    this.signalsRejected++;
    return null;
  }

  // ── Public state ──────────────────────────────────────────────────────────────

  getState() {
    const wins     = this.closedTrades.filter(t => t.pnl > 0).length;
    const total    = this.closedTrades.length;
    const totalPnL = this.closedTrades.reduce((s, t) => s + t.pnl, 0);
    const roi      = parseFloat(((this.bankroll - STARTING_BANKROLL) / STARTING_BANKROLL * 100).toFixed(2));

    const byStrategy = {};
    for (const t of this.closedTrades) {
      if (!byStrategy[t.strategy]) byStrategy[t.strategy] = { wins: 0, losses: 0, pnl: 0 };
      t.pnl > 0 ? byStrategy[t.strategy].wins++ : byStrategy[t.strategy].losses++;
      byStrategy[t.strategy].pnl += t.pnl;
    }

    return {
      running:          this.running,
      startingBankroll: STARTING_BANKROLL,
      bankroll:         parseFloat(this.bankroll.toFixed(2)),
      dailyPnL:         parseFloat(this.dailyPnL.toFixed(2)),
      totalPnL:         parseFloat(totalPnL.toFixed(4)),
      roi,
      peakBankroll:     parseFloat(this.peakBankroll.toFixed(2)),
      maxDrawdown:      parseFloat(this.maxDrawdown.toFixed(2)),
      openPositions:    Array.from(this.openPositions.values()),
      openExposure:     parseFloat(this.openExposure.toFixed(2)),
      closedTrades:     this.closedTrades,
      cycleCount:       this.cycleCount,
      marketsTracked:   this.markets.length,
      tradesTotal:      total,
      tradesWon:        wins,
      tradesLost:       total - wins,
      winRate:          total > 0 ? parseFloat(((wins / total) * 100).toFixed(1)) : 0,
      losingStreak:     this.losingStreak,
      inCooldown:       Date.now() < this.cooldownUntil,
      signalsGenerated: this.signalsGenerated,
      signalsRejected:  this.signalsRejected,
      byStrategy,
      nextWindow:       getNextWindow(this.markets),
      startedAt:        this.startedAt ? new Date(this.startedAt).toISOString() : null,
      uptimeSeconds:    this.startedAt ? Math.floor((Date.now() - this.startedAt) / 1000) : 0,
    };
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function _sign(val) {
  return `${val >= 0 ? '+' : ''}$${val.toFixed(2)}`;
}

// ─── Singleton ────────────────────────────────────────────────────────────────

const paperTrader = new PaperTrader();

// ─── Standalone entry point ───────────────────────────────────────────────────

if (require.main === module) {
  const args    = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const durMin  = parseFloat(args[args.indexOf('--duration') + 1] || '0');

  if (durMin > 0) {
    setTimeout(() => {
      logger.info(`[Paper] Duration limit (${durMin}m) reached`);
      paperTrader.stop();
      process.exit(0);
    }, durMin * 60_000);
  }

  process.on('SIGINT',  () => { paperTrader.stop(); process.exit(0); });
  process.on('SIGTERM', () => { paperTrader.stop(); process.exit(0); });

  paperTrader.start().catch(err => {
    logger.error('[Paper] Fatal error', { error: err.message });
    process.exit(1);
  });
}

module.exports = paperTrader;
