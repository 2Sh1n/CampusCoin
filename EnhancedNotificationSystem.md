# 🚀 Enhanced Notification System - CampusCoin

## Overview
This enhanced notification system provides a comprehensive, scalable, and feature-rich notification solution for the CampusCoin application with advanced features including push notifications, scheduled notifications, rate limiting, and offline queue management.

## 🆕 New Features Implemented

### 1. **Enhanced Notification Types**
- `wallet_low_balance` - Low wallet balance alerts
- `event_registration_full` - Event capacity reached
- `product_restocked` - Product back in stock
- `admin_announcement` - General announcements
- `friend_request` - Social features
- `achievement_unlocked` - Gamification
- `security_alert` - Security notifications
- `maintenance_scheduled` - System maintenance

### 2. **Advanced Notification Features**
- Real-time notifications via Socket.io
- Scheduled notifications with node-cron
- Notification templates for consistency
- Type-specific enable/disable options

### 3. **Real-time Notifications**
- Socket.io real-time notifications
- Instant delivery to connected users
- Offline queue management
- Connection status tracking

### 4. **Notification Templates**
- Consistent messaging system
- Dynamic content formatting
- Category-based styling (icons, colors)
- Action buttons and URLs
- Tag-based organization

### 5. **Scheduled Notifications**
- Future notification scheduling
- Cron-based processing
- Daily/weekly digest support
- Event reminder automation
- Maintenance notification scheduling

### 6. **Advanced User Experience**
- Notification categories (payment, event, order, system, social, security, achievement)
- Priority levels (low, medium, high, urgent)
- Important notification marking
- Rich notifications with actions
- Search functionality
- Advanced filtering

### 7. **System Improvements**
- Rate limiting (per user and global)
- Notification batching
- Offline queue management
- Automatic cleanup of old notifications
- Performance optimization with indexes

## 📁 File Structure

```
services/
├── notificationService.js          # Enhanced main service
├── notificationTemplates.js        # Message templates
├── pushNotificationService.js      # Push notification handling
├── scheduledNotificationService.js # Scheduled notifications
├── notificationRateLimitService.js # Rate limiting
└── offlineNotificationQueue.js     # Offline queue management

models/
├── Notification.js                 # Enhanced notification model

controllers/
├── notificationController.js       # Enhanced CRUD operations
└── pushNotificationController.js   # Push notification endpoints

routes/
└── notificationRoutes.js           # All notification endpoints
```

## 🔧 API Endpoints

### Notification Operations
```
GET    /api/notifications                    # Get user notifications
GET    /api/notifications/filtered          # Advanced filtering
GET    /api/notifications/search            # Search notifications
GET    /api/notifications/stats             # Notification statistics
GET    /api/notifications/important         # Important notifications
GET    /api/notifications/category/:category # Category-specific
GET    /api/notifications/unread-count      # Unread count
PUT    /api/notifications/:id/read          # Mark as read
PUT    /api/notifications/:id/important     # Mark as important
PUT    /api/notifications/mark-all-read     # Mark all as read
DELETE /api/notifications/:id               # Delete notification
```

```


## 🚀 Setup Instructions

### 1. Install Dependencies
```bash
npm install node-cron
```

### 2. Database Indexes
The system automatically creates optimized indexes for:
- User notifications
- Category and priority filtering
- Scheduled notifications
- Expiration handling

## 💡 Usage Examples

### Create a New Notification Type
```javascript
import notificationService from './services/notificationService.js';

// Create custom notification
await notificationService.createNotification(
  userId,
  'achievement_unlocked',
  'Achievement Unlocked!',
  'You earned the "First Purchase" achievement!',
  { achievementName: 'First Purchase' },
  {
    priority: 'medium',
    category: 'achievement',
    actionUrl: '/profile/achievements',
    actionText: 'View Achievement'
  }
);
```

### Send Bulk Notifications
```javascript
// Send to all students
await notificationService.notifyAdminAnnouncement(
  'System maintenance scheduled for tonight at 2 AM',
  'maintenance_001',
  ['student']
);
```

### Schedule Future Notification
```javascript
await notificationService.createNotification(
  userId,
  'event_reminder',
  'Event Reminder',
  'Your event starts in 1 hour!',
  { eventId: 'event_123' },
  {
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000) // 1 hour from now
  }
);
```

### Check Rate Limits
```javascript
import notificationRateLimitService from './services/notificationRateLimitService.js';

