// controllers/walletController.js - Updated with notifications
import { web3 } from '../config/web3.js';
import Wallet from '../models/Wallet.js';
import Transaction from '../models/Transaction.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import notificationService from '../services/notificationService.js';

// Create wallet from private key
export const createWallet = async (req, res) => {
  try {
    let { privateKey } = req.body;
    
    if (!privateKey) {
      return res.status(400).json({ message: 'Private key is required' });
    }

    // Validate and format private key
    if (!privateKey.startsWith('0x')) {
      privateKey = '0x' + privateKey;
    }

    if (privateKey.length !== 66) {
      return res.status(400).json({ message: 'Invalid private key format. Must be 64 characters long, with or without 0x prefix' });
    }

    // Check if user already has a wallet
    const existingWallet = await Wallet.findOne({ userId: req.user._id });
    if (existingWallet) {
      return res.status(400).json({ message: 'Wallet already exists for this user' });
    }

    try {
      // Create account from private key
      const account = web3.eth.accounts.privateKeyToAccount(privateKey);
      
      // Check if wallet address already exists
      const existingAddress = await Wallet.findOne({ walletAddress: account.address });
      if (existingAddress) {
        return res.status(400).json({ message: 'Wallet address already registered' });
      }

      // Get initial balance
      const balanceWei = await web3.eth.getBalance(account.address);
      const balanceEth = web3.utils.fromWei(balanceWei, 'ether');

      // Create new wallet record
      const newWallet = new Wallet({
        userId: req.user._id,
        walletAddress: account.address,
        privateKey: privateKey,
        balance: balanceEth
      });

      await newWallet.save();

      // Return wallet info (without private key)
      res.status(201).json({
        message: 'Wallet created successfully',
        wallet: {
          id: newWallet._id,
          address: account.address,
          balance: balanceEth,
          network: 'ganache'
        }
      });

    } catch (web3Error) {
      return res.status(400).json({ message: 'Invalid private key', error: web3Error.message });
    }

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get wallet balance
export const getBalance = async (req, res) => {
  try {
    const wallet = await Wallet.findOne({ userId: req.user._id });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found. Please create a wallet first.' });
    }

    // Get balance from blockchain
    const balanceWei = await web3.eth.getBalance(wallet.walletAddress);
    const balanceEth = web3.utils.fromWei(balanceWei, 'ether');

    // Update stored balance
    wallet.balance = balanceEth;
    await wallet.save();

    res.json({
      address: wallet.walletAddress,
      balance: balanceEth,
      balanceWei: balanceWei.toString(),
      network: wallet.network,
      lastUpdated: new Date()
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get balance', error: error.message });
  }
};

// Send ETH to another address - UPDATED with notifications
export const sendEth = async (req, res) => {
  try {
    const { toAddress, amount, orderId } = req.body;

    // Validation
    if (!toAddress || !amount || !orderId) {
      return res.status(400).json({ message: 'Recipient address, amount, and orderId are required' });
    }

    if (isNaN(amount) || parseFloat(amount) <= 0) {
      return res.status(400).json({ message: 'Invalid amount. Must be a positive number' });
    }

    const wallet = await Wallet.findOne({ userId: req.user._id });
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found. Please create a wallet first.' });
    }

    // Validate Ethereum address
    if (!web3.utils.isAddress(toAddress)) {
      return res.status(400).json({ message: 'Invalid recipient address' });
    }

    // Check if sending to self
    if (toAddress.toLowerCase() === wallet.walletAddress.toLowerCase()) {
      return res.status(400).json({ message: 'Cannot send to your own address' });
    }

    // Get order and product details for notification
    const order = await Order.findById(orderId).populate('productId').populate('userId');
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Find the seller (owner of the product)
    const seller = await User.findById(order.productId.userId);
    if (!seller) {
      return res.status(404).json({ message: 'Seller not found' });
    }

    // Check current balance
    const balanceWei = await web3.eth.getBalance(wallet.walletAddress);
    const balanceEth = parseFloat(web3.utils.fromWei(balanceWei, 'ether'));
    const sendAmount = parseFloat(amount);

    if (sendAmount > balanceEth) {
      return res.status(400).json({ 
        message: 'Insufficient balance',
        available: balanceEth,
        required: sendAmount
      });
    }

    // Get gas price and estimate gas
    const gasPrice = await web3.eth.getGasPrice();
    const gasLimit = await web3.eth.estimateGas({
      from: wallet.walletAddress,
      to: toAddress,
      value: web3.utils.toWei(amount.toString(), 'ether')
    });

    // Calculate total cost including gas
    const gasCostWei = BigInt(gasPrice) * BigInt(gasLimit);
    const totalCostWei = BigInt(web3.utils.toWei(amount.toString(), 'ether')) + gasCostWei;
    const totalCostEth = parseFloat(web3.utils.fromWei(totalCostWei.toString(), 'ether'));

    if (balanceEth < totalCostEth) {
      return res.status(400).json({ 
        message: 'Insufficient balance for transaction and gas fees',
        totalRequired: totalCostEth,
        available: balanceEth,
        transactionAmount: sendAmount,
        estimatedGasFee: parseFloat(web3.utils.fromWei(gasCostWei.toString(), 'ether'))
      });
    }

    // Create transaction record
    const transaction = new Transaction({
      userId: req.user._id,
      walletId: wallet._id,
      fromAddress: wallet.walletAddress,
      toAddress: toAddress,
      amount: amount.toString(),
      gasPrice: gasPrice.toString(),
      gasLimit: gasLimit.toString(),
      status: 'pending',
      type: 'send',
      description: `Send ${amount} ETH to ${toAddress}`,
      productName: order.productId.name
    });

    await transaction.save();

    try {
      // Prepare transaction object
      const txObject = {
        from: wallet.walletAddress,
        to: toAddress,
        value: web3.utils.toWei(amount.toString(), 'ether'),
        gas: gasLimit,
        gasPrice: gasPrice,
        nonce: await web3.eth.getTransactionCount(wallet.walletAddress)
      };

      // Sign and send transaction
      const signedTx = await web3.eth.accounts.signTransaction(txObject, wallet.privateKey);
      const receipt = await web3.eth.sendSignedTransaction(signedTx.rawTransaction);

      // Update transaction record
      transaction.transactionHash = receipt.transactionHash;
      transaction.blockNumber = Number(receipt.blockNumber);
      transaction.gasUsed = receipt.gasUsed.toString();
      transaction.status = 'confirmed';
      await transaction.save();

      // Update order status to paid
      order.status = 'paid';
      await order.save();

      // 🔔 SEND NOTIFICATIONS FOR ORDER PAYMENT
      // Get order details for notifications
      const orderDetails = await Order.findById(order._id).populate('userId', 'first_name last_name').populate('productId', 'name userId');
      
      if (orderDetails) {
        // Notify student (buyer) that payment was received
        await notificationService.notifyOrderStatusUpdate(
          orderDetails.userId._id,
          {
            _id: orderDetails._id,
            productName: orderDetails.productId.name
          },
        );

        // Notify seller that they received payment
        if (orderDetails.productId.userId) {
          await notificationService.notifyEthTransfer(
            orderDetails.productId.userId,
            {
              amount: amount,
              productName: orderDetails.productId.name,
              transactionHash: receipt.transactionHash,
              orderId: orderDetails._id
            }
          );
        }
      }

      // Update wallet balance
      const newBalanceWei = await web3.eth.getBalance(wallet.walletAddress);
      wallet.balance = web3.utils.fromWei(newBalanceWei, 'ether');
      await wallet.save();

      // Create transaction for receiver
      const receiverWallet = await Wallet.findOne({ walletAddress: toAddress });
      if (receiverWallet) {
        const receiverTransaction = new Transaction({
          userId: receiverWallet.userId,
          walletId: receiverWallet._id,
          fromAddress: wallet.walletAddress,
          toAddress: toAddress,
          amount: amount.toString(),
          gasPrice: gasPrice.toString(),
          gasLimit: gasLimit.toString(),
          transactionHash: receipt.transactionHash,
          blockNumber: Number(receipt.blockNumber),
          gasUsed: receipt.gasUsed.toString(),
          status: 'confirmed',
          type: 'receive',
          description: `Receive ${amount} ETH from ${wallet.walletAddress}`,
          productName: order.productId.name
        });
        await receiverTransaction.save();
      }

      // 🔔 SEND NOTIFICATION TO SELLER
      await notificationService.notifyEthTransfer(seller._id, {
        amount: amount,
        productName: order.productId.name,
        transactionHash: receipt.transactionHash,
        orderId: order._id
      });

      // Send notification to buyer about order status
      await notificationService.notifyOrderStatusUpdate(
        order.userId._id, 
        {
          _id: order._id,
          productName: order.productId.name
        }, 
        'paid'
      );

      res.json({
        message: 'Transaction sent successfully',
        transaction: {
          hash: receipt.transactionHash,
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          from: wallet.walletAddress,
          to: toAddress,
          amount: amount,
          status: 'confirmed'
        },
        newBalance: wallet.balance
      });

    } catch (txError) {
      // Update transaction status to failed
      transaction.status = 'failed';
      await transaction.save();
      
      throw txError;
    }

  } catch (error) {
    res.status(500).json({ 
      message: 'Transaction failed', 
      error: error.message,
      code: error.code || 'TRANSACTION_ERROR'
    });
  }
};

// Get transaction history
export const getTransactionHistory = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    
    const wallet = await Wallet.findOne({ userId: req.user._id });
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    const skip = (page - 1) * limit;

    const transactions = await Transaction.find({
      userId: req.user._id
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .lean();

    const totalTransactions = await Transaction.countDocuments({
      userId: req.user._id
    });

    res.json({
      address: wallet.walletAddress,
      transactions: transactions,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalTransactions / limit),
        totalTransactions: totalTransactions,
        hasNext: skip + transactions.length < totalTransactions,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get transaction history', error: error.message });
  }
};

// Get wallet info
export const getWalletInfo = async (req, res) => {
  try {
    const wallet = await Wallet.findOne({ userId: req.user._id });
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    // Get latest balance from blockchain
    const balanceWei = await web3.eth.getBalance(wallet.walletAddress);
    const balanceEth = web3.utils.fromWei(balanceWei, 'ether');

    // Update stored balance
    wallet.balance = balanceEth;
    await wallet.save();

    // Get transaction count
    const transactionCount = await Transaction.countDocuments({ userId: req.user._id });

    // Get network info
    const networkId = await web3.eth.net.getId();
    const gasPrice = await web3.eth.getGasPrice();

    res.json({
      wallet: {
        id: wallet._id,
        address: wallet.walletAddress,
        balance: balanceEth,
        balanceWei: balanceWei.toString(),
        network: wallet.network,
        isActive: wallet.isActive,
        createdAt: wallet.createdAt
      },
      networkInfo: {
        networkId: networkId.toString(),
        currentGasPrice: web3.utils.fromWei(gasPrice, 'gwei') + ' Gwei'
      },
      stats: {
        totalTransactions: transactionCount
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get wallet info', error: error.message });
  }
};

// Validate address
export const validateAddress = async (req, res) => {
  try {
    const { address } = req.params;
    
    const isValid = web3.utils.isAddress(address);
    
    if (isValid) {
      // Get balance for the address
      const balanceWei = await web3.eth.getBalance(address);
      const balanceEth = web3.utils.fromWei(balanceWei, 'ether');
      
      res.json({
        address: address,
        isValid: true,
        balance: balanceEth
      });
    } else {
      res.json({
        address: address,
        isValid: false,
        message: 'Invalid Ethereum address'
      });
    }
  } catch (error) {
    res.status(500).json({ message: 'Failed to validate address', error: error.message });
  }
};

// Disconnect wallet (remove wallet address from user)
export const disconnectWallet = async (req, res) => {
  try {
    const userId = req.user._id;
    
    // Find user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete the wallet document associated with this user (if any)
    const deletedWallet = await Wallet.findOneAndDelete({ userId: userId });

    // Remove wallet address reference from user and save
    user.walletAddress = undefined;
    await user.save();

    res.json({ 
      message: 'Wallet disconnected successfully',
      deletedWalletAddress: deletedWallet ? deletedWallet.walletAddress : null
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to disconnect wallet', error: error.message });
  }
};