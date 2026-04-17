// models/User.js - Updated with validation system
import mongoose from "mongoose";

const suffixEnum = [
  "Jr", "Sr", "II", "III", "IV", "V",
  "MD", "PhD", "Esq", "CPA", "DDS"
];

const balanceHistorySchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  date: { type: Date, default: Date.now }
}, { _id: false });

const userSchema = new mongoose.Schema({
  first_name: { type: String, required: true },
  middle_name: { type: String, default: null },
  last_name: { type: String, required: true },
  suffix: { type: String, enum: suffixEnum, default: null },
  email: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["student", "seller", "admin", "superadmin"], default: "student" },
  course: {
    type: String,
    required: function() { return this.role === 'student'; },
    default: null
  },
  student_id: {
    type: String,
    required: function() { return this.role === 'student'; },
    default: null
  },
  token: { type: String },
  balance: {
    type: Number,
    default: 0,
    min: 0,
  },
  todayBalance: { type: Number, default: 0 },
  thisWeekBalance: { type: Number, default: 0 },
  lastWeekBalance: { type: Number, default: 0 },
  lastUpdated: { type: Date, default: Date.now },
  lastWeeklyReset: { type: Date, default: null },
  balanceHistory: { type: [balanceHistorySchema], default: [] },
  isVerified: {
    type: Boolean,
    default: false,
  },
  verificationCode: {
    type: String,
  },
  verificationCodeExpires: { 
    type: Date 
  },
  resetCode: {
    type: String,
  },
  resetCodeExpires: {
    type: Date,
  },
  
  // Account validation system
  accountStatus: {
    type: String,
    enum: ["pending", "approved", "rejected", "suspended"],
    default: "pending"
  },
  
  // Documents for validation
  documents: {
    // For students - ID image
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      required: function() { return this.role === 'student'; }
    },
    
    // For sellers - BIR and Business Permit
    birCertificate: {
      type: mongoose.Schema.Types.ObjectId,
      required: function() { return this.role === 'seller'; }
    },
    businessPermit: {
      type: mongoose.Schema.Types.ObjectId,
      required: function() { return this.role === 'seller'; }
    },
    
    // For admins - TCP or LPT
    teachingCredential: {
      type: mongoose.Schema.Types.ObjectId,
      required: function() { return this.role === 'admin'; }
    },
    credentialType: {
      type: String,
      enum: ["TCP", "LPT"],
      required: function() { return this.role === 'admin'; }
    }
  },
  
  // Validation tracking
  validatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // References superadmin who validated
  },
  validatedAt: {
    type: Date
  },
  rejectionReason: {
    type: String
  },
  adminStatus: {
    type: String,
    enum: ["active", "inactive"],
    default: "inactive",
    required: function() { return this.role === 'admin' || this.role === 'superadmin'; }
  },
  
  // Additional seller information
  businessInfo: {
    businessName: {
      type: String,
      required: function() { return this.role === 'seller'; }
    },
    businessType: {
      type: String,
      required: function() { return this.role === 'seller'; }
    },
    businessAddress: {
      type: String,
      required: function() { return this.role === 'seller'; }
    }
  },

  // Last seen online
  lastSeen: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

userSchema.virtual('fullname').get(function() {
  let fullname = this.first_name;
  if (this.middle_name) {
    fullname += ` ${this.middle_name}`;
  }
  fullname += ` ${this.last_name}`;
  if (this.suffix) {
    fullname += ` ${this.suffix}`;
  }
  return fullname;
});

// Index for faster queries
userSchema.index({ role: 1, accountStatus: 1 });
userSchema.index({ email: 1 });
userSchema.index({ student_id: 1 }, { sparse: true });

export default mongoose.model("User", userSchema);