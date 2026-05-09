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
const campaign_worker_1 = require("./campaign.worker");
const campaign_service_1 = require("../features/notification/campaign/campaign.service");
const push_worker_1 = require("./push.worker");
const push_service_1 = require("../features/notification/push/push.service");
const notification_event_worker_1 = require("./notification-event.worker");
const leaderboard_worker_1 = require("./leaderboard.worker");
const reward_worker_1 = require("./reward.worker");
const market_deployment_worker_1 = require("./market.deployment.worker");
const lfa_decay_worker_1 = require("./lfa-decay.worker");
const lfa_fire_worker_1 = require("./lfa-fire.worker");
const lfa_leaderboard_reward_worker_1 = require("./lfa-leaderboard-reward.worker");
// Plan §60 PASS 20 — `lfa-cycle.worker.ts` cron'ları kaldırıldı.
// startLFALeaderboardRewardWorker (line 79) ZATEN aynı 3 cron'u kurar
// (daily 0 0 * * * / weekly 0 0 * * 1 / monthly 0 0 1 * * UTC). Eski
// duplicate schedule'lar her iki worker'ı aynı leaderboard key'ine 00:00 UTC'de
// çalıştırıyordu → race window'da top 100 oyuncu 2 reward alabilir + del/grant
// sıralaması belirsiz → reward kaybı. Tek source of truth:
// startLFALeaderboardRewardWorker. lfa-cycle.worker.ts dosyası transform-not-delete
// prensibi ile korundu (manual invoke veya rescue path için import edilebilir).
// Plan §60 PASS 15 (2026-04-27) — Pro tab AKTİF (iOS PASS 5).
// Trading worker'ları her zaman başlatılır; Pro tab user'ı `/processing-queue`
// POST atıyor → deployment.worker job execute eder → pozisyon DB'ye yazılır.
// Eski `LFA_ONLY_LAUNCH` env-gate kaldırıldı (Plan §57 PASS 1 sanitize landed).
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
    await activeMissionWorker.start();
    await deploymentWorker.start();
    await marketDeploymentWorker.start();
    logger_1.default.info('[WorkerRunner] trading workers started (activeMission/deployment/marketDeployment)');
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
    await campaignWorker.start();
    await pushWorker.start();
    await notificationEventWorker.start();
    await leaderboardWorker.start();
    await rewardWorker.start();
    // initializeJobs() runs only in the API process (server.ts) — not in worker
    // to avoid duplicate CoinGecko requests and rate limiting
    // Start LFA Background Engine
    (0, lfa_decay_worker_1.startLFADecayWorker)();
    (0, lfa_fire_worker_1.startLFAFireWorker)();
    (0, lfa_leaderboard_reward_worker_1.startLFALeaderboardRewardWorker)();
    // Plan §60 PASS 20 — `lfa-cycle.worker.ts` cron schedule'ları kaldırıldı.
    // startLFALeaderboardRewardWorker zaten aynı 3 cron'u (daily/weekly/monthly)
    // kuruyor; duplicate schedule reward distribution race riski yaratıyordu.
    logger_1.default.info('[WorkerRunner] LFA reward crons live via startLFALeaderboardRewardWorker (Plan §60 PASS 20)');
})();
//# sourceMappingURL=run-worker.js.map