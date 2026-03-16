import cron from 'node-cron';
import logger from '../core/config/logger';
import { processCaravanStatusUpdates } from './caravan.job';
import { processDailyRewardReminders } from './reward.job';
import { processDailyWalletSnapshots } from './wallet.job';
import { ACTIVE_LEADERBOARDS } from '../features/leaderboard/leaderboard.config';
import { distributeLeaderboardRewards } from '../features/leaderboard/reward/leaderboard.reward.service';
import { processExpiredMarketOrders } from './market.order.expiration.job';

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

  // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civarı)
  cron.schedule(
    '0 7 * * *',
    async () => {
      logger.info('cron:reward.reminder.triggered', {
        time: new Date().toISOString(),
      });
      const sentCount = await processDailyRewardReminders();
      logger.info('cron:reward.reminder.completed', {
        time: new Date().toISOString(),
        sentCount,
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Hourly Wallet Snapshot (Rolling PnL desteği için)
  cron.schedule(
    '0 * * * *',
    async () => {
      logger.info('cron:wallet.snapshot.triggered', {
        time: new Date().toISOString(),
      });
      await processDailyWalletSnapshots();
      logger.info('cron:wallet.snapshot.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Trading bot execution - Her 5 dakikada bir botları çalıştır
  cron.schedule(
    '*/5 * * * *',
    async () => {
      logger.info('cron:bot.trading.triggered', {
        time: new Date().toISOString(),
      });
      // Import dynamically to avoid circular deps
      const { enqueueBotExecution } = await import('../features/bot/bot.queue');
      await enqueueBotExecution({ type: 'RUN_ALL_BOTS' });
      logger.info('cron:bot.trading.queued', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Marketplace 24h stats güncelleme - Her 5 dakikada bir
  cron.schedule(
    '*/5 * * * *',
    async () => {
      logger.info('cron:marketplace.24hStats.triggered', {
        time: new Date().toISOString(),
      });
      const { update24hStats } = await import('../features/marketplace/pair/trade.pair.service');
      await update24hStats();
      logger.info('cron:marketplace.24hStats.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Expire old marketplace LIMIT orders - Her dakika
  cron.schedule(
    '* * * * *',
    async () => {
      logger.info('cron:marketplace.expiredOrders.triggered', {
        time: new Date().toISOString(),
      });
      const result = await processExpiredMarketOrders();
      logger.info('cron:marketplace.expiredOrders.completed', {
        time: new Date().toISOString(),
        ...result,
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Leaderboard Rewards - Daily 00:05 UTC
  cron.schedule(
    '5 0 * * *',
    async () => {
      logger.info('cron:leaderboard.rewards.triggered', {
        time: new Date().toISOString(),
      });
      for (const board of ACTIVE_LEADERBOARDS) {
        // Her gece günlük ödülleri dünü baz alarak dağıt
        await distributeLeaderboardRewards(board, 'DAILY', 1);

        const today = new Date();
        const yest = new Date(today);
        yest.setDate(yest.getDate() - 1);

        // Eğer dün pazar ise (bugün pazartesi), geçen haftanın ödüllerini dağıt
        if (yest.getUTCDay() === 0) {
          await distributeLeaderboardRewards(board, 'WEEKLY', 1);
        }

        // Eğer dün ayın son günü ise (bugün ayın 1'i), geçen ayın ödüllerini dağıt
        if (today.getUTCDate() === 1) {
          await distributeLeaderboardRewards(board, 'MONTHLY', 1);
        }
      }
      logger.info('cron:leaderboard.rewards.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  logger.info('Scheduler service initialized. [7] jobs running.');
};
