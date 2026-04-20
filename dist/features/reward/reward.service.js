"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleRewardEvent = exports.distributeToExistingUsers = exports.checkAndGrantFirstNUsersReward = exports.grantReward = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const problems_1 = require("../../utils/problems");
const error_1 = require("../../core/types/error");
const reward_campaign_service_1 = require("./campaign/reward.campaign.service");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const reward_strategy_map_1 = require("./reward.strategy.map");
const notification_queue_1 = require("../notification/notification.queue");
const early_user_reward_service_1 = require("./early-user-reward.service"); // Deprecated but kept for ref reference if needed, or remove.
const user_item_service_1 = require("../user/item/user.item.service");
const EVENT_TO_TASK_TYPE = {
    SIGNAL_APPLIED: client_1.RewardTaskType.APPLY_SIGNAL_ONCE,
    ORDER_CREATED: client_1.RewardTaskType.CREATE_ORDER_AT_LEAST_N,
    USER_LOGIN: client_1.RewardTaskType.LOGIN_ONCE,
};
const grantReward = async (tx, userId, rewards) => {
    if (!rewards)
        return;
    const rewardList = Array.isArray(rewards) ? rewards : [rewards];
    for (const reward of rewardList) {
        if (reward.type === 'P1X') {
            await (0, memoryCore_service_1.depositFunds)(tx, {
                userId,
                amount: new client_1.Prisma.Decimal(reward.amount),
                source: 'BALANCE',
            });
        }
        else if (reward.type === 'GOLD' || reward.type === 'GOLD' || reward.type === 'ITEM') {
            const code = reward.type === 'ITEM' ? reward.itemCode : reward.type;
            await (0, user_item_service_1.addUserItemByCode)(tx, userId, code, reward.quantity ?? reward.amount ?? 1);
        }
    }
};
exports.grantReward = grantReward;
const checkAndGrantFirstNUsersReward = async (userId) => {
    try {
        const campaigns = await db_1.default.rewardCampaign.findMany({
            where: {
                type: 'FIRST_N_USERS',
                isActive: true,
            },
        });
        for (const campaign of campaigns) {
            if (campaign.maxParticipants && campaign.currentParticipants >= campaign.maxParticipants) {
                continue;
            }
            await db_1.default.$transaction(async (tx) => {
                // Atomic increment check: Update ONLY IF currentParticipants < maxParticipants
                // This prevents race conditions where multiple requests read the same value and increment past the limit.
                const updateResult = await tx.rewardCampaign.updateMany({
                    where: {
                        id: campaign.id,
                        isActive: true, // Ensure it's still active
                        currentParticipants: {
                            lt: campaign.maxParticipants ?? 999999999, // Less than max
                        },
                    },
                    data: {
                        currentParticipants: {
                            increment: 1,
                        },
                    },
                });
                if (updateResult.count === 0) {
                    // Failed to increment, meaning limit reached or campaign inactive
                    return;
                }
                // Check if user already got this reward to avoid duplicates (just in case)
                const existing = await tx.userRewardCampaign.findUnique({
                    where: {
                        userId_campaignId: {
                            userId,
                            campaignId: campaign.id,
                        },
                    },
                });
                if (existing) {
                    // Should ideally rollback the increment if we don't give the reward,
                    // BUT "First 10k users" usually implies the first 10k REGISTRATIONS/ATTEMPTS.
                    // If a user re-registers, they take up a NEW slot or the SAME slot?
                    // The prompt says: "diyelelim kullanıcı kayıt oldu... sonra hesabını sildi aynı mail ile tekrar hesap açtı... 10bin sayısı dolmadıysa tekrar alabilir"
                    // This implies they take a FRESH slot if the old one is gone.
                    // If `existing` is found here, it means they have the reward record.
                    // If they are a new user (USER_CREATED), they shouldn't have an existing record, unless something is weird.
                    // If they do, we just ignore.
                    return;
                }
                await tx.userRewardCampaign.create({
                    data: {
                        userId,
                        campaignId: campaign.id,
                        status: client_1.UserRewardStatus.COMPLETED,
                        startDate: new Date(),
                        endDate: new Date(),
                    },
                });
                if (campaign.rewards) {
                    await (0, exports.grantReward)(tx, userId, campaign.rewards);
                }
                // Send notification outside of transaction (or inside, job queue is safe)
                // Ideally we want to be sure tx committed, but bullmq add is async.
                // Putting it here means if tx fails, we might still send? No, if this is inside async tx callback...
                // Wait, prisma $transaction(async tx => {...}) waits for promise.
                // If we await sendNotificationEvent inside, and it fails, tx rolls back?
                // Queue add checks redis. Safe to do after tx or inside if we don't mind rollback on queue error.
                // Better: do it after transaction success.
            });
            // Send notification after successful transaction
            try {
                await (0, notification_queue_1.sendNotificationEvent)({
                    userId,
                    topic: client_1.NotificationTopic.SYSTEM,
                    templateKey: 'campaign_reward_granted',
                    data: {
                        campaignName: campaign.name,
                        rewardType: 'FIRST_N_USERS',
                    },
                });
            }
            catch (e) {
                logger_1.default.warn('reward.first_n_users.notification_failed', { userId, error: e });
            }
        }
    }
    catch (error) {
        logger_1.default.error('reward.first_n_users.error', { userId, error });
    }
};
exports.checkAndGrantFirstNUsersReward = checkAndGrantFirstNUsersReward;
/**
 * Backfill rewards for existing users when a campaign is activated or created.
 * Grants rewards to the first N users (by createdAt) who haven't received it yet.
 */
