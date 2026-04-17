// routes/notificationRoutes.js
import express from 'express';
import {
  getUserNotifications,
  getNotificationsWithFilters,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getUnreadCount,
  markNotificationAsImportant,
  getNotificationStats,
  searchNotifications,
  getNotificationsByCategory,
  getImportantNotifications
} from '../controllers/notificationController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(authMiddleware);

// Notification CRUD operations
router.get('/', getUserNotifications);
router.get('/filtered', getNotificationsWithFilters);
router.get('/search', searchNotifications);
router.get('/stats', getNotificationStats);
router.get('/important', getImportantNotifications);
router.get('/category/:category', getNotificationsByCategory);
router.get('/unread-count', getUnreadCount);

// Notification actions
router.put('/:notificationId/read', markNotificationAsRead);
router.put('/:notificationId/important', markNotificationAsImportant);
router.put('/mark-all-read', markAllNotificationsAsRead);
router.delete('/:notificationId', deleteNotification);


export default router;