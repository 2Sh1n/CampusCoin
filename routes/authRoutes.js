// routes/authRoutes.js - Updated with document upload and super admin
import express from "express";
import { 
  register, 
  login, 
  verifyEmail, 
  resendVerificationCode, 
  logout, 
  resetPassword, 
  requestPasswordReset, 
  verifyResetCode, 
  resetForgotPassword, 
  profile,
  createSuperAdmin,
  getBalanceStats,
  initiateResubmission,
  submitResubmission,
  requestForgotPassword
} from "../controllers/authController.js";
import protect from '../middleware/authMiddleware.js';
import {checkAccountStatus}  from '../middleware/superAdminMiddleware.js';
import multer from 'multer';

const router = express.Router();

// Configure multer for multiple file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept images and PDFs
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only image files and PDFs are allowed!'), false);
    }
  }
});

// Public routes
router.post("/register", upload.fields([
  { name: 'studentId', maxCount: 1 },        // For students
  { name: 'birCertificate', maxCount: 1 },   // For sellers
  { name: 'businessPermit', maxCount: 1 },   // For sellers
  { name: 'teachingCredential', maxCount: 1 } // For admins
]), register);

router.post("/resubmit/initiate", initiateResubmission);
router.post("/resubmit/submit", upload.fields([
  { name: 'studentId', maxCount: 1 },
  { name: 'birCertificate', maxCount: 1 },
  { name: 'businessPermit', maxCount: 1 },
  { name: 'teachingCredential', maxCount: 1 }
]), submitResubmission);

router.post("/login", login);
router.post("/verify", verifyEmail);
router.post("/resend", resendVerificationCode);
router.post("/forgot-password", requestForgotPassword);
router.post("/verify-reset-code", verifyResetCode);
router.post("/reset-forgot-password", resetForgotPassword);

router.get('/balance', protect, getBalanceStats);

// Super admin creation (one-time setup)
router.post("/create-super-admin", createSuperAdmin);

// Protected routes - require authentication
router.post("/logout", protect, logout);
router.post("/reset-password", protect, resetPassword);
router.get("/profile", protect, profile);

// Routes that require approved account status (except super admin)
router.use(protect, checkAccountStatus);

export default router;