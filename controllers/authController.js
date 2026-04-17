// controllers/authController.js - Updated with document validation
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { sendVerificationEmail, sendEmail, buildHtmlTemplate, escapeHtml } from "../config/email.js";
import { getGfs } from '../config/gridfs.js';

import ForgotPass from '../models/ForgotPass.js';
// forgot password request flow
export const requestForgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    // Check if user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: 'No account found with that email address.' });
    }

    // Generate 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const codeExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now
    const ip = req.ip || req.headers['x-forwarded-for'] || '';
    const userAgent = req.headers['user-agent'] || '';

    // Overwrite any existing ForgotPass entry for this email
    await ForgotPass.findOneAndUpdate(
      { email },
      { code, codeExpires, used: false, ip, userAgent, createdAt: new Date() },
      { upsert: true, new: true }
    );

    // Send email with code
    const { sendForgotPasswordEmail } = await import('../config/email.js');
    await sendForgotPasswordEmail(email, code);

    res.json({ message: 'Verification code sent to email.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// Capitalize first letter
const capitalizeFirst = (str) => {
  if (!str || str === "N/A") return str;
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

// Upload file to GridFS
const uploadFileToGridFS = async (file, filename) => {
  return new Promise((resolve, reject) => {
    const gfs = getGfs();
    const uploadStream = gfs.openUploadStream(filename, {
      contentType: file.mimetype
    });

    uploadStream.on('finish', () => {
      resolve(uploadStream.id);
    });

    uploadStream.on('error', (error) => {
      reject(error);
    });

    uploadStream.end(file.buffer);
  });
};

const getResubmissionRequirements = (role) => {
  switch (role) {
    case 'student':
      return [
        {
          field: 'studentId',
          label: 'Updated Student ID (image or PDF)',
          description: 'Submit a clear photo or PDF of your official student ID.'
        }
      ];
    case 'seller':
      return [
        {
          field: 'birCertificate',
          label: 'BIR Certificate (image or PDF)',
          description: 'Upload the latest BIR certificate for your business.'
        },
        {
          field: 'businessPermit',
          label: 'Business Permit (image or PDF)',
          description: 'Include a valid local business permit.'
        }
      ];
    case 'admin':
      return [
        {
          field: 'teachingCredential',
          label: 'Teaching Credential (TCP or LPT)',
          description: 'Provide a clear copy of your TCP or LPT credential.'
        }
      ];
    default:
      return [];
  }
};

// Register - Updated with document validation
export const register = async (req, res) => {
  try {
    const { 
      first_name, 
      middle_name, 
      last_name, 
      suffix, 
      email, 
      password, 
      role, 
      course,
      credentialType, // For admin: 'TCP' or 'LPT'
      businessName,   // For seller
      businessType,   // For seller
      businessAddress // For seller
    } = req.body;

    // Validation for names and suffix not to contain numbers
    const nameFields = { first_name, middle_name, last_name, suffix };
    for (const field in nameFields) {
      const value = nameFields[field];
      if (value && /\d/.test(value)) {
        return res.status(400).json({ message: `${field.replace('_', ' ')} cannot contain numbers` });
      }
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: "Email is already in use" });

    const hashedPassword = await bcrypt.hash(password, 10);

    let userData = {
      first_name: capitalizeFirst(first_name),
      middle_name: middle_name ? capitalizeFirst(middle_name) : null,
      last_name: capitalizeFirst(last_name),
      suffix: suffix || null,
      email,
      password: hashedPassword,
      role,
      isVerified: false,
      accountStatus: 'pending', // All new users start as pending
      documents: {}
    };

    // Handle student registration
    if (role === 'student') {
      if (!course) {
        return res.status(400).json({ message: "Course is required for students" });
      }
      if (!req.body.student_id) {
        return res.status(400).json({ message: "Student ID number is required" });
      }
      // Validate format: must be XX-XXXX-XXXXXX (2 digits - 4 digits - 6 digits)
      const studentIdPattern = /^\d{2}-\d{4}-\d{6}$/;
      if (!studentIdPattern.test(req.body.student_id)) {
        return res.status(400).json({ message: "Student ID must be in the format XX-XXXX-XXXXXX (2 digits - 4 digits - 6 digits)" });
      }
      // Check uniqueness
      const existing = await User.findOne({ student_id: req.body.student_id });
      if (existing) {
        return res.status(400).json({ message: "Student ID already exists" });
      }
      if (!req.files || !req.files.studentId) {
        return res.status(400).json({ message: "Student ID image is required" });
      }
      // Upload student ID document
      const studentIdFile = req.files.studentId[0];
      const studentIdFileId = await uploadFileToGridFS(
        studentIdFile, 
        `student_id_${email}_${Date.now()}`
      );
      userData.course = course;
      userData.student_id = req.body.student_id;
      userData.documents.studentId = studentIdFileId;
    }

    // Handle seller registration
    else if (role === 'seller') {
      if (!businessName || !businessType || !businessAddress) {
        return res.status(400).json({ 
          message: "Business name, type, and address are required for sellers" 
        });
      }

      if (!req.files || !req.files.birCertificate || !req.files.businessPermit) {
        return res.status(400).json({ 
          message: "BIR Certificate and Business Permit are required for sellers" 
        });
      }

      // Upload BIR certificate
      const birFile = req.files.birCertificate[0];
      const birFileId = await uploadFileToGridFS(
        birFile, 
        `bir_certificate_${email}_${Date.now()}`
      );

      // Upload business permit
      const permitFile = req.files.businessPermit[0];
      const permitFileId = await uploadFileToGridFS(
        permitFile, 
        `business_permit_${email}_${Date.now()}`
      );

      userData.businessInfo = {
        businessName,
        businessType,
        businessAddress
      };
      userData.documents.birCertificate = birFileId;
      userData.documents.businessPermit = permitFileId;
    }

    // Handle admin registration
    else if (role === 'admin') {
      if (!credentialType || !['TCP', 'LPT'].includes(credentialType)) {
        return res.status(400).json({ 
          message: "Credential type must be either 'TCP' or 'LPT' for admins" 
        });
      }

      if (!req.files || !req.files.teachingCredential) {
        return res.status(400).json({ 
          message: "Teaching credential (TCP or LPT) is required for admins" 
        });
      }

      // Upload teaching credential
      const credentialFile = req.files.teachingCredential[0];
      const credentialFileId = await uploadFileToGridFS(
        credentialFile, 
        `teaching_credential_${email}_${Date.now()}`
      );

      userData.documents.teachingCredential = credentialFileId;
      userData.documents.credentialType = credentialType;
    }

    // Generate verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const verificationCodeExpires = new Date(Date.now() + 15 * 60 * 1000); // expires in 15 mins
    userData.verificationCode = verificationCode;
    userData.verificationCodeExpires = verificationCodeExpires;

    const user = new User(userData);
    await user.save();

    // Send verification email
    await sendVerificationEmail(email, verificationCode);

    res.status(201).json({ 
      message: `${role.charAt(0).toUpperCase() + role.slice(1)} registered successfully. Please check your email for the verification code. Your account is pending approval.` 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Login - Updated with account status check
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Incorrect password" });
    }

    // Check if email is verified
    if (!user.isVerified) {
      return res.status(400).json({ 
        message: "Please verify your email before logging in",
        requiresVerification: true
      });
    }

    // Check account status (except for superadmin)
    if (user.role !== 'superadmin') {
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
      }
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
    user.token = token;

    if (user.role === 'admin' || user.role === 'superadmin') {
      user.adminStatus = 'active';
    }

    await user.save();

    res.json({ 
      message: "Login successful", 
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
        fullName: user.fullname
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Create Super Admin (One-time setup function)
export const createSuperAdmin = async (req, res) => {
  try {
    const { email, password, first_name, last_name, secret_key } = req.body;

    // Check if super admin already exists
    const existingSuperAdmin = await User.findOne({ role: 'superadmin' });
    if (existingSuperAdmin) {
      return res.status(400).json({ message: 'Super admin already exists' });
    }

    // Verify secret key (you should set this in your environment variables)
    if (secret_key !== process.env.superadmin_SECRET_KEY) {
      return res.status(403).json({ message: 'Invalid secret key' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const superAdmin = new User({
      first_name: capitalizeFirst(first_name),
      last_name: capitalizeFirst(last_name),
      email,
      password: hashedPassword,
      role: 'superadmin',
      isVerified: true,
      accountStatus: 'approved'
    });

    await superAdmin.save();

    res.status(201).json({ 
      message: 'Super admin created successfully',
      superAdmin: {
        id: superAdmin._id,
        email: superAdmin.email,
        fullName: superAdmin.fullname,
        role: superAdmin.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Email Verification
export const verifyEmail = async (req, res) => {
  try {
    const { email, code } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });
    if (user.isVerified) return res.status(400).json({ message: "User already verified" });

    if (user.verificationCode !== code) {
      return res.status(400).json({ message: "Invalid verification code" });
    }

    if (user.verificationCodeExpires && user.verificationCodeExpires < new Date()) {
      return res.status(400).json({ message: "Verification code expired" });
    }

    user.isVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpires = undefined;
    await user.save();

    res.json({ 
      message: "Email verified successfully. Your account is now pending admin approval.",
      accountStatus: user.accountStatus
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Resend Verification Code
export const resendVerificationCode = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });
    if (user.isVerified) return res.status(400).json({ message: "User already verified" });
    
    // Generate a new 6-digit code
    const newCode = Math.floor(100000 + Math.random() * 900000).toString();
    const verificationCodeExpires = new Date(Date.now() + 15 * 60 * 1000);
    
    user.verificationCode = newCode;
    user.verificationCodeExpires = verificationCodeExpires;
    await user.save();
    
    await sendVerificationEmail(email, newCode);
    res.json({ message: "Verification code resent. Please check your email." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const initiateResubmission = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await User.findOne({ email }).select(
      'first_name middle_name last_name suffix email role accountStatus rejectionReason documents businessInfo course student_id isVerified'
    );

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.isVerified) {
      return res.status(400).json({ message: "Please verify your email before resubmitting documents." });
    }

    if (user.accountStatus !== 'rejected') {
      return res.status(403).json({ message: "Only rejected accounts can resubmit documents." });
    }

    const requirements = getResubmissionRequirements(user.role);

    return res.json({
      message: "Resubmission allowed",
      user: {
        id: user._id,
        fullName: user.fullname,
        email: user.email,
        role: user.role,
        rejectionReason: user.rejectionReason,
        requirements,
        course: user.course || null,
        studentId: user.student_id || null,
        businessInfo: user.businessInfo || null,
        credentialType: user.documents?.credentialType || null
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

export const submitResubmission = async (req, res) => {
  try {
    const { email, credentialType, businessName, businessType, businessAddress } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.isVerified) {
      return res.status(400).json({ message: "Please verify your email before resubmitting documents." });
    }

    if (user.accountStatus !== 'rejected') {
      return res.status(403).json({ message: "Only rejected accounts can resubmit documents." });
    }

    const timestamp = Date.now();

    if (user.role === 'student') {
      if (!req.files || !req.files.studentId || !req.files.studentId[0]) {
        return res.status(400).json({ message: 'Student ID document is required for resubmission.' });
      }

      const studentIdFile = req.files.studentId[0];
      const studentIdFileId = await uploadFileToGridFS(
        studentIdFile,
        `student_id_resubmit_${email}_${timestamp}`
      );
      user.documents.studentId = studentIdFileId;
    } else if (user.role === 'seller') {
      const missingDocs = [];
      if (!req.files || !req.files.birCertificate || !req.files.birCertificate[0]) {
        missingDocs.push('BIR Certificate');
      }
      if (!req.files || !req.files.businessPermit || !req.files.businessPermit[0]) {
        missingDocs.push('Business Permit');
      }

      if (missingDocs.length) {
        return res.status(400).json({ message: `Please upload: ${missingDocs.join(', ')}` });
      }

      const birFile = req.files.birCertificate[0];
      const birFileId = await uploadFileToGridFS(
        birFile,
        `bir_certificate_resubmit_${email}_${timestamp}`
      );

      const permitFile = req.files.businessPermit[0];
      const permitFileId = await uploadFileToGridFS(
        permitFile,
        `business_permit_resubmit_${email}_${timestamp}`
      );

      const nameValue = (businessName || user.businessInfo?.businessName || '').trim();
      const typeValue = (businessType || user.businessInfo?.businessType || '').trim();
      const addressValue = (businessAddress || user.businessInfo?.businessAddress || '').trim();

      if (!nameValue || !typeValue || !addressValue) {
        return res.status(400).json({ message: 'Business name, type, and address are required.' });
      }

      user.documents.birCertificate = birFileId;
      user.documents.businessPermit = permitFileId;
      user.businessInfo = {
        businessName: nameValue,
        businessType: typeValue,
        businessAddress: addressValue
      };
    } else if (user.role === 'admin') {
      if (!req.files || !req.files.teachingCredential || !req.files.teachingCredential[0]) {
        return res.status(400).json({ message: 'Teaching credential document is required for resubmission.' });
      }

      const credential = (credentialType || user.documents?.credentialType || '').toUpperCase();
      if (!['TCP', 'LPT'].includes(credential)) {
        return res.status(400).json({ message: 'Credential type must be either TCP or LPT.' });
      }

      const credentialFile = req.files.teachingCredential[0];
      const credentialFileId = await uploadFileToGridFS(
        credentialFile,
        `teaching_credential_resubmit_${email}_${timestamp}`
      );

      user.documents.teachingCredential = credentialFileId;
      user.documents.credentialType = credential;
    } else {
      return res.status(400).json({ message: 'Unsupported role for document resubmission.' });
    }

    user.accountStatus = 'pending';
    user.rejectionReason = undefined;
    user.validatedBy = undefined;
    user.validatedAt = undefined;

    await user.save();

    try {
      const displayName = user.fullname || user.email;
      const subject = 'CampusCoin Documents Resubmitted';
      const text = `Hi ${displayName},\n\nThanks for resubmitting your documents. Your account is now pending admin review. We'll notify you once the review is complete.\n\nRegards,\nCampusCoin Team`;
      const html = buildHtmlTemplate({
        preheader: 'We received your updated documents',
        headline: 'Documents Received',
        body: `<p>Hi ${escapeHtml(displayName)},</p>
               <p>Thanks for resubmitting your documents. Our validation team will review them shortly.</p>
               <p>We’ll notify you by email as soon as the review is complete.</p>`,
        ctaText: 'Visit CampusCoin',
        ctaUrl: process.env.FRONTEND_URL || 'http://localhost:5173/login'
      });

      await sendEmail({ to: user.email, subject, text, html });
    } catch (emailErr) {
      console.error('Failed to send resubmission email:', emailErr);
    }

    return res.json({
      message: 'Documents resubmitted successfully. Your account is now pending review.'
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// Logout
export const logout = async (req, res) => {
  try {
    const user = req.user; // User available : authMiddleware

    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    if (user.role === 'admin' || user.role === 'superadmin') {
      user.adminStatus = 'inactive';
    }

    user.token = undefined;
    await user.save();

    res.json({ message: "Logout successful" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Reset Password
export const resetPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    const user = req.user; // User available : authMiddleware
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // Check old password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    // Check new passwords match
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({ message: "New passwords do not match" });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    user.token = undefined;
    await user.save();

    res.json({ message: "Password reset successful. Please log in again." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Request Password Reset
export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });

    // Generate a 6-digit reset code
    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();

    user.resetCode = resetCode;
    user.resetCodeExpires = Date.now() + 15 * 60 * 1000; // expires in 15 mins
    await user.save();

    // send email with reset code
    await sendVerificationEmail(email, resetCode);

    res.json({ message: "Password reset code sent to email." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Verify Reset Code
export const verifyResetCode = async (req, res) => {
  try {
    const { email, code } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });

    if (!user.resetCode || user.resetCode !== code) {
      return res.status(400).json({ message: "Invalid or expired reset code" });
    }

    if (user.resetCodeExpires < Date.now()) {
      return res.status(400).json({ message: "Reset code expired" });
    }

    res.json({ message: "Reset code verified. You can now reset your password." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Reset Password (Forgot Password)
export const resetForgotPassword = async (req, res) => {
  try {
    const { email, code, newPassword, confirmPassword } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });

    // Check ForgotPass collection for code/email match and expiration
    const forgotPass = await ForgotPass.findOne({ email, code, used: false });
    if (!forgotPass || forgotPass.codeExpires < new Date()) {
      return res.status(400).json({ message: `Verification error. Please enter the correct code sent to ${email}` });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    // Prevent using the same password as the old one
    const isSame = await bcrypt.compare(newPassword, user.password);
    if (isSame) {
      return res.status(400).json({ message: "New password cannot be the same as your old password" });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    // Mark code as used
    forgotPass.used = true;
    await forgotPass.save();

    await user.save();

    res.json({ message: "Password reset successful. Please log in again." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get Authenticated User Data
export const profile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password -token -resetCode -verificationCode')
      .populate('validatedBy', 'first_name last_name email');
      
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(200).json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getBalanceStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).lean();

    if (!user) return res.status(404).json({ error: 'User not found' });

    const now = new Date();
    const last = user.lastUpdated ? new Date(user.lastUpdated) : new Date(0);
    let todayBalance = user.todayBalance || 0;
    if (now.toDateString() !== last.toDateString()) {
      // day has passed: zero today balance
      todayBalance = 0;
    }

    res.json({
      balance: user.balance || 0,
      today: todayBalance,
      thisWeek: user.thisWeekBalance || 0,
      lastWeek: user.lastWeekBalance || 0,
      history: user.balanceHistory || []
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};