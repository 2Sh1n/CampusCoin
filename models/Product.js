// models/Product.js
import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  walletAddress:{
    type: String,
    ref:"Wallet"
  },
  price: {
    type: Number,
    required: true,
  },
  price_eth:{
  type:Number
  },
  category: {
    type: String,
    enum: ['CLOTHING', 'FOOD', 'BOOKS', 'STATIONARY'],
    required: true,
  },
  stockQuantity: {
    type: Number,
    required: true,
    min: 0,
  },
  image: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
}, { timestamps: true });

const Product = mongoose.model('Product', productSchema);

export default Product;