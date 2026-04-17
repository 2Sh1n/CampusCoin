// controllers/productController.js - Key functions updated with notifications
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';
import { getGfs } from '../config/gridfs.js';
import { Readable } from 'stream';
import mongoose from 'mongoose';
import notificationService from '../services/notificationService.js';

// ... (keep all your existing functions: uploadToGridFS, addProduct, editProduct, deleteProduct, getImage, getProductsByOwner, getAllProducts, getAllOrders, getDashboardStats, getRecentSales)

// CREATE ORDER - UPDATED with notifications
export const createOrder = async (req, res) => {
  try {
    const { productId, quantity } = req.body;

    // Validate input
    if (!productId || quantity === undefined || quantity < 1) {
      return res.status(400).json({ message: 'Product ID and valid quantity are required' });
    }

    // Check if product exists
    const product = await Product.findOne({ _id: productId });
    if (!product) {
      return res.status(404).json({ message: 'Product not found or not authorized' });
    }

    // Check stock availability
    if (product.stockQuantity < quantity) {
      return res.status(400).json({ message: 'Insufficient stock' });
    }

    const buyer = await User.findById(req.user._id);
    const seller = await User.findById(product.userId);

    if (!buyer || !seller) {
      return res.status(404).json({ message: 'Buyer or seller not found' });
    }

    const totalPrice = product.price * quantity;
    const conversionRate = 0.000022;
    const price_eth = totalPrice * conversionRate;

    if (buyer.role === 'student') {
      if (buyer.balance < totalPrice) {
        return res.status(400).json({ message: 'Insufficient virtual balance' });
      }
      buyer.balance -= totalPrice;
      await buyer.save();

      // Create order
      const order = new Order({
        userId: req.user._id,
        productId,
        quantity,
        totalPrice,
        price_eth,
        status: 'pending',
        walletAddress: product.walletAddress,
        buyerFullName: buyer.fullname
      });
      await order.save();

      // Update stock quantity
      product.stockQuantity -= quantity;
      await product.save();

      // 🔔 SEND NOTIFICATION TO ADMINS ABOUT NEW ORDER
      await notificationService.notifyNewOrder({
        _id: order._id,
        productName: product.name,
        quantity: quantity,
        totalPrice: totalPrice,
        price_eth: price_eth,
        buyerName: `${buyer.first_name} ${buyer.last_name}`
      });
 // 🔔 SEND NOTIFICATION TO SELLER ABOUT NEW ORDER
 const { notifyNewOrderToSeller } = await import('../config/socket.js');
 await notifyNewOrderToSeller(product.userId, {
   _id: order._id,
   productName: product.name,
   quantity: quantity,
   totalPrice: totalPrice,
   price_eth: price_eth,
   buyerName: `${buyer.first_name} ${buyer.last_name}`,
   buyerId: buyer._id
 });
      // 🔔 SEND ORDER CONFIRMATION TO BUYER
      await notificationService.createNotification(
        buyer._id,
        'order_created',
        '🛒 Order Created Successfully!',
        `Your order for ${quantity}x "${product.name}" has been placed. Total: ${totalPrice} coins`,
        {
          orderId: order._id,
          productName: product.name,
          quantity: quantity,
          totalPrice: totalPrice,
          status: 'pending'
        }
      );

      res.status(201).json({ message: 'Order created successfully', order });

    } else { // For non-student buyers
      const buyerWallet = await Wallet.findOne({ userId: req.user._id });
      const sellerWallet = await Wallet.findOne({ userId: product.userId });

      if (!buyerWallet || !sellerWallet) {
        return res.status(404).json({ message: 'Buyer or seller wallet not found' });
      }

      const buyerBalance = parseFloat(buyerWallet.balance);

      if (buyerBalance < totalPrice) {
        return res.status(400).json({ message: 'Insufficient wallet balance' });
      }

      buyerWallet.balance = (buyerBalance - totalPrice).toString();
      await buyerWallet.save();

      // Create order
      const order = new Order({
        userId: req.user._id,
        productId,
        quantity,
        totalPrice,
        price_eth,
        status: 'pending',
        sellerWalletAddress: product.walletAddress,
        buyerFullName: buyer.fullname
      });
      await order.save();

      // Update stock quantity
      product.stockQuantity -= quantity;
      await product.save();

      // 🔔 SEND NOTIFICATION TO ADMINS ABOUT NEW ORDER
      await notificationService.notifyNewOrder({
        _id: order._id,
        productName: product.name,
        quantity: quantity,
        totalPrice: totalPrice,
        price_eth: price_eth,
        buyerName: `${buyer.first_name} ${buyer.last_name}`
      });

      // 🔔 SEND ORDER CONFIRMATION TO BUYER
      await notificationService.createNotification(
        buyer._id,
        'order_created',
        '🛒 Order Created Successfully!',
        `Your order for ${quantity}x "${product.name}" has been placed. Total: ${totalPrice} coins`,
        {
          orderId: order._id,
          productName: product.name,
          quantity: quantity,
          totalPrice: totalPrice,
          status: 'pending'
        }
      );

      res.status(201).json({ message: 'Order created successfully', order });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// CANCEL ORDER - UPDATED with notifications
export const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params; // order id

    // Only admins can cancel
    if (req.user.role !== "admin" && req.user.role !== "superadmin") {
      return res.status(403).json({ message: "Forbidden: Admins only" });
    }

    const order = await Order.findById(id).populate('productId');
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (order.status === "cancelled") {
      return res.status(400).json({ message: "Order already cancelled" });
    }

    const user = await User.findById(order.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const product = await Product.findById(order.productId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Refund the total price
    user.balance += order.totalPrice;
    await user.save();

    // Restore product stock
    product.stockQuantity += order.quantity;
    await product.save();

    // Update order status
    order.status = "cancelled";
    await order.save();

    // 🔔 SEND CANCELLATION NOTIFICATION TO BUYER
    await notificationService.notifyOrderStatusUpdate(
      user._id,
      {
        _id: order._id,
        productName: order.productId.name
      },
      'cancelled'
    );

    // 🔔 SEND REFUND NOTIFICATION TO BUYER
    await notificationService.createNotification(
      user._id,
      'order_refund',
      '💰 Order Refund Processed',
      `Your order for "${order.productId.name}" has been cancelled and ${order.totalPrice} coins have been refunded to your account.`,
      {
        orderId: order._id,
        productName: order.productId.name,
        refundAmount: order.totalPrice,
        newBalance: user.balance
      }
    );

    res.status(200).json({
      message: "Order cancelled successfully, balance refunded, stock restored",
      order,
      refundedAmount: order.totalPrice,
      newBalance: user.balance,
      restoredStock: product.stockQuantity,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ... (keep all your other existing functions: getUserOrders, getRecentSales, etc.)

const uploadToGridFS = (file) => {
  return new Promise((resolve, reject) => {
    const gfs = getGfs();
    if (!gfs) {
      return reject(new Error('GridFS is not initialized'));
    }
    const { originalname, buffer } = file;

    const readableStream = new Readable();
    readableStream.push(buffer);
    readableStream.push(null);

    const uploadStream = gfs.openUploadStream(originalname);
    readableStream.pipe(uploadStream);

    uploadStream.on('error', (error) => {
      reject(error);
    });

    uploadStream.on('finish', () => {
      resolve({ _id: uploadStream.id, filename: uploadStream.filename });
    });
  });
};

// Add Product
export const addProduct = async (req, res) => {
  try {
    const { name, description, price, category, stockQuantity } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: 'Image is required' });
    }

    const file = await uploadToGridFS(req.file);

    const wallet = await Wallet.findOne({ userId: req.user._id });
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    const price_eth = price * stockQuantity;

    const newProduct = new Product({
      name,
      description,
      price,
      category,
      stockQuantity,
      image: file._id,
      userId: req.user._id,
      walletAddress: wallet.walletAddress,
      price_eth,
    });
    await newProduct.save();
    res.status(201).json({ message: 'Product added successfully', product: newProduct });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Edit Product
export const editProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };

    if (req.file) {
      const file = await uploadToGridFS(req.file);
      updateData.image = file._id;

      // Delete the old image
      const product = await Product.findById(id);
      if (product && product.image) {
        const gfs = getGfs();
        if (gfs) {
          gfs.delete(new mongoose.Types.ObjectId(product.image));
        }
      }
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
    if (!updatedProduct) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.status(200).json({ message: 'Product updated successfully', product: updatedProduct });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Delete Product
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Delete the image from GridFS
    if (product.image) {
      const gfs = getGfs();
      if (gfs) {
        gfs.delete(new mongoose.Types.ObjectId(product.image));
      }
    }

    await Product.findByIdAndDelete(id);

    res.status(200).json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get Image
export const getImage = async (req, res) => {
  try {
    const gfs = getGfs();
    if (!gfs) {
      return res.status(500).json({ message: 'GridFS is not initialized' });
    }
    const file = await gfs.find({ _id: new mongoose.Types.ObjectId(req.params.id) }).toArray();
    if (!file || file.length === 0) {
      return res.status(404).json({ message: 'Image not found' });
    }

    const readStream = gfs.openDownloadStream(file[0]._id);
    readStream.pipe(res);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get Products by Owner
export const getProductsByOwner = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = 9; 
    const skip = (page - 1) * limit;

    const [products, totalProducts] = await Promise.all([
      Product.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Product.countDocuments({ userId: req.user._id })
    ]);

    res.status(200).json({
      products,
      totalProducts,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalProducts / limit),
        hasNext: skip + products.length < totalProducts,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get All Products (from all sellers)  
export const getAllProducts = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = 9; 
    const skip = (page - 1) * limit;

    const [products, totalProducts] = await Promise.all([
      Product.find()
        .sort({ createdAt: -1 }) // latest products first
        .skip(skip)
        .limit(limit),
      Product.countDocuments()
    ]);

    res.status(200).json({
      products,
      totalProducts,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalProducts / limit),
        hasNext: skip + products.length < totalProducts,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get All Orders
export const getAllOrders = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = 10;
    const skip = (page - 1) * limit;

    // Filtering logic
    const search = req.query.search ? req.query.search.trim() : '';
    const status = req.query.status;
    const filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (search) {
      // Search by buyerFullName, rewardTitle (regex), and _id (if valid ObjectId)
      const orFilters = [
        { buyerFullName: { $regex: search, $options: 'i' } },
        { rewardTitle: { $regex: search, $options: 'i' } }
      ];
      // Only add _id search if search is a valid ObjectId
      if (mongoose.Types.ObjectId.isValid(search)) {
        orFilters.push({ _id: mongoose.Types.ObjectId(search) });
      }
      filter.$or = orFilters;
    }

    const [orders, totalOrders] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(filter)
    ]);

    res.status(200).json({
      orders,
      totalOrders,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalOrders / limit),
        hasNext: skip + orders.length < totalOrders,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get Orders by Logged-in User
export const getUserOrders = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = 10;
    const skip = (page - 1) * limit;

    const [orders, totalOrders] = await Promise.all([
      Order.find({ userId: req.user._id })
        .populate('productId', 'name price')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments({ userId: req.user._id })
    ]);

    res.status(200).json({
      orders,
      totalOrders,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalOrders / limit),
        hasNext: skip + orders.length < totalOrders,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const sellerProducts = await Product.find({ userId });

    if (sellerProducts.length === 0) {
      return res.status(200).json({
        totalProducts: 0,
        totalSales: 0,
        salesCount: 0,
        avgOrder: 0,
        monthlySales: [],
        salesByCategory: {},
      });
    }

    const productIds = sellerProducts.map(p => p._id);
    const orders = await Order.find({ productId: { $in: productIds } });
    const paidOrders = orders.filter(order => order.status === "paid");

    const totalProducts = sellerProducts.length;
    const totalSales = paidOrders.reduce((sum, order) => sum + (order.price_eth || 0), 0);
    const salesCount = paidOrders.reduce((sum, order) => sum + (order.quantity || 0), 0);
    const avgOrder = paidOrders.length > 0 ? totalSales / paidOrders.length : 0;

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];


    // GROUP ORDERS BY YEAR + MONTH
    const monthlyData = {};

    for (const order of paidOrders) {
      const updatedAt = new Date(order.updatedAt);
      const year = updatedAt.getFullYear();
      const monthIndex = updatedAt.getMonth();
      const monthName = monthNames[monthIndex];
      const eth = order.price_eth || 0;
      const qty = order.quantity || 0;

      const key = `${year}-${monthIndex}`;
      if (!monthlyData[key]) {
        monthlyData[key] = { year, month: monthName, totalETH: 0, totalProducts: 0 };
      }
      monthlyData[key].totalETH += eth;
      monthlyData[key].totalProducts += qty;
    }

    // Find all distinct years
    const years = [...new Set(Object.values(monthlyData).map(d => d.year))];

    // Ensure all 12 months exist
    const monthlySales = [];
    for (const year of years.sort()) {
      for (let i = 0; i < 12; i++) {
        const monthName = monthNames[i];
        const key = `${year}-${i}`;
        const data = monthlyData[key] || { totalETH: 0, totalProducts: 0 };
        monthlySales.push({
          year,
          month: monthName,
          totalETH: parseFloat(data.totalETH.toFixed(6)),
          totalProducts: data.totalProducts,
        });
      }
    }

    // SALES BY CATEGORY (PER YEAR)
    const categoryData = {};

    for (const order of paidOrders) {
      const updatedAt = new Date(order.updatedAt);
      const year = updatedAt.getFullYear();

      const product = sellerProducts.find(p => p._id.toString() === order.productId.toString());
      if (!product) continue;

      const category = product.category || "OTHERS";
      const productName = product.name;
      const eth = order.price_eth || 0;
      const qty = order.quantity || 0;

      // Create category bucket per year
      if (!categoryData[year]) categoryData[year] = {};
      if (!categoryData[year][category]) {
        categoryData[year][category] = {
          totalSold: 0,
          totalETH: 0,
          bestSeller: { name: productName, sold: 0 },
          productSales: {},
        };
      }

      categoryData[year][category].totalSold += qty;
      categoryData[year][category].totalETH += eth;

      if (!categoryData[year][category].productSales[productName]) {
        categoryData[year][category].productSales[productName] = 0;
      }
      categoryData[year][category].productSales[productName] += qty;
    }

    // Compute best sellers per year/category
    for (const year in categoryData) {
      for (const category in categoryData[year]) {
        const products = categoryData[year][category].productSales;
        const bestProduct = Object.keys(products).reduce(
          (a, b) => (products[a] > products[b] ? a : b),
          Object.keys(products)[0]
        );
        categoryData[year][category].bestSeller = {
          name: bestProduct || "N/A",
          sold: products[bestProduct] || 0,
        };
        categoryData[year][category].totalETH = parseFloat(categoryData[year][category].totalETH.toFixed(6));
        delete categoryData[year][category].productSales;
      }
    }

    res.status(200).json({
      totalProducts,
      totalSales: parseFloat(totalSales.toFixed(6)),
      salesCount,
      avgOrder: parseFloat(avgOrder.toFixed(6)),
      monthlySales,
      salesByCategory: categoryData,
    });

  } catch (error) {
    console.error("Dashboard Stats Error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};


export const getRecentSales = async (req, res) => {
  try {
    const sellerProducts = await Product.find({ userId: req.user._id });
    const productIds = sellerProducts.map(p => p._id);

    const recentSales = await Order.find({ productId: { $in: productIds } })
      .populate('userId', 'fullname')
      .populate('productId', 'name')
      .sort({ createdAt: -1 })
      .limit(5); // Limit to 5 recent sales (adjust as needed)

    const salesData = recentSales.map(order => ({
      product: order.productId.name,
      student: order.userId.fullname,
      date: order.createdAt.toLocaleString('en-US', { timeZone: 'UTC' }), // Format date
      amount: order.totalPrice,
    }));

    res.status(200).json({ sales: salesData });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};