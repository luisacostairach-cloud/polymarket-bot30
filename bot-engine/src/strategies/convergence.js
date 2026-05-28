const { roundTo } = require('../utils/math');
const { hoursUntil } = require('../utils/time');
const { assessWindow } = require('./highProbability');
const logger = require('../services/logger');

// Convergence: binary markets drift toward 0 or 1 as expiry nears.
// Enter when price deviates from expected fair value by > 3%.
const CONFIG = {
  minHoursToExpiry:   0.5,
  maxHoursToExpiry:   48,    // only trade within 48h of expiry
  minDeviation:       0.02,  // enter at 2%+ deviation (was 0.03)
  maxEntrySpread:     0.10,  // allow up to 10% spread
  minConfidence:      0.40,  // lower bar (was 0.50)
  convergenceWeight:  0.35,  // how aggressively price pulls toward 0/1
};

// Expected fair value: price drifts toward the favourite as time runs out
function expectedPrice(mid, hoursLeft) {
  const decay  = Math.max(0, 1 - hoursLeft / CONFIG.maxHoursToExpiry);
  const target = mid >= 0.5 ? 1.0 : 0.0;
  return mid + decay * (target - mid) * CONFIG.convergenceWeight;
}

function analyze(marketData) {
  const { orderBook, market, priceHistory = [] } = marketData;
  if (!market || !orderBook) return null;

  // ── HP filter ────────────────────────────────────────────────────
  const window = assessWindow(marketData);
  if (!window.passes) return null;

  // ── Expiry check ─────────────────────────────────────────────────
  const expiryTs = market.endDate ? new Date(market.endDate).getTime() : null;
  if (!expiryTs) return null;
  const hoursLeft = hoursUntil(expiryTs);
  if (hoursLeft < CONFIG.minHoursToExpiry || hoursLeft > CONFIG.maxHoursToExpiry) return null;

  // ── Orderbook ────────────────────────────────────────────────────
  const bids = orderBook.bids || [];
  const asks = orderBook.asks || [];
  if (!bids.length || !asks.length) return null;

  const bestBid  = parseFloat(bids[0][0]);
  const bestAsk  = parseFloat(asks[0][0]);
  const spread   = bestAsk - bestBid;
  const mid      = (bestBid + bestAsk) / 2;

  if (spread > CONFIG.maxEntrySpread) {
    logger.debug(`[CONVERGENCE] Spread too wide: ${(spread * 100).toFixed(2)}%`);
    return null;
  }

  // ── Deviation from fair value ─────────────────────────────────────
  const fair      = expectedPrice(mid, hoursLeft);
  const deviation = Math.abs(mid - fair);

  if (deviation < CONFIG.minDeviation) {
    logger.debug(`[CONVERGENCE] Deviation ${(deviation * 100).toFixed(2)}% < min ${CONFIG.minDeviation * 100}%`);
    return null;
  }

  // ── Direction ────────────────────────────────────────────────────
  const side = mid < fair ? 'BUY' : 'SELL';

  // Confidence: stronger deviation + less time = higher confidence
  const confidence = Math.min(0.92,
    0.50 + deviation * 3.0 + (1 - hoursLeft / CONFIG.maxHoursToExpiry) * 0.15
  );
  if (confidence < CONFIG.minConfidence) return null;

  logger.info(
    `[CONVERGENCE] Signal triggered at price ${roundTo(mid, 4)}` +
    ` | fair=${roundTo(fair, 4)} dev=${roundTo(deviation * 100, 2)}%` +
    ` spread=${roundTo(spread * 100, 2)}% ${roundTo(hoursLeft, 1)}h to expiry` +
    ` → ${side} conf=${roundTo(confidence, 3)}`
  );

  return {
    strategy:    'convergence',
    side,
    price:       side === 'BUY' ? bestAsk : bestBid,
    targetPrice: fair,
    stopPrice:   side === 'BUY' ? bestBid - spread : bestAsk + spread,
    confidence,
    marketId:    market.conditionId,
    tokenId:     market.tokens?.[0]?.token_id,
    reasoning:   `Convergence: dev=${roundTo(deviation * 100, 2)}% fair=${roundTo(fair, 4)} ${roundTo(hoursLeft, 1)}h`,
  };
}

module.exports = { analyze };
