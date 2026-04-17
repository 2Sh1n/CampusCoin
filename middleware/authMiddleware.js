// middleware/authMiddleware.js - Updated with account status integration
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const authMiddleware = async (req, res, next) => {
  try {
    // check for token in headers
    const authHeader = req.headers["authorization"];
    if (!authHeader) {
      return res.status(401).json({ message: "No token provided" });
    }

    // Bearer <token>
    const token = authHeader.split(" ")[1];
    if (!token) {
      return res.status(401).json({ message: "Token missing" });
    }

    // verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // find user in DB with additional fields
    const user = await User.findById(decoded.id)
      .select('-resetCode -verificationCode')
      .populate('validatedBy', 'first_name last_name email');
      
    if (!user || user.token !== token) {
      return res.status(401).json({ message: "Invalid token" });
    }

    // Check if user is verified
    if (!user.isVerified) {
      return res.status(403).json({ 
        message: "Please verify your email before accessing this resource",
        requiresVerification: true
      });
    }

    // attach user to request
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: "Invalid token" });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: "Token expired" });
    }
    res.status(401).json({ message: "Unauthorized", error: error.message });
  }
};

// Admin protection middleware (now includes account status check)
export const adminProtect = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required" });
  }

  if (req.user.role !== 'admin' && req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
  }

  // Check account status for regular admins (superadmin bypasses this)
  if (req.user.role === 'admin' && req.user.accountStatus !== 'approved') {
    return res.status(403).json({ 
      message: 'Admin account not approved',
      accountStatus: req.user.accountStatus
    });
  }

  next();
};

// Seller protection middleware
export const sellerProtect = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required" });
  }

  if (req.user.role !== 'seller' && req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Access denied. Seller privileges required.' });
  }

  // Check account status for sellers (superadmin bypasses this)
  if (req.user.role === 'seller' && req.user.accountStatus !== 'approved') {
    return res.status(403).json({ 
      message: 'Seller account not approved',
      accountStatus: req.user.accountStatus
    });
  }

  next();
};

// Student protection middleware
export const studentProtect = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required" });
  }

  if (req.user.role !== 'student' && req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Access denied. Student privileges required.' });
  }

  // Check account status for students (superadmin bypasses this)
  if (req.user.role === 'student' && req.user.accountStatus !== 'approved') {
    return res.status(403).json({ 
      message: 'Student account not approved',
      accountStatus: req.user.accountStatus
    });
  }

  next();
};

export default authMiddleware;