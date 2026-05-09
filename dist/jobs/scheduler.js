"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeJobs = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const logger_1 = __importDefault(require("../core/config/logger"));
const caravan_job_1 = require("./caravan.job");
const reward_job_1 = require("./reward.job");
const memoryCore_job_1 = require("./memoryCore.job");
const leaderboard_config_1 = require("../features/leaderboard/leaderboard.config");
const leaderboard_reward_service_1 = require("../features/leaderboard/reward/leaderboard.reward.service");
const market_deployment_expiration_job_1 = require("./market.deployment.expiration.job");
const coingecko_proxy_job_1 = require("./coingecko.proxy.job");
const refund_service_1 = require("../features/refund/refund.service");
const subscription_monthly_grant_job_1 = require("./subscription-monthly-grant.job");
// LFA cycle reset is now handled by lfa-leaderboard-reward.worker.ts cron jobs
// Plan §60 PASS 15 — Pro tab AKTİF; marketplace cron'ları (24h stats /
// expired orders) her zaman çalışır.
const initializeJobs = () => {
    logger_1.default.info('Scheduler service initializing...');
    /**
     * Caravan status drift correction
     * Runs every 5 minutes so admin create/update actions are reflected quickly
     * even if a record was previously stuck in the wrong status.
     */
    node_cron_1.default.schedule('*/5 * * * *', async () => {
        logger_1.default.info('cron:caravan.job.triggered', {
            time: new Date().toISOString(),
        });
        await (0, caravan_job_1.processCaravanStatusUpdates)();
        logger_1.default.info('cron:caravan.job.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civari)
    node_cron_1.default.schedule('0 7 * * *', async () => {
        logger_1.default.info('cron:reward.reminder.triggered', {
            time: new Date().toISOString(),
        });
        const sentCount = await (0, reward_job_1.processDailyRewardReminders)();
        logger_1.default.info('cron:reward.reminder.completed', {
            time: new Date().toISOString(),
            sentCount,
        });
    }, {
        timezone: 'UTC',
    });
    // Hourly MemoryCore Snapshot (Rolling PnL destegi icin)
    node_cron_1.default.schedule('0 * * * *', async () => {
        logger_1.default.info('cron:memoryCore.snapshot.triggered', {
            time: new Date().toISOString(),
        });
        await (0, memoryCore_job_1.processDailyMemoryCoreSnapshots)();
        logger_1.default.info('cron:memoryCore.snapshot.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // Subscription Monthly Grant — daily UTC 03:00.
    // Lifetime early adopter subscription'lara Apple DID_RENEW gelmez; bu cron
    // takvim ayı başı eksiği tamamlar. Gerçek IAP sub'ları için güvenlik ağı
    // (webhook kaçarsa yakalar). SubscriptionGrantLog idempotency ile çift grant yok.
    node_cron_1.default.schedule('0 3 * * *', async () => {
        logger_1.default.info('cron:subscription.monthlyGrant.triggered', {
            time: new Date().toISOString(),
        });
        const result = await (0, subscription_monthly_grant_job_1.processMonthlySubscriptionGrants)();
        logger_1.default.info('cron:subscription.monthlyGrant.completed', {
            time: new Date().toISOString(),
            ...result,
        });
    }, {
        timezone: 'UTC',
    });
    // Plan §60 PASS 15 — Pro tab AKTİF; marketplace cron'ları her zaman çalışır.
    // Marketplace 24h stats guncelleme - Her 5 dakikada bir
    node_cron_1.default.schedule('*/5 * * * *', async () => {
        logger_1.default.info('cron:marketplace.24hStats.triggered', {
            time: new Date().toISOString(),
        });
        const { update24hStats } = await Promise.resolve().then(() => __importStar(require('../features/marketplace/pair/trade.pair.service')));
        await update24hStats();
        logger_1.default.info('cron:marketplace.24hStats.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // Expire old marketplace LIMIT orders - Her dakika
    node_cron_1.default.schedule('* * * * *', async () => {
        logger_1.default.info('cron:marketplace.expiredOrders.triggered', {
            time: new Date().toISOString(),
        });
        const result = await (0, market_deployment_expiration_job_1.processExpiredMarketOrders)();
        logger_1.default.info('cron:marketplace.expiredOrders.completed', {
            time: new Date().toISOString(),
            ...result,
        });
    }, {
        timezone: 'UTC',
    });
    // Leaderboard Rewards - Daily 00:05 UTC
    node_cron_1.default.schedule('5 0 * * *', async () => {
        logger_1.default.info('cron:leaderboard.rewards.triggered', {
            time: new Date().toISOString(),
        });
        for (const board of leaderboard_config_1.ACTIVE_LEADERBOARDS) {
            await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'DAILY', 1);
            const today = new Date();
            const yest = new Date(today);
            yest.setDate(yest.getDate() - 1);
            if (yest.getUTCDay() === 0) {
                await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'WEEKLY', 1);
            }
            if (today.getUTCDate() === 1) {
                await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'MONTHLY', 1);
            }
        }
        // Note: LFA leaderboard cycle reset and rewards are handled by lfa-leaderboard-reward.worker.ts
        logger_1.default.info('cron:leaderboard.rewards.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // CoinGecko Redis Proxy Cache Job - Her 30 saniyede bir (Dakikada 2 İstek - Free Tier Güvenli)
    if (process.env.BINANCE_WS_ENABLED !== 'true') {
        node_cron_1.default.schedule('*/30 * * * * *', async () => {
            await (0, coingecko_proxy_job_1.processCoinGeckoProxy)();
        }, {
            timezone: 'UTC',
        });
    }
    else {
        logger_1.default.info('CoinGecko Proxy disabled because Binance WS is enabled.');
    }
    // Refund grace period scan — günde bir, 03:15 UTC
    // 7 günden eski refund'larda kullanıcı hâlâ negatif bakiyedeyse suspend eder.
    node_cron_1.default.schedule('15 3 * * *', async () => {
        logger_1.default.info('cron:refund.grace.scan.triggered', {
            time: new Date().toISOString(),
        });
        try {
            const result = await (0, refund_service_1.scanExpiredGracePeriodsAndSuspend)();
            logger_1.default.info('cron:refund.grace.scan.completed', {
                time: new Date().toISOString(),
                ...result,
            });
        }
        catch (err) {
            logger_1.default.error('cron:refund.grace.scan.failed', { error: err });
        }
    }, {
        timezone: 'UTC',
    });
    logger_1.default.info('Scheduler service initialized. [10] jobs running.');
};
exports.initializeJobs = initializeJobs;
//# sourceMappingURL=scheduler.js.map