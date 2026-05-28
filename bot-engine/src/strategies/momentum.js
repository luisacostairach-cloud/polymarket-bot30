const { orderbookImbalance, mean, roundTo } = require('../utils/math');
const { assessWindow } = require('./highProbability');
const logger = require('../services/logger');

// Momentum: enter when orderbook is heavily lopsided AND price is moving.
// Primary path:  imbalance > 40%  (realistic threshold)
// Strong path:   imbalance > 60%  (high-confidence — bonus confidence)
const CONFIG = {
  imbalanceThreshold:       0.30,   // primary trigger (30%)
  strongImbalanceThreshold: 0.55,   // high-confidence path (55%)
  minPriceVelocity:         0.003,  // min price Δ per poll to confirm direction
  volumeRatioThreshold:     1.5,    // dominant side volume must be 1.5× the other
  minConfidence:            0.50,
};

// Price velocity: change over last 3 polls (~15 s at 5-s interval)
function priceVelocity(history) {
  if (history.length < 4) return 0;
  const recent = history[history.length - 1];
  const older  = history[history.length - 4];
  return (recent - older) / 3;
}

// Volume ratio: total size on dominant side vs recessive side
function dominantVolumeRatio(bids, asks) {
  const bidVol = bids.reduce((s, [, z]) => s + parseFloat(z), 0);
  const askVol = asks.reduce((s, [, z]) => s + parseFloat(z), 0);
  if (bidVol === 0 || askVol === 0) return 1;
  return bidVol > askVol ? bidVol / askVol : askVol / bidVol;
}

function analyze(marketData) {
  const { orderBook, market, priceHistory = [] } = marketData;
  if (!market || !orderBook) return null;

  // ── HP filter ───────────────────────────────────────────────────
  const window = assessWindow(marketData);
  if (!window.passes) return null;

  const bids = orderBook.bids || [];
  const asks = orderBook.asks || [];
  if (!bids.length || !asks.length) return null;

  // ── Orderbook imbalance ─────────────────────────────────────────
  const imbalance = orderbookImbalance(bids, asks);
  const absImb    = Math.abs(imbalance);

  if (absImb < CONFIG.imbalanceThreshold) {
    logger.debug(`[MOMENTUM] Imbalance ${(absImb * 100).toFixed(1)}% below threshold ${CONFIG.imbalanceThreshold * 100}%`);
    return null;
  }

  logger.info(`[MOMENTUM] Imbalance detected: ${(imbalance * 100).toFixed(1)}%`);

  // ── Price velocity (optional confirmation) ──────────────────────
  const velocity    = priceVelocity(priceHistory);
  const ibSide      = imbalance > 0 ? 'BUY' : 'SELL';
  const velConfirms = ibSide === 'BUY' ? velocity >= 0 : velocity <= 0;
  // Only block if velocity strongly contradicts imbalance
  if (priceHistory.length >= 4 && !velConfirms && Math.abs(velocity) > 0.02) {
    logger.debug(`[MOMENTUM] Velocity ${roundTo(velocity, 4)} contradicts imbalance — skipping`);
    return null;
  }

  // ── Volume spike check ──────────────────────────────────────────
  const volRatio = dominantVolumeRatio(bids, asks);
  const hasSpike = volRatio >= CONFIG.volumeRatioThreshold;
  if (hasSpike) {
    logger.debug(`[MOMENTUM] Volume spike confirmed: ratio=${roundTo(volRatio, 2)}×`);
  }

  // ── Confidence ──────────────────────────────────────────────────
  let confidence = 0.52;
  confidence += (absImb - CONFIG.imbalanceThreshold) * 0.6;          // imbalance strength
  if (absImb >= CONFIG.strongImbalanceThreshold) confidence += 0.12; // bonus for strong imbalance
  if (Math.abs(velocity) >= CONFIG.minPriceVelocity) confidence += 0.08; // velocity bonus
  if (hasSpike) confidence += 0.06;                                   // volume spike bonus
  confidence = Math.min(0.90, confidence);

  if (confidence < CONFIG.minConfidence) return null;

  const bestBid = parseFloat(bids[0][0]);
  const bestAsk = parseFloat(asks[0][0]);
  const spread  = bestAsk - bestBid;
  const side    = ibSide;

  logger.info(
    `[MOMENTUM] Signal: side=${side}` +
    ` imbalance=${(imbalance * 100).toFixed(1)}%` +
    ` velocity=${roundTo(velocity, 4)}` +
    ` volRatio=${roundTo(volRatio, 2)}×` +
    ` conf=${roundTo(confidence, 3)}`
  );

  return {
    strategy:    'momentum',
    side,
    price:       side === 'BUY' ? bestAsk : bestBid,
    targetPrice: side === 'BUY' ? bestAsk + spread * 3 : bestBid - spread * 3,
    stopPrice:   side === 'BUY' ? bestAsk - spread * 1.5 : bestBid + spread * 1.5,
    confidence,
    marketId:    market.conditionId,
    tokenId:     market.tokens?.[0]?.token_id,
    reasoning:   `Momentum: imb=${roundTo(imbalance * 100, 1)}% vel=${roundTo(velocity, 4)} vol=${roundTo(volRatio, 2)}×`,
  };
}

module.exports = { analyze };
