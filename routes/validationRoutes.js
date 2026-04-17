// routes/validationRoutes.js
import express from 'express';
import {
  getPendingValidations,
  getValidationDetails,
  approveUser,
  rejectUser,
  suspendUser,
  reactivateUser,
  getDocument,
  getValidationStats,
  getAllUsersForSuperAdmin
} from '../controllers/validationController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { superAdminProtect } from '../middleware/superAdminMiddleware.js';

const router = express.Router();

router.use(authMiddleware);
router.use(superAdminProtect);

router.get('/pending', getPendingValidations);

router.get('/stats', getValidationStats);

router.get('/users', getAllUsersForSuperAdmin);

router.get('/details/:userId', getValidationDetails);

router.put('/approve/:userId', approveUser);

router.put('/reject/:userId', rejectUser);

router.put('/suspend/:userId', suspendUser);

router.put('/reactivate/:userId', reactivateUser);

router.get('/document/:documentId', getDocument);

export default router;