import { ActiveMissionWorker } from './activeMission.worker';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { initRedis, publisher, subscriber } from '../core/config/redis';
import { DeploymentWorker } from './deployment.worker';
import { createActiveMissionWithEvent } from '../features/leverage/activeMission/activeMission.service';
import { initializeJobs } from '../jobs/scheduler';
import { CampaignWorker } from './campaign.worker';
import {
  executeNotificationCampaign,
  getDueCampaignsIds,
} from '../features/notification/campaign/campaign.service';
import { PushWorker } from './push.worker';
import { processPushBatch } from '../features/notification/push/push.service';
import { NotificationEventWorker } from './notification-event.worker';
import { LeaderboardWorker } from './leaderboard.worker';
import { RewardWorker } from './reward.worker';

import { MarketDeploymentWorker } from './market.deployment.worker';
import { startLFADecayWorker } from './lfa-decay.worker';
import { startLFAFireWorker } from './lfa-fire.worker';
import { startLFALeaderboardRewardWorker } from './lfa-leaderboard-reward.worker';
import {
  executeDailyCycleReset,
  executeWeeklyCycleReset,
  executeMonthlyCycleReset,
} from './lfa-cycle.worker';
import cron from 'node-cron';

// Plan §60 PASS 15 (2026-04-27) — Pro tab AKTİF (iOS PASS 5).
// Trading worker'ları her zaman başlatılır; Pro tab user'ı `/processing-queue`
// POST atıyor → deployment.worker job execute eder → pozisyon DB'ye yazılır.
// Eski `LFA_ONLY_LAUNCH` env-gate kaldırıldı (Plan §57 PASS 1 sanitize landed).
(async () => {
  logger.info('[WorkerRunner] bootstrap');
  await initRedis();

  const activeMissionWorker = new ActiveMissionWorker({ prisma, logger, publisher, subscriber });
  const marketDeploymentWorker = new MarketDeploymentWorker();
  const deploymentWorker = new DeploymentWorker({
    prisma,
    logger,
    publisher,
    subscriber,
    createActiveMissionWithEvent,
  });

  await activeMissionWorker.start();
  await deploymentWorker.start();
  await marketDeploymentWorker.start();
  logger.info('[WorkerRunner] trading workers started (activeMission/deployment/marketDeployment)');

  const campaignWorker = new CampaignWorker({
    prisma,
    logger,
    executeCampaign: executeNotificationCampaign,
    getDueCampaignsIds,
  });
  const pushWorker = new PushWorker({
    logger,
    processPushBatch,
  });
  const notificationEventWorker = new NotificationEventWorker();
  const leaderboardWorker = new LeaderboardWorker();
  const rewardWorker = new RewardWorker();

  await campaignWorker.start();
  await pushWorker.start();
  await notificationEventWorker.start();
  await leaderboardWorker.start();
  await rewardWorker.start();

  // initializeJobs() runs only in the API process (server.ts) — not in worker
  // to avoid duplicate CoinGecko requests and rate limiting
  
  // Start LFA Background Engine
  startLFADecayWorker();
  startLFAFireWorker();
  startLFALeaderboardRewardWorker();

  // LFA Cycle Reset Crons (leaderboard wipe + drop distribution)
  cron.schedule('0 0 * * *', async () => {
    logger.info('[LFA Cycle] Daily reset triggered');
    await executeDailyCycleReset();
  }, { timezone: 'UTC' });

  cron.schedule('0 0 * * 1', async () => {
    logger.info('[LFA Cycle] Weekly reset triggered');
    await executeWeeklyCycleReset();
  }, { timezone: 'UTC' });

  cron.schedule('0 0 1 * *', async () => {
    logger.info('[LFA Cycle] Monthly reset triggered');
    await executeMonthlyCycleReset();
  }, { timezone: 'UTC' });

  logger.info('[WorkerRunner] LFA Cycle crons scheduled (daily/weekly/monthly)');
})();
