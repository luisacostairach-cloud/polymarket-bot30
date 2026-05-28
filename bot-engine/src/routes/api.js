const express = require('express');
const router = express.Router();
const botController = require('../services/botController');
const riskManager = require('../services/riskManager');
const tradeExecutor = require('../core/tradeExecutor');
const logger = require('../services/logger');
const paperTrader = require('../../paperTrading');

// POST /api/start
router.post('/start', async (req, res) => {
  try {
    const result = await botController.start();
    const statusCode = result.success ? 200 : 409;
    res.status(statusCode).json(result);
  } catch (err) {
    logger.error('POST /start error', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/stop
router.post('/stop', async (req, res) => {
  try {
    const result = await botController.stop();
    const statusCode = result.success ? 200 : 409;
    res.status(statusCode).json(result);
  } catch (err) {
    logger.error('POST /stop error', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/status
router.get('/status', (req, res) => {
  try {
    res.json(botController.getStatus());
  } catch (err) {
    logger.error('GET /status error', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

// POST /api/bankroll — update starting bankroll
router.post('/bankroll', (req, res) => {
  const { amount } = req.body;
  if (typeof amount !== 'number' || amount <= 0) {
    return res.status(400).json({ error: 'amount must be a positive number' });
  }
  riskManager.setBankroll(amount);
  res.json({ success: true, bankroll: amount });
});

// GET /api/positions — current open positions
router.get('/positions', (req, res) => {
  res.json({ positions: tradeExecutor.getOpenPositions() });
});

// GET /api/trades — full trade history
router.get('/trades', (req, res) => {
  const trades = tradeExecutor.getAllTrades();
  const closed = trades.filter(t => t.status === 'closed');
  const totalPnL = closed.reduce((sum, t) => sum + (t.pnl || 0), 0);
  res.json({
    total: trades.length,
    closed: closed.length,
    open: trades.length - closed.length,
    totalPnL: parseFloat(totalPnL.toFixed(4)),
    trades,
  });
});

// GET /api/risk — current risk metrics
router.get('/risk', (req, res) => {
  res.json(riskManager.getStatus());
});

// GET /api/health
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Paper trading ────────────────────────────────────────────────────────────

// POST /api/paper/start
router.post('/paper/start', async (req, res) => {
  try {
    const result = await paperTrader.start();
    res.status(result.success ? 200 : 409).json(result);
  } catch (err) {
    logger.error('POST /paper/start error', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/paper/stop
router.post('/paper/stop', (req, res) => {
  try {
    const result = paperTrader.stop();
    res.status(result.success ? 200 : 409).json(result);
  } catch (err) {
    logger.error('POST /paper/stop error', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/paper/status
router.get('/paper/status', (req, res) => {
  try {
    res.json(paperTrader.getState());
  } catch (err) {
    logger.error('GET /paper/status error', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
