import cron from 'node-cron';
import logger from '../core/config/logger';
import { processCaravanStatusUpdates } from './caravan.job';
import { processDailyRewardReminders } from './reward.job';
import { processDailyMemoryCoreSnapshots } from './memoryCore.job';
import { ACTIVE_LEADERBOARDS } from '../features/leaderboard/leaderboard.config';
import { distributeLeaderboardRewards } from '../features/leaderboard/reward/leaderboard.reward.service';
import { processExpiredMarketOrders } from './market.deployment.expiration.job';
import { processCoinGeckoProxy } from './coingecko.proxy.job';
import { executeLeaderboardCycleReset } from '../workers/lfa-cycle.worker';

export const initializeJobs = () => {
  logger.info('Scheduler service initializing...');

  /**
   * Caravan status drift correction
   * Runs every 5 minutes so admin create/update actions are reflected quickly
   * even if a record was previously stuck in the wrong status.
   */
  cron.schedule(
    '*/5 * * * *',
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

  // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civari)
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

  // Hourly MemoryCore Snapshot (Rolling PnL destegi icin)
  cron.schedule(
    '0 * * * *',
    async () => {
      logger.info('cron:memoryCore.snapshot.triggered', {
        time: new Date().toISOString(),
      });
      await processDailyMemoryCoreSnapshots();
      logger.info('cron:memoryCore.snapshot.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Trading bot execution - Her 5 dakikada bir botlari calistir
  cron.schedule(
    '*/5 * * * *',
    async () => {
      logger.info('cron:bot.trading.triggered', {
        time: new Date().toISOString(),
      });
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

  // Marketplace 24h stats guncelleme - Her 5 dakikada bir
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
        await distributeLeaderboardRewards(board, 'DAILY', 1);

        const today = new Date();
        const yest = new Date(today);
        yest.setDate(yest.getDate() - 1);

        if (yest.getUTCDay() === 0) {
          await distributeLeaderboardRewards(board, 'WEEKLY', 1);
        }

        if (today.getUTCDate() === 1) {
          await distributeLeaderboardRewards(board, 'MONTHLY', 1);
        }
      }
      
      // Execute the LFA Infinite Lexicographical Cycle Reset (Daily Reset)
      await executeLeaderboardCycleReset();

      logger.info('cron:leaderboard.rewards.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // CoinGecko Redis Proxy Cache Job - Her 30 saniyede bir (Dakikada 2 İstek - Free Tier Güvenli)
  cron.schedule(
    '*/30 * * * * *',
    async () => {
      await processCoinGeckoProxy();
    },
    {
      timezone: 'UTC',
    },
  );

  logger.info('Scheduler service initialized. [9] jobs running.');
};
