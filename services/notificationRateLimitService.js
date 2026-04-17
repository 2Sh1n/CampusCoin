// services/notificationRateLimitService.js
import Notification from '../models/Notification.js';

class NotificationRateLimitService {
  constructor() {
    this.rateLimits = {
      // Per user rate limits (per minute)
      user: {
        'eth_received': 10,
        'new_event': 5,
        'new_order': 15,
        'order_status': 10,
        'event_reminder': 2,
        'order_refund': 5,
        'wallet_low_balance': 1,
        'event_registration_full': 3,
        'product_restocked': 5,
        'admin_announcement': 1,
        'friend_request': 5,
        'achievement_unlocked': 10,
        'security_alert': 3,
        'maintenance_scheduled': 1
      },
      // Global rate limits (per minute)
      global: {
        'eth_received': 100,
        'new_event': 50,
        'new_order': 200,
        'order_status': 100,
        'event_reminder': 50,
        'order_refund': 50,
        'wallet_low_balance': 100,
        'event_registration_full': 50,
        'product_restocked': 100,
        'admin_announcement': 10,
        'friend_request': 100,
        'achievement_unlocked': 200,
        'security_alert': 50,
        'maintenance_scheduled': 5
      }
    };
  }

  // Check if user has exceeded rate limit for a specific notification type
  async checkUserRateLimit(userId, notificationType) {
    try {
      const limit = this.rateLimits.user[notificationType] || 10;
      const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

      const count = await Notification.countDocuments({
        userId,
        type: notificationType,
        createdAt: { $gte: oneMinuteAgo }
      });

      return {
        allowed: count < limit,
        remaining: Math.max(0, limit - count),
        limit,
        resetTime: new Date(Date.now() + 60 * 1000)
      };
    } catch (error) {
      return { allowed: true, remaining: 10, limit: 10, resetTime: new Date() };
    }
  }

  // Check if global rate limit has been exceeded
  async checkGlobalRateLimit(notificationType) {
    try {
      const limit = this.rateLimits.global[notificationType] || 50;
      const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

      const count = await Notification.countDocuments({
        type: notificationType,
        createdAt: { $gte: oneMinuteAgo }
      });

      return {
        allowed: count < limit,
        remaining: Math.max(0, limit - count),
        limit,
        resetTime: new Date(Date.now() + 60 * 1000)
      };
    } catch (error) {
      return { allowed: true, remaining: 50, limit: 50, resetTime: new Date() };
    }
  }

  // Check both user and global rate limits
  async checkRateLimits(userId, notificationType) {
    try {
      const [userLimit, globalLimit] = await Promise.all([
        this.checkUserRateLimit(userId, notificationType),
        this.checkGlobalRateLimit(notificationType)
      ]);

      return {
        allowed: userLimit.allowed && globalLimit.allowed,
        user: userLimit,
        global: globalLimit
      };
    } catch (error) {
      return {
        allowed: true,
        user: { allowed: true, remaining: 10, limit: 10 },
        global: { allowed: true, remaining: 50, limit: 50 }
      };
    }
  }

  // Queue notification for later processing if rate limited
  async queueNotification(userId, notificationType, title, message, data = {}) {
    try {
      const queuedNotification = new Notification({
        userId,
        type: notificationType,
        title,
        message,
        data,
        scheduledFor: new Date(Date.now() + 5 * 60 * 1000), // Queue for 5 minutes later
        read: false
      });

      await queuedNotification.save();
      return queuedNotification;
    } catch (error) {
      throw error;
    }
  }

  // Process queued notifications when rate limits reset
  async processQueuedNotifications() {
    try {
      const now = new Date();
      const queuedNotifications = await Notification.find({
        scheduledFor: { $lte: now },
        read: false
      }).limit(100); // Process in batches

      for (const notification of queuedNotifications) {
        const rateLimitCheck = await this.checkRateLimits(notification.userId, notification.type);
        
        if (rateLimitCheck.allowed) {
          // Remove from queue and process immediately
          await Notification.findByIdAndDelete(notification._id);
          
          // Send the notification
          const { sendNotificationToUser } = await import('../config/socket.js');
          sendNotificationToUser(notification.userId, {
            id: notification._id,
            type: notification.type,
            title: notification.title,
            message: notification.message,
            data: notification.data,
            timestamp: new Date(),
            read: false
          });
          
        } else {
          // Reschedule for later
          notification.scheduledFor = new Date(Date.now() + 2 * 60 * 1000); // 2 minutes later
          await notification.save();
        }
      }

    } catch (error) {
      return null;
    }
  }
}

export default new NotificationRateLimitService();
