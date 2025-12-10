"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleRewardEvent = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const problems_1 = require("../../utils/problems");
const error_1 = require("../../core/types/error");
const reward_campaign_service_1 = require("./campaign/reward.campaign.service");
const wallet_service_1 = require("../wallet/wallet.service");
const reward_strategy_map_1 = require("./reward.strategy.map");
const notification_queue_1 = require("../notification/notification.queue");
const early_user_reward_service_1 = require("./early-user-reward.service");
const EVENT_TO_TASK_TYPE = {
    SIGNAL_APPLIED: client_1.RewardTaskType.APPLY_SIGNAL_ONCE,
    ORDER_CREATED: client_1.RewardTaskType.CREATE_ORDER_AT_LEAST_N,
    USER_LOGIN: client_1.RewardTaskType.LOGIN_ONCE,
};
const handleRewardEvent = async (payload) => {
    try {
        logger_1.default.debug('reward.event.handle.start', { payload });
        if (payload.type === 'USER_CREATED') {
            await handleUserCreated(payload.userId);
            return;
        }
        const targetTaskType = EVENT_TO_TASK_TYPE[payload.type];
        if (!targetTaskType) {
            logger_1.default.debug('reward.event.unhandled_type_mapping', { type: payload.type });
            return;
        }
        await processRewardTask(payload.userId, targetTaskType, payload);
        logger_1.default.debug('reward.event.handle.success', { payload });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardEvent');
    }
};
exports.handleRewardEvent = handleRewardEvent;
const handleUserCreated = async (userId) => {
    await (0, reward_campaign_service_1.createUserRewardCampaignForUser)(userId);
    await (0, early_user_reward_service_1.tryGrantEarlyUserReward)(userId).catch(error => {
        logger_1.default.error('earlyUserReward.error', { userId, error });
    });
    await (0, notification_queue_1.sendNotificationEvent)({
        userId,
        topic: client_1.NotificationTopic.SYSTEM,
        templateKey: 'daily_reward_welcome',
    });
};
const processRewardTask = async (userId, requiredTaskType, payload) => {
    const now = new Date();
    const today = startOfUtcDay(now);
    const userCampaign = await db_1.default.userRewardCampaign.findFirst({
        where: {
            userId,
            status: client_1.UserRewardStatus.ACTIVE,
            startDate: { lte: today },
            endDate: { gte: today },
        },
    });
    if (!userCampaign) {
        logger_1.default.debug('reward.process.skip_no_active_campaign', { userId });
        throw new Error('User campaign not found yet, retrying...');
    }
    const progress = await db_1.default.userRewardProgress.findFirst({
        where: {
            userId,
            campaignId: userCampaign.campaignId,
            date: today,
        },
    });
    if (!progress) {
        logger_1.default.warn('reward.process.no_progress_for_today', { userId, today });
        return;
    }
    if (progress.completedAt || progress.claimedAt) {
        return;
    }
    const task = await db_1.default.rewardDailyTask.findFirst({
        where: {
            campaignId: userCampaign.campaignId,
            dayIndex: progress.dayIndex,
        },
    });
    if (!task) {
        logger_1.default.warn('reward.process.no_task_defined', {
            campaignId: userCampaign.campaignId,
            dayIndex: progress.dayIndex,
        });
        return;
    }
    if (task.taskType !== requiredTaskType) {
        logger_1.default.debug('reward.process.task_mismatch', {
            todayTask: task.taskType,
            eventTriggered: requiredTaskType,
        });
        return;
    }
    const handler = reward_strategy_map_1.REWARD_TASK_STRATEGIES[task.taskType];
    if (!handler) {
        logger_1.default.error(`Strategy handler not found for type: ${task.taskType}`);
        return;
    }
    const isSuccess = await handler(userId, payload, task.taskParams);
    if (!isSuccess) {
        return;
    }
    const rewardAmount = task.rewardUsd;
    await db_1.default.$transaction(async (tx) => {
        const fresh = await tx.userRewardProgress.findUnique({
            where: { id: progress.id },
            select: { completedAt: true, claimedAt: true },
        });
        if (!fresh || fresh.completedAt || fresh.claimedAt)
            return;
        const nowTx = new Date();
        await tx.userRewardProgress.update({
            where: { id: progress.id },
            data: {
                taskCompleted: true,
                completedAt: nowTx,
                claimedAt: nowTx,
                claimedAmountUsd: rewardAmount,
            },
        });
        await (0, wallet_service_1.depositFunds)(tx, {
            userId,
            currency: 'USD',
            amount: rewardAmount,
        });
    });
    logger_1.default.info('reward.process.success', {
        userId,
        dayIndex: progress.dayIndex,
        amount: rewardAmount.toString(),
        taskType: task.taskType,
    });
    // Görev başarıyla tamamlandıktan sonra claim bildirimi gönder
    await (0, notification_queue_1.sendNotificationEvent)({
        userId,
        topic: client_1.NotificationTopic.SYSTEM,
        templateKey: 'daily_reward_claim',
        data: {
            dayIndex: String(progress.dayIndex),
            amountUsd: rewardAmount.toString(),
        },
    });
};
const startOfUtcDay = (d) => {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
//# sourceMappingURL=reward.service.js.map