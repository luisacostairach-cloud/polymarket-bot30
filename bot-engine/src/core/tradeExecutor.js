const { ethers } = require('ethers');
const polymarketApi = require('./polymarketApi');
const { getWallet } = require('./wallet');
const logger = require('../services/logger');
const { roundTo } = require('../utils/math');
const { isSameDay, todayStart } = require('../utils/time');

// Polymarket CTF Exchange on Polygon
const CTF_EXCHANGE = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
const CHAIN_ID = 137;

const ORDER_TYPES = {
  Order: [
    { name: 'salt', type: 'uint256' },
    { name: 'maker', type: 'address' },
    { name: 'signer', type: 'address' },
    { name: 'taker', type: 'address' },
    { name: 'tokenId', type: 'uint256' },
    { name: 'makerAmount', type: 'uint256' },
    { name: 'takerAmount', type: 'uint256' },
    { name: 'expiration', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'feeRateBps', type: 'uint256' },
    { name: 'side', type: 'uint8' },
    { name: 'signatureType', type: 'uint8' },
  ],
};

const EIP712_DOMAIN = {
  name: 'CTF Exchange',
  version: '1',
  chainId: CHAIN_ID,
  verifyingContract: CTF_EXCHANGE,
};

class TradeExecutor {
  constructor() {
    this.openPositions = new Map();
    this.allTrades = [];
    this.dailyPnL = 0;
    this.dailyStart = todayStart();
  }

  _resetDailyIfNeeded() {
    if (!isSameDay(Date.now(), this.dailyStart)) {
      this.dailyPnL = 0;
      this.dailyStart = todayStart();
    }
  }

  async _buildSignedOrder({ tokenId, side, price, size }) {
    const wallet = getWallet();
    const ts = Math.floor(Date.now() / 1000);

    // USDC has 6 decimals on Polygon
    const toUSDC = amount =>
      ethers.utils.parseUnits(amount.toFixed(6), 6).toString();

    const isBuy = side === 'BUY';
    const cost = price * size;

    const order = {
      salt: ethers.BigNumber.from(ethers.utils.randomBytes(32)).toString(),
      maker: wallet.address,
      signer: wallet.address,
      taker: ethers.constants.AddressZero,
      tokenId: tokenId.toString(),
      makerAmount: isBuy ? toUSDC(cost) : toUSDC(size),
      takerAmount: isBuy ? toUSDC(size) : toUSDC(cost),
      expiration: (ts + 600).toString(),
      nonce: '0',
      feeRateBps: '0',
      side: isBuy ? 0 : 1,
      signatureType: 0,
    };

    const signature = await wallet._signTypedData(EIP712_DOMAIN, ORDER_TYPES, order);
    return { ...order, signature };
  }

  async executeTrade(signal) {
    const { marketId, tokenId, side, price, size, strategy, conditionId } = signal;

    if (!tokenId) {
      logger.warn(`[${strategy}] Trade skipped — missing tokenId`, { marketId });
      return null;
    }

    try {
      const order = await this._buildSignedOrder({ tokenId, side, price, size });
      logger.info(`Placing ${side} order`, {
        strategy,
        market: marketId?.slice(0, 12),
        price: roundTo(price, 4),
        size: roundTo(size, 2),
        cost: `$${roundTo(price * size, 2)}`,
      });

      const result = await polymarketApi.placeOrder(order);
      const orderId = result.orderID || result.id || `sim-${Date.now()}`;

      const trade = {
        id: orderId,
        marketId,
        tokenId,
        conditionId,
        side,
        price,
        size,
        cost: price * size,
        strategy,
        targetPrice: signal.targetPrice,
        stopPrice: signal.stopPrice,
        timestamp: Date.now(),
        status: 'open',
      };

      this.openPositions.set(orderId, trade);
      this.allTrades.push(trade);

      logger.info(`Order placed`, { orderId, strategy, side });
      return trade;
    } catch (err) {
      logger.error(`Trade execution failed`, { strategy, marketId, error: err.message });
      return null;
    }
  }

  async closeTrade(tradeId, closePrice) {
    const trade = this.openPositions.get(tradeId);
    if (!trade) {
      logger.warn(`Cannot close unknown trade: ${tradeId}`);
      return false;
    }

    const closeSide = trade.side === 'BUY' ? 'SELL' : 'BUY';

    try {
      const closeOrder = await this._buildSignedOrder({
        tokenId: trade.tokenId,
        side: closeSide,
        price: closePrice,
        size: trade.size,
      });

      await polymarketApi.placeOrder(closeOrder);

      const pnl =
        trade.side === 'BUY'
          ? (closePrice - trade.price) * trade.size
          : (trade.price - closePrice) * trade.size;

      trade.status = 'closed';
      trade.closePrice = closePrice;
      trade.pnl = pnl;
      trade.closedAt = Date.now();

      this._resetDailyIfNeeded();
      this.dailyPnL += pnl;
      this.openPositions.delete(tradeId);

      const emoji = pnl >= 0 ? '+' : '';
      logger.info(`Trade closed`, {
        tradeId,
        strategy: trade.strategy,
        pnl: `${emoji}$${roundTo(pnl, 4)}`,
      });
      return true;
    } catch (err) {
      logger.error(`Failed to close trade`, { tradeId, error: err.message });
      return false;
    }
  }

  getOpenPositions() {
    return Array.from(this.openPositions.values());
  }

  getDailyPnL() {
    this._resetDailyIfNeeded();
    return this.dailyPnL;
  }

  getAllTrades() {
    return this.allTrades;
  }
}

const tradeExecutor = new TradeExecutor();
module.exports = tradeExecutor;
