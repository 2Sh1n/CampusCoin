// services/notificationService.js
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { sendNotificationToUser, sendNotificationToRole } from '../config/socket.js';
import { getNotificationTemplate, formatNotificationMessage } from './notificationTemplates.js';

class NotificationService {
  // Create and save notification to database
  async createNotification(userId, type, title, message, data = {}, options = {}) {
    try {
      // Get template for this notification type
      const template = getNotificationTemplate(type);
      const formatted = formatNotificationMessage(template, { title, message, ...data });

      const notification = new Notification({
        userId,
        type,
        title: formatted.title,
        message: formatted.message,
        data,
        category: options.category || template.category,
        priority: options.priority || template.priority,
        isImportant: options.isImportant || false,
        actionUrl: options.actionUrl || formatted.actionUrl,
        actionText: options.actionText || formatted.actionText,
        icon: options.icon || template.icon,
        color: options.color || template.color,
        tags: options.tags || template.tags,
        expiresAt: options.expiresAt,
        scheduledFor: options.scheduledFor
      });

      await notification.save();

      return notification;
    } catch (error) {
      throw error;
    }
  }

  // Create notification for multiple users
  async createBulkNotifications(userIds, type, title, message, data = {}) {
    try {
      const notifications = userIds.map(userId => ({
        userId,
        type,
        title,
        message,
        data
      }));

      const savedNotifications = await Notification.insertMany(notifications);
      return savedNotifications;
    } catch (error) {
      throw error;
    }
  }

  // ETH Transfer Notification
  async notifyEthTransfer(sellerId, transactionData) {
    const notification = {
      type: 'eth_received',
      title: '💰 Payment Received!',
      message: `You received ${transactionData.amount} ETH for "${transactionData.productName}"`,
      data: {
        amount: transactionData.amount,
        productName: transactionData.productName,
        transactionHash: transactionData.transactionHash,
        orderId: transactionData.orderId,
        timestamp: new Date()
      }
    };

    try {
      // Save to database
      await this.createNotification(
        sellerId,
        notification.type,
        notification.title,
        notification.message,
        notification.data
      );

      // Send real-time notification
      const socketNotification = {
        id: Date.now(),
        ...notification,
        timestamp: new Date(),
        read: false
      };

      sendNotificationToUser(sellerId, socketNotification);
      
    } catch (error) {
      return null;
    }
  }

  // New Event Notification (to all students)
  async notifyNewEvent(eventData) {
    const notification = {
      type: 'new_event',
      title: '🎉 New Event Created!',
      message: `"${eventData.title}" - Earn ${eventData.reward} coins! Date: ${new Date(eventData.date).toLocaleDateString()}`,
      data: {
        eventId: eventData._id,
        title: eventData.title,
        date: eventData.date,
        reward: eventData.reward,
        location: eventData.location,
        organizedBy: eventData.organizedBy,
        timestamp: new Date()
      }
    };

    try {
      // Get all approved students
      const students = await User.find({ 
        role: 'student', 
        accountStatus: 'approved' 
      }).select('_id');

      const studentIds = students.map(student => student._id);

      // Save to database for all students
      await this.createBulkNotifications(
        studentIds,
        notification.type,
        notification.title,
        notification.message,
        notification.data
      );

      // Send real-time notification to all students
      const socketNotification = {
        id: Date.now(),
        ...notification,
        timestamp: new Date(),
        read: false
      };

      sendNotificationToRole('student', socketNotification);
      
    } catch (error) {
      return null;
    }
  }

  // New Order Notification (to all admins)
  async notifyNewOrder(orderData) {
    try {
      // Get all approved admins and superadmins
      const admins = await User.find({ 
        role: { $in: ['admin', 'superadmin'] }, 
        accountStatus: 'approved'
      }).select('_id first_name last_name email');

      const adminIds = admins.map(admin => admin._id);

      if (adminIds.length > 0) {
        // Use template system for consistent formatting
        const template = getNotificationTemplate('new_order');
        const message = formatNotificationMessage(template.message, {
          buyerName: orderData.buyerName,
          quantity: orderData.quantity,
          productName: orderData.productName,
          totalPrice: orderData.totalPrice
        });

        // Send notification to ALL admins
        for (const adminId of adminIds) {
          await this.createNotification(
            adminId,
            'new_order',
            template.title,
            message,
            {
              orderId: orderData._id,
              productName: orderData.productName,
              quantity: orderData.quantity,
              totalPrice: orderData.totalPrice,
              priceEth: orderData.price_eth,
              buyerName: orderData.buyerName,
              timestamp: new Date()
            }
          );

          // Send real-time notification to each admin
          const socketNotification = {
            id: Date.now(),
            type: 'new_order',
            title: template.title,
            message: message,
            data: {
              orderId: orderData._id,
              productName: orderData.productName,
              quantity: orderData.quantity,
              totalPrice: orderData.totalPrice,
              buyerName: orderData.buyerName
            },
            timestamp: new Date(),
            read: false
          };

          sendNotificationToUser(adminId, socketNotification);
        }
      }
    } catch (error) {
      return null;
    }
  }

