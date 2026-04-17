// middleware/superAdminMiddleware.js
import User from "../models/User.js";

// Super Admin protection middleware
export const superAdminProtect = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Access denied. Super admin privileges required.' });
    }

    // Double-check user still exists and is super admin
    const user = await User.findById(req.user._id);
    if (!user || user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Super admin privileges revoked or user not found' });
    }

    next();
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Check if user's account is approved (for regular users)
export const checkAccountStatus = (req, res, next) => {
  try {
    const user = req.user;
    
    // Super admins bypass this check
    if (user.role === 'superadmin') {
      return next();
    }

    // Check account status
    switch (user.accountStatus) {
      case 'pending':
        return res.status(403).json({ 
          message: "Your account is pending approval. Please wait for admin verification.",
          accountStatus: 'pending'
        });
      case 'rejected':
        return res.status(403).json({ 
          message: `Your account has been rejected. Reason: ${user.rejectionReason}`,
          accountStatus: 'rejected'
        });
      case 'suspended':
        return res.status(403).json({ 
          message: `Your account has been suspended. Reason: ${user.rejectionReason}`,
          accountStatus: 'suspended'
        });
      case 'approved':
        return next();
      default:
        return res.status(403).json({ 
          message: "Invalid account status",
          accountStatus: user.accountStatus
        });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};