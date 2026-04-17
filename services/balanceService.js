// services/balanceService.js
import User from '../models/User.js';

export async function applyBalanceGain(user, amount) {
  if (!user) throw new Error('User is required');
  amount = Number(amount || 0);
  if (amount === 0) return user;

  const now = new Date();

  // Reset todayBalance if lastUpdated is from previous day
  const last = user.lastUpdated ? new Date(user.lastUpdated) : null;
  if (!last || now.toDateString() !== last.toDateString()) {
    user.todayBalance = 0;
  }

  // Add amounts
  user.balance = (user.balance || 0) + amount;
  user.todayBalance = (user.todayBalance || 0) + amount;
  user.thisWeekBalance = (user.thisWeekBalance || 0) + amount;

  // Append history
  user.balanceHistory = user.balanceHistory || [];
  user.balanceHistory.push({ amount, date: now });

  // Update lastUpdated **after adding**
  user.lastUpdated = now;

  await user.save();
  return user;
}

export async function resetWeeklyBalancesForAllUsers() {
  const users = await User.find();
  const now = new Date();
  const resetTime = new Date(now);
  resetTime.setHours(0, 0, 0, 0);

  for (const user of users) {
    try {
      // Prevent double reset (check lastWeeklyReset)
      const lastReset = user.lastWeeklyReset ? new Date(user.lastWeeklyReset) : null;
      if (lastReset && lastReset >= resetTime) {
        // already reset this exact day
        continue;
      }
    // if (lastReset && lastReset.toDateString() === now.toDateString()) {
    //   continue;
    // }

      // Roll over
      user.lastWeekBalance = user.thisWeekBalance || 0;
      user.thisWeekBalance = 0;
      user.todayBalance = 0;
      user.balanceHistory = [];

      user.lastWeeklyReset = now;
      user.lastUpdated = now;

      await user.save({ validateBeforeSave: false });
    } catch (err) {
      console.error('Failed to reset balances for user', user._id, err);
      // continue
    }
  }
}