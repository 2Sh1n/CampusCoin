Socket.io Real-time Notifications Implementation
🚀 Complete Integration Guide for Your CampusCoin Application
1. Install Required Dependencies
bash
npm install socket.io@^4.7.4
2. File Structure Updates
your-project/
├── config/
│   ├── socket.js (NEW)
├── controllers/
│   ├── notificationController.js (NEW)
│   ├── walletController.js (UPDATED)
│   ├── eventController.js (UPDATED)
│   └── productController.js (UPDATED)
├── models/
│   └── Notification.js (NEW)
├── routes/
│   └── notificationRoutes.js (NEW)
├── services/
│   └── notificationService.js (NEW)
└── index.js (UPDATED)
3. Environment Variables (.env)
Add these to your existing .env file:

env
# Existing variables...
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret

# Optional: Client URL for CORS (in production)
CLIENT_URL=http://localhost:3000
4. Database Migration
The Notification model will be automatically created when you first run the server. MongoDB will create the collection when the first notification is saved.

5. Notification Types Implemented
Trigger	Notification Type	Recipients	Description
Admin sends ETH	eth_received	Specific Seller	Payment received notification
Admin creates event	new_event	All Students	New event announcement
Student creates order	new_order	All Admins	New order alert
Order status changes	order_status	Order Owner	Status update
Order cancelled	order_refund	Order Owner	Cancellation & refund
6. API Endpoints Added
GET    /api/notifications           - Get user notifications
GET    /api/notifications/unread-count - Get unread count
PUT    /api/notifications/:id/read  - Mark as read
PUT    /api/notifications/mark-all-read - Mark all as read
DELETE /api/notifications/:id       - Delete notification
7. Frontend Integration Example
Connect to Socket.io (React)
javascript
// Install on frontend: npm install socket.io-client
import { io } from 'socket.io-client';

const socket = io('http://localhost:5000', {
  auth: {
    token: localStorage.getItem('token') // Your JWT token
  }
});

// Listen for notifications
socket.on('notification', (notification) => {
  console.log('New notification:', notification);
  // Update UI, show toast, play sound, etc.
});

// Listen for connection confirmation
socket.on('connected', (data) => {
  console.log('Connected as:', data.user);
});
Display Notifications (React Component Example)
jsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Fetch notifications on component mount
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await axios.get('/api/notifications', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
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
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  };

  return (
    <div className="notification-bell">
      <button className="bell-icon">
        🔔
        {unreadCount > 0 && (
          <span className="notification-badge">{unreadCount}</span>
        )}
      </button>
      {/* Dropdown with notifications */}
    </div>
  );
};
8. Testing the Implementation
Test ETH Transfer Notification
Student creates an order
Admin sends ETH payment
Seller should receive real-time notification
Check database for saved notification
Test Event Notification
Admin creates a new event
All students should receive real-time notification
Check notifications collection in MongoDB
Test Order Notification
Student places an order
All admins should receive real-time notification
Verify in admin dashboard
9. Browser Notification Support
For desktop notifications, add this to your frontend:

javascript
// Request permission for browser notifications
if ('Notification' in window && Notification.permission === 'default') {
  Notification.requestPermission();
}

// Show browser notification
const showBrowserNotification = (title, message) => {
  if (Notification.permission === 'granted') {
    new Notification(title, {
      body: message,
      icon: '/your-app-icon.png'
    });
  }
};
10. Production Considerations
Security
Use HTTPS in production
Configure CORS properly
Validate all socket events
Rate limit socket connections
Performance
Implement notification cleanup (delete old notifications)
Add pagination for notification history
Consider using Redis for session management with multiple servers
Monitoring
Log socket connections/disconnections
Monitor notification delivery rates
Track notification engagement
11. Troubleshooting
Common Issues:
Socket not connecting
Check JWT token format
Verify server is running
Check CORS configuration
Notifications not saving to database
Verify MongoDB connection
Check Notification model schema
Review server logs
Real-time notifications not received
Confirm socket connection
Check user authentication
Verify room joining logic
12. Additional Features You Can Add
Email notifications for offline users
Push notifications for mobile apps
Notification preferences (user settings)
Notification templates for consistency
Bulk notification management
13. MongoDB Atlas Optimization
Add these indexes for better performance:

javascript
// In MongoDB Compass or shell
db.notifications.createIndex({ userId: 1, createdAt: -1 })
db.notifications.createIndex({ userId: 1, read: 1 })
db.notifications.createIndex({ createdAt: 1 }, { expireAfterSeconds: 2592000 }) // 30 days TTL
This implementation provides a complete real-time notification system that integrates seamlessly with your existing MVC architecture and MongoDB Atlas setup!

