function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value, decimals) {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function percentChange(oldVal, newVal) {
  if (oldVal === 0) return 0;
  return (newVal - oldVal) / oldVal;
}

function weightedAverage(values, weights) {
  if (values.length !== weights.length || values.length === 0) return 0;
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight === 0) return 0;
  return values.reduce((sum, val, i) => sum + val * weights[i], 0) / totalWeight;
}

function standardDeviation(values) {
  if (values.length === 0) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / values.length;
  return Math.sqrt(variance);
}

function mean(values) {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function exponentialMovingAverage(values, period) {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

// Returns value in [-1, +1]: positive = buy pressure, negative = sell pressure
function orderbookImbalance(bids, asks) {
  const bidVolume = bids.reduce((sum, [, size]) => sum + parseFloat(size), 0);
  const askVolume = asks.reduce((sum, [, size]) => sum + parseFloat(size), 0);
  const total = bidVolume + askVolume;
  if (total === 0) return 0;
  return (bidVolume - askVolume) / total;
}

function positionSize(bankroll, riskPct, price) {
  const dollarRisk = bankroll * riskPct;
  return price > 0 ? dollarRisk / price : 0;
}

module.exports = {
  clamp,
  roundTo,
  percentChange,
  weightedAverage,
  standardDeviation,
  mean,
  exponentialMovingAverage,
  orderbookImbalance,
  positionSize,
};
