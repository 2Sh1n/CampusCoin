
// config/socket.js - Updated notification functions
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

let io;

// Store user socket mappings: userId -> Set of socketIds
const userSockets = new Map();

export const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  // Socket authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password -resetCode -verificationCode');
      
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      socket.userId = user._id.toString();
      socket.userRole = user.role;
      socket.user = user;
      
      next();
    } catch (error) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User ${socket.user.fullname} (${socket.userRole}) connected:`, socket.id);
    
    // Store user socket mapping as a Set of socket IDs
    if (!userSockets.has(socket.userId)) {
      userSockets.set(socket.userId, new Set());
    }
    userSockets.get(socket.userId).add(socket.id);

    // Join role-based rooms
    socket.join(socket.userRole);
    socket.join(`user_${socket.userId}`);

    // Send welcome message with user info
    socket.emit('connected', {
      message: 'Connected successfully',
      user: {
        id: socket.userId,
        role: socket.userRole,
        fullname: socket.user.fullname
      }
    });

    // Handle manual notification reading
    socket.on('markNotificationRead', () => {
      // Optional hook for future analytics
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      const sockets = userSockets.get(socket.userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(socket.userId);
        }
      }
    });
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized');
  }
  return io;
};

// Notification functions
export const sendNotificationToUser = (userId, notification) => {
  if (!io) return;
  io.to(`user_${userId}`).emit('new_notification', notification);
};

export const sendNotificationToRole = (role, notification) => {
  if (!io) return;
  io.to(role).emit('new_notification', notification);
};

export const sendNotificationToAllUsers = (notification) => {
  if (!io) return;
  io.emit('new_notification', notification);
};

// ✅ FIXED: Order notifications with proper targeting
export const notifyOrderSuccess = async (studentId, orderData) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'order_status',
    title: '✅ Order Successful!',
    message: `You have successfully ordered ${orderData.quantity}x "${orderData.productName}" for ${orderData.totalPrice} coins`,
    data: {
      orderId: orderData._id,
      productId: orderData.productId,
      productName: orderData.productName,
      quantity: orderData.quantity,
      totalPrice: orderData.totalPrice,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false,
    category: 'order',
    priority: 'medium'
  };

  // Save notification for STUDENT only
  try {
    await createNotification(
      studentId, 
      'order_status', 
      notification.title, 
      notification.message, 
      notification.data
    );
  } catch (error) {
    return null;
  }
  
  sendNotificationToUser(studentId, notification);
};

export const notifyNewOrderToAdmins = async (orderData) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'new_order',
    title: '📦 New Order Received!',
    message: `${orderData.buyerName} ordered ${orderData.quantity}x "${orderData.productName}" - Total: ${orderData.totalPrice} coins`,
    data: {
      orderId: orderData._id,
      productName: orderData.productName,
      quantity: orderData.quantity,
      totalPrice: orderData.totalPrice,
      buyerName: orderData.buyerName,
      buyerId: orderData.buyerId,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false,
    category: 'order',
    priority: 'high'
  };

  // Save notification for ALL ADMINS and SUPERADMINS only
  try {
    const User = (await import('../models/User.js')).default;
    const admins = await User.find({ 
      role: { $in: ['admin', 'superadmin'] }, 
      accountStatus: 'approved' 
    }).select('_id');
    
    const notificationPromises = admins.map(admin => 
      createNotification(
        admin._id, 
        'new_order', 
        notification.title, 
        notification.message, 
        notification.data
      )
    );
    
    await Promise.all(notificationPromises);
  } catch (error) {
    return null;
  }
  
  sendNotificationToRole('admin', notification);
  sendNotificationToRole('superadmin', notification);
};

export const notifyNewOrderToSeller = async (sellerId, orderData) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'new_order',
    title: '📦 New Order Received!',
    message: `${orderData.buyerName} ordered ${orderData.quantity}x "${orderData.productName}" - Total: ${orderData.totalPrice} coins`,
    data: {
      orderId: orderData._id,
      productName: orderData.productName,
      quantity: orderData.quantity,
      totalPrice: orderData.totalPrice,
      buyerName: orderData.buyerName,
      buyerId: orderData.buyerId,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false,
    category: 'order',
    priority: 'high'
  };

  // Save notification for SELLER only
  try {
    await createNotification(
      sellerId, 
      'new_order', 
      notification.title, 
      notification.message, 
      notification.data
    );
  } catch (error) {
    return null;
  }
  
  sendNotificationToUser(sellerId, notification);
};

// ✅ FIXED: Event notifications with proper targeting
export const notifyEventRegistrationSuccess = async (studentId, eventData) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'event_reminder',
    title: '🎉 Event Registration Confirmed!',
    message: `You have successfully registered for "${eventData.title}" on ${eventData.date}`,
    data: {
      eventId: eventData._id,
      title: eventData.title,
      date: eventData.date,
      location: eventData.location,
      reward: eventData.reward,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false,
    category: 'event',
    priority: 'medium'
  };

  // Save notification for STUDENT only
  try {
    await createNotification(
      studentId, 
      'event_reminder', 
      notification.title, 
      notification.message, 
      notification.data
    );
  } catch (error) {
    return null;
  }
  
  sendNotificationToUser(studentId, notification);
};

export const notifyStudentJoinedEvent = async (eventData, studentName) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'new_event',
    title: '👥 Student Joined Event!',
    message: `${studentName} joined "${eventData.title}"`,
    data: {
      eventId: eventData._id,
      title: eventData.title,
      studentName: studentName,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false,
    category: 'event',
    priority: 'medium'
  };

  // Save notification for ALL ADMINS only
  try {
    const User = (await import('../models/User.js')).default;
    const admins = await User.find({ 
      role: { $in: ['admin', 'superadmin'] }, 
      accountStatus: 'approved' 
    }).select('_id');
    
    const notificationPromises = admins.map(admin => 
      createNotification(
        admin._id, 
        'new_event', 
        notification.title, 
        notification.message, 
        notification.data
      )
    );
    
    await Promise.all(notificationPromises);
  } catch (error) {
    return null;
  }
  
  sendNotificationToRole('admin', notification);
  sendNotificationToRole('superadmin', notification);
};

// Keep existing functions for other notifications
export const notifyEthTransfer = async (sellerId, data) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'eth_received',
    title: '💰 Payment Received!',
    message: `You received ${data.amount} ETH for "${data.productName}"`,
    data: {
      amount: data.amount,
      productName: data.productName,
      transactionHash: data.transactionHash,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false
  };
  
  // Save to database
  try {
    await createNotification(
      sellerId, 
      'eth_received', 
      notification.title, 
      notification.message, 
      notification.data
    );
  } catch (error) {
    return null;
  }
  
  sendNotificationToUser(sellerId, notification);
};

export const notifyNewEvent = async (eventData) => {
  // Import here to avoid circular dependency
  const { createNotification } = await import('../controllers/notificationController.js');
  
  const notification = {
    id: Date.now(),
    type: 'new_event',
    title: '🎉 New Event Created!',
    message: `"${eventData.title}" - Earn ${eventData.reward} coins!`,
    data: {
      eventId: eventData._id,
      title: eventData.title,
      date: eventData.date,
      reward: eventData.reward,
      location: eventData.location,
      timestamp: new Date()
    },
    timestamp: new Date(),
    read: false
  };

  // Save notification for all students
  try {
    const User = (await import('../models/User.js')).default;
    const students = await User.find({ role: 'student', accountStatus: 'approved' }).select('_id');
    
    const notificationPromises = students.map(student => 
      createNotification(
        student._id, 
        'new_event', 
        notification.title, 
        notification.message, 
        notification.data
      )
    );
    
    await Promise.all(notificationPromises);
  } catch (error) {
    return null;
  }
  
  sendNotificationToRole('student', notification);
};
