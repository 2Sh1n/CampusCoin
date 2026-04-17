// models/Order.js
import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  buyerFullName: {
    type: String,
    required: true,
  },
  walletAddress:{
    type: String,
    ref: 'Wallet'
  },
  quantity: {
    type: Number,
    required: true,
  },
  totalPrice: {
    type: Number,
    required: true,
  },
  price_eth:{
    type:Number
    },
  status: {
    type: String,
    enum: ['paid', 'cancelled', 'pending'],
    default: 'unpaid',
    },    
}, { timestamps: true });

const Order = mongoose.model('Order', orderSchema);

export default Order;
