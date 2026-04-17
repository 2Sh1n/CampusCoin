// services/offlineNotificationQueue.js
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { sendNotificationToUser } from '../config/socket.js';

class OfflineNotificationQueue {
  constructor() {
    this.offlineUsers = new Set();
    this.queuedNotifications = new Map(); // userId -> array of notifications
  }

  // Mark user as offline
  markUserOffline(userId) {
    this.offlineUsers.add(userId.toString());
  }

  // Mark user as online
  markUserOnline(userId) {
    this.offlineUsers.delete(userId.toString());
    
    // Process queued notifications for this user
    this.processQueuedNotificationsForUser(userId);
  }

  // Check if user is online
  isUserOnline(userId) {
    return !this.offlineUsers.has(userId.toString());
  }

  // Queue notification for offline user
  async queueNotificationForOfflineUser(userId, notification) {
    try {
      const userIdStr = userId.toString();
      
      if (!this.queuedNotifications.has(userIdStr)) {
        this.queuedNotifications.set(userIdStr, []);
      }

      const queue = this.queuedNotifications.get(userIdStr);
      queue.push({
        ...notification,
        queuedAt: new Date(),
        id: notification.id || Date.now()
      });

      // Limit queue size to prevent memory issues
      if (queue.length > 50) {
        queue.splice(0, queue.length - 50);
      }

    } catch (error) {
      return null;
    }
  }

  // Process all queued notifications for a user when they come online
  async processQueuedNotificationsForUser(userId) {
    try {
      const userIdStr = userId.toString();
      const queue = this.queuedNotifications.get(userIdStr);

      if (!queue || queue.length === 0) {
        return;
      }


      // Send all queued notifications
      for (const notification of queue) {
        try {
          sendNotificationToUser(userId, notification);
          await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between notifications
        } catch (error) {
          // Continue processing other notifications even if one send fails
        }
      }

      // Clear the queue
      this.queuedNotifications.delete(userIdStr);
    } catch (error) {
      return null;
    }
  }

  // Get queued notification count for a user
  getQueuedNotificationCount(userId) {
    const userIdStr = userId.toString();
    const queue = this.queuedNotifications.get(userIdStr);
    return queue ? queue.length : 0;
  }

  // Clear queued notifications for a user
  clearQueuedNotifications(userId) {
    const userIdStr = userId.toString();
    this.queuedNotifications.delete(userIdStr);
  }

  // Get offline users count
  getOfflineUsersCount() {
    return this.offlineUsers.size;
  }

  // Get total queued notifications count
  getTotalQueuedNotificationsCount() {
    let total = 0;
    for (const queue of this.queuedNotifications.values()) {
      total += queue.length;
    }
    return total;
  }

  // Cleanup old queued notifications (older than 24 hours)
  cleanupOldQueuedNotifications() {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    for (const [userId, queue] of this.queuedNotifications.entries()) {
      const filteredQueue = queue.filter(notification => 
        notification.queuedAt > twentyFourHoursAgo
      );
      
      if (filteredQueue.length === 0) {
        this.queuedNotifications.delete(userId);
      } else {
        this.queuedNotifications.set(userId, filteredQueue);
      }
    }
    
  }

  // Send notification with offline handling
  async sendNotificationWithOfflineHandling(userId, notification) {
    try {
      if (this.isUserOnline(userId)) {
        // User is online, send immediately
        sendNotificationToUser(userId, notification);
        return true;
      } else {
        // User is offline, queue the notification
        await this.queueNotificationForOfflineUser(userId, notification);
        return false;
      }
    } catch (error) {
      // If there's an error, queue the notification as a fallback
      await this.queueNotificationForOfflineUser(userId, notification);
      return false;
    }
  }

  // Get queue statistics
  getQueueStats() {
    return {
      offlineUsersCount: this.getOfflineUsersCount(),
      totalQueuedNotifications: this.getTotalQueuedNotificationsCount(),
      usersWithQueuedNotifications: this.queuedNotifications.size
    };
  }
}

export default new OfflineNotificationQueue();
