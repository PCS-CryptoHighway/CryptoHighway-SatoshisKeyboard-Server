"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const activeMission_worker_1 = require("./activeMission.worker");
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const redis_1 = require("../core/config/redis");
const deployment_worker_1 = require("./deployment.worker");
const activeMission_service_1 = require("../features/leverage/activeMission/activeMission.service");
const scheduler_1 = require("../jobs/scheduler");
const campaign_worker_1 = require("./campaign.worker");
const campaign_service_1 = require("../features/notification/campaign/campaign.service");
const push_worker_1 = require("./push.worker");
const push_service_1 = require("../features/notification/push/push.service");
const notification_event_worker_1 = require("./notification-event.worker");
const leaderboard_worker_1 = require("./leaderboard.worker");
const reward_worker_1 = require("./reward.worker");
const bot_worker_1 = require("./bot.worker");
const market_deployment_worker_1 = require("./market.deployment.worker");
(async () => {
    logger_1.default.info('[WorkerRunner] bootstrap');
    await (0, redis_1.initRedis)();
    const activeMissionWorker = new activeMission_worker_1.ActiveMissionWorker({ prisma: db_1.default, logger: logger_1.default, publisher: redis_1.publisher, subscriber: redis_1.subscriber });
    const marketDeploymentWorker = new market_deployment_worker_1.MarketDeploymentWorker();
    const deploymentWorker = new deployment_worker_1.DeploymentWorker({
        prisma: db_1.default,
        logger: logger_1.default,
        publisher: redis_1.publisher,
        subscriber: redis_1.subscriber,
        createActiveMissionWithEvent: activeMission_service_1.createActiveMissionWithEvent,
    });
    const campaignWorker = new campaign_worker_1.CampaignWorker({
        prisma: db_1.default,
        logger: logger_1.default,
        executeCampaign: campaign_service_1.executeNotificationCampaign,
        getDueCampaignsIds: campaign_service_1.getDueCampaignsIds,
    });
    const pushWorker = new push_worker_1.PushWorker({
        logger: logger_1.default,
        processPushBatch: push_service_1.processPushBatch,
    });
    const notificationEventWorker = new notification_event_worker_1.NotificationEventWorker();
    const leaderboardWorker = new leaderboard_worker_1.LeaderboardWorker();
    const rewardWorker = new reward_worker_1.RewardWorker();
    const tradingBotWorker = new bot_worker_1.TradingBotWorker();
    await activeMissionWorker.start();
    await deploymentWorker.start();
    await marketDeploymentWorker.start();
    await campaignWorker.start();
    await pushWorker.start();
    await notificationEventWorker.start();
    await leaderboardWorker.start();
    await rewardWorker.start();
    await tradingBotWorker.start();
    (0, scheduler_1.initializeJobs)();
})();
//# sourceMappingURL=run-worker.js.map