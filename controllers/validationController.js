// controllers/validationController.js
import User from '../models/User.js';
import { getGfs } from '../config/gridfs.js';
import { sendEmail, buildHtmlTemplate, escapeHtml } from '../config/email.js';
import mongoose from 'mongoose';

// Get all pending validations
export const getPendingValidations = async (req, res) => {
  try {
    const pendingUsers = await User.find({ 
      accountStatus: 'pending',
      role: { $in: ['student', 'seller', 'admin'] }
    })
    .select('-password -token -resetCode -verificationCode')
    .sort({ createdAt: -1 });

    res.json({
      message: 'Pending validations retrieved successfully',
      count: pendingUsers.length,
      users: pendingUsers
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get validation details for a specific user
export const getValidationDetails = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await User.findById(userId)
      .select('-password -token -resetCode -verificationCode')
      .populate('validatedBy', 'first_name last_name email');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      message: 'User validation details retrieved successfully',
      user: user
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Approve user account
export const approveUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const superAdminId = req.user._id;

    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can approve users' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.accountStatus !== 'pending') {
      return res.status(400).json({ 
        message: `User account is already ${user.accountStatus}` 
      });
    }

    // Update user status
    user.accountStatus = 'approved';
    user.validatedBy = superAdminId;
    user.validatedAt = new Date();
    user.rejectionReason = undefined; // Clear any previous rejection reason

    await user.save();

    try {
      const displayName = (user.fullname || `${user.first_name || ''} ${user.last_name || ''}`.trim()) || 'there';
      const subject = 'CampusCoin Account Approved';
      const text = `Hi ${displayName},\n\nGreat news! Your CampusCoin account has been approved. You can now log in and start using all platform features.\n\nIf you have any questions, feel free to reach out to us.\n\nCheers,\nCampusCoin Team`;
      // use the shared HTML template
      const html = buildHtmlTemplate({
        preheader: 'Your CampusCoin account has been approved',
        headline: 'Account Approved',
        body: `<p>Hi ${displayName},</p><p>Great news! Your CampusCoin account has been <strong>approved</strong>.</p><p>You can now log in and start using all platform features.</p>`,
        ctaText: 'Go to CampusCoin',
        ctaUrl: 'http://localhost:5173/login',
      });
      await sendEmail({ to: user.email, subject, text, html });
    } catch (emailError) {
      console.error('Failed to send approval email:', emailError);
    }

    res.json({
      message: 'User account approved successfully',
      user: {
        id: user._id,
        fullName: user.fullname,
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
        validatedAt: user.validatedAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Reject user account
export const rejectUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const superAdminId = req.user._id;

    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can reject users' });
    }

    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.accountStatus !== 'pending') {
      return res.status(400).json({ 
        message: `User account is already ${user.accountStatus}` 
      });
    }

    // Update user status
    user.accountStatus = 'rejected';
    user.validatedBy = superAdminId;
    user.validatedAt = new Date();
    user.rejectionReason = reason.trim();

    await user.save();

    try {
      const displayName = (user.fullname || `${user.first_name || ''} ${user.last_name || ''}`.trim()) || 'there';
      const subject = 'CampusCoin Account Application Update';
      const text = `Hi ${displayName},\n\nThank you for your interest in CampusCoin. After reviewing your submission, we’re unable to approve your account at this time.\n\nReason provided: ${user.rejectionReason}\n\nYou’re welcome to update your documents or information and apply again. If you believe this decision was made in error, please contact support.\n\nRegards,\nCampusCoin Team`;
      // use the shared HTML template
      const html = buildHtmlTemplate({
        preheader: 'Update on your CampusCoin application',
        headline: 'Application Update',
        // Put the actual reason inside the first <strong> so the template's code box highlights it
   body: `<p>Hi ${displayName},</p>
     <p>After reviewing your submission, we’re unable to approve your account at this time.</p>
     <p>Reason: <strong>${escapeHtml(user.rejectionReason)}</strong></p>
     <p>You’re welcome to update your documents or information and apply again. If you believe this decision was made in error, please contact support.</p>`,
        ctaText: 'Resubmit Documents',
        ctaUrl: 'http://localhost:5173/resubmit-documents'
      });
      await sendEmail({ to: user.email, subject, text, html });
    } catch (emailError) {
      console.error('Failed to send rejection email:', emailError);
    }

    res.json({
      message: 'User account rejected successfully',
      user: {
        id: user._id,
        fullName: user.fullname,
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
        rejectionReason: user.rejectionReason,
        validatedAt: user.validatedAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Suspend user account
export const suspendUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const superAdminId = req.user._id;

    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can suspend users' });
    }

    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'Suspension reason is required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'superadmin') {
      return res.status(403).json({ message: 'Cannot suspend super admin accounts' });
    }

    // Update user status
    user.accountStatus = 'suspended';
    user.validatedBy = superAdminId;
    user.validatedAt = new Date();
    user.rejectionReason = reason.trim();
    user.token = undefined; // Force logout

    await user.save();

    res.json({
      message: 'User account suspended successfully',
      user: {
        id: user._id,
        fullName: user.fullname,
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
        rejectionReason: user.rejectionReason,
        validatedAt: user.validatedAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Reactivate suspended user
export const reactivateUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const superAdminId = req.user._id;

    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can reactivate users' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.accountStatus !== 'suspended') {
      return res.status(400).json({ 
        message: `User account is not suspended. Current status: ${user.accountStatus}` 
      });
    }

    // Update user status
    user.accountStatus = 'approved';
    user.validatedBy = superAdminId;
    user.validatedAt = new Date();
    user.rejectionReason = undefined;

    await user.save();

    res.json({
      message: 'User account reactivated successfully',
      user: {
        id: user._id,
        fullName: user.fullname,
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
        validatedAt: user.validatedAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get document file
export const getDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    
    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can view documents' });
    }

    if (!mongoose.Types.ObjectId.isValid(documentId)) {
      return res.status(400).json({ message: 'Invalid document ID' });
    }

    const gfs = getGfs();
    
    // Find the file
    const file = await gfs.find({ _id: new mongoose.Types.ObjectId(documentId) }).toArray();
    
    if (!file || file.length === 0) {
      return res.status(404).json({ message: 'Document not found' });
    }

    const fileDoc = file[0];
    
    // Check if file is an image or PDF
    if (fileDoc.contentType === 'image/jpeg' || 
        fileDoc.contentType === 'image/png' || 
        fileDoc.contentType === 'image/jpg' ||
        fileDoc.contentType === 'application/pdf') {
      
      res.set('Content-Type', fileDoc.contentType);
      res.set('Content-Disposition', `inline; filename="${fileDoc.filename}"`);
      
      const downloadStream = gfs.openDownloadStream(new mongoose.Types.ObjectId(documentId));
      downloadStream.pipe(res);
      
    } else {
      res.status(400).json({ message: 'Invalid file type' });
    }
    
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get validation statistics
export const getValidationStats = async (req, res) => {
  try {
    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can view validation statistics' });
    }

    const [roleBreakdown, totalUsers, pendingCount, approvedCount, rejectedCount, suspendedCount, recentValidations] = await Promise.all([
      User.aggregate([
        {
          $match: {
            role: { $in: ['student', 'seller', 'admin'] }
          }
        },
        {
          $group: {
            _id: {
              role: '$role',
              status: '$accountStatus'
            },
            count: { $sum: 1 }
          }
        },
        {
          $group: {
            _id: '$_id.role',
            statuses: {
              $push: {
                status: '$_id.status',
                count: '$count'
              }
            },
            total: { $sum: '$count' }
          }
        }
      ]),
      User.countDocuments(),
      User.countDocuments({ accountStatus: 'pending' }),
      User.countDocuments({ accountStatus: 'approved' }),
      User.countDocuments({ accountStatus: 'rejected' }),
      User.countDocuments({ accountStatus: 'suspended' }),
      User.find({ accountStatus: 'approved' })
        .sort({ validatedAt: -1 })
        .limit(10)
        .select('_id first_name last_name email accountStatus validatedAt role createdAt')
    ]);

    res.json({
      totalUsers,
      totalPending: pendingCount,
      totalApproved: approvedCount,
      totalRejected: rejectedCount,
      totalSuspended: suspendedCount,
      recentValidations,
      roleStatusBreakdown: roleBreakdown
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get validation statistics', error: error.message });
  }
};

// Get all users (for super admin management)
export const getAllUsersForSuperAdmin = async (req, res) => {
  try {
    // Verify super admin role
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only super admins can view all users' });
    }

    const { page = 1, limit = 10, role, status } = req.query;
    
    let filter = { role: { $in: ['student', 'seller', 'admin'] } };
    
    if (role && ['student', 'seller', 'admin'].includes(role)) {
      filter.role = role;
    }
    
    if (status && ['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      filter.accountStatus = status;
    }

    const skip = (page - 1) * limit;

    const users = await User.find(filter)
      .select('-password -token -resetCode -verificationCode')
      .populate('validatedBy', 'first_name last_name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const totalUsers = await User.countDocuments(filter);

    res.json({
      message: 'Users retrieved successfully',
      users: users,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalUsers / limit),
        totalUsers: totalUsers,
        hasNext: skip + users.length < totalUsers,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};