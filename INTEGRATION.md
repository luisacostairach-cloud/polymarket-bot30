# Bot Engine — Integration Guide

Complete setup, deployment, and operations manual for the Polymarket automated trading system.

---

## Table of Contents

1. [Running the Backend](#1-running-the-backend)
2. [Running the Dashboard](#2-running-the-dashboard)
3. [Deployment](#3-deployment)
4. [Funding the Bot Wallet](#4-funding-the-bot-wallet)
5. [Operating the Bot](#5-operating-the-bot)

---

## 1. Running the Backend

The backend (`bot-engine`) is a Node.js REST API that connects to Polymarket, manages the wallet signer, and runs the trading strategies.

### Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js | ≥ 18.0.0 |
| npm | ≥ 9.0.0 |
| Polygon RPC endpoint | See below |

### 1.1 Install Dependencies

```bash
cd bot-engine
npm install
```

### 1.2 Create the Environment File

Copy the example and fill in your values:

```bash
cp .env.example .env
```

Open `.env` and set every variable:

```env
# ── Wallet ─────────────────────────────────────────────
# Your Polygon wallet private key (no 0x prefix needed).
# Never share or commit this value.
PRIVATE_KEY=your_private_key_here

# Polygon RPC — use a reliable provider
RPC_URL=https://polygon-rpc.com

# ── Polymarket API ──────────────────────────────────────
POLYMARKET_API_URL=https://clob.polymarket.com
POLYMARKET_CLOB_URL=https://clob.polymarket.com
POLYMARKET_GAMMA_URL=https://gamma-api.polymarket.com

# ── Server ──────────────────────────────────────────────
PORT=4000
LOG_LEVEL=info          # debug | info | warn | error

# ── Risk Parameters ─────────────────────────────────────
MAX_EXPOSURE_PER_TRADE=0.06   # 6% of bankroll per trade
DAILY_STOP_LOSS=0.05          # Stop trading after -5% daily
LOSING_STREAK_COOLDOWN=3      # Cooldown after N consecutive losses
COOLDOWN_MINUTES=30           # How long the cooldown lasts

# ── Strategy Tuning ─────────────────────────────────────
MIN_LIQUIDITY=10000           # Minimum USDC liquidity in orderbook
MAX_SPREAD=0.05               # Maximum allowed bid-ask spread (5%)
MIN_SPREAD=0.001              # Ignore markets tighter than this
POLL_INTERVAL_MS=5000         # Market scan frequency (5 seconds)
```

#### Choosing a Polygon RPC

| Provider | URL | Notes |
|----------|-----|-------|
| Public (fallback) | `https://polygon-rpc.com` | Rate-limited, not for production |
| Alchemy | `https://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY` | Reliable, free tier available |
| Infura | `https://polygon-mainnet.infura.io/v3/YOUR_KEY` | Reliable, free tier available |
| QuickNode | Custom endpoint from dashboard | Best performance, paid |

> **Recommendation:** Use Alchemy or Infura for any real trading. Public RPCs will throttle your bot during peak hours.

### 1.3 Start the Server

```bash
# Production
npm start

# Development (auto-restart on file changes)
npm run dev
```

You should see:

```
[2026-05-23 10:00:00] [INFO] Wallet initialized  { address: '0xYour...' }
[2026-05-23 10:00:00] [INFO] Bot Engine API running on port 4000
[2026-05-23 10:00:00] [INFO]   POST  /api/start
[2026-05-23 10:00:00] [INFO]   POST  /api/stop
[2026-05-23 10:00:00] [INFO]   GET   /api/status
```

### 1.4 Verify the Backend is Working

```bash
# Health check
curl http://localhost:4000/api/health

# Expected response
{ "status": "ok", "timestamp": "2026-05-23T10:00:00.000Z" }
```

```bash
# Check bot status
curl http://localhost:4000/api/status
```

### 1.5 Logs

Log files are written automatically to `bot-engine/logs/`:

| File | Contents |
|------|----------|
| `logs/combined.log` | All log levels |
| `logs/error.log` | Errors only |

```bash
# Stream live logs
tail -f bot-engine/logs/combined.log

# Filter for trades only
grep "Placing\|Order placed\|Trade closed" bot-engine/logs/combined.log
```

---

## 2. Running the Dashboard

The dashboard (`dashboard`) is a Next.js 14 app that proxies API calls to the backend and displays live data.

### 2.1 Install Dependencies

```bash
cd dashboard
npm install
```

### 2.2 Connect to the Backend

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
# Point this at your running bot-engine instance
BACKEND_URL=http://localhost:4000
```

If you're running both services on the same machine during development, the default value works without changes.

### 2.3 Start the Dev Server

```bash
npm run dev
```

The dashboard starts on **http://localhost:3001** (port 3001 to avoid conflicting with the backend on 4000).

Open the URL in your browser. The dashboard auto-polls the backend every 2 seconds — you should see the status panel update immediately.

### 2.4 Running Both Services Together

Open two terminal windows:

**Terminal 1 — Backend:**
```bash
cd bot-engine
npm start
```

**Terminal 2 — Dashboard:**
```bash
cd dashboard
npm run dev
```

Visit **http://localhost:3001** and click **Start Bot** to begin trading.

---

## 3. Deployment

### 3.1 Backend on a VPS

#### Recommended Specs

| Resource | Minimum | Recommended |
|----------|---------|-------------|
| CPU | 1 vCPU | 2 vCPU |
| RAM | 512 MB | 1 GB |
| Storage | 10 GB | 20 GB |
| OS | Ubuntu 22.04 LTS | Ubuntu 22.04 LTS |

#### Step-by-Step VPS Setup

**1. Install Node.js 20 (LTS)**

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node --version   # should print v20.x.x
```

**2. Install PM2 (process manager)**

```bash
sudo npm install -g pm2
```

**3. Copy the project to the server**

```bash
# From your local machine
scp -r ./bot-engine user@YOUR_VPS_IP:/home/user/bot-engine

# Or clone from git if you've pushed to a repo
git clone https://github.com/YOUR_USER/bot-engine.git
```

**4. Install dependencies on the server**

```bash
cd /home/user/bot-engine
npm install --omit=dev
```

**5. Create the production .env**

```bash
nano .env
# Paste your environment variables, save with Ctrl+X
```

> Never transfer your `.env` file over an unencrypted channel. SSH copy or paste it directly into the server editor.

**6. Start with PM2**

```bash
pm2 start src/index.js --name bot-engine
pm2 save                    # persist across reboots
pm2 startup                 # generate and run the startup command PM2 prints
```

**7. Monitor the process**

```bash
pm2 status                  # check running status
pm2 logs bot-engine         # stream logs
pm2 logs bot-engine --lines 100   # last 100 lines
```

**8. Set up a firewall**

```bash
sudo ufw allow ssh
sudo ufw allow 4000/tcp     # only if you need direct external access
sudo ufw enable
```

> **Security note:** Ideally, do NOT expose port 4000 publicly. Use an Nginx reverse proxy with HTTPS (see below) or access it only through your dashboard's server-side proxy.

#### Optional: Nginx Reverse Proxy with HTTPS

```bash
sudo apt install nginx certbot python3-certbot-nginx -y

# Create site config
sudo nano /etc/nginx/sites-available/bot-engine
```

Paste:

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/bot-engine /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Add HTTPS with Let's Encrypt
sudo certbot --nginx -d api.yourdomain.com
```

After this, your backend is available at `https://api.yourdomain.com` and all traffic is encrypted.

---

### 3.2 Dashboard on Vercel

Vercel is the simplest deployment target for Next.js 14.

**1. Push your dashboard to GitHub**

```bash
cd dashboard
git init
git add .
git commit -m "Initial dashboard"
git remote add origin https://github.com/YOUR_USER/dashboard.git
git push -u origin main
```

**2. Import to Vercel**

- Go to [vercel.com](https://vercel.com) → **New Project**
- Import your `dashboard` GitHub repository
- Vercel auto-detects Next.js — no build settings needed

**3. Set environment variables in Vercel**

In the project settings → **Environment Variables**, add:

| Name | Value |
|------|-------|
| `BACKEND_URL` | `https://api.yourdomain.com` |

> This must be the **public URL** of your VPS backend (not localhost). Use the Nginx HTTPS URL from the previous step.

**4. Deploy**

Click **Deploy**. Vercel builds and publishes the dashboard. Every `git push` to `main` triggers an automatic redeploy.

Your dashboard will be live at `https://your-project.vercel.app`.

---

### 3.3 Environment Variable Security

| Variable | Where to store | Never do |
|----------|---------------|----------|
| `PRIVATE_KEY` | VPS `.env` only, set via SSH | Push to git, paste in Slack |
| `RPC_URL` | VPS `.env`, Vercel env vars | Expose in client-side code |
| `BACKEND_URL` | Vercel env vars | Hardcode in source files |

**Critical rules:**

```bash
# Make sure .env is in .gitignore
echo ".env" >> .gitignore
echo ".env.local" >> .gitignore
git rm --cached .env 2>/dev/null || true
```

Verify your `.gitignore` before every push:

```bash
git status   # .env files must NOT appear here
```

---

## 4. Funding the Bot Wallet

The bot trades with USDC on Polygon. You need a fresh wallet loaded with USDC before the bot can place orders.

### 4.1 Create a Dedicated Bot Wallet in MetaMask

> **Always use a fresh wallet for the bot.** Never use your main MetaMask wallet. If the private key is ever exposed, only the bot wallet is at risk.

**1. Open MetaMask → click the account icon → Add account or hardware wallet → Add a new account**

**2. Name it** `Bot Wallet` or similar.

**3. Add the Polygon network to MetaMask** (if not already added):

| Field | Value |
|-------|-------|
| Network Name | Polygon Mainnet |
| RPC URL | `https://polygon-rpc.com` |
| Chain ID | 137 |
| Currency Symbol | MATIC |
| Block Explorer | `https://polygonscan.com` |

Or click "Add to MetaMask" at [chainlist.org](https://chainlist.org) → search "Polygon".

### 4.2 Export the Private Key

**1.** In MetaMask, select your **Bot Wallet** account.

**2.** Click the three dots (⋮) → **Account details** → **Show private key**.

**3.** Enter your MetaMask password when prompted.

**4.** Copy the 64-character hex string.

**5.** Paste it into your `.env`:

```env
PRIVATE_KEY=a1b2c3d4e5f6...   # 64 hex characters, no 0x prefix
```

> **Security:** As soon as you paste the key, close the MetaMask dialog. Do not screenshot it or store it anywhere except your server's `.env` file.

### 4.3 Send MATIC for Gas Fees

The bot needs a small amount of MATIC to pay Polygon transaction fees.

**Recommended starting amount:** 5–10 MATIC

- Buy MATIC on any exchange (Binance, Coinbase, Kraken).
- Withdraw to your **Bot Wallet address** on the **Polygon network**.
- Confirm you see the balance in MetaMask (switch to Polygon Mainnet).

> Polygon fees are very low (~$0.001–0.01 per transaction). 10 MATIC will last months of active trading.

### 4.4 Send USDC to the Bot Wallet

The bot trades with **USDC on Polygon** (the native USDC from Circle, not bridged).

USDC contract on Polygon: `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359`

**Option A — Bridge from Ethereum:**
- Use the [Polygon Bridge](https://wallet.polygon.technology/polygon/bridge) to move USDC from Ethereum mainnet to Polygon.

**Option B — Buy directly on Polygon:**
- Use a DEX like [Uniswap on Polygon](https://app.uniswap.org) or [QuickSwap](https://quickswap.exchange).
- Swap MATIC → USDC directly on Polygon — no bridging needed.

**Option C — CEX withdrawal:**
- On Binance / Coinbase / Kraken, withdraw USDC and select **Polygon** as the network.
- This sends USDC directly to Polygon — the cheapest and easiest method.

**Recommended starting capital:**

| Risk level | Starting USDC | Notes |
|------------|--------------|-------|
| Conservative | $100–$500 | Learn the system, low stakes |
| Moderate | $500–$2,000 | Meaningful P&L, manageable risk |
| Active | $2,000–$10,000 | Full strategy utilization |

### 4.5 Verify the Balance

**In MetaMask:** Switch to Polygon Mainnet and confirm both MATIC and USDC balances appear.

**Via the bot API:**

```bash
curl http://localhost:4000/api/status
# Look for "bankroll" in the response
```

**Update the bot's bankroll tracking** to match your actual deposit:

```bash
curl -X POST http://localhost:4000/api/bankroll \
  -H "Content-Type: application/json" \
  -d '{"amount": 1000}'
```

> The `bankroll` value is used by the risk manager to calculate position sizes (e.g., 6% max exposure means $60 max per trade on a $1,000 bankroll). Set it accurately.

### 4.6 Approve USDC on Polymarket

Before the bot can trade, your wallet must approve the Polymarket CTF Exchange contract to spend your USDC.

Visit [polymarket.com](https://polymarket.com) with your Bot Wallet connected in MetaMask, make a small deposit, and approve the contract when prompted. This is a one-time transaction.

Alternatively, approve programmatically:

```bash
# Verify your wallet address is correctly loaded
curl http://localhost:4000/api/status | grep -i address
```

---

## 5. Operating the Bot

### 5.1 Starting the Bot

**Via the dashboard:**

Open `http://localhost:3001` and click the green **Start Bot** button. The button turns red and shows "Stop Bot" when running.

**Via API:**

```bash
curl -X POST http://localhost:4000/api/start
```

Expected response:

```json
{
  "success": true,
  "message": "Bot started",
  "strategies": ["convergence", "momentum", "meanReversion"]
}
```

What happens on start:
1. Wallet auth is derived and sent to the Polymarket CLOB API
2. The market list is fetched (top 50 by 24h volume)
3. The main trading loop begins polling every 5 seconds
4. Each market is analyzed by all three strategies
5. Qualifying signals are checked by the risk manager before execution

### 5.2 Stopping the Bot

**Via the dashboard:** Click the red **Stop Bot** button.

**Via API:**

```bash
curl -X POST http://localhost:4000/api/stop
```

Expected response:

```json
{
  "success": true,
  "message": "Bot stopped",
  "cyclesCompleted": 1440,
  "openPositions": 2
}
```

> **Note:** Stopping the bot does NOT close open positions. The bot stops opening new trades but existing positions remain open on Polymarket. Review them manually at [polymarket.com](https://polymarket.com).

### 5.3 Monitoring

#### Dashboard panels

| Panel | What to watch |
|-------|--------------|
| **Status Panel** | Uptime, cycle count, markets tracked |
| **Daily P&L** | Should be trending positive over time |
| **Open Exposure** | Keep well below the 40% cap |
| **Win Rate** | Target ≥ 55% for profitability |
| **Activity Log** | Watch for cooldown activations and closed positions |
| **Next Window** | Shows nearest expiry market in the profitable zone |

#### API polling

```bash
# Quick status check
curl -s http://localhost:4000/api/status | python3 -m json.tool

# Watch live (every 5 seconds)
watch -n 5 "curl -s http://localhost:4000/api/status | python3 -m json.tool"

# Check trade history
curl -s http://localhost:4000/api/trades | python3 -m json.tool

# Risk metrics only
curl -s http://localhost:4000/api/risk | python3 -m json.tool
```

#### Key metrics to track daily

- **Win rate**: Should stay above 50%. If it drops below 45% for more than 2 days, review and tune.
- **Daily P&L trend**: A losing day is normal. Three consecutive losing days is a signal to stop and review.
- **Cooldown frequency**: Multiple cooldowns per day suggests the spread/liquidity thresholds need adjustment.
- **Open exposure**: Should never stay near the 40% cap for extended periods.

### 5.4 Adjusting Risk Parameters

Change values in your `.env` file and restart the backend. No code changes needed.

#### Reduce risk (conservative)

```env
MAX_EXPOSURE_PER_TRADE=0.04    # 4% per trade instead of 6%
DAILY_STOP_LOSS=0.03           # Stop at -3% daily instead of -5%
LOSING_STREAK_COOLDOWN=2       # Cooldown after 2 losses instead of 3
COOLDOWN_MINUTES=60            # Longer cooldown: 60 minutes
MIN_LIQUIDITY=20000            # Only trade more liquid markets
MAX_SPREAD=0.03                # Tighter spread requirement
```

#### Increase aggressiveness (experienced traders only)

```env
MAX_EXPOSURE_PER_TRADE=0.07    # 7% per trade
DAILY_STOP_LOSS=0.08           # Allow -8% before stopping
MIN_LIQUIDITY=5000             # Accept thinner markets
POLL_INTERVAL_MS=3000          # Scan faster (3 seconds)
```

#### After changing .env, restart:

```bash
# Local
npm start

# VPS with PM2
pm2 restart bot-engine
```

### 5.5 Updating Strategies

Each strategy is a self-contained module in `bot-engine/src/strategies/`. Their internal CONFIG objects control all behavior.

#### Tune Convergence Strategy

File: [src/strategies/convergence.js](bot-engine/src/strategies/convergence.js)

```js
const CONFIG = {
  minHoursToExpiry: 1,       // Ignore markets with < 1h left
  maxHoursToExpiry: 48,      // Ignore markets with > 48h left
  minDeviation: 0.08,        // Require 8% price deviation from expected
  maxEntrySpread: 0.03,      // Reject if spread > 3%
  minConfidence: 0.65,       // Only trade with ≥ 65% confidence score
}
```

**To trade closer to expiry:** lower `minHoursToExpiry` to `0.5`
**To require stronger signals:** raise `minDeviation` to `0.12`

#### Tune Momentum Strategy

File: [src/strategies/momentum.js](bot-engine/src/strategies/momentum.js)

```js
const CONFIG = {
  rawImbalanceThreshold: 0.25,   // Require 25% OB imbalance
  minPriceChange: 0.015,         // Require 1.5% recent price move
  momentumLookback: 3,           // Compare last 3 vs prior 3 ticks
}
```

**To trade smaller imbalances:** lower `rawImbalanceThreshold` to `0.15`
**To require stronger momentum:** raise `minPriceChange` to `0.03`

#### Tune Mean Reversion Strategy

File: [src/strategies/meanReversion.js](bot-engine/src/strategies/meanReversion.js)

```js
const CONFIG = {
  zScoreEntry: 2.0,       // Enter when price is 2 std devs from mean
  minHistoryLength: 10,   // Need at least 10 price samples
  emaPeriod: 8,           // EMA confirmation period
}
```

**To trade smaller deviations:** lower `zScoreEntry` to `1.5`
**To require more data before trading:** raise `minHistoryLength` to `20`

#### Disable a Strategy Entirely

In `botController.js`, remove a strategy name from the `STRATEGIES` array:

```js
const STRATEGIES = [
  { name: 'convergence', module: convergence, weight: 1.20 },
  // { name: 'momentum', module: momentum, weight: 1.00 },  // disabled
  { name: 'meanReversion', module: meanReversion, weight: 0.90 },
]
```

Restart the backend after any code change.

### 5.6 Common Situations and Responses

#### Bot is in cooldown frequently

The losing streak threshold is being hit often. Options:
- Raise `LOSING_STREAK_COOLDOWN` from 3 to 4
- Raise `MIN_LIQUIDITY` to require more liquid markets
- Lower `MAX_SPREAD` to require tighter markets

```bash
# Check how often cooldown activates
grep "Cooldown activated" bot-engine/logs/combined.log | wc -l
```

#### Daily stop-loss triggered

The bot hit its daily loss limit and stopped trading. This is the system working correctly.

1. Review the day's trades: `curl http://localhost:4000/api/trades`
2. Check what markets triggered losses
3. Restart after midnight (P&L resets automatically)
4. If losses are systematic, reduce `MAX_EXPOSURE_PER_TRADE`

#### No signals / bot is idle

The high-probability filter is rejecting all markets. Common causes:

- `MIN_LIQUIDITY` is too high for current market conditions → lower it
- `MAX_SPREAD` is too tight → raise it slightly
- No markets in the profitable expiry window → this is normal, wait

```bash
# Check how many markets are being tracked
curl -s http://localhost:4000/api/status | python3 -c "import sys,json; d=json.load(sys.stdin); print('Markets:', d.get('marketsTracked'))"
```

#### Backend crashes / unexpected exit

Check PM2 logs:

```bash
pm2 logs bot-engine --lines 50
```

Common causes:
- RPC endpoint is down → switch to a backup provider in `.env`
- Polymarket API rate limit → increase `POLL_INTERVAL_MS`
- Out of MATIC for gas → top up the bot wallet

Restart:

```bash
pm2 restart bot-engine
```

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────┐
│                    DAILY OPERATIONS                     │
├─────────────────────────────────────────────────────────┤
│  Start bot     →  POST /api/start  or dashboard button  │
│  Stop bot      →  POST /api/stop   or dashboard button  │
│  Check status  →  GET  /api/status                      │
│  View trades   →  GET  /api/trades                      │
│  Set bankroll  →  POST /api/bankroll  {"amount": 1000}  │
├─────────────────────────────────────────────────────────┤
│                    SERVICE URLS                         │
├─────────────────────────────────────────────────────────┤
│  Backend API   →  http://localhost:4000/api             │
│  Dashboard     →  http://localhost:3001                 │
│  Logs          →  bot-engine/logs/combined.log          │
├─────────────────────────────────────────────────────────┤
│                    PM2 COMMANDS (VPS)                   │
├─────────────────────────────────────────────────────────┤
│  pm2 status                  →  service health          │
│  pm2 logs bot-engine         →  stream logs             │
│  pm2 restart bot-engine      →  apply .env changes      │
│  pm2 stop bot-engine         →  stop without removing   │
└─────────────────────────────────────────────────────────┘
```

---

## Security Checklist

Before going live with real funds, verify every item:

- [ ] `.env` is listed in `.gitignore`
- [ ] No private key in any git commit (`git log -p | grep PRIVATE_KEY`)
- [ ] Bot wallet is a fresh address, separate from personal funds
- [ ] Starting capital is an amount you can afford to lose entirely
- [ ] Backend port 4000 is firewalled and not publicly exposed
- [ ] Dashboard `BACKEND_URL` points to HTTPS (in production)
- [ ] PM2 `pm2 save` and `pm2 startup` configured for auto-recovery
- [ ] Monitored at least one full trading day on paper/small funds before scaling up
- [ ] Daily stop-loss is set to a value that limits maximum daily loss to acceptable levels
- [ ] MATIC balance checked — enough for at least 30 days of gas fees
