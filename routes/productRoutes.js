// routes/productRoutes.js
import express from 'express';
import { 
  addProduct, 
  editProduct, 
  deleteProduct, 
  getProductsByOwner, 
  getAllProducts, 
  getAllOrders, 
  getDashboardStats, 
  createOrder, 
  getRecentSales,
  getImage,
  getUserOrders,
  cancelOrder
} from '../controllers/productController.js';
import protect, { adminProtect } from '../middleware/authMiddleware.js';
import upload from '../middleware/upload.js';

const router = express.Router();

router.post('/add', protect, upload.single('image'), addProduct);
router.put('/:id', protect, upload.single('image'), editProduct);
router.delete('/:id', protect, deleteProduct);
router.get('/product_list', protect, getProductsByOwner);
router.get('/all_products', protect, getAllProducts);
router.get('/all_orders', protect, adminProtect, getAllOrders);
router.get('/dashboard', protect, getDashboardStats);
router.post('/order', protect, createOrder);
router.put('/cancel_order/:id', protect, adminProtect, cancelOrder);
router.get('/recent_sales', protect, getRecentSales);
router.get('/image/:id', getImage);
router.get("/my-orders", protect, getUserOrders);

export default router;