const { ethers } = require('ethers');
const { PRIVATE_KEY, RPC_URL } = require('../config/env');
const logger = require('../services/logger');

let _provider = null;
let _wallet = null;

function getProvider() {
  if (!_provider) {
    _provider = new ethers.providers.JsonRpcProvider(RPC_URL);
  }
  return _provider;
}

function getWallet() {
  if (!_wallet) {
    const provider = getProvider();
    _wallet = new ethers.Wallet(PRIVATE_KEY, provider);
    logger.info(`Wallet initialized`, { address: _wallet.address });
  }
  return _wallet;
}

async function getBalance() {
  const wallet = getWallet();
  const balance = await wallet.getBalance();
  return parseFloat(ethers.utils.formatEther(balance));
}

async function signMessage(message) {
  return getWallet().signMessage(message);
}

async function signTypedData(domain, types, value) {
  return getWallet()._signTypedData(domain, types, value);
}

module.exports = {
  getWallet,
  getProvider,
  getBalance,
  signMessage,
  signTypedData,
};
