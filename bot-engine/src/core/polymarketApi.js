const axios = require('axios');
const { POLYMARKET_CLOB_URL, POLYMARKET_GAMMA_URL } = require('../config/env');
const { getWallet } = require('./wallet');
const logger = require('../services/logger');

class PolymarketApi {
  constructor() {
    this.clobUrl = POLYMARKET_CLOB_URL;
    this.gammaUrl = POLYMARKET_GAMMA_URL;
    this.authenticated = false;

    this.clob = axios.create({
      baseURL: this.clobUrl,
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });

    this.gamma = axios.create({
      baseURL: this.gammaUrl,
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });

    // Retry on 429 / 5xx
    this._attachRetry(this.clob);
    this._attachRetry(this.gamma);
  }

  _attachRetry(client) {
    client.interceptors.response.use(
      res => res,
      async err => {
        const status = err.response?.status;
        if ((status === 429 || status >= 500) && !err.config._retried) {
          err.config._retried = true;
          const delay = status === 429 ? 2000 : 1000;
          await new Promise(r => setTimeout(r, delay));
          return client(err.config);
        }
        return Promise.reject(err);
      }
    );
  }

  // Derive API credentials via L1 wallet signature
  async initAuth() {
    const wallet = getWallet();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = '0';
    const message =
      `This message attests that I control the given wallet\n\nTimestamp: ${timestamp}\nNonce: ${nonce}`;
    const signature = await wallet.signMessage(message);

    try {
      const res = await this.clob.post('/auth/derive-api-key', {
        address: wallet.address,
        signature,
        timestamp,
        nonce,
      });

      const creds = res.data;
      this.clob.defaults.headers['POLY_ADDRESS'] = wallet.address;
      this.clob.defaults.headers['POLY_SIGNATURE'] = signature;
      this.clob.defaults.headers['POLY_TIMESTAMP'] = timestamp;
      this.clob.defaults.headers['POLY_NONCE'] = nonce;
      if (creds.apiKey) this.clob.defaults.headers['POLY_API_KEY'] = creds.apiKey;

      this.authenticated = true;
      logger.info('Polymarket CLOB auth initialized', { address: wallet.address });
    } catch (err) {
      logger.warn('CLOB auth failed — public-data mode only', { error: err.message });
    }
  }

  // ── Public endpoints ──────────────────────────────────────────────

  async getMarkets(params = {}) {
    const res = await this.gamma.get('/markets', { params });
    return res.data;
  }

  async getMarket(conditionId) {
    const res = await this.gamma.get(`/markets/${conditionId}`);
    return res.data;
  }

  async getOrderBook(tokenId) {
    const res = await this.clob.get('/book', { params: { token_id: tokenId } });
    const data = res.data;
    // Polymarket CLOB returns [{price, size}] — normalize to [[price, size]] tuples
    // so all downstream strategy code (which uses [p, z] destructuring) works correctly.
    return {
      ...data,
      bids: (data.bids || []).map(b => [b.price ?? b[0], b.size ?? b[1]]),
      asks: (data.asks || []).map(a => [a.price ?? a[0], a.size ?? a[1]]),
    };
  }

  async getMidpoints(tokenIds) {
    const qs = tokenIds.map(id => `token_id=${id}`).join('&');
    const res = await this.clob.get(`/midpoints?${qs}`);
    return res.data;
  }

  async getLastTradePrice(tokenId) {
    const res = await this.clob.get('/last-trade-price', { params: { token_id: tokenId } });
    return res.data;
  }

  async getSpread(tokenId) {
    const res = await this.clob.get('/spread', { params: { token_id: tokenId } });
    return res.data;
  }

  async getMarketTrades(conditionId, limit = 50) {
    const res = await this.gamma.get('/trades', { params: { market: conditionId, limit } });
    return res.data;
  }

  // ── Authenticated endpoints ───────────────────────────────────────

  async placeOrder(order) {
    if (!this.authenticated) throw new Error('Not authenticated — call initAuth() first');
    const res = await this.clob.post('/order', order);
    return res.data;
  }

  async cancelOrder(orderId) {
    if (!this.authenticated) throw new Error('Not authenticated');
    const res = await this.clob.delete(`/order/${orderId}`);
    return res.data;
  }

  async getOpenOrders(params = {}) {
    if (!this.authenticated) return [];
    const res = await this.clob.get('/orders', { params });
    return res.data;
  }

  async getUserPositions() {
    if (!this.authenticated) return [];
    const wallet = getWallet();
    const res = await this.gamma.get('/positions', { params: { user: wallet.address } });
    return res.data;
  }

  // Convenience: fetch market + order book + last price in parallel
  async getMarketSnapshot(conditionId, tokenId) {
    const [marketResult, bookResult, priceResult] = await Promise.allSettled([
      this.getMarket(conditionId),
      this.getOrderBook(tokenId),
      this.getLastTradePrice(tokenId),
    ]);

    return {
      market: marketResult.status === 'fulfilled' ? marketResult.value : null,
      orderBook: bookResult.status === 'fulfilled' ? bookResult.value : null,
      lastPrice: priceResult.status === 'fulfilled' ? priceResult.value : null,
    };
  }
}

const polymarketApi = new PolymarketApi();
module.exports = polymarketApi;