const rateLimit = await notificationRateLimitService.checkRateLimits(
  userId, 
  'new_order'
);

if (!rateLimit.allowed) {
  console.log('Rate limit exceeded. Queueing notification...');
  await notificationRateLimitService.queueNotification(
    userId, 'new_order', title, message, data
  );
}
```

## 🎨 Frontend Integration

### React Hook Example
```javascript
import { useEffect, useState } from 'react';
import axios from 'axios';

const useNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetchNotifications();
    fetchUnreadCount();
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await axios.get('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(response.data.notifications);
      setUnreadCount(response.data.unreadCount);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  const markAsRead = async (notificationId) => {
    try {
      await axios.put(`/api/notifications/${notificationId}/read`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  };

  return { notifications, unreadCount, markAsRead, fetchNotifications };
};
```

### Push Notification Setup
```javascript
// Request permission and subscribe
const subscribeToPushNotifications = async () => {
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: process.env.REACT_APP_VAPID_PUBLIC_KEY
    });

    await axios.post('/api/notifications/push/subscribe', {
      subscription
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
  }
};
```

## 🔧 Configuration

### Rate Limits
Customize rate limits in `notificationRateLimitService.js`:
```javascript
this.rateLimits = {
  user: {
    'new_order': 15,        // 15 per minute per user
    'admin_announcement': 1 // 1 per minute per user
  },
  global: {
    'new_order': 200,       // 200 per minute globally
    'admin_announcement': 10 // 10 per minute globally
  }
};
```

### Notification Templates
Customize templates in `notificationTemplates.js`:
```javascript
const notificationTemplates = {
  custom_type: {
    category: 'system',
    priority: 'medium',
    icon: '🔔',
    color: '#3B82F6',
    title: 'Custom Title',
    message: 'Custom message with {placeholder}',
    actionText: 'Take Action',
    actionUrl: '/custom-action',
    tags: ['custom', 'important']
  }
};
```

## 📊 Monitoring & Analytics

### Queue Statistics
```javascript
import offlineNotificationQueue from './services/offlineNotificationQueue.js';

const stats = offlineNotificationQueue.getQueueStats();
console.log(`Offline users: ${stats.offlineUsersCount}`);
console.log(`Queued notifications: ${stats.totalQueuedNotifications}`);
```

### Notification Statistics
```javascript
const stats = await notificationService.getNotificationStats(userId);
console.log(`Total notifications: ${stats.total}`);
console.log(`Unread: ${stats.unread}`);
console.log(`Important: ${stats.important}`);
```

## 🛡️ Security Features

1. **Rate Limiting** - Prevents notification spam
2. **User Authentication** - All endpoints require authentication
3. **Input Validation** - Comprehensive validation on all inputs
4. **VAPID Security** - Secure push notification authentication
5. **Offline Queue Limits** - Prevents memory overflow

## 🚀 Performance Optimizations

1. **Database Indexes** - Optimized queries for all notification operations
2. **Batching** - Bulk operations for multiple users
3. **Caching** - Efficient memory usage for offline queues
4. **Cleanup Jobs** - Automatic cleanup of old notifications
5. **Rate Limiting** - Prevents system overload

## 🔄 Migration from Old System

The enhanced system is backward compatible. Existing notifications will work without changes. New features are opt-in and can be gradually adopted.

## 📝 Best Practices

1. **Use Templates** - Always use notification templates for consistency
2. **Check Rate Limits** - Always check rate limits before sending
3. **Handle Offline Users** - Use offline queue for critical notifications
4. **Set Expiration** - Set expiration dates for temporary notifications
5. **Monitor Performance** - Regularly check queue statistics and cleanup old data

## 🆘 Troubleshooting

### Common Issues

1. **Push notifications not working**
   - Check VAPID keys configuration
   - Verify service worker registration
   - Check browser notification permissions

2. **Rate limiting issues**
   - Adjust rate limits in configuration
   - Implement proper queuing for high-volume notifications

3. **Performance issues**
   - Check database indexes
   - Monitor queue sizes
   - Run cleanup jobs regularly

This enhanced notification system provides a robust, scalable, and feature-rich solution for all your campus notification needs! 🎉
