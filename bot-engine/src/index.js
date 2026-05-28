// Config validation must run before any other import
require('./config/env');

const express = require('express');
const logger = require('./services/logger');
const apiRouter = require('./routes/api');
const { PORT } = require('./config/env');

const app = express();

app.use(express.json());

// Log every request at debug level
app.use((req, res, next) => {
  logger.debug(`${req.method} ${req.path}`);
  next();
});

app.use('/api', apiRouter);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// Error boundary
app.use((err, req, res, next) => {
  logger.error('Unhandled request error', { error: err.message });
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, () => {
  logger.info('══════════════════════════════════════');
  logger.info(`  Bot Engine API  →  port ${PORT}`);
  logger.info('  POST  /api/start');
  logger.info('  POST  /api/stop');
  logger.info('  GET   /api/status');
  logger.info('  GET   /api/positions');
  logger.info('  GET   /api/trades');
  logger.info('  GET   /api/risk');
  logger.info('  POST  /api/bankroll   { amount: number }');
  logger.info('══════════════════════════════════════');
});

process.on('unhandledRejection', reason => {
  logger.error('Unhandled rejection', { reason: reason?.message || String(reason) });
});

process.on('uncaughtException', err => {
  logger.error('Uncaught exception — shutting down', { error: err.message, stack: err.stack });
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down gracefully');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  logger.info('SIGINT received — shutting down gracefully');
  server.close(() => process.exit(0));
});
