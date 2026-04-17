// services/notificationTemplates.js

const notificationTemplates = {
  eth_received: {
    category: 'payment',
    priority: 'high',
    icon: '💰',
    color: '#10B981',
    title: 'Payment Received!',
    message: 'You received {amount} ETH for "{productName}"',
    actionText: 'View Transaction',
    actionUrl: '/wallet/transactions/{transactionHash}',
    tags: ['payment', 'eth']
  },
  
  new_event: {
    category: 'event',
    priority: 'medium',
    icon: '🎉',
    color: '#3B82F6',
    title: 'New Event Created!',
    message: '"{title}" - Earn {reward} coins! Date: {date}',
    actionText: 'View Event',
    actionUrl: '/events/{eventId}',
    tags: ['event', 'reward']
  },
  
  new_order: {
    category: 'order',
    priority: 'high',
    icon: '📦',
    color: '#F59E0B',
    title: 'New Order Received!',
    message: '{buyerName} ordered {quantity}x "{productName}" - Total: {totalPrice} coins',
    actionText: 'Process Order',
    actionUrl: '/admin/orders/{orderId}',
    tags: ['order', 'admin']
  },
  
  order_status: {
    category: 'order',
    priority: 'medium',
    icon: '📋',
    color: '#6B7280',
    title: 'Order Status Update',
    message: '{statusMessage} for "{productName}"',
    actionText: 'View Order',
    actionUrl: '/orders/{orderId}',
    tags: ['order', 'status']
  },
  
  event_reminder: {
    category: 'event',
    priority: 'medium',
    icon: '⏰',
    color: '#EF4444',
    title: 'Event Reminder',
    message: 'Don\'t forget! "{title}" starts soon at {location}',
    actionText: 'View Event',
    actionUrl: '/events/{eventId}',
    tags: ['event', 'reminder']
  },
  
  order_refund: {
    category: 'payment',
    priority: 'high',
    icon: '💸',
    color: '#EF4444',
    title: 'Order Refunded',
    message: 'Your order for "{productName}" has been refunded',
    actionText: 'View Details',
    actionUrl: '/orders/{orderId}',
    tags: ['payment', 'refund']
  },
  
  wallet_low_balance: {
    category: 'system',
    priority: 'medium',
    icon: '⚠️',
    color: '#F59E0B',
    title: 'Low Wallet Balance',
    message: 'Your wallet balance is low: {balance} coins remaining',
    actionText: 'Add Coins',
    actionUrl: '/wallet/top-up',
    tags: ['wallet', 'balance']
  },
  
  event_registration_full: {
    category: 'event',
    priority: 'low',
    icon: '🚫',
    color: '#6B7280',
    title: 'Event Registration Full',
    message: 'Registration for "{title}" is now full',
    actionText: 'View Event',
    actionUrl: '/events/{eventId}',
    tags: ['event', 'registration']
  },
  
  product_restocked: {
    category: 'system',
    priority: 'low',
    icon: '📦',
    color: '#10B981',
    title: 'Product Restocked!',
    message: '"{productName}" is back in stock!',
    actionText: 'View Product',
    actionUrl: '/products/{productId}',
    tags: ['product', 'restock']
  },
  
  admin_announcement: {
    category: 'system',
    priority: 'high',
    icon: '📢',
    color: '#3B82F6',
    title: 'Admin Announcement',
    message: '{message}',
    actionText: 'Read More',
    actionUrl: '/announcements/{announcementId}',
    tags: ['announcement', 'admin']
  },
  
 
  achievement_unlocked: {
    category: 'achievement',
    priority: 'medium',
    icon: '🏆',
    color: '#F59E0B',
    title: 'Achievement Unlocked!',
    message: 'You\'ve earned the "{achievementName}" achievement!',
    actionText: 'View Achievement',
    actionUrl: '/profile/achievements',
    tags: ['achievement', 'reward']
  },
  
  security_alert: {
    category: 'security',
    priority: 'urgent',
    icon: '🔒',
    color: '#EF4444',
    title: 'Security Alert',
    message: '{message}',
    actionText: 'Secure Account',
    actionUrl: '/security/settings',
    tags: ['security', 'alert']
  },
  
  maintenance_scheduled: {
    category: 'system',
    priority: 'medium',
    icon: '🔧',
    color: '#6B7280',
    title: 'Scheduled Maintenance',
    message: 'System maintenance scheduled for {date} from {startTime} to {endTime}',
    actionText: 'View Details',
    actionUrl: '/maintenance',
    tags: ['maintenance', 'system']
  },
  
  event_registration: {
    category: 'event',
    priority: 'medium',
    icon: '✅',
    color: '#10B981',
    title: 'Event Registration Confirmed!',
    message: 'You have successfully registered for "{eventTitle}" on {eventDate}',
    actionText: 'View Event',
    actionUrl: '/events/{eventId}',
    tags: ['event', 'registration']
  },
  
  student_joined_event: {
    category: 'event',
    priority: 'medium',
    icon: '🎓',
    color: '#3B82F6',
    title: 'Student Joined Event!',
    message: '{studentName} joined "{eventTitle}"',
    actionText: 'View Event',
    actionUrl: '/events/{eventId}',
    tags: ['event', 'student', 'admin']
  },
  
  order_created: {
    category: 'order',
    priority: 'medium',
    icon: '🛒',
    color: '#10B981',
    title: 'Order Created Successfully!',
    message: 'Your order for {quantity}x "{productName}" has been placed. Total: {totalPrice} coins',
    actionText: 'View Order',
    actionUrl: '/orders/{orderId}',
    tags: ['order', 'student']
  }
};

// Helper function to get template by type
export const getNotificationTemplate = (type) => {
  return notificationTemplates[type] || notificationTemplates.admin_announcement;
};

// Helper function to format message with data
export const formatNotificationMessage = (template, data) => {
  let message = template.message;
  let title = template.title;
  
  // Replace placeholders in message and title
  Object.keys(data).forEach(key => {
    const placeholder = `{${key}}`;
    message = message.replace(new RegExp(placeholder, 'g'), data[key]);
    title = title.replace(new RegExp(placeholder, 'g'), data[key]);
  });
  
  return { ...template, message, title };
};

// Helper function to get status message for order status
export const getOrderStatusMessage = (status) => {
  const statusMessages = {
    'paid': '✅ Order payment confirmed!',
    'cancelled': '❌ Order has been cancelled',
    'pending': '⏳ Order is being processed',
    'shipped': '🚚 Order has been shipped',
    'delivered': '✅ Order has been delivered',
    'completed': '✅ Order completed successfully'
  };
  
  return statusMessages[status] || '📋 Order status updated';
};

export default notificationTemplates;
