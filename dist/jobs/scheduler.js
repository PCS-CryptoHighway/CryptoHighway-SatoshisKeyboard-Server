"use strict";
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
    node_cron_1.default.schedule('0 0 * * *', async () => {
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
    logger_1.default.info('Scheduler service initialized. [2] jobs running.');
};
exports.initializeJobs = initializeJobs;
//# sourceMappingURL=scheduler.js.map