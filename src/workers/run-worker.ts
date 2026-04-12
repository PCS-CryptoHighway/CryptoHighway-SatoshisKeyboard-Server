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


  await activeMissionWorker.start();
  await deploymentWorker.start();
  await marketDeploymentWorker.start();
  await campaignWorker.start();
  await pushWorker.start();
  await notificationEventWorker.start();
  await leaderboardWorker.start();
  await rewardWorker.start();

  initializeJobs();
  
  // Start LFA Background Engine
  startLFADecayWorker();
  startLFAFireWorker();
  startLFALeaderboardRewardWorker();
})();