const distributeToExistingUsers = async (campaignId) => {
    try {
        const campaign = await db_1.default.rewardCampaign.findUnique({
            where: { id: campaignId },
        });
        if (!campaign || !campaign.isActive || campaign.type !== 'FIRST_N_USERS') {
            return;
        }
        const max = campaign.maxParticipants ?? 10000;
        const current = campaign.currentParticipants;
        if (current >= max) {
            return;
        }
        const remainingSlots = max - current;
        // Find candidate users: Oldest first, limit to remaining slots + buffer
        // efficient approach: Stream or chunk. For "First 10k", fetching 10k IDs is okay.
        // We need users who DO NOT have this campaign.
        // 1. Get IDs of users who already have this campaign (to exclude them)
        //    Actually, simpler: Get first N users, check if they have it.
        const users = await db_1.default.user.findMany({
            orderBy: { createdAt: 'asc' },
            take: max, // We only care about the first N users globally
            select: { id: true },
        });
        let distributedCount = 0;
        for (const user of users) {
            // Stop if we run out of slots during processing
            if (distributedCount >= remainingSlots)
                break;
            await db_1.default.$transaction(async (tx) => {
                // Check inside tx for safety
                const existing = await tx.userRewardCampaign.findUnique({
                    where: { userId_campaignId: { userId: user.id, campaignId } },
                });
                if (existing)
                    return;
                // Atomic increment
                const updateRes = await tx.rewardCampaign.updateMany({
                    where: {
                        id: campaignId,
                        currentParticipants: { lt: max },
                    },
                    data: { currentParticipants: { increment: 1 } },
                });
                if (updateRes.count === 0)
                    return; // Limit hit by someone else
                await tx.userRewardCampaign.create({
                    data: {
                        userId: user.id,
                        campaignId,
                        status: client_1.UserRewardStatus.COMPLETED,
                        startDate: new Date(),
                        endDate: new Date(),
                    },
                });
                if (campaign.rewards) {
                    await (0, exports.grantReward)(tx, user.id, campaign.rewards);
                }
                distributedCount++;
            });
            // Notification for backfilled user
            try {
                await (0, notification_queue_1.sendNotificationEvent)({
                    userId: user.id,
                    topic: client_1.NotificationTopic.SYSTEM,
                    templateKey: 'campaign_reward_granted',
                    data: {
                        campaignName: campaign.name,
                        rewardType: 'FIRST_N_USERS',
                    },
                });
            }
            catch (e) {
                logger_1.default.warn('reward.backfill.notification_failed', { userId: user.id, error: e });
            }
        }
        logger_1.default.info('reward.backfill.completed', { campaignId, distributedCount });
    }
    catch (error) {
        logger_1.default.error('reward.backfill.error', { campaignId, error });
    }
};
exports.distributeToExistingUsers = distributeToExistingUsers;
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
    await (0, exports.checkAndGrantFirstNUsersReward)(userId);
    await (0, early_user_reward_service_1.tryGrantEarlyUserReward)(userId);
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
        await (0, memoryCore_service_1.depositFunds)(tx, {
            userId,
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