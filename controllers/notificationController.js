// controllers/notificationController.js
import Notification from '../models/Notification.js';
import notificationService from '../services/notificationService.js';

// Get all notifications for the authenticated user
export const getUserNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly = false } = req.query;
    const skip = (page - 1) * limit;

    const query = { userId: req.user._id };
    if (unreadOnly === 'true') {
      query.read = false;
    }

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const totalNotifications = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ 
      userId: req.user._id, 
      read: false 
    });

    res.json({
      notifications,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalNotifications / limit),
        totalNotifications,
        hasNext: skip + notifications.length < totalNotifications,
        hasPrev: page > 1
      },
      unreadCount
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get notifications', error: error.message });
  }
};

// Get notifications with advanced filtering
export const getNotificationsWithFilters = async (req, res) => {
  try {
    const filters = req.query;
    const result = await notificationService.getNotificationsWithFilters(req.user._id, filters);
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Failed to get filtered notifications', error: error.message });
  }
};

// Search notifications
export const searchNotifications = async (req, res) => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    
    if (!search) {
      return res.status(400).json({ message: 'Search query is required' });
    }

    const result = await notificationService.getNotificationsWithFilters(req.user._id, {
      search,
      page,
      limit
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Failed to search notifications', error: error.message });
  }
};

// Get notification statistics
export const getNotificationStats = async (req, res) => {
  try {
    const stats = await notificationService.getNotificationStats(req.user._id);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: 'Failed to get notification stats', error: error.message });
  }
};

// Get important notifications
export const getImportantNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    
    const result = await notificationService.getNotificationsWithFilters(req.user._id, {
      isImportant: true,
      page,
      limit
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Failed to get important notifications', error: error.message });
  }
};

// Get notifications by category
export const getNotificationsByCategory = async (req, res) => {
  try {
    const { category, page = 1, limit = 20 } = req.params;
    
    const result = await notificationService.getNotificationsWithFilters(req.user._id, {
      category,
      page,
      limit
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Failed to get notifications by category', error: error.message });
  }
};

// Get unread notification count
export const getUnreadCount = async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      read: false
    });

    res.json({ unreadCount });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get unread count', error: error.message });
  }
};

// Mark a notification as read
export const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;

    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, userId: req.user._id },
      { read: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.json({ message: 'Notification marked as read', notification });
  } catch (error) {
    res.status(500).json({ message: 'Failed to mark notification as read', error: error.message });
  }
};

// Mark notification as important
export const markNotificationAsImportant = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const { isImportant } = req.body;
    
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, userId: req.user._id },
      { isImportant },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.json({ message: 'Notification marked as important', notification });
  } catch (error) {
    res.status(500).json({ message: 'Failed to mark notification as important', error: error.message });
  }
};

// Mark all notifications as read for the user
export const markAllNotificationsAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, read: false },
      { read: true, readAt: new Date() }
    );

    res.json({ 
      message: 'All notifications marked as read', 
      updatedCount: result.modifiedCount 
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to mark all notifications as read', error: error.message });
  }
};

// Delete a notification
export const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;

    const notification = await Notification.findOneAndDelete({
      _id: notificationId,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.json({ message: 'Notification deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete notification', error: error.message });
  }
};

// Helper function to create and save notification
export const createNotification = async (userId, type, title, message, data = {}) => {
  try {
    const notification = new Notification({
      userId,
      type,
      title,
      message,
      data
    });

    await notification.save();
    return notification;
  } catch (error) {
    throw error;
  }
};
