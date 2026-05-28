const logger = require('./logger');
const { MAX_EXPOSURE_PER_TRADE, DAILY_STOP_LOSS, LOSING_STREAK_COOLDOWN, COOLDOWN_MINUTES } = require('../config/env');
const { clamp } = require('../utils/math');
const { isSameDay, todayStart } = require('../utils/time');

const MAX_TOTAL_EXPOSURE_PCT = 0.40;  // 40% of bankroll max across all open positions

class RiskManager {
  constructor() {
    this.bankroll = 1000;
    this.dailyPnL = 0;
    this.dailyStartTs = todayStart();
    this.losingStreak = 0;
    this.cooldownUntil = 0;
    this.openExposure = 0;
  }

  setBankroll(amount) {
    this.bankroll = amount;
    logger.info(`Bankroll updated`, { bankroll: `$${amount}` });
  }

  _resetDailyIfNeeded() {
    if (!isSameDay(Date.now(), this.dailyStartTs)) {
      this.dailyPnL = 0;
      this.dailyStartTs = todayStart();
      logger.info('Daily P&L reset for new trading day');
    }
  }

  isInCooldown() {
    return Date.now() < this.cooldownUntil;
  }

  // Returns true if the trade is approved (possibly with adjusted size on signal)
  async approveTrade(signal) {
    this._resetDailyIfNeeded();

    // Cooldown check
    if (this.isInCooldown()) {
      const remainingMin = Math.ceil((this.cooldownUntil - Date.now()) / 60000);
      logger.warn(`Trading paused — cooldown active`, { remainingMin });
      return false;
    }

    // Daily stop-loss
    const dailyStopLevel = -(this.bankroll * DAILY_STOP_LOSS);
    if (this.dailyPnL <= dailyStopLevel) {
      logger.warn(`Daily stop-loss triggered`, {
        dailyPnL: `$${this.dailyPnL.toFixed(2)}`,
        stopLevel: `$${dailyStopLevel.toFixed(2)}`,
      });
      return false;
    }

    // Per-trade exposure cap
    const maxPerTrade = this.bankroll * MAX_EXPOSURE_PER_TRADE;
    if (signal.cost > maxPerTrade) {
      signal.size = maxPerTrade / signal.price;
      signal.cost = maxPerTrade;
      logger.info(`Trade size capped to max exposure`, { maxPerTrade: `$${maxPerTrade.toFixed(2)}` });
    }

    // Total portfolio exposure cap
    const maxTotalExposure = this.bankroll * MAX_TOTAL_EXPOSURE_PCT;
    if (this.openExposure + signal.cost > maxTotalExposure) {
      logger.warn(`Portfolio exposure limit reached`, {
        openExposure: `$${this.openExposure.toFixed(2)}`,
        limit: `$${maxTotalExposure.toFixed(2)}`,
      });
      return false;
    }

    // Require positive expected value — permissive gate (45%)
    if (signal.confidence < 0.45) {
      logger.debug(`Trade rejected — insufficient confidence`, { confidence: signal.confidence });
      return false;
    }

    return true;
  }

  recordTrade(trade) {
    this.openExposure = Math.max(0, this.openExposure + trade.cost);
  }

  recordClose(trade) {
    this.openExposure = Math.max(0, this.openExposure - trade.cost);
    this._resetDailyIfNeeded();
    this.dailyPnL += trade.pnl || 0;

    if (trade.pnl < 0) {
      this.losingStreak++;
      if (this.losingStreak >= LOSING_STREAK_COOLDOWN) {
        this.cooldownUntil = Date.now() + COOLDOWN_MINUTES * 60 * 1000;
        logger.warn(`Cooldown activated after ${this.losingStreak} consecutive losses`, {
          cooldownMinutes: COOLDOWN_MINUTES,
        });
        this.losingStreak = 0;
      }
    } else {
      this.losingStreak = 0;
    }
  }

  // Scale position size by confidence, capped at max exposure
  scalePositionSize(baseSize, confidence) {
    const scaleFactor = clamp(confidence, 0.5, 1.5);
    const scaled = baseSize * scaleFactor;
    const maxDollar = this.bankroll * MAX_EXPOSURE_PER_TRADE;
    return Math.min(scaled, maxDollar);
  }

  getStatus() {
    this._resetDailyIfNeeded();
    const dailyStopLevel = -(this.bankroll * DAILY_STOP_LOSS);
    return {
      bankroll: this.bankroll,
      dailyPnL: this.dailyPnL,
      dailyPnLPct: this.bankroll > 0
        ? `${((this.dailyPnL / this.bankroll) * 100).toFixed(2)}%`
        : '0%',
      openExposure: this.openExposure,
      losingStreak: this.losingStreak,
      inCooldown: this.isInCooldown(),
      cooldownUntil: this.cooldownUntil > Date.now()
        ? new Date(this.cooldownUntil).toISOString()
        : null,
      dailyStopLossLevel: dailyStopLevel,
      maxExposurePerTrade: this.bankroll * MAX_EXPOSURE_PER_TRADE,
    };
  }
}

const riskManager = new RiskManager();
module.exports = riskManager;
