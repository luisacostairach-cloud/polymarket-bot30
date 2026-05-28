require('dotenv').config();

const required = ['PRIVATE_KEY', 'RPC_URL', 'POLYMARKET_API_URL'];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

module.exports = {
  PRIVATE_KEY: process.env.PRIVATE_KEY,
  RPC_URL: process.env.RPC_URL,
  POLYMARKET_API_URL: process.env.POLYMARKET_API_URL,
  POLYMARKET_CLOB_URL: process.env.POLYMARKET_CLOB_URL || 'https://clob.polymarket.com',
  POLYMARKET_GAMMA_URL: process.env.POLYMARKET_GAMMA_URL || 'https://gamma-api.polymarket.com',
  PORT: parseInt(process.env.PORT || '3000', 10),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  // Risk parameters
  MAX_EXPOSURE_PER_TRADE: parseFloat(process.env.MAX_EXPOSURE_PER_TRADE || '0.06'),
  DAILY_STOP_LOSS: parseFloat(process.env.DAILY_STOP_LOSS || '0.10'),
  LOSING_STREAK_COOLDOWN: parseInt(process.env.LOSING_STREAK_COOLDOWN || '3', 10),
  COOLDOWN_MINUTES: parseInt(process.env.COOLDOWN_MINUTES || '30', 10),

  // Strategy parameters
  MIN_LIQUIDITY: parseFloat(process.env.MIN_LIQUIDITY || '10000'),
  MAX_SPREAD: parseFloat(process.env.MAX_SPREAD || '0.05'),
  MIN_SPREAD: parseFloat(process.env.MIN_SPREAD || '0.001'),
  POLL_INTERVAL_MS: parseInt(process.env.POLL_INTERVAL_MS || '5000', 10),
};
