import dotenv from 'dotenv';
import express from 'express';
import { createServer } from 'http';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import walletRoutes from './routes/walletRoutes.js'
import { testConnection } from './config/web3.js';
import eventRoutes from './routes/eventRoutes.js'
import cors from 'cors';
import { initGridFS } from './config/gridfs.js';
import userRoutes from './routes/userRoutes.js';
import validationRoutes from './routes/validationRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { initializeSocket } from './config/socket.js';
import adminDashboardRoutes from './routes/adminDashboardRoutes.js';

dotenv.config();
const app = express();

// Create HTTP server
const server = createServer(app);

// Custom logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  res.on('finish', () => {
    console.log(`${req.method} ${req.url} ${res.statusCode}`);
  });
  next();
});

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cors({ origin: '*' }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/users', userRoutes);
app.use('/api/validation', validationRoutes); 
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin-dashboard', adminDashboardRoutes);

// Test Web3 connection
testConnection();

// DB + Server
connectDB().then(() => {
  initGridFS();
  
  // Initialize Socket.io
  initializeSocket(server);
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => {
  });
});