  // Order Status Update Notification
  async notifyOrderStatusUpdate(userId, orderData, status) {
    const statusMessages = {
      'paid': '✅ Order payment confirmed!',
      'cancelled': '❌ Order has been cancelled',
      'pending': '⏳ Order is being processed'
    };

    const notification = {
      type: 'order_status',
      title: 'Order Status Update',
      message: `${statusMessages[status]} for "${orderData.productName}"`,
      data: {
        orderId: orderData._id,
        productName: orderData.productName,
        status: status,
        timestamp: new Date()
      }
    };

    try {
      // Save to database
      await this.createNotification(
        userId,
        notification.type,
        notification.title,
        notification.message,
        notification.data
      );

      // Send real-time notification
      const socketNotification = {
        id: Date.now(),
        ...notification,
        timestamp: new Date(),
        read: false
      };

      sendNotificationToUser(userId, socketNotification);
      
    } catch (error) {
      return null;
    }
  }

  // Event Reminder Notification
  async notifyEventReminder(eventData) {
    const notification = {
      type: 'event_reminder',
      title: '⏰ Event Reminder',
      message: `Don't forget! "${eventData.title}" starts soon at ${eventData.location}`,
      data: {
        eventId: eventData._id,
        title: eventData.title,
        date: eventData.date,
        location: eventData.location,
        timestamp: new Date()
      }
    };

    try {
      // Get all registered students for this event
      const registeredStudentIds = eventData.registeredStudents;

      if (registeredStudentIds && registeredStudentIds.length > 0) {
        // Save to database for registered students
        await this.createBulkNotifications(
          registeredStudentIds,
          notification.type,
          notification.title,
          notification.message,
          notification.data
        );

        // Send real-time notification to registered students
        const socketNotification = {
          id: Date.now(),
          ...notification,
          timestamp: new Date(),
          read: false
        };

        registeredStudentIds.forEach(studentId => {
          sendNotificationToUser(studentId, socketNotification);
        });

      }
    } catch (error) {
      return null;
    }
  }

  // Wallet Low Balance Notification
  async notifyLowBalance(userId, balance) {
    try {
      await this.createNotification(
        userId,
        'wallet_low_balance',
        'Low Wallet Balance',
        `Your wallet balance is low: ${balance} coins remaining`,
        { balance },
        { priority: 'medium' }
      );
    } catch (error) {
      return null;
    }
  }

  // Event Registration Full Notification
  async notifyEventRegistrationFull(eventId, eventTitle) {
    try {
      // Get all students who might be interested (could be filtered further)
      const students = await User.find({ 
        role: 'student', 
        accountStatus: 'approved' 
      }).select('_id');

      const studentIds = students.map(student => student._id);

      await this.createBulkNotifications(
        studentIds,
        'event_registration_full',
        'Event Registration Full',
        `Registration for "${eventTitle}" is now full`,
        { eventId, title: eventTitle }
      );
    } catch (error) {
      return null;
    }
  }

  // Product Restocked Notification
  async notifyProductRestocked(productId, productName) {
    try {
      // Get all students who might be interested in this product
      const students = await User.find({ 
        role: 'student', 
        accountStatus: 'approved' 
      }).select('_id');

      const studentIds = students.map(student => student._id);

      await this.createBulkNotifications(
        studentIds,
        'product_restocked',
        'Product Restocked!',
        `"${productName}" is back in stock!`,
        { productId, productName }
      );
    } catch (error) {
      return null;
    }
  }

  // Admin Announcement
  async notifyAdminAnnouncement(message, announcementId, targetRoles = ['student']) {
    try {
      const users = await User.find({ 
        role: { $in: targetRoles }, 
        accountStatus: 'approved' 
      }).select('_id');

      const userIds = users.map(user => user._id);

      await this.createBulkNotifications(
        userIds,
        'admin_announcement',
        'Admin Announcement',
        message,
        { announcementId, message },
        { priority: 'high', isImportant: true }
      );
    } catch (error) {
      return null;
    }
  }

