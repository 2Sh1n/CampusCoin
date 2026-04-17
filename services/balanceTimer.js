// services/cronService.js
import cron from 'node-cron';
import { resetWeeklyBalancesForAllUsers } from './balanceService.js';

export function initCronJobs() {
  // Weekly reset every Sunday 00:00 (Manila time)
  cron.schedule('0 0 * * 0', async () => {
    console.log('Running weekly balance reset (cron) at', new Date().toISOString());
    try {
      await resetWeeklyBalancesForAllUsers();
    } catch (err) {
      console.error('Weekly balance reset failed', err);
    }
  }, {
    scheduled: true,
    timezone: 'Asia/Manila'
  });
}