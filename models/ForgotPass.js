// models/ForgotPass.js
import mongoose from 'mongoose';

const forgotPassSchema = new mongoose.Schema({
  email: { type: String, required: true },
  code: { type: String, required: true }, // 6-digit code
  createdAt: { type: Date, default: Date.now, expires: 3600 }, // expires after 1 hour
  codeExpires: { type: Date, required: true }, // explicit code expiration
  used: { type: Boolean, default: false },
  ip: { type: String }, // for audit
  userAgent: { type: String } // for audit
});

const ForgotPass = mongoose.model('ForgotPass', forgotPassSchema);
export default ForgotPass;
