//routes/walletRoutes.js
import express from 'express';
import {
  createWallet,
  getBalance,
  sendEth,
  getTransactionHistory,
  getWalletInfo,
  validateAddress,
  disconnectWallet
} from '../controllers/walletController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

// Wallet management
router.post('/create', createWallet);
router.get('/info', getWalletInfo);
router.get('/balance', getBalance);
router.delete('/disconnect', disconnectWallet);

// Transactions
router.post('/send', sendEth);
router.get('/transactions', getTransactionHistory);

// Utilities
router.get('/validate/:address', validateAddress);

export default router;