const { standardDeviation } = require('../utils/math');
const { hoursUntil } = require('../utils/time');
const logger = require('../services/logger');

// Soft filter — reduces bad trades without eliminating all trades.
// Passing score 40/100 means only 2 of 4 checks need to pass.
const CONFIG = {
  minLiquidity:       300,    // $300 total orderbook depth
  maxSpread:          0.12,   // up to 12% bid-ask spread allowed
  maxVolatility:      0.10,   // max price std-dev over history
  minHoursToExpiry:   0.5,    // skip markets expiring in < 30 min
  maxHoursToExpiry:   72,     // skip markets expiring in > 3 days
  passingScore:       30,     // out of 100 — very permissive
};

function calculateLiquidity(orderBook) {
  if (!orderBook) return 0;
  const sum = (levels) =>
    (levels || []).reduce((s, [p, z]) => s + parseFloat(p) * parseFloat(z), 0);
  return sum(orderBook.bids) + sum(orderBook.asks);
}

function calculateSpread(orderBook) {
  if (!orderBook) return Infinity;
  const bids = orderBook.bids || [];
  const asks = orderBook.asks || [];
  if (!bids.length || !asks.length) return Infinity;
  return parseFloat(asks[0][0]) - parseFloat(bids[0][0]);
}

function assessWindow(marketData) {
  const { orderBook, market, priceHistory = [] } = marketData;
  const result = { passes: false, score: 0, reasons: [], metrics: {} };

  // ① Liquidity — 35 pts
  const liquidity = calculateLiquidity(orderBook);
  result.metrics.liquidity = liquidity;
  if (liquidity >= CONFIG.minLiquidity) {
    result.score += 35;
  } else {
    result.reasons.push(`Low liquidity $${liquidity.toFixed(0)} < $${CONFIG.minLiquidity}`);
  }

  // ② Spread — 35 pts
  const spread = calculateSpread(orderBook);
  result.metrics.spread = spread;
  if (isFinite(spread) && spread <= CONFIG.maxSpread) {
    result.score += 35;
  } else {
    result.reasons.push(`Spread ${isFinite(spread) ? (spread * 100).toFixed(1) + '%' : '∞'} > ${CONFIG.maxSpread * 100}%`);
  }

  // ③ Volatility — 20 pts (soft; no history = partial credit)
  if (priceHistory.length >= 5) {
    const vol = standardDeviation(priceHistory);
    result.metrics.volatility = vol;
    if (vol <= CONFIG.maxVolatility) {
      result.score += 20;
    } else {
      result.reasons.push(`Volatility ${(vol * 100).toFixed(2)}% > ${CONFIG.maxVolatility * 100}%`);
    }
  } else {
    result.score += 10; // partial credit — not enough history to penalise
  }

  // ④ Time-to-expiry — 10 pts (informational)
  if (market?.endDate) {
    const h = hoursUntil(new Date(market.endDate).getTime());
    result.metrics.hoursToExpiry = h;
    if (h >= CONFIG.minHoursToExpiry && h <= CONFIG.maxHoursToExpiry) {
      result.score += 10;
    } else {
      result.reasons.push(`Expiry ${h.toFixed(1)}h outside [${CONFIG.minHoursToExpiry}h, ${CONFIG.maxHoursToExpiry}h]`);
    }
  } else {
    result.score += 5; // no expiry date — partial credit
  }

  result.passes = result.score >= CONFIG.passingScore;

  if (result.passes) {
    logger.debug(
      `[HP-FILTER] Passed — score=${result.score}/100` +
      ` liq=$${liquidity.toFixed(0)}` +
      ` spread=${isFinite(spread) ? (spread * 100).toFixed(1) + '%' : '∞'}` +
      (result.metrics.volatility != null ? ` vol=${(result.metrics.volatility * 100).toFixed(2)}%` : '')
    );
  } else {
    logger.debug(`[HP-FILTER] Failed — score=${result.score}/100 | ${result.reasons.join(' | ')}`);
  }

  return result;
}

function getNextWindow(markets) {
  return markets
    .filter(m => m.endDate)
    .map(m => ({
      marketId:     m.conditionId,
      question:     m.question,
      hoursToExpiry: hoursUntil(new Date(m.endDate).getTime()),
      endDate:      m.endDate,
    }))
    .filter(m => m.hoursToExpiry >= CONFIG.minHoursToExpiry && m.hoursToExpiry <= CONFIG.maxHoursToExpiry)
    .sort((a, b) => a.hoursToExpiry - b.hoursToExpiry)[0] || null;
}

module.exports = { assessWindow, getNextWindow, calculateLiquidity, calculateSpread };
