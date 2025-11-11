// src/workers/run-worker.ts
import { PositionWorker } from './position.worker';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { initRedis, publisher, subscriber } from '../core/config/redis';
import { OrderWorker } from './order.worker';
import { createPositionWithEvent } from '../features/leverage/position/position.service';
import { LeaderboardWorker } from './leaderboard.worker';
import { applyLeaderboardScore } from '../features/leaderboard/score/leaderboard.score.service';
import { initializeJobs } from '../jobs/scheduler';
import { CampaignWorker } from './campaign.worker';
import {
  executeNotificationCampaign,
  getDueCampaignsIds,
} from '../features/notification/campaign/campaign.service';
import { PushWorker } from './push.worker';
import { processPushBatch } from '../features/notification/push/push.service';
import { NotificationEventWorker } from './notification-event.worker';

(async () => {
  logger.info('[WorkerRunner] bootstrap');
  await initRedis();

  const positionWorker = new PositionWorker({ prisma, logger, publisher, subscriber });
  const orderWorker = new OrderWorker({
    prisma,
    logger,
    publisher,
    subscriber,
    createPositionWithEvent,
  });
  const leaderboardWorker = new LeaderboardWorker({ logger, subscriber, applyLeaderboardScore });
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

  await positionWorker.start();
  await orderWorker.start();
  await leaderboardWorker.start();
  await campaignWorker.start();
  await pushWorker.start();
  await notificationEventWorker.start();
  initializeJobs();
})();
