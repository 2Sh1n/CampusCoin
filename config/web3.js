import Web3 from 'web3';
import dotenv from 'dotenv';

dotenv.config();

const networks = {
  ganache: process.env.GANACHE_URL || 'http://127.0.0.1:7545',
  mainnet: `https://mainnet.infura.io/v3/${process.env.INFURA_PROJECT_ID}`
};

// Default to Ganache for development
const currentNetwork = process.env.NETWORK || 'ganache';
const web3 = new Web3(networks[currentNetwork]);

// Test connection
const testConnection = async () => {
  try {
    const isConnected = await web3.eth.net.isListening();
    console.log(`Web3 connected to ${currentNetwork}:`, isConnected);
    
    // Get network ID
    const networkId = await web3.eth.net.getId();
    console.log('Network ID:', networkId);
    
    return isConnected;
  } catch (error) {
    process.stderr.write(`Web3 connection failed: ${error.message}\n`);
    return false;
  }
};

export { web3, networks, currentNetwork, testConnection };