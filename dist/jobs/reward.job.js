"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processDailyRewardReminders = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const problems_1 = require("../utils/problems");
const error_1 = require("../core/types/error");
const notification_queue_1 = require("../features/notification/notification.queue");
const processDailyRewardReminders = async () => {
    try {
        const today = startOfUtcDay(new Date());
        logger_1.default.debug('reward.reminder.daily.start', { today: today.toISOString() });
        const rows = await db_1.default.userRewardProgress.findMany({
            where: {
                date: today,
                taskCompleted: false,
                userCampaign: {
                    status: client_1.UserRewardStatus.ACTIVE,
                    startDate: { lte: today },
                    endDate: { gte: today },
                },
            },
            select: {
                userId: true,
                dayIndex: true,
                userCampaign: {
                    select: {
                        startDate: true,
                        endDate: true,
                    },
                },
            },
        });
        if (!rows.length) {
            logger_1.default.info('reward.reminder.daily.no_pending_users', { today: today.toISOString() });
            return 0;
        }
        // Aynı kullanıcı için birden fazla kayıt olursa, en küçük dayIndex'i seçelim
        const byUser = new Map();
        for (const row of rows) {
            const current = byUser.get(row.userId);
            if (!current || row.dayIndex < current.dayIndex) {
                byUser.set(row.userId, {
                    dayIndex: row.dayIndex,
                    startDate: row.userCampaign.startDate,
                    endDate: row.userCampaign.endDate,
                });
            }
        }
        let sentCount = 0;
        for (const [userId, info] of byUser.entries()) {
            const remainingDays = Math.max(0, Math.floor((startOfUtcDay(info.endDate).getTime() - today.getTime()) / (24 * 60 * 60 * 1000)) + 1);
            await (0, notification_queue_1.sendNotificationEvent)({
                userId,
                topic: client_1.NotificationTopic.SYSTEM,
                templateKey: 'daily_reward_reminder',
                data: {
                    dayIndex: String(info.dayIndex),
                    remainingDays: String(remainingDays),
                },
            });
            sentCount += 1;
        }
        logger_1.default.info('reward.reminder.daily.completed', {
            today: today.toISOString(),
            users: byUser.size,
            sentCount,
        });
        return sentCount;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardDailyReminder');
    }
};
exports.processDailyRewardReminders = processDailyRewardReminders;
const startOfUtcDay = (d) => {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
//# sourceMappingURL=reward.job.js.map