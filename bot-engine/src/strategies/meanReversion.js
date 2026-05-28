const { mean, standardDeviation, exponentialMovingAverage, roundTo } = require('../utils/math');
const { hoursUntil } = require('../utils/time');
const { assessWindow } = require('./highProbability');
const logger = require('../services/logger');

// Mean Reversion: enter when price has moved 4-6%+ away from its short-term mean
// and no strong momentum is pushing it further away.
const CONFIG = {
  minPctFromMean:  0.025,  // 2.5% deviation from mean triggers entry (was 0.04)
  maxPctFromMean:  0.30,   // beyond 30% = binary edge, skip (market knows something)
  minVolatility:   0.004,  // volatility must be somewhat elevated (was 0.008)
  maxVelocity:     0.015,  // block if price still moving strongly away from mean
  minHistoryLength: 6,     // at least 6 price samples
  emaPeriod:       6,      // fast EMA for trend confirmation
  minHoursToExpiry: 2,
  maxHoursToExpiry: 120,
  minConfidence:   0.50,
};

// Price velocity over last 3 polls
function velocity(history) {
  if (history.length < 4) return 0;
  return (history[history.length - 1] - history[history.length - 4]) / 3;
}

function analyze(marketData) {
  const { orderBook, market, priceHistory = [] } = marketData;
  if (!market || !orderBook) return null;
  if (priceHistory.length < CONFIG.minHistoryLength) return null;

  // ── HP filter ───────────────────────────────────────────────────
  const window = assessWindow(marketData);
  if (!window.passes) return null;

  // ── Expiry check ────────────────────────────────────────────────
  const expiryTs = market.endDate ? new Date(market.endDate).getTime() : null;
  if (!expiryTs) return null;
  const hoursLeft = hoursUntil(expiryTs);
  if (hoursLeft < CONFIG.minHoursToExpiry || hoursLeft > CONFIG.maxHoursToExpiry) return null;

  // ── Mean & deviation ────────────────────────────────────────────
  const avg       = mean(priceHistory);
  const lastPrice = priceHistory[priceHistory.length - 1];
  const pctFromMean = (lastPrice - avg) / avg;
  const absPct    = Math.abs(pctFromMean);

  if (absPct < CONFIG.minPctFromMean) {
    logger.debug(`[MEAN-REVERSION] Deviation ${(absPct * 100).toFixed(2)}% < min ${CONFIG.minPctFromMean * 100}%`);
    return null;
  }

  if (absPct > CONFIG.maxPctFromMean) {
    logger.debug(`[MEAN-REVERSION] Deviation ${(absPct * 100).toFixed(2)}% too extreme — skipping`);
    return null;
  }

  logger.info(`[MEAN-REVERSION] Overextension detected: ${pctFromMean >= 0 ? '+' : ''}${(pctFromMean * 100).toFixed(2)}% from mean $${roundTo(avg, 4)}`);

  // ── Volatility spike ────────────────────────────────────────────
  const vol = standardDeviation(priceHistory);
  if (vol < CONFIG.minVolatility) {
    logger.debug(`[MEAN-REVERSION] Volatility ${(vol * 100).toFixed(2)}% too low — dead market`);
    return null;
  }

  // ── No strong momentum in same direction ────────────────────────
  // If price is above mean and still rising fast → don't fade it
  const vel = velocity(priceHistory);
  if (pctFromMean > 0 && vel > CONFIG.maxVelocity) {
    logger.debug(`[MEAN-REVERSION] Price above mean but still rising (vel=${roundTo(vel, 4)}) — skipping`);
    return null;
  }
  if (pctFromMean < 0 && vel < -CONFIG.maxVelocity) {
    logger.debug(`[MEAN-REVERSION] Price below mean but still falling (vel=${roundTo(vel, 4)}) — skipping`);
    return null;
  }

  // ── EMA confirms overextension ──────────────────────────────────
  const ema = exponentialMovingAverage(priceHistory, CONFIG.emaPeriod);
  const side = pctFromMean > 0 ? 'SELL' : 'BUY';
  const emaConfirms = side === 'SELL' ? lastPrice > ema : lastPrice < ema;
  if (!emaConfirms) {
    logger.debug(`[MEAN-REVERSION] EMA does not confirm overextension`);
    return null;
  }

  // ── Orderbook ────────────────────────────────────────────────────
  const bids = orderBook.bids || [];
  const asks = orderBook.asks || [];
  if (!bids.length || !asks.length) return null;

  const bestBid = parseFloat(bids[0][0]);
  const bestAsk = parseFloat(asks[0][0]);
  const spread  = bestAsk - bestBid;

  // Confidence: larger deviation = more confident it reverts
  const confidence = Math.min(0.88,
    0.50 + (absPct - CONFIG.minPctFromMean) * 2.5 + vol * 4.0
  );
  if (confidence < CONFIG.minConfidence) return null;

  logger.info(
    `[MEAN-REVERSION] Signal: side=${side}` +
    ` price=${roundTo(lastPrice, 4)} mean=${roundTo(avg, 4)}` +
    ` dev=${pctFromMean >= 0 ? '+' : ''}${(pctFromMean * 100).toFixed(2)}%` +
    ` vol=${(vol * 100).toFixed(2)}% vel=${roundTo(vel, 4)}` +
    ` conf=${roundTo(confidence, 3)}`
  );

  return {
    strategy:    'meanReversion',
    side,
    price:       side === 'BUY' ? bestAsk : bestBid,
    targetPrice: avg,
    stopPrice:   side === 'BUY' ? bestAsk - spread * 2 : bestBid + spread * 2,
    confidence,
    marketId:    market.conditionId,
    tokenId:     market.tokens?.[0]?.token_id,
    reasoning:   `MeanRev: dev=${(pctFromMean * 100).toFixed(2)}% mean=${roundTo(avg, 4)} vol=${(vol * 100).toFixed(2)}%`,
  };
}

module.exports = { analyze };
