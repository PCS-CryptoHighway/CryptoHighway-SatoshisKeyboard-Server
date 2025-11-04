import cron from 'node-cron';
import logger from '../core/config/logger';
import { processCaravanStatusUpdates } from './caravan.job';

export const initializeJobs = () => {
  logger.info('Scheduler service initializing...');

  /**
   * CRON TAKVİMİ: '1 0 * * *'
   * Dakika: 1 (Gecikme sorunlarını önlemek için 00:01)
   * Saat: 0 (Gece 12 UTC)
   * Gün: * (Her gün)
   * Ay: * (Her ay)
   * Haftanın Günü: * (Her gün)
   */
  cron.schedule(
    '1 0 * * *',
    async () => {
      logger.info('cron:caravan.job.triggered', {
        time: new Date().toISOString(),
      });
      await processCaravanStatusUpdates();
      logger.info('cron:caravan.job.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  logger.info('Scheduler service initialized. [1] jobs running.');
};