  // Friend Request Notification
  async notifyFriendRequest(recipientId, senderName) {
    try {
      await this.createNotification(
        recipientId,
        'friend_request',
        'New Friend Request',
        `${senderName} sent you a friend request`,
        { senderName },
        { category: 'social' }
      );
    } catch (error) {
      return null;
    }
  }

  // Achievement Unlocked Notification
  async notifyAchievementUnlocked(userId, achievementName) {
    try {
      await this.createNotification(
        userId,
        'achievement_unlocked',
        'Achievement Unlocked!',
        `You've earned the "${achievementName}" achievement!`,
        { achievementName },
        { category: 'achievement', priority: 'medium' }
      );
    } catch (error) {
      return null;
    }
  }

  // Security Alert Notification
  async notifySecurityAlert(userId, message, isUrgent = true) {
    try {
      await this.createNotification(
        userId,
        'security_alert',
        'Security Alert',
        message,
        { message },
        { 
          category: 'security', 
          priority: isUrgent ? 'urgent' : 'high',
          isImportant: true
        }
      );
    } catch (error) {
      return null;
    }
  }

  // Maintenance Scheduled Notification
  async notifyMaintenanceScheduled(date, startTime, endTime) {
    try {
      const users = await User.find({ 
        accountStatus: 'approved' 
      }).select('_id');

      const userIds = users.map(user => user._id);

      await this.createBulkNotifications(
        userIds,
        'maintenance_scheduled',
        'Scheduled Maintenance',
        `System maintenance scheduled for ${date} from ${startTime} to ${endTime}`,
        { date, startTime, endTime }
      );
    } catch (error) {
      return null;
    }
  }

  // Get notifications with advanced filtering
  async getNotificationsWithFilters(userId, filters = {}) {
    try {
      const {
        category,
        priority,
        isImportant,
        tags,
        dateFrom,
        dateTo,
        search,
        page = 1,
        limit = 20
      } = filters;

      const query = { userId };

      if (category) query.category = category;
      if (priority) query.priority = priority;
      if (isImportant !== undefined) query.isImportant = isImportant;
      if (tags && tags.length > 0) query.tags = { $in: tags };
      if (dateFrom || dateTo) {
        query.createdAt = {};
        if (dateFrom) query.createdAt.$gte = new Date(dateFrom);
        if (dateTo) query.createdAt.$lte = new Date(dateTo);
      }
      if (search) {
        query.$or = [
          { title: { $regex: search, $options: 'i' } },
          { message: { $regex: search, $options: 'i' } }
        ];
      }

      const skip = (page - 1) * limit;
      const notifications = await Notification.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean();

      const total = await Notification.countDocuments(query);
      
      return {
        notifications,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          total,
          hasNext: skip + notifications.length < total,
          hasPrev: page > 1
        }
      };
    } catch (error) {
      throw error;
    }
  }

  // Mark notification as important
  async markAsImportant(notificationId, userId) {
    try {
      const notification = await Notification.findOneAndUpdate(
        { _id: notificationId, userId },
        { isImportant: true },
        { new: true }
      );

      if (!notification) {
        throw new Error('Notification not found');
      }

      return notification;
    } catch (error) {
      throw error;
    }
  }

  // Get notification statistics
  async getNotificationStats(userId) {
    try {
      const stats = await Notification.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            unread: { $sum: { $cond: ['$read', 0, 1] } },
            important: { $sum: { $cond: ['$isImportant', 1, 0] } },
            byCategory: {
              $push: {
                category: '$category',
                read: '$read'
              }
            }
          }
        }
      ]);

      if (stats.length === 0) {
        return {
          total: 0,
          unread: 0,
          important: 0,
          byCategory: {}
        };
      }

      const result = stats[0];
      const categoryStats = {};

      result.byCategory.forEach(item => {
        if (!categoryStats[item.category]) {
          categoryStats[item.category] = { total: 0, unread: 0 };
        }
        categoryStats[item.category].total++;
        if (!item.read) categoryStats[item.category].unread++;
      });

      return {
        total: result.total,
        unread: result.unread,
        important: result.important,
        byCategory: categoryStats
      };
    } catch (error) {
      throw error;
    }
  }

  // Cleanup old notifications
  async cleanupOldNotifications(daysOld = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const result = await Notification.deleteMany({
        createdAt: { $lt: cutoffDate },
        read: true,
        isImportant: false
      });

      return result.deletedCount;
    } catch (error) {
      throw error;
    }
  }
}

export default new NotificationService();