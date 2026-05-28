const polymarketApi = require('../core/polymarketApi');
const tradeExecutor = require('../core/tradeExecutor');
const riskManager = require('./riskManager');
const logger = require('./logger');
const paperTrader = require('../../paperTrading');
const convergence = require('../strategies/convergence');
const momentum = require('../strategies/momentum');
const meanReversion = require('../strategies/meanReversion');
const { getNextWindow } = require('../strategies/highProbability');
const { sleep } = require('../utils/time');
const { POLL_INTERVAL_MS } = require('../config/env');

// Strategy registry with confidence multiplier
const STRATEGIES = [
  { name: 'convergence', module: convergence, weight: 1.20 },
  { name: 'momentum', module: momentum, weight: 1.00 },
  { name: 'meanReversion', module: meanReversion, weight: 0.90 },
];

// Refresh market list every N cycles
const MARKET_REFRESH_CYCLES = 50;

class BotController {
  constructor() {
    this.running = false;
    this.markets = [];
    this.priceHistories = new Map();
    this.activeStrategies = STRATEGIES.map(s => s.name);
    this.cycleCount = 0;
    this.startedAt = null;
    this.nextWindow = null;
    this._loopPromise = null;
  }

  async start() {
    if (this.running) {
      logger.warn('Bot is already running');
      return { success: false, message: 'Bot already running' };
    }

    logger.info('══════════════════════════════');
    logger.info('  Bot Engine Starting');
    logger.info('══════════════════════════════');

    try {
      await polymarketApi.initAuth();
    } catch (err) {
      logger.warn('API auth failed — running in public-data mode', { error: err.message });
    }

    this.running = true;
    this.startedAt = Date.now();
    this.cycleCount = 0;

    // Run loop detached — errors are caught inside
    this._loopPromise = this._runLoop();

    logger.info('Bot started', { strategies: this.activeStrategies, pollMs: POLL_INTERVAL_MS });
    return { success: true, message: 'Bot started', strategies: this.activeStrategies };
  }

  async stop() {
    if (!this.running) {
      return { success: false, message: 'Bot is not running' };
    }

    this.running = false;
    logger.info('══════════════════════════════');
    logger.info('  Bot Engine Stopping');
    logger.info('══════════════════════════════');

    const open = tradeExecutor.getOpenPositions();
    if (open.length > 0) {
      logger.warn(`Stopped with ${open.length} open position(s) — manual review recommended`);
    }

    return {
      success: true,
      message: 'Bot stopped',
      cyclesCompleted: this.cycleCount,
      openPositions: open.length,
    };
  }

  async _runLoop() {
    logger.info('Trading loop active');
    while (this.running) {
      try {
        await this._cycle();
      } catch (err) {
        logger.error('Unhandled error in trading cycle', { error: err.message });
      }
      if (this.running) await sleep(POLL_INTERVAL_MS);
    }
    logger.info('Trading loop exited');
  }

  async _cycle() {
    this.cycleCount++;

    // Refresh market list periodically
    if (this.cycleCount % MARKET_REFRESH_CYCLES === 1) {
      await this._refreshMarkets();
    }

    if (!this.markets.length) return;

    for (const market of this.markets) {
      if (!this.running) break;

      const tokenId = market.tokens?.[0]?.token_id;
      if (!tokenId) continue;

      // Fetch order book and last trade price
      let orderBook, lastTrade;
      try {
        [orderBook, lastTrade] = await Promise.all([
          polymarketApi.getOrderBook(tokenId),
          polymarketApi.getLastTradePrice(tokenId),
        ]);
      } catch (err) {
        logger.debug(`Data fetch failed for ${market.conditionId?.slice(0, 8)}`, { error: err.message });
        continue;
      }

      // Maintain rolling price history (last 100 ticks)
      if (lastTrade?.price) {
        const hist = this.priceHistories.get(tokenId) || [];
        hist.push(parseFloat(lastTrade.price));
        if (hist.length > 100) hist.shift();
        this.priceHistories.set(tokenId, hist);
      }

      const marketData = {
        market,
        orderBook,
        priceHistory: this.priceHistories.get(tokenId) || [],
        currentPrice: lastTrade?.price ? parseFloat(lastTrade.price) : null,
      };

      // Run strategies
      for (const strategy of STRATEGIES) {
        if (!this.running) break;
        if (!this.activeStrategies.includes(strategy.name)) continue;

        let signal = null;
        try {
          signal = strategy.module.analyze(marketData);
        } catch (err) {
          logger.debug(`Strategy error [${strategy.name}]`, { error: err.message });
        }

        if (!signal) continue;

        // Apply strategy weight to confidence
        signal.confidence = Math.min(0.99, signal.confidence * strategy.weight);

        // Size the position using risk manager's scaler
        const riskStatus = riskManager.getStatus();
        const baseDollar = riskStatus.bankroll * 0.05;
        const scaledDollar = riskManager.scalePositionSize(baseDollar, signal.confidence);

        signal.price = signal.price || 0.5;
        signal.size = scaledDollar / signal.price;
        signal.cost = scaledDollar;
        signal.conditionId = market.conditionId;

        const approved = await riskManager.approveTrade(signal);
        if (!approved) continue;

        const mode = paperTrader.running ? 'PAPER' : 'LIVE';
        logger.info(
          `[TRADE] Executing ${signal.side} ${strategy.name.toUpperCase()}` +
          ` @ $${(signal.price || 0).toFixed(4)} amount=$${(signal.cost || 0).toFixed(2)} [${mode}]`
        );

        if (paperTrader.running) {
          paperTrader.executeSignal(signal);
        } else {
          const trade = await tradeExecutor.executeTrade(signal);
          if (trade) riskManager.recordTrade(trade);
        }
      }

      // Check exit conditions for positions in this market
      await this._checkExits(marketData);
    }

    // Update next high-probability window for status reporting
    this.nextWindow = getNextWindow(this.markets);

    // Periodic status log
    if (this.cycleCount % 12 === 0) {
      const risk = riskManager.getStatus();
      logger.info(`Status — cycle ${this.cycleCount}`, {
        markets: this.markets.length,
        open: tradeExecutor.getOpenPositions().length,
        dailyPnL: `$${risk.dailyPnL.toFixed(2)}`,
        exposure: `$${risk.openExposure.toFixed(2)}`,
        bankroll: `$${risk.bankroll.toFixed(2)}`,
      });
    }
  }

