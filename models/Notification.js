// models/Notification.js
import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: [
      'eth_received', 'new_event', 'new_order', 'order_status', 'event_reminder', 'order_refund',
      'wallet_low_balance', 'event_registration_full', 'product_restocked', 'admin_announcement',
      'friend_request', 'achievement_unlocked', 'security_alert', 'maintenance_scheduled',
      'event_registration', 'student_joined_event', 'order_created',
      'event_update'
    ],
    required: true
  },
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  read: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date
  },
  category: {
    type: String,
    enum: ['payment', 'event', 'order', 'system', 'social', 'security', 'achievement'],
    default: 'system'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  isImportant: {
    type: Boolean,
    default: false
  },
  scheduledFor: {
    type: Date
  },
  expiresAt: {
    type: Date
  },
  actionUrl: {
    type: String
  },
  actionText: {
    type: String
  },
  icon: {
    type: String
  },
  color: {
    type: String
  },
  tags: [{
    type: String
  }]
}, { timestamps: true });

// Index for better query performance
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });
notificationSchema.index({ userId: 1, category: 1 });
notificationSchema.index({ userId: 1, priority: 1 });
notificationSchema.index({ scheduledFor: 1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
notificationSchema.index({ tags: 1 });

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;