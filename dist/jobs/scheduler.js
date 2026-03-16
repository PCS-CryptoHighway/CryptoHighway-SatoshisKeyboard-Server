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
const wallet_job_1 = require("./wallet.job");
const leaderboard_config_1 = require("../features/leaderboard/leaderboard.config");
const leaderboard_reward_service_1 = require("../features/leaderboard/reward/leaderboard.reward.service");
const market_order_expiration_job_1 = require("./market.order.expiration.job");
const initializeJobs = () => {
    logger_1.default.info('Scheduler service initializing...');
    /**
     * CRON TAKVİMİ: '1 0 * * *'
     * Dakika: 1 (Gecikme sorunlarını önlemek için 00:01)
     * Saat: 0 (Gece 12 UTC)
     * Gün: * (Her gün)
     * Ay: * (Her ay)
     * Haftanın Günü: * (Her gün)
     */
    node_cron_1.default.schedule('1 0 * * *', async () => {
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
    // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civarı)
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
    // Hourly Wallet Snapshot (Rolling PnL desteği için)
    node_cron_1.default.schedule('0 * * * *', async () => {
        logger_1.default.info('cron:wallet.snapshot.triggered', {
            time: new Date().toISOString(),
        });
        await (0, wallet_job_1.processDailyWalletSnapshots)();
        logger_1.default.info('cron:wallet.snapshot.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // Trading bot execution - Her 5 dakikada bir botları çalıştır
    node_cron_1.default.schedule('*/5 * * * *', async () => {
        logger_1.default.info('cron:bot.trading.triggered', {
            time: new Date().toISOString(),
        });
        // Import dynamically to avoid circular deps
        const { enqueueBotExecution } = await Promise.resolve().then(() => __importStar(require('../features/bot/bot.queue')));
        await enqueueBotExecution({ type: 'RUN_ALL_BOTS' });
        logger_1.default.info('cron:bot.trading.queued', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    // Marketplace 24h stats güncelleme - Her 5 dakikada bir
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
        const result = await (0, market_order_expiration_job_1.processExpiredMarketOrders)();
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
            // Her gece günlük ödülleri dünü baz alarak dağıt
            await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'DAILY', 1);
            const today = new Date();
            const yest = new Date(today);
            yest.setDate(yest.getDate() - 1);
            // Eğer dün pazar ise (bugün pazartesi), geçen haftanın ödüllerini dağıt
            if (yest.getUTCDay() === 0) {
                await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'WEEKLY', 1);
            }
            // Eğer dün ayın son günü ise (bugün ayın 1'i), geçen ayın ödüllerini dağıt
            if (today.getUTCDate() === 1) {
                await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(board, 'MONTHLY', 1);
            }
        }
        logger_1.default.info('cron:leaderboard.rewards.completed', {
            time: new Date().toISOString(),
        });
    }, {
        timezone: 'UTC',
    });
    logger_1.default.info('Scheduler service initialized. [7] jobs running.');
};
exports.initializeJobs = initializeJobs;
//# sourceMappingURL=scheduler.js.map