  async _refreshMarkets() {
    try {
      const data = await polymarketApi.getMarkets({
        active: true,
        limit: 50,
        order: 'volume24hr',
        ascending: false,
      });
      this.markets = Array.isArray(data)
        ? data
        : data.markets || data.data || [];
      logger.info(`Markets refreshed`, { count: this.markets.length });
    } catch (err) {
      logger.error('Market refresh failed', { error: err.message });
    }
  }

  async _checkExits(marketData) {
    const { market, orderBook, currentPrice } = marketData;
    if (!market || !currentPrice || !orderBook) return;

    const positions = tradeExecutor.getOpenPositions().filter(
      p => p.marketId === market.conditionId
    );

    for (const pos of positions) {
      const bids = orderBook.bids || [];
      const asks = orderBook.asks || [];

      const hitTarget =
        pos.side === 'BUY'
          ? currentPrice >= pos.targetPrice
          : currentPrice <= pos.targetPrice;

      const hitStop =
        pos.side === 'BUY'
          ? currentPrice <= pos.stopPrice
          : currentPrice >= pos.stopPrice;

      // Force-exit positions held longer than 24 hours
      const expired = Date.now() - pos.timestamp > 24 * 60 * 60 * 1000;

      if (!hitTarget && !hitStop && !expired) continue;

      const closePrice =
        pos.side === 'BUY'
          ? parseFloat(bids[0]?.[0] || currentPrice)
          : parseFloat(asks[0]?.[0] || currentPrice);

      const reason = hitTarget ? 'target' : hitStop ? 'stop' : 'max-hold-time';
      logger.info(`Exit triggered`, { posId: pos.id, reason, closePrice, strategy: pos.strategy });

      const closed = await tradeExecutor.closeTrade(pos.id, closePrice);
      if (closed) {
        const closedTrade = tradeExecutor
          .getAllTrades()
          .find(t => t.id === pos.id);
        if (closedTrade) riskManager.recordClose(closedTrade);
      }
    }
  }

  getStatus() {
    const risk = riskManager.getStatus();
    return {
      running: this.running,
      startedAt: this.startedAt ? new Date(this.startedAt).toISOString() : null,
      uptimeSeconds: this.startedAt ? Math.floor((Date.now() - this.startedAt) / 1000) : 0,
      cycleCount: this.cycleCount,
      bankroll: risk.bankroll,
      dailyPnL: risk.dailyPnL,
      dailyPnLPct: risk.dailyPnLPct,
      openPositions: tradeExecutor.getOpenPositions(),
      openExposure: risk.openExposure,
      activeStrategies: this.activeStrategies,
      marketsTracked: this.markets.length,
      nextHighProbabilityWindow: this.nextWindow,
      riskMetrics: {
        inCooldown: risk.inCooldown,
        cooldownUntil: risk.cooldownUntil,
        losingStreak: risk.losingStreak,
        dailyStopLossLevel: risk.dailyStopLossLevel,
        maxExposurePerTrade: risk.maxExposurePerTrade,
      },
    };
  }
}

const botController = new BotController();
module.exports = botController;
