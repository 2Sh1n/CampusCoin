import express from 'express';
import { getAnalytics, exportEventsExcel } from '../controllers/adminDashboardController.js';
import { superAdminProtect } from '../middleware/superAdminMiddleware.js';
import protect from '../middleware/authMiddleware.js';

const router = express.Router();
// Get analytics for admin dashboard
router.get('/analytics', getAnalytics);

// Export upcoming and completed events as Excel (superadmin only)
router.get('/events/export', protect, superAdminProtect, exportEventsExcel);

export default router